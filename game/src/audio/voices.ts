import { dagga } from './drum';
import { Patch, type Curve, type SoundOpts, type Voice } from './synth';
/* Throats. A rough buzz for the cords, noise for the breath, and four resonances for the mouth; move the resonances
   and it says something else. */
type Vowel = readonly [number, number, number, number];
const A: Vowel = [760, 1180, 2550, 3500], O: Vowel = [520, 880, 2450, 3300], U: Vowel = [360, 780, 2250, 3200], H: Vowel = [640, 1350, 2650, 3700];
const LEVEL = [1, .72, .5, .3], WIDTH = [5, 7, 9, 10];

interface Throat { f: Curve; from: Vowel; to: Vowel; a: number; hold: number; d: number; vol: number; at?: number; rasp?: number; breath?: number; size?: number; voices?: readonly number[]; }
function throat(p: Patch, o: Throat): void {
  const at = o.at ?? 0, D = o.a + o.hold + o.d, out = p.env({ at, a: o.a, hold: o.hold, d: o.d, vol: o.vol }), hot = p.drive(2.2, out), size = o.size ?? 1;
  const mouth = p.ctx.createGain(); mouth.gain.value = 1;
  o.from.forEach((f, i) => {                                                                // from one vowel to the next over the first half
    const b = p.filter({ type: 'bandpass', f: [[0, f * size], [Math.max(D * .4, .01), o.to[i] * size]], q: WIDTH[i] }, p.start + at), g = p.ctx.createGain();
    g.gain.value = LEVEL[i] * 1.5; mouth.connect(b); b.connect(g); g.connect(hot);
  });
  const am = p.ctx.createGain(); am.gain.value = 1; am.connect(mouth);
  if (o.rasp) p.shake(am.gain, 62, o.rasp, D, at);                                          // a throat that is being hurt
  for (const c of o.voices ?? [0, 11]) {
    const osc = p.tone({ at, a: .004, hold: D, d: .01, type: 'sawtooth', vol: .42, f: o.f, detune: c, into: am }); p.shake(osc.detune, 14, 34, D, at);
  }
  if (o.rasp) p.tone({ at, a: .01, hold: D, d: .01, type: 'square', vol: .2 * o.rasp, f: typeof o.f === 'number' ? o.f / 2 : o.f.map(([x, f]) => [x, f / 2] as const), into: am });
  p.noise({ at, a: .01, hold: D, d: .02, vol: o.breath ?? .25, into: mouth });
}
/** Which throat: 0 the player, 1 the rival (bigger, lower). */
const CORDS = [{ hz: 1, size: 1 }, { hz: .8, size: .9 }];
export interface VoiceOpts extends SoundOpts { who?: 0 | 1; }

/** The Bharak: up like a thrown stone, held, and let fall. A dagga lands with it. */
export function bharak(ctx: BaseAudioContext, out: AudioNode, t: number, o: VoiceOpts & { opener?: boolean; drum?: AudioNode; crowdVol?: number } = {}): Voice {
  const p = new Patch(ctx, out, t, o), c = CORDS[o.who ?? 0], L = o.opener ? 1.45 : .95, k = c.hz * p.vary(.03);
  throat(p, { f: [[0, 128 * k], [.09, 212 * k], [L * .3, 236 * k], [L * .62, 205 * k], [L, 92 * k]], from: O, to: A, a: .035, hold: L * .5, d: L * .62, vol: .85, rasp: .75, breath: .5, size: c.size, voices: [0, -14, 17] });
  p.tone({ a: .05, hold: L * .3, d: L * .5, vol: .22, f: [[0, 64 * k], [.1, 106 * k], [L, 46 * k]] });                          // chest
  p.noise({ a: .03, hold: L * .2, d: L * .5, vol: .16, filt: [{ type: 'bandpass', f: [[0, 2400], [L, 1200]], q: .7 }] });
  dagga(ctx, o.drum ?? out, t + .004, { r: o.r, vel: 1, big: !!o.opener, vol: .8 * (o.vol ?? 1) });
  if (o.opener && o.crowdVol !== 0) crowdAnswer(ctx, out, t + .62, { r: o.r, vol: (o.vol ?? 1) * (o.crowdVol ?? 1) });
  return p;
}
export function grunt(ctx: BaseAudioContext, out: AudioNode, t: number, o: VoiceOpts & { kind?: 'effort' | 'hurt'; hard?: boolean } = {}): Voice {
  const p = new Patch(ctx, out, t, o), c = CORDS[o.who ?? 0], k = c.hz * p.vary(.09), hurt = o.kind !== 'effort', L = (hurt ? .17 : .13) * (o.hard ? 1.7 : 1) * p.vary(.15);
  const vowels: readonly (readonly [Vowel, Vowel])[] = hurt ? [[A, O], [A, U], [H, O], [O, U]] : [[H, A], [U, A], [H, O]];
  const [from, to] = vowels[Math.floor(p.r() * vowels.length)];
  throat(p, { f: hurt ? [[0, 196 * k], [L, 108 * k]] : [[0, 132 * k], [L * .4, 164 * k], [L, 120 * k]], from, to, a: hurt ? .008 : .02, hold: L * .3, d: L, vol: o.hard ? 1 : .8, rasp: hurt ? .5 : .3, breath: .45, size: c.size });
  return p;
}
/** All the air a man has left, going out of him. */
export function exhale(ctx: BaseAudioContext, out: AudioNode, t: number, o: VoiceOpts = {}): Voice {
  const p = new Patch(ctx, out, t, o), c = CORDS[o.who ?? 0], am = ctx.createGain(), e = p.env({ a: .09, hold: .2, d: 1.25, vol: 1.1 }); am.gain.value = .9; am.connect(e);
  H.slice(0, 3).forEach((f, i) => p.noise({ a: .02, hold: 1.3, d: .2, vol: [.9, .7, .5][i], into: am, filt: [{ type: 'bandpass', f: [[0, f * 1.1 * c.size], [1.4, f * .62 * c.size]], q: 3.5 }] }));
  p.shake(am.gain, 9, .22, 1.5);                                                            // it shudders
  throat(p, { f: [[0, 122 * c.hz], [.7, 74 * c.hz]], from: H, to: U, a: .06, hold: .12, d: .65, vol: .2, rasp: .6, breath: .8, size: c.size });
  return p;
}

/* A crowd is many throats sharing a few mouths: enough to sound like people, cheap enough to play over a fight. */
function crowd(p: Patch, at: number, n: number, f: (i: number) => { f: Curve; at: number; len: number }, from: Vowel, to: Vowel, len: number, vol: number, breath: number): void {
  for (let m = 0; m < 3; m++) {
    const out = ctxPan(p, (m - 1) * .7), mouth = p.ctx.createGain(), size = [.9, 1.02, 1.16][m];
    from.forEach((v, i) => { const b = p.filter({ type: 'bandpass', f: [[0, v * size], [len * .5, to[i] * size]], q: WIDTH[i] * .6 }, p.start + at), g = p.ctx.createGain(); g.gain.value = LEVEL[i]; mouth.connect(b); b.connect(g); g.connect(out); });
    for (let i = m; i < n; i += 3) { const s = f(i); const osc = p.tone({ type: 'sawtooth', at: at + s.at, a: .03, hold: s.len * .4, d: s.len * .7, vol: vol * .4, f: s.f, into: mouth }); p.shake(osc.detune, 9, 45, s.len * 1.2, at + s.at); }
    p.noise({ at, a: len * .25, hold: len * .2, d: len * .7, vol: breath, into: mouth });
  }
}
function ctxPan(p: Patch, x: number): AudioNode { const n = p.ctx.createStereoPanner(); n.pan.value = x; n.connect(p.bus); return n; }

/** "Hoy!" from the edge of the field. */
export function crowdAnswer(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts = {}): Voice {
  const p = new Patch(ctx, out, t, o);
  crowd(p, 0, 12, i => { const b = (i % 4 === 3 ? 235 : 128) * p.vary(.16), l = .34 * p.vary(.25); return { f: [[0, b * .86], [.08, b * 1.16], [l * 1.2, b * .8]], at: p.r() * .075, len: l }; }, O, A, .5, 1.05, .5);
  return p;
}
/** The whole village breathing in at once. */
export function crowdGasp(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts = {}): Voice {
  const p = new Patch(ctx, out, t, o);
  crowd(p, 0, 9, i => { const b = (i % 3 === 2 ? 290 : 170) * p.vary(.15); return { f: [[0, b], [.4, b * 1.3]], at: p.r() * .09, len: .3 * p.vary(.2) }; }, U, H, .5, .28, 1.8);
  return p;
}
