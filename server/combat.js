import {
  CANNON_COOLDOWN_MS, CANNON_SPOTS, LOG_COOLDOWN_MS, LOG_DAMAGE, LOG_SPOTS,
  WEAPON_NAME_BY_SLOT, evaluateMatchProgress, getMode, isWeaponAllowed,
} from './gameModes.js';
import { JAVELIN_COOLDOWN_MS, applyBurn, buildKillMessage, dropFlagForPlayer } from './features.js';
import { updateCrownLeader } from './tactics.js';
import { isCsCompetitive, onCsKillReward } from './csMatch.js';

export const PARRY_WINDOW_MS = 280;
export const PERFECT_PARRY_MS = 130;
export const PARRY_STUN_MS = 600;
export const RESPAWN_DELAY_MS = 3000;
export const PIT_CREDIT_MS = 6500;
export const KILL_Y = -4.5;
const BOW_MIN_CHARGE = 0.4, BOW_MIN_INTERVAL_MS = 360;
const LOG_DROP_SEC = 0.18, LOG_SPEED = 11.5, LOG_ROLL_DIST = 16.8;

export const isFriendlyFireBlocked = (room, attacker, victim) => {
  const mode = getMode(room.settings.mode);
  return Boolean(attacker && victim && attacker.id !== victim.id && mode.isTeam && attacker.team === victim.team && !room.settings.friendlyFire);
};

function ownsWeapon(player, weapon) {
  const slot = WEAPON_NAME_BY_SLOT.indexOf(weapon);
  if (slot === -1) return false;
  return Boolean(player?.ownedSlots?.has(slot));
}

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

function dist3(a, b) {
  return Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0), (a.z || 0) - (b.z || 0));
}

export function applyDamageAndKill(room, attacker, victim, damage, weapon, knockback, point, now, io, meta = {}) {
  if (!victim) return;
  if (weapon !== 'pit' && now < (victim.spawnProtectUntil || 0)) return;
  const mode = getMode(room.settings.mode);
  if (weapon === 'pit') { victim.shield = 0; victim.hp = 0; }
  else { const ab = Math.min(victim.shield || 0, damage); victim.shield = (victim.shield || 0) - ab; victim.hp = Math.max(0, victim.hp - (damage - ab)); }
  if (attacker && attacker.id !== victim.id) { victim.lastAttackerId = attacker.id; victim.lastAttackWeapon = weapon; victim.lastAttackTime = now; }
  const headshot = Boolean(meta.headshot);
  io.to(room.code).emit('combat:hit', {
    attackerId: attacker ? attacker.id : null, victimId: victim.id, damage, hp: victim.hp, shield: victim.shield || 0,
    weapon, headshot, knockback: knockback || { x: 0, y: 0, z: 0 }, point: point || { x: victim.x, y: victim.y + 1.1, z: victim.z },
  });
  if (victim.hp <= 0 && victim.alive) {
    victim.alive = false; victim.deaths += 1; victim.streak = 0; victim.shield = 0; victim.helmet = false; victim.spawnProtectUntil = 0;
    victim.parryUntil = 0; victim.stunUntil = 0; victim.burnUntil = 0; victim.javelinThrownUntil = 0;
    victim.ownedSlots = new Set(); victim.weaponSlot = -1;
    dropFlagForPlayer(room, victim, Boolean(meta.fellInPit || weapon === 'pit'), now, io);
    const csComp = isCsCompetitive(room);
    const isTeamKill = attacker && mode.isTeam && attacker.id !== victim.id && attacker.team === victim.team;
    const distance = attacker && attacker.id !== victim.id ? Math.round(dist3(attacker, victim)) : 0;
    const bountyKill = Boolean(!mode.isTeam && attacker && attacker.id !== victim.id && room.crownPlayerId === victim.id);
    if (attacker && attacker.id !== victim.id && !isTeamKill) {
      attacker.kills += bountyKill ? 2 : 1;
      attacker.streak = (attacker.streak || 0) + 1;
      if (headshot) attacker.headshots = (attacker.headshots || 0) + 1;
      if (weapon === 'javelin') attacker.javelinKills = (attacker.javelinKills || 0) + 1;
      attacker.bestKillDist = Math.max(attacker.bestKillDist || 0, distance);
      if (csComp) onCsKillReward(room, attacker, weapon);
      else if (mode.isTeam && !mode.isDuel && !mode.isCtf && (attacker.team === 'blue' || attacker.team === 'red')) room.scores[attacker.team] += 1;
    }
    const crownPlayerId = updateCrownLeader(room, !mode.isTeam);
    if (!mode.isDuel && !csComp) victim.respawnAt = now + RESPAWN_DELAY_MS;
    const funnyText = buildKillMessage({ killerName: attacker ? attacker.name : null, victimName: victim.name, weapon, headshot, distance, fellInPit: Boolean(meta.fellInPit || weapon === 'pit'), deflected: Boolean(meta.deflected), bountyKill });
    io.to(room.code).emit('combat:kill', {
      killerId: attacker ? attacker.id : null, killerName: attacker ? attacker.name : null, killerTeam: attacker ? attacker.team : null,
      killerPos: attacker ? { x: attacker.x, y: attacker.y, z: attacker.z } : null,
      victimId: victim.id, victimName: victim.name, victimTeam: victim.team, weapon, headshot, distance, funnyText, bountyKill, crownPlayerId,
      knockback: knockback || { x: 0, y: 0, z: 0 },
    });
    evaluateMatchProgress(room, now, io);
  }
}

export function handleParryStart(room, player, now) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return false;
  if (!player || !player.alive || now < player.stunUntil) return false;
  if (!isWeaponAllowed(room.settings.weaponMode, 'sword') || !ownsWeapon(player, 'sword')) return false;
  if (now < player.parryCooldownUntil) return false;
  player.parryStartedAt = now; player.parryUntil = now + PARRY_WINDOW_MS; player.parryCooldownUntil = now + 380;
  return true;
}

export function handleMeleeAttack(room, attacker, payload, now, io) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
  if (!attacker || !attacker.alive || now < attacker.stunUntil) return { ok: false };
  const weapon = payload?.weapon === 'major_bat' ? 'major_bat' : payload?.weapon === 'spear' ? 'spear' : 'sword';
  const isBat = weapon === 'major_bat';
  if (!isBat && !isWeaponAllowed(room.settings.weaponMode, weapon)) return { ok: false, reason: 'weapon_disallowed' };
  if (!ownsWeapon(attacker, weapon)) return { ok: false, reason: 'not_owned' };
  if (weapon === 'spear' && now < (attacker.javelinThrownUntil || 0)) return { ok: false, reason: 'javelin_thrown' };
  if (now - attacker.lastAttackAt < (weapon === 'spear' ? 450 : isBat ? 350 : 300)) return { ok: false, reason: 'cooldown' };
  attacker.lastAttackAt = now;
  const victim = room.players.get(payload?.targetId);
  if (!victim || !victim.alive || victim.id === attacker.id) return { ok: false };
  if (now < (victim.spawnProtectUntil || 0)) return { ok: false, reason: 'spawn_protected' };
  if (dist3(attacker, victim) > (weapon === 'spear' ? 5.8 : isBat ? 4.5 : 4.0)) return { ok: false, reason: 'out_of_range' };
  if (isFriendlyFireBlocked(room, attacker, victim)) return { ok: false, reason: 'friendly_fire_off' };
  if (!isBat && now <= victim.parryUntil) {
    attacker.stunUntil = now + PARRY_STUN_MS; victim.parryUntil = 0; victim.parryCooldownUntil = now + 120;
    const clashPoint = payload?.point || { x: (attacker.x + victim.x) * 0.5, y: (attacker.y + victim.y) * 0.5 + 1.35, z: (attacker.z + victim.z) * 0.5 };
    io.to(room.code).emit('combat:parry', { attackerId: attacker.id, defenderId: victim.id, point: clashPoint });
    return { ok: true, parried: true };
  }
  const headshot = !isBat && Boolean(payload?.point && payload.point.y >= victim.y + 1.38);
  const base = isBat ? 15 : weapon === 'spear' ? 30 : 35;
  const damage = isBat ? 15 : headshot ? Math.round(base * 1.45) : base;
  const dir = payload?.dir || {}, dx = victim.x - attacker.x, dz = victim.z - attacker.z, dLen = Math.hypot(dx, dz) || 1;
  const fx = typeof dir.x === 'number' ? dir.x : dx / dLen, fz = typeof dir.z === 'number' ? dir.z : dz / dLen, fLen = Math.hypot(fx, fz) || 1;
  const kbH = isBat ? 38.0 : (weapon === 'spear' ? 16.5 : 3.5) * (headshot ? 1.25 : 1);
  const kbY = isBat ? 17.5 : weapon === 'spear' ? 2.6 : 0.4;
  if (isBat) {
    attacker.ownedSlots.delete(4);
    attacker.weaponSlot = attacker.ownedSlots.has(0) ? 0 : (Array.from(attacker.ownedSlots)[0] ?? -1);
    io.to(attacker.id).emit('majorBat:consumed', { playerId: attacker.id });
  }
  applyDamageAndKill(room, attacker, victim, damage, weapon, { x: (fx / fLen) * kbH, y: kbY, z: (fz / fLen) * kbH }, payload?.point, now, io, { headshot });
  return { ok: true, parried: false, damage, headshot, consumed: isBat };
}

export function handleProjectileFire(room, attacker, payload, socket, now) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
  if (!attacker || !attacker.alive || now < attacker.stunUntil) return { ok: false };
  const weapon = payload?.weapon === 'crossbow' ? 'crossbow' : payload?.weapon === 'javelin' ? 'javelin' : 'bow';
  const reqW = weapon === 'javelin' ? 'spear' : weapon;
  if (!isWeaponAllowed(room.settings.weaponMode, reqW)) return { ok: false, reason: 'weapon_disallowed' };
  if (!ownsWeapon(attacker, reqW)) return { ok: false, reason: 'not_owned' };
  if (weapon === 'crossbow') {
    if (now - attacker.lastCrossbowAt < 2200) return { ok: false, reason: 'reloading' };
    attacker.lastCrossbowAt = now;
  } else if (weapon === 'javelin') {
    if (now < (attacker.javelinThrownUntil || 0)) return { ok: false, reason: 'cooldown' };
    attacker.javelinThrownUntil = now + JAVELIN_COOLDOWN_MS;
  } else {
    const charge = clamp(Number(payload?.charge) || 0, 0, 1);
    if (charge < BOW_MIN_CHARGE) return { ok: false, reason: 'undercharged' };
    if (now - (attacker.lastBowAt || 0) < BOW_MIN_INTERVAL_MS) return { ok: false, reason: 'cooldown' };
    attacker.lastBowAt = now;
  }
  socket.to(room.code).emit('combat:projectileSpawn', { ownerId: attacker.id, weapon, origin: payload?.origin, vel: payload?.vel, flaming: Boolean(payload?.flaming), javelinId: payload?.javelinId });
  return { ok: true };
}

export function handleProjectileHit(room, attacker, payload, now, io) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing' || !attacker) return { ok: false };
  const weapon = payload?.weapon === 'crossbow' ? 'crossbow' : payload?.weapon === 'javelin' ? 'javelin' : 'bow';
  const deflected = Boolean(payload?.deflected);
  const reqW = weapon === 'javelin' ? 'spear' : weapon;
  if (!deflected && (!isWeaponAllowed(room.settings.weaponMode, reqW) || !ownsWeapon(attacker, reqW))) return { ok: false, reason: 'not_owned' };
  const victim = room.players.get(payload?.targetId);
  if (!victim || !victim.alive || victim.id === attacker.id) return { ok: false };
  if (now < (victim.spawnProtectUntil || 0)) return { ok: false, reason: 'spawn_protected' };
  if (isFriendlyFireBlocked(room, attacker, victim)) return { ok: false, reason: 'friendly_fire_off' };
  const charge = clamp(Number(payload?.charge) || 0, 0, 1);
  if (!deflected && weapon === 'bow' && charge < BOW_MIN_CHARGE) return { ok: false, reason: 'undercharged' };
  const pt = payload?.point || { x: victim.x, y: victim.y + 1.1, z: victim.z };
  if (!deflected && now <= victim.parryUntil) {
    const perfect = (now - (victim.parryStartedAt || 0)) <= PERFECT_PARRY_MS;
    victim.parryUntil = 0; victim.parryCooldownUntil = now + 120;
    const dx = attacker.x - pt.x, dy = (attacker.y + 1.2) - pt.y, dz = attacker.z - pt.z, dLen = Math.hypot(dx, dy, dz) || 1;
    const spd = weapon === 'crossbow' ? 68 : 44;
    const reflectVel = perfect ? { x: (dx / dLen) * spd, y: (dy / dLen) * spd + 1.8, z: (dz / dLen) * spd } : null;
    io.to(room.code).emit('combat:deflect', { attackerId: attacker.id, defenderId: victim.id, weapon, perfect, point: pt, origin: pt, vel: reflectVel, flaming: Boolean(payload?.flaming) });
    return { ok: true, deflected: true, perfect };
  }
  const headshot = Boolean(payload?.point && payload.point.y >= victim.y + 1.38);
  let damage;
  if (weapon === 'crossbow') damage = headshot ? 74 : 50;
  else if (weapon === 'javelin') damage = 90;
  else { const base = Math.round(20 + 35 * charge); damage = headshot ? Math.round(base * 1.6) : base; }
  const dir = payload?.dir || {}, dLen = Math.hypot(dir.x || 0, dir.z || 0) || 1;
  const kbH = (weapon === 'javelin' ? 11.0 : weapon === 'crossbow' ? 6.5 : 3.2) * (headshot ? 1.5 : 1);
  const kbY = weapon === 'javelin' ? 2.2 : headshot ? 1.8 : 0.4;
  if (payload?.flaming && weapon === 'bow') applyBurn(victim, attacker.id, now);
  applyDamageAndKill(room, attacker, victim, damage, weapon, { x: ((dir.x || 0) / dLen) * kbH, y: kbY, z: ((dir.z || 0) / dLen) * kbH }, pt, now, io, { headshot, deflected });
  return { ok: true, damage, headshot };
}

export function handleCannonFire(room, attacker, payload, now, io) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
  if (!attacker || !attacker.alive || now < attacker.stunUntil) return { ok: false };
  const list = Array.isArray(room.cannons) && room.cannons.length ? room.cannons : CANNON_SPOTS;
  const cannon = list.find((c) => c.id === payload?.cannonId);
  if (!cannon) return { ok: false, reason: 'invalid_cannon' };
  if (Math.hypot(attacker.x - cannon.x, attacker.z - cannon.z) > 5.0 || Math.abs(attacker.y - cannon.y) > 2.8) {
    return { ok: false, reason: 'out_of_range' };
  }
  if (now < (cannon.cooldownUntil || 0)) {
    return { ok: false, reason: 'cooldown', cooldownMs: cannon.cooldownUntil - now };
  }
  cannon.cooldownUntil = now + CANNON_COOLDOWN_MS;
  io.to(room.code).emit('combat:cannonSpawn', {
    ownerId: attacker.id,
    cannonId: cannon.id,
    origin: payload?.origin,
    vel: payload?.vel,
    yaw: payload?.yaw,
    pitch: payload?.pitch,
    cooldownMs: CANNON_COOLDOWN_MS,
  });
  return { ok: true, cooldownMs: CANNON_COOLDOWN_MS };
}

export function handleCannonLaunch(room, attacker, payload, now, io) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
  if (!attacker || !attacker.alive || now < attacker.stunUntil) return { ok: false };
  const list = Array.isArray(room.cannons) && room.cannons.length ? room.cannons : CANNON_SPOTS;
  const cannon = list.find((c) => c.id === payload?.cannonId);
  if (!cannon) return { ok: false, reason: 'invalid_cannon' };
  if (Math.hypot(attacker.x - cannon.x, attacker.z - cannon.z) > 5.0 || Math.abs(attacker.y - cannon.y) > 2.8) {
    return { ok: false, reason: 'out_of_range' };
  }
  if (now < (cannon.cooldownUntil || 0)) {
    return { ok: false, reason: 'cooldown', cooldownMs: cannon.cooldownUntil - now };
  }
  cannon.cooldownUntil = now + CANNON_COOLDOWN_MS;
  io.to(room.code).emit('combat:cannonLaunch', {
    ownerId: attacker.id,
    cannonId: cannon.id,
    origin: payload?.origin,
    vel: payload?.vel,
    yaw: payload?.yaw,
    pitch: payload?.pitch,
    cooldownMs: CANNON_COOLDOWN_MS,
  });
  return { ok: true, cooldownMs: CANNON_COOLDOWN_MS };
}

export function handleCannonExplode(room, attacker, payload, now, io) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
  const pt = payload?.point;
  if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y) || !Number.isFinite(pt.z)) {
    return { ok: false, reason: 'invalid_point' };
  }
  const point = { x: pt.x, y: pt.y, z: pt.z };
  io.to(room.code).emit('combat:explosion', { ownerId: attacker?.id || null, point });
  const mode = getMode(room.settings.mode);
  const radius = 4.2;
  for (const p of Array.from(room.players.values())) {
    if (!p.alive) continue;
    const dx = p.x - point.x;
    const dy = (p.y + 0.9) - point.y;
    const dz = p.z - point.z;
    const d = Math.hypot(dx, dy, dz);
    if (d > radius) continue;
    if (now < (p.spawnProtectUntil || 0)) continue;
    if (attacker && p.id === attacker.id) continue;
    if (attacker && mode.isTeam && p.team === attacker.team && !room.settings.friendlyFire) continue;
    const ratio = 1 - d / radius;
    const damage = Math.round(20 + 45 * ratio);
    const hLen = Math.hypot(dx, dz) || 1;
    const kbH = 10 + 2 * ratio;
    const knockback = { x: (dx / hLen) * kbH, y: 4.2, z: (dz / hLen) * kbH };
    applyDamageAndKill(room, attacker, p, damage, 'cannon', knockback, point, now, io);
  }
  return { ok: true };
}

export function handleLogTrigger(room, attacker, payload, now, io) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
  if (!attacker || !attacker.alive || now < attacker.stunUntil) return { ok: false };
  if (!Array.isArray(room.logs) || !room.logs.length) {
    room.logs = LOG_SPOTS.map((l) => ({ ...l, cooldownUntil: 0 }));
  }
  const spot = room.logs.find((l) => l.id === payload?.logId);
  if (!spot) return { ok: false, reason: 'invalid_log' };
  if (Math.hypot(attacker.x - spot.btnX, attacker.z - spot.btnZ) > 4.2 || Math.abs(attacker.y - spot.btnY) > 2.4) {
    return { ok: false, reason: 'out_of_range' };
  }
  if (now < (spot.cooldownUntil || 0)) {
    return { ok: false, reason: 'cooldown', cooldownMs: spot.cooldownUntil - now };
  }
  spot.cooldownUntil = now + LOG_COOLDOWN_MS;
  if (!Array.isArray(room.activeLogs)) room.activeLogs = [];
  room.activeLogs.push({
    id: spot.id,
    ownerId: attacker.id,
    ownerTeam: attacker.team,
    x: spot.x,
    startZ: spot.startZ,
    dirZ: spot.dirZ,
    startedAt: now,
    hitIds: new Set(),
  });
  io.to(room.code).emit('combat:logSpawn', {
    logId: spot.id,
    ownerId: attacker.id,
    cooldownMs: LOG_COOLDOWN_MS,
  });
  return { ok: true, cooldownMs: LOG_COOLDOWN_MS };
}

export function stepRoomLogs(room, now, io) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return;
  if (!Array.isArray(room.activeLogs) || room.activeLogs.length === 0) return;
  const mode = getMode(room.settings.mode);
  const players = Array.from(room.players.values());

  for (let i = room.activeLogs.length - 1; i >= 0; i--) {
    const log = room.activeLogs[i];
    const elapsed = (now - log.startedAt) / 1000;
    if (elapsed < 0.14) continue;
    const dist = Math.max(0, elapsed - LOG_DROP_SEC) * LOG_SPEED;
    if (dist >= LOG_ROLL_DIST) {
      room.activeLogs.splice(i, 1);
      continue;
    }
    const z = log.startZ + log.dirZ * dist;
    const absZ = Math.abs(z);
    const groundY = absZ >= 17.0 ? ((Math.min(26.0, absZ) - 17.0) / 9.0) * 3.4 : 0;
    const y = groundY + 0.54;
    const attacker = room.players.get(log.ownerId) || null;

    for (const p of players) {
      if (!p.alive || log.hitIds.has(p.id)) continue;
      if (p.id === log.ownerId) continue;
      if (now < (p.spawnProtectUntil || 0)) continue;
      if (mode.isTeam && log.ownerTeam && p.team === log.ownerTeam && !room.settings.friendlyFire) continue;
      if (Math.abs(p.x - log.x) > 1.9 || Math.abs(p.z - z) > 1.1) continue;
      if (p.y > y + 0.95 || p.y + 1.8 < y - 0.65) continue;

      log.hitIds.add(p.id);
      const lat = clamp((p.x - log.x) * 1.4, -2.5, 2.5);
      const knockback = { x: lat, y: 5.2, z: log.dirZ * 15.5 };
      applyDamageAndKill(room, attacker, p, LOG_DAMAGE, 'log', knockback, { x: p.x, y: y + 0.3, z }, now, io);
    }
  }
}

export function handlePitFall(room, victim, now, io) {
  if (!room || room.status !== 'playing' || !victim || !victim.alive) return;
  let killer = null;
  let weapon = 'pit';
  if (victim.lastAttackerId && now - victim.lastAttackTime <= PIT_CREDIT_MS) {
    killer = room.players.get(victim.lastAttackerId) || null;
    if (killer && victim.lastAttackWeapon) weapon = victim.lastAttackWeapon;
  }
  victim.shield = 0;
  victim.spawnProtectUntil = 0;
  applyDamageAndKill(room, killer, victim, victim.hp, weapon, null, { x: victim.x, y: KILL_Y, z: victim.z }, now, io, { fellInPit: true });
}
