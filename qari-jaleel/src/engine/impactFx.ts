import * as THREE from 'three';

/**
 * Comic hit feel: pooled billboard sprites, shared by Street/Endless and Arcade.
 * - impact stars: jagged yellow/white starbursts with ink edges that pop at the contact point
 * - speed lines: radial action lines around heavy hits
 * - dust puffs: soft tan clouds for dodges, skids, landings
 * Each live sprite is one draw call; idle ones are invisible (no cost).
 */

function canvasTex(size: number, draw: (c: CanvasRenderingContext2D, s: number) => void) {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  draw(cv.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function starPath(c: CanvasRenderingContext2D, cx: number, cy: number, spikes: number, rOut: number, rIn: number, seed: number) {
  c.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2 + seed;
    const jitter = 0.82 + (((i * 7919 + seed * 1000) % 97) / 97) * 0.36;
    const r = (i % 2 === 0 ? rOut * jitter : rIn);
    const x = cx + Math.cos(a) * r;
    const y = cy + Math.sin(a) * r;
    if (i === 0) c.moveTo(x, y);
    else c.lineTo(x, y);
  }
  c.closePath();
}

type Fx = { sprite: THREE.Sprite; mat: THREE.SpriteMaterial; life: number; max: number; size: number; vx: number; vy: number; vz: number; spin: number; kind: 0 | 1 | 2 };

export class ImpactFx {
  private stars: Fx[] = [];
  private lines: Fx[] = [];
  private puffs: Fx[] = [];
  private textures: THREE.Texture[] = [];
  private group = new THREE.Group();

  constructor(private scene: THREE.Scene, lowEnd = false) {
    const starTex = canvasTex(128, (c, s) => {
      const m = s / 2;
      starPath(c, m, m, 9, m * 0.96, m * 0.42, 0.2);
      c.fillStyle = '#1F120B';
      c.fill();
      starPath(c, m, m, 9, m * 0.84, m * 0.36, 0.2);
      c.fillStyle = '#FFC21A';
      c.fill();
      starPath(c, m, m, 7, m * 0.52, m * 0.24, 0.9);
      c.fillStyle = '#FFF7D6';
      c.fill();
    });
    const lineTex = canvasTex(256, (c, s) => {
      const m = s / 2;
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + (i % 3) * 0.05;
        const r0 = m * (0.42 + ((i * 37) % 11) / 60);
        const w = 0.035 + ((i * 13) % 5) * 0.008;
        c.beginPath();
        c.moveTo(m + Math.cos(a - w) * m * 0.98, m + Math.sin(a - w) * m * 0.98);
        c.lineTo(m + Math.cos(a) * r0, m + Math.sin(a) * r0);
        c.lineTo(m + Math.cos(a + w) * m * 0.98, m + Math.sin(a + w) * m * 0.98);
        c.closePath();
        c.fillStyle = i % 4 === 0 ? 'rgba(31,18,11,0.85)' : 'rgba(255,248,230,0.95)';
        c.fill();
      }
      // fade the outer rim so the lines don't end in a hard circle
      c.globalCompositeOperation = 'destination-in';
      const g = c.createRadialGradient(m, m, m * 0.3, m, m, m);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.8, 'rgba(0,0,0,1)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, s, s);
    });
    const puffTex = canvasTex(64, (c, s) => {
      const m = s / 2;
      for (let k = 0; k < 5; k++) {
        const ox = m + Math.cos(k * 1.3) * m * 0.28;
        const oy = m + Math.sin(k * 1.9) * m * 0.2;
        const g = c.createRadialGradient(ox, oy, 0, ox, oy, m * 0.62);
        g.addColorStop(0, 'rgba(255,255,255,0.55)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        c.fillStyle = g;
        c.fillRect(0, 0, s, s);
      }
    });
    this.textures.push(starTex, lineTex, puffTex);
    const make = (tex: THREE.Texture, n: number, kind: 0 | 1 | 2, list: Fx[]) => {
      for (let i = 0; i < n; i++) {
        const mat = new THREE.SpriteMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          depthTest: kind === 2, // stars and lines draw over bodies; dust sits in the world
          color: kind === 2 ? '#CDAE86' : '#FFFFFF',
          fog: kind === 2,
        });
        const sprite = new THREE.Sprite(mat);
        sprite.visible = false;
        sprite.renderOrder = kind === 2 ? 2 : 20 + kind;
        sprite.frustumCulled = false;
        this.group.add(sprite);
        list.push({ sprite, mat, life: 0, max: 1, size: 1, vx: 0, vy: 0, vz: 0, spin: 0, kind });
      }
    };
    make(starTex, lowEnd ? 5 : 8, 0, this.stars);
    make(lineTex, 3, 1, this.lines);
    make(puffTex, lowEnd ? 14 : 22, 2, this.puffs);
    this.group.name = 'impact_fx';
    scene.add(this.group);
  }

  private take(list: Fx[]) {
    let best = list[0];
    for (const f of list) {
      if (f.life <= 0) return f;
      if (f.life < best.life) best = f;
    }
    return best; // pool full: recycle the oldest
  }

  /** Starburst at a hit. power ~0.6 (jab) .. 1.6 (finisher) */
  star(x: number, y: number, z: number, power = 1) {
    const f = this.take(this.stars);
    f.max = f.life = 0.16 + power * 0.06;
    f.size = 0.55 + power * 0.42;
    f.sprite.position.set(x, y, z + 0.15);
    f.mat.rotation = Math.random() * Math.PI;
    f.spin = (Math.random() - 0.5) * 3;
    f.sprite.visible = true;
  }

  /** Radial action lines around a heavy hit */
  speedLines(x: number, y: number, z: number, power = 1) {
    const f = this.take(this.lines);
    f.max = f.life = 0.24;
    f.size = 2.6 + power * 1.2;
    f.sprite.position.set(x, y, z + 0.1);
    f.mat.rotation = Math.random() * Math.PI;
    f.spin = 0;
    f.sprite.visible = true;
  }

  /** Soft dust cloud on the ground; dx/dz drift */
  puff(x: number, z: number, size = 0.7, dx = 0, dz = 0, y = 0.22) {
    const f = this.take(this.puffs);
    f.max = f.life = 0.42 + Math.random() * 0.18;
    f.size = size * (0.8 + Math.random() * 0.4);
    f.sprite.position.set(x + (Math.random() - 0.5) * 0.15, y, z + (Math.random() - 0.5) * 0.1);
    f.vx = dx + (Math.random() - 0.5) * 0.5;
    f.vy = 0.35 + Math.random() * 0.3;
    f.vz = dz;
    f.mat.rotation = Math.random() * Math.PI * 2;
    f.spin = (Math.random() - 0.5) * 1.5;
    f.sprite.visible = true;
  }

  /** Ring of dust for a body hitting the ground */
  landing(x: number, z: number, impact: number) {
    const n = Math.min(6, 2 + Math.round(impact * 0.5));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.puff(x + Math.cos(a) * 0.25, z + Math.sin(a) * 0.12, 0.7 + impact * 0.06, Math.cos(a) * 1.4, Math.sin(a) * 0.5, 0.18);
    }
  }

  update(dt: number) {
    for (const list of [this.stars, this.lines, this.puffs]) {
      for (const f of list) {
        if (f.life <= 0) continue;
        f.life -= dt;
        if (f.life <= 0) {
          f.sprite.visible = false;
          continue;
        }
        const t = 1 - f.life / f.max; // 0..1
        let s: number;
        let o: number;
        if (f.kind === 0) {
          // pop: overshoot then settle and fade
          s = t < 0.3 ? (t / 0.3) * 1.25 : 1.25 - (t - 0.3) * 0.5;
          o = t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45;
        } else if (f.kind === 1) {
          s = 0.75 + t * 0.45;
          o = t < 0.25 ? t / 0.25 : 1 - (t - 0.25) / 0.75;
          o *= 0.9;
        } else {
          s = 0.45 + Math.sqrt(t) * 1.0;
          o = (t < 0.15 ? t / 0.15 : 1 - (t - 0.15) / 0.85) * 0.6;
          f.sprite.position.x += f.vx * dt;
          f.sprite.position.y += f.vy * dt;
          f.sprite.position.z += f.vz * dt;
          f.vx *= Math.exp(-3 * dt);
          f.vz *= Math.exp(-3 * dt);
        }
        f.mat.rotation += f.spin * dt;
        f.mat.opacity = Math.max(0, o);
        f.sprite.scale.setScalar(f.size * s);
      }
    }
  }

  dispose() {
    this.scene.remove(this.group);
    for (const list of [this.stars, this.lines, this.puffs]) for (const f of list) f.mat.dispose();
    this.textures.forEach((t) => t.dispose());
  }
}
