/** Procedural Web Audio synthesizer for 101 CS guns, scope, bouncing grenades & flashbang ring. */
export function createCsAudio() {
  const AudioCtx = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : null;
  let ctx = null, master = null, noiseBuf = null, vol = 0.45;

  function ensure() {
    if (!AudioCtx) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.value = vol;
        master.connect(ctx.destination);
        noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      } catch { ctx = null; return null; }
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(type, f0, f1, dur, gainPeak, delay = 0) {
    const c = ensure(); if (!c || !master) return;
    const t0 = c.currentTime + delay, osc = c.createOscillator(), g = c.createGain();
    osc.type = type; osc.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g); g.connect(master); osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  function noise(filterType, f0, f1, q, dur, gainPeak, delay = 0) {
    const c = ensure(); if (!c || !master || !noiseBuf) return;
    const t0 = c.currentTime + delay, src = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    src.buffer = noiseBuf; f.type = filterType; f.Q.value = q; f.frequency.setValueAtTime(f0, t0);
    if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0); g.gain.linearRampToValueAtTime(gainPeak, t0 + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(f); f.connect(g); g.connect(master); src.start(t0); src.stop(t0 + dur + 0.02);
  }

  return {
    unlock: ensure,
    setVolume: (v) => { vol = Math.max(0, Math.min(1, Number(v))); if (master) master.gain.value = vol; },
    playAwpShot: () => {
      tone('sawtooth', 120, 28, 0.42, 0.62);
      noise('lowpass', 2400, 140, 0.9, 0.46, 0.68);
      noise('bandpass', 3600, 900, 1.5, 0.14, 0.42);
      // Iconic mechanical bolt-pull clack
      tone('square', 780, 320, 0.04, 0.14, 0.42);
      noise('highpass', 2600, 1400, 2.0, 0.06, 0.16, 0.43);
      tone('square', 460, 880, 0.045, 0.14, 0.68);
    },
    playSmgShot: () => {
      tone('triangle', 260, 72, 0.06, 0.34);
      noise('bandpass', 2200, 620, 1.6, 0.065, 0.32);
    },
    playPistolShot: () => {
      tone('triangle', 310, 65, 0.095, 0.44);
      noise('bandpass', 2600, 480, 1.4, 0.11, 0.42);
    },
    playReload: (done = false) => {
      if (done) { tone('square', 520, 980, 0.05, 0.18, 0.0); noise('highpass', 2400, 1600, 2.2, 0.06, 0.16, 0.04); }
      else { tone('square', 420, 180, 0.05, 0.14); }
    },
    playScopeToggle: (inScope) => tone('sine', inScope ? 1150 : 880, inScope ? 1580 : 620, 0.055, 0.12),
    playGrenadeBounce: () => { tone('triangle', 1420, 920, 0.06, 0.18); noise('highpass', 3000, 1800, 2.2, 0.04, 0.12); },
    playHeExplosion: () => {
      tone('sawtooth', 92, 22, 0.56, 0.62);
      tone('triangle', 120, 26, 0.48, 0.64);
      noise('lowpass', 1200, 110, 1.0, 0.62, 0.68);
    },
    playFlashPop: (strength = 1.0) => {
      const k = Math.max(0.15, Math.min(1, strength));
      noise('bandpass', 3400, 420, 0.8, 0.28, 0.55 * k);
      tone('sine', 4200, 4050, 1.5 * k, 0.22 * k, 0.02);
    },
    playSmokeHiss: () => {
      tone('square', 290, 110, 0.05, 0.12);
      noise('bandpass', 1600, 420, 0.9, 1.1, 0.36, 0.04);
    },
    playDryClick: () => tone('square', 900, 420, 0.025, 0.1),
    playRifleShot: () => {
      tone('sawtooth', 165, 42, 0.14, 0.44);
      noise('bandpass', 1800, 320, 1.3, 0.15, 0.46);
    },
    playKnifeSlash: (heavy = false) => {
      noise('bandpass', heavy ? 900 : 1400, heavy ? 260 : 380, 2.0, heavy ? 0.18 : 0.12, heavy ? 0.4 : 0.3);
      tone('sine', heavy ? 520 : 880, 240, 0.09, 0.12);
    },
    playBuySound: () => {
      tone('triangle', 680, 920, 0.06, 0.22, 0.0);
      tone('sine', 1240, 1320, 0.09, 0.18, 0.05);
    },
    playRoundFanfare: (won = true) => {
      if (won) { tone('triangle', 523, 523, 0.16, 0.22, 0); tone('triangle', 659, 659, 0.16, 0.22, 0.12); tone('triangle', 784, 790, 0.32, 0.25, 0.24); }
      else { tone('sawtooth', 240, 200, 0.22, 0.18, 0); tone('sawtooth', 190, 140, 0.35, 0.2, 0.18); }
    },
  };
}
