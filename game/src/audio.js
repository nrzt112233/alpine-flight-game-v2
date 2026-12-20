// Sunfall Skies — all sound synthesised with WebAudio, no audio files:
// puttering engine (pitch tied to throttle), slipstream noise, pentatonic
// ring chimes that climb with the combo, one-shots and a fanfare. The
// context starts on the first user gesture; M toggles mute.

export function createAudio() {
  let ctx = null, master = null, engineOsc = null, engineSub = null;
  let engineGain = null, engineFilter = null, windGain = null, windFilter = null;
  let muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;
    master.connect(ctx.destination);

    // engine: two detuned saws + sub sine, low-passed, with a putter LFO
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass'; engineFilter.frequency.value = 420; engineFilter.Q.value = 2.2;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 55;
    const osc2 = ctx.createOscillator(); osc2.type = 'square'; osc2.frequency.value = 55.7;
    engineSub = ctx.createOscillator(); engineSub.type = 'sine'; engineSub.frequency.value = 27.5;
    const putter = ctx.createOscillator(); putter.frequency.value = 11;
    const putterGain = ctx.createGain(); putterGain.gain.value = 0.35;
    putter.connect(putterGain); putterGain.connect(engineGain.gain);
    const subGain = ctx.createGain(); subGain.gain.value = 0.7;
    engineOsc.connect(engineFilter); osc2.connect(engineFilter);
    engineSub.connect(subGain); subGain.connect(engineFilter);
    engineFilter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); osc2.start(); engineSub.start(); putter.start();
    engineOsc._partner = osc2;

    // slipstream: looped noise through a band-pass
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {           // pinkish noise
      const white = Math.random() * 2 - 1;
      last = last * 0.72 + white * 0.28;
      data[i] = last * 2.4;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer; noise.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 700; windFilter.Q.value = 0.55;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    noise.start();
    return true;
  }

  /** Continuous engine/wind bed; call every frame with flight state. */
  function update(throttle, speed, airborne, running) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const rpm = running ? 0.16 + throttle * 0.84 : 0;
    const freq = 48 + rpm * 118;
    engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
    engineOsc._partner.frequency.setTargetAtTime(freq * 1.008, t, 0.08);
    engineSub.frequency.setTargetAtTime(freq / 2, t, 0.08);
    engineFilter.frequency.setTargetAtTime(320 + rpm * 1500, t, 0.1);
    engineGain.gain.setTargetAtTime(running ? 0.05 + throttle * 0.11 : 0, t, 0.12);
    const wind = airborne ? Math.min(0.16, Math.pow(speed / 95, 2) * 0.16) : speed * 0.0006;
    windGain.gain.setTargetAtTime(wind, t, 0.15);
    windFilter.frequency.setTargetAtTime(420 + speed * 11, t, 0.2);
  }

  function tone(freq, dur, { type = 'sine', gain = 0.2, when = 0, slide = 0 } = {}) {
    if (!ctx) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(gain, t0 + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
    osc.connect(g); g.connect(master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function noiseBurst(dur, gain, freqFrom, freqTo) {
    if (!ctx) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(freqFrom, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(freqTo, ctx.currentTime + dur);
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(filter); filter.connect(g); g.connect(master);
    src.start();
  }

  const PENTA = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
  return {
    ensure, update,
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.85;
      return muted;
    },
    click() { tone(880, 0.09, { type: 'triangle', gain: 0.12 }); },
    ring(combo, centre) {
      const base = PENTA[Math.min(combo, PENTA.length) - 1] || PENTA[0];
      tone(base, 0.5, { type: 'sine', gain: 0.24 });
      tone(base * 2, 0.42, { type: 'sine', gain: 0.1, when: 0.02 });
      if (centre) {
        tone(base * 1.5, 0.55, { type: 'triangle', gain: 0.16, when: 0.07 });
        tone(base * 3, 0.4, { type: 'sine', gain: 0.07, when: 0.1 });
      }
    },
    miss() { tone(220, 0.35, { type: 'triangle', gain: 0.14, slide: -70 }); },
    nearMiss() {
      noiseBurst(0.45, 0.22, 2600, 500);
      tone(1174, 0.3, { type: 'sine', gain: 0.1, slide: 500 });
    },
    thud(hard) {
      noiseBurst(hard ? 0.5 : 0.28, hard ? 0.5 : 0.3, 500, 90);
      tone(72, 0.4, { type: 'sine', gain: hard ? 0.4 : 0.25, slide: -30 });
    },
    crash() {
      noiseBurst(1.1, 0.65, 3200, 60);
      tone(58, 1.0, { type: 'sawtooth', gain: 0.3, slide: -34 });
    },
    stallBeep() { tone(1568, 0.13, { type: 'square', gain: 0.05 }); },
    fanfare() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
        tone(f, 0.75, { type: 'triangle', gain: 0.2, when: i * 0.14 }));
      tone(1318.5, 1.1, { type: 'sine', gain: 0.14, when: 0.58 });
    },
  };
}
