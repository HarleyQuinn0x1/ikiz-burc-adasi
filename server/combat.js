import { WEAPON_NAME_BY_SLOT, evaluateMatchProgress, getMode, isWeaponAllowed } from './gameModes.js';

export const PARRY_WINDOW_MS = 250;
export const PARRY_STUN_MS = 600;
export const RESPAWN_DELAY_MS = 3000;
export const PIT_CREDIT_MS = 4000;
export const KILL_Y = -4.5;
const BOW_MIN_CHARGE = 0.4;
const BOW_MIN_INTERVAL_MS = 360;

function ownsWeapon(player, weapon) {
  const slot = WEAPON_NAME_BY_SLOT.indexOf(weapon);
  if (slot === -1) return false;
  return Boolean(player?.ownedSlots?.has(slot));
}

const clamp = (v, min, max) => (v < min ? min : v > max ? max : v);

function dist3(a, b) {
  return Math.hypot((a.x || 0) - (b.x || 0), (a.y || 0) - (b.y || 0), (a.z || 0) - (b.z || 0));
}

function applyDamageAndKill(room, attacker, victim, damage, weapon, knockback, point, now, io) {
  if (!victim) return;
  const mode = getMode(room.settings.mode);
  victim.hp = Math.max(0, victim.hp - damage);
  if (attacker && attacker.id !== victim.id) {
    victim.lastAttackerId = attacker.id;
    victim.lastAttackWeapon = weapon;
    victim.lastAttackTime = now;
  }

  io.to(room.code).emit('combat:hit', {
    attackerId: attacker ? attacker.id : null,
    victimId: victim.id,
    damage,
    hp: victim.hp,
    weapon,
    knockback: knockback || { x: 0, y: 0, z: 0 },
    point: point || { x: victim.x, y: victim.y + 1.1, z: victim.z },
  });

  if (victim.hp <= 0 && victim.alive) {
    victim.alive = false;
    victim.deaths += 1;
    victim.parryUntil = 0;
    victim.stunUntil = 0;
    victim.ownedSlots = new Set();
    victim.weaponSlot = -1;

    const isTeamKill =
      attacker && mode.isTeam && attacker.id !== victim.id && attacker.team === victim.team;
    if (attacker && attacker.id !== victim.id && !isTeamKill) {
      attacker.kills += 1;
      if (mode.isTeam && !mode.isDuel && (attacker.team === 'blue' || attacker.team === 'red')) {
        room.scores[attacker.team] += 1;
      }
    }

    if (!mode.isDuel) {
      victim.respawnAt = now + RESPAWN_DELAY_MS;
    }

    io.to(room.code).emit('combat:kill', {
      killerId: attacker ? attacker.id : null,
      killerName: attacker ? attacker.name : null,
      killerTeam: attacker ? attacker.team : null,
      victimId: victim.id,
      victimName: victim.name,
      victimTeam: victim.team,
      weapon,
    });

    evaluateMatchProgress(room, now, io);
  }
}

export function handleParryStart(room, player, now) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return false;
  if (!player || !player.alive || now < player.stunUntil) return false;
  if (!isWeaponAllowed(room.settings.weaponMode, 'sword')) return false;
  if (!ownsWeapon(player, 'sword')) return false;
  if (now < player.parryCooldownUntil) return false;
  player.parryUntil = now + PARRY_WINDOW_MS;
  player.parryCooldownUntil = now + 380;
  return true;
}

export function handleMeleeAttack(room, attacker, payload, now, io) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
  if (!attacker || !attacker.alive || now < attacker.stunUntil) return { ok: false };

  const weapon = payload?.weapon === 'spear' ? 'spear' : 'sword';
  if (!isWeaponAllowed(room.settings.weaponMode, weapon)) return { ok: false, reason: 'weapon_disallowed' };
  if (!ownsWeapon(attacker, weapon)) return { ok: false, reason: 'not_owned' };

  const cooldown = weapon === 'spear' ? 450 : 300;
  if (now - attacker.lastAttackAt < cooldown) return { ok: false, reason: 'cooldown' };
  attacker.lastAttackAt = now;

  const victim = room.players.get(payload?.targetId);
  if (!victim || !victim.alive || victim.id === attacker.id) return { ok: false };

  const maxRange = weapon === 'spear' ? 5.8 : 4.0;
  if (dist3(attacker, victim) > maxRange) return { ok: false, reason: 'out_of_range' };

  const mode = getMode(room.settings.mode);
  if (mode.isTeam && attacker.team === victim.team && !room.settings.friendlyFire) {
    return { ok: false, reason: 'friendly_fire_off' };
  }

  // Server-authoritative 250ms Parry check -> 600ms attacker stun
  if (now <= victim.parryUntil) {
    attacker.stunUntil = now + PARRY_STUN_MS;
    victim.parryUntil = 0;
    victim.parryCooldownUntil = now + 120;
    const clashPoint = payload?.point || {
      x: (attacker.x + victim.x) * 0.5,
      y: (attacker.y + victim.y) * 0.5 + 1.35,
      z: (attacker.z + victim.z) * 0.5,
    };
    io.to(room.code).emit('combat:parry', {
      attackerId: attacker.id,
      defenderId: victim.id,
      point: clashPoint,
    });
    return { ok: true, parried: true };
  }

  const damage = weapon === 'spear' ? 30 : 35;
  const dir = payload?.dir || {};
  const dx = victim.x - attacker.x;
  const dz = victim.z - attacker.z;
  const dLen = Math.hypot(dx, dz) || 1;
  const fx = typeof dir.x === 'number' ? dir.x : dx / dLen;
  const fz = typeof dir.z === 'number' ? dir.z : dz / dLen;
  const fLen = Math.hypot(fx, fz) || 1;
  const kbH = weapon === 'spear' ? 16.5 : 3.5;
  const kbY = weapon === 'spear' ? 2.6 : 0.4;
  const knockback = { x: (fx / fLen) * kbH, y: kbY, z: (fz / fLen) * kbH };

  applyDamageAndKill(room, attacker, victim, damage, weapon, knockback, payload?.point, now, io);
  return { ok: true, parried: false, damage };
}

export function handleProjectileFire(room, attacker, payload, socket, now) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
  if (!attacker || !attacker.alive || now < attacker.stunUntil) return { ok: false };

  const weapon = payload?.weapon === 'crossbow' ? 'crossbow' : 'bow';
  if (!isWeaponAllowed(room.settings.weaponMode, weapon)) return { ok: false, reason: 'weapon_disallowed' };
  if (!ownsWeapon(attacker, weapon)) return { ok: false, reason: 'not_owned' };

  if (weapon === 'crossbow') {
    if (now - attacker.lastCrossbowAt < 2200) return { ok: false, reason: 'reloading' };
    attacker.lastCrossbowAt = now;
  } else {
    const charge = clamp(Number(payload?.charge) || 0, 0, 1);
    if (charge < BOW_MIN_CHARGE) return { ok: false, reason: 'undercharged' };
    if (now - (attacker.lastBowAt || 0) < BOW_MIN_INTERVAL_MS) return { ok: false, reason: 'cooldown' };
    attacker.lastBowAt = now;
  }

  socket.to(room.code).emit('combat:projectileSpawn', {
    ownerId: attacker.id,
    weapon,
    origin: payload?.origin,
    vel: payload?.vel,
  });
  return { ok: true };
}

export function handleProjectileHit(room, attacker, payload, now, io) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
  if (!attacker) return { ok: false };

  const weapon = payload?.weapon === 'crossbow' ? 'crossbow' : 'bow';
  if (!isWeaponAllowed(room.settings.weaponMode, weapon)) return { ok: false, reason: 'weapon_disallowed' };
  if (!ownsWeapon(attacker, weapon)) return { ok: false, reason: 'not_owned' };

  const victim = room.players.get(payload?.targetId);
  if (!victim || !victim.alive || victim.id === attacker.id) return { ok: false };

  const mode = getMode(room.settings.mode);
  if (mode.isTeam && attacker.team === victim.team && !room.settings.friendlyFire) {
    return { ok: false, reason: 'friendly_fire_off' };
  }

  const charge = clamp(Number(payload?.charge) || 0, 0, 1);
  if (weapon === 'bow' && charge < BOW_MIN_CHARGE) return { ok: false, reason: 'undercharged' };
  const damage = weapon === 'crossbow' ? 75 : Math.round(20 + 35 * charge);
  const dir = payload?.dir || {};
  const dLen = Math.hypot(dir.x || 0, dir.z || 0) || 1;
  const kbH = weapon === 'crossbow' ? 6.5 : 3.2;
  const knockback = {
    x: ((dir.x || 0) / dLen) * kbH,
    y: 0.4,
    z: ((dir.z || 0) / dLen) * kbH,
  };

  applyDamageAndKill(room, attacker, victim, damage, weapon, knockback, payload?.point, now, io);
  return { ok: true, damage };
}

export function handlePitFall(room, victim, now, io) {
  if (!room || room.status !== 'playing' || !victim || !victim.alive) return;
  let killer = null;
  let weapon = 'pit';
  if (victim.lastAttackerId && now - victim.lastAttackTime <= PIT_CREDIT_MS) {
    killer = room.players.get(victim.lastAttackerId) || null;
    if (killer && victim.lastAttackWeapon) weapon = victim.lastAttackWeapon;
  }
  applyDamageAndKill(room, killer, victim, victim.hp, weapon, null, { x: victim.x, y: KILL_Y, z: victim.z }, now, io);
}
