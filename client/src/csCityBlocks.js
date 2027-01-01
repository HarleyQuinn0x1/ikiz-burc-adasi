/** Modular low-poly Ruined City Island builders (zero coplanar Z-fighting, wide enterable interiors). */

export function buildIslandBase(addBox, addCyl, addCone, mats) {
  // Turquoise ocean + shoreline foam + island cliff skirt + ground plateau
  addBox(-195, 195, -5.6, -4.2, -195, 195, mats.ocean, { collide: false, castShadow: false, receiveShadow: false });
  addBox(-59, 59, -4.25, -4.12, -63, 63, mats.foam, { collide: false, castShadow: false, receiveShadow: false });
  addBox(-52, 52, -4.8, -0.25, -56, 56, mats.cliff, { castShadow: false });
  addBox(-52, 52, -0.25, 0, -56, 56, mats.ground, { castShadow: false });

  // Non-overlapping sandy beaches on all 4 sides
  addBox(-56, 56, -4.0, -2.8, -60, -56, mats.beach, { collide: false, castShadow: false });
  addBox(-56, 56, -4.0, -2.8, 56, 60, mats.beach, { collide: false, castShadow: false });
  addBox(-56, -52, -4.0, -2.8, -56, 56, mats.beach, { collide: false, castShadow: false });
  addBox(52, 56, -4.0, -2.8, -56, 56, mats.beach, { collide: false, castShadow: false });

  // Ruined perimeter seawall parapets with bombed-out gaps
  const wallSegs = [
    [-51.5, -30, -56, -54.8], [-22, -6, -56, -54.8], [6, 24, -56, -54.8], [32, 51.5, -56, -54.8],
    [-51.5, -34, 54.8, 56], [-24, -8, 54.8, 56], [8, 26, 54.8, 56], [34, 51.5, 54.8, 56],
    [-52, -50.8, -54.8, -32], [-52, -50.8, -22, 8], [-52, -50.8, 16, 54.8],
    [50.8, 52, -54.8, -36], [50.8, 52, -25, 10], [50.8, 52, 20, 54.8],
  ];
  for (const [x1, x2, z1, z2] of wallSegs) addBox(x1, x2, 0, 1.35, z1, z2, mats.concrete, { castShadow: false });

  // East ruined wooden harbor pier extending into the sea
  addBox(52, 63, -0.45, -0.05, -34.5, -26.5, mats.wood, { collide: false, castShadow: false });
  for (const px of [54.5, 58.5, 62]) for (const pz of [-34, -27]) {
    addCyl(px, -2.4, pz, 0.24, 0.28, 4.4, 6, mats.trunk, { castShadow: false });
  }

  // Cracked asphalt main boulevard + non-overlapping E/W cross streets
  addBox(-6, 6, 0.005, 0.03, -46, 39, mats.asphalt, { collide: false, castShadow: false });
  for (const [z1, z2] of [[4, 11], [-24, -19]]) {
    addBox(-48, -6, 0.005, 0.03, z1, z2, mats.asphalt, { collide: false, castShadow: false });
    addBox(6, 48, 0.005, 0.03, z1, z2, mats.asphalt, { collide: false, castShadow: false });
  }
  // Faint yellow-white center lane dashes
  for (let z = -42; z <= 35; z += 7) {
    if (z > -12 && z < -2) continue;
    addBox(-0.18, 0.18, 0.03, 0.045, z, z + 3.0, mats.lane, { collide: false, castShadow: false, receiveShadow: false });
  }
  for (const x of [-40, -30, -20, -13, 10, 18, 28, 38]) {
    addBox(x, x + 3.2, 0.03, 0.045, 7.32, 7.68, mats.lane, { collide: false, castShadow: false, receiveShadow: false });
  }

  // Distant low-poly sea stacks around the island horizon
  const stacks = [
    [-92, -46, 9, 22], [96, -38, 11, 26], [-86, 54, 8, 18], [94, 52, 10, 21],
    [-26, -102, 12, 24], [38, -98, 9, 19], [-32, 104, 10, 20], [42, 100, 12, 25],
  ];
  for (const [sx, sz, r, h] of stacks) {
    addCyl(sx, -5.2 + h * 0.5, sz, r * 0.54, r, h, 7, mats.cliff, { castShadow: false, receiveShadow: false });
    addCone(sx, -5.2 + h + 1.1, sz, r * 0.58, 2.6, 7, mats.foliage, { castShadow: false, receiveShadow: false });
  }
  // High sky clouds
  for (const [cx, cy, cz, sx, sz] of [
    [-55, 34, -48, 18, 9], [52, 36, -32, 20, 9], [-44, 38, 38, 16, 8],
    [48, 35, 44, 19, 9], [0, 41, -78, 22, 10], [8, 39, 76, 18, 9],
  ]) {
    addBox(cx - sx * 0.5, cx + sx * 0.5, cy, cy + 1.8, cz - sz * 0.5, cz + sz * 0.5, mats.cloud, { collide: false, castShadow: false, receiveShadow: false });
  }
}

export function buildRuinedBuilding(addBox, addRamp, mats, cfg) {
  const { x1, x2, z1, z2, wallMat, floors = 1, stairSide = 'w', ops = {}, roofMode = 'half', dividerZ = null } = cfg;
  const t = 0.55, h1 = 3.8, h2 = 7.2;

  const emitWall = (axis, fixed1, fixed2, aStart, aEnd, base, top, wallOps = []) => {
    const sorted = [...wallOps].sort((a, b) => (a.c - a.w * 0.5) - (b.c - b.w * 0.5));
    let cur = aStart;
    const put = (s, e, y0, y1, cast = true) => {
      if (e - s < 0.08 || y1 - y0 < 0.08) return;
      if (axis === 'x') addBox(s, e, y0, y1, fixed1, fixed2, wallMat, { castShadow: cast });
      else addBox(fixed1, fixed2, y0, y1, s, e, wallMat, { castShadow: cast });
    };
    for (const op of sorted) {
      const s = Math.max(cur, op.c - op.w * 0.5), e = Math.min(aEnd, op.c + op.w * 0.5);
      if (s > cur) put(cur, s, base, top);
      if (op.y0 > base + 0.05) put(s, e, base, Math.min(top, op.y0), false);
      if (op.y1 < top - 0.05) put(s, e, Math.max(base, op.y1), top, false);
      cur = Math.max(cur, e);
    }
    if (cur < aEnd) put(cur, aEnd, base, top);
  };

  // Ground-floor interior concrete slab
  addBox(x1 + t, x2 - t, 0.005, 0.04, z1 + t, z2 - t, mats.interiorFloor, { collide: false, castShadow: false });

  // Ground-floor exterior walls (strictly non-overlapping corners)
  emitWall('x', z1, z1 + t, x1, x2, 0, h1, ops.n1);
  emitWall('x', z2 - t, z2, x1, x2, 0, h1, ops.s1);
  emitWall('z', x1, x1 + t, z1 + t, z2 - t, 0, h1, ops.w1);
  emitWall('z', x2 - t, x2, z1 + t, z2 - t, 0, h1, ops.e1);

  if (dividerZ !== null) {
    const cx = (x1 + x2) * 0.5;
    emitWall('x', dividerZ - 0.25, dividerZ + 0.25, x1 + t, x2 - t, 0, 3.0, [{ c: cx, w: 3.2, y0: 0, y1: 3.0 }]);
  }

  if (floors === 2) {
    const sw = 3.2, rzBot = z2 - 4.0, rzTop = z2 - 13.0;
    const rx1 = stairSide === 'w' ? x1 + t : x2 - t - sw;
    const rx2 = stairSide === 'w' ? x1 + t + sw : x2 - t;
    // Interior ramp rising North (y: 0 -> 3.8)
    addRamp(rx1, rx2, rzTop, rzBot, 0, h1, 'z', -1, mats.trim);
    // Non-overlapping 2nd-floor concrete slabs
    addBox(x1 + t, x2 - t, h1 - 0.3, h1, z1 + t, rzTop, mats.interiorFloor);
    if (stairSide === 'w') addBox(rx2, x2 - t, h1 - 0.3, h1, rzTop, z2 - t, mats.interiorFloor);
    else addBox(x1 + t, rx1, h1 - 0.3, h1, rzTop, z2 - t, mats.interiorFloor);

    // 2nd-floor exterior walls with sniper windows
    emitWall('x', z1, z1 + t, x1, x2, h1, h2, ops.n2);
    emitWall('x', z2 - t, z2, x1, x2, h1, h2, ops.s2);
    emitWall('z', x1, x1 + t, z1 + t, z2 - t, h1, h2, ops.w2);
    emitWall('z', x2 - t, x2, z1 + t, z2 - t, h1, h2, ops.e2);

    // Half-collapsed 2nd-floor roof + broken parapet silhouettes
    const midX = (x1 + x2) * 0.5;
    addBox(x1, stairSide === 'w' ? midX + 2.0 : x2, h2, h2 + 0.32, z1, z1 + 7.2, mats.darkBrick, { castShadow: false });
    addBox(x1, x1 + 4.8, h2 + 0.32, h2 + 1.0, z1, z1 + 0.55, wallMat, { collide: false, castShadow: false });
    addBox(x2 - 5.2, x2, h2 + 0.32, h2 + 1.15, z1, z1 + 0.55, wallMat, { collide: false, castShadow: false });
    // Exposed roof beams
    for (const bx of [x1 + 3.2, midX, x2 - 3.2]) {
      addBox(bx - 0.18, bx + 0.18, h2 - 0.1, h2 + 0.16, z1 + 7.2, z2 - 2.0, mats.rust, { collide: false, castShadow: false });
    }
    return;
  }

  // 1-story ruined roof modes
  const midZ = (z1 + z2) * 0.5;
  if (roofMode === 'half') {
    addBox(x1, x2, h1, h1 + 0.32, z1, midZ, mats.darkBrick, { castShadow: false });
    addBox(x1 + 1.5, x1 + 5.8, h1 + 0.32, h1 + 0.95, z1, z1 + 0.55, wallMat, { collide: false, castShadow: false });
    addBox(x2 - 6.0, x2 - 1.2, h1 + 0.32, h1 + 1.15, z1, z1 + 0.55, wallMat, { collide: false, castShadow: false });
    for (const bz of [midZ + 1.6, z2 - 3.2]) {
      if (bz < z2 - 1.0) addBox(x1 + t, x2 - t, h1 - 0.08, h1 + 0.16, bz - 0.16, bz + 0.16, mats.wood, { collide: false, castShadow: false });
    }
  } else if (roofMode === 'arch') {
    addBox(x1, x2, h1, h1 + 0.34, z1, z2, mats.darkBrick, { castShadow: false });
    addBox(x1, x1 + 4.4, h1 + 0.34, h1 + 1.05, z1, z1 + 0.55, wallMat, { collide: false, castShadow: false });
    addBox(x2 - 4.4, x2, h1 + 0.34, h1 + 1.05, z2 - 0.55, z2, wallMat, { collide: false, castShadow: false });
  } else {
    addBox(x1, x1 + (x2 - x1) * 0.62, h1, h1 + 0.32, z1, z2, mats.darkBrick, { castShadow: false });
    addBox(x1 + 1.2, x1 + 5.0, h1 + 0.32, h1 + 1.0, z1, z1 + 0.55, wallMat, { collide: false, castShadow: false });
  }
}

export function buildCityDecor(addBox, addCyl, addCone, addCrate, addLetter, mats) {
  const addWreck = (x, z, alongZ = true, bodyMat = mats.wreckBody) => {
    const wx = alongZ ? 1.15 : 2.5, wz = alongZ ? 2.5 : 1.15;
    const cx = alongZ ? 1.05 : 1.35, cz = alongZ ? 1.35 : 1.05;
    addBox(x - wx, x + wx, 0, 0.95, z - wz, z + wz, bodyMat, { material: 'metal' });
    addBox(x - cx, x + cx, 0.95, 1.68, z - cz, z + cz, mats.wreckDark, { material: 'metal', castShadow: false });
  };
  const addBarrier = (x, z, alongZ = false) => {
    const hx = alongZ ? 0.36 : 1.7, hz = alongZ ? 1.7 : 0.36;
    addBox(x - hx, x + hx, 0, 0.95, z - hz, z + hz, mats.concrete, { castShadow: false });
    addBox(x - hx * 0.72, x + hx * 0.72, 0.95, 1.18, z - hz * 0.72, z + hz * 0.72, mats.trim, { collide: false, castShadow: false });
  };
  const addRubble = (x, z, s = 1.0) => {
    addBox(x - 1.2 * s, x + 0.8 * s, 0, 0.65 * s, z - 0.9 * s, z + 0.7 * s, mats.concrete, { castShadow: false });
    addBox(x - 0.3 * s, x + 1.1 * s, 0, 0.42 * s, z - 0.4 * s, z + 1.0 * s, mats.darkBrick, { collide: false, castShadow: false });
  };
  const addLamp = (x, z) => {
    addCyl(x, 2.2, z, 0.1, 0.14, 4.4, 6, mats.rust, { castShadow: false });
    addBox(x - 0.14, x + 0.75, 4.25, 4.42, z - 0.12, z + 0.12, mats.rust, { collide: false, castShadow: false });
  };
  const addTree = (x, z, k = 1.0) => {
    addCyl(x, 1.1 * k, z, 0.22 * k, 0.3 * k, 2.2 * k, 6, mats.trunk, { castShadow: false });
    addCone(x, 2.6 * k, z, 1.5 * k, 2.6 * k, 7, mats.foliage, { castShadow: false });
    addCone(x, 4.0 * k, z, 1.0 * k, 2.0 * k, 7, mats.foliage, { castShadow: false });
  };

  // Wrecked cars & armored trucks along streets (clear of spawns & doorways)
  addWreck(-3.6, 17.5, true, mats.wreckBody);
  addWreck(3.6, 27.5, true, mats.wreckDark);
  addWreck(0, -32.0, false, mats.milCrate);
  addWreck(-24.0, 7.6, false, mats.wreckBody);
  addWreck(26.0, 7.6, false, mats.rust);
  addWreck(-41.5, -14.0, true, mats.wreckDark);
  addWreck(41.5, -10.0, true, mats.wreckBody);

  // Jersey barriers & tactical street cover
  addBarrier(3.6, 13.5, false);
  addBarrier(-3.6, 29.0, false);
  addBarrier(-12.5, -14.5, true);
  addBarrier(12.5, -14.5, true);
  addBarrier(-12.5, 16.5, true);
  addBarrier(12.5, 16.5, true);
  addBarrier(-21.0, -22.2, false);
  addBarrier(21.0, -22.2, false);
  addBarrier(0, -21.5, false);

  // Bombed-out rubble piles
  addRubble(-13.2, -3.5, 1.0);
  addRubble(13.2, -3.5, 0.9);
  addRubble(-43.5, 8.5, 1.15);
  addRubble(43.5, 19.0, 1.1);
  addRubble(-14.5, 31.5, 0.95);
  addRubble(14.5, 31.5, 0.95);

  // Broken city streetlamps
  for (const [lx, lz] of [[-7.2, 22], [7.2, 22], [-7.2, -16], [7.2, -16], [-22, 11.8], [22, 11.8], [-22, -25.2], [22, -25.2]]) {
    addLamp(lx, lz);
  }
  // Olive / coastal trees near island cliffs
  for (const [tx, tz, k] of [
    [-46, 44, 1.15], [46, 44, 1.1], [-45, -48, 1.2], [45, -48, 1.15],
    [-47, 18, 0.95], [47, 6, 1.0], [-47, -2, 1.05], [47, -22, 0.92],
  ]) addTree(tx, tz, k);

  // Site A & B courtyards cover crates & bold red A / B markers
  addCrate(-24.5, 0, -31.5, 1.55, mats.crate); addCrate(-24.5, 1.55, -31.5, 1.2, mats.crate);
  addCrate(-20.0, 0, -35.0, 1.45, mats.milCrate);
  addCrate(-27.5, 0, -28.0, 1.35, mats.milCrate);
  addCrate(24.5, 0, -31.5, 1.55, mats.milCrate); addCrate(24.5, 1.55, -31.5, 1.2, mats.crate);
  addCrate(20.0, 0, -35.0, 1.45, mats.crate);
  addCrate(27.5, 0, -28.0, 1.35, mats.milCrate);
  addLetter(-31.85, 2.7, -36.4, 'A', Math.PI * 0.5);
  addLetter(31.85, 2.7, -36.4, 'B', -Math.PI * 0.5);
}
