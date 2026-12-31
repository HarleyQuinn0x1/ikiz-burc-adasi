import * as THREE from 'three';
import { BALLISTIC_FIXED_DT, raycastSegmentWorld } from './physics.js';

const CANNON_GRAVITY = 19.5;
const CANNON_SPEED = 35;
const HUMAN_LAUNCH_SPEED = 38.8; // 38.8^2 / 24.0 ≈ 35^2 / 19.5 -> matches gold arc preview!
const BLAST_RADIUS = 4.2;
const CANNON_COOLDOWN_SEC = 3.0;
const _prev = { x: 0, y: 0, z: 0 }, _next = { x: 0, y: 0, z: 0 };
const _promptOut = { text: '', ready: true, mounted: false };

/** Pooled castle cannons: cannonball fire, human-cannonball self-launch, bursts & arc preview. */
export function createCannons(scene, camera, arena, player, weapons, network, ui, audio, gadgets) {
  const cannonCooldowns = {};
  const ballGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.34, 6);
  const ballCapGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
  const ballMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.48, metalness: 0.78, flatShading: true });
  const fireGeo = new THREE.BoxGeometry(1.1, 1.1, 1.1);
  const ringGeo = new THREE.CylinderGeometry(1.0, 1.0, 0.08, 10);
  const projPopVec = new THREE.Vector3();

  const arcDotMat = new THREE.MeshStandardMaterial({
    color: 0xffe066, emissive: 0xffaa00, emissiveIntensity: 1.4,
    transparent: true, opacity: 0.9, depthWrite: false, flatShading: true,
  });
  const arcDotGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  const arcDots = Array.from({ length: 12 }, () => {
    const m = new THREE.Mesh(arcDotGeo, arcDotMat); m.visible = false; scene.add(m); return m;
  });
  const arcRing = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.08, 12), arcDotMat);
  arcRing.visible = false; scene.add(arcRing);

  const ballPool = Array.from({ length: 6 }, () => {
    const g = new THREE.Group();
    const c1 = new THREE.Mesh(ballGeo, ballMat); c1.rotation.x = Math.PI * 0.5; g.add(c1);
    g.add(new THREE.Mesh(ballCapGeo, ballMat));
    g.visible = false; scene.add(g);
    return { mesh: g, active: false, isLocal: false, cannonId: 0, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
  });

  const burstPool = Array.from({ length: 6 }, () => {
    const fireMat = new THREE.MeshStandardMaterial({ color: 0xff7b1c, emissive: 0xff4800, emissiveIntensity: 1.5, transparent: true, opacity: 0.9, depthWrite: false, flatShading: true });
    const ringMat = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff9f1c, emissiveIntensity: 1.1, transparent: true, opacity: 0.75, depthWrite: false, flatShading: true });
    const g = new THREE.Group();
    const fire = new THREE.Mesh(fireGeo, fireMat); g.add(fire);
    const ring = new THREE.Mesh(ringGeo, ringMat); ring.position.y = 0.05; g.add(ring);
    g.visible = false; scene.add(g);
    return { group: g, fire, ring, fireMat, ringMat, active: false, t: 0, dur: 0.45, scale: 1 };
  });

  let cannonAccum = 0;

  const hideArc = () => {
    for (let i = 0; i < arcDots.length; i++) arcDots[i].visible = false;
    arcRing.visible = false;
  };

  function computeCannonShot(c) {
    const { yaw, pitch } = player.getTransform();
    const elev = Math.max(0.02, Math.min(0.78, pitch + 0.14));
    const sx = -Math.sin(yaw), sz = -Math.cos(yaw), ce = Math.cos(elev);
    return {
      yaw, elev, pitch,
      origin: { x: c.x + sx * 1.45, y: c.y + 0.72 + Math.sin(elev) * 1.25, z: c.z + sz * 1.45 },
      vel: { x: sx * ce * CANNON_SPEED, y: Math.sin(elev) * CANNON_SPEED, z: sz * ce * CANNON_SPEED },
      launchOrigin: { x: c.x + sx * 1.75, y: c.y + 1.18 + Math.sin(elev) * 1.0, z: c.z + sz * 1.75 },
      launchVel: { x: sx * ce * HUMAN_LAUNCH_SPEED, y: Math.sin(elev) * HUMAN_LAUNCH_SPEED, z: sz * ce * HUMAN_LAUNCH_SPEED },
    };
  }

  function spawnMuzzleBlast(pt) {
    if (!pt) return;
    const b = burstPool.find((x) => !x.active) || burstPool[0];
    b.active = true; b.t = 0; b.dur = 0.28; b.scale = 0.52;
    b.group.position.set(pt.x, pt.y, pt.z);
    b.fire.scale.set(0.3, 0.3, 0.3); b.ring.scale.set(0.25, 1, 0.25);
    b.fireMat.opacity = 0.9; b.ringMat.opacity = 0.6; b.group.visible = true;
    weapons.spawnSparks?.(pt, 16, false);
  }

  function triggerExplosionVfx(pt) {
    if (!pt) return;
    const b = burstPool.find((x) => !x.active) || burstPool[0];
    b.active = true; b.t = 0; b.dur = 0.45; b.scale = 1.0;
    b.group.position.set(pt.x, pt.y, pt.z);
    b.fire.scale.set(0.4, 0.4, 0.4); b.ring.scale.set(0.4, 1, 0.4);
    b.fireMat.opacity = 0.95; b.ringMat.opacity = 0.8; b.group.visible = true;
    weapons.spawnSparks?.(pt, 18, false);
    audio.playExplosion?.();
    const d = Math.hypot(player.state.position.x - pt.x, player.state.position.y - pt.y, player.state.position.z - pt.z);
    if (d < 16) player.addShake(0.48 * (1 - d / 16), 0.28);
  }

  function spawnCannonball(cannonId, origin, vel, isLocal) {
    if (!origin || !vel) return;
    const b = ballPool.find((x) => !x.active) || ballPool[0];
    b.active = true; b.isLocal = Boolean(isLocal); b.cannonId = cannonId;
    b.pos.x = origin.x; b.pos.y = origin.y; b.pos.z = origin.z;
    b.vel.x = vel.x; b.vel.y = vel.y; b.vel.z = vel.z;
    b.mesh.position.set(origin.x, origin.y, origin.z); b.mesh.visible = true;
  }

  function stepCannonballs(fdt) {
    let anyActive = false;
    for (let i = 0; i < ballPool.length; i++) if (ballPool[i].active) { anyActive = true; break; }
    if (!anyActive) return;
    const targets = network.isInMatch() ? network.getRemoteHitboxes() : arena.dummies;
    for (let i = 0; i < ballPool.length; i++) {
      const b = ballPool[i]; if (!b.active) continue;
      _prev.x = b.pos.x; _prev.y = b.pos.y; _prev.z = b.pos.z;
      b.vel.y -= CANNON_GRAVITY * fdt;
      _next.x = _prev.x + b.vel.x * fdt; _next.y = _prev.y + b.vel.y * fdt; _next.z = _prev.z + b.vel.z * fdt;
      const hit = raycastSegmentWorld(_prev, _next, arena, targets);
      if (hit) {
        b.active = false; b.mesh.visible = false;
        if (b.isLocal) {
          triggerExplosionVfx(hit.point);
          if (gadgets?.pavises) {
            for (const pv of gadgets.pavises) {
              if (pv.active && Math.hypot(pv.x - hit.point.x, pv.z - hit.point.z) <= BLAST_RADIUS) {
                if (network.isInMatch()) network.sendPaviseHit(pv.id, 200, 'cannon');
                else gadgets.damagePaviseLocal(pv, 200, 'cannon');
              }
            }
          }
          if (network.isInMatch()) network.sendCannonExplode(b.cannonId, hit.point);
          else {
            for (const dm of arena.dummies) {
              if (!dm.alive) continue;
              const dx = dm.position.x - hit.point.x, dy = (dm.position.y + 0.9) - hit.point.y, dz = dm.position.z - hit.point.z;
              const d = Math.hypot(dx, dy, dz);
              if (d <= BLAST_RADIUS) {
                const dmg = Math.round(20 + 45 * (1 - d / BLAST_RADIUS));
                const hd = Math.hypot(dx, dz) || 1;
                const killed = arena.damageDummy(dm, dmg, { x: (dx / hd) * 10, y: 4.5, z: (dz / hd) * 10 });
                projPopVec.set(dm.position.x, dm.position.y + 1.8, dm.position.z).project(camera);
                if (projPopVec.z >= -1 && projPopVec.z <= 1) {
                  ui.spawnDamageNumber((projPopVec.x * 0.5 + 0.5) * window.innerWidth, (-projPopVec.y * 0.5 + 0.5) * window.innerHeight, dmg, dmg >= 50 ? 'crit' : 'normal');
                }
                ui.flashHitmarker(false); audio.playHitMarker?.();
                if (killed) ui.showCombatBanner('Kukla Havaya Uçtu!', false);
              }
            }
          }
        }
        continue;
      }
      b.pos.x = _next.x; b.pos.y = _next.y; b.pos.z = _next.z;
      b.mesh.position.set(_next.x, _next.y, _next.z);
      b.mesh.rotation.x += fdt * 7; b.mesh.rotation.y += fdt * 4;
      if (_next.y < arena.killY - 12 || Math.hypot(_next.x, _next.z) > 130) { b.active = false; b.mesh.visible = false; }
    }
  }

  function enterCannon(c) { weapons.setCombatEnabled(false); player.mountCannon(c); audio.unlock(); }
  function exitCannon(keepAim = false) {
    if (!keepAim && player.isMountedCannon()) player.unmountCannon();
    hideArc();
    if (ui.getActiveScreen() === 'playing' && !player.isSpectator() && player.getHealth() > 0) weapons.setCombatEnabled(true);
  }

  function fireMountedCannon() {
    const c = player.getMountedCannon(); if (!c || (cannonCooldowns[c.id] || 0) > 0) return;
    const { yaw, elev, origin, vel } = computeCannonShot(c);
    cannonCooldowns[c.id] = CANNON_COOLDOWN_SEC;
    if (network.isInMatch()) network.sendCannonFire(c.id, origin, vel, yaw, elev);
    else {
      arena.aimCannon?.(c.id, yaw, elev);
      audio.playCannonFire?.();
      spawnMuzzleBlast(origin);
      spawnCannonball(c.id, origin, vel, true);
    }
    exitCannon(false);
  }

  function launchMountedPlayer() {
    const c = player.getMountedCannon(); if (!c || (cannonCooldowns[c.id] || 0) > 0) return;
    const { yaw, elev, pitch, origin, launchOrigin, launchVel } = computeCannonShot(c);
    cannonCooldowns[c.id] = CANNON_COOLDOWN_SEC;
    arena.aimCannon?.(c.id, yaw, elev);
    audio.playCannonLaunch?.();
    spawnMuzzleBlast(origin);
    player.launchFromCannon(launchOrigin, launchVel, yaw, pitch);
    exitCannon(true);
    ui.showCombatBanner?.('FIRLATILDIN!', false);
    if (network.isInMatch()) network.sendCannonLaunch(c.id, origin, launchVel, yaw, elev);
  }

  function resetAll() {
    for (const id in cannonCooldowns) cannonCooldowns[id] = 0;
    for (let i = 0; i < ballPool.length; i++) { ballPool[i].active = false; ballPool[i].mesh.visible = false; }
    for (let i = 0; i < burstPool.length; i++) { burstPool[i].active = false; burstPool[i].group.visible = false; }
    hideArc();
  }

  network.setCannonHandlers({
    onSpawn: (d) => {
      arena.aimCannon?.(d.cannonId, d.yaw, d.pitch);
      if (d.cannonId !== undefined) cannonCooldowns[d.cannonId] = (d.cooldownMs || 3000) / 1000;
      audio.playCannonFire?.();
      spawnMuzzleBlast(d.origin);
      spawnCannonball(d.cannonId, d.origin, d.vel, d.ownerId === network.getSelfId());
    },
    onLaunch: (d) => {
      arena.aimCannon?.(d.cannonId, d.yaw, d.pitch);
      if (d.cannonId !== undefined) cannonCooldowns[d.cannonId] = (d.cooldownMs || 3000) / 1000;
      if (d.ownerId !== network.getSelfId()) {
        audio.playCannonLaunch?.();
        spawnMuzzleBlast(d.origin);
      }
    },
    onExplosion: (d) => {
      if (d.ownerId !== network.getSelfId()) triggerExplosionVfx(d.point);
    },
    onReset: resetAll,
  });

  function update(dt) {
    for (const id in cannonCooldowns) {
      if (cannonCooldowns[id] > 0) cannonCooldowns[id] = Math.max(0, cannonCooldowns[id] - dt);
    }
    cannonAccum += Math.min(dt, 0.1);
    while (cannonAccum >= BALLISTIC_FIXED_DT) {
      stepCannonballs(BALLISTIC_FIXED_DT);
      cannonAccum -= BALLISTIC_FIXED_DT;
    }
    for (let i = 0; i < burstPool.length; i++) {
      const b = burstPool[i]; if (!b.active) continue;
      b.t += dt;
      if (b.t >= b.dur) { b.active = false; b.group.visible = false; continue; }
      const k = b.t / b.dur, fs = (0.5 + k * 4.4) * b.scale, rs = (0.5 + k * 4.8) * b.scale;
      b.fire.scale.set(fs, fs * 0.85, fs); b.fire.rotation.y += dt * 3;
      b.ring.scale.set(rs, 1, rs);
      b.fireMat.opacity = (1 - k) * 0.92; b.ringMat.opacity = (1 - k) * 0.78;
    }

    if (ui.getActiveScreen() !== 'playing') { exitCannon(false); return null; }
    if (player.isMountedCannon()) {
      if (player.isSpectator() || player.getHealth() <= 0) { exitCannon(false); return null; }
      const mc = player.getMountedCannon(), shot = computeCannonShot(mc);
      arena.aimCannon?.(mc.id, shot.yaw, shot.elev);
      let prev = shot.origin, hitPt = null;
      for (let i = 0; i < arcDots.length; i++) {
        if (hitPt) { arcDots[i].visible = false; continue; }
        const t = (i + 1) * 0.22;
        const pt = { x: shot.origin.x + shot.vel.x * t, y: shot.origin.y + shot.vel.y * t - 0.5 * CANNON_GRAVITY * t * t, z: shot.origin.z + shot.vel.z * t };
        const h = raycastSegmentWorld(prev, pt, arena, []);
        if (h) { hitPt = h.point; arcDots[i].visible = false; }
        else { arcDots[i].position.set(pt.x, pt.y, pt.z); arcDots[i].visible = true; prev = pt; }
      }
      if (hitPt) { arcRing.position.set(hitPt.x, hitPt.y + 0.08, hitPt.z); arcRing.visible = true; } else arcRing.visible = false;
      _promptOut.text = '[SOL TIK] GÜLLE  •  [SPACE / SAĞ TIK] KENDİNİ FIRLAT  •  [E] ÇIK';
      _promptOut.ready = true; _promptOut.mounted = true;
      return _promptOut;
    }
    hideArc();
    const nearC = !player.isSpectator() ? arena.getNearbyCannon?.(player.state.position) : null;
    if (!nearC) return null;
    const cd = cannonCooldowns[nearC.id] || 0;
    _promptOut.text = cd > 0 ? `TOP DOLUYOR ${cd.toFixed(1)}s` : '[E] TOPA BİN / KULLAN';
    _promptOut.ready = cd <= 0; _promptOut.mounted = false;
    return _promptOut;
  }

  return {
    getCooldown: (id) => cannonCooldowns[id] || 0,
    enterCannon, exitCannon, fireMountedCannon, launchMountedPlayer, resetAll, update,
  };
}
