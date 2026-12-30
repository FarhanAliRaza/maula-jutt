import { describe, expect, it } from 'vitest';
import { rng } from '../core/math';
import { TickClock } from './clock';
const K = () => ({ settle: .5, snapMs: 40 });
describe('TickClock', () => {
  it('maps ticks to audio time and back', () => {
    const c = new TickClock(60, K()); expect(c.observe(10, 30, 1 / 60)).toBe(true);
    expect(c.timeOf(30)).toBeCloseTo(10, 9); expect(c.timeOf(90)).toBeCloseTo(11, 9); expect(c.tickAt(c.timeOf(77.5))).toBeCloseTo(77.5, 9);
    c.early = .01; expect(c.timeOf(30)).toBeCloseTo(9.99, 9); expect(c.tickAt(c.timeOf(77.5))).toBeCloseTo(77.5, 9);
  });
  it('holds within 2 ms while frames wobble by 6 ms', () => {
    const c = new TickClock(60, K()), r = rng(4); let worst = 0;
    for (let i = 0; i < 1200; i++) { const t = 5 + i / 60; c.observe(t + (r() - .5) * .012, i, 1 / 60); if (i > 30) worst = Math.max(worst, Math.abs(c.timeOf(i) - t)); }
    expect(worst).toBeLessThan(.002);
  });
  it('jumps, and says so, after a pause; follows a slow drift without jumping', () => {
    const c = new TickClock(60, K()); c.observe(0, 0, 1 / 60); expect(c.observe(1 / 60, 1, 1 / 60)).toBe(false);
    expect(c.observe(3, 2, 1 / 60)).toBe(true); expect(c.timeOf(2)).toBeCloseTo(3, 9);
    for (let i = 1; i < 2000; i++) expect(c.observe(3 + i / 60 * 1.001, 2 + i, 1 / 60)).toBe(false);
  });
});
