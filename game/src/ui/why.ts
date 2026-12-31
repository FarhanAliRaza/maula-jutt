import type { DuelStats, Lang, TellKind } from '../core/contracts';
import { count, t, type StringKey } from './strings';

type During = keyof DuelStats['playerHitDuring'];
const WHEN: Record<During, StringKey> = {
  idle: 'whyIdle', walk: 'whyWalk', attackStartup: 'whyStartup', attackRecovery: 'whyRecovery', guardBroken: 'whyGuard', dodgeRecovery: 'whyDodge', roar: 'whyRoar',
};
/* Some mistakes have one cure whatever hit you. For the rest the advice is about the blow you did not read. */
const CURE: Partial<Record<During, StringKey>> = { attackRecovery: 'doRecovery', dodgeRecovery: 'doDodge', roar: 'doOwnRoar', guardBroken: 'doUnblockable' };
const READ: Record<TellKind, StringKey> = { light: 'doLight', heavy: 'doHeavy', unblockable: 'doUnblockable', roar: 'doRoar', finisher: 'doAny' };

function top<K extends string>(m: Partial<Record<K, number>>): [K, number] | null {
  let best: [K, number] | null = null;
  for (const k in m) { const v = m[k] ?? 0; if (v > 0 && (!best || v > best[1])) best = [k, v]; }
  return best;
}

/** Why the duel went the way it did: what happened, then the one thing to do about it. */
export function why(stats: DuelStats, won: boolean, lang: Lang): string {
  if (won) {
    const rok = stats.perfectRoks[0], dodge = stats.perfectDodges[0], beat = stats.onBeatHits[0], hits = stats.hitsLanded[0];
    const say = (k: StringKey, n: number, plural: [string, string] | null) => { const s = t(lang, k, { n: count(lang, n) }); return lang === 'en' && plural && n > 1 ? s.replace(plural[0], plural[1]) : s; };
    if (rok && rok >= dodge) return say('winRok', rok, ['Rok', 'Roks']);
    if (dodge) return say('winDodge', dodge, ['dodge', 'dodges']);
    if (beat >= 3 || (beat && beat * 2 >= hits)) return say('winBeat', beat, null);
    return hits > 1 ? say('winHits', hits, null) : t(lang, 'winAny');
  }
  /* A man who barely raised his guard does not need to know which mistake was the commonest. */
  const taken = stats.hitsLanded[1], stopped = stats.hitsBlocked[0] + stats.perfectRoks[0] + stats.perfectDodges[0];
  if (taken >= 3 && stopped * 5 < taken) return t(lang, 'whyNoRok', { b: lang === 'en' ? (stopped ? count(lang, stopped).toLowerCase() : 'none') : count(lang, stopped), m: lang === 'en' ? count(lang, taken + stopped).toLowerCase() : count(lang, taken + stopped) });
  const during = top(stats.playerHitDuring), by = top(stats.playerHitBy);
  if (!during) return t(lang, 'whyNone') + ' ' + t(lang, by ? READ[by[0]] : 'doAny');
  const cure = CURE[during[0]] ?? (by ? READ[by[0]] : 'doAny');
  return t(lang, WHEN[during[0]], { n: count(lang, during[1]) }) + ' ' + t(lang, cure);
}
