// Rendering: projected terrain mesh over a painted sky, rings, runway,
// landmarks, clouds, and the courier aeroplane in chase or cockpit view.

import { terrainHeight, islandList, LANDMARKS, WORLD } from "./world.js";

export const VIEW = { w: 1280, h: 720, focal: 760 };

function mix(hexA, hexB, t) {
  const a = parseInt(hexA.slice(1), 16), b = parseInt(hexB.slice(1), 16);
  const r = ((a >> 16) & 255) + (((b >> 16) & 255) - ((a >> 16) & 255)) * t;
  const g = ((a >> 8) & 255) + (((b >> 8) & 255) - ((a >> 8) & 255)) * t;
  const bl = (a & 255) + ((b & 255) - (a & 255)) * t;
  return `rgb(${r | 0},${g | 0},${bl | 0})`;
}

export function makeProjector(state) {
  const p = state.plane;
  const chase = state.camera === "chase";
  const back = chase ? 34 : 0;
  const cam = {
    x: p.x - Math.sin(p.heading) * back,
    y: p.y + (chase ? 11 : 2.4),
    z: p.z - Math.cos(p.heading) * back,
  };
  const sinH = Math.sin(p.heading), cosH = Math.cos(p.heading);
  const horizonY = VIEW.h * (chase ? 0.44 : 0.47) + p.pitch * VIEW.focal * 0.85;
  const rollVis = p.roll * (chase ? 0.5 : 0.82);
  const cosR = Math.cos(rollVis), sinR = Math.sin(rollVis);
  return function project(wx, wy, wz) {
    const dx = wx - cam.x, dz = wz - cam.z;
    const fwd = dx * sinH + dz * cosH;
    if (fwd < 6) return null;
    const right = dx * cosH - dz * sinH;
    let sx = VIEW.w / 2 + (right / fwd) * VIEW.focal;
    let sy = horizonY - ((wy - cam.y) / fwd) * VIEW.focal;
    const ox = sx - VIEW.w / 2, oy = sy - VIEW.h / 2;
    sx = VIEW.w / 2 + ox * cosR - oy * sinR;
    sy = VIEW.h / 2 + ox * sinR + oy * cosR;
    return { x: sx, y: sy, fwd, scale: VIEW.focal / fwd };
  };
}

function drawSky(ctx, state) {
  const sky = state.sky;
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW.h * 0.72);
  grad.addColorStop(0, sky.top);
  grad.addColorStop(0.55, sky.mid);
  grad.addColorStop(1, sky.horizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Sun disc and halo, placed by azimuth relative to heading.
  let rel = sky.sunAzimuth - state.plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  if (Math.abs(rel) < 1.25) {
    const sx = VIEW.w / 2 + Math.tan(rel) * VIEW.focal;
    const sy = VIEW.h * 0.44 - sky.sunHeight * VIEW.focal
      + state.plane.pitch * VIEW.focal * 0.85;
    const halo = ctx.createRadialGradient(sx, sy, 8, sx, sy, 260);
    halo.addColorStop(0, sky.sun);
    halo.addColorStop(0.18, sky.fog + "0.55)");
    halo.addColorStop(1, sky.fog + "0)");
    ctx.fillStyle = halo;
    ctx.fillRect(sx - 270, sy - 270, 540, 540);
    ctx.fillStyle = sky.sun;
    ctx.beginPath(); ctx.arc(sx, sy, 34, 0, Math.PI * 2); ctx.fill();
  }
  if (state.mission.sky === "storm") {
    ctx.fillStyle = "rgba(30,38,52,0.35)";
    for (let i = 0; i < 7; i++) {
      const cx = ((i * 263 + state.time * 14) % 1500) - 110;
      ctx.beginPath();
      ctx.ellipse(cx, 52 + (i % 3) * 34, 240, 44, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function terrainColour(h, slope, sky, sparkle) {
  let c;
  if (h < 1.5) c = mix(sky.seaDeep, sky.sea, Math.min(1, Math.max(0, (h + 26) / 30)) * 0.85 + sparkle * 0.08);
  else if (h < 5) c = "#e6cf9a";
  else if (h < 55) c = mix("#5d9c52", "#7fb45e", sparkle);
  else if (h < 130) c = mix("#3f7d49", "#5d9c52", sparkle);
  else if (h < 215) c = mix("#5c6e57", "#7d8a6d", sparkle);
  else if (h < 285) c = mix("#7a7268", "#9a9184", sparkle);
  else c = "#eef2f4";
  if (slope > 0.55 && h > 20) c = mix("#6b6259", "#8d8478", sparkle);
  return c;
}

function drawTerrain(ctx, state, project) {
  const p = state.plane;
  const sinH = Math.sin(p.heading), cosH = Math.cos(p.heading);
  const rows = [];
  for (let i = 0; i <= 52; i++) {
    const fwd = 24 * Math.pow(1.122, i);
    rows.push(fwd);
  }
  const cols = 54;
  const grid = [];
  for (let r = 0; r < rows.length; r++) {
    const fwd = rows[r];
    const halfWidth = fwd * 1.25 + 60;
    const rowPts = [];
    for (let c = 0; c <= cols; c++) {
      const right = -halfWidth + (2 * halfWidth * c) / cols;
      const wx = p.x + sinH * fwd + cosH * right;
      const wz = p.z + cosH * fwd - sinH * right;
      const h = terrainHeight(wx, wz);
      const wy = Math.max(h, 0);
      rowPts.push({ wx, wz, h, pt: project(wx, wy, wz) });
    }
    grid.push(rowPts);
  }
  for (let r = grid.length - 2; r >= 0; r--) {
    for (let c = 0; c < cols; c++) {
      const a = grid[r][c], b = grid[r][c + 1];
      const d = grid[r + 1][c + 1], e = grid[r + 1][c];
      if (!a.pt || !b.pt || !d.pt || !e.pt) continue;
      const hAvg = (a.h + b.h + d.h + e.h) / 4;
      const slope = Math.abs(b.h - a.h) / Math.max(1, rows[r] * 0.07);
      const sparkle = Math.abs(Math.sin(a.wx * 12.9898 + a.wz * 78.233)) % 1;
      ctx.fillStyle = terrainColour(hAvg, slope, state.sky, sparkle);
      ctx.beginPath();
      ctx.moveTo(a.pt.x, a.pt.y);
      ctx.lineTo(b.pt.x, b.pt.y);
      ctx.lineTo(d.pt.x, d.pt.y);
      ctx.lineTo(e.pt.x, e.pt.y);
      ctx.closePath();
      ctx.fill();
      const fogT = Math.min(0.82, rows[r] / 9500);
      if (fogT > 0.04) {
        ctx.fillStyle = state.sky.fog + fogT.toFixed(3) + ")";
        ctx.fill();
      }
    }
  }
}

function poly(ctx, pts, fill) {
  if (pts.some((q) => !q)) return;
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.fill();
}

function drawRunway(ctx, state, project) {
  const rw = WORLD.runway;
  const y = rw.elevation + 0.6;
  const hw = rw.width / 2, hl = rw.length / 2;
  const corners = [
    project(rw.x - hw, y, rw.z - hl), project(rw.x + hw, y, rw.z - hl),
    project(rw.x + hw, y, rw.z + hl), project(rw.x - hw, y, rw.z + hl),
  ];
  poly(ctx, corners, "#3d434c");
  // Threshold piano keys and centreline dashes.
  for (let i = -3; i <= 3; i++) {
    if (i === 0) continue;
    const x = rw.x + i * 5.4;
    poly(ctx, [
      project(x - 1.6, y + 0.1, rw.z - hl + 8), project(x + 1.6, y + 0.1, rw.z - hl + 8),
      project(x + 1.6, y + 0.1, rw.z - hl + 52), project(x - 1.6, y + 0.1, rw.z - hl + 52),
    ], "#f4f6f8");
  }
  for (let z = -hl + 80; z < hl - 40; z += 64) {
    poly(ctx, [
      project(rw.x - 1.4, y + 0.1, rw.z + z), project(rw.x + 1.4, y + 0.1, rw.z + z),
      project(rw.x + 1.4, y + 0.1, rw.z + z + 34), project(rw.x - 1.4, y + 0.1, rw.z + z + 34),
    ], "#ffd75e");
  }
  // Edge lights, lit amber.
  for (let z = -hl; z <= hl; z += 62) {
    for (const side of [-1, 1]) {
      const pt = project(rw.x + side * (hw + 3), y + 1.4, rw.z + z);
      if (!pt) continue;
      const r = Math.max(1.6, Math.min(6, pt.scale * 2.4));
      ctx.fillStyle = "rgba(255,190,80,0.35)";
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r * 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#ffcf7a";
      ctx.beginPath(); ctx.arc(pt.x, pt.y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  // Hangar, tower hut and windsock beside the strip.
  drawBuilding(ctx, project, rw.x - 95, rw.z - 60, 46, 15, 30, "#b8543f", "#7e3a2c");
  drawBuilding(ctx, project, rw.x + 88, rw.z + 130, 30, 11, 22, "#e8e0cc", "#8a4a38");
  const sockBase = project(rw.x + 52, y, rw.z - 150);
  const sockTop = project(rw.x + 52, y + 13, rw.z - 150);
  if (sockBase && sockTop) {
    ctx.strokeStyle = "#e8ecf0"; ctx.lineWidth = Math.max(1, sockBase.scale);
    ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
    const flap = Math.sin(state.time * 6) * 3 * sockTop.scale;
    ctx.fillStyle = "#ff7a3c";
    ctx.beginPath();
    ctx.moveTo(sockTop.x, sockTop.y);
    ctx.lineTo(sockTop.x + 26 * sockTop.scale, sockTop.y + 3 * sockTop.scale + flap);
    ctx.lineTo(sockTop.x, sockTop.y + 7 * sockTop.scale);
    ctx.closePath(); ctx.fill();
  }
}

function drawBuilding(ctx, project, x, z, w, h, d, wall, roof) {
  const base = terrainHeight(x, z);
  const y0 = Math.max(base, 8);
  const c = [
    project(x - w / 2, y0, z - d / 2), project(x + w / 2, y0, z - d / 2),
    project(x + w / 2, y0, z + d / 2), project(x - w / 2, y0, z + d / 2),
  ];
  const t = c.map((q, i) => q && project(
    x + (i === 1 || i === 2 ? w / 2 : -w / 2), y0 + h,
    z + (i >= 2 ? d / 2 : -d / 2)));
  poly(ctx, [c[0], c[1], t[1], t[0]], wall);
  poly(ctx, [c[1], c[2], t[2], t[1]], mix(wall.startsWith("#") ? wall : "#999999", "#000000", 0.18));
  poly(ctx, [t[0], t[1], t[2], t[3]], roof);
}

function drawTrees(ctx, state, project) {
  const p = state.plane;
  for (const isle of islandList()) {
    const dist = Math.hypot(isle.x - p.x, isle.z - p.z);
    if (dist > 2600 || isle.h < 30) continue;
    const count = dist < 1300 ? 60 : 26;
    for (let i = 0; i < count; i++) {
      const a = (Math.sin(i * 127.1 + isle.x) * 43758.5 % 1) * Math.PI * 2;
      const d = isle.r * (0.18 + (Math.abs(Math.sin(i * 311.7 + isle.z)) % 1) * 0.55);
      const tx = isle.x + Math.cos(a) * d, tz = isle.z + Math.sin(a) * d;
      const h = terrainHeight(tx, tz);
      if (h < 6 || h > 185) continue;
      const base = project(tx, h, tz);
      const top = project(tx, h + 17, tz);
      if (!base || !top || base.fwd > 2400) continue;
      const wdt = Math.max(1.5, base.scale * 7);
      ctx.fillStyle = i % 3 ? "#2e6b3e" : "#3c8549";
      ctx.beginPath();
      ctx.moveTo(base.x - wdt, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.lineTo(base.x + wdt, base.y);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawLandmarks(ctx, state, project) {
  for (const lm of LANDMARKS) {
    const baseH = Math.max(terrainHeight(lm.x, lm.z), 4);
    const base = project(lm.x, baseH, lm.z);
    if (!base || base.fwd > 5200) continue;
    const s = base.scale;
    if (lm.kind === "lighthouse") {
      const top = project(lm.x, baseH + 62, lm.z);
      if (!top) continue;
      const wdt = Math.max(2, s * 7);
      for (let i = 0; i < 4; i++) {
        const y1 = base.y + (top.y - base.y) * (i / 4);
        const y2 = base.y + (top.y - base.y) * ((i + 1) / 4);
        ctx.fillStyle = i % 2 ? "#f2ede2" : "#c94f3d";
        ctx.beginPath();
        ctx.moveTo(base.x - wdt * (1 - i * 0.1), y1);
        ctx.lineTo(base.x + wdt * (1 - i * 0.1), y1);
        ctx.lineTo(base.x + wdt * (0.9 - i * 0.1), y2);
        ctx.lineTo(base.x - wdt * (0.9 - i * 0.1), y2);
        ctx.closePath(); ctx.fill();
      }
      ctx.fillStyle = "#ffe9a8";
      ctx.beginPath(); ctx.arc(top.x, top.y - 4 * s, Math.max(2, s * 5), 0, Math.PI * 2); ctx.fill();
      const beamA = state.time * 0.55 + lm.x;
      ctx.fillStyle = "rgba(255,233,168,0.16)";
      ctx.beginPath();
      ctx.moveTo(top.x, top.y - 4 * s);
      ctx.lineTo(top.x + Math.cos(beamA) * 300 * s, top.y - 4 * s + Math.sin(beamA) * 46 * s);
      ctx.lineTo(top.x + Math.cos(beamA) * 300 * s, top.y + 26 * s + Math.sin(beamA) * 46 * s);
      ctx.closePath(); ctx.fill();
    } else if (lm.kind === "windmill") {
      const top = project(lm.x, baseH + 44, lm.z);
      if (!top) continue;
      ctx.fillStyle = "#e9e1cf";
      ctx.beginPath();
      ctx.moveTo(base.x - 8 * s, base.y); ctx.lineTo(top.x - 4 * s, top.y);
      ctx.lineTo(top.x + 4 * s, top.y); ctx.lineTo(base.x + 8 * s, base.y);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = "#f6f1e2"; ctx.lineWidth = Math.max(1.4, s * 2.2);
      for (let i = 0; i < 4; i++) {
        const a = state.time * 1.4 + i * Math.PI / 2 + lm.x;
        ctx.beginPath();
        ctx.moveTo(top.x, top.y);
        ctx.lineTo(top.x + Math.cos(a) * 30 * s, top.y + Math.sin(a) * 30 * s);
        ctx.stroke();
      }
    } else {
      const top = project(lm.x, baseH + 52, lm.z);
      if (!top) continue;
      ctx.strokeStyle = "#5a4632"; ctx.lineWidth = Math.max(1.6, s * 3);
      ctx.beginPath(); ctx.moveTo(base.x, base.y); ctx.lineTo(top.x, top.y); ctx.stroke();
      ctx.fillStyle = "#ffd75e";
      ctx.beginPath(); ctx.arc(top.x, top.y, Math.max(2, s * 4.5), 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawBoatsAndCrates(ctx, state, project) {
  for (const boat of state.boats) {
    const pt = project(boat.x, 2, boat.z);
    if (!pt || pt.fwd > 3600) continue;
    const s = pt.scale;
    ctx.fillStyle = "rgba(255,255,255,0.5)";
    ctx.beginPath(); ctx.ellipse(pt.x, pt.y + 2 * s, 30 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "#8a4a38";
    ctx.beginPath();
    ctx.moveTo(pt.x - 22 * s, pt.y); ctx.lineTo(pt.x + 22 * s, pt.y);
    ctx.lineTo(pt.x + 14 * s, pt.y - 7 * s); ctx.lineTo(pt.x - 14 * s, pt.y - 7 * s);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#f6f1e2";
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y - 34 * s); ctx.lineTo(pt.x, pt.y - 7 * s);
    ctx.lineTo(pt.x + 16 * s, pt.y - 7 * s);
    ctx.closePath(); ctx.fill();
  }
  for (const crate of state.crates) {
    const pt = project(crate.x, crate.y, crate.z);
    if (!pt) continue;
    const s = pt.scale;
    ctx.strokeStyle = "rgba(255,255,255,0.85)"; ctx.lineWidth = Math.max(1, s);
    ctx.beginPath();
    ctx.moveTo(pt.x - 14 * s, pt.y - 16 * s); ctx.lineTo(pt.x, pt.y);
    ctx.lineTo(pt.x + 14 * s, pt.y - 16 * s);
    ctx.stroke();
    ctx.fillStyle = "#ff8c42";
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y - 17 * s, 16 * s, 7 * s, 0, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#a9743f";
    ctx.fillRect(pt.x - 5 * s, pt.y, 10 * s, 9 * s);
  }
}

function drawRings(ctx, state, project) {
  state.rings.forEach((ring, idx) => {
    const centre = project(ring.x, ring.y, ring.z);
    if (!centre || centre.fwd > 6000) return;
    const isNext = idx === state.nextRing;
    const pts = [];
    for (let i = 0; i <= 40; i++) {
      const a = (i / 40) * Math.PI * 2;
      // Ring faces the approaching pilot: circle in the plane across the route.
      const next = state.rings[Math.min(idx + 1, state.rings.length - 1)];
      const prev = state.rings[Math.max(idx - 1, 0)];
      let dx = next.x - prev.x, dz = next.z - prev.z;
      const len = Math.hypot(dx, dz) || 1; dx /= len; dz /= len;
      const px = ring.x + (-dz) * Math.cos(a) * ring.r;
      const pz = ring.z + dx * Math.cos(a) * ring.r;
      const py = ring.y + Math.sin(a) * ring.r;
      pts.push(project(px, py, pz));
    }
    if (pts.some((q) => !q)) return;
    const pulse = isNext ? 1 + Math.sin(state.time * 5) * 0.12 : 1;
    ctx.lineWidth = Math.max(2, centre.scale * 5.5 * pulse);
    ctx.strokeStyle = ring.done ? "rgba(120,220,150,0.5)"
      : isNext ? "#ffd75e" : "rgba(255,150,80,0.75)";
    ctx.shadowColor = isNext ? "#ffb84d" : "transparent";
    ctx.shadowBlur = isNext ? 18 : 0;
    ctx.beginPath();
    pts.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
    ctx.stroke();
    ctx.shadowBlur = 0;
    if (isNext) {
      ctx.fillStyle = "#fff3cf";
      ctx.font = `700 ${Math.max(13, Math.min(30, centre.scale * 26))}px system-ui`;
      ctx.textAlign = "center";
      ctx.fillText(String(idx + 1), centre.x, centre.y + 8);
    }
  });
}

function drawDropZones(ctx, state, project) {
  state.zones.forEach((zone, idx) => {
    const y = Math.max(terrainHeight(zone.x, zone.z), 2) + 2;
    const pts = [];
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      pts.push(project(zone.x + Math.cos(a) * zone.r, y, zone.z + Math.sin(a) * zone.r));
    }
    if (pts.some((q) => !q)) return;
    const isNext = idx === state.nextZone;
    ctx.lineWidth = isNext ? 5 : 3;
    ctx.strokeStyle = zone.done ? "rgba(120,220,150,0.6)" : isNext ? "#7ce7ff" : "rgba(124,231,255,0.45)";
    ctx.beginPath();
    pts.forEach((q, i) => i ? ctx.lineTo(q.x, q.y) : ctx.moveTo(q.x, q.y));
    ctx.stroke();
    // Village rooftops inside the circle.
    for (let i = 0; i < 7; i++) {
      const hx = zone.x + Math.sin(i * 2.4 + idx) * zone.r * 0.45;
      const hz = zone.z + Math.cos(i * 1.9 + idx) * zone.r * 0.45;
      drawBuilding(ctx, project, hx, hz, 20, 9, 15, "#e8e0cc", i % 2 ? "#b8543f" : "#7e5a3a");
    }
  });
}

function drawClouds(ctx, state, project, behind) {
  const sorted = [...state.clouds].sort((a, b) =>
    Math.hypot(b.x - state.plane.x, b.z - state.plane.z)
    - Math.hypot(a.x - state.plane.x, a.z - state.plane.z));
  for (const cloud of sorted) {
    const pt = project(cloud.x, cloud.y, cloud.z);
    if (!pt || pt.fwd > 9000) continue;
    const near = pt.fwd < 700;
    if (behind === near) continue;
    const w = cloud.w * pt.scale;
    if (w < 14) continue;
    const alpha = state.mission.sky === "storm" ? 0.42 : 0.66;
    for (let i = 0; i < cloud.puff; i++) {
      const off = (i / (cloud.puff - 1) - 0.5) * w * 0.8;
      const r = w * (0.16 + 0.1 * Math.sin(i * 2.1 + cloud.shade * 9) ** 2);
      ctx.fillStyle = state.mission.sky === "storm"
        ? `rgba(120,132,150,${alpha})` : `rgba(255,250,240,${alpha})`;
      ctx.beginPath();
      ctx.ellipse(pt.x + off, pt.y - r * 0.32, r, r * 0.68, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = state.mission.sky === "storm"
      ? "rgba(90,102,122,0.45)" : "rgba(255,214,170,0.5)";
    ctx.beginPath();
    ctx.ellipse(pt.x, pt.y + w * 0.045, w * 0.46, w * 0.075, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawObjectiveBeacon(ctx, state, project) {
  const obj = state.objective;
  if (!obj) return;
  const base = project(obj.x, Math.max(obj.y ?? 0, 0), obj.z);
  const top = project(obj.x, (obj.y ?? 0) + 520, obj.z);
  if (!base || !top || base.fwd > 8000) return;
  const grad = ctx.createLinearGradient(0, top.y, 0, base.y);
  grad.addColorStop(0, "rgba(255,215,94,0)");
  grad.addColorStop(1, "rgba(255,215,94,0.22)");
  ctx.fillStyle = grad;
  const w = Math.max(2, base.scale * 5);
  ctx.fillRect(base.x - w / 2, top.y, w, base.y - top.y);
}

export function drawAircraft(ctx, state) {
  const p = state.plane;
  const cx = VIEW.w / 2 - p.roll * 46;
  const cy = VIEW.h * 0.635 + Math.sin(state.time * 2.1) * 2.5 - p.pitch * 60;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(p.roll * 0.62);
  const s = 1.06;
  ctx.scale(s, s);
  // Shadowless chase view: wings first, then fuselage, tail and floats.
  const wingGrad = ctx.createLinearGradient(-260, 0, 260, 0);
  wingGrad.addColorStop(0, "#c94f3d");
  wingGrad.addColorStop(0.5, "#f2e7cf");
  wingGrad.addColorStop(1, "#c94f3d");
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-268, 26); ctx.lineTo(-58, -6); ctx.lineTo(58, -6); ctx.lineTo(268, 26);
  ctx.lineTo(258, 44); ctx.lineTo(60, 16); ctx.lineTo(-60, 16); ctx.lineTo(-258, 44);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#a83e2e";
  ctx.fillRect(-268, 24, 34, 18); ctx.fillRect(234, 24, 34, 18);
  // Ailerons and wing struts.
  ctx.strokeStyle = "rgba(90,40,30,0.55)"; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-190, 34); ctx.lineTo(-70, 12);
  ctx.moveTo(190, 34); ctx.lineTo(70, 12);
  ctx.stroke();
  // Tailplane and fin with courier stripe.
  ctx.fillStyle = "#e8dcc0";
  ctx.beginPath();
  ctx.moveTo(-92, 66); ctx.lineTo(0, 52); ctx.lineTo(92, 66);
  ctx.lineTo(86, 78); ctx.lineTo(0, 66); ctx.lineTo(-86, 78);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#c94f3d";
  ctx.beginPath();
  ctx.moveTo(-7, 66); ctx.lineTo(0, 6); ctx.lineTo(13, 14); ctx.lineTo(9, 66);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "#ffd75e";
  ctx.beginPath(); ctx.arc(3, 34, 6, 0, Math.PI * 2); ctx.fill();
  // Fuselage body tapering to the nose, seen from behind and above.
  const bodyGrad = ctx.createLinearGradient(-46, 0, 46, 0);
  bodyGrad.addColorStop(0, "#b84a38");
  bodyGrad.addColorStop(0.42, "#f6ecd4");
  bodyGrad.addColorStop(0.62, "#fff8e6");
  bodyGrad.addColorStop(1, "#a83e2e");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.bezierCurveTo(40, -58, 50, -18, 44, 22);
  ctx.bezierCurveTo(38, 58, 18, 76, 0, 78);
  ctx.bezierCurveTo(-18, 76, -38, 58, -44, 22);
  ctx.bezierCurveTo(-50, -18, -40, -58, 0, -64);
  ctx.closePath(); ctx.fill();
  // Canopy glass with sky reflection.
  const glass = ctx.createLinearGradient(-24, -52, 24, -6);
  glass.addColorStop(0, "#bfe6f5"); glass.addColorStop(0.55, "#4d7fa8"); glass.addColorStop(1, "#274b68");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -54);
  ctx.bezierCurveTo(24, -50, 30, -28, 24, -8);
  ctx.bezierCurveTo(12, 2, -12, 2, -24, -8);
  ctx.bezierCurveTo(-30, -28, -24, -50, 0, -54);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  ctx.beginPath(); ctx.ellipse(-9, -38, 6, 13, 0.35, 0, Math.PI * 2); ctx.fill();
  // Mail sacks strapped behind the canopy.
  ctx.fillStyle = "#8a6a42";
  ctx.beginPath(); ctx.ellipse(-18, 34, 13, 9, 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.ellipse(17, 36, 12, 8, -0.3, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "#5f4729"; ctx.lineWidth = 2.4;
  ctx.beginPath(); ctx.moveTo(-30, 28); ctx.lineTo(29, 42); ctx.stroke();
  // Floats on struts.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = "#6b4a34"; ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(side * 30, 34); ctx.lineTo(side * 62, 66);
    ctx.moveTo(side * 18, 52); ctx.lineTo(side * 62, 66);
    ctx.stroke();
    const floatGrad = ctx.createLinearGradient(side * 40, 0, side * 86, 0);
    floatGrad.addColorStop(0, "#8c3a2c"); floatGrad.addColorStop(0.5, "#e0d2ae"); floatGrad.addColorStop(1, "#8c3a2c");
    ctx.fillStyle = floatGrad;
    ctx.beginPath();
    ctx.ellipse(side * 64, 76, 17, 34, side * 0.12, 0, Math.PI * 2);
    ctx.fill();
  }
  // Propeller disc at the nose, blurred by speed.
  ctx.save();
  ctx.translate(0, -66);
  ctx.fillStyle = "rgba(240,240,235,0.16)";
  ctx.beginPath(); ctx.ellipse(0, 0, 74, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = "rgba(60,50,45,0.75)"; ctx.lineWidth = 5;
  for (let i = 0; i < 2; i++) {
    const a = p.propAngle + i * Math.PI / 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -70, Math.sin(a) * -13);
    ctx.lineTo(Math.cos(a) * 70, Math.sin(a) * 13);
    ctx.stroke();
  }
  ctx.fillStyle = "#ffd75e";
  ctx.beginPath(); ctx.arc(0, 0, 7, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Navigation lights.
  ctx.fillStyle = "#ff4d4d";
  ctx.beginPath(); ctx.arc(-262, 34, 5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#4dff88";
  ctx.beginPath(); ctx.arc(262, 34, 5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawRain(ctx, state) {
  if (state.mission.sky !== "storm") return;
  ctx.strokeStyle = "rgba(210,225,240,0.4)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let i = 0; i < 130; i++) {
    const x = (i * 173 + state.time * 620) % VIEW.w;
    const y = (i * 97 + state.time * 980) % VIEW.h;
    ctx.moveTo(x, y);
    ctx.lineTo(x - 7, y + 22);
  }
  ctx.stroke();
}

export function renderScene(ctx, state) {
  const project = makeProjector(state);
  drawSky(ctx, state);
  drawClouds(ctx, state, project, true);
  drawTerrain(ctx, state, project);
  drawRunway(ctx, state, project);
  if (state.mission.goal === "cargo") drawDropZones(ctx, state, project);
  drawTrees(ctx, state, project);
  drawLandmarks(ctx, state, project);
  drawBoatsAndCrates(ctx, state, project);
  drawObjectiveBeacon(ctx, state, project);
  if (state.mission.goal === "rings") drawRings(ctx, state, project);
  if (state.camera === "chase") drawAircraft(ctx, state);
  drawClouds(ctx, state, project, false);
  drawRain(ctx, state);
}
