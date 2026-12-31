import * as THREE from 'three';
import { raycastSegmentWorld } from './physics.js';

const SMOKE_COOLDOWN = 16.0, SMOKE_DURATION = 8.0, SMOKE_RADIUS = 4.8;
const PAVISE_COOLDOWN = 14.0, PAVISE_MAX_HP = 120, PAVISE_LIFETIME = 5.0;

/** Pooled tactical gadgets: Smoke Pots (Q) & deployable Wooden Pavise Shields (C). */
export function createGadgets(scene, audio, spawnSparksCb) {
  let spawnSparks = spawnSparksCb || null;
  const group = new THREE.Group();
  scene.add(group);

  const M = (c, r = 0.88, m = 0.05, ex = {}) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    clay: M(0x9c6644, 0.9), rim: M(0x5c3d2e, 0.9),
    ember: M(0xff8c24, 0.25, 0, { emissive: 0xff5a00, emissiveIntensity: 1.7 }),
    smoke: M(0xe6edf5, 0.95, 0, { emissive: 0x7a8ca3, emissiveIntensity: 0.28, transparent: true, opacity: 0.92, depthWrite: false }),
    wood: M(0xb56d32, 0.88), woodDark: M(0x693a17, 0.92), iron: M(0x454e59, 0.45, 0.72),
    crack: M(0xe09f67, 0.85, 0.05, { emissive: 0x552200, emissiveIntensity: 0.35 }),
  };

  // Pooled Smoke Pot projectiles (4) + billowing Smoke Clouds (4 × 18 puffs)
  const potGeo = new THREE.CylinderGeometry(0.24, 0.28, 0.42, 7);
  const fuseGeo = new THREE.BoxGeometry(0.11, 0.14, 0.11);
  const puffGeo = new THREE.BoxGeometry(1.7, 1.5, 1.7);
  const potPool = Array.from({ length: 4 }, () => {
    const g = new THREE.Group(); g.visible = false; group.add(g);
    const body = new THREE.Mesh(potGeo, mats.clay); body.castShadow = true; g.add(body);
    const ember = new THREE.Mesh(fuseGeo, mats.ember); ember.position.y = 0.26; g.add(ember);
    return { mesh: g, active: false, age: 0, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
  });
  const smokePool = Array.from({ length: 4 }, () => {
    const g = new THREE.Group(); g.visible = false; group.add(g);
    const mat = mats.smoke.clone();
    const puffs = Array.from({ length: 18 }, (_, i) => {
      const mesh = new THREE.Mesh(puffGeo, mat);
      const a = (i / 18) * Math.PI * 2, r = 0.65 + (i % 3) * 1.15;
      mesh.position.set(Math.cos(a) * r, 0.65 + (i % 4) * 0.62, Math.sin(a) * r);
      mesh.rotation.set(i * 0.4, i * 0.7, i * 0.2);
      g.add(mesh);
      return { mesh, a, r, y: mesh.position.y };
    });
    return { group: g, mat, puffs, active: false, t: 0, dur: SMOKE_DURATION, x: 0, y: 0, z: 0 };
  });

  // Pooled Pavise wooden shield walls (8)
  const pvBoardGeo = new THREE.BoxGeometry(2.6, 1.85, 0.2);
  const pvTrimGeo = new THREE.BoxGeometry(2.72, 0.14, 0.26);
  const pvSideGeo = new THREE.BoxGeometry(0.14, 1.92, 0.26);
  const pvPropGeo = new THREE.BoxGeometry(0.16, 1.55, 0.14);
  const pvCrossGeo = new THREE.BoxGeometry(1.05, 0.16, 0.24);
  const pavises = Array.from({ length: 8 }, () => {
    const g = new THREE.Group(); g.visible = false; group.add(g);
    const board = new THREE.Mesh(pvBoardGeo, mats.wood); board.position.y = 0.94; board.castShadow = true; board.receiveShadow = true; g.add(board);
    const top = new THREE.Mesh(pvTrimGeo, mats.woodDark); top.position.y = 1.86; g.add(top);
    const bot = new THREE.Mesh(pvTrimGeo, mats.woodDark); bot.position.y = 0.08; g.add(bot);
    for (const sx of [-1.31, 1.31]) { const s = new THREE.Mesh(pvSideGeo, mats.iron); s.position.set(sx, 0.96, 0); g.add(s); }
    for (const sx of [-0.68, 0.68]) { const p = new THREE.Mesh(pvPropGeo, mats.woodDark); p.position.set(sx, 0.66, 0.45); p.rotation.x = -0.58; g.add(p); }
    const band = new THREE.Mesh(pvCrossGeo, mats.iron); band.position.set(0, 0.98, -0.02); g.add(band);
    return { group: g, board, active: false, id: '', ownerId: null, x: 0, y: 0, z: 0, yaw: 0, hp: PAVISE_MAX_HP, flash: 0, life: 0 };
  });

  // Pooled wood splinters when a Pavise breaks
  const splGeo = new THREE.BoxGeometry(0.42, 0.16, 0.12);
  const splinters = Array.from({ length: 3 }, () => {
    const chunks = Array.from({ length: 8 }, () => {
      const m = new THREE.Mesh(splGeo, mats.wood); m.visible = false; group.add(m);
      return { mesh: m, vx: 0, vy: 0, vz: 0 };
    });
    return { active: false, t: 0, dur: 0.6, chunks };
  });

  let smokeCooldown = 0, paviseCooldown = 0, localPvSeq = 0;

  function spawnSmokeCloud(pt) {
    const s = smokePool.find((x) => !x.active) || smokePool[0];
    s.active = true; s.t = 0; s.dur = SMOKE_DURATION;
    s.x = pt.x; s.y = pt.y; s.z = pt.z;
    s.group.position.set(pt.x, pt.y, pt.z); s.group.scale.set(0.38, 0.38, 0.38);
    s.mat.opacity = 0.92; s.group.visible = true;
    audio?.playSmokePop?.();
  }

  function launchSmokePot(origin, vel) {
    const p = potPool.find((x) => !x.active) || potPool[0];
    p.active = true; p.age = 0;
    p.pos.x = origin.x; p.pos.y = origin.y; p.pos.z = origin.z;
    p.vel.x = vel.x; p.vel.y = vel.y; p.vel.z = vel.z;
    p.mesh.position.set(origin.x, origin.y, origin.z); p.mesh.visible = true;
  }

  function throwSmoke(player, network, ui) {
    if (!player || player.isSpectator?.() || player.isMountedCannon?.()) return false;
    if (smokeCooldown > 0) { ui?.showCombatBanner?.(`⏳ Sis Hazır Değil (${Math.ceil(smokeCooldown)}s)`, false); return false; }
    const { origin, forward } = player.getAimRay();
    const o = { x: origin.x + forward.x * 0.75, y: origin.y - 0.1, z: origin.z + forward.z * 0.75 };
    const v = { x: forward.x * 11.5, y: forward.y * 11.5 + 3.2, z: forward.z * 11.5 };
    smokeCooldown = SMOKE_COOLDOWN;
    audio?.unlock?.();
    ui?.showCombatBanner?.('💨 Sis Çömleği Atıldı!', false);
    if (network?.isInMatch?.()) {
      network.sendSmokeThrow(o, v).then((res) => { if (!res?.ok) smokeCooldown = 0; }).catch(() => { smokeCooldown = 0; });
    } else launchSmokePot(o, v);
    return true;
  }

  function spawnSplinters(pt) {
    const b = splinters.find((x) => !x.active) || splinters[0];
    b.active = true; b.t = 0;
    for (let i = 0; i < b.chunks.length; i++) {
      const c = b.chunks[i];
      c.mesh.position.set(pt.x + (Math.random() - 0.5) * 1.8, pt.y + Math.random() * 0.6, pt.z + (Math.random() - 0.5) * 0.8);
      c.mesh.scale.set(1, 1, 1); c.mesh.visible = true;
      c.vx = (Math.random() - 0.5) * 8; c.vy = 3 + Math.random() * 4; c.vz = (Math.random() - 0.5) * 8;
    }
    spawnSparks?.(pt, 12, true);
  }

  function placePavise(player, arena, network, ui) {
    if (!player || player.isSpectator?.() || player.isMountedCannon?.()) return false;
    if (paviseCooldown > 0) { ui?.showCombatBanner?.(`⏳ Siper Hazır Değil (${Math.ceil(paviseCooldown)}s)`, false); return false; }
    const tr = player.getTransform();
    const sx = -Math.sin(tr.yaw), sz = -Math.cos(tr.yaw);
    const px = tr.x + sx * 2.2, pz = tr.z + sz * 2.2;
    const gHit = raycastSegmentWorld({ x: px, y: tr.y + 1.5, z: pz }, { x: px, y: tr.y - 4.5, z: pz }, arena, []);
    const py = gHit ? gHit.point.y : tr.y;
    paviseCooldown = PAVISE_COOLDOWN;
    audio?.unlock?.(); audio?.playPavisePlace?.();
    ui?.showCombatBanner?.('🛡️ Ahşap Siper Kuruldu!', false);
    if (network?.isInMatch?.()) {
      network.sendPavisePlace(px, py, pz, tr.yaw).then((res) => { if (!res?.ok) paviseCooldown = 0; }).catch(() => { paviseCooldown = 0; });
    } else {
      const slot = pavises.find((x) => x.ownerId === 'solo') || pavises.find((x) => !x.active) || pavises[0];
      slot.active = true; slot.id = `pv_solo_${++localPvSeq}`; slot.ownerId = 'solo';
      slot.x = px; slot.y = py; slot.z = pz; slot.yaw = tr.yaw; slot.hp = PAVISE_MAX_HP; slot.flash = 0; slot.life = PAVISE_LIFETIME;
      slot.board.material = mats.wood;
      slot.group.position.set(px, py, pz); slot.group.rotation.y = tr.yaw; slot.group.visible = true;
    }
    return true;
  }

  function setPavises(list = []) {
    for (let i = 0; i < pavises.length; i++) {
      const slot = pavises[i], src = list[i];
      if (!src) { slot.active = false; slot.group.visible = false; continue; }
      slot.active = true; slot.id = src.id; slot.ownerId = src.ownerId;
      slot.x = src.x; slot.y = src.y; slot.z = src.z; slot.yaw = src.yaw; slot.hp = src.hp;
      slot.group.position.set(src.x, src.y, src.z); slot.group.rotation.y = src.yaw; slot.group.visible = true;
    }
  }

  function onPaviseBreak(data) {
    if (data?.point) spawnSplinters(data.point);
    audio?.playPaviseBreak?.();
  }

  function damagePaviseLocal(pv, damage, weapon) {
    if (!pv || !pv.active) return false;
    pv.hp -= weapon === 'cannon' ? PAVISE_MAX_HP : damage;
    pv.flash = 0.16;
    if (pv.hp <= 0) {
      pv.active = false; pv.group.visible = false;
      spawnSplinters({ x: pv.x, y: pv.y + 0.85, z: pv.z });
      audio?.playPaviseBreak?.();
      return true;
    }
    audio?.playWoodHit?.(1.1);
    return false;
  }

  function raycastPavises(p0, p1) {
    let best = null;
    for (let i = 0; i < pavises.length; i++) {
      const pv = pavises[i]; if (!pv.active) continue;
      const cos = Math.cos(-pv.yaw), sin = Math.sin(-pv.yaw);
      const toLocal = (pt) => {
        const dx = pt.x - pv.x, dz = pt.z - pv.z;
        return { x: dx * cos - dz * sin, y: pt.y - pv.y, z: dx * sin + dz * cos };
      };
      const a = toLocal(p0), b = toLocal(p1);
      const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z;
      let tMin = 0, tMax = 1, hit = true;
      const axes = [[a.x, dx, -1.34, 1.34], [a.y, dy, 0, 1.9], [a.z, dz, -0.22, 0.22]];
      for (let k = 0; k < 3; k++) {
        const [o, d, lo, hi] = axes[k];
        if (Math.abs(d) < 1e-8) { if (o < lo || o > hi) { hit = false; break; } continue; }
        let t1 = (lo - o) / d, t2 = (hi - o) / d;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tMin = Math.max(tMin, t1); tMax = Math.min(tMax, t2);
        if (tMin > tMax) { hit = false; break; }
      }
      if (hit && (!best || tMin < best.t)) {
        best = { pavise: pv, t: tMin, point: { x: p0.x + (p1.x - p0.x) * tMin, y: p0.y + (p1.y - p0.y) * tMin, z: p0.z + (p1.z - p0.z) * tMin } };
      }
    }
    return best;
  }

  function isSegmentInSmoke(p0, p1) {
    const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
    const len2 = dx * dx + dy * dy + dz * dz || 1;
    for (let i = 0; i < smokePool.length; i++) {
      const s = smokePool[i]; if (!s.active || s.t < 0.25 || s.t > s.dur - 0.6) continue;
      const t = Math.max(0, Math.min(1, ((s.x - p0.x) * dx + (s.y + 1.4 - p0.y) * dy + (s.z - p0.z) * dz) / len2));
      const cx = p0.x + dx * t - s.x, cy = p0.y + dy * t - (s.y + 1.4), cz = p0.z + dz * t - s.z;
      if (cx * cx + cy * cy + cz * cz <= SMOKE_RADIUS * SMOKE_RADIUS) return true;
    }
    return false;
  }

  function resetAll() {
    smokeCooldown = 0; paviseCooldown = 0;
    for (const p of potPool) { p.active = false; p.mesh.visible = false; }
    for (const s of smokePool) { s.active = false; s.group.visible = false; }
    for (const pv of pavises) { pv.active = false; pv.group.visible = false; }
    for (const b of splinters) { b.active = false; b.chunks.forEach((c) => { c.mesh.visible = false; }); }
  }

  function update(dt, arena) {
    if (smokeCooldown > 0) smokeCooldown = Math.max(0, smokeCooldown - dt);
    if (paviseCooldown > 0) paviseCooldown = Math.max(0, paviseCooldown - dt);

    for (const p of potPool) {
      if (!p.active) continue;
      p.age += dt;
      const prev = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
      p.vel.y -= 22.0 * dt;
      const next = { x: prev.x + p.vel.x * dt, y: prev.y + p.vel.y * dt, z: prev.z + p.vel.z * dt };
      const hit = raycastSegmentWorld(prev, next, arena, []);
      if (hit || next.y <= 0.1 || p.age >= 1.6) {
        p.active = false; p.mesh.visible = false;
        spawnSmokeCloud(hit ? hit.point : { x: next.x, y: Math.max(0.05, next.y), z: next.z });
      } else {
        p.pos.x = next.x; p.pos.y = next.y; p.pos.z = next.z;
        p.mesh.position.set(next.x, next.y, next.z); p.mesh.rotation.x += dt * 9;
      }
    }
    for (const s of smokePool) {
      if (!s.active) continue;
      s.t += dt;
      if (s.t >= s.dur) { s.active = false; s.group.visible = false; continue; }
      const grow = Math.min(1, s.t / 0.55), fade = s.t > s.dur - 1.4 ? (s.dur - s.t) / 1.4 : 1;
      s.group.scale.setScalar(0.38 + grow * 0.97);
      s.mat.opacity = 0.92 * fade;
      s.group.rotation.y += dt * 0.25;
      for (let i = 0; i < s.puffs.length; i++) s.puffs[i].mesh.position.y = s.puffs[i].y + Math.sin(s.t * 2 + i) * 0.18;
    }
    for (const pv of pavises) {
      if (!pv.active) continue;
      if (pv.flash > 0) { pv.flash = Math.max(0, pv.flash - dt); pv.board.material = pv.flash > 0 ? mats.crack : mats.wood; }
      if (pv.ownerId === 'solo' && pv.life > 0 && (pv.life -= dt) <= 0) {
        pv.active = false; pv.group.visible = false;
        spawnSplinters({ x: pv.x, y: pv.y + 0.9, z: pv.z });
        audio?.playPaviseBreak?.();
      }
    }
    for (const b of splinters) {
      if (!b.active) continue;
      b.t += dt;
      if (b.t >= b.dur) { b.active = false; b.chunks.forEach((c) => { c.mesh.visible = false; }); continue; }
      const s = 1 - b.t / b.dur;
      for (const c of b.chunks) {
        c.vy -= 18 * dt;
        c.mesh.position.x += c.vx * dt; c.mesh.position.y = Math.max(0.08, c.mesh.position.y + c.vy * dt); c.mesh.position.z += c.vz * dt;
        c.mesh.rotation.x += dt * 8; c.mesh.scale.set(s, s, s);
      }
    }
  }

  return {
    pavises, setSpawnSparks: (fn) => { spawnSparks = fn || null; },
    throwSmoke, spawnRemoteSmoke: (d) => { if (d?.origin && d?.vel) launchSmokePot(d.origin, d.vel); },
    placePavise, setPavises, onPaviseBreak, damagePaviseLocal,
    raycastPavises, isSegmentInSmoke, resetAll,
    getCooldowns: () => ({ smoke: smokeCooldown, pavise: paviseCooldown }),
    update,
  };
}
