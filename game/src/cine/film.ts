import { clamp, easeOut, lerp, rng, smooth, TAU } from '../core/math';
import { alpha, brush, C, type G, H, hatch, letter, puff, quad, scallop, W } from './paint';

/* The film itself: letterbox, scratches, the reel-change mark, and the cards between reels. */

/** Letterbox bars, k is the share of the height each one covers. */
export function bars(g: G, k: number) {
  if (k <= 0) return; g.fillStyle = '#000'; g.fillRect(-2, -2, W + 4, H * k + 2); g.fillRect(-2, H * (1 - k), W + 4, H * k + 2);
}
/** The projectionist's change-over mark, top right. Scratched into the print by hand, so never quite round. */
export function cueMark(g: G, a = 1, x = 598, y = 40, seed = 1) {
  if (a <= 0) return; const r = rng(seed); g.save(); g.globalAlpha *= a; g.translate(x, y); g.rotate(r() * .5);
  g.fillStyle = C.bone; g.beginPath(); g.ellipse(0, 0, 9.5, 8.6, 0, 0, TAU); g.fill();
  g.strokeStyle = C.ink; g.lineWidth = 1.3; g.beginPath(); g.ellipse(.4, .2, 5.4, 4.9, 0, .3, TAU - .2); g.stroke();
  g.strokeStyle = alpha(C.dusk, .7); g.lineWidth = .8; g.beginPath(); g.ellipse(0, 0, 10.2, 9.3, 0, 1, 4.6); g.stroke(); g.restore();
}
/** Scratches and dust over whatever is there. tick picks the frame of film; amount 0..1. */
export function wear(g: G, tick: number, amount: number, dark = false) {
  if (amount <= 0) return; const frame = Math.floor(tick / 3), r = rng(frame * 7919 + 11), slow = rng(Math.floor(tick / 48) * 104729 + 3);
  g.save(); g.lineCap = 'round';
  // two or three long scratches live for most of a second and wander; the dust changes on every frame of film
  for (let i = 0; i < 3; i++) {
    const x = slow() * W, on = slow() < .75, a = (.1 + .16 * slow()) * amount; if (!on) continue;
    const wob = Math.sin(tick * .21 + i * 2) * 1.6; g.strokeStyle = dark ? alpha(C.ink, a * 1.6) : `rgba(255,244,220,${a})`; g.lineWidth = .5 + slow() * .5;
    g.beginPath(); g.moveTo(x + wob, -2); g.bezierCurveTo(x + wob + 2, H * .3, x + wob - 2, H * .6, x + wob + 1, H + 2); g.stroke();
  }
  const n = Math.round(9 * amount);
  for (let i = 0; i < n; i++) { g.fillStyle = r() < .5 ? `rgba(255,244,220,${.35 * amount})` : `rgba(0,0,0,${.5 * amount})`; g.beginPath(); g.ellipse(r() * W, r() * H, .4 + r() * 1.3, .3 + r() * .8, r() * 3, 0, TAU); g.fill(); }
  if (r() < .16 * amount) { const x = r() * W, y = r() * H; g.strokeStyle = 'rgba(0,0,0,.55)'; g.lineWidth = .7; g.beginPath(); g.moveTo(x, y); g.bezierCurveTo(x + 12, y - 9, x + 22, y + 11, x + 8 + r() * 26, y + 5); g.stroke(); }
  g.restore();
}
/** The print is never still in the gate. Shifts the finished picture by well under a pixel or two. */
export function gateWeave(g: G, tick: number, amount: number) {
  if (amount <= 0) return; const t = tick / 60, dx = (Math.sin(t * 5.1) * .5 + Math.sin(t * 13.7) * .25) * amount, dy = (Math.sin(t * 7.3 + 1) * .4 + (Math.floor(tick / 5) % 9 === 0 ? .5 : 0)) * amount;
  g.save(); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.drawImage(g.canvas, dx - amount, dy - amount * .5625, W + amount * 2, H + amount * 1.125); g.restore();
}
/** The colour comes back from the ground up. k: 0 all grey, 1 all colour. */
export function colourRises(g: G, k: number) {
  if (k >= 1) return; const edge = lerp(H * 1.02, -H * .35, k), gr = g.createLinearGradient(0, edge, 0, edge + H * .34);
  gr.addColorStop(0, 'rgba(128,128,128,1)'); gr.addColorStop(1, 'rgba(128,128,128,0)');
  g.save(); g.globalCompositeOperation = 'saturation'; g.fillStyle = gr; g.fillRect(0, 0, W, H); g.restore();
}

export type CardKind = 'interval' | 'the end';
/** A painted card between reels. The words sit in the top half; everything below y = 210 is left plain, inside the
    border, for whatever the caller wants to put there. t is seconds since the card came up. */
export function filmCard(g: G, kind: CardKind, t: number) {
  const end = kind === 'the end', paper = end ? '#1a0f12' : '#e6d6ae', ink = end ? C.bone : C.ink, r = rng(77), tick = Math.floor(t * 60), k = clamp(t / .35, 0, 1);
  g.save(); g.fillStyle = paper; g.fillRect(0, 0, W, H);
  puff(g, 320, 130, 420, end ? '#6b1713' : '#f6e8c2', end ? .75 : .8);
  hatch(g, 0, 0, W, H, .06, 150, end ? 'rgba(240,120,60,.035)' : 'rgba(120,70,20,.055)', 9, 170, 5);
  // border: a red flat, a thin teal line, scallops inside
  const red = end ? C.lalDeep : C.lal, teal = end ? C.sarson : C.mor;
  g.fillStyle = red; g.fillRect(0, 0, W, 14); g.fillRect(0, H - 14, W, 14); g.fillRect(0, 0, 14, H); g.fillRect(W - 14, 0, 14, H);
  scallop(g, 14, red, false, 4); scallop(g, H - 14, red, true, 5);
  g.strokeStyle = teal; g.lineWidth = 1.6; g.beginPath(); for (const [a, b, c, d] of [[34, 34, 606, 33.4], [606.5, 33, 606, 326.4], [606, 326, 34, 326.5], [34, 327, 33.6, 33]]) { g.moveTo(a, b); g.lineTo(c, d); } g.stroke();
  for (const [x, y] of [[34, 34], [606, 34], [34, 326], [606, 326]]) { flower(g, x, y, 13, C.sarson, red); }
  // the word goes on wet, the English under it follows
  g.save(); g.beginPath(); g.rect(lerp(560, 60, easeOut(k)), 0, 640, H); g.clip();
  letter(g, end ? 'khatam' : 'waqfa', { x: 320, y: end ? 104 : 98, h: end ? 112 : 84, w: 300, fill: end ? C.sarson : C.lal, block: end ? C.ink : C.ink, depth: [3, 4], line: end ? C.ink : undefined, lineW: 1.4, grain: end ? ['rgba(255,240,190,.5)', 'rgba(190,90,10,.35)'] : ['rgba(255,150,110,.4)', 'rgba(110,8,6,.35)'] });
  g.restore();
  g.save(); g.globalAlpha = smooth(.22, .5, t);
  letter(g, end ? 'THE END' : 'INTERVAL', { x: 320, y: 186, h: 26, w: 260, fill: ink });
  brush(g, quad([214, 210], [330, 204], [430, 209], 20), { w: 5, cols: [end ? C.lal : C.mor], seed: 8, dry: .8, prog: smooth(.3, .6, t) }); g.restore();
  // folds and stains
  g.strokeStyle = end ? 'rgba(255,240,210,.07)' : 'rgba(60,30,10,.16)'; g.lineWidth = .7; for (let i = 0; i < 7; i++) { const x = r() * W; g.beginPath(); g.moveTo(x, 0); g.quadraticCurveTo(x + r() * 10 - 5, H / 2, x + r() * 6 - 3, H); g.stroke(); }
  wear(g, tick, .8, !end); if (tick % 200 < 8) cueMark(g, .9);
  g.restore();
}
function flower(g: G, x: number, y: number, R: number, petal: string, eye: string) {
  g.fillStyle = petal; g.beginPath(); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + .2; g.moveTo(x + Math.cos(a) * R * .62 + R * .4, y + Math.sin(a) * R * .62); g.arc(x + Math.cos(a) * R * .62, y + Math.sin(a) * R * .62, R * .4, 0, TAU); } g.fill();
  g.fillStyle = eye; g.beginPath(); g.arc(x, y, R * .42, 0, TAU); g.fill();
}
