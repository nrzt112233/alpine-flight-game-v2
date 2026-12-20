// Sunfall Skies — the aeroplane: a cream-and-teal low-wing tourer from
// primitives — glass canopy, three-blade prop + disc, spatted gear, nav
// lights, moving control surfaces, vortex trails, live six-pack panel.
// Nose points down -Z.

import { clamp, lerp, DEG } from './rng.js';

const THREE = window.THREE;

const CREAM = 0xf5e7c9, TEAL = 0x17877c, TEAL_DARK = 0x0f5f58, ORANGE = 0xff7a2e;

function mat(color, rough = 0.55, metal = 0.08) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}
function part(geo, material, x, y, z) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  return m;
}

export function buildAircraft() {
  const g = new THREE.Group();
  const cream = mat(CREAM, 0.42), teal = mat(TEAL, 0.45), dark = mat(0x2c2c34, 0.8);

  // fuselage: a lathe profile gives the teardrop tourer shape in one piece
  const profile = [
    [0.02, -4.35], [0.42, -4.2], [0.72, -3.8], [0.88, -3.1], [0.95, -2.2],
    [0.98, -1.2], [0.94, -0.2], [0.82, 0.9], [0.62, 2.0], [0.42, 3.0],
    [0.26, 3.9], [0.13, 4.6], [0.02, 4.95],
  ].map(([r, z]) => new THREE.Vector2(r, z));
  // split at the panel line so the cockpit camera can hide the rear shell
  // (a solid lathe would otherwise fill the pilot's view) and keep the nose
  const noseProfile = profile.filter((p) => p.y <= -1.2);
  noseProfile.push(new THREE.Vector2(0.97, -1.2));
  const rearProfile = [new THREE.Vector2(0.97, -1.2),
    ...profile.filter((p) => p.y > -1.2)];
  const fuselage = part(new THREE.LatheGeometry(noseProfile, 26), cream, 0, 0, 0);
  const fuselageRear = part(new THREE.LatheGeometry(rearProfile, 26), cream, 0, 0, 0);
  for (const shell of [fuselage, fuselageRear]) {
    shell.rotation.x = Math.PI / 2;       // lathe axis Y -> body axis Z
    shell.scale.set(0.92, 1, 1.06);
    g.add(shell);
  }
  // teal belly band and cheatline stripes
  const belly = part(new THREE.SphereGeometry(0.99, 24, 16), teal, 0, -0.34, -0.7);
  belly.scale.set(0.9, 0.78, 2.6);
  g.add(belly);
  for (const sx of [-1, 1]) {
    const stripe = part(new THREE.BoxGeometry(0.04, 0.17, 5.6), mat(ORANGE, 0.5), sx * 0.9, 0.12, 0.5);
    stripe.rotation.x = 0.045;
    g.add(stripe);
  }
  // engine cowling intakes and exhaust
  for (const sx of [-1, 1])
    g.add(part(new THREE.BoxGeometry(0.34, 0.3, 0.5), dark, sx * 0.48, -0.28, -3.95));
  const exhaust = part(new THREE.CylinderGeometry(0.09, 0.11, 0.8, 8), mat(0x6a5a4a, 0.7, 0.5), 0.55, -0.72, -3.4);
  exhaust.rotation.x = Math.PI / 2.4;
  g.add(exhaust);

  // main wing: two tapered panels with dihedral, teal tips, moving ailerons
  const ailerons = [];
  for (const sx of [-1, 1]) {
    const wing = new THREE.Group();
    wing.position.set(sx * 0.55, -0.52, -0.55);
    wing.rotation.z = sx * 4.5 * DEG;
    const panel = part(new THREE.BoxGeometry(4.9, 0.17, 1.72), cream, sx * 2.45, 0, 0);
    panel.scale.z = 1; panel.geometry.translate(0, 0, 0);
    wing.add(panel);
    const tip = part(new THREE.SphereGeometry(0.86, 14, 10), teal, sx * 4.92, 0, 0.02);
    tip.scale.set(0.55, 0.12, 1.0);
    wing.add(tip);
    const tipStripe = part(new THREE.BoxGeometry(1.15, 0.19, 1.74), teal, sx * 4.25, 0, 0);
    wing.add(tipStripe);
    const ailPivot = new THREE.Group();
    ailPivot.position.set(sx * 3.55, 0, 0.86);
    const ail = part(new THREE.BoxGeometry(2.5, 0.09, 0.52), teal, 0, 0, 0.26);
    ailPivot.add(ail);
    wing.add(ailPivot);
    ailerons.push({ pivot: ailPivot, side: sx });
    // flap inboard
    wing.add(part(new THREE.BoxGeometry(1.7, 0.09, 0.5), mat(0xe6d3ac, 0.5), sx * 1.25, -0.02, 1.08));
    g.add(wing);
  }

  // tail: fin, rudder, tailplane, elevator
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0); finShape.lineTo(1.9, 0.25); finShape.lineTo(1.55, 1.85);
  finShape.quadraticCurveTo(0.9, 2.25, 0.25, 1.9); finShape.lineTo(-0.35, 0.4); finShape.closePath();
  const fin = part(new THREE.ExtrudeGeometry(finShape, { depth: 0.14, bevelEnabled: false }), teal, -0.07, 0.25, 3.05);
  fin.rotation.y = Math.PI / 2;
  g.add(fin);
  const rudderPivot = new THREE.Group();
  rudderPivot.position.set(0, 0.35, 4.72);
  rudderPivot.add(part(new THREE.BoxGeometry(0.11, 1.75, 0.78), mat(ORANGE, 0.5), 0, 0.82, 0.36));
  g.add(rudderPivot);
  for (const sx of [-1, 1]) {
    const stab = part(new THREE.BoxGeometry(2.05, 0.11, 1.05), cream, sx * 1.12, 0.32, 4.35);
    stab.rotation.z = sx * 3 * DEG;
    g.add(stab);
  }
  const elevatorPivot = new THREE.Group();
  elevatorPivot.position.set(0, 0.32, 4.88);
  elevatorPivot.add(part(new THREE.BoxGeometry(4.1, 0.08, 0.55), teal, 0, 0, 0.27));
  g.add(elevatorPivot);

  // canopy glass + frames (grouped so the cockpit camera can hide them)
  const canopyGroup = new THREE.Group();
  const canopy = part(new THREE.SphereGeometry(0.92, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0x9fd4e8, roughness: 0.08, metalness: 0.1,
      transparent: true, opacity: 0.34 }), 0, 0.62, -0.85);
  canopy.scale.set(0.88, 0.78, 1.85);
  canopy.castShadow = false;
  canopyGroup.add(canopy);
  for (const fz of [-2.05, -0.85, 0.38]) {
    const frame = part(new THREE.TorusGeometry(0.84, 0.038, 8, 24, Math.PI), teal, 0, 0.6, fz);
    frame.scale.set(0.94, 0.86, 1);
    canopyGroup.add(frame);
  }
  g.add(canopyGroup);

  // propeller: spinner, three blades, translucent disc
  const prop = new THREE.Group();
  prop.position.set(0, 0, -4.42);
  const spinner = part(new THREE.ConeGeometry(0.34, 0.95, 16), teal, 0, 0, -0.32);
  spinner.rotation.x = -Math.PI / 2;
  prop.add(spinner);
  for (let i = 0; i < 3; i++) {
    const blade = part(new THREE.BoxGeometry(0.21, 1.62, 0.06), mat(0x33302c, 0.5), 0, 1.02, 0);
    blade.rotation.y = 0.5;
    const holder = new THREE.Group();
    holder.rotation.z = i * (Math.PI * 2 / 3);
    const tipPaint = part(new THREE.BoxGeometry(0.22, 0.34, 0.065), mat(0xffc84d, 0.5), 0, 1.68, 0);
    tipPaint.rotation.y = 0.5;
    holder.add(blade, tipPaint);
    prop.add(holder);
  }
  g.add(prop);
  const discCanvas = document.createElement('canvas');
  discCanvas.width = discCanvas.height = 256;
  const dg = discCanvas.getContext('2d');
  const grad = dg.createRadialGradient(128, 128, 18, 128, 128, 128);
  grad.addColorStop(0, 'rgba(40,36,32,0)');
  grad.addColorStop(0.55, 'rgba(40,36,32,0.20)');
  grad.addColorStop(0.92, 'rgba(40,36,32,0.34)');
  grad.addColorStop(1, 'rgba(40,36,32,0)');
  dg.fillStyle = grad; dg.fillRect(0, 0, 256, 256);
  const propDisc = new THREE.Mesh(new THREE.CircleGeometry(1.92, 36),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(discCanvas),
      transparent: true, depthWrite: false, side: THREE.DoubleSide }));
  propDisc.position.set(0, 0, -4.46);
  g.add(propDisc);

  // landing gear with wheel spats
  for (const sx of [-1, 1]) {
    const leg = part(new THREE.CylinderGeometry(0.09, 0.11, 1.25, 8), mat(0xb8b0a0, 0.4, 0.6), sx * 1.55, -1.25, -0.75);
    leg.rotation.z = sx * 0.22;
    g.add(leg);
    const spat = part(new THREE.SphereGeometry(0.62, 16, 12), teal, sx * 1.72, -1.92, -0.72);
    spat.scale.set(0.42, 0.85, 1.65);
    g.add(spat);
    const wheel = part(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 16), dark, sx * 1.72, -2.14, -0.72);
    wheel.rotation.z = Math.PI / 2;
    g.add(wheel);
  }
  const noseLeg = part(new THREE.CylinderGeometry(0.08, 0.09, 1.15, 8), mat(0xb8b0a0, 0.4, 0.6), 0, -1.3, -3.15);
  g.add(noseLeg);
  const noseSpat = part(new THREE.SphereGeometry(0.5, 14, 10), teal, 0, -1.95, -3.12);
  noseSpat.scale.set(0.4, 0.8, 1.5);
  g.add(noseSpat);
  const noseWheel = part(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 14), dark, 0, -2.2, -3.12);
  noseWheel.rotation.z = Math.PI / 2;
  g.add(noseWheel);

  // nav lights: red port, green starboard, white tail strobe
  const navL = part(new THREE.SphereGeometry(0.13, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff2a2a }), -5.62, -0.1, -0.55);
  const navR = part(new THREE.SphereGeometry(0.13, 8, 8), new THREE.MeshBasicMaterial({ color: 0x2aff66 }), 5.62, -0.1, -0.55);
  const strobe = part(new THREE.SphereGeometry(0.11, 8, 8), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, 0.55, 5.15);
  g.add(navL, navR, strobe);
  const pitot = part(new THREE.CylinderGeometry(0.03, 0.03, 0.9, 6), dark, -3.4, -0.85, -1.5);
  pitot.rotation.x = Math.PI / 2;
  g.add(pitot);
  const antenna = part(new THREE.CylinderGeometry(0.02, 0.035, 0.85, 5), dark, 0, 1.55, 0.9);
  antenna.rotation.x = 0.35;
  g.add(antenna);

  const cockpit = buildCockpit();
  g.add(cockpit.group);

  // wingtip vortex trails: fading point ribbons left in world space
  const trails = [-1, 1].map(() => makeTrail());

  let propAngle = 0;
  return {
    group: g, prop, propDisc, canopy, canopyGroup, cockpit,
    /** input: {pitch, roll} in [-1,1]; state drives prop, surfaces, strobe. */
    animate(dt, input, throttle, t) {
      propAngle += dt * (6 + throttle * 95);
      prop.rotation.z = propAngle;
      propDisc.material.opacity = clamp(throttle * 1.15, 0.12, 1);
      prop.visible = throttle < 0.55;
      for (const a of ailerons) a.pivot.rotation.x = -input.roll * 0.5 * a.side;
      elevatorPivot.rotation.x = input.pitch * 0.45;
      rudderPivot.rotation.y = -input.roll * 0.3;
      cockpit.stick.rotation.x = -input.pitch * 0.32;
      cockpit.stick.rotation.z = -input.roll * 0.38;
      const flash = (t % 1.1) < 0.07 || ((t + 0.16) % 1.1) < 0.07;
      strobe.material.color.setHex(flash ? 0xffffff : 0x554444);
      navL.material.color.setHex(0xff2a2a); navR.material.color.setHex(0x2aff66);
    },
    /** Freeze the prop at a photogenic angle for screenshot scenes. */
    poseProp(angle) { prop.rotation.z = angle; prop.visible = true; propDisc.material.opacity = 0.55; },
    updateTrails(load, dt) {
      g.updateMatrixWorld();
      trails.forEach((trail, i) => {
        const tip = new THREE.Vector3(i === 0 ? -5.55 : 5.55, -0.12, -0.3)
          .applyMatrix4(g.matrixWorld);
        trail.push(tip, load, dt);
      });
    },
    /** Cockpit view hides canopy, rear shell and belly so the panel reads. */
    setCockpitView(on) {
      canopyGroup.visible = !on;
      fuselageRear.visible = !on;
      belly.visible = !on;
      if (on) prop.visible = false;
    },
    attachTrails(scene) { for (const tr of trails) scene.add(tr.points); },
    clearTrails() { for (const tr of trails) tr.clear(); },
  };
}

function makeTrail() {
  const N = 110;
  const pos = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({
    size: 2.1, vertexColors: true, transparent: true, opacity: 0.55,
    depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true }));
  points.frustumCulled = false;
  const history = [];
  return {
    points,
    push(p, load, dt) {
      history.unshift({ p: p.clone(), a: clamp(load, 0, 1) });
      if (history.length > N) history.pop();
      for (let i = 0; i < N; i++) {
        const h = history[Math.min(i, history.length - 1)] || { p, a: 0 };
        pos[i * 3] = h.p.x; pos[i * 3 + 1] = h.p.y - i * dt * 1.6; pos[i * 3 + 2] = h.p.z;
        const fade = h.a * Math.max(0, 1 - i / N) * 0.85;
        col[i * 3] = fade; col[i * 3 + 1] = fade * 0.92; col[i * 3 + 2] = fade * 0.8;
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.color.needsUpdate = true;
    },
    clear() { history.length = 0; },
  };
}

// ---- cockpit kit

function buildCockpit() {
  const group = new THREE.Group();
  const tubMat = mat(0x3a3f4a, 0.9), seatMat = mat(0x7a4a34, 0.95);
  const floor = part(new THREE.BoxGeometry(1.5, 0.1, 3.4), tubMat, 0, -0.62, -0.3);
  group.add(floor);
  for (const sx of [-1, 1]) {
    const seat = part(new THREE.BoxGeometry(0.62, 0.16, 0.62), seatMat, sx * 0.42, -0.28, 0.55);
    const back = part(new THREE.BoxGeometry(0.62, 1.05, 0.16), seatMat, sx * 0.42, 0.22, 0.92);
    back.rotation.x = 0.16;
    group.add(seat, back);
    group.add(part(new THREE.BoxGeometry(0.16, 0.5, 2.6), tubMat, sx * 0.78, -0.25, -0.4));
  }
  // instrument panel with a live canvas texture
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = 460;
  const texture = new THREE.CanvasTexture(canvas);
  if (texture.colorSpace !== undefined && THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
  const panel = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.7, 0.09),
    [tubMat, tubMat, tubMat, tubMat,
     new THREE.MeshBasicMaterial({ map: texture }), tubMat]);
  panel.position.set(0, 0.64, -1.38);
  panel.rotation.x = -0.13;
  group.add(panel);
  const glare = part(new THREE.BoxGeometry(1.56, 0.06, 0.3), mat(0x22252e, 0.95), 0, 1.04, -1.3);
  glare.rotation.x = 0.1;
  group.add(glare);
  // centre stick with a wooden grip
  const stick = new THREE.Group();
  stick.position.set(0, -0.12, -0.55);
  const shaft = part(new THREE.CylinderGeometry(0.035, 0.05, 0.72, 8), mat(0x22252e, 0.7), 0, 0.36, 0);
  const grip = part(new THREE.SphereGeometry(0.09, 10, 8), mat(0x9a6a42, 0.8), 0, 0.74, 0);
  grip.scale.set(1, 1.5, 1);
  stick.add(shaft, grip);
  group.add(stick);
  // throttle quadrant on the left console
  const quad = part(new THREE.BoxGeometry(0.14, 0.3, 0.7), tubMat, -0.72, 0.42, -0.85);
  group.add(quad);
  const thrLever = part(new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6), mat(0x22252e, 0.7), -0.72, 0.68, -0.85);
  group.add(thrLever);
  const thrKnob = part(new THREE.SphereGeometry(0.075, 10, 8), mat(0x111111, 0.6), -0.72, 0.9, -0.85);
  group.add(thrKnob);

  const ctx = canvas.getContext('2d');
  return {
    group, stick,
    setThrottle(v) {
      thrLever.rotation.x = lerp(0.65, -0.65, v);
      thrKnob.position.z = -0.85 + Math.sin(thrLever.rotation.x) * -0.42;
      thrKnob.position.y = 0.68 + Math.cos(thrLever.rotation.x) * 0.24;
    },
    /** Redraw the six-pack. state: speedKmh, altM, pitch, roll, heading, rpm, fuel, stall, lowFuel */
    drawPanel(s) {
      drawPanel(ctx, canvas.width, canvas.height, s);
      texture.needsUpdate = true;
    },
  };
}

function gaugeFace(g, x, y, r, label) {
  g.save();
  g.beginPath(); g.arc(x, y, r, 0, 6.284);
  g.fillStyle = '#14161c'; g.fill();
  g.lineWidth = 5; g.strokeStyle = '#4a505e'; g.stroke();
  g.beginPath(); g.arc(x, y, r - 7, 0, 6.284);
  g.strokeStyle = 'rgba(255,220,170,0.25)'; g.lineWidth = 1.5; g.stroke();
  g.fillStyle = '#ffd9a8'; g.font = `600 ${Math.round(r * 0.24)}px system-ui, sans-serif`;
  g.textAlign = 'center';
  g.fillText(label, x, y + r * 0.62);
  g.restore();
}
function needle(g, x, y, r, frac, color = '#ffc84d') {
  const a = Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
  g.save();
  g.strokeStyle = color; g.lineWidth = 6; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(x - Math.cos(a) * r * 0.18, y - Math.sin(a) * r * 0.18);
  g.lineTo(x + Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8);
  g.stroke();
  g.beginPath(); g.arc(x, y, 9, 0, 6.284); g.fillStyle = '#e8ddc8'; g.fill();
  g.restore();
}
function ticks(g, x, y, r, n, labels) {
  g.save();
  g.fillStyle = '#f3e5c8'; g.strokeStyle = '#f3e5c8';
  g.font = `600 ${Math.round(r * 0.26)}px system-ui, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * 0.75 + (i / n) * Math.PI * 1.5;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * r * 0.86, y + Math.sin(a) * r * 0.86);
    g.lineTo(x + Math.cos(a) * r * 0.97, y + Math.sin(a) * r * 0.97);
    g.stroke();
    if (labels && labels[i] !== undefined)
      g.fillText(labels[i], x + Math.cos(a) * r * 0.66, y + Math.sin(a) * r * 0.66);
  }
  g.restore();
}

function drawPanel(g, W, H, s) {
  g.fillStyle = '#262a34'; g.fillRect(0, 0, W, H);
  const grad = g.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, 'rgba(255,190,120,0.14)'); grad.addColorStop(1, 'rgba(0,0,0,0.25)');
  g.fillStyle = grad; g.fillRect(0, 0, W, H);
  const r = 104, ys = [128, 336], xs = [150, 392, 634, 876];
  // airspeed (km/h)
  gaugeFace(g, xs[0], ys[0], r, 'km/h'); ticks(g, xs[0], ys[0], r, 8, ['0', '', '100', '', '200', '', '300', '', '']);
  needle(g, xs[0], ys[0], r, s.speedKmh / 360);
  // attitude ball
  g.save();
  g.beginPath(); g.arc(xs[1], ys[0], r, 0, 6.284); g.clip();
  g.translate(xs[1], ys[0]); g.rotate(-s.roll);
  const py = clamp(s.pitch / DEG, -30, 30) * 2.6;
  g.fillStyle = '#3a7bd5'; g.fillRect(-r * 1.6, -r * 1.6 + py, r * 3.2, r * 1.6);
  g.fillStyle = '#8a5a34'; g.fillRect(-r * 1.6, py, r * 3.2, r * 1.6);
  g.fillStyle = '#fff'; g.fillRect(-r * 1.6, py - 2, r * 3.2, 4);
  g.restore();
  gaugeFace(g, xs[1], ys[0], r, '');
  g.save(); g.strokeStyle = '#ffc84d'; g.lineWidth = 7; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(xs[1] - 58, ys[0]); g.lineTo(xs[1] - 18, ys[0]); g.lineTo(xs[1], ys[0] + 14);
  g.lineTo(xs[1] + 18, ys[0]); g.lineTo(xs[1] + 58, ys[0]); g.stroke(); g.restore();
  // altimeter (metres, one sweep = 1000 m)
  gaugeFace(g, xs[2], ys[0], r, 'ALT m'); ticks(g, xs[2], ys[0], r, 10, ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '']);
  needle(g, xs[2], ys[0], r, (s.altM % 1000) / 1000);
  needle(g, xs[2], ys[0], r * 0.62, clamp(s.altM / 3000, 0, 1), '#2ee6c8');
  // heading compass card
  gaugeFace(g, xs[3], ys[0], r, 'HDG');
  g.save(); g.translate(xs[3], ys[0]); g.rotate(-s.heading * DEG);
  g.fillStyle = '#f3e5c8'; g.font = '700 34px system-ui, sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [txt, deg] of [['N', 0], ['E', 90], ['S', 180], ['W', 270]]) {
    const a = deg * DEG;
    g.fillStyle = txt === 'N' ? '#ff7a5c' : '#f3e5c8';
    g.fillText(txt, Math.sin(a) * r * 0.68, -Math.cos(a) * r * 0.68);
  }
  g.restore();
  g.save(); g.fillStyle = '#ffc84d';
  g.beginPath(); g.moveTo(xs[3], ys[0] - r + 8); g.lineTo(xs[3] - 11, ys[0] - r + 30);
  g.lineTo(xs[3] + 11, ys[0] - r + 30); g.closePath(); g.fill(); g.restore();
  // RPM, fuel, and a small slip ball + warning lamps row
  gaugeFace(g, xs[0], ys[1], r, 'RPM x100'); ticks(g, xs[0], ys[1], r, 6, ['0', '', '10', '', '20', '', '30']);
  needle(g, xs[0], ys[1], r, s.rpm);
  gaugeFace(g, xs[1], ys[1], r, 'FUEL'); ticks(g, xs[1], ys[1], r, 4, ['E', '', '½', '', 'F']);
  needle(g, xs[1], ys[1], r, s.fuel, s.lowFuel ? '#ff5545' : '#ffc84d');
  gaugeFace(g, xs[2], ys[1], r, 'OIL °C'); ticks(g, xs[2], ys[1], r, 4, ['40', '', '90', '', '140']);
  needle(g, xs[2], ys[1], r, 0.32 + s.rpm * 0.42);
  // annunciator lamps
  const lamps = [['STALL', s.stall, '#ff3b30'], ['LOW FUEL', s.lowFuel, '#ffb03a'],
                 ['GEAR', true, '#39e88a'], ['SUNSET', true, '#ff9a3c']];
  lamps.forEach(([txt, on, color], i) => {
    const lx = xs[3] - 78 + (i % 2) * 160, ly = ys[1] - 52 + Math.floor(i / 2) * 104;
    g.save();
    g.fillStyle = on ? color : '#333844';
    g.beginPath(); g.roundRect(lx - 72, ly - 34, 144, 68, 10); g.fill();
    g.fillStyle = on ? '#241408' : '#7a8090';
    g.font = '800 27px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(txt, lx, ly + 2);
    g.restore();
  });
}
