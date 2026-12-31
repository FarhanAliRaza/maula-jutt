import { describe, expect, it } from 'vitest';
import type { CameraState, DuelState, FighterState, RigJoints } from '../core/contracts';
import { ARENAS } from '../core/arenas';
import { createCamera, projectWorld, seesPastEdge, setView, type View } from './camera';
import { crossing, landing } from './contact';
import { createPool, K } from './particles';
import { createTrail } from './trail';

const A = ARENAS.field_dusk, V = (): View => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 });
const rest: CameraState = { x: 0, y: 0, zoom: 1, shakeX: 0, shakeY: 0, tilt: 0 };
const man = (id: 0 | 1, x: number) => ({ id, x, y: 0, action: 'idle', stage: 'none', stageT: 0, tell: null, charge: 0, facing: id ? -1 : 1 }) as unknown as FighterState;
const duel = (a: number, b: number, phase = 'fight') => ({ phase, phaseTick: 0, fighters: [man(0, a), man(1, b)] }) as unknown as DuelState;

describe('project', () => {
  it('puts feet on the painted ground at rest', () => { for (const B of Object.values(ARENAS)) { const [x, y] = projectWorld(setView(V(), B, rest), B, 0, 0); expect(x).toBeCloseTo(B.centreX); expect(y).toBeCloseTo(B.groundY); } });
  it('scales about the frame centre and pans in metres', () => {
    const v = setView(V(), A, { ...rest, zoom: 1.5, x: 1 }), [x0] = projectWorld(v, A, 1, 0), [x1] = projectWorld(v, A, 2, 0);
    expect(x0).toBeCloseTo(320); expect(x1 - x0).toBeCloseTo(A.pxPerM * 1.5);
  });
  it('tilt turns about the frame centre and shake moves everything', () => { const v = setView(V(), A, { ...rest, tilt: 90, shakeX: 5 }); expect(v.a * 320 + v.c * 180 + v.e).toBeCloseTo(325); expect(v.b * 320 + v.d * 180 + v.f).toBeCloseTo(180); });
  it('knows when it looks past the picture', () => { expect(seesPastEdge(setView(V(), A, { ...rest, zoom: 1.01 }))).toBe(false); expect(seesPastEdge(setView(V(), A, { ...rest, shakeX: 4 }))).toBe(true); });
});

describe('camera', () => {
  it('keeps both men in frame with their feet low, wherever they stand', () => {
    for (const [a, b] of [[-3.5, 3.1], [-4.1, -3.5], [3.4, 4.1], [-.5, .5], [-2, 1]]) {
      const cam = createCamera(), s = duel(a, b); for (let i = 0; i < 200; i++) cam.update(s, A, 1 / 60, 1);
      for (const x of [a, b]) { const [X, Y] = projectWorld(cam.view, A, x, 0); expect(X).toBeGreaterThan(20); expect(X).toBeLessThan(620); expect(Y).toBeGreaterThan(300); expect(Y).toBeLessThan(335); }
      expect(cam.state.zoom).toBeGreaterThanOrEqual(1); expect(cam.state.zoom).toBeLessThan(1.6);
    }
  });
  it('shakes after a blow, settles, and does not shake at all when the player turns it off', () => {
    const e = { type: 'dumBreak', tier: 4, fighter: 1, by: 0, x: 0, y: 1, hitstop: 12 } as const, on = createCamera(), off = createCamera(), s = duel(-1, 1); let most = 0;
    on.event(e, A); off.event(e, A);
    for (let i = 0; i < 150; i++) { on.update(s, A, 1 / 60, 1); off.update(s, A, 1 / 60, 0); most = Math.max(most, Math.abs(on.state.shakeX)); expect(off.state.shakeX).toBeCloseTo(0); expect(off.state.tilt).toBeCloseTo(0); }
    expect(most).toBeGreaterThan(5); expect(Math.abs(on.state.shakeX)).toBeLessThan(.2);
  });
  it('holds still while paused', () => { const cam = createCamera(), s = duel(-1, 1); cam.update(s, A, 1 / 60, 1); cam.trauma = 1; cam.update(s, A, 0, 1); const x = cam.state.shakeX; cam.update(s, A, 0, 1); expect(cam.state.shakeX).toBe(x); });
});

describe('trail', () => {
  it('returns the last ticks oldest first, through the camera, and survives wrapping', () => {
    const t = createTrail(100); for (let i = 0; i < 250; i++) t.push(i, 0, 0, 0, i, i);
    const p = t.screen(setView(V(), A, { ...rest, shakeX: 7 }), 90);
    expect(p.length).toBe(91); expect(p[0].tick).toBe(159); expect(p.at(-1)).toMatchObject({ tick: 249 }); expect(p.at(-1)!.x).toBeCloseTo(256);
  });
});

describe('particles', () => {
  it('never grows, holds delayed pieces in place, and lets paint stay where it lands', () => {
    const p = createPool(8); for (let i = 0; i < 50; i++) p.emit(K.Spark, 0, 0, 1, 0, 10, 1, ''); expect(p.count()).toBe(8); p.step(11, 100); expect(p.count()).toBe(0);
    const s = p.emit(K.Shard, 0, 0, 1, 0, 30, 1, ''); s.age = -5; p.step(3, 100); expect(s.x).toBe(0); p.step(4, 100); expect(s.x).toBeCloseTo(2);
    const d = p.emit(K.Paint, 0, 98, 0, 3, 200, 1, ''); d.grav = .2; for (let i = 0; i < 10; i++) p.step(1, 100); expect(d.landed).toBe(true); expect(d.on).toBe(true);
  });
});

describe('contact', () => {
  const J = (o: Partial<RigJoints>) => ({ chest: [0, 0], handF: [0, 0], tip: null, butt: null, ...o }) as RigJoints;
  it('finds where two shafts cross, on the defender\'s', () => { const p = crossing(J({ butt: [0, 0], tip: [10, 0] }), J({ butt: [6, 12], tip: [6, -12] }), [0, 0]); expect(p[0]).toBeCloseTo(6); expect(p[1]).toBeCloseTo(0); });
  it('puts a clean hit on the blade when it touches him and on his chest when it does not', () => {
    const near = landing(J({ butt: [0, 0], tip: [20, 0] }), J({ chest: [15, 4] }), 10, [0, 0]); expect(near).toEqual([15, 0]);
    expect(landing(J({ butt: [0, 0], tip: [20, 0] }), J({ chest: [60, 4] }), 10, [0, 0])).toEqual([60, 4]);
  });
});
