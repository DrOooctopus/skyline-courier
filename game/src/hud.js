// HUD and instruments: lit gauges, compass tape, minimap, objective card,
// title board, pause and debrief panels. All drawn, no image assets.

import { VIEW } from "./render.js";
import { headingDegrees, knots, feet, bearingTo } from "./flight.js";
import { islandList, WORLD } from "./world.js";

function panel(ctx, x, y, w, h, r = 14, fill = "rgba(10,20,34,0.72)") {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
  ctx.strokeStyle = "rgba(255,215,94,0.35)";
  ctx.lineWidth = 1.2;
  ctx.stroke();
}

function gauge(ctx, cx, cy, r, value, min, max, label, unit, colour = "#ffd75e") {
  ctx.fillStyle = "#101c2c";
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(255,235,190,0.75)"; ctx.lineWidth = 2;
  ctx.stroke();
  const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
  ctx.strokeStyle = "rgba(255,255,255,0.35)"; ctx.lineWidth = 1.4;
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (a1 - a0) * (i / 10);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * r * 0.8, cy + Math.sin(a) * r * 0.8);
    ctx.lineTo(cx + Math.cos(a) * r * 0.92, cy + Math.sin(a) * r * 0.92);
    ctx.stroke();
  }
  const t = Math.max(0, Math.min(1, (value - min) / (max - min)));
  const a = a0 + (a1 - a0) * t;
  ctx.strokeStyle = colour; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(a) * r * 0.78, cy + Math.sin(a) * r * 0.78);
  ctx.stroke();
  ctx.fillStyle = "#ffe9a8";
  ctx.beginPath(); ctx.arc(cx, cy, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#f4ead2";
  ctx.font = `700 ${Math.max(11, r * 0.34)}px system-ui`;
  ctx.textAlign = "center";
  ctx.fillText(Math.round(value).toString(), cx, cy + r * 0.52);
  ctx.fillStyle = "rgba(244,234,210,0.75)";
  ctx.font = `600 ${Math.max(8, r * 0.22)}px system-ui`;
  ctx.fillText(label + (unit ? " " + unit : ""), cx, cy - r * 0.42);
}

function attitudeBall(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll);
  const pitchOff = plane.pitch * r * 1.5;
  ctx.fillStyle = "#5d97c4";
  ctx.fillRect(-r * 1.5, -r * 1.5 + pitchOff, r * 3, r * 1.5);
  ctx.fillStyle = "#8a6a42";
  ctx.fillRect(-r * 1.5, pitchOff, r * 3, r * 1.5);
  ctx.strokeStyle = "#fff3cf"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r, pitchOff); ctx.lineTo(r, pitchOff); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "rgba(255,235,190,0.8)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = "#ffd75e"; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.18, cy);
  ctx.lineTo(cx, cy + r * 0.14); ctx.lineTo(cx + r * 0.18, cy);
  ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
}

export function drawInstruments(ctx, state) {
  const p = state.plane;
  const cockpit = state.camera === "cockpit";
  const barH = cockpit ? 168 : 104;
  const y = VIEW.h - barH;
  const grad = ctx.createLinearGradient(0, y, 0, VIEW.h);
  grad.addColorStop(0, cockpit ? "#2a2118" : "rgba(16,24,36,0.88)");
  grad.addColorStop(1, cockpit ? "#171008" : "rgba(8,14,24,0.94)");
  ctx.fillStyle = grad;
  if (cockpit) {
    ctx.beginPath();
    ctx.moveTo(0, VIEW.h);
    ctx.lineTo(0, y + 46);
    ctx.quadraticCurveTo(VIEW.w / 2, y - 34, VIEW.w, y + 46);
    ctx.lineTo(VIEW.w, VIEW.h);
    ctx.closePath(); ctx.fill();
    // Windscreen pillars and centre post.
    ctx.fillStyle = "#241a10";
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(86, 0); ctx.lineTo(196, y + 60); ctx.lineTo(0, y + 80);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(VIEW.w, 0); ctx.lineTo(VIEW.w - 86, 0);
    ctx.lineTo(VIEW.w - 196, y + 60); ctx.lineTo(VIEW.w, y + 80);
    ctx.closePath(); ctx.fill();
    ctx.fillRect(VIEW.w / 2 - 7, 0, 14, 120);
  } else {
    ctx.fillRect(0, y, VIEW.w, barH);
    ctx.fillStyle = "rgba(255,215,94,0.5)";
    ctx.fillRect(0, y, VIEW.w, 2);
  }
  const cy = y + barH / 2 + (cockpit ? 14 : 2);
  const r = cockpit ? 56 : 40;
  const cx0 = VIEW.w / 2;
  gauge(ctx, cx0 - r * 4.6, cy, r, knots(p), 0, 220, "SPEED", "kt");
  attitudeBall(ctx, cx0 - r * 2.3, cy, r, p);
  gauge(ctx, cx0, cy, r, feet(Math.max(0, p.y)), 0, 5000, "ALTITUDE", "ft", "#7ce7ff");
  gauge(ctx, cx0 + r * 2.3, cy, r, headingDegrees(p), 0, 360, "HEADING", "°", "#9fe8a8");
  gauge(ctx, cx0 + r * 4.6, cy, r, p.vy * 196.85, -2000, 2000, "CLIMB", "ft/m", "#ffb36b");
  // Fuel, throttle and damage bars at the panel edges.
  drawBar(ctx, 34, cy - 30, 190, "FUEL", p.fuel / 100, p.fuel < 18 ? "#ff6b5e" : "#ffd75e");
  drawBar(ctx, 34, cy + 8, 190, "THROTTLE", p.throttle, "#7ce7ff");
  drawBar(ctx, VIEW.w - 224, cy - 30, 190, "AIRFRAME", 1 - p.damage / 100, p.damage > 55 ? "#ff6b5e" : "#9fe8a8");
  drawBar(ctx, VIEW.w - 224, cy + 8, 190, "CARGO", state.cratesLeft / Math.max(1, state.cratesTotal), "#ffb36b");
}

function drawBar(ctx, x, y, w, label, t, colour) {
  ctx.fillStyle = "rgba(244,234,210,0.85)";
  ctx.font = "700 11px system-ui";
  ctx.textAlign = "left";
  ctx.fillText(label, x, y - 4);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath(); ctx.roundRect(x, y, w, 10, 5); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.roundRect(x, y, Math.max(0, Math.min(1, t)) * w, 10, 5);
  ctx.fill();
}

export function drawCompass(ctx, state) {
  const hdg = headingDegrees(state.plane);
  const w = 430, x = VIEW.w / 2 - w / 2, y = 16;
  panel(ctx, x, y, w, 40, 12);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, w - 8, 32, 9); ctx.clip();
  ctx.textAlign = "center";
  for (let d = -60; d <= 60; d += 10) {
    let deg = Math.round((hdg + d) / 10) * 10;
    const off = (deg - hdg) * 3.4;
    const label = ((deg % 360) + 360) % 360;
    const text = label === 0 ? "N" : label === 90 ? "E" : label === 180 ? "S"
      : label === 270 ? "W" : String(label / 10).padStart(2, "0");
    ctx.fillStyle = label % 90 === 0 ? "#ffd75e" : "rgba(244,234,210,0.85)";
    ctx.font = label % 90 === 0 ? "800 17px system-ui" : "600 13px system-ui";
    ctx.fillText(text, VIEW.w / 2 + off, y + 27);
  }
  ctx.restore();
  ctx.fillStyle = "#ffd75e";
  ctx.beginPath();
  ctx.moveTo(VIEW.w / 2 - 7, y + 2); ctx.lineTo(VIEW.w / 2 + 7, y + 2);
  ctx.lineTo(VIEW.w / 2, y + 12);
  ctx.closePath(); ctx.fill();
}

export function drawMinimap(ctx, state) {
  const size = 172, x = VIEW.w - size - 18, y = 70;
  panel(ctx, x, y, size, size, 16, "rgba(10,24,40,0.78)");
  const scale = size / 11500;
  const mx = (wx) => x + size / 2 + (wx - state.plane.x) * scale;
  const mz = (wz) => y + size / 2 - (wz - state.plane.z) * scale;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 3, y + 3, size - 6, size - 6, 13); ctx.clip();
  ctx.fillStyle = "#1d4e68";
  ctx.fillRect(x, y, size, size);
  for (const isle of islandList()) {
    ctx.fillStyle = isle.h > 200 ? "#7d8a6d" : "#5d9c52";
    ctx.beginPath();
    ctx.arc(mx(isle.x), mz(isle.z), Math.max(3, isle.r * scale), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = "#f4f6f8";
  ctx.fillRect(mx(WORLD.runway.x) - 1.5, mz(WORLD.runway.z) - 9, 3, 18);
  state.rings.forEach((ring, i) => {
    ctx.strokeStyle = ring.done ? "#78dc96" : i === state.nextRing ? "#ffd75e" : "#ff9650";
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(mx(ring.x), mz(ring.z), 5, 0, Math.PI * 2); ctx.stroke();
  });
  state.zones.forEach((zone) => {
    ctx.fillStyle = zone.done ? "#78dc96" : "#7ce7ff";
    ctx.beginPath(); ctx.arc(mx(zone.x), mz(zone.z), 4, 0, Math.PI * 2); ctx.fill();
  });
  // Pilot arrow.
  ctx.save();
  ctx.translate(x + size / 2, y + size / 2);
  ctx.rotate(state.plane.heading);
  ctx.fillStyle = "#fff3cf";
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(6, 8); ctx.lineTo(0, 4); ctx.lineTo(-6, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = "rgba(244,234,210,0.9)";
  ctx.font = "700 11px system-ui"; ctx.textAlign = "left";
  ctx.fillText("ARCHIPELAGO", x + 12, y + 18);
}

export function drawObjectiveCard(ctx, state) {
  const x = 18, y = 70, w = 322;
  panel(ctx, x, y, w, 118, 16);
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd75e";
  ctx.font = "800 15px system-ui";
  ctx.fillText(state.mission.name.toUpperCase(), x + 16, y + 27);
  ctx.fillStyle = "#f6efdc";
  ctx.font = "600 16px system-ui";
  wrapText(ctx, state.objectiveText, x + 16, y + 52, w - 96, 21, 2);
  ctx.fillStyle = "rgba(244,234,210,0.8)";
  ctx.font = "600 13px system-ui";
  const mins = Math.floor(state.elapsed / 60);
  const secs = Math.floor(state.elapsed % 60).toString().padStart(2, "0");
  ctx.fillText(`SCORE ${state.score}   TIME ${mins}:${secs}   COMBO ×${state.combo}`, x + 16, y + 104);
  if (state.objective) {
    const { rel, distance } = bearingTo(state.plane, state.objective.x, state.objective.z);
    const ax = x + w - 38, ay = y + 44;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel);
    ctx.fillStyle = "#ffd75e";
    ctx.beginPath();
    ctx.moveTo(0, -17); ctx.lineTo(9, 12); ctx.lineTo(0, 6); ctx.lineTo(-9, 12);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = "#f6efdc";
    ctx.font = "700 12px system-ui"; ctx.textAlign = "center";
    ctx.fillText(distance >= 1000 ? (distance / 1000).toFixed(1) + " km" : Math.round(distance) + " m", ax, ay + 34);
  }
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines) {
  const words = text.split(" ");
  let line = "", lines = 0;
  for (const word of words) {
    const test = line ? line + " " + word : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + lines * lineHeight);
      lines++; line = word;
      if (lines >= maxLines) return;
    } else line = test;
  }
  if (line && lines < maxLines) ctx.fillText(line, x, y + lines * lineHeight);
}

export function drawWarnings(ctx, state) {
  const p = state.plane;
  const notes = [];
  if (state.screen === "flying") {
    if (p.speed < 32 && !p.onGround) notes.push(["STALL — nose down, add power", "#ff6b5e"]);
    if (p.fuel < 16 && p.fuel > 0) notes.push(["LOW FUEL — head home", "#ffb36b"]);
    if (p.fuel <= 0) notes.push(["ENGINE OUT — glide her in", "#ff6b5e"]);
    if (p.damage > 55) notes.push(["AIRFRAME HURT — land gently", "#ffb36b"]);
    if (state.mission.sky === "storm") notes.push(["CROSSWIND GUSTS", "#7ce7ff"]);
  }
  notes.slice(0, 2).forEach(([text, colour], i) => {
    const w = 380, x = VIEW.w / 2 - w / 2, y = 66 + i * 38;
    panel(ctx, x, y, w, 32, 10, "rgba(40,12,10,0.72)");
    ctx.fillStyle = colour;
    ctx.font = "800 15px system-ui"; ctx.textAlign = "center";
    ctx.fillText(text, VIEW.w / 2, y + 21);
  });
  if (state.message && state.time < state.messageUntil) {
    ctx.fillStyle = "rgba(10,20,34,0.78)";
    const w = Math.min(720, ctx.measureText(state.message).width + 90);
    ctx.beginPath(); ctx.roundRect(VIEW.w / 2 - w / 2, 150, w, 46, 14); ctx.fill();
    ctx.fillStyle = "#fff3cf";
    ctx.font = "700 20px system-ui"; ctx.textAlign = "center";
    ctx.fillText(state.message, VIEW.w / 2, 180);
  }
}

export function drawTitle(ctx, state) {
  ctx.fillStyle = "rgba(8,16,28,0.42)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd75e";
  ctx.font = "800 21px system-ui";
  ctx.fillText("THE ARCHIPELAGO MAIL RUN", VIEW.w / 2, 92);
  ctx.fillStyle = "#fff8e6";
  ctx.font = "900 84px Georgia, serif";
  ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 18;
  ctx.fillText("Skyline Courier", VIEW.w / 2, 172);
  ctx.shadowBlur = 0;
  ctx.font = "600 19px system-ui";
  ctx.fillStyle = "#f0e4c8";
  ctx.fillText("Thread the rings, drop the mail, and bring her home through the weather.", VIEW.w / 2, 208);
  state.missions.forEach((mission, i) => {
    const w = 560, h = 74;
    const x = VIEW.w / 2 - w / 2, y = 238 + i * 86;
    const selected = i === state.selectedMission;
    panel(ctx, x, y, w, h, 16, selected ? "rgba(66,42,18,0.9)" : "rgba(10,20,34,0.78)");
    if (selected) {
      ctx.strokeStyle = "#ffd75e"; ctx.lineWidth = 2.4;
      ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.stroke();
    }
    ctx.textAlign = "left";
    ctx.fillStyle = selected ? "#ffd75e" : "#f6efdc";
    ctx.font = "800 20px system-ui";
    ctx.fillText(mission.name, x + 22, y + 30);
    ctx.fillStyle = "rgba(246,239,220,0.86)";
    ctx.font = "500 13.5px system-ui";
    wrapText(ctx, mission.brief, x + 22, y + 50, w - 44, 17, 2);
  });
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff3cf";
  ctx.font = "700 16px system-ui";
  ctx.fillText("Press 1–4 or click a sortie · Enter to take off · H for controls", VIEW.w / 2, 606);
  ctx.fillStyle = "rgba(246,239,220,0.8)";
  ctx.font = "600 14px system-ui";
  ctx.fillText("W/S throttle · Arrows or A/D pitch and bank · Q/E rudder · B brake · X drop crate · C camera", VIEW.w / 2, 634);
}

export function drawHelp(ctx) {
  panel(ctx, VIEW.w / 2 - 330, 96, 660, 520, 20, "rgba(8,16,28,0.92)");
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffd75e";
  ctx.font = "800 26px system-ui";
  ctx.fillText("Flying the courier", VIEW.w / 2 - 290, 148);
  const rows = [
    ["W / S", "Throttle up and down. Watch fuel: full power drinks it."],
    ["↑ ↓ or mouse", "Pitch. Climbing bleeds speed; dive to recover from a stall."],
    ["← → or A / D", "Bank. The turn follows the bank, so roll first, then wait."],
    ["Q / E", "Rudder nudge for lining up the strip in a crosswind."],
    ["B or Space", "Air brake in the air, wheel brake on the ground."],
    ["X", "Drop a mail crate. It drifts downwind under its parachute."],
    ["C", "Chase view or cockpit view with the full instrument panel."],
    ["P · R · M", "Pause, restart the sortie, mute the engine."],
    ["Landing", "Slow, wings level, gentle sink, on the centreline. Then brake to a stop."],
    ["Scoring", "Rings and centre hits, delivered crates, time under par, landing grade, fuel left."],
  ];
  rows.forEach(([key, text], i) => {
    const y = 192 + i * 40;
    ctx.fillStyle = "#7ce7ff";
    ctx.font = "800 16px system-ui";
    ctx.fillText(key, VIEW.w / 2 - 290, y);
    ctx.fillStyle = "#f6efdc";
    ctx.font = "500 15.5px system-ui";
    wrapText(ctx, text, VIEW.w / 2 - 130, y, 420, 19, 2);
  });
  ctx.fillStyle = "#fff3cf";
  ctx.font = "700 15px system-ui"; ctx.textAlign = "center";
  ctx.fillText("Press H or Esc to close", VIEW.w / 2, 592);
}

export function drawDebrief(ctx, state) {
  ctx.fillStyle = "rgba(8,16,28,0.45)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const w = 620, h = 470, x = VIEW.w / 2 - w / 2, y = 92;
  panel(ctx, x, y, w, h, 22, "rgba(12,22,38,0.94)");
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd75e";
  ctx.font = "800 19px system-ui";
  ctx.fillText(state.result.title.toUpperCase(), VIEW.w / 2, y + 52);
  ctx.fillStyle = "#fff8e6";
  ctx.font = "900 54px Georgia, serif";
  ctx.fillText(state.result.headline, VIEW.w / 2, y + 112);
  ctx.font = "600 17px system-ui";
  ctx.fillStyle = "#f0e4c8";
  wrapText(ctx, state.result.note, VIEW.w / 2 - 250, y + 148, 500, 23, 2);
  ctx.textAlign = "left";
  state.result.lines.forEach(([label, value], i) => {
    const ly = y + 212 + i * 34;
    ctx.fillStyle = "rgba(246,239,220,0.85)";
    ctx.font = "600 16px system-ui";
    ctx.fillText(label, x + 64, ly);
    ctx.fillStyle = "#fff3cf";
    ctx.font = "800 16px system-ui"; ctx.textAlign = "right";
    ctx.fillText(value, x + w - 64, ly);
    ctx.textAlign = "left";
  });
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffd75e";
  ctx.font = "800 17px system-ui";
  ctx.fillText("Enter: fly it again · Esc: sortie board", VIEW.w / 2, y + h - 30);
}

export function drawPaused(ctx) {
  ctx.fillStyle = "rgba(8,16,28,0.5)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.fillStyle = "#fff8e6";
  ctx.font = "900 54px Georgia, serif"; ctx.textAlign = "center";
  ctx.fillText("Paused", VIEW.w / 2, 330);
  ctx.font = "600 17px system-ui"; ctx.fillStyle = "#f0e4c8";
  ctx.fillText("P to resume · R to restart · Esc for the sortie board", VIEW.w / 2, 372);
}
