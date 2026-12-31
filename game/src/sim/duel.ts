import {
  Btn, NO_INPUT, TICK_HZ,
  type ActionId, type Difficulty, type DrummerState, type DuelConfig, type DuelPhase, type DuelState, type Facing, type FighterId, type FighterState,
  type GameEvent, type InputFrame, type OpenerResult, type Stage, type TasveerState,
} from '../core/contracts';
import { arenaDef } from '../core/arenas';
import { clamp, easeInOut, lerp, rng } from '../core/math';
import { MOVES, movesFor, type GandasaMove, type MoveRow } from './moves';
import { BUFFER, CHARGE, DODGE, DRUM, DUM, DUMMY, FINISH, JOSH, LEVELS, MOVE, OPENER, ROK, TAAL, TASVEER } from './tune';

let hitstopScale = 1;
/** The player's hit-stop setting (0..1.5). Events keep carrying the unscaled number. */
export function setHitstopScale(k: number): void { hitstopScale = Math.max(0, Number.isFinite(k) ? k : 1); }

const LIGHTS = ['light1', 'light2', 'light3'] as const;
const CHEST = 1.25;
/** When two buttons go down on the same tick, the rarer intention wins. */
const PRIORITY = [Btn.Roar, Btn.Dodge, Btn.Guard, Btn.Heavy, Btn.Light];
const BEATS = ['black', 'stroke', 'hoarding', 'drip', 'flash'] as const;
/** Actions that loop while they last, and how many ticks a loop takes. Walks loop by distance instead. */
const LOOP: Partial<Record<ActionId, number>> = { idle: 120, guard: 60 };

/** What the sim remembers about a fighter that nobody outside needs to see. */
interface Body {
  input: InputFrame;
  buffer: number; bufferAge: number;      // the last press (a Btn bit, 0 for none) and its age in fighter ticks
  move: MoveRow | null;
  spent: boolean;                         // this swing has already met its target (hit, blocked, parried or dodged)
  connected: boolean;                     // ... and it hit or was blocked, so it may be cancelled
  whooshed: boolean;
  length: number;                         // ticks a stun or a flourish lasts
  stepPerTick: number;                    // metres per tick of the attack's step in
  slide: number;                          // metres of pushback still to travel, signed
  speed: number;                          // current walking speed, metres per tick, signed
  dodgeDir: Facing; dodgeForward: boolean; dodgePerfect: boolean;
  guardEnd: number;                       // tick of `guard` on which it was let go, -1 while held
  window: number;                         // perfect-Rok ticks of this guard
  guardCaught: boolean; lastGuard: number;
  calm: number;                           // ticks since being hit, blocking or attacking
  escaped: boolean; escaping: boolean;    // the player's one Bharak out of `broken`
}

const body = (): Body => ({
  input: NO_INPUT, buffer: 0, bufferAge: 0, move: null, spent: false, connected: false, whooshed: false, length: 0, stepPerTick: 0,
  slide: 0, speed: 0, dodgeDir: 1, dodgeForward: false, dodgePerfect: false, guardEnd: -1, window: 0, guardCaught: false,
  lastGuard: -9999, calm: 9999, escaped: false, escaping: false,
});

const fighter = (id: FighterId, x: number, dumMax: number): FighterState => ({
  id, x, y: 0, vx: 0, facing: id === 0 ? 1 : -1, weapon: 'gandasa', action: 'idle', actionTick: 0, stage: 'none', stageT: 0,
  moveId: null, combo: 0, charge: 0, dum: dumMax, dumMax, josh: JOSH.start, invulnerable: false, guarding: false,
  perfectWindow: false, hitTick: -1, tell: null, rebound: false,
});

const other = (id: FighterId): FighterId => (id === 0 ? 1 : 0);
const pips = (josh: number) => Math.floor(josh + 1e-9);

export class Duel {
  readonly state: DuelState;
  private readonly bodies: [Body, Body] = [body(), body()];
  private readonly difficulty: Difficulty;
  private readonly level: (typeof LEVELS)[Difficulty];
  private readonly random: () => number;
  private readonly bounds: [number, number];
  private readonly dummyHome: number;
  private readonly dummyInput: InputFrame = { ...NO_INPUT };
  private events: GameEvent[] = [];
  private openerIdle = 0;                 // ticks of the stare spent not drawing breath
  private releaseTick = -1;               // phase tick of the opener's release
  private clashFrom: [number, number] = [0, 0];
  private taalTicks = -1;                 // how much of the tasveer's single dagga is left

  constructor(private readonly cfg: DuelConfig) {
    const arena = arenaDef(cfg.arena);
    this.difficulty = cfg.difficulty ?? 'normal'; this.level = LEVELS[this.difficulty];
    this.random = rng(cfg.seed);
    this.bounds = arena.bounds;
    let [a, b] = arena.start;
    if (cfg.skipOpener) { const m = (a + b) / 2; a = m - OPENER.skipGap / 2; b = m + OPENER.skipGap / 2; }
    this.dummyHome = b;
    this.state = {
      tick: 0, phase: cfg.skipOpener ? 'fight' : 'walk', phaseTick: 0,
      fighters: [fighter(0, a, this.level.playerDum), fighter(1, b, this.level.rivalDum)],
      hitstop: 0, slowmo: 0,
      beat: { ticksPerBeat: Math.max(1, Math.round(TAAL.ticksPerBeat)), originTick: 0, index: 0, phase: 0, onBeat: true, drummer: cfg.skipOpener ? 'groove' : 'heartbeat' },
      opener: { breath: 0, flinchTick: -1, result: null }, tasveer: null, winner: null,
      stats: { ticks: 0, hitsLanded: [0, 0], hitsBlocked: [0, 0], perfectRoks: [0, 0], perfectDodges: [0, 0], onBeatHits: [0, 0], playerHitDuring: {}, playerHitBy: {} },
      difficulty: this.difficulty, arena: cfg.arena,
    };
  }

  step(inputs: [InputFrame, InputFrame]): GameEvent[] {
    const s = this.state;
    this.events = [];
    s.tick++; s.phaseTick++;
    this.beat();
    switch (s.phase) {
      case 'walk': this.walkIn(inputs[0]); break;
      case 'stare': this.stare(inputs[0]); break;
      case 'roar': this.roarOff(inputs[0]); break;
      case 'clash': this.clash(); break;
      case 'fight': this.fight(inputs); break;
      case 'tasveer': this.tasveer(inputs[0]); break;
      case 'settle': this.settle(); break;
      case 'over': break;
    }
    this.pose();
    this.drummer();
    return this.events;
  }

  private moves(id: FighterId) { return movesFor(id, this.difficulty); }

  private emit(e: GameEvent) { this.events.push(e); }

  private setPhase(phase: DuelPhase) {
    const from = this.state.phase;
    this.state.phase = phase; this.state.phaseTick = 0;
    this.emit({ type: 'phase', phase, from });
  }

  /* ---------------------------------------------------------------- the beat and the drummer */
  private beat() {
    const b = this.state.beat, t = this.state.tick - b.originTick, n = b.ticksPerBeat, into = t % n;
    b.index = Math.floor(t / n); b.phase = into / n;
    b.onBeat = into <= TAAL.window || n - into <= TAAL.window;
    if (into === 0) this.emit({ type: 'beat', index: b.index, bar: b.index % Math.max(1, Math.round(TAAL.beatsPerBar)) === 0 });
  }

  private drummer() {
    const s = this.state, was = s.beat.drummer;
    let now: DrummerState = 'groove';
    if (s.phase === 'walk' || s.phase === 'stare' || s.phase === 'roar' || s.phase === 'clash') now = 'heartbeat';
    else if (s.phase === 'tasveer') now = this.taalTicks > 0 ? 'dagga' : 'stop';
    else if (s.phase === 'fight') {
      const open = s.fighters.some(f => f.action === 'broken' || f.action === 'executed');
      // Two thresholds, so breath hovering on the line does not make the drummer stutter.
      const line = was === 'double' ? DRUM.doubleUntil : DRUM.doubleBelow;
      if (open) now = 'stop';
      else if (s.fighters.some(f => f.dum < f.dumMax * line)) now = 'double';
    }
    if (now !== was) { s.beat.drummer = now; this.emit({ type: 'drummer', state: now, from: was }); }
  }

  /* ---------------------------------------------------------------- the opener. The rival is scripted here. */
  private walkIn(p: InputFrame) {
    const s = this.state, [a, b] = s.fighters;
    if (p.move === 1) this.stroll(OPENER.walkPerSec); else { a.vx = 0; this.act(a, 'idle', true); }
    this.act(b, 'idle', true);
    if (b.x - a.x <= OPENER.walkGap + 1e-6 || s.phaseTick >= OPENER.walkTimeout) this.setPhase('stare');
  }

  private stroll(perSec: number) {
    const [a, b] = this.state.fighters;
    const step = Math.min(perSec / TICK_HZ, Math.max(0, b.x - OPENER.walkGap - a.x));
    this.act(a, 'opener_walk', true);
    const was = a.x;
    a.x += step; a.vx = step; this.footfall(a, was);
  }

  private stare(p: InputFrame) {
    const s = this.state, [a, b] = s.fighters, o = s.opener;
    this.act(b, 'idle', true);
    // A player who never walked in is brought to his mark while the frame closes, so the stare is always face to face.
    const gap = b.x - a.x - OPENER.walkGap, closing = s.phaseTick < OPENER.stareTicks;
    if (gap > 1e-6 && closing) { this.stroll(gap * TICK_HZ / (OPENER.stareTicks - s.phaseTick)); return; }
    a.vx = 0;
    if (closing) { this.act(a, 'idle', true); return; }
    if (p.held & Btn.Roar) {
      if (a.action !== 'opener_breath') this.emit({ type: 'opener', step: 'breathStart' });
      this.act(a, 'opener_breath', true);
      o.breath = Math.min(1, o.breath + 1 / OPENER.breathTicks);
      if (o.breath > 1 - 1e-6) {
        o.breath = 1;
        this.emit({ type: 'opener', step: 'breathFull' });
        this.setPhase('roar');
        o.flinchTick = s.tick + Math.round(lerp(OPENER.flinchMin, OPENER.flinchMax, this.random()));
      }
      return;
    }
    this.act(a, 'idle', true);
    o.breath = Math.max(0, o.breath - OPENER.breathDrain / OPENER.breathTicks);
    // Counted in total, not in a row, so tapping Roar for ever cannot hold up the duel.
    if (++this.openerIdle >= OPENER.patience) { this.setPhase('roar'); this.release('late', false); }
  }

  private roarOff(p: InputFrame) {
    const s = this.state, [a, b] = s.fighters, o = s.opener;
    this.act(b, b.action, true);
    this.act(a, a.action, true);
    if (o.flinchTick === s.tick && (o.result === null)) { this.act(b, 'opener_flinch'); this.emit({ type: 'opener', step: 'flinch' }); }
    if (o.result === null) {
      const late = s.tick - o.flinchTick;
      if (!(p.held & Btn.Roar)) this.release(late < 0 ? 'early' : late <= OPENER.perfect ? 'perfect' : late <= OPENER.good ? 'good' : 'late', true);
      else if (late >= OPENER.giveUp) this.release('late', true);
    } else if (s.phaseTick - this.releaseTick >= OPENER.shoutTicks) {
      this.clashFrom = [a.x, b.x];
      this.setPhase('clash');
      this.act(a, 'opener_clash'); this.act(b, 'opener_clash');
    }
  }

  private release(result: NonNullable<OpenerResult>, shouted: boolean) {
    const s = this.state, [a, b] = s.fighters;
    s.opener.result = result; this.releaseTick = s.phaseTick;
    this.emit({ type: 'opener', step: 'release', result });
    if (shouted) { this.act(a, 'opener_roar'); this.emit({ type: 'roar', fighter: 0, x: a.x, opener: true }); }
    if (result === 'early' || result === 'late') { this.act(b, 'opener_roar'); this.emit({ type: 'roar', fighter: 1, x: b.x, opener: true }); }
  }

  private clash() {
    const s = this.state, [a, b] = s.fighters, r = s.opener.result;
    this.act(a, a.action, true); this.act(b, b.action, true);
    // They meet nearer the middle of the field than where they stood; the clash picture covers the move.
    const mid = lerp((this.bounds[0] + this.bounds[1]) / 2, (this.clashFrom[0] + this.clashFrom[1]) / 2, .35);
    const k = easeInOut(clamp(s.phaseTick / OPENER.impactTick, 0, 1)), ax = a.x, bx = b.x;
    a.x = lerp(this.clashFrom[0], mid - OPENER.clashGap / 2, k); b.x = lerp(this.clashFrom[1], mid + OPENER.clashGap / 2, k);
    a.vx = a.x - ax; b.vx = b.x - bx;
    if (s.phaseTick === Math.round(OPENER.impactTick) && r !== 'good') {
      const won = r === 'perfect', hurt = won ? b : a, by = won ? a : b, before = hurt.dum;
      hurt.dum = hurt.dumMax * (won ? OPENER.perfectRivalDum : OPENER.missPlayerDum); hurt.hitTick = s.tick;
      this.emit({ type: 'hit', tier: 2, attacker: by.id, target: hurt.id, move: 'heavy', weapon: by.weapon, x: hurt.x - by.facing * .2, y: CHEST, onBeat: false, dum: before - hurt.dum, heavy: true, hitstop: MOVES.heavy.hitstop });
    }
    if (s.phaseTick >= OPENER.clashTicks) {
      this.setPhase('fight');
      this.act(a, 'idle'); this.act(b, 'idle');
      for (const d of this.bodies) d.calm = 0;
      if (r === 'perfect') this.stun(b, 'stagger', OPENER.perfectStagger);
      else if (r !== 'good') this.stun(a, 'hit', OPENER.missStun);
    }
  }

  /* ---------------------------------------------------------------- the fight */
  private fight(inputs: [InputFrame, InputFrame]) {
    const s = this.state, [a, b] = s.fighters;
    s.stats.ticks++;
    this.read(this.bodies[0], inputs[0]);
    this.read(this.bodies[1], this.cfg.dummy ? this.dummy() : inputs[1]);
    if (s.hitstop > 0) { s.hitstop--; return; }
    if (s.slowmo > 0) { s.slowmo--; if (s.slowmo % 2) return; }

    const x0 = a.x, x1 = b.x;
    for (const f of s.fighters) this.advance(f);
    for (const f of s.fighters) if (f.action === 'executed') f.actionTick = s.fighters[other(f.id)].actionTick;
    this.separate();
    this.face(a); this.face(b);
    a.vx = a.x - x0; b.vx = b.x - x1;
    // Both swings are judged before either lands, so a trade is a trade and player order never matters.
    const ab = this.contact(a, b), ba = this.contact(b, a), am = this.bodies[0].move, bm = this.bodies[1].move;
    if (ab && am) this.land(a, b, ab, am);
    if (ba && bm) this.land(b, a, ba, bm);
    for (const f of s.fighters) { this.breathe(f); this.age(f); }
    const killer = s.fighters.find(f => { const m = this.moves(f.id).finisher; return f.action === 'finisher' && f.actionTick >= m.startup + m.active; });
    if (killer) this.beginTasveer(killer);
  }

  /** A press grows old in fighter ticks, so none is lost to hit stop. Once a blow has landed, the press for the next one
      waits for the cancel point however early it came: that is the moment every hand presses. */
  private age(f: FighterState) {
    const d = this.bodies[f.id], m = d.move;
    if (m && d.connected && m.cancelFrom >= 0 && f.actionTick < m.startup + m.active + m.cancelFrom) return;
    d.bufferAge++;
  }

  private read(d: Body, input: InputFrame) {
    d.input = input;
    const press = PRIORITY.find(b => input.pressed & b);
    if (press) { d.buffer = press; d.bufferAge = 0; }
  }

  /** The training post: stands, guards for a second every few seconds, and walks back to his mark when left alone. */
  private dummy(): InputFrame {
    const s = this.state, b = s.fighters[1], i = this.dummyInput, guard = s.stats.ticks % DUMMY.guardEvery >= DUMMY.guardEvery - DUMMY.guardFor;
    const away = this.dummyHome - b.x, alone = b.hitTick < 0 || s.tick - b.hitTick > DUMMY.homeAfter;
    i.held = guard ? Btn.Guard : 0;
    i.move = alone && Math.abs(away) > .1 ? (away > 0 ? 1 : -1) : 0;
    return i;
  }

  /** Put a fighter into an action. With `keep`, staying in the same action advances its tick instead of restarting it. */
  private act(f: FighterState, action: ActionId, keep = false) {
    f.actionTick = keep && f.action === action ? f.actionTick + 1 : 0;
    f.action = action;
  }

  /** Everything that belongs to the previous action ends here. */
  private begin(f: FighterState, action: ActionId) {
    const d = this.bodies[f.id];
    if (f.action === 'guard') { d.lastGuard = this.state.tick; }
    f.action = action; f.actionTick = 0; f.moveId = null; f.combo = 0; f.charge = 0; f.tell = null; f.rebound = false;
    f.invulnerable = false; f.guarding = false; f.perfectWindow = false;
    d.move = null; d.spent = d.connected = d.whooshed = false; d.stepPerTick = 0; d.length = 0; d.guardEnd = -1; d.escaping = false; d.dodgePerfect = false;
    if (action !== 'walk') d.speed = 0;
  }

  private stun(f: FighterState, action: ActionId, ticks: number) {
    this.begin(f, action);
    const d = this.bodies[f.id];
    d.length = Math.max(1, ticks);
  }

  private startMove(f: FighterState, id: GandasaMove, credit = 0) {
    this.begin(f, MOVES[id].action);
    const d = this.bodies[f.id], m = this.moves(f.id)[id];
    d.move = m; f.moveId = id; f.tell = m.tell; f.actionTick = credit;
    d.stepPerTick = m.advance / Math.max(1, m.startup - credit);
    d.calm = 0;
    if (m.joshCost) this.gainJosh(f, -m.joshCost);
    // A released tap already told its story when the button went down.
    if (!credit) this.emit({ type: 'tell', fighter: f.id, kind: m.tell, ticks: m.startup });
    this.whoosh(f, d, m);
  }

  private gainJosh(f: FighterState, by: number) {
    const was = pips(f.josh);
    f.josh = clamp(f.josh + by, 0, JOSH.max);
    const now = pips(f.josh);
    if (now !== was) this.emit({ type: 'josh', fighter: f.id, pips: now, gained: now > was });
  }

  private whoosh(f: FighterState, d: Body, m: MoveRow) {
    const lead = m.startup - f.actionTick;
    if (d.whooshed || m.whooshLead <= 0 || lead > m.whooshLead) return;
    d.whooshed = true;
    this.emit({ type: 'whoosh', fighter: f.id, move: m.id, weapon: f.weapon, heavy: m.heavy, lead: Math.max(0, lead) });
  }

  private gap() { const [a, b] = this.state.fighters; return Math.abs(b.x - a.x); }

  /** Start whatever the player last asked for, if it is allowed. `held` also lets a guard that is simply held come up. */
  private tryAct(f: FighterState, chain: number, held = true): boolean {
    const d = this.bodies[f.id], foe = this.state.fighters[other(f.id)];
    const want = d.bufferAge <= BUFFER.bufferTicks ? d.buffer : 0;
    d.buffer = 0;
    switch (want) {
      case Btn.Light: this.startMove(f, LIGHTS[chain]); f.combo = chain; return true;
      case Btn.Heavy:
        if (this.canFinish(f, foe)) { this.finish(f, foe); return true; }
        if (d.input.held & Btn.Heavy) {
          this.begin(f, 'heavyCharge'); f.moveId = 'heavy'; f.tell = 'heavy'; d.calm = 0;
          this.emit({ type: 'chargeStart', fighter: f.id });
          this.emit({ type: 'tell', fighter: f.id, kind: 'heavy', ticks: this.moves(f.id).heavy.startup });
        } else this.startMove(f, 'heavy');
        return true;
      case Btn.Guard: this.raiseGuard(f, true); return true;
      case Btn.Dodge: this.startDodge(f, foe); return true;
      case Btn.Roar: if (f.josh >= MOVES.roar.joshCost - 1e-9) { this.startMove(f, 'roar'); return true; } break;
    }
    if (held && d.input.held & Btn.Guard) { this.raiseGuard(f, false); return true; }
    return false;
  }

  private raiseGuard(f: FighterState, pressed: boolean) {
    const d = this.bodies[f.id], tick = this.state.tick;
    const spam = !d.guardCaught && tick - d.lastGuard <= ROK.spamTicks;
    this.begin(f, 'guard');
    d.window = !pressed ? 0 : spam ? ROK.spamWindow : f.id === 1 ? this.level.rivalPerfectTicks : this.level.playerPerfectTicks;
    d.guardCaught = false; d.calm = 0;
    f.guarding = true; f.perfectWindow = d.window > 0;
    this.emit({ type: 'guardUp', fighter: f.id });
  }

  private startDodge(f: FighterState, foe: FighterState) {
    const d = this.bodies[f.id], toward: Facing = foe.x >= f.x ? 1 : -1;
    this.begin(f, 'dodge');
    d.dodgeForward = d.input.move === toward;
    d.dodgeDir = d.dodgeForward ? toward : (-toward as Facing);
    this.emit({ type: 'dodge', fighter: f.id, dir: d.dodgeDir });
  }

  private canFinish(f: FighterState, foe: FighterState) { return foe.action === 'broken' && f.action !== 'finisher' && Math.abs(foe.x - f.x) <= FINISH.reach; }

  private finish(f: FighterState, foe: FighterState) {
    f.facing = foe.x >= f.x ? 1 : -1; foe.facing = -f.facing as Facing;
    const m = this.moves(f.id).finisher;
    this.startMove(f, 'finisher'); f.invulnerable = true;
    this.stun(foe, 'executed', m.startup + m.active); foe.invulnerable = true;
    this.emit({ type: 'finisherStart', fighter: f.id, target: foe.id, weapon: f.weapon });
  }

  private free(f: FighterState) {
    this.begin(f, 'idle');
    if (!this.tryAct(f, 0)) this.roam(f, true);
  }

  /** One fighter tick: move the current action on, and start the next one when it is allowed. */
  private advance(f: FighterState) {
    const d = this.bodies[f.id], foe = this.state.fighters[other(f.id)];
    if (Math.abs(d.slide) > 1e-4) { const step = d.slide * clamp(MOVE.pushEase, .01, 1); f.x += step; d.slide -= step; } else d.slide = 0;
    if (f.action !== 'idle' && f.action !== 'walk') f.actionTick++;
    switch (f.action) {
      case 'idle': case 'walk':
        if (!this.tryAct(f, 0)) this.roam(f);
        return;
      case 'heavyCharge': return this.charge(f, d, foe);
      case 'guard': return this.guard(f, d);
      case 'guardHit':
        if (f.actionTick >= ROK.rePress && d.buffer === Btn.Guard && d.bufferAge < f.actionTick && d.bufferAge <= BUFFER.bufferTicks) { this.tryAct(f, 0); return; }
        if (f.actionTick >= d.length) this.free(f);
        return;
      case 'parry':
        if (f.actionTick >= d.length) this.free(f);
        else if (f.actionTick >= ROK.parryCancel && d.buffer) this.tryAct(f, 0, false);
        return;
      case 'dodge': return this.dodge(f, d);
      case 'hit': case 'stagger': case 'parried':
        if (f.actionTick >= d.length) this.free(f);
        return;
      case 'broken': return this.broken(f, d);
      case 'executed': return;
      default: if (d.move) this.swing(f, d, d.move, foe);
    }
  }

  private roam(f: FighterState, fresh = false) {
    const d = this.bodies[f.id], m = d.input.move, top = (m === f.facing ? MOVE.forwardPerSec : MOVE.backPerSec) / TICK_HZ * m;
    const accel = MOVE.forwardPerSec / TICK_HZ / Math.max(1, MOVE.accelTicks);
    d.speed += clamp(top - d.speed, -accel, accel);
    if (m === 0) { d.speed = 0; this.act(f, 'idle', !fresh); return; }
    this.act(f, 'walk', true);
    // Walking into the other man stops you; it does not shove him along.
    const foe = this.state.fighters[other(f.id)], side = foe.x >= f.x ? 1 : -1, room = Math.max(0, Math.abs(foe.x - f.x) - MOVE.minGap);
    const was = f.x;
    f.x = clamp(f.x + side * Math.min(d.speed * side, room), ...this.bounds);
    this.footfall(f, was);
  }

  /** A foot lands each time the body passes a multiple of the stride, which is where the rig puts it down. */
  private footfall(f: FighterState, from: number) {
    if (Math.floor(from / MOVE.stride) !== Math.floor(f.x / MOVE.stride)) this.emit({ type: 'step', fighter: f.id, x: f.x });
  }

  private charge(f: FighterState, d: Body, foe: FighterState) {
    d.calm = 0;
    if (this.canFinish(f, foe)) return this.finish(f, foe);
    const able = f.josh >= MOVES.heavyCharged.joshCost - 1e-9, was = f.charge;
    f.charge = Math.min(able ? 1 : CHARGE.noJoshCap, f.actionTick / Math.max(1, CHARGE.fullTicks));
    if (f.charge >= 1 && was < 1) { f.tell = 'unblockable'; this.emit({ type: 'chargeFull', fighter: f.id }); }
    if (d.input.held & Btn.Heavy && f.actionTick < CHARGE.maxHold) return;
    if (f.charge >= 1) { this.startMove(f, 'heavyCharged'); f.charge = 1; return; }
    // The time spent holding counts toward the wind-up, so a tap lands on the table's tick however long the finger
    // stayed down; but a late release still shows a readable swing.
    const held = f.actionTick, charge = f.charge, most = Math.max(1, this.moves(f.id).heavy.startup - CHARGE.minRelease);
    this.startMove(f, 'heavy', clamp(held, 1, most));
    // `charge` stays up only when he had time to coil: the rig reads it as "already wound", which a tap is not.
    if (held >= most) f.charge = charge;
  }

  private guard(f: FighterState, d: Body) {
    d.calm = 0;
    if (d.guardEnd < 0) {
      f.perfectWindow = f.actionTick < d.window;
      if (d.buffer && d.buffer !== Btn.Guard) { if (this.tryAct(f, 0, false)) return; }
      if (d.input.held & Btn.Guard || f.actionTick < d.window) return;
      d.guardEnd = f.actionTick; f.guarding = f.perfectWindow = false;
    }
    if (f.actionTick - d.guardEnd >= MOVES.guard.recovery) this.free(f);
  }

  private dodge(f: FighterState, d: Body) {
    const m = MOVES.dodge, t = f.actionTick, span = Math.max(1, DODGE.travelTo - DODGE.travelFrom);
    const at = (k: number) => { const u = clamp((k - DODGE.travelFrom) / span, 0, 1); return 1 - (1 - u) * (1 - u); };
    f.x = clamp(f.x + d.dodgeDir * m.advance * (at(t) - at(t - 1)), ...this.bounds);
    f.invulnerable = t >= m.startup && t < m.startup + m.active;
    if (t >= m.startup + m.active + m.recovery) this.free(f);
    else if (d.dodgePerfect && t >= DODGE.perfectFree && d.buffer) { this.face(f, true); this.tryAct(f, 0, false); }
  }

  private broken(f: FighterState, d: Body) {
    if (f.id === 0 && !d.escaped && d.buffer === Btn.Roar && d.bufferAge <= BUFFER.bufferTicks && f.josh >= MOVES.roar.joshCost - 1e-9) {
      d.buffer = 0; d.escaped = true;
      f.dum = f.dumMax * DUM.escapeTo;
      this.emit({ type: 'dumRecover', fighter: f.id, how: 'roar' });
      this.startMove(f, 'roar'); d.escaping = true; f.invulnerable = true;
      return;
    }
    if (f.actionTick < DUM.brokenTicks) return;
    f.dum = f.dumMax * DUM.recoverTo;
    this.emit({ type: 'dumRecover', fighter: f.id, how: 'time' });
    this.free(f);
  }

  private swing(f: FighterState, d: Body, m: MoveRow, foe: FighterState) {
    d.calm = 0;
    const t = f.actionTick, hot = m.startup, cold = m.startup + m.active, end = cold + m.recovery;
    this.whoosh(f, d, m);
    if (m.id === 'finisher') {
      if (t <= hot) { const want = foe.x - f.facing * FINISH.gap; f.x = clamp(f.x + (want - f.x) / Math.max(1, hot - t + 1), ...this.bounds); }
      if (t >= hot) f.tell = null;
      if (t === hot) {
        this.state.winner = f.id; foe.hitTick = this.state.tick;
        this.freeze(m.hitstop, 0);
        this.emit({ type: 'finisherHit', tier: 5, fighter: f.id, target: foe.id, weapon: f.weapon, x: foe.x - f.facing * .2, y: CHEST });
      }
      return;
    }
    if (m.id === 'roar' && t === hot) this.emit({ type: 'roar', fighter: f.id, x: f.x, opener: false });
    if (d.escaping && t >= cold) f.invulnerable = false;
    if (t <= hot) {
      // A heavy already in the air when the other man breaks becomes the finisher.
      if (m.heavy && t < hot && this.canFinish(f, foe)) return this.finish(f, foe);
      const room = (foe.x - f.x) * f.facing - MOVE.stepIn;
      if (room > 0) f.x = clamp(f.x + f.facing * Math.min(room, d.stepPerTick), ...this.bounds);
    }
    if (t >= hot) f.tell = null;
    const chain = f.moveId === 'light1' ? 1 : f.moveId === 'light2' ? 2 : 0;
    if (t >= end) {
      // A buffered Vaar carries the string on even after a miss: only the early cancel has to be earned.
      this.begin(f, 'idle'); this.face(f, true);
      if (!this.tryAct(f, chain)) this.roam(f, true);
    } else if (d.connected && m.cancelFrom >= 0 && t >= cold + m.cancelFrom) {
      const queued = d.buffer && d.bufferAge <= BUFFER.bufferTicks;
      if (queued || d.input.held & Btn.Guard) { this.face(f, true); this.tryAct(f, chain); }
    }
  }

  /** Fighters keep looking at each other, except in a swing already begun or a dodge. */
  private face(f: FighterState, force = false) {
    if (!force && (this.bodies[f.id].move || f.action === 'dodge' || f.action === 'finisher' || f.action === 'executed' || f.action === 'parried')) return;
    const foe = this.state.fighters[other(f.id)];
    if (foe.x !== f.x) f.facing = foe.x > f.x ? 1 : -1;
  }

  private separate() {
    const [a, b] = this.state.fighters, [lo, hi] = this.bounds;
    for (const f of this.state.fighters) f.x = clamp(f.x, lo, hi);
    // A forward dodge steps through; the two are only pushed apart again once it stops travelling.
    for (const f of this.state.fighters) if (f.action === 'dodge' && this.bodies[f.id].dodgeForward && f.actionTick < DODGE.travelTo) return;
    const need = MOVE.minGap - Math.abs(b.x - a.x);
    if (need <= 1e-9) return;
    // Eased, so two bodies that ended a dodge inside each other slide apart instead of jumping.
    const side = b.x !== a.x ? Math.sign(b.x - a.x) : b.facing === -1 ? 1 : -1, step = Math.min(need, MOVE.partPerTick) / 2;
    const [l, r] = side > 0 ? [a, b] : [b, a];
    l.x -= step; r.x += step;
    if (l.x < lo) { r.x += lo - l.x; l.x = lo; }
    if (r.x > hi) { l.x -= r.x - hi; r.x = hi; }
  }

  /* ---------------------------------------------------------------- when steel meets something */
  private contact(f: FighterState, foe: FighterState): 'clean' | 'block' | 'perfect' | 'dodge' | 'roar' | null {
    const d = this.bodies[f.id], m = d.move;
    if (!m || d.spent || m.id === 'finisher' || f.actionTick < m.startup || f.actionTick >= m.startup + m.active) return null;
    const ahead = (foe.x - f.x) * f.facing, [from, to] = m.reach;
    if (m.id === 'roar') return !foe.invulnerable && Math.abs(ahead) <= to ? 'roar' : null;
    if (foe.action === 'dodge' && foe.invulnerable) return Math.abs(ahead) <= to + DODGE.slack ? 'dodge' : null;
    if (foe.invulnerable || ahead < from || ahead > to) return null;
    if (foe.guarding && foe.facing === -f.facing) return foe.perfectWindow ? 'perfect' : 'block';
    return 'clean';
  }

  private freeze(base: number, slowmo: number) {
    const s = this.state;
    s.hitstop = Math.max(s.hitstop, Math.round(base * hitstopScale)); s.slowmo = Math.max(s.slowmo, Math.round(slowmo));
  }

  private land(f: FighterState, foe: FighterState, how: 'clean' | 'block' | 'perfect' | 'dodge' | 'roar', m: MoveRow) {
    const s = this.state, st = s.stats, d = this.bodies[f.id], e = this.bodies[foe.id];
    const x = foe.x - f.facing * (how === 'block' || how === 'perfect' ? .45 : .2), y = CHEST;
    d.spent = true;

    if (how === 'dodge') {
      st.perfectDodges[foe.id]++; e.dodgePerfect = true;
      this.freeze(DODGE.hitstop, DODGE.slowmo);
      this.emit({ type: 'perfectDodge', tier: 3, fighter: foe.id, attacker: f.id, x: foe.x, y, hitstop: DODGE.hitstop });
      this.gainJosh(foe, JOSH.perfectDodge);
      return;
    }
    if (how === 'perfect') {
      st.perfectRoks[foe.id]++; e.guardCaught = true;
      this.freeze(ROK.hitstop, ROK.slowmo);
      this.emit({ type: 'perfectRok', tier: 3, fighter: foe.id, attacker: f.id, x, y, hitstop: ROK.hitstop });
      this.gainJosh(foe, JOSH.perfectRok);
      this.stun(foe, 'parry', ROK.parryTicks); e.guardCaught = true;
      this.bodies[f.id].slide = -f.facing * ROK.push;
      this.stun(f, 'parried', ROK.parriedTicks); d.calm = 0;
      this.drain(f, foe, f.id === 1 ? this.level.perfectRokDum : ROK.attackerDum, x, y);
      return;
    }

    const roar = how === 'roar', broke = m.guardBreak && !roar && how === 'block';
    const tier = how === 'block' && !broke ? 1 : 2;
    const already = foe.action === 'broken';
    const base = how === 'block' ? m.dumBlocked : m.dum;
    const weight = f.id === 0 ? 1 : tier === 1 ? this.level.blockCost : this.level.rivalDamage;
    const dum = already ? 0 : base * weight * (s.beat.onBeat ? TAAL.bonus : 1);
    const stop = tier === 1 ? ROK.blockHitstop : m.hitstop;
    if (tier === 1) st.hitsBlocked[foe.id]++; else st.hitsLanded[f.id]++;
    if (s.beat.onBeat) st.onBeatHits[f.id]++;
    if (foe.id === 0 && tier === 2) this.note(foe, e, m, broke);
    d.connected = true; foe.hitTick = s.tick; e.calm = 0; e.guardCaught = true;
    this.freeze(stop, 0);
    this.emit({ type: 'hit', tier, attacker: f.id, target: foe.id, move: m.id, weapon: f.weapon, x, y, onBeat: s.beat.onBeat, dum, heavy: m.heavy, hitstop: stop });
    if (broke) this.emit({ type: 'guardBreak', attacker: f.id, target: foe.id, x, y });
    // Dum on a broken man is already gone: he stays broken, on the same clock, and gives no Josh.
    if (already) return;
    if (tier === 2 && !roar) this.gainJosh(f, m.joshGain);

    const push = m.pushback * (tier === 1 ? MOVE.blockPush : 1), dir = roar ? (foe.x >= f.x ? 1 : -1) : f.facing;
    // What the edge of the field will not take of the push comes back to the attacker.
    const room = dir > 0 ? this.bounds[1] - foe.x : foe.x - this.bounds[0];
    e.slide = dir * Math.min(push, room);
    if (push > room) d.slide = -dir * (push - room);
    if (tier === 1) f.rebound = true;          // for the picture only: the blade bounces off
    if (tier === 1) { this.stun(foe, 'guardHit', m.blockStun); foe.guarding = true; }
    else if (roar) this.stun(foe, 'stagger', m.hitStun);
    else if (broke) this.stun(foe, 'stagger', m.blockStun);
    else this.stun(foe, 'hit', m.hitStun);
    this.drain(foe, f, dum, x, y);
  }

  private drain(f: FighterState, by: FighterState, dum: number, x: number, y: number) {
    f.dum = Math.max(0, f.dum - dum);
    if (f.dum > 1e-9 || f.action === 'broken') return;
    f.dum = 0;
    this.begin(f, 'broken');
    this.freeze(DUM.breakHitstop, DUM.breakSlowmo);
    this.emit({ type: 'dumBreak', tier: 4, fighter: f.id, by: by.id, x, y, hitstop: DUM.breakHitstop });
  }

  /** What the player was doing when he was opened up. The rest of a string is the same mistake, so it is not counted twice. */
  private note(p: FighterState, d: Body, by: MoveRow, broke: boolean) {
    const st = this.state.stats, during = st.playerHitDuring;
    st.playerHitBy[by.tell] = (st.playerHitBy[by.tell] ?? 0) + 1;
    const add = (k: keyof typeof during) => { during[k] = (during[k] ?? 0) + 1; };
    if (broke) return add('guardBroken');
    switch (p.action) {
      case 'hit': case 'stagger': case 'broken': return;
      case 'walk': return add('walk');
      case 'dodge': return add('dodgeRecovery');
      case 'roar': return add('roar');
      case 'heavyCharge': return add('attackStartup');
      case 'parried': return add('attackRecovery');
      default: return add(!d.move ? 'idle' : p.actionTick < d.move.startup ? 'attackStartup' : 'attackRecovery');
    }
  }

  private breathe(f: FighterState) {
    const d = this.bodies[f.id];
    if (f.action === 'broken' || f.action === 'executed') return;
    if (++d.calm > DUM.regenDelay) f.dum = Math.min(f.dumMax, f.dum + DUM.regenPerSec / TICK_HZ);
  }

  /* ---------------------------------------------------------------- the painting and after */
  private beginTasveer(killer: FighterState) {
    const s = this.state, seen = this.cfg.tasveerSeen?.[killer.weapon] ?? 0, k = seen >= TASVEER.shortenAfter ? .5 : 1;
    s.tasveer = {
      winner: killer.id, weapon: killer.weapon, seen, variant: Math.floor(this.random() * 0x7fffffff),
      beats: { black: Math.round(TASVEER.black), stroke: Math.round(TASVEER.stroke * k), hoarding: Math.round(TASVEER.hoarding * k), drip: Math.round(TASVEER.drip), flash: Math.round(TASVEER.flash) },
    };
    s.hitstop = 0; s.slowmo = 0;
    this.setPhase('tasveer');
    this.emit({ type: 'tasveer', beat: 'black' });
  }

  private tasveer(p: InputFrame) {
    const s = this.state, t = s.tasveer as TasveerState;
    if (this.taalTicks > 0) this.taalTicks--;
    let flashAt = 0;
    for (const b of BEATS) if (b !== 'flash') flashAt += t.beats[b];
    // The black beat ignores presses: the hand is often still hammering Heavy when the screen cuts.
    if (p.pressed && s.phaseTick >= t.beats.black && s.phaseTick < flashAt) { s.phaseTick = flashAt; this.emit({ type: 'tasveer', beat: 'skip' }); }
    let at = 0;
    for (const b of BEATS) {
      if (b !== 'black' && at === s.phaseTick) {
        this.emit({ type: 'tasveer', beat: b });
        if (b === 'hoarding') this.taalTicks = s.beat.ticksPerBeat;
        if (b === 'flash') this.rest();
      }
      at += t.beats[b];
    }
    if (s.phaseTick > flashAt) for (const f of s.fighters) f.actionTick++;
    if (s.phaseTick >= at) this.setPhase('settle');
  }

  /** The white flash hides the change from the swing to the man standing and the man down. */
  private rest() {
    const t = this.state.tasveer as TasveerState;
    this.taalTicks = 0;
    for (const f of this.state.fighters) {
      const won = f.id === t.winner;
      this.stun(f, won ? 'victory' : 'down', won ? FINISH.settleTicks : FINISH.downTicks);
      f.invulnerable = true; f.vx = 0;
    }
  }

  private settle() {
    const s = this.state;
    for (const f of s.fighters) f.actionTick++;
    if (s.phaseTick < FINISH.settleTicks) return;
    this.setPhase('over');
    this.emit({ type: 'duelEnd', winner: s.winner as FighterId });
  }

  /* ---------------------------------------------------------------- stage and stageT, read straight from the action */
  private pose() {
    for (const f of this.state.fighters) {
      const d = this.bodies[f.id], t = f.actionTick;
      // The man receiving the finisher shares its stages, so his body gives on the tick the blade arrives.
      const m: MoveRow | null = f.action === 'executed' ? this.moves(other(f.id)).finisher : d.move;
      let stage: Stage = 'none', k = 0;
      if (m) {
        // Counted to the end of the tick: 1 / n on a stage's first tick and exactly 1 on its last.
        if (t < m.startup) { stage = 'startup'; k = (t + 1) / m.startup; }
        else if (t < m.startup + m.active || !m.recovery) { stage = 'active'; k = (t - m.startup + 1) / m.active; }
        else { stage = 'recovery'; k = (t - m.startup - m.active + 1) / m.recovery; }
      } else if (f.action === 'heavyCharge') { stage = 'startup'; k = f.charge; }
      else if (f.action === 'guard' && d.guardEnd >= 0) { stage = 'recovery'; k = (t - d.guardEnd + 1) / Math.max(1, MOVES.guard.recovery); }
      else if (f.action === 'walk' || f.action === 'opener_walk') { k = f.x * f.facing / (MOVE.stride * 2); k -= Math.floor(k); }
      else if (LOOP[f.action]) k = t % LOOP[f.action]! / LOOP[f.action]!;
      else k = this.progress(f, d);
      f.stage = stage; f.stageT = clamp(k, 0, 1);
    }
  }

  private progress(f: FighterState, d: Body): number {
    const t = f.actionTick + 1;
    switch (f.action) {
      case 'dodge': return t / (MOVES.dodge.startup + MOVES.dodge.active + MOVES.dodge.recovery);
      case 'opener_breath': return this.state.opener.breath;
      case 'opener_roar': case 'opener_flinch': return t / OPENER.shoutTicks;
      case 'opener_clash': return t / OPENER.clashTicks;
      case 'broken': return t / Math.max(1, DUM.brokenTicks);
      default: return t / Math.max(1, d.length);
    }
  }
}
