import type { TrailPoint } from '../core/contracts';
import { viewX, viewY, type View } from './camera';

/* Where the blade has been. Kept in picture pixels so the shape stays true while the camera moves; projected when read.
   A ring of plain arrays: nothing is allocated while fighting. `clock` is the fighter's own time, which stands still in
   hit stop, so a smear hangs in the air for as long as the blow does. */
export interface Trail {
  readonly size: number;
  push(x: number, y: number, ix: number, iy: number, tick: number, clock: number): void;
  clear(): void;
  /** i = 0 is the oldest point. */
  x(i: number): number; y(i: number): number; ix(i: number): number; iy(i: number): number; clock(i: number): number; tick(i: number): number;
  /** The last `ticks` ticks as screen points, oldest first. A new array: callers may keep it. */
  screen(v: View, ticks: number): TrailPoint[];
}
export function createTrail(cap = 512): Trail {
  const D = Array.from({ length: 6 }, () => new Float64Array(cap)); let head = 0, n = 0;
  const at = (i: number) => (head - n + i + cap * 2) % cap;
  return {
    get size() { return n; },
    push(x, y, ix, iy, tick, clock) { D[0][head] = x; D[1][head] = y; D[2][head] = ix; D[3][head] = iy; D[4][head] = tick; D[5][head] = clock; head = (head + 1) % cap; if (n < cap) n++; },
    clear() { n = 0; },
    x: i => D[0][at(i)], y: i => D[1][at(i)], ix: i => D[2][at(i)], iy: i => D[3][at(i)], tick: i => D[4][at(i)], clock: i => D[5][at(i)],
    screen(v, ticks) {
      const out: TrailPoint[] = []; if (!n) return out;
      const from = D[4][at(n - 1)] - ticks;
      for (let i = 0; i < n; i++) { const k = at(i); if (D[4][k] >= from) out.push({ x: viewX(v, D[0][k], D[1][k]), y: viewY(v, D[0][k], D[1][k]), tick: D[4][k] }); }
      return out;
    },
  };
}
