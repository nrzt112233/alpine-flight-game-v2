// Sunfall Skies — the archipelago: sunset sky shader, glitter-path ocean,
// fourteen procedural islands, smoking volcano, home runway, instanced
// forests/clouds, balloons, birds, rings. terrainHeight() drives both the
// meshes and flight collision — what you see is what you land on.

import { ISLANDS, RUNWAY, BALLOONS, WORLD } from './config.js';
import { makeRng, forkRng, makeNoise, fbm, clamp, lerp, smoothstep, DEG } from './rng.js';

const THREE = window.THREE;
let terrainNoise = makeNoise(7);

/** Reseed the terrain detail; call before building meshes or flying. */
export function initTerrain(seed) {
  terrainNoise = makeNoise(1000 + (seed | 0) * 131);
}

function islandHeight(isl, x, z) {
  const dx = x - isl.x, dz = z - isl.z;
  const dist = Math.hypot(dx, dz);
  const d = dist / isl.r;
  if (d > 1.18) return -999;
  if (d >= 1) return -4 - 16 * smoothstep(1, 1.18, d); // underwater skirt
  let h;
  if (isl.kind === 'volcano') {
    h = isl.h * Math.pow(1 - d, 0.82);
    h += (fbm(terrainNoise, x * 0.004, z * 0.004, 4) - 0.5) * 46 * (1 - d);
    h += Math.sin(Math.atan2(dz, dx) * 9 + dist * 0.012) * 7 * (1 - d); // ash gullies
    h -= 58 * Math.exp(-(dist * dist) / (78 * 78));                       // crater bowl
  } else {
    h = isl.h * Math.pow(1 - d * d, 1.18);
    h += (fbm(terrainNoise, x * 0.0035 + isl.x, z * 0.0035, 4) - 0.42) * 52 * (1 - d * d);
    h += (fbm(terrainNoise, x * 0.02, z * 0.02, 3) - 0.5) * 7 * (1 - d);
  }
  if (isl.kind === 'runway') {
    // Flatten a generous plateau for the strip, apron and buildings.
    const mx = 1 - smoothstep(58, 150, Math.abs(x - RUNWAY.x));
    const mz = 1 - smoothstep(238, 350, Math.abs(z - RUNWAY.z));
    h = lerp(h, RUNWAY.plateau, Math.min(mx, mz));
    h = Math.min(h, RUNWAY.plateau + 26 * smoothstep(150, 430, dist));
  }
  return h;
}

/** Ground height in metres at (x, z); negative under the sea. */
export function terrainHeight(x, z) {
  let best = -18;
  for (const isl of ISLANDS) {
    const h = islandHeight(isl, x, z);
    if (h > best) best = h;
  }
  return best;
}

/** True when (x, z) is on the paved strip itself (for landing judgement). */
export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) < RUNWAY.width / 2 + 3 &&
         Math.abs(z - RUNWAY.z) < RUNWAY.length / 2 + 6;
}

// ---- sky & sea

const SKY_VERT = `
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w; // pin to the far plane
}`;
const SKY_FRAG = `
varying vec3 vDir;
uniform vec3 sunDir; uniform float dusk;
float hash(vec3 p){ return fract(sin(dot(p, vec3(12.9898,78.233,45.164))) * 43758.5453); }
void main(){
  vec3 d = normalize(vDir);
  float y = clamp(d.y, -0.08, 1.0);
  vec3 zen = mix(vec3(0.16,0.24,0.52), vec3(0.05,0.08,0.28), dusk);
  vec3 mid = mix(vec3(0.55,0.42,0.62), vec3(0.34,0.20,0.44), dusk);
  vec3 hor = mix(vec3(1.00,0.62,0.34), vec3(0.96,0.42,0.24), dusk);
  vec3 col = mix(hor, mid, smoothstep(0.0, 0.22, y));
  col = mix(col, zen, smoothstep(0.16, 0.65, y));
  float sunAmt = max(dot(d, sunDir), 0.0);
  // warm blush around the sun's side of the horizon
  vec2 flat2 = normalize(d.xz + vec2(1e-5));
  vec2 sunFlat = normalize(sunDir.xz);
  float side = pow(max(dot(flat2, sunFlat), 0.0), 2.4);
  col += vec3(0.95, 0.38, 0.12) * side * (1.0 - smoothstep(0.0, 0.38, y)) * 0.55;
  col += vec3(1.0, 0.55, 0.22) * pow(sunAmt, 18.0) * 0.55;          // halo
  col += vec3(1.0, 0.72, 0.38) * pow(sunAmt, 220.0) * 1.15;         // inner glow
  float disc = smoothstep(0.9993, 0.99965, sunAmt);
  col = mix(col, vec3(1.35, 0.98, 0.72), disc);                     // the sun itself
  // first stars overhead as dusk deepens
  vec3 cell = floor(d * 160.0);
  float star = step(0.9985, hash(cell)) * smoothstep(0.25, 0.7, y) * dusk;
  col += vec3(0.9, 0.93, 1.0) * star * 0.8;
  gl_FragColor = vec4(col, 1.0);
}`;

const SEA_VERT = `
varying vec3 vWorld;
uniform float time;
void main(){
  vec4 wp = modelMatrix * vec4(position, 1.0);
  wp.y += sin(wp.x * 0.011 + time * 0.7) * cos(wp.z * 0.009 - time * 0.55) * 0.55;
  vWorld = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const SEA_FRAG = `
varying vec3 vWorld;
uniform vec3 sunDir; uniform float time; uniform vec3 fogColor;
uniform float fogNear; uniform float fogFar; uniform float dusk;
float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1,0)), f.x),
             mix(hash(i + vec2(0,1)), hash(i + vec2(1,1)), f.x), f.y);
}
void main(){
  vec3 viewDir = normalize(cameraPosition - vWorld);
  float dist = length(cameraPosition - vWorld);
  // perturbed normal from two scrolling noise fields
  vec2 p = vWorld.xz * 0.045;
  float e = 0.35;
  float h0 = noise(p + time * 0.06) + 0.5 * noise(p * 2.7 - time * 0.09);
  float hx = noise(p + vec2(e,0) + time * 0.06) + 0.5 * noise((p + vec2(e,0)) * 2.7 - time * 0.09);
  float hz = noise(p + vec2(0,e) + time * 0.06) + 0.5 * noise((p + vec2(0,e)) * 2.7 - time * 0.09);
  vec3 n = normalize(vec3((h0 - hx) * 0.55, 1.0, (h0 - hz) * 0.55));
  vec3 deep = mix(vec3(0.035,0.16,0.30), vec3(0.02,0.09,0.22), dusk);
  vec3 lift = mix(vec3(0.10,0.38,0.48), vec3(0.16,0.22,0.42), dusk);
  float fres = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);
  vec3 col = mix(deep, lift, fres * 0.85 + h0 * 0.10);
  // sky reflection tinted by the sunset side
  vec2 toFrag = normalize(vWorld.xz - cameraPosition.xz + vec2(1e-5));
  float side = pow(max(dot(toFrag, normalize(sunDir.xz)), 0.0), 3.0);
  col += vec3(0.85, 0.36, 0.14) * side * fres * 0.5;
  // sun glitter: sharp specular plus sparkle cells inside the glitter path
  vec3 hv = normalize(viewDir + sunDir);
  float spec = pow(max(dot(n, hv), 0.0), 340.0);
  float sparkle = step(0.965, hash(floor(vWorld.xz * 1.6) + floor(time * 3.0)));
  col += vec3(1.25, 0.72, 0.34) * spec * 2.4;
  col += vec3(1.1, 0.62, 0.28) * sparkle * side * pow(max(dot(n, hv), 0.0), 24.0) * 1.6;
  float fogF = smoothstep(fogNear, fogFar, dist);
  col = mix(col, fogColor, fogF);
  gl_FragColor = vec4(col, 1.0);
}`;

// ---- helpers

function radialIslandGeometry(isl) {
  const sectors = 60, rings = 30, R = isl.r * 1.16;
  const pos = [], col = [], idx = [];
  const cSand = new THREE.Color(0xf0d8a8), cGrass = new THREE.Color(0x74b45c);
  const cForest = new THREE.Color(0x3f8547), cRock = new THREE.Color(0x96826e);
  const cSnow = new THREE.Color(0xf6f1e6), cAsh = new THREE.Color(0x6e5a4c);
  const cSeaFloor = new THREE.Color(0x9a8a68), tmp = new THREE.Color();
  for (let j = 0; j <= rings; j++) {
    const fr = Math.pow(j / rings, 1.25);
    for (let i = 0; i <= sectors; i++) {
      const a = (i / sectors) * Math.PI * 2;
      const x = isl.x + Math.cos(a) * R * fr;
      const z = isl.z + Math.sin(a) * R * fr;
      const h = terrainHeight(x, z);
      pos.push(x, h, z);
      // colour by altitude band, blended so coastlines read softly
      if (h < 1.2) tmp.copy(cSeaFloor).lerp(cSand, smoothstep(-6, 1.2, h));
      else if (h < 5) tmp.copy(cSand).lerp(cGrass, smoothstep(2.2, 5, h));
      else if (h < 46) tmp.copy(cGrass).lerp(cForest, smoothstep(16, 46, h));
      else tmp.copy(cForest).lerp(cRock, smoothstep(52, 120, h));
      if (isl.kind === 'volcano') tmp.lerp(cAsh, smoothstep(120, 230, h));
      if (h > 205) tmp.lerp(cSnow, smoothstep(205, 265, h) * (isl.kind === 'volcano' ? 0.35 : 1));
      const jitter = 0.94 + terrainNoise(x * 0.05, z * 0.05) * 0.12;
      col.push(tmp.r * jitter, tmp.g * jitter, tmp.b * jitter);
    }
  }
  for (let j = 0; j < rings; j++) {
    for (let i = 0; i < sectors; i++) {
      const a = j * (sectors + 1) + i, b = a + 1, c = a + sectors + 1, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function box(w, h, d, color, x, y, z, rough = 0.9) {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 }));
  m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

function balloonTexture(hue) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const cols = [`hsl(${hue * 360},82%,56%)`, '#fff3da', `hsl(${(hue * 360 + 42) % 360},85%,60%)`, '#fff3da'];
  for (let i = 0; i < 16; i++) { g.fillStyle = cols[i % 4]; g.fillRect(i * 16, 0, 16, 128); }
  g.fillStyle = 'rgba(60,30,20,0.85)'; g.fillRect(0, 112, 256, 16);
  const tex = new THREE.CanvasTexture(c);
  if (tex.colorSpace !== undefined && THREE.SRGBColorSpace) tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// ---- build

export function buildWorld(scene, seed) {
  initTerrain(seed);
  const rng = forkRng(seed, 41);
  const group = new THREE.Group();
  scene.add(group);
  scene.fog = new THREE.Fog(0xf2a56b, WORLD.fogNear, WORLD.fogFar);

  const sunDir = new THREE.Vector3(0, 0.2, 0);
  const skyUni = { sunDir: { value: sunDir }, dusk: { value: 0.4 } };
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(8800, 32, 18),
    new THREE.ShaderMaterial({ vertexShader: SKY_VERT, fragmentShader: SKY_FRAG,
      uniforms: skyUni, side: THREE.BackSide, depthWrite: false, fog: false }));
  sky.renderOrder = -10;
  group.add(sky);

  const seaUni = {
    sunDir: { value: sunDir }, time: { value: 0 }, dusk: { value: 0.4 },
    fogColor: { value: new THREE.Color(0xf2a56b) },
    fogNear: { value: WORLD.fogNear }, fogFar: { value: WORLD.fogFar },
  };
  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(WORLD.seaRadius, 64),
    new THREE.ShaderMaterial({ vertexShader: SEA_VERT, fragmentShader: SEA_FRAG, uniforms: seaUni }));
  sea.rotation.x = -Math.PI / 2;
  group.add(sea);

  const sun = new THREE.DirectionalLight(0xffc07a, 2.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1536, 1536);
  Object.assign(sun.shadow.camera, { left: -320, right: 320, top: 320, bottom: -320, near: 50, far: 2400 });
  sun.shadow.bias = -0.0006;
  group.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight(0x9db8ff, 0x9a6a44, 1.05);
  group.add(hemi);
  group.add(new THREE.AmbientLight(0xffd9b0, 0.44)); // keep shadow sides readable at dusk

  // islands
  const islandMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  for (const isl of ISLANDS) {
    const mesh = new THREE.Mesh(radialIslandGeometry(isl), islandMat);
    mesh.receiveShadow = true; mesh.castShadow = true;
    group.add(mesh);
  }

  // volcano: lava pool, glow light and a rising smoke column
  const volc = ISLANDS[1];
  const craterY = terrainHeight(volc.x, volc.z);
  const lava = new THREE.Mesh(new THREE.CircleGeometry(34, 28),
    new THREE.MeshBasicMaterial({ color: 0xff7018 }));
  lava.rotation.x = -Math.PI / 2;
  lava.position.set(volc.x, craterY + 5, volc.z);
  group.add(lava);
  const lavaLight = new THREE.PointLight(0xff6a22, 2.2, 900, 1.6);
  lavaLight.position.set(volc.x, craterY + 46, volc.z);
  group.add(lavaLight);

  const SMOKE = 460;
  const smokePos = new Float32Array(SMOKE * 3);
  const smokeSeed = new Float32Array(SMOKE * 2);
  for (let i = 0; i < SMOKE; i++) { smokeSeed[i * 2] = rng(); smokeSeed[i * 2 + 1] = rng(); }
  const smokeGeo = new THREE.BufferGeometry();
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const puffCanvas = document.createElement('canvas');
  puffCanvas.width = puffCanvas.height = 64;
  const pg = puffCanvas.getContext('2d');
  const pgrad = pg.createRadialGradient(32, 32, 2, 32, 32, 32);
  pgrad.addColorStop(0, 'rgba(255,244,232,0.85)');
  pgrad.addColorStop(0.55, 'rgba(240,220,205,0.38)');
  pgrad.addColorStop(1, 'rgba(240,220,205,0)');
  pg.fillStyle = pgrad; pg.fillRect(0, 0, 64, 64);
  const smoke = new THREE.Points(smokeGeo, new THREE.PointsMaterial({
    map: new THREE.CanvasTexture(puffCanvas), color: 0xe9d6c6, size: 23,
    transparent: true, opacity: 0.3, depthWrite: false, sizeAttenuation: true }));
  smoke.frustumCulled = false;
  group.add(smoke);

  // forest: two instanced canopies over shared trunks
  const TREES = 1750;
  const trunk = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.35, 0.55, 3.4, 5),
    new THREE.MeshStandardMaterial({ color: 0x6b4a2e, roughness: 1 }), TREES);
  const pine = new THREE.InstancedMesh(
    new THREE.ConeGeometry(3.1, 11, 7),
    new THREE.MeshStandardMaterial({ color: 0x2c6e3e, roughness: 1 }), TREES);
  const broad = new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(4.4, 1),
    new THREE.MeshStandardMaterial({ color: 0x4d9440, roughness: 1, flatShading: true }), TREES);
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  let placed = 0, pines = 0, broads = 0, guard = 0;
  while (placed < TREES && guard++ < TREES * 30) {
    const isl = ISLANDS[1 + Math.floor(rng() * (ISLANDS.length - 1))];
    const a = rng() * Math.PI * 2, rr = Math.sqrt(rng()) * isl.r * 0.92;
    const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
    const h = terrainHeight(x, z);
    if (h < 3.5 || h > 165) continue;
    if (Math.abs(terrainHeight(x + 9, z) - h) > 6.5) continue;   // too steep
    if (isl.kind === 'volcano' && h > 120) continue;             // ash zone
    const s = 0.75 + rng() * 0.95;
    dummy.position.set(x, h + 1.6 * s, z);
    dummy.scale.setScalar(s); dummy.rotation.set(0, rng() * 6.28, 0);
    dummy.updateMatrix();
    trunk.setMatrixAt(placed, dummy.matrix);
    dummy.position.y = h + (3.4 + 4.6) * s;
    dummy.updateMatrix();
    if (rng() < 0.62) { pine.setMatrixAt(pines, dummy.matrix);
      pine.setColorAt(pines, tint.setHSL(0.36 + rng() * 0.05, 0.5, 0.3 + rng() * 0.14)); pines++; }
    else { broad.setMatrixAt(broads, dummy.matrix);
      broad.setColorAt(broads, tint.setHSL(0.3 + rng() * 0.09, 0.55, 0.34 + rng() * 0.16)); broads++; }
    placed++;
  }
  trunk.count = placed; pine.count = pines; broad.count = broads;
  for (const m of [trunk, pine, broad]) { m.instanceMatrix.needsUpdate = true; group.add(m); }

  // shoreline rocks
  const rocks = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(2.6, 0),
    new THREE.MeshStandardMaterial({ color: 0x8a7a68, roughness: 1, flatShading: true }), 240);
  let rockCount = 0; guard = 0;
  while (rockCount < 240 && guard++ < 6000) {
    const isl = ISLANDS[Math.floor(rng() * ISLANDS.length)];
    const a = rng() * Math.PI * 2, rr = isl.r * (0.86 + rng() * 0.2);
    const x = isl.x + Math.cos(a) * rr, z = isl.z + Math.sin(a) * rr;
    const h = terrainHeight(x, z);
    if (h < -3 || h > 26) continue;
    dummy.position.set(x, h + 0.4, z);
    dummy.scale.set(0.6 + rng() * 2.2, 0.5 + rng() * 1.4, 0.6 + rng() * 2.2);
    dummy.rotation.set(rng() * 3, rng() * 3, rng() * 3);
    dummy.updateMatrix();
    rocks.setMatrixAt(rockCount++, dummy.matrix);
  }
  rocks.count = rockCount;
  group.add(rocks);

  // clouds: instanced flattened puffs in warm clusters
  const PUFFS = 360;
  const clouds = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 12, 9),
    new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.82,
      emissive: 0xe08a52, emissiveIntensity: 0.72, depthWrite: false }), PUFFS);
  let puff = 0;
  while (puff < PUFFS) {
    const a = rng() * Math.PI * 2, rr = 500 + rng() * 3900;
    const cx = Math.cos(a) * rr, cz = Math.sin(a) * rr, cy = 300 + rng() * 300;
    const n = 3 + Math.floor(rng() * 4);
    for (let k = 0; k < n && puff < PUFFS; k++, puff++) {
      dummy.position.set(cx + (rng() - 0.5) * 240, cy + (rng() - 0.5) * 34, cz + (rng() - 0.5) * 130);
      dummy.scale.set(64 + rng() * 132, 22 + rng() * 30, 44 + rng() * 72);
      dummy.rotation.set(0, rng() * 3.14, 0);
      dummy.updateMatrix();
      clouds.setMatrixAt(puff, dummy.matrix);
      clouds.setColorAt(puff, tint.setHSL(0.05 + rng() * 0.05, 0.78, 0.8 + rng() * 0.13));
    }
  }
  clouds.instanceMatrix.needsUpdate = true;
  const cloudGroup = new THREE.Group();
  cloudGroup.add(clouds);
  group.add(cloudGroup);

  buildRunway(group, rng);

  // balloons
  const balloons = BALLOONS.map((b, i) => {
    const g = new THREE.Group();
    const envelope = new THREE.Mesh(new THREE.SphereGeometry(17, 24, 18),
      new THREE.MeshStandardMaterial({ map: balloonTexture(b.hue), roughness: 0.65 }));
    envelope.scale.y = 1.16; envelope.castShadow = true;
    g.add(envelope);
    const basket = box(4.6, 3.6, 4.6, 0x8a5f36, 0, -24.5, 0);
    g.add(basket);
    const ropeMat = new THREE.MeshBasicMaterial({ color: 0x3a2a1e });
    for (const [rx, rz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 9, 3), ropeMat);
      rope.position.set(rx * 1.7, -18.5, rz * 1.7);
      rope.rotation.z = rx * 0.16; rope.rotation.x = -rz * 0.16;
      g.add(rope);
    }
    const burner = new THREE.Mesh(new THREE.SphereGeometry(1.15, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffb03a }));
    burner.position.y = -21.4;
    g.add(burner);
    g.position.set(b.x, b.y, b.z);
    group.add(g);
    return { group: g, base: new THREE.Vector3(b.x, b.y, b.z), phase: i * 1.7, coolUntil: 0, burner };
  });

  // bird flocks: simple two-triangle wings, flapping on circular paths
  const flocks = [];
  const wingMat = new THREE.MeshBasicMaterial({ color: 0x2c2438, side: THREE.DoubleSide });
  for (let f = 0; f < 3; f++) {
    const flock = { cx: [-500, 700, -150][f], cz: [-900, -300, 500][f],
      cy: [240, 290, 200][f], radius: [420, 520, 360][f], speed: 0.045 + f * 0.012, birds: [] };
    for (let i = 0; i < 11; i++) {
      const bird = new THREE.Group();
      const mkWing = (side) => {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(
          [0, 0, 0.9, 0, 0, -0.9, side * 3.4, 0, -0.2], 3));
        geo.setIndex([0, 1, 2]); geo.computeVertexNormals();
        const w = new THREE.Mesh(geo, wingMat);
        bird.add(w); return w;
      };
      flock.birds.push({ g: bird, wl: mkWing(-1), wr: mkWing(1),
        off: i * 0.055, lane: (i % 3 - 1) * 13, flap: rng() * 6.28 });
      group.add(bird);
    }
    flocks.push(flock);
  }

  // ---- sun & time
  function setSun(elevDeg) {
    const az = WORLD.sunAzimuthDeg * DEG, el = elevDeg * DEG;
    sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    const dusk = clamp(1 - elevDeg / 16, 0, 1);
    skyUni.dusk.value = dusk; seaUni.dusk.value = dusk;
    sun.color.setHSL(0.075 - dusk * 0.03, 0.92, 0.66 - dusk * 0.1);
    sun.intensity = lerp(2.9, 1.9, dusk);
    hemi.intensity = lerp(1.18, 0.88, dusk);
    hemi.color.setHSL(0.62, 0.55, lerp(0.74, 0.55, dusk));
    const fog = new THREE.Color().setHSL(0.065 - dusk * 0.015, 0.78, lerp(0.68, 0.52, dusk));
    scene.fog.color.copy(fog);
    seaUni.fogColor.value.copy(fog);
    return sunDir;
  }
  setSun(11);

  function update(t, dt, planePos) {
    seaUni.time.value = t;
    cloudGroup.rotation.y = t * 0.0022;
    // smoke: each particle loops up the column, leaning with the wind
    for (let i = 0; i < SMOKE; i++) {
      const life = (smokeSeed[i * 2] + t * 0.028) % 1;
      const swirl = smokeSeed[i * 2 + 1] * 6.283 + life * 5.2;
      const spread = 15 + life * 135;
      smokePos[i * 3] = volc.x + Math.cos(swirl) * spread * 0.8 + life * 260;
      smokePos[i * 3 + 1] = craterY + 26 + life * 460;
      smokePos[i * 3 + 2] = volc.z + Math.sin(swirl) * spread * 0.8 + life * 90;
    }
    smokeGeo.attributes.position.needsUpdate = true;
    lava.material.color.setHSL(0.045, 1, 0.52 + Math.sin(t * 2.3) * 0.06);
    lavaLight.intensity = 2.1 + Math.sin(t * 2.3) * 0.5;
    for (const b of balloons) {
      b.group.position.set(
        b.base.x + Math.sin(t * 0.05 + b.phase) * 46,
        b.base.y + Math.sin(t * 0.24 + b.phase * 2) * 7,
        b.base.z + Math.cos(t * 0.04 + b.phase) * 46);
      b.group.rotation.y = t * 0.03 + b.phase;
      b.burner.scale.setScalar(1 + Math.max(0, Math.sin(t * 1.4 + b.phase * 3)) * 0.8);
    }
    for (const flock of flocks) {
      for (const bird of flock.birds) {
        const a = t * flock.speed + bird.off;
        const r = flock.radius + bird.lane;
        bird.g.position.set(flock.cx + Math.cos(a) * r,
          flock.cy + Math.sin(t * 0.7 + bird.flap) * 6, flock.cz + Math.sin(a) * r);
        bird.g.rotation.y = -a - Math.PI / 2 + Math.PI;
        const flap = Math.sin(t * 9 + bird.flap) * 0.75;
        bird.wl.rotation.z = flap; bird.wr.rotation.z = -flap;
      }
    }
    if (planePos) {
      sun.position.copy(planePos).addScaledVector(sunDir, 1100);
      sun.target.position.copy(planePos);
      sky.position.copy(planePos);
    }
  }

  return { group, sunDir, setSun, update, balloons };
}

// ---- home runway

function buildRunway(group, rng) {
  const y = RUNWAY.plateau;
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(RUNWAY.width, RUNWAY.length),
    new THREE.MeshStandardMaterial({ color: 0x3d3a44, roughness: 0.95 }));
  asphalt.rotation.x = -Math.PI / 2;
  asphalt.position.set(RUNWAY.x, y + 0.07, RUNWAY.z);
  asphalt.receiveShadow = true;
  group.add(asphalt);
  const apron = new THREE.Mesh(new THREE.PlaneGeometry(120, 190),
    new THREE.MeshStandardMaterial({ color: 0x55505e, roughness: 1 }));
  apron.rotation.x = -Math.PI / 2;
  apron.position.set(88, y + 0.05, 40);
  apron.receiveShadow = true;
  group.add(apron);

  const paint = new THREE.MeshBasicMaterial({ color: 0xf6efdd });
  const stripe = (w, l, x, z) => {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(w, l), paint);
    s.rotation.x = -Math.PI / 2; s.position.set(x, y + 0.12, z);
    group.add(s);
  };
  for (let z = -RUNWAY.length / 2 + 26; z < RUNWAY.length / 2 - 10; z += 34) stripe(1.1, 17, 0, z);
  for (const endZ of [-RUNWAY.length / 2 + 7, RUNWAY.length / 2 - 7])
    for (let i = -3; i <= 3; i++) stripe(2.2, 11, i * 3.9, endZ);
  stripe(0.7, RUNWAY.length, -RUNWAY.width / 2 + 1.2, 0);
  stripe(0.7, RUNWAY.length, RUNWAY.width / 2 - 1.2, 0);

  // edge lights: amber along the strip, green at the thresholds
  const lightGeo = new THREE.SphereGeometry(0.55, 8, 6);
  const amber = new THREE.MeshBasicMaterial({ color: 0xffc84d });
  const green = new THREE.MeshBasicMaterial({ color: 0x39e88a });
  for (let z = -RUNWAY.length / 2; z <= RUNWAY.length / 2; z += 31.7) {
    for (const sx of [-1, 1]) {
      const bulb = new THREE.Mesh(lightGeo,
        Math.abs(z) > RUNWAY.length / 2 - 2 ? green : amber);
      bulb.position.set(sx * (RUNWAY.width / 2 + 2.4), y + 0.8, z);
      group.add(bulb);
    }
  }

  // control tower with a lit glass cab
  const tower = new THREE.Group();
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 5.6, 30, 10),
    new THREE.MeshStandardMaterial({ color: 0xe8ddc8, roughness: 0.85 }));
  shaft.position.y = 15; shaft.castShadow = true;
  tower.add(shaft);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 6.2, 5.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x22384a, roughness: 0.25, metalness: 0.4,
      emissive: 0xffb45e, emissiveIntensity: 0.55 }));
  cab.position.y = 32.6;
  tower.add(cab);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(8.6, 3.6, 10),
    new THREE.MeshStandardMaterial({ color: 0xb5502e, roughness: 0.9 }));
  roof.position.y = 37.2; roof.castShadow = true;
  tower.add(roof);
  const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.8, 8, 6),
    new THREE.MeshBasicMaterial({ color: 0xff4444 }));
  beacon.position.y = 39.6;
  tower.add(beacon);
  tower.position.set(64, y, -88);
  group.add(tower);

  // two hangars with curved roofs, doors facing the apron
  for (const [hx, hz, hue] of [[96, 6, 0x2e7f86], [96, 84, 0xc96a34]]) {
    const hangar = new THREE.Group();
    hangar.add(box(34, 11, 44, 0xd9cdb4, 0, 5.5, 0));
    const roofH = new THREE.Mesh(
      new THREE.CylinderGeometry(17.5, 17.5, 44, 14, 1, false, 0, Math.PI),
      new THREE.MeshStandardMaterial({ color: hue, roughness: 0.7, side: THREE.DoubleSide }));
    roofH.rotation.z = Math.PI / 2; roofH.rotation.y = Math.PI / 2;
    roofH.position.y = 11; roofH.castShadow = true;
    hangar.add(roofH);
    hangar.add(box(1.2, 9.5, 30, 0x4a4238, -17.2, 4.8, 0));
    hangar.position.set(hx, y, hz);
    group.add(hangar);
  }

  // windsock, fuel drums and crates for scale
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 11, 6),
    new THREE.MeshStandardMaterial({ color: 0xcccccc, roughness: 0.6 }));
  pole.position.set(-34, y + 5.5, -40);
  group.add(pole);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(1.5, 7, 10, 1, true),
    new THREE.MeshStandardMaterial({ color: 0xff7a2e, roughness: 0.8, side: THREE.DoubleSide }));
  sock.rotation.z = Math.PI / 2 - 0.18;
  sock.position.set(-30.6, y + 10.6, -40);
  group.add(sock);
  for (let i = 0; i < 7; i++)
    group.add(box(2.6, 2.6, 2.6, [0x9a6a42, 0x7a8a5a, 0xb5502e][i % 3],
      52 + rng() * 22, y + 1.3, 96 + rng() * 30));
  for (let i = 0; i < 5; i++) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 3, 10),
      new THREE.MeshStandardMaterial({ color: [0xc23b2e, 0x2e6ea8, 0xe0a83a][i % 3], roughness: 0.6 }));
    drum.position.set(46 + i * 3.1, y + 1.5, -52);
    drum.castShadow = true;
    group.add(drum);
  }
}

// ---- rings

/** Build the golden rings for a mission route; returns handles for flight.js. */
export function buildRings(scene, mission) {
  const group = new THREE.Group();
  scene.add(group);
  const R = mission.ringRadius;
  const rings = mission.rings.map((p, i) => {
    const pos = new THREE.Vector3(p[0], p[1], p[2]);
    const next = mission.rings[i + 1];
    const prev = mission.rings[i - 1];
    const aim = next ? new THREE.Vector3(next[0], next[1], next[2])
      : new THREE.Vector3(RUNWAY.x, 60, RUNWAY.z);
    const from = prev ? new THREE.Vector3(prev[0], prev[1], prev[2])
      : new THREE.Vector3(RUNWAY.x, 60, RUNWAY.z);
    const normal = aim.sub(from).normalize(); // direction of travel through the ring
    const holder = new THREE.Group();
    holder.position.copy(pos);
    holder.lookAt(pos.clone().add(normal));
    const torus = new THREE.Mesh(
      new THREE.TorusGeometry(R, 1.15, 12, 56),
      new THREE.MeshStandardMaterial({ color: 0xffc84d, emissive: 0xff9a1e,
        emissiveIntensity: 1.5, roughness: 0.3, metalness: 0.55, transparent: true }));
    holder.add(torus);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 40),
      new THREE.MeshBasicMaterial({ color: 0xffd97a, transparent: true, opacity: 0.1,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    holder.add(disc);
    for (let k = 0; k < 4; k++) {
      const stud = new THREE.Mesh(new THREE.SphereGeometry(1.25, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xfff0c0 }));
      const a = k * Math.PI / 2 + Math.PI / 4;
      stud.position.set(Math.cos(a) * R, Math.sin(a) * R, 0);
      holder.add(stud);
    }
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(R * 0.94, R * 0.94, 760, 24, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffc84d, transparent: true, opacity: 0.03,
        side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    beacon.position.copy(pos); beacon.position.y += 240;
    beacon.visible = false;
    group.add(holder, beacon);
    return { pos, normal, holder, torus, disc, beacon, done: false, missed: false };
  });

  function setActive(index) {
    rings.forEach((ring, i) => {
      ring.beacon.visible = i === index;
      if (ring.done) {
        ring.torus.material.emissive.set(0x18b894);
        ring.torus.material.color.set(0x2ee6c8);
        ring.torus.material.emissiveIntensity = 0.55;
        ring.torus.material.opacity = 0.32;
        ring.disc.material.opacity = 0.03;
      } else if (i === index) {
        ring.torus.material.opacity = 1;
        ring.torus.material.emissive.set(0xff9a1e);
        ring.torus.material.color.set(0xffd97a);
        ring.torus.material.emissiveIntensity = 2.1;
        ring.disc.material.opacity = 0.16;
      } else {
        ring.torus.material.opacity = 0.92;
        ring.torus.material.emissive.set(0xb5761e);
        ring.torus.material.color.set(0xd9a44a);
        ring.torus.material.emissiveIntensity = 0.65;
        ring.disc.material.opacity = 0.05;
      }
    });
  }
  setActive(0);

  function update(t) {
    rings.forEach((ring, i) => {
      ring.holder.rotation.z = Math.sin(t * 0.6 + i) * 0.02;
      if (ring.beacon.visible) {
        const pulse = 1 + Math.sin(t * 3.2) * 0.035;
        ring.torus.scale.setScalar(pulse);
        ring.disc.material.opacity = 0.13 + Math.sin(t * 3.2) * 0.05;
      }
    });
  }

  return { group, rings, setActive, update,
    dispose() { scene.remove(group); } };
}
