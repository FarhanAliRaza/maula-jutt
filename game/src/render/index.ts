import type { ArenaDef, DrawFigure, DuelState, FighterId, FighterState, FrameInfo, GameEvent, Pose, PostState, Renderer, Rig, RigJoints, Vec2 } from '../core/contracts';
import { LOGICAL_H as H, LOGICAL_W as W } from '../core/contracts';
import { loadArt } from '../core/art';
import { arenaDef } from '../core/arenas';
import { approach, clamp, DEG, lerp, rng, TAU } from '../core/math';
import { tuning } from '../core/tuning';
import { createCamera, picX, picY, projectWorld, viewX, viewY, type View } from './camera';
import { createTrail, type Trail } from './trail';
import { createPool, K, type Particle } from './particles';
import { cropFront, drawAmbient, drawBack, drawBirds, drawFront, drawTorches, TONES } from './backdrop';
import { BONE, drawCharge, drawClosing, drawContact, drawGlint, drawGlyph, drawRays, drawShaft, drawSmear, drawSplat, GLINT, INK, RED } from './effects';
import { crossing, landing } from './contact';
import { dust, glow } from './sprites';
export { createPostPass } from './post';

const FX = tuning('render.fx', {
  impactPositive: 4, impactNegative: 3, impactGap: 45,     // ticks of black-on-white, of white-on-black, and the least time between two
  smearLife: 9, smearWhiff: .5, trailTicks: 90, ghostTicks: 46, dust: 1, sparks: 1, paint: 1, ambient: 1, front: 1,
  glint: 30, ringReach: 1.5, blockSparks: 22, blockFlash: 7,   // px, metres in front of the rival a blow is expected at most, count, ticks
});
const POST = tuning('render.post', { bloom: .42, vignette: .42, grain: .3, flash3: .3, flash4: .55, drainHold: .82, reducedPulse: .95 });
const DEG_PER_STEP = 7, MAX_STEPS = 18;

interface Side { joints: RigJoints; has: boolean; trail: Trail; clock: number; prev: Pose | null; prevX: number; prevY: number; prevFacing: number; power: number; edge: string; now: RigJoints | null; wasPose: Pose | null; wasX: number; wasFacing: number; wind: string; windFrom: number; windTick: number; tellAge: number; glint: number; block: number; ghostPose: Pose | null; ghostX: number; ghostFacing: 1 | -1; ghost: number }
const zero = (): Vec2 => [0, 0];
const blankJoints = (): RigJoints => ({ head: zero(), chest: zero(), hip: zero(), handF: zero(), handB: zero(), footF: zero(), footB: zero(), tip: zero(), butt: zero() });
const side = (): Side => ({ joints: blankJoints(), has: false, trail: createTrail(), clock: 0, prev: null, prevX: 0, prevY: 0, prevFacing: 0, power: 0, edge: BONE, now: null, wasPose: null, wasX: 0, wasFacing: 1, wind: '', windFrom: 0, windTick: 0, tellAge: 0, glint: 99, block: 99, ghostPose: null, ghostX: 0, ghostFacing: 1, ghost: 0 });
const swinging = (a: string) => a === 'light1' || a === 'light2' || a === 'light3' || a === 'heavy' || a === 'finisher';

export function createRenderer(deps: { rig: Rig }): Renderer {
  const { rig } = deps, cam = createCamera(), pool = createPool(), r = rng(1979);
  let A: ArenaDef = arenaDef('field_dusk'), T = TONES[A.id], back: HTMLImageElement | null = null, front: HTMLCanvasElement | null = null;
  const S = [side(), side()];
  let clock = 0, lastTick = -1, lastPhase = '', drawn = false, wasFrozen = false;
  let impact = -1, impactX = 0, impactY = 0, sinceImpact = 1e9, seed = 1;                 // the two-frame impact picture
  let contact = -1, contactLife = 1, contactX = 0, contactY = 0, contactR = 0, contactEdge = '';
  let lines = 0, linesLife = 1, linesX = 0, linesY = 0;                                    // ink lines closing in from the edges
  let drain = 0, flash = 0, split = 0, pulse = 0, drainFull = 0, reduced = false;
  const post: PostState = { drain: 0, flash: 0, invert: 0, aberration: 0, vignette: 0, grain: 0, bloom: 0, time: 0 };
  // one description per figure, refilled every frame
  const fig = (): DrawFigure => ({ x: 0, ground: 0, scale: 1, facing: 1, pose: null as unknown as Pose, weapon: null, look: A.looks[0], mode: 'paint' });
  const spot: Vec2 = [0, 0];
  const D = [fig(), fig(), fig()], probe = fig(), ghostFig = fig();

  const rnd = (a: number, b: number) => a + (b - a) * r();
  const puffs = (x: number, y: number, n: number, size: number, vx: number, spread: number, up: number, life: number) => {
    n = Math.round(n * FX.dust);
    for (let i = 0; i < n; i++) {
      const p = pool.emit(K.Dust, x + rnd(-spread, spread), y - r() * size * .4, vx * rnd(.3, 1.2) + rnd(-spread, spread) * .05, -up * rnd(.2, 1), life * rnd(.65, 1.2), size * rnd(.55, 1.15), '');
      p.grow = size * .035 * rnd(.6, 1.3); p.drag = .93; p.alpha = .58; p.squash = rnd(.62, .85); p.img = dust(T.dustLit, T.dustDark, i % 4);
    }
  };
  const sparks = (x: number, y: number, n: number, dir: number, speed: number, edge: string) => {
    n = Math.round(n * FX.sparks);
    for (let i = 0; i < n; i++) { const a = dir + rnd(-1.25, 1.25) + (r() < .25 ? Math.PI : 0), v = speed * (.35 + r() * r() * 1.1), p = pool.emit(K.Spark, x, y, Math.cos(a) * v, Math.sin(a) * v - speed * .12, rnd(14, 34), rnd(.8, 2), BONE); p.edge = edge; p.grav = .13; p.drag = .93; p.rot = rnd(2.4, 4.6); }
  };
  const paint = (x: number, y: number, n: number, dir: number, speed: number) => {
    n = Math.round(n * FX.paint);
    for (let i = 0; i < n; i++) { const a = dir + rnd(-.75, .55), v = speed * (.25 + r()), p = pool.emit(K.Paint, x, y, Math.cos(a) * v, Math.sin(a) * v, 200, .6 + r() * r() * 3.2, i % 4 ? RED : '#8f1210'); p.grav = .2; p.drag = .97; }
  };
  const chimta = (x: number, y: number) => {       // on the beat: a ring of small bright cymbals
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + .2, v = rnd(1.5, 2.6), p = pool.emit(K.Star, x + Math.cos(a) * 9, y + Math.sin(a) * 9, Math.cos(a) * v, Math.sin(a) * v, rnd(26, 44), rnd(6, 13), BONE); p.edge = '#f0a51f'; p.drag = .9; p.age = -(i % 3) * 2; p.vr = .05; p.rot = r(); }
  };
  const ring = (x: number, y: number, from: number, by: number, life: number, col: string, edge: string, w: number, squash: number, delay = 0): Particle => { const p = pool.emit(K.Ring, x, y, 0, 0, life, from, col); p.rot = by; p.vr = r() * TAU; p.edge = edge; p.v = w; p.squash = squash; p.age = -delay; return p; };
  const flare = (x: number, y: number, R: number, col: string, life: number) => { const p = pool.emit(K.Glow, x, y, 0, 0, life, R, ''); p.img = glow(col); p.alpha = .85; };
  const flakes = (x: number, y: number, n: number, speed: number) => { for (let i = 0; i < n; i++) { const p = pool.emit(K.Flake, x + rnd(-14, 14), y - r() * 4, rnd(-1, 1) * speed, -rnd(.6, 1.6) * speed, rnd(60, 130), rnd(.9, 2.3), T.flakes[i % T.flakes.length]); p.grav = .035; p.drag = .965; p.vr = rnd(-.2, .2); p.rot = r() * 6; } };
  const shatter = (x: number, y: number, R: number, n: number, hang: number, speed: number, edge: string) => {
    for (let i = 0; i < n; i++) { const a = (i + rnd(-.18, .18)) / n * TAU, v = speed * rnd(.5, 1.3), p = pool.emit(K.Shard, x + Math.cos(a) * R, y + Math.sin(a) * R, Math.cos(a) * v, Math.sin(a) * v - .5, rnd(34, 60), rnd(5, 8.5), BONE); p.grow = R; p.rot = a; p.squash = Math.PI / n * rnd(.8, 1); p.vr = rnd(-.16, .16); p.grav = .07; p.drag = .97; p.edge = edge; p.age = -hang; }
  };
  const strike = (x: number, y: number, R: number, life: number, edge: string) => { contact = 0; contactLife = life; contactX = x; contactY = y; contactR = R; contactEdge = edge; seed++; };
  const closeIn = (x: number, y: number, life: number) => { lines = linesLife = life; linesX = x; linesY = y; };
  const bigMoment = (x: number, y: number) => {
    if (reduced) { pulse = 1; return; }
    if (sinceImpact < FX.impactGap) return;
    impact = 0; sinceImpact = 0; impactX = x; impactY = y; seed++;
  };

  function onEvent(e: GameEvent, s: DuelState) {
    cam.event(e, A);
    switch (e.type) {
      case 'step': { const x = picX(A, e.x), f = s.fighters[e.fighter]; puffs(x, A.groundY + 1, 3, 4.6, -Math.sign(f.vx) * .5, 4, .22, 26); break; }
      case 'dodge': { const x = picX(A, s.fighters[e.fighter].x), q = S[e.fighter]; puffs(x, A.groundY + 1, 8, 8, -e.dir * 1.7, 9, .35, 34); flakes(x, A.groundY, 6, 1.2); q.ghostPose = q.wasPose; q.ghostX = q.wasX; q.ghostFacing = q.wasFacing < 0 ? -1 : 1; break; }
      case 'whoosh': S[e.fighter].power = e.heavy ? .8 : FX.smearWhiff; S[e.fighter].edge = e.fighter ? '#0f8f8a' : '#e0341c'; break;
      case 'hit': {
        const at = S[e.attacker].now, df = S[e.target].now, dir = s.fighters[e.attacker].facing, a = dir > 0 ? 0 : Math.PI;
        spot[0] = picX(A, e.x); spot[1] = picY(A, e.y); if (at && df) { if (e.tier === 1) crossing(at, df, spot); else landing(at, df, .45 * A.pxPerM, spot); }
        const x = spot[0], y = spot[1];
        if (e.tier === 1) {
          // wood and steel, no blood: sparks off both sides of the shaft, a shaft that rings white, and heels driven back
          const big = e.heavy ? 1.5 : 1, foot = picX(A, s.fighters[e.target].x); S[e.target].block = 0;
          const sh = df?.tip && df.butt ? Math.atan2(df.tip[1] - df.butt[1], df.tip[0] - df.butt[0]) : -Math.PI / 2;
          sparks(x, y, FX.blockSparks * big * .5, sh, 5.4 * big, '#d8901a'); sparks(x, y, FX.blockSparks * big * .5, sh + Math.PI, 5.4 * big, '#d8901a');
          strike(x, y, 19 * big, 6, '#a8741c'); if (!reduced) flare(x, y, 34 * big, '#ffd890', 8); split = Math.max(split, .2 * big);
          puffs(foot - dir * 4, A.groundY + 1, 8 * big, 9.5 * big, dir * 3.4, 6, .5, 38); puffs(foot + dir * 14, A.groundY + 2, 6 * big, 7.5, dir * 5, 6, .3, 34); flakes(foot, A.groundY, 5, 1.3);
          S[e.attacker].power = 0;                               // the swing stops dead: no smear sails on through the man who stopped it
        } else {
          S[e.attacker].power = 1; if (e.onBeat) S[e.attacker].edge = '#ffab00';
          sparks(x, y, e.heavy ? 30 : 18, a - .25, e.heavy ? 8 : 6, '#ff6a1c'); paint(x, y, e.heavy ? 26 : 12, a - .45, e.heavy ? 6.5 : 4.6);
          strike(x, y, e.heavy ? 42 : 27, e.heavy ? 9 : 7, e.heavy ? '#ff4a1c' : '#ff8a2a'); flare(x, y, e.heavy ? 80 : 50, '#ffb040', 12);
          puffs(picX(A, s.fighters[e.target].x), A.groundY + 1, e.heavy ? 10 : 5, e.heavy ? 11 : 7, dir * 1.6, 8, .45, 38); split = Math.max(split, e.heavy ? .7 : .35);
          if (e.heavy) { closeIn(x, y, 9); flakes(x, A.groundY, 12, 2); }
        }
        if (e.onBeat) chimta(x, y);
        break;
      }
      case 'perfectRok': {
        const at = S[e.attacker].now, df = S[e.fighter].now; spot[0] = picX(A, e.x); spot[1] = picY(A, e.y); if (at && df) crossing(at, df, spot);
        const x = spot[0], y = spot[1]; bigMoment(x, y); split = 1; flash = Math.max(flash, POST.flash3);
        sparks(x, y, 34, -Math.PI / 2, 8.5, '#ff7a1c'); strike(x, y, 36, 11, '#f0a51f'); flare(x, y, 95, '#ffc060', 22);
        ring(x, y, 8, 95, 26, BONE, '#f0a51f', 2, 1); closeIn(x, y, 20);
        for (let i = 0; i < 7; i++) { const b = r() * TAU, p = pool.emit(K.Star, x + Math.cos(b) * rnd(12, 40), y + Math.sin(b) * rnd(12, 40), 0, -.12, rnd(20, 40), rnd(5, 11), BONE); p.edge = '#f0a51f'; p.age = -rnd(4, 14); }
        for (const f of s.fighters) puffs(picX(A, f.x), A.groundY + 1, 5, 7, -f.facing * 1.2, 7, .3, 36);
        break;
      }
      case 'perfectDodge': { const x = picX(A, e.x), y = picY(A, e.y), q = S[e.fighter]; bigMoment(x, y); split = Math.max(split, .8); q.ghost = FX.ghostTicks; closeIn(x, y, 24); ring(q.ghostX, A.groundY, 6, 60, 26, BONE, T.dustDark, 1, .22); break; }
      case 'guardBreak': { const f = s.fighters[e.target], x = picX(A, f.x), y = picY(A, 1.05); shatter(x, y, .62 * A.pxPerM, 9, 3, 2.6, '#c8501a'); sparks(picX(A, e.x), picY(A, e.y), 14, f.facing > 0 ? Math.PI : 0, 5, '#ff6a1c'); split = Math.max(split, .7); break; }
      case 'dumBreak': {
        const f = s.fighters[e.fighter], x = picX(A, f.x), y = picY(A, 1.0), d = s.fighters[e.by].facing > 0 ? 0 : Math.PI;
        shatter(x, y, .95 * A.pxPerM, 17, 9, 4.2, INK); ring(x, A.groundY, 14, 190, 40, BONE, '', 2, .16, 8);
        spot[0] = picX(A, e.x); spot[1] = picY(A, e.y); const at = S[e.by].now, df = S[e.fighter].now; if (at && df) landing(at, df, .45 * A.pxPerM, spot);
        paint(spot[0], spot[1], 30, d - .5, 7); sparks(spot[0], spot[1], 16, d - .3, 8, '#c8501a'); strike(spot[0], spot[1], 46, 9, INK);
        puffs(x, A.groundY + 1, 16, 12, 0, 30, .6, 60); flakes(x, A.groundY, 22, 2.6); closeIn(x, y, 34); drain = 1; drainFull = 70; split = 1; if (reduced) pulse = 1; else flash = Math.max(flash, POST.flash4);
        break;
      }
      case 'dumRecover': { const x = picX(A, s.fighters[e.fighter].x); ring(x, picY(A, 1), 70, -40, 24, '#ffd23f', INK, 2, 1); flare(x, picY(A, 1), 80, '#ffc060', 24); break; }
      case 'chargeStart': puffs(picX(A, s.fighters[e.fighter].x), A.groundY + 1, 4, 6, 0, 10, .25, 34); break;
      case 'chargeFull': { const q = S[e.fighter]; if (q.has && q.trail.size) { const x = q.trail.x(q.trail.size - 1), y = q.trail.y(q.trail.size - 1); ring(x, y, 26, -20, 14, BONE, '#ff7a1c', 1, 1); flare(x, y, 60, '#ff7a1c', 18); } puffs(picX(A, s.fighters[e.fighter].x), A.groundY + 1, 8, 8, 0, 18, .3, 36); break; }
      case 'roar': {
        const f = s.fighters[e.fighter], x = picX(A, e.x) + f.facing * 12, y = picY(A, 1.5); split = Math.max(split, .6); closeIn(x, y, 22);
        for (let i = 0; i < 5; i++) { const w = ring(x, y, 8, 190 - i * 12, 30, i & 1 ? '#e0341c' : BONE, i & 1 ? '' : '#7a1408', i & 1 ? 1 : 2, 1, i * 4); w.vr = f.facing > 0 ? -.06 : Math.PI + .06; w.span = .62 - i * .05; }
        for (let i = 0; i < 16; i++) puffs(picX(A, e.x) + (i - 7.5) * 5, A.groundY + 1, 1, 9, (i - 7.5) * .55, 3, .35, 48); flakes(picX(A, e.x), A.groundY, 26, 2.4); break;
      }
      case 'finisherHit': { const x = picX(A, e.x), y = picY(A, e.y); drain = 1; split = 1; strike(x, y, 70, 14, INK); paint(x, y, 40, s.fighters[e.fighter].facing > 0 ? -.5 : Math.PI + .5, 8); break; }
      case 'phase': if (e.phase === 'settle') settle(s); break;
    }
  }
  function settle(s: DuelState) {
    // back from the painting: start close on the winner with the colour still coming back, dust in the air
    const w = s.fighters[s.winner ?? 0], l = s.fighters[w.id === 0 ? 1 : 0]; cam.snap(1.32, (w.x + l.x) / 2, A); drain = .75; drainFull = 0;
    pool.clear(); impact = -1; lines = 0; contact = -1; puffs(picX(A, l.x), A.groundY + 2, 14, 13, 0, 42, .22, 130); flakes(picX(A, l.x), A.groundY, 20, 1.6);
  }
  function reset() { cam.reset(); pool.clear(); for (const q of S) { q.trail.clear(); q.prev = null; q.ghost = 0; q.power = 0; q.has = false; q.clock = 0; q.now = null; q.wind = ''; q.glint = q.block = 99; } drain = flash = split = pulse = lines = drainFull = 0; impact = contact = -1; sinceImpact = 1e9; }

  const place = (d: DrawFigure, f: FighterState, pose: Pose) => { d.x = picX(A, f.x); d.ground = picY(A, f.y); d.scale = A.pxPerM; d.facing = f.facing; d.pose = pose; d.weapon = f.weapon; d.look = A.looks[f.id]; d.time = clock; };
  function sample(d: DrawFigure, q: Side, tick: number, at: number) {
    const J = rig.solve(d); if (!J.tip) return J;
    const b = J.butt ?? J.handF; q.trail.push(J.tip[0], J.tip[1], lerp(J.tip[0], b[0], .36), lerp(J.tip[1], b[1], .36), tick, at); return J;
  }
  /** Add this frame to the tip's trail. A swing covers its arc in two or three ticks, so the poses between are solved too. */
  function follow(f: FighterState, q: Side, pose: Pose, tick: number, ticks: number, frozen: boolean) {
    const from = q.clock; if (!frozen) q.clock += ticks;
    if (q.prev && Math.abs(q.prevX - picX(A, f.x)) > A.pxPerM * 1.6) q.trail.clear();
    place(probe, f, pose);
    if (q.prev && !frozen && ticks > 0 && ticks < 8 && swinging(f.action) && q.prevFacing === f.facing) {
      const steps = Math.min(MAX_STEPS, Math.ceil(Math.abs((pose.w ?? 0) - (q.prev.w ?? 0)) / DEG_PER_STEP));
      for (let i = 1; i < steps; i++) { const u = i / steps; probe.pose = rig.blend(q.prev, pose, u); probe.x = lerp(q.prevX, picX(A, f.x), u); probe.ground = lerp(q.prevY, picY(A, f.y), u); sample(probe, q, tick - ticks * (1 - u), from + ticks * u); }
    }
    place(probe, f, pose); if (ticks > 0 || !q.now) q.now = sample(probe, q, tick, q.clock); q.wasPose = q.prev; q.wasX = q.prevX; q.wasFacing = q.prevFacing;
    q.prev = pose; q.prevX = picX(A, f.x); q.prevY = picY(A, f.y); q.prevFacing = f.facing;
  }
  const keepPoint = (v: View, o: Vec2, p: Vec2) => { o[0] = viewX(v, p[0], p[1]); o[1] = viewY(v, p[0], p[1]); };
  function keep(q: Side, J: RigJoints) {       // the context was in picture pixels; everyone else works in screen pixels
    const v = cam.view, o = q.joints; q.has = true;
    keepPoint(v, o.head, J.head); keepPoint(v, o.chest, J.chest); keepPoint(v, o.hip, J.hip); keepPoint(v, o.handF, J.handF); keepPoint(v, o.handB, J.handB); keepPoint(v, o.footF, J.footF); keepPoint(v, o.footB, J.footB);
    if (J.tip) { if (!o.tip) o.tip = [0, 0]; keepPoint(v, o.tip, J.tip); } else o.tip = null;
    if (J.butt) { if (!o.butt) o.butt = [0, 0]; keepPoint(v, o.butt, J.butt); } else o.butt = null;
  }
  const enter = (g: CanvasRenderingContext2D) => { const v = cam.view; g.save(); g.transform(v.a, v.b, v.c, v.d, v.e, v.f); };
  const live = (d: DrawFigure, wind: number) => { d.mode = 'paint'; d.ink = undefined; d.light = A.light; d.rim = A.rim; d.shadow = A.shadow; d.wind = wind; d.noShadow = false; d.alpha = 1; };

  function drawImpact(g: CanvasRenderingContext2D, order: number) {
    const v = cam.view, x = viewX(v, impactX, impactY), y = viewY(v, impactX, impactY), second = impact >= FX.impactPositive;
    g.fillStyle = '#fbf3df'; g.fillRect(0, 0, W, H);
    drawRays(g, x, y, seed * 7 + (second ? 3 : 0), INK, second ? 84 : 64, second ? 46 : 74, second ? 1.5 : 1.15);
    enter(g); g.fillStyle = INK; g.fillRect(-90, A.groundY, W + 180, H);
    for (let i = 0; i < 2; i++) { const id = i ? order : 1 - order, d = D[id]; d.mode = 'ink'; d.ink = INK; d.noShadow = true; d.wind = 1.6; keep(S[id], rig.draw(g, d)); }
    for (let i = 0; i < 2; i++) drawSmear(g, S[i].trail, S[i].clock, FX.smearLife, S[i].power, INK, true);
    drawSplat(g, impactX, impactY, 60, seed, INK); drawContact(g, impactX, impactY, second ? 60 : 44, seed, '#ffffff', INK);
    g.restore();
  }

  function draw(g: CanvasRenderingContext2D, f: FrameInfo) {
    const s = f.state, dt = f.paused ? 0 : clamp(f.dt, 0, .1), st = dt * 60; reduced = f.settings.reduceFlashes; drawn = true; clock += dt;
    if (s.tick < lastTick || (lastPhase === 'over' && s.phase !== 'over')) reset();
    const ticks = Math.max(0, s.tick - Math.max(0, lastTick)), returned = s.phase === 'settle' && lastPhase !== 'settle' && lastPhase !== ''; lastTick = s.tick; lastPhase = s.phase;
    // the clocks run before the events, so what an event starts is seen from its first tick
    if (impact >= 0) { impact += st; if (impact >= FX.impactPositive + FX.impactNegative) impact = -1; } sinceImpact += st;
    if (contact >= 0) { contact += st; if (contact >= contactLife) contact = -1; }
    lines = Math.max(0, lines - st); pool.step(st, A.groundY + 6); drainFull = Math.max(0, drainFull - st);
    const down = s.fighters[0].action === 'broken' || s.fighters[1].action === 'broken' || s.fighters[0].action === 'executed' || s.fighters[1].action === 'executed';
    if (dt > 0) { drain = drainFull > 0 ? 1 : approach(drain, s.phase === 'fight' && down ? POST.drainHold : 0, dt, s.phase === 'settle' ? .5 : .22); flash = approach(flash, 0, dt, .05); split = approach(split, 0, dt, .09); pulse = approach(pulse, 0, dt, .16); }
    const frozen = s.hitstop > 0, held = frozen && wasFrozen; wasFrozen = frozen;     // on the first tick of a freeze the blade has still just moved

    for (let i = 0; i < 2; i++) {
      const ft = s.fighters[i], q = S[i], pose = rig.poseFor(ft, clock); follow(ft, q, pose, s.tick, ticks, held); place(D[i], ft, pose);
      q.tellAge += st; q.glint += st; q.block += st; windUp(ft, q);
      q.ghost = Math.max(0, q.ghost - st);
    }
    // the poses come first, so that what an event throws starts from where the steel is on this very tick
    let told = false; for (const e of f.events) { if (e.type === 'phase' && e.phase === 'settle') told = true; onEvent(e, s); }
    if (returned && !told) settle(s);
    cam.update(s, A, dt, f.settings.shake);
    const v = cam.view;
    // whoever is attacking is drawn on top; the fallen lie at the back
    const p = s.fighters[0], e = s.fighters[1]; let order: 0 | 1 = swinging(p.action) || p.action === 'heavyCharge' ? 0 : swinging(e.action) || e.action === 'heavyCharge' ? 1 : 0;
    if (p.action === 'down' || p.action === 'executed') order = 1; else if (e.action === 'down' || e.action === 'executed') order = 0;

    if (!back) { g.fillStyle = '#0d0912'; g.fillRect(0, 0, W, H); }
    if (impact >= 0 && !reduced) { drawImpact(g, order); return finish(f, s); }

    enter(g);
    if (back) drawBack(g, back, v);
    if (A.ambient === 'embers') drawTorches(g, clock); else drawBirds(g, clock, T.near);
    drummer(g, s, v);
    pool.draw(g, false);
    for (let i = 0; i < 2; i++) {
      const q = S[i]; if (q.ghost <= 0 || !q.ghostPose) continue;
      const u = q.ghost / FX.ghostTicks, o = ghostFig; o.x = q.ghostX - q.ghostFacing * (1 - u) * 5; o.ground = A.groundY; o.scale = A.pxPerM; o.facing = q.ghostFacing; o.pose = q.ghostPose; o.weapon = s.fighters[i].weapon; o.look = A.looks[i];
      o.mode = 'ghost'; o.ink = T.ghost; o.alpha = .95 * Math.min(1, u * 1.7); o.noShadow = true; o.time = clock; o.wind = 1.8; rig.draw(g, o);
    }
    const wind = .8 + .3 * Math.sin(clock * 2.3) + .15 * Math.sin(clock * 5.1);
    for (let i = 0; i < 2; i++) {
      const id = i ? order : 1 - order, q = S[id], ft = s.fighters[id], d = D[id]; live(d, wind + Math.min(1, Math.abs(ft.vx) * 12));
      if (swinging(ft.action) && q.power > 0) drawSmear(g, q.trail, q.clock, FX.smearLife, q.power, q.edge);
      const J = rig.draw(g, d); keep(q, J);
      if (ft.action === 'heavyCharge' && J.tip) {
        const b = J.butt ?? J.handF; drawCharge(g, b[0], b[1], J.tip[0], J.tip[1], ft.charge, clock);
        if (dt > 0 && r() < .5 * st) { const a = r() * TAU, R = rnd(18, 36), m = pool.emit(K.Spark, J.tip[0] + Math.cos(a) * R, J.tip[1] + Math.sin(a) * R, -Math.cos(a) * R / 14, -Math.sin(a) * R / 14, 14, .8, BONE); m.edge = '#ff7a1c'; m.rot = 2; }
      }
      if (!swinging(ft.action) && !frozen) q.power = 0;
    }
    for (let i = 0; i < 2; i++) { const q = S[i], J = q.now; if (q.block < FX.blockFlash && J?.tip && J.butt) drawShaft(g, J.butt[0], J.butt[1], J.tip[0], J.tip[1], q.block / FX.blockFlash, reduced); }
    pool.draw(g, true);
    for (let i = 0; i < 2; i++) { const q = S[i], J = q.now; if (q.glint < GLINT && J?.tip) { const b = J.butt ?? J.handF; drawGlint(g, lerp(J.tip[0], b[0], .1), lerp(J.tip[1], b[1], .1), q.glint, FX.glint * (i ? 1 : .35), reduced); } }
    if (contact >= 0) { const u = contact / contactLife; g.save(); g.globalAlpha = Math.min(1, (1 - u) * 2.5); drawContact(g, contactX, contactY, contactR * (.75 + .5 * Math.sqrt(u)), seed * 13 + (contact > 3 ? 1 : 0), reduced ? '#d9c9aa' : '#ffffff', contactEdge); g.restore(); }
    g.restore();

    if (front && FX.front > 0) drawFront(g, front, v, clock);
    if (FX.ambient > 0) drawAmbient(g, A, T, cam.state.x, cam.state.zoom, clock);
    if (lines > 0) { const u = lines / linesLife, x = viewX(v, linesX, linesY), y = viewY(v, linesX, linesY); g.save(); g.globalAlpha = Math.min(.85, u * 1.3); drawRays(g, x, y, 40 + Math.floor(lines / 3), INK, 46, 215 + 120 * (1 - u), .8); g.restore(); }
    for (let i = 0; i < 2; i++) tell(g, s, s.fighters[i], S[i]);
    finish(f, s);
  }

  function drummer(g: CanvasRenderingContext2D, s: DuelState, v: View) {
    const x = picX(A, A.drummerX), sx = viewX(v, x, A.groundY); if (sx < -60) return;
    const d = D[2]; d.x = x; d.ground = A.groundY - 7; d.scale = A.pxPerM * .93; d.facing = 1; d.pose = rig.drummerPose(s.beat.phase, s.beat.drummer); d.weapon = 'dhol'; d.look = A.looks[2]; d.time = clock; live(d, .5); rig.draw(g, d);
    if (s.beat.drummer === 'stop' || s.beat.phase > .5) return;
    const u = s.beat.phase * 2, y = A.groundY - 7 - 48; g.strokeStyle = '#ffd23f'; g.lineCap = 'round';      // the beat, seen: arcs leaving the drum's face
    for (let i = 0; i < 2; i++) { const R = 17 + i * 7 + u * 13; g.globalAlpha = (1 - u) * (i ? .5 : .85); g.lineWidth = 1.5 - u; g.beginPath(); g.arc(x + 9, y, R, -40 * DEG, 40 * DEG); g.stroke(); } g.globalAlpha = 1;
  }

  /** Notice the tick a wind-up begins. A tapped heavy passes through heavyCharge first and is still one wind-up. */
  function windUp(f: FighterState, q: Side) {
    const on = f.tell && (f.stage === 'startup' || f.action === 'heavyCharge') ? f.action : '';
    if (on && (on !== q.wind || f.actionTick < q.windTick)) {
      const released = on === 'heavy' && q.wind === 'heavyCharge'; q.windFrom = Math.min(.95, f.stageT);
      if (!released || q.glint > 20) { q.glint = 0; if (!released) q.tellAge = 0; }
    }
    q.wind = on; q.windTick = f.actionTick;
  }
  function tell(g: CanvasRenderingContext2D, s: DuelState, f: FighterState, q: Side) {
    if (!q.wind || !f.tell || !q.has) return;
    const mine = f.id === 0, z = cam.state.zoom, x = clamp(q.joints.head[0] - f.facing * 4, 32, W - 32), y = Math.max(mine ? 40 : 66, q.joints.head[1] - (mine ? 30 : 46) * z);
    if (!mine) {       // the player knows when he pressed the button; the ring is for reading the other man
      const foe = s.fighters[1 - f.id], v = cam.view, gap = Math.abs(foe.x - f.x), shout = f.tell === 'roar';
      const wx = picX(A, f.x + f.facing * (shout ? .15 : Math.min(FX.ringReach, Math.max(.3, gap - .22)))), wy = picY(A, shout ? 1.55 : f.tell === 'finisher' ? .95 : 1.2);
      // a held charge has no landing tick yet: the ring stays wide and only breathes until he lets go
      const left = f.action === 'heavyCharge' ? .97 + .05 * Math.sin(clock * 9) : clamp((1 - f.stageT) / (1 - q.windFrom), 0, 1);
      drawClosing(g, viewX(v, wx, wy), viewY(v, wx, wy), f.tell, left, z, clock);
    }
    drawGlyph(g, x, y, f.tell, clock, q.tellAge, f.facing, mine);
  }

  function finish(f: FrameInfo, s: DuelState) {
    const on = impact >= 0 && !reduced, slow = s.slowmo > 0 ? 1 : 0;
    post.drain = on ? 0 : drain; post.flash = reduced || on ? 0 : flash; post.invert = on && impact >= FX.impactPositive ? 1 : 0;
    post.aberration = clamp(split * (on ? .2 : reduced ? .35 : 1) + slow * .12, 0, 1); post.vignette = on ? 0 : clamp(POST.vignette + slow * .18 + drain * .15 + (reduced ? pulse * POST.reducedPulse : 0), 0, 1);
    post.grain = POST.grain; post.bloom = on ? 0 : POST.bloom * T.bloom; post.time = f.time;
  }

  return {
    async load(arena) {
      const [b, fr] = await Promise.all([loadArt(arena.back), arena.front ? loadArt(arena.front) : null]);
      await Promise.all([b.decode?.(), fr?.decode?.()]).catch(() => { /* drawing will decode it */ });
      A = arena; T = TONES[arena.id]; back = b; front = fr && cropFront(fr); lastTick = -1; lastPhase = ''; reset();
      for (let i = 0; i < 4; i++) dust(T.dustLit, T.dustDark, i);          // paint the stamps now, not in the middle of a hit
    },
    draw,
    camera: () => cam.state,
    project: (x, y) => projectWorld(cam.view, A, x, y),
    joints: id => (S[id].has ? S[id].joints : null),
    trail: (id: FighterId) => S[id].trail.screen(cam.view, FX.trailTicks),
    post() {
      // when a cinematic covers the frame the scene is not drawn, and an old flash must not stay on top of the painting
      if (!drawn) { post.drain = post.flash = post.invert = post.aberration = 0; post.vignette = 0; post.bloom = 0; post.grain = POST.grain; }
      drawn = false; return post;
    },
  };
}
