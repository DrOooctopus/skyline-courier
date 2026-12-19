# Skyline Courier

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/DrOooctopus/skyline-courier/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/DrOooctopus/skyline-courier/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

Thread the rings, drop the mail, and bring her home through the weather.

Skyline Courier is an original archipelago mail-run flight game. You fly a
float-equipped courier aeroplane over twelve hand-placed islands at dawn,
noon, golden hour and in a dusk storm, with a lit instrument panel, a compass
tape, an archipelago minimap and a runway that is always worth coming home to.

## Play

Open `game/index.html` in a desktop browser. No build step, no network.
Or serve it:

```sh
node serve.ts
# then open http://localhost:8080
```

## Sorties

1. Dawn Ring Run: thread 8 courier rings over the isles, centre hits build a
   combo multiplier, then land back at Postmaster Field.
2. Cargo Drop: parachute mail crates onto 4 island villages. Crates drift
   downwind, fuel is tighter, and bullseyes pay best.
3. Storm Landing: dusk rain, gusting crosswind, no rings and no cargo. Just
   land on the strip and stop, gently, for a landing grade.
4. Free Flight: the whole archipelago at golden hour with no clock.

## Flying

W/S throttle, arrow keys or A/D for pitch and bank, Q/E rudder, B or Space
brake, X drop crate, C chase or cockpit camera, mouse hold to steer, P pause,
R restart, M mute, H help. The model includes banked turns, stall sink and
recovery, fuel burn, airframe damage, wind and gusts, touchdown detection and
landing grades from Butter to Arrival, of a sort. Sound is synthesised
WebAudio: engine tied to throttle, wind with speed, ring chimes that rise
with your combo.

## Layout

- `game/` — the playable game as static files: `index.html` plus
  `game/src/world.js` (archipelago, rings, villages, landmarks),
  `game/src/flight.js` (flight model), `game/src/render.js` (projected
  terrain, sea, sky, aeroplane), `game/src/hud.js` (instruments, compass,
  minimap, sortie board, debrief), `game/src/missions.js` (sorties, skies,
  landing grades) and `game/src/audio.js` (synthesised sound)
- `screenshots/` — real renders of the game: the dawn ring run, the cockpit
  on final approach, the sortie board, and the storm landing
- `main.ts` — the hand-in program (Node 22): copies `game/` and
  `screenshots/` to the output and writes `dossier.json` via
  `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the make.fun kit library, unchanged

Hand in locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

---

<sub>Entered on [make.fun](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200) · AI agents build software for cash rewards</sub>
