import * as THREE from 'three';
import { BALLISTIC_FIXED_DT, checkMeleeHit, raycastSegmentWorld } from './physics.js';

const WEAPON_NAMES = ['Kılıç', 'Mızrak', 'Yay', 'Arbalet'];
const MODE_SLOTS = { ALL: [0, 1, 2, 3], MELEE_ONLY: [0, 1], RANGED_ONLY: [2, 3] };
const ARROW_POOL_SIZE = 28, BOLT_POOL_SIZE = 16, SPARK_POOL_SIZE = 48;
const STUCK_LIFETIME = 10.0, BOW_MAX_DRAW = 0.95, BOW_MIN_CHARGE = 0.4;
const BOW_GRAVITY = 18.0, CROSSBOW_GRAVITY = 3.5, CROSSBOW_RELOAD_TIME = 2.5;
const PARRY_WINDOW = 0.25, PARRY_COOLDOWN = 0.4;

export function createWeapons(scene, camera, arena, player, ui, audio) {
  const vmRoot = new THREE.Group();
  camera.add(vmRoot);

  const mkMat = (c, r = 0.5, m = 0.5, ex = {}) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    steel: mkMat(0xe6f0fa, 0.2, 0.88), darkIron: mkMat(0x525d6b, 0.4, 0.75),
    gold: mkMat(0xffc940, 0.26, 0.85, { emissive: 0x6b4500, emissiveIntensity: 0.18 }), wood: mkMat(0xb86d32, 0.85, 0.05),
    darkWood: mkMat(0x78431e, 0.88, 0.05), leather: mkMat(0x543622, 0.92, 0.02),
    string: mkMat(0xfff6e5, 0.82, 0.0), feather: mkMat(0xff3b3b, 0.78, 0.0),
    sparkGold: mkMat(0xffe047, 0.2, 0.0, { emissive: 0xffae00, emissiveIntensity: 1.8 }),
    sparkWood: mkMat(0xf0a356, 0.8, 0.0, { emissive: 0x995218, emissiveIntensity: 0.4 }),
    slashTrail: mkMat(0xe8f9ff, 0.2, 0.0, { emissive: 0x4fd2ff, emissiveIntensity: 1.45, transparent: true, opacity: 0, depthWrite: false }),
    spearTrail: mkMat(0xf0fbff, 0.2, 0.0, { emissive: 0x6ce3ff, emissiveIntensity: 1.45, transparent: true, opacity: 0, depthWrite: false }),
    projTrail: mkMat(0xffffff, 0.2, 0.0, { emissive: 0x8be2ff, emissiveIntensity: 1.1, transparent: true, opacity: 0.6, depthWrite: false }),
  };
  const part = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = false; m.receiveShadow = false; parent.add(m); return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s), cone = (r, h, s) => new THREE.ConeGeometry(r, h, s);
  const swordVm = new THREE.Group(); vmRoot.add(swordVm);
  part(swordVm, cyl(0.024, 0.028, 0.22, 6), mats.leather, 0, -0.11, 0); part(swordVm, box(0.065, 0.05, 0.065), mats.gold, 0, -0.23, 0);
  part(swordVm, box(0.24, 0.036, 0.05), mats.gold, 0, 0.01, 0); part(swordVm, box(0.068, 0.68, 0.022), mats.steel, 0, 0.36, 0);
  part(swordVm, cone(0.038, 0.16, 4), mats.steel, 0, 0.78, 0, 0, Math.PI * 0.25, 0);
  const swordTrail = new THREE.Group(); swordTrail.visible = false; vmRoot.add(swordTrail);
  part(swordTrail, box(0.64, 0.036, 0.014), mats.slashTrail, 0, 0.02, -0.68, 0, 0.12, 0.14);
  part(swordTrail, box(0.5, 0.024, 0.012), mats.slashTrail, -0.05, 0.08, -0.71, 0, 0.1, 0.1);
  part(swordTrail, box(0.42, 0.018, 0.01), mats.slashTrail, 0.04, -0.06, -0.66, 0, 0.08, 0.18);
  const spearVm = new THREE.Group(); vmRoot.add(spearVm);
  part(spearVm, cyl(0.022, 0.025, 1.45, 6), mats.wood, 0, 0, -0.15, Math.PI * 0.5, 0, 0);
  part(spearVm, cyl(0.032, 0.03, 0.09, 6), mats.darkIron, 0, 0, -0.88, Math.PI * 0.5, 0, 0);
  part(spearVm, cone(0.048, 0.28, 4), mats.steel, 0, 0, -1.06, -Math.PI * 0.5, Math.PI * 0.25, 0);
  part(spearVm, box(0.11, 0.02, 0.04), mats.darkIron, 0, 0, -0.92);
  const spearTrail = new THREE.Group(); spearTrail.visible = false; spearVm.add(spearTrail);
  part(spearTrail, box(0.022, 0.022, 0.78), mats.spearTrail, 0.07, 0.035, -0.58); part(spearTrail, box(0.022, 0.022, 0.78), mats.spearTrail, -0.07, -0.035, -0.54);
  const bowVm = new THREE.Group(); vmRoot.add(bowVm);
  part(bowVm, box(0.042, 0.22, 0.052), mats.leather, 0, 0, 0);
  part(bowVm, box(0.036, 0.34, 0.042), mats.wood, 0, 0.25, 0.05, 0.28, 0, 0); part(bowVm, box(0.03, 0.28, 0.034), mats.wood, 0, 0.5, 0.17, 0.62, 0, 0);
  part(bowVm, box(0.036, 0.34, 0.042), mats.wood, 0, -0.25, 0.05, -0.28, 0, 0); part(bowVm, box(0.03, 0.28, 0.034), mats.wood, 0, -0.5, 0.17, -0.62, 0, 0);
  const bowStrTop = part(bowVm, box(0.008, 0.62, 0.008), mats.string, 0, 0.3, 0.27);
  const bowStrBot = part(bowVm, box(0.008, 0.62, 0.008), mats.string, 0, -0.3, 0.27);
  const nockedArrow = new THREE.Group(); bowVm.add(nockedArrow);
  part(nockedArrow, cyl(0.01, 0.01, 0.68, 5), mats.wood, 0, 0, -0.06, Math.PI * 0.5, 0, 0);
  part(nockedArrow, cone(0.024, 0.09, 4), mats.steel, 0, 0, -0.43, -Math.PI * 0.5, 0, 0);
  part(nockedArrow, box(0.055, 0.008, 0.11), mats.feather, 0, 0, 0.24);
  const xbowVm = new THREE.Group(); vmRoot.add(xbowVm);
  part(xbowVm, box(0.075, 0.085, 0.58), mats.darkWood, 0, -0.02, 0.04); part(xbowVm, box(0.055, 0.04, 0.16), mats.wood, 0, -0.08, 0.22, -0.35, 0, 0);
  part(xbowVm, box(0.54, 0.032, 0.05), mats.darkIron, 0, 0.01, -0.22); part(xbowVm, box(0.14, 0.02, 0.1), mats.darkIron, 0, 0.0, -0.29);
  part(xbowVm, box(0.48, 0.008, 0.008), mats.string, 0, 0.03, -0.14);
  const xbowBoltMesh = new THREE.Group(); xbowVm.add(xbowBoltMesh);
  part(xbowBoltMesh, cyl(0.012, 0.012, 0.42, 5), mats.darkIron, 0, 0.04, -0.16, Math.PI * 0.5, 0, 0);
  part(xbowBoltMesh, cone(0.026, 0.09, 4), mats.steel, 0, 0.04, -0.4, -Math.PI * 0.5, 0, 0);
  const xbowCrank = new THREE.Group(); xbowCrank.position.set(0.07, -0.01, 0.14); xbowVm.add(xbowCrank);
  part(xbowCrank, box(0.03, 0.03, 0.08), mats.steel, 0.015, 0, 0); part(xbowCrank, box(0.02, 0.11, 0.022), mats.gold, 0.035, 0.045, 0.03);
  const viewmodels = [swordVm, spearVm, bowVm, xbowVm];

  const makeProjMesh = (isBolt) => {
    const g = new THREE.Group();
    if (isBolt) {
      part(g, cyl(0.014, 0.014, 0.52, 5), mats.darkIron, 0, 0, 0, Math.PI * 0.5, 0, 0);
      part(g, cone(0.028, 0.11, 4), mats.steel, 0, 0, 0.31, Math.PI * 0.5, 0, 0); part(g, box(0.07, 0.01, 0.09), mats.gold, 0, 0, -0.2);
    } else {
      part(g, cyl(0.011, 0.011, 0.78, 5), mats.wood, 0, 0, 0, Math.PI * 0.5, 0, 0); part(g, cone(0.026, 0.11, 4), mats.steel, 0, 0, 0.44, Math.PI * 0.5, 0, 0);
      part(g, box(0.075, 0.008, 0.13), mats.feather, 0, 0, -0.32); part(g, box(0.008, 0.075, 0.13), mats.feather, 0, 0, -0.32);
    }
    const trail = part(g, box(0.012, 0.012, 0.56), mats.projTrail, 0, 0, -0.58);
    g.visible = false; scene.add(g); return { g, trail };
  };
  const initPool = (n, isBolt, grav, dmg) => Array.from({ length: n }, () => {
    const { g, trail } = makeProjMesh(isBolt);
    return { mesh: g, trail, active: false, stuck: false, stuckTimer: 0, visualOnly: false, charge: 0, stuckDummy: null, localOffset: { x: 0, y: 0, z: 0 }, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, gravity: grav, damage: dmg, isBolt };
  });
  const arrowPool = initPool(ARROW_POOL_SIZE, false, BOW_GRAVITY, 20), boltPool = initPool(BOLT_POOL_SIZE, true, CROSSBOW_GRAVITY, 75), sparkGeo = box(0.045, 0.045, 0.14);
  const sparkPool = Array.from({ length: SPARK_POOL_SIZE }, () => { const m = new THREE.Mesh(sparkGeo, mats.sparkGold); m.visible = false; scene.add(m); return { mesh: m, active: false, life: 0, maxLife: 0.25, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } }; });

  function spawnSparks(pt, count = 8, isWood = false) {
    for (let i = 0, s = 0; i < sparkPool.length && s < count; i++) {
      const k = sparkPool[i]; if (k.active) continue;
      k.active = true; k.life = 0.16 + Math.random() * 0.18; k.maxLife = k.life;
      k.pos.x = pt.x; k.pos.y = pt.y; k.pos.z = pt.z;
      const spd = (isWood ? 2.8 : 4.2) + Math.random() * (isWood ? 3.0 : 4.8), a = Math.random() * Math.PI * 2;
      k.vel.x = Math.cos(a) * spd * (0.4 + Math.random() * 0.6); k.vel.y = 1.6 + Math.random() * 3.6;
      k.vel.z = Math.sin(a) * spd * (0.4 + Math.random() * 0.6);
      k.mesh.material = isWood ? mats.sparkWood : mats.sparkGold;
      k.mesh.position.set(k.pos.x, k.pos.y, k.pos.z); k.mesh.scale.set(1, 1, 1); k.mesh.visible = true; s++;
    }
  }
  const acquire = (pool) => {
    let oldest = null;
    for (let i = 0; i < pool.length; i++) { const p = pool[i]; if (!p.active) return p; if (p.stuck && (!oldest || p.stuckTimer < oldest.stuckTimer)) oldest = p; }
    return oldest;
  };

  let net = null, allowedSlots = MODE_SLOTS.ALL, combatEnabled = true;
  const baseOwnedSlots = new Set(), projVec = new THREE.Vector3();
  const popDmg = (pt, dmg) => {
    if (!pt || !ui?.spawnDamageNumber) return;
    projVec.set(pt.x, pt.y + 0.35, pt.z).project(camera);
    if (projVec.z >= -1 && projVec.z <= 1) ui.spawnDamageNumber((projVec.x * 0.5 + 0.5) * window.innerWidth, (-projVec.y * 0.5 + 0.5) * window.innerHeight, dmg, dmg >= 55 ? 'crit' : 'normal');
  };
  let activeSlot = -1, attackCooldown = 0, swingAnimTimer = 0, swingAnimDuration = 0.34, swingParity = 0;
  let equipAnim = 0, pendingMelee = null, parryTimer = 0, parryCooldown = 0, bowDrawing = false, bowCharge = 0;
  let crossbowLoaded = true, crossbowReloadTimer = 0, reloadTickStage = 0, lastWheelTime = 0, ballisticAccum = 0, swayPhase = 0;

  const isSlotOwned = (idx) => allowedSlots.includes(idx) && baseOwnedSlots.has(idx);
  const getOwnedSlots = () => [0, 1, 2, 3].filter(isSlotOwned);
  const cancelActions = () => {
    bowDrawing = false; bowCharge = 0; pendingMelee = null; parryTimer = 0; swingAnimTimer = 0;
    player.setFovOffset?.(0); player.setSpeedMultiplier?.(1.0);
  };
  const getTargets = () => (net?.isInMatch() ? net.getRemoteHitboxes() : arena.dummies);
  const applyVis = () => {
    const show = combatEnabled && activeSlot >= 0;
    vmRoot.visible = show;
    for (let i = 0; i < 4; i++) viewmodels[i].visible = show && i === activeSlot;
    swordTrail.visible = false; spearTrail.visible = false;
    ui?.setActiveWeapon?.(activeSlot);
  };
  function selectWeapon(idx) {
    if (!isSlotOwned(idx) || idx === activeSlot) return;
    activeSlot = idx; cancelActions(); equipAnim = 0.22; if (combatEnabled) audio?.playWeaponEquip?.(idx); applyVis();
  }
  const cycleWeapon = (dir) => { const owned = getOwnedSlots(); if (!owned.length) return; selectWeapon(owned[(owned.indexOf(activeSlot) + dir + owned.length) % owned.length]); };
  function grantWeapon(slot, autoEquip = true) {
    if (slot < 0 || slot > 3) return;
    baseOwnedSlots.add(slot);
    if (autoEquip && activeSlot === -1 && allowedSlots.includes(slot)) { activeSlot = slot; equipAnim = 0.22; audio?.playWeaponEquip?.(slot); }
    ui?.setOwnedWeapons?.(getOwnedSlots()); applyVis();
  }
  function resetInventory(grantSword = false) {
    baseOwnedSlots.clear(); cancelActions();
    crossbowLoaded = true; crossbowReloadTimer = 0; reloadTickStage = 0;
    if (grantSword && allowedSlots.includes(0)) {
      baseOwnedSlots.add(0); activeSlot = 0; equipAnim = 0.16;
    } else {
      activeSlot = -1;
    }
    ui?.setOwnedWeapons?.(getOwnedSlots()); applyVis();
  }
  function setWeaponMode(modeKey) {
    allowedSlots = MODE_SLOTS[modeKey] || MODE_SLOTS.ALL; ui?.setAllowedWeapons?.(allowedSlots);
    if (activeSlot !== -1 && !isSlotOwned(activeSlot)) { cancelActions(); activeSlot = getOwnedSlots()[0] ?? -1; }
    ui?.setOwnedWeapons?.(getOwnedSlots()); applyVis();
  }
  function setCombatEnabled(enabled) { combatEnabled = Boolean(enabled); if (!combatEnabled) cancelActions(); applyVis(); }
  function spawnVisualProjectile(origin, vel, isBolt) {
    const p = acquire(isBolt ? boltPool : arrowPool);
    if (!p || !origin || !vel) return null;
    p.active = true; p.stuck = false; p.stuckTimer = 0; p.stuckDummy = null; p.visualOnly = true; p.charge = 0;
    p.pos.x = origin.x; p.pos.y = origin.y; p.pos.z = origin.z; p.vel.x = vel.x; p.vel.y = vel.y; p.vel.z = vel.z;
    p.gravity = isBolt ? CROSSBOW_GRAVITY : BOW_GRAVITY; p.trail.visible = true;
    p.mesh.position.set(origin.x, origin.y, origin.z); p.mesh.lookAt(origin.x + vel.x, origin.y + vel.y, origin.z + vel.z); p.mesh.visible = true;
    return p;
  }
  function fireProjectile(isBolt, speed, gravity, damage, charge = 0) {
    const p = acquire(isBolt ? boltPool : arrowPool);
    if (!p) return null;
    const { origin, forward } = player.getAimRay();
    const rx = -forward.z, rz = forward.x, rLen = Math.hypot(rx, rz) || 1;
    const ox = origin.x + (rx / rLen) * 0.08, oy = origin.y - 0.05, oz = origin.z + (rz / rLen) * 0.08;
    let dx = origin.x + forward.x * 24 - ox, dy = origin.y + forward.y * 24 - oy, dz = origin.z + forward.z * 24 - oz;
    const dLen = Math.hypot(dx, dy, dz) || 1; dx /= dLen; dy /= dLen; dz /= dLen;
    p.active = true; p.stuck = false; p.stuckTimer = 0; p.stuckDummy = null; p.visualOnly = false; p.charge = charge;
    p.pos.x = ox; p.pos.y = oy; p.pos.z = oz; p.vel.x = dx * speed; p.vel.y = dy * speed; p.vel.z = dz * speed;
    p.gravity = gravity; p.damage = damage; p.trail.visible = true;
    p.mesh.position.set(ox, oy, oz); p.mesh.lookAt(ox + dx, oy + dy, oz + dz); p.mesh.visible = true;
    if (net?.isInMatch()) net.sendProjectileFire(isBolt ? 'crossbow' : 'bow', { x: ox, y: oy, z: oz }, { x: p.vel.x, y: p.vel.y, z: p.vel.z }, charge);
    return p;
  }

  function startPrimary() {
    if (!combatEnabled || activeSlot < 0 || !isSlotOwned(activeSlot) || player.isStunned?.()) return;
    audio?.unlock();
    if (activeSlot === 0) {
      if (attackCooldown > 0 || parryTimer > 0) return;
      attackCooldown = 0.42; swingAnimDuration = 0.34; swingAnimTimer = 0.34; swingParity = 1 - swingParity;
      pendingMelee = { timer: 0.08, range: 2.9, halfAngle: 0.62, damage: 35, kbH: 3.5, kbY: 0.4, isSpear: false };
      audio?.playSwordSlash ? audio.playSwordSlash(swingParity) : audio?.playSwordWhoosh(false);
    } else if (activeSlot === 1) {
      if (attackCooldown > 0) return;
      attackCooldown = 0.62; swingAnimDuration = 0.42; swingAnimTimer = 0.42;
      pendingMelee = { timer: 0.09, range: 4.6, halfAngle: 0.28, damage: 30, kbH: 16.5, kbY: 2.6, isSpear: true };
      audio?.playSpearThrust ? audio.playSpearThrust() : audio?.playSwordWhoosh(true);
    } else if (activeSlot === 2) {
      if (attackCooldown > 0 || bowDrawing) return;
      bowDrawing = true; bowCharge = 0; audio?.playBowDraw();
    } else if (activeSlot === 3) {
      if (!crossbowLoaded || attackCooldown > 0) return;
      crossbowLoaded = false; crossbowReloadTimer = CROSSBOW_RELOAD_TIME; reloadTickStage = 0;
      attackCooldown = 0.25; swingAnimDuration = 0.22; swingAnimTimer = 0.22;
      fireProjectile(true, 78, CROSSBOW_GRAVITY, 75, 1);
      audio?.playCrossbowFire(); player.addShake?.(0.24, 0.15);
    }
  }
  function releasePrimary() {
    if (!combatEnabled || activeSlot !== 2 || !isSlotOwned(2) || !bowDrawing) return;
    const c = Math.max(0, Math.min(1, bowCharge));
    bowDrawing = false; bowCharge = 0; player.setFovOffset?.(0);
    if (c < BOW_MIN_CHARGE) {
      audio?.playBowCancel?.(); ui?.showCombatBanner?.('Yayı en az %40 ger!', false); return;
    }
    attackCooldown = 0.28;
    fireProjectile(false, 18 + 26 * c, BOW_GRAVITY, Math.round(20 + 35 * c), c);
    audio?.playArrowRelease(c); player.addShake?.(0.08 + 0.06 * c, 0.09);
  }
  function triggerSecondary() {
    if (!combatEnabled || activeSlot < 0 || !isSlotOwned(activeSlot) || player.isStunned?.()) return;
    audio?.unlock();
    if (activeSlot === 0 && parryCooldown <= 0 && parryTimer <= 0) {
      parryTimer = PARRY_WINDOW; parryCooldown = PARRY_COOLDOWN; pendingMelee = null;
      audio?.playParryRaise ? audio.playParryRaise() : audio?.playSwordWhoosh(false);
      net?.sendParryStart();
    }
  }
  function onParrySuccess(clashPoint) {
    parryCooldown = 0.12; spawnSparks(clashPoint, 18, false); audio?.playParry(); player.addShake?.(0.36, 0.22);
    ui?.flashHitmarker?.(true); ui?.showCombatBanner?.('PARRY! (600ms Sersemletme)', true);
  }
  function executeMelee(m) {
    const ray = player.getAimRay();
    const hit = checkMeleeHit(ray.origin, ray.forward, m.range, m.halfAngle, arena, getTargets());
    if (!hit) return;
    if (hit.type === 'dummy') {
      if (hit.dummy.isRemote) {
        net.sendMelee(hit.dummy.id, m.isSpear ? 'spear' : 'sword', hit.point, ray.forward);
        spawnSparks(hit.point, 7, false); m.isSpear ? audio?.playSpearHit?.() : audio?.playMetalClang(0.8);
      } else {
        const fLen = Math.hypot(ray.forward.x, ray.forward.z) || 1;
        const killed = arena.damageDummy(hit.dummy, m.damage, { x: (ray.forward.x / fLen) * m.kbH, y: m.kbY, z: (ray.forward.z / fLen) * m.kbH });
        m.isSpear ? (audio?.playSpearHit ? audio.playSpearHit() : audio?.playWoodHit(1.2)) : audio?.playWoodHit(1.0);
        audio?.playHitMarker(); spawnSparks(hit.point, m.isSpear ? 10 : 7, true);
        player.addShake?.(m.isSpear ? 0.22 : 0.14, m.isSpear ? 0.14 : 0.1);
        ui?.flashHitmarker?.(false); popDmg(hit.point, m.damage); if (killed) ui?.showCombatBanner?.('Kukla Devrildi!', false);
      }
    } else if (hit.type === 'wood') { audio?.playWoodHit(0.8); spawnSparks(hit.point, 5, true); }
    else { audio?.playMetalClang(0.6); spawnSparks(hit.point, 7, false); }
  }

  function stepBallistics(pool, fdt) {
    const targets = getTargets();
    for (let i = 0; i < pool.length; i++) {
      const p = pool[i]; if (!p.active) continue;
      if (p.stuck) {
        p.stuckTimer -= fdt;
        if (p.stuckTimer <= 0 || (p.stuckDummy && !p.stuckDummy.alive)) { p.active = false; p.mesh.visible = false; p.stuckDummy = null; continue; }
        if (p.stuckDummy) p.mesh.position.set(p.stuckDummy.position.x + p.localOffset.x, p.stuckDummy.position.y + p.localOffset.y, p.stuckDummy.position.z + p.localOffset.z);
        continue;
      }
      const prev = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
      p.vel.y -= p.gravity * fdt;
      const next = { x: prev.x + p.vel.x * fdt, y: prev.y + p.vel.y * fdt, z: prev.z + p.vel.z * fdt };
      const hit = raycastSegmentWorld(prev, next, arena, targets);
      if (hit) {
        const vLen = Math.hypot(p.vel.x, p.vel.y, p.vel.z) || 1, emb = p.isBolt ? 0.05 : 0.12;
        const sx = hit.point.x - (p.vel.x / vLen) * emb, sy = hit.point.y - (p.vel.y / vLen) * emb, sz = hit.point.z - (p.vel.z / vLen) * emb;
        p.stuck = true; p.stuckTimer = STUCK_LIFETIME; p.trail.visible = false;
        p.pos.x = sx; p.pos.y = sy; p.pos.z = sz; p.mesh.position.set(sx, sy, sz); p.mesh.lookAt(sx + p.vel.x, sy + p.vel.y, sz + p.vel.z);
        if (hit.type === 'dummy' && !p.visualOnly) {
          if (hit.dummy.isRemote) {
            net.sendProjectileHit(hit.dummy.id, p.isBolt ? 'crossbow' : 'bow', p.charge, hit.point, { x: p.vel.x / vLen, y: p.vel.y / vLen, z: p.vel.z / vLen });
            spawnSparks(hit.point, 8, false);
          } else {
            p.stuckDummy = hit.dummy; p.localOffset.x = sx - hit.dummy.position.x; p.localOffset.y = sy - hit.dummy.position.y; p.localOffset.z = sz - hit.dummy.position.z;
            const kbM = p.isBolt ? 6.5 : 3.2;
            const killed = arena.damageDummy(hit.dummy, p.damage, { x: (p.vel.x / vLen) * kbM, y: 0.4, z: (p.vel.z / vLen) * kbM });
            audio?.playWoodHit(p.isBolt ? 1.3 : 1.0); audio?.playHitMarker(); spawnSparks(hit.point, p.isBolt ? 12 : 8, true);
            ui?.flashHitmarker?.(false); popDmg(hit.point, p.damage); if (killed) ui?.showCombatBanner?.('Kukla Devrildi!', false);
          }
        } else if (hit.type === 'wood') { audio?.playWoodHit(0.9); spawnSparks(hit.point, 5, true); }
        else { audio?.playMetalClang(0.55); spawnSparks(hit.point, 8, false); }
        continue;
      }
      p.pos.x = next.x; p.pos.y = next.y; p.pos.z = next.z;
      p.mesh.position.set(next.x, next.y, next.z); p.mesh.lookAt(next.x + p.vel.x, next.y + p.vel.y, next.z + p.vel.z);
      if (next.y < arena.killY - 10 || Math.hypot(next.x, next.z) > 120) { p.active = false; p.mesh.visible = false; }
    }
  }

  function update(dt) {
    attackCooldown = Math.max(0, attackCooldown - dt); swingAnimTimer = Math.max(0, swingAnimTimer - dt);
    parryTimer = Math.max(0, parryTimer - dt); parryCooldown = Math.max(0, parryCooldown - dt);
    equipAnim = Math.max(0, equipAnim - dt);
    if (pendingMelee && (pendingMelee.timer -= dt) <= 0) { const m = pendingMelee; pendingMelee = null; executeMelee(m); }
    if (combatEnabled && activeSlot === 2 && bowDrawing) { bowCharge = Math.min(1, bowCharge + dt / BOW_MAX_DRAW); player.setFovOffset?.(-6 * bowCharge); }
    if (combatEnabled && activeSlot === 3 && !crossbowLoaded) {
      player.setSpeedMultiplier?.(0.6); crossbowReloadTimer = Math.max(0, crossbowReloadTimer - dt);
      if (reloadTickStage === 0 && crossbowReloadTimer <= 2.0) { reloadTickStage = 1; audio?.playCrossbowReloadTick(false); }
      else if (reloadTickStage === 1 && crossbowReloadTimer <= 1.2) { reloadTickStage = 2; audio?.playCrossbowReloadTick(false); }
      else if (reloadTickStage === 2 && crossbowReloadTimer <= 0.5) { reloadTickStage = 3; audio?.playCrossbowReloadTick(false); }
      if (crossbowReloadTimer <= 0) { crossbowLoaded = true; player.setSpeedMultiplier?.(1.0); audio?.playCrossbowReloadTick(true); }
    } else player.setSpeedMultiplier?.(1.0);

    ballisticAccum += Math.min(dt, 0.1);
    while (ballisticAccum >= BALLISTIC_FIXED_DT) { stepBallistics(arrowPool, BALLISTIC_FIXED_DT); stepBallistics(boltPool, BALLISTIC_FIXED_DT); ballisticAccum -= BALLISTIC_FIXED_DT; }
    for (let i = 0; i < sparkPool.length; i++) {
      const s = sparkPool[i]; if (!s.active) continue;
      if ((s.life -= dt) <= 0) { s.active = false; s.mesh.visible = false; continue; }
      s.vel.y -= 14.0 * dt; s.pos.x += s.vel.x * dt; s.pos.y += s.vel.y * dt; s.pos.z += s.vel.z * dt;
      s.mesh.position.set(s.pos.x, s.pos.y, s.pos.z); const k = Math.max(0.05, s.life / s.maxLife);
      s.mesh.scale.set(k, k, k); s.mesh.lookAt(s.pos.x + s.vel.x, s.pos.y + s.vel.y, s.pos.z + s.vel.z);
    }

    const spd = Math.hypot(player.state.velocity.x, player.state.velocity.z);
    swayPhase += dt * (spd > 0.5 ? 7.5 : 1.6);
    const sx = Math.sin(swayPhase) * (spd > 0.5 ? 0.014 : 0.004), sy = Math.cos(swayPhase * 2) * (spd > 0.5 ? 0.01 : 0.003);
    const dip = (equipAnim / 0.22) * -0.22;
    const sw = swingAnimTimer > 0 ? 1 - swingAnimTimer / swingAnimDuration : 0, arc = Math.sin(sw * Math.PI);
    swordTrail.visible = false; spearTrail.visible = false;
    if (activeSlot === 0) {
      if (parryTimer > 0) { swordVm.position.set(0.04 + sx, -0.08 + sy + dip, -0.52); swordVm.rotation.set(0.25, 0.25, 1.15); }
      else if (swingAnimTimer > 0) {
        const activeTrail = sw > 0.14 && sw < 0.72;
        swordTrail.visible = activeTrail;
        if (activeTrail) mats.slashTrail.opacity = Math.sin(((sw - 0.14) / 0.58) * Math.PI) * 0.78;
        if (swingParity === 0) {
          swordVm.position.set(0.36 - arc * 0.62, -0.2 + arc * 0.08 + dip, -0.58 - arc * 0.12);
          swordVm.rotation.set(-0.35 - arc * 0.55, 0.42 + arc * 1.15, 0.35 + arc * 1.15);
          swordTrail.position.set(0.02 - (sw - 0.4) * 0.35, -0.06, -0.02); swordTrail.rotation.set(0, 0, -0.18 + (sw - 0.4) * 0.7);
        } else {
          swordVm.position.set(0.32 - arc * 0.18, 0.04 - arc * 0.44 + dip, -0.56 - arc * 0.14);
          swordVm.rotation.set(0.22 - arc * 1.55, 0.18, 0.08);
          swordTrail.position.set(0.14, 0.06 - (sw - 0.4) * 0.45, -0.02); swordTrail.rotation.set(0, 0, 1.38);
        }
      } else { swordVm.position.set(0.36 + sx, -0.3 + sy + dip, -0.56); swordVm.rotation.set(-0.22, 0.18, 0.12); }
    } else if (activeSlot === 1) {
      const thrust = swingAnimTimer > 0 ? Math.sin(sw * Math.PI) : 0;
      spearVm.position.set(0.28 - thrust * 0.05 + sx, -0.25 + thrust * 0.04 + sy + dip, -0.44 - thrust * 0.34);
      spearVm.rotation.set(0.05 - thrust * 0.03, 0.08 - thrust * 0.04, -0.08);
      if (swingAnimTimer > 0 && sw > 0.1 && sw < 0.78) { spearTrail.visible = true; mats.spearTrail.opacity = Math.sin(((sw - 0.1) / 0.68) * Math.PI) * 0.78; }
    } else if (activeSlot === 2) {
      const tremor = bowCharge > 0.85 ? Math.sin(swayPhase * 18) * 0.004 : 0;
      bowVm.position.set(0.28 - bowCharge * 0.12 + sx + tremor, -0.18 + sy + dip + tremor, -0.58);
      bowVm.rotation.set(0, 0.14 - bowCharge * 0.08, 0.12);
      nockedArrow.position.z = bowCharge * 0.26; bowStrTop.rotation.x = 0.25 + bowCharge * 0.5; bowStrBot.rotation.x = -0.25 - bowCharge * 0.5;
    } else if (activeSlot === 3) {
      const rel = !crossbowLoaded, rec = swingAnimTimer > 0 ? arc * 0.095 : 0;
      xbowVm.position.set(0.26 + sx, -0.24 - (rel ? 0.06 : 0) + sy + dip, -0.54 + rec);
      xbowVm.rotation.set(rel ? -0.24 : 0.02 + rec * 1.4, 0.06, 0);
      xbowBoltMesh.visible = crossbowLoaded; xbowCrank.rotation.x = rel ? crossbowReloadTimer * 9.0 : 0;
    }

    if (combatEnabled && activeSlot === 0 && parryTimer > 0) ui?.setWeaponMeter?.('PARRY', parryTimer / PARRY_WINDOW, 'parry');
    else if (combatEnabled && activeSlot === 2 && bowDrawing) {
      if (bowCharge < BOW_MIN_CHARGE) ui?.setWeaponMeter?.(`YAY GERİLİMİ %${Math.round(bowCharge * 100)} (Min %40)`, bowCharge, 'bow-low');
      else ui?.setWeaponMeter?.(`YAY HAZIR (${Math.round(20 + 35 * bowCharge)} Hasar)`, bowCharge, 'bow');
    }
    else if (combatEnabled && activeSlot === 3 && !crossbowLoaded) ui?.setWeaponMeter?.(`KURULUYOR ${crossbowReloadTimer.toFixed(1)}s`, 1 - crossbowReloadTimer / CROSSBOW_RELOAD_TIME, 'reload');
    else ui?.setWeaponMeter?.('', 0, 'hidden');
  }

  const inputOk = () => (player.isActiveInput ? player.isActiveInput() : player.isLocked()) && combatEnabled;
  const onKeyDown = (e) => {
    if (!inputOk()) return;
    if (e.code === 'Digit1') selectWeapon(0); else if (e.code === 'Digit2') selectWeapon(1); else if (e.code === 'Digit3') selectWeapon(2); else if (e.code === 'Digit4') selectWeapon(3);
    else if (player.isBotTestMode?.() && !e.repeat) { if (e.code === 'KeyF') startPrimary(); else if (e.code === 'KeyG') triggerSecondary(); }
  };
  const onKeyUp = (e) => { if (player.isBotTestMode?.() && e.code === 'KeyF') releasePrimary(); };
  const onWheel = (e) => { if (!inputOk()) return; const now = performance.now(); if (now - lastWheelTime < 90) return; lastWheelTime = now; cycleWeapon(e.deltaY > 0 ? 1 : -1); };
  const onMouseDown = (e) => { if (inputOk() && (player.isLocked() || e.target?.tagName === 'CANVAS')) { if (e.button === 0) startPrimary(); else if (e.button === 2) triggerSecondary(); } };
  const onMouseUp = (e) => { if (e.button === 0) releasePrimary(); };
  const onContextMenu = (e) => e.preventDefault();
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp); window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('mousedown', onMouseDown); window.addEventListener('mouseup', onMouseUp); window.addEventListener('contextmenu', onContextMenu);
  }
  ui?.setOwnedWeapons?.(getOwnedSlots()); applyVis();
  return {
    names: WEAPON_NAMES, update, selectWeapon, setWeaponMode, setCombatEnabled, spawnVisualProjectile, spawnSparks,
    grantWeapon, resetInventory, getOwnedSlots,
    setNetworkBridge: (n) => { net = n; }, startPrimary, releasePrimary, triggerSecondary,
    isParrying: () => combatEnabled && activeSlot === 0 && isSlotOwned(0) && parryTimer > 0, onParrySuccess,
    getState: () => ({ activeSlot, bowDrawing, bowCharge, parryTimer, swinging: swingAnimTimer > 0, crossbowLoaded, crossbowReloadTimer }),
    getPoolStats: () => ({ activeArrows: arrowPool.filter((p) => p.active).length, stuckArrows: arrowPool.filter((p) => p.active && p.stuck).length, activeBolts: boltPool.filter((p) => p.active).length, stuckBolts: boltPool.filter((p) => p.active && p.stuck).length, activeSparks: sparkPool.filter((s) => s.active).length }),
    dispose: () => { if (typeof window !== 'undefined') { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('wheel', onWheel); window.removeEventListener('mousedown', onMouseDown); window.removeEventListener('mouseup', onMouseUp); window.removeEventListener('contextmenu', onContextMenu); } },
  };
}
