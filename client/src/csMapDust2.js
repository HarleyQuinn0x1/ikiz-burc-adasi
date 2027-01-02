import * as THREE from 'three';
import { getCsTextures, tiledPair, buildCsSkyDome } from './csTextures.js';
import { mergeStaticGroup } from './geoMerge.js';
import { addDust2Props } from './csMapDust2Props.js';
import { swapStaticWithGlb } from './gltfLoader.js';

const CELL = 6.0, X0 = -51.0, Z0 = -48.0;
const gx = (c) => X0 + c * CELL;
const gz = (r) => Z0 + r * CELL;

/** Faithful 1:1 de_dust2 built directly on Total CS:GO 17x17 radar grid (A-Q, 1-16). */
export function buildDust2Map() {
  const group = new THREE.Group();
  const staticGrp = new THREE.Group();
  const colliders = [];
  const ramps = [];
  const ctx = getCsTextures();

  const pbr = (color, r, m, pair, bumpScale = 0.08, ex = {}) => new THREE.MeshStandardMaterial({
    color, roughness: r, metalness: m, flatShading: true,
    ...(pair?.map ? { map: pair.map } : {}),
    ...(pair?.bumpMap ? { bumpMap: pair.bumpMap, bumpScale } : {}),
    ...ex,
  });

  const mats = {
    sand: pbr(0xffffff, 0.94, 0.02, tiledPair(ctx.d2Sand.map, ctx.d2Sand.bump, 8, 8), 0.05),
    sandTile: pbr(0xf0dec0, 0.92, 0.02, tiledPair(ctx.d2Sandstone.map, ctx.d2Sandstone.bump, 4, 4), 0.06),
    wall: pbr(0xffffff, 0.90, 0.02, tiledPair(ctx.d2Sandstone.map, ctx.d2Sandstone.bump, 3, 2), 0.09),
    plaster: pbr(0xf2e3c8, 0.90, 0.02, tiledPair(ctx.plaster.map, ctx.plaster.bump, 3, 2), 0.07),
    terra: pbr(0xd6a686, 0.90, 0.02, tiledPair(ctx.terracotta.map, ctx.terracotta.bump, 2, 2), 0.07),
    trim: pbr(0xcbb086, 0.88, 0.02, tiledPair(ctx.d2Sandstone.map, ctx.d2Sandstone.bump, 2, 1), 0.06),
    whiteTrim: pbr(0xf4efe4, 0.88, 0.02, null, 0),
    door: pbr(0xffffff, 0.82, 0.10, tiledPair(ctx.d2Timber.map, ctx.d2Timber.bump, 1, 1), 0.12),
    crate: pbr(0xe8d4b4, 0.84, 0.04, tiledPair(ctx.crate.map, ctx.crate.bump, 1, 1), 0.09),
    milCrate: pbr(0x768562, 0.84, 0.06, tiledPair(ctx.crate.map, ctx.crate.bump, 1, 1), 0.08),
    brick: pbr(0xa85640, 0.92, 0.02, tiledPair(ctx.d2Sandstone.map, ctx.d2Sandstone.bump, 2, 2), 0.10),
    sandbag: pbr(0xebd8b8, 0.95, 0.02, tiledPair(ctx.sandbags.map, ctx.sandbags.bump, 2, 1), 0.13),
    blueSteel: pbr(0x2a5c8a, 0.60, 0.45, null, 0),
    blueDark: pbr(0x1e4366, 0.66, 0.48, null, 0),
    dumpster: pbr(0x3a5842, 0.72, 0.35, null, 0),
    shutter: pbr(0x5c8599, 0.78, 0.08, null, 0),
    fence: pbr(0x32383e, 0.68, 0.55, null, 0, { transparent: true, opacity: 0.72 }),
    iron: pbr(0x383634, 0.58, 0.65, null, 0),
    carBody: pbr(0x9a8466, 0.62, 0.34, null, 0),
    carAlt: pbr(0x546874, 0.62, 0.34, null, 0),
    carGlass: pbr(0x22323c, 0.18, 0.55, null, 0),
    tire: pbr(0x1c1e20, 0.94, 0.04, null, 0),
    palmTrunk: pbr(0x76563a, 0.92, 0.02, null, 0),
    palmLeaf: pbr(0x4e6e3a, 0.88, 0.02, null, 0),
    stencil: pbr(0x9e322a, 0.82, 0.02, null, 0),
    lampGlow: pbr(0xffe4b0, 0.4, 0, null, 0, { emissive: 0xffd088, emissiveIntensity: 1.1 }),
    awning: pbr(0xa85f42, 0.92, 0.02, null, 0),
    distant: pbr(0xcab28e, 0.96, 0.0, null, 0),
    dune: pbr(0xd6bc90, 0.96, 0.0, null, 0),
  };

  const addBox = (x1, x2, y1, y2, z1, z2, mat, o = {}) => {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    const minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    if (maxX - minX <= 0.001 || maxY - minY <= 0.001 || maxZ - minZ <= 0.001) return null;
    const m = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), mat);
    m.position.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
    m.castShadow = o.castShadow ?? true;
    m.receiveShadow = o.receiveShadow ?? true;
    if (o.rotX) m.rotation.x = o.rotX;
    if (o.rotY) m.rotation.y = o.rotY;
    if (o.rotZ) m.rotation.z = o.rotZ;
    (o.parent || staticGrp).add(m);
    if (o.collide !== false && !o.parent) {
      const def = mat === mats.sand ? 'sand' : (mat === mats.crate || mat === mats.milCrate || mat === mats.door) ? 'wood' : 'stone';
      colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, material: o.material || def });
    }
    return m;
  };

  const gBox = (c1, c2, y1, y2, r1, r2, mat, o = {}) => addBox(gx(c1), gx(c2), y1, y2, gz(r1), gz(r2), mat, o);
  const gFloor = (c1, c2, r1, r2, yTop, mat = mats.sand, yBot = -2.0) =>
    gBox(c1, c2, yBot, yTop, r1, r2, mat, { castShadow: false, receiveShadow: true, material: mat === mats.sand ? 'sand' : 'stone' });
  const gRamp = (c1, c2, r1, r2, yLow, yHigh, axis, direction, mat = mats.sandTile, skirt = true) => {
    const minX = Math.min(gx(c1), gx(c2)), maxX = Math.max(gx(c1), gx(c2));
    const minZ = Math.min(gz(r1), gz(r2)), maxZ = Math.max(gz(r1), gz(r2));
    const run = axis === 'z' ? maxZ - minZ : maxX - minX, rise = yHigh - yLow;
    const len = Math.hypot(run, rise), ang = Math.atan2(rise, run), th = 0.28;
    const w = axis === 'z' ? maxX - minX : len, d = axis === 'z' ? len : maxZ - minZ;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, th, d), mat);
    m.position.set((minX + maxX) * 0.5, (yLow + yHigh) * 0.5 - th * 0.45, (minZ + maxZ) * 0.5);
    if (axis === 'z') m.rotation.x = -direction * ang; else m.rotation.z = direction * ang;
    m.castShadow = false; m.receiveShadow = true; staticGrp.add(m);
    ramps.push({ minX, maxX, minZ, maxZ, yLow, yHigh, axis, direction });
    if (skirt) addBox(minX, maxX, -2.0, yLow, minZ, maxZ, mats.wall, { collide: false, castShadow: false, receiveShadow: false });
  };

  const addCornice = (c1, c2, y, r1, r2) =>
    addBox(gx(c1) - 0.14, gx(c2) + 0.14, y, y + 0.28, gz(r1) - 0.14, gz(r2) + 0.14, mats.trim, { collide: false, castShadow: false });

  const addCyl = (x, y, z, rt, rb, h, seg, mat, o = {}) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z); m.castShadow = o.castShadow ?? false; m.receiveShadow = o.receiveShadow ?? true;
    if (o.rotX) m.rotation.x = o.rotX; if (o.rotZ) m.rotation.z = o.rotZ;
    staticGrp.add(m); return m;
  };

  const addCrate = (x, y, z, s = 1.4, mat = mats.crate, h = s) => {
    addBox(x - s * 0.5, x + s * 0.5, y, y + h, z - s * 0.5, z + s * 0.5, mat, { material: 'wood' });
    addBox(x - s * 0.52, x + s * 0.52, y + h - 0.14, y + h - 0.02, z - s * 0.52, z + s * 0.52, mats.trim, { collide: false, castShadow: false });
  };

  const addPalm = (x, y, z, h = 5.4) => {
    addCyl(x, y + h * 0.5, z, 0.16, 0.28, h, 6, mats.palmTrunk, { castShadow: true });
    const ty = y + h;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const g = new THREE.Group(); g.position.set(x, ty, z); g.rotation.y = a; staticGrp.add(g);
      const frond = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.09, 2.55), mats.palmLeaf);
      frond.position.set(0, -0.2, 1.25); frond.rotation.x = 0.28; frond.castShadow = true; g.add(frond);
    }
  };

  const addStencil = (cx, y, cz, letter, rotY = 0) => {
    const g = new THREE.Group(); g.position.set(cx, y, cz); g.rotation.y = rotY; staticGrp.add(g);
    const b = (px, py, w, h) => addBox(px - w * 0.5, px + w * 0.5, py - h * 0.5, py + h * 0.5, -0.025, 0.025, mats.stencil, { parent: g, collide: false, castShadow: false, receiveShadow: false });
    if (letter === 'A') { b(-0.55, 0, 0.26, 1.9); b(0.55, 0, 0.26, 1.9); b(0, 0.82, 1.32, 0.26); b(0, -0.05, 1.12, 0.24); }
    else { b(-0.5, 0, 0.26, 1.9); b(0.05, 0.82, 1.08, 0.24); b(0.05, 0, 1.08, 0.22); b(0.05, -0.82, 1.08, 0.24); b(0.52, 0.42, 0.24, 0.82); b(0.52, -0.42, 0.24, 0.82); }
  };

  const noS = { collide: false, castShadow: false };
  group.add(buildCsSkyDome('dust2'));

  // ── T SPAWN, T PLAT, T RAMP & OUTSIDE TUNNELS ──
  gFloor(4.5, 10.6, 14.3, 16.4, 3.6, mats.sandTile);
  gBox(6.9, 7.3, 3.6, 4.42, 14.22, 14.42, mats.trim);
  gBox(8.3, 8.6, 3.6, 4.42, 14.22, 14.42, mats.trim);
  // T Plat (non-overlapping with T Spawn) & T Ramp -> Outside Tunnels
  gFloor(2.3, 4.5, 12.2, 16.0, 3.6, mats.sandTile);
  gFloor(4.5, 5.5, 12.2, 14.3, 3.6, mats.sandTile);
  gFloor(0.8, 2.3, 14.5, 16.0, 3.6, mats.sandTile);
  gRamp(0.8, 2.3, 11.8, 14.5, 2.0, 3.6, 'z', 1, mats.sand);
  gFloor(0.8, 2.3, 9.2, 11.8, 2.0, mats.sand);
  gFloor(2.3, 4.8, 9.2, 12.2, 2.0, mats.sand);
  gFloor(2.3, 3.8, 8.0, 9.2, 2.0, mats.sandTile);

  // ── SUICIDE, TOP MID, RIGHT SIDE MID, MID SLOPE & MID DOORS ──
  gFloor(7.3, 8.3, 11.2, 14.3, 2.1, mats.sand);
  gFloor(7.3, 10.2, 9.8, 11.2, 2.1, mats.sand);
  gFloor(6.5, 7.3, 9.6, 11.1, 2.1, mats.sand);
  gRamp(7.3, 8.5, 5.8, 9.8, 0.3, 2.1, 'z', 1, mats.sand);
  gFloor(7.3, 8.5, 5.3, 5.8, 0.3, mats.sandTile);
  gRamp(7.3, 8.5, 4.8, 5.3, 0.0, 0.3, 'z', 1, mats.sand);
  // Mid Double Doors (offset leaves -> crisp 1.00m sniper crack at x=-3.8, smooth walk passage)
  addBox(-7.2, -6.3, 0.3, 8.8, -15.3, -14.1, mats.wall);
  addBox(-0.9, 0.0, 0.3, 8.8, -15.3, -14.1, mats.wall);
  addBox(-7.2, 0.0, 4.5, 8.8, -15.3, -14.1, mats.wall); addCornice(7.3, 8.5, 8.8, 5.45, 5.65);
  addBox(-6.3, -4.3, 0.3, 4.5, -14.6, -14.2, mats.door, { material: 'wood' });
  addBox(-3.3, -0.9, 0.3, 4.5, -16.1, -15.7, mats.door, { material: 'wood' });
  // Mid West wall with Lower Tunnels archway
  gBox(7.2, 7.35, 0.3, 8.6, 6.9, 9.6, mats.wall);
  gBox(7.2, 7.35, 4.2, 8.6, 6.0, 6.9, mats.wall);
  gBox(7.2, 7.35, 0.0, 8.6, 5.65, 6.0, mats.wall);

  // ── UPPER & LOWER B TUNNELS ──
  gFloor(1.0, 5.5, 6.8, 8.0, 2.0, mats.sandTile);
  gFloor(1.3, 2.5, 4.6, 6.8, 2.0, mats.sandTile);
  gRamp(1.3, 2.5, 4.2, 4.6, 1.6, 2.0, 'z', 1, mats.sandTile);
  gBox(2.55, 3.05, 2.0, 5.4, 7.15, 7.65, mats.wall);
  gRamp(4.6, 5.5, 6.0, 6.8, 1.35, 2.0, 'z', 1, mats.sandTile);
  gRamp(5.5, 7.3, 6.0, 6.9, 0.65, 1.35, 'x', -1, mats.sandTile);
  // Tunnels walls & vaulted ceilings with ribs and strip lamps
  gBox(0.8, 1.0, 2.0, 5.8, 6.8, 8.0, mats.wall);
  gBox(2.5, 4.65, 2.0, 5.8, 6.65, 6.82, mats.wall);
  gBox(0.8, 5.55, 5.4, 5.9, 6.8, 8.05, mats.trim);
  gBox(1.2, 2.72, 5.4, 5.9, 4.6, 6.85, mats.trim);
  gBox(2.3, 3.8, 5.4, 5.9, 8.0, 9.2, mats.trim);
  gBox(4.55, 7.3, 4.6, 5.2, 5.95, 6.95, mats.trim);
  for (const cx of [1.8, 3.3, 4.8]) {
    addBox(gx(cx) - 0.35, gx(cx) + 0.35, 5.1, 5.4, gz(6.85), gz(7.95), mats.wall, noS);
    addBox(gx(cx) + 1.8, gx(cx) + 2.9, 5.26, 5.4, gz(7.32), gz(7.48), mats.lampGlow, noS);
  }
  addBox(gx(6.1), gx(6.6), 4.46, 4.6, gz(6.36), gz(6.54), mats.lampGlow, noS);

  // ── BOMBSITE B, B PLAT, BACK PLAT, B WINDOW & B DOORS ──
  gFloor(0.8, 1.3, 4.2, 4.6, 1.6, mats.sand);
  gFloor(0.8, 1.9, 3.4, 4.2, 1.6, mats.sand);
  gFloor(1.9, 2.7, 2.8, 4.2, 1.6, mats.sand);
  gFloor(2.5, 4.5, 4.2, 4.6, 1.6, mats.sand);
  gFloor(2.2, 4.5, 0.3, 1.5, 1.6, mats.sand);
  gFloor(2.7, 4.5, 1.5, 4.2, 1.6, mats.sand);
  gFloor(4.45, 4.65, 0.3, 4.6, 1.6, mats.sandTile);
  gFloor(2.5, 3.6, 4.6, 5.6, 1.6, mats.sand);
  gFloor(0.8, 2.7, 1.5, 2.8, 2.4, mats.sandTile);
  gFloor(0.8, 2.2, 0.3, 1.5, 2.4, mats.sandTile);
  gRamp(0.8, 1.9, 2.8, 3.4, 1.6, 2.4, 'z', -1, mats.sandTile);
  // East B wall with B Window & B Doors
  gBox(4.45, 4.65, 1.6, 8.2, 0.3, 1.75, mats.wall);
  gBox(4.45, 4.65, 1.6, 2.6, 1.75, 2.35, mats.wall);
  gBox(4.45, 4.65, 4.6, 8.2, 1.75, 2.35, mats.wall);
  gBox(4.45, 4.65, 1.6, 8.2, 2.35, 3.35, mats.wall);
  gBox(4.45, 4.65, 4.6, 8.2, 3.35, 4.05, mats.wall);
  gBox(4.45, 4.65, 1.6, 8.2, 4.05, 4.6, mats.wall);
  // Visual ajar B double doors (non-colliding so 4.2m frame walks smoothly)
  addBox(gx(4.65), gx(4.92), 1.6, 4.6, gz(3.38), gz(3.43), mats.door, { collide: false, rotY: -0.45 });
  addBox(gx(4.65), gx(4.92), 1.6, 4.6, gz(3.97), gz(4.02), mats.door, { collide: false, rotY: 0.45 });

  // ── MID-TO-B PLAZA, CT MID, CLOSE MID DOORS (HIKO) & CT SPAWN ──
  gFloor(4.65, 6.1, 1.5, 4.6, 1.6, mats.sand);
  gRamp(6.1, 7.1, 2.3, 4.6, 0.0, 1.6, 'x', -1, mats.sand);
  gFloor(7.1, 8.8, 2.3, 4.8, 0.0, mats.sandTile);
  gFloor(8.5, 9.4, 4.5, 5.2, 0.0, mats.sandTile);
  gFloor(8.8, 12.1, 2.3, 4.6, 0.0, mats.sandTile);
  gFloor(12.1, 13.6, 3.0, 3.6, 0.0, mats.sandTile);
  gRamp(12.1, 13.6, 3.6, 4.6, 0.0, 1.4, 'x', 1, mats.sandTile);

  // ── CATWALK, A SHORT TURN, STAIRS & OVERPASS (OVER CT SPAWN) ──
  gRamp(8.5, 9.3, 9.2, 10.0, 2.1, 2.4, 'z', -1, mats.sandTile);
  gFloor(8.5, 9.3, 6.0, 9.2, 2.4, mats.sandTile);
  // Open gap r: 6.35..7.1 beside Xbox for clean jump onto Catwalk
  gBox(8.48, 8.58, 2.4, 3.25, 7.1, 9.3, mats.trim);
  gBox(8.48, 8.58, 2.4, 3.25, 6.0, 6.35, mats.trim);
  gFloor(9.3, 11.2, 6.0, 6.9, 2.4, mats.sandTile);
  gRamp(10.1, 11.2, 4.6, 6.0, 2.4, 3.2, 'z', -1, mats.sandTile);
  // Elevated A Short Overpass slab ONLY (2.95m headroom over CT Spawn!)
  gBox(10.1, 11.2, 2.95, 3.20, 2.2, 4.6, mats.sandTile);
  gBox(10.1, 10.35, 0.0, 2.95, 2.15, 2.35, mats.wall);
  gBox(10.95, 11.2, 0.0, 2.95, 2.15, 2.35, mats.wall);
  gBox(10.1, 11.2, 0.0, 2.95, 4.55, 4.75, mats.wall);
  gBox(10.1, 11.2, -2.0, 2.35, 4.75, 6.0, mats.wall);
  // Full-height West wall on A Short Overpass (blocks CT Mid / B-crossing / Suicide view; CT Spawn stays open Y:0..2.95 underneath!)
  gBox(9.95, 10.18, 2.95, 8.4, 2.3, 4.5, mats.plaster);
  addCornice(9.95, 10.18, 8.4, 2.3, 4.5);
  gBox(9.90, 9.96, 2.95, 3.32, 2.3, 4.5, mats.trim, noS);
  // East overpass parapet open at r: 2.2..3.9 for A Platform entry & Short Boost dumpsters
  gBox(11.08, 11.2, 3.2, 4.05, 3.9, 4.6, mats.trim);
  gFloor(10.1, 11.5, 1.5, 2.2, 3.2, mats.sandTile);
  gBox(11.2, 11.5, 2.95, 3.20, 2.2, 3.0, mats.sandTile);

  // ── BOMBSITE A, A RAMP, A CROSS & A CAR ──
  gFloor(11.5, 14.8, 1.5, 3.0, 3.2, mats.sandTile);
  gFloor(13.5, 16.0, 0.3, 1.5, 3.2, mats.sandTile);
  gFloor(14.8, 16.0, 1.5, 1.8, 3.2, mats.sandTile);
  gRamp(14.8, 16.0, 1.8, 3.9, 1.4, 3.2, 'z', -1, mats.sandTile);
  gFloor(13.6, 14.8, 3.0, 3.9, 1.4, mats.sand);
  gFloor(13.6, 16.0, 3.9, 5.0, 1.4, mats.sand);
  gFloor(16.0, 16.4, 4.3, 5.5, 1.4, mats.sand);
  gBox(11.5, 14.8, 0.0, 3.2, 2.92, 3.02, mats.wall);
  gBox(11.2, 11.5, 0.0, 3.2, 2.2, 2.95, mats.wall);

  // ── OUTSIDE LONG, LONG DOORS (2 SETS), BLUE, SIDE PIT, PIT, PIT PLAT & A LONG ──
  gRamp(10.2, 12.8, 12.4, 14.3, 2.1, 3.6, 'z', 1, mats.sand);
  gFloor(10.2, 12.8, 11.2, 12.4, 2.1, mats.sand);
  gFloor(10.2, 11.2, 10.5, 11.2, 2.1, mats.sand);
  // Long House / Bedroom with TWO sets of Double Doors (South & North)
  gFloor(11.2, 13.1, 9.4, 11.2, 2.1, mats.sandTile);
  gBox(11.1, 11.3, 2.1, 5.9, 9.4, 11.2, mats.wall);
  gBox(12.95, 13.15, 2.1, 5.9, 9.4, 11.2, mats.wall);
  gBox(11.1, 11.65, 2.1, 5.9, 11.05, 11.25, mats.plaster);
  gBox(12.55, 13.15, 2.1, 5.9, 11.05, 11.25, mats.plaster);
  gBox(11.65, 12.55, 4.9, 5.9, 11.05, 11.25, mats.wall);
  gBox(11.1, 11.65, 2.1, 5.9, 9.3, 9.5, mats.plaster);
  gBox(12.55, 13.15, 2.1, 5.9, 9.3, 9.5, mats.plaster);
  gBox(11.65, 12.55, 4.9, 5.9, 9.3, 9.5, mats.wall);
  gBox(11.05, 13.2, 5.4, 5.95, 9.25, 11.3, mats.trim);
  addBox(gx(12.05), gx(12.15), 5.2, 5.4, gz(10.1), gz(10.5), mats.lampGlow, noS);
  for (const rDoor of [9.35, 11.18]) {
    addBox(gx(11.68), gx(11.73), 2.1, 4.9, gz(rDoor) - 0.55, gz(rDoor) + 0.55, mats.door, { collide: false, rotY: 0.5 });
    addBox(gx(12.47), gx(12.52), 2.1, 4.9, gz(rDoor) - 0.55, gz(rDoor) + 0.55, mats.door, { collide: false, rotY: -0.5 });
  }
  // Exit ramp to Blue apron & A Long
  gRamp(11.2, 13.1, 8.8, 9.4, 1.4, 2.1, 'z', 1, mats.sand);
  gFloor(11.2, 13.1, 7.7, 8.8, 1.4, mats.sand);
  gFloor(13.1, 14.4, 7.7, 9.4, 1.4, mats.sand);
  gFloor(14.2, 16.0, 5.0, 8.5, 1.4, mats.sand);
  gFloor(14.2, 15.7, 8.5, 8.8, 1.4, mats.sand);
  // Side Pit, Pit (sunken slope) & Pit Plat (raised sniper ledge)
  gFloor(13.1, 14.4, 9.4, 11.8, 1.4, mats.sand);
  gRamp(14.4, 15.7, 8.8, 10.8, -0.5, 1.4, 'z', -1, mats.sand);
  gFloor(14.4, 15.7, 10.8, 11.8, -0.5, mats.sand);
  gRamp(15.7, 16.6, 8.5, 9.3, 1.4, 1.7, 'z', 1, mats.sandTile);
  gFloor(15.7, 16.6, 9.3, 11.8, 1.7, mats.sandTile);

  // ── SOLID INTERIOR BUILDINGS & OUTER PERIMETER ──
  const bldg = (c1, c2, y1, y2, r1, r2, mat) => { gBox(c1, c2, y1, y2, r1, r2, mat); addCornice(c1, c2, y2, r1, r2); };
  bldg(8.3, 10.2, 2.0, 9.6, 11.2, 14.3, mats.plaster); // Central Suicide/Outside Long block
  bldg(4.8, 6.5, 1.6, 9.0, 8.0, 12.2, mats.wall);
  bldg(5.5, 7.3, 1.6, 9.2, 11.1, 14.3, mats.terra);
  bldg(6.5, 7.3, 0.3, 8.6, 6.9, 9.6, mats.plaster);
  bldg(5.5, 6.5, 0.0, 8.6, 6.9, 8.0, mats.wall);
  bldg(4.65, 7.3, 0.0, 8.6, 4.6, 6.0, mats.wall);
  bldg(3.6, 4.65, 1.6, 8.4, 4.6, 6.8, mats.terra);
  bldg(2.5, 3.6, 1.6, 8.0, 5.6, 6.8, mats.wall);
  bldg(2.45, 2.72, 1.6, 8.0, 4.6, 5.6, mats.wall);
  bldg(0.8, 1.3, 1.6, 8.0, 4.6, 6.8, mats.wall);
  bldg(0.8, 2.3, 2.0, 8.2, 8.0, 9.2, mats.wall);
  bldg(3.8, 4.8, 2.0, 8.2, 8.0, 9.2, mats.wall);
  bldg(9.3, 11.2, 1.4, 9.2, 6.9, 9.8, mats.plaster);
  bldg(10.2, 11.2, 1.4, 8.6, 9.4, 10.5, mats.wall);
  bldg(11.2, 14.2, 0.0, 9.0, 4.6, 7.7, mats.plaster); // Long Corner building
  bldg(9.4, 10.1, 0.0, 8.2, 4.5, 6.0, mats.wall);
  bldg(8.5, 9.4, 0.0, 8.2, 5.2, 6.0, mats.wall);
  // North facades (leaving Goose r:0.3..1.5 carved cleanly)
  bldg(4.5, 6.1, 0.0, 8.8, 0.3, 1.5, mats.wall);
  bldg(6.1, 10.1, 0.0, 9.4, 0.3, 2.3, mats.plaster);
  bldg(10.1, 13.5, 0.0, 9.4, 0.3, 1.5, mats.terra);
  // Outer Perimeter & South-East Kasbah block
  bldg(0.0, 0.8, -2.0, 10.6, 0.0, 16.8, mats.wall);
  bldg(0.0, 17.0, -2.0, 10.6, -0.4, 0.3, mats.wall);
  bldg(0.0, 17.0, -2.0, 10.6, 16.4, 17.0, mats.wall);
  bldg(16.0, 17.0, -2.0, 10.6, 0.0, 4.3, mats.wall);
  bldg(16.4, 17.0, -2.0, 10.6, 4.3, 5.5, mats.wall);
  bldg(16.0, 17.0, -2.0, 10.6, 5.5, 8.5, mats.wall);
  bldg(16.6, 17.0, -2.0, 10.6, 8.5, 11.8, mats.wall);
  bldg(13.1, 17.0, -2.0, 10.2, 11.8, 12.6, mats.wall);
  bldg(12.8, 17.0, -2.0, 10.2, 12.4, 16.8, mats.plaster);
  bldg(10.6, 12.8, 2.0, 9.4, 14.3, 16.8, mats.terra);
  bldg(0.8, 4.5, 2.0, 9.2, 16.0, 16.8, mats.wall);
  gBox(12.8, 13.1, 1.4, 9.0, 11.2, 12.4, mats.wall); // seals Long House SE corner

  // Callout landmarks, props, balconies, graffiti & cables
  addDust2Props({ staticGrp, mats, gx, gz, gBox, gRamp, addBox, addCyl, addCrate, addPalm, addStencil });

  // Surrounding desert plane & distant Moroccan kasbah skyline (minarets, domes, crenellated towers)
  addBox(-160, 160, -3.5, -2.1, -160, 160, mats.dune, { collide: false, castShadow: false });
  const skyline = [
    [-64, -36, 14, 18, 16], [-34, -68, 18, 16, 14], [10, -72, 22, 18, 14], [52, -64, 18, 19, 16],
    [68, -12, 16, 17, 20], [64, 34, 16, 16, 18], [-68, 24, 14, 18, 18], [0, 72, 28, 15, 14],
  ];
  for (const [bx, bz, bw, bh, bd] of skyline) {
    addBox(bx - bw * 0.5, bx + bw * 0.5, -2.1, bh, bz - bd * 0.5, bz + bd * 0.5, mats.distant, noS);
    if (Math.abs(bx) > 32 || bz < -64) addCyl(bx, bh + 1.8, bz, 0.25, bw * 0.24, 3.6, 8, mats.whiteTrim, { castShadow: false });
  }
  for (const [mx, mz, mh] of [[-48, -66, 27], [38, -70, 29], [66, 6, 25]]) {
    addBox(mx - 1.7, mx + 1.7, -2.1, mh, mz - 1.7, mz + 1.7, mats.distant, noS);
    addBox(mx - 2.1, mx + 2.1, mh - 1.2, mh + 0.4, mz - 2.1, mz + 2.1, mats.whiteTrim, noS);
    addCyl(mx, mh + 2.4, mz, 0.16, 1.5, 4.4, 8, mats.whiteTrim, { castShadow: false });
  }

  const fallbackGrp = new THREE.Group();
  mergeStaticGroup(staticGrp, fallbackGrp);
  group.add(fallbackGrp);
  swapStaticWithGlb(group, fallbackGrp, '/maps/dust2.glb');
  group.matrixAutoUpdate = false;
  group.updateMatrix();

  return {
    group, colliders, ramps,
    dummySpecs: [
      { id: 0, x: -3.8, y: 0.0, z: -20.5 }, // CT Mid crossing visible through Mid Doors gap!
      { id: 1, x: 39.0, y: 1.4, z: -12.0 }, // A Long
      { id: 2, x: 26.5, y: 3.2, z: -34.5 }, // A Platform
      { id: 3, x: 3.0, y: 2.4, z: -3.0 },   // Catwalk
      { id: 4, x: -30.5, y: 1.6, z: -29.0 }, // B Site
    ],
    spawnPoint: { x: -4.2, y: 3.6, z: 42.5, yaw: 0 },
    killY: -6.0,
    previewAnchor: { x: -4.2, y: 3.6, z: 42.5 },
    lighting: {
      bg: 0x89bad9, fogColor: 0xe8d5b8, fogDensity: 0.0024,
      hemiSky: 0xd9ecff, hemiGround: 0xc29e68, hemiInt: 1.15,
      sunColor: 0xffe6b8, sunInt: 2.8, sunPos: [46, 54, 24],
      shadowBound: 68, exposure: 1.08,
    },
  };
}
