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
      if (!c || !c.alive) { resetFlagHome(flag); dirty = true; }
      else { flag.x = c.x; flag.y = c.y; flag.z = c.z; if (c.ownedSlots?.has(0)) c.weaponSlot = 0; }
    }
  }
  for (const p of Array.from(room.players.values())) {
    if (!p.alive || (p.team !== 'blue' && p.team !== 'red')) continue;
    const enemyTeam = p.team === 'blue' ? 'red' : 'blue';
    const ownFlag = room.flags[p.team], enemyFlag = room.flags[enemyTeam];
    const ownBase = FLAG_BASES[p.team];
    const eLabel = enemyTeam === 'blue' ? 'Jandarma' : 'TSK Kara';
    const oLabel = p.team === 'blue' ? 'Jandarma' : 'TSK Kara';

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
    if (ownFlag.state === 'dropped' && Math.hypot(p.x - ownFlag.x, p.z - ownFlag.z) <= 2.3 && Math.abs(p.y - ownFlag.y) <= 1.8) {
      resetFlagHome(ownFlag); dirty = true;
      io.to(room.code).emit('ctf:event', { type: 'returned', team: p.team, text: `${p.name}, ${oLabel} bayrağını kurtardı!` });
    }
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

export function buildKillMessage({ killerName, victimName, weapon, headshot, distance, fellInPit, deflected, bountyKill }) {
  if (!killerName) return `${victimName} götü kollayamadı, denize uçtu! 🌊`;
  if (bountyKill) return `👑 ${killerName}, kral ${victimName}'yi tahttan siktir etti! (+2 PUAN)`;
  if (fellInPit) {
    return weapon === 'spear'
      ? `${killerName}, ${victimName}'yi mızrakla götten dürtüp denize yolladı! 🔱🌊`
      : `${killerName}, ${victimName}'yi suya siktir etti! 🌊`;
  }
  if (deflected) return `${killerName}, ${victimName}'nin okunu götüne geri soktu! ⚡`;
  if (weapon === 'burn') return `${killerName}, ${victimName}'nin götünü tutuşturdu! 🔥`;
  if (weapon === 'log') return `${killerName}, ${victimName}'yi tomrukla anasını sikti! 🪵`;
  if (weapon === 'cannon') return `${killerName}, ${victimName}'yi topla ebesinin amına yolladı! 💣`;
  if (weapon === 'javelin' && headshot) return `${killerName}, ${victimName}'yi ${distance}m'den alnının ortasından mızrakla sikti! 🔱🎯`;
  if (weapon === 'javelin') return `${killerName}, ${victimName}'ye ${distance}m'den mızrağı götten soktu! 🔱`;
  if (headshot && distance >= 12) return `${killerName}, ${victimName}'yi ${distance}m'den kafasından sikti attı! 🎯`;
  if (headshot) return `${killerName}, ${victimName}'nin kafasını götten patlattı! 🔔`;
  const lines = [
    `${killerName}, ${victimName}'yi götten yedi! 🍑`,
    `${killerName}, ${victimName}'nin amına koydu! 💀`,
    `${killerName}, ${victimName}'yi sikti attı! ⚔️`,
  ];
  return lines[Math.floor(Math.random() * lines.length)];
}

export function buildTop4Showcase(room) {
  const arr = Array.from(room.players.values()).map((p) => {
    const kills = p.kills || 0, deaths = p.deaths || 0, hs = p.headshots || 0;
    const kd = +(kills / Math.max(1, deaths)).toFixed(2);
    const hsPct = kills > 0 ? Math.round((hs / kills) * 100) : 0;
    let title = 'Bela Siken';
    if ((p.captures || 0) > 0) title = 'Bayrak Siken';
    else if (hsPct >= 40 && kills >= 2) title = 'Göt Avcısı';
    else if ((p.javelinKills || 0) > 0) title = 'Mızrak Saplayıcı';
    else if ((p.taunts || 0) >= 2) title = 'Borazan Pezevengi';
    else if (deaths === 0 && kills > 0) title = 'Amına Koyan';
    else if (kills === 0) title = 'Kuru Göt';
    else if (kills >= 3) title = 'Sikiş Makinesi';
    p.epithet = title;
    return {
      id: p.id, name: p.name, team: p.team, color: p.color,
      hat: p.hat || 'none', cape: p.cape || 'none',
      kills, deaths, kd, hsPct, bestDist: p.bestKillDist || 0,
      captures: p.captures || 0, taunts: p.taunts || 0, title,
    };
  });
  arr.sort((a, b) => b.kd - a.kd || b.kills - a.kills || b.captures - a.captures || a.deaths - b.deaths || a.name.localeCompare(b.name));
  return arr.slice(0, 4).map((item, idx) => ({ ...item, rank: idx + 1, pose: idx }));
}
