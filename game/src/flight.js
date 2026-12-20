// Sunfall Skies — arcade flight model and mission rules. Forgiving handling
// (gentle auto-level, mushing stall) but real energy: climb bleeds speed,
// dives build it. Ground roll, rotation, landing judgement, ring/combo
// scoring, balloon near-misses, fuel, hull, thermal. update() returns
// events; main.js turns them into banners and sound.

import { PLANE, RUNWAY, WORLD } from './config.js';
import { terrainHeight, onRunway } from './world.js';
import { clamp, damp, angleDelta, DEG } from './rng.js';

const GEAR = 2.35; // fuselage origin height above the ground when parked

export function createFlight(mission, rings, balloons) {
  const s = {
    mission, rings, balloons,
    pos: { x: RUNWAY.x, y: RUNWAY.plateau + GEAR, z: RUNWAY.startZ },
    heading: 0, pitch: 0, roll: 0, speed: 0, vy: 0,
    throttle: 0, fuel: 1, hull: 1,
    airborne: false, stall: false, buffet: 0, thermal: false,
    score: 0, combo: 0, bestCombo: 0, ringsHit: 0, centres: 0, nearMisses: 0,
    ringIndex: 0, timeLeft: mission.timeLimit, elapsed: 0,
    phase: 'flying',           // flying | done
    result: null,              // {success, reason, landing}
    landing: null,             // greaser | firm | heavy | rough
    warnedBounds: false, thermalTold: false,
    prev: { x: 0, y: 0, z: 0 },
  };
  s.prev = { ...s.pos };

  function finish(success, reason) {
    if (s.phase === 'done') return;
    s.phase = 'done';
    s.result = { success, reason, landing: s.landing };
  }

  function damage(amount, events, why) {
    s.hull = clamp(s.hull - amount, 0, 1);
    events.push({ type: 'damage', amount, why });
    if (s.hull <= 0) { events.push({ type: 'crash', why }); finish(false, 'The airframe gave up.'); }
  }

  function touchdown(events) {
    const groundY = terrainHeight(s.pos.x, s.pos.z);
    const overWater = groundY < 0.6;
    const sink = -s.vy;
    if (overWater) {
      events.push({ type: 'crash', why: 'splash' });
      finish(false, 'You ditched in the sound. The fish send their regards.');
      return;
    }
    if (sink > 7.5 || Math.abs(s.roll) > 1.0 || s.pitch < -0.42) {
      events.push({ type: 'crash', why: 'terrain' });
      damage(1, events, 'terrain');
      finish(false, 'That arrival was more geology than aviation.');
      return;
    }
    const aligned = Math.min(Math.abs(angleDelta(s.heading, 0)),
                             Math.abs(angleDelta(s.heading, Math.PI))) < 0.45;
    if (onRunway(s.pos.x, s.pos.z) && aligned && s.speed < 58) {
      s.landing = sink < 1.7 ? 'greaser' : sink < 3.4 ? 'firm' : 'heavy';
      const pts = { greaser: 650, firm: 380, heavy: 160 }[s.landing];
      s.score += pts;
      if (s.landing === 'heavy') damage(0.18, events, 'heavy landing');
      events.push({ type: 'touchdown', kind: s.landing, points: pts });
    } else {
      s.landing = 'rough';
      damage(0.22 + sink * 0.02, events, 'rough field');
      events.push({ type: 'touchdown', kind: 'rough', points: 0 });
    }
    s.airborne = false;
    s.pitch = 0; s.roll = 0; s.vy = 0;
    s.pos.y = groundY + GEAR;
  }

  function checkRing(events) {
    const ring = rings[s.ringIndex];
    if (!ring) return;
    const n = ring.normal;
    const dPrev = (s.prev.x - ring.pos.x) * n.x + (s.prev.y - ring.pos.y) * n.y + (s.prev.z - ring.pos.z) * n.z;
    const dNow = (s.pos.x - ring.pos.x) * n.x + (s.pos.y - ring.pos.y) * n.y + (s.pos.z - ring.pos.z) * n.z;
    if (dPrev === dNow || (dPrev < 0) === (dNow < 0)) return;
    if (dNow < dPrev) return; // crossed backwards; ignore
    const t = dPrev / (dPrev - dNow);
    const ix = s.prev.x + (s.pos.x - s.prev.x) * t;
    const iy = s.prev.y + (s.pos.y - s.prev.y) * t;
    const iz = s.prev.z + (s.pos.z - s.prev.z) * t;
    const off = Math.hypot(ix - ring.pos.x, iy - ring.pos.y, iz - ring.pos.z);
    const R = mission.ringRadius;
    if (off <= R) {
      const centre = off <= R / 3;
      s.combo = Math.min(s.combo + 1, PLANE.maxCombo);
      s.bestCombo = Math.max(s.bestCombo, s.combo);
      const points = (PLANE.ringScore + (centre ? PLANE.centreBonus : 0)) * s.combo;
      s.score += points;
      s.ringsHit++; if (centre) s.centres++;
      ring.done = true;
      s.ringIndex++;
      events.push({ type: 'ring', centre, points, combo: s.combo,
                    left: rings.length - s.ringIndex });
      if (s.ringIndex >= rings.length)
        events.push({ type: 'allRings' });
    } else if (off <= R * 2.1) {
      ring.missed = true;
      s.combo = 0;
      s.ringIndex++;
      events.push({ type: 'miss', left: rings.length - s.ringIndex });
      if (s.ringIndex >= rings.length) events.push({ type: 'allRings' });
    }
  }

  function update(dt, input, now) {
    const events = [];
    if (s.phase === 'done') return events;
    s.elapsed += dt;
    s.timeLeft -= dt;
    if (s.timeLeft <= 0) {
      s.timeLeft = 0;
      events.push({ type: 'timeout' });
      finish(s.ringIndex >= rings.length, 'The light ran out.');
      return events;
    }
    s.prev = { ...s.pos };

    // throttle & fuel
    if (input.throttleUp) s.throttle = clamp(s.throttle + dt * 0.55, 0, 1);
    if (input.throttleDown) s.throttle = clamp(s.throttle - dt * 0.7, 0, 1);
    if (input.throttleSet !== null && input.throttleSet !== undefined)
      s.throttle = clamp(input.throttleSet, 0, 1);
    const engine = s.fuel > 0 ? s.throttle : 0;
    s.fuel = clamp(s.fuel - engine * dt / (PLANE.fuelMinutes * 60), 0, 1);

    // attitude
    const rollTarget = input.roll * 1.12;
    s.roll = damp(s.roll, rollTarget, s.airborne ? 3.4 : 6, dt);
    if (s.airborne) {
      s.heading += Math.tan(s.roll) * 9.81 / Math.max(s.speed, 20) * dt;
      s.pitch += input.pitch * 0.62 * dt * clamp(s.speed / 34, 0.35, 1.15);
      if (Math.abs(input.pitch) < 0.05) s.pitch = damp(s.pitch, 0.015, 0.35, dt);
      s.pitch = clamp(s.pitch, -0.95, 0.85);
    } else {
      s.heading += input.roll * dt * 0.55 * clamp(s.speed / 22, 0, 1);
      s.roll = damp(s.roll, 0, 8, dt);
      const wantPitch = (s.speed > PLANE.rotateSpeed && input.pitch > 0.25) ? 0.16 : 0;
      s.pitch = damp(s.pitch, wantPitch, 3.2, dt);
    }

    // energy: thrust, drag, gravity along the flight path
    const thrust = engine * 15.5 * Math.max(0, 1 - s.speed / 118);
    const drag = 0.00155 * s.speed * s.speed + (s.airborne ? 0 : 0.9 + s.speed * 0.012);
    s.speed += (thrust - drag - 9.81 * Math.sin(s.pitch)) * dt;
    s.speed = clamp(s.speed, 0, PLANE.maxSpeed + 26);

    // stall: mush, buffet, nose drops
    s.stall = s.airborne && s.speed < PLANE.stallSpeed;
    s.buffet = damp(s.buffet, s.stall ? 1 : 0, 5, dt);
    if (s.stall) s.pitch = damp(s.pitch, -0.34, 1.6, dt);

    // volcano thermal
    const craterDist = Math.hypot(s.pos.x + 1050, s.pos.z + 1250);
    s.thermal = s.airborne && craterDist < 300 && s.pos.y < 760;
    if (s.thermal && !s.thermalTold) { s.thermalTold = true; events.push({ type: 'thermal' }); }

    // integrate
    const cosP = Math.cos(s.pitch);
    const vx = Math.sin(s.heading) * cosP * s.speed;
    const vz = -Math.cos(s.heading) * cosP * s.speed;
    let sink = 0;
    if (s.airborne) {
      sink = Math.max(0, 30 - s.speed) * 0.09 + (s.stall ? (PLANE.stallSpeed - s.speed) * 0.5 : 0);
      if (engine === 0) sink += 1.6; // dead-stick glide
    }
    s.vy = Math.sin(s.pitch) * s.speed - sink + (s.thermal ? 6.5 : 0);
    s.pos.x += vx * dt;
    s.pos.z += vz * dt;
    if (s.airborne || s.pitch > 0.05) s.pos.y += s.vy * dt;
    if (s.pos.y > WORLD.ceiling) { s.pos.y = WORLD.ceiling; s.pitch = Math.min(s.pitch, 0); }

    const groundY = terrainHeight(s.pos.x, s.pos.z);
    if (!s.airborne) {
      s.pos.y = groundY + GEAR;
      if (s.speed > PLANE.rotateSpeed && s.pitch > 0.07) {
        s.airborne = true;
        events.push({ type: 'takeoff' });
      } else if (s.speed > 46 && groundY < 0.6) {
        events.push({ type: 'crash', why: 'splash' });
        finish(false, 'You taxied into the sea. Bold.');
        return events;
      }
      if (s.fuel <= 0 && s.speed < 1.5 && s.elapsed > 5) {
        finish(s.ringIndex >= rings.length && onRunway(s.pos.x, s.pos.z),
               'Out of fuel, out of daylight.');
        return events;
      }
      // mission complete once parked back on the strip
      if (s.ringIndex >= rings.length && onRunway(s.pos.x, s.pos.z) && s.speed < 9 && s.elapsed > 20) {
        const timeBonus = Math.round(s.timeLeft) * 4;
        s.score += timeBonus;
        events.push({ type: 'landedHome', timeBonus });
        finish(true, 'Home before dark.');
        return events;
      }
    } else if (s.pos.y <= groundY + GEAR) {
      s.pos.y = groundY + GEAR;
      touchdown(events);
      if (s.phase === 'done') return events;
    }

    if (s.airborne) checkRing(events);

    // balloon near-misses and collisions
    for (const b of balloons) {
      const bp = b.group.position;
      const d = Math.hypot(s.pos.x - bp.x, s.pos.y - bp.y, s.pos.z - bp.z);
      if (d < 15 && s.airborne) {
        damage(0.3, events, 'balloon');
        s.heading += 0.5; s.speed *= 0.72;
        b.coolUntil = now + 25;
        events.push({ type: 'balloonHit' });
      } else if (d < 38 && s.speed > 34 && now > b.coolUntil && s.airborne) {
        b.coolUntil = now + 25;
        s.nearMisses++;
        s.score += PLANE.nearMissScore;
        events.push({ type: 'nearMiss', points: PLANE.nearMissScore });
      }
    }

    const range = Math.hypot(s.pos.x, s.pos.z);
    if (range > WORLD.bounds && !s.warnedBounds) {
      s.warnedBounds = true;
      events.push({ type: 'bounds' });
    } else if (range < WORLD.bounds - 400) s.warnedBounds = false;

    return events;
  }

  return { state: s, update, finish };
}

/** S/A/B/C grade from score against the mission's realistic ceiling. */
export function gradeFor(mission, s) {
  const ceiling = mission.rings.length * 550 * 3.1 + 650 + mission.timeLimit * 2.2;
  const ratio = s.score / ceiling;
  if (!s.result?.success && s.ringsHit < mission.rings.length) {
    return ratio > 0.42 ? 'B' : ratio > 0.24 ? 'C' : 'D';
  }
  return ratio > 0.62 ? 'S' : ratio > 0.45 ? 'A' : ratio > 0.3 ? 'B' : 'C';
}

export const headingDeg = (s) => ((s.heading / DEG) % 360 + 360) % 360;
