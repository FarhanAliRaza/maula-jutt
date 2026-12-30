import type { DrawFigure } from '../core/contracts';
import { clamp } from '../core/math';
import { paintFigure, type PaintIn } from './paint';
import type { Skel } from './skeleton';

/* The figure is painted into a scratch canvas just big enough for it, so the rim light and the cast shadow can be cut
   from its own outline. The canvases only ever grow and are shared by every figure. */
interface Pad { c: HTMLCanvasElement; g: CanvasRenderingContext2D }
const pads: Pad[] = [];
function pad(i: number, w: number, h: number): Pad {
  let p = pads[i];
  if (!p) { const c = document.createElement('canvas'); c.width = c.height = 16; p = pads[i] = { c, g: c.getContext('2d')! }; }
  if (p.c.width < w || p.c.height < h) { p.c.width = Math.max(p.c.width, Math.ceil(w / 128) * 128); p.c.height = Math.max(p.c.height, Math.ceil(h / 128) * 128); }
  p.g.setTransform(1, 0, 0, 1, 0, 0); p.g.globalCompositeOperation = 'source-over'; p.g.globalAlpha = 1; p.g.clearRect(0, 0, p.c.width, p.c.height);
  return p;
}

const box = { x0: 0, y0: 0, x1: 0, y1: 0 };
function reach(x: number, y: number, r: number): void { box.x0 = Math.min(box.x0, x - r); box.x1 = Math.max(box.x1, x + r); box.y0 = Math.min(box.y0, y - r); box.y1 = Math.max(box.y1, y + r); }
/** Everything the figure can cover, in its own upright frame: the joints, with room for cloth. */
function bounds(o: DrawFigure, J: Skel): void {
  const s = J.s; box.x0 = box.y0 = 1e9; box.x1 = box.y1 = -1e9;
  reach(J.head[0] - .2 * J.f * s, J.head[1] + .08 * s, .76 * s); reach(J.neck[0] - .08 * J.f * s, J.neck[1], .74 * s); reach(J.hip[0] - .1 * J.f * s, J.hip[1], .55 * s); reach(J.hF[0], J.hF[1], .12 * s); reach(J.hB[0], J.hB[1], .12 * s);
  reach(J.fF[0], J.fF[1], .3 * s); reach(J.fB[0], J.fB[1], .3 * s);
  if (J.armed) { reach(J.tip[0], J.tip[1], .3 * s); reach(J.butt[0], J.butt[1], .06 * s); }
  if (o.weapon === 'dhol') reach(J.hip[0] + .4 * J.f * s, J.hip[1], .5 * s);
}

const I: PaintIn = { lx: 0, ly: -1, drape: { hx: 0, hy: 0, bx: 0, by: 0 }, flat: '' };
export function drawSkel(g: CanvasRenderingContext2D, o: DrawFigure, J: Skel, drape: PaintIn['drape']): void {
  const alpha = (o.alpha ?? 1) * g.globalAlpha, cs = Math.cos(J.rot), sn = Math.sin(J.rot), gx = o.x, gy = o.ground;
  I.drape = drape; I.flat = o.mode === 'paint' ? '' : (o.ink || '#0e0a08');
  /* one colour, opaque: straight onto the page */
  if (o.mode === 'ink' && (o.alpha ?? 1) >= 1) { g.save(); turn(g, o, J); paintFigure(g, o, J, I); g.restore(); return; }

  const M = g.getTransform(), sc = Math.hypot(M.a, M.b), cw = g.canvas.width, ch = g.canvas.height;
  /* the box on real pixels, kept to the canvas and a margin so an extreme close-up stays affordable */
  bounds(o, J);
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let i = 0; i < 4; i++) {
    let x = i & 1 ? box.x1 : box.x0, y = i & 2 ? box.y1 : box.y0;
    if (J.rot) { const u = x - gx, w = y - gy; x = gx + u * cs - w * sn; y = gy - J.sink + u * sn + w * cs; }
    const X = M.a * x + M.c * y + M.e, Y = M.b * x + M.d * y + M.f;
    x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
  }
  const pm = .2; x0 = Math.floor(clamp(x0, -cw * pm, cw * (1 + pm))); x1 = Math.ceil(clamp(x1, -cw * pm, cw * (1 + pm))); y0 = Math.floor(clamp(y0, -ch * pm, ch * (1 + pm))); y1 = Math.ceil(clamp(y1, -ch * pm, ch * (1 + pm)));
  const w = x1 - x0, h = y1 - y0; if (w < 2 || h < 2) return;

  /* light, in the frame the figure is painted in */
  const li = o.light; let vx = li ? gx - li[0] : -.6, vy = li ? gy - J.s - li[1] : .8; const l = Math.hypot(vx, vy) || 1; vx /= l; vy /= l;
  I.lx = -(vx * cs + vy * sn); I.ly = -(-vx * sn + vy * cs);

  const A = pad(0, w, h); A.g.setTransform(M.a, M.b, M.c, M.d, M.e - x0, M.f - y0); turn(A.g, o, J); paintFigure(A.g, o, J, I); A.g.setTransform(1, 0, 0, 1, 0, 0);
  const rw = Math.max(1, o.scale * .023) * sc;             // how wide the rim is: 1.5 logical px at duel distance
  const B = pad(1, w, h); B.g.drawImage(A.c, 0, 0, w, h, 0, 0, w, h);

  g.save();
  if (o.mode === 'paint') {
    B.g.globalCompositeOperation = 'source-in'; B.g.fillStyle = o.rim || '#ffc070'; B.g.fillRect(0, 0, w, h);
    /* what is left when the outline is pushed away from the light is the edge that faces it */
    const rx = (M.a * vx + M.c * vy) / sc, ry = (M.b * vx + M.d * vy) / sc;
    B.g.globalCompositeOperation = 'destination-out'; B.g.drawImage(A.c, 0, 0, w, h, rx * rw, ry * rw, w, h);
    if (!o.noShadow) {
      /* half size is plenty for a shadow, and softens it */
      const hw = Math.ceil(w / 2), hh = Math.ceil(h / 2), S = pad(2, hw, hh);
      S.g.drawImage(A.c, 0, 0, w, h, 0, 0, w / 2, h / 2); S.g.globalCompositeOperation = 'source-in'; S.g.fillStyle = o.shadow || '#10071a'; S.g.fillRect(0, 0, hw, hh);
      const Y = M.b * gx + M.d * gy + M.f, off = li ? clamp((gx - li[0]) / 230, -1.3, 1.3) : .5;
      g.setTransform(1, 0, -off, -.34, off * Y, Y + .34 * Y); g.globalAlpha = .5 * alpha; g.drawImage(S.c, 0, 0, hw, hh, x0, y0, hw * 2, hh * 2);
    }
    g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = alpha;
    g.drawImage(A.c, 0, 0, w, h, x0, y0, w, h); g.drawImage(B.c, 0, 0, w, h, x0, y0, w, h);
  } else {
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (o.mode === 'ghost') {
      /* the ghost is a wash with a wet edge: thin inside, darker along the outline he left */
      const e = rw * 1.3; B.g.globalCompositeOperation = 'destination-out'; B.g.drawImage(A.c, 0, 0, w, h, e * .7, e * .7, w, h);
      g.globalAlpha = .34 * alpha; g.drawImage(A.c, 0, 0, w, h, x0, y0, w, h); g.globalAlpha = .7 * alpha; g.drawImage(B.c, 0, 0, w, h, x0, y0, w, h);
    } else { g.globalAlpha = alpha; g.drawImage(A.c, 0, 0, w, h, x0, y0, w, h); }
  }
  g.restore();
}
function turn(c: CanvasRenderingContext2D, o: DrawFigure, J: Skel): void { if (J.rot) { c.translate(o.x, o.ground - J.sink); c.rotate(J.rot); c.translate(-o.x, -o.ground); } }
