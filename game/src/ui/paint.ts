import type { Vec2 } from '../core/contracts';
import { clamp, DEG, rng, shade, TAU } from '../core/math';

/* The painter's kit from the plan page, plus the title poster. Everything here is drawn once into a canvas and kept. */
export const C = { ink: '#0e0a08', kohl: '#14100d', bone: '#f0e6d2', lal: '#d3261c', sarson: '#f0b51f', mor: '#1b8a86', dust: '#b9a78c', dusk: '#e8742a' };
export const DISPLAY = "'Rakkas','Baloo Paaji 2',Georgia,serif", NASTA = "'Noto Nastaliq Urdu','Noto Naskh Arabic',serif";
type G = CanvasRenderingContext2D;

export const curve = (a: Vec2, c: Vec2, b: Vec2, n: number): Vec2[] => Array.from({ length: n + 1 }, (_, i) => { const k = i / n, u = 1 - k; return [u * u * a[0] + 2 * u * k * c[0] + k * k * b[0], u * u * a[1] + 2 * u * k * c[1] + k * k * b[1]]; });

export function brush(g: G, pts: Vec2[], w: number, col: string, seed: number, body = .36) {
  const r = rng(seed), N = pts.length;
  const nrm = (k: number): Vec2 => { const p = pts[Math.max(k - 1, 0)], q = pts[Math.min(k + 1, N - 1)], x = -(q[1] - p[1]), y = q[0] - p[0], l = Math.hypot(x, y) || 1; return [x / l, y / l]; };
  const tap = (k: number) => .22 + .78 * Math.pow(Math.sin(Math.PI * clamp(k / (N - 1), .02, .98)), .55);
  g.save(); g.fillStyle = g.strokeStyle = col; g.lineCap = 'round'; g.globalAlpha = .94; g.beginPath();
  for (let k = 0; k < N; k++) { const v = nrm(k), d = tap(k) * w * body; g.lineTo(pts[k][0] + v[0] * d, pts[k][1] + v[1] * d); }
  for (let k = N - 1; k >= 0; k--) { const v = nrm(k), d = tap(k) * w * body; g.lineTo(pts[k][0] - v[0] * d, pts[k][1] - v[1] * d); }
  g.fill();
  const B = Math.max(6, Math.round(w * .9));
  for (let i = 0; i < B; i++) {
    const off = i / (B - 1) - .5, st = Math.floor(r() * 4), cut = N - 1 - Math.floor(r() * r() * N * .4);
    g.globalAlpha = .3 + .6 * r(); g.lineWidth = .6 + r() * 1.6; g.beginPath();
    for (let k = st; k <= cut; k++) { const v = nrm(k), d = tap(k) * w * off * 1.05; g.lineTo(pts[k][0] + v[0] * d, pts[k][1] + v[1] * d); }
    g.stroke();
  }
  g.restore();
}
function puff(g: G, x: number, y: number, R: number, col: string, al: number) { const gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, col); gr.addColorStop(1, col + '00'); g.save(); g.globalAlpha = al; g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2); g.restore(); }
function burst(g: G, cx: number, cy: number, R: number, n: number, a: string, b: string, rot: number) { g.save(); g.fillStyle = a; g.fillRect(cx - R, cy - R, R * 2, R * 2); g.fillStyle = b; for (let i = 0; i < n; i++) { const t0 = i / n * TAU + rot, t1 = t0 + TAU / n / 2; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(t0) * R, cy + Math.sin(t0) * R); g.lineTo(cx + Math.cos(t1) * R, cy + Math.sin(t1) * R); g.fill(); } g.restore(); }
export function grain(g: G, W: number, H: number, seed: number, n: number, k = 1) { const r = rng(seed); g.save(); g.globalAlpha = k; for (let i = 0; i < n; i++) { g.fillStyle = r() < .5 ? 'rgba(255,240,210,.12)' : 'rgba(0,0,0,.18)'; g.fillRect(r() * W, r() * H, .5 + r() * 1.2, .5 + r() * 1.2); } g.restore(); }
function scallop(g: G, W: number, y: number, col: string, up: boolean) { g.fillStyle = col; for (let x = 0; x < W + 20; x += 20) { g.beginPath(); g.arc(x, y, 11, up ? Math.PI : 0, up ? TAU : Math.PI); g.fill(); } }

/* One shape in three flat tones: the light band hugs the edge that faces the light. */
function cel(g: G, p: Path2D, base: string, L: Vec2, d2: number, d3: number, tones?: [string, string, string]) {
  const [lo, mid, hi] = tones ?? [shade(base, -.42), base, shade(base, .28)];
  g.save(); g.clip(p); g.fillStyle = hi; g.fill(p);
  g.save(); g.translate(-L[0] * d2, -L[1] * d2); g.fillStyle = mid; g.fill(p); g.restore();
  g.translate(-L[0] * d3, -L[1] * d3); g.fillStyle = lo; g.fill(p); g.restore();
}
const P = (d: string) => new Path2D(d);
const line = (g: G, d: string, col: string, w: number, al = 1) => { g.save(); g.globalAlpha *= al; g.strokeStyle = col; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(P(d)); g.restore(); };

/** The lettering of a film hoarding: a thick ink drop, a bone edge, and two flat tones cut across the middle. */
export function signLetters(g: G, s: string, x: number, y: number, px: number, font: string, o: { depth?: number; top?: string; low?: string; split?: number; align?: CanvasTextAlign; edge?: number; maxW?: number } = {}) {
  g.save(); g.lineJoin = 'round'; g.textAlign = o.align ?? 'center'; g.textBaseline = 'alphabetic'; g.font = `${px}px ${font}`;
  if (o.maxW) { const w = g.measureText(s).width; if (w > o.maxW) { px *= o.maxW / w; g.font = `${px}px ${font}`; } }
  const d = o.depth ?? px * .09, edge = o.edge ?? px * .05;
  g.fillStyle = g.strokeStyle = C.ink; g.lineWidth = edge * 2.4;
  for (let i = d; i >= 0; i -= .7) { g.strokeText(s, x + i, y + i); }
  g.strokeStyle = C.bone; g.lineWidth = edge; g.strokeText(s, x, y);
  const m = g.measureText(s), top = y - m.actualBoundingBoxAscent, h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent, k = o.split ?? .52;
  const gr = g.createLinearGradient(0, top, 0, top + h);
  gr.addColorStop(0, o.top ?? '#ffd75a'); gr.addColorStop(k, o.top ?? '#ffd75a'); gr.addColorStop(k + .005, o.low ?? C.dusk); gr.addColorStop(1, o.low ?? C.dusk);
  g.fillStyle = gr; g.fillText(s, x, y);
  g.restore();
  return px;
}

/* Waryam's head, shouting, in profile to the right. Drawn in its own units: about 200 wide and 330 high, the eye near 0,0. */
function shoutingHead(g: G) {
  const L: Vec2 = [.82, -.57];
  const skin: [string, string, string] = ['#6b1f16', '#b9502a', '#f2a24c'], dark = '#1d0a08';
  /* tail of the turban, blown back */
  cel(g, P('M-86-60 C-130-86-168-60-206-78 C-196-52-210-30-232-14 C-196-8-160-6-140 14 C-126 34-104 28-84 10 Z'), C.lal, L, 6, 30);
  line(g, 'M-90-40 C-130-50-160-30-216-34 M-92-20 C-124-22-150-8-176-4', '#6d0d0a', 3, .8);
  /* neck, shoulders and the kurta */
  cel(g, P('M-62 40 C-66 90-88 128-120 150 L60 220 C50 180 42 150 34 112 L20 60 Z'), '', L, 9, 44, skin);
  line(g, 'M10 118 C8 140 4 156-6 176 M-12 112 C-20 134-26 148-44 164', skin[0], 5, .8);
  cel(g, P('M-250 330 C-236 210-176 152-108 138 C-70 168-10 192 46 178 C92 190 128 230 140 330 Z'), '#e9dcc0', L, 9, 60, ['#8d5f46', '#e2c79a', '#fff3d4']);
  line(g, 'M46 182 C40 230 44 280 50 330 M-64 220 C-70 260-60 300-64 330 M-150 200 C-160 250-150 290-156 330', '#8d5f46', 4, .8);
  /* the parna round the neck */
  cel(g, P('M-128 132 C-86 150-30 176 52 166 C64 180 60 200 46 212 C-20 220-96 200-146 166 Z'), C.sarson, L, 7, 34, ['#a85a10', C.sarson, '#ffe27a']);
  cel(g, P('M-128 140 C-168 150-206 190-226 236 C-206 236-196 240-184 252 C-168 214-142 190-108 176 Z'), C.sarson, L, 7, 30, ['#a85a10', C.sarson, '#ffe27a']);
  line(g, 'M-120 150 C-70 176-10 190 48 184 M-132 160 C-168 176-190 206-204 238', '#a85a10', 3, .9);
  /* the face, mouth wide open */
  cel(g, P('M-70-40 L64-42 C68-32 70-26 72-18 C70-10 66-6 68 0 C78 12 92 24 98 36 C100 44 92 48 78 49 C80 54 82 58 80 64 L52 72 L48 108 L76 116 C80 124 78 130 76 136 C80 146 76 158 62 164 C36 168 8 158-14 138 C-40 120-62 84-66 50 Z'), '', L, 10, 52, skin);
  g.fillStyle = dark; g.fill(P('M80 62 C60 60 36 62 18 74 C8 92 16 118 38 128 C52 132 66 126 76 117 C62 108 60 84 80 62 Z'));
  cel(g, P('M30 112 C42 104 58 106 68 116 C58 126 42 126 30 112 Z'), C.lal, L, 3, 9);
  g.fillStyle = C.bone; g.fill(P('M76 62 C62 61 48 64 38 68 L41 76 C52 73 62 72 71 73 Z M68 110 L74 117 C66 122 58 124 50 124 L52 116 C58 116 64 114 68 110 Z'));
  line(g, 'M58 64 L57 73 M48 66 L49 75 M67 63 L65 72', '#8d5f46', 1.4);
  /* cheek and jaw drawn with the edge of the brush */
  line(g, 'M8 40 C2 60 0 78 4 98 M-6 104 C4 128 22 142 44 148 M60 22 C52 34 42 40 34 42', skin[0], 5, .85);
  line(g, 'M22 22 C34 28 46 26 56 18', skin[0], 3.5, .8);
  /* ear */
  cel(g, P('M-34-8 C-50-20-62-2-54 16 C-50 30-40 38-34 32 C-28 22-24 4-34-8 Z'), '', L, 3, 14, skin);
  line(g, 'M-38 0 C-48 4-46 18-38 22', skin[0], 3.5);
  cel(g, P('M-42 34 a7 7 0 1 0 .1 0 Z'), C.sarson, L, 2, 7);
  /* the eye under a hard brow */
  g.fillStyle = C.bone; g.fill(P('M28 2 C38-10 52-10 62-2 C56 8 40 12 28 2 Z'));
  g.fillStyle = dark; g.beginPath(); g.arc(53, -1.5, 6.6, 0, TAU); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.arc(55.5, -4, 1.8, 0, TAU); g.fill();
  line(g, 'M24 3 C36-12 54-12 65-2', dark, 4.5);
  g.fillStyle = dark; g.fill(P('M6-24 C24-38 50-30 74-8 C70-2 66-2 60-6 C44-18 26-20 8-12 C4-16 4-20 6-24 Z'));
  line(g, 'M66-20 C70-24 70-28 68-34', skin[0], 3.5);
  /* the moustache, swept up at the end */
  g.fillStyle = dark; g.fill(P('M88 50 C72 44 54 46 38 56 C18 68-2 66-18 48 C-26 38-24 26-14 26 C-20 34-14 44-2 46 C14 48 26 40 42 38 C60 36 78 40 90 47 Z'));
  line(g, 'M78 47 C60 42 42 46 26 54 C12 60-2 58-10 50', '#7a3a1c', 1.8, .9);
  /* the turban: wound cloth, fan and all */
  cel(g, P('M-24-150 C-34-196-8-222 34-226 C24-206 34-196 48-198 C36-182 40-166 34-150 Z'), C.lal, L, 6, 24);
  line(g, 'M-10-156 C-10-184 6-204 26-216 M12-154 C16-174 24-186 36-192', '#6d0d0a', 3, .9);
  cel(g, P('M82-40 C100-70 92-112 58-138 C20-164-46-164-86-132 C-122-100-124-48-94-10 C-84 6-66 10-58 2 C-50-24-20-36 22-34 C46-32 66-34 82-40 Z'), C.lal, L, 12, 66);
  for (const d of ['M80-46 C40-66-20-70-98-22', 'M88-66 C40-96-30-98-112-52', 'M86-92 C44-122-30-126-106-90', 'M66-126 C30-140-20-142-70-132', 'M20-36 C-20-44-60-30-80-2']) line(g, d, '#6d0d0a', 4, .85);
  for (const d of ['M86-58 C60-74 30-80 0-80', 'M86-82 C64-100 40-108 10-110', 'M74-114 C56-128 34-134 14-134']) line(g, d, '#ff7a4a', 3.2, .8);
}
/* The man being shouted at: a small black shape far off in the crop, facing the noise. Feet at 0,0, about 1.9 units tall. */
function farRival(g: G, s: number) {
  g.save(); g.scale(s, s); g.fillStyle = C.ink;
  g.fill(P('M-.24 0 L-.17-.82 C-.3-1.1-.28-1.42-.13-1.5 L.12-1.5 C.28-1.42 .3-1.1 .18-.82 L.26 0 L.06 0 L.02-.4 L-.05 0 Z'));
  g.beginPath(); g.ellipse(-.02, -1.64, .11, .14, 0, 0, TAU); g.fill();
  line(g, 'M.2-1.4 C.36-1.2 .38-1 .36-.86 M-.16-1.4 C-.34-1.2-.36-1.1-.4-1', C.ink, .1);
  line(g, 'M-.4 0 L-.4-1.95', C.ink, .05); g.fill(P('M-.42-1.5 C-.66-1.56-.72-1.86-.44-2.02 Z'));
  g.fillStyle = C.mor; g.beginPath(); g.ellipse(0, -1.77, .19, .12, -.1, 0, TAU); g.fill(); g.fill(P('M.12-1.8 C.34-1.84 .42-1.7 .56-1.72 C.46-1.58 .3-1.62 .14-1.7 Z'));
  g.restore();
}
/* A gandasa standing on its butt, blade up. x,y is the head of the shaft. */
function gandasa(g: G, len: number, s: number) {
  const L: Vec2 = [.8, -.6];
  cel(g, P(`M${-4 * s} ${-14 * s} L${4 * s} ${-14 * s} L${5 * s} ${len} L${-5 * s} ${len} Z`), '#6b3c1c', L, 2 * s, 5 * s, ['#331708', '#7a441e', '#d98a3a']);
  cel(g, P(`M${3 * s} ${62 * s} L${26 * s} ${58 * s} C${60 * s} ${34 * s} ${56 * s} ${-8 * s} ${14 * s} ${-26 * s} L${2 * s} ${-14 * s} Z`), '#cfd4d0', L, 4 * s, 20 * s, ['#5d6a70', '#c3cbc8', '#fffaf0']);
  line(g, `M${27 * s} ${55 * s} C${56 * s} ${34 * s} ${53 * s} ${-6 * s} ${15 * s} ${-23 * s}`, '#ffffff', 2.2 * s);
  for (const y of [-8, 24, 58]) line(g, `M${-6 * s} ${y * s} L${7 * s} ${y * s}`, C.sarson, 4 * s);
}

/** The title poster, 640 x 360, painted into g (already scaled). `name` and `sub` are the lettering in the chosen language. */
export function titlePoster(g: G, W: number, H: number) {
  burst(g, 176, 196, 640, 22, '#8f110d', C.lal, .1);
  puff(g, 176, 170, 250, '#f0b51f', .95);
  /* the field along the bottom, dabbed on */
  const r = rng(31);
  for (let i = 0; i < 9; i++) brush(g, curve([-20, 336 + i * 4], [300, 322 + i * 4 + r() * 8], [670, 334 + i * 4], 30), 16, i < 3 ? '#2a1208' : i % 2 ? '#a85a10' : '#5a2c0c', 90 + i);
  for (let i = 0; i < 420; i++) { g.fillStyle = ['#f0b51f', '#ffd75a', '#d98a1a'][i % 3]; g.globalAlpha = .9; g.beginPath(); g.ellipse(r() * W, 326 + r() * r() * 34, 1.2 + r() * 2.6, .8 + r() * 1.5, r() * 3, 0, TAU); g.fill(); } g.globalAlpha = 1;
  g.save(); g.translate(346, 334); farRival(g, 41); g.restore();
  brush(g, curve([-30, 300], [150, 250], [330, 14], 44), 62, C.bone, 12);
  g.save(); g.translate(300, 40); g.rotate(16 * DEG); gandasa(g, 380, 1.12); g.restore();
  g.save(); g.translate(150, 180); g.scale(.95, .95); shoutingHead(g); g.restore();
}
/** Frame, wear and fold marks, drawn over the lettering so it belongs to the sheet. */
export function posterWear(g: G, W: number, H: number) {
  scallop(g, W, 0, C.sarson, false); scallop(g, W, H, C.sarson, true);
  g.fillStyle = C.ink; g.fillRect(0, 0, 6, H); g.fillRect(W - 6, 0, 6, H);
  for (const x of [213, 427]) { const gr = g.createLinearGradient(x - 3, 0, x + 3, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.45, 'rgba(0,0,0,.22)'); gr.addColorStop(.55, 'rgba(255,240,210,.2)'); gr.addColorStop(1, 'rgba(255,240,210,0)'); g.fillStyle = gr; g.fillRect(x - 3, 0, 6, H); }
  { const gr = g.createLinearGradient(0, 177, 0, 183); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(.45, 'rgba(0,0,0,.2)'); gr.addColorStop(.55, 'rgba(255,240,210,.18)'); gr.addColorStop(1, 'rgba(255,240,210,0)'); g.fillStyle = gr; g.fillRect(0, 177, W, 6); }
  const vg = g.createRadialGradient(W / 2, H / 2, 190, W / 2, H / 2, 400); vg.addColorStop(0, 'rgba(14,6,4,0)'); vg.addColorStop(1, 'rgba(14,6,4,.55)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  grain(g, W, H, 3, 2600);
}

export function canvas(w: number, h: number, scale: number, draw: (g: G) => void): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = Math.round(w * scale); c.height = Math.round(h * scale);
  const g = c.getContext('2d')!; g.scale(scale, scale); draw(g); return c;
}
/** Painted pieces used as CSS backgrounds, so menus are brushwork rather than boxes. */
export function pieces(): Record<'stroke' | 'panel' | 'paper', string> {
  const url = (w: number, h: number, k: number, d: (g: G) => void) => `url(${canvas(w, h, k, d).toDataURL('image/png')})`;
  return {
    stroke: url(320, 30, 2, g => { brush(g, curve([-6, 17], [160, 11], [322, 16], 40), 30, '#6d0d0a', 4, .44); brush(g, curve([2, 14], [150, 12], [312, 14], 40), 24, C.lal, 8, .42); }),
    panel: url(320, 320, 2, g => {
      const r = rng(5);
      for (let i = 0; i < 22; i++) { const y = 10 + i * 14.4; brush(g, curve([4 + r() * 8, y], [160, y + r() * 6 - 3], [316 - r() * 9, y + r() * 4 - 2], 24), 30, i % 5 === 2 ? '#1f1915' : C.kohl, 40 + i, .5); }
      grain(g, 320, 320, 2, 500, .5);
    }),
    paper: url(400, 320, 2, g => {
      g.fillStyle = '#eadcbd'; const r = rng(9); g.beginPath();
      const edge = (x0: number, y0: number, x1: number, y1: number) => { for (let i = 0; i < 40; i++) { const k = i / 40; g.lineTo(x0 + (x1 - x0) * k + (r() - .5) * 2.4, y0 + (y1 - y0) * k + (r() - .5) * 2.4); } };
      edge(4, 4, 396, 4); edge(396, 4, 396, 316); edge(396, 316, 4, 316); edge(4, 316, 4, 4); g.closePath(); g.fill(); g.clip();
      for (let i = 0; i < 7; i++) { const x = r() * 400, y = r() * 320, R = 40 + r() * 90, gr = g.createRadialGradient(x, y, R * .3, x, y, R); gr.addColorStop(0, 'rgba(150,100,50,.10)'); gr.addColorStop(.7, 'rgba(150,100,50,.12)'); gr.addColorStop(1, 'rgba(150,100,50,0)'); g.fillStyle = gr; g.fillRect(0, 0, 400, 320); }
      grain(g, 400, 320, 12, 2600, .7);
    }),
  };
}
