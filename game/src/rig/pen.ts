import type { Vec2 } from '../core/contracts';

/* A reusable outline. Path2D would do the same job but makes three garbage objects per brush stroke; this keeps the
   outline in fixed arrays and traces it again, shifted, for each tone. */
const CMD = new Uint8Array(96), DAT = new Float64Array(512);
let nc = 0, nd = 0;
export const begin = () => { nc = nd = 0; };
export const moveTo = (x: number, y: number) => { CMD[nc++] = 0; DAT[nd++] = x; DAT[nd++] = y; };
export const lineTo = (x: number, y: number) => { CMD[nc++] = 1; DAT[nd++] = x; DAT[nd++] = y; };
export const quadTo = (cx: number, cy: number, x: number, y: number) => { CMD[nc++] = 2; DAT[nd++] = cx; DAT[nd++] = cy; DAT[nd++] = x; DAT[nd++] = y; };
const arcTo = (x: number, y: number, r: number, a: number, b: number) => { CMD[nc++] = 3; DAT[nd++] = x; DAT[nd++] = y; DAT[nd++] = r; DAT[nd++] = a; DAT[nd++] = b; };

export function trace(g: CanvasRenderingContext2D, ox: number, oy: number): void {
  g.beginPath();
  for (let i = 0, j = 0; i < nc; i++) switch (CMD[i]) {
    case 0: g.moveTo(DAT[j] + ox, DAT[j + 1] + oy); j += 2; break;
    case 1: g.lineTo(DAT[j] + ox, DAT[j + 1] + oy); j += 2; break;
    case 2: g.quadraticCurveTo(DAT[j] + ox, DAT[j + 1] + oy, DAT[j + 2] + ox, DAT[j + 3] + oy); j += 4; break;
    default: g.arc(DAT[j] + ox, DAT[j + 1] + oy, DAT[j + 2], DAT[j + 3], DAT[j + 4], true); j += 5;
  }
  g.closePath();
}

/** A limb: a tapered bar with round ends. */
export function capsule(a: Vec2, b: Vec2, wa: number, wb: number): void {
  const th = Math.atan2(b[1] - a[1], b[0] - a[0]), mx = -Math.sin(th), my = Math.cos(th), H = Math.PI / 2;
  begin(); moveTo(a[0] + mx * wa, a[1] + my * wa); lineTo(b[0] + mx * wb, b[1] + my * wb); arcTo(b[0], b[1], wb, th + H, th - H);
  lineTo(a[0] - mx * wa, a[1] - my * wa); arcTo(a[0], a[1], wa, th - H, th - 3 * H);
}

/* Points gathered one at a time, then turned into an outline or a stroke. */
const PTS = new Float64Array(80); let np = 0;
export const pt = (x: number, y: number) => { PTS[np++] = x; PTS[np++] = y; };
export function polygon(curved: boolean): void {
  begin(); moveTo(PTS[0], PTS[1]);
  for (let i = 2; i < np; i += 2) {
    if (!curved) lineTo(PTS[i], PTS[i + 1]);
    else { const k = (i + 2) % np; quadTo(PTS[i], PTS[i + 1], (PTS[i] + PTS[k]) / 2, (PTS[i + 1] + PTS[k + 1]) / 2); }
  }
  np = 0;
}
/** Three points make a curve, any other number a broken line. */
export function strokePts(g: CanvasRenderingContext2D, colour: string, width: number, alpha: number): void {
  g.strokeStyle = colour; g.lineWidth = width; const was = g.globalAlpha; g.globalAlpha = was * alpha;
  g.beginPath(); g.moveTo(PTS[0], PTS[1]);
  if (np === 6) g.quadraticCurveTo(PTS[2], PTS[3], PTS[4], PTS[5]); else for (let i = 2; i < np; i += 2) g.lineTo(PTS[i], PTS[i + 1]);
  g.stroke(); g.globalAlpha = was; np = 0;
}
export const dropPts = () => { np = 0; };
