import * as THREE from 'three';
import { buildKnightMesh } from './knightMesh.js';
import { raycastSegmentWorld } from './physics.js';

const RAGDOLL_POOL = 6;
const SHOWCASE_XS = [-2.25, -0.75, 0.75, 2.25];

/** Manages pooled kill ragdolls, TF2-style 2s Freeze-Cam, live Lobby 3D preview & CS2 Top-4 showcase. */
export function createShowcase(scene, camera, audio, ui, player) {
  const ragdollPool = Array.from({ length: RAGDOLL_POOL }, () => ({
    active: false, mesh: null, t: 0, dur: 3.4,
    pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 },
    rot: { x: 0, y: 0, z: 0 }, spin: { x: 0, y: 0, z: 0 },
  }));

  const podiumGroup = new THREE.Group();
  podiumGroup.visible = false;
  scene.add(podiumGroup);
  let active = false, showcaseTime = 0, actors = [];

  // TF2-style Freeze-Cam state (live killer tracking + wall raycast clamp)
  let freezeActive = false, freezeTime = 0, freezeDur = 2.0, freezeOnDone = null;
  let freezeGetKiller = null, freezeArena = null;
  const freezeStartPos = new THREE.Vector3(), freezeGoalPos = new THREE.Vector3(), freezeTargetPos = new THREE.Vector3();

  // Live 3D Lobby Character Preview
  const previewGroup = new THREE.Group();
  previewGroup.visible = false;
  scene.add(previewGroup);
  const plinthMat = new THREE.MeshStandardMaterial({ color: 0x3b4252, roughness: 0.72, metalness: 0.25, flatShading: true });
  const plinthTrimMat = new THREE.MeshStandardMaterial({ color: 0xffc940, roughness: 0.3, metalness: 0.8, flatShading: true });
  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.08, 0.16, 8), plinthMat);
  plinth.position.set(0, 0.08, 7.6); plinth.receiveShadow = true; previewGroup.add(plinth);
  const plinthRing = new THREE.Mesh(new THREE.CylinderGeometry(0.99, 0.99, 0.05, 8), plinthTrimMat);
  plinthRing.position.set(0, 0.14, 7.6); previewGroup.add(plinthRing);
  let previewActive = false, previewActor = null, previewTeam = '', previewColor = '', previewSkin = '', previewIsCs = false;
  let previewAnchor = { x: 0, y: 0, z: 7.6 };
  let previewYaw = Math.PI + 0.25, previewTargetYaw = null, previewSpinPause = 0, previewPop = 0, previewTime = 0;
  let dragging = false, lastDragX = 0;

  if (typeof window !== 'undefined') {
    window.addEventListener('pointerdown', (e) => {
      if (!previewActive || e.target?.id !== 'screen-lobby') return;
      dragging = true; lastDragX = e.clientX; previewTargetYaw = null; previewSpinPause = 1.6;
    });
    window.addEventListener('pointermove', (e) => {
      if (!dragging || !previewActive) return;
      previewYaw += (e.clientX - lastDragX) * 0.012;
      lastDragX = e.clientX; previewSpinPause = 1.6;
    });
    window.addEventListener('pointerup', () => { dragging = false; });
    window.addEventListener('pointercancel', () => { dragging = false; });
  }

  function disposePreviewActor() {
    if (!previewActor) return;
    previewGroup.remove(previewActor.root);
    previewActor.hitBoxMat.dispose();
    previewActor = null; previewTeam = ''; previewColor = ''; previewSkin = '';
  }

  function showLobbyPreview({ team = 'blue', color = '#2b6cb0', hat = 'none', skin = '', isCs = false, anchor = null } = {}) {
    const resolvedSkin = skin || (team === 'red' ? 'k_kamuflaj' : 'j_asayis');
    const nextIsCs = Boolean(isCs);
    const modeChanged = previewIsCs !== nextIsCs;
    previewIsCs = nextIsCs;
    previewAnchor = anchor || (previewIsCs ? { x: 0, y: 1.4, z: 41.5 } : { x: 0, y: 0, z: 7.6 });
    plinth.position.set(previewAnchor.x, previewAnchor.y + 0.08, previewAnchor.z);
    plinthRing.position.set(previewAnchor.x, previewAnchor.y + 0.14, previewAnchor.z);
    previewActive = true; previewGroup.visible = true;
    if (!previewActor || modeChanged || previewTeam !== team || previewColor !== color || previewSkin !== resolvedSkin) {
      disposePreviewActor();
      previewActor = buildKnightMesh(previewGroup, color, team, { hat, skin: resolvedSkin, isCs: previewIsCs });
      previewTeam = team; previewColor = color; previewSkin = resolvedSkin;
      previewActor.root.position.set(previewAnchor.x, previewAnchor.y + 0.16, previewAnchor.z);
      previewActor.root.rotation.y = previewYaw;
      previewActor.hitBox.visible = false;
    } else previewActor.applyCosmetics?.(hat);
    previewActor.setHeldWeapon?.(0, previewIsCs);
  }

  function updateLobbyCosmetics(hat = 'none', skin = '') {
    if (!previewActor) return;
    const nextSkin = skin || previewSkin;
    if (nextSkin !== previewSkin) {
      showLobbyPreview({ team: previewTeam, color: previewColor, hat, skin: nextSkin, isCs: previewIsCs, anchor: previewAnchor });
    } else previewActor.applyCosmetics?.(hat);
    previewPop = 0.28; previewSpinPause = 2.0; previewTargetYaw = Math.PI + 0.25;
  }

  function hideLobbyPreview() {
    previewActive = false; previewGroup.visible = false; dragging = false; previewTargetYaw = null;
    disposePreviewActor();
  }

  function spawnRagdoll({ x = 0, y = 0, z = 0, yaw = 0, color = '#d93838', team = 'ffa', hat = 'none', skin = '', knockback = null, headshot = false, isCs = false }) {
    const slot = ragdollPool.find((r) => !r.active) || ragdollPool[0];
    if (slot.mesh) { scene.remove(slot.mesh.root); slot.mesh.hitBoxMat.dispose(); slot.mesh = null; }
    slot.mesh = buildKnightMesh(scene, color, team, { hat, skin: skin || (team === 'red' ? 'k_kamuflaj' : 'j_asayis'), isCs: Boolean(isCs) });
    slot.mesh.root.position.set(x, y + 0.3, z);
    slot.mesh.root.rotation.set(0, yaw, 0);
    slot.active = true; slot.t = 0; slot.dur = 3.2;
    slot.pos.x = x; slot.pos.y = y + 0.3; slot.pos.z = z;
    const kx = knockback?.x || (Math.random() - 0.5) * 8, kz = knockback?.z || (Math.random() - 0.5) * 8;
    const boost = headshot ? 1.55 : 1.15;
    slot.vel.x = kx * boost; slot.vel.y = Math.max(7.2, (knockback?.y || 3.5) * 1.6 + (headshot ? 3.5 : 1.2)); slot.vel.z = kz * boost;
    slot.rot.x = 0; slot.rot.y = yaw; slot.rot.z = 0;
    slot.spin.x = (headshot ? 11 : 7) * (Math.random() < 0.5 ? 1 : -1);
    slot.spin.y = (Math.random() - 0.5) * 8;
    slot.spin.z = (headshot ? 9 : 6) * (Math.random() < 0.5 ? 1 : -1);
  }

  function computeFreezeGoal(kp, refPos) {
    const tx = kp.x, ty = kp.y + 1.35, tz = kp.z;
    freezeTargetPos.set(tx, ty, tz);
    const dx = refPos.x - tx, dz = refPos.z - tz;
    const dl = Math.hypot(dx, dz) || 1;
    const desired = { x: tx + (dx / dl) * 3.8, y: Math.max(1.25, kp.y + 1.8), z: tz + (dz / dl) * 3.8 };
    const hit = freezeArena ? raycastSegmentWorld({ x: tx, y: ty, z: tz }, desired, freezeArena, []) : null;
    if (hit) {
      const safeT = Math.max(0.28, hit.t - 0.14);
      freezeGoalPos.set(tx + (desired.x - tx) * safeT, ty + (desired.y - ty) * safeT, tz + (desired.z - tz) * safeT);
    } else freezeGoalPos.set(desired.x, desired.y, desired.z);
  }

  function startFreezeCam({ startPos, getKillerPos, killerPos, killerName, funnyText, arena, onDone }) {
    const kp = getKillerPos?.() || killerPos;
    if (!kp) { onDone?.(); return; }
    freezeActive = true; freezeTime = 0; freezeDur = 2.0; freezeOnDone = onDone || null;
    freezeGetKiller = getKillerPos || (() => killerPos); freezeArena = arena || null;
    if (startPos) freezeStartPos.set(startPos.x, startPos.y, startPos.z);
    else freezeStartPos.copy(camera.position);
    computeFreezeGoal(kp, freezeStartPos);
    camera.rotation.order = 'YXZ';
    audio?.playShutterClick?.();
    ui?.showFreezeCam?.(killerName, funnyText);
  }

  function stopFreezeCam(runCallback = true) {
    if (!freezeActive) return;
    freezeActive = false; freezeTime = 0; freezeGetKiller = null; freezeArena = null;
    camera.fov = player?.getBaseFov?.() || 75;
    camera.updateProjectionMatrix();
    ui?.hideFreezeCam?.();
    const cb = freezeOnDone; freezeOnDone = null;
    if (runCallback && cb) cb();
  }

  function clearShowcaseActors() {
    for (const a of actors) {
      podiumGroup.remove(a.mesh.root);
      a.mesh.hitBoxMat.dispose();
    }
    actors = [];
  }

  function showTop4(list = [], isCs = false) {
    hideLobbyPreview(); stopFreezeCam(false); clearShowcaseActors();
    const items = Array.isArray(list) ? list.slice(0, 4) : [];
    if (!items.length) return;
    active = true; showcaseTime = 0; podiumGroup.visible = true;
    const count = items.length;
    const offsets = count === 1 ? [0] : count === 2 ? [-1.05, 1.05] : count === 3 ? [-1.6, 0, 1.6] : SHOWCASE_XS;
    items.forEach((p, idx) => {
      const mesh = buildKnightMesh(podiumGroup, p.color || '#2b6cb0', p.team || 'ffa', { hat: p.hat || 'none', skin: p.skin || (p.team === 'red' ? 'k_kamuflaj' : 'j_asayis'), isCs: Boolean(isCs) });
      const x = offsets[idx] ?? 0, baseZ = idx === 0 ? 7.9 : 7.3;
      mesh.root.position.set(x, 0.02, baseZ); mesh.root.rotation.y = Math.PI;
      const wSlot = idx % 4;
      for (let i = 0; i < mesh.heldWeapons.length; i++) mesh.heldWeapons[i].visible = i === wSlot;
      mesh.hitBox.visible = false; mesh.stunRing.visible = idx === 3;
      actors.push({ mesh, x, baseZ, pose: idx });
    });
  }

  function hideTop4() {
    hideLobbyPreview(); stopFreezeCam(false); active = false; podiumGroup.visible = false; clearShowcaseActors();
  }

  function update(dt) {
    for (let i = 0; i < ragdollPool.length; i++) {
      const r = ragdollPool[i]; if (!r.active || !r.mesh) continue;
      r.t += dt;
      if (r.t >= r.dur) {
        r.active = false;
        scene.remove(r.mesh.root); r.mesh.hitBoxMat.dispose(); r.mesh = null;
        continue;
      }
      r.vel.y -= 22.0 * dt;
      r.pos.x += r.vel.x * dt; r.pos.y += r.vel.y * dt; r.pos.z += r.vel.z * dt;
      if (r.pos.y < 0.35 && r.vel.y < 0 && Math.abs(r.pos.z) >= 9) {
        r.pos.y = 0.35; r.vel.y = -r.vel.y * 0.42; r.vel.x *= 0.72; r.vel.z *= 0.72;
        r.spin.x *= 0.68; r.spin.z *= 0.68;
      }
      r.rot.x += r.spin.x * dt; r.rot.y += r.spin.y * dt; r.rot.z += r.spin.z * dt;
      r.mesh.root.position.set(r.pos.x, r.pos.y, r.pos.z);
      r.mesh.root.rotation.set(r.rot.x, r.rot.y, r.rot.z);
      r.mesh.leftLeg.rotation.x = Math.sin(r.t * 18) * 0.9;
      r.mesh.rightLeg.rotation.x = -Math.sin(r.t * 18) * 0.9;
      r.mesh.armPivot.rotation.set(-2.2, Math.sin(r.t * 14) * 0.6, 0.5);
    }

    if (freezeActive) {
      freezeTime += dt;
      const kp = freezeGetKiller?.();
      if (kp) computeFreezeGoal(kp, freezeStartPos);
      const k = Math.min(1, freezeTime / 0.38);
      const ease = 1 - Math.pow(1 - k, 3);
      camera.position.lerpVectors(freezeStartPos, freezeGoalPos, ease);
      const baseFov = player?.getBaseFov?.() || 75;
      const nextFov = baseFov + (50 - baseFov) * ease;
      if (Math.abs(camera.fov - nextFov) > 0.05) { camera.fov = nextFov; camera.updateProjectionMatrix(); }
      camera.lookAt(freezeTargetPos);
      if (freezeTime >= freezeDur) stopFreezeCam(true);
      return;
    }

    if (previewActive && !active && previewActor) {
      previewTime += dt;
      if (previewPop > 0) previewPop = Math.max(0, previewPop - dt);
      if (previewTargetYaw !== null) {
        let diff = ((previewTargetYaw - previewYaw + Math.PI) % (Math.PI * 2)) - Math.PI;
        if (diff < -Math.PI) diff += Math.PI * 2;
        previewYaw += diff * Math.min(1, dt * 6.5);
        if (Math.abs(diff) < 0.02) previewTargetYaw = null;
      } else if (previewSpinPause > 0) previewSpinPause = Math.max(0, previewSpinPause - dt);
      else previewYaw += dt * 0.65;
      const d = 3.25;
      const halfW = d * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * camera.aspect;
      const shiftX = (typeof window !== 'undefined' && window.innerWidth >= 900) ? halfW * 0.52 : 0;
      camera.position.set(previewAnchor.x - shiftX, previewAnchor.y + 1.52, previewAnchor.z + d);
      camera.rotation.order = 'YXZ';
      camera.lookAt(previewAnchor.x - shiftX, previewAnchor.y + 1.22, previewAnchor.z);
      const bounce = Math.sin((previewPop / 0.28) * Math.PI) * 0.14;
      previewActor.root.position.set(previewAnchor.x, previewAnchor.y + 0.16 + bounce, previewAnchor.z);
      previewActor.root.rotation.y = previewYaw;
      previewActor.armPivot.rotation.set(0.14 + Math.sin(previewTime * 2.1) * 0.06, 0, 0.08);
      previewActor.leftArmPivot.rotation.set(Math.sin(previewTime * 1.8) * 0.05, 0, -0.06);
      return;
    }

    if (!active) return;
    showcaseTime += dt;
    camera.position.set(Math.sin(showcaseTime * 0.45) * 0.45, 1.9, 13.0);
    camera.rotation.order = 'YXZ'; camera.lookAt(0, 1.05, 7.2);
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i], m = a.mesh, t = showcaseTime;
      if (a.pose === 0) {
        m.root.position.set(a.x, 0.02 + Math.abs(Math.sin(t * 5.2)) * 0.45, a.baseZ);
        m.root.rotation.y = Math.PI + Math.sin(t * 2.1) * 0.25;
        m.armPivot.rotation.set(-2.35 + Math.sin(t * 9.5) * 0.45, 0.2, 0.25); m.leftArmPivot.rotation.set(-2.25 + Math.cos(t * 9.5) * 0.45, -0.2, -0.25);
        m.leftLeg.rotation.x = Math.sin(t * 10.4) * 0.45; m.rightLeg.rotation.x = -Math.sin(t * 10.4) * 0.45;
      } else if (a.pose === 1) {
        m.root.position.set(a.x, 0.02 + Math.abs(Math.sin(t * 3.2)) * 0.12, a.baseZ);
        m.root.rotation.y = Math.PI + Math.sin(t * 1.8) * 0.35;
        m.armPivot.rotation.set(-1.35 + Math.sin(t * 3.6) * 0.25, 0.35, -0.2); m.leftArmPivot.rotation.set(0.15, 0, -0.35 + Math.sin(t * 3.6) * 0.18);
        m.leftLeg.rotation.x = Math.sin(t * 3.6) * 0.22; m.rightLeg.rotation.x = -Math.sin(t * 3.6) * 0.22;
      } else if (a.pose === 2) {
        m.root.position.set(a.x + Math.sin(t * 2.8) * 0.24, 0.02 + Math.abs(Math.sin(t * 7.2)) * 0.22, a.baseZ);
        m.root.rotation.y = Math.PI + Math.sin(t * 2.8) * 0.4;
        m.armPivot.rotation.set(-2.6, 0, 0.55 + Math.sin(t * 11.5) * 0.55); m.leftArmPivot.rotation.set(-0.5, 0, -0.7 + Math.sin(t * 7.2) * 0.3);
        m.leftLeg.rotation.z = 0.22; m.rightLeg.rotation.z = -0.22;
      } else {
        m.root.position.set(a.x, 0.02 + Math.abs(Math.sin(t * 4.5)) * 0.16, a.baseZ);
        m.root.rotation.y = Math.PI + t * 2.8;
        m.armPivot.rotation.set(-1.7 + Math.sin(t * 10) * 0.65, 0, 0.85); m.leftArmPivot.rotation.set(-1.7 + Math.cos(t * 10) * 0.65, 0, -0.85);
        m.leftLeg.rotation.x = Math.sin(t * 8.5) * 0.5; m.rightLeg.rotation.x = -Math.sin(t * 8.5) * 0.5;
      }
    }
  }

  return {
    spawnRagdoll, startFreezeCam, stopFreezeCam, showTop4, hideTop4,
    showLobbyPreview, updateLobbyCosmetics, hideLobbyPreview,
    isFreezeActive: () => freezeActive,
    isActive: () => active || freezeActive || previewActive,
    update,
  };
}
