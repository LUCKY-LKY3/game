import * as THREE from 'three';
import { FighterProfile } from '../types/game';
import { applyFighterPose, createFighterRig } from '../engine/fighterRig';
import { ARCADE_BOSS_IDS, getArcadeBossProfile } from '../data/arcadeBosses';

const cache = new Map<string, string>();

/** Draws a head-and-shoulders portrait of a 3D boss with an offscreen renderer (no image files needed) */
function renderPortrait(profile: FighterProfile): string {
  const W = 256;
  const H = 320;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#2A1B12');
  scene.add(new THREE.HemisphereLight(0xffe9cf, 0x4a2f1e, 1.5));
  const key = new THREE.DirectionalLight(0xffd9a8, 2.4);
  key.position.set(2, 3, 4);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xff7a3a, 1.2);
  rim.position.set(-3, 2, -2);
  scene.add(rim);
  const rig = createFighterRig(profile, '#F59E0B', 2, true);
  rig.rageRing.visible = false;
  scene.add(rig.root);
  applyFighterPose(rig, 'idle', 0, 0, 1, 0, 0, false, profile.fightingStyle ?? 'bollywood_hero');
  rig.root.rotation.y = 0.35;
  rig.root.updateMatrixWorld(true);
  const head = new THREE.Vector3();
  rig.headGroup.getWorldPosition(head);
  const cam = new THREE.PerspectiveCamera(26, W / H, 0.1, 50);
  cam.position.set(head.x + 0.5, head.y + 0.08, head.z + 3.0);
  cam.lookAt(head.x, head.y - 0.06, head.z);
  renderer.render(scene, cam);
  const url = canvas.toDataURL('image/jpeg', 0.85);
  rig.dispose?.();
  renderer.dispose();
  renderer.forceContextLoss();
  return url;
}

/** Boss profiles in ladder order, with portraits rendered once and cached */
export function getArcadeBosses(): FighterProfile[] {
  return ARCADE_BOSS_IDS.map((id) => {
    const base = getArcadeBossProfile(id)!;
    if (!cache.has(id)) {
      try {
        cache.set(id, renderPortrait(base));
      } catch {
        cache.set(id, '');
      }
    }
    return { ...base, portraitUrl: cache.get(id) ?? '' };
  });
}
