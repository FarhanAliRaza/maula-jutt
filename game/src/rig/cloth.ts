import type { DrawFigure, FighterLook } from '../core/contracts';
import { clamp } from '../core/math';
import { tuning } from '../core/tuning';
import type { Skel } from './skeleton';

export const CLOTH = tuning('rig.cloth', { stiffness: 130, damping: 11, drag: .16, flutter: 1 });

/** How far the cloth on the head and on the hips trails its wearer, in metres of the figure. */
export interface Drape { hx: number; hy: number; bx: number; by: number }
interface Swing extends Drape { t: number; px: number; py: number; qx: number; qy: number; s: number; vhx: number; vhy: number; vbx: number; vby: number }

/* Two damped springs per man, pulled by how fast the head and the hips move. The contract gives no figure id, so the
   look is the key: each fighter in an arena has his own. In hit stop the body is still and the springs swing on. */
const memory = new WeakMap<FighterLook, Swing>();
const REST: Drape = { hx: 0, hy: 0, bx: 0, by: 0 };

export function drapeOf(o: DrawFigure, J: Skel): Drape {
  if (o.time == null || o.mode === 'ghost') return REST;
  let m = memory.get(o.look);
  if (o.mode === 'ink') return m && Math.abs(o.time - m.t) < .1 ? m : REST;      // an impact frame shows the cloth as it was
  const hx = J.head[0], hy = J.head[1], bx = J.hip[0], by = J.hip[1];
  if (!m) { m = { t: o.time, px: hx, py: hy, qx: bx, qy: by, s: J.s, hx: 0, hy: 0, bx: 0, by: 0, vhx: 0, vhy: 0, vbx: 0, vby: 0 }; memory.set(o.look, m); return m; }
  const dt = o.time - m.t;
  if (dt === 0) return m;                                    // drawn twice in one frame (a poster over the scene): same cloth
  const jump = dt < 0 || dt > .1 || Math.abs(J.s / m.s - 1) > .1 || Math.hypot(bx - m.qx, by - m.qy) > 1.2 * J.s;
  if (jump) { m.hx = m.hy = m.bx = m.by = m.vhx = m.vhy = m.vbx = m.vby = 0; }
  else {
    const k = 1 / (dt * J.s), ux = clamp((hx - m.px) * k, -7, 7), uy = clamp((hy - m.py) * k, -7, 7), wx = clamp((bx - m.qx) * k, -7, 7), wy = clamp((by - m.qy) * k, -7, 7);
    const n = Math.max(1, Math.ceil(dt * 120)), h = dt / n, K = CLOTH.stiffness, C = CLOTH.damping, d = CLOTH.drag;
    for (let i = 0; i < n; i++) {
      m.vhx += (K * (-ux * d - m.hx) - C * m.vhx) * h; m.hx += m.vhx * h; m.vhy += (K * (-uy * d - m.hy) - C * m.vhy) * h; m.hy += m.vhy * h;
      m.vbx += (K * (-wx * d - m.bx) - C * m.vbx) * h; m.bx += m.vbx * h; m.vby += (K * (-wy * d - m.by) - C * m.vby) * h; m.by += m.vby * h;
    }
  }
  m.t = o.time; m.px = hx; m.py = hy; m.qx = bx; m.qy = by; m.s = J.s;
  return m;
}
