import type { Settings } from './contracts';
const KEY = 'lalkara.settings.v1';
export const DEFAULT_SETTINGS: Settings = {
  reduceFlashes: false, difficulty: 'normal', hitstop: 1, shake: 1, master: .9, music: .8, sfx: 1, subtitles: true, lang: 'en', feelLab: false, arena: 'field_dusk',
};
export function loadSettings(): Settings {
  const s = { ...DEFAULT_SETTINGS };
  try {
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches) { s.reduceFlashes = true; s.shake = .4; }
    Object.assign(s, JSON.parse(localStorage.getItem(KEY) || '{}'));
  } catch { /* private mode: play with the defaults */ }
  return s;
}
export function saveSettings(s: Settings): void { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* nothing to do */ } }
