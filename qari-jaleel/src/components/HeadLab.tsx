import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ARCADE_BOSS_IDS, getArcadeBossProfile } from '../data/arcadeBosses';
import { createStarterRoster, resolveFighterStyle } from '../data/roster';
import { applyFighterPose, createFighterRig, getCharacterBodySpec } from '../engine/fighterRig';

/**
 * Developer-only head inspection sheet (open the game with ?headlab).
 * Shows every starter fighter's head close up from the front and from three-quarter angles.
 */
/** big men with big heads need the camera further back */
const profileScale = (id: string) => (id.startsWith('boss_') ? 1.25 : 1);
export function HeadLab() {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ref.current!;
    const [W, H] = (new URLSearchParams(window.location.search).get('sz') ?? '1500,760').split(',').map(Number); // ?sz=300,480 small and fast
    const port = new URLSearchParams(window.location.search).has('port'); // ?port: one framed bust on a clear background (scripts/portraits.cjs)
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: port, preserveDrawingBuffer: port });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.setSize(W, H);
    renderer.setScissorTest(true);
    renderer.shadowMap.enabled = true;
    el.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    if (!port) scene.background = new THREE.Color('#3a2a22');
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.add(new THREE.HemisphereLight(0xffe6cc, 0x3b2214, 1.0));
    const key = new THREE.DirectionalLight(0xffd296, 1.8); key.position.set(2.4, 4.2, 3.4); scene.add(key);
    const fill = new THREE.DirectionalLight(0xfff4e6, 0.7); fill.position.set(-0.6, 2.0, 4.5); scene.add(fill);
    const rim = new THREE.DirectionalLight(0xffbe76, 1.4); rim.position.set(-2.4, 2.7, -3.1); scene.add(rim);

    const bodyView = new URLSearchParams(window.location.search).has('body');
    const onlyRaw = new URLSearchParams(window.location.search).get('only');
    const starters = createStarterRoster().slice(0, 6);
    const all = [...starters, ...ARCADE_BOSS_IDS.map((id) => getArcadeBossProfile(id)!)]; // 6..10: arcade bosses
    const roster = onlyRaw ? onlyRaw.split(',').map((i) => all[+i]) : starters;
    const rigs = roster.map((p) => {
      const rig = createFighterRig(p, '#F59E0B', 8);
      scene.add(rig.root);
      return { p, rig };
    });
    (window as unknown as { __labRigs: unknown }).__labRigs = rigs.map((r) => r.rig); // debug: scripts read joint matrices
    const cols = rigs.length, rows = port ? 1 : 2, cw = W / cols, ch = H / rows;
    const yaws = [0, Number(new URLSearchParams(window.location.search).get('yaw') ?? 0.7)]; // ?yaw= second row angle
    const camera = new THREE.PerspectiveCamera(24, cw / ch, 0.05, 20);
    let raf = 0;
    const draw = () => {
      if ((window as unknown as { __labStop?: boolean }).__labStop) return;
      renderer.clear();
      rigs.forEach(({ p, rig }, c) => {
        {
          const q = new URLSearchParams(window.location.search);
          rig.coverKind = Number(q.get('cover') ?? 0);
          rig.celebrateKind = Number(q.get('cel') ?? 0);
          rig.celebrateGag = q.has('gag');
          rig.modest = q.has('modest');
          applyFighterPose(rig, (q.get('action') as never) ?? 'idle', Number(q.get('phase') ?? 0), Number(q.get('t') ?? 0), 1, 0, 0, false, resolveFighterStyle(p), Number(q.get('vx') ?? 0));
        }
        if (!rig.mocap) { rig.torso.rotation.y = 0; rig.headGroup.rotation.set(0, 0, 0); }
        const headY = 1.9 * getCharacterBodySpec(p).heightScale;
        rigs.forEach(({ rig: o }) => (o.root.visible = o === rig));
        for (let r = 0; r < rows; r++) {
          rig.root.rotation.y = yaws[port ? 1 : r];
          if (bodyView) {
            const hs = getCharacterBodySpec(p).heightScale;
            if (new URLSearchParams(window.location.search).has('mid')) {
              camera.position.set(0, 1.3 * hs, 2.7 * hs);
              camera.lookAt(0, 1.12 * hs, 0);
            } else {
              camera.position.set(0, 1.05 * hs, 4.4 * hs);
              camera.lookAt(0, 0.98 * hs, 0);
            }
          } else {
            const far = Number(new URLSearchParams(window.location.search).get('far') ?? 1); // ?far=1.6 whole head
            camera.position.set(0, headY - 0.01, 1.35 * far);
            camera.lookAt(0, headY - 0.01, 0);
            if (port) {
              const y = 1.91 * getCharacterBodySpec(p).heightScale;
              const k = profileScale(p.id);
              camera.position.set(0.25 * k, y + 0.02, 3.1 * k);
              camera.lookAt(0, y - 0.17 * k, 0);
            }
          }
          const x = c * cw, y = H - (r + 1) * ch;
          renderer.setViewport(x, y, cw, ch);
          renderer.setScissor(x, y, cw, ch);
          renderer.render(scene, camera);
        }
      });
      raf = requestAnimationFrame(draw);
    };
    draw();
    const t = setTimeout(() => ((window as unknown as { HEADLAB_READY: boolean }).HEADLAB_READY = true), 3500);
    return () => { cancelAnimationFrame(raf); clearTimeout(t); renderer.dispose(); el.innerHTML = ''; };
  }, []);
  return <div ref={ref} style={{ background: '#000', minHeight: '100vh' }} />;
}
