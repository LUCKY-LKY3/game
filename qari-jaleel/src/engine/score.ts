/**
 * "Mohalla Theme": the game's own adaptive score, synthesised live with Web Audio.
 * Modern French electro / nu-disco action music (user's brief, a GTA style "wanted level" score):
 *  - title / area clear: cool electro-funk groove, warm analog chords, 120 BPM
 *  - street brawl: gritty nu-disco funk, distorted slap bass, sidechain pump, four-on-the-floor, synth stabs, 128
 *  - hype / danger (ambush): dark electro-house, distorted reese bass, breakbeat, gritty lead, siren risers, 136
 *  - boss: French electro + rock, distorted bass guitar, hybrid drums, synth brass, 145+
 *
 * One constant base bed (kick + slap bass, pumped by the sidechain) always plays. Layers fade in on
 * top per mode and the tempo glides. Key: D minor. Nothing very high-pitched (user dislikes it).
 *
 * Everything is scheduled on a 16th-note grid with a lookahead timer, so the same code can also
 * render offline (`pump(until)`) for demos.
 */
import type { MusicMode } from './music';

export type ScoreMode = MusicMode | 'title';
type Layer = 'groove' | 'stabs' | 'dark' | 'lead' | 'boss' | 'siren';
const LAYERS: Layer[] = ['groove', 'stabs', 'dark', 'lead', 'boss', 'siren'];

interface ModePlan {
  bpm: number;
  layers: Partial<Record<Layer, number>>;
  /** brightness of the whole mix (lowpass cutoff, Hz) */
  tone: number;
}

/** Tune each scene here: tempo, which layers play and how loud. */
const MODES: Record<ScoreMode, ModePlan> = {
  title: { bpm: 120, layers: { groove: 0.6, stabs: 0.9 }, tone: 3800 },
  normal: { bpm: 128, layers: { groove: 1, stabs: 1 }, tone: 9000 },
  hype: { bpm: 136, layers: { groove: 1, stabs: 0.5, dark: 1, lead: 0.9 }, tone: 10000 },
  danger: { bpm: 136, layers: { groove: 1, dark: 1, siren: 1 }, tone: 6000 },
  boss: { bpm: 145, layers: { groove: 1, boss: 1, lead: 0.5 }, tone: 10000 },
  rage: { bpm: 150, layers: { groove: 1, boss: 1, dark: 0.7, lead: 0.8, siren: 0.7 }, tone: 11000 },
  duel: { bpm: 130, layers: { groove: 1, stabs: 0.9, dark: 0.5 }, tone: 9000 },
};

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** 8-bar loop: Dm Dm Bb C | Dm Dm Gm A. Bass roots (MIDI) */
const ROOTS = [38, 38, 34, 36, 38, 38, 43, 45];
/** mid-register chord voicings per bar for the stabs */
const CHORDS = [
  [57, 62, 65, 69], [57, 62, 65, 69], [58, 62, 65, 70], [55, 60, 64, 67],
  [57, 62, 65, 69], [57, 62, 65, 69], [55, 58, 62, 67], [57, 61, 64, 69],
];
/** funky slap bass: offsets from the root per 16th (-1 = rest) */
const SLAP = [0, -1, 12, 0, -1, 0, 12, -1, 0, -1, 10, 12, -1, 7, 0, -1];
/** French-house off-beat stab rhythm */
const STABS = '..x..x..x.x..x..';
/** breakbeat snares on top of the four-on-the-floor (s = snare, g = ghost) */
const BREAK = '....s..g..g.s.g.';
/** gritty lead riff over 2 bars, offsets from D4 (62), -1 = rest */
const LEAD = [0, -1, 3, 0, -1, 5, -1, 3, 7, -1, 5, 3, -1, 0, -1, -1, 0, -1, 3, 0, -1, 5, -1, 7, 8, -1, 7, 5, 3, -1, 0, -1];

export class AdaptiveScore {
  private ctx: BaseAudioContext | null = null;
  private master: GainNode | null = null;
  private tone: BiquadFilterNode | null = null;
  private bus: GainNode | null = null;
  private verb: GainNode | null = null;
  /** sidechain: everything melodic goes through this and dips on every kick */
  private side: GainNode | null = null;
  private dist: WaveShaperNode | null = null;
  private layerDry = new Map<Layer, GainNode>();
  private layerWet = new Map<Layer, GainNode>();
  private layerLevel = new Map<Layer, number>();
  private noise: AudioBuffer | null = null;
  private timer: number | null = null;
  private running = false;
  private mode: ScoreMode = 'normal';
  private bpm = MODES.normal.bpm;
  private targetBpm = MODES.normal.bpm;
  private step = 0;
  private nextTime = 0;
  private muted = false;
  private volume = 0.55;

  private build(ctx: BaseAudioContext) {
    if (this.ctx === ctx && this.master) return;
    this.ctx = ctx;
    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 8;
    comp.attack.value = 0.004;
    comp.release.value = 0.15;
    master.connect(comp);
    comp.connect(ctx.destination);
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = MODES.normal.tone;
    tone.Q.value = 0.5;
    tone.connect(master);
    const bus = ctx.createGain();
    bus.gain.value = 0.75;
    bus.connect(tone);
    const side = ctx.createGain();
    side.connect(bus);
    // small room
    const ir = ctx.createBuffer(2, Math.floor(ctx.sampleRate * 1.2), ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = ir.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3.5);
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    const verb = ctx.createGain();
    verb.gain.value = 0.18;
    verb.connect(conv);
    conv.connect(side);
    const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = nb.getChannelData(0);
    for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noise = nb;
    // shared distortion for the slap bass and boss guitar
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / 1023) * 2 - 1) * 4) * 0.8;
    const dist = ctx.createWaveShaper();
    dist.curve = curve;
    const distOut = ctx.createGain();
    distOut.gain.value = 0.4;
    dist.connect(distOut);
    distOut.connect(side);
    this.layerDry.clear();
    this.layerWet.clear();
    for (const l of LAYERS) {
      const dry = ctx.createGain();
      dry.gain.value = 0;
      dry.connect(bus);
      const wet = ctx.createGain();
      wet.gain.value = 0;
      wet.connect(side);
      this.layerDry.set(l, dry);
      this.layerWet.set(l, wet);
      this.layerLevel.set(l, 0);
    }
    this.master = master;
    this.tone = tone;
    this.bus = bus;
    this.verb = verb;
    this.side = side;
    this.dist = dist;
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
    this.side!.gain.cancelScheduledValues(t);
    this.side!.gain.setValueAtTime(1, t);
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
    for (const l of LAYERS) {
      this.layerDry.get(l)!.gain.setTargetAtTime(0, t, 0.25);
      this.layerWet.get(l)!.gain.setTargetAtTime(0, t, 0.25);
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

  /** Dip the whole score for a moment (power move intros) */
  duck(seconds: number) {
    if (!this.ctx || !this.master || this.muted || !this.running) return;
    const t = this.ctx.currentTime;
    this.master.gain.cancelScheduledValues(t);
    this.master.gain.setTargetAtTime(this.volume * 0.35, t, 0.04);
    this.master.gain.setTargetAtTime(this.volume, t + seconds, 0.25);
  }

  /** Short musical cue on top of whatever is playing */
  sting(kind: 'victory' | 'defeat', at?: number) {
    const ctx = this.ctx;
    if (!ctx || !this.bus) return;
    const t = at ?? ctx.currentTime + 0.03;
    const out = this.bus;
    if (kind === 'victory') {
      [[50, 53, 57], [53, 57, 60], [50, 54, 57, 62]].forEach((ch, i) => this.brass(out, t + i * 0.16, ch, i === 2 ? 0.9 : 0.12, 0.8, 2400));
      this.kick(out, t, 1);
      this.kick(out, t + 0.32, 1);
      this.clap(out, t + 0.32, 1);
    } else {
      [[50, 53, 57], [49, 52, 55], [46, 50, 53], [45, 49, 52]].forEach((ch, i) => this.brass(out, t + i * 0.22, ch, i === 3 ? 1.2 : 0.18, 0.7, 1400));
      this.kick(out, t + 0.66, 1);
    }
  }

  /** Schedule notes up to absolute context time `until` (offline rendering / timer) */
  pump(until: number) {
    if (!this.ctx || !this.running) return;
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
      for (const g of [this.layerDry.get(l)!.gain, this.layerWet.get(l)!.gain]) {
        g.cancelScheduledValues(t);
        g.setTargetAtTime(lv, t, fade / 3);
      }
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
    const beat = sd * 4;
    const on = (l: Layer) => (this.layerLevel.get(l) ?? 0) > 0.01;
    const bus = this.bus!;
    const D = (l: Layer) => this.layerDry.get(l)!; // drums: not pumped
    const W = (l: Layer) => this.layerWet.get(l)!; // melodic: pumped by the kick

    // BASE (always): four-on-the-floor kick with sidechain pump, slap bass
    if (s % 4 === 0) {
      this.kick(bus, t, s === 0 ? 1 : 0.9);
      const p = this.side!.gain;
      p.setValueAtTime(0.22, t);
      p.linearRampToValueAtTime(0.75, t + beat * 0.35);
      p.linearRampToValueAtTime(1, t + beat * 0.8);
    }
    const o = SLAP[s];
    if (o >= 0) this.slapBass(t, root + o, sd * (o === 0 ? 1.6 : 0.9), s % 4 === 0 ? 1 : 0.8);

    if (on('groove')) {
      if (s === 4 || s === 12) this.clap(D('groove'), t, 1);
      if (s % 4 === 2) this.hat(D('groove'), t, 0.8, true);
      else if (s % 2 === 1) this.hat(D('groove'), t, 0.35, false);
      if (bar % 4 === 3 && s >= 12) this.clap(D('groove'), t + sd / 2, 0.45);
    }

    if (on('stabs')) {
      if (STABS[s] === 'x') this.stab(W('stabs'), t, CHORDS[bar], sd * 1.3, 1);
      if (s === 0 && bar % 2 === 0) this.pad(W('stabs'), t, CHORDS[bar], beat * 7.5);
    }

    if (on('dark')) {
      const c = BREAK[s];
      if (c === 's') this.snare(D('dark'), t, 1);
      if (c === 'g') this.snare(D('dark'), t, 0.35);
      if (s % 2 === 0) this.reese(W('dark'), t, root - 12 + (s === 14 ? 12 : 0), sd * 1.8, s % 4 === 0 ? 1 : 0.7);
      if (s % 2 === 1) this.metal(D('dark'), t, 0.4);
    }

    if (on('lead')) {
      const n = LEAD[step % 32];
      if (n >= 0) this.lead(W('lead'), t, 62 + n + (bar >= 6 ? -2 : 0), sd * 1.7);
    }

    if (on('boss')) {
      // distorted bass guitar power chords, chugging 8ths
      if (s % 2 === 0) this.guitar(W('boss'), t, root, sd * (s % 8 === 6 ? 2 : 1.4), s % 4 === 0 ? 1 : 0.75);
      if (s === 0 || s === 6 || s === 10) this.tom(D('boss'), t, 0.9);
      if (s === 0 && bar % 2 === 0) this.brass(W('boss'), t, [root + 12, root + 19, root + 24], beat * 1.5, 0.9, 2200);
      if (s === 10 && bar % 2 === 1) this.brass(W('boss'), t, [root + 14, root + 21, root + 26], beat * 0.8, 0.8, 2200);
    }

    if (on('siren')) {
      if (s === 0 && bar % 2 === 0) this.siren(W('siren'), t, beat * 8);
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

  private filt(type: BiquadFilterType, f: number, q = 1): BiquadFilterNode {
    const b = this.ctx!.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    return b;
  }

  private kick(out: AudioNode, t: number, v: number) {
    const g = this.ctx!.createGain();
    g.connect(out);
    this.env(g, t, 1.0 * v, 0.002, 0.26);
    const o = this.osc('sine', 170, t, 0.3, g);
    o.frequency.exponentialRampToValueAtTime(50, t + 0.07);
    const lp = this.filt('lowpass', 3000);
    const ng = this.ctx!.createGain();
    lp.connect(ng);
    ng.connect(out);
    this.env(ng, t, 0.25 * v, 0.001, 0.01);
    this.noiseSrc(t, 0.02, lp);
  }

  /** distorted slap bass: a snappy pluck into the shared saturator */
  private slapBass(t: number, m: number, dur: number, v: number) {
    const lp = this.filt('lowpass', 2200, 5);
    lp.frequency.setValueAtTime(2400, t);
    lp.frequency.exponentialRampToValueAtTime(260, t + Math.min(0.2, dur));
    const g = this.ctx!.createGain();
    lp.connect(g);
    g.connect(this.dist!);
    this.env(g, t, 0.9 * v, 0.003, Math.max(0.08, dur));
    this.osc('sawtooth', mtof(m), t, dur + 0.05, lp);
    this.osc('square', mtof(m - 12), t, dur + 0.05, lp);
  }

  private clap(out: AudioNode, t: number, v: number) {
    const bp = this.filt('bandpass', 1400, 0.9);
    const g = this.ctx!.createGain();
    bp.connect(g);
    g.connect(out);
    g.connect(this.verb!);
    g.gain.setValueAtTime(0.0001, t);
    for (let i = 0; i < 3; i++) {
      g.gain.setValueAtTime(0.4 * v, t + i * 0.01);
      g.gain.exponentialRampToValueAtTime(0.03, t + i * 0.01 + 0.009);
    }
    g.gain.setValueAtTime(0.36 * v, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    this.noiseSrc(t, 0.2, bp);
  }

  private snare(out: AudioNode, t: number, v: number) {
    const bp = this.filt('bandpass', 1800, 0.7);
    const g = this.ctx!.createGain();
    bp.connect(g);
    g.connect(out);
    g.connect(this.verb!);
    this.env(g, t, 0.45 * v, 0.002, 0.15);
    this.noiseSrc(t, 0.18, bp);
    const bg = this.ctx!.createGain();
    bg.connect(out);
    this.env(bg, t, 0.35 * v, 0.002, 0.07);
    const o = this.osc('triangle', 220, t, 0.1, bg);
    o.frequency.exponentialRampToValueAtTime(160, t + 0.05);
  }

  /** hats kept soft (bandpassed, not fizzy) */
  private hat(out: AudioNode, t: number, v: number, open: boolean) {
    const bp = this.filt('bandpass', 7000, 0.9);
    const g = this.ctx!.createGain();
    bp.connect(g);
    g.connect(out);
    this.env(g, t, 0.08 * v, 0.001, open ? 0.12 : 0.025);
    this.noiseSrc(t, open ? 0.15 : 0.04, bp);
  }

  /** industrial metallic tick for the dark breakbeat */
  private metal(out: AudioNode, t: number, v: number) {
    const bp = this.filt('bandpass', 2600, 8);
    const g = this.ctx!.createGain();
    bp.connect(g);
    g.connect(out);
    this.env(g, t, 0.25 * v, 0.001, 0.05);
    this.noiseSrc(t, 0.07, bp);
  }

  private tom(out: AudioNode, t: number, v: number) {
    const g = this.ctx!.createGain();
    g.connect(out);
    g.connect(this.verb!);
    this.env(g, t, 0.7 * v, 0.003, 0.4);
    const o = this.osc('sine', 120, t, 0.45, g);
    o.frequency.exponentialRampToValueAtTime(55, t + 0.2);
    const lp = this.filt('lowpass', 900);
    const ng = this.ctx!.createGain();
    lp.connect(ng);
    ng.connect(out);
    this.env(ng, t, 0.3 * v, 0.002, 0.12);
    this.noiseSrc(t, 0.15, lp);
  }

  /** French-house chord stab: detuned saws with a snappy filter */
  private stab(out: AudioNode, t: number, notes: number[], dur: number, v: number) {
    const lp = this.filt('lowpass', 3000, 6);
    lp.frequency.setValueAtTime(3200, t);
    lp.frequency.exponentialRampToValueAtTime(400, t + dur);
    const g = this.ctx!.createGain();
    lp.connect(g);
    g.connect(out);
    g.connect(this.verb!);
    this.env(g, t, 0.11 * v, 0.003, dur);
    for (const m of notes) for (const det of [-10, 10]) this.osc('sawtooth', mtof(m), t, dur, lp).detune.value = det;
  }

  /** warm analog pad under the stabs */
  private pad(out: AudioNode, t: number, notes: number[], dur: number) {
    const lp = this.filt('lowpass', 900, 1);
    const g = this.ctx!.createGain();
    lp.connect(g);
    g.connect(out);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.4);
    g.gain.setValueAtTime(0.05, t + dur - 0.4);
    g.gain.linearRampToValueAtTime(0.0001, t + dur);
    for (const m of notes) this.osc('sawtooth', mtof(m - 12), t, dur, lp).detune.value = (m % 3) * 5 - 5;
  }

  /** distorted reese bass: two detuned saws, filtered */
  private reese(out: AudioNode, t: number, m: number, dur: number, v: number) {
    const lp = this.filt('lowpass', 700, 3);
    lp.frequency.setValueAtTime(1100 * v, t);
    lp.frequency.exponentialRampToValueAtTime(250, t + dur);
    const g = this.ctx!.createGain();
    lp.connect(g);
    g.connect(out);
    this.env(g, t, 0.22 * v, 0.005, dur);
    for (const det of [-18, 18]) this.osc('sawtooth', mtof(m + 12), t, dur, lp).detune.value = det;
  }

  /** gritty mid-register square lead (kept below ~A4) */
  private lead(out: AudioNode, t: number, m: number, dur: number) {
    const ctx = this.ctx!;
    const lp = this.filt('lowpass', 2000, 4);
    lp.frequency.setValueAtTime(2600, t);
    lp.frequency.exponentialRampToValueAtTime(900, t + dur);
    const g = ctx.createGain();
    lp.connect(g);
    g.connect(out);
    g.connect(this.verb!);
    this.env(g, t, 0.09, 0.005, dur);
    const vib = ctx.createOscillator();
    vib.frequency.value = 6;
    const va = ctx.createGain();
    va.gain.value = mtof(m) * 0.006;
    vib.connect(va);
    vib.start(t);
    vib.stop(t + dur + 0.05);
    for (const [type, det] of [['square', -6], ['sawtooth', 6]] as [OscillatorType, number][]) {
      const o = this.osc(type, mtof(m), t, dur, lp);
      o.detune.value = det;
      va.connect(o.frequency);
    }
  }

  /** distorted bass guitar power chord (root + fifth + octave), its own hard clip */
  private guitar(out: AudioNode, t: number, m: number, dur: number, v: number) {
    const ctx = this.ctx!;
    const lp = this.filt('lowpass', 1800, 1.5);
    const g = ctx.createGain();
    const shaper = ctx.createWaveShaper();
    shaper.curve = this.dist!.curve;
    const post = ctx.createGain();
    post.gain.value = 0.16;
    lp.connect(g);
    g.connect(shaper);
    shaper.connect(post);
    post.connect(out);
    this.env(g, t, 1.2 * v, 0.004, dur);
    for (const n of [m, m + 7, m + 12]) this.osc('sawtooth', mtof(n), t, dur, lp);
  }

  /** siren riser: a slow upward sweep with wobble, mid register */
  private siren(out: AudioNode, t: number, dur: number) {
    const ctx = this.ctx!;
    const lp = this.filt('lowpass', 1600, 2);
    const g = ctx.createGain();
    lp.connect(g);
    g.connect(out);
    g.connect(this.verb!);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.06, t + dur * 0.8);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    const o = this.osc('sawtooth', 180, t, dur, lp);
    o.frequency.exponentialRampToValueAtTime(620, t + dur);
    const wob = ctx.createOscillator();
    wob.frequency.value = 3;
    const wa = ctx.createGain();
    wa.gain.value = 25;
    wob.connect(wa);
    wa.connect(o.frequency);
    wob.start(t);
    wob.stop(t + dur);
  }

  private brass(out: AudioNode, t: number, notes: number[], dur: number, v: number, cutoff = 3200) {
    const lp = this.filt('lowpass', cutoff, 3);
    lp.frequency.setValueAtTime(cutoff * 0.25, t);
    lp.frequency.exponentialRampToValueAtTime(cutoff, t + 0.03);
    lp.frequency.exponentialRampToValueAtTime(cutoff * 0.2, t + dur + 0.1);
    const g = this.ctx!.createGain();
    lp.connect(g);
    g.connect(out);
    g.connect(this.verb!);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.14 * v, t + 0.02);
    g.gain.setValueAtTime(0.11 * v, t + dur);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.14);
    for (const m of notes) for (const det of [-9, 9]) this.osc('sawtooth', mtof(m), t, dur + 0.16, lp).detune.value = det;
  }
}

export const adaptiveScore = new AdaptiveScore();
