import type { DrawFigure, RigJoints, Vec2 } from '../core/contracts';
import { DEG, clamp, smooth } from '../core/math';
import { AIR, ARMED, EDGE, FBX, FBY, FFX, FFY, GAP, GRIP, HBX, HBY, HEAD, HFX, HFY, HIP, HOLD, LEAN, PLANT, ROT, W, row, toRow, type RigPose, type Row } from './pose';

/* The skeleton: a pose and a place in, joints out. One object is filled again and again, so drawing a fighter does
   not litter. Everything here is in the figure's own upright frame; `rot` is applied by whoever draws. */
const v = (): Vec2 => [0, 0];
export const makeSkel = () => ({
  f: 1, s: 1, b: 1, ground: 0, x: 0,
  hip: v(), neck: v(), head: v(), chest: v(), kF: v(), fF: v(), kB: v(), fB: v(), shF: v(), shB: v(), eF: v(), hF: v(), eB: v(), hB: v(),
  spine: v(), skull: v(),                  // unit vectors: up the back, up the head
  pitchF: 0, pitchB: 0,                    // shoes: 0 flat, positive when the heel is up
  armed: false, tip: v(), butt: v(), dir: v(), edge: 1,
  rot: 0, sink: 0,                         // whole-body turn in radians of screen rotation, and how far to raise it so it lies on the ground
});
export type Skel = ReturnType<typeof makeSkel>;

export const THIGH = .45, SHIN = .45, UPPER = .31, FORE = .29, SPINE = .56;
const LENGTH: Record<string, number> = { gandasa: 1.45, daang: 1.9 };

/** Two bones from S toward (tx, ty). Writes the middle joint and the end that was really reached. */
export function ik(S: Vec2, tx: number, ty: number, a: number, b: number, bend: number, mid: Vec2, end: Vec2): void {
  let dx = tx - S[0], dy = ty - S[1], d = Math.hypot(dx, dy);
  if (d < 1e-3) { dx = 0; dy = 1e-3; d = 1e-3; }
  const m = (a + b) * .999;
  if (d > m) { dx *= m / d; dy *= m / d; d = m; }
  end[0] = S[0] + dx; end[1] = S[1] + dy;
  d = Math.max(d, Math.abs(a - b) + 1e-3);
  const ang = Math.atan2(dy, dx) + Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)) * bend;
  mid[0] = S[0] + Math.cos(ang) * a; mid[1] = S[1] + Math.sin(ang) * a;
}

const R = row();
export const solveSkel = (o: DrawFigure, J: Skel): Skel => solveRow(o, toRow(o.pose as RigPose, R), J);
/** The same from a working row; o.pose is not read. */
export function solveRow(o: DrawFigure, P: Row, J: Skel): Skel {
  const f = o.facing, s = o.scale * o.look.height / 1.75, gr = o.ground, air = P[AIR] * s;
  J.f = f; J.s = s; J.b = o.look.bulk; J.ground = gr; J.x = o.x;
  J.hip[0] = o.x; J.hip[1] = gr - P[HIP] * s - air;
  const la = P[LEAN] * DEG, ha = (P[LEAN] + P[HEAD]) * DEG;
  J.spine[0] = Math.sin(la) * f; J.spine[1] = -Math.cos(la); J.skull[0] = Math.sin(ha) * f; J.skull[1] = -Math.cos(ha);
  J.neck[0] = J.hip[0] + J.spine[0] * SPINE * s; J.neck[1] = J.hip[1] + J.spine[1] * SPINE * s;
  J.head[0] = J.neck[0] + J.skull[0] * .17 * s; J.head[1] = J.neck[1] + J.skull[1] * .17 * s;
  J.chest[0] = J.hip[0] + J.spine[0] * .42 * s; J.chest[1] = J.hip[1] + J.spine[1] * .42 * s;
  J.pitchF = leg(J, o.x, P[FFX], P[FFY], P[HIP], air, J.kF, J.fF); J.pitchB = leg(J, o.x, P[FBX], P[FBY], P[HIP], air, J.kB, J.fB);

  const floor = P[ROT] ? Infinity : gr - .035 * s;         // hands and elbows stay out of the earth
  J.shF[0] = J.neck[0] + .03 * f * s; J.shF[1] = Math.min(J.neck[1] + .06 * s, gr - .1 * s);
  J.shB[0] = J.neck[0] - .05 * f * s; J.shB[1] = J.shF[1];
  arm(J.shF, J.shF[0] + P[HFX] * f * s, Math.min(J.shF[1] + P[HFY] * s, floor), s, f, floor, J.eF, J.hF);

  J.armed = !!P[ARMED] && (o.weapon === 'gandasa' || o.weapon === 'daang'); J.edge = P[EDGE];
  let bx = J.shB[0] + P[HBX] * f * s, by = J.shB[1] + P[HBY] * s;
  if (J.armed) {
    const len = LENGTH[o.weapon as string] * s, wa = P[W] * DEG, D = J.dir;
    D[0] = Math.sin(wa) * f; D[1] = Math.cos(wa);
    let grip = P[GRIP];
    if (P[PLANT] > 0) grip += (clamp((gr - J.hF[1]) / (len * Math.max(.2, -D[1])), .1, .9) - grip) * Math.min(1, P[PLANT]);
    let up = (1 - grip) * len, dn = grip * len;
    /* A blade passing under the shins would go through the ground. It is really swinging out toward the lens, so
       foreshorten the shaft until it only bites the earth. */
    if (floor !== Infinity) {
      const room = gr + .03 * s - J.hF[1];
      if (D[1] > .01) up = Math.max(Math.min(up, room / D[1]), .5 * s); else if (D[1] < -.01) dn = Math.min(dn, room / -D[1]);
    }
    J.tip[0] = J.hF[0] + D[0] * up; J.tip[1] = J.hF[1] + D[1] * up;
    J.butt[0] = J.hF[0] - D[0] * dn; J.butt[1] = J.hF[1] - D[1] * dn;
    const g = P[GAP] < 0 ? Math.max(P[GAP] * s, -dn) : P[GAP] * s, h = P[HOLD];
    bx += (J.hF[0] + D[0] * g - bx) * h; by += (J.hF[1] + D[1] * g - by) * h;
  }
  arm(J.shB, bx, Math.min(by, floor), s, f, floor, J.eB, J.hB);
  J.rot = P[ROT] * DEG * f; J.sink = Math.abs(Math.sin(J.rot)) * .13 * s;
  return J;
}

/** A trailing foot stands on its toes: the further back it is, the higher the heel. A lifted one follows the shin. */
function leg(J: Skel, x: number, fx: number, fy: number, hip: number, air: number, knee: Vec2, foot: Vec2): number {
  const f = J.f, s = J.s, toes = smooth(.42, .95, Math.atan2(-fx, hip)) * 1.15, free = smooth(.02, .12, fy + air / s);
  ik(J.hip, x + fx * f * s, J.ground - (fy + Math.sin(toes) * .11 * (1 - free)) * s - air, THIGH * s, SHIN * s, -f, knee, foot);
  const shin = clamp(Math.atan2((knee[0] - foot[0]) * f, foot[1] - knee[1]), -1.45, 1.45);
  return Math.max(free * .8, shin < -.8 ? smooth(.8, 1.35, -shin) : 0) * shin + toes * (1 - free);
}

function arm(S: Vec2, tx: number, ty: number, s: number, f: number, floor: number, e: Vec2, h: Vec2): void {
  ik(S, tx, ty, UPPER * s, FORE * s, f, e, h);
  if (e[1] > floor) ik(S, tx, ty, UPPER * s, FORE * s, -f, e, h);
}

/** Copy the joints out, turned about the feet when the whole body is. The caller owns the result. */
export function jointsOf(J: Skel, o: DrawFigure): RigJoints {
  const c = Math.cos(J.rot), n = Math.sin(J.rot);
  const q = (p: Vec2): Vec2 => { const x = p[0] - J.x, y = p[1] - J.ground; return J.rot ? [J.x + x * c - y * n, J.ground - J.sink + x * n + y * c] : [p[0], p[1]]; };
  const out: RigJoints = { head: q(J.head), chest: q(J.chest), hip: q(J.hip), handF: q(J.hF), handB: q(J.hB), footF: q(J.fF), footB: q(J.fB),
    tip: J.armed ? q(J.tip) : null, butt: J.armed ? q(J.butt) : null };
  // the drummer: tip is the end of the stick that strikes, butt the skin it strikes
  if (o.weapon === 'dhol') { out.tip = q(stickEnd(J, true)); out.butt = q(drumFace(J)); }
  return out;
}

const S1 = v(), S2 = v(), DC = v();
/** The dhol hangs from the neck in front of the belly. */
export const drumCentre = (J: Skel): Vec2 => { DC[0] = J.hip[0] + (.30 * J.spine[0] * J.f + .33) * J.f * J.s; DC[1] = J.hip[1] - .07 * J.s; return DC; };
export const DRUM_TILT = -12 * DEG;
export function drumFace(J: Skel): Vec2 { const c = drumCentre(J); S2[0] = c[0] + Math.cos(DRUM_TILT) * .33 * J.f * J.s; S2[1] = c[1] + Math.sin(DRUM_TILT) * .33 * J.s; return S2; }
/** A stick runs on from the hand: the front one along the forearm and down to the skin, the back one shorter. */
export function stickEnd(J: Skel, front: boolean): Vec2 {
  const h = front ? J.hF : J.hB, e = front ? J.eF : J.eB, dx = h[0] - e[0], dy = h[1] - e[1], l = Math.hypot(dx, dy) || 1, k = (front ? .27 : .2) * J.s;
  const turn = (front ? .5 : .35) * J.f, c = Math.cos(turn), n = Math.sin(turn), ux = dx / l, uy = dy / l;
  S1[0] = h[0] + (ux * c - uy * n) * k; S1[1] = h[1] + (ux * n + uy * c) * k; return S1;
}
