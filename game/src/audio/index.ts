import type { AudioEngine } from '../core/contracts';
/* STUB. Replaced by the audio module. Silent. */
export function createAudio(): AudioEngine { let u = false; return { async unlock() { u = true; }, get unlocked() { return u; }, update() {}, ui() {}, setPaused() {}, dispose() {} }; }
