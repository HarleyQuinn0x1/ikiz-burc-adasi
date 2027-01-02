import * as THREE from 'three';
import { getTextures, tiledTex } from './textures.js';
import { getCsTextures, tiledPair, buildCsSkyDome } from './csTextures.js';
import { mergeStaticGroup } from './geoMerge.js';
import { swapStaticWithGlb } from './gltfLoader.js';
import { buildIslandBase, buildRuinedBuilding, buildCityDecor } from './csCityBlocks.js';
import { buildBuildingFacadeTrim, buildDetailedStreets } from './csCityDetail.js';

/** Ruined City Island map builder (104x112m island, 7 enterable ruins, PBR bump maps & coastal sky dome). */
export function buildCityMap() {
  const group = new THREE.Group();
  const staticGrp = new THREE.Group();
  const colliders = [];
  const ramps = [];
  const spawnPoint = { x: 0, y: 1.4, z: 43.5, yaw: 0 };
  const previewAnchor = { x: 0, y: 1.4, z: 41.5 };
  const killY = -5.2;
  const dummySpecs = [
    { id: 0, x: 0, y: 0, z: 24.0 }, { id: 1, x: 0, y: 0, z: -7.0 },
    { id: 2, x: -23.0, y: 3.8, z: -8.0 }, { id: 3, x: 23.0, y: 0, z: -8.0 }, { id: 4, x: -24.0, y: 0, z: 20.0 },
  ];
  const lighting = {
    bg: 0x6da9cf,
    fogColor: 0xc6d8e4,
    fogDensity: 0.0028,
    hemiSky: 0xa8d4ff,
    hemiGround: 0x887860,
    hemiInt: 1.08,
    sunColor: 0xffe9c4,
    sunInt: 2.65,
    sunPos: [42, 46, 26],
    shadowBound: 62,
    exposure: 1.08,
  };

  const tx = getTextures();
  const ctx = getCsTextures();
  const pbr = (color, r, m, pair, bumpScale = 0.08, ex = {}) => new THREE.MeshStandardMaterial({
    color, roughness: r, metalness: m, flatShading: false, envMapIntensity: 0.55,
    ...(pair?.map ? { map: pair.map } : {}),
    ...(pair?.bumpMap ? { bumpMap: pair.bumpMap, bumpScale } : {}),
    ...ex,
  });
  const M = (color, r = 0.88, m = 0.04, ex = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, flatShading: true, ...ex });

  const mats = {
    ocean: M(0x1b83ad, 0.22, 0.2, { emissive: 0x0a3950, emissiveIntensity: 0.18, envMapIntensity: 0.9 }),
    foam: M(0xc8f4ff, 0.72, 0.02, { emissive: 0x6dd6ef, emissiveIntensity: 0.18 }),
    cliff: pbr(0x787368, 0.95, 0.02, { map: tiledTex(tx.stoneBrick, 4, 2) }, 0.06),
    beach: pbr(0xe4cc98, 0.94, 0.02, { map: tiledTex(tx.dustSand, 6, 3) }, 0.04),
    ground: pbr(0xa89b7e, 0.94, 0.02, { map: tiledTex(tx.dustSand, 14, 14) }, 0.04),
    asphalt: pbr(0xffffff, 0.9, 0.05, tiledPair(ctx.asphalt.map, ctx.asphalt.bump, 4, 10), 0.08),
    sidewalk: pbr(0xdcd7cb, 0.9, 0.03, { map: tiledTex(ctx.sidewalk, 2, 10) }, 0.05),
    lane: M(0xebd482, 0.84, 0.02),
    concrete: pbr(0xcac5ba, 0.9, 0.04, tiledPair(ctx.concrete.map, ctx.concrete.bump, 3, 2), 0.09),
    plaster: pbr(0xf0e4cf, 0.88, 0.02, tiledPair(ctx.plaster.map, ctx.plaster.bump, 3, 2), 0.1),
    terracotta: pbr(0xebd0be, 0.88, 0.02, tiledPair(ctx.terracotta.map, ctx.terracotta.bump, 3, 2), 0.1),
    slateWall: pbr(0xc8d2d9, 0.88, 0.05, tiledPair(ctx.slate.map, ctx.slate.bump, 3, 2), 0.09),
    darkBrick: pbr(0x7d766c, 0.92, 0.04, { map: tiledTex(tx.stoneBrick, 4, 2) }, 0.08),
    interiorFloor: pbr(0xc2bbb0, 0.88, 0.04, tiledPair(ctx.tile.map, ctx.tile.bump, 5, 5), 0.06),
    trim: pbr(0xd6c098, 0.84, 0.04, tiledPair(ctx.concrete.map, ctx.concrete.bump, 2, 1), 0.06),
    wood: pbr(0x9c6e42, 0.82, 0.04, { map: tiledTex(tx.woodGrain, 3, 2) }, 0.06),
    crate: pbr(0xffffff, 0.82, 0.04, tiledPair(ctx.crate.map, ctx.crate.bump, 1, 1), 0.08),
    milCrate: pbr(0x6d825e, 0.82, 0.08, tiledPair(ctx.crate.map, ctx.crate.bump, 1, 1), 0.08),
    corrugated: pbr(0xd0d6dc, 0.58, 0.45, tiledPair(ctx.metal.map, ctx.metal.bump, 2, 2), 0.12),
    containerRed: pbr(0x9a4236, 0.64, 0.35, tiledPair(ctx.metal.map, ctx.metal.bump, 2, 1), 0.1),
    containerBlue: pbr(0x365a7a, 0.62, 0.38, tiledPair(ctx.metal.map, ctx.metal.bump, 2, 1), 0.1),
    sandbag: pbr(0xffffff, 0.95, 0.02, tiledPair(ctx.sandbags.map, ctx.sandbags.bump, 2, 1), 0.14),
    rust: pbr(0x764c38, 0.78, 0.46, tiledPair(ctx.metal.map, ctx.metal.bump, 1, 1), 0.08),
    rebar: M(0x3c342f, 0.55, 0.72),
    windowFrame: M(0x4b3b2c, 0.84, 0.08),
    wreckBody: pbr(0x4b6478, 0.54, 0.46, null, 0, { envMapIntensity: 0.75 }),
    wreckDark: pbr(0x333942, 0.6, 0.42, null, 0, { envMapIntensity: 0.65 }),
    darkGlass: M(0x1f3644, 0.14, 0.5, { envMapIntensity: 1.0 }),
    tire: M(0x1e2024, 0.94, 0.05),
    barrelRed: pbr(0x9e322a, 0.55, 0.38, null, 0),
    foliage: M(0x3f7d42, 0.88),
    trunk: M(0x6e4d30, 0.92),
    red: M(0xd93838, 0.55, 0.05, { emissive: 0x7d1414, emissiveIntensity: 0.35 }),
    white: M(0xf5f2ea, 0.86),
  };

  const addBox = (x1, x2, y1, y2, z1, z2, mat, o = {}) => {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minY = Math.min(y1, y2), maxY = Math.max(y1, y2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const m = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), mat);
    m.position.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
    m.castShadow = o.castShadow ?? true; m.receiveShadow = o.receiveShadow ?? true; (o.parent || staticGrp).add(m);
    if (o.collide !== false && !o.parent) {
      const defMat = mat === mats.ground || mat === mats.beach ? 'sand' : mat === mats.wood || mat === mats.crate ? 'wood' : 'concrete';
      colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, material: o.material || defMat });
    }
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
  const addRamp = (x1, x2, z1, z2, yLow, yHigh, axis, direction, mat = mats.trim) => {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const run = axis === 'z' ? maxZ - minZ : maxX - minX, rise = yHigh - yLow;
    const len = Math.hypot(run, rise), ang = Math.atan2(rise, run), th = 0.28;
    const cx = (minX + maxX) * 0.5, cz = (minZ + maxZ) * 0.5, cy = (yLow + yHigh) * 0.5;
    const w = axis === 'z' ? maxX - minX : len, d = axis === 'z' ? len : maxZ - minZ;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, th, d), mat);
    m.position.set(cx, cy - th * 0.45, cz); m.castShadow = false; m.receiveShadow = true; staticGrp.add(m);
    if (axis === 'z') m.rotation.x = -direction * ang; else m.rotation.z = direction * ang;
    ramps.push({ minX, maxX, minZ, maxZ, yLow, yHigh, axis, direction });
  };
  const addCrate = (x, y, z, s = 1.35, mat = mats.crate) => {
    addBox(x - s * 0.5, x + s * 0.5, y, y + s, z - s * 0.5, z + s * 0.5, mat, { material: 'wood' });
    addBox(x - s * 0.52, x + s * 0.52, y + s * 0.86, y + s * 0.985, z - s * 0.52, z + s * 0.52, mats.trim, { collide: false, castShadow: false });
  };
  const addLetter = (cx, y, cz, letter, rotY = 0) => {
    const g = new THREE.Group(); g.position.set(cx, y, cz); g.rotation.y = rotY; staticGrp.add(g);
    const b = (px, py, w, h) => addBox(px - w * 0.5, px + w * 0.5, py - h * 0.5, py + h * 0.5, -0.06, 0.06, mats.red, { parent: g, collide: false, castShadow: false, receiveShadow: false });
    if (letter === 'A') { b(-0.55, 0, 0.28, 1.9); b(0.55, 0, 0.28, 1.9); b(0, 0.82, 1.35, 0.28); b(0, -0.05, 1.15, 0.25); }
    else { b(-0.5, 0, 0.28, 1.9); b(0.05, 0.82, 1.1, 0.26); b(0.05, 0, 1.1, 0.24); b(0.05, -0.82, 1.1, 0.26); b(0.52, 0.42, 0.26, 0.82); b(0.52, -0.42, 0.26, 0.82); }
  };
  const addBldg = (cfg) => { buildRuinedBuilding(addBox, addRamp, mats, cfg); buildBuildingFacadeTrim(addBox, addCyl, mats, cfg); };

  group.add(buildCsSkyDome('city'));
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

  addBldg({
    x1: -34, x2: -16, z1: -18, z2: 2, wallMat: mats.plaster, floors: 2, stairSide: 'w',
    ops: {
      n1: [{ c: -25, w: 3.4, y0: 0, y1: 3.0 }], s1: [{ c: -23, w: 3.4, y0: 0, y1: 3.0 }],
      e1: [{ c: -8, w: 3.6, y0: 0, y1: 3.0 }, { c: -14, w: 2.6, y0: 1.05, y1: 2.55 }, { c: -2, w: 2.6, y0: 1.05, y1: 2.55 }],
      w1: [{ c: -14, w: 2.6, y0: 1.05, y1: 2.55 }],
      e2: [{ c: -12, w: 3.0, y0: 4.85, y1: 6.45 }, { c: -5, w: 3.0, y0: 4.85, y1: 6.45 }],
      n2: [{ c: -24, w: 3.4, y0: 4.85, y1: 6.45 }], s2: [{ c: -23, w: 3.4, y0: 4.85, y1: 6.45 }],
    },
  });
  addBldg({
    x1: 16, x2: 34, z1: -18, z2: 2, wallMat: mats.terracotta, floors: 2, stairSide: 'e',
    ops: {
      n1: [{ c: 25, w: 3.4, y0: 0, y1: 3.0 }], s1: [{ c: 23, w: 3.4, y0: 0, y1: 3.0 }],
      w1: [{ c: -8, w: 3.6, y0: 0, y1: 3.0 }, { c: -14, w: 2.6, y0: 1.05, y1: 2.55 }, { c: -2, w: 2.6, y0: 1.05, y1: 2.55 }],
      e1: [{ c: -14, w: 2.6, y0: 1.05, y1: 2.55 }],
      w2: [{ c: -12, w: 3.0, y0: 4.85, y1: 6.45 }, { c: -5, w: 3.0, y0: 4.85, y1: 6.45 }],
      n2: [{ c: 24, w: 3.4, y0: 4.85, y1: 6.45 }], s2: [{ c: 23, w: 3.4, y0: 4.85, y1: 6.45 }],
    },
  });
  addBldg({
    x1: -9.5, x2: 9.5, z1: -11, z2: -3, wallMat: mats.concrete, floors: 1, roofMode: 'arch',
    ops: {
      n1: [{ c: 0, w: 4.6, y0: 0, y1: 3.2 }], s1: [{ c: 0, w: 4.6, y0: 0, y1: 3.2 }],
      w1: [{ c: -7, w: 3.6, y0: 0, y1: 3.0 }], e1: [{ c: -7, w: 3.6, y0: 0, y1: 3.0 }],
    },
  });
  addBldg({
    x1: -38, x2: -18, z1: 13, z2: 29, wallMat: mats.slateWall, floors: 1, roofMode: 'half', dividerZ: 24.5,
    ops: {
      e1: [{ c: 21, w: 4.6, y0: 0, y1: 3.1 }], w1: [{ c: 20, w: 3.2, y0: 0, y1: 3.0 }],
      n1: [{ c: -28, w: 3.4, y0: 0, y1: 3.0 }], s1: [{ c: -28, w: 3.2, y0: 0, y1: 3.0 }],
    },
  });
  addBldg({
    x1: 18, x2: 38, z1: 13, z2: 29, wallMat: mats.plaster, floors: 1, roofMode: 'side', dividerZ: 24.5,
    ops: {
      w1: [{ c: 21, w: 4.6, y0: 0, y1: 3.1 }], e1: [{ c: 20, w: 3.2, y0: 0, y1: 3.0 }],
      n1: [{ c: 28, w: 3.4, y0: 0, y1: 3.0 }], s1: [{ c: 28, w: 3.2, y0: 0, y1: 3.0 }],
    },
  });
  addBldg({
    x1: -46, x2: -32, z1: -39, z2: -26, wallMat: mats.terracotta, floors: 1, roofMode: 'half',
    ops: { e1: [{ c: -32.5, w: 3.4, y0: 0, y1: 3.0 }], n1: [{ c: -39, w: 3.0, y0: 0, y1: 3.0 }], s1: [{ c: -39, w: 3.2, y0: 0, y1: 3.0 }] },
  });
  addBldg({
    x1: 32, x2: 46, z1: -39, z2: -26, wallMat: mats.slateWall, floors: 1, roofMode: 'side',
    ops: { w1: [{ c: -32.5, w: 3.4, y0: 0, y1: 3.0 }], n1: [{ c: 39, w: 3.0, y0: 0, y1: 3.0 }], s1: [{ c: 39, w: 3.2, y0: 0, y1: 3.0 }] },
  });

  buildDetailedStreets(addBox, addCyl, addCone, mats);
  buildCityDecor(addBox, addCyl, addCone, addCrate, addLetter, mats);
  const fallbackGrp = new THREE.Group();
  mergeStaticGroup(staticGrp, fallbackGrp);
  group.add(fallbackGrp);
  swapStaticWithGlb(group, fallbackGrp, '/maps/city.glb');

  return { group, colliders, ramps, dummySpecs, spawnPoint, killY, previewAnchor, lighting };
}
