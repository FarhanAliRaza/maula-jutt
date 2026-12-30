import { TAU } from '../core/math';
import { DUST_VARIANTS } from './sprites';

/* One pool for everything thrown into the air. Positions are picture pixels, speeds picture pixels per tick. When the
   pool is full the oldest slot is reused, so a busy moment never grows the heap. */
export const enum K { Dust, Spark, Paint, Star, Ring, Glow, Shard, Flake }
export interface Particle {
  on: boolean; kind: K; x: number; y: number; vx: number; vy: number;
  age: number; life: number;      // ticks. A negative age is a delay: shards hang in place before they fly.
  size: number; grow: number; rot: number; vr: number; grav: number; drag: number; squash: number; alpha: number; v: number;
  col: string; edge: string; img: HTMLCanvasElement | null; landed: boolean; span: number;   // rings: half the angle drawn, 0 for all of it
}
export interface Pool { readonly items: readonly Particle[]; emit(kind: K, x: number, y: number, vx: number, vy: number, life: number, size: number, col: string): Particle; step(ticks: number, groundY: number): void; clear(): void; count(): number; draw(g: CanvasRenderingContext2D, front: boolean): void }

export function createPool(cap = 700): Pool {
  const items: Particle[] = Array.from({ length: cap }, () => ({ on: false, kind: K.Dust, x: 0, y: 0, vx: 0, vy: 0, age: 0, life: 1, size: 1, grow: 0, rot: 0, vr: 0, grav: 0, drag: 1, squash: 1, alpha: 1, v: 0, col: '', edge: '', img: null, landed: false, span: 0 }));
  let next = 0;
  return {
    items,
    emit(kind, x, y, vx, vy, life, size, col) {
      const p = items[next]; next = (next + 1) % cap;
      p.on = true; p.kind = kind; p.x = x; p.y = y; p.vx = vx; p.vy = vy; p.age = 0; p.life = life; p.size = size; p.col = col;
      p.grow = 0; p.rot = 0; p.vr = 0; p.grav = 0; p.drag = 1; p.squash = 1; p.alpha = 1; p.edge = ''; p.img = null; p.landed = false; p.span = 0; p.v = next % DUST_VARIANTS;
      return p;
    },
    step(st, groundY) {
      if (st <= 0) return;
      for (const p of items) {
        if (!p.on) continue;
        const was = p.age; p.age += st;
        if (p.age >= p.life) { p.on = false; continue; }
        if (p.age < 0 || p.landed) continue;
        const h = was < 0 ? p.age : st, k = p.drag === 1 ? 1 : Math.pow(p.drag, h);
        p.vx *= k; p.vy = p.vy * k + p.grav * h; p.x += p.vx * h; p.y += p.vy * h;
        if (p.kind !== K.Ring) p.rot += p.vr * h;
        if (p.kind === K.Dust) p.size += p.grow * h;
        if (p.grav > 0 && p.y > groundY + (p.v - 1) * 3) {
          p.y = groundY + (p.v - 1) * 3;
          if (p.kind === K.Paint) { p.landed = true; p.age = 0; p.life = 260; }       // paint stays where it falls
          else { p.vy *= -.35; p.vx *= .6; p.vr *= .4; }
        }
      }
    },
    clear() { for (const p of items) p.on = false; },
    count() { let n = 0; for (const p of items) if (p.on) n++; return n; },
    /** front = false draws what lies on the ground or hangs behind the fighters. */
    draw(g, front) {
      g.save(); g.lineCap = 'round'; g.lineJoin = 'round';
      for (const p of items) {
        if (!p.on || (p.landed || (p.kind === K.Dust && p.v === 0)) === front) continue;
        const u = Math.max(0, p.age) / p.life, out = 1 - u;
        switch (p.kind) {
          case K.Dust: { g.globalAlpha = p.alpha * Math.min(1, out * 1.5); const s = p.size; if (p.img) g.drawImage(p.img, p.x - s, p.y - s * p.squash, s * 2, s * 2 * p.squash); break; }
          case K.Glow: { g.globalCompositeOperation = 'lighter'; g.globalAlpha = p.alpha * out * out; const s = p.size; if (p.img) g.drawImage(p.img, p.x - s, p.y - s, s * 2, s * 2); g.globalCompositeOperation = 'source-over'; break; }
          case K.Spark: {   // a hot thread with a coloured edge, so it reads against a bright sky as well as a dark crop
            const l = p.rot * out + 1.2, x1 = p.x - p.vx * l, y1 = p.y - p.vy * l; g.globalAlpha = Math.min(1, out * 2.2) * p.alpha;
            g.strokeStyle = p.edge; g.lineWidth = p.size * out * 2.1 + .3; g.beginPath(); g.moveTo(x1, y1); g.lineTo(p.x, p.y); g.stroke();
            g.strokeStyle = p.col; g.lineWidth = p.size * out + .2; g.beginPath(); g.moveTo(p.x + (x1 - p.x) * .7, p.y + (y1 - p.y) * .7); g.lineTo(p.x, p.y); g.stroke(); break;
          }
          case K.Paint: {
            g.fillStyle = p.col; g.globalAlpha = p.landed ? Math.min(1, out * 3) * .8 : 1; g.beginPath();
            if (p.landed) g.ellipse(p.x, p.y, p.size * 2.4, p.size * .7, 0, 0, TAU);
            else { const sp = Math.hypot(p.vx, p.vy), a = Math.atan2(p.vy, p.vx); g.ellipse(p.x, p.y, p.size * (1 + sp * .55), p.size * .8, a, 0, TAU); }
            g.fill(); break;
          }
          case K.Star: {
            if (p.age < 0) break;
            const s = p.size * Math.sin(Math.min(1, u * 1.15) * Math.PI) * (.8 + .2 * Math.sin(p.age * 2.1 + p.v)); if (s <= .05) break;
            g.globalAlpha = p.alpha; star(g, p.x, p.y, s * 1.35, p.rot, p.edge); star(g, p.x, p.y, s, p.rot, p.col); break;
          }
          case K.Ring: {      // one ring brushed in a single stroke: two circles that do not share a centre, so it is thick on one side
            if (p.age < 0) break;
            const e = 1 - Math.pow(out, 3), R = Math.max(.1, p.size + p.rot * e), w = (p.v + 1) * 1.7 * out + .25;   // rot holds how far it spreads
            g.globalAlpha = p.alpha * Math.min(1, out * 1.6); if (p.span) { if (p.edge) wave(g, p.x, p.y, R, w * 2.6 + 2.6, p.vr, p.span, p.edge); wave(g, p.x, p.y, R, w * 2.6, p.vr, p.span, p.col); break; }
            if (p.edge) hoop(g, p.x, p.y, R, w * 1.25 + .9, p.squash, p.vr, p.edge); hoop(g, p.x, p.y, R, w, p.squash, p.vr, p.col); break;
          }
          case K.Shard: {     // a splinter of a broken ring, turning as it goes. squash holds half its angle, grow the ring's radius.
            g.globalAlpha = Math.min(1, out * 2.4); const w = p.size * (p.age < 0 ? 1 : .45 + .55 * out);
            splinter(g, p.x, p.y, p.grow, p.rot, p.squash * 1.04, w + 1.5, p.edge); splinter(g, p.x, p.y, p.grow, p.rot, p.squash, w, p.col); break;
          }
          case K.Flake: {
            g.globalAlpha = Math.min(1, out * 3) * p.alpha; g.fillStyle = p.col; g.beginPath(); g.ellipse(p.x, p.y, p.size, p.size * (.25 + .5 * Math.abs(Math.sin(p.age * .16 + p.v))), p.rot, 0, TAU); g.fill(); break;
          }
        }
      }
      g.restore();
    },
  };
}
function hoop(g: CanvasRenderingContext2D, x: number, y: number, R: number, w: number, squash: number, lean: number, col: string) {
  const r = Math.max(0, R - w), d = w * .78; g.fillStyle = col; g.beginPath(); g.ellipse(x, y, R, R * squash, 0, 0, TAU); g.ellipse(x + Math.cos(lean) * d, y + Math.sin(lean) * d * squash, r, r * squash, 0, 0, TAU, true); g.fill();
}
/** A shout seen from the side: a crescent, thickest in the middle. */
function wave(g: CanvasRenderingContext2D, x: number, y: number, R: number, w: number, a: number, h: number, col: string) {
  const k = 2 * (R - w) - R * Math.cos(h); g.fillStyle = col; g.beginPath(); g.arc(x, y, R, a - h, a + h); g.quadraticCurveTo(x + Math.cos(a) * k, y + Math.sin(a) * k, x + Math.cos(a - h) * R, y + Math.sin(a - h) * R); g.fill();
}
function splinter(g: CanvasRenderingContext2D, x: number, y: number, R: number, a: number, h: number, w: number, col: string) {
  const cx = x - Math.cos(a) * R, cy = y - Math.sin(a) * R, m = R - w, k = a + h * .35; g.fillStyle = col; g.beginPath(); g.arc(cx, cy, R, a - h, a + h); g.lineTo(cx + Math.cos(k) * m, cy + Math.sin(k) * m); g.closePath(); g.fill();
}
/** A four-pointed glint. */
export function star(g: CanvasRenderingContext2D, x: number, y: number, s: number, rot: number, col: string) {
  g.fillStyle = col; g.beginPath();
  for (let i = 0; i < 8; i++) { const a = rot + i * Math.PI / 4, R = i & 1 ? s * .2 : i & 2 ? s * .72 : s; g.lineTo(x + Math.cos(a) * R, y + Math.sin(a) * R); }
  g.closePath(); g.fill();
}
