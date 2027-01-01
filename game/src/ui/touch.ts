import type { AppState, FrameInfo, InputFrame, Lang } from '../core/contracts';
import { Btn } from '../core/contracts';
import { touchLayout, type ButtonName, type Layout } from './layout';
import { isRtl, t, type StringKey } from './strings';
import { ART, artSvg } from './touch-art';

/* The on-screen controls. This file draws and places them; src/input finds them by data-touch and turns fingers into an
   InputFrame, and sets --nub on the move zone. What is pressed is read back from that frame, like any other device. */
const BIT: Record<ButtonName, number> = { vaar: Btn.Light, rok: Btn.Guard, heavy: Btn.Heavy, dodge: Btn.Dodge, roar: Btn.Roar };
const NAMES = Object.keys(BIT) as ButtonName[];
type Cue = ButtonName | 'move' | null;

/** The one control the moment calls for, if any, so the prompt's button can be found without reading. */
export function cue(f: FrameInfo): Cue {
  const s = f.state, [me, him] = s.fighters;
  if (s.phase === 'walk') return 'move';
  if (s.phase === 'stare' || s.phase === 'roar') return s.opener.result ? null : 'roar';
  if (s.phase !== 'fight') return null;
  if (me.action === 'broken') return me.josh >= 1 ? 'roar' : null;
  return him.action === 'broken' ? 'heavy' : null;
}

export interface TouchControls { /** The last layout, or null while the controls are not in use. */ layout: Layout | null; input(f: InputFrame): void; update(f: FrameInfo, app: AppState): void; dispose(): void; }

/** `game` is the whole window the stage sits in. */
export function createTouch(game: HTMLElement, stage: HTMLElement): TouchControls {
  const el = document.createElement('div'); el.className = 'lk-touch'; el.hidden = true;
  el.innerHTML = `<i class="safe"></i><div class="zone" data-touch="move"></div><div class="pad"><svg viewBox="0 0 200 88" preserveAspectRatio="none" aria-hidden="true"><path class="band" d="M10 20 C56 7 148 6 190 17 C200 34 199 54 189 70 C142 82 58 82 11 70 C1 54 1 36 10 20 Z"/><path class="dry" d="M22 27 C70 17 136 17 176 26 M28 66 C78 72 130 72 170 65"/></svg><b class="l"></b><b class="r"></b><span class="nub"></span></div>`
    + NAMES.map(n => `<div class="btn ${n}" data-touch="${n}" role="button">${artSvg(n)}<span></span></div>`).join('') + `<div class="btn pause" data-touch="pause" role="button">${artSvg('pause')}</div>`;
  stage.after(el);
  const zone = el.querySelector<HTMLElement>('.zone')!, pad = el.querySelector<HTMLElement>('.pad')!, safe = el.querySelector<HTMLElement>('.safe')!, pause = el.querySelector<HTMLElement>('.pause')!;
  const btn = Object.fromEntries(NAMES.map(n => [n, el.querySelector<HTMLElement>('.btn.' + n)!])) as Record<ButtonName, HTMLElement>;
  /* A touch here is never a click, a selection or a scroll. The pointer events the game reads are not affected. */
  const stop = (e: Event) => { if (e.cancelable) e.preventDefault(); };
  el.addEventListener('touchstart', stop, { passive: false }); el.addEventListener('touchmove', stop, { passive: false });

  let held = 0, move = 0, placed = '', lang: Lang | null = null;
  const set = (e: HTMLElement, x: number, y: number, w: number, h: number) => { Object.assign(e.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); };
  const self: TouchControls = {
    layout: null,
    input(f) { held = f.held | (f.pressed & ~Btn.Any); move = f.move; },
    update(f, app) {
      const on = app.device === 'touch', p = f.state.phase;
      const show = on && app.screen === 'duel' && p !== 'tasveer' && p !== 'over';
      el.hidden = !show;
      if (!on) { self.layout = null; placed = ''; return; }
      if (show) {
        const W = game.clientWidth, H = game.clientHeight, pic = { x: stage.offsetLeft, y: stage.offsetTop, w: stage.offsetWidth, h: stage.offsetHeight };
        const k = [W, H, pic.x, pic.y, pic.w, safe.offsetLeft, safe.offsetTop, safe.offsetWidth, safe.offsetHeight].join();
        if (k !== placed) {
          placed = k; const L = self.layout = touchLayout(W, H, pic, { l: safe.offsetLeft, t: safe.offsetTop, r: W - safe.offsetLeft - safe.offsetWidth, b: H - safe.offsetTop - safe.offsetHeight });
          const round = (e: HTMLElement, r: { x: number; y: number; d: number }) => { set(e, r.x - r.d / 2, r.y - r.d / 2, r.d, r.d); e.style.setProperty('--d', r.d + 'px'); };
          NAMES.forEach(n => round(btn[n], L.buttons[n])); round(pause, L.pause);
          set(zone, L.zone.x, L.zone.y, L.zone.w, L.zone.h); set(pad, L.pad.x, L.pad.y, L.pad.w, L.pad.h);
          el.classList.toggle('below', L.below); el.style.setProperty('--foot', pic.y + pic.h + 'px');
        }
      }
      if (lang !== app.settings.lang) {
        lang = app.settings.lang; el.classList.toggle('arab', isRtl(lang)); el.classList.toggle('guru', lang === 'pa-Guru');
        for (const n of NAMES) { const s = t(lang, ART[n].name as StringKey); btn[n].querySelector('span')!.textContent = s; btn[n].setAttribute('aria-label', s); }
        pause.setAttribute('aria-label', t(lang, 'pauseName'));
      }
      if (!show) return;
      const c = cue(f);
      for (const n of NAMES) { btn[n].classList.toggle('on', !!(held & BIT[n])); btn[n].classList.toggle('cue', c === n && !(held & BIT[n])); }
      btn.roar.classList.toggle('off', p === 'fight' && f.state.fighters[0].josh < 1);
      pause.classList.toggle('on', !!(held & Btn.Pause));
      pad.classList.toggle('gol', move < 0); pad.classList.toggle('gor', move > 0); pad.classList.toggle('cue', c === 'move' && !move);
      pad.style.setProperty('--nub', zone.style.getPropertyValue('--nub') || '0');
    },
    dispose() { el.remove(); },
  };
  return self;
}
