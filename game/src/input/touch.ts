import type { EdgeTracker } from './edges';
import { Btn } from '../core/contracts';
import { LEFT, RIGHT } from './keys';

/* Fingers on the on-screen controls, kept free of the DOM so it can be tested.

   The interface draws the controls and marks each one with data-touch="<name>". This folder only reads where they are,
   so neither side has to know the other. Names: move (a zone: its middle is the anchor), and the buttons below. */
export const BUTTONS: Record<string, number> = { vaar: Btn.Light, heavy: Btn.Heavy, rok: Btn.Guard, dodge: Btn.Dodge, roar: Btn.Roar, pause: Btn.Pause };
export interface Spot { name: string; x: number; y: number; w: number; h: number; }

const REACH = 1.28;                                              // a first touch may miss the edge by this much (in radii)
const ENTER = .82;                                               // a sliding thumb must be this deep in a button to take it, so a wobble keeps what it holds
const DEAD = 7;                                                  // px either side of the anchor that change nothing

/** The button under a point: the nearest one, measured in its own radii, within `reach`. */
export function pick(spots: Spot[], x: number, y: number, reach: number): string | null {
  let best: string | null = null, near = reach;
  for (const s of spots) {
    if (!(s.name in BUTTONS) || s.w <= 0) continue;
    const d = Math.hypot(x - (s.x + s.w / 2), y - (s.y + s.h / 2)) / (s.w / 2);
    if (d <= near) { near = d; best = s.name; }
  }
  return best;
}

interface Finger { role: 'move' | 'button' | 'none'; button: string | null; anchor: number; leash: number; dir: -1 | 0 | 1; }

export class Fingers {
  private on = new Map<number, Finger>();
  /** Where the moving thumb is, -1 to 1 across the pad. Null when no thumb is on it. */
  nub: number | null = null;
  constructor(private edges: EdgeTracker) {}

  down(id: number, x: number, y: number, spots: Spot[]): void {
    this.up(id);
    const f: Finger = { role: 'none', button: null, anchor: 0, leash: 1, dir: 0 }; this.on.set(id, f);
    const hit = pick(spots, x, y, REACH), zone = spots.find(s => s.name === 'move' && s.w > 0);
    if (hit) { f.role = 'button'; f.button = hit; this.edges.down(BUTTONS[hit], 'touch' + id); }
    else if (zone && x >= zone.x && x <= zone.x + zone.w && y >= zone.y && y <= zone.y + zone.h) { f.role = 'move'; f.anchor = zone.x + zone.w / 2; f.leash = zone.w / 2; this.steer(id, f, x); }
    else if (spots.some(s => s.name in BUTTONS && s.w > 0)) f.role = 'button';       // missed them all, but may still slide onto one
  }
  move(id: number, x: number, y: number, spots: Spot[]): void {
    const f = this.on.get(id); if (!f) return;
    if (f.role === 'move') this.steer(id, f, x);
    else if (f.role === 'button' && f.button !== 'pause') {
      /* Between two buttons, or off them altogether, the thumb keeps what it has until it is lifted. */
      const to = pick(spots, x, y, ENTER);
      if (!to || to === f.button || to === 'pause') return;
      if (f.button) this.edges.up(BUTTONS[f.button], 'touch' + id);
      f.button = to; this.edges.down(BUTTONS[to], 'touch' + id);
    }
  }
  up(id: number): void {
    const f = this.on.get(id); if (!f) return; this.on.delete(id);
    if (f.button) this.edges.up(BUTTONS[f.button], 'touch' + id);
    if (f.dir) this.edges.up(f.dir < 0 ? LEFT : RIGHT, 'touch' + id);
    if (f.role === 'move') this.nub = null;
  }
  clear(): void { for (const id of [...this.on.keys()]) this.up(id); }

  private steer(id: number, f: Finger, x: number) {
    /* A thumb that runs off the end drags the anchor along, so turning round is never a longer trip than half the pad. */
    f.anchor = Math.max(x - f.leash, Math.min(x + f.leash, f.anchor));
    const dx = x - f.anchor, dir = dx > DEAD ? 1 : dx < -DEAD ? -1 : f.dir;
    this.nub = dx / f.leash;
    if (dir === f.dir) return;
    if (f.dir) this.edges.up(f.dir < 0 ? LEFT : RIGHT, 'touch' + id);
    if (dir) this.edges.down(dir < 0 ? LEFT : RIGHT, 'touch' + id);
    f.dir = dir;
  }
}
