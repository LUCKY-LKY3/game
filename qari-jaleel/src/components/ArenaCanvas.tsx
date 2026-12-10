import { getSettings } from '../utils/settings';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import * as THREE from 'three';
import { setToonOutlines } from '../engine/toon';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  Difficulty,
  FighterProfile,
  GameMode,
  HudSnapshot,
  isStreetBrawlMode,
  PlayerInputState,
  StageId,
  VillageBoonId,
} from '../types/game';
import { createFighterRig } from '../engine/fighterRig';
import { buildVillageStage } from '../engine/villageStage';
import { buildStreetStage } from '../engine/streetStage';
import { AkharaCombatEngine, createEmptyInput } from '../engine/combatEngine';
import { StreetBrawlEngine } from '../engine/streetBrawlEngine';
import { soundEngine } from '../engine/sound';
import { todaysMod } from '../engine/street/daily';
import { getStageById } from '../data/roster';

export interface ArenaCanvasHandle {
  restartMatch: () => void;
  setTouchHold: (control: 'left' | 'right' | 'up' | 'down' | 'block', active: boolean) => void;
  setTouchDirections: (dirs: { left: boolean; right: boolean; up: boolean; down: boolean }) => void;
  triggerTouchAction: (
    action:
      | 'lp'
      | 'rp'
      | 'kick'
      | 'sidestep'
      | 'throw'
      | 'rage'
      | 'switch'
      | 'assist'
      | 'panic_special'
      | 'jump'
  ) => void;
  triggerTouchDash: (dir: -1 | 1) => void;
  selectVillageBoon: (boonId: VillageBoonId) => void;
}

interface ArenaCanvasProps {
  p1Profile: FighterProfile;
  p2Profile: FighterProfile;
  stageId: StageId;
  mode: GameMode;
  difficulty: Difficulty;
  attractMode: boolean;
  paused: boolean;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onMatchFinish?: (winnerSide: 1 | 2, stats?: import('../types/game').MatchStats) => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const ArenaCanvas = forwardRef<ArenaCanvasHandle, ArenaCanvasProps>(function ArenaCanvas(
  {
    p1Profile,
    p2Profile,
    stageId,
    mode,
    difficulty,
    attractMode,
    paused,
    onHudUpdate,
    onMatchFinish,
  },
  ref
) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<AkharaCombatEngine | StreetBrawlEngine | null>(null);
  const p1InputRef = useRef<PlayerInputState>(createEmptyInput());
  const p2InputRef = useRef<PlayerInputState>(createEmptyInput());
  const onHudUpdateRef = useRef(onHudUpdate);
  const onMatchFinishRef = useRef(onMatchFinish);
  const pausedRef = useRef(paused);
  const [contextLost, setContextLost] = useState(false);

  onHudUpdateRef.current = onHudUpdate;
  onMatchFinishRef.current = onMatchFinish;
  pausedRef.current = paused;

  useEffect(() => {
    const engine = engineRef.current;
    if (engine) {
      engine.paused = paused;
      if (engine instanceof StreetBrawlEngine || !attractMode) {
        if (paused) {
          soundEngine.stopDholLoop();
        } else if (engine.getHudSnapshot().phase !== 'MATCH_OVER') {
          soundEngine.startDholLoop();
        }
      }
    }
  }, [paused]);

  useImperativeHandle(ref, () => ({
    restartMatch: () => {
      engineRef.current?.restartMatch();
      if (engineRef.current) {
        onHudUpdateRef.current(engineRef.current.getHudSnapshot());
      }
    },
    setTouchHold: (control, active) => {
      p1InputRef.current[control] = active;
    },
    setTouchDirections: (dirs) => {
      p1InputRef.current.left = dirs.left;
      p1InputRef.current.right = dirs.right;
      p1InputRef.current.up = dirs.up;
      p1InputRef.current.down = dirs.down;
    },
    triggerTouchAction: (action) => {
      const inp = p1InputRef.current;
      if (action === 'lp') inp.lpPressed = true;
      else if (action === 'rp') inp.rpPressed = true;
      else if (action === 'kick') inp.kickPressed = true;
      else if (action === 'sidestep') inp.sidestepPressed = true;
      else if (action === 'throw') inp.throwPressed = true;
      else if (action === 'rage') inp.ragePressed = true;
      else if (action === 'switch') inp.switchPressed = true;
      else if (action === 'assist') inp.assistPressed = true;
      else if (action === 'panic_special') inp.panicSpecialPressed = true;
      else if (action === 'jump') inp.jumpPressed = true;
    },
    triggerTouchDash: (dir) => {
      p1InputRef.current.dashDir = dir;
    },
    selectVillageBoon: (boonId) => {
      const eng = engineRef.current;
      if (eng instanceof StreetBrawlEngine) {
        eng.selectVillageBoon(boonId);
        onHudUpdateRef.current(eng.getHudSnapshot());
      }
    },
  }));

  // Global keyboard bindings for Player 1 and Local Player 2 (with double-tap A/D dash & Tap/Hold Tab/C Assist)
  useEffect(() => {
    let lastLeftTap = 0;
    let lastRightTap = 0;
    let switchHoldTimer: number | null = null;
    let switchHoldFired = false;

    const handleKey = (e: KeyboardEvent, down: boolean) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      const code = e.code;
      const p1 = p1InputRef.current;
      const p2 = p2InputRef.current;

      // Prevent arrow/space/tab page scrolling or focus jump during combat
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Tab'].includes(code) &&
        !attractMode
      ) {
        e.preventDefault();
      }

      // Double-tap A / D sprint dash detection (< 260ms)
      if (down && !e.repeat) {
        const now = performance.now();
        if (code === 'KeyA') {
          if (now - lastLeftTap < 260) p1.dashDir = -1;
          lastLeftTap = now;
        } else if (code === 'KeyD') {
          if (now - lastRightTap < 260) p1.dashDir = 1;
          lastRightTap = now;
        }
      }

      // Tap vs Hold (0.3s) Tag-Team Assist on Tab / KeyC
      if (code === 'Tab' || code === 'KeyC') {
        if (down && !e.repeat) {
          switchHoldFired = false;
          if (switchHoldTimer !== null) window.clearTimeout(switchHoldTimer);
          switchHoldTimer = window.setTimeout(() => {
            switchHoldFired = true;
            switchHoldTimer = null;
            p1.assistPressed = true;
          }, 300);
        } else if (!down) {
          if (switchHoldTimer !== null) {
            window.clearTimeout(switchHoldTimer);
            switchHoldTimer = null;
          }
          if (!switchHoldFired) {
            p1.switchPressed = true;
          }
          switchHoldFired = false;
        }
        return;
      }

      // Player 1: WASD + Space (Jump in Brawl / Block in 1v1) + Q (Guard/Parry) + F/G/H/E/R/T/V
      if (code === 'KeyA') p1.left = down;
      else if (code === 'KeyD') p1.right = down;
      else if (code === 'KeyW') p1.up = down;
      else if (code === 'KeyS') p1.down = down;
      else if (code === 'KeyQ') p1.block = down;
      else if (code === 'Space') {
        if (isStreetBrawlMode(mode)) {
          if (down && !e.repeat) p1.jumpPressed = true;
        } else {
          p1.block = down;
        }
      } else if (down && !e.repeat) {
        if (code === 'KeyF') p1.lpPressed = true;
        else if (code === 'KeyG') p1.rpPressed = true;
        else if (code === 'KeyH') p1.kickPressed = true;
        else if (code === 'KeyE' || code === 'ShiftLeft') p1.sidestepPressed = true;
        else if (code === 'KeyR') p1.throwPressed = true;
        else if (code === 'KeyT') p1.ragePressed = true;
        else if (code === 'KeyV') p1.panicSpecialPressed = true;
      }

      // Player 2 (Local 2-Player): Arrows + J (Jab), K (Heavy), L (Kick), U (Throw), I (Rage), O/ShiftRight (Sidestep), Semicolon/Slash (Block)
      if (code === 'ArrowLeft') p2.left = down;
      else if (code === 'ArrowRight') p2.right = down;
      else if (code === 'ArrowUp') p2.up = down;
      else if (code === 'ArrowDown') p2.down = down;
      else if (code === 'Semicolon' || code === 'Slash' || code === 'ControlRight') p2.block = down;
      else if (down && !e.repeat) {
        if (code === 'KeyJ') p2.lpPressed = true;
        else if (code === 'KeyK') p2.rpPressed = true;
        else if (code === 'KeyL') p2.kickPressed = true;
        else if (code === 'KeyO' || code === 'ShiftRight') p2.sidestepPressed = true;
        else if (code === 'KeyU') p2.throwPressed = true;
        else if (code === 'KeyI') p2.ragePressed = true;
      }
    };

    const onDown = (e: KeyboardEvent) => handleKey(e, true);
    const onUp = (e: KeyboardEvent) => handleKey(e, false);
    const onBlur = () => {
      p1InputRef.current = createEmptyInput();
      p2InputRef.current = createEmptyInput();
    };

    window.addEventListener('keydown', onDown);
    window.addEventListener('keyup', onUp);
    window.addEventListener('blur', onBlur);
    return () => {
      if (switchHoldTimer !== null) window.clearTimeout(switchHoldTimer);
      window.removeEventListener('keydown', onDown);
      window.removeEventListener('keyup', onUp);
      window.removeEventListener('blur', onBlur);
    };
  }, [attractMode, mode]);

  // Isolated Three.js WebGL scene lifecycle
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const forceHq = new URLSearchParams(window.location.search).has('hq'); // debug: ?hq forces full quality
    const isSoftwareGl = forceHq ? false : detectSoftwareWebGL();
    // Graphics setting: auto picks Medium on weaker phones, Low turns shadows off and drops resolution
    const gSetting = getSettings().graphics ?? 'auto';
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
    const weakPhone = (window.matchMedia?.('(pointer: coarse)').matches ?? false) && (mem <= 3 || (navigator.hardwareConcurrency ?? 8) <= 4);
    const gLevel: 'low' | 'medium' | 'high' = gSetting === 'auto' ? (weakPhone ? 'medium' : 'high') : gSetting;
    // Comic ink outlines cost extra draw calls: off on Low graphics and battery saver
    setToonOutlines(gLevel !== 'low' && !getSettings().batterySaver);
    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl && gLevel !== 'low',
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    // Phones: cap resolution at 1.5x (big saving, hard to see the difference); adapt down further if the frame rate drops
    const isTouchDevice = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    const prCapBase = gLevel === 'low' ? 1 : gLevel === 'medium' ? 1.25 : isTouchDevice ? 1.5 : 2;
    const prCap = getSettings().batterySaver ? Math.min(prCapBase, 1.15) : prCapBase;
    let pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, prCap);
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl && gLevel !== 'low';
    // Phones: plain PCF (soft PCF is several taps more per pixel) and the shadow map redraws every other frame
    const cheapShadows = isTouchDevice || gLevel !== 'high';
    renderer.shadowMap.type = cheapShadows ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    if (cheapShadows) renderer.shadowMap.autoUpdate = false;
    let shadowFrame = 0;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const onContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    const scene = new THREE.Scene();

    // Mandatory studio environment map for crisp brass & material reflections
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envRT.texture;
    pmrem.dispose();

    const camera = new THREE.PerspectiveCamera(44, width / height, 0.2, 125);
    camera.position.set(0, 5.3, 15.2);
    camera.lookAt(0, 1.15, 0);

    const maxAniso = renderer.capabilities.getMaxAnisotropy();

    const isStreetBrawl = !attractMode && isStreetBrawlMode(mode);
    // Phones / Medium / Low build the heroes at phone detail (lighter head sculpt, curls, textures)
    const lowDetail = isTouchDevice || gLevel !== 'high';
    const p1Rig = createFighterRig(p1Profile, '#F59E0B', maxAniso, lowDetail);
    const p2Rig = createFighterRig(p2Profile, isStreetBrawl ? '#38BDF8' : '#DC2626', maxAniso, lowDetail);
    scene.add(p1Rig.root);
    scene.add(p2Rig.root);

    let stageDispose: () => void;
    let stageTick: ((elapsed: number, dt: number) => void) | null = null;
    let engine: AkharaCombatEngine | StreetBrawlEngine;

    if (isStreetBrawl) {
      const streetStage = buildStreetStage(scene, getStageById(stageId), isSoftwareGl);
      stageDispose = streetStage.dispose;
      engine = new StreetBrawlEngine(
        scene,
        camera,
        streetStage,
        p1Profile,
        p2Profile,
        p1Rig,
        p2Rig,
        difficulty,
        (winnerSide) => onMatchFinishRef.current?.(winnerSide),
        mode === 'endless_mohalla'
      );
      if (mode === 'practice_yard') {
        engine.practiceMode = true;
        engine.restartMatch();
      } else if (mode === 'daily_dhamaal') {
        engine.dailyMod = todaysMod();
        engine.restartMatch();
      }
      if (window.location.search.includes('botdebug')) (window as unknown as { __brawl: unknown }).__brawl = engine; // debug: bot playtests
      if (window.location.search.includes('botdebug')) (window as unknown as { __renderer: unknown }).__renderer = renderer;
    } else {
      const villageStage = buildVillageStage(scene, stageId, maxAniso);
      stageDispose = villageStage.dispose;
      stageTick = villageStage.update;
      engine = new AkharaCombatEngine(
        scene,
        p1Profile,
        p2Profile,
        p1Rig,
        p2Rig,
        mode,
        difficulty,
        attractMode
      );
      // Arcade 1v1 / local 2P play the full track (not on the title-screen attract demo)
      if (!attractMode) {
        soundEngine.setDholIntensity('duel');
        soundEngine.startDholLoop();
      }
    }

    engine.paused = pausedRef.current;
    engineRef.current = engine;

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    onHudUpdateRef.current(engine.getHudSnapshot());

    const clock = new THREE.Clock();
    let frameId = 0;
    let disposed = false;
    let hudAccum = 0;
    let perfAccum = 0;
    let perfFrames = 0;
    let perfWarm = true;
    let matchFinishReported = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync?.(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    let lastTickMs = 0;
    let smoothDt = 1 / 60;
    let refreshDt = 0;
    let minGap = 1;
    let gapSamples = 0;
    const tick = () => {
      if (disposed) return;
      // Battery saver: only run every other frame (about 30 fps)
      // 120 Hz phones: lock to a steady 60 (mixed 8/16 ms frames judder and double the GPU load)
      const minFrameMs = getSettings().batterySaver ? 30 : isTouchDevice && refreshDt > 0 && refreshDt < 0.0095 ? 14 : 0;
      if (!isSoftwareGl && minFrameMs > 0) {
        const nowMs = performance.now();
        if (nowMs - lastTickMs < minFrameMs) {
          frameId = requestAnimationFrame(tick);
          return;
        }
        lastTickMs = nowMs;
      }
      // Smooth frame pacing: phones deliver jittery rAF gaps (15/18/14 ms...), which makes motion judder.
      // Ease the step toward the measured gap and snap it to the display's refresh interval.
      const rawDt = Math.min(clock.getDelta(), 0.1);
      if (rawDt > 0.045) smoothDt = rawDt; // real hitch: take it at once (capped below), no slow catch-up
      else smoothDt += (rawDt - smoothDt) * 0.18;
      let dt = smoothDt;
      if (refreshDt > 0) {
        const k = Math.max(1, Math.round(dt / refreshDt));
        if (Math.abs(dt - k * refreshDt) < refreshDt * 0.2) dt = k * refreshDt;
      }
      dt = Math.min(dt, 0.05);
      // learn the display refresh interval from the fastest stable gaps (60/90/120 Hz)
      // (learned once over the first ~60 frames, so the 60 fps lock below cannot fool it)
      if (gapSamples <= 60 && rawDt > 0.004 && rawDt < 0.04) {
        minGap = Math.min(minGap, rawDt);
        if (++gapSamples > 30) refreshDt = minGap < 0.0095 ? 1 / 120 : minGap < 0.0125 ? 1 / 90 : 1 / 60;
      }
      const elapsed = clock.elapsedTime;
      if (renderer.shadowMap.enabled && !renderer.shadowMap.autoUpdate) {
        shadowFrame++;
        if (shadowFrame % 2 === 0 || dt > 0.025) renderer.shadowMap.needsUpdate = true;
      }

      if (engine instanceof StreetBrawlEngine) {
        engine.step(dt, p1InputRef.current, p2InputRef.current);
      } else {
        engine.update(dt, p1InputRef.current, p2InputRef.current, camera);
        stageTick?.(elapsed, dt);
      }
      renderer.render(scene, camera);

      // Adaptive resolution: if the average frame time stays high, step the pixel ratio down (never below 0.75)
      if (!isSoftwareGl) {
        perfAccum += dt;
        perfFrames += 1;
        if (perfFrames >= 90) {
          const avgMs = (perfAccum / perfFrames) * 1000;
          if (perfWarm) perfWarm = false; // first window includes shader compile hitches
          else if (avgMs > 26 && pixelRatio > (gLevel === 'low' ? 0.6 : 0.8)) {
            pixelRatio = Math.max(gLevel === 'low' ? 0.5 : 0.75, pixelRatio - 0.25);
            renderer.setPixelRatio(pixelRatio);
            renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
          }
          perfAccum = 0;
          perfFrames = 0;
        }
      }

      // Push HUD snapshots cleanly at ~20Hz so React never thrashes the WebGL loop
      hudAccum += dt;
      if (hudAccum >= 0.05) {
        hudAccum = 0;
        const snap = engine.getHudSnapshot();
        onHudUpdateRef.current(snap);
        if (
          !(engine instanceof StreetBrawlEngine) &&
          snap.phase === 'MATCH_OVER' &&
          snap.stats.winnerSide &&
          !matchFinishReported
        ) {
          matchFinishReported = true;
          onMatchFinishRef.current?.(snap.stats.winnerSide, snap.stats);
        }
        if (snap.phase !== 'MATCH_OVER') {
          matchFinishReported = false;
        }
      }

      if (isSoftwareGl) afterDraw(tick);
      else frameId = requestAnimationFrame(tick);
    };

    tick();

    const handleResize = () => {
      if (!container || disposed) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    // Phones report stale sizes right after rotating, so re-measure a few times and watch the container itself
    const handleRotate = () => {
      handleResize();
      window.setTimeout(handleResize, 150);
      window.setTimeout(handleResize, 500);
    };
    window.addEventListener('resize', handleRotate);
    window.addEventListener('orientationchange', handleRotate);
    window.visualViewport?.addEventListener('resize', handleRotate);
    const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    resizeObserver?.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleRotate);
      window.removeEventListener('orientationchange', handleRotate);
      window.visualViewport?.removeEventListener('resize', handleRotate);
      resizeObserver?.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      if (!(engine instanceof StreetBrawlEngine)) soundEngine.stopDholLoop();
      engine.dispose();
      p1Rig.dispose();
      p2Rig.dispose();
      stageDispose();
      envRT.dispose();
      renderer.dispose();
      engineRef.current = null;
    };
  }, [p1Profile, p2Profile, stageId, mode, difficulty, attractMode]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#141210]">
      <div ref={mountRef} className="h-full w-full" />
      {contextLost && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#141210]/95 p-6 text-center">
          <div className="max-w-sm border border-[#F59E0B]/30 bg-[#221E1A] p-6">
            <h2 className="font-display text-3xl text-[#F59E0B]">Graphics Context Paused</h2>
            <p className="mt-2 text-sm text-[#B6AA9A]">
              Your browser temporarily paused 3D rendering. Click reload to resume the arena.
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 bg-[#F59E0B] px-5 py-2.5 text-sm font-semibold text-[#141210] whitespace-nowrap"
            >
              Reload Arena
            </button>
          </div>
        </div>
      )}
    </div>
  );
});
