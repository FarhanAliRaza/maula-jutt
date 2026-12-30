import { Btn, type InputFrame } from '../core/contracts';

/** What a brain wants held on this tick. */
export interface Intent { held: number; move: InputFrame['move'] }
export const REST: Intent = { held: 0, move: 0 };
/** A string is written as a script that says, tick by tick, what the hands do. */
export type Script = Generator<Intent, void, void>;

/** Turns "these buttons are down" into a frame with edges, exactly as the input module does for a player. */
export class Hands {
  private last = 0;
  reset() { this.last = 0; }
  frame({ held, move }: Intent): InputFrame {
    const pressed = held & ~this.last, released = this.last & ~held;
    this.last = held;
    return { move, held, pressed: pressed ? pressed | Btn.Any : 0, released };
  }
}
