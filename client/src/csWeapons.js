import * as THREE from 'three';
import { checkMeleeHit, raycastSegmentWorld } from './physics.js';
import { buildCsViewmodels } from './csWeaponModels.js';

// Slots: 0 Knife, 1 Pistol, 2 SMG, 3 Rifle (AK-47), 4 AWP, 5 HE, 6 Flash, 7 Smoke
const GUN_SPECS = {
  1: { key: 'pistol', name: 'Tabanca', mag: 12, reserve: 48, rof: 0.18, reload: 1.4, auto: false, body: 34, head: 85, shake: 0.16, spread: 0.006, moveSpread: 0.055, airSpread: 0.09, recoilSpread: 0.025 },
  2: { key: 'smg', name: 'SMG', mag: 30, reserve: 120, rof: 0.085, reload: 1.8, auto: true, body: 15, head: 20, shake: 0.1, spread: 0.014, moveSpread: 0.048, airSpread: 0.085, recoilSpread: 0.032 },
  3: { key: 'rifle', name: 'Tüfek (AK)', mag: 30, reserve: 90, rof: 0.105, reload: 2.2, auto: true, body: 34, head: 110, shake: 0.18, spread: 0.005, moveSpread: 0.095, airSpread: 0.14, recoilSpread: 0.048 },
  4: { key: 'awp', name: 'AWP', mag: 5, reserve: 20, rof: 1.35, reload: 2.6, auto: false, body: 105, head: 240, shake: 0.42, spread: 0.0008, noscopeSpread: 0.135, moveSpread: 0.095, airSpread: 0.16, recoilSpread: 0.02 },
};
const NADE_NAMES = { 5: 'El Bombası', 6: 'Flashbang', 7: 'Smoke' };
const NADE_KEYS = { 5: 'he', 6: 'flash', 7: 'smoke' };
const SLOT_MOBILITY = { 0: [1.0, false], 1: [0.96, false], 2: [0.92, false], 3: [0.86, false], 4: [0.58, true], 5: [1.0, false], 6: [1.0, false], 7: [1.0, false] };

/** 8-slot CS weapons controller: Knife, Pistol, SMG, AK-47 Rifle, AWP (Redmatch 2 scope) & bouncing grenades. */
export function createCsWeapons(scene, camera, csArena, player, ui, audio, csAudio, csGrenades, showcase) {
  const vmRoot = new THREE.Group(); vmRoot.visible = false; camera.add(vmRoot);
  const M = (c, r = 0.55, m = 0.45, ex = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    tracer: M(0xfff3a6, 0.1, 0, { emissive: 0xffd23f, emissiveIntensity: 1.8, transparent: true, opacity: 0.9, depthWrite: false }),
    muzzle: M(0xffbe3b, 0.1, 0, { emissive: 0xff7b00, emissiveIntensity: 2.0, transparent: true, opacity: 0.92, depthWrite: false }),
    slashTrail: M(0xe8f9ff, 0.2, 0.0, { emissive: 0x4fd2ff, emissiveIntensity: 1.4, transparent: true, opacity: 0, depthWrite: false }),
    sparkMetal: M(0xffe047, 0.2, 0, { emissive: 0xffae00, emissiveIntensity: 1.7 }),
    sparkDust: M(0xd8c39b, 0.9, 0),
  };
  const { knifeVm, knifeTrail, pisVm, pisSlide, smgVm, rifleVm, awpVm, awpBolt, viewmodels, muzzleFlash } = buildCsViewmodels(vmRoot, mats);
  const sparkGeo = new THREE.BoxGeometry(0.055, 0.055, 0.055);
  const _tP0 = new THREE.Vector3(), _tP1 = new THREE.Vector3();
  const sparkPool = Array.from({ length: 16 }, () => {
    const m = new THREE.Mesh(sparkGeo, mats.sparkMetal); m.visible = false; scene.add(m);
    return { mesh: m, active: false, t: 0, dur: 0.34, vx: 0, vy: 0, vz: 0 };
  });
  const spawnCsSparks = (pt, count = 6, dust = false) => {
    if (!pt) return;
    for (let i = 0; i < count; i++) {
      const s = sparkPool.find((x) => !x.active); if (!s) break;
      s.active = true; s.t = 0; s.dur = dust ? 0.36 : 0.24;
      s.mesh.material = dust ? mats.sparkDust : mats.sparkMetal;
      s.mesh.position.set(pt.x, pt.y, pt.z); s.mesh.scale.setScalar(dust ? 1.15 : 0.85);
      const a = Math.random() * Math.PI * 2, sp = dust ? 1.4 + Math.random() * 2.2 : 2.5 + Math.random() * 3.8;
      s.vx = Math.cos(a) * sp; s.vy = 1.6 + Math.random() * 3.2; s.vz = Math.sin(a) * sp;
      s.mesh.visible = true;
    }
  };

  const tracerGeo = new THREE.BoxGeometry(0.035, 0.035, 1.0);
  const tracerPool = Array.from({ length: 12 }, () => {
    const m = new THREE.Mesh(tracerGeo, mats.tracer.clone()); m.visible = false; scene.add(m);
    return { mesh: m, active: false, t: 0, dur: 0.09 };
  });

  let net = null, enabled = false, blocked = false, activeSlot = 0, lastGunSlot = 0;
  let ownedSlots = new Set([0]), scoped = false, fireCd = 0, boltTimer = 0, reloadTimer = 0;
  let recoil = 0, muzzleTimer = 0, sway = 0, firingHeld = false, knifeAnim = 0;
  let equipAnim = 0, inspectTimer = 0;
  let scopeBobPhase = 0, scopeBlur = 0, scopeOffX = 0, scopeOffY = 0;
  const INSPECT_DUR = 1.9;
  const triggerInspect = () => {
    if (!enabled || blocked || scoped || reloadTimer > 0 || knifeAnim > 0) return;
    inspectTimer = INSPECT_DUR;
  };
  const ammo = { 1: { mag: 12, res: 48 }, 2: { mag: 30, res: 120 }, 3: { mag: 30, res: 90 }, 4: { mag: 5, res: 20 } };
  const nades = { he: 0, flash: 0, smoke: 0 };
  const projVec = new THREE.Vector3();

  const refillAllAmmo = () => {
    for (const s of [1, 2, 3, 4]) ammo[s] = { mag: GUN_SPECS[s].mag, res: GUN_SPECS[s].reserve };
  };
  const popDmg = (pt, dmg, crit = false) => {
    if (!pt || !ui?.spawnDamageNumber) return;
    projVec.set(pt.x, pt.y + 0.35, pt.z).project(camera);
    if (projVec.z >= -1 && projVec.z <= 1) ui.spawnDamageNumber((projVec.x * 0.5 + 0.5) * window.innerWidth, (-projVec.y * 0.5 + 0.5) * window.innerHeight, dmg, crit ? 'crit' : 'normal');
  };

  function syncMobility() {
    if (!enabled) { player.setWeaponMobility?.(1.0, false); return; }
    if (activeSlot === 4 && scoped) { player.setWeaponMobility?.(0.36, true); return; }
    const [mul, fw] = SLOT_MOBILITY[activeSlot] || [1.0, false];
    player.setWeaponMobility?.(mul, fw);
  }

  function setScoped(on) {
    const next = Boolean(on && enabled && !blocked && activeSlot === 4 && reloadTimer <= 0 && fireCd <= 0.15);
    if (next === scoped) return;
    scoped = next;
    scopeBobPhase = 0; scopeBlur = 0; scopeOffX = 0; scopeOffY = 0;
    player.setFovOffset?.(scoped ? (22 - (player.getBaseFov?.() || 75)) : 0);
    player.setScopeSensMul?.(scoped ? 0.42 : 1.0);
    syncMobility();
    ui?.setCsScope?.(scoped);
    csAudio?.playScopeToggle?.(scoped);
    applyVis();
  }

  function applyVis() {
    vmRoot.visible = enabled && !scoped;
    for (let i = 0; i < 8; i++) viewmodels[i].visible = enabled && !scoped && i === activeSlot;
    syncMobility();
    syncHud();
  }

  function syncHud() {
    if (!enabled) return;
    const isGun = activeSlot >= 1 && activeSlot <= 4;
    const a = isGun ? ammo[activeSlot] : null;
    ui?.updateCsHud?.({
      activeSlot, owned: Array.from(ownedSlots), nades,
      name: activeSlot === 0 ? 'Bıçak' : isGun ? GUN_SPECS[activeSlot].name : NADE_NAMES[activeSlot],
      mag: activeSlot === 0 ? '∞' : isGun ? a.mag : (nades[NADE_KEYS[activeSlot]] || 0),
      res: isGun ? a.res : null, reloading: reloadTimer > 0, scoped,
    });
  }

  function syncInventory({ ownedSlots: list, csNades, weaponSlot, refillAmmo = false }) {
    if (Array.isArray(list)) ownedSlots = new Set(list);
    if (!ownedSlots.has(0)) ownedSlots.add(0);
    if (csNades) { nades.he = csNades.he || 0; nades.flash = csNades.flash || 0; nades.smoke = csNades.smoke || 0; }
    for (const [k, s] of [['he', 5], ['flash', 6], ['smoke', 7]]) { if (nades[k] > 0) ownedSlots.add(s); else ownedSlots.delete(s); }
    if (refillAmmo) refillAllAmmo();
    if (typeof weaponSlot === 'number' && ownedSlots.has(weaponSlot)) { activeSlot = weaponSlot; if (weaponSlot <= 4) lastGunSlot = weaponSlot; }
    else if (!ownedSlots.has(activeSlot)) activeSlot = ownedSlots.has(lastGunSlot) ? lastGunSlot : 0;
    reloadTimer = 0; fireCd = 0; setScoped(false); applyVis();
  }

  function resetLoadout(weaponMode = 'ALL') {
    const slots = weaponMode === 'MELEE_ONLY' ? [0, 4, 5, 6, 7] : weaponMode === 'RANGED_ONLY' ? [0, 1, 5, 6, 7] : [0, 1, 2, 3, 4, 5, 6, 7];
    syncInventory({ ownedSlots: slots, csNades: { he: 1, flash: 2, smoke: 1 }, weaponSlot: slots.includes(4) ? 4 : slots.includes(1) ? 1 : 0, refillAmmo: true });
    fireCd = 0; boltTimer = 0; recoil = 0; firingHeld = false;
  }

  function selectSlot(slot) {
    if (!enabled || !ownedSlots.has(slot) || slot === activeSlot) return;
    if (slot >= 5 && (nades[NADE_KEYS[slot]] || 0) <= 0) return;
    setScoped(false); reloadTimer = 0; inspectTimer = 0; equipAnim = 0.2; activeSlot = slot;
    if (slot <= 4) lastGunSlot = slot;
    applyVis();
  }

  function spawnTracer(origin, endPoint) {
    if (!origin || !endPoint) return;
    const t = tracerPool.find((x) => !x.active) || tracerPool[0];
    _tP0.set(origin.x, origin.y, origin.z); _tP1.set(endPoint.x, endPoint.y, endPoint.z);
    const len = _tP0.distanceTo(_tP1); if (len < 0.2) return;
    t.active = true; t.t = 0; t.mesh.visible = true;
    t.mesh.position.copy(_tP0).lerp(_tP1, 0.5); t.mesh.lookAt(_tP1); t.mesh.scale.set(1, 1, len);
    t.mesh.material.opacity = 0.85;
  }

  function startReload() {
    if (!enabled || blocked || activeSlot < 1 || activeSlot > 4 || reloadTimer > 0) return;
    const spec = GUN_SPECS[activeSlot], a = ammo[activeSlot];
    if (a.mag >= spec.mag || a.res <= 0) return;
    setScoped(false); reloadTimer = spec.reload; csAudio?.playReload?.(false); syncHud();
  }

  function attackKnife(heavy = false) {
    if (fireCd > 0) return;
    fireCd = heavy ? 0.62 : 0.38; knifeAnim = heavy ? 0.36 : 0.26;
    csAudio?.playKnifeSlash?.(heavy);
    const { origin, forward } = player.getAimRay();
    const targets = net?.isInMatch?.() ? net.getRemoteHitboxes() : csArena.dummies;
    const hit = checkMeleeHit(origin, forward, 3.7, 0.78, csArena, targets);
    if (!hit) return;
    if (hit.type !== 'dummy') { spawnCsSparks(hit.point, 5, hit.type === 'wood'); return; }
    const headshot = hit.point.y >= hit.dummy.position.y + (hit.dummy.crouching ? 0.92 : 1.38);
    spawnCsSparks(hit.point, headshot ? 10 : 6, false);
    if (hit.dummy.isRemote) {
      net.sendCsKnife({ targetId: hit.dummy.id, heavy, headshot, point: hit.point, dir: forward });
    } else {
      const dmg = headshot ? 95 : heavy ? 68 : 42;
      const kb = { x: forward.x * 3, y: 0.4, z: forward.z * 3 };
      csArena.damageDummy(hit.dummy, dmg, kb);
      ui?.flashHitmarker?.(headshot); popDmg(hit.point, dmg, headshot);
      if (headshot) audio?.playHeadshotDing?.(); else audio?.playHitMarker?.();
    }
  }

  function getGunSpread(slot, isScoped = scoped) {
    const spec = GUN_SPECS[slot];
    if (!spec) return 0;
    const hSpd = Math.hypot(player.state.velocity.x, player.state.velocity.z);
    const crouchMul = player.state.crouching ? 0.65 : 1.0;
    const airPenalty = player.state.onGround ? 0 : spec.airSpread;
    if (slot === 4 && isScoped) {
      const scopeMove = hSpd > 0.25 ? Math.min(1.5, (hSpd - 0.22) / 2.2) * 0.088 : 0;
      return (spec.spread + scopeMove + airPenalty + recoil * spec.recoilSpread) * crouchMul;
    }
    const moveRatio = Math.max(0, Math.min(1.45, (hSpd - 0.6) / 6.6));
    const base = (slot === 4 && !isScoped) ? spec.noscopeSpread : spec.spread;
    return (base + moveRatio * spec.moveSpread + airPenalty + recoil * spec.recoilSpread) * crouchMul;
  }

  function fireGun() {
    const spec = GUN_SPECS[activeSlot], a = ammo[activeSlot];
    if (!spec || fireCd > 0 || reloadTimer > 0) return;
    if (a.mag <= 0) { csAudio?.playDryClick?.(); startReload(); return; }
    const wasScoped = scoped;
    const spread = getGunSpread(activeSlot, wasScoped);
    a.mag -= 1; fireCd = spec.rof; recoil = Math.min(1, recoil + (activeSlot === 4 ? 1.0 : 0.45)); muzzleTimer = 0.05;
    if (activeSlot === 4) { csAudio?.playAwpShot?.(); setScoped(false); boltTimer = 0.85; }
    else if (activeSlot === 3) csAudio?.playRifleShot?.();
    else if (activeSlot === 2) csAudio?.playSmgShot?.();
    else csAudio?.playPistolShot?.();
    player.addShake?.(spec.shake, activeSlot === 4 ? 0.22 : 0.08);

    const { origin, forward } = player.getAimRay();
    const fx = forward.x, fy = forward.y, fz = forward.z;
    let rx = -fz, rz = fx, rLen = Math.hypot(rx, rz);
    if (rLen < 1e-4) { rx = 1; rz = 0; rLen = 1; }
    rx /= rLen; rz /= rLen;
    const ux = -rz * fy, uy = rz * fx - rx * fz, uz = rx * fy;
    const ang = Math.random() * Math.PI * 2;
    const mag = Math.sqrt(Math.random()) * spread;
    const ox = Math.cos(ang) * mag, oy = Math.sin(ang) * mag;
    const dx = fx + rx * ox + ux * oy, dy = fy + uy * oy, dz = fz + rz * ox + uz * oy;
    const dLen = Math.hypot(dx, dy, dz) || 1, dir = { x: dx / dLen, y: dy / dLen, z: dz / dLen };
    const end = { x: origin.x + dir.x * 170, y: origin.y + dir.y * 170, z: origin.z + dir.z * 170 };
    const targets = net?.isInMatch?.() ? net.getRemoteHitboxes() : csArena.dummies;
    const hit = raycastSegmentWorld(origin, end, csArena, targets);
    const endPt = hit ? hit.point : end;
    spawnTracer({ x: origin.x + dir.x * 0.8, y: origin.y - 0.08 + dir.y * 0.8, z: origin.z + dir.z * 0.8 }, endPt);

    let targetId = null, headshot = false;
    if (hit?.type === 'dummy') {
      headshot = hit.point.y >= hit.dummy.position.y + (hit.dummy.crouching ? 0.92 : 1.38);
      spawnCsSparks(hit.point, headshot ? 10 : 6, false);
      if (hit.dummy.isRemote) targetId = hit.dummy.id;
      else {
        const dmg = headshot ? spec.head : spec.body;
        const kb = { x: dir.x * (activeSlot === 4 ? 5 : 2), y: headshot ? 1.8 : 0.4, z: dir.z * (activeSlot === 4 ? 5 : 2) };
        const killed = csArena.damageDummy(hit.dummy, dmg, kb);
        ui?.flashHitmarker?.(headshot); popDmg(hit.point, dmg, headshot);
        if (headshot) audio?.playHeadshotDing?.(); else audio?.playHitMarker?.();
        if (killed) showcase?.spawnRagdoll?.({ x: hit.dummy.position.x, y: hit.dummy.position.y, z: hit.dummy.position.z, yaw: 0, color: '#d99652', team: 'ffa', knockback: kb, headshot });
      }
    } else if (hit) {
      spawnCsSparks(hit.point, 5, true);
    }
    if (net?.isInMatch?.()) net.sendCsShoot({ weapon: spec.key, origin, endPoint: endPt, targetId, headshot, point: hit?.point, dir });
    if (a.mag <= 0) startReload(); else syncHud();
  }

  function throwGrenade(underhand = false) {
    const kind = NADE_KEYS[activeSlot];
    if (!kind || (nades[kind] || 0) <= 0 || fireCd > 0) return;
    nades[kind] -= 1; if (nades[kind] <= 0) ownedSlots.delete(activeSlot);
    fireCd = 0.45;
    const { origin, forward } = player.getAimRay(), spd = underhand ? 9.5 : 18.5;
    const o = { x: origin.x + forward.x * 0.7, y: origin.y - 0.08, z: origin.z + forward.z * 0.7 };
    const v = { x: forward.x * spd, y: forward.y * spd + (underhand ? 2.8 : 4.2), z: forward.z * spd };
    if (net?.isInMatch?.()) net.sendCsGrenadeThrow(kind, o, v);
    else csGrenades.spawnGrenade({ id: `gn_s_${Date.now()}`, ownerId: 'solo', kind, origin: o, vel: v });
    activeSlot = ownedSlots.has(lastGunSlot) ? lastGunSlot : 0;
    applyVis();
  }

  function startPrimary() {
    if (!enabled || blocked || player.isSpectator?.()) return;
    csAudio?.unlock?.(); audio?.unlock?.(); firingHeld = true; inspectTimer = 0;
    if (activeSlot === 0) attackKnife(false); else if (activeSlot <= 4) fireGun(); else throwGrenade(false);
  }
  function releasePrimary() { firingHeld = false; }
  function triggerSecondary() {
    if (!enabled || blocked || player.isSpectator?.()) return;
    csAudio?.unlock?.(); inspectTimer = 0;
    if (activeSlot === 0) attackKnife(true); else if (activeSlot === 4) setScoped(!scoped); else if (activeSlot >= 5) throwGrenade(true);
  }

  function update(dt) {
    for (const t of tracerPool) {
      if (!t.active) continue;
      if ((t.t += dt) >= t.dur) { t.active = false; t.mesh.visible = false; } else t.mesh.material.opacity = 0.85 * (1 - t.t / t.dur);
    }
    for (const s of sparkPool) {
      if (!s.active) continue;
      if ((s.t += dt) >= s.dur) { s.active = false; s.mesh.visible = false; continue; }
      s.vy -= 14 * dt; s.mesh.position.x += s.vx * dt; s.mesh.position.y += s.vy * dt; s.mesh.position.z += s.vz * dt;
      s.mesh.scale.setScalar((1 - s.t / s.dur) * 0.9 + 0.15);
    }
    if (!enabled) return;
    fireCd = Math.max(0, fireCd - dt); boltTimer = Math.max(0, boltTimer - dt); knifeAnim = Math.max(0, knifeAnim - dt);
    recoil = Math.max(0, recoil - dt * 5.2); muzzleTimer = Math.max(0, muzzleTimer - dt);
    equipAnim = Math.max(0, equipAnim - dt); inspectTimer = Math.max(0, inspectTimer - dt);
    muzzleFlash.visible = muzzleTimer > 0 && !scoped && activeSlot >= 1 && activeSlot <= 4;
    if (reloadTimer > 0 && (reloadTimer -= dt) <= 0) {
      const spec = GUN_SPECS[activeSlot], a = ammo[activeSlot];
      const take = Math.min(spec.mag - a.mag, a.res); a.mag += take; a.res -= take;
      csAudio?.playReload?.(true); syncHud();
    }
    if (!blocked && firingHeld && (activeSlot === 2 || activeSlot === 3) && fireCd <= 0 && reloadTimer <= 0) fireGun();
    const chPx = (activeSlot >= 1 && activeSlot <= 4 && !scoped)
      ? Math.round(Math.min(34, 3 + getGunSpread(activeSlot, scoped) * 200))
      : 4;
    ui?.setCrosshairSpread?.(chPx, true);

    const spd = Math.hypot(player.state.velocity.x, player.state.velocity.z);
    const ms = player.getWeaponSway?.() || { x: 0, y: 0, landDip: 0 };
    if (scoped) {
      const onG = Boolean(player.state.onGround);
      const moveK = onG ? Math.max(0, Math.min(1.35, (spd - 0.22) / 2.2)) : 0;
      const targetBlur = !onG ? 7.5 : moveK > 0.01 ? moveK * 5.2 : 0;
      scopeBlur += (targetBlur - scopeBlur) * Math.min(1, dt * (targetBlur < scopeBlur ? 18 : 14));
      if (scopeBlur < 0.08 && targetBlur === 0) scopeBlur = 0;
      if (onG && spd > 0.25) scopeBobPhase += dt * (4.8 + spd * 1.15);
      else if (moveK === 0) scopeBobPhase = 0;
      const targetY = (onG ? Math.sin(scopeBobPhase * 2) * 12.5 * moveK : 14) + ms.landDip * 140;
      const targetX = onG ? Math.cos(scopeBobPhase) * 5.5 * moveK : 0;
      scopeOffX += (targetX - scopeOffX) * Math.min(1, dt * 14);
      scopeOffY += (targetY - scopeOffY) * Math.min(1, dt * 14);
      if (Math.abs(scopeOffX) < 0.15 && targetX === 0) scopeOffX = 0;
      if (Math.abs(scopeOffY) < 0.15 && targetY === 0) scopeOffY = 0;
      ui?.updateCsScopeMotion?.(scopeOffX, scopeOffY, scopeBlur);
    } else {
      scopeBlur = 0; scopeOffX = 0; scopeOffY = 0;
    }
    sway += dt * (spd > 0.5 ? 8.5 : 1.7);
    const sx = Math.sin(sway) * (spd > 0.5 ? 0.013 : 0.003) + ms.x;
    const sy = Math.cos(sway * 2) * (spd > 0.5 ? 0.009 : 0.002) + ms.y - ms.landDip;
    const eqT = equipAnim / 0.2, eqDip = eqT * eqT * eqT * -0.22;
    const inspT = inspectTimer > 0 ? 1 - inspectTimer / INSPECT_DUR : 0;
    const inspEnv = inspT > 0 ? Math.sin(inspT * Math.PI) : 0;
    const inspSpin = inspT > 0 ? Math.sin(inspT * Math.PI * 2) * 0.68 : 0;
    const relDrop = reloadTimer > 0 ? -0.18 : 0, ka = knifeAnim > 0 ? Math.sin((knifeAnim / 0.28) * Math.PI) : 0;
    knifeTrail.visible = activeSlot === 0 && ka > 0.25;
    if (activeSlot === 0) {
      if (knifeTrail.visible) { mats.slashTrail.opacity = ka * 0.72; knifeTrail.rotation.set(0, 0, -0.3 + ka * 0.9); }
      knifeVm.position.set(0.24 - ka * 0.16 + sx - inspEnv * 0.12, -0.22 + sy + eqDip + inspEnv * 0.08, -0.36 - ka * 0.2); knifeVm.rotation.set(-0.2 - ka * 0.65 + inspEnv * 0.25, 0.25 + ka * 0.8 + inspSpin * 1.1, 0.2 + inspEnv * 0.55);
    } else if (activeSlot === 1) {
      pisVm.position.set(0.2 + sx - inspEnv * 0.1, -0.17 + sy + relDrop + eqDip + inspEnv * 0.08, -0.4 + recoil * 0.05); pisVm.rotation.set(recoil * 0.12 + (reloadTimer > 0 ? -0.3 : 0) + inspEnv * 0.15, 0.03 + inspSpin * 0.9, inspEnv * 0.45); pisSlide.position.z = recoil * 0.05;
    } else if (activeSlot === 2) {
      smgVm.position.set(0.22 + sx - inspEnv * 0.12, -0.19 + sy + relDrop + eqDip + inspEnv * 0.06, -0.36 + recoil * 0.06); smgVm.rotation.set(recoil * 0.09 + (reloadTimer > 0 ? -0.3 : 0) + inspEnv * 0.14, 0.04 + inspSpin * 0.85, inspEnv * 0.4);
    } else if (activeSlot === 3) {
      rifleVm.position.set(0.23 + sx - inspEnv * 0.12, -0.2 + sy + relDrop + eqDip + inspEnv * 0.07, -0.32 + recoil * 0.08); rifleVm.rotation.set(recoil * 0.12 + (reloadTimer > 0 ? -0.3 : 0) + inspEnv * 0.16, 0.04 + inspSpin * 0.9, inspEnv * 0.42);
    } else if (activeSlot === 4) {
      awpVm.position.set(0.24 + sx - inspEnv * 0.12, -0.2 + sy + relDrop + eqDip + inspEnv * 0.06, -0.32 + recoil * 0.12); awpVm.rotation.set(recoil * 0.18 + (reloadTimer > 0 ? -0.3 : 0) + inspEnv * 0.14, 0.04 + inspSpin * 0.72, inspEnv * 0.35);
      awpBolt.position.z = boltTimer > 0.25 && boltTimer < 0.65 ? 0.12 : -0.02;
    } else if (activeSlot >= 5 && activeSlot < 8) {
      viewmodels[activeSlot].position.set(0.24 + sx - inspEnv * 0.1, -0.22 + sy + eqDip + inspEnv * 0.08, -0.46);
      viewmodels[activeSlot].rotation.set(inspEnv * 0.2, inspSpin * 0.9, 0);
    }
    if (muzzleFlash.visible) { muzzleFlash.position.set(activeSlot === 4 ? 0.24 : 0.21, -0.15, activeSlot === 4 ? -1.52 : -1.24); muzzleFlash.rotation.z += dt * 36; }
  }

  const inputOk = () => enabled && !blocked && (player.isActiveInput ? player.isActiveInput() : player.isLocked());
  const onKeyDown = (e) => {
    if (!inputOk()) return;
    if (e.code?.startsWith('Digit')) { const s = parseInt(e.code.slice(5), 10) - 1; if (s >= 0 && s <= 7) selectSlot(s); }
    else if (e.code === 'KeyR') startReload();
    else if (!e.repeat && (e.code === 'KeyV' || (!player.isBotTestMode?.() && e.code === 'KeyF'))) triggerInspect();
    else if (player.isBotTestMode?.() && !e.repeat) { if (e.code === 'KeyF') startPrimary(); else if (e.code === 'KeyG') triggerSecondary(); }
  };
  const onKeyUp = (e) => { if (player.isBotTestMode?.() && e.code === 'KeyF') releasePrimary(); };
  const onWheel = (e) => {
    if (!inputOk()) return;
    const list = [0, 1, 2, 3, 4, 5, 6, 7].filter((s) => ownedSlots.has(s) && (s < 5 || (nades[NADE_KEYS[s]] || 0) > 0));
    if (list.length) selectSlot(list[(list.indexOf(activeSlot) + (e.deltaY > 0 ? 1 : -1) + list.length) % list.length]);
  };
  const onMouseDown = (e) => { if (inputOk() && (player.isLocked() || e.target?.tagName === 'CANVAS')) { if (e.button === 0) startPrimary(); else if (e.button === 2) triggerSecondary(); } };
  const onMouseUp = (e) => { if (e.button === 0) releasePrimary(); };
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('mousedown', onMouseDown); window.addEventListener('mouseup', onMouseUp);
  }

  return {
    setEnabled: (v) => {
      enabled = Boolean(v);
      blocked = false; fireCd = 0; knifeAnim = 0; firingHeld = false; inspectTimer = 0;
      if (!enabled) {
        scoped = false; scopeBobPhase = 0; scopeBlur = 0; scopeOffX = 0; scopeOffY = 0;
        player.setFovOffset?.(0); player.setScopeSensMul?.(1.0); player.setWeaponMobility?.(1.0, false);
        ui?.setCsScope?.(false); ui?.setCrosshairSpread?.(4, true);
      }
      applyVis();
    },
    setCombatBlocked: (v) => { blocked = Boolean(v); if (blocked) { setScoped(false); firingHeld = false; } },
    setNetworkBridge: (n) => { net = n; },
    syncInventory, resetLoadout, spawnTracer, update,
    getOwnedSlots: () => Array.from(ownedSlots), getNades: () => ({ ...nades }),
    getState: () => ({ activeSlot, scoped, reloading: reloadTimer > 0, swinging: knifeAnim > 0 }),
  };
}
