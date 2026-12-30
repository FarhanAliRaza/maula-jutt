import { it } from 'vitest';
import { applyProposed, show, table } from './lab';
import { ONE_TRICKS, type PlayerName } from './players';

/* The balance table. Slow and chatty, so it only runs when asked for:
     LAB=400 npx vitest run src/ai/lab/balance.test.ts
   LAB_FROM=5000   first seed, to check a tuning on duels it was not made on
   LAB_TRICKS=1    adds the players who only know one trick
   LAB_STOCK=1     the sim's own numbers, without the proposal
   LAB_SET='{"ai.shamsher":{"anticipate":0.5}}'   tries other numbers without editing anything */
const env = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env ?? {};
it.runIf(env.LAB)('balance table', () => {
  applyProposed(!env.LAB_STOCK);
  const extra = env.LAB_SET ? JSON.parse(env.LAB_SET) as Record<string, Record<string, number>> : null;
  if (extra) applyProposed(true, extra);
  console.log('\n' + (['masher', 'novice', 'learner', 'skilled', ...(env.LAB_TRICKS ? ONE_TRICKS : [])] as PlayerName[]).map(n => show(table(n, Number(env.LAB), Number(env.LAB_FROM ?? 1)))).join('\n'));
}, 600000);
