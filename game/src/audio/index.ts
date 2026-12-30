import type { AudioEngine, FrameInfo } from '../core/contracts';
import { DEFAULT_SETTINGS } from '../core/settings';
import { Engine } from './engine';
/* The live wrapper: owns the browser's audio context, which may only be made after a click or a key press. */
export function createAudio(): AudioEngine {
  let ctx: AudioContext | null = null, engine: Engine | null = null, paused = false, dead = false, levels: Pick<FrameInfo['settings'], 'master' | 'music' | 'sfx'> = DEFAULT_SETTINGS;
  const running = () => !!ctx && ctx.state === 'running';
  return {
    async unlock() {
      if (dead) return;
      if (!ctx) {
        const Ctor = globalThis.AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!Ctor) return;                                        // no Web Audio: the game is simply silent
        ctx = new Ctor({ latencyHint: 'interactive' }); engine = new Engine(ctx, ctx.destination, (Date.now() & 0xffff) + 1); engine.setLevels(levels); engine.setPaused(paused);
      }
      if (ctx.state !== 'running') { try { await ctx.resume(); } catch { /* not allowed yet: the next key press tries again */ } }
    },
    get unlocked() { return running(); },
    update(f, frac) { levels = f.settings; if (running()) engine!.update(f, frac); },
    ui(sound) { engine?.ui(sound); },                             // may be asked for by the very key press that unlocks
    setPaused(p) { paused = p; engine?.setPaused(p); },
    dispose() { dead = true; engine?.dispose(); void ctx?.close(); ctx = null; engine = null; },
  };
}
