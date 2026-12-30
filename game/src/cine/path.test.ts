import { describe, expect, it } from 'vitest';
import type { TrailPoint, Vec2 } from '../core/contracts';
import { beatAt } from './beats';
import { designedStroke, extractSwing, fitPath, pathLength, progressAt, quietestBox, readsAsCut, resample, standAtEnd, STROKE_POINTS, strokeFromTrail, turning } from './path';

const BOX = { x: 50, y: 30, w: 540, h: 300 };
/** A slow wind-up, a fast swing over an arc, then a freeze: what a finisher leaves behind. */
function cleave(swingTicks = 8): TrailPoint[] {
  const out: TrailPoint[] = []; let tick = 0;
  const at = (a: number) => out.push({ x: 300 + Math.cos(a) * 90, y: 200 + Math.sin(a) * 90, tick: tick++ });
  for (let i = 0; i < 40; i++) at(-2.0 - i * .012);
  for (let i = 1; i <= swingTicks; i++) at(-2.47 + 2.7 * i / swingTicks);
  for (let i = 0; i < 20; i++) out.push({ ...out[out.length - 1], tick: tick++ });
  return out;
}

describe('beat lookup', () => {
  const beats = { black: 15, stroke: 45, hoarding: 90, drip: 30, flash: 12 };
  it('finds each beat at its edges', () => {
    expect(beatAt(beats, 0)).toMatchObject({ beat: 'black', tick: 0, t: 0 });
    expect(beatAt(beats, 14)).toMatchObject({ beat: 'black', t: 1 });
    expect(beatAt(beats, 15)).toMatchObject({ beat: 'stroke', tick: 0 });
    expect(beatAt(beats, 60)).toMatchObject({ beat: 'hoarding', tick: 0 });
    expect(beatAt(beats, 150)).toMatchObject({ beat: 'drip', tick: 0 });
    expect(beatAt(beats, 180)).toMatchObject({ beat: 'flash', tick: 0 });
    expect(beatAt(beats, 999)).toMatchObject({ beat: 'flash', tick: 11, t: 1 });
  });
  it('steps over beats of no length', () => expect(beatAt({ ...beats, black: 0 }, 0).beat).toBe('stroke'));
});

describe('the swing', () => {
  it('keeps the swing and drops the wind-up and the freeze', () => {
    const s = extractSwing(cleave());
    expect(s[0].tick).toBeGreaterThanOrEqual(38); expect(s[s.length - 1].tick).toBe(47);
  });
  it('does not join across a cut', () => {
    const t = [...cleave().map(p => ({ ...p, x: p.x + 900 })), ...cleave().map(p => ({ ...p, tick: p.tick + 200 }))];
    expect(pathLength(extractSwing(t).map(p => [p.x, p.y] as Vec2))).toBeLessThan(300);
  });
  it('survives nothing at all', () => { expect(extractSwing([])).toEqual([]); expect(extractSwing([{ x: 1, y: 1, tick: 0 }])).toEqual([]); });
});

describe('a finisher the rival really made', () => {
  /** Facing left: overhead cleave, freeze, then the blade drags back along the ground past his feet. */
  const rival = (): TrailPoint[] => {
    const out: TrailPoint[] = []; let tick = 0; const put = (x: number, y: number, dt = .3) => { tick += dt; out.push({ x, y, tick }); };
    for (let i = 0; i < 20; i++) put(520 + i * .3, 130, 1);
    for (let i = 0; i <= 16; i++) { const a = -.6 - 2.7 * i / 16; put(360 + Math.cos(a) * 180, 230 + Math.sin(a) * 160); }
    for (let i = 0; i < 6; i++) put(out[out.length - 1].x, out[out.length - 1].y, 1);
    for (let i = 1; i <= 16; i++) put(200 + i * 25, 326 - Math.max(0, i - 12) * 14, .2);
    return out;
  };
  it('paints the cleave, not the drag along the ground', () => {
    const s = extractSwing(rival(), -1); expect(s[0].x).toBeGreaterThan(450); expect(s[s.length - 1].x).toBeLessThan(230); expect(Math.min(...s.map(p => p.y))).toBeLessThan(90);
    const { pts, source } = strokeFromTrail(rival(), BOX, 0, -1); expect(source).toBe('swing'); expect(pts[0][0]).toBeGreaterThan(pts[pts.length - 1][0]);
  });
  it('turns down a flat drag and a bowl', () => {
    const flat = Array.from({ length: 12 }, (_, i) => ({ x: 500 - i * 30, y: 326, tick: i })), bowl = Array.from({ length: 14 }, (_, i) => ({ x: 520 - i * 30, y: 200 + 120 * Math.sin(i / 13 * Math.PI), tick: i }));
    for (const t of [flat, bowl]) { const s = strokeFromTrail(t, BOX, 1, -1); expect(s.source).toBe('designed'); expect(s.pts[0][0]).toBeGreaterThan(s.pts[s.pts.length - 1][0]); }
  });
  it('has no designed stroke that sags', () => { for (let v = 0; v < 4; v++) for (const f of [1, -1] as const) expect(readsAsCut(designedStroke(v, f).pts)).toBe(true); });
});

describe('the stroke', () => {
  it('resamples to equal steps', () => {
    const r = resample([{ x: 0, y: 0, tick: 0 }, { x: 10, y: 0, tick: 1 }, { x: 100, y: 0, tick: 2 }], 10);
    expect(r).toHaveLength(11); r.forEach((p, i) => expect(p.x).toBeCloseTo(i * 10)); expect(r[10].tick).toBeCloseTo(2);
  });
  it('fills the box and stays inside it', () => {
    const { pts, source } = strokeFromTrail(cleave(), BOX, 0, 1);
    expect(source).toBe('swing'); expect(pts).toHaveLength(STROKE_POINTS + 1);
    for (const [x, y] of pts) { expect(x).toBeGreaterThan(BOX.x - 1); expect(x).toBeLessThan(BOX.x + BOX.w + 1); expect(y).toBeGreaterThan(BOX.y - 1); expect(y).toBeLessThan(BOX.y + BOX.h + 1); }
    expect(pathLength(pts)).toBeGreaterThan(500);
    expect(pts[0][0]).toBeLessThan(pts[STROKE_POINTS][0]);          // swung to the right, painted to the right
  });
  it('is smooth even when the swing took two ticks', () => {
    const { pts, source } = strokeFromTrail(cleave(3), BOX, 0, 1); expect(source).toBe('swing'); expect(turning(pts)).toBeLessThan(4.4);
  });
  it('falls back when there is nothing to paint', () => {
    for (const t of [[], cleave().slice(0, 1), cleave().map(p => ({ x: p.x * .05, y: p.y * .05, tick: p.tick }))]) expect(strokeFromTrail(t, BOX, 2, -1).source).toBe('designed');
    const [a, b] = [designedStroke(1, 1), designedStroke(1, -1)]; expect(a.pts[0][0]).toBeCloseTo(640 - b.pts[0][0]);
  });
  it('keeps proportions within the allowed stretch', () => {
    const q = fitPath([[0, 0], [100, 100]], { x: 0, y: 0, w: 600, h: 300 }, 1.3); expect((q[1][0] - q[0][0]) / (q[1][1] - q[0][1])).toBeCloseTo(1.3);
  });
  it('runs through its time from 0 to 1 without going back', () => {
    for (const s of [strokeFromTrail(cleave(), BOX, 0, 1), designedStroke(3, 1)]) {
      let last = 0; for (let u = 0; u <= 1.001; u += .02) { const p = progressAt(s.time, u); expect(p).toBeGreaterThanOrEqual(last); last = p; }
      expect(progressAt(s.time, 0)).toBe(0); expect(progressAt(s.time, 1)).toBe(1);
    }
  });
});

describe('composition', () => {
  it('puts the blade on the end of the stroke, sliding the stroke by what is left', () => {
    const s = standAtEnd([500, 300], [[100, -200], [120, -40]], [120, 520], [320, 400], 0);
    expect(s.pose).toBe(1); expect([s.x + 120, s.ground - 40]).toEqual([500 + s.slide[0], 300 + s.slide[1]]);
  });
  it('keeps the word off the men', () => {
    const slots = [{ x: 0, y: 0, w: 100, h: 100 }, { x: 300, y: 0, w: 100, h: 100 }];
    expect(quietestBox(slots, [{ x: 0, y: 0, w: 90, h: 90 }], [], 1)).toBe(1);
    expect(quietestBox(slots, [{ x: 300, y: 0, w: 90, h: 90 }], [], 1)).toBe(0);
  });
});
