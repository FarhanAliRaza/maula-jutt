/* Test page for the picture. A small director stands in for the sim: it walks the fighters, plays an attack and fires
   the events of each tier on known ticks.
     ?fx=<scene>&at=<ticks after the key moment>   draw up to that tick and stop (window.__ready), for screenshots
     ?fx=<scene>&play                              loop it live
     &arena= &reduce &shake= &gap= &nopost &clean  options
     ?bench=<frames>                               time draw + present (window.__bench) */
import type { ActionId, ArenaId, DuelState, FighterState, FrameInfo, GameEvent, Settings, Stage } from '../src/core/contracts';
import { arenaDef } from '../src/core/arenas';
import { DEFAULT_SETTINGS } from '../src/core/settings';
import { createStage } from '../src/core/stage';
import { createRig } from '../src/rig';
import { createPostPass, createRenderer } from '../src/render';

const Q = new URLSearchParams(location.search), arena = arenaDef((Q.get('arena') as ArenaId) || 'field_dusk');
const settings: Settings = { ...DEFAULT_SETTINGS, reduceFlashes: Q.has('reduce'), shake: Number(Q.get('shake') ?? 1) };
const stage = createStage(document.getElementById('game')!), rig = createRig(), renderer = createRenderer({ rig }), pass = createPostPass(stage.view);
if (Q.has('nopost')) stage.direct(true); else stage.direct(!pass.ok);
pass.resize(stage.view.width, stage.view.height);

const fighter = (id: 0 | 1, x: number): FighterState => ({ id, x, y: 0, vx: 0, facing: id ? -1 : 1, weapon: 'gandasa', action: 'idle', actionTick: 0, stage: 'none', stageT: 0, moveId: null, combo: 0, charge: 0, dum: 100, dumMax: 100, josh: 1, invulnerable: false, guarding: false, perfectWindow: false, hitTick: -1, tell: null });
const mk = (gap: number): DuelState => ({ tick: 0, phase: 'fight', phaseTick: 0, fighters: [fighter(0, -gap / 2 - .1), fighter(1, gap / 2 - .1)], hitstop: 0, slowmo: 0, beat: { ticksPerBeat: 40, originTick: 0, index: 0, phase: 0, onBeat: false, drummer: 'groove' }, opener: { breath: 0, flinchTick: -1, result: null }, tasveer: null, winner: null, stats: { ticks: 0, hitsLanded: [0, 0], hitsBlocked: [0, 0], perfectRoks: [0, 0], perfectDodges: [0, 0], onBeatHits: [0, 0], playerHitDuring: {}, playerHitBy: {} }, arena: arena.id });

const act = (f: FighterState, a: ActionId, stage: Stage = 'none', len = 60) => { if (f.action !== a || f.stage !== stage) { if (f.action !== a || stage === 'none') f.actionTick = 0; f.action = a; f.stage = stage; N.set(f, 0); L.set(f, len); f.stageT = 0; f.tell = null; } };
const L = new Map<FighterState, number>(), N = new Map<FighterState, number>();        // length of the stage, and ticks into it
const hop = (f: FighterState) => { f.actionTick++; N.set(f, (N.get(f) || 0) + 1); f.stageT = Math.min(1, N.get(f)! / (L.get(f) || 60)); };

type Scene = { gap: number; key: number; end: number; phase?: DuelState['phase']; step(s: DuelState, t: number, ev: GameEvent[]): void };
const atk = (kind: 'light1' | 'light2' | 'light3' | 'heavy', who: 0 | 1, start: number, su: number, onHit: (s: DuelState, ev: GameEvent[], x: number) => void) => (s: DuelState, t: number, ev: GameEvent[]) => {
  const a = s.fighters[who], heavy = kind === 'heavy';
  if (t === start) { act(a, kind, 'startup', su); a.tell = heavy ? 'heavy' : 'light'; ev.push({ type: 'tell', fighter: who, kind: a.tell, ticks: su }); }
  if (t === start + su - 4) ev.push({ type: 'whoosh', fighter: who, move: kind, weapon: 'gandasa', heavy, lead: 4 });
  if (t === start + su) { act(a, kind, 'active', 3); onHit(s, ev, (s.fighters[0].x + s.fighters[1].x) / 2 + a.facing * .25); }
  if (a.action === kind && a.stage === 'active' && N.get(a)! >= 3) act(a, kind, 'recovery', 22);
  if (a.action === kind && a.stage === 'recovery' && N.get(a)! >= 22) act(a, 'idle');
};
const hit = (tier: 1 | 2, heavy: boolean, onBeat: boolean, who: 0 | 1 = 0) => (s: DuelState, ev: GameEvent[], x: number) => {
  const q = s.fighters[who ? 0 : 1]; act(q, tier === 1 ? 'guardHit' : 'hit', 'none', tier === 1 ? 12 : 24); q.vx = (who ? -1 : 1) * (tier === 1 ? .012 : .03); s.hitstop = tier === 1 ? 2 : heavy ? 8 : 5;
  ev.push({ type: 'hit', tier, attacker: who, target: who ? 0 : 1, move: 'x', weapon: 'gandasa', x, y: 1.25, onBeat, dum: 20, heavy, hitstop: s.hitstop });
};
const SCENES: Record<string, Scene> = {
  idle: { gap: 3.2, key: 40, end: 200, step() {} },
  wide: { gap: 6.6, key: 40, end: 200, step() {} },
  walk: { gap: 6, key: 30, end: 120, step(s, t, ev) { const p = s.fighters[0]; act(p, 'walk', 'none', 40); p.vx = .022; if (t % 20 === 0) ev.push({ type: 'step', fighter: 0, x: p.x }); } },
  tier1: { gap: 1.5, key: 30, end: 90, step(s, t, ev) { const q = s.fighters[1]; if (t === 5) { act(q, 'guard'); q.guarding = true; } atk('light1', 0, 21, 9, hit(1, false, false))(s, t, ev); } },
  tier2: { gap: 1.5, key: 30, end: 90, step: atk('light1', 0, 21, 9, hit(2, false, false)) },
  light2: { gap: 1.5, key: 30, end: 90, step: atk('light2', 0, 22, 8, hit(2, false, false)) },
  rival: { gap: 1.5, key: 40, end: 90, step: atk('heavy', 1, 18, 22, hit(2, true, false, 1)) },
  whiff: { gap: 3.2, key: 30, end: 90, step: atk('light3', 0, 18, 12, () => {}) },
  beat: { gap: 1.5, key: 40, end: 90, step: atk('light2', 0, 32, 8, hit(2, false, true)) },
  heavy: { gap: 1.6, key: 45, end: 110, step: atk('heavy', 0, 23, 22, hit(2, true, false)) },
  charge: { gap: 2.4, key: 70, end: 120, step(s, t, ev) { const p = s.fighters[0]; if (t === 10) { act(p, 'heavyCharge', 'startup', 60); p.tell = 'heavy'; ev.push({ type: 'chargeStart', fighter: 0 }); } if (t > 10) p.charge = Math.min(1, (t - 10) / 60); if (t > 40) p.tell = 'unblockable'; if (t === 70) ev.push({ type: 'chargeFull', fighter: 0 }); } },
  tellheavy: { gap: 2, key: 40, end: 80, step: atk('heavy', 1, 20, 22, () => {}) },
  telllight: { gap: 2, key: 30, end: 80, step: atk('light1', 1, 21, 12, () => {}) },
  tellub: { gap: 2, key: 40, end: 80, step(s, t, ev) { atk('heavy', 1, 20, 22, () => {})(s, t, ev); if (s.fighters[1].tell) s.fighters[1].tell = 'unblockable'; } },
  tellroar: { gap: 2, key: 20, end: 80, step(s, t) { const q = s.fighters[1]; if (t === 12) { act(q, 'roar', 'startup', 10); q.tell = 'roar'; } } },
  tellfin: { gap: 1.6, key: 50, end: 90, step(s, t) { const p = s.fighters[0], q = s.fighters[1]; if (t === 10) { act(p, 'broken', 'none', 150); act(q, 'finisher', 'startup', 40); q.tell = 'finisher'; } } },
  rok: { gap: 1.5, key: 40, end: 130, step(s, t, ev) { const p = s.fighters[0]; if (t === 34) act(p, 'guard', 'none', 10); atk('light1', 1, 31, 9, (s, ev, x) => { act(p, 'parry', 'none', 24); act(s.fighters[1], 'parried', 'none', 34); s.fighters[1].vx = .02; s.hitstop = 8; s.slowmo = 20; ev.push({ type: 'perfectRok', tier: 3, fighter: 0, attacker: 1, x, y: 1.4, hitstop: 8 }); })(s, t, ev); } },
  dodge: { gap: 1.5, key: 40, end: 130, step(s, t, ev) { const p = s.fighters[0]; if (t === 34) { act(p, 'dodge', 'none', 22); p.vx = -.075; ev.push({ type: 'dodge', fighter: 0, dir: -1 }); } if (t === 52) act(p, 'idle'); atk('heavy', 1, 18, 22, (s, ev, x) => { s.hitstop = 6; s.slowmo = 24; ev.push({ type: 'perfectDodge', tier: 3, fighter: 0, attacker: 1, x: x - .3, y: 1.1, hitstop: 6 }); })(s, t, ev); } },
  guardbreak: { gap: 1.6, key: 45, end: 110, step(s, t, ev) { const q = s.fighters[1]; if (t === 5) act(q, 'guard'); atk('heavy', 0, 23, 22, (s, ev, x) => { hit(2, true, false)(s, ev, x); act(q, 'stagger', 'none', 40); ev.push({ type: 'guardBreak', attacker: 0, target: 1, x, y: 1.25 }); })(s, t, ev); } },
  break: { gap: 1.6, key: 45, end: 220, step(s, t, ev) { const q = s.fighters[1]; atk('heavy', 0, 23, 22, (s, ev, x) => { hit(2, true, false)(s, ev, x); act(q, 'broken', 'none', 150); s.hitstop = 12; s.beat.drummer = 'stop'; ev.push({ type: 'dumBreak', tier: 4, fighter: 1, by: 0, x, y: 1.3, hitstop: 12 }); })(s, t, ev); if (t === 190) { act(q, 'idle'); s.beat.drummer = 'groove'; ev.push({ type: 'dumRecover', fighter: 1, how: 'time' }); } } },
  roar: { gap: 2.4, key: 30, end: 100, step(s, t, ev) { const p = s.fighters[0]; if (t === 22) { act(p, 'roar', 'startup', 8); p.tell = 'roar'; } if (t === 30) { act(p, 'roar', 'active', 6); act(s.fighters[1], 'stagger', 'none', 40); s.fighters[1].vx = .02; ev.push({ type: 'roar', fighter: 0, x: p.x, opener: false }); } if (t === 38) act(p, 'roar', 'recovery', 20); if (t === 58) act(p, 'idle'); } },
  finisher: { gap: 1.6, key: 80, end: 100, step(s, t) { const p = s.fighters[0], q = s.fighters[1]; if (t === 10) act(q, 'broken', 'none', 150); if (t === 30) { act(p, 'finisher', 'startup', 40); p.tell = 'finisher'; act(q, 'executed', 'none', 60); } if (t === 70) act(p, 'finisher', 'active', 6); } },
  stare: { gap: 3.4, key: 90, end: 240, phase: 'stare', step(s) { s.beat.drummer = 'heartbeat'; } },
  settle: { gap: 1.6, key: 10, end: 170, step(s, t, ev) { if (t === 1) { act(s.fighters[0], 'victory', 'none', 80); act(s.fighters[1], 'down', 'none', 60); } if (t === 10) { s.phase = 'settle'; s.phaseTick = 0; s.winner = 0; ev.push({ type: 'phase', phase: 'settle', from: 'tasveer' }); } } },
};

/* The rival's blocked and clean blows on the player, with the longer wind-ups he really has. */
SCENES.block = { gap: 1.4, key: 40, end: 90, step(s, t, ev) { const p = s.fighters[0]; if (t === 5) { act(p, 'guard'); p.guarding = true; } atk('light1', 1, 18, 22, hit(1, false, false, 1))(s, t, ev); } };
SCENES.blockheavy = { gap: 1.4, key: 50, end: 90, step(s, t, ev) { const p = s.fighters[0]; if (t === 5) { act(p, 'guard'); p.guarding = true; } atk('heavy', 1, 10, 40, hit(1, true, false, 1))(s, t, ev); } };
SCENES.taken = { gap: 1.4, key: 40, end: 90, step: atk('light1', 1, 18, 22, hit(2, false, false, 1)) };
const name = Q.get('fx') || 'idle', scene = SCENES[name], STEP = 1 / 60; let s = mk(Number(Q.get('gap')) || scene.gap), t = 0, T = 0;
if (scene.phase) s.phase = scene.phase;
const events: GameEvent[] = [];
function tick() {
  s.tick++; s.phaseTick++; s.beat.phase = (s.tick % 40) / 40; events.length = 0;
  if (s.hitstop > 0) { s.hitstop--; return; }
  if (s.slowmo > 0) { s.slowmo--; if (s.slowmo % 2) return; }
  t++; for (const f of s.fighters) { hop(f); f.x += f.vx; f.vx *= .93; if ((f.action === 'hit' && f.actionTick > 24) || (f.action === 'parried' && f.actionTick > 34) || (f.action === 'guardHit' && f.actionTick > 12) || (f.action === 'stagger' && f.actionTick > 40)) act(f, 'idle'); }
  scene.step(s, t, events);
}
function frame(dt: number) {
  T += dt; const f: FrameInfo = { state: s, events, time: T, dt, paused: false, settings };
  stage.begin(); renderer.draw(stage.sceneCtx, f); if (pass.ok && !Q.has('nopost')) pass.present(stage.scene, renderer.post());
}
document.getElementById('menu')!.innerHTML = Q.has('at') || Q.has('bench') || Q.has('clean') ? '' : Object.keys(SCENES).map(k => `<a href="?fx=${k}&play&arena=${arena.id}">${k}</a>`).join('');
if (Q.has('at') || Q.has('bench') || Q.has('scrub')) document.getElementById('menu')!.remove();
await renderer.load(arena);
Object.assign(window as any, { __r: renderer, __s: () => s });
/** Wind the rival up to `k` of a start-up of the usual length (as the sim counts it) and draw. k > 1 is the contact tick. */
(window as any).__scrub = (kind: string, k: number, gap = 1.5, who: 0 | 1 = 1) => {
  s = mk(gap); const n = kind === 'heavy' || kind === 'finisher' ? 40 : kind === 'light' ? 22 : kind === 'roar' ? 16 : 24, f = s.fighters[who], foe = s.fighters[who ? 0 : 1];
  if (kind === 'finisher') act(foe, 'broken', 'none', 150);
  events.length = 0; for (let i = 0; i < 30; i++) { s.tick++; hop(f); hop(foe); frame(STEP); }
  f.action = kind === 'light' ? 'light1' : kind === 'unblockable' ? 'heavy' : kind as ActionId; f.stage = 'startup'; f.tell = kind as FighterState['tell']; f.actionTick = -1;
  const upto = Math.max(0, Math.round(k * n) - 1);
  for (let i = 0; i <= upto; i++) { s.tick++; hop(foe); f.actionTick = i; f.stageT = (i + 1) / n; if (i >= n) { f.stage = 'active'; f.stageT = .33; f.tell = null; } frame(STEP); }
};
if (Q.has('scrub')) { (window as any).__ready = true; } else if (Q.has('at')) {
  // counted in real ticks after the key moment, so hit stop is part of it
  const at = Number(Q.get('at')); let after = -1; if (at < 0) { while (t < scene.key + at) { tick(); frame(STEP); } }
  else while (after < at) { tick(); if (t >= scene.key) after++; frame(STEP); }
  (window as any).__ready = true;
} else if (Q.has('bench')) {
  const n = Number(Q.get('bench')) || 240, gl = stage.view.getContext('webgl2'), px = new Uint8Array(4); let draw = 0, up = 0, worst = 0;
  for (let i = 0; i < 20; i++) { tick(); frame(STEP); await new Promise(requestAnimationFrame); }
  for (let i = 0; i < n; i++) {
    tick(); if (t > scene.end) { s = mk(scene.gap); t = 0; }
    const f: FrameInfo = { state: s, events, time: T += STEP, dt: STEP, paused: false, settings }; const a = performance.now(); stage.begin(); renderer.draw(stage.sceneCtx, f); const b = performance.now(); pass.present(stage.scene, renderer.post());
    if (Q.has('sync')) gl?.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);        // wait for the card, so the figure is the whole cost
    const c = performance.now(); draw += b - a; up += c - b; worst = Math.max(worst, c - a); await new Promise(requestAnimationFrame);
  }
  (window as any).__bench = { w: stage.scene.width, draw: +(draw / n).toFixed(2), present: +(up / n).toFixed(2), worst: +worst.toFixed(1) };
} else {
  let last = performance.now(), acc = 0;
  const loop = (now: number) => { requestAnimationFrame(loop); if (stage.fit()) pass.resize(stage.view.width, stage.view.height); acc += Math.min(.1, (now - last) / 1000); const dt = Math.min(.1, (now - last) / 1000); last = now; const all: GameEvent[] = []; while (acc >= STEP) { tick(); all.push(...events); acc -= STEP; if (t > scene.end) { s = mk(scene.gap); if (scene.phase) s.phase = scene.phase; t = 0; } } events.length = 0; events.push(...all); frame(dt); events.length = 0; };
  requestAnimationFrame(loop);
}
export {};
