import type { Cine, CineDeps, FrameInfo, PostState } from '../core/contracts';
import { arenaDef } from '../core/arenas';
import { clamp, easeInOut, smooth } from '../core/math';
import { beatAt } from './beats';
import { bars, colourRises, cueMark, gateWeave, wear } from './film';
import { BAR, createOpener } from './opener';
import { createTasveer } from './tasveer';

export { filmCard, type CardKind } from './film';

/** Pictures of the state. The sim owns every length of time; nothing here changes the duel or waits for anything. */
export function createCine(deps: CineDeps): Cine {
  let A = deps.arena, released = -1, lastTick = 0;
  const arena = () => A, opener = createOpener(deps.rig, arena), tasveer = createTasveer(deps, arena);
  const look = (f: FrameInfo) => {
    const s = f.state; if (s.arena !== A.id) { A = arenaDef(s.arena); opener.reset(); tasveer.reset(); }
    if (s.tick < lastTick) { released = -1; tasveer.reset(); } lastTick = s.tick;
    // The contract does not say when the shout was let go, so remember the first tick on which there was a verdict.
    if (s.phase !== 'roar' || !s.opener.result) released = -1; else if (released < 0) released = s.phaseTick;
  };
  return {
    covers(f) { const s = f.state; return s.phase === 'tasveer' && !!s.tasveer && beatAt(s.tasveer.beats, s.phaseTick).beat !== 'flash'; },
    draw(g, f) {
      look(f); const s = f.state, t = s.phaseTick; g.save();
      switch (s.phase) {
        case 'walk': opener.walk(g, f); break;
        case 'stare': opener.stare(g, f); break;
        case 'roar': opener.roar(g, f, Math.max(0, t - released)); break;
        case 'clash': opener.clash(g, f); break;
        case 'fight': if (s.opener.result) bars(g, BAR * (1 - easeInOut(clamp(t / 26, 0, 1)))); break;       // no opener, no bars to lift
        case 'tasveer': tasveer.draw(g, f); break;
        case 'settle': case 'over': {
          const over = s.phase === 'over', calm = f.settings.reduceFlashes;
          if (!over) colourRises(g, smooth(4, 80, t));
          gateWeave(g, s.tick + (over ? Math.floor(f.time * 60) : 0), calm ? .4 : 1.1); wear(g, over ? Math.floor(f.time * 60) : s.tick, .55);
          bars(g, BAR * (over ? 1 : easeInOut(clamp(t / 40, 0, 1))));
          if (!over && t > 96 && t < 104) cueMark(g, .9, 598, 48);             // the reel is about to run out
          break;
        }
      }
      g.restore();
    },
    post(f): Partial<PostState> {
      const s = f.state, t = s.phaseTick, calm = f.settings.reduceFlashes;
      switch (s.phase) {
        case 'walk': return { grain: .28, vignette: .25 };
        case 'stare': return { grain: .42, vignette: .2 };
        case 'roar': return { grain: .42, vignette: .25, aberration: s.opener.result && released >= 0 ? .5 * clamp(1 - (t - released) / 14, 0, 1) : 0 };
        case 'clash': return { grain: .35 };
        case 'tasveer': {
          if (!s.tasveer) return {}; const b = beatAt(s.tasveer.beats, t);
          if (b.beat === 'black') return { grain: .18 }; if (b.beat === 'stroke') return { grain: .3 };
          if (b.beat === 'flash') return calm ? { vignette: .6 * (1 - b.t) } : { flash: .8 * (1 - b.t), grain: .3 };
          return { grain: .34, vignette: .22 };
        }
        case 'settle': return { grain: .34, vignette: .3 };
        case 'over': return { grain: .34, vignette: .45 };
        default: return {};
      }
    },
  };
}
