import * as THREE from 'three';
import { io } from 'socket.io-client';
import { raycastSegmentWorld } from './physics.js';

const SEND_INTERVAL = 0.05; // 20 Hz client updates
const PING_INTERVAL = 2.0;
const MAP_VERSION = '2026-12-30-v7';

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function createNetwork(scene, camera, arena, player, weapons, ui, audio) {
  const socket = io({ autoConnect: true, reconnectionAttempts: 8 });
  const nametagsLayer = typeof document !== 'undefined' ? document.getElementById('nametags-layer') : null;
  const projVec = new THREE.Vector3();

  // Shared flat-shaded materials (zero runtime allocation)
  const mkMat = (c, r = 0.65, m = 0.35, ex = {}) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });
  const shared = {
    armor: mkMat(0xb4c2d1, 0.3, 0.76), darkSteel: mkMat(0x4c5868, 0.38, 0.78),
    visor: mkMat(0x14161a, 0.9, 0.1), steel: mkMat(0xe6f0fa, 0.2, 0.88),
    wood: mkMat(0xb86d32, 0.86, 0.05), gold: mkMat(0xffc940, 0.26, 0.85),
    string: mkMat(0xfff6e5, 0.82, 0.0), crimson: mkMat(0xd93838, 0.58, 0.1),
    jNavy: mkMat(0x1b3358, 0.72, 0.08), jVest: mkMat(0x1d242f, 0.82, 0.12), jBlue: mkMat(0x2b6cb0, 0.58, 0.12),
    tOlive: mkMat(0x4b5e36, 0.86, 0.04), tDark: mkMat(0x2d3f22, 0.9, 0.02), tTan: mkMat(0x8e8058, 0.88, 0.02),
    tBrown: mkMat(0x5c432c, 0.9, 0.02), tVest: mkMat(0x70654a, 0.86, 0.06), tBand: mkMat(0x9c9268, 0.85, 0.04),
    stunGold: mkMat(0xffe047, 0.25, 0.1, { emissive: 0xf5a600, emissiveIntensity: 0.9 }),
    protectMat: mkMat(0x5ee7ff, 0.2, 0, { emissive: 0x22d3ee, emissiveIntensity: 0.7, transparent: true, opacity: 0.24, depthWrite: false }),
  };

  const part = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d), cyl = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s), cone = (r, h, s) => new THREE.ConeGeometry(r, h, s);
  const G = {
    leg: box(0.2, 0.68, 0.22), torso: box(0.62, 0.68, 0.36), tabard: box(0.42, 0.62, 0.39), cape: box(0.56, 0.92, 0.05),
    head: cyl(0.22, 0.24, 0.38, 7), visor: box(0.32, 0.08, 0.12), plume: cone(0.12, 0.26, 5), armL: box(0.18, 0.56, 0.18),
    shield: box(0.08, 0.56, 0.44), armR: box(0.18, 0.54, 0.18), hilt: cyl(0.025, 0.025, 0.22, 5), guard: box(0.22, 0.04, 0.05),
    blade: box(0.06, 0.03, 0.78), sTip: cone(0.04, 0.16, 4), shaft: cyl(0.022, 0.024, 1.9, 5), pTip: cone(0.05, 0.28, 4),
    bow: box(0.05, 0.85, 0.06), bStr: box(0.012, 0.82, 0.012), xbStock: box(0.08, 0.09, 0.62), xbProd: box(0.56, 0.04, 0.06),
    vest: box(0.66, 0.48, 0.41), pad: box(0.24, 0.14, 0.24), band: box(0.21, 0.1, 0.21), beret: cyl(0.26, 0.23, 0.11, 7),
    collar: box(0.46, 0.08, 0.34), badge: box(0.11, 0.11, 0.04), stripe: box(0.08, 0.2, 0.18), helmBand: cyl(0.238, 0.242, 0.07, 7),
    camoA: box(0.22, 0.18, 0.38), camoB: box(0.18, 0.22, 0.24), camoC: box(0.2, 0.15, 0.2),
    stun: box(0.7, 0.07, 0.07), hitBox: box(0.92, 1.9, 0.92),
  };

  function buildKnightMesh(hexColor, team) {
    const teamMat = mkMat(hexColor, 0.56, 0.12, { emissive: hexColor, emissiveIntensity: 0.18 });
    const hitBoxMat = mkMat(0xff3b3b, 0.2, 0, { emissive: 0xff2200, emissiveIntensity: 1.4, transparent: true, opacity: 0.44, depthWrite: false });
    const root = new THREE.Group(); scene.add(root);
    const isJ = team === 'blue', isT = team === 'red';
    const legMat = isJ ? shared.jNavy : isT ? shared.tOlive : shared.darkSteel;
    const armMat = isJ ? shared.jNavy : isT ? shared.tOlive : shared.armor;
    const torsoMat = isJ ? shared.jNavy : isT ? shared.tOlive : shared.armor;
    const leftLeg = new THREE.Group(); leftLeg.position.set(-0.16, 0.72, 0); root.add(leftLeg); part(leftLeg, G.leg, legMat, 0, -0.36, 0);
    const rightLeg = new THREE.Group(); rightLeg.position.set(0.16, 0.72, 0); root.add(rightLeg); part(rightLeg, G.leg, legMat, 0, -0.36, 0);
    part(root, G.torso, torsoMat, 0, 1.06, 0);
    const armPivot = new THREE.Group(); armPivot.position.set(0.42, 1.28, 0); root.add(armPivot);
    part(root, G.armL, armMat, -0.42, 1.08, -0.02); part(armPivot, G.armR, armMat, 0, -0.22, -0.08, 0.45, 0, 0);
    let cape = null;

    if (isJ) {
      // Jandarma Asayiş uniform
      part(root, G.vest, shared.jVest, 0, 1.08, 0);
      part(root, G.collar, shared.crimson, 0, 1.38, 0);
      part(root, G.badge, shared.steel, -0.16, 1.18, -0.22);
      part(root, G.pad, shared.jBlue, -0.42, 1.35, -0.02); part(root, G.pad, shared.jBlue, 0.42, 1.35, -0.02);
      part(root, G.band, shared.crimson, -0.42, 1.12, -0.02); part(armPivot, G.band, shared.crimson, 0, -0.12, -0.04, 0.45, 0, 0);
      part(root, G.head, shared.jNavy, 0, 1.62, 0); part(root, G.visor, shared.visor, 0, 1.63, -0.19);
      part(root, G.beret, shared.jBlue, 0.03, 1.84, 0, 0, 0, -0.14);
      part(root, G.stripe, shared.crimson, 0, 1.92, 0.02, 0.18, 0, 0);
      part(root, G.shield, shared.jBlue, -0.52, 1.02, -0.12);
    } else if (isT) {
      // TSK Kara Kuvvetleri camo uniform
      part(root, G.vest, shared.tVest, 0, 1.08, 0);
      part(root, G.camoA, shared.tDark, -0.14, 1.16, -0.02); part(root, G.camoA, shared.tTan, 0.16, 0.92, 0.02);
      part(root, G.camoA, shared.tBrown, 0.12, 1.24, 0.01);
      part(leftLeg, G.camoB, shared.tDark, -0.02, -0.24, 0); part(leftLeg, G.camoC, shared.tTan, 0.02, -0.52, 0);
      part(rightLeg, G.camoB, shared.tBrown, 0.02, -0.28, 0); part(rightLeg, G.camoC, shared.tDark, -0.02, -0.54, 0);
      part(root, G.camoC, shared.tBrown, -0.42, 0.96, -0.02); part(armPivot, G.camoC, shared.tDark, 0, -0.34, -0.12, 0.45, 0, 0);
      part(root, G.band, shared.crimson, -0.42, 1.22, -0.02);
      part(root, G.head, shared.tOlive, 0, 1.62, 0); part(root, G.helmBand, shared.tBand, 0, 1.72, 0);
      part(root, G.visor, shared.visor, 0, 1.63, -0.19);
      part(root, G.shield, shared.tDark, -0.52, 1.02, -0.12);
    } else {
      // FFA classic vibrant knight
      part(root, G.tabard, teamMat, 0, 1.04, 0);
      cape = part(root, G.cape, teamMat, 0, 0.92, 0.22, 0.14, 0, 0);
      part(root, G.head, shared.armor, 0, 1.62, 0); part(root, G.visor, shared.visor, 0, 1.63, -0.19);
      part(root, G.plume, teamMat, 0, 1.9, 0.04, 0.25, 0, 0);
      part(root, G.shield, teamMat, -0.52, 1.02, -0.12);
    }

    const wSword = new THREE.Group(); wSword.position.set(0, -0.4, -0.3); armPivot.add(wSword);
    part(wSword, G.hilt, shared.wood, 0, 0, 0, Math.PI * 0.5, 0, 0); part(wSword, G.guard, shared.gold, 0, 0, -0.12);
    part(wSword, G.blade, shared.steel, 0, 0, -0.52); part(wSword, G.sTip, shared.steel, 0, 0, -0.97, -Math.PI * 0.5, Math.PI * 0.25, 0);
    const wSpear = new THREE.Group(); wSpear.position.set(0, -0.38, -0.35); armPivot.add(wSpear);
    part(wSpear, G.shaft, shared.wood, 0, 0, -0.35, Math.PI * 0.5, 0, 0); part(wSpear, G.pTip, shared.steel, 0, 0, -1.4, -Math.PI * 0.5, Math.PI * 0.25, 0);
    const wBow = new THREE.Group(); wBow.position.set(0, -0.34, -0.42); armPivot.add(wBow);
    part(wBow, G.bow, shared.wood, 0, 0, 0); part(wBow, G.bStr, shared.string, 0, 0, 0.12);
    const wXbow = new THREE.Group(); wXbow.position.set(0, -0.36, -0.42); armPivot.add(wXbow);
    part(wXbow, G.xbStock, shared.wood, 0, 0, -0.05); part(wXbow, G.xbProd, shared.darkSteel, 0, 0.02, -0.32);
    const stunRing = part(root, G.stun, shared.stunGold, 0, 2.08, 0); stunRing.visible = false;
    const hitBox = new THREE.Mesh(G.hitBox, hitBoxMat); hitBox.position.set(0, 0.96, 0);
    hitBox.castShadow = false; hitBox.receiveShadow = false; hitBox.visible = false; root.add(hitBox);
    return { root, leftLeg, rightLeg, cape, armPivot, teamMat, hitBox, hitBoxMat, stunRing, heldWeapons: [wSword, wSpear, wBow, wXbow] };
  }

  function createNameTag(name, color) {
    if (!nametagsLayer) return null;
    const el = document.createElement('div');
    el.className = 'remote-nametag';
    el.innerHTML = `<span class="nt-dot" style="background:${color}"></span><span class="nt-name"></span><div class="nt-sh"><div class="nt-sh-fill"></div></div><div class="nt-hp-row"><div class="nt-hp"><div class="nt-hp-trail"></div><div class="nt-hp-fill"></div></div><span class="nt-hp-num">100</span></div><span class="nt-dmg"></span>`;
    el.querySelector('.nt-name').textContent = name;
    nametagsLayer.appendChild(el);
    return {
      el, dot: el.querySelector('.nt-dot'), nameEl: el.querySelector('.nt-name'),
      shWrap: el.querySelector('.nt-sh'), shFill: el.querySelector('.nt-sh-fill'),
      hpFill: el.querySelector('.nt-hp-fill'), hpTrail: el.querySelector('.nt-hp-trail'),
      hpNum: el.querySelector('.nt-hp-num'), dmgEl: el.querySelector('.nt-dmg'),
    };
  }

  const remotes = new Map();
  let selfId = null, roomState = null, inMatch = false, localAlive = true, lastServerProtected = false;
  let sendAccum = 0, pingAccum = 0, currentPing = 0, cannonHandlers = {}, logHandlers = {};
  const myId = () => socket.id || selfId;
  const disposeRemote = (r) => { scene.remove(r.mesh.root); r.mesh.teamMat.dispose(); r.mesh.hitBoxMat.dispose(); r.tag?.el.remove(); };
  const clearRemotes = () => { for (const r of remotes.values()) disposeRemote(r); remotes.clear(); };

  function upsertRemote(p) {
    let r = remotes.get(p.id);
    if (!r) {
      const mesh = buildKnightMesh(p.color || '#2b6cb0', p.team || 'ffa');
      const tag = createNameTag(p.name, p.color || '#2b6cb0');
      r = {
        id: p.id, name: p.name, team: p.team, color: p.color, mesh, tag,
        renderPos: { x: p.x, y: p.y, z: p.z }, targetPos: { x: p.x, y: p.y, z: p.z },
        hitbox: { id: p.id, alive: p.alive !== false, position: null, isRemote: true },
        renderYaw: p.yaw || 0, targetYaw: p.yaw || 0, stride: 0,
        hp: p.hp ?? 100, trailHp: p.hp ?? 100, shield: p.shield || 0, protected: Boolean(p.protected),
        hitFlash: 0, dmgTimer: 0, lastDmg: 0, alive: p.alive !== false, weaponSlot: p.weaponSlot ?? -1,
        swinging: false, parrying: false, stunned: false,
      };
      r.hitbox.position = r.renderPos;
      mesh.root.position.set(p.x, p.y, p.z); mesh.root.rotation.y = p.yaw || 0;
      remotes.set(p.id, r);
    }
    r.name = p.name; r.team = p.team;
    if (r.color !== p.color) {
      r.color = p.color; r.mesh.teamMat.color.set(p.color); r.mesh.teamMat.emissive.set(p.color);
      if (r.tag) r.tag.dot.style.background = p.color;
    }
    if (Number.isFinite(p.x)) r.targetPos.x = p.x;
    if (Number.isFinite(p.y)) r.targetPos.y = p.y;
    if (Number.isFinite(p.z)) r.targetPos.z = p.z;
    if (Number.isFinite(p.yaw)) r.targetYaw = p.yaw;
    r.hp = p.hp ?? 100; r.shield = p.shield || 0; r.protected = Boolean(p.protected);
    r.alive = p.alive !== false; r.hitbox.alive = r.alive; r.weaponSlot = p.weaponSlot ?? -1;
    r.swinging = Boolean(p.swinging); r.parrying = Boolean(p.parrying); r.stunned = Boolean(p.stunned);
  }

  function applySpawn(spawn) {
    if (!spawn) return;
    player.setPositionAndYaw(spawn.x, spawn.y, spawn.z, spawn.yaw ?? 0);
    player.setHealth(100); player.setShield?.(0); player.setSpawnProtect?.(3.0); lastServerProtected = true;
    player.setSpectator(false); player.setStunned(0); weapons.setCombatEnabled(true);
  }

  function startMatchLocally(data) {
    inMatch = true; localAlive = true; roomState = data.room; clearRemotes();
    arena.setDummiesVisible(false); weapons.setWeaponMode(data.room.settings.weaponMode);
    weapons.resetInventory(true);
    arena.setPickups?.(data.pickups || []); arena.setHearts?.(data.hearts || []); arena.setShield?.(data.shield);
    logHandlers.onReset?.(); cannonHandlers.onReset?.();
    weapons.setCombatEnabled(true); player.setOnlineMode(true, () => socket.emit('player:pitFall'));
    player.setPlayable?.(true); applySpawn(data.spawns?.[myId()]);
    ui.enterMatchUI(data.room); ui.setSpectatorBanner(false); ui.setRoundBanner('');
    if (!player.isBotTestMode?.()) player.requestLock();
  }

  socket.on('server:version', (d) => { if (d?.version && d.version !== MAP_VERSION && typeof window !== 'undefined') window.location.reload(); });
  socket.on('connect', () => { selfId = socket.id; ui.setConnectionStatus(true); });
  socket.on('disconnect', () => { ui.setConnectionStatus(false); });
  socket.on('room:state', (state) => {
    roomState = state;
    if (state.status === 'lobby') {
      inMatch = false; clearRemotes(); lastServerProtected = false;
      player.setOnlineMode(false, null); player.setPlayable?.(false); player.setSpectator(false); player.setSpawnProtect?.(0);
      weapons.setCombatEnabled(false); weapons.setWeaponMode('ALL'); arena.setDummiesVisible(true);
      if (document.pointerLockElement) document.exitPointerLock?.();
      ui.showLobby(state, myId());
    } else ui.updateLobbySilent?.(state, myId());
  });
  socket.on('match:start', (data) => startMatchLocally(data));
  socket.on('match:roundStart', (data) => {
    if (!roomState) return;
    localAlive = true; roomState.round = data.round; roomState.scores = data.scores;
    weapons.resetInventory(true); arena.setPickups?.(data.pickups || []); arena.setHearts?.(data.hearts || []); arena.setShield?.(data.shield);
    logHandlers.onReset?.(); cannonHandlers.onReset?.();
    applySpawn(data.spawns?.[myId()]); ui.setSpectatorBanner(false); ui.setRoundBanner(`Raund ${data.round} Başladı!`, 1200);
  });
  socket.on('loot:sync', (d) => arena.setPickups?.(d.pickups || []));
  socket.on('hearts:sync', (d) => arena.setHearts?.(d.hearts || []));
  socket.on('shield:sync', (d) => arena.setShield?.(d.shield));
  socket.on('heart:picked', (d) => {
    arena.setHearts?.(d.hearts || []);
    if (d.playerId === myId()) { player.setHealth(d.hp); ui.triggerSelfHeal?.(d.healed, d.hp); audio?.playHeal?.(); ui.showCombatBanner?.(`+${d.healed} CAN!`, false); }
  });
  socket.on('shield:picked', (d) => {
    arena.setShield?.(d.pickup);
    if (d.playerId === myId()) { player.setShield?.(d.shield); ui.triggerShieldGain?.(d.gained); audio?.playShieldPickup?.(); ui.showCombatBanner?.(`+${d.gained} KALKAN!`, false); }
  });
  socket.on('loot:picked', (d) => {
    arena.setPickups?.(d.pickups || []);
    if (d.playerId === myId()) { weapons.grantWeapon(d.slot, true); audio?.playPickup?.(); ui.showCombatBanner?.(`+ ${weapons.names[d.slot]} Alındı!`, false); }
  });
  socket.on('match:roundEnd', (d) => {
    const label = d.winnerTeam === 'blue' ? 'Jandarma Raundu Kazandı!' : d.winnerTeam === 'red' ? 'TSK Kara Raundu Kazandı!' : 'Raund Berabere!';
    ui.setRoundBanner(`${label} • Yeni raund ${d.nextRoundIn}s`, 2800);
  });
  socket.on('match:over', (data) => {
    inMatch = false; lastServerProtected = false;
    player.setPlayable?.(false); player.setSpawnProtect?.(0); weapons.setCombatEnabled(false); player.setSpectator(false);
    if (document.pointerLockElement) document.exitPointerLock?.();
    ui.showMatchOver(data, roomState?.hostId === myId());
  });
  socket.on('player:respawn', (d) => {
    if (d.playerId === myId()) { localAlive = true; weapons.resetInventory(true); applySpawn(d.spawn); ui.setSpectatorBanner(false); }
  });
  socket.on('combat:cannonSpawn', (d) => cannonHandlers.onSpawn?.(d));
  socket.on('combat:cannonLaunch', (d) => cannonHandlers.onLaunch?.(d));
  socket.on('combat:explosion', (d) => cannonHandlers.onExplosion?.(d));
  socket.on('combat:logSpawn', (d) => logHandlers.onSpawn?.(d));

  socket.on('game:snapshot', (snap) => {
    if (!inMatch) return;
    const id = myId(), isDuel = snap.mode?.startsWith('DUEL_'), seen = new Set();
    for (const p of snap.players) {
      if (p.id === id) {
        player.setHealth(p.hp); player.setShield?.(p.shield || 0);
        const prot = Boolean(p.protected);
        if (prot && !lastServerProtected) player.setSpawnProtect?.(3.0);
        else if (!prot && lastServerProtected) player.setSpawnProtect?.(0);
        lastServerProtected = prot;
        if (!p.alive) {
          if (weapons.getState().activeSlot !== -1 || weapons.getOwnedSlots().length > 0) weapons.resetInventory(false);
          weapons.setCombatEnabled(false);
          if (isDuel && !player.isSpectator()) { player.setSpectator(true); ui.setSpectatorBanner(true); }
          else if (localAlive && !isDuel) ui.setRoundBanner('Öldün! 3sn içinde doğuyorsun...', 2800);
          localAlive = false;
        } else if (!localAlive || player.isSpectator()) {
          localAlive = true; player.setSpectator(false); weapons.setCombatEnabled(true); ui.setSpectatorBanner(false);
        }
        continue;
      }
      seen.add(p.id); upsertRemote(p);
    }
    for (const [rid, r] of remotes.entries()) { if (!seen.has(rid)) { disposeRemote(r); remotes.delete(rid); } }
    ui.updateMatchHUD(snap); ui.updateScoreboard(snap.players, snap.mode, id);
  });

  socket.on('combat:hit', (data) => {
    if (data.victimId === myId()) {
      player.setHealth(data.hp); player.setShield?.(data.shield ?? 0); ui.triggerSelfDamage?.(data.damage, data.hp);
      player.applyImpulse(data.knockback?.x || 0, data.knockback?.y || 0, data.knockback?.z || 0);
      player.addShake(data.weapon === 'log' ? 0.38 : 0.26, data.weapon === 'log' ? 0.24 : 0.16);
      if (data.weapon === 'log') audio?.playLogImpact?.(); else audio?.playDamageTaken?.();
    } else {
      const rv = remotes.get(data.victimId);
      if (rv) { rv.hitFlash = 0.22; rv.lastDmg = data.damage; rv.dmgTimer = 0.95; rv.hp = data.hp; rv.shield = data.shield ?? 0; }
      if (data.attackerId === myId()) {
        ui.flashHitmarker(false); audio?.playHitMarker();
        const pt = data.point || (rv ? { x: rv.renderPos.x, y: rv.renderPos.y + 1.5, z: rv.renderPos.z } : null);
        if (pt) {
          projVec.set(pt.x, pt.y + 0.35, pt.z).project(camera);
          if (projVec.z >= -1 && projVec.z <= 1) ui.spawnDamageNumber?.((projVec.x * 0.5 + 0.5) * window.innerWidth, (-projVec.y * 0.5 + 0.5) * window.innerHeight, data.damage, data.damage >= 55 ? 'crit' : 'normal');
        }
      }
    }
  });
  socket.on('combat:parry', (data) => {
    if (data.defenderId === myId()) weapons.onParrySuccess(data.point);
    else if (data.attackerId === myId()) {
      player.setStunned(0.6); player.addShake(0.32, 0.2); audio?.playParry();
      ui.showCombatBanner('PARRY YEDİN! (600ms Sersem)', false);
    } else audio?.playMetalClang(1.0);
  });
  socket.on('combat:projectileSpawn', (data) => {
    if (!inMatch || data.ownerId === myId()) return;
    weapons.spawnVisualProjectile(data.origin, data.vel, data.weapon === 'crossbow');
    if (data.weapon === 'crossbow') audio?.playCrossbowFire(); else audio?.playArrowRelease(0.8);
  });
  socket.on('combat:kill', (data) => {
    if (data.victimId === myId()) { weapons.resetInventory(false); weapons.setCombatEnabled(false); }
    ui.addKillFeed(data);
  });

  function update(dt) {
    if (!inMatch) return;
    sendAccum += dt;
    if (sendAccum >= SEND_INTERVAL) {
      sendAccum = 0;
      const tr = player.getTransform(), ws = weapons.getState();
      socket.volatile.emit('player:state', {
        x: tr.x, y: tr.y, z: tr.z, yaw: tr.yaw, pitch: tr.pitch, onGround: tr.onGround,
        weaponSlot: ws.activeSlot, swinging: ws.swinging, parrying: ws.parryTimer > 0, bowCharge: ws.bowCharge,
      });
    }
    pingAccum += dt;
    if (pingAccum >= PING_INTERVAL) {
      pingAccum = 0; const t0 = performance.now();
      socket.emit('ping:check', currentPing, () => { currentPing = Math.round(performance.now() - t0); });
    }

    const alpha = 1 - Math.exp(-16 * dt), w = window.innerWidth, h = window.innerHeight;
    for (const r of remotes.values()) {
      r.mesh.root.visible = r.alive;
      if (!r.alive) { if (r.tag) r.tag.el.style.display = 'none'; continue; }
      const dx = r.targetPos.x - r.renderPos.x, dz = r.targetPos.z - r.renderPos.z, horizStep = Math.hypot(dx, dz);
      r.renderPos.x += dx * alpha; r.renderPos.y += (r.targetPos.y - r.renderPos.y) * alpha; r.renderPos.z += dz * alpha;
      r.renderYaw = lerpAngle(r.renderYaw, r.targetYaw, alpha);
      r.mesh.root.position.set(r.renderPos.x, r.renderPos.y, r.renderPos.z); r.mesh.root.rotation.y = r.renderYaw;
      for (let i = 0; i < 4; i++) r.mesh.heldWeapons[i].visible = i === r.weaponSlot;
      r.stride += horizStep * 2.4;
      const legSwing = Math.sin(r.stride) * Math.min(0.65, horizStep * 5.0);
      r.mesh.leftLeg.rotation.x = legSwing; r.mesh.rightLeg.rotation.x = -legSwing;
      if (r.mesh.cape) r.mesh.cape.rotation.x = 0.14 + Math.min(0.45, horizStep * 3.5);
      r.mesh.stunRing.visible = r.stunned;
      if (r.hitFlash > 0) r.hitFlash = Math.max(0, r.hitFlash - dt);
      if (r.hitFlash > 0) { r.mesh.hitBox.visible = true; r.mesh.hitBox.material = r.mesh.hitBoxMat; r.mesh.hitBoxMat.opacity = Math.min(0.46, r.hitFlash * 2.1); }
      else if (r.protected) { r.mesh.hitBox.visible = true; r.mesh.hitBox.material = shared.protectMat; }
      else r.mesh.hitBox.visible = false;
      r.trailHp = r.hp > r.trailHp ? r.hp : r.trailHp + (r.hp - r.trailHp) * Math.min(1, dt * 4.5);
      if (r.dmgTimer > 0) r.dmgTimer = Math.max(0, r.dmgTimer - dt);
      if (r.stunned) r.mesh.armPivot.rotation.set(-0.75, -0.5, 0);
      else if (r.parrying) r.mesh.armPivot.rotation.set(0.95, 0.4, 0.85);
      else if (r.swinging) r.mesh.armPivot.rotation.set(1.25, -0.45, 0);
      else r.mesh.armPivot.rotation.set(0.12, 0, 0);

      if (r.tag) {
        if (r.tag.nameEl.textContent !== r.name) r.tag.nameEl.textContent = r.name;
        const headPt = { x: r.renderPos.x, y: r.renderPos.y + 1.65, z: r.renderPos.z };
        const occluded = !player.isSpectator?.() && raycastSegmentWorld(camera.position, headPt, arena, []) !== null;
        projVec.set(r.renderPos.x, r.renderPos.y + 2.35, r.renderPos.z).project(camera);
        if (occluded || projVec.z > 1 || projVec.z < -1) r.tag.el.style.display = 'none';
        else {
          r.tag.el.style.display = 'flex';
          r.tag.el.style.left = `${(projVec.x * 0.5 + 0.5) * w}px`; r.tag.el.style.top = `${(-projVec.y * 0.5 + 0.5) * h}px`;
          if (r.tag.shWrap) { r.tag.shWrap.style.display = r.shield > 0 ? 'block' : 'none'; if (r.shield > 0) r.tag.shFill.style.width = `${Math.min(100, (r.shield / 50) * 100)}%`; }
          r.tag.hpFill.style.width = `${Math.max(0, Math.min(100, r.hp))}%`; r.tag.hpTrail.style.width = `${Math.max(0, Math.min(100, r.trailHp))}%`;
          const hpTxt = String(Math.max(0, Math.round(r.hp)));
          if (r.tag.hpNum.textContent !== hpTxt) r.tag.hpNum.textContent = hpTxt;
          r.tag.dmgEl.classList.toggle('visible', r.dmgTimer > 0);
          if (r.dmgTimer > 0) r.tag.dmgEl.textContent = `-${Math.round(r.lastDmg)}`;
        }
      }
    }
  }

  return {
    update, isInMatch: () => inMatch, getSelfId: () => myId(), getRoomState: () => roomState,
    getRemoteHitboxes: () => { if (!inMatch) return []; const a = []; for (const r of remotes.values()) if (r.alive) a.push(r.hitbox); return a; },
    sendParryStart: () => { if (inMatch) socket.emit('combat:parryStart'); },
    sendMelee: (targetId, weapon, point, dir) => { if (inMatch) socket.emit('combat:melee', { targetId, weapon, point, dir }); },
    sendProjectileFire: (weapon, origin, vel, charge = 1) => { if (inMatch) socket.emit('combat:projectileFire', { weapon, origin, vel, charge }); },
    sendProjectileHit: (targetId, weapon, charge, point, dir) => { if (inMatch) socket.emit('combat:projectileHit', { targetId, weapon, charge, point, dir }); },
    sendCannonFire: (cannonId, origin, vel, yaw, pitch) => { if (inMatch) socket.emit('combat:cannonFire', { cannonId, origin, vel, yaw, pitch }); },
    sendCannonLaunch: (cannonId, origin, vel, yaw, pitch) => { if (inMatch) socket.emit('combat:cannonLaunch', { cannonId, origin, vel, yaw, pitch }); },
    sendCannonExplode: (cannonId, point) => { if (inMatch) socket.emit('combat:cannonExplode', { cannonId, point }); },
    sendLogTrigger: (logId) => { if (inMatch) socket.emit('combat:logTrigger', { logId }); },
    setCannonHandlers: (h) => { cannonHandlers = h || {}; },
    setLogHandlers: (h) => { logHandlers = h || {}; },
    createRoom: (nickname, code) => new Promise((res) => socket.emit('room:create', { nickname, code }, res)),
    joinRoom: (code, nickname) => new Promise((res) => socket.emit('room:join', { code, nickname }, res)),
    leaveRoom: () => {
      inMatch = false; clearRemotes(); lastServerProtected = false; arena.setDummiesVisible(true);
      player.setOnlineMode(false, null); player.setSpectator(false); player.setSpawnProtect?.(0);
      weapons.setCombatEnabled(true); weapons.setWeaponMode('ALL');
      return new Promise((res) => socket.emit('room:leave', res));
    },
    updateSettings: (patch) => new Promise((res) => socket.emit('room:updateSettings', patch, res)),
    switchTeam: (team) => new Promise((res) => socket.emit('room:switchTeam', { team }, res)),
    toggleReady: () => new Promise((res) => socket.emit('room:toggleReady', res)),
    startMatch: () => new Promise((res) => socket.emit('room:startMatch', res)),
    rematch: () => new Promise((res) => socket.emit('room:rematch', res)),
    returnToLobby: () => new Promise((res) => socket.emit('room:returnLobby', res)),
  };
}
