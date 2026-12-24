import * as THREE from 'three';
import { unzlibSync } from 'three/examples/jsm/libs/fflate.module.js';
import chetBin from '../assets/bodies/chet/body.bin?inline';
import chetHeadBin from '../assets/bodies/chet_head/body.bin?inline';
import chetColor from '../assets/bodies/chet/color.webp?inline';
import chetHeadColor from '../assets/bodies/chet_head/color.webp?inline';
import chetNormal from '../assets/bodies/chet/normal.webp?inline';
import chetHeadNormal from '../assets/bodies/chet_head/normal.webp?inline';
import fadyBin from '../assets/bodies/fady/body.bin?inline';
import fadyHeadBin from '../assets/bodies/fady_head/body.bin?inline';
import fadyColor from '../assets/bodies/fady/color.webp?inline';
import fadyHeadColor from '../assets/bodies/fady_head/color.webp?inline';
import fadyNormal from '../assets/bodies/fady/normal.webp?inline';
import fadyHeadNormal from '../assets/bodies/fady_head/normal.webp?inline';
import safBin from '../assets/bodies/saf/body.bin?inline';
import safHeadBin from '../assets/bodies/saf_head/body.bin?inline';
import safColor from '../assets/bodies/saf/color.webp?inline';
import safHeadColor from '../assets/bodies/saf_head/color.webp?inline';
import safNormal from '../assets/bodies/saf/normal.webp?inline';
import safHeadNormal from '../assets/bodies/saf_head/normal.webp?inline';
import javBin from '../assets/bodies/jav/body.bin?inline';
import javHeadBin from '../assets/bodies/jav_head/body.bin?inline';
import javColor from '../assets/bodies/jav/color.webp?inline';
import javHeadColor from '../assets/bodies/jav_head/color.webp?inline';
import javNormal from '../assets/bodies/jav/normal.webp?inline';
import javHeadNormal from '../assets/bodies/jav_head/normal.webp?inline';
import jamBin from '../assets/bodies/jam/body.bin?inline';
import jamHeadBin from '../assets/bodies/jam_head/body.bin?inline';
import jamColor from '../assets/bodies/jam/color.webp?inline';
import jamHeadColor from '../assets/bodies/jam_head/color.webp?inline';
import jamNormal from '../assets/bodies/jam/normal.webp?inline';
import jamHeadNormal from '../assets/bodies/jam_head/normal.webp?inline';
import immyBin from '../assets/bodies/immy/body.bin?inline';
import immyHeadBin from '../assets/bodies/immy_head/body.bin?inline';
import immyColor from '../assets/bodies/immy/color.webp?inline';
import immyHeadColor from '../assets/bodies/immy_head/color.webp?inline';
import immyNormal from '../assets/bodies/immy/normal.webp?inline';
import immyHeadNormal from '../assets/bodies/immy_head/normal.webp?inline';
import safBareBin from '../assets/bodies/saf_bare/body.bin?inline';
import safBareColor from '../assets/bodies/saf_bare/color.webp?inline';
import safBareNormal from '../assets/bodies/saf_bare/normal.webp?inline';
import immyBareBin from '../assets/bodies/immy_bare/body.bin?inline';
import immyBareColor from '../assets/bodies/immy_bare/color.webp?inline';
import immyBareNormal from '../assets/bodies/immy_bare/normal.webp?inline';
import immyBoxersBin from '../assets/bodies/immy_boxers/body.bin?inline';
import immyBoxersColor from '../assets/bodies/immy_boxers/color.webp?inline';
import immyBoxersNormal from '../assets/bodies/immy_boxers/normal.webp?inline';
import bossSamBin from '../assets/bodies/boss_sam/body.bin?inline';
import bossSamHeadBin from '../assets/bodies/boss_sam_head/body.bin?inline';
import bossSamColor from '../assets/bodies/boss_sam/color.webp?inline';
import bossSamHeadColor from '../assets/bodies/boss_sam_head/color.webp?inline';
import bossSamNormal from '../assets/bodies/boss_sam/normal.webp?inline';
import bossSamHeadNormal from '../assets/bodies/boss_sam_head/normal.webp?inline';
import bossMirchiBin from '../assets/bodies/boss_mirchi/body.bin?inline';
import bossMirchiHeadBin from '../assets/bodies/boss_mirchi_head/body.bin?inline';
import bossMirchiColor from '../assets/bodies/boss_mirchi/color.webp?inline';
import bossMirchiHeadColor from '../assets/bodies/boss_mirchi_head/color.webp?inline';
import bossMirchiNormal from '../assets/bodies/boss_mirchi/normal.webp?inline';
import bossMirchiHeadNormal from '../assets/bodies/boss_mirchi_head/normal.webp?inline';
import bossBhimBin from '../assets/bodies/boss_bhim/body.bin?inline';
import bossBhimHeadBin from '../assets/bodies/boss_bhim_head/body.bin?inline';
import bossBhimColor from '../assets/bodies/boss_bhim/color.webp?inline';
import bossBhimHeadColor from '../assets/bodies/boss_bhim_head/color.webp?inline';
import bossBhimNormal from '../assets/bodies/boss_bhim/normal.webp?inline';
import bossBhimHeadNormal from '../assets/bodies/boss_bhim_head/normal.webp?inline';
import bossBagulaBin from '../assets/bodies/boss_bagula/body.bin?inline';
import bossBagulaHeadBin from '../assets/bodies/boss_bagula_head/body.bin?inline';
import bossBagulaColor from '../assets/bodies/boss_bagula/color.webp?inline';
import bossBagulaHeadColor from '../assets/bodies/boss_bagula_head/color.webp?inline';
import bossBagulaNormal from '../assets/bodies/boss_bagula/normal.webp?inline';
import bossBagulaHeadNormal from '../assets/bodies/boss_bagula_head/normal.webp?inline';
import bossMoochBin from '../assets/bodies/boss_mooch/body.bin?inline';
import bossMoochHeadBin from '../assets/bodies/boss_mooch_head/body.bin?inline';
import bossMoochColor from '../assets/bodies/boss_mooch/color.webp?inline';
import bossMoochHeadColor from '../assets/bodies/boss_mooch_head/color.webp?inline';
import bossMoochNormal from '../assets/bodies/boss_mooch/normal.webp?inline';
import bossMoochHeadNormal from '../assets/bodies/boss_mooch_head/normal.webp?inline';
import { newFaceState } from './faceAnim';
import { applyWarmRimHighlight, type ArticulatedFighterRig } from './fighterRig';

/**
 * Sculpted one-piece bodies made in Blender (scripts/body, first one: Chet, v1.0.147).
 * body.bin holds the right half of the body (character's left, x >= 0) in the rig's root-local space with the
 * arms in an A-pose; it is mirrored here and skinned to the joint groups the pose code already animates.
 * One mesh, one material, one draw call (plus its ink outline).
 */
export interface BodyAsset {
  bin: string;
  color: string;
  normal: string;
  /** shoulder z-rotation of the sculpt's A-pose */
  aPose: number;
  /** sculpted head: same file format, everything rides the head joint */
  head?: Skin;
  /** joints the sculpt was fitted to (bodyRoot-local x); rig scale is uniform for these, see getCharacterBodySpec */
  rig?: { shoulderX: number; hipX: number };
  /** outfit without the shirt / clothes, and Immy's heart boxers */
  bare?: Skin;
  boxers?: Skin;
}
export interface Skin {
  bin: string;
  color: string;
  normal: string;
}
const BODIES: Record<string, BodyAsset> = {
  rebel_striker: { bin: chetBin, color: chetColor, normal: chetNormal, aPose: 0.87, head: { bin: chetHeadBin, color: chetHeadColor, normal: chetHeadNormal } },
  qari_jaleel: { ...{ bin: fadyBin, color: fadyColor, normal: fadyNormal }, aPose: 0.87, rig: { shoulderX: 0.3240, hipX: 0.1262 }, head: { bin: fadyHeadBin, color: fadyHeadColor, normal: fadyHeadNormal } },
  rebel_aviator: { ...{ bin: safBin, color: safColor, normal: safNormal }, aPose: 0.87, rig: { shoulderX: 0.4248, hipX: 0.1783 }, head: { bin: safHeadBin, color: safHeadColor, normal: safHeadNormal }, bare: { bin: safBareBin, color: safBareColor, normal: safBareNormal } },
  rebel_tactician: { ...{ bin: javBin, color: javColor, normal: javNormal }, aPose: 0.87, rig: { shoulderX: 0.4896, hipX: 0.1783 }, head: { bin: javHeadBin, color: javHeadColor, normal: javHeadNormal } },
  rebel_enforcer: { ...{ bin: jamBin, color: jamColor, normal: jamNormal }, aPose: 0.87, rig: { shoulderX: 0.2880, hipX: 0.1097 }, head: { bin: jamHeadBin, color: jamHeadColor, normal: jamHeadNormal } },
  rebel_shadow: { ...{ bin: immyBin, color: immyColor, normal: immyNormal }, aPose: 0.87, rig: { shoulderX: 0.3744, hipX: 0.1454 }, head: { bin: immyHeadBin, color: immyHeadColor, normal: immyHeadNormal }, bare: { bin: immyBareBin, color: immyBareColor, normal: immyBareNormal }, boxers: { bin: immyBoxersBin, color: immyBoxersColor, normal: immyBoxersNormal } },
  // the arcade bosses (scripts/body/cast.py)
  boss_sam: { bin: bossSamBin, color: bossSamColor, normal: bossSamNormal, aPose: 0.87, rig: { shoulderX: 0.4104, hipX: 0.1536 }, head: { bin: bossSamHeadBin, color: bossSamHeadColor, normal: bossSamHeadNormal } },
  boss_mirchi: { bin: bossMirchiBin, color: bossMirchiColor, normal: bossMirchiNormal, aPose: 0.87, rig: { shoulderX: 0.3456, hipX: 0.1289 }, head: { bin: bossMirchiHeadBin, color: bossMirchiHeadColor, normal: bossMirchiHeadNormal } },
  boss_bhim: { bin: bossBhimBin, color: bossBhimColor, normal: bossBhimNormal, aPose: 0.87, rig: { shoulderX: 0.4896, hipX: 0.1618 }, head: { bin: bossBhimHeadBin, color: bossBhimHeadColor, normal: bossBhimHeadNormal } },
  boss_bagula: { bin: bossBagulaBin, color: bossBagulaColor, normal: bossBagulaNormal, aPose: 0.87, rig: { shoulderX: 0.3384, hipX: 0.1234 }, head: { bin: bossBagulaHeadBin, color: bossBagulaHeadColor, normal: bossBagulaHeadNormal } },
  boss_mooch: { bin: bossMoochBin, color: bossMoochColor, normal: bossMoochNormal, aPose: 0.87, rig: { shoulderX: 0.4968, hipX: 0.1673 }, head: { bin: bossMoochHeadBin, color: bossMoochHeadColor, normal: bossMoochHeadNormal } },
};

export const hasSculptedBody = (id: string) => id in BODIES;

type RigJoints = Pick<
  ArticulatedFighterRig,
  'hips' | 'torso' | 'headGroup' | 'leftShoulder' | 'leftElbow' | 'rightShoulder' | 'rightElbow' | 'leftHip' | 'leftKnee' | 'rightHip' | 'rightKnee'
>;

const geoCache = new Map<string, THREE.BufferGeometry>();
const texCache = new Map<string, THREE.Texture>();

function decode(dataUrl: string): ArrayBuffer {
  const s = atob(dataUrl.slice(dataUrl.indexOf(',') + 1));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return unzlibSync(out).slice().buffer as ArrayBuffer; // packed by build.py
}

function buildGeometry(dataUrl: string): THREE.BufferGeometry {
  const buf = decode(dataUrl);
  const dv = new DataView(buf);
  const n = dv.getUint32(4, true);
  const ni = dv.getUint32(8, true);
  const lo = [0, 1, 2].map((i) => dv.getFloat32(12 + i * 4, true));
  const size = [0, 1, 2].map((i) => dv.getFloat32(24 + i * 4, true));
  let o = 36;
  const u16 = (len: number) => {
    const a = new Uint16Array(buf.slice(o, o + len * 2));
    o += len * 2;
    return a;
  };
  const p = u16(n * 3);
  const uv = u16(n * 2);
  const ix = u16(ni);
  const nr = new Int8Array(buf, o, n * 3);
  o += n * 3;
  const si = new Uint8Array(buf, o, n * 4);
  o += n * 4;
  const sw = new Uint8Array(buf, o, n * 4);
  o += n * 4;
  const ik = new Uint8Array(buf, o, n);
  o += n;

  const pos = new Float32Array(n * 6);
  const nor = new Float32Array(n * 6);
  const uvs = new Float32Array(n * 4);
  const skI = new Uint16Array(n * 8);
  const skW = new Float32Array(n * 8);
  const ink = new Float32Array(n * 2);
  const idx = new Uint16Array(ni * 2);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) {
      const v = lo[c] + (p[i * 3 + c] / 65535) * size[c];
      const q = nr[i * 3 + c] / 127;
      const m = c === 0 ? -1 : 1;
      pos[i * 3 + c] = v;
      pos[(n + i) * 3 + c] = v * m;
      nor[i * 3 + c] = q;
      nor[(n + i) * 3 + c] = q * m;
    }
    ink[i] = ink[n + i] = (ik[i] / 255) * 0.02;
    for (let c = 0; c < 2; c++) uvs[i * 2 + c] = uvs[(n + i) * 2 + c] = uv[i * 2 + c] / 65535;
    for (let c = 0; c < 4; c++) {
      const b = si[i * 4 + c];
      skI[i * 4 + c] = b;
      skI[(n + i) * 4 + c] = b >= 3 ? b + 4 : b; // limbs swap sides
      skW[i * 4 + c] = skW[(n + i) * 4 + c] = sw[i * 4 + c] / 255;
    }
  }
  for (let t = 0; t < ni; t += 3) {
    idx[t] = ix[t];
    idx[t + 1] = ix[t + 1];
    idx[t + 2] = ix[t + 2];
    idx[ni + t] = n + ix[t];
    idx[ni + t + 1] = n + ix[t + 2];
    idx[ni + t + 2] = n + ix[t + 1];
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(skI, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(skW, 4));
  g.setAttribute('inkW', new THREE.BufferAttribute(ink, 1)); // outline width, see toon.ts
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  // outline hull: skip trims that carry no ink (buttons, buckle, loops, collar skin)
  const inked: number[] = [];
  for (let t = 0; t < idx.length; t += 3) if (ink[idx[t]] > 0 && ink[idx[t + 1]] > 0 && ink[idx[t + 2]] > 0) inked.push(idx[t], idx[t + 1], idx[t + 2]);
  const hull = new THREE.BufferGeometry();
  for (const k of Object.keys(g.attributes)) hull.setAttribute(k, g.attributes[k]);
  hull.setIndex(inked);
  g.userData.inkHull = hull;
  // expressions (heads): int8 deltas for the right half, mirrored; one-sided ones become an L and an R target
  if (o + 8 <= buf.byteLength && String.fromCharCode(...new Uint8Array(buf, o, 4)) === 'MRPH') {
    const count = dv.getUint32(o + 4, true);
    o += 8;
    const names: string[] = [];
    const targets: THREE.BufferAttribute[] = [];
    const str = (at: number, len: number) => String.fromCharCode(...new Uint8Array(buf, at, len)).replace(/\0+$/, '');
    for (let m = 0; m < count; m++) {
      const name = str(o, 8);
      const mode = str(o + 8, 4);
      const scale = dv.getFloat32(o + 12, true) / 127;
      const d = new Int8Array(buf, o + 16, n * 3);
      o += 16 + n * 3;
      // +x is the character's left
      const make = (right: number, left: number) => {
        const a = new Float32Array(n * 6);
        for (let i = 0; i < n * 3; i++) {
          a[i] = d[i] * scale * right;
          a[n * 3 + i] = d[i] * scale * left * (i % 3 === 0 ? -1 : 1);
        }
        targets.push(new THREE.BufferAttribute(a, 3));
      };
      if (mode === 'side') {
        names.push(name + 'L', name + 'R');
        make(1, 0);
        make(0, 1);
      } else {
        names.push(name);
        make(1, mode === 'anti' ? -1 : 1);
      }
    }
    for (const t of [g, hull]) {
      t.morphAttributes.position = targets;
      t.morphTargetsRelative = true;
    }
    g.userData.morphNames = names;
  }
  return g;
}

function texture(url: string, srgb: boolean, aniso: number): THREE.Texture {
  let t = texCache.get(url);
  if (!t) {
    const tex = new THREE.Texture();
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    const img = new Image();
    img.onload = () => {
      tex.image = img;
      tex.needsUpdate = true;
    };
    img.src = url;
    texCache.set(url, tex);
    t = tex;
  }
  t.anisotropy = aniso;
  return t;
}

// start decoding the pictures at load time so a match never opens on an untextured body
if (typeof Image !== 'undefined') for (const b of Object.values(BODIES)) for (const a of [b, b.head, b.bare, b.boxers]) if (a) { texture(a.color, true, 4); texture(a.normal, false, 4); }

/**
 * Swap the shape-built body for the sculpted one: removes every mesh hanging from the body joints
 * (except `barriers`: head, props, trails, markers) and adds one skinned mesh under `root`.
 */
export function attachSculptedBody(id: string, root: THREE.Object3D, j: RigJoints, barriers: Set<THREE.Object3D>, aniso: number, custom?: BodyAsset): { mats: THREE.MeshStandardMaterial[]; body: THREE.Object3D; bare: THREE.Object3D | null; boxers: THREE.Object3D | null } | null {
  const asset = custom ?? BODIES[id];
  if (!asset) return null;
  const bones = [j.hips, j.torso, j.headGroup, j.rightShoulder, j.rightElbow, j.rightHip, j.rightKnee, j.leftShoulder, j.leftElbow, j.leftHip, j.leftKnee];
  const old: THREE.Object3D[] = [];
  const walk = (o: THREE.Object3D) => {
    if (barriers.has(o)) return;
    if ((o as THREE.Mesh).isMesh) old.push(o);
    else o.children.forEach(walk);
  };
  walk(j.hips);
  old.forEach((o) => o.parent?.remove(o));
  if (asset.rig) {
    j.leftShoulder.position.x = -asset.rig.shoulderX;
    j.rightShoulder.position.x = asset.rig.shoulderX;
    j.leftHip.position.x = -asset.rig.hipX;
    j.rightHip.position.x = asset.rig.hipX;
  }

  // bind in the sculpt's A-pose, then put the arms back
  const lz = j.leftShoulder.rotation.z;
  const rz = j.rightShoulder.rotation.z;
  j.leftShoulder.rotation.z = -asset.aPose;
  j.rightShoulder.rotation.z = asset.aPose;
  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(bones as unknown as THREE.Bone[]);
  const mats: THREE.MeshStandardMaterial[] = [];
  const add = (a: Skin, key: string, visible: boolean) => {
    let geo = geoCache.get(key);
    if (!geo) geoCache.set(key, (geo = buildGeometry(a.bin)));
    const mat = new THREE.MeshStandardMaterial({
      map: texture(a.color, true, aniso),
      normalMap: texture(a.normal, false, aniso),
      normalScale: new THREE.Vector2(1.35, 1.35), // cel shading flattens folds, so push them
      roughness: 0.78,
      metalness: 0.02,
    });
    applyWarmRimHighlight(mat, 0.2);
    mats.push(mat);
    const mesh = new THREE.SkinnedMesh(geo, mat);
    mesh.name = 'sculpted_' + key;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.visible = visible;
    root.add(mesh);
    mesh.updateMatrixWorld(true);
    mesh.bind(skeleton, mesh.matrixWorld);
    return mesh;
  };
  const body = add(asset, id, true);
  const bare = asset.bare ? add(asset.bare, id + '_bare', false) : null;
  const boxers = asset.boxers ? add(asset.boxers, id + '_boxers', false) : null;
  j.leftShoulder.rotation.z = lz;
  j.rightShoulder.rotation.z = rz;
  root.updateMatrixWorld(true);
  return { mats, body, bare, boxers };
}

/** Replace the shape-built head (everything on the head joint except `keep`) with the sculpted one, if this fighter has one. Call at rest pose. */
export function attachSculptedHead(id: string, root: THREE.Object3D, headGroup: THREE.Object3D, keep: THREE.Object3D, aniso: number, custom?: Skin): THREE.MeshStandardMaterial | null {
  const asset = custom ?? BODIES[id]?.head;
  if (!asset) return null;
  for (const o of [...headGroup.children]) if (o !== keep) headGroup.remove(o);
  const key = `${id}_head`;
  let geo = geoCache.get(key);
  if (!geo) geoCache.set(key, (geo = buildGeometry(asset.bin)));
  const mat = new THREE.MeshStandardMaterial({ map: texture(asset.color, true, aniso), normalMap: texture(asset.normal, false, aniso), roughness: 0.62, metalness: 0.02 });
  applyWarmRimHighlight(mat, 0.2);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sculpted_head';
  mesh.frustumCulled = false;
  if (geo.userData.morphNames) headGroup.userData.face = newFaceState(mesh, geo.userData.morphNames as string[]);
  // the KO overlay's X-eyes sit on the new eyes
  for (const c of keep.children) if (!custom && c.name === 'dizzyEyePivot') c.position.set(Math.sign(c.position.x) * 0.063, 0.012, 0.188);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.updateMatrixWorld(true);
  // geometry is in root space: cancel the head joint's rest transform
  mesh.matrix.multiplyMatrices(new THREE.Matrix4().copy(headGroup.matrixWorld).invert(), root.matrixWorld);
  mesh.matrixAutoUpdate = false;
  headGroup.add(mesh);
  return mat;
}

/** A small sculpted extra (elite turban) in the space of the joint it hangs on */
export function sculptedProp(key: string, a: Skin): THREE.Mesh {
  let geo = geoCache.get(key);
  if (!geo) geoCache.set(key, (geo = buildGeometry(a.bin)));
  const mat = new THREE.MeshStandardMaterial({ map: texture(a.color, true, 2), normalMap: texture(a.normal, false, 2), roughness: 0.6, metalness: 0.02 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'sculpted_' + key;
  mesh.castShadow = true;
  return mesh;
}
/** Start decoding pictures early so nobody walks on untextured */
export function preloadSkins(skins: Skin[]) {
  for (const a of skins) {
    texture(a.color, true, 2);
    texture(a.normal, false, 2);
  }
}
