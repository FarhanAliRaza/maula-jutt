import { describe, expect, it } from 'vitest';
import { Btn } from '../core/contracts';
import { deadZone, EdgeTracker, MoveResolver } from './edges';
import { createInput } from './index';
import { LEFT, RIGHT } from './keys';
import { Fingers, pick } from './touch';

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

/* The controls as they stand on a 844 x 390 phone, near enough. */
const SPOTS = [{ name: 'move', x: 0, y: 230, w: 200, h: 160 }, { name: 'vaar', x: 740, y: 286, w: 84, h: 84 }, { name: 'rok', x: 656, y: 308, w: 72, h: 72 }, { name: 'pause', x: 790, y: 10, w: 48, h: 48 }];
describe('Fingers', () => {
  const make = () => { const e = new EdgeTracker(); return { e, f: new Fingers(e) }; };
  it('finds the nearest button, a little past its edge, and nothing further off', () => {
    expect(pick(SPOTS, 782, 328, 1)).toBe('vaar'); expect(pick(SPOTS, 732, 344, 1.3)).toBe('rok'); expect(pick(SPOTS, 500, 200, 1.28)).toBe(null); expect(pick([], 1, 1, 9)).toBe(null);
  });
  it('moves and holds at once, and lets go separately', () => {
    const { e, f } = make(); f.down(1, 30, 320, SPOTS); f.down(2, 692, 344, SPOTS);
    expect(e.sample().held).toBe(LEFT | Btn.Guard); f.up(1); expect(e.sample()).toEqual({ held: Btn.Guard, pressed: 0, released: LEFT });
  });
  it('keeps a tap that came and went between samples', () => {
    const { e, f } = make(); f.down(1, 782, 328, SPOTS); f.up(1); expect(e.sample().pressed).toBe(Btn.Light); expect(e.sample().released).toBe(Btn.Light);
  });
  it('slides from Rok to Vaar, holding Rok across the gap', () => {
    const { e, f } = make(); f.down(1, 692, 344, SPOTS); e.sample(); f.move(1, 734, 338, SPOTS); expect(e.sample().held).toBe(Btn.Guard);
    f.move(1, 775, 330, SPOTS); expect(e.sample()).toEqual({ held: Btn.Light, pressed: Btn.Light, released: Btn.Guard }); f.move(1, 400, 50, SPOTS); expect(e.sample().held).toBe(Btn.Light);
  });
  it('never slides onto pause, nor off it', () => {
    const { e, f } = make(); f.down(1, 782, 328, SPOTS); f.move(1, 814, 34, SPOTS); expect(e.sample().held).toBe(Btn.Light);
    f.up(1); f.down(2, 814, 34, SPOTS); f.move(2, 782, 328, SPOTS); e.sample(); expect(e.sample().held).toBe(Btn.Pause);
  });
  it('keeps walking when the thumb drifts off, and turns round within half a pad', () => {
    const { e, f } = make(); f.down(1, 150, 320, SPOTS); expect(e.sample().held).toBe(RIGHT); f.move(1, 400, 60, SPOTS); expect(e.sample().held).toBe(RIGHT); expect(f.nub).toBe(1);
    f.move(1, 290, 60, SPOTS); expect(e.sample()).toEqual({ held: LEFT, pressed: LEFT, released: RIGHT }); f.up(1); expect(e.sample().held).toBe(0); expect(f.nub).toBe(null);
  });
});
describe('createInput with touch', () => {
  const phone = (coarse = true) => {
    const on: Record<string, (e: any) => void> = {}, buzz: unknown[] = [], els = SPOTS.map(s => ({ dataset: { touch: s.name }, style: { setProperty() {} }, getBoundingClientRect: () => ({ left: s.x, top: s.y, width: s.w, height: s.h }) }));
    const win: any = { addEventListener: (t: string, f: any) => { on[t] = f; }, removeEventListener() {}, matchMedia: () => ({ matches: coarse }), navigator: { vibrate: (p: unknown) => { buzz.push(p); throw new Error('refused'); } }, document: { hasFocus: () => true, querySelectorAll: () => els } };
    return { i: createInput(win), on, buzz, at: (t: string, id: number, x: number, y: number, pointerType = 'touch') => on[t]({ pointerId: id, clientX: x, clientY: y, pointerType }) };
  };
  it('is a touch device from the start on a phone, and follows what was used last', () => {
    expect(phone(false).i.device()).toBe('keyboard'); const p = phone(); expect(p.i.device()).toBe('touch');
    p.on.keydown({ code: 'KeyJ', repeat: false, target: null, preventDefault() {} }); expect(p.i.device()).toBe('keyboard'); p.at('pointerdown', 1, 400, 100); expect(p.i.device()).toBe('touch');
    p.at('pointerdown', 9, 400, 100, 'mouse'); expect(p.i.device()).toBe('keyboard');
  });
  it('raises Any for a touch anywhere, buzzes briefly, and survives a refusal', () => {
    const p = phone(); p.at('pointerdown', 1, 400, 100); p.at('pointerup', 1, 400, 100); expect(p.i.sample()).toEqual({ move: 0, held: 0, pressed: Btn.Any, released: 0 });
    p.i.rumble(.5, 120); p.i.rumble(1, 420); expect(p.buzz).toEqual([23, [35, 30, 60]]);
  });
  it('lets go when the browser takes the finger away or the window loses focus', () => {
    const p = phone(); p.at('pointerdown', 1, 692, 344); p.at('pointerdown', 2, 30, 320); expect(p.i.sample().held).toBe(Btn.Guard); p.at('pointercancel', 1, 0, 0); expect(p.i.sample().held).toBe(0); p.on.blur({}); expect(p.i.sample().move).toBe(0);
  });
});
