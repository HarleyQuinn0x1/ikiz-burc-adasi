/**
 * Procedural Web Audio API synthesizer (zero external audio files).
 * Safely degrades to no-ops in environments without AudioContext (e.g. Node tests).
 */
export function createAudio() {
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext || window.webkitAudioContext
      : null;

  let ctx = null;
  let master = null;
  let noiseBuffer = null;

  function ensureContext() {
    if (!AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.value = 0.45;
        master.connect(ctx.destination);

        // Pre-generate 1s reusable white noise buffer once
        const length = Math.floor(ctx.sampleRate);
        noiseBuffer = ctx.createBuffer(1, length, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
      } catch {
        ctx = null;
        return null;
      }
    }
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function unlock() {
    ensureContext();
  }

  function playTone(type, freqStart, freqEnd, duration, peakGain, delay = 0) {
    const c = ensureContext();
    if (!c || !master) return;
    const t0 = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), t0 + duration);
    }
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + duration + 0.02);
  }

  function playNoiseSweep(filterType, freqStart, freqEnd, q, duration, peakGain, delay = 0) {
    const c = ensureContext();
    if (!c || !master || !noiseBuffer) return;
    const t0 = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = noiseBuffer;

    const filter = c.createBiquadFilter();
    filter.type = filterType;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(freqStart, t0);
    if (freqEnd !== freqStart) {
      filter.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
    }

    const gain = c.createGain();
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(peakGain, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start(t0);
    src.stop(t0 + duration + 0.02);
  }

  function playSwordWhoosh(heavy = false) {
    if (heavy) {
      playNoiseSweep('bandpass', 620, 190, 2.2, 0.22, 0.42);
    } else {
      playNoiseSweep('bandpass', 950, 260, 2.0, 0.16, 0.36);
    }
  }

  function playMetalClang(intensity = 1.0) {
    const vol = Math.min(1.4, Math.max(0.2, intensity));
    playTone('triangle', 1180, 1140, 0.22, 0.22 * vol);
    playTone('sine', 2410, 2320, 0.18, 0.16 * vol);
    playTone('sine', 3890, 3680, 0.14, 0.11 * vol);
    playNoiseSweep('highpass', 3200, 1800, 1.2, 0.06, 0.22 * vol);
  }

  function playWoodHit(intensity = 1.0) {
    const vol = Math.min(1.4, Math.max(0.2, intensity));
    playTone('triangle', 220, 85, 0.09, 0.34 * vol);
    playNoiseSweep('bandpass', 750, 420, 4.0, 0.08, 0.32 * vol);
  }

  function playBowDraw() {
    const c = ensureContext();
    if (!c || !master) return;
    const t0 = c.currentTime;
    const osc = c.createOscillator();
    const filter = c.createBiquadFilter();
    const gain = c.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(135, t0);
    osc.frequency.linearRampToValueAtTime(215, t0 + 0.18);
    filter.type = 'bandpass';
    filter.frequency.value = 520;
    filter.Q.value = 3.5;
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(0.08, t0 + 0.05);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.2);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + 0.22);
  }

  function playArrowRelease(charge = 1.0) {
    const k = Math.max(0, Math.min(1, charge));
    playTone('triangle', 160 + 80 * k, 95, 0.11, 0.26 + 0.1 * k);
    playNoiseSweep('highpass', 2600, 900, 1.0, 0.12, 0.24 + 0.12 * k);
  }

  function playCrossbowFire() {
    playTone('square', 980, 420, 0.025, 0.14);
    playTone('triangle', 185, 65, 0.12, 0.42);
    playNoiseSweep('bandpass', 3800, 1400, 1.6, 0.14, 0.36);
  }

  function playCrossbowReloadTick(isComplete = false) {
    if (isComplete) {
      playTone('triangle', 1420, 980, 0.06, 0.2);
      playTone('sine', 2180, 2050, 0.09, 0.14, 0.03);
    } else {
      playTone('square', 680, 340, 0.03, 0.1);
      playNoiseSweep('highpass', 2400, 1500, 2.0, 0.03, 0.1);
    }
  }

  function playParry() {
    playTone('triangle', 1650, 1580, 0.45, 0.28);
    playTone('sine', 2940, 2810, 0.38, 0.22);
    playTone('sine', 4420, 4120, 0.3, 0.16);
    // Layered shimmering spark crackle bursts
    playNoiseSweep('bandpass', 5200, 3400, 3.0, 0.06, 0.3, 0.0);
    playNoiseSweep('bandpass', 6900, 4200, 3.5, 0.05, 0.24, 0.04);
    playNoiseSweep('bandpass', 7800, 4800, 3.5, 0.06, 0.2, 0.09);
  }

  function playHitMarker() {
    playTone('triangle', 1900, 1500, 0.035, 0.16);
  }

  function playDummyTelegraph() {
    playNoiseSweep('bandpass', 2800, 4200, 4.0, 0.11, 0.12);
    playTone('sine', 920, 1240, 0.09, 0.07);
  }

  function playWeaponEquip(slot) {
    if (slot === 0) {
      playNoiseSweep('bandpass', 1800, 4600, 2.8, 0.16, 0.18);
      playTone('sine', 1680, 2620, 0.14, 0.09);
    } else if (slot === 1) {
      playTone('triangle', 145, 72, 0.1, 0.24);
      playTone('sine', 1320, 1180, 0.07, 0.08, 0.03);
    } else if (slot === 2) {
      playTone('triangle', 260, 195, 0.11, 0.16);
      playNoiseSweep('bandpass', 720, 480, 3.0, 0.12, 0.1);
    } else {
      playTone('square', 420, 180, 0.04, 0.12);
      playTone('triangle', 155, 92, 0.09, 0.2, 0.04);
      playTone('sine', 1480, 1260, 0.06, 0.09, 0.07);
    }
  }

  function playSwordSlash(parity = 0) {
    if (parity === 0) {
      playNoiseSweep('bandpass', 1200, 320, 2.2, 0.18, 0.42);
      playTone('sine', 1450, 920, 0.11, 0.07);
    } else {
      playNoiseSweep('bandpass', 920, 240, 2.4, 0.2, 0.44);
      playTone('sine', 1180, 760, 0.12, 0.08);
    }
  }

  function playParryRaise() {
    playTone('triangle', 1420, 2120, 0.12, 0.14);
    playNoiseSweep('highpass', 3000, 2200, 1.5, 0.07, 0.16);
  }

  function playSpearThrust() {
    playNoiseSweep('bandpass', 720, 190, 2.8, 0.24, 0.46);
    playTone('sine', 640, 320, 0.14, 0.09);
  }

  function playSpearHit() {
    playTone('triangle', 165, 58, 0.14, 0.45);
    playNoiseSweep('bandpass', 620, 260, 3.2, 0.12, 0.38);
    playTone('sine', 1850, 1480, 0.06, 0.12, 0.01);
  }

  function playPickup() {
    playTone('triangle', 520, 520, 0.11, 0.2, 0.0);
    playTone('triangle', 780, 780, 0.12, 0.22, 0.07);
    playTone('sine', 1040, 1080, 0.22, 0.24, 0.14);
  }

  function playDamageTaken() {
    playTone('triangle', 145, 48, 0.18, 0.5);
    playNoiseSweep('lowpass', 920, 220, 1.5, 0.15, 0.42);
  }

  function playHeal() {
    playTone('sine', 523, 523, 0.12, 0.18, 0.0);
    playTone('sine', 698, 698, 0.12, 0.19, 0.06);
    playTone('sine', 880, 880, 0.14, 0.2, 0.12);
    playTone('triangle', 1047, 1060, 0.24, 0.22, 0.18);
  }

  function playBowCancel() {
    playTone('triangle', 160, 92, 0.08, 0.18);
    playNoiseSweep('bandpass', 520, 260, 3.0, 0.06, 0.12);
  }

  function playCannonFire() {
    playTone('triangle', 120, 32, 0.34, 0.65);
    playNoiseSweep('lowpass', 1400, 180, 1.2, 0.32, 0.55);
  }

  function playCannonLaunch() {
    playTone('triangle', 115, 30, 0.36, 0.68);
    playNoiseSweep('lowpass', 1500, 220, 1.2, 0.34, 0.56);
    playNoiseSweep('bandpass', 420, 1350, 2.0, 0.55, 0.34, 0.08);
  }

  function playCannonLand() {
    playTone('triangle', 120, 40, 0.16, 0.44);
    playNoiseSweep('lowpass', 650, 150, 1.5, 0.14, 0.34);
  }

  function playFireIgnite() {
    playNoiseSweep('bandpass', 520, 2100, 1.8, 0.24, 0.42);
    playTone('triangle', 320, 680, 0.14, 0.22, 0.02);
  }

  function playDeflect(perfect = false) {
    playTone('triangle', perfect ? 1980 : 1240, perfect ? 2960 : 880, perfect ? 0.32 : 0.16, 0.38);
    playTone('sine', perfect ? 2960 : 1680, perfect ? 3420 : 1320, perfect ? 0.28 : 0.1, 0.26, 0.015);
    playNoiseSweep('highpass', 3200, 1800, 2.0, 0.09, 0.24);
  }

  function playJavelinThrow() {
    playNoiseSweep('bandpass', 640, 180, 2.2, 0.32, 0.48);
    playTone('triangle', 220, 78, 0.16, 0.32);
  }

  function playHeadshotDing() {
    playTone('sine', 2600, 2680, 0.26, 0.42);
    playTone('triangle', 3900, 3820, 0.2, 0.3, 0.01);
  }

  function playWarHorn() {
    playTone('sawtooth', 196, 198, 0.22, 0.18, 0.0);
    playTone('sawtooth', 294, 296, 0.26, 0.22, 0.16);
    playTone('sawtooth', 392, 388, 0.56, 0.24, 0.34);
    playNoiseSweep('lowpass', 920, 480, 1.4, 0.72, 0.22, 0.05);
  }

  function setVolume(v) { if (master) master.gain.value = Math.max(0, Math.min(1, Number(v))); }
  function playJumpPad() { playTone('triangle', 220, 760, 0.28, 0.36); playNoiseSweep('bandpass', 400, 1800, 2.0, 0.22, 0.24); }
  function playSmokePop() { playTone('square', 280, 120, 0.06, 0.14); playNoiseSweep('bandpass', 1400, 320, 0.8, 0.85, 0.34, 0.03); }
  function playPavisePlace() { playTone('triangle', 125, 48, 0.18, 0.48); playNoiseSweep('lowpass', 720, 180, 1.4, 0.15, 0.34); }
  function playPaviseBreak() { playTone('triangle', 180, 52, 0.22, 0.46); playNoiseSweep('bandpass', 1100, 240, 1.8, 0.28, 0.48); }
  function playShutterClick() { playNoiseSweep('highpass', 2400, 900, 2.2, 0.05, 0.42); playTone('sine', 1650, 620, 0.08, 0.28, 0.02); }
  function playWeatherShift() { playNoiseSweep('lowpass', 480, 160, 1.0, 1.4, 0.26); playTone('sine', 130, 98, 1.2, 0.14); }
  function playMajorBatClang() {
    playTone('triangle', 960, 920, 0.55, 0.45, 0.0);
    playTone('sine', 1940, 1890, 0.48, 0.36, 0.01);
    playTone('sine', 3180, 3050, 0.32, 0.26, 0.015);
    playNoiseSweep('highpass', 2600, 900, 1.8, 0.09, 0.44, 0.0);
    playNoiseSweep('bandpass', 700, 180, 1.6, 0.32, 0.38, 0.03);
  }
  function playBridgeCrumble() { playTone('triangle', 120, 42, 0.32, 0.44); playNoiseSweep('lowpass', 580, 130, 1.2, 0.35, 0.38); }

  function playFlagEvent(captured = false) {
    if (captured) {
      playTone('triangle', 523, 523, 0.16, 0.24, 0.0);
      playTone('triangle', 659, 659, 0.16, 0.25, 0.12);
      playTone('triangle', 784, 784, 0.18, 0.26, 0.24);
      playTone('sine', 1047, 1060, 0.38, 0.28, 0.38);
    } else {
      playTone('triangle', 440, 587, 0.18, 0.24, 0.0);
      playTone('triangle', 587, 494, 0.2, 0.2, 0.12);
    }
  }

  function playExplosion() {
    playTone('sawtooth', 95, 24, 0.48, 0.46);
    playTone('triangle', 82, 26, 0.42, 0.5);
    playNoiseSweep('bandpass', 900, 140, 1.4, 0.45, 0.58);
  }

  function playShieldPickup() {
    playTone('triangle', 784, 784, 0.12, 0.19, 0.0);
    playTone('sine', 1047, 1047, 0.14, 0.2, 0.06);
    playTone('triangle', 1319, 1319, 0.16, 0.2, 0.12);
    playTone('sine', 1568, 1590, 0.28, 0.22, 0.18);
  }

  function playLogRelease() {
    playTone('square', 420, 210, 0.07, 0.16, 0.0);
    playTone('triangle', 135, 52, 0.22, 0.45, 0.08);
    playNoiseSweep('lowpass', 620, 140, 1.8, 0.55, 0.36, 0.12);
  }

  function playLogImpact() {
    playTone('triangle', 155, 44, 0.24, 0.56);
    playNoiseSweep('bandpass', 780, 190, 2.2, 0.22, 0.46);
    playTone('sine', 1420, 920, 0.08, 0.14, 0.02);
  }

  return {
    unlock,
    playSwordWhoosh,
    playMetalClang,
    playWoodHit,
    playBowDraw,
    playArrowRelease,
    playCrossbowFire,
    playCrossbowReloadTick,
    playParry,
    playHitMarker,
    playDummyTelegraph,
    playWeaponEquip,
    playSwordSlash,
    playParryRaise,
    playSpearThrust,
    playSpearHit,
    playPickup,
    playDamageTaken,
    playHeal,
    playBowCancel,
    playCannonFire,
    playCannonLaunch,
    playCannonLand,
    playExplosion,
    playShieldPickup,
    playLogRelease,
    playLogImpact,
    playFireIgnite,
    playDeflect,
    playJavelinThrow,
    playHeadshotDing,
    playWarHorn,
    playFlagEvent,
    setVolume,
    playJumpPad,
    playSmokePop,
    playPavisePlace,
    playPaviseBreak,
    playShutterClick,
    playWeatherShift,
    playMajorBatClang,
    playBridgeCrumble,
  };
}
