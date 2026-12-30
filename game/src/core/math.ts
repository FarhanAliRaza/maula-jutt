import type { Vec2 } from './contracts';
export const TAU = Math.PI * 2;
export const DEG = Math.PI / 180;
export const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix = (p: Vec2, q: Vec2, t: number): Vec2 => [lerp(p[0], q[0], t), lerp(p[1], q[1], t)];
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const easeInOut = (t: number) => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
export const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeIn = (t: number) => t * t * t;
/** Overshoots past 1 and settles: the snap at the end of a swing. */
export const easeOutBack = (t: number, s = 1.70158) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);
/** Frame-rate independent approach: move a toward b so that `half` seconds closes half the gap. */
export const approach = (a: number, b: number, dt: number, half: number) => b + (a - b) * Math.pow(.5, dt / Math.max(half, 1e-6));

/** Small fast seeded generator (mulberry32). Same seed, same sequence, on every machine. */
export function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

const rgbOf = (h: string): [number, number, number] => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
/** Blend two #rrggbb colours. */
export const hexMix = (a: string, b: string, t: number) => { const A = rgbOf(a), B = rgbOf(b); t = clamp(t, 0, 1); return 'rgb(' + A.map((v, i) => Math.round(v + (B[i] - v) * t)).join(',') + ')'; };
/** Lighten (k > 0) or darken (k < 0) a #rrggbb colour. */
export const shade = (h: string, k: number) => (k > 0 ? hexMix(h, '#ffffff', k) : hexMix(h, '#000000', -k));
