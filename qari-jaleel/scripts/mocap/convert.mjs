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
const report = [];
// ── boxing: punches + idle guard ──
{
  const P = sample('014/14_01');
  const ext = (p, side) => { const a = p.get(side + 'Arm'), f = p.get(side + 'ForeArm'), h = p.get(side + 'Hand'); return a.distanceTo(h) / (a.distanceTo(f) + f.distanceTo(h)); };
  const peaks = { Left: [], Right: [] };
  for (const side of ['Left', 'Right']) {
    const e = P.map((p) => ext(p, side));
    for (let f = 8; f < P.length - 8; f++) if (e[f] > 0.93 && e[f] >= e[f - 1] && e[f] >= e[f + 1] && e[f - 5] < 0.8) peaks[side].push(f);
  }
  report.push(`boxing frames ${P.length}, punch peaks L ${peaks.Left.length} R ${peaks.Right.length}`);
  const lead = peaks.Left.length >= peaks.Right.length ? 'Left' : 'Right';
  const rear = lead === 'Left' ? 'Right' : 'Left';
  const punchDir = (f, side) => { const v = V(P[f].get(side + 'Arm'), P[f].get(side + 'Hand')); v.y = 0; return v.normalize(); };
  // heading: average lead-punch direction
  const fwd = new THREE.Vector3();
  peaks[lead].forEach((f) => fwd.add(punchDir(f, lead)));
  fwd.normalize();
  const best = (side) => {
    // a clean punch: other hand quiet, direction close to the heading
    let bf = -1, bs = -1e9;
    for (const f of peaks[side]) {
      if (f < 10 || f > P.length - 12) continue;
      const other = side === 'Left' ? 'Right' : 'Left';
      const quiet = Math.max(...[-6, -3, 0, 3].map((k) => ext(P[f + k], other)));
      const score = punchDir(f, side).dot(fwd) * 2 - quiet;
      if (score > bs) { bs = score; bf = f; }
    }
    return bf;
  };
  const jf = best(lead), cf = best(rear);
  out.jab = cut(P, jf - 7, jf + 8, fwd, { impact: jf });
  out.cross = cut(P, cf - 8, cf + 9, fwd, { impact: cf });
  // idle guard loop: quiet hands, start ~ end
  const poses = P.map((p) => solve(p, fwd));
  let bestS = 0, bestL = 40, bestC = 1e9;
  for (let s = 10; s < P.length - 70; s += 2) {
    for (let L = 30; L <= 60; L += 2) {
      let maxE = 0;
      for (let k = s; k <= s + L; k += 3) maxE = Math.max(maxE, ext(P[k], 'Left'), ext(P[k], 'Right'));
      if (maxE > 0.8) continue;
      const c = poseDist(poses[s], poses[s + L]) + 0.002 * L * 0; 
      if (c < bestC) { bestC = c; bestS = s; bestL = L; }
    }
  }
  out.idle = cut(P, bestS, bestS + bestL, fwd, { loop: true });
  report.push(`lead ${lead}; jab @${jf} cross @${cf}; idle ${bestS}+${bestL} cost ${bestC.toFixed(3)}`);
}
// ── kicks ──
for (const [name, file] of [['kick', '135/135_07'], ['sidekick', '135/135_11']]) {
  const P = sample(file);
  let bestF = -1, bestH = 0, side = 'Left';
  const legLen = P[0].get('LeftUpLeg').distanceTo(P[0].get('LeftLeg')) + P[0].get('LeftLeg').distanceTo(P[0].get('LeftFoot'));
  const base = {};
  for (const sd of ['Left', 'Right']) { const ys = P.map((p) => p.get(sd + 'Foot').y).sort((a, b) => a - b); base[sd] = ys[Math.floor(ys.length * 0.1)]; }
  const H = (f, sd) => P[f].get(sd + 'Foot').y - base[sd];
  for (const sd of ['Left', 'Right']) for (let f = 5; f < P.length - 5; f++) { const h = H(f, sd); if (h > bestH) { bestH = h; bestF = f; side = sd; } }
  let pk = bestF;
  for (let f = 5; f < P.length - 5; f++) { const h = H(f, side); if (h > 0.8 * bestH && h >= H(f - 1, side) && h >= H(f + 1, side)) { pk = f; break; } }
  let s = pk, e = pk;
  while (s > 1 && H(s, side) > 0.1 * legLen) s--;
  while (e < P.length - 2 && H(e, side) > 0.1 * legLen) e++;
  s = Math.max(0, s - 3); e = Math.min(P.length - 1, e + 3);
  const other = side === 'Left' ? 'Right' : 'Left';
  const fwd = V(P[pk].get(other + 'Foot'), P[pk].get(side + 'Foot')).setY(0).normalize();
  out[name] = cut(P, s, e, fwd, { impact: pk });
  report.push(`${name}: ${side} foot, peak ${pk} (${(bestH / legLen).toFixed(2)} leg), cut ${s}-${e}`);
}
// ── gait cycles ──
for (const [name, file, gap] of [['walk', '035/35_01', 18], ['run', '016/16_35', 10]]) {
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
console.log(report.join('\n'));
const ts = `// Generated from the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu, free for any use;
// created with funding from NSF EIA-0196217), BVH conversion by Bruce Hahne. Retargeted to the fighter rig:
// ${FPS} fps, per frame ${JOINTS.length} local quaternions (x,y,z,w) in joint order below. Rebuild: scratchpad mocap/tools/convert.mjs
export const MOCAP_FPS = ${FPS};
export const MOCAP_JOINTS = ${JSON.stringify(JOINTS)} as const;
export interface MocapClip { loop: boolean; impact: number | null; n: number; q: number[] }
export const CHET_MOCAP: Record<string, MocapClip> = ${JSON.stringify(out)};
`;
fs.writeFileSync(process.argv[2] || 'chetMocap.ts', ts);
console.log('bytes', ts.length);
