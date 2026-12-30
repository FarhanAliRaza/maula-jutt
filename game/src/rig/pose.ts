import type { Pose, Vec2 } from '../core/contracts';
import { clamp, lerp } from '../core/math';

/* A pose while it is being worked on: a flat row of numbers, so blending two of them is one loop and nothing has a
   special case that pops half way ("both hands on the shaft" is a weight, not a switch). */
export type Row = Float64Array;
export const LEAN = 0, HEAD = 1, HIP = 2, FFX = 3, FFY = 4, FBX = 5, FBY = 6, HFX = 7, HFY = 8, HBX = 9, HBY = 10,
  HOLD = 11,      // 0 the back hand is free, 1 it is on the shaft
  W = 12, GRIP = 13,
  PLANT = 14,     // 1 the butt rests on the ground
  GAP = 15,       // where the back hand holds: metres along the shaft from the front hand, negative toward the butt
  EDGE = 16,      // 1 the blade's edge leads a downward cut, -1 it is turned over for the backhand
  AIR = 17, ROT = 18, ARMED = 19;
export const ROW = 20;
export const row = (): Row => new Float64Array(ROW);

/** The contract's Pose plus what an in-between needs. A plain Pose is a valid RigPose. */
export interface RigPose extends Pose { hold?: number; free?: Vec2; plant?: number; gap?: number; edge?: number }

const GAP0 = -.3;
export function toRow(p: RigPose, out: Row): Row {
  const f = p.fF, b = p.fB, held = p.hB === 'shaft';
  out[LEAN] = p.lean; out[HEAD] = p.head; out[HIP] = p.hip;
  if (typeof f === 'number') { out[FFX] = f; out[FFY] = 0; } else { out[FFX] = f[0]; out[FFY] = f[1]; }
  if (typeof b === 'number') { out[FBX] = b; out[FBY] = 0; } else { out[FBX] = b[0]; out[FBY] = b[1]; }
  out[HFX] = p.hF[0]; out[HFY] = p.hF[1];
  if (p.hB === 'shaft') { out[HBX] = p.free ? p.free[0] : p.hF[0] - .10; out[HBY] = p.free ? p.free[1] : p.hF[1] + .14; } else { out[HBX] = p.hB[0]; out[HBY] = p.hB[1]; }
  out[HOLD] = p.hold ?? (held ? 1 : 0);
  out[ARMED] = p.w == null ? 0 : 1; out[W] = p.w ?? 150;
  out[PLANT] = p.plant ?? (p.grip === 'ground' ? 1 : 0); out[GRIP] = typeof p.grip === 'number' ? p.grip : .55;
  out[GAP] = p.gap ?? GAP0; out[EDGE] = p.edge ?? 1; out[AIR] = p.air ?? 0; out[ROT] = p.rot ?? 0;
  return out;
}

export function toPose(r: Row): RigPose {
  const p: RigPose = { lean: r[LEAN], head: r[HEAD], hip: r[HIP], fF: [r[FFX], r[FFY]], fB: [r[FBX], r[FBY]], hF: [r[HFX], r[HFY]],
    hB: r[HOLD] >= .5 ? 'shaft' : [r[HBX], r[HBY]] };
  // the extra fields appear only when they say something the plain ones do not, so a caller may override hB or grip
  if (r[HOLD] > 0 && r[HOLD] < 1) { p.hold = r[HOLD]; p.free = [r[HBX], r[HBY]]; }
  if (r[ARMED]) { p.w = r[W]; p.grip = r[PLANT] >= 1 ? 'ground' : r[GRIP]; if (r[PLANT] > 0 && r[PLANT] < 1) p.plant = r[PLANT]; }
  if (r[GAP] !== GAP0) p.gap = r[GAP];
  if (r[EDGE] !== 1) p.edge = r[EDGE];
  if (r[AIR]) p.air = r[AIR];
  if (r[ROT]) p.rot = r[ROT];
  return p;
}

/** out may be a or b. */
export function mixRow(a: Row, b: Row, t: number, out: Row): Row {
  const aw = a[ARMED], bw = b[ARMED];
  for (let i = 0; i < ROW; i++) {
    if (aw !== bw && (i === W || i === GRIP || i === PLANT || i === GAP || i === EDGE)) out[i] = aw ? a[i] : b[i];
    else out[i] = lerp(a[i], b[i], t);
  }
  out[ARMED] = aw === bw ? aw : t < .5 ? aw : bw;
  return out;
}

const A = row(), B = row();
export const blendPose = (a: Pose, b: Pose, t: number): RigPose => toPose(mixRow(toRow(a, A), toRow(b, B), t, A));

/** Turn w by whole circles so it is within half a turn of `near`: after a flourish the blade does not spin back. */
export const nearestTurn = (w: number, near: number) => w + 360 * Math.round((near - w) / 360);
export const unit = (x: number) => clamp(x, 0, 1);
