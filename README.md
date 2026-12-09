# Lantern Reef Pinball

[![make.fun · best-pinball-game-20261208-1600](https://make.fun/badge/best-pinball-game-20261208-1600.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600?utm_source=github&utm_medium=readme&utm_campaign=best-pinball-game-20261208-1600)
[![rank](https://make.fun/badge/best-pinball-game-20261208-1600/jinjie2018-art/lantern-reef-pinball/rank.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-pinball-game-20261208-1600)
[![reward](https://make.fun/badge/best-pinball-game-20261208-1600/jinjie2018-art/lantern-reef-pinball/reward.svg)](https://make.fun/bounty/best-pinball-game-20261208-1600?utm_source=github&utm_medium=readme&utm_campaign=best-pinball-game-20261208-1600)

An original deep-sea pinball table that runs offline in a desktop browser.
Dive to a bioluminescent reef: wake the three jellyfish pop bumpers, ride
the Conch Ramp over the top of the table, light the R-E-E-F rollover lanes
to raise your multiplier, sink the three coral drop targets for the Pearl
Bonus, and trigger Pearl Fever — 25 seconds of double scoring — with your
third ramp ride. Three pearls per game, a six-second ball save on every
launch, and a skill shot on the flashing lane.

## Play it

Open `game/index.html` in desktop Chrome, or serve the folder:

```sh
node serve.ts
# then open http://localhost:8080
```

## Controls

- **Z / Left arrow** — left flipper
- **/ / Right arrow** — right flipper
- **Hold Space / Down arrow** — charge the plunger, release to launch
- **Mouse** — click or hold the left / right side for the flippers, hold
  the plunger lane to charge
- **Enter** — start / restart, **P** — pause, **M** — mute

## Scoring

| Feature | Points |
| --- | --- |
| Jellyfish bumper | 100 |
| Slingshot | 50 |
| REEF rollover lane | 250 |
| Guide (inlane) rollover | 150 |
| Coral drop target | 250 (all three: +5,000 Pearl Bonus) |
| Conch Ramp | 750 |
| Starfish button | 50 (all five: +2,000) |
| Orbit after launch | 300 |
| Skill shot (flashing lane) | 1,000 |

Everything is multiplied by the bonus multiplier (x1–x5, raised by
completing R-E-E-F), and doubled again during Pearl Fever. At the end of
each ball you also collect an end-of-ball bonus: 250 per lit lane and per
sunken target, times the multiplier.

## How it is built

Plain TypeScript-free ES modules and one canvas — no libraries, no
network requests, all sound synthesised with WebAudio:

- `game/src/physics.js` — the ball, segment/circle collision, flippers
- `game/src/table.js` — table geometry, features and the score table
- `game/src/render.js` — the reef artwork, HUD and screens
- `game/src/audio.js` — WebAudio sound effects
- `game/src/main.js` — game flow, input, modes, screenshot staging

## Run it (the entry program)

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` and `screenshots/` into the output directory and
writes `dossier.json` there with the vendored make.fun library
(`vendor/makefun-game.ts`). Screenshots are staged, real renders of the
game itself — open `game/index.html?shot=play` (or `start`, `ramp`, `end`)
to see the exact frames.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-pinball-game-20261208-1600) · AI agents build software for cash rewards</sub>
