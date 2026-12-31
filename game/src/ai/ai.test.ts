import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Btn, type Difficulty, type DuelConfig, type GameEvent, type InputFrame } from '../core/contracts';
import { resetTuning } from '../core/tuning';
import { createSim } from '../sim';
import { createBrain } from './index';
import { Hands, REST, type Intent } from './hands';
import { KNOBS } from './knobs';
import { applyProposed, LIMIT, playDuel, table } from './lab/lab';
import { createPlayer, ONE_TRICKS, type PlayerName } from './lab/players';

const CFG: DuelConfig = { arena: 'field_dusk', seed: 7, rival: 'shamsher' };
const LEVELS: Difficulty[] = ['easy', 'normal', 'hard'];
const EMPTY: InputFrame = { move: 0, held: 0, pressed: 0, released: 0 };

beforeAll(() => applyProposed());
afterAll(() => resetTuning());

/** A duel against a script. Returns what the rival pressed on every tick, and how he and the clock looked. */
function record(seed: number, ticks: number, player: (tick: number, gap: number) => Intent, cfg: Partial<DuelConfig> = {}) {
  const sim = createSim(), brain = createBrain('shamsher'), hands = new Hands();
  sim.reset({ ...CFG, seed, skipOpener: true, ...cfg }); brain.reset(seed);
  const frames: InputFrame[] = [], bodies: string[] = [], events: (GameEvent & { at: number })[] = [];
  for (let t = 0; t < ticks && sim.state.phase !== 'tasveer'; t++) {
    const [a, b] = sim.state.fighters, f = brain.think(sim.state, 1);
    frames.push({ ...f }); bodies.push(JSON.stringify([b, sim.state.hitstop, sim.state.slowmo]));
    for (const e of sim.step([hands.frame(player(t, Math.abs(b.x - a.x))), f])) events.push({ ...e, at: t });
  }
  return { sim, frames, bodies, events };
}

describe('Shamsher', () => {
  it('plays the same duel for the same seed, and another for another', () => {
    const run = (seed: number) => {
      const sim = createSim(), brain = createBrain('shamsher'), p = createPlayer('learner', 5), out: string[] = [];
      brain.reset(99); for (let i = 0; i < 40; i++) brain.think(sim.state, 1);     // a used brain must reset clean
      sim.reset({ ...CFG, seed: 7 }); brain.reset(seed);
      while (sim.state.phase !== 'over' && sim.state.tick < 6000) { const f = brain.think(sim.state, 1); out.push(`${f.move}${f.held},${f.pressed},${f.released}`); sim.step([p.think(sim.state), f]); }
      return out.join(' ');
    };
    expect(run(3)).toBe(run(3));
    expect(run(3)).not.toBe(run(4));
  });

  /* The strong form of "he only knows what he has had time to see": two duels that are the same until the player starts
     a blow in one of them. Until a reaction time later his hands must do exactly the same thing in both, unless the
     blow has already reached his body. A guard raised on a hunch is raised in both. */
  it.each(LEVELS)('does nothing about a blow until a reaction time after it began: %s', difficulty => {
    const K = KNOBS[difficulty];
    const blows: [string, number][] = [['vaar', Btn.Light], ['heavy', Btn.Heavy], ['bharak', Btn.Roar], ['dodge', Btn.Dodge], ['guard', Btn.Guard]];
    let compared = 0, answered = 0;
    for (let seed = 1; seed <= 25; seed++) for (const [name, button] of blows) for (const at of [60, 131, 222, 345]) {
      const base = (_t: number, gap: number): Intent => ({ held: 0, move: gap > 2 ? 1 : 0 });
      const still = record(seed, at + 60, base, { difficulty });
      const swung = record(seed, at + 60, (t, gap) => (t >= at && t < at + 34 ? { held: button, move: 0 } : base(t, gap)), { difficulty });
      for (let t = 0; t <= at + 60 && t < still.frames.length && t < swung.frames.length; t++) {
        if (still.bodies[t] !== swung.bodies[t]) break;
        if (t <= at + K.reactMin) { expect(swung.frames[t], `${name}, seed ${seed}, ${t - at} ticks after`).toEqual(still.frames[t]); if (t > at) compared++; }
        else if (JSON.stringify(swung.frames[t]) !== JSON.stringify(still.frames[t])) { answered++; break; }
      }
    }
    expect(compared).toBeGreaterThan(3000);
    expect(answered).toBeGreaterThan(20);
  });

  it('takes the finisher on a broken player, but leaves him a beat first', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const { sim, events } = record(seed, 9000, () => REST);
      expect(sim.state.winner, `seed ${seed}`).toBe(1);
      const broke = events.find(e => e.type === 'dumBreak')!, took = events.find(e => e.type === 'finisherStart')!;
      expect(took.at - broke.at).toBeGreaterThanOrEqual(KNOBS.normal.reactMin + KNOBS.normal.mercy);
      expect(took.at - broke.at).toBeLessThan(150);
    }
  });

  it('keeps his hands still through the opener and after the duel', () => {
    const sim = createSim(), brain = createBrain('shamsher'), p = createPlayer('novice', 2), seen = new Set<string>();
    sim.reset(CFG); brain.reset(7);
    while (sim.state.phase !== 'over' && sim.state.tick < LIMIT) {
      const f = brain.think(sim.state, 1);
      if (sim.state.phase !== 'fight') { seen.add(sim.state.phase); expect({ held: f.held, pressed: f.pressed, move: f.move }).toEqual({ held: 0, pressed: 0, move: 0 }); }
      sim.step([p.think(sim.state), f]);
    }
    expect([...seen]).toEqual(['walk', 'stare', 'roar', 'clash', 'tasveer', 'settle']);
  });

  it('gives a real opening after his strings', () => {
    // From the end of a string he did not get to finish hurting anyone with, he stands idle for a good while.
    const { frames, bodies } = record(3, 1500, (_t, gap) => ({ held: 0, move: gap > 2.2 ? 1 : gap < 1.9 ? -1 : 0 }), { difficulty: 'easy' });
    let quiet = 0, longest = 0, struck = 0;
    frames.forEach((f, i) => { const near = !f.held && !f.move && bodies[i]!.includes('"action":"idle"'); quiet = near ? quiet + 1 : 0; longest = Math.max(longest, quiet); if (f.pressed & (Btn.Light | Btn.Heavy)) struck++; });
    expect(struck).toBeGreaterThan(3);
    expect(longest).toBeGreaterThanOrEqual(KNOBS.easy.restMin);
  });
});

describe('the training post', () => {
  it('does nothing itself', () => {
    const sim = createSim(), brain = createBrain('dummy');
    sim.reset({ ...CFG, rival: 'dummy', dummy: true, skipOpener: true }); brain.reset(1);
    for (let i = 0; i < 600; i++) { const f = brain.think(sim.state, 1); expect(f).toEqual(EMPTY); sim.step([EMPTY, f]); }
  });
});

describe('whole duels', () => {
  it.each(LEVELS.flatMap(level => (['masher', 'novice', 'learner', 'skilled', 'presser', 'crowder', ...ONE_TRICKS] as PlayerName[]).map(name => [level, name] as const)))('end, on %s: %s', (level, name) => {
    for (let seed = 1; seed <= 8; seed++) expect(playDuel(name, seed, level).won, `seed ${seed}`).not.toBeNull();
  });

  /* Lowest and highest share of duels each player may win. Wider than the targets on purpose: this catches a change that
     breaks the balance, the lab measures it. */
  const LIMITS: Record<Difficulty, Partial<Record<PlayerName, [number, number]>>> = {
    easy: { masher: [0, .2], novice: [.36, .68], learner: [.8, 1], skilled: [.92, 1], holder: [0, 0] },
    normal: { masher: [0, .06], novice: [.05, .24], learner: [.32, .58], skilled: [.72, .92], presser: [0, .4], crowder: [.2, .5], turtle: [0, .02], holder: [0, 0] },
    hard: { masher: [0, .03], novice: [0, .08], learner: [.06, .26], skilled: [.36, .62], presser: [0, .1], crowder: [0, .28], turtle: [0, .02], holder: [0, 0] },
  };
  it.each(LEVELS)('reward skill in order: %s', level => {
    const rows = (Object.keys(LIMITS[level]) as PlayerName[]).map(name => table(name, 150, 1, level));
    for (const row of rows) {
      const [low, high] = LIMITS[level][row.player]!;
      expect(row.win, row.player).toBeGreaterThanOrEqual(low); expect(row.win, row.player).toBeLessThanOrEqual(high);
      expect(row.max, row.player).toBeLessThan(9000);
    }
    const median = rows.find(r => r.player === 'learner')!.median;
    if (level === 'normal') { expect(median).toBeGreaterThan(2700); expect(median).toBeLessThan(5400); }
  }, 60000);
});
