// Sunfall Skies — main: renderer, state machine (menu/flying/paused/
// results), three cameras (chase/cockpit/cinema), banners, sound triggers,
// best scores, ?shot= scenes. Rules: flight.js; scenery: world.js.

import { MISSIONS, RUNWAY } from './config.js';
import { buildWorld, buildRings } from './world.js';
import { buildAircraft } from './aircraft.js';
import { createFlight, gradeFor, headingDeg } from './flight.js';
import { drawHud } from './hud.js';
import { createAudio } from './audio.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';
import { clamp, damp, lerp, DEG, headingOf } from './rng.js';

const THREE = window.THREE;
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1) | 0;
const shotName = params.get('shot');

const canvas = document.getElementById('gl');
const hudCanvas = document.getElementById('hud');
const hudCtx = hudCanvas.getContext('2d');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.14;
if ('outputColorSpace' in renderer && THREE.SRGBColorSpace)
  renderer.outputColorSpace = THREE.SRGBColorSpace;
else if ('outputEncoding' in renderer && THREE.sRGBEncoding)
  renderer.outputEncoding = THREE.sRGBEncoding;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.4, 16000);
const world = buildWorld(scene, seed);
const plane = buildAircraft();
plane.group.rotation.order = 'YXZ';
scene.add(plane.group);
plane.attachTrails(scene);
const audio = createAudio();

let mode = 'menu';               // menu | flying | paused | done
let mission = MISSIONS[0];
let flight = null;
let ringsObj = null;
let cameraMode = 0;              // 0 chase, 1 cockpit, 2 cinema
let worldTime = 0;
let frozenTime = null;
let banner = null;               // {text, sub, until}
let hurtFlash = 0;
let resultsAt = 0;
let stallBeepAt = 0;
let panelTick = 0;
let camOverride = null;          // {pos, look} for screenshot scenes
const camPos = new THREE.Vector3(420, 260, 620);
const camLook = new THREE.Vector3(0, 120, -300);
const menuPlane = { pos: null, heading: 0, pitch: 0, roll: 0 };

const $ = (id) => document.getElementById(id);
const bestKey = (m) => `sunfall-skies-best-${m.id}`;
const bestOf = (m) => Number(localStorage.getItem(bestKey(m)) || 0);

// ---- menu cards

function buildCards() {
  const wrap = $('cards');
  wrap.innerHTML = '';
  MISSIONS.forEach((m, i) => {
    const best = bestOf(m);
    const card = document.createElement('button');
    card.className = 'card';
    card.innerHTML = `
      <div class="tag"><span>${m.tag}</span><span>${m.rings.length} rings</span></div>
      <h2>${m.name}</h2><p>${m.blurb}</p>
      <div class="meta"><span>Sun <b>${m.sunDeg}°</b></span>
      <span>Limit <b>${Math.floor(m.timeLimit / 60)}:${String(m.timeLimit % 60).padStart(2, '0')}</b></span>
      <span class="best">${best ? `Best ${best.toLocaleString('en-US')}` : 'No score yet'}</span></div>`;
    card.addEventListener('click', () => { audio.ensure(); audio.click(); startMission(i); });
    wrap.appendChild(card);
  });
}
buildCards();

function showMenu() {
  mode = 'menu';
  $('menu').classList.remove('hidden');
  $('pause').classList.add('hidden');
  $('results').classList.add('hidden');
  buildCards();
  world.setSun(8.5);
  plane.clearTrails();
}

function startMission(index, opts = {}) {
  mission = MISSIONS[index];
  if (ringsObj) ringsObj.dispose();
  ringsObj = buildRings(scene, mission);
  flight = createFlight(mission, ringsObj.rings, world.balloons);
  world.setSun(mission.sunDeg);
  cameraMode = 0;
  camOverride = null;
  hurtFlash = 0;
  plane.clearTrails();
  plane.setCockpitView(false);
  $('menu').classList.add('hidden');
  $('pause').classList.add('hidden');
  $('results').classList.add('hidden');
  mode = 'flying';
  const s = flight.state;
  camPos.set(s.pos.x + 13, s.pos.y + 5.5, s.pos.z + 19);
  camLook.set(s.pos.x, s.pos.y + 2, s.pos.z - 40);
  if (!opts.silent) {
    audio.ensure();
    setBanner(mission.name.toUpperCase(),
      `Throttle up with W — ring 1 of ${mission.rings.length} ahead`, 4.2);
  }
  syncPlane(0);
  return s;
}

function setBanner(text, sub = '', seconds = 2.6) {
  banner = { text, sub, until: worldTime + seconds, born: worldTime };
}

function showResults() {
  const s = flight.state;
  mode = 'done';
  const grade = gradeFor(mission, s);
  $('grade').textContent = grade;
  $('resultTitle').textContent = s.result.success ? 'Home before dark' : 'Flight over';
  const mm = Math.floor(s.elapsed / 60), ss = Math.floor(s.elapsed % 60);
  const rows = [
    ['Score', s.score.toLocaleString('en-US')],
    ['Rings', `${s.ringsHit} / ${mission.rings.length}`],
    ['Perfect centres', s.centres],
    ['Best combo', `×${Math.max(1, s.bestCombo)}`],
    ['Balloon buzzes', s.nearMisses],
    ['Landing', s.landing || '—'],
    ['Time', `${mm}:${String(ss).padStart(2, '0')}`],
    ['Verdict', s.result.reason],
  ];
  $('resultTable').innerHTML = rows
    .map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('');
  if (s.score > bestOf(mission)) localStorage.setItem(bestKey(mission), String(s.score));
  $('results').classList.remove('hidden');
  if (s.result.success) audio.fanfare();
}

// ---- events

function handleEvents(events) {
  const s = flight.state;
  for (const ev of events) {
    switch (ev.type) {
      case 'takeoff':
        setBanner('AIRBORNE', 'Thread the gold rings — centre hits pay double', 3);
        break;
      case 'ring':
        audio.ring(ev.combo, ev.centre);
        setBanner(ev.centre ? `PERFECT CENTRE +${ev.points}` : `RING +${ev.points}`,
          ev.left > 0 ? `Combo ×${ev.combo} · ${ev.left} to go` : 'That was the last one!', 2.2);
        break;
      case 'miss':
        audio.miss();
        setBanner('MISSED THE RING', 'Combo lost — the next ring is lit', 2.4);
        break;
      case 'allRings':
        setBanner('ALL RINGS DONE', 'Bring her home to the strip at Home Field', 4);
        break;
      case 'nearMiss':
        audio.nearMiss();
        setBanner(`BALLOON BUZZ +${ev.points}`, 'The passengers are waving. Probably.', 2.2);
        break;
      case 'balloonHit':
        audio.thud(true); hurtFlash = 0.55;
        setBanner('BALLOON STRIKE!', 'Hull damaged — she still flies', 2.6);
        break;
      case 'damage':
        hurtFlash = Math.max(hurtFlash, 0.4);
        break;
      case 'touchdown': {
        audio.thud(ev.kind === 'heavy' || ev.kind === 'rough');
        const label = { greaser: 'GREASER!', firm: 'FIRM ARRIVAL', heavy: 'HEAVY ARRIVAL',
                        rough: 'ROUGH FIELD' }[ev.kind];
        setBanner(ev.points ? `${label} +${ev.points}` : label,
          s.ringIndex >= mission.rings.length ? 'Roll to a stop to finish' : 'Throttle up to fly again', 3);
        break;
      }
      case 'thermal':
        setBanner('CRATER THERMAL', 'Ember Peak is lifting you — free altitude', 3);
        break;
      case 'bounds':
        setBanner('EDGE OF THE CHART', 'Turn back toward the archipelago', 3);
        break;
      case 'crash':
        audio.crash(); hurtFlash = 0.9;
        resultsAt = worldTime + 1.7;
        break;
      case 'landedHome':
        setBanner('HOME BEFORE DARK', `Time bonus +${ev.timeBonus}`, 3.5);
        resultsAt = worldTime + 1.6;
        break;
      case 'timeout':
        setBanner('THE LIGHT RAN OUT', '', 3);
        resultsAt = worldTime + 1.6;
        break;
    }
  }
  if (s.phase === 'done' && mode === 'flying' && !resultsAt)
    resultsAt = worldTime + 1.2;
}

// ---- cameras

const _fwd = new THREE.Vector3(), _want = new THREE.Vector3(), _look = new THREE.Vector3();
function forwardOf(s, out) {
  return out.set(Math.sin(s.heading) * Math.cos(s.pitch),
    Math.sin(s.pitch), -Math.cos(s.heading) * Math.cos(s.pitch));
}

function syncPlane(dt) {
  const s = flight.state;
  const buffet = s.buffet * 0.012;
  plane.group.position.set(s.pos.x,
    s.pos.y + Math.sin(worldTime * 47) * buffet, s.pos.z);
  plane.group.rotation.set(
    s.pitch + Math.sin(worldTime * 39) * buffet,
    -s.heading,
    -s.roll + Math.cos(worldTime * 43) * buffet * 1.6);
}

function updateCamera(dt) {
  if (camOverride) {
    camera.position.copy(camOverride.pos);
    camera.lookAt(camOverride.look);
    camera.fov = 58; camera.updateProjectionMatrix();
    return;
  }
  const s = flight.state;
  forwardOf(s, _fwd);
  const speedFov = 60 + clamp((s.speed - 40) / 70, 0, 1) * 13;
  if (cameraMode === 1) {
    // cockpit: eyes just behind the panel, nose and gauges in frame
    plane.setCockpitView(true);
    _want.set(0, 1.3, 0.92).applyMatrix4(plane.group.matrixWorld);
    camera.position.copy(_want);
    _look.copy(_want).addScaledVector(_fwd, 60);
    _look.y -= 1.5;
    camera.up.set(Math.sin(-s.roll) * 0.85, Math.cos(s.roll), 0).normalize();
    camera.lookAt(_look);
    camera.fov = damp(camera.fov, 66, 6, dt);
  } else {
    plane.setCockpitView(false);
    camera.up.set(0, 1, 0);
    if (cameraMode === 2) {
      const a = worldTime * 0.16;
      _want.set(s.pos.x + Math.sin(a) * 36, s.pos.y + 9 + Math.sin(worldTime * 0.3) * 4,
        s.pos.z + Math.cos(a) * 36);
      camPos.x = damp(camPos.x, _want.x, 2.2, dt);
      camPos.y = damp(camPos.y, _want.y, 2.2, dt);
      camPos.z = damp(camPos.z, _want.z, 2.2, dt);
    } else {
      _want.copy(plane.group.position)
        .addScaledVector(_fwd, -16.5);
      _want.y += 5.4 - s.pitch * 6;
      const rate = s.airborne ? 3.4 : 5;
      camPos.x = damp(camPos.x, _want.x, rate, dt);
      camPos.y = damp(camPos.y, _want.y, rate, dt);
      camPos.z = damp(camPos.z, _want.z, rate, dt);
    }
    camera.position.copy(camPos);
    _look.copy(plane.group.position).addScaledVector(_fwd, 30);
    _look.y += 1.6;
    camLook.x = damp(camLook.x, _look.x, 7, dt);
    camLook.y = damp(camLook.y, _look.y, 7, dt);
    camLook.z = damp(camLook.z, _look.z, 7, dt);
    camera.lookAt(camLook);
    camera.fov = damp(camera.fov, cameraMode === 2 ? 55 : speedFov, 4, dt);
  }
  camera.updateProjectionMatrix();
}

// ---- input

const input = createInput((action) => {
  if (action === 'mute') { audio.ensure(); audio.toggleMute(); return; }
  if (mode === 'menu') {
    const idx = { mission1: 0, mission2: 1, mission3: 2 }[action];
    if (idx !== undefined) { audio.ensure(); startMission(idx); }
    if (action === 'confirm') { audio.ensure(); startMission(0); }
    return;
  }
  if (action === 'camera' && mode === 'flying') {
    cameraMode = (cameraMode + 1) % 3;
    setBanner(['CHASE CAMERA', 'COCKPIT', 'CINEMA CAMERA'][cameraMode], '', 1.2);
  }
  if (action === 'pause' && (mode === 'flying' || mode === 'paused')) togglePause();
  if (action === 'restart' && mode !== 'menu')
    startMission(MISSIONS.indexOf(mission));
});
function togglePause() {
  if (mode === 'flying') { mode = 'paused'; $('pause').classList.remove('hidden'); }
  else if (mode === 'paused') { mode = 'flying'; $('pause').classList.add('hidden'); }
}
$('resumeBtn').addEventListener('click', togglePause);
$('restartBtn').addEventListener('click', () => startMission(MISSIONS.indexOf(mission)));
$('quitBtn').addEventListener('click', showMenu);
$('againBtn').addEventListener('click', () => startMission(MISSIONS.indexOf(mission)));
$('menuBtn').addEventListener('click', showMenu);

// ---- frame

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const dpr = shotName ? 1 : Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h);
  hudCanvas.width = w * dpr; hudCanvas.height = h * dpr;
  hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);
resize();

function menuFrame(dt) {
  // slow scenic circuit for the menu backdrop (or the posed shot plane)
  if (menuPlane.pos) {
    plane.group.position.copy(menuPlane.pos);
    plane.group.rotation.set(menuPlane.pitch, -menuPlane.heading, -menuPlane.roll);
  } else {
    const a = worldTime * 0.05;
    const x = Math.sin(a) * 780 - 200, z = Math.cos(a) * 780 - 500;
    plane.group.position.set(x, 235 + Math.sin(worldTime * 0.4) * 14, z);
    plane.group.rotation.set(0.03, -a - Math.PI / 2 + Math.PI, 0.5);
  }
  plane.animate(dt, { pitch: 0, roll: 0.4 }, 0.72, worldTime);
  if (camOverride) {
    camera.position.copy(camOverride.pos);
    camera.lookAt(camOverride.look);
  } else {
    const a = worldTime * 0.03 + 2.2;
    camera.position.set(Math.sin(a) * 980, 300, Math.cos(a) * 980 - 200);
    camera.lookAt(-350, 170, -650);
  }
  camera.fov = 56; camera.updateProjectionMatrix();
  world.update(worldTime, dt, plane.group.position);
  hudCtx.clearRect(0, 0, window.innerWidth, window.innerHeight);
}

let lastNow = performance.now();
function frame(nowMs) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (nowMs - lastNow) / 1000);
  lastNow = nowMs;
  if (frozenTime !== null) { worldTime = frozenTime; dt = 0; }
  else if (mode !== 'paused') worldTime += dt;
  hurtFlash = Math.max(0, hurtFlash - dt * 0.9);

  if (mode === 'menu') {
    menuFrame(dt);
    renderer.render(scene, camera);
    return;
  }

  const s = flight.state;
  const ctl = input.poll();
  if (mode === 'flying' && dt > 0) {
    handleEvents(flight.update(dt, ctl, worldTime));
    if (resultsAt && worldTime >= resultsAt) { resultsAt = 0; showResults(); }
    if (s.stall && worldTime > stallBeepAt) { audio.stallBeep(); stallBeepAt = worldTime + 0.55; }
  }
  ringsObj.setActive(Math.min(s.ringIndex, mission.rings.length - 1));
  ringsObj.update(worldTime);
  world.update(worldTime, dt, plane.group.position);
  syncPlane(dt);
  plane.group.updateMatrixWorld();
  plane.animate(dt, ctl, s.fuel > 0 ? Math.max(s.throttle, s.airborne ? 0.25 : 0.12) : 0, worldTime);
  plane.cockpit.setThrottle(s.throttle);
  if ((panelTick++ & 1) === 0 || frozenTime !== null) {
    plane.cockpit.drawPanel({
      speedKmh: s.speed * 3.6, altM: s.pos.y, pitch: s.pitch, roll: s.roll,
      heading: headingDeg(s), rpm: s.fuel > 0 ? 0.18 + s.throttle * 0.8 : 0,
      fuel: s.fuel, stall: s.stall, lowFuel: s.fuel < 0.18,
    });
  }
  const load = s.airborne && s.speed > 34
    ? clamp(Math.abs(s.roll) * 1.5 + Math.max(0, s.pitch) * 0.5, 0, 1) : 0;
  if (dt > 0) plane.updateTrails(load, dt);
  audio.update(s.throttle, s.speed, s.airborne, mode === 'flying' && s.phase === 'flying');
  updateCamera(Math.max(dt, 0.016));

  // HUD target: active ring, else the home strip
  const targetPos = s.ringIndex < mission.rings.length
    ? ringsObj.rings[s.ringIndex].pos
    : new THREE.Vector3(RUNWAY.x, RUNWAY.plateau + 14, RUNWAY.z);
  const proj = targetPos.clone().project(camera);
  const toTarget = targetPos.clone().sub(camera.position);
  const camDir = new THREE.Vector3();
  camera.getWorldDirection(camDir);
  const behind = camDir.dot(toTarget) < 0;
  const W = window.innerWidth, H = window.innerHeight;
  drawHud(hudCtx, W, H, {
    state: s, mission, rings: ringsObj.rings, balloons: world.balloons,
    headingDeg: headingDeg(s),
    targetBearing: headingOf(targetPos.x - s.pos.x, targetPos.z - s.pos.z),
    target: { sx: (proj.x * 0.5 + 0.5) * W, sy: (-proj.y * 0.5 + 0.5) * H,
              dist: toTarget.length(), behind },
    banner: banner ? { text: banner.text, sub: banner.sub,
      alpha: clamp(Math.min((worldTime - banner.born) * 5, (banner.until - worldTime) * 2.2), 0, 1) } : null,
    hurtFlash, muted: audio.muted, now: worldTime, playing: mode === 'flying',
  });
  renderer.render(scene, camera);
}

// ---- shot staging

if (shotName) {
  stageShot(shotName, {
    startMission: (i, opts) => startMission(i, opts),
    showMenu,
    get rings() { return ringsObj.rings; },
    markRingsDone(n) {
      ringsObj.rings.forEach((ring, i) => { ring.done = i < n; });
      ringsObj.setActive(Math.min(n, mission.rings.length - 1));
    },
    setCameraMode(m) { cameraMode = m; },
    snapCamera() {
      const s = flight.state;
      forwardOf(s, _fwd);
      camPos.set(s.pos.x, s.pos.y, s.pos.z).addScaledVector(_fwd, -16.5);
      camPos.y += 5.4;
      camLook.set(s.pos.x, s.pos.y + 1.6, s.pos.z).addScaledVector(_fwd, 30);
    },
    setCameraOverride(pos, look) { camOverride = { pos, look }; },
    setBanner(text, sub) { setBanner(text, sub, 9999); banner.born = worldTime - 1; },
    freezeTime(t) { frozenTime = t; worldTime = t; },
    poseProp(angle) { plane.poseProp(angle); },
    poseMenuPlane(pos, heading, pitch, roll) {
      menuPlane.pos = pos; menuPlane.heading = heading;
      menuPlane.pitch = pitch; menuPlane.roll = roll;
    },
  });
  // one settled transform pass so the first rendered frame is the scene
  if (flight) { syncPlane(0); plane.group.updateMatrixWorld(); }
} else {
  showMenu();
}

// small handle for automated play-testing in a headless browser
window.Sunfall = {
  startMission, showMenu,
  get mode() { return mode; },
  get state() { return flight ? flight.state : null; },
  get cameraMode() { return cameraMode; },
  setCameraMode(m) { cameraMode = m; },
  press(action) { input && document.dispatchEvent(new Event('sunfall-' + action)); },
};

requestAnimationFrame(frame);
