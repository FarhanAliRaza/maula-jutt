/* Menu movement, without the DOM.

   The game's InputFrame only knows left and right, so a menu must be fully usable with those two and Select: they
   walk the list, and Select takes hold of a slider so the same two can change it. Real keyboards and pads also have
   up and down (read by nav.ts). As soon as a player uses them, up and down walk the list and left and right change
   the row they are on, which is what hands expect of a vertical list. */
/** A dial is an action that carries a setting: Select does the thing, left and right always turn the dial. */
export type RowKind = 'action' | 'choice' | 'range' | 'dial';
export interface NavInput { move: -1 | 0 | 1; vert: -1 | 0 | 1; select: boolean; back: boolean; }
export type NavEvent = { type: 'move' } | { type: 'adjust'; dir: -1 | 1 } | { type: 'select' } | { type: 'cycle' } | { type: 'grab' } | { type: 'drop' } | { type: 'back' } | null;

export class MenuNav {
  index = 0; grabbed = false; vertical = false;
  private kinds: RowKind[] = [];
  /** A new list. `vertical` is kept: it is a habit of the player, not of the screen. */
  reset(kinds: RowKind[], index = 0) { this.kinds = kinds; this.index = Math.max(0, Math.min(kinds.length - 1, index)); this.grabbed = false; }
  private walk(d: number): NavEvent {
    const n = this.kinds.length; if (!n) return null;
    this.index = (this.index + d + n) % n; this.grabbed = false;
    return { type: 'move' };
  }
  step(i: NavInput): NavEvent {
    const kind = this.kinds[this.index];
    if (i.back) { if (this.grabbed) { this.grabbed = false; return { type: 'drop' }; } return { type: 'back' }; }
    if (i.select && kind) {
      if (kind === 'action' || kind === 'dial') return { type: 'select' };
      if (kind === 'choice') return { type: 'cycle' };
      this.grabbed = !this.grabbed; return { type: this.grabbed ? 'grab' : 'drop' };
    }
    if (i.vert) { this.vertical = true; return this.walk(i.vert); }
    if (i.move) {
      if (kind === 'dial' || (kind !== 'action' && (this.grabbed || this.vertical))) return { type: 'adjust', dir: i.move };
      if (this.kinds.includes('dial')) return null;               // sideways belongs to the dial here, so it never walks the list
      return this.walk(i.move);
    }
    return null;
  }
}

/** Turns a held direction into a first step, a pause, then steady steps. */
export class Repeater {
  private was: -1 | 0 | 1 = 0; private ticks = 0; private blocked = false;
  constructor(private delay = 22, private every = 5) {}
  /** Ignore whatever is held now until it is let go (a key carried over from the fight). */
  block() { this.blocked = true; }
  step(level: -1 | 0 | 1): -1 | 0 | 1 {
    if (this.blocked) { if (level === 0) this.blocked = false; this.was = 0; return 0; }
    if (level !== this.was) { this.was = level; this.ticks = 0; return level; }
    if (!level) return 0;
    this.ticks++;
    return this.ticks >= this.delay && (this.ticks - this.delay) % this.every === 0 ? level : 0;
  }
}
