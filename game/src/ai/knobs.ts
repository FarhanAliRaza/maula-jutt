import { tuning } from '../core/tuning';

/* Everything about Shamsher that can be tuned by feel. Times are ticks, chances are 0..1, distances are metres. */
export const K = tuning('ai.shamsher', {
  // reading the other man
  reactMin: 16, reactMax: 22,      // he answers what he saw this long after it happened, never sooner
  guardLight: .55,                 // having seen a Vaar, he covers for the rest of the string
  guardHeavy: .7,                  // having seen a heavy wind up, he gets his guard there
  perfectRok: .12,                 // ... and waits for the exact moment instead
  dodge: .5,                       // steps back from a long coil or a charged heavy
  punish: .7,                      // answers a big blow he blocked, or a swing that missed in front of him
  riposte: .75,                    // follows up his own perfect Rok
  anticipate: .7,                  // guards on a hunch when the other man walks into reach
  meet: .1,                        // or swings first, before the other man has set his feet
  hunchEvery: 50,
  readString: .25,                 // after blocking one Vaar, times a perfect Rok for the next
  wakeGuard: .55,                  // comes out of a stun behind his guard
  adapt: .5,                       // how far habits bend the chances above. 0 turns learning off
  // his pace
  aggression: 1,                   // divides the time he spends sizing the other man up
  patience: 2700, temper: 2,       // from this tick of the fight he presses, up to this much harder
  stalkMin: 50, stalkMax: 110,
  preferGap: 2.4,                  // where he likes to stand: just outside a Vaar
  restMin: 50, restMax: 80,        // hands down after a string: the opening he always gives
  restGuard: .25,                  // his guard chances are multiplied by this while he rests
  setFeet: 12,                     // he stands planted in reach this long before a string: its warning
  beatWait: 1,                     // 1: he swings on the drum (or halfway between two beats), 0: at once
  // his strings
  heavyHold: 16,                   // he coils this long before letting a heavy go, so it can be read
  chargeExtra: 8,                  // ticks a full charge is held before the release
  triple: .5,                      // the third Vaar, when he saw the first one land
  bharak: .3,                      // roars a crowding player off him, if he has the Josh
  crowdGap: 1.35, crowdTicks: 30,
  faceGap: 1.6,                    // nearer than this he will not just stand, except in his own opening
  strikeClose: .15,                // ... and this is how often the answer is his blade
  stepOut: .95,                    // ... after a step back, with a heavy, instead of a Vaar at once
  guardStrike: 120,                // a guard nobody hits may turn into a Vaar from this tick
  stareMin: 80, stareMax: 170,     // how long he looks at a crowding man over his guard
  holdGround: .3,                  // how often he denies his opening to a man who never leaves his face
  // breath and mercy
  lowDum: .3, backOffTicks: 160, backOffEvery: 600,
  mercy: 45,                       // the beat he leaves a broken man before walking in
});
