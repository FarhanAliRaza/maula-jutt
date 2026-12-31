import { Btn, type Brain, type Difficulty, type DuelState, type FighterId, type FighterState, type InputFrame } from '../core/contracts';
import { clamp, lerp, rng } from '../core/math';
import { tuningGroups } from '../core/tuning';
import { Eyes, swinging } from './eyes';
import { Habits } from './habits';
import { Hands, REST, type Intent, type Script } from './hands';
import { KNOBS } from './knobs';

/* Shamsher Baaz. He sizes a man up from just outside reach, comes in with one of a few strings, and then stands with
   his hands down for a moment: he is that sure of himself, and that moment is how he is beaten. He never feints and
   never cancels a tell. Between the strings he answers what he sees, a reaction time late. */

const REELING = new Set(['hit', 'stagger', 'parried']);
/** Actions from which a new intention can start. In anything else the hands are already committed. */
const FREE = new Set(['idle', 'walk', 'guard', 'guardHit', 'parry']);
const VAARS = ['light1', 'light2', 'light3'];
/** Ticks from the press to the blow, as he swings it: his own arms, read live from the numbers the sim uses. */
const windUp = (level: Difficulty, id: string, otherwise: number) => {
  const groups = tuningGroups(), base = groups.get('sim.move.' + id)?.startup;
  return base === undefined ? otherwise : Math.max(1, Math.round(base * (groups.get('sim.difficulty.' + level)?.[id] ?? 1)));
};
/** Blows whose recovery is long enough to be punished after a block. */
const BIG = new Set(['light3', 'heavy', 'heavyCharge']);

export type StringName = 'vaarPair' | 'vaarHeavy' | 'walkHeavy' | 'coil' | 'bharak' | 'backOff' | 'finish';

export class Shamsher implements Brain {
  private readonly eyes = new Eyes();
  private readonly hands = new Hands();
  private readonly habits = new Habits();
  private random = rng(1);
  private script: Script | null = null;
  private now = 0;
  private level: Difficulty = 'normal';
  private K = KNOBS.normal;
  private me!: FighterState;
  private beat = 0;                       // 0..1 through the current beat
  private perBeat = 40;
  private resting = false;
  private reeling = false;
  private upright = -9999;                // when he last came out of a stun
  private swungHeavy = false;             // his last action was a heavy: being hurt now means it failed
  private swungVaar = false;
  private react: { kind: 'light' | 'heavy' | 'coil' | 'unblockable'; at: number } | null = null;
  private coilRead = 0;                   // the swing whose long coil he has already weighed
  private punished = 0;                   // ... and whose miss
  private judged = 0;                     // ... and whose Vaar he has counted as landed or not
  private nearSince = -1;                 // since when the other man has stood too close
  private hunchAt = 0;                    // one hunch per approach, or now and then against a man who stays close
  private meetAt = 0;
  private lastBackOff = -9999;
  private rokked: Partial<Record<StringName, number>> = {};   // perfect Roks in a row against each string
  /** The string he is in, for the lab and the tests. */
  playing: StringName | null = null;

  constructor() { this.reset(1); }

  reset(seed: number) {
    this.random = rng(Math.imul(seed ^ 0x5bd1e995, 0x9e3779b1));
    this.eyes.reset(); this.hands.reset(); this.habits.reset();
    this.script = null; this.now = 0; this.swungHeavy = this.swungVaar = this.resting = this.reeling = false; this.react = null; this.hunchAt = this.meetAt = 0;
    this.coilRead = this.punished = this.judged = 0; this.nearSince = -1; this.lastBackOff = this.upright = -9999; this.playing = null; this.rokked = {};
  }

  think(s: DuelState, self: FighterId): InputFrame {
    if (s.phase !== 'fight') { this.script = null; return this.hands.frame(REST); }
    this.now++; this.level = s.difficulty ?? 'normal'; this.K = KNOBS[this.level];
    this.me = s.fighters[self];
    this.beat = s.beat.phase; this.perBeat = s.beat.ticksPerBeat;
    this.eyes.look(s.fighters[self === 0 ? 1 : 0], this.K.reactMin);
    this.habits.watch(this.eyes.seen, this.gap, this.eyes.fresh, this.eyes.closing(this.me.x));
    this.notice(s);
    if (!this.script) this.begin(this.fight());
    let step = this.script!.next();
    if (step.done) { this.begin(this.fight()); step = this.script!.next(); }
    return this.hands.frame(step.done ? REST : step.value);
  }

  private get gap() { return this.eyes.gap(this.me.x); }
  private chance(p: number) { return this.random() < p; }
  /** A chance that climbs against a man who only hammers: his swings come without a thought, so they can be read. */
  private sharp(p: number) { return this.chance(lerp(p, .95, clamp(this.K.adapt * 2 * this.habits.hammering, 0, 1))); }
  private between(a: number, b: number) { return Math.round(lerp(a, b, this.random())); }
  private begin(script: Script) { this.script = script; this.resting = false; this.playing = null; }
  private toward(k: 1 | 0 | -1 = 1): Intent { return { held: 0, move: (this.me.facing * k) as Intent['move'] }; }

  /* ---------------------------------------------------------------- what breaks into the plan */
  private notice(s: DuelState) {
    const me = this.me, e = this.eyes, g = e.seen, free = FREE.has(me.action);

    // His own body tells him at once when he is hurt.
    const reeling = REELING.has(me.action);
    if (me.action === 'broken') { this.begin(this.still()); this.reeling = true; this.react = null; return; }
    if (reeling && !this.reeling) {
      if (me.action === 'parried' && this.swungVaar) this.habits.vaarMet(true);
      if (me.action === 'parried' && this.playing) this.rokked[this.playing] = (this.rokked[this.playing] ?? 0) + 1;
      if (this.swungHeavy) this.habits.heavyEnded(true); this.habits.opened(this.now - this.upright); this.react = null; this.begin(this.wake());
    }
    if (reeling) this.upright = this.now;
    this.reeling = reeling; this.swungHeavy = me.action === 'heavy' || me.action === 'heavyCharge';
    if (VAARS.includes(me.action) && !this.swungVaar) this.habits.began(g.action === 'guard');
    if (this.swungVaar && !reeling && !VAARS.includes(me.action)) this.habits.vaarMet(false);
    this.swungVaar = VAARS.includes(me.action);

    const broken = g.action === 'broken';
    if (broken) { this.react = null; if (this.playing !== 'finish' && !reeling) { this.begin(this.finish()); this.playing = 'finish'; } return; }

    if (e.fresh) {
      const late = this.between(0, this.K.reactMax - this.K.reactMin);
      if (g.action === 'heavyCharge' || g.action === 'heavy') this.react = { kind: 'heavy', at: this.now + late };
      else if (VAARS.includes(g.action)) this.react = { kind: 'light', at: this.now + late };
    }
    if (e.turned) this.react = { kind: 'unblockable', at: this.now + this.between(0, 3) };
    else if (g.action === 'heavyCharge' && g.actionTick >= 12 && this.coilRead !== e.swings) { this.coilRead = e.swings; this.react = { kind: 'coil', at: this.now }; }

    if (VAARS.includes(g.action) && g.stage === 'recovery' && this.judged !== e.swings) { this.judged = e.swings; this.habits.vaarEnded(reeling); }

    if (this.react && this.now >= this.react.at) { const r = this.react.kind; this.react = null; if (free) this.answer(r); }
    else if (free && me.action !== 'guardHit' && g.stage === 'recovery' && swinging(g) && this.punished !== e.swings && this.gap < 1.9 && s.tick - me.hitTick > this.K.reactMin + g.actionTick + 4) {
      // A swing that has just gone past him, and not one he took or blocked.
      this.punished = e.swings;
      // The first two Vaars may have another behind them, and against a man who never stops they always do.
      const over = BIG.has(g.action) || !this.chance(this.habits.hammering);
      if (this.playing === null && !this.resting && over && this.sharp(this.K.punish)) this.begin(this.counter());
    }

    const near = this.gap < this.K.crowdGap;
    this.nearSince = near ? (this.nearSince < 0 ? this.now : this.nearSince) : -1;
    if (this.gap > 2.7) this.hunchAt = 0;
  }

  private answer(kind: 'light' | 'heavy' | 'coil' | 'unblockable') {
    const h = this.habits, calm = this.resting ? lerp(this.K.restGuard, 1, h.hammering) : 1, gap = this.gap, learn = this.K.adapt;
    if (this.me.action === 'guard' || this.me.action === 'guardHit') {
      if ((kind === 'coil' || kind === 'unblockable') && gap < 3.5 && this.chance(this.K.dodge)) this.begin(this.dodgeBack());
      return;
    }
    if (kind === 'light') { if (gap < 2.4 && this.sharp((this.K.guardLight + learn * .5 * h.vaarHappy) * calm)) this.begin(this.rok(this.between(16, 28))); }
    else if (kind === 'heavy') {
      if (gap > 3 || !this.sharp(this.K.guardHeavy * calm)) return;
      // Waiting for the moment is the braver answer, and he can be wrong about when it is.
      this.begin(this.rok(this.between(22, 34), this.chance(this.K.perfectRok) ? this.between(3, 7) : 0));
    } else if (gap < 3.5 && this.chance(this.K.dodge * calm)) this.begin(this.dodgeBack());
  }

  /* ---------------------------------------------------------------- the plan: size him up, a string, the opening */
  private *fight(): Script {
    const me = this.me;
    // After the better part of a minute his patience goes: he stops giving ground and comes on faster.
    const temper = clamp((this.now - this.K.patience) / 1200, 0, 1);
    if (temper < .5 && me.dum < me.dumMax * this.K.lowDum && this.now - this.lastBackOff > this.K.backOffEvery) { this.lastBackOff = this.now; yield* this.named('backOff', this.backOff()); return; }
    yield* this.stalk(this.between(this.K.stalkMin, this.K.stalkMax) / Math.max(.1, this.K.aggression * (1 + temper * this.K.temper)));
    const name = this.choose();
    yield* this.named(name, name === 'bharak' ? this.bharak() : name === 'coil' ? this.coil() : name === 'walkHeavy' ? this.walkHeavy() : name === 'vaarHeavy' ? this.vaarHeavy() : this.vaarPair());
    yield* this.rest();
  }

  private *named(name: StringName, script: Script): Script { this.playing = name; yield* script; this.playing = null; }

  private choose(): StringName {
    const h = this.habits, near = this.gap < 1.8, k = this.K.adapt * 2, guarded = this.eyes.seen.action === 'guard' ? 1 : 0;
    if (this.crowded() && this.chance(this.K.bharak * 2)) return 'bharak';
    const early = Math.max(h.turtling, h.early);
    const weights: [StringName, number][] = [
      ['vaarPair', (this.K.wPair + (near ? 1 : 0)) * (1 - k * .8 * h.vaarRokked)],
      // The same first blow, but the second takes its time: for a man who has learnt the rhythm of the pair.
      ['vaarHeavy', this.K.wVaarHeavy + k * .5 * h.vaarRokked],
      // A heavy that keeps being answered is put away; against a guard that never comes down it is brought out.
      ['walkHeavy', Math.max(.3, this.K.wHeavy - k * 1.2 * Math.max(0, h.heavyFails - .5)) + k * (h.turtling + h.vaarRokked)],
      // Whoever is quick to his guard, or stays behind it, gets the one that goes through it.
      ['coil', this.me.josh >= 1 ? this.K.wCoil + k * (4 * early + 2 * guarded + h.vaarRokked) : 0],
    ];
    // Twice running is a lesson: that string rests until he has done something else.
    for (const w of weights) if ((this.rokked[w[0]] ?? 0) >= 2) { w[1] = 0; this.rokked[w[0]] = 1; }
    let r = this.random() * weights.reduce((sum, w) => sum + w[1], 0);
    for (const [name, w] of weights) if ((r -= w) < 0) return name;
    return 'walkHeavy';
  }

  private crowded() { return this.me.josh >= 1 && this.nearSince >= 0 && this.now - this.nearSince >= this.K.crowdTicks; }

  /** Holds his distance. The one place he may guard on a hunch: a man walking into reach usually means to swing. */
  private *stalk(ticks: number): Script {
    const until = this.now + ticks;
    let roared = false;
    while (this.now < until) {
      const gap = this.gap, closing = this.eyes.closing(this.me.x);
      if (this.crowded() && !roared) { roared = true; if (this.chance(this.K.bharak)) { yield* this.named('bharak', this.bharak()); return; } }
      // A man who strolls in and swings, again and again, walks onto the blade: it is started while he is still coming.
      if (closing && gap < this.K.meetGap && gap > this.K.meetGap - .35 && this.now >= this.meetAt) {
        this.meetAt = this.now + this.K.hunchEvery;
        if (this.chance(this.K.meet + this.K.adapt * 1.2 * this.habits.stroller)) { yield* this.named('vaarPair', this.vaars(2)); yield* this.rest(); return; }
      }
      if ((closing || gap < 1.7) && gap < 2.15 && (yield* this.hunch(closing))) return;
      // Nobody is left standing in his face. He strikes, covers or steps out, and never just waits there.
      if (gap < this.K.faceGap) { yield* this.crowdedOut(); return; }
      yield gap > this.K.preferGap + .25 ? this.toward() : gap < this.K.preferGap - .35 && !closing ? this.toward(-1) : REST;
    }
  }

  /** What he makes of a man walking into reach, before any swing has begun: a guard on a guess, or the first blow.
      Says whether he did anything about it. */
  private *hunch(closing: boolean): Generator<Intent, boolean, void> {
    if (this.now < this.hunchAt) return false;
    this.hunchAt = this.now + this.K.hunchEvery;
    const h = this.habits;
    if (!this.sharp(this.K.anticipate + this.K.adapt * 1.5 * h.vaarHappy)) return false;
    // Against a man who always comes in with a Vaar he lets the step finish first: that is a perfect Rok.
    for (let i = this.chance(h.vaarHappy) ? this.between(4, 8) : 0; i > 0; i--) yield REST;
    yield* this.rok(this.between(24, 40));
    return true;
  }

  private *crowdedOut(): Script {
    if (this.chance(this.K.invite * this.habits.facing)) yield* this.invite();
    else if (this.chance(this.K.strikeClose)) yield* this.breakOff();
    else if (this.chance(this.K.dodge * .5)) yield* this.dodgeBack();
    else yield* this.rok(this.between(this.K.stareMin, this.K.stareMax));
  }

  /** Makes room. The roar goes through any guard, so it comes first when he has the Josh; else the heavy, which moves a
      man back even off his guard; else Vaar-Vaar, unless that has just been answered twice. */
  private *breakOff(): Script {
    if (this.me.josh >= 1 && this.chance(this.K.roarClose)) yield* this.named('bharak', this.bharak());
    else if (this.chance(this.K.stepOut)) {
      yield* this.dodgeBack();
      // Followed all the way, he has no room to coil: the guard goes up again and he waits for a better moment.
      if (this.gap < this.K.faceGap) { yield* this.rok(this.between(this.K.stareMin, this.K.stareMax)); return; }
      yield* this.named('walkHeavy', this.heavy(this.K.heavyHold));
    } else if (this.chance(lerp(this.K.heavyClose, 1, this.rokSure)) || (this.rokked.vaarPair ?? 0) >= 2) { this.rokked.vaarPair = 0; yield* this.named('walkHeavy', this.heavy(this.K.heavyHold)); }
    else yield* this.named('vaarPair', this.vaars(2));
    yield* this.rest();
  }

  /** How far he denies his openings: to a man who never stops swinging, or never steps back. */
  private get wary() { return clamp(this.K.adapt * 2 * Math.max(this.habits.hammering, this.K.holdGround * this.habits.facing), 0, 1); }

  /** Hands down, feet still. Deliberate: this is when a new player gets to hit him. */
  private *rest(): Script {
    // A man who never stops swinging, or never steps back, has not earned it: the guard goes straight back up.
    if (this.chance(this.wary)) { yield* this.rok(this.between(this.K.stareMin, this.K.stareMax)); return; }
    this.resting = true;
    // The more he is swarmed the shorter it gets, but it is always there.
    for (let i = this.between(this.K.restMin, this.K.restMax) * (1 - this.K.adapt * this.habits.swarm); i > 0; i--) yield REST;
    this.resting = false;
  }

  /* ---------------------------------------------------------------- the strings */
  private *vaarPair(): Script {
    yield* this.onBeat(this.K.vaarFrom, windUp(this.level, 'light1', 22));
    if (!(yield* this.approach(this.K.vaarFrom))) return;
    if (yield* this.throughGuard()) return;
    yield* this.holdOff();
    yield* this.setFeet();
    yield* this.vaars(2);
  }

  /** One Vaar, and then a heavy where the second should have been. */
  private *vaarHeavy(): Script {
    yield* this.onBeat(this.K.vaarFrom, windUp(this.level, 'light1', 22));
    if (!(yield* this.approach(this.K.vaarFrom))) return;
    yield* this.setFeet();
    yield* this.vaars(1);
    yield* this.heavyBehind();
  }

  /** The heavy that follows a Vaar, if the man is still in front of him. */
  private *heavyBehind(): Script { if (FREE.has(this.me.action) && this.gap < 2.3) yield* this.heavy(this.K.heavyHold); }

  /** The guard went up before there was anything to stop. With the Josh for it he coils all the way and goes through; without,
      a heavy, which costs a held guard the most. Says whether he did. */
  private *throughGuard(): Generator<Intent, boolean, void> {
    if (this.K.punishEarly <= 0 || this.eyes.seen.action !== 'guard' || !this.chance(this.K.punishEarly)) return false;
    yield* this.heavy(this.me.josh >= 1 ? -1 : this.K.heavyHold);
    return true;
  }

  /** The guard is already up. He stands in front of it and lets the other man wonder, and swings when it drops. */
  private *holdOff(): Script {
    for (let n = this.K.holdOff; n > 0 && this.eyes.seen.action === 'guard'; n--) yield REST;
  }

  private *walkHeavy(): Script {
    yield* this.onBeat(2.2, windUp(this.level, 'heavy', 41));
    if (!(yield* this.approach(2.2))) return;
    yield* this.setFeet();
    yield* this.heavy(this.K.heavyHold);
  }

  /** Steps out, coils all the way and breaks the guard. */
  private *coil(): Script {
    if (this.gap < 2.2) yield* this.dodgeBack();
    if (this.gap > 3.2 && !(yield* this.approach(3))) return;
    yield* this.heavy(-1);
    if (REELING.has(this.eyes.seen.action) && this.gap < 2) yield* this.vaars(2);
  }

  /** Roars him off, and follows with his blade if the man is still in reach when the roar is done. */
  private *bharak(): Script {
    yield* this.tap(Btn.Roar); yield* this.until(() => this.me.action !== 'roar');
    if (this.eyes.seen.action !== 'stagger' || this.gap > 1.95) return;
    // The man is on his feet again just before a Vaar can land. If he is quick with his Rok, a full charge follows instead.
    if (!this.chance(this.rokSure)) yield* this.vaars(2);
    else yield* this.heavy(this.me.josh >= 1 ? -1 : this.K.heavyHold);
  }

  /** Low on breath: he gives ground until it comes back, unless the edge of the field is behind him. */
  private *backOff(): Script {
    if (this.gap < 2) yield* this.dodgeBack();
    let stuck = 0;
    for (let n = this.K.backOffTicks; n > 0 && stuck < 20; n--) {
      if (this.gap < this.K.faceGap) { yield* this.crowdedOut(); return; }
      const x = this.me.x, away = this.gap < 3.4;
      yield away ? this.toward(-1) : REST;
      stuck = away && this.me.action === 'walk' && Math.abs(this.me.x - x) < 1e-4 ? stuck + 1 : 0;
    }
  }

  /** The other man is broken. He takes a breath, walks in, and does not hurry. */
  private *finish(): Script {
    this.playing = 'finish';
    for (let n = this.K.mercy; n > 0; n--) yield REST;
    while (this.gap > 2.2 && this.eyes.seen.action === 'broken') yield this.toward();
    while (this.eyes.seen.action === 'broken') {
      yield* this.until(() => !FREE.has(this.me.action), Btn.Heavy, 8);
      yield* this.until(() => this.me.action === 'finisher' || FREE.has(this.me.action));
      yield this.gap > 1.5 ? this.toward() : REST;
    }
    this.playing = null;
  }

  /* ---------------------------------------------------------------- the pieces they are made of */
  private *still(): Script { for (;;) { if (this.me.action !== 'broken') return; yield REST; } }

  private *until(done: () => boolean, held = 0, max = 200): Script { for (let n = 0; n < max && !done(); n++) yield held ? { held, move: 0 } : REST; }

  /** A press as a finger makes it: down for two ticks. */
  private *tap(button: number, move: Intent['move'] = 0): Script { yield { held: button, move }; yield { held: button, move }; yield REST; }

  private *approach(to: number): Generator<Intent, boolean, void> {
    for (let n = 0; n < 150; n++) {
      if (this.gap <= to) return true;
      // Two men walking at each other: the one who only walks gets hit.
      if (this.gap < 2.6 && this.eyes.closing(this.me.x) && (yield* this.hunch(true))) return false;
      yield this.toward();
    }
    return false;
  }

  /** He plants himself before he swings. The long wind-up is the warning now, so this is only a breath. */
  private *setFeet(): Script { for (let n = this.K.setFeet * (1 - Math.max(this.habits.swarm, this.habits.facing)); n > 0; n--) yield REST; }

  /** Sets off so that the blow itself arrives on the drum or halfway between two beats. */
  private *onBeat(to: number, windUp: number): Script {
    if (this.K.beatWait < .5) return;
    for (let n = 0; n < 20 && this.gap > to; n++) {
      const walk = (Math.max(0, this.gap - to) / .04 + this.K.setFeet + windUp) / this.perBeat;
      if ((this.beat + walk) % .5 < 1.05 / this.perBeat) return;
      yield REST;
    }
  }

  /** `count` Vaars, and sometimes a third. The third may come late: a different wait, never a false start. */
  private *vaars(count: number): Script {
    let landed = false, late = false;
    for (let i = 0; i < 3; i++) {
      const name = VAARS[i];
      yield* this.tap(Btn.Light);
      yield* this.until(() => this.me.action === name, 0, 12);
      const more = i + 1 < count, next = more ? .12 : late ? .8 : .12;
      while (this.me.action === name && !(this.me.stage === 'recovery' && this.me.stageT > next)) {
        landed ||= this.eyes.seen.action === 'hit';
        yield REST;
        if (!more && i === 1 && this.me.stage === 'active') late = this.random() < this.K.lateThird;
      }
      if (this.me.action !== name) return;
      // The third is slow. Against a man who swings back the moment he can, it is not worth the risk.
      const third = landed ? lerp(this.K.triple, .1, clamp(this.habits.pressure * 1.6, 0, 1)) : this.K.tripleBlocked;
      if (!more && !(i === 1 && count >= 2 && this.chance(third))) {
        // Against a man who is always on him he goes from the blow straight back behind his guard.
        if (this.chance(this.wary)) yield* this.rok(this.between(this.K.stareMin, this.K.stareMax)); else yield* this.until(() => FREE.has(this.me.action));
        return;
      }
    }
    yield* this.until(() => FREE.has(this.me.action));
  }

  /** Winds up for `hold` ticks and lets go; a negative hold means "until it is full". */
  private *heavy(hold: number): Script {
    const down: Intent = { held: Btn.Heavy, move: 0 };
    for (let n = 0; n < 10 && this.me.action !== 'heavyCharge'; n++) yield down;
    if (hold < 0) { while (this.me.action === 'heavyCharge' && this.me.charge < 1 && this.me.actionTick < 40) yield down; hold = this.me.actionTick + this.K.chargeExtra; }
    while (this.me.action === 'heavyCharge' && this.me.actionTick < hold) yield down;
    yield REST;
    let hurt = false;
    while (this.me.action === 'heavy') { hurt ||= this.eyes.seen.action === 'hit' || this.eyes.seen.action === 'stagger'; yield REST; }
    for (let n = 0; n < 6; n++) { hurt ||= this.eyes.seen.action === 'hit' || this.eyes.seen.action === 'stagger'; yield REST; }
    this.habits.heavyEnded(!hurt);
  }

  private *dodgeBack(): Script { yield* this.tap(Btn.Dodge); yield* this.until(() => this.me.action !== 'dodge'); }

  /** Raises the guard, keeps it up while blows are coming, and answers a big one. */
  private *rok(ticks: number, wait = 0): Script {
    for (; wait > 0; wait--) yield REST;
    let until = this.now + ticks, struck = -1, heard = -1, blocked = 0;
    const last = this.now + 150, up: Intent = { held: Btn.Guard, move: 0 };
    while (this.now < until && this.now < last) {
      yield up;
      const me = this.me, g = this.eyes.seen;
      if (me.action === 'parry') { if (this.chance(this.K.riposte)) { yield* this.riposte(); } return; }
      if (me.action === 'guardHit') {
        until = Math.max(until, this.now + 20);
        if (me.hitTick !== heard) {
          heard = me.hitTick; blocked++;
          // The string has a rhythm. Once he has blocked one Vaar of it he knows when the next is due.
          if (blocked <= (this.habits.hammering > .5 ? 12 : 2) && !BIG.has(g.action) && this.sharp(this.K.readString + this.K.adapt * 1.5 * this.habits.vaarHappy)) {
            yield* this.until(() => this.me.action !== 'guardHit' && this.me.actionTick >= (blocked % 3 === 1 ? this.K.readSecond : this.K.readThird), 0, 24);
            continue;
          }
        }
        if (me.hitTick !== struck && me.actionTick >= 9 && BIG.has(g.action)) {
          struck = me.hitTick;
          this.punished = this.eyes.swings;
          // His Vaar is too slow to catch a man who swings again at once. For him he lets the guard go and brings it up
          // fresh for the next first Vaar, which can only come one way. Anyone else is hit while he recovers.
          const vaarNext = g.action === 'light3' || this.chance(this.habits.vaarAfterHeavy);
          if (vaarNext && this.sharp(this.K.adapt * 1.5 * this.habits.vaarHappy)) {
            const wait = g.action === 'light3' ? 27 : this.K.readHeavy, from = this.now - me.actionTick;
            yield* this.until(() => this.now - from >= wait, 0, 44);
            until = Math.max(until, this.now + 20); blocked = 0;
            continue;
          }
          if (this.chance(this.K.punish * (g.action === 'light3' ? clamp(1 - 2 * this.habits.vaarHappy, 0, 1) : 1 - this.habits.vaarAfterHeavy))) { yield* this.until(() => this.me.action !== 'guardHit' || this.me.actionTick >= 11, Btn.Guard); yield* this.counter(); return; }
        }
      } else if (swinging(g) && (g.stage === 'startup' || this.habits.hammering > .5)) until = Math.max(until, this.now + 10);
      // A man who stands in front of the guard waiting for it to drop is hit from behind it.
      else if (me.action === 'guard' && this.gap < this.K.faceGap && !swinging(g) && me.actionTick >= this.K.guardStrike && this.chance(.12)) { yield* this.breakOff(); return; }
    }
    if (this.gap < this.K.faceGap && !swinging(this.eyes.seen)) { yield* this.crowdedOut(); return; }
    yield REST;
  }

  /** The quick answer: Vaar-Vaar, then the same opening as after any string. */
  private *counter(): Script {
    if (this.gap > 2.05) return;
    yield* this.vaars(2);
    yield* this.rest();
  }

  /** After a perfect Rok there is time for a Vaar, if he does not dawdle. */
  private *riposte(): Script {
    for (let n = 3; n > 0; n--) yield REST;
    yield* this.press();
    yield* this.rest();
  }

  /** Vaar-Vaar; but for a man who has shown that he Roks the second, one Vaar and then a heavy, or one and enough. */
  private *press(): Script {
    if (!this.chance(this.rokSure)) { yield* this.vaars(2); return; }
    yield* this.vaars(1);
    if (this.chance(this.K.pressHeavy)) yield* this.heavyBehind();
  }
  /** How sure he is that a plain Vaar will only be caught. */
  private get rokSure() { return clamp(this.K.adapt * 3 * this.habits.vaarRokked, 0, 1); }

  /** He lets the guard fall in front of a man who has been waiting for that, and brings it up again on a guess: whoever
      swings on sight of the gap swings into a perfect Rok, and whoever waits a little longer has him open. */
  private *invite(): Script {
    for (let n = this.between(this.K.inviteMin, this.K.inviteMax); n > 0; n--) yield REST;
    yield* this.rok(this.between(14, 24));
  }

  /** What he does as he comes out of a stun. The first time it may be nothing. A man who keeps hitting him as he
      rises teaches him to answer every time: the roar if he has the Josh, else his guard or a step out of reach. */
  private *wake(): Script {
    const h = this.habits, reel = () => REELING.has(this.me.action), sure = clamp(this.K.adapt * 2 * h.swarm, 0, 1);
    const roar = this.me.josh >= 1 && this.me.action === 'hit' && this.gap < 2.4 && this.chance(this.K.bharak * lerp(.25, 1, Math.max(h.vaarHappy, sure)));
    const cover = this.sharp(clamp(lerp(this.K.wakeGuard + this.K.adapt * .7 * h.vaarHappy, .9, sure), 0, .95));
    // Knowing the next string starts as he rises, he lets the guard go up fresh: a perfect Rok if the blow is there.
    const fresh = cover && this.chance(sure);
    yield* this.until(() => !reel(), cover && !roar && !fresh ? Btn.Guard : 0);
    if (roar) yield* this.named('bharak', this.bharak());
    else if (cover) yield* this.rok(this.between(14, 30));
    else if (this.chance(Math.max(this.K.dodge, sure))) yield* this.dodgeBack();
  }
}
