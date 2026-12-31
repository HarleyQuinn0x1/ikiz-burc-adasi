import './style.css';
import * as THREE from 'three';
import { createArena } from './arena.js';
import { createPlayer } from './player.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';
import { createWeapons } from './weapons.js';
import { createNetwork } from './network.js';
import { createLogs } from './logs.js';
import { createCannons } from './cannons.js';
import { createProps } from './props.js';
import { createShowcase } from './showcase.js';
import { createMaps } from './maps.js';
import { createGadgets } from './gadgets.js';
import { createSettings } from './settings.js';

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
const hemiLight = new THREE.HemisphereLight(0xa6e7ff, 0x4bb85b, 1.2);
scene.add(hemiLight);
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
let player, weapons, network, ui, logs, cannons, props, showcase, maps, gadgets, settings;
let pauseOpen = false;

ui = createUI({
  isBotTest,
  onCreateRoom: async (nick) => {
    audio.unlock();
    const res = await network.createRoom(nick);
    if (!res?.ok) ui.setEntryError(res?.error || 'Oda oluşturulamadı.');
    else settings?.applyCosmeticsToServer?.();
  },
  onBotCreateTest: async (nick) => {
    audio.unlock();
    const res = await network.createRoom(nick, 'TEST');
    if (!res?.ok) { ui.setEntryError(res?.error || 'TEST odası oluşturulamadı.'); return; }
    await network.updateSettings({ mode: 'DUEL_1V1', friendlyFire: false, weaponMode: 'ALL' });
    settings?.applyCosmeticsToServer?.();
  },
  onJoinRoom: async (code, nick) => {
    audio.unlock();
    const res = await network.joinRoom(code, nick);
    if (!res?.ok) ui.setEntryError(res?.error || 'Odaya katılınamadı.');
    else settings?.applyCosmeticsToServer?.();
  },
  onSoloStart: (crumblingBridge = false) => {
    audio.unlock(); pauseOpen = false;
    arena.setDummiesVisible(true);
    maps?.setCrumblingBridge?.(Boolean(crumblingBridge)); maps?.spawnSoloMajorBat?.(); maps?.setWeather?.('day');
    weapons.setWeaponMode('ALL'); weapons.setCombatEnabled(true); weapons.resetInventory?.(true);
    arena.spawnSoloPickups?.(); arena.spawnSoloHearts?.(); arena.spawnSoloShield?.();
    logs?.resetAll?.(); cannons?.resetAll?.(); gadgets?.resetAll?.(); props?.resetSolo?.(); showcase?.hideLobbyPreview?.(); showcase?.hideTop4?.();
    ui.setDuelMode?.(false); ui.setCrownBadge?.(false);
    player.setFlagCarrying?.(false); weapons.setFlagLocked?.(false);
    player.setOnlineMode(false, null); player.setSpectator(false); player.setPlayable(true);
    player.respawn(false); player.setShield?.(0); player.setSpawnProtect?.(3.0);
    if (!isBotTest) player.requestLock();
  },
  onLeaveRoom: () => network.leaveRoom(),
  onUpdateSettings: async (patch) => { const res = await network.updateSettings(patch); if (!res?.ok) ui.setLobbyError(res?.error || ''); },
  onSwitchTeam: async (team) => { const res = await network.switchTeam(team); if (!res?.ok) ui.setLobbyError(res?.error || ''); },
  onToggleReady: () => network.toggleReady(),
  onStartMatch: async () => { audio.unlock(); const res = await network.startMatch(); if (!res?.ok) ui.setLobbyError(res?.error || 'Maç başlatılamadı.'); },
  onResumeClick: () => { audio.unlock(); if (isBotTest) { pauseOpen = false; ui.setPauseVisible(false); return; } player.requestLock(); },
  onReturnMenu: async () => {
    pauseOpen = false;
    if (network.isInMatch()) await network.leaveRoom();
    if (document.pointerLockElement) document.exitPointerLock?.();
    weapons.setCombatEnabled(false); player.setPlayable(false); showcase?.hideLobbyPreview?.(); showcase?.hideTop4?.(); maps?.setCrumblingBridge?.(false); maps?.setWeather?.('day');
    ui.showEntry();
  },
  onRematch: async () => { audio.unlock(); await network.rematch(); },
  onReturnLobby: () => network.returnToLobby(),
});

player = createPlayer(camera, renderer.domElement, arena, ui);
player.setBotTestMode(isBotTest);
props = createProps(scene);
maps = createMaps(scene, arena, hemiLight, sunLight, audio);
gadgets = createGadgets(scene, audio);
showcase = createShowcase(scene, camera, audio, ui, player);
weapons = createWeapons(scene, camera, arena, player, ui, audio, gadgets, showcase);
maps.setSpawnSparks?.(weapons.spawnSparks);
gadgets.setSpawnSparks?.(weapons.spawnSparks);
weapons.setCombatEnabled(false); weapons.resetInventory?.(false);
settings = createSettings(player, audio, ui, (hat, skin) => { network?.setCosmetics?.(hat, skin); showcase?.updateLobbyCosmetics?.(hat, skin); });

player.setLocalDeathHandler?.((cause) => {
  const finish = () => {
    weapons.resetInventory?.(true); arena.spawnSoloPickups?.(); arena.spawnSoloShield?.(); maps?.spawnSoloMajorBat?.();
    player.setShield?.(0); player.setSpawnProtect?.(3.0); player.respawn(false);
    if (cause === 'combat') ui.showCombatBanner?.('Yeniden Doğdunuz!', false);
  };
  if (cause === 'combat' && arena.dummies[0]?.alive) {
    const startPos = { x: player.state.position.x, y: player.state.position.y + 1.62, z: player.state.position.z };
    showcase?.startFreezeCam?.({ startPos, getKillerPos: () => arena.dummies[0].position, killerName: 'Eğitim Kuklası', funnyText: 'Kuklaya bile öldün amk!', arena, onDone: finish });
    return true;
  }
  weapons.resetInventory?.(true); arena.spawnSoloPickups?.(); arena.spawnSoloShield?.(); maps?.spawnSoloMajorBat?.();
  player.setShield?.(0); player.setSpawnProtect?.(3.0);
  return false;
});
player.setCannonLandHandler?.(() => { audio.playCannonLand?.(); weapons.spawnSparks?.(player.state.position, 8, false); });

network = createNetwork(scene, camera, arena, player, weapons, ui, audio, props, showcase, maps, gadgets);
network.setSettingsRef?.(settings);
weapons.setNetworkBridge(network);
logs = createLogs(scene, audio, weapons.spawnSparks);
network.setLogHandlers({ onSpawn: (d) => logs.spawnFromServer(d), onReset: () => logs.resetAll() });
cannons = createCannons(scene, camera, arena, player, weapons, network, ui, audio, gadgets);

window.addEventListener('mousedown', (e) => {
  if (!player.isMountedCannon() || ui.getActiveScreen() !== 'playing') return;
  if (e.button === 0) cannons.fireMountedCannon();
  else if (e.button === 2) cannons.launchMountedPlayer();
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab' && network.isInMatch()) { e.preventDefault(); ui.setScoreboardVisible(true); return; }
  if (player.isMountedCannon() && ui.getActiveScreen() === 'playing') {
    if (e.code === 'Space' && !e.repeat) { e.preventDefault(); cannons.launchMountedPlayer(); return; }
    if (isBotTest && e.code === 'KeyF' && !e.repeat) { cannons.fireMountedCannon(); return; }
    if (isBotTest && e.code === 'KeyG' && !e.repeat) { cannons.launchMountedPlayer(); return; }
  }
  const activePlay = ui.getActiveScreen() === 'playing' && player.isActiveInput() && !player.isSpectator();
  if (activePlay && !e.repeat && !player.isMountedCannon()) {
    const k = e.key?.toLowerCase();
    if (e.code === 'KeyT' || k === 't') { weapons.triggerTaunt?.(); return; }
    if (e.code === 'KeyQ' || k === 'q') { e.preventDefault(); gadgets.throwSmoke(player, network, ui); return; }
    if (e.code === 'KeyC' || k === 'c') { e.preventDefault(); gadgets.placePavise(player, arena, network, ui); return; }
  }
  if (e.code === 'KeyE' && !e.repeat && activePlay) {
    if (player.isMountedCannon()) { cannons.exitCannon(false); return; }
    const c = arena.getNearbyCannon?.(player.state.position);
    if (c && cannons.getCooldown(c.id) <= 0) {
      if (player.isFlagCarrying?.()) { ui.showCombatBanner?.('Bayrak taşırken top kullanılamaz!', false); return; }
      cannons.enterCannon(c); return;
    }
    const lb = logs.getNearbyButton(player.state.position);
    if (lb && lb.cooldown <= 0) { audio.unlock(); if (network.isInMatch()) network.sendLogTrigger(lb.id); else logs.triggerLocal(lb.id); }
    return;
  }
  if (isBotTest && e.code === 'Escape' && ui.getActiveScreen() === 'playing') {
    pauseOpen = !pauseOpen; ui.setPauseVisible(pauseOpen);
  }
});
window.addEventListener('keyup', (e) => { if (e.code === 'Tab') ui.setScoreboardVisible(false); });
window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(w, h);
});

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  if (!showcase.isActive()) { weapons.update(dt); player.update(dt); }
  arena.updateDummies(dt, camera, player, weapons, audio);
  arena.updatePickups?.(dt);
  props.update(dt);
  maps.update(dt, player, !network.isInMatch(), ui);
  gadgets.update(dt, arena);
  logs.update(dt, player, arena, ui, network.isInMatch());
  showcase.update(dt);
  const cannonPrompt = cannons.update(dt);
  if (ui.getActiveScreen() === 'playing') {
    const gc = gadgets.getCooldowns();
    ui.updateGadgets?.(gc.smoke, gc.pavise);
    if (cannonPrompt) ui.setCannonPrompt?.(cannonPrompt.text, cannonPrompt.ready);
    else {
      const nearL = !player.isSpectator() ? logs.getNearbyButton(player.state.position) : null;
      if (nearL) ui.setCannonPrompt?.(nearL.cooldown > 0 ? `TOMRUK HAZIRLANIYOR ${nearL.cooldown.toFixed(1)}s` : '[E] TOMRUK BIRAK', nearL.cooldown <= 0);
      else ui.setCannonPrompt?.('');
    }
    if (!network.isInMatch()) {
      const picked = arena.collectNearbyPickup?.(player.state.position, weapons.getOwnedSlots?.() || []);
      if (picked) { weapons.grantWeapon?.(picked.slot, true); audio.playPickup?.(); ui.showCombatBanner(`+ ${weapons.names[picked.slot]} Alındı!`, false); }
      const heart = arena.collectNearbyHeart?.(player.state.position, player.getHealth());
      if (heart) { const healed = player.heal(heart.heal); audio.playHeal?.(); ui.showCombatBanner(`+${healed} CAN!`, false); }
      const sh = arena.collectNearbyShield?.(player.state.position, player.getShield());
      if (sh) { const g = player.addShield(sh.amount); audio.playShieldPickup?.(); ui.showCombatBanner(`+${g} KALKAN!`, false); }
      if (maps.collectNearbyMajorBat?.(player.state.position, weapons.getOwnedSlots?.() || [])) {
        weapons.grantWeapon?.(4, true); audio.playPickup?.(); ui.showCombatBanner('⚾ MAJÖR SOPASI ALDIN! (Tek Kullanımlık)', true);
      }
    }
  } else ui.setCannonPrompt?.('');
  network.update(dt);
  ui.updateFPS(now);
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
