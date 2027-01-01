/* The shared contract. Every module builds against this file and nothing else from outside its own folder.
   Read ARCHITECTURE.md first. This file is owned by the planner: do not edit it. If you need something that is
   not here, keep it local to your module and say so in your report. */

/* ------------------------------------------------------------------ units
   Time     ticks. The simulation runs at a fixed 60 ticks per second (TICK_HZ).
   World    metres. x runs along the duel line, positive to the right. y is height above the ground.
   Screen   "logical pixels": a 640 x 360 frame (LOGICAL_W x LOGICAL_H), y down. Every 2D drawing call is made in
            logical pixels; the stage scales the context to the real canvas size. */
export const TICK_HZ = 60;
export const LOGICAL_W = 640;
export const LOGICAL_H = 360;

export type Vec2 = [number, number];
export type FighterId = 0 | 1;          // 0 is the player (left at the start), 1 is the rival
export type Facing = 1 | -1;            // 1 looks right

/* ------------------------------------------------------------------ input */
export const Btn = {
  Light: 1 << 0,      // Vaar        J        pad X
  Heavy: 1 << 1,      // Heavy       K        pad Y   (hold to charge)
  Guard: 1 << 2,      // Rok         L        pad LB
  Dodge: 1 << 3,      // Dodge       Space    pad B
  Roar: 1 << 4,       // Bharak      F        pad RB
  Weapon1: 1 << 5,    // gandasa     1        d-pad left
  Weapon2: 1 << 6,    // daang       2        d-pad up
  Weapon3: 1 << 7,    // bare hands  3        d-pad right
  Pause: 1 << 8,      // Esc         pad Start
  Photo: 1 << 9,      // P           pad Select
  Any: 1 << 10,       // set on the tick any key or pad button goes down (menus, skips)
} as const;

/** One tick of intent from one fighter. Human and AI produce the same thing, so the rival plays by the player's rules. */
export interface InputFrame {
  move: -1 | 0 | 1;   // -1 left, 1 right (A/D, arrows, left stick, d-pad)
  held: number;       // Btn bits down during this tick
  pressed: number;    // Btn bits that went down on this tick
  released: number;   // Btn bits that went up on this tick
}
export const NO_INPUT: InputFrame = { move: 0, held: 0, pressed: 0, released: 0 };

/** What the player last touched. Prompts show its glyphs; 'touch' also means the on-screen controls are up. */
export type Device = 'keyboard' | 'gamepad' | 'touch';

export interface InputSource {
  /** Called exactly once per simulation tick. Returns edges since the previous call. */
  sample(): InputFrame;
  /** Controller rumble, 0..1 for ms. Does nothing without a pad. */
  rumble(strength: number, ms: number): void;
  /** What the player last touched, so prompts can show the right glyphs. */
  device(): Device;
  dispose(): void;
}

/* ------------------------------------------------------------------ fighters */
export type WeaponId = 'gandasa' | 'daang' | 'kushti';

export type ActionId =
  | 'idle' | 'walk'
  | 'light1' | 'light2' | 'light3'
  | 'heavyCharge'            // holding Heavy: stage 'startup', charge climbs 0..1
  | 'heavy'                  // the release
  | 'guard'                  // holding Rok
  | 'guardHit'               // took a hit on the guard
  | 'parry'                  // landed a perfect Rok (the defender's flourish)
  | 'parried'                // was perfectly blocked (the attacker reels)
  | 'dodge'
  | 'roar'                   // Bharak
  | 'hit'                    // hit stun
  | 'stagger'                // longer stun: roared at, guard broken
  | 'broken'                 // Dum is gone: open to the finisher
  | 'finisher'               // delivering the killing swing that becomes the Tasveer
  | 'executed'               // receiving it
  | 'down'                   // on the ground, duel lost
  | 'victory'
  | 'opener_walk' | 'opener_breath' | 'opener_roar' | 'opener_flinch' | 'opener_clash';

export type Stage = 'none' | 'startup' | 'active' | 'recovery';

export interface FighterState {
  id: FighterId;
  x: number;                 // metres
  y: number;                 // metres above ground (0 except in throws)
  vx: number;                // metres per tick
  facing: Facing;
  weapon: WeaponId;
  action: ActionId;
  actionTick: number;        // ticks spent in this action. Does not advance during hit stop.
  stage: Stage;              // where in the attack the fighter is ('none' for actions with no stages)
  stageT: number;            // 0..1 progress through the current stage (or through the whole action when stage is 'none')
  moveId: MoveId | null;     // row of the move table in use, if any
  combo: number;             // index of the light chain, 0..2
  charge: number;            // 0..1 heavy charge
  dum: number;               // breath. 0 means broken.
  dumMax: number;
  josh: number;              // fervour, 0..JOSH_MAX, fractional
  invulnerable: boolean;     // dodge i-frames, executed, down
  guarding: boolean;         // a hit from the front will be blocked
  perfectWindow: boolean;    // a hit landing now would be a perfect Rok
  hitTick: number;           // tick on which this fighter was last struck (clean or blocked). -1 if never.
  rebound?: boolean;         // this attack was stopped by a raised guard: true from the contact tick until the action ends, so the blade can bounce off
  tell: TellKind | null;     // set during the start-up of an attack: what the opponent should read
}

/** What an attack's wind-up is telling the opponent. Shown by pose, a shape glyph and sound, never colour alone. */
export type TellKind = 'light' | 'heavy' | 'unblockable' | 'roar' | 'finisher';

/* ------------------------------------------------------------------ moves (rows of data, owned by sim) */
export type MoveId = string;
export interface MoveDef {
  id: MoveId;
  weapon: WeaponId;
  action: ActionId;
  startup: number;           // ticks before it can hit
  active: number;            // ticks it can hit
  recovery: number;          // ticks after
  cancelFrom: number;        // tick of recovery from which the next action may start, on hit. -1 for never.
  reach: [number, number];   // metres in front of the attacker: from..to
  advance: number;           // metres the attacker steps forward during start-up
  dum: number;               // Dum removed by a clean hit
  dumBlocked: number;        // Dum removed from a guarding target
  guardBreak: boolean;       // a guarding target is staggered instead of blocking
  joshCost: number;
  joshGain: number;          // on a clean hit
  hitStun: number;           // ticks
  pushback: number;          // metres
  tell: TellKind;
  whooshLead: number;        // ticks before the first active tick at which the whoosh sound should start
}

/* ------------------------------------------------------------------ duel */
export type DuelPhase =
  | 'walk'        // A1: two men and a field. The player walks in.
  | 'stare'       // A2: the frame closes to a slit. Hold Roar to draw breath.
  | 'roar'        // A3: release on the rival's flinch.
  | 'clash'       // A4: the impact frame that opens the fight.
  | 'fight'
  | 'tasveer'     // B2-B5: the game leaves the screen and the finisher is painted
  | 'settle'      // B6: back in the field, dust settles
  | 'over';

export type OpenerResult = 'perfect' | 'good' | 'early' | 'late' | null;

/** The five states of the drummer, who is the adaptive score. */
export type DrummerState = 'heartbeat' | 'groove' | 'double' | 'stop' | 'dagga';

export interface BeatState {
  ticksPerBeat: number;      // the grid never changes during a duel, so Taal can be learned
  originTick: number;        // a beat falls on originTick + n * ticksPerBeat
  index: number;             // beats since origin, at this tick
  phase: number;             // 0..1 through the current beat
  onBeat: boolean;           // inside the Taal window right now
  drummer: DrummerState;
}

export interface OpenerState {
  breath: number;            // 0..1 the ring the player fills by holding Roar
  flinchTick: number;        // tick on which the rival flinches. -1 until it is decided.
  result: OpenerResult;
}

export interface TasveerState {
  winner: FighterId;
  weapon: WeaponId;
  seen: number;              // how many times this weapon's painting has been shown (it shortens after three)
  variant: number;           // seed for composition, so it is never the same picture twice
  /** Lengths in ticks of the five beats of the sequence, in order. phaseTick runs through their sum. */
  beats: { black: number; stroke: number; hoarding: number; drip: number; flash: number };
}

/** Why the duel went the way it did, counted by the sim so the result screen can tell the player what to read better. */
export interface DuelStats {
  ticks: number;
  hitsLanded: [number, number];
  hitsBlocked: [number, number];
  perfectRoks: [number, number];
  perfectDodges: [number, number];
  onBeatHits: [number, number];
  /** How the loser lost most of their Dum: a short key the UI turns into a sentence. */
  playerHitDuring: Partial<Record<'idle' | 'walk' | 'attackStartup' | 'attackRecovery' | 'guardBroken' | 'dodgeRecovery' | 'roar', number>>;
  playerHitBy: Partial<Record<TellKind, number>>;
}

export interface DuelState {
  tick: number;              // ticks since the duel began. Never stops, even in hit stop.
  phase: DuelPhase;
  phaseTick: number;         // ticks since the phase began
  fighters: [FighterState, FighterState];
  hitstop: number;           // ticks of freeze left. Fighters do not advance; the beat and the camera do.
  slowmo: number;            // ticks of slow motion left (fighters advance on every other tick)
  beat: BeatState;
  opener: OpenerState;
  tasveer: TasveerState | null;
  winner: FighterId | null;
  stats: DuelStats;
  difficulty?: Difficulty;   // copied from the config by the sim; the rival's brain reads it here. Absent means 'normal'.
  arena: ArenaId;
}

/** How hard the rival is. It changes how long his wind-ups are, how exact the player must be and how he fights: never whether he
    can be read. 'easy' is for learning the verbs, 'normal' is the game as meant, 'hard' is for someone who has beaten it. */
export type Difficulty = 'easy' | 'normal' | 'hard';

export interface DuelConfig {
  arena: ArenaId;
  seed: number;
  rival: RivalId;
  difficulty?: Difficulty;   // default 'normal'
  skipOpener?: boolean;      // feel lab and tests
  dummy?: boolean;           // feel lab: the rival only stands, guards on a timer and recovers
  tasveerSeen?: Partial<Record<WeaponId, number>>;
}

export interface Sim {
  readonly state: DuelState;
  reset(cfg: DuelConfig): void;
  /** Advance one tick. inputs[0] is the player. Returns what happened on this tick, in order. */
  step(inputs: [InputFrame, InputFrame]): GameEvent[];
  /** The move table, for anything that wants to show frame data. */
  readonly moves: Readonly<Record<MoveId, MoveDef>>;
}

/* ------------------------------------------------------------------ events
   The satisfaction ladder. Feedback grows only with success:
     1  hit a guard             2  clean hit             3  perfect Rok or perfect dodge
     4  broke their Dum         5  Tasveer */
export type Tier = 1 | 2 | 3 | 4 | 5;

export type GameEvent =
  | { type: 'phase'; phase: DuelPhase; from: DuelPhase }
  | { type: 'step'; fighter: FighterId; x: number }                                    // a footfall
  | { type: 'whoosh'; fighter: FighterId; move: MoveId; weapon: WeaponId; heavy: boolean; lead: number }   // lead ticks before contact
  | { type: 'hit'; tier: 1 | 2; attacker: FighterId; target: FighterId; move: MoveId; weapon: WeaponId;
      x: number; y: number; onBeat: boolean; dum: number; heavy: boolean; hitstop: number }
  | { type: 'perfectRok'; tier: 3; fighter: FighterId; attacker: FighterId; x: number; y: number; hitstop: number }
  | { type: 'perfectDodge'; tier: 3; fighter: FighterId; attacker: FighterId; x: number; y: number; hitstop: number }
  | { type: 'guardBreak'; attacker: FighterId; target: FighterId; x: number; y: number }
  | { type: 'dumBreak'; tier: 4; fighter: FighterId; by: FighterId; x: number; y: number; hitstop: number }
  | { type: 'dumRecover'; fighter: FighterId; how: 'time' | 'roar' }
  | { type: 'chargeStart'; fighter: FighterId }
  | { type: 'chargeFull'; fighter: FighterId }
  | { type: 'guardUp'; fighter: FighterId }
  | { type: 'dodge'; fighter: FighterId; dir: Facing }
  | { type: 'roar'; fighter: FighterId; x: number; opener: boolean }
  | { type: 'josh'; fighter: FighterId; pips: number; gained: boolean }                // crossed a whole pip, up or down
  | { type: 'tell'; fighter: FighterId; kind: TellKind; ticks: number }                // an attack has begun; ticks until it can hit
  | { type: 'opener'; step: 'breathStart' | 'breathFull' | 'flinch' | 'release'; result?: OpenerResult }
  | { type: 'finisherStart'; fighter: FighterId; target: FighterId; weapon: WeaponId }
  | { type: 'finisherHit'; tier: 5; fighter: FighterId; target: FighterId; weapon: WeaponId; x: number; y: number }
  | { type: 'tasveer'; beat: keyof TasveerState['beats'] | 'skip' }                    // each beat of the painting as it starts
  | { type: 'beat'; index: number; bar: boolean }                                      // the Taal grid, every beat
  | { type: 'drummer'; state: DrummerState; from: DrummerState }
  | { type: 'duelEnd'; winner: FighterId };

/* ------------------------------------------------------------------ AI */
export type RivalId = 'shamsher' | 'dummy';
export interface Brain {
  reset(seed: number): void;
  /** Called once per tick with the same state the player sees. Must be deterministic for a given seed. */
  think(state: DuelState, self: FighterId): InputFrame;
}

/* ------------------------------------------------------------------ arenas and looks */
export type ArenaId = 'field_dusk' | 'field_dawn' | 'akhara';

/** Three flat tones and a rim: how a fighter is painted so it belongs to the rendered backdrop. */
export interface FighterLook {
  skin: string; kurta: string; cloth: string; turban: string; scarf: string | null; hem: string | null;
  steel: string; wood: string;
  bulk: number;              // 1 is the hero's build
  height: number;            // metres, crown of the turban
}

export interface ArenaDef {
  id: ArenaId;
  back: string;              // file under art/
  front: string | null;      // cut-out crop that sits in front of the fighters' feet
  groundY: number;           // logical px of the fighters' feet line at zoom 1
  pxPerM: number;            // logical px per metre on that line at zoom 1
  centreX: number;           // logical px of world x = 0 at zoom 1
  bounds: [number, number];  // metres the fighters may stand between
  start: [number, number];   // metres: where the player and the rival stand when the duel begins
  light: Vec2;               // logical px of the sun or moon, for rim light and shadows
  rim: string;               // rim-light colour
  shadow: string;            // cast-shadow colour
  drummerX: number;          // metres: where the drummer stands
  ambient: 'chaff' | 'pollen' | 'embers';
  looks: [FighterLook, FighterLook, FighterLook];   // player, rival, drummer
}

/* ------------------------------------------------------------------ rig: the 2D skeleton every figure is drawn with */
/** A key pose. Lengths are in metres of a 1.75 m figure, angles in degrees.
    hip = hip height. fF / fB = front and back foot: x offset from the hip, or [x, lift].
    hF / hB = front and back hand offset from the shoulder. hB may be 'shaft' (both hands on the weapon).
    w = weapon angle from straight down toward the facing side. grip = fraction along the shaft from the butt, or 'ground'. */
export interface Pose {
  lean: number; head: number; hip: number;
  fF: number | Vec2; fB: number | Vec2;
  hF: Vec2; hB: Vec2 | 'shaft';
  w?: number; grip?: number | 'ground';
  air?: number;              // metres off the ground
  rot?: number;              // whole-body rotation in degrees about the feet (falls, throws)
}

/** Where the important points ended up, in the coordinates of the context that was drawn into. */
export interface RigJoints {
  head: Vec2; chest: Vec2; hip: Vec2; handF: Vec2; handB: Vec2; footF: Vec2; footB: Vec2;
  tip: Vec2 | null;          // far end of the weapon (the blade), null when bare-handed
  butt: Vec2 | null;
}

export type FigureMode =
  | 'paint'                  // three tones, rim light, cast shadow: the normal look
  | 'ink'                    // one flat colour: impact frames, silhouettes, posters
  | 'ghost';                 // the ink ghost a perfect dodge leaves behind

export interface DrawFigure {
  x: number;                 // logical px of the point on the ground under the hip
  ground: number;            // logical px
  scale: number;             // logical px per metre
  facing: Facing;
  pose: Pose;
  weapon: WeaponId | 'dhol' | null;
  look: FighterLook;
  mode: FigureMode;
  ink?: string;              // colour for 'ink' and 'ghost'
  light?: Vec2;              // logical px of the light source (paint mode)
  rim?: string; shadow?: string;
  wind?: number;             // 0..2 cloth flutter
  time?: number;             // seconds, for flutter and idle breathing
  alpha?: number;
  noShadow?: boolean;
}

export interface Rig {
  /** The pose for a fighter in the simulation, eased between key poses with anticipation and overshoot. */
  poseFor(f: FighterState, time: number): Pose;
  /** The drummer's pose for a beat phase 0..1 (he strikes on 0). */
  drummerPose(beatPhase: number, state: DrummerState): Pose;
  /** A named key pose, for posters and cinematics. */
  key(name: string): Pose;
  blend(a: Pose, b: Pose, t: number): Pose;
  /** Draw one figure into g (already scaled to logical pixels). */
  draw(g: CanvasRenderingContext2D, o: DrawFigure): RigJoints;
  /** The joints without drawing anything. */
  solve(o: DrawFigure): RigJoints;
}

/* ------------------------------------------------------------------ render */
export interface TrailPoint { x: number; y: number; tick: number; }   // logical px, in screen space after the camera

export interface CameraState { x: number; y: number; zoom: number; shakeX: number; shakeY: number; tilt: number; }

/** Uniforms for the full-screen pass. All 0 means "show the frame as drawn". */
export interface PostState {
  drain: number;             // 0..1 colour drained toward two tones (tier 4)
  flash: number;             // 0..1 white flash
  invert: number;            // 0..1 impact frame (replaced by a dark vignette when flashes are reduced)
  aberration: number;        // 0..1 chromatic split on big hits
  vignette: number;          // 0..1 extra vignette
  grain: number;             // 0..1 film grain
  bloom: number;             // 0..1
  time: number;              // seconds
}

export interface FrameInfo {
  state: DuelState;
  events: GameEvent[];       // everything since the previous rendered frame (may span several ticks, may be empty)
  time: number;              // seconds since the app started, for ambient motion
  dt: number;                // seconds since the previous rendered frame
  paused: boolean;
  settings: Settings;
}

export interface Renderer {
  /** Load the arena's pictures. Resolves when they can be drawn. */
  load(arena: ArenaDef): Promise<void>;
  /** Draw the scene (backdrop, drummer, fighters, effects, front crop) into g, in logical pixels. */
  draw(g: CanvasRenderingContext2D, f: FrameInfo): void;
  /** The camera used by the last draw, so overlays can line up with the world. */
  camera(): CameraState;
  /** World metres to logical px through the camera of the last draw. */
  project(x: number, y: number): Vec2;
  /** Where each fighter's joints were on the last draw (logical px). */
  joints(id: FighterId): RigJoints | null;
  /** The last ~1.5 seconds of a fighter's weapon tip, oldest first. The Tasveer paints along this. */
  trail(id: FighterId): TrailPoint[];
  /** What the full-screen pass should do this frame. */
  post(): PostState;
}

/** The full-screen pass: takes the finished 2D frame and puts it on the visible canvas through one shader. */
export interface PostPass {
  readonly ok: boolean;      // false when WebGL is unavailable: the stage then shows the 2D frame directly
  resize(w: number, h: number): void;
  present(source: HTMLCanvasElement | OffscreenCanvas, p: PostState): void;
}

/* ------------------------------------------------------------------ cinematics: the opener and the Tasveer */
export interface CineDeps { rig: Rig; renderer: Renderer; arena: ArenaDef; }
export interface Cine {
  /** True when the cinematic fills the frame, so the scene need not be drawn under it. */
  covers(f: FrameInfo): boolean;
  /** Called after the scene is drawn. Draws letterbox bars, the slit, the red flood, the painting, the cards. */
  draw(g: CanvasRenderingContext2D, f: FrameInfo): void;
  /** Extra full-screen-pass settings while a cinematic is on (merged over the renderer's by taking the maximum). */
  post(f: FrameInfo): Partial<PostState>;
}

/* ------------------------------------------------------------------ audio */
export interface AudioEngine {
  /** Browsers only allow sound after a click or key press. Safe to call more than once. */
  unlock(): Promise<void>;
  readonly unlocked: boolean;
  /** Once per rendered frame. frac is how far the loop is between this tick and the next (0..1), so sounds can be
      scheduled on the audio clock at the right sample. */
  update(f: FrameInfo, frac: number): void;
  /** Menu sounds and anything outside a duel. */
  ui(sound: 'move' | 'select' | 'back' | 'reel' | 'card'): void;
  setPaused(p: boolean): void;
  dispose(): void;
}

/* ------------------------------------------------------------------ interface */
export type Screen = 'boot' | 'censor' | 'title' | 'duel' | 'paused' | 'photo' | 'result';
export type Lang = 'en' | 'pa-Arab' | 'pa-Guru';

export interface Settings {
  reduceFlashes: boolean;    // impact frames become a dark vignette, no white flashes
  difficulty: Difficulty;
  hitstop: number;           // 0..1.5 multiplier
  shake: number;             // 0..1.5 multiplier
  master: number;            // 0..1
  music: number;             // 0..1 the dhol and drones
  sfx: number;               // 0..1
  subtitles: boolean;
  lang: Lang;
  feelLab: boolean;          // show the tuning panel
  arena: ArenaId;
}

export interface AppState {
  screen: Screen;
  settings: Settings;
  wins: number; losses: number;
  device: Device;
}

/** What the interface may ask the app to do. */
export interface AppActions {
  startDuel(cfg?: Partial<DuelConfig>): void;
  resume(): void;
  pause(): void;
  photo(on: boolean): void;
  toTitle(): void;
  setSettings(patch: Partial<Settings>): void;
}

export interface Ui {
  /** root is a DOM element laid over the game canvas. hud is a 2D context over the picture, already in logical pixels. */
  mount(root: HTMLElement, actions: AppActions): void;
  /** Once per rendered frame. Draw the HUD into hud; show or hide menus in the DOM for app.screen. */
  update(hud: CanvasRenderingContext2D, f: FrameInfo, app: AppState, project: (x: number, y: number) => Vec2): void;
  /** Menu navigation while not in a duel (and Pause / Photo inside one). */
  input(frame: InputFrame, app: AppState): void;
  dispose(): void;
}
