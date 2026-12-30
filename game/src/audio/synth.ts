import { clamp, rng } from '../core/math';
/* The small kit every sound is built from. A sound is a function of (context, destination, time, params), so the same
   code plays live and renders offline for the tests. */
export interface SoundOpts { vol?: number; pan?: number; r?: () => number; }
export interface Voice { readonly start: number; readonly end: number; stop(at: number, fade?: number): void; }
export type Curve = number | readonly (readonly [number, number])[];           // a value, or [seconds, value] points
export interface FilterSpec { type: BiquadFilterType; f: Curve; q?: number; gain?: number; }
interface Env { at?: number; a?: number; hold?: number; d: number; vol: number; into?: AudioNode; }

/* Sounds computed once per context and kept: noise beds, plucked strings, jingles, the echo of the yard. */
const baked = new WeakMap<BaseAudioContext, Map<string, AudioBuffer>>();
export function bake(ctx: BaseAudioContext, key: string, secs: number, channels: number, fill: (d: Float32Array, sr: number, ch: number) => void): AudioBuffer {
  let m = baked.get(ctx); if (!m) baked.set(ctx, m = new Map());
  let b = m.get(key);
  if (!b) { b = ctx.createBuffer(channels, Math.ceil(secs * ctx.sampleRate), ctx.sampleRate); for (let c = 0; c < channels; c++) fill(b.getChannelData(c), ctx.sampleRate, c); m.set(key, b); }
  return b;
}
export type NoiseKind = 'white' | 'pink' | 'grit';
const NOISE_SECS = 3;
export function noiseBuffer(ctx: BaseAudioContext, kind: NoiseKind): AudioBuffer {
  return bake(ctx, 'noise.' + kind, NOISE_SECS, 1, (d, sr) => {
    const r = rng(kind.length * 7919 + kind.charCodeAt(0));
    if (kind === 'white') { for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1; return; }
    if (kind === 'grit') {                                           // sparse grains: soil, dry stalks, bristles
      let v = 0; for (let i = 0; i < d.length; i++) { if (r() < 900 / sr) v = (r() * 2 - 1) * (r() < .1 ? 1 : .45); d[i] = v * (r() * 2 - 1); v *= 1 - 260 / sr; }
      return;
    }
    let a = 0, b = 0, c = 0;
    const next = () => { const w = r() * 2 - 1; a = .99765 * a + w * .099046; b = .963 * b + w * .2965164; c = .57 * c + w * 1.0526913; return (a + b + c + w * .1848) * .16; };
    for (let i = 0; i < 2000; i++) next();
    for (let i = 0; i < d.length; i++) d[i] = next();
    const x = Math.floor(sr * .05);                                  // blend what would have come next into the start, so it loops without a tick
    for (let i = 0; i < x; i++) d[i] = d[i] * (i / x) + next() * (1 - i / x);
  });
}
const curves = new Map<number, Float32Array<ArrayBuffer>>();
function driveCurve(k: number): Float32Array<ArrayBuffer> {
  let c = curves.get(k);
  if (!c) { c = new Float32Array(2049); for (let i = 0; i < 2049; i++) c[i] = Math.tanh((i / 1024 - 1) * k) / Math.tanh(k); curves.set(k, c); }
  return c;
}
function follow(p: AudioParam, c: Curve, t: number, scale = 1): void {
  if (typeof c === 'number') { p.setValueAtTime(c * scale, t); return; }
  c.forEach(([at, v], i) => { const x = Math.max(v * scale, 1e-4); if (!i) p.setValueAtTime(x, t + at); else p.exponentialRampToValueAtTime(x, t + at); });
}

/** One sounding thing: any number of sources and filters behind one gain. It unplugs itself when the last source ends. */
export class Patch implements Voice {
  readonly bus: GainNode;
  readonly r: () => number;
  end: number;
  private srcs: AudioScheduledSourceNode[] = [];
  private live = 0;
  constructor(readonly ctx: BaseAudioContext, out: AudioNode, readonly start: number, o: SoundOpts = {}) {
    this.r = o.r ?? Math.random; this.end = start;
    this.bus = ctx.createGain(); this.bus.gain.value = o.vol ?? 1;
    if (o.pan) { const p = ctx.createStereoPanner(); p.pan.value = clamp(o.pan, -1, 1); this.bus.connect(p); p.connect(out); } else this.bus.connect(out);
  }
  /** 1 plus or minus up to `by`. */
  vary(by: number): number { return 1 + (this.r() * 2 - 1) * by; }

  source<T extends AudioScheduledSourceNode>(s: T, t0: number, t1: number, offset?: number): T {
    if (s instanceof AudioBufferSourceNode) s.start(t0, offset ?? 0); else s.start(t0);
    s.stop(t1); this.srcs.push(s); this.live++; this.end = Math.max(this.end, t1);
    s.onended = () => { s.disconnect(); if (--this.live <= 0) this.bus.disconnect(); };
    return s;
  }
  /** A gain that rises over a, holds, and falls to a thousandth over d. Starts and ends at true zero, so no clicks. */
  env(e: Env): GainNode {
    const g = this.ctx.createGain(), t = this.start + (e.at ?? 0), a = e.a ?? .0015, v = Math.max(e.vol, 1e-5), h = e.hold ?? 0;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a);
    if (h) g.gain.setValueAtTime(v, t + a + h);
    g.gain.exponentialRampToValueAtTime(v * .001, t + a + h + e.d); g.gain.linearRampToValueAtTime(0, t + a + h + e.d + .004);
    g.connect(e.into ?? this.bus); return g;
  }
  private span(e: Env): [number, number] { const t = this.start + (e.at ?? 0); return [t, t + (e.a ?? .0015) + (e.hold ?? 0) + e.d + .005]; }

  tone(e: Env & { f: Curve; type?: OscillatorType; settle?: { to: number; tau: number }; detune?: number }): OscillatorNode {
    const o = this.ctx.createOscillator(), [t0, t1] = this.span(e);
    o.type = e.type ?? 'sine'; follow(o.frequency, e.f, t0);
    if (e.settle) o.frequency.setTargetAtTime(e.settle.to, t0, e.settle.tau);
    if (e.detune) o.detune.value = e.detune;
    o.connect(this.env(e)); return this.source(o, t0, t1);
  }
  noise(e: Env & { filt?: FilterSpec[]; kind?: NoiseKind; rate?: number }): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource(), [t0, t1] = this.span(e);
    s.buffer = noiseBuffer(this.ctx, e.kind ?? 'white'); s.loop = true; s.playbackRate.value = e.rate ?? 1;
    let n: AudioNode = s; for (const f of e.filt ?? []) n = n.connect(this.filter(f, t0));
    n.connect(this.env(e)); return this.source(s, t0, t1, this.r() * (NOISE_SECS - .5));
  }
  buffer(b: AudioBuffer, o: { at?: number; vol?: number; rate?: number; into?: AudioNode } = {}): AudioBufferSourceNode {
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(), t = this.start + (o.at ?? 0);
    s.buffer = b; s.playbackRate.value = o.rate ?? 1; g.gain.value = o.vol ?? 1; s.connect(g); g.connect(o.into ?? this.bus);
    return this.source(s, t, t + b.duration / (o.rate ?? 1) + .002);
  }
  filter(f: FilterSpec, t = this.start): BiquadFilterNode {
    const b = this.ctx.createBiquadFilter(); b.type = f.type; b.Q.value = f.q ?? .7; if (f.gain) b.gain.value = f.gain;
    follow(b.frequency, f.f, t); return b;
  }
  /** Soft saturation: gives a low drum the harmonics a laptop speaker can play. */
  drive(k: number, into: AudioNode = this.bus): WaveShaperNode { const w = this.ctx.createWaveShaper(); w.curve = driveCurve(k); w.connect(into); return w; }
  /** Struck-object partials: [ratio, level, seconds to fade]. */
  modes(base: number, list: readonly (readonly [number, number, number])[], e: { at?: number; vol: number; a?: number; into?: AudioNode; wobble?: number }): void {
    for (const [k, v, d] of list) this.tone({ at: e.at, a: e.a ?? .0008, d, vol: v * e.vol, into: e.into, f: base * k * this.vary(e.wobble ?? .006) });
  }
  /** A slow random or fast rough modulation of a parameter, made from filtered noise. */
  shake(param: AudioParam, hz: number, depth: number, dur: number, at = 0): void {
    const s = this.ctx.createBufferSource(), l = this.ctx.createBiquadFilter(), g = this.ctx.createGain(), t = this.start + at;
    s.buffer = noiseBuffer(this.ctx, 'white'); s.loop = true; l.type = 'lowpass'; l.frequency.value = hz;
    g.gain.value = depth * Math.sqrt(this.ctx.sampleRate / 2 / hz) * 1.2;      // narrow noise is quiet: bring it back to `depth`
    s.connect(l); l.connect(g); g.connect(param); this.source(s, t, t + dur, this.r() * 2);
  }
  stop(at: number, fade = .02): void {
    if (at >= this.end) return;
    if (at <= this.start) { for (const s of this.srcs) s.stop(at); this.end = at; return; }
    this.bus.gain.setTargetAtTime(0, at, fade / 6); for (const s of this.srcs) s.stop(at + fade); this.end = at + fade;
  }
}

/** A sustained sound whose parameters the engine steers every frame. */
export interface Held { set(level: number, x: number, t: number, tau?: number): void; stop(t: number, fade?: number): void; }
/** Sources that run until told to stop, for the held sounds. */
export class Bed {
  readonly bus: GainNode;
  private srcs: AudioScheduledSourceNode[] = [];
  constructor(readonly ctx: BaseAudioContext, out: AudioNode, readonly t: number) { this.bus = ctx.createGain(); this.bus.gain.value = 0; this.bus.connect(out); }
  run<T extends AudioScheduledSourceNode>(s: T): T { s.start(this.t); this.srcs.push(s); return s; }
  noise(kind: NoiseKind, offset = 0): AudioBufferSourceNode { const s = this.ctx.createBufferSource(); s.buffer = noiseBuffer(this.ctx, kind); s.loop = true; s.start(this.t, offset); this.srcs.push(s); return s; }
  osc(type: OscillatorType, f: number): OscillatorNode { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; return this.run(o); }
  gain(v: number, into: AudioNode | AudioParam): GainNode { const g = this.ctx.createGain(); g.gain.value = v; if (into instanceof AudioNode) g.connect(into); else g.connect(into); return g; }
  filter(type: BiquadFilterType, f: number, q: number, into: AudioNode): BiquadFilterNode { const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(into); return b; }
  stop(t: number, fade = .06): void {
    this.bus.gain.cancelScheduledValues(t); this.bus.gain.setTargetAtTime(0, t, fade / 6);
    this.srcs.forEach((s, i) => { s.stop(t + fade); if (!i) s.onended = () => this.bus.disconnect(); });
  }
}
