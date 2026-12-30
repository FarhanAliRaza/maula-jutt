import type { DrawFigure, Vec2 } from '../core/contracts';
import { TAU, clamp, hexMix, lerp, shade } from '../core/math';
import { CLOTH, type Drape } from './cloth';
import { begin, capsule, dropPts, lineTo, moveTo, polygon, pt, quadTo, strokePts, trace } from './pen';
import { DRUM_TILT, drumCentre, stickEnd, type Skel } from './skeleton';

/* The painted man: cloth, skin and steel, each shape in three flat tones. Ported from the look test on the plan page.
   The same outlines in one colour are the ink figure, so a silhouette always matches the man it belongs to. */

type Tone = [string, string, string];           // shadow, body, light
const SARSON = '#f0b51f', BONE = '#f0e6d2';
const isHex = (c: string) => /^#[0-9a-f]{6}$/i.test(c);
const tones = new Map<string, Map<string, Tone>>(), dims = new Map<Tone, Tone>(), mixes = new Map<string, Map<number, string>>();
function tone(c: string, rim: string): Tone {
  let m = tones.get(rim); if (!m) tones.set(rim, m = new Map());
  let t = m.get(c); if (!t) m.set(c, t = isHex(c) ? [shade(c, -.34), c, isHex(rim) ? hexMix(c, rim, .4) : shade(c, .25)] : [c, c, c]);
  return t;
}
/* The arenas give skin as the near-black of a man against the sun, which leaves him without a face. Dark skins are
   lifted to a warm brown that keeps a trace of the arena's own tint; a skin that is already warm (the posters) is left. */
const FLESH: [string, string, string] = ['#5a2b1e', '#a05c38', '#e09a62'], FLESH_HEAVY: [string, string, string] = ['#4e261d', '#8a4c32', '#cf8655'];
const fleshes = new Map<string, Map<string, Tone>>(), heavyFleshes = new Map<string, Map<string, Tone>>();
const hex6 = (a: string, c: string, t: number) => { const p = parseInt(a.slice(1), 16), q = parseInt(c.slice(1), 16); let n = 0; for (let i = 16; i >= 0; i -= 8) n = n * 256 + Math.round(lerp((p >> i) & 255, (q >> i) & 255, t)); return '#' + n.toString(16).padStart(6, '0'); };
function flesh(c: string, rim: string, heavy: boolean): Tone {
  const cache = heavy ? heavyFleshes : fleshes; let m = cache.get(rim); if (!m) cache.set(rim, m = new Map());
  let t = m.get(c);
  if (!t) {
    const n = isHex(c) ? parseInt(c.slice(1), 16) : 0xffffff, lum = ((n >> 16) * .3 + ((n >> 8) & 255) * .59 + (n & 255) * .11) / 255, F = heavy ? FLESH_HEAVY : FLESH;
    m.set(c, t = lum > .25 ? tone(c, rim) : [hex6(F[0], c, .15), hex6(F[1], c, .12), isHex(rim) ? hex6(F[2], rim, .35) : F[2]]);
  }
  return t;
}
const dim = (t: Tone): Tone => { let d = dims.get(t); if (!d) dims.set(t, d = [t[0], t[0], t[1]]); return d; };
const dark = (c: string, k: number): string => { let m = mixes.get(c); if (!m) mixes.set(c, m = new Map()); let r = m.get(k); if (r == null) m.set(k, r = isHex(c) ? shade(c, k) : c); return r; };

/* Set once per figure and read by the small helpers below, so they need no closures. */
let G: CanvasRenderingContext2D, J: Skel, s = 1, b = 1, f = 1, Lx = 0, Ly = 0, flat = '';
const v = (): Vec2 => [0, 0];
const lerpTo = (o: Vec2, p: Vec2, q: Vec2, t: number): Vec2 => { o[0] = lerp(p[0], q[0], t); o[1] = lerp(p[1], q[1], t); return o; };

/** Fill the outline in the pen: the light tone hugs the edge that faces the light, the shadow fills the far side. */
function cel(t: Tone, d2: number, d3: number): void {
  trace(G, 0, 0);
  if (flat) { G.fillStyle = flat; G.fill(); return; }
  G.fillStyle = t[2]; G.fill(); G.save(); G.clip();
  trace(G, -Lx * d2, -Ly * d2); G.fillStyle = t[1]; G.fill();
  trace(G, -Lx * d3, -Ly * d3); G.fillStyle = t[0]; G.fill(); G.restore();
}
const line = (c: string, w: number, al = 1) => { if (flat) dropPts(); else strokePts(G, c, w * s, al); };
/** Lines that are part of the silhouette: drawn in ink too. */
const stroke = (c: string, w: number) => strokePts(G, flat || c, w * s, 1);
/** cel() for a round bar. A thinner bar pushed toward the far side touches the edge there and leaves the band bare on
    the lit side, all inside the first one: the same look without a clip, and clips are most of what a figure costs. */
function bar(a: Vec2, c: Vec2, ra: number, rb: number, t: Tone, d2: number, d3: number): void {
  capsule(a, c, ra, rb); trace(G, 0, 0); G.fillStyle = flat || t[2]; G.fill(); if (flat) return;
  const e2 = Math.min(d2 / 2, ra * .8, rb * .8), e3 = Math.min(d3 / 2, ra * .8, rb * .8);
  capsule(a, c, ra - e2, rb - e2); trace(G, -Lx * e2, -Ly * e2); G.fillStyle = t[1]; G.fill();
  capsule(a, c, ra - e3, rb - e3); trace(G, -Lx * e3, -Ly * e3); G.fillStyle = t[0]; G.fill();
}
const limb = (a: Vec2, c: Vec2, wa: number, wb: number, t: Tone) => bar(a, c, wa * s * b, wb * s * b, t, Math.min(wa, wb) * s * b * .55, Math.max(wa, wb) * s * b * 1.15);
const DOT = v();
const ball = (p: Vec2, r: number, t: Tone, d2: number, d3: number) => { DOT[0] = p[0] + .001; DOT[1] = p[1]; bar(p, DOT, r, r, t, d2, d3); };
const fist = (p: Vec2, t: Tone) => ball(p, .056 * s * b, t, .02 * s, .07 * s);

/* Points measured on the body: a metres toward the chest side, c metres up the back (at) or up the skull (hp). */
const at = (p: Vec2, a: number, c: number) => pt(p[0] + (-J.spine[1] * f * a * b + J.spine[0] * c) * s, p[1] + (J.spine[0] * f * a * b + J.spine[1] * c) * s);
const atv = (o: Vec2, p: Vec2, a: number, c: number): Vec2 => { o[0] = p[0] + (-J.spine[1] * f * a * b + J.spine[0] * c) * s; o[1] = p[1] + (J.spine[0] * f * a * b + J.spine[1] * c) * s; return o; };
let big = 1;
const hpv = (o: Vec2, a: number, c: number): Vec2 => { a *= big; c *= big; o[0] = J.head[0] + (-J.skull[1] * f * a + J.skull[0] * c) * s; o[1] = J.head[1] + (J.skull[0] * f * a + J.skull[1] * c) * s; return o; };
const HP = v(), hp = (a: number, c: number) => { hpv(HP, a, c); pt(HP[0], HP[1]); };

/** A jutti with its curled toe. Pitch tips it onto the toe. */
function shoe(p: Vec2, pitch: number, t: Tone): void {
  const c = Math.cos(pitch * f) * s, n = Math.sin(pitch * f) * s;
  const X = (x: number, y: number) => p[0] + x * f * c - y * n, Y = (x: number, y: number) => p[1] + x * f * n + y * c;
  begin(); moveTo(X(-.06, -.05), Y(-.06, -.05)); lineTo(X(.05, -.055), Y(.05, -.055)); quadTo(X(.14, -.035), Y(.14, -.035), X(.185, -.095), Y(.185, -.095));
  quadTo(X(.185, 0), Y(.185, 0), X(.10, .006), Y(.10, .006)); lineTo(X(-.065, .006), Y(-.065, .006)); trace(G, 0, 0); G.fillStyle = flat || t[1]; G.fill();      // too small for three tones; the rim does the rest
}

/* Loose cloth is a chain of four links. Each link turns a little further from the way the cloth leaves the body to the
   way wind, weight and movement pull it, with a ripple running down it. */
const LINKS = 4, CX = new Float64Array(LINKS + 1), CY = new Float64Array(LINKS + 1), NX = new Float64Array(LINKS + 1), NY = new Float64Array(LINKS + 1);
function chain(x: number, y: number, ax: number, ay: number, len: number, wind: number, lx: number, ly: number, time: number, seed: number): void {
  const w = Math.min(wind, 1.4) * (.92 + .1 * Math.sin(time * 1.3 + seed));
  const dx = -(.18 + .85 * w) * f + lx * 2.4, dy = 1.05 - .88 * w + ly * 2.2;
  const a0 = Math.atan2(ay, ax); let da = Math.atan2(dy, dx) - a0; da = Math.atan2(Math.sin(da), Math.cos(da));
  CX[0] = x; CY[0] = y; const step = len * s / LINKS, amp = (.14 + .34 * Math.min(wind, 1.5)) * CLOTH.flutter, sp = 4.5 + 3 * wind;
  for (let i = 1; i <= LINKS; i++) {
    const u = i / LINKS, a = a0 + da * Math.min(1, u * 1.25) + Math.sin(time * sp - i * 1.5 + seed) * amp * (.35 + .65 * u);
    CX[i] = CX[i - 1] + Math.cos(a) * step; CY[i] = CY[i - 1] + Math.sin(a) * step;
    if (!J.rot && CY[i] > J.ground - .02 * s) CY[i] = J.ground - .02 * s;       // it lies on the earth when he does
  }
  for (let i = 0; i <= LINKS; i++) { const p = Math.max(0, i - 1), q = Math.min(LINKS, i + 1), ex = CX[q] - CX[p], ey = CY[q] - CY[p], l = Math.hypot(ex, ey) || 1; NX[i] = -ey / l; NY[i] = ex / l; }
}
function ribbon(w0: number, w1: number, t: Tone, d2: number, d3: number): void {
  const W = (i: number) => lerp(w0, w1, i / LINKS) * s, ex = (CX[LINKS] - CX[LINKS - 1]) * .55, ey = (CY[LINKS] - CY[LINKS - 1]) * .55;
  begin(); moveTo(CX[0] + NX[0] * W(0), CY[0] + NY[0] * W(0));
  for (let i = 1; i < LINKS; i++) { const x = CX[i] + NX[i] * W(i), y = CY[i] + NY[i] * W(i), n = i + 1; quadTo(x, y, n === LINKS ? CX[n] + NX[n] * W(n) : (x + CX[n] + NX[n] * W(n)) / 2, n === LINKS ? CY[n] + NY[n] * W(n) : (y + CY[n] + NY[n] * W(n)) / 2); }
  lineTo(CX[LINKS] - NX[LINKS] * W(LINKS) + ex, CY[LINKS] - NY[LINKS] * W(LINKS) + ey);          // the end is cut on the slant
  for (let i = LINKS - 1; i > 0; i--) { const x = CX[i] - NX[i] * W(i), y = CY[i] - NY[i] * W(i), n = i - 1; quadTo(x, y, n === 0 ? CX[0] - NX[0] * W(0) : (x + CX[n] - NX[n] * W(n)) / 2, n === 0 ? CY[0] - NY[0] * W(0) : (y + CY[n] - NY[n] * W(n)) / 2); }
  cel(t, d2 * s, d3 * s);
}
const fold = (c: string, al: number) => { for (let i = 0; i <= LINKS; i++) pt(CX[i], CY[i]); line(c, .012, al); };

const aF = v(), aB = v(), wF = v(), wB = v(), hF2 = v(), hB2 = v(), hm = v(), cF = v(), cB = v(), mid = v(), p0 = v(), p1 = v(), p2 = v();
const dt = v();

export interface PaintIn { lx: number; ly: number; drape: Drape; flat: string }
/** Draw the man whose joints are in `skel` into g. lx, ly point from him to the light. */
export function paintFigure(g: CanvasRenderingContext2D, o: DrawFigure, skel: Skel, I: PaintIn): void {
  G = g; J = skel; s = J.s; b = J.b; f = J.f; Lx = I.lx; Ly = I.ly; flat = I.flat; big = b > 1.1 ? 1.14 : 1;
  const D = I.drape, K = o.look, rim = o.rim || '#ffc070', wind = o.wind ?? 1, wd = Math.min(wind, 1.5), time = o.time ?? 0;
  const skin = flesh(K.skin, rim, b > 1.1), kur = tone(K.kurta, rim), lac = tone(K.cloth, rim), tur = tone(K.turban, rim), steel = tone(K.steel, rim), wood = tone(K.wood, rim);
  const hair = dark(K.skin, -.62), sash = tone(K.hem || K.turban, rim), shoeT = tone(isHex(K.skin) ? HEXED(K.skin) : K.skin, rim);
  const flap = Math.sin(time * (4 + 2.5 * wind)) * .02 * (.4 + wind), sx = clamp(-D.bx * f, -.35, .35), sy = clamp(D.by, -.25, .25);   // sx: how far the hem streams behind him
  g.save(); g.lineCap = 'round'; g.lineJoin = 'round'; if (flat) { g.fillStyle = flat; g.strokeStyle = flat; }

  /* far arm and far leg sit in shade */
  limb(J.shB, J.eB, .066, .056, dim(kur)); limb(J.eB, J.hB, .05, .04, dim(skin));
  limb(J.hip, J.kB, .082, .062, dim(skin)); limb(J.kB, J.fB, .058, .04, dim(skin)); shoe(J.fB, J.pitchB, dim(shoeT));
  limb(J.hip, J.kF, .086, .064, skin); limb(J.kF, J.fF, .06, .042, skin); shoe(J.fF, J.pitchF, shoeT);

  /* the lacha: a wrap from the waist over both legs, with folds and a border. Its back edge flies */
  {
    lerpTo(aF, J.kF, J.fF, .76); lerpTo(aB, J.kB, J.fB, .76); const k = f * s;
    // whichever leg is behind carries the trailing edge, so the wrap does not turn inside out when he strides
    const front = (aF[0] - aB[0]) * f >= 0, a = front ? aF : aB, c = front ? aB : aF, ka = front ? J.kF : J.kB, kc = front ? J.kB : J.kF;
    atv(wF, J.hip, .175, .05); atv(wB, J.hip, -.175, .05);
    cF[0] = ka[0] + (.15 - sx * .15) * k; cF[1] = ka[1]; cB[0] = kc[0] - (.15 + .04 * wd + sx * .4) * k; cB[1] = kc[1];
    const low = J.ground - .03 * s, cap = (y: number) => (J.rot ? y : Math.min(y, low));
    hF2[0] = a[0] + (.10 - sx * .2 + flap * .5) * k; hF2[1] = cap(a[1]); hB2[0] = c[0] - (.11 + .07 * wd + sx * .9 + flap) * k; hB2[1] = cap(c[1] + (-.02 * wd + sy * .5 - Math.abs(sx) * .15 + flap) * s);
    lerpTo(hm, hF2, hB2, .5); hm[1] = cap(hm[1] + (.05 + sy * .3) * s);
    begin(); moveTo(wB[0], wB[1]); lineTo(wF[0], wF[1]); quadTo(cF[0], cF[1], hF2[0], hF2[1]); quadTo(hm[0], hm[1], hB2[0], hB2[1]); quadTo(cB[0], cB[1], wB[0], wB[1]);
    cel(lac, .03 * s, .2 * s);
    if (!flat) {
      g.save(); trace(g, 0, 0); g.clip();
      for (let i = 0; i < 5; i++) { const u = FOLD_U[i]; lerpTo(p0, wB, wF, u); lerpTo(p1, cB, cF, u + (u - .5) * .1); lerpTo(p2, hB2, hF2, u); pt(p0[0], p0[1]); pt(p1[0], p1[1]); pt(p2[0], p2[1]); line(i === 2 ? lac[2] : lac[0], .016, FOLD_A[i]); }
      if (K.hem) for (let i = 0; i < 2; i++) { const e = i * .06; pt(hF2[0], hF2[1] - (.035 + e) * s); pt(hm[0], hm[1] + (.012 - e) * s); pt(hB2[0], hB2[1] - (.035 + e) * s); line(K.hem, i ? .014 : .062, i ? .8 : 1); }
      g.restore();
    }
  }

  /* the long kurta, belted */
  {
    lerpTo(mid, J.hip, J.neck, .55); const fly = .05 * wd + sx * .7 + flap, up = Math.abs(sx) * .12 - sy * .3;
    at(J.neck, .04, 0); at(J.neck, .17, -.06); at(mid, .215, 0); at(J.hip, .18, .06); at(J.hip, .2 + .02 * wd - sx * .2, -.31); at(J.hip, -sx * .3, -.335); at(J.hip, -.17 - fly, -.3 + up); at(J.hip, -.165, .06); at(mid, -.18, 0); at(J.neck, -.19, -.05); at(J.neck, -.07, .02);
    polygon(true); cel(kur, .04 * s * b, .22 * s * b);
    at(J.neck, .07, -.02); at(mid, .13, 0); at(J.hip, .13, 0); line(kur[0], .013, .75); at(J.hip, -.02, -.05); at(J.hip, -.03, -.3); line(kur[0], .012, .6);
    at(J.hip, .19, .09); at(J.hip, .19, 0); at(J.hip, -.175, 0); at(J.hip, -.175, .09); polygon(false); cel(sash, .02 * s, .2 * s);
    at(J.hip, -.15, .05); at(J.hip, -.2 - .06 * wd - sx * .8 - flap, -.14 + up); at(J.hip, -.13 - .05 * wd - sx * .8 - flap, -.2 + up); at(J.hip, -.11, 0); polygon(true); cel(sash, .015 * s, .06 * s);
  }

  /* the parna over the shoulder, blown back */
  if (K.scarf) {
    const sc = tone(K.scarf, rim), x = J.neck[0] + .05 * f * s, y = J.neck[1] + .02 * s;
    chain(x, y, -f, -.12, .60, wind * .85, D.hx, D.hy, time, 1.7); ribbon(.05, .085, sc, .016, .06); fold(sc[0], .8);
  }
  if (o.weapon === 'dhol') drum(o, wood);

  /* neck, then the head in profile */
  atv(p0, J.neck, 0, -.02); hpv(p1, -.01 / big, -.07 / big); limb(p0, p1, .052, .05, skin);
  hp(-.09, -.07); hp(-.135, .03); hp(-.07, .12); hp(.05, .125); hp(.1, .07); hp(.108, .028); hp(.1, .01); hp(.16, -.03); hp(.112, -.046); hp(.12, -.064); hp(.104, -.078); hp(.108, -.122); hp(.03, -.132); hp(-.03, -.095);
  polygon(false); cel(skin, .03 * s, .15 * s);
  hp(-.012, 0); hp(-.03, -.025); hp(-.008, -.045); line(skin[0], .012, .9);
  hp(.075, -.035); hp(.05, -.06); hp(.058, -.085); line(skin[0], .014, .9);          // the fold of the cheek
  if (b > 1.1) { hp(-.02, -.02); hp(.06, -.07); hp(.125, -.07); hp(.13, -.15); hp(.04, -.2); hp(-.03, -.13); polygon(true); trace(g, 0, 0); g.fillStyle = flat || hair; g.fill(); }
  hp(.128, -.052); hp(.07, -.098); hp(0, -.05); stroke(hair, .03); hp(.128, -.052); hp(.15, -.07); hp(.165, -.05); stroke(hair, .018);
  /* a heavy brow just under the turban's edge, and under it the eye: a sliver of white with the pupil forward */
  hp(.056, -.012); hp(.094, -.014); line(BONE, .017); hp(.082, -.011); hp(.086, -.015); line(hair, .02);
  hp(.042, .016); hp(.075, .022); hp(.1, .009); line(hair, .024);

  /* the turban, its folds, its crest and the loose tail */
  hpv(p2, -.13, .06); chain(p2[0], p2[1], -f - J.skull[0] * .4, -.45, .60, wind, D.hx, D.hy, time, 0); ribbon(.035, .066, tur, .014, .07); fold(tur[0], .8);
  hp(.124, .03); hp(.14, .12); hp(.07, .215); hp(-.07, .225); hp(-.175, .14); hp(-.17, 0); hp(-.1, -.035); hp(-.02, .03); polygon(true); cel(tur, .03 * s, .17 * s);
  hp(.1, .055); hp(-.03, .09); hp(-.17, .07); line(tur[0], .014, .85); hp(.1, .055); hp(-.02, .15); hp(-.14, .16); line(tur[0], .014, .7);
  hp(.1, .055); hp(.04, .16); hp(-.04, .22); line(tur[2], .014, .6); hp(.1, .055); hp(.1, .13); hp(.07, .2); line(tur[0], .014, .6);
  hp(-.03, .2); hp(.02, .31); hp(-.05, .325); hp(-.1, .27); hp(-.09, .2); polygon(true); cel(tur, .012 * s, .05 * s);

  if (J.armed) weapon(o, wood, steel, isHex(K.skin) ? brassOf(K.skin) : SARSON);
  if (o.weapon === 'dhol') { stick(false, wood); }

  /* near arm over everything, sleeve rolled to the elbow, a steel kara on the wrist */
  fist(J.hB, dim(skin));
  ball(J.shF, .082 * s * b, kur, .082 * s * b * .55, .082 * s * b * 1.15);
  limb(J.shF, J.eF, .072, .062, kur); if (o.weapon === 'dhol') stick(true, wood); limb(J.eF, J.hF, .052, .042, skin);
  band(J.shF, J.eF, .88, .065, kur[2], .03); band(J.eF, J.hF, .8, .046, isHex(K.steel) ? steel[2] : BONE, .018);
  fist(J.hF, skin);
  g.restore();
}
const FOLD_U = [.16, .36, .52, .68, .86], FOLD_A = [.9, .7, .55, .8, .6];
const brassCache = new Map<string, string>(), brassOf = (c: string) => { let r = brassCache.get(c); if (!r) brassCache.set(c, r = hexMix(SARSON, c, .3)); return r; };
/* shade() answers in rgb(), and tone() needs #rrggbb to go on mixing */
const hexed = new Map<string, string>();
function HEXED(c: string): string { let r = hexed.get(c); if (!r) { const n = parseInt(c.slice(1), 16), k = (x: number) => Math.round((x & 255) * .6).toString(16).padStart(2, '0'); hexed.set(c, r = '#' + k(n >> 16) + k(n >> 8) + k(n)); } return r; }

function band(a: Vec2, c: Vec2, u: number, w: number, col: string, lw: number): void {
  if (flat) return;
  const x = lerp(a[0], c[0], u), y = lerp(a[1], c[1], u), dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1, k = w * s * b / l;
  pt(x - dy * k, y + dx * k); pt(x + dy * k, y - dx * k); line(col, lw);
}

const WP = v();
const wp = (a: number, c: number): Vec2 => { const u = J.dir; c *= J.edge; WP[0] = J.tip[0] + (u[0] * a - u[1] * f * c) * s; WP[1] = J.tip[1] + (u[1] * a + u[0] * f * c) * s; return WP; };
const wpt = (a: number, c: number) => { wp(a, c); pt(WP[0], WP[1]); };
function weapon(o: DrawFigure, wood: Tone, steel: Tone, brass: string): void {
  bar(J.butt, J.tip, .024 * s, .021 * s, wood, .008 * s, .028 * s);
  if (o.weapon === 'daang') { for (const a of RINGS_D) { wpt(a, -.03); wpt(a, .03); line(brass, .022); } return; }
  for (const a of RINGS_G) { wpt(a, -.03); wpt(a, .03); line(brass, .022); }
  begin(); wp(-.42, 0); moveTo(WP[0], WP[1]); wp(-.39, .13); lineTo(WP[0], WP[1]); wp(-.13, .23); const x = WP[0], y = WP[1]; wp(.08, .075); quadTo(x, y, WP[0], WP[1]); wp(.045, 0); lineTo(WP[0], WP[1]);
  cel(steel, .02 * s, .11 * s); if (flat) return;
  wpt(-.38, .105); wpt(-.13, .195); wpt(.06, .06); line(dark(steel[1], .5), .02); wpt(-.4, .025); wpt(.03, .02); line(steel[0], .014, .8);
  g_rivet(-.34, steel[0]); g_rivet(-.1, steel[0]);
}
const RINGS_G = [-.44, -.5, -.9], RINGS_D = [-.03, -.2, -1.7, -1.87];
function g_rivet(a: number, c: string): void { wp(a, .035); G.fillStyle = c; G.beginPath(); G.arc(WP[0], WP[1], .011 * s, 0, TAU); G.fill(); }

/** The dhol: a barrel slung at the belly, laced in mustard cord, the struck skin facing out. */
function drum(o: DrawFigure, wood: Tone): void {
  const c = drumCentre(J), ang = DRUM_TILT * f;
  pt(J.neck[0], J.neck[1] + .02 * s); pt(c[0] - .1 * f * s, c[1] - .14 * s); stroke(o.look.turban, .035);
  G.save(); G.translate(c[0], c[1]); G.rotate(ang);
  G.fillStyle = flat || wood[1]; G.beginPath(); G.ellipse(0, 0, .34 * s, .2 * s, 0, 0, TAU); G.fill();
  if (!flat) {
    G.save(); G.clip();
    G.fillStyle = wood[0]; G.beginPath(); G.ellipse(-.02 * s, .09 * s, .36 * s, .17 * s, 0, 0, TAU); G.fill();
    G.strokeStyle = SARSON; G.lineWidth = .019 * s; G.beginPath();
    for (let i = -3; i <= 3; i++) { G.moveTo(i * .08 * s, -.19 * s); G.lineTo((i + .5) * .08 * s, .19 * s); G.lineTo((i + 1) * .08 * s, -.19 * s); }
    G.stroke(); G.restore();
  }
  for (let i = -1; i <= 1; i += 2) { G.fillStyle = flat || (i > 0 ? '#ffe2b0' : wood[0]); G.beginPath(); G.ellipse(.325 * i * s * f, 0, .05 * s, .19 * s, 0, 0, TAU); G.fill(); }
  G.restore();
}
function stick(front: boolean, wood: Tone): void { const e = stickEnd(J, front), h = front ? J.hF : J.hB; dt[0] = e[0]; dt[1] = e[1]; pt(h[0], h[1]); pt(dt[0], dt[1]); stroke(front ? wood[2] : wood[1], front ? .026 : .034); }
