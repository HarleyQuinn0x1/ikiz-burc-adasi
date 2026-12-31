import { buildTop4Showcase, initRoomFlags } from './features.js';
import { initRoomTactics } from './tactics.js';
import { getCsSpawnPoint, resetCsPlayerLoadout } from './csMode.js';
import { initCsMatch, isCsCompetitive, stepCsMatch } from './csMatch.js';

export const TEAM_COLORS = { blue: '#2b6cb0', red: '#d93838' };
export const FFA_COLORS = ['#ff7b1c', '#1cc978', '#a34dff', '#ffd026', '#14c8e8', '#ff3d9a', '#8be024', '#ff5252'];

export const MODES = {
  FFA: { label: 'FFA (Serbest)', isTeam: false, isDuel: false, maxPlayers: 8, teamSize: 0, targetScore: 15 },
  TDM_2V2: { label: '2v2 TDM', isTeam: true, isDuel: false, maxPlayers: 4, teamSize: 2, targetScore: 15 },
  TDM_3V3: { label: '3v3 TDM', isTeam: true, isDuel: false, maxPlayers: 6, teamSize: 3, targetScore: 20 },
  DUEL_1V1: { label: '1v1 Düello', isTeam: true, isDuel: true, maxPlayers: 2, teamSize: 1, targetScore: 5 },
  DUEL_2V2: { label: '2v2 Düello', isTeam: true, isDuel: true, maxPlayers: 4, teamSize: 2, targetScore: 5 },
  DUEL_3V3: { label: '3v3 Düello', isTeam: true, isDuel: true, maxPlayers: 6, teamSize: 3, targetScore: 5 },
  CTF_1V1: { label: '1v1 Bayrak Kapmaca', isTeam: true, isDuel: false, isCtf: true, maxPlayers: 2, teamSize: 1, targetScore: 3 },
  CTF_2V2: { label: '2v2 Bayrak Kapmaca', isTeam: true, isDuel: false, isCtf: true, maxPlayers: 4, teamSize: 2, targetScore: 3 },
  CTF_3V3: { label: '3v3 Bayrak Kapmaca', isTeam: true, isDuel: false, isCtf: true, maxPlayers: 6, teamSize: 3, targetScore: 3 },
};

export const WEAPON_MODES = {
  ALL: { label: 'Tümü', slots: [0, 1, 2, 3], names: ['sword', 'spear', 'bow', 'crossbow'] },
  MELEE_ONLY: { label: 'Sadece Yakın Dövüş', slots: [0, 1], names: ['sword', 'spear'] },
  RANGED_ONLY: { label: 'Sadece Ok-Arbalet', slots: [2, 3], names: ['bow', 'crossbow'] },
};

export const WEAPON_NAME_BY_SLOT = ['sword', 'spear', 'bow', 'crossbow', 'major_bat'];

const BLUE_SPAWNS = [
  { x: -4.5, y: 3.4, z: -29.6, yaw: Math.PI },
  { x: 0, y: 3.4, z: -29.6, yaw: Math.PI },
  { x: 4.5, y: 3.4, z: -29.6, yaw: Math.PI },
];

const RED_SPAWNS = [
  { x: -4.5, y: 3.4, z: 29.6, yaw: 0 },
  { x: 0, y: 3.4, z: 29.6, yaw: 0 },
  { x: 4.5, y: 3.4, z: 29.6, yaw: 0 },
];

const FFA_SPAWNS = [
  { x: 0, y: 3.4, z: -29.6, yaw: Math.PI },
  { x: 0, y: 3.4, z: 29.6, yaw: 0 },
  { x: -19, y: 0, z: -14, yaw: -Math.PI * 0.7 },
  { x: 19, y: 0, z: -14, yaw: Math.PI * 0.7 },
  { x: -19, y: 0, z: 14, yaw: -Math.PI * 0.3 },
  { x: 19, y: 0, z: 14, yaw: Math.PI * 0.3 },
  { x: 0, y: 0, z: -16, yaw: Math.PI },
  { x: 0, y: 0, z: 16, yaw: 0 },
];

export const LOOT_SPOTS = [
  [-7.5, 3.4, -28.8], [7.5, 3.4, -28.8], [-7.5, 3.4, 28.8], [7.5, 3.4, 28.8],
  [-6.5, 0, -16], [6.5, 0, -16], [-6.5, 0, 16], [6.5, 0, 16],
  [-19, 0, -21], [19, 0, -21], [-19, 0, 21], [19, 0, 21],
  [-16.5, 0, -6.5], [16.5, 0, 6.5], [1.2, 0, 3.2], [-1.2, 0, -3.2],
];

export const HEART_SPOTS = [[-18.2, 0, 0], [18.2, 0, 0]];
export const SHIELD_SPOT = [0, 0, 0];
export const SHIELD_RESPAWN_MS = 180000;
export const SHIELD_AMOUNT = 50;
export const MAX_SHIELD = 50;
export const SPAWN_PROTECT_MS = 3000;
export const CANNON_SPOTS = [
  { id: 0, x: 0, y: 4.95, z: -26.8, baseYaw: Math.PI },
  { id: 1, x: 0, y: 4.95, z: 26.8, baseYaw: 0 },
];
export const CANNON_COOLDOWN_MS = 3000;
export const LOG_COOLDOWN_MS = 10000;
export const LOG_DAMAGE = 35;
export const LOG_SPOTS = [
  { id: 0, x: -13, startZ: -25.8, dirZ: 1, btnX: -10.65, btnY: 3.4, btnZ: -27.2 },
  { id: 1, x: 13, startZ: -25.8, dirZ: 1, btnX: 10.65, btnY: 3.4, btnZ: -27.2 },
  { id: 2, x: -13, startZ: 25.8, dirZ: -1, btnX: -10.65, btnY: 3.4, btnZ: 27.2 },
  { id: 3, x: 13, startZ: 25.8, dirZ: -1, btnX: 10.65, btnY: 3.4, btnZ: 27.2 },
];

const LOOT_COUNT = 10;
const LOOT_RESPAWN_MS = 15000;
export const HEART_RESPAWN_MS = 120000;
export const HEART_HEAL = 45;
const PICKUP_RADIUS = 1.85;
const PICKUP_HEIGHT = 1.6;

function shuffle(arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export function spawnRoomPickups(room) {
  const allowed = getWeaponMode(room.settings.weaponMode).slots;
  const spots = shuffle(LOOT_SPOTS).slice(0, LOOT_COUNT);
  const slotPool = [];
  for (const s of allowed) slotPool.push(s, s);
  while (slotPool.length < spots.length) {
    slotPool.push(allowed[Math.floor(Math.random() * allowed.length)]);
  }
  const slots = shuffle(slotPool);
  const roundTag = room.round || 1;
  room.pickups = spots.map(([x, y, z], i) => {
    const slot = slots[i];
    return {
      id: `pk_${roundTag}_${i}`,
      slot,
      weapon: WEAPON_NAME_BY_SLOT[slot],
      x,
      y,
      z,
      active: true,
      respawnAt: 0,
    };
  });
  return room.pickups;
}

export function spawnRoomHearts(room) {
  room.hearts = HEART_SPOTS.map(([x, y, z], i) => ({ id: `ht_${i}`, x, y, z, active: true, respawnAt: 0 }));
  return room.hearts;
}

export function spawnRoomShield(room) {
  room.shield = { id: 'sh_0', x: SHIELD_SPOT[0], y: SHIELD_SPOT[1], z: SHIELD_SPOT[2], active: true, respawnAt: 0 };
  return room.shield;
}

export function initRoomCannons(room) {
  room.cannons = CANNON_SPOTS.map((c) => ({ ...c, cooldownUntil: 0 }));
  return room.cannons;
}

export function initRoomLogs(room) {
  room.logs = LOG_SPOTS.map((l) => ({ ...l, cooldownUntil: 0 }));
  room.activeLogs = [];
  return room.logs;
}

function resetPlayerLoadout(player, weaponModeKey) {
  if (getWeaponMode(weaponModeKey).slots.includes(0)) {
    player.ownedSlots = new Set([0]);
    player.weaponSlot = 0;
  } else {
    player.ownedSlots = new Set();
    player.weaponSlot = -1;
  }
}

export function getMode(modeKey) {
  return MODES[modeKey] || MODES.TDM_2V2;
}

export function getWeaponMode(key) {
  return WEAPON_MODES[key] || WEAPON_MODES.ALL;
}

export function isWeaponAllowed(weaponModeKey, weaponName) {
  return getWeaponMode(weaponModeKey).names.includes(weaponName);
}

export function getSpawnPoint(modeKey, team, slotIndex = 0, gameType = 'medieval') {
  if (gameType === 'cs') return getCsSpawnPoint(modeKey, team, slotIndex);
  const mode = getMode(modeKey);
  if (!mode.isTeam) {
    const sp = FFA_SPAWNS[slotIndex % FFA_SPAWNS.length];
    return { ...sp };
  }
  const arr = team === 'blue' ? BLUE_SPAWNS : RED_SPAWNS;
  return { ...arr[slotIndex % arr.length] };
}

export function resetPlayersForRound(room) {
  let blueIdx = 0, redIdx = 0, ffaIdx = 0;
  const spawns = {};
  const now = Date.now();
  const isTeam = getMode(room.settings.mode).isTeam;
  const isCs = room.settings.gameType === 'cs';
  if (isCs && isTeam) return initCsMatch(room, now);
  if (isCs) room.explodedNades = new Set();

  for (const p of room.players.values()) {
    const idx = isTeam ? (p.team === 'blue' ? blueIdx++ : redIdx++) : ffaIdx++;
    const sp = getSpawnPoint(room.settings.mode, p.team, idx, room.settings.gameType);
    p.x = sp.x; p.y = sp.y; p.z = sp.z; p.yaw = sp.yaw; p.pitch = -0.04;
    p.onGround = true; p.hp = 100; p.shield = 0; p.alive = true;
    p.spawnProtectUntil = now + SPAWN_PROTECT_MS;
    if (isCs) resetCsPlayerLoadout(p, room.settings.weaponMode);
    else resetPlayerLoadout(p, room.settings.weaponMode);
    p.swinging = false; p.parrying = false; p.bowCharge = 0;
    p.parryUntil = 0; p.parryStartedAt = 0; p.stunUntil = 0; p.respawnAt = 0;
    p.burnUntil = 0; p.burnNextTick = 0; p.javelinThrownUntil = 0; p.tauntUntil = 0; p.tauntCooldownUntil = 0;
    p.streak = 0; p.smokeCooldownUntil = 0; p.paviseCooldownUntil = 0;
    p.lastAttackAt = 0; p.lastBowAt = 0; p.lastCrossbowAt = 0;
    p.lastAttackerId = null; p.lastAttackWeapon = null; p.lastAttackTime = 0;
    spawns[p.id] = sp;
  }
  const mode = getMode(room.settings.mode);
  const flags = initRoomFlags(room, Boolean(mode.isCtf));
  if (isCs) {
    room.pickups = []; room.hearts = []; room.shield = null; room.cannons = []; room.logs = []; room.activeLogs = []; room.bridge = null; room.majorBat = null; room.pavises = []; room.weather = 'day';
    return { spawns, pickups: [], hearts: [], shield: null, cannons: [], logs: [], flags, weather: 'day', pavises: [], bridge: null, majorBat: null };
  }
  const pickups = spawnRoomPickups(room), hearts = spawnRoomHearts(room);
  const shield = mode.isDuel ? null : spawnRoomShield(room);
  if (mode.isDuel) room.shield = null;
  const cannons = initRoomCannons(room), logs = initRoomLogs(room);
  initRoomTactics(room, now);
  return { spawns, pickups, hearts, shield, cannons, logs, flags, weather: room.weather, pavises: room.pavises, bridge: room.bridge, majorBat: room.majorBat };
}

export function buildStandings(room) {
  return Array.from(room.players.values())
    .map((p) => ({
      id: p.id,
      name: p.name,
      team: p.team,
      color: p.color,
      kills: p.kills,
      deaths: p.deaths,
      ping: p.ping,
    }))
    .sort((a, b) => b.kills - a.kills || a.deaths - b.deaths || a.name.localeCompare(b.name));
}

export function endMatch(room, winner, io) {
  if (room.status === 'finished') return;
  room.status = 'finished'; room.roundPhase = 'ended'; room.nextRoundAt = 0;
  const mode = getMode(room.settings.mode);
  let winnerLabel = 'Berabere!';
  if (mode.isTeam) { winnerLabel = winner === 'blue' ? 'Jandarma Asayiş Kazandı!' : winner === 'red' ? 'TSK Kara Kuvvetleri Kazandı!' : winnerLabel; }
  else if (winner && typeof winner === 'object') winnerLabel = `${winner.name} Kazandı!`;
  io.to(room.code).emit('match:over', {
    winner: typeof winner === 'string' ? winner : winner?.id || 'draw',
    winnerLabel, mode: room.settings.mode, scores: { ...room.scores },
    standings: buildStandings(room), top4: buildTop4Showcase(room),
  });
}

export function evaluateMatchProgress(room, now, io, serializeRoomFn = null) {
  if (room.status !== 'playing') return;
  if (isCsCompetitive(room)) { stepCsMatch(room, now, io, endMatch, serializeRoomFn); return; }
  const mode = getMode(room.settings.mode);
  const players = Array.from(room.players.values());

  // Loot respawn & walk-over pickup checks during active play
  if (room.roundPhase === 'playing' && Array.isArray(room.pickups) && room.pickups.length > 0) {
    let revived = false;
    for (const pk of room.pickups) {
      if (!pk.active && pk.respawnAt > 0 && now >= pk.respawnAt) {
        pk.active = true;
        pk.respawnAt = 0;
        revived = true;
      }
    }
    if (revived) {
      io.to(room.code).emit('loot:sync', { pickups: room.pickups });
    }
    for (const p of players) {
      if (!p.alive) continue;
      if (!p.ownedSlots) p.ownedSlots = new Set();
      for (const pk of room.pickups) {
        if (!pk.active || p.ownedSlots.has(pk.slot)) continue;
        if (Math.abs(p.y - pk.y) > PICKUP_HEIGHT) continue;
        if (Math.hypot(p.x - pk.x, p.z - pk.z) > PICKUP_RADIUS) continue;
        p.ownedSlots.add(pk.slot);
        if (p.weaponSlot === -1) p.weaponSlot = pk.slot;
        pk.active = false;
        pk.respawnAt = mode.isDuel ? 0 : now + LOOT_RESPAWN_MS;
        io.to(room.code).emit('loot:picked', {
          pickupId: pk.id,
          playerId: p.id,
          slot: pk.slot,
          weapon: pk.weapon,
          pickups: room.pickups,
        });
      }
    }
  }

  // Health heart respawn (120s) & walk-over healing checks
  if (room.roundPhase === 'playing' && Array.isArray(room.hearts) && room.hearts.length > 0) {
    let heartRevived = false;
    for (const h of room.hearts) {
      if (!h.active && h.respawnAt > 0 && now >= h.respawnAt) {
        h.active = true; h.respawnAt = 0; heartRevived = true;
      }
    }
    if (heartRevived) io.to(room.code).emit('hearts:sync', { hearts: room.hearts });
    for (const p of players) {
      if (!p.alive || p.hp >= 100) continue;
      for (const h of room.hearts) {
        if (!h.active || Math.abs(p.y - h.y) > PICKUP_HEIGHT || Math.hypot(p.x - h.x, p.z - h.z) > PICKUP_RADIUS) continue;
        const healed = Math.min(100 - p.hp, HEART_HEAL);
        p.hp += healed; h.active = false; h.respawnAt = now + HEART_RESPAWN_MS;
        io.to(room.code).emit('heart:picked', { heartId: h.id, playerId: p.id, healed, hp: p.hp, hearts: room.hearts });
      }
    }
  }

  // Center bridge shield respawn (180s) & walk-over pickup checks
  if (room.roundPhase === 'playing' && room.shield) {
    if (!room.shield.active && room.shield.respawnAt > 0 && now >= room.shield.respawnAt) {
      room.shield.active = true; room.shield.respawnAt = 0;
      io.to(room.code).emit('shield:sync', { shield: room.shield });
    }
    if (room.shield.active) {
      for (const p of players) {
        if (!p.alive || (p.shield || 0) >= MAX_SHIELD) continue;
        if (Math.abs(p.y - room.shield.y) > PICKUP_HEIGHT || Math.hypot(p.x - room.shield.x, p.z - room.shield.z) > PICKUP_RADIUS) continue;
        const gained = Math.min(MAX_SHIELD - (p.shield || 0), SHIELD_AMOUNT);
        p.shield = (p.shield || 0) + gained;
        room.shield.active = false; room.shield.respawnAt = now + SHIELD_RESPAWN_MS;
        io.to(room.code).emit('shield:picked', { playerId: p.id, gained, shield: p.shield, pickup: room.shield });
        break;
      }
    }
  }

  if (mode.isDuel) {
    if (room.roundPhase === 'playing') {
      const hasBlue = players.some((p) => p.team === 'blue');
      const hasRed = players.some((p) => p.team === 'red');
      if (!hasBlue && !hasRed) return;

      const aliveBlue = players.filter((p) => p.team === 'blue' && p.alive).length;
      const aliveRed = players.filter((p) => p.team === 'red' && p.alive).length;
      if ((hasBlue && aliveBlue === 0) || (hasRed && aliveRed === 0)) {
        let winnerTeam = 'draw';
        if (aliveBlue > 0 && aliveRed === 0) winnerTeam = 'blue';
        else if (aliveRed > 0 && aliveBlue === 0) winnerTeam = 'red';
        if (winnerTeam === 'blue' || winnerTeam === 'red') {
          room.scores[winnerTeam] += 1;
        }
        if (winnerTeam !== 'draw' && room.scores[winnerTeam] >= mode.targetScore) {
          endMatch(room, winnerTeam, io);
          return;
        }
        room.roundPhase = 'roundEnd';
        room.nextRoundAt = now + 3000;
        io.to(room.code).emit('match:roundEnd', {
          winnerTeam,
          scores: { ...room.scores },
          round: room.round,
          nextRoundIn: 3,
        });
      }
    } else if (room.roundPhase === 'roundEnd' && now >= room.nextRoundAt) {
      room.round += 1;
      room.roundPhase = 'playing';
      room.nextRoundAt = 0;
      const { spawns, pickups, hearts, shield, cannons, flags, weather, pavises, bridge, majorBat } = resetPlayersForRound(room);
      io.to(room.code).emit('match:roundStart', { round: room.round, spawns, pickups, hearts, shield, cannons, flags, weather, pavises, bridge, majorBat, scores: { ...room.scores } });
    }
    return;
  }

  // Non-duel (FFA / TDM): handle individual 3s respawns & score victory
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (!p.alive && p.respawnAt > 0 && now >= p.respawnAt) {
      const sp = getSpawnPoint(room.settings.mode, p.team, i, room.settings.gameType);
      p.x = sp.x; p.y = sp.y; p.z = sp.z; p.yaw = sp.yaw; p.pitch = -0.04;
      p.hp = 100; p.shield = 0; p.alive = true; p.respawnAt = 0; p.stunUntil = 0; p.parryUntil = 0;
      p.spawnProtectUntil = now + SPAWN_PROTECT_MS;
      p.lastAttackerId = null;
      if (room.settings.gameType === 'cs') resetCsPlayerLoadout(p, room.settings.weaponMode);
      else resetPlayerLoadout(p, room.settings.weaponMode);
      io.to(room.code).emit('player:respawn', {
        playerId: p.id,
        spawn: sp,
        shield: 0,
        protected: true,
        weaponSlot: p.weaponSlot,
        ownedSlots: Array.from(p.ownedSlots),
      });
    }
  }

  if (mode.isTeam && !mode.isCtf) {
    if (room.scores.blue >= mode.targetScore) endMatch(room, 'blue', io);
    else if (room.scores.red >= mode.targetScore) endMatch(room, 'red', io);
  } else if (!mode.isTeam) {
    const leader = players.find((p) => p.kills >= mode.targetScore);
    if (leader) endMatch(room, leader, io);
  }
}
