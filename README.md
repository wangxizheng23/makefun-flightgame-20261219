[![make.fun](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/wangxizheng23/makefun-flightgame-20261219/rank.svg)](https://make.fun/c/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/wangxizheng23/makefun-flightgame-20261219/reward.svg)](https://make.fun/c/best-flight-game-20261219-1200)

# Solstice Post — Coastal Airmail

A golden-hour pseudo-3D coastal mail-plane flight game built entirely with Canvas 2D and Web Audio synthesis — zero external assets, zero libraries, zero network calls.

Pilot **SP-07** over a sunlit coastal valley bordered by a glittering sea, patchwork farms, a winding river, pine hills, lit village cottages, a rotating headland lighthouse beam, and your home runway (`RWY 36`).

## How to Play

Serve the `game/` folder locally and open it in a desktop browser:

```bash
node serve.ts
# open http://localhost:8080
```

Run the DOM-free flight simulation and mission test suite:

```bash
node test/sim.mjs
```

## Controls

| Key / Input | Action |
|---|---|
| `ArrowLeft` / `ArrowRight` or `A` / `D` | Bank & coordinated turn |
| `ArrowUp` / `ArrowDown` or `W` / `S` | Pitch up (climb) / down (dive) |
| `Shift` / `Ctrl` or `+` / `-` | Increase / decrease throttle |
| `Space` | Air-brake |
| `B` or Left-Click (Sortie 2) | Drop mail parcel over village |
| `G` | Toggle landing gear indicator |
| Mouse drag | Optional pitch & bank steering |
| `P` / `Esc` | Pause / Resume |
| `M` | Mute / Unmute Web Audio |
| `R` | Retry sortie / Restart |
| `Enter` | Start / Launch / Continue |

## Campaign Sorties

1. **Valley Ring Run** — Fly through 6 glowing numbered sky rings in order before time runs out. Light breeze (`4 kt`).
2. **Village Mail Drop** — Drop mail parcels onto **Oakhaven**, **Millbrook**, and **Cliffside**. Gravity and wind drift apply (`5` parcels total).
3. **Headland Beacon Run** — Round **Solstice Point** lighthouse and two offshore reef beacons. Stay under `450 ft` for the low-altitude bonus! Brisk gusty wind.
4. **Sunset Final Approach** — Fuel starts tight (`28%`). Manage throttle and air-brake, track the glideslope & localizer onto **Runway 36**, and land smoothly in the speed band (`62–88 kt`) for an `S/A/B/C` touchdown grade.

## Scoring & Failure States

- **Score sources**: rings/gates, clipped-ring penalties (reduced points + hull damage), mail drop accuracy (`BULLSEYE! 500`, `GREAT DROP 320`, `DELIVERED 160`), low-altitude bonuses, par-time bonus, remaining fuel bonus, hull integrity bonus, and landing smoothness grade bonus.
- **Grades**: `S`, `A`, `B`, `C` per sortie and across the full campaign. Best score is saved in `localStorage` (wrapped in `try/catch`).
- **Fail states**: terrain impact, misaligned touchdown (`> 22°`), excessive sink rate (`> 560 fpm`), excessive landing speed (`> 108 kt`), hull `0%`, out of parcels, timer expired, or fuel-out off-field crash.

## URL Parameters

- `?seed=N` — deterministic terrain layout, wind, rings, clouds, and village placement (default `1`).
- `?shot=cover|rings|landing|debrief&seed=1` — stages the four contact-sheet views through the real engine and freezes gameplay drift while keeping rendering live (`window.__gameReady = true` after first frame).

## File Structure

- `game/index.html` — page shell, logical 1280×720 canvas, aria status region
- `game/src/config.js` — canvas dimensions, golden-hour palette, camera & flight tuning
- `game/src/random.js` — seeded PRNG (`mulberry32`) and math/heading helpers
- `game/src/world.js` — coastline, sea, river, estuary, fields, roads, pines, villages, lighthouse, beacons, runway, sortie waypoints
- `game/src/flight.js` — DOM-free flight model (pitch/bank/throttle/stall/overspeed/fuel/hull/wind/landing/ring pass)
- `game/src/missions.js` — sortie definitions, parcel physics & scoring, debrief & campaign grades
- `game/src/render-sky.js` — golden-hour sky, sun halo, drifting layered clouds, snow-capped mountains, sea glitter
- `game/src/render-terrain.js` — near-plane clipped pseudo-3D terrain, runway/PAPI/windsock, lighthouse beam, villages, beacons, rings, parcels, speed lines
- `game/src/render-plane.js` — hero mail plane SP-07 with bank/pitch/control-surface deflection, prop blur, nav lights, strobe, exhaust, shadow
- `game/src/hud.js` — compass strip, glowing dials, big `ALT`/`SPD`/`HDG`/score/timer, fuel/hull/throttle, approach glidepath, warnings
- `game/src/screens.js` — title, briefing, pause, debrief, victory, and crash overlays
- `game/src/audio.js` — synthesized Web Audio engine hum, wind rush, chimes, whistle, stall horn, touchdown thud, crash boom
- `game/src/input.js` — keyboard + mouse steering & click hit routing
- `game/src/game.js` — state machine connecting physics, missions, audio, input, and rendering
- `game/src/shots.js` — deterministic `?shot=` scene stager
- `game/src/main.js` — boot, HiDPI resize, URL query parsing, rAF loop
- `test/sim.mjs` — Node simulation tests importing `flight.js` + `missions.js` + `world.js`
- `shots.json` — shot definitions for `1-cover.jpg`, `2-rings.jpg`, `3-landing.jpg`, `4-debrief.jpg`
