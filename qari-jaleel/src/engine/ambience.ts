import { soundEngine } from './sound';
import { getSettings } from '../utils/settings';

/**
 * Village ambience (not music): market murmur, rain hiss, crickets at dusk, birds, an occasional temple bell and thunder.
 * Procedural Web Audio, started with the street modes and driven by the stage's zone and rain amount.
 */
class Ambience {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private murmur: GainNode | null = null;
  private rain: GainNode | null = null;
  private cricket: GainNode | null = null;
  private nodes: (AudioScheduledSourceNode)[] = [];
  private birdT = 3;
  private bellT = 20;
  private running = false;

  private noise(ctx: AudioContext, sec: number): AudioBuffer {
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * sec), ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  public start() {
    if (this.running || !getSettings().ambientSound) return;
    const ctx = soundEngine.getAudioContext();
    if (!ctx) return;
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = 0;
    master.gain.linearRampToValueAtTime(1, ctx.currentTime + 1.5);
    master.connect(ctx.destination);
    this.master = master;
    const buf = this.noise(ctx, 4);
    const src = (): AudioBufferSourceNode => {
      const s = ctx.createBufferSource();
      s.buffer = buf;
      s.loop = true;
      s.start(0, Math.random() * 3);
      this.nodes.push(s);
      return s;
    };
    // market murmur: two band-passed noise layers with a slow swell
    this.murmur = ctx.createGain();
    this.murmur.gain.value = 0.03;
    for (const [f, q, g] of [[380, 0.7, 1], [1150, 1.1, 0.5]] as [number, number, number][]) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = q;
      const gg = ctx.createGain();
      gg.gain.value = g;
      src().connect(bp);
      bp.connect(gg);
      gg.connect(this.murmur);
    }
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.17;
    const lfoG = ctx.createGain();
    lfoG.gain.value = 0.01;
    lfo.connect(lfoG);
    lfoG.connect(this.murmur.gain);
    lfo.start();
    this.nodes.push(lfo);
    this.murmur.connect(master);
    // rain hiss
    this.rain = ctx.createGain();
    this.rain.gain.value = 0;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2400;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 9000;
    src().connect(hp);
    hp.connect(lp);
    lp.connect(this.rain);
    this.rain.connect(master);
    // crickets: a high tone pulsed fast
    this.cricket = ctx.createGain();
    this.cricket.gain.value = 0;
    const cr = ctx.createOscillator();
    cr.frequency.value = 4600;
    const am = ctx.createGain();
    am.gain.value = 0.5;
    const amLfo = ctx.createOscillator();
    amLfo.frequency.value = 21;
    const amLfoG = ctx.createGain();
    amLfoG.gain.value = 0.5;
    amLfo.connect(amLfoG);
    amLfoG.connect(am.gain);
    cr.connect(am);
    am.connect(this.cricket);
    this.cricket.connect(master);
    cr.start();
    amLfo.start();
    this.nodes.push(cr, amLfo);
    this.running = true;
  }

  public stop() {
    if (!this.running || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const m = this.master;
    const nodes = this.nodes;
    m.gain.cancelScheduledValues(ctx.currentTime);
    m.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.6);
    window.setTimeout(() => {
      nodes.forEach((n) => {
        try {
          n.stop();
        } catch {
          // already stopped
        }
      });
      m.disconnect();
    }, 800);
    this.nodes = [];
    this.running = false;
  }

  /** zone: 0..2 (street to Mela dusk), rain: 0..1 */
  public update(dt: number, zone: number, rain: number) {
    if (!this.running || !this.ctx) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    this.murmur?.gain.setTargetAtTime((0.032 + (zone > 1.5 ? 0.012 : 0)) * (1 - rain * 0.4), t, 0.5);
    this.rain?.gain.setTargetAtTime(rain * 0.085, t, 0.6);
    this.cricket?.gain.setTargetAtTime(Math.max(0, zone - 1.2) * 0.006 * (1 - rain), t, 1);
    this.birdT -= dt;
    if (this.birdT <= 0) {
      this.birdT = 3 + Math.random() * 6;
      if (zone < 1.6 && rain < 0.3) this.chirp(ctx);
    }
    this.bellT -= dt;
    if (this.bellT <= 0) {
      this.bellT = 28 + Math.random() * 25;
      if (zone < 1.5) this.bell(ctx);
    }
  }

  private chirp(ctx: AudioContext) {
    if (!this.master) return;
    const n = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const t = ctx.currentTime + i * 0.13;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      const f = 2600 + Math.random() * 1600;
      o.frequency.setValueAtTime(f, t);
      o.frequency.exponentialRampToValueAtTime(f * 1.35, t + 0.07);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.018, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 0.1);
    }
  }

  private bell(ctx: AudioContext) {
    if (!this.master) return;
    const t = ctx.currentTime;
    for (const [mul, vol] of [[1, 0.03], [2.4, 0.015], [4.1, 0.008]] as [number, number][]) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = 520 * mul;
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
      o.connect(g);
      g.connect(this.master);
      o.start(t);
      o.stop(t + 3.3);
    }
  }

  public thunder() {
    if (!this.running || !this.ctx || !this.master) return;
    const ctx = this.ctx;
    const t = ctx.currentTime + 0.25;
    const s = ctx.createBufferSource();
    s.buffer = this.noise(ctx, 2.4);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(500, t);
    lp.frequency.exponentialRampToValueAtTime(90, t + 2.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.22, t + 0.12);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
    s.connect(lp);
    lp.connect(g);
    g.connect(this.master);
    s.start(t);
  }
}

export const ambience = new Ambience();
