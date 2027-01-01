import { HATS, SKINS, TEAM_SKINS, defaultSkinForTeam, pickLobbyEpithet } from './tactics.js';
import { serializeCsState } from './csMatch.js';
import { normalizeCsMap } from './csMaps.js';
import {
  FFA_COLORS,
  MODES,
  TEAM_COLORS,
  WEAPON_MODES,
  getMode,
  resetPlayersForRound,
} from './gameModes.js';

const rooms = new Map();
const socketToRoom = new Map();

function cleanName(name) {
  const s = String(name || '').trim().slice(0, 18);
  return s || `Şövalye_${Math.floor(100 + Math.random() * 899)}`;
}

function generateCode() {
  for (let i = 0; i < 500; i++) {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    if (!rooms.has(code)) return code;
  }
  return String(Date.now()).slice(-4);
}

function pickFfaColor(room) {
  const used = new Set(Array.from(room.players.values()).map((p) => p.color));
  for (const c of FFA_COLORS) if (!used.has(c)) return c;
  return FFA_COLORS[room.players.size % FFA_COLORS.length];
}

function pickTeam(room) {
  const mode = getMode(room.settings.mode);
  if (!mode.isTeam) return 'ffa';
  let blue = 0;
  let red = 0;
  for (const p of room.players.values()) {
    if (p.team === 'blue') blue++;
    else if (p.team === 'red') red++;
  }
  if (blue <= red && blue < mode.teamSize) return 'blue';
  if (red < mode.teamSize) return 'red';
  return 'blue';
}

function makePlayer(socketId, name, room, team, isHost) {
  const mode = getMode(room.settings.mode);
  const color = mode.isTeam ? TEAM_COLORS[team] || TEAM_COLORS.blue : pickFfaColor(room);
  return {
    id: socketId,
    name: cleanName(name),
    team: mode.isTeam ? team : 'ffa',
    color,
    ready: isHost,
    kills: 0, deaths: 0, streak: 0, headshots: 0, bestKillDist: 0, taunts: 0, captures: 0, javelinKills: 0,
    hat: 'none', skin: defaultSkinForTeam(mode.isTeam ? team : 'ffa'), epithet: pickLobbyEpithet(room.players.size),
    ping: 0,
    x: 0, y: 0, z: 0, yaw: 0, pitch: -0.04, crouching: false, walking: false, onGround: true,
    hp: 100, shield: 0, spawnProtectUntil: 0, alive: true,
    weaponSlot: -1, ownedSlots: new Set(), swinging: false, parrying: false,
    parryUntil: 0, parryStartedAt: 0, parryCooldownUntil: 0, stunUntil: 0, respawnAt: 0,
    burnUntil: 0, burnNextTick: 0, javelinThrownUntil: 0, tauntUntil: 0, tauntCooldownUntil: 0,
    smokeCooldownUntil: 0, paviseCooldownUntil: 0,
    lastAttackAt: 0, lastBowAt: 0, lastCrossbowAt: 0, lastCsShotAt: 0,
    csNades: { he: 0, flash: 0, smoke: 0 }, money: 800, helmet: false, _survivedPrev: false,
    lastAttackerId: null, lastAttackWeapon: null, lastAttackTime: 0,
  };
}

export function getRoomBySocket(socketId) {
  const code = socketToRoom.get(socketId);
  return code ? rooms.get(code) || null : null;
}

export function getAllRooms() {
  return rooms.values();
}

export function createRoom(socketId, nickname, requestedCode, requestedGameType = 'medieval', requestedCsMap = 'dust2') {
  leaveRoom(socketId);
  const wantTest = String(requestedCode || '').trim().toUpperCase() === 'TEST';
  let code;
  if (wantTest && (!rooms.has('TEST') || rooms.get('TEST').players.size === 0)) {
    code = 'TEST';
  } else {
    code = generateCode();
  }
  const gameType = requestedGameType === 'cs' ? 'cs' : 'medieval';
  const room = {
    code,
    hostId: socketId,
    status: 'lobby',
    settings: { gameType, csMap: normalizeCsMap(requestedCsMap), mode: 'TDM_2V2', crumblingBridge: false, friendlyFire: false, weaponMode: 'ALL' },
    players: new Map(),
    scores: { blue: 0, red: 0 },
    round: 1,
    roundPhase: 'lobby',
    nextRoundAt: 0,
    pickups: [],
    hearts: [],
    shield: null,
    cannons: [],
    flags: null,
    pavises: [],
    bridge: null,
    majorBat: null,
    explodedNades: new Set(),
    cs: null,
    crownPlayerId: null,
    weather: 'day',
    nextWeatherAt: 0,
  };
  const host = makePlayer(socketId, nickname, room, 'blue', true);
  room.players.set(socketId, host);
  rooms.set(code, room);
  socketToRoom.set(socketId, code);
  return room;
}

export function joinRoom(code, socketId, nickname) {
  const cleanCode = String(code || '').trim().toUpperCase();
  const room = rooms.get(cleanCode);
  if (!room) return { ok: false, error: 'Oda bulunamadı.' };
  if (room.status !== 'lobby') return { ok: false, error: 'Bu odada maç zaten başladı.' };
  const mode = getMode(room.settings.mode);
  if (room.players.size >= mode.maxPlayers) return { ok: false, error: 'Oda dolu.' };

  leaveRoom(socketId);
  const team = pickTeam(room);
  const player = makePlayer(socketId, nickname, room, team, false);
  room.players.set(socketId, player);
  socketToRoom.set(socketId, cleanCode);
  return { ok: true, room };
}

export function leaveRoom(socketId) {
  const code = socketToRoom.get(socketId);
  if (!code) return null;
  socketToRoom.delete(socketId);
  const room = rooms.get(code);
  if (!room) return null;
  room.players.delete(socketId);
  if (room.players.size === 0) {
    rooms.delete(code);
    return null;
  }
  if (room.hostId === socketId) {
    const nextHost = room.players.values().next().value;
    room.hostId = nextHost.id;
    nextHost.ready = true;
  }
  return room;
}

export function updateSettings(room, socketId, patch) {
  if (!room || room.hostId !== socketId) return { ok: false, error: 'Sadece oda kurucusu değiştirebilir.' };
  if (room.status !== 'lobby') return { ok: false, error: 'Maç sırasında ayar değiştirilemez.' };

  const modeChanged = patch?.mode && MODES[patch.mode] && patch.mode !== room.settings.mode;
  if (patch?.mode && MODES[patch.mode]) {
    room.settings.mode = patch.mode;
  }
  if (typeof patch?.friendlyFire === 'boolean') {
    room.settings.friendlyFire = patch.friendlyFire;
  }
  if (patch?.weaponMode && WEAPON_MODES[patch.weaponMode]) {
    room.settings.weaponMode = patch.weaponMode;
  }
  if (patch?.gameType === 'cs' || patch?.gameType === 'medieval') {
    room.settings.gameType = patch.gameType;
  }
  if (patch?.csMap) {
    room.settings.csMap = normalizeCsMap(patch.csMap);
  }
  if (typeof patch?.crumblingBridge === 'boolean') {
    room.settings.crumblingBridge = patch.crumblingBridge;
  }

  const mode = getMode(room.settings.mode);
  if (modeChanged) {
    let blue = 0;
    let red = 0;
    let idx = 0;
    for (const p of room.players.values()) {
      if (mode.isTeam) {
        if (blue <= red && blue < mode.teamSize) { p.team = 'blue'; blue++; }
        else if (red < mode.teamSize) { p.team = 'red'; red++; }
        else { p.team = idx % 2 === 0 ? 'blue' : 'red'; }
        p.color = TEAM_COLORS[p.team];
      } else {
        p.team = 'ffa';
        p.color = FFA_COLORS[idx % FFA_COLORS.length];
      }
      const allowed = TEAM_SKINS[p.team] || SKINS;
      if (!allowed.includes(p.skin)) p.skin = defaultSkinForTeam(p.team);
      if (p.id !== room.hostId) p.ready = false;
      idx++;
    }
  }
  return { ok: true, room };
}

export function switchTeam(room, socketId, team) {
  if (!room || room.status !== 'lobby') return { ok: false, error: 'Şu an takım değiştirilemez.' };
  const mode = getMode(room.settings.mode);
  if (!mode.isTeam) return { ok: false, error: 'FFA modunda takım yok.' };
  if (team !== 'blue' && team !== 'red') return { ok: false, error: 'Geçersiz takım.' };
  const p = room.players.get(socketId);
  if (!p) return { ok: false, error: 'Oyuncu bulunamadı.' };
  if (p.team === team) return { ok: true, room };

  const count = Array.from(room.players.values()).filter((x) => x.team === team).length;
  if (count >= mode.teamSize) return { ok: false, error: 'Seçilen takım dolu.' };

  p.team = team;
  p.color = TEAM_COLORS[team];
  const allowed = TEAM_SKINS[team] || SKINS;
  if (!allowed.includes(p.skin)) p.skin = defaultSkinForTeam(team);
  return { ok: true, room };
}

export function toggleReady(room, socketId) {
  if (!room || room.status !== 'lobby') return { ok: false };
  const p = room.players.get(socketId);
  if (!p) return { ok: false };
  p.ready = !p.ready;
  return { ok: true, room };
}

export function setCosmetics(room, socketId, patch) {
  if (!room) return { ok: false };
  const p = room.players.get(socketId);
  if (!p) return { ok: false };
  if (patch?.hat && HATS.includes(patch.hat)) p.hat = patch.hat;
  const allowed = TEAM_SKINS[p.team] || SKINS;
  if (patch?.skin && allowed.includes(patch.skin)) p.skin = patch.skin;
  return { ok: true, hat: p.hat, skin: p.skin };
}

export function canStartMatch(room, socketId) {
  if (!room || room.hostId !== socketId) return { ok: false, error: 'Sadece oda kurucusu başlatabilir.' };
  const mode = getMode(room.settings.mode);
  const players = Array.from(room.players.values());
  if (players.some((p) => p.id !== room.hostId && !p.ready)) {
    return { ok: false, error: 'Tüm oyuncular hazır olmalı.' };
  }
  if (mode.isTeam) {
    const blue = players.filter((p) => p.team === 'blue').length;
    const red = players.filter((p) => p.team === 'red').length;
    if (blue < 1 || red < 1) {
      return { ok: false, error: 'Her iki takımda en az 1 oyuncu olmalı.' };
    }
  }
  return { ok: true };
}

export function startMatch(room) {
  room.status = 'playing';
  room.scores = { blue: 0, red: 0 };
  room.round = 1;
  room.roundPhase = 'playing';
  room.nextRoundAt = 0;
  for (const p of room.players.values()) {
    p.kills = 0; p.deaths = 0; p.streak = 0; p.headshots = 0; p.bestKillDist = 0;
    p.taunts = 0; p.captures = 0; p.javelinKills = 0;
  }
  const { spawns, pickups, hearts, shield, flags, weather, pavises, bridge, majorBat, cs } = resetPlayersForRound(room);
  return { spawns, pickups, hearts, shield, flags, weather, pavises, bridge, majorBat, cs: cs || null };
}

export function returnToLobby(room) {
  room.status = 'lobby';
  room.roundPhase = 'lobby';
  room.nextRoundAt = 0;
  room.scores = { blue: 0, red: 0 };
  room.round = 1;
  room.pickups = [];
  room.hearts = [];
  room.shield = null;
  room.cannons = [];
  room.logs = [];
  room.activeLogs = [];
  room.flags = null;
  room.pavises = [];
  room.bridge = null;
  room.majorBat = null;
  room.explodedNades = new Set();
  room.cs = null;
  room.crownPlayerId = null;
  room.weather = 'day';
  room.nextWeatherAt = 0;
  for (const p of room.players.values()) {
    p.ready = p.id === room.hostId;
    p.alive = true;
    p.hp = 100;
    p.shield = 0;
    p.helmet = false;
    p.money = 0;
    p.csNades = { he: 0, flash: 0, smoke: 0 };
    p._survivedPrev = false;
    p.spawnProtectUntil = 0;
    p.weaponSlot = -1;
    p.ownedSlots = new Set();
    p.stunUntil = 0;
    p.parryUntil = 0;
    p.burnUntil = 0;
    p.javelinThrownUntil = 0;
    p.tauntUntil = 0;
    p.respawnAt = 0;
  }
}

export function serializeRoom(room) {
  return {
    code: room.code,
    hostId: room.hostId,
    status: room.status,
    settings: { ...room.settings },
    scores: { ...room.scores },
    round: room.round,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id, name: p.name, team: p.team, color: p.color,
      hat: p.hat || 'none', skin: p.skin || defaultSkinForTeam(p.team), epithet: p.epithet || 'Bela Siken',
      ready: p.ready, kills: p.kills, deaths: p.deaths, ping: p.ping,
    })),
  };
}

const r3 = (v) => Math.round((v || 0) * 1000) / 1000;

export function serializeSnapshot(room, now) {
  const isCs = room.settings.gameType === 'cs';
  const players = [];
  for (const p of room.players.values()) {
    const entry = {
      id: p.id, name: p.name, team: p.team, color: p.color,
      x: r3(p.x), y: r3(p.y), z: r3(p.z), yaw: r3(p.yaw),
      hp: p.hp, shield: p.shield || 0, crouching: Boolean(p.crouching), walking: Boolean(p.walking), onGround: p.onGround !== false,
      protected: now < (p.spawnProtectUntil || 0),
      alive: p.alive, weaponSlot: p.weaponSlot, swinging: p.swinging,
      hat: p.hat || 'none', skin: p.skin || defaultSkinForTeam(p.team),
      kills: p.kills, deaths: p.deaths, ping: p.ping,
    };
    if (isCs) {
      entry.helmet = Boolean(p.helmet);
      entry.money = p.money ?? 800;
    } else {
      entry.parrying = p.parrying || now <= p.parryUntil;
      entry.stunned = now < p.stunUntil;
      entry.burning = now < (p.burnUntil || 0);
      entry.taunting = now < (p.tauntUntil || 0);
      entry.carryingFlag = room.flags ? (room.flags.blue.carrierId === p.id ? 'blue' : room.flags.red.carrierId === p.id ? 'red' : null) : null;
      entry.hasCrown = room.crownPlayerId === p.id;
    }
    players.push(entry);
  }
  return {
    mode: room.settings.mode,
    round: room.round,
    scores: { ...room.scores },
    cs: isCs ? serializeCsState(room, now) : null,
    players,
  };
}
