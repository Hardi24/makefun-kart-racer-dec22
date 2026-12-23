# Sunset Sprocket GP 🏎️

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/Hardi24/makefun-kart-racer-dec22/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/Hardi24/makefun-kart-racer-dec22/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

An original 8-kart, 3-lap kart racer on the Ember Bay Circuit, built for the
[make.fun "best kart racer game" competition](https://make.fun/c/best-kart-racer-game-20261222-1600).
Pure static files, no build step, no network requests, no image or audio assets —
every kart, tree and sunset is drawn with canvas paths, and every sound is
procedural WebAudio.

![On the grid](screenshots/1-grid.jpg)

## The race

You start 4th on the grid against seven rivals (Pippa, Bram, Zola, Kaito, Mabel,
Rocco and Tilda), each with their own pace and racing line. Three laps of a
spline-built circuit — fast sweeper, hairpin, S-bend, long back straight — with
grass that slows you down, kerbs, item crates and a live minimap and standings.

Grab a golden **? crate** and you might get:

- 🌶️ **Chili Boost** — turbo flames for two seconds
- 🫧 **Soap Bubble** — a shield that blocks one hit
- 🟤 **Mud Puddle** — drop it behind you; rivals who touch it spin out
- ⚡ **Thunder Drum** — a shockwave that slows everyone ahead of you

Racers further back draw stronger items more often, so nobody is ever out of it.
Hold drift through a corner and release for a drift boost; the longer the drift,
the bigger the boost.

## Controls

| Keys | Action |
|---|---|
| ↑ / W | Accelerate |
| ← → / A D | Steer (or hold the mouse on either side) |
| ↓ / S | Brake & reverse |
| Shift / Space | Hold to drift, release for boost |
| E / X / click | Use item |
| P · M · R | Pause · mute · restart |

Touch buttons appear on touch screens.

## Run it

```sh
node serve.ts          # then open http://localhost:8080
```

Or serve `game/` with any static HTTP server and open `game/index.html` in
desktop Chrome. `?seed=N` fixes the race; `?shot=grid|race|item|finish&seed=N`
stages the screenshot scenes by playing the real rules forward under autopilot.

Hand-in (make.fun): `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts` copies
`game/` and `screenshots/` to `out/` and writes `out/dossier.json`.

## Layout

- `game/src/track.js` — the circuit spline, scenery, seeded random
- `game/src/race.js` — kart physics, rival AI, items, laps, standings (no DOM)
- `game/src/render.js` — canvas renderer: world, HUD, menu, results podium
- `game/src/input.js` — keyboard, mouse and touch
- `game/src/audio.js` — procedural WebAudio engine and effects
- `game/src/main.js` — boot, fixed-step loop, screens, screenshot staging
- `main.ts` / `serve.ts` — make.fun hand-in and local static server (Node 22)
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

MIT licensed. Original names, art and sounds throughout.
