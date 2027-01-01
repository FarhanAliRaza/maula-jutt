import type { AppState, FighterId, FrameInfo, GameEvent, Ui } from '../core/contracts';
import { createHud, type Hud } from './hud';
import { createLab, type Lab } from './lab';
import { pieces } from './paint';
import { createScreens, scriptClass } from './screens';
import { isRtl, t, type StringKey } from './strings';
import { css } from './style';
import { createTouch, type TouchControls } from './touch';

const OPEN: StringKey[] = ['sayOpen0', 'sayOpen1'], STARE: StringKey[] = ['sayStare0', 'sayStare1'];
const ROAR: [StringKey[], StringKey[]] = [['sayHero0', 'sayHero1', 'sayHero2'], ['sayRival0', 'sayRival1']];
const HOLD = 2.8;                                                // seconds a line stays

export function createUi(): Ui {
  let style: HTMLStyleElement, home: HTMLElement, stage: HTMLElement, game: HTMLElement, touch: TouchControls | null = null;
  let host: HTMLElement | null = null, screens: ReturnType<typeof createScreens> | null = null, subs: HTMLElement, lab: Lab | null = null, gurmukhi = false;
  const hud: Hud = createHud();
  let line: { who: FighterId; key: StringKey; left: number; opener: boolean } | null = null, shown = ''; const said = [0, 0];

  function say(who: FighterId, list: StringKey[], opener = false) { line = { who, key: list[said[who]++ % list.length], left: HOLD, opener }; }
  function listen(e: GameEvent) {
    if (e.type === 'phase' && e.phase === 'stare') say(1, STARE);
    else if (e.type === 'opener' && e.step === 'release') { if (!(line?.opener && line.left > HOLD - 1)) say(0, OPEN, true); }
    else if (e.type === 'roar') { if (!e.opener) say(e.fighter, ROAR[e.fighter]); else if (e.fighter === 0 && !(line?.opener && line.left > HOLD - 1)) say(0, OPEN, true); }
    else if (e.type === 'phase' && (e.phase === 'tasveer' || e.phase === 'over')) line = null;
  }
  function subtitles(f: FrameInfo, app: AppState) {
    if (app.screen === 'duel') { f.events.forEach(listen); if (line && !f.paused && (line.left -= f.dt) <= 0) line = null; }
    else if (app.screen === 'title' || app.screen === 'result') line = null;
    const lang = app.settings.lang, on = !!line && app.settings.subtitles && app.screen === 'duel', id = on ? line!.key + line!.who + lang : '';
    subs.classList.toggle('up', hud.busy());
    if (id === shown) return; shown = id;
    subs.classList.toggle('on', on); if (!on) return;
    subs.className = `subs on ${hud.busy() ? 'up' : ''} ${scriptClass(lang)}`; subs.dir = isRtl(lang) ? 'rtl' : 'ltr'; subs.lang = lang;
    const box = document.createElement('span'), who = document.createElement('b'); who.textContent = t(lang, line!.who ? 'rival' : 'hero'); box.append(who, t(lang, line!.key)); subs.replaceChildren(box);
  }
  /* On a touch screen the menus leave the 16:9 picture and take the whole window, since a picture a hand wide has no room
     for rows a thumb can hit. They go back when a key, a pad or a mouse is used. */
  function fitTouch(app: AppState) {
    const on = app.device === 'touch', parent = on ? game : home;
    if (host!.parentElement !== parent) { parent.append(host!); host!.classList.toggle('touch', on); game.classList.toggle('touch', on); }
    if (!on) { subs.removeAttribute('style'); return; }
    host!.classList.toggle('tall', game.clientHeight > game.clientWidth * .9);
    const s = touch!.layout?.subs; if (!s) return;
    Object.assign(subs.style, { left: s.l + 'px', right: s.r + 'px', top: s.top === null ? '' : s.top + 'px', bottom: s.bottom === null ? '' : `calc(${s.bottom}px + var(--u)*${hud.busy() ? 32 : 9})` });
  }
  /* index.html loads no Gurmukhi face, so fetch one the first time that script is chosen. Until then the system's is used. */
  function gurmukhiFont() {
    if (gurmukhi) return; gurmukhi = true;
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Baloo+Paaji+2:wght@500;700;800&display=swap'; document.head.append(l);
  }

  return {
    mount(root, actions) {
      host = document.createElement('div'); host.className = 'lk';
      style = document.createElement('style'); style.textContent = css(pieces());
      subs = document.createElement('div'); subs.className = 'subs'; subs.setAttribute('aria-live', 'polite');
      host.append(subs); root.append(style, host);
      home = root; stage = root.closest<HTMLElement>('.stage') ?? root; game = stage.parentElement ?? root; touch = createTouch(game, stage);
      /* A long press must not open a menu, nor two fingers zoom, but only on the game and only for fingers. */
      game.addEventListener('contextmenu', e => { if (game.classList.contains('touch')) e.preventDefault(); });
      game.addEventListener('gesturestart', e => e.preventDefault());
      screens = createScreens(host, actions, { teachAgain: () => hud.teachAgain() });
    },
    update(g, f, app, project) {
      if (!host || !screens) return;
      if (app.settings.lang === 'pa-Guru') gurmukhiFont();
      touch!.update(f, app); fitTouch(app);
      screens.show(app, f.state);
      hud.draw(g, f, app, project);
      subtitles(f, app);
      const labOn = app.settings.feelLab && app.screen === 'duel';
      if (labOn) { if (!lab) lab = createLab(); if (!lab.el.isConnected) host.append(lab.el); lab.update(f); } else lab?.el.remove();
    },
    input(frame, app) { touch?.input(frame); screens?.input(frame, app); },
    dispose() { screens?.dispose(); touch?.dispose(); style?.remove(); host?.remove(); host = null; screens = null; },
  };
}
