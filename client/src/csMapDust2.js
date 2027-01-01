import * as THREE from 'three';
import { getCsTextures, tiledPair, buildCsSkyDome } from './csTextures.js';
import { mergeStaticGroup } from './geoMerge.js';

/** Faithful 1:1 de_dust2 (96x106m, x:-48..48, z:-60..46) with solid floors, smooth ramps & Moroccan skyline. */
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
    plaster: pbr(0xf2e1c4, 0.90, 0.02, tiledPair(ctx.plaster.map, ctx.plaster.bump, 3, 2), 0.07),
    terra: pbr(0xd8a88a, 0.90, 0.02, tiledPair(ctx.terracotta.map, ctx.terracotta.bump, 2, 2), 0.07),
    trim: pbr(0xcab086, 0.88, 0.02, tiledPair(ctx.d2Sandstone.map, ctx.d2Sandstone.bump, 2, 1), 0.06),
    door: pbr(0xffffff, 0.82, 0.10, tiledPair(ctx.d2Timber.map, ctx.d2Timber.bump, 1, 1), 0.12),
    crate: pbr(0xe8d4b4, 0.84, 0.04, tiledPair(ctx.crate.map, ctx.crate.bump, 1, 1), 0.09),
    milCrate: pbr(0x7c8a66, 0.84, 0.06, tiledPair(ctx.crate.map, ctx.crate.bump, 1, 1), 0.08),
    sandbag: pbr(0xebd8b8, 0.95, 0.02, tiledPair(ctx.sandbags.map, ctx.sandbags.bump, 2, 1), 0.13),
    iron: pbr(0x3a3734, 0.58, 0.65, null, 0),
    carBody: pbr(0x8e8068, 0.62, 0.34, null, 0),
    carAlt: pbr(0x5b6a72, 0.62, 0.34, null, 0),
    carGlass: pbr(0x283842, 0.18, 0.55, null, 0),
    tire: pbr(0x1e2022, 0.94, 0.04, null, 0),
    palmTrunk: pbr(0x78583c, 0.92, 0.02, null, 0),
    palmLeaf: pbr(0x526e3c, 0.88, 0.02, null, 0),
    stencil: pbr(0x9e3a32, 0.82, 0.02, null, 0),
    lampGlow: pbr(0xffe4b0, 0.4, 0, null, 0, { emissive: 0xffd088, emissiveIntensity: 1.1 }),
    awning: pbr(0xa86448, 0.92, 0.02, null, 0),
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

  const addFloor = (x1, x2, z1, z2, yTop, mat = mats.sand, yBot = -2.0) =>
    addBox(x1, x2, yBot, yTop, z1, z2, mat, { castShadow: false, receiveShadow: true, material: mat === mats.sand ? 'sand' : 'stone' });

  const addRamp = (x1, x2, z1, z2, yLow, yHigh, axis, direction, mat = mats.sandTile, skirt = true) => {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2), minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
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
    addBox(x - 1.05, x + 1.05, y, y + 0.55, z - 1.05, z + 1.05, mats.trim, { material: 'stone' });
    addBox(x - 0.85, x + 0.85, y + 0.5, y + 0.58, z - 0.85, z + 0.85, mats.sand, { collide: false, castShadow: false });
    addCyl(x, y + 0.55 + h * 0.5, z, 0.16, 0.28, h, 6, mats.palmTrunk, { castShadow: true });
    const ty = y + 0.55 + h;
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const g = new THREE.Group(); g.position.set(x, ty, z); g.rotation.y = a; staticGrp.add(g);
      const frond = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 2.35), mats.palmLeaf);
      frond.position.set(0, -0.18, 1.15); frond.rotation.x = 0.28; frond.castShadow = true; g.add(frond);
    }
  };

  const addCar = (x, y, z, alongZ = true, mat = mats.carBody) => {
    const hw = alongZ ? 1.15 : 2.35, hd = alongZ ? 2.35 : 1.15;
    addBox(x - hw, x + hw, y, y + 0.92, z - hd, z + hd, mat, { material: 'metal' });
    const cw = alongZ ? 1.02 : 1.22, cd = alongZ ? 1.22 : 1.02;
    addBox(x - cw, x + cw, y + 0.92, y + 1.56, z - cd, z + cd, mat, { material: 'metal', castShadow: false });
    const gw = alongZ ? 0.92 : 1.25, gd = alongZ ? 1.25 : 0.92;
    addBox(x - gw, x + gw, y + 1.02, y + 1.46, z - gd, z + gd, mats.carGlass, { collide: false, castShadow: false });
    const offs = alongZ
      ? [[-hw - 0.05, -1.45], [hw + 0.05, -1.45], [-hw - 0.05, 1.45], [hw + 0.05, 1.45]]
      : [[-1.45, -hd - 0.05], [1.45, -hd - 0.05], [-1.45, hd + 0.05], [1.45, hd + 0.05]];
    for (const [ox, oz] of offs) {
      addCyl(x + ox, y + 0.36, z + oz, 0.36, 0.36, 0.22, 8, mats.tire, alongZ ? { rotZ: Math.PI * 0.5 } : { rotX: Math.PI * 0.5 });
    }
  };

  const addStencil = (cx, y, cz, letter, rotY = 0) => {
    const g = new THREE.Group(); g.position.set(cx, y, cz); g.rotation.y = rotY; staticGrp.add(g);
    const b = (px, py, w, h) => addBox(px - w * 0.5, px + w * 0.5, py - h * 0.5, py + h * 0.5, -0.025, 0.025, mats.stencil, { parent: g, collide: false, castShadow: false, receiveShadow: false });
    if (letter === 'A') { b(-0.55, 0, 0.26, 1.9); b(0.55, 0, 0.26, 1.9); b(0, 0.82, 1.32, 0.26); b(0, -0.05, 1.12, 0.24); }
    else { b(-0.5, 0, 0.26, 1.9); b(0.05, 0.82, 1.08, 0.24); b(0.05, 0, 1.08, 0.22); b(0.05, -0.82, 1.08, 0.24); b(0.52, 0.42, 0.24, 0.82); b(0.52, -0.42, 0.24, 0.82); }
  };

  const addCornice = (x1, x2, y, z1, z2) =>
    addBox(x1 - 0.14, x2 + 0.14, y, y + 0.28, z1 - 0.14, z2 + 0.14, mats.trim, { collide: false, castShadow: false });

  const noS = { collide: false, castShadow: false };
  group.add(buildCsSkyDome('dust2'));

  // ── T SPAWN, EAST STREET, OUTSIDE LONG & OUTSIDE B ──
  addFloor(-46, -4, 30, 46, 3.0, mats.sandTile);
  addRamp(-4, 14, 30, 44, 1.8, 3.0, 'x', -1, mats.sand);
  addRamp(-4, 4, 16, 30, 2.2, 3.0, 'z', 1, mats.sandTile);
  addFloor(14, 46, 16, 46, 1.8, mats.sand);
  addRamp(-44, -32, 20, 30, 2.0, 3.0, 'z', 1, mats.sand);
  addFloor(-46, -26, 6, 20, 2.0, mats.sand);
  addFloor(-32, -26, 20, 30, 2.0, mats.sand);
  addFloor(-46, -44, 20, 30, 2.0, mats.sand);
  addFloor(-26, -18, 6, 16, 2.0, mats.sand);
  addRamp(-18, -14, 6, 16, 2.0, 2.2, 'x', 1, mats.sand);
  addRamp(4, 14, 16, 24, 1.8, 2.2, 'x', -1, mats.sand);

  // T-Spawn Mid sniper overlook parapet (clear sightline straight through Mid Doors gap)
  addBox(-11.2, -4.2, 3.0, 3.92, 29.5, 30.1, mats.trim);
  addBox(-28, -11.2, 2.0, 8.6, 28.0, 30.2, mats.plaster); addCornice(-28, -11.2, 8.6, 28.0, 30.2);
  addBox(-28, -14, 2.0, 8.2, 16.0, 28.0, mats.wall); addCornice(-28, -14, 8.2, 16.0, 28.0);
  addBox(4, 14, 1.8, 8.4, 24.0, 30.0, mats.terra); addCornice(4, 14, 8.4, 24.0, 30.0);
  addBox(38, 46, 1.8, 9.2, 16.0, 44.0, mats.plaster); addCornice(38, 46, 9.2, 16.0, 44.0);
  addCrate(-24, 3.0, 38, 1.5, mats.crate); addCrate(-24, 3.0, 36.4, 1.4, mats.milCrate);
  addPalm(-22, 2.0, 12.5, 5.2);
  addPalm(19, 1.8, 23, 5.6);

  // ── MID LANE: SUICIDE, TOP MID, MID SLOPE, X-BOX, MID DOORS, CT MID ──
  addFloor(-11, -5, 20, 30, 1.4, mats.sand);
  addRamp(-11, -5, 14, 20, 1.4, 2.2, 'z', -1, mats.sand);
  addBox(-14, -11, 1.4, 8.2, 16.0, 29.5, mats.wall);
  addBox(-5.0, -4.0, 1.4, 3.85, 16.0, 30.0, mats.trim);
  addFloor(-14, 6, 4, 16, 2.2, mats.sand);
  addFloor(-14, -11, -22, 4, 2.2, mats.sand);
  addFloor(-1, 6, -22, 4, 2.2, mats.sand);
  addRamp(-11, -1, -22, 4, 0.4, 2.2, 'z', 1, mats.sand);
  addPalm(-12.5, 2.2, 11.2, 4.8);
  // Iconic X-Box + climbable step box beside Catwalk
  addCrate(-2.35, 1.0, -10.35, 2.2, mats.crate, 1.25);
  addBox(-3.5, -1.2, 0.9, 1.66, -9.2, -8.2, mats.crate, { material: 'wood' });
  // Mid West wall with Lower Tunnels arch opening (z:-18..-12)
  addBox(-14, -11, 0.4, 8.4, -22.2, -18.0, mats.wall);
  addBox(-14, -11, 0.4, 8.4, -12.0, 4.0, mats.plaster); addCornice(-14, -11, 8.4, -12.0, 4.0);
  addBox(-14, -11, 3.8, 8.4, -18.0, -12.0, mats.wall);
  // Mid Double Doors (z=-22) with iconic 0.95m center sniper gap (x:-6.4..-5.45)
  addBox(-11.0, -6.4, 0.4, 4.3, -22.25, -21.75, mats.door, { material: 'wood' });
  addBox(-5.45, -1.0, 0.4, 4.3, -22.25, -21.75, mats.door, { material: 'wood' });
  addBox(-11.5, -0.5, 4.3, 8.5, -22.6, -21.4, mats.wall); addCornice(-11.5, -0.5, 8.5, -22.6, -21.4);
  addBox(-1.0, 0.2, 0.0, 8.5, -22.6, -21.4, mats.trim);
  // CT Mid & CT Spawn (Y=0.0)
  addRamp(-11, -1, -24, -22, 0.0, 0.4, 'z', 1, mats.sand);
  addFloor(-14, 20, -56, -24, 0.0, mats.sandTile);
  addFloor(-14, 2, -24, -22, 0.0, mats.sandTile);
  addCrate(-7.5, 0.0, -35.0, 1.4, mats.sandbag);
  addBox(0, 20, 0.0, 9.0, -56.0, -54.0, mats.plaster); addCornice(0, 20, 9.0, -56.0, -54.0);
  // Elevator corner crates in CT Spawn
  addCrate(18.0, 0.0, -45.6, 1.35, mats.milCrate);
  addCrate(18.0, 1.35, -45.6, 1.2, mats.crate);

  // ── CATWALK, A SHORT OVERPASS & A SITE ──
  addRamp(2, 6, -6, 4, 2.2, 2.8, 'z', -1, mats.sandTile);
  addBox(0, 6, 2.55, 2.80, -28, -6, mats.sandTile);
  addBox(-0.25, 0.35, 2.8, 3.72, -28, -12.0, mats.trim);
  addBox(-0.25, 0.35, 2.8, 3.72, -8.8, -6.0, mats.trim);
  addBox(6, 20, 2.55, 2.80, -36, -28, mats.sandTile);
  addBox(0, 14, 2.8, 3.75, -36.5, -35.9, mats.trim);
  addBox(0, 6, 2.55, 2.80, -36, -28, mats.sandTile);
  // Overpass support pillars flanking CT Mid cleanly
  addBox(0.0, 1.2, 0.0, 2.55, -28.0, -26.8, mats.wall);
  addBox(5.2, 6.4, 0.0, 2.55, -28.0, -26.8, mats.wall);
  addBox(0.0, 1.2, 0.0, 2.55, -36.0, -34.8, mats.wall);
  addBox(5.2, 6.4, 0.0, 2.55, -36.0, -34.8, mats.wall);
  // A Short ramp rising onto A Site West landing (headroom >= 2.55m over CT Spawn)
  addRamp(14, 20, -44, -36, 2.8, 3.2, 'z', -1, mats.sandTile, false);
  addBox(14, 20, 2.85, 3.2, -48, -44, mats.sandTile);
  // Divider building between Catwalk & A Long
  addBox(6, 26, 1.4, 8.6, -28, 4, mats.plaster); addCornice(6, 26, 8.6, -28, 4);
  addBox(20, 26, 1.4, 7.6, -36, -28, mats.terra); addCornice(20, 26, 7.6, -36, -28);
  addBox(14, 20, 3.2, 9.2, -56, -48, mats.wall);
  // Bombsite A (Y=3.2) + Default crates + Goose corner + CT Ramp (0.0->1.4) + A Ramp (1.4->3.2)
  addFloor(20, 40, -56, -44, 3.2, mats.sandTile);
  addFloor(40, 46, -56, -44, 3.2, mats.sandTile);
  addRamp(30, 40, -44, -34, 1.4, 3.2, 'z', -1, mats.sandTile);
  addRamp(20, 30, -43, -36, 0.0, 1.4, 'x', 1, mats.sandTile);
  addFloor(20, 30, -44, -43, 1.4, mats.sand);
  addBox(19.4, 20.0, 0.0, 3.2, -56, -44, mats.wall);
  // A Default crates & corner cover
  addCrate(28.5, 3.2, -45.5, 1.65, mats.crate, 1.75);
  addCrate(26.8, 3.2, -45.6, 1.25, mats.milCrate, 1.15);
  addCrate(36.8, 3.2, -45.6, 1.35, mats.crate);
  addCrate(35.0, 3.2, -52.5, 1.25, mats.sandbag, 1.0);
  addStencil(31.0, 5.2, -55.85, 'A', 0);

  // ── A LONG, BEDROOM (LONG HOUSE), LONG DOORS & PIT ──
  addFloor(22, 38, 4, 16, 1.4, mats.sandTile);
  addRamp(24, 30, 14, 18, 1.4, 1.8, 'z', 1, mats.sand);
  // Bedroom walls + vaulted roof (Y=5.2..5.6) + Long Double Doors (z=4, x:30..36)
  addBox(21.2, 22.0, 1.4, 5.6, 4.0, 16.2, mats.wall);
  addBox(38.0, 38.8, 1.4, 5.6, 4.0, 16.2, mats.wall);
  addBox(21.2, 24.0, 1.4, 5.6, 15.4, 16.2, mats.plaster);
  addBox(30.0, 38.8, 1.4, 5.6, 15.4, 16.2, mats.plaster);
  addBox(24.0, 30.0, 4.4, 5.6, 15.4, 16.2, mats.wall);
  addBox(21.2, 30.0, 1.4, 5.6, 3.5, 4.3, mats.plaster);
  addBox(36.0, 38.8, 1.4, 5.6, 3.5, 4.3, mats.plaster);
  addBox(30.0, 36.0, 4.6, 5.6, 3.5, 4.3, mats.wall);
  addBox(21.0, 39.0, 5.2, 5.65, 3.5, 16.3, mats.trim);
  addBox(29.8, 30.15, 1.4, 4.6, 2.2, 3.9, mats.door, { rotY: 0.48, material: 'wood' });
  addBox(35.85, 36.2, 1.4, 4.6, 2.2, 3.9, mats.door, { rotY: -0.48, material: 'wood' });
  addBox(29.5, 30.5, 4.95, 5.18, 9.2, 10.6, mats.lampGlow, noS);
  // A Long Corridor, Pit & A Car
  addFloor(26, 38, -34, 4, 1.4, mats.sand);
  addFloor(26, 30, -36, -34, 1.4, mats.sand);
  addFloor(38, 46, -34, -8, 1.4, mats.sand);
  addFloor(40, 46, -44, -34, 1.4, mats.sand);
  addFloor(38, 46, 0, 6, -0.3, mats.sand);
  addRamp(38, 46, -8, 0, -0.3, 1.4, 'z', -1, mats.sand);
  addCrate(39.4, -0.3, 1.5, 1.45, mats.crate, 1.65);
  addBox(38.0, 46.0, -0.3, 5.8, 6.0, 7.0, mats.wall);
  addCar(42.5, 1.4, -26.0, true, mats.carBody);
  addBox(30.0, 38.0, 4.5, 5.4, 2.5, 3.6, mats.awning, { collide: false, rotX: 0.35 });

  // ── B TUNNELS (UPPER & LOWER), MID-TO-B & BOMBSITE B ──
  addFloor(-44, -28, -34, 6, 2.0, mats.sandTile);
  addBox(-44.8, -44.0, 2.0, 5.8, -34, 6, mats.wall);
  addBox(-28.8, -28.0, 2.0, 5.8, -10, 6, mats.wall);
  addBox(-28.8, -28.0, 2.0, 5.8, -34, -20, mats.wall);
  addBox(-44.8, -40.0, 2.0, 5.8, 5.2, 6.0, mats.wall);
  addBox(-32.0, -28.0, 2.0, 5.8, 5.2, 6.0, mats.wall);
  addBox(-40.0, -32.0, 4.8, 5.8, 5.2, 6.0, mats.wall);
  addBox(-44.8, -39.0, 2.0, 5.8, -34.8, -33.8, mats.wall);
  addBox(-31.0, -28.0, 2.0, 5.8, -34.8, -33.8, mats.wall);
  addBox(-39.0, -31.0, 4.8, 5.8, -34.8, -33.8, mats.wall);
  addBox(-45.0, -28.0, 5.4, 5.85, -34.8, 6.2, mats.trim);
  for (const rz of [-28, -20, -12, -4, 3]) {
    addBox(-44.0, -28.8, 5.05, 5.4, rz - 0.35, rz + 0.35, mats.wall, noS);
    addBox(-37.0, -35.0, 5.22, 5.4, rz + 2.8, rz + 4.1, mats.lampGlow, noS);
  }
  addCrate(-41.0, 2.0, -8.0, 1.45, mats.crate);
  addCrate(-32.2, 2.0, -24.5, 1.4, mats.milCrate);
  // Lower Tunnels connecting Mid West arch smoothly into Upper Tunnels
  addFloor(-16, -11, -20, -10, 0.85, mats.sandTile);
  addRamp(-28, -16, -20, -10, 0.85, 2.0, 'x', -1, mats.sandTile);
  addBox(-28.0, -14.0, 0.4, 5.4, -20.8, -20.0, mats.wall);
  addBox(-28.0, -14.0, 0.4, 5.4, -10.0, -9.2, mats.wall);
  addBox(-28.8, -13.8, 5.0, 5.45, -20.8, -9.2, mats.trim);
  addBox(-22.5, -20.8, 4.82, 5.0, -15.6, -14.4, mats.lampGlow, noS);
  // Solid block between Lower Tunnels and Mid-to-B
  addBox(-28, -14, 0.0, 8.6, -34, -20.8, mats.terra); addCornice(-28, -14, 8.6, -34, -20.8);
  // Mid-to-B courtyard & ramp (CT Mid Y=0.0 -> B Doors plaza Y=1.6)
  addRamp(-24, -14, -46, -34, 0.0, 1.6, 'x', -1, mats.sand);
  addFloor(-28, -24, -58, -34, 1.6, mats.sand);
  addFloor(-24, -14, -58, -46, 1.6, mats.sand);
  addBox(-14.6, -14.0, 0.0, 8.6, -58.0, -46.0, mats.plaster); addCornice(-14.6, -14.0, 8.6, -58.0, -46.0);
  addBox(-15.2, -14.0, 4.6, 8.2, -46.0, -34.0, mats.wall);
  addCrate(-20.4, 0.7, -38.0, 1.45, mats.crate);
  addCrate(-26.8, 1.6, -47.0, 1.15, mats.crate, 0.6);
  // Bombsite B (Y=1.6) + Back Plat (Y=2.6) + Double Doors + Window + Big Box + B Car
  addFloor(-46, -28, -58, -34, 1.6, mats.sand);
  addRamp(-39, -31, -36, -34, 1.6, 2.0, 'z', -1, mats.sandTile);
  addFloor(-46, -39, -58, -46, 2.6, mats.sandTile, 1.6);
  addRamp(-46, -39, -46, -41, 1.6, 2.6, 'z', -1, mats.sandTile);
  addBox(-28.8, -28.0, 1.6, 8.4, -58.0, -49.0, mats.wall);
  addBox(-28.8, -28.0, 1.6, 2.6, -49.0, -45.0, mats.wall); // B Window sill
  addBox(-28.8, -28.0, 4.6, 8.4, -49.0, -45.0, mats.wall);
  addBox(-28.8, -28.0, 1.6, 8.4, -45.0, -42.0, mats.wall);
  addBox(-28.8, -28.0, 4.6, 8.4, -42.0, -38.0, mats.wall);
  addBox(-28.8, -28.0, 1.6, 8.4, -38.0, -34.0, mats.wall);
  addBox(-28.5, -28.15, 1.6, 4.6, -42.1, -40.7, mats.door, { rotY: -0.5, material: 'wood' });
  addBox(-28.5, -28.15, 1.6, 4.6, -39.3, -37.9, mats.door, { rotY: 0.5, material: 'wood' });
  addCrate(-30.0, 1.6, -47.0, 1.15, mats.crate, 0.55);
  addCrate(-35.0, 1.6, -50.2, 2.1, mats.crate, 2.0);
  addCrate(-33.1, 1.6, -49.6, 1.3, mats.milCrate, 1.25);
  addCar(-43.0, 1.6, -38.0, true, mats.carAlt);
  addStencil(-37.0, 3.8, -57.85, 'B', 0);

  // ── OUTER PERIMETER WALLS & MOROCCAN SKYLINE SILHOUETTE ──
  addBox(-48, 48, -2, 10.6, 44, 46.5, mats.wall); addCornice(-48, 48, 10.6, 44, 46.5);
  addBox(-48, 48, -2, 10.2, -60.5, -58, mats.wall); addCornice(-48, 48, 10.2, -60.5, -58);
  addBox(-48.5, -46, -2, 10.4, -60.5, 46.5, mats.wall); addCornice(-48.5, -46, 10.4, -60.5, 46.5);
  addBox(46, 48.5, -2, 10.4, -60.5, 46.5, mats.wall); addCornice(46, 48.5, 10.4, -60.5, 46.5);

  // Surrounding desert plane & distant low-poly Moroccan domes, minarets & dunes
  addBox(-150, 150, -3.5, -2.1, -150, 150, mats.dune, { collide: false, castShadow: false });
  const skyline = [
    [-58, -42, 14, 18, 16], [-32, -74, 16, 15, 12], [8, -78, 22, 17, 14], [48, -70, 18, 19, 16],
    [64, -18, 16, 16, 20], [60, 28, 14, 15, 18], [-62, 18, 14, 17, 18], [0, 62, 26, 14, 14],
  ];
  for (const [bx, bz, bw, bh, bd] of skyline) {
    addBox(bx - bw * 0.5, bx + bw * 0.5, -2.1, bh, bz - bd * 0.5, bz + bd * 0.5, mats.distant, noS);
    if (Math.abs(bx) > 30 || bz < -70) {
      addCyl(bx, bh + 1.8, bz, 0.2, bw * 0.26, 3.6, 8, mats.trim, { castShadow: false });
    }
  }
  for (const [mx, mz, mh] of [[-46, -72, 26], [34, -76, 28], [62, 4, 24]]) {
    addBox(mx - 1.6, mx + 1.6, -2.1, mh, mz - 1.6, mz + 1.6, mats.distant, noS);
    addCyl(mx, mh + 2.4, mz, 0.15, 1.8, 4.8, 8, mats.trim, { castShadow: false });
  }

  mergeStaticGroup(staticGrp, group);
  group.matrixAutoUpdate = false;
  group.updateMatrix();

  return {
    group,
    colliders,
    ramps,
    dummySpecs: [
      { id: 0, x: -6, y: 0.4, z: -20 },
      { id: 1, x: 35, y: 1.4, z: -22 },
      { id: 2, x: 28, y: 3.2, z: -48 },
      { id: 3, x: 3, y: 2.8, z: -18 },
      { id: 4, x: -36, y: 1.6, z: -46 },
    ],
    spawnPoint: { x: -8, y: 3.0, z: 36, yaw: 0 },
    killY: -6.0,
    previewAnchor: { x: -8, y: 3.0, z: 36 },
    lighting: {
      bg: 0x89bad9,
      fogColor: 0xe6d2b3,
      fogDensity: 0.0026,
      hemiSky: 0xd9ecff,
      hemiGround: 0xc29e68,
      hemiInt: 1.12,
      sunColor: 0xffe4b3,
      sunInt: 2.75,
      sunPos: [44, 52, 22],
      shadowBound: 64,
      exposure: 1.06,
    },
  };
}
