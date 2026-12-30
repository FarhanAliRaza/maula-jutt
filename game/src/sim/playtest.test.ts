import { expect, it } from 'vitest';
import { CAREFUL, playtest, ROOKIE, STEADY } from './playtest';

it('a scripted duel ends, and in under two minutes', () => {
  for (const [name, a, b] of [['steady v rookie', STEADY, ROOKIE], ['rookie v steady', ROOKIE, STEADY], ['even', STEADY, STEADY], ['careful', CAREFUL, CAREFUL]] as const) {
    const runs = Array.from({ length: 40 }, (_, i) => playtest(i + 1, a, b));
    const sort = (k: 'ticks' | 'fight') => runs.map(r => r[k]).sort((x, y) => x - y), total = sort('ticks'), fight = sort('fight');
    console.log(`${name}: player wins ${runs.filter(r => r.winner === 0).length}/40, fight ticks min ${fight[0]} median ${fight[20]} max ${fight[39]}, whole duel median ${total[20]} max ${total[39]}`);
    expect(runs.every(r => r.winner !== null)).toBe(true);
    expect(fight[20]).toBeLessThan(7200);
  }
});
