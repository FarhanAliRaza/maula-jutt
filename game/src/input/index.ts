import { Btn, type InputFrame, type InputSource } from '../core/contracts';
import { deadZone, EdgeTracker, MoveResolver } from './edges';
import { KEYS, LEFT, PAD, RIGHT, SILENT, SWALLOW } from './keys';

interface PadMemory { buttons: boolean[]; axis: -1 | 0 | 1; }

export function createInput(target: Window): InputSource {
  const edges = new EdgeTracker(), mover = new MoveResolver();
  const pads = new Map<number, PadMemory>();
  let device: 'keyboard' | 'gamepad' = 'keyboard', lastPad = -1;
  let fresh = false;                                             // any key or button at all went down since the last sample

  const typing = (e: Event) => {
    const el = e.target as HTMLElement | null;
    if (!el || !el.tagName) return false;
    return el.isContentEditable || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || (el.tagName === 'INPUT' && !['range', 'checkbox', 'button'].includes((el as HTMLInputElement).type));
  };
  const onDown = (e: KeyboardEvent) => {
    if (typing(e)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;             // browser shortcuts stay browser shortcuts
    const bit = KEYS[e.code];
    if (bit || SWALLOW.has(e.code)) e.preventDefault();
    if (e.repeat || SILENT.has(e.code)) return;
    device = 'keyboard';
    fresh = true;
    if (bit) edges.down(bit, e.code);
  };
  const onUp = (e: KeyboardEvent) => {
    /* macOS never sends keyup for a letter released while Command is down, so letting go of it lets go of everything. */
    if (e.code === 'MetaLeft' || e.code === 'MetaRight') { edges.clear(s => !s.startsWith('pad')); return; }
    const bit = KEYS[e.code];
    if (!bit) return;
    if (!typing(e)) e.preventDefault();
    edges.up(bit, e.code);
  };
  const onBlur = () => edges.clear();

  function pollPads() {
    const nav = target.navigator;
    if (typeof nav?.getGamepads !== 'function') return;
    let list: Gamepad[];
    try { list = Array.from(nav.getGamepads()).filter((p): p is Gamepad => !!p && p.connected); } catch { return; }   // blocked by a permissions policy
    if (!list.length && !pads.size) return;
    const standard = list.filter(p => p.mapping === 'standard');
    if (standard.length) list = standard;                        // some keyboards and dongles pose as odd pads
    for (const i of [...pads.keys()]) if (!list.some(p => p.index === i)) { pads.delete(i); edges.clear(s => s.startsWith(`pad${i}:`)); }
    const focused = target.document?.hasFocus?.() ?? true;
    for (const p of list) {
      const id = `pad${p.index}:`;
      let m = pads.get(p.index);
      /* A pad seen for the first time may already have buttons down (the press that woke it). That press counts. */
      if (!m) { m = { buttons: [], axis: 0 }; pads.set(p.index, m); }
      const touch = () => { device = 'gamepad'; lastPad = p.index; };
      p.buttons.forEach((b, n) => {
        const down = focused && (b.pressed || b.value > .5);
        if (down === !!m.buttons[n]) return;
        m.buttons[n] = down;
        const bit = PAD[n];
        if (down) { touch(); fresh = true; if (bit) edges.down(bit, id + n); }
        else if (bit) edges.up(bit, id + n);
      });
      const axis = focused ? deadZone(p.axes[0] ?? 0, m.axis) : 0;
      if (axis !== m.axis) {
        if (m.axis) edges.up(m.axis < 0 ? LEFT : RIGHT, id + 'x' + m.axis);
        if (axis) { touch(); edges.down(axis < 0 ? LEFT : RIGHT, id + 'x' + axis); }
        m.axis = axis;
      }
    }
  }

  target.addEventListener('keydown', onDown);
  target.addEventListener('keyup', onUp);
  target.addEventListener('blur', onBlur);

  return {
    sample(): InputFrame {
      pollPads();
      const e = edges.sample();
      const move = mover.resolve(!!(e.held & LEFT), !!(e.held & RIGHT), !!(e.pressed & LEFT), !!(e.pressed & RIGHT));
      const any = fresh || e.pressed ? Btn.Any : 0, mask = LEFT - 1;
      fresh = false;
      return { move, held: e.held & mask, pressed: e.pressed & mask | any, released: e.released & mask };
    },
    rumble(strength, ms) {
      if (device !== 'gamepad' || lastPad < 0) return;           // do not shake a pad lying on the desk
      try {
        const act = (target.navigator.getGamepads()[lastPad] as any)?.vibrationActuator;
        const s = Math.max(0, Math.min(1, strength));
        void act?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: s, weakMagnitude: s * .7 })?.catch?.(() => {});
      } catch { /* no rumble is fine */ }
    },
    device: () => device,
    dispose() {
      target.removeEventListener('keydown', onDown);
      target.removeEventListener('keyup', onUp);
      target.removeEventListener('blur', onBlur);
      edges.clear();
    },
  };
}
