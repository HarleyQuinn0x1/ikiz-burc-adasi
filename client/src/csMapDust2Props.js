import * as THREE from 'three';

let gooseTexCache = null;

function getGooseTexture() {
  if (gooseTexCache) return gooseTexCache;
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 128; cv.height = 128;
  const c = cv.getContext('2d');
  c.clearRect(0, 0, 128, 128);
  // Stylized red/white CS "GOOSE" stencil graffiti
  c.fillStyle = 'rgba(248,244,234,0.92)';
  c.beginPath();
  c.ellipse(64, 62, 34, 18, -0.18, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.moveTo(86, 52); c.quadraticCurveTo(96, 26, 78, 22);
  c.quadraticCurveTo(68, 22, 68, 34); c.quadraticCurveTo(72, 46, 72, 54);
  c.fill();
  c.fillStyle = '#d97a26';
  c.beginPath(); c.moveTo(84, 24); c.lineTo(100, 29); c.lineTo(84, 34); c.closePath(); c.fill();
  c.strokeStyle = 'rgba(248,244,234,0.92)'; c.lineWidth = 4;
  c.beginPath(); c.moveTo(56, 76); c.lineTo(52, 92); c.moveTo(72, 76); c.lineTo(74, 92); c.stroke();
  c.fillStyle = '#181818'; c.beginPath(); c.arc(80, 27, 2.2, 0, Math.PI * 2); c.fill();
  c.strokeStyle = '#9e2c24'; c.lineWidth = 4;
  c.strokeRect(8, 8, 112, 112);
  c.fillStyle = '#a82a22';
  c.font = 'bold 26px sans-serif';
  c.textAlign = 'center';
  c.fillText('GOOSE', 64, 113);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  gooseTexCache = t;
  return t;
}

/**
 * Populates all 40 Dust 2 callout landmarks, tactical cover, architectural balconies,
 * overhead cables, stair treads, graffiti decals, and courtyard palm accents.
 */
export function addDust2Props(ctx) {
  const { staticGrp, mats, gx, gz, gBox, gRamp, addBox, addCyl, addCrate, addPalm, addStencil } = ctx;
  const noS = { collide: false, castShadow: false };

  const addDetailedCar = (cx, y, cz, alongZ, bodyMat) => {
    const hw = alongZ ? 1.12 : 2.25, hd = alongZ ? 2.25 : 1.12;
    addBox(cx - hw, cx + hw, y + 0.22, y + 0.88, cz - hd, cz + hd, bodyMat, { material: 'metal' });
    // Hood/trunk lower bumpers
    const bw = alongZ ? hw + 0.04 : 0.22, bd = alongZ ? 0.22 : hd + 0.04;
    if (alongZ) {
      addBox(cx - bw, cx + bw, y + 0.2, y + 0.44, cz - hd - 0.08, cz - hd + 0.14, mats.iron, noS);
      addBox(cx - bw, cx + bw, y + 0.2, y + 0.44, cz + hd - 0.14, cz + hd + 0.08, mats.iron, noS);
    } else {
      addBox(cx - hw - 0.08, cx - hw + 0.14, y + 0.2, y + 0.44, cz - bd, cz + bd, mats.iron, noS);
      addBox(cx + hw - 0.14, cx + hw + 0.08, y + 0.2, y + 0.44, cz - bd, cz + bd, mats.iron, noS);
    }
    const cw = alongZ ? 0.98 : 1.24, cd = alongZ ? 1.24 : 0.98;
    addBox(cx - cw, cx + cw, y + 0.88, y + 1.54, cz - cd, cz + cd, bodyMat, { material: 'metal' });
    const gw = alongZ ? 0.88 : 1.28, gd = alongZ ? 1.28 : 0.88;
    addBox(cx - gw, cx + gw, y + 0.98, y + 1.44, cz - gd, cz + gd, mats.carGlass, noS);
    // Headlights & taillights
    for (const side of [-0.72, 0.72]) {
      if (alongZ) {
        addBox(cx + side - 0.18, cx + side + 0.18, y + 0.56, y + 0.72, cz - hd - 0.03, cz - hd + 0.03, mats.lampGlow, noS);
        addBox(cx + side - 0.18, cx + side + 0.18, y + 0.56, y + 0.72, cz + hd - 0.03, cz + hd + 0.03, mats.stencil, noS);
      } else {
        addBox(cx - hw - 0.03, cx - hw + 0.03, y + 0.56, y + 0.72, cz + side - 0.18, cz + side + 0.18, mats.lampGlow, noS);
        addBox(cx + hw - 0.03, cx + hw + 0.03, y + 0.56, y + 0.72, cz + side - 0.18, cz + side + 0.18, mats.stencil, noS);
      }
    }
    const offs = alongZ
      ? [[-hw - 0.04, -1.42], [hw + 0.04, -1.42], [-hw - 0.04, 1.42], [hw + 0.04, 1.42]]
      : [[-1.42, -hd - 0.04], [1.42, -hd - 0.04], [-1.42, hd + 0.04], [1.42, hd + 0.04]];
    for (const [ox, oz] of offs) {
      addCyl(cx + ox, y + 0.36, cz + oz, 0.36, 0.36, 0.24, 8, mats.tire, alongZ ? { rotZ: Math.PI * 0.5 } : { rotX: Math.PI * 0.5 });
    }
  };

  const addWindowFacade = (c1, c2, yBase, rPos, facingZ, floors = 1) => {
    // Architectural Moroccan balcony + recessed dark window + sky-blue shutters
    const span = Math.abs(c2 - c1);
    const count = Math.max(1, Math.min(3, Math.floor(span / 0.8)));
    for (let fl = 0; fl < floors; fl++) {
      const y = yBase + fl * 2.4;
      for (let i = 0; i < count; i++) {
        const cm = c1 + ((i + 0.5) / count) * (c2 - c1);
        const cx = gx(cm), cz = gz(rPos);
        const s = facingZ;
        // Recessed frame & dark window pane
        addBox(cx - 0.65, cx + 0.65, y, y + 1.45, cz + s * 0.02, cz + s * 0.1, mats.carGlass, noS);
        // Pale sky-blue shutters flanking window
        addBox(cx - 0.92, cx - 0.65, y, y + 1.45, cz + s * 0.02, cz + s * 0.14, mats.shutter, noS);
        addBox(cx + 0.65, cx + 0.92, y, y + 1.45, cz + s * 0.02, cz + s * 0.14, mats.shutter, noS);
        // Stone sill & projecting balcony on lower floor
        addBox(cx - 1.0, cx + 1.0, y - 0.16, y, cz, cz + s * 0.28, mats.trim, noS);
        if (fl === 0 && i === Math.floor(count / 2)) {
          addBox(cx - 1.25, cx + 1.25, y - 0.22, y - 0.04, cz, cz + s * 0.72, mats.trim, noS);
          addBox(cx - 1.25, cx + 1.25, y + 0.72, y + 0.8, cz + s * 0.64, cz + s * 0.72, mats.iron, noS);
          for (const px of [-1.18, -0.4, 0.4, 1.18]) {
            addBox(cx + px - 0.03, cx + px + 0.03, y - 0.04, y + 0.72, cz + s * 0.65, cz + s * 0.71, mats.iron, noS);
          }
        }
      }
    }
  };

  const addSideWindow = (xPos, facingX, yBase, r1, r2) => {
    const count = Math.max(1, Math.min(3, Math.floor(Math.abs(r2 - r1) / 0.85)));
    for (let i = 0; i < count; i++) {
      const cz = gz(r1 + ((i + 0.5) / count) * (r2 - r1));
      const s = facingX;
      addBox(xPos + s * 0.02, xPos + s * 0.1, yBase, yBase + 1.4, cz - 0.62, cz + 0.62, mats.carGlass, noS);
      addBox(xPos + s * 0.02, xPos + s * 0.14, yBase, yBase + 1.4, cz - 0.88, cz - 0.62, mats.shutter, noS);
      addBox(xPos + s * 0.02, xPos + s * 0.14, yBase, yBase + 1.4, cz + 0.62, cz + 0.88, mats.shutter, noS);
      addBox(xPos, xPos + s * 0.26, yBase - 0.16, yBase, cz - 0.94, cz + 0.94, mats.trim, noS);
    }
  };

  const addStairTreads = (c1, c2, r1, r2, yLow, yHigh, axis, dir, steps = 6) => {
    const x1 = gx(c1), x2 = gx(c2), z1 = gz(r1), z2 = gz(r2);
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      const ty = yLow + t * (yHigh - yLow);
      if (axis === 'z') {
        const zs = dir === -1 ? z2 - (i / steps) * (z2 - z1) : z1 + (i / steps) * (z2 - z1);
        const ze = dir === -1 ? z2 - ((i + 1) / steps) * (z2 - z1) : z1 + ((i + 1) / steps) * (z2 - z1);
        addBox(x1 + 0.04, x2 - 0.04, ty - 0.12, ty + 0.015, zs, ze, mats.trim, noS);
      } else {
        const xs = dir === -1 ? x2 - (i / steps) * (x2 - x1) : x1 + (i / steps) * (x2 - x1);
        const xe = dir === -1 ? x2 - ((i + 1) / steps) * (x2 - x1) : x1 + ((i + 1) / steps) * (x2 - x1);
        addBox(xs, xe, ty - 0.12, ty + 0.015, z1 + 0.04, z2 - 0.04, mats.trim, noS);
      }
    }
  };

  const addWire = (p1, p2) => {
    const v1 = new THREE.Vector3(...p1), v2 = new THREE.Vector3(...p2);
    const len = v1.distanceTo(v2);
    const mid = v1.clone().add(v2).multiplyScalar(0.5);
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, len), mats.iron);
    m.position.copy(mid);
    m.lookAt(v2);
    m.castShadow = false; m.receiveShadow = false;
    staticGrp.add(m);
  };

  // 1. BLUE (Large blue shipping container opposite A Long Doors)
  const bx1 = gx(11.65), bx2 = gx(13.05), bz1 = gz(7.75), bz2 = gz(8.32);
  addBox(bx1, bx2, 1.4, 4.18, bz1, bz2, mats.blueSteel, { material: 'metal' });
  addBox(bx1 - 0.06, bx2 + 0.06, 4.02, 4.24, bz1 - 0.05, bz2 + 0.05, mats.blueDark, noS);
  addBox(bx1 - 0.06, bx2 + 0.06, 1.4, 1.56, bz1 - 0.05, bz2 + 0.05, mats.blueDark, noS);
  for (let rx = bx1 + 0.3; rx < bx2 - 0.1; rx += 0.65) {
    addBox(rx - 0.06, rx + 0.06, 1.56, 4.02, bz2, bz2 + 0.08, mats.blueDark, noS);
    addBox(rx - 0.06, rx + 0.06, 1.56, 4.02, bz1 - 0.08, bz1, mats.blueDark, noS);
  }
  for (const cx of [bx1, bx2]) addBox(cx - 0.1, cx + 0.1, 1.4, 4.24, bz1 - 0.08, bz2 + 0.08, mats.blueDark, noS);
  // Cargo door bars on West end facing Long Corner/Mid
  addBox(bx1 - 0.09, bx1 - 0.02, 1.6, 3.95, (bz1 + bz2) * 0.5 - 0.4, (bz1 + bz2) * 0.5 - 0.32, mats.iron, noS);
  addBox(bx1 - 0.09, bx1 - 0.02, 1.6, 3.95, (bz1 + bz2) * 0.5 + 0.32, (bz1 + bz2) * 0.5 + 0.4, mats.iron, noS);

  // 2. A CAR (Right side of A Long approaching A Cross)
  addDetailedCar(gx(15.95), 1.4, gz(4.95), true, mats.carBody);

  // 3. B CAR (In front of B Closet, right of Tunnels exit / left of B Doors)
  addDetailedCar(gx(3.2), 1.6, gz(4.3), false, mats.carAlt);

  // 4. SHORT BOOST (Stepped industrial dumpsters outside CT Spawn on A side)
  const sbX1 = gx(11.25), sbX2 = gx(11.95);
  addBox(sbX1, sbX2, 0.0, 1.15, gz(3.52), gz(3.88), mats.dumpster, { material: 'metal' });
  addBox(sbX1 - 0.05, sbX2 + 0.05, 1.05, 1.2, gz(3.49), gz(3.91), mats.iron, noS);
  addBox(sbX1, sbX2, 0.0, 2.15, gz(3.12), gz(3.50), mats.dumpster, { material: 'metal' });
  addBox(sbX1 - 0.05, sbX2 + 0.05, 2.04, 2.2, gz(3.09), gz(3.53), mats.iron, noS);

  // 5. SCAFFOLDING (Walkable deck outside B Window + climb ramp)
  gBox(4.7, 5.6, 2.25, 2.45, 1.55, 2.10, mats.door, { material: 'wood' });
  gRamp(5.6, 6.1, 1.55, 2.10, 1.6, 2.45, 'x', -1, mats.door, false);
  for (const sx of [gx(4.74), gx(5.15), gx(5.56)]) {
    for (const sz of [gz(1.58), gz(2.07)]) {
      addCyl(sx, 2.45, sz, 0.045, 0.045, 1.7, 6, mats.iron);
    }
  }
  addBox(gx(4.7), gx(5.6), 3.15, 3.22, gz(1.55), gz(1.61), mats.iron, noS);
  addBox(gx(4.7), gx(5.6), 2.75, 2.82, gz(1.55), gz(1.61), mats.iron, noS);
  addBox(gx(4.74), gx(4.8), 1.6, 2.25, gz(1.58), gz(1.64), mats.iron, noS);
  addBox(gx(5.5), gx(5.56), 1.6, 2.25, gz(1.58), gz(1.64), mats.iron, noS);

  // 6. T PLAT BRICK STACKS (Cover watching Outside Tunnels)
  gBox(2.6, 3.15, 3.6, 4.72, 12.32, 12.78, mats.brick, { material: 'stone' });
  gBox(3.4, 3.9, 3.6, 4.95, 12.32, 12.75, mats.brick, { material: 'stone' });
  gBox(4.35, 4.85, 3.6, 4.62, 12.32, 12.78, mats.brick, { material: 'stone' });
  addBox(gx(2.58), gx(3.17), 3.6, 3.74, gz(12.3), gz(12.8), mats.trim, noS);
  addBox(gx(3.38), gx(3.92), 3.6, 3.74, gz(12.3), gz(12.77), mats.trim, noS);

  // 7. PALM (Iconic wooden telephone mast beside Catwalk + overhead cables)
  const pmX = gx(8.42), pmZ = gz(8.95);
  addCyl(pmX, 2.1 + 3.8, pmZ, 0.11, 0.16, 7.6, 6, mats.palmTrunk, { castShadow: true });
  addBox(pmX - 1.15, pmX + 1.15, 8.8, 8.94, pmZ - 0.08, pmZ + 0.08, mats.door, noS);
  addBox(pmX - 0.9, pmX + 0.9, 8.2, 8.32, pmZ - 0.07, pmZ + 0.07, mats.door, noS);
  for (const ox of [-0.95, 0, 0.95]) addCyl(pmX + ox, 9.05, pmZ, 0.06, 0.06, 0.16, 6, mats.whiteTrim);
  addWire([pmX - 0.9, 8.9, pmZ], [gx(7.25), 8.2, gz(9.2)]);
  addWire([pmX + 0.9, 8.9, pmZ], [gx(9.32), 8.8, gz(7.5)]);
  addWire([pmX, 8.25, pmZ], [gx(8.35), 8.25, gz(11.22)]);
  // Tasteful Moroccan courtyard palm trees peeking above perimeter walls
  addPalm(gx(0.35), 2.0, gz(10.8), 6.4);
  addPalm(gx(13.8), 1.4, gz(12.8), 6.8);
  addPalm(gx(7.8), 0.0, gz(1.2), 6.6);

  // 8. XBOX (Mid crate opposite Lower Tunnels, beside open Catwalk gap)
  addCrate(gx(8.22), 0.65, gz(6.69), 1.85, mats.crate, 1.2);
  addBox(gx(8.22) - 0.96, gx(8.22) + 0.96, 1.2, 1.32, gz(6.69) - 0.96, gz(6.69) + 0.96, mats.door, noS);
  // Step crate south of Xbox for effortless 2-step climb to Catwalk
  gBox(8.02, 8.38, 0.65, 1.22, 6.88, 7.22, mats.milCrate, { material: 'wood' });

  // 9. B SITE PROPS: Fence, Big Box, Double Stack, Window crates, B Boxes, "B" stencil
  for (let i = 0; i < 6; i++) {
    const fz = gz(2.65 + i * 0.3);
    addCyl(gx(0.95), 2.7, fz, 0.04, 0.04, 2.2, 5, mats.iron);
  }
  addBox(gx(0.92), gx(0.98), 1.6, 3.8, gz(2.62), gz(4.2), mats.fence, { material: 'metal', castShadow: false });
  addBox(gx(0.9), gx(1.0), 3.74, 3.84, gz(2.62), gz(4.2), mats.iron, noS);
  addBox(gx(0.9), gx(1.0), 2.65, 2.74, gz(2.62), gz(4.2), mats.iron, noS);
  // Big Box (between B Plat and B Bombsite)
  gBox(2.45, 3.05, 1.6, 3.15, 2.65, 3.20, mats.crate, { material: 'wood' });
  // Double Stack (two stacked crates in center B Site)
  gBox(3.25, 3.85, 1.6, 2.95, 1.65, 2.25, mats.crate, { material: 'wood' });
  gBox(3.32, 3.82, 2.95, 4.10, 1.72, 2.20, mats.milCrate, { material: 'wood' });
  // B Window climb crates (inside B + outside beside Scaffolding)
  gBox(4.10, 4.44, 1.6, 2.35, 1.80, 2.28, mats.crate, { material: 'wood' });
  gBox(4.66, 4.95, 1.6, 2.35, 2.10, 2.38, mats.crate, { material: 'wood' });
  // B Boxes (outside B Doors facing Mid-to-B)
  gBox(4.95, 5.38, 1.6, 2.85, 3.92, 4.44, mats.crate, { material: 'wood' });
  gBox(5.38, 5.68, 1.6, 2.45, 4.02, 4.46, mats.milCrate, { material: 'wood' });
  // Red B stencil beside B Default
  addStencil(gx(4.42), 3.2, gz(2.75), 'B', -Math.PI * 0.5);

  // 10. A SITE PROPS: A Ninja, A Default, Barrels + wire fence, Goose graffiti, Elevator
  gBox(12.15, 12.75, 3.2, 4.65, 1.55, 2.22, mats.crate, { material: 'wood' });
  gBox(12.22, 12.68, 4.65, 5.62, 1.62, 2.16, mats.milCrate, { material: 'wood' });
  // A Default dual crate stack
  gBox(13.45, 14.08, 3.2, 4.92, 2.25, 2.82, mats.crate, { material: 'wood' });
  gBox(13.52, 13.98, 3.2, 4.25, 1.82, 2.25, mats.milCrate, { material: 'wood' });
  addStencil(gx(13.4), 5.1, gz(0.36), 'A', 0);
  // Barrels & mesh fence
  for (const [bc, br, mat] of [[14.15, 1.32, mats.blueSteel], [14.32, 1.46, mats.dumpster], [14.8, 1.32, mats.blueDark], [14.98, 1.48, mats.dumpster]]) {
    addCyl(gx(bc), 3.2 + 0.52, gz(br), 0.34, 0.34, 1.04, 8, mat, { castShadow: true });
    addCyl(gx(bc), 3.2 + 0.96, gz(br), 0.36, 0.36, 0.06, 8, mats.iron);
  }
  addBox(gx(13.95), gx(15.2), 3.2, 4.6, gz(1.16), gz(1.22), mats.fence, { material: 'metal', castShadow: false });
  // Goose graffiti decal
  const gTex = getGooseTexture();
  if (gTex) {
    const gMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2.1, 2.1),
      new THREE.MeshBasicMaterial({ map: gTex, transparent: true, depthWrite: false }),
    );
    gMesh.position.set(gx(14.7), 4.65, gz(0.34));
    gMesh.matrixAutoUpdate = false; gMesh.updateMatrix();
    staticGrp.add(gMesh);
  }
  // Elevator electrical cabinet / crate
  gBox(12.22, 12.88, 0.0, 0.95, 3.04, 3.46, mats.milCrate, { material: 'metal' });

  // 11. Side Pit dividing brick wall + tactical crates + CS2 Moroccan balconies + stair treads
  gBox(14.28, 14.42, 1.4, 2.38, 9.6, 11.8, mats.brick, { material: 'stone' });
  addCrate(gx(1.55), 2.0, gz(7.4), 1.35, mats.crate);
  addCrate(gx(3.95), 2.0, gz(7.55), 1.25, mats.milCrate);
  addCrate(gx(10.85), 2.1, gz(11.9), 1.3, mats.crate);
  addCrate(gx(11.2), 2.1, gz(11.55), 1.0, mats.sandbag, 0.9);
  addCrate(gx(7.55), 0.0, gz(3.1), 1.25, mats.sandbag, 0.95);
  addCrate(gx(6.85), 2.1, gz(10.1), 1.2, mats.crate);
  // Stair treads on Short Stairs & Lower Tunnels Stairs
  addStairTreads(10.1, 11.2, 4.6, 6.0, 2.4, 3.2, 'z', -1, 7);
  addStairTreads(4.6, 5.5, 6.0, 6.8, 1.35, 2.0, 'z', 1, 5);
  // CS2 upper story balconies with blue shutters matching reference video
  addWindowFacade(8.4, 10.1, 5.8, 14.3, 1, 1);
  addWindowFacade(8.4, 10.1, 5.8, 11.2, -1, 1);
  addSideWindow(gx(8.3), -1, 5.8, 11.5, 14.0);
  addSideWindow(gx(10.2), 1, 5.8, 11.5, 14.0);
  addWindowFacade(11.4, 14.0, 5.6, 4.6, -1, 1);
  addSideWindow(gx(14.2), 1, 5.4, 4.9, 7.4);
  addWindowFacade(6.4, 9.8, 5.6, 2.3, 1, 1);
  addWindowFacade(4.9, 6.3, 5.4, 8.0, -1, 1);
  addWindowFacade(10.3, 13.3, 5.8, 1.5, 1, 1);
  addWindowFacade(4.8, 7.8, 5.6, 16.4, -1, 1);
  // Fabric market awnings over Outside Long & Long Doors
  addBox(gx(11.4), gx(12.9), 4.7, 5.2, gz(9.18), gz(9.4), mats.awning, { collide: false, rotX: 0.34 });
  addBox(gx(11.4), gx(12.9), 4.7, 5.2, gz(11.2), gz(11.42), mats.awning, { collide: false, rotX: -0.34 });
}
