// Sunfall Skies — deterministic screenshot scenes (?shot=cover|cockpit|
// vista|menu&seed=1): start a real mission, pose plane/camera/score/banner
// with the world clock frozen; same seed, same frame. Poses only; main.js
// supplies the api.

const THREE = window.THREE;

/** Heading/pitch that point the nose along a ring's travel direction. */
function aimAlong(normal) {
  return {
    heading: Math.atan2(normal.x, -normal.z),
    pitch: Math.asin(Math.max(-1, Math.min(1, normal.y))),
  };
}

export function stageShot(name, api) {
  api.freezeTime(42.0);

  if (name === 'menu') {
    api.showMenu();
    // Park the tourer in a banking turn over the sound, sun behind it,
    // so the mission cards sit under a living sunset rather than a void.
    api.poseMenuPlane(
      new THREE.Vector3(256, 300, 162), -1.18, 0.05, -0.55);
    api.setCameraOverride(
      new THREE.Vector3(330, 285, 240),
      new THREE.Vector3(-520, 190, -760));
    return;
  }

  if (name === 'cockpit') {
    const s = api.startMission(0, { silent: true });
    // Final approach to Home Field from the south, gear down, sun on the left.
    s.pos = { x: 4, y: 57, z: 425 };
    s.heading = 0.012; s.pitch = -0.055; s.roll = 0.03;
    s.speed = 41; s.throttle = 0.34; s.airborne = true; s.fuel = 0.72;
    s.score = 3980; s.combo = 3; s.ringsHit = 8; s.ringIndex = 8;
    s.timeLeft = 148; s.elapsed = 162;
    api.markRingsDone(8);
    api.setCameraMode(1);
    api.setBanner('FINAL APPROACH', 'Home Field ahead — grease it for +650');
    api.poseProp(0.7);
    return;
  }

  if (name === 'vista') {
    const s = api.startMission(2, { silent: true });
    // Dead-centre through a low western ring, straight down the glitter path.
    const ring = api.rings[2];
    const back = ring.pos.clone().addScaledVector(ring.normal, -62);
    s.pos = { x: back.x, y: back.y, z: back.z };
    Object.assign(s, aimAlong(ring.normal));
    s.roll = 0.14; s.speed = 57; s.throttle = 0.78; s.airborne = true; s.fuel = 0.81;
    s.score = 6420; s.combo = 5; s.bestCombo = 5; s.ringsHit = 2; s.centres = 2;
    s.ringIndex = 2; s.timeLeft = 296; s.elapsed = 124;
    api.markRingsDone(2);
    api.setCameraMode(0);
    api.snapCamera();
    api.setBanner('PERFECT CENTRE +1250', 'Combo ×5 · Sunfall Grand Tour');
    api.poseProp(0.7);
    return;
  }

  // cover (default): banking through the gold ring on Ember Peak's shoulder,
  // volcano and smoke behind, sunset sea beyond — the whole game in one frame.
  const s = api.startMission(1, { silent: true });
  const ring = api.rings[2];
  const back = ring.pos.clone().addScaledVector(ring.normal, -44);
  s.pos = { x: back.x, y: back.y + 3, z: back.z };
  Object.assign(s, aimAlong(ring.normal));
  s.roll = -0.58; s.speed = 59; s.throttle = 0.82; s.airborne = true; s.fuel = 0.86;
  s.score = 2875; s.combo = 3; s.bestCombo = 3; s.ringsHit = 2; s.centres = 1;
  s.ringIndex = 2; s.timeLeft = 271; s.elapsed = 89;
  api.markRingsDone(2);
  api.setCameraMode(0);
  api.setBanner('EMBER PEAK', 'Ring 3 of 10 · combo ×3, mind the smoke');
  api.poseProp(0.7);
  // Offset chase camera so plane, ring and volcano share the frame.
  const side = new THREE.Vector3(-ring.normal.z, 0, ring.normal.x).normalize();
  const camPos = new THREE.Vector3(s.pos.x, s.pos.y, s.pos.z)
    .addScaledVector(ring.normal, -30).addScaledVector(side, 19);
  camPos.y += 8;
  const look = ring.pos.clone(); look.y -= 5;
  api.setCameraOverride(camPos, look);
}
