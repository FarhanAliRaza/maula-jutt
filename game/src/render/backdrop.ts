import type { ArenaDef, ArenaId } from '../core/contracts';
import { LOGICAL_H as H, LOGICAL_W as W } from '../core/contracts';
import { rng, TAU } from '../core/math';
import { seesPastEdge, type View } from './camera';
import { glow } from './sprites';

/** Colours that belong to a place but are not the fighters'. */
export interface Tone { near: string; mote: string; flakes: string[]; dustLit: string; dustDark: string; ghost: string; bloom: number }
export const TONES: Record<ArenaId, Tone> = {
  field_dusk: { near: '#3a1430', mote: '#ffd9a0', flakes: ['#ffd23f', '#ff9d1e', '#ffe9a8', '#c8861a'], dustLit: '#f8c39a', dustDark: '#cf8468', ghost: '#ffe9cf', bloom: 1 },
  field_dawn: { near: '#4a3a70', mote: '#fff1d6', flakes: ['#ffe36e', '#fff6d8', '#e8b93a', '#f3c8dc'], dustLit: '#d9cbe0', dustDark: '#8f80a8', ghost: '#fff6ff', bloom: .5 },
  akhara: { near: '#0a0618', mote: '#ffb060', flakes: ['#ffb44a', '#ff7a1c', '#ffe0a0'], dustLit: '#ffb469', dustDark: '#a4492a', ghost: '#ffd9a8', bloom: 1.25 },
};

/* The picture is exactly one frame wide. When the camera looks past it, its outermost rows and columns are pulled
   outward, which on these soft skies and dark crops passes for more of the same. */
export function drawBack(g: CanvasRenderingContext2D, im: HTMLImageElement, v: View) {
  if (seesPastEdge(v)) {
    const w = im.naturalWidth, h = im.naturalHeight, e = 4, m = 90;
    g.drawImage(im, 0, 0, w, e, 0, -m, W, m + .5); g.drawImage(im, 0, h - e, w, e, 0, H - .5, W, m);
    g.drawImage(im, 0, 0, e, h, -m, 0, m + .5, H); g.drawImage(im, w - e, 0, e, h, W - .5, 0, m, H);
    g.drawImage(im, 0, 0, e, e, -m, -m, m + .5, m + .5); g.drawImage(im, w - e, 0, e, e, W - .5, -m, m, m + .5);
    g.drawImage(im, 0, h - e, e, e, -m, H - .5, m + .5, m); g.drawImage(im, w - e, h - e, e, e, W - .5, H - .5, m, m);
  }
  g.drawImage(im, 0, 0, W, H);
}

/** Only the bottom strip of the front picture holds anything, so keep just that and spare the rest of the pixels. */
const TOP = .88, UNDER = 40;
export function cropFront(im: HTMLImageElement): HTMLCanvasElement {
  const c = document.createElement('canvas'), w = c.width = im.naturalWidth, h = im.naturalHeight, y = Math.round(h * TOP), k = w / W; c.height = h - y + Math.round(UNDER * k);
  const g = c.getContext('2d')!; g.drawImage(im, 0, y, w, h - y, 0, 0, w, h - y); g.drawImage(im, 0, h - 4, w, 4, 0, h - y - 1, w, UNDER * k + 1); return c;
}
/** The crop between the lens and the fighters. It is nearer, so it grows and slides more than the picture, and sways. */
export function drawFront(g: CanvasRenderingContext2D, im: HTMLCanvasElement, v: View, time: number) {
  g.save(); g.transform(v.a, v.b, v.c, v.d, v.e, v.f);
  // about the bottom middle of the picture: a little larger, and sliding a fifth more than the picture does
  const mx = (W / 2 - v.e) / v.a, k = 1.09 + (v.a - 1) * .3; g.translate(W / 2 - (mx - W / 2) * .2, H); g.transform(k, 0, .02 * Math.sin(time * 1.3) + .012 * Math.sin(time * 2.9), k, 0, 0); g.translate(-W / 2, -H);
  g.drawImage(im, 0, H * TOP, W, H * (1 - TOP) + UNDER); g.restore();
}

const BIRDS = 7;
export function drawBirds(g: CanvasRenderingContext2D, t: number, col: string) {
  g.strokeStyle = col; g.lineCap = 'round'; g.lineWidth = 1.05; g.globalAlpha = .85; g.beginPath();
  for (let i = 0; i < BIRDS; i++) {
    const bx = ((300 + i * 15 + (i % 2) * 6 - t * 4.5) % 780 + 780) % 780 - 70, by = 78 - Math.abs(i - 3) * 6 + (i % 3) * 3 + Math.sin(t * .6 + i) * 2, fl = Math.sin(t * 6.4 + i * 1.3) * 2.5;
    g.moveTo(bx - 5, by - fl); g.quadraticCurveTo(bx - 2, by - 3 + fl * .5, bx, by); g.quadraticCurveTo(bx + 2, by - 3 + fl * .5, bx + 5, by - fl);
  }
  g.stroke(); g.globalAlpha = 1;
}

/** The rendered torches do not move, so breathe light over them and let them throw sparks. */
const TORCH = [.8636, .4945, .6776, .5087, .5, .513, .3224, .5087, .1364, .4945];
export function drawTorches(g: CanvasRenderingContext2D, t: number) {
  const a = glow('#ff7a1c'), b = glow('#ffc060'); g.save(); g.globalCompositeOperation = 'lighter'; g.fillStyle = '#ffb44a';
  for (let i = 0; i < 5; i++) {
    const x = TORCH[i * 2] * W, y = TORCH[i * 2 + 1] * H, fl = .85 + .15 * Math.sin(t * 9 + i * 2.3) + .08 * Math.sin(t * 23 + i), R = 46 * fl, r = 15 * fl;
    g.globalAlpha = .3; g.drawImage(a, x - R, y - R, R * 2, R * 2); g.globalAlpha = .5; g.drawImage(b, x - r, y - r, r * 2, r * 2);
    for (let j = 0; j < 6; j++) { const u = (t * .22 + j / 6 + i * .13) % 1; g.globalAlpha = (1 - u) * .9; g.beginPath(); g.arc(x + Math.sin(u * 9 + j * 2 + i) * (3 + u * 9), y - 4 - u * 70, .9 * (1 - u * .5), 0, TAU); g.fill(); }
  }
  g.restore();
}

/* What hangs in the air. Each fleck has a depth: nearer ones are larger, faster and slide more with the camera. */
const N = 84, F = new Float32Array(N * 6), rr = rng(91); for (let i = 0; i < F.length; i++) F[i] = rr();
const wrap = (x: number, m: number) => ((x % m) + m) % m;
export function drawAmbient(g: CanvasRenderingContext2D, A: ArenaDef, T: Tone, camX: number, zoom: number, t: number) {
  const mote = glow(T.mote), ember = A.ambient === 'embers', pollen = A.ambient === 'pollen', slide = camX * A.pxPerM * zoom; g.save();
  for (let i = 0; i < N; i++) {
    const k = i * 6, z = F[k], near = z * z * z, sp = (ember ? 5 : pollen ? 7 : 15) * (.35 + z), ph = F[k + 3] * TAU;
    const x = wrap(F[k + 1] * 700 + t * sp - slide * (.5 + z) + Math.sin(t * 1.1 + ph) * 7 * z, 700) - 30;
    const y = ember ? 350 - wrap(F[k + 2] * 330 + t * (5 + 16 * z), 330) : 96 + F[k + 2] * 250 + Math.sin(t * .8 + ph) * 7 + (pollen ? 0 : Math.sin(t * .31 + ph) * 8);
    const a = (.35 + .65 * F[k + 4]) * (.62 + .38 * Math.sin(t * 1.7 + ph));
    if (i % 3 === 0 || pollen && i % 3 === 1) { const R = (1.6 + near * 9) * (pollen ? 1.15 : 1); g.globalCompositeOperation = 'lighter'; g.globalAlpha = a * (near > .3 ? .3 : .75); g.drawImage(mote, x - R, y - R, R * 2, R * 2); }
    else {
      g.globalCompositeOperation = ember ? 'lighter' : 'source-over'; g.globalAlpha = a * (near > .5 ? .7 : .95); g.fillStyle = T.flakes[i % T.flakes.length];
      const s = ember ? .6 + near * 1.3 : .9 + near * 3.4; g.beginPath(); g.ellipse(x, y, s, s * (.25 + .4 * Math.abs(Math.sin(t * 2.2 + ph))), t * (1 + F[k + 5] * 1.6) + ph, 0, TAU); g.fill();
    }
  }
  g.restore();
}
