import type { AppState } from '../core/contracts';

/* What to call each button for the device in hand. `round` is a face button, `key` a keycap, `wide` a shoulder. */
export type GlyphShape = 'key' | 'round' | 'wide';
export interface Glyph { label: string; shape: GlyphShape; }
type Device = AppState['device'];
const K = (label: string): Glyph => ({ label, shape: 'key' }), R = (label: string): Glyph => ({ label, shape: 'round' }), W = (label: string): Glyph => ({ label, shape: 'wide' });
const TABLE: Record<Device, Record<string, Glyph>> = {
  keyboard: { left: K('A'), right: K('D'), vaar: K('J'), heavy: K('K'), rok: K('L'), dodge: K('Space'), roar: K('F'), pause: K('Esc'), photo: K('P'), ok: K('Enter'), back: K('Esc'), updown: K('↑ ↓'), leftright: K('← →'), move: K('A D') },
  gamepad: { left: K('◀'), right: K('▶'), vaar: R('X'), heavy: R('Y'), rok: W('LB'), dodge: R('B'), roar: W('RB'), pause: W('Start'), photo: W('Select'), ok: R('A'), back: R('B'), updown: K('▲ ▼'), leftright: K('◀ ▶'), move: K('◀ ▶') },
};
export const glyph = (device: Device, name: string): Glyph => TABLE[device][name] ?? K(name);
