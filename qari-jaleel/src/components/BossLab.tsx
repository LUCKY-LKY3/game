import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { applyFighterPose, createFighterRig } from '../engine/fighterRig';
import { createStarterRoster, resolveFighterStyle } from '../data/roster';
import { ARCADE_BOSS_IDS, getArcadeBossProfile } from '../data/arcadeBosses';

/** Developer page (?bosslab): Fady next to the five arcade bosses, to compare size and looks */
export function BossLab() {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ref.current!;
    const W = window.innerWidth;
    const H = window.innerHeight;
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(W, H);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#2A1B12');
    scene.add(new THREE.HemisphereLight(0xffe9cf, 0x4a2f1e, 1.6));
    const key = new THREE.DirectionalLight(0xffd9a8, 2.4);
    key.position.set(2, 4, 6);
    scene.add(key);
    const profiles = [createStarterRoster()[0], ...ARCADE_BOSS_IDS.map((id) => getArcadeBossProfile(id)!)];
    const rigs = profiles.map((p, i) => {
      const rig = createFighterRig(p, '#F59E0B', 2);
      rig.rageRing.visible = false;
      rig.root.position.set((i - 2.5) * 1.9, 0, 0);
      scene.add(rig.root);
      return { p, rig };
    });
    const only = new URLSearchParams(window.location.search).get('only');
    const cam = new THREE.PerspectiveCamera(30, W / H, 0.1, 60);
    if (only !== null) {
      // close-up of one boss (index into the line-up: 0 Fady, 1..5 bosses)
      const idx = Number(only);
      rigs.forEach(({ rig }, i) => (rig.root.visible = i === idx));
      const x = (idx - 2.5) * 1.9;
      cam.position.set(x + 1.2, 2.0, 5.2);
      cam.lookAt(x, 1.55, 0);
    } else {
      cam.position.set(0, 2.1, 12.5);
      cam.lookAt(0, 1.55, 0);
    }
    const labels = document.createElement('div');
    labels.style.cssText = 'position:fixed;left:0;right:0;bottom:6px;display:flex;color:#fff;font:700 13px system-ui;text-align:center';
    profiles.forEach((p) => {
      const d = document.createElement('div');
      d.style.flex = '1';
      d.textContent = p.name;
      labels.appendChild(d);
    });
    el.appendChild(labels);
    let raf = 0;
    const draw = () => {
      const t = performance.now() / 1000;
      rigs.forEach(({ p, rig }) => {
        applyFighterPose(rig, 'idle', 0, t, 1, 0, 0, false, resolveFighterStyle(p));
        rig.root.rotation.y = Number(new URLSearchParams(window.location.search).get('yaw') ?? 0.3);
      });
      renderer.render(scene, cam);
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => {
      cancelAnimationFrame(raf);
      renderer.dispose();
    };
  }, []);
  return <div ref={ref} style={{ position: 'fixed', inset: 0, background: '#000' }} />;
}
