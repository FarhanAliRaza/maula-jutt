import type { Difficulty } from '../core/contracts';
import { tuning } from '../core/tuning';

/* Everything about Shamsher that can be tuned by feel, one group per level. Times are ticks, chances are 0..1, distances are
   metres. These are the numbers of the easy level; the others say only what they do differently. */
const EASY = {
  // reading the other man
  reactMin: 16, reactMax: 22,      // he answers what he saw this long after it happened, never sooner
  guardLight: .55,                 // having seen a Vaar, he covers for the rest of the string
  guardHeavy: .7,                  // having seen a heavy wind up, he gets his guard there
  perfectRok: .3,                 // ... and waits for the exact moment instead
  dodge: .5,                       // steps back from a long coil or a charged heavy
  punish: .7,                      // answers a big blow he blocked, or a swing that missed in front of him
  riposte: .95,                    // follows up his own perfect Rok
  anticipate: .7,                  // guards on a hunch when the other man walks into reach
  meet: .1, meetGap: 2.75,         // or swings first, while the other man is still walking onto it
  hunchEvery: 50,
  readString: .45,                  // after blocking one Vaar, times a perfect Rok for the next
  readSecond: 3, readThird: 7,     // ticks after the blow has let go of him, for the second Vaar and the third
  readHeavy: 33,                   // ticks after a blocked heavy, for the Vaar behind it
  wakeGuard: .55,                  // comes out of a stun behind his guard
  adapt: .5,                       // how far habits bend the chances above. 0 turns learning off
  // his pace
  aggression: 1,                   // divides the time he spends sizing the other man up
  patience: 1800, temper: 2,       // from this tick of the fight he presses, up to this much harder
  stalkMin: 50, stalkMax: 110,
  preferGap: 2.4,                  // where he likes to stand: just outside a Vaar
  restMin: 45, restMax: 78,        // hands down after a string: the opening he always gives
  restGuard: .25,                  // his guard chances are multiplied by this while he rests
  setFeet: 3,                      // he stands planted in reach this long before a string
  beatWait: 1,                     // 1: his blow lands on the drum (or halfway between two beats), 0: at once
  // his strings
  wPair: 2.4, wVaarHeavy: 1, wHeavy: 2.5, wCoil: 2.2,     // how often each comes, before habits are counted
  vaarFrom: 1.8,                   // the distance he starts a Vaar from
  punishEarly: 0,                  // answers a guard that is up too soon with a heavy, or a full charge if he has the Josh
  holdOff: 30,                     // how long he waits in front of a guard that is already up
  lateThird: .5, tripleBlocked: .6,   // the third Vaar held back a moment; and tried against a guard
  heavyHold: 16,                   // he coils this long before letting a heavy go, so it can be read
  chargeExtra: 8,                  // ticks a full charge is held before the release
  triple: .6,                      // the third Vaar, when he saw the first one land
  bharak: .3,                      // roars a crowding player off him, if he has the Josh
  crowdGap: 1.35, crowdTicks: 30,
  faceGap: 1.6,                    // nearer than this he will not just stand, except in his own opening
  strikeClose: .5,                 // ... and this is how often the answer is a blow
  roarClose: .6,                   // the roar, if he has the Josh
  stepOut: .7,                     // a step back and a heavy
  heavyClose: .5,                  // a heavy where he stands; what is left is Vaar-Vaar
  invite: .5, inviteMin: 3, inviteMax: 14,   // lets the guard fall before a crowding man, and brings it up on a guess
  pressHeavy: .3,                  // Vaar and heavy, for a man who Roks the second Vaar
  guardStrike: 90,                  // a guard nobody hits may turn into a Vaar from this tick
  stareMin: 75, stareMax: 135,      // how long he looks at a crowding man over his guard
  holdGround: .8,                  // how often he denies his opening to a man who never leaves his face
  // breath and mercy
  lowDum: .3, backOffTicks: 160, backOffEvery: 600,
  mercy: 45,                       // the beat he leaves a broken man before walking in
};

/** The game as it is meant: he presses, mixes his strings and does not leave a man alone behind his guard. */
const NORMAL: typeof EASY = { ...EASY,
  stalkMin: 20, stalkMax: 45, restMin: 17, restMax: 33, restGuard: .5, punishEarly: .7, holdOff: 10,
  guardLight: .7, guardHeavy: .85, punish: .85, chargeExtra: 6,
  wCoil: 3, wVaarHeavy: 1.6, lateThird: .6,
};

/** Hardly a gap. He still never hides a wind-up, and still sees only what has had time to reach him. */
const HARD: typeof EASY = { ...NORMAL,
  stalkMin: 5, stalkMax: 25, restMin: 10, restMax: 22, restGuard: .8, punishEarly: .95, holdOff: 0,
  guardLight: .85, guardHeavy: .95, wakeGuard: .8, punish: 1, dodge: .8,
};

export type Knobs = typeof EASY;
export const KNOBS: Readonly<Record<Difficulty, Knobs>> = {
  easy: tuning('ai.shamsher.easy', EASY), normal: tuning('ai.shamsher.normal', NORMAL), hard: tuning('ai.shamsher.hard', HARD),
};
