import * as THREE from 'three';
import { moveAndCollide } from './physics.js';
import { getTextures, tiledTex } from './textures.js';
import { mergeStaticGroup } from './geoMerge.js';

/** Low-poly Dust 2 Mini arena (CT, T terrace, Mid Double Doors, Xbox, Catwalk, A Site/Long, B Site/Tunnels). */
export function createCsArena() {
  const group = new THREE.Group();
  const staticGrp = new THREE.Group();
  group.visible = false;
  const colliders = [], ramps = [], dummies = [];
  const spawnPoint = { x: 0, y: 1.6, z: 20.5, yaw: 0 };
  const killY = -6.0;
  let dummiesVisible = true;

  const tx = getTextures();
  const M = (color, r = 0.88, m = 0.04, ex = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    sand: M(0xead09e, 0.92, 0.02, { map: tiledTex(tx.dustSand, 10, 10) }),
    wall: M(0xf0dbb4, 0.88, 0.03, { map: tiledTex(tx.sandstoneWall, 4, 2) }),
    trim: M(0xcf9b60, 0.86, 0.04, { map: tiledTex(tx.stoneBrick, 3, 1) }),
    darkWall: M(0xb29d7e, 0.9, 0.03, { map: tiledTex(tx.sandstoneWall, 3, 2) }),
    door: M(0x8a5b32, 0.84, 0.05, { map: tiledTex(tx.woodGrain, 2, 2) }),
    crate: M(0xb47b44, 0.82, 0.04, { map: tx.woodGrain }),
    milCrate: M(0x5d7252, 0.84, 0.06, { map: tx.camoGreen }),
    siteFloor: M(0xdfd0b2, 0.86, 0.03, { map: tiledTex(tx.stoneTile, 4, 4) }),
    red: M(0xd93838, 0.55, 0.05, { emissive: 0x7d1414, emissiveIntensity: 0.35 }),
    blue: M(0x2b6cb0, 0.55, 0.08, { emissive: 0x164178, emissiveIntensity: 0.25 }),
    dummyWood: M(0xd99652, 0.84), white: M(0xfff9eb, 0.86),
    hpBack: M(0x181c24, 0.92), hpFill: M(0xff3b3b, 0.42, 0, { emissive: 0xb81414, emissiveIntensity: 0.65 }),
    hitBox: M(0xff3b3b, 0.2, 0, { emissive: 0xff2200, emissiveIntensity: 1.4, transparent: true, opacity: 0.38, depthWrite: false }),
    palm: M(0x2f8f46, 0.86), trunk: M(0x7c5331, 0.9), cloud: M(0xffffff, 0.95, 0, { emissive: 0xfff5e0, emissiveIntensity: 0.35 }),
  };

  const addBox = (x1, x2, y1, y2, z1, z2, mat, o = {}) => {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minY = Math.min(y1, y2), maxY = Math.max(y1, y2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const m = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), mat);
    m.position.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
    m.castShadow = o.castShadow ?? true; m.receiveShadow = o.receiveShadow ?? true; (o.parent || staticGrp).add(m);
    if (o.collide !== false && !o.parent) colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, material: o.material || 'stone' });
    return m;
  };
  const addPart = (parent, geo, mat, x, y, z, cast = true, recv = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; parent.add(m); return m;
  };
  function addRamp(x1, x2, z1, z2, yLow, yHigh, axis, direction, mat = mats.sand) {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const run = axis === 'z' ? maxZ - minZ : maxX - minX, rise = yHigh - yLow;
    const len = Math.hypot(run, rise), ang = Math.atan2(rise, run), th = 0.25;
    const cx = (minX + maxX) * 0.5, cz = (minZ + maxZ) * 0.5, cy = (yLow + yHigh) * 0.5;
    const w = axis === 'z' ? maxX - minX : len, d = axis === 'z' ? len : maxZ - minZ;
    const m = addPart(staticGrp, new THREE.BoxGeometry(w, th, d), mat, cx, cy - th * 0.45, cz, false);
    if (axis === 'z') m.rotation.x = -direction * ang; else m.rotation.z = direction * ang;
    ramps.push({ minX, maxX, minZ, maxZ, yLow, yHigh, axis, direction });
  }
  const addCrate = (x, y, z, s = 1.35, mat = mats.crate) => {
    addBox(x - s * 0.5, x + s * 0.5, y, y + s, z - s * 0.5, z + s * 0.5, mat, { material: 'wood' });
    addBox(x - s * 0.52, x + s * 0.52, y + s * 0.86, y + s * 0.985, z - s * 0.52, z + s * 0.52, mats.trim, { collide: false, castShadow: false });
  };

  function addLetter(cx, y, cz, letter, rotY = 0) {
    const g = new THREE.Group(); g.position.set(cx, y, cz); g.rotation.y = rotY; staticGrp.add(g);
    const b = (px, py, w, h) => addBox(px - w * 0.5, px + w * 0.5, py - h * 0.5, py + h * 0.5, -0.06, 0.06, mats.red, { parent: g, collide: false, castShadow: false, receiveShadow: false });
    if (letter === 'A') { b(-0.55, 0, 0.28, 1.9); b(0.55, 0, 0.28, 1.9); b(0, 0.82, 1.35, 0.28); b(0, -0.05, 1.15, 0.25); }
    else { b(-0.5, 0, 0.28, 1.9); b(0.05, 0.82, 1.1, 0.26); b(0.05, 0, 1.1, 0.24); b(0.05, -0.82, 1.1, 0.26); b(0.52, 0.42, 0.26, 0.82); b(0.52, -0.42, 0.26, 0.82); }
  }

  function buildGeometry() {
    // Ground floor & outer desert perimeter
    addBox(-24, 24, -1.0, 0, -26, 26, mats.sand, { castShadow: false });
    addBox(-23, 23, 0, 7.6, -26, -24.5, mats.wall);
    addBox(-23, 23, 0, 7.6, 24.5, 26, mats.wall);
    addBox(-24.8, -23, 0, 7.6, -26, 26, mats.wall);
    addBox(23, 24.8, 0, 7.6, -26, 26, mats.wall);
    addBox(-24.5, 24.5, 7.2, 7.8, -26, -24.3, mats.trim, { collide: false, castShadow: false });
    addBox(-24.5, 24.5, 7.2, 7.8, 24.3, 26, mats.trim, { collide: false, castShadow: false });

    // T Spawn elevated balcony (South, Y = 1.6) + two ramps to Mid/Long/Tunnels
    addBox(-11.5, 11.5, 0, 1.6, 15.8, 24.5, mats.siteFloor);
    addBox(-11.6, 11.6, 1.42, 1.57, 15.65, 24.5, mats.trim, { collide: false, castShadow: false });
    addRamp(-3.8, 3.8, 11.4, 15.8, 0, 1.6, 'z', 1, mats.siteFloor);
    addRamp(-11.5, -6.5, 12.0, 15.8, 0, 1.6, 'z', 1, mats.siteFloor);
    addRamp(6.5, 11.5, 12.0, 15.8, 0, 1.6, 'z', 1, mats.siteFloor);
    addCrate(-7.5, 1.6, 19.5, 1.4, mats.crate); addCrate(7.5, 1.6, 19.5, 1.4, mats.milCrate);

    // CT Spawn (North, Y = 0) overpass trim & cover
    addBox(-8.5, 8.5, 4.6, 6.2, -24.5, -18.5, mats.darkWall, { collide: false });
    addCrate(-5.2, 0, -18.2, 1.4, mats.milCrate); addCrate(5.2, 0, -18.2, 1.4, mats.crate);

    // Mid Corridor Walls separating Mid from A Long / B Site
    addBox(-11.2, -5.0, 0, 5.2, -16.5, -15.2, mats.wall);
    addBox(5.0, 11.2, 0, 5.2, -16.5, -15.2, mats.wall);
    addBox(-11.2, -10.0, 0, 5.2, -2.0, 12.2, mats.wall);
    addBox(10.0, 11.2, 0, 5.2, -15.2, 12.2, mats.wall);
    addBox(5.0, 10.0, 0, 5.2, -2.0, -0.8, mats.wall);

    // Iconic Double Wooden Mid Doors (Z = -8.5, crisp 1.7m center AWP peek gap)
    addBox(-5.0, -0.85, 0, 3.6, -8.9, -8.1, mats.door, { material: 'wood' });
    addBox(0.85, 5.0, 0, 3.6, -8.9, -8.1, mats.door, { material: 'wood' });
    addBox(-5.0, 5.0, 3.6, 5.0, -9.0, -8.0, mats.wall);
    addBox(-1.1, -0.82, 0, 3.58, -9.02, -7.98, mats.trim, { collide: false, castShadow: false });
    addBox(0.82, 1.1, 0, 3.58, -9.02, -7.98, mats.trim, { collide: false, castShadow: false });

    // Xbox & Catwalk (A Short, Y = 2.0) overlooking Mid -> A Site
    addCrate(-2.1, 0, 1.6, 1.4, mats.crate);
    addBox(-10.2, -4.8, 0, 2.0, -12.0, -2.0, mats.siteFloor);
    addBox(-10.28, -4.72, 1.82, 1.97, -12.05, -1.95, mats.trim, { collide: false, castShadow: false });
    addBox(-5.2, -4.8, 2.0, 2.85, -10.8, -5.0, mats.wall);
    addRamp(-10.2, -5.2, -2.0, 3.5, 0, 2.0, 'z', -1, mats.siteFloor);
    addRamp(-12.5, -10.2, -11.5, -8.0, 1.6, 2.0, 'x', 1, mats.siteFloor);

    // A Site Platform (West, Y = 1.6) + Default Crates + A Long + Red "A" marker
    addBox(-23, -12.5, 0, 1.6, -17.5, -8.0, mats.siteFloor);
    addRamp(-20.0, -14.5, -22.0, -17.5, 0, 1.6, 'z', 1, mats.siteFloor);
    addRamp(-21.0, -13.0, -8.0, -3.5, 0, 1.6, 'z', -1, mats.siteFloor);
    addCrate(-16.5, 1.6, -12.5, 1.5, mats.crate); addCrate(-16.5, 3.1, -12.5, 1.15, mats.crate);
    addCrate(-19.5, 1.6, -11.2, 1.35, mats.milCrate);
    addCrate(-19.8, 0, 4.5, 1.45, mats.crate); addCrate(-14.2, 0, 8.5, 1.35, mats.milCrate);
    addBox(-23, -18.2, 0, 4.8, 1.0, 2.2, mats.wall);
    addBox(-14.8, -11.2, 0, 4.8, 1.0, 2.2, mats.wall);
    addBox(-23, -11.2, 3.6, 5.0, 0.9, 2.3, mats.wall);
    addLetter(-22.8, 4.2, -12.8, 'A', Math.PI * 0.5);

    // B Site Courtyard (East) + B Platform (Y = 1.4) + B Doors + Red "B" marker
    addBox(17.5, 23, 0, 1.4, -17.5, -10.5, mats.siteFloor);
    addRamp(17.5, 22.5, -10.5, -7.2, 0, 1.4, 'z', -1, mats.siteFloor);
    addCrate(14.5, 0, -12.2, 1.5, mats.milCrate); addCrate(14.5, 1.5, -12.2, 1.15, mats.crate);
    addCrate(19.5, 1.4, -14.5, 1.35, mats.crate);
    addBox(10.0, 11.2, 0, 3.4, -13.0, -9.8, mats.door, { material: 'wood' });
    addBox(10.0, 11.2, 3.4, 5.0, -14.5, -8.5, mats.wall);
    addLetter(22.8, 4.2, -12.8, 'B', -Math.PI * 0.5);

    // Roofed Upper B Tunnels (East-South, ceiling Y = 4.6)
    addBox(11.2, 23, 4.2, 5.2, 1.0, 13.5, mats.darkWall);
    addBox(15.2, 16.8, 0, 4.2, 6.2, 8.2, mats.darkWall);
    addCrate(20.2, 0, 3.8, 1.35, mats.crate);

    // Desert sky clouds + decorative corner palms outside walls
    for (const [cx, cy, cz, sx, sz] of [[-26, 26, -24, 10, 5], [28, 28, -16, 11, 5.5], [-18, 29, 26, 9, 4.5], [22, 27, 28, 10, 5]]) {
      addBox(cx - sx * 0.5, cx + sx * 0.5, cy, cy + 1.4, cz - sz * 0.5, cz + sz * 0.5, mats.cloud, { collide: false, castShadow: false, receiveShadow: false });
    }
    for (const [px, pz] of [[-20, -21.5], [20, -21.5]]) {
      addBox(px - 0.25, px + 0.25, 0, 4.6, pz - 0.25, pz + 0.25, mats.trunk, { castShadow: false });
      addBox(px - 1.5, px + 1.5, 4.4, 5.0, pz - 0.45, pz + 0.45, mats.palm, { collide: false, castShadow: false });
      addBox(px - 0.45, px + 0.45, 4.4, 5.0, pz - 1.5, pz + 1.5, mats.palm, { collide: false, castShadow: false });
    }
    mergeStaticGroup(staticGrp, group);
  }

  function buildDummies() {
    const specs = [
      { id: 0, x: 0, y: 0, z: -6.0 },
      { id: 1, x: -16.5, y: 0, z: -2.0 },
      { id: 2, x: 15.5, y: 0, z: -10.0 },
    ];
    for (const spec of specs) {
      const root = new THREE.Group(); root.position.set(spec.x, spec.y, spec.z); group.add(root);
      const bodyGroup = new THREE.Group(); root.add(bodyGroup);
      addPart(bodyGroup, new THREE.BoxGeometry(0.9, 0.1, 0.16), mats.door, 0, 0.05, 0);
      addPart(bodyGroup, new THREE.CylinderGeometry(0.09, 0.11, 1.35, 6), mats.door, 0, 0.72, 0);
      const torso = addPart(bodyGroup, new THREE.CylinderGeometry(0.34, 0.3, 0.72, 8), mats.dummyWood, 0, 1.05, 0);
      addPart(bodyGroup, new THREE.BoxGeometry(1.02, 0.14, 0.14), mats.door, 0, 1.32, 0);
      addPart(bodyGroup, new THREE.BoxGeometry(0.46, 0.46, 0.06), mats.white, 0, 1.08, 0.33, false);
      addPart(bodyGroup, new THREE.BoxGeometry(0.24, 0.24, 0.08), mats.red, 0, 1.08, 0.34, false);
      addPart(bodyGroup, new THREE.CylinderGeometry(0.21, 0.22, 0.36, 7), mats.dummyWood, 0, 1.62, 0);
      addPart(bodyGroup, new THREE.ConeGeometry(0.25, 0.24, 7), mats.blue, 0, 1.9, 0);
      const hitBox = addPart(root, new THREE.BoxGeometry(0.96, 1.95, 0.96), mats.hitBox, 0, 0.98, 0, false, false); hitBox.visible = false;
      const hpGroup = new THREE.Group(); hpGroup.position.set(0, 2.32, 0); root.add(hpGroup);
      addPart(hpGroup, new THREE.BoxGeometry(1.12, 0.14, 0.04), mats.hpBack, 0, 0, 0, false, false);
      const hpFill = addPart(hpGroup, new THREE.BoxGeometry(1.04, 0.09, 0.05), mats.hpFill, 0, 0, 0.01, false, false);
      dummies.push({
        id: spec.id, group: root, bodyGroup, torso, hitBox, hpGroup, hpFill,
        spawnPos: { x: spec.x, y: spec.y, z: spec.z }, position: { x: spec.x, y: spec.y, z: spec.z },
        velocity: { x: 0, y: 0, z: 0 }, onGround: true, health: 100, maxHealth: 100, alive: true, respawnTimer: 0, hitFlash: 0, wobble: 0,
      });
    }
  }

  function damageDummy(dummy, amount, knockbackVec) {
    if (!dummy || !dummy.alive) return false;
    dummy.health = Math.max(0, dummy.health - amount); dummy.hitFlash = 0.2; dummy.wobble = 0.35;
    if (knockbackVec) { dummy.velocity.x += knockbackVec.x || 0; dummy.velocity.y += knockbackVec.y || 0; dummy.velocity.z += knockbackVec.z || 0; if (knockbackVec.y > 0.1) dummy.onGround = false; }
    const r = dummy.health / dummy.maxHealth; dummy.hpFill.scale.x = Math.max(0.001, r); dummy.hpFill.position.x = -(1 - r) * 0.52;
    if (dummy.health <= 0) { dummy.alive = false; dummy.group.visible = false; dummy.respawnTimer = 2.2; return true; }
    return false;
  }

  const world = { colliders, ramps, killY };
  function updateDummies(dt, camera) {
    if (!dummiesVisible) return;
    for (const d of dummies) {
      if (!d.alive) {
        if ((d.respawnTimer -= dt) <= 0) {
          d.alive = true; d.health = d.maxHealth; Object.assign(d.position, d.spawnPos);
          d.velocity.x = d.velocity.y = d.velocity.z = 0; d.onGround = true;
          d.hpFill.scale.x = 1; d.hpFill.position.x = 0; d.hitBox.visible = false; d.group.visible = true;
        }
        continue;
      }
      if (d.onGround) { const k = Math.max(0, 1 - 10 * dt); d.velocity.x *= k; d.velocity.z *= k; }
      if (Math.hypot(d.velocity.x, d.velocity.z) > 0.02 || !d.onGround || Math.abs(d.velocity.y) > 0.02) {
        moveAndCollide(d, d.velocity.x * dt, d.velocity.z * dt, dt, world);
      }
      d.group.position.set(d.position.x, d.position.y, d.position.z);
      d.hitFlash = Math.max(0, d.hitFlash - dt); d.wobble = Math.max(0, d.wobble - dt * 1.4);
      d.torso.material = d.hitFlash > 0 ? mats.white : mats.dummyWood; d.hitBox.visible = d.hitFlash > 0;
      d.bodyGroup.rotation.x = Math.sin(d.wobble * 28) * d.wobble * 0.35;
      if (camera) d.hpGroup.lookAt(camera.position);
    }
  }

  buildGeometry(); buildDummies();
  return {
    group, colliders, ramps, dummies, damageDummy, updateDummies,
    setDummiesVisible: (v) => { dummiesVisible = v; dummies.forEach((d) => { d.group.visible = v && d.alive; }); },
    spawnPoint, killY, previewAnchor: { x: 0, y: 1.6, z: 18.2 },
  };
}
