import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface MergeOpts {
  /** Bake each material's colour into vertex colours so parts that differ only in colour share one draw call */
  bakeColor?: boolean;
  /** Materials changed at runtime (colour etc.): never baked together with others */
  special?: Set<THREE.Material>;
  /** Hit-flash materials: only merged with other flash materials */
  flash?: Set<THREE.Material>;
  /** Called when a baked bucket needs a fresh copy of a material (track/dispose it, add to flash lists) */
  onClone?: (orig: THREE.MeshStandardMaterial, copy: THREE.MeshStandardMaterial, flash: boolean) => void;
}

const texId = (t: THREE.Texture | null | undefined) => (t ? t.uuid : '-');

/** Same rule as `stylizeCharacter`: would this part get an ink outline? */
function inkable(m: THREE.Mesh) {
  const mat = m.material as THREE.MeshStandardMaterial;
  if (mat.side === THREE.DoubleSide || !mat.colorWrite || !mat.visible || mat.userData.noInk || mat.transparent || mat.opacity < 1) return false;
  const g = m.geometry;
  if (!g.attributes.normal) return false;
  if (!g.boundingSphere) g.computeBoundingSphere();
  return !!mat.userData.forceInk || (!!g.boundingSphere && g.boundingSphere.radius >= 0.1);
}

function bakeKey(m: THREE.Mesh, opts: MergeOpts): string | null {
  const mat = m.material as THREE.MeshStandardMaterial;
  if (!opts.bakeColor || !(mat instanceof THREE.MeshStandardMaterial) || opts.special?.has(mat)) return null;
  const shared = [mat.type, texId(mat.map), texId(mat.alphaMap), mat.side, mat.transparent, mat.opacity.toFixed(2), mat.alphaTest, mat.depthWrite];
  // tiny un-inked bits (eyes, teeth, buttons): surface finish is invisible at this size, so lump them together
  if (!inkable(m)) return ['tiny', ...shared].join('|');
  return [
    'ink', ...shared, texId(mat.bumpMap), texId(mat.normalMap), texId(mat.roughnessMap),
    // cel shading hides small finish differences: quantise roughness, metal or not
    Math.round(mat.roughness * 3), mat.metalness > 0.45 ? 'M' : 'd',
    mat.emissive.getHexString(), mat.flatShading, // (warm rim on or off: the bucket follows its first part)
  ].join('|');
}

/**
 * Performance: bake every static mesh under `root` into one mesh per material (in root's local space).
 * With `bakeColor`, parts whose materials differ only in colour share one mesh (colour in vertex colours).
 * Objects in `keep` (and their children) are left alone because they animate on their own.
 */
export function mergeStatic(root: THREE.Object3D, keep: Set<THREE.Object3D>, track: (g: THREE.BufferGeometry) => void, opts: MergeOpts = {}) {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<THREE.Material | string, { mat: THREE.Material; geos: THREE.BufferGeometry[]; cast: boolean; receive: boolean; baked: boolean; ink: boolean; flash: boolean }>();
  const victims: THREE.Mesh[] = [];
  root.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh || (o as THREE.InstancedMesh).isInstancedMesh) return;
    for (let q: THREE.Object3D | null = o; q && q !== root; q = q.parent) if (keep.has(q) || !q.visible) return;
    const m = o as THREE.Mesh;
    if (Array.isArray(m.material)) return;
    // vertex-coloured meshes (beards, hair) and morphing meshes keep their own draw call
    if ((m.material as THREE.Material & { vertexColors?: boolean }).vertexColors || m.geometry.morphAttributes.position) return;
    const key = bakeKey(m, opts);
    const baked = key !== null;
    const ink = baked ? inkable(m) : true;
    let g = m.geometry.clone();
    g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld));
    if (g.index) g = g.toNonIndexed();
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'uv') g.deleteAttribute(name);
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    if (baked) {
      const c = (m.material as THREE.MeshStandardMaterial).color;
      const n = g.attributes.position.count;
      const col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    }
    const bk = key ?? m.material;
    const b = buckets.get(bk) ?? { mat: m.material, geos: [], cast: false, receive: false, baked, ink, flash: false };
    // a bucket flashes on hits if any of its parts did (the whole cousin flashes anyway)
    b.flash ||= !!opts.flash?.has(m.material);
    b.geos.push(g);
    b.cast ||= m.castShadow;
    b.receive ||= m.receiveShadow;
    buckets.set(bk, b);
    victims.push(m);
  });
  if (victims.length < (opts.bakeColor ? 2 : 4)) return;
  for (const v of victims) v.parent?.remove(v);
  buckets.forEach((b) => {
    const merged = mergeGeometries(b.geos, false);
    b.geos.forEach((g) => g.dispose());
    if (!merged) return;
    track(merged);
    let mat = b.mat;
    if (b.baked) {
      const orig = b.mat as THREE.MeshStandardMaterial;
      // always a fresh copy: the original keeps its colour for other joints and unmerged parts
      const bm = orig.clone();
      bm.onBeforeCompile = orig.onBeforeCompile;
      bm.customProgramCacheKey = orig.customProgramCacheKey;
      bm.userData = { ...orig.userData };
      opts.onClone?.(orig, bm, b.flash);
      bm.vertexColors = true;
      bm.color.setRGB(1, 1, 1);
      bm.needsUpdate = true;
      mat = bm;
    }
    const mesh = new THREE.Mesh(merged, mat);
    mesh.userData.merged = true;
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    if (b.baked && !b.ink) mesh.userData.noInk = true;
    root.add(mesh);
  });
}
