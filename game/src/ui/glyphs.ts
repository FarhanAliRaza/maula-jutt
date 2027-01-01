import type { Device, Lang } from '../core/contracts';
import { t } from './strings';
import { art } from './touch-art';

/* What to call each button for the device in hand. `round` is a face button, `key` a keycap, `wide` a shoulder, and
   `touch` the on-screen button itself: its colour, its mark and its name in the language of the line. */
export type GlyphShape = 'key' | 'round' | 'wide' | 'touch';
export interface Glyph { label: string; shape: GlyphShape; }
const K = (label: string): Glyph => ({ label, shape: 'key' }), R = (label: string): Glyph => ({ label, shape: 'round' }), W = (label: string): Glyph => ({ label, shape: 'wide' });
const TABLE: Record<Exclude<Device, 'touch'>, Record<string, Glyph>> = {
  keyboard: { left: K('A'), right: K('D'), vaar: K('J'), heavy: K('K'), rok: K('L'), dodge: K('Space'), roar: K('F'), pause: K('Esc'), photo: K('P'), ok: K('Enter'), back: K('Esc'), updown: K('↑ ↓'), leftright: K('← →'), move: K('A D') },
  gamepad: { left: K('◀'), right: K('▶'), vaar: R('X'), heavy: R('Y'), rok: W('LB'), dodge: R('B'), roar: W('RB'), pause: W('Start'), photo: W('Select'), ok: R('A'), back: R('B'), updown: K('▲ ▼'), leftright: K('◀ ▶'), move: K('◀ ▶') },
};
export function glyph(device: Device, name: string, lang: Lang = 'en'): Glyph {
  if (device !== 'touch') return TABLE[device][name] ?? K(name);
  const a = art(name); return { label: a?.name ? t(lang, a.name) : '', shape: 'touch' };
}
