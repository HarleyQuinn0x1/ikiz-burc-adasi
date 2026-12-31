import * as THREE from 'three';
import { raycastSegmentWorld } from './physics.js';

const GUN_SPECS = {
  0: { key: 'awp', name: 'AWP', mag: 5, reserve: 20, rof: 1.35, reload: 2.6, auto: false, body: 105, head: 240, shake: 0.42 },
  1: { key: 'smg', name: 'SMG', mag: 30, reserve: 120, rof: 0.085, reload: 1.8, auto: true, body: 22, head: 48, shake: 0.1 },
  2: { key: 'pistol', name: 'Tabanca', mag: 12, reserve: 48, rof: 0.18, reload: 1.4, auto: false, body: 34, head: 85, shake: 0.16 },
};
const NADE_NAMES = { 3: 'El Bombası', 4: 'Flashbang', 5: 'Smoke' };
const NADE_KEYS = { 3: 'he', 4: 'flash', 5: 'smoke' };

/** Low-poly CS gun & grenade controller with Redmatch 2-style AWP scope, tracers & reload. */
export function createCsWeapons(scene, camera, csArena, player, ui, audio, csAudio, csGrenades, showcase) {
  const vmRoot = new THREE.Group();
  vmRoot.visible = false;
  camera.add(vmRoot);

  const M = (c, r = 0.55, m = 0.45, ex = {}) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    olive: M(0x4b5d3f, 0.78, 0.12), dark: M(0x1f252d, 0.42, 0.72), gunmetal: M(0x475569, 0.3, 0.85),
    glass: M(0x38bdf8, 0.12, 0.2, { emissive: 0x0284c7, emissiveIntensity: 0.8 }),
    he: M(0x4b6344, 0.75, 0.2), flash: M(0xd8dee9, 0.45, 0.55), smoke: M(0x52606d, 0.7, 0.3),
    red: M(0xe63946, 0.5, 0.1), blue: M(0x38bdf8, 0.4, 0.1), green: M(0x4ade80, 0.5, 0.1),
    tracer: M(0xfff3a6, 0.1, 0, { emissive: 0xffd23f, emissiveIntensity: 1.8, transparent: true, opacity: 0.9, depthWrite: false }),
    muzzle: M(0xffbe3b, 0.1, 0, { emissive: 0xff7b00, emissiveIntensity: 2.0, transparent: true, opacity: 0.92, depthWrite: false }),
  };
  const part = (p, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz); p.add(mesh); return mesh;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s);

  // 0: AWP Sniper Rifle (olive chassis, heavy barrel, optic scope, bolt handle)
  const awpVm = new THREE.Group(); vmRoot.add(awpVm);
  part(awpVm, box(0.085, 0.11, 0.72), mats.olive, 0, -0.02, -0.18);
  part(awpVm, box(0.075, 0.13, 0.26), mats.olive, 0, -0.05, 0.26);
  part(awpVm, cyl(0.018, 0.022, 0.68, 7), mats.dark, 0, 0.025, -0.78, Math.PI * 0.5);
  part(awpVm, box(0.052, 0.045, 0.09), mats.dark, 0, 0.025, -1.14);
  part(awpVm, cyl(0.032, 0.03, 0.36, 8), mats.dark, 0, 0.1, -0.18, Math.PI * 0.5);
  part(awpVm, cyl(0.036, 0.036, 0.04, 8), mats.gunmetal, 0, 0.1, -0.36, Math.PI * 0.5);
  part(awpVm, cyl(0.026, 0.026, 0.02, 8), mats.glass, 0, 0.1, 0.0, Math.PI * 0.5);
  const awpBolt = part(awpVm, box(0.09, 0.024, 0.024), mats.gunmetal, 0.06, 0.03, -0.02);

  // 1: SMG
  const smgVm = new THREE.Group(); vmRoot.add(smgVm);
  part(smgVm, box(0.075, 0.11, 0.48), mats.dark, 0, 0, -0.16);
  part(smgVm, box(0.05, 0.18, 0.065), mats.gunmetal, 0, -0.14, -0.24, 0.14);
  part(smgVm, cyl(0.018, 0.02, 0.26, 7), mats.gunmetal, 0, 0.01, -0.48, Math.PI * 0.5);
  part(smgVm, box(0.04, 0.05, 0.06), mats.gunmetal, 0, 0.08, -0.14);
  part(smgVm, box(0.05, 0.14, 0.055), mats.dark, 0, -0.11, 0.02, -0.18);

  // 2: Pistol
  const pisVm = new THREE.Group(); vmRoot.add(pisVm);
  const pisSlide = part(pisVm, box(0.052, 0.062, 0.34), mats.gunmetal, 0, 0.04, -0.14);
  part(pisVm, box(0.046, 0.05, 0.28), mats.dark, 0, -0.01, -0.1);
  part(pisVm, box(0.044, 0.16, 0.07), mats.dark, 0, -0.09, 0.02, -0.22);

  // 3/4/5: Grenades
  const mkNadeVm = (bodyMat, bandMat) => {
    const g = new THREE.Group(); vmRoot.add(g);
    part(g, cyl(0.055, 0.055, 0.15, 8), bodyMat, 0, 0, 0);
    part(g, cyl(0.059, 0.059, 0.032, 8), bandMat, 0, 0.01, 0);
    part(g, box(0.024, 0.09, 0.016), mats.gunmetal, 0.055, 0.04, 0, 0, 0, -0.18);
    return g;
  };
  const viewmodels = [awpVm, smgVm, pisVm, mkNadeVm(mats.he, mats.red), mkNadeVm(mats.flash, mats.blue), mkNadeVm(mats.smoke, mats.green)];
  const muzzleFlash = part(vmRoot, new THREE.OctahedronGeometry(0.11, 0), mats.muzzle, 0.22, -0.08, -1.15);
  muzzleFlash.visible = false;

  // Pooled 3D bullet tracers (12)
  const tracerGeo = new THREE.BoxGeometry(0.035, 0.035, 1.0);
  const tracerPool = Array.from({ length: 12 }, () => {
    const m = new THREE.Mesh(tracerGeo, mats.tracer.clone()); m.visible = false; scene.add(m);
    return { mesh: m, active: false, t: 0, dur: 0.09 };
  });

  let net = null, enabled = false, activeSlot = 0, lastGunSlot = 0, modeSlots = [0, 1, 2, 3, 4, 5];
  let scoped = false, fireCd = 0, boltTimer = 0, reloadTimer = 0, recoil = 0, muzzleTimer = 0, sway = 0;
  let firingHeld = false, soloRestockTimer = 0;
  const ammo = { 0: { mag: 5, res: 20 }, 1: { mag: 30, res: 120 }, 2: { mag: 12, res: 48 } };
  const nades = { he: 1, flash: 2, smoke: 1 };
  const projVec = new THREE.Vector3();

  const popDmg = (pt, dmg, crit = false) => {
    if (!pt || !ui?.spawnDamageNumber) return;
    projVec.set(pt.x, pt.y + 0.35, pt.z).project(camera);
    if (projVec.z >= -1 && projVec.z <= 1) ui.spawnDamageNumber((projVec.x * 0.5 + 0.5) * window.innerWidth, (-projVec.y * 0.5 + 0.5) * window.innerHeight, dmg, crit ? 'crit' : 'normal');
  };

  function setScoped(on) {
    const next = Boolean(on && enabled && activeSlot === 0 && reloadTimer <= 0 && fireCd <= 0.15);
    if (next === scoped) return;
    scoped = next;
    player.setFovOffset?.(scoped ? (22 - (player.getBaseFov?.() || 75)) : 0);
    player.setScopeSensMul?.(scoped ? 0.42 : 1.0);
    ui?.setCsScope?.(scoped);
    csAudio?.playScopeToggle?.(scoped);
    applyVis();
  }

  function applyVis() {
    vmRoot.visible = enabled && !scoped;
    for (let i = 0; i < 6; i++) viewmodels[i].visible = enabled && !scoped && i === activeSlot;
    syncHud();
  }

  function syncHud() {
    if (!enabled) return;
    const isGun = activeSlot <= 2;
    const a = isGun ? ammo[activeSlot] : null;
    ui?.updateCsHud?.({
      activeSlot, allowed: modeSlots, nades,
      name: isGun ? GUN_SPECS[activeSlot].name : NADE_NAMES[activeSlot],
      mag: a ? a.mag : nades[NADE_KEYS[activeSlot]],
      res: a ? a.res : null,
      reloading: reloadTimer > 0,
      scoped,
    });
  }

  function resetLoadout(weaponMode = 'ALL') {
    modeSlots = weaponMode === 'MELEE_ONLY' ? [0, 3, 4, 5] : weaponMode === 'RANGED_ONLY' ? [2, 3, 4, 5] : [0, 1, 2, 3, 4, 5];
    ammo[0] = { mag: 5, res: 20 }; ammo[1] = { mag: 30, res: 120 }; ammo[2] = { mag: 12, res: 48 };
    nades.he = 1; nades.flash = 2; nades.smoke = 1;
    reloadTimer = 0; fireCd = 0; boltTimer = 0; recoil = 0; firingHeld = false;
    activeSlot = modeSlots[0]; lastGunSlot = activeSlot;
    setScoped(false); applyVis();
  }

  function selectSlot(slot) {
    if (!enabled || !modeSlots.includes(slot) || slot === activeSlot) return;
    if (slot >= 3 && (nades[NADE_KEYS[slot]] || 0) <= 0) return;
    setScoped(false); reloadTimer = 0; activeSlot = slot;
    if (slot <= 2) lastGunSlot = slot;
    applyVis();
  }

  function spawnTracer(origin, endPoint) {
    if (!origin || !endPoint) return;
    const t = tracerPool.find((x) => !x.active) || tracerPool[0];
    const p0 = new THREE.Vector3(origin.x, origin.y, origin.z), p1 = new THREE.Vector3(endPoint.x, endPoint.y, endPoint.z);
    const len = p0.distanceTo(p1); if (len < 0.2) return;
    t.active = true; t.t = 0; t.mesh.visible = true;
    t.mesh.position.copy(p0).lerp(p1, 0.5); t.mesh.lookAt(p1); t.mesh.scale.set(1, 1, len);
    t.mesh.material.opacity = 0.85;
  }

  function startReload() {
    if (!enabled || activeSlot > 2 || reloadTimer > 0) return;
    const spec = GUN_SPECS[activeSlot], a = ammo[activeSlot];
    if (a.mag >= spec.mag || a.res <= 0) return;
    setScoped(false); reloadTimer = spec.reload; csAudio?.playReload?.(false); syncHud();
  }

  function fireGun() {
    const spec = GUN_SPECS[activeSlot], a = ammo[activeSlot];
    if (!spec || fireCd > 0 || reloadTimer > 0) return;
    if (a.mag <= 0) { csAudio?.playDryClick?.(); startReload(); return; }
    a.mag -= 1; fireCd = spec.rof; recoil = Math.min(1, recoil + (activeSlot === 0 ? 1.0 : 0.45)); muzzleTimer = 0.05;
    if (activeSlot === 0) { csAudio?.playAwpShot?.(); setScoped(false); boltTimer = 0.85; }
    else if (activeSlot === 1) csAudio?.playSmgShot?.();
    else csAudio?.playPistolShot?.();
    player.addShake?.(spec.shake, activeSlot === 0 ? 0.22 : 0.08);

    const { origin, forward } = player.getAimRay();
    const spread = activeSlot === 0 && !scoped ? 0.032 : activeSlot === 1 ? 0.015 : activeSlot === 2 ? 0.008 : 0.001;
    const dx = forward.x + (Math.random() - 0.5) * spread, dy = forward.y + (Math.random() - 0.5) * spread, dz = forward.z + (Math.random() - 0.5) * spread;
    const dLen = Math.hypot(dx, dy, dz) || 1, dir = { x: dx / dLen, y: dy / dLen, z: dz / dLen };
    const end = { x: origin.x + dir.x * 110, y: origin.y + dir.y * 110, z: origin.z + dir.z * 110 };
    const targets = net?.isInMatch?.() ? net.getRemoteHitboxes() : csArena.dummies;
    const hit = raycastSegmentWorld(origin, end, csArena, targets);
    const endPt = hit ? hit.point : end;
    spawnTracer({ x: origin.x + dir.x * 0.8, y: origin.y - 0.08 + dir.y * 0.8, z: origin.z + dir.z * 0.8 }, endPt);

    let targetId = null, headshot = false;
    if (hit?.type === 'dummy') {
      headshot = hit.point.y >= hit.dummy.position.y + 1.38;
      if (hit.dummy.isRemote) targetId = hit.dummy.id;
      else {
        const dmg = headshot ? spec.head : spec.body;
        const kb = { x: dir.x * (activeSlot === 0 ? 5 : 2), y: headshot ? 1.8 : 0.4, z: dir.z * (activeSlot === 0 ? 5 : 2) };
        const killed = csArena.damageDummy(hit.dummy, dmg, kb);
        ui?.flashHitmarker?.(headshot); popDmg(hit.point, dmg, headshot);
        if (headshot) audio?.playHeadshotDing?.(); else audio?.playHitMarker?.();
        if (killed) {
          showcase?.spawnRagdoll?.({ x: hit.dummy.position.x, y: hit.dummy.position.y, z: hit.dummy.position.z, yaw: 0, color: '#d99652', team: 'ffa', knockback: kb, headshot });
          ui?.showCombatBanner?.(headshot ? `🎯 ${spec.name} KAFADAN!` : `${spec.name} İndirdi!`, headshot);
        }
      }
    }
    if (net?.isInMatch?.()) net.sendCsShoot({ weapon: spec.key, origin, endPoint: endPt, targetId, headshot, point: hit?.point, dir });
    if (a.mag <= 0) startReload(); else syncHud();
  }

  function throwGrenade(underhand = false) {
    const kind = NADE_KEYS[activeSlot];
    if (!kind || (nades[kind] || 0) <= 0 || fireCd > 0) return;
    nades[kind] -= 1; fireCd = 0.45;
    const { origin, forward } = player.getAimRay();
    const spd = underhand ? 9.5 : 18.5;
    const o = { x: origin.x + forward.x * 0.7, y: origin.y - 0.08, z: origin.z + forward.z * 0.7 };
    const v = { x: forward.x * spd, y: forward.y * spd + (underhand ? 2.8 : 4.2), z: forward.z * spd };
    if (net?.isInMatch?.()) net.sendCsGrenadeThrow(kind, o, v);
    else csGrenades.spawnGrenade({ id: `gn_s_${Date.now()}`, ownerId: 'solo', kind, origin: o, vel: v });
    soloRestockTimer = 6.0;
    activeSlot = modeSlots.includes(lastGunSlot) ? lastGunSlot : modeSlots[0];
    applyVis();
  }

  function startPrimary() { if (!enabled || player.isSpectator?.()) return; csAudio?.unlock?.(); audio?.unlock?.(); firingHeld = true; if (activeSlot <= 2) fireGun(); else throwGrenade(false); }
  function releasePrimary() { firingHeld = false; }
  function triggerSecondary() { if (!enabled || player.isSpectator?.()) return; csAudio?.unlock?.(); if (activeSlot === 0) setScoped(!scoped); else if (activeSlot >= 3) throwGrenade(true); }

  function update(dt) {
    for (const t of tracerPool) {
      if (!t.active) continue;
      if ((t.t += dt) >= t.dur) { t.active = false; t.mesh.visible = false; }
      else t.mesh.material.opacity = 0.85 * (1 - t.t / t.dur);
    }
    if (!enabled) return;
    fireCd = Math.max(0, fireCd - dt); boltTimer = Math.max(0, boltTimer - dt);
    recoil = Math.max(0, recoil - dt * 5.2); muzzleTimer = Math.max(0, muzzleTimer - dt);
    muzzleFlash.visible = muzzleTimer > 0 && !scoped && activeSlot <= 2;

    if (!net?.isInMatch?.() && (nades.he === 0 || nades.flash === 0 || nades.smoke === 0)) {
      if ((soloRestockTimer -= dt) <= 0) { nades.he = 1; nades.flash = 2; nades.smoke = 1; syncHud(); }
    }
    if (reloadTimer > 0 && (reloadTimer -= dt) <= 0) {
      const spec = GUN_SPECS[activeSlot], a = ammo[activeSlot];
      const take = Math.min(spec.mag - a.mag, a.res); a.mag += take; a.res -= take;
      csAudio?.playReload?.(true); syncHud();
    }
    if (firingHeld && activeSlot === 1 && GUN_SPECS[1].auto && fireCd <= 0 && reloadTimer <= 0) fireGun();

    const spd = Math.hypot(player.state.velocity.x, player.state.velocity.z);
    sway += dt * (spd > 0.5 ? 8.5 : 1.7);
    const sx = Math.sin(sway) * (spd > 0.5 ? 0.012 : 0.003), sy = Math.cos(sway * 2) * (spd > 0.5 ? 0.009 : 0.002);
    const relDrop = reloadTimer > 0 ? -0.18 : 0;
    awpVm.position.set(0.24 + sx, -0.2 + sy + relDrop, -0.32 + recoil * 0.12);
    awpVm.rotation.set(recoil * 0.18 + (reloadTimer > 0 ? -0.3 : 0), 0.04, 0);
    awpBolt.position.z = boltTimer > 0.25 && boltTimer < 0.65 ? 0.12 : -0.02;
    smgVm.position.set(0.22 + sx, -0.19 + sy + relDrop, -0.36 + recoil * 0.06);
    smgVm.rotation.set(recoil * 0.09 + (reloadTimer > 0 ? -0.3 : 0), 0.04, 0);
    pisVm.position.set(0.2 + sx, -0.17 + sy + relDrop, -0.4 + recoil * 0.05);
    pisVm.rotation.set(recoil * 0.12 + (reloadTimer > 0 ? -0.3 : 0), 0.03, 0);
    pisSlide.position.z = -0.14 + recoil * 0.05;
    for (let i = 3; i < 6; i++) viewmodels[i].position.set(0.24 + sx, -0.22 + sy, -0.46);
    if (muzzleFlash.visible) { muzzleFlash.position.set(activeSlot === 0 ? 0.24 : 0.21, -0.15, activeSlot === 0 ? -1.4 : -0.9); muzzleFlash.rotation.z += dt * 30; }
  }

  const inputOk = () => enabled && (player.isActiveInput ? player.isActiveInput() : player.isLocked());
  const onKeyDown = (e) => {
    if (!inputOk()) return;
    if (e.code === 'Digit1') selectSlot(0); else if (e.code === 'Digit2') selectSlot(1); else if (e.code === 'Digit3') selectSlot(2);
    else if (e.code === 'Digit4') selectSlot(3); else if (e.code === 'Digit5') selectSlot(4); else if (e.code === 'Digit6') selectSlot(5);
    else if (e.code === 'KeyR') startReload();
    else if (player.isBotTestMode?.() && !e.repeat) { if (e.code === 'KeyF') startPrimary(); else if (e.code === 'KeyG') triggerSecondary(); }
  };
  const onKeyUp = (e) => { if (player.isBotTestMode?.() && e.code === 'KeyF') releasePrimary(); };
  const onWheel = (e) => {
    if (!inputOk()) return;
    const list = modeSlots.filter((s) => s <= 2 || (nades[NADE_KEYS[s]] || 0) > 0);
    if (!list.length) return;
    selectSlot(list[(list.indexOf(activeSlot) + (e.deltaY > 0 ? 1 : -1) + list.length) % list.length]);
  };
  const onMouseDown = (e) => { if (inputOk() && (player.isLocked() || e.target?.tagName === 'CANVAS')) { if (e.button === 0) startPrimary(); else if (e.button === 2) triggerSecondary(); } };
  const onMouseUp = (e) => { if (e.button === 0) releasePrimary(); };
  if (typeof window !== 'undefined') {
    window.addEventListener('keydown', onKeyDown); window.addEventListener('keyup', onKeyUp);
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('mousedown', onMouseDown); window.addEventListener('mouseup', onMouseUp);
  }

  return {
    setEnabled: (v) => { enabled = Boolean(v); if (!enabled) { setScoped(false); firingHeld = false; } applyVis(); },
    isEnabled: () => enabled,
    setNetworkBridge: (n) => { net = n; },
    resetLoadout, spawnTracer, selectSlot, startPrimary, triggerSecondary, update,
    getState: () => ({ activeSlot, scoped, reloading: reloadTimer > 0 }),
  };
}
