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
  for (const p of room.players.values()) {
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
  for (const p of room.players.values()) {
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
  if (!room || room.settings.gameType === 'cs' || !player || !player.alive) return { ok: false };
  player.javelinThrownUntil = 0;
  io.to(room.code).emit('combat:javelinPicked', { playerId: player.id, javelinId: payload?.javelinId });
  return { ok: true };
}

export function handleTaunt(room, player, now, io) {
  if (!room || room.settings.gameType === 'cs' || room.status !== 'playing' || !player || !player.alive) return { ok: false };
  if (now < (player.tauntCooldownUntil || 0)) return { ok: false, reason: 'cooldown' };
  player.tauntCooldownUntil = now + TAUNT_COOLDOWN_MS;
  player.tauntUntil = now + 1200;
  player.taunts = (player.taunts || 0) + 1;
  io.to(room.code).emit('combat:taunt', {
    playerId: player.id, name: player.name, team: player.team, x: player.x, y: player.y, z: player.z,
  });
  return { ok: true };
}

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

export function buildKillMessage({ killerName, victimName, weapon, headshot, distance, fellInPit, deflected, bountyKill, awardMoney = false }) {
  if (!killerName) {
    return pick([
      `${victimName} götü kollayamadı, denize uçtu amk! 🌊`,
      `${victimName} ayağını sikti, sulara gömüldü! 🌊`,
      `${victimName} mal gibi boşluğa atladı amına koyayım! 🌊`,
      `${victimName} bok gibi oynadı, kendini boğdu piç! 🌊`,
      `${victimName} ebesinin körüne atlayıp boğuldu amk! 🌊`,
    ]);
  }
  if (bountyKill) {
    return pick([
      `👑 ${killerName}, kral ${victimName}'yi tahttan siktir etti amk! (+2 PUAN)`,
      `👑 ${killerName}, götü kalkan ${victimName}'nin tacını sikti aldı! (+2 PUAN)`,
      `👑 ${killerName}, kodumun kralı ${victimName}'yi devirdi geçti! (+2 PUAN)`,
    ]);
  }
  if (weapon === 'major_bat' && fellInPit) {
    return pick([
      `⚾ ${killerName}, ${victimName}'yi MAJÖR SOPASIYLA ebesinin amına uçurdu! 🌊`,
      `⚾ CLANG! ${killerName}, ${victimName}'ye beyzbol topu gibi geçirip denize sikti!`,
    ]);
  }
  if (weapon === 'major_bat') {
    return pick([
      `⚾ CLANG! ${killerName}, ${victimName}'nin götünü MAJÖR SOPASIYLA patlattı!`,
      `⚾ ${killerName}, ${victimName}'ye home-run çekti amına koyayım!`,
      `⚾ CLANG! ${killerName}, ${victimName}'nin ebesini sopayla belledi!`,
    ]);
  }
  if (fellInPit) {
    return pick(weapon === 'spear'
      ? [
          `${killerName}, ${victimName}'yi mızrakla götten dürtüp denize yolladı! 🔱🌊`,
          `${killerName}, ${victimName}'yi siktir çekip sulara gömdü yavşak gibi! 🔱🌊`,
        ]
      : [
          `${killerName}, ${victimName}'yi suya siktir etti amk! 🌊`,
          `${killerName}, ${victimName}'yi ebesinin amına doğru denize fırlattı! 🌊`,
          `${killerName}, ${victimName}'yi bok çukuru gibi okyanusa yolladı puşt! 🌊`,
        ]);
  }
  if (deflected) {
    return pick([
      `${killerName}, ${victimName}'nin okunu götüne geri soktu! ⚡`,
      `${killerName}, ${victimName}'ye kendi okunu yedirdi amına koyayım! ⚡`,
    ]);
  }
  if (weapon === 'burn') {
    return pick([
      `${killerName}, ${victimName}'nin götünü tutuşturdu amk! 🔥`,
      `${killerName}, ${victimName}'yi kızgın şişe geçirip kebap etti! 🔥`,
      `${killerName}, ${victimName}'nin taşşaklarını mangal yaptı! 🔥`,
    ]);
  }
  if (weapon === 'log') {
    return pick([
      `${killerName}, ${victimName}'yi tomrukla ebesinin amına yolladı! 🪵`,
      `${killerName}, ${victimName}'nin üstünden odun gibi geçti amına koyayım! 🪵`,
      `${killerName}, ${victimName}'yi tomrukla ezip bok gibi yaydı! 🪵`,
    ]);
  }
  if (weapon === 'cannon') {
    return pick([
      `${killerName}, ${victimName}'yi topla ebesinin amına yolladı! 💣`,
      `${killerName}, ${victimName}'yi gülleyle paramparça sikti! 💣`,
      `${killerName}, ${victimName}'nin götüne top mermisi soktu! 💣`,
    ]);
  }
  if (weapon === 'javelin' && headshot) {
    return pick([
      `${killerName}, ${victimName}'yi ${distance}m'den alnının ortasından mızrakla sikti! 🔱🎯`,
      `${killerName}, ${victimName}'nin kafasına ${distance}m'den kazığı soktu amk! 🔱🎯`,
    ]);
  }
  if (weapon === 'javelin') {
    return pick([
      `${killerName}, ${victimName}'ye ${distance}m'den mızrağı götten soktu! 🔱`,
      `${killerName}, ${victimName}'yi ${distance}m'den kazığa oturttu amına koyayım! 🔱`,
      `${killerName}, ${victimName}'nin ebesini ${distance}m'den mızrakla sikti! 🔱`,
    ]);
  }
  if (headshot && distance >= 12) {
    return pick([
      `${killerName}, ${victimName}'yi ${distance}m'den kafasından sikti attı! 🎯`,
      `${killerName}, ${victimName}'nin beynini ${distance}m'den dağıttı amk! 🎯`,
    ]);
  }
  if (headshot) {
    return pick([
      `${killerName}, ${victimName}'nin kafasını götten patlattı! 🔔`,
      `${killerName}, ${victimName}'nin miğferini sikti deldi! 🔔`,
      `${killerName}, ${victimName}'nin kafasını kodumun yavşağı gibi patlattı! 🔔`,
    ]);
  }
  if (weapon === 'crossbow') {
    return pick([
      `${killerName}, ${victimName}'yi arbaletle sikti geçirdi! 🎯`,
      `${killerName}, ${victimName}'nin götünü cıvatayla deldi amk! 🎯`,
    ]);
  }
  if (weapon === 'bow') {
    return pick([
      `${killerName}, ${victimName}'yi oklayarak ebesini belledi! 🏹`,
      `${killerName}, ${victimName}'nin kıçına ok sapladı amına koyayım! 🏹`,
    ]);
  }
  if (weapon === 'knife') {
    return pick(awardMoney ? [
      `🔪 ${killerName}, ${victimName}'yi bıçakla doğrayıp +$1500 cebine koydu amk!`,
      `🔪 ${killerName}, ${victimName}'nin götüne çakıyı takıp geçti piç!`,
      `🔪 ${killerName}, ${victimName}'yi kasap gibi kesti ebesini sikti!`,
    ] : [
      `🔪 ${killerName}, ${victimName}'yi bıçakla dilimledi amk!`,
      `🔪 ${killerName}, ${victimName}'nin götüne çakıyı takıp geçti pezevenk!`,
    ]);
  }
  if (weapon === 'rifle') {
    return pick([
      `🔫 ${killerName}, ${victimName}'yi AK-47 ile tarayıp delik deşik etti amk!`,
      `🔫 ${killerName}, ${victimName}'ye keleşle yargı dağıttı yavşak!`,
      `🔫 ${killerName}, ${victimName}'nin ebesini keleşle belledi amına koyayım!`,
    ]);
  }
  if (weapon === 'awp' && headshot) {
    return pick([
      `🎯 ${killerName}, ${victimName}'nin kafasını ${distance}m'den AWP ile uçurdu amk!`,
      `🎯 ${killerName}, ${victimName}'ye ${distance}m'den dürbünlü sikiş çekti!`,
      `🎯 ${killerName}, ${victimName}'yi ${distance}m'den ebesinin amına kadar uçurdu!`,
    ]);
  }
  if (weapon === 'awp') {
    return pick([
      `🎯 ${killerName}, ${victimName}'yi AWP ile duvara yapıştırdı amına koyayım!`,
      `🎯 ${killerName}, ${victimName}'nin götünden mermiyi çıkardı!`,
      `🎯 ${killerName}, ${victimName}'yi tek mermiyle sikti geçti gavat!`,
    ]);
  }
  if (weapon === 'smg') {
    return pick([
      `🔫 ${killerName}, ${victimName}'yi SMG ile kevgire çevirdi amk!`,
      `🔫 ${killerName}, ${victimName}'yi tarayarak ebesini ağlattı!`,
      `🔫 ${killerName}, ${victimName}'nin götüne 30 mermi boşalttı puşt!`,
    ]);
  }
  if (weapon === 'pistol') {
    return pick([
      `🔫 ${killerName}, ${victimName}'yi tabancayla sikip attı!`,
      `🔫 ${killerName}, ${victimName}'ye tek kurşunla ayarı verdi amk!`,
      `🔫 ${killerName}, ${victimName}'nin beynine sıktı geçti kodumun malı!`,
    ]);
  }
  if (weapon === 'he') {
    return pick([
      `💣 ${killerName}, ${victimName}'nin götünde el bombası patlattı amına koyayım!`,
      `💣 BOOM! ${killerName}, ${victimName}'yi parçalarına ayırdı piç!`,
      `💣 ${killerName}, ${victimName}'nin ebesini bombayla havaya uçurdu!`,
    ]);
  }
  if (weapon === 'spear') {
    return pick([
      `${killerName}, ${victimName}'yi mızrakla şiş kebap sikti! 🔱`,
      `${killerName}, ${victimName}'nin götünü dürttü geçti amk! 🔱`,
    ]);
  }
  return pick([
    `${killerName}, ${victimName}'yi götten yedi! 🍑`,
    `${killerName}, ${victimName}'nin amına koydu! 💀`,
    `${killerName}, ${victimName}'yi sikti attı! ⚔️`,
    `${killerName}, ${victimName}'nin ebesini belledi! ⚔️`,
    `${killerName}, ${victimName}'ye bokunu yedirdi amk! 💀`,
    `${killerName}, ${victimName}'yi götüne tekmeyi basıp sikti! 🍑`,
    `${killerName}, ${victimName}'yi ağlata ağlata sikti puşt! ⚔️`,
    `${killerName}, ${victimName}'yi dümdüz etti kodumun pezevengi! 💀`,
    `${killerName}, ${victimName}'ye yarrak gibi geçirdi gavat! ⚔️`,
  ]);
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
      hat: p.hat || 'none', skin: p.skin || (p.team === 'red' ? 'k_kamuflaj' : 'j_asayis'),
      kills, deaths, kd, hsPct, bestDist: p.bestKillDist || 0,
      captures: p.captures || 0, taunts: p.taunts || 0, title,
    };
  });
  arr.sort((a, b) => b.kd - a.kd || b.kills - a.kills || b.captures - a.captures || a.deaths - b.deaths || a.name.localeCompare(b.name));
  return arr.slice(0, 4).map((item, idx) => ({ ...item, rank: idx + 1, pose: idx }));
}
