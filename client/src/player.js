import { EYE_HEIGHT, CROUCH_EYE_HEIGHT, canStandUp, moveAndCollide } from './physics.js';

const RUN_SPEED = 7.4, WALK_SPEED = 4.1, CROUCH_SPEED = 3.0, SPECTATOR_SPEED = 13.0;
const GROUND_ACCEL = 16.0, GROUND_DECEL = 14.0, AIR_ACCEL = 5.5, JUMP_VELOCITY = 8.0;
const MED_WALK_SPEED = 7.2, MED_SPRINT_SPEED = 11.4, MED_GROUND_ACCEL = 65.0, MED_AIR_ACCEL = 18.0, MED_JUMP_VELOCITY = 8.4;
const COYOTE_TIME = 0.08, JUMP_BUFFER = 0.08;
const STAMINA_DRAIN = 26.0, STAMINA_REGEN = 22.0, STAMINA_REGEN_DELAY = 0.65, EXHAUST_RECOVERY = 15.0;
const MOUSE_SENSITIVITY = 0.0022, MAX_PITCH = Math.PI / 2 - 0.02;
const BASE_FOV = 75, DEFAULT_PITCH = -0.04, MAX_MOUSE_GLITCH = 1800, MAX_MOUSE_STEP = 900;
const CTRL_BLOCKED = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyR', 'KeyF', 'KeyB']);
const _swayOut = { x: 0, y: 0, landDip: 0 };

export function createPlayer(camera, domElement, arena, ui) {
  let world = arena;
  const state = {
    position: { x: world.spawnPoint.x, y: world.spawnPoint.y, z: world.spawnPoint.z },
    velocity: { x: 0, y: 0, z: 0 }, onGround: false, crouching: false, groundMaterial: 'stone',
  };
  let yaw = world.spawnPoint.yaw, pitch = DEFAULT_PITCH, mouseSensitivity = MOUSE_SENSITIVITY, scopeSensMul = 1.0, baseFov = BASE_FOV;
  const maxHealth = 100, maxStamina = 100;
  let maxShield = 50, frozen = false, health = maxHealth, shield = 0, spawnProtectTimer = 0;
  let stamina = maxStamina, exhausted = false, staminaRegenTimer = 0;
  let speedMultiplier = 1.0, flagCarryMul = 1.0, weaponSpeedMul = 1.0, weaponForceWalk = false, fovOffset = 0, stunTimer = 0;
  let currentEyeHeight = EYE_HEIGHT, isSilentWalk = false, stepDistAccum = 0, onFootstepCb = null;
  let shakeIntensity = 0, shakeTime = 0, shakeDuration = 0, shakeSeed = 0;
  let coyoteTimer = 0, jumpBufferTimer = 0, bobPhase = 0, currentFov = BASE_FOV;
  let swayX = 0, swayY = 0, landDip = 0, prevOnGround = true;
  let isLocked = false, spectator = false, onlineMode = false, isCsMode = false, onPitFallCb = null, onLocalDeathCb = null;
  let botTestMode = false, playable = false, mountedCannon = null, savedYaw = 0, savedPitch = 0;
  let cannonFlight = false, cannonFlightTimer = 0, onCannonLandCb = null;
  const isActiveInput = () => isLocked || (botTestMode && playable);
  const keys = new Set();
  camera.rotation.order = 'YXZ';

  function clampCannonAngles() {
    if (!mountedCannon) return;
    let diff = ((yaw - mountedCannon.baseYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    yaw = mountedCannon.baseYaw + Math.max(-1.25, Math.min(1.25, diff));
    pitch = Math.max(-0.14, Math.min(0.72, pitch));
  }

  function syncCamera(bobOffset = 0) {
    let sp = 0, sy = 0, sr = 0;
    if (shakeTime > 0 && shakeDuration > 0) {
      const k = shakeTime / shakeDuration, amp = shakeIntensity * k * k;
      sp = Math.sin(shakeSeed * 1.7 + shakeTime * 55) * amp * 0.045;
      sy = Math.cos(shakeSeed * 2.3 + shakeTime * 48) * amp * 0.04;
      sr = Math.sin(shakeSeed * 1.1 + shakeTime * 62) * amp * 0.05;
    }
    camera.rotation.y = yaw + sy;
    camera.rotation.x = mountedCannon
      ? Math.max(-0.14, Math.min(0.72, pitch + sp))
      : Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch + sp));
    camera.rotation.z = sr;
    if (mountedCannon) {
      const sx = -Math.sin(yaw), sz = -Math.cos(yaw);
      camera.position.set(mountedCannon.x - sx * 1.9, mountedCannon.y + 1.65, mountedCannon.z - sz * 1.9);
      return;
    }
    const eyeY = spectator ? state.position.y : state.position.y + currentEyeHeight + bobOffset;
    camera.position.set(state.position.x, eyeY, state.position.z);
  }

  function resetPose() { state.crouching = false; currentEyeHeight = EYE_HEIGHT; stepDistAccum = 0; isSilentWalk = false; }

  function mountCannon(cannon) {
    if (!cannon) return;
    savedYaw = yaw; savedPitch = pitch; mountedCannon = cannon;
    yaw = cannon.baseYaw; pitch = 0.22; keys.clear(); jumpBufferTimer = 0; resetPose();
    state.velocity.x = 0; state.velocity.z = 0; syncCamera(0);
  }
  function unmountCannon() {
    if (!mountedCannon) return;
    mountedCannon = null; yaw = savedYaw; pitch = savedPitch; syncCamera(0);
  }
  function launchFromCannon(origin, vel, launchYaw, launchPitch) {
    mountedCannon = null; cannonFlight = true; cannonFlightTimer = 4.5;
    keys.clear(); jumpBufferTimer = 0; coyoteTimer = 0; resetPose();
    state.position.x = origin.x; state.position.y = origin.y; state.position.z = origin.z;
    state.velocity.x = vel.x; state.velocity.y = vel.y; state.velocity.z = vel.z;
    state.onGround = false; yaw = launchYaw; pitch = Math.max(-0.2, Math.min(0.38, launchPitch));
    addShake(0.36, 0.22); syncCamera(0);
  }

  function addShake(intensity, duration = 0.14) {
    shakeIntensity = Math.max(shakeIntensity, intensity);
    shakeDuration = Math.max(shakeDuration, duration);
    shakeTime = Math.max(shakeTime, duration);
    shakeSeed = Math.random() * 100;
  }

  function getAimRay() {
    const cosP = Math.cos(pitch);
    return {
      origin: { x: state.position.x, y: state.position.y + currentEyeHeight, z: state.position.z },
      forward: { x: -Math.sin(yaw) * cosP, y: Math.sin(pitch), z: -Math.cos(yaw) * cosP },
    };
  }

  function requestLock() {
    try {
      document.activeElement?.blur?.();
      let res;
      try { res = domElement.requestPointerLock?.({ unadjustedMovement: true }); }
      catch { res = domElement.requestPointerLock?.(); }
      if (res?.catch) res.catch(() => { try { domElement.requestPointerLock?.(); } catch {} if (playable && !isLocked && !botTestMode) ui.setPointerLocked(false); });
    } catch { if (playable && !isLocked && !botTestMode) ui.setPointerLocked(false); }
  }

  const onPointerLockChange = () => {
    isLocked = document.pointerLockElement === domElement;
    if (isLocked) document.activeElement?.blur?.();
    keys.clear(); jumpBufferTimer = 0; ui.setPointerLocked(isLocked);
  };
  const onPointerLockError = () => {
    isLocked = false; keys.clear(); jumpBufferTimer = 0;
    if (playable && !botTestMode) ui.setPointerLocked(false);
  };
  const onCanvasClick = () => { if (playable && !isLocked && !botTestMode) requestLock(); };
  const onWindowBlur = () => { keys.clear(); jumpBufferTimer = 0; };
  const onMouseMove = (e) => {
    if (!isLocked || Math.abs(e.movementX) > MAX_MOUSE_GLITCH || Math.abs(e.movementY) > MAX_MOUSE_GLITCH) return;
    const dx = Math.max(-MAX_MOUSE_STEP, Math.min(MAX_MOUSE_STEP, e.movementX));
    const dy = Math.max(-MAX_MOUSE_STEP, Math.min(MAX_MOUSE_STEP, e.movementY));
    yaw -= dx * mouseSensitivity * scopeSensMul;
    pitch = Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch - dy * mouseSensitivity * scopeSensMul));
    swayX = Math.max(-0.012, Math.min(0.012, swayX - dx * 0.00018));
    swayY = Math.max(-0.008, Math.min(0.008, swayY + dy * 0.00014));
    if (mountedCannon) clampCannonAngles();
  };
  const onKeyDown = (e) => {
    if (!isActiveInput()) return;
    if (e.code === 'Space') { e.preventDefault(); if (!e.repeat) jumpBufferTimer = JUMP_BUFFER; }
    else if (e.code === 'ControlLeft' || e.code === 'ControlRight') e.preventDefault();
    else if (e.ctrlKey && CTRL_BLOCKED.has(e.code)) e.preventDefault();
    else if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    keys.add(e.code);
  };
  const onKeyUp = (e) => { keys.delete(e.code); };

  if (typeof document !== 'undefined') {
    document.addEventListener('pointerlockchange', onPointerLockChange);
    document.addEventListener('pointerlockerror', onPointerLockError);
    domElement.addEventListener?.('click', onCanvasClick);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
  }

  function setPositionAndYaw(x, y, z, nextYaw = 0) {
    cannonFlight = false; cannonFlightTimer = 0; resetPose();
    state.position.x = x; state.position.y = y; state.position.z = z;
    state.velocity.x = 0; state.velocity.y = 0; state.velocity.z = 0;
    state.onGround = false; yaw = nextYaw; pitch = DEFAULT_PITCH;
    stamina = maxStamina; exhausted = false; staminaRegenTimer = 0;
    coyoteTimer = 0; jumpBufferTimer = 0; syncCamera(0);
  }
  function respawn(fromPit = false) {
    unmountCannon(); cannonFlight = false; cannonFlightTimer = 0;
    health = maxHealth; shield = 0; spawnProtectTimer = 3.0;
    ui.updateShield?.(shield, maxShield); ui.setSpawnProtect?.(true, spawnProtectTimer);
    setPositionAndYaw(world.spawnPoint.x, world.spawnPoint.y, world.spawnPoint.z, world.spawnPoint.yaw);
    if (fromPit) ui.showRespawnNotice();
  }
  function takeDamage(amount) {
    if (onlineMode || spawnProtectTimer > 0) return;
    const absorbed = Math.min(shield, amount); shield -= absorbed;
    health = Math.max(0, health - (amount - absorbed));
    ui.updateShield?.(shield, maxShield); ui.triggerSelfDamage?.(amount, health);
    if (health <= 0 && !onLocalDeathCb?.('combat')) { respawn(false); ui.showCombatBanner?.('Yeniden Doğdunuz!', false); }
  }
  function addShield(amount) { const g = Math.min(maxShield - shield, Math.max(0, amount)); if (g <= 0) return 0; shield += g; ui.updateShield?.(shield, maxShield); ui.triggerShieldGain?.(g); return g; }
  function setShield(v) { shield = Math.max(0, Math.min(maxShield, v || 0)); ui.updateShield?.(shield, maxShield); }
  function setSpawnProtect(sec) { spawnProtectTimer = Math.max(0, sec || 0); ui.setSpawnProtect?.(spawnProtectTimer > 0, spawnProtectTimer); }
  function heal(amount) { const g = Math.min(maxHealth - health, Math.max(0, amount)); if (g <= 0) return 0; health += g; ui.triggerSelfHeal?.(g, health); return g; }
  function setSpectator(enabled) {
    spectator = Boolean(enabled);
    if (spectator) {
      unmountCannon(); cannonFlight = false; cannonFlightTimer = 0; resetPose();
      state.position.x = 0; state.position.y = 12; state.position.z = 0;
      state.velocity.x = 0; state.velocity.y = 0; state.velocity.z = 0;
      pitch = -0.55; syncCamera(0);
    }
  }
  function consumeStamina(amount) { if (stamina < amount) return false; stamina = Math.max(0, stamina - amount); staminaRegenTimer = STAMINA_REGEN_DELAY; if (stamina <= 0) exhausted = true; return true; }
  function addStamina(amount) { stamina = Math.min(maxStamina, stamina + Math.max(0, amount)); if (exhausted && stamina >= EXHAUST_RECOVERY) exhausted = false; }
  function updateStamina(dt, wantsSprint, isMoving) {
    if (wantsSprint && isMoving && !exhausted && stamina > 0 && speedMultiplier >= 1.0 && stunTimer <= 0) {
      stamina = Math.max(0, stamina - STAMINA_DRAIN * dt); staminaRegenTimer = STAMINA_REGEN_DELAY;
      if (stamina <= 0) { exhausted = true; return false; }
      return true;
    }
    if (staminaRegenTimer > 0) staminaRegenTimer = Math.max(0, staminaRegenTimer - dt);
    else if (stamina < maxStamina) { stamina = Math.min(maxStamina, stamina + STAMINA_REGEN * dt); if (exhausted && stamina >= EXHAUST_RECOVERY) exhausted = false; }
    return false;
  }

  function update(dt) {
    if (stunTimer > 0) stunTimer = Math.max(0, stunTimer - dt);
    if (shakeTime > 0) { shakeTime = Math.max(0, shakeTime - dt); if (shakeTime === 0) shakeIntensity = 0; }
    if (isCsMode) updateStamina(dt, false, false);

    let moveForward = 0, moveRight = 0;
    const active = isActiveInput();
    if (active) {
      if (botTestMode) {
        if (keys.has('ArrowLeft')) yaw += 2.2 * dt;
        if (keys.has('ArrowRight')) yaw -= 2.2 * dt;
        if (keys.has('ArrowUp')) pitch = Math.min(MAX_PITCH, pitch + 1.4 * dt);
        if (keys.has('ArrowDown')) pitch = Math.max(-MAX_PITCH, pitch - 1.4 * dt);
        if (keys.has('KeyW')) moveForward += 1; if (keys.has('KeyS')) moveForward -= 1;
        if (keys.has('KeyD')) moveRight += 1; if (keys.has('KeyA')) moveRight -= 1;
      } else {
        if (keys.has('KeyW') || keys.has('ArrowUp')) moveForward += 1;
        if (keys.has('KeyS') || keys.has('ArrowDown')) moveForward -= 1;
        if (keys.has('KeyD') || keys.has('ArrowRight')) moveRight += 1;
        if (keys.has('KeyA') || keys.has('ArrowLeft')) moveRight -= 1;
      }
    }
    const inputLen = Math.hypot(moveForward, moveRight);
    const isMoving = !frozen && inputLen > 0;
    if (isMoving) { moveForward /= inputLen; moveRight /= inputLen; } else { moveForward = 0; moveRight = 0; }

    if (spectator) {
      const cosP = Math.cos(pitch), sinP = Math.sin(pitch), sinY = Math.sin(yaw), cosY = Math.cos(yaw);
      let mx = (-sinY * cosP) * moveForward + cosY * moveRight, my = sinP * moveForward, mz = (-cosY * cosP) * moveForward - sinY * moveRight;
      if (active && keys.has('Space')) my += 1;
      if (active && (keys.has('ShiftLeft') || keys.has('ShiftRight'))) my -= 1;
      const mLen = Math.hypot(mx, my, mz);
      if (mLen > 0) {
        const spd = SPECTATOR_SPEED * dt;
        state.position.x = Math.max(-52, Math.min(52, state.position.x + (mx / mLen) * spd));
        state.position.y = Math.max(2, Math.min(30, state.position.y + (my / mLen) * spd));
        state.position.z = Math.max(-56, Math.min(56, state.position.z + (mz / mLen) * spd));
      }
      syncCamera(0); ui.updateVitals(0, maxHealth, 0, maxStamina, false); ui.updateShield?.(0, maxShield);
      return;
    }

    if (mountedCannon) {
      if (active && botTestMode) {
        if (keys.has('ArrowLeft')) yaw += 1.6 * dt; if (keys.has('ArrowRight')) yaw -= 1.6 * dt;
        if (keys.has('ArrowUp')) pitch += 1.0 * dt; if (keys.has('ArrowDown')) pitch -= 1.0 * dt;
        clampCannonAngles();
      }
      state.velocity.x = 0; state.velocity.z = 0;
      moveAndCollide(state, 0, 0, dt, world);
      if (spawnProtectTimer > 0) { spawnProtectTimer = Math.max(0, spawnProtectTimer - dt); ui.setSpawnProtect?.(spawnProtectTimer > 0, spawnProtectTimer); }
      syncCamera(0); ui.updateVitals(health, maxHealth, stamina, maxStamina, exhausted); ui.updateShield?.(shield, maxShield); ui.setCrosshairSpread(2);
      return;
    }

    const wantsCrouch = isCsMode && active && (keys.has('ControlLeft') || keys.has('ControlRight'));
    if (wantsCrouch) state.crouching = true;
    else if (state.crouching && (!isCsMode || canStandUp(state, world))) state.crouching = false;
    const shiftHeld = active && (keys.has('ShiftLeft') || keys.has('ShiftRight'));
    isSilentWalk = isCsMode && !state.crouching && shiftHeld;

    const sinY = Math.sin(yaw), cosY = Math.cos(yaw);
    const wishX = frozen ? 0 : (-sinY * moveForward + cosY * moveRight), wishZ = frozen ? 0 : (-cosY * moveForward - sinY * moveRight);
    let isSprinting = false;
    if (frozen) { state.velocity.x = 0; state.velocity.z = 0; jumpBufferTimer = 0; }
    else if (cannonFlight) {
      cannonFlightTimer = Math.max(0, cannonFlightTimer - dt);
      state.velocity.x += wishX * 7.0 * dt; state.velocity.z += wishZ * 7.0 * dt; jumpBufferTimer = 0;
    } else if (isCsMode) {
      const stunFactor = stunTimer > 0 ? 0.35 : 1.0;
      let baseSpd = RUN_SPEED * weaponSpeedMul;
      if (state.crouching) baseSpd = Math.min(CROUCH_SPEED, RUN_SPEED * weaponSpeedMul);
      else if (isSilentWalk) baseSpd = Math.min(WALK_SPEED, RUN_SPEED * weaponSpeedMul);
      const targetSpeed = baseSpd * speedMultiplier * flagCarryMul * stunFactor;
      if (state.onGround) {
        const blend = Math.min(1, (isMoving ? GROUND_ACCEL : GROUND_DECEL) * dt);
        state.velocity.x += (wishX * targetSpeed - state.velocity.x) * blend;
        state.velocity.z += (wishZ * targetSpeed - state.velocity.z) * blend;
        if (!isMoving && Math.hypot(state.velocity.x, state.velocity.z) < 0.04) { state.velocity.x = 0; state.velocity.z = 0; }
      } else if (isMoving) {
        const blend = Math.min(1, AIR_ACCEL * dt);
        state.velocity.x += (wishX * targetSpeed - state.velocity.x) * blend;
        state.velocity.z += (wishZ * targetSpeed - state.velocity.z) * blend;
      }
      coyoteTimer = state.onGround ? COYOTE_TIME : Math.max(0, coyoteTimer - dt);
      if (jumpBufferTimer > 0 && (jumpBufferTimer = Math.max(0, jumpBufferTimer - dt)) >= 0 && coyoteTimer > 0 && stunTimer <= 0) {
        state.velocity.y = state.crouching ? JUMP_VELOCITY * 0.88 : JUMP_VELOCITY; state.onGround = false; coyoteTimer = 0; jumpBufferTimer = 0;
      }
    } else {
      isSprinting = updateStamina(dt, shiftHeld, isMoving);
      const targetSpeed = (isSprinting ? MED_SPRINT_SPEED : MED_WALK_SPEED) * speedMultiplier * flagCarryMul * (stunTimer > 0 ? 0.35 : 1.0);
      const blend = Math.min(1, (state.onGround ? MED_GROUND_ACCEL : MED_AIR_ACCEL) * dt);
      state.velocity.x += (wishX * targetSpeed - state.velocity.x) * blend; state.velocity.z += (wishZ * targetSpeed - state.velocity.z) * blend;
      if (!isMoving && state.onGround && Math.hypot(state.velocity.x, state.velocity.z) < 0.02) { state.velocity.x = 0; state.velocity.z = 0; }
      coyoteTimer = state.onGround ? COYOTE_TIME : Math.max(0, coyoteTimer - dt);
      if (jumpBufferTimer > 0 && (jumpBufferTimer = Math.max(0, jumpBufferTimer - dt)) >= 0 && coyoteTimer > 0 && stunTimer <= 0) {
        state.velocity.y = MED_JUMP_VELOCITY; state.onGround = false; coyoteTimer = 0; jumpBufferTimer = 0;
      }
    }

    const preVelY = state.velocity.y;
    const result = moveAndCollide(state, state.velocity.x * dt, state.velocity.z * dt, dt, world);
    const landed = !prevOnGround && state.onGround;
    if (landed) {
      landDip = Math.min(0.11, landDip + 0.068);
      if (isCsMode && preVelY < -4.4) { onFootstepCb?.({ material: state.groundMaterial || 'stone', landing: true }); stepDistAccum = 0; }
    }
    prevOnGround = state.onGround;
    const sDec = Math.min(1, dt * 24); swayX *= 1 - sDec; swayY *= 1 - sDec; landDip *= 1 - Math.min(1, dt * 16);
    if (cannonFlight && (state.onGround || cannonFlightTimer <= 0)) {
      const cLand = state.onGround; cannonFlight = false; cannonFlightTimer = 0;
      if (cLand) { addShake(0.24, 0.14); onCannonLandCb?.(); }
    }
    if (result.fellInPit) { if (onlineMode) onPitFallCb?.(); else { onLocalDeathCb?.(); respawn(true); } }

    const targetEye = isCsMode && state.crouching ? CROUCH_EYE_HEIGHT : EYE_HEIGHT;
    currentEyeHeight += (targetEye - currentEyeHeight) * Math.min(1, dt * 16);
    const horizSpeed = Math.hypot(state.velocity.x, state.velocity.z);
    if (isCsMode && state.onGround && horizSpeed > 2.2 && !isSilentWalk && !state.crouching && !frozen) {
      stepDistAccum += horizSpeed * dt;
      if (stepDistAccum >= 2.15) { stepDistAccum -= 2.15; onFootstepCb?.({ material: state.groundMaterial || 'stone', landing: false }); }
    } else if (isCsMode && horizSpeed <= 1.0) stepDistAccum = Math.min(stepDistAccum, 1.4);

    let bobOffset = 0;
    if (state.onGround && horizSpeed > 0.5) {
      if (isCsMode) { bobPhase += dt * (state.crouching ? 6.2 : (isSilentWalk || weaponForceWalk) ? 7.2 : 10.5); bobOffset = Math.sin(bobPhase) * (state.crouching ? 0.006 : (isSilentWalk || weaponForceWalk) ? 0.008 : 0.024); }
      else { bobPhase += dt * (isSprinting ? 13.5 : 9.2); bobOffset = Math.sin(bobPhase) * (isSprinting ? 0.055 : 0.032); }
    } else bobPhase = 0;

    const targetFov = (cannonFlight ? baseFov + 12 : (!isCsMode && isSprinting) ? baseFov + 6 : baseFov) + fovOffset;
    if (Math.abs(targetFov - currentFov) > 0.02) {
      currentFov += (targetFov - currentFov) * Math.min(1, dt * (fovOffset < -10 || Math.abs(targetFov - currentFov) > 20 ? 30 : 12));
      camera.fov = currentFov; camera.updateProjectionMatrix();
    }
    if (spawnProtectTimer > 0) { spawnProtectTimer = Math.max(0, spawnProtectTimer - dt); ui.setSpawnProtect?.(spawnProtectTimer > 0, spawnProtectTimer); }
    syncCamera(bobOffset);
    ui.updateVitals(health, maxHealth, stamina, maxStamina, exhausted);
    ui.updateShield?.(shield, maxShield);
    ui.setCrosshairSpread(isCsMode ? (state.crouching ? 3 : horizSpeed > 4.6 ? 8 : isMoving ? 5 : 4) : (isSprinting ? 10 : isMoving ? 6 : 4));
  }

  function dispose() {
    if (typeof document === 'undefined') return;
    document.removeEventListener('pointerlockchange', onPointerLockChange); document.removeEventListener('pointerlockerror', onPointerLockError);
    domElement.removeEventListener?.('click', onCanvasClick); window.removeEventListener('blur', onWindowBlur);
    window.removeEventListener('mousemove', onMouseMove); window.removeEventListener('keydown', onKeyDown); window.removeEventListener('keyup', onKeyUp);
  }

  syncCamera(0);
  ui.updateVitals(health, maxHealth, stamina, maxStamina, exhausted);
  ui.updateShield?.(shield, maxShield);

  return {
    state, requestLock, respawn, takeDamage, heal, addShield, setShield, getShield: () => shield,
    setSpawnProtect, addShake, getAimRay, update, dispose,
    isLocked: () => isLocked, isActiveInput, isBotTestMode: () => botTestMode,
    getWeaponSway: () => { _swayOut.x = swayX; _swayOut.y = swayY; _swayOut.landDip = landDip; return _swayOut; },
    setBotTestMode: (v) => { botTestMode = Boolean(v); },
    setPlayable: (v) => { playable = Boolean(v); if (!playable) { keys.clear(); unmountCannon(); cannonFlight = false; cannonFlightTimer = 0; resetPose(); } },
    mountCannon, unmountCannon, launchFromCannon,
    launchPad: (vx, vy, vz) => { cannonFlight = true; cannonFlightTimer = 4.2; state.velocity.x = vx; state.velocity.y = vy; state.velocity.z = vz; state.onGround = false; jumpBufferTimer = 0; addShake(0.22, 0.14); },
    setSensitivity: (m) => { mouseSensitivity = MOUSE_SENSITIVITY * Math.max(0.1, Math.min(4.0, Number(m) || 1.0)); },
    setScopeSensMul: (m) => { scopeSensMul = Math.max(0.15, Math.min(1.0, Number(m) || 1.0)); },
    setWeaponMobility: (mul = 1.0, forceWalk = false) => { weaponSpeedMul = Math.max(0.25, Math.min(1.0, mul)); weaponForceWalk = Boolean(forceWalk); },
    setFootstepHandler: (cb) => { onFootstepCb = cb || null; },
    setArena: (a) => { if (a) world = a; },
    setGameMode: (mode) => { isCsMode = mode === 'cs'; resetPose(); },
    setFrozen: (v) => { frozen = Boolean(v); if (frozen) { state.velocity.x = 0; state.velocity.z = 0; jumpBufferTimer = 0; } }, isFrozen: () => frozen,
    setMaxShield: (v) => { maxShield = v >= 100 ? 100 : 50; },
    setBaseFov: (deg) => { baseFov = Math.max(65, Math.min(100, Number(deg) || BASE_FOV)); camera.fov = baseFov; camera.updateProjectionMatrix(); }, getBaseFov: () => baseFov,
    isMountedCannon: () => Boolean(mountedCannon), getMountedCannon: () => mountedCannon,
    setCannonLandHandler: (cb) => { onCannonLandCb = cb || null; },
    isSpectator: () => spectator, isStunned: () => stunTimer > 0, setSpectator, setStunned: (sec) => { stunTimer = Math.max(0, sec); },
    setPositionAndYaw, setHealth: (hp) => { health = Math.max(0, Math.min(maxHealth, hp)); }, getHealth: () => health,
    applyImpulse: (vx, vy, vz) => { state.velocity.x += vx; state.velocity.y += vy; state.velocity.z += vz; if (vy > 0.1) state.onGround = false; },
    setOnlineMode: (enabled, cb) => { onlineMode = Boolean(enabled); onPitFallCb = cb || null; },
    setLocalDeathHandler: (cb) => { onLocalDeathCb = cb || null; },
    setSpeedMultiplier: (m) => { speedMultiplier = m; },
    setFlagCarrying: (v) => { flagCarryMul = v ? 0.85 : 1.0; }, isFlagCarrying: () => flagCarryMul < 1,
    consumeStamina, addStamina, setFovOffset: (deg) => { fovOffset = deg; },
    getTransform: () => ({ x: state.position.x, y: state.position.y, z: state.position.z, yaw, pitch, onGround: state.onGround, crouching: state.crouching, walking: isSilentWalk }),
  };
}
