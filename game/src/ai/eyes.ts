import type { ActionId, FighterState, Stage, TellKind } from '../core/contracts';

/* What a person at the screen knows of the other man: the picture as it was a reaction time ago. Everything a brain
   learns about its opponent comes through here, so it cannot answer something sooner than a person could. */
export interface Glimpse {
  x: number; vx: number; action: ActionId; actionTick: number; stage: Stage; stageT: number;
  tell: TellKind | null; charge: number; dum: number; dumMax: number; josh: number;
}
const blank = (): Glimpse => ({ x: 0, vx: 0, action: 'idle', actionTick: 0, stage: 'none', stageT: 0, tell: null, charge: 0, dum: 1, dumMax: 1, josh: 0 });

const SWINGS: ReadonlySet<ActionId> = new Set<ActionId>(['light1', 'light2', 'light3', 'heavyCharge', 'heavy', 'roar', 'finisher']);
export const swinging = (g: Glimpse) => SWINGS.has(g.action);

const SIZE = 64;

export class Eyes {
  private readonly ring = Array.from({ length: SIZE }, blank);
  private count = 0;
  private delay = 0;
  /** The delayed picture. */
  seen: Glimpse = blank();
  /** True on the one tick a swing is first noticed. A charge and its release are one swing. */
  fresh = false;
  /** True on the one tick a charge is first noticed to be full. */
  turned = false;
  /** Swings noticed so far: tells one swing from the next. */
  swings = 0;

  reset() { this.count = 0; this.seen = blank(); this.fresh = this.turned = false; this.swings = 0; }

  look(foe: FighterState, delay: number) {
    this.delay = Math.max(0, Math.min(SIZE - 1, Math.round(delay)));
    const g = this.ring[this.count % SIZE]!;
    g.x = foe.x; g.vx = foe.vx; g.action = foe.action; g.actionTick = foe.actionTick; g.stage = foe.stage; g.stageT = foe.stageT;
    g.tell = foe.tell; g.charge = foe.charge; g.dum = foe.dum; g.dumMax = foe.dumMax; g.josh = foe.josh;
    this.count++;
    const at = Math.max(0, this.count - 1 - this.delay), now = this.ring[at % SIZE]!, was = at > 0 ? this.ring[(at - 1) % SIZE]! : null;
    this.seen = now;
    const again = !was || was.action !== now.action || now.actionTick < was.actionTick;
    this.fresh = this.count > this.delay && again && swinging(now) && !(was?.action === 'heavyCharge' && now.action === 'heavy');
    this.turned = !!was && now.tell === 'unblockable' && was.tell !== 'unblockable';
    if (this.fresh) this.swings++;
  }

  /** How far away he is judged to be. A steady walk is easy to carry forward in the mind; anything else is not. */
  gap(x: number): number {
    const g = this.seen, side = g.x >= x ? 1 : -1;
    return Math.max(.4, (g.x + (g.action === 'walk' ? g.vx * this.delay : 0) - x) * side);
  }
  /** Is he walking in? */
  closing(x: number): boolean { return this.seen.action === 'walk' && this.seen.vx * (this.seen.x >= x ? 1 : -1) < -.005; }
}
