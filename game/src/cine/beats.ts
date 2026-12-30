import type { TasveerState } from '../core/contracts';

export type Beat = keyof TasveerState['beats'];
export const BEAT_ORDER: readonly Beat[] = ['black', 'stroke', 'hoarding', 'drip', 'flash'];

export interface BeatAt {
  beat: Beat;
  tick: number;        // ticks into this beat
  length: number;
  t: number;           // 0..1 through this beat, reaching 1 on its last tick
}

/** Which of the five beats a phaseTick falls in. Past the end it stays on the last tick of the flash. */
export function beatAt(beats: TasveerState['beats'], phaseTick: number): BeatAt {
  let left = Math.max(0, phaseTick);
  for (const beat of BEAT_ORDER) {
    const length = beats[beat];
    if (left < length) return { beat, tick: left, length, t: length > 1 ? Math.min(1, left / (length - 1)) : 1 };
    left -= length;
  }
  const length = Math.max(1, beats.flash);
  return { beat: 'flash', tick: length - 1, length, t: 1 };
}
