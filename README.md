# When the Mountain Calls

[![make.fun bounty](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Kataji-Repo/when-the-mountain-calls/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/Kataji-Repo/when-the-mountain-calls/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original ASCII roguelike for the desktop browser. One adventurer (`@`)
crosses a seeded mountain pass of nine connected regions, settles the seed's
one quest, and comes back down alive — through a pass that has changed behind
them. Death ends the run.

![Cover: the pass, the quest, the clue and the gear](screenshots/1-cover.jpg)

## The game

- **Nine regions, one seed.** The pass is a 3×3 grid from the south-west
  trailhead (region 1) to the north-east summit shrine (region 9): pines,
  ford and marsh below; scree, gorge and dark cave in the middle; icefall,
  knife ridge and summit above. The seed fixes the layout, the quest, the
  clue and every gear placement, and is shown on screen and enterable with
  `[S]` — same seed, same mountain.
- **One quest per seed.** Recover a relic from the high regions, break a curse
  at the summit shrine, or drive out the beast lairing in the pass — then
  return to the trailhead. A true clue (signpost at the trailhead, repeated
  in the side panel) names the direction, the region, and the gear that
  answers the danger.
- **Gear gates danger.** Ice axe for icefall steps, storm lantern for the dark
  cave, ward charm for curse-mist, climbing rope for chasms and floodwater,
  crampons for the knife ridge, bronze horn and flint & tinder for beasts.
  Hazards stay passable without the gear — at a price in blood — so what you
  carry shapes every route and every fight.
- **Ordinary encounters, real choices.** Beasts, toll-takers, rockfalls, ford
  surges and ridge storms open a choice panel showing the foe's intent and
  3–4 actions with their costs printed before you commit: fight, use the gear
  that answers it, pay in supplies, take the safe slow way, or flee. Locked
  answers stay visible, naming the gear that would open them. The right
  answer depends on your gear, wounds and supplies.
- **The pass changes.** The moment the objective is done, the mountain answers
  back: meltwater takes the ford, a rockfall seals a gate, a storm sits on
  the ridge, beasts migrate down, curse-mist rises. The way back is not the
  way up, and the map and log say so.
- **Permadeath.** HP, stamina and supplies are finite; exhaustion bites when
  stamina runs out. The outcome screen reports the quest result, seed, turns,
  regions seen and encounters won or fled.

![An ordinary encounter: the mist lynx and its answers](screenshots/2-encounter.jpg)

## Controls

| Keys | Action |
| --- | --- |
| Arrows / WASD / hjkl + yubn | Move (8 directions, one turn each) |
| 1–4 | Answer an encounter |
| `.` | Rest (+8 stamina) |
| `e` | Eat supplies (+4 stamina, +1 HP) |
| `U` | Use herb salve (+6 HP) |
| `?` | Help |
| `S` | Enter a seed |
| `r` | Restart this seed |

## Run it

The game is static files with no build step and no network requests:
`game/index.html` plays offline in desktop Chrome. For a local server:

```sh
node serve.ts        # http://localhost:8080
```

Screenshot scenes stage themselves through the real rules with an autopilot:
`?shot=cover|encounter|return|end&seed=kharu-1` (see `shots.json`).

Hand-in (what the grader runs): `main.ts` copies `game/` and `screenshots/`
to `/output` and writes `dossier.json` with the vendored make.fun library.
Locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Source layout

| File | Job |
| --- | --- |
| `game/src/rng.js` | Seeded randomness; one seed fixes the whole pass |
| `game/src/lore.js` | Region themes, gear, quests, beasts, clue wording |
| `game/src/world.js` | Pass generation: 9 regions, quest, clue, gear, changed-pass plan |
| `game/src/encounters.js` | Ordinary encounters and their tactical choices |
| `game/src/game.js` | Run state and turn logic (DOM-free, headless-testable) |
| `game/src/render.js` | ASCII map, side panel, encounter and outcome screens |
| `game/src/input.js` | Keyboard turns |
| `game/src/shots.js` | Screenshot scenes staged by a real-rules autopilot |
| `game/src/main.js` | Boot and wiring |
| `main.ts` | Hand-in: copy game + screenshots, write the dossier |
| `serve.ts` | Local static server for development |
| `vendor/makefun-game.ts` | make.fun's dossier library, vendored unchanged |

## Credits

Design, code and ASCII art by Kataji-Repo. No external assets; drawn with
text alone. MIT licensed (see `LICENSE`).
