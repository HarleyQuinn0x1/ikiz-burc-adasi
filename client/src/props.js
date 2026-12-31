import * as THREE from 'three';

export const TORCH_SPOTS = [
  [-3.5, 1.98, -9.9], [3.5, 1.98, -9.9], [-3.5, 1.98, 9.9], [3.5, 1.98, 9.9],
  [-4.0, 1.98, -25.1], [4.0, 1.98, -25.1], [-4.0, 1.98, 25.1], [4.0, 1.98, 25.1],
];

export const BARREL_SPOTS = [
  [-1.9, 0, -4.5], [1.9, 0, 4.5],
  [-16.5, 0, -2.5], [16.5, 0, 2.5],
  [-8.5, 0, -21.5], [8.5, 0, 21.5],
];
const BARREL_RADIUS = 5.0;
const BARREL_RESPAWN_SEC = 30.0;

export const FLAG_BASES = {
  blue: { x: 0, y: 3.4, z: -31.8 },
  red: { x: 0, y: 3.4, z: 31.8 },
};

export function isNearTorch(pt, radius = 2.5) {
  if (!pt) return false;
  for (let i = 0; i < TORCH_SPOTS.length; i++) {
    const [tx, ty, tz] = TORCH_SPOTS[i];
    if (Math.hypot(pt.x - tx, pt.y - ty, pt.z - tz) <= radius) return true;
  }
  return false;
}

/** Manages pooled explosive powder barrels & CTF waving castle flags. */
export function createProps(scene, audio, spawnSparksCb) {
  let spawnSparks = spawnSparksCb || null;
  const group = new THREE.Group();
  scene.add(group);

  const M = (c, r = 0.85, m = 0.1, ex = {}) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    wood: M(0x7c3f1c, 0.9), iron: M(0x2d343e, 0.45, 0.72), stripe: M(0xe63946, 0.55, 0.1, { emissive: 0x80151c, emissiveIntensity: 0.45 }),
    fuse: M(0xffb703, 0.3, 0, { emissive: 0xff6d00, emissiveIntensity: 1.5 }),
    fire: M(0xff7b1c, 0.25, 0, { emissive: 0xff4500, emissiveIntensity: 1.6, transparent: true, opacity: 0.92, depthWrite: false }),
    ring: M(0xffd166, 0.25, 0, { emissive: 0xff9f1c, emissiveIntensity: 1.2, transparent: true, opacity: 0.8, depthWrite: false }),
    gold: M(0xffc940, 0.25, 0.85),
    blue: M(0x2b6cb0, 0.55, 0.1, { emissive: 0x164c99, emissiveIntensity: 0.4 }),
    red: M(0xd93838, 0.55, 0.1, { emissive: 0x991616, emissiveIntensity: 0.4 }),
    blueBeam: M(0x4ea8ff, 0.2, 0, { emissive: 0x2b6cb0, emissiveIntensity: 1.1, transparent: true, opacity: 0.25, depthWrite: false }),
    redBeam: M(0xff6b6b, 0.2, 0, { emissive: 0xd93838, emissiveIntensity: 1.1, transparent: true, opacity: 0.25, depthWrite: false }),
  };

  // 6 pooled explosive powder barrels
  const bBodyGeo = new THREE.CylinderGeometry(0.42, 0.44, 1.05, 8);
  const bBandGeo = new THREE.CylinderGeometry(0.46, 0.46, 0.1, 8);
  const bStripeGeo = new THREE.CylinderGeometry(0.45, 0.45, 0.24, 8);
  const bFuseGeo = new THREE.BoxGeometry(0.14, 0.22, 0.14);
  const barrels = BARREL_SPOTS.map(([x, y, z], i) => {
    const root = new THREE.Group(); root.position.set(x, y, z); group.add(root);
    const add = (g, m, yy) => { const mesh = new THREE.Mesh(g, m); mesh.position.y = yy; mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh); return mesh; };
    add(bBodyGeo, mats.wood, 0.53);
    add(bBandGeo, mats.iron, 0.18); add(bBandGeo, mats.iron, 0.88);
    add(bStripeGeo, mats.stripe, 0.53);
    const fuse = add(bFuseGeo, mats.fuse, 1.14);
    return { id: `br_${i}`, x, y, z, hp: 2, active: true, respawnTimer: 0, root, fuse };
  });

  // Pooled barrel explosion bursts
  const fireGeo = new THREE.BoxGeometry(1.4, 1.4, 1.4);
  const ringGeo = new THREE.CylinderGeometry(1.2, 1.2, 0.09, 10);
  const bursts = Array.from({ length: 6 }, () => {
    const fireMat = mats.fire.clone(), ringMat = mats.ring.clone();
    const g = new THREE.Group();
    const fire = new THREE.Mesh(fireGeo, fireMat); g.add(fire);
    const ring = new THREE.Mesh(ringGeo, ringMat); ring.position.y = 0.06; g.add(ring);
    g.visible = false; group.add(g);
    return { group: g, fire, ring, fireMat, ringMat, active: false, t: 0, dur: 0.52 };
  });

  // 2 CTF world flags (hidden unless CTF mode active)
  const flags = {};
  for (const team of ['blue', 'red']) {
    const base = FLAG_BASES[team];
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.1, 8), team === 'blue' ? mats.blue : mats.red);
    baseRing.position.set(base.x, base.y + 0.05, base.z); baseRing.visible = false; group.add(baseRing);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.4, 0.18), team === 'blue' ? mats.blueBeam : mats.redBeam);
    beam.position.set(base.x, base.y + 2.2, base.z); beam.visible = false; group.add(beam);

    const poleGroup = new THREE.Group(); poleGroup.position.set(base.x, base.y, base.z); poleGroup.visible = false; group.add(poleGroup);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.8, 6), mats.gold);
    pole.position.y = 1.4; pole.castShadow = true; poleGroup.add(pole);
    const finial = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), mats.gold);
    finial.position.y = 2.86; poleGroup.add(finial);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.78, 0.08), team === 'blue' ? mats.blue : mats.red);
    cloth.position.set(0.64, 2.38, 0); cloth.castShadow = true; poleGroup.add(cloth);
    flags[team] = { team, state: 'home', baseRing, beam, poleGroup, cloth };
  }

  function triggerBarrelBurst(pt, player) {
    if (!pt) return;
    const b = bursts.find((x) => !x.active) || bursts[0];
    b.active = true; b.t = 0; b.group.position.set(pt.x, pt.y, pt.z);
    b.fire.scale.set(0.5, 0.5, 0.5); b.ring.scale.set(0.5, 1, 0.5);
    b.fireMat.opacity = 0.95; b.ringMat.opacity = 0.85; b.group.visible = true;
    spawnSparks?.(pt, 22, false);
    audio?.playExplosion?.();
    if (player?.state?.position) {
      const d = Math.hypot(player.state.position.x - pt.x, player.state.position.y - pt.y, player.state.position.z - pt.z);
      if (d < 18) player.addShake?.(0.55 * (1 - d / 18), 0.3);
    }
  }

  function raycastBarrels(p0, p1) {
    let best = null;
    const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i]; if (!b.active) continue;
      let tMin = 0, tMax = 1;
      const axes = [
        [p0.x, dx, b.x - 0.48, b.x + 0.48],
        [p0.y, dy, b.y, b.y + 1.18],
        [p0.z, dz, b.z - 0.48, b.z + 0.48],
      ];
      let hit = true;
      for (let a = 0; a < 3; a++) {
        const [o, d, minB, maxB] = axes[a];
        if (Math.abs(d) < 1e-8) { if (o < minB || o > maxB) { hit = false; break; } continue; }
        let t1 = (minB - o) / d, t2 = (maxB - o) / d;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1); tMax = Math.min(tMax, t2);
        if (tMin > tMax) { hit = false; break; }
      }
      if (hit && (!best || tMin < best.t)) {
        best = { barrel: b, t: tMin, point: { x: p0.x + dx * tMin, y: p0.y + dy * tMin, z: p0.z + dz * tMin } };
      }
    }
    return best;
  }

  function setBarrels(list = []) {
    for (let i = 0; i < barrels.length; i++) {
      const b = barrels[i], src = list[i];
      if (!src) continue;
      b.active = Boolean(src.active); b.hp = src.hp ?? 2; b.root.visible = b.active;
    }
  }

  function onBarrelExplode(data, player) {
    if (data?.barrels) setBarrels(data.barrels);
    triggerBarrelBurst(data?.point, player);
  }

  function damageBarrelLocal(barrel, flaming, weapon, arena, player, ui, spawnDmgFn) {
    if (!barrel || !barrel.active) return false;
    const instant = Boolean(flaming || weapon === 'cannon' || weapon === 'barrel');
    barrel.hp = instant ? 0 : Math.max(0, barrel.hp - 1);
    if (barrel.hp > 0) { spawnSparks?.({ x: barrel.x, y: barrel.y + 0.8, z: barrel.z }, 8, true); audio?.playWoodHit?.(1.1); return false; }
    const detonate = (b) => {
      if (!b.active) return;
      b.active = false; b.hp = 0; b.respawnTimer = BARREL_RESPAWN_SEC; b.root.visible = false;
      const pt = { x: b.x, y: b.y + 0.6, z: b.z };
      triggerBarrelBurst(pt, player);
      ui?.showCombatBanner?.('🛢️ BARUT FIÇISI PATLADI!', true);
      if (arena?.dummies) {
        for (const dm of arena.dummies) {
          if (!dm.alive) continue;
          const dx = dm.position.x - pt.x, dy = (dm.position.y + 0.9) - pt.y, dz = dm.position.z - pt.z;
          const d = Math.hypot(dx, dy, dz);
          if (d <= BARREL_RADIUS) {
            const dmg = Math.round(35 + 45 * (1 - d / BARREL_RADIUS));
            const hd = Math.hypot(dx, dz) || 1;
            arena.damageDummy(dm, dmg, { x: (dx / hd) * 14, y: 5.5, z: (dz / hd) * 14 });
            spawnDmgFn?.({ x: dm.position.x, y: dm.position.y + 1.8, z: dm.position.z }, dmg, true);
            ui?.flashHitmarker?.(false);
          }
        }
      }
      for (const other of barrels) {
        if (other.active && Math.hypot(other.x - b.x, other.z - b.z) <= BARREL_RADIUS) detonate(other);
      }
    };
    detonate(barrel);
    return true;
  }

  function setFlags(flagData) {
    for (const team of ['blue', 'red']) {
      const f = flags[team];
      if (!flagData || !flagData[team]) {
        f.baseRing.visible = false; f.beam.visible = false; f.poleGroup.visible = false;
        continue;
      }
      const d = flagData[team]; f.state = d.state;
      f.baseRing.visible = true; f.beam.visible = d.state === 'home';
      f.poleGroup.visible = d.state !== 'carried';
      if (d.state !== 'carried') f.poleGroup.position.set(d.x, d.y, d.z);
    }
  }

  function resetSolo() {
    for (const b of barrels) { b.active = true; b.hp = 2; b.respawnTimer = 0; b.root.visible = true; }
    for (const br of bursts) { br.active = false; br.group.visible = false; }
    setFlags(null);
  }

  let waveT = 0;
  function update(dt, isOnline) {
    waveT += dt;
    for (const b of barrels) {
      if (!b.active && !isOnline && b.respawnTimer > 0) {
        if ((b.respawnTimer -= dt) <= 0) { b.active = true; b.hp = 2; b.root.visible = true; }
      }
      if (b.active) b.fuse.scale.y = 0.8 + Math.sin(waveT * 10 + b.x) * 0.25;
    }
    for (const br of bursts) {
      if (!br.active) continue;
      br.t += dt;
      if (br.t >= br.dur) { br.active = false; br.group.visible = false; continue; }
      const k = br.t / br.dur;
      br.fire.scale.set(0.6 + k * 5.2, 0.5 + k * 4.2, 0.6 + k * 5.2); br.fire.rotation.y += dt * 3.5;
      br.ring.scale.set(0.5 + k * 5.4, 1, 0.5 + k * 5.4);
      br.fireMat.opacity = (1 - k) * 0.94; br.ringMat.opacity = (1 - k) * 0.82;
    }
    for (const team of ['blue', 'red']) {
      const f = flags[team];
      if (f.poleGroup.visible) f.cloth.rotation.y = Math.sin(waveT * 3.6 + (team === 'blue' ? 0 : 1.5)) * 0.22;
    }
  }

  return { group, barrels, flags, setSpawnSparks: (fn) => { spawnSparks = fn || null; }, raycastBarrels, setBarrels, onBarrelExplode, damageBarrelLocal, setFlags, resetSolo, update };
}
