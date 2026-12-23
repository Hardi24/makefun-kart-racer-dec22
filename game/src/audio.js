// Procedural WebAudio sound: engine hum that follows your speed, countdown beeps,
// pickup chimes, boost whoosh and a little finish jingle. No audio files at all.
export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, muted = false;

  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 620;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
    engineOsc.start();
    return true;
  }

  function tone(freq, dur, type = 'sine', vol = 0.16, slideTo = null, delay = 0) {
    if (!ensure() || muted) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    osc.type = type; osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  return {
    unlock() { ensure(); },
    toggleMute() { muted = !muted; if (engineGain) engineGain.gain.value = 0; return muted; },
    get muted() { return muted; },
    /** Call every frame with the player's speed ratio 0..1 (and boost flag). */
    engine(ratio, boosting) {
      if (!ctx || muted) return;
      const target = 0.028 + ratio * 0.05;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(52 + ratio * 165 + (boosting ? 46 : 0), ctx.currentTime, 0.06);
    },
    engineOff() { if (engineGain) engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.1); },
    count(n) { tone(n === 0 ? 880 : 440, n === 0 ? 0.42 : 0.18, 'square', 0.12); },
    pickup() { tone(660, 0.12, 'sine', 0.16); tone(990, 0.18, 'sine', 0.16, null, 0.09); },
    use() { tone(320, 0.3, 'sawtooth', 0.1, 880); },
    driftBoost() { tone(500, 0.34, 'sawtooth', 0.09, 1180); },
    bump() { tone(110, 0.14, 'triangle', 0.2, 60); },
    spin() { tone(700, 0.5, 'square', 0.08, 140); },
    blocked() { tone(520, 0.16, 'sine', 0.14, 780); },
    drum() { tone(84, 0.55, 'sine', 0.34, 40); tone(1200, 0.2, 'square', 0.05, 300, 0.03); },
    lap() { tone(784, 0.14, 'sine', 0.14); tone(1046, 0.2, 'sine', 0.14, null, 0.11); },
    finish(win) {
      const notes = win ? [523, 659, 784, 1046, 784, 1046] : [392, 440, 523, 587];
      notes.forEach((f, i) => tone(f, 0.26, 'triangle', 0.17, null, i * 0.15));
    },
  };
}
