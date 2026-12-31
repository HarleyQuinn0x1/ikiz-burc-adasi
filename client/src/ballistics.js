import * as THREE from 'three';
import { BALLISTIC_FIXED_DT, raycastSegmentWorld } from './physics.js';

const ARROW_POOL_SIZE = 28, BOLT_POOL_SIZE = 16, JAVELIN_POOL_SIZE = 6, SPARK_POOL_SIZE = 48;
const STUCK_LIFETIME = 10.0, JAVELIN_STUCK_LIFETIME = 12.0;
const BOW_GRAVITY = 18.0, CROSSBOW_GRAVITY = 3.5, JAVELIN_GRAVITY = 14.5;

/** Manages pooled arrows (normal/flaming/enemy), bolts, throwable javelins, sparks & solo burn/deflect. */
export function createBallistics(scene, camera, arena, player, gadgets, showcase, ui, audio, mats, getTargets, getNet, popDmg, getParryState, onJavelinRecovered) {
  const part = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = false; m.receiveShadow = false; parent.add(m); return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s);
  const cone = (r, h, s) => new THREE.ConeGeometry(r, h, s);

  const flameMat = new THREE.MeshStandardMaterial({ color: 0xff8c1a, emissive: 0xff4500, emissiveIntensity: 1.7, flatShading: true });
  const flameTrailMat = new THREE.MeshStandardMaterial({ color: 0xffaa2b, emissive: 0xff5500, emissiveIntensity: 1.4, transparent: true, opacity: 0.72, depthWrite: false, flatShading: true });
  const pickupRingMat = new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffb703, emissiveIntensity: 1.2, transparent: true, opacity: 0.72, depthWrite: false, flatShading: true });
  const sparkGeo = box(0.045, 0.045, 0.14);
  const sparkPool = Array.from({ length: SPARK_POOL_SIZE }, () => {
    const m = new THREE.Mesh(sparkGeo, mats.sparkGold); m.visible = false; scene.add(m);
    return { mesh: m, active: false, life: 0, maxLife: 0.25, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
  });

  const makeProj = (kind) => {
    const g = new THREE.Group();
    let flameTip = null, pickupRing = null;
    if (kind === 'crossbow') {
      part(g, cyl(0.014, 0.014, 0.52, 5), mats.darkIron, 0, 0, 0, Math.PI * 0.5, 0, 0);
      part(g, cone(0.028, 0.11, 4), mats.steel, 0, 0, 0.31, Math.PI * 0.5, 0, 0);
      part(g, box(0.07, 0.01, 0.09), mats.gold, 0, 0, -0.2);
    } else if (kind === 'javelin') {
      part(g, cyl(0.026, 0.028, 1.75, 6), mats.wood, 0, 0, 0, Math.PI * 0.5, 0, 0);
      part(g, cyl(0.036, 0.034, 0.1, 6), mats.darkIron, 0, 0, 0.85, Math.PI * 0.5, 0, 0);
      part(g, cone(0.06, 0.34, 4), mats.steel, 0, 0, 1.06, Math.PI * 0.5, Math.PI * 0.25, 0);
      pickupRing = part(g, cyl(0.32, 0.32, 0.05, 8), pickupRingMat, 0, 0, 0.15, Math.PI * 0.5, 0, 0);
      pickupRing.visible = false;
    } else {
      part(g, cyl(0.011, 0.011, 0.78, 5), mats.wood, 0, 0, 0, Math.PI * 0.5, 0, 0);
      part(g, cone(0.026, 0.11, 4), mats.steel, 0, 0, 0.44, Math.PI * 0.5, 0, 0);
      part(g, box(0.075, 0.008, 0.13), mats.feather, 0, 0, -0.32);
      part(g, box(0.008, 0.075, 0.13), mats.feather, 0, 0, -0.32);
      flameTip = part(g, cone(0.055, 0.18, 5), flameMat, 0, 0, 0.48, Math.PI * 0.5, 0, 0);
      flameTip.visible = false;
    }
    const trail = part(g, box(kind === 'javelin' ? 0.028 : 0.012, kind === 'javelin' ? 0.028 : 0.012, kind === 'javelin' ? 0.9 : 0.56), mats.projTrail, 0, 0, kind === 'javelin' ? -0.95 : -0.58);
    g.visible = false; scene.add(g);
    return { g, trail, flameTip, pickupRing };
  };

  const initPool = (n, kind, grav) => Array.from({ length: n }, () => {
    const { g, trail, flameTip, pickupRing } = makeProj(kind);
    return {
      mesh: g, trail, flameTip, pickupRing, kind, gravity: grav,
      active: false, stuck: false, stuckTimer: 0, visualOnly: false, enemySolo: false,
      flaming: false, deflected: false, javelinId: null, ownerId: null,
      charge: 0, damage: 20, stuckDummy: null, localOffset: { x: 0, y: 0, z: 0 },
      pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 },
    };
  });

  const arrowPool = initPool(ARROW_POOL_SIZE, 'bow', BOW_GRAVITY);
  const boltPool = initPool(BOLT_POOL_SIZE, 'crossbow', CROSSBOW_GRAVITY);
  const javelinPool = initPool(JAVELIN_POOL_SIZE, 'javelin', JAVELIN_GRAVITY);
  const pools = [arrowPool, boltPool, javelinPool];

  const dummyBurns = new Map(); // solo burn DoT tracker
  let ballisticAccum = 0, soloShooterTimer = 2.6;

  function spawnSparks(pt, count = 8, isWood = false) {
    if (!pt) return;
    for (let i = 0, s = 0; i < sparkPool.length && s < count; i++) {
      const k = sparkPool[i]; if (k.active) continue;
      k.active = true; k.life = 0.16 + Math.random() * 0.18; k.maxLife = k.life;
      k.pos.x = pt.x; k.pos.y = pt.y; k.pos.z = pt.z;
      const spd = (isWood ? 2.8 : 4.2) + Math.random() * (isWood ? 3.0 : 4.8), a = Math.random() * Math.PI * 2;
      k.vel.x = Math.cos(a) * spd * (0.4 + Math.random() * 0.6);
      k.vel.y = 1.6 + Math.random() * 3.6;
      k.vel.z = Math.sin(a) * spd * (0.4 + Math.random() * 0.6);
      k.mesh.material = isWood ? mats.sparkWood : mats.sparkGold;
      k.mesh.position.set(k.pos.x, k.pos.y, k.pos.z); k.mesh.scale.set(1, 1, 1); k.mesh.visible = true; s++;
    }
  }

  const getPool = (kind) => (kind === 'crossbow' ? boltPool : kind === 'javelin' ? javelinPool : arrowPool);
  const acquire = (pool) => {
    let oldest = null;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i]; if (!p.active) return p;
      if (p.stuck && (!oldest || p.stuckTimer < oldest.stuckTimer)) oldest = p;
    }
    return oldest;
  };

  function spawnProjectile({ kind, origin, vel, damage = 20, charge = 0, flaming = false, deflected = false, visualOnly = false, enemySolo = false, javelinId = null, ownerId = null }) {
    const p = acquire(getPool(kind));
    if (!p || !origin || !vel) return null;
    p.active = true; p.stuck = false; p.stuckTimer = 0; p.stuckDummy = null;
    p.visualOnly = Boolean(visualOnly); p.enemySolo = Boolean(enemySolo);
    p.flaming = Boolean(flaming); p.deflected = Boolean(deflected);
    p.javelinId = javelinId; p.ownerId = ownerId;
    p.charge = charge; p.damage = damage;
    p.pos.x = origin.x; p.pos.y = origin.y; p.pos.z = origin.z;
    p.vel.x = vel.x; p.vel.y = vel.y; p.vel.z = vel.z;
    p.trail.visible = true;
    p.trail.material = p.flaming ? flameTrailMat : mats.projTrail;
    if (p.flameTip) p.flameTip.visible = p.flaming;
    if (p.pickupRing) p.pickupRing.visible = false;
    p.mesh.position.set(origin.x, origin.y, origin.z);
    p.mesh.lookAt(origin.x + vel.x, origin.y + vel.y, origin.z + vel.z);
    p.mesh.visible = true;
    return p;
  }

  function clearAll() {
    for (const pool of pools) for (const p of pool) { p.active = false; p.stuck = false; p.stuckDummy = null; p.mesh.visible = false; }
    dummyBurns.clear();
  }

  function stepPool(pool, fdt) {
    const targets = getTargets(), net = getNet(), isOnline = Boolean(net?.isInMatch());
    const pp = player.state.position;
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i]; if (!p.active) continue;
      if (p.stuck) {
        p.stuckTimer -= fdt;
        if (p.kind === 'javelin' && !p.visualOnly && p.javelinId) {
          if (Math.hypot(pp.x - p.pos.x, pp.z - p.pos.z) <= 2.3 && Math.abs(pp.y - p.pos.y) <= 2.0) {
            p.active = false; p.mesh.visible = false;
            if (isOnline) net.sendJavelinPickup(p.javelinId);
            onJavelinRecovered?.();
            continue;
          }
        }
        if (p.stuckTimer <= 0 || (p.stuckDummy && !p.stuckDummy.alive)) { p.active = false; p.mesh.visible = false; p.stuckDummy = null; continue; }
        if (p.stuckDummy) p.mesh.position.set(p.stuckDummy.position.x + p.localOffset.x, p.stuckDummy.position.y + p.localOffset.y, p.stuckDummy.position.z + p.localOffset.z);
        continue;
      }

      const prev = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
      p.vel.y -= p.gravity * fdt;
      const next = { x: prev.x + p.vel.x * fdt, y: prev.y + p.vel.y * fdt, z: prev.z + p.vel.z * fdt };

      // Solo enemy dummy arrow -> player check (supports normal parry & perfect deflect!)
      if (p.enemySolo) {
        const pHit = Math.hypot(next.x - pp.x, next.z - pp.z) <= 0.85 && next.y >= pp.y && next.y <= pp.y + 1.85;
        if (pHit) {
          const ps = getParryState?.() || { active: false, perfect: false };
          if (ps.active) {
            if (ps.perfect) {
              p.enemySolo = false; p.deflected = true; p.damage = 45;
              const d = arena.dummies[1];
              const tx = d ? d.position.x : 0, ty = d ? d.position.y + 1.3 : 1.3, tz = d ? d.position.z : -2.5;
              const dx = tx - next.x, dy = ty - next.y, dz = tz - next.z, dl = Math.hypot(dx, dy, dz) || 1;
              p.vel.x = (dx / dl) * 42; p.vel.y = (dy / dl) * 42 + 1.2; p.vel.z = (dz / dl) * 42;
              player.addStamina?.(20); audio?.playDeflect?.(true); spawnSparks(next, 20, false);
              ui?.flashHitmarker?.(true); ui?.showCombatBanner?.('⚡ MÜKEMMEL SAVUŞTURMA! (Geri Sekti!)', true);
              continue;
            }
            p.active = false; p.mesh.visible = false;
            audio?.playDeflect?.(false); spawnSparks(next, 12, false);
            ui?.flashHitmarker?.(true); ui?.showCombatBanner?.('⚔️ OK SAVUŞTURULDU!', true);
            continue;
          }
          p.active = false; p.mesh.visible = false;
          player.takeDamage(12); player.addShake?.(0.24, 0.16); audio?.playDamageTaken?.();
          continue;
        }
      }

      // Check deployable Pavise wooden shields first
      const pvHit = gadgets?.raycastPavises?.(prev, next);
      const wHit = raycastSegmentWorld(prev, next, arena, p.enemySolo ? [] : targets);
      if (pvHit && (!wHit || pvHit.t <= wHit.t)) {
        const vLen = Math.hypot(p.vel.x, p.vel.y, p.vel.z) || 1;
        p.stuck = true; p.stuckTimer = 4.0; p.trail.visible = false;
        p.pos.x = pvHit.point.x; p.pos.y = pvHit.point.y; p.pos.z = pvHit.point.z;
        p.mesh.position.set(p.pos.x, p.pos.y, p.pos.z);
        if (!p.visualOnly && !p.enemySolo) {
          if (isOnline) net.sendPaviseHit(pvHit.pavise.id, p.damage, p.kind);
          else gadgets.damagePaviseLocal(pvHit.pavise, p.damage, p.kind);
        }
        spawnSparks(pvHit.point, 7, true);
        if (p.kind === 'javelin' && !p.visualOnly) { p.stuckTimer = JAVELIN_STUCK_LIFETIME; if (p.pickupRing) p.pickupRing.visible = true; }
        continue;
      }

      if (wHit) {
        const vLen = Math.hypot(p.vel.x, p.vel.y, p.vel.z) || 1;
        const emb = p.kind === 'crossbow' ? 0.05 : p.kind === 'javelin' ? 0.22 : 0.12;
        const sx = wHit.point.x - (p.vel.x / vLen) * emb, sy = wHit.point.y - (p.vel.y / vLen) * emb, sz = wHit.point.z - (p.vel.z / vLen) * emb;
        p.stuck = true; p.stuckTimer = p.kind === 'javelin' ? JAVELIN_STUCK_LIFETIME : STUCK_LIFETIME; p.trail.visible = false;
        if (p.pickupRing && p.kind === 'javelin' && !p.visualOnly) p.pickupRing.visible = true;
        p.pos.x = sx; p.pos.y = sy; p.pos.z = sz; p.mesh.position.set(sx, sy, sz); p.mesh.lookAt(sx + p.vel.x, sy + p.vel.y, sz + p.vel.z);

        if (wHit.type === 'dummy' && !p.visualOnly && !p.enemySolo) {
          const dir = { x: p.vel.x / vLen, y: p.vel.y / vLen, z: p.vel.z / vLen };
          if (wHit.dummy.isRemote) {
            net.sendProjectileHit(wHit.dummy.id, p.kind, p.charge, wHit.point, dir, p.flaming, p.deflected, p.javelinId);
            spawnSparks(wHit.point, p.flaming ? 14 : 8, false);
          } else {
            const headshot = p.kind !== 'javelin' && wHit.point.y >= wHit.dummy.position.y + 1.38;
            const dmg = p.kind === 'javelin' ? 90 : headshot ? (p.kind === 'crossbow' ? 74 : Math.round(p.damage * 1.6)) : p.damage;
            p.stuckDummy = wHit.dummy; p.localOffset.x = sx - wHit.dummy.position.x; p.localOffset.y = sy - wHit.dummy.position.y; p.localOffset.z = sz - wHit.dummy.position.z;
            const kbM = (p.kind === 'javelin' ? 11.5 : p.kind === 'crossbow' ? 6.5 : 3.2) * (headshot ? 1.4 : 1);
            const kb = { x: dir.x * kbM, y: p.kind === 'javelin' ? 2.2 : headshot ? 1.8 : 0.4, z: dir.z * kbM };
            const killed = arena.damageDummy(wHit.dummy, dmg, kb);
            if (p.flaming && p.kind === 'bow') dummyBurns.set(wHit.dummy.id, { dummy: wHit.dummy, left: 3, t: 1.0 });
            if (headshot) audio?.playHeadshotDing?.(); else audio?.playWoodHit(p.kind === 'crossbow' ? 1.3 : 1.0);
            audio?.playHitMarker(); spawnSparks(wHit.point, headshot || p.flaming ? 14 : 8, !headshot);
            ui?.flashHitmarker?.(headshot); popDmg(wHit.point, dmg, headshot);
            if (killed) {
              showcase?.spawnRagdoll?.({ x: wHit.dummy.position.x, y: wHit.dummy.position.y, z: wHit.dummy.position.z, yaw: 0, color: '#d99652', team: 'ffa', knockback: kb, headshot });
              ui?.showCombatBanner?.(headshot ? '🎯 KAFADAN AVLANDI!' : p.kind === 'javelin' ? '🔱 MIZRAKLA DEVİRDİ!' : 'Kukla Devrildi!', headshot);
            }
          }
        } else if (wHit.type === 'wood') { audio?.playWoodHit(0.9); spawnSparks(wHit.point, 5, true); }
        else { audio?.playMetalClang(0.55); spawnSparks(wHit.point, 8, false); }
        continue;
      }
      p.pos.x = next.x; p.pos.y = next.y; p.pos.z = next.z;
      p.mesh.position.set(next.x, next.y, next.z); p.mesh.lookAt(next.x + p.vel.x, next.y + p.vel.y, next.z + p.vel.z);
      if (next.y < arena.killY - 10 || Math.hypot(next.x, next.z) > 125) { p.active = false; p.mesh.visible = false; }
    }
  }

  function update(dt) {
    ballisticAccum += Math.min(dt, 0.1);
    while (ballisticAccum >= BALLISTIC_FIXED_DT) {
      stepPool(arrowPool, BALLISTIC_FIXED_DT); stepPool(boltPool, BALLISTIC_FIXED_DT); stepPool(javelinPool, BALLISTIC_FIXED_DT);
      ballisticAccum -= BALLISTIC_FIXED_DT;
    }
    // Solo burn DoT tick
    for (const [id, b] of dummyBurns.entries()) {
      if (!b.dummy.alive || b.left <= 0) { dummyBurns.delete(id); continue; }
      b.t -= dt;
      if (b.t <= 0) {
        b.t = 1.0; b.left -= 1;
        arena.damageDummy(b.dummy, 6, { x: 0, y: 0.4, z: 0 });
        spawnSparks({ x: b.dummy.position.x, y: b.dummy.position.y + 1.2, z: b.dummy.position.z }, 8, false);
        popDmg({ x: b.dummy.position.x, y: b.dummy.position.y + 1.7, z: b.dummy.position.z }, 6, false);
      }
    }
    // Solo bridge arrow-shooter dummy #1 so parry/deflect can be practiced anytime
    if (!getNet()?.isInMatch() && arena.isDummiesVisible?.() && ui?.getActiveScreen?.() === 'playing') {
      const shooter = arena.dummies[1];
      if (shooter?.alive && Math.hypot(player.state.position.x - shooter.position.x, player.state.position.z - shooter.position.z) < 21) {
        if ((soloShooterTimer -= dt) <= 0) {
          soloShooterTimer = 3.2;
          const ox = shooter.position.x, oy = shooter.position.y + 1.45, oz = shooter.position.z + 0.6;
          const dx = player.state.position.x - ox, dy = player.state.position.y + 1.25 - oy, dz = player.state.position.z - oz;
          const dl = Math.hypot(dx, dy, dz) || 1;
          spawnProjectile({ kind: 'bow', origin: { x: ox, y: oy, z: oz }, vel: { x: (dx / dl) * 28, y: (dy / dl) * 28 + 2.2, z: (dz / dl) * 28 }, enemySolo: true, flaming: false });
          audio?.playArrowRelease?.(0.7);
        }
      }
    }
    for (let i = 0; i < sparkPool.length; i++) {
      const s = sparkPool[i]; if (!s.active) continue;
      if ((s.life -= dt) <= 0) { s.active = false; s.mesh.visible = false; continue; }
      s.vel.y -= 14.0 * dt; s.pos.x += s.vel.x * dt; s.pos.y += s.vel.y * dt; s.pos.z += s.vel.z * dt;
      s.mesh.position.set(s.pos.x, s.pos.y, s.pos.z); const k = Math.max(0.05, s.life / s.maxLife);
      s.mesh.scale.set(k, k, k); s.mesh.lookAt(s.pos.x + s.vel.x, s.pos.y + s.vel.y, s.pos.z + s.vel.z);
    }
  }

  return {
    spawnProjectile, spawnSparks, clearAll, update,
    getPoolStats: () => ({
      activeArrows: arrowPool.filter((p) => p.active).length,
      stuckArrows: arrowPool.filter((p) => p.active && p.stuck).length,
      activeBolts: boltPool.filter((p) => p.active).length,
      stuckBolts: boltPool.filter((p) => p.active && p.stuck).length,
      activeJavelins: javelinPool.filter((p) => p.active).length,
      activeSparks: sparkPool.filter((s) => s.active).length,
    }),
  };
}
