// Flight model: throttle, pitch, banked turns, stall, fuel, damage, landing.
// Units are metres and metres per second; the HUD converts for the pilot.

import { terrainHeight, WORLD } from "./world.js";

export const LIMITS = {
  stallSpeed: 26,
  maxSpeed: 118,
  ceiling: 1500,
  gearSpeed: 34,
};

export function newPlane(start) {
  return {
    x: start.x, y: start.y, z: start.z,
    heading: start.heading, pitch: 0.02, roll: 0,
    speed: start.speed, throttle: 0.62,
    vy: 0, onGround: false, crashed: false,
    fuel: 100, damage: 0, propAngle: 0,
  };
}

export function stepFlight(plane, input, dt, weather, time) {
  const p = plane;
  if (p.crashed) return { event: null };

  // Throttle and engine.
  if (input.throttleUp) p.throttle = Math.min(1, p.throttle + dt * 0.55);
  if (input.throttleDown) p.throttle = Math.max(0, p.throttle - dt * 0.55);
  const engineAlive = p.fuel > 0;
  const thrust = engineAlive ? p.throttle * 15.5 : 0;
  p.fuel = Math.max(0, p.fuel - dt * (0.09 + p.throttle * 0.32));
  p.propAngle += dt * (engineAlive ? 14 + p.throttle * 46 : 3);

  // Attitude. Authority fades as the wing approaches the stall.
  const authority = Math.min(1, Math.max(0.25, p.speed / 52));
  const pitchRate = 0.62 * authority;
  const rollRate = 1.5 * authority;
  if (input.pitchUp) p.pitch += pitchRate * dt;
  if (input.pitchDown) p.pitch -= pitchRate * dt;
  if (input.rollLeft) p.roll -= rollRate * dt;
  if (input.rollRight) p.roll += rollRate * dt;
  if (!input.rollLeft && !input.rollRight) p.roll -= p.roll * Math.min(1, dt * 1.7);
  if (input.mouseSteer) {
    p.roll += (input.mouseX * 0.85 - p.roll) * Math.min(1, dt * 3.2);
    p.pitch += (-input.mouseY * 0.34 - p.pitch) * Math.min(1, dt * 2.6);
  }
  p.pitch = Math.max(-0.62, Math.min(0.58, p.pitch));
  p.roll = Math.max(-1.15, Math.min(1.15, p.roll));

  // Banked turn, rudder nudge, coordinated-ish.
  const turn = Math.tan(p.roll) * 9.81 / Math.max(24, p.speed);
  p.heading += turn * dt;
  if (input.rudderLeft) p.heading -= 0.16 * dt;
  if (input.rudderRight) p.heading += 0.16 * dt;

  // Energy: thrust against drag, gravity along the flight path.
  const drag = 0.0016 * p.speed * p.speed + (input.brake ? 7.5 : 0)
    + Math.abs(p.roll) * 1.1;
  const gravityAlongPath = -Math.sin(p.pitch) * 9.81;
  p.speed += (thrust - drag + gravityAlongPath) * dt;
  p.speed = Math.max(0, Math.min(LIMITS.maxSpeed, p.speed));

  // Vertical speed from pitch, lift margin and stall sink.
  const liftMargin = Math.min(1.25, (p.speed / 46) ** 2);
  let climb = Math.sin(p.pitch) * p.speed * Math.min(1, liftMargin);
  if (p.speed < LIMITS.stallSpeed + 6 && !p.onGround) {
    climb -= (LIMITS.stallSpeed + 6 - p.speed) * 0.85;
    p.pitch -= dt * 0.35;
  }
  p.vy += (climb - p.vy) * Math.min(1, dt * 2.4);

  // Wind and gusts push the airframe over the ground.
  const gust = Math.sin(time * 0.9) * weather.gust + Math.sin(time * 2.7) * weather.gust * 0.4;
  const windX = Math.sin(weather.windFrom) * (weather.wind + gust);
  const windZ = Math.cos(weather.windFrom) * (weather.wind + gust);
  const vx = Math.sin(p.heading) * p.speed * Math.cos(p.pitch) + windX * 0.55;
  const vz = Math.cos(p.heading) * p.speed * Math.cos(p.pitch) + windZ * 0.55;

  if (p.onGround) {
    p.vy = 0;
    p.pitch += (0.015 - p.pitch) * Math.min(1, dt * 4);
    p.roll -= p.roll * Math.min(1, dt * 5);
    if (input.brake) p.speed = Math.max(0, p.speed - dt * 13);
    if (p.speed > 40 && input.pitchUp) p.onGround = false;
  }

  p.x += vx * dt;
  p.z += vz * dt;
  p.y += p.vy * dt;
  p.y = Math.min(LIMITS.ceiling, p.y);

  // Ground contact: runway, field, hillside or sea.
  const ground = terrainHeight(p.x, p.z);
  const floor = Math.max(ground, 0) + 2.2;
  let event = null;
  if (p.y <= floor) {
    const sink = -p.vy;
    const onRunway = isOnRunway(p.x, p.z);
    const gentle = sink < 4.6 && Math.abs(p.roll) < 0.34;
    if (gentle && (onRunway || ground > 3)) {
      if (!p.onGround) event = { kind: "touchdown", sink, onRunway, speed: p.speed };
      p.onGround = true;
      p.y = floor;
      p.vy = 0;
      if (sink > 2.6) p.damage = Math.min(100, p.damage + (sink - 2.6) * 9);
    } else {
      p.crashed = true;
      p.y = floor;
      event = { kind: "crash", sink, onRunway, inSea: ground <= 0 };
    }
  } else if (p.y > floor + 3) {
    p.onGround = false;
  }
  if (p.damage >= 100 && !p.crashed) {
    p.crashed = true;
    event = { kind: "crash", sink: 0, onRunway: false, inSea: false, broke: true };
  }
  return { event };
}

export function isOnRunway(x, z) {
  const rw = WORLD.runway;
  return Math.abs(x - rw.x) < rw.width / 2 + 4
    && Math.abs(z - rw.z) < rw.length / 2 + 10;
}

export function headingDegrees(plane) {
  let deg = (plane.heading * 180 / Math.PI) % 360;
  if (deg < 0) deg += 360;
  return deg;
}

export function knots(plane) { return plane.speed * 1.94384; }
export function feet(metres) { return metres * 3.28084; }

export function bearingTo(plane, tx, tz) {
  const dx = tx - plane.x, dz = tz - plane.z;
  let rel = Math.atan2(dx, dz) - plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  return { rel, distance: Math.hypot(dx, dz) };
}
