import type { DrummerState } from '../core/contracts';
/* What the drummer plays, as data. Positions are in beats from the grid's origin, so nothing here knows about time:
   ask for the notes between two positions and you always get the same answer. */
export type Stroke = 'dagga' | 'tili' | 'chimta';
export interface Note { pos: number; stroke: Stroke; vel: number; }
/** A step of a pattern: [bass, treble], 0 for silent. */
type Step = readonly [number, number];

/* Chaal: eight steps over two beats. The bass answers itself just before the second beat, the treble never stops
   talking, and the quiet strokes between are what makes it walk. Both beats are the loudest thing in their half,
   because the player is timing blows to them. */
const CHAAL: readonly Step[] = [[1, .7], [0, .24], [0, .55], [.5, .2], [.8, .85], [0, .26], [.42, .5], [0, .42]];
/* Double time is the same walk at a run: the whole phrase inside one beat. */
const RUN: readonly Step[] = [[1, .75], [0, .24], [0, .5], [.34, .2], [.58, .72], [0, .26], [.3, .5], [0, .46]];
/* Fills take the last beat of a bar and lean into the bar line. */
const FILLS: readonly (readonly Step[])[] = [
  [[.8, .6], [0, .5], [0, .65], [0, .8]],
  [[.7, .7], [.5, 0], [0, .75], [.6, .85]],
  [[.75, .5], [0, .35], [0, .45], [0, .55], [0, .65], [0, .75], [.5, .85], [0, .9]],
];
export const BEATS_PER_BAR = 4;

/** Which fill, if any, closes this bar. Every fourth bar always, and sometimes the one between. */
export function fillFor(bar: number): number {
  const h = (Math.imul(bar + 101, 2654435761) >>> 0) / 4294967296;
  if (((bar % 4) + 4) % 4 === 3) return Math.floor(h * FILLS.length);
  return ((bar % 4) + 4) % 4 === 1 && h < .35 ? 0 : -1;
}

/** Every note in [from, to). swing pushes the off steps late (0 straight, .33 full triplet); full adds the chimta. */
export function notesBetween(state: DrummerState, from: number, to: number, swing: number, full = false): Note[] {
  const out: Note[] = [];
  if (state === 'stop' || state === 'dagga' || !(to > from)) return out;
  const add = (pos: number, stroke: Stroke, vel: number) => { if (vel > 0 && pos >= from && pos < to) out.push({ pos, stroke, vel }); };
  for (let b = Math.floor(from); b < to; b++) {
    if (state === 'heartbeat') {                                    // lub on every other beat, dub half a beat later
      if (b % 2 === 0) { add(b, 'dagga', .8); add(b + .5, 'dagga', .42); }
      continue;
    }
    const bar = Math.floor(b / BEATS_PER_BAR), last = b - bar * BEATS_PER_BAR === BEATS_PER_BAR - 1;
    const fill = last ? fillFor(bar) : -1;
    const odd = ((b % 2) + 2) % 2;
    const steps = fill >= 0 ? FILLS[fill] : state === 'double' ? RUN : CHAAL.slice(odd * 4, odd * 4 + 4);
    const n = steps.length;
    steps.forEach(([d, t], i) => {
      const pos = b + (i + (i % 2 ? swing * (n > 4 ? .5 : 1) : 0)) / n;    // fast steps swing less or they trip
      add(pos, 'dagga', d); add(pos, 'tili', t);
    });
    if (full) { add(b, 'chimta', .35); add(b + .5, 'chimta', .7); }
  }
  return out;
}

/** The first beat a change can land on, given the position now. */
export const nextBeat = (pos: number): number => Math.ceil(pos - 1e-9);
