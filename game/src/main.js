// Skyline Courier: an archipelago mail-run flight game.
// Sorties: ring threading, parachute cargo drops, a storm landing, free flight.

import { makeRings, makeDropZones, makeClouds, makeBoats, terrainHeight, WORLD } from "./world.js";
import { MISSIONS, SKIES, gradeLanding, rankFor } from "./missions.js";
import { newPlane, stepFlight, knots, headingDegrees, isOnRunway } from "./flight.js";
import { renderScene, VIEW } from "./render.js";
import {
  drawInstruments, drawCompass, drawMinimap, drawObjectiveCard,
  drawWarnings, drawTitle, drawHelp, drawDebrief, drawPaused,
} from "./hud.js";
import { SoundBank } from "./audio.js";

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const shot = params.get("shot");

const state = {
  screen: "title",
  missions: MISSIONS,
  selectedMission: 0,
  mission: MISSIONS[0],
  sky: SKIES.dawn,
  plane: newPlane(MISSIONS[0].start),
  rings: makeRings(),
  zones: makeDropZones(),
  clouds: makeClouds(7),
  boats: makeBoats(),
  crates: [],
  cratesLeft: 0,
  cratesTotal: 0,
  nextRing: 0,
  nextZone: 0,
  camera: "chase",
  time: 0,
  elapsed: 0,
  score: 0,
  combo: 1,
  objective: null,
  objectiveText: "",
  message: "",
  messageUntil: 0,
  result: null,
  showHelp: false,
  paused: false,
  landedAt: null,
  touchdown: null,
  best: JSON.parse(localStorage.getItem("skyline-courier-best") || "{}"),
};

const keys = new Set();
const mouse = { x: 0, y: 0, active: false, down: false };

function say(text, seconds = 3.2) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

function startMission(index) {
  const mission = MISSIONS[index];
  state.selectedMission = index;
  state.mission = mission;
  state.sky = SKIES[mission.sky];
  state.plane = newPlane(mission.start);
  state.plane.fuel = mission.fuel;
  state.rings = makeRings();
  state.zones = makeDropZones();
  state.crates = [];
  state.cratesTotal = mission.goal === "cargo" ? state.zones.length + 2 : 0;
  state.cratesLeft = state.cratesTotal;
  state.nextRing = 0;
  state.nextZone = 0;
  state.elapsed = 0;
  state.score = 0;
  state.combo = 1;
  state.result = null;
  state.touchdown = null;
  state.landedAt = null;
  state.paused = false;
  state.screen = "flying";
  updateObjective();
  say(mission.name + " — good hunting, courier", 3.6);
}

function updateObjective() {
  const goal = state.mission.goal;
  if (goal === "rings" && state.nextRing < state.rings.length) {
    const ring = state.rings[state.nextRing];
    state.objective = ring;
    state.objectiveText = `Thread ring ${state.nextRing + 1} of ${state.rings.length}`;
  } else if (goal === "cargo" && state.nextZone < state.zones.length) {
    const zone = state.zones[state.nextZone];
    state.objective = { x: zone.x, y: 120, z: zone.z };
    state.objectiveText = `Drop mail on ${zone.name} (${state.nextZone + 1}/${state.zones.length})`;
  } else if (goal === "free") {
    state.objective = null;
    state.objectiveText = "Free flight — land anywhere flat, or Esc for the board";
  } else {
    state.objective = { x: WORLD.runway.x, y: 60, z: WORLD.runway.z - 420 };
    state.objectiveText = goal === "land"
      ? "Bring her home: land on Postmaster strip and stop"
      : "All delivered — land at Postmaster Field and stop";
  }
}

function readInput() {
  return {
    throttleUp: keys.has("KeyW") || keys.has("ShiftLeft"),
    throttleDown: keys.has("KeyS") || keys.has("ControlLeft"),
    pitchUp: keys.has("ArrowUp"),
    pitchDown: keys.has("ArrowDown"),
    rollLeft: keys.has("ArrowLeft") || keys.has("KeyA"),
    rollRight: keys.has("ArrowRight") || keys.has("KeyD"),
    rudderLeft: keys.has("KeyQ"),
    rudderRight: keys.has("KeyE"),
    brake: keys.has("KeyB") || keys.has("Space"),
    mouseSteer: mouse.active && mouse.down,
    mouseX: mouse.x,
    mouseY: mouse.y,
  };
}

function checkRings(prev) {
  if (state.mission.goal !== "rings") return;
  const ring = state.rings[state.nextRing];
  if (!ring) return;
  const p = state.plane;
  // Did the flight path cross the ring plane this step?
  const next = state.rings[Math.min(state.nextRing + 1, state.rings.length - 1)];
  const before = state.rings[Math.max(state.nextRing - 1, 0)];
  let dx = next.x - before.x, dz = next.z - before.z;
  const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
  const sidePrev = (prev.x - ring.x) * dx + (prev.z - ring.z) * dz;
  const sideNow = (p.x - ring.x) * dx + (p.z - ring.z) * dz;
  if (sidePrev < 0 && sideNow >= 0) {
    const offAxis = Math.hypot(
      (p.x - ring.x) - dx * sideNow,
      (p.z - ring.z) - dz * sideNow);
    const offHeight = Math.abs(p.y - ring.y);
    const offset = Math.hypot(offAxis, offHeight);
    if (offset < ring.r) {
      ring.done = true;
      const centreBonus = Math.round(260 * (1 - offset / ring.r));
      const gained = (320 + centreBonus) * state.combo;
      state.score += gained;
      say(offset < ring.r * 0.32
        ? `Dead centre! +${gained} · combo ×${state.combo}`
        : `Ring ${state.nextRing + 1} threaded +${gained}`);
      sound.ring(state.combo);
      state.combo = Math.min(5, state.combo + (offset < ring.r * 0.45 ? 1 : 0));
      state.nextRing++;
      updateObjective();
    } else if (offset < ring.r * 1.7) {
      say("So close — that ring is still waiting");
      state.combo = 1;
    }
  }
}

function dropCrate() {
  if (state.cratesLeft <= 0 || state.plane.onGround) return;
  const p = state.plane;
  state.cratesLeft--;
  state.crates.push({
    x: p.x, y: p.y - 3, z: p.z,
    vx: Math.sin(p.heading) * p.speed * 0.55,
    vz: Math.cos(p.heading) * p.speed * 0.55,
    vy: p.vy * 0.4,
  });
  sound.drop();
  say(`Crate away — ${state.cratesLeft} left in the hold`, 2.2);
}

function stepCrates(dt) {
  const windX = Math.sin(state.mission.sky === "storm" ? 1.1 : 0.8) * state.mission.wind;
  const windZ = Math.cos(0.8) * state.mission.wind;
  for (const crate of state.crates) {
    crate.vy = Math.max(crate.vy - 9.8 * dt, -7.5);
    crate.vx += (windX - crate.vx) * dt * 0.55;
    crate.vz += (windZ - crate.vz) * dt * 0.55;
    crate.x += crate.vx * dt;
    crate.z += crate.vz * dt;
    crate.y += crate.vy * dt;
    const ground = Math.max(terrainHeight(crate.x, crate.z), 0);
    if (crate.y <= ground + 1 && !crate.landed) {
      crate.landed = true;
      crate.y = ground + 1;
      const zone = state.zones[state.nextZone];
      if (zone && Math.hypot(crate.x - zone.x, crate.z - zone.z) < zone.r) {
        zone.done = true;
        const bullseye = Math.hypot(crate.x - zone.x, crate.z - zone.z) < zone.r * 0.35;
        const gained = bullseye ? 950 : 650;
        state.score += gained;
        say(bullseye ? `Bullseye at ${zone.name}! +${gained}` : `Mail delivered to ${zone.name} +${gained}`);
        sound.delivered();
        state.nextZone++;
        updateObjective();
      } else {
        say("Crate down in the rough — the gulls will read it first");
      }
    }
  }
  state.crates = state.crates.filter((c) => !c.landed || state.time % 1 < 0.5);
}

function finishSortie(kind) {
  const p = state.plane;
  const mission = state.mission;
  const lines = [];
  let headline, note, title = mission.name;
  if (kind === "crash") {
    headline = "Down in one piece-ish";
    note = "The mail is soggy, the aeroplane is bent, and the postmaster is writing a strongly worded letter. Fly it again.";
    lines.push(["Sortie score", String(state.score)]);
    lines.push(["Time airborne", formatTime(state.elapsed)]);
    sound.thump(true);
  } else {
    const td = state.touchdown || { sink: 1.4, speed: 30 };
    const centreOffset = Math.abs(p.x - WORLD.runway.x);
    let headingErr = Math.abs(headingDegrees(p) % 180);
    if (headingErr > 90) headingErr = 180 - headingErr;
    const landing = gradeLanding(td.sink, knots({ speed: td.speed }), centreOffset, headingErr);
    const timeBonus = mission.par ? Math.max(0, Math.round((mission.par - state.elapsed) * 6)) : 0;
    const fuelBonus = Math.round(p.fuel * 4);
    const total = state.score + landing.score + timeBonus + fuelBonus;
    headline = landing.word + " landing";
    note = mission.goal === "storm"
      ? "Through the squall and onto the strip. The kettle is on, courier."
      : "Mail delivered, aeroplane whole, postmaster smiling. That is the job.";
    lines.push(["Flying score", String(state.score)]);
    lines.push(["Landing grade", `${landing.word} · ${landing.score}`]);
    lines.push(["Time bonus", String(timeBonus)]);
    lines.push(["Fuel remaining bonus", String(fuelBonus)]);
    lines.push(["Total", String(total)]);
    lines.push(["Rank", rankFor(total, mission)]);
    state.score = total;
    const prevBest = state.best[mission.id] || 0;
    if (total > prevBest) {
      state.best[mission.id] = total;
      localStorage.setItem("skyline-courier-best", JSON.stringify(state.best));
      lines.push(["New personal best", String(total)]);
    } else {
      lines.push(["Personal best", String(prevBest)]);
    }
    sound.fanfare();
  }
  state.result = { title, headline, note, lines };
  state.screen = "debrief";
  sound.setEngine(0, 0, false);
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

function goalsComplete() {
  const goal = state.mission.goal;
  if (goal === "rings") return state.nextRing >= state.rings.length;
  if (goal === "cargo") return state.nextZone >= state.zones.length;
  return true;
}

let alarmClock = 0;
function step(dt) {
  state.time += dt;
  for (const boat of state.boats) {
    boat.x += Math.sin(boat.heading) * boat.speed * dt;
    boat.z += Math.cos(boat.heading) * boat.speed * dt;
    if (Math.abs(boat.x) > 7000 || Math.abs(boat.z) > 9000) boat.heading += Math.PI;
  }
  if (state.screen !== "flying" || state.paused) return;
  state.elapsed += dt;
  const prev = { x: state.plane.x, z: state.plane.z };
  const weather = {
    wind: state.mission.wind,
    gust: state.mission.gust,
    windFrom: state.mission.sky === "storm" ? 1.15 : 0.8,
  };
  const { event } = stepFlight(state.plane, readInput(), dt, weather, state.time);
  checkRings(prev);
  stepCrates(dt);
  sound.setEngine(state.plane.throttle, state.plane.speed, true);
  if (state.plane.speed < 30 && !state.plane.onGround && state.time - alarmClock > 1.4) {
    alarmClock = state.time;
    sound.alarm();
  }
  if (event?.kind === "touchdown") {
    state.touchdown = event;
    sound.thump(event.sink > 2.8);
    say(event.onRunway
      ? `Touchdown on the strip — brake to a stop`
      : "Down on the island — roll out and stop", 3);
  }
  if (event?.kind === "crash") {
    finishSortie("crash");
    return;
  }
  const p = state.plane;
  if (p.onGround && p.speed < 2.2 && goalsComplete() && state.elapsed > 8) {
    if (isOnRunway(p.x, p.z) || state.mission.goal === "free") {
      finishSortie("landed");
    } else if (!state.landedAt) {
      state.landedAt = state.time;
      say("Stopped off-strip. Take off again and land at Postmaster Field", 4);
    }
  }
  if (!p.onGround) state.landedAt = null;
}

function draw() {
  renderScene(ctx, state);
  if (state.screen === "title") {
    drawTitle(ctx, state);
    if (state.showHelp) drawHelp(ctx);
    return;
  }
  drawInstruments(ctx, state);
  drawCompass(ctx, state);
  drawObjectiveCard(ctx, state);
  drawMinimap(ctx, state);
  drawWarnings(ctx, state);
  if (state.paused) drawPaused(ctx);
  if (state.showHelp) drawHelp(ctx);
  if (state.screen === "debrief") drawDebrief(ctx, state);
}

// Deterministic screenshot staging: ?shot=cover|cockpit|board|landing
function stageShot(name) {
  if (name === "board") {
    startMission(0);
    state.screen = "title";
    state.plane = newPlane({ x: -260, y: 300, z: -900, heading: 0.22, speed: 60 });
    state.plane.roll = 0.18;
    state.time = 12;
    return;
  }
  if (name === "cockpit") {
    startMission(0);
    state.camera = "cockpit";
    state.plane = newPlane({ x: 26, y: 118, z: -760, heading: -0.03, speed: 52 });
    state.plane.throttle = 0.44;
    state.plane.pitch = -0.045;
    state.nextRing = 8;
    updateObjective();
    state.score = 2840; state.combo = 3; state.elapsed = 96;
    state.objectiveText = "Final approach — Postmaster strip ahead";
    state.time = 20;
    return;
  }
  if (name === "landing") {
    startMission(2);
    state.camera = "chase";
    state.plane = newPlane({ x: -120, y: 150, z: -980, heading: 0.09, speed: 47 });
    state.plane.roll = -0.14;
    state.plane.throttle = 0.38;
    state.plane.fuel = 31;
    state.elapsed = 128;
    state.score = 0;
    state.time = 30;
    say("Crosswind gusting — crab into it, then straighten", 99);
    return;
  }
  // Cover: dawn chase view, ring ahead, Ember Peak beyond.
  startMission(0);
  state.camera = "chase";
  state.plane = newPlane({ x: -160, y: 205, z: 1180, heading: -0.42, speed: 64 });
  state.plane.roll = -0.3;
  state.plane.pitch = 0.05;
  state.plane.throttle = 0.78;
  state.nextRing = 1;
  state.rings[0].done = true;
  updateObjective();
  state.score = 920; state.combo = 2; state.elapsed = 47;
  state.time = 8;
  say("Ring 1 threaded — Ember Peak ahead", 99);
}

window.addEventListener("keydown", (e) => {
  sound.unlock();
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  if (e.code === "KeyH") state.showHelp = !state.showHelp;
  if (e.code === "KeyM") say(sound.toggleMute() ? "Sound off" : "Sound on", 1.6);
  if (state.screen === "title") {
    if (e.code.startsWith("Digit")) {
      const n = Number(e.code.slice(5)) - 1;
      if (n >= 0 && n < MISSIONS.length) state.selectedMission = n;
    }
    if (e.code === "Enter") startMission(state.selectedMission);
    if (e.code === "Escape") state.showHelp = false;
    return;
  }
  if (e.code === "Escape") {
    if (state.showHelp) state.showHelp = false;
    else { state.screen = "title"; sound.setEngine(0, 0, false); }
  }
  if (e.code === "KeyP" && state.screen === "flying") state.paused = !state.paused;
  if (e.code === "KeyR") startMission(state.selectedMission);
  if (e.code === "KeyC") {
    state.camera = state.camera === "chase" ? "cockpit" : "chase";
    say(state.camera === "cockpit" ? "Cockpit view" : "Chase view", 1.6);
  }
  if (e.code === "KeyX" && state.screen === "flying") dropCrate();
  if (e.code === "Enter" && state.screen === "debrief") startMission(state.selectedMission);
});
window.addEventListener("keyup", (e) => keys.delete(e.code));

canvas.addEventListener("pointermove", (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
  mouse.active = true;
});
canvas.addEventListener("pointerdown", (e) => {
  sound.unlock();
  mouse.down = true;
  if (state.screen === "title") {
    const rect = canvas.getBoundingClientRect();
    const y = ((e.clientY - rect.top) / rect.height) * VIEW.h;
    const idx = Math.floor((y - 238) / 86);
    if (idx >= 0 && idx < MISSIONS.length) {
      if (state.selectedMission === idx) startMission(idx);
      else state.selectedMission = idx;
    }
  }
});
window.addEventListener("pointerup", () => { mouse.down = false; });

if (shot) {
  stageShot(shot);
  draw();
} else {
  startMission(0);
  state.screen = "title";
  state.plane = newPlane({ x: -260, y: 300, z: -900, heading: 0.22, speed: 60 });
  let last = performance.now();
  const frame = (now) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (state.screen === "title") {
      state.time += dt;
      state.plane.heading += dt * 0.045;
      state.plane.x += Math.sin(state.plane.heading) * 34 * dt;
      state.plane.z += Math.cos(state.plane.heading) * 34 * dt;
      state.plane.roll = 0.22;
      state.plane.propAngle += dt * 40;
      if (state.plane.z > 2600) {
        state.plane = newPlane({ x: -260, y: 300, z: -900, heading: 0.22, speed: 60 });
      }
    } else {
      step(dt);
    }
    draw();
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
