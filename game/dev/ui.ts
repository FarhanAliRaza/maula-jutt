/* The interface over a still picture. ?screen= any Screen, ?hud= one of SITUATIONS, ?lang= ?device= ?lab ?d=easy|normal|hard ?streak=n (losses so far) ?stats=win|loss|noblock|none */
import type { ActionId, AppActions, AppState, Difficulty, DuelState, FighterState, FrameInfo, GameEvent, Lang, Screen, Vec2 } from '../src/core/contracts';
import { arenaDef } from '../src/core/arenas';
import { loadArt } from '../src/core/art';
import { DEFAULT_SETTINGS } from '../src/core/settings';
import { createStage } from '../src/core/stage';
import { tuning } from '../src/core/tuning';
import { createInput } from '../src/input';
import { createUi } from '../src/ui';

const Q = new URLSearchParams(location.search), arena = arenaDef('field_dusk');
localStorage.removeItem('lalkara.hints.v1'); if (!Q.has('asked')) localStorage.removeItem('lalkara.hints.asked.v1');
if (!Q.has('lesson')) localStorage.setItem('lalkara.moves.v1', '1'); else localStorage.removeItem('lalkara.moves.v1');
tuning('sim.dum', { max: 100, rivalMax: 130, regenPerSec: 6, regenDelay: 90 }); tuning('sim.josh', { hit: .34, perfect: 1 }); tuning('render.shake', { decay: 1.6, max: 9, tilt: .035 });

for (const [d, k] of [['easy', .6], ['normal', 1], ['hard', 1.4]] as const) tuning('sim.difficulty.' + d, { startup: 2 - k * .5, perfectTicks: Math.round(12 / k), rivalDum: 130 * k, reaction: 22 / k });
const level = (Q.get('d') ?? 'normal') as Difficulty;

const fighter = (id: 0 | 1, o: Partial<FighterState> = {}): FighterState => ({ id, x: id ? .9 : -.7, y: 0, vx: 0, facing: id ? -1 : 1, weapon: 'gandasa', action: 'idle', actionTick: 0, stage: 'none', stageT: 0, moveId: null, combo: 0, charge: 0, dum: id ? 130 : 100, dumMax: id ? 130 : 100, josh: 0, invulnerable: false, guarding: false, perfectWindow: false, hitTick: -1, tell: null, ...o });
const state: DuelState = {
  tick: 0, phase: 'fight', phaseTick: 0, fighters: [fighter(0), fighter(1)], hitstop: 0, slowmo: 0,
  beat: { ticksPerBeat: 40, originTick: 0, index: 0, phase: 0, onBeat: false, drummer: 'groove' },
  opener: { breath: 0, flinchTick: -1, result: null }, tasveer: null, winner: null, arena: 'field_dusk', difficulty: level,
  stats: { ticks: 4270, hitsLanded: [7, 9], hitsBlocked: [2, 3], perfectRoks: [0, 1], perfectDodges: [1, 0], onBeatHits: [3, 2], playerHitDuring: { attackStartup: 4, attackRecovery: 2 }, playerHitBy: { heavy: 5, light: 3 } },
};
const [me, him] = state.fighters; let evs: GameEvent[] = [];
const act = (f: FighterState, a: ActionId, stage: FighterState['stage'] = 'none') => { f.action = a; f.stage = stage; };
const blow = (tier: 1 | 2): GameEvent => ({ type: 'hit', tier, attacker: 1, target: 0, move: 'light1', weapon: 'gandasa', x: 0, y: 1, onBeat: false, dum: 5, heavy: false, hitstop: 2 });
const SITUATIONS: Record<string, (t: number) => void> = {
  fresh() {},
  trade(t) { if (t === 20) { me.dum = 71; me.josh = 1.4; him.dum = 88; evs.push({ type: 'josh', fighter: 0, pips: 1, gained: true }, { type: 'hit', tier: 2, attacker: 0, target: 1, move: 'light1', weapon: 'gandasa', x: 0, y: 1, onBeat: true, dum: 18, heavy: false, hitstop: 5 }); } },
  low() { me.dum = 22; him.dum = 31; me.josh = 2.6; },
  rivalbroken() { him.dum = 0; act(him, 'broken'); me.dum = 64; me.josh = 3; state.beat.drummer = 'stop'; },
  mebroken() { me.dum = 0; act(me, 'broken'); me.josh = 1.2; him.dum = 90; state.beat.drummer = 'stop'; },
  walk() { state.phase = 'walk'; me.x = -3.2; him.x = 3; },
  stare() { state.phase = 'stare'; },
  hold() { state.phase = 'roar'; state.opener.breath = 1; },
  flinch(t) { state.phase = 'roar'; state.opener.breath = 1; if (t % 30 === 20) evs.push({ type: 'opener', step: 'flinch' }); },
  release(t) { state.phase = t < 30 ? 'roar' : 'clash'; if (t === 30) { state.opener.result = 'perfect'; evs.push({ type: 'opener', step: 'release', result: 'perfect' }, { type: 'roar', fighter: 0, x: 0, opener: true }); } },
  c_rok(t) { if (t === 5 || t === 30) evs.push(blow(2)); },
  c_tap(t) { if (t === 5 || t === 20 || t === 35) evs.push(blow(1)); },
  c_glow(t) { me.x = -.9; if (t === 20) { act(him, 'heavyCharge', 'startup'); him.charge = 1; him.tell = 'unblockable'; } },
  c_breath() { me.dum = 24; },
  c_bharak() { me.josh = 1; },
  bharak(t) { me.josh = 1; if (t % 150 === 20) evs.push({ type: 'roar', fighter: 1, x: 1, opener: false }); },
};
const settings = { ...DEFAULT_SETTINGS, difficulty: level, lang: (Q.get('lang') ?? 'en') as Lang, feelLab: Q.has('lab') };
const app: AppState = { screen: (Q.get('screen') ?? 'duel') as Screen, settings, wins: +(Q.get('wins') ?? 2), losses: 3, device: 'keyboard' };
const calls: string[] = [];
const goto = (s: Screen) => { app.screen = s; };
const actions: AppActions = {
  startDuel() { calls.push('startDuel'); state.tick = 0; state.difficulty = settings.difficulty; goto('duel'); }, resume() { calls.push('resume'); goto('duel'); }, pause() { calls.push('pause'); goto('paused'); },
  photo(on) { calls.push('photo:' + on); goto(on ? 'photo' : 'paused'); }, toTitle() { calls.push('toTitle'); goto('title'); },
  setSettings(p) { calls.push('set:' + JSON.stringify(p)); Object.assign(settings, p); },
};
const result = Q.get('stats') ?? 'loss'; state.winner = result === 'win' ? 0 : 1; if (result === 'noblock') { state.stats.hitsLanded = [2, 9]; state.stats.hitsBlocked = [1, 3]; state.stats.perfectDodges = [0, 0]; } if (result === 'none') { state.stats.playerHitDuring = {}; state.stats.playerHitBy = {}; }

const stage = createStage(document.getElementById('game')!); stage.direct(true);
const input = createInput(window), ui = createUi(); ui.mount(stage.ui, actions);
const project = (x: number, y: number): Vec2 => [arena.centreX + x * arena.pxPerM, arena.groundY - y * arena.pxPerM];
(window as any).__ui = { app, state, calls, settings, pressedInDuel: 0 };
let bg: HTMLImageElement | null = null; void loadArt(arena.back).then(i => { bg = i; });
let streak = +(Q.get('streak') ?? 0);
let last = performance.now(), acc = 0, ticks = 0; const t0 = last;
function frame(now: number) {
  requestAnimationFrame(frame); stage.fit(); if (streak > 0) { app.screen = app.screen === 'result' ? 'title' : 'result'; if (app.screen === 'result') streak--; }
  const dt = Math.min(.1, (now - last) / 1000); last = now; acc += dt;
  while (acc >= 1 / 60) {
    acc -= 1 / 60; const f = input.sample(); app.device = (Q.get('device') as AppState['device'] | null) ?? input.device(); ui.input(f, app);
    if (app.screen !== 'duel') continue;
    (window as any).__ui.pressedInDuel |= f.pressed;
    state.tick++; state.phaseTick++; ticks++; state.beat.phase = (state.tick % 40) / 40; state.beat.onBeat = state.tick % 40 <= 4 || state.tick % 40 >= 36;
    SITUATIONS[Q.get('hud') ?? 'fresh'](ticks);
    if (Q.has('used')) me.action = (['light1', 'heavy', 'idle'] as ActionId[])[Math.min(2, Math.floor(ticks / 10))];
  }
  stage.begin(); const g = stage.sceneCtx;
  if (bg) g.drawImage(bg, 0, 0, 640, 360);
  g.fillStyle = '#1a0e18'; for (const f of state.fighters) { const [x, y] = project(f.x, 0); g.beginPath(); g.roundRect(x - 13, y - 112, 26, 112, 9); g.fill(); g.beginPath(); g.arc(x, y - 116, 11, 0, 7); g.fill(); }
  const f: FrameInfo = { state, events: evs, time: (now - t0) / 1000, dt, paused: app.screen !== 'duel', settings };
  ui.update(stage.hudCtx, f, app, project); evs = [];
}
requestAnimationFrame(frame);
