import './style.css';
import * as THREE from 'three';
import { createArena } from './arena.js';
import { createCsArena } from './csArena.js';
import { createPlayer } from './player.js';
import { createUI } from './ui.js';
import { createAudio } from './audio.js';
import { createCsAudio } from './csAudio.js';
import { createFootsteps } from './footsteps.js';
import { getCsEnvMap } from './csTextures.js';
import { setGlbQuality, setGlbReadyHook } from './gltfLoader.js';
import { createWeapons } from './weapons.js';
import { createCsWeapons } from './csWeapons.js';
import { createCsGrenades } from './csGrenades.js';
import { createCsShopUI } from './csShopUI.js';
import { createNetwork } from './network.js';
import { createLogs } from './logs.js';
import { createCannons } from './cannons.js';
import { createProps } from './props.js';
import { createShowcase } from './showcase.js';
import { createMaps } from './maps.js';
import { createGadgets } from './gadgets.js';
import { createSettings } from './settings.js';

const container = document.getElementById('app');
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x4fc3f7);
scene.fog = new THREE.FogExp2(0x7dd8ff, 0.0052);

const camera = new THREE.PerspectiveCamera(75, window.innerWidth / window.innerHeight, 0.05, 260);
scene.add(camera);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.0));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
container.appendChild(renderer.domElement);

// Strict 2-light setup: 1 HemisphereLight + 1 DirectionalLight (1024x1024 shadows)
const hemiLight = new THREE.HemisphereLight(0xb2eaff, 0x4ca650, 1.2);
scene.add(hemiLight);
const sunLight = new THREE.DirectionalLight(0xfff0cc, 2.5);
sunLight.position.set(36, 54, 28);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.left = -46; sunLight.shadow.camera.right = 46;
sunLight.shadow.camera.top = 46; sunLight.shadow.camera.bottom = -46;
sunLight.shadow.camera.near = 5; sunLight.shadow.camera.far = 140;
sunLight.shadow.bias = -0.0008; sunLight.shadow.normalBias = 0.065;
scene.add(sunLight);

const arena = createArena();
scene.add(arena.group);
const csArena = createCsArena();
scene.add(csArena.group);

const isBotTest = new URLSearchParams(window.location.search).get('botTest') === '1';
const audio = createAudio();
const csAudio = createCsAudio();
let activeGame = 'medieval';
let qualityPixelCap = 1.0, currentQuality = 'high', shadowInterval = 3, shadowFrame = 0, shadowDirty = true;
let player, weapons, csWeapons, csGrenades, csShopUI, network, ui, logs, cannons, props, showcase, maps, gadgets, settings, footsteps;
let pauseOpen = false;

setGlbReadyHook((parentGrp) => {
  shadowDirty = true;
  if (parentGrp?.visible) renderer.compile(scene, camera);
});

function applyQuality(q) {
  currentQuality = q === 'low' || q === 'medium' ? q : 'high';
  if (currentQuality === 'low') { qualityPixelCap = 0.75; renderer.shadowMap.enabled = false; sunLight.castShadow = false; shadowInterval = 0; }
  else if (currentQuality === 'medium') { qualityPixelCap = 0.9; renderer.shadowMap.enabled = true; sunLight.castShadow = true; shadowInterval = 5; }
  else { qualityPixelCap = 1.0; renderer.shadowMap.enabled = true; sunLight.castShadow = true; shadowInterval = 3; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, qualityPixelCap));
  setGlbQuality(currentQuality, activeGame === 'cs' ? getCsEnvMap(renderer) : null);
  shadowDirty = true;
}

function switchGame(gameType, csMap = 'dust2') {
  activeGame = gameType === 'cs' ? 'cs' : 'medieval';
  const isCs = activeGame === 'cs';
  arena.group.visible = !isCs;
  props.group.visible = !isCs;
  logs?.setVisible?.(!isCs);
  csArena.group.visible = isCs;
  if (isCs) csArena.setMap?.(csMap);
  player?.setArena?.(isCs ? csArena : arena);
  player?.setGameMode?.(activeGame);
  ui?.setGameType?.(activeGame);
  scene.environment = null;
  setGlbQuality(currentQuality, isCs ? getCsEnvMap(renderer) : null);
  shadowDirty = true;
  if (isCs) {
    maps?.setCrumblingBridge?.(false); maps?.setMajorBat?.(null);
    const lt = csArena.getLighting?.() || {};
    const sp = lt.sunPos || [42, 46, 26];
    if (Array.isArray(sp)) sunLight.position.set(sp[0], sp[1], sp[2]); else sunLight.position.set(sp.x, sp.y, sp.z);
    const sb = lt.shadowBound ?? 62;
    sunLight.shadow.camera.left = -sb; sunLight.shadow.camera.right = sb; sunLight.shadow.camera.top = sb; sunLight.shadow.camera.bottom = -sb;
    sunLight.shadow.camera.near = 8; sunLight.shadow.camera.far = 175; sunLight.shadow.camera.updateProjectionMatrix();
    scene.background.setHex(lt.bg ?? 0x6da9cf); scene.fog.color.setHex(lt.fogColor ?? 0xc6d8e4); scene.fog.density = lt.fogDensity ?? 0.0028;
    hemiLight.color.setHex(lt.hemiSky ?? 0xa8d4ff); hemiLight.groundColor.setHex(lt.hemiGround ?? 0x887860); hemiLight.intensity = (lt.hemiInt ?? 1.08) + 0.14;
    sunLight.color.setHex(lt.sunColor ?? 0xffe9c4); sunLight.intensity = lt.sunInt ?? 2.65;
    renderer.toneMappingExposure = lt.exposure ?? 1.08;
  } else {
    player?.setWeaponMobility?.(1.0, false);
    sunLight.position.set(36, 54, 28);
    sunLight.shadow.camera.left = -46; sunLight.shadow.camera.right = 46; sunLight.shadow.camera.top = 46; sunLight.shadow.camera.bottom = -46;
    sunLight.shadow.camera.near = 5; sunLight.shadow.camera.far = 140; sunLight.shadow.camera.updateProjectionMatrix();
    scene.background.setHex(0x4fc3f7); scene.fog.color.setHex(0x7dd8ff); scene.fog.density = 0.0052;
    hemiLight.color.setHex(0xb2eaff); hemiLight.groundColor.setHex(0x4ca650); hemiLight.intensity = 1.2;
    sunLight.color.setHex(0xfff0cc); sunLight.intensity = 2.5;
    renderer.toneMappingExposure = 1.05;
  }
}

ui = createUI({
  isBotTest,
  onSelectGame: (g, m) => switchGame(g, m || ui.getSelectedCsMap()),
  onCreateRoom: async (nick) => {
    audio.unlock(); csAudio.unlock(); footsteps?.unlock?.();
    const res = await network.createRoom(nick, undefined, ui.getSelectedGame(), ui.getSelectedCsMap());
    if (!res?.ok) ui.setEntryError(res?.error || 'Oda oluşturulamadı.');
    else settings?.applyCosmeticsToServer?.();
  },
  onBotCreateTest: async (nick) => {
    audio.unlock(); csAudio.unlock(); footsteps?.unlock?.();
    const res = await network.createRoom(nick, 'TEST', ui.getSelectedGame(), ui.getSelectedCsMap());
    if (!res?.ok) { ui.setEntryError(res?.error || 'TEST odası oluşturulamadı.'); return; }
    await network.updateSettings({ mode: 'DUEL_1V1', friendlyFire: false, weaponMode: 'ALL' });
    settings?.applyCosmeticsToServer?.();
  },
  onJoinRoom: async (code, nick) => {
    audio.unlock(); csAudio.unlock(); footsteps?.unlock?.();
    const res = await network.joinRoom(code, nick);
    if (!res?.ok) ui.setEntryError(res?.error || 'Odaya katılınamadı.');
    else settings?.applyCosmeticsToServer?.();
  },
  onSoloStart: (crumblingBridge = false, gameType = 'medieval', csMap = 'dust2') => {
    audio.unlock(); csAudio.unlock(); footsteps?.unlock?.(); pauseOpen = false;
    switchGame(gameType, csMap);
    const isCs = activeGame === 'cs';
    logs?.resetAll?.(); cannons?.resetAll?.(); gadgets?.resetAll?.(); csGrenades?.resetAll?.(); props?.resetSolo?.();
    showcase?.hideLobbyPreview?.(); showcase?.hideTop4?.();
    ui.setDuelMode?.(false); ui.setCrownBadge?.(false);
    player.setFlagCarrying?.(false); weapons.setFlagLocked?.(false);
    player.setOnlineMode(false, null); player.setSpectator(false); player.setPlayable(true);
    if (isCs) {
      arena.setDummiesVisible(false); csArena.setDummiesVisible(true);
      weapons.setCombatEnabled(false); csWeapons.syncInventory({ ownedSlots: [0], csNades: { he: 0, flash: 0, smoke: 0 }, weaponSlot: 0, refillAmmo: true }); csWeapons.setEnabled(true); csShopUI?.enterSoloCs?.();
    } else {
      csArena.setDummiesVisible(false); arena.setDummiesVisible(true);
      csWeapons.setEnabled(false); csShopUI?.setOnlineCsActive?.(false);
      maps?.setCrumblingBridge?.(Boolean(crumblingBridge)); maps?.spawnSoloMajorBat?.(); maps?.setWeather?.('day');
      weapons.setWeaponMode('ALL'); weapons.setCombatEnabled(true); weapons.resetInventory?.(true);
      arena.spawnSoloPickups?.(); arena.spawnSoloHearts?.(); arena.spawnSoloShield?.();
    }
    player.respawn(false); player.setShield?.(0); player.setSpawnProtect?.(3.0);
    if (!isBotTest) player.requestLock();
  },
  onLeaveRoom: () => network.leaveRoom(),
  onUpdateSettings: async (patch) => { const res = await network.updateSettings(patch); if (!res?.ok) ui.setLobbyError(res?.error || ''); },
  onSwitchTeam: async (team) => { const res = await network.switchTeam(team); if (!res?.ok) ui.setLobbyError(res?.error || ''); },
  onToggleReady: () => network.toggleReady(),
  onStartMatch: async () => { audio.unlock(); csAudio.unlock(); footsteps?.unlock?.(); const res = await network.startMatch(); if (!res?.ok) ui.setLobbyError(res?.error || 'Maç başlatılamadı.'); },
  onResumeClick: () => { audio.unlock(); csAudio.unlock(); footsteps?.unlock?.(); if (isBotTest) { pauseOpen = false; ui.setPauseVisible(false); return; } player.requestLock(); },
  onReturnMenu: async () => {
    pauseOpen = false;
    if (network.isInMatch()) await network.leaveRoom();
    if (document.pointerLockElement) document.exitPointerLock?.();
    weapons.setCombatEnabled(false); csWeapons.setEnabled(false); csGrenades.resetAll(); csShopUI?.setOnlineCsActive?.(false);
    player.setPlayable(false); showcase?.hideLobbyPreview?.(); showcase?.hideTop4?.();
    maps?.setCrumblingBridge?.(false); maps?.setWeather?.('day');
    ui.showEntry();
  },
  onRematch: async () => { audio.unlock(); csAudio.unlock(); await network.rematch(); },
  onReturnLobby: () => network.returnToLobby(),
});
ui.setCsAudioVolHook?.((v) => { csAudio.setVolume(v); footsteps?.setVolume?.(v); });

footsteps = createFootsteps(camera);
player = createPlayer(camera, renderer.domElement, arena, ui);
player.setBotTestMode(isBotTest);
player.setFootstepHandler((ev) => footsteps.playLocal(ev.material, ev.landing));
props = createProps(scene);
maps = createMaps(scene, arena, hemiLight, sunLight, audio);
gadgets = createGadgets(scene, audio);
showcase = createShowcase(scene, camera, audio, ui, player);
weapons = createWeapons(scene, camera, arena, player, ui, audio, gadgets, showcase);
csGrenades = createCsGrenades(scene, csAudio, ui, player);
csWeapons = createCsWeapons(scene, camera, csArena, player, ui, audio, csAudio, csGrenades, showcase);
csShopUI = createCsShopUI({ player, csWeapons, csAudio, ui, getNetwork: () => network, isBotTest, csArena });
maps.setSpawnSparks?.(weapons.spawnSparks);
gadgets.setSpawnSparks?.(weapons.spawnSparks);
weapons.setCombatEnabled(false); weapons.resetInventory?.(false);
settings = createSettings(player, audio, ui, (hat, skin) => { network?.setCosmetics?.(hat, skin); showcase?.updateLobbyCosmetics?.(hat, skin); }, applyQuality);

player.setLocalDeathHandler?.((cause) => {
  if (activeGame === 'cs') { csWeapons.syncInventory({ ownedSlots: [0], csNades: { he: 0, flash: 0, smoke: 0 }, weaponSlot: 0, refillAmmo: true }); csGrenades.resetAll(); csShopUI?.enterSoloCs?.(); return false; }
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
network.setFootstepsRef?.(footsteps);
network.setCsModules?.({ csArena, csWeapons, csGrenades, csAudio, csShopUI, onSwitchGame: switchGame });
weapons.setNetworkBridge(network);
csWeapons.setNetworkBridge(network);
logs = createLogs(scene, audio, weapons.spawnSparks);
network.setLogHandlers({ onSpawn: (d) => logs.spawnFromServer(d), onReset: () => logs.resetAll() });
cannons = createCannons(scene, camera, arena, player, weapons, network, ui, audio, gadgets);

window.addEventListener('mousedown', (e) => {
  if (activeGame === 'cs' || !player.isMountedCannon() || ui.getActiveScreen() !== 'playing') return;
  if (e.button === 0) cannons.fireMountedCannon();
  else if (e.button === 2) cannons.launchMountedPlayer();
});
window.addEventListener('keydown', (e) => {
  if (e.code === 'Tab' && network.isInMatch()) { e.preventDefault(); ui.setScoreboardVisible(true); return; }
  if (activeGame === 'cs' && ui.getActiveScreen() === 'playing') {
    if ((e.code === 'KeyB' || e.key?.toLowerCase() === 'b') && !e.repeat) { e.preventDefault(); csShopUI?.toggleBuyMenu?.(); return; }
    if (e.code === 'Escape' && csShopUI?.isBuyOpen?.()) { e.preventDefault(); csShopUI.closeBuyMenu(true); return; }
  }
  if (isBotTest && e.code === 'Escape' && ui.getActiveScreen() === 'playing') { pauseOpen = !pauseOpen; ui.setPauseVisible(pauseOpen); return; }
  if (activeGame === 'cs') return;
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
  }
});
window.addEventListener('keyup', (e) => { if (e.code === 'Tab') ui.setScoreboardVisible(false); });
window.addEventListener('resize', () => {
  const w = window.innerWidth, h = window.innerHeight;
  camera.aspect = w / h; camera.updateProjectionMatrix();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, qualityPixelCap));
  renderer.setSize(w, h);
});

const onSoloHeBoom = (pt, radius) => {
  for (const d of csArena.dummies) {
    if (!d.alive) continue;
    const dist = Math.hypot(d.position.x - pt.x, (d.position.y + 0.9) - pt.y, d.position.z - pt.z);
    if (dist > radius) continue;
    const ratio = 1 - dist / radius, dmg = Math.round(18 + 74 * ratio);
    const hl = Math.hypot(d.position.x - pt.x, d.position.z - pt.z) || 1;
    const killed = csArena.damageDummy(d, dmg, { x: ((d.position.x - pt.x) / hl) * (10 * ratio), y: 3.5, z: ((d.position.z - pt.z) / hl) * (10 * ratio) });
    if (killed) ui.showCombatBanner?.('💣 BOMBA İLE İNDİRİLDİ!', true);
  }
};

let lastTime = performance.now();
function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  const isCs = activeGame === 'cs', playing = ui.getActiveScreen() === 'playing';

  if (!showcase.isActive()) {
    player.update(dt);
    if (isCs) csWeapons.update(dt); else weapons.update(dt);
  }
  showcase.update(dt);
  if (playing) {
    if (isCs) {
      csArena.updateDummies(dt, camera);
      csGrenades.update(dt, csArena, network, network.getSelfId(), onSoloHeBoom);
      ui.setCannonPrompt?.('');
    } else {
      arena.updateDummies(dt, camera, player, weapons, audio);
      arena.updatePickups?.(dt);
      props.update(dt);
      maps.update(dt, player, !network.isInMatch(), ui);
      gadgets.update(dt, arena);
      logs.update(dt, player, arena, ui, network.isInMatch());
      const cannonPrompt = cannons.update(dt);
      const gc = gadgets.getCooldowns(); ui.updateGadgets?.(gc.smoke, gc.pavise);
      if (cannonPrompt) ui.setCannonPrompt?.(cannonPrompt.text, cannonPrompt.ready);
      else {
        const nearL = !player.isSpectator() ? logs.getNearbyButton(player.state.position) : null;
        if (nearL) ui.setCannonPrompt?.(nearL.cooldown > 0 ? `TOMRUK HAZIRLANIYOR ${nearL.cooldown.toFixed(1)}s` : '[E] TOMRUK BIRAK', nearL.cooldown <= 0);
        else ui.setCannonPrompt?.('');
      }
      if (!network.isInMatch()) {
        const owned = weapons.getOwnedSlots();
        const picked = arena.collectNearbyPickup?.(player.state.position, owned);
        if (picked) { weapons.grantWeapon?.(picked.slot, true); audio.playPickup?.(); ui.showCombatBanner(`+ ${weapons.names[picked.slot]} Alındı!`, false); }
        const heart = arena.collectNearbyHeart?.(player.state.position, player.getHealth());
        if (heart) { const healed = player.heal(heart.heal); audio.playHeal?.(); ui.showCombatBanner(`+${healed} CAN!`, false); }
        const sh = arena.collectNearbyShield?.(player.state.position, player.getShield());
        if (sh) { const g = player.addShield(sh.amount); audio.playShieldPickup?.(); ui.showCombatBanner(`+${g} KALKAN!`, false); }
        if (maps.collectNearbyMajorBat?.(player.state.position, owned)) {
          weapons.grantWeapon?.(4, true); audio.playPickup?.(); ui.showCombatBanner('⚾ MAJÖR SOPASI ALDIN! (Tek Kullanımlık)', true);
        }
      }
    }
  } else ui.setCannonPrompt?.('');
  network.update(dt);
  ui.updateFPS(now);
  if (renderer.shadowMap.enabled && shadowInterval > 0) {
    shadowFrame += 1;
    const step = playing ? shadowInterval : 12;
    if (shadowDirty || shadowFrame >= step) {
      renderer.shadowMap.needsUpdate = true;
      shadowDirty = false;
      shadowFrame = 0;
    }
  }
  renderer.render(scene, camera);
}
requestAnimationFrame(animate);
