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
  attack: 0.36, // cousins: their hit lands 0.08-0.22 s into the swing
};
const rawClip = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).has('clip') : false; // debug: ?clip=slash_0 plays a clip straight, phase 0..1
const forced = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('mclip') : null; // debug: ?mclip=hook_0

/** A fresh random variant each time a strike starts (never the same one twice in a row) */
function pickVariant(rig: ArticulatedFighterRig, action: string, phase: number): MocapClip | null {
  const set = movesOf(rig).sets[action] ?? CHET_MOCAP_SETS[action];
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

/**
 * Every fighter moves his own way (v1.0.151): his strikes, his walk, his stance. Anything not listed uses Chet's kung fu set.
 * idle null = keep the keyed stance of his fighting style (they are full of character already).
 */
interface Moves {
  idle: string | null;
  idleRate?: number;
  walk: string;
  sets: Record<string, string[]>;
}
const CHET: Moves = { idle: 'idle', walk: 'walk', sets: CHET_MOCAP_SETS };
const MOVES: Record<string, Moves> = {
  // Fady, axe man and gentleman: open-handed fencing slaps, overhead chops, a lavish walk
  qari_jaleel: {
    idle: null,
    walk: 'walk_posh',
    sets: {
      lp: ['slash_0', 'slash_1', 'jab_1', 'jab_2'],
      lp2: ['slash_1', 'slash_2', 'chop_0', 'cross_1'],
      rp: ['hammer_0', 'hammer_1', 'chop_1', 'chop_2'],
      kick: ['kickb_1', 'kick_0', 'kick_2', 'kick_4'],
      combo_finisher: ['hammer_0', 'hammer_1', 'hammer_2'],
    },
  },
  // Saf, pehelwan: karate-strong straight blows, chops and hammer fists, a macho strut
  rebel_aviator: {
    idle: null,
    walk: 'walk_macho',
    sets: {
      lp: ['reverse_0', 'reverse_1', 'chop_4', 'jab_0'],
      lp2: ['reverse_1', 'reverse_2', 'chop_1'],
      rp: ['chop_0', 'chop_2', 'hammer_1', 'hook_1'],
      kick: ['kick_1', 'kick_3', 'kickb_2'],
      combo_finisher: ['hammer_2', 'reverse_3', 'hammer_0'],
    },
  },
  // Jav, lazy giant: slow haymakers and clubbing blows, trudges along
  rebel_tactician: {
    idle: null,
    walk: 'walk_slow',
    sets: {
      lp: ['chop_4', 'hook_1', 'slash_1'],
      lp2: ['hook_2', 'chop_1', 'bag_1'],
      rp: ['hammer_0', 'hammer_2', 'upper_0'],
      kick: ['kickb_1', 'kickb_2', 'kick_5'],
      combo_finisher: ['hammer_1', 'hammer_2', 'hammer_0'],
    },
  },
  // Jam, boxer: jabs, crosses, hooks and a lot of uppercuts, always bouncing
  rebel_enforcer: {
    idle: 'idle',
    idleRate: 1.5,
    walk: 'walk_bounce',
    sets: {
      lp: ['jab_0', 'jab_1', 'jab_2', 'jab_3'],
      lp2: ['cross_1', 'cross_2', 'cross_3', 'hook_1', 'bag_1'],
      rp: ['upper_0', 'upper_1', 'upper_2', 'bag_0', 'hook_2'],
      kick: ['kick_2', 'kick_4', 'kick_6'],
      combo_finisher: ['bag_0', 'rage_0', 'upper_1', 'upper_0'],
    },
  },
  // Immy, kalari charmer: quick slaps, big kicks and spins, walks like he owns the street
  rebel_shadow: {
    idle: null,
    walk: 'walk_cool',
    sets: {
      lp: ['slash_0', 'jab_0', 'jab_3', 'slash_1'],
      lp2: ['slash_2', 'reverse_0', 'cross_2'],
      rp: ['slash_2', 'upper_2', 'hook_1', 'chop_2'],
      kick: ['kick_0', 'kick_1', 'kick_3', 'kick_5', 'kick_6', 'kickb_1', 'kickb_2'],
      combo_finisher: ['slash_0', 'slash_1', 'slash_2'],
      spinning_heel_kick: ['spin_0', 'spin_1', 'kickb_0'],
    },
  },
};
// The arcade bosses, meaner cousins of the same ideas
MOVES.boss_sam = { idle: null, walk: 'walk_macho', sets: { lp: ['chop_4', 'hook_1', 'reverse_0'], lp2: ['chop_1', 'hook_2'], rp: ['hammer_0', 'hammer_1', 'chop_0'], kick: ['kick_1', 'kickb_2'], combo_finisher: ['hammer_1', 'hammer_2'] } };
MOVES.boss_mirchi = { idle: null, walk: 'walk_cool', sets: { lp: ['slash_0', 'jab_1', 'slash_1'], lp2: ['slash_2', 'cross_2'], rp: ['slash_1', 'upper_2', 'chop_2'], combo_finisher: ['spin_0', 'spin_1', 'kickb_0'], spinning_heel_kick: ['spin_0', 'spin_1', 'kickb_0'] } };
MOVES.boss_bhim = { idle: 'idle', idleRate: 0.8, walk: 'walk_macho', sets: { lp: ['jab_0', 'jab_2', 'jab_3'], lp2: ['cross_1', 'cross_3', 'hook_1'], rp: ['upper_0', 'upper_1', 'hook_2', 'bag_0'], kick: ['kick_2', 'kick_4'], combo_finisher: ['bag_0', 'rage_0', 'upper_1'] } };
MOVES.boss_bagula = { idle: 'idle', idleRate: 0.6, walk: 'walk_posh', sets: { lp: ['reverse_0', 'jab_0', 'slash_0'], lp2: ['reverse_1', 'chop_4'], rp: ['reverse_2', 'reverse_3', 'chop_1'] } };
MOVES.boss_mooch = { idle: null, walk: 'walk_macho', sets: { lp: ['chop_4', 'slash_0', 'reverse_1'], lp2: ['chop_0', 'hook_2', 'slash_2'], rp: ['hammer_0', 'hammer_2', 'chop_2'], kick: ['kick_1', 'kickb_1', 'kickb_2'], combo_finisher: ['hammer_0', 'hammer_1', 'hammer_2'] } };
const movesOf = (rig: ArticulatedFighterRig): Moves => (rig.root.userData as { moves?: Moves }).moves ?? MOVES[(rig.root.userData as { fighterId?: string }).fighterId ?? ''] ?? CHET;
/** his standing guard, or null when his stance is keyed */
function sampleGuard(rig: ArticulatedFighterRig, time: number, out: THREE.Quaternion[]): boolean {
  const m = movesOf(rig);
  if (!m.idle) return false;
  const c = CHET_MOCAP[m.idle];
  sample(c, (time * (m.idleRate ?? 1)) / (c.n / 30), out);
  return true;
}
const isKick = (rig: ArticulatedFighterRig) => /^(kick|spin|jump)/.test((rig.root.userData as { mcClip?: string }).mcClip ?? '');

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

// ── Hits, falls and get-ups (v1.0.150) ──────────────────────────────────────────────────────────────
interface FallState {
  fall: MocapClip;
  rise: MocapClip | null; // null: the fall clip already rolls back up to his feet
  phase: number;
  stage: 'down' | 'rise' | 'ko';
  t0: number; // KO clock / start of the get-up tail
  u: number; // progress of the get-up (or of a roll)
  front: boolean;
  downAt: number; // knockdown phase at which he hit the floor (-1: still falling)
  u0: number; // roll: how far it got in the air
}
interface HitState {
  clip: MocapClip;
  back: boolean; // struck from behind
  phase: number;
}
// The knockdown timer stands still while he is in the air, so the fall itself runs on its own clock
const FALL_TIME = 0.48; // seconds from the blow to lying down
const FALL_END = 0.42; // at the latest he is down by this share of the knockdown
const RISE_AT_END = 0.6; // how far the get-up is when he regains control; the rest plays out over the idle
const TAIL = 0.42; // seconds for that rest (dropped the moment he does anything else)
const KO_FALL = 0.62;
const KO_CLIPS = ['fall_flat', 'fall_slip', 'fall_spin'];

const lastPick: Record<string, string> = {};
function pickFrom(key: string, set: string[]): string {
  const want = forced?.split(',').find((c) => set.includes(c)); // ?mclip=fall_flat,rise_hand
  if (want) return want;
  const pool = set.length > 1 ? set.filter((c) => c !== lastPick[key]) : set;
  return (lastPick[key] = pool[Math.floor(Math.random() * pool.length)]);
}

function startFall(front: boolean, ko: boolean, time: number): FallState {
  const S = CHET_MOCAP_SETS;
  const name = front ? (ko ? 'fall_face' : pickFrom('fall_front', S.fall_front)) : pickFrom('fall_back', ko ? KO_CLIPS : S.fall_back);
  const riseSet = name === 'fall_roll' ? null : name === 'fall_spin' ? S.rise_spin : name === 'fall_face' ? S.rise_front : name === 'fall_slip' ? ['rise_sit'] : S.rise_back;
  return {
    fall: CHET_MOCAP[name],
    rise: riseSet ? CHET_MOCAP[pickFrom('rise_' + name, riseSet)] : null,
    phase: 0,
    stage: ko ? 'ko' : 'down',
    t0: time,
    u: 0,
    front: front || name === 'fall_spin',
    downAt: -1,
    u0: 0,
  };
}

const _hx = new THREE.Vector3(1, 0, 0);
const _hy = new THREE.Vector3(0, 1, 0);
const easeOut = (x: number) => 1 - (1 - x) * (1 - x);

/** Poses the joints for being hit, falling, lying and getting up. Returns false when none of that is going on. */
function applyDown(rig: ArticulatedFighterRig, action: string, phase: number, time: number, pushed: number): boolean {
  const ud = rig.root.userData as { mcFall?: FallState | null; mcHit?: HitState | null; bodyGround?: boolean; mcAction?: string };
  ud.bodyGround = false;
  const head = rig.headGroup.rotation;

  if (action === 'hitstun' || action === 'thrown') {
    ud.mcFall = null;
    let h = ud.mcHit;
    if (!h || phase < h.phase - 0.05) {
      const back = pushed > 0.3;
      const key = back ? 'hit_back' : rig.hitKind === 1 ? 'hit_body' : 'hit_head';
      h = ud.mcHit = { clip: CHET_MOCAP[pickFrom(key, CHET_MOCAP_SETS[key])], back, phase };
    }
    h.phase = phase;
    // straight to the hardest part of the recoil, then recover toward the guard
    const imp = h.clip.impact ?? 0.4;
    const u = phase < 0.25 ? imp * (0.45 + 0.55 * easeOut(phase / 0.25)) : imp + ((phase - 0.25) / 0.75) * (1 - imp);
    sample(h.clip, u, qa);
    if (h.clip === CHET_MOCAP.hit_recoil || h.clip === CHET_MOCAP.hit_rock) {
      // recorded being pulled by the arm: bring the arms half way back to his guard
      if (sampleGuard(rig, time, qi)) for (let j = 2; j < 6; j++) qa[j].slerp(qi[j], 0.55);
    }
    const toGuard = THREE.MathUtils.smoothstep(phase, 0.55, 1) * 0.75;
    if (toGuard > 0) {
      if (sampleGuard(rig, time, qi)) for (let j = 0; j < N; j++) qa[j].slerp(qi[j], toGuard);
    }
    // the blow itself: chest snaps away from it (the head snap is keyed per hit location in fighterRig)
    const snap = phase < 0.22 ? easeOut(phase / 0.22) : Math.pow(1 - (phase - 0.22) / 0.78, 1.6);
    if (h.back) {
      head.set(-0.35 * snap, 0, 0);
    } else if (rig.hitKind === 1) {
      qa[1].multiply(_tq.setFromAxisAngle(_hx, 0.32 * snap));
    } else {
      qa[1].multiply(_tq.setFromAxisAngle(_hy, (rig.hitKind === 3 ? 1 : -1) * 0.42 * snap));
      qa[1].multiply(_tq.setFromAxisAngle(_hx, (h.clip === CHET_MOCAP.hit_reel ? -0.2 : -0.36) * snap));
    }
    return true;
  }
  ud.mcHit = null;

  if (action === 'knockdown') {
    let f = ud.mcFall;
    if (!f || f.stage !== 'down' || phase < f.phase - 0.05) f = ud.mcFall = startFall(pushed > 0.3, false, time);
    f.phase = phase;
    if (!f.rise) {
      if (phase < 0.03) f.u0 = Math.min(0.22, (time - f.t0) * 0.55);
      f.u = f.u0 + phase * (0.84 - f.u0);
      sample(f.fall, f.u, qa);
      head.set(f.u < 0.4 ? 0.6 : 0.2, 0, 0); // tucked for the roll
    } else {
      const down = Math.min(1, Math.max(phase / FALL_END, (time - f.t0) / FALL_TIME));
      sample(f.fall, down, qa);
      if (down >= 1 && f.downAt < 0) f.downAt = phase;
      if (f.downAt >= 0) {
        // a beat on the floor, then up
        const from = Math.min(0.6, f.downAt + 0.14);
        f.u = Math.max(0, (phase - from) / (1 - from)) * RISE_AT_END;
        const toRise = THREE.MathUtils.smoothstep(phase, from - 0.08, from + 0.08);
        if (toRise > 0) {
          sample(f.rise, f.u, qi);
          for (let j = 0; j < N; j++) qa[j].slerp(qi[j], toRise);
        }
      }
      const lie = THREE.MathUtils.smoothstep(down, 0.35, 0.9) * (1 - f.u / RISE_AT_END);
      if (f.front) head.set(-0.5 * lie, 0.55 * lie, 0);
      else head.set(0.45 * Math.sin(Math.min(1, down) * Math.PI) + 0.12 * lie + 0.15 * (1 - lie), 0.2 * lie, 0.1 * lie);
    }
    ud.bodyGround = true;
    return true;
  }

  if (action === 'ko') {
    let f = ud.mcFall;
    if (!f) f = ud.mcFall = startFall(pushed > 0.3, true, time);
    else if (f.stage !== 'ko') {
      // finished off while already going down: carry on from there
      f.t0 = f.stage === 'down' && f.rise ? Math.min(f.t0, time - (f.phase / FALL_END) * KO_FALL) : time;
      if (!f.rise) f.fall = CHET_MOCAP.fall_face;
      f.stage = 'ko';
    }
    const down = THREE.MathUtils.clamp((time - f.t0) / KO_FALL, 0, 1);
    sample(f.fall, down, qa);
    if (f.fall === CHET_MOCAP.fall_slip) {
      // lands with his legs in the air: let them flop down
      const flop = THREE.MathUtils.smoothstep(time - f.t0, KO_FALL * 0.95, KO_FALL + 0.4);
      if (flop > 0) {
        sample(CHET_MOCAP.fall_flat, 1, qi);
        for (let j = 0; j < N; j++) qa[j].slerp(qi[j], flop);
      }
    }
    const lie = THREE.MathUtils.smoothstep(down, 0.35, 0.9);
    const loll = Math.sin(time * 1.7) * 0.07 * lie;
    if (f.front) head.set(-0.4 * lie, 0.75 * lie + loll, 0);
    else head.set(0.45 * Math.sin(down * Math.PI) + 0.08 * lie, 0.35 * lie + loll, 0.14 * lie);
    ud.bodyGround = true;
    return true;
  }

  // getting up: `wakeup` in Arcade, and the last part of it over the idle once he can act again
  const f = ud.mcFall;
  const moving = action.startsWith('walk') || action === 'sprint';
  if (!f || f.stage === 'ko' || (action !== 'wakeup' && action !== 'idle' && !moving)) {
    ud.mcFall = null;
    return false;
  }
  if (f.stage === 'down') {
    f.stage = 'rise';
    f.t0 = time;
    f.phase = f.u;
  }
  if (moving) return false; // already on the move: riseIntoStep blends the get-up into the walk
  const k = action === 'wakeup' ? phase : THREE.MathUtils.clamp((time - f.t0) / TAIL, 0, 1);
  f.u = Math.max(f.u, f.phase + (1 - f.phase) * k);
  if (f.u >= 0.999) {
    ud.mcFall = null;
    if (action === 'idle') return false;
  }
  sample(f.rise ?? f.fall, f.u, qa);
  const settle = THREE.MathUtils.smoothstep(k, 0.6, 1);
  if (settle > 0) {
    if (sampleGuard(rig, time, qi)) for (let j = 0; j < N; j++) qa[j].slerp(qi[j], settle);
  }
  head.set(0.15 * (1 - k), 0, 0);
  ud.bodyGround = true;
  return true;
}

/** Walking or running off before the get-up is finished: he comes up into the stride instead of popping upright */
function riseIntoStep(rig: ArticulatedFighterRig, time: number) {
  const ud = rig.root.userData as { mcFall?: FallState | null; bodyGround?: boolean };
  const f = ud.mcFall;
  if (!f || f.stage !== 'rise') return;
  const k = THREE.MathUtils.clamp((time - f.t0) / 0.3, 0, 1);
  if (k >= 1) {
    ud.mcFall = null;
    return;
  }
  f.u = Math.max(f.u, f.phase + (1 - f.phase) * k);
  sample(f.rise ?? f.fall, f.u, qi);
  const w = 1 - THREE.MathUtils.smoothstep(k, 0.1, 1);
  for (let j = 0; j < N; j++) qa[j].slerp(qi[j], w);
  ud.bodyGround = true;
}

// What can touch the floor when he is not simply standing: joint, offset in its local space, radius
const _bp = new THREE.Vector3();
const GIRTH: Record<string, number> = { qari_jaleel: 0.88, rebel_aviator: 1.2, rebel_tactician: 1.5, rebel_enforcer: 0.9, rebel_shadow: 0.84, boss_sam: 1.8, boss_mirchi: 1.1, boss_bhim: 1.85, boss_bagula: 1.3, boss_mooch: 2.2 };
/** Rest the body on the floor by its lowest point (feet, knees, seat, back, elbows, hands or head) */
export function settleBody(rig: ArticulatedFighterRig) {
  const r = rig;
  const g = (rig.root.userData as { girth?: number }).girth ?? GIRTH[(rig.root.userData as { fighterId?: string }).fighterId ?? ''] ?? 1; // how thick he is next to Chet
  const pts: [THREE.Object3D, number, number, number, number][] = [
    [r.headGroup, 0, 0.16, 0, 0.15],
    [r.torso, 0, 0.36, 0, 0.17],
    [r.torso, 0, 0.08, 0, 0.17],
    [r.torso, 0.17, 0.42, 0, 0.09],
    [r.torso, -0.17, 0.42, 0, 0.09],
    [r.hips, 0, 0.02, 0, 0.18],
    [r.leftElbow, 0, 0, 0, 0.055],
    [r.rightElbow, 0, 0, 0, 0.055],
    [r.leftElbow, 0, -0.35, 0, 0.08],
    [r.rightElbow, 0, -0.35, 0, 0.08],
    [r.leftKnee, 0, 0, 0, 0.08],
    [r.rightKnee, 0, 0, 0, 0.08],
  ];
  r.bodyRoot.position.y = 0;
  r.root.updateMatrixWorld(true);
  const rootY = r.root.matrixWorld.elements[13];
  let low = Infinity;
  for (const [o, x, y, z, rad] of pts) low = Math.min(low, o.localToWorld(_bp.set(x, y, z)).y - rad * g);
  for (const sp of (r.root.userData.solePoints as THREE.Object3D[] | undefined) ?? []) low = Math.min(low, sp.getWorldPosition(_bp).y);
  r.bodyRoot.position.y = 0.006 - (low - rootY);
}

/** `pushed`: ground speed along his facing (> 0 = shoved forward, so the blow came from behind).
 * Returns true if a mocap pose was applied (the caller then skips its procedural extras). */
export function applyMocap(rig: ArticulatedFighterRig, action: string, phase: number, time: number, pushed = 0): boolean {
  const C = CHET_MOCAP;
  const raw = rawClip ? C[new URLSearchParams(window.location.search).get('clip') ?? ''] : null;
  if (action !== (rig.root.userData as { mcAction?: string }).mcAction && ACTIVE[action] === undefined) (rig.root.userData as { mcAction?: string }).mcAction = action;
  if (raw) sample(raw, phase, qa);
  else if (applyDown(rig, action, phase, time, pushed)) {
    // hit, falling, lying or getting up
  } else if (action === 'idle') {
    if (!sampleGuard(rig, time, qa)) return false; // keyed stance
  } else if (action === 'walk_fwd' || action === 'walk_back' || action === 'walk') {
    const ph = rig.gaitPhase ?? time * 11.5;
    sample(C[movesOf(rig).walk], ph / (Math.PI * 2), qa);
    // slow shuffles ease toward the guard stance
    const amp = THREE.MathUtils.clamp(rig.gaitAmp ?? 1, 0, 1);
    if (amp < 1) {
      if (sampleGuard(rig, time, qi)) for (let j = 0; j < N; j++) qa[j].copy(qi[j].slerp(qa[j], amp));
    }
  } else if (action === 'sprint') {
    sample(C.run, (rig.gaitPhase ?? time * 19) / (Math.PI * 2), qa);
  } else if (ACTIVE[action] !== undefined) {
    const clip = pickVariant(rig, action, phase);
    if (!clip) return false;
    const ar = ACTIVE[action];
    const imp = clip.impact ?? 0.5;
    if (KICKS.has(action) && isKick(rig)) {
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
      // cousins swing out of a held wind-up, so skip the clip's own slow start
      const from = action === 'attack' ? 0.45 * imp : 0;
      const u = phase < ar ? from + (phase / ar) * (imp - from) : imp + ((phase - ar) / (1 - ar)) * (1 - imp);
      sample(clip, u, qa);
    }
  } else {
    return false;
  }
  if (action.startsWith('walk') || action === 'sprint') riseIntoStep(rig, time);
  const J = [rig.hips, rig.torso, rig.leftShoulder, rig.leftElbow, rig.rightShoulder, rig.rightElbow, rig.leftHip, rig.leftKnee, rig.rightHip, rig.rightKnee];
  for (let j = 0; j < N; j++) J[j].quaternion.copy(qa[j]);
  return true;
}
