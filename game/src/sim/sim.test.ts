import { afterEach, describe, expect, it } from 'vitest';
import { Btn, type ActionId, type Difficulty, type OpenerResult } from '../core/contracts';
import { resetTuning } from '../core/tuning';
import { rng } from '../core/math';
import { MOVES, movesFor } from './moves';
import { createSim, setHitstopScale } from './index';
import { arenaDef } from '../core/arenas';
import { BUFFER, CHARGE, DODGE, DRUM, DUM, DUMMY, FINISH, JOSH, LEVELS, MOVE, OPENER, ROK, TAAL, TASVEER } from './tune';
import { duel, stateHash } from './testkit';

const { Light, Heavy, Guard, Dodge, Roar } = Btn;
/* Numbers that belong to the balance are read from the tables, so a rebalance does not break these tests. A literal here
   is either a rule (a pip, zero, half speed) or stage direction (how long to wait, where to stand). */
const V1 = MOVES.light1, HEAVY = MOVES.heavy, CHARGED = MOVES.heavyCharged;
/** The tests run on the default level unless they say otherwise. */
const L = LEVELS.normal, HIS = movesFor(1, 'normal');
const EVERY = ['easy', 'normal', 'hard'] as const;
const length = (m: { startup: number; active: number; recovery: number }) => m.startup + m.active + m.recovery;
/** A tick far from any beat, late enough to throw a Vaar that lands on it. */
const OFF = TAAL.ticksPerBeat * 1.5;
/** Long enough for the freeze of a dumBreak to be over. */
const AFTER_BREAK = DUM.breakHitstop + 8;
afterEach(() => { setHitstopScale(1); resetTuning(); });

describe('determinism', () => {
  const play = (seed: number) => {
    const k = duel(1.4, { seed, skipOpener: false }), r = rng(99), all = [0, 0, Light, Heavy, Guard, Dodge, Roar, Heavy];
    const hashes: string[] = []; let a = 0, b = 0;
    for (let i = 0; i < 6000; i++) {
      if (i % 9 === 0) { a = all[Math.floor(r() * 8)]; b = all[Math.floor(r() * 8)]; }
      if (i < 420 && i > 200) a = Roar;
      k.step([a, i < 200 ? 1 : 0], [b, -1]); hashes.push(stateHash(k.sim.state));
    }
    return hashes;
  };
  it('same seed and inputs give the same state on every tick', () => { expect(play(5)).toEqual(play(5)); });
  it('the seed matters', () => { expect(play(5)).not.toEqual(play(6)); });
  it('stays sane under random input', () => {
    for (let seed = 1; seed < 13; seed++) {
      const k = duel(1.4, { seed }), r = rng(seed), all = [0, Light, Heavy, Guard, Dodge, Roar]; let a = 0, b = 0, inside = 0;
      for (let i = 0; i < 4000; i++) {
        if (r() < .12) a = all[Math.floor(r() * 6)]; if (r() < .12) b = all[Math.floor(r() * 6)];
        k.step([a, (Math.floor(r() * 3) - 1) as 0], [b, (Math.floor(r() * 3) - 1) as 0]);
        const s = k.sim.state, [lo, hi] = arenaDef(s.arena).bounds;
        // `expect` is only called on trouble: a hundred thousand calls take longer than the duels.
        const bad = s.fighters.filter(f => !(f.x >= lo && f.x <= hi && f.stageT >= 0 && f.stageT <= 1 && f.dum >= 0 && f.josh <= JOSH.max)
          || (f.dum === 0 && s.phase === 'fight' && f.action !== 'broken' && f.action !== 'executed'));
        if (bad.length) expect(bad).toEqual([]);
        // Only a dodge may put them inside each other, and they part within a few ticks of it.
        if (s.fighters.some(f => f.action === 'dodge') || s.hitstop || s.slowmo) inside = 0;
        else inside = Math.abs(s.fighters[1].x - s.fighters[0].x) < MOVE.minGap - .001 ? inside + 1 : 0;
        const most = Math.ceil(MOVE.minGap / MOVE.partPerTick); if (inside > most) expect(inside).toBeLessThanOrEqual(most);
      }
    }
  });
});

describe('frame data', () => {
  const measure = (start: (k: ReturnType<typeof duel>) => void, action: ActionId) => {
    const k = duel(6); k.sim.state.fighters[0].josh = 3;
    start(k);
    const f = k.sim.state.fighters[0]; let first = -1, n = 0;
    while (f.action === action) { if (f.stage === 'active' && first < 0) first = f.actionTick; k.step(); if (++n > 200) break; }
    return { first, end: n };
  };
  for (const [id, btn] of [['light1', Light], ['roar', Roar]] as const)
    it(id, () => { const m = MOVES[id]; expect(measure(k => k.step(btn), id)).toEqual({ first: m.startup, end: m.startup + m.active + m.recovery }); });
  it('light2 and light3', () => {
    for (const [i, id] of [[1, 'light2'], [2, 'light3']] as const) {
      const m = MOVES[id];
      const start = (k: ReturnType<typeof duel>) => { for (let n = 0; k.sim.state.fighters[0].action !== id; n++) { if (n > 200) throw new Error('no ' + id); k.step(n % 2 ? Light : 0); } expect(k.sim.state.fighters[0].combo).toBe(i); };
      expect(measure(start, id)).toEqual({ first: m.startup, end: m.startup + m.active + m.recovery });
    }
  });
  it('a tapped heavy is active on the listed tick after the press however long the tap', () => {
    for (const hold of [1, 4, HEAVY.startup - CHARGE.minRelease]) {
      const k = duel(6); k.run(hold, Heavy); let n = hold - 1;
      while (k.sim.state.fighters[0].stage !== 'active') { k.step(); n++; }
      expect(n).toBe(HEAVY.startup);
    }
  });
  it('a heavy let go late still shows the least wind-up', () => {
    const k = duel(6); k.run(HEAVY.startup - CHARGE.minRelease + 3, Heavy); let n = -1;
    while (k.sim.state.fighters[0].stage !== 'active') { k.step(); n++; }
    expect(n).toBe(CHARGE.minRelease);
  });
  it('charged heavy: hold until full, then its own start-up, and it costs its Josh', () => {
    const k = duel(6), f = k.sim.state.fighters[0]; f.josh = 2;
    k.run(CHARGE.fullTicks, Heavy); expect(f.charge).toBeLessThan(1); expect(f.tell).toBe('heavy');
    k.step(Heavy); expect(f.charge).toBe(1); expect(f.tell).toBe('unblockable'); expect(k.of('chargeFull').length).toBe(1);
    k.step(0); expect(f.moveId).toBe('heavyCharged'); expect(f.josh).toBe(2 - CHARGED.joshCost);
    expect(k.until(() => f.stage === 'active')).toBe(CHARGED.startup);
    expect(k.until(() => f.action === 'idle')).toBe(CHARGED.active + CHARGED.recovery);
  });
  it('without Josh a long hold is a plain heavy', () => {
    const k = duel(6), f = k.sim.state.fighters[0];
    k.run(CHARGE.fullTicks * 2, Heavy); expect(f.charge).toBeCloseTo(CHARGE.noJoshCap); k.step(0); expect(f.moveId).toBe('heavy');
    expect(k.of('chargeFull').length).toBe(0);
  });
  it('dodge: untouchable exactly on its active ticks, and travels its distance', () => {
    const k = duel(2.5), f = k.sim.state.fighters[0], x = f.x, safe: number[] = [];
    k.step(Dodge); expect(f.action).toBe('dodge');
    while (f.action === 'dodge') { if (f.invulnerable) safe.push(f.actionTick); k.step(); }
    const m = MOVES.dodge; expect(safe).toEqual(Array.from({ length: m.active }, (_, i) => m.startup + i));
    expect(f.x).toBeCloseTo(x - m.advance, 5); expect(k.sim.state.tick).toBe(1 + length(m));
  });
  it('a forward dodge goes through and both turn', () => {
    const k = duel(1), [a, b] = k.sim.state.fighters;
    k.step([Dodge, 1]); k.run(length(MOVES.dodge) + 3);
    expect(a.x).toBeGreaterThan(b.x); expect(a.facing).toBe(-1); expect(b.facing).toBe(1);
  });
  it('whoosh comes `lead` ticks before the first active tick, and the tell on the press', () => {
    const k = duel(6); k.step(Light); const at = k.sim.state.tick; k.run(20);
    const w = k.of('whoosh')[0]; expect(w.at + w.lead).toBe(at + V1.startup); expect(w.lead).toBe(V1.whooshLead);
    expect(k.of('tell')[0]).toMatchObject({ at, kind: 'light', ticks: V1.startup });
  });
  it('the man being finished shares the stages of the blow, and broken counts down once', () => {
    const k = duel(1.4), b = k.sim.state.fighters[1]; b.dum = 1; k.step(Light); k.until(() => b.action === 'broken'); k.run(DUM.breakHitstop + DUM.brokenTicks / 2 - 1); expect(b.stageT).toBeCloseTo(.5);
    k.step(Heavy); k.until(() => b.stage === 'active'); expect(k.of('finisherHit')[0].at).toBe(k.sim.state.tick);
  });
  it('footfalls while walking', () => { const k = duel(6); k.run(60, [0, 1]); expect(k.of('step').length).toBeGreaterThanOrEqual(4); expect(k.sim.state.fighters[0].action).toBe('walk'); });
  it('stageT ends each stage on exactly 1', () => {
    const k = duel(6), f = k.sim.state.fighters[0], seen: Record<string, number> = {};
    k.step(Light); while (f.action === 'light1') { seen[f.stage] = f.stageT; k.step(); }
    expect(seen).toEqual({ startup: 1, active: 1, recovery: 1 });
  });
});

describe('buffer and cancels', () => {
  const second = (gap: number, pressAt: number) => {
    const k = duel(gap), f = k.sim.state.fighters[0]; k.step(Light); let started = -1;
    for (let guard = 0; guard < 200 && (f.action === 'light1' || started < 0); guard++) {
      const press = f.action === 'light1' && f.actionTick === pressAt - 1 && k.sim.state.hitstop === 0;
      const before = f.actionTick; k.step(press ? Light : 0);
      if (f.action !== 'light1') { started = f.action === 'light2' ? before + 1 : 0; break; }
    }
    return started;
  };
  it('cancels a hit from the cancel tick', () => { const c = V1.startup + V1.active; expect(second(1.4, c + 2)).toBe(c + V1.cancelFrom); });
  it('a miss has to recover in full', () => { expect(second(6, length(V1) - 3)).toBe(length(V1)); });
  it('a press earlier than the buffer is forgotten', () => { const n = length(V1), early = n - BUFFER.bufferTicks; expect(second(6, early)).toBe(n); expect(second(6, early - 1)).toBe(0); });
  it('presses during hit stop are kept', () => {
    const k = duel(1.4), f = k.sim.state.fighters[0]; k.step(Light); k.until(s => s.hitstop === V1.hitstop); k.step(Light);
    k.run(V1.hitstop - 1); k.run(V1.active + V1.cancelFrom); expect(f.action).toBe('light2');
  });
  it('light, light, light on hit is a true string', () => {
    const k = duel(1.2); for (let i = 0; i < 110; i++) k.step(i % 4 < 2 ? Light : 0, Guard);
    // The rival mashes guard but is never free between the blows once the first is in: he was guarding, so all are blocked.
    expect(k.of('hit').every(h => h.tier === 1)).toBe(true);
    const c = duel(1.2); for (let i = 0; i < 95; i++) c.step(i % 4 < 2 ? Light : 0, i > 12 ? Guard : 0);
    expect(c.of('hit').slice(0, 3).map(h => [h.move, h.tier])).toEqual([['light1', 2], ['light2', 2], ['light3', 2]]);
  });
});

describe('the rival can be read', () => {
  it('his wind-ups are the base ones times his level, and the base table is untouched', () => {
    for (const level of EVERY) for (const id of ['light1', 'light2', 'light3', 'heavy', 'heavyCharged', 'roar', 'finisher'] as const) {
      const his = movesFor(1, level)[id];
      expect(his.startup).toBe(Math.round(MOVES[id].startup * LEVELS[level][id])); expect(length(his) - his.startup).toBe(length(MOVES[id]) - MOVES[id].startup);
    }
    for (const level of EVERY) expect(movesFor(0, level)).toBe(MOVES);
    expect(movesFor(1)).toBe(HIS); expect(createSim().moves).toBe(MOVES);
    L.light1 = 3; expect(HIS.light1.startup).toBe(MOVES.light1.startup * 3); expect(movesFor(1, 'easy').light1.startup).not.toBe(MOVES.light1.startup * 3);
  });
  it('and that is what he swings in a duel of that level, each level faster than the last', () => {
    const waits = EVERY.map(difficulty => { const k = duel(6, { difficulty }); k.step(0, Light); const n = k.until(s => s.fighters[1].stage === 'active'); expect(n).toBe(movesFor(1, difficulty).light1.startup); expect(k.of('tell')[0].ticks).toBe(n); return n; });
    expect(waits[0]).toBeGreaterThan(waits[1]); expect(waits[1]).toBeGreaterThan(waits[2]); expect(waits[2]).toBeGreaterThan(V1.startup);
  });
  it('stage, stageT, tell and whoosh are exact on the longer Vaar', () => {
    const k = duel(6), f = k.sim.state.fighters[1], m = HIS.light1, count: Record<string, number> = {}, last: Record<string, number> = {};
    k.step(0, Light); const at = k.sim.state.tick;
    while (f.action === 'light1') { count[f.stage] = (count[f.stage] ?? 0) + 1; last[f.stage] = f.stageT; if (f.stage === 'startup') expect(f.stageT).toBeCloseTo((f.actionTick + 1) / m.startup); k.step(); }
    expect(count).toEqual({ startup: m.startup, active: m.active, recovery: m.recovery }); expect(last).toEqual({ startup: 1, active: 1, recovery: 1 });
    expect(k.of('tell')).toMatchObject([{ at, ticks: m.startup }]); expect(k.of('whoosh')).toMatchObject([{ at: at + m.startup - m.whooshLead, lead: m.whooshLead }]);
  });
  it('his heavy: a tap, a late release and a charged one', () => {
    const wait = (hold: number, josh: number) => { const k = duel(6), f = k.sim.state.fighters[1]; f.josh = josh; k.run(hold, 0, Heavy); return { total: hold - 1 + k.until(() => f.stage === 'active'), id: f.moveId, tell: k.of('tell') }; };
    const tap = wait(3, 0); expect(tap.total).toBe(HIS.heavy.startup); expect(tap.tell).toMatchObject([{ ticks: HIS.heavy.startup }]);
    const late = HIS.heavy.startup - CHARGE.minRelease + 5; expect(wait(late, 0).total).toBe(late + CHARGE.minRelease);
    const full = CHARGE.fullTicks + 1, big = wait(full, 1); expect(big.id).toBe('heavyCharged'); expect(big.total).toBe(full + HIS.heavyCharged.startup); expect(big.tell[1]).toMatchObject({ kind: 'unblockable', ticks: HIS.heavyCharged.startup });
  });
  it('perfect windows by level', () => {
    const window = (id: 0 | 1, difficulty: Difficulty) => { const k = duel(6, { difficulty }), f = k.sim.state.fighters[id]; let n = 0; for (let i = 0; i < 40; i++) { k.step(id ? 0 : Guard, id ? Guard : 0); if (f.perfectWindow) n++; } return n; };
    for (const level of EVERY) { expect(window(0, level)).toBe(LEVELS[level].playerPerfectTicks); expect(window(1, level)).toBe(LEVELS[level].rivalPerfectTicks); }
  });
  /** The rival throws his whole string as fast as he can. The player holds Rok when `hold` says so. */
  const string = (difficulty: Difficulty, hold: (hits: number) => boolean) => {
    const k = duel(1.4, { difficulty });
    for (let i = 0; i < 170; i++) k.step(hold(k.of('hit').length) ? Guard : 0, i % 4 < 2 ? Light : 0);
    return k.of('hit').slice(0, 3).map(h => [h.move, h.tier]);
  };
  it('easy and normal: hit once and then holding Rok, the next Vaar is blocked', () => {
    for (const level of ['easy', 'normal'] as const) {
      expect(string(level, n => n > 0)).toEqual([['light1', 2], ['light2', 1], ['light3', 1]]);
      expect(string(level, n => n > 1)).toEqual([['light1', 2], ['light2', 2], ['light3', 1]]);
    }
  });
  it('hard: light1 brings light2 with it, but never light3', () => {
    expect(string('hard', n => n > 0)).toEqual([['light1', 2], ['light2', 2], ['light3', 1]]);
  });
  /** One link, with the first blow landing on active tick `on`: does a held Rok stop the second? */
  const link = (difficulty: Difficulty, first: 'light1' | 'light2', on: number) => {
    const k = duel(6, { difficulty }), [a, b] = k.sim.state.fighters; let hits = 0;
    for (let i = 0; i < 300 && hits < 2; i++) {
      if (!hits && b.moveId === first && b.actionTick === movesFor(1, difficulty)[first].startup + on - 1) a.x = b.x - 1.4;
      k.step(hits ? Guard : 0, i % 4 < 2 ? Light : 0); hits = k.of('hit').length;
    }
    const [one, two] = k.of('hit'); expect(one.move).toBe(first);
    return two.tier === 1 ? 'blocked' : 'clean';
  };
  it('the rule holds whichever active tick the first blow landed on', () => {
    for (const level of EVERY) for (const first of ['light1', 'light2'] as const) for (let on = 0; on < MOVES[first].active; on++)
      expect([level, first, on, link(level, first, on)]).toEqual([level, first, on, level === 'hard' && first === 'light1' ? 'clean' : 'blocked']);
  });
  /** One of his blows, landing off the beat. */
  const blow = (difficulty: Difficulty, press: number, ticks: number, id: 'light1' | 'heavyCharged' | 'roar', hold: number) => {
    const k = duel(1.4, { difficulty }), b = k.sim.state.fighters[1]; b.josh = 3;
    k.to(TAAL.ticksPerBeat * 2.5 - movesFor(1, difficulty)[id].startup - ticks); k.run(ticks, hold, press); k.until(() => k.of('hit').length > 0, hold);
    const h = k.of('hit')[0]; expect(h).toMatchObject({ move: id, onBeat: false }); expect(k.sim.state.fighters[0].dum).toBeCloseTo(LEVELS[difficulty].playerDum - h.dum); return h.dum;
  };
  it('damage and block cost by level, for his blows only', () => {
    for (const level of EVERY) {
      const N = LEVELS[level];
      expect(blow(level, Light, 1, 'light1', 0)).toBeCloseTo(V1.dum * N.rivalDamage);
      expect(blow(level, Light, 1, 'light1', Guard)).toBeCloseTo(V1.dumBlocked * N.blockCost);
      expect(blow(level, Roar, 1, 'roar', 0)).toBeCloseTo(MOVES.roar.dum * N.rivalDamage);
      expect(blow(level, Heavy, CHARGE.fullTicks + 1, 'heavyCharged', Guard)).toBeCloseTo(CHARGED.dumBlocked * N.rivalDamage);
      const k = duel(1.4, { difficulty: level }); k.to(OFF - V1.startup - 1); k.step(Light); k.run(V1.startup); expect(k.of('hit')[0].dum).toBe(V1.dum);
    }
  });
  it('a perfect Rok takes what the level says', () => {
    for (const level of EVERY) {
      const k = duel(1.4, { difficulty: level }), b = k.sim.state.fighters[1], m = movesFor(1, level).light1;
      k.step(0, Light); k.run(m.startup - 2); k.run(2, Guard); expect(k.of('perfectRok').length).toBe(1); expect(b.dum).toBe(LEVELS[level].rivalDum - LEVELS[level].perfectRokDum);
    }
  });
  it('the level is in the state, and is normal when nobody asks', () => {
    for (const level of EVERY) { const s = duel(3, { difficulty: level }).sim.state; expect(s.difficulty).toBe(level); expect(s.fighters.map(f => f.dumMax)).toEqual([LEVELS[level].playerDum, LEVELS[level].rivalDum]); }
    expect(duel(3).sim.state.difficulty).toBe('normal');
  });
});

describe('a held Rok comes up on the first free tick, without a new press', () => {
  const freeWith = (k: ReturnType<typeof duel>, busy: ActionId) => {
    const f = k.sim.state.fighters[0]; k.until(() => f.action === busy, Guard);
    let last = 0; k.until(() => { if (f.action === busy) { last = f.actionTick; return false; } return true; }, Guard);
    expect(f.action).toBe('guard'); expect(f.guarding).toBe(true); expect(f.actionTick).toBe(0); expect(f.perfectWindow).toBe(false);
    return last + 1;
  };
  it('after hit stun', () => { const k = duel(1.4); k.step(0, Light); k.until(s => s.fighters[0].action === 'hit'); expect(freeWith(k, 'hit')).toBe(V1.hitStun); });
  it('after guardHit', () => { const k = duel(1.4); k.run(15, Guard); k.step(Guard, Light); expect(freeWith(k, 'guardHit')).toBe(V1.blockStun); });
  it('after a dodge', () => { const k = duel(4); k.step(Dodge); expect(freeWith(k, 'dodge')).toBe(length(MOVES.dodge)); });
  it('after a missed attack', () => { const k = duel(6); k.step(Light); expect(freeWith(k, 'light1')).toBe(length(V1)); });
});

describe('hits', () => {
  /** Press so that the blow lands on `tick`. */
  const vaarAt = (tick: number, rival: number | ((t: number) => number) = 0, gap = 1.4) => {
    const k = duel(gap); k.to(tick - V1.startup - 1);
    for (let i = 0; i <= V1.startup; i++) k.step(i === 0 ? Light : 0, typeof rival === 'number' ? rival : rival(k.sim.state.tick + 1));
    return k;
  };
  it('clean: Dum, some Josh, stun, stop', () => {
    const k = vaarAt(OFF), [a, b] = k.sim.state.fighters;
    expect(k.of('hit')[0]).toMatchObject({ at: OFF, tier: 2, dum: V1.dum, onBeat: false, hitstop: V1.hitstop });
    expect(b.dum).toBe(L.rivalDum - V1.dum); expect(b.action).toBe('hit'); expect(a.josh).toBeCloseTo(V1.joshGain); expect(k.sim.state.hitstop).toBe(V1.hitstop);
    const t = a.actionTick; k.run(V1.hitstop); expect(a.actionTick).toBe(t); k.step(); expect(a.actionTick).toBe(t + 1);
  });
  it('on the beat: the bonus, on either side of it, and not a tick further', () => {
    const beat = TAAL.ticksPerBeat, w = TAAL.window;
    for (const t of [beat - w, beat, beat + w]) expect(vaarAt(t).of('hit')[0]).toMatchObject({ onBeat: true, dum: V1.dum * TAAL.bonus });
    for (const t of [beat - w - 1, beat + w + 1]) expect(vaarAt(t).of('hit')[0]).toMatchObject({ onBeat: false, dum: V1.dum });
  });
  it('blocked', () => {
    const k = vaarAt(OFF, Guard), b = k.sim.state.fighters[1];
    expect(k.of('hit')[0]).toMatchObject({ tier: 1, dum: V1.dumBlocked, hitstop: ROK.blockHitstop }); expect(b.action).toBe('guardHit'); expect(b.dum).toBe(L.rivalDum - V1.dumBlocked);
    expect(k.sim.state.stats.hitsBlocked).toEqual([0, 1]);
  });
  it('perfect Rok to the last tick of the window, a block on the next', () => {
    const at = (press: number) => vaarAt(OFF, t => (t >= press ? Guard : 0));
    const last = OFF - L.rivalPerfectTicks + 1, k = at(last), [a, b] = k.sim.state.fighters;
    expect(k.of('perfectRok').length).toBe(1); expect(a.action).toBe('parried'); expect(b.action).toBe('parry');
    expect(a.dum).toBe(L.playerDum - ROK.attackerDum); expect(b.josh).toBe(JOSH.perfectRok); expect(k.sim.state.hitstop).toBe(ROK.hitstop); expect(k.sim.state.slowmo).toBe(ROK.slowmo);
    expect(at(last - 1).of('perfectRok').length).toBe(0); expect(at(last - 1).of('hit')[0].tier).toBe(1); expect(at(OFF).of('perfectRok').length).toBe(1);
  });
  it('a blocked blade rebounds from contact to the end of the action; a clean, parried or guard-breaking one never does', () => {
    const watch = (k: ReturnType<typeof duel>, guard: number, press = 0) => {
      const f = k.sim.state.fighters[0], seen: string[] = []; expect(f.rebound).toBe(false); k.step(Light, guard);
      for (let i = 0; i < 60; i++) { if (f.rebound) seen.push(f.action + ' ' + f.actionTick); k.step(k.of('hit').length === 1 ? press : 0, guard); }
      expect(f.rebound).toBe(false); return new Set(seen);
    };
    const ticks = (id: 'light1' | 'light2', to: number) => Array.from({ length: to - MOVES[id].startup }, (_, i) => `${id} ${MOVES[id].startup + i}`);
    const held = () => { const k = duel(1.4); k.run(20, 0, Guard); return k; };
    expect([...watch(held(), Guard)]).toEqual(ticks('light1', length(V1)));
    expect(watch(duel(1.4), 0).size).toBe(0);
    // The cancel clears it, and the second Vaar earns its own.
    expect([...watch(held(), Guard, Light)]).toEqual([...ticks('light1', V1.startup + V1.active + V1.cancelFrom), ...ticks('light2', length(MOVES.light2))]);
    const parried = vaarAt(OFF, t => (t >= OFF - 2 ? Guard : 0)); expect(parried.sim.state.fighters.map(f => f.rebound)).toEqual([false, false]);
    const broke = duel(1.6); broke.sim.state.fighters[0].josh = CHARGED.joshCost; broke.run(CHARGE.fullTicks + 5, Heavy, Guard); broke.until(() => broke.of('guardBreak').length > 0, 0, Guard); expect(broke.sim.state.fighters[0].rebound).toBe(false);
  });
  it('a perfect Rok leaves time for a heavy', () => {
    const k = vaarAt(OFF, t => (t >= OFF - 2 ? Guard : 0));
    for (let i = 0; i < 120; i++) k.step(0, i === 5 ? Heavy : 0);
    expect(k.of('hit')[0]).toMatchObject({ attacker: 1, move: 'heavy', tier: 2 });
  });
  it('mashing Rok shrinks the window', () => {
    const k = duel(6), f = k.sim.state.fighters[0]; let first = 0, later = 0;
    for (let i = 0; i < 70; i++) { k.step(i < 60 && i % 6 < 2 ? Guard : 0); if (f.perfectWindow) { if (k.of('guardUp').length === 1) first++; else later++; } }
    expect(first).toBe(L.playerPerfectTicks); expect(later).toBe(ROK.spamWindow * (k.of('guardUp').length - 1));
  });
  it('perfect dodge: a pip, slow motion, and an early way out', () => {
    const k = vaarAt(OFF, t => (t === OFF - MOVES.dodge.startup - 2 ? Dodge : 0)), [a, b] = k.sim.state.fighters;
    expect(k.of('perfectDodge').length).toBe(1); expect(b.josh).toBe(JOSH.perfectDodge); expect(b.dum).toBe(L.rivalDum); expect(k.sim.state.slowmo).toBe(DODGE.slowmo);
    k.run(40); expect(k.of('hit').length).toBe(0); expect(a.dum).toBe(L.playerDum);
  });
  it('slow motion advances fighters every other tick', () => {
    const k = vaarAt(OFF, t => (t === OFF - MOVES.dodge.startup - 2 ? Dodge : 0)), a = k.sim.state.fighters[0]; k.run(DODGE.hitstop); const t = a.actionTick; k.run(DODGE.slowmo); expect(a.actionTick - t).toBe(DODGE.slowmo / 2);
  });
  it('charged heavy breaks a guard', () => {
    const k = duel(1.6); k.sim.state.fighters[0].josh = CHARGED.joshCost; k.run(CHARGE.fullTicks + 5, Heavy, Guard); k.until(() => k.of('hit').length > 0, 0, Guard);
    expect(k.of('guardBreak').length).toBe(1); expect(k.of('hit')[0]).toMatchObject({ tier: 2, move: 'heavyCharged' }); expect(k.sim.state.fighters[1].action).toBe('stagger');
  });
  it('Bharak staggers through a guard, costs a pip, and needs one', () => {
    const k = duel(2.4), [a, b] = k.sim.state.fighters; k.step(Roar, Guard); expect(a.action).toBe('idle');
    a.josh = MOVES.roar.joshCost + .5; k.run(2, 0, Guard); k.step(Roar, Guard); expect(a.josh).toBeCloseTo(.5); expect(k.of('josh').at(-1)).toMatchObject({ pips: 0, gained: false });
    k.run(MOVES.roar.startup, 0, Guard); expect(b.action).toBe('stagger'); expect(k.of('roar')[0].opener).toBe(false); expect(k.of('hit')[0].move).toBe('roar');
  });
  it('blows that land on the same tick trade', () => {
    const k = duel(1.4); k.run(HIS.light1.startup - V1.startup, 0, Light); k.step(Light); k.run(V1.startup);
    expect(k.of('hit').map(h => h.attacker)).toEqual([0, 1]); expect(k.sim.state.fighters.map(f => f.action)).toEqual(['hit', 'hit']);
  });
  it('breath returns after the delay, at the rate', () => {
    const k = duel(4), f = k.sim.state.fighters[0]; f.dum = 50; k.step(Light); k.until(() => f.action === 'idle');
    k.run(DUM.regenDelay - 1); expect(f.dum).toBe(50); k.run(61); expect(Math.abs(f.dum - 50 - DUM.regenPerSec)).toBeLessThan(DUM.regenPerSec * .05);
  });

  it('the hit-stop setting scales the freeze but not the event', () => {
    setHitstopScale(0); const k = vaarAt(OFF); expect(k.sim.state.hitstop).toBe(0); expect(k.of('hit')[0].hitstop).toBe(V1.hitstop);
  });
  it('tuning changes the very next swing', () => { L.rivalPerfectTicks = 1; expect(vaarAt(OFF, t => (t >= OFF - 2 ? Guard : 0)).of('perfectRok').length).toBe(0); });
});

/** The rival at his last breath, hit by one Vaar. */
const breakRival = () => { const k = duel(1.4); k.sim.state.fighters[1].dum = 1; k.step(Light); k.until(s => s.fighters[1].action === 'broken'); return k; };
const breakPlayer = (josh: number) => { const k = duel(1.4); k.sim.state.fighters[0].dum = 1; k.sim.state.fighters[0].josh = josh; k.step(0, Light); k.until(s => s.fighters[0].action === 'broken'); return k; };

describe('broken, the finisher and the painting', () => {
  it('broken at zero, and back with some breath when the time is up', () => {
    const k = breakRival(), b = k.sim.state.fighters[1];
    expect(k.of('dumBreak')[0]).toMatchObject({ tier: 4, fighter: 1, by: 0, hitstop: DUM.breakHitstop }); expect(k.sim.state.beat.drummer).toBe('stop');
    expect(k.until(() => b.action !== 'broken', 0, Light)).toBe(DUM.brokenTicks + DUM.breakHitstop); expect(b.dum).toBeCloseTo(b.dumMax * DUM.recoverTo); expect(k.of('dumRecover')[0].how).toBe('time');
  });
  it('heavy becomes the finisher and ends in the tasveer, settle, over', () => {
    const k = breakRival(), s = k.sim.state; k.run(AFTER_BREAK); k.step(Heavy);
    expect(s.fighters.map(f => f.action)).toEqual(['finisher', 'executed']); expect(s.fighters[0].tell).toBe('finisher');
    k.until(() => s.phase === 'tasveer'); expect(k.of('finisherHit')[0].at - k.of('finisherStart')[0].at).toBe(MOVES.finisher.startup); expect(s.winner).toBe(0);
    const at = s.tick; k.until(() => s.phase === 'settle'); const T = TASVEER, hoarding = T.black + T.stroke, flash = hoarding + T.hoarding + T.drip, end = flash + T.flash; expect(s.tick - at).toBe(end);
    expect(k.of('tasveer').map(e => [e.beat, e.at - at])).toEqual([['black', 0], ['stroke', T.black], ['hoarding', hoarding], ['drip', hoarding + T.hoarding], ['flash', flash]]);
    expect(k.of('drummer').filter(e => e.at >= at).map(e => [e.state, e.at - at])).toEqual([['dagga', hoarding], ['stop', hoarding + TAAL.ticksPerBeat], ['groove', end]]);
    expect(s.fighters.map(f => f.action)).toEqual(['victory', 'down']);
    expect(k.until(() => s.phase === 'over')).toBe(FINISH.settleTicks); expect(k.of('duelEnd')).toMatchObject([{ winner: 0 }]);
  });
  it('a heavy already winding up when he breaks turns into the finisher', () => {
    const k = duel(1.5), s = k.sim.state; s.fighters[1].dum = 1;
    k.run(5, Heavy); k.step(Heavy, 0); s.fighters[1].dum = 0; s.fighters[1].action = 'broken'; s.fighters[1].actionTick = 0; k.step(Heavy);
    expect(s.fighters[0].action).toBe('finisher');
  });
  it('the painting is skipped by a press after the black, and is shorter once seen often enough', () => {
    const k = duel(1.4, { tasveerSeen: { gandasa: TASVEER.shortenAfter } }), s = k.sim.state; s.fighters[1].dum = 1; k.step(Light); k.until(() => s.fighters[1].action === 'broken'); k.run(AFTER_BREAK); k.step(Heavy);
    k.until(() => s.phase === 'tasveer'); expect(s.tasveer!.beats).toEqual({ black: TASVEER.black, stroke: Math.round(TASVEER.stroke / 2), hoarding: Math.round(TASVEER.hoarding / 2), drip: TASVEER.drip, flash: TASVEER.flash });
    k.step(Light); k.run(1); expect(k.of('tasveer').some(e => e.beat === 'skip')).toBe(false); k.run(TASVEER.black); k.step(Light);
    expect(k.of('tasveer').slice(-2).map(e => e.beat)).toEqual(['skip', 'flash']); expect(k.until(() => s.phase === 'settle')).toBe(TASVEER.flash);
  });
  it('the player may roar out once', () => {
    const k = breakPlayer(3), s = k.sim.state, a = s.fighters[0]; k.run(AFTER_BREAK); k.step(Roar);
    expect(a.action).toBe('roar'); expect(a.dum).toBeCloseTo(a.dumMax * DUM.escapeTo); expect(a.josh).toBe(3 - MOVES.roar.joshCost); expect(k.of('dumRecover')[0].how).toBe('roar');
    k.run(MOVES.roar.startup + 1); expect(s.fighters[1].action).toBe('stagger');
    k.run(80); a.dum = 1; s.fighters[1].x = a.x + 1.4; k.step(0, Light); k.until(() => a.action === 'broken'); k.run(AFTER_BREAK); k.step(Roar); k.run(3); expect(a.action).toBe('broken');
  });
  it('not without a pip, and never for the rival', () => {
    const k = breakPlayer(0); k.run(AFTER_BREAK); k.step(Roar); k.run(2); expect(k.sim.state.fighters[0].action).toBe('broken');
    const r = breakRival(); r.sim.state.fighters[1].josh = 3; r.run(AFTER_BREAK); r.step(0, Roar); r.run(2); expect(r.sim.state.fighters[1].action).toBe('broken');
  });
  it('the rival can win', () => {
    const k = breakPlayer(0); k.run(AFTER_BREAK); k.step(0, Heavy); k.until(s => s.phase === 'over'); expect(k.sim.state.winner).toBe(1); expect(k.of('duelEnd')[0].winner).toBe(1);
  });
});

describe('the opener', () => {
  const open = (releaseAfterFlinch: number | null) => {
    const k = duel(0, { skipOpener: false }), s = k.sim.state;
    expect(s.phase).toBe('walk'); expect(s.beat.drummer).toBe('heartbeat');
    k.until(() => s.phase === 'stare', [0, 1]);
    if (releaseAfterFlinch === null) k.until(() => s.phase === 'roar');
    else { k.until(() => s.phase === 'roar', Roar); k.until(() => s.tick + 1 === s.opener.flinchTick + releaseAfterFlinch, Roar); k.step(0); }
    return k;
  };
  const expectResult = (after: number | null, result: OpenerResult) => {
    const k = open(after), s = k.sim.state; expect(s.opener.result).toBe(result);
    k.until(() => s.phase === 'fight');
    const [a, b] = s.fighters;
    if (result === 'perfect') { expect(b.dum).toBeCloseTo(L.rivalDum * OPENER.perfectRivalDum); expect(b.action).toBe('stagger'); expect(a.dum).toBe(L.playerDum); }
    else if (result === 'good') { expect(b.dum).toBe(L.rivalDum); expect(a.dum).toBe(L.playerDum); expect(b.action).toBe('idle'); }
    else { expect(a.dum).toBeCloseTo(L.playerDum * OPENER.missPlayerDum); expect(a.action).toBe('hit'); expect(b.dum).toBe(L.rivalDum); }
    k.step(); expect(k.of('phase').map(e => e.phase)).toEqual(['stare', 'roar', 'clash', 'fight']);
    return k;
  };
  it('perfect to the end of its window', () => { expectResult(0, 'perfect'); expectResult(OPENER.perfect, 'perfect'); });
  it('good to the end of its window', () => { expectResult(OPENER.perfect + 1, 'good'); expectResult(OPENER.good, 'good'); });
  it('early', () => { expectResult(-1, 'early'); });
  it('late', () => { expectResult(OPENER.good + 1, 'late'); });
  it('never held', () => { const k = expectResult(null, 'late'); expect(k.of('opener').map(e => e.step)).toEqual(['release']); });
  it('never let go', () => { const k = duel(0, { skipOpener: false }); k.until(s => s.phase === 'fight', [Roar, 1]); expect(k.sim.state.opener.result).toBe('late'); });
  it('the flinch falls inside its range after the ring fills, by the seed', () => {
    const waits = new Set<number>();
    for (let seed = 1; seed < 40; seed++) { const k = duel(0, { skipOpener: false, seed }); k.until(s => s.phase === 'clash', [Roar, 1]); const w = k.of('opener').find(e => e.step === 'flinch')!.at - k.of('opener').find(e => e.step === 'breathFull')!.at; expect(w).toBeGreaterThanOrEqual(OPENER.flinchMin); expect(w).toBeLessThanOrEqual(OPENER.flinchMax); waits.add(w); }
    expect(waits.size).toBeGreaterThan(10);
  });
  it('goes on by itself if the player does nothing, and still brings him to his mark', () => {
    const k = duel(0, { skipOpener: false }), s = k.sim.state; expect(k.until(() => s.phase === 'stare')).toBe(OPENER.walkTimeout); k.run(OPENER.stareTicks + 5); expect(s.fighters[1].x - s.fighters[0].x).toBeCloseTo(OPENER.walkGap, 3);
    k.until(() => s.phase === 'fight'); expect(s.fighters[1].x - s.fighters[0].x).toBeCloseTo(OPENER.clashGap, 3);
  });
});

describe('drummer, dummy, stats', () => {
  it('doubles when someone is short of breath', () => {
    const k = duel(3), s = k.sim.state; k.step(); expect(s.beat.drummer).toBe('groove'); const f = s.fighters[0]; f.dum = f.dumMax * DRUM.doubleBelow - 1; k.step(); expect(s.beat.drummer).toBe('double'); f.dum = f.dumMax * DRUM.doubleUntil - 1; k.step(); expect(s.beat.drummer).toBe('double'); f.dum = f.dumMax * DRUM.doubleUntil + 1; k.step(); expect(s.beat.drummer).toBe('groove');
  });
  it('beats on the grid, with a bar every few', () => { const k = duel(3), n = TAAL.ticksPerBeat; k.run(n * 5); expect(k.of('beat').map(e => [e.at, e.bar])).toEqual([1, 2, 3, 4, 5].map(i => [i * n, i % TAAL.beatsPerBar === 0])); });
  it('the dummy guards on a timer, never attacks, ignores his inputs', () => {
    const k = duel(2.5, { dummy: true }); let up = 0; for (let i = 0; i < DUMMY.guardEvery * 2; i++) { k.step(0, i % 5 ? Light : Heavy); if (k.sim.state.fighters[1].guarding) up++; }
    expect(up).toBe(DUMMY.guardFor * 2); expect(k.of('tell').length).toBe(0); expect(k.of('perfectRok').length).toBe(0);
  });
  it('the dummy recovers from broken by himself', () => {
    const k = duel(1.4, { dummy: true }), b = k.sim.state.fighters[1]; b.dum = 1; k.step(Light); k.until(() => b.action === 'broken'); k.until(() => b.action !== 'broken'); expect(b.dum).toBeCloseTo(b.dumMax * DUM.recoverTo, 0);
  });
  it('says what the player was doing when he was hit, and by what', () => {
    const k = duel(1.4), st = k.sim.state.stats;
    k.run(4, 0, Light); k.run(HIS.light1.startup, Heavy); expect(st.playerHitDuring).toEqual({ attackStartup: 1 }); expect(st.playerHitBy).toEqual({ light: 1 }); expect(st.hitsLanded).toEqual([0, 1]);
    k.run(80); k.sim.state.fighters[1].x = k.sim.state.fighters[0].x + 1.4; k.step(0, Light); k.run(HIS.light1.startup); expect(st.playerHitDuring).toEqual({ attackStartup: 1, idle: 1 });
  });
  it('a sim can be reset', () => { const s = createSim(); s.reset({ arena: 'akhara', seed: 3, rival: 'dummy' }); expect(s.state.phase).toBe('walk'); expect(s.state.fighters[1].dumMax).toBe(L.rivalDum); expect(s.state.arena).toBe('akhara'); });
});
