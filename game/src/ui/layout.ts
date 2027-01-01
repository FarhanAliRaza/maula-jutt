/* Where the on-screen controls go, in CSS pixels. No DOM, so every window shape can be tested.

   The buttons are an arc around the right thumb, written for a 390 px high phone and measured from the bottom right
   corner: [from the right edge, from the bottom, across]. Vaar is biggest and nearest; the outer one is the rarest. */
export type ButtonName = 'vaar' | 'rok' | 'heavy' | 'dodge' | 'roar';
export const ARC: Record<ButtonName, [number, number, number]> = { vaar: [62, 62, 84], rok: [152, 46, 72], heavy: [130, 121, 66], dodge: [62, 152, 64], roar: [122, 196, 60] };
const WIDE = 188, HIGH = 226, SMALLEST = 56 / 60;               // the arc's extent, and the scale at which its smallest button is 56 px
const PAD = { w: 176, h: 78, min: 112 };
export interface Round { x: number; y: number; d: number; }      // centre and width
export interface Box { x: number; y: number; w: number; h: number; }
export interface Layout {
  /** True when the controls have their own space under the picture. */
  below: boolean;
  buttons: Record<ButtonName, Round>; pause: Round; pad: Box; zone: Box;
  /** The strip for subtitles: left and right margins, and a top (under the picture) or a bottom (over it). */
  subs: { l: number; r: number; top: number | null; bottom: number | null };
}
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const apart = (a: Round, b: Round, gap: number) => Math.hypot(a.x - b.x, a.y - b.y) >= (a.d + b.d) / 2 + gap;

export function touchLayout(W: number, H: number, pic: Box, safe = { l: 0, r: 0, t: 0, b: 0 }): Layout {
  const wide = W - safe.l - safe.r, foot = pic.y + pic.h, free = H - safe.b - foot, below = free >= HIGH * SMALLEST + 8;
  let s = below ? clamp(Math.min(wide / 345, (free - 12) / HIGH), SMALLEST, 1.5) : clamp(Math.min((H - safe.b) / 390, wide / 700), SMALLEST, 1.35);
  s = Math.max(.2, Math.min(s, (wide - 28) / (WIDE + PAD.min), (H - safe.t - safe.b - 8) / (HIGH + 54)));      // a tiny window: smaller beats overlapping
  const lift = below ? clamp((free - HIGH * s - 70) * .45, 0, 130) : 0, R = W - safe.r, B = H - safe.b - lift;

  const buttons = {} as Layout['buttons'];
  for (const k in ARC) { const [x, y, d] = ARC[k as ButtonName]; buttons[k as ButtonName] = { x: R - x * s, y: B - y * s, d: d * s }; }
  const w = Math.min(PAD.w * s, wide - WIDE * s - 28), h = PAD.h * s, pad = { x: safe.l + 12, y: B - 24 * s - h, w, h };
  const top = pad.y - 46 * s, zone = { x: pad.x - 12, y: top, w: w + 24, h: H - top };

  /* Pause: in the black beside the picture if there is any, otherwise under the rival's breath line. With the controls
     below, under the picture's corner. Whatever is taken, it moves along. */
  const d = Math.min(48, 54 * Math.max(s, .5)), px = pic.w / 640, edge = R - 10 - d / 2, bar = R - (pic.x + pic.w) >= d + 8;
  const line = below ? foot + 10 + d / 2 : bar ? safe.t + 10 + d / 2 : pic.y + 38 * px + d / 2;
  const clear = (p: Round) => Object.values(buttons).every(b => apart(p, b, 6)) && !(p.x - d / 2 < zone.x + zone.w && p.y + d / 2 > zone.y);
  const tries: Round[] = [{ x: edge, y: line, d }, { x: R - WIDE * s - d / 2, y: line, d }, { x: safe.l + 12 + d / 2, y: line, d }];
  const pause = tries.find(clear) ?? tries[0];

  const subs = below
    ? { l: safe.l + 12 + (pause.x < W / 2 ? d + 10 : 0), r: pause.x < W / 2 ? 12 : W - pause.x + d / 2 + 10, top: foot + 8, bottom: null }
    : { l: Math.max(pic.x, pad.x + w) + 8, r: Math.max(W - pic.x - pic.w, W - R + WIDE * s) + 8, top: null, bottom: H - foot };
  return { below, buttons, pause, pad, zone, subs };
}
