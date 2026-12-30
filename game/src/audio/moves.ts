import type { TellKind, WeaponId } from '../core/contracts';
import { rng } from '../core/math';
import { chimta, dagga, tili } from './drum';
import { Patch, bake, type SoundOpts, type Voice } from './synth';
/* Everything that is not contact: blades in the air, feet, cloth, warnings, and the small sounds of the meters. */

/** The blade in the air. It swells into the moment of contact, `lead` seconds from now, then falls away. */
export function whoosh(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts & { weapon?: WeaponId; heavy?: boolean; lead?: number } = {}): Voice {
  const p = new Patch(ctx, out, t, o), L = Math.max(.03, o.lead ?? .067), h = !!o.heavy, w = o.weapon ?? 'gandasa', k = p.vary(.09) * (h ? .72 : 1), tail = h ? .24 : .15;
  const [lo, hi, q, vol] = w === 'gandasa' ? [480, 2700, 1.3, 1.2] : w === 'daang' ? [260, 1250, 1.8, 2.2] : [200, 850, .9, 1.5];
  p.noise({ a: L, d: tail, vol: vol * (h ? 2.1 : 1), filt: [{ type: 'bandpass', f: [[0, lo * k], [L, hi * k], [L + tail, lo * 1.3 * k]], q }] });
  if (h) p.noise({ a: L, d: tail * 1.2, vol: 1.5, kind: 'pink', filt: [{ type: 'bandpass', f: [[0, 120], [L, 420], [L + tail, 110]], q: 1 }] });
  if (w === 'gandasa') p.noise({ at: L * .4, a: L * .6, d: .07, vol: .2, filt: [{ type: 'highpass', f: 5200 * k }] });                 // the edge
  if (w === 'daang') { const am = ctx.createGain(); am.gain.value = .5; am.connect(p.env({ a: L, d: tail, vol: .5 })); p.noise({ a: .002, d: L + tail, vol: 1, into: am, filt: [{ type: 'bandpass', f: 500 * k, q: 3 }] }); p.shake(am.gain, 34, .5, L + tail); }
  return p;
}
export function footfall(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts = {}): Voice {
  const p = new Patch(ctx, out, t, o), k = p.vary(.15);
  p.tone({ a: .003, d: .07, vol: .3, f: 118 * k, settle: { to: 62 * k, tau: .02 } });
  p.noise({ a: .003, d: .07, vol: .3, kind: 'pink', filt: [{ type: 'lowpass', f: 520 * k }] });
  p.noise({ at: .018, a: .008, d: .09, vol: .32, kind: 'grit', rate: k, filt: [{ type: 'bandpass', f: 2600 * k, q: .6 }] });         // stalks under the foot
  return p;
}
export function cloth(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts & { dur?: number } = {}): Voice {
  const p = new Patch(ctx, out, t, o), D = o.dur ?? .16, k = p.vary(.12), am = ctx.createGain(); am.gain.value = .5; am.connect(p.bus);
  p.noise({ a: D * .3, d: D, vol: .5, kind: 'pink', into: am, filt: [{ type: 'bandpass', f: [[0, 700 * k], [D * .4, 1900 * k], [D * 1.3, 800 * k]], q: .7 }] }); p.shake(am.gain, 45, .5, D * 1.35);
  return p;
}
/** Both hands set on the shaft. */
export function guardUp(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts = {}): Voice {
  const p = new Patch(ctx, out, t, o), k = p.vary(.05);
  for (const [at, f, v] of [[0, 640, .3], [.034, 505, .22]] as const) { p.modes(f * k, [[1, 1, .04], [2.3, .4, .025]], { at, vol: v }); p.noise({ at, a: .0004, d: .012, vol: .16, filt: [{ type: 'bandpass', f: 1900 * k, q: 1 }] }); }
  p.noise({ a: .01, d: .06, vol: .14, kind: 'pink', filt: [{ type: 'bandpass', f: 1100, q: .6 }] });
  return p;
}
export function dodge(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts = {}): Voice {
  cloth(ctx, out, t, { ...o, dur: .22 });
  const p = new Patch(ctx, out, t, o);
  p.noise({ a: .012, d: .16, vol: .34, kind: 'grit', filt: [{ type: 'bandpass', f: [[0, 1200], [.17, 2600]], q: .5 }] });
  p.tone({ a: .003, d: .07, vol: .22, f: 105, settle: { to: 60, tau: .02 } });
  return p;
}

/* Tumbi: one steel string over a gourd. A plucked-string loop, worked out once per note. */
function string(ctx: BaseAudioContext, hz: number): AudioBuffer {
  return bake(ctx, 'tumbi.' + Math.round(hz), .7, 1, (d, sr) => {
    const r = rng(Math.round(hz)), N = sr / hz, n = Math.floor(N - .5), frac = N - .5 - n, line = new Float32Array(n + 2); let peak = 0;
    for (let i = 0; i < line.length; i++) line[i] = (r() * 2 - 1) * (i < line.length * .22 ? 1 : .35);                                // plucked hard by the bridge: nasal
    for (let i = 0, w = 0, y1 = 0; i < d.length; i++) {
      const L = line.length, x = line[w], x1 = line[(w + L - 1) % L], y = (x * (1 - frac) + x1 * frac); line[w] = (y * .5 + y1 * .5) * .994; y1 = y; w = (w + 1) % L;
      d[i] = y * Math.min(1, (d.length - i) / (sr * .05)); peak = Math.max(peak, Math.abs(d[i]));
    }
    for (let i = 0; i < d.length; i++) d[i] /= peak || 1;
  });
}
const SA = 293.66;                                                                                                                    // D: the drone, the string and the drum agree
export function tumbi(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts & { semis?: number; dur?: number; bend?: number } = {}): Voice {
  const p = new Patch(ctx, out, t, o), g = p.env({ a: .0005, hold: .02, d: o.dur ?? .5, vol: 1 });
  const nose = p.filter({ type: 'peaking', f: 1900, q: 1.1, gain: 8 }); nose.connect(g);
  const s = p.buffer(string(ctx, SA * 2 * Math.pow(2, (o.semis ?? 0) / 12)), { vol: .75, into: nose });
  if (o.bend) s.playbackRate.exponentialRampToValueAtTime(Math.pow(2, o.bend / 12), t + (o.dur ?? .5) * .6);
  return p;
}
const PIP = [0, 7, 12];
export function josh(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts & { pips?: number; gained?: boolean } = {}): void {
  const n = Math.max(0, Math.min(3, Math.round(o.pips ?? 1)));
  if (o.gained === false) { tumbi(ctx, out, t, { ...o, semis: 7, bend: -9, dur: .3 }); return; }
  const top = PIP[Math.max(0, n - 1)]; tumbi(ctx, out, t, { ...o, semis: top - 5, dur: .16 }); tumbi(ctx, out, t + .085, { ...o, semis: top, dur: .55 });
  if (n >= 3) chimta(ctx, out, t + .085, { ...o, vol: (o.vol ?? 1) * .6 });                                                             // all three: ready
}

/** The heavy is wound as far as it goes. */
export function chargeFull(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts = {}): Voice {
  chimta(ctx, out, t, { ...o, vol: (o.vol ?? 1) * .7 });
  const p = new Patch(ctx, out, t, o);
  p.modes(1174.7, [[1, 1, .7], [1.5, .6, .6], [2.76, .4, .35]], { vol: .13, a: .002 }); p.tone({ a: .004, d: .3, vol: .4, f: [[0, 74], [.3, 110]] });
  return p;
}

/* The warnings. Each has its own material, direction and rhythm, so they are told apart without looking:
     light        two dry ticks                       heavy     a rope under load, low, climbing
     unblockable  a blade dragged along a blade       roar      a big breath going in
     finisher     a dark swell that swallows the rest and stops                                        */
export function tell(ctx: BaseAudioContext, out: AudioNode, t: number, kind: TellKind, o: SoundOpts & { dur?: number } = {}): Voice {
  const p = new Patch(ctx, out, t, o), D = Math.max(.12, o.dur ?? .3), k = p.vary(.02);
  switch (kind) {
    case 'light':
      for (const [at, f] of [[0, 1180], [.055, 1580]] as const) { p.modes(f * k, [[1, 1, .045], [2.02, .4, .03]], { at, vol: .5 }); p.noise({ at, a: .0004, d: .012, vol: .4, filt: [{ type: 'bandpass', f: 3000, q: 1 }] }); }
      break;
    case 'heavy': {
      const am = ctx.createGain(); am.gain.value = .5; const lp = p.filter({ type: 'bandpass', f: [[0, 420], [D, 1150]], q: 1.3 }); lp.connect(am); am.connect(p.bus);
      p.tone({ type: 'sawtooth', a: D * .55, hold: D * .35, d: .07, vol: 1.3, f: [[0, 72 * k], [D, 134 * k]], into: lp });
      p.tone({ a: D * .6, hold: D * .3, d: .08, vol: .13, f: [[0, 72 * k], [D, 134 * k]] });
      const lfo = ctx.createOscillator(), dep = ctx.createGain(); lfo.type = 'sawtooth'; lfo.frequency.setValueAtTime(13, t); lfo.frequency.linearRampToValueAtTime(27, t + D); dep.gain.value = .5; lfo.connect(dep); dep.connect(am.gain); p.source(lfo, t, t + D + .08);
      break;
    }
    case 'unblockable': {
      const g = p.env({ a: .012, hold: D * .8, d: .09, vol: .75 }), am = ctx.createGain(); am.gain.value = .5; am.connect(g);
      for (const [f, v] of [[1480, .3], [1571, .3], [2965, .16], [4410, .12]] as const) p.tone({ type: 'triangle', a: .004, hold: D, d: .06, vol: v, f: [[0, f * k], [D, f * 1.12 * k]], into: am });
      p.noise({ a: .004, hold: D, d: .06, vol: .5, into: am, filt: [{ type: 'bandpass', f: [[0, 3000], [D, 5200]], q: 3 }] });
      const lfo = ctx.createOscillator(), dep = ctx.createGain(); lfo.type = 'square'; lfo.frequency.value = 15; dep.gain.value = .42;
      const soft = ctx.createBiquadFilter(); soft.type = 'lowpass'; soft.frequency.value = 160; lfo.connect(soft); soft.connect(dep); dep.connect(am.gain); p.source(lfo, t, t + D + .1);
      break;
    }
    case 'roar':
      for (const [f, q, v] of [[520, 4, 1], [1250, 5, .8], [2700, 5, .5]] as const) p.noise({ a: D * .8, d: .05, vol: v * 1.9, filt: [{ type: 'bandpass', f: [[0, f * .75 * k], [D, f * 1.35 * k]], q }] });
      break;
    case 'finisher':
      for (const [f, v] of [[55, .32], [82.4, .24], [110, .2], [116.5, .16]] as const) p.tone({ type: f > 100 ? 'sawtooth' : 'sine', a: D * .93, d: .05, vol: v, f });
      p.noise({ a: D * .93, d: .04, vol: .9, kind: 'pink', filt: [{ type: 'lowpass', f: [[0, 160], [D, 3400]], q: .8 }] });
      for (const f of [2210, 3375, 5180]) p.tone({ at: D * .3, a: D * .63, d: .04, vol: .035, f: f * k });
      break;
  }
  return p;
}
/** The rival's nerve goes: a caught breath, a jolt of cloth and jingle, and the floor dropping. This is a cue to act on. */
export function flinch(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts = {}): Voice {
  const p = new Patch(ctx, out, t, o);
  p.noise({ a: .0004, d: .03, vol: .7, filt: [{ type: 'bandpass', f: 2700, q: 1 }] });
  p.noise({ a: .012, d: .11, vol: .9, filt: [{ type: 'bandpass', f: [[0, 900], [.1, 1900]], q: 3 }] });
  p.modes(1760, [[1, 1, .28], [1.5, .6, .2]], { vol: .16 }); p.tone({ a: .001, d: .22, vol: .55, f: [[0, 190], [.2, 62]] });
  chimta(ctx, out, t, { ...o, vol: (o.vol ?? 1) * .8 });
  return p;
}
/** A dry brush dragged across canvas: a rough hiss that catches on the weave, pressed hardest in the middle. */
export function bristle(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts & { dur?: number } = {}): Voice {
  const p = new Patch(ctx, out, t, o), D = o.dur ?? .75, press = p.env({ a: D * .3, hold: D * .3, d: D * .4, vol: .8 }), am = ctx.createGain(); am.gain.value = .5; am.connect(press);
  p.noise({ a: .01, hold: D * .9, d: D * .1, vol: 1, into: am, filt: [{ type: 'bandpass', f: [[0, 1300], [D * .45, 2700], [D, 1600]], q: .8 }] });
  p.noise({ a: .01, hold: D * .9, d: D * .1, vol: .7, kind: 'grit', into: am, filt: [{ type: 'highpass', f: [[0, 1800], [D, 3200]], q: .5 }] });
  p.noise({ a: .02, hold: D * .8, d: D * .1, vol: .3, kind: 'pink', into: am, filt: [{ type: 'bandpass', f: 420, q: .9 }] });                // the cloth drumming on its frame
  p.shake(am.gain, 95, .32, D * 1.02); return p;
}
export function drip(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts = {}): Voice {
  const p = new Patch(ctx, out, t, o);
  for (const [at, f] of [[.04, 620], [.24, 760]] as const) p.tone({ at, a: .002, d: .07, vol: .16, f: [[0, f * p.vary(.08)], [.05, f * 1.9]] });
  return p;
}
/** A man and his weapon reaching the ground. */
export function fall(ctx: BaseAudioContext, out: AudioNode, t: number, o: SoundOpts = {}): Voice {
  const p = new Patch(ctx, out, t, o);
  for (const [at, v] of [[0, .6], [.13, .4]] as const) { p.tone({ at, a: .002, d: .22, vol: v, f: 96, settle: { to: 44, tau: .04 } }); p.noise({ at, a: .003, d: .14, vol: v, kind: 'pink', filt: [{ type: 'lowpass', f: 700 }] }); }
  p.noise({ at: .02, a: .02, d: .5, vol: .5, kind: 'grit', filt: [{ type: 'bandpass', f: 2200, q: .4 }] });
  return p;
}

export type UiSound = 'move' | 'select' | 'back' | 'reel' | 'card';
export function uiSound(ctx: BaseAudioContext, out: AudioNode, t: number, kind: UiSound, o: SoundOpts = {}): void {
  switch (kind) {
    case 'move': tili(ctx, out, t, { ...o, vel: .42, vol: (o.vol ?? 1) * .6 }); return;
    case 'select': dagga(ctx, out, t, { ...o, vel: .6, vol: (o.vol ?? 1) * .75 }); tili(ctx, out, t, { ...o, vel: .6 }); chimta(ctx, out, t + .06, { ...o, vol: (o.vol ?? 1) * .4 }); return;
    case 'back': tili(ctx, out, t, { ...o, vel: .4 }); dagga(ctx, out, t + .07, { ...o, vel: .4 }); return;
    case 'card': {                                                                                                                      // a printed card slapped onto the board
      const p = new Patch(ctx, out, t, o);
      p.noise({ a: .07, d: .02, vol: .3, filt: [{ type: 'bandpass', f: [[0, 700], [.08, 2600]], q: .9 }] });
      p.noise({ at: .08, a: .0004, d: .05, vol: .7, filt: [{ type: 'bandpass', f: 1700, q: .5 }] }); p.tone({ at: .08, a: .001, d: .12, vol: .5, f: 170, settle: { to: 90, tau: .02 } });
      return;
    }
    case 'reel': {                                                                                                                      // the projector catches: claw, claw, claw, up to speed
      const p = new Patch(ctx, out, t, o); let at = 0;
      for (let i = 0; i < 20; i++) { const v = i < 14 ? 1 : 1 - (i - 13) / 7; p.noise({ at, a: .0004, d: .014, vol: .75 * v, filt: [{ type: 'bandpass', f: i % 2 ? 1900 : 2500, q: 1.6 }] }); p.tone({ at, a: .0006, d: .02, vol: .22 * v, f: i % 2 ? 330 : 270 }); at += .042 + .07 * Math.exp(-i / 3); }
      p.noise({ a: .4, hold: .4, d: .6, vol: .2, kind: 'pink', filt: [{ type: 'bandpass', f: 900, q: .5 }] });
      return;
    }
  }
}
