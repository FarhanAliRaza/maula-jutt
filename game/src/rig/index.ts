import type { DrawFigure, Pose, Rig, RigJoints } from '../core/contracts';
/* STUB. Replaced by the rig module. Draws a stick. */
const STAND: Pose = { lean: 3, head: 0, hip: .86, fF: .1, fB: -.1, hF: [.17, .16], hB: [-.08, .58], w: 207, grip: .27 };
const solve = (o: DrawFigure): RigJoints => { const h = o.look.height * o.scale, x = o.x, g = o.ground; return { head: [x, g - h], chest: [x, g - h * .75], hip: [x, g - h * .5], handF: [x + 12 * o.facing, g - h * .6], handB: [x - 6 * o.facing, g - h * .6], footF: [x + 6, g], footB: [x - 6, g], tip: [x + 30 * o.facing, g - h * 1.05], butt: [x, g - h * .5] }; };
export function createRig(): Rig {
  return { poseFor: () => STAND, drummerPose: () => STAND, key: () => STAND, blend: (a) => a, solve,
    draw(g, o) { const J = solve(o); g.save(); g.strokeStyle = o.ink || o.look.kurta; g.lineWidth = 6; g.lineCap = 'round'; g.beginPath(); g.moveTo(o.x, o.ground); g.lineTo(J.head[0], J.head[1]); g.stroke(); g.restore(); return J; } };
}
