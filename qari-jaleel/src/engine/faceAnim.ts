import * as THREE from 'three';

/**
 * Living faces for sculpted heads (v1.0.149, Chet first). The head mesh carries expression morphs made in
 * scripts/body/chet_head.py; this picks how much of each to show from what the fighter is doing:
 * blinking and glancing about when calm, gritted teeth on strikes, a wince when hit, a smirk when he wins,
 * and a moving mouth while his speech bubble is up. Debug: ?expr=blink|grit|pain|jaw|smirk|brow|talk|dazed
 */
export interface FaceState {
  mesh: THREE.Mesh;
  /** morph name (with L/R for one-sided ones) -> index */
  idx: Record<string, number>;
  cur: Record<string, number>;
  last: number;
  nextBlink: number;
  blinkT: number;
  nextGlance: number;
  glance: number;
  nextSmirk: number;
  smirkT: number;
  /** speech: the bubble being spoken, seconds into it and how long the mouth moves */
  bubble: object | null;
  talkT: number;
  talkLen: number;
  /** eyes lead the head: -1..1, set by the engine when he is watching someone */
  watch: number | null;
}

export function newFaceState(mesh: THREE.Mesh, names: string[]): FaceState {
  const idx: Record<string, number> = {};
  names.forEach((n, i) => (idx[n] = i));
  return { mesh, idx, cur: {}, last: 0, nextBlink: 1 + Math.random() * 3, blinkT: -1, nextGlance: 2, glance: 0, nextSmirk: 6 + Math.random() * 10, smirkT: 0, bubble: null, talkT: 0, talkLen: 0, watch: null };
}

const FORCED = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('expr') : null;
const STRIKES = new Set(['lp', 'lp2', 'rp', 'kick', 'sweep', 'back_elbow', 'jump_kick', 'clinch_knee', 'axe_kick', 'dash_attack', 'throw_weapon']);
const BIG = new Set(['combo_finisher', 'spinning_heel_kick', 'tornado_kick', 'flying_side_kick', 'jump_slam', 'rage_art', 'panic_special', 'finisher_slam', 'throw_execute', 'throw_slam', 'throw_suplex', 'rescue_dropkick']);
const HURT = new Set(['hitstun', 'thrown', 'grabbed_struggle', 'squeezed']);

/** Tell a face which speech bubble (if any) is his right now */
export function setTalking(f: FaceState | null | undefined, bubble: { speaker: string; text: string } | null, name: string) {
  if (!f) return;
  const mine = bubble && bubble.speaker === name ? bubble : null;
  // engines may copy the bubble object each frame, so compare the words
  if (mine && (f.bubble as { text?: string } | null)?.text !== mine.text) {
    f.talkT = 0;
    f.talkLen = Math.min(4.5, 0.35 + mine.text.length * 0.055);
  }
  f.bubble = mine;
}

export function animateFace(f: FaceState, action: string, phase: number, hitFlash: number) {
  const now = performance.now() / 1000;
  const dt = Math.min(0.1, Math.max(0, now - (f.last || now - 1 / 60)));
  f.last = now;
  const t: Record<string, number> = {};
  const put = (k: string, v: number) => (t[k] = Math.max(t[k] ?? 0, v));
  const both = (k: string, v: number) => {
    put(k + 'L', v);
    put(k + 'R', v);
  };
  let rate = 13;
  let calm = false;
  const a = FORCED ? 'forced' : action;

  if (FORCED) {
    if (FORCED === 'dazed') {
      both('blink', 0.55);
      put('jaw', 0.35);
      both('brow', 0.6);
    } else if (FORCED === 'smirk') {
      put('smirkL', 1);
      put('browR', 0.7);
    } else if (FORCED === 'blink' || FORCED === 'brow') both(FORCED, 1);
    else if (FORCED !== 'talk') put(FORCED, 1);
  } else if (HURT.has(a) || hitFlash > 0.35) {
    put('pain', 1);
    rate = 34;
  } else if (a === 'knockdown') {
    put('pain', phase < 0.45 ? 1 : 0.25);
    if (phase >= 0.45) {
      both('blink', 0.8);
      put('jaw', 0.25);
    }
    rate = 20;
  } else if (a === 'ko') {
    both('blink', 1);
    put('jaw', 0.45);
    rate = 8;
  } else if (a === 'wakeup' || a === 'coughing') {
    both('blink', 0.45);
    put('grit', 0.35);
    put('jaw', 0.2);
  } else if (a === 'roar') {
    put('jaw', 1);
    put('grit', 0.5);
    rate = 24;
  } else if (BIG.has(a)) {
    // a shout as the big one lands
    const hit = Math.max(0, 1 - Math.abs(phase - 0.38) / 0.3);
    put('grit', 1 - 0.55 * hit);
    put('jaw', 0.75 * hit);
    rate = 30;
  } else if (STRIKES.has(a)) {
    put('grit', phase < 0.75 ? 1 : 0.5);
    rate = 30;
  } else if (a === 'block' || a === 'parry' || a === 'clinch' || a === 'sidestep_in' || a === 'sidestep_out') {
    put('grit', 0.6);
    rate = 22;
  } else if (a === 'sprint' || a === 'jump') {
    put('grit', 0.25);
    put('jaw', 0.18);
  } else if (a === 'victory' || a === 'high_five') {
    put('smirkL', 1);
    put('smirkR', 0.35);
    put('browR', 0.8);
    calm = true;
  } else {
    calm = true;
    if (a.startsWith('powerup')) {
      put('smirkL', 0.8);
      put('browR', 0.5);
    }
  }

  // speech: open and close with an uneven rhythm, settling between words
  f.talkT += dt;
  const talking = FORCED === 'talk' || (f.bubble !== null && f.talkT < f.talkLen);
  if (talking && !HURT.has(a) && a !== 'ko') {
    const s = now * 1.0;
    const word = Math.sin(s * 5.1) + 0.6 * Math.sin(s * 8.3 + 1) > -0.75 ? 1 : 0.15;
    put('jaw', word * (0.18 + 0.42 * Math.abs(Math.sin(s * 10.5) * Math.cos(s * 3.7 + 0.6))));
    put('browR', 0.35 + 0.3 * Math.sin(s * 2.3));
    rate = Math.max(rate, 24);
  }

  if (calm && !FORCED) {
    // the odd smug half-smile when nothing is happening
    f.nextSmirk -= dt;
    if (f.nextSmirk <= 0) {
      f.smirkT = 1.6;
      f.nextSmirk = 9 + Math.random() * 12;
    }
    if (f.smirkT > 0) {
      f.smirkT -= dt;
      put('smirkL', 0.75);
      put('browR', 0.45);
    }
  }
  // eyes: on whoever he is watching, otherwise small glances
  f.nextGlance -= dt;
  if (f.nextGlance <= 0) {
    f.nextGlance = 0.7 + Math.random() * 2.4;
    f.glance = Math.random() < 0.45 ? 0 : (Math.random() - 0.5) * 1.3;
  }
  const look = FORCED === 'look' ? 1 : THREE.MathUtils.clamp((f.watch ?? 0) + (calm ? f.glance : 0) * (f.watch === null ? 1 : 0.35), -1, 1);

  const infl = f.mesh.morphTargetInfluences;
  if (!infl) return;
  const k = 1 - Math.exp(-rate * dt);
  for (const n in f.idx) {
    const goal = n === 'look' ? look : (t[n] ?? 0);
    f.cur[n] = (f.cur[n] ?? 0) + (goal - (f.cur[n] ?? 0)) * (n === 'look' ? 1 - Math.exp(-28 * dt) : k);
    infl[f.idx[n]] = f.cur[n];
  }
  // blink on top: fast shut, slower open, sometimes a double
  if (!FORCED) {
    f.nextBlink -= dt;
    if (f.nextBlink <= 0 && f.blinkT < 0) {
      f.blinkT = 0;
      f.nextBlink = Math.random() < 0.18 ? 0.28 : 1.8 + Math.random() * 3.6;
    }
    if (f.blinkT >= 0) {
      f.blinkT += dt;
      const b = f.blinkT < 0.06 ? f.blinkT / 0.06 : Math.max(0, 1 - (f.blinkT - 0.08) / 0.12);
      const room = Math.max(0, 1 - 0.95 * f.cur.pain - 0.34 * f.cur.grit); // lids already part shut
      for (const s of ['blinkL', 'blinkR']) infl[f.idx[s]] = Math.max(f.cur[s], Math.min(1, b) * room);
      if (f.blinkT > 0.2) f.blinkT = -1;
    }
    if (f.cur.pain > 0.02) for (const s of ['blinkL', 'blinkR']) infl[f.idx[s]] = Math.min(infl[f.idx[s]], 1 - 0.95 * f.cur.pain);
  }
}
