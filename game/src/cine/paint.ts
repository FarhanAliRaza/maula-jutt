import { LOGICAL_H, LOGICAL_W, type Vec2 } from '../core/contracts';
import { clamp, lerp, rng, TAU } from '../core/math';
import { LATIN, SHAHMUKHI, type Outline } from './letters.data';

/* The paint box: brushes, flats, splashes and lettering. Everything is drawn in logical pixels and everything that
   looks random is seeded, so a picture is the same on every frame it is held. */
export type G = CanvasRenderingContext2D;
export const W = LOGICAL_W, H = LOGICAL_H;
export const C = { ink: '#0e0a08', bone: '#f0e6d2', lal: '#d3261c', lalDeep: '#a3140f', sarson: '#f0b51f', mor: '#1b8a86', dust: '#b9a78c', dusk: '#e8742a' } as const;

/* ------------------------------------------------------------------ layers */
/** A transparent sheet the size of the frame, at real pixel size, drawn on in logical pixels. */
export interface Sheet { c: HTMLCanvasElement; g: G }
export const scaleOf = (g: G) => { const m = g.getTransform(); return Math.max(.5, Math.hypot(m.a, m.b)); };
export function sheet(scale: number, old?: Sheet | null): Sheet {
  const w = Math.round(W * scale), h = Math.round(H * scale);
  const c = old?.c ?? document.createElement('canvas'), g = old?.g ?? c.getContext('2d')!;
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; g.clearRect(0, 0, w, h);
  g.setTransform(w / W, 0, 0, h / H, 0, 0);
  return { c, g };
}
export const lay = (g: G, s: Sheet) => g.drawImage(s.c, 0, 0, W, H);

/* ------------------------------------------------------------------ brushes */
export interface BrushOpts {
  w: number;                 // width of the loaded brush
  cols: readonly string[];   // 1 to 3 shades of the same paint: hairs pick one each
  seed: number;
  prog?: number;             // 0..1 of the stroke laid down
  dry?: number;              // 0 wet and solid .. 1 nearly out of paint by the end
  taper?: 'sword' | 'flat' | 'ring';
}
const normals = (pts: readonly Vec2[]): Vec2[] => pts.map((_, k) => {
  const p = pts[Math.max(k - 1, 0)], q = pts[Math.min(k + 1, pts.length - 1)], x = -(q[1] - p[1]), y = q[0] - p[0], l = Math.hypot(x, y) || 1; return [x / l, y / l];
});
/** Width of the stroke along its length: the brush lands, bears down, and lifts off at the end of the swing. */
const press = (t: number, kind: 'sword' | 'flat' | 'ring') =>
  kind === 'flat' ? .86 + .14 * Math.sin(Math.PI * t) : kind === 'ring' ? .72 + .28 * Math.sin(Math.PI * clamp(t * 1.15, 0, 1))
    : lerp(.34, 1, Math.pow(clamp(t / .42, 0, 1), .7)) * lerp(1, .5, Math.pow(clamp((t - .62) / .38, 0, 1), 1.6));

/** A dry brush. Each hair is its own line, carries its own load, and skips where the paint runs out. */
export function brush(g: G, pts: readonly Vec2[], o: BrushOpts): Vec2 {
  const N = pts.length - 1, prog = clamp(o.prog ?? 1, 0, 1), end = N * prog, m = Math.floor(end), kind = o.taper ?? 'sword', dry = o.dry ?? .6;
  const r = rng(o.seed), nrm = normals(pts), B = Math.max(8, Math.round(o.w * 1.7)), widths = [.75, 1.35, 2.1], lines: Path2D[] = [];
  for (let i = 0; i < 9; i++) lines.push(new Path2D());
  // Hairs clump: neighbours run dry together and lift together, which is what makes the long gaps of a dry stroke.
  const G0 = Math.max(3, Math.round(B / 6)) + 2, cols = Math.ceil(N / 7) + 3, clump = new Float32Array(G0 * cols), lift = new Float32Array(G0), land = new Float32Array(G0), skip = new Float32Array(N + 2);
  for (let i = 0; i < clump.length; i++) clump[i] = r(); for (let i = 0; i < G0; i++) { lift[i] = r() * r(); land[i] = r() * r(); }
  for (let i = 0; i < B; i++) {
    const off = i / (B - 1) - .5 + (r() - .5) * .02, edge = Math.abs(off) * 2, load = .8 + .5 * r() - edge * edge * edge * .5, gi = i / B * (G0 - 2), g0 = Math.floor(gi), gu = gi - g0, mixG = (q: Float32Array) => lerp(q[g0], q[g0 + 1], gu);
    const start = Math.floor(mixG(land) * 5 + r() * 2), last0 = N - Math.floor((mixG(lift) * 11 + r() * 2.5) * Math.min(1, dry * 1.4)), wander = (r() - .5) * .05;
    const path = lines[Math.floor(r() * 3) * 3 + (edge > .86 ? 0 : Math.floor(r() * 3))];
    let v = r(), aim = r();
    for (let k = 0; k <= N + 1; k++) { if (k % 5 === 0) aim = r(); v += (aim - v) * .4; skip[k] = v; }      // slow noise along the hair
    let down = false;
    const tip = prog < 1 ? Math.max(1, end - mixG(land) * 3.2 - r() * .5) : end;        // the wet edge is ragged while the brush is moving
    for (let k = start; k <= Math.min(Math.ceil(tip), last0); k++) {
      const s = Math.min(k, tip);
      const j = Math.min(Math.floor(s), N), u = s - j, t = s / N, ci = j / 7, c0 = Math.floor(ci), cu = ci - c0, at = (q: number) => lerp(clump[q * cols + c0], clump[q * cols + c0 + 1], cu), cl = lerp(at(g0), at(g0 + 1), gu);
      const wet = load - dry * Math.pow(t, 1.4) * .95 + (skip[j] - .5) * (.3 + t * .7) + (cl - .5) * dry * (.62 + t * 1.6) > .14;
      if (!wet) { down = false; continue; }
      const p = pts[j], q = pts[Math.min(j + 1, N)], n = nrm[j], d = press(t, kind) * o.w * (off + wander * t), x = lerp(p[0], q[0], u) + n[0] * d, y = lerp(p[1], q[1], u) + n[1] * d;
      if (down) path.lineTo(x, y); else { path.moveTo(x, y); down = true; }
    }
  }
  g.save(); g.lineCap = 'butt'; g.lineJoin = 'round';
  for (let i = 0; i < 9; i++) { g.strokeStyle = o.cols[Math.floor(i / 3) % o.cols.length]; g.lineWidth = widths[i % 3] * clamp(o.w / 46, .55, 1.35); g.stroke(lines[i]); }
  g.restore();
  const p = pts[m], q = pts[Math.min(m + 1, N)], u = end - m;
  return [lerp(p[0], q[0], u), lerp(p[1], q[1], u)];
}
export const quad = (a: Vec2, c: Vec2, b: Vec2, n: number): Vec2[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]; });

/** Paint thrown at a wall: a torn blot, long runs out of it, and drops that stretch the further they fly. dir is where
    it was thrown; without it the paint goes all round. n is how many drops. */
export function splat(g: G, x: number, y: number, R: number, seed: number, col: string, dir?: number, n = 46) {
  const r = rng(seed), aim = () => (dir === undefined ? r() * TAU : dir + (r() + r() + r() - 1.5) * .9), far = dir === undefined ? 1 : 1.5; g.save(); g.fillStyle = col; g.beginPath();
  const N = 26, blot = R * (dir === undefined ? .3 : .16); for (let i = 0; i <= N; i++) { const a = i / N * TAU, q = blot * (.6 + .75 * r()); if (i) g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * .85); else g.moveTo(x + Math.cos(a) * q, y + Math.sin(a) * q * .85); } g.closePath();
  for (let i = 0; i < n / 5; i++) { const a = aim(), l = R * far * (.35 + .6 * r()), w = R * (.02 + .035 * r()), c = Math.cos(a), s = Math.sin(a) * .85; g.moveTo(x - s * w, y + c * w); g.lineTo(x + c * l, y + s * l); g.lineTo(x + s * w, y - c * w); g.closePath(); const e = w * (.8 + r()); g.moveTo(x + c * l + e, y + s * l); g.arc(x + c * l, y + s * l, e, 0, TAU); }
  for (let i = 0; i < n; i++) { const a = aim(), u = Math.pow(r(), .6), d = u * R * far, k = R * .055 * r() * r() + .45, px = x + Math.cos(a) * d, py = y + Math.sin(a) * d * .85, st = 1.1 + u * 2.2 * r(); g.moveTo(px + Math.cos(a) * k * st, py + Math.sin(a) * k * st); g.ellipse(px, py, k * st, k, a, 0, TAU); }
  g.fill(); g.restore();
}
export function puff(g: G, x: number, y: number, R: number, col: string, al: number) {
  const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, col); gr.addColorStop(1, clear(col));
  g.save(); g.globalAlpha *= al; g.fillStyle = gr; g.beginPath(); g.arc(x, y, R, 0, TAU); g.fill(); g.restore();
}
/** The same colour with no opacity, so gradients fade without going grey. */
export const clear = (hex: string) => { const n = parseInt(hex.slice(1, 7), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},0)`; };
export const alpha = (hex: string, a: number) => { const n = parseInt(hex.slice(1, 7), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; };

/** Sunburst: two flats and hand-cut edges. */
export function sunburst(g: G, cx: number, cy: number, n: number, a: string, b: string, rot: number, seed = 1, wobble = .012) {
  const r = rng(seed), R = 760; g.save(); g.fillStyle = a; g.fillRect(-60, -60, W + 120, H + 120); g.fillStyle = b; g.beginPath();
  for (let i = 0; i < n; i++) {
    const t0 = i / n * TAU + rot + (r() - .5) * wobble, t1 = (i + .5) / n * TAU + rot + (r() - .5) * wobble, m = .3 + r() * .4;
    g.moveTo(cx, cy); g.lineTo(cx + Math.cos(t0 + (r() - .5) * wobble) * R * m, cy + Math.sin(t0) * R * m); g.lineTo(cx + Math.cos(t0) * R, cy + Math.sin(t0) * R);
    g.lineTo(cx + Math.cos(t1) * R, cy + Math.sin(t1) * R); g.closePath();
  }
  g.fill(); g.restore();
}
/** Speed lines: thin wedges aimed at a point, leaving it clear. */
export function rays(g: G, cx: number, cy: number, seed: number, col: string, n: number, inner: number, thick = 1) {
  const r = rng(seed), R = 760; g.save(); g.fillStyle = col; g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = r() * TAU, w = (.004 + r() * .018) * thick, d = inner * (.7 + r() * .9);
    g.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d * .7); g.lineTo(cx + Math.cos(a - w) * R, cy + Math.sin(a - w) * R); g.lineTo(cx + Math.cos(a + w) * R, cy + Math.sin(a + w) * R); g.closePath();
  }
  g.fill(); g.restore();
}
/** Fine short brush marks over an area, for flats that were painted by hand. Use with a clip or 'source-atop'. */
export function hatch(g: G, x: number, y: number, w: number, h: number, ang: number, n: number, col: string, seed: number, len = 40, wide = 1.4) {
  const r = rng(seed), p = new Path2D(), c = Math.cos(ang), s = Math.sin(ang);
  for (let i = 0; i < n; i++) { const px = x + r() * w, py = y + r() * h, l = len * (.35 + r()), b = (r() - .5) * len * .2; p.moveTo(px - c * l / 2, py - s * l / 2); p.quadraticCurveTo(px - s * b, py + c * b, px + c * l / 2, py + s * l / 2); }
  g.save(); g.strokeStyle = col; g.lineWidth = wide; g.lineCap = 'round'; g.stroke(p); g.restore();
}
/** A line that swells and thins like a sign painter's liner brush. */
export function liner(g: G, pts: readonly Vec2[], w: number, col: string, ends = .25) {
  const n = normals(pts), N = pts.length - 1; g.save(); g.fillStyle = col; g.beginPath();
  const wd = (k: number) => w / 2 * lerp(ends, 1, Math.pow(Math.sin(Math.PI * clamp(k / N, 0, 1)), .7));
  for (let k = 0; k <= N; k++) g.lineTo(pts[k][0] + n[k][0] * wd(k), pts[k][1] + n[k][1] * wd(k));
  for (let k = N; k >= 0; k--) g.lineTo(pts[k][0] - n[k][0] * wd(k), pts[k][1] - n[k][1] * wd(k));
  g.closePath(); g.fill(); g.restore();
}
export function scallop(g: G, y: number, col: string, up: boolean, seed: number) {
  const r = rng(seed); g.save(); g.fillStyle = col; g.beginPath();
  for (let x = -6; x < W + 20; x += 20) { const R = 11 + (r() - .5) * 1.6, px = x + (r() - .5) * 1.6; g.moveTo(px + R, y); g.arc(px, y + (up ? 1 : -1), R, 0, TAU); }
  g.fill(); g.restore();
}

/* ------------------------------------------------------------------ lettering */
export type Word = keyof typeof SHAHMUKHI;
export type Latin = keyof typeof LATIN;
const paths = new Map<string, Path2D>();
const pathOf = (key: string, o: Outline) => { let p = paths.get(key); if (!p) paths.set(key, p = new Path2D(o.d)); return p; };
export interface LetterOpts {
  x: number; y: number;                      // centre of the ink, not of the line box
  h?: number; w?: number;                    // fit the ink to this height or width (the smaller scale wins)
  fill: string; rot?: number; sc?: number; skew?: number;
  line?: string; lineW?: number;             // contour, logical px
  block?: string; depth?: Vec2;              // the thick shadow of painted signs, logical px
  grain?: readonly [string, string];         // light and dark hairs brushed into the paint
  hollow?: boolean;                          // contour only
}
export interface Placed { path: Path2D; matrix: DOMMatrix; box: Outline['box']; k: number }
function outlineOf(word: Word | Latin): [string, Outline] {
  return word in SHAHMUKHI ? ['ar:' + word, SHAHMUKHI[word as Word]] : ['la:' + word, LATIN[word as Latin]];
}
export function placeWord(word: Word | Latin, o: Pick<LetterOpts, 'x' | 'y' | 'h' | 'w' | 'rot' | 'sc' | 'skew'>): Placed {
  const [key, out] = outlineOf(word), [x0, y0, x1, y1] = out.box, k = Math.min(o.h ? o.h / (y1 - y0) : Infinity, o.w ? o.w / (x1 - x0) : Infinity) * (o.sc ?? 1);
  const matrix = new DOMMatrix().translateSelf(o.x, o.y).rotateSelf(o.rot ?? 0).skewXSelf(o.skew ?? 0).scaleSelf(k, k).translateSelf(-(x0 + x1) / 2, -(y0 + y1) / 2);
  return { path: pathOf(key, out), matrix, box: out.box, k };
}
/** Paint a word the way a hoarding painter does: block shadow, contour, flat colour, then hairs of light and shade. */
export function letter(g: G, word: Word | Latin, o: LetterOpts) {
  const { path, matrix, box, k } = placeWord(word, o), base = g.getTransform();
  const set = (dx: number, dy: number) => { g.setTransform(base); g.translate(dx, dy); g.transform(matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f); };
  g.save(); g.lineJoin = 'round';
  if (o.block) {
    const [dx, dy] = o.depth ?? [4, 5], n = Math.max(2, Math.ceil(Math.hypot(dx, dy) / 1.1)); g.fillStyle = g.strokeStyle = o.block; g.lineWidth = (o.lineW ?? 0) * 2 / k;
    for (let i = n; i > 0; i--) { set(dx * i / n, dy * i / n); g.fill(path); if (o.line) g.stroke(path); }
  }
  set(0, 0);
  if (o.line) { g.strokeStyle = o.line; g.lineWidth = (o.lineW ?? 2) * 2 / k; g.stroke(path); }
  if (!o.hollow) { g.fillStyle = o.fill; g.fill(path); }
  if (o.grain) {
    g.clip(path); const bw = box[2] - box[0], bh = box[3] - box[1];
    hatch(g, box[0], box[1], bw, bh * .55, .12, 60, o.grain[0], 5, bw * .3, 1 / k); hatch(g, box[0], box[1] + bh * .45, bw, bh * .55, .12, 80, o.grain[1], 6, bw * .3, 1.1 / k);
  }
  g.restore(); g.setTransform(base);
}
/** Points along the underside of a painted word, in logical pixels: where wet paint gathers and runs. */
export function undersides(g: G, p: Placed, n: number, seed: number): Vec2[] {
  const r = rng(seed), [x0, y0, x1, y1] = p.box, out: Vec2[] = [];
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0);
  for (let i = 0; i < n; i++) {
    const x = lerp(x0, x1, (i + .2 + r() * .6) / n);
    for (let y = y1; y > y0; y -= 12) if (g.isPointInPath(p.path, x, y)) { const q = p.matrix.transformPoint({ x, y: y - 10 }); out.push([q.x, q.y]); break; }
  }
  g.restore(); return out;
}
