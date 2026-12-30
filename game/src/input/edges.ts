/* Edge tracking, kept free of the DOM so it can be tested.

   Each button is fed by named sources (a key code, a pad button). Changes are queued per button and at most one change
   per button is handed out per sample, so a tap that went down and up between two samples still shows as pressed on
   one tick and released on the next, and a fast double tap shows as two presses. */

/** Changes kept per button. More than this between two samples (a stalled tab) is noise, so the oldest pairs go. */
const MAX_QUEUE = 4;

interface Track { sources: Set<string>; queue: boolean[]; shown: boolean; }

export interface Edges { held: number; pressed: number; released: number; }

export class EdgeTracker {
  private tracks = new Map<number, Track>();

  private track(bit: number): Track {
    let t = this.tracks.get(bit);
    if (!t) { t = { sources: new Set(), queue: [], shown: false }; this.tracks.set(bit, t); }
    return t;
  }
  private push(t: Track, down: boolean) {
    t.queue.push(down);
    if (t.queue.length > MAX_QUEUE) t.queue.splice(0, 2);
  }
  down(bit: number, source: string): void {
    const t = this.track(bit);
    if (t.sources.has(source)) return;
    t.sources.add(source);
    if (t.sources.size === 1) this.push(t, true);
  }
  up(bit: number, source: string): void {
    const t = this.track(bit);
    if (t.sources.delete(source) && t.sources.size === 0) this.push(t, false);
  }
  /** Let go of everything whose source name passes the test (all of it by default). */
  clear(which: (source: string) => boolean = () => true): void {
    for (const [bit, t] of this.tracks) for (const s of [...t.sources]) if (which(s)) this.up(bit, s);
  }
  sample(): Edges {
    let held = 0, pressed = 0, released = 0;
    for (const [bit, t] of this.tracks) {
      const next = t.queue.shift();
      if (next !== undefined) { t.shown = next; if (next) pressed |= bit; else released |= bit; }
      if (t.shown) held |= bit;
    }
    return { held, pressed, released };
  }
}

/** Left and right at once: the one pressed last wins, which is what a player changing direction means. */
export class MoveResolver {
  private last: -1 | 1 = 1;
  resolve(left: boolean, right: boolean, pressedLeft: boolean, pressedRight: boolean): -1 | 0 | 1 {
    if (pressedLeft) this.last = -1;
    if (pressedRight) this.last = 1;
    if (left && right) return this.last;
    return left ? -1 : right ? 1 : 0;
  }
}

/** A stick axis as -1, 0 or 1. It has to pass `on` to engage and fall under `off` to let go, so a worn stick that sits
    near the edge of the dead zone does not chatter. */
export function deadZone(value: number, was: -1 | 0 | 1, on = .35, off = .22): -1 | 0 | 1 {
  if (!Number.isFinite(value)) return 0;
  if (was !== 0 && value * was > off) return was;
  return value > on ? 1 : value < -on ? -1 : 0;
}
