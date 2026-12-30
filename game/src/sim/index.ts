import type { DuelConfig, DuelState, FighterState, FighterId, Sim } from '../core/contracts';
import { arenaDef } from '../core/arenas';
/* STUB. Replaced by the sim module. Two fighters stand still. */
const fighter = (id: FighterId, x: number): FighterState => ({ id, x, y: 0, vx: 0, facing: id === 0 ? 1 : -1, weapon: 'gandasa', action: 'idle', actionTick: 0, stage: 'none', stageT: 0, moveId: null,
  combo: 0, charge: 0, dum: 100, dumMax: 100, josh: 0, invulnerable: false, guarding: false, perfectWindow: false, hitTick: -1, tell: null });
export function createSim(): Sim {
  const make = (cfg: DuelConfig): DuelState => ({ tick: 0, phase: 'fight', phaseTick: 0, fighters: [fighter(0, -1.4), fighter(1, 1.4)], hitstop: 0, slowmo: 0,
    beat: { ticksPerBeat: 40, originTick: 0, index: 0, phase: 0, onBeat: false, drummer: 'groove' }, opener: { breath: 0, flinchTick: -1, result: null }, tasveer: null, winner: null,
    stats: { ticks: 0, hitsLanded: [0, 0], hitsBlocked: [0, 0], perfectRoks: [0, 0], perfectDodges: [0, 0], onBeatHits: [0, 0], playerHitDuring: {}, playerHitBy: {} }, arena: arenaDef(cfg.arena).id });
  let state = make({ arena: 'field_dusk', seed: 1, rival: 'shamsher' });
  return { get state() { return state; }, reset(cfg) { state = make(cfg); }, step() { state.tick++; state.phaseTick++; state.beat.phase = (state.tick % 40) / 40; state.beat.index = Math.floor(state.tick / 40); return []; }, moves: {} };
}
