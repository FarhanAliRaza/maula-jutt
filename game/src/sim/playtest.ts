import { Btn, type DuelState, type FighterId, type InputFrame } from '../core/contracts';
import { rng } from '../core/math';
import { createSim } from './index';
import { pad } from './testkit';

/* A headless duel between two simple scripts, to see how long a fight lasts and who tends to win. The bots are not the
   game's AI: they see the state late, act on a few rules and make mistakes on purpose.
     run:  npx vitest run src/sim/playtest.test.ts                                                               */
export interface Skill { delay: number; guard: number; perfect: number; aggression: number; }
export const ROOKIE: Skill = { delay: 22, guard: .35, perfect: .05, aggression: .03 };
export const STEADY: Skill = { delay: 16, guard: .6, perfect: .2, aggression: .045 };

/** Waits for openings and leaves long gaps: closer to two people reading each other. */
export const CAREFUL: Skill = { delay: 16, guard: .75, perfect: .2, aggression: .012 };

export function bot(self: FighterId, skill: Skill, seed: number) {
  const r = rng(seed), p = pad();
  let held = 0, hold = 0, chain = 0, seen = 0, answered = false;
  return (s: DuelState): InputFrame => {
    const me = s.fighters[self], foe = s.fighters[self === 0 ? 1 : 0], gap = Math.abs(foe.x - me.x), toward = foe.x > me.x ? 1 : -1;
    if (s.phase === 'walk') return p(0, 1);
    if (s.phase === 'stare') return p(Btn.Roar);
    if (s.phase === 'roar') return p(s.opener.flinchTick >= 0 && s.tick - s.opener.flinchTick > skill.delay - 4 ? 0 : Btn.Roar);
    if (s.phase !== 'fight') return p(0);
    if (hold > 0) { hold--; return p(held); }
    if (held) { held = 0; return p(0); }
    const press = (b: number, ticks: number) => { held = b; hold = ticks; return p(b); };
    if (foe.action === 'broken') return gap < 2.4 ? press(Btn.Heavy, 2) : p(0, toward);
    if (me.action === 'broken') return me.josh >= 1 && r() < .05 ? press(Btn.Roar, 2) : p(0);
    seen = foe.stage === 'startup' ? seen + 1 : 0;
    if (!seen) answered = false;
    if (seen >= Math.min(skill.delay, foe.moveId === 'heavy' ? 99 : 7) && !answered && gap < 2.6) {
      answered = true;
      if (foe.tell === 'unblockable') return press(Btn.Dodge, 2);
      if (r() < skill.guard) return press(Btn.Guard, r() < skill.perfect ? 4 : 26);
    }
    if (chain > 0 && s.tick % 6 === 0) { chain--; return press(Btn.Light, 2); }
    if ((foe.action === 'parried' || foe.stage === 'recovery') && gap < 2 && r() < .15) { chain = 2; return press(Btn.Light, 2); }
    if (gap > 1.6) return p(0, r() < .85 ? toward : 0);
    if (r() < skill.aggression) {
      const k = r();
      if (k < .6) { chain = Math.floor(r() * 3); return press(Btn.Light, 2); }
      if (k < .8) return press(Btn.Heavy, 3);
      if (k < .9 && me.josh >= 1) return press(Btn.Heavy, 34);
      return press(Btn.Dodge, 2);
    }
    return p(0);
  };
}

export interface PlaytestResult { seed: number; winner: FighterId | null; ticks: number; fight: number; hits: [number, number]; roks: [number, number]; }

export function playtest(seed: number, a = STEADY, b = ROOKIE, limit = 60 * 60 * 5): PlaytestResult {
  const sim = createSim(); sim.reset({ arena: 'field_dusk', seed, rival: 'shamsher' });
  const pa = bot(0, a, seed * 31 + 1), pb = bot(1, b, seed * 17 + 2);
  while (sim.state.phase !== 'over' && sim.state.tick < limit) sim.step([pa(sim.state), pb(sim.state)]);
  const s = sim.state;
  return { seed, winner: s.winner, ticks: s.tick, fight: s.stats.ticks, hits: s.stats.hitsLanded, roks: s.stats.perfectRoks };
}
