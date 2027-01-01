import type { AppActions, AppState, Difficulty, DuelState, InputFrame, Lang, Screen, Settings } from '../core/contracts';
import { Btn, TICK_HZ } from '../core/contracts';
import { clamp } from '../core/math';
import { glyph } from './glyphs';
import { LEVEL_NAME, LEVEL_NOTE, LEVELS, Streak } from './level';
import { MenuNav, Repeater, type RowKind } from './menu';
import { createVertical } from './nav';
import { DISPLAY, NASTA, posterWear, signLetters, titlePoster } from './paint';
import { count, isRtl, LANG_NAMES, LANGS, STRINGS, t, tokens, type StringKey } from './strings';
import { art, markSvg } from './touch-art';
import { why } from './why';

type Sub = 'main' | 'options' | 'controls';
interface Row {
  kind: RowKind; label: string; run?: () => void; gapBefore?: boolean;
  value?: () => string;                                         // choice, dial: the word shown. action: a word that answers the press
  num?: () => number; range?: [number, number, number, number]; // range: min, max, step, default
  note?: () => string;                                          // a small line under the row
  change?: (dir: -1 | 1) => void; set?: (v: number) => void;
}
type Sound = 'move' | 'select' | 'back' | 'reel' | 'card';

export const scriptClass = (l: Lang) => (l === 'pa-Arab' ? 'arab' : l === 'pa-Guru' ? 'guru' : '');
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

/* Ticks a new screen ignores input for. The interval card waits longest: the last blows are still being pressed. */
const LOCK: Partial<Record<Screen, number>> = { result: 40, censor: 12, title: 8, paused: 4, photo: 4 };

export function createScreens(root: HTMLElement, act: AppActions, hud: { teachAgain(): void }) {
  const nav = new MenuNav(), across = new Repeater(), down = new Repeater(), vertical = createVertical(window);
  let key = '', sub: Sub = 'main', screen: Screen = 'boot', el: HTMLElement | null = null, rows: Row[] = [], rowEls: HTMLElement[] = [], syncs: (() => void)[] = [];
  let taught = false, lock = 0, photoFrom: Screen = 'duel', queued: (() => void) | null = null, app: AppState | null = null, resultLine: { won: boolean; state: DuelState; played: Difficulty; offer: ReturnType<Streak['record']> } | null = null;
  const streak = new Streak();
  /* A click counts only if it also began on what is showing, once it was ready. Otherwise a thumb still hitting Vaar as
     the interval card arrives, or the tap that ran the film, would press whatever appeared beneath it. */
  let armed: HTMLElement | null = null;
  const arm = () => { armed = lock <= 0 ? el : null; };
  root.addEventListener('pointerdown', arm, true);
  const meant = (e: MouseEvent) => e.detail === 0 || armed === el;        // detail 0: sent by a screen reader, not by a finger
  const touching = () => app!.device === 'touch';

  /* The interface has no line to the sound module, so it says what happened and lets the app decide. */
  const sound = (s: Sound) => window.dispatchEvent(new CustomEvent('lalkara:ui', { detail: s }));
  const L = (k: StringKey, v?: Record<string, string | number>) => t(app!.settings.lang, k, v);
  const cap = (name: string, named = true) => {
    const g = glyph(app!.device, name, app!.settings.lang);
    if (g.shape === 'touch') { const a = art(name); return a ? `<span class="g touch" style="background:${a.col};color:${a.ink}">${markSvg(name)}${named ? esc(g.label) : ''}</span>` : ''; }
    return `<span class="g ${g.shape}">${esc(g.label)}</span>`;
  };
  const withGlyphs = (s: string) => tokens(s).map(p => ('glyph' in p ? cap(p.glyph) : `<span>${esc(p.text)}</span>`)).join('');

  const tally = () => { const l = app!.settings.lang, n = (v: number) => (isRtl(l) ? count(l, v) : String(v)); return esc(L('tally', { w: n(app!.wins), l: n(app!.losses) })); };
  const go = (to: Sub) => { sub = to; taught = false; };
  const toPhoto = () => { photoFrom = app!.screen; act.photo(true); };
  const leavePhoto = () => { if (photoFrom === 'duel') queued = () => act.resume(); else act.photo(false); };
  const set = (patch: Partial<Settings>) => { act.setSettings(patch); syncs.forEach(s => s()); };

  const pick = <K extends 'lang' | 'arena' | 'difficulty'>(k: K, list: Settings[K][], d: number) => { const n = list.length; set({ [k]: list[(Math.max(0, list.indexOf(app!.settings[k])) + d + n) % n] } as Partial<Settings>); };
  const level = (d: Difficulty) => L(LEVEL_NAME[d]);
  const levelRow = (): Pick<Row, 'value' | 'note' | 'change'> => ({ value: () => level(app!.settings.difficulty), change: d => pick('difficulty', LEVELS, d), note: () => L(LEVEL_NOTE[app!.settings.difficulty]) + (screen === 'paused' ? ' ' + L('nextDuel') : '') });

  /* Full screen may only be asked for inside the tap itself, and a frame that holds the game may refuse it. */
  const canFill = () => touching() && !!document.fullscreenEnabled && !!document.documentElement.requestFullscreen;
  const fill = () => { try { void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen({ navigationUI: 'hide' })).catch(() => {}); } catch { /* refused */ } };
  const onFill = () => syncs.forEach(s => s());
  document.addEventListener('fullscreenchange', onFill);

  /* ---- the lists ---- */
  function optionRows(): Row[] {
    const s = app!.settings;
    const flag = (label: StringKey, k: 'reduceFlashes' | 'subtitles'): Row => ({ kind: 'choice', label: L(label), value: () => L(s[k] ? 'on' : 'off'), change: () => set({ [k]: !s[k] }) });
    const slide = (label: StringKey, k: 'hitstop' | 'shake' | 'master' | 'music' | 'sfx', max: number, def: number): Row => {
      const put = (v: number) => set({ [k]: clamp(Math.round(v * 20) / 20, 0, max) });
      return { kind: 'range', label: L(label), num: () => s[k], range: [0, max, .05, def], change: d => put(s[k] + d * .05), set: put };
    };
    return [
      { kind: 'choice', label: L('optRival'), ...levelRow() },
      flag('optFlashes', 'reduceFlashes'), slide('optHitstop', 'hitstop', 1.5, 1), slide('optShake', 'shake', 1.5, 1),
      slide('optMaster', 'master', 1, .9), slide('optMusic', 'music', 1, .8), slide('optSfx', 'sfx', 1, 1),
      flag('optSubtitles', 'subtitles'),
      { kind: 'choice', label: L('optLang'), value: () => LANG_NAMES[s.lang], change: d => pick('lang', LANGS, d) },
      { kind: 'choice', label: L('optArena'), value: () => L(s.arena === 'field_dawn' ? 'dawn' : 'dusk'), change: () => set({ arena: s.arena === 'field_dawn' ? 'field_dusk' : 'field_dawn' }) },
      { kind: 'action', label: L('optHints'), value: () => (taught ? L('done') : ''), run: () => { hud.teachAgain(); taught = true; syncs.forEach(s => s()); } },
      { kind: 'action', label: L('back'), run: () => go('main'), gapBefore: true },
    ];
  }
  function rowsFor(): Row[] {
    const A = (k: StringKey, run: () => void, gapBefore = false): Row => ({ kind: 'action', label: L(k), run, gapBefore });
    if (sub === 'options') return optionRows();
    if (sub === 'controls') return [A('back', () => go('main'))];
    if (screen === 'title') return [{ kind: 'dial', label: L('start'), run: () => act.startDuel(), ...levelRow() }, A('options', () => go('options')), A('controls', () => go('controls'))];
    if (screen === 'paused') return [A('resume', () => { queued = () => act.resume(); }), A('options', () => go('options')), A('controls', () => go('controls')), A('photo', toPhoto), ...(canFill() ? [{ kind: 'choice' as const, label: L('fullscreen'), value: () => L(document.fullscreenElement ? 'on' : 'off'), change: fill }] : []), A('restart', () => act.startDuel(), true), A('toTitle', () => act.toTitle())];
    if (screen === 'result') {
      const o = resultLine?.offer;
      return [{ ...A('rematch', () => act.startDuel()), value: () => level(app!.settings.difficulty) },
        ...(o ? [{ kind: 'action' as const, label: L('rematchAs', { level: level(o.to) }), run: () => { act.setSettings({ difficulty: o.to }); act.startDuel(); } }] : []),
        A('toTitle', () => act.toTitle())];
    }
    return [];
  }

  /* ---- drawing them ---- */
  function listEl(): HTMLElement {
    const ul = document.createElement('div'); ul.className = 'list'; ul.setAttribute('role', 'menu'); rowEls = []; syncs = [];
    rows.forEach((r, i) => {
      const li = document.createElement('div'); li.className = 'row' + (r.gapBefore ? ' sub' : ''); li.tabIndex = 0;
      const mark = document.createElement('i'), label = document.createElement('span'); mark.className = 'mark'; label.textContent = r.label; li.append(mark, label);
      if (r.kind === 'choice' || r.kind === 'dial') {
        li.setAttribute('role', 'menuitem');
        const v = document.createElement('span'); v.className = 'val'; v.innerHTML = '<span class="arr" data-d="-1">‹</span><span class="word"></span><span class="arr" data-d="1">›</span>'; li.append(v);
        const w = v.querySelector('.word')!; syncs.push(() => { w.textContent = r.value!(); li.setAttribute('aria-label', r.label + ': ' + r.value!()); });
      } else if (r.kind === 'range') {
        li.setAttribute('role', 'slider');
        const [lo, hi, , def] = r.range!, v = document.createElement('span'); v.className = 'val'; v.innerHTML = `<span class="track"><i></i><s style="left:${(def - lo) / (hi - lo) * 100}%"></s><b></b></span><output></output>`; li.append(v);
        const track = v.querySelector<HTMLElement>('.track')!, fill = track.querySelector('i')!, knob = track.querySelector('b')!, out = v.querySelector('output')!;
        li.setAttribute('aria-label', r.label); li.setAttribute('aria-valuemin', String(lo * 100)); li.setAttribute('aria-valuemax', String(hi * 100));
        syncs.push(() => { const n = r.num!(), k = (n - lo) / (hi - lo) * 100 + '%'; fill.style.width = k; knob.style.left = k; out.textContent = Math.round(n * 100) + '%'; li.setAttribute('aria-valuenow', String(Math.round(n * 100))); });
        const at = (e: PointerEvent) => { const b = track.getBoundingClientRect(); r.set!(lo + (hi - lo) * clamp((e.clientX - b.left) / b.width, 0, 1)); };
        /* A finger that lands on a slider may be about to scroll the list, so it sets nothing until it moves sideways or lifts.
           If the list does scroll, the browser cancels the pointer and the slider never hears of it again. */
        let from: number | null = null;
        track.addEventListener('pointerdown', e => { track.setPointerCapture(e.pointerId); choose(i); from = e.pointerType === 'mouse' ? null : e.clientX; if (from === null) at(e); });
        track.addEventListener('pointermove', e => { if (!track.hasPointerCapture(e.pointerId) || (from !== null && Math.abs(e.clientX - from) < 5)) return; from = null; at(e); });
        track.addEventListener('pointerup', e => { if (from !== null) { from = null; at(e); } });
        track.addEventListener('pointercancel', () => { from = null; });
      } else {
        li.setAttribute('role', 'menuitem');
        if (r.value) { const v = document.createElement('span'); v.className = 'val'; v.setAttribute('role', 'status'); li.append(v); syncs.push(() => { v.textContent = r.value!(); }); }
      }
      li.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && nav.index !== i && !e.buttons) choose(i); });
      li.addEventListener('focus', () => { if (nav.index !== i) choose(i); });
      li.addEventListener('click', e => {
        e.stopPropagation(); if (lock > 0 || !meant(e)) return; choose(i);
        const arrow = (e.target as HTMLElement).dataset.d;
        if (r.kind === 'action' || (r.kind === 'dial' && !arrow)) activate(r);
        else if (r.kind !== 'range') { r.change!(arrow === '-1' ? -1 : 1); sound('select'); }
      });
      ul.append(li); rowEls.push(li);
      if (r.note) { const n = document.createElement('div'); n.className = 'note'; n.setAttribute('role', 'status'); ul.append(n); syncs.push(() => { n.textContent = r.note!(); }); }
    });
    syncs.forEach(s => s());
    return ul;
  }
  function choose(i: number) { nav.index = i; nav.grabbed = false; mark(); }
  function mark() {
    rowEls.forEach((e, i) => { e.classList.toggle('sel', i === nav.index); e.classList.toggle('grab', i === nav.index && nav.grabbed); });
    rowEls[nav.index]?.focus({ preventScroll: true });
  }
  function activate(r: Row) { sound(r.label === L('back') ? 'back' : 'select'); r.run?.(); }

  const hints = () => {
    if (touching()) return '';                                   // a finger needs no legend
    const values = rows.some(r => r.kind !== 'action'), back = sub !== 'main' || screen === 'paused';
    return `<div class="hints"><span>${cap('updown')} ${esc(L('hintPick'))}</span>${values ? `<span>${cap('leftright')} ${esc(L('hintChange'))}</span>` : ''}<span>${cap('ok')} ${esc(L('hintOk'))}</span>${back ? `<span>${cap('back')} ${esc(L('hintBack'))}</span>` : ''}</div>`;
  };
  function verbsEl(): HTMLElement {
    const d = document.createElement('div'); d.className = 'verbs';
    const v: [string, StringKey, StringKey][] = [['move', 'move', 'moveNote'], ['vaar', 'vaar', 'vaarNote'], ['heavy', 'heavy', 'heavyNote'], ['rok', 'rok', 'rokNote'], ['dodge', 'dodge', 'dodgeNote'], ['roar', 'bharak', 'bharakNote']];
    d.innerHTML = v.map(([g, n, note]) => `${cap(g, false)}<b>${esc(L(n))}</b><span>${esc(L(note))}</span>`).join('') + '<div class="sep"></div>'
      + (['dum', 'josh', 'taal'] as const).map(k => `<b class="m">${esc(L(k))}</b><span>${esc(L(`${k}Note`))}</span>`).join('');
    return d;
  }
  function board(host: HTMLElement) {
    const b = document.createElement('div'), h = document.createElement('h2'); b.className = 'board' + (sub === 'main' ? ' main' : ' wide' + (sub === 'controls' ? ' tall' : sub === 'options' ? ' long' : ''));
    h.textContent = L(sub === 'main' ? 'paused' : sub); b.append(h); if (sub === 'controls') b.append(verbsEl()); b.append(listEl()); host.append(b);
    host.insertAdjacentHTML('beforeend', hints());
  }

  /* The poster is painted once per size and language, and again when the lettering's fonts arrive. */
  let poster: HTMLCanvasElement | null = null, posterKey = '';
  function paintPoster(): HTMLCanvasElement {
    const k = clamp((root.clientWidth || 1280) * Math.min(2, window.devicePixelRatio || 1) / 640, 1, 3), lang = app!.settings.lang, id = lang + k;
    if (poster && posterKey === id) return poster;
    const c = poster ?? document.createElement('canvas'); poster = c; posterKey = id; c.className = 'art';
    const draw = () => {
      if (posterKey !== id) return;
      c.width = Math.round(640 * k); c.height = Math.round(360 * k); const g = c.getContext('2d')!; g.scale(k, k);
      titlePoster(g, 640, 360);
      const name = t(lang, 'title'), other = lang === 'pa-Arab' ? STRINGS.title.en : STRINGS.title.ar;
      g.save(); g.translate(478, 104); g.rotate(-5 * Math.PI / 180);
      if (lang === 'pa-Arab') signLetters(g, name, 0, 14, 88, NASTA, { maxW: 270, depth: 7, edge: 3.4, split: .55 });
      else signLetters(g, name, 0, 22, lang === 'en' ? 100 : 84, DISPLAY, { maxW: 292, depth: 8, edge: 4 });
      if (lang === 'pa-Arab') signLetters(g, other, 40, 74, 30, DISPLAY, { depth: 3, edge: 1.6, top: '#fff3d4', low: '#fff3d4' });
      else signLetters(g, other, 56, 74, 34, NASTA, { depth: 3, edge: 1.6, top: '#fff3d4', low: '#fff3d4' });
      g.restore();
      posterWear(g, 640, 360);
    };
    draw();
    void Promise.all([document.fonts.load("400 60px 'Rakkas'"), document.fonts.load("700 60px 'Noto Nastaliq Urdu'", 'للکارا'), document.fonts.load("800 60px 'Baloo Paaji 2'", 'ਲਲਕਾਰਾ')]).then(draw, () => {});
    return c;
  }

  function build() {
    el?.remove(); el = null; rows = rowsFor(); rowEls = []; syncs = [];
    const lang = app!.settings.lang, d = document.createElement('div'); d.dir = isRtl(lang) ? 'rtl' : 'ltr'; d.lang = lang;
    const cls = (c: string) => { d.className = `scr ${c} ${scriptClass(lang)}`; };
    if (screen === 'boot') { cls('boot'); d.textContent = L('loading'); }
    else if (screen === 'censor') {
      cls('censor');
      const other = lang === 'en' ? `<span class="other" lang="pa-Arab" dir="rtl">${STRINGS.title.ar}</span>` : '';
      d.innerHTML = `<div class="cert"><div class="head">${esc(L('certHead'))}</div><div class="big">${esc(L('title'))}</div>${other}<dl><dt>${esc(L('certLang'))}</dt><dd>${esc(L('certLangVal'))}</dd><dt>${esc(L('certYear'))}</dt><dd>${lang === 'pa-Arab' ? '۱۹۷۹' : '1979'}</dd><dt>${esc(L('certReels'))}</dt><dd>${esc(L('certReelsVal'))}</dd></dl><p><b>${esc(L('certNote'))}</b>${esc(L('certFlash'))}</p><div class="stamp"><div>${esc(L('certStamp'))}<small>1979</small></div></div></div><div class="any">${esc(L(touching() ? 'anyTap' : 'anyKey'))}</div>`;
      d.addEventListener('click', e => { if (touching() && !meant(e)) return; sound('reel'); act.toTitle(); });
    } else if (screen === 'title') {
      cls('title'); d.append(paintPoster());
      if (sub === 'main') {
        const m = document.createElement('div'); m.className = 'menu'; m.append(listEl()); d.append(m); d.insertAdjacentHTML('beforeend', hints());
        if (app!.wins + app!.losses) d.insertAdjacentHTML('beforeend', `<div class="tally">${tally()}</div>`);
      } else { const v = document.createElement('div'); v.className = 'veil'; board(v); d.append(v); }
    } else if (screen === 'paused') { cls('veil'); board(d); }
    else if (screen === 'photo') { cls('photo'); d.innerHTML = `<div class="tip">${withGlyphs(L(touching() ? 'photoTap' : 'photoHint'))}</div>`; d.addEventListener('click', e => { if (lock <= 0 && meant(e)) leavePhoto(); }); }
    else if (screen === 'result' && resultLine) {
      cls('result'); const { won, state } = resultLine, st = state.stats, sec = Math.round(st.ticks / TICK_HZ), n = (v: number) => String(v);
      const cells: [string, StringKey][] = [[`${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`, 'stTime'], [n(st.hitsLanded[0]), 'stLanded'], [n(st.hitsLanded[1]), 'stTaken'], [n(st.perfectRoks[0] + st.perfectDodges[0]), 'stPerfect'], [n(st.onBeatHits[0]), 'stBeat']];
      const s = document.createElement('div'); s.className = 'slide';
      s.innerHTML = `<div class="int">${esc(L('interval'))}</div><h2>${esc(L(won ? 'won' : 'lost'))}</h2><p class="why">${tokens(why(st, won, lang)).map(p => ('glyph' in p ? cap(p.glyph) : esc(p.text))).join(' ')}</p>${resultLine.offer ? `<p class="offer">${esc(L(resultLine.offer.key, { level: level(resultLine.offer.to) }))}</p>` : ''}<div class="stats">${cells.map(([v, k]) => `<div><b>${v}</b>${esc(L(k))}</div>`).join('')}</div><div class="tally">${esc(L('optRival'))}: ${esc(level(resultLine.played))} · ${tally()}</div>`;
      s.append(listEl()); d.append(s);
    } else return;
    root.prepend(d); el = d; mark();
  }

  return {
    /** Once per rendered frame: make the DOM match the app. */
    show(a: AppState, state: DuelState) {
      app = a;
      if (queued) { const q = queued; queued = null; q(); }       // after the tick, so the press that left a menu is not also a blow
      if (a.screen !== screen) {
        screen = a.screen; sub = 'main'; lock = LOCK[screen] ?? 0; across.block(); down.block();
        if (screen === 'result') { 
          const won = state.winner === 0, played = state.difficulty ?? 'normal', offer = streak.record(won, played);
          /* If he has already changed the level in the options, there is nothing left to suggest. */
          resultLine = { won, state, played, offer: offer && offer.to !== a.settings.difficulty ? offer : null }; sound('card');
        }
        nav.reset([], 0);
      }
      const now = [screen, sub, a.settings.lang, a.device, screen === 'title' ? root.clientWidth : ''].join('/');
      if (now === key) return;
      const same = key.split('/').slice(0, 2).join('/') === now.split('/').slice(0, 2).join('/'), was = key.split('/')[1], index = nav.index;
      key = now; build();
      /* Coming back from options lands on Options, and changing the language keeps your place. */
      const from = same ? index : sub === 'main' && was === 'options' ? 1 : sub === 'main' && was === 'controls' ? 2 : 0;
      nav.reset(rows.map(r => r.kind), from); mark();
    },
    input(f: InputFrame, a: AppState) {
      app = a;
      const move = across.step(f.move), vert = down.step(vertical.sample()), accept = vertical.accept();
      const hit = (b: number) => (f.pressed & b) !== 0;
      if (a.screen === 'duel') { if (hit(Btn.Pause)) act.pause(); else if (hit(Btn.Photo)) toPhoto(); return; }
      if (a.screen !== screen) return;                             // changed since the last frame: not on show yet
      if (lock > 0) { lock--; return; }
      if (a.screen === 'censor') { if (hit(Btn.Any) && a.device !== 'touch') { sound('reel'); act.toTitle(); } return; }
      if (a.screen === 'photo') { if (hit(Btn.Photo | Btn.Pause | Btn.Dodge)) leavePhoto(); return; }
      if (!rows.length) return;
      if (hit(Btn.Photo) && a.screen === 'paused') { toPhoto(); return; }
      const e = nav.step({ move, vert, select: hit(Btn.Light) || accept, back: hit(Btn.Dodge | Btn.Pause) });
      if (!e) return;
      const r = rows[nav.index];
      if (e.type === 'move') { sound('move'); mark(); }
      else if (e.type === 'adjust') { r.change!(isRtl(a.settings.lang) && r.kind !== 'range' ? (-e.dir as -1 | 1) : e.dir); sound('move'); }
      else if (e.type === 'cycle') { r.change!(1); sound('select'); }
      else if (e.type === 'grab' || e.type === 'drop') { sound('select'); mark(); }
      else if (e.type === 'select') activate(r);
      else if (e.type === 'back') {
        if (sub !== 'main') { sound('back'); go('main'); }
        else if (a.screen === 'paused') { sound('back'); queued = () => act.resume(); }
        else if (a.screen === 'result' && hit(Btn.Pause)) { sound('back'); act.toTitle(); }
      }
    },
    dispose() { vertical.dispose(); root.removeEventListener('pointerdown', arm, true); document.removeEventListener('fullscreenchange', onFill); el?.remove(); },
  };
}
