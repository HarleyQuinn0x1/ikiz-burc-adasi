import * as THREE from 'three';
import { moveAndCollide } from './physics.js';
import { getKnightAssets } from './knightMesh.js';
import { getTextures, tiledTex } from './textures.js';
import { mergeStaticGroup } from './geoMerge.js';
import { swapStaticWithGlb } from './gltfLoader.js';

const WEAPON_NAMES = ['sword', 'spear', 'bow', 'crossbow'];
const LOOT_SPOTS = [
  [-7.5, 3.4, -28.8], [7.5, 3.4, -28.8], [-7.5, 3.4, 28.8], [7.5, 3.4, 28.8],
  [-6.5, 0, -16], [6.5, 0, -16], [-6.5, 0, 16], [6.5, 0, 16],
  [-19, 0, -21], [19, 0, -21], [-19, 0, 21], [19, 0, 21],
  [-16.5, 0, -6.5], [16.5, 0, 6.5], [1.2, 0, 3.2], [-1.2, 0, -3.2],
];
const HEART_SPOTS = [[-18.2, 0, 0], [18.2, 0, 0]];
const HEART_RESPAWN_SEC = 120, HEART_HEAL = 45;
const SHIELD_SPOT = [0, 0, 0], SHIELD_RESPAWN_SEC = 180, SHIELD_AMOUNT = 50;
const CANNON_SPOTS = [{ id: 0, x: 0, y: 4.95, z: -26.8, baseYaw: Math.PI }, { id: 1, x: 0, y: 4.95, z: 26.8, baseYaw: 0 }];

/** Builds the 101 Wars sunlit fortress island, pooled pickups, hearts, center shield, cannons & 3 dummies. */
export function createArena() {
  const group = new THREE.Group();
  const staticGrp = new THREE.Group();
  const colliders = [], ramps = [], dummies = [], pickups = [], hearts = [], cannons = [];
  const spawnPoint = { x: 0, y: 0, z: 17.5, yaw: 0 };
  const killY = -4.5, solidBridgeMeshes = [], solidBridgeColliders = [];
  let pickupTime = 0, dummiesVisible = true, shieldItem = null;

  const tx = getTextures();
  const M = (color, r = 0.9, m = 0.05, ex = {}) => new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    grass: M(0x74d458, 0.88, 0.02, { map: tiledTex(tx.grass, 8, 5) }), grassDark: M(0x389c36, 0.88), sand: M(0xffd479, 0.92, 0.02, { map: tiledTex(tx.dustSand, 6, 2) }),
    ocean: M(0x0a84c8, 0.22, 0.12, { emissive: 0x053d6b, emissiveIntensity: 0.22 }), foam: M(0x26e2d6, 0.28, 0.05, { emissive: 0x0fa8a0, emissiveIntensity: 0.25, transparent: true, opacity: 0.88 }),
    cliff: M(0xa69172, 0.92, 0.02, { map: tiledTex(tx.stoneBrick, 4, 2) }), moss: M(0x4bc45b, 0.88), stoneTile: M(0xd2cab9, 0.86, 0.04, { map: tiledTex(tx.stoneTile, 4, 4) }),
    stoneTrim: M(0xe8dfc8, 0.82), wallStone: M(0xd6cbb6, 0.88, 0.03, { map: tiledTex(tx.stoneBrick, 4, 2) }), wallCap: M(0xede4cf, 0.8),
    bridge: M(0xe2d7c2, 0.84, 0.04, { map: tiledTex(tx.stoneTile, 2, 6) }), iron: M(0x4f5a68, 0.4, 0.78), roofDark: M(0x3a424d, 0.72, 0.25), steel: M(0xe2ecf7, 0.2, 0.88),
    wood: M(0xc88848, 0.82, 0.04, { map: tiledTex(tx.woodGrain, 3, 2) }), woodPost: M(0x8c562c, 0.86, 0.04, { map: tiledTex(tx.woodGrain, 1, 2) }),
    pine: M(0x1d8a56, 0.82), pineTop: M(0x2eb86b, 0.8), dummyWood: M(0xd99652, 0.84), white: M(0xfff9eb, 0.86),
    blue: M(0x2b6cb0, 0.58, 0.1, { emissive: 0x164178, emissiveIntensity: 0.22 }),
    red: M(0xd93838, 0.58, 0.1, { emissive: 0x7d1414, emissiveIntensity: 0.22 }),
    hpBack: M(0x181c24, 0.92), hpFill: M(0xff3b3b, 0.42, 0, { emissive: 0xb81414, emissiveIntensity: 0.65 }),
    stunGold: M(0xffe047, 0.25, 0.1, { emissive: 0xf5a600, emissiveIntensity: 0.9 }),
    telegraph: M(0xffa024, 0.3, 0.35, { emissive: 0xff5900, emissiveIntensity: 1.05 }),
    flame: M(0xffaa1d, 0.35, 0, { emissive: 0xff6200, emissiveIntensity: 1.5 }),
    goldDisc: M(0xffd447, 0.25, 0.65, { emissive: 0xd98a00, emissiveIntensity: 0.75 }),
    beaconNorm: M(0xffe46b, 0.25, 0, { emissive: 0xffb300, emissiveIntensity: 1.15, transparent: true, opacity: 0.3, depthWrite: false }),
    heartRed: M(0xff2a55, 0.25, 0.15, { emissive: 0xd90429, emissiveIntensity: 0.78 }),
    heartBeam: M(0xff6b8b, 0.25, 0, { emissive: 0xff2a55, emissiveIntensity: 1.0, transparent: true, opacity: 0.26, depthWrite: false }),
    shieldWhite: M(0xf5f8ff, 0.25, 0.35, { emissive: 0xcfe0ff, emissiveIntensity: 0.65 }),
    shieldBeam: M(0xffffff, 0.2, 0, { emissive: 0xdceeff, emissiveIntensity: 1.15, transparent: true, opacity: 0.28, depthWrite: false }),
    cannonIron: M(0x2e3540, 0.38, 0.78),
    hitBox: M(0xff3b3b, 0.2, 0, { emissive: 0xff2200, emissiveIntensity: 1.4, transparent: true, opacity: 0.38, depthWrite: false }),
    cloud: M(0xffffff, 0.95, 0, { emissive: 0xdff4ff, emissiveIntensity: 0.35 }),
  };

  const addBox = (x1, x2, y1, y2, z1, z2, mat, o = {}) => {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minY = Math.min(y1, y2), maxY = Math.max(y1, y2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const m = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), mat);
    m.position.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
    m.castShadow = o.castShadow ?? true; m.receiveShadow = o.receiveShadow ?? true; (o.parent || staticGrp).add(m);
    if (o.collide !== false && !o.parent) colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, material: o.material || 'stone' });
    return m;
  };
  const addCyl = (x, y, z, rT, rB, h, segs, mat, o = {}) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, segs), mat); m.position.set(x, y, z); m.castShadow = o.castShadow ?? true; m.receiveShadow = o.receiveShadow ?? true; (o.parent || staticGrp).add(m); return m; };
  const addCone = (x, y, z, r, h, segs, mat, o = {}) => { const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, segs), mat); m.position.set(x, y, z); m.castShadow = o.castShadow ?? true; m.receiveShadow = o.receiveShadow ?? true; (o.parent || staticGrp).add(m); return m; };
  const addPart = (parent, geo, mat, x, y, z, cast = true, recv = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv; parent.add(m); return m; };

  function addRamp(x1, x2, z1, z2, yLow, yHigh, direction, slabMat, trimMat) {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const width = maxX - minX, run = maxZ - minZ, rise = yHigh - yLow, len = Math.hypot(run, rise), ang = Math.atan2(rise, run), th = 0.4;
    const cx = (minX + maxX) * 0.5, cz = (minZ + maxZ) * 0.5, cy = (yLow + yHigh) * 0.5;
    addPart(staticGrp, new THREE.BoxGeometry(width, th, len), slabMat, cx, cy - th * 0.5 * (run / len), cz + direction * th * 0.5 * (rise / len)).rotation.x = -direction * ang;
    for (let i = 0; i < 4; i++) {
      const t0 = i / 4, t1 = (i + 1) / 4, top = yLow + t0 * rise - 0.08;
      if (top > 0.05) addBox(minX + 0.06, maxX - 0.06, 0, top, direction === -1 ? maxZ - t0 * run : minZ + t0 * run, direction === -1 ? maxZ - t1 * run : minZ + t1 * run, mats.wallStone, { collide: false, castShadow: false });
    }
    for (let i = 0; i < 12; i++) {
      const t = (i + 0.5) / 12, zp = direction === -1 ? maxZ - t * run : minZ + t * run, yp = yLow + t * rise;
      addBox(minX + 0.08, maxX - 0.08, yp - 0.035, yp + 0.015, zp - 0.14, zp + 0.14, trimMat, { collide: false, castShadow: false });
    }
    for (const side of [-1, 1]) addPart(staticGrp, new THREE.BoxGeometry(0.24, 0.28, len), trimMat, cx + side * (width * 0.5 - 0.12), cy + 0.06, cz, false).rotation.x = -direction * ang;
    ramps.push({ minX, maxX, minZ, maxZ, yLow, yHigh, axis: 'z', direction });
  }

  function addBrazier(x, z, y0 = 0) {
    addBox(x - 0.44, x + 0.44, y0, y0 + 1.25, z - 0.44, z + 0.44, mats.wallStone, { collide: y0 === 0 });
    addBox(x - 0.54, x + 0.54, y0 + 1.25, y0 + 1.5, z - 0.54, z + 0.54, mats.wallCap, { collide: false, castShadow: false });
    addCyl(x, y0 + 1.62, z, 0.4, 0.26, 0.22, 6, mats.iron, { castShadow: false });
    addCone(x, y0 + 1.98, z, 0.24, 0.6, 5, mats.flame, { castShadow: false, receiveShadow: false });
  }

  function addBarricade(x1, x2, z1, z2) {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const cz = (minZ + maxZ) * 0.5, w = maxX - minX, h = 1.75;
    colliders.push({ minX, maxX, minY: 0, maxY: h, minZ, maxZ, material: 'wood' });
    const n = Math.max(2, Math.round(w / 1.3) + 1);
    for (let i = 0; i < n; i++) {
      const px = minX + 0.2 + (i / (n - 1)) * (w - 0.4);
      addCyl(px, h * 0.48, cz, 0.14, 0.16, h * 0.96, 6, mats.woodPost);
      addCone(px, h + 0.14, cz, 0.15, 0.34, 6, mats.woodPost, { castShadow: false });
    }
    for (const py of [0.35, 0.85, 1.35]) addBox(minX + 0.04, maxX - 0.04, py - 0.16, py + 0.16, cz - 0.24, cz + 0.24, mats.wood, { collide: false, castShadow: false });
    addPart(staticGrp, new THREE.BoxGeometry(w * 0.65, 0.16, 0.12), mats.woodPost, (minX + maxX) * 0.5, 0.85, cz + 0.28, false).rotation.z = 0.28;
  }

  function buildGeometry() {
    addBox(-95, 95, -5.8, -4.5, -95, 95, mats.ocean, { collide: false, castShadow: false, receiveShadow: false });
    addBox(-30, 30, -4.52, -4.4, -41.5, 41.5, mats.foam, { collide: false, castShadow: false, receiveShadow: false });
    for (const s of [-1, 1]) {
      addBox(-24, 24, -5.0, -0.35, 9 * s, 36 * s, mats.cliff, { castShadow: false });
      addBox(-24, 24, -0.35, 0, 9 * s, 36 * s, mats.grass, { castShadow: false, material: 'grass' });
      addBox(-25.8, 25.8, -4.45, -3.45, 36 * s, 38.4 * s, mats.sand, { collide: false, castShadow: false });
      addBox(-25.8, -24, -4.45, -3.3, 9 * s, 36 * s, mats.sand, { collide: false, castShadow: false });
      addBox(24, 25.8, -4.45, -3.3, 9 * s, 36 * s, mats.sand, { collide: false, castShadow: false });
      addBox(-24.2, 24.2, -5.5, -2.5, 35.6 * s, 36.9 * s, mats.cliff, { collide: false, castShadow: false });
      addBox(-2.6, 2.6, -0.02, 0.02, 9 * s, 26 * s, mats.stoneTile, { collide: false, castShadow: false });
      addBox(-21, 21, -0.02, 0.015, 14.5 * s, 17.2 * s, mats.stoneTile, { collide: false, castShadow: false });
      for (const xs of [-1, 1]) {
        addBox(14.5 * xs, 19.2 * xs, -0.02, 0.015, 9 * s, 14.5 * s, mats.stoneTile, { collide: false, castShadow: false });
        addBox(24 * xs, 25.1 * xs, -5.5, -1.6, 12 * s, 32 * s, mats.cliff, { collide: false, castShadow: false });
      }
    }
    const brMesh = addBox(-2.6, 2.6, -0.8, 0, -9, 9, mats.bridge, { parent: group });
    colliders.push({ minX: -2.6, maxX: 2.6, minY: -0.8, maxY: 0, minZ: -9, maxZ: 9, material: 'stone' });
    solidBridgeMeshes.push(brMesh); solidBridgeColliders.push({ col: colliders[colliders.length - 1], minY: -0.8, maxY: 0 });
    solidBridgeMeshes.push(addBox(-2.7, 2.7, -1.1, -0.8, -9, 9, mats.wallStone, { parent: group, collide: false, castShadow: false }));
    for (const pz of [-6.8, 0, 6.8]) addBox(-2.3, 2.3, -5.5, -0.8, pz - 0.6, pz + 0.6, mats.cliff, { collide: false, castShadow: false });
    for (const xs of [-1, 1]) for (const bz of [-6.5, -2.2, 2.2, 6.5]) {
      const bm = addBox(2.25 * xs, 2.6 * xs, 0, 0.56, bz - 0.25, bz + 0.25, mats.wallCap, { parent: group, castShadow: false });
      const bMinX = Math.min(2.25 * xs, 2.6 * xs), bMaxX = Math.max(2.25 * xs, 2.6 * xs);
      const col = { minX: bMinX, maxX: bMaxX, minY: 0, maxY: 0.56, minZ: bz - 0.25, maxZ: bz + 0.25, material: 'stone' };
      colliders.push(col); solidBridgeMeshes.push(bm); solidBridgeColliders.push({ col, minY: 0, maxY: 0.56 });
    }
    for (const s of [-1, 1]) for (const xs of [-1, 1]) addBrazier(3.5 * xs, 9.9 * s);
    for (const xs of [-1, 1]) {
      addBox(12.5 * xs, 20.5 * xs, -0.55, 0, -9, 9, mats.wood, { material: 'wood', castShadow: false });
      for (let z = -8.0; z <= 8.0; z += 1.6) addBox(12.55 * xs, 20.45 * xs, -0.02, 0.015, z - 0.55, z + 0.55, mats.woodPost, { collide: false, castShadow: false });
      for (const pz of [-6.8, 0, 6.8]) for (const px of [13.1, 19.9]) addCyl(px * xs, -3.0, pz, 0.34, 0.4, 5.2, 6, mats.woodPost, { castShadow: false });
      for (const s of [-1, 1]) addBox(12.5 * xs, 12.95 * xs, 0, 0.9, 5.2 * s, 9 * s, mats.woodPost, { castShadow: false });
      addBarricade(16.5 * xs, 20.5 * xs, -5.2, -4.2); addBarricade(12.8 * xs, 16.0 * xs, -0.5, 0.5); addBarricade(16.5 * xs, 20.5 * xs, 4.2, 5.2);
    }
    for (const [s, tMat] of [[-1, mats.blue], [1, mats.red]]) {
      addBox(-11, 11, 0, 3.4, 26 * s, 35 * s, mats.wallStone);
      addBox(-11.15, 11.15, 3.16, 3.36, 25.92 * s, 35.12 * s, mats.stoneTrim, { collide: false, castShadow: false });
      addBox(-11, 11, 3.4, 4.35, 26 * s, 26.6 * s, mats.wallStone); addBox(-11, 11, 3.4, 4.4, 34.4 * s, 35.0 * s, mats.wallStone);
      for (const mx of [-9.4, -6.2, -3.0, 3.0, 6.2, 9.4]) addBox(mx - 0.8, mx + 0.8, 4.35, 5.1, 25.92 * s, 26.68 * s, mats.wallCap);
      for (const bx of [-8.8, -5.2, 5.2, 8.8]) addBox(bx - 0.45, bx + 0.45, 0, 3.1, 25.4 * s, 26 * s, mats.stoneTrim, { collide: false, castShadow: false });
      addBox(-2.2, 2.2, 3.6, 4.7, 25.4 * s, 26.2 * s, mats.stoneTrim, { collide: false, castShadow: false });
      addBox(-3.6, 3.6, 4.55, 4.90, 25.3 * s, 26.3 * s, mats.roofDark, { collide: false, castShadow: false });
      addBox(-2.2, 2.2, 3.4, 4.95, 25.4 * s, 28.0 * s, mats.wallStone); addBox(-2.3, 2.3, 4.78, 4.91, 25.35 * s, 28.08 * s, mats.stoneTrim, { collide: false, castShadow: false });
      addBox(-2.2, 2.2, 0, 3.6, 25.88 * s, 26.0 * s, mats.iron, { collide: false, castShadow: false });
      for (const gx of [-1.5, -0.75, 0, 0.75, 1.5]) addBox(gx - 0.08, gx + 0.08, 0.1, 3.55, 25.78 * s, 25.88 * s, mats.roofDark, { collide: false, castShadow: false });
      addBox(-1.3, 1.3, 3.7, 4.6, 25.25 * s, 25.42 * s, tMat, { collide: false, castShadow: false });
      addBox(-6.5, 6.5, 3.4, 7.8, 33.4 * s, 35.4 * s, mats.wallStone);
      addBox(-6.7, 6.7, 7.75, 8.35, 33.25 * s, 35.55 * s, mats.wallCap, { collide: false, castShadow: false });
      for (const mx of [-5.2, -2.6, 0, 2.6, 5.2]) addBox(mx - 0.65, mx + 0.65, 8.35, 9.05, 33.25 * s, 33.85 * s, mats.stoneTrim, { collide: false, castShadow: false });
      addBox(-2.5, 2.5, 7.8, 10.4, 33.6 * s, 35.5 * s, mats.wallStone, { collide: false });
      addCone(0, 11.9, 34.55 * s, 3.0, 3.1, 4, tMat, { castShadow: false });
      addBox(-1.6, 1.6, 4.4, 6.8, 33.28 * s, 33.42 * s, tMat, { collide: false, castShadow: false });
      for (const xs of [-1, 1]) {
        addBox(2.2 * xs, 3.4 * xs, 0, 5.4, 25.4 * s, 26.2 * s, mats.wallStone, { collide: false });
        addBrazier(4.0 * xs, 25.1 * s);
        addBox(6.2 * xs, 8.0 * xs, 0.9, 3.1, 25.84 * s, 25.98 * s, tMat, { collide: false, castShadow: false });
        addBox(6.0 * xs, 8.2 * xs, 3.0, 3.2, 25.78 * s, 26.0 * s, mats.iron, { collide: false, castShadow: false });
        addBox(11 * xs, 15 * xs, 0, 3.4, 26 * s, 32 * s, mats.wallStone);
        addBox(14.5 * xs, 15 * xs, 3.4, 4.35, 26 * s, 32 * s, mats.wallStone);
        addBox(11 * xs, 14.5 * xs, 3.4, 4.35, 31.5 * s, 32 * s, mats.wallStone);
        addRamp(11 * xs, 15 * xs, 17 * s, 26 * s, 0, 3.4, s, mats.bridge, mats.wallCap);
        const tx = 11.2 * xs, tz = 33.8 * s;
        colliders.push({ minX: Math.min(9.2 * xs, 13.2 * xs), maxX: Math.max(9.2 * xs, 13.2 * xs), minY: 0, maxY: 11.5, minZ: Math.min(31.8 * s, 35.8 * s), maxZ: Math.max(31.8 * s, 35.8 * s), material: 'stone' });
        addCyl(tx, 4.6, tz, 2.15, 2.35, 9.2, 8, mats.wallStone);
        addCyl(tx, 9.4, tz, 2.55, 2.2, 0.85, 8, mats.stoneTrim, { castShadow: false });
        addCyl(tx, 9.85, tz, 2.65, 2.65, 0.25, 8, mats.roofDark, { castShadow: false });
        addCone(tx, 11.7, tz, 2.85, 4.2, 8, tMat, { castShadow: false });
        addCyl(tx, 14.2, tz, 0.08, 0.14, 1.1, 6, mats.goldDisc, { castShadow: false, receiveShadow: false });
        addBox(tx - 0.18, tx + 0.18, 6.2, 7.6, tz - 2.28 * s, tz - 2.08 * s, mats.roofDark, { collide: false, castShadow: false });
      }
    }
    addBox(24, 30.8, -0.5, -0.15, -18, -14.2, mats.wood, { collide: false, castShadow: false });
    for (const px of [25.2, 28, 30.4]) for (const pz of [-17.7, -14.5]) addCyl(px, -2.5, pz, 0.2, 0.24, 5.2, 6, mats.woodPost, { castShadow: false });
    for (const [x, z, k] of [[-21.8, -33.5, 1.18], [21.8, -33.5, 1.1], [-21.8, 33.5, 1.15], [21.8, 33.5, 1.2], [-21.8, -13.5, 0.96], [21.8, -13.5, 1.02], [-21.8, 13.5, 1.04], [21.8, 13.5, 0.95], [-17.8, -34, 0.94], [17.8, -34, 0.98], [-17.8, 34, 0.95], [17.8, 34, 0.92]]) { addCyl(x, 0.75 * k, z, 0.18 * k, 0.28 * k, 1.5 * k, 6, mats.woodPost); addCone(x, 2.0 * k, z, 1.15 * k, 2.1 * k, 7, mats.pine); addCone(x, 3.2 * k, z, 0.85 * k, 1.8 * k, 7, mats.pineTop, { castShadow: false }); }
    for (const [x, z, r, h] of [[-21, -26, 0.9, 0.95], [21, -26, 0.85, 0.85], [-21, 26, 0.88, 0.9], [21, 26, 0.95, 1.05]]) { addCyl(x, h * 0.45, z, r * 0.68, r, h, 6, mats.cliff, { castShadow: false }); addCyl(x + r * 0.35, h * 0.28, z - r * 0.2, r * 0.45, r * 0.62, h * 0.56, 5, mats.moss, { castShadow: false }); }
    for (const [sx, sz, r, h] of [[-52, -26, 4.8, 12], [54, -22, 5.4, 15], [-48, 38, 4.2, 10], [52, 36, 5, 13], [-18, -62, 5.8, 14], [24, -60, 4.4, 11], [-26, 62, 5.2, 13], [20, 64, 4, 9]]) { addCyl(sx, -5.2 + h * 0.5, sz, r * 0.52, r, h, 7, mats.cliff, { castShadow: false, receiveShadow: false }); addCone(sx, -5.2 + h + 0.9, sz, r * 0.55, 2, 7, mats.grassDark, { castShadow: false, receiveShadow: false }); }
    for (const [cx, cy, cz, sx, sz] of [[-32, 30, -38, 9, 5], [30, 33, -28, 10, 5], [-38, 32, 20, 8, 4.5], [36, 29, 30, 9, 4.5], [0, 35, -52, 11, 5.5], [5, 34, 50, 10, 5]]) { addBox(cx - sx * 0.5, cx + sx * 0.5, cy, cy + 1.5, cz - sz * 0.5, cz + sz * 0.5, mats.cloud, { collide: false, castShadow: false, receiveShadow: false }); addBox(cx - sx * 0.3, cx + sx * 0.3, cy + 1.4, cy + 2.6, cz - sz * 0.35, cz + sz * 0.35, mats.cloud, { collide: false, castShadow: false, receiveShadow: false }); }
    const fallbackGrp = new THREE.Group();
    mergeStaticGroup(staticGrp, fallbackGrp);
    group.add(fallbackGrp);
    swapStaticWithGlb(group, fallbackGrp, '/maps/medieval.glb');
  }

  function buildPickupPool() {
    const { G: sG } = getKnightAssets();
    const pG = {
      disc: new THREE.CylinderGeometry(0.42, 0.48, 0.08, 8), beam: new THREE.BoxGeometry(0.14, 2.6, 0.14),
      spShaft: new THREE.CylinderGeometry(0.03, 0.035, 0.9, 6), spTip: new THREE.ConeGeometry(0.075, 0.22, 6),
      bwGrip: new THREE.BoxGeometry(0.05, 0.56, 0.06), bwLimb: new THREE.BoxGeometry(0.18, 0.05, 0.05), bwStr: new THREE.BoxGeometry(0.015, 0.54, 0.015),
      xbStock: new THREE.BoxGeometry(0.09, 0.08, 0.56), xbProd: new THREE.BoxGeometry(0.56, 0.05, 0.07), xbBolt: new THREE.BoxGeometry(0.03, 0.03, 0.36),
    };
    for (let i = 0; i < LOOT_SPOTS.length; i++) {
      const root = new THREE.Group(); root.visible = false; group.add(root);
      addPart(root, pG.disc, mats.goldDisc, 0, 0.04, 0, false, false);
      addPart(root, pG.beam, mats.beaconNorm, 0, 1.35, 0, false, false);
      const spinGroup = new THREE.Group(); spinGroup.position.set(0, 0.85, 0); root.add(spinGroup);
      const sword = new THREE.Group(); sword.scale.setScalar(0.78); sword.position.y = -0.22;
      addPart(sword, sG.saberGrip, mats.woodPost, 0, -0.105, 0, false, false); addPart(sword, sG.saberPommel, mats.goldDisc, 0, -0.22, 0, false, false);
      addPart(sword, sG.saberGuard, mats.goldDisc, 0, 0, 0, false, false); addPart(sword, sG.saberBlade, mats.steel, 0, 0.015, 0, false, false);
      const spear = new THREE.Group(); addPart(spear, pG.spShaft, mats.wood, 0, -0.05, 0, false, false); addPart(spear, pG.spTip, mats.steel, 0, 0.48, 0, false, false);
      const bow = new THREE.Group(); addPart(bow, pG.bwGrip, mats.wood, -0.08, 0, 0, false, false); addPart(bow, pG.bwLimb, mats.woodPost, 0.02, 0.27, 0, false, false).rotation.z = -0.35; addPart(bow, pG.bwLimb, mats.woodPost, 0.02, -0.27, 0, false, false).rotation.z = 0.35; addPart(bow, pG.bwStr, mats.white, 0.09, 0, 0, false, false);
      const xbow = new THREE.Group(); addPart(xbow, pG.xbStock, mats.wood, 0, 0, 0, false, false); addPart(xbow, pG.xbProd, mats.iron, 0, 0.03, 0.22, false, false); addPart(xbow, pG.xbBolt, mats.steel, 0, 0.06, 0.08, false, false);
      const models = [sword, spear, bow, xbow]; models.forEach((m) => spinGroup.add(m));
      pickups.push({ id: i, slot: 0, x: 0, y: 0, z: 0, active: false, root, spinGroup, models });
    }
  }

  function buildHeartPool() {
    for (let i = 0; i < HEART_SPOTS.length; i++) {
      const [x, y, z] = HEART_SPOTS[i];
      const root = new THREE.Group(); root.position.set(x, y, z); root.visible = false; group.add(root);
      addCyl(0, 0.05, 0, 0.45, 0.52, 0.1, 8, mats.white, { parent: root, castShadow: false });
      addPart(root, new THREE.BoxGeometry(0.14, 2.4, 0.14), mats.heartBeam, 0, 1.25, 0, false, false);
      const spin = new THREE.Group(); spin.position.set(0, 0.92, 0); root.add(spin);
      for (const [hx, hy, hw, hh] of [[0, -0.22, 0.22, 0.2], [0, -0.02, 0.46, 0.24], [0, 0.14, 0.62, 0.22], [-0.16, 0.3, 0.26, 0.18], [0.16, 0.3, 0.26, 0.18]]) addPart(spin, new THREE.BoxGeometry(hw, hh, 0.22), mats.heartRed, hx, hy, 0, false, false);
      hearts.push({ id: `ht_${i}`, x, y, z, active: false, respawnTimer: 0, root, spin });
    }
  }

  function buildShieldPickup() {
    const [x, y, z] = SHIELD_SPOT;
    const root = new THREE.Group(); root.position.set(x, y, z); root.visible = false; group.add(root);
    addCyl(0, 0.055, 0, 0.56, 0.64, 0.11, 8, mats.white, { parent: root, castShadow: false });
    addPart(root, new THREE.BoxGeometry(0.18, 3.0, 0.18), mats.shieldBeam, 0, 1.55, 0, false, false);
    const spin = new THREE.Group(); spin.position.set(0, 1.0, 0); root.add(spin);
    addPart(spin, new THREE.BoxGeometry(0.68, 0.86, 0.09), mats.goldDisc, 0, 0.04, 0, false, false); addPart(spin, new THREE.BoxGeometry(0.56, 0.74, 0.12), mats.shieldWhite, 0, 0.06, 0, false, false);
    addPart(spin, new THREE.BoxGeometry(0.42, 0.18, 0.09), mats.goldDisc, 0, -0.34, 0, false, false); addPart(spin, new THREE.BoxGeometry(0.32, 0.14, 0.12), mats.shieldWhite, 0, -0.3, 0, false, false);
    addPart(spin, new THREE.BoxGeometry(0.1, 0.56, 0.15), mats.goldDisc, 0, 0.02, 0, false, false); addPart(spin, new THREE.BoxGeometry(0.38, 0.1, 0.15), mats.goldDisc, 0, 0.12, 0, false, false);
    shieldItem = { id: 'sh_0', x, y, z, active: false, respawnTimer: 0, root, spin };
  }

  function buildCannons() {
    for (const spec of CANNON_SPOTS) {
      const root = new THREE.Group(); root.position.set(spec.x, spec.y, spec.z); group.add(root);
      const yawGroup = new THREE.Group(); yawGroup.rotation.y = spec.baseYaw; root.add(yawGroup);
      for (const xs of [-0.46, 0.46]) addPart(yawGroup, new THREE.BoxGeometry(0.18, 0.5, 1.28), mats.woodPost, xs, 0.42, 0);
      addPart(yawGroup, new THREE.BoxGeometry(1.18, 0.16, 0.24), mats.wood, 0, 0.22, -0.32); addPart(yawGroup, new THREE.BoxGeometry(1.18, 0.16, 0.24), mats.wood, 0, 0.22, 0.32);
      for (const wz of [-0.32, 0.32]) for (const wx of [-0.62, 0.62]) { addCyl(wx, 0.22, wz, 0.22, 0.22, 0.1, 8, mats.cannonIron, { parent: yawGroup, castShadow: false }).rotation.z = Math.PI * 0.5; addCyl(wx, 0.22, wz, 0.14, 0.14, 0.12, 8, mats.wood, { parent: yawGroup, castShadow: false }).rotation.z = Math.PI * 0.5; }
      const pitchGroup = new THREE.Group(); pitchGroup.position.set(0, 0.72, 0); yawGroup.add(pitchGroup);
      addCyl(0, 0, -0.32, 0.26, 0.17, 1.85, 8, mats.cannonIron, { parent: pitchGroup }).rotation.x = Math.PI * 0.5;
      addCyl(0, 0, -1.22, 0.21, 0.21, 0.12, 8, mats.goldDisc, { parent: pitchGroup, castShadow: false }).rotation.x = Math.PI * 0.5;
      addCyl(0, 0, 0.64, 0.11, 0.13, 0.22, 7, mats.cannonIron, { parent: pitchGroup, castShadow: false }).rotation.x = Math.PI * 0.5;
      colliders.push({ minX: spec.x - 0.95, maxX: spec.x + 0.95, minY: spec.y, maxY: spec.y + 1.15, minZ: spec.z - 0.95, maxZ: spec.z + 0.95, material: 'iron' });
      cannons.push({ id: spec.id, x: spec.x, y: spec.y, z: spec.z, baseYaw: spec.baseYaw, yawGroup, pitchGroup });
    }
  }

  function setPickups(list = []) {
    for (let i = 0; i < pickups.length; i++) {
      const pk = pickups[i], item = list[i]; if (!item || !item.active) { pk.active = false; pk.root.visible = false; continue; }
      pk.id = item.id ?? i; pk.slot = item.slot ?? 0; pk.x = item.x; pk.y = item.y; pk.z = item.z; pk.active = true; pk.root.position.set(pk.x, pk.y, pk.z); pk.root.visible = true;
      for (let m = 0; m < 4; m++) pk.models[m].visible = m === pk.slot;
    }
  }
  function setHearts(list = []) {
    for (let i = 0; i < hearts.length; i++) {
      const h = hearts[i], item = list[i]; if (!item || !item.active) { h.active = false; h.root.visible = false; continue; }
      h.id = item.id ?? `ht_${i}`; h.x = item.x; h.y = item.y; h.z = item.z; h.active = true; h.respawnTimer = 0; h.root.position.set(h.x, h.y, h.z); h.root.visible = true;
    }
  }
  function setShield(item) {
    if (!shieldItem) return; if (!item || !item.active) { shieldItem.active = false; shieldItem.root.visible = false; return; }
    shieldItem.id = item.id ?? 'sh_0'; shieldItem.x = item.x ?? SHIELD_SPOT[0]; shieldItem.y = item.y ?? SHIELD_SPOT[1]; shieldItem.z = item.z ?? SHIELD_SPOT[2];
    shieldItem.active = true; shieldItem.respawnTimer = 0; shieldItem.root.position.set(shieldItem.x, shieldItem.y, shieldItem.z); shieldItem.root.visible = true;
  }
  function spawnSoloPickups() {
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const pool = [1, 2, 3];
    const spots = shuffle(LOOT_SPOTS.slice()), slots = shuffle([1, 1, 1, 2, 2, 2, 3, 3, 3, pool[Math.floor(Math.random() * 3)]]);
    setPickups(slots.map((slot, i) => ({ id: i, slot, x: spots[i][0], y: spots[i][1], z: spots[i][2], active: true })));
  }
  const spawnSoloHearts = () => setHearts(HEART_SPOTS.map(([x, y, z], i) => ({ id: `ht_${i}`, x, y, z, active: true })));
  const spawnSoloShield = () => setShield({ id: 'sh_0', x: SHIELD_SPOT[0], y: SHIELD_SPOT[1], z: SHIELD_SPOT[2], active: true });
  const getNearbyCannon = (pos) => (pos ? cannons.find((c) => Math.hypot(pos.x - c.x, pos.z - c.z) <= 4.2 && Math.abs(pos.y - c.y) <= 2.4) || null : null);
  const aimCannon = (id, yaw, pitch) => { const c = cannons.find((x) => x.id === id); if (c) { c.yawGroup.rotation.y = yaw; c.pitchGroup.rotation.x = pitch; } };

  function collectNearbyPickup(pos, ownedSlots) {
    if (!pos) return null;
    const has = (s) => (ownedSlots instanceof Set ? ownedSlots.has(s) : Array.isArray(ownedSlots) && ownedSlots.includes(s));
    for (let i = 0; i < pickups.length; i++) {
      const pk = pickups[i];
      if (pk.active && !has(pk.slot) && Math.hypot(pos.x - pk.x, pos.z - pk.z) <= 1.85 && Math.abs(pos.y - pk.y) <= 1.6) { pk.active = false; pk.root.visible = false; return { id: pk.id, slot: pk.slot, weapon: WEAPON_NAMES[pk.slot] }; }
    }
    return null;
  }
  function collectNearbyHeart(pos, currentHp) {
    if (!pos || currentHp >= 100) return null;
    for (let i = 0; i < hearts.length; i++) {
      const h = hearts[i];
      if (h.active && Math.hypot(pos.x - h.x, pos.z - h.z) <= 1.85 && Math.abs(pos.y - h.y) <= 1.6) { h.active = false; h.respawnTimer = HEART_RESPAWN_SEC; h.root.visible = false; return { id: h.id, heal: HEART_HEAL }; }
    }
    return null;
  }
  function collectNearbyShield(pos, currentShield) {
    if (!pos || !shieldItem || !shieldItem.active || currentShield >= SHIELD_AMOUNT) return null;
    if (Math.hypot(pos.x - shieldItem.x, pos.z - shieldItem.z) <= 1.85 && Math.abs(pos.y - shieldItem.y) <= 1.6) {
      shieldItem.active = false; shieldItem.respawnTimer = SHIELD_RESPAWN_SEC; shieldItem.root.visible = false;
      return { id: shieldItem.id, amount: SHIELD_AMOUNT };
    }
    return null;
  }
  function updatePickups(dt) {
    pickupTime += dt;
    for (let i = 0; i < pickups.length; i++) { const pk = pickups[i]; if (pk.active) { pk.spinGroup.rotation.y = pickupTime * 1.9 + i * 0.7; pk.spinGroup.position.y = 0.85 + Math.sin(pickupTime * 3 + i) * 0.12; } }
    for (let i = 0; i < hearts.length; i++) { const h = hearts[i]; if (!h.active) { if (h.respawnTimer > 0 && (h.respawnTimer -= dt) <= 0) { h.active = true; h.root.visible = true; } continue; } h.spin.rotation.y = pickupTime * 2.2 + i; h.spin.position.y = 0.92 + Math.sin(pickupTime * 3.4 + i) * 0.14; }
    if (shieldItem) { if (!shieldItem.active) { if (shieldItem.respawnTimer > 0 && (shieldItem.respawnTimer -= dt) <= 0) { shieldItem.active = true; shieldItem.root.visible = true; } } else { shieldItem.spin.rotation.y = pickupTime * 1.75; shieldItem.spin.position.y = 1.0 + Math.sin(pickupTime * 2.8) * 0.14; } }
  }

  function buildTrainingDummies() {
    for (const spec of [{ id: 0, x: 0, z: 5.2, canSwing: true }, { id: 1, x: -1.1, z: -2.5, canSwing: false }, { id: 2, x: 1.1, z: -6.8, canSwing: false }]) {
      const root = new THREE.Group(); root.position.set(spec.x, 0, spec.z); group.add(root);
      const bodyGroup = new THREE.Group(); root.add(bodyGroup);
      addPart(bodyGroup, new THREE.BoxGeometry(0.9, 0.1, 0.16), mats.woodPost, 0, 0.05, 0); addPart(bodyGroup, new THREE.BoxGeometry(0.16, 0.1, 0.9), mats.woodPost, 0, 0.05, 0);
      addCyl(0, 0.72, 0, 0.09, 0.11, 1.35, 6, mats.woodPost, { parent: bodyGroup });
      const torso = addCyl(0, 1.05, 0, 0.34, 0.3, 0.72, 8, mats.dummyWood, { parent: bodyGroup });
      addPart(bodyGroup, new THREE.BoxGeometry(1.08, 0.15, 0.15), mats.woodPost, 0, 1.32, 0);
      addPart(bodyGroup, new THREE.BoxGeometry(0.46, 0.46, 0.06), mats.white, 0, 1.08, 0.33, false); addPart(bodyGroup, new THREE.BoxGeometry(0.24, 0.24, 0.08), mats.red, 0, 1.08, 0.34, false);
      addCyl(0, 1.62, 0, 0.21, 0.22, 0.36, 7, mats.dummyWood, { parent: bodyGroup }); addCone(0, 1.9, 0, 0.26, 0.26, 7, spec.canSwing ? mats.red : mats.blue, { parent: bodyGroup });
      const hitBox = addPart(root, new THREE.BoxGeometry(0.96, 1.95, 0.96), mats.hitBox, 0, 0.98, 0, false, false); hitBox.visible = false;
      let swordPivot = null, bladeMesh = null;
      if (spec.canSwing) {
        swordPivot = new THREE.Group(); swordPivot.position.set(0.48, 1.32, 0.05); bodyGroup.add(swordPivot);
        addPart(swordPivot, new THREE.BoxGeometry(0.12, 0.12, 0.45), mats.wood, 0, 0, 0.2); addPart(swordPivot, new THREE.BoxGeometry(0.32, 0.06, 0.07), mats.iron, 0, 0, 0.46); bladeMesh = addPart(swordPivot, new THREE.BoxGeometry(0.05, 0.08, 1.15), mats.steel, 0, 0, 1.04);
      }
      const hpGroup = new THREE.Group(); hpGroup.position.set(0, 2.32, 0); root.add(hpGroup);
      addPart(hpGroup, new THREE.BoxGeometry(1.12, 0.14, 0.04), mats.hpBack, 0, 0, 0, false, false);
      const hpFill = addPart(hpGroup, new THREE.BoxGeometry(1.04, 0.09, 0.05), mats.hpFill, 0, 0, 0.01, false, false);
      const stunBar = addPart(hpGroup, new THREE.BoxGeometry(0.92, 0.07, 0.05), mats.stunGold, 0, 0.14, 0.01, false, false); stunBar.visible = false;
      dummies.push({ id: spec.id, group: root, bodyGroup, torso, hitBox, swordPivot, bladeMesh, hpGroup, hpFill, stunBar, spawnPos: { x: spec.x, y: 0, z: spec.z }, position: { x: spec.x, y: 0, z: spec.z }, velocity: { x: 0, y: 0, z: 0 }, onGround: true, health: 100, maxHealth: 100, alive: true, respawnTimer: 0, stunTimer: 0, hitFlash: 0, wobble: 0, canSwing: spec.canSwing, swingCycle: 0, swingDidHit: false, telegraphed: false });
    }
  }

  function damageDummy(dummy, amount, knockbackVec) {
    if (!dummy || !dummy.alive) return false;
    dummy.health = Math.max(0, dummy.health - amount); dummy.hitFlash = 0.22; dummy.wobble = 0.35;
    if (knockbackVec) { dummy.velocity.x += knockbackVec.x || 0; dummy.velocity.y += knockbackVec.y || 0; dummy.velocity.z += knockbackVec.z || 0; if (knockbackVec.y > 0.1) dummy.onGround = false; }
    const r = dummy.health / dummy.maxHealth; dummy.hpFill.scale.x = Math.max(0.001, r); dummy.hpFill.position.x = -(1 - r) * 0.52;
    if (dummy.health <= 0) { dummy.alive = false; dummy.group.visible = false; dummy.respawnTimer = 2.5; return true; }
    return false;
  }

  const setDummiesVisible = (v) => { dummiesVisible = v; dummies.forEach((d) => { d.group.visible = v && d.alive; }); };
  const world = { colliders, ramps, killY };
  function updateDummies(dt, camera, player, weapons, audio) {
    if (!dummiesVisible) return;
    for (const d of dummies) {
      if (!d.alive) {
        if ((d.respawnTimer -= dt) <= 0) {
          d.alive = true; d.health = d.maxHealth; d.stunTimer = 0; d.swingCycle = 0; d.swingDidHit = false; d.telegraphed = false;
          Object.assign(d.position, d.spawnPos); d.velocity.x = d.velocity.y = d.velocity.z = 0; d.onGround = true;
          d.hpFill.scale.x = 1; d.hpFill.position.x = 0; d.stunBar.visible = false; d.hitBox.visible = false;
          d.group.position.set(d.position.x, d.position.y, d.position.z); d.group.visible = true;
        }
        continue;
      }
      if (d.onGround) { const k = Math.max(0, 1 - 10 * dt); d.velocity.x *= k; d.velocity.z *= k; }
      if (Math.hypot(d.velocity.x, d.velocity.z) > 0.02 || !d.onGround || Math.abs(d.velocity.y) > 0.02) {
        if (moveAndCollide(d, d.velocity.x * dt, d.velocity.z * dt, dt, world).fellInPit) { d.alive = false; d.group.visible = false; d.respawnTimer = 2.5; continue; }
      }
      d.group.position.set(d.position.x, d.position.y, d.position.z); d.hitFlash = Math.max(0, d.hitFlash - dt); d.wobble = Math.max(0, d.wobble - dt * 1.4);
      d.torso.material = d.hitFlash > 0 ? mats.white : mats.dummyWood; d.hitBox.visible = d.hitFlash > 0;
      d.bodyGroup.rotation.x = d.stunTimer > 0 ? -0.26 : Math.sin(d.wobble * 28) * d.wobble * 0.45; d.stunBar.visible = d.stunTimer > 0; if (camera) d.hpGroup.lookAt(camera.position);
      if (!d.canSwing) continue;
      if (d.stunTimer > 0) { d.stunTimer = Math.max(0, d.stunTimer - dt); d.bladeMesh.material = mats.steel; d.swordPivot.rotation.set(-0.65, -0.5, 0); continue; }
      d.swingCycle = (d.swingCycle + dt) % 2.4;
      if (d.swingCycle < 1.25) { d.swingDidHit = false; d.telegraphed = false; d.bladeMesh.material = mats.steel; d.swordPivot.rotation.set(0.15, 0.2, 0); }
      else if (d.swingCycle < 1.85) {
        if (!d.telegraphed && d.swingCycle >= 1.65) { d.telegraphed = true; audio?.playDummyTelegraph(); }
        const k = (d.swingCycle - 1.25) / 0.6; d.bladeMesh.material = mats.telegraph; d.swordPivot.rotation.set(-0.85 * k, -1.15 * k, 0);
      } else if (d.swingCycle < 2.05) {
        const k = (d.swingCycle - 1.85) / 0.2; d.bladeMesh.material = mats.telegraph; d.swordPivot.rotation.set(-0.85 + 1.05 * k, -1.15 + 2.35 * k, 0);
        const pp = player?.state?.position;
        if (!d.swingDidHit && pp && Math.hypot(pp.x - d.position.x, pp.z - d.position.z) <= 3.1 && Math.abs(pp.y - d.position.y) <= 1.8) {
          if (weapons?.isParrying()) { d.swingDidHit = true; d.stunTimer = 0.6; d.wobble = 0.5; weapons.onParrySuccess({ x: (pp.x + d.position.x) * 0.5, y: pp.y + 1.35, z: (pp.z + d.position.z) * 0.5 }); }
          else if (d.swingCycle >= 1.94) { d.swingDidHit = true; player.takeDamage(12); player.addShake(0.28, 0.18); audio?.playDamageTaken?.(); }
        }
      } else { const k = (d.swingCycle - 2.05) / 0.35; d.bladeMesh.material = mats.steel; d.swordPivot.rotation.set(0.2 - 0.05 * k, 1.2 - k, 0); }
    }
  }

  const setSolidBridgeEnabled = (en) => { solidBridgeMeshes.forEach((m) => { m.visible = Boolean(en); }); solidBridgeColliders.forEach((e) => { e.col.minY = en ? e.minY : -999; e.col.maxY = en ? e.maxY : -998; }); };
  buildGeometry(); buildPickupPool(); buildHeartPool(); buildShieldPickup(); buildCannons(); buildTrainingDummies();
  return {
    group, colliders, ramps, dummies, damageDummy, updateDummies, setSolidBridgeEnabled,
    setDummiesVisible, isDummiesVisible: () => dummiesVisible,
    setPickups, spawnSoloPickups, collectNearbyPickup, setHearts, spawnSoloHearts, collectNearbyHeart,
    setShield, spawnSoloShield, collectNearbyShield, updatePickups, getNearbyCannon, aimCannon,
    spawnPoint, killY,
  };
}
