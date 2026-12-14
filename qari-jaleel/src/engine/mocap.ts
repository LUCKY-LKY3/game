import * as THREE from 'three';
import { CHET_MOCAP, CHET_MOCAP_SETS, type MocapClip } from '../data/chetMocap';
import type { ArticulatedFighterRig } from './fighterRig';

/**
 * Motion-capture layer (test on Chet, v1.0.144). Clips are real recorded movement from the CMU mocap
 * database, retargeted offline (scripts/mocap/convert.mjs) to 10 joint rotations per frame.
 * Gameplay timing is untouched: strike clips are time-warped so the recorded impact frame lands on the
 * move's active frame; walk/run follow the rig's stride-locked gait phase; idle loops on time.
 */
const N = 10;
const qa = Array.from({ length: N }, () => new THREE.Quaternion());
const qb = Array.from({ length: N }, () => new THREE.Quaternion());
const qi = Array.from({ length: N }, () => new THREE.Quaternion());

function read(clip: MocapClip, f: number, out: THREE.Quaternion[]) {
  const o = f * N * 4;
  for (let j = 0; j < N; j++) out[j].set(clip.q[o + j * 4], clip.q[o + j * 4 + 1], clip.q[o + j * 4 + 2], clip.q[o + j * 4 + 3]);
}

/** Sample a clip at u (0..1) into `out` */
function sample(clip: MocapClip, u: number, out: THREE.Quaternion[]) {
  let x: number;
  if (clip.loop) {
    x = (((u % 1) + 1) % 1) * clip.n;
  } else {
    x = THREE.MathUtils.clamp(u, 0, 1) * (clip.n - 1);
  }
  const f0 = Math.floor(x) % clip.n;
  const f1 = clip.loop ? (f0 + 1) % clip.n : Math.min(clip.n - 1, f0 + 1);
  const t = x - Math.floor(x);
  read(clip, f0, out);
  read(clip, f1, qb);
  for (let j = 0; j < N; j++) out[j].slerp(qb[j], t);
}

// strike action -> the move's active-frame ratio (activeStart / duration from HERO_MOVES)
const ACTIVE: Record<string, number> = {
  lp: 0.08 / 0.28,
  lp2: 0.08 / 0.28,
  rp: 0.1 / 0.36,
  kick: 0.09 / 0.34,
  combo_finisher: 0.11 / 0.42,
  spinning_heel_kick: 0.1 / 0.38,
  axe_kick: 0.17 / 0.42,
};
const forced = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('mclip') : null; // debug: ?mclip=hook_0

/** A fresh random variant each time a strike starts (never the same one twice in a row) */
function pickVariant(rig: ArticulatedFighterRig, action: string, phase: number): MocapClip | null {
  const set = CHET_MOCAP_SETS[action];
  if (!set || !set.length) return null;
  if (forced && CHET_MOCAP[forced]) return CHET_MOCAP[forced];
  const ud = rig.root.userData as { mcAction?: string; mcPhase?: number; mcClip?: string; mcLast?: Record<string, string> };
  if (ud.mcAction !== action || phase < (ud.mcPhase ?? 0) - 0.05 || !ud.mcClip) {
    const last = (ud.mcLast ??= {})[action];
    const pool = set.length > 1 ? set.filter((c) => c !== last) : set;
    ud.mcClip = pool[Math.floor(Math.random() * pool.length)];
    ud.mcLast[action] = ud.mcClip;
  }
  ud.mcAction = action;
  ud.mcPhase = phase;
  return CHET_MOCAP[ud.mcClip] ?? null;
}

const KICKS = new Set(['kick', 'combo_finisher', 'spinning_heel_kick', 'axe_kick']);
const IDENT = new THREE.Quaternion();
const _lean = new THREE.Quaternion();
const _ax = new THREE.Vector3();
const _down = new THREE.Vector3();
const _d1 = new THREE.Vector3();
const _d2 = new THREE.Vector3();
const _tq = new THREE.Quaternion();
const legCache = new WeakMap<MocapClip, number>();
/** Which leg kicks in this clip: the hip joint (6 = rig left hip, 8 = right) furthest from hanging down at impact */
function kickLeg(clip: MocapClip): number {
  let leg = legCache.get(clip);
  if (leg !== undefined) return leg;
  sample(clip, clip.impact ?? 0.5, qi);
  const lift = (j: number) => _down.set(0, -1, 0).applyQuaternion(qi[j]).y; // -1 hanging, higher = raised
  leg = lift(6) > lift(8) ? 6 : 8;
  legCache.set(clip, leg);
  return leg;
}

/** Returns true if a mocap pose was applied (the caller then skips its procedural extras). */
export function applyMocap(rig: ArticulatedFighterRig, action: string, phase: number, time: number): boolean {
  const C = CHET_MOCAP;
  if (action !== (rig.root.userData as { mcAction?: string }).mcAction && ACTIVE[action] === undefined) (rig.root.userData as { mcAction?: string }).mcAction = action;
  if (action === 'idle') {
    sample(C.idle, time / (C.idle.n / 30), qa);
  } else if (action === 'walk_fwd' || action === 'walk_back' || action === 'walk') {
    const ph = rig.gaitPhase ?? time * 11.5;
    sample(C.walk, ph / (Math.PI * 2), qa);
    // slow shuffles ease toward the guard stance
    const amp = THREE.MathUtils.clamp(rig.gaitAmp ?? 1, 0, 1);
    if (amp < 1) {
      sample(C.idle, time / (C.idle.n / 30), qi);
      for (let j = 0; j < N; j++) qa[j].copy(qi[j].slerp(qa[j], amp));
    }
  } else if (action === 'sprint') {
    sample(C.run, (rig.gaitPhase ?? time * 19) / (Math.PI * 2), qa);
  } else if (ACTIVE[action] !== undefined) {
    const clip = pickVariant(rig, action, phase);
    if (!clip) return false;
    const ar = ACTIVE[action];
    const imp = clip.impact ?? 0.5;
    if (KICKS.has(action)) {
      // Stretched-out kicks: reach full extension at the active frame, HOLD it there, then recover
      const hold = 0.32; // share of the move spent posed at full stretch
      const u =
        phase < ar ? (phase / ar) * imp
        : phase < ar + hold ? imp + ((phase - ar) / hold) * 0.04 * (1 - imp)
        : imp + 0.04 * (1 - imp) + ((phase - ar - hold) / Math.max(0.01, 1 - ar - hold)) * 0.96 * (1 - imp);
      sample(clip, u, qa);
      // straighten the kicking knee around the impact so the leg is long, not chambered
      const leg = kickLeg(clip);
      const rise = THREE.MathUtils.smoothstep(phase, ar * 0.45, ar);
      const fall = 1 - THREE.MathUtils.smoothstep(phase, ar + hold, ar + hold + 0.16);
      const w = rise * fall;
      if (w > 0) {
        // aim the whole leg along the hip->foot line (keeps the kick's target height), knee straight
        _d1.set(0, -1, 0).applyQuaternion(qa[leg]);
        _d2.set(0, -1, 0).applyQuaternion(_tq.copy(qa[leg]).multiply(qa[leg + 1]));
        _d1.add(_d2).normalize();
        _tq.setFromUnitVectors(_down.set(0, -1, 0), _d1);
        qa[leg].slerp(_tq, w * 0.92);
        qa[leg + 1].slerp(IDENT, w * 0.92);
        // lean the chest back to counterbalance the long leg
        qa[1].slerp(_lean.setFromAxisAngle(_ax.set(1, 0, 0), -0.18).premultiply(qa[1]), w * 0.6);
      }
    } else {
      const u = phase < ar ? (phase / ar) * imp : imp + ((phase - ar) / (1 - ar)) * (1 - imp);
      sample(clip, u, qa);
    }
  } else {
    return false;
  }
  const J = [rig.hips, rig.torso, rig.leftShoulder, rig.leftElbow, rig.rightShoulder, rig.rightElbow, rig.leftHip, rig.leftKnee, rig.rightHip, rig.rightKnee];
  for (let j = 0; j < N; j++) J[j].quaternion.copy(qa[j]);
  return true;
}
