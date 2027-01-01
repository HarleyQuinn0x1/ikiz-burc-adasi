export const CS_BLUE_SPAWNS = [
  { x: -5, y: 0, z: -44, yaw: Math.PI },
  { x: 0, y: 0, z: -44, yaw: Math.PI },
  { x: 5, y: 0, z: -44, yaw: Math.PI },
];

export const CS_RED_SPAWNS = [
  { x: -5, y: 1.4, z: 44, yaw: 0 },
  { x: 0, y: 1.4, z: 44, yaw: 0 },
  { x: 5, y: 1.4, z: 44, yaw: 0 },
];

export const CS_FFA_SPAWNS = [
  { x: 0, y: 0, z: -44, yaw: Math.PI },
  { x: 0, y: 1.4, z: 44, yaw: 0 },
  { x: -24, y: 0, z: -36, yaw: -Math.PI * 0.5 },
  { x: 24, y: 0, z: -36, yaw: Math.PI * 0.5 },
  { x: -25, y: 0, z: -8, yaw: -Math.PI * 0.5 },
  { x: 25, y: 0, z: -8, yaw: Math.PI * 0.5 },
  { x: -26, y: 0, z: 20, yaw: -Math.PI * 0.3 },
  { x: 26, y: 0, z: 20, yaw: Math.PI * 0.3 },
  { x: -13, y: 0, z: 8, yaw: -Math.PI * 0.25 },
  { x: 13, y: 0, z: 8, yaw: Math.PI * 0.25 },
];

export const CS_WEAPON_SPECS = {
  knife: { minIntervalMs: 180, bodyDmg: 42, heavyDmg: 68, headDmg: 95, kbH: 2.8, kbY: 0.4 },
  pistol: { slot: 1, minIntervalMs: 90, bodyDmg: 34, headDmg: 85, kbH: 2.0, kbY: 0.4 },
  smg: { slot: 2, minIntervalMs: 35, bodyDmg: 15, headDmg: 20, kbH: 1.2, kbY: 0.2 },
  rifle: { slot: 3, minIntervalMs: 50, bodyDmg: 34, headDmg: 110, kbH: 2.6, kbY: 0.4 },
  awp: { slot: 4, minIntervalMs: 850, bodyDmg: 105, headDmg: 240, kbH: 4.5, kbY: 1.2 },
};

const CS_FFA_SLOTS = {
  ALL: [0, 1, 2, 3, 4, 5, 6, 7],
  MELEE_ONLY: [0, 4, 5, 6, 7],
  RANGED_ONLY: [0, 1, 5, 6, 7],
};

export function getCsSpawnPoint(modeKey, team, slotIndex = 0) {
  if (modeKey === 'FFA') return { ...CS_FFA_SPAWNS[slotIndex % CS_FFA_SPAWNS.length] };
  const arr = team === 'blue' ? CS_BLUE_SPAWNS : CS_RED_SPAWNS;
  return { ...arr[slotIndex % arr.length] };
}

export function resetCsPlayerLoadout(player, weaponModeKey = 'ALL') {
  const allowed = CS_FFA_SLOTS[weaponModeKey] || CS_FFA_SLOTS.ALL;
  player.ownedSlots = new Set(allowed);
  player.weaponSlot = allowed.includes(4) ? 4 : allowed.includes(1) ? 1 : 0;
  player.csNades = { he: 1, flash: 2, smoke: 1 };
  player.lastCsShotAt = 0;
}

const applyHelmet = (victim, damage, headshot) =>
  (headshot && victim?.helmet && (victim.shield || 0) > 0) ? Math.round(damage * 0.7) : damage;

export function handleCsKnife(room, attacker, payload, now, io, applyDamageFn, ffBlockedFn) {
  if (!room || room.settings.gameType !== 'cs' || room.status !== 'playing') return { ok: false };
  if (room.cs && !['KNIFE_ROUND', 'LIVE', 'ROUND_END'].includes(room.cs.phase)) return { ok: false, reason: 'phase_locked' };
  if (!attacker || !attacker.alive || now < (attacker.stunUntil || 0)) return { ok: false };
  const spec = CS_WEAPON_SPECS.knife;
  if (now - (attacker.lastCsShotAt || 0) < spec.minIntervalMs) return { ok: false, reason: 'cooldown' };
  const victim = room.players.get(payload?.targetId);
  if (!victim || !victim.alive || victim.id === attacker.id) return { ok: false };
  if (now < (victim.spawnProtectUntil || 0)) return { ok: false, reason: 'spawn_protected' };
  if (ffBlockedFn(room, attacker, victim)) return { ok: false, reason: 'friendly_fire_off' };
  const hDist = Math.hypot(attacker.x - victim.x, attacker.z - victim.z);
  const vDist = Math.abs(attacker.y - victim.y);
  if (hDist > 6.8 || vDist > 3.5) return { ok: false, reason: 'out_of_range' };
  attacker.lastCsShotAt = now;
  const heavy = Boolean(payload?.heavy);
  const headshot = Boolean(payload?.headshot);
  const raw = headshot ? spec.headDmg : heavy ? spec.heavyDmg : spec.bodyDmg;
  const damage = applyHelmet(victim, raw, headshot);
  const dir = payload?.dir || {}, dLen = Math.hypot(dir.x || 0, dir.z || 0) || 1;
  const kb = { x: ((dir.x || 0) / dLen) * spec.kbH, y: spec.kbY, z: ((dir.z || 0) / dLen) * spec.kbH };
  applyDamageFn(room, attacker, victim, damage, 'knife', kb, payload?.point || { x: victim.x, y: victim.y + 1.1, z: victim.z }, now, io, { headshot });
  return { ok: true, damage, headshot };
}

export function handleCsShoot(room, attacker, payload, socket, now, io, applyDamageFn, ffBlockedFn) {
  if (!room || room.settings.gameType !== 'cs' || room.status !== 'playing') return { ok: false };
  if (room.cs && !['LIVE', 'ROUND_END'].includes(room.cs.phase)) return { ok: false, reason: 'phase_locked' };
  if (!attacker || !attacker.alive || now < (attacker.stunUntil || 0)) return { ok: false };
  const weapon = CS_WEAPON_SPECS[payload?.weapon] && payload.weapon !== 'knife' ? payload.weapon : null;
  if (!weapon) return { ok: false, reason: 'invalid_weapon' };
  const spec = CS_WEAPON_SPECS[weapon];
  if (!attacker.ownedSlots?.has(spec.slot)) return { ok: false, reason: 'not_owned' };
  if (payload?.targetId && now - (attacker.lastCsShotAt || 0) < spec.minIntervalMs) return { ok: false, reason: 'cooldown' };
  if (payload?.targetId) attacker.lastCsShotAt = now;

  socket.to(room.code).emit('cs:tracer', { ownerId: attacker.id, weapon, origin: payload?.origin, endPoint: payload?.endPoint });
  if (!payload?.targetId) return { ok: true, hit: false };
  const victim = room.players.get(payload.targetId);
  if (!victim || !victim.alive || victim.id === attacker.id) return { ok: false };
  if (now < (victim.spawnProtectUntil || 0)) return { ok: false, reason: 'spawn_protected' };
  if (ffBlockedFn(room, attacker, victim)) return { ok: false, reason: 'friendly_fire_off' };

  const headshot = Boolean(payload?.headshot);
  const damage = applyHelmet(victim, headshot ? spec.headDmg : spec.bodyDmg, headshot);
  const dir = payload?.dir || {}, dLen = Math.hypot(dir.x || 0, dir.z || 0) || 1;
  const kb = { x: ((dir.x || 0) / dLen) * spec.kbH, y: spec.kbY, z: ((dir.z || 0) / dLen) * spec.kbH };
  const pt = payload?.point || { x: victim.x, y: victim.y + (headshot ? 1.55 : 1.05), z: victim.z };
  applyDamageFn(room, attacker, victim, damage, weapon, kb, pt, now, io, { headshot });
  return { ok: true, hit: true, damage, headshot };
}

export function handleCsGrenadeThrow(room, attacker, payload, now, io) {
  if (!room || room.settings.gameType !== 'cs' || room.status !== 'playing') return { ok: false };
  if (room.cs && !['LIVE', 'ROUND_END'].includes(room.cs.phase)) return { ok: false, reason: 'phase_locked' };
  if (!attacker || !attacker.alive || now < (attacker.stunUntil || 0)) return { ok: false };
  const kind = payload?.kind;
  if (kind !== 'he' && kind !== 'flash' && kind !== 'smoke') return { ok: false, reason: 'invalid_kind' };
  if (!attacker.csNades) attacker.csNades = { he: 0, flash: 0, smoke: 0 };
  if ((attacker.csNades[kind] || 0) <= 0) return { ok: false, reason: 'empty' };
  const o = payload?.origin, v = payload?.vel;
  if (!o || !v || !Number.isFinite(o.x) || !Number.isFinite(o.y) || !Number.isFinite(o.z)) return { ok: false, reason: 'invalid_payload' };
  attacker.csNades[kind] -= 1;
  if (attacker.csNades[kind] <= 0) attacker.ownedSlots?.delete(kind === 'he' ? 5 : kind === 'flash' ? 6 : 7);
  const id = `gn_${now}_${Math.floor(Math.random() * 9999)}`;
  io.to(room.code).emit('cs:grenadeSpawn', { id, ownerId: attacker.id, kind, origin: { x: o.x, y: o.y, z: o.z }, vel: { x: v.x, y: v.y, z: v.z } });
  return { ok: true, id, left: attacker.csNades[kind] };
}

export function handleCsHeExplode(room, attacker, payload, now, io, applyDamageFn, ffBlockedFn) {
  if (!room || room.settings.gameType !== 'cs' || room.status !== 'playing') return { ok: false };
  if (room.cs && !['LIVE', 'ROUND_END'].includes(room.cs.phase)) return { ok: false };
  const id = String(payload?.id || ''), pt = payload?.point;
  if (!pt || !Number.isFinite(pt.x) || !Number.isFinite(pt.y) || !Number.isFinite(pt.z)) return { ok: false };
  if (!room.explodedNades) room.explodedNades = new Set();
  if (id && room.explodedNades.has(id)) return { ok: false, reason: 'dup' };
  if (id) {
    if (room.explodedNades.size > 64) room.explodedNades.clear();
    room.explodedNades.add(id);
  }

  const point = { x: pt.x, y: pt.y, z: pt.z };
  io.to(room.code).emit('cs:heExplode', { id, ownerId: attacker?.id || null, point });
  const radius = 6.2;
  for (const p of Array.from(room.players.values())) {
    if (!p.alive || now < (p.spawnProtectUntil || 0)) continue;
    if (attacker && p.id !== attacker.id && ffBlockedFn(room, attacker, p)) continue;
    const dx = p.x - point.x, dy = (p.y + 0.9) - point.y, dz = p.z - point.z, d = Math.hypot(dx, dy, dz);
    if (d > radius) continue;
    const ratio = 1 - d / radius, rawDmg = Math.round(18 + 74 * ratio);
    const dmg = attacker && p.id === attacker.id ? Math.round(rawDmg * 0.45) : rawDmg;
    const hLen = Math.hypot(dx, dz) || 1;
    applyDamageFn(room, attacker, p, dmg, 'he', { x: (dx / hLen) * (11 * ratio + 2), y: 4.2, z: (dz / hLen) * (11 * ratio + 2) }, point, now, io, { headshot: false });
  }
  return { ok: true };
}
