export const HATS = ['none', 'subay_kepi', 'kamuflaj_kepi', 'bere_siyah', 'bere_bordo', 'bere_kamuflaj', 'bere_mavi'];
export const TEAM_SKINS = {
  blue: ['j_asayis', 'j_col'],
  red: ['k_kamuflaj', 'k_harici'],
  ffa: ['j_asayis', 'j_col', 'k_kamuflaj', 'k_harici'],
};
export const SKINS = ['j_asayis', 'j_col', 'k_kamuflaj', 'k_harici'];
export const defaultSkinForTeam = (team) => (team === 'red' ? 'k_kamuflaj' : 'j_asayis');

export const LOBBY_EPITHETS = [
  'Göt Kollayıcı',
  'Sikiş Ustası',
  'Bela Siken',
  'Kıç Avcısı',
  'Amcık Şansı',
  'Kuru Göt',
  'Kral Siken',
  'Borazan Pezevengi',
  'Yarrak Kıran',
  'Taşşak Mühendisi',
  'Sikik Komando',
  'Ebe Şamarlayan',
  'Yavşak Kıran',
  'Gavat Avcısı',
  'Piç Avcısı',
];

export const SMOKE_COOLDOWN_MS = 16000;
export const PAVISE_COOLDOWN_MS = 14000;
export const PAVISE_MAX_HP = 120;
export const PAVISE_LIFETIME_MS = 5000;
export const WEATHER_INTERVAL_MS = 45000;

export const BRIDGE_FALL_DELAY_MS = 1500;
export const BRIDGE_RESPAWN_MS = 10000;
export const MAJOR_BAT_SPOT = { x: 0, y: 0, z: 2.6 };
export const MAJOR_BAT_RESPAWN_MS = 45000;

export function pickLobbyEpithet(idx = 0) {
  return LOBBY_EPITHETS[Math.abs(idx) % LOBBY_EPITHETS.length];
}

export function initRoomBridge(room) {
  if (!room?.settings?.crumblingBridge) { room.bridge = null; return null; }
  const tiles = [];
  let id = 0;
  for (let row = 0; row < 6; row++) {
    const minZ = -9 + row * 3, maxZ = minZ + 3;
    for (let col = 0; col < 2; col++) {
      const minX = -2.6 + col * 2.6, maxX = minX + 2.6;
      tiles.push({ id: id++, minX, maxX, minZ, maxZ, state: 'intact', changeAt: 0 });
    }
  }
  room.bridge = tiles;
  return tiles;
}

export function initRoomMajorBat(room) {
  room.majorBat = { x: MAJOR_BAT_SPOT.x, y: MAJOR_BAT_SPOT.y, z: MAJOR_BAT_SPOT.z, active: true, respawnAt: 0 };
  return room.majorBat;
}

export function initRoomTactics(room, now) {
  room.pavises = [];
  room.paviseSeq = 0;
  room.crownPlayerId = null;
  room.weather = 'day';
  room.nextWeatherAt = now + WEATHER_INTERVAL_MS;
  initRoomBridge(room);
  initRoomMajorBat(room);
}

export function handleSmokeThrow(room, player, payload, now, io) {
  if (!room || room.settings.gameType === 'cs' || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
  if (!player || !player.alive || now < player.stunUntil) return { ok: false };
  if (now < (player.smokeCooldownUntil || 0)) {
    return { ok: false, reason: 'cooldown', cooldownMs: player.smokeCooldownUntil - now };
  }
  const o = payload?.origin, v = payload?.vel;
  if (!o || !v || !Number.isFinite(o.x) || !Number.isFinite(o.y) || !Number.isFinite(o.z)) {
    return { ok: false, reason: 'invalid_payload' };
  }
  player.smokeCooldownUntil = now + SMOKE_COOLDOWN_MS;
  io.to(room.code).emit('combat:smokeSpawn', {
    ownerId: player.id,
    origin: { x: o.x, y: o.y, z: o.z },
    vel: { x: v.x, y: v.y, z: v.z },
    cooldownMs: SMOKE_COOLDOWN_MS,
  });
  return { ok: true, cooldownMs: SMOKE_COOLDOWN_MS };
}

export function handlePavisePlace(room, player, payload, now, io) {
  if (!room || room.settings.gameType === 'cs' || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
  if (!player || !player.alive || now < player.stunUntil) return { ok: false };
  if (now < (player.paviseCooldownUntil || 0)) {
    return { ok: false, reason: 'cooldown', cooldownMs: player.paviseCooldownUntil - now };
  }
  let x = Number(payload?.x), y = Number(payload?.y), z = Number(payload?.z);
  const yaw = Number(payload?.yaw) || 0;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return { ok: false, reason: 'invalid_pos' };
  if (Math.hypot(x - player.x, z - player.z) > 6.5 || Math.abs(y - player.y) > 5.0) {
    x = player.x - Math.sin(yaw) * 2.2;
    z = player.z - Math.cos(yaw) * 2.2;
    y = player.y;
  }
  player.paviseCooldownUntil = now + PAVISE_COOLDOWN_MS;
  if (!Array.isArray(room.pavises)) room.pavises = [];
  room.pavises = room.pavises.filter((pv) => pv.ownerId !== player.id);
  const pv = {
    id: `pv_${++room.paviseSeq}`, ownerId: player.id, x, y, z, yaw,
    hp: PAVISE_MAX_HP, expiresAt: now + PAVISE_LIFETIME_MS,
  };
  room.pavises.push(pv);
  io.to(room.code).emit('combat:paviseSync', { pavises: room.pavises });
  return { ok: true, pavise: pv, cooldownMs: PAVISE_COOLDOWN_MS };
}

export function stepRoomPavises(room, now, io) {
  if (!room || room.status !== 'playing' || !Array.isArray(room.pavises) || !room.pavises.length) return;
  let removed = false;
  for (let i = room.pavises.length - 1; i >= 0; i--) {
    const pv = room.pavises[i];
    if (pv.expiresAt && now >= pv.expiresAt) {
      room.pavises.splice(i, 1);
      removed = true;
      io.to(room.code).emit('combat:paviseBreak', { paviseId: pv.id, point: { x: pv.x, y: pv.y + 0.8, z: pv.z } });
    }
  }
  if (removed) io.to(room.code).emit('combat:paviseSync', { pavises: room.pavises });
}

export function handlePaviseHit(room, _attacker, payload, _now, io) {
  if (!room || room.settings.gameType === 'cs' || room.status !== 'playing' || !Array.isArray(room.pavises)) return { ok: false };
  const idx = room.pavises.findIndex((p) => p.id === payload?.paviseId);
  if (idx === -1) return { ok: false, reason: 'not_found' };
  const pv = room.pavises[idx];
  const dmg = payload?.weapon === 'cannon' ? PAVISE_MAX_HP : Math.max(20, Math.min(75, Number(payload?.damage) || 40));
  pv.hp -= dmg;
  if (pv.hp <= 0) {
    room.pavises.splice(idx, 1);
    io.to(room.code).emit('combat:paviseBreak', { paviseId: pv.id, point: { x: pv.x, y: pv.y + 0.8, z: pv.z } });
    io.to(room.code).emit('combat:paviseSync', { pavises: room.pavises });
    return { ok: true, broken: true, hp: 0 };
  }
  io.to(room.code).emit('combat:paviseSync', { pavises: room.pavises });
  return { ok: true, broken: false, hp: pv.hp };
}

export function stepRoomBridge(room, now, io) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing' || !Array.isArray(room.bridge)) return;
  let dirty = false;
  for (let i = 0; i < room.bridge.length; i++) {
    const t = room.bridge[i];
    if (t.state === 'intact') {
      let stepped = false;
      for (const p of room.players.values()) {
        if (p.alive && p.y >= -0.3 && p.y <= 0.45 && p.x >= t.minX - 0.35 && p.x <= t.maxX + 0.35 && p.z >= t.minZ - 0.35 && p.z <= t.maxZ + 0.35) { stepped = true; break; }
      }
      if (stepped) { t.state = 'shaking'; t.changeAt = now + BRIDGE_FALL_DELAY_MS; dirty = true; }
    } else if (t.state === 'shaking' && now >= t.changeAt) {
      t.state = 'fallen'; t.changeAt = now + BRIDGE_RESPAWN_MS; dirty = true;
    } else if (t.state === 'fallen' && now >= t.changeAt) {
      t.state = 'intact'; t.changeAt = 0; dirty = true;
    }
  }
  if (dirty) io.to(room.code).emit('bridge:sync', { tiles: room.bridge.map((t) => ({ id: t.id, state: t.state })) });
}

export function stepRoomMajorBat(room, now, io) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing' || !room.majorBat) return;
  const bat = room.majorBat;
  if (!bat.active) {
    if (bat.respawnAt > 0 && now >= bat.respawnAt) {
      bat.active = true; bat.respawnAt = 0;
      io.to(room.code).emit('majorBat:sync', { majorBat: bat });
    }
    return;
  }
  for (const p of room.players.values()) {
    if (!p.alive) continue;
    if (!p.ownedSlots) p.ownedSlots = new Set();
    if (p.ownedSlots.has(4)) continue;
    if (Math.abs(p.y - bat.y) > 1.6 || Math.hypot(p.x - bat.x, p.z - bat.z) > 1.85) continue;
    p.ownedSlots.add(4);
    p.weaponSlot = 4;
    bat.active = false;
    bat.respawnAt = now + MAJOR_BAT_RESPAWN_MS;
    io.to(room.code).emit('majorBat:picked', { playerId: p.id, majorBat: bat });
    break;
  }
}

export function updateCrownLeader(room, isFfa) {
  if (!isFfa) { room.crownPlayerId = null; return null; }
  let best = null;
  for (const p of room.players.values()) {
    const st = p.streak || 0;
    if (st < 2) continue;
    if (!best || st > (best.streak || 0) || (st === (best.streak || 0) && (p.kills || 0) > (best.kills || 0))) {
      best = p;
    }
  }
  room.crownPlayerId = best ? best.id : null;
  return room.crownPlayerId;
}

export function stepRoomWeather(room, now, io) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return;
  if (!room.nextWeatherAt || now < room.nextWeatherAt) return;
  if (room.weather === 'day') {
    room.weather = Math.random() < 0.55 ? 'night' : 'fog';
  } else {
    room.weather = 'day';
  }
  room.nextWeatherAt = now + WEATHER_INTERVAL_MS;
  const text = room.weather === 'night'
    ? '🌙 GECE ÇÖKTÜ! Ay ışığı çıktı...'
    : room.weather === 'fog'
      ? '🌫️ YOĞUN SİS İNDİ! Göz gözü görmüyor!'
      : '☀️ GÜN DOĞDU!';
  io.to(room.code).emit('weather:change', { weather: room.weather, text });
}
