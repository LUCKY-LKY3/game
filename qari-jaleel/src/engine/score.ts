/**
 * "Mohalla Theme": the game's own adaptive score, synthesised live with Web Audio.
 *
 * One constant base bed (tanpura drone, sub bass, shaker) always plays. Layers fade in on top per
 * game mode (dhol groove, bansuri hook, tabla + sitar fight layer, brass hype, boss drums, tension
 * tremolo) and the tempo glides between modes. Key: D Phrygian dominant (D Eb F# G A Bb C).
 *
 * Everything is scheduled on a 16th-note grid with a lookahead timer, so the same code can also
 * render offline (`pump(until)`) for demos.
 */
import type { MusicMode } from './music';

export type ScoreMode = MusicMode | 'title';
type Layer = 'groove' | 'melody' | 'fight' | 'hype' | 'boss' | 'tension';
const LAYERS: Layer[] = ['groove', 'melody', 'fight', 'hype', 'boss', 'tension'];

interface ModePlan {
  bpm: number;
  layers: Partial<Record<Layer, number>>;
  /** brightness of the whole mix (lowpass cutoff, Hz) */
  tone: number;
}

/** Tune each scene here: tempo, which layers play and how loud. */
const MODES: Record<ScoreMode, ModePlan> = {
  title: { bpm: 92, layers: { melody: 0.8 }, tone: 9000 },
  normal: { bpm: 104, layers: { groove: 1, melody: 0.75 }, tone: 12000 },
  hype: { bpm: 118, layers: { groove: 1, melody: 0.6, fight: 0.9, hype: 1 }, tone: 16000 },
  danger: { bpm: 110, layers: { groove: 0.9, fight: 0.8, tension: 1 }, tone: 5200 },
  boss: { bpm: 126, layers: { groove: 0.5, fight: 0.8, boss: 1 }, tone: 14000 },
  rage: { bpm: 136, layers: { fight: 1, hype: 0.9, boss: 1, tension: 0.6 }, tone: 16000 },
  duel: { bpm: 112, layers: { groove: 1, melody: 0.65, fight: 0.8 }, tone: 13000 },
};

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** 8-bar loop. Bass roots per bar (MIDI) */
const ROOTS = [38, 38, 39, 38, 36, 34, 39, 38];
/** bansuri hook: [16th step in the 8-bar loop, midi, length in 16ths] */
const HOOK: [number, number, number][] = [
  [0, 81, 3], [3, 82, 1], [4, 84, 2], [6, 82, 2], [8, 81, 4], [12, 78, 2], [14, 79, 2],
  [16, 81, 6], [22, 79, 2], [24, 78, 2], [26, 75, 2], [28, 74, 4],
  [32, 74, 2], [34, 75, 2], [36, 78, 2], [38, 79, 2], [40, 81, 4], [44, 84, 2], [46, 82, 2],
  [48, 81, 8], [56, 79, 2], [58, 78, 2], [60, 75, 4],
  [64, 86, 4], [68, 84, 2], [70, 82, 2], [72, 84, 4], [76, 81, 4],
  [80, 82, 2], [82, 81, 2], [84, 79, 2], [86, 78, 2], [88, 79, 4], [92, 81, 4],
  [96, 78, 2], [98, 79, 2], [100, 81, 2], [102, 82, 2], [104, 81, 2], [106, 79, 2], [108, 78, 2], [110, 75, 2],
  [112, 74, 10],
];
/** sitar ostinato offsets from the bar root (one bar of 16ths, -1 = rest) */
const SITAR = [12, -1, 12, 19, 12, -1, 13, 12, 15, -1, 12, 19, 17, 16, 13, 12];
/** dhol chaal: d = dagga (bass hand), t = tilli (stick) */
const DHOL = 'd.t.t.d.d.td.tt.';
/** tabla: n = na, g = ge, k = ke (muted), . = rest */
const TABLA = 'g.nkn.gnk.ngn.kn';

export class AdaptiveScore {
  private ctx: BaseAudioContext | null = null;
  private master: GainNode | null = null;
  private tone: BiquadFilterNode | null = null;
  private bus: GainNode | null = null;
  private verb: GainNode | null = null;
  private layerGain = new Map<Layer, GainNode>();
  private layerLevel = new Map<Layer, number>();
  private drone: AudioScheduledSourceNode[] = [];
  private droneGain: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private plucks = new Map<number, AudioBuffer>();
  private timer: number | null = null;
  private running = false;
  private mode: ScoreMode = 'normal';
  private bpm = MODES.normal.bpm;
  private targetBpm = MODES.normal.bpm;
  private step = 0;
  private nextTime = 0;
  private muted = false;
  private volume = 0.55;
  private lastNote = 74;

  private build(ctx: BaseAudioContext) {
    if (this.ctx === ctx && this.master) return;
    this.ctx = ctx;
    this.plucks.clear();
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 8;
    comp.attack.value = 0.005;
    comp.release.value = 0.2;
    master.connect(comp);
    comp.connect(ctx.destination);
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = MODES.normal.tone;
    tone.Q.value = 0.5;
    tone.connect(master);
    const bus = ctx.createGain();
    bus.gain.value = 0.9;
    bus.connect(tone);
    // small room: generated impulse response
    const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.6), ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.2);
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    const verb = ctx.createGain();
    verb.gain.value = 0.32;
    verb.connect(conv);
    conv.connect(tone);
    // shared noise
    const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noise = nb;
    this.layerGain.clear();
    for (const l of LAYERS) {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(bus);
      this.layerGain.set(l, g);
      this.layerLevel.set(l, 0);
    }
    this.master = master;
    this.tone = tone;
    this.bus = bus;
    this.verb = verb;
  }

  /** Start (or keep) the score on this context. Realtime contexts get a lookahead timer. */
  start(ctx: BaseAudioContext, realtime = true) {
    this.build(ctx);
    if (this.running) return;
    this.running = true;
    const t = ctx.currentTime + 0.08;
    this.nextTime = t;
    this.step = 0;
    this.bpm = this.targetBpm = MODES[this.mode].bpm;
    this.startDrone(t);
    this.applyMode(this.mode, t, 0.4);
    if (realtime && typeof window !== 'undefined') {
      this.timer = window.setInterval(() => this.tick(), 40);
    }
  }

  stop() {
    if (!this.running || !this.ctx) return;
    this.running = false;
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    const t = this.ctx.currentTime;
    if (this.droneGain) this.droneGain.gain.setTargetAtTime(0, t, 0.3);
    for (const g of this.layerGain.values()) g.gain.setTargetAtTime(0, t, 0.25);
    const old = this.drone;
    this.drone = [];
    for (const o of old) {
      try { o.stop(t + 2); } catch { /* already stopped */ }
    }
  }

  setMode(mode: ScoreMode, at?: number) {
    if (mode === this.mode && at === undefined) return;
    this.mode = mode;
    if (!this.ctx || !this.running) return;
    this.applyMode(mode, at ?? this.ctx.currentTime, 1.2);
  }

  setMuted(m: boolean) {
    this.muted = m;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.05);
  }

  setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master && this.ctx && !this.muted) this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.05);
  }

  /** Short musical cue on top of whatever is playing */
  sting(kind: 'victory' | 'defeat', at?: number) {
    const ctx = this.ctx;
    if (!ctx || !this.bus) return;
    const t = at ?? ctx.currentTime + 0.03;
    if (kind === 'victory') {
      [62, 66, 69, 74].forEach((m, i) => this.brass(this.bus!, t + i * 0.11, [m, m + 7], 0.32, i === 3 ? 0.9 : 0.22));
      for (let i = 0; i < 6; i++) this.dagga(this.bus, t + i * 0.055, 0.5 + i * 0.08);
      this.bigDrum(this.bus, t + 0.33, 1);
    } else {
      [69, 68, 66, 62].forEach((m, i) => this.brass(this.bus!, t + i * 0.2, [m - 12, m - 5], 0.22, i === 3 ? 1.1 : 0.3));
      this.bigDrum(this.bus, t + 0.6, 0.9);
    }
  }

  /** Schedule notes up to absolute context time `until` (offline rendering / timer) */
  pump(until: number) {
    const ctx = this.ctx;
    if (!ctx || !this.running) return;
    while (this.nextTime < until) {
      this.playStep(this.step, this.nextTime);
      const dur = 60 / this.bpm / 4;
      this.bpm += (this.targetBpm - this.bpm) * Math.min(1, dur / 1.8);
      this.nextTime += dur;
      this.step = (this.step + 1) % 128;
    }
  }

  private tick() {
    const ctx = this.ctx;
    if (!ctx) return;
    // after a stall (tab hidden, phone locked) jump ahead instead of firing a burst of notes
    if (this.nextTime < ctx.currentTime - 0.25) this.nextTime = ctx.currentTime + 0.05;
    this.pump(ctx.currentTime + 0.2);
  }

  private applyMode(mode: ScoreMode, t: number, fade: number) {
    const plan = MODES[mode];
    this.targetBpm = plan.bpm;
    for (const l of LAYERS) {
      const lv = plan.layers[l] ?? 0;
      this.layerLevel.set(l, lv);
      const g = this.layerGain.get(l)!.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(lv, t, fade / 3);
    }
    if (this.tone) {
      this.tone.frequency.cancelScheduledValues(t);
      this.tone.frequency.setTargetAtTime(plan.tone, t, fade / 3);
    }
  }

  // ---------------------------------------------------------------- arrangement

  private playStep(step: number, t: number) {
    const bar = Math.floor(step / 16);
    const s = step % 16;
    const root = ROOTS[bar];
    const sd = 60 / this.bpm / 4;
    const on = (l: Layer) => (this.layerLevel.get(l) ?? 0) > 0.01;
    const bus = this.bus!;

    // BASE: sub bass and shaker (always)
    if (s === 0 || s === 6 || s === 10 || (s === 14 && bar % 2 === 1)) this.bass(bus, t, root, s === 0 ? sd * 5 : sd * 3, s === 0 ? 1 : 0.75);
    if (s % 2 === 0) this.shaker(bus, t, s % 4 === 2 ? 0.55 : 0.3);
    if (s === 0 && bar % 4 === 0) this.bell(bus, t, 86);

    const G = (l: Layer) => this.layerGain.get(l)!;

    if (on('groove')) {
      const c = DHOL[s];
      if (c === 'd') this.dagga(G('groove'), t, s === 0 ? 1 : 0.75);
      if (c === 't') this.tilli(G('groove'), t, s % 4 === 2 ? 0.8 : 0.55);
      if (s === 4 || s === 12) this.clap(G('groove'), t, 0.35);
    }

    if (on('melody')) {
      for (const [st, m, len] of HOOK) {
        if (st === step) this.flute(G('melody'), t, m, len * sd);
      }
    }

    if (on('fight')) {
      const c = TABLA[s];
      if (c === 'n') this.tablaNa(G('fight'), t, 0.6);
      if (c === 'k') this.tablaKe(G('fight'), t, 0.5);
      if (c === 'g') this.tablaGe(G('fight'), t, 0.8);
      const o = SITAR[s];
      if (o >= 0) this.sitar(G('fight'), t, root + 12 + o, s % 4 === 0 ? 0.55 : 0.38);
    }

    if (on('hype')) {
      const hit = bar % 2 === 0 ? s === 0 || s === 3 || s === 6 : s === 0 || s === 10 || s === 12;
      if (hit) this.brass(G('hype'), t, [root + 24, root + 28, root + 31], sd * 1.4, 0.5);
      if (s === 4 || s === 12) this.clap(G('hype'), t, 0.7);
      if (s % 2 === 1 && bar % 2 === 1) this.tilli(G('hype'), t, 0.3);
    }

    if (on('boss')) {
      if (s === 0 || s === 8 || s === 11 || (s === 14 && bar % 2 === 1)) this.bigDrum(G('boss'), t, s === 0 ? 1 : 0.7);
      if (s % 2 === 0) this.brass(G('boss'), t, [root + 12, root + 19], sd * 1.6, s % 8 === 0 ? 0.45 : 0.25, 900);
      if (s === 4 || s === 12) this.clap(G('boss'), t, 0.8);
    }

    if (on('tension')) {
      this.tremolo(G('tension'), t, [root + 24, root + 25, root + 31], sd * 0.9, s % 4 === 0 ? 0.32 : 0.2);
      if (s === 0 && bar % 2 === 0) this.bell(G('tension'), t, root + 49);
    }
  }

  // ---------------------------------------------------------------- instruments

  private env(g: GainNode, t: number, peak: number, attack: number, decay: number) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  private osc(type: OscillatorType, f: number, t: number, dur: number, out: AudioNode): OscillatorNode {
    const o = this.ctx!.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
    return o;
  }

  private noiseSrc(t: number, dur: number, out: AudioNode) {
    const s = this.ctx!.createBufferSource();
    s.buffer = this.noise;
    s.connect(out);
    s.start(t, Math.random() * 0.5);
    s.stop(t + dur + 0.02);
  }

  private startDrone(t: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.13, t + 2);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    lp.Q.value = 2;
    // the tanpura shimmer: filter sweeps slowly
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.18;
    const lfoAmt = ctx.createGain();
    lfoAmt.gain.value = 500;
    lfo.connect(lfoAmt);
    lfoAmt.connect(lp.frequency);
    lfo.start(t);
    lp.connect(g);
    g.connect(this.bus!);
    g.connect(this.verb!);
    const notes: [number, number][] = [[50, 0.5], [57, 0.35], [62, 0.32], [62.07, 0.25], [45, 0.4]];
    this.drone = [lfo];
    for (const [m, lv] of notes) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.value = mtof(m);
      const og = ctx.createGain();
      og.gain.value = lv;
      o.connect(og);
      og.connect(lp);
      o.start(t);
      this.drone.push(o);
    }
    this.droneGain = g;
  }

  private bass(out: AudioNode, t: number, m: number, dur: number, v: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(700, t);
    lp.frequency.exponentialRampToValueAtTime(160, t + dur);
    lp.connect(g);
    g.connect(out);
    this.env(g, t, 0.42 * v, 0.008, dur);
    this.osc('sine', mtof(m), t, dur, lp);
    this.osc('triangle', mtof(m + 12), t, dur, lp).detune.value = 4;
  }

  private shaker(out: AudioNode, t: number, v: number) {
    const ctx = this.ctx!;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6500;
    const g = ctx.createGain();
    hp.connect(g);
    g.connect(out);
    this.env(g, t, 0.09 * v, 0.004, 0.05);
    this.noiseSrc(t, 0.07, hp);
  }

  private bell(out: AudioNode, t: number, m: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.connect(out);
    g.connect(this.verb!);
    this.env(g, t, 0.06, 0.003, 1.8);
    this.osc('sine', mtof(m), t, 1.9, g);
    this.osc('sine', mtof(m) * 2.76, t, 1.0, g);
  }

  private dagga(out: AudioNode, t: number, v: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.connect(out);
    this.env(g, t, 0.75 * v, 0.003, 0.32);
    const o = this.osc('sine', 120, t, 0.36, g);
    o.frequency.exponentialRampToValueAtTime(52, t + 0.18);
    // skin slap
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900;
    const ng = ctx.createGain();
    bp.connect(ng);
    ng.connect(out);
    this.env(ng, t, 0.25 * v, 0.002, 0.04);
    this.noiseSrc(t, 0.05, bp);
  }

  private tilli(out: AudioNode, t: number, v: number) {
    const ctx = this.ctx!;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 2600;
    bp.Q.value = 3;
    const g = ctx.createGain();
    bp.connect(g);
    g.connect(out);
    this.env(g, t, 0.38 * v, 0.002, 0.06);
    this.noiseSrc(t, 0.08, bp);
    const tg = ctx.createGain();
    tg.connect(out);
    this.env(tg, t, 0.16 * v, 0.002, 0.07);
    this.osc('triangle', 420, t, 0.08, tg);
  }

  private clap(out: AudioNode, t: number, v: number) {
    const ctx = this.ctx!;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1300;
    bp.Q.value = 1.2;
    const g = ctx.createGain();
    bp.connect(g);
    g.connect(out);
    g.connect(this.verb!);
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 3; i++) {
      g.gain.setValueAtTime(0.3 * v, t + i * 0.011);
      g.gain.exponentialRampToValueAtTime(0.02, t + i * 0.011 + 0.01);
    }
    g.gain.setValueAtTime(0.26 * v, t + 0.034);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
    this.noiseSrc(t, 0.18, bp);
  }

  private tablaNa(out: AudioNode, t: number, v: number) {
    const g = this.ctx!.createGain();
    g.connect(out);
    this.env(g, t, 0.22 * v, 0.002, 0.16);
    this.osc('sine', 760, t, 0.18, g);
    this.osc('sine', 1530, t, 0.08, g);
  }

  private tablaKe(out: AudioNode, t: number, v: number) {
    const ctx = this.ctx!;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1800;
    const g = ctx.createGain();
    bp.connect(g);
    g.connect(out);
    this.env(g, t, 0.2 * v, 0.001, 0.03);
    this.noiseSrc(t, 0.04, bp);
  }

  private tablaGe(out: AudioNode, t: number, v: number) {
    const g = this.ctx!.createGain();
    g.connect(out);
    this.env(g, t, 0.5 * v, 0.003, 0.3);
    const o = this.osc('sine', 92, t, 0.32, g);
    o.frequency.linearRampToValueAtTime(128, t + 0.12); // the bayan "gomak" bend
  }

  private bigDrum(out: AudioNode, t: number, v: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.connect(out);
    g.connect(this.verb!);
    this.env(g, t, 0.6 * v, 0.004, 0.65);
    const o = this.osc('sine', 78, t, 0.7, g);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.4);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 500;
    const ng = ctx.createGain();
    lp.connect(ng);
    ng.connect(out);
    this.env(ng, t, 0.3 * v, 0.002, 0.2);
    this.noiseSrc(t, 0.22, lp);
  }

  /** bansuri: sine + soft triangle, scoop up into the note, delayed vibrato, breath */
  private flute(out: AudioNode, t: number, m: number, dur: number) {
    const ctx = this.ctx!;
    const f = mtof(m);
    const g = ctx.createGain();
    g.connect(out);
    g.connect(this.verb!);
    const d = Math.max(0.12, dur * 0.95);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16, t + 0.05);
    g.gain.setValueAtTime(0.14, t + Math.max(0.06, d - 0.08));
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.12);
    const vib = ctx.createOscillator();
    vib.frequency.value = 5.4;
    const vAmt = ctx.createGain();
    vAmt.gain.setValueAtTime(0, t);
    vAmt.gain.linearRampToValueAtTime(f * 0.012, t + Math.min(0.5, d));
    vib.connect(vAmt);
    vib.start(t);
    vib.stop(t + d + 0.2);
    const from = Math.abs(m - this.lastNote) <= 4 ? mtof(this.lastNote) : f * 0.97;
    this.lastNote = m;
    for (const [type, lv] of [['sine', 1], ['triangle', 0.25]] as [OscillatorType, number][]) {
      const og = ctx.createGain();
      og.gain.value = lv;
      og.connect(g);
      const o = this.osc(type, from, t, d + 0.15, og);
      o.frequency.exponentialRampToValueAtTime(f, t + 0.06);
      vAmt.connect(o.frequency);
    }
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = f * 2;
    bp.Q.value = 2;
    const ng = ctx.createGain();
    bp.connect(ng);
    ng.connect(g);
    this.env(ng, t, 0.25, 0.02, 0.12);
    this.noiseSrc(t, 0.16, bp);
  }

  /** Karplus-Strong pluck with a buzzy bridge, cached per note */
  private pluck(m: number): AudioBuffer {
    const hit = this.plucks.get(m);
    if (hit) return hit;
    const ctx = this.ctx!;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * 1.1);
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);
    const period = Math.max(2, Math.round(sr / mtof(m)));
    const ring = new Float32Array(period);
    for (let i = 0; i < period; i++) ring[i] = Math.random() * 2 - 1;
    let idx = 0;
    for (let i = 0; i < len; i++) {
      const a = ring[idx];
      const b = ring[(idx + 1) % period];
      const nv = (a + b) * 0.4985;
      ring[idx] = nv;
      // jawari buzz: soft clip adds the sitar's bright rattle
      d[i] = Math.tanh(a * 2.2) * 0.5;
      idx = (idx + 1) % period;
    }
    this.plucks.set(m, buf);
    return buf;
  }

  private sitar(out: AudioNode, t: number, m: number, v: number) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.pluck(m);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 180;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.5 * v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.9);
    s.connect(hp);
    hp.connect(g);
    g.connect(out);
    g.connect(this.verb!);
    s.start(t);
    s.stop(t + 1);
  }

  private brass(out: AudioNode, t: number, notes: number[], dur: number, v: number, cutoff = 3200) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 3;
    lp.frequency.setValueAtTime(cutoff * 0.25, t);
    lp.frequency.exponentialRampToValueAtTime(cutoff, t + 0.03);
    lp.frequency.exponentialRampToValueAtTime(cutoff * 0.2, t + dur + 0.1);
    const g = ctx.createGain();
    lp.connect(g);
    g.connect(out);
    g.connect(this.verb!);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.16 * v, t + 0.02);
    g.gain.setValueAtTime(0.12 * v, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.14);
    for (const m of notes) {
      for (const det of [-9, 9]) this.osc('sawtooth', mtof(m), t, dur + 0.16, lp).detune.value = det;
    }
  }

  private tremolo(out: AudioNode, t: number, notes: number[], dur: number, v: number) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500;
    const g = ctx.createGain();
    lp.connect(g);
    g.connect(out);
    g.connect(this.verb!);
    this.env(g, t, 0.07 * v, 0.01, dur);
    for (const m of notes) this.osc('sawtooth', mtof(m), t, dur, lp);
  }
}

export const adaptiveScore = new AdaptiveScore();
