import './style.css';
import * as THREE from 'three';
import { createArena } from './arena.js';
import { createPlayer } from './player.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';
import { createWeapons } from './weapons.js';
import { createNetwork } from './network.js';
import { createLogs } from './logs.js';
import { BALLISTIC_FIXED_DT, raycastSegmentWorld } from './physics.js';

const container = document.getElementById('app');

// Vivid sun-drenched island sky & crisp coastal fog
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x4fc3f7);
scene.fog = new THREE.Fog(0x7dd8ff, 68, 165);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 190);
scene.add(camera);

// Optimized WebGL renderer (pixelRatio capped at 1.5 per AGENTS.md)
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = 1.12;
container.appendChild(renderer.domElement);

// Strict 2-light setup: 1 HemisphereLight + 1 DirectionalLight (1024x1024 shadows)
scene.add(new THREE.HemisphereLight(0xa6e7ff, 0x4bb85b, 1.2));
const sunLight = new THREE.DirectionalLight(0xfff4d4, 2.4);
sunLight.position.set(34, 52, 26);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.left = -46; sunLight.shadow.camera.right = 46;
sunLight.shadow.camera.top = 46; sunLight.shadow.camera.bottom = -46;
sunLight.shadow.camera.near = 5; sunLight.shadow.camera.far = 140;
sunLight.shadow.bias = -0.0006; sunLight.shadow.normalBias = 0.03;
scene.add(sunLight);

const arena = createArena();
scene.add(arena.group);

const isBotTest = new URLSearchParams(window.location.search).get('botTest') === '1';
const audio = createAudio();
let player, weapons, network, ui, logs;
let pauseOpen = false;

ui = createUI({
  isBotTest,
  onCreateRoom: async (nick) => {
    audio.unlock();
    const res = await network.createRoom(nick);
    if (!res?.ok) ui.setEntryError(res?.error || 'Oda oluşturulamadı.');
  },
  onBotCreateTest: async (nick) => {
    audio.unlock();
    const res = await network.createRoom(nick, 'TEST');
    if (!res?.ok) { ui.setEntryError(res?.error || 'TEST odası oluşturulamadı.'); return; }
    await network.updateSettings({ mode: 'DUEL_1V1', friendlyFire: false, weaponMode: 'ALL' });
  },
  onJoinRoom: async (code, nick) => {
    audio.unlock();
    const res = await network.joinRoom(code, nick);
    if (!res?.ok) ui.setEntryError(res?.error || 'Odaya katılınamadı.');
  },
  onSoloStart: () => {
    audio.unlock();
    pauseOpen = false;
    arena.setDummiesVisible(true);
    weapons.setWeaponMode('ALL');
    weapons.setCombatEnabled(true);
    weapons.resetInventory?.(true);
    arena.spawnSoloPickups?.();
    arena.spawnSoloHearts?.();
    arena.spawnSoloShield?.();
    logs?.resetAll?.();
    player.setOnlineMode(false, null);
    player.setSpectator(false);
    player.setPlayable(true);
    player.respawn(false);
    player.setShield?.(0);
    player.setSpawnProtect?.(3.0);
    if (!isBotTest) player.requestLock();
  },
  onLeaveRoom: () => network.leaveRoom(),
  onUpdateSettings: async (patch) => {
    const res = await network.updateSettings(patch);
    if (!res?.ok) ui.setLobbyError(res?.error || '');
  },
  onSwitchTeam: async (team) => {
    const res = await network.switchTeam(team);
    if (!res?.ok) ui.setLobbyError(res?.error || '');
  },
  onToggleReady: () => network.toggleReady(),
  onStartMatch: async () => {
    audio.unlock();
    const res = await network.startMatch();
    if (!res?.ok) ui.setLobbyError(res?.error || 'Maç başlatılamadı.');
  },
  onResumeClick: () => {
    audio.unlock();
    if (isBotTest) { pauseOpen = false; ui.setPauseVisible(false); return; }
    player.requestLock();
  },
  onReturnMenu: async () => {
    pauseOpen = false;
    if (network.isInMatch()) await network.leaveRoom();
    if (document.pointerLockElement) document.exitPointerLock?.();
    weapons.setCombatEnabled(false);
    player.setPlayable(false);
    ui.showEntry();
  },
  onRematch: async () => { audio.unlock(); await network.rematch(); },
  onReturnLobby: () => network.returnToLobby(),
});

player = createPlayer(camera, renderer.domElement, arena, ui);
player.setBotTestMode(isBotTest);
weapons = createWeapons(scene, camera, arena, player, ui, audio);
weapons.setCombatEnabled(false);
weapons.resetInventory?.(false);
player.setLocalDeathHandler?.(() => {
  weapons.resetInventory?.(true);
  arena.spawnSoloPickups?.();
  arena.spawnSoloShield?.();
  player.setShield?.(0);
  player.setSpawnProtect?.(3.0);
});
network = createNetwork(scene, camera, arena, player, weapons, ui, audio);
weapons.setNetworkBridge(network);
logs = createLogs(scene, audio, weapons.spawnSparks);
network.setLogHandlers({ onSpawn: (d) => logs.spawnFromServer(d), onReset: () => logs.resetAll() });

// Pooled low-poly parabolic cannonballs & explosion bursts (zero runtime allocation)
const CANNON_GRAVITY = 19.5, CANNON_SPEED = 35, BLAST_RADIUS = 4.2;
const cannonCooldowns = {};
const ballGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.34, 6);
const ballCapGeo = new THREE.BoxGeometry(0.28, 0.28, 0.28);
const ballMat = new THREE.MeshStandardMaterial({ color: 0x262b33, roughness: 0.48, metalness: 0.78, flatShading: true });
const fireGeo = new THREE.BoxGeometry(1.1, 1.1, 1.1);
const ringGeo = new THREE.CylinderGeometry(1.0, 1.0, 0.08, 10);
const projPopVec = new THREE.Vector3();
const arcDotMat = new THREE.MeshStandardMaterial({ color: 0xffe066, emissive: 0xffaa00, emissiveIntensity: 1.4, transparent: true, opacity: 0.9, depthWrite: false, flatShading: true });
const arcDotGeo = new THREE.BoxGeometry(0.16, 0.16, 0.16);
const arcDots = Array.from({ length: 12 }, () => { const m = new THREE.Mesh(arcDotGeo, arcDotMat); m.visible = false; scene.add(m); return m; });
const arcRing = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 0.08, 12), arcDotMat); arcRing.visible = false; scene.add(arcRing);
const hideArc = () => { for (let i = 0; i < arcDots.length; i++) arcDots[i].visible = false; arcRing.visible = false; };
function computeCannonShot(c) {
  const { yaw, pitch } = player.getTransform();
  const elev = Math.max(0.02, Math.min(0.78, pitch + 0.14));
  const sx = -Math.sin(yaw), sz = -Math.cos(yaw), ce = Math.cos(elev);
  return {
    yaw, elev,
    origin: { x: c.x + sx * 1.45, y: c.y + 0.72 + Math.sin(elev) * 1.25, z: c.z + sz * 1.45 },
    vel: { x: sx * ce * CANNON_SPEED, y: Math.sin(elev) * CANNON_SPEED, z: sz * ce * CANNON_SPEED },
  };
}
function enterCannon(c) { weapons.setCombatEnabled(false); player.mountCannon(c); audio.unlock(); }
function exitCannon() {
  if (!player.isMountedCannon()) { hideArc(); return; }
  player.unmountCannon(); hideArc();
  if (ui.getActiveScreen() === 'playing' && !player.isSpectator() && player.getHealth() > 0) weapons.setCombatEnabled(true);
}
function fireMountedCannon() {
  const c = player.getMountedCannon(); if (!c || (cannonCooldowns[c.id] || 0) > 0) return;
  const { yaw, elev, origin, vel } = computeCannonShot(c);
  cannonCooldowns[c.id] = 3.0;
  if (network.isInMatch()) network.sendCannonFire(c.id, origin, vel, yaw, elev);
  else { arena.aimCannon?.(c.id, yaw, elev); audio.playCannonFire?.(); spawnCannonball('solo', c.id, origin, vel, true); }
  exitCannon();
}

const ballPool = Array.from({ length: 6 }, () => {
  const g = new THREE.Group();
  const c1 = new THREE.Mesh(ballGeo, ballMat); c1.rotation.x = Math.PI * 0.5; g.add(c1);
  g.add(new THREE.Mesh(ballCapGeo, ballMat));
  g.visible = false; scene.add(g);
  return { mesh: g, active: false, isLocal: false, ownerId: null, cannonId: 0, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
});
const burstPool = Array.from({ length: 6 }, () => {
  const fireMat = new THREE.MeshStandardMaterial({ color: 0xff7b1c, emissive: 0xff4800, emissiveIntensity: 1.5, transparent: true, opacity: 0.9, depthWrite: false, flatShading: true });
  const ringMat = new THREE.MeshStandardMaterial({ color: 0xffd166, emissive: 0xff9f1c, emissiveIntensity: 1.1, transparent: true, opacity: 0.75, depthWrite: false, flatShading: true });
  const g = new THREE.Group();
  const fire = new THREE.Mesh(fireGeo, fireMat); g.add(fire);
  const ring = new THREE.Mesh(ringGeo, ringMat); ring.position.y = 0.05; g.add(ring);
  g.visible = false; scene.add(g);
  return { group: g, fire, ring, fireMat, ringMat, active: false, t: 0, dur: 0.45 };
});

function triggerExplosionVfx(pt) {
  if (!pt) return;
  const b = burstPool.find((x) => !x.active) || burstPool[0];
  b.active = true; b.t = 0; b.group.position.set(pt.x, pt.y, pt.z);
  b.fire.scale.set(0.4, 0.4, 0.4); b.ring.scale.set(0.4, 1, 0.4);
  b.fireMat.opacity = 0.95; b.ringMat.opacity = 0.8; b.group.visible = true;
  weapons.spawnSparks?.(pt, 18, false);
  audio.playExplosion?.();
  const d = Math.hypot(player.state.position.x - pt.x, player.state.position.y - pt.y, player.state.position.z - pt.z);
  if (d < 16) player.addShake(0.48 * (1 - d / 16), 0.28);
}

function spawnCannonball(ownerId, cannonId, origin, vel, isLocal) {
  if (!origin || !vel) return;
  const b = ballPool.find((x) => !x.active) || ballPool[0];
  b.active = true; b.isLocal = Boolean(isLocal); b.ownerId = ownerId; b.cannonId = cannonId;
  b.pos.x = origin.x; b.pos.y = origin.y; b.pos.z = origin.z;
  b.vel.x = vel.x; b.vel.y = vel.y; b.vel.z = vel.z;
  b.mesh.position.set(origin.x, origin.y, origin.z); b.mesh.visible = true;
}

function stepCannonballs(fdt) {
  const targets = network.isInMatch() ? network.getRemoteHitboxes() : arena.dummies;
  for (let i = 0; i < ballPool.length; i++) {
    const b = ballPool[i]; if (!b.active) continue;
    const prev = { x: b.pos.x, y: b.pos.y, z: b.pos.z };
    b.vel.y -= CANNON_GRAVITY * fdt;
    const next = { x: prev.x + b.vel.x * fdt, y: prev.y + b.vel.y * fdt, z: prev.z + b.vel.z * fdt };
    const hit = raycastSegmentWorld(prev, next, arena, targets);
    if (hit) {
      b.active = false; b.mesh.visible = false;
      if (b.isLocal) {
        triggerExplosionVfx(hit.point);
        if (network.isInMatch()) network.sendCannonExplode(b.cannonId, hit.point);
        else {
          for (const dm of arena.dummies) {
            if (!dm.alive) continue;
            const dx = dm.position.x - hit.point.x, dy = (dm.position.y + 0.9) - hit.point.y, dz = dm.position.z - hit.point.z;
            const d = Math.hypot(dx, dy, dz);
            if (d <= BLAST_RADIUS) {
              const dmg = Math.round(20 + 45 * (1 - d / BLAST_RADIUS));
              const hd = Math.hypot(dx, dz) || 1;
              const killed = arena.damageDummy(dm, dmg, { x: (dx / hd) * 10, y: 4.5, z: (dz / hd) * 10 });
              projPopVec.set(dm.position.x, dm.position.y + 1.8, dm.position.z).project(camera);
              if (projPopVec.z >= -1 && projPopVec.z <= 1) {
                ui.spawnDamageNumber((projPopVec.x * 0.5 + 0.5) * window.innerWidth, (-projPopVec.y * 0.5 + 0.5) * window.innerHeight, dmg, dmg >= 50 ? 'crit' : 'normal');
              }
              ui.flashHitmarker(false); audio.playHitMarker?.();
              if (killed) ui.showCombatBanner('Kukla Havaya Uçtu!', false);
            }
          }
        }
      }
      continue;
    }
    b.pos.x = next.x; b.pos.y = next.y; b.pos.z = next.z;
    b.mesh.position.set(next.x, next.y, next.z);
    b.mesh.rotation.x += fdt * 7; b.mesh.rotation.y += fdt * 4;
    if (next.y < arena.killY - 12 || Math.hypot(next.x, next.z) > 130) { b.active = false; b.mesh.visible = false; }
  }
}

network.setCannonHandlers({
  onSpawn: (d) => {
    arena.aimCannon?.(d.cannonId, d.yaw, d.pitch);
    if (d.cannonId !== undefined) cannonCooldowns[d.cannonId] = (d.cooldownMs || 3000) / 1000;
    audio.playCannonFire?.();
    spawnCannonball(d.ownerId, d.cannonId, d.origin, d.vel, d.ownerId === network.getSelfId());
  },
  onExplosion: (d) => {
    if (d.ownerId !== network.getSelfId()) triggerExplosionVfx(d.point);
  },
});

// Tab scoreboard, E cannon view/exit, left-click/KeyF fire + Escape pause menu (in botTest mode)
window.addEventListener('mousedown', (e) => {
  if (e.button === 0 && player.isMountedCannon() && ui.getActiveScreen() === 'playing') fireMountedCannon();
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab' && network.isInMatch()) {
    e.preventDefault(); ui.setScoreboardVisible(true); return;
  }
  if (isBotTest && e.code === 'KeyF' && !e.repeat && player.isMountedCannon() && ui.getActiveScreen() === 'playing') {
    fireMountedCannon(); return;
  }
  if (e.code === 'KeyE' && !e.repeat && ui.getActiveScreen() === 'playing' && player.isActiveInput() && !player.isSpectator()) {
    if (player.isMountedCannon()) { exitCannon(); return; }
    const c = arena.getNearbyCannon?.(player.state.position);
    if (c && (cannonCooldowns[c.id] || 0) <= 0) { enterCannon(c); return; }
    const lb = logs.getNearbyButton(player.state.position);
    if (lb && lb.cooldown <= 0) { audio.unlock(); if (network.isInMatch()) network.sendLogTrigger(lb.id); else logs.triggerLocal(lb.id); }
    return;
  }
  if (isBotTest && e.code === 'Escape' && ui.getActiveScreen() === 'playing') {
    pauseOpen = !pauseOpen; ui.setPauseVisible(pauseOpen);
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Tab') ui.setScoreboardVisible(false);
});

window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(w, h);
});

let lastTime = performance.now(), cannonAccum = 0;
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  for (const id in cannonCooldowns) {
    if (cannonCooldowns[id] > 0) cannonCooldowns[id] = Math.max(0, cannonCooldowns[id] - dt);
  }
  cannonAccum += dt;
  while (cannonAccum >= BALLISTIC_FIXED_DT) {
    stepCannonballs(BALLISTIC_FIXED_DT);
    cannonAccum -= BALLISTIC_FIXED_DT;
  }
  for (let i = 0; i < burstPool.length; i++) {
    const b = burstPool[i]; if (!b.active) continue;
    b.t += dt;
    if (b.t >= b.dur) { b.active = false; b.group.visible = false; continue; }
    const k = b.t / b.dur, fs = 0.5 + k * 4.4, rs = 0.5 + k * 4.8;
    b.fire.scale.set(fs, fs * 0.85, fs); b.fire.rotation.y += dt * 3;
    b.ring.scale.set(rs, 1, rs);
    b.fireMat.opacity = (1 - k) * 0.92; b.ringMat.opacity = (1 - k) * 0.78;
  }

  weapons.update(dt);
  player.update(dt);
  arena.updateDummies(dt, camera, player, weapons, audio);
  arena.updatePickups?.(dt);
  logs.update(dt, player, arena, ui, network.isInMatch());
  if (ui.getActiveScreen() === 'playing') {
    if (player.isMountedCannon()) {
      if (player.isSpectator() || player.getHealth() <= 0) exitCannon();
      else {
        const mc = player.getMountedCannon(), shot = computeCannonShot(mc);
        arena.aimCannon?.(mc.id, shot.yaw, shot.elev);
        let prev = shot.origin, hitPt = null;
        for (let i = 0; i < arcDots.length; i++) {
          if (hitPt) { arcDots[i].visible = false; continue; }
          const t = (i + 1) * 0.22;
          const pt = { x: shot.origin.x + shot.vel.x * t, y: shot.origin.y + shot.vel.y * t - 0.5 * CANNON_GRAVITY * t * t, z: shot.origin.z + shot.vel.z * t };
          const h = raycastSegmentWorld(prev, pt, arena, []);
          if (h) { hitPt = h.point; arcDots[i].visible = false; }
          else { arcDots[i].position.set(pt.x, pt.y, pt.z); arcDots[i].visible = true; prev = pt; }
        }
        if (hitPt) { arcRing.position.set(hitPt.x, hitPt.y + 0.08, hitPt.z); arcRing.visible = true; } else arcRing.visible = false;
        ui.setCannonPrompt?.('[SOL TIK] ATEŞLE  •  [E] ÇIK', true);
      }
    } else {
      hideArc();
      const nearC = !player.isSpectator() ? arena.getNearbyCannon?.(player.state.position) : null;
      const nearL = !nearC && !player.isSpectator() ? logs.getNearbyButton(player.state.position) : null;
      if (nearC) {
        const cd = cannonCooldowns[nearC.id] || 0;
        ui.setCannonPrompt?.(cd > 0 ? `TOP DOLUYOR ${cd.toFixed(1)}s` : '[E] TOPU KULLAN', cd <= 0);
      } else if (nearL) {
        ui.setCannonPrompt?.(nearL.cooldown > 0 ? `TOMRUK HAZIRLANIYOR ${nearL.cooldown.toFixed(1)}s` : '[E] TOMRUK BIRAK', nearL.cooldown <= 0);
      } else ui.setCannonPrompt?.('');
    }

    if (!network.isInMatch()) {
      const picked = arena.collectNearbyPickup?.(player.state.position, weapons.getOwnedSlots?.() || []);
      if (picked) {
        weapons.grantWeapon?.(picked.slot, true);
        audio.playPickup?.();
        ui.showCombatBanner(`+ ${weapons.names[picked.slot]} Alındı!`, false);
      }
      const heart = arena.collectNearbyHeart?.(player.state.position, player.getHealth());
      if (heart) {
        const healed = player.heal(heart.heal);
        audio.playHeal?.();
        ui.showCombatBanner(`+${healed} CAN!`, false);
      }
      const sh = arena.collectNearbyShield?.(player.state.position, player.getShield());
      if (sh) {
        const g = player.addShield(sh.amount);
        audio.playShieldPickup?.();
        ui.showCombatBanner(`+${g} KALKAN!`, false);
      }
    }
  } else {
    exitCannon(); ui.setCannonPrompt?.('');
  }
  network.update(dt);
  ui.updateFPS(now);
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
