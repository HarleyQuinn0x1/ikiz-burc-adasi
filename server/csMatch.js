import { TEAM_COLORS } from './gameModes.js';
import { getCsSpawnPoint } from './csMode.js';
import { isInCsBuyZone } from './csMaps.js';

export const MONEY_START = 800;
export const MONEY_CAP = 12000;
export const WIN_REWARD = 3250;
export const LOSS_BONUSES = [1400, 1900, 2400, 2900];
export const KILL_REWARDS = { knife: 1500, smg: 600, pistol: 300, rifle: 300, he: 300, awp: 150 };

export const SIDE_SELECT_MS = 15000;
export const FREEZE_MS = 10000;
export const LIVE_MS = 105000;
export const LIVE_BUY_WINDOW_MS = 15000;
export const ROUND_END_MS = 5000;
export const HALFTIME_MS = 4000;
export const MAX_ROUNDS = 12;
export const WIN_TARGET = 7;
export const HALFTIME_ROUND = 6;

export const CS_SHOP_ITEMS = {
  knife: { id: 'knife', price: 0, slot: 0, kind: 'weapon' },
  pistol: { id: 'pistol', price: 600, slot: 1, kind: 'weapon' },
  smg: { id: 'smg', price: 1350, slot: 2, kind: 'weapon' },
  rifle: { id: 'rifle', price: 2900, slot: 3, kind: 'weapon' },
  awp: { id: 'awp', price: 4750, slot: 4, kind: 'weapon' },
  armor_light: { id: 'armor_light', price: 650, shield: 50, helmet: false, kind: 'armor' },
  armor_heavy: { id: 'armor_heavy', price: 1000, shield: 100, helmet: true, kind: 'armor' },
  he: { id: 'he', price: 400, nade: 'he', slot: 5, max: 1, kind: 'nade' },
  flash: { id: 'flash', price: 250, nade: 'flash', slot: 6, max: 2, kind: 'nade' },
  smoke: { id: 'smoke', price: 300, nade: 'smoke', slot: 7, max: 1, kind: 'nade' },
};

const clampMoney = (m) => Math.max(0, Math.min(MONEY_CAP, Math.round(m || 0)));
const teamSkin = (team) => (team === 'red' ? 'k_kamuflaj' : 'j_asayis');

export const isCsCompetitive = (room) =>
  Boolean(room && room.settings?.gameType === 'cs' && room.settings?.mode !== 'FFA' && room.cs);

export const isCsPlayerFrozen = (room) =>
  Boolean(isCsCompetitive(room) && ['SIDE_SELECT', 'FREEZE_TIME', 'HALFTIME_SWAP'].includes(room.cs.phase));

export const isPlayerInCsSpawn = (p, room) => isInCsBuyZone(room?.settings?.csMap, p.team, p);

export function canPlayerBuy(room, p, now) {
  if (!isCsCompetitive(room) || !p || !p.alive) return false;
  if (room.cs.phase === 'FREEZE_TIME') return true;
  if (room.cs.phase === 'LIVE' && now - (room.cs.liveStartedAt || 0) <= LIVE_BUY_WINDOW_MS && isPlayerInCsSpawn(p, room)) return true;
  return false;
}

function resetToKnife(p) {
  p.ownedSlots = new Set([0]);
  p.weaponSlot = 0;
  p.shield = 0;
  p.helmet = false;
  p.csNades = { he: 0, flash: 0, smoke: 0 };
  p.lastCsShotAt = 0;
}

function syncNadeSlots(p) {
  for (const [k, slot] of [['he', 5], ['flash', 6], ['smoke', 7]]) {
    if ((p.csNades?.[k] || 0) > 0) p.ownedSlots.add(slot);
    else p.ownedSlots.delete(slot);
  }
}

export function serializeCsState(room, now) {
  if (!isCsCompetitive(room)) return null;
  const cs = room.cs;
  const timeLeftMs = cs.phaseEndsAt > 0 ? Math.max(0, cs.phaseEndsAt - now) : 0;
  const buyWindowLeftMs = cs.phase === 'FREEZE_TIME'
    ? timeLeftMs
    : cs.phase === 'LIVE'
      ? Math.max(0, LIVE_BUY_WINDOW_MS - (now - (cs.liveStartedAt || now)))
      : 0;
  const out = {
    phase: cs.phase,
    round: cs.round,
    maxRounds: cs.maxRounds,
    timeLeftMs,
    buyWindowLeftMs,
    knifeWinnerTeam: cs.knifeWinnerTeam,
    csMap: room.settings.csMap || 'dust2',
  };
  if (cs.phase === 'SIDE_SELECT') out.sideVotes = { ...cs.sideVotes };
  return out;
}

function placePlayersAtSpawns(room, resetAllInv, keepSurvivors) {
  let blueIdx = 0, redIdx = 0;
  const spawns = {};
  const invMap = {};
  for (const p of room.players.values()) {
    const idx = p.team === 'blue' ? blueIdx++ : redIdx++;
    const sp = getCsSpawnPoint(room.settings.mode, p.team, idx, room.settings.csMap);
    p.x = sp.x; p.y = sp.y; p.z = sp.z; p.yaw = sp.yaw; p.pitch = -0.04;
    p.onGround = true; p.alive = true; p.hp = 100; p.spawnProtectUntil = 0;
    p.swinging = false; p.parrying = false; p.stunUntil = 0; p.respawnAt = 0;
    p.lastAttackerId = null; p.lastAttackWeapon = null; p.lastAttackTime = 0;
    if (resetAllInv || !keepSurvivors || !p._survivedPrev) resetToKnife(p);
    else {
      if (!p.ownedSlots) p.ownedSlots = new Set([0]);
      p.ownedSlots.add(0); syncNadeSlots(p);
      if (!p.ownedSlots.has(p.weaponSlot)) p.weaponSlot = 0;
    }
    p._survivedPrev = false;
    spawns[p.id] = sp;
    invMap[p.id] = {
      money: p.money ?? MONEY_START, shield: p.shield || 0, helmet: Boolean(p.helmet),
      ownedSlots: Array.from(p.ownedSlots), csNades: { ...p.csNades }, weaponSlot: p.weaponSlot,
    };
  }
  return { spawns, invMap };
}

function swapAllTeams(room) {
  for (const p of room.players.values()) {
    p.team = p.team === 'blue' ? 'red' : 'blue';
    p.color = TEAM_COLORS[p.team];
    p.skin = teamSkin(p.team);
  }
}

export function initCsMatch(room, now) {
  room.scores = { blue: 0, red: 0 };
  room.round = 0;
  room.explodedNades = new Set();
  room.flags = null;
  room.pickups = []; room.hearts = []; room.shield = null;
  room.cannons = []; room.logs = []; room.activeLogs = []; room.bridge = null; room.majorBat = null; room.pavises = [];
  room.cs = {
    phase: 'KNIFE_ROUND', phaseEndsAt: 0, liveStartedAt: now,
    round: 0, maxRounds: MAX_ROUNDS, winTarget: WIN_TARGET,
    halfSwapped: false, knifeWinnerTeam: null, sideVotes: {},
    lossStreak: { blue: 0, red: 0 }, lastWinner: null, lastReason: '',
  };
  for (const p of room.players.values()) {
    p.money = MONEY_START;
    p._survivedPrev = false;
    p.color = TEAM_COLORS[p.team] || TEAM_COLORS.blue;
    p.skin = teamSkin(p.team);
  }
  const { spawns } = placePlayersAtSpawns(room, true, false);
  return {
    spawns, pickups: [], hearts: [], shield: null, cannons: [],
    flags: null, weather: 'day', pavises: [], bridge: null, majorBat: null,
    cs: serializeCsState(room, now),
  };
}

export function startCsRound(room, now, io, resetAllInv = false, serializeRoomFn = null) {
  room.explodedNades = new Set();
  room.cs.phase = 'FREEZE_TIME';
  room.cs.phaseEndsAt = now + FREEZE_MS;
  room.round = room.cs.round;
  const { spawns, invMap } = placePlayersAtSpawns(room, resetAllInv, !resetAllInv);
  if (serializeRoomFn) io.to(room.code).emit('room:state', serializeRoomFn(room));
  io.to(room.code).emit('cs:roundStart', {
    round: room.cs.round, spawns, invMap, scores: { ...room.scores }, cs: serializeCsState(room, now),
  });
}

export function finalizeSideSelect(room, now, io, serializeRoomFn = null) {
  if (!isCsCompetitive(room) || room.cs.phase !== 'SIDE_SELECT') return false;
  let jVotes = 0, kVotes = 0;
  for (const p of room.players.values()) {
    if (p.team !== room.cs.knifeWinnerTeam) continue;
    const v = room.cs.sideVotes[p.id];
    if (v === 'jandarma') jVotes += 1;
    else if (v === 'karaci') kVotes += 1;
  }
  const picked = kVotes > jVotes ? 'karaci' : 'jandarma';
  const wantTeam = picked === 'jandarma' ? 'blue' : 'red';
  if (room.cs.knifeWinnerTeam && room.cs.knifeWinnerTeam !== wantTeam) swapAllTeams(room);
  else {
    for (const p of room.players.values()) { p.color = TEAM_COLORS[p.team]; p.skin = teamSkin(p.team); }
  }
  room.scores = { blue: 0, red: 0 };
  room.cs.lossStreak = { blue: 0, red: 0 };
  room.cs.round = 1;
  room.round = 1;
  room.cs.sideVotes = {};
  for (const p of room.players.values()) { p.money = MONEY_START; p._survivedPrev = false; }
  startCsRound(room, now, io, true, serializeRoomFn);
  return true;
}

export function handleCsSideVote(room, player, side, now, io, serializeRoomFn = null) {
  if (!isCsCompetitive(room) || room.cs.phase !== 'SIDE_SELECT') return { ok: false, reason: 'wrong_phase' };
  if (!player || player.team !== room.cs.knifeWinnerTeam) return { ok: false, reason: 'not_winner' };
  if (side !== 'jandarma' && side !== 'karaci') return { ok: false, reason: 'invalid_side' };
  room.cs.sideVotes[player.id] = side;
  io.to(room.code).emit('cs:sideVoteSync', { sideVotes: { ...room.cs.sideVotes }, cs: serializeCsState(room, now) });
  const winners = Array.from(room.players.values()).filter((p) => p.team === room.cs.knifeWinnerTeam);
  if (winners.length > 0 && winners.every((p) => room.cs.sideVotes[p.id])) {
    finalizeSideSelect(room, now, io, serializeRoomFn);
  }
  return { ok: true, side };
}

export function handleCsBuy(room, player, itemId, now, io) {
  if (!canPlayerBuy(room, player, now)) return { ok: false, reason: 'buy_locked' };
  const item = CS_SHOP_ITEMS[itemId];
  if (!item) return { ok: false, reason: 'invalid_item' };
  if ((player.money ?? 0) < item.price) return { ok: false, reason: 'no_money' };
  if (!player.ownedSlots) player.ownedSlots = new Set([0]);
  if (!player.csNades) player.csNades = { he: 0, flash: 0, smoke: 0 };

  if (item.kind === 'weapon') {
    if (player.ownedSlots.has(item.slot)) return { ok: false, reason: 'already_owned' };
    player.money = clampMoney(player.money - item.price);
    player.ownedSlots.add(item.slot);
    player.weaponSlot = item.slot;
  } else if (item.kind === 'armor') {
    const curS = player.shield || 0, curH = Boolean(player.helmet);
    if (item.helmet && curS >= 100 && curH) return { ok: false, reason: 'already_owned' };
    if (!item.helmet && curS >= 50) return { ok: false, reason: 'already_owned' };
    player.money = clampMoney(player.money - item.price);
    player.shield = Math.max(curS, item.shield);
    if (item.helmet) player.helmet = true;
  } else if (item.kind === 'nade') {
    if ((player.csNades[item.nade] || 0) >= item.max) return { ok: false, reason: 'cap_reached' };
    player.money = clampMoney(player.money - item.price);
    player.csNades[item.nade] = (player.csNades[item.nade] || 0) + 1;
    player.ownedSlots.add(item.slot);
  }

  const inv = {
    playerId: player.id, money: player.money, shield: player.shield || 0, helmet: Boolean(player.helmet),
    ownedSlots: Array.from(player.ownedSlots), csNades: { ...player.csNades }, weaponSlot: player.weaponSlot,
    itemId,
  };
  io.to(player.id).emit('cs:invSync', inv);
  return { ok: true, ...inv };
}

export function onCsKillReward(room, attacker, weapon) {
  if (!isCsCompetitive(room) || !attacker) return 0;
  if (!['LIVE', 'ROUND_END'].includes(room.cs.phase)) return 0;
  const reward = KILL_REWARDS[weapon] ?? 300;
  attacker.money = clampMoney((attacker.money ?? 0) + reward);
  return reward;
}

export function finishCsRound(room, winnerTeam, reason, now, io) {
  const cs = room.cs;
  const loserTeam = winnerTeam === 'blue' ? 'red' : 'blue';
  for (const p of room.players.values()) p._survivedPrev = Boolean(p.alive);
  if (winnerTeam === 'blue' || winnerTeam === 'red') {
    room.scores[winnerTeam] = (room.scores[winnerTeam] || 0) + 1;
    cs.lossStreak[loserTeam] = Math.min(4, (cs.lossStreak[loserTeam] || 0) + 1);
    cs.lossStreak[winnerTeam] = Math.max(0, (cs.lossStreak[winnerTeam] || 0) - 1);
    const lossBonus = LOSS_BONUSES[Math.max(0, cs.lossStreak[loserTeam] - 1)];
    for (const p of room.players.values()) {
      p.money = clampMoney((p.money ?? 0) + (p.team === winnerTeam ? WIN_REWARD : lossBonus));
    }
  }
  cs.lastWinner = winnerTeam; cs.lastReason = reason;
  cs.phase = 'ROUND_END'; cs.phaseEndsAt = now + ROUND_END_MS;
  io.to(room.code).emit('cs:roundEnd', {
    winnerTeam, reason, scores: { ...room.scores }, cs: serializeCsState(room, now),
    moneyMap: Object.fromEntries(Array.from(room.players.values()).map((p) => [p.id, p.money])),
  });
}

export function stepCsMatch(room, now, io, endMatchFn, serializeRoomFn = null) {
  if (!isCsCompetitive(room)) return;
  const cs = room.cs;

  if (cs.phase === 'KNIFE_ROUND' || cs.phase === 'LIVE') {
    let aliveBlue = 0, aliveRed = 0, hasBlue = false, hasRed = false;
    for (const p of room.players.values()) {
      if (p.team === 'blue') { hasBlue = true; if (p.alive) aliveBlue += 1; }
      else if (p.team === 'red') { hasRed = true; if (p.alive) aliveRed += 1; }
    }
    if (!hasBlue && hasRed) { cs.phase = 'MATCH_END'; endMatchFn(room, 'red', io); return; }
    if (!hasRed && hasBlue) { cs.phase = 'MATCH_END'; endMatchFn(room, 'blue', io); return; }
    if (cs.phase === 'KNIFE_ROUND') {
      if ((hasBlue && aliveBlue === 0) || (hasRed && aliveRed === 0)) {
        cs.knifeWinnerTeam = aliveBlue > 0 ? 'blue' : aliveRed > 0 ? 'red' : 'blue';
        cs.phase = 'SIDE_SELECT'; cs.phaseEndsAt = now + SIDE_SELECT_MS; cs.sideVotes = {};
        io.to(room.code).emit('cs:phase', { cs: serializeCsState(room, now), scores: { ...room.scores } });
      }
    } else if (hasBlue && aliveBlue === 0) finishCsRound(room, 'red', 'elimination', now, io);
    else if (hasRed && aliveRed === 0) finishCsRound(room, 'blue', 'elimination', now, io);
    else if (now >= cs.phaseEndsAt) finishCsRound(room, 'blue', 'time', now, io);
  } else if (cs.phase === 'SIDE_SELECT') {
    if (now >= cs.phaseEndsAt) finalizeSideSelect(room, now, io, serializeRoomFn);
  } else if (cs.phase === 'FREEZE_TIME') {
    if (now >= cs.phaseEndsAt) {
      cs.phase = 'LIVE'; cs.liveStartedAt = now; cs.phaseEndsAt = now + LIVE_MS;
      io.to(room.code).emit('cs:phase', { cs: serializeCsState(room, now), scores: { ...room.scores } });
    }
  } else if (cs.phase === 'ROUND_END') {
    if (now < cs.phaseEndsAt) return;
    if (room.scores.blue >= WIN_TARGET) { cs.phase = 'MATCH_END'; endMatchFn(room, 'blue', io); }
    else if (room.scores.red >= WIN_TARGET) { cs.phase = 'MATCH_END'; endMatchFn(room, 'red', io); }
    else if (cs.round === HALFTIME_ROUND && !cs.halfSwapped) {
      cs.halfSwapped = true; cs.phase = 'HALFTIME_SWAP'; cs.phaseEndsAt = now + HALFTIME_MS;
      swapAllTeams(room);
      const sb = room.scores.blue; room.scores.blue = room.scores.red; room.scores.red = sb;
      const lb = cs.lossStreak.blue; cs.lossStreak.blue = cs.lossStreak.red; cs.lossStreak.red = lb;
      for (const p of room.players.values()) { p.money = MONEY_START; p._survivedPrev = false; resetToKnife(p); }
      if (serializeRoomFn) io.to(room.code).emit('room:state', serializeRoomFn(room));
      io.to(room.code).emit('cs:phase', { cs: serializeCsState(room, now), scores: { ...room.scores } });
    } else if (cs.round >= MAX_ROUNDS) {
      cs.phase = 'MATCH_END';
      const w = room.scores.blue > room.scores.red ? 'blue' : room.scores.red > room.scores.blue ? 'red' : 'draw';
      endMatchFn(room, w, io);
    } else {
      cs.round += 1;
      startCsRound(room, now, io, false);
    }
  } else if (cs.phase === 'HALFTIME_SWAP') {
    if (now >= cs.phaseEndsAt) {
      cs.round = HALFTIME_ROUND + 1;
      startCsRound(room, now, io, true, serializeRoomFn);
    }
  }
}
