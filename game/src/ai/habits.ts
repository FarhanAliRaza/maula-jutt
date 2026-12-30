import { clamp } from '../core/math';
import { swinging, type Glimpse } from './eyes';

/* What Shamsher remembers of a player during one duel. All of it is counted from the delayed picture. Every number is
   0..1 and starts from a neutral guess, so one lucky exchange does not change his mind but a pattern does. */
export class Habits {
  vaarFirst = .4;      // how often an exchange is opened with a Vaar
  turtle = .15;        // how much of his time in reach is spent behind the guard
  pressure = .25;      // how much of it is spent swinging
  heavyFails = .3;     // how often Shamsher's own heavy is guarded, dodged or beaten
  vaarLands = .3;      // how often a Vaar gets through to him
  strolls = 0;         // how often he walks into reach and swings the moment he gets there
  private walked = 0;
  private quiet = 999;

  reset() { this.vaarFirst = .4; this.turtle = .15; this.pressure = .25; this.heavyFails = .3; this.vaarLands = .3; this.quiet = 999; this.strolls = this.walked = 0; }

  watch(g: Glimpse, gap: number, fresh: boolean, closing: boolean) {
    if (closing) this.walked = 0; else this.walked++;
    if (fresh && this.quiet > 25) this.strolls += ((this.walked < 6 ? 1 : 0) - this.strolls) * .25;
    if (fresh && this.quiet > 45 && gap < 2.8) this.vaarFirst += ((g.action === 'light1' ? 1 : 0) - this.vaarFirst) * .25;
    this.quiet = swinging(g) ? 0 : this.quiet + 1;
    if (gap > 2.8) return;
    const slow = 1 / 240;
    this.turtle += ((g.action === 'guard' || g.action === 'guardHit' ? 1 : 0) - this.turtle) * slow;
    this.pressure += ((swinging(g) ? 1 : 0) - this.pressure) * slow;
  }
  heavyEnded(failed: boolean) { this.heavyFails += ((failed ? 1 : 0) - this.heavyFails) * .35; }
  vaarEnded(landed: boolean) { this.vaarLands += ((landed ? 1 : 0) - this.vaarLands) * .15; }

  /** 0 for a player who never gives him reason, 1 for one who only ever swings Vaars. */
  get vaarHappy() { return clamp((this.vaarFirst - .4) * .9 + (this.pressure - .3) * 2 + (this.vaarLands - .3) * .6, 0, 1); }
  /** 1 for a man who does nothing but swing. */
  get hammering() { return clamp((this.pressure - .38) * 7, 0, 1); }
  get stroller() { return clamp((this.strolls - .3) * 1.6, 0, 1); }
  get turtling() { return clamp((this.turtle - .15) * 2.5, 0, 1); }
}
