// Race simulation: kart physics, rival AI, item pickups and effects, lap counting and
// standings. Pure state + step(dt, input) — no canvas, no DOM — so the screenshot
// scenes and the playtest can run the exact same rules headlessly.
import { buildTrack, buildScenery, nearestOnTrack, pointAt, makeRandom, TOTAL_LAPS } from './track.js';

export const ITEMS = {
  chili:  { name: 'Chili Boost',  hint: 'Turbo flames for 2 seconds' },
  bubble: { name: 'Soap Bubble',  hint: 'A shield that blocks one hit' },
  mud:    { name: 'Mud Puddle',   hint: 'Drop it behind you — rivals spin' },
  drum:   { name: 'Thunder Drum', hint: 'A shockwave slows everyone ahead' },
};
const ITEM_KEYS = Object.keys(ITEMS);

// The grid: you plus seven rivals with their own colours, names and temperaments.
export const RACERS = [
  { name: 'You',    color: '#ffcf3f', trim: '#e4572e', skill: 1.0 },
  { name: 'Pippa',  color: '#ef476f', trim: '#8e2a4a', skill: 0.995 },
  { name: 'Bram',   color: '#118ab2', trim: '#0a4d63', skill: 0.985 },
  { name: 'Zola',   color: '#06d6a0', trim: '#04785c', skill: 1.0 },
  { name: 'Kaito',  color: '#9b5de5', trim: '#5a2d8f', skill: 0.978 },
  { name: 'Mabel',  color: '#f15bb5', trim: '#9c2d74', skill: 0.968 },
  { name: 'Rocco',  color: '#00bbf9', trim: '#046a8f', skill: 0.958 },
  { name: 'Tilda',  color: '#fee440', trim: '#b79a12', skill: 0.948 },
];

const MAX_SPEED = 392;          // px/s on tarmac
const BOOST_SPEED = 545;
const ACCEL = 330;
const BRAKE = 520;
const REVERSE_MAX = 130;
const TURN_RATE = 2.3;         // rad/s at full lock
const GRIP = 7.5;               // how fast velocity aligns with the nose
const DRIFT_GRIP = 2.1;

function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function createRace(seed = 1) {
  const track = buildTrack();
  const scenery = buildScenery(track, seed);
  const rand = makeRandom(seed);

  const state = {
    track, scenery, time: 0, phase: 'countdown', countdown: 3.6,
    karts: [], boxes: [], puddles: [], particles: [], messages: [],
    events: [], finishedAt: null, playerPlace: null, seed,
  };

  // Item crates in rows of three across the road, spread around the lap.
  for (let row = 0; row < 7; row++) {
    const s = (row / 7) * track.length + 320;
    for (const lane of [-56, 0, 56]) {
      const p = pointAt(track, s, lane);
      state.boxes.push({ x: p.x, y: p.y, s, lane, active: true, respawn: 0, bob: rand() * 6.28 });
    }
  }

  function reset() {
    state.time = 0; state.phase = 'countdown'; state.countdown = 3.6;
    state.puddles = []; state.particles = []; state.messages = []; state.events = [];
    state.finishedAt = null; state.playerPlace = null;
    for (const b of state.boxes) { b.active = true; b.respawn = 0; }
    state.karts = RACERS.map((r, i) => {
      // Two-abreast grid behind the start line, player in 4th slot so there is a race to win.
      const order = [3, 0, 1, 2, 4, 5, 6, 7][i];
      const row = Math.floor(order / 2), col = order % 2;
      const s = -40 - row * 64;
      const lane = col === 0 ? -44 : 44;
      const p = pointAt(track, s, lane);
      return {
        ...r, id: i, isPlayer: i === 0,
        x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0, speed: 0,
        steerVis: 0, hint: p.index, s: ((s % track.length) + track.length) % track.length,
        lateral: lane, offroad: false, progress: s - col * 3, lap: 1, lapStart: 0,
        lapTimes: [], bestLap: null, item: null, itemTimer: 0,
        boost: 0, shield: 0, spin: 0, slow: 0, drift: 0, driftCharge: 0, drifting: false,
        finished: false, finishTime: null, place: order + 1,
        aiLane: lane, aiWander: rand() * 6.28, aiUseAt: 0, wheelSpin: 0,
      };
    });
    updatePlaces();
  }

  function message(text, color = '#ffffff') {
    state.messages.push({ text, color, t: 0 });
    if (state.messages.length > 3) state.messages.shift();
  }

  function burst(x, y, color, n, speed, life, size) {
    for (let i = 0; i < n; i++) {
      const a = rand() * Math.PI * 2, v = speed * (0.35 + rand() * 0.85);
      state.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
        t: 0, life: life * (0.6 + rand() * 0.7), color, size: size * (0.6 + rand() * 0.8),
      });
    }
    if (state.particles.length > 700) state.particles.splice(0, state.particles.length - 700);
  }

  function giveItem(kart) {
    // Catch-up flavour: racers further back draw stronger items more often.
    const back = (kart.place - 1) / 7;
    const weights = { chili: 3 + back * 3, bubble: 2.4, mud: 2.6 - back, drum: 0.7 + back * 2.2 };
    let total = 0; for (const k of ITEM_KEYS) total += weights[k];
    let roll = rand() * total;
    for (const k of ITEM_KEYS) { roll -= weights[k]; if (roll <= 0) { kart.item = k; break; } }
    if (!kart.item) kart.item = 'chili';
    kart.aiUseAt = state.time + 1.2 + rand() * 3.5;
    if (kart.isPlayer) {
      message(`Got ${ITEMS[kart.item].name}!`, '#ffe66d');
      state.events.push({ type: 'pickup', item: kart.item });
    }
  }

  function useItem(kart) {
    if (!kart.item || kart.finished) return;
    const item = kart.item;
    kart.item = null;
    if (item === 'chili') {
      kart.boost = Math.max(kart.boost, 2.0);
      burst(kart.x, kart.y, '#ff8c42', 16, 130, 0.5, 5);
    } else if (item === 'bubble') {
      kart.shield = 9;
      burst(kart.x, kart.y, '#9be7ff', 14, 90, 0.6, 4);
    } else if (item === 'mud') {
      const bx = kart.x - Math.cos(kart.angle) * 44, by = kart.y - Math.sin(kart.angle) * 44;
      state.puddles.push({ x: bx, y: by, owner: kart.id, t: 0 });
    } else if (item === 'drum') {
      state.events.push({ type: 'drum', by: kart.id });
      burst(kart.x, kart.y, '#c77dff', 30, 260, 0.7, 5);
      for (const other of state.karts) {
        if (other === kart || other.finished || other.progress <= kart.progress) continue;
        if (other.shield > 0) { other.shield = 0; burst(other.x, other.y, '#9be7ff', 12, 110, 0.5, 4); }
        else { other.slow = Math.max(other.slow, 1.6); other.spin = Math.max(other.spin, 0.55); }
      }
      if (kart.isPlayer) message('Thunder Drum!', '#e0aaff');
    }
    if (kart.isPlayer) state.events.push({ type: 'use', item });
  }

  function hitPuddle(kart, puddle) {
    if (kart.shield > 0) {
      kart.shield = 0;
      burst(kart.x, kart.y, '#9be7ff', 16, 120, 0.5, 4);
      if (kart.isPlayer) { message('Bubble blocked the mud!', '#9be7ff'); state.events.push({ type: 'blocked' }); }
      return;
    }
    kart.spin = Math.max(kart.spin, 1.15);
    burst(kart.x, kart.y, '#8a5a2b', 20, 150, 0.7, 5);
    if (kart.isPlayer) { message('Mud! You spun out!', '#ffb703'); state.events.push({ type: 'spin' }); }
    puddle.t = 999; // consumed
  }

  /** Steering input for an AI kart (also the autopilot for screenshot scenes). */
  function aiInput(kart, dt) {
    const lookAhead = kart.offroad ? 95 : 130 + Math.abs(kart.speed) * 0.55;
    kart.aiWander += dt * 0.35;
    // Aim for a lane that wanders gently, dodging mud puddles on the racing line.
    let lane = kart.offroad ? 0 : Math.sin(kart.aiWander + kart.id * 1.7) * 52;
    for (const p of state.puddles) {
      const dx = p.x - kart.x, dy = p.y - kart.y;
      const ahead = dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle);
      if (ahead > 0 && ahead < 170) lane = kart.lateral > 0 ? -58 : 58;
    }
    // Nudge toward a live item crate when empty-handed.
    if (!kart.item) {
      for (const b of state.boxes) {
        if (!b.active) continue;
        let ds = b.s - kart.s;
        if (ds < -track.length / 2) ds += track.length;
        if (ds > 40 && ds < 300) { lane = b.lane; break; }
      }
    }
    const target = pointAt(track, kart.s + lookAhead, lane);
    const want = Math.atan2(target.y - kart.y, target.x - kart.x);
    const diff = wrapAngle(want - kart.angle);
    const steer = Math.max(-1, Math.min(1, diff * 2.4));
    // Brake for sharp bends: compare heading now with the road a little further on.
    const far = pointAt(track, kart.s + lookAhead + 190, 0);
    const bend = Math.abs(wrapAngle(far.angle - kart.angle));
    const throttle = bend > 1.15 && kart.speed > 240 ? 0.25 : 1;
    const drift = Math.abs(diff) > 0.62 && kart.speed > 250;
    if (kart.item && state.time >= kart.aiUseAt && !kart.isPlayer) useItem(kart);
    return { steer, throttle, brake: throttle < 1, drift };
  }

  function stepKart(kart, input, dt) {
    const racing = state.phase !== 'countdown'; // karts keep rolling after the flag
    kart.boost = Math.max(0, kart.boost - dt);
    kart.shield = Math.max(0, kart.shield - dt);
    kart.slow = Math.max(0, kart.slow - dt);
    if (kart.spin > 0) {
      kart.spin -= dt;
      kart.angle += dt * 9 * Math.min(1, kart.spin);
      input = { steer: 0, throttle: 0, brake: true, drift: false };
    }
    const fwdX = Math.cos(kart.angle), fwdY = Math.sin(kart.angle);
    const fwdSpeed = kart.vx * fwdX + kart.vy * fwdY;
    kart.speed = fwdSpeed;

    // Steering bites harder with speed, and reverses naturally in reverse.
    const speedFactor = Math.max(-1, Math.min(1, fwdSpeed / 150));
    const wasDrifting = kart.drifting;
    kart.drifting = racing && input.drift && Math.abs(input.steer) > 0.25 && fwdSpeed > 190;
    const turn = TURN_RATE * (kart.drifting ? 1.45 : 1);
    if (racing) kart.angle += input.steer * turn * speedFactor * dt;
    kart.steerVis += ((input.steer || 0) - kart.steerVis) * Math.min(1, dt * 10);

    if (kart.drifting) {
      kart.driftCharge = Math.min(1.6, kart.driftCharge + dt);
      if (rand() < 0.75) {
        state.particles.push({
          x: kart.x - fwdX * 18 + (rand() - 0.5) * 22, y: kart.y - fwdY * 18 + (rand() - 0.5) * 22,
          vx: -kart.vx * 0.12, vy: -kart.vy * 0.12, t: 0, life: 0.55,
          color: kart.driftCharge > 0.9 ? '#ffd166' : '#e8e8e8', size: 5 + rand() * 5,
        });
      }
    } else if (wasDrifting && kart.driftCharge > 0.55) {
      kart.boost = Math.max(kart.boost, 0.55 + kart.driftCharge * 0.55); // drift-release boost
      if (kart.isPlayer) state.events.push({ type: 'driftboost' });
      kart.driftCharge = 0;
    } else if (!kart.drifting) {
      kart.driftCharge = Math.max(0, kart.driftCharge - dt * 2);
    }

    // Engine, brakes and drag. Grass is slow, boost is fast, thunder makes you crawl.
    let top = MAX_SPEED * kart.skill;
    if (kart.offroad) top = Math.min(top, 168);
    if (kart.boost > 0) top = BOOST_SPEED;
    if (kart.slow > 0) top = Math.min(top, 150);
    if (racing && input.throttle > 0) {
      const push = ACCEL * input.throttle * (kart.boost > 0 ? 1.7 : 1);
      kart.vx += fwdX * push * dt; kart.vy += fwdY * push * dt;
    }
    if (racing && input.brake) {
      if (fwdSpeed > 24) { kart.vx -= fwdX * BRAKE * dt; kart.vy -= fwdY * BRAKE * dt; }
      else if (fwdSpeed > -REVERSE_MAX) { kart.vx -= fwdX * ACCEL * 0.55 * dt; kart.vy -= fwdY * ACCEL * 0.55 * dt; }
    }
    // Grip: kill sideways velocity, less of it while drifting so the kart slides.
    const grip = kart.drifting ? DRIFT_GRIP : GRIP;
    const latX = -fwdY, latY = fwdX;
    const latSpeed = kart.vx * latX + kart.vy * latY;
    kart.vx -= latX * latSpeed * Math.min(1, grip * dt);
    kart.vy -= latY * latSpeed * Math.min(1, grip * dt);
    // Rolling drag toward the current top speed.
    const drag = kart.offroad ? 1.15 : 0.32;
    const over = Math.max(0, Math.hypot(kart.vx, kart.vy) - top);
    const damp = Math.exp(-(drag + over * 0.012) * dt);
    kart.vx *= damp; kart.vy *= damp;
    if (kart.boost > 0 && rand() < 0.9) {
      state.particles.push({
        x: kart.x - fwdX * 26, y: kart.y - fwdY * 26,
        vx: -fwdX * 190 + (rand() - 0.5) * 60, vy: -fwdY * 190 + (rand() - 0.5) * 60,
        t: 0, life: 0.32, color: rand() < 0.5 ? '#ff8c42' : '#ffd166', size: 6 + rand() * 6,
      });
    }

    kart.x += kart.vx * dt; kart.y += kart.vy * dt;
    kart.wheelSpin += fwdSpeed * dt * 0.09;

    // Where are we on the circuit? Progress accumulates signed arc-length deltas,
    // so laps only count by actually driving around.
    const near = nearestOnTrack(track, kart.x, kart.y, kart.hint);
    kart.hint = near.index;
    let ds = near.s - kart.s;
    if (ds > track.length / 2) ds -= track.length;
    if (ds < -track.length / 2) ds += track.length;
    kart.s = near.s; kart.lateral = near.lateral;
    kart.offroad = near.dist > track.width / 2;
    if (racing && !kart.finished) {
      const before = kart.progress;
      kart.progress += ds;
      const lapBefore = Math.floor(before / track.length);
      const lapAfter = Math.floor(kart.progress / track.length);
      if (lapAfter > lapBefore && kart.progress > 0) {
        const lapTime = state.time - kart.lapStart;
        kart.lapStart = state.time;
        if (lapTime > 5) {
          kart.lapTimes.push(lapTime);
          if (!kart.bestLap || lapTime < kart.bestLap) kart.bestLap = lapTime;
        }
        kart.lap = lapAfter + 1;
        if (kart.lap > TOTAL_LAPS) finishKart(kart);
        else if (kart.isPlayer) {
          message(kart.lap === TOTAL_LAPS ? 'Final lap!' : `Lap ${kart.lap} of ${TOTAL_LAPS}`,
            kart.lap === TOTAL_LAPS ? '#ff8c42' : '#ffffff');
          state.events.push({ type: 'lap', lap: kart.lap });
        }
      }
      if (kart.lap < 1) kart.lap = 1;
    }
  }

  function finishKart(kart) {
    kart.finished = true;
    kart.finishTime = state.time;
    burst(kart.x, kart.y, kart.color, 42, 240, 1.1, 6);
    if (kart.isPlayer) {
      updatePlaces();
      state.playerPlace = kart.place;
      state.finishedAt = state.time;
      state.phase = 'finished';
      state.events.push({ type: 'finish', place: kart.place });
    }
  }

  function updatePlaces() {
    const sorted = [...state.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((k, i) => { k.place = i + 1; });
    state.standings = sorted;
  }

  function collideKarts() {
    for (let i = 0; i < state.karts.length; i++) {
      for (let j = i + 1; j < state.karts.length; j++) {
        const a = state.karts[i], b = state.karts[j];
        const dx = b.x - a.x, dy = b.y - a.y;
        const d2 = dx * dx + dy * dy;
        if (d2 > 0.01 && d2 < 38 * 38) {
          const d = Math.sqrt(d2), push = (38 - d) / 2;
          const ux = dx / d, uy = dy / d;
          a.x -= ux * push; a.y -= uy * push;
          b.x += ux * push; b.y += uy * push;
          const rel = (b.vx - a.vx) * ux + (b.vy - a.vy) * uy;
          if (rel < 0) {
            a.vx += ux * rel * 0.55; a.vy += uy * rel * 0.55;
            b.vx -= ux * rel * 0.55; b.vy -= uy * rel * 0.55;
            if ((a.isPlayer || b.isPlayer) && rel < -70) state.events.push({ type: 'bump' });
          }
        }
      }
    }
  }

  /** Advance the whole race. `input` drives the player; {autopilot:true} lets AI drive you. */
  function step(dt, input = {}) {
    state.events = [];
    if (state.phase === 'countdown') {
      const before = Math.ceil(state.countdown);
      state.countdown -= dt;
      const after = Math.ceil(state.countdown);
      if (after !== before && after >= 0) state.events.push({ type: 'count', n: after });
      if (state.countdown <= 0) {
        state.phase = 'racing';
        for (const k of state.karts) k.lapStart = 0;
        message('GO!', '#7bf1a8');
        state.events.push({ type: 'go' });
      }
    }
    if (state.phase === 'racing' || state.phase === 'finished') state.time += dt;

    for (const kart of state.karts) {
      let kartInput;
      if (kart.isPlayer && !input.autopilot) kartInput = input;
      else kartInput = aiInput(kart, dt);
      // Mild rubber-banding keeps the pack honest without teleporting anyone.
      if (!kart.isPlayer && state.phase === 'racing') {
        const gap = state.karts[0].progress - kart.progress;
        kart.skill = RACERS[kart.id].skill + Math.max(-0.035, Math.min(0.05, gap / 9000));
      }
      stepKart(kart, kartInput, dt);
    }
    collideKarts();
    updatePlaces();

    // Item crates: pickup + respawn.
    for (const box of state.boxes) {
      if (!box.active) {
        box.respawn -= dt;
        if (box.respawn <= 0) box.active = true;
        continue;
      }
      for (const kart of state.karts) {
        if (kart.item || kart.finished) continue;
        if ((kart.x - box.x) ** 2 + (kart.y - box.y) ** 2 < 34 * 34) {
          box.active = false; box.respawn = 9;
          giveItem(kart);
          burst(box.x, box.y, '#ffe66d', 12, 120, 0.5, 4);
          break;
        }
      }
    }
    // Mud puddles.
    for (const p of state.puddles) {
      p.t += dt;
      for (const kart of state.karts) {
        if (kart.id === p.owner && p.t < 1.2) continue;
        if (kart.spin > 0 || kart.finished) continue;
        if ((kart.x - p.x) ** 2 + (kart.y - p.y) ** 2 < 30 * 30) hitPuddle(kart, p);
      }
    }
    state.puddles = state.puddles.filter((p) => p.t < 14);

    for (const p of state.particles) { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy *= 0.94; }
    state.particles = state.particles.filter((p) => p.t < p.life);
    for (const m of state.messages) m.t += dt;
    state.messages = state.messages.filter((m) => m.t < 2.6);
    return state.events;
  }

  reset();
  return { state, reset, step, useItem, aiInput };
}

export function formatTime(seconds) {
  if (seconds == null || !isFinite(seconds)) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}
