// Pure Web Audio API Procedural Synth — zero external assets, works 100% offline.
// Generates engine hum, drift cooling steam hiss, boil-over kettle whistle, countdowns, item chimes & podium fanfare.

export function createAudioSynth() {
  let ctx = null;
  let muted = false;
  let engineOsc = null;
  let engineGain = null;
  let steamGain = null;
  let noiseBuffer = null;

  function ensureContext() {
    if (muted) return null;
    if (!ctx && typeof window !== 'undefined') {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try {
        ctx = new AC();
        // Prebuild white noise buffer for steam hiss & sizzle
        noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 1.0, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
      } catch {
        return null;
      }
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function startLoopNodes() {
    const c = ensureContext();
    if (!c || engineOsc) return;
    engineOsc = c.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 65;

    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 260;

    engineGain = c.createGain();
    engineGain.gain.value = 0.0;

    engineOsc.connect(filter);
    filter.connect(engineGain);
    engineGain.connect(c.destination);
    engineOsc.start();

    if (noiseBuffer) {
      const steamSrc = c.createBufferSource();
      steamSrc.buffer = noiseBuffer;
      steamSrc.loop = true;
      const bp = c.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2100;
      bp.Q.value = 1.4;
      steamGain = c.createGain();
      steamGain.gain.value = 0.0;
      steamSrc.connect(bp);
      bp.connect(steamGain);
      steamGain.connect(c.destination);
      steamSrc.start();
    }
  }

  function tone(freq, dur, type = 'triangle', vol = 0.12, endFreq = freq) {
    const c = ensureContext();
    if (!c) return;
    const now = c.currentTime;
    const osc = c.createOscillator();
    const g = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(g);
    g.connect(c.destination);
    osc.start(now);
    osc.stop(now + dur);
  }

  function updateDriving(speedRatio, drifting, heat, active) {
    if (muted || !ctx || !engineOsc || !engineGain) return;
    const now = ctx.currentTime;
    if (!active) {
      engineGain.gain.setTargetAtTime(0, now, 0.08);
      if (steamGain) steamGain.gain.setTargetAtTime(0, now, 0.08);
      return;
    }
    const pitch = 58 + speedRatio * 135 + (heat > 70 ? 22 : 0);
    engineOsc.frequency.setTargetAtTime(pitch, now, 0.05);
    engineGain.gain.setTargetAtTime(0.032 + speedRatio * 0.025, now, 0.06);
    if (steamGain) {
      const hiss = drifting ? 0.055 : (heat > 75 ? 0.022 : 0.0);
      steamGain.gain.setTargetAtTime(hiss, now, 0.06);
    }
  }

  return {
    unlock() {
      startLoopNodes();
    },
    toggleMute() {
      muted = !muted;
      if (muted && engineGain && ctx) {
        engineGain.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
        if (steamGain) steamGain.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
      }
      return muted;
    },
    isMuted() {
      return muted;
    },
    updateDriving,
    playCountdown(go) {
      tone(go ? 880 : 440, go ? 0.34 : 0.16, 'square', 0.1, go ? 1175 : 440);
    },
    playItemPickup() {
      tone(587, 0.1, 'triangle', 0.12, 880);
      setTimeout(() => tone(1046, 0.14, 'triangle', 0.11, 1318), 70);
    },
    playItemUse(cat) {
      if (cat === 'cool') tone(920, 0.24, 'sine', 0.12, 420);
      else if (cat === 'boost') tone(260, 0.26, 'sawtooth', 0.1, 780);
      else if (cat === 'global') {
        tone(523, 0.18, 'triangle', 0.13, 784);
        setTimeout(() => tone(784, 0.22, 'triangle', 0.13, 1046), 90);
      } else tone(420, 0.16, 'square', 0.09, 640);
    },
    playMiniTurbo(tier2) {
      tone(tier2 ? 440 : 340, 0.24, 'sawtooth', 0.1, tier2 ? 980 : 660);
    },
    playBoilOver() {
      // Dramatic tea-kettle boil-over whistle!
      tone(1250, 0.45, 'sine', 0.14, 1680);
      setTimeout(() => tone(320, 0.35, 'sawtooth', 0.12, 110), 120);
    },
    playHit() {
      tone(220, 0.18, 'sawtooth', 0.12, 85);
    },
    playBump() {
      tone(140, 0.08, 'triangle', 0.07, 90);
    },
    playLapChime(finalLap) {
      tone(523, 0.12, 'triangle', 0.12);
      setTimeout(() => tone(659, 0.12, 'triangle', 0.12), 95);
      if (finalLap) setTimeout(() => tone(1046, 0.24, 'triangle', 0.14), 190);
    },
    playMedal() {
      tone(659, 0.1, 'triangle', 0.12);
      setTimeout(() => tone(880, 0.1, 'triangle', 0.12), 80);
      setTimeout(() => tone(1318, 0.24, 'triangle', 0.13), 160);
    },
    playFinish() {
      const notes = [523, 659, 784, 1046];
      notes.forEach((n, idx) => setTimeout(() => tone(n, 0.22, 'triangle', 0.13), idx * 105));
    },
  };
}
