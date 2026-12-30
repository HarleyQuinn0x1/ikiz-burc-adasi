import './style.css';
import * as THREE from 'three';
import { createArena } from './arena.js';
import { createPlayer } from './player.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';
import { createWeapons } from './weapons.js';
import { createNetwork } from './network.js';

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
let player, weapons, network, ui;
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
    weapons.resetInventory?.();
    arena.spawnSoloPickups?.();
    arena.spawnSoloHearts?.();
    player.setOnlineMode(false, null);
    player.setSpectator(false);
    player.setPlayable(true);
    player.respawn(false);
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
weapons.resetInventory?.();
player.setLocalDeathHandler?.(() => { weapons.resetInventory?.(); arena.spawnSoloPickups?.(); });
network = createNetwork(scene, camera, arena, player, weapons, ui, audio);
weapons.setNetworkBridge(network);

// Tab scoreboard + Escape pause menu (in botTest mode)
window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab' && network.isInMatch()) {
    e.preventDefault();
    ui.setScoreboardVisible(true);
    return;
  }
  if (isBotTest && e.code === 'Escape' && ui.getActiveScreen() === 'playing') {
    pauseOpen = !pauseOpen;
    ui.setPauseVisible(pauseOpen);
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

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;

  weapons.update(dt);
  player.update(dt);
  arena.updateDummies(dt, camera, player, weapons, audio);
  arena.updatePickups?.(dt);
  if (ui.getActiveScreen() === 'playing' && !network.isInMatch()) {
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
  }
  network.update(dt);
  ui.updateFPS(now);
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
