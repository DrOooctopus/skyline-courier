// Sorties for the archipelago mail run. Each mission changes the goal,
// the light, the wind and what a good landing is worth.

export const MISSIONS = [
  {
    id: "rings",
    name: "1 · Dawn Ring Run",
    brief: "Thread all 8 courier rings over the isles, then land back at Postmaster Field. Centre hits build your combo.",
    sky: "dawn",
    wind: 2.5,
    gust: 0.4,
    fuel: 100,
    par: 210,
    start: { x: 0, y: 170, z: 180, heading: 0, speed: 58 },
    goal: "rings",
  },
  {
    id: "cargo",
    name: "2 · Cargo Drop",
    brief: "Carry mail crates to 4 island villages. Press X to drop; the parachute drifts with the wind, so lead your target.",
    sky: "noon",
    wind: 6,
    gust: 1.2,
    fuel: 82,
    par: 300,
    start: { x: 0, y: 260, z: 120, heading: 0, speed: 62 },
    goal: "cargo",
  },
  {
    id: "storm",
    name: "3 · Storm Landing",
    brief: "Dusk, rain squalls and a crosswind. No rings, no cargo: just bring her home and stop on the strip, gently.",
    sky: "storm",
    wind: 13,
    gust: 5.5,
    fuel: 64,
    par: 150,
    start: { x: -1500, y: 420, z: -2600, heading: 0.5, speed: 66 },
    goal: "land",
  },
  {
    id: "free",
    name: "4 · Free Flight",
    brief: "The whole archipelago, golden hour, no clock. Land anywhere flat, chase the lighthouse beam, learn the aeroplane.",
    sky: "golden",
    wind: 3.5,
    gust: 0.8,
    fuel: 100,
    par: 0,
    start: { x: 0, y: 210, z: 160, heading: 0, speed: 60 },
    goal: "free",
  },
];

export const SKIES = {
  dawn: {
    top: "#2c4a7c", mid: "#7fa8cf", horizon: "#f7c98b", sun: "#ffd9a0",
    sunAzimuth: 0.55, sunHeight: 0.16, sea: "#2e6f8e", seaDeep: "#1d4e68",
    fog: "rgba(247,201,139,", ambient: 0.92,
  },
  noon: {
    top: "#2f6fb8", mid: "#79b6e2", horizon: "#d9eef7", sun: "#fff6d8",
    sunAzimuth: 0.9, sunHeight: 0.62, sea: "#2a7fa5", seaDeep: "#1a5a7c",
    fog: "rgba(217,238,247,", ambient: 1.05,
  },
  golden: {
    top: "#3a4a86", mid: "#c97e63", horizon: "#ffb36b", sun: "#ffcf87",
    sunAzimuth: -0.7, sunHeight: 0.1, sea: "#3a6a8c", seaDeep: "#274b68",
    fog: "rgba(255,179,107,", ambient: 0.88,
  },
  storm: {
    top: "#232c3d", mid: "#46536b", horizon: "#8d97a8", sun: "#cfd6e2",
    sunAzimuth: 0.3, sunHeight: 0.34, sea: "#33566b", seaDeep: "#213d4f",
    fog: "rgba(141,151,168,", ambient: 0.72,
  },
};

export function gradeLanding(sinkRate, speedKnots, centreOffset, headingErrorDeg) {
  let score = 1000;
  score -= Math.max(0, sinkRate - 1.2) * 130;
  score -= Math.max(0, speedKnots - 62) * 9;
  score -= Math.abs(centreOffset) * 7;
  score -= Math.abs(headingErrorDeg) * 11;
  score = Math.max(60, Math.round(score));
  const word = score >= 880 ? "Butter" : score >= 720 ? "Smooth"
    : score >= 540 ? "Firm" : score >= 340 ? "Heavy" : "Arrival, of a sort";
  return { score, word };
}

export function rankFor(score, mission) {
  if (mission.goal === "free") return "Wanderer";
  if (score >= 5200) return "Postmaster General";
  if (score >= 4000) return "Senior Courier";
  if (score >= 2800) return "Courier";
  if (score >= 1600) return "Apprentice";
  return "Ground crew (for now)";
}
