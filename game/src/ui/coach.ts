import type { DuelState, FrameInfo } from '../core/contracts';

/* The man in the next seat: one short line when a player meets a problem, and silence once he has solved it himself.
   No drawing here, so the rules can be tested. */
export type HintId = 'rok' | 'tap' | 'glow' | 'breath' | 'bharak';
/** Times the player must do the thing before its hint is retired for good. */
export const LEARNT: Record<HintId, number> = { rok: 3, tap: 2, glow: 2, breath: 2, bharak: 1 };
/* Only the glowing blade may cut in on another line: it is the one with a clock on it. */
const RANK: HintId[] = ['glow', 'rok', 'tap', 'breath', 'bharak'];
const HOLD = 3, SWAP = .12;                                      // seconds a line stays, and to fade either way
const AGAIN: Record<HintId, number> = { rok: 7, tap: 9, glow: 4, breath: 14, bharak: 16 };   // seconds before the same line may return
const WAIT = 1.5;                                                // a line that could not be shown at once is stale after this

export interface Store { load(): string | null; save(s: string | null): void; }

export class Coach {
  private count: Partial<Record<HintId, number>> = {};
  private now = 0; private guardAt = -9; private struck = 0; private blocks = 0; private perfects = 0;
  private glowing = false; private dodged = false; private hurt = false; private low = false; private pipFor = 0;
  private live: { id: HintId; at: number } | null = null;
  private wanted: Partial<Record<HintId, number>> = {}; private shownAt: Partial<Record<HintId, number>> = {};

  constructor(private store: Store) {
    try { const v = JSON.parse(store.load() || '{}'); if (v && typeof v === 'object') this.count = v; } catch { /* unreadable: teach again */ }
  }
  retired(id: HintId) { return (this.count[id] ?? 0) >= LEARNT[id]; }
  forget() { this.count = {}; this.shownAt = {}; this.wanted = {}; this.live = null; this.store.save(null); }
  newDuel() { this.live = null; this.wanted = {}; this.shownAt = {}; this.struck = this.blocks = this.perfects = this.pipFor = 0; this.glowing = this.dodged = this.hurt = this.low = false; this.guardAt = this.now - 9; }

  private did(id: HintId) {
    if (this.retired(id)) return;
    this.count[id] = (this.count[id] ?? 0) + 1; this.store.save(JSON.stringify(this.count));
    if (this.live?.id === id && this.retired(id)) this.live.at = Math.min(this.live.at, this.now - HOLD + SWAP);
  }
  private want(id: HintId) { if (!this.retired(id)) this.wanted[id] = this.now; }

  /** What to say on this frame, and how strongly. Null for nothing. */
  update(f: FrameInfo): { id: HintId; alpha: number } | null {
    const s: DuelState = f.state, [me, him] = s.fighters;
    if (s.phase !== 'fight') { this.live = null; return null; }

    for (const e of f.events) {
      if (e.type === 'guardUp' && e.fighter === 0) { this.guardAt = this.now; this.struck = 0; }
      else if (e.type === 'hit' && e.target === 0) {
        if (e.tier === 1) { this.blocks++; this.did('rok'); if (this.blocks >= 3 && !this.perfects) { this.want('tap'); this.blocks = 0; } }
        else {
          this.hurt = true;
          /* A blow that broke a held guard is the other lesson, not this one. */
          if (this.now - this.guardAt > 2 && ++this.struck >= 2) { this.want('rok'); this.struck = 0; }
        }
      }
      else if (e.type === 'perfectRok' && e.fighter === 0) { this.perfects++; this.blocks = 0; this.did('rok'); this.did('tap'); }
      else if (e.type === 'dodge' && e.fighter === 0) this.dodged = true;
      else if (e.type === 'roar' && e.fighter === 0 && !e.opener) this.did('bharak');
    }
    if (me.guarding || me.action === 'guard' || me.action === 'guardHit') { this.guardAt = this.now; this.struck = 0; }

    /* The glow starts when his charge fills and lasts through the swing. Getting out of its way is the lesson learnt. */
    const glow = him.tell === 'unblockable' || (this.glowing && him.action === 'heavy' && him.stage !== 'recovery');
    if (glow && !this.glowing) { this.dodged = me.action === 'dodge'; this.hurt = false; this.want('glow'); }
    if (!glow && this.glowing && this.dodged && !this.hurt && him.action === 'heavy') this.did('glow');
    this.glowing = glow;

    const k = me.dum / me.dumMax, broken = me.action === 'broken';
    if (broken) this.low = false;
    else if (k < .3) { if (!this.low) this.low = true; this.want('breath'); }
    else if (this.low && k > .4) { this.low = false; this.did('breath'); }
    this.pipFor = me.josh >= 1 - 1e-9 ? this.pipFor + f.dt : 0;
    if (this.pipFor > .8) this.want('bharak');

    /* Nothing over a freeze or its flash, and nothing beside the big prompts for a broken man. The clock waits too. */
    if (s.hitstop > 0 || broken || him.action === 'broken' || me.action === 'finisher' || me.action === 'executed') { if (broken || him.action === 'broken') this.live = null; return null; }
    this.now += f.paused ? 0 : f.dt;

    if (this.live && this.now - this.live.at > HOLD) this.live = null;
    for (const id of RANK) {
      const at = this.wanted[id]; if (at === undefined) continue;
      if (this.now - at > WAIT || this.retired(id)) { delete this.wanted[id]; continue; }
      if (this.live && !(id === 'glow' && this.live.id !== 'glow')) continue;
      if (this.now - (this.shownAt[id] ?? -99) < AGAIN[id]) continue;
      this.live = { id, at: this.now }; this.shownAt[id] = this.now; delete this.wanted[id]; break;
    }
    if (!this.live) return null;
    const a = this.now - this.live.at;
    return { id: this.live.id, alpha: Math.max(.02, Math.min(1, a / SWAP, (HOLD - a) / (SWAP * 2))) };
  }
}
