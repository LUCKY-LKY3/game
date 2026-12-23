/**
 * Movement polish layers applied after the keyed poses (v1.0.139):
 *  - blendJoints: eases every joint from last frame's pose toward the new one, so switching action
 *    (idle -> walk -> punch -> hit) no longer snaps. Fast rate for strikes, slower for everything else.
 *  - turnLead: while the body is still turning, the head and chest lead into the new direction.
 *  - lookAt: the head tracks a point (nearest opponent), clamped to a natural range.
 *  - fidget: little idle habits (shoulder roll, neck crack, shake out the hands, glance back).
 */
import * as THREE from 'three';

interface Saved {
  q: THREE.Quaternion;
  p: THREE.Vector3;
}
const memory = new WeakMap<THREE.Object3D, Saved>();

export function blendJoints(joints: THREE.Object3D[], dt: number, rate: number) {
  const k = 1 - Math.exp(-rate * Math.max(0, Math.min(dt, 0.1)));
  for (const j of joints) {
    let m = memory.get(j);
    if (!m) {
      m = { q: j.quaternion.clone(), p: j.position.clone() };
      memory.set(j, m);
      continue;
    }
    m.q.slerp(j.quaternion, k);
    m.p.lerp(j.position, k);
    j.quaternion.copy(m.q);
    j.position.copy(m.p);
  }
}

/** Forget the stored pose (teleports, respawns) so the next frame starts clean */
export function resetBlend(joints: THREE.Object3D[]) {
  for (const j of joints) memory.delete(j);
}

const _v = new THREE.Vector3();
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Head (and a little chest) lead the body into a turn: `remaining` = target yaw - current yaw */
export function turnLead(torso: THREE.Object3D, head: THREE.Object3D, remaining: number) {
  const r = THREE.MathUtils.clamp(wrap(remaining), -1.4, 1.4);
  torso.rotation.y += r * 0.3;
  head.rotation.y += r * 0.45;
}

/** Turn the head toward a world point, within a natural range, blended by `weight` */
export function lookAt(root: THREE.Object3D, head: THREE.Object3D, rootYaw: number, target: THREE.Vector3, weight: number) {
  root.getWorldPosition(_v);
  const want = Math.atan2(target.x - _v.x, target.z - _v.z);
  const local = THREE.MathUtils.clamp(wrap(want - rootYaw), -0.75, 0.75);
  head.rotation.y = THREE.MathUtils.lerp(head.rotation.y, local, weight);
}

/** How far the eyes turn past the head to reach a target, -1..1 (+ = his left) */
export function eyeLead(root: THREE.Object3D, head: THREE.Object3D, rootYaw: number, target: THREE.Vector3): number {
  root.getWorldPosition(_v);
  const want = wrap(Math.atan2(target.x - _v.x, target.z - _v.z) - rootYaw);
  return THREE.MathUtils.clamp((want - head.rotation.y) / 0.5, -1, 1);
}

export interface FidgetState {
  idle: number;
  next: number;
  t: number;
  kind: number;
  side: number;
}
export function newFidget(): FidgetState {
  return { idle: 0, next: 4 + Math.random() * 5, t: -1, kind: 0, side: 1 };
}

/** Little habits when standing around. Additive on top of the idle pose. */
export function fidget(
  f: FidgetState,
  dt: number,
  idle: boolean,
  j: {
    torso: THREE.Object3D;
    head: THREE.Object3D;
    lSh: THREE.Object3D;
    rSh: THREE.Object3D;
    lEl: THREE.Object3D;
    rEl: THREE.Object3D;
  }
) {
  if (!idle) {
    f.idle = 0;
    f.t = -1;
    return;
  }
  f.idle += dt;
  if (f.t < 0) {
    if (f.idle > f.next) {
      f.t = 0;
      f.kind = Math.floor(Math.random() * 4);
      f.side = Math.random() < 0.5 ? -1 : 1;
    }
    return;
  }
  f.t += dt;
  const dur = 1.2;
  const u = f.t / dur;
  if (u >= 1) {
    f.t = -1;
    f.idle = 0;
    f.next = 4 + Math.random() * 6;
    return;
  }
  const w = Math.sin(u * Math.PI);
  switch (f.kind) {
    case 0: // shoulder roll
      j.lSh.rotation.z -= Math.sin(u * Math.PI * 2) * 0.22 * w;
      j.rSh.rotation.z += Math.sin(u * Math.PI * 2 + 1) * 0.22 * w;
      j.torso.rotation.x -= 0.06 * w;
      break;
    case 1: // neck crack: tilt one way, then the other
      j.head.rotation.z += (u < 0.5 ? 1 : -1) * f.side * 0.42 * Math.sin((u % 0.5) * 2 * Math.PI);
      break;
    case 2: // shake out the hands
      j.lSh.rotation.x += 0.5 * w;
      j.rSh.rotation.x += 0.5 * w;
      j.lEl.rotation.x += 0.9 * w + Math.sin(u * 46) * 0.2 * w;
      j.rEl.rotation.x += 0.9 * w + Math.sin(u * 46 + 1) * 0.2 * w;
      break;
    default: // glance back over the shoulder
      j.head.rotation.y += f.side * 0.85 * w;
      j.torso.rotation.y += f.side * 0.15 * w;
      break;
  }
}
