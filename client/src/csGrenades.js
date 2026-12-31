import * as THREE from 'three';
import { raycastSegmentWorld } from './physics.js';

const SMOKE_DURATION = 10.0;
const SMOKE_RADIUS = 5.2;
const HE_RADIUS = 6.2;

/** Pooled bouncing CS grenades: HE (boom + splash), Flashbang (LOS whiteout + tinnitus), Smoke (10s). */
export function createCsGrenades(scene, csAudio, ui, player) {
  const group = new THREE.Group();
  scene.add(group);

  const M = (c, r = 0.72, m = 0.25, ex = {}) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    he: M(0x4b6344, 0.75, 0.2), flash: M(0xd8dee9, 0.45, 0.55), smokeBody: M(0x52606d, 0.7, 0.3),
    bandRed: M(0xe63946, 0.5, 0.1), bandBlue: M(0x38bdf8, 0.4, 0.1), bandGreen: M(0x4ade80, 0.5, 0.1),
    boom: M(0xff8c1a, 0.2, 0, { emissive: 0xff4500, emissiveIntensity: 1.8, transparent: true, opacity: 0.9, depthWrite: false }),
    smoke: M(0xe6edf5, 0.95, 0, { emissive: 0x8ea0b5, emissiveIntensity: 0.32, transparent: true, opacity: 0.93, depthWrite: false }),
  };

  // Pooled flying grenades (8)
  const bodyGeo = new THREE.CylinderGeometry(0.11, 0.11, 0.28, 7);
  const bandGeo = new THREE.CylinderGeometry(0.12, 0.12, 0.06, 7);
  const nadePool = Array.from({ length: 8 }, () => {
    const g = new THREE.Group(); g.visible = false; group.add(g);
    const body = new THREE.Mesh(bodyGeo, mats.he); g.add(body);
    const band = new THREE.Mesh(bandGeo, mats.bandRed); g.add(band);
    return {
      mesh: g, body, band, active: false, id: '', ownerId: null, kind: 'he',
      pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 }, fuse: 1.5, bounces: 0,
    };
  });

  // Pooled HE explosion spheres (3)
  const boomGeo = new THREE.IcosahedronGeometry(1.0, 1);
  const boomPool = Array.from({ length: 3 }, () => {
    const mat = mats.boom.clone();
    const m = new THREE.Mesh(boomGeo, mat); m.visible = false; group.add(m);
    return { mesh: m, mat, active: false, t: 0, dur: 0.48 };
  });

  // Pooled tactical Smoke clouds (4 × 18 puffs)
  const puffGeo = new THREE.BoxGeometry(1.85, 1.65, 1.85);
  const smokePool = Array.from({ length: 4 }, () => {
    const g = new THREE.Group(); g.visible = false; group.add(g);
    const mat = mats.smoke.clone();
    const puffs = Array.from({ length: 18 }, (_, i) => {
      const mesh = new THREE.Mesh(puffGeo, mat);
      const a = (i / 18) * Math.PI * 2, r = 0.7 + (i % 3) * 1.25;
      mesh.position.set(Math.cos(a) * r, 0.7 + (i % 4) * 0.72, Math.sin(a) * r);
      mesh.rotation.set(i * 0.4, i * 0.7, i * 0.2);
      g.add(mesh);
      return { mesh, y: mesh.position.y };
    });
    return { group: g, mat, puffs, active: false, t: 0, dur: SMOKE_DURATION, x: 0, y: 0, z: 0 };
  });

  let seq = 0, localFlashStrength = 0;

  function spawnGrenade({ id, ownerId, kind = 'he', origin, vel }) {
    const n = nadePool.find((x) => !x.active) || nadePool[0];
    n.active = true; n.id = id || `gn_local_${++seq}`; n.ownerId = ownerId || null; n.kind = kind;
    n.pos.x = origin.x; n.pos.y = origin.y; n.pos.z = origin.z;
    n.vel.x = vel.x; n.vel.y = vel.y; n.vel.z = vel.z;
    n.fuse = kind === 'flash' ? 1.3 : kind === 'smoke' ? 1.4 : 1.6; n.bounces = 0;
    n.body.material = kind === 'flash' ? mats.flash : kind === 'smoke' ? mats.smokeBody : mats.he;
    n.band.material = kind === 'flash' ? mats.bandBlue : kind === 'smoke' ? mats.bandGreen : mats.bandRed;
    n.mesh.position.set(origin.x, origin.y, origin.z); n.mesh.visible = true;
  }

  function spawnBoom(pt) {
    const b = boomPool.find((x) => !x.active) || boomPool[0];
    b.active = true; b.t = 0;
    b.mesh.position.set(pt.x, pt.y + 0.35, pt.z); b.mesh.scale.setScalar(0.5);
    b.mat.opacity = 0.92; b.mesh.visible = true;
    csAudio?.playHeExplosion?.();
    const pp = player?.state?.position;
    if (pp) {
      const d = Math.hypot(pp.x - pt.x, pp.y - pt.y, pp.z - pt.z);
      if (d < 16) player.addShake?.(0.52 * (1 - d / 16), 0.28);
    }
  }

  function spawnSmoke(pt) {
    const s = smokePool.find((x) => !x.active) || smokePool[0];
    s.active = true; s.t = 0; s.dur = SMOKE_DURATION;
    s.x = pt.x; s.y = pt.y; s.z = pt.z;
    s.group.position.set(pt.x, pt.y, pt.z); s.group.scale.setScalar(0.4);
    s.mat.opacity = 0.93; s.group.visible = true;
    csAudio?.playSmokeHiss?.();
  }

  function triggerFlashAt(pt, arena) {
    const ray = player?.getAimRay?.();
    if (!ray) return;
    const dx = pt.x - ray.origin.x, dy = pt.y - ray.origin.y, dz = pt.z - ray.origin.z;
    const dist = Math.hypot(dx, dy, dz);
    if (dist > 26) { csAudio?.playFlashPop?.(0.18); return; }
    const blocked = raycastSegmentWorld(ray.origin, pt, arena, []) !== null;
    if (blocked) { csAudio?.playFlashPop?.(0.22); return; }
    const inv = 1 / Math.max(0.01, dist);
    const dot = ray.forward.x * dx * inv + ray.forward.y * dy * inv + ray.forward.z * dz * inv;
    const distMul = Math.max(0.35, 1 - dist / 26);
    const strength = dot > 0.38 ? Math.min(1, distMul * 1.15) : dot > -0.15 ? distMul * 0.55 : distMul * 0.25;
    localFlashStrength = Math.max(localFlashStrength, strength);
    csAudio?.playFlashPop?.(strength);
    ui?.triggerCsFlash?.(strength);
  }

  function isSegmentInSmoke(p0, p1) {
    const dx = p1.x - p0.x, dy = p1.y - p0.y, dz = p1.z - p0.z;
    const len2 = dx * dx + dy * dy + dz * dz || 1;
    for (let i = 0; i < smokePool.length; i++) {
      const s = smokePool[i]; if (!s.active || s.t < 0.25 || s.t > s.dur - 0.7) continue;
      const t = Math.max(0, Math.min(1, ((s.x - p0.x) * dx + (s.y + 1.5 - p0.y) * dy + (s.z - p0.z) * dz) / len2));
      const cx = p0.x + dx * t - s.x, cy = p0.y + dy * t - (s.y + 1.5), cz = p0.z + dz * t - s.z;
      if (cx * cx + cy * cy + cz * cz <= SMOKE_RADIUS * SMOKE_RADIUS) return true;
    }
    return false;
  }

  function resetAll() {
    localFlashStrength = 0; ui?.triggerCsFlash?.(0);
    for (const n of nadePool) { n.active = false; n.mesh.visible = false; }
    for (const b of boomPool) { b.active = false; b.mesh.visible = false; }
    for (const s of smokePool) { s.active = false; s.group.visible = false; }
  }

  function update(dt, arena, net, selfId, onSoloHeBoom) {
    if (localFlashStrength > 0) localFlashStrength = Math.max(0, localFlashStrength - dt * 0.42);
    for (const n of nadePool) {
      if (!n.active) continue;
      n.fuse -= dt;
      const prev = { x: n.pos.x, y: n.pos.y, z: n.pos.z };
      n.vel.y -= 22.0 * dt;
      const next = { x: prev.x + n.vel.x * dt, y: prev.y + n.vel.y * dt, z: prev.z + n.vel.z * dt };
      const hit = raycastSegmentWorld(prev, next, arena, []);
      if (hit) {
        const dot = n.vel.x * hit.normal.x + n.vel.y * hit.normal.y + n.vel.z * hit.normal.z;
        const rest = Math.abs(hit.normal.y) > 0.7 ? 0.36 : 0.48;
        n.vel.x -= (1 + rest) * dot * hit.normal.x;
        n.vel.y -= (1 + rest) * dot * hit.normal.y;
        n.vel.z -= (1 + rest) * dot * hit.normal.z;
        if (Math.abs(hit.normal.y) > 0.7) { n.vel.x *= 0.76; n.vel.z *= 0.76; }
        n.pos.x = hit.point.x + hit.normal.x * 0.12;
        n.pos.y = hit.point.y + hit.normal.y * 0.12;
        n.pos.z = hit.point.z + hit.normal.z * 0.12;
        if (n.bounces++ < 6 && Math.abs(dot) > 1.2) csAudio?.playGrenadeBounce?.();
      } else {
        n.pos.x = next.x; n.pos.y = next.y; n.pos.z = next.z;
      }
      n.mesh.position.set(n.pos.x, n.pos.y, n.pos.z);
      n.mesh.rotation.x += dt * 10; n.mesh.rotation.z += dt * 7;

      if (n.fuse <= 0) {
        n.active = false; n.mesh.visible = false;
        const pt = { x: n.pos.x, y: n.pos.y, z: n.pos.z };
        if (n.kind === 'he') {
          if (net?.isInMatch?.()) {
            if (!n.ownerId || n.ownerId === selfId) net.sendCsHeExplode(n.id, pt);
          } else {
            spawnBoom(pt);
            onSoloHeBoom?.(pt, HE_RADIUS);
          }
        } else if (n.kind === 'flash') {
          triggerFlashAt(pt, arena);
        } else {
          spawnSmoke(pt);
        }
      }
    }

    for (const b of boomPool) {
      if (!b.active) continue;
      b.t += dt;
      if (b.t >= b.dur) { b.active = false; b.mesh.visible = false; continue; }
      const k = b.t / b.dur;
      b.mesh.scale.setScalar(0.5 + k * 4.6);
      b.mat.opacity = 0.92 * (1 - k);
    }

    for (const s of smokePool) {
      if (!s.active) continue;
      s.t += dt;
      if (s.t >= s.dur) { s.active = false; s.group.visible = false; continue; }
      const grow = Math.min(1, s.t / 0.6), fade = s.t > s.dur - 1.5 ? (s.dur - s.t) / 1.5 : 1;
      s.group.scale.setScalar(0.4 + grow * 0.95);
      s.mat.opacity = 0.93 * fade;
      s.group.rotation.y += dt * 0.22;
      for (let i = 0; i < s.puffs.length; i++) s.puffs[i].mesh.position.y = s.puffs[i].y + Math.sin(s.t * 2 + i) * 0.16;
    }
  }

  return { spawnGrenade, spawnBoom, isSegmentInSmoke, resetAll, update };
}
