import * as THREE from 'three';

const LOG_COOLDOWN_SEC = 10.0;
const LOG_DROP_SEC = 0.18;
const LOG_SPEED = 11.5;
const LOG_ROLL_DIST = 16.8;
const LOG_RADIUS = 0.54;
const LOG_DAMAGE = 35;

const LOG_SPOTS = [
  { id: 0, x: -13, startZ: -25.8, dirZ: 1, btnX: -10.65, btnY: 3.4, btnZ: -27.2 },
  { id: 1, x: 13, startZ: -25.8, dirZ: 1, btnX: 10.65, btnY: 3.4, btnZ: -27.2 },
  { id: 2, x: -13, startZ: 25.8, dirZ: -1, btnX: -10.65, btnY: 3.4, btnZ: 27.2 },
  { id: 3, x: 13, startZ: 25.8, dirZ: -1, btnX: 10.65, btnY: 3.4, btnZ: 27.2 },
];

/** Builds Clash Royale-style spiked rolling logs, staircase drop racks & 10s trigger buttons. */
export function createLogs(scene, audio, spawnSparks) {
  const group = new THREE.Group();
  scene.add(group);

  const M = (color, r = 0.85, m = 0.08, ex = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    bark: M(0xa66128, 0.88, 0.04),
    barkDark: M(0x6e3a14, 0.92, 0.04),
    innerWood: M(0xdeb078, 0.84, 0.02),
    hollow: M(0x3b1f0c, 0.95, 0.02),
    spike: M(0xc8d3e0, 0.28, 0.82),
    iron: M(0x404954, 0.45, 0.72),
    stone: M(0xb8afa0, 0.88, 0.05),
    btnReady: M(0xff3e24, 0.3, 0.12, { emissive: 0xd9260f, emissiveIntensity: 0.95 }),
    btnCool: M(0x525a66, 0.78, 0.2),
    lampReady: M(0x38e54d, 0.25, 0.05, { emissive: 0x22c55e, emissiveIntensity: 1.1 }),
    lampCool: M(0x6e2424, 0.8, 0.05),
  };

  // Shared geometries (zero runtime allocation)
  const geo = {
    logBody: new THREE.CylinderGeometry(0.5, 0.52, 3.35, 10),
    logRing: new THREE.CylinderGeometry(0.41, 0.41, 3.37, 10),
    logHollow: new THREE.CylinderGeometry(0.22, 0.22, 3.4, 8),
    barkRidge: new THREE.BoxGeometry(3.3, 0.12, 0.12),
    spike: new THREE.ConeGeometry(0.23, 0.42, 4),
    post: new THREE.BoxGeometry(0.24, 3.45, 0.24),
    beam: new THREE.BoxGeometry(4.1, 0.24, 0.28),
    pedBase: new THREE.BoxGeometry(0.68, 0.22, 0.68),
    pedBody: new THREE.BoxGeometry(0.52, 0.78, 0.52),
    pedTop: new THREE.BoxGeometry(0.62, 0.1, 0.62),
    btnCap: new THREE.CylinderGeometry(0.2, 0.23, 0.16, 8),
    lamp: new THREE.BoxGeometry(0.14, 0.42, 0.56),
    splinter: new THREE.BoxGeometry(0.42, 0.18, 0.2),
  };

  function buildSpikedLog() {
    const root = new THREE.Group();
    const cyl = (g, m) => { const mesh = new THREE.Mesh(g, m); mesh.rotation.z = Math.PI * 0.5; mesh.castShadow = true; mesh.receiveShadow = true; root.add(mesh); return mesh; };
    cyl(geo.logBody, mats.bark);
    cyl(geo.logRing, mats.innerWood);
    cyl(geo.logHollow, mats.hollow);
    for (let a = 0; a < 4; a++) {
      const ang = a * (Math.PI * 0.5) + Math.PI * 0.25;
      const ridge = new THREE.Mesh(geo.barkRidge, mats.barkDark);
      ridge.position.set(0, Math.cos(ang) * 0.48, Math.sin(ang) * 0.48);
      ridge.rotation.x = ang;
      root.add(ridge);
    }
    // 10 staggered chunky 4-sided iron pyramid spikes like Clash Royale's The Log
    const spikeRows = [
      { ang: 0, xs: [-1.05, 0, 1.05] },
      { ang: Math.PI, xs: [-1.05, 0, 1.05] },
      { ang: Math.PI * 0.5, xs: [-0.55, 0.55] },
      { ang: Math.PI * 1.5, xs: [-0.55, 0.55] },
    ];
    for (const row of spikeRows) {
      for (const sx of row.xs) {
        const sp = new THREE.Mesh(geo.spike, mats.spike);
        const r = 0.62;
        sp.position.set(sx, Math.cos(row.ang) * r, Math.sin(row.ang) * r);
        sp.rotation.set(row.ang, Math.PI * 0.25, 0);
        sp.castShadow = false;
        root.add(sp);
      }
    }
    return root;
  }

  const stations = [];
  const activePool = [];
  const splinterPool = [];

  for (const spec of LOG_SPOTS) {
    // Overhead timber log-drop rack above staircase entrance (clearance ~2.25m, non-blocking)
    const rack = new THREE.Group();
    rack.position.set(spec.x, 3.4, spec.startZ);
    group.add(rack);
    for (const side of [-1.88, 1.88]) {
      const p = new THREE.Mesh(geo.post, mats.barkDark);
      p.position.set(side, 1.56, 0); p.castShadow = true; p.receiveShadow = true; rack.add(p);
    }
    const beam = new THREE.Mesh(geo.beam, mats.barkDark);
    beam.position.set(0, 3.25, 0); beam.castShadow = true; rack.add(beam);

    // Ready spiked log cradled at the top of the stairs (clearance >2.2m, hides while on 10s cooldown)
    const readyLog = buildSpikedLog();
    readyLog.position.set(0, 2.75, 0);
    rack.add(readyLog);

    // Interactive button pedestal right beside the staircase top
    const ped = new THREE.Group();
    ped.position.set(spec.btnX, spec.btnY, spec.btnZ);
    group.add(ped);
    const addM = (g, m, x, y, z) => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.castShadow = true; mesh.receiveShadow = true; ped.add(mesh); return mesh; };
    addM(geo.pedBase, mats.stone, 0, 0.11, 0);
    addM(geo.pedBody, mats.iron, 0, 0.56, 0);
    addM(geo.pedTop, mats.stone, 0, 0.96, 0);
    const lamp = addM(geo.lamp, mats.lampReady, 0, 0.56, 0);
    const cap = addM(geo.btnCap, mats.btnReady, 0, 1.07, 0);

    stations.push({ ...spec, readyLog, cap, lamp, cooldown: 0 });

    // Pre-allocated rolling log mesh per ramp
    const rollMesh = buildSpikedLog();
    rollMesh.visible = false;
    group.add(rollMesh);
    activePool.push({
      id: spec.id, spec, mesh: rollMesh, active: false, elapsed: 0,
      landed: false, hitDummies: new Set(),
    });
  }

  // Pre-allocated pool of wood splinter bursts (4 bursts × 6 chunks)
  for (let b = 0; b < 4; b++) {
    const chunks = [];
    for (let c = 0; c < 6; c++) {
      const m = new THREE.Mesh(geo.splinter, c % 2 === 0 ? mats.bark : mats.spike);
      m.visible = false;
      group.add(m);
      chunks.push({ mesh: m, vx: 0, vy: 0, vz: 0 });
    }
    splinterPool.push({ active: false, t: 0, dur: 0.55, chunks });
  }

  function spawnSplinters(x, y, z, dirZ) {
    const burst = splinterPool.find((b) => !b.active) || splinterPool[0];
    burst.active = true; burst.t = 0;
    for (let i = 0; i < burst.chunks.length; i++) {
      const ch = burst.chunks[i];
      ch.mesh.position.set(x + (Math.random() - 0.5) * 2.4, y + Math.random() * 0.4, z);
      ch.mesh.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      ch.mesh.scale.set(1, 1, 1);
      ch.mesh.visible = true;
      ch.vx = (Math.random() - 0.5) * 7.5;
      ch.vy = 3.2 + Math.random() * 4.2;
      ch.vz = dirZ * (3.5 + Math.random() * 5.0);
    }
    spawnSparks?.({ x, y: y + 0.3, z }, 14, false);
  }

  function launchLog(logId, cooldownSec = LOG_COOLDOWN_SEC) {
    const st = stations.find((s) => s.id === logId);
    const slot = activePool.find((p) => p.id === logId);
    if (!st || !slot) return false;
    st.cooldown = cooldownSec;
    st.readyLog.visible = false;
    st.cap.position.y = 0.99;
    st.cap.material = mats.btnCool;
    st.lamp.material = mats.lampCool;

    slot.active = true;
    slot.elapsed = 0;
    slot.landed = false;
    slot.hitDummies.clear();
    slot.mesh.position.set(st.x, 6.15, st.startZ);
    slot.mesh.rotation.set(0, 0, 0);
    slot.mesh.visible = true;
    audio?.playLogRelease?.();
    return true;
  }

  function getNearbyButton(pos) {
    if (!pos) return null;
    for (let i = 0; i < stations.length; i++) {
      const st = stations[i];
      if (Math.hypot(pos.x - st.btnX, pos.z - st.btnZ) <= 3.1 && Math.abs(pos.y - st.btnY) <= 1.8) return st;
    }
    return null;
  }

  function triggerLocal(logId) {
    const st = stations.find((s) => s.id === logId);
    if (!st || st.cooldown > 0) return false;
    return launchLog(logId, LOG_COOLDOWN_SEC);
  }

  function spawnFromServer(data) {
    if (data?.logId === undefined) return;
    launchLog(data.logId, (data.cooldownMs || LOG_COOLDOWN_SEC * 1000) / 1000);
  }

  function resetAll() {
    for (const st of stations) {
      st.cooldown = 0;
      st.readyLog.visible = true;
      st.cap.position.y = 1.07;
      st.cap.material = mats.btnReady;
      st.lamp.material = mats.lampReady;
    }
    for (const slot of activePool) { slot.active = false; slot.mesh.visible = false; }
    for (const b of splinterPool) { b.active = false; b.chunks.forEach((c) => { c.mesh.visible = false; }); }
  }

  let pulseT = 0;
  function update(dt, player, arena, ui, isOnline) {
    pulseT += dt;
    mats.btnReady.emissiveIntensity = 0.78 + Math.sin(pulseT * 5.2) * 0.34;
    for (const st of stations) {
      if (st.cooldown > 0) {
        st.cooldown = Math.max(0, st.cooldown - dt);
        if (st.cooldown === 0) {
          st.readyLog.visible = true;
          st.cap.position.y = 1.07;
          st.cap.material = mats.btnReady;
          st.lamp.material = mats.lampReady;
        }
      }
    }

    for (const slot of activePool) {
      if (!slot.active) continue;
      slot.elapsed += dt;
      const { x, startZ, dirZ } = slot.spec;
      let y, z;
      if (slot.elapsed < LOG_DROP_SEC) {
        const u = slot.elapsed / LOG_DROP_SEC;
        z = startZ;
        y = 6.15 - (6.15 - 3.94) * (u * u);
      } else {
        if (!slot.landed) {
          slot.landed = true;
          audio?.playLogImpact?.();
          spawnSparks?.({ x, y: 3.55, z: startZ }, 10, false);
          const pp = player?.state?.position;
          if (pp && Math.hypot(pp.x - x, pp.z - startZ) < 14) player.addShake?.(0.24, 0.16);
        }
        const dist = (slot.elapsed - LOG_DROP_SEC) * LOG_SPEED;
        if (dist >= LOG_ROLL_DIST) {
          slot.active = false;
          slot.mesh.visible = false;
          spawnSplinters(x, 0.5, startZ + dirZ * LOG_ROLL_DIST, dirZ);
          audio?.playWoodHit?.();
          continue;
        }
        z = startZ + dirZ * dist;
        const absZ = Math.abs(z);
        const groundY = absZ >= 17.0 ? ((Math.min(26.0, absZ) - 17.0) / 9.0) * 3.4 : 0;
        y = groundY + LOG_RADIUS;
        slot.mesh.rotation.x += dirZ * (LOG_SPEED / LOG_RADIUS) * dt;
      }
      slot.mesh.position.set(x, y, z);

      // Solo training dummy collisions (multiplayer damage is strictly server-authoritative)
      if (!isOnline && slot.landed && arena?.dummies) {
        for (const dm of arena.dummies) {
          if (!dm.alive || slot.hitDummies.has(dm.id)) continue;
          if (Math.abs(dm.position.x - x) > 1.9 || Math.abs(dm.position.z - z) > 1.1) continue;
          if (dm.position.y > y + 0.95 || dm.position.y + 1.8 < y - 0.65) continue;
          slot.hitDummies.add(dm.id);
          arena.damageDummy(dm, LOG_DAMAGE, { x: 0, y: 5.2, z: dirZ * 15.5 });
          audio?.playLogImpact?.();
          ui?.flashHitmarker?.(false);
        }
      }
    }

    for (const b of splinterPool) {
      if (!b.active) continue;
      b.t += dt;
      if (b.t >= b.dur) { b.active = false; b.chunks.forEach((c) => { c.mesh.visible = false; }); continue; }
      const s = 1 - b.t / b.dur;
      for (const ch of b.chunks) {
        ch.vy -= 18 * dt;
        ch.mesh.position.x += ch.vx * dt;
        ch.mesh.position.y = Math.max(0.08, ch.mesh.position.y + ch.vy * dt);
        ch.mesh.position.z += ch.vz * dt;
        ch.mesh.rotation.x += dt * 8; ch.mesh.rotation.y += dt * 6;
        ch.mesh.scale.set(s, s, s);
      }
    }
  }

  return { setVisible: (v) => { group.visible = Boolean(v); }, getNearbyButton, triggerLocal, spawnFromServer, resetAll, update };
}
