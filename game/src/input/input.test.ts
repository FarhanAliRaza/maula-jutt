import { describe, expect, it } from 'vitest';
import { Btn } from '../core/contracts';
import { deadZone, EdgeTracker, MoveResolver } from './edges';
import { createInput } from './index';

describe('EdgeTracker', () => {
  it('spreads a tap between two samples over two ticks', () => {
    const e = new EdgeTracker(); e.down(1, 'a'); e.up(1, 'a');
    expect(e.sample()).toEqual({ held: 1, pressed: 1, released: 0 });
    expect(e.sample()).toEqual({ held: 0, pressed: 0, released: 1 });
    expect(e.sample()).toEqual({ held: 0, pressed: 0, released: 0 });
  });
  it('keeps both presses of a release and press between samples', () => {
    const e = new EdgeTracker(); e.down(1, 'a'); e.sample(); e.up(1, 'a'); e.down(1, 'a');
    expect(e.sample().released).toBe(1); expect(e.sample()).toEqual({ held: 1, pressed: 1, released: 0 });
  });
  it('holds while any source is down', () => {
    const e = new EdgeTracker(); e.down(1, 'a'); e.down(1, 'b'); e.sample(); e.up(1, 'a');
    expect(e.sample()).toEqual({ held: 1, pressed: 0, released: 0 }); e.up(1, 'b'); expect(e.sample().released).toBe(1);
  });
  it('ends in the true state after a flood', () => {
    const e = new EdgeTracker(); for (let i = 0; i < 9; i++) { e.down(1, 'a'); e.up(1, 'a'); } e.down(1, 'a');
    let last = e.sample(); for (let i = 0; i < 6; i++) last = e.sample(); expect(last.held).toBe(1);
  });
});
describe('dead zone and movement', () => {
  it('needs a push to engage and a let-go to release', () => {
    expect(deadZone(.3, 0)).toBe(0); expect(deadZone(.4, 0)).toBe(1); expect(deadZone(.3, 1)).toBe(1);
    expect(deadZone(.1, 1)).toBe(0); expect(deadZone(-.9, 1)).toBe(-1); expect(deadZone(NaN, 1)).toBe(0);
  });
  it('lets the last direction win', () => {
    const m = new MoveResolver();
    expect(m.resolve(true, false, true, false)).toBe(-1); expect(m.resolve(true, true, false, true)).toBe(1);
    expect(m.resolve(true, true, false, false)).toBe(1); expect(m.resolve(true, false, false, false)).toBe(-1);
  });
});

/* A window with just enough in it. */
function fake() {
  const on: Record<string, (e: any) => void> = {}; const pads: any[] = []; const effects: any[] = [];
  const win: any = { addEventListener: (t: string, f: any) => { on[t] = f; }, removeEventListener() {}, navigator: { getGamepads: () => pads }, document: { hasFocus: () => true } };
  const key = (type: string, code: string, extra = {}) => { let prevented = false; on[type]({ code, repeat: false, target: null, preventDefault() { prevented = true; }, ...extra }); return prevented; };
  const pad = () => { const p = { index: 0, connected: true, mapping: 'standard', axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), vibrationActuator: { playEffect: (...a: any[]) => { effects.push(a); return Promise.resolve(); } } }; pads.push(p); return p; };
  return { win, key, pad, pads, effects, blur: () => on.blur({}) };
}
describe('createInput', () => {
  it('maps keys, stops scrolling, ignores repeat and shortcuts', () => {
    const f = fake(), i = createInput(f.win);
    expect(f.key('keydown', 'Space')).toBe(true); expect(f.key('keydown', 'KeyQ')).toBe(false);
    let s = i.sample(); expect(s.pressed).toBe(Btn.Dodge | Btn.Any); expect(s.held).toBe(Btn.Dodge);
    f.key('keydown', 'Space', { repeat: true }); s = i.sample(); expect(s.pressed).toBe(0); expect(s.held).toBe(Btn.Dodge);
    f.key('keydown', 'KeyP', { ctrlKey: true }); expect(i.sample().pressed).toBe(0);
  });
  it('a tap of A moves for one tick', () => {
    const f = fake(), i = createInput(f.win); f.key('keydown', 'KeyA'); f.key('keyup', 'KeyA');
    expect(i.sample().move).toBe(-1); expect(i.sample().move).toBe(0);
  });
  it('lets go of everything on blur', () => {
    const f = fake(), i = createInput(f.win); f.key('keydown', 'KeyF'); i.sample(); f.blur();
    expect(i.sample()).toEqual({ move: 0, held: 0, pressed: 0, released: Btn.Roar });
  });
  it('raises Any for a second key while the first is held', () => {
    const f = fake(), i = createInput(f.win); f.key('keydown', 'KeyL'); i.sample(); i.sample(); f.key('keydown', 'KeyJ');
    expect(i.sample().pressed).toBe(Btn.Light | Btn.Any);
  });
  it('reads a pad, follows the device, rumbles only the pad in use, survives unplugging', () => {
    const f = fake(), i = createInput(f.win), p = f.pad(); i.sample(); i.rumble(1, 50);
    expect(i.device()).toBe('keyboard'); expect(f.effects.length).toBe(0);
    p.buttons[5].pressed = true; p.axes[0] = .8; let s = i.sample();
    expect(s.pressed).toBe(Btn.Roar | Btn.Any); expect(s.move).toBe(1); expect(i.device()).toBe('gamepad'); i.rumble(2, 50);
    expect(f.effects[0][1].strongMagnitude).toBe(1);
    f.pads.length = 0; s = i.sample(); expect(s.released).toBe(Btn.Roar); expect(s.move).toBe(0);
    f.key('keydown', 'KeyJ'); expect(i.device()).toBe('keyboard');
  });
});
