import { describe, expect, it } from 'vitest';
import { ARENAS } from '../core/arenas';
import type { ActionId, DrawFigure, DrummerState, FighterState, Pose, Stage, Vec2 } from '../core/contracts';
import { KEY_NAMES, createRig } from './index';
import { row, toPose, toRow } from './pose';
import { ik } from './skeleton';

const rig = createRig();
const ACTIONS: ActionId[] = ['idle', 'walk', 'light1', 'light2', 'light3', 'heavyCharge', 'heavy', 'guard', 'guardHit', 'parry', 'parried', 'dodge', 'roar', 'hit', 'stagger', 'broken', 'finisher', 'executed', 'down', 'victory', 'opener_walk', 'opener_breath', 'opener_roar', 'opener_flinch', 'opener_clash'];
const man = (action: ActionId, stage: Stage = 'none', stageT = 0, actionTick = 0): FighterState => ({ id: 0, x: .3, y: 0, vx: 0, facing: 1, weapon: 'gandasa', action, actionTick, stage, stageT, moveId: null, combo: 0, charge: 0, dum: 100, dumMax: 100, josh: 0, invulnerable: false, guarding: false, perfectWindow: false, hitTick: -1, tell: null, rebound: false });
const place = (pose: Pose, o: Partial<DrawFigure> = {}): DrawFigure => ({ x: 100, ground: 300, scale: 65, facing: 1, pose, weapon: 'gandasa', look: ARENAS.field_dusk.looks[0], mode: 'paint', ...o });
const numbers = (v: unknown): number[] => (typeof v === 'number' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(numbers) : []);
const dist = (a: Vec2, b: Vec2) => Math.hypot(a[0] - b[0], a[1] - b[1]);

describe('two-bone reach', () => {
  const S: Vec2 = [10, 20], mid: Vec2 = [0, 0], end: Vec2 = [0, 0];
  it('keeps both bones their length and gets to a target it can reach', () => {
    for (const [x, y] of [[40, 20], [10, 55], [-15, 0], [22, 33]]) { ik(S, x, y, 31, 29, 1, mid, end); expect(dist(S, mid)).toBeCloseTo(31, 4); expect(dist(mid, end)).toBeCloseTo(29, 4); expect(dist(end, [x, y])).toBeLessThan(1e-6); }
  });
  it('stretches toward a target out of reach, and survives one on the shoulder itself', () => {
    ik(S, 500, 20, 31, 29, 1, mid, end); expect(dist(S, end)).toBeLessThanOrEqual(60); expect(dist(S, end)).toBeGreaterThan(59.8); expect(end[1]).toBeCloseTo(20);
    ik(S, 10, 20, 31, 29, 1, mid, end); expect(numbers([mid, end]).every(Number.isFinite)).toBe(true);
  });
});

describe('poses', () => {
  it('blend gives back its ends and a middle', () => {
    const a = rig.key('guard'), b = rig.key('recoil');
    const near = (p: Pose, q: Pose) => { const x = toRow(p, row()), y = toRow(q, row()); x.forEach((v, i) => expect(v).toBeCloseTo(y[i], 9)); };
    near(rig.blend(a, b, 0), a); near(rig.blend(a, b, 1), b);
    expect(rig.blend(a, b, .5).lean).toBeCloseTo((a.lean + b.lean) / 2);
  });
  it('a blend from both hands to one hand does not jump', () => {
    const a = rig.key('ready'), b = rig.key('reel'); let was = rig.solve(place(a)).handB;
    for (let i = 1; i <= 40; i++) { const at = rig.solve(place(rig.blend(a, b, i / 40))).handB; expect(dist(at, was)).toBeLessThan(6); was = at; }
  });
  it('survives a trip through the working row', () => { for (const k of KEY_NAMES) { const r = toRow(rig.key(k), row()); expect(toRow(toPose(r), row())).toEqual(r); } });
  it('knows the plan page names and complains about others', () => {
    for (const k of ['shoulder', 'plant', 'windup', 'swing', 'contact', 'follow', 'guard', 'recoil', 'broken', 'roar', 'kushti', 'lift', 'drum', 'bossUp', 'limp']) expect(KEY_NAMES).toContain(k);
    expect(() => rig.key('nobody')).toThrow(); const k = rig.key('guard'); k.lean = 99; expect(rig.key('guard').lean).not.toBe(99);
  });
  it('keeps hands, feet and blade out of the ground in every key pose', () => {
    for (const k of KEY_NAMES) { const J = rig.solve(place(rig.key(k))); for (const p of [J.handF, J.handB, J.footF, J.footB, J.tip, J.butt]) if (p) expect(p[1], k).toBeLessThan(300 + .06 * 65); }
  });
  it('mirrors when he turns round, and a fall on the back goes behind him', () => {
    const a = rig.solve(place(rig.key('contact'))), b = rig.solve(place(rig.key('contact'), { facing: -1 })); expect(a.tip![0] - 100).toBeCloseTo(100 - b.tip![0]);
    for (const f of [1, -1] as const) expect(Math.sign(rig.solve(place({ ...rig.key('plant'), rot: -90 }, { facing: f })).head[0] - 100)).toBe(-f);
  });
});

describe('poseFor', () => {
  it('is finite for every action, stage and progress', () => {
    for (const a of ACTIONS) for (const st of ['none', 'startup', 'active', 'recovery'] as Stage[]) for (let i = 0; i <= 12; i++) for (const n of [0, i, i * 14]) {
      const f = man(a, st, i / 12, n); f.charge = i / 12; f.vx = (i - 6) / 100; f.hitTick = i;
      const p = createRig().poseFor(f, i / 7); expect(numbers(p).every(Number.isFinite), `${a} ${st} ${i}`).toBe(true); expect(numbers(rig.solve(place(p))).every(Number.isFinite)).toBe(true);
    }
  });
  it('winds up backwards, and the blade is on the man on the first active tick', () => {
    for (const [a, n, m] of [['light1', 9, 3], ['light2', 8, 3], ['light3', 12, 4], ['heavy', 22, 4], ['finisher', 34, 6]] as [ActionId, number, number][]) {
      const f = man(a), tips: number[] = [];
      for (let i = 0; i < n + 1; i++) { f.actionTick = i; f.stage = i < n ? 'startup' : 'active'; f.stageT = i < n ? (i + 1) / n : 1 / m; tips.push((rig.solve(place(rig.poseFor(f, i / 60))).tip![0] - 100) / 65); }
      expect(Math.min(...tips), a).toBeLessThan(-.6); expect(tips[n], a).toBeGreaterThan(1.3); expect(tips[n - 3], a).toBeLessThan(0);
    }
  });
  it('a blocked blade stops at the raised shaft from any distance, both ways round, then goes back', () => {
    for (const id of [0, 1] as const) for (const gap of [1.1, 1.45, 1.75]) for (const [a, n, m] of [['light1', 13, 3], ['light2', 29, 3], ['light3', 12, 4], ['heavy', 32, 4]] as [ActionId, number, number][]) {
      const r = createRig(), dir = id ? -1 : 1, f = man(a), d = man('guard'); f.id = id; f.x = 0; f.facing = dir; d.id = id ? 0 : 1; d.x = gap * dir; d.facing = -dir as 1 | -1;
      const at = (s: FighterState, t: number) => r.solve({ ...place(r.poseFor(s, t)), x: 100 + s.x * 65, facing: s.facing, look: ARENAS.field_dusk.looks[s.id] });
      for (let i = 0; i < n; i++) { f.actionTick = i; f.stage = 'startup'; f.stageT = (i + 1) / n; at(d, i / 60); at(f, i / 60); }
      f.actionTick = n; f.stage = 'active'; f.stageT = 1 / m; f.rebound = true; d.action = 'guardHit'; d.stageT = .1;
      const D = at(d, n / 60), A = at(f, n / 60), [t, b] = [D.tip!, D.butt!], [T, H] = [A.tip!, A.butt!], y = Math.max(T[1], t[1]);
      const mine = H[0] + (T[0] - H[0]) * (y - H[1]) / (T[1] - H[1] || 1e-9), his = b[0] + (t[0] - b[0]) * (Math.min(b[1], y) - b[1]) / (t[1] - b[1]);
      const why = `${a} from ${id} at ${gap}`; expect(Math.abs(mine - his) / 65, why).toBeLessThan(.12); expect((300 - T[1]) / 65, why).toBeGreaterThan(.95);
      f.stageT = 1; f.actionTick = n + m - 1; expect((at(f, (n + m - 1) / 60).tip![0] - A.tip![0]) * dir / 65, why).toBeLessThan(-.1);
    }
  });
  it('eases into a new action instead of jumping, except for a blow', () => {
    const f = man('light1', 'recovery', .1, 14); rig.poseFor(f, 1); const from = rig.solve(place(rig.poseFor(f, 1))).handF;
    f.action = 'idle'; f.stage = 'none'; f.actionTick = 0; expect(dist(rig.solve(place(rig.poseFor(f, 1.016))).handF, from)).toBeLessThan(5);
  });
  it('reads the same state the same way twice', () => { const f = man('hit', 'none', .2, 4); expect(rig.poseFor(f, 2)).toEqual(rig.poseFor(f, 2)); });
});

describe('the drummer', () => {
  const D = (p: number, s: DrummerState) => { const J = rig.solve(place(rig.drummerPose(p, s), { weapon: 'dhol', look: ARENAS.field_dusk.looks[2] })); return { gap: dist(J.tip!, J.butt!), y: J.tip![1] }; };
  it('has the stick on the skin at phase 0 and off it between beats', () => {
    for (const s of ['heartbeat', 'groove', 'double', 'dagga'] as DrummerState[]) { expect(D(0, s).gap, s).toBeLessThan(.13 * 65); expect(D(.3, s).gap, s).toBeGreaterThan(.15 * 65); }
    expect(D(.999, 'groove').gap).toBeLessThan(.15 * 65);
  });
  it('swings bigger in double time and not at all in a stop', () => {
    const reach = (s: DrummerState) => { let lo = 1e9, hi = -1e9; for (let i = 0; i < 40; i++) { const y = D(i / 40, s).y; lo = Math.min(lo, y); hi = Math.max(hi, y); } return hi - lo; };
    expect(reach('double')).toBeGreaterThan(reach('groove') * 1.3); expect(reach('groove')).toBeGreaterThan(reach('heartbeat') * 1.3); expect(reach('stop')).toBeLessThan(.01);
  });
});
