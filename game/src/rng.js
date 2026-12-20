// Deterministic randomness: the archipelago grows from one seeded
// generator, so ?seed=1 always builds the same sunset and the screenshot
// scenes are reproducible. mulberry32, scenery only — never gameplay.

export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A second stream derived from the first, so subsystems don't reshuffle each other. */
export function forkRng(seed, salt) {
  return makeRng(((seed >>> 0) ^ Math.imul(salt | 0, 0x9e3779b1)) >>> 0);
}

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Frame-rate independent exponential approach: damp(current, target, rate, dt). */
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const DEG = Math.PI / 180;

/** Shortest signed angle from a to b, in radians, wrapped to [-PI, PI]. */
export function angleDelta(a, b) {
  let d = (b - a) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

/** Compass heading in degrees for a world direction: 0 = north (-Z), 90 = east (+X). */
export function headingOf(dx, dz) {
  const deg = Math.atan2(dx, -dz) / DEG;
  return ((deg % 360) + 360) % 360;
}

/** Small value-noise field from a hash of integer lattice points; smooth and seedable. */
export function makeNoise(seed) {
  const hash = (x, y) => {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  return function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    return lerp(lerp(a, b, u), lerp(c, d, u), v);
  };
}

/** Fractal sum of noise octaves, roughly in [0, 1]. */
export function fbm(noise, x, y, octaves = 4) {
  let sum = 0, amp = 0.55, freq = 1, norm = 0;
  for (let i = 0; i < octaves; i++) {
    sum += amp * noise(x * freq, y * freq);
    norm += amp; amp *= 0.52; freq *= 2.13;
  }
  return sum / norm;
}
