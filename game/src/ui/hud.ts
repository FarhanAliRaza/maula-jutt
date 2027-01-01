import type { AppState, FighterId, FrameInfo, GameEvent, Lang, Vec2 } from '../core/contracts';
import { approach, clamp, easeOut, rng, TAU } from '../core/math';
import { Coach, type HintId } from './coach';
import { glyph } from './glyphs';
import { C, NASTA } from './paint';
import { isRtl, t, tokens, type StringKey } from './strings';
import { art, drawMark } from './touch-art';

type G = CanvasRenderingContext2D;
type Project = (x: number, y: number) => Vec2;

const BODY: Record<Lang, string> = { en: "'Alegreya Sans',system-ui,sans-serif", 'pa-Arab': NASTA, 'pa-Guru': "'Baloo Paaji 2','Noto Sans Gurmukhi','Gurmukhi MN','Raavi',sans-serif" };
const DISP: Record<Lang, string> = { en: "'Rakkas',Georgia,serif", 'pa-Arab': NASTA, 'pa-Guru': BODY['pa-Guru'] };
const MONO = "'IBM Plex Mono',ui-monospace,monospace";
/* Nastaliq sits small and low for its point size, so each script gets its own scale. */
const SIZE: Record<Lang, number> = { en: 1, 'pa-Arab': .86, 'pa-Guru': .94 };

const TOP = 15, EDGE = 18, LONGEST = 260;        // px of the longer breath. The other is drawn to the same scale, so a bigger man has a longer line
const FADE = { hold: 2.2, half: .35, rest: .32 };   // seconds a meter stays up after it changed, how fast it fades, and to what
const LESSON = ['vaar', 'heavy', 'rok', 'dodge', 'roar'] as const;
const LESSON_NAME: Record<typeof LESSON[number], StringKey> = { vaar: 'vaar', heavy: 'heavy', rok: 'rok', dodge: 'dodge', roar: 'bharak' };
const LEARNT_KEY = 'lalkara.moves.v1', HINTS_KEY = 'lalkara.hints.v1', ASKED_KEY = 'lalkara.hints.asked.v1';
const HINT: Record<HintId, StringKey> = { rok: 'cRok', tap: 'cTap', glow: 'cGlow', breath: 'cBreath', bharak: 'cBharak' };
const TAAL_X = 320;                              // Shamsher's breath line is the longer, and still ends well short of here

class Meter { shown = 1; lag = 1; stir = 0; alpha = 0; jolt = 0; }

export interface Hud { /** True while prompts hold the bottom line, so subtitles sit above them. */ busy(): boolean; /** Forget what the player has learnt, so every hint may show again. */ teachAgain(): void; draw(g: G, f: FrameInfo, app: AppState, project: Project): void; }

export function createHud(): Hud {
  const dum: [Meter, Meter] = [new Meter(), new Meter()];
  let joshSeen = 0, joshAlpha = 0, joshStir = 0, clock = 0, lastTick = -1;
  let pop: { pip: number; at: number; gained: boolean } | null = null, taalAt = -9;
  let flinchAt = -9, usedRoarFree = false;
  let big = 1;                                                   // lettering grows on a phone held upright, where the whole picture is a hand wide
  let promptAlpha = 0, lessonAlpha = 0, fightTime = 0;
  let learnt = false; try { learnt = !!localStorage.getItem(LEARNT_KEY); } catch { /* private mode: teach again */ }
  const done = new Set<string>(); const doneAt: Record<string, number> = {};
  /* Broken shards keep one fixed scatter, so they look like a thing that broke and not like noise. */
  const shards = (() => { const r = rng(7); return Array.from({ length: 9 }, () => [r() * 2 - 1, r() * 2 - 1, .5 + r() * .5]); })();

  const coach = new Coach({
    load: () => { try { return localStorage.getItem(HINTS_KEY); } catch { return null; } },
    save: s => { try { if (s === null) localStorage.removeItem(HINTS_KEY); else localStorage.setItem(HINTS_KEY, s); } catch { /* it will teach again next time */ } },
  });

  /* At the hardest level nobody talks to you, unless you have asked for the hints yourself. */
  let asked = false; try { asked = !!localStorage.getItem(ASKED_KEY); } catch { /* fine */ }

  const finishLesson = () => { if (learnt) return; learnt = true; try { localStorage.setItem(LEARNT_KEY, '1'); } catch { /* fine */ } };

  function onEvent(e: GameEvent) {
    if (e.type === 'josh' && e.fighter === 0) { pop = { pip: e.gained ? e.pips - 1 : e.pips, at: clock, gained: e.gained }; joshStir = clock; }
    else if (e.type === 'hit') { dum[e.target].jolt = clock; dum[e.target].stir = clock; if (e.onBeat && e.attacker === 0) taalAt = clock; }
    else if (e.type === 'opener') { if (e.step === 'flinch') flinchAt = clock; }
    else if (e.type === 'dumRecover' && e.fighter === 0 && e.how === 'roar') usedRoarFree = true;
    else if (e.type === 'duelEnd') finishLesson();
  }

  /* ---- pieces ---- */
  function text(g: G, s: string, x: number, y: number, px: number, lang: Lang, o: { col?: string; align?: CanvasTextAlign; disp?: boolean; mono?: boolean; edge?: number } = {}) {
    g.font = `${o.disp || o.mono ? '' : '700 '}${px * (o.mono ? 1 : SIZE[lang])}px ${o.mono ? MONO : o.disp ? DISP[lang] : BODY[lang]}`;
    g.textAlign = o.align ?? 'left'; g.textBaseline = 'alphabetic'; g.direction = isRtl(lang) && !o.mono ? 'rtl' : 'ltr';
    g.lineJoin = 'round'; g.lineWidth = o.edge ?? px * .3; g.strokeStyle = 'rgba(14,10,8,.82)'; g.strokeText(s, x, y);
    g.fillStyle = o.col ?? C.bone; g.fillText(s, x, y);
  }
  function key(g: G, name: string, x: number, y: number, px: number, app: AppState, down = 0): number {
    const k = glyph(app.device, name, app.settings.lang);
    if (k.shape === 'touch') return touchKey(g, name, k.label, x, y, px, app, down);
    g.font = `500 ${px}px ${MONO}`; g.direction = 'ltr';
    const h = px * 1.55, w = Math.max(h, g.measureText(k.label).width + px * .9), r = k.shape === 'round' ? h / 2 : k.shape === 'wide' ? h * .42 : px * .24, top = y - h * .72 + down * 1.2;
    g.fillStyle = C.ink; g.beginPath(); g.roundRect(x - 1.2, top - 1.2, w + 2.4, h + (k.shape === 'key' ? 3.8 : 2.4), r + 1); g.fill();
    if (k.shape === 'key') { g.fillStyle = '#8d7a5c'; g.beginPath(); g.roundRect(x, top + 1.4 * (1 - down), w, h, r); g.fill(); }
    g.fillStyle = down ? C.sarson : C.bone; g.beginPath(); g.roundRect(x, top, w, h, r); g.fill();
    g.fillStyle = C.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(k.label, x + w / 2, top + h / 2 + px * .06);
    return w;
  }
  /** The on-screen button, small: its colour, its mark and its name. */
  function touchKey(g: G, name: string, label: string, x: number, y: number, px: number, app: AppState, down: number): number {
    const a = art(name), w = keyWidth(g, name, px, app), h = px * 1.9, top = y - h * .68 + down * 1.2, lang = app.settings.lang; if (!a) return w;
    g.beginPath(); g.moveTo(x + h * .3, top + 1); g.lineTo(x + w - h * .22, top - .5); g.quadraticCurveTo(x + w + 1, top + h * .3, x + w - h * .16, top + h); g.lineTo(x + h * .25, top + h - .8); g.quadraticCurveTo(x - 1.5, top + h * .55, x + h * .3, top + 1); g.closePath();
    g.lineJoin = 'round'; g.strokeStyle = down ? C.sarson : C.ink; g.lineWidth = 3; g.stroke(); g.fillStyle = a.col; g.fill();
    drawMark(g, name, x + px * .3, top + h * .1, h * .92);
    if (label) { g.font = touchFont(px, lang); g.direction = isRtl(lang) ? 'rtl' : 'ltr'; g.fillStyle = a.ink; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(label, x + px * .3 + h * .98, y); }
    return w;
  }
  const touchFont = (px: number, lang: Lang) => `700 ${px * 1.1 * SIZE[lang]}px ${BODY[lang]}`;
  const keyWidth = (g: G, name: string, px: number, app: AppState) => {
    const lang = app.settings.lang, k = glyph(app.device, name, lang);
    if (k.shape === 'touch') { g.font = touchFont(px, lang); g.direction = isRtl(lang) ? 'rtl' : 'ltr'; return px * .6 + px * 1.9 * .98 + (k.label ? g.measureText(k.label).width + px * .35 : 0); }
    g.font = `500 ${px}px ${MONO}`; return Math.max(px * 1.55, g.measureText(k.label).width + px * .9);
  };
  /** The size a line can have here: the asked size, larger on a small picture, smaller if it would run off it. */
  const fitted = (g: G, s: string, px: number, lang: Lang, app: AppState) => { const want = px * big, w = promptWidth(g, s, want, lang, app); return w > 590 ? want * 590 / w : want; };

  function measure(g: G, s: string, px: number, lang: Lang, app: AppState) {
    const parts = tokens(s), gap = px * .45, tf = `700 ${px * SIZE[lang]}px ${BODY[lang]}`;
    const ws = parts.map(p => { if ('glyph' in p) return keyWidth(g, p.glyph, px * .86, app); g.font = tf; g.direction = isRtl(lang) ? 'rtl' : 'ltr'; return g.measureText(p.text).width; });
    const gaps = parts.map((_, i) => { const n = parts[i + 1]; return !n ? 0 : 'text' in n && /^[!.:،۔।]/.test(n.text) ? 2 : gap; });
    return { parts, ws, gaps, total: ws.reduce((a, b) => a + b, 0) + gaps.reduce((a, b) => a + b, 0) };
  }
  const promptWidth = (g: G, s: string, px: number, lang: Lang, app: AppState) => measure(g, s, px, lang, app).total;
  /** A line of words and key glyphs, centred on cx. Reads right to left in Shahmukhi. */
  function prompt(g: G, s: string, cx: number, y: number, px: number, lang: Lang, app: AppState, down = 0, col = C.bone) {
    const { parts, ws, gaps, total } = measure(g, s, px, lang, app), rtl = isRtl(lang);
    let x = clamp(cx - total / 2, 6, 634 - total);
    const order = parts.map((_, i) => (rtl ? parts.length - 1 - i : i));
    for (const i of order) { const p = parts[i]; if ('glyph' in p) key(g, p.glyph, x, y, px * .86, app, down); else text(g, p.text, x, y, px, lang, { col, align: 'left' }); x += ws[i] + (rtl ? gaps[i - 1] ?? 0 : gaps[i]); }
    return total;
  }

  /** The line of breath: a tapered brush stroke that rises and falls, thick at the outer edge. dir 1 grows to the right. */
  function breath(g: G, x: number, y: number, len: number, full: number, h: number, dir: 1 | -1, wob: number) {
    if (len < .5) return;
    const at = (d: number) => h * (1 - .55 * d / full), N = 18;
    g.beginPath(); g.moveTo(x, y - at(0));
    for (let i = 1; i <= N; i++) { const d = len * i / N; g.lineTo(x + dir * d, y - at(d) - Math.sin(d * .12 + wob * 3) * wob * .5 * (d / full)); }
    const e = len + Math.min(7, len * .2) * (.6 + .4 * Math.sin(wob));      // the ragged end of the stroke
    g.lineTo(x + dir * e, y - at(len) * .1); g.lineTo(x + dir * (len + 1), y + at(len) * .35); g.lineTo(x + dir * e * .985, y + at(len) * .8);
    for (let i = N; i >= 0; i--) { const d = len * i / N; g.lineTo(x + dir * d, y + at(d) - Math.sin(d * .15 + 1 + wob * 2) * wob * .35 * (d / full)); }
    g.closePath(); g.fill();
  }

  function drawDum(g: G, id: FighterId, f: FrameInfo, app: AppState) {
    const s = f.state.fighters[id], m = dum[id], lang = app.settings.lang, dir = id === 0 ? 1 : -1, x = id === 0 ? EDGE : 640 - EDGE;
    const full = LONGEST * s.dumMax / Math.max(f.state.fighters[0].dumMax, f.state.fighters[1].dumMax), k = clamp(s.dum / s.dumMax, 0, 1), broken = s.action === 'broken', low = k < .3 && !broken;
    const j = Math.max(0, 1 - (clock - m.jolt) / .18), y = TOP + (f.settings.shake ? Math.sin(clock * 90) * 1.4 * j * Math.min(1, f.settings.shake) : 0);
    g.save(); g.globalAlpha = m.alpha;
    g.fillStyle = broken ? 'rgba(14,10,8,.42)' : 'rgba(14,10,8,.72)'; breath(g, x - dir * 2.5, y, full + 5, full + 5, 6.2, dir, 0);
    if (broken) {
      /* No line left to read: the stroke lies in pieces, and a word says so. */
      const n = shards.length, w = full / n;
      for (let i = 0; i < n; i++) {
        const [a, b, c] = shards[i], drift = 2 + Math.sin(clock * 3 + i) * .6;
        g.save(); g.translate(x + dir * (i + .5) * w, y + b * drift + 1); g.rotate(a * .55); g.fillStyle = i % 3 ? '#8f110d' : C.lal;
        g.beginPath(); g.moveTo(-w * .36 * c, -4.8); g.lineTo(w * .34, -2.2 * c); g.lineTo(w * .18, 4.6); g.lineTo(-w * .42, 1.8); g.closePath(); g.strokeStyle = C.ink; g.lineWidth = 2; g.stroke(); g.fill(); g.restore();
      }
      const pulse = .5 + .5 * Math.sin(clock * 9);
      g.save(); g.translate(x + dir * full * .72, y + 18); g.rotate(-.03 * dir);
      text(g, t(lang, 'broken'), 0, 0, 13, lang, { disp: true, align: 'center', col: pulse > .5 ? C.sarson : C.bone, edge: 4 }); g.restore();
    } else {
      const calm = .35 + .65 * Math.sin(clock * (low ? 7 : 1.7) + id * 2) ** 2;      // short of breath, it pants
      g.fillStyle = C.lal; if (m.lag > m.shown + .004) breath(g, x, y, full * m.lag, full, 4.1, dir, 0);
      g.fillStyle = low ? '#ffd75a' : C.bone; breath(g, x, y, full * m.shown, full, 3.5 + calm * .7, dir, low ? 2.2 : 0);
      if (low) { g.strokeStyle = C.lal; g.lineWidth = 1.1; const e = x + dir * (full * m.shown + 11); for (let i = 0; i < 3; i++) { g.globalAlpha = m.alpha * (1 - i * .28) * calm; g.beginPath(); g.moveTo(e + dir * i * 4.5, y - 4 + i); g.quadraticCurveTo(e + dir * (i * 4.5 + 3), y, e + dir * i * 4.5, y + 4 - i); g.stroke(); } g.globalAlpha = m.alpha; }
    }
    /* whose breath it is: a knot of turban cloth at the outer end, and a name */
    g.fillStyle = C.ink; g.beginPath(); g.ellipse(x, y, 6.4, 7.6, dir * .4, 0, TAU); g.fill();
    g.fillStyle = id === 0 ? C.lal : C.mor; g.beginPath(); g.ellipse(x, y, 5, 6.2, dir * .4, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(14,10,8,.55)'; g.lineWidth = 1; for (const o of [-2, 1.4]) { g.beginPath(); g.moveTo(x - 4.4, y + o + 1.4 * dir); g.quadraticCurveTo(x, y + o - 1.6, x + 4.4, y + o - 1.4 * dir); g.stroke(); }
    text(g, t(lang, id === 0 ? 'hero' : 'rival'), id === 0 ? EDGE + 50 : 640 - EDGE + 4, TOP + (isRtl(lang) ? 21 : 18) + (big - 1) * 7, (isRtl(lang) ? 11 : 9.5) * big, lang, { disp: true, align: id === 0 ? 'left' : 'right', edge: 2.6 });
    g.restore();
  }

  function diamond(g: G, x: number, y: number, r: number) { g.beginPath(); g.moveTo(x, y - r * 1.15); g.lineTo(x + r, y); g.lineTo(x, y + r * 1.15); g.lineTo(x - r, y); g.closePath(); }

  function drawJosh(g: G, f: FrameInfo) {
    const josh = f.state.fighters[0].josh;
    g.save(); g.globalAlpha = joshAlpha;
    for (let i = 0; i < 3; i++) {
      const x = EDGE + 3 + i * 14, y = TOP + 15, k = clamp(josh - i, 0, 1), r = 5.2;
      g.fillStyle = 'rgba(14,10,8,.8)'; diamond(g, x, y, r + 1.8); g.fill();
      g.strokeStyle = k >= 1 ? '#ffe9a0' : 'rgba(240,230,210,.75)'; g.lineWidth = .9; diamond(g, x, y, r); g.stroke();
      if (k > 0) { g.save(); diamond(g, x, y, r - .4); g.clip(); g.fillStyle = k >= 1 ? C.sarson : '#a87a1c'; g.fillRect(x - r, y + r * 1.15 - r * 2.3 * k, r * 2, r * 2.3 * k); g.restore(); }
      if (k >= 1) { g.fillStyle = C.ink; diamond(g, x, y, 1.5); g.fill(); }        // a full pip has an eye, a part-full one does not
      if (pop && pop.pip === i) { const a = (clock - pop.at) / .45; if (a < 1) { g.save(); g.globalAlpha = (1 - a) * joshAlpha; g.strokeStyle = pop.gained ? C.sarson : C.bone; g.lineWidth = 2 * (1 - a) + .4; diamond(g, x, y, r + (pop.gained ? 11 : 6) * easeOut(a)); g.stroke(); g.restore(); } }
    }
    g.restore();
  }

  /** The beat, between the two breaths where the eye already goes. A ring closes on a drumhead and fills it in the window. */
  function drawTaal(g: G, f: FrameInfo, app: AppState) {
    const b = f.state.beat, x = TAAL_X, y = 21, stop = b.drummer === 'stop', hit = 1 - (clock - taalAt) / .7;
    g.save(); g.globalAlpha = stop ? .55 : 1;
    g.fillStyle = 'rgba(14,10,8,.78)'; g.beginPath(); g.arc(x, y, 17, 0, TAU); g.fill();
    if (stop) { g.strokeStyle = C.bone; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 7, y); g.lineTo(x + 7, y); g.stroke(); g.restore(); return; }
    if (b.onBeat) {
      g.fillStyle = g.strokeStyle = C.sarson; g.beginPath(); g.arc(x, y, 9.5, 0, TAU); g.fill();
      g.lineWidth = 2.2; g.lineCap = 'round'; for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + TAU / 16; g.beginPath(); g.moveTo(x + Math.cos(a) * 12, y + Math.sin(a) * 12); g.lineTo(x + Math.cos(a) * 15.5, y + Math.sin(a) * 15.5); g.stroke(); }
      g.fillStyle = C.ink; g.beginPath(); g.arc(x, y, 3, 0, TAU); g.fill();
    } else {
      g.strokeStyle = C.bone; g.lineWidth = 1.6; g.beginPath(); g.arc(x, y, 6.5, 0, TAU); g.stroke();
      g.lineWidth = 2; g.globalAlpha *= .3 + .7 * b.phase; g.beginPath(); g.arc(x, y, 16 - 9.5 * b.phase, 0, TAU); g.stroke();
    }
    if (hit > 0) { g.globalAlpha = Math.min(1, hit * 2); text(g, t(app.settings.lang, 'taal'), x, y + 33 - 4 * hit, 14, app.settings.lang, { disp: true, align: 'center', col: C.sarson, edge: 4 }); }
    g.restore();
  }

  /** The coach's line, on a strip of ink under the meters: clear of both men, and of the subtitles below. */
  function drawCoach(g: G, id: HintId, alpha: number, app: AppState) {
    const lang = app.settings.lang, s = t(lang, HINT[id]), px = fitted(g, s, isRtl(lang) ? 15 : 14, lang, app), k = px / (isRtl(lang) ? 15 : 14), y = 73 + (k - 1) * 16;
    const w = promptWidth(g, s, px, lang, app), top = y - (isRtl(lang) ? 20 : 16) * k, h = (isRtl(lang) ? 32 : 25) * k;
    g.save(); g.globalAlpha = alpha; g.translate(0, (1 - alpha) * -4);
    g.fillStyle = 'rgba(14,10,8,.84)'; g.beginPath(); g.moveTo(320 - w / 2 - 16, top + 1.5); g.lineTo(320 + w / 2 + 13, top); g.lineTo(320 + w / 2 + 17, top + h - 2); g.lineTo(320 - w / 2 - 12, top + h); g.closePath(); g.fill();
    g.strokeStyle = id === 'glow' ? '#ff4a32' : C.sarson; g.lineWidth = 2; g.lineCap = 'round'; g.beginPath(); g.moveTo(320 - w / 2 - 10, top + h - .6); g.quadraticCurveTo(320, top + h + 1.6, 320 + w / 2 + 14, top + h - 2); g.stroke();
    prompt(g, s, 320, y, px, lang, app); g.restore();
  }

  function drawFightPrompts(g: G, f: FrameInfo, app: AppState, project: Project) {
    const [me, him] = f.state.fighters, lang = app.settings.lang, bob = Math.sin(clock * 6) * 1.2;
    if (him.action === 'broken' && !['broken', 'hit', 'stagger', 'finisher'].includes(me.action)) {
      const p = project(him.x, 2.45), y = clamp(p[1], 66, 300) + bob, x = clamp(p[0], 60, 580);
      const w = prompt(g, t(lang, 'pFinish'), x, y, 17 * big, lang, app, me.action === 'heavyCharge' ? 1 : 0, '#ffd75a');
      g.strokeStyle = C.lal; g.lineWidth = 2.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - w / 2, y + 10); g.quadraticCurveTo(x, y + 13, x + w / 2 + 6, y + 8.5); g.stroke();
    }
    if (me.action === 'broken' && me.josh >= 1 && !usedRoarFree) { const p = project(me.x, 2.45); prompt(g, t(lang, 'pBreakFree'), clamp(p[0], 80, 560), clamp(p[1], 66, 300) + bob, 15 * big, lang, app, 0, '#ffd75a'); }
  }

  function drawOpener(g: G, f: FrameInfo, app: AppState) {
    const s = f.state, lang = app.settings.lang, o = s.opener, y = 347; let key: StringKey | null = null;
    if (s.phase === 'walk') key = s.phaseTick > 40 ? 'pWalk' : null;
    else if ((s.phase === 'stare' || s.phase === 'roar') && !o.result) key = clock - flinchAt < .6 ? 'pRelease' : o.breath >= .15 || s.phase === 'roar' ? 'pWait' : 'pBreath';
    promptAlpha = approach(promptAlpha, key ? 1 : 0, f.dt, .08);
    if (key && promptAlpha > .02) {
      g.save(); g.globalAlpha = promptAlpha;
      if (key === 'pRelease') { g.translate(320, y); const a = Math.max(0, 1 - (clock - flinchAt) / .12); g.scale(1 + a * .35, 1 + a * .35); g.translate(-320, -y); prompt(g, t(lang, key), 320, y, 19 * big, lang, app, 0, '#ffd75a'); }
      else prompt(g, t(lang, key), 320, y, fitted(g, t(lang, key), 13, lang, app), lang, app, key === 'pWait' ? 1 : key === 'pBreath' ? +(Math.sin(clock * 5) > .3) : 0);
      g.restore();
    }
    // the outcome of the lalkara is lettered into the picture by the cinematics, so nothing is printed here
  }

  /** First duel only: the five verbs along the ground, each struck through with the brush once it has been used. */
  function drawLesson(g: G, app: AppState, quiet: boolean, dt: number) {
    lessonAlpha = approach(lessonAlpha, quiet ? 0 : 1, dt, .18);
    if (lessonAlpha < .02) return;
    const lang = app.settings.lang, px = 11, y = 348, gap = 20;
    const ws = LESSON.map(k => { const w = keyWidth(g, k, px * .9, app); g.font = `700 ${px * SIZE[lang]}px ${BODY[lang]}`; return [w, g.measureText(t(lang, LESSON_NAME[k])).width]; });
    const total = ws.reduce((a, [k, w]) => a + k + 5 + w, 0) + gap * (LESSON.length - 1);
    let x = 320 - total / 2; const list = isRtl(lang) ? LESSON.map((_, i) => LESSON.length - 1 - i) : LESSON.map((_, i) => i);
    for (const i of list) {
      const k = LESSON[i], [kw, tw] = ws[i], used = done.has(k); g.save(); g.globalAlpha = lessonAlpha * (used ? .5 : 1);
      key(g, k, x, y, px * .9, app); text(g, t(lang, LESSON_NAME[k]), x + kw + 5, y, px, lang);
      if (used) { const a = clamp((clock - doneAt[k]) / .2, 0, 1); g.globalAlpha = lessonAlpha; g.strokeStyle = C.lal; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - 3, y - 1); g.lineTo(x - 3 + (kw + tw + 11) * a, y - 1 - 5 * a); g.stroke(); }
      g.restore(); x += kw + 5 + tw + gap;
    }
  }

  return {
    busy: () => promptAlpha > .1 || lessonAlpha > .1,
    teachAgain() { coach.forget(); learnt = false; asked = true; fightTime = 0; done.clear(); try { localStorage.removeItem(LEARNT_KEY); localStorage.setItem(ASKED_KEY, '1'); } catch { /* fine */ } },
    draw(g, f, app, project) {
      const s = f.state;
      if (s.tick < lastTick) {                                   // a new duel
        coach.newDuel(); pop = null; flinchAt = taalAt = -9; usedRoarFree = false; fightTime = 0;
        for (const id of [0, 1] as const) { const m = dum[id]; m.shown = m.lag = s.fighters[id].dum / s.fighters[id].dumMax; m.stir = clock; }
      }
      lastTick = s.tick;
      if (app.screen !== 'duel') return;                         // nothing over menus, and nothing at all in a photograph
      big = app.device === 'touch' ? clamp(640 / (g.canvas.clientWidth || 640), 1, 1.5) : 1;
      const dt = f.paused ? 0 : f.dt; clock += dt;
      for (const e of f.events) onEvent(e);
      if (s.phase === 'tasveer') { dum[0].alpha = dum[1].alpha = joshAlpha = lessonAlpha = 0; return; }   // the painting has the screen to itself

      const fight = s.phase === 'fight';
      for (const id of [0, 1] as const) {
        const F = s.fighters[id], m = dum[id], k = clamp(F.dum / F.dumMax, 0, 1);
        if (Math.abs(k - m.shown) > .002 && k < m.shown - .002) m.stir = clock;
        if (F.action === 'broken' || k < .3) m.stir = clock;
        m.shown = approach(m.shown, k, dt, .03);
        if (clock - m.jolt > .45 || m.lag < m.shown) m.lag = approach(m.lag, m.shown, dt, .12);
        if (m.lag < m.shown) m.lag = m.shown;
        m.alpha = approach(m.alpha, !fight ? 0 : clock - m.stir < FADE.hold ? 1 : k > .985 ? FADE.rest : .55, dt, fight && m.alpha < .3 ? .1 : FADE.half);
      }
      const josh = s.fighters[0].josh; if (Math.abs(josh - joshSeen) > .01) { joshSeen = josh; joshStir = clock; }
      joshAlpha = approach(joshAlpha, !fight ? 0 : clock - joshStir < FADE.hold ? 1 : josh >= 1 ? .7 : FADE.rest, dt, joshAlpha < .3 ? .1 : FADE.half);

      if (dum[0].alpha > .01) { drawDum(g, 0, f, app); drawDum(g, 1, f, app); }
      if (joshAlpha > .01) drawJosh(g, f);
      if (fight) { drawTaal(g, f, app); drawFightPrompts(g, f, app, project); }
      drawOpener(g, f, app);
      const hint = coach.update(f); if (hint && (s.difficulty !== 'hard' || asked)) drawCoach(g, hint.id, hint.alpha, app);

      if (!learnt) {
        if (fight) {
          fightTime += dt; const a = s.fighters[0].action;
          const used = a.startsWith('light') ? 'vaar' : a === 'heavy' ? 'heavy' : a === 'guard' || a === 'parry' || a === 'guardHit' ? 'rok' : a === 'dodge' ? 'dodge' : a === 'roar' ? 'roar' : null;
          if (used && !done.has(used)) { done.add(used); doneAt[used] = clock; }
          if (fightTime > 60 || (done.size === LESSON.length && clock - Math.max(...Object.values(doneAt)) > 1.5)) finishLesson();
        }
      }
      drawLesson(g, app, app.device === 'touch' || learnt || !fight || s.fighters[1].action === 'broken', dt);
    },
  };
}
