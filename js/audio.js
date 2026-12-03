/* ==========================================================================
   AETHER Ø1 — Pure Web Audio API Synthesizer & Spatial HRTF DSP Engine (v2)
   2048-FFT logarithmic spectrum, ctx.suspend() power saving, lookahead clock,
   standalone ANC cabin simulator, drone ducking, 2ms click-free envelopes.
   ========================================================================== */
(function () {
  'use strict';

  const NUM_BANDS = 56;

  let ctx = null;
  let masterGain = null;
  let compressor = null;
  let analyser = null;
  let convolver = null;
  let ambientPadGain = null;
  let cabinNoiseGain = null;
  let demoBusGain = null;
  let spatialPanner = null;
  let toneFilter = null;
  let studioShelf = null;

  let soundEnabled = false;
  let demoPlaying = false;
  let ancPreviewActive = false;
  let currentPreset = 'velvet';
  let currentAnc = 'anc';
  let lastHoverAt = 0;

  // Web Audio Lookahead Scheduler State
  let lookaheadTimer = null;
  let suspendTimeout = null;
  let nextNoteTime = 0;
  let stepIndex = 0;
  const STEP_SEC = 0.28;
  const SCHEDULE_AHEAD_SEC = 0.14;

  let freqArray = null;
  let waveArray = null;
  let logBands = null;
  const bandsOut = new Float32Array(NUM_BANDS);
  const stateListeners = [];

  function notifyListeners() {
    stateListeners.forEach((fn) => {
      try { fn({ soundEnabled, demoPlaying, currentAnc, currentPreset }); } catch (_) {}
    });
  }

  function createImpulseResponse(audioCtx, duration, decay) {
    const rate = audioCtx.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = audioCtx.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        const env = Math.pow(1 - i / length, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.48;
      }
    }
    return impulse;
  }

  function createPinkBrownNoiseBuffer(audioCtx, seconds) {
    const rate = audioCtx.sampleRate;
    const len = rate * seconds;
    const buf = audioCtx.createBuffer(1, len, rate);
    const out = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.997 * b0 + white * 0.029;
      b1 = 0.985 * b1 + white * 0.035;
      b2 = 0.950 * b2 + white * 0.052;
      out[i] = (b0 + b1 + b2 + white * 0.022) * 0.42;
    }
    return buf;
  }

  function buildLogBandTable(sampleRate, fftSize) {
    const binCount = fftSize / 2;
    const minFreq = 38;
    const maxFreq = Math.min(12500, sampleRate * 0.45);
    const bands = [];
    for (let i = 0; i < NUM_BANDS; i++) {
      const f0 = minFreq * Math.pow(maxFreq / minFreq, i / NUM_BANDS);
      const f1 = minFreq * Math.pow(maxFreq / minFreq, (i + 1) / NUM_BANDS);
      let b0 = Math.max(1, Math.floor((f0 * fftSize) / sampleRate));
      let b1 = Math.min(binCount - 1, Math.ceil((f1 * fftSize) / sampleRate));
      if (b1 < b0) b1 = b0;
      bands.push([b0, b1]);
    }
    return bands;
  }

  function ensureContext() {
    if (suspendTimeout) {
      clearTimeout(suspendTimeout);
      suspendTimeout = null;
    }
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return ctx;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0001;

    // Mastering limiter/compressor keeps waveform lively & clip-free
    compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -14;
    compressor.knee.value = 12;
    compressor.ratio.value = 4;
    compressor.attack.value = 0.005;
    compressor.release.value = 0.16;

    // 2048-point FFT for rich logarithmic bass-to-air resolution (Item 9)
    analyser = ctx.createAnalyser();
    analyser.fftSize = 2048;
    analyser.minDecibels = -90;
    analyser.maxDecibels = -18;
    analyser.smoothingTimeConstant = 0.78;
    freqArray = new Uint8Array(analyser.frequencyBinCount);
    waveArray = new Float32Array(analyser.fftSize);
    logBands = buildLogBandTable(ctx.sampleRate, analyser.fftSize);

    masterGain.connect(compressor);
    compressor.connect(analyser);
    analyser.connect(ctx.destination);

    // Algorithmic Stereo Hall Reverb
    convolver = ctx.createConvolver();
    convolver.buffer = createImpulseResponse(ctx, 2.1, 2.7);
    const reverbGain = ctx.createGain();
    reverbGain.gain.value = 0.30;
    convolver.connect(reverbGain);
    reverbGain.connect(masterGain);

    // Pure Studio Mastering High-Shelf Filter (differentiates Pure Studio vs Adaptive ANC)
    studioShelf = ctx.createBiquadFilter();
    studioShelf.type = 'highshelf';
    studioShelf.frequency.value = 4800;
    studioShelf.gain.value = 0;

    // Tone-shaping filter for presets
    toneFilter = ctx.createBiquadFilter();
    toneFilter.type = 'lowpass';
    toneFilter.frequency.value = 3800;
    toneFilter.Q.value = 0.75;
    toneFilter.connect(studioShelf);
    studioShelf.connect(masterGain);
    studioShelf.connect(convolver);

    // 360 HRTF Spatial Panner
    spatialPanner = ctx.createPanner();
    try {
      spatialPanner.panningModel = 'HRTF';
    } catch (_) {
      spatialPanner.panningModel = 'equalpower';
    }
    spatialPanner.distanceModel = 'inverse';
    spatialPanner.refDistance = 1;
    spatialPanner.maxDistance = 10;
    spatialPanner.positionX.value = 0;
    spatialPanner.positionY.value = 0.05;
    spatialPanner.positionZ.value = -0.8;

    demoBusGain = ctx.createGain();
    demoBusGain.gain.value = 0.88;
    spatialPanner.connect(demoBusGain);
    demoBusGain.connect(toneFilter);

    // Subtle Studio Ambient Drone (auto-ducked during Demo or Transparency test!)
    ambientPadGain = ctx.createGain();
    ambientPadGain.gain.value = 0.022;
    ambientPadGain.connect(masterGain);

    [130.81, 196.00, 246.94].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const flt = ctx.createBiquadFilter();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq;
      osc.detune.value = (idx - 1) * 4;
      flt.type = 'lowpass';
      flt.frequency.value = 420;
      osc.connect(flt);
      flt.connect(ambientPadGain);
      osc.start();
    });

    // Cabin / Urban Ambient Noise Floor for Standalone & Demo ANC Simulator
    cabinNoiseGain = ctx.createGain();
    cabinNoiseGain.gain.value = 0.0;
    const noiseSrc = ctx.createBufferSource();
    noiseSrc.buffer = createPinkBrownNoiseBuffer(ctx, 4);
    noiseSrc.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 380;
    noiseFilter.Q.value = 0.50;
    noiseSrc.connect(noiseFilter);
    noiseFilter.connect(cabinNoiseGain);
    cabinNoiseGain.connect(masterGain);
    noiseSrc.start();

    return ctx;
  }

  function updateDroneDucking() {
    if (!ctx || !ambientPadGain) return;
    const now = ctx.currentTime;
    const shouldDuck = demoPlaying || (ancPreviewActive && currentAnc === 'transparency');
    ambientPadGain.gain.cancelScheduledValues(now);
    ambientPadGain.gain.setTargetAtTime(shouldDuck ? 0.0001 : 0.022, now, 0.08);
  }

  function setSoundEnabled(nextState) {
    soundEnabled = Boolean(nextState);
    if (soundEnabled) {
      if (!ensureContext()) return false;
      const now = ctx.currentTime;
      masterGain.gain.cancelScheduledValues(now);
      masterGain.gain.setTargetAtTime(0.90, now, 0.05);
      updateDroneDucking();
      updateAncAudioLevels(false);
      playStartupBloom();
    } else {
      if (demoPlaying) stopDemoInternal();
      ancPreviewActive = false;
      if (ctx && masterGain) {
        const now = ctx.currentTime;
        masterGain.gain.cancelScheduledValues(now);
        masterGain.gain.setTargetAtTime(0.0001, now, 0.035);
        if (cabinNoiseGain) cabinNoiseGain.gain.setTargetAtTime(0.0, now, 0.03);
        // Suspend AudioContext after fade-out so 0% CPU is used while muted (Item 10.2)
        if (suspendTimeout) clearTimeout(suspendTimeout);
        suspendTimeout = setTimeout(() => {
          if (!soundEnabled && ctx && ctx.state === 'running') {
            ctx.suspend().catch(() => {});
          }
        }, 165);
      }
    }
    notifyListeners();
    return soundEnabled;
  }

  function playStartupBloom() {
    if (!ctx || !soundEnabled) return;
    const now = ctx.currentTime;
    [261.63, 392.00, 587.33, 659.25].forEach((f, i) => {
      const t0 = now + i * 0.045;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.055, t0 + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.65);
      osc.connect(g);
      g.connect(convolver);
      g.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.7);
    });
  }

  function playHover() {
    if (!ctx || !soundEnabled || ctx.state !== 'running') return;
    const perfNow = performance.now();
    if (perfNow - lastHoverAt < 55) return;
    lastHoverAt = perfNow;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(2600, now);
    osc.frequency.exponentialRampToValueAtTime(1350, now + 0.014);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.018, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.016);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.018);
  }

  function playClick() {
    if (!ctx || !soundEnabled || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(155, now + 0.034);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.06, now + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.038);
    osc.connect(g);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.042);
  }

  function playSwatch(index) {
    if (!ctx || !soundEnabled) return;
    const notes = [523.25, 587.33, 659.25, 783.99, 987.77];
    const base = notes[(index || 0) % notes.length];
    const now = ctx.currentTime;
    [base, base * 1.5].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(f, now);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.linearRampToValueAtTime(idx === 0 ? 0.06 : 0.025, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.42);
      osc.connect(g);
      g.connect(convolver);
      g.connect(masterGain);
      osc.start(now);
      osc.stop(now + 0.45);
    });
  }

  function playExplode(opening) {
    if (!ctx || !soundEnabled) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(opening ? 190 : 620, now);
    osc.frequency.exponentialRampToValueAtTime(opening ? 640 : 180, now + 0.24);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.05, now + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.26);
    osc.connect(g);
    g.connect(convolver);
    g.connect(masterGain);
    osc.start(now);
    osc.stop(now + 0.28);
  }

  function playSuccess() {
    if (!ctx || !soundEnabled) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((f, i) => {
      const t0 = now + i * 0.055;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, t0);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.linearRampToValueAtTime(0.055, t0 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.55);
      osc.connect(g);
      g.connect(convolver);
      g.connect(masterGain);
      osc.start(t0);
      osc.stop(t0 + 0.6);
    });
  }

  /* ------------------------------------------------------------------------
     SAMPLE-ACCURATE LOOKAHEAD DEMO SEQUENCER & STANDALONE ANC SIMULATOR
     ------------------------------------------------------------------------ */
  const CHORD_PROGRESSIONS = [
    { bass: 65.41, notes: [261.63, 329.63, 392.00, 493.88, 587.33, 783.99] }, // Cmaj9
    { bass: 55.00, notes: [220.00, 261.63, 329.63, 392.00, 493.88, 659.25] }, // Am9
    { bass: 43.65, notes: [174.61, 220.00, 261.63, 329.63, 392.00, 523.25] }, // Fmaj9
    { bass: 49.00, notes: [196.00, 246.94, 293.66, 392.00, 440.00, 587.33] }  // G6/9
  ];

  function scheduleDemoNote(step, time) {
    const bar = Math.floor(step / 8) % CHORD_PROGRESSIONS.length;
    const beat = step % 8;
    const prog = CHORD_PROGRESSIONS[bar];

    // Deep planar bass foundation
    if (beat === 0 || beat === 4) {
      const sub = ctx.createOscillator();
      const subG = ctx.createGain();
      sub.type = currentPreset === 'subbass' ? 'sawtooth' : 'sine';
      const subFreq = currentPreset === 'subbass' ? prog.bass : prog.bass * 2;
      sub.frequency.setValueAtTime(subFreq, time);
      const subAmp = currentPreset === 'subbass' ? 0.24 : 0.16;
      subG.gain.setValueAtTime(0.0001, time);
      subG.gain.linearRampToValueAtTime(subAmp, time + 0.025);
      subG.gain.exponentialRampToValueAtTime(0.0001, time + 1.05);
      sub.connect(subG);
      subG.connect(toneFilter);
      sub.start(time);
      sub.stop(time + 1.1);
    }

    // Warm polyphonic chord pad on beat 0
    if (beat === 0) {
      prog.notes.slice(0, 4).forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = currentPreset === 'velvet' ? 'triangle' : 'sawtooth';
        osc.frequency.setValueAtTime(freq, time);
        osc.detune.setValueAtTime((idx - 1.5) * 5, time);
        const padAmp = currentPreset === 'velvet' ? 0.065 : 0.038;
        g.gain.setValueAtTime(0.0001, time);
        g.gain.linearRampToValueAtTime(padAmp, time + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0001, time + 2.15);
        osc.connect(g);
        g.connect(toneFilter);
        osc.start(time);
        osc.stop(time + 2.2);
      });
    }

    // Spatialised 360° crystalline arpeggio + upper harmonic shimmer across spectrum
    const arpBase = prog.notes[(beat * 2 + bar) % prog.notes.length];
    const octMult = currentPreset === 'reference' ? 2 : 1;
    [arpBase * octMult, arpBase * octMult * 2].forEach((freq, layerIdx) => {
      const pluck = ctx.createOscillator();
      const pluckG = ctx.createGain();
      pluck.type = layerIdx === 0 ? 'triangle' : 'sine';
      pluck.frequency.setValueAtTime(freq, time);
      const peak = layerIdx === 0 ? 0.14 : (currentPreset === 'reference' ? 0.065 : 0.032);
      pluckG.gain.setValueAtTime(0.0001, time);
      pluckG.gain.linearRampToValueAtTime(peak, time + 0.008);
      pluckG.gain.exponentialRampToValueAtTime(0.0001, time + 0.34);
      pluck.connect(pluckG);
      pluckG.connect(spatialPanner);
      pluck.start(time);
      pluck.stop(time + 0.38);
    });
  }

  function runSchedulerTick() {
    if (!ctx || !demoPlaying || !soundEnabled) return;
    while (nextNoteTime < ctx.currentTime + SCHEDULE_AHEAD_SEC) {
      scheduleDemoNote(stepIndex, nextNoteTime);
      nextNoteTime += STEP_SEC;
      stepIndex++;
    }
  }

  function startDemo() {
    if (!soundEnabled) {
      setSoundEnabled(true);
    } else {
      ensureContext();
    }
    if (demoPlaying) return true;
    demoPlaying = true;
    ancPreviewActive = true;
    stepIndex = 0;
    nextNoteTime = ctx.currentTime + 0.03;
    applyPresetFilter();
    updateDroneDucking();
    updateAncAudioLevels(false);
    runSchedulerTick();
    lookaheadTimer = setInterval(runSchedulerTick, 45);
    notifyListeners();
    return true;
  }

  function stopDemoInternal() {
    demoPlaying = false;
    if (lookaheadTimer) {
      clearInterval(lookaheadTimer);
      lookaheadTimer = null;
    }
    updateDroneDucking();
    updateAncAudioLevels(false);
  }

  function stopDemo() {
    stopDemoInternal();
    notifyListeners();
  }

  function applyPresetFilter() {
    if (!ctx || !toneFilter) return;
    const now = ctx.currentTime;
    if (currentPreset === 'velvet') {
      toneFilter.frequency.setTargetAtTime(3400, now, 0.08);
    } else if (currentPreset === 'reference') {
      toneFilter.frequency.setTargetAtTime(15000, now, 0.08);
    } else {
      toneFilter.frequency.setTargetAtTime(4800, now, 0.08);
    }
  }

  function setPreset(presetKey) {
    currentPreset = presetKey;
    applyPresetFilter();
    const mapIdx = presetKey === 'velvet' ? 0 : (presetKey === 'reference' ? 2 : 4);
    playSwatch(mapIdx);
    notifyListeners();
  }

  function updateAncAudioLevels(withTransitionCue) {
    if (!ctx || !cabinNoiseGain || !studioShelf) return;
    const now = ctx.currentTime;
    let targetNoise = 0.0;
    if (soundEnabled && (demoPlaying || ancPreviewActive)) {
      if (currentAnc === 'transparency') targetNoise = 0.16;
      else if (currentAnc === 'anc') targetNoise = 0.0008; // -48 dB phase cancellation
      else targetNoise = 0.0;
    }
    cabinNoiseGain.gain.cancelScheduledValues(now);
    cabinNoiseGain.gain.setTargetAtTime(targetNoise, now, 0.10);

    // Pure Studio adds +5.5dB mastering air high-shelf so it sounds distinct from ANC
    studioShelf.gain.setTargetAtTime(currentAnc === 'studio' ? 5.5 : 0.0, now, 0.08);
    updateDroneDucking();

    if (withTransitionCue && soundEnabled) {
      if (currentAnc === 'anc') {
        const sw = ctx.createOscillator();
        const sg = ctx.createGain();
        sw.type = 'sine';
        sw.frequency.setValueAtTime(340, now);
        sw.frequency.exponentialRampToValueAtTime(58, now + 0.28);
        sg.gain.setValueAtTime(0.0001, now);
        sg.gain.linearRampToValueAtTime(0.07, now + 0.015);
        sg.gain.exponentialRampToValueAtTime(0.0001, now + 0.30);
        sw.connect(sg);
        sg.connect(masterGain);
        sw.start(now);
        sw.stop(now + 0.32);
      } else if (currentAnc === 'studio') {
        playSwatch(4);
      } else {
        playClick();
      }
    }
  }

  function setAncMode(mode) {
    currentAnc = mode;
    ancPreviewActive = true;
    if (!soundEnabled) {
      setSoundEnabled(true);
    } else {
      ensureContext();
    }
    updateAncAudioLevels(true);
    notifyListeners();
  }

  function setSpatialPosition(azimuthRad, distanceNorm) {
    if (!ctx || !spatialPanner) return;
    const d = Math.max(0.2, Math.min(1.5, distanceNorm || 0.75)) * 1.8;
    const x = Math.sin(azimuthRad) * d;
    const z = -Math.cos(azimuthRad) * d;
    const now = ctx.currentTime;
    spatialPanner.positionX.setTargetAtTime(x, now, 0.04);
    spatialPanner.positionZ.setTargetAtTime(z, now, 0.04);
  }

  function getSpectrumMetrics() {
    if (!analyser || !soundEnabled || (ctx && ctx.state !== 'running')) {
      return { active: false, energy: 0, bands: null, wave: null };
    }
    analyser.getByteFrequencyData(freqArray);
    analyser.getFloatTimeDomainData(waveArray);

    let total = 0;
    for (let i = 0; i < NUM_BANDS; i++) {
      const [b0, b1] = logBands[i];
      let sum = 0;
      for (let b = b0; b <= b1; b++) sum += freqArray[b];
      const avg = sum / (b1 - b0 + 1) / 255;
      // Gentle high-frequency visual tilt (+3.5 dB/oct) so treble harmonics shine evenly
      const tilt = 1.0 + (i / (NUM_BANDS - 1)) * 1.45;
      const v = Math.min(1, avg * tilt);
      bandsOut[i] = v;
      total += v;
    }
    const energy = Math.min(1, (total / NUM_BANDS) * 2.2);
    return { active: true, energy, bands: bandsOut, wave: waveArray };
  }

  window.AetherAudio = {
    isEnabled: () => soundEnabled,
    isDemoPlaying: () => demoPlaying,
    onStateChange: (fn) => stateListeners.push(fn),
    setSoundEnabled,
    toggleSound: () => setSoundEnabled(!soundEnabled),
    startDemo,
    stopDemo,
    toggleDemo: () => (demoPlaying ? (stopDemo(), false) : startDemo()),
    setPreset,
    setAncMode,
    setSpatialPosition,
    playHover,
    playClick,
    playSwatch,
    playExplode,
    playSuccess,
    getSpectrumMetrics
  };
})();