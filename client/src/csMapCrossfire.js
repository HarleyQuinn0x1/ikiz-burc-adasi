import * as THREE from 'three';
import { getCsTextures, tiledPair, buildCsSkyDome } from './csTextures.js';
import { mergeStaticGroup } from './geoMerge.js';
import { swapStaticWithGlb } from './gltfLoader.js';

/** Half-Life 1 `crossfire` Black Mesa canyon compound (76x88m, underground tunnel, double helipad, bunker & 3F sniper deck). */
export function buildCrossfireMap() {
  const group = new THREE.Group();
  const staticGrp = new THREE.Group();
  const colliders = [];
  const ramps = [];
  const spawnPoint = { x: 0, y: 4.2, z: 27.5, yaw: 0 };
  const previewAnchor = { x: 0, y: 4.2, z: 27.5 };
  const killY = -6.0;
  const dummySpecs = [
    { id: 0, x: -9, y: 3.0, z: 0 },
    { id: 1, x: 9, y: 3.0, z: 0 },
    { id: 2, x: 0, y: 3.0, z: 8 },
    { id: 3, x: 0, y: 6.8, z: -17.5 },
    { id: 4, x: 22, y: 6.8, z: -2 },
  ];
  const lighting = {
    bg: 0x6c9dc4,
    fogColor: 0xd9a87c,
    fogDensity: 0.0028,
    hemiSky: 0xc2dfff,
    hemiGround: 0xa66444,
    hemiInt: 1.05,
    sunColor: 0xffdfb0,
    sunInt: 2.7,
    sunPos: [-40, 48, 30],
    shadowBound: 58,
    exposure: 1.06,
  };

  const ctx = getCsTextures();
  const M = (color, r = 0.88, m = 0.06, pair = null, bumpScale = 0.08, ex = {}) =>
    new THREE.MeshStandardMaterial({
      color, roughness: r, metalness: m, flatShading: true,
      ...(pair?.map ? { map: pair.map } : {}),
      ...(pair?.bumpMap ? { bumpMap: pair.bumpMap, bumpScale } : {}),
      ...ex,
    });
  const pair = (t, rx, ry) => (t?.map && t?.bump ? tiledPair(t.map, t.bump, rx, ry) : null);

  const mats = {
    rock: M(0xb36a48, 0.96, 0.02, pair(ctx.cfCanyonRock, 5, 2), 0.14),
    rockDark: M(0x8c4c34, 0.97, 0.02, pair(ctx.cfCanyonRock, 6, 3), 0.16),
    rockTop: M(0xc7825a, 0.95, 0.02, pair(ctx.cfCanyonRock, 4, 4), 0.1),
    conc: M(0xb8b8b2, 0.9, 0.05, pair(ctx.cfConcrete, 3, 2), 0.09),
    concDark: M(0x7c807c, 0.92, 0.08, pair(ctx.cfConcrete, 4, 2), 0.1),
    concLight: M(0xcecdc6, 0.88, 0.04, pair(ctx.cfConcrete, 2, 2), 0.07),
    deck: M(0x8d959b, 0.66, 0.36, pair(ctx.cfMetalDeck, 3, 3), 0.11),
    hazard: M(0xffffff, 0.72, 0.15, pair(ctx.cfHazard, 3, 1), 0.06),
    steel: M(0x464f56, 0.56, 0.62, pair(ctx.metal, 2, 2), 0.08),
    blastDoor: M(0x525a60, 0.58, 0.58, pair(ctx.cfMetalDeck, 1, 2), 0.1),
    heliPad: M(0x6d7270, 0.9, 0.04, pair(ctx.cfConcrete, 2, 2), 0.06),
    heliYellow: M(0xd6a838, 0.8, 0.05),
    milCrate: M(0x5f724d, 0.84, 0.08, pair(ctx.crate, 1, 1), 0.08),
    woodCrate: M(0x9a7549, 0.84, 0.04, pair(ctx.crate, 1, 1), 0.08),
    console: M(0x3a4248, 0.65, 0.38),
    screenGreen: M(0x38b878, 0.35, 0.05, null, 0, { emissive: 0x229958, emissiveIntensity: 0.75 }),
    screenAmber: M(0xe89c30, 0.35, 0.05, null, 0, { emissive: 0xc06818, emissiveIntensity: 0.75 }),
    nukeRed: M(0xdf2b2b, 0.28, 0.15, null, 0, { emissive: 0xcc1818, emissiveIntensity: 1.3 }),
    stripWarm: M(0xfff0cc, 0.25, 0.0, null, 0, { emissive: 0xffd58e, emissiveIntensity: 1.15 }),
    stripTunnel: M(0xf5e2ba, 0.3, 0.0, null, 0, { emissive: 0xffc970, emissiveIntensity: 0.95 }),
    dishWhite: M(0xdcded8, 0.65, 0.22),
  };

  const noS = { collide: false, castShadow: false };
  const addBox = (x1, x2, y1, y2, z1, z2, mat, o = {}) => {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minY = Math.min(y1, y2), maxY = Math.max(y1, y2);
    const minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const m = new THREE.Mesh(new THREE.BoxGeometry(maxX - minX, maxY - minY, maxZ - minZ), mat);
    m.position.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
    m.castShadow = o.castShadow ?? true;
    m.receiveShadow = o.receiveShadow ?? true;
    (o.parent || staticGrp).add(m);
    if (o.collide !== false && !o.parent) {
      const def = mat === mats.deck || mat === mats.steel || mat === mats.blastDoor ? 'metal'
        : mat === mats.milCrate || mat === mats.woodCrate ? 'wood' : 'concrete';
      colliders.push({ minX, maxX, minY, maxY, minZ, maxZ, material: o.material || def });
    }
    return m;
  };
  const addCyl = (x, y, z, rt, rb, h, seg, mat, o = {}) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
    m.position.set(x, y, z);
    m.castShadow = o.castShadow ?? false;
    m.receiveShadow = o.receiveShadow ?? true;
    staticGrp.add(m);
    return m;
  };
  const addCone = (x, y, z, r, h, seg, mat, o = {}) => {
    const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, seg), mat);
    m.position.set(x, y, z);
    m.castShadow = o.castShadow ?? false;
    m.receiveShadow = o.receiveShadow ?? true;
    staticGrp.add(m);
    return m;
  };
  const addRamp = (x1, x2, z1, z2, yLow, yHigh, axis, direction, mat = mats.concDark) => {
    const minX = Math.min(x1, x2), maxX = Math.max(x1, x2);
    const minZ = Math.min(z1, z2), maxZ = Math.max(z1, z2);
    const run = axis === 'z' ? maxZ - minZ : maxX - minX, rise = yHigh - yLow;
    const len = Math.hypot(run, rise), ang = Math.atan2(rise, run), th = 0.28;
    const cx = (minX + maxX) * 0.5, cz = (minZ + maxZ) * 0.5, cy = (yLow + yHigh) * 0.5;
    const w = axis === 'z' ? maxX - minX : len, d = axis === 'z' ? len : maxZ - minZ;
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, th, d), mat);
    m.position.set(cx, cy - th * 0.45, cz);
    m.castShadow = false; m.receiveShadow = true;
    staticGrp.add(m);
    if (axis === 'z') m.rotation.x = -direction * ang; else m.rotation.z = direction * ang;
    ramps.push({ minX, maxX, minZ, maxZ, yLow, yHigh, axis, direction });
  };
  const emitWall = (axis, f1, f2, a0, a1, y0, y1, mat, ops = [], cast = true) => {
    const sorted = [...ops].sort((a, b) => (a.c - a.w * 0.5) - (b.c - b.w * 0.5));
    let cur = a0;
    const put = (s, e, b, t, cs = cast) => {
      if (e - s < 0.08 || t - b < 0.08) return;
      if (axis === 'x') addBox(s, e, b, t, f1, f2, mat, { castShadow: cs });
      else addBox(f1, f2, b, t, s, e, mat, { castShadow: cs });
    };
    for (const op of sorted) {
      const s = Math.max(cur, op.c - op.w * 0.5), e = Math.min(a1, op.c + op.w * 0.5);
      if (s > cur) put(cur, s, y0, y1);
      if (op.y0 > y0 + 0.04) put(s, e, y0, Math.min(y1, op.y0), false);
      if (op.y1 < y1 - 0.04) put(s, e, Math.max(y0, op.y1), y1, false);
      cur = Math.max(cur, e);
    }
    if (cur < a1) put(cur, a1, y0, y1);
  };
  const addRail = (axis, fixed, a0, a1, baseY, h = 1.0) => {
    if (axis === 'x') {
      addBox(a0, a1, baseY + h - 0.06, baseY + h, fixed - 0.04, fixed + 0.04, mats.steel, noS);
      addBox(a0, a1, baseY + h * 0.48, baseY + h * 0.53, fixed - 0.03, fixed + 0.03, mats.steel, noS);
      for (let p = a0; p <= a1 + 0.01; p += Math.max(1.8, (a1 - a0) / 4)) {
        addBox(p - 0.04, p + 0.04, baseY, baseY + h, fixed - 0.04, fixed + 0.04, mats.steel, noS);
      }
    } else {
      addBox(fixed - 0.04, fixed + 0.04, baseY + h - 0.06, baseY + h, a0, a1, mats.steel, noS);
      addBox(fixed - 0.03, fixed + 0.03, baseY + h * 0.48, baseY + h * 0.53, a0, a1, mats.steel, noS);
      for (let p = a0; p <= a1 + 0.01; p += Math.max(1.8, (a1 - a0) / 4)) {
        addBox(fixed - 0.04, fixed + 0.04, baseY, baseY + h, p - 0.04, p + 0.04, mats.steel, noS);
      }
    }
  };
  const addCrate = (x, y, z, s = 1.35, mat = mats.milCrate) => {
    addBox(x - s * 0.5, x + s * 0.5, y, y + s, z - s * 0.5, z + s * 0.5, mat, { material: 'wood' });
    addBox(x - s * 0.52, x + s * 0.52, y + s * 0.85, y + s * 0.96, z - s * 0.52, z + s * 0.52, mats.steel, noS);
  };
  const addHelipad = (cx, cz) => {
    const y = 3.025, r = 4.6;
    addBox(cx - r, cx + r, 3.005, y, cz - r, cz + r, mats.heliPad, noS);
    // Yellow octagon border strips (offset above pad, zero Z-fighting)
    const yl = 3.026, yh = 3.042, w = 0.24, s = 1.95;
    addBox(cx - s, cx + s, yl, yh, cz - r + 0.2, cz - r + 0.2 + w, mats.heliYellow, noS);
    addBox(cx - s, cx + s, yl, yh, cz + r - 0.2 - w, cz + r - 0.2, mats.heliYellow, noS);
    addBox(cx - r + 0.2, cx - r + 0.2 + w, yl, yh, cz - s, cz + s, mats.heliYellow, noS);
    addBox(cx + r - 0.2 - w, cx + r - 0.2, yl, yh, cz - s, cz + s, mats.heliYellow, noS);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(3.75, yh - yl, w), mats.heliYellow);
      m.position.set(cx + sx * 3.12, (yl + yh) * 0.5, cz + sz * 3.12);
      m.rotation.y = sx * sz * Math.PI * 0.25;
      m.castShadow = false; m.receiveShadow = true;
      staticGrp.add(m);
    }
    // Bold H marking
    addBox(cx - 1.55, cx - 1.0, yl, yh, cz - 1.95, cz + 1.95, mats.heliYellow, noS);
    addBox(cx + 1.0, cx + 1.55, yl, yh, cz - 1.95, cz + 1.95, mats.heliYellow, noS);
    addBox(cx - 1.0, cx + 1.0, yl, yh, cz - 0.28, cz + 0.28, mats.heliYellow, noS);
  };

  group.add(buildCsSkyDome('crossfire'));

  // ── Solid Canyon Bedrock & Stratified Red-Ochre Perimeter Cliffs ───────────
  addBox(-52, 52, -0.5, 0.0, -58, 58, mats.rockDark, { castShadow: false });
  const cliffs = [
    [-46, -38, 0, 18, -50, 50, mats.rock], [38, 46, 0, 19, -50, 50, mats.rock],
    [-46, 46, 0, 20, -52, -44, mats.rock], [-46, 46, 0, 17, 44, 52, mats.rock],
    [-54, -44, 0, 22, -56, 56, mats.rockDark], [44, 54, 0, 23, -56, 56, mats.rockDark],
    [-54, 54, 0, 24, -60, -50, mats.rockDark], [-54, 54, 0, 22, 50, 60, mats.rockDark],
    // Stepped mesa buttresses & desert ridge caps
    [-40, -34, 0, 9, -46, -36, mats.rockTop], [34, 40, 0, 10, -46, -34, mats.rockTop],
    [-40, -34, 0, 8, 28, 46, mats.rockTop], [34, 40, 0, 9, 26, 46, mats.rockTop],
  ];
  for (const [x1, x2, y1, y2, z1, z2, mat] of cliffs) addBox(x1, x2, y1, y2, z1, z2, mat, { castShadow: false });
  // Distant canyon mesa strata bands for rich desert silhouette
  for (const [cx, cz, w, d, h] of [
    [-42, -12, 6, 18, 13], [42, 8, 6, 20, 14], [-18, -48, 22, 6, 15], [20, 48, 20, 6, 13],
  ]) {
    addBox(cx - w * 0.5, cx + w * 0.5, 0, h, cz - d * 0.5, cz + d * 0.5, mats.rockTop, { castShadow: false });
  }

  // ── Level 0: Underground Service Tunnel (x: -4..+4, z: -22..+18, Y = 0..2.7) ──
  addBox(-4.6, -4.0, 0, 3.0, -29, 16, mats.concDark, { castShadow: false });
  addBox(4.0, 4.6, 0, 3.0, -29, 16, mats.concDark, { castShadow: false });
  addBox(-4.6, -4.0, 0, 4.2, 16, 26, mats.concDark, { castShadow: false });
  addBox(4.0, 4.6, 0, 4.2, 16, 26, mats.concDark, { castShadow: false });
  addBox(-4.6, 4.6, 2.7, 3.0, -22, 16, mats.conc);
  addBox(-4.6, 4.6, 2.7, 4.2, 16, 18, mats.conc);
  // Subtle tunnel hazard floor edges + warm emissive ceiling strips (no runtime lights)
  for (let z = -18; z <= 14; z += 8) {
    addBox(-1.2, 1.2, 2.63, 2.7, z - 0.14, z + 0.14, mats.stripTunnel, noS);
    addBox(-4.0, -3.86, 0, 0.4, z - 0.3, z + 0.3, mats.hazard, noS);
    addBox(3.86, 4.0, 0, 0.4, z - 0.3, z + 0.3, mats.hazard, noS);
  }
  addBox(-4.55, -4.05, 4.2, 4.24, 18, 26, mats.hazard, noS);
  addBox(4.05, 4.55, 4.2, 4.24, 18, 26, mats.hazard, noS);
  // Smooth North ramp (z: -29..-22, Y=0->3.0) & South ramp (z: +18..+26, Y=0->4.2)
  addRamp(-4.0, 4.0, -29.0, -22.0, 0, 3.0, 'z', -1, mats.concDark);
  addRamp(-4.0, 4.0, 18.0, 26.0, 0, 4.2, 'z', 1, mats.concDark);

  // ── Level 1: Solid Courtyard & Compound Ground Slabs (Y = 3.0) ──────────────
  addBox(-38, 38, 0, 3.0, -44, -29, mats.conc, { castShadow: false });
  addBox(-38, -4.6, 0, 3.0, -29, 16, mats.conc, { castShadow: false });
  addBox(4.6, 38, 0, 3.0, -29, 16, mats.conc, { castShadow: false });
  addBox(-38, -22, 0, 3.0, 16, 44, mats.conc, { castShadow: false });
  addBox(22, 38, 0, 3.0, 16, 44, mats.conc, { castShadow: false });
  addBox(-22, 22, 0, 3.0, 40, 44, mats.conc, { castShadow: false });

  // Double Helipads + blast dividers + central RPG skirmish crates
  addHelipad(-9, 0);
  addHelipad(9, 0);
  addBox(-2.6, 2.6, 3.0, 4.1, -4.9, -4.3, mats.concDark);
  addBox(-2.6, 2.6, 3.0, 4.1, 4.3, 4.9, mats.concDark);
  addBox(-2.6, 2.6, 4.02, 4.12, -4.94, -4.26, mats.hazard, noS);
  addBox(-2.6, 2.6, 4.02, 4.12, 4.26, 4.94, mats.hazard, noS);
  addCrate(-1.3, 3.0, -0.5, 1.35, mats.milCrate);
  addCrate(1.3, 3.0, 0.5, 1.35, mats.milCrate);
  addCrate(0.0, 4.35, 0.0, 1.15, mats.woodCrate);

  // ── Level 1.5: South Fortified Satellite Bunker (Y = 4.2, Roof Y = 8.0) ─────
  addBox(-22, -4.6, 0, 4.2, 16, 40, mats.concLight, { castShadow: false });
  addBox(4.6, 22, 0, 4.2, 16, 40, mats.concLight, { castShadow: false });
  addBox(-4.6, 4.6, 0, 4.2, 26, 40, mats.concLight, { castShadow: false });
  // Courtyard -> Bunker terrace ramps (center + West/East flanks)
  addRamp(-6.0, 6.0, 11.0, 16.0, 3.0, 4.2, 'z', 1, mats.conc);
  addRamp(-22.0, -16.0, 11.0, 16.0, 3.0, 4.2, 'z', 1, mats.conc);
  addRamp(16.0, 22.0, 11.0, 16.0, 3.0, 4.2, 'z', 1, mats.conc);

  // Flanking gun-nest battlements + mortar/gun silhouettes
  addBox(-16, -11, 4.2, 5.3, 16, 16.6, mats.concDark);
  addBox(11, 16, 4.2, 5.3, 16, 16.6, mats.concDark);
  addBox(-22, -21.4, 4.2, 5.3, 16, 22, mats.concDark);
  addBox(21.4, 22, 4.2, 5.3, 16, 22, mats.concDark);
  for (const gx of [-13.5, 13.5]) {
    addCyl(gx, 4.85, 17.6, 0.22, 0.34, 1.3, 6, mats.steel);
    const bar = addBox(gx - 0.14, gx + 0.14, 5.28, 5.54, 15.8, 18.0, mats.steel, { collide: false });
    bar.rotation.x = 0.08;
  }

  // Main reinforced bunker walls & blast door entrance
  emitWall('x', 20.0, 20.7, -11, 11, 4.2, 8.0, mats.concDark, [
    { c: 0, w: 6.4, y0: 4.2, y1: 7.2 },
    { c: -8.2, w: 2.8, y0: 4.2, y1: 6.8 }, { c: 8.2, w: 2.8, y0: 4.2, y1: 6.8 },
    { c: -5.35, w: 1.7, y0: 5.4, y1: 6.5 }, { c: 5.35, w: 1.7, y0: 5.4, y1: 6.5 },
  ]);
  addBox(-3.4, 3.4, 7.2, 7.52, 19.86, 20.12, mats.hazard, noS);
  addBox(-3.55, -3.2, 4.2, 7.52, 19.86, 20.12, mats.hazard, noS);
  addBox(3.2, 3.55, 4.2, 7.52, 19.86, 20.12, mats.hazard, noS);
  addBox(-4.4, -3.25, 4.2, 7.15, 20.7, 21.1, mats.blastDoor, noS);
  addBox(3.25, 4.4, 4.2, 7.15, 20.7, 21.1, mats.blastDoor, noS);
  emitWall('z', -11.0, -10.3, 20.7, 37.3, 4.2, 8.0, mats.concDark, [{ c: 22.8, w: 2.6, y0: 4.2, y1: 6.8 }]);
  emitWall('z', 10.3, 11.0, 20.7, 37.3, 4.2, 8.0, mats.concDark, [{ c: 22.8, w: 2.6, y0: 4.2, y1: 6.8 }]);
  addBox(-11, 11, 4.2, 8.0, 37.3, 38.0, mats.concDark);
  // Bunker roof slab (Y = 7.7..8.0) + warm interior strips
  addBox(-11.3, 11.3, 7.7, 8.0, 19.8, 38.2, mats.conc);
  for (const lz of [24, 30, 35]) addBox(-3.2, 3.2, 7.62, 7.7, lz - 0.16, lz + 0.16, mats.stripWarm, noS);
  // Iconic Red Airstrike / Nuke Control Console + side CRT banks
  addBox(-1.4, 1.4, 4.2, 5.2, 35.1, 36.8, mats.console);
  addBox(-1.42, 1.42, 5.05, 5.22, 35.02, 35.2, mats.hazard, noS);
  addCyl(0, 5.38, 35.8, 0.34, 0.42, 0.36, 8, mats.nukeRed, { castShadow: false });
  addCyl(0, 6.45, 36.35, 0.08, 0.08, 2.2, 6, mats.steel);
  addBox(-0.22, 0.22, 7.25, 7.55, 36.15, 36.55, mats.nukeRed, noS);
  for (const bx of [-6.4, 3.4]) {
    addBox(bx, bx + 3.0, 4.2, 5.25, 35.4, 36.9, mats.console);
    addBox(bx + 0.25, bx + 1.35, 5.25, 5.85, 35.6, 36.4, mats.screenGreen, noS);
    addBox(bx + 1.65, bx + 2.75, 5.25, 5.85, 35.6, 36.4, mats.screenAmber, noS);
  }
  // Rear exterior access ramps onto Bunker Roof (Y = 4.2 -> 8.0) + bridge landings
  addRamp(-16.0, -12.0, 24.0, 36.0, 4.2, 8.0, 'z', -1, mats.deck);
  addRamp(12.0, 16.0, 24.0, 36.0, 4.2, 8.0, 'z', -1, mats.deck);
  addBox(-16.0, -11.3, 7.7, 8.0, 20.0, 24.0, mats.deck);
  addBox(11.3, 16.0, 7.7, 8.0, 20.0, 24.0, mats.deck);
  // Bunker roof steel guardrails + Satellite Dish & Radar Mast (x=+7, z=+33)
  addRail('x', 20.0, -11, 11, 8.0);
  addRail('x', 38.0, -11, 11, 8.0);
  addRail('z', -11.1, 24.2, 38.0, 8.0);
  addRail('z', 11.1, 24.2, 38.0, 8.0);
  addBox(5.8, 8.2, 8.0, 8.5, 31.8, 34.2, mats.concDark);
  addCyl(7.0, 9.6, 33.0, 0.35, 0.5, 2.2, 8, mats.steel);
  const dish = addCyl(7.0, 11.3, 32.5, 2.4, 0.55, 0.85, 10, mats.dishWhite, { castShadow: true });
  dish.rotation.x = -0.68;
  addCyl(7.0, 12.1, 31.7, 0.08, 0.12, 1.8, 6, mats.steel);
  addCyl(7.0, 12.85, 31.2, 0.16, 0.16, 0.25, 6, mats.nukeRed);
  addCyl(-7.6, 10.6, 34.0, 0.12, 0.24, 5.2, 6, mats.steel);
  addCone(-7.6, 13.4, 34.0, 0.3, 0.6, 6, mats.nukeRed);

  // ── North Warehouse & Side Wings (1F: Y=3.0, 2F: Y=6.8, 3F: Y=10.2) ─────────
  emitWall('x', -16.6, -16.0, -22, 22, 3.0, 6.8, mats.conc, [
    { c: -14, w: 5.0, y0: 3.0, y1: 6.1 }, { c: 0, w: 7.4, y0: 3.0, y1: 6.0 }, { c: 14, w: 5.0, y0: 3.0, y1: 6.1 },
  ]);
  addBox(-3.9, 3.9, 6.0, 6.32, -16.04, -15.86, mats.hazard, noS);
  addBox(-34, 34, 3.0, 10.4, -40.0, -39.4, mats.concDark);
  for (const cx of [-10, 10]) for (const cz of [-28, -34]) addBox(cx - 0.55, cx + 0.55, 3.0, 6.5, cz - 0.55, cz + 0.55, mats.concDark);
  addCrate(-17.5, 3.0, -24.5, 1.45, mats.milCrate); addCrate(-17.5, 4.45, -24.5, 1.2, mats.woodCrate);
  addCrate(17.5, 3.0, -24.5, 1.45, mats.milCrate); addCrate(11.0, 3.0, -36.5, 1.35, mats.woodCrate);

  // West & East Wing 1F outer walls + courtyard-facing walls w/ windows
  addBox(-34.0, -33.4, 3.0, 10.2, -39.4, 14.0, mats.concDark);
  addBox(33.4, 34.0, 3.0, 10.2, -39.4, 14.0, mats.concDark);
  emitWall('x', 13.4, 14.0, -33.4, -22.0, 3.0, 6.8, mats.conc, [{ c: -28, w: 3.8, y0: 3.0, y1: 6.1 }]);
  emitWall('x', 13.4, 14.0, 22.0, 33.4, 3.0, 6.8, mats.conc, [{ c: 28, w: 3.8, y0: 3.0, y1: 6.1 }]);
  const wingWin = [{ c: 8, w: 3.8, y0: 3.0, y1: 6.0 }, { c: -2, w: 3.6, y0: 4.1, y1: 5.6 }, { c: -9, w: 3.6, y0: 4.1, y1: 5.6 }];
  emitWall('z', -22.6, -22.0, -16.0, 13.4, 3.0, 6.8, mats.conc, wingWin);
  emitWall('z', 22.0, 22.6, -16.0, 13.4, 3.0, 6.8, mats.conc, wingWin);

  // 2F North Control Office floor (Y = 6.5..6.8) + sniper balconies
  addBox(-22, 22, 6.5, 6.8, -39.4, -16.0, mats.concLight);
  addBox(-22, 22, 6.5, 6.8, -16.0, -15.6, mats.concDark, noS);
  emitWall('x', -16.6, -16.0, -22, 22, 6.8, 10.4, mats.conc, [
    { c: -11, w: 6.8, y0: 7.9, y1: 9.6 }, { c: 0, w: 7.8, y0: 7.85, y1: 9.65 }, { c: 11, w: 6.8, y0: 7.9, y1: 9.6 },
  ]);
  addBox(-22.2, 7.8, 10.1, 10.45, -39.4, -16.0, mats.concDark, { castShadow: false });
  addBox(7.8, 14.0, 10.1, 10.45, -24.0, -16.0, mats.concDark, { castShadow: false });
  addBox(7.8, 14.0, 10.1, 10.45, -39.4, -32.0, mats.concDark, { castShadow: false });
  // West & East Wing 2F slabs (leaving stair cutouts open at x: ±26..±32, z: -10..+2)
  addBox(-33.4, -22.0, 6.5, 6.8, -39.4, -10.0, mats.concLight);
  addBox(-33.4, -32.0, 6.5, 6.8, -10.0, 2.0, mats.concLight);
  addBox(-26.0, -22.0, 6.5, 6.8, -10.0, 2.0, mats.concLight);
  addBox(-33.4, -22.0, 6.5, 6.8, 2.0, 10.0, mats.concLight);
  addBox(22.0, 33.4, 6.5, 6.8, -39.4, -10.0, mats.concLight);
  addBox(32.0, 33.4, 6.5, 6.8, -10.0, 2.0, mats.concLight);
  addBox(22.0, 26.0, 6.5, 6.8, -10.0, 2.0, mats.concLight);
  addBox(22.0, 33.4, 6.5, 6.8, 2.0, 10.0, mats.concLight);
  // Smooth interior Wing ramps to 2F
  addRamp(-32.0, -26.0, -10.0, 2.0, 3.0, 6.8, 'z', -1, mats.deck);
  addRamp(26.0, 32.0, -10.0, 2.0, 3.0, 6.8, 'z', -1, mats.deck);
  // Upper sniper balconies overlooking the double helipads
  addBox(-22.0, -20.0, 6.5, 6.8, -16.0, 10.0, mats.deck);
  addBox(20.0, 22.0, 6.5, 6.8, -16.0, 10.0, mats.deck);
  addBox(-20.4, -20.0, 6.8, 7.65, -16.0, 10.0, mats.concDark);
  addBox(20.0, 20.4, 6.8, 7.65, -16.0, 10.0, mats.concDark);
  addRail('z', -20.2, -16.0, 10.0, 7.65, 0.45);
  addRail('z', 20.2, -16.0, 10.0, 7.65, 0.45);
  addRail('x', 10.0, -33.4, -20.0, 6.8);
  addRail('x', 10.0, 20.0, 33.4, 6.8);

  // Subtle warm ceiling light strips inside North Warehouse & Side Wings
  for (const lz of [-30, -22]) addBox(-16, -6, 6.42, 6.5, lz - 0.14, lz + 0.14, mats.stripWarm, noS);
  for (const lz of [-30, -22]) addBox(6, 16, 6.42, 6.5, lz - 0.14, lz + 0.14, mats.stripWarm, noS);
  addBox(-29, -27, 6.42, 6.5, -12, -11.7, mats.stripWarm, noS);
  addBox(27, 29, 6.42, 6.5, -12, -11.7, mats.stripWarm, noS);

  // ── Level 3: North-East Sniper Watchtower / Roof Deck (Y = 10.2) ───────────
  addBox(14.0, 30.0, 9.9, 10.2, -36.0, -22.0, mats.deck);
  addRamp(8.0, 14.0, -32.0, -24.0, 6.8, 10.2, 'x', 1, mats.deck);
  addBox(14.0, 30.0, 10.2, 11.15, -22.5, -22.0, mats.concDark);
  addBox(29.5, 30.0, 10.2, 11.15, -36.0, -22.5, mats.concDark);
  addBox(14.0, 14.5, 10.2, 11.15, -36.0, -32.0, mats.concDark);
  addBox(14.0, 14.5, 10.2, 11.15, -24.0, -22.5, mats.concDark);
  addCyl(27.8, 13.0, -34.0, 0.1, 0.2, 5.6, 6, mats.steel);
  addCone(27.8, 16.0, -34.0, 0.28, 0.55, 6, mats.nukeRed);
  addCrate(24.5, 10.2, -26.5, 1.35, mats.milCrate);

  const fallbackGrp = new THREE.Group();
  mergeStaticGroup(staticGrp, fallbackGrp);
  group.add(fallbackGrp);
  swapStaticWithGlb(group, fallbackGrp, '/maps/crossfire.glb');
  return { group, colliders, ramps, dummySpecs, spawnPoint, killY, previewAnchor, lighting };
}
