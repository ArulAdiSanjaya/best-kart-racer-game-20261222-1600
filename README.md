[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/ArulAdiSanjaya/best-kart-racer-game-20261222-1600/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/ArulAdiSanjaya/best-kart-racer-game-20261222-1600/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

# Sunset Slipstream GP

An entry for the [make.fun best kart racer game bounty](https://make.fun/bounty/best-kart-racer-game-20261222-1600)
($100): a complete, original top-down kart racer that plays offline in a desktop
browser from static files — no build step, no network requests, no libraries.

You start eighth on the grid against seven AI rivals (Zara, Milo, Kiki, Bruno,
Luna, Otis and Pip) who race the line, drift the hairpins, grab item boxes,
drop traps and fire comets at whoever is ahead of them. Two island tracks —
Sunset Bay (palm hairpins, easy) and Ember Ridge (dusk switchbacks, hard) —
each with a dirt shortcut that is shorter but slower, boost pads, item-box
rows and a grandstand on the start straight. Races run 1, 3 or 5 laps with a
countdown start, live places and standings, a minimap, lap and best-lap
timing, a final-lap call, confetti at the finish and a full results table.

## How to play

- **Drive:** WASD or arrow keys. Or hold the mouse on the track to steer
  toward the pointer.
- **Drift:** hold SHIFT or SPACE while turning. Release when the sparks turn
  blue (small boost) or orange (big boost).
- **Items:** drive through a `?` box, then press E or click to use it —
  Turbo, Triple Turbo, Banana Peel, Oil Slick, Shield Bubble and the homing
  Comet. Items favour whoever is behind, so comebacks are always on.
- **Pause** P, **mute** M, **restart** R, **help** H. Menus are clickable.
- Grass and sand slow you down; the dirt shortcut does not. A shield blocks
  exactly one hit; a banana or oil slick spins you exactly once.

Sound is synthesised live (engine hum, countdown beeps, item jingles, boost
whoosh, finish fanfare) — there are no audio or image files at all; every
kart, palm and kerb is drawn by the game's own code.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Or serve `game/` with any static file server and open `game/index.html`.

`main.ts` (Node 22, standard library only) hands the entry in: it copies
`game/` and `screenshots/` to `/output` (or `$MAKEFUN_OUTPUT_DIR`) and writes
`/output/dossier.json` with the vendored make.fun library.

## Layout

- `game/src/track.js` — track definitions, spline geometry, island painting
- `game/src/race.js` — kart physics, drift-boost, AI rivals, items, laps
- `game/src/render.js` — karts, HUD, minimap, menu, results
- `game/src/audio.js` — synthesised sound
- `game/src/input.js`, `main.js`, `shots.js`, `config.js`, `random.js`
