import * as THREE from 'three';

/**
 * Lightweight "active ragdoll" layer: spring-damper wobble added on top of the keyed pose.
 * Hits add impulses (direction and strength depend on where and how hard), airborne cousins go limp,
 * landings kick the body. Works on both hero and cousin rigs (they share joint names).
 */
interface Spring {
  p: number;
  v: number;
}
interface JiggleState {
  spine: Spring; // tilt toward / away from the hit (world X)
  spineFwd: Spring; // fold forward / back
  head: Spring;
  headFwd: Spring;
  armL: Spring;
  armR: Spring;
  limp: number; // 0..1, limbs go floppy while airborne
  limbs: Spring[]; // loose limb springs: armL, armR, armLz, armRz, hipL, hipR, kneeL, kneeR, headX
  seed: number;
}
interface JointRig {
  torso: THREE.Group;
  headGroup: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  hitKind?: number;
  root: THREE.Group;
}

const states = new WeakMap<object, JiggleState>();
let seedCounter = 1;
const sp = (): Spring => ({ p: 0, v: 0 });

function get(rig: object): JiggleState {
  let s = states.get(rig);
  if (!s) {
    s = { spine: sp(), spineFwd: sp(), head: sp(), headFwd: sp(), armL: sp(), armR: sp(), limp: 0, limbs: Array.from({ length: 9 }, sp), seed: seedCounter++ * 1.7 };
    states.set(rig, s);
  }
  return s;
}

/** A hit: dirX is the world X direction the body is pushed (-1 or 1), power ~0.4 jab .. 1.6 knockdown, kind from rig.hitKind */
export function jiggleHit(rig: object, dirX: number, power: number, kind: number) {
  const s = get(rig);
  const d = dirX >= 0 ? 1 : -1;
  if (kind === 0 || kind === 3) {
    // head shot: head whips, upper body follows
    s.head.v += d * power * 9;
    s.headFwd.v -= power * 4;
    s.spine.v += d * power * 3.2;
    s.armL.v -= power * 3;
    s.armR.v -= power * 3;
  } else if (kind === 1) {
    // body shot: fold over the fist, arms thrown forward to catch the balance
    s.spineFwd.v += power * 8;
    s.spine.v += d * power * 3;
    s.head.v += d * power * 4;
    s.headFwd.v += power * 5;
    s.armL.v -= power * 5.5;
    s.armR.v -= power * 5.5;
  } else {
    // leg shot: knocked off their feet, upper body flops the other way
    s.spine.v -= d * power * 6;
    s.spineFwd.v -= power * 4;
    s.head.v -= d * power * 5;
    s.armL.v -= power * 6;
    s.armR.v -= power * 6;
  }
}

/** Landing after a launch: whole body slumps and wobbles */
export function jiggleLand(rig: object, impact: number) {
  const s = get(rig);
  const p = Math.min(1.5, impact * 0.22);
  s.spineFwd.v += p * 6;
  s.head.v += (Math.random() - 0.5) * p * 8;
  s.headFwd.v += p * 6;
  s.armL.v += p * 5;
  s.armR.v += p * 5;
  // limbs bounce and flop on the ground
  for (const l of s.limbs) l.v += (Math.random() - 0.5) * p * 14;
  s.limbs[6].v += p * 6;
  s.limbs[7].v += p * 6;
}

function step(sprg: Spring, dt: number, k = 150, c = 9) {
  // semi-implicit spring toward 0, slightly underdamped so it wobbles then settles
  sprg.v += (-k * sprg.p - c * sprg.v) * dt;
  sprg.p += sprg.v * dt;
  if (sprg.p > 0.9) {
    sprg.p = 0.9;
    sprg.v = 0;
  } else if (sprg.p < -0.9) {
    sprg.p = -0.9;
    sprg.v = 0;
  }
}

/** Call after the keyed pose has been applied this frame. airborneLimp: true while a launched cousin is in the air. */
export function applyJiggle(rig: JointRig, dt: number, airborneLimp: boolean, strength = 1, vel?: { x: number; y: number; z: number }) {
  const s = get(rig);
  const h = Math.min(0.033, dt);
  step(s.spine, h);
  step(s.spineFwd, h);
  step(s.head, h, 190, 8);
  step(s.headFwd, h, 190, 8);
  step(s.armL, h, 110, 7);
  step(s.armR, h, 110, 7);
  s.limp += ((airborneLimp ? 1 : 0) - s.limp) * Math.min(1, h * (airborneLimp ? 14 : 3.2));

  // world X tilt maps onto local x/z through the root's yaw
  const ry = rig.root.rotation.y;
  const sin = Math.sin(ry);
  const cos = Math.cos(ry);
  const tilt = s.spine.p * strength;
  const hd = s.head.p * strength;
  rig.torso.rotation.x += tilt * sin + s.spineFwd.p * strength * cos;
  rig.torso.rotation.z += -tilt * cos + s.spineFwd.p * strength * sin;
  rig.headGroup.rotation.x += hd * sin + s.headFwd.p * strength * cos;
  rig.headGroup.rotation.z += -hd * cos + s.headFwd.p * strength * sin;
  rig.leftShoulder.rotation.x += s.armL.p * strength;
  rig.rightShoulder.rotation.x += s.armR.p * strength;

  // Loose limbs: low-stiffness springs chasing where inertia and gravity would drag them, so arms and legs
  // trail the flight, splay with speed, then bounce and flop on landing
  const l = s.limp;
  const vx = vel ? Math.max(-9, Math.min(9, vel.x)) : 0;
  const vy = vel ? Math.max(-9, Math.min(9, vel.y)) : 0;
  const swing = vx * sin; // world X speed seen along the limb hinge
  const noise = Math.sin(performance.now() / 1000 * 11 + s.seed) * 0.25;
  const T = [
    -0.3 - vy * 0.05 - swing * 0.05 + noise, // armL x
    -0.3 - vy * 0.05 - swing * 0.05 - noise, // armR x
    -0.5 - Math.abs(vx) * 0.05 - vy * 0.03, // armL z splay
    0.5 + Math.abs(vx) * 0.05 + vy * 0.03, // armR z splay
    vy * 0.06 + swing * 0.05 + noise * 0.8, // hipL
    vy * 0.06 + swing * 0.05 - noise * 0.8, // hipR
    0.5 - vy * 0.04, // kneeL
    0.5 - vy * 0.04, // kneeR
    -vy * 0.05 + noise * 0.6, // head nod
  ];
  for (let i = 0; i < 9; i++) {
    const lb = s.limbs[i];
    const target = Math.max(-1.1, Math.min(1.1, T[i])) * l;
    lb.v += ((target - lb.p) * 42 - lb.v * 3.4) * h;
    lb.p += lb.v * h;
    if (lb.p > 1.3) { lb.p = 1.3; lb.v *= -0.3; }
    else if (lb.p < -1.3) { lb.p = -1.3; lb.v *= -0.3; }
  }
  const lim = s.limbs;
  if (l > 0.02 || Math.abs(lim[0].p) + Math.abs(lim[6].p) > 0.02) {
    rig.leftShoulder.rotation.x += lim[0].p * strength;
    rig.rightShoulder.rotation.x += lim[1].p * strength;
    rig.leftShoulder.rotation.z += lim[2].p * strength;
    rig.rightShoulder.rotation.z += lim[3].p * strength;
    rig.leftHip.rotation.x += lim[4].p * strength;
    rig.rightHip.rotation.x += lim[5].p * strength;
    rig.leftKnee.rotation.x += lim[6].p * strength;
    rig.rightKnee.rotation.x += lim[7].p * strength;
    rig.headGroup.rotation.x += lim[8].p * strength;
  }
}
