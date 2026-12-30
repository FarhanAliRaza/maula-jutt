import type { ActionId, ArenaId, DuelPhase, DuelState, FighterId, FighterState, FrameInfo, OpenerResult, Renderer, TrailPoint } from '../src/core/contracts';
import { arenaDef } from '../src/core/arenas';
import { loadArt } from '../src/core/art';
import { DEFAULT_SETTINGS } from '../src/core/settings';
import { createCine, filmCard, type CardKind } from '../src/cine';
import { createRig } from '../src/rig';

/* Scrub every cinematic by hand.
     ?phase=walk|stare|roar|clash|tasveer|settle|over   &t=<phaseTick>   &play=1   &arena=field_dawn
     &trail=cleave|overhead|short|empty|flick|rise|drag   &variant=3   &won=1 (the rival)   &seen=1 (shortened)   &calm=1
     &breath=.6   &flinch=<ticks since>   &result=perfect|good|early|late   &since=<ticks since release>
     ?card=interval|end&t=<ticks>                                                                             */
const Q = new URLSearchParams(location.search), num = (k: string, d: number) => (Q.has(k) ? Number(Q.get(k)) : d);
const canvas = document.getElementById('c') as HTMLCanvasElement; canvas.width = num('w', 1920); canvas.height = canvas.width * 9 / 16;
const g = canvas.getContext('2d', { alpha: false })!, A = arenaDef((Q.get('arena') as ArenaId) || 'field_dusk'), rig = createRig();

type Fake = 'cleave' | 'overhead' | 'short' | 'empty' | 'flick' | 'rise' | 'drag';
/** Swings as the renderer would leave them: a slow wind-up, the cut, the freeze, a little shake on all of it. */
function fakeTrail(kind: Fake, face: 1 | -1): TrailPoint[] {
  const out: TrailPoint[] = []; let tick = 0; if (kind === 'empty') return out;
  const put = (a: number, R: number) => out.push({ x: (face > 0 ? 270 : 370) + face * Math.cos(a) * R + Math.sin(tick * 2.1) * .8, y: 230 + Math.sin(a) * R, tick: tick++ });
  const [from, to, ticks, R] = ({ drag: [-2.5, .5, 6, 108], cleave: [-2.2, .75, 8, 104], overhead: [-2.9, .5, 10, 112], short: [-.4, .1, 3, 40], flick: [-2.3, .6, 2, 104], rise: [2.2, -.9, 9, 104], empty: [0, 0, 0, 0] } as const)[kind];
  for (let i = 0; i < 44; i++) put(from + .5 - .5 * Math.min(1, i / 36), R * (.9 + i * .002));
  for (let i = 1; i <= ticks; i++) put(from + (to - from) * Math.pow(i / ticks, .85), R * (1 + .16 * Math.sin(i / ticks * 3)));
  for (let i = 0; i < 14; i++) out.push({ ...out[out.length - 1], tick: tick++ });
  if (kind === 'drag') { const l = out[out.length - 1]; for (let i = 1; i <= 16; i++) out.push({ x: l.x - face * i * 24, y: 326 - Math.max(0, i - 12) * 14, tick: (tick += .3) }); }      // as the real finisher does: the blade comes back along the ground
  return out;
}

const J: ReturnType<Renderer['joints']>[] = [null, null];
let back: HTMLImageElement | null = null, front: HTMLImageElement | null = null;
const renderer: Renderer = {
  async load() { back = await loadArt(A.back); front = A.front ? await loadArt(A.front) : null; },
  draw(c, f) { if (back) c.drawImage(back, 0, 0, 640, 360); for (const m of f.state.fighters) J[m.id] = rig.draw(c, { x: A.centreX + m.x * A.pxPerM, ground: A.groundY, scale: A.pxPerM, facing: m.facing, pose: rig.poseFor(m, f.time), weapon: m.weapon, look: A.looks[m.id], mode: 'paint', light: A.light, rim: A.rim, shadow: A.shadow, time: f.time }); if (front) c.drawImage(front, 0, 0, 640, 360); },
  camera: () => ({ x: 0, y: 0, zoom: 1, shakeX: 0, shakeY: 0, tilt: 0 }), project: (x, y) => [A.centreX + x * A.pxPerM, A.groundY - y * A.pxPerM],
  joints: id => J[id], trail: id => fakeTrail((Q.get('trail') as Fake) || 'cleave', id === 0 ? 1 : -1),
  post: () => ({ drain: 0, flash: 0, invert: 0, aberration: 0, vignette: 0, grain: 0, bloom: 0, time: 0 }),
};
const cine = createCine({ rig, renderer, arena: A });
const man = (id: FighterId, x: number, action: ActionId, stageT = 0): FighterState => ({ id, x, y: 0, vx: 0, facing: id ? -1 : 1, weapon: 'gandasa', action, actionTick: 20, stage: 'none', stageT, moveId: null, combo: 0, charge: 0, dum: 100, dumMax: 100, josh: 0, invulnerable: false, guarding: false, perfectWindow: false, hitTick: -1, tell: null });

const winner: FighterId = Q.has('won') ? 1 : 0, half = Q.has('seen') ? .5 : 1, beats = { black: 15, stroke: Math.round(45 * half), hoarding: Math.round(90 * half), drip: 30, flash: 12 };
function stateAt(phase: DuelPhase, t: number, o: { result: OpenerResult; breath: number; flinch: number }): DuelState {
  const tick = 1000 + t, late = phase === 'settle' || phase === 'over', acts: [ActionId, ActionId] = late ? (winner ? ['down', 'victory'] : ['victory', 'down']) : phase === 'walk' ? ['opener_walk', 'idle'] : phase === 'clash' ? ['opener_clash', 'opener_clash'] : ['idle', 'idle'];
  const xs = phase === 'walk' ? [-3.4 + t * .012, 2.8] : phase === 'clash' ? [-1.6 + Math.min(1, t / 12) * .8, 1.6 - Math.min(1, t / 12) * .8] : [-1, 1];
  return { tick, phase, phaseTick: t, fighters: [man(0, xs[0], acts[0], late ? 1 : t / 40 % 1), man(1, xs[1], acts[1], 1)], hitstop: 0, slowmo: 0, beat: { ticksPerBeat: 40, originTick: 0, index: 0, phase: 0, onBeat: false, drummer: 'groove' },
    opener: { breath: o.breath, flinchTick: o.flinch < -500 ? -1 : tick - o.flinch, result: o.result }, tasveer: phase === 'tasveer' || late ? { winner, weapon: 'gandasa', seen: 0, variant: num('variant', 1), beats } : null, winner: late ? winner : null,
    stats: { ticks: 0, hitsLanded: [0, 0], hitsBlocked: [0, 0], perfectRoks: [0, 0], perfectDodges: [0, 0], onBeatHits: [0, 0], playerHitDuring: {}, playerHitBy: {} }, arena: A.id };
}
const settings = { ...DEFAULT_SETTINGS, reduceFlashes: Q.has('calm'), arena: A.id };
function show(state: DuelState, time: number) {
  const f: FrameInfo = { state, events: [], time, dt: 1 / 60, paused: false, settings }; g.setTransform(canvas.width / 640, 0, 0, canvas.width / 640, 0, 0); g.globalAlpha = 1;
  if (!cine.covers(f)) renderer.draw(g, f); cine.draw(g, f);
  const p = cine.post(f); if (p.flash) { g.fillStyle = `rgba(255,255,255,${p.flash})`; g.fillRect(0, 0, 640, 360); }
}

/** The whole film on a loop, with the opener's answer chosen in the URL. */
const REEL: [DuelPhase, number][] = [['walk', 200], ['stare', 170], ['roar', 100], ['clash', 30], ['tasveer', beats.black + beats.stroke + beats.hoarding + 42], ['settle', 150]];
function reel(n: number): DuelState {
  const only = Q.get('phase'), list = only ? REEL.filter(r => r[0] === only) : REEL; let t = n % list.reduce((a, r) => a + r[1], 0);
  for (const [phase, len] of list) { if (t < len) return stateAt(phase, t, { breath: phase === 'stare' ? Math.max(0, Math.min(1, (t - 95) / 70)) : 1, flinch: phase === 'roar' ? t - 44 : -999, result: phase === 'clash' || (phase === 'roar' && t >= 58) ? (Q.get('result') as OpenerResult) || 'perfect' : null }); t -= len; }
  return stateAt('walk', 0, { breath: 0, flinch: -999, result: null });
}
declare global { interface Window { done?: number; cineTimes?: number[] } }
renderer.load(A).catch(e => console.error(e)).then(() => document.fonts.ready).then(() => {
  document.body.classList.toggle('bare', !Q.has('play'));
  if (Q.has('card')) { g.setTransform(canvas.width / 640, 0, 0, canvas.width / 640, 0, 0); filmCard(g, (Q.get('card') === 'end' ? 'the end' : 'interval') as CardKind, num('t', 90) / 60); window.done = 1; return; }
  if (Q.has('grid')) {                                     // ?grid=16&from=0: the same beat for many variants, on one sheet
    const n = num('grid', 16), side = Math.ceil(Math.sqrt(n)), cell = document.createElement('canvas'); cell.width = canvas.width / side; cell.height = canvas.height / side; const c = cell.getContext('2d')!, k = cell.width / 640;
    for (let i = 0; i < n; i++) { const one = createCine({ rig, renderer, arena: A }); for (const t of [0, num('t', 130)]) { const st = stateAt('tasveer', t, { breath: 1, flinch: -999, result: null }); st.tasveer!.variant = num('from', 0) + i; c.setTransform(k, 0, 0, k, 0, 0); one.draw(c, { state: st, events: [], time: 0, dt: 1 / 60, paused: false, settings }); } g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(cell, (i % side) * cell.width, Math.floor(i / side) * cell.height); }
    window.done = 1; return;
  }
  if (Q.has('play')) {
    const bar = document.getElementById('bar')!, out = document.createElement('span'); bar.append(out); let n = 0; const times: number[] = window.cineTimes = [];
    const step = () => { const s = reel(n), t0 = performance.now(); show(s, n / 60); times.push(performance.now() - t0); out.textContent = `${s.phase} ${s.phaseTick}  ${times[times.length - 1].toFixed(1)} ms`; n++; if (n < num('stop', 1e9)) requestAnimationFrame(step); else window.done = 1; }; step(); return;
  }
  const phase = (Q.get('phase') as DuelPhase) || 'tasveer', t = num('t', 100), o = { breath: num('breath', phase === 'stare' ? 0 : 1), flinch: num('flinch', -999), result: (Q.get('result') as OpenerResult) || null };
  if (phase === 'tasveer') show(stateAt(phase, 0, o), 0);
  if (o.result && phase === 'roar') show(stateAt(phase, Math.max(0, t - num('since', 20)), o), t / 60);        // so that it sees the release
  show(stateAt(phase, t, o), t / 60); window.done = 1;
});
