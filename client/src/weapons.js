import * as THREE from 'three';
import { checkMeleeHit } from './physics.js';
import { createBallistics } from './ballistics.js';
import { isNearTorch } from './props.js';

const WEAPON_NAMES = ['Kılıç', 'Mızrak', 'Yay', 'Arbalet', 'Majör Sopası'];
const MODE_SLOTS = { ALL: [0, 1, 2, 3], MELEE_ONLY: [0, 1], RANGED_ONLY: [2, 3] };
const BOW_MAX_DRAW = 0.95, BOW_MIN_CHARGE = 0.4;
const CROSSBOW_RELOAD_TIME = 2.5;
const PARRY_WINDOW = 0.28, PERFECT_PARRY = 0.13, PARRY_COOLDOWN = 0.42, PARRY_STAMINA = 20;
const JAVELIN_CHARGE_TIME = 0.65, JAVELIN_COOLDOWN = 9.0, TAUNT_COOLDOWN = 3.5;

export function createWeapons(scene, camera, arena, player, ui, audio, gadgets, showcase) {
  const vmRoot = new THREE.Group(); camera.add(vmRoot);
  const mkMat = (c, r = 0.5, m = 0.5, ex = {}) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    steel: mkMat(0xe6f0fa, 0.2, 0.88), darkIron: mkMat(0x525d6b, 0.4, 0.75),
    gold: mkMat(0xffc940, 0.26, 0.85, { emissive: 0x6b4500, emissiveIntensity: 0.18 }), wood: mkMat(0xb86d32, 0.85, 0.05),
    darkWood: mkMat(0x78431e, 0.88, 0.05), leather: mkMat(0x543622, 0.92, 0.02),
    string: mkMat(0xfff6e5, 0.82, 0.0), feather: mkMat(0xff3b3b, 0.78, 0.0),
    flame: mkMat(0xff8c1a, 0.2, 0.0, { emissive: 0xff4500, emissiveIntensity: 1.8 }),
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

  // Turkish Officer Saber (Türk Subay Kılıcı)
  const swordVm = new THREE.Group(); vmRoot.add(swordVm);
  part(swordVm, cyl(0.024, 0.026, 0.21, 6), mats.leather, 0, -0.11, 0); part(swordVm, box(0.068, 0.055, 0.068), mats.gold, 0, -0.225, 0);
  part(swordVm, box(0.032, 0.14, 0.032), mats.feather, -0.02, -0.31, 0.02, 0.15, 0, 0.12); part(swordVm, box(0.022, 0.04, 0.022), mats.gold, -0.015, -0.25, 0.01);
  part(swordVm, box(0.24, 0.032, 0.055), mats.gold, 0, 0.01, 0); part(swordVm, box(0.022, 0.22, 0.03), mats.gold, 0.095, -0.09, 0.02, 0, 0, -0.12);
  part(swordVm, box(0.095, 0.024, 0.03), mats.gold, 0.05, -0.2, 0.01);
  part(swordVm, box(0.056, 0.25, 0.018), mats.steel, 0.0, 0.14, 0, 0, 0, -0.04); part(swordVm, box(0.052, 0.28, 0.016), mats.steel, 0.028, 0.39, 0, 0, 0, -0.15);
  part(swordVm, box(0.044, 0.24, 0.014), mats.steel, 0.088, 0.62, 0, 0, 0, -0.28); part(swordVm, cone(0.028, 0.17, 4), mats.steel, 0.15, 0.79, 0, 0, Math.PI * 0.25, -0.38);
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
  const nockedFlame = part(nockedArrow, cone(0.055, 0.16, 5), mats.flame, 0, 0, -0.48, -Math.PI * 0.5, 0, 0);
  nockedFlame.visible = false;

  const xbowVm = new THREE.Group(); vmRoot.add(xbowVm);
  part(xbowVm, box(0.075, 0.085, 0.58), mats.darkWood, 0, -0.02, 0.04); part(xbowVm, box(0.055, 0.04, 0.16), mats.wood, 0, -0.08, 0.22, -0.35, 0, 0);
  part(xbowVm, box(0.54, 0.032, 0.05), mats.darkIron, 0, 0.01, -0.22); part(xbowVm, box(0.14, 0.02, 0.1), mats.darkIron, 0, 0.0, -0.29);
  part(xbowVm, box(0.48, 0.008, 0.008), mats.string, 0, 0.03, -0.14);
  const xbowBoltMesh = new THREE.Group(); xbowVm.add(xbowBoltMesh);
  part(xbowBoltMesh, cyl(0.012, 0.012, 0.42, 5), mats.darkIron, 0, 0.04, -0.16, Math.PI * 0.5, 0, 0);
  part(xbowBoltMesh, cone(0.026, 0.09, 4), mats.steel, 0, 0.04, -0.4, -Math.PI * 0.5, 0, 0);
  const xbowCrank = new THREE.Group(); xbowCrank.position.set(0.07, -0.01, 0.14); xbowVm.add(xbowCrank);
  part(xbowCrank, box(0.03, 0.03, 0.08), mats.steel, 0.015, 0, 0); part(xbowCrank, box(0.02, 0.11, 0.022), mats.gold, 0.035, 0.045, 0.03);
  // 5th weapon: Majör Sopası (single-use gleaming chrome baseball bat)
  const batVm = new THREE.Group(); vmRoot.add(batVm);
  part(batVm, cyl(0.025, 0.032, 0.28, 7), mats.feather, 0, -0.06, 0); part(batVm, cyl(0.038, 0.038, 0.04, 7), mats.gold, 0, -0.21, 0);
  part(batVm, cyl(0.042, 0.028, 0.26, 8), mats.steel, 0, 0.2, 0); part(batVm, cyl(0.062, 0.042, 0.44, 9), mats.steel, 0, 0.54, 0);
  part(batVm, cyl(0.064, 0.062, 0.045, 9), mats.gold, 0, 0.42, 0); part(batVm, cyl(0.064, 0.062, 0.06, 9), mats.gold, 0, 0.78, 0);
  const viewmodels = [swordVm, spearVm, bowVm, xbowVm, batVm];

  let net = null, allowedSlots = MODE_SLOTS.ALL, combatEnabled = true, flagLocked = false;
  const baseOwnedSlots = new Set(), projVec = new THREE.Vector3();
  const popDmg = (pt, dmg, crit = false) => {
    if (!pt || !ui?.spawnDamageNumber) return;
    projVec.set(pt.x, pt.y + 0.35, pt.z).project(camera);
    if (projVec.z >= -1 && projVec.z <= 1) ui.spawnDamageNumber((projVec.x * 0.5 + 0.5) * window.innerWidth, (-projVec.y * 0.5 + 0.5) * window.innerHeight, dmg, crit || dmg >= 55 ? 'crit' : 'normal');
  };

  let activeSlot = -1, attackCooldown = 0, swingAnimTimer = 0, swingAnimDuration = 0.34, swingParity = 0;
  let equipAnim = 0, pendingMelee = null, parryTimer = 0, parryElapsed = 0, parryCooldown = 0;
  let bowDrawing = false, bowCharge = 0, bowFlaming = false;
  let javelinCharging = false, javelinCharge = 0, javelinCooldown = 0, javelinSeq = 0;
  let crossbowLoaded = true, crossbowReloadTimer = 0, reloadTickStage = 0, lastWheelTime = 0, swayPhase = 0;
  let tauntTimer = 0, tauntCooldown = 0;

  const getTargets = () => (net?.isInMatch() ? net.getRemoteHitboxes() : arena.dummies);
  const getParryState = () => ({ active: combatEnabled && activeSlot === 0 && parryTimer > 0, perfect: parryElapsed <= PERFECT_PARRY });
  const recoverJavelin = () => {
    if (javelinCooldown > 0) {
      javelinCooldown = 0; ui?.setSpearCooldown?.(0);
      ui?.showCombatBanner?.('🔱 Mızrak Geri Alındı!', false);
      applyVis();
    }
  };
  const ballistics = createBallistics(scene, camera, arena, player, gadgets, showcase, ui, audio, mats, getTargets, () => net, popDmg, getParryState, recoverJavelin);

  const isSlotOwned = (idx) => idx === 4 ? baseOwnedSlots.has(4) : (allowedSlots.includes(idx) && baseOwnedSlots.has(idx) && !(idx === 1 && javelinCooldown > 0));
  const getOwnedSlots = () => [0, 1, 2, 3, 4].filter(isSlotOwned);
  const cancelActions = () => {
    bowDrawing = false; bowCharge = 0; bowFlaming = false; nockedFlame.visible = false;
    javelinCharging = false; javelinCharge = 0; pendingMelee = null; parryTimer = 0; parryElapsed = 0; swingAnimTimer = 0;
    player.setFovOffset?.(0); player.setSpeedMultiplier?.(1.0);
  };
  const applyVis = () => {
    const show = combatEnabled && activeSlot >= 0;
    vmRoot.visible = show;
    for (let i = 0; i < 5; i++) viewmodels[i].visible = show && i === activeSlot;
    swordTrail.visible = false; spearTrail.visible = false;
    ui?.setActiveWeapon?.(activeSlot);
  };
  function selectWeapon(idx) {
    if (flagLocked && idx !== 0) { ui?.showCombatBanner?.('Bayrak taşırken sadece kılıç!', false); return; }
    if (!isSlotOwned(idx) || idx === activeSlot) return;
    activeSlot = idx; cancelActions(); equipAnim = 0.22; if (combatEnabled) audio?.playWeaponEquip?.(idx); applyVis();
  }
  const cycleWeapon = (dir) => { const owned = getOwnedSlots(); if (!owned.length) return; selectWeapon(owned[(owned.indexOf(activeSlot) + dir + owned.length) % owned.length]); };
  function grantWeapon(slot, autoEquip = true) {
    if (slot < 0 || slot > 4) return;
    baseOwnedSlots.add(slot);
    if (autoEquip && !flagLocked && (slot === 4 || (activeSlot === -1 && allowedSlots.includes(slot)))) { activeSlot = slot; equipAnim = 0.22; audio?.playWeaponEquip?.(slot); }
    ui?.setOwnedWeapons?.(getOwnedSlots()); applyVis();
  }
  function consumeMajorBat() {
    baseOwnedSlots.delete(4);
    if (activeSlot === 4) { activeSlot = getOwnedSlots()[0] ?? -1; equipAnim = 0.16; }
    ui?.setOwnedWeapons?.(getOwnedSlots()); applyVis();
  }
  function resetInventory(grantSword = false) {
    baseOwnedSlots.clear(); cancelActions(); ballistics.clearAll();
    crossbowLoaded = true; crossbowReloadTimer = 0; reloadTickStage = 0; javelinCooldown = 0; ui?.setSpearCooldown?.(0);
    if (grantSword && allowedSlots.includes(0)) { baseOwnedSlots.add(0); activeSlot = 0; equipAnim = 0.16; }
    else activeSlot = -1;
    ui?.setOwnedWeapons?.(getOwnedSlots()); applyVis();
  }
  function setFlagLocked(locked) {
    flagLocked = Boolean(locked);
    if (flagLocked) { baseOwnedSlots.add(0); activeSlot = 0; cancelActions(); applyVis(); ui?.setOwnedWeapons?.(getOwnedSlots()); }
  }
  function setWeaponMode(modeKey) {
    allowedSlots = MODE_SLOTS[modeKey] || MODE_SLOTS.ALL; ui?.setAllowedWeapons?.(allowedSlots);
    if (activeSlot !== -1 && !isSlotOwned(activeSlot)) { cancelActions(); activeSlot = getOwnedSlots()[0] ?? -1; }
    ui?.setOwnedWeapons?.(getOwnedSlots()); applyVis();
  }
  function setCombatEnabled(enabled) { combatEnabled = Boolean(enabled); if (!combatEnabled) cancelActions(); applyVis(); }

  function launchProj(kind, speed, damage, charge = 0, flaming = false, javelinId = null) {
    const { origin, forward } = player.getAimRay();
    const rx = -forward.z, rz = forward.x, rLen = Math.hypot(rx, rz) || 1;
    const ox = origin.x + (rx / rLen) * 0.08, oy = origin.y - 0.05, oz = origin.z + (rz / rLen) * 0.08;
    let dx = origin.x + forward.x * 24 - ox, dy = origin.y + forward.y * 24 - oy, dz = origin.z + forward.z * 24 - oz;
    const dLen = Math.hypot(dx, dy, dz) || 1; dx /= dLen; dy /= dLen; dz /= dLen;
    const vel = { x: dx * speed, y: dy * speed, z: dz * speed };
    ballistics.spawnProjectile({ kind, origin: { x: ox, y: oy, z: oz }, vel, damage, charge, flaming, javelinId, ownerId: net?.getSelfId?.() });
    if (net?.isInMatch()) net.sendProjectileFire(kind, { x: ox, y: oy, z: oz }, vel, charge, flaming, javelinId);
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
      if (attackCooldown > 0 || javelinCharging) return;
      attackCooldown = 0.62; swingAnimDuration = 0.42; swingAnimTimer = 0.42;
      pendingMelee = { timer: 0.09, range: 4.6, halfAngle: 0.28, damage: 30, kbH: 16.5, kbY: 2.6, isSpear: true };
      audio?.playSpearThrust ? audio.playSpearThrust() : audio?.playSwordWhoosh(true);
    } else if (activeSlot === 2) {
      if (attackCooldown > 0 || bowDrawing) return;
      bowDrawing = true; bowCharge = 0; bowFlaming = false; nockedFlame.visible = false; audio?.playBowDraw();
    } else if (activeSlot === 4) {
      if (attackCooldown > 0) return;
      attackCooldown = 0.55; swingAnimDuration = 0.42; swingAnimTimer = 0.42;
      pendingMelee = { timer: 0.1, range: 3.4, halfAngle: 0.72, damage: 15, kbH: 38.0, kbY: 17.5, isBat: true };
      audio?.playSwordWhoosh(true);
    } else if (activeSlot === 3) {
      if (!crossbowLoaded || attackCooldown > 0) return;
      crossbowLoaded = false; crossbowReloadTimer = CROSSBOW_RELOAD_TIME; reloadTickStage = 0;
      attackCooldown = 0.25; swingAnimDuration = 0.22; swingAnimTimer = 0.22;
      launchProj('crossbow', 78, 50, 1, false);
      audio?.playCrossbowFire(); player.addShake?.(0.24, 0.15);
    }
  }
  function releasePrimary() {
    if (!combatEnabled || activeSlot !== 2 || !isSlotOwned(2) || !bowDrawing) return;
    const c = Math.max(0, Math.min(1, bowCharge)), fl = bowFlaming;
    bowDrawing = false; bowCharge = 0; bowFlaming = false; nockedFlame.visible = false; player.setFovOffset?.(0);
    if (c < BOW_MIN_CHARGE) { audio?.playBowCancel?.(); ui?.showCombatBanner?.('Yayı en az %40 ger!', false); return; }
    attackCooldown = 0.28;
    launchProj('bow', 18 + 26 * c, Math.round(20 + 35 * c), c, fl);
    audio?.playArrowRelease(c); player.addShake?.(0.08 + 0.06 * c, 0.09);
  }
  function triggerSecondary() {
    if (!combatEnabled || activeSlot < 0 || !isSlotOwned(activeSlot) || player.isStunned?.()) return;
    audio?.unlock();
    if (activeSlot === 0 && parryCooldown <= 0 && parryTimer <= 0) {
      if (player.consumeStamina && !player.consumeStamina(PARRY_STAMINA)) { ui?.showCombatBanner?.('Yetersiz Stamina!', false); return; }
      parryTimer = PARRY_WINDOW; parryElapsed = 0; parryCooldown = PARRY_COOLDOWN; pendingMelee = null;
      audio?.playParryRaise ? audio.playParryRaise() : audio?.playSwordWhoosh(false);
      net?.sendParryStart();
    } else if (activeSlot === 1 && javelinCooldown <= 0 && !javelinCharging) {
      javelinCharging = true; javelinCharge = 0; pendingMelee = null;
    }
  }
  function releaseSecondary() {
    if (!combatEnabled || activeSlot !== 1 || !javelinCharging) return;
    const c = Math.max(0, Math.min(1, javelinCharge));
    javelinCharging = false; javelinCharge = 0; player.setFovOffset?.(0);
    if (c < 0.2) return;
    const jid = `jv_${Date.now()}_${++javelinSeq}`;
    launchProj('javelin', 28 + 18 * c, 90, c, false, jid);
    javelinCooldown = JAVELIN_COOLDOWN; ui?.setSpearCooldown?.(javelinCooldown);
    audio?.playJavelinThrow?.(); player.addShake?.(0.22, 0.14);
    if (baseOwnedSlots.has(0)) { activeSlot = 0; equipAnim = 0.18; } else activeSlot = -1;
    ui?.setOwnedWeapons?.(getOwnedSlots()); applyVis();
  }
  function triggerTaunt() {
    if (!combatEnabled || tauntCooldown > 0 || player.isSpectator?.()) return;
    audio?.unlock(); tauntCooldown = TAUNT_COOLDOWN; tauntTimer = 1.1;
    audio?.playWarHorn?.(); player.addShake?.(0.18, 0.25);
    ui?.showCombatBanner?.('📯 SAVAŞ BORAZANI!', true);
    net?.sendTaunt?.();
  }
  function onParrySuccess(clashPoint) {
    parryCooldown = 0.12; ballistics.spawnSparks(clashPoint, 18, false); audio?.playParry(); player.addShake?.(0.36, 0.22);
    ui?.flashHitmarker?.(true); ui?.showCombatBanner?.('PARRY! (600ms Sersemletme)', true);
  }
  function executeMelee(m) {
    const ray = player.getAimRay();
    const pvEnd = { x: ray.origin.x + ray.forward.x * m.range, y: ray.origin.y + ray.forward.y * m.range, z: ray.origin.z + ray.forward.z * m.range };
    const pvHit = gadgets?.raycastPavises?.(ray.origin, pvEnd);
    const hit = checkMeleeHit(ray.origin, ray.forward, m.range, m.halfAngle, arena, getTargets());
    if (pvHit && (!hit || (hit.type === 'dummy' && pvHit.t * m.range <= (hit.distance ?? 99)))) {
      if (net?.isInMatch()) net.sendPaviseHit(pvHit.pavise.id, m.damage, m.isSpear ? 'spear' : 'sword');
      else gadgets.damagePaviseLocal(pvHit.pavise, m.damage, m.isSpear ? 'spear' : 'sword');
      ballistics.spawnSparks(pvHit.point, 7, true);
      return;
    }
    if (!hit) return;
    if (hit.type === 'dummy') {
      if (hit.dummy.isRemote) {
        if (m.isBat) {
          net.sendMelee(hit.dummy.id, 'major_bat', hit.point, ray.forward); audio?.playMajorBatClang?.(); ballistics.spawnSparks(hit.point, 20, false);
          player.addShake?.(0.36, 0.22); ui?.flashHitmarker?.(true); ui?.showCombatBanner?.('⚾ CLANG! HOME RUN!', true); consumeMajorBat();
        } else {
          net.sendMelee(hit.dummy.id, m.isSpear ? 'spear' : 'sword', hit.point, ray.forward);
          ballistics.spawnSparks(hit.point, 7, false); m.isSpear ? audio?.playSpearHit?.() : audio?.playMetalClang(0.8);
        }
      } else {
        const hs = !m.isBat && hit.point.y >= hit.dummy.position.y + 1.38, dmg = m.isBat ? 15 : hs ? Math.round(m.damage * 1.45) : m.damage;
        const fLen = Math.hypot(ray.forward.x, ray.forward.z) || 1, kb = { x: (ray.forward.x / fLen) * m.kbH, y: m.kbY, z: (ray.forward.z / fLen) * m.kbH };
        const killed = arena.damageDummy(hit.dummy, dmg, kb);
        if (m.isBat) {
          audio?.playMajorBatClang?.(); ballistics.spawnSparks(hit.point, 22, false); player.addShake?.(0.38, 0.24);
          ui?.flashHitmarker?.(true); popDmg(hit.point, dmg, true); ui?.showCombatBanner?.('⚾ CLANG! HOME RUN!', true); consumeMajorBat();
        } else {
          if (hs) audio?.playHeadshotDing?.(); else m.isSpear ? audio?.playSpearHit?.() : audio?.playWoodHit(1.0);
          audio?.playHitMarker(); ballistics.spawnSparks(hit.point, hs ? 12 : 7, !hs); player.addShake?.(m.isSpear ? 0.22 : 0.14, 0.12);
          ui?.flashHitmarker?.(hs); popDmg(hit.point, dmg, hs);
          if (killed) { showcase?.spawnRagdoll?.({ x: hit.dummy.position.x, y: hit.dummy.position.y, z: hit.dummy.position.z, yaw: 0, color: '#d99652', team: 'ffa', knockback: kb, headshot: hs }); ui?.showCombatBanner?.(hs ? '🔔 MİĞFERİ DELDİN!' : 'Kukla Devrildi!', hs); }
        }
      }
    } else if (hit.type === 'wood') { audio?.playWoodHit(0.8); ballistics.spawnSparks(hit.point, 5, true); }
    else { audio?.playMetalClang(0.6); ballistics.spawnSparks(hit.point, 7, false); }
  }

  function update(dt) {
    attackCooldown = Math.max(0, attackCooldown - dt); swingAnimTimer = Math.max(0, swingAnimTimer - dt);
    if (parryTimer > 0) { parryTimer = Math.max(0, parryTimer - dt); parryElapsed += dt; }
    parryCooldown = Math.max(0, parryCooldown - dt); equipAnim = Math.max(0, equipAnim - dt);
    tauntTimer = Math.max(0, tauntTimer - dt); tauntCooldown = Math.max(0, tauntCooldown - dt);
    if (javelinCooldown > 0) {
      javelinCooldown = Math.max(0, javelinCooldown - dt); ui?.setSpearCooldown?.(javelinCooldown);
      if (javelinCooldown === 0) { ui?.setOwnedWeapons?.(getOwnedSlots()); ui?.showCombatBanner?.('🔱 Mızrak Hazır!', false); }
    }
    if (pendingMelee && (pendingMelee.timer -= dt) <= 0) { const m = pendingMelee; pendingMelee = null; executeMelee(m); }
    if (combatEnabled && activeSlot === 2 && bowDrawing) {
      bowCharge = Math.min(1, bowCharge + dt / BOW_MAX_DRAW); player.setFovOffset?.(-6 * bowCharge);
      if (!bowFlaming) {
        const ray = player.getAimRay(), tip = { x: ray.origin.x + ray.forward.x * 0.95, y: ray.origin.y + ray.forward.y * 0.95, z: ray.origin.z + ray.forward.z * 0.95 };
        if (isNearTorch(tip, 2.5)) { bowFlaming = true; nockedFlame.visible = true; audio?.playFireIgnite?.(); ballistics.spawnSparks(tip, 12, false); }
      }
    }
    if (combatEnabled && activeSlot === 1 && javelinCharging) { javelinCharge = Math.min(1, javelinCharge + dt / JAVELIN_CHARGE_TIME); player.setFovOffset?.(-4 * javelinCharge); }
    if (combatEnabled && activeSlot === 3 && !crossbowLoaded) {
      player.setSpeedMultiplier?.(0.6); crossbowReloadTimer = Math.max(0, crossbowReloadTimer - dt);
      if (reloadTickStage === 0 && crossbowReloadTimer <= 2.0) { reloadTickStage = 1; audio?.playCrossbowReloadTick(false); }
      else if (reloadTickStage === 1 && crossbowReloadTimer <= 1.2) { reloadTickStage = 2; audio?.playCrossbowReloadTick(false); }
      else if (reloadTickStage === 2 && crossbowReloadTimer <= 0.5) { reloadTickStage = 3; audio?.playCrossbowReloadTick(false); }
      if (crossbowReloadTimer <= 0) { crossbowLoaded = true; player.setSpeedMultiplier?.(1.0); audio?.playCrossbowReloadTick(true); }
    } else player.setSpeedMultiplier?.(1.0);
    ballistics.update(dt);

    const spd = Math.hypot(player.state.velocity.x, player.state.velocity.z);
    swayPhase += dt * (spd > 0.5 ? 7.5 : 1.6);
    const sx = Math.sin(swayPhase) * (spd > 0.5 ? 0.014 : 0.004), sy = Math.cos(swayPhase * 2) * (spd > 0.5 ? 0.01 : 0.003);
    const dip = (equipAnim / 0.22) * -0.22, lift = tauntTimer > 0 ? Math.sin((tauntTimer / 1.1) * Math.PI) * 0.48 : 0;
    const sw = swingAnimTimer > 0 ? 1 - swingAnimTimer / swingAnimDuration : 0, arc = Math.sin(sw * Math.PI);
    swordTrail.visible = false; spearTrail.visible = false;
    if (activeSlot === 0) {
      if (parryTimer > 0) { swordVm.position.set(0.04 + sx, -0.08 + sy + dip, -0.52); swordVm.rotation.set(0.25, 0.25, 1.15); }
      else if (swingAnimTimer > 0) {
        const at = sw > 0.14 && sw < 0.72; swordTrail.visible = at; if (at) mats.slashTrail.opacity = Math.sin(((sw - 0.14) / 0.58) * Math.PI) * 0.78;
        if (swingParity === 0) { swordVm.position.set(0.36 - arc * 0.62, -0.2 + arc * 0.08 + dip, -0.58 - arc * 0.12); swordVm.rotation.set(-0.35 - arc * 0.55, 0.42 + arc * 1.15, 0.35 + arc * 1.15); swordTrail.position.set(0.02 - (sw - 0.4) * 0.35, -0.06, -0.02); swordTrail.rotation.set(0, 0, -0.18 + (sw - 0.4) * 0.7); }
        else { swordVm.position.set(0.32 - arc * 0.18, 0.04 - arc * 0.44 + dip, -0.56 - arc * 0.14); swordVm.rotation.set(0.22 - arc * 1.55, 0.18, 0.08); swordTrail.position.set(0.14, 0.06 - (sw - 0.4) * 0.45, -0.02); swordTrail.rotation.set(0, 0, 1.38); }
      } else { swordVm.position.set(0.36 + sx, -0.3 + sy + dip + lift, -0.56); swordVm.rotation.set(-0.22 + lift * 0.9, 0.18, 0.12 + lift * 0.4); }
    } else if (activeSlot === 1) {
      const thrust = swingAnimTimer > 0 ? Math.sin(sw * Math.PI) : 0, jc = javelinCharging ? javelinCharge : 0;
      spearVm.position.set(0.28 - thrust * 0.05 + sx, -0.25 + thrust * 0.04 + sy + dip + jc * 0.28 + lift, -0.44 - thrust * 0.34 + jc * 0.24);
      spearVm.rotation.set(0.05 - thrust * 0.03 + jc * 0.38 + lift * 0.8, 0.08, -0.08);
      if (swingAnimTimer > 0 && sw > 0.1 && sw < 0.78) { spearTrail.visible = true; mats.spearTrail.opacity = Math.sin(((sw - 0.1) / 0.68) * Math.PI) * 0.78; }
    } else if (activeSlot === 2) {
      const tremor = bowCharge > 0.85 ? Math.sin(swayPhase * 18) * 0.004 : 0;
      bowVm.position.set(0.28 - bowCharge * 0.12 + sx + tremor, -0.18 + sy + dip + tremor + lift, -0.58);
      bowVm.rotation.set(lift * 0.6, 0.14 - bowCharge * 0.08, 0.12);
      nockedArrow.position.z = bowCharge * 0.26; bowStrTop.rotation.x = 0.25 + bowCharge * 0.5; bowStrBot.rotation.x = -0.25 - bowCharge * 0.5;
    } else if (activeSlot === 4) {
      if (swingAnimTimer > 0) {
        const at = sw > 0.12 && sw < 0.72; swordTrail.visible = at; if (at) mats.slashTrail.opacity = Math.sin(((sw - 0.12) / 0.6) * Math.PI) * 0.85;
        batVm.position.set(0.42 - arc * 0.78, -0.22 + arc * 0.14 + dip, -0.52 - arc * 0.14);
        batVm.rotation.set(-0.3 - arc * 0.35, 0.35 + arc * 1.4, -0.25 + arc * 1.45);
        swordTrail.position.set(0.05 - (sw - 0.4) * 0.4, -0.02, -0.04); swordTrail.rotation.set(0, 0, -0.1 + (sw - 0.4) * 0.6);
      } else { batVm.position.set(0.38 + sx, -0.28 + sy + dip + lift, -0.5); batVm.rotation.set(-0.18 + lift * 0.8, 0.15, -0.35 + lift * 0.3); }
    } else if (activeSlot === 3) {
      const rel = !crossbowLoaded, rec = swingAnimTimer > 0 ? arc * 0.095 : 0;
      xbowVm.position.set(0.26 + sx, -0.24 - (rel ? 0.06 : 0) + sy + dip + lift, -0.54 + rec);
      xbowVm.rotation.set((rel ? -0.24 : 0.02 + rec * 1.4) + lift * 0.6, 0.06, 0);
      xbowBoltMesh.visible = crossbowLoaded; xbowCrank.rotation.x = rel ? crossbowReloadTimer * 9.0 : 0;
    }

    if (combatEnabled && activeSlot === 0 && parryTimer > 0) ui?.setWeaponMeter?.(parryElapsed <= PERFECT_PARRY ? '⚡ MÜKEMMEL PENCERE' : 'PARRY', parryTimer / PARRY_WINDOW, 'parry');
    else if (combatEnabled && activeSlot === 1 && javelinCharging) ui?.setWeaponMeter?.(`MIZRAK FIRLATMA %${Math.round(javelinCharge * 100)}`, javelinCharge, 'parry');
    else if (combatEnabled && activeSlot === 2 && bowDrawing) {
      if (bowFlaming) ui?.setWeaponMeter?.(`🔥 ALEVLI OK HAZIR (${Math.round(20 + 35 * bowCharge)})`, bowCharge, 'fire');
      else if (bowCharge < BOW_MIN_CHARGE) ui?.setWeaponMeter?.(`YAY GERİLİMİ %${Math.round(bowCharge * 100)} (Min %40)`, bowCharge, 'bow-low');
      else ui?.setWeaponMeter?.(`YAY HAZIR (${Math.round(20 + 35 * bowCharge)} Hasar)`, bowCharge, 'bow');
    } else if (combatEnabled && activeSlot === 3 && !crossbowLoaded) ui?.setWeaponMeter?.(`KURULUYOR ${crossbowReloadTimer.toFixed(1)}s`, 1 - crossbowReloadTimer / CROSSBOW_RELOAD_TIME, 'reload');
    else ui?.setWeaponMeter?.('', 0, 'hidden');
  }

  const inputOk = () => (player.isActiveInput ? player.isActiveInput() : player.isLocked()) && combatEnabled;
  const onKeyDown = (e) => {
    if (!inputOk()) return;
    if (e.code === 'Digit1') selectWeapon(0); else if (e.code === 'Digit2') selectWeapon(1); else if (e.code === 'Digit3') selectWeapon(2); else if (e.code === 'Digit4') selectWeapon(3); else if (e.code === 'Digit5') selectWeapon(4);
    else if (player.isBotTestMode?.() && !e.repeat) { if (e.code === 'KeyF') startPrimary(); else if (e.code === 'KeyG') triggerSecondary(); }
  };
  const onKeyUp = (e) => { if (player.isBotTestMode?.()) { if (e.code === 'KeyF') releasePrimary(); else if (e.code === 'KeyG') releaseSecondary(); } };
  const onWheel = (e) => { if (!inputOk()) return; const now = performance.now(); if (now - lastWheelTime < 90) return; lastWheelTime = now; cycleWeapon(e.deltaY > 0 ? 1 : -1); };
  const onMouseDown = (e) => { if (inputOk() && (player.isLocked() || e.target?.tagName === 'CANVAS')) { if (e.button === 0) startPrimary(); else if (e.button === 2) triggerSecondary(); } };
  const onMouseUp = (e) => { if (e.button === 0) releasePrimary(); else if (e.button === 2) releaseSecondary(); };
  const onContextMenu = (e) => e.preventDefault();
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp); window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('mousedown', onMouseDown); window.addEventListener('mouseup', onMouseUp); window.addEventListener('contextmenu', onContextMenu);
  }
  ui?.setOwnedWeapons?.(getOwnedSlots()); applyVis();
  return {
    names: WEAPON_NAMES, update, selectWeapon, setWeaponMode, setCombatEnabled, setFlagLocked,
    spawnVisualProjectile: (origin, vel, isBolt, kindOverride, flaming = false) => ballistics.spawnProjectile({ kind: kindOverride || (isBolt ? 'crossbow' : 'bow'), origin, vel, flaming, visualOnly: true }),
    spawnReflectedProjectile: (origin, vel, weapon, flaming = false) => ballistics.spawnProjectile({ kind: weapon || 'bow', origin, vel, damage: weapon === 'javelin' ? 90 : weapon === 'crossbow' ? 75 : 48, charge: 1, flaming, deflected: true, visualOnly: false }),
    spawnSparks: ballistics.spawnSparks, grantWeapon, consumeMajorBat, resetInventory, getOwnedSlots, onParrySuccess, triggerTaunt,
    onRemoteJavelinPicked: (d) => { if (d?.playerId === net?.getSelfId?.()) recoverJavelin(); },
    setNetworkBridge: (n) => { net = n; }, startPrimary, releasePrimary, triggerSecondary, releaseSecondary,
    isParrying: () => combatEnabled && activeSlot === 0 && isSlotOwned(0) && parryTimer > 0, getParryState,
    getState: () => ({ activeSlot, bowDrawing, bowCharge, bowFlaming, parryTimer, swinging: swingAnimTimer > 0, crossbowLoaded, crossbowReloadTimer, javelinCooldown }),
    getPoolStats: ballistics.getPoolStats,
    dispose: () => { if (typeof window !== 'undefined') { window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp); window.removeEventListener('wheel', onWheel); window.removeEventListener('mousedown', onMouseDown); window.removeEventListener('mouseup', onMouseUp); window.removeEventListener('contextmenu', onContextMenu); } },
  };
}
