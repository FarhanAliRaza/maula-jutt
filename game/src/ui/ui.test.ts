import { describe, expect, it } from 'vitest';
import type { DuelStats } from '../core/contracts';
import { sliderRange } from './lab';
import { MenuNav, Repeater } from './menu';
import { LANGS, STRINGS, t, tokens, type Entry } from './strings';
import { why } from './why';

const none = { move: 0, vert: 0, select: false, back: false } as const;
const stats = (o: Partial<DuelStats> = {}): DuelStats => ({ ticks: 0, hitsLanded: [0, 0], hitsBlocked: [0, 0], perfectRoks: [0, 0], perfectDodges: [0, 0], onBeatHits: [0, 0], playerHitDuring: {}, playerHitBy: {}, ...o });

describe('MenuNav', () => {
  it('is fully usable with left, right and select', () => {
    const n = new MenuNav(); n.reset(['choice', 'range', 'action']);
    expect(n.step({ ...none, move: 1 })).toEqual({ type: 'move' }); expect(n.index).toBe(1);
    expect(n.step({ ...none, select: true })).toEqual({ type: 'grab' });
    expect(n.step({ ...none, move: -1 })).toEqual({ type: 'adjust', dir: -1 }); expect(n.index).toBe(1);
    expect(n.step({ ...none, back: true })).toEqual({ type: 'drop' });
    n.step({ ...none, move: 1 }); expect(n.step({ ...none, select: true })).toEqual({ type: 'select' });
    n.step({ ...none, move: 1 }); expect(n.index).toBe(0); expect(n.step({ ...none, back: true })).toEqual({ type: 'back' });
  });
  it('lets left and right change values once up and down are in use', () => {
    const n = new MenuNav(); n.reset(['action', 'range']); n.step({ ...none, vert: 1 });
    expect(n.step({ ...none, move: 1 })).toEqual({ type: 'adjust', dir: 1 }); n.step({ ...none, vert: -1 }); expect(n.index).toBe(0);
  });
});
describe('Repeater', () => {
  it('steps, waits, repeats, and ignores a key carried over', () => {
    const r = new Repeater(3, 2), out = [1, 1, 1, 1, 1, 1, 0].map(v => r.step(v as 0 | 1)); expect(out).toEqual([1, 0, 0, 1, 0, 1, 0]);
    r.block(); expect(r.step(1)).toBe(0); expect(r.step(0)).toBe(0); expect(r.step(1)).toBe(1);
  });
});
describe('why', () => {
  it('names the mistake and the cure', () => {
    expect(why(stats({ playerHitDuring: { attackStartup: 4, idle: 1 }, playerHitBy: { heavy: 3, light: 2 } }), false, 'en')).toBe('Four of his hits landed while you were winding up a blow. Watch for the back foot: that is his heavy.');
    expect(why(stats(), false, 'en')).toContain('breath');
    expect(why(stats({ perfectRoks: [2, 0] }), true, 'en')).toBe('Two perfect Roks opened him up.');
  });
  it('fills every placeholder in every language', () => {
    for (const l of LANGS) for (const k of ['idle', 'walk', 'attackStartup', 'attackRecovery', 'guardBroken', 'dodgeRecovery', 'roar'] as const) expect(why(stats({ playerHitDuring: { [k]: 2 } }), false, l)).not.toMatch(/[{}]|undefined/);
  });
});
describe('strings', () => {
  it('has all three scripts, with the same placeholders', () => {
    const marks = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
    for (const [k, e] of Object.entries(STRINGS) as [string, Entry][]) { expect(e.en && e.ar && e.gu, k).toBeTruthy(); expect(marks(e.ar), k).toBe(marks(e.en)); expect(marks(e.gu), k).toBe(marks(e.en)); expect(/[\u0600-\u06ff]/.test(e.gu) || /[\u0a00-\u0a7f]/.test(e.ar), k).toBe(false); }
  });
  it('splits prompts', () => { expect(tokens('Hold {roar} to draw')).toEqual([{ text: 'Hold' }, { glyph: 'roar' }, { text: 'to draw' }]); expect(t('en', 'tally', { w: 1, l: 0 })).toBe('Won 1, lost 0'); });
});
describe('sliderRange', () => {
  it('can always show the default exactly', () => {
    for (const d of [100, 6, 1.5, .35, .33, 22, 1, 0, -2, .005, 150, 1.3]) { const r = sliderRange(d); expect(r.min).toBeLessThanOrEqual(d); expect(r.max).toBeGreaterThanOrEqual(d); expect(Math.abs(d / r.step - Math.round(d / r.step)), String(d)).toBeLessThan(1e-4); expect(r.max / r.step).toBeLessThan(5000); }
  });
});
