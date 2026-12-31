import * as THREE from 'three';

const WEATHER_PRESETS = {
  day: { bg: 0x4fc3f7, fog: 0x7dd8ff, density: 0.0052, hemi: 1.2, sun: 2.5, sunColor: 0xfff0cc },
  night: { bg: 0x162547, fog: 0x1f3563, density: 0.0085, hemi: 0.92, sun: 1.38, sunColor: 0xc2dcff },
  fog: { bg: 0x9bb0c4, fog: 0x9bb0c4, density: 0.032, hemi: 0.9, sun: 1.15, sunColor: 0xd8e4f0 },
};

const BRIDGE_FALL_DELAY = 1.5;
const BRIDGE_RESPAWN_TIME = 10.0;
const MAJOR_BAT_SPOT = { x: 0, y: 0, z: 2.6 };
const MAJOR_BAT_RESPAWN_TIME = 45.0;

/** Manages dynamic weather (Day/Night/Fog), optional Crumbling Bridge tiles & Majör Sopası center pickup. */
export function createMaps(scene, arena, hemiLight, sunLight, audio) {
  let spawnSparks = null;
  const M = (c, r = 0.8, m = 0.1, ex = {}) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    tileOk: M(0xd6cbb6, 0.84, 0.04),
    tileTrim: M(0x9b8f7a, 0.86, 0.06),
    tileShake: M(0xffb703, 0.5, 0.1, { emissive: 0xfb8500, emissiveIntensity: 0.55 }),
    tileCrit: M(0xe63946, 0.45, 0.12, { emissive: 0xb91c1c, emissiveIntensity: 0.72 }),
    gold: M(0xffc940, 0.22, 0.88, { emissive: 0xd97706, emissiveIntensity: 0.45 }),
    batSteel: M(0xf8fafc, 0.18, 0.92, { emissive: 0x64748b, emissiveIntensity: 0.3 }),
    gripRed: M(0xd93838, 0.68, 0.08),
    beacon: M(0xffd43b, 0.2, 0, { emissive: 0xffa000, emissiveIntensity: 1.25, transparent: true, opacity: 0.32, depthWrite: false }),
  };

  // Optional 12 Crumbling Central Bridge tiles (2 cols × 6 rows, Fall Guys style)
  const bridgeGroup = new THREE.Group();
  bridgeGroup.visible = false;
  scene.add(bridgeGroup);
  const tileGeo = new THREE.BoxGeometry(2.5, 0.78, 2.9);
  const trimGeo = new THREE.BoxGeometry(2.56, 0.12, 2.96);
  const tiles = [];
  let tid = 0;
  for (let row = 0; row < 6; row++) {
    const minZ = -9 + row * 3, maxZ = minZ + 3, cz = (minZ + maxZ) * 0.5;
    for (let col = 0; col < 2; col++) {
      const minX = -2.6 + col * 2.6, maxX = minX + 2.6, cx = (minX + maxX) * 0.5;
      const root = new THREE.Group(); root.position.set(cx, -0.39, cz); bridgeGroup.add(root);
      const slab = new THREE.Mesh(tileGeo, mats.tileOk); slab.receiveShadow = true; slab.castShadow = true; root.add(slab);
      const trim = new THREE.Mesh(trimGeo, mats.tileTrim); trim.position.y = 0.34; trim.receiveShadow = true; root.add(trim);
      const collider = { minX, maxX, minY: -999, maxY: -998, minZ, maxZ, material: 'stone' };
      tiles.push({ id: tid++, minX, maxX, minZ, maxZ, cx, cz, root, slab, trim, collider, state: 'intact', timer: 0, dropY: 0, rotX: 0, rotZ: 0 });
    }
  }

  let crumblingEnabled = false;
  let bridgeCollidersAttached = false;

  function applyTileCollider(t) {
    if (crumblingEnabled && t.state !== 'fallen') { t.collider.minY = -0.8; t.collider.maxY = 0; }
    else { t.collider.minY = -999; t.collider.maxY = -998; }
  }

  function resetTiles() {
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      t.state = 'intact'; t.timer = 0; t.dropY = 0; t.rotX = 0; t.rotZ = 0;
      t.root.visible = true; t.root.position.set(t.cx, -0.39, t.cz); t.root.rotation.set(0, 0, 0);
      t.slab.material = mats.tileOk;
      applyTileCollider(t);
    }
  }

  function setCrumblingBridge(enabled) {
    crumblingEnabled = Boolean(enabled);
    bridgeGroup.visible = crumblingEnabled;
    arena.setSolidBridgeEnabled?.(!crumblingEnabled);
    if (crumblingEnabled && !bridgeCollidersAttached) {
      for (const t of tiles) arena.colliders.push(t.collider);
      bridgeCollidersAttached = true;
    } else if (!crumblingEnabled && bridgeCollidersAttached) {
      for (const t of tiles) {
        const idx = arena.colliders.indexOf(t.collider);
        if (idx !== -1) arena.colliders.splice(idx, 1);
      }
      bridgeCollidersAttached = false;
    }
    resetTiles();
  }

  function syncBridgeTiles(list = []) {
    if (!crumblingEnabled || !Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const src = list[i], t = tiles[src.id];
      if (!t || t.state === src.state) continue;
      const prev = t.state;
      t.state = src.state;
      if (t.state === 'shaking') { t.timer = BRIDGE_FALL_DELAY; }
      else if (t.state === 'fallen') {
        t.timer = BRIDGE_RESPAWN_TIME;
        if (prev !== 'fallen') audio?.playBridgeCrumble?.();
      } else if (t.state === 'intact') {
        t.timer = 0; t.dropY = 0; t.rotX = 0; t.rotZ = 0;
        t.root.visible = true; t.root.position.set(t.cx, -0.39, t.cz); t.root.rotation.set(0, 0, 0);
        t.slab.material = mats.tileOk;
      }
      applyTileCollider(t);
    }
  }

  // Center-field Majör Sopası pickup (single-use melee home-run bat)
  const batRoot = new THREE.Group();
  batRoot.position.set(MAJOR_BAT_SPOT.x, MAJOR_BAT_SPOT.y, MAJOR_BAT_SPOT.z);
  batRoot.visible = false;
  scene.add(batRoot);
  const batDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.1, 8), mats.gold);
  batDisc.position.y = 0.05; batRoot.add(batDisc);
  const batBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 3.2, 0.16), mats.beacon);
  batBeam.position.y = 1.6; batRoot.add(batBeam);
  const batSpin = new THREE.Group(); batSpin.position.y = 1.0; batRoot.add(batSpin);
  const bTilt = new THREE.Group(); bTilt.rotation.z = -0.55; batSpin.add(bTilt);
  const bGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.34, 7), mats.gripRed);
  bGrip.position.y = -0.36; bTilt.add(bGrip);
  const bBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.055, 0.72, 9), mats.batSteel);
  bBarrel.position.y = 0.16; bTilt.add(bBarrel);
  const bCap = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.095, 0.08, 9), mats.gold);
  bCap.position.y = 0.54; bTilt.add(bCap);
  const majorBat = { active: false, respawnTimer: 0, x: MAJOR_BAT_SPOT.x, y: MAJOR_BAT_SPOT.y, z: MAJOR_BAT_SPOT.z };

  function setMajorBat(state) {
    if (!state || !state.active) { majorBat.active = false; batRoot.visible = false; return; }
    majorBat.active = true; majorBat.respawnTimer = 0;
    majorBat.x = state.x ?? MAJOR_BAT_SPOT.x; majorBat.y = state.y ?? MAJOR_BAT_SPOT.y; majorBat.z = state.z ?? MAJOR_BAT_SPOT.z;
    batRoot.position.set(majorBat.x, majorBat.y, majorBat.z);
    batRoot.visible = true;
  }

  function spawnSoloMajorBat() { setMajorBat({ active: true, ...MAJOR_BAT_SPOT }); }

  function collectNearbyMajorBat(pos, ownedSlots) {
    if (!majorBat.active || !pos) return false;
    const has = ownedSlots instanceof Set ? ownedSlots.has(4) : Array.isArray(ownedSlots) && ownedSlots.includes(4);
    if (has) return false;
    if (Math.hypot(pos.x - majorBat.x, pos.z - majorBat.z) <= 1.85 && Math.abs(pos.y - majorBat.y) <= 1.6) {
      majorBat.active = false; majorBat.respawnTimer = MAJOR_BAT_RESPAWN_TIME; batRoot.visible = false;
      return true;
    }
    return false;
  }

  // Dynamic Weather state
  let currentWeather = 'day', weatherSettled = true, animT = 0, soloWeatherTimer = 50;
  const bgTarget = new THREE.Color(WEATHER_PRESETS.day.bg);
  const fogTarget = new THREE.Color(WEATHER_PRESETS.day.fog);
  const sunTarget = new THREE.Color(WEATHER_PRESETS.day.sunColor);

  function setWeather(w) {
    currentWeather = WEATHER_PRESETS[w] ? w : 'day';
    const p = WEATHER_PRESETS[currentWeather];
    bgTarget.setHex(p.bg); fogTarget.setHex(p.fog); sunTarget.setHex(p.sunColor);
    weatherSettled = false;
  }

  function update(dt, player, isSolo, ui) {
    animT += dt;
    if (!weatherSettled) {
      const pr = WEATHER_PRESETS[currentWeather];
      const alpha = Math.min(1, dt * 1.4);
      scene.background?.lerp?.(bgTarget, alpha);
      if (scene.fog) {
        scene.fog.color.lerp(fogTarget, alpha);
        scene.fog.density += (pr.density - scene.fog.density) * alpha;
      }
      if (hemiLight) hemiLight.intensity += (pr.hemi - hemiLight.intensity) * alpha;
      if (sunLight) { sunLight.intensity += (pr.sun - sunLight.intensity) * alpha; sunLight.color.lerp(sunTarget, alpha); }
      const dDens = scene.fog ? Math.abs(pr.density - scene.fog.density) : 0;
      const dHemi = hemiLight ? Math.abs(pr.hemi - hemiLight.intensity) : 0;
      const dSun = sunLight ? Math.abs(pr.sun - sunLight.intensity) : 0;
      if (dDens < 0.0001 && dHemi < 0.005 && dSun < 0.005) {
        scene.background?.copy?.(bgTarget);
        if (scene.fog) { scene.fog.color.copy(fogTarget); scene.fog.density = pr.density; }
        if (hemiLight) hemiLight.intensity = pr.hemi;
        if (sunLight) { sunLight.intensity = pr.sun; sunLight.color.copy(sunTarget); }
        weatherSettled = true;
      }
    }

    if (isSolo && ui?.getActiveScreen?.() === 'playing') {
      if ((soloWeatherTimer -= dt) <= 0) {
        soloWeatherTimer = 50;
        const next = currentWeather === 'day' ? (Math.random() < 0.55 ? 'night' : 'fog') : 'day';
        setWeather(next); audio?.playWeatherShift?.();
        ui?.showCombatBanner?.(next === 'night' ? '🌙 GECE ÇÖKTÜ!' : next === 'fog' ? '🌫️ YOĞUN SİS İNDİ!' : '☀️ GÜN DOĞDU!', true);
      }
      if (!majorBat.active && majorBat.respawnTimer > 0 && (majorBat.respawnTimer -= dt) <= 0) spawnSoloMajorBat();
    }

    if (majorBat.active) {
      batSpin.rotation.y = animT * 2.1;
      batSpin.position.y = 1.0 + Math.sin(animT * 3.1) * 0.14;
    }

    if (!crumblingEnabled) return;
    const pp = player?.state?.position;
    for (let i = 0; i < tiles.length; i++) {
      const t = tiles[i];
      if (isSolo && pp && !player.isSpectator?.() && player.getHealth?.() > 0) {
        if (t.state === 'intact' && pp.y >= -0.3 && pp.y <= 0.45 && pp.x >= t.minX - 0.35 && pp.x <= t.maxX + 0.35 && pp.z >= t.minZ - 0.35 && pp.z <= t.maxZ + 0.35) {
          t.state = 'shaking'; t.timer = BRIDGE_FALL_DELAY;
        } else if (t.state === 'shaking' && (t.timer -= dt) <= 0) {
          t.state = 'fallen'; t.timer = BRIDGE_RESPAWN_TIME; applyTileCollider(t);
          audio?.playBridgeCrumble?.(); spawnSparks?.({ x: t.cx, y: 0, z: t.cz }, 8, true);
        } else if (t.state === 'fallen' && (t.timer -= dt) <= 0) {
          t.state = 'intact'; t.timer = 0; t.dropY = 0; t.rotX = 0; t.rotZ = 0;
          t.root.visible = true; t.root.position.set(t.cx, -0.39, t.cz); t.root.rotation.set(0, 0, 0);
          t.slab.material = mats.tileOk; applyTileCollider(t);
        }
      }
      if (t.state === 'shaking') {
        if (!isSolo) t.timer = Math.max(0, t.timer - dt);
        t.slab.material = t.timer < 0.55 ? mats.tileCrit : mats.tileShake;
        const j = 0.08 + (1 - Math.min(1, t.timer / BRIDGE_FALL_DELAY)) * 0.08;
        t.root.position.set(t.cx + Math.sin(animT * 52 + i) * j, -0.39 + Math.cos(animT * 60 + i) * j * 0.5, t.cz);
      } else if (t.state === 'fallen') {
        t.dropY += 16 * dt; t.rotX += dt * 2.8; t.rotZ += dt * 1.9;
        t.root.position.set(t.cx, -0.39 - t.dropY, t.cz);
        t.root.rotation.set(t.rotX, 0, t.rotZ);
        if (t.dropY > 10) t.root.visible = false;
      }
    }
  }

  return {
    setWeather, setCrumblingBridge, syncBridgeTiles,
    setMajorBat, spawnSoloMajorBat, collectNearbyMajorBat,
    setSpawnSparks: (fn) => { spawnSparks = fn || null; }, update,
  };
}
