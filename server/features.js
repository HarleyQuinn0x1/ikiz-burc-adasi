export const BARREL_SPOTS = [
  [-1.9, 0, -4.5], [1.9, 0, 4.5],
  [-16.5, 0, -2.5], [16.5, 0, 2.5],
  [-8.5, 0, -21.5], [8.5, 0, 21.5],
];
export const BARREL_RESPAWN_MS = 30000;
export const BARREL_RADIUS = 5.0;

export const FLAG_BASES = {
  blue: { x: 0, y: 3.4, z: -31.8 },
  red: { x: 0, y: 3.4, z: 31.8 },
};
export const FLAG_RETURN_MS = 20000;
export const CTF_WIN_SCORE = 3;

export const BURN_DURATION_MS = 3000;
export const BURN_TICK_MS = 1000;
export const BURN_TICK_DMG = 6;
export const JAVELIN_COOLDOWN_MS = 9000;
export const TAUNT_COOLDOWN_MS = 3500;

export function initRoomBarrels(room) {
  room.barrels = BARREL_SPOTS.map(([x, y, z], i) => ({
    id: `br_${i}`, x, y, z, hp: 2, active: true, respawnAt: 0,
  }));
  return room.barrels;
}

export function handleBarrelHit(room, attacker, payload, now, io, applyDamageFn, isFriendlyOff) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
  if (!Array.isArray(room.barrels) || !room.barrels.length) initRoomBarrels(room);
  const barrel = room.barrels.find((b) => b.id === payload?.barrelId);
  if (!barrel || !barrel.active) return { ok: false, reason: 'inactive' };
  const instant = Boolean(payload?.flaming || payload?.weapon === 'cannon' || payload?.weapon === 'barrel');
  barrel.hp = instant ? 0 : Math.max(0, barrel.hp - 1);
  if (barrel.hp > 0) return { ok: true, exploded: false, hp: barrel.hp };

  const detonate = (b) => {
    if (!b.active) return;
    b.active = false; b.hp = 0; b.respawnAt = now + BARREL_RESPAWN_MS;
    const pt = { x: b.x, y: b.y + 0.6, z: b.z };
    io.to(room.code).emit('combat:barrelExplode', {
      barrelId: b.id, ownerId: attacker?.id || null, point: pt, barrels: room.barrels,
    });
    for (const p of Array.from(room.players.values())) {
      if (!p.alive || now < (p.spawnProtectUntil || 0)) continue;
      if (attacker && p.id === attacker.id && !payload?.selfHit) continue;
      if (attacker && isFriendlyOff(room, attacker, p)) continue;
      const dx = p.x - pt.x, dy = (p.y + 0.9) - pt.y, dz = p.z - pt.z;
      const d = Math.hypot(dx, dy, dz);
      if (d > BARREL_RADIUS) continue;
      const ratio = 1 - d / BARREL_RADIUS;
      const dmg = Math.round(35 + 45 * ratio);
      const hLen = Math.hypot(dx, dz) || 1;
      const kb = { x: (dx / hLen) * (12 + 4 * ratio), y: 5.2, z: (dz / hLen) * (12 + 4 * ratio) };
      applyDamageFn(room, attacker, p, dmg, 'barrel', kb, pt, now, io, { headshot: false });
    }
    for (const other of room.barrels) {
      if (other.active && Math.hypot(other.x - b.x, other.z - b.z) <= BARREL_RADIUS) detonate(other);
    }
  };
  detonate(barrel);
  return { ok: true, exploded: true };
}

export function stepRoomBarrels(room, now, io) {
  if (!room || !Array.isArray(room.barrels) || !room.barrels.length) return;
  let changed = false;
  for (const b of room.barrels) {
    if (!b.active && b.respawnAt > 0 && now >= b.respawnAt) {
      b.active = true; b.hp = 2; b.respawnAt = 0; changed = true;
    }
  }
  if (changed) io.to(room.code).emit('barrels:sync', { barrels: room.barrels });
}

export function applyBurn(victim, attackerId, now) {
  if (!victim) return;
  victim.burnUntil = now + BURN_DURATION_MS;
  victim.burnNextTick = now + BURN_TICK_MS;
  victim.burnAttackerId = attackerId || null;
}

export function stepRoomBurns(room, now, io, applyDamageFn) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return;
  for (const p of Array.from(room.players.values())) {
    if (!p.alive || !(p.burnUntil > 0)) continue;
    if (now >= p.burnNextTick && p.burnNextTick <= p.burnUntil + 50) {
      p.burnNextTick += BURN_TICK_MS;
      const attacker = p.burnAttackerId ? room.players.get(p.burnAttackerId) || null : null;
      applyDamageFn(
        room, attacker, p, BURN_TICK_DMG, 'burn',
        { x: 0, y: 0, z: 0 }, { x: p.x, y: p.y + 1.2, z: p.z }, now, io, { headshot: false }
      );
    }
    if (now >= p.burnUntil) { p.burnUntil = 0; p.burnNextTick = 0; }
  }
}

export function initRoomFlags(room, isCtf) {
  if (!isCtf) { room.flags = null; return null; }
  room.flags = {
    blue: { team: 'blue', state: 'home', carrierId: null, x: FLAG_BASES.blue.x, y: FLAG_BASES.blue.y, z: FLAG_BASES.blue.z, dropAt: 0 },
    red: { team: 'red', state: 'home', carrierId: null, x: FLAG_BASES.red.x, y: FLAG_BASES.red.y, z: FLAG_BASES.red.z, dropAt: 0 },
  };
  return room.flags;
}

export function getCarriedFlagTeam(room, playerId) {
  if (!room?.flags || !playerId) return null;
  if (room.flags.blue.carrierId === playerId) return 'blue';
  if (room.flags.red.carrierId === playerId) return 'red';
  return null;
}

function resetFlagHome(flag) {
  const b = FLAG_BASES[flag.team];
  flag.state = 'home'; flag.carrierId = null; flag.x = b.x; flag.y = b.y; flag.z = b.z; flag.dropAt = 0;
}

export function dropFlagForPlayer(room, player, fellInPit, now, io) {
  const ft = getCarriedFlagTeam(room, player?.id);
  if (!ft) return;
  const flag = room.flags[ft];
  const label = ft === 'blue' ? 'Jandarma' : 'TSK Kara';
  if (fellInPit || player.y < -2) {
    resetFlagHome(flag);
    io.to(room.code).emit('ctf:event', { type: 'returned', team: ft, text: `${label} bayrağı üsse döndü!` });
  } else {
    flag.state = 'dropped'; flag.carrierId = null; flag.x = player.x; flag.y = Math.max(0, player.y); flag.z = player.z;
    flag.dropAt = now + FLAG_RETURN_MS;
    io.to(room.code).emit('ctf:event', { type: 'dropped', team: ft, x: flag.x, y: flag.y, z: flag.z, text: `${label} bayrağı düştü!` });
  }
  io.to(room.code).emit('ctf:sync', { flags: room.flags });
}

export function stepRoomFlags(room, now, io, endMatchFn) {
  if (!room?.flags || room.status !== 'playing' || room.roundPhase !== 'playing') return;
  let dirty = false;
  for (const ft of ['blue', 'red']) {
    const flag = room.flags[ft];
    const label = ft === 'blue' ? 'Jandarma' : 'TSK Kara';
    if (flag.state === 'dropped' && flag.dropAt > 0 && now >= flag.dropAt) {
      resetFlagHome(flag); dirty = true;
      io.to(room.code).emit('ctf:event', { type: 'returned', team: ft, text: `${label} bayrağı üsse döndü!` });
    } else if (flag.state === 'carried') {
      const c = room.players.get(flag.carrierId);
      if (!c || !c.alive) {
        resetFlagHome(flag); dirty = true;
      } else {
        flag.x = c.x; flag.y = c.y; flag.z = c.z;
        if (c.ownedSlots?.has(0)) c.weaponSlot = 0;
      }
    }
  }
  for (const p of Array.from(room.players.values())) {
    if (!p.alive || (p.team !== 'blue' && p.team !== 'red')) continue;
    const enemyTeam = p.team === 'blue' ? 'red' : 'blue';
    const ownFlag = room.flags[p.team], enemyFlag = room.flags[enemyTeam];
    const ownBase = FLAG_BASES[p.team];
    const eLabel = enemyTeam === 'blue' ? 'Jandarma' : 'TSK Kara';
    const oLabel = p.team === 'blue' ? 'Jandarma' : 'TSK Kara';

    // Capture check
    if (enemyFlag.carrierId === p.id && ownFlag.state === 'home') {
      if (Math.hypot(p.x - ownBase.x, p.z - ownBase.z) <= 2.6 && Math.abs(p.y - ownBase.y) <= 2.0) {
        room.scores[p.team] = (room.scores[p.team] || 0) + 1;
        p.captures = (p.captures || 0) + 1;
        resetFlagHome(enemyFlag); dirty = true;
        io.to(room.code).emit('ctf:event', { type: 'captured', team: p.team, carrierId: p.id, text: `🚩 ${p.name}, ${eLabel} bayrağını getirdi!` });
        io.to(room.code).emit('ctf:sync', { flags: room.flags });
        if (room.scores[p.team] >= CTF_WIN_SCORE) { endMatchFn(room, p.team, io); return; }
        continue;
      }
    }
    // Return own dropped flag
    if (ownFlag.state === 'dropped' && Math.hypot(p.x - ownFlag.x, p.z - ownFlag.z) <= 2.3 && Math.abs(p.y - ownFlag.y) <= 1.8) {
      resetFlagHome(ownFlag); dirty = true;
      io.to(room.code).emit('ctf:event', { type: 'returned', team: p.team, text: `${p.name}, ${oLabel} bayrağını kurtardı!` });
    }
    // Pick up enemy home/dropped flag
    if ((enemyFlag.state === 'home' || enemyFlag.state === 'dropped') && !getCarriedFlagTeam(room, p.id)) {
      if (Math.hypot(p.x - enemyFlag.x, p.z - enemyFlag.z) <= 2.3 && Math.abs(p.y - enemyFlag.y) <= 1.8) {
        enemyFlag.state = 'carried'; enemyFlag.carrierId = p.id; enemyFlag.dropAt = 0; dirty = true;
        if (p.ownedSlots?.has(0)) p.weaponSlot = 0;
        io.to(room.code).emit('ctf:event', { type: 'taken', team: enemyTeam, carrierId: p.id, text: `🚩 ${p.name}, ${eLabel} bayrağını kaptı!` });
      }
    }
  }
  if (dirty) io.to(room.code).emit('ctf:sync', { flags: room.flags });
}

export function handleJavelinPickup(room, player, payload, io) {
  if (!room || !player || !player.alive) return { ok: false };
  player.javelinThrownUntil = 0;
  io.to(room.code).emit('combat:javelinPicked', { playerId: player.id, javelinId: payload?.javelinId });
  return { ok: true };
}

export function handleTaunt(room, player, now, io) {
  if (!room || room.status !== 'playing' || !player || !player.alive) return { ok: false };
  if (now < (player.tauntCooldownUntil || 0)) return { ok: false, reason: 'cooldown' };
  player.tauntCooldownUntil = now + TAUNT_COOLDOWN_MS;
  player.tauntUntil = now + 1200;
  player.taunts = (player.taunts || 0) + 1;
  io.to(room.code).emit('combat:taunt', {
    playerId: player.id, name: player.name, team: player.team, x: player.x, y: player.y, z: player.z,
  });
  return { ok: true };
}

export function buildKillMessage({ killerName, victimName, weapon, headshot, distance, fellInPit, deflected }) {
  if (!killerName) return `${victimName} yüzme bilmediğini unuttu! 🌊`;
  if (fellInPit) {
    return weapon === 'spear'
      ? `${killerName}, ${victimName}'yi mızrakla balıklara yolladı! 🔱🌊`
      : `${killerName}, ${victimName}'yi suya tekmeledi! 🌊`;
  }
  if (deflected) return `${killerName}, ${victimName}'nin kendi okunu iade etti! ⚡`;
  if (weapon === 'barrel') return `${killerName}, ${victimName}'yi barutla uzaya yolladı! 🛢️`;
  if (weapon === 'burn') return `${killerName}, ${victimName}'yi mangala çevirdi! 🔥`;
  if (weapon === 'log') return `${killerName}, ${victimName}'yi tomrukla dümdüz etti! 🪵`;
  if (weapon === 'cannon') return `${killerName}, ${victimName}'yi topla yörüngeye oturttu! 💣`;
  if (weapon === 'javelin' && headshot) return `${killerName}, ${victimName}'yi ${distance}m'den mızrakla kafadan şişledi! 🔱🎯`;
  if (weapon === 'javelin') return `${killerName}, ${victimName}'yi ${distance}m'den şiş kebap yaptı! 🔱`;
  if (headshot && distance >= 12) return `${killerName}, ${victimName}'yi ${distance}m'den kafadan avladı! 🎯`;
  if (headshot) return `${killerName}, ${victimName}'nin miğferini deldi! 🔔`;
  return `${killerName}, ${victimName}'yi alt etti`;
}

export function buildTop4Showcase(room) {
  const arr = Array.from(room.players.values()).map((p) => {
    const kills = p.kills || 0, deaths = p.deaths || 0, hs = p.headshots || 0;
    const kd = +(kills / Math.max(1, deaths)).toFixed(2);
    const hsPct = kills > 0 ? Math.round((hs / kills) * 100) : 0;
    let title = 'Köprü Kasabı', pose = 0;
    if ((p.captures || 0) > 0) title = 'Bayrak Kahramanı';
    else if (hsPct >= 40 && kills >= 2) title = 'Kafa Avcısı';
    else if ((p.barrelKills || 0) > 0) title = 'Barut Delisi';
    else if ((p.javelinKills || 0) > 0) title = 'Mızrak Ustası';
    else if ((p.taunts || 0) >= 2) title = 'Savaş Borazancısı';
    else if (deaths === 0 && kills > 0) title = 'Ölümsüz Şövalye';
    else if (kills === 0) title = 'Tatilci Şövalye';
    else if (kills >= 3) title = 'Ada Efsanesi';
    return {
      id: p.id, name: p.name, team: p.team, color: p.color,
      kills, deaths, kd, hsPct, bestDist: p.bestKillDist || 0,
      captures: p.captures || 0, taunts: p.taunts || 0, title, pose,
    };
  });
  arr.sort((a, b) => b.kd - a.kd || b.kills - a.kills || b.captures - a.captures || a.deaths - b.deaths || a.name.localeCompare(b.name));
  return arr.slice(0, 4).map((item, idx) => ({ ...item, rank: idx + 1, pose: idx }));
}
