import { C } from './paint';
import type { StringKey } from './strings';

/* The on-screen buttons as paint: an uneven daub with an ink edge, and a mark for the verb. The same paths make the
   buttons under the thumb (SVG) and the small ones inside a prompt (canvas), so the two are plainly the same thing.
   All in a 100 x 100 box; the mark sits high, because a button's name is lettered under it. */
export interface Art { col: string; ink: string; fill?: string; line?: string; w?: number; name?: StringKey; }
export const ART = {
  vaar: { col: C.lal, ink: C.bone, name: 'vaar', fill: 'M18 62 C42 54 62 38 72 10 C82 44 58 68 24 70 Z', line: 'M22 46 C34 42 44 34 50 22', w: 4 },
  heavy: { col: '#c2591b', ink: C.bone, name: 'heavy', fill: 'M50 10 C80 6 92 38 68 56 L44 44 L54 24 Z', line: 'M58 14 L32 70', w: 7 },
  rok: { col: C.bone, ink: C.ink, name: 'rok', line: 'M18 62 L82 40 M48 14 L50 30 M28 22 L36 34 M68 14 L63 27', w: 8 },
  dodge: { col: C.mor, ink: C.bone, name: 'dodge', fill: 'M14 40 L42 20 L40 58 Z', line: 'M38 39 C58 34 72 42 76 64 M56 22 C72 22 84 30 88 44', w: 7 },
  roar: { col: C.sarson, ink: C.ink, name: 'bharak', fill: 'M16 22 C38 14 50 26 50 40 C50 56 38 68 16 60 C30 52 32 30 16 22 Z', line: 'M62 28 C68 36 68 46 62 54 M74 18 C86 32 86 50 74 64', w: 6 },
  left: { col: C.kohl, ink: C.sarson, fill: 'M20 50 L68 18 L62 50 L68 82 Z' },
  right: { col: C.kohl, ink: C.sarson, fill: 'M80 50 L32 18 L38 50 L32 82 Z' },
  move: { col: C.kohl, ink: C.sarson, fill: 'M10 50 L40 28 L40 72 Z M90 50 L60 28 L60 72 Z' },
  pause: { col: '#6d2a17', ink: C.bone, line: 'M37 30 L36 70 M63 29 L64 71', w: 12 },
} satisfies Record<string, Art>;
export type ArtName = keyof typeof ART;
export const art = (name: string): Art | null => (name in ART ? ART[name as ArtName] : null);

const DAUB = 'M48 4 C74 1 95 18 96 44 C98 70 82 95 54 96 C26 98 5 82 4 54 C2 28 20 7 48 4 Z';
const SHADE = 'M4 56 C22 82 66 86 96 46 C98 72 82 95 54 96 C26 98 6 82 4 56 Z';
const GLINT = 'M17 30 C28 15 46 10 64 13 M27 31 C33 24 41 20 49 19';

export function artSvg(name: ArtName): string {
  const a: Art = ART[name], line = a.line ? `<path d="${a.line}" fill="none" stroke="${a.ink}" stroke-width="${a.w}"/>` : '';
  return `<svg viewBox="0 0 100 100" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round"><path d="${DAUB}" fill="${a.col}" stroke="${C.ink}" stroke-width="7"/><path d="${SHADE}" fill="${C.ink}" opacity=".26"/><path d="${GLINT}" fill="none" stroke="#fff3d4" stroke-width="2.6" opacity=".5"/>${a.fill ? `<path d="${a.fill}" fill="${a.ink}"/>` : ''}${line}</svg>`;
}
/** The mark alone, in the top left corner x,y at the given size. */
export function drawMark(g: CanvasRenderingContext2D, name: string, x: number, y: number, size: number) {
  const a = art(name); if (!a) return;
  g.save(); g.translate(x, y); g.scale(size / 100, size / 100); g.fillStyle = g.strokeStyle = a.ink; g.lineCap = g.lineJoin = 'round';
  if (a.fill) g.fill(new Path2D(a.fill)); if (a.line) { g.lineWidth = a.w!; g.stroke(new Path2D(a.line)); }
  g.restore();
}
export const markSvg = (name: string): string => { const a = art(name); return a ? `<svg viewBox="0 0 100 100" aria-hidden="true" stroke-linecap="round" stroke-linejoin="round">${a.fill ? `<path d="${a.fill}" fill="${a.ink}"/>` : ''}${a.line ? `<path d="${a.line}" fill="none" stroke="${a.ink}" stroke-width="${a.w}"/>` : ''}</svg>` : ''; };
