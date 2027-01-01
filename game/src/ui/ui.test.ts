import { describe, expect, it } from 'vitest';
import type { DuelStats, FighterState, FrameInfo, GameEvent } from '../core/contracts';
import { Coach, LEARNT, type HintId } from './coach';
import { glyph } from './glyphs';
import { sliderRange } from './lab';
import { touchLayout } from './layout';
import { Streak } from './level';
import { MenuNav, Repeater } from './menu';
import { LANGS, STRINGS, t, tokens, type Entry } from './strings';
import { art } from './touch-art';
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

describe('Coach', () => {
  const rig = (saved: string | null = null) => {
    const store = { v: saved, load() { return this.v; }, save(s: string | null) { this.v = s; } }, coach = new Coach(store);
    const F = (id: 0 | 1) => ({ id, action: 'idle', stage: 'none', dum: 100, dumMax: 100, josh: 0, guarding: false, tell: null }) as unknown as FighterState;
    const me = F(0), him = F(1), state = { phase: 'fight', hitstop: 0, fighters: [me, him] } as any;
    const run = (sec: number, ...events: GameEvent[]) => { let out = coach.update({ state, events, dt: 1 / 60, paused: false } as unknown as FrameInfo); for (let i = 1; i < sec * 60; i++) out = coach.update({ state, events: [], dt: 1 / 60, paused: false } as unknown as FrameInfo); return out?.id ?? null; };
    return { store, coach, me, him, state, run };
  };
  const hit = (tier: 1 | 2) => ({ type: 'hit', tier, attacker: 1, target: 0 }) as GameEvent, rok = { type: 'perfectRok', fighter: 0 } as GameEvent, dodge = { type: 'dodge', fighter: 0 } as GameEvent;

  it('teaches Rok after two clean hits with no guard, for three seconds', () => {
    const r = rig(); expect(r.run(.5, hit(2))).toBe(null); expect(r.run(.5, hit(2))).toBe('rok'); expect(r.run(2.3)).toBe('rok'); expect(r.run(.5)).toBe(null);
  });
  it('says nothing of the kind to a man who has just guarded', () => {
    const r = rig(); r.run(.1, { type: 'guardUp', fighter: 0 }); r.run(.5, hit(2)); expect(r.run(.5, hit(2))).toBe(null);
  });
  it('teaches the tap after three blocks, and not after a perfect Rok', () => {
    const r = rig(); r.run(.1, hit(1)); r.run(.1, hit(1)); expect(r.run(.2, hit(1))).toBe('tap');
    const q = rig(); q.run(.1, rok); for (let i = 0; i < 4; i++) expect(q.run(.2, hit(1))).toBe(null);
  });
  it('cuts in for the glowing blade, and retires it after two clean escapes', () => {
    const r = rig(); r.me.dum = 20; expect(r.run(.5)).toBe('breath');
    for (let i = 0; i < LEARNT.glow; i++) { r.him.action = 'heavyCharge'; r.him.tell = 'unblockable'; expect(r.run(.2)).toBe('glow'); r.run(.1, dodge); r.him.action = 'heavy'; r.run(.2); r.him.tell = null; r.him.stage = 'recovery'; r.run(.1); r.him.action = 'idle'; r.run(5); }
    expect(r.coach.retired('glow')).toBe(true); r.him.tell = 'unblockable'; expect(r.run(.2)).not.toBe('glow');
  });
  it('does not count a dodge that was caught', () => {
    const r = rig(); r.him.tell = 'unblockable'; r.run(.1, dodge); r.him.action = 'heavy'; r.run(.1, hit(2)); r.him.tell = null; r.him.stage = 'recovery'; r.run(.1); expect(r.store.v).toBe(null);
  });
  it('is silent in a freeze, beside a broken man, and outside the fight', () => {
    const r = rig(); r.me.josh = 1; expect(r.run(1.2)).toBe('bharak'); r.state.hitstop = 5; expect(r.run(.1)).toBe(null); r.state.hitstop = 0; expect(r.run(.1)).toBe('bharak');
    r.him.action = 'broken'; expect(r.run(.1)).toBe(null); r.him.action = 'idle'; r.state.phase = 'tasveer'; expect(r.run(.1)).toBe(null);
  });
  it('remembers between sessions and can be made to forget', () => {
    const all = JSON.stringify(LEARNT), r = rig(all); r.me.josh = 1; r.me.dum = 10; expect(r.run(1.5)).toBe(null);
    r.coach.forget(); expect(r.store.v).toBe(null); expect(r.run(.5)).toBe('breath'); expect((Object.keys(LEARNT) as HintId[]).some(k => r.coach.retired(k))).toBe(false);
    expect(() => rig('not json')).not.toThrow();
  });
});
describe('why, for a man who never guarded', () => {
  it('says so and names the key', () => {
    const s = stats({ hitsLanded: [2, 9], hitsBlocked: [1, 5], playerHitDuring: { idle: 5 } });
    expect(why(s, false, 'en')).toBe('You stopped one of his ten blows. Hold {rok} when he swings: Rok stops his cuts.');
    expect(why({ ...s, hitsBlocked: [2, 0] }, false, 'en')).toContain('stood still');
  });
});

describe('level', () => {
  it('a dial turns with left and right and still acts on select', () => {
    const n = new MenuNav(); n.reset(['dial', 'action']);
    expect(n.step({ ...none, move: 1 })).toEqual({ type: 'adjust', dir: 1 }); expect(n.step({ ...none, select: true })).toEqual({ type: 'select' }); n.step({ ...none, vert: 1 }); expect(n.index).toBe(1);
    expect(n.step({ ...none, move: 1 })).toBe(null); expect(n.index).toBe(1);
  });
  it('invites a winner up and nobody past the top', () => {
    const s = new Streak(); expect(s.record(true, 'easy')?.to).toBe('normal'); expect(s.record(true, 'normal')?.to).toBe('hard'); expect(s.record(true, 'hard')).toBe(null);
  });
  it('offers an easier level after three straight losses at one level', () => {
    const s = new Streak(); s.record(false, 'normal'); s.record(false, 'normal'); expect(s.record(false, 'normal')).toEqual({ to: 'easy', key: 'tryDown' }); expect(s.record(false, 'normal')?.to).toBe('easy');
    expect(s.record(false, 'hard')).toBe(null); expect(s.record(false, 'hard')).toBe(null); expect(s.record(false, 'hard')?.to).toBe('normal');
    s.record(true, 'hard'); expect(s.record(false, 'hard')).toBe(null); for (let i = 0; i < 4; i++) expect(s.record(false, 'easy')).toBe(null);
  });
});

describe('touchLayout', () => {
  const pic = (W: number, H: number) => { const w = Math.min(W, H * 16 / 9); return { x: (W - w) / 2, y: 0, w, h: w * 9 / 16 }; };
  const sizes: [number, number][] = [[844, 390], [932, 430], [667, 375], [568, 320], [390, 844], [360, 640], [320, 568], [430, 932], [1180, 820], [820, 1180], [1024, 768], [600, 600], [500, 480], [700, 620], [480, 270], [300, 300], [240, 400], [1600, 500]];
  it.each(sizes)('keeps every control on screen and off its neighbours at %i x %i', (W, H) => {
    for (const safe of [{ l: 0, r: 0, t: 0, b: 0 }, { l: W > H ? 47 : 0, r: W > H ? 47 : 0, t: 0, b: 21 }]) {
      const L = touchLayout(W, H, pic(W, H), safe), all = [...Object.values(L.buttons), L.pause];
      all.forEach((a, i) => {
        expect(a.x - a.d / 2).toBeGreaterThanOrEqual(0); expect(a.x + a.d / 2).toBeLessThanOrEqual(W - safe.r + .01); expect(a.y - a.d / 2).toBeGreaterThanOrEqual(0); expect(a.y + a.d / 2).toBeLessThanOrEqual(H - safe.b + .01);
        for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan((a.d + b.d) / 2);
        if (a !== L.pause) expect(a.x - a.d / 2).toBeGreaterThan(L.zone.x + L.zone.w);
      });
      expect(L.pad.w).toBeGreaterThan(40); if (L.below) for (const b of all) expect(b.y - b.d / 2).toBeGreaterThanOrEqual(pic(W, H).h);
    }
  });
  it.each([[844, 390], [932, 430], [667, 375], [390, 844], [360, 640], [1180, 820]] as [number, number][])('gives a thumb 56 px or more at %i x %i', (W, H) => {
    for (const b of Object.values(touchLayout(W, H, pic(W, H)).buttons)) expect(b.d).toBeGreaterThanOrEqual(55.99);
  });
  it('uses the space under an upright picture, and the corners of a wide one', () => { expect(touchLayout(390, 844, pic(390, 844)).below).toBe(true); expect(touchLayout(844, 390, pic(844, 390)).below).toBe(false); });
});
describe('touch glyphs', () => {
  it('have art and a name for everything a prompt can ask for', () => {
    for (const e of Object.values(STRINGS) as Entry[]) for (const p of tokens(e.en)) if ('glyph' in p && !['photo', 'level', 'w', 'l', 'n', 'b', 'm'].includes(p.glyph)) { expect(art(p.glyph), p.glyph).not.toBe(null); expect(glyph('touch', p.glyph).shape).toBe('touch'); }
    expect(glyph('touch', 'rok', 'pa-Arab').label).toBe('روک');
  });
});
