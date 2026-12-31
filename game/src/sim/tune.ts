import type { Difficulty } from '../core/contracts';
import { tuning, type TuningGroup } from '../core/tuning';

/* Every number of the duel that is not a move row. Times are ticks unless the name says otherwise. */
export const DUM = tuning('sim.dum', {
  regenPerSec: 5, regenDelay: 60,       // how much each man has is in the level groups
  brokenTicks: 150, recoverTo: .4, escapeTo: .35, breakHitstop: 12, breakSlowmo: 0,
});
export const JOSH = tuning('sim.josh', { max: 3, start: 0, perfectRok: 1, perfectDodge: 1 });
export const TAAL = tuning('sim.taal', { ticksPerBeat: 40, window: 4, bonus: 1.3, beatsPerBar: 4 });

export const MOVE = tuning('sim.walk', {
  forwardPerSec: 2.4, backPerSec: 1.8, accelTicks: 4, minGap: .9, partPerTick: .14,
  stepIn: 1.1,               // an attacker's step stops this far from the target, so bodies do not overlap
  stride: .54,               // metres per footfall: twice rig.gait.step, so sound and feet agree
  pushEase: .28,             // share of the remaining pushback travelled each tick
  blockPush: .6,             // pushback of a blocked hit, as a share of a clean one
});
export const BUFFER = tuning('sim.input', { bufferTicks: 8 });
export const CHARGE = tuning('sim.charge', {
  fullTicks: 30, maxHold: 120,
  minRelease: 12,            // a released heavy always shows at least this much wind-up
  noJoshCap: .6,             // without a pip the charge stops climbing here: the glow must not lie
});
export const ROK = tuning('sim.rok', {
  spamTicks: 26, spamWindow: 3,   // a guard that caught nothing makes the next one, if soon, less exact
  rePress: 4,                // ticks into guardHit from which a new press counts as a new Rok
  attackerDum: 22,           // what the rival's perfect Rok takes from the player; the other way round is in the level groups
  parriedTicks: 40, parryTicks: 14, parryCancel: 3, push: .3,
  hitstop: 8, slowmo: 20, blockHitstop: 2,
});
/* Everything that differs by level, one group each. The first seven are the rival's wind-ups, longer than the player's so
   that they can be read: each multiplies `startup` in the `sim.move.<id>` group of the same name, rounded to a whole tick.
   After changing them, or `cancelLate`, run the tests: they hold the rule about which links of his string a man who was
   hit and holds Rok can still block (all of them on easy and normal; on hard everything but light1 into light2). */
const level = (name: Difficulty, values: LevelNumbers) => tuning('sim.difficulty.' + name, values);
interface LevelNumbers extends TuningGroup {
  light1: number; light2: number; light3: number; heavy: number; heavyCharged: number; roar: number; finisher: number;
  cancelLate: number;        // ticks his cancel point falls after the player's
  playerPerfectTicks: number;   // also the shortest time the player's tapped guard stays up
  rivalPerfectTicks: number;
  playerDum: number; rivalDum: number;
  rivalDamage: number;       // times the Dum of every blow of his that is not blocked, a broken guard included
  blockCost: number;         // times the Dum the player loses by blocking
  perfectRokDum: number;     // what the player's perfect Rok takes from him
}
export const LEVELS: Readonly<Record<Difficulty, LevelNumbers>> = {
  // 2.4 lets a player who needs a third of a second still raise his guard in time.
  easy: level('easy', { light1: 2.4, light2: 2.4, light3: 2.4, heavy: 1.45, heavyCharged: 1.3, roar: 2.5, finisher: 1, cancelLate: 0, playerPerfectTicks: 9, rivalPerfectTicks: 7, playerDum: 220, rivalDum: 510, rivalDamage: 1, blockCost: 1, perfectRokDum: 22 }),
  normal: level('normal', { light1: 1.75, light2: 1.75, light3: 1.75, heavy: 1.3, heavyCharged: 1.15, roar: 2, finisher: 1, cancelLate: 1, playerPerfectTicks: 7, rivalPerfectTicks: 7, playerDum: 220, rivalDum: 510, rivalDamage: 1.1, blockCost: 1.3, perfectRokDum: 22 }),
  hard: level('hard', { light1: 1.4, light2: 1.4, light3: 1.4, heavy: 1.15, heavyCharged: 1.05, roar: 1.6, finisher: 1, cancelLate: 1, playerPerfectTicks: 5, rivalPerfectTicks: 8, playerDum: 220, rivalDum: 510, rivalDamage: 1.25, blockCost: 1.6, perfectRokDum: 16 }),
};
export const DODGE = tuning('sim.dodge', {
  travelFrom: 0, travelTo: 16,
  slack: .9,                 // how far past an attack's reach a dodger still counts as having been in its path
  perfectFree: 14,           // after a perfect dodge the next action may start from this tick
  hitstop: 8, slowmo: 20,
});
export const FINISH = tuning('sim.finisher', { reach: 2.6, gap: 1.3, settleTicks: 150, downTicks: 40 });
export const DRUM = tuning('sim.drummer', { doubleBelow: .3, doubleUntil: .35 });
export const TASVEER = tuning('sim.tasveer', { black: 15, stroke: 45, hoarding: 90, drip: 30, flash: 12, shortenAfter: 3 });
export const OPENER = tuning('sim.opener', {
  walkPerSec: 1.6, walkGap: 3.4, walkTimeout: 240,
  stareTicks: 90, breathTicks: 70, breathDrain: 2, patience: 300,
  flinchMin: 25, flinchMax: 80, perfect: 10, good: 22, giveUp: 60,
  shoutTicks: 40,            // the flood and the word, after the release
  clashTicks: 30, impactTick: 12, clashGap: 1.6,
  perfectRivalDum: .7, perfectStagger: 40, missPlayerDum: .75, missStun: 24,
  skipGap: 3.2,
});
export const DUMMY = tuning('sim.dummy', { guardEvery: 240, guardFor: 60, homeAfter: 60 });
