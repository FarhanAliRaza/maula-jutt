import { it } from 'vitest';
import type { Difficulty } from '../../core/contracts';
import { applyProposed, show, table } from './lab';
import { ONE_TRICKS, type PlayerName } from './players';

/* The balance table. Slow and chatty, so it only runs when asked for:
     LAB=400 npx vitest run src/ai/lab/balance.test.ts
   LAB_FROM=5000   first seed, to check a tuning on duels it was not made on
   LAB_LEVEL=hard  only that level (or some, with commas)
   LAB_TRICKS=1    adds the players who only know one trick
   LAB_SET='{"ai.shamsher.hard":{"anticipate":0.5}}'   tries other numbers without editing anything */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
it.runIf(env.LAB)('balance table', () => {
  applyProposed();
  const extra = env.LAB_SET ? JSON.parse(env.LAB_SET) as Record<string, Record<string, number>> : null;
  if (extra) applyProposed(true, extra);
  const names = ['masher', 'novice', 'learner', 'skilled', 'presser', 'crowder', ...(env.LAB_TRICKS ? ONE_TRICKS : [])] as PlayerName[];
  for (const level of (env.LAB_LEVEL ?? 'easy,normal,hard').split(',') as Difficulty[])
    console.log(`\n--- ${level}\n` + names.map(n => show(table(n, Number(env.LAB), Number(env.LAB_FROM ?? 1), level))).join('\n'));
}, 600000);
