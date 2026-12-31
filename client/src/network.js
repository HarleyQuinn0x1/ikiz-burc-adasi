import * as THREE from 'three';
import { io } from 'socket.io-client';
import { raycastSegmentWorld } from './physics.js';
import { buildKnightMesh, getKnightAssets } from './knightMesh.js';

const SEND_INTERVAL = 0.05; // 20 Hz client updates
const PING_INTERVAL = 2.0;
const MAP_VERSION = '2026-12-31-v14';

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

export function createNetwork(scene, camera, arena, player, weapons, ui, audio, props, showcase, maps, gadgets) {
  const socket = io({ autoConnect: true, reconnectionAttempts: 8 });
  const nametagsLayer = typeof document !== 'undefined' ? document.getElementById('nametags-layer') : null;
  const projVec = new THREE.Vector3();
  const { shared } = getKnightAssets();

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
  let sendAccum = 0, pingAccum = 0, currentPing = 0, cannonHandlers = {}, logHandlers = {}, fxTime = 0;
  let freezeGuardUntil = 0, pendingDuelSpec = false, settingsRef = null, csMod = null;
  const isCsRoom = () => (roomState?.settings?.gameType || 'medieval') === 'cs';
  const myId = () => socket.id || selfId;
  const disposeRemote = (r) => { scene.remove(r.mesh.root); r.mesh.teamMat.dispose(); r.mesh.hitBoxMat.dispose(); r.tag?.el.remove(); };
  const clearRemotes = () => { for (const r of remotes.values()) disposeRemote(r); remotes.clear(); };

  function upsertRemote(p) {
    let r = remotes.get(p.id);
    const nextSkin = p.skin || (p.team === 'red' ? 'k_kamuflaj' : 'j_asayis');
    if (r && r.skin !== nextSkin) { disposeRemote(r); remotes.delete(p.id); r = null; }
    if (!r) {
      const mesh = buildKnightMesh(scene, p.color || '#2b6cb0', p.team || 'ffa', { hat: p.hat || 'none', skin: nextSkin });
      const tag = createNameTag(p.name, p.color || '#2b6cb0');
      r = {
        id: p.id, name: p.name, team: p.team, color: p.color, skin: nextSkin, mesh, tag,
        renderPos: { x: p.x, y: p.y, z: p.z }, targetPos: { x: p.x, y: p.y, z: p.z },
        hitbox: { id: p.id, alive: p.alive !== false, position: null, isRemote: true },
        renderYaw: p.yaw || 0, targetYaw: p.yaw || 0, stride: 0,
        hp: p.hp ?? 100, trailHp: p.hp ?? 100, shield: p.shield || 0, protected: Boolean(p.protected),
        hitFlash: 0, dmgTimer: 0, lastDmg: 0, alive: p.alive !== false, weaponSlot: p.weaponSlot ?? -1,
        swinging: false, parrying: false, stunned: false, burning: false, taunting: false, carryingFlag: null,
        hat: p.hat || 'none', hasCrown: Boolean(p.hasCrown),
      };
      r.hitbox.position = r.renderPos;
      mesh.root.position.set(p.x, p.y, p.z); mesh.root.rotation.y = p.yaw || 0;
      remotes.set(p.id, r);
    }
    r.name = p.name; r.team = p.team;
    if (r.color !== p.color) { r.color = p.color; r.mesh.teamMat.color.set(p.color); r.mesh.teamMat.emissive.set(p.color); if (r.tag) r.tag.dot.style.background = p.color; }
    if (Number.isFinite(p.x)) r.targetPos.x = p.x;
    if (Number.isFinite(p.y)) r.targetPos.y = p.y;
    if (Number.isFinite(p.z)) r.targetPos.z = p.z;
    if (Number.isFinite(p.yaw)) r.targetYaw = p.yaw;
    r.hp = p.hp ?? 100; r.shield = p.shield || 0; r.protected = Boolean(p.protected);
    r.alive = p.alive !== false; r.hitbox.alive = r.alive; r.weaponSlot = p.weaponSlot ?? -1;
    r.swinging = Boolean(p.swinging); r.parrying = Boolean(p.parrying); r.stunned = Boolean(p.stunned);
    r.burning = Boolean(p.burning); r.taunting = Boolean(p.taunting); r.carryingFlag = p.carryingFlag || null;
    r.hat = p.hat || 'none'; r.hasCrown = Boolean(p.hasCrown);
    r.mesh.applyCosmetics?.(r.hat);
  }

  function applySpawn(spawn) {
    if (!spawn) return;
    player.setPositionAndYaw(spawn.x, spawn.y, spawn.z, spawn.yaw ?? 0);
    player.setHealth(100); player.setShield?.(0); player.setSpawnProtect?.(3.0); lastServerProtected = true;
    player.setSpectator(false); player.setStunned(0); player.setFlagCarrying?.(false);
    const cs = isCsRoom();
    weapons.setFlagLocked?.(false); weapons.setCombatEnabled(!cs); csMod?.csWeapons?.setEnabled?.(cs);
  }

  function startMatchLocally(data) {
    inMatch = true; localAlive = true; roomState = data.room; clearRemotes(); showcase?.hideLobbyPreview?.(); showcase?.hideTop4?.();
    const cs = (data.room.settings.gameType || 'medieval') === 'cs', isDuel = Boolean(data.room.settings.mode?.startsWith('DUEL_'));
    csMod?.onSwitchGame?.(cs ? 'cs' : 'medieval');
    arena.setDummiesVisible(false); csMod?.csArena?.setDummiesVisible?.(false);
    if (cs) {
      csMod?.csGrenades?.resetAll?.(); player.setMaxShield?.(100); csMod?.csShopUI?.setOnlineCsActive?.(data.room.settings.mode !== 'FFA');
      if (data.cs) { csMod?.csWeapons?.syncInventory?.({ ownedSlots: [0], csNades: { he: 0, flash: 0, smoke: 0 }, weaponSlot: 0, refillAmmo: true }); }
      else csMod?.csWeapons?.resetLoadout?.(data.room.settings.weaponMode);
    }
    else {
      weapons.setWeaponMode(data.room.settings.weaponMode); weapons.resetInventory(true);
      maps?.setCrumblingBridge?.(Boolean(data.room.settings.crumblingBridge)); maps?.syncBridgeTiles?.(data.bridge || []);
      maps?.setMajorBat?.(data.majorBat || null); maps?.setWeather?.(data.weather || 'day');
      gadgets?.resetAll?.(); gadgets?.setPavises?.(data.pavises || []);
      arena.setPickups?.(data.pickups || []); arena.setHearts?.(data.hearts || []); arena.setShield?.(isDuel ? null : data.shield);
    }
    props?.setFlags?.(data.flags || null); ui.updateCtfHUD?.(data.flags || null); ui.setDuelMode?.(isDuel); ui.setCrownBadge?.(false);
    logHandlers.onReset?.(); cannonHandlers.onReset?.();
    player.setOnlineMode(true, () => socket.emit('player:pitFall')); player.setPlayable?.(true); applySpawn(data.spawns?.[myId()]);
    ui.enterMatchUI(data.room); ui.setSpectatorBanner(false); ui.setRoundBanner('');
    if (!player.isBotTestMode?.()) player.requestLock();
  }

  socket.on('server:version', (d) => { if (d?.version && d.version !== MAP_VERSION && typeof window !== 'undefined') window.location.reload(); });
  socket.on('connect', () => { selfId = socket.id; ui.setConnectionStatus(true); });
  socket.on('disconnect', () => { ui.setConnectionStatus(false); });
  socket.on('room:state', (state) => {
    roomState = state;
    if (state.status === 'lobby') {
      inMatch = false; clearRemotes(); lastServerProtected = false; showcase?.hideTop4?.();
      player.setOnlineMode(false, null); player.setPlayable?.(false); player.setSpectator(false); player.setSpawnProtect?.(0);
      player.setFlagCarrying?.(false); weapons.setFlagLocked?.(false);
      const gt = state.settings.gameType || 'medieval', cs = gt === 'cs';
      csMod?.onSwitchGame?.(gt); csMod?.csShopUI?.setOnlineCsActive?.(false); weapons.setCombatEnabled(false); weapons.setWeaponMode('ALL'); csMod?.csWeapons?.setEnabled?.(false); csMod?.csGrenades?.resetAll?.();
      arena.setDummiesVisible(false); csMod?.csArena?.setDummiesVisible?.(false);
      maps?.setWeather?.('day'); gadgets?.resetAll?.(); props?.resetSolo?.(); ui.updateCtfHUD?.(null); ui.setCrownBadge?.(false);
      if (document.pointerLockElement) document.exitPointerLock?.();
      const me = state.players.find((p) => p.id === myId());
      const prefs = settingsRef?.syncTeamSkins?.(me?.team || 'blue') || { hat: me?.hat || 'none', skin: me?.skin || 'j_asayis' };
      showcase?.showLobbyPreview?.({ team: me?.team || 'blue', color: me?.color || '#2b6cb0', hat: prefs.hat, skin: prefs.skin, isCs: cs, anchor: cs ? csMod?.csArena?.previewAnchor : null });
      ui.showLobby(state, myId());
    } else ui.updateLobbySilent?.(state, myId());
  });
  socket.on('match:start', (data) => startMatchLocally(data));
  socket.on('match:roundStart', (data) => {
    if (!roomState) return;
    localAlive = true; roomState.round = data.round; roomState.scores = data.scores;
    const isDuel = Boolean(roomState.settings.mode?.startsWith('DUEL_'));
    showcase?.stopFreezeCam?.(false);
    if (isCsRoom()) { csMod?.csGrenades?.resetAll?.(); csMod?.csWeapons?.resetLoadout?.(roomState.settings.weaponMode); }
    else {
      weapons.resetInventory(true); gadgets?.resetAll?.(); gadgets?.setPavises?.(data.pavises || []);
      maps?.setCrumblingBridge?.(Boolean(roomState.settings.crumblingBridge)); maps?.syncBridgeTiles?.(data.bridge || []);
      maps?.setMajorBat?.(data.majorBat || null); maps?.setWeather?.(data.weather || 'day');
      arena.setPickups?.(data.pickups || []); arena.setHearts?.(data.hearts || []); arena.setShield?.(isDuel ? null : data.shield);
    }
    props?.setFlags?.(data.flags || null); ui.updateCtfHUD?.(data.flags || null); ui.setDuelMode?.(isDuel);
    logHandlers.onReset?.(); cannonHandlers.onReset?.();
    applySpawn(data.spawns?.[myId()]); ui.setSpectatorBanner(false); ui.setRoundBanner(`Raund ${data.round} Başladı!`, 1200);
  });
  socket.on('loot:sync', (d) => arena.setPickups?.(d.pickups || [])); socket.on('hearts:sync', (d) => arena.setHearts?.(d.hearts || [])); socket.on('shield:sync', (d) => arena.setShield?.(d.shield));
  socket.on('bridge:sync', (d) => maps?.syncBridgeTiles?.(d.tiles || [])); socket.on('majorBat:sync', (d) => maps?.setMajorBat?.(d.majorBat || null));
  socket.on('majorBat:picked', (d) => { maps?.setMajorBat?.(d.majorBat || null); if (d.playerId === myId()) { weapons.grantWeapon(4, true); audio?.playPickup?.(); ui.showCombatBanner?.('⚾ MAJÖR SOPASI ALDIN! (Tek Kullanımlık)', true); } });
  socket.on('majorBat:consumed', (d) => { if (!d?.playerId || d.playerId === myId()) weapons.consumeMajorBat?.(); });
  socket.on('cs:tracer', (d) => { if (inMatch && d.ownerId !== myId()) { csMod?.csWeapons?.spawnTracer?.(d.origin, d.endPoint); (d.weapon === 'awp' ? csMod?.csAudio?.playAwpShot : d.weapon === 'rifle' ? csMod?.csAudio?.playRifleShot : d.weapon === 'smg' ? csMod?.csAudio?.playSmgShot : csMod?.csAudio?.playPistolShot)?.(); } });
  socket.on('cs:grenadeSpawn', (d) => { if (inMatch) csMod?.csGrenades?.spawnGrenade?.(d); });
  socket.on('cs:heExplode', (d) => { if (inMatch && d?.point) csMod?.csGrenades?.spawnBoom?.(d.point); });
  socket.on('cs:phase', (d) => { if (inMatch && d?.cs) csMod?.csShopUI?.applyCsSnapshot?.({ cs: d.cs, scores: d.scores, selfId: myId() }); });
  socket.on('cs:sideVoteSync', (d) => csMod?.csShopUI?.onSideVotes?.(d)); socket.on('cs:invSync', (d) => csMod?.csShopUI?.onInvSync?.(d)); socket.on('cs:roundEnd', (d) => csMod?.csShopUI?.onRoundEnd?.(d));
  socket.on('cs:roundStart', (d) => {
    if (!inMatch || !d) return; localAlive = true; roomState.round = d.round; roomState.scores = d.scores;
    showcase?.stopFreezeCam?.(false); csMod?.csGrenades?.resetAll?.(); csMod?.csShopUI?.closeBuyMenu?.(false);
    const inv = d.invMap?.[myId()]; applySpawn(d.spawns?.[myId()]);
    if (inv) { player.setMaxShield?.(100); player.setShield?.(inv.shield || 0); csMod?.csWeapons?.syncInventory?.({ ownedSlots: inv.ownedSlots, csNades: inv.csNades, weaponSlot: inv.weaponSlot, refillAmmo: true }); }
    if (d.cs) csMod?.csShopUI?.applyCsSnapshot?.({ cs: d.cs, scores: d.scores, me: { team: roomState.players.find((x) => x.id === myId())?.team, money: inv?.money, helmet: inv?.helmet, alive: true }, selfId: myId() });
  });
  socket.on('weather:change', (d) => { maps?.setWeather?.(d.weather); audio?.playWeatherShift?.(); if (d.text) ui.showCombatBanner?.(d.text, true); });
  socket.on('combat:smokeSpawn', (d) => gadgets?.spawnRemoteSmoke?.(d)); socket.on('combat:paviseSync', (d) => gadgets?.setPavises?.(d.pavises || [])); socket.on('combat:paviseBreak', (d) => gadgets?.onPaviseBreak?.(d));
  socket.on('ctf:sync', (d) => {
    props?.setFlags?.(d.flags); ui.updateCtfHUD?.(d.flags);
    const carrying = Boolean(d.flags && (d.flags.blue?.carrierId === myId() || d.flags.red?.carrierId === myId()));
    player.setFlagCarrying?.(carrying); weapons.setFlagLocked?.(carrying);
  });
  socket.on('ctf:event', (d) => { audio?.playFlagEvent?.(d.type === 'captured'); if (d.text) ui.showCombatBanner?.(d.text, d.type === 'captured' || d.type === 'taken'); });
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
    inMatch = false; lastServerProtected = false; clearRemotes();
    player.setPlayable?.(false); player.setSpawnProtect?.(0); player.setFlagCarrying?.(false);
    player.setFlagCarrying?.(false); weapons.setFlagLocked?.(false); weapons.setCombatEnabled(false); csMod?.csWeapons?.setEnabled?.(false); player.setSpectator(false);
    ui.setCrownBadge?.(false);
    if (document.pointerLockElement) document.exitPointerLock?.();
    showcase?.hideLobbyPreview?.(); showcase?.showTop4?.(data.top4 || []);
    ui.showMatchOver(data, roomState?.hostId === myId());
  });
  socket.on('player:respawn', (d) => {
    if (d.playerId === myId()) { localAlive = true; showcase?.stopFreezeCam?.(false); weapons.resetInventory(true); applySpawn(d.spawn); ui.setSpectatorBanner(false); }
  });
  socket.on('combat:cannonSpawn', (d) => cannonHandlers.onSpawn?.(d)); socket.on('combat:cannonLaunch', (d) => cannonHandlers.onLaunch?.(d)); socket.on('combat:explosion', (d) => cannonHandlers.onExplosion?.(d));
  socket.on('combat:logSpawn', (d) => logHandlers.onSpawn?.(d)); socket.on('combat:javelinPicked', (d) => weapons.onRemoteJavelinPicked?.(d));
  socket.on('combat:taunt', (d) => { audio?.playWarHorn?.(); if (d.playerId !== myId()) ui.showCombatBanner?.(`📯 ${d.name} savaş borazanı çaldı!`, false); });

  socket.on('game:snapshot', (snap) => {
    if (!inMatch) return;
    const id = myId(), isDuel = snap.mode?.startsWith('DUEL_'), seen = new Set();
    if (isDuel || (isCsRoom() && snap.cs)) { /* handled below */ }
    for (const p of snap.players) {
      if (p.id === id) {
        if (isCsRoom() && snap.cs) csMod?.csShopUI?.applyCsSnapshot?.({ cs: snap.cs, scores: snap.scores, me: p, selfId: id });
        player.setHealth(p.hp); player.setShield?.(isDuel ? 0 : (p.shield || 0));
        ui.setCrownBadge?.(Boolean(p.hasCrown));
        const prot = Boolean(p.protected);
        if (prot && !lastServerProtected) player.setSpawnProtect?.(3.0);
        else if (!prot && lastServerProtected) player.setSpawnProtect?.(0);
        lastServerProtected = prot;
        if (!p.alive) {
          if (weapons.getState().activeSlot !== -1 || weapons.getOwnedSlots().length > 0) weapons.resetInventory(false);
          weapons.setCombatEnabled(false); csMod?.csWeapons?.setEnabled?.(false); player.setFlagCarrying?.(false); weapons.setFlagLocked?.(false);
          if ((isDuel || Boolean(snap.cs)) && !player.isSpectator() && !showcase?.isFreezeActive?.() && performance.now() >= freezeGuardUntil) { player.setSpectator(true); ui.setSpectatorBanner(true); }
          else if (localAlive && !isDuel && !snap.cs) ui.setRoundBanner('Öldün! 3sn içinde doğuyorsun...', 2800);
          localAlive = false;
        } else if (!localAlive || player.isSpectator()) {
          localAlive = true; player.setSpectator(false); const cs = isCsRoom(); weapons.setCombatEnabled(!cs); csMod?.csWeapons?.setEnabled?.(cs); ui.setSpectatorBanner(false);
        }
        continue;
      }
      seen.add(p.id); upsertRemote(p);
    }
    for (const [rid, r] of remotes.entries()) { if (!seen.has(rid)) { disposeRemote(r); remotes.delete(rid); } }
    ui.updateMatchHUD(snap); ui.updateScoreboard(snap.players, snap.mode, id);
  });

  socket.on('combat:hit', (data) => {
    if (data.weapon === 'major_bat') audio?.playMajorBatClang?.();
    if (data.victimId === myId()) {
      player.setHealth(data.hp); player.setShield?.(data.shield ?? 0); ui.triggerSelfDamage?.(data.damage, data.hp);
      if (data.weapon === 'major_bat') player.launchPad?.(data.knockback?.x || 0, data.knockback?.y || 14, data.knockback?.z || 0);
      else player.applyImpulse(data.knockback?.x || 0, data.knockback?.y || 0, data.knockback?.z || 0);
      player.addShake(data.weapon === 'log' || data.weapon === 'major_bat' ? 0.38 : 0.26, data.weapon === 'log' || data.weapon === 'major_bat' ? 0.24 : 0.16);
      if (data.weapon === 'log') audio?.playLogImpact?.(); else if (data.weapon !== 'major_bat') audio?.playDamageTaken?.();
    } else {
      const rv = remotes.get(data.victimId);
      if (rv) { rv.hitFlash = 0.22; rv.lastDmg = data.damage; rv.dmgTimer = 0.95; rv.hp = data.hp; rv.shield = data.shield ?? 0; }
      if (data.attackerId === myId()) {
        ui.flashHitmarker(Boolean(data.headshot));
        if (data.headshot) audio?.playHeadshotDing?.(); else audio?.playHitMarker();
        const pt = data.point || (rv ? { x: rv.renderPos.x, y: rv.renderPos.y + 1.5, z: rv.renderPos.z } : null);
        if (pt) {
          projVec.set(pt.x, pt.y + 0.35, pt.z).project(camera);
          if (projVec.z >= -1 && projVec.z <= 1) ui.spawnDamageNumber?.((projVec.x * 0.5 + 0.5) * window.innerWidth, (-projVec.y * 0.5 + 0.5) * window.innerHeight, data.damage, data.headshot || data.damage >= 50 ? 'crit' : 'normal');
        }
      }
    }
  });
  socket.on('combat:parry', (data) => {
    if (data.defenderId === myId()) weapons.onParrySuccess(data.point);
    else if (data.attackerId === myId()) { player.setStunned(0.6); player.addShake(0.32, 0.2); audio?.playParry(); ui.showCombatBanner('PARRY YEDİN! (600ms Sersem)', false); }
    else audio?.playMetalClang(1.0);
  });
  socket.on('combat:deflect', (d) => {
    weapons.spawnSparks(d.point, d.perfect ? 20 : 12, false);
    audio?.playDeflect?.(Boolean(d.perfect));
    if (d.defenderId === myId()) {
      ui.flashHitmarker?.(true);
      if (d.perfect) { player.addStamina?.(20); ui.showCombatBanner?.('⚡ MÜKEMMEL SAVUŞTURMA! (Geri Sekti!)', true); if (d.vel) weapons.spawnReflectedProjectile?.(d.origin, d.vel, d.weapon, Boolean(d.flaming)); }
      else ui.showCombatBanner?.('⚔️ OK SAVUŞTURULDU!', true);
    } else if (d.perfect && d.vel) weapons.spawnVisualProjectile(d.origin, d.vel, d.weapon === 'crossbow', d.weapon, Boolean(d.flaming));
  });
  socket.on('combat:projectileSpawn', (data) => {
    if (!inMatch || data.ownerId === myId()) return;
    weapons.spawnVisualProjectile(data.origin, data.vel, data.weapon === 'crossbow', data.weapon, Boolean(data.flaming));
    if (data.weapon === 'crossbow') audio?.playCrossbowFire();
    else if (data.weapon === 'javelin') audio?.playJavelinThrow?.();
    else audio?.playArrowRelease(0.8);
  });
  socket.on('combat:kill', (data) => {
    const rv = remotes.get(data.victimId);
    if (rv) showcase?.spawnRagdoll?.({ x: rv.renderPos.x, y: rv.renderPos.y, z: rv.renderPos.z, yaw: rv.renderYaw, color: rv.color, team: rv.team, hat: rv.hat, skin: rv.skin, knockback: data.knockback, headshot: Boolean(data.headshot) });
    if (data.victimId === myId()) {
      weapons.resetInventory(false); weapons.setCombatEnabled(false); csMod?.csWeapons?.setEnabled?.(false); player.setFlagCarrying?.(false); weapons.setFlagLocked?.(false);
      if (data.killerId && data.killerId !== myId()) {
        const startPos = { x: player.state.position.x, y: player.state.position.y + 1.62, z: player.state.position.z };
        freezeGuardUntil = performance.now() + 2400; pendingDuelSpec = Boolean(roomState?.settings?.mode?.startsWith('DUEL_'));
        player.setSpectator(false); ui.setSpectatorBanner(false);
        showcase?.startFreezeCam?.({
          startPos, getKillerPos: () => remotes.get(data.killerId)?.renderPos || data.killerPos,
          killerPos: data.killerPos, killerName: data.killerName, funnyText: data.funnyText, arena,
          onDone: () => { if (pendingDuelSpec && !localAlive) { player.setSpectator(true); ui.setSpectatorBanner(true); } pendingDuelSpec = false; },
        });
      }
    }
    if (data.killerId === myId() && (data.headshot || data.bountyKill || data.weapon === 'javelin')) ui.showCombatBanner?.(data.funnyText, true);
    ui.addKillFeed(data);
  });

  function update(dt) {
    if (!inMatch) return;
    fxTime += dt; sendAccum += dt;
    if (sendAccum >= SEND_INTERVAL) {
      sendAccum = 0; const tr = player.getTransform(), ws = isCsRoom() ? (csMod?.csWeapons?.getState?.() || weapons.getState()) : weapons.getState();
      socket.volatile.emit('player:state', { x: tr.x, y: tr.y, z: tr.z, yaw: tr.yaw, pitch: tr.pitch, onGround: tr.onGround, weaponSlot: ws.activeSlot, swinging: ws.swinging, parrying: ws.parryTimer > 0, bowCharge: ws.bowCharge });
    }
    pingAccum += dt;
    if (pingAccum >= PING_INTERVAL) { pingAccum = 0; const t0 = performance.now(); socket.emit('ping:check', currentPing, () => { currentPing = Math.round(performance.now() - t0); }); }

    const alpha = 1 - Math.exp(-16 * dt), w = window.innerWidth, h = window.innerHeight;
    for (const r of remotes.values()) {
      r.mesh.root.visible = r.alive;
      if (!r.alive) { if (r.tag) r.tag.el.style.display = 'none'; continue; }
      const dx = r.targetPos.x - r.renderPos.x, dz = r.targetPos.z - r.renderPos.z, horizStep = Math.hypot(dx, dz);
      r.renderPos.x += dx * alpha; r.renderPos.y += (r.targetPos.y - r.renderPos.y) * alpha; r.renderPos.z += dz * alpha;
      r.renderYaw = lerpAngle(r.renderYaw, r.targetYaw, alpha);
      r.mesh.root.position.set(r.renderPos.x, r.renderPos.y, r.renderPos.z); r.mesh.root.rotation.y = r.renderYaw;
      r.mesh.setHeldWeapon?.(r.weaponSlot, isCsRoom());
      r.stride += horizStep * 2.4;
      const legSwing = Math.sin(r.stride) * Math.min(0.65, horizStep * 5.0);
      r.mesh.leftLeg.rotation.x = legSwing; r.mesh.rightLeg.rotation.x = -legSwing;
      r.mesh.stunRing.visible = r.stunned;
      r.mesh.crownGroup.visible = r.hasCrown;
      if (r.hasCrown) { r.mesh.crownGroup.rotation.y += dt * 1.8; r.mesh.crownGroup.position.y = 2.22 + Math.sin(fxTime * 3.5) * 0.08; }
      r.mesh.burnFlame.visible = r.burning; if (r.burning) { r.mesh.burnFlame.scale.set(1, 0.85 + Math.sin(fxTime * 18) * 0.25, 1); r.mesh.burnFlame.rotation.y += dt * 8; }
      r.mesh.setBackFlag(r.carryingFlag); if (r.carryingFlag) r.mesh.backFlagCloth.rotation.y = Math.sin(fxTime * 5) * 0.2;
      r.mesh.hornMesh.visible = r.taunting;
      if (r.hitFlash > 0) r.hitFlash = Math.max(0, r.hitFlash - dt);
      if (r.hitFlash > 0) { r.mesh.hitBox.visible = true; r.mesh.hitBox.material = r.mesh.hitBoxMat; r.mesh.hitBoxMat.opacity = Math.min(0.46, r.hitFlash * 2.1); }
      else if (r.protected) { r.mesh.hitBox.visible = true; r.mesh.hitBox.material = shared.protectMat; }
      else r.mesh.hitBox.visible = false;
      r.trailHp = r.hp > r.trailHp ? r.hp : r.trailHp + (r.hp - r.trailHp) * Math.min(1, dt * 4.5);
      if (r.dmgTimer > 0) r.dmgTimer = Math.max(0, r.dmgTimer - dt);
      if (r.stunned) r.mesh.armPivot.rotation.set(-0.75, -0.5, 0);
      else if (r.taunting) r.mesh.armPivot.rotation.set(-2.2, 0.2, 0.2);
      else if (r.parrying) r.mesh.armPivot.rotation.set(0.95, 0.4, 0.85);
      else if (r.swinging) r.mesh.armPivot.rotation.set(1.25, -0.45, 0);
      else r.mesh.armPivot.rotation.set(0.12, 0, 0);
      if (r.tag) {
        const display = r.hasCrown ? `👑 ${r.name}` : r.name;
        if (r.tag.nameEl.textContent !== display) r.tag.nameEl.textContent = display;
        r.tag.el.classList.toggle('crowned', r.hasCrown);
        const headPt = { x: r.renderPos.x, y: r.renderPos.y + 1.65, z: r.renderPos.z };
        const activeWorld = isCsRoom() ? (csMod?.csArena || arena) : arena;
        const occluded = (!player.isSpectator?.() && raycastSegmentWorld(camera.position, headPt, activeWorld, []) !== null) || Boolean(gadgets?.isSegmentInSmoke?.(camera.position, headPt)) || Boolean(csMod?.csGrenades?.isSegmentInSmoke?.(camera.position, headPt));
        projVec.set(r.renderPos.x, r.renderPos.y + 2.35, r.renderPos.z).project(camera);
        if (occluded || projVec.z > 1 || projVec.z < -1) r.tag.el.style.display = 'none';
        else {
          r.tag.el.style.display = 'flex'; r.tag.el.style.left = `${(projVec.x * 0.5 + 0.5) * w}px`; r.tag.el.style.top = `${(-projVec.y * 0.5 + 0.5) * h}px`;
          if (r.tag.shWrap) { r.tag.shWrap.style.display = r.shield > 0 ? 'block' : 'none'; if (r.shield > 0) r.tag.shFill.style.width = `${Math.min(100, (r.shield / 50) * 100)}%`; }
          r.tag.hpFill.style.width = `${Math.max(0, Math.min(100, r.hp))}%`; r.tag.hpTrail.style.width = `${Math.max(0, Math.min(100, r.trailHp))}%`;
          const hpTxt = String(Math.max(0, Math.round(r.hp))); if (r.tag.hpNum.textContent !== hpTxt) r.tag.hpNum.textContent = hpTxt;
          r.tag.dmgEl.classList.toggle('visible', r.dmgTimer > 0); if (r.dmgTimer > 0) r.tag.dmgEl.textContent = `-${Math.round(r.lastDmg)}`;
        }
      }
    }
  }

  return {
    update, isInMatch: () => inMatch, getSelfId: () => myId(), getRoomState: () => roomState,
    getRemoteHitboxes: () => { if (!inMatch) return []; const a = []; for (const r of remotes.values()) if (r.alive) a.push(r.hitbox); return a; },
    sendParryStart: () => { if (inMatch) socket.emit('combat:parryStart'); },
    sendMelee: (targetId, weapon, point, dir) => { if (inMatch) socket.emit('combat:melee', { targetId, weapon, point, dir }); },
    sendProjectileFire: (weapon, origin, vel, charge = 1, flaming = false, javelinId = null) => { if (inMatch) socket.emit('combat:projectileFire', { weapon, origin, vel, charge, flaming, javelinId }); },
    sendProjectileHit: (targetId, weapon, charge, point, dir, flaming = false, deflected = false, javelinId = null) => { if (inMatch) socket.emit('combat:projectileHit', { targetId, weapon, charge, point, dir, flaming, deflected, javelinId }); },
    sendJavelinPickup: (javelinId) => { if (inMatch) socket.emit('combat:javelinPickup', { javelinId }); },
    sendTaunt: () => { if (inMatch) socket.emit('combat:taunt'); },
    sendSmokeThrow: (origin, vel) => (inMatch ? new Promise((res) => socket.emit('combat:smokeThrow', { origin, vel }, res)) : Promise.resolve({ ok: false })),
    sendPavisePlace: (x, y, z, yaw) => (inMatch ? new Promise((res) => socket.emit('combat:pavisePlace', { x, y, z, yaw }, res)) : Promise.resolve({ ok: false })),
    sendPaviseHit: (paviseId, damage, weapon) => { if (inMatch) socket.emit('combat:paviseHit', { paviseId, damage, weapon }); },
    setCosmetics: (hat, skin) => { socket.emit('room:setCosmetics', { hat, skin }); },
    setSettingsRef: (s) => { settingsRef = s; },
    setCsModules: (m) => { csMod = m; },
    sendCsShoot: (p) => { if (inMatch) socket.emit('cs:shoot', p); }, sendCsKnife: (p) => { if (inMatch) socket.emit('cs:knife', p); },
    sendCsBuy: (itemId) => (inMatch ? new Promise((res) => socket.emit('cs:buy', { itemId }, res)) : Promise.resolve({ ok: false })),
    sendCsSideVote: (side) => { if (inMatch) socket.emit('cs:sideVote', { side }); },
    sendCsGrenadeThrow: (kind, origin, vel) => { if (inMatch) socket.emit('cs:grenadeThrow', { kind, origin, vel }); },
    sendCsHeExplode: (id, point) => { if (inMatch) socket.emit('cs:heExplode', { id, point }); },
    sendCannonFire: (cannonId, origin, vel, yaw, pitch) => { if (inMatch) socket.emit('combat:cannonFire', { cannonId, origin, vel, yaw, pitch }); }, sendCannonLaunch: (cannonId, origin, vel, yaw, pitch) => { if (inMatch) socket.emit('combat:cannonLaunch', { cannonId, origin, vel, yaw, pitch }); },
    sendCannonExplode: (cannonId, point) => { if (inMatch) socket.emit('combat:cannonExplode', { cannonId, point }); }, sendLogTrigger: (logId) => { if (inMatch) socket.emit('combat:logTrigger', { logId }); },
    setCannonHandlers: (h) => { cannonHandlers = h || {}; }, setLogHandlers: (h) => { logHandlers = h || {}; },
    createRoom: (nickname, code, gameType = 'medieval') => new Promise((res) => socket.emit('room:create', { nickname, code, gameType }, res)), joinRoom: (code, nickname) => new Promise((res) => socket.emit('room:join', { code, nickname }, res)),
    leaveRoom: () => {
      inMatch = false; clearRemotes(); lastServerProtected = false; arena.setDummiesVisible(true); showcase?.hideLobbyPreview?.(); showcase?.hideTop4?.();
      player.setOnlineMode(false, null); player.setSpectator(false); player.setSpawnProtect?.(0); player.setFlagCarrying?.(false);
      weapons.setFlagLocked?.(false); weapons.setCombatEnabled(true); weapons.setWeaponMode('ALL'); maps?.setWeather?.('day');
      gadgets?.resetAll?.(); props?.resetSolo?.(); ui.updateCtfHUD?.(null); ui.setCrownBadge?.(false);
      return new Promise((res) => socket.emit('room:leave', res));
    },
    updateSettings: (patch) => new Promise((res) => socket.emit('room:updateSettings', patch, res)), switchTeam: (team) => new Promise((res) => socket.emit('room:switchTeam', { team }, res)),
    toggleReady: () => new Promise((res) => socket.emit('room:toggleReady', res)), startMatch: () => new Promise((res) => socket.emit('room:startMatch', res)),
    rematch: () => new Promise((res) => socket.emit('room:rematch', res)), returnToLobby: () => new Promise((res) => socket.emit('room:returnLobby', res)),
  };
}
