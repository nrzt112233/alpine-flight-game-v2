// Sunfall Skies — 2D HUD over the 3D view: compass ribbon, airspeed and
// altitude tapes (speed/altitude/heading always on screen), attitude ball,
// circular minimap, score/combo, throttle/fuel/hull bars, banners,
// warnings, damage vignette. Pure canvas; draw() takes a plain view object.

import { ISLANDS, RUNWAY } from './config.js';
import { clamp, DEG } from './rng.js';

const INK = '#fff7ea', DIM = '#ffd9a8', GOLD = '#ffc84d', TEAL = '#2ee6c8', RED = '#ff5545';
const FONT = '"Avenir Next","Segoe UI",system-ui,sans-serif';

function panel(g, x, y, w, h, r = 12) {
  g.beginPath(); g.roundRect(x, y, w, h, r);
  g.fillStyle = 'rgba(22,14,38,0.55)'; g.fill();
  g.strokeStyle = 'rgba(255,200,110,0.35)'; g.lineWidth = 1; g.stroke();
}
function text(g, str, x, y, size, color = INK, align = 'center', weight = 700) {
  g.font = `${weight} ${size}px ${FONT}`;
  g.textAlign = align; g.textBaseline = 'middle';
  g.fillStyle = 'rgba(20,8,20,0.75)';
  g.fillText(str, x + 1.5, y + 1.5);
  g.fillStyle = color;
  g.fillText(str, x, y);
}

export function drawHud(g, W, H, view) {
  const s = view.state;
  const heading = view.headingDeg;
  const speedKmh = s.speed * 3.6;
  g.clearRect(0, 0, W, H);

  // damage vignette
  const hurt = clamp((1 - s.hull) * 0.75 + view.hurtFlash, 0, 0.85);
  if (hurt > 0.02) {
    const vg = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.72);
    vg.addColorStop(0, 'rgba(200,30,20,0)');
    vg.addColorStop(1, `rgba(200,30,20,${hurt})`);
    g.fillStyle = vg; g.fillRect(0, 0, W, H);
  }

  drawCompass(g, W, heading, view.targetBearing);
  drawTape(g, 48, H / 2, speedKmh, 20, 5, 'km/h', s.stall ? RED : INK);
  drawTape(g, W - 48, H / 2, s.pos.y, 50, 5, 'ALT m', INK, true);
  drawAttitude(g, 104, H - 118, 62, s.pitch, s.roll);
  drawMinimap(g, W - 118, H - 118, 92, view);
  drawBars(g, W, H, s);
  drawScore(g, W, view);
  drawObjective(g, view);

  // centre crosshair + target marker
  g.strokeStyle = 'rgba(255,247,234,0.8)'; g.lineWidth = 2;
  g.beginPath();
  g.moveTo(W / 2 - 16, H / 2); g.lineTo(W / 2 - 5, H / 2);
  g.moveTo(W / 2 + 5, H / 2); g.lineTo(W / 2 + 16, H / 2);
  g.moveTo(W / 2, H / 2 - 16); g.lineTo(W / 2, H / 2 - 5);
  g.moveTo(W / 2, H / 2 + 5); g.lineTo(W / 2, H / 2 + 16);
  g.stroke();
  if (view.target) {
    const { sx, sy, dist, behind } = view.target;
    const mx = clamp(sx, 70, W - 70), my = clamp(sy, 90, H - 90);
    g.save();
    g.translate(mx, my); g.rotate(Math.PI / 4);
    g.strokeStyle = GOLD; g.lineWidth = 3;
    g.strokeRect(-13, -13, 26, 26);
    g.restore();
    text(g, behind ? 'TURN BACK' : `${Math.round(dist)} m`, mx, my + 34, 15, GOLD);
  }

  // banner (ring results, objectives)
  if (view.banner && view.banner.alpha > 0.01) {
    g.save();
    g.globalAlpha = view.banner.alpha;
    text(g, view.banner.text, W / 2, H * 0.205, Math.min(44, W * 0.045), GOLD);
    if (view.banner.sub) text(g, view.banner.sub, W / 2, H * 0.205 + 38, 19, INK, 'center', 600);
    g.restore();
  }

  // warnings
  const blink = Math.floor(view.now * 2.4) % 2 === 0;
  let wy = H * 0.38;
  if (s.stall && blink) { text(g, '⚠ STALL', W / 2, wy, 30, RED); wy += 40; }
  if (s.fuel < 0.18 && blink) { text(g, '⚠ LOW FUEL', W / 2, wy, 24, '#ffb03a'); wy += 36; }
  if (view.muted) text(g, 'MUTED (M)', W / 2, 86, 13, DIM);

  if (s.elapsed < 14 && view.playing)
    text(g, 'W/S throttle · ←→ bank · ↑↓ pitch · drag mouse · C camera',
      W / 2, H - 26, 14, 'rgba(255,233,196,0.85)', 'center', 600);
}

function drawCompass(g, W, heading, targetBearing) {
  const w = Math.min(580, W * 0.46), x = W / 2 - w / 2, y = 16;
  panel(g, x, y, w, 44, 12);
  g.save();
  g.beginPath(); g.roundRect(x, y, w, 44, 12); g.clip();
  const pxPerDeg = w / 110;
  for (let d = -60; d <= 60; d += 5) {
    const hdg = Math.round((heading + d) / 5) * 5;
    const off = ((hdg - heading + 540) % 360) - 180;
    const tx = W / 2 + off * pxPerDeg;
    if (tx < x + 4 || tx > x + w - 4) continue;
    const major = ((hdg % 30) + 360) % 30 === 0;
    g.strokeStyle = 'rgba(255,240,210,0.85)'; g.lineWidth = major ? 2.4 : 1.2;
    g.beginPath(); g.moveTo(tx, y + 30); g.lineTo(tx, y + (major ? 16 : 23)); g.stroke();
    if (major) {
      const norm = ((hdg % 360) + 360) % 360;
      const label = { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[norm] || String(norm / 10);
      text(g, label, tx, y + 11, label.length === 1 ? 16 : 12,
        label === 'N' ? '#ff8a5c' : INK);
    }
  }
  if (targetBearing !== null && targetBearing !== undefined) {
    const off = ((targetBearing - heading + 540) % 360) - 180;
    const tx = clamp(W / 2 + off * pxPerDeg, x + 12, x + w - 12);
    g.fillStyle = GOLD;
    g.beginPath();
    g.moveTo(tx, y + 34); g.lineTo(tx - 7, y + 44); g.lineTo(tx + 7, y + 44);
    g.closePath(); g.fill();
  }
  g.restore();
  g.fillStyle = GOLD;
  g.beginPath();
  g.moveTo(W / 2, y + 46); g.lineTo(W / 2 - 8, y + 58); g.lineTo(W / 2 + 8, y + 58);
  g.closePath(); g.fill();
  text(g, `${String(Math.round(heading)).padStart(3, '0')}°`, W / 2, y + 72, 17, INK);
}

function drawTape(g, cx, cy, value, step, count, label, color, right = false) {
  const h = 252, w = 64, x = cx - w / 2, y = cy - h / 2;
  panel(g, x, y, w, h, 12);
  g.save();
  g.beginPath(); g.roundRect(x, y, w, h, 12); g.clip();
  const pxPerUnit = h / (step * count);
  const base = Math.round(value / step) * step;
  for (let i = -count; i <= count; i++) {
    const v = base + i * step;
    if (v < 0) continue;
    const ty = cy - (v - value) * pxPerUnit;
    g.strokeStyle = 'rgba(255,240,210,0.7)'; g.lineWidth = 1.6;
    g.beginPath();
    g.moveTo(right ? x + w - 16 : x + 4, ty);
    g.lineTo(right ? x + w - 4 : x + 16, ty);
    g.stroke();
    text(g, String(v), cx + (right ? -8 : 8), ty, 13, DIM);
  }
  g.restore();
  panel(g, x - 4, cy - 21, w + 8, 42, 9);
  text(g, String(Math.round(value)), cx, cy - 3, 24, color);
  text(g, label, cx, cy + 15, 10.5, DIM, 'center', 600);
}

function drawAttitude(g, cx, cy, r, pitch, roll) {
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, 6.284); g.clip();
  g.translate(cx, cy); g.rotate(-roll);
  const py = clamp(pitch / DEG, -32, 32) * (r / 26);
  const sky = g.createLinearGradient(0, -r, 0, py);
  sky.addColorStop(0, '#2c5aa8'); sky.addColorStop(1, '#7fb2e0');
  g.fillStyle = sky; g.fillRect(-r * 1.7, -r * 1.7 + py, r * 3.4, r * 1.7);
  const gnd = g.createLinearGradient(0, py, 0, r);
  gnd.addColorStop(0, '#a06a38'); gnd.addColorStop(1, '#5e3c20');
  g.fillStyle = gnd; g.fillRect(-r * 1.7, py, r * 3.4, r * 1.7);
  g.fillStyle = '#fff'; g.fillRect(-r * 1.7, py - 1.5, r * 3.4, 3);
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 2;
  for (const deg of [-20, -10, 10, 20]) {
    const ly = py - deg * (r / 26), lw = deg % 20 === 0 ? r * 0.42 : r * 0.26;
    g.beginPath(); g.moveTo(-lw, ly); g.lineTo(lw, ly); g.stroke();
  }
  g.restore();
  g.beginPath(); g.arc(cx, cy, r, 0, 6.284);
  g.strokeStyle = 'rgba(255,200,110,0.5)'; g.lineWidth = 2; g.stroke();
  g.strokeStyle = GOLD; g.lineWidth = 4; g.lineCap = 'round';
  g.beginPath();
  g.moveTo(cx - r * 0.62, cy); g.lineTo(cx - r * 0.2, cy); g.lineTo(cx, cy + r * 0.16);
  g.lineTo(cx + r * 0.2, cy); g.lineTo(cx + r * 0.62, cy);
  g.stroke();
  // bank pointer
  g.save(); g.translate(cx, cy); g.rotate(-roll);
  g.fillStyle = GOLD;
  g.beginPath(); g.moveTo(0, -r + 3); g.lineTo(-7, -r + 15); g.lineTo(7, -r + 15);
  g.closePath(); g.fill(); g.restore();
}

function drawMinimap(g, cx, cy, r, view) {
  const s = view.state;
  g.save();
  g.beginPath(); g.arc(cx, cy, r, 0, 6.284);
  g.fillStyle = 'rgba(16,34,58,0.62)'; g.fill();
  g.clip();
  const scale = r / 2500;
  const px = (x) => cx + (x - s.pos.x) * scale;
  const py = (z) => cy + (z - s.pos.z) * scale;
  for (const isl of ISLANDS) {
    g.beginPath();
    g.arc(px(isl.x), py(isl.z), Math.max(3, isl.r * scale), 0, 6.284);
    g.fillStyle = isl.kind === 'volcano' ? 'rgba(190,90,50,0.85)' : 'rgba(96,150,84,0.85)';
    g.fill();
  }
  g.fillStyle = '#fff';
  g.fillRect(px(RUNWAY.x) - 2, py(RUNWAY.z) - 9, 4, 18);
  view.rings.forEach((ring, i) => {
    if (ring.done) return;
    g.beginPath();
    g.arc(px(ring.pos.x), py(ring.pos.z), i === s.ringIndex ? 6 + Math.sin(view.now * 5) * 1.6 : 4, 0, 6.284);
    g.fillStyle = i === s.ringIndex ? GOLD : 'rgba(255,200,77,0.45)';
    g.fill();
    if (i === s.ringIndex) { g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.stroke(); }
  });
  for (const b of view.balloons) {
    g.beginPath();
    g.arc(px(b.group.position.x), py(b.group.position.z), 3.4, 0, 6.284);
    g.fillStyle = '#ff8ac2'; g.fill();
  }
  // range rings + north
  g.strokeStyle = 'rgba(255,240,210,0.18)'; g.lineWidth = 1;
  for (const rr of [0.4, 0.72]) { g.beginPath(); g.arc(cx, cy, r * rr, 0, 6.284); g.stroke(); }
  g.restore();
  g.beginPath(); g.arc(cx, cy, r, 0, 6.284);
  g.strokeStyle = 'rgba(255,200,110,0.55)'; g.lineWidth = 2; g.stroke();
  text(g, 'N', cx, cy - r + 13, 14, '#ff8a5c');
  // plane arrow, heading up-rotated
  g.save(); g.translate(cx, cy); g.rotate(s.heading);
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8);
  g.closePath(); g.fill();
  g.restore();
}

function drawBars(g, W, H, s) {
  const rows = [
    ['THR', s.throttle, GOLD], ['FUEL', s.fuel, s.fuel < 0.18 ? RED : TEAL],
    ['HULL', s.hull, s.hull < 0.35 ? RED : '#8ad06a'],
  ];
  const w = 210, x = W / 2 - w / 2;
  rows.forEach(([label, v, color], i) => {
    const y = H - 88 + i * 24;
    text(g, label, x - 8, y + 6, 12, DIM, 'right');
    panel(g, x, y, w, 12, 6);
    g.beginPath();
    g.roundRect(x + 2, y + 2, Math.max(0, (w - 4) * clamp(v, 0, 1)), 8, 4);
    g.fillStyle = color; g.fill();
  });
}

function drawScore(g, W, view) {
  const s = view.state;
  panel(g, W - 218, 16, 202, 76, 12);
  text(g, 'SCORE', W - 196, 36, 12, DIM, 'left');
  text(g, s.score.toLocaleString('en-US'), W - 36, 40, 30, INK, 'right');
  if (s.combo > 1)
    text(g, `COMBO ×${s.combo}`, W - 196, 70, 16, GOLD, 'left');
  else
    text(g, s.airborne ? '' : 'PARKED', W - 196, 70, 13, DIM, 'left');
  const mm = Math.floor(s.timeLeft / 60), ss = Math.floor(s.timeLeft % 60);
  text(g, `${mm}:${String(ss).padStart(2, '0')}`, W - 36, 70, 19,
    s.timeLeft < 45 ? RED : INK, 'right');
}

function drawObjective(g, view) {
  const s = view.state;
  panel(g, 16, 16, 228, 76, 12);
  text(g, view.mission.name.toUpperCase(), 34, 36, 15, INK, 'left');
  const total = view.rings.length;
  const label = s.ringIndex >= total ? 'Land at Home Field' :
    `Ring ${s.ringIndex + 1} of ${total}`;
  text(g, label, 34, 60, 15, GOLD, 'left', 600);
  // ring pips
  view.rings.forEach((ring, i) => {
    g.beginPath();
    g.arc(40 + i * 17, 80, 5.5, 0, 6.284);
    g.fillStyle = ring.done ? TEAL : ring.missed ? 'rgba(255,85,69,0.7)' :
      i === s.ringIndex ? GOLD : 'rgba(255,240,210,0.3)';
    g.fill();
  });
}
