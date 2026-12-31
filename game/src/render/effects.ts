import type { TellKind } from '../core/contracts';
import { LOGICAL_H as H, LOGICAL_W as W } from '../core/contracts';
import { clamp, easeOutBack, rng, TAU } from '../core/math';
import { star } from './particles';
import { glow } from './sprites';
import type { Trail } from './trail';

export const BONE = '#fff4dc', INK = '#0c070b', RED = '#d3261c';

/* The blade drawn as the path it travelled: a crescent, full width at the blade and thinning to nothing where the swing
   began. Flat colour with a coloured edge, not additive light, because additive light vanishes against a sunset. */
const FR = [.16, .34, .5, .66, .84];
export function drawSmear(g: CanvasRenderingContext2D, tr: Trail, clock: number, life: number, power: number, edge: string, ink = false) {
  const n = tr.size; let i0 = n; while (i0 > 0 && clock - tr.clock(i0 - 1) <= life) i0--;
  // only the fast part of the path is a smear: walk back from the blade until it was slow
  let len = 0, s = n - 1, ux = 0, uy = 0, run = 0; for (; s > i0; s--) { const dx = tr.x(s) - tr.x(s - 1), dy = tr.y(s) - tr.y(s - 1), dc = Math.max(.05, tr.clock(s) - tr.clock(s - 1)), l = Math.hypot(dx, dy); if (l / dc < 3 && len > 0) break; if (l > .3) { const ref = ux !== 0 || uy !== 0; if (ref && (dx * ux + dy * uy) / l < .55) break; run += l; if (!ref || run > 9) { ux = dx / l; uy = dy / l; run = 0; } } len += l; }     // nor may it turn a tight corner
  const m = n - s; if (m < 4 || len < 14) return;
  let left = 0;   // what remains of the tail as it catches up: a short smear is a thin one
  const fade = clamp(1 - (clock - tr.clock(n - 1)) / life, 0, 1), tail = s + Math.floor((m - 1) * (1 - Math.min(1, fade * 1.6)) * .85);
  const inX = (i: number, w: number) => tr.x(i) + (tr.ix(i) - tr.x(i)) * w, inY = (i: number, w: number) => tr.y(i) + (tr.iy(i) - tr.y(i)) * w;
  for (let i = tail + 1; i < n; i++) left += Math.hypot(tr.x(i) - tr.x(i - 1), tr.y(i) - tr.y(i - 1));
  const slim = clamp(left / 70, .15, 1) * (ink ? 1 : .25 + .75 * Math.min(1, power));   // a light cut leaves a thinner stroke than a cleave
  const body = (from: number, k: number, out: number) => {
    k *= slim;
    g.beginPath(); for (let i = from; i < n; i++) g.lineTo(inX(i, -out * (i - from) / (n - from)), inY(i, -out * (i - from) / (n - from)));
    for (let i = n - 1; i >= from; i--) { const w = Math.pow((i - from) / Math.max(1, n - 1 - from), .75) * k; g.lineTo(inX(i, w), inY(i, w)); }
    g.closePath(); g.fill();
  };
  g.save(); g.globalAlpha = Math.min(1, power * 1.1) * Math.min(1, fade * 2);
  if (ink) { g.globalAlpha = 1; g.fillStyle = INK; body(tail, 1, .06); g.restore(); return; }
  g.fillStyle = edge; body(tail, 1, .09);
  g.fillStyle = BONE; body(tail + Math.floor((n - tail) * .12), .72, 0);
  // bristle lines, so it reads as a stroke and not a wedge
  g.strokeStyle = edge; g.lineCap = 'round';
  for (let k = 0; k < FR.length; k++) {
    const a = tail + Math.floor((n - tail) * (.3 + .1 * ((k * 3) % 5))); g.lineWidth = .5 + (k % 2) * .5; g.globalAlpha *= .92; g.beginPath();
    for (let i = a; i < n; i++) { const w = Math.pow((i - tail) / Math.max(1, n - 1 - tail), .75) * FR[k] * slim; g.lineTo(inX(i, w), inY(i, w)); }
    g.stroke();
  }
  g.restore();
}

/** Wedges of ink racing in from the edges toward a point: the plan's rays. */
export function drawRays(g: CanvasRenderingContext2D, cx: number, cy: number, seed: number, col: string, n: number, inner: number, wide = 1) {
  const r = rng(seed), R = Math.hypot(W, H); g.fillStyle = col; g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i + r()) / n * TAU, w = (.004 + r() * .018) * wide, d = inner * (.7 + r() * .9);
    g.moveTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); g.lineTo(cx + Math.cos(a - w) * R, cy + Math.sin(a - w) * R); g.lineTo(cx + Math.cos(a + w) * R, cy + Math.sin(a + w) * R); g.closePath();
  }
  g.fill();
}
/** Brushed ink thrown from a point. */
export function drawSplat(g: CanvasRenderingContext2D, x: number, y: number, R: number, seed: number, col: string) {
  const r = rng(seed); g.fillStyle = col;
  for (let i = 0; i < 46; i++) { const a = r() * TAU, d = Math.pow(r(), .6) * R, k = (1 - d / R) * R * .16 * r() + .7; g.beginPath(); g.ellipse(x + Math.cos(a) * d, y + Math.sin(a) * d * .8, k * (1 + r() * 2), k, a, 0, TAU); g.fill(); }
}
/** The white heart of a blow: thin torn spikes of very different lengths, never a tidy star. */
export function drawContact(g: CanvasRenderingContext2D, x: number, y: number, R: number, seed: number, core: string, edge: string) {
  for (let pass = 0; pass < 2; pass++) {
    const r = rng(seed), k = pass ? 0 : 1; g.fillStyle = pass ? core : edge; g.beginPath(); const n = 13, off = r() * TAU;
    for (let i = 0; i < n; i++) {
      const a = off + (i + r() * .8) / n * TAU, long = r(), d = R * (.42 + long * long * long * 1.25) + k * 3.2, w = .1 + r() * .1, b = R * .2 + k * 1.7;
      g.lineTo(x + Math.cos(a - w) * b, y + Math.sin(a - w) * b); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); g.lineTo(x + Math.cos(a + w) * b, y + Math.sin(a + w) * b);
    }
    g.closePath(); g.fill();
  }
}

/** Heat running up the blade while a heavy is held. */
export function drawCharge(g: CanvasRenderingContext2D, bx: number, by: number, tx: number, ty: number, charge: number, t: number) {
  const k = clamp(charge, 0, 1), full = k >= .999, beat = full ? .8 + .2 * Math.sin(t * 26) : 1, hot = glow('#ffc060'), deep = glow('#ff5a1c');
  g.save(); g.globalCompositeOperation = 'lighter';
  const from = 1 - (.25 + .75 * k);
  for (let i = 0; i <= 8; i++) { const u = from + (1 - from) * i / 8, x = bx + (tx - bx) * u, y = by + (ty - by) * u, R = (4 + 13 * k * u) * beat; g.globalAlpha = (.16 + .34 * k) * u; g.drawImage(deep, x - R, y - R, R * 2, R * 2); }
  const R = (8 + 20 * k) * beat; g.globalAlpha = .35 + .55 * k; g.drawImage(hot, tx - R, ty - R, R * 2, R * 2);
  g.globalCompositeOperation = 'source-over'; g.lineCap = 'round'; g.globalAlpha = .35 + .65 * k;
  const sx = bx + (tx - bx) * Math.max(from, .55), sy = by + (ty - by) * Math.max(from, .55);
  g.strokeStyle = '#ff7a1c'; g.lineWidth = 1 + 2.6 * k; g.beginPath(); g.moveTo(sx, sy); g.lineTo(tx, ty); g.stroke();
  g.strokeStyle = BONE; g.lineWidth = .4 + 1.3 * k; g.stroke();
  if (full) { const s = 12 * beat; star(g, tx, ty, s * 1.3, t * 2, '#ff7a1c'); star(g, tx, ty, s, t * 2, BONE); }
  g.restore();
}

/* What the wind-up means, as a shape: colour only repeats it.
     light        a single slash
     heavy        a solid wedge falling on a bar
     unblockable  a guard ring cut through by a cross
     roar         waves opening from a mouth
     finisher     an eight-bladed sun
   It sits on a dark plate so it stands out from sky, crop and crowd alike. */
const COL: Record<TellKind, string> = { light: BONE, heavy: '#ffc93c', unblockable: '#ff4a32', roar: '#ff8a3c', finisher: '#ffffff' };
export function drawGlyph(g: CanvasRenderingContext2D, x: number, y: number, kind: TellKind, t: number, age: number, facing: number, small: boolean) {
  const pop = clamp((age + 1) / 6, 0, 1), s = Math.max(.01, easeOutBack(pop, 2.4)) * (small ? .62 : 1.45);
  g.save(); g.translate(x, y); g.scale(s, s);
  if (!small) { g.globalAlpha = .82; g.fillStyle = INK; g.beginPath(); g.arc(0, 0, 18.5, 0, TAU); g.fill(); g.globalAlpha = 1; g.strokeStyle = COL[kind]; g.lineWidth = 1; g.stroke(); }
  if (kind === 'light') g.scale(1.3, 1.3);
  g.globalAlpha = small ? .75 : 1; g.lineCap = 'round'; g.lineJoin = 'round';
  const col = COL[kind], stroke = (w: number) => { g.strokeStyle = INK; g.lineWidth = w + 3.2; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); }, fill = () => { g.strokeStyle = INK; g.lineWidth = 3.4; g.stroke(); g.fillStyle = col; g.fill(); };
  switch (kind) {
    case 'light': g.beginPath(); g.moveTo(-6 * facing, -7); g.quadraticCurveTo(5 * facing, -5, 6 * facing, 7); g.quadraticCurveTo(1 * facing, -1, -6 * facing, -7); g.closePath(); fill(); break;
    case 'heavy': g.beginPath(); g.moveTo(-10, -11); g.lineTo(10, -11); g.lineTo(0, 4); g.closePath(); g.moveTo(-9, 8); g.lineTo(9, 8); g.lineTo(9, 10.5); g.lineTo(-9, 10.5); g.closePath(); fill(); break;
    case 'unblockable': g.beginPath(); for (let i = 0; i < 4; i++) { const a = i * TAU / 4; g.moveTo(Math.cos(a - .42) * 10.5, Math.sin(a - .42) * 10.5); g.arc(0, 0, 10.5, a - .42, a + .42); } stroke(2.8); g.beginPath(); g.moveTo(-10, -10); g.lineTo(10, 10); g.moveTo(10, -10); g.lineTo(-10, 10); stroke(3.4); break;
    case 'roar': g.beginPath(); for (let i = 0; i < 3; i++) { const R = 5 + i * 5; g.moveTo(-7 * facing + Math.cos(-.75) * R * facing, Math.sin(-.75) * R); for (let k = 1; k <= 8; k++) { const a = -.75 + 1.5 * k / 8; g.lineTo((-7 + Math.cos(a) * R) * facing, Math.sin(a) * R); } } stroke(2.8); break;
    case 'finisher': g.rotate(t * 1.6); g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * TAU / 16, R = i & 1 ? 6 : 14.5; g.lineTo(Math.cos(a) * R, Math.sin(a) * R); } g.closePath(); fill(); g.fillStyle = RED; g.beginPath(); g.arc(0, 0, 3.6, 0, TAU); g.fill(); g.rotate(-t * 1.6); break;
  }
  g.restore();
}

/* The timing cue: a ring around the place where the blow will land. left runs 1..0 over the start-up, so the ring is a
   bead on the last tick before contact and gone on contact. Its outline says what the blow is:
     light        one thin ring
     heavy        a thick ring with four notches biting inward
     unblockable  a broken ring of six pieces, spiked outward, turning, with a cross where the others have a dot
     roar         a rippling ring
     finisher     eight blades closing in */
const RING: Record<TellKind, number> = { light: 50, heavy: 60, unblockable: 60, roar: 58, finisher: 66 };
export function drawClosing(g: CanvasRenderingContext2D, x: number, y: number, kind: TellKind, left: number, zoom: number, t: number) {
  const R = (3 + RING[kind] * left) * zoom, near = 1 - left, col = COL[kind], small = Math.min(1, R / 20);
  g.save(); g.lineCap = kind === 'unblockable' ? 'butt' : 'round'; g.lineJoin = 'round'; g.globalAlpha = .8 + .2 * Math.min(1, near * 2);
  const line = (w: number) => { g.strokeStyle = INK; g.lineWidth = w + 2.6; g.stroke(); g.strokeStyle = col; g.lineWidth = w; g.stroke(); };
  const solid = () => { g.strokeStyle = INK; g.lineWidth = 2.4; g.stroke(); g.fillStyle = col; g.fill(); };
  switch (kind) {
    case 'light': g.beginPath(); g.arc(x, y, R, 0, TAU); line(1.6 + .8 * near); break;
    case 'heavy': {
      g.beginPath(); g.arc(x, y, R, 0, TAU); line(3.6 + 1.2 * near); g.beginPath();
      for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8, h = 5 / Math.max(6, R), d = R - 13 * small; g.moveTo(x + Math.cos(a - h) * R, y + Math.sin(a - h) * R); g.lineTo(x + Math.cos(a + h) * R, y + Math.sin(a + h) * R); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); g.closePath(); }
      solid(); break;
    }
    case 'unblockable': {
      const turn = t * 1.1, n = 6; g.beginPath(); for (let i = 0; i < n; i++) { const a = turn + i * TAU / n; g.moveTo(x + Math.cos(a - .36) * R, y + Math.sin(a - .36) * R); g.arc(x, y, R, a - .36, a + .36); } line(3 + near);
      g.beginPath(); for (let i = 0; i < n; i++) { const a = turn + i * TAU / n, d = R + 15 * (.35 + .65 * small); g.moveTo(x + Math.cos(a - .2) * R, y + Math.sin(a - .2) * R); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); g.lineTo(x + Math.cos(a + .2) * R, y + Math.sin(a + .2) * R); g.closePath(); } solid(); break;
    }
    case 'roar': g.beginPath(); for (let i = 0; i <= 72; i++) { const a = i * TAU / 72, d = R * (1 + .07 * Math.sin(a * 9 + t * 9)); g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d); } line(2.4 + near); break;
    case 'finisher': g.beginPath(); for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + left * 1.2, d = R + 15 * (.4 + .6 * small), h = .16; g.moveTo(x + Math.cos(a) * R * .82, y + Math.sin(a) * R * .82); g.lineTo(x + Math.cos(a - h) * d, y + Math.sin(a - h) * d); g.lineTo(x + Math.cos(a + h) * d, y + Math.sin(a + h) * d); g.closePath(); } solid(); break;
  }
  if (kind === 'unblockable') { const c = 5; g.beginPath(); g.moveTo(x - c, y - c); g.lineTo(x + c, y + c); g.moveTo(x + c, y - c); g.lineTo(x - c, y + c); line(2.4); }
  else { g.beginPath(); g.arc(x, y, 2.4, 0, TAU); solid(); }
  g.restore();
}

/** Light catching the blade as it starts to move. age in ticks. dark: no white, a grey star cut out in ink. */
export const GLINT = 8;
export function drawGlint(g: CanvasRenderingContext2D, x: number, y: number, age: number, big: number, dark: boolean) {
  const s = big * (age < 1 ? .8 : 1 - Math.pow((age - 1) / (GLINT - 1), 2)); if (s <= .5) return;
  g.save(); const rot = .12 + age * .03;
  if (!dark) { const R = s * 1.5, im = glow('#fff0c0'); g.globalCompositeOperation = 'lighter'; g.globalAlpha = .8; g.drawImage(im, x - R, y - R, R * 2, R * 2); g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1; }
  star(g, x, y, s * 1.3, rot, INK); star(g, x, y, s, rot, dark ? '#9c8f86' : '#ffffff'); g.restore();
}

/** The struck shaft of a man who blocked: it rings white from the point of contact outward. u runs 0..1. */
export function drawShaft(g: CanvasRenderingContext2D, ax: number, ay: number, bx: number, by: number, u: number, dark: boolean) {
  const k = 1 - u; g.save(); g.lineCap = 'round'; g.globalAlpha = Math.min(1, k * 2); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by);
  g.strokeStyle = INK; g.lineWidth = 3.4 + 4.6 * k; g.stroke(); g.strokeStyle = dark ? '#c9b490' : BONE; g.lineWidth = 1.2 + 3.6 * k; g.stroke(); g.restore();
}
