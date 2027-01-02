import * as THREE from 'three';
import { raycastSegmentWorld } from './physics.js';

const projVec = new THREE.Vector3();
const _headPt = { x: 0, y: 0, z: 0 };
const EMPTY_ARR = [];

function lerpAngle(a, b, t) {
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * t;
}

function updateTag(r, maxSh, activeWorld, camera, player, gadgets, csMod, viewW, viewH, frameIdx) {
  const t = r.tag;
  if (!t) return;
  const display = r.hasCrown ? `👑 ${r.name}` : r.name;
  if (t._name !== display) {
    t._name = display;
    t.nameEl.textContent = display;
    t.el.classList.toggle('crowned', r.hasCrown);
  }
  const headY = r.renderPos.y + (r.crouching ? 1.08 : 1.65);
  if (((frameIdx + r.occSlot) & 3) === 0) {
    _headPt.x = r.renderPos.x; _headPt.y = headY; _headPt.z = r.renderPos.z;
    r.occluded =
      (!player.isSpectator?.() && raycastSegmentWorld(camera.position, _headPt, activeWorld, EMPTY_ARR) !== null) ||
      Boolean(gadgets?.isSegmentInSmoke?.(camera.position, _headPt)) ||
      Boolean(csMod?.csGrenades?.isSegmentInSmoke?.(camera.position, _headPt));
  }
  projVec.set(r.renderPos.x, r.renderPos.y + (r.crouching ? 1.75 : 2.35), r.renderPos.z).project(camera);
  if (r.occluded || projVec.z > 1 || projVec.z < -1) {
    if (t._disp !== 'none') { t._disp = 'none'; t.el.style.display = 'none'; }
    return;
  }
  if (t._disp !== 'flex') { t._disp = 'flex'; t.el.style.display = 'flex'; }
  const tx = Math.round((projVec.x * 0.5 + 0.5) * viewW);
  const ty = Math.round((-projVec.y * 0.5 + 0.5) * viewH);
  const pk = `${tx},${ty}`;
  if (t._pos !== pk) { t._pos = pk; t.el.style.transform = `translate3d(${tx}px,${ty}px,0) translate(-50%,-100%)`; }
  if (t.shWrap) {
    const sd = r.shield > 0 ? 'block' : 'none';
    if (t._shd !== sd) { t._shd = sd; t.shWrap.style.display = sd; }
    if (r.shield > 0) {
      const sp = Math.min(100, Math.round((r.shield / maxSh) * 100));
      if (t._shw !== sp) { t._shw = sp; t.shFill.style.width = `${sp}%`; }
    }
  }
  const hpP = Math.max(0, Math.min(100, Math.round(r.hp)));
  if (t._hp !== hpP) { t._hp = hpP; t.hpFill.style.width = `${hpP}%`; t.hpNum.textContent = String(hpP); }
  const trP = Math.max(0, Math.min(100, Math.round(r.trailHp)));
  if (t._tr !== trP) { t._tr = trP; t.hpTrail.style.width = `${trP}%`; }
  const showD = r.dmgTimer > 0;
  if (t._dmv !== showD) { t._dmv = showD; t.dmgEl.classList.toggle('visible', showD); }
  if (showD) {
    const dTxt = `-${Math.round(r.lastDmg)}`;
    if (t._dmt !== dTxt) { t._dmt = dTxt; t.dmgEl.textContent = dTxt; }
  }
}

/** Interpolates remote players, crouch pose, throttled nametag occlusion & 3D spatial footsteps. */
export function updateRemotes(remotes, dt, fxTime, ctx) {
  const { camera, player, activeWorld, isCs, maxSh, selfTeam, shared, gadgets, csMod, footsteps, viewW, viewH, frameIdx } = ctx;
  const alpha = 1 - Math.exp(-16 * dt);
  const crouchBlend = Math.min(1, dt * 14);
  const stepSurf = isCs ? 'concrete' : 'stone';

  for (const r of remotes.values()) {
    r.mesh.root.visible = r.alive;
    if (!r.alive) {
      if (r.tag && r.tag._disp !== 'none') { r.tag._disp = 'none'; r.tag.el.style.display = 'none'; }
      continue;
    }
    const prevX = r.renderPos.x, prevZ = r.renderPos.z;
    const dx = r.targetPos.x - r.renderPos.x, dy = r.targetPos.y - r.renderPos.y, dz = r.targetPos.z - r.renderPos.z;
    const horizStep = Math.hypot(dx, dz);
    if (Math.hypot(dx, dy, dz) > 8.0) {
      r.renderPos.x = r.targetPos.x; r.renderPos.y = r.targetPos.y; r.renderPos.z = r.targetPos.z;
    } else {
      r.renderPos.x += dx * alpha; r.renderPos.y += dy * alpha; r.renderPos.z += dz * alpha;
    }
    const movedH = Math.hypot(r.renderPos.x - prevX, r.renderPos.z - prevZ);
    r.renderYaw = lerpAngle(r.renderYaw, r.targetYaw, alpha);
    r.mesh.root.position.set(r.renderPos.x, r.renderPos.y, r.renderPos.z);
    r.mesh.root.rotation.y = r.renderYaw;
    r.mesh.setHeldWeapon?.(r.weaponSlot, isCs);

    const targetC = r.crouching ? 1 : 0;
    if (Math.abs(targetC - r.crouchT) > 0.005) {
      r.crouchT += (targetC - r.crouchT) * crouchBlend;
      r.mesh.setCrouching?.(r.crouchT);
    }
    r.hitbox.crouching = Boolean(r.crouching);

    r.stride += horizStep * (r.crouching ? 1.8 : 2.4);
    const legSwing = Math.sin(r.stride) * Math.min(r.crouching ? 0.38 : 0.65, horizStep * 5.0);
    r.mesh.leftLeg.rotation.x = legSwing;
    r.mesh.rightLeg.rotation.x = -legSwing;

    r.mesh.stunRing.visible = r.stunned;
    r.mesh.crownGroup.visible = r.hasCrown;
    if (r.hasCrown) { r.mesh.crownGroup.rotation.y += dt * 1.8; r.mesh.crownGroup.position.y = 2.22 + Math.sin(fxTime * 3.5) * 0.08; }
    r.mesh.burnFlame.visible = r.burning;
    if (r.burning) { r.mesh.burnFlame.scale.set(1, 0.85 + Math.sin(fxTime * 18) * 0.25, 1); r.mesh.burnFlame.rotation.y += dt * 8; }
    r.mesh.setBackFlag(r.carryingFlag);
    if (r.carryingFlag) r.mesh.backFlagCloth.rotation.y = Math.sin(fxTime * 5) * 0.2;
    r.mesh.hornMesh.visible = r.taunting;

    if (r.hitFlash > 0) r.hitFlash = Math.max(0, r.hitFlash - dt);
    if (r.hitFlash > 0) { r.mesh.hitBox.visible = true; r.mesh.hitBox.material = r.mesh.hitBoxMat; r.mesh.hitBoxMat.opacity = Math.min(0.46, r.hitFlash * 2.1); }
    else if (r.protected) { r.mesh.hitBox.visible = true; r.mesh.hitBox.material = shared.protectMat; }
    else r.mesh.hitBox.visible = false;

    if (r.hp >= r.trailHp) r.trailHp = r.hp;
    else if (r.trailHp - r.hp < 0.4) r.trailHp = r.hp;
    else r.trailHp += (r.hp - r.trailHp) * Math.min(1, dt * 4.5);
    if (r.dmgTimer > 0) r.dmgTimer = Math.max(0, r.dmgTimer - dt);

    if (r.stunned) r.mesh.armPivot.rotation.set(-0.75, -0.5, 0);
    else if (r.taunting) r.mesh.armPivot.rotation.set(-2.2, 0.2, 0.2);
    else if (r.parrying) r.mesh.armPivot.rotation.set(0.95, 0.4, 0.85);
    else if (r.swinging) r.mesh.armPivot.rotation.set(1.25, -0.45, 0);
    else r.mesh.armPivot.rotation.set(0.12, 0, 0);

    if (r.tag) updateTag(r, maxSh, activeWorld, camera, player, gadgets, csMod, viewW, viewH, frameIdx);

    // 3D Spatial remote footsteps & landing thuds (CS mode only; silent in 101 Wars)
    if (isCs) {
      const isTeammate = r.team === selfTeam && r.team !== 'ffa';
      if (!r.onGround) r.airPeakY = Math.max(r.airPeakY ?? r.renderPos.y, r.renderPos.y);
      if (!r.prevOnGround && r.onGround) {
        if ((r.airPeakY - r.renderPos.y) > 0.45) {
          footsteps?.playSpatial?.(r.renderPos, stepSurf, { isLand: true, muffled: r.occluded, isTeammate });
        }
        r.airPeakY = r.renderPos.y;
      }
      r.prevOnGround = r.onGround;
      if (r.onGround && !r.walking && !r.crouching && movedH > 0.004 && movedH < 3.0) {
        r.stepAccum += movedH;
        if (r.stepAccum >= 2.15) {
          r.stepAccum -= 2.15;
          footsteps?.playSpatial?.(r.renderPos, stepSurf, { isLand: false, muffled: r.occluded, isTeammate });
        }
      }
    }
  }
}
