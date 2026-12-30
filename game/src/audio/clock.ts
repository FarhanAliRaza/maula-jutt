/* Ties the simulation's ticks to the audio clock.

   The game tells us "it is tick T now" once per rendered frame, a few milliseconds early or late each time. The audio
   card's clock is perfect. So we keep one number, the audio time of tick 0, average it over many frames, and read
   every drum time from that. A note scheduled from it lands on the sample no matter how the frames wobble. */
export interface ClockTuning extends Record<string, number> { settle: number; snapMs: number; }

export class TickClock {
  private zero = 0;                 // audio time of tick 0, averaged
  private n = 0;                    // frames averaged since the last anchor
  /** Seconds to schedule early, so the sound leaves the speaker on time (limiter look-ahead, sound card buffer). */
  early = 0;
  constructor(private readonly hz: number, private readonly k: ClockTuning) {}

  get anchored(): boolean { return this.n > 0; }
  reset(): void { this.n = 0; }

  /** Tell the clock what tick (with fraction) it is at audio time `now`. True when it had to jump: the first frame,
      after a pause, or after dropped frames. Anything already scheduled is then in the wrong place. */
  observe(now: number, tick: number, dt: number): boolean {
    const seen = now - tick / this.hz;
    if (!this.n || Math.abs(seen - this.zero) > this.k.snapMs / 1000) { this.zero = seen; this.n = 1; return true; }
    this.n++;
    /* a plain average at first so it settles quickly, then a slow follow so one late frame cannot be heard */
    const a = Math.max(1 / this.n, 1 - Math.exp(-dt / Math.max(this.k.settle, 1e-3)));
    this.zero += (seen - this.zero) * a;
    return false;
  }
  /** Audio time at which to start a sound that should be heard on this tick. */
  timeOf(tick: number): number { return this.zero + tick / this.hz - this.early; }
  /** The tick a sound started at this audio time would be heard on. */
  tickAt(time: number): number { return (time + this.early - this.zero) * this.hz; }
}
