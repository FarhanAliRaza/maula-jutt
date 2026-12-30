import { Btn, NO_INPUT, type DuelConfig, type DuelState, type GameEvent, type InputFrame, type Sim } from '../core/contracts';
import { createSim } from './index';

/* Helpers for the tests and the playtest. Not used by the game. */

/** FNV-1a over the whole public state: two runs that differ in any field differ here. */
export function stateHash(s: DuelState): string {
  const text = JSON.stringify(s);
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(16);
}

/** Turns "these buttons are down" into frames with edges, the way the input module does. */
export function pad() {
  let last = 0;
  return (held: number, move: InputFrame['move'] = 0): InputFrame => {
    const f = { move, held, pressed: held & ~last, released: last & ~held };
    if (f.pressed) f.pressed |= Btn.Any;
    last = held;
    return f;
  };
}

type Intent = number | [held: number, move: InputFrame['move']];
const frameOf = (p: ReturnType<typeof pad>, i: Intent) => (typeof i === 'number' ? p(i) : p(i[0], i[1]));

export interface Rig { sim: Sim; log: (GameEvent & { at: number })[]; step(a?: Intent, b?: Intent): GameEvent[]; run(n: number, a?: Intent, b?: Intent): void; to(tick: number): void; until(done: (s: DuelState) => boolean, a?: Intent, b?: Intent, max?: number): number; of<T extends GameEvent['type']>(type: T): (Extract<GameEvent, { type: T }> & { at: number })[]; }

/** A duel already in the fight, with the men `gap` metres apart around the middle of the field. */
export function duel(gap = 1.4, cfg: Partial<DuelConfig> = {}): Rig {
  const sim = createSim();
  sim.reset({ arena: 'field_dusk', seed: 7, rival: 'shamsher', skipOpener: true, ...cfg });
  if (cfg.skipOpener !== false) { sim.state.fighters[0].x = -gap / 2; sim.state.fighters[1].x = gap / 2; }
  const pa = pad(), pb = pad();
  const kit: Rig = {
    sim, log: [],
    step(a = 0, b = 0) { const ev = sim.step([frameOf(pa, a), frameOf(pb, b)]); for (const e of ev) kit.log.push({ ...e, at: sim.state.tick }); return ev; },
    run(n, a = 0, b = 0) { for (let i = 0; i < n; i++) kit.step(a, b); },
    to(tick) { while (sim.state.tick < tick) kit.step(); },
    until(done, a = 0, b = 0, max = 2000) { let n = 0; while (!done(sim.state)) { if (++n > max) throw new Error('never happened'); kit.step(a, b); } return n; },
    of(type) { return kit.log.filter(e => e.type === type) as never; },
  };
  return kit;
}
export { NO_INPUT };
