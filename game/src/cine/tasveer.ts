import type { ArenaDef, CineDeps, FighterLook, FrameInfo, Pose, RigJoints, TasveerState, Vec2, WeaponId } from '../core/contracts';
import { clamp, easeIn, easeInOut, easeOut, easeOutBack, hexMix, lerp, rng, smooth, TAU } from '../core/math';
import { beatAt, type BeatAt } from './beats';
import { face } from './face';
import { cueMark } from './film';
import { alpha, brush, C, type G, H, hatch, type Latin, lay, letter, type LetterOpts, liner, type Placed, placeWord, puff, scaleOf, scallop, sheet, type Sheet, splat, sunburst, undersides, W, type Word } from './paint';
import { type Box, progressAt, quietestBox, standAtEnd, type StrokePath, strokeFromTrail, translate } from './path';
import { inkMan, looks, poseOf, THROWN, WINNER } from './poses';
import { POSTER_FACE } from './tones';

/* The Tasveer. The killing blow is planned as a painting during the black, painted one brush stroke at a time along
   the path the blade took, and then the rest of the hoarding is flooded in around that stroke. */
interface Palette { a: string; b: string; sun: string; trim: string; stroke: readonly string[]; word: string; blood: string }
const PALETTES: Record<WeaponId, readonly Palette[]> = {
  gandasa: [
    { a: C.lalDeep, b: C.lal, sun: C.sarson, trim: C.sarson, stroke: [C.bone, '#fff6e2', '#d9c8a4'], word: C.bone, blood: '#7d0c0a' },
    { a: '#d08a12', b: C.sarson, sun: '#e2401c', trim: C.lal, stroke: [C.bone, '#fff6e2', '#ecd9ae'], word: C.lal, blood: C.lalDeep },
    { a: '#6f0f12', b: '#b51d17', sun: '#ee7a1e', trim: C.sarson, stroke: [C.bone, '#fff6e2', '#d9c8a4'], word: C.sarson, blood: '#5c0808' },
  ],
  daang: [{ a: '#7a3b12', b: '#b8641c', sun: '#ffd76a', trim: C.mor, stroke: [C.bone, '#fff6e2', '#d9c8a4'], word: C.bone, blood: '#7d0c0a' }],
  kushti: [{ a: '#0f5f5c', b: C.mor, sun: C.sarson, trim: C.sarson, stroke: [C.bone, '#fff6e2', '#d9c8a4'], word: C.bone, blood: '#7d0c0a' }],
};
/** When the rival wins the painter reaches for the cold tins. */
const COLD: readonly Palette[] = [
  { a: '#0b2830', b: '#13474e', sun: '#c9d6b4', trim: '#8fb8a4', stroke: [C.bone, '#f7f6ea', '#c3cdb8'], word: '#dfe6cc', blood: C.lal },
  { a: '#151a38', b: '#27315c', sun: '#a9c6c4', trim: '#7fa5a8', stroke: [C.bone, '#f7f6ea', '#bcc8cc'], word: '#e3e8d6', blood: C.lal },
];
const WORDS: Record<WeaponId, [Word, Latin]> = { gandasa: ['vaar', 'VAAR'], daang: ['zarb', 'ZARB'], kushti: ['chit', 'CHIT'] };
/** How the picture is staged. `head` is the giant face behind (null for none), in frame coordinates for a win to the right. */
interface Staging { scale: number; head: { x: number; y: number; s: number } | null; sun: Vec2; tilt: number; foe: number; grounds: Vec2 }
const STAGINGS: readonly Staging[] = [
  { scale: 150, head: null, sun: [330, 196], tilt: -8, foe: .94, grounds: [326, 366] },                  // the classic: two men and the sun
  { scale: 118, head: { x: 176, y: 150, s: .74 }, sun: [190, 150], tilt: -7, foe: .95, grounds: [334, 352] },     // the hero's head over the field
  { scale: 196, head: null, sun: [250, 170], tilt: -6, foe: .72, grounds: [392, 452] },                  // a giant, cut off at the knee
  { scale: 122, head: { x: 470, y: 146, s: .7 }, sun: [450, 150], tilt: 7, foe: .95, grounds: [336, 354] },       // his head beyond the blow
];
const STROKE_BOX: Box = { x: 44, y: 34, w: 552, h: 292 };

interface Plan {
  key: string; stroke: StrokePath; pts: Vec2[]; width: number; pal: Palette; stage: Staging; dir: 1 | -1;
  men: { win: Man; lose: Man }; hit: Vec2; word: LetterOpts; placed: Placed; name: [Word, Latin]; seed: number; cold: boolean; size: number; heads: Box[];
}
interface Man { x: number; ground: number; scale: number; facing: 1 | -1; pose: Pose; look: FighterLook; rot: number }

const hashOf = (n: number) => { let h = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); return (h ^ (h >>> 16)) >>> 0; };

export interface Tasveer { draw(g: G, f: FrameInfo): void; reset(): void }

export function createTasveer(deps: CineDeps, arena: () => ArenaDef): Tasveer {
  const { rig, renderer } = deps;
  let plan: Plan | null = null, built = 0, scale = 0;
  let ground: Sheet | null = null, laid: Sheet | null = null, men: Sheet | null = null, inkMen: Sheet | null = null, top: Sheet | null = null, mask: Sheet | null = null, tmp: Sheet | null = null;

  function makePlan(f: FrameInfo, tv: TasveerState): Plan {
    const start = f.state.tick - f.state.phaseTick, seed = hashOf(tv.variant), r = rng(seed), dir = f.state.fighters[tv.winner].facing, cold = tv.winner === 1;
    const pals = cold ? COLD : PALETTES[tv.weapon], pal = pals[Math.floor(r() * pals.length)];
    const stroke = strokeFromTrail(renderer.trail(tv.winner), STROKE_BOX, seed % 97, dir), n = stroke.pts.length - 1;
    const base = STAGINGS[Math.floor(r() * STAGINGS.length)], stage: Staging = { ...base };
    // The winner stands where the stroke ends, holding the blade that made it.
    const poses = tv.weapon === 'kushti' ? [poseOf(rig, 'lift')] : WINNER, A = arena(), S = stage.scale;
    const lookW = posterLook(A.looks[tv.winner], tv.winner), lookL = posterLook(A.looks[tv.winner === 0 ? 1 : 0], tv.winner === 0 ? 1 : 0);
    const solve = (pose: Pose, look: FighterLook, facing: 1 | -1, sc: number): RigJoints => rig.solve({ x: 0, ground: 0, scale: sc, facing, pose, weapon: tv.weapon === 'kushti' ? null : tv.weapon, look, mode: 'ink' });
    const tips = poses.map(p => { const j = solve(p, lookW, dir, S); return j.tip ?? j.handF; });
    const far = Math.min(330, W - 1.42 * S - 50 - S * .45), xs: Vec2 = dir > 0 ? [96, far] : [W - far, 544],      // leave room for the other man
      st = standAtEnd(stroke.pts[Math.round(n * .94)], tips, xs, stage.grounds, Math.floor(r() * 3));
    // Slide the stroke to the blade, but never so far that it leaves the picture.
    const ys = stroke.pts.map(p => p[1]), xx = stroke.pts.map(p => p[0]), dx = clamp(st.slide[0], -Math.min(...xx) + 8, W - 8 - Math.max(...xx)), dy = clamp(st.slide[1], -Math.min(...ys) + 36, H - 4 - Math.max(...ys));
    const pts = translate(stroke.pts, dx, dy), win: Man = { x: st.x, ground: st.ground, scale: S, facing: dir, pose: poses[st.pose], look: lookW, rot: 0 };
    // The other man is on the far side of the cut.
    const sL = S * stage.foe, edge = 50 + sL * .45, lx = clamp(st.x + dir * S * 1.5, edge, W - edge)          // his head, thrown back, stays inside the border
     ;
    const lose: Man = { x: lx, ground: Math.min(st.ground - 4, 350), scale: sL, facing: -dir as 1 | -1, pose: THROWN[Math.floor(r() * THROWN.length)], look: lookL, rot: 0 };
    const jl = solve(lose.pose, lookL, lose.facing, sL), chest: Vec2 = [lose.x + lerp(jl.chest[0], jl.hip[0], .45), lose.ground + lerp(jl.chest[1], jl.hip[1], .45)], hit: Vec2 = near(pts, chest);
    const jw = solve(win.pose, lookW, dir, S), box = (m: Man, j: RigJoints, pad: number): Box => { const q = [j.head, j.chest, j.hip, j.handF, j.handB, j.footF, j.footB], X = q.map(p => m.x + p[0]), Y = q.map(p => m.ground + p[1]); const x0 = Math.min(...X) - pad, y0 = Math.min(...Y) - pad * 1.3; return { x: x0, y: y0, w: Math.max(...X) + pad - x0, h: Math.max(...Y) + pad - y0 }; };
    const back = box(win, jw, S * .2); back.w += S * .4; if (dir > 0) back.x -= S * .4;                         // his turban and scarf fly behind him
    const keep: (Box & { weight?: number })[] = [back, { ...box(win, { ...jw, handF: jw.chest, handB: jw.chest }, S * .12), weight: 3 }, { ...box(lose, jl, sL * .2), weight: 3 }, { x: win.x + (jw.tip ?? jw.handF)[0] - S * .25, y: win.ground + (jw.tip ?? jw.handF)[1] - S * .25, w: S * .5, h: S * .5, weight: 4 }];
    for (const u of [.2, .45, .7]) { const t = jw.tip ?? jw.handF; keep.push({ x: win.x + lerp(jw.handF[0], t[0], u) - S * .12, y: win.ground + lerp(jw.handF[1], t[1], u) - S * .1, w: S * .24, h: S * .2, weight: 4 }); }
    // Never over a head, a turban or the cut itself: heavy enough that nothing else can outweigh them.
    const heads = ([[win, jw], [lose, jl]] as const).map(([m, j]) => { const q = m.scale * m.look.height / 1.75; return { x: m.x + j.head[0] - q * .23, y: m.ground + j.head[1] - q * .33, w: q * .46, h: q * .5, weight: 400 }; });
    // The giant face is shifted until neither the stroke nor a fighter's head is across his eyes.
    if (base.head) {
      let least = Infinity; for (const k of [1, .92, .84]) for (const dy of [0, 14, 28, 42]) for (const dx of [0, 24, -24, 48, -48, 72, -72, 100, -100, 130, 160]) {
        const h = { x: base.head.x + dx, y: base.head.y + dy, s: base.head.s * k }, x0 = dir > 0 ? h.x : W - h.x;
        const cost = stroke.pts.filter(([x, y]) => Math.abs(x - x0) < 112 * h.s + 18 && y > h.y - 44 * h.s - 26 && y < h.y + 26 * h.s + 26).length * 30 + (h.x < 104 * h.s || h.x > W - 104 * h.s ? 90 : 0) + heads.reduce((q, m) => q + Math.max(0, Math.min(m.x + m.w, x0 + 100 * h.s) - Math.max(m.x, x0 - 100 * h.s)) * Math.max(0, Math.min(m.y + m.h, h.y + 26 * h.s) - Math.max(m.y, h.y - 34 * h.s)) * .06, 0) + (1 - k) * 60 + dy * .4 + Math.abs(dx) * .2;
        if (cost < least) { least = cost; stage.head = h; stage.sun = [h.x + 12, h.y]; }
      }
      if (least > 240) { stage.head = null; stage.sun = STAGINGS[0].sun; };
    }
    keep.push(...heads, { x: hit[0] - 34, y: hit[1] - 34, w: 68, h: 68, weight: 400 });
    if (stage.head) { const h = headAt(stage, dir); keep.push({ x: h.x - 118 * h.s, y: h.y - 74 * h.s, w: 236 * h.s, h: 130 * h.s, weight: 8 }, { x: h.x - 110 * h.s, y: h.y + 56 * h.s, w: 220 * h.s, h: 150 * h.s, weight: 1.8 }); }
    // The word goes where it covers least, and is lettered smaller if that is what it takes to fit.
    const name = WORDS[tv.weapon], spots = [1, .84, .7].flatMap(k => [84, 118, 152, 186, 220, 250].flatMap(y => [90, 130, 170, 210, 250, 290, 330, 370, 410, 450, 490, 530, 552].map(x => ({ x: clamp(x, 34 + 74 * k, W - 34 - 74 * k), y: clamp(y, 24 + 58 * k, H - 26 - 80 * k), k }))));
    const slots: Box[] = spots.map(({ x, y, k }) => ({ x: x - 74 * k, y: y - 58 * k, w: 148 * k, h: 138 * k }));
    const at = spots[quietestBox(slots, keep, pts, seed, spots.map(q => (1 - q.k) * 26000))], word: LetterOpts = { x: at.x, y: at.y, h: 99 * at.k, w: 176 * at.k, rot: stage.tilt * (at.x < 220 ? -1 : 1) * .8, fill: pal.word, line: C.ink, lineW: 3 * at.k, block: C.ink, depth: [5.5 * at.k, 7 * at.k], grain: pal.word === C.lal ? ['rgba(255,140,90,.5)', 'rgba(110,6,6,.5)'] : ['rgba(255,255,250,.6)', 'rgba(170,110,40,.34)'] };
    return { key: `${start}:${tv.variant}:${tv.winner}`, stroke, pts, width: lerp(52, 66, r()), pal, stage, dir, men: { win, lose }, hit, word, placed: placeWord(name[0], word), name, seed, cold, size: at.k, heads };
  }
  const headAt = (s: Staging, dir: 1 | -1) => ({ ...s.head!, x: dir > 0 ? s.head!.x : W - s.head!.x });
  const mirror = (x: number, dir: 1 | -1) => (dir > 0 ? x : W - x);

  /* ---------------------------------------------------------------- painting the sheets, one step per call */
  const steps: ((p: Plan) => void)[] = [
    p => {                                                                            // the flats: sun, rays, giant head
      ground = sheet(scale, ground); const g = ground.g, sx = mirror(p.stage.sun[0], p.dir), sy = p.stage.sun[1], r = rng(p.seed + 1);
      sunburst(g, sx, sy, 16 + Math.floor(r() * 3) * 2, p.pal.a, p.pal.b, r() * .4, p.seed, .03);
      puff(g, sx, sy, 270, p.pal.sun, .62);
      const R = p.stage.head ? 150 : 104; g.fillStyle = p.pal.sun; g.beginPath(); for (let i = 0; i <= 120; i++) { const a = i / 120 * TAU, q = R + Math.sin(a * 5 + p.seed % 9) * .8 + Math.sin(a * 13) * .8; g.lineTo(sx + Math.cos(a) * q, sy + Math.sin(a) * q); } g.fill();
      g.save(); g.clip(); hatch(g, sx - R, sy - R, R * 2, R * 2, .5, 60, alpha('#ffffff', .16), p.seed + 2, 90, 5); hatch(g, sx - R, sy - R, R * 2, R * 2, .5, 40, alpha(p.pal.b, .22), p.seed + 3, 90, 4); g.restore();
      hatch(g, -20, -20, W + 40, H + 40, .35 * p.dir, 150, alpha('#000000', .07), p.seed + 4, 150, 6); hatch(g, -20, -20, W + 40, H + 40, .35 * p.dir, 110, alpha('#ffffff', .055), p.seed + 5, 130, 5);
      if (p.stage.head) { const h = headAt(p.stage, p.dir), who = p.cold ? 1 : 0; g.save(); g.shadowColor = 'rgba(0,0,0,.35)'; face(g, h.x, h.y, h.s, { who: who ? 'rival' : 'hero', tones: POSTER_FACE[who], side: p.dir, gaze: .55 * (h.x < 320 ? 1 : -1), lids: .95, brow: 1, mouth: p.seed % 3 === 0 ? .8 : 0, wind: 1.2, time: p.seed % 7 }); g.restore();
        const gr = g.createLinearGradient(0, h.y + 60 * h.s, 0, h.y + 230 * h.s); gr.addColorStop(0, alpha(p.pal.a, 0)); gr.addColorStop(1, alpha(p.pal.a, .96)); g.fillStyle = gr; g.fillRect(0, h.y + 60 * h.s, W, H); }
    },
    p => {                                                                            // the earth they stand on, painted in three pulls of a wide flat
      const g = ground!.g, y = Math.min(332, p.men.win.ground - 6), dark = p.cold ? '#08161c' : '#2a0c10';
      for (const [i, dy] of [18, 34, 50].entries()) { const pts: Vec2[] = Array.from({ length: 31 }, (_, k) => [-30 + k * 23.4, y + dy + Math.sin(k * .5 + i * 2 + p.seed % 6) * 3]); brush(g, p.dir > 0 ? pts : pts.reverse(), { w: 40, cols: [dark, dark, '#120608'], seed: p.seed + 20 + i, dry: .35, taper: 'flat' }); }
    },
    p => {                                                                            // the two men, heavy black contour under flat paint
      men = sheet(scale, men); inkMen = sheet(scale, inkMen); const g = men.g, order: Man[] = [p.men.lose, p.men.win];
      for (const m of order) {
        const man = sheet(scale, tmp); tmp = man; const q = man.g, turned = (fn: () => void) => { q.save(); if (m.rot) { q.translate(m.x, m.ground); q.rotate(m.rot * Math.PI / 180); q.translate(-m.x, -m.ground); } fn(); q.restore(); };
        const base = { x: m.x, ground: m.ground, scale: m.scale, facing: m.facing, pose: m.pose, weapon: 'gandasa' as const, look: m.look, wind: 1.9, time: p.seed % 11 }, w = m.scale / 150 * 3.4;
        turned(() => { for (let i = 0; i < 10; i++) { const a = i / 10 * TAU; inkMan(q, rig, { ...base, x: m.x + Math.cos(a) * w, ground: m.ground + Math.sin(a) * w }); } });
        turned(() => rig.draw(q, { ...base, mode: 'paint', light: [mirror(p.stage.sun[0], p.dir), p.stage.sun[1] - 40], rim: p.cold ? '#e4ecd0' : '#ffd873', shadow: C.ink, noShadow: true }));
        // hairs of the brush over the flats, only where there is paint
        const x0 = m.x - m.scale * 1.2, y0 = m.ground - m.scale * 1.9, ww = m.scale * 2.4, hh = m.scale * 1.95; q.save(); q.globalCompositeOperation = 'source-atop';
        hatch(q, x0, y0, ww, hh, 1.1 * m.facing, 150, 'rgba(255,214,140,.2)', p.seed + 31, 20, 1.5); hatch(q, x0, y0, ww, hh, 1.1 * m.facing, 150, 'rgba(20,4,10,.24)', p.seed + 32, 22, 1.6); q.restore();
        lay(g, man);
      }
      const ig = inkMen.g; lay(ig, men); ig.globalCompositeOperation = 'source-in'; ig.fillStyle = C.ink; ig.fillRect(0, 0, W, H); ig.globalCompositeOperation = 'source-over';
      // the cut
      const [hx, hy] = p.hit, d = p.dir > 0 ? .3 : Math.PI - .3; 
      g.save(); g.beginPath(); g.rect(-20, -20, W + 40, H + 40); for (const h of p.heads) g.ellipse(h.x + h.w / 2, h.y + h.h * .56, h.w * .42, h.h * .42, 0, 0, TAU); g.clip('evenodd');                   // no paint on the faces
      splat(g, hx, hy, 58, p.seed + 40, C.ink, undefined, 40); splat(g, hx, hy, 50, p.seed + 41, C.lal, undefined, 50); splat(g, hx, hy, 74, p.seed + 42, C.lal, d, 70); splat(g, hx, hy, 24, p.seed + 43, '#ff5a3a', undefined, 16); g.restore();
    },
    p => {                                                                            // everything on the surface: border, panel seams, weather
      top = sheet(scale, top); const g = top.g, r = rng(p.seed + 60);
      g.fillStyle = C.ink; for (const x of [0, W - 9]) g.fillRect(x, 0, 9, H);
      scallop(g, 1, p.pal.trim, false, p.seed + 61); scallop(g, H - 1, p.pal.trim, true, p.seed + 62); g.fillStyle = C.ink; g.fillRect(0, 0, W, 3.4); g.fillRect(0, H - 3.4, W, 3.4);
      g.fillStyle = p.pal.word === C.lal ? C.bone : C.lal; for (const y of [7.5, H - 7.5]) for (let x = 4; x < W; x += 20) { g.beginPath(); g.arc(x, y, 1.9, 0, TAU); g.fill(); }
      // a hoarding is boards nailed side by side, never quite flush
      for (const x of [W / 3 + r() * 14, W * 2 / 3 - r() * 14]) { g.fillStyle = 'rgba(0,0,0,.34)'; g.fillRect(x, 0, .9, H); g.fillStyle = 'rgba(255,240,210,.2)'; g.fillRect(x + .9, 0, .7, H); } { const y = H * .5 + r() * 24; g.fillStyle = 'rgba(0,0,0,.26)'; g.fillRect(0, y, W, .8); g.fillStyle = 'rgba(255,240,210,.15)'; g.fillRect(0, y + .8, W, .6); }
      for (let i = 0; i < 9; i++) { const x = r() * W, l = 60 + r() * 220, gr = g.createLinearGradient(0, 0, 0, l); gr.addColorStop(0, 'rgba(30,14,4,.2)'); gr.addColorStop(1, 'rgba(30,14,4,0)'); g.fillStyle = gr; g.fillRect(x, 0, 2 + r() * 9, l); }
      for (let i = 0; i < 1500; i++) { g.fillStyle = r() < .55 ? 'rgba(255,240,210,.1)' : 'rgba(0,0,0,.17)'; const z = .5 + r() * 1.1; g.fillRect(r() * W, r() * H, z, z); }
      for (let i = 0; i < 16; i++) { const e = Math.floor(r() * 4), x = e < 2 ? r() * W : e === 2 ? 9 + r() * 16 : W - 9 - r() * 16, y = e === 0 ? 12 + r() * 16 : e === 1 ? H - 12 - r() * 16 : r() * H; g.fillStyle = alpha(C.bone, .3 + r() * .3); g.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 7 * TAU, q = 1 + r() * 4; g.lineTo(x + Math.cos(a) * q * 1.6, y + Math.sin(a) * q); } g.fill(); }
    },
    p => { laid = sheet(scale, laid); stroke(laid.g, p, 1, true); flecks(laid.g, p, 1); },        // the finished stroke, kept so it is not repainted on every frame
  ];
  const near = (pts: Vec2[], to: Vec2): Vec2 => { let best = pts[0], d = Infinity; for (const q of pts.slice(Math.floor(pts.length * .3))) { const e = Math.hypot(q[0] - to[0], q[1] - to[1]); if (e < d) { d = e; best = q; } } return [lerp(best[0], to[0], .85), lerp(best[1], to[1], .85)]; };

  function prepare(g: G, f: FrameInfo, tv: TasveerState): Plan {
    const key = `${f.state.tick - f.state.phaseTick}:${tv.variant}:${tv.winner}`, s = scaleOf(g);
    if (!plan || (plan.key !== key && !(plan.key.endsWith(`:${tv.variant}:${tv.winner}`) && f.state.phaseTick > 0))) { plan = makePlan(f, tv); built = 0; }      // a skipped beat moves phaseTick, not the picture
    if (Math.abs(s - scale) > .01) { scale = s; built = 0; }
    return plan;
  }

  /* ---------------------------------------------------------------- the beats */
  function stroke(g: G, p: Plan, prog: number, under: boolean) {
    if (under) brush(g, translate(p.pts, 3.5, 5), { w: p.width * 1.04, cols: [C.ink], seed: p.seed + 7, prog, dry: .78 });
    return brush(g, p.pts, { w: p.width, cols: p.pal.stroke, seed: p.seed + 7, prog, dry: .78 });
  }
  function handOfThePainter(g: G, p: Plan, at: Vec2, prog: number, speed: number) {
    const n = p.pts.length - 1, k = clamp(Math.round(prog * n), 2, n), q = p.pts[k - 2], dir = Math.atan2(at[1] - q[1], at[0] - q[0]), lean = dir + Math.PI - p.dir * .62;     // the handle trails the stroke
    g.save(); g.translate(at[0], at[1]); g.rotate(lean); const w = p.width * .47;
    g.fillStyle = p.pal.stroke[0]; g.beginPath(); g.moveTo(-8, -w * .7); g.quadraticCurveTo(-13 - speed * 8, 0, -8, w * .7); g.lineTo(26, w * .95); g.lineTo(26, -w * .95); g.fill();
    hatch(g, -8, -w * .8, 34, w * 1.6, 0, 26, 'rgba(120,92,50,.5)', 3, 26, 1); g.fillStyle = '#15100c'; g.fillRect(22, -w, 30, w * 2);
    g.fillStyle = '#6e604a'; g.fillRect(24, -w, 26, w * 2); g.fillStyle = '#b6a27c'; g.fillRect(24, -w * .72, 26, w * .34); g.fillStyle = '#2c241a'; g.fillRect(30, -w, 1.6, w * 2); g.fillRect(43, -w, 1.6, w * 2);
    const h = new Path2D(); h.moveTo(50, -w * .84); h.bezierCurveTo(92, -w * .8, 98, -w * .24, 150, -w * .22); h.lineTo(420, -w * .16); h.lineTo(420, w * .16); h.lineTo(150, w * .22); h.bezierCurveTo(98, w * .24, 92, w * .8, 50, w * .84); h.closePath(); g.fillStyle = '#54180f'; g.fill(h);
    g.save(); g.clip(h); liner(g, [[50, -w * .5], [96, -w * .38], [150, -w * .12], [420, -w * .1]], 3.2, '#b0452a', .5); g.restore(); g.restore();
  }
  function flecks(g: G, p: Plan, prog: number) {
    const r = rng(p.seed + 90), n = p.pts.length - 1; g.save(); g.fillStyle = p.pal.stroke[0]; g.beginPath();
    for (let i = 0; i < 46; i++) { const u = .1 + r() * .88, k = Math.floor(u * n), a = p.pts[Math.max(0, k - 1)], b = p.pts[k], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, side = r() < .5 ? 1 : -1, d = p.width * (.56 + r() * r() * .8) * side, z = .5 + r() * r() * 2.4, lead = r() * 18; if (u > prog) continue; const ax = (b[0] - a[0]) / l, ay = (b[1] - a[1]) / l, x = b[0] - ay * d + ax * lead, y = b[1] + ax * d + ay * lead; g.moveTo(x + z, y); g.ellipse(x, y, z * 1.8, z, Math.atan2(ay, ax), 0, TAU); }
    g.fill(); g.restore();
  }

  /** The poster around the stroke. t counts ticks since the hoarding beat began; `long` is false once it has been seen often. */
  function hoarding(g: G, p: Plan, t: number, length: number, dripT: number) {
    const q = Math.min(1, length / 90), whole = length + 30, k = clamp(t / whole, 0, 1), flood = clamp((t + 1) / (12 * Math.max(.6, q)), 0, 1), wordAt = Math.round(24 * Math.max(.5, q));
    const wt = t - wordAt, jolt = wt >= 0 && wt < 8 ? Math.pow(1 - wt / 8, 2) * 5 : 0, land = t < 6 ? (1 - t / 6) * 3 : 0, zoom = 1.012 + .045 * easeInOut(k);
    const [fx, fy] = [lerp(320, p.hit[0], .5), lerp(180, p.hit[1], .4)];
    const cam = (depth: number) => { const z = 1 + (zoom - 1) * depth; g.translate(fx + Math.sin(t * 2.6) * (jolt + land), fy + Math.cos(t * 3.1) * (jolt + land)); g.scale(z, z); g.translate(-fx, -fy); };
    g.fillStyle = '#000'; g.fillRect(-2, -2, W + 4, H + 4);
    if (flood < 1) {                                                                  // wide flats of colour spread out from the stroke
      mask = sheet(scale, mask); const m = mask.g, a = p.pts[8], b = p.pts[p.pts.length - 6], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), nx = -Math.sin(ang), ny = Math.cos(ang), cx = (a[0] + b[0]) / 2, cy = (a[1] + b[1]) / 2;
      m.save(); cutCam(m, fx, fy, zoom);
      for (let i = -4; i <= 4; i++) { const go = clamp(flood * 1.75 - Math.abs(i) * .17, 0, 1); if (go <= 0) continue; const s = i % 2 ? -1 : 1, L = 480, ox = cx + nx * i * 74, oy = cy + ny * i * 74, e: Vec2[] = Array.from({ length: 25 }, (_, j) => { const u = (j / 24 * 2 - 1) * s * L; return [ox + Math.cos(ang) * u + nx * Math.sin(j * .4 + i) * 5, oy + Math.sin(ang) * u + ny * Math.sin(j * .4 + i) * 5]; }); brush(m, e, { w: 104, cols: ['#fff'], seed: p.seed + i + 200, prog: easeOut(go), dry: lerp(.9, .1, flood * flood), taper: 'flat' }); }
      m.restore(); m.globalCompositeOperation = 'source-in'; lay(m, ground!); m.globalCompositeOperation = 'source-over'; lay(g, mask);
    } else { g.save(); cam(.55); lay(g, ground!); g.restore(); }
    g.save(); cam(1); lay(g, laid!);
    const fig = smooth(5 * q, 7 * q, t), paint = smooth(9 * q, 17 * q, t); if (fig > 0) { if (paint < 1) { g.globalAlpha = fig; lay(g, inkMen!); } g.globalAlpha = paint; if (paint > 0) lay(g, men!); g.globalAlpha = 1; }
    g.restore();
    if (wt >= 0) {
      const sc = wt < 6 ? lerp(1.9, 1, easeOutBack(clamp((wt + 1) / 6, 0, 1), .9)) : 1; g.save(); cam(1.25); g.globalAlpha = clamp((wt + 1) / 3, 0, 1); letter(g, p.name[0], { ...p.word, sc });
      const la = smooth(8, 14, wt), under = p.word.y + 66 * p.size; if (la > 0) { g.globalAlpha = la; letter(g, p.name[1], { x: p.word.x + 2, y: under, h: 15 * p.size, w: 90, rot: p.word.rot, fill: p.pal.word === C.lal ? C.bone : p.pal.trim, block: C.ink, line: C.ink, lineW: .8, depth: [1.6, 2] }); } g.restore();
    }
    if (dripT >= 0) { g.save(); cam(1); drips(g, p, dripT); g.restore(); }
    // the evening light of the field on wet paint, then the surface of the boards
    const rim = arena().rim; g.save(); g.globalCompositeOperation = 'multiply'; g.fillStyle = hexMix('#ffffff', rim, p.cold ? .16 : .2); g.fillRect(0, 0, W, H); g.restore();
    const [lx, ly] = arena().light; g.save(); g.globalCompositeOperation = 'soft-light'; puff(g, lx, ly - 60, 360, rim, .5); g.restore();
    if (flood >= 1) lay(g, top!); else { g.save(); g.globalAlpha = smooth(.5, 1, flood); lay(g, top!); g.restore(); }
  }
  const cutCam = (m: G, fx: number, fy: number, zoom: number) => { const z = 1 + (zoom - 1) * .55; m.translate(fx, fy); m.scale(z, z); m.translate(-fx, -fy); };

  let runs: { key: string; list: { at: Vec2; col: string; edge: string; len: number; w: number; wait: number }[] } | null = null;
  function drips(g: G, p: Plan, t: number) {
    if (runs?.key !== p.key) {
      const r = rng(p.seed + 120), list: NonNullable<typeof runs>['list'] = [], n = p.pts.length - 1, S = p.pal.stroke;
      for (const at of undersides(g, p.placed, 9, p.seed + 121)) list.push({ at, col: p.word.fill, edge: C.ink, len: 34 + r() * 90, w: 2 + r() * 2.4, wait: r() * .4 });
      for (let i = 0; i < 9; i++) { const u = .14 + .7 * (i + r()) / 9, k = Math.floor(u * n), a = p.pts[k], b = p.pts[Math.min(n, k + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, down = Math.abs(b[0] - a[0]) / l; list.push({ at: [a[0], a[1] + p.width * .34 * down], col: S[0], edge: S[2], len: 30 + r() * 100, w: 1.8 + r() * 2.6, wait: r() * .45 }); }
      for (let i = 0; i < 8; i++) list.push({ at: [p.hit[0] + (r() - .5) * 74, p.hit[1] + r() * 22], col: C.lal, edge: '#7d0c0a', len: 50 + r() * 120, w: 2.2 + r() * 3, wait: r() * .3 });
      runs = { key: p.key, list };
    }
    for (const d of runs.list) {
      const k = clamp((t - d.wait) / (1 - d.wait), 0, 1); if (k <= 0) continue; const L = d.len * Math.pow(k, 1.5), [x, y] = d.at, w = d.w * (1 - .3 * k);
      const run = (dx: number, col: string, ww: number) => { g.fillStyle = col; g.beginPath(); g.moveTo(x - ww * 1.5 + dx, y - 1); g.quadraticCurveTo(x - ww * .6 + dx, y + 3, x - ww * .5 + dx, y + 8 + L * .3); g.lineTo(x - ww * .46 + dx, y + L); g.arc(x + dx, y + L, ww * .82, Math.PI, 0, true); g.lineTo(x + ww * .5 + dx, y + 8 + L * .3); g.quadraticCurveTo(x + ww * .6 + dx, y + 3, x + ww * 1.5 + dx, y - 1); g.fill(); };
      run(.9, alpha(C.ink, .5), w * 1.12); run(0, d.edge === C.ink ? d.col : d.edge, w); run(-w * .12, d.col, w * .74); g.fillStyle = 'rgba(255,255,255,.55)'; g.beginPath(); g.arc(x - w * .25, y + L - w * .1, w * .2, 0, TAU); g.fill();
    }
  }

  return {
    reset() { plan = null; built = 0; },
    draw(g, f) {
      const tv = f.state.tasveer; if (!tv) return;
      const b: BeatAt = beatAt(tv.beats, f.state.phaseTick), p = prepare(g, f, tv), white = !f.settings.reduceFlashes;
      if (b.beat === 'black') {
        g.fillStyle = '#000'; g.fillRect(-2, -2, W + 4, H + 4); if (b.tick > 2) cueMark(g, b.tick < b.length - 2 ? 1 : .4);
        if (b.tick > 0 && built < steps.length) steps[built++](p);               // the paint is mixed while nobody is looking
        return;
      }
      if (b.beat === 'flash') {
        // White, then the field. With flashes reduced the painting goes down into the dark instead, and the field comes up.
        const k = b.tick / Math.max(1, b.length - 1); g.fillStyle = white ? '#fffaf0' : '#000'; g.globalAlpha = b.tick < 2 ? 1 : 1 - easeIn(k) * (white ? .97 : 1) - (white ? .03 * k : 0); if (g.globalAlpha > 0) g.fillRect(-2, -2, W + 4, H + 4); g.globalAlpha = 1; return;
      }
      if (b.beat === 'stroke') {
        g.fillStyle = '#000'; g.fillRect(-2, -2, W + 4, H + 4);
        if (built < steps.length && b.tick > 0 && b.tick < 5) steps[built++](p);
        const u = clamp((b.tick + 1) / (b.length * .74), 0, 1), prog = Math.max(.02, progressAt(p.stroke.time, u)), was = progressAt(p.stroke.time, clamp(b.tick / (b.length * .74), 0, 1)), at = stroke(g, p, prog, false);
        flecks(g, p, prog); const off = smooth(.8, .96, b.tick / b.length); if (off < 1) { const e = p.pts[p.pts.length - 1], l = p.pts[p.pts.length - 6], q = Math.hypot(e[0] - l[0], e[1] - l[1]) || 1; handOfThePainter(g, p, [at[0] + (e[0] - l[0]) / q * off * 420, at[1] + (e[1] - l[1]) / q * off * 420], prog, clamp((prog - was) * 20, 0, 1)); }
        return;
      }
      while (built < steps.length) steps[built++](p);
      hoarding(g, p, b.beat === 'hoarding' ? b.tick : tv.beats.hoarding + b.tick, tv.beats.hoarding, b.beat === 'drip' ? b.t : -1);
    },
  };
}

/** Poster clothes: the arena's looks are nearly black against the sunset, and a hoarding is the opposite of that. */
function posterLook(a: FighterLook, id: 0 | 1): FighterLook {
  return id === 0 ? looks(a, { skin: '#b2572b', kurta: '#ecdcb4', cloth: '#1d1a34', turban: C.lal, scarf: C.sarson, hem: C.sarson, steel: '#f4ead2', wood: '#6b3a1c' })
    : looks(a, { skin: '#98a56c', kurta: '#8a9a64', cloth: '#161f2e', turban: C.mor, scarf: '#0f5f5c', hem: null, steel: '#e8ecdc', wood: '#3d2418' });
}
