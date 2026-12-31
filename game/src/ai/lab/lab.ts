import type { Difficulty, GameEvent, InputFrame } from '../../core/contracts';
import { resetTuning, tuning } from '../../core/tuning';
import { createSim } from '../../sim';
import { Shamsher } from '../shamsher';
import { createPlayer, type PlayerName } from './players';

/* The balance lab: whole duels, opener included, between a simulated player and Shamsher in the real sim. */

/** Changes to the sim's numbers under trial. They live here, not in src/sim, until the planner adopts them. When this is empty
    the lab plays by the sim's own rules. */
export const PROPOSED: Record<string, Record<string, number>> = {
  'sim.difficulty.normal': { rivalDum: 590, playerDum: 230, perfectRokDum: 14 },
  'sim.difficulty.hard': { perfectRokDum: 14 },
};
export function applyProposed(on = true, set = PROPOSED) {
  for (const [group, values] of Object.entries(set)) { resetTuning(group); if (on) Object.assign(tuning(group, {}), values); }
}

export interface DuelResult { won: boolean | null; fight: number; total: number; hurt: Record<string, number>; hits: [number, number]; roks: [number, number]; strings: Record<string, number>; dum: number }

export const LIMIT = 60 * 60 * 6;

export function playDuel(name: PlayerName, seed: number, difficulty: Difficulty = 'normal'): DuelResult {
  const sim = createSim(), brain = new Shamsher(), player = createPlayer(name, seed * 7919 + 13);
  sim.reset({ arena: 'field_dusk', seed, rival: 'shamsher', difficulty }); brain.reset(seed);
  const hurt: Record<string, number> = {}, strings: Record<string, number> = {};
  let playing: string | null = null;
  while (sim.state.phase !== 'over' && sim.state.phase !== 'tasveer' && sim.state.tick < LIMIT) {
    const frames: [InputFrame, InputFrame] = [player.think(sim.state), brain.think(sim.state, 1)];
    if (brain.playing !== playing) { playing = brain.playing; if (playing) strings[playing] = (strings[playing] ?? 0) + 1; }
    for (const e of sim.step(frames) as GameEvent[]) {
      if (e.type === 'hit' && e.target === 0) { const k = e.move + (e.tier === 1 ? ' (blocked)' : ''); hurt[k] = (hurt[k] ?? 0) + e.dum; }
      if (e.type === 'perfectRok' && e.fighter === 1) hurt['his perfect Rok'] = (hurt['his perfect Rok'] ?? 0) + 22;
    }
  }
  const s = sim.state;
  return { won: s.winner === null ? null : s.winner === 0, fight: s.stats.ticks, total: s.tick, hurt, hits: s.stats.hitsLanded, roks: s.stats.perfectRoks, strings, dum: s.fighters[1].dum };
}

const quantile = (v: number[], q: number) => v.slice().sort((a, b) => a - b)[Math.min(v.length - 1, Math.floor(v.length * q))] ?? 0;

export interface Row { player: PlayerName; duels: number; win: number; median: number; wonIn: number; p90: number; max: number; unfinished: number; killers: string; hits: string; roks: string; strings: string }

export function table(name: PlayerName, duels: number, from = 1, difficulty: Difficulty = 'normal'): Row {
  const all = Array.from({ length: duels }, (_, i) => playDuel(name, from + i, difficulty)), hurt: Record<string, number> = {}, strings: Record<string, number> = {};
  for (const d of all) { if (d.won === false) for (const k in d.hurt) hurt[k] = (hurt[k] ?? 0) + d.hurt[k]!; for (const k in d.strings) strings[k] = (strings[k] ?? 0) + d.strings[k]!; }
  const sum = Object.values(hurt).reduce((a, b) => a + b, 0) || 1, mean = (f: (d: DuelResult) => number) => (all.reduce((a, d) => a + f(d), 0) / duels).toFixed(1);
  const fights = all.map(d => d.fight);
  return {
    player: name, duels, win: all.filter(d => d.won).length / duels, median: quantile(fights, .5), wonIn: quantile(all.filter(d => d.won).map(d => d.fight), .5), p90: quantile(fights, .9), max: Math.max(...fights), unfinished: all.filter(d => d.won === null).length,
    killers: Object.entries(hurt).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k} ${Math.round(100 * v / sum)}%`).join(', '),
    hits: `${mean(d => d.hits[0])}/${mean(d => d.hits[1])}`, roks: `${mean(d => d.roks[0])}/${mean(d => d.roks[1])}`,
    strings: Object.entries(strings).map(([k, v]) => `${k} ${(v / duels).toFixed(1)}`).join(', '),
  };
}

export const show = (r: Row) => `${r.player.padEnd(8)} win ${(r.win * 100).toFixed(1).padStart(5)}%  median ${(r.median / 60).toFixed(0)}s (${r.median})  won in ${(r.wonIn / 60).toFixed(0)}s  p90 ${(r.p90 / 60).toFixed(0)}s  max ${(r.max / 60).toFixed(0)}s  unfinished ${r.unfinished}  hits ${r.hits}  roks ${r.roks}\n         hurt by: ${r.killers}\n         strings: ${r.strings}`;
