import * as THREE from 'three';

const MAX_DIST = 28.0;
const _right = new THREE.Vector3();

const SURFACE_PROFILES = {
  wood: { f0: 165, f1: 62, bodyGain: 0.34, filter: 'bandpass', nf0: 540, nf1: 240, q: 2.2, nGain: 0.32, dur: 0.095 },
  metal: { f0: 980, f1: 640, bodyGain: 0.16, filter: 'highpass', nf0: 2400, nf1: 1200, q: 1.4, nGain: 0.28, dur: 0.11 },
  sand: { f0: 110, f1: 48, bodyGain: 0.16, filter: 'bandpass', nf0: 1650, nf1: 720, q: 1.2, nGain: 0.34, dur: 0.12 },
  grass: { f0: 95, f1: 44, bodyGain: 0.14, filter: 'bandpass', nf0: 780, nf1: 320, q: 1.1, nGain: 0.24, dur: 0.105 },
  concrete: { f0: 130, f1: 52, bodyGain: 0.26, filter: 'bandpass', nf0: 1150, nf1: 460, q: 1.8, nGain: 0.32, dur: 0.082 },
  stone: { f0: 130, f1: 52, bodyGain: 0.26, filter: 'bandpass', nf0: 1150, nf1: 460, q: 1.8, nGain: 0.32, dur: 0.082 },
};

/** Procedural Web Audio surface-aware footsteps with stereo panning and wall muffling ("ses kasma"). */
export function createFootsteps(camera) {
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

  function playStepSound(surface, gainScale, pan, muffled, isLand) {
    const c = ensure();
    if (!c || !master || !noiseBuf || gainScale <= 0.005) return;
    const p = SURFACE_PROFILES[surface] || SURFACE_PROFILES.stone;
    const jit = 0.9 + Math.random() * 0.22;
    const t0 = c.currentTime;
    const dur = isLand ? p.dur * 1.65 : p.dur;
    const effVol = gainScale * (muffled ? 0.68 : 1.0);

    // Output bus: optional muffle LPF -> optional StereoPanner -> master
    let outNode = master;
    let panner = null;
    if (typeof c.createStereoPanner === 'function') {
      try {
        panner = c.createStereoPanner();
        panner.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), t0);
        panner.connect(master);
        outNode = panner;
      } catch {}
    }
    let muffleNode = null;
    if (muffled) {
      muffleNode = c.createBiquadFilter();
      muffleNode.type = 'lowpass';
      muffleNode.frequency.setValueAtTime(620, t0);
      muffleNode.Q.value = 0.8;
      muffleNode.connect(outNode);
      outNode = muffleNode;
    }

    // Low heel/body thump
    const osc = c.createOscillator();
    const og = c.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((isLand ? 95 : p.f0) * jit, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, (isLand ? 36 : p.f1) * jit), t0 + dur);
    og.gain.setValueAtTime(0.0001, t0);
    og.gain.linearRampToValueAtTime((isLand ? 0.44 : p.bodyGain) * effVol, t0 + 0.004);
    og.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(og); og.connect(outNode);
    osc.start(t0); osc.stop(t0 + dur + 0.02);

    // Surface grit / boot scuff noise burst
    const src = c.createBufferSource();
    src.buffer = noiseBuf;
    const flt = c.createBiquadFilter();
    flt.type = p.filter;
    flt.Q.value = isLand ? p.q * 0.65 : p.q;
    flt.frequency.setValueAtTime(p.nf0 * jit, t0);
    flt.frequency.exponentialRampToValueAtTime(Math.max(80, p.nf1 * jit), t0 + dur);
    const ng = c.createGain();
    ng.gain.setValueAtTime(0.0001, t0);
    ng.gain.linearRampToValueAtTime((isLand ? 0.46 : p.nGain) * effVol, t0 + 0.005);
    ng.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(flt); flt.connect(ng); ng.connect(outNode);
    src.start(t0); src.stop(t0 + dur + 0.02);

    if (isLand) {
      const osc2 = c.createOscillator();
      const og2 = c.createGain();
      const t1 = t0 + 0.042;
      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(84 * jit, t1);
      osc2.frequency.exponentialRampToValueAtTime(32, t1 + 0.09);
      og2.gain.setValueAtTime(0.0001, t1);
      og2.gain.linearRampToValueAtTime(0.28 * effVol, t1 + 0.005);
      og2.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.09);
      osc2.connect(og2); og2.connect(outNode);
      osc2.start(t1); osc2.stop(t1 + 0.11);
    }
  }

  function playLocal(surface = 'stone', isLand = false) {
    playStepSound(surface, isLand ? 0.36 : 0.26, 0, false, isLand);
  }

  function playSpatial(worldPos, surface = 'stone', { isLand = false, muffled = false, isTeammate = false } = {}) {
    if (!camera || !worldPos) return;
    const dx = worldPos.x - camera.position.x;
    const dy = worldPos.y - camera.position.y;
    const dz = worldPos.z - camera.position.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist >= MAX_DIST) return;
    const att = Math.pow(1 - dist / MAX_DIST, 1.55) * (isTeammate ? 0.62 : 1.0);
    _right.set(1, 0, 0).applyQuaternion(camera.quaternion);
    const hLen = Math.max(1.2, Math.hypot(dx, dz));
    const pan = Math.max(-1, Math.min(1, (dx * _right.x + dz * _right.z) / hLen));
    playStepSound(surface, (isLand ? 0.52 : 0.42) * att, pan, muffled, isLand);
  }

  return {
    unlock: ensure,
    setVolume: (v) => { vol = Math.max(0, Math.min(1, Number(v))); if (master) master.gain.value = vol; },
    playLocal,
    playSpatial,
  };
}
