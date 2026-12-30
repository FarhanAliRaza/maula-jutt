import { NO_INPUT, type InputSource } from '../core/contracts';
/* STUB. Replaced by the input module. */
export function createInput(_target: Window): InputSource {
  return { sample: () => NO_INPUT, rumble() {}, device: () => 'keyboard', dispose() {} };
}
