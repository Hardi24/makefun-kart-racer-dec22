// Boot and the one loop for Sunset Sprocket GP. Screens: menu -> race (countdown,
// racing, finished) -> results, plus pause. Fixed 1/60 s simulation steps.
//
// ?seed=N fixes the race. ?shot=grid|race|item|finish stages a screenshot scene by
// playing the real rules forward with the AI autopilot driving your kart, paints it
// twice and sets window.__shotReady — the frames are genuine renders of this code.
import { createRace } from './race.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';

const STEP = 1 / 60;
const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const shot = params.get('shot');

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const race = createRace(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

function announce(msg) { status.textContent = msg; }

/** Play the real simulation forward under autopilot until `until(state)` or the cap. */
function simulate(seconds, until = null, holdItem = false) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i++) {
    race.step(STEP, { autopilot: true });
    const player = race.state.karts[0];
    if (!holdItem && player.item && race.state.phase === 'racing') {
      // The staged driver uses items promptly, like a keen player would.
      if (!simulate.useAt || race.state.time > simulate.useAt) {
        if (!simulate.useAt) simulate.useAt = race.state.time + 0.8;
        else { race.useItem(player); simulate.useAt = 0; }
      }
    }
    if (until && until(race.state)) break;
  }
}

function stageShot(name) {
  race.reset();
  simulate.useAt = 0;
  if (name === 'grid') {
    // Countdown on the grid: all eight karts lined up, crates ahead, lap 1/3 on the HUD.
    race.state.countdown = 2.4;
    return 'race';
  }
  if (name === 'race') {
    simulate(26);
    return 'race';
  }
  if (name === 'item') {
    // Race until the player is mid-pack holding (or just firing) an item, boosting.
    simulate(60, (s) => s.time > 17 && s.karts[0].item && !s.karts[0].offroad, true);
    return 'race';
  }
  if (name === 'finish') {
    simulate(420, (s) => s.phase === 'finished');
    return 'results';
  }
  return 'menu'; // ?shot=menu or anything else: the title over the grid
}

if (shot) {
  const screen = stageShot(shot);
  let painted = 0;
  const paint = () => {
    renderer.draw(race.state, screen, { time: 12.5 });
    if (++painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
} else {
  const input = createInput(canvas);
  let screen = 'menu';
  let accumulator = 0;
  let last = performance.now();
  let clock = 0;

  function startRace() {
    race.reset();
    accumulator = 0;
    screen = 'race';
    audio.unlock();
    announce('On the grid. Three, two, one, go!');
  }

  function handleEvents(events) {
    for (const e of events) {
      if (e.type === 'count') audio.count(e.n);
      else if (e.type === 'go') { audio.count(0); announce('Go! Lap 1 of 3.'); }
      else if (e.type === 'pickup') { audio.pickup(); announce('Item picked up. Press E to use it.'); }
      else if (e.type === 'use') audio.use();
      else if (e.type === 'driftboost') audio.driftBoost();
      else if (e.type === 'bump') audio.bump();
      else if (e.type === 'spin') { audio.spin(); announce('You spun out in the mud!'); }
      else if (e.type === 'blocked') audio.blocked();
      else if (e.type === 'drum') audio.drum();
      else if (e.type === 'lap') { audio.lap(); announce(e.lap === 3 ? 'Final lap!' : `Lap ${e.lap} of 3.`); }
      else if (e.type === 'finish') {
        audio.finish(e.place === 1);
        audio.engineOff();
        announce(`Finished in position ${e.place} of 8.`);
        setTimeout(() => { if (screen === 'race') screen = 'results'; }, 1600);
      }
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    clock += dt;

    for (const action of input.takeActions()) {
      if (action === 'mute') { audio.toggleMute(); continue; }
      if (screen === 'menu' && (action === 'confirm' || action === 'item')) startRace();
      else if (screen === 'results' && action === 'confirm') startRace();
      else if (screen === 'race' && action === 'pause') { screen = 'paused'; audio.engineOff(); }
      else if (screen === 'paused' && (action === 'pause' || action === 'confirm')) screen = 'race';
      else if ((screen === 'race' || screen === 'paused') && action === 'restart') startRace();
      else if (screen === 'race' && action === 'item') race.useItem(race.state.karts[0]);
      else if (screen === 'race' && action === 'confirm' && race.state.phase === 'finished') screen = 'results';
    }

    if (screen === 'race') {
      accumulator += dt;
      const snapshot = input.snapshot();
      while (accumulator >= STEP) {
        handleEvents(race.step(STEP, snapshot));
        accumulator -= STEP;
        if (screen !== 'race') break;
      }
      const player = race.state.karts[0];
      if (race.state.phase === 'racing') {
        audio.engine(Math.min(1, Math.abs(player.speed) / 545), player.boost > 0);
      }
    } else if (screen === 'menu') {
      // Idle grid behind the title: karts sit still, crates bob.
      race.state.time += 0;
    }

    renderer.draw(race.state, screen, { time: clock, touch: input.touchActive, muted: audio.muted });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'race' && race.state.phase === 'racing') {
      screen = 'paused';
      audio.engineOff();
    }
  });

  announce('Sunset Sprocket Grand Prix. Press Enter or click Start Race.');
  requestAnimationFrame(frame);
}
