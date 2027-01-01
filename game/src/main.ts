import { Btn, TICK_HZ, type AppActions, type AppState, type ArenaId, type Difficulty, type DuelConfig, type DuelState, type FrameInfo, type GameEvent, type InputFrame, type PostState, type WeaponId } from './core/contracts';
import { arenaDef, ARENAS } from './core/arenas';
import { loadSettings, saveSettings } from './core/settings';
import { createStage } from './core/stage';
import { createInput } from './input';
import { createSim, setHitstopScale } from './sim';
import { createBrain } from './ai';
import { createRig } from './rig';
import { createRenderer, createPostPass } from './render';
import { createCine } from './cine';
import { createAudio } from './audio';
import { createUi } from './ui';

/* The app: owns the loop and the screens, and hands each module what it needs. Nothing here knows how a hit feels. */
const TICK = 1 / TICK_HZ, MAX_STEPS = 5;
const Q = new URLSearchParams(location.search);

const settings = loadSettings();
if (Q.get('arena') && Q.get('arena')! in ARENAS) settings.arena = Q.get('arena') as ArenaId;
if (Q.has('lab')) settings.feelLab = true;
if (Q.get('d') === 'easy' || Q.get('d') === 'normal' || Q.get('d') === 'hard') settings.difficulty = Q.get('d') as Difficulty;
const app: AppState = { screen: 'boot', settings, wins: 0, losses: 0, device: 'keyboard' };

const stage = createStage(document.getElementById('game')!);
/* Resolution steps down on a machine that cannot hold the frame rate, and never back up, so it cannot flicker between two
   sizes. ?q=1 pins it. */
const QUALITY = [1, .75, .6, .5], pinned = Number(Q.get('q')) || 0;
let qStep = 0, slow = 0;
if (pinned) stage.quality = Math.min(1, Math.max(.3, pinned));
const input = createInput(window);
const sim = createSim();
const rig = createRig();
const renderer = createRenderer({ rig });
const postPass = createPostPass(stage.view);
let cine = createCine({ rig, renderer, arena: arenaDef(settings.arena) });
const audio = createAudio();
const ui = createUi();
let brain = createBrain('shamsher');
stage.direct(!postPass.ok);

const SEEN_KEY = 'lalkara.tasveer.v1';
const seen: Partial<Record<WeaponId, number>> = (() => { try { return JSON.parse(localStorage.getItem(SEEN_KEY) || '{}'); } catch { return {}; } })();

let pending: GameEvent[] = [];            // events since the last rendered frame
let injected: InputFrame[] = [];          // scripted input for tests: used instead of the keyboard, one per tick
let starting = false;
/* A scripted player for tests: given the state it says what to hold. Edges are worked out here. */
let bot: ((s: DuelState, app: AppState) => { move: -1 | 0 | 1; held: number }) | null = null, botHeld = 0;
function botFrame(): InputFrame { const b = bot!(sim.state, app), pressed = b.held & ~botHeld, released = botHeld & ~b.held; botHeld = b.held; return { move: b.move, held: b.held, pressed: pressed | (pressed ? Btn.Any : 0), released }; }

const actions: AppActions = {
  startDuel(cfg) {
    if (starting) return; starting = true;
    const lab = Q.has('lab');
    const full: DuelConfig = { arena: settings.arena, difficulty: settings.difficulty, seed: Number(Q.get('seed')) || (Date.now() & 0xffff) + 1, rival: lab ? 'dummy' : 'shamsher', skipOpener: lab || Q.has('skip'), dummy: lab, tasveerSeen: { ...seen }, ...cfg };
    void audio.unlock();
    renderer.load(arenaDef(full.arena)).then(() => {
      cine = createCine({ rig, renderer, arena: arenaDef(full.arena) });        // the arena can change in options
      brain = createBrain(full.rival); brain.reset(full.seed); setHitstopScale(settings.hitstop); sim.reset(full); pending = []; acc = 0; app.screen = 'duel'; audio.setPaused(false);
    }).catch(err => { console.error(err); app.screen = 'title'; }).finally(() => { starting = false; });
  },
  resume() { if (app.screen === 'paused' || app.screen === 'photo') { app.screen = 'duel'; audio.setPaused(false); } },
  pause() { if (app.screen === 'duel') { app.screen = 'paused'; audio.setPaused(true); } },
  photo(on) { if (on && (app.screen === 'duel' || app.screen === 'paused')) { app.screen = 'photo'; audio.setPaused(true); } else if (!on && app.screen === 'photo') { app.screen = 'paused'; } },
  toTitle() { app.screen = 'title'; audio.setPaused(false); },
  setSettings(patch) { Object.assign(settings, patch); saveSettings(settings); setHitstopScale(settings.hitstop); },
};
ui.mount(stage.ui, actions);

function onEvents(evs: GameEvent[]) {
  for (const e of evs) {
    if (e.type === 'hit') input.rumble(e.tier === 2 ? (e.heavy ? .8 : .5) : .2, e.tier === 2 ? 120 : 60);
    else if (e.type === 'perfectRok' || e.type === 'perfectDodge') input.rumble(.7, 140);
    else if (e.type === 'dumBreak') input.rumble(1, 320);
    else if (e.type === 'finisherHit') input.rumble(1, 420);
    else if (e.type === 'phase' && e.phase === 'tasveer' && sim.state.tasveer) {
      const w = sim.state.tasveer.weapon; seen[w] = (seen[w] || 0) + 1;
      try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch { /* fine */ }
    } else if (e.type === 'duelEnd') { if (e.winner === 0) app.wins++; else app.losses++; }
  }
}

function tick() {
  const frame = injected.length ? injected.shift()! : bot ? botFrame() : input.sample();
  app.device = input.device();
  if (frame.pressed & Btn.Any) void audio.unlock();
  ui.input(frame, app);
  if (app.screen !== 'duel') return;
  const evs = sim.step([frame, brain.think(sim.state, 1)]);
  if (evs.length) { onEvents(evs); pending.push(...evs); }
  if (sim.state.phase === 'over') app.screen = 'result';
}

let last = performance.now(), acc = 0, t0 = last;
function frame(now: number) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, Math.max(0, (now - last) / 1000)); last = now;
  if (!pinned && !document.hidden && app.screen === 'duel' && qStep < QUALITY.length - 1) {
    slow = dt > 1 / 45 ? slow + 1 : Math.max(0, slow - 2);              // about two seconds of frames slower than 45 a second
    if (slow > 90) { slow = 0; stage.quality = QUALITY[++qStep]; }
  }
  if (stage.fit()) postPass.resize(stage.view.width, stage.view.height);
  acc += dt; let steps = 0;
  while (acc >= TICK && steps < MAX_STEPS) { tick(); acc -= TICK; steps++; }
  if (acc > TICK) acc = 0;                                  // fell behind (tab was hidden): drop the backlog

  const f: FrameInfo = { state: sim.state, events: pending, time: (now - t0) / 1000, dt, paused: app.screen === 'paused' || app.screen === 'photo', settings };
  stage.begin();
  const g = stage.sceneCtx;
  if (app.screen === 'boot') { g.fillStyle = '#0d0912'; g.fillRect(0, 0, 640, 360); }
  else {
    if (!cine.covers(f)) renderer.draw(g, f);
    cine.draw(g, f);
  }
  if (postPass.ok) {
    const p: PostState = { ...renderer.post() }, c = cine.post(f);
    for (const k in c) { const key = k as keyof PostState; if (key !== 'time') p[key] = Math.max(p[key], c[key] ?? 0); }
    p.time = f.time; postPass.present(stage.scene, p);
  }
  ui.update(stage.hudCtx, f, app, renderer.project);
  audio.update(f, acc / TICK);
  pending = [];
}

/* The interface cannot reach the sound, so it announces its clicks on the window. */
addEventListener('lalkara:ui', e => { const d = (e as CustomEvent).detail; if (typeof d === 'string') audio.ui(d as Parameters<typeof audio.ui>[0]); });
/* Sound may only start inside the handler of a real press on some phones, so unlock it there as well as in the tick. */
for (const ev of ['pointerdown', 'touchend', 'keydown'] as const) addEventListener(ev, () => { if (!audio.unlocked) void audio.unlock(); }, { capture: true, passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) actions.pause(); });
addEventListener('resize', () => { if (stage.fit()) postPass.resize(stage.view.width, stage.view.height); });

/* A handle for tests and for poking at the game from the console. */
(window as any).__lalkara = { app, sim, actions, settings, renderer, inject: (frames: InputFrame[]) => { injected.push(...frames); }, setBot: (b: typeof bot) => { bot = b; botHeld = 0; }, events: () => pending };

renderer.load(arenaDef(settings.arena)).catch(err => console.error(err)).finally(() => { app.screen = Q.has('lab') || Q.has('skip') ? 'title' : 'censor'; if (Q.has('auto')) actions.startDuel(); });
postPass.resize(stage.view.width, stage.view.height);
requestAnimationFrame(frame);
