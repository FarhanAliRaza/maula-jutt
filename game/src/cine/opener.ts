import type { ArenaDef, FrameInfo, OpenerResult, Rig, Vec2 } from '../core/contracts';
import { clamp, easeIn, easeInOut, easeOut, easeOutBack, lerp, rng, smooth, TAU } from '../core/math';
import { tuningGroups } from '../core/tuning';
import { face, type FaceTones } from './face';
import { bars, wear } from './film';
import { alpha, brush, C, type G, H, hatch, type Latin, letter, liner, puff, quad, rays, splat, sunburst, W, type Word } from './paint';
import { LATIN } from './letters.data';
import { inkMan, poseOf } from './poses';
import { closeTones, mixHex } from './tones';

export const BAR = .085;                 // letterbox during the opener and after the duel
const IN = 24, SPLIT = 58;               // stare: tick the slit has shut and his eyes cut in; tick it splits for yours
const SHOUTS: readonly [Word, Latin][] = [['oye', 'OYE!'], ['aaja', 'AA JA!'], ['bharak', 'BHARAK!']];
const VERDICT: Record<NonNullable<OpenerResult>, [Word, Latin]> = { perfect: ['wah', 'HIS NERVE BREAKS'], good: ['changa', 'EVEN'], early: ['chheti', 'TOO SOON'], late: ['der', 'TOO LATE'] };
const num = (key: string, or: number) => tuningGroups().get('sim.opener')?.[key] ?? or;

export interface Opener { walk(g: G, f: FrameInfo): void; stare(g: G, f: FrameInfo): void; roar(g: G, f: FrameInfo, sinceRelease: number): void; clash(g: G, f: FrameInfo): void; reset(): void }

/** A strip of the frame cut on the slant, optionally with a torn, jagged edge. */
interface Band { y0: number; y1: number; slant: number; jag?: number; seed?: number }
function bandPath(b: Band, grow = 0): Path2D {
  const p = new Path2D(), r = rng(b.seed ?? 1), n = b.jag ? 15 : 1, y = (x: number, base: number, d: number) => base + (x / W - .5) * b.slant * d;
  for (let i = 0; i <= n; i++) { const x = -12 + (W + 24) * i / n, j = b.jag ? (i % 2 ? -1 : .7) * b.jag * (.6 + r() * .8) : 0; if (i) p.lineTo(x, y(x, b.y0 - grow, 1) + j); else p.moveTo(x, y(x, b.y0 - grow, 1) + j); }
  for (let i = n; i >= 0; i--) { const x = -12 + (W + 24) * i / n, j = b.jag ? (i % 2 ? 1 : -.7) * b.jag * (.6 + r() * .8) : 0; p.lineTo(x, y(x, b.y1 + grow, -1) + j); }
  p.closePath(); return p;
}

export function createOpener(rig: Rig, arena: () => ArenaDef): Opener {
  let tones: [FaceTones, FaceTones] | null = null, made: ArenaDef | null = null;
  const T = (id: 0 | 1) => { const A = arena(); if (!tones || made !== A) { made = A; tones = [closeTones(A, 0), closeTones(A, 1)]; } return tones[id]; };

  /** One man's eyes in a strip of the frame, with the sky of the field behind his head. */
  function eyes(g: G, b: Band, o: { id: 0 | 1; x: number; s: number; lids: number; brow: number; gaze: number; pupil?: number; tick: number; heat?: number; mouth?: number }) {
    const A = arena(), t = T(o.id), cy = (b.y0 + b.y1) / 2, clip = bandPath(b), sun = o.id === 0 ? W + 10 : -10;
    g.save(); g.clip(clip);
    const base = o.id === 0 ? mixHex('#7a1c14', A.shadow, .3) : mixHex('#4c1f45', A.shadow, .3); g.fillStyle = base; g.fillRect(-20, b.y0 - 40, W + 40, b.y1 - b.y0 + 80);
    puff(g, sun, cy + 14, 330, A.rim, .85); puff(g, sun, cy + 14, 120, '#ffffff', .35);
    const drift = o.tick * .25 * (o.id === 0 ? 1 : -1);
    g.save(); g.translate(drift, 0); hatch(g, -80, b.y0 - 20, W + 160, b.y1 - b.y0 + 40, 0, 46, alpha(mixHex(base, '#000000', .5), .42), 40 + o.id, 210, 5); hatch(g, -80, b.y0 - 20, W + 160, b.y1 - b.y0 + 40, 0, 26, alpha(A.rim, .22), 50 + o.id, 150, 2.4); g.restore();
    face(g, o.x, cy + 9 * o.s / 1.5, o.s, { who: o.id === 0 ? 'hero' : 'rival', tones: t, side: o.id === 0 ? 1 : -1, gaze: o.gaze, lids: o.lids, brow: o.brow, pupil: o.pupil, wind: .7, time: o.tick / 60 });
    if (o.heat) { g.globalCompositeOperation = 'soft-light'; g.globalAlpha = o.heat; g.fillStyle = C.lal; g.fillRect(-20, b.y0 - 40, W + 40, b.y1 - b.y0 + 80); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    // the painter's edge: a dark lip under the top of the strip
    const lip = g.createLinearGradient(0, b.y0 - 6, 0, b.y0 + 22); lip.addColorStop(0, 'rgba(0,0,0,.75)'); lip.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = lip; g.fillRect(-20, b.y0 - 40, W + 40, 70);
    g.restore();
  }
  /** Breath: one brush circle. It closes as the lungs fill, and the ring of ticks around it stands up when full. */
  function ring(g: G, x: number, y: number, R: number, breath: number, tick: number) {
    const full = breath >= 1, beat = full ? 1 + .06 * Math.sin(tick * .55) : 1, pts: Vec2[] = [];
    for (let i = 0; i <= 60; i++) { const a = -Math.PI / 2 - .12 + i / 60 * (TAU + .1), q = R * beat * (1 + .03 * Math.sin(a * 2 + .6)); pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); }
    puff(g, x, y, R * 1.7, '#000000', .55);
    g.save(); g.strokeStyle = alpha(C.bone, .34); g.lineWidth = 1.1; g.setLineDash([2.5, 5]); g.beginPath(); g.arc(x, y, R, 0, TAU); g.stroke(); g.restore();
    if (breath > .01) { brush(g, pts, { w: R * .46, cols: ['#8a1410'], seed: 3, prog: breath, dry: .35, taper: 'ring' }); brush(g, pts, { w: R * .34, cols: [C.sarson, '#ffd467', '#d8901a'], seed: 4, prog: breath, dry: .55, taper: 'ring' }); }
    if (full) { g.save(); g.fillStyle = C.bone; g.beginPath(); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, l = R * (.26 + .1 * Math.sin(tick * .55)), c = Math.cos(a), s = Math.sin(a), q = R * 1.34; g.moveTo(x + c * (q + l), y + s * (q + l)); g.lineTo(x + c * q - s * 2, y + s * q + c * 2); g.lineTo(x + c * q + s * 2, y + s * q - c * 2); } g.fill(); g.restore(); }
  }

  const bandsAt = (tick: number): [Band, Band] => {
    const k = easeOut(clamp((tick - SPLIT) / 9, 0, 1));
    return [{ y0: lerp(118, 46, k), y1: lerp(242, 162, k), slant: 10 }, { y0: lerp(262, 178, k), y1: lerp(270, 292, k), slant: -10 }];
  };

  return {
    reset() { tones = null; },

    walk(g, f) {
      const t = f.state.phaseTick; bars(g, BAR * easeInOut(clamp(t / 40, 0, 1)));
      const inn = easeInOut(clamp((t - 16) / 34, 0, 1)), out = 1 - smooth(150, 196, t); if (inn <= 0 || out <= 0) return;
      g.save(); g.globalAlpha = out;
      // written right to left, as it would be
      const y = 108 - t * .02; g.save(); g.beginPath(); g.rect(lerp(500, 170, inn), 0, 400, 200); g.clip();
      brush(g, quad([452, 144], [330, 132], [186, 145], 30), { w: 11, cols: [C.lal, C.lalDeep, '#e2402c'], seed: 21, dry: .85 });
      letter(g, 'lalkara', { x: 320, y, h: 74, fill: C.sarson, block: C.ink, depth: [2.6, 3.4], line: C.ink, lineW: 1.1, grain: ['rgba(255,244,200,.5)', 'rgba(196,96,10,.4)'] }); g.restore();
      g.globalAlpha = out * smooth(44, 70, t); for (const [w, x] of [['REEL 5', 280], ['LALKARA', 355]] as const) letter(g, w, { x, y: 165, h: 11.5, fill: C.bone, line: C.ink, lineW: .7, block: C.ink, depth: [1.1, 1.5] });
      g.fillStyle = C.sarson; g.save(); g.translate(313, 165); g.rotate(Math.PI / 4); g.fillRect(-2, -2, 4, 4); g.restore();
      g.restore(); wear(g, f.state.tick, .5);
    },

    stare(g, f) {
      const s = f.state, t = s.phaseTick, br = s.opener.breath;
      if (t < IN) { bars(g, lerp(BAR, .345, easeIn(clamp(t / IN, 0, 1)))); return; }
      g.fillStyle = '#000'; g.fillRect(-2, -2, W + 4, H + 4);
      const [a, b] = bandsAt(t), push = 1 + (t - IN) * .0006, hit = Math.pow(clamp(1 - (t - IN) / 7, 0, 1), 2) * 60, hit2 = Math.pow(clamp(1 - (t - SPLIT) / 9, 0, 1), 2) * -90, blink = Math.abs(((t + 40) % 210) - 3) < 3 ? .12 : 1;
      eyes(g, a, { id: 1, x: 388 + hit, s: 1.5 * push, lids: .82 * blink, brow: .85, gaze: -.75, tick: t });
      if (t >= SPLIT) {
        const quiver = br > .5 ? (br - .5) * 1.6 * Math.sin(t * 1.9) : 0;
        eyes(g, b, { id: 0, x: 236 + hit2 + quiver, s: (1.5 + br * .16) * push, lids: lerp(.95, .72, br), brow: lerp(.7, 1.05, br), gaze: .75, tick: t, heat: br * .8 });
        const on = smooth(SPLIT + 6, SPLIT + 22, t); if (on > 0) { g.save(); g.globalAlpha = on; ring(g, 538, 236, 30, br, t); g.restore(); }
      }
      wear(g, s.tick, .7);
    },

    roar(g, f, since) {
      const s = f.state, o = s.opener, t = s.phaseTick;
      if (o.result) { shout(g, f, o.result, since); return; }
      // The hush before the shout: red rises behind him, and all there is to watch is his face.
      const k = easeOut(clamp(t / 9, 0, 1)), fl = o.flinchTick >= 0 ? s.tick - o.flinchTick : -1, live = fl >= 0, win = num('good', 22), left = live ? clamp(1 - fl / win, 0, 1) : 0, snap = live ? Math.pow(clamp(1 - fl / 9, 0, 1), 2) : 0;
      sunburst(g, 388, 150, 20, mixHex('#000000', C.lalDeep, k), mixHex('#000000', '#7d0f0c', k), t * .0035, 7);
      const [a, b] = bandsAt(999), up: Band = { y0: lerp(a.y0, 32, k), y1: lerp(a.y1, 220, k), slant: 14 }, low: Band = { y0: lerp(b.y0, 240, k), y1: lerp(b.y1, 312, k), slant: -8 };
      if (live && left > 0) {
        // The flinch: his strip of the frame bursts into spikes, which close again as the chance goes by.
        const grow = left * easeOutBack(clamp((fl + 1) / 4, 0, 1)); up.jag = 17 * grow; up.seed = 5; up.y0 += 6 * grow; up.y1 -= 6 * grow; up.slant = 14 - 34 * snap;
        spikes(g, 388, 126, grow);
      } else { g.fillStyle = C.ink; g.fill(bandPath(up, 4)); }
      const shock = live ? (fl < win ? 1 : 1 - clamp((fl - win) / 10, 0, 1)) : 0, dx = live ? Math.sin(fl * 2.4) * 10 * snap + 22 * smooth(0, 3, fl) * shock : 0, hush = Math.min(1, t / 60);
      eyes(g, up, { id: 1, x: 388 + dx, s: lerp(1.5, 1.72 + hush * .06, k) * (1 - .05 * shock), lids: lerp(.74, 1.85, shock), brow: lerp(1, -1, shock), gaze: lerp(-.75, -.35, shock), pupil: lerp(1, .5, shock), tick: t });
      if (live && left > 0) marks(g, 388 + dx, 126, fl);
      g.fillStyle = C.ink; g.fill(bandPath(low, 4));
      eyes(g, low, { id: 0, x: 236 + Math.sin(t * 1.9) * .9, s: 1.36, lids: .72, brow: 1.05, gaze: .75, tick: t, heat: .9 });
      ring(g, 538, 277, 23, 1, t); wear(g, s.tick, .7);
    },

    clash(g, f) {
      const s = f.state, t = s.phaseTick, imp = num('impactTick', 12), end = num('clashTicks', 30), res = s.opener.result, calm = f.settings.reduceFlashes;
      if (t < imp - 1) {                                                              // the run in: the scene, seen down a tunnel of speed
        const k = clamp(t / Math.max(1, imp - 2), 0, 1); bars(g, lerp(.13, BAR, k)); rays(g, 320, 222, 60 + Math.floor(t / 2), alpha(C.ink, .85), Math.round(lerp(26, 70, k)), lerp(330, 170, k), 1.2); return;
      }
      const a = t - imp + 1, open = easeIn(clamp((t - (end - 9)) / 9, 0, 1)), paper = calm ? '#1c1512' : C.bone, ink = calm ? '#c9b99c' : C.ink;
      const A: Vec2 = [88, 292], B: Vec2 = [574, 88], n: Vec2 = [-(B[1] - A[1]), B[0] - A[0]], l = Math.hypot(...n), cut = 260 * open;
      // At the end the frame itself comes apart along the stroke and the field is behind it.
      for (const side of open > 0 ? [-1, 1] : [0]) {
        g.save();
        if (side) {
          const p = new Path2D(), e: Vec2 = [(B[0] - A[0]) / l, (B[1] - A[1]) / l], N: Vec2 = [n[0] / l * side, n[1] / l * side]; g.translate(N[0] * cut, N[1] * cut);
          const q = (u: number, v: number): Vec2 => [331 + e[0] * u + N[0] * v, 190 + e[1] * u + N[1] * v]; const r = rng(9);
          p.moveTo(...q(-700, 700)); for (let i = 0; i <= 40; i++) p.lineTo(...q(-700 + i * 35, (r() - .5) * 7)); p.lineTo(...q(700, 700)); p.closePath(); g.clip(p);
        }
        impact(g, f, a, paper, ink, res, A, B); g.restore();
      }
    },
  };

  function spikes(g: G, cx: number, cy: number, k: number) {
    const n = 26; for (const [grow, col] of [[1.05, C.ink], [1, C.sarson], [.93, C.bone]] as const) {
      const q = rng(12); g.fillStyle = col; g.beginPath();
      for (let i = 0; i < n * 2; i++) { const a = i / (n * 2) * TAU, out = i % 2 === 0, e = out ? 1 + .32 * k * (.5 + q()) : .9, x = cx - 40 + Math.cos(a) * 370 * e * grow, y = cy + Math.sin(a) * 112 * (out ? 1 + .75 * k * (.4 + q() * .6) : 1) * grow; if (i) g.lineTo(x, y); else g.moveTo(x, y); }
      g.closePath(); g.fill();
    }
  }
  /** Sweat jumping off his temples. */
  function marks(g: G, cx: number, cy: number, fl: number) {
    const k = easeOut(clamp(fl / 10, 0, 1)); g.save(); g.globalAlpha = 1 - smooth(14, 24, fl); g.lineWidth = 2; g.strokeStyle = C.ink; g.fillStyle = C.bone;
    for (const [a, d, z] of [[-2.65, 250, 1.1], [-2.95, 268, .8], [2.95, 254, .7], [-.5, 236, 1], [-.2, 250, .75]] as const) { const q = d * (.92 + .22 * k), x = cx + Math.cos(a) * q, y = cy + Math.sin(a) * q * .62 + k * k * 10; g.save(); g.translate(x, y); g.rotate(a + Math.PI / 2); g.scale(z, z); g.beginPath(); g.moveTo(0, 13); g.bezierCurveTo(-9, -2, -7, -11, 0, -11); g.bezierCurveTo(7, -11, 9, -2, 0, 13); g.fill(); g.stroke(); g.restore(); }
    g.restore();
  }

  function shout(g: G, f: FrameInfo, res: NonNullable<OpenerResult>, since: number) {
    const s = f.state, a = since, shouted = s.opener.breath >= .98 || res !== 'late', won = res === 'perfect' || res === 'good', [word, latin] = SHOUTS[Math.abs(s.opener.flinchTick < 0 ? 0 : s.opener.flinchTick) % SHOUTS.length];
    const slam = a < 7 ? lerp(1.9, 1, easeOutBack(clamp(a / 6, 0, 1), 1.2)) : 1 + (a - 7) * .0012, shake = Math.max(0, 1 - a / 16), jx = Math.sin(a * 2.7) * 5 * shake, jy = Math.cos(a * 3.3) * 4 * shake;
    const cx = 150, cy = 214, mouth = clamp(a / 3, .3, 1) * (.92 + .08 * Math.sin(a * 1.7));
    sunburst(g, cx, cy, 22, C.lalDeep, C.lal, .1 + a * .004, 3, .03); puff(g, cx, cy, 250, C.sarson, .9);
    // the shout itself, travelling
    for (let i = 0; i < 5; i++) { const R = 120 + i * 88 + (a * 9) % 88, q = clamp(1 - R / 660, 0, 1); if (R < 130) continue; const arc: Vec2[] = Array.from({ length: 49 }, (_, j) => { const u = lerp(-.95, .75, j / 48); return [cx + Math.cos(u) * R, cy + Math.sin(u) * R + Math.sin(j * .5 + i) * 1.6]; }); liner(g, arc, 3 + 10 * q, i % 2 ? C.sarson : C.bone, .05); }
    if (shouted) {
      g.save(); g.translate(jx * .6, jy * .6); face(g, cx - 12, 176, .92 * lerp(1.12, 1, easeOut(clamp(a / 8, 0, 1))), { who: 'hero', tones: T(0), side: 1, gaze: .5, lids: 1.02, brow: 1.05, mouth, wind: 2, time: a / 20 }); g.restore();
      const cutWord = !won ? smooth(13, 19, a) : 0, W0 = { x: 452 + jx, y: 138 + jy, h: 190, w: 350, rot: -7, sc: slam, line: C.ink, lineW: 4, block: C.ink, depth: [7, 9] as Vec2, fill: C.sarson, grain: ['rgba(255,246,206,.55)', 'rgba(196,92,8,.42)'] as const };
      if (won || cutWord <= 0) letter(g, word, W0);
      else for (const side of [-1, 1]) { g.save(); const p = new Path2D(); p.moveTo(260, 240); p.lineTo(660, 50); p.lineTo(660, side < 0 ? -200 : 500); p.lineTo(200, side < 0 ? -200 : 500); p.closePath(); g.translate(side * 7 * cutWord, side * 13 * cutWord); g.clip(p); letter(g, word, W0); g.restore(); }
      letter(g, latin, { x: (res === 'perfect' || res === 'good' ? 452 : 470) + jx, y: 250, h: 21, rot: -5, sc: slam, fill: C.bone, block: C.ink, depth: [2.4, 3] });
    }
    // what it did to him
    if (res === 'perfect') { const p = rig.blend(poseOf(rig, 'flinch', 'recoil'), poseOf(rig, 'reel', 'recoil'), easeOut(clamp(a / 12, 0, 1))); g.save(); splat(g, 540 + a * .4, 330, 34, 5, C.ink, -2.6, 24); inkMan(g, rig, { x: 548 + easeOut(clamp(a / 26, 0, 1)) * 34, ground: 346, scale: 66, facing: -1, pose: p, weapon: 'gandasa', look: arena().looks[1], wind: 2, time: a / 20 }); g.restore(); }
    else if (res === 'good') inkMan(g, rig, { x: 578 + Math.sin(a * 2.1) * 1.4 * shake, ground: 344, scale: 62, facing: -1, pose: poseOf(rig, 'brace', 'guard'), weapon: 'gandasa', look: arena().looks[1], wind: 2, time: a / 20 });
    else {
      // His answer: a cold wedge of the frame, with his own mouth open.
      const k = shouted ? easeOut(clamp((a - 10) / 7, 0, 1)) : 1; if (k > 0) {
        const x0 = lerp(760, shouted ? 330 : -200, k), p = new Path2D(); p.moveTo(x0 + 70, -10); p.lineTo(900, -10); p.lineTo(900, 380); p.lineTo(x0 - 50, 380); p.closePath(); g.save(); g.save(); g.lineWidth = 12; g.strokeStyle = C.ink; g.stroke(p); g.restore(); g.clip(p);
        const hx = shouted ? 496 : 320; sunburst(g, hx, 200, 20, '#08302f', '#0f5552', -a * .004, 5, .03); puff(g, hx, 210, 230, '#9fd0b0', .55);
        const q = shouted ? a - 10 : a; face(g, hx, 168 + Math.sin(q * 2.9) * 3 * Math.max(0, 1 - q / 16), .86, { who: 'rival', tones: T(1), side: -1, gaze: -.5, lids: 1, brow: 1.05, mouth: clamp(q / 4, .2, 1), wind: 2, time: a / 20 });
        g.restore();
      }
    }
    if (a > 9) { const k = clamp((a - 9) / 6, 0, 1), [ar, la] = VERDICT[res], y = 293; g.save();                 // the verdict, on one dry stroke
      const x0 = won ? 232 : 168, bx = LATIN[la].box, w = (bx[2] - bx[0]) * 16 / (bx[3] - bx[1]), x1 = x0 + 76 + w + 34;
      brush(g, quad([x0 - 14, y + 5], [(x0 + x1) / 2, y - 7], [x1, y + 1], 26), { w: 46, cols: [C.ink, '#1a1210'], seed: 14, prog: easeOut(k), dry: .3, taper: 'flat' });
      g.globalAlpha = smooth(.3, 1, k); letter(g, ar, { x: x0 + 36, y: y - 1, h: 30, w: 56, fill: won ? C.sarson : '#7fd0c4' }); letter(g, la, { x: x0 + 76 + w / 2, y: y - 1, h: 16, fill: C.bone, rot: -.6 }); g.restore(); }
    wear(g, s.tick, .8);
  }

  function impact(g: G, f: FrameInfo, a: number, paper: string, ink: string, res: OpenerResult, A: Vec2, B: Vec2) {
    const looks = arena().looks, slide = easeOut(clamp(a / 14, 0, 1)) * 26, k = easeOut(clamp(a / 5, .12, 1));
    g.fillStyle = paper; g.fillRect(-40, -40, W + 80, H + 80); rays(g, 324, 196, 8 + (a < 5 ? a : 5), ink, 74, 176, a < 4 ? 1.5 : 1);
    const ground = 330; g.fillStyle = ink; g.beginPath(); g.moveTo(-40, ground - 1); for (let x = -40; x <= W + 40; x += 16) g.lineTo(x, ground - 1.5 + Math.sin(x * 1.7) * 1.1); g.lineTo(W + 40, H + 40); g.lineTo(-40, H + 40); g.fill();
    brush(g, quad(A, [300, 146], B, 60), { w: 64, cols: [ink], seed: 5, prog: k, dry: .8 });
    const hurtHim = res === 'perfect', hurtYou = res === 'early' || res === 'late', cut = poseOf(rig, 'followH', 'follow'), done = poseOf(rig, 'follow'), hit = poseOf(rig, 'hitLow', 'broken');
    const man = (x: number, facing: 1 | -1, id: 0 | 1, hurt: boolean) => inkMan(g, rig, { x, ground, scale: 108, facing, pose: hurt ? hit : id === 0 ? cut : done, weapon: 'gandasa', look: looks[id], wind: 2.2, time: a / 30 }, ink);
    man(172 - slide, -1, 1, hurtHim); man(478 + slide, 1, 0, hurtYou);
    if (hurtHim || hurtYou) { const x = hurtHim ? 196 - slide : 462 + slide; splat(g, x, 226, 46, 6, C.lal); splat(g, x, 222, 84, 16, C.lal, hurtHim ? -.5 : -2.6, 44); }
    else { const r = rng(4); g.save(); g.translate(322, 188); g.fillStyle = C.lal; g.beginPath(); for (let i = 0; i < 16; i++) { const q = i / 16 * TAU + .1, R = i % 2 ? 9 : 24 + r() * 26; g.lineTo(Math.cos(q) * R, Math.sin(q) * R); } g.fill(); g.restore(); }
  }
}
