import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { Server } from 'socket.io';
import {
  KILL_Y, applyDamageAndKill, handleCannonExplode, handleCannonFire, handleCannonLaunch,
  handleLogTrigger, handleMeleeAttack, handleParryStart, handlePitFall,
  handleProjectileFire, handleProjectileHit, isFriendlyFireBlocked, stepRoomLogs,
} from './combat.js';
import {
  handleJavelinPickup, handleTaunt, stepRoomBurns, stepRoomFlags,
} from './features.js';
import {
  handlePaviseHit, handlePavisePlace, handleSmokeThrow, stepRoomBridge, stepRoomMajorBat, stepRoomPavises, stepRoomWeather,
} from './tactics.js';
import { handleCsGrenadeThrow, handleCsHeExplode, handleCsKnife, handleCsShoot } from './csMode.js';
import { handleCsBuy, handleCsSideVote, isCsPlayerFrozen } from './csMatch.js';
import { endMatch, evaluateMatchProgress } from './gameModes.js';
import {
  canStartMatch, createRoom, getAllRooms, getRoomBySocket, joinRoom,
  leaveRoom, returnToLobby, serializeRoom, serializeSnapshot, setCosmetics,
  startMatch, switchTeam, toggleReady, updateSettings,
} from './roomManager.js';

const TICK_RATE_MS = 50; // 20 Hz server tick rate
const MAP_VERSION = '2026-12-31-v24';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLIENT_DIST_DIR = path.resolve(__dirname, '../client/dist');

export function createGameServer(port = Number(process.env.PORT) || 3001) {
  const app = express();
  app.use(cors());
  app.get('/health', (_req, res) => {
    res.json({ ok: true, tickRateHz: 1000 / TICK_RATE_MS });
  });
  if (fs.existsSync(CLIENT_DIST_DIR)) {
    app.use(express.static(CLIENT_DIST_DIR, { index: false }));
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/socket.io') && !req.path.startsWith('/health')) {
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        return res.sendFile(path.join(CLIENT_DIST_DIR, 'index.html'));
      }
      next();
    });
  }

  const httpServer = http.createServer(app);
  const io = new Server(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
  });

  const broadcastRoom = (room) => {
    if (room) io.to(room.code).emit('room:state', serializeRoom(room));
  };

  io.on('connection', (socket) => {
    socket.emit('server:version', { version: MAP_VERSION });
    socket.on('room:create', (payload, ack) => {
      const room = createRoom(socket.id, payload?.nickname, payload?.code, payload?.gameType, payload?.csMap);
      socket.join(room.code);
      ack?.({ ok: true, room: serializeRoom(room) });
      broadcastRoom(room);
    });

    socket.on('room:join', (payload, ack) => {
      const res = joinRoom(payload?.code, socket.id, payload?.nickname);
      if (!res.ok) return ack?.(res);
      socket.join(res.room.code);
      ack?.({ ok: true, room: serializeRoom(res.room) });
      broadcastRoom(res.room);
    });

    socket.on('room:leave', (ack) => {
      const prev = getRoomBySocket(socket.id);
      if (prev) socket.leave(prev.code);
      const remaining = leaveRoom(socket.id);
      if (remaining) {
        broadcastRoom(remaining);
        if (remaining.status === 'playing') {
          evaluateMatchProgress(remaining, Date.now(), io, serializeRoom);
        }
      }
      ack?.({ ok: true });
    });

    socket.on('room:updateSettings', (patch, ack) => {
      const room = getRoomBySocket(socket.id);
      const res = updateSettings(room, socket.id, patch);
      if (!res.ok) return ack?.(res);
      broadcastRoom(room);
      ack?.({ ok: true, room: serializeRoom(room) });
    });

    socket.on('room:setCosmetics', (patch, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return ack?.({ ok: false });
      const res = setCosmetics(room, socket.id, patch);
      if (res.ok) broadcastRoom(room);
      ack?.(res);
    });

    socket.on('room:switchTeam', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      const res = switchTeam(room, socket.id, payload?.team);
      if (!res.ok) return ack?.(res);
      broadcastRoom(room);
      ack?.({ ok: true });
    });

    socket.on('room:toggleReady', (ack) => {
      const room = getRoomBySocket(socket.id);
      const res = toggleReady(room, socket.id);
      if (res.ok) broadcastRoom(room);
      ack?.(res);
    });

    const broadcastMatchStart = (room) => {
      const { spawns, pickups, hearts, shield, flags, weather, pavises, bridge, majorBat, cs } = startMatch(room);
      broadcastRoom(room);
      io.to(room.code).emit('match:start', { room: serializeRoom(room), spawns, pickups, hearts, shield, flags, weather, pavises, bridge, majorBat, cs });
    };

    socket.on('room:startMatch', (ack) => {
      const room = getRoomBySocket(socket.id);
      const check = canStartMatch(room, socket.id);
      if (!check.ok) { ack?.(check); return; }
      broadcastMatchStart(room);
      ack?.({ ok: true });
    });

    socket.on('room:rematch', (ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room || room.hostId !== socket.id) { ack?.({ ok: false, error: 'Sadece oda kurucusu yeniden başlatabilir.' }); return; }
      broadcastMatchStart(room);
      ack?.({ ok: true });
    });

    socket.on('room:returnLobby', (ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) {
        ack?.({ ok: false });
        return;
      }
      returnToLobby(room);
      broadcastRoom(room);
      ack?.({ ok: true });
    });

    socket.on('player:state', (state) => {
      const room = getRoomBySocket(socket.id);
      if (!room || room.status !== 'playing') return;
      const p = room.players.get(socket.id);
      if (!p || !p.alive) return;
      const frozen = isCsPlayerFrozen(room);
      if (!frozen) {
        if (Number.isFinite(state?.x)) p.x = state.x;
        if (Number.isFinite(state?.y)) p.y = state.y;
        if (Number.isFinite(state?.z)) p.z = state.z;
      }
      if (Number.isFinite(state?.yaw)) p.yaw = state.yaw;
      if (Number.isFinite(state?.pitch)) p.pitch = state.pitch;
      if (typeof state?.weaponSlot === 'number') {
        const s = state.weaponSlot;
        if (s === -1 || p.ownedSlots?.has(s)) {
          p.weaponSlot = s;
        }
      }
      p.swinging = Boolean(state?.swinging);
      p.parrying = Boolean(state?.parrying);
      p.crouching = Boolean(state?.crouching);
      p.walking = Boolean(state?.walking);
      if (typeof state?.onGround === 'boolean') p.onGround = state.onGround;
      if (p.y < KILL_Y) {
        handlePitFall(room, p, Date.now(), io);
      }
    });

    socket.on('player:pitFall', () => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const p = room.players.get(socket.id);
      if (p) handlePitFall(room, p, Date.now(), io);
    });

    socket.on('combat:parryStart', () => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      handleParryStart(room, room.players.get(socket.id), Date.now());
    });

    socket.on('combat:melee', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleMeleeAttack(room, room.players.get(socket.id), payload, Date.now(), io);
      ack?.(res);
    });

    socket.on('combat:projectileFire', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleProjectileFire(room, room.players.get(socket.id), payload, socket, Date.now());
      ack?.(res);
    });

    socket.on('combat:projectileHit', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleProjectileHit(room, room.players.get(socket.id), payload, Date.now(), io);
      ack?.(res);
    });

    socket.on('combat:cannonFire', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleCannonFire(room, room.players.get(socket.id), payload, Date.now(), io);
      ack?.(res);
    });

    socket.on('combat:cannonLaunch', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleCannonLaunch(room, room.players.get(socket.id), payload, Date.now(), io);
      ack?.(res);
    });

    socket.on('combat:cannonExplode', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleCannonExplode(room, room.players.get(socket.id), payload, Date.now(), io);
      ack?.(res);
    });

    socket.on('combat:logTrigger', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleLogTrigger(room, room.players.get(socket.id), payload, Date.now(), io);
      ack?.(res);
    });

    socket.on('combat:smokeThrow', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleSmokeThrow(room, room.players.get(socket.id), payload, Date.now(), io);
      ack?.(res);
    });

    socket.on('combat:pavisePlace', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handlePavisePlace(room, room.players.get(socket.id), payload, Date.now(), io);
      ack?.(res);
    });

    socket.on('combat:paviseHit', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handlePaviseHit(room, room.players.get(socket.id), payload, Date.now(), io);
      ack?.(res);
    });

    socket.on('combat:javelinPickup', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleJavelinPickup(room, room.players.get(socket.id), payload, io);
      ack?.(res);
    });

    socket.on('combat:taunt', (ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleTaunt(room, room.players.get(socket.id), Date.now(), io);
      ack?.(res);
    });

    socket.on('cs:shoot', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleCsShoot(room, room.players.get(socket.id), payload, socket, Date.now(), io, applyDamageAndKill, isFriendlyFireBlocked);
      ack?.(res);
    });

    socket.on('cs:grenadeThrow', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleCsGrenadeThrow(room, room.players.get(socket.id), payload, Date.now(), io);
      ack?.(res);
    });

    socket.on('cs:heExplode', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleCsHeExplode(room, room.players.get(socket.id), payload, Date.now(), io, applyDamageAndKill, isFriendlyFireBlocked);
      ack?.(res);
    });

    socket.on('cs:knife', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleCsKnife(room, room.players.get(socket.id), payload, Date.now(), io, applyDamageAndKill, isFriendlyFireBlocked);
      ack?.(res);
    });

    socket.on('cs:buy', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleCsBuy(room, room.players.get(socket.id), payload?.itemId, Date.now(), io);
      ack?.(res);
    });

    socket.on('cs:sideVote', (payload, ack) => {
      const room = getRoomBySocket(socket.id);
      if (!room) return;
      const res = handleCsSideVote(room, room.players.get(socket.id), payload?.side, Date.now(), io, serializeRoom);
      ack?.(res);
    });

    socket.on('ping:check', (reportedPing, ack) => {
      const room = getRoomBySocket(socket.id);
      const p = room?.players.get(socket.id);
      if (p && typeof reportedPing === 'number' && Number.isFinite(reportedPing)) {
        p.ping = Math.max(0, Math.round(reportedPing));
      }
      ack?.(Date.now());
    });

    socket.on('disconnect', () => {
      const remaining = leaveRoom(socket.id);
      if (remaining) {
        broadcastRoom(remaining);
        if (remaining.status === 'playing') {
          evaluateMatchProgress(remaining, Date.now(), io, serializeRoom);
        }
      }
    });
  });

  // 20 Hz server tick loop
  const tickTimer = setInterval(() => {
    const now = Date.now();
    for (const room of getAllRooms()) {
      if (room.status !== 'playing') continue;
      if (room.settings.gameType !== 'cs') {
        stepRoomLogs(room, now, io);
        stepRoomBurns(room, now, io, applyDamageAndKill);
        stepRoomPavises(room, now, io);
        stepRoomBridge(room, now, io);
        stepRoomMajorBat(room, now, io);
        stepRoomWeather(room, now, io);
        stepRoomFlags(room, now, io, endMatch);
      }
      evaluateMatchProgress(room, now, io, serializeRoom);
      if (room.status === 'playing') {
        io.to(room.code).volatile.emit('game:snapshot', serializeSnapshot(room, now));
      }
    }
  }, TICK_RATE_MS);

  return {
    app,
    io,
    httpServer,
    start: () =>
      new Promise((resolve) => {
        httpServer.listen(port, '0.0.0.0', () => {
          console.log(`[medieval-fps-server] Listening on http://127.0.0.1:${port} (20 Hz)`);
          resolve(httpServer.address().port);
        });
      }),
    stop: () =>
      new Promise((resolve) => {
        clearInterval(tickTimer);
        io.close(() => httpServer.close(() => resolve()));
      }),
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  createGameServer().start();
}
