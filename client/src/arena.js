import * as THREE from 'three';
import { moveAndCollide } from './physics.js';

const WEAPON_NAMES = ['sword', 'spear', 'bow', 'crossbow'];
const LOOT_SPOTS = [
  [-6, 3.2, -22.5], [6, 3.2, -22.5], [-6, 3.2, 22.5], [6, 3.2, 22.5],
  [-6, 0, -13], [6, 0, -13], [-6, 0, 13], [6, 0, 13],
  [-16.5, 0, -17], [16.5, 0, -17], [-16.5, 0, 17], [16.5, 0, 17],
  [-15, 0, -4.5], [15, 0, 4.5], [1.1, 0, 1.5], [-1.1, 0, -4.2],
];

/** Builds the sunlit low-poly fortress island "İkiz Burç Adası" + pooled pickups + 3 dummies. */
export function createArena() {
  const group = new THREE.Group();
  const colliders = [], ramps = [], dummies = [], pickups = [];
  const spawnPoint = { x: 0, y: 0, z: 14.5, yaw: 0 };
  const killY = -4.5;
  let pickupTime = 0, dummiesVisible = true;

  const M = (color, r = 0.9, m = 0.05, ex = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    grass: M(0x56c440, 0.86), grassDark: M(0x389c36, 0.88), sand: M(0xffd479, 0.9),
    ocean: M(0x0a84c8, 0.22, 0.12, { emissive: 0x053d6b, emissiveIntensity: 0.22 }),
    foam: M(0x26e2d6, 0.28, 0.05, { emissive: 0x0fa8a0, emissiveIntensity: 0.25, transparent: true, opacity: 0.88 }),
    cliff: M(0x9b8568, 0.92), moss: M(0x4bc45b, 0.88), stoneTile: M(0xb8afa0, 0.88),
    stoneTrim: M(0xe8dfc8, 0.82), wallStone: M(0xc9beaa, 0.86), wallCap: M(0xede4cf, 0.8),
    bridge: M(0xd2c7b2, 0.84), iron: M(0x4f5a68, 0.42, 0.72), steel: M(0xe2ecf7, 0.2, 0.88),
    wood: M(0xc47a38, 0.86), woodPost: M(0x7d451c, 0.9), pine: M(0x1d8a56, 0.82), pineTop: M(0x2eb86b, 0.8),
    dummyWood: M(0xd99652, 0.84), white: M(0xfff9eb, 0.86),
    blue: M(0x2b6cb0, 0.58, 0.1, { emissive: 0x164178, emissiveIntensity: 0.22 }),
    red: M(0xd93838, 0.58, 0.1, { emissive: 0x7d1414, emissiveIntensity: 0.22 }),
    hpBack: M(0x181c24, 0.92), hpFill: M(0xff3b3b, 0.42, 0, { emissive: 0xb81414, emissiveIntensity: 0.65 }),
    stunGold: M(0xffe047, 0.25, 0.1, { emissive: 0xf5a600, emissiveIntensity: 0.9 }),
    telegraph: M(0xffa024, 0.3, 0.35, { emissive: 0xff5900, emissiveIntensity: 1.05 }),
    flame: M(0xffaa1d, 0.35, 0, { emissive: 0xff6200, emissiveIntensity: 1.5 }),
    goldDisc: M(0xffd447, 0.25, 0.65, { emissive: 0xd98a00, emissiveIntensity: 0.75 }),
    beaconNorm: M(0xffe46b, 0.25, 0, { emissive: 0xffb300, emissiveIntensity: 1.15, transparent: true, opacity: 0.3, depthWrite: false }),
    cloud: M(0xffffff, 0.95, 0, { emissive: 0xdff4ff, emissiveIntensity: 0.35 }),
  };

  const addBox = (x1, x2, y1, y2, z1, z2, mat, o = {}) => {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    const minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), mat);
    mesh.position.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
    mesh.castShadow = o.castShadow ?? true; mesh.receiveShadow = o.receiveShadow ?? true;
    (o.parent || group).add(mesh);
    if (o.collide !== false && !o.parent) colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, material: o.material || 'stone' });
    return mesh;
  };
  const addCyl = (x, y, z, rT, rB, h, segs, mat, o = {}) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rT, rB, h, segs), mat);
    m.position.set(x, y, z); m.castShadow = o.castShadow ?? true; m.receiveShadow = o.receiveShadow ?? true;
    (o.parent || group).add(m); return m;
  };
  const addCone = (x, y, z, r, h, segs, mat, o = {}) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, segs), mat);
    m.position.set(x, y, z); m.castShadow = o.castShadow ?? true; m.receiveShadow = o.receiveShadow ?? true;
    (o.parent || group).add(m); return m;
  };
  const addPart = (parent, geo, mat, x, y, z, cast = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m;
  };

  function addRamp(x1, x2, z1, z2, yLow, yHigh, direction, slabMat, trimMat) {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const width = maxX - minX, run = maxZ - minZ, rise = yHigh - yLow;
    const len = Math.hypot(run, rise), ang = Math.atan2(rise, run), th = 0.4;
    const cx = (minX + maxX) * 0.5, cz = (minZ + maxZ) * 0.5, cy = (yLow + yHigh) * 0.5;
    const slab = addPart(group, new THREE.BoxGeometry(width, th, len), slabMat, cx, cy - th * 0.5 * (run / len), cz + direction * th * 0.5 * (rise / len));
    slab.rotation.x = -direction * ang;
    for (let i = 0; i < 4; i++) {
      const t0 = i / 4, t1 = (i + 1) / 4, top = yLow + t0 * rise - 0.08;
      if (top > 0.05) addBox(minX + 0.06, maxX - 0.06, 0, top, direction === -1 ? maxZ - t0 * run : minZ + t0 * run, direction === -1 ? maxZ - t1 * run : minZ + t1 * run, mats.wallStone, { collide: false });
    }
    for (let i = 0; i < 12; i++) {
      const t = (i + 0.5) / 12, zp = direction === -1 ? maxZ - t * run : minZ + t * run, yp = yLow + t * rise;
      addBox(minX + 0.08, maxX - 0.08, yp - 0.035, yp + 0.015, zp - 0.14, zp + 0.14, trimMat, { collide: false, castShadow: false });
    }
    for (const side of [-1, 1]) {
      const curb = addPart(group, new THREE.BoxGeometry(0.24, 0.28, len), trimMat, cx + side * (width * 0.5 - 0.12), cy + 0.06, cz);
      curb.rotation.x = -direction * ang;
    }
    ramps.push({ minX, maxX, minZ, maxZ, yLow, yHigh, axis: 'z', direction });
  }

  function addBrazier(x, z) {
    addBox(x - 0.45, x + 0.45, 0, 1.35, z - 0.45, z + 0.45, mats.wallStone);
    addBox(x - 0.56, x + 0.56, 1.35, 1.6, z - 0.56, z + 0.56, mats.wallCap);
    addCyl(x, 1.72, z, 0.42, 0.28, 0.24, 6, mats.iron);
    addCone(x, 2.08, z, 0.26, 0.62, 5, mats.flame, { castShadow: false, receiveShadow: false });
  }

  function addBarricade(x1, x2, z1, z2) {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const cz = (minZ + maxZ) * 0.5, w = maxX - minX, h = 1.75;
    colliders.push({ minX, maxX, minY: 0, maxY: h, minZ, maxZ, material: 'wood' });
    const n = Math.max(2, Math.round(w / 1.3) + 1);
    for (let i = 0; i < n; i++) {
      const px = minX + 0.2 + (i / (n - 1)) * (w - 0.4);
      addCyl(px, h * 0.48, cz, 0.14, 0.16, h * 0.96, 6, mats.woodPost);
      addCone(px, h + 0.14, cz, 0.15, 0.34, 6, mats.woodPost);
    }
    for (const py of [0.35, 0.85, 1.35]) addBox(minX + 0.04, maxX - 0.04, py - 0.16, py + 0.16, cz - 0.24, cz + 0.24, mats.wood, { collide: false });
    addPart(group, new THREE.BoxGeometry(w * 0.65, 0.16, 0.12), mats.woodPost, (minX + maxX) * 0.5, 0.85, cz + 0.28).rotation.z = 0.28;
  }

  function buildGeometry() {
    // Ocean (Y = -4.5) & shallow turquoise coastal shelf (Y = -4.4)
    addBox(-80, 80, -5.8, -4.5, -80, 80, mats.ocean, { collide: false, castShadow: false });
    addBox(-27.5, 27.5, -4.52, -4.4, -33.5, 33.5, mats.foam, { collide: false, castShadow: false });

    // North & South grassy plateaus (cliff slab down to Y = -5.0), sandy rims & stone paths
    for (const s of [-1, 1]) {
      addBox(-22, 22, -5.0, -0.35, 7 * s, 28 * s, mats.cliff, { castShadow: false });
      addBox(-22, 22, -0.35, 0, 7 * s, 28 * s, mats.grass, { castShadow: false });
      addBox(-23.6, 23.6, -4.45, -3.45, 28 * s, 30.2 * s, mats.sand, { collide: false, castShadow: false });
      addBox(-23.6, -22, -4.45, -3.3, 7 * s, 28 * s, mats.sand, { collide: false, castShadow: false });
      addBox(22, 23.6, -4.45, -3.3, 7 * s, 28 * s, mats.sand, { collide: false, castShadow: false });
      addBox(-22.2, 22.2, -5.5, -2.5, 27.6 * s, 28.9 * s, mats.cliff, { collide: false, castShadow: false });
      addBox(-2.2, 2.2, -0.02, 0.02, 7 * s, 20 * s, mats.stoneTile, { collide: false, castShadow: false });
      addBox(-19.5, 19.5, -0.02, 0.015, 11.2 * s, 14.0 * s, mats.stoneTile, { collide: false, castShadow: false });
      for (const xs of [-1, 1]) {
        addBox(14 * xs, 18.5 * xs, -0.02, 0.015, 7 * s, 14 * s, mats.stoneTile, { collide: false, castShadow: false });
        addBox(22 * xs, 23.1 * xs, -5.5, -1.6, 10 * s, 24 * s, mats.cliff, { collide: false, castShadow: false });
      }
    }

    // Central stone bridge (X ∈ [-2.4, 2.4], Z ∈ [-7, 7], Y = 0)
    addBox(-2.4, 2.4, -0.8, 0, -7, 7, mats.bridge);
    addBox(-2.5, 2.5, -1.1, -0.8, -7, 7, mats.wallStone, { collide: false });
    for (const pz of [-5.5, 0, 5.5]) addBox(-2.1, 2.1, -5.5, -0.8, pz - 0.55, pz + 0.55, mats.cliff, { collide: false });
    for (const xs of [-1, 1]) for (const bz of [-5, 0, 5]) addBox(2.1 * xs, 2.4 * xs, 0, 0.55, bz - 0.25, bz + 0.25, mats.wallCap);
    for (const s of [-1, 1]) for (const xs of [-1, 1]) addBrazier(3.2 * xs, 7.9 * s);

    // West & East wooden plank causeways (X ∈ ±[12, 20], Z ∈ [-7, 7]) leaving open ocean coves
    for (const xs of [-1, 1]) {
      addBox(12 * xs, 20 * xs, -0.55, 0, -7, 7, mats.wood, { material: 'wood', castShadow: false });
      for (let z = -6.2; z <= 6.2; z += 1.55) addBox(12.05 * xs, 19.95 * xs, -0.02, 0.015, z - 0.55, z + 0.55, mats.woodPost, { collide: false, castShadow: false });
      for (const pz of [-5.2, 0, 5.2]) for (const px of [12.5, 19.5]) addCyl(px * xs, -3.0, pz, 0.34, 0.4, 5.2, 6, mats.woodPost);
      for (const s of [-1, 1]) addBox(12 * xs, 12.45 * xs, 0, 0.9, 3.6 * s, 7 * s, mats.woodPost);
      addBarricade(16.2 * xs, 20 * xs, -3.2, -2.2);
      addBarricade(12.3 * xs, 15.5 * xs, -0.5, 0.5);
      addBarricade(16.2 * xs, 20 * xs, 2.2, 3.2);
    }

    // Twin Bastions: North Blue (s = -1), South Red (s = +1)
    for (const [s, tMat] of [[-1, mats.blue], [1, mats.red]]) {
      addBox(-9, 9, 0, 3.2, 20 * s, 28 * s, mats.wallStone);
      addBox(-9.1, 9.1, 3.05, 3.2, 19.95 * s, 28.05 * s, mats.stoneTrim, { collide: false });
      addBox(-9, 9, 3.2, 4.1, 20 * s, 20.6 * s, mats.wallStone);
      addBox(-9, 9, 3.2, 4.1, 27.4 * s, 28 * s, mats.wallStone);
      for (const mx of [-7.2, -2.4, 2.4, 7.2]) addBox(mx - 0.8, mx + 0.8, 4.1, 4.85, 19.95 * s, 20.65 * s, mats.wallCap);
      addBox(-1.6, 1.6, 1.0, 2.9, 19.86 * s, 20.0 * s, tMat, { collide: false });
      for (const xs of [-1, 1]) {
        addBox(8.4 * xs, 9 * xs, 3.2, 4.1, 26 * s, 28 * s, mats.wallStone);
        addBox(9 * xs, 13 * xs, 0, 3.2, 20 * s, 26 * s, mats.wallStone);
        addBox(12.5 * xs, 13 * xs, 3.2, 4.1, 20 * s, 26 * s, mats.wallStone);
        addBox(9 * xs, 13 * xs, 3.2, 4.1, 25.5 * s, 26 * s, mats.wallStone);
        addRamp(9 * xs, 13 * xs, 12 * s, 20 * s, 0, 3.2, s, mats.bridge, mats.wallCap);
        addBox(4.8 * xs, 6.6 * xs, 0.8, 3.0, 19.84 * s, 19.98 * s, tMat, { collide: false });
        addBox(4.6 * xs, 6.8 * xs, 2.92, 3.1, 19.8 * s, 20.0 * s, mats.iron, { collide: false });
        const fx = 8.4 * xs, fz = 27.3 * s;
        addCyl(fx, 6.2, fz, 0.08, 0.1, 6.0, 6, mats.iron);
        addBox(fx - 1.1 * xs, fx, 7.9, 9.0, fz - 0.06, fz + 0.06, tMat, { collide: false });
      }
    }

    // Coastal wooden pier, pine trees, mossy boulders & 8 distant rocky sea stacks
    addBox(22, 28.5, -0.5, -0.15, -16, -12.5, mats.wood, { collide: false, castShadow: false });
    for (const px of [23.2, 26.0, 28.2]) for (const pz of [-15.7, -12.8]) addCyl(px, -2.5, pz, 0.2, 0.24, 5.2, 6, mats.woodPost, { castShadow: false });
    for (const [x, z, k] of [
      [-20.3, -26, 1.15], [20.3, -26, 1.05], [-20.3, 26, 1.1], [20.3, 26, 1.2],
      [-20.4, -11.2, 0.95], [20.4, -11.2, 1], [-20.4, 11.2, 1.05], [20.4, 11.2, 0.95],
      [-16.4, -26.2, 0.9], [16.4, -26.2, 0.95], [-16.4, 26.2, 0.92], [16.4, 26.2, 0.9],
    ]) {
      addCyl(x, 0.75 * k, z, 0.18 * k, 0.28 * k, 1.5 * k, 6, mats.woodPost);
      addCone(x, 2.0 * k, z, 1.15 * k, 2.1 * k, 7, mats.pine);
      addCone(x, 3.2 * k, z, 0.85 * k, 1.8 * k, 7, mats.pineTop);
    }
    for (const [x, z, r, h] of [
      [-19.6, -24, 0.85, 0.9], [19.6, -24, 0.8, 0.8], [-19.6, 24, 0.82, 0.85],
      [19.6, 24, 0.9, 1], [-15, -26.5, 0.7, 0.7], [15, 26.5, 0.75, 0.75],
    ]) {
      addCyl(x, h * 0.45, z, r * 0.68, r, h, 6, mats.cliff, { castShadow: false });
      addCyl(x + r * 0.35, h * 0.28, z - r * 0.2, r * 0.45, r * 0.62, h * 0.56, 5, mats.moss, { castShadow: false });
    }
    for (const [sx, sz, r, h] of [
      [-46, -22, 4.5, 11], [48, -18, 5.2, 14], [-42, 34, 4, 9], [45, 32, 4.8, 12],
      [-16, -54, 5.5, 13], [22, -52, 4.2, 10], [-24, 54, 5, 12], [18, 56, 3.8, 8],
    ]) {
      addCyl(sx, -5.2 + h * 0.5, sz, r * 0.52, r, h, 7, mats.cliff, { castShadow: false });
      addCone(sx, -5.2 + h + 0.9, sz, r * 0.55, 2, 7, mats.grassDark, { castShadow: false });
    }
    for (const [cx, cy, cz, sx, sz] of [
      [-28, 28, -32, 8, 4.5], [26, 31, -24, 9.5, 5], [-34, 30, 18, 7.5, 4],
      [32, 27, 26, 8.5, 4.5], [0, 33, -44, 10, 5], [4, 32, 42, 9, 4.5],
    ]) {
      addBox(cx - sx * 0.5, cx + sx * 0.5, cy, cy + 1.5, cz - sz * 0.5, cz + sz * 0.5, mats.cloud, { collide: false, castShadow: false, receiveShadow: false });
      addBox(cx - sx * 0.3, cx + sx * 0.3, cy + 1.4, cy + 2.6, cz - sz * 0.35, cz + sz * 0.35, mats.cloud, { collide: false, castShadow: false, receiveShadow: false });
    }
  }

  function buildPickupPool() {
    for (let i = 0; i < LOOT_SPOTS.length; i++) {
      const root = new THREE.Group();
      root.visible = false; group.add(root);
      addCyl(0, 0.04, 0, 0.42, 0.48, 0.08, 8, mats.goldDisc, { parent: root, castShadow: false });
      const beacon = addPart(root, new THREE.BoxGeometry(0.14, 2.6, 0.14), mats.beaconNorm, 0, 1.35, 0, false);
      const spinGroup = new THREE.Group();
      spinGroup.position.set(0, 0.85, 0); root.add(spinGroup);

      const sword = new THREE.Group();
      addPart(sword, new THREE.BoxGeometry(0.06, 0.24, 0.06), mats.woodPost, 0, -0.26, 0, false);
      addPart(sword, new THREE.BoxGeometry(0.26, 0.05, 0.07), mats.iron, 0, -0.12, 0, false);
      addPart(sword, new THREE.BoxGeometry(0.07, 0.62, 0.03), mats.steel, 0, 0.21, 0, false);
      const spear = new THREE.Group();
      addCyl(0, -0.05, 0, 0.03, 0.035, 0.9, 6, mats.wood, { parent: spear, castShadow: false });
      addCone(0, 0.48, 0, 0.075, 0.22, 6, mats.steel, { parent: spear, castShadow: false });
      const bow = new THREE.Group();
      addPart(bow, new THREE.BoxGeometry(0.05, 0.56, 0.06), mats.wood, -0.08, 0, 0, false);
      addPart(bow, new THREE.BoxGeometry(0.18, 0.05, 0.05), mats.woodPost, 0.02, 0.27, 0, false).rotation.z = -0.35;
      addPart(bow, new THREE.BoxGeometry(0.18, 0.05, 0.05), mats.woodPost, 0.02, -0.27, 0, false).rotation.z = 0.35;
      addPart(bow, new THREE.BoxGeometry(0.015, 0.54, 0.015), mats.white, 0.09, 0, 0, false);
      const xbow = new THREE.Group();
      addPart(xbow, new THREE.BoxGeometry(0.09, 0.08, 0.56), mats.wood, 0, 0, 0, false);
      addPart(xbow, new THREE.BoxGeometry(0.56, 0.05, 0.07), mats.iron, 0, 0.03, 0.22, false);
      addPart(xbow, new THREE.BoxGeometry(0.03, 0.03, 0.36), mats.steel, 0, 0.06, 0.08, false);
      const models = [sword, spear, bow, xbow];
      models.forEach((m) => spinGroup.add(m));
      pickups.push({ id: i, slot: 0, x: 0, y: 0, z: 0, active: false, root, beacon, spinGroup, models });
    }
  }

  function setPickups(list = []) {
    for (let i = 0; i < pickups.length; i++) {
      const pk = pickups[i], item = list[i];
      if (!item || !item.active) { pk.active = false; pk.root.visible = false; continue; }
      pk.id = item.id ?? i; pk.slot = item.slot ?? 0; pk.x = item.x; pk.y = item.y; pk.z = item.z;
      pk.active = true; pk.root.position.set(pk.x, pk.y, pk.z); pk.root.visible = true;
      for (let m = 0; m < 4; m++) pk.models[m].visible = m === pk.slot;
    }
  }

  function spawnSoloPickups() {
    const shuffle = (arr) => { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; } return arr; };
    const spots = shuffle(LOOT_SPOTS.slice());
    const slots = shuffle([0, 0, 1, 1, 2, 2, 3, 3, Math.floor(Math.random() * 4), Math.floor(Math.random() * 4)]);
    const list = slots.map((slot, i) => ({ id: i, slot, x: spots[i][0], y: spots[i][1], z: spots[i][2], active: true }));
    setPickups(list);
    return list;
  }

  function collectNearbyPickup(pos, ownedSlots) {
    if (!pos) return null;
    const has = (s) => (ownedSlots instanceof Set ? ownedSlots.has(s) : Array.isArray(ownedSlots) && ownedSlots.includes(s));
    for (let i = 0; i < pickups.length; i++) {
      const pk = pickups[i];
      if (!pk.active || has(pk.slot)) continue;
      if (Math.hypot(pos.x - pk.x, pos.z - pk.z) <= 1.85 && Math.abs(pos.y - pk.y) <= 1.6) {
        pk.active = false; pk.root.visible = false;
        return { id: pk.id, slot: pk.slot, weapon: WEAPON_NAMES[pk.slot] };
      }
    }
    return null;
  }

  function updatePickups(dt) {
    pickupTime += dt;
    for (let i = 0; i < pickups.length; i++) {
      const pk = pickups[i];
      if (!pk.active) continue;
      pk.spinGroup.rotation.y = pickupTime * 1.9 + i * 0.7;
      pk.spinGroup.position.y = 0.85 + Math.sin(pickupTime * 3 + i) * 0.12;
    }
  }

  function buildTrainingDummies() {
    for (const spec of [{ id: 0, x: 0, z: 3.8, canSwing: true }, { id: 1, x: -1.05, z: -2.2, canSwing: false }, { id: 2, x: 1.05, z: -5.8, canSwing: false }]) {
      const root = new THREE.Group(); root.position.set(spec.x, 0, spec.z); group.add(root);
      const bodyGroup = new THREE.Group(); root.add(bodyGroup);
      addPart(bodyGroup, new THREE.BoxGeometry(0.9, 0.1, 0.16), mats.woodPost, 0, 0.05, 0);
      addPart(bodyGroup, new THREE.BoxGeometry(0.16, 0.1, 0.9), mats.woodPost, 0, 0.05, 0);
      addCyl(0, 0.72, 0, 0.09, 0.11, 1.35, 6, mats.woodPost, { parent: bodyGroup });
      const torso = addCyl(0, 1.05, 0, 0.34, 0.3, 0.72, 8, mats.dummyWood, { parent: bodyGroup });
      addPart(bodyGroup, new THREE.BoxGeometry(1.08, 0.15, 0.15), mats.woodPost, 0, 1.32, 0);
      addPart(bodyGroup, new THREE.BoxGeometry(0.46, 0.46, 0.06), mats.white, 0, 1.08, 0.33, false);
      addPart(bodyGroup, new THREE.BoxGeometry(0.24, 0.24, 0.08), mats.red, 0, 1.08, 0.34, false);
      addCyl(0, 1.62, 0, 0.21, 0.22, 0.36, 7, mats.dummyWood, { parent: bodyGroup });
      addCone(0, 1.9, 0, 0.26, 0.26, 7, spec.canSwing ? mats.red : mats.blue, { parent: bodyGroup });

      let swordPivot = null, bladeMesh = null;
      if (spec.canSwing) {
        swordPivot = new THREE.Group(); swordPivot.position.set(0.48, 1.32, 0.05); bodyGroup.add(swordPivot);
        addPart(swordPivot, new THREE.BoxGeometry(0.12, 0.12, 0.45), mats.wood, 0, 0, 0.2);
        addPart(swordPivot, new THREE.BoxGeometry(0.32, 0.06, 0.07), mats.iron, 0, 0, 0.46);
        bladeMesh = addPart(swordPivot, new THREE.BoxGeometry(0.05, 0.08, 1.15), mats.steel, 0, 0, 1.04);
      }
      const hpGroup = new THREE.Group(); hpGroup.position.set(0, 2.32, 0); root.add(hpGroup);
      addPart(hpGroup, new THREE.BoxGeometry(1.12, 0.14, 0.04), mats.hpBack, 0, 0, 0, false);
      const hpFill = addPart(hpGroup, new THREE.BoxGeometry(1.04, 0.09, 0.05), mats.hpFill, 0, 0, 0.01, false);
      const stunBar = addPart(hpGroup, new THREE.BoxGeometry(0.92, 0.07, 0.05), mats.stunGold, 0, 0.14, 0.01, false);
      stunBar.visible = false;

      dummies.push({
        id: spec.id, group: root, bodyGroup, torso, swordPivot, bladeMesh, hpGroup, hpFill, stunBar,
        spawnPos: { x: spec.x, y: 0, z: spec.z }, position: { x: spec.x, y: 0, z: spec.z },
        velocity: { x: 0, y: 0, z: 0 }, onGround: true, health: 100, maxHealth: 100, alive: true,
        respawnTimer: 0, stunTimer: 0, hitFlash: 0, wobble: 0,
        canSwing: spec.canSwing, swingCycle: 0, swingDidHit: false, telegraphed: false,
      });
    }
  }

  function damageDummy(dummy, amount, knockbackVec) {
    if (!dummy || !dummy.alive) return false;
    dummy.health = Math.max(0, dummy.health - amount); dummy.hitFlash = 0.12; dummy.wobble = 0.35;
    if (knockbackVec) {
      dummy.velocity.x += knockbackVec.x || 0; dummy.velocity.y += knockbackVec.y || 0; dummy.velocity.z += knockbackVec.z || 0;
      if (knockbackVec.y > 0.1) dummy.onGround = false;
    }
    const r = dummy.health / dummy.maxHealth;
    dummy.hpFill.scale.x = Math.max(0.001, r); dummy.hpFill.position.x = -(1 - r) * 0.52;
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
          d.hpFill.scale.x = 1; d.hpFill.position.x = 0; d.stunBar.visible = false;
          d.group.position.set(d.position.x, d.position.y, d.position.z); d.group.visible = true;
        }
        continue;
      }
      if (d.onGround) { const k = Math.max(0, 1 - 10 * dt); d.velocity.x *= k; d.velocity.z *= k; }
      if (Math.hypot(d.velocity.x, d.velocity.z) > 0.02 || !d.onGround || Math.abs(d.velocity.y) > 0.02) {
        if (moveAndCollide(d, d.velocity.x * dt, d.velocity.z * dt, dt, world).fellInPit) { d.alive = false; d.group.visible = false; d.respawnTimer = 2.5; continue; }
      }
      d.group.position.set(d.position.x, d.position.y, d.position.z);
      d.hitFlash = Math.max(0, d.hitFlash - dt); d.wobble = Math.max(0, d.wobble - dt * 1.4);
      d.torso.material = d.hitFlash > 0 ? mats.white : mats.dummyWood;
      d.bodyGroup.rotation.x = d.stunTimer > 0 ? -0.26 : Math.sin(d.wobble * 28) * d.wobble * 0.45;
      d.stunBar.visible = d.stunTimer > 0;
      if (camera) d.hpGroup.lookAt(camera.position);
      if (!d.canSwing) continue;
      if (d.stunTimer > 0) {
        d.stunTimer = Math.max(0, d.stunTimer - dt); d.bladeMesh.material = mats.steel; d.swordPivot.rotation.set(-0.65, -0.5, 0); continue;
      }
      d.swingCycle = (d.swingCycle + dt) % 2.4;
      if (d.swingCycle < 1.25) {
        d.swingDidHit = false; d.telegraphed = false; d.bladeMesh.material = mats.steel; d.swordPivot.rotation.set(0.15, 0.2, 0);
      } else if (d.swingCycle < 1.85) {
        if (!d.telegraphed && d.swingCycle >= 1.65) { d.telegraphed = true; audio?.playDummyTelegraph(); }
        const k = (d.swingCycle - 1.25) / 0.6; d.bladeMesh.material = mats.telegraph; d.swordPivot.rotation.set(-0.85 * k, -1.15 * k, 0);
      } else if (d.swingCycle < 2.05) {
        const k = (d.swingCycle - 1.85) / 0.2; d.bladeMesh.material = mats.telegraph; d.swordPivot.rotation.set(-0.85 + 1.05 * k, -1.15 + 2.35 * k, 0);
        const pp = player?.state?.position;
        if (!d.swingDidHit && pp && Math.hypot(pp.x - d.position.x, pp.z - d.position.z) <= 3.1 && Math.abs(pp.y - d.position.y) <= 1.8) {
          if (weapons?.isParrying()) {
            d.swingDidHit = true; d.stunTimer = 0.6; d.wobble = 0.5;
            weapons.onParrySuccess({ x: (pp.x + d.position.x) * 0.5, y: pp.y + 1.35, z: (pp.z + d.position.z) * 0.5 });
          } else if (d.swingCycle >= 1.94) {
            d.swingDidHit = true; player.takeDamage(12); player.addShake(0.24, 0.16); audio?.playMetalClang(0.8);
          }
        }
      } else {
        const k = (d.swingCycle - 2.05) / 0.35; d.bladeMesh.material = mats.steel; d.swordPivot.rotation.set(0.2 - 0.05 * k, 1.2 - k, 0);
      }
    }
  }

  buildGeometry();
  buildPickupPool();
  buildTrainingDummies();

  return {
    group, colliders, ramps, dummies, damageDummy, updateDummies,
    setDummiesVisible, isDummiesVisible: () => dummiesVisible,
    setPickups, spawnSoloPickups, collectNearbyPickup, updatePickups,
    spawnPoint, killY,
  };
}
