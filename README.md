# maula-jutt

Working title: **Lalkara**. A browser duel game that mixes Punjabi gandasa cinema
(the Maula Jatt and Sultan Rahi era), anime action and modern action RPG combat.

The first playable build is one duel: Waryam against Shamsher Baaz in the mustard field (see "The game" below).

- `docs/index.html` is the plan and storyboard: research on game feel, the combat
  system, a frame-by-frame anatomy of one hit, illustrated storyboard panels, a
  playable animatic of the painted finisher, sound, story and build milestones.
  Open it in any browser. It needs no build step.
- `docs/art/` holds the backdrops the page draws behind its fighters: four look-test
  worlds, the duelling field at dusk and dawn, and the akhara at night.
- `tools/blender/` holds the scripts that render those backdrops. Each scene is built
  entirely in Python (terrain, grass, trees, clouds, sky) and rendered with Cycles on
  an ordinary processor.

## The game

`game/` is the first playable build: Reel 5, one duel in the mustard field. TypeScript and Vite, Canvas 2D with one
WebGL pass, Web Audio, no other dependencies. It builds to `docs/play/` and reads its backdrops from `docs/art/`.

```
cd game
npm install
npm run dev        # play at the address it prints
npm run build      # type-check, then build to ../docs/play
npm test           # unit tests for every module
```

Keys: A/D move, J Vaar, K heavy (hold to charge), L Rok, Space dodge, F Bharak, Esc pause, P photo. A gamepad works
too, and on a phone or tablet on-screen controls appear at the first touch. `?lab` opens the feel lab: a training post and a slider for every tuning number.

`game/ARCHITECTURE.md` describes how it is put together and how to check it.

## Rendering the backdrops

```bash
python -m venv bl && bl/bin/pip install bpy==5.3.1 numpy pillow scipy
```

```bash
bl/bin/python tools/blender/chand.py chand.png 1920 48
```

```bash
bl/bin/python tools/blender/post.py chand.png docs/art/chand.jpg 2 .2 1.08
```

The scene scripts are `din.py` (Basant noon in the sarson), `gul.py` (the canal at
dusk), `chand.py` (moonrise on the Chenab), `raat.py` (the pind at night),
`akhara.py` (the wrestling pit) and `field.py` (the mustard field; pass `dusk` or
`dawn` after the output name, and `front` as a fifth argument for the cut-out crop
that sits in front of the fighters). `build.py` is the building kit: kacha houses
with verandas, stairs and walled yards, the mosque, the shrine, the tubewell and
its power line, haystacks, a bullock cart, a charpai, a hand pump, a canal
bridge, a boatman's hut. `punjab.py` holds the rest of what places the scenes in
Punjab: the land, a brick kiln, buffalo, clay pots, a boat, kana reeds.
`kit.py` renders the building kit on bare ground, for checking shapes.
The numbers after the output name are width and sample count. `post.py` is the
painter's pass: a Kuwahara filter, bloom and a grade. A world takes four to ten
minutes at 1920 by 1080.

The characters and story in the plan are original. They are written in the
tradition of those films and do not use their names or dialogue.
