import * as THREE from 'three';
import { TORCH_SPOTS } from './props.js';

const WEATHER_PRESETS = {
  day: { bg: 0x4fc3f7, fog: 0x7dd8ff, near: 68, far: 165, hemi: 1.2, sun: 2.4, sunColor: 0xfff4d4 },
  night: { bg: 0x091024, fog: 0x0d1730, near: 26, far: 105, hemi: 0.34, sun: 0.42, sunColor: 0x8cb8ff },
  fog: { bg: 0x9bb0c4, fog: 0x9bb0c4, near: 9, far: 42, hemi: 0.85, sun: 1.05, sunColor: 0xd8e4f0 },
};

const JUMP_PADS = [
  { x: -5.5, y: 0, z: -12.5, vx: 2.0, vy: 18.2, vz: 13.5 },
  { x: 5.5, y: 0, z: -12.5, vx: -2.0, vy: 18.2, vz: 13.5 },
  { x: -5.5, y: 0, z: 12.5, vx: 2.0, vy: 18.2, vz: -13.5 },
  { x: 5.5, y: 0, z: 12.5, vx: -2.0, vy: 18.2, vz: -13.5 },
  { x: -18.5, y: 0, z: 6.5, vx: -12.5, vy: 15.2, vz: -3.0 },
  { x: 18.5, y: 0, z: 6.5, vx: 12.5, vy: 15.2, vz: -3.0 },
  { x: -28.5, y: 5.7, z: 0, vx: 17.0, vy: 15.5, vz: 0 },
  { x: 28.5, y: 5.7, z: 0, vx: -17.0, vy: 15.5, vz: 0 },
  { x: -17.5, y: 0, z: -24.0, vx: 0, vy: 15.5, vz: 13.0 },
  { x: 17.5, y: 0, z: -24.0, vx: 0, vy: 15.5, vz: 13.0 },
  { x: -17.5, y: 0, z: 24.0, vx: 0, vy: 15.5, vz: -13.0 },
  { x: 17.5, y: 0, z: 24.0, vx: 0, vy: 15.5, vz: -13.0 },
];

/** Manages selectable maps (Classic vs Sky Trickshot w/ Mancınık jump pads) & dynamic Night/Fog weather. */
export function createMaps(scene, arena, hemiLight, sunLight, audio, spawnSparksCb) {
  let spawnSparks = spawnSparksCb || null;
  const baseColliderCount = arena.colliders.length;
  const skyGroup = new THREE.Group();
  skyGroup.visible = false;
  scene.add(skyGroup);
  const skyColliders = [];

  const M = (c, r = 0.85, m = 0.1, ex = {}) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    stone: M(0xd8ceb8, 0.82), trim: M(0xfff3d6, 0.78), cliff: M(0x8e7c66, 0.92),
    wood: M(0xa9632c, 0.88), woodDark: M(0x6e3a16, 0.9),
    padDisc: M(0x38bdf8, 0.2, 0.2, { emissive: 0x0ea5e9, emissiveIntensity: 1.55 }),
    padRing: M(0xffc940, 0.25, 0.75, { emissive: 0xd98a00, emissiveIntensity: 0.9 }),
    halo: M(0xffaa33, 0.2, 0, { emissive: 0xff7b00, emissiveIntensity: 1.4, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
  };

  const addPlat = (x1, x2, y1, y2, z1, z2, mat = mats.stone, col = true) => {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minY = Math.min(y1, y2), maxY = Math.max(y1, y2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const m = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), mat);
    m.position.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
    m.castShadow = true; m.receiveShadow = true; skyGroup.add(m);
    if (col) skyColliders.push({ minX, maxX, minY, maxY, minZ, maxZ, material: 'stone' });
    return m;
  };

  // Center Sky Sniper Platform (Y = 9.2)
  addPlat(-5.5, 5.5, 8.6, 9.2, -3.5, 3.5, mats.stone);
  addPlat(-5.7, 5.7, 9.02, 9.22, -3.7, 3.7, mats.trim, false);
  for (const [px, pz] of [[-4.8, -2.8], [4.8, -2.8], [-4.8, 2.8], [4.8, 2.8]]) {
    addPlat(px - 0.35, px + 0.35, -5.0, 8.6, pz - 0.35, pz + 0.35, mats.cliff, false);
    addPlat(px - 0.22, px + 0.22, 9.2, 10.2, pz - 0.22, pz + 0.22, mats.wood, false);
  }
  // West & East Floating Sniper Platforms (Y = 5.7)
  for (const xs of [-1, 1]) {
    addPlat(25.5 * xs, 32.5 * xs, 5.1, 5.7, -6.0, 6.0, mats.stone);
    addPlat(25.3 * xs, 32.7 * xs, 5.52, 5.72, -6.2, 6.2, mats.trim, false);
    addPlat(28.0 * xs, 30.0 * xs, -5.2, 5.1, -1.2, 1.2, mats.cliff, false);
    addPlat(25.5 * xs, 26.0 * xs, 5.7, 6.55, -5.8, -2.2, mats.trim);
    addPlat(25.5 * xs, 26.0 * xs, 5.7, 6.55, 2.2, 5.8, mats.trim);
  }
  // North & South Upper Trickshot Balconies (Y = 6.2)
  for (const s of [-1, 1]) for (const xs of [-1, 1]) {
    addPlat(16.5 * xs, 22.5 * xs, 5.6, 6.2, 16.0 * s, 22.0 * s, mats.stone);
    addPlat(16.3 * xs, 22.7 * xs, 6.02, 6.22, 15.8 * s, 22.2 * s, mats.trim, false);
    addPlat(19.0 * xs, 20.0 * xs, 0, 5.6, 18.5 * s, 19.5 * s, mats.cliff, false);
  }

  // Mancınık Jump Pads (glowing catapult discs)
  const padBaseGeo = new THREE.BoxGeometry(2.3, 0.26, 2.3);
  const padRingGeo = new THREE.CylinderGeometry(1.0, 1.12, 0.14, 8);
  const padDiscGeo = new THREE.CylinderGeometry(0.76, 0.76, 0.18, 8);
  const chevronGeo = new THREE.ConeGeometry(0.45, 0.55, 4);
  const padMeshes = JUMP_PADS.map((p) => {
    const g = new THREE.Group(); g.position.set(p.x, p.y, p.z); skyGroup.add(g);
    const b = new THREE.Mesh(padBaseGeo, mats.woodDark); b.position.y = 0.13; b.castShadow = true; b.receiveShadow = true; g.add(b);
    const r = new THREE.Mesh(padRingGeo, mats.padRing); r.position.y = 0.28; g.add(r);
    const d = new THREE.Mesh(padDiscGeo, mats.padDisc); d.position.y = 0.34; g.add(d);
    const chev = new THREE.Mesh(chevronGeo, mats.padDisc); chev.position.y = 0.95; chev.rotation.y = Math.PI * 0.25; g.add(chev);
    return { ...p, chev };
  });

  // Night / Fog warm emissive lantern halos on the 8 existing braziers (no extra lights per AGENTS.md!)
  const haloGeo = new THREE.CylinderGeometry(0.45, 3.2, 4.4, 8, 1, true);
  const lanternHalos = TORCH_SPOTS.map(([tx, ty, tz]) => {
    const m = new THREE.Mesh(haloGeo, mats.halo);
    m.position.set(tx, ty + 0.3, tz); m.visible = false; scene.add(m);
    return m;
  });

  let currentMap = 'classic', currentWeather = 'day', targetWeather = 'day';
  let padDebounce = 0, animT = 0, soloWeatherTimer = 50;
  const bgTarget = new THREE.Color(WEATHER_PRESETS.day.bg);
  const fogTarget = new THREE.Color(WEATHER_PRESETS.day.fog);
  const sunTarget = new THREE.Color(WEATHER_PRESETS.day.sunColor);

  function setMap(key) {
    currentMap = key === 'sky' ? 'sky' : 'classic';
    skyGroup.visible = currentMap === 'sky';
    arena.colliders.length = baseColliderCount;
    if (currentMap === 'sky') {
      for (let i = 0; i < skyColliders.length; i++) arena.colliders.push(skyColliders[i]);
    }
  }

  function setWeather(w) {
    targetWeather = WEATHER_PRESETS[w] ? w : 'day';
    currentWeather = targetWeather;
    const p = WEATHER_PRESETS[targetWeather];
    bgTarget.setHex(p.bg); fogTarget.setHex(p.fog); sunTarget.setHex(p.sunColor);
    const glow = targetWeather !== 'day';
    for (let i = 0; i < lanternHalos.length; i++) lanternHalos[i].visible = glow;
  }

  function update(dt, player, isSolo, ui) {
    animT += dt;
    if (padDebounce > 0) padDebounce = Math.max(0, padDebounce - dt);

    // Smooth atmospheric weather transitions
    const pr = WEATHER_PRESETS[targetWeather];
    const alpha = Math.min(1, dt * 1.4);
    scene.background?.lerp?.(bgTarget, alpha);
    if (scene.fog) {
      scene.fog.color.lerp(fogTarget, alpha);
      scene.fog.near += (pr.near - scene.fog.near) * alpha;
      scene.fog.far += (pr.far - scene.fog.far) * alpha;
    }
    if (hemiLight) hemiLight.intensity += (pr.hemi - hemiLight.intensity) * alpha;
    if (sunLight) {
      sunLight.intensity += (pr.sun - sunLight.intensity) * alpha;
      sunLight.color.lerp(sunTarget, alpha);
    }
    for (let i = 0; i < lanternHalos.length; i++) {
      if (lanternHalos[i].visible) lanternHalos[i].scale.setScalar(0.95 + Math.sin(animT * 5.5 + i) * 0.08);
    }

    // Solo dynamic weather cycle every 50s
    if (isSolo && ui?.getActiveScreen?.() === 'playing') {
      if ((soloWeatherTimer -= dt) <= 0) {
        soloWeatherTimer = 50;
        const next = currentWeather === 'day' ? (Math.random() < 0.55 ? 'night' : 'fog') : 'day';
        setWeather(next); audio?.playWeatherShift?.();
        ui?.showCombatBanner?.(next === 'night' ? '🌙 GECE ÇÖKTÜ!' : next === 'fog' ? '🌫️ YOĞUN SİS İNDİ!' : '☀️ GÜN DOĞDU!', true);
      }
    }

    if (currentMap !== 'sky') return;
    for (let i = 0; i < padMeshes.length; i++) {
      const p = padMeshes[i];
      p.chev.position.y = 0.85 + Math.sin(animT * 4.5 + i * 0.6) * 0.25;
      p.chev.rotation.y += dt * 1.8;
    }
    if (padDebounce <= 0 && player && !player.isSpectator?.() && !player.isMountedCannon?.() && player.getHealth?.() > 0) {
      const pp = player.state.position;
      for (let i = 0; i < JUMP_PADS.length; i++) {
        const pad = JUMP_PADS[i];
        if (Math.hypot(pp.x - pad.x, pp.z - pad.z) <= 1.65 && Math.abs(pp.y - pad.y) <= 1.3) {
          padDebounce = 0.65;
          player.launchPad?.(pad.vx, pad.vy, pad.vz);
          audio?.playJumpPad?.();
          spawnSparks?.({ x: pad.x, y: pad.y + 0.5, z: pad.z }, 16, false);
          ui?.showCombatBanner?.('🚀 MANCINIK!', false);
          break;
        }
      }
    }
  }

  return {
    setMap, getMap: () => currentMap, setWeather, getWeather: () => currentWeather,
    setSpawnSparks: (fn) => { spawnSparks = fn || null; }, update,
  };
}
