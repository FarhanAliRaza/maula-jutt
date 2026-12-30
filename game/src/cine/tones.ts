import type { ArenaDef, FighterId } from '../core/contracts';
import { clamp } from '../core/math';
import type { FaceTones } from './face';

export const mixHex = (a: string, b: string, t: number): string => {
  const A = parseInt(a.slice(1), 16), B = parseInt(b.slice(1), 16), k = clamp(t, 0, 1), c = (s: number) => Math.round(((A >> s) & 255) * (1 - k) + ((B >> s) & 255) * k);
  return '#' + ((1 << 24) | (c(16) << 16) | (c(8) << 8) | c(0)).toString(16).slice(1);
};
/** The two men as the light of this field would show them up close. */
export function closeTones(A: ArenaDef, id: FighterId): FaceTones {
  const sh = A.shadow, rim = A.rim;
  return id === 0
    ? { dark: mixHex('#4a1518', sh, .45), mid: mixHex('#a34a26', sh, .14), light: mixHex('#e08a3c', rim, .3), hot: mixHex(rim, '#ffffff', .3), turban: [mixHex('#7d100d', sh, .35), '#c9241a', mixHex('#f2683c', rim, .3)], hair: '#120809', iris: '#8f4c17', white: mixHex('#f0e6d2', rim, .2) }
    : { dark: mixHex('#123038', sh, .5), mid: mixHex('#5b5a4c', sh, .22), light: mixHex('#a88f64', rim, .28), hot: mixHex(rim, '#ffffff', .3), turban: [mixHex('#0a3f40', sh, .4), '#177a77', mixHex('#67c4b4', rim, .25)], hair: '#0a0c10', iris: '#74803a', white: mixHex('#e8e6d0', rim, .15) };
}
/** The two men as a hoarding painter sees them: heat for the hero, green light for the man you came to hate. */
export const POSTER_FACE: readonly [FaceTones, FaceTones] = [
  { dark: '#5a1a1c', mid: '#b8552c', light: '#eb9a44', hot: '#ffe08a', turban: ['#7d100d', '#d3261c', '#f2683c'], hair: '#140a0a', iris: '#8a4a16', white: '#f0e6d2' },
  { dark: '#0c2a33', mid: '#3f7f78', light: '#a4c79c', hot: '#eef0d0', turban: ['#0a3f40', '#1b8a86', '#67c4b4'], hair: '#0b0f14', iris: '#8a9a3a', white: '#e8ead0' },
];
