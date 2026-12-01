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
    s = { spine: sp(), spineFwd: sp(), head: sp(), headFwd: sp(), armL: sp(), armR: sp(), limp: 0, seed: seedCounter++ * 1.7 };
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
export function applyJiggle(rig: JointRig, dt: number, airborneLimp: boolean, strength = 1) {
  const s = get(rig);
  const h = Math.min(0.033, dt);
  step(s.spine, h);
  step(s.spineFwd, h);
  step(s.head, h, 190, 8);
  step(s.headFwd, h, 190, 8);
  step(s.armL, h, 110, 7);
  step(s.armR, h, 110, 7);
  s.limp += ((airborneLimp ? 1 : 0) - s.limp) * Math.min(1, h * (airborneLimp ? 14 : 6));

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

  if (s.limp > 0.02) {
    const t = performance.now() / 1000 * 9 + s.seed;
    const l = s.limp;
    rig.leftShoulder.rotation.x += Math.sin(t) * 0.8 * l - 0.4 * l;
    rig.rightShoulder.rotation.x += Math.sin(t + 2.1) * 0.8 * l - 0.4 * l;
    rig.leftShoulder.rotation.z += (-0.5 + Math.sin(t * 0.8) * 0.3) * l;
    rig.rightShoulder.rotation.z += (0.5 + Math.sin(t * 0.8 + 1) * 0.3) * l;
    rig.leftHip.rotation.x += Math.sin(t + 1) * 0.5 * l;
    rig.rightHip.rotation.x += Math.sin(t + 3.4) * 0.5 * l;
    rig.leftKnee.rotation.x += (0.5 + Math.sin(t + 0.6) * 0.3) * l;
    rig.rightKnee.rotation.x += (0.5 + Math.sin(t + 2.6) * 0.3) * l;
    rig.headGroup.rotation.x += Math.sin(t * 0.7) * 0.25 * l;
  }
}
