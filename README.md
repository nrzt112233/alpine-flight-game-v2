# Sunfall Skies

[![make.fun · best-flight-game-20261220-1200](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/nrzt112233/alpine-flight-game-v2/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/nrzt112233/alpine-flight-game-v2/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261220-1200)

**落日群岛穿环** — a golden-hour ring-running flight game over a procedural
island archipelago. Thread golden rings in a cream-and-teal tourer, buzz
hot-air balloons, ride the volcano's thermal, and bring her home to the
strip before the light runs out.

![Sunfall Skies cover](screenshots/1-cover.jpg)

## The three routes

| Route | Rings | Sun | Character |
| --- | --- | --- | --- |
| **Dawn Patrol** | 8 | 15° | A gentle circuit of the eastern isles |
| **Volcano Run** | 10 | 9° | Through Ember Peak's smoke, around the crater |
| **Sunfall Grand Tour** | 12 | 4.2° | Low rings west into the last of the light |

The sun sits lower on every route, so the Grand Tour ends flying straight
down the glitter path on the sea.

## Scoring

- **300** per ring, **+250** for threading the centre third — both multiplied
  by your combo (×1–×5, reset by a miss).
- **+150** for buzzing a hot-air balloon without touching it.
- **+650 / +380 / +160** for a greaser / firm / heavy landing back at
  Home Field, plus **4 points per second** left on the clock.
- S/A/B/C/D grade at the end; best score per route is kept in localStorage.

Watch your fuel, hull and airspeed: the tourer stalls (with buffet and a
warning horn), the volcano lifts you for free, and heavy arrivals bend
things.

## Controls

| Input | Action |
| --- | --- |
| `W` / `S` | Throttle up / down |
| `↑` `↓` | Pitch (climb / descend) |
| `←` `→` or `A` / `D` | Bank left / right |
| Hold + drag mouse | Steer |
| `C` | Chase → cockpit → cinema camera |
| `P` / `Esc` | Pause |
| `R` | Restart route |
| `M` | Mute |
| Touch | Left stick + right throttle slider |

The cockpit view has a live six-pack instrument panel — airspeed, attitude,
altimeter, heading, RPM, fuel — and a stick that moves with your inputs.
The HUD always shows speed, altitude and heading, plus a compass ribbon,
minimap and target marker.

## Running it

No build step and no network: everything is static files.

```sh
node serve.ts            # serves game/ on http://localhost:8080
# or simply open game/index.html in a desktop browser
```

To package the make.fun entry (copies `game/` and `screenshots/` to
`/output` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Deterministic screenshot scenes live behind URL parameters:
`?shot=cover|cockpit|vista|menu&seed=1` (see `shots.json`).

## How it's built

- `game/src/world.js` — gradient sunset sky shader with sun disc, shader
  ocean with a glitter path, 14 procedural islands (one height function for
  both meshes and collision), smoking volcano, runway with tower/hangars,
  ~1,750 instanced trees, warm instanced clouds, striped balloons, birds.
- `game/src/aircraft.js` — the tourer from primitives: lathe fuselage,
  glass canopy, three-blade prop + disc, spatted gear, moving control
  surfaces, nav lights, wingtip vortex trails, canvas instrument panel.
- `game/src/flight.js` — arcade energy flight model: thrust/drag/gravity,
  stall, ground roll, take-off, landing judgement, ring/combo scoring,
  fuel, hull, thermal, timer.
- `game/src/hud.js` — compass, speed/altitude tapes, attitude ball,
  minimap, bars, banners, warnings.
- `game/src/audio.js` — fully synthesised WebAudio: engine, slipstream,
  pentatonic ring chimes that climb with the combo, fanfare. No audio files.
- `game/vendor/three.min.js` — vendored three.js; the only library, loaded
  locally. Runtime makes zero network requests.

Repository: `nrzt112233/alpine-flight-game-v2` · Competition:
`best-flight-game-20261220-1200` · License: MIT (see `LICENSE`).
