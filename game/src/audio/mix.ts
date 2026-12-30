import { rng } from '../core/math';
import { tuning } from '../core/tuning';
import type { Settings } from '../core/contracts';
import { bake } from './synth';
/* The desk. Groups feed three faders (music, effects, and both through the master), then a limiter, then a soft
   ceiling, so any pile of hits comes out loud but never broken. */
export const LEVELS = tuning('audio.levels', { drum: .62, drone: .12, wind: .42, hits: .95, moves: .55, voices: .62, tells: .6, meters: .4, ui: .6, room: .3, rivalSide: 1, playerTell: .35 });
export const DUCK = tuning('audio.duck', { db: 3, holdMs: 150, attackMs: 4, releaseMs: 45 });
/** The limiter looks this far ahead, so everything leaves it this much late. Fixed by the Web Audio specification. */
export const LIMITER_DELAY = .006;

/* The browser turns a compressor up to make good what it took off. This takes that back, so quiet sounds pass unchanged.
   Measured with the settings below (dev/audio.html, `unity`): change one and measure again. */
const LIMITER_UNITY = 1 / 1.5585;
const HEADROOM = .9;                 // squared with the fader: full volume still leaves the limiter only the big hits

/* A field at the edge of a village: a few hard echoes off mud walls, then not much. */
const yard = (ctx: BaseAudioContext) => bake(ctx, 'yard', .8, 2, (d, sr, ch) => {
  const r = rng(77 + ch); let lp = 0;
  for (let i = 0; i < d.length; i++) { const x = i / sr; lp += ((r() * 2 - 1) - lp) * (.5 - .35 * Math.min(1, x * 2)); d[i] = x < .012 ? 0 : lp * .22 * Math.exp(-x * 9) * Math.min(1, (.8 - x) / .1); }
  for (const [at, v] of [[.023, .5], [.041, -.36], [.067, .3], [.112, .24], [.171, -.14]] as const) { const n = Math.floor((at + ch * .0031) * sr); for (let k = 0; k < 24; k++) d[n + k] += v * (1 - k / 24) * .5; }
});

/** A set of sounds that can be silenced together, echo and all, without touching what is played after. */
export class Group {
  input!: GainNode;
  private gate!: GainNode;
  private dying: { nodes: AudioNode[]; at: number }[] = [];
  private nodes: AudioNode[] = [];
  constructor(private readonly ctx: BaseAudioContext, private readonly out: AudioNode, private readonly wet: number) { this.open(); }
  private open(): void {
    const { ctx } = this; this.input = ctx.createGain(); this.gate = ctx.createGain(); this.input.connect(this.gate); this.gate.connect(this.out);
    this.nodes = [this.input, this.gate];
    if (this.wet > 0) { const c = ctx.createConvolver(), g = ctx.createGain(); c.buffer = yard(ctx); g.gain.value = this.wet * LEVELS.room; this.input.connect(c); c.connect(g); g.connect(this.gate); this.nodes.push(c, g); }
  }
  /** Fade everything now sounding with this time constant (it is 60 dB down after seven of them) and start clean. */
  kill(t: number, tau: number): void {
    this.gate.gain.setTargetAtTime(0, t, tau); this.dying.push({ nodes: this.nodes, at: t + tau * 14 }); this.open();
  }
  sweep(now: number): void { this.dying = this.dying.filter(d => { if (now < d.at) return true; for (const n of d.nodes) n.disconnect(); return false; }); }
}

export class Desk {
  readonly music: GainNode; readonly sfx: GainNode;
  private readonly duckGain: GainNode; private readonly master: GainNode;
  private last = [-1, -1, -1];
  constructor(private readonly ctx: BaseAudioContext, out: AudioNode) {
    const lim = ctx.createDynamicsCompressor(), trim = ctx.createGain(), ceil = ctx.createWaveShaper(), n = 4097, c = new Float32Array(n);
    lim.threshold.value = -8; lim.knee.value = 4; lim.ratio.value = 20; lim.attack.value = .001; lim.release.value = .14;
    for (let i = 0; i < n; i++) { const x = (i / (n - 1) * 2 - 1) * 4, a = Math.abs(x); c[i] = Math.sign(x) * (a < .7 ? a : .7 + .27 * Math.tanh((a - .7) / .27)); }
    ceil.curve = c;
    this.master = ctx.createGain(); this.duckGain = ctx.createGain(); this.music = ctx.createGain(); this.sfx = ctx.createGain();
    this.music.connect(this.duckGain); this.duckGain.connect(this.master); this.sfx.connect(this.master);
    this.master.connect(lim); lim.connect(trim); trim.connect(ceil); ceil.connect(out);
    trim.gain.value = LIMITER_UNITY / 4;                      // the ceiling's curve covers -4 to 4
    for (const g of [this.master, this.music, this.sfx]) g.gain.value = 0;
  }
  /** Faders. Squared, so half way on the slider sounds half as loud. */
  levels(s: Pick<Settings, 'master' | 'music' | 'sfx'>): void {
    const v = [s.master * HEADROOM, s.music, s.sfx], t = this.ctx.currentTime;
    [this.master, this.music, this.sfx].forEach((g, i) => {
      if (v[i] === this.last[i]) return;
      if (this.last[i] < 0) g.gain.value = v[i] * v[i]; else g.gain.setTargetAtTime(v[i] * v[i], t, .015);
      this.last[i] = v[i];
    });
  }
  /** Give a big hit room. */
  duck(t: number): void {
    const g = this.duckGain.gain; g.cancelScheduledValues(t);
    g.setTargetAtTime(Math.pow(10, -DUCK.db / 20), t, DUCK.attackMs / 1000); g.setTargetAtTime(1, t + DUCK.holdMs / 1000, DUCK.releaseMs / 1000);
  }
}
