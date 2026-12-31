import type { RigJoints, Vec2 } from '../core/contracts';

/* Where a blow really lands in the picture. The sim deals in points on a line; what the eye checks is steel on steel. */

/** The point of segment a-b nearest to p, as a fraction from a. */
export function nearest(a: Vec2, b: Vec2, x: number, y: number): number {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = dx * dx + dy * dy; return l < 1e-6 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l));
}

/** On the defender's shaft, where the attacker's crosses it or comes closest. */
export function crossing(atk: RigJoints, def: RigJoints, out: Vec2): Vec2 {
  if (!def.tip || !def.butt) { out[0] = def.handF[0]; out[1] = def.handF[1]; return out; }
  const a = atk.butt ?? atk.handF, b = atk.tip ?? atk.handF; let best = 1e18;
  for (let i = 0; i <= 24; i++) {
    const u = i / 24, x = def.butt[0] + (def.tip[0] - def.butt[0]) * u, y = def.butt[1] + (def.tip[1] - def.butt[1]) * u, k = nearest(a, b, x, y);
    const d = Math.hypot(a[0] + (b[0] - a[0]) * k - x, a[1] + (b[1] - a[1]) * k - y); if (d < best) { best = d; out[0] = x; out[1] = y; }
  }
  return out;
}

/** A clean hit: the part of the attacker's weapon nearest the target's chest when it is touching him, else the chest. */
export function landing(atk: RigJoints, def: RigJoints, reach: number, out: Vec2): Vec2 {
  const [cx, cy] = def.chest; out[0] = cx; out[1] = cy; if (!atk.tip) return out;
  const b = atk.butt ?? atk.handF, m: Vec2 = [atk.tip[0] + (b[0] - atk.tip[0]) * .5, atk.tip[1] + (b[1] - atk.tip[1]) * .5], k = nearest(atk.tip, m, cx, cy);
  const x = atk.tip[0] + (m[0] - atk.tip[0]) * k, y = atk.tip[1] + (m[1] - atk.tip[1]) * k;
  if (Math.hypot(x - cx, y - cy) < reach) { out[0] = x; out[1] = y; } return out;
}
