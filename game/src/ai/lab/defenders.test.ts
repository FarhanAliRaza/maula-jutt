import { it } from 'vitest';
import { createSim } from '../../sim';
import { createBrain } from '..';
import { Btn, type Difficulty, type InputFrame } from '../../core/contracts';
/* What happens to three kinds of defender against Shamsher: one who holds Rok all the time, one who raises it N ticks after
   seeing a wind-up begin, and one who does nothing. */
function run(seed: number, react: number | 'hold' | 'none', difficulty: Difficulty) {
  const sim = createSim(), brain = createBrain('shamsher'); brain.reset(seed); sim.reset({ arena: 'field_dusk', seed, rival: 'shamsher', difficulty, skipOpener: true });
  let held = 0, seen = -1; const out = { clean: 0, blocked: 0, perfect: 0, by: {} as Record<string, number>, ticks: 0, winner: -1 as number | null };
  for (let t = 0; t < 60 * 60 && sim.state.phase !== 'over'; t++) {
    const s = sim.state, he = s.fighters[1]; let want = 0;
    const threat = he.stage === 'startup' || he.stage === 'active';
    if (threat) { if (seen < 0) seen = s.tick; } else seen = -1;
    if (react === 'hold') want = Btn.Guard; else if (react !== 'none' && threat && s.tick - seen >= react) want = Btn.Guard;
    const f: InputFrame = { move: 0, held: want, pressed: want & ~held, released: held & ~want }; held = want;
    for (const e of sim.step([f, brain.think(s, 1)])) {
      if (e.type === 'hit' && e.target === 0) { if (e.tier === 1) out.blocked++; else { out.clean++; out.by[e.move] = (out.by[e.move] || 0) + 1; } }
      if (e.type === 'perfectRok' && e.fighter === 0) out.perfect++;
    }
    if (s.phase === 'fight') out.ticks++;
  }
  out.winner = sim.state.winner; return out;
}
it.each(['easy', 'normal', 'hard'] as const)('defenders, %s', level => {
  console.log('--- ' + level);
  for (const r of ['hold', 6, 10, 15, 20, 'none'] as const) {
    const tot = { clean: 0, blocked: 0, perfect: 0, ticks: 0, lost: 0, by: {} as Record<string, number> };
    for (let seed = 1; seed <= 20; seed++) { const o = run(seed, r, level); tot.clean += o.clean; tot.blocked += o.blocked; tot.perfect += o.perfect; tot.ticks += o.ticks; if (o.winner === 1) tot.lost++; for (const k in o.by) tot.by[k] = (tot.by[k] || 0) + o.by[k]; }
    console.log(String(r).padEnd(5), 'clean', tot.clean, 'blocked', tot.blocked, 'perfect', tot.perfect, 'lost', tot.lost + '/20', 'secs', Math.round(tot.ticks / 20 / 60), JSON.stringify(tot.by));
  }
});
