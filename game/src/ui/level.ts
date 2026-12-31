import type { Difficulty } from '../core/contracts';
import type { StringKey } from './strings';

/* The three ways to meet Shamsher. The sim and his brain own what they mean; this is only what they are called, and
   when the interval card suggests another. */
export const LEVELS: Difficulty[] = ['easy', 'normal', 'hard'];
export const LEVEL_NAME: Record<Difficulty, StringKey> = { easy: 'lvEasy', normal: 'lvNormal', hard: 'lvHard' };
export const LEVEL_NOTE: Record<Difficulty, StringKey> = { easy: 'lvEasyNote', normal: 'lvNormalNote', hard: 'lvHardNote' };
const LOSSES = 3;                                                // in a row at one level, before an easier one is mentioned

/** One session's memory of how it has been going. */
export class Streak {
  private losses = 0; private level: Difficulty | null = null;
  /** Record a finished duel. Returns the level worth suggesting next, and why, or null. */
  record(won: boolean, played: Difficulty): { to: Difficulty; key: 'tryUp' | 'tryTop' | 'tryDown' } | null {
    if (won || played !== this.level) this.losses = 0;
    this.level = played;
    if (won) return played === 'easy' ? { to: 'normal', key: 'tryUp' } : played === 'normal' ? { to: 'hard', key: 'tryTop' } : null;
    if (++this.losses < LOSSES || played === 'easy') return null;
    return { to: played === 'hard' ? 'normal' : 'easy', key: 'tryDown' };
  }
}
