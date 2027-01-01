import * as THREE from 'three';
import { moveAndCollide } from './physics.js';
import { getTextures, tiledTex } from './textures.js';
import { mergeStaticGroup } from './geoMerge.js';
import { buildIslandBase, buildRuinedBuilding, buildCityDecor } from './csCityBlocks.js';

/** Large enterable Ruined City Island for 101 CS (104x112m island, 7 enterable ruins, 2 two-story sniper buildings). */
export function createCsArena() {
  const group = new THREE.Group();
  const staticGrp = new THREE.Group();
  group.visible = false;
  const colliders = [], ramps = [], dummies = [];
  const spawnPoint = { x: 0, y: 1.4, z: 43.5, yaw: 0 };
  const killY = -5.2;
  let dummiesVisible = true;

  const tx = getTextures();
  const M = (color, r = 0.88, m = 0.04, ex = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    ocean: M(0x1f8fb8, 0.28, 0.14, { emissive: 0x0a3950, emissiveIntensity: 0.2 }),
    foam: M(0xc8f4ff, 0.72, 0.02, { emissive: 0x6dd6ef, emissiveIntensity: 0.18 }),
    cliff: M(0x6b675e, 0.94, 0.02, { map: tiledTex(tx.stoneBrick, 4, 2) }),
    beach: M(0xe3cb97, 0.94, 0.02, { map: tiledTex(tx.dustSand, 6, 3) }),
    ground: M(0x9d9478, 0.92, 0.02, { map: tiledTex(tx.dustSand, 14, 14) }),
    asphalt: M(0x3f434a, 0.92, 0.04, { map: tiledTex(tx.stoneTile, 6, 12) }),
    lane: M(0xd9c37a, 0.86, 0.02),
    concrete: M(0xb5b0a4, 0.9, 0.03, { map: tiledTex(tx.stoneBrick, 3, 2) }),
    plaster: M(0xdcc7a4, 0.88, 0.03, { map: tiledTex(tx.sandstoneWall, 4, 2) }),
    terracotta: M(0xc48b6c, 0.88, 0.03, { map: tiledTex(tx.sandstoneWall, 3, 2) }),
    slateWall: M(0x8a959d, 0.88, 0.05, { map: tiledTex(tx.stoneBrick, 3, 2) }),
    darkBrick: M(0x6f685e, 0.92, 0.04, { map: tiledTex(tx.stoneBrick, 4, 2) }),
    interiorFloor: M(0x969186, 0.88, 0.03, { map: tiledTex(tx.stoneTile, 5, 5) }),
    trim: M(0xc4a478, 0.86, 0.04, { map: tiledTex(tx.stoneBrick, 3, 1) }),
    wood: M(0x8a5b32, 0.84, 0.05, { map: tiledTex(tx.woodGrain, 2, 2) }),
    crate: M(0xb47b44, 0.82, 0.04, { map: tx.woodGrain }),
    milCrate: M(0x5d7252, 0.84, 0.06, { map: tx.camoGreen }),
    rust: M(0x6e4736, 0.82, 0.42),
    wreckBody: M(0x4b6275, 0.65, 0.35),
    wreckDark: M(0x2f343c, 0.72, 0.3),
    foliage: M(0x3f7d42, 0.88),
    trunk: M(0x6e4d30, 0.92),
    red: M(0xd93838, 0.55, 0.05, { emissive: 0x7d1414, emissiveIntensity: 0.35 }),
    blue: M(0x2b6cb0, 0.55, 0.08, { emissive: 0x164178, emissiveIntensity: 0.25 }),
    dummyWood: M(0xd99652, 0.84), white: M(0xfff9eb, 0.86),
    hpBack: M(0x181c24, 0.92), hpFill: M(0xff3b3b, 0.42, 0, { emissive: 0xb81414, emissiveIntensity: 0.65 }),
    hitBox: M(0xff3b3b, 0.2, 0, { emissive: 0xff2200, emissiveIntensity: 1.4, transparent: true, opacity: 0.38, depthWrite: false }),
    cloud: M(0xffffff, 0.95, 0, { emissive: 0xedf6ff, emissiveIntensity: 0.3 }),
  };

  const addBox = (x1, x2, y1, y2, z1, z2, mat, o = {}) => {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minY = Math.min(y1, y2), maxY = Math.max(y1, y2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const m = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), mat);
    m.position.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
    m.castShadow = o.castShadow ?? true; m.receiveShadow = o.receiveShadow ?? true; (o.parent || staticGrp).add(m);
    if (o.collide !== false && !o.parent) colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, material: o.material || 'stone' });
    return m;
  };
  const addCyl = (x, y, z, rt, rb, h, seg, mat, o = {}) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z); m.castShadow = o.castShadow ?? false; m.receiveShadow = o.receiveShadow ?? true; staticGrp.add(m); return m;
  };
  const addCone = (x, y, z, r, h, seg, mat, o = {}) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat);
    m.position.set(x, y, z); m.castShadow = o.castShadow ?? false; m.receiveShadow = o.receiveShadow ?? false; staticGrp.add(m); return m;
  };
  const addPart = (parent, geo, mat, x, y, z, cast = true, recv = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; parent.add(m); return m;
  };
  function addRamp(x1, x2, z1, z2, yLow, yHigh, axis, direction, mat = mats.trim) {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const run = axis === 'z' ? maxZ - minZ : maxX - minX, rise = yHigh - yLow;
    const len = Math.hypot(run, rise), ang = Math.atan2(rise, run), th = 0.28;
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
    buildIslandBase(addBox, addCyl, addCone, mats);

    // South T Spawn elevated concrete terrace (Y = 1.4) + 3 smooth ramps
    addBox(-14, 14, 0, 1.4, 39, 50, mats.interiorFloor);
    addBox(-14.12, 14.12, 1.24, 1.37, 38.88, 50.12, mats.trim, { collide: false, castShadow: false });
    addRamp(-4.2, 4.2, 34.5, 39.0, 0, 1.4, 'z', 1, mats.interiorFloor);
    addRamp(-14.0, -8.5, 34.8, 39.0, 0, 1.4, 'z', 1, mats.interiorFloor);
    addRamp(8.5, 14.0, 34.8, 39.0, 0, 1.4, 'z', 1, mats.interiorFloor);
    addCrate(-10.5, 1.4, 43.0, 1.45, mats.crate); addCrate(10.5, 1.4, 43.0, 1.45, mats.milCrate);

    // North CT Spawn harbor plaza (Y = 0) + ruined concrete overpass arch
    addBox(-15, 15, 0.01, 0.04, -50, -39, mats.interiorFloor, { collide: false, castShadow: false });
    addBox(-12.5, 12.5, 4.4, 5.7, -40.5, -38.5, mats.concrete, { collide: false });
    addBox(-12.5, -10.8, 0, 4.4, -40.5, -38.5, mats.darkBrick);
    addBox(10.8, 12.5, 0, 4.4, -40.5, -38.5, mats.darkBrick);
    addCrate(-11.0, 0, -45.0, 1.45, mats.milCrate); addCrate(11.0, 0, -45.0, 1.45, mats.crate);

    // 1) West Hotel (2-Story Enterable, interior ramp on W side -> 2F sniper windows)
    buildRuinedBuilding(addBox, addRamp, mats, {
      x1: -34, x2: -16, z1: -18, z2: 2, wallMat: mats.plaster, floors: 2, stairSide: 'w',
      ops: {
        n1: [{ c: -25, w: 3.4, y0: 0, y1: 3.0 }],
        s1: [{ c: -23, w: 3.4, y0: 0, y1: 3.0 }],
        e1: [{ c: -8, w: 3.6, y0: 0, y1: 3.0 }, { c: -14, w: 2.6, y0: 1.05, y1: 2.55 }, { c: -2, w: 2.6, y0: 1.05, y1: 2.55 }],
        w1: [{ c: -14, w: 2.6, y0: 1.05, y1: 2.55 }],
        e2: [{ c: -12, w: 3.0, y0: 4.85, y1: 6.45 }, { c: -5, w: 3.0, y0: 4.85, y1: 6.45 }],
        n2: [{ c: -24, w: 3.4, y0: 4.85, y1: 6.45 }],
        s2: [{ c: -23, w: 3.4, y0: 4.85, y1: 6.45 }],
      },
    });
    // 2) East Market Hall (2-Story Enterable, mirror ramp on E side)
    buildRuinedBuilding(addBox, addRamp, mats, {
      x1: 16, x2: 34, z1: -18, z2: 2, wallMat: mats.terracotta, floors: 2, stairSide: 'e',
      ops: {
        n1: [{ c: 25, w: 3.4, y0: 0, y1: 3.0 }],
        s1: [{ c: 23, w: 3.4, y0: 0, y1: 3.0 }],
        w1: [{ c: 8 * -1, w: 3.6, y0: 0, y1: 3.0 }, { c: -14, w: 2.6, y0: 1.05, y1: 2.55 }, { c: -2, w: 2.6, y0: 1.05, y1: 2.55 }],
        e1: [{ c: -14, w: 2.6, y0: 1.05, y1: 2.55 }],
        w2: [{ c: -12, w: 3.0, y0: 4.85, y1: 6.45 }, { c: -5, w: 3.0, y0: 4.85, y1: 6.45 }],
        n2: [{ c: 24, w: 3.4, y0: 4.85, y1: 6.45 }],
        s2: [{ c: 23, w: 3.4, y0: 4.85, y1: 6.45 }],
      },
    });
    // 3) Central Ruined Checkpoint (straddling main boulevard with wide 4-way arches)
    buildRuinedBuilding(addBox, addRamp, mats, {
      x1: -9.5, x2: 9.5, z1: -11, z2: -3, wallMat: mats.concrete, floors: 1, roofMode: 'arch',
      ops: {
        n1: [{ c: 0, w: 4.6, y0: 0, y1: 3.2 }], s1: [{ c: 0, w: 4.6, y0: 0, y1: 3.2 }],
        w1: [{ c: -7, w: 3.6, y0: 0, y1: 3.0 }], e1: [{ c: -7, w: 3.6, y0: 0, y1: 3.0 }],
      },
    });
    // 4) South-West Ruined Garage (wide East door toward boulevard)
    buildRuinedBuilding(addBox, addRamp, mats, {
      x1: -38, x2: -18, z1: 13, z2: 29, wallMat: mats.slateWall, floors: 1, roofMode: 'half', dividerZ: 24.5,
      ops: {
        e1: [{ c: 21, w: 4.6, y0: 0, y1: 3.1 }], w1: [{ c: 20, w: 3.2, y0: 0, y1: 3.0 }],
        n1: [{ c: -28, w: 3.4, y0: 0, y1: 3.0 }], s1: [{ c: -28, w: 3.2, y0: 0, y1: 3.0 }],
      },
    });
    // 5) South-East Ruined Clinic (wide West door toward boulevard)
    buildRuinedBuilding(addBox, addRamp, mats, {
      x1: 18, x2: 38, z1: 13, z2: 29, wallMat: mats.plaster, floors: 1, roofMode: 'side', dividerZ: 24.5,
      ops: {
        w1: [{ c: 21, w: 4.6, y0: 0, y1: 3.1 }], e1: [{ c: 20, w: 3.2, y0: 0, y1: 3.0 }],
        n1: [{ c: 28, w: 3.4, y0: 0, y1: 3.0 }], s1: [{ c: 28, w: 3.2, y0: 0, y1: 3.0 }],
      },
    });
    // 6) North-West A-Site Watchhouse
    buildRuinedBuilding(addBox, addRamp, mats, {
      x1: -46, x2: -32, z1: -39, z2: -26, wallMat: mats.terracotta, floors: 1, roofMode: 'half',
      ops: {
        e1: [{ c: -32.5, w: 3.4, y0: 0, y1: 3.0 }], n1: [{ c: -39, w: 3.0, y0: 0, y1: 3.0 }],
        s1: [{ c: -39, w: 3.2, y0: 0, y1: 3.0 }],
      },
    });
    // 7) North-East B-Site Factory
    buildRuinedBuilding(addBox, addRamp, mats, {
      x1: 32, x2: 46, z1: -39, z2: -26, wallMat: mats.slateWall, floors: 1, roofMode: 'side',
      ops: {
        w1: [{ c: -32.5, w: 3.4, y0: 0, y1: 3.0 }], n1: [{ c: 39, w: 3.0, y0: 0, y1: 3.0 }],
        s1: [{ c: 39, w: 3.2, y0: 0, y1: 3.0 }],
      },
    });

    buildCityDecor(addBox, addCyl, addCone, addCrate, addLetter, mats);
    mergeStaticGroup(staticGrp, group);
  }

  function buildDummies() {
    const specs = [
      { id: 0, x: 0, y: 0, z: 24.0 },
      { id: 1, x: 0, y: 0, z: -7.0 },
      { id: 2, x: -23.0, y: 3.8, z: -8.0 },
      { id: 3, x: 23.0, y: 0, z: -8.0 },
      { id: 4, x: -24.0, y: 0, z: 20.0 },
    ];
    for (const spec of specs) {
      const root = new THREE.Group(); root.position.set(spec.x, spec.y, spec.z); group.add(root);
      const bodyGroup = new THREE.Group(); root.add(bodyGroup);
      addPart(bodyGroup, new THREE.BoxGeometry(0.9, 0.1, 0.16), mats.wood, 0, 0.05, 0);
      addPart(bodyGroup, new THREE.CylinderGeometry(0.09, 0.11, 1.35, 6), mats.wood, 0, 0.72, 0);
      const torso = addPart(bodyGroup, new THREE.CylinderGeometry(0.34, 0.3, 0.72, 8), mats.dummyWood, 0, 1.05, 0);
      addPart(bodyGroup, new THREE.BoxGeometry(1.02, 0.14, 0.14), mats.wood, 0, 1.32, 0);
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
    spawnPoint, killY, previewAnchor: { x: 0, y: 1.4, z: 41.5 },
  };
}
