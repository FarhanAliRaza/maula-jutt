import type { Vec2 } from '../core/contracts';
import { clamp, lerp, rng, smooth, TAU } from '../core/math';
import { C, type G, hatch, liner, quad } from './paint';

/* The big painted faces: the eyes of the stare, the shout, the giant heads of the hoardings. Seen from the front, in
   flat planes with thick black drawing on top. The unit is a hundredth of a face: eyes sit at x = -60 and 60, y = 0,
   the chin near y = 215, the turban from y = -40 up. Drawn with the light on the right; `side: -1` mirrors it. */
export interface FaceTones { dark: string; mid: string; light: string; hot: string; turban: readonly [string, string, string]; hair: string; iris: string; white: string }
export interface FaceOpts {
  who: 'hero' | 'rival';
  tones: FaceTones;
  side: 1 | -1;              // where the light comes from
  gaze: number;              // -1 his picture-left .. 1 picture-right
  lids: number;              // 1 is a hard stare, .6 narrowed, 1.7 startled
  brow: number;              // 0 level .. 1 driven down in anger, negative for shock
  mouth?: number;            // 0 shut .. 1 roaring
  pupil?: number;            // 1 normal, less for shock
  wind?: number; time?: number;
}
const near = (d: string, f: (x: number, y: number) => Vec2) => { let half: string | null = null; return new Path2D(d.replace(/-?\d+(?:\.\d+)?/g, n => { if (half === null) { half = n; return ''; } const [x, y] = f(+half, +n); half = null; return `${x.toFixed(2)} ${y.toFixed(2)}`; })); };

const HEAD = 'M-126 -110 C-137 -40 -135 10 -129 40 C-123 90 -110 130 -86 165 C-62 200 -30 215 0 216 C30 215 62 200 86 165 C110 130 123 90 129 40 C135 10 137 -40 126 -100 Z';
const SHADE = 'M-10 -100 C-22 -66 -30 -40 -16 -10 C-19 20 -25 44 -34 60 C-24 80 -12 86 0 88 C-14 102 -40 106 -58 98 C-64 122 -56 150 -42 172 C-26 198 -10 212 0 216 C-40 214 -62 200 -86 165 C-110 130 -123 90 -129 40 C-135 10 -137 -40 -126 -100 Z';
const FARCHEEK = 'M-98 36 C-82 27 -58 30 -47 44 C-52 66 -70 80 -84 74 C-95 64 -100 48 -98 36 Z';
const LIGHTS = ['M18 -100 C10 -70 24 -53 46 -50 C72 -49 98 -54 116 -66 L122 -100 Z', 'M54 38 C80 26 106 19 122 12 C123 44 117 68 105 90 C90 86 68 66 54 38 Z', 'M-3 -20 C4 0 8 28 13 50 C20 59 15 71 6 71 C0 66 1 58 -2 48 C-6 20 -9 -4 -3 -20 Z'];
const CHIN = 'M4 166 C20 158 44 160 54 170 C46 192 24 206 4 206 C-4 194 -4 178 4 166 Z';
const RIM = 'M124 -70 C132 -22 133 10 127 40 C121 88 108 128 82 167 C98 128 109 92 114 52 C120 12 121 -26 115 -66 Z';
const SOCKET = 'M16 -12 C32 -38 80 -42 104 -16 C108 8 90 28 62 30 C40 29 20 14 16 -12 Z';
const NOSE = 'M-32 62 C-25 51 -16 57 -12 66 C-4 75 8 75 14 66 C20 55 29 53 34 62 C35 73 27 81 14 79 C6 87 -6 87 -12 79 C-24 83 -35 75 -32 62 Z';
const STACHE = { hero: 'M0 91 C18 79 46 86 70 96 C94 105 112 94 122 68 C126 54 116 44 106 50 C116 36 134 48 133 70 C130 112 94 138 60 128 C34 122 14 112 0 109 Z', rival: 'M0 90 C22 78 52 86 74 104 C88 118 92 140 90 160 C80 142 66 130 48 126 C28 122 12 114 0 110 Z' };
const BEARD = 'M-131 14 C-126 62 -112 92 -84 102 C-56 92 -28 88 0 96 C28 88 56 92 84 102 C112 92 126 62 131 14 C140 92 124 176 88 222 C58 258 26 274 0 276 C-26 274 -58 258 -88 222 C-124 176 -140 92 -131 14 Z';
const TURBAN = 'M-136 -18 C-164 -34 -180 -74 -168 -108 C-172 -152 -146 -190 -112 -208 C-86 -238 -30 -252 10 -246 C60 -256 108 -232 126 -202 C162 -180 178 -138 168 -104 C180 -70 162 -32 136 -18 C104 -42 48 -60 4 -88 C-38 -60 -102 -42 -136 -18 Z';
const FOLDS: readonly [Vec2, Vec2, Vec2, number][] = [      // from, control, to, width of the band: right side first, the left wraps over it
  [[142, -28], [78, -50], [12, -88], 20], [[172, -70], [112, -80], [38, -128], 26], [[172, -112], [128, -122], [62, -176], 24], [[150, -166], [122, -176], [76, -220], 20],
  [[-142, -28], [-60, -56], [22, -100], 22], [[-174, -68], [-72, -94], [48, -146], 28], [[-170, -112], [-84, -132], [66, -190], 28], [[-150, -162], [-84, -176], [74, -232], 24], [[-112, -204], [-60, -216], [40, -246], 18],
];

/** Everything about one eye that depends on how open it is, in the coordinates of the right-hand eye. */
function eyeShape(lids: number, brow: number) {
  const up = 20 * lids, lo = 11 * Math.min(1.25, .55 + lids * .45), cut = clamp(brow, 0, 1) * 9;       // anger lowers the inner half of the lid
  const inn: Vec2 = [26, 9], out: Vec2 = [96, 0], a: Vec2 = [40, 9 - up * 1.05 + cut], b: Vec2 = [72, 1 - up * 1.35 + cut * .35], c: Vec2 = [82, 4 + lo * 1.1], d: Vec2 = [46, 11 + lo];
  const p = new Path2D(); p.moveTo(...inn); p.bezierCurveTo(...a, ...b, ...out); p.bezierCurveTo(...c, ...d, ...inn); p.closePath();
  const bez = (p0: Vec2, p1: Vec2, p2: Vec2, p3: Vec2, n = 14): Vec2[] => Array.from({ length: n + 1 }, (_, i) => { const t = i / n, u = 1 - t; return [0, 1].map(j => u * u * u * p0[j] + 3 * u * u * t * p1[j] + 3 * u * t * t * p2[j] + t * t * t * p3[j]) as Vec2; });
  return { p, top: bez(inn, a, b, out), low: bez(out, c, d, inn), mid: [61, (9 - up * .95 + cut * .6 + 9 + lo) / 2] as Vec2 };
}

export function face(g: G, x: number, y: number, s: number, o: FaceOpts) {
  const T = o.tones, open = clamp(o.mouth ?? 0, 0, 1), rival = o.who === 'rival', gaze = o.gaze * o.side, wind = o.wind ?? .6, time = o.time ?? 0;
  const jaw = (px: number, py: number): Vec2 => [px * (1 + open * .02 * smooth(60, 160, py)), py + open * 46 * smooth(88, 170, py)], at = (d: string) => near(d, jaw);
  const lift = (px: number, py: number): Vec2 => [px * (1 + open * .1), py - open * 7];                    // the moustache rides up with the lip
  const both = (f: (m: 1 | -1) => void) => { for (const m of [-1, 1] as const) { g.save(); g.scale(m, 1); f(m); g.restore(); } };
  const fill = (p: Path2D, col: string, a = 1) => { g.globalAlpha = a; g.fillStyle = col; g.fill(p); g.globalAlpha = 1; };
  const contour = (p: Path2D, w: number) => { g.strokeStyle = C.ink; g.lineWidth = w; g.lineJoin = 'round'; g.stroke(p); };
  g.save(); g.translate(x, y); g.scale(s * o.side, s); g.lineCap = 'round';

  if (!rival) {                                                                       // the loose end of the hero's turban flies behind
    const w = Math.sin(time * 5) * 10 * wind, tail = new Path2D(); tail.moveTo(-120, -120); tail.bezierCurveTo(-210, -150 + w, -250, -70 - w, -330, -96 + w * 1.6); tail.lineTo(-322, -28 + w); tail.bezierCurveTo(-250, 4 - w, -200, -60 + w, -130, -40); tail.closePath();
    fill(tail, T.turban[1]); contour(tail, 5); liner(g, quad([-140, -92], [-230, -90 + w], [-318, -62 + w], 12), 5, T.turban[2]); liner(g, quad([-150, -112], [-226, -112 + w], [-300, -84 + w], 12), 4, T.turban[0]);
  } else {                                                                            // the rival's crest: the starched fan of a landowner
    const fan = new Path2D(); fan.moveTo(-34, -214); fan.lineTo(-86, -330); fan.lineTo(-52, -322); fan.lineTo(-34, -352); fan.lineTo(-8, -330); fan.lineTo(18, -356); fan.lineTo(38, -326); fan.lineTo(70, -334); fan.lineTo(36, -214); fan.closePath();
    fill(fan, T.turban[1]); contour(fan, 6); for (const [i, a] of [-60, -34, -8, 16, 42].entries()) liner(g, quad([a * .4, -222], [a * .7, -270], [a, -326], 8), 5, T.turban[i % 2 ? 0 : 2]);
  }
  for (const m of [-1, 1]) { const e = new Path2D(); e.ellipse(m * 134, 16, 15, 30, m * .16, 0, TAU); fill(e, m < 0 ? T.dark : T.mid); contour(e, 5); if (!rival) { g.strokeStyle = C.ink; g.lineWidth = 6.5; g.beginPath(); g.arc(m * 138, 56, 11, 0, TAU); g.stroke(); g.strokeStyle = C.sarson; g.lineWidth = 3.4; g.stroke(); } }

  const head = at(HEAD); fill(head, T.mid); g.save(); g.clip(head);
  fill(at(SHADE), T.dark); fill(at(FARCHEEK), T.mid, .8);
  for (const d of LIGHTS) fill(at(d), T.light); if (!rival) fill(at(CHIN), T.light, .9);
  fill(at(RIM), T.hot);
  hatch(g, -126, -60, 110, 260, 1.9, 46, T.mid, 3, 34, 2); hatch(g, 10, -60, 110, 250, 1.2, 46, T.light, 4, 30, 1.8); hatch(g, 30, -20, 96, 210, 1.3, 40, T.dark, 5, 24, 1.3); hatch(g, 60, -56, 66, 160, 1.4, 14, T.hot, 6, 22, 1.4);
  both(m => { fill(new Path2D(SOCKET), T.dark, m > 0 ? .78 : 1); });
  if (!rival) { hatch(g, -96, 120 + open * 30, 192, 90, 1.5, 150, T.hair, 12, 6, 1.1); }          // three days of stubble
  g.restore(); contour(head, 7);

  // eyes
  const lids = o.lids, E = eyeShape(lids, o.brow), pr = clamp(o.pupil ?? 1, .3, 1.4);
  both(m => {
    const lit = m > 0; g.save(); g.clip(E.p); fill(E.p, T.white); g.fillStyle = T.dark; g.globalAlpha = lit ? .3 : .55; g.fillRect(20, -40, lit ? 22 : 80, 80);
    g.globalAlpha = .9; g.fillStyle = '#a8261c'; g.beginPath(); g.ellipse(29, 9, 6, 4, 0, 0, TAU); g.fill(); g.globalAlpha = 1;
    g.strokeStyle = 'rgba(168,38,28,.55)'; g.lineWidth = .9; g.beginPath(); for (const [a, b, c, d, e, f] of [[32, 8, 38, 4, 45, 6], [94, 1, 87, 3, 82, 0], [33, 11, 40, 11, 44, 14]]) { g.moveTo(a, b); g.quadraticCurveTo(c, d, e, f); } g.stroke();
    const ix = E.mid[0] + gaze * m * 13, iy = E.mid[1] - 1.5;
    g.fillStyle = C.ink; g.beginPath(); g.arc(ix, iy, 17, 0, TAU); g.fill(); g.fillStyle = T.iris; g.beginPath(); g.arc(ix, iy, 14.2, 0, TAU); g.fill();
    g.strokeStyle = C.ink; g.lineWidth = 1; g.beginPath(); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; g.moveTo(ix + Math.cos(a) * 9, iy + Math.sin(a) * 9); g.lineTo(ix + Math.cos(a) * 14, iy + Math.sin(a) * 14); } g.stroke();
    g.fillStyle = C.ink; g.beginPath(); g.arc(ix, iy, 8.6 * pr, 0, TAU); g.fill();
    g.fillStyle = 'rgba(0,0,0,.34)'; g.beginPath(); E.top.forEach((p, i) => (i ? g.lineTo(p[0], p[1] + 7) : g.moveTo(p[0], p[1] + 7))); g.lineTo(100, -60); g.lineTo(20, -60); g.fill();
    g.fillStyle = T.hot; g.beginPath(); g.ellipse(ix + 5.5 * m, iy - 6, 4.2, 3.4, .4, 0, TAU); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(ix + 5.5 * m, iy - 6.3, 1.9, 0, TAU); g.fill();
    g.restore();
    const lid: Vec2[] = E.top.map(([a, b]) => [a, b - 1.5]); lid.push([104, -4]); liner(g, lid, 9.5, C.ink, .35);          // kohl: heavy above, a wing at the corner
    liner(g, E.low, 5, C.ink, .3); liner(g, E.top.map(([a, b], i) => [a + 2, b - 9 - Math.sin(i / 14 * Math.PI) * 2] as Vec2), 3, C.ink, .1);
    liner(g, quad([32, 24 + lids * 3], [58, 38 + lids * 3], [92, 22 + lids * 2], 12), 3.4, C.ink, .1); liner(g, quad([30, 34 + lids * 3], [44, 50], [66, 52], 10), 2.6, C.ink, .1);
    for (const [k, a] of [[0, -8], [1, 0], [2, 9]]) liner(g, quad([106, 2 + a], [114, 0 + a * 1.4], [122, -5 + a * 2.1 + k], 6), 2, C.ink, .1);
  });

  // brows: a slab of black with hairs out of its top edge
  const drop = o.brow * 15, up = o.brow < 0 ? -o.brow * 26 : 0;
  both(m => {
    const iy = -20 + drop - up, my = -41 + drop * .25 - up * 1.15, oy = -28 - up * .7, w = rival ? 1.2 : 1;
    const b = new Path2D(); b.moveTo(11, iy + 8 * w); b.quadraticCurveTo(8, iy - 6 * w, 20, iy - 9 * w); b.quadraticCurveTo(62, my - 11 * w, 120, oy - 3); b.quadraticCurveTo(84, my + 9, 62, my + 11 * w); b.quadraticCurveTo(36, iy + 5 * w, 11, iy + 8 * w); b.closePath();
    const r = rng(rival ? 31 : 21); fill(b, T.hair); g.strokeStyle = T.hair; g.lineWidth = 2.2; g.beginPath();
    for (let i = 0; i < 22; i++) { const t = i / 21, u = 1 - t, bx = u * u * 14 + 2 * u * t * 62 + t * t * 116, by = u * u * (iy - 4) + 2 * u * t * (my - 7) + t * t * (oy - 1); g.moveTo(bx, by); g.lineTo(bx + 5 + r() * 9, by - 5 - r() * 6 * (1 - t * .5)); } g.stroke();
    g.strokeStyle = T.light; g.globalAlpha = m > 0 ? .5 : .2; g.lineWidth = 1.4; g.beginPath(); for (let i = 0; i < 9; i++) { const t = .12 + i / 11, u = 1 - t, bx = u * u * 14 + 2 * u * t * 62 + t * t * 116, by = u * u * iy + 2 * u * t * my + t * t * oy; g.moveTo(bx - 4, by + 3); g.lineTo(bx + 7, by - 4); } g.stroke(); g.globalAlpha = 1;
    if (o.brow > 0) liner(g, quad([7, -40 + drop * .4], [11, -24 + drop * .5], [5, -8 + drop * .3], 8), 3.6 * clamp(o.brow + .3, 0, 1), C.ink, .1);
  });
  if (o.brow > 0) { liner(g, quad([-14, 4], [0, 10], [14, 4], 8), 3, C.ink, .1); liner(g, quad([-11, 13], [0, 17], [11, 13], 8), 2.2, C.ink, .1); }
  if (o.brow < 0) for (const k of [0, 1]) liner(g, quad([-70, -58 - k * 9], [0, -66 - k * 10], [70, -58 - k * 9], 12), 3, C.ink, .1);
  if (rival) { liner(g, [[82, -62], [79, -46], [74, -30], [73, -14]], 8, T.light, .15); liner(g, [[74, 30], [70, 44], [71, 62]], 7, T.light, .1); liner(g, [[86, -60], [83, -47], [78, -30]], 2.4, C.ink, .1); }   // an old cut through the brow

  // nose
  fill(new Path2D(NOSE), T.dark); for (const m of [-1, 1]) { g.fillStyle = C.ink; g.beginPath(); g.ellipse(m * 15, 73, 8.5, 5, m * -.35, 0, TAU); g.fill(); liner(g, quad([m * 24, 50], [m * 38, 58], [m * 32, 76], 8), 4, C.ink, .15); liner(g, quad([m * 38, 66], [m * 62, 82], [m * 72, 110 + open * 16], 10), 4 + open * 2, C.ink, .1); }
  liner(g, quad([-13, -4], [-20, 26], [-26, 48], 8), 3, C.ink, .1);

  // mouth
  if (rival) { const b = at(BEARD); fill(b, T.hair); g.save(); g.clip(b); hatch(g, -130, 60, 260, 230, 1.57, 120, T.dark, 14, 44, 2.6); hatch(g, 30, 60, 100, 200, 1.35, 34, T.light, 15, 30, 1.5); g.restore(); jag(g, at, T.hair); }
  if (open > .05) {
    const o1 = open, M = (px: number, py: number): Vec2 => [px, 118 + (py - 118) * o1];
    const hole = near('M-50 116 C-32 98 32 98 50 116 C64 146 50 200 24 216 C8 224 -8 224 -24 216 C-50 200 -64 146 -50 116 Z', M); fill(hole, '#22060a'); g.save(); g.clip(hole);
    fill(near('M-30 214 C-26 178 26 178 30 214 Z', M), '#b3322a'); fill(near('M-46 100 L46 100 C44 128 34 134 26 134 C10 128 -10 128 -26 134 C-34 134 -44 128 -46 100 Z', M), T.white); fill(near('M-30 222 C-20 200 20 200 30 222 Z', M), T.white);
    g.strokeStyle = 'rgba(60,20,16,.7)'; g.lineWidth = 1.8; g.beginPath(); for (const a of [-34, -22, -10, 0, 10, 22, 34]) { g.moveTo(a, 100); g.lineTo(a * .96, 134); } g.stroke(); g.restore(); contour(hole, 6);
  } else { liner(g, quad([-36, 126], [0, 119], [36, 126], 12), 5, C.ink, .2); if (!rival) { const l = new Path2D('M-20 132 C-8 128 14 128 26 131 C18 143 -8 144 -20 132 Z'); fill(l, '#a63c28'); liner(g, quad([-18, 148], [2, 153], [22, 147], 8), 3, C.ink, .1); } }
  both(m => { const p = near(STACHE[o.who], lift); fill(p, T.hair); contour(p, 2); g.save(); g.clip(p); hatch(g, 4, 80, 120, 50, .35, 26, m > 0 ? T.light : T.dark, 17, 26, 1.5); g.restore(); });

  // turban
  const t = new Path2D(TURBAN); fill(t, T.turban[1]); g.save(); g.clip(t);
  for (const [a, c, b, w] of FOLDS) { const q = quad(a, c, b, 18); liner(g, q.map(([px, py]) => [px, py + w * .32] as Vec2), w * .55, T.turban[0], .12); liner(g, q.map(([px, py]) => [px, py - w * .28] as Vec2), w * .34, T.turban[2], .05); liner(g, q, 4.4, C.ink, .4); }
  g.fillStyle = T.turban[0]; g.globalAlpha = .55; g.beginPath(); g.moveTo(-170, 0); g.lineTo(-170, -240); g.lineTo(-96, -230); g.quadraticCurveTo(-138, -110, -112, 0); g.fill(); g.globalAlpha = 1;
  liner(g, quad([150, -36], [172, -150], [96, -220], 16), 10, T.hot, .2); hatch(g, -150, -236, 300, 210, -.7, 70, T.turban[2], 19, 34, 1.3); hatch(g, -150, -200, 300, 190, -.7, 60, T.turban[0], 20, 34, 1.5);
  g.restore(); contour(t, 7);
  g.save(); g.globalAlpha = .55; g.clip(head); liner(g, [...quad([-140, -18], [-60, -36], [4, -82], 10), ...quad([10, -80], [70, -36], [140, -18], 10)], 17, C.ink, .8); g.restore();       // the turban's shadow on the brow
  g.restore();
}
/** Broken edge for the beard. */
function jag(g: G, at: (d: string) => Path2D, col: string) {
  const r = rng(8); let d = ''; for (let i = 0; i < 26; i++) { const a = lerp(.06, .94, i / 25) * Math.PI, x = Math.cos(a) * 118, y = 90 + Math.sin(a) * 178; d += `M${(x * .94 - 5).toFixed(1)} ${(y * .97).toFixed(1)} L${(x * 1.03 + (r() - .5) * 8).toFixed(1)} ${(y + 6 + r() * 14).toFixed(1)} L${(x * .94 + 6).toFixed(1)} ${(y * .97).toFixed(1)} Z `; }
  g.fillStyle = col; g.fill(at(d));
}
