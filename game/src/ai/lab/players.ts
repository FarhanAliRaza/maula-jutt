import { Btn, type Difficulty, type DuelState, type FighterState, type InputFrame } from '../../core/contracts';
import { rng } from '../../core/math';
import { movesFor } from '../../sim';
import { Eyes, swinging } from '../eyes';
import { Hands, REST, type Intent, type Script } from '../hands';

/* Stand-ins for people of different skill. Each sees the rival a reaction time late, through the same Eyes the rival
   uses, and makes the mistakes that people of that skill make. */
export type PlayerName = 'masher' | 'novice' | 'learner' | 'skilled' | 'presser' | 'crowder' | OneTrick;
/** One trick repeated for ever. None of these should beat him often: if one does, it is a hole in his game. */
export type OneTrick = 'vaarOnly' | 'heavyOnly' | 'turtle' | 'holder' | 'rokTapper' | 'dodger' | 'roller';
export const ONE_TRICKS: OneTrick[] = ['vaarOnly', 'heavyOnly', 'turtle', 'holder', 'rokTapper', 'dodger', 'roller'];
export interface Player { think(s: DuelState): InputFrame }

interface Skill {
  delay: number;            // the soonest he can act on what he sees, ticks
  spread: number;           // and up to this much later, mostly near the middle: his mean reaction is delay + spread / 2
  opener: number;           // spread of the release after the flinch: smaller is better
  guardHeavy: number; guardLight: number;   // how often he gets the Rok button in answer to one of these at all
  timing: number;           // spread, in ticks, of a press he times to the closing ring. It shrinks by a third as he learns.
  exact: number;            // how often he times it at all, instead of pressing as soon as he sees something
  foresee: number;          // how often the walk in and the drum have already told him a blow is coming, so that reaction time
                            // does not limit him. Grows as he learns.
  knows: number;            // 0..1, how much of the rival's rhythm he knows when the duel begins
  early: number;            // presses before anything has begun, because he sees the rival come
  dodge: number;            // knows that a full charge has to be dodged, and does it. Otherwise he keeps his guard up.
  reads: number;            // has learnt that he plants his feet in reach before a string, and guards or steps out
  punish: number;           // sees the rest after a string and uses it
  idle: [number, number];   // time between his own ideas
  blind: number;            // chance that an idea is "walk in and swing" whatever the rival is doing
  heavy: number;            // chance a blow of his own choice is a heavy
  chain: number;            // chance to carry a Vaar on to the next one
  beat: number;             // chance he times a free blow to the drum
  escape: number;           // presses Bharak out of broken, if he has the Josh
  retreat: number;          // backs off to breathe when low
}

export const SKILLS: Record<'novice' | 'learner' | 'skilled', Skill> = {
  novice: { delay: 16, spread: 13, opener: 26, guardHeavy: .75, guardLight: .72, timing: 4, exact: .6, foresee: .12, knows: 0, early: .1, dodge: .3, reads: 0, punish: .66, idle: [25, 80], blind: .5, heavy: .3, chain: .6, beat: 0, escape: .5, retreat: .2 },
  learner: { delay: 14, spread: 10, opener: 14, guardHeavy: .88, guardLight: .8, timing: 3.2, exact: .75, foresee: .28, knows: .3, early: .08, dodge: .55, reads: .08, punish: .7, idle: [35, 90], blind: .2, heavy: .25, chain: .75, beat: .1, escape: .75, retreat: .5 },
  skilled: { delay: 13, spread: 7, opener: 6, guardHeavy: .95, guardLight: .9, timing: 2.4, exact: .88, foresee: .5, knows: .65, early: .05, dodge: .85, reads: .25, punish: .85, idle: [35, 80], blind: .12, heavy: .25, chain: .85, beat: .5, escape: .95, retreat: .7 },
};

const AIM = 3;   // people press this long before the moment they are waiting for
const FREE = new Set(['idle', 'walk', 'guard', 'guardHit', 'parry']);
const HURT = new Set(['hit', 'stagger', 'parried']);
const VAARS = ['light1', 'light2', 'light3'];

/** Walks at the rival and hammers whatever is under his fingers. */
class Masher implements Player {
  private hands = new Hands(); private r: () => number; private held = 0; private left = 0;
  constructor(seed: number) { this.r = rng(seed); }
  think(s: DuelState) {
    const me = s.fighters[0], toward = me.facing as 1 | -1;
    if (s.phase === 'walk') return this.hands.frame({ held: 0, move: 1 });
    if (s.phase === 'stare' || s.phase === 'roar') return this.hands.frame({ held: this.r() < .012 ? 0 : Btn.Roar, move: 0 });
    if (s.phase !== 'fight') return this.hands.frame(REST);
    if (this.left-- <= 0) {
      const k = this.r();
      if (this.held) { this.held = 0; this.left = 2 + Math.floor(this.r() * 5); }
      else { this.held = k < .66 ? Btn.Light : k < .84 ? Btn.Heavy : k < .9 ? Btn.Dodge : k < .95 ? Btn.Guard : Btn.Roar; this.left = 2 + Math.floor(this.r() * 5); }
    }
    return this.hands.frame({ held: this.held, move: this.r() < .9 ? toward : 0 });
  }
}

class Person implements Player {
  private hands = new Hands(); private eyes = new Eyes(); private r: () => number;
  private script: Script | null = null; private me!: FighterState; private now = 0; private beat = 0;
  private react: { kind: string; at: number } | null = null; private hurt = false; private release: number; private used = 0; private learnt: number; private began = 0; private swing = 'light1'; private level: Difficulty = 'normal'; private stepped = false; private sawBroken = false; private wasBroken = false;
  constructor(private k: Skill, seed: number) {
    this.r = rng(seed); this.learnt = k.knows;
    // Aims to let go right after the flinch; the spread is the skill. Below zero means he jumped early.
    this.release = 14 + Math.round((this.r() + this.r() - 1) * k.opener);
  }
  private chance(p: number) { return this.r() < p; }
  private between(a: number, b: number) { return Math.round(a + (b - a) * this.r()); }
  /** Humans cluster round a mean: two dice, not one. */
  private late() { return Math.round((this.r() + this.r()) / 2 * this.k.spread); }
  /** Off by this many ticks, one time with another: near a bell curve. */
  private slip(scale = 1) { return Math.round((this.r() + this.r() + this.r() - 1.5) * 2 * this.k.timing * (1 - this.learnt / 3) * scale); }
  /** The press for a blow that lands in `left` ticks: a little before the ring closes. */
  private timed(left: number, scale = 1) { return Math.max(0, left - AIM + this.slip(scale)); }
  private get gap() { return this.eyes.gap(this.me.x); }
  private toward(k: 1 | -1 = 1): Intent { return { held: 0, move: (this.me.facing * k) as Intent['move'] }; }

  think(s: DuelState): InputFrame {
    if (s.phase === 'walk') return this.hands.frame({ held: 0, move: 1 });
    if (s.phase === 'stare') return this.hands.frame({ held: Btn.Roar, move: 0 });
    if (s.phase === 'roar') return this.hands.frame({ held: s.opener.flinchTick >= 0 && s.tick >= s.opener.flinchTick + this.release ? 0 : Btn.Roar, move: 0 });
    if (s.phase !== 'fight') return this.hands.frame(REST);
    this.now++; this.me = s.fighters[0]; this.beat = s.beat.phase; this.level = s.difficulty ?? 'normal';
    this.eyes.look(s.fighters[1], this.k.delay);
    this.notice(); this.expect(s.fighters[1]);
    this.script ??= this.play();
    let n = this.script.next();
    if (n.done) { this.script = this.play(); n = this.script.next(); }
    return this.hands.frame(n.done ? REST : n.value);
  }

  private notice() {
    const { me, k, eyes } = this, g = eyes.seen, free = FREE.has(me.action);
    const hurt = HURT.has(me.action);
    if (me.action === 'broken') { if (!this.wasBroken) this.script = this.escape(); this.wasBroken = true; this.react = null; return; }
    this.wasBroken = false;
    if (hurt && !this.hurt) { this.script = this.wake(); this.react = null; }
    this.hurt = hurt;
    const broken = g.action === 'broken';
    if (broken && !this.sawBroken && !hurt) this.script = this.finish();
    this.sawBroken = broken;
    if (broken) return;
    if (eyes.fresh) { this.began = this.now - k.delay - g.actionTick; this.swing = g.action === 'heavyCharge' ? 'heavy' : g.action; }
    if (eyes.fresh) this.react = { kind: g.action === 'heavyCharge' || g.action === 'heavy' ? 'heavy' : g.action === 'roar' ? 'roar' : 'light', at: this.now + this.late() };
    if (eyes.turned) this.react = { kind: 'unblockable', at: this.now + this.late() };
    if (this.react && this.now >= this.react.at) {
      const kind = this.react.kind; this.react = null;
      if (free && this.gap < 3.2) this.answer(kind);
    } else if (free && me.action !== 'guardHit' && this.used !== eyes.swings && this.gap < 2.1 && !swinging(g) && g.action !== 'guard' && g.action !== 'guardHit' && !HURT.has(g.action)) {
      // His string is over and his hands are down.
      this.used = eyes.swings;
      if (this.chance(k.punish)) this.script = this.attack(true);
    }
  }

  private answer(kind: string) {
    const k = this.k;
    // A full charge or a roar goes through a guard. Not everybody remembers in time, and then the guard stays up.
    if (kind === 'unblockable' || kind === 'roar') { if (this.chance(kind === 'roar' ? k.dodge * .6 : k.dodge)) this.script = this.dodge(); else if (this.me.action !== 'guard' && this.chance(k.guardLight)) this.script = this.rok(24); return; }
    if (this.me.action === 'guard') return;
    if (kind === 'heavy' && this.chance(k.guardHeavy)) {
      this.guardFor(24, 34);
    }
    if (kind === 'light' && this.gap < 2.6 && this.chance(k.guardLight)) this.guardFor(14, 24);
  }

  /** The ring shows him when the blow lands. He has already spent his reaction time, so a quick blow leaves him little to wait for. */
  private guardFor(min: number, max: number) {
    const left = this.began + movesFor(1, this.level)[this.swing as 'heavy'].startup - this.now;
    this.script = this.rok(this.between(min, max), this.chance(this.k.exact) ? this.timed(left) : 0);
  }

  /** What he knows is coming without having had time to see it: a rival who walks in and stops on the drum swings next. He is
      less exact about it, and it teaches him nothing about which blow it is. */
  private expect(he: FighterState) {
    const began = swinging(he) && !this.stepped; this.stepped = swinging(he);
    if (!began) return;
    this.learnt = Math.min(1, this.learnt + .04);
    if (!FREE.has(this.me.action) || this.me.action === 'guard' || this.gap > 2.4 || (he.action !== 'light1' && he.action !== 'heavyCharge')) return;
    if (!this.chance(this.k.foresee * (.4 + this.learnt))) return;
    // He expects the Vaar, which is what comes most. A heavy finds him early.
    this.react = null; this.script = this.rok(this.between(14, 24), this.timed(movesFor(1, this.level).light1.startup, 1.5));
  }

  private *play(): Script {
    const k = this.k, me = this.me;
    const keep = this.chance(k.retreat) && me.dum < me.dumMax * .35;
    let walked = false;
    for (let n = keep ? 150 : this.between(...k.idle); n > 0; n--) {
      const gap = this.gap;
      yield keep ? (gap < 3.2 ? this.toward(-1) : REST) : gap > 2.7 ? this.toward() : gap < 1.9 && !this.chance(k.blind) ? this.toward(-1) : REST;
      const walking = this.eyes.closing(me.x);
      if (walked && !walking && gap < 2.3 && this.eyes.seen.action === 'idle' && this.chance(k.reads)) { if (this.chance(k.dodge * .4)) yield* this.dodge(); else yield* this.rok(this.between(22, 34)); return; }
      walked = walking;
      // Presses on the strength of the walk alone. Early, and so a plain block at best.
      if (!keep && this.eyes.closing(me.x) && gap < 2.2 && this.chance(k.early * .4)) { yield* this.rok(this.between(20, 50)); return; }
    }
    if (keep || !this.chance(k.blind + .25)) return;
    yield* this.attack(false);
  }

  private *attack(sure: boolean): Script {
    const k = this.k, heavy = this.chance(sure ? k.heavy * .4 : k.heavy);
    for (let n = 0; n < 90 && this.gap > (heavy ? 2.2 : 1.8); n++) yield this.toward();
    // Seeing the guard already up, all but a beginner think again.
    if (!sure && this.eyes.seen.action === 'guard' && !this.chance(k.blind)) return;
    if (!sure && this.chance(k.beat)) for (let n = 0; n < 40 && Math.abs(this.beat * 40 + (heavy ? 22 : 9) - 40) > 2; n++) yield REST;
    if (heavy) { yield* this.heavy(this.me.josh >= 1 && this.chance(.5)); return; }
    for (let i = 0; i < 3; i++) {
      yield* this.tap(Btn.Light);
      for (let n = 0; n < 12 && this.me.action !== VAARS[i]; n++) yield REST;
      while (this.me.action === VAARS[i] && !(this.me.stage === 'recovery' && this.me.stageT > .15)) yield REST;
      if (this.me.action !== VAARS[i] || !this.chance(k.chain)) break;
    }
    while (!FREE.has(this.me.action)) yield REST;
    if (this.chance(k.guardLight)) yield* this.rok(20); else if (this.chance(k.dodge * .5)) yield* this.dodge();
  }

  private *heavy(full: boolean): Script {
    yield { held: Btn.Heavy, move: 0 };
    for (let n = full ? 33 : 3; n > 0; n--) yield { held: Btn.Heavy, move: 0 };
    yield REST;
    while (!FREE.has(this.me.action)) yield REST;
  }
  private *tap(b: number): Script { yield { held: b, move: 0 }; yield { held: b, move: 0 }; yield REST; }
  private *dodge(): Script { yield* this.tap(Btn.Dodge); while (this.me.action === 'dodge') yield REST; }

  private *rok(ticks: number, wait = 0): Script {
    const k = this.k;
    for (; wait > 0; wait--) yield REST;
    let until = this.now + ticks; const last = this.now + 130;
    while (this.now < until && this.now < last) {
      yield { held: Btn.Guard, move: 0 };
      if (this.me.action === 'parry') { for (let n = 0; n < 5; n++) yield REST; yield* this.attack(true); return; }
      if (this.me.action === 'guardHit') {
        until = Math.max(until, this.now + this.between(8, 16));
        // The next Vaar comes on a rhythm. Having learnt it he lets go and presses again for it, and is early if another blow comes.
        if (this.me.actionTick === 1 && VAARS.includes(this.eyes.seen.action) && this.chance(k.exact * this.learnt)) {
          for (let n = this.timed(12 + movesFor(1, this.level).light2.startup); n > 0; n--) yield REST;
          until = this.now + 16;
        }
      }
      else if (swinging(this.eyes.seen) && this.eyes.seen.stage === 'startup') until = Math.max(until, this.now + 6);
    }
    yield REST;
  }

  private *wake(): Script {
    const cover = this.chance(this.k.guardLight + .15);
    while (HURT.has(this.me.action)) yield cover ? { held: Btn.Guard, move: 0 } : REST;
    if (cover) yield* this.rok(this.between(12, 26));
    else if (this.chance(this.k.dodge)) yield* this.dodge();
  }
  private *escape(): Script {
    const roar = this.chance(this.k.escape);
    for (let n = this.k.delay + this.between(5, 25); n > 0; n--) yield REST;
    while (this.me.action === 'broken') { if (roar) yield* this.tap(Btn.Roar); yield REST; }
  }
  private *finish(): Script {
    for (let n = this.between(0, this.k.spread); n > 0; n--) yield REST;
    while (this.eyes.seen.action === 'broken') {
      if (this.gap > 2.3) { yield this.toward(); continue; }
      yield* this.tap(Btn.Heavy);
      for (let n = 0; n < 12; n++) yield REST;
    }
  }
}

/** The bot of scripts/playtest.mjs, rule for rule: reads the state with no delay, walks to 1.25 m, taps Vaar into anything
    open, and guards a wind-up after 14 ticks. Nobody plays like this, so it finds what a person might stumble on. */
class Presser implements Player {
  private hands = new Hands(); private since = -1; private tap = false;
  think(s: DuelState) {
    const me = s.fighters[0], he = s.fighters[1], d = Math.abs(he.x - me.x), go = (held: number, walk = false) => this.hands.frame({ held, move: walk ? (he.x > me.x ? 1 : -1) : 0 });
    if (s.phase === 'walk') return this.hands.frame({ held: 0, move: 1 });
    if (s.phase === 'stare' || s.phase === 'roar') return go(!s.opener.result && !(s.opener.flinchTick >= 0 && s.tick >= s.opener.flinchTick + 5) ? Btn.Roar : 0);
    if (s.phase !== 'fight') return go(0);
    if (he.action === 'broken') return go(d < 1.6 ? Btn.Heavy : 0, d > 1.2);
    const threat = he.stage === 'startup' || he.stage === 'active' || he.action === 'heavyCharge';
    if (!threat) this.since = -1; else if (this.since < 0) this.since = s.tick;
    if (threat && d < 2.4 && s.tick - this.since >= 14) return go(Btn.Guard);
    if (d > 1.25) return go(0, true);
    this.tap = !this.tap;
    return go(this.tap && (['idle', 'walk', 'hit', 'stagger', 'parried'].includes(he.action) || he.stage === 'recovery') ? Btn.Light : 0);
  }
}

/** The same plan in human hands: everything seen 12 to 18 ticks late, a guard timed to the ring, uneven taps, and only roughly the right distance. */
class Crowder implements Player {
  private hands = new Hands(); private eyes = new Eyes(); private r: () => number;
  private delay: number; private release: number; private near = 1.4; private next = 0; private down = 0; private now = 0; private seenSwing = 0; private guards = false; private wait = 0; private dodges = false;
  constructor(seed: number) { this.r = rng(seed); this.delay = 12 + Math.floor(this.r() * 7); this.release = this.delay - 6 + Math.floor(this.r() * 12); }
  think(s: DuelState) {
    const me = s.fighters[0], go = (held: number, walk: -1 | 0 | 1 = 0) => this.hands.frame({ held, move: (walk * me.facing) as Intent['move'] });
    if (s.phase === 'walk') return this.hands.frame({ held: 0, move: 1 });
    if (s.phase === 'stare' || s.phase === 'roar') return go(!s.opener.result && !(s.opener.flinchTick >= 0 && s.tick >= s.opener.flinchTick + this.release) ? Btn.Roar : 0);
    if (s.phase !== 'fight') return go(0);
    this.now++;
    this.eyes.look(s.fighters[1], this.delay);
    const g = this.eyes.seen, d = this.eyes.gap(me.x);
    if (this.eyes.swings !== this.seenSwing) { this.seenSwing = this.eyes.swings; this.guards = this.r() < .8; this.wait = Math.max(0, Math.round((movesFor(1, s.difficulty ?? 'normal')[g.action === 'heavyCharge' ? 'heavy' : g.action === 'light2' || g.action === 'light3' || g.action === 'roar' ? g.action : 'light1'].startup) - this.delay - AIM + (this.r() + this.r() + this.r() - 1.5) * 7)); this.dodges = this.r() < .4; }
    if ((g.tell === 'unblockable' || g.tell === 'roar') && this.dodges && d < 3.4) return go(this.now % 24 < 2 ? Btn.Dodge : 0);
    if (g.action === 'broken') return go(d < 2 && this.now % 14 < 4 ? Btn.Heavy : 0, d > 1.5 ? 1 : 0);
    if (me.action === 'broken') return go(this.now % 10 < 2 ? Btn.Roar : 0);
    if ((g.stage === 'startup' || g.stage === 'active') && d < 2.6 && this.guards) return go(this.wait-- > 0 ? 0 : Btn.Guard);
    if (d > this.near) return go(0, 1);
    if (this.now >= this.next) {
      // Lets go of the rhythm now and then, and drifts nearer or farther than he meant to.
      this.down = this.now + 2; this.next = this.now + 5 + Math.floor(this.r() * 6) + (this.r() < .08 ? 20 : 0); this.near = 1.15 + this.r() * .55;
    }
    return go(this.now < this.down && g.action !== 'guard' && g.action !== 'guardHit' ? Btn.Light : 0);
  }
}

/** Repeats one short loop of [buttons, ticks, walk] for ever, and only breaks it to take the finisher. */
const LOOPS: Record<OneTrick, [number, number, 0 | 1 | -1][]> = {
  vaarOnly: [[Btn.Light, 2, 1], [0, 5, 1]],
  heavyOnly: [[Btn.Heavy, 3, 1], [0, 6, 1]],
  turtle: [[Btn.Guard, 90, 0], [0, 4, 0], [Btn.Light, 2, 0], [0, 12, 0]],
  holder: [[Btn.Guard, 9999, 0]],
  rokTapper: [[Btn.Guard, 2, 0], [0, 8, 0], [Btn.Guard, 2, 0], [0, 7, 0], [Btn.Guard, 2, 0], [0, 6, 0], [Btn.Light, 2, 1], [0, 6, 1]],
  dodger: [[Btn.Dodge, 2, 0], [0, 22, 0], [0, 30, 1], [Btn.Light, 2, 1], [0, 24, 0]],
  roller: [[Btn.Dodge, 2, 1], [0, 20, 1], [Btn.Light, 2, 0], [0, 16, 0], [Btn.Light, 2, 0], [0, 24, 0]],
};
class Trick implements Player {
  private hands = new Hands(); private eyes = new Eyes(); private i = 0; private left = 0; private r: () => number;
  constructor(private loop: [number, number, 0 | 1 | -1][], private seed: number) { this.r = rng(seed); }
  think(s: DuelState) {
    const me = s.fighters[0];
    if (s.phase === 'walk') return this.hands.frame({ held: 0, move: 1 });
    if (s.phase === 'stare' || s.phase === 'roar') return this.hands.frame({ held: s.opener.flinchTick >= 0 && s.tick > s.opener.flinchTick + 8 + this.seed % 20 ? 0 : Btn.Roar, move: 0 });
    if (s.phase !== 'fight') return this.hands.frame(REST);
    this.eyes.look(s.fighters[1], 20);
    if (this.eyes.seen.action === 'broken') return this.hands.frame({ held: s.tick % 12 < 2 ? Btn.Heavy : 0, move: me.facing });
    if (this.left <= 0) { this.i = (this.i + 1) % this.loop.length; const n = this.loop[this.i]![1]; this.left = n + (n > 8 ? Math.floor(this.r() * 12) : 0); }
    this.left--;
    const [held, , walk] = this.loop[this.i]!;
    return this.hands.frame({ held, move: (walk * me.facing) as Intent['move'] });
  }
}

export const createPlayer = (name: PlayerName, seed: number): Player =>
  (name === 'masher' ? new Masher(seed) : name === 'presser' ? new Presser() : name === 'crowder' ? new Crowder(seed) : name in LOOPS ? new Trick(LOOPS[name as OneTrick], seed) : new Person(SKILLS[name as keyof typeof SKILLS], seed));
