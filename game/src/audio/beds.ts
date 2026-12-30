import { Bed, type Held } from './synth';
/* Sounds that last as long as something is true. The engine steers each one: level, and one other thing. */
const to = (p: AudioParam, v: number, t: number, tau: number) => p.setTargetAtTime(v, t, tau);

/** Wind in the crop. x is pitch: 1 open field, below 1 the same wind heard by a man who has stopped listening. */
export function wind(ctx: BaseAudioContext, out: AudioNode, t: number): Held {
  const b = new Bed(ctx, out, t), body = b.gain(.75, b.bus), leaf = b.gain(.1, b.bus);
  const f1 = b.filter('bandpass', 420, .8, body), f2 = b.filter('bandpass', 760, 2.2, b.gain(.35, body)), f3 = b.filter('bandpass', 4200, .6, leaf);
  const air = b.noise('pink'); air.connect(f1); air.connect(f2); b.noise('white', 1).connect(f3); b.noise('grit', .5).connect(b.gain(.8, f3));
  /* Gusts: three slow swings that never line up. */
  for (const [hz, d1, d2, dl] of [[.11, .22, 130, .045], [.27, .14, 70, .03], [.61, .06, 25, .02]] as const) { const o = b.osc('sine', hz); o.connect(b.gain(d1, body.gain)); o.connect(b.gain(d2, f1.detune)); o.connect(b.gain(d2 * 2, f2.detune)); o.connect(b.gain(dl, leaf.gain)); }
  return {
    set(level, x, now, tau = .4) { to(b.bus.gain, level, now, tau); to(f1.frequency, 420 * x, now, tau); to(f2.frequency, 760 * x, now, tau); to(f3.frequency, 4200 * Math.sqrt(x), now, tau); },
    stop: (now, fade) => b.stop(now, fade),
  };
}
/** Algoza: two flutes in one mouth. One holds the note, the other wanders over it. x is the wanderer's pitch in semitones. */
export function algoza(ctx: BaseAudioContext, out: AudioNode, t: number): Held {
  const b = new Bed(ctx, out, t), SA = 293.66;
  const mouth = b.gain(1, b.bus), n1 = b.filter('bandpass', 1150, 1.4, mouth), n2 = b.filter('bandpass', 2300, 2, b.gain(.6, mouth)), low = b.filter('lowpass', 900, .5, b.gain(.55, mouth));
  const reed = (f: number, type: OscillatorType, v: number) => { const o = b.osc(type, f), g = b.gain(v, n1); g.connect(n2); g.connect(low); o.connect(g); return o; };
  reed(SA, 'sawtooth', .3); reed(SA * 1.0035, 'square', .13); reed(SA / 2, 'triangle', .3);
  const roam = [reed(SA * 1.5, 'sawtooth', .2), reed(SA * 1.504, 'square', .08)];
  const vib = b.osc('sine', 5.1); for (const o of roam) vib.connect(b.gain(9, o.detune));
  const pulse = b.osc('sine', .19); pulse.connect(b.gain(.16, mouth.gain)); const tremor = b.osc('sine', 6.3); tremor.connect(b.gain(.07, mouth.gain));  // circular breathing
  b.noise('white').connect(b.filter('bandpass', 2600, 1.2, b.gain(.07, mouth)));
  return {
    set(level, x, now, tau = .5) { to(b.bus.gain, level, now, tau); roam.forEach((o, i) => to(o.frequency, SA * Math.pow(2, x / 12) * (i ? 1.0027 : 1), now, .035)); },
    stop: (now, fade) => b.stop(now, fade),
  };
}
/** The heavy being wound: a low string tightening. x is the charge, 0 to 1. */
export function chargeTone(ctx: BaseAudioContext, out: AudioNode, t: number): Held {
  const b = new Bed(ctx, out, t), am = b.gain(.75, b.bus), lp = b.filter('lowpass', 300, 3, am);
  const saw = b.osc('sawtooth', 73.4), saw2 = b.osc('sawtooth', 73.9), sine = b.osc('triangle', 146.8), g = b.gain(.32, lp); saw.connect(g); saw2.connect(g); sine.connect(b.gain(.3, am));
  const lfo = b.osc('sine', 6); lfo.connect(b.gain(.22, am.gain));
  return {
    set(level, x, now, tau = .05) { to(b.bus.gain, level * (.35 + .65 * x), now, tau); const k = Math.pow(2, x); to(saw.frequency, 73.4 * k, now, tau); to(saw2.frequency, 73.9 * k, now, tau); to(sine.frequency, 146.8 * k, now, tau); to(lp.frequency, 280 + 1500 * x * x, now, tau); to(lfo.frequency, 6 + 12 * x, now, tau); },
    stop: (now, fade) => b.stop(now, fade),
  };
}
/** Breath drawn in while the ring fills. x is how full. */
export function breath(ctx: BaseAudioContext, out: AudioNode, t: number): Held {
  const b = new Bed(ctx, out, t), am = b.gain(.85, b.bus), F = [480, 1150, 2500], n = b.noise('white', .7);
  const fs = F.map((f, i) => { const x = b.filter('bandpass', f, 4, b.gain([1.1, .8, .55][i], am)); n.connect(x); return x; });
  const chest = b.osc('sine', 58); chest.connect(b.gain(.18, am)); const shiver = b.osc('sine', 7); shiver.connect(b.gain(.1, am.gain));
  return {
    set(level, x, now, tau = .06) { to(b.bus.gain, level * (.3 + .7 * x), now, tau); fs.forEach((f, i) => to(f.frequency, F[i] * (.75 + .7 * x), now, tau)); to(chest.frequency, 50 + 34 * x, now, tau); },
    stop: (now, fade) => b.stop(now, fade),
  };
}
