import type { RigPose } from './pose';
import { row, toRow, type Row } from './pose';

/* Key poses. Lengths in metres of a 1.75 m man, angles in degrees; see Pose in core/contracts.ts.
   The weapon angle w grows from 0 (blade straight down) through 90 (level, toward the opponent), 180 (up) to 270
   (level, behind). Blends take the straight road between two numbers, so a cut over the head goes 260 -> 80 and one
   that carries on past the shins keeps falling below zero. */
export const KEYS = {
  /* the plan page's own table, unchanged */
  shoulder: { lean: 3, head: 0, hip: .86, fF: .10, fB: -.10, hF: [.17, .16], w: 207, grip: .27, hB: [-.08, .58] },
  plant: { lean: 2, head: 0, hip: .86, fF: .12, fB: -.12, hF: [.27, .22], w: 181, grip: 'ground', hB: [-.10, .56] },
  windup: { lean: -14, head: -6, hip: .80, fF: .28, fB: -.26, hF: [-.08, -.36], w: 222, grip: .22, hB: 'shaft' },
  swing: { lean: 8, head: 4, hip: .72, fF: .38, fB: -.40, hF: [.34, -.24], w: 138, grip: .22, hB: 'shaft' },
  contact: { lean: 26, head: 8, hip: .62, fF: .46, fB: -.50, hF: [.54, .18], w: 80, grip: .22, hB: 'shaft' },
  follow: { lean: 34, head: 12, hip: .58, fF: .48, fB: -.50, hF: [.36, .50], w: 30, grip: .22, hB: 'shaft' },
  guard: { lean: 6, head: 0, hip: .76, fF: .26, fB: -.24, hF: [.34, -.04], w: 168, grip: .32, hB: 'shaft' },
  recoil: { lean: -30, head: -18, hip: .78, fF: [.26, .10], fB: -.28, hF: [-.28, -.26], w: 245, grip: .3, hB: [-.44, .10] },
  broken: { lean: 40, head: 28, hip: .60, fF: .20, fB: -.18, hF: [.26, .50], w: 96, grip: .3, hB: [.10, .54] },
  roar: { lean: -12, head: -24, hip: .82, fF: .22, fB: -.24, hF: [.36, .24], w: 181, grip: 'ground', hB: [-.42, .12] },
  kushti: { lean: 32, head: -14, hip: .62, fF: .34, fB: -.36, hF: [.50, .08], hB: [.36, .30] },
  lift: { lean: -4, head: -10, hip: .74, fF: .30, fB: -.30, hF: [.14, -.52], hB: [-.20, -.50] },
  drum: { lean: 8, head: 4, hip: .82, fF: .14, fB: -.14, hF: [.36, .30], hB: [.02, .36] },
  bossUp: { lean: -6, head: 0, hip: .84, fF: .24, fB: -.24, hF: [.20, -.40], w: 200, grip: .15, hB: [.44, .20] },
  limp: { lean: -20, head: -30, hip: .70, fF: [.30, .20], fB: [-.10, .05], hF: [-.40, -.30], hB: [.40, -.20] },

  /* standing in a fight. Waryam points his blade at the man; Shamsher holds his upright and shows an open chest */
  ready: { lean: 9, head: -5, hip: .79, fF: .24, fB: -.26, hF: [.26, .24], w: 134, grip: .30, hB: 'shaft' },
  readyRival: { lean: -3, head: 4, hip: .83, fF: .25, fB: -.25, hF: [.40, .10], w: 170, grip: .40, hB: [-.08, .42] },

  /* Vaar 1: down and across, from over the back shoulder */
  coil1: { lean: -13, head: 3, hip: .76, fF: .16, fB: -.32, hF: [-.12, -.28], w: 236, grip: .22, hB: 'shaft' },
  mid1: { lean: 6, head: 2, hip: .72, fF: .34, fB: -.36, hF: [.34, -.30], w: 152, grip: .22, hB: 'shaft' },
  contact1: { lean: 22, head: 0, hip: .68, fF: .44, fB: -.42, hF: [.53, .10], w: 84, grip: .22, hB: 'shaft' },
  follow1: { lean: 28, head: -4, hip: .64, fF: .44, fB: -.44, hF: [.44, .34], w: 52, grip: .24, hB: 'shaft' },
  /* Vaar 2: the backhand. The blade is dragged behind the hip, turns over and rips upward */
  coil2: { lean: 34, head: -22, hip: .60, fF: .34, fB: -.40, hF: [-.22, .42], w: -66, grip: .24, hB: 'shaft', edge: -1 },
  mid2: { lean: 18, head: -8, hip: .66, fF: .36, fB: -.40, hF: [.12, .46], w: 20, grip: .24, hB: 'shaft', edge: -1 },
  contact2: { lean: -2, head: -4, hip: .76, fF: .42, fB: -.36, hF: [.56, -.08], w: 104, grip: .22, hB: [-.40, .16], edge: -1 },
  follow2: { lean: -16, head: -6, hip: .82, fF: .36, fB: -.30, hF: [.34, -.48], w: 168, grip: .22, hB: [-.48, .02], edge: -1 },
  /* Vaar 3: straight over the head and into the earth */
  coil3: { lean: -18, head: -4, hip: .88, fF: [.16, .02], fB: -.20, hF: [.02, -.56], w: 248, grip: .20, hB: 'shaft' },
  mid3: { lean: 10, head: 0, hip: .74, fF: .42, fB: -.40, hF: [.40, -.40], w: 150, grip: .20, hB: 'shaft' },
  contact3: { lean: 38, head: -8, hip: .56, fF: .52, fB: -.54, hF: [.52, .24], w: 76, grip: .20, hB: 'shaft' },
  follow3: { lean: 48, head: -14, hip: .52, fF: .52, fB: -.56, hF: [.48, .42], w: 63, grip: .22, hB: 'shaft' },

  /* Heavy: the whole body behind it. The blade goes level behind the back, then the coil sinks as the charge climbs */
  coilH: { lean: -20, head: 10, hip: .70, fF: .32, fB: -.36, hF: [-.30, -.10], w: 262, grip: .18, hB: 'shaft' },
  coilFull: { lean: -36, head: 20, hip: .57, fF: .50, fB: -.38, hF: [-.40, .10], w: 292, grip: .16, hB: 'shaft' },
  midH: { lean: 2, head: 2, hip: .66, fF: .54, fB: -.48, hF: [.28, -.48], w: 168, grip: .18, hB: 'shaft' },
  contactH: { lean: 38, head: -4, hip: .54, fF: .64, fB: -.60, hF: [.58, .12], w: 82, grip: .18, hB: 'shaft' },
  followH: { lean: 54, head: -18, hip: .50, fF: .62, fB: -.60, hF: [.40, .44], w: 42, grip: .20, hB: 'shaft' },

  /* Rok: the shaft stood up between the two men, a hand near each end */
  brace: { lean: 12, head: -4, hip: .68, fF: .32, fB: -.38, hF: [.42, -.14], w: 170, grip: .66, hB: 'shaft', gap: -.52 },
  /* A cut stopped by that shaft. `Far` is at the end of the reach, `Near` with the men chest to chest; the real stop
     lies between, wherever the blade meets the shaft. Then the blow comes back up the arms: `kick` */
  stop1Far: { lean: 18, head: 0, hip: .70, fF: .44, fB: -.40, hF: [.52, .02], w: 98, grip: .22, hB: 'shaft' },
  stop1Near: { lean: 0, head: 4, hip: .75, fF: .26, fB: -.36, hF: [.16, -.12], w: 152, grip: .22, hB: 'shaft' },
  kick1: { lean: -14, head: -4, hip: .75, fF: .24, fB: -.42, hF: [.04, -.36], w: 192, grip: .22, hB: 'shaft' },
  stop2Far: { lean: 8, head: -4, hip: .74, fF: .42, fB: -.38, hF: [.55, -.02], w: 94, grip: .24, hB: 'shaft', edge: -1 },
  stop2Near: { lean: -10, head: 6, hip: .74, fF: .22, fB: -.42, hF: [-.55, .02], w: 92, grip: .24, hB: 'shaft', edge: -1 },
  kick2: { lean: -20, head: 8, hip: .70, fF: .24, fB: -.48, hF: [-.06, .06], w: 26, grip: .24, hB: 'shaft', edge: -1 },
  stop3Far: { lean: 24, head: -2, hip: .64, fF: .48, fB: -.48, hF: [.53, -.08], w: 104, grip: .20, hB: 'shaft' },
  stop3Near: { lean: -2, head: 2, hip: .78, fF: .28, fB: -.36, hF: [.14, -.24], w: 150, grip: .20, hB: 'shaft' },
  kick3: { lean: -22, head: -2, hip: .82, fF: [.26, .05], fB: -.36, hF: [-.02, -.54], w: 214, grip: .20, hB: 'shaft' },
  stopHFar: { lean: 30, head: -4, hip: .57, fF: .60, fB: -.58, hF: [.57, -.04], w: 98, grip: .18, hB: 'shaft' },
  stopHNear: { lean: 4, head: 2, hip: .66, fF: .36, fB: -.50, hF: [.12, -.12], w: 148, grip: .18, hB: 'shaft' },
  kickH: { lean: -26, head: 2, hip: .64, fF: [.38, .04], fB: -.54, hF: [-.12, -.38], w: 222, grip: .18, hB: 'shaft' },
  jolt: { lean: -8, head: 10, hip: .62, fF: .24, fB: -.52, hF: [.37, -.14], w: 186, grip: .66, hB: 'shaft', gap: -.52 },
  parryHit: { lean: 20, head: -6, hip: .66, fF: .46, fB: -.42, hF: [.54, -.24], w: 136, grip: .50, hB: [-.44, .02] },
  parryUp: { lean: -8, head: -8, hip: .82, fF: .30, fB: -.26, hF: [.38, -.44], w: 40, grip: .48, hB: [-.46, .06] },
  reel: { lean: -36, head: -14, hip: .70, fF: [.40, .16], fB: -.30, hF: [-.34, -.42], w: 250, grip: .24, hB: [.44, -.30] },
  reel2: { lean: -24, head: -22, hip: .68, fF: .30, fB: -.42, hF: [-.44, -.16], w: 286, grip: .24, hB: [.36, -.10] },

  /* getting out of the way */
  slip: { lean: 66, head: -46, hip: .42, fF: .50, fB: -.64, hF: [-.20, .34], w: 276, grip: .34, hB: [.44, .30] },
  hop: { lean: 30, head: -20, hip: .56, fF: [.60, .05], fB: [.02, .16], air: .05, hF: [-.16, .38], w: 288, grip: .32, hB: [.42, .10] },

  /* Bharak */
  gather: { lean: 28, head: 26, hip: .66, fF: .24, fB: -.28, hF: [.22, .34], w: 160, grip: .42, hB: [.20, .36] },
  bharak: { lean: -18, head: -30, hip: .76, fF: .36, fB: -.36, hF: [.42, -.42], w: 172, grip: .42, hB: [-.50, -.26] },

  /* taking it */
  hitHigh: { lean: -28, head: -30, hip: .74, fF: [.26, .10], fB: -.32, hF: [.46, .04], w: 66, grip: .34, hB: [-.40, -.14] },
  hitLow: { lean: 46, head: 26, hip: .66, fF: .10, fB: -.42, hF: [.44, .20], w: 78, grip: .36, hB: [.12, .34] },
  totter: { lean: -28, head: 6, hip: .66, fF: [.38, .06], fB: -.40, hF: [.46, .26], w: 58, grip: .34, hB: [-.48, -.20] },
  totter2: { lean: 26, head: 24, hip: .62, fF: .34, fB: -.36, hF: [.36, .40], w: 60, grip: .40, hB: [-.34, .28] },
  kneel: { lean: 32, head: 34, hip: .43, fF: .30, fB: -.44, hF: [.42, -.04], w: 183, grip: 'ground', hB: [.10, .50] },
  offered: { lean: 6, head: -26, hip: .43, fF: .28, fB: -.44, hF: [.22, .50], w: 66, grip: .36, hB: [-.20, .50] },
  struck: { lean: -46, head: -40, hip: .58, fF: [.44, .12], fB: -.16, hF: [-.12, -.52], w: 236, grip: .30, hB: [.36, -.44] },
  sprawl: { lean: -50, head: -22, hip: .17, fF: .56, fB: .36, hF: [-.10, -.54], w: 236, grip: .30, hB: [-.22, .46] },
  falling: { lean: -72, head: -22, hip: .30, fF: [.56, .20], fB: .24, hF: [-.40, -.34], w: 262, grip: .30, hB: [.24, -.46] },
  lying: { lean: -87, head: 0, hip: .13, fF: .52, fB: [.86, .02], hF: [-.50, .06], w: 270, grip: .24, hB: [.30, .10] },

  /* the finisher: gather low, then all the way up on one leg, then through the man and out the other side */
  finLow: { lean: 26, head: -16, hip: .64, fF: .30, fB: -.44, hF: [-.20, .36], w: 288, grip: .26, hB: 'shaft' },
  finHigh: { lean: -26, head: 4, hip: .87, fF: [.36, .44], fB: -.10, hF: [-.10, -.56], w: 268, grip: .16, hB: 'shaft' },
  finMid: { lean: 8, head: 0, hip: .72, fF: .56, fB: -.44, hF: [.36, -.44], w: 158, grip: .16, hB: 'shaft' },
  finContact: { lean: 44, head: -8, hip: .50, fF: .68, fB: -.62, hF: [.58, .16], w: 80, grip: .16, hB: 'shaft' },
  finFollow: { lean: 52, head: -34, hip: .44, fF: .66, fB: -.66, hF: [-.48, .22], w: -98, grip: .24, hB: [.30, .38] },

  /* afterwards */
  hoist: { lean: -10, head: -14, hip: .88, fF: .16, fB: -.18, hF: [.18, -.54], w: 176, grip: .48, hB: [-.34, .30] },
  stand: { lean: -4, head: -5, hip: .87, fF: .20, fB: -.18, hF: [.38, .04], w: 180, grip: 'ground', hB: [-.04, .42] },

  /* the lalkara opener */
  inhale: { lean: -16, head: -12, hip: .87, fF: .22, fB: -.22, hF: [.34, .46], w: 58, grip: .40, hB: [-.40, .34] },
  lalkar: { lean: -20, head: -30, hip: .73, fF: .42, fB: -.42, hF: [.50, .02], w: 176, grip: 'ground', hB: [-.50, -.30] },
  flinch: { lean: -22, head: -8, hip: .68, fF: [.12, .14], fB: -.40, hF: [.16, -.22], w: 206, grip: .50, hB: [.34, -.16] },
  clash: { lean: 34, head: -10, hip: .60, fF: .52, fB: -.54, hF: [.48, -.10], w: 122, grip: .34, hB: 'shaft' },

  /* the drummer: hands down on the skins, and hands thrown up */
  drumRest: { lean: 6, head: 8, hip: .82, fF: .14, fB: -.16, hF: [.40, .28], hB: [.10, .34] },
  drumDown: { lean: 12, head: 12, hip: .79, fF: .16, fB: -.18, hF: [.38, .23], hB: [.16, .30] },
  drumUp: { lean: -4, head: -6, hip: .84, fF: .14, fB: -.16, hF: [.46, -.28], hB: [-.12, .10] },
  drumHigh: { lean: -16, head: -20, hip: .86, fF: .20, fB: -.22, hF: [.30, -.52], hB: [-.40, -.22] },
} satisfies Record<string, RigPose>;

export type KeyName = keyof typeof KEYS;
export const KEY_NAMES = Object.keys(KEYS) as KeyName[];
export const ROWS = Object.fromEntries(KEY_NAMES.map(k => [k, toRow(KEYS[k] as RigPose, row())])) as Record<KeyName, Row>;
