/** Non-shadow-casting architectural trims & detailed street cover for 101 CS Ruined City Island. */

export function buildBuildingFacadeTrim(addBox, addCyl, mats, cfg) {
  const { x1, x2, z1, z2, floors = 1, ops = {}, roofMode = 'half', stairSide = 'w' } = cfg;
  const h1 = 3.8, h2 = 7.2, noS = { collide: false, castShadow: false };

  // Foundation plinth & cornice ledges (offset 0.06m outward to guarantee zero Z-fighting)
  const addBelt = (y0, y1, mat, pad = 0.08) => {
    addBox(x1 - pad, x2 + pad, y0, y1, z1 - pad, z1 + 0.02, mat, noS);
    addBox(x1 - pad, x2 + pad, y0, y1, z2 - 0.02, z2 + pad, mat, noS);
    addBox(x1 - pad, x1 + 0.02, y0, y1, z1 - pad, z2 + pad, mat, noS);
    addBox(x2 - 0.02, x2 + pad, y0, y1, z1 - pad, z2 + pad, mat, noS);
  };
  addBelt(0.02, 0.42, mats.darkBrick, 0.06);
  addBelt(h1 - 0.14, h1 + 0.06, mats.trim, 0.12);
  if (floors === 2) addBelt(h2 - 0.14, h2 + 0.06, mats.trim, 0.12);

  // Window sills, lintels & vertical frames around openings
  const trimWall = (axis, fixedOut, isPos, wallOps = []) => {
    const d = isPos ? 0.1 : -0.1;
    const f1 = Math.min(fixedOut, fixedOut + d), f2 = Math.max(fixedOut, fixedOut + d);
    for (const op of wallOps) {
      const s = op.c - op.w * 0.5, e = op.c + op.w * 0.5;
      const isWin = op.y0 > 0.25;
      if (axis === 'x') {
        addBox(s - 0.16, e + 0.16, op.y1, op.y1 + 0.18, f1, f2, mats.trim, noS);
        if (isWin) addBox(s - 0.16, e + 0.16, op.y0 - 0.12, op.y0 + 0.02, f1, f2, mats.trim, noS);
        addBox(s - 0.1, s + 0.04, op.y0, op.y1, f1, f2, mats.windowFrame, noS);
        addBox(e - 0.04, e + 0.1, op.y0, op.y1, f1, f2, mats.windowFrame, noS);
        if (isWin) addBox(op.c - 0.04, op.c + 0.04, op.y0, op.y1, f1, f2, mats.windowFrame, noS);
      } else {
        addBox(f1, f2, op.y1, op.y1 + 0.18, s - 0.16, e + 0.16, mats.trim, noS);
        if (isWin) addBox(f1, f2, op.y0 - 0.12, op.y0 + 0.02, s - 0.16, e + 0.16, mats.trim, noS);
        addBox(f1, f2, op.y0, op.y1, s - 0.1, s + 0.04, mats.windowFrame, noS);
        addBox(f1, f2, op.y0, op.y1, e - 0.04, e + 0.1, mats.windowFrame, noS);
        if (isWin) addBox(f1, f2, op.y0, op.y1, op.c - 0.04, op.c + 0.04, mats.windowFrame, noS);
      }
    }
  };
  trimWall('x', z1, false, [...(ops.n1 || []), ...(ops.n2 || [])]);
  trimWall('x', z2, true, [...(ops.s1 || []), ...(ops.s2 || [])]);
  trimWall('z', x1, false, [...(ops.w1 || []), ...(ops.w2 || [])]);
  trimWall('z', x2, true, [...(ops.e1 || []), ...(ops.e2 || [])]);

  // Rooftop props: AC unit, water tank, broken rebar rods & Juliet balconies on 2F buildings
  const topY = floors === 2 ? h2 + 0.32 : h1 + 0.32;
  if (floors === 2) {
    // Juliet balconies facing main boulevard
    const bx = stairSide === 'w' ? x2 : x1;
    const dir = stairSide === 'w' ? 1 : -1;
    const ox1 = Math.min(bx, bx + dir * 1.1), ox2 = Math.max(bx, bx + dir * 1.1);
    for (const bz of [-12, -5]) {
      addBox(ox1, ox2, h1 - 0.06, h1 + 0.14, bz - 1.85, bz + 1.85, mats.concrete, noS);
      const rx = bx + dir * 1.02;
      addBox(rx - 0.04, rx + 0.04, h1 + 0.96, h1 + 1.04, bz - 1.8, bz + 1.8, mats.rebar, noS);
      for (const pz of [bz - 1.7, bz - 0.85, bz, bz + 0.85, bz + 1.7]) {
        addBox(rx - 0.035, rx + 0.035, h1 + 0.14, h1 + 0.96, pz - 0.035, pz + 0.035, mats.rebar, noS);
      }
    }
    // Water tank on rooftop
    const tx = stairSide === 'w' ? x1 + 3.2 : x2 - 3.2, tz = z1 + 3.4;
    addBox(tx - 0.95, tx + 0.95, topY, topY + 0.55, tz - 0.95, tz + 0.95, mats.rebar, noS);
    addCyl(tx, topY + 1.35, tz, 0.9, 0.9, 1.6, 8, mats.corrugated, { castShadow: false });
    addCyl(tx, topY + 2.22, tz, 0.52, 0.92, 0.24, 8, mats.rust, { castShadow: false });
    // Rooftop AC boxes
    addBox(tx + 3.2 * (stairSide === 'w' ? 1 : -1) - 0.6, tx + 3.2 * (stairSide === 'w' ? 1 : -1) + 0.6, topY, topY + 0.85, tz - 0.5, tz + 0.5, mats.corrugated, noS);
  } else if (roofMode !== 'arch') {
    const acx = (x1 + x2) * 0.5, acz = z1 + 2.8;
    addBox(acx - 0.65, acx + 0.65, topY, topY + 0.72, acz - 0.45, acz + 0.45, mats.corrugated, noS);
    addBox(acx - 0.48, acx + 0.48, topY + 0.12, topY + 0.58, acz + 0.45, acz + 0.5, mats.tire, noS);
  }
  // Exposed rebar rods at broken roof corners
  for (const rx of [x1 + 0.4, x2 - 0.4]) {
    addBox(rx - 0.03, rx + 0.03, topY, topY + 0.95, z2 - 0.3, z2 - 0.24, mats.rebar, noS);
    addBox(rx - 0.25, rx - 0.19, topY, topY + 0.72, z2 - 0.3, z2 - 0.24, mats.rebar, noS);
  }
}

export function buildDetailedStreets(addBox, addCyl, addCone, mats) {
  const noS = { collide: false, castShadow: false };

  // Raised concrete sidewalks flanking the main boulevard (steppable, collide: false)
  for (const [x1, x2] of [[-8.9, -6.0], [6.0, 8.9]]) {
    addBox(x1, x2, 0.01, 0.12, -38, -11.4, mats.sidewalk, noS);
    addBox(x1, x2, 0.01, 0.12, -2.6, 3.8, mats.sidewalk, noS);
    addBox(x1, x2, 0.01, 0.12, 11.2, 34.4, mats.sidewalk, noS);
  }

  // Crosswalk zebra stripes across main boulevard
  for (const cz of [3.4, 11.2, -18.8, -24.8]) {
    for (let x = -5.1; x <= 5.1; x += 1.7) {
      addBox(x - 0.38, x + 0.38, 0.032, 0.048, cz, cz + 0.9, mats.white, { collide: false, castShadow: false, receiveShadow: false });
    }
  }

  // Detailed wrecked cars & armored pickup trucks (chassis + cabin + 4 wheels + bumpers + glass)
  const addDetailedVehicle = (x, z, alongZ = true, bodyMat = mats.wreckBody) => {
    const hw = alongZ ? 1.15 : 2.45, hd = alongZ ? 2.45 : 1.15;
    addBox(x - hw, x + hw, 0, 1.0, z - hd, z + hd, bodyMat, { collide: true, material: 'metal' });
    const cw = alongZ ? 1.02 : 1.25, cd = alongZ ? 1.25 : 1.02;
    addBox(x - cw, x + cw, 1.0, 1.68, z - cd, z + cd, mats.wreckDark, { collide: true, material: 'metal', castShadow: false });
    // Tinted glass windshield bands (offset 0.03m)
    const gw = alongZ ? 0.9 : 1.28, gd = alongZ ? 1.28 : 0.9;
    addBox(x - gw, x + gw, 1.1, 1.56, z - gd, z + gd, mats.darkGlass, noS);
    // Steel bumpers
    if (alongZ) {
      addBox(x - hw - 0.06, x + hw + 0.06, 0.25, 0.52, z - hd - 0.14, z - hd, mats.rebar, noS);
      addBox(x - hw - 0.06, x + hw + 0.06, 0.25, 0.52, z + hd, z + hd + 0.14, mats.rebar, noS);
    } else {
      addBox(x - hw - 0.14, x - hw, 0.25, 0.52, z - hd - 0.06, z + hd + 0.06, mats.rebar, noS);
      addBox(x + hw, x + hw + 0.14, 0.25, 0.52, z - hd - 0.06, z + hd + 0.06, mats.rebar, noS);
    }
    // 4 rubber tires protruding slightly from chassis
    const offs = alongZ
      ? [[-hw - 0.04, -1.52], [hw + 0.04, -1.52], [-hw - 0.04, 1.52], [hw + 0.04, 1.52]]
      : [[-1.52, -hd - 0.04], [1.52, -hd - 0.04], [-1.52, hd + 0.04], [1.52, hd + 0.04]];
    for (const [ox, oz] of offs) {
      const m = addCyl(x + ox, 0.38, z + oz, 0.38, 0.38, 0.24, 8, mats.tire, { castShadow: false });
      if (alongZ) m.rotation.z = Math.PI * 0.5; else m.rotation.x = Math.PI * 0.5;
    }
  };
  addDetailedVehicle(-3.6, 17.5, true, mats.wreckBody);
  addDetailedVehicle(3.6, 27.5, true, mats.wreckDark);
  addDetailedVehicle(0, -32.0, false, mats.milCrate);
  addDetailedVehicle(-24.0, 7.6, false, mats.wreckBody);
  addDetailedVehicle(26.0, 7.6, false, mats.rust);
  addDetailedVehicle(-41.5, -14.0, true, mats.wreckDark);
  addDetailedVehicle(41.5, -10.0, true, mats.wreckBody);

  // Corrugated steel shipping containers in tactical yards (clear of spawns & doorways)
  const addContainer = (x, z, alongZ, mat) => {
    const hw = alongZ ? 1.3 : 3.2, hd = alongZ ? 3.2 : 1.3;
    addBox(x - hw, x + hw, 0, 2.55, z - hd, z + hd, mat, { material: 'metal' });
    addBox(x - hw - 0.05, x + hw + 0.05, 2.48, 2.6, z - hd - 0.05, z + hd + 0.05, mats.rebar, noS);
    // Vertical structural steel ribs
    const span = alongZ ? hd : hw;
    for (let o = -span + 0.65; o <= span - 0.65; o += 1.0) {
      if (alongZ) {
        addBox(x - hw - 0.06, x - hw, 0.08, 2.45, z + o - 0.08, z + o + 0.08, mat, noS);
        addBox(x + hw, x + hw + 0.06, 0.08, 2.45, z + o - 0.08, z + o + 0.08, mat, noS);
      } else {
        addBox(x + o - 0.08, x + o + 0.08, 0.08, 2.45, z - hd - 0.06, z - hd, mat, noS);
        addBox(x + o - 0.08, x + o + 0.08, 0.08, 2.45, z + hd, z + hd + 0.06, mat, noS);
      }
    }
  };
  addContainer(-43.5, -3.5, true, mats.containerBlue);
  addContainer(43.5, -3.5, true, mats.containerRed);
  addContainer(-22.5, 32.8, false, mats.milCrate);
  addContainer(22.5, 32.8, false, mats.containerRed);

  // Military sandbag emplacements (h = 1.08m — ideal crouch-peek cover!)
  const addSandbags = (x, z, len, alongZ = false) => {
    const hw = alongZ ? 0.45 : len * 0.5, hd = alongZ ? len * 0.5 : 0.45;
    addBox(x - hw, x + hw, 0, 1.08, z - hd, z + hd, mats.sandbag, { material: 'sand', castShadow: false });
    addBox(x - hw * 0.9, x + hw * 0.9, 1.08, 1.24, z - hd * 0.9, z + hd * 0.9, mats.sandbag, noS);
  };
  addSandbags(-10.8, 3.6, 3.4, false);
  addSandbags(10.8, 3.6, 3.4, false);
  addSandbags(-14.5, -27.5, 3.2, true);
  addSandbags(14.5, -27.5, 3.2, true);
  addSandbags(0, 14.5, 3.6, false);

  // Industrial oil drum clusters
  const addDrumCluster = (cx, cz) => {
    for (const [ox, oz, mat] of [[0, 0, mats.barrelRed], [0.76, 0.25, mats.containerBlue], [0.35, -0.72, mats.rust]]) {
      addCyl(cx + ox, 0.52, cz + oz, 0.34, 0.34, 1.04, 8, mat, { castShadow: false });
      addCyl(cx + ox, 1.05, cz + oz, 0.36, 0.36, 0.04, 8, mats.rebar, { castShadow: false });
    }
  };
  addDrumCluster(-14.2, -31.8);
  addDrumCluster(14.0, -31.8);
  addDrumCluster(-40.5, 25.5);
  addDrumCluster(40.5, 25.5);

  // Pier iron bollards on East harbor pier
  for (const bx of [54.2, 58.2, 62.0]) {
    for (const bz of [-33.9, -27.1]) {
      addCyl(bx, 0.22, bz, 0.16, 0.19, 0.52, 6, mats.rebar, { castShadow: false });
    }
  }
}
