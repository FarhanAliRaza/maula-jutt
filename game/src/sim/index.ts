import type { Sim } from '../core/contracts';
import { MOVES } from './moves';
import { Duel } from './duel';

export { setHitstopScale } from './duel';

/** The duel: a fixed 60 Hz state machine. No DOM, no clock, no Math.random. */
export function createSim(): Sim {
  let duel = new Duel({ arena: 'field_dusk', seed: 1, rival: 'shamsher' });
  return {
    get state() { return duel.state; },
    reset(cfg) { duel = new Duel(cfg); },
    step(inputs) { return duel.step(inputs); },
    moves: MOVES,
  };
}
