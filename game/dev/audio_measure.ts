import { DEFAULT_SETTINGS } from '../src/core/settings';
import { rng } from '../src/core/math';
import type { DuelState, FighterState, FrameInfo, GameEvent, Settings, TellKind } from '../src/core/contracts';
import { Engine } from '../src/audio/engine';
import { Desk, LEVELS } from '../src/audio/mix';
import { chimta, chimtaRattle, dagga, roll, tili } from '../src/audio/drum';
import { clang, clash, cut, knock, rip, split } from '../src/audio/hits';
import * as M from '../src/audio/moves';
import * as V from '../src/audio/voices';
import { notesBetween, type Stroke } from '../src/audio/patterns';

/* A pretend duel: just enough state for the engine, moved along by a script. */
export class FakeDuel {
  state: DuelState; events: GameEvent[] = [];
  constructor() {
    const f = (id: 0 | 1): FighterState => ({ id, x: id ? 1 : -1, y: 0, vx: 0, facing: id ? -1 : 1, weapon: 'gandasa', action: 'idle', actionTick: 0, stage: 'none', stageT: 0, moveId: null, combo: 0, charge: 0, dum: 100, dumMax: 100, josh: 0, invulnerable: false, guarding: false, perfectWindow: false, hitTick: -1, tell: null });
    this.state = { tick: 0, phase: 'fight', phaseTick: 0, fighters: [f(0), f(1)], hitstop: 0, slowmo: 0, beat: { ticksPerBeat: 40, originTick: 0, index: 0, phase: 0, onBeat: true, drummer: 'groove' }, opener: { breath: 0, flinchTick: -1, result: null }, tasveer: null, winner: null, arena: 'field_dusk',
      stats: { ticks: 0, hitsLanded: [0, 0], hitsBlocked: [0, 0], perfectRoks: [0, 0], perfectDodges: [0, 0], onBeatHits: [0, 0], playerHitDuring: {}, playerHitBy: {} } };
  }
  emit(...e: GameEvent[]) { this.events.push(...e); }
  phase(p: DuelState['phase']) { this.emit({ type: 'phase', phase: p, from: this.state.phase }); this.state.phase = p; this.state.phaseTick = 0; }
  drummer(d: DuelState['beat']['drummer']) { if (d === this.state.beat.drummer) return; this.emit({ type: 'drummer', state: d, from: this.state.beat.drummer }); this.state.beat.drummer = d; }
  hit(tier: 1 | 2, heavy = false, onBeat = false, attacker: 0 | 1 = 0) { this.emit({ type: 'hit', tier, attacker, target: attacker ? 0 : 1, move: 'x', weapon: 'gandasa', x: 0, y: 1, onBeat, dum: 14, heavy, hitstop: 5 }); }
  swing(heavy = false, fighter: 0 | 1 = 0, lead = 4) { this.emit({ type: 'whoosh', fighter, move: heavy ? 'heavy' : 'light1', weapon: 'gandasa', heavy, lead }); }
  step(script?: (tick: number, d: FakeDuel) => void) { const s = this.state; s.tick++; s.phaseTick++; const b = s.beat, p = (s.tick - b.originTick) / b.ticksPerBeat; b.index = Math.floor(p); b.phase = p - b.index; script?.(s.tick, this); }
}
export type Script = (tick: number, d: FakeDuel) => void;
export interface RunOpts { secs: number; script?: Script; setup?: (d: FakeDuel) => void; settings?: Partial<Settings>; jitterMs?: number; fps?: number; paused?: (t: number) => boolean; skip?: (t: number) => boolean; seed?: number; sr?: number; duel?: { state: DuelState; events: GameEvent[]; step(script?: Script): void }; }
export interface Run { buf: AudioBuffer; notes: { pos: number; stroke: Stroke; time: number }[]; }

/** The real engine, driven frame by frame on an offline context. Tick T happens at exactly T/60 seconds. */
export async function run(o: RunOpts): Promise<Run> {
  const sr = o.sr ?? 48000, ctx = new OfflineAudioContext(2, Math.ceil(o.secs * sr), sr), e = new Engine(ctx, ctx.destination, o.seed ?? 3), d = (o.duel as FakeDuel | undefined) ?? new FakeDuel(), r = rng(99), fps = o.fps ?? 60;
  o.setup?.(d); const settings = { ...DEFAULT_SETTINGS, master: 1, music: 1, sfx: 1, ...o.settings }, notes: Run['notes'] = [];
  e.onNote = (pos, stroke, time) => notes.push({ pos, stroke, time });
  let halted = 0, last = 0;
  const frame = () => {
    const t = ctx.currentTime, paused = !!o.paused?.(t), wob = o.jitterMs ? (r() - .5) * 2 * o.jitterMs / 1000 : 0;        // the game's idea of now is off by this
    if (paused) halted += t - last;
    const sim = Math.max(0, t - halted + wob) * 60; if (!paused) while (d.state.tick < Math.floor(sim)) d.step(o.script);
    const f: FrameInfo = { state: d.state, events: d.events, time: t, dt: 1 / fps, paused, settings }; e.update(f, Math.max(0, Math.min(1, sim - d.state.tick))); d.events = []; last = t;
  };
  for (let i = 0; i / fps < o.secs - .01; i++) { const t = i / fps; if (o.skip?.(t)) continue; void ctx.suspend(t).then(() => { frame(); void ctx.resume(); }); }
  return { buf: await ctx.startRendering(), notes };
}

type Play = (c: BaseAudioContext, o: AudioNode, t: number, r: () => number) => void;
/** Every sound at the level the game plays it. */
export const SOUNDS: Record<string, Play> = {
  'dagga': (c, o, t, r) => void dagga(c, o, t, { r, vol: LEVELS.drum }), 'dagga soft': (c, o, t, r) => void dagga(c, o, t, { r, vel: .4, vol: LEVELS.drum }), 'dagga big': (c, o, t, r) => void dagga(c, o, t, { r, big: true, vol: 1.05 }),
  'tili': (c, o, t, r) => void tili(c, o, t, { r, vol: LEVELS.drum }), 'tili ghost': (c, o, t, r) => void tili(c, o, t, { r, vel: .25, vol: LEVELS.drum }), 'chimta': (c, o, t, r) => void chimta(c, o, t, { r, vol: .5 }), 'chimta rattle': (c, o, t, r) => void chimtaRattle(c, o, t, { r, vol: .5 }), 'dhol roll': (c, o, t, r) => void roll(c, o, t, { r, vol: .8 }),
  'hit 1 blocked': (c, o, t, r) => void knock(c, o, t, { r, vol: LEVELS.hits * .8 }), 'hit 1 heavy': (c, o, t, r) => void knock(c, o, t, { r, heavy: true, vol: LEVELS.hits * .8 }), 'hit 2 clean': (c, o, t, r) => void cut(c, o, t, { r, vol: LEVELS.hits }), 'hit 2 heavy': (c, o, t, r) => void cut(c, o, t, { r, heavy: true, vol: LEVELS.hits }),
  'hit 2 daang': (c, o, t, r) => void cut(c, o, t, { r, weapon: 'daang', vol: LEVELS.hits }), 'hit 2 kushti': (c, o, t, r) => void cut(c, o, t, { r, weapon: 'kushti', vol: LEVELS.hits }), 'perfect Rok': (c, o, t, r) => void clang(c, o, t, { r, vol: LEVELS.hits }), 'perfect dodge': (c, o, t, r) => void rip(c, o, t, { r, vol: LEVELS.hits * .9 }), 'guard break': (c, o, t, r) => void split(c, o, t, { r, vol: LEVELS.hits * .85 }), 'clash': (c, o, t, r) => void clash(c, o, t, { r, vol: LEVELS.hits }),
  ...Object.fromEntries((['gandasa', 'daang', 'kushti'] as const).flatMap(w => [false, true].map(h => ['whoosh ' + w + (h ? ' heavy' : ''), ((c, o, t, r) => void M.whoosh(c, o, t, { r, weapon: w, heavy: h, lead: 4 / 60, vol: LEVELS.moves })) as Play]))),
  'footfall': (c, o, t, r) => void M.footfall(c, o, t, { r, vol: LEVELS.moves * .55 }), 'cloth': (c, o, t, r) => void M.cloth(c, o, t, { r, vol: LEVELS.moves * .8 }), 'guard up': (c, o, t, r) => void M.guardUp(c, o, t, { r, vol: LEVELS.moves * .8 }), 'dodge': (c, o, t, r) => void M.dodge(c, o, t, { r, vol: LEVELS.moves }), 'charge full': (c, o, t, r) => void M.chargeFull(c, o, t, { r, vol: LEVELS.moves }), 'fall': (c, o, t, r) => void M.fall(c, o, t, { r, vol: LEVELS.hits * .6 }),
  ...Object.fromEntries((['light', 'heavy', 'unblockable', 'roar', 'finisher'] as TellKind[]).map(k => ['tell ' + k, ((c, o, t, r) => void M.tell(c, o, t, k, { r, dur: { light: 9, heavy: 22, unblockable: 24, roar: 14, finisher: 40 }[k] / 60, vol: LEVELS.tells })) as Play])),
  'josh gained': (c, o, t, r) => M.josh(c, o, t, { r, pips: 2, gained: true, vol: LEVELS.meters }), 'josh spent': (c, o, t, r) => M.josh(c, o, t, { r, pips: 1, gained: false, vol: LEVELS.meters }),
  'bharak player': (c, o, t, r) => void V.bharak(c, o, t, { r, vol: LEVELS.voices * 1.15 }), 'bharak rival': (c, o, t, r) => void V.bharak(c, o, t, { r, who: 1, vol: LEVELS.voices * 1.15 }), 'bharak opener': (c, o, t, r) => void V.bharak(c, o, t, { r, opener: true, vol: LEVELS.voices * 1.15 }),
  'grunt effort': (c, o, t, r) => void V.grunt(c, o, t, { r, kind: 'effort', hard: true, vol: LEVELS.voices * .6 }), 'grunt hurt': (c, o, t, r) => void V.grunt(c, o, t, { r, vol: LEVELS.voices * .75 }), 'grunt rival hurt': (c, o, t, r) => void V.grunt(c, o, t, { r, who: 1, hard: true, vol: LEVELS.voices * .75 }), 'exhale': (c, o, t, r) => void V.exhale(c, o, t, { r, vol: LEVELS.voices * 1.1 }), 'crowd answer': (c, o, t, r) => void V.crowdAnswer(c, o, t, { r, vol: LEVELS.voices * 1.15 }), 'crowd gasp': (c, o, t, r) => void V.crowdGasp(c, o, t, { r, vol: LEVELS.voices * .8 }),
  'flinch': (c, o, t, r) => void M.flinch(c, o, t, { r, vol: LEVELS.hits * .9 }), 'bristle': (c, o, t, r) => void M.bristle(c, o, t, { r, vol: LEVELS.hits * .85 }), 'drip': (c, o, t, r) => void M.drip(c, o, t, { r, vol: .5 }),
  ...Object.fromEntries((['move', 'select', 'back', 'reel', 'card'] as const).map(k => ['ui ' + k, ((c, o, t, r) => M.uiSound(c, o, t, k, { r, vol: LEVELS.ui })) as Play])),
};

/* ---------------------------------------------------------------- measuring */
export const mono = (b: AudioBuffer) => { const a = b.getChannelData(0), c = b.numberOfChannels > 1 ? b.getChannelData(1) : a, m = new Float32Array(a.length); for (let i = 0; i < m.length; i++) m[i] = (a[i] + c[i]) / 2; return m; };
export const peak = (d: Float32Array, a = 0, b = d.length) => { let p = 0; for (let i = Math.max(0, a | 0); i < Math.min(b, d.length); i++) p = Math.max(p, Math.abs(d[i])); return p; };
export const rms = (d: Float32Array, a = 0, b = d.length) => { a = Math.max(0, a | 0); b = Math.min(b | 0, d.length); let s = 0; for (let i = a; i < b; i++) s += d[i] * d[i]; return Math.sqrt(s / Math.max(1, b - a)); };
export const dB = (x: number) => +(20 * Math.log10(Math.max(x, 1e-9))).toFixed(1);
export const peakOf = (b: AudioBuffer) => Math.max(...Array.from({ length: b.numberOfChannels }, (_, c) => peak(b.getChannelData(c))));
/** Power spectrum of the whole sound. */
function spectrum(d: Float32Array, sr: number): { hz: number; p: Float64Array } {
  let n = 1; while (n < d.length) n *= 2; const re = new Float64Array(n), im = new Float64Array(n); for (let i = 0; i < d.length; i++) re[i] = d[i];
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { const x = re[i]; re[i] = re[j]; re[j] = x; } }
  for (let len = 2; len <= n; len *= 2) { const w = -2 * Math.PI / len, h = len / 2; for (let k = 0; k < h; k++) { const c = Math.cos(w * k), s = Math.sin(w * k); for (let i = k; i < n; i += len) { const xr = re[i + h] * c - im[i + h] * s, xi = re[i + h] * s + im[i + h] * c; re[i + h] = re[i] - xr; im[i + h] = im[i] - xi; re[i] += xr; im[i] += xi; } } }
  const p = new Float64Array(n / 2); for (let i = 0; i < n / 2; i++) p[i] = re[i] * re[i] + im[i] * im[i]; return { hz: sr / n, p };
}
export function bands(d: Float32Array, sr: number, edges: number[]) { const s = spectrum(d, sr), out = new Array(edges.length + 1).fill(0); let tot = 0, cen = 0; s.p.forEach((v, i) => { const f = i * s.hz; let k = 0; while (k < edges.length && f >= edges[k]) k++; out[k] += v; tot += v; cen += v * f; }); return { share: out.map(x => +(x / tot).toFixed(3)), centroid: Math.round(cen / tot) }; }
/** Sample index where the sound begins: the first to pass a tenth of the loudest in the 30 ms that follow `a`. */
export function onset(d: Float32Array, a: number, b: number, k = .1): number { const p = peak(d, a, b); for (let i = a | 0; i < b; i++) if (Math.abs(d[i]) > p * k) return i; return -1; }
function highpass(d: Float32Array, sr: number, hz: number) { const o = new Float32Array(d.length), c = Math.exp(-2 * Math.PI * hz / sr); let y = 0, x = 0; for (let i = 0; i < d.length; i++) { y = c * (y + d[i] - x); x = d[i]; o[i] = y; } return o; }

export async function single(play: Play, secs = 2.6, seed = 5, sr = 48000): Promise<AudioBuffer> { const c = new OfflineAudioContext(2, secs * sr, sr); play(c, c.destination, .1, rng(seed)); return c.startRendering(); }

export async function measureSounds() {
  const out: Record<string, unknown> = {};
  for (const [name, play] of Object.entries(SOUNDS)) {
    const b = await single(play), d = mono(b), sr = b.sampleRate, p = peakOf(b); let end = d.length - 1; while (end > 0 && Math.abs(d[end]) < p * .01) end--;
    const len = Math.max(end - .1 * sr, 1), x = bands(d, sr, [200, 1500]); let worst = 0; for (let s = 1; s <= 6; s++) worst = Math.max(worst, peakOf(await single(play, 2.6, s * 17)));
    const f20 = bands(d.slice(.1 * sr | 0, .12 * sr | 0), sr, [2000, 5000]).share[1], b60 = bands(d, sr, [55, 125]).share[1];
    out[name] = { peak: +p.toFixed(3), worst: +worst.toFixed(3), rmsDb: dB(rms(d, .1 * sr, end)), ms: Math.round(len / sr * 1000), low: x.share[0], mid: x.share[1], high: x.share[2], crack20: f20, body: b60, hz: x.centroid, onsetMs: +((onset(d, .1 * sr, .13 * sr) / sr - .1) * 1000).toFixed(2), nan: d.some(v => !Number.isFinite(v)), early: peak(d, 0, .1 * sr - 1), tail: dB(peak(d, d.length - 480)) };
  }
  return out;
}
/** What the desk does to a quiet steady signal, and its delay. */
export async function measureDesk() {
  const c = new OfflineAudioContext(1, 48000, 48000), k = new Desk(c, c.destination), o = c.createOscillator(), g = c.createGain(); k.levels({ master: 1, music: 1, sfx: 1 }); g.gain.value = .05; o.frequency.value = 440; o.connect(g); g.connect(k.sfx); o.start(.1);
  const d = (await c.startRendering()).getChannelData(0);
  return { unity: rms(d, 24000, 44000) / (.05 / Math.SQRT2), delayMs: +((onset(d, 0, 6000, .02) / 48000 - .1) * 1000).toFixed(2) };
}
export async function measureGroove(jitterMs = 4, state: 'groove' | 'double' | 'heartbeat' = 'groove', fps = 60) {
  const keep = LEVELS.drone, wind = LEVELS.wind, room = LEVELS.room; LEVELS.drone = 0; LEVELS.wind = 0; LEVELS.room = 0;                         // hear the sticks alone
  const { buf, notes } = await run({ secs: 13, jitterMs, fps, setup: d => { d.state.beat.drummer = state; } }); LEVELS.drone = keep; LEVELS.wind = wind; LEVELS.room = room;
  const sr = buf.sampleRate, d = highpass(mono(buf), sr, 900), err: number[] = [], all: number[] = [];
  const at = (pos: number) => { const T = pos * 40 / 60 * sr, w = .012 * sr, quiet = peak(d, T - .03 * sr, T - w), loud = peak(d, T - w, T + .02 * sr), th = Math.max(quiet * 1.6, loud * .12); for (let i = Math.floor(T - w); i < T + .02 * sr; i++) if (Math.abs(d[i]) > th) return (i - T) / sr * 1000; return NaN; };
  for (let b = 2; b < 18; b++) if (state !== 'heartbeat' || b % 2 === 0) err.push(+at(b).toFixed(2));
  for (const n of notesBetween(state, 2, 18, .18)) if (n.vel >= .4) all.push(at(n.pos));
  const planned = notes.filter(n => n.pos >= 2).map(n => Math.abs(n.time + .006 - n.pos * 40 / 60) * 1000);
  return { beats: err, worstBeat: Math.max(...err.map(Math.abs)), worstAny: +Math.max(...all.map(Math.abs)).toFixed(2), strokes: all.length, worstPlanned: +Math.max(...planned).toFixed(2), dupes: notes.length - new Set(notes.map(n => n.pos.toFixed(5) + n.stroke)).size };
}
export async function measureStop() {
  const T = 262, { buf } = await run({ secs: 6, script: (t, d) => { if (t === T) d.drummer('stop'); } }), d = mono(buf), sr = buf.sampleRate, s = T / 60;
  const lvl = (ms: number) => dB(peak(d, (s + ms / 1000) * sr, (s + ms / 1000 + .01) * sr)); let last = 0; for (let i = (s * sr) | 0; i < d.length; i++) if (Math.abs(d[i]) > .001) last = i;
  return { beforeDb: dB(rms(d, (s - 1) * sr, s * sr)), at20: lvl(20), at50: lvl(50), at100: lvl(100), at150: lvl(150), at500: lvl(500), msToMinus60: Math.round((last / sr - s) * 1000) };
}
export async function measureDuck() {
  const go = (on: boolean) => run({ secs: 4, settings: { sfx: 0 }, setup: d => { LEVELS.drum = 0; LEVELS.drone = 1; d.state.beat.drummer = 'groove'; }, script: (t, d) => { if (on && t === 150) d.emit({ type: 'perfectDodge', tier: 3, fighter: 0, attacker: 1, x: 0, y: 1, hitstop: 8 }); } });
  const L = [LEVELS.drum, LEVELS.drone], a = await go(false), b = await go(true); [LEVELS.drum, LEVELS.drone] = L;
  const A = mono(a.buf), B = mono(b.buf), sr = 48000, r = (x: number, y: number) => +(dB(rms(B, (2.5 + x) * sr, (2.5 + y) * sr) / rms(A, (2.5 + x) * sr, (2.5 + y) * sr))).toFixed(2);
  return { before: r(-.2, 0), held: r(.04, .15), at200: r(.19, .21), after: r(.45, .8), loud: dB(rms(A, 2 * sr, 3 * sr)) };
}

/** A short duel with everything in it. */
export const DUEL: { secs: number; setup: (d: FakeDuel) => void; script: Script; marks: Record<string, number> } = (() => {
  const M0 = { stare: 240, breath: 300, full: 370, flinch: 420, roar: 426, clash: 440, fight: 470, brk: 1150, fin: 1230, black: 1270, stroke: 1285, hoarding: 1330, drip: 1420, flash: 1450, settle: 1462 };
  return { marks: M0, secs: 28, setup: d => { d.state.phase = 'walk'; d.state.beat.drummer = 'heartbeat'; }, script: (t, d) => {
    const s = d.state, m = M0, me = s.fighters[0], he = s.fighters[1], at = (x: number, f: () => void) => { if (t === m.fight + x) f(); };
    if (s.phase === 'walk' && t % 26 === 0) d.emit({ type: 'step', fighter: 0, x: me.x });
    if (t === m.stare) d.phase('stare'); if (t === m.breath) d.emit({ type: 'opener', step: 'breathStart' }); if (t >= m.breath && t <= m.full) s.opener.breath = (t - m.breath) / (m.full - m.breath);
    if (t === m.full) { d.emit({ type: 'opener', step: 'breathFull' }); d.phase('roar'); } if (t === m.flinch) d.emit({ type: 'opener', step: 'flinch' });
    if (t === m.roar) { s.opener.result = 'perfect'; d.emit({ type: 'opener', step: 'release', result: 'perfect' }, { type: 'roar', fighter: 0, x: 0, opener: true }); } if (t === m.clash) d.phase('clash'); if (t === m.fight) { d.phase('fight'); d.drummer('groove'); }
    const tell = (f: 0 | 1, kind: TellKind, ticks: number) => d.emit({ type: 'tell', fighter: f, kind, ticks });
    at(50, () => tell(0, 'light', 9)); at(55, () => d.swing()); at(59, () => { d.hit(2); }); at(72, () => { tell(0, 'light', 8); d.swing(); }); at(76, () => d.hit(2)); at(90, () => { d.swing(); }); at(94, () => { d.hit(2, false, true); d.emit({ type: 'josh', fighter: 0, pips: 1, gained: true }); });
    at(140, () => tell(1, 'heavy', 22)); at(150, () => d.emit({ type: 'guardUp', fighter: 0 })); at(157, () => d.swing(true, 1, 5)); at(162, () => d.hit(1, true, false, 1));
    at(210, () => tell(1, 'light', 9)); at(215, () => d.swing(false, 1)); at(219, () => { d.emit({ type: 'perfectRok', tier: 3, fighter: 0, attacker: 1, x: 0, y: 1, hitstop: 8 }, { type: 'josh', fighter: 0, pips: 2, gained: true }); });
    at(260, () => { d.emit({ type: 'chargeStart', fighter: 0 }); me.action = 'heavyCharge'; }); if (t > m.fight + 260 && t <= m.fight + 300) me.charge = (t - m.fight - 260) / 40; at(300, () => d.emit({ type: 'chargeFull', fighter: 0 })); at(318, () => { me.action = 'heavy'; tell(0, 'unblockable', 12); }); at(325, () => d.swing(true, 0, 5)); at(330, () => { d.emit({ type: 'guardBreak', attacker: 0, target: 1, x: 0, y: 1 }); d.hit(2, true); d.drummer('double'); });
    at(400, () => tell(1, 'unblockable', 24)); at(414, () => d.emit({ type: 'dodge', fighter: 0, dir: 1 })); at(420, () => d.swing(true, 1, 4)); at(424, () => d.emit({ type: 'perfectDodge', tier: 3, fighter: 0, attacker: 1, x: 0, y: 1, hitstop: 8 }, { type: 'josh', fighter: 0, pips: 3, gained: true }));
    at(480, () => tell(1, 'roar', 14)); at(494, () => d.emit({ type: 'roar', fighter: 1, x: 1, opener: false }));
    for (let i = 0; i < 6; i++) { at(560 + i * 16, () => d.swing(i === 5)); at(564 + i * 16, () => d.hit(i % 3 ? 2 : 1, i === 5, i === 2)); }
    if (t === m.brk - 5) d.swing(true); if (t === m.brk) { d.hit(2, true, true); d.emit({ type: 'dumBreak', tier: 4, fighter: 1, by: 0, x: 0, y: 1, hitstop: 12 }); he.action = 'broken'; d.drummer('stop'); }
    if (t === m.fin) { d.emit({ type: 'finisherStart', fighter: 0, target: 1, weapon: 'gandasa' }); tell(0, 'finisher', 40); } if (t === m.black - 5) d.swing(true, 0, 5);
    if (t === m.black) { s.winner = 0; s.tasveer = { winner: 0, weapon: 'gandasa', seen: 0, variant: 1, beats: { black: 15, stroke: 45, hoarding: 90, drip: 30, flash: 12 } }; d.emit({ type: 'finisherHit', tier: 5, fighter: 0, target: 1, weapon: 'gandasa', x: 0, y: 1 }); d.phase('tasveer'); d.emit({ type: 'tasveer', beat: 'black' }); }
    for (const b of ['stroke', 'hoarding', 'drip', 'flash'] as const) if (t === m[b]) { d.emit({ type: 'tasveer', beat: b }); if (b === 'hoarding') d.drummer('dagga'); } if (t === m.hoarding + 40) d.drummer('stop');
    if (t === m.settle) { d.phase('settle'); d.drummer('groove'); }
  } };
})();
export async function measureDuel() {
  const { buf, notes } = await run({ ...DUEL, jitterMs: 3 }), d = mono(buf), sr = buf.sampleRate, m = DUEL.marks, W = (a: number, b: number) => ({ peak: dB(peak(d, a / 60 * sr, b / 60 * sr)), rms: dB(rms(d, a / 60 * sr, b / 60 * sr)) });
  let last = 0; for (let i = (m.black / 60 * sr) | 0; i < m.stroke / 60 * sr; i++) if (Math.abs(d[i]) > .001) last = i;
  const seg = { walk: W(60, m.stare), stare: W(m.stare + 20, m.breath), breath: W(m.breath + 30, m.full), wait: W(m.full + 20, m.flinch), flinch: W(m.flinch, m.flinch + 6), roar: W(m.roar, m.clash), clash: W(m.clash, m.fight), groove: W(m.fight + 40, m.fight + 260), double: W(m.fight + 340, m.brk - 10), roll: W(m.brk, m.brk + 28), broken: W(m.brk + 30, m.fin), tell: W(m.fin, m.black - 6), black: W(m.black + 3, m.stroke), blackRest: W(m.black + 3, m.stroke - 1), stroke: W(m.stroke + 5, m.hoarding), hoarding: W(m.hoarding, m.drip), settle: W(m.settle + 40, 1680) };
  return { buf, seg, blackMsToSilent: last ? Math.round((last / sr - m.black / 60) * 1000) : 0, peak: peakOf(buf), notes: notes.length };
}
/** Everything at once, at full volume: the limiter must hold. */
export async function measurePile() {
  const { buf } = await run({ secs: 4, script: (t, d) => { if (t >= 60 && t < 180 && t % 6 === 0) { d.hit(2, true, true); d.hit(2, true, true, 1); d.emit({ type: 'perfectRok', tier: 3, fighter: 0, attacker: 1, x: 0, y: 1, hitstop: 8 }, { type: 'dumBreak', tier: 4, fighter: 1, by: 0, x: 0, y: 1, hitstop: 12 }, { type: 'roar', fighter: 1, x: 0, opener: true }); } } });
  return { peak: peakOf(buf), rmsDb: dB(rms(mono(buf), 48000, 3 * 48000)) };
}
export async function measureEventOnset() {                       // through the whole engine, limiter and all
  const out: Record<string, number> = {};
  for (const [k, e] of Object.entries({ cut: { type: 'hit', tier: 2 }, knock: { type: 'hit', tier: 1 }, clang: { type: 'perfectRok', tier: 3 } })) {
    let asked = 0; const { buf } = await run({ secs: 2, settings: { music: 0 }, setup: d => { d.state.phase = 'tasveer'; d.state.beat.drummer = 'stop'; }, script: (t, d) => { if (t === 60) d.emit({ ...e, attacker: 0, fighter: 0, target: 1, move: 'x', weapon: 'gandasa', x: 0, y: 1, onBeat: false, dum: 1, heavy: false, hitstop: 0 } as GameEvent); } });
    asked = Math.ceil(1 * 60 / 60 * 48000 / 128) * 128 / 48000 + .002 + .006; out[k] = +((onset(mono(buf), .98 * 48000, 1.04 * 48000) / 48000 - asked) * 1000).toFixed(2);
  }
  return out;
}
export async function measurePause() {
  const { buf, notes } = await run({ secs: 7, paused: t => t > 2 && t < 4, setup: () => {} }), d = mono(buf), sr = 48000; const after = notes.filter(n => n.time > 4), rate = after.map(n => (n.time + .006 - n.pos * 40 / 60) * 1000);
  const skip = await run({ secs: 8, skip: t => t > 3 && t < 3.5, setup: () => {} });
  return { pausedDb: dB(peak(d, 2.25 * sr, 4 * sr)), resumedDb: dB(rms(d, 4.8 * sr, 6.8 * sr)), offsetMsSpread: +(Math.max(...rate) - Math.min(...rate)).toFixed(2), planned: after.length, dupes: skip.notes.length - new Set(skip.notes.map(n => n.pos.toFixed(5) + n.stroke)).size, dropErr: +Math.max(...skip.notes.filter(n => n.time > 3.6).map(n => Math.abs(n.time + .006 - n.pos * 2 / 3) * 1000)).toFixed(2) };
}
export async function measureChange() {                           // groove to double at tick 250: lands on the beat at 280, no doubled strokes
  const { notes } = await run({ secs: 7, jitterMs: 3, script: (t, d) => { if (t === 276) d.drummer('double'); } }); const n = notes.filter(x => x.pos >= 6 && x.pos < 8).map(x => +x.pos.toFixed(3) + x.stroke[0]);
  return n.join(' ');
}
export function wav(b: AudioBuffer): string {
  const n = b.length, c = b.numberOfChannels, v = new DataView(new ArrayBuffer(44 + n * c * 2)), S = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  S(0, 'RIFF'); v.setUint32(4, 36 + n * c * 2, true); S(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, c, true); v.setUint32(24, b.sampleRate, true); v.setUint32(28, b.sampleRate * c * 2, true); v.setUint16(32, c * 2, true); v.setUint16(34, 16, true); S(36, 'data'); v.setUint32(40, n * c * 2, true);
  const d = Array.from({ length: c }, (_, i) => b.getChannelData(i)); for (let i = 0, o = 44; i < n; i++) for (let k = 0; k < c; k++, o += 2) v.setInt16(o, Math.max(-1, Math.min(1, d[k][i])) * 32767, true);
  let s = ''; const u = new Uint8Array(v.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s);
}
/** Every sound one after another, for a person to listen through. */
export async function catalogue(): Promise<{ buf: AudioBuffer; order: string[] }> {
  const names = Object.keys(SOUNDS), gap = 1.7, sr = 48000, c = new OfflineAudioContext(2, names.length * gap * sr + sr, sr), k = new Desk(c, c.destination); k.levels({ master: 1, music: 1, sfx: 1 });
  names.forEach((n, i) => SOUNDS[n](c, k.sfx, .1 + i * gap, rng(i + 5))); return { buf: await c.startRendering(), order: names.map((n, i) => (i * gap + .1).toFixed(1) + 's ' + n) };
}
export async function drumTour() {
  return (await run({ secs: 27, setup: d => { d.state.beat.drummer = 'heartbeat'; }, script: (t, d) => { if (t === 310) d.drummer('groove'); if (t === 950) d.drummer('double'); if (t === 1270) d.drummer('stop'); if (t === 1330) d.drummer('dagga'); if (t === 1420) { d.phase('settle'); d.drummer('groove'); } } })).buf;
}
/** A stroke taken back before it sounds must leave nothing behind, and one cut short must not click. */
export async function measureCancel() {
  const go = async (at: number) => { const c = new OfflineAudioContext(1, 48000, 48000), v = [dagga(c, c.destination, .3), tili(c, c.destination, .3), chimta(c, c.destination, .3)]; void c.suspend(.2).then(() => { for (const x of v) x.stop(at); void c.resume(); }); return (await c.startRendering()).getChannelData(0); };
  const gone = await go(.2), cut = await go(.34); return { cancelled: peak(gone), cutTail: peak(cut, .365 * 48000) };
}
/** The crack on its own: level of 2-5 kHz in the first 20 ms against the body's 55-125 Hz, both in dB. */
export async function measureLayers() {
  const out: Record<string, unknown> = {};
  for (const n of ['hit 1 blocked', 'hit 2 clean', 'hit 2 heavy', 'perfect Rok']) {
    const src = await single(SOUNDS[n]), f = async (lo: number, hi: number) => { const c = new OfflineAudioContext(1, src.length, src.sampleRate), s = c.createBufferSource(); s.buffer = src; let k: AudioNode = s; for (const [t, hz] of [['highpass', lo], ['lowpass', hi], ['highpass', lo], ['lowpass', hi]] as const) { const b = c.createBiquadFilter(); b.type = t; b.frequency.value = hz; k = k.connect(b); } k.connect(c.destination); s.start(); return (await c.startRendering()).getChannelData(0); };
    const c = await f(2000, 5000), b = await f(55, 125); out[n] = { crack: dB(peak(c, 4800, 5760)), crackAfter60ms: dB(peak(c, 7680, 9600)), body: dB(peak(b)) };
  }
  return out;
}
export async function speed() { const t = performance.now(); await run({ ...DUEL }); return { realtimeFactor: +(DUEL.secs * 1000 / (performance.now() - t)).toFixed(1) }; }
