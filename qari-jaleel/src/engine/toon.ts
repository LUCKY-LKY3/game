/**
 * Comic-book look for fighters and cousins (v1.0.133):
 *  - cel shading: direct light is snapped into soft bands (lit / mid / shadow) on the existing
 *    MeshStandard/Physical materials (patched shader, so hit flash, textures and rim light still work)
 *  - ink outline: an inverted-hull copy of each solid part, pushed out along its normals and drawn
 *    back-faces only in dark brown ink
 *
 * `stylizeCharacter(root)` is called at the end of the hero and cousin rig builders (after merging).
 * Outlines are skipped on the Low graphics setting / battery saver (`setToonOutlines(false)`).
 */
import * as THREE from 'three';

let outlinesOn = true;
/** Read once per match by ArenaCanvas from the graphics settings */
export function setToonOutlines(on: boolean) {
  outlinesOn = on;
}

const CEL_CHUNK = `
#include <lights_fragment_end>
{
  // irradiance reaching this pixel (diffuse colour divided back out), snapped into soft bands
  float celAlb = max(dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)), 0.02);
  float celL = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
  float celIrr = celL * 3.14159 / celAlb;
  float celBand = 0.42;
  celBand = mix(celBand, 1.05, smoothstep(0.42, 0.52, celIrr));
  celBand = mix(celBand, 1.6, smoothstep(1.45, 1.6, celIrr));
  float celMix = 0.78;
  reflectedLight.directDiffuse *= mix(1.0, celBand / max(celIrr, 0.001), celMix);
  // crisp, small highlight instead of a soft sheen
  float celS = dot(reflectedLight.directSpecular, vec3(0.299, 0.587, 0.114));
  reflectedLight.directSpecular *= smoothstep(0.05, 0.09, celS) * 0.7;
}
`;

const patched = new WeakSet<THREE.Material>();

export function celifyMaterial(m: THREE.MeshStandardMaterial) {
  if (patched.has(m)) return;
  patched.add(m);
  const prevCompile = m.onBeforeCompile;
  const prevKey = m.customProgramCacheKey ? m.customProgramCacheKey.bind(m) : null;
  m.onBeforeCompile = (shader, renderer) => {
    prevCompile.call(m, shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', CEL_CHUNK);
  };
  m.customProgramCacheKey = () => (prevKey ? prevKey() : '') + '|cel1';
  m.needsUpdate = true;
}

let inkMat: THREE.MeshBasicMaterial | null = null;
let inkVarMat: THREE.MeshBasicMaterial | null = null;
/** `perVertex`: outline width comes from the geometry's `inkW` attribute (sculpted bodies) */
function getInk(perVertex = false): THREE.MeshBasicMaterial {
  if (perVertex ? inkVarMat : inkMat) return (perVertex ? inkVarMat : inkMat)!;
  const m = new THREE.MeshBasicMaterial({ color: '#1F120B', side: THREE.BackSide });
  m.onBeforeCompile = (shader) => {
    if (perVertex) shader.vertexShader = 'attribute float inkW;\n' + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      transformed += normalize(normal) * ${perVertex ? 'inkW' : '0.016'};`
    );
    // folded cloth: sit the hull a little further back so it only shows at real silhouettes
    if (perVertex) shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n      gl_Position = projectionMatrix * (mvPosition - vec4(0.0, 0.0, 0.03, 0.0));');
  };
  m.customProgramCacheKey = () => (perVertex ? 'inkV' : 'ink1');
  if (perVertex) inkVarMat = m;
  else inkMat = m;
  return m;
}

/** Cel-shade every solid part of a character and give the bigger ones an ink outline */
export function stylizeCharacter(root: THREE.Object3D) {
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    // Perf: tiny parts (eyes, teeth, buttons, curls) cast no shadow; nobody sees them in a 1024 map
    if (mesh.isMesh && mesh.castShadow && mesh.geometry) {
      const g = mesh.geometry as THREE.BufferGeometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      const sc = Math.max(Math.abs(mesh.scale.x), Math.abs(mesh.scale.y), Math.abs(mesh.scale.z));
      if ((mesh as THREE.InstancedMesh).isInstancedMesh || (g.boundingSphere && g.boundingSphere.radius * sc < 0.07)) mesh.castShadow = false;
    }
    if (!mesh.isMesh || mesh.userData.ink || (mesh as THREE.InstancedMesh).isInstancedMesh) {
      // instanced bits (hair curls) still get cel shading, no outline
      if ((mesh as THREE.InstancedMesh).isInstancedMesh && mesh.material instanceof THREE.MeshStandardMaterial) celifyMaterial(mesh.material);
      return;
    }
    const mat = mesh.material as THREE.Material;
    if (Array.isArray(mesh.material) || !(mat instanceof THREE.MeshStandardMaterial)) return;
    if (mat.transparent || mat.opacity < 1) return;
    meshes.push(mesh);
  });
  for (const mesh of meshes) {
    const mat = mesh.material as THREE.MeshStandardMaterial;
    celifyMaterial(mat);
    if (!outlinesOn) continue;
    const g = mesh.geometry;
    if (!g.attributes.normal || ((g as THREE.BufferGeometry).morphAttributes.position && !g.userData.inkHull)) continue;
    if (!g.boundingSphere) g.computeBoundingSphere();
    // thin shells (double-sided cloth, discs, arcs) and tiny bits (eyes, buttons) get no ink
    if (mat.side === THREE.DoubleSide || !mat.colorWrite || !mat.visible || mat.userData.noInk || mesh.userData.noInk) continue;
    if (!g.boundingSphere || (g.boundingSphere.radius < 0.1 && !mat.userData.forceInk)) continue;
    const skinned = (mesh as THREE.SkinnedMesh).isSkinnedMesh ? (mesh as THREE.SkinnedMesh) : null;
    const hull = skinned ? new THREE.SkinnedMesh((g.userData.inkHull as THREE.BufferGeometry | undefined) ?? g, getInk(!!g.attributes.inkW)) : new THREE.Mesh((g.userData.inkHull as THREE.BufferGeometry | undefined) ?? g, getInk(!!g.attributes.inkW));
    if (skinned) {
      (hull as unknown as THREE.SkinnedMesh).bind(skinned.skeleton, skinned.bindMatrix);
      hull.frustumCulled = false;
    }
    if (g.morphAttributes.position) hull.morphTargetInfluences = mesh.morphTargetInfluences; // expressions move the outline too
    hull.userData.ink = true;
    hull.castShadow = false;
    hull.receiveShadow = false;
    hull.renderOrder = mesh.renderOrder;
    mesh.add(hull);
  }
}
