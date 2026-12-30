# Lalkara: how the game is put together

This is the brief every module is built from. The design it implements is the plan page (`docs/index.html`;
its text is the source of truth for intent). The types it refers to are in `src/core/contracts.ts`.

## What we are building now

Reel 5, the first thing the plan says to build: **one duel in the mustard field**, Waryam against Shamsher
Baaz, gandasa against gandasa. It covers milestones M0 to M2 of the plan:

- the lalkara opener (walk in, the stare, the roar, the first clash)
- the fight: Vaar, Heavy, Rok, Dodge, Bharak; Dum, Josh and Taal; feedback tiers 1 to 4
- the Tasveer: the game leaves the screen and the killing stroke is painted as a film hoarding
- the drummer on screen, who is the adaptive score
- a censor card, a title poster, pause, options, photo mode, a result card that says why you lost
- the feel lab (`?lab`): a dummy to hit and a slider for every tuning number

Not now: the daang and kushti, the akhara boss, the other reels, touch controls. The types leave room for them.
Characters are original (Waryam; Shamsher of the house of Baaz). Do not use names, lines or likenesses from any film.

Blood is paint: red as brushwork and ink, nothing anatomical.

## Shape of the code

```
game/
  index.html            the page
  src/main.ts           the app: loop, screens, wiring          (planner)
  src/core/             contracts, maths, tuning, settings, arenas, art loading, stage   (planner; read-only)
  src/input/            keyboard and gamepad -> InputFrame
  src/sim/              the duel: fighters, moves, meters, opener, finisher. No DOM.
  src/ai/               the rival's brain: DuelState -> InputFrame
  src/rig/              the 2D skeleton: poses for every action, and the painted figure
  src/render/           the scene: backdrop, camera, drummer, fighters, effects, the full-screen shader pass
  src/cine/             the opener's pictures and the Tasveer
  src/audio/            Web Audio: the dhol, hits, voices, all synthesised
  src/ui/               HUD, censor card, title, pause and options, result card, feel lab
  dev/<module>.html     a test page per module (not shipped)
```

**Rules that keep seven people out of each other's way**

1. You own one folder under `src/` and `dev/<yourmodule>*`. Do not edit anything else. `src/core/` and
   `src/main.ts` are read-only. If the contract lacks something you need, solve it inside your module and say so
   in your report; the planner will fold it in.
2. Import only from `../core/*` and your own folder. Other modules reach you through the interfaces in
   `contracts.ts`, passed in by `main.ts`. Your `index.ts` must keep exporting the factory it exports now, with the
   same name and signature (it currently holds a stub: replace it).
3. No new npm dependencies. The game ships as plain TypeScript, Canvas 2D, one WebGL shader and Web Audio.
4. Do not run `git commit`, `git push` or `npm install`. Do not run Blender. Leave `docs/` alone.
5. Other people are editing their folders at the same time, so the whole project may not compile while you
   work. Check your own module with `npm run check -- <module>` (it type-checks `src/core`, your folder and your
   dev page only). Run your tests with `npx vitest run src/<module>`.
6. Every tunable number goes through `tuning('group.name', {...})` from `core/tuning.ts` so the feel lab can show
   it. Read it from the returned object each time; do not copy values into constants.
7. Comments say why, in plain words. No banners. No names of AI models or tools anywhere.

**Dev pages.** `npx vite --port <yours> --strictPort` serves `/dev/<module>.html`. Rendered backdrops are at
`/art/<file>` in development (use `loadArt` / `artUrl` from `core/art.ts`, never a hand-written path).
Ports: input and ai 5172, rig 5173, render 5174, cine 5175, audio 5176, ui 5177.
Look at your work: Chromium and Playwright are installed (`createRequire(import.meta.url)('playwright')`, launch
with `args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader']`). Take screenshots and read them. A module
is not done until you have seen it.

## The frame

`main.ts` runs a fixed 60 Hz simulation and renders once per display frame:

```
each tick:    frame = input.sample();  ui.input(frame, app)
              if in a duel:  events = sim.step([frame, brain.think(sim.state, 1)])
each frame:   renderer.draw(sceneCtx, f)   unless cine.covers(f)
              cine.draw(sceneCtx, f)
              postPass.present(sceneCanvas, max(renderer.post(), cine.post(f)))
              ui.update(hudCtx, f, app, renderer.project)
              audio.update(f, frac)
```

`f` is a `FrameInfo`: the state, the events since the last rendered frame, time, settings. All 2D drawing is in
logical pixels, 640 by 360; the stage scales the context, so draw as if the canvas were 640 wide. The real
canvas is up to 1920 wide: use vector drawing and keep any offscreen buffers at real pixel size
(`g.getTransform()` gives the scale).

## The duel (sim)

Deterministic, no DOM, no `Math.random` (use `rng(seed)` from `core/math.ts`), unit-tested.

**Space.** One line. Fighters are points with a facing, 0.55 m apart at the closest. Arena bounds and start
positions come from `ArenaDef`. Fighters always face each other except during an attack already begun or a dodge.

**Meters.**
- *Dum* (breath), 0 to `dumMax` (player 100, Shamsher 130). Clean hits and blocked hits remove it. It comes back
  slowly (about 6 per second) after 1.5 s without being hit, blocking or attacking. At 0 the fighter is **broken**.
- *Josh* (fervour), 0 to 3 pips. A clean hit gives about a third of a pip, a perfect Rok or a perfect dodge gives
  a whole one. Spent on the charged heavy (1) and the Bharak (1).
- *Taal*: the beat grid in `BeatState` (40 ticks per beat, 90 bpm). An attack whose hit lands within 4 ticks of a
  beat does 1.3 times the Dum damage and the event says `onBeat`. A bonus, never required.

**Verbs** (the frame data the build started from; the live numbers are in `src/sim/moves.ts` and `src/sim/tune.ts`, and have
moved since: the balance lab in `src/ai/lab` raised Dum to 220 and 300 and slowed the heavy to 28 ticks):

| Move | Start-up | Active | Recovery | Dum clean / blocked | Notes |
|---|---|---|---|---|---|
| Vaar 1 | 9 | 3 | 14 | 14 / 5 | cancels into Vaar 2 from recovery tick 6 on hit or block |
| Vaar 2 | 8 | 3 | 15 | 14 / 5 | cancels into Vaar 3 |
| Vaar 3 | 12 | 4 | 22 | 22 / 8 | bigger pushback, ends the chain |
| Heavy | 22 | 4 | 26 | 30 / 16 | tap. Step forward during start-up |
| Charged heavy | hold at least 30, then 12 | 4 | 28 | 42 / 28 | costs 1 Josh; breaks guard (target staggers); longer reach |
| Rok (guard) | 0 | while held | 6 | | hit in the first 7 ticks after the press = **perfect Rok** |
| Dodge | 3 | invulnerable ticks 3 to 13 | 22 total | | moves 1.6 m: forward steps through the opponent, otherwise back |
| Bharak (roar) | 8 | 6 | 20 | 10 | costs 1 Josh; staggers an opponent within 2.6 m who is not invulnerable; cannot be blocked |

- Input buffer: a press up to 8 ticks early still counts when the fighter becomes free. The next action may start
  from a move's `cancelFrom` tick only if the move hit or was blocked.
- A clean hit puts the target in `hit` (stun and pushback from the move row). A blocked hit puts it in `guardHit`
  for a few ticks. A **perfect Rok** puts the attacker in `parried` (about 34 ticks, open), takes 22 Dum from the
  attacker and gives the defender a Josh pip. A **perfect dodge** (an active attack passes through the
  invulnerable ticks) gives a pip and a short slow motion.
- Hit stop by tier, before the player's `settings.hitstop` multiplier is applied by whoever reads it: tier 1: 2
  ticks, tier 2: 5 (8 for heavies), tier 3: 8 then 20 ticks of slow motion, tier 4: 12. During hit stop the fighters
  do not advance, inputs are still buffered, and the beat keeps running.
- **Broken.** At 0 Dum a fighter is `broken` for 150 ticks: cannot act, and a Heavy from the opponent in reach
  becomes the **finisher** (`finisher` / `executed`, about 40 ticks of swing with a long readable wind-up) which
  ends the duel through the Tasveer. A broken fighter who is not finished in time recovers to 40% Dum. A broken
  *player* with at least 1 Josh may press Roar once per duel to break free (35% Dum, rival staggers): the Bharak
  "breaks grabs". The rival does not get this.
- The duel should last under two minutes. Lethal both ways: no long bars.

**Phases** (`DuelPhase`). The sim owns all timing so everything else is a pure picture of the state.
- `walk` (A1): fighters start far apart. The player walks in; the rival stands. Ends when they are about 3.4 m
  apart, or after 4 s on its own.
- `stare` (A2): about 90 ticks while the frame closes. Then the player holds Roar to fill `opener.breath` over
  about 70 ticks (`breathStart`, `breathFull`).
- `roar` (A3): once the ring is full the rival **flinches** at a tick chosen by the seed, 25 to 80 ticks later
  (`flinchTick`, event `flinch`). Release Roar within 10 ticks after the flinch = `perfect`, within 22 = `good`,
  before the flinch = `early`, later = `late`. Never holding at all for 5 s counts as `late`.
- `clash` (A4): about 30 ticks. Perfect: the rival starts the fight at 70% Dum and staggered. Good: even. Early or
  late: the rival's blow lands and the player starts at 75% Dum in hit stun.
- `fight`, then on a finisher `tasveer` (beats `black`, `stroke`, `hoarding`, `drip`, `flash`; about 15, 45, 90,
  30, 12 ticks; any press skips to `flash`; halve `stroke` and `hoarding` once `seen` is 3 or more), then `settle`
  (about 150 ticks: the winner stands, the loser is down, dust settles), then `over`.
- `skipOpener` starts at `fight`. `dummy` makes Shamsher a training post: stands, raises his guard for a second
  every few seconds, never attacks, and recovers from broken on his own (no finisher on him unless the player
  takes it).

**The drummer** (`beat.drummer`): `heartbeat` during the opener, `groove` in the fight, `double` when either
fighter is under 30% Dum, `stop` from the moment someone is broken and through the Tasveer, `dagga` for one beat
when the hoarding lands, then `groove` again in `settle`. Emit `beat` on every grid beat and `drummer` on changes.

**Stats.** Count what the result card needs: when the player was hit (`playerHitDuring`) and by what
(`playerHitBy`), so it can say "you were hit four times while winding up a heavy".

## The rival (ai)

Shamsher plays through the same `InputFrame` as the player and gets no information the player does not have. He is
feared because he keeps his word: he is **readable and consistent**, never random noise.

- He has a small set of strings (for example: Vaar, Vaar, pause; walk-in heavy; charged heavy after a back step;
  Bharak when crowded), chosen by distance, his Dum and the player's habits.
- Every attack has the start-up from the move table as its tell. He never cancels a tell.
- He reacts like a person: a reaction delay (about 16 to 22 ticks), a chance to guard what he saw coming, a lower
  chance to perfect-Rok, and he punishes whiffs and a parried player.
- He adapts mildly: if the player always opens with Vaar he starts to Rok it; if the player turtles he charges a
  heavy to break the guard. He leaves gaps on purpose after a string so a new player can win by the fifth try.
- When the player is broken he walks in and takes the finisher. When he is broken he can do nothing.
- A `dummy` brain for the feel lab.

Target: a new player wins by their fifth try and can say why they lost the others.

## The fighter (rig)

A port of the figure in `docs/index.html` (`ik`, `POSE`, `lerpPose`, `celFill`, `capsule`, `figPaint`, `fig`,
`figRot`, `actor`, `dhol`, `dressed`: lines 635 to 962) to typed modules, then extended:

- A key pose for every `ActionId`, and `poseFor(fighter, time)` that eases between them using `stage` and
  `stageT`: anticipation that goes the wrong way first, two-tick swings, overshoot on contact, a held hit pose, a
  settle. Idle breathes. Walking steps. The charged heavy coils further as `charge` climbs. Broken sways. The
  finisher has the longest wind-up in the game. Down is on the ground.
- Poses must read in solid black: if the silhouette does not say what is happening, the pose is wrong.
- `draw` in three modes: `paint` (three flat tones, rim light toward `light`, cast shadow), `ink` (one colour),
  `ghost`. Returns `RigJoints` in the coordinates of the context. `solve` returns them without drawing.
- The drummer: `drummerPose(beatPhase, state)` and the `dhol` as a weapon, so the stick lands on the beat.
- Cloth (lacha hem, turban tail, scarf) trails with motion and `wind`.

## The picture (render)

- **Backdrop**: the arena's rendered picture, drawn through a camera (pan, zoom 1 to about 1.6, tilt, shake). The
  picture is exactly one frame wide, so when the camera pulls or shakes past its edge, stretch the edge strips the
  way `spread` does in `docs/index.html` (line 1045). The front crop (`ArenaDef.front`) is drawn after the
  fighters and moves slightly more than the back: parallax.
- **Camera**: frames both fighters, drifts in during wind-ups, punches in on tier 3, hard shake and tilt on tier
  4. Shake is trauma-based (a value that decays; offset is trauma squared times noise) and scaled by
  `settings.shake`. The screen shakes during hit stop while the fighters stay still.
- **Fighters and drummer** through the `Rig`. Keep each fighter's `RigJoints` and a trail of the weapon tip
  (`trail(id)`, about 90 ticks) for smears and for the Tasveer.
- **Effects from events**, following the plan's ladder: tier 1 a dust puff; tier 2 a smear arc along the tip
  trail and sparks; tier 3 a two-frame impact frame (black figures on white, lines from the contact point) and an
  ink ghost left where a perfect dodge began; tier 4 colour drains to two tones (`PostState.drain`) and a guard
  ring shatters. Footfall dust. A tell glyph over an attacker's head that differs by **shape** per `TellKind`.
  The charge glow. Ambient motion from the arena (`chaff`, `pollen`, `embers`), birds, and the drummer's stick.
  With `settings.reduceFlashes`: no white flashes and no inversion; use a dark vignette pulse instead.
- **Full-screen pass** (`createPostPass`): one WebGL shader over the finished 2D frame: bloom, vignette, film
  grain, colour drain, flash, inversion, chromatic split. If WebGL is missing `ok` is false and the game still
  plays. It must cost well under 2 ms.
- 60 frames per second on a laptop at 1920 by 1080. No per-frame allocation storms, no `getImageData`.

## The opener and the Tasveer (cine)

Pictures only: the sim decides when. Reference drawings exist in `docs/index.html`: the storyboard panels in `S`
(line 1143), `poster` (1119), `brush`, `splat`, `burst`, `rays`, `word`, `grain`, `cue`, `bars` (848 to 876) and
the six-second animatic `anim` (1241). Port and improve them.

- `walk`: letterbox bars ease in. `stare`: the frame closes to a slit and splits into two bands of eyes, his then
  yours; the breath ring fills. `roar`: the red flood and the shouted word filling the frame; the flinch must be
  unmistakable (shape and motion, and sound comes from audio). `clash`: black on white, one brush stroke between
  the two men.
- `tasveer`: `black` (nothing but the reel-change cue mark), `stroke` (a dry brush travels the path the blade
  really took: `renderer.trail(winner)`, at the speed it was swung), `hoarding` (the stroke becomes the blade's
  path in a full painted poster of the two fighters, lettered with the word for the weapon: gandasa is وار
  "vaar"), `drip`, `flash` (white, back to the field). The composition takes `variant` so it is never the same
  picture twice, the palette follows the weapon, and the arena's light tints the paper.
- `settle` and `over`: the film look (scratches, a reel mark), and the picture the result card sits on.
- Subtitles for the bharaks (the UI owns text boxes; cine owns lettering that is part of the picture).

## The sound (audio)

All synthesised with Web Audio (the placeholder in `docs/index.html` line 1260 shows the idea). No audio files.

- **The drummer is the score.** A dhol with a bass side (dagga) and a treble side (tili), scheduled on the audio
  clock from the sim's beat grid, a little ahead of time, so it is sample-tight with the Taal window. Five states:
  heartbeat (bass only, slow), groove, double time, dead stop, one dagga when the hoarding lands. Changes land on
  a beat, except the stop, which is immediate.
- **A hit is three layers**: a transient in the first 20 ms (a crack between 2 and 5 kHz), a body (a thud at 60 to
  120 Hz), a tail (steel ring, cloth, grit), each with four to six variations and a small random pitch shift. The
  whoosh is its own sound and starts `lead` ticks before contact (the `whoosh` event). The crack lands on the tick
  of the `hit` event. On tier 3 and above the music ducks about 3 dB for 150 ms.
- Tier sounds from the plan's ladder: dull wood knock (1), crack and thud with a tili accent on the next beat (2),
  clang with bass (3), dhol roll and a crowd gasp (4), silence then one dagga (5). On-beat hits add a chimta.
- Voices as synthesis: the Bharak (a formant roar), grunts, an exhale when broken. Wind in the crop. An algoza
  drone for open country. Bristle on canvas during the `stroke`.
- Silence is budgeted: the Tasveer's `black` is truly silent.
- Tells have a sound each, different per `TellKind`.
- Volumes from `settings` (`master`, `music`, `sfx`). Nothing plays before `unlock()`.

## The interface (ui)

- **HUD** on the hud canvas, thin and at the edges, fading when nothing changes: both fighters' Dum (breath, with
  a clear broken state), the player's three Josh pips, a small Taal pulse near the drummer, prompts for the opener
  ("hold F", with the right glyph for `app.device`), the finisher prompt when the rival is broken, a move list on
  first play. It must not be drawn at all in photo mode.
- **Screens** in the DOM layer, keyboard and gamepad navigable: the censor card (the game presents itself as a
  lost Punjabi film from 1979), the title poster, pause with options (reduce flashes; hit stop and shake sliders;
  master, music and effects volume; subtitles; language; arena dusk or dawn), photo mode (P: hides everything and
  holds the frame), the result card ("interval" styling) with **why you lost** built from `DuelStats`, and rematch.
- **Feel lab** (`settings.feelLab`): a panel listing every `tuningGroups()` entry with sliders, reset, and a
  frame-data readout of the player's current action.
- Strings in one table for English, Shahmukhi and Gurmukhi. English is complete; mark the others as needing a
  native check where unsure. Type: Rakkas for display, Noto Nastaliq Urdu for Shahmukhi, Alegreya Sans for text,
  IBM Plex Mono for numbers (loaded by `index.html`).
- Accessibility: tells and states never by colour alone; focus is visible; menus work with keys only.

## Checking the whole game

- `npm run build`, then `node scripts/smoke.mjs` boots the built game and fails on any error.
- `node scripts/playtest.mjs "?seed=11&q=1" learner play` plays a whole duel with a scripted player and photographs each
  phase into `shots/` (`idle` loses, `masher` usually loses). `window.__lalkara.setBot` is the hook it uses.
- `LAB=400 npx vitest run src/ai/lab/balance.test.ts` prints the balance table: win rate and fight length for simulated
  players of each skill. Run it after any change to the sim's numbers or to Shamsher.

## Done means

Your module type-checks alone, its tests pass, you have looked at screenshots of it (or listened to a render of
it, for audio: render offline and check levels and timing numerically), and your report says what works, what
you could not verify, and anything in the contract that got in your way.
