import { rng } from '../core/math';
import { Patch, bake, type SoundOpts, type Voice } from './synth';
/* The dhol. Dagga is the bass skin, struck with the heavy bent stick; tili is the treble skin, whipped with a cane. */

export function dagga(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts & { vel?: number; big?: boolean } = {}): Voice {
  const v = o.vel ?? 1, p = new Patch(ctx, out, t, o), big = !!o.big;
  const f0 = (big ? 60 : 71) * p.vary(.02), warm = p.drive(big ? 2 : 1.5), lvl = .2 + .55 * v;
  /* The blow stretches the skin, so it starts sharp and falls back: harder blows fall further. */
  p.tone({ f: f0 * (1.45 + .5 * v), settle: { to: f0, tau: .024 + .012 * v }, a: .0012, d: big ? 1.7 : .5 + .16 * v, vol: lvl, into: warm });
  p.tone({ f: f0 * 1.59 * 1.35, settle: { to: f0 * 1.59, tau: .02 }, a: .001, d: big ? .5 : .2, vol: lvl * .24, into: warm });
  p.tone({ f: f0 * 2.3 * 1.2, settle: { to: f0 * 2.3, tau: .015 }, a: .001, d: big ? .26 : .12, vol: lvl * .12 });
  p.noise({ a: .0006, d: .03 + .02 * v, vol: .5 * v * v + .06, filt: [{ type: 'lowpass', f: 300 + 380 * v, q: .5 }] });          // the beater
  p.noise({ a: .0004, d: .012, vol: .07 * v, filt: [{ type: 'bandpass', f: 1500 * p.vary(.1), q: 1 }] });               // its knock, so small speakers find it
  if (big) p.noise({ a: .004, d: .5, vol: .16, kind: 'pink', filt: [{ type: 'lowpass', f: [[0, 500], [.5, 90]], q: .4 }] });     // the air it moves
  return p;
}

const SKIN: readonly (readonly [number, number, number])[] = [[1, 1, .075], [1.52, .62, .05], [1.93, .5, .04], [2.41, .34, .03]];
export function tili(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts & { vel?: number; rim?: boolean } = {}): Voice {
  const v = o.vel ?? 1, p = new Patch(ctx, out, t, o), tone = p.vary(.03), hard = .5 + .5 * v;
  p.noise({ a: .0002, d: .016 + .014 * v, vol: .68 * v * hard, filt: [{ type: 'lowpass', f: 8500, q: .5 }, { type: 'highpass', f: 1700, q: .6 }, { type: 'peaking', f: (2900 + 900 * v) * tone, q: 1.2, gain: 7 }] });
  p.modes((o.rim ? 2150 : 1720) * tone, SKIN, { vol: .24 * v, a: .0005 });
  p.tone({ f: 640 * tone, settle: { to: 520 * tone, tau: .012 }, a: .0008, d: .055, vol: .1 * v });
  return p;
}

/* Fire tongs hung with brass discs: a handful of tiny bells that never quite land together. */
const chimtaBuffer = (ctx: BaseAudioContext, i: number) => bake(ctx, 'chimta.' + i, .42, 1, (d, sr) => {
  const r = rng(i * 131 + 5), discs = 6 + i % 3;
  for (let j = 0; j < discs; j++) {
    const at = j ? r() * r() * .07 : 0, amp = (j ? .35 + r() * .5 : 1) * .16;
    for (let m = 0; m < 5; m++) {
      const f = [3130, 4270, 5630, 7350, 9240][m] * (.94 + r() * .12), dec = 5 / (.05 + r() * .16) / (1 - m * .08), w = 2 * Math.PI * f / sr;
      for (let n = Math.floor(at * sr), k = 0; n < d.length; n++, k++) d[n] += Math.sin(w * k) * amp * (1 - m * .12) * Math.exp(-dec * k / sr);
    }
  }
  const x = Math.floor(sr * .02); for (let k = 0; k < x; k++) d[d.length - 1 - k] *= k / x;
});
export function chimta(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts & { vel?: number } = {}): Voice {
  const p = new Patch(ctx, out, t, o);
  p.buffer(chimtaBuffer(ctx, Math.floor(p.r() * 5)), { vol: .55 * (o.vel ?? 1), rate: p.vary(.05) });
  return p;
}
export function chimtaRattle(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts = {}): Voice {
  const p = new Patch(ctx, out, t, o);
  [0, .075, .15, .22, .31, .42].forEach((at, i) => p.buffer(chimtaBuffer(ctx, i % 5), { at, vol: [.6, .4, .55, .35, .5, .25][i], rate: p.vary(.06) }));
  return p;
}

/** The roll when a man's breath is gone: both sticks, faster and louder, then a hand flat on both skins.
    Returns the moment it stops. */
export function roll(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts & { dur?: number } = {}): number {
  const dur = o.dur ?? .46, n = 11, voices: Voice[] = [];
  for (let i = 0; i < n; i++) {
    const x = i / (n - 1), at = t + dur * .94 * (1 - Math.pow(1 - x, 1.25)), v = .4 + .6 * x;
    if (i % 3 === 0) voices.push(dagga(ctx, out, at, { ...o, vel: v }));
    if (i % 3 || i === n - 1) voices.push(tili(ctx, out, at, { ...o, vel: v }));
  }
  for (const v of voices) v.stop(t + dur, .04);
  return t + dur;
}
