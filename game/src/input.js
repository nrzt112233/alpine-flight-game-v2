// Sunfall Skies — pilot input: keyboard (W/S throttle, arrows/A/D pitch and
// bank), hold-and-drag mouse, touch stick + throttle slider. One state
// object for flight.js; one-shot keys go through onAction.

import { clamp } from './rng.js';

export function createInput(onAction) {
  const state = {
    pitch: 0, roll: 0,               // [-1, 1]; pitch + = climb, roll + = bank right
    throttleUp: false, throttleDown: false,
    throttleSet: null,               // touch slider absolute value
  };
  const keys = new Set();
  let mouseDrag = null;              // {x, y} anchor while dragging
  let mousePitch = 0, mouseRoll = 0;
  let stickPitch = 0, stickRoll = 0, stickActive = false;

  const ACTION_KEYS = {
    KeyC: 'camera', KeyP: 'pause', Escape: 'pause', KeyM: 'mute',
    KeyR: 'restart', Enter: 'confirm', Space: 'confirm',
    Digit1: 'mission1', Digit2: 'mission2', Digit3: 'mission3',
  };

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    keys.add(e.code);
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code))
      e.preventDefault();
    const action = ACTION_KEYS[e.code];
    if (action) onAction(action);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.code));
  window.addEventListener('blur', () => keys.clear());

  const canvas = document.getElementById('gl');
  canvas.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'touch') return;
    mouseDrag = { x: e.clientX, y: e.clientY };
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!mouseDrag) return;
    mouseRoll = clamp((e.clientX - mouseDrag.x) / 190, -1, 1);
    mousePitch = clamp((mouseDrag.y - e.clientY) / 170, -1, 1); // drag up = climb
  });
  const endDrag = () => { mouseDrag = null; mousePitch = 0; mouseRoll = 0; };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  // touch stick + throttle slider (elements live in index.html)
  const stick = document.getElementById('stick');
  const nub = document.getElementById('nub');
  const thr = document.getElementById('thr');
  const thrFill = document.getElementById('thrFill');
  if ('ontouchstart' in window) document.body.classList.add('touch');

  function stickMove(e) {
    const r = stick.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / (r.width / 2);
    const dy = (e.clientY - (r.top + r.height / 2)) / (r.height / 2);
    stickRoll = clamp(dx, -1, 1);
    stickPitch = clamp(-dy, -1, 1);
    nub.style.transform = `translate(calc(-50% + ${stickRoll * 38}px), calc(-50% + ${-stickPitch * 38}px))`;
  }
  stick.addEventListener('pointerdown', (e) => {
    stickActive = true; stick.setPointerCapture(e.pointerId); stickMove(e);
  });
  stick.addEventListener('pointermove', (e) => { if (stickActive) stickMove(e); });
  const stickEnd = () => {
    stickActive = false; stickPitch = 0; stickRoll = 0;
    nub.style.transform = 'translate(-50%, -50%)';
  };
  stick.addEventListener('pointerup', stickEnd);
  stick.addEventListener('pointercancel', stickEnd);

  let thrActive = false;
  function thrMove(e) {
    const r = thr.getBoundingClientRect();
    const v = clamp(1 - (e.clientY - r.top) / r.height, 0, 1);
    state.throttleSet = v;
    thrFill.style.height = `${v * 96}%`;
  }
  thr.addEventListener('pointerdown', (e) => {
    thrActive = true; thr.setPointerCapture(e.pointerId); thrMove(e);
  });
  thr.addEventListener('pointermove', (e) => { if (thrActive) thrMove(e); });
  thr.addEventListener('pointerup', () => { thrActive = false; });
  thr.addEventListener('pointercancel', () => { thrActive = false; });

  /** Merge all devices into the state flight.js consumes. Call per frame. */
  function poll() {
    let pitch = 0, roll = 0;
    if (keys.has('ArrowUp')) pitch += 1;
    if (keys.has('ArrowDown')) pitch -= 1;
    if (keys.has('ArrowLeft') || keys.has('KeyA')) roll -= 1;
    if (keys.has('ArrowRight') || keys.has('KeyD')) roll += 1;
    state.throttleUp = keys.has('KeyW');
    state.throttleDown = keys.has('KeyS');
    if (state.throttleUp || state.throttleDown) state.throttleSet = null;
    state.pitch = clamp(pitch + mousePitch + stickPitch, -1, 1);
    state.roll = clamp(roll + mouseRoll + stickRoll, -1, 1);
    return state;
  }

  return { state, poll };
}
