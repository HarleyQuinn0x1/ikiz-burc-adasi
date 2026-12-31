export const MAPS = {
  classic: 'İkiz Burç Adası',
  sky: 'Mancınık Adası (Trickshot)',
};

export const HATS = ['none', 'viking', 'wizard', 'pot', 'mohawk', 'bucket'];
export const CAPES = ['none', 'royal', 'shadow', 'neon'];

export const LOBBY_EPITHETS = [
  'Göt Kollayıcı',
  'Sikiş Ustası',
  'Bela Siken',
  'Kıç Avcısı',
  'Amcık Şansı',
  'Kuru Göt',
  'Kral Siken',
  'Borazan Pezevengi',
];

export const SMOKE_COOLDOWN_MS = 16000;
export const SMOKE_DURATION_MS = 7500;
export const PAVISE_COOLDOWN_MS = 14000;
export const PAVISE_MAX_HP = 120;
export const WEATHER_INTERVAL_MS = 45000;

export function pickLobbyEpithet(idx = 0) {
  return LOBBY_EPITHETS[Math.abs(idx) % LOBBY_EPITHETS.length];
}

export function initRoomTactics(room, now) {
  room.pavises = [];
  room.paviseSeq = 0;
  room.crownPlayerId = null;
  room.weather = 'day';
  room.nextWeatherAt = now + WEATHER_INTERVAL_MS;
}

export function handleSmokeThrow(room, player, payload, now, io) {
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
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
  if (!room || room.status !== 'playing' || room.roundPhase !== 'playing') return { ok: false };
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
  const pv = { id: `pv_${++room.paviseSeq}`, ownerId: player.id, x, y, z, yaw, hp: PAVISE_MAX_HP };
  room.pavises.push(pv);
  io.to(room.code).emit('combat:paviseSync', { pavises: room.pavises });
  return { ok: true, pavise: pv, cooldownMs: PAVISE_COOLDOWN_MS };
}

export function handlePaviseHit(room, attacker, payload, now, io) {
  if (!room || room.status !== 'playing' || !Array.isArray(room.pavises)) return { ok: false };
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
    ? '🌙 GECE ÇÖKTÜ! Meşaleler parlıyor...'
    : room.weather === 'fog'
      ? '🌫️ YOĞUN SİS İNDİ! Göz gözü görmüyor!'
      : '☀️ GÜN DOĞDU!';
  io.to(room.code).emit('weather:change', { weather: room.weather, text });
}
