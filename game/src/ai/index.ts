import { NO_INPUT, type Brain, type RivalId } from '../core/contracts';
import { Shamsher } from './shamsher';

/** The training post. The sim moves him; he has no mind of his own. */
const dummy = (): Brain => ({ reset() {}, think: () => NO_INPUT });

export function createBrain(rival: RivalId): Brain { return rival === 'dummy' ? dummy() : new Shamsher(); }
