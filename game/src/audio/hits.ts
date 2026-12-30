import type { WeaponId } from '../core/contracts';
import { dagga, chimta } from './drum';
import { Patch, type SoundOpts, type Voice } from './synth';
/* A hit is three layers on one instant: a crack the ear can locate, a body with weight, and a tail that says what was
   struck with what. Each layer has its own variations, picked separately, so a run of blows never repeats. */
export interface HitOpts extends SoundOpts { v?: [number, number, number]; weapon?: WeaponId; }
export const VARIANTS = 5;
const CRACK = [{ f: 3100, q: 1.1, d: .034 }, { f: 2600, q: .9, d: .04 }, { f: 3700, q: 1.3, d: .03 }, { f: 2900, q: 1.6, d: .036 }, { f: 4200, q: 1, d: .026 }];
const BODY = [{ f: 168, to: 74, d: .24 }, { f: 150, to: 66, d: .28 }, { f: 184, to: 82, d: .22 }, { f: 160, to: 70, d: .3 }, { f: 142, to: 78, d: .25 }];
const TAIL = [{ steel: 1240, ring: .34, cloth: 1100, grit: .5 }, { steel: 1410, ring: .26, cloth: 850, grit: .8 }, { steel: 1120, ring: .42, cloth: 1300, grit: .35 }, { steel: 1555, ring: .3, cloth: 980, grit: .65 }, { steel: 1310, ring: .38, cloth: 1500, grit: .45 }];
const KNOCK = [{ f: 410, d: .06 }, { f: 455, d: .05 }, { f: 372, d: .07 }, { f: 430, d: .055 }, { f: 498, d: .045 }];
/* The partials of a flat bar with a socket: nothing like a chord, which is why steel sounds like steel. */
const STEEL: readonly (readonly [number, number, number])[] = [[1, .8, 1], [1.483, .5, .8], [2.76, 1, .72], [3.41, .45, .5], [5.4, .7, .42], [6.8, .3, .3], [8.93, .4, .22]];
const steel = (p: Patch, base: number, secs: number, vol: number, at = 0) => p.modes(base, STEEL.map(([k, a, d]) => [k, a, d * secs] as const), { vol, at, wobble: .012 });
const pickV = (p: Patch, v: HitOpts['v']): [number, number, number] => v ?? [Math.floor(p.r() * VARIANTS), Math.floor(p.r() * VARIANTS), Math.floor(p.r() * VARIANTS)];
/** The first 20 milliseconds. */
function crack(p: Patch, i: number, vol: number, k = 1): void {
  const c = CRACK[i], f = c.f * k * p.vary(.05);
  p.noise({ a: .0002, d: c.d, vol: vol * 1.5, filt: [{ type: 'bandpass', f: [[0, f * 1.15], [c.d, f * .8]], q: c.q }] });
  p.tone({ a: .0002, d: .009, vol: vol * .45, type: 'triangle', f: f * .72 });
}
function body(p: Patch, i: number, vol: number, k = 1, long = 1): void {
  const b = BODY[i], n = p.vary(.05) * k;
  p.tone({ a: .001, d: b.d * long, vol, f: b.f * n, settle: { to: b.to * n, tau: .03 }, into: p.drive(1.7) });
  p.noise({ a: .0006, d: .05 * long, vol: vol * .55, filt: [{ type: 'lowpass', f: 420 * k, q: .6 }] });
}

/** Tier 2: a clean hit. */
export function cut(ctx: BaseAudioContext, out: AudioNode, t: number, o: HitOpts & { heavy?: boolean } = {}): Voice {
  const p = new Patch(ctx, out, t, o), [a, b, c] = pickV(p, o.v), h = !!o.heavy, w = o.weapon ?? 'gandasa', T = TAIL[c], k = p.vary(.04);
  crack(p, a, w === 'kushti' ? .5 : h ? 1 : .85, w === 'kushti' ? .7 : 1);
  body(p, b, h ? .85 : .62, h ? .84 : 1, h ? 1.45 : 1);
  if (w === 'gandasa') steel(p, T.steel * k, T.ring * (h ? 1.5 : 1), h ? .06 : .045, .004);
  if (w === 'daang') p.modes(620 * k, [[1, 1, .08], [2.4, .5, .05], [4.1, .3, .03]], { vol: .3 });
  p.noise({ at: .006, a: .01, d: .11 + (h ? .06 : 0), vol: .3, kind: 'pink', filt: [{ type: 'bandpass', f: [[0, T.cloth * k], [.12, T.cloth * .5]], q: .8 }] });     // cloth
  p.noise({ at: .012, a: .004, d: h ? .34 : .2, vol: T.grit * (h ? .9 : .6), kind: 'grit', filt: [{ type: 'highpass', f: 1500 }] });                              // grit
  if (h) p.tone({ at: .002, a: .004, d: .5, vol: .32, f: 58 * k, settle: { to: 40, tau: .12 } });
  return p;
}
/** Tier 1: the shaft took it. Dull on purpose: nothing was earned. */
export function knock(ctx: BaseAudioContext, out: AudioNode, t: number, o: HitOpts & { heavy?: boolean } = {}): Voice {
  const p = new Patch(ctx, out, t, o), [a, b, c] = pickV(p, o.v), h = !!o.heavy, K = KNOCK[a], k = p.vary(.05) * (h ? .8 : 1);
  p.noise({ a: .0004, d: .014, vol: .26, filt: [{ type: 'bandpass', f: 1500 * k, q: .8 }] });
  p.modes(K.f * k, [[1, 1, K.d * 1.6], [2.1, .5, K.d], [3.3, .22, K.d * .6]], { vol: h ? .42 : .34, a: .0007 });
  body(p, b, h ? .5 : .3, 1.1, .7);
  p.noise({ at: .01, a: .004, d: .09, vol: TAIL[c].grit * .3, kind: 'grit', filt: [{ type: 'bandpass', f: 1800, q: .5 }] });
  return p;
}
/** Tier 3, perfect Rok: steel on steel with the whole drum under it. */
export function clang(ctx: BaseAudioContext, out: AudioNode, t: number, o: HitOpts = {}): Voice {
  const p = new Patch(ctx, out, t, o), [a, b, c] = pickV(p, o.v), base = [815, 872, 760, 905, 838][c] * p.vary(.025);
  crack(p, a, .95, 1.12); body(p, b, .5, .82, 1.6);
  steel(p, base, 1.25, .2); steel(p, base * 1.007, 1.05, .13);                                           // a near twin, so it beats as it dies
  p.noise({ a: .001, d: .09, vol: .22, filt: [{ type: 'highpass', f: 5200 }] });
  p.tone({ at: .003, a: .006, d: .8, vol: .26, f: 62, settle: { to: 46, tau: .2 } });
  return p;
}
/** Tier 3, perfect dodge: the blade goes through the air where you were. */
export function rip(ctx: BaseAudioContext, out: AudioNode, t: number, o: HitOpts = {}): Voice {
  const p = new Patch(ctx, out, t, o), k = p.vary(.07);
  p.noise({ a: .0003, d: .02, vol: .6, filt: [{ type: 'highpass', f: 3500 }] });
  p.noise({ a: .02, d: .2, vol: 2.5, filt: [{ type: 'bandpass', f: [[0, 1300 * k], [.055, 6800 * k], [.22, 2100 * k]], q: 2.4 }] });
  const flap = p.env({ a: .004, d: .16, vol: .55 }), am = ctx.createGain(); am.gain.value = .4; am.connect(flap);                    // cloth tearing past
  p.noise({ a: .002, d: .17, vol: 2.2, kind: 'pink', into: am, filt: [{ type: 'bandpass', f: 2600 * k, q: .7 }] }); p.shake(am.gain, 75, .5, .19);
  p.tone({ at: .05, a: .05, d: .5, vol: .2, f: [[0, 190], [.5, 58]] });                                                             // time slowing
  steel(p, 2350 * k, .5, .04, .03);
  return p;
}
/** The guard is smashed open: wood splitting, on top of the blow itself. */
export function split(ctx: BaseAudioContext, out: AudioNode, t: number, o: HitOpts = {}): Voice {
  const p = new Patch(ctx, out, t, o), k = p.vary(.06);
  [0, .018, .041, .078, .12].forEach((at, i) => { p.noise({ at, a: .0003, d: .02, vol: [1.6, 1, 1.2, .7, .45][i], filt: [{ type: 'bandpass', f: [1900, 2700, 1500, 3100, 2300][i] * k, q: 1.4 }] }); p.tone({ at, a: .0005, d: .05, vol: .2, f: [520, 760, 440, 900, 610][i] * k }); });
  body(p, 1, .6, .9, 1.2); return p;
}
/** The first clash of the duel. */
export function clash(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts = {}): Voice {
  chimta(ctx, out, t + .004, { ...o, vol: (o.vol ?? 1) * .7 }); dagga(ctx, out, t, { ...o, vol: (o.vol ?? 1) * .7, vel: 1, big: true });
  return clang(ctx, out, t, o);
}
