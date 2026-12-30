import { Btn } from '../core/contracts';

/* Two private bits so movement goes through the same edge queue as the buttons: a quick tap of A must still move the
   player on one tick. They never leave this folder. */
export const LEFT = 1 << 20, RIGHT = 1 << 21;

/** KeyboardEvent.code, so the layout of the hands is the same on every keyboard. */
export const KEYS: Record<string, number> = {
  KeyA: LEFT, ArrowLeft: LEFT, KeyD: RIGHT, ArrowRight: RIGHT,
  KeyJ: Btn.Light, Enter: Btn.Light, NumpadEnter: Btn.Light,
  KeyK: Btn.Heavy, KeyL: Btn.Guard, Space: Btn.Dodge, KeyF: Btn.Roar,
  Digit1: Btn.Weapon1, Digit2: Btn.Weapon2, Digit3: Btn.Weapon3,
  Escape: Btn.Pause, KeyP: Btn.Photo,
};
/** Not actions, but the browser would scroll the page with them (the menus read them for up and down). */
export const SWALLOW = new Set(['ArrowUp', 'ArrowDown', 'KeyW', 'KeyS']);
/** Holding one of these says nothing, so they do not count as "any key". */
export const SILENT = new Set(['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight', 'CapsLock', 'Tab']);

/** Standard gamepad mapping, by button index. The d-pad moves, so weapons sit on the triggers and the right stick click. */
export const PAD: Record<number, number> = {
  2: Btn.Light, 3: Btn.Heavy, 4: Btn.Guard, 1: Btn.Dodge, 5: Btn.Roar,
  6: Btn.Weapon1, 7: Btn.Weapon2, 11: Btn.Weapon3,
  9: Btn.Pause, 8: Btn.Photo,
  14: LEFT, 15: RIGHT,
};
