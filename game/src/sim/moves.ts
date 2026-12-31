import type { ActionId, Difficulty, FighterId, MoveDef, MoveId, TellKind } from '../core/contracts';
import { tuning, type TuningGroup } from '../core/tuning';
import { LEVELS } from './tune';

/* The gandasa as rows of data. A row reads its numbers through getters, so a slider in the feel lab changes the move
   on the very next swing. Ids match the ActionId that plays the move, except `heavyCharged`, which is played by `heavy`. */

/** What the sim needs beyond the shared MoveDef. */
export interface MoveRow extends MoveDef {
  blockStun: number;         // ticks a guarding target is held in guardHit
  hitstop: number;           // base freeze of a clean hit, before the player's setting
  heavy: boolean;
}

interface Numbers extends TuningGroup {
  startup: number; active: number; recovery: number; cancelFrom: number;
  reachFrom: number; reachTo: number; advance: number;
  dum: number; dumBlocked: number; joshCost: number; joshGain: number;
  hitStun: number; blockStun: number; pushback: number; whooshLead: number; hitstop: number;
}

const ZERO: Numbers = { startup: 0, active: 0, recovery: 0, cancelFrom: -1, reachFrom: 0, reachTo: 0, advance: 0, dum: 0, dumBlocked: 0, joshCost: 0, joshGain: 0, hitStun: 0, blockStun: 0, pushback: 0, whooshLead: 0, hitstop: 0 };

function row(id: MoveId, action: ActionId, tell: TellKind, numbers: Partial<Numbers>, flags: { guardBreak?: boolean; heavy?: boolean } = {}): MoveRow {
  const n = tuning('sim.move.' + id, { ...ZERO, ...numbers } as Numbers);
  return {
    id, action, tell, weapon: 'gandasa', guardBreak: !!flags.guardBreak, heavy: !!flags.heavy,
    get startup() { return n.startup; }, get active() { return n.active; }, get recovery() { return n.recovery; },
    get cancelFrom() { return n.cancelFrom; }, get reach(): [number, number] { return [n.reachFrom, n.reachTo]; },
    get advance() { return n.advance; }, get dum() { return n.dum; }, get dumBlocked() { return n.dumBlocked; },
    get joshCost() { return n.joshCost; }, get joshGain() { return n.joshGain; }, get hitStun() { return n.hitStun; },
    get blockStun() { return n.blockStun; }, get pushback() { return n.pushback; }, get whooshLead() { return n.whooshLead; },
    get hitstop() { return n.hitstop; },
  };
}

/* Stun is set against the recovery it has to cover. A clean Vaar links into the next one; a blocked Vaar 3 or Heavy
   leaves the attacker about eleven ticks behind, which is exactly enough to be punished by a Vaar 1. */
export const MOVES = {
  light1: row('light1', 'light1', 'light', { startup: 9, active: 3, recovery: 14, cancelFrom: 6, reachTo: 1.75, advance: .25, dum: 14, dumBlocked: 5, joshGain: .34, hitStun: 22, blockStun: 10, pushback: .22, whooshLead: 4, hitstop: 5 }),
  light2: row('light2', 'light2', 'light', { startup: 8, active: 3, recovery: 15, cancelFrom: 6, reachTo: 1.75, advance: .3, dum: 14, dumBlocked: 5, joshGain: .34, hitStun: 25, blockStun: 10, pushback: .25, whooshLead: 4, hitstop: 5 }),
  light3: row('light3', 'light3', 'light', { startup: 12, active: 4, recovery: 22, reachTo: 1.9, advance: .45, dum: 22, dumBlocked: 8, joshGain: .34, hitStun: 30, blockStun: 14, pushback: .9, whooshLead: 5, hitstop: 5 }),
  heavy: row('heavy', 'heavy', 'heavy', { startup: 28, active: 4, recovery: 26, reachTo: 2, advance: .7, dum: 30, dumBlocked: 16, joshGain: .34, hitStun: 36, blockStun: 18, pushback: 1, whooshLead: 6, hitstop: 8 }, { heavy: true }),
  heavyCharged: row('heavyCharged', 'heavy', 'unblockable', { startup: 12, active: 4, recovery: 28, reachTo: 2.5, advance: .9, dum: 42, dumBlocked: 28, joshCost: 1, joshGain: .34, hitStun: 44, blockStun: 45, pushback: 1.3, whooshLead: 7, hitstop: 8 }, { guardBreak: true, heavy: true }),
  roar: row('roar', 'roar', 'roar', { startup: 8, active: 6, recovery: 20, reachTo: 2.6, dum: 10, dumBlocked: 10, joshCost: 1, hitStun: 40, pushback: .6, hitstop: 5 }, { guardBreak: true }),
  finisher: row('finisher', 'finisher', 'finisher', { startup: 34, active: 6, reachTo: 2.6, whooshLead: 8, hitstop: 8 }, { heavy: true }),
  // Not attacks: here so frame data can be shown for them. A fighter using them has moveId null.
  guard: row('guard', 'guard', 'light', { recovery: 6 }),
  dodge: row('dodge', 'dodge', 'light', { startup: 3, active: 11, recovery: 8, advance: 1.6 }),
} satisfies Record<string, MoveRow>;

export type GandasaMove = keyof typeof MOVES;
type MoveTable = Readonly<Record<GandasaMove, MoveRow>>;

const WOUND = ['light1', 'light2', 'light3', 'heavy', 'heavyCharged', 'roar', 'finisher'] as const;

/** The table as the rival plays it on one level: longer wind-ups and a later cancel. Everything else reads the base row, live. */
function rivalTable(level: Difficulty): MoveTable {
  const L = LEVELS[level], table: Record<GandasaMove, MoveRow> = { ...MOVES };
  for (const id of WOUND) {
    const base: MoveRow = MOVES[id];
    table[id] = Object.defineProperties({}, {
      ...Object.getOwnPropertyDescriptors(base),
      startup: { enumerable: true, get: () => Math.max(1, Math.round(base.startup * L[id])) },
      cancelFrom: { enumerable: true, get: () => (base.cancelFrom < 0 ? base.cancelFrom : base.cancelFrom + L.cancelLate) },
    }) as MoveRow;
  }
  return table;
}
export const RIVAL_MOVES: Readonly<Record<Difficulty, MoveTable>> = { easy: rivalTable('easy'), normal: rivalTable('normal'), hard: rivalTable('hard') };

/** The effective frame data of one fighter on a level. The player's is the base table on all of them. */
export const movesFor = (id: FighterId, difficulty: Difficulty = 'normal'): MoveTable => (id === 1 ? RIVAL_MOVES[difficulty] : MOVES);
