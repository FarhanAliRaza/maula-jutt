import type { TrailPoint, Vec2 } from '../core/contracts';
import { clamp, lerp, rng } from '../core/math';

/* From the swing the player made to a brush stroke that fills the frame. No drawing here, so it can be tested. */

export interface StrokePath {
  pts: Vec2[];               // evenly spaced along the stroke
  time: number[];            // 0..1: when the brush reaches each point, keeping the rhythm of the swing
  source: 'swing' | 'designed';
}
export interface Box { x: number; y: number; w: number; h: number }

export const STROKE_POINTS = 72;
const dist = (a: Vec2, b: Vec2) => Math.hypot(b[0] - a[0], b[1] - a[1]);
export const pathLength = (pts: Vec2[]) => { let L = 0; for (let i = 1; i < pts.length; i++) L += dist(pts[i - 1], pts[i]); return L; };

/** Total bend in radians, signed bends taken as positive. */
export function turning(pts: Vec2[]): number {
  let sum = 0;
  for (let i = 2; i < pts.length; i++) {
    const a = Math.atan2(pts[i - 1][1] - pts[i - 2][1], pts[i - 1][0] - pts[i - 2][0]), b = Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]);
    let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI;
    sum += Math.abs(d);
  }
  return sum;
}

/** The trail holds a second and a half: walking, earlier blows, the slow wind-up, the cut, the freeze, and the blade
    dragging back past his own feet afterwards. Keep the cut: of everything that was swung fast, the sweep that carried
    the blade furthest forward and down. */
export function extractSwing(trail: readonly TrailPoint[], facing: 1 | -1 = 1): TrailPoint[] {
  const p = trail.filter(q => Number.isFinite(q.x) && Number.isFinite(q.y));
  if (p.length < 2) return [];
  const speed: number[] = [0];
  for (let i = 1; i < p.length; i++) {
    const dt = p[i].tick - p[i - 1].tick;
    speed.push(dt > 6 || dt < 0 ? -1 : Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y) / Math.max(dt, .25));   // -1: a cut, never crossed
  }
  const top = Math.max(...speed); if (top <= 0) return [];
  let best: TrailPoint[] = [], score = -Infinity;
  for (let i = 1; i < p.length; i++) {
    if (speed[i] <= top * .14) continue;
    let b = i; while (b < p.length - 1 && speed[b + 1] > top * .14) b++;
    // Once the blade turns back toward him the blow is over; what follows is him catching its weight.
    for (let a = i - 1; a < b;) {
      let far = a; for (let k = a; k <= b; k++) { if (p[k].x * facing > p[far].x * facing) far = k; if ((p[far].x - p[k].x) * facing > 26) break; }
      let end = far; while (end < b && (p[far].x - p[end + 1].x) * facing <= 26 && p[end + 1].y > p[end].y) end++;
      if (end > a) { const q = p.slice(a, end + 1), v = (q[q.length - 1].x - q[0].x) * facing + .35 * (q[q.length - 1].y - Math.min(...q.map(o => o.y))) + q[q.length - 1].tick * .1; if (v > score) { score = v; best = q; } a = end; } else a++;
    }
    i = b;
  }
  return best.filter((q, i, all) => !i || Math.hypot(q.x - all[i - 1].x, q.y - all[i - 1].y) > .5);
}
/** A cut that a painter would paint: it travels, and it does not hang like a washing line between two high ends. */
export function readsAsCut(pts: readonly Vec2[]): boolean {
  if (pts.length < 3) return false;
  const a = pts[0], b = pts[pts.length - 1], L = Math.hypot(b[0] - a[0], b[1] - a[1]), ys = pts.map(p => p[1]), xs = pts.map(p => p[0]);
  const sag = Math.max(...pts.map(([x, y]) => (L > 1 ? y - lerp(a[1], b[1], clamp(((x - a[0]) * (b[0] - a[0]) + (y - a[1]) * (b[1] - a[1])) / (L * L), 0, 1)) : 0)));
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  return h > w * .24 && sag < Math.max(w, h) * .14;
}

/** Catmull-Rom (centripetal) through sparse samples: a two-tick swing leaves only a few points on a wide arc. */
function curveThrough(p: TrailPoint[], per: number): TrailPoint[] {
  if (p.length < 3) return p.slice();
  const out: TrailPoint[] = [];
  const at = (i: number): TrailPoint => {
    if (i < 0) return { x: 2 * p[0].x - p[1].x, y: 2 * p[0].y - p[1].y, tick: p[0].tick - 1 };
    if (i >= p.length) { const n = p.length - 1; return { x: 2 * p[n].x - p[n - 1].x, y: 2 * p[n].y - p[n - 1].y, tick: p[n].tick + 1 }; }
    return p[i];
  };
  for (let i = 0; i < p.length - 1; i++) {
    const P = [at(i - 1), at(i), at(i + 1), at(i + 2)], k = [0, 0, 0, 0];
    for (let j = 1; j < 4; j++) k[j] = k[j - 1] + Math.max(1e-3, Math.sqrt(Math.hypot(P[j].x - P[j - 1].x, P[j].y - P[j - 1].y)));
    for (let s = 0; s < per; s++) {
      const u = s / per, t = lerp(k[1], k[2], u);
      const c = (f: (q: TrailPoint) => number) => {
        const L = (a: number, b: number, i0: number, i1: number) => (a * (k[i1] - t) + b * (t - k[i0])) / (k[i1] - k[i0]);
        const A1 = L(f(P[0]), f(P[1]), 0, 1), A2 = L(f(P[1]), f(P[2]), 1, 2), A3 = L(f(P[2]), f(P[3]), 2, 3);
        return L(L(A1, A2, 0, 2), L(A2, A3, 1, 3), 1, 2);
      };
      out.push({ x: c(q => q.x), y: c(q => q.y), tick: lerp(P[1].tick, P[2].tick, u) });
    }
  }
  out.push(p[p.length - 1]);
  return out;
}

/** n + 1 points at equal distances, each with the tick at which the blade was there. */
export function resample(p: readonly TrailPoint[], n: number): TrailPoint[] {
  if (p.length === 0) return [];
  const cum = [0];
  for (let i = 1; i < p.length; i++) cum.push(cum[i - 1] + Math.hypot(p[i].x - p[i - 1].x, p[i].y - p[i - 1].y));
  const L = cum[cum.length - 1], out: TrailPoint[] = [];
  for (let k = 0, j = 0; k <= n; k++) {
    const d = L * k / n;
    while (j < p.length - 2 && cum[j + 1] < d) j++;
    const q = p[Math.min(j + 1, p.length - 1)], u = L > 0 ? clamp((d - cum[j]) / Math.max(1e-6, cum[j + 1] - cum[j]), 0, 1) : 0;
    out.push({ x: lerp(p[j].x, q.x, u), y: lerp(p[j].y, q.y, u), tick: lerp(p[j].tick, q.tick, u) });
  }
  return out;
}

/** Rounds off camera shake and joint wobble. The two ends stay where they are. */
export function smoothPath(pts: Vec2[], passes: number): Vec2[] {
  let q = pts;
  for (let s = 0; s < passes; s++) q = q.map((p, i) => (i === 0 || i === q.length - 1 ? p : [(q[i - 1][0] + 2 * p[0] + q[i + 1][0]) / 4, (q[i - 1][1] + 2 * p[1] + q[i + 1][1]) / 4]));
  return q;
}

/** Scale the path up into the box. Mostly uniform, so it is still the player's swing; a little stretch is allowed. */
export function fitPath(pts: Vec2[], box: Box, stretch = 1.3, maxScale = 7): Vec2[] {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const sx = box.w / Math.max(x1 - x0, 1), sy = box.h / Math.max(y1 - y0, 1), k = Math.min(sx, sy, maxScale);
  const kx = Math.min(sx, k * stretch), ky = Math.min(sy, k * stretch), mx = (x0 + x1) / 2, my = (y0 + y1) / 2, cx = box.x + box.w / 2, cy = box.y + box.h / 2;
  return pts.map(([x, y]) => [cx + (x - mx) * kx, cy + (y - my) * ky]);
}

/** The strokes a painter would choose when the blade left no usable path. Drawn for a swing to the right. */
const DESIGNED: readonly [Vec2, Vec2, Vec2, Vec2][] = [
  [[70, 62], [250, 18], [430, 120], [556, 306]],
  [[96, 250], [120, 20], [430, 6], [560, 288]],
  [[52, 150], [170, 24], [452, 60], [584, 262]],
  [[120, 40], [330, 40], [480, 150], [500, 322]],
];
export function designedStroke(variant: number, facing: 1 | -1, n = STROKE_POINTS): StrokePath {
  const [a, b, c, d] = DESIGNED[Math.abs(Math.trunc(variant)) % DESIGNED.length], pts: TrailPoint[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, u = 1 - t, f = (j: 0 | 1) => u * u * u * a[j] + 3 * u * u * t * b[j] + 3 * u * t * t * c[j] + t * t * t * d[j];
    pts.push({ x: facing > 0 ? f(0) : 640 - f(0), y: f(1), tick: t });
  }
  const r = resample(pts, n);
  return { pts: r.map(p => [p.x, p.y]), time: r.map((_, i) => { const s = i / n; return s * .6 + .4 * (1 - Math.pow(1 - s, .6)); }), source: 'designed' };
}

/** Everything together: the painter's stroke for this trail, or a designed one when there is too little to paint. */
export function strokeFromTrail(trail: readonly TrailPoint[], box: Box, variant: number, facing: 1 | -1, n = STROKE_POINTS): StrokePath {
  const swing = extractSwing(trail, facing);
  const raw = pathLength(swing.map(p => [p.x, p.y] as Vec2));
  if (swing.length < 3 || raw < 45) return designedStroke(variant, facing, n);
  let p = resample(curveThrough(swing, 8), n);
  // A loop of more than about 230 degrees reads as a scribble: drop its beginning, the cut is at the end.
  const pt = (q: TrailPoint[]) => q.map(o => [o.x, o.y] as Vec2);
  let from = 0; while (from < n - 12 && turning(smoothPath(pt(p.slice(from)), 6)) > 4.1) from += 2;
  if (from) p = resample(p.slice(from), n);
  const pts = fitPath(smoothPath(pt(p), 10), box);
  if (pathLength(pts) < 260 || !readsAsCut(pts) || (pts[n][0] - pts[0][0]) * facing < 60) return designedStroke(variant, facing, n);
  const t0 = p[0].tick, span = p[n].tick - t0;
  // The rhythm of the swing, with a little even motion under it so that a one-tick flick can still be followed.
  const time = p.map((q, i) => (span > 0 ? .72 * (q.tick - t0) / span + .28 * i / n : i / n));
  return { pts, time, source: 'swing' };
}

/** How far along the stroke (0..1 of its length) the brush is when u of the painting time has passed. */
export function progressAt(time: readonly number[], u: number): number {
  const n = time.length - 1;
  if (u <= 0) return 0; if (u >= 1) return 1;
  let lo = 0, hi = n;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (time[m] <= u) lo = m; else hi = m; }
  return (lo + clamp((u - time[lo]) / Math.max(1e-6, time[hi] - time[lo]), 0, 1)) / n;
}

export const translate = (pts: Vec2[], dx: number, dy: number): Vec2[] => pts.map(([x, y]) => [x + dx, y + dy]);

export interface Stand { pose: number; x: number; ground: number; slide: Vec2; cost: number }
/** Stand the winner so that his blade is where the stroke ends. tips are blade offsets from his feet, one for each pose
    he could be painted in. What cannot be met by moving him is met by sliding the stroke. */
export function standAtEnd(end: Vec2, tips: readonly Vec2[], xs: Vec2, grounds: Vec2, prefer: number): Stand {
  let best: Stand | null = null;
  tips.forEach((tip, i) => {
    const wantX = end[0] - tip[0], wantG = end[1] - tip[1], x = clamp(wantX, xs[0], xs[1]), ground = clamp(wantG, grounds[0], grounds[1]);
    const slide: Vec2 = [x - wantX, ground - wantG], cost = Math.hypot(slide[0], slide[1]) + (i === prefer ? 0 : 26);
    if (!best || cost < best.cost) best = { pose: i, x, ground, slide, cost };
  });
  return best!;
}

/** Of several places for the word, the one that covers the least of what matters. */
export function quietestBox(slots: readonly Box[], keep: readonly (Box & { weight?: number })[], stroke: readonly Vec2[], seed: number, extra?: readonly number[]): number {
  const r = rng(seed); let best = 0, low = Infinity;
  slots.forEach((s, i) => {
    let cost = r() * 260 + (extra?.[i] ?? 0);
    for (const k of keep) cost += (k.weight ?? 1) * Math.max(0, Math.min(s.x + s.w, k.x + k.w) - Math.max(s.x, k.x)) * Math.max(0, Math.min(s.y + s.h, k.y + k.h) - Math.max(s.y, k.y));
    for (const [x, y] of stroke) if (x > s.x - 14 && x < s.x + s.w + 14 && y > s.y - 14 && y < s.y + s.h + 14) cost += 620;
    if (cost < low) { low = cost; best = i; }
  });
  return best;
}
