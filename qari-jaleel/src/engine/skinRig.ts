import * as THREE from 'three';

/**
 * Smooth skin (test on Chet, v1.0.143): every body mesh under the limb/torso joints gets a skinned twin
 * driven by the SAME joint groups the pose code animates (they act as bones), so no pose code changes.
 * Vertices near a joint pivot are shared between the bones on either side, so elbows, knees, shoulders,
 * hips and the waist bend as one surface instead of hinged action-figure pieces.
 *
 * The twin is added as a child of the original mesh (which keeps an empty geometry), so outfit swaps
 * that toggle `visible` on the original still work. A skinned mesh in three's 'attached' mode renders at
 * its bones' positions wherever it sits in the scene graph.
 * `barriers`: objects that animate on their own (head, flaps, props, trails...) - nothing below is skinned.
 */
export type SkinPair = [parent: THREE.Object3D, child: THREE.Object3D, radius: number];

const EMPTY = new THREE.BufferGeometry();
EMPTY.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
EMPTY.setAttribute('normal', new THREE.Float32BufferAttribute([], 3));
EMPTY.setAttribute('uv', new THREE.Float32BufferAttribute([], 2));
EMPTY.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 0);
EMPTY.boundingBox = new THREE.Box3(new THREE.Vector3(), new THREE.Vector3());


/** Split every triangle into 4 (shared edges get the same midpoint, so no cracks). */
function subdivide4(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src;
  const names = Object.keys(g.attributes);
  const out = new THREE.BufferGeometry();
  const triCount = g.attributes.position.count / 3;
  for (const name of names) {
    const a = g.attributes[name] as THREE.BufferAttribute;
    const sz = a.itemSize;
    const arr = new Float32Array(triCount * 12 * sz);
    const P = [0, 0, 0].map(() => new Float32Array(sz));
    const M = [0, 0, 0].map(() => new Float32Array(sz));
    let o = 0;
    const put = (v: Float32Array) => {
      arr.set(v, o);
      o += sz;
    };
    for (let t = 0; t < triCount; t++) {
      for (let k = 0; k < 3; k++) for (let c = 0; c < sz; c++) P[k][c] = a.getComponent(t * 3 + k, c);
      for (let k = 0; k < 3; k++) {
        const n = (k + 1) % 3;
        for (let c = 0; c < sz; c++) M[k][c] = (P[k][c] + P[n][c]) * 0.5;
        if (name === 'normal') {
          const l = Math.hypot(M[k][0], M[k][1], M[k][2]) || 1;
          M[k][0] /= l;
          M[k][1] /= l;
          M[k][2] /= l;
        }
      }
      // corners + centre triangle
      put(P[0]); put(M[0]); put(M[2]);
      put(M[0]); put(P[1]); put(M[1]);
      put(M[2]); put(M[1]); put(P[2]);
      put(M[0]); put(M[1]); put(M[2]);
    }
    out.setAttribute(name, new THREE.BufferAttribute(arr, sz, a.normalized));
  }
  if (g !== src) g.dispose();
  return out;
}

/** Longest triangle edge (world units) among triangles with a corner inside a blend zone */
function longestEdgeInZones(g: THREE.BufferGeometry, mw: THREE.Matrix4, zones: { at: THREE.Vector3; r: number }[]): number {
  const pos = g.attributes.position as THREE.BufferAttribute;
  const idx = g.index;
  const triCount = (idx ? idx.count : pos.count) / 3;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let worst = 0;
  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3, i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
    a.fromBufferAttribute(pos, i0).applyMatrix4(mw);
    b.fromBufferAttribute(pos, i1).applyMatrix4(mw);
    c.fromBufferAttribute(pos, i2).applyMatrix4(mw);
    let near = false;
    for (const z of zones) if (a.distanceTo(z.at) < z.r || b.distanceTo(z.at) < z.r || c.distanceTo(z.at) < z.r) near = true;
    if (!near) continue;
    worst = Math.max(worst, a.distanceTo(b), b.distanceTo(c), c.distanceTo(a));
  }
  return worst;
}

export function skinInPlace(root: THREE.Object3D, joints: THREE.Object3D[], pairs: SkinPair[], barriers: Set<THREE.Object3D>, track: (g: THREE.BufferGeometry) => void) {
  root.updateMatrixWorld(true);
  const idx = new Map<THREE.Object3D, number>();
  joints.forEach((j, i) => idx.set(j, i));
  const zones: { other: number; at: THREE.Vector3; r: number }[][] = joints.map(() => []);
  const rMul = typeof window !== 'undefined' ? Number(new URLSearchParams(window.location.search).get('skinr') ?? 1) || 1 : 1; // debug: ?skinr=2
  for (const [p, c, r0] of pairs) {
    const r = r0 * rMul;
    const pi = idx.get(p);
    const ci = idx.get(c);
    if (pi === undefined || ci === undefined) continue;
    const at = new THREE.Vector3().setFromMatrixPosition(c.matrixWorld);
    zones[pi].push({ other: ci, at, r });
    zones[ci].push({ other: pi, at, r });
  }
  const skeleton = new THREE.Skeleton(joints as unknown as THREE.Bone[]);

  const targets: { mesh: THREE.Mesh; owner: number }[] = [];
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as THREE.SkinnedMesh).isSkinnedMesh || (m as THREE.InstancedMesh).isInstancedMesh || m.userData.ink) return;
    if (Array.isArray(m.material) || m.geometry.morphAttributes.position || !m.geometry.attributes.position) return;
    let owner = -1;
    for (let q: THREE.Object3D | null = m; q; q = q.parent) {
      if (barriers.has(q)) return;
      const k = idx.get(q);
      if (k !== undefined) {
        owner = k;
        break;
      }
      if (q === root) break;
    }
    if (owner >= 0) targets.push({ mesh: m, owner });
  });

  const v = new THREE.Vector3();
  let made = 0;
  const perOwner: number[] = joints.map(() => 0);
  for (const { mesh, owner } of targets) {
    let g = mesh.geometry.clone();
    // low-poly parts (a thigh tube with two rings) can't bend: add vertices until edges in the bend are short
    for (let pass = 0; pass < 3 && zones[owner].length; pass++) {
      const worst = longestEdgeInZones(g, mesh.matrixWorld, zones[owner]);
      const minR = Math.min(...zones[owner].map((z) => z.r));
      if (worst <= minR * 0.6 || g.attributes.position.count > 1200) break; // dense parts already bend fine
      const next = subdivide4(g);
      g.dispose();
      g = next;
    }
    const pos = g.attributes.position as THREE.BufferAttribute;
    const n = pos.count;
    const si = new Uint16Array(n * 4);
    const sw = new Float32Array(n * 4);
    let shared = false;
    for (let k = 0; k < n; k++) {
      v.fromBufferAttribute(pos, k).applyMatrix4(mesh.matrixWorld);
      let best = -1;
      let bw = 0;
      for (const z of zones[owner]) {
        const d = v.distanceTo(z.at);
        if (d >= z.r) continue;
        const t = 1 - d / z.r;
        const w = 0.5 * t * t * (3 - 2 * t); // 50/50 at the pivot, smoothly fading out
        if (w > bw) {
          bw = w;
          best = z.other;
        }
      }
      si[k * 4] = owner;
      sw[k * 4] = 1 - bw;
      if (best >= 0) {
        si[k * 4 + 1] = best;
        sw[k * 4 + 1] = bw;
        shared = true;
      }
    }
    // parts nowhere near a joint bend exactly like before: leave them rigid (cheaper, no change)
    if (!shared) {
      g.dispose();
      continue;
    }
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4));
    track(g);
    const sm = new THREE.SkinnedMesh(g, mesh.material);
    sm.castShadow = mesh.castShadow;
    sm.receiveShadow = mesh.receiveShadow;
    sm.renderOrder = mesh.renderOrder;
    sm.frustumCulled = false;
    sm.userData = { ...mesh.userData, skinned: true };
    mesh.add(sm);
    mesh.geometry = EMPTY;
    mesh.castShadow = false;
    mesh.updateMatrixWorld(true);
    sm.bind(skeleton, sm.matrixWorld);
    made++;
    perOwner[owner]++;
  }
  if (typeof window !== 'undefined' && window.location.search.includes('skindebug')) console.log('SKIN', targets.length, made, perOwner.join(','), zones.map((z) => z.length).join(','));
}
