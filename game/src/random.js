// Seeded PRNG (mulberry32) so ?seed=N reproduces identical valley layout, wind, and clouds.

export function createRng(seed = 1) {
  let state = (Math.floor(Number(seed)) || 1) >>> 0;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function randRange(rng, min, max) {
  return min + (max - min) * rng();
}

export function randInt(rng, min, max) {
  return Math.floor(randRange(rng, min, max + 1));
}

export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

export function clamp(val, min, max) {
  return val < min ? min : val > max ? max : val;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

export function wrapDeg(deg) {
  let d = deg % 360;
  if (d < 0) d += 360;
  return d;
}

export function angleDiffDeg(a, b) {
  let d = (b - a + 540) % 360 - 180;
  if (d < -180) d += 360;
  return d;
}

export function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

export function radToDeg(rad) {
  return (rad * 180) / Math.PI;
}

export function headingToVec(headingDeg) {
  const r = degToRad(headingDeg);
  return { x: Math.sin(r), y: Math.cos(r) };
}

export function vecToHeadingDeg(dx, dy) {
  return wrapDeg(radToDeg(Math.atan2(dx, dy)));
}
