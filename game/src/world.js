// The archipelago: islands, sea, runway, rings, drop zones and landmarks.
// Everything is a pure function of position so the world is identical every run.

export const WORLD = {
  seaLevel: 0,
  runway: { x: 0, z: 0, heading: 0, length: 620, width: 46, elevation: 14 },
  homeIsland: { x: 0, z: 60, radius: 520, peak: 15 },
};

const ISLANDS = [
  { x: 0, z: 60, r: 520, h: 15, name: "Postmaster Isle" },
  { x: -1500, z: 2100, r: 780, h: 210, name: "Kiteback Ridge" },
  { x: 1650, z: 2600, r: 900, h: 300, name: "Ember Peak" },
  { x: -400, z: 4300, r: 1050, h: 170, name: "Ternwater" },
  { x: 2300, z: 5200, r: 820, h: 260, name: "Saltspire" },
  { x: -2600, z: 5600, r: 950, h: 340, name: "Gale Crown" },
  { x: 300, z: 7200, r: 1200, h: 190, name: "Far Lantern" },
  { x: -1900, z: -1600, r: 700, h: 150, name: "Moth Cove" },
  { x: 2100, z: -1900, r: 760, h: 230, name: "Copper Bluff" },
  { x: 4200, z: 1800, r: 900, h: 280, name: "Vigil Rock" },
  { x: -4400, z: 2400, r: 980, h: 310, name: "Widow's Tooth" },
  { x: 900, z: -3800, r: 860, h: 160, name: "Lowmarket" },
];

function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

function smoothNoise(x, z) {
  const xi = Math.floor(x), zi = Math.floor(z);
  const xf = x - xi, zf = z - zi;
  const u = xf * xf * (3 - 2 * xf), v = zf * zf * (3 - 2 * zf);
  const a = hash2(xi, zi), b = hash2(xi + 1, zi);
  const c = hash2(xi, zi + 1), d = hash2(xi + 1, zi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

export function terrainHeight(x, z) {
  let h = -26;
  for (const isle of ISLANDS) {
    const dx = x - isle.x, dz = z - isle.z;
    const d2 = dx * dx + dz * dz;
    const r2 = isle.r * isle.r;
    if (d2 > r2 * 2.6) continue;
    const fall = Math.exp(-d2 / (r2 * 0.52));
    let local = isle.h * fall;
    if (isle.h > 40) {
      const ridge = smoothNoise(x / 340 + isle.x, z / 340) * 0.55
        + smoothNoise(x / 120, z / 120 + isle.z) * 0.28;
      local *= 0.55 + ridge;
      local += Math.max(0, fall - 0.55) * isle.h * 0.35;
    }
    h = Math.max(h, local - 8);
  }
  // Flatten the home field so the runway sits on honest ground.
  const rw = WORLD.runway;
  const along = Math.abs(z - rw.z), across = Math.abs(x - rw.x);
  if (along < rw.length * 0.72 && across < 190) {
    const t = Math.min(1, Math.max(0, (190 - across) / 130));
    const s = Math.min(1, Math.max(0, (rw.length * 0.72 - along) / 180));
    const k = Math.min(t, s);
    h = h * (1 - k) + rw.elevation * k;
  }
  return h;
}

export function islandList() { return ISLANDS; }

export function makeRings() {
  return [
    { x: 0, y: 150, z: 950, r: 62, done: false },
    { x: -520, y: 230, z: 1750, r: 58, done: false },
    { x: -1180, y: 330, z: 2550, r: 56, done: false },
    { x: -350, y: 280, z: 3450, r: 54, done: false },
    { x: 760, y: 360, z: 4200, r: 52, done: false },
    { x: 1780, y: 430, z: 4950, r: 50, done: false },
    { x: 900, y: 320, z: 5900, r: 50, done: false },
    { x: -120, y: 240, z: 6650, r: 48, done: false },
  ];
}

export function makeDropZones() {
  return [
    { x: -1420, z: 2050, r: 150, name: "Kiteback village", done: false },
    { x: 1720, z: 2520, r: 150, name: "Ember mine camp", done: false },
    { x: -380, z: 4380, r: 160, name: "Ternwater docks", done: false },
    { x: 320, z: 7150, r: 170, name: "Far Lantern light", done: false },
  ];
}

export const LANDMARKS = [
  { kind: "lighthouse", x: 430, z: 520, name: "Postmaster Light" },
  { kind: "windmill", x: -1180, z: 1880, name: "Kiteback mill" },
  { kind: "windmill", x: 1420, z: 2380, name: "Ember mill" },
  { kind: "tower", x: -260, z: 4520, name: "Ternwater tower" },
  { kind: "lighthouse", x: 470, z: 7420, name: "Far Lantern" },
  { kind: "tower", x: 2050, z: 5350, name: "Saltspire beacon" },
];

export function makeClouds(seed = 7) {
  const clouds = [];
  let s = seed * 2654435761 % 4294967296;
  const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  for (let i = 0; i < 90; i++) {
    clouds.push({
      x: (rnd() - 0.5) * 13000,
      y: 520 + rnd() * 420,
      z: rnd() * 11000 - 2500,
      w: 260 + rnd() * 520,
      puff: 4 + Math.floor(rnd() * 4),
      shade: rnd(),
    });
  }
  return clouds;
}

export function makeBoats() {
  return [
    { x: -900, z: 1300, heading: 0.7, speed: 7 },
    { x: 1100, z: 3600, heading: -0.4, speed: 6 },
    { x: -2100, z: 4700, heading: 1.2, speed: 8 },
    { x: 2600, z: 900, heading: 2.6, speed: 5 },
    { x: 500, z: 6300, heading: -1.1, speed: 7 },
  ];
}

export function treeSpotsAround(x, z, radius, count) {
  const spots = [];
  for (let i = 0; i < count; i++) {
    const a = hash2(Math.floor(x / 90) + i * 13, Math.floor(z / 90) - i * 7) * Math.PI * 2;
    const d = radius * (0.25 + hash2(i * 31, Math.floor(x)) * 0.75);
    const tx = x + Math.cos(a) * d, tz = z + Math.sin(a) * d;
    const h = terrainHeight(tx, tz);
    if (h > 6 && h < 190) spots.push({ x: tx, z: tz, h, s: 0.7 + hash2(tx, tz) * 0.9 });
  }
  return spots;
}
