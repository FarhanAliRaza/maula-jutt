import { TICK_HZ, type DrummerState, type DuelState, type FighterId, type FrameInfo, type GameEvent, type Settings, type TellKind } from '../core/contracts';
import { arenaDef } from '../core/arenas';
import { clamp, rng } from '../core/math';
import { tuning, tuningGroups } from '../core/tuning';
import { TickClock } from './clock';
import { chimta, chimtaRattle, dagga, roll, tili } from './drum';
import { clang, clash, cut, knock, rip, split, VARIANTS } from './hits';
import { bristle, chargeFull, cloth, dodge, drip, fall, flinch, footfall, guardUp, josh, tell, uiSound, whoosh, type UiSound } from './moves';
import { bharak, crowdAnswer, crowdGasp, exhale, grunt } from './voices';
import { algoza, breath, chargeTone, wind } from './beds';
import { Desk, Group, LEVELS, LIMITER_DELAY } from './mix';
import { nextBeat, notesBetween, type Stroke } from './patterns';
import type { Held, SoundOpts, Voice } from './synth';
/* The score and the sound of the fight, on any audio context: the live one, or an offline one in the tests. */

export const TIMING = tuning('audio.timing', { aheadMs: 120, settle: .5, snapMs: 40, haltMs: 120, eventLeadMs: 2, swing: .18, stopTauMs: 16 });
const MAX_OUTPUT_LATENCY = .1;        // beyond this (some wireless headphones) the reported number is not worth trusting

/** What the drum should be doing. The look and the roar are played without it: tension is built by taking things away. */
export function drumFor(s: Pick<DuelState, 'phase' | 'beat'>): DrummerState {
  return s.phase === 'stare' || s.phase === 'roar' || s.phase === 'clash' ? 'stop' : s.beat.drummer;
}
/** Wind and drone levels (0..1) and the wind's pitch. */
export function airFor(s: Pick<DuelState, 'phase' | 'beat'>): { wind: number; pitch: number; drone: number } {
  const quiet = s.beat.drummer === 'stop' || s.beat.drummer === 'dagga';
  switch (s.phase) {
    case 'walk': return { wind: 1, pitch: 1, drone: 0 };
    case 'stare': return { wind: .8, pitch: .5, drone: 0 };
    case 'roar': return { wind: .5, pitch: .42, drone: 0 };
    case 'clash': return { wind: .2, pitch: .8, drone: 0 };
    case 'fight': return quiet ? { wind: 0, pitch: .6, drone: 0 } : { wind: .16, pitch: 1, drone: 1 };
    case 'tasveer': return { wind: 0, pitch: 1, drone: 0 };
    case 'settle': return { wind: .5, pitch: 1, drone: quiet ? 0 : .7 };
    default: return { wind: .3, pitch: 1, drone: 0 };
  }
}
/* Where the second flute wanders, in semitones over the drone, a note every two beats. */
const ROAM = [7, 7, 8, 7, 5, 7, 3, 5, 7, 10, 8, 7, 5, 3, 1, 0];

interface Queued { pos: number; stroke: Stroke; voice: Voice; }

export class Engine {
  private readonly desk: Desk;
  /* drum: the pattern. feature: his solo moments, which must outlive a stop. */
  private readonly drum: Group; private readonly feature: Group; private readonly hits: Group; private readonly voices: Group; private readonly menu: Group;
  private readonly air: GainNode; private readonly droneOut: GainNode; private readonly drumPan: StereoPannerNode;
  private readonly clock = new TickClock(TICK_HZ, TIMING);
  private readonly r: () => number; private readonly drumR: () => number;
  private windBed: Held | null = null; private flutes: Held | null = null;
  private charge: (Held | null)[] = [null, null]; private breathBed: Held | null = null; private lastBreath = 0;
  private queue: Queued[] = [];
  private plan: { state: DrummerState; from: number }[] = [{ state: 'stop', from: 0 }];      // what is playing, then what is coming
  private drumming: DrummerState = 'stop';
  private planned = 0; private sounded = -Infinity;
  private lastTick = -1; private lastMoved = -Infinity; private halted = true; private muted = false; private settling = false;
  private lastDagga = -Infinity; private accented = NaN; private airKey = ''; private roamAt = -1;
  private lastVariant = new Map<string, number>();
  /** Every drum note as it is scheduled, for the tests: position in beats and audio time. */
  onNote: ((pos: number, stroke: Stroke, time: number) => void) | null = null;

  constructor(readonly ctx: BaseAudioContext, out: AudioNode, seed = 1) {
    this.r = rng(seed); this.drumR = rng(seed + 1);
    const d = this.desk = new Desk(ctx, out);
    this.drumPan = ctx.createStereoPanner(); this.drumPan.connect(d.music);
    this.drum = new Group(ctx, this.drumPan, .5); this.feature = new Group(ctx, d.sfx, 1); this.hits = new Group(ctx, d.sfx, .8); this.voices = new Group(ctx, d.sfx, 1.3); this.menu = new Group(ctx, d.sfx, .3);
    this.air = ctx.createGain(); this.air.connect(d.sfx); this.droneOut = ctx.createGain(); this.droneOut.connect(d.music);
    this.clock.early = LIMITER_DELAY;
  }

  setLevels(s: Pick<Settings, 'master' | 'music' | 'sfx'>): void { this.desk.levels(s); }
  setPaused(p: boolean): void { this.muted = p; if (p) this.halt(.03); }
  ui(k: UiSound): void { uiSound(this.ctx, this.menu.input, this.now(), k, { vol: LEVELS.ui, r: this.r }); }

  /** The soonest a sound asked for now is sure to be played whole. */
  private now(): number { return this.ctx.currentTime + TIMING.eventLeadMs / 1000; }

  update(f: FrameInfo, frac: number): void {
    const s = f.state, now = this.ctx.currentTime;
    this.desk.levels(f.settings);
    for (const g of [this.drum, this.feature, this.hits, this.voices, this.menu]) g.sweep(now);
    if (s.tick < this.lastTick) { this.halt(.02); this.lastMoved = -Infinity; this.sounded = -Infinity; this.lastTick = -1; }
    if (s.tick !== this.lastTick) { if (this.lastTick >= 0 || s.tick > 0) this.lastMoved = now; this.lastTick = s.tick; }
    /* The simulation also stands still on the title and the result card, where nobody says "paused". */
    if (this.muted || f.paused || now - this.lastMoved > TIMING.haltMs / 1000) { this.halt(this.muted || f.paused ? .03 : .12); return; }
    this.halted = false;

    const lat = LIMITER_DELAY + clamp((this.ctx as Partial<AudioContext>).outputLatency || 0, 0, MAX_OUTPUT_LATENCY);
    this.clock.early += (lat - this.clock.early) * (this.clock.anchored ? .02 : 1);
    if (this.clock.observe(now, s.tick + clamp(frac, 0, 1), f.dt)) this.reseat(s, now);

    for (const e of f.events) this.event(e, s);
    this.drummer(s, now);
    this.steer(s, now);
  }

  /* ---------------------------------------------------------------- the drum */
  private posAt(s: DuelState, t: number): number { return (this.clock.tickAt(t) - s.beat.originTick) / s.beat.ticksPerBeat; }
  private timeAt(s: DuelState, pos: number): number { return this.clock.timeOf(s.beat.originTick + pos * s.beat.ticksPerBeat); }

  /** Take back every note that has not sounded yet, from this position on. */
  private unplan(from: number, now: number): void {
    this.queue = this.queue.filter(q => { if (q.voice.start <= now) return false; if (q.pos < from) return true; q.voice.stop(now); return false; });
    this.planned = Math.min(this.planned, from);
  }
  /** The clock jumped: what was planned is in the wrong place. Never play a stroke twice. */
  private reseat(s: DuelState, now: number): void {
    this.track(now); this.unplan(-Infinity, now); this.planned = Math.max(this.posAt(s, now + .004), this.sounded + 1e-6);
    this.plan = [{ state: this.drumming, from: this.planned }];
  }
  private track(now: number): void { for (const q of this.queue) if (q.voice.start <= now) this.sounded = Math.max(this.sounded, q.pos); }

  private drummer(s: DuelState, now: number): void {
    this.track(now);
    const want = drumFor(s);
    if (want !== this.drumming) {
      this.drumming = want;
      if (want === 'stop' || want === 'dagga') {
        this.unplan(-Infinity, now); this.plan = [{ state: 'stop', from: this.posAt(s, now) }]; this.planned = this.plan[0].from;
        if (want === 'stop') this.drum.kill(now, TIMING.stopTauMs / 1000); else this.bigDagga();
      } else {
        const b = nextBeat(this.posAt(s, now + .004)), cur = this.plan.filter(p => p.from < b);
        this.unplan(b, now); this.plan = [cur.length ? cur[cur.length - 1] : { state: 'stop', from: -Infinity }, { state: want, from: b }];
      }
    }
    const pan = arenaDef(s.arena).drummerX, me = s.fighters[0].x, near = 1 - clamp(Math.abs(me - pan) / 9, 0, 1) * .28;      // he is in the scene: louder as you come near
    this.drumPan.pan.setTargetAtTime(clamp((pan - me) / 14, -.45, .45), now, .15);

    const to = this.posAt(s, now + TIMING.aheadMs / 1000), full = s.phase === 'settle';
    for (let i = 0; i < this.plan.length; i++) {
      const a = Math.max(this.plan[i].from, this.planned), b = Math.min(to, this.plan[i + 1]?.from ?? Infinity);
      for (const n of notesBetween(this.plan[i].state, a, b, TIMING.swing, full)) this.strike(s, n.pos, n.stroke, n.vel, LEVELS.drum * near, now);
    }
    this.planned = Math.max(this.planned, to);
    while (this.plan.length > 1 && this.plan[1].from <= this.planned) this.plan.shift();
    this.queue = this.queue.filter(q => q.voice.start > now);
  }
  private strike(s: DuelState, pos: number, stroke: Stroke, vel: number, vol: number, now: number): void {
    const t = this.timeAt(s, pos); if (t < now) return;
    const v = vel * (.93 + this.drumR() * .14), o = { vel: v, vol, r: this.drumR }, out = this.drum.input;
    const voice = stroke === 'dagga' ? dagga(this.ctx, out, t, o) : stroke === 'tili' ? tili(this.ctx, out, t, { ...o, rim: this.drumR() < .12 }) : chimta(this.ctx, out, t, { ...o, vol: vol * .5 });
    this.queue.push({ pos, stroke, voice }); this.onNote?.(pos, stroke, t);
  }
  /** The drummer answers a clean hit with a crack on the next beat. */
  private accent(s: DuelState): void {
    const now = this.ctx.currentTime; if (drumFor(s) === 'stop' || drumFor(s) === 'dagga') return;
    const b = nextBeat(this.posAt(s, now + .02)); if (this.accented === b) return; this.accented = b;
    this.strike(s, b, 'tili', 1.15, LEVELS.drum * 1.15, now);
  }
  private bigDagga(): void {
    const t = this.now(); if (t - this.lastDagga < .4) return; this.lastDagga = t;
    dagga(this.ctx, this.feature.input, t, { vel: 1, big: true, vol: 1.05, r: this.r });
  }

  /* ---------------------------------------------------------------- the fight */
  private pan(s: DuelState, x: number): number { const mid = (s.fighters[0].x + s.fighters[1].x) / 2; return clamp((x - mid) / 7, -.4, .4); }
  /** A variation that is not the one just heard. */
  private other(key: string): number { const last = this.lastVariant.get(key) ?? -1; let v = Math.floor(this.r() * (VARIANTS - (last < 0 ? 0 : 1))); if (last >= 0 && v >= last) v++; this.lastVariant.set(key, v); return v; }
  private layers(key: string): [number, number, number] { return [this.other(key + 'a'), this.other(key + 'b'), this.other(key + 'c')]; }
  private hush(tau: number): void { const t = this.ctx.currentTime; for (const g of [this.feature, this.hits, this.voices, this.drum]) g.kill(t, tau); this.releaseHeld(t); this.airTo(0, 1, 0, t, tau); }

  private event(e: GameEvent, s: DuelState): void {
    const { ctx, r } = this, t = this.now(), H = this.hits.input, V = this.voices.input, L = LEVELS;
    const at = (id: FighterId) => this.pan(s, s.fighters[id].x), side = (id: FighterId, v: number): SoundOpts => ({ vol: v * (id ? L.rivalSide : 1), pan: at(id), r });
    switch (e.type) {
      case 'step': footfall(ctx, H, t, side(e.fighter, L.moves * .55)); break;
      case 'whoosh':
        whoosh(ctx, H, t, { ...side(e.fighter, L.moves), weapon: e.weapon, heavy: e.heavy, lead: e.lead / TICK_HZ });
        if (e.heavy || (/3/.test(e.move) && this.r() < .7)) grunt(ctx, V, t, { ...side(e.fighter, L.voices * .6), who: e.fighter, kind: 'effort', hard: e.heavy });
        break;
      case 'hit': {
        const o = { vol: L.hits, pan: this.pan(s, e.x), r, v: this.layers('hit'), weapon: e.weapon, heavy: e.heavy };
        if (e.tier === 1) knock(ctx, H, t, { ...o, vol: L.hits * .8 });
        else {
          cut(ctx, H, t, o); this.accent(s);
          if (e.heavy || this.r() < .6) grunt(ctx, V, t + .035, { ...side(e.target, L.voices * .75), who: e.target, kind: 'hurt', hard: e.heavy });
        }
        if (e.onBeat) chimta(ctx, H, t, { vol: L.hits * (e.tier === 1 ? .3 : .5), pan: o.pan, r });
        break;
      }
      case 'perfectRok': clang(ctx, H, t, { vol: L.hits, pan: this.pan(s, e.x), r, v: this.layers('rok') }); chimta(ctx, H, t + .03, { vol: L.hits * .45, r }); this.desk.duck(t); break;
      case 'perfectDodge': rip(ctx, H, t, { vol: L.hits * .9, pan: this.pan(s, e.x), r }); chimta(ctx, H, t + .05, { vol: L.hits * .35, r }); this.desk.duck(t); break;
      case 'guardBreak': split(ctx, H, t, { vol: L.hits * .85, pan: this.pan(s, e.x), r }); break;
      case 'dumBreak': {
        const end = roll(ctx, this.feature.input, t + .03, { vol: .8, r }); this.desk.duck(t);
        crowdGasp(ctx, V, end - .06, { vol: L.voices * .8, r }); exhale(ctx, V, end + .12, { ...side(e.fighter, L.voices * 1.1), who: e.fighter }); break;
      }
      case 'dumRecover': if (e.how === 'time') tell(ctx, V, t, 'roar', { ...side(e.fighter, L.voices * .4), dur: .35 }); break;
      case 'chargeStart': this.dropCharge(e.fighter, this.ctx.currentTime); this.charge[e.fighter] = chargeTone(ctx, H, ctx.currentTime); cloth(ctx, H, t, side(e.fighter, L.moves * .8)); break;
      case 'chargeFull':
        chargeFull(ctx, H, t, side(e.fighter, L.moves));
        this.warn(e.fighter, 'unblockable', .5, t); break;              // from here his blow cannot be blocked, and the release itself gives no new warning
      case 'guardUp': guardUp(ctx, H, t, side(e.fighter, L.moves * .8)); break;
      case 'dodge': dodge(ctx, H, t, side(e.fighter, L.moves)); break;
      case 'roar': {
        const res = s.opener.result, crowdVol = res === 'early' || res === 'late' ? .45 : 1;
        this.dropBreath(ctx.currentTime);
        bharak(ctx, V, t, { ...side(e.fighter, L.voices * 1.15), who: e.fighter, opener: e.opener, drum: this.feature.input, crowdVol: e.fighter ? 0 : crowdVol }); break;
      }
      case 'josh': josh(ctx, this.feature.input, t, { ...side(e.fighter, L.meters * (e.fighter ? .35 : 1)), pips: e.pips, gained: e.gained }); break;
      case 'tell': this.warn(e.fighter, e.kind, e.ticks / TICK_HZ, t); break;
      case 'opener':
        if (e.step === 'breathStart') { this.dropBreath(ctx.currentTime); this.breathBed = breath(ctx, V, ctx.currentTime); this.lastBreath = 0; }
        else if (e.step === 'breathFull') { this.dropBreath(ctx.currentTime); tili(ctx, this.feature.input, t, { vel: .3, vol: .3, r }); }     // the ring is full: one tick, then only wind
        else if (e.step === 'flinch') flinch(ctx, H, t, { vol: L.hits * .9, r, pan: at(1) });
        break;
      case 'phase':
        if (e.phase === 'clash') {                                    // the blades meet a little way into the phase
          const wait = (tuningGroups().get('sim.opener')?.impactTick ?? 12) / TICK_HZ;
          whoosh(ctx, H, t, { vol: L.moves * .7, r, heavy: true, lead: wait }); clash(ctx, H, t + wait, { vol: L.hits, r });
        }
        else if (e.phase === 'settle') this.settling = true;
        break;
      case 'finisherStart': grunt(ctx, V, t, { ...side(e.fighter, L.voices * .7), who: e.fighter, kind: 'effort', hard: true }); break;
      case 'finisherHit':                                           // it lands, and before it can ring the picture and the sound are both cut
        this.releaseHeld(ctx.currentTime); if (s.phase === 'tasveer') break;
        cut(ctx, H, t, { vol: L.hits, r, v: this.layers('hit'), weapon: e.weapon, heavy: true, pan: this.pan(s, e.x) }); this.desk.duck(t); break;
      case 'tasveer': this.painting(e.beat, s, t); break;
      case 'duelEnd': case 'beat': case 'drummer': break;         // the drum follows the state, not these
    }
  }
  private warned = [-Infinity, -Infinity];
  private warn(id: FighterId, kind: TellKind, dur: number, t: number): void {
    if (kind === 'unblockable') { if (t - this.warned[id] < .6) return; this.warned[id] = t; }
    tell(this.ctx, this.hits.input, t, kind, { vol: LEVELS.tells * (id ? LEVELS.rivalSide : LEVELS.playerTell), pan: id ? .25 : -.25, r: this.r, dur });
  }
  private painting(beat: Extract<GameEvent, { type: 'tasveer' }>['beat'], s: DuelState, t: number): void {
    const F = this.feature.input, { ctx, r } = this;
    switch (beat) {
      case 'black': this.hush(.003); break;
      case 'stroke': bristle(ctx, this.hits.input, t, { vol: LEVELS.hits * .85, r, dur: Math.max(.2, (s.tasveer?.beats.stroke ?? 45) / TICK_HZ) }); break;
      case 'hoarding': this.hits.kill(this.ctx.currentTime, .01); this.bigDagga();
        if (s.tasveer?.weapon === 'kushti') crowdAnswer(ctx, F, t + .4, { vol: .6, r }); else chimtaRattle(ctx, F, t + .4, { vol: .5, r });
        break;
      case 'drip': drip(ctx, F, t, { vol: .5, r }); break;
      case 'skip': this.hush(.012); break;
      case 'flash': this.feature.kill(this.ctx.currentTime, .05); break;
    }
  }

  /* ---------------------------------------------------------------- what lasts */
  private dropCharge(i: FighterId, t: number): void { this.charge[i]?.stop(t, .06); this.charge[i] = null; }
  private dropBreath(t: number): void { this.breathBed?.stop(t, .09); this.breathBed = null; }
  private releaseHeld(t: number): void { this.dropCharge(0, t); this.dropCharge(1, t); this.dropBreath(t); }
  private airTo(level: number, pitch: number, drone: number, t: number, tau: number): void {
    const key = level + '|' + pitch + '|' + drone; if (key === this.airKey) return; this.airKey = key;
    if (level || this.windBed) (this.windBed ??= wind(this.ctx, this.air, t)).set(level * LEVELS.wind, pitch, t, tau);
    if (drone || this.flutes) { this.droneOut.gain.setTargetAtTime(drone * LEVELS.drone, t, tau); if (drone && !this.flutes) { this.flutes = algoza(this.ctx, this.droneOut, t); this.droneOut.gain.cancelScheduledValues(t); this.droneOut.gain.setValueAtTime(0, t); this.droneOut.gain.setTargetAtTime(drone * LEVELS.drone, t, tau); this.flutes.set(1, 7, t, .01); } }
  }
  private steer(s: DuelState, now: number): void {
    const a = airFor(s), sudden = s.beat.drummer === 'stop' && s.phase !== 'stare';
    this.airTo(a.wind, a.pitch, a.drone, now, sudden && !a.wind ? TIMING.stopTauMs / 1000 : s.phase === 'stare' ? .35 : .5);
    if (this.flutes && a.drone) { const n = Math.floor(this.posAt(s, now) / 2); if (n !== this.roamAt) { this.roamAt = n; this.flutes.set(1, ROAM[((n % ROAM.length) + ROAM.length) % ROAM.length], now); } }
    for (const i of [0, 1] as const) { const c = this.charge[i]; if (!c) continue; if (s.fighters[i].action !== 'heavyCharge') this.dropCharge(i, now); else c.set(LEVELS.moves * (i ? .6 : .5), s.fighters[i].charge, now); }
    if (this.breathBed) {
      const b = s.opener.breath; if (s.phase !== 'stare' && s.phase !== 'roar') this.dropBreath(now);
      else { this.breathBed.set(b >= this.lastBreath && b < 1 ? LEVELS.voices : 0, b, now); this.lastBreath = b; }
    }
    if (this.settling && s.phaseTick > 6) { this.settling = false; const l = s.winner === 0 ? 1 : 0; fall(this.ctx, this.hits.input, this.now(), { vol: LEVELS.hits * .6, r: this.r, pan: this.pan(s, s.fighters[l].x) }); }
  }
  /** Stop everything and forget where the beat was. The next moving frame finds it again. */
  private halt(tau: number): void {
    if (this.halted) return; this.halted = true;
    const t = this.ctx.currentTime; this.track(t); this.unplan(-Infinity, t); this.hush(tau);
    this.clock.reset(); this.drumming = 'stop'; this.plan = [{ state: 'stop', from: 0 }]; this.settling = false;
  }
  dispose(): void { this.halt(.01); const t = this.ctx.currentTime; this.windBed?.stop(t); this.flutes?.stop(t); this.windBed = this.flutes = null; }
}
