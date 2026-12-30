import type { DrawFigure, FighterLook, Pose, Rig } from '../core/contracts';
import { C, type G } from './paint';

/* Named poses come from the rig. These stand in when it does not know a name. */
const OWN: Record<string, Pose> = {
  contact: { lean: 26, head: 8, hip: .62, fF: .46, fB: -.5, hF: [.54, .18], w: 80, grip: .22, hB: 'shaft' },
  follow: { lean: 34, head: 12, hip: .58, fF: .48, fB: -.5, hF: [.36, .5], w: 30, grip: .22, hB: 'shaft' },
  windup: { lean: -14, head: -6, hip: .8, fF: .28, fB: -.26, hF: [-.08, -.36], w: 222, grip: .22, hB: 'shaft' },
  recoil: { lean: -30, head: -18, hip: .78, fF: [.26, .1], fB: -.28, hF: [-.28, -.26], w: 245, grip: .3, hB: [-.44, .1] },
  broken: { lean: 40, head: 28, hip: .6, fF: .2, fB: -.18, hF: [.26, .5], w: 96, grip: .3, hB: [.1, .54] },
  guard: { lean: 6, head: 0, hip: .76, fF: .26, fB: -.24, hF: [.34, -.04], w: 168, grip: .32, hB: 'shaft' },
  lying: { lean: -87, head: 0, hip: .13, fF: .52, fB: [.86, .02], hF: [-.5, .06], w: 270, grip: .24, hB: [.3, .1] },
};
export function poseOf(rig: Rig, ...names: string[]): Pose {
  for (const n of names) { try { const p = rig.key(n); if (p) return p; } catch { /* try the next one */ } }
  for (const n of names) if (OWN[n]) return OWN[n];
  return OWN.contact;
}
/** A figure as one flat shape. */
export function inkMan(g: G, rig: Rig, o: Pick<DrawFigure, 'x' | 'ground' | 'scale' | 'facing' | 'pose' | 'weapon' | 'look'> & { wind?: number; time?: number }, col: string = C.ink) {
  return rig.draw(g, { ...o, mode: 'ink', ink: col, noShadow: true });
}
export const looks = (a: FighterLook, p: Partial<FighterLook>): FighterLook => ({ ...a, ...p });

/** Poses only a painter needs. The winner: chest up, planted wide, the blade through and out in front of him. The loser:
    thrown off his feet with his face still toward the blow and both arms clear of it. */
export const WINNER: readonly Pose[] = [
  { lean: 15, head: -8, hip: .72, fF: .5, fB: -.46, hF: [.5, .2], w: 76, grip: .18, hB: 'shaft' },
  { lean: 20, head: -10, hip: .7, fF: .54, fB: -.5, hF: [.46, .3], w: 56, grip: .18, hB: 'shaft' },
  { lean: 12, head: -6, hip: .75, fF: .46, fB: -.44, hF: [.5, .04], w: 94, grip: .18, hB: 'shaft' },
];
export const THROWN: readonly Pose[] = [
  { lean: -36, head: 14, hip: .7, fF: [.44, .2], fB: [-.1, .05], hF: [-.36, .3], w: 250, grip: .3, hB: [.46, -.3] },
  { lean: -48, head: 22, hip: .62, fF: [.5, .26], fB: [.04, .06], hF: [-.4, .16], w: 262, grip: .32, hB: [.4, -.42] },
];
