import * as THREE from 'three';

const mkMat = (c, r = 0.65, m = 0.35, ex = {}) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });

let cache = null;

export function getKnightAssets() {
  if (cache) return cache;
  const shared = {
    armor: mkMat(0xb4c2d1, 0.3, 0.76), darkSteel: mkMat(0x4c5868, 0.38, 0.78),
    visor: mkMat(0x14161a, 0.9, 0.1), steel: mkMat(0xe6f0fa, 0.2, 0.88),
    wood: mkMat(0xb86d32, 0.86, 0.05), gold: mkMat(0xffc940, 0.26, 0.85),
    string: mkMat(0xfff6e5, 0.82, 0.0), crimson: mkMat(0xd93838, 0.58, 0.1),
    jNavy: mkMat(0x1b3358, 0.72, 0.08), jVest: mkMat(0x1d242f, 0.82, 0.12), jBlue: mkMat(0x2b6cb0, 0.58, 0.12),
    tOlive: mkMat(0x4b5e36, 0.86, 0.04), tDark: mkMat(0x2d3f22, 0.9, 0.02), tTan: mkMat(0x8e8058, 0.88, 0.02),
    tBrown: mkMat(0x5c432c, 0.9, 0.02), tVest: mkMat(0x70654a, 0.86, 0.06), tBand: mkMat(0x9c9268, 0.85, 0.04),
    stunGold: mkMat(0xffe047, 0.25, 0.1, { emissive: 0xf5a600, emissiveIntensity: 0.9 }),
    crownGold: mkMat(0xffd43b, 0.18, 0.88, { emissive: 0xffaa00, emissiveIntensity: 0.85 }),
    protectMat: mkMat(0x5ee7ff, 0.2, 0, { emissive: 0x22d3ee, emissiveIntensity: 0.7, transparent: true, opacity: 0.24, depthWrite: false }),
    flameMat: mkMat(0xff7b1c, 0.25, 0, { emissive: 0xff4800, emissiveIntensity: 1.5, transparent: true, opacity: 0.86, depthWrite: false }),
    flagBlue: mkMat(0x2b6cb0, 0.6, 0.08, { emissive: 0x1e4d8c, emissiveIntensity: 0.35 }),
    flagRed: mkMat(0xd93838, 0.6, 0.08, { emissive: 0x8f1a1a, emissiveIntensity: 0.35 }),
    wizPurple: mkMat(0x5b21b6, 0.72, 0.08), potMetal: mkMat(0x6b7280, 0.34, 0.82),
    hornIvory: mkMat(0xf5efe0, 0.75, 0.05), capeRoyal: mkMat(0x991b1b, 0.68, 0.1),
    capeShadow: mkMat(0x111827, 0.82, 0.15, { emissive: 0x064e3b, emissiveIntensity: 0.25 }),
    capeNeon: mkMat(0xfacc15, 0.25, 0.3, { emissive: 0xeab308, emissiveIntensity: 0.6 }),
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s);
  const cone = (r, h, s) => new THREE.ConeGeometry(r, h, s);
  const G = {
    leg: box(0.2, 0.68, 0.22), torso: box(0.62, 0.68, 0.36), tabard: box(0.42, 0.62, 0.39), cape: box(0.58, 0.94, 0.05),
    capeTrim: box(0.62, 0.12, 0.07),
    head: cyl(0.22, 0.24, 0.38, 7), visor: box(0.32, 0.08, 0.12), plume: cone(0.12, 0.26, 5), armL: box(0.18, 0.56, 0.18),
    shield: box(0.08, 0.56, 0.44), armR: box(0.18, 0.54, 0.18), hilt: cyl(0.025, 0.025, 0.22, 5), guard: box(0.22, 0.04, 0.05),
    blade: box(0.06, 0.03, 0.78), sTip: cone(0.04, 0.16, 4), shaft: cyl(0.022, 0.024, 1.9, 5), pTip: cone(0.05, 0.28, 4),
    bow: box(0.05, 0.85, 0.06), bStr: box(0.012, 0.82, 0.012), xbStock: box(0.08, 0.09, 0.62), xbProd: box(0.56, 0.04, 0.06),
    vest: box(0.66, 0.48, 0.41), pad: box(0.24, 0.14, 0.24), band: box(0.21, 0.1, 0.21), beret: cyl(0.26, 0.23, 0.11, 7),
    collar: box(0.46, 0.08, 0.34), badge: box(0.11, 0.11, 0.04), stripe: box(0.08, 0.2, 0.18), helmBand: cyl(0.238, 0.242, 0.07, 7),
    camoA: box(0.22, 0.18, 0.38), camoB: box(0.18, 0.22, 0.24), camoC: box(0.2, 0.15, 0.2),
    stun: box(0.7, 0.07, 0.07), hitBox: box(0.92, 1.9, 0.92),
    burnCone: cone(0.36, 0.95, 6), flagPole: cyl(0.03, 0.035, 1.95, 5), flagCloth: box(0.06, 0.56, 0.82),
    horn: cone(0.11, 0.42, 6),
    // Hats & Crown geometries
    vikRim: cyl(0.25, 0.26, 0.16, 7), vikHorn: cone(0.065, 0.28, 5),
    wizBrim: cyl(0.38, 0.4, 0.05, 8), wizCone: cone(0.22, 0.56, 7), wizBand: cyl(0.21, 0.23, 0.07, 7),
    potBody: cyl(0.26, 0.28, 0.28, 8), potHandle: box(0.09, 0.05, 0.1), potKnob: box(0.08, 0.08, 0.08),
    mohawkSpike: cone(0.065, 0.26, 4),
    bucketBox: box(0.46, 0.44, 0.46), bucketCrossV: box(0.06, 0.3, 0.04), bucketCrossH: box(0.24, 0.06, 0.04),
    crownBand: cyl(0.24, 0.22, 0.14, 8), crownSpike: cone(0.06, 0.18, 4),
  };
  cache = { shared, G };
  return cache;
}

/** Builds a shared low-poly flat-shaded knight mesh with optional hats, capes & FFA bounty crown. */
export function buildKnightMesh(parentScene, hexColor, team, cosmetics = {}) {
  const { shared, G } = getKnightAssets();
  const teamMat = mkMat(hexColor || '#2b6cb0', 0.56, 0.12, { emissive: hexColor || '#2b6cb0', emissiveIntensity: 0.18 });
  const hitBoxMat = mkMat(0xff3b3b, 0.2, 0, { emissive: 0xff2200, emissiveIntensity: 1.4, transparent: true, opacity: 0.44, depthWrite: false });
  const part = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
  };
  const root = new THREE.Group();
  if (parentScene) parentScene.add(root);

  const isJ = team === 'blue', isT = team === 'red';
  const bodyMat = isJ ? shared.jNavy : isT ? shared.tOlive : shared.armor;
  const legMat = isJ ? shared.jNavy : isT ? shared.tOlive : shared.darkSteel;

  const leftLeg = new THREE.Group(); leftLeg.position.set(-0.16, 0.72, 0); root.add(leftLeg); part(leftLeg, G.leg, legMat, 0, -0.36, 0);
  const rightLeg = new THREE.Group(); rightLeg.position.set(0.16, 0.72, 0); root.add(rightLeg); part(rightLeg, G.leg, legMat, 0, -0.36, 0);
  part(root, G.torso, bodyMat, 0, 1.06, 0);

  const leftArmPivot = new THREE.Group(); leftArmPivot.position.set(-0.42, 1.28, 0); root.add(leftArmPivot);
  part(leftArmPivot, G.armL, bodyMat, 0, -0.2, -0.02);
  const armPivot = new THREE.Group(); armPivot.position.set(0.42, 1.28, 0); root.add(armPivot);
  part(armPivot, G.armR, bodyMat, 0, -0.22, -0.08, 0.45, 0, 0);
  let cape = null;

  if (isJ) {
    part(root, G.vest, shared.jVest, 0, 1.08, 0); part(root, G.collar, shared.crimson, 0, 1.38, 0);
    part(root, G.badge, shared.steel, -0.16, 1.18, -0.22);
    part(leftArmPivot, G.pad, shared.jBlue, 0, 0.07, -0.02); part(armPivot, G.pad, shared.jBlue, 0, 0.07, -0.02);
    part(leftArmPivot, G.band, shared.crimson, 0, -0.16, -0.02); part(armPivot, G.band, shared.crimson, 0, -0.12, -0.04, 0.45, 0, 0);
    part(root, G.head, shared.jNavy, 0, 1.62, 0); part(root, G.visor, shared.visor, 0, 1.63, -0.19);
    part(root, G.beret, shared.jBlue, 0.03, 1.84, 0, 0, 0, -0.14); part(root, G.stripe, shared.crimson, 0, 1.92, 0.02, 0.18, 0, 0);
    part(leftArmPivot, G.shield, shared.jBlue, -0.1, -0.26, -0.12);
  } else if (isT) {
    part(root, G.vest, shared.tVest, 0, 1.08, 0);
    part(root, G.camoA, shared.tDark, -0.14, 1.16, -0.02); part(root, G.camoA, shared.tTan, 0.16, 0.92, 0.02); part(root, G.camoA, shared.tBrown, 0.12, 1.24, 0.01);
    part(leftLeg, G.camoB, shared.tDark, -0.02, -0.24, 0); part(leftLeg, G.camoC, shared.tTan, 0.02, -0.52, 0);
    part(rightLeg, G.camoB, shared.tBrown, 0.02, -0.28, 0); part(rightLeg, G.camoC, shared.tDark, -0.02, -0.54, 0);
    part(leftArmPivot, G.camoC, shared.tBrown, 0, -0.32, -0.02); part(armPivot, G.camoC, shared.tDark, 0, -0.34, -0.12, 0.45, 0, 0);
    part(leftArmPivot, G.band, shared.crimson, 0, -0.06, -0.02);
    part(root, G.head, shared.tOlive, 0, 1.62, 0); part(root, G.helmBand, shared.tBand, 0, 1.72, 0);
    part(root, G.visor, shared.visor, 0, 1.63, -0.19); part(leftArmPivot, G.shield, shared.tDark, -0.1, -0.26, -0.12);
  } else {
    part(root, G.tabard, teamMat, 0, 1.04, 0); cape = part(root, G.cape, teamMat, 0, 0.92, 0.22, 0.14, 0, 0);
    part(root, G.head, shared.armor, 0, 1.62, 0); part(root, G.visor, shared.visor, 0, 1.63, -0.19);
    part(root, G.plume, teamMat, 0, 1.9, 0.04, 0.25, 0, 0); part(leftArmPivot, G.shield, teamMat, -0.1, -0.26, -0.12);
  }

  // Cosmetic Hats (5 geometric accessories)
  const hatRoot = new THREE.Group(); hatRoot.position.set(0, 1.82, 0); root.add(hatRoot);
  const hViking = new THREE.Group(); hatRoot.add(hViking);
  part(hViking, G.vikRim, shared.darkSteel, 0, 0.04, 0);
  part(hViking, G.vikHorn, shared.hornIvory, -0.26, 0.14, 0, 0, 0, 1.15);
  part(hViking, G.vikHorn, shared.hornIvory, 0.26, 0.14, 0, 0, 0, -1.15);
  const hWizard = new THREE.Group(); hatRoot.add(hWizard);
  part(hWizard, G.wizBrim, shared.wizPurple, 0, 0.02, 0);
  part(hWizard, G.wizBand, shared.gold, 0, 0.08, 0);
  part(hWizard, G.wizCone, shared.wizPurple, 0, 0.32, 0, -0.12, 0, 0);
  const hPot = new THREE.Group(); hatRoot.add(hPot);
  part(hPot, G.potBody, shared.potMetal, 0, 0.06, 0);
  part(hPot, G.potHandle, shared.darkSteel, -0.3, 0.06, 0); part(hPot, G.potHandle, shared.darkSteel, 0.3, 0.06, 0);
  part(hPot, G.potKnob, shared.gold, 0, 0.24, 0);
  const hMohawk = new THREE.Group(); hatRoot.add(hMohawk);
  for (const mz of [-0.14, -0.05, 0.04, 0.13]) part(hMohawk, G.mohawkSpike, shared.crimson, 0, 0.12, mz, -0.18, 0, 0);
  const hBucket = new THREE.Group(); hBucket.position.set(0, -0.18, 0); hatRoot.add(hBucket);
  part(hBucket, G.bucketBox, shared.darkSteel, 0, 0, 0);
  part(hBucket, G.bucketCrossV, shared.gold, 0, 0, -0.24); part(hBucket, G.bucketCrossH, shared.gold, 0, 0.02, -0.24);
  const hatMap = { viking: hViking, wizard: hWizard, pot: hPot, mohawk: hMohawk, bucket: hBucket };

  // Cosmetic Custom Capes (3 styles, visible on any team when chosen)
  const customCape = new THREE.Group(); customCape.position.set(0, 0.92, 0.23); customCape.rotation.x = 0.14; root.add(customCape);
  const customCapeCloth = part(customCape, G.cape, shared.capeRoyal, 0, 0, 0);
  const customCapeTrim = part(customCape, G.capeTrim, shared.gold, 0, -0.44, 0.01);
  customCape.visible = false;

  // FFA Bounty Golden Crown
  const crownGroup = new THREE.Group(); crownGroup.position.set(0, 2.22, 0); crownGroup.visible = false; root.add(crownGroup);
  part(crownGroup, G.crownBand, shared.crownGold, 0, 0, 0);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    part(crownGroup, G.crownSpike, shared.crownGold, Math.cos(a) * 0.2, 0.14, Math.sin(a) * 0.2);
  }

  let curHat = '', curCape = '';
  function applyCosmetics(hat = 'none', cp = 'none') {
    if (curHat !== hat) {
      curHat = hat;
      for (const k in hatMap) hatMap[k].visible = k === hat;
    }
    if (curCape !== cp) {
      curCape = cp;
      customCape.visible = cp !== 'none' && Boolean(cp);
      if (customCape.visible) {
        customCapeCloth.material = cp === 'royal' ? shared.capeRoyal : cp === 'shadow' ? shared.capeShadow : shared.capeNeon;
        customCapeTrim.material = cp === 'shadow' ? shared.protectMat : shared.gold;
      }
    }
  }
  applyCosmetics(cosmetics.hat || 'none', cosmetics.cape || 'none');

  const wSword = new THREE.Group(); wSword.position.set(0, -0.4, -0.3); armPivot.add(wSword);
  part(wSword, G.hilt, shared.wood, 0, 0, 0, Math.PI * 0.5, 0, 0); part(wSword, G.guard, shared.gold, 0, 0, -0.12);
  part(wSword, G.blade, shared.steel, 0, 0, -0.52); part(wSword, G.sTip, shared.steel, 0, 0, -0.97, -Math.PI * 0.5, Math.PI * 0.25, 0);
  const wSpear = new THREE.Group(); wSpear.position.set(0, -0.38, -0.35); armPivot.add(wSpear);
  part(wSpear, G.shaft, shared.wood, 0, 0, -0.35, Math.PI * 0.5, 0, 0); part(wSpear, G.pTip, shared.steel, 0, 0, -1.4, -Math.PI * 0.5, Math.PI * 0.25, 0);
  const wBow = new THREE.Group(); wBow.position.set(0, -0.34, -0.42); armPivot.add(wBow);
  part(wBow, G.bow, shared.wood, 0, 0, 0); part(wBow, G.bStr, shared.string, 0, 0, 0.12);
  const wXbow = new THREE.Group(); wXbow.position.set(0, -0.36, -0.42); armPivot.add(wXbow);
  part(wXbow, G.xbStock, shared.wood, 0, 0, -0.05); part(wXbow, G.xbProd, shared.darkSteel, 0, 0.02, -0.32);

  const stunRing = part(root, G.stun, shared.stunGold, 0, 2.08, 0); stunRing.visible = false;
  const burnFlame = new THREE.Mesh(G.burnCone, shared.flameMat); burnFlame.position.set(0, 1.35, 0); burnFlame.visible = false; root.add(burnFlame);
  const backFlag = new THREE.Group(); backFlag.position.set(0, 1.25, 0.28); backFlag.visible = false; root.add(backFlag);
  part(backFlag, G.flagPole, shared.gold, 0, 0.85, 0);
  const backFlagCloth = part(backFlag, G.flagCloth, shared.flagBlue, 0, 1.5, 0.42);
  const hornMesh = part(armPivot, G.horn, shared.gold, 0, -0.38, -0.32, Math.PI * 0.35, 0, 0); hornMesh.visible = false;

  const hitBox = new THREE.Mesh(G.hitBox, hitBoxMat); hitBox.position.set(0, 0.96, 0);
  hitBox.castShadow = false; hitBox.receiveShadow = false; hitBox.visible = false; root.add(hitBox);

  return {
    root, leftLeg, rightLeg, cape: cape || customCape, leftArmPivot, armPivot, teamMat, hitBox, hitBoxMat,
    stunRing, burnFlame, backFlag, backFlagCloth, hornMesh, crownGroup, heldWeapons: [wSword, wSpear, wBow, wXbow],
    applyCosmetics,
    setBackFlag: (ft) => {
      backFlag.visible = ft === 'blue' || ft === 'red';
      if (backFlag.visible) backFlagCloth.material = ft === 'blue' ? shared.flagBlue : shared.flagRed;
    },
  };
}
