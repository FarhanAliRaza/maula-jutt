import { ARENAS } from '../core/arenas';
import type { ActionId, DrawFigure, DrummerState, FighterId, FighterState } from '../core/contracts';
import { TAU, clamp, easeInOut, easeOut, easeOutBack, smooth } from '../core/math';
import { tuning } from '../core/tuning';
import { ROWS, type KeyName } from './keys';
import { makeSkel, solveRow } from './skeleton';
import { AIR, FBX, FBY, FFX, FFY, HBX, HBY, HEAD, HFX, HFY, HIP, HOLD, LEAN, W, mixRow, nearestTurn, row, toPose, unit, type RigPose, type Row } from './pose';

export const TIMING = tuning('rig.timing', { swingTicks: 2.2, settle: 1 });
export const GAIT = tuning('rig.gait', { step: .27, lift: .11, fullSpeed: .02 });   // metres, metres, metres per tick

/* ---- tracks: key poses along 0..1. The ease is how a pose is arrived at. */
type Ease = (t: number) => number;
const out: Ease = easeOut, both: Ease = easeInOut, linear: Ease = t => t, snap: Ease = t => easeOutBack(t, 1.4), rush: Ease = t => t * (.45 + .55 * t);
type Stop = [at: number, key: KeyName, ease?: Ease];
type Track = Stop[];

/* An attack in four parts. The sim counts stageT to the end of the tick: 1/n on the first tick of a stage, 1 on its last.
   The first active tick is when a blow lands and when hit stop freezes the picture, so every `active` track stays on
   its contact pose that long. `wind` is the start-up up to the last couple of ticks, `cut` is those ticks, whatever the
   start-up lasts, so a slow tell still ends in a fast blade. `n` is the usual start-up in ticks. */
interface Attack { n: number; wind: Track; cut: Track; active: Track; recovery: Track; swing?: number }
const ATTACKS: Partial<Record<ActionId, Attack>> = {
  light1: { n: 9, wind: [[0, 'ready'], [.62, 'coil1', out], [1, 'coil1']], cut: [[0, 'coil1'], [.5, 'mid1', rush], [1, 'contact1', linear]],
    active: [[0, 'contact1'], [.34, 'contact1'], [1, 'follow1', out]], recovery: [[0, 'follow1'], [.32, 'follow1'], [1, 'ready']] },
  light2: { n: 8, wind: [[0, 'follow1'], [.62, 'coil2', out], [1, 'coil2']], cut: [[0, 'coil2'], [.5, 'mid2', rush], [1, 'contact2', linear]],
    active: [[0, 'contact2'], [.34, 'contact2'], [1, 'follow2', out]], recovery: [[0, 'follow2'], [.32, 'follow2'], [1, 'ready']] },
  light3: { n: 12, wind: [[0, 'follow2'], [.6, 'coil3', out], [1, 'coil3']], cut: [[0, 'coil3'], [.5, 'mid3', rush], [1, 'contact3', linear]],
    active: [[0, 'contact3'], [.26, 'contact3'], [.8, 'follow3', snap], [1, 'follow3']], recovery: [[0, 'follow3'], [.45, 'follow3'], [1, 'ready']] },
  heavy: { n: 28, wind: [[0, 'ready'], [.16, 'gather', out], [.66, 'coilH', both], [1, 'coilFull', out]], cut: [[0, 'coilFull'], [.5, 'midH', rush], [1, 'contactH', linear]],
    active: [[0, 'contactH'], [.26, 'contactH'], [.8, 'followH', snap], [1, 'followH']], recovery: [[0, 'followH'], [.42, 'followH'], [1, 'ready']] },
  finisher: { n: 40, swing: 1.4, wind: [[0, 'ready'], [.34, 'finLow', both], [.44, 'finLow'], [.74, 'finHigh', both], [1, 'finHigh']], cut: [[0, 'finHigh'], [.5, 'finMid', rush], [1, 'finContact', linear]],
    active: [[0, 'finContact'], [.17, 'finContact'], [1, 'finFollow', out]], recovery: [[0, 'finFollow'], [.6, 'finFollow'], [1, 'stand']] },
  roar: { n: 8, wind: [[0, 'ready'], [.7, 'gather', out], [1, 'gather']], cut: [[0, 'gather'], [1, 'bharak', rush]],
    active: [[0, 'bharak'], [1, 'bharak']], recovery: [[0, 'bharak'], [.5, 'bharak'], [1, 'ready']] },
};
/* Where the stages fall if an attack arrives with stage 'none' and one 0..1 over the whole action. */
const SPLIT: Partial<Record<ActionId, [number, number]>> = { light1: [.35, .46], light2: [.31, .42], light3: [.32, .42], heavy: [.42, .5], finisher: [.62, .7], roar: [.24, .41] };

/* Actions with no stages: a snap in the first ticks, then a track over stageT. */
const HELD: Partial<Record<ActionId, Track>> = {
  guardHit: [[0, 'jolt'], [.35, 'jolt'], [1, 'brace']],
  parry: [[0, 'parryHit'], [.18, 'parryHit'], [.5, 'parryUp', out], [.72, 'parryUp'], [1, 'ready']],
  parried: [[0, 'reel'], [.3, 'reel2', out], [.72, 'reel'], [1, 'ready']],
  stagger: [[0, 'totter'], [.3, 'totter'], [.55, 'totter2'], [.8, 'totter', both], [1, 'ready']],
};
const HIT_HIGH: Track = [[0, 'hitHigh'], [.4, 'hitHigh'], [1, 'ready']], HIT_LOW: Track = [[0, 'hitLow'], [.4, 'hitLow'], [1, 'ready']];

/* How many ticks a new action takes to win over the pose the fighter was in. Blows are instant: during hit stop the
   first tick is all you see. */
const FADE: Record<ActionId, number> = {
  idle: 9, walk: 7, light1: 4, light2: 3, light3: 4, heavyCharge: 9, heavy: 4, guard: 4, guardHit: 1, parry: 1, parried: 1, dodge: 3, roar: 4, hit: 1, stagger: 2,
  broken: 6, finisher: 7, executed: 6, down: 3, victory: 14, opener_walk: 8, opener_breath: 16, opener_roar: 2, opener_flinch: 1, opener_clash: 4,
};

/* What poseFor remembers about a fighter: the pose it last gave, and the one it had when the action changed. Keyed by
   the state object, which the sim keeps for the whole duel. Without a memory every track still starts from its first key. */
interface Memory { action: ActionId; tick: number; time: number; last: Row; from: Row; fading: boolean; low: boolean; start: number; turn: number; dodge: number; stop: number; stopTick: number }
const memory = new WeakMap<FighterState, Memory>();
const P = row(), Q = row();

const isRival = (f: FighterState) => f.id === 1;
/** 'ready' in a track means this fighter's own stance. Each man has one, and it breathes. */
function stance(f: FighterState, time: number, o: Row): Row {
  o.set(isRival(f) ? ROWS.readyRival : ROWS.ready);
  const br = Math.sin(time * 2.3 + f.id * 1.9), tired = 1 + 1.6 * (1 - unit(f.dum / Math.max(1, f.dumMax)));
  o[HIP] += br * .007 * tired; o[LEAN] += br * 1.1 * tired; o[HEAD] -= br * .8 * tired; o[HFY] += br * .012 * tired; o[HBY] += br * .010 * tired; o[W] += Math.sin(time * 1.15 + f.id) * 2.2;
  return o;
}
const TA = row(), TB = row();
const rowOf = (k: KeyName, f: FighterState, time: number, tmp: Row): Row => (k === 'ready' ? stance(f, time, tmp) : ROWS[k]);
function play(tr: Track, t: number, f: FighterState, time: number, o: Row): Row {
  t = unit(t);
  let i = 1; while (i < tr.length - 1 && t > tr[i][0]) i++;
  const a = tr[i - 1], b = tr[i], A = rowOf(a[1], f, time, TA), B = rowOf(b[1], f, time, TB);
  if (b[1] === 'ready' || b[1] === 'stand') { TB.set(B); TB[W] = nearestTurn(TB[W], A[W]); return mixRow(A, TB, (b[2] ?? both)(unit((t - a[0]) / Math.max(1e-6, b[0] - a[0]))), o); }
  return mixRow(A, B, (b[2] ?? both)(unit((t - a[0]) / Math.max(1e-6, b[0] - a[0]))), o);
}

function attack(id: ActionId, f: FighterState, time: number, o: Row): void {
  const A = ATTACKS[id]!; let st = f.stage, t = f.stageT;
  if (st === 'none') { const [a, b] = SPLIT[id]!; if (t < a) { st = 'startup'; t /= a; } else if (t < b) { st = 'active'; t = (t - a) / (b - a); } else { st = 'recovery'; t = (t - b) / (1 - b); } }
  if (st === 'active') play(A.active, t, f, time, o);
  else if (st === 'recovery') play(A.recovery, Math.pow(t, TIMING.settle), f, time, o);
  else {
    const n = t > 0 && f.stage === 'startup' ? clamp((f.actionTick + 1) / t, A.n * .3, A.n * 6) : A.n, cut = clamp(TIMING.swingTicks * (A.swing ?? 1) / n, .03, .45), at = 1 - cut;
    if (f.stage === 'startup') t = Math.max(0, t - 1 / n);                                  // back to the start of the tick, so the blade arrives with the first active one
    if (t <= at) play(A.wind, t / at, f, time, o); else play(A.cut, (t - at) / cut, f, time, o);
    /* a long tell is not a frozen one: he goes on winding, a little deeper all the way to the cut */
    const deep = t <= at && id !== 'roar' ? smooth(.45, 1, t / at) * unit((n - A.n) / 18) : 0;
    if (deep) { o[LEAN] -= 4 * deep; o[HIP] -= .025 * deep; o[HFX] -= .04 * deep; o[W] += (id === 'light2' ? -7 : 9) * deep; }
    if (id === 'heavy' && f.charge > 0 && t <= at) o.set(ROWS.coilFull);             // released from a held charge: he is already wound
    if (id === 'finisher' && t > .7 && t <= at) o[HFY] += Math.sin(time * 60) * .006; // the strain at the top
  }
}

/* ---- a cut that a raised guard stops */
interface Stop3 { far: Row; near: Row; kick: Row; ticks: number }
const BLOCKED: Partial<Record<ActionId, Stop3>> = {
  light1: { far: ROWS.stop1Far, near: ROWS.stop1Near, kick: ROWS.kick1, ticks: 5 }, light2: { far: ROWS.stop2Far, near: ROWS.stop2Near, kick: ROWS.kick2, ticks: 5 },
  light3: { far: ROWS.stop3Far, near: ROWS.stop3Near, kick: ROWS.kick3, ticks: 5 }, heavy: { far: ROWS.stopHFar, near: ROWS.stopHNear, kick: ROWS.kickH, ticks: 7 },
};
/* poseFor is given one man at a time, but where a blade stops depends on how far off the other one is. Each call
   leaves its fighter's place here for the other to read. */
const SEEN = [{ x: 0, time: -9 }, { x: 0, time: -9 }], USUAL_GAP = 1.45;
const size = (id: FighterId) => ARENAS.field_dusk.looks[id].height / 1.75;
const PA = makeSkel(), PD = makeSkel(), probe = { x: 0, ground: 0, scale: 1, facing: 1, weapon: 'gandasa', look: ARENAS.field_dusk.looks[0], mode: 'ink' } as DrawFigure;
const S = row();

/** 0 near .. 1 far: the stop at which the belly of the blade touches the shaft the other man is holding up. */
function stopFor(f: FighterState, B: Stop3, time: number): number {
  const foe = SEEN[1 - f.id], gap = Math.abs(time - foe.time) < .25 ? clamp(Math.abs(foe.x - f.x), .6, 2.4) : USUAL_GAP;
  probe.look = ARENAS.field_dusk.looks[1 - f.id]; probe.x = gap; probe.facing = -1; solveRow(probe, ROWS.jolt, PD);
  probe.look = ARENAS.field_dusk.looks[f.id]; probe.x = 0; probe.facing = 1;
  const slope = (PD.tip[0] - PD.butt[0]) / (PD.tip[1] - PD.butt[1]), bite = .05 * size(f.id);
  let lo = 0, hi = 1;
  for (let i = 0; i < 9; i++) {
    const u = (lo + hi) / 2; solveRow(probe, mixRow(B.near, B.far, u, S), PA);
    let x = PA.tip[0] - PA.dir[0] * bite, y = PA.tip[1] - PA.dir[1] * bite;
    if (y < PD.tip[1]) { x += (PD.tip[1] - y) * PA.dir[0] / PA.dir[1]; y = PD.tip[1]; }      // too close for the blade: his shaft lands on the top of the guard
    if (x < PD.butt[0] + slope * (clamp(y, PD.tip[1], PD.butt[1]) - PD.butt[1])) lo = u; else hi = u;
  }
  return (lo + hi) / 2;
}

function blocked(f: FighterState, m: Memory, time: number, o: Row): void {
  const B = BLOCKED[f.action]!;
  if (m.stop < 0) { m.stop = stopFor(f, B, time); m.stopTick = f.stage === 'active' ? f.actionTick : f.actionTick - B.ticks; }
  const k = f.actionTick - m.stopTick;
  mixRow(B.near, B.far, m.stop, S);
  /* the first tick is iron on iron, and hit stop holds it. Then the shaft jumps back past where it will rest */
  mixRow(S, B.kick, k <= 0 ? 0 : easeOutBack(unit(k / B.ticks), 1.9), o);
  if (k > 0 && k < 12) { const q = Math.sin(k * 2.6) * Math.exp(-k * .3); o[HFY] += q * .03; o[W] += q * 5; }       // the sting in the hands
  if (f.stage === 'recovery') { const r = smooth(.3, 1, f.stageT); if (r > 0) { stance(f, time, Q); Q[W] = nearestTurn(Q[W], o[W]); mixRow(o, Q, r, o); if (f.action === 'light2') o[HFX] -= .5 * Math.sin(Math.PI * r); } }      // the low blade is drawn in as it comes up, not poked through the guard
}

/** Feet that do not slide: half a cycle on the ground travelling back at walking speed, half a cycle lifted forward. */
function gait(f: FighterState, k: number, o: Row): void {
  const a = GAIT.step, ph = f.x * f.facing / (4 * a), dir = f.vx * f.facing < 0 ? -1 : 1;
  for (let i = 0; i < 2; i++) {
    let p = ph + i * .5; p -= Math.floor(p);
    const down = p < .5, x = down ? a * (1 - 4 * p) : a * (-1 + 4 * (p - .5)), lift = down ? 0 : Math.sin((p - .5) * TAU) * GAIT.lift;
    const X = i ? FBX : FFX, Y = i ? FBY : FFY; o[X] += (x + .02 * dir - o[X]) * k; o[Y] += (lift - o[Y]) * k;
  }
  o[HIP] += (.018 * Math.cos(ph * 2 * TAU + Math.PI) - .008) * k; o[LEAN] += (dir > 0 ? 5 : -5) * k;
  const sw = Math.cos(ph * TAU) * k; o[HFY] += sw * .012; o[HBX] -= sw * .14 * (1 - o[HOLD]); o[W] += sw * 2.5;
}

export function poseFor(f: FighterState, time: number): RigPose {
  const o = P, t = unit(f.stageT), n = f.actionTick;
  let m = memory.get(f);
  if (!m) memory.set(f, m = { action: f.action, tick: n, time, last: row(), from: row(), fading: false, low: false, start: n, turn: 0, dodge: 0, stop: -1, stopTick: 0 });
  else if (m.action !== f.action || n < m.tick) {
    /* only a change seen as it happens is worth easing from; after a reset or a rewind start clean */
    m.fading = time >= m.time && time - m.time < .25; if (m.fading) m.from.set(m.last); m.low = m.fading && m.from[HIP] < .4; m.start = n; m.turn = NaN; m.dodge = 0; m.stop = -1;
  }

  const at = SEEN[f.id]; at.x = f.x; at.time = time;

  switch (f.action) {
    case 'idle': stance(f, time, o); break;
    case 'walk': stance(f, time, o); gait(f, unit(Math.abs(f.vx) / GAIT.fullSpeed) * unit((n + 1) / 6), o); break;
    case 'light1': case 'light2': case 'light3': case 'heavy': case 'finisher': case 'roar': if (f.rebound && BLOCKED[f.action]) blocked(f, m, time, o); else attack(f.action, f, time, o); break;
    case 'heavyCharge': {
      /* the same road the tapped heavy takes, so letting go early does not show a seam */
      const c = unit(f.charge), up = unit(n / 13);
      play(ATTACKS.heavy!.wind, Math.min(.66, n / 25.8), f, time, o); mixRow(o, ROWS.coilFull, smooth(.25, 1, c), o);
      const q = Math.sin(time * 70) * (.2 + c) * up; o[HFY] += q * .006; o[LEAN] += q * .5; o[W] += Math.sin(time * 53) * 1.6 * c;   // muscles shaking under the load
      break;
    }
    case 'guard': o.set(ROWS.brace); if (f.stage === 'recovery') { stance(f, time, Q); mixRow(o, Q, easeInOut(t), o); } o[HIP] += Math.sin(time * 2.6) * .005; o[HFY] += Math.sin(time * 2.6) * .006; break;
    case 'guardHit': case 'parry': case 'parried': case 'stagger': play(HELD[f.action]!, t, f, time, o); break;
    case 'hit': play(Math.max(0, f.hitTick) % 2 ? HIT_LOW : HIT_HIGH, t, f, time, o); break;
    case 'dodge': {
      const s = Math.sign(f.vx * f.facing); if (s) m.dodge = s;
      const K = m.dodge > 0 ? ROWS.slip : ROWS.hop, inn = easeOut(unit(t / .16)), back = smooth(.6, 1, t);
      stance(f, time, Q); mixRow(Q, K, inn * (1 - back), o); o[AIR] = (K[AIR] + .07 * Math.sin(Math.PI * unit(t / .6)) * (m.dodge > 0 ? 0 : 1)) * inn * (1 - back);
      break;
    }
    case 'broken': {
      /* he folds, then one knee goes, and he hangs on the shaft. Rises again if nobody comes */
      const fold = easeOutBack(unit(n / 9), 1.2), drop = smooth(16, 34, n), rise = smooth(.93, 1, t);
      stance(f, time, Q); mixRow(Q, ROWS.broken, fold, o); mixRow(o, ROWS.kneel, drop, o);
      const sway = Math.sin(n * .045) * unit(n / 20), pant = Math.sin(time * 5.2); o[LEAN] += sway * 6 + pant * 1.6; o[HEAD] += sway * 5 - pant * 2; o[HIP] += pant * .006; o[HBX] += sway * .08; o[FFX] -= sway * .03; o[FBX] -= sway * .03;
      if (rise) mixRow(o, Q, rise, o);
      break;
    }
    case 'executed': {
      /* stage 'startup' (or the first part of the whole): on his knees, lifting his face to it. Then it lands */
      const wait = f.stage === 'startup' || (f.stage === 'none' && t < SPLIT.finisher![0]);
      if (wait) { mixRow(ROWS.kneel, ROWS.offered, smooth(4, 24, n), o); o[LEAN] += Math.sin(time * 5) * 1.2; }
      else { const u = f.stage === 'none' ? (t - SPLIT.finisher![0]) / (1 - SPLIT.finisher![0]) : f.stage === 'active' ? t * .5 : .5 + t * .5; mixRow(ROWS.struck, ROWS.sprawl, smooth(.1, .5, u), o); }      // down on his haunches by the last active tick: the picture may be held there
      break;
    }
    case 'down': {
      const a = unit(n / 14); if (m.low) mixRow(m.from, ROWS.lying, easeInOut(unit(n / 20)), o);
      else { mixRow(ROWS.struck, ROWS.falling, a * a, o); const b = unit((n - 12) / 12); if (b > 0) mixRow(o, ROWS.lying, easeInOut(b), o); }
      const hop = unit((n - 24) / 10); if (hop < 1 && hop > 0) o[HIP] += Math.sin(hop * Math.PI) * .035;      // one small bounce
      break;
    }
    case 'victory': {
      stance(f, time, Q); mixRow(Q, ROWS.hoist, easeOutBack(unit(n / 20), 1), o);
      const slam = unit((n - 34) / 5); if (slam > 0) mixRow(o, ROWS.stand, slam * slam, o);
      const set = n - 39; if (set > 0) { o[HIP] -= .05 * Math.exp(-set * .16) * Math.cos(set * .25); o[LEAN] += 7 * Math.exp(-set * .14); const br = Math.sin(time * 2.1); o[HIP] += br * .006; o[LEAN] -= br * 1.2; }
      break;
    }
    case 'opener_walk': o.set(ROWS.shoulder); { const br = Math.sin(time * 2 + f.id); o[HIP] += br * .005; o[LEAN] += br * .8; } gait(f, unit(Math.abs(f.vx) / GAIT.fullSpeed), o); break;
    case 'opener_breath': {
      const u = t, br = Math.sin(time * 34) * .004 * smooth(.8, 1, u);
      o.set(ROWS.inhale); o[LEAN] = 4 - 16 * u; o[HEAD] = 6 - 18 * u; o[HIP] = .83 + .055 * u + br; o[HBX] = -.10 - .30 * u; o[HBY] = .52 - .18 * u; o[HFY] = .40 + .06 * u + br;
      break;
    }
    case 'opener_roar': {
      mixRow(ROWS.inhale, ROWS.lalkar, easeOutBack(unit((n + 1) / 5), 2), o); const q = Math.sin(time * 64) * .5 * Math.exp(-n * .03); o[LEAN] += q; o[HEAD] += q * 2; o[HBY] += q * .01;
      break;
    }
    case 'opener_flinch': mixRow(ROWS.flinch, stance(f, time, Q), smooth(14, 40, n), o); break;
    case 'opener_clash': {
      const u = f.stage === 'startup' ? t * .4 : f.stage === 'none' ? t : .4 + .6 * t;
      if (u < .3) mixRow(stance(f, time, Q), ROWS.coil1, easeOut(u / .3), o); else if (u < .4) mixRow(ROWS.coil1, ROWS.clash, (u - .3) / .1, o);
      else { o.set(ROWS.clash); const q = Math.sin(time * 58); o[LEAN] += q * .6; o[HFX] += q * .005; }                                 // blade locked on blade
      break;
    }
  }

  const fade = FADE[f.action];
  /* The blade takes the short way round into a new action, and w stays continuous for whoever draws a trail from it. */
  if (Number.isNaN(m.turn)) m.turn = m.fading ? nearestTurn(o[W], m.from[W]) - o[W] : 0;
  o[W] += m.turn;
  if (m.fading) { const u = (n - m.start + 1) / fade; if (u < 1) mixRow(m.from, o, easeInOut(u), o); else m.fading = false; }
  m.action = f.action; m.tick = n; m.time = time; m.last.set(o);
  return toPose(o);
}

/* ---- the drummer */
export const DRUM = tuning('rig.drummer', { swing: .62, doubleSwing: 1, heartbeatSwing: .34 });
/** Height of a stick over one stroke: down at 0, floats up, hangs, and falls faster than it rose. */
const lift = (p: number) => { p -= Math.floor(p); return p < .62 ? easeOut(p / .62) : 1 - Math.pow((p - .62) / .38, 2.4); };

export function drummerPose(phase: number, state: DrummerState): RigPose {
  const o = P, p = phase - Math.floor(phase), hit = Math.exp(-p * 9);
  o.set(ROWS.drumRest);
  if (state === 'stop') { o[HEAD] = -6; o[LEAN] = 2; o[HFX] = .44; o[HFY] = .20; return toPose(o); }        // hands on the skins, watching
  if (state === 'dagga') {
    /* one blow with everything, and the arms fly up off it */
    const up = easeOut(unit((p - .06) / .5)); mixRow(ROWS.drumDown, ROWS.drumHigh, up, o); if (p < .12) o[HIP] -= .05 * (1 - p / .12); return toPose(o);
  }
  const amp = state === 'double' ? DRUM.doubleSwing : state === 'groove' ? DRUM.swing : DRUM.heartbeatSwing;
  const a = lift(state === 'double' ? p * 2 : p) * amp, c = state === 'heartbeat' ? 0 : lift(state === 'double' ? p * 2 + .5 : p + .5) * amp * .8;
  const D = ROWS.drumDown, U = state === 'double' ? ROWS.drumHigh : ROWS.drumUp;
  mixRow(D, U, a * .5, o);                                                       // the body rides the big arm
  for (let i = HFX; i <= HFY; i++) o[i] = D[i] + (U[i] - D[i]) * a;
  for (let i = HBX; i <= HBY; i++) o[i] = D[i] + (U[i] - D[i]) * c;
  o[HIP] -= hit * .025 * amp; o[LEAN] += hit * 3; o[HEAD] += hit * 6;
  if (state === 'double') { const s = Math.sin(p * TAU); o[FFY] = Math.max(0, s) * .07; o[FBY] = Math.max(0, -s) * .07; }   // he starts to dance
  return toPose(o);
}
