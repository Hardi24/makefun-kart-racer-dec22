// Sunset Sprocket GP — the circuit. A closed Catmull-Rom spline through hand-placed
// control points, sampled once into a centreline with arc lengths, tangents and normals.
// Everything else (physics, AI, minimap, rendering) reads this sampled track.
export const TRACK_WIDTH = 196;
export const TOTAL_LAPS = 3;

// Control points of "Ember Bay Circuit": a fast sweeper, a hairpin, an S-bend and a
// long back straight. World units are pixels; the world is about 2600 x 1800.
const CONTROL = [
  [420, 1420], [330, 1010], [470, 620], [830, 430], [1240, 520],
  [1480, 300], [1900, 330], [2210, 560], [2050, 900], [2280, 1180],
  [2050, 1500], [1580, 1400], [1240, 1560], [860, 1460],
];

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return {
    x: 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    y: 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  };
}

export function buildTrack() {
  const samples = [];
  const per = 48; // samples per control segment
  for (let i = 0; i < CONTROL.length; i++) {
    const p0 = CONTROL[(i - 1 + CONTROL.length) % CONTROL.length];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % CONTROL.length];
    const p3 = CONTROL[(i + 2) % CONTROL.length];
    for (let j = 0; j < per; j++) samples.push(catmull(p0, p1, p2, p3, j / per));
  }
  let length = 0;
  for (let i = 0; i < samples.length; i++) {
    const a = samples[i], b = samples[(i + 1) % samples.length];
    a.s = length;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < samples.length; i++) {
    const prev = samples[(i - 1 + samples.length) % samples.length];
    const next = samples[(i + 1) % samples.length];
    const dx = next.x - prev.x, dy = next.y - prev.y;
    const m = Math.hypot(dx, dy) || 1;
    samples[i].tx = dx / m; samples[i].ty = dy / m;   // tangent (direction of travel)
    samples[i].nx = -dy / m; samples[i].ny = dx / m;  // left normal
    samples[i].angle = Math.atan2(dy, dx);
  }
  return { samples, length, width: TRACK_WIDTH };
}

/** Point at arc length s (wraps), shifted sideways by `lane` pixels. */
export function pointAt(track, s, lane = 0) {
  const n = track.samples.length;
  const wrapped = ((s % track.length) + track.length) % track.length;
  // Binary search for the sample at or before s.
  let lo = 0, hi = n - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (track.samples[mid].s <= wrapped) lo = mid; else hi = mid - 1;
  }
  const a = track.samples[lo], b = track.samples[(lo + 1) % n];
  const segLen = ((b.s - a.s) + track.length) % track.length || 1;
  const t = Math.min(1, Math.max(0, (wrapped - a.s) / segLen));
  return {
    x: a.x + (b.x - a.x) * t + a.nx * lane,
    y: a.y + (b.y - a.y) * t + a.ny * lane,
    angle: a.angle, index: lo,
  };
}

/**
 * Nearest centreline sample to (x, y), searching a window around `hint` so a kart
 * never teleports to a parallel part of the circuit. Returns index, signed lateral
 * offset and distance from the centreline.
 */
export function nearestOnTrack(track, x, y, hint) {
  const n = track.samples.length;
  let best = hint, bestD2 = Infinity;
  for (let k = -70; k <= 70; k++) {
    const i = ((hint + k) % n + n) % n;
    const p = track.samples[i];
    const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d2 < bestD2) { bestD2 = d2; best = i; }
  }
  const p = track.samples[best];
  const lateral = (x - p.x) * p.nx + (y - p.y) * p.ny;
  return { index: best, s: p.s, lateral, dist: Math.sqrt(bestD2) };
}

/** Deterministic pseudo-random generator (mulberry32) so seeds reproduce a race. */
export function makeRandom(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Scenery placed once from a seed: trees, flowers, tents and tyre stacks off the road. */
export function buildScenery(track, seed) {
  const rand = makeRandom(seed ^ 0x5eed);
  const items = [];
  for (let i = 0; i < 340; i++) {
    const s = rand() * track.length;
    const side = rand() < 0.5 ? -1 : 1;
    const lane = side * (track.width / 2 + 46 + rand() * 330);
    const p = pointAt(track, s, lane);
    if (p.x < -80 || p.y < -80 || p.x > 2720 || p.y > 1960) continue;
    const roll = rand();
    const kind = roll < 0.52 ? 'tree' : roll < 0.78 ? 'flower' : roll < 0.9 ? 'rock' : 'tent';
    items.push({ kind, x: p.x, y: p.y, r: 12 + rand() * 26, hue: rand(), spin: rand() * Math.PI * 2 });
  }
  // Tyre stacks hugging the outside of corners.
  for (let s = 60; s < track.length; s += 150) {
    for (const side of [-1, 1]) {
      if (rand() < 0.45) continue;
      const p = pointAt(track, s + rand() * 40, side * (track.width / 2 + 24));
      items.push({ kind: 'tyres', x: p.x, y: p.y, r: 15, hue: rand(), spin: 0 });
    }
  }
  return items;
}
