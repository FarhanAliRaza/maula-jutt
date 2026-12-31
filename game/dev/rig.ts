/* Test page for the rig.
     ?sheet=paint | ink [&page=0]     every key pose
     ?film=light1,heavy [&ink] [&every=2] [&id=1] [&frames=..]   an action tick by tick, starting from idle
     ?action=heavy&stage=startup&t=.5 [&charge=1] [&tick=9]      one frozen frame at duel scale
     ?drum                            the drummer through a beat in each state
     ?modes                           paint, ink, ghost, mirrored, turned, zoomed
     ?faces                           the three men in all three arenas, at the size the game shows them, and close
     ?block [&ink] [&from=1] [&gap=1.5]   each cut stopped by a raised guard, both men in the frame
     ?bench                           time to draw three figures at 1920 x 1080
   and with nothing: a duel's worth of actions playing on a loop. */
import { arenaDef } from '../src/core/arenas';
import { loadArt } from '../src/core/art';
import type { ActionId, DrawFigure, DrummerState, FighterId, FighterState, Pose, Stage } from '../src/core/contracts';
import { KEY_NAMES, createRig } from '../src/rig/index';

const Q = new URLSearchParams(location.search), rig = createRig(), A = arenaDef((Q.get('arena') || 'field_dusk') as 'field_dusk');
const canvas = document.getElementById('c') as HTMLCanvasElement, g = canvas.getContext('2d')!;
const back = await loadArt(A.back);
const size = (w: number, h: number, k: number) => { canvas.width = w * k; canvas.height = h * k; g.setTransform(k, 0, 0, k, 0, 0); };

const state = (id: FighterId, action: ActionId): FighterState => ({ id, x: 0, y: 0, vx: 0, facing: id ? -1 : 1, weapon: 'gandasa', action, actionTick: 0, stage: 'none', stageT: 0, moveId: null, combo: 0, charge: 0, dum: 100, dumMax: 100, josh: 0, invulnerable: false, guarding: false, perfectWindow: false, hitTick: -1, tell: null, rebound: false });
/* start-up, active, recovery, or the length of the whole */
const TICKS: Record<ActionId, number[]> = { idle: [60], walk: [60], light1: [9, 3, 14], light2: [8, 3, 15], light3: [12, 4, 22], heavyCharge: [60], heavy: [28, 4, 26], guard: [20], guardHit: [12], parry: [24], parried: [34], dodge: [22], roar: [8, 6, 20], hit: [20], stagger: [40], broken: [150], finisher: [34, 6, 40], executed: [34, 6, 40], down: [44], victory: [70], opener_walk: [80], opener_breath: [80], opener_roar: [40], opener_flinch: [40], opener_clash: [30] };
if (Q.has('slow')) { TICKS.light1[0] = 29; TICKS.light2[0] = 26; TICKS.light3[0] = 29; TICKS.heavy[0] = 41; }      // the rival's longest tells
const ACTIONS = Object.keys(TICKS) as ActionId[];
function advance(f: FighterState, action: ActionId, n: number): void {
  if (action !== f.action && n === 0) f.hitTick += 1;
  f.action = action; f.actionTick = n; const T = TICKS[action];
  f.charge = action === 'heavyCharge' ? n / 60 : 0; f.vx = 0;
  if (action === 'walk' || action === 'opener_walk') f.vx = .028 * f.facing;
  if (action === 'dodge') f.vx = (Q.has('fwd') ? 1.6 : -1.6) / 22 * f.facing;
  f.x += f.vx;
  if (T.length === 1) { f.stage = 'none'; f.stageT = Math.min(1, (n + 1) / T[0]); if (action === 'opener_breath') f.stageT = Math.min(1, n / 70); return; }
  let k = n; const names: Stage[] = ['startup', 'active', 'recovery'];
  for (let i = 0; i < 3; i++) { if (k < T[i] || i === 2) { f.stage = names[i]; f.stageT = Math.min(1, (k + 1) / T[i]); return; } k -= T[i]; }
}
const total = (a: ActionId) => TICKS[a].reduce((p, q) => p + q, 0);

const fig = (x: number, ground: number, pose: Pose, id: 0 | 1 | 2, extra: Partial<DrawFigure> = {}): DrawFigure => ({ x, ground, scale: A.pxPerM, facing: 1, pose, weapon: id === 2 ? 'dhol' : 'gandasa', look: A.looks[id], mode: 'paint', light: A.light, rim: A.rim, shadow: A.shadow, wind: 1, time: 1, ...extra });
/* one strip of the field, feet line at y0 + 172 */
const strip = (y0: number, w: number) => { for (let x = 0; x < w; x += 640) g.drawImage(back, 0, back.naturalHeight * (145.3 / 360), back.naturalWidth, back.naturalHeight * (190 / 360), x, y0, 640, 190); };
const label = (s: string, x: number, y: number, c = '#ffe9c0') => { g.fillStyle = c; g.font = '7px monospace'; g.textAlign = 'center'; g.fillText(s, x, y); };
const isDrum = (k: string) => k.startsWith('drum'), bare = (k: string) => ['kushti', 'lift', 'limp'].includes(k);

function sheet(): void {
  const ink = Q.get('sheet') === 'ink', per = ink ? 40 : 20, cols = 5, cell = 128, page = Number(Q.get('page') || 0), names = KEY_NAMES.slice(page * per, (page + 1) * per), rows = Math.ceil(names.length / cols);
  const cc = ink ? 8 : cols; size(ink ? 1120 : 640, (ink ? Math.ceil(names.length / cc) : rows) * 190, ink ? 1.4 : 2.4);
  if (ink) { g.fillStyle = '#f0e6d2'; g.fillRect(0, 0, 1120, 2000); } else for (let r = 0; r < rows; r++) strip(r * 190, 640);
  names.forEach((k, i) => { const w = ink ? 140 : cell, x = (i % cc) * w + w / 2, y = Math.floor(i / cc) * 190 + 172;
    rig.draw(g, fig(x, y, rig.key(k), isDrum(k) ? 2 : /Rival|bossUp/.test(k) ? 1 : 0, { mode: ink ? 'ink' : 'paint', ink: '#000', light: ink ? undefined : [430 - 0, y - 119], ...(bare(k) ? { weapon: null } : {}) })); label(k, x, y + 14, ink ? '#a3140f' : undefined); });
}

function film(): void {
  const list = (Q.get('film') || '').split(',') as ActionId[], every = Number(Q.get('every') || 2), ink = Q.has('ink'), id = Number(Q.get('id') || 0) as 0 | 1, per = Number(Q.get('per') || 12), cw = 106;
  const shots: { a: ActionId; n: number; f: DrawFigure; s: string }[][] = [];
  for (const chain of list) {
    const f = state(id, 'idle'), row: typeof shots[0] = []; let time = 1;
    for (let i = 0; i < 12; i++) { advance(f, 'idle', i); rig.poseFor(f, time); time += 1 / 60; }
    for (const a of chain.split('+') as ActionId[]) {
      const cut = chain.includes('+') && TICKS[a].length === 3 && !chain.endsWith(a) ? TICKS[a][0] + TICKS[a][1] + 6 : total(a);
      for (let n = 0; n < cut; n++) { advance(f, a, n); const pose = rig.poseFor(f, time); time += 1 / 60; if (n % every === 0) row.push({ a, n, s: f.stage[0] + f.stageT.toFixed(2), f: fig(0, 0, pose, id, { facing: 1, time, mode: ink ? 'ink' : 'paint', ink: '#000' }) }); }
    }
    for (let i = 0; i < row.length; i += per) shots.push(row.slice(i, i + per));
  }
  size(cw * per, shots.length * 190, Number(Q.get('k') || 1.5));
  shots.forEach((row, r) => { if (ink) { g.fillStyle = '#f0e6d2'; g.fillRect(0, r * 190, 9999, 190); } else strip(r * 190, cw * per);
    row.forEach((s, i) => { const x = i * cw + cw * .45, y = r * 190 + 172; rig.draw(g, { ...s.f, x, ground: y, light: [430 + (i * cw > 640 ? 640 : 0), y - 119] }); label(s.a + ' ' + s.n + ' ' + s.s, x, y + 14, ink ? '#a3140f' : undefined); }); });
}

function block(): void {
  const from = Number(Q.get('from') || 0) as 0 | 1, ink = Q.has('ink'), cuts: [ActionId, number, number][] = [['light1', .22, 10], ['light2', .25, 10], ['light3', .9, 14], ['heavy', 1, 18]], show = [-3, -2, -1, 0, 1, 2, 4, 7, 11, 17], cw = 240;
  size(cw * show.length, cuts.length * 190, Number(Q.get('k') || 1));
  cuts.forEach(([a, push, stun], r) => {
    if (ink) { g.fillStyle = '#f0e6d2'; g.fillRect(0, r * 190, 9999, 190); } else strip(r * 190, cw * show.length);
    const f = state(from, a), d = state(from ? 0 : 1, 'guard'), dir = from ? -1 : 1, [su, ac, re] = TICKS[a], gap = Number(Q.get('gap') || 1.5); let slide = push * .6, i = 0;
    for (let n = 0; n < su + ac + re; n++) {
      const k = n - su, time = 1 + n / 60; if (k > 0) { d.x += slide * .28 * dir; slide *= .72; } else { d.x = gap * dir; f.x = 0; }
      advance(f, a, n); f.rebound = k >= 0; f.vx = 0;
      if (k < 0) { d.actionTick = 20 + n; d.stageT = 0; } else { d.action = k < stun ? 'guardHit' : 'guard'; d.actionTick = k < stun ? k : k - stun; d.stageT = Math.min(1, (k + 1) / stun); }
      const pf = rig.poseFor(f, time), pd = rig.poseFor(d, time);
      if (!show.includes(k)) continue;
      const mid = i * cw + cw / 2 - gap * dir * A.pxPerM / 2, y = r * 190 + 172, o = { mode: ink ? 'ink' as const : 'paint' as const, time, light: [430 + Math.floor(i * cw / 640) * 640, y - 119] as [number, number] };
      rig.draw(g, fig(mid + d.x * A.pxPerM, y, pd, d.id, { ...o, ink: '#8a1a10', facing: d.facing })); rig.draw(g, fig(mid + f.x * A.pxPerM, y, pf, f.id, { ...o, ink: '#000', facing: f.facing }));
      label(a + ' contact' + (k < 0 ? k : '+' + k), i * cw + cw / 2, y + 14, ink ? '#a3140f' : undefined); i++;
    }
  });
}

const scene = (time: number) => { g.drawImage(back, 0, 0, 640, 360); void time; };
function frozen(): void {
  size(640, 360, 2); scene(0);
  const a = Q.get('action') as ActionId, f = state(0, a); f.actionTick = Number(Q.get('tick') || 30); f.stage = (Q.get('stage') || (TICKS[a].length > 1 ? 'startup' : 'none')) as Stage; f.stageT = Number(Q.get('t') || .5); f.charge = Number(Q.get('charge') || 0);
  const r = state(1, (Q.get('rival') || 'idle') as ActionId); r.actionTick = 30; r.stageT = Number(Q.get('rt') || .3); r.dum = Number(Q.get('dum') || 100);
  const gap = Number(Q.get('gap') || 1.4) * A.pxPerM / 2;
  rig.draw(g, fig(320 + gap, A.groundY, rig.poseFor(r, 1), 1, { facing: -1 })); rig.draw(g, fig(320 - gap, A.groundY, rig.poseFor(f, 1), 0));
}

function drumSheet(): void {
  const st: DrummerState[] = ['heartbeat', 'groove', 'double', 'dagga', 'stop']; size(960, 950, 1.6);
  st.forEach((s, r) => { strip(r * 190, 960); for (let i = 0; i < 9; i++) { const ph = i / 9, x = 60 + i * 104, y = r * 190 + 172, J = rig.draw(g, fig(x, y, rig.drummerPose(ph, s), 2, { light: [430, y - 119] })); g.fillStyle = '#f00'; g.fillRect(J.tip![0] - 1, J.tip![1] - 1, 2, 2); label(s + ' ' + ph.toFixed(2), x, y + 14); } });
}

function modes(): void {
  size(640, 360, 3); scene(0); const y = A.groundY, k = (n: string) => rig.key(n);
  rig.draw(g, fig(60, y, k('contactH'), 0)); rig.draw(g, fig(200, y, k('contactH'), 1, { facing: -1 })); rig.draw(g, fig(290, y, k('slip'), 0, { mode: 'ghost', ink: '#f0e6d2' }));
  rig.draw(g, fig(400, y, { ...k('recoil'), rot: -60 }, 1, { facing: -1 })); rig.draw(g, fig(480, y, k('bharak'), 0, { mode: 'ink', ink: '#d3261c', alpha: .6 }));
  g.save(); g.translate(560, 200); g.rotate(.12); g.scale(1.3, 1.3); const J = rig.draw(g, fig(10, 80, k('ready'), 0, { light: [-60, -40] })); g.fillStyle = '#0ff'; for (const p of Object.values(J)) if (p) g.fillRect(p[0] - 1, p[1] - 1, 2, 2); g.restore();
  const J2 = rig.solve(fig(400, y, { ...k('recoil'), rot: -60 }, 1, { facing: -1 })); g.fillStyle = '#0ff'; for (const p of Object.values(J2)) if (p) g.fillRect(p[0] - 1, p[1] - 1, 2, 2);
}

async function faces(): Promise<void> {
  const ids = ['field_dusk', 'field_dawn', 'akhara'] as const, poses = [['ready', 'readyRival'], ['bharak', 'hitHigh'], ['contact1', 'brace']]; size(1280, 900, 1);
  for (let r = 0; r < 3; r++) {
    const B = arenaDef(ids[r]), im = await loadArt(B.back), c = document.createElement('canvas'); c.width = 1280; c.height = 720; const q = c.getContext('2d')!; q.setTransform(2, 0, 0, 2, 0, 0); q.drawImage(im, 0, 0, 640, 360);
    const put = (x: number, k: string, id: 0 | 1 | 2) => rig.draw(q, { ...fig(x, B.groundY, id === 2 ? rig.drummerPose(.3, 'groove') : rig.key(k), id, { facing: id === 1 ? -1 : 1 }), scale: B.pxPerM, look: B.looks[id], light: B.light, rim: B.rim, shadow: B.shadow });
    const J = [put(50, '', 2)]; for (let i = 0; i < 3; i++) { J.push(put(150 + i * 175, poses[i][0], 0)); J.push(put(245 + i * 175, poses[i][1], 1)); }
    g.drawImage(c, 0, 400, 1280, 300, 0, r * 300, 1280, 300);
    if (Q.has('close')) [J[0], J[1], J[2], J[3], J[4]].forEach((j, i) => g.drawImage(c, j.head[0] * 2 - 32, j.head[1] * 2 - 34, 64, 75, i * 256, r * 300, 256, 300));
  }
}

function live(): void {
  size(640, 360, 2.4); const f = state(0, 'idle'), r = state(1, 'idle'), seq: [ActionId, ActionId][] = [['idle', 'idle'], ['light1', 'hit'], ['light2', 'hit'], ['light3', 'stagger'], ['idle', 'light1'], ['parry', 'parried'], ['heavyCharge', 'guard'], ['heavy', 'guardHit'], ['roar', 'stagger'], ['dodge', 'heavy'], ['idle', 'broken'], ['finisher', 'executed'], ['victory', 'down']];
  let i = 0, n = 0; f.x = -.75; r.x = .75;
  const step = () => { const [a, b] = seq[i], len = Math.max(total(a), a === 'idle' ? 40 : 0); if (n < total(a)) advance(f, a, n); else advance(f, 'idle', n - total(a)); if (n < total(b) || b === 'down') advance(r, b, n); else advance(r, 'idle', n - total(b)); f.x += (-.75 - f.x) * .05; r.x += (.75 - r.x) * .05; if (++n >= len) { n = 0; i = (i + 1) % seq.length; } };
  let last = performance.now(), acc = 0;
  const frame = (t: number) => { acc += Math.min(100, t - last); last = t; while (acc >= 1000 / 60) { step(); acc -= 1000 / 60; } const T = t / 1000; scene(T); rig.draw(g, fig(60, A.groundY - 8, rig.drummerPose((T * 1.5) % 1, 'groove'), 2, { scale: 58, time: T })); rig.draw(g, fig(320 + r.x * A.pxPerM, A.groundY, rig.poseFor(r, T), 1, { facing: -1, time: T })); rig.draw(g, fig(320 + f.x * A.pxPerM, A.groundY, rig.poseFor(f, T), 0, { time: T })); requestAnimationFrame(frame); };
  requestAnimationFrame(frame);
}

function bench(): void {
  size(640, 360, 3); const px = /* reading a pixel makes the browser really draw the frame */ () => g.getImageData(0, 0, 1, 1), N = 200, out: Record<string, number> = {}, f = state(0, 'light1'), r = state(1, 'heavy');
  const run = (name: string, fn: (i: number) => void) => { for (let i = 0; i < 20; i++) fn(i); px(); const t = performance.now(); for (let i = 0; i < N; i++) { fn(i); px(); } out[name] = +((performance.now() - t) / N).toFixed(3); };
  run('backdrop only', () => scene(0));
  run('three painted', i => { scene(0); rig.draw(g, fig(60, 309, rig.drummerPose(i / 40 % 1, 'groove'), 2, { time: i / 60 })); rig.draw(g, fig(380, 317, rig.poseFor(r, i / 60), 1, { facing: -1, time: i / 60 })); rig.draw(g, fig(260, 317, rig.poseFor(f, i / 60), 0, { time: i / 60 })); });
  run('three painted, no shadow', i => { scene(0); for (let q = 0; q < 3; q++) rig.draw(g, fig(100 + q * 200, 317, rig.poseFor(q ? r : f, i / 60), 0, { noShadow: true, time: i / 60 })); });
  run('three ink', i => { scene(0); for (let q = 0; q < 3; q++) rig.draw(g, fig(100 + q * 200, 317, rig.poseFor(q ? r : f, i / 60), 0, { mode: 'ink' })); });
  run('poseFor + solve only', i => { for (let q = 0; q < 3; q++) rig.solve(fig(100, 317, rig.poseFor(q ? r : f, i / 60), 0)); });
  (window as any).bench = out; document.getElementById('nav')!.textContent = JSON.stringify(out);
}

const link = (q: string, s = q) => `<a href="?${q}">${s}</a>`;
document.getElementById('nav')!.innerHTML = [link('', 'loop'), link('sheet=paint'), link('sheet=paint&page=1'), link('sheet=paint&page=2'), link('sheet=paint&page=3'), link('sheet=ink'), link('sheet=ink&page=1'), link('drum'), link('modes'), link('block'), link('block&ink&from=1'), link('faces'), link('faces&close'), link('bench'), ...ACTIONS.map(a => link('film=' + a, a))].join(' ');
if (Q.has('sheet')) sheet(); else if (Q.has('film')) film(); else if (Q.has('action')) frozen(); else if (Q.has('drum')) drumSheet(); else if (Q.has('modes')) modes(); else if (Q.has('block')) block(); else if (Q.has('faces')) await faces(); else if (Q.has('bench')) bench(); else live();
(window as any).ready = true;
