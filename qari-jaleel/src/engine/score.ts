/**
 * "Mohalla Theme": the game's own adaptive score, synthesised live with Web Audio.
 * Fast, dark gangster/action trap: half-time kick + distorted 808 bass, snare, hats, a low minor
 * piano riff, driving synth pulses, brass stabs and boss drums. Nothing high-pitched (user asked).
 *
 * One constant base bed (kick, 808, soft hats) always plays. Layers fade in on top per game mode
 * and the tempo glides between modes. Key: D minor (harmonic: C# on the A chord).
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
  title: { bpm: 120, layers: { melody: 0.8 }, tone: 4000 },
  normal: { bpm: 140, layers: { groove: 1, melody: 0.8 }, tone: 7000 },
  hype: { bpm: 150, layers: { groove: 1, melody: 0.6, fight: 0.9, hype: 1 }, tone: 8000 },
  danger: { bpm: 145, layers: { groove: 1, fight: 0.8, tension: 1 }, tone: 3200 },
  boss: { bpm: 155, layers: { groove: 1, fight: 0.7, boss: 1 }, tone: 7500 },
  rage: { bpm: 165, layers: { groove: 1, fight: 1, hype: 0.8, boss: 1, tension: 0.5 }, tone: 8000 },
  duel: { bpm: 145, layers: { groove: 1, melody: 0.7, fight: 0.8 }, tone: 7500 },
};

const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

/** 8-bar loop: Dm Dm Bb Bb Gm Gm A A. 808 roots (MIDI) and the chord third per bar */
const ROOTS = [38, 38, 34, 34, 31, 31, 33, 33];
const THIRD = [3, 3, 4, 4, 3, 3, 4, 4];
/** low piano riff: [16th step in the 8-bar loop, midi, length in 16ths]. Stays below ~A4. */
const HOOK: [number, number, number][] = [
  [0, 62, 2], [3, 62, 1], [4, 65, 2], [6, 62, 2], [8, 69, 3], [11, 68, 1], [12, 65, 2], [14, 62, 2],
  [16, 62, 2], [19, 62, 1], [20, 65, 2], [22, 62, 2], [24, 60, 4], [28, 61, 4],
  [32, 62, 2], [35, 62, 1], [36, 65, 2], [38, 62, 2], [40, 70, 3], [43, 69, 1], [44, 65, 2], [46, 62, 2],
  [48, 65, 4], [52, 64, 2], [54, 62, 2], [56, 60, 4], [60, 58, 4],
  [64, 62, 2], [67, 62, 1], [68, 67, 2], [70, 62, 2], [72, 70, 3], [75, 69, 1], [76, 67, 2], [78, 65, 2],
  [80, 67, 4], [84, 65, 2], [86, 62, 2], [88, 58, 4], [92, 60, 4],
  [96, 61, 2], [99, 61, 1], [100, 64, 2], [102, 61, 2], [104, 69, 3], [107, 67, 1], [108, 64, 2], [110, 61, 2],
  [112, 62, 2], [115, 62, 1], [116, 61, 2], [118, 62, 2], [120, 57, 8],
];
/** half-time trap kick, two variations (x = kick + 808) */
const KICK_A = 'x.........x.....';
const KICK_B = 'x......x..x...x.';
/** driving synth pulse in the fight layer (x = accent, o = ghost) */
const PULSE = 'x.ox.ox.x.ox.oxo';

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
  private drive: WaveShaperNode | null = null;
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
    bus.gain.value = 0.6;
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
    verb.gain.value = 0.22;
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
    // shared 808 saturation (tanh curve) so the bass is audible on phone speakers
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i++) curve[i] = Math.tanh(((i / 1023) * 2 - 1) * 3.2) * 0.85;
    const drive = ctx.createWaveShaper();
    drive.curve = curve;
    const driveOut = ctx.createGain();
    driveOut.gain.value = 0.34;
    drive.connect(driveOut);
    driveOut.connect(bus);
    this.drive = drive;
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
      [[50, 53, 57], [53, 57, 60], [50, 54, 57, 62]].forEach((ch, i) => this.brass(this.bus!, t + i * 0.16, ch, i === 2 ? 0.9 : 0.12, 0.8, 2200));
      this.bigDrum(this.bus, t, 0.9);
      this.bigDrum(this.bus, t + 0.32, 1);
      this.snare(this.bus, t + 0.32, 0.9);
    } else {
      [[50, 53, 57], [49, 52, 55], [46, 50, 53], [45, 49, 52]].forEach((ch, i) => this.brass(this.bus!, t + i * 0.22, ch, i === 3 ? 1.2 : 0.18, 0.7, 1400));
      this.bigDrum(this.bus, t + 0.66, 1);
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
    const third = THIRD[bar];
    const sd = 60 / this.bpm / 4;
    const on = (l: Layer) => (this.layerLevel.get(l) ?? 0) > 0.01;
    const bus = this.bus!;
    const G = (l: Layer) => this.layerGain.get(l)!;

    // BASE (always): kick + 808 and soft 8th hats
    const kick = bar % 2 === 0 ? KICK_A : KICK_B;
    if (kick[s] === 'x') {
      this.kick(bus, t, s === 0 ? 1 : 0.85);
      let n = 1;
      while (s + n < 16 && kick[s + n] !== 'x') n++;
      // last hit of bar 4 / 8 slides up an octave
      this.bass808(t, root, n * sd, s === 0 ? 1 : 0.85, (bar === 3 || bar === 7) && s === 14);
    }
    if (s % 2 === 0) this.hat(bus, t, s % 4 === 0 ? 0.5 : 0.35, false);

    if (on('groove')) {
      if (s === 8) this.snare(G('groove'), t, 1);
      if (s === 15 && bar % 4 === 3) this.snare(G('groove'), t, 0.5);
      if (s % 2 === 1) this.hat(G('groove'), t, 0.3, false);
      if (s === 6 && bar % 2 === 1) this.hat(G('groove'), t, 0.35, true);
      // trap hat roll at the end of every 2nd bar
      if (bar % 2 === 1 && s >= 12) {
        this.hat(G('groove'), t + sd / 2, 0.3, false);
        if (s >= 14) this.hat(G('groove'), t + sd / 4, 0.25, false), this.hat(G('groove'), t + (sd * 3) / 4, 0.25, false);
      }
    }

    if (on('melody')) {
      for (const [st, m, len] of HOOK) if (st === step) this.piano(G('melody'), t, m, len * sd);
    }

    if (on('fight')) {
      const c = PULSE[s];
      if (c !== '.') this.pulse(G('fight'), t, root + 12, sd * 0.8, c === 'x' ? 0.8 : 0.45);
      if (bar === 7 && s >= 8 && s % 2 === 0) this.tom(G('fight'), t, 52 - (s - 8), 0.8);
    }

    if (on('hype')) {
      const hit = bar % 2 === 0 ? s === 0 || s === 3 || s === 6 : s === 0 || s === 10;
      if (hit) this.brass(G('hype'), t, [root + 12, root + 12 + third, root + 19], sd * 1.5, 0.7, 2000);
      if (s === 4 || s === 12) this.snare(G('hype'), t, 0.6);
    }

    if (on('boss')) {
      if (s === 0 || s === 3 || s === 8 || (s === 11 && bar % 2 === 1)) this.bigDrum(G('boss'), t, s === 0 ? 1 : 0.7);
      if (s % 2 === 0) this.brass(G('boss'), t, [root + 12, root + 19], sd * 1.4, s % 8 === 0 ? 0.6 : 0.35, 900);
      if (s === 0 && bar % 4 === 0) this.brass(G('boss'), t, [root + 12, root + 12 + third, root + 19, root + 24], sd * 6, 0.8, 1600);
    }

    if (on('tension')) {
      this.tremolo(G('tension'), t, [root + 24, root + 27, root + 30], sd * 0.9, s % 4 === 0 ? 0.32 : 0.2);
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

  private kick(out: AudioNode, t: number, v: number) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.connect(out);
    this.env(g, t, 0.9 * v, 0.002, 0.28);
    const o = this.osc('sine', 160, t, 0.32, g);
    o.frequency.exponentialRampToValueAtTime(48, t + 0.09);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2500;
    const ng = ctx.createGain();
    lp.connect(ng);
    ng.connect(out);
    this.env(ng, t, 0.22 * v, 0.001, 0.012);
    this.noiseSrc(t, 0.02, lp);
  }

  /** 808: sine with a pitch drop into the note, through the shared saturator */
  private bass808(t: number, m: number, dur: number, v: number, slideUp: boolean) {
    const ctx = this.ctx!;
    const g = ctx.createGain();
    g.connect(this.drive!);
    const d = Math.max(0.15, dur * 0.95);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.55 * v, t + 0.006);
    g.gain.setTargetAtTime(0.3 * v, t + 0.05, 0.25);
    g.gain.setTargetAtTime(0.0001, t + d - 0.03, 0.02);
    const f = mtof(m);
    const o = this.osc('sine', f * 1.5, t, d + 0.1, g);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.04);
    if (slideUp) {
      o.frequency.setValueAtTime(f, t + d * 0.3);
      o.frequency.exponentialRampToValueAtTime(f * 2, t + d * 0.9);
    }
  }

  private snare(out: AudioNode, t: number, v: number) {
    const ctx = this.ctx!;
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 1700;
    bp.Q.value = 0.7;
    const g = ctx.createGain();
    bp.connect(g);
    g.connect(out);
    g.connect(this.verb!);
    this.env(g, t, 0.42 * v, 0.002, 0.17);
    this.noiseSrc(t, 0.2, bp);
    const bg = ctx.createGain();
    bg.connect(out);
    this.env(bg, t, 0.3 * v, 0.002, 0.08);
    const o = this.osc('triangle', 210, t, 0.1, bg);
    o.frequency.exponentialRampToValueAtTime(150, t + 0.06);
  }

  /** hats kept dark and quiet (lowered cutoff) */
  private hat(out: AudioNode, t: number, v: number, open: boolean) {
    const ctx = this.ctx!;
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.value = 6000;
    hp.Q.value = 0.8;
    const g = ctx.createGain();
    hp.connect(g);
    g.connect(out);
    this.env(g, t, 0.07 * v, 0.001, open ? 0.16 : 0.03);
    this.noiseSrc(t, open ? 0.2 : 0.05, hp);
  }

  private tom(out: AudioNode, t: number, m: number, v: number) {
    const g = this.ctx!.createGain();
    g.connect(out);
    g.connect(this.verb!);
    this.env(g, t, 0.45 * v, 0.003, 0.22);
    const o = this.osc('sine', mtof(m) * 1.4, t, 0.25, g);
    o.frequency.exponentialRampToValueAtTime(mtof(m), t + 0.08);
  }

  /** dark piano: sine + octave-below triangle through a closing lowpass */
  private piano(out: AudioNode, t: number, m: number, dur: number) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(2600, t);
    lp.frequency.exponentialRampToValueAtTime(500, t + 0.5);
    const g = ctx.createGain();
    lp.connect(g);
    g.connect(out);
    g.connect(this.verb!);
    const d = Math.min(1.2, Math.max(0.25, dur * 1.4));
    this.env(g, t, 0.24, 0.004, d);
    const f = mtof(m);
    this.osc('triangle', f, t, d, lp);
    this.osc('sine', f / 2, t, d, lp);
    this.osc('sine', f * 2, t, 0.15, lp).detune.value = 6;
  }

  /** staccato low saw pulse (the action "chug") */
  private pulse(out: AudioNode, t: number, m: number, dur: number, v: number) {
    const ctx = this.ctx!;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.Q.value = 4;
    lp.frequency.setValueAtTime(1400 * v + 300, t);
    lp.frequency.exponentialRampToValueAtTime(220, t + dur);
    const g = ctx.createGain();
    lp.connect(g);
    g.connect(out);
    this.env(g, t, 0.2 * v, 0.003, dur);
    for (const det of [-7, 7]) this.osc('sawtooth', mtof(m), t, dur, lp).detune.value = det;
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
    lp.frequency.value = 1000;
    const g = ctx.createGain();
    lp.connect(g);
    g.connect(out);
    g.connect(this.verb!);
    this.env(g, t, 0.08 * v, 0.01, dur);
    for (const m of notes) this.osc('sawtooth', mtof(m), t, dur, lp);
  }
}

export const adaptiveScore = new AdaptiveScore();
