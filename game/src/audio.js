// Synthesized Web Audio soundscape for Solstice Post (zero audio asset files).
// Engine hum scaled by throttle, wind rush scaled by airspeed, chimes, whistles, thuds, crashes.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineSub = null;
  let engineGain = null;
  let windGain = null;
  let windFilter = null;
  let noiseBuf = null;
  let muted = false;
  let started = false;
  let stallCooldown = 0;

  function ensureContext() {
    if (started) {
      if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
      return Boolean(ctx);
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      ctx = new AudioCtx();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.42;
      master.connect(ctx.destination);

      // Shared white-noise buffer for wind rush, exhaust, parcel thump, and crash boom
      const len = ctx.sampleRate * 2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      // Prop engine harmonic pair
      engineOsc = ctx.createOscillator();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 62;
      engineSub = ctx.createOscillator();
      engineSub.type = 'triangle';
      engineSub.frequency.value = 31;

      const engFilter = ctx.createBiquadFilter();
      engFilter.type = 'lowpass';
      engFilter.frequency.value = 260;

      engineGain = ctx.createGain();
      engineGain.gain.value = 0;

      engineOsc.connect(engFilter);
      engineSub.connect(engFilter);
      engFilter.connect(engineGain);
      engineGain.connect(master);
      engineOsc.start();
      engineSub.start();

      // Continuous wind hiss bandpass
      const windSrc = ctx.createBufferSource();
      windSrc.buffer = noiseBuf;
      windSrc.loop = true;
      windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 420;
      windFilter.Q.value = 0.85;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      windSrc.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(master);
      windSrc.start();

      started = true;
      return true;
    } catch {
      ctx = null;
      return false;
    }
  }

  function update(flightState, activeFlying, dt = 0.016) {
    if (!ctx || !started) return;
    const now = ctx.currentTime;
    if (!activeFlying || muted || flightState.crashed) {
      engineGain.gain.setTargetAtTime(0, now, 0.08);
      windGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }

    const effThr = flightState.engineOut ? 0 : flightState.throttle;
    const baseFreq = 44 + effThr * 76 + (flightState.speedKt / 168) * 18;
    engineOsc.frequency.setTargetAtTime(baseFreq, now, 0.06);
    engineSub.frequency.setTargetAtTime(baseFreq * 0.5, now, 0.06);
    engineGain.gain.setTargetAtTime(flightState.engineOut ? 0.01 : 0.06 + effThr * 0.14, now, 0.08);

    const speedRatio = Math.min(1, Math.max(0, (flightState.speedKt - 35) / 135));
    const brakeBoost = flightState.airBrake ? 0.12 : 0;
    const gustBoost = flightState.gustActive ? 0.09 : 0;
    windFilter.frequency.setTargetAtTime(280 + speedRatio * 760, now, 0.08);
    windGain.gain.setTargetAtTime(0.02 + speedRatio * 0.13 + brakeBoost + gustBoost, now, 0.08);

    stallCooldown = Math.max(0, stallCooldown - dt);
    if (flightState.stall && stallCooldown <= 0) {
      playStallBeep();
      stallCooldown = 0.34;
    }
  }

  function playRingChime(clean = true) {
    if (!ensureContext() || muted) return;
    const now = ctx.currentTime;
    const notes = clean ? [523.25, 659.25, 783.99, 1046.5] : [440, 554.37];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      g.gain.setValueAtTime(0.001, now + i * 0.055);
      g.gain.linearRampToValueAtTime(0.22, now + i * 0.055 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.36);
      osc.connect(g);
      g.connect(master);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.38);
    });
  }

  function playDropWhistle() {
    if (!ensureContext() || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(240, now + 0.42);
    g.gain.setValueAtTime(0.14, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.46);
  }

  function playDeliveryFanfare(points) {
    if (!ensureContext() || muted) return;
    const now = ctx.currentTime;
    const freqs = points >= 400 ? [587.3, 739.9, 880, 1174.6] : points > 0 ? [493.88, 659.25] : [220, 185];
    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = points > 0 ? 'triangle' : 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.06);
      g.gain.setValueAtTime(0.16, now + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.28);
      osc.connect(g);
      g.connect(master);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.3);
    });
  }

  function playStallBeep() {
    if (!ctx || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(640, now);
    g.gain.setValueAtTime(0.09, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  function playTouchdown(smooth = true) {
    if (!ensureContext() || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(smooth ? 120 : 95, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.25);
    g.gain.setValueAtTime(smooth ? 0.28 : 0.45, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.3);
  }

  function playCrash() {
    if (!ensureContext() || muted || !noiseBuf) return;
    const now = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'lowpass';
    filt.frequency.setValueAtTime(820, now);
    filt.frequency.exponentialRampToValueAtTime(90, now + 0.65);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.55, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.7);
    src.connect(filt);
    filt.connect(g);
    g.connect(master);
    src.start(now);
    src.stop(now + 0.72);
  }

  function playClick() {
    if (!ensureContext() || muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(760, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.05);
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.06);
    osc.connect(g);
    g.connect(master);
    osc.start(now);
    osc.stop(now + 0.07);
  }

  function toggleMute() {
    muted = !muted;
    if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.42, ctx.currentTime, 0.04);
    return muted;
  }

  return {
    unlock: ensureContext,
    update,
    playRingChime,
    playDropWhistle,
    playDeliveryFanfare,
    playTouchdown,
    playCrash,
    playClick,
    toggleMute,
    isMuted: () => muted,
  };
}
