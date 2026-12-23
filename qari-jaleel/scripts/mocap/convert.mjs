// CMU BVH -> Chet joint rotations (10 quats per frame, rig-local), clips auto-cut. Writes a TS module.
import { loadBvh, framePositions, THREE } from './bvh.mjs';
import fs from 'node:fs';
const DATA = '../cmu-mocap/data/';
const FPS = 30;
const V = (a, b) => new THREE.Vector3().subVectors(b, a);
const UP = new THREE.Vector3(0, 1, 0);
const DOWN = new THREE.Vector3(0, -1, 0);
// rig joint order (rig "left*" joints are the character's RIGHT side)
export const JOINTS = ['hips', 'torso', 'leftShoulder', 'leftElbow', 'rightShoulder', 'rightElbow', 'leftHip', 'leftKnee', 'rightHip', 'rightKnee'];

function sample(file) {
  const b = loadBvh(DATA + file + '.bvh');
  const step = Math.round(1 / FPS / b.dt);
  const P = [];
  for (let f = 0; f < b.frames; f += step) P.push(framePositions(b, f));
  return P;
}
const leftVec = (p) => { const v = V(p.get('RightUpLeg'), p.get('LeftUpLeg')); v.y = 0; return v.normalize(); };

/** frame -> 10 local quats given a heading (horizontal forward unit vector in BVH space) */
function solve(p, fwd) {
  const F = fwd.clone().setY(0).normalize();
  const L = new THREE.Vector3().crossVectors(UP, F).normalize(); // char left = up x forward... (U x F = -L for right-handed); fix below
  // right-handed: X(left) x Y(up) = Z(forward)  =>  left = up x forward
  const toRig = (v) => new THREE.Vector3(v.dot(L), v.y, v.dot(F));
  const basis = (x, yHint) => {
    const X = x.clone().normalize();
    const Y = yHint.clone().sub(X.clone().multiplyScalar(yHint.dot(X))).normalize();
    const Z = new THREE.Vector3().crossVectors(X, Y);
    return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z));
  };
  const g = (n) => p.get(n);
  const mid = (a, b) => g(a).clone().add(g(b)).multiplyScalar(0.5);
  const hipsQ = basis(toRig(V(g('RightUpLeg'), g('LeftUpLeg'))), toRig(V(g('Hips'), g('Spine'))));
  const torsoW = basis(toRig(V(g('RightArm'), g('LeftArm'))), toRig(V(g('Spine'), mid('LeftArm', 'RightArm'))));
  const torsoL = hipsQ.clone().invert().multiply(torsoW);
  const limb = (parentW, from, to) => {
    const d = toRig(V(g(from), g(to))).normalize().applyQuaternion(parentW.clone().invert());
    return new THREE.Quaternion().setFromUnitVectors(DOWN, d);
  };
  // source Left* -> rig right* (character left)
  const rSh = limb(torsoW, 'LeftArm', 'LeftForeArm');
  const rEl = limb(torsoW.clone().multiply(rSh), 'LeftForeArm', 'LeftHand');
  const lSh = limb(torsoW, 'RightArm', 'RightForeArm');
  const lEl = limb(torsoW.clone().multiply(lSh), 'RightForeArm', 'RightHand');
  const rHip = limb(hipsQ, 'LeftUpLeg', 'LeftLeg');
  const rKn = limb(hipsQ.clone().multiply(rHip), 'LeftLeg', 'LeftFoot');
  const lHip = limb(hipsQ, 'RightUpLeg', 'RightLeg');
  const lKn = limb(hipsQ.clone().multiply(lHip), 'RightLeg', 'RightFoot');
  return [hipsQ, torsoL, lSh, lEl, rSh, rEl, lHip, lKn, rHip, rKn];
}
const poseDist = (a, b) => a.reduce((s, q, i) => s + (1 - Math.abs(q.dot(b[i]))), 0);

function cut(P, s, e, fwd, { loop = false, impact = null } = {}) {
  let frames = [];
  for (let f = s; f <= e; f++) frames.push(solve(P[f], fwd));
  // keep quaternion signs continuous for clean slerp
  for (let f = 1; f < frames.length; f++) frames[f].forEach((q, i) => { if (q.dot(frames[f - 1][i]) < 0) q.set(-q.x, -q.y, -q.z, -q.w); });
  if (loop) {
    // crossfade the tail into the head so the loop has no pop
    const n = Math.min(6, Math.floor(frames.length / 4));
    for (let k = 0; k < n; k++) {
      const t = (k + 1) / (n + 1);
      const f = frames.length - n + k;
      frames[f] = frames[f].map((q, i) => { const h = frames[0][i].clone(); if (h.dot(q) < 0) h.set(-h.x, -h.y, -h.z, -h.w); return q.clone().slerp(h, t); });
    }
  }
  return { loop, impact: impact === null ? null : +((impact - s) / Math.max(1, e - s)).toFixed(3), n: frames.length, q: frames.flatMap((fr) => fr.flatMap((q) => [q.x, q.y, q.z, q.w].map((x) => Math.round(x * 1000) / 1000))) };
}

const out = {};
const sets = { lp: [], lp2: [], rp: [], kick: [], combo_finisher: [], spinning_heel_kick: [], axe_kick: [] };
const report = [];
const horiz = (v) => v.clone().setY(0).normalize();
const hipFwd = (p) => { const l = leftVec(p); return new THREE.Vector3().crossVectors(l, UP).normalize(); }; // left x up = forward? (X x Y = Z) -> forward = left x up
const legLenOf = (p) => p.get('LeftUpLeg').distanceTo(p.get('LeftLeg')) + p.get('LeftLeg').distanceTo(p.get('LeftFoot'));
const angleY = (a, b) => Math.atan2(a.x * b.z - a.z * b.x, a.x * b.x + a.z * b.z); // signed angle a->b about up (sign arbitrary but consistent)
const rotY = (v, ang) => v.clone().applyAxisAngle(UP, -ang);

// ── idle guard loop (as before, from 14_01) ──
{
  const P = sample('014/14_01');
  const ext = (p, side) => { const a = p.get(side + 'Arm'), f = p.get(side + 'ForeArm'), h = p.get(side + 'Hand'); return a.distanceTo(h) / (a.distanceTo(f) + f.distanceTo(h)); };
  const fwd = new THREE.Vector3();
  for (let f = 0; f < P.length; f++) if (ext(P[f], 'Right') > 0.93) fwd.add(horiz(V(P[f].get('RightArm'), P[f].get('RightHand'))));
  fwd.normalize();
  const poses = P.map((p) => solve(p, fwd));
  let bestS = 0, bestL = 40, bestC = 1e9;
  for (let s = 10; s < P.length - 70; s += 2) for (let L = 30; L <= 60; L += 2) {
    let maxE = 0;
    for (let k = s; k <= s + L; k += 3) maxE = Math.max(maxE, ext(P[k], 'Left'), ext(P[k], 'Right'));
    if (maxE > 0.8) continue;
    const c = poseDist(poses[s], poses[s + L]);
    if (c < bestC) { bestC = c; bestS = s; bestL = L; }
  }
  out.idle = cut(P, bestS, bestS + bestL, fwd, { loop: true });
}

// ── punches: hand-speed peaks, classified straight / hook / uppercut, lead / rear ──
const punchFiles = ['014/14_01', '014/14_02', '014/14_03', '013/13_17', '013/13_18', '015/15_13', '017/17_10', '080/80_10', '111/111_19', '113/113_13', '141/141_14', '086/86_01'];
const punches = [], punches2 = []; // punches2: other styles (sword play, chops, angry swings, heavy bag)
const punchFiles2 = ['002/02_05', '002/02_07', '002/02_08', '002/02_09', '079/79_08', '056/56_04', '056/56_05', '056/56_06', '086/86_04', '086/86_05', '086/86_08', '076/76_01'];
for (const [file, into] of [...punchFiles.map((f) => [f, punches]), ...punchFiles2.map((f) => [f, punches2])]) {
  let P;
  try { P = sample(file); } catch { report.push('skip ' + file); continue; }
  const chest = (p) => p.get('LeftArm').clone().add(p.get('RightArm')).multiplyScalar(0.5);
  const reach = (p, s) => p.get(s + 'Arm').distanceTo(p.get(s + 'ForeArm')) + p.get(s + 'ForeArm').distanceTo(p.get(s + 'Hand'));
  // stance blade: angle between hip-forward and straight punches
  let bladeSum = 0, bladeN = 0;
  for (let f = 3; f < P.length - 3; f++) for (const s of ['Left', 'Right']) {
    const p = P[f];
    if (p.get(s + 'Arm').distanceTo(p.get(s + 'Hand')) / reach(p, s) > 0.94) { bladeSum += angleY(hipFwd(p), horiz(V(p.get(s + 'Arm'), p.get(s + 'Hand')))); bladeN++; }
  }
  const blade = bladeN ? bladeSum / bladeN : 0;
  for (const s of ['Left', 'Right']) {
    const rel = P.map((p) => V(chest(p), p.get(s + 'Hand')));
    const spd = rel.map((r, f) => (f ? r.distanceTo(rel[f - 1]) : 0));
    const R = reach(P[0], s);
    let last = -99;
    for (let f = 8; f < P.length - 10; f++) {
      if (!(spd[f] > 0.22 * R && spd[f] >= spd[f - 1] && spd[f] >= spd[f + 1]) || f - last < 12) continue;
      // impact: furthest hand from chest within the next frames
      let imp = f; for (let k = f; k <= f + 4; k++) if (rel[k].length() > rel[imp].length()) imp = k;
      const p = P[imp];
      const heading = rotY(hipFwd(p), -blade).normalize();
      const Lh = new THREE.Vector3().crossVectors(UP, heading);
      const d = V(P[f - 5].get(s + 'Hand'), P[imp].get(s + 'Hand'));
      const dl = d.dot(Lh), du = d.y, dfw = d.dot(heading);
      if (d.length() < 0.35 * R) continue;
      // is this the lead hand? (its shoulder further forward)
      const shoulderFwd = V(chest(p), p.get(s + 'Arm')).dot(heading);
      const lead = shoulderFwd > 0;
      const kind = du > 0.55 * d.length() ? 'upper' : Math.abs(dl) > Math.abs(dfw) * 1.1 ? 'hook' : dfw > 0 ? 'straight' : null;
      if (!kind) continue;
      // quality: other hand stays home, body upright
      const o = s === 'Left' ? 'Right' : 'Left';
      const otherMove = V(P[f - 5].get(o + 'Hand'), P[imp].get(o + 'Hand')).length() / R;
      into.push({ file, P, s, f, imp, heading, kind, lead, score: d.length() / R - otherMove * 1.5 });
      last = f;
    }
  }
}
const take = (list, n, key) => {
  list.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const c of list) { if (picked.length >= n) break; if (picked.some((q) => q.file === c.file && Math.abs(q.imp - c.imp) < 15)) continue; if (picked.filter((q) => q.file === c.file).length >= 2) continue; picked.push(c); }
  picked.forEach((c, i) => {
    const pre = c.kind === 'straight' ? 7 : 9, post = c.kind === 'straight' ? 8 : 10;
    const name = `${key}_${i}`;
    out[name] = cut(c.P, Math.max(0, c.imp - pre), Math.min(c.P.length - 1, c.imp + post), c.heading, { impact: c.imp });
    report.push(`${name}: ${c.file} ${c.s} ${c.kind}${c.lead ? ' lead' : ' rear'} @${c.imp} score ${c.score.toFixed(2)}`);
  });
  return picked.map((c, i) => `${key}_${i}`);
};
const jabs = take(punches.filter((c) => c.kind === 'straight' && c.lead), 4, 'jab');
const crosses = take(punches.filter((c) => c.kind === 'straight' && !c.lead), 4, 'cross');
const hooks = take(punches.filter((c) => c.kind === 'hook'), 4, 'hook');
const uppers = take(punches.filter((c) => c.kind === 'upper'), 3, 'upper');
sets.lp.push(...jabs);
sets.lp2.push(...crosses, ...hooks.slice(0, 2));
sets.rp.push(...hooks, ...uppers, ...crosses.slice(0, 1));
report.push(`punch candidates: ${punches.length} (straight ${punches.filter((c) => c.kind === 'straight').length}, hook ${punches.filter((c) => c.kind === 'hook').length}, upper ${punches.filter((c) => c.kind === 'upper').length})`);

// ── kicks: foot-height peaks; spins detected by hip rotation ──
const kickFiles = ['135/135_04', '135/135_07', '135/135_11', '086/86_06', '086/86_01', '113/113_13', '141/141_14', '111/111_19', '088/88_06', '087/87_01', '090/90_05', '090/90_06'];
const kicks = [], kicks2 = [];
const kickFiles2 = ['074/74_03', '074/74_04', '074/74_05', '074/74_06', '090/90_07', '086/86_08', '086/86_04', '002/02_05'];
for (const [file, into] of [...kickFiles.map((f) => [f, kicks]), ...kickFiles2.map((f) => [f, kicks2])]) {
  let P;
  try { P = sample(file); } catch { report.push('skip ' + file); continue; }
  const L = legLenOf(P[0]);
  const base = {};
  for (const sd of ['Left', 'Right']) { const ys = P.map((p) => p.get(sd + 'Foot').y).sort((a, b) => a - b); base[sd] = ys[Math.floor(ys.length * 0.1)]; }
  const H = (f, sd) => P[f].get(sd + 'Foot').y - base[sd];
  for (const sd of ['Left', 'Right']) {
    const o = sd === 'Left' ? 'Right' : 'Left';
    let last = -99;
    for (let pk = 3; pk < P.length - 3; pk++) {
      const h = H(pk, sd);
      if (h < 0.55 * L || h < H(pk - 1, sd) || h < H(pk + 1, sd) || pk - last < 15) continue;
      let s = pk, e = pk;
      while (s > 1 && H(s, sd) > 0.1 * L && pk - s < 30) s--;
      while (e < P.length - 2 && H(e, sd) > 0.1 * L && e - pk < 30) e++;
      if (pk - s >= 30 || e - pk >= 30) continue; // never came down: not a clean kick
      // support foot planted? (airborne = jump kick)
      const air = H(pk, o) > 0.25 * L;
      // spin: hip heading turns a lot over the kick
      let turn = 0;
      for (let f = s + 1; f <= e; f++) turn += angleY(hipFwd(P[f - 1]), hipFwd(P[f]));
      const spin = Math.abs(turn) > 2.2;
      const heading = horiz(V(P[pk].get(o + 'Foot'), P[pk].get(sd + 'Foot')));
      // front kick: foot travels straight forward; else roundhouse/side
      const kind = spin ? 'spin' : air ? 'jump' : 'kick';
      into.push({ file, P, sd, s: Math.max(0, s - 3), e: Math.min(P.length - 1, e + 3), pk, heading, kind, score: h / L - (air && !spin ? 0.3 : 0) });
      last = pk;
    }
  }
}
const takeK = (list, n, key) => {
  list.sort((a, b) => b.score - a.score);
  const picked = [];
  for (const c of list) { if (picked.length >= n) break; if (picked.some((q) => q.file === c.file && Math.abs(q.pk - c.pk) < 20)) continue; if (picked.filter((q) => q.file === c.file).length >= 2) continue; picked.push(c); }
  return picked.map((c, i) => {
    const name = `${key}_${i}`;
    out[name] = cut(c.P, c.s, c.e, c.heading, { impact: c.pk });
    report.push(`${name}: ${c.file} ${c.sd} ${c.kind} peak ${c.pk} (${c.s}-${c.e}) score ${c.score.toFixed(2)}`);
    return name;
  });
};
const normalKicks = takeK(kicks.filter((k) => k.kind === 'kick'), 7, 'kick');
const spinKicks = takeK(kicks.filter((k) => k.kind === 'spin'), 3, 'spin');
const jumpKicks = takeK(kicks.filter((k) => k.kind === 'jump'), 2, 'jumpkick');
sets.kick.push(...normalKicks);
sets.combo_finisher.push(...normalKicks.slice(0, 3), ...spinKicks, ...jumpKicks);
sets.spinning_heel_kick.push(...(spinKicks.length ? spinKicks : normalKicks.slice(0, 2)));
sets.axe_kick.push(...normalKicks.slice(0, 2));
report.push(`kick candidates: ${kicks.length} (kick ${kicks.filter((k) => k.kind === 'kick').length}, spin ${kicks.filter((k) => k.kind === 'spin').length}, jump ${kicks.filter((k) => k.kind === 'jump').length})`);

// ── the other fighters' own strikes ──
const P2 = (kind, files, lead) => punches2.filter((c) => (!kind || c.kind === kind) && (!files || files.some((f) => c.file.includes(f))) && (lead === undefined || c.lead === lead));
const extra = {
  bag: take(P2(null, ['79_08']), 5, 'bag'),
  rage: take(P2(null, ['56_04', '56_05', '56_06']), 5, 'rage'),
  chop: take(P2(null, ['86_04', '86_05', '86_08']), 5, 'chop'),
  kickb: takeK(kicks2, 6, 'kickb'),
};
// hand-picked: karate reverse punches, two-handed overhead chops and fencing slashes (heading = where the hands go at impact)
for (const [name, file, s, imp, e] of [
  ['reverse_0', '002/02_05', 38, 52, 64], ['reverse_1', '002/02_05', 160, 172, 188], ['reverse_2', '002/02_05', 296, 306, 318], ['reverse_3', '002/02_05', 346, 354, 368],
  ['hammer_0', '002/02_07', 30, 47, 66], ['hammer_1', '002/02_07', 90, 106, 126], ['hammer_2', '002/02_07', 148, 164, 184],
  ['slash_0', '002/02_08', 48, 63, 82], ['slash_1', '002/02_08', 120, 136, 152], ['slash_2', '002/02_08', 190, 208, 218],
]) {
  const P = sample(file), p = P[imp], mid = p.get('LeftHand').clone().add(p.get('RightHand')).multiplyScalar(0.5);
  const ext = (sd) => p.get(sd + 'Arm').distanceTo(p.get(sd + 'Hand')), sd = ext('Left') > ext('Right') ? 'Left' : 'Right';
  out[name] = cut(P, s, e, file.endsWith('05') ? horiz(V(p.get(sd + 'Arm'), p.get(sd + 'Hand'))) : horiz(V(p.get('Hips'), mid)), { impact: imp });
}
report.push('extra ' + JSON.stringify(extra));
// ── gait cycles ──
for (const [name, file, gap] of [['walk', '035/35_01', 18], ['run', '016/16_35', 10], ['walk_bounce', '132/132_42', 14]]) {
  const P = sample(file);
  const y = P.map((p) => p.get('LeftFoot').y);
  const minY = Math.min(...y);
  const legLen = P[0].get('LeftUpLeg').distanceTo(P[0].get('LeftLeg')) + P[0].get('LeftLeg').distanceTo(P[0].get('LeftFoot'));
  const contacts = [];
  for (let f = 2; f < P.length - 2; f++) if (y[f] <= y[f - 1] && y[f] < y[f + 1] && y[f] < minY + 0.12 * legLen && (!contacts.length || f - contacts[contacts.length - 1] > gap)) contacts.push(f);
  report.push(`${name}: ${P.length} frames, raw contacts ${contacts.join(',')}`);
  if (contacts.length < 2) { console.log(report.join('\n')); throw new Error('no gait cycle in ' + name); }
  const mid = Math.max(0, Math.floor(contacts.length / 2) - 1);
  const s = contacts[mid], e = contacts[mid + 1];
  const fwd = V(P[s].get('Hips'), P[e].get('Hips')).setY(0).normalize();
  out[name] = cut(P, s, e - 1, fwd, { loop: true });
  report.push(`${name}: contacts ${contacts.join(',')} -> cycle ${s}-${e} (${e - s} frames)`);
}
// characterful walks: hand-picked cycle, heading follows the hips' own path (these takes wander in a figure eight)
for (const [name, file, s0, e0] of [['walk_posh', '091/91_11', 106, 149], ['walk_macho', '091/91_33', 167, 221], ['walk_slow', '091/91_14', 213, 261], ['walk_cool', '091/91_12', 151, 187]]) {
  const P = sample(file); const dirs = [];
  for (let f = s0; f < e0; f++) dirs.push(V(P[Math.max(0, f - 12)].get('Hips'), P[Math.min(P.length - 1, f + 12)].get('Hips')).setY(0).normalize());
  const n = e0 - s0, frames = dirs.map((d, i) => solve(P[s0 + i], d));
  for (let f = 1; f < n; f++) frames[f].forEach((q, i) => { if (q.dot(frames[f - 1][i]) < 0) q.set(-q.x, -q.y, -q.z, -q.w); });
  for (let k = 0; k < 8; k++) { const t = (k + 1) / 9, f = n - 8 + k; frames[f] = frames[f].map((q, i) => { const h = frames[0][i].clone(); if (h.dot(q) < 0) h.set(-h.x, -h.y, -h.z, -h.w); return q.clone().slerp(h, t); }); }
  out[name] = { loop: true, impact: null, n, q: frames.flatMap((fr) => fr.flatMap((q) => [q.x, q.y, q.z, q.w].map((x) => Math.round(x * 1000) / 1000))) };
}
// clips that looked wrong in the contact sheet (cartwheel instead of a kick, weak hooks, short cross)
const DROP = ['spin_2', 'hook_0', 'hook_3', 'cross_0', 'rage_1', 'rage_2', 'rage_3', 'rage_4', 'chop_3', 'kickb_3', 'kickb_4', 'kickb_5'];
for (const d of DROP) delete out[d];
for (const k in sets) sets[k] = sets[k].filter((c) => !DROP.includes(c));
// ── hits, falls and get-ups (hand-picked windows). The heading turns smoothly from the start of the clip to the
// end, so a fall always ends lying along the fighter's own line and a get-up starts from that same line. ──
function cutTurn(P, s, e, fs, fe, impact = null) {
  let d = Math.atan2(fe.x, fe.z) - Math.atan2(fs.x, fs.z);
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const frames = [];
  for (let f = s; f <= e; f++) {
    const t = (f - s) / (e - s);
    const fwd = fs.clone().applyAxisAngle(UP, d * t * t * (3 - 2 * t));
    frames.push(solve(P[f], fwd));
  }
  for (let f = 1; f < frames.length; f++) frames[f].forEach((q, i) => { if (q.dot(frames[f - 1][i]) < 0) q.set(-q.x, -q.y, -q.z, -q.w); });
  return { loop: false, impact: impact === null ? null : +((impact - s) / (e - s)).toFixed(3), n: frames.length, q: frames.flatMap((fr) => fr.flatMap((q) => [q.x, q.y, q.z, q.w].map((x) => Math.round(x * 1000) / 1000))) };
}
{
  // 'body' = lying: heading from the spine line. head -1: head points away from his front (on his back), +1: ahead
  const spine = (p, head) => horiz(V(p.get('Hips'), p.get('LeftArm').clone().add(p.get('RightArm')).multiplyScalar(0.5))).multiplyScalar(head);
  const add = (set, name, file, s, e, from, to, impact = null) => {
    const P = sample(file);
    const feet = (p) => horiz(V(p.get('Hips'), p.get('LeftFoot').clone().add(p.get('RightFoot')).multiplyScalar(0.5)));
    const h = (f, k) => (k === 'hips' ? hipFwd(P[f]) : k === 'feet' ? feet(P[f]) : spine(P[f], k));
    const fs = h(s, from), fe = h(e, to);
    out[name] = cutTurn(P, s, e, fs, fe, impact);
    (sets[set] ??= []).push(name);
    let d = Math.atan2(fe.x, fe.z) - Math.atan2(fs.x, fs.z); d = Math.atan2(Math.sin(d), Math.cos(d));
    report.push(`${name}: ${file} ${s}-${e} turn ${(d * 57.3).toFixed(0)}`);
  };
  add('hit_head', 'hit_reel', '104/104_13', 73, 88, 'hips', 'hips', 79);
  add('hit_head', 'hit_recoil', '019/19_03', 46, 64, 'hips', 'hips', 56);
  add('hit_head', 'hit_rock', '019/19_03', 91, 111, 'hips', 'hips', 101);
  add('hit_back', 'hit_stagger', '104/104_13', 118, 134, 'hips', 'hips', 127);
  add('hit_body', 'hit_fold', '104/104_13', 98, 114, 'hips', 'hips', 104);
  add('hit_body', 'hit_buckle', '077/77_09', 53, 68, 'hips', 'hips', 60);
  add('hit_back', 'hit_lurch', '104/104_13', 19, 36, 'hips', 'hips', 27);
  add('fall_back', 'fall_flat', '090/90_18', 17, 40, 'hips', -1);
  add('fall_back', 'fall_slip', '090/90_17', 86, 113, 'hips', -1);
  add('fall_back', 'fall_spin', '090/90_16', 86, 122, 'hips', -1);
  add('fall_front', 'fall_face', '090/90_16', 97, 122, 1, 1);
  add('fall_front', 'fall_roll', '085/85_07', 149, 203, 'hips', 'hips');
  add('rise_back', 'rise_sit', '085/85_07', 166, 203, -1, 'hips');
  add('rise_back', 'rise_hand', '140/140_09', 71, 138, 'feet', 'hips');
  add('rise_front', 'rise_push', '139/139_16', 52, 109, 1, 'hips');
  add('rise_front', 'rise_knee', '140/140_01', 72, 125, 1, 'hips');
  add('rise_spin', 'rise_turn', '139/139_16', 60, 109, -1, 'hips');
}
console.log(report.join('\n'));
const ts = `// Generated from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, free for any use;
// created with funding from NSF EIA-0196217), BVH conversion by Bruce Hahne. Retargeted to the fighter rig:
// ${FPS} fps, per frame ${JOINTS.length} local quaternions (x,y,z,w) in joint order below. Rebuild: scratchpad mocap/tools/convert.mjs
export const MOCAP_FPS = ${FPS};
export const MOCAP_JOINTS = ${JSON.stringify(JOINTS)} as const;
export interface MocapClip { loop: boolean; impact: number | null; n: number; q: number[] }
export const CHET_MOCAP: Record<string, MocapClip> = ${JSON.stringify(out)};
/** action -> clip variants (one is picked at random each time the move starts) */
export const CHET_MOCAP_SETS: Record<string, string[]> = ${JSON.stringify(sets)};
`;
fs.writeFileSync(process.argv[2] || 'chetMocap.ts', ts);
console.log('bytes', ts.length);
