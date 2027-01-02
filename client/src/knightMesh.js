import * as THREE from 'three';
import { getTextures } from './textures.js';
import { getGlbMeshMap, cloneGlbPart } from './gltfLoader.js';

const mkMat = (c, r = 0.65, m = 0.35, ex = {}) =>
  new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });

let cache = null;

function createTurkishSaberGeometries() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.024, 0.0);
  shape.lineTo(-0.026, 0.22);
  shape.lineTo(-0.018, 0.44);
  shape.lineTo(0.002, 0.64);
  shape.lineTo(0.036, 0.80);
  shape.lineTo(0.062, 0.86);
  shape.lineTo(0.056, 0.72);
  shape.lineTo(0.034, 0.56);
  shape.lineTo(0.020, 0.36);
  shape.lineTo(0.018, 0.16);
  shape.lineTo(0.022, 0.0);
  shape.closePath();
  const saberBlade = new THREE.ExtrudeGeometry(shape, {
    depth: 0.010, bevelEnabled: true, bevelThickness: 0.005, bevelSize: 0.005, bevelSegments: 1, curveSegments: 1,
  });
  saberBlade.translate(0, 0, -0.005);
  const guardCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.065, 0.01, 0), new THREE.Vector3(-0.06, 0.01, 0),
    new THREE.Vector3(-0.095, -0.05, 0), new THREE.Vector3(-0.095, -0.15, 0),
    new THREE.Vector3(-0.055, -0.215, 0), new THREE.Vector3(0.01, -0.225, 0),
  ]);
  return {
    saberBlade,
    saberGuard: new THREE.TubeGeometry(guardCurve, 14, 0.013, 6, false),
    saberCross: new THREE.BoxGeometry(0.11, 0.024, 0.056),
    saberCollar: new THREE.BoxGeometry(0.066, 0.04, 0.034),
    saberGrip: new THREE.CylinderGeometry(0.021, 0.024, 0.20, 6),
    saberPommel: new THREE.CylinderGeometry(0.03, 0.024, 0.052, 6),
    saberTassel: new THREE.ConeGeometry(0.022, 0.09, 5),
  };
}

export function getKnightAssets() {
  if (cache) return cache;
  const tx = getTextures();
  const shared = {
    darkSteel: mkMat(0x4c5868, 0.36, 0.82),
    visor: mkMat(0x14161a, 0.9, 0.1), steel: mkMat(0xe6f0fa, 0.2, 0.9),
    batChrome: mkMat(0xf1f5f9, 0.16, 0.92, { emissive: 0x334155, emissiveIntensity: 0.25 }),
    wood: mkMat(0xb87842, 0.8, 0.04, tx.woodGrain ? { map: tx.woodGrain } : {}), gold: mkMat(0xe8b946, 0.24, 0.88),
    string: mkMat(0xfff6e5, 0.82, 0.0), crimson: mkMat(0xd93838, 0.58, 0.1),
    csOlive: mkMat(0x5c7244, 0.78, 0.1, tx.camoGreen ? { map: tx.camoGreen } : {}),
    // Jandarma Asayiş (distinct navy + crisp blue tactical silhouette)
    jNavy: mkMat(0x16315e, 0.72, 0.08), jVest: mkMat(0x1a263a, 0.78, 0.16), jBlue: mkMat(0x2878d4, 0.52, 0.14),
    // Jandarma Çöl Kamuflajı
    dBase: mkMat(0xd8c094, 0.86, 0.03, tx.camoDesert ? { map: tx.camoDesert } : {}), dLight: mkMat(0xe0cfa5, 0.88, 0.02), dBrown: mkMat(0x8d6e4c, 0.9, 0.02),
    dCoyote: mkMat(0x70583c, 0.88, 0.05),
    // TSK Kara Kuvvetleri Yeşil Kamuflaj (distinct olive/green camo silhouette)
    tOlive: mkMat(0x647a44, 0.86, 0.04, tx.camoGreen ? { map: tx.camoGreen } : {}), tDark: mkMat(0x2d3f22, 0.9, 0.02), tTan: mkMat(0x8e8058, 0.88, 0.02),
    tBrown: mkMat(0x5c432c, 0.9, 0.02), tVest: mkMat(0x7a6e4c, 0.84, 0.08, tx.camoDesert ? { map: tx.camoDesert } : {}), tBand: mkMat(0xa89b6e, 0.85, 0.04),
    // TSK Kara Kuvvetleri Harici Kıyafet
    hJacket: mkMat(0x6d7448, 0.74, 0.06), hPants: mkMat(0x3f462a, 0.78, 0.05), hShirt: mkMat(0xf0ead6, 0.76, 0.02),
    hTie: mkMat(0x2b331d, 0.78, 0.04), hRibbonR: mkMat(0xc92a2a, 0.6, 0.1), hRibbonB: mkMat(0x1d4ed8, 0.6, 0.1),
    // Headgear mats
    capBlack: mkMat(0x16191f, 0.35, 0.3), bereSiyah: mkMat(0x1c1e24, 0.82, 0.06),
    bereBordo: mkMat(0x7f1d2d, 0.78, 0.06), bereMavi: mkMat(0x1e5cb3, 0.72, 0.08),
    stunGold: mkMat(0xffe047, 0.25, 0.1, { emissive: 0xf5a600, emissiveIntensity: 0.9 }),
    crownGold: mkMat(0xffd43b, 0.18, 0.88, { emissive: 0xffaa00, emissiveIntensity: 0.85 }),
    protectMat: mkMat(0x5ee7ff, 0.2, 0, { emissive: 0x22d3ee, emissiveIntensity: 0.7, transparent: true, opacity: 0.24, depthWrite: false }),
    flameMat: mkMat(0xff7b1c, 0.25, 0, { emissive: 0xff4800, emissiveIntensity: 1.5, transparent: true, opacity: 0.86, depthWrite: false }),
    flagBlue: mkMat(0x2b6cb0, 0.6, 0.08, { emissive: 0x1e4d8c, emissiveIntensity: 0.35 }),
    flagRed: mkMat(0xd93838, 0.6, 0.08, { emissive: 0x8f1a1a, emissiveIntensity: 0.35 }),
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h, s) => new THREE.CylinderGeometry(rt, rb, h, s);
  const cone = (r, h, s) => new THREE.ConeGeometry(r, h, s);
  const G = {
    leg: box(0.2, 0.68, 0.22), torso: box(0.62, 0.68, 0.36),
    head: cyl(0.22, 0.24, 0.38, 7), visor: box(0.32, 0.08, 0.12), armL: box(0.18, 0.56, 0.18),
    shield: box(0.08, 0.56, 0.44), armR: box(0.18, 0.54, 0.18),
    // Turkish Officer Saber (seamless extruded blade + curved brass D-guard)
    ...createTurkishSaberGeometries(),
    // Spear, Bow, Crossbow, Bat
    shaft: cyl(0.022, 0.024, 1.9, 5), pTip: cone(0.05, 0.28, 4),
    bStr: box(0.012, 0.82, 0.012), xbStock: box(0.08, 0.09, 0.62), xbProd: box(0.56, 0.04, 0.06),
    batGrip: cyl(0.026, 0.032, 0.34, 7), batBarrel: cyl(0.058, 0.034, 0.72, 8), batCap: cyl(0.06, 0.058, 0.06, 8),
    // Uniform overlays
    vest: box(0.66, 0.48, 0.41), pad: box(0.24, 0.14, 0.24), band: box(0.21, 0.1, 0.21), beret: cyl(0.27, 0.23, 0.12, 8),
    collar: box(0.46, 0.08, 0.34), badge: box(0.11, 0.11, 0.04),
    camoA: box(0.22, 0.18, 0.38), camoB: box(0.18, 0.22, 0.24), camoC: box(0.2, 0.15, 0.2),
    shirtV: box(0.22, 0.3, 0.05), tie: box(0.07, 0.28, 0.06), belt: box(0.64, 0.08, 0.39), buckle: box(0.11, 0.1, 0.05),
    ribbon: box(0.16, 0.07, 0.04), lapel: box(0.09, 0.34, 0.05),
    // Military Headgear
    kepCrown: cyl(0.28, 0.24, 0.16, 8), kepBand: cyl(0.248, 0.25, 0.07, 8), kepVisor: box(0.32, 0.04, 0.2), kepBadge: box(0.08, 0.09, 0.04),
    fieldCap: box(0.44, 0.14, 0.44), fieldVisor: box(0.3, 0.035, 0.2), fieldPatch: box(0.18, 0.09, 0.18),
    bereTop: cyl(0.29, 0.23, 0.12, 8), bereRim: cyl(0.235, 0.24, 0.055, 8), bereBadge: box(0.065, 0.075, 0.04),
    berePatch: box(0.14, 0.07, 0.14),
    // CS 3rd-person weapon geometries
    csStock: box(0.085, 0.11, 0.72), csBarrel: cyl(0.018, 0.022, 0.62, 6), csScope: cyl(0.032, 0.028, 0.34, 8),
    csSmgBody: box(0.072, 0.1, 0.42), csPisBody: box(0.05, 0.08, 0.24), csNadeCyl: cyl(0.06, 0.06, 0.14, 8),
    csKnifeBlade: box(0.022, 0.052, 0.34), csRifleBody: box(0.074, 0.105, 0.62), csRifleMag: box(0.042, 0.2, 0.072),
    bowLimb: box(0.04, 0.36, 0.048), ring: cyl(0.03, 0.03, 0.04, 6), spearTassel: cone(0.036, 0.14, 5),
    // Status & FX
    stun: box(0.7, 0.07, 0.07), hitBox: box(0.92, 1.9, 0.92),
    burnCone: cone(0.36, 0.95, 6), flagPole: cyl(0.03, 0.035, 1.95, 5), flagCloth: box(0.06, 0.56, 0.82),
    horn: cone(0.11, 0.42, 6), crownBand: cyl(0.24, 0.22, 0.14, 8), crownSpike: cone(0.06, 0.18, 4),
  };
  cache = { shared, G };
  return cache;
}

/** Builds a low-poly flat-shaded soldier mesh with team-specific military uniforms, 6 military hats, saber & Majör Sopası. */
export function buildKnightMesh(parentScene, _hexColor, team, cosmetics = {}) {
  const { shared, G } = getKnightAssets();
  const skin = cosmetics.skin || (team === 'red' ? 'k_kamuflaj' : 'j_asayis');
  const hitBoxMat = mkMat(0xff3b3b, 0.2, 0, { emissive: 0xff2200, emissiveIntensity: 1.4, transparent: true, opacity: 0.44, depthWrite: false });
  const part = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, cast = true) => {
    const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = cast; m.receiveShadow = cast; parent.add(m); return m;
  };
  const dPart = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => part(parent, geo, mat, x, y, z, rx, ry, rz, false);
  const root = new THREE.Group();
  if (parentScene) parentScene.add(root);

  const isJAsayis = skin === 'j_asayis', isJCol = skin === 'j_col', isKHarici = skin === 'k_harici';
  const isKKamuflaj = !isJAsayis && !isJCol && !isKHarici;
  const bodyMat = isJAsayis ? shared.jNavy : isJCol ? shared.dBase : isKHarici ? shared.hJacket : shared.tOlive;
  const legMat = isJAsayis ? shared.jNavy : isJCol ? shared.dBase : isKHarici ? shared.hPants : shared.tOlive;

  const upperGroup = new THREE.Group(); root.add(upperGroup);
  const leftLeg = new THREE.Group(); leftLeg.position.set(-0.16, 0.72, 0); root.add(leftLeg); part(leftLeg, G.leg, legMat, 0, -0.36, 0);
  const rightLeg = new THREE.Group(); rightLeg.position.set(0.16, 0.72, 0); root.add(rightLeg); part(rightLeg, G.leg, legMat, 0, -0.36, 0);
  part(upperGroup, G.torso, bodyMat, 0, 1.06, 0);

  const leftArmPivot = new THREE.Group(); leftArmPivot.position.set(-0.42, 1.28, 0); upperGroup.add(leftArmPivot);
  part(leftArmPivot, G.armL, bodyMat, 0, -0.2, -0.02);
  const armPivot = new THREE.Group(); armPivot.position.set(0.42, 1.28, 0); upperGroup.add(armPivot);
  part(armPivot, G.armR, bodyMat, 0, -0.22, -0.08, 0.45, 0, 0);

  // Head
  part(upperGroup, G.head, bodyMat, 0, 1.62, 0);
  dPart(upperGroup, G.visor, shared.visor, 0, 1.63, -0.19);
  let defaultTopper = null;

  if (isJAsayis) {
    dPart(upperGroup, G.vest, shared.jVest, 0, 1.08, 0); dPart(upperGroup, G.collar, shared.crimson, 0, 1.38, 0);
    dPart(upperGroup, G.badge, shared.steel, -0.16, 1.18, -0.22);
    dPart(leftArmPivot, G.pad, shared.jBlue, 0, 0.07, -0.02); dPart(armPivot, G.pad, shared.jBlue, 0, 0.07, -0.02);
    dPart(leftArmPivot, G.band, shared.crimson, 0, -0.16, -0.02); dPart(armPivot, G.band, shared.crimson, 0, -0.12, -0.04, 0.45, 0, 0);
    part(leftArmPivot, G.shield, shared.jBlue, -0.1, -0.26, -0.12);
    defaultTopper = dPart(upperGroup, G.beret, shared.jBlue, 0.03, 1.84, 0, 0, 0, -0.14);
  } else if (isJCol) {
    dPart(upperGroup, G.vest, shared.dCoyote, 0, 1.08, 0); dPart(upperGroup, G.collar, shared.crimson, 0, 1.38, 0);
    dPart(upperGroup, G.camoA, shared.dLight, -0.15, 1.18, -0.02); dPart(upperGroup, G.camoA, shared.dBrown, 0.16, 0.92, 0.02);
    dPart(leftLeg, G.camoB, shared.dLight, -0.02, -0.22, 0); dPart(leftLeg, G.camoC, shared.dBrown, 0.02, -0.5, 0);
    dPart(rightLeg, G.camoB, shared.dBrown, 0.02, -0.26, 0); dPart(rightLeg, G.camoC, shared.dLight, -0.02, -0.52, 0);
    dPart(leftArmPivot, G.camoC, shared.dBrown, 0, -0.32, -0.02); dPart(armPivot, G.camoC, shared.dLight, 0, -0.34, -0.12, 0.45, 0, 0);
    dPart(leftArmPivot, G.band, shared.jBlue, 0, -0.06, -0.02);
    part(leftArmPivot, G.shield, shared.dCoyote, -0.1, -0.26, -0.12);
  } else if (isKHarici) {
    dPart(upperGroup, G.shirtV, shared.hShirt, 0, 1.24, -0.17);
    dPart(upperGroup, G.tie, shared.hTie, 0, 1.22, -0.195);
    dPart(upperGroup, G.lapel, shared.hJacket, -0.14, 1.22, -0.18, 0, 0, -0.2);
    dPart(upperGroup, G.lapel, shared.hJacket, 0.14, 1.22, -0.18, 0, 0, 0.2);
    dPart(upperGroup, G.belt, shared.hTie, 0, 0.88, 0); dPart(upperGroup, G.buckle, shared.gold, 0, 0.88, -0.2);
    dPart(upperGroup, G.ribbon, shared.hRibbonR, -0.16, 1.2, -0.19); dPart(upperGroup, G.ribbon, shared.hRibbonB, -0.16, 1.13, -0.19);
    dPart(leftArmPivot, G.pad, shared.gold, 0, 0.06, -0.02); dPart(armPivot, G.pad, shared.gold, 0, 0.06, -0.02);
    part(leftArmPivot, G.shield, shared.hPants, -0.1, -0.26, -0.12);
  } else if (isKKamuflaj) {
    dPart(upperGroup, G.vest, shared.tVest, 0, 1.08, 0);
    dPart(upperGroup, G.camoA, shared.tDark, -0.14, 1.16, -0.02); dPart(upperGroup, G.camoA, shared.tTan, 0.16, 0.92, 0.02); dPart(upperGroup, G.camoA, shared.tBrown, 0.12, 1.24, 0.01);
    dPart(leftLeg, G.camoB, shared.tDark, -0.02, -0.24, 0); dPart(leftLeg, G.camoC, shared.tTan, 0.02, -0.52, 0);
    dPart(rightLeg, G.camoB, shared.tBrown, 0.02, -0.28, 0); dPart(rightLeg, G.camoC, shared.tDark, -0.02, -0.54, 0);
    dPart(leftArmPivot, G.camoC, shared.tBrown, 0, -0.32, -0.02); dPart(armPivot, G.camoC, shared.tDark, 0, -0.34, -0.12, 0.45, 0, 0);
    dPart(leftArmPivot, G.band, shared.crimson, 0, -0.06, -0.02);
    part(leftArmPivot, G.shield, shared.tDark, -0.1, -0.26, -0.12);
    defaultTopper = dPart(upperGroup, G.beret, shared.tBand, 0, 1.84, 0);
  }

  // 6 Military Headgear options (non-shadow-casting micro-details)
  const hatRoot = new THREE.Group(); hatRoot.position.set(0, 1.81, 0); upperGroup.add(hatRoot);
  const hSubay = new THREE.Group(); hatRoot.add(hSubay);
  dPart(hSubay, G.kepBand, shared.capBlack, 0, 0.03, 0);
  dPart(hSubay, G.kepCrown, isJAsayis ? shared.jNavy : shared.hJacket, 0, 0.12, 0.01, -0.06, 0, 0);
  dPart(hSubay, G.kepVisor, shared.capBlack, 0, 0.0, -0.23, 0.12, 0, 0);
  dPart(hSubay, G.kepBadge, shared.gold, 0, 0.12, -0.25);

  const hKamKep = new THREE.Group(); hatRoot.add(hKamKep);
  const fcBase = isJCol ? shared.dBase : shared.tOlive;
  dPart(hKamKep, G.fieldCap, fcBase, 0, 0.06, 0);
  dPart(hKamKep, G.fieldPatch, isJCol ? shared.dBrown : shared.tDark, -0.12, 0.09, -0.08);
  dPart(hKamKep, G.fieldPatch, isJCol ? shared.dLight : shared.tTan, 0.12, 0.08, 0.09);
  dPart(hKamKep, G.fieldVisor, isJCol ? shared.dCoyote : shared.tDark, 0, 0.01, -0.24, 0.12, 0, 0);

  const mkBeret = (mat, camo = false) => {
    const g = new THREE.Group(); hatRoot.add(g);
    dPart(g, G.bereRim, shared.capBlack, 0, 0.02, 0);
    dPart(g, G.bereTop, mat, 0.04, 0.09, 0, 0, 0, -0.16);
    if (camo) {
      dPart(g, G.berePatch, isJCol ? shared.dBrown : shared.tDark, -0.06, 0.12, -0.08, 0, 0, -0.16);
      dPart(g, G.berePatch, isJCol ? shared.dLight : shared.tTan, 0.12, 0.1, 0.06, 0, 0, -0.16);
    }
    dPart(g, G.bereBadge, shared.gold, -0.1, 0.07, -0.21);
    return g;
  };
  const hatMap = {
    subay_kepi: hSubay,
    kamuflaj_kepi: hKamKep,
    bere_siyah: mkBeret(shared.bereSiyah),
    bere_bordo: mkBeret(shared.bereBordo),
    bere_kamuflaj: mkBeret(isJCol ? shared.dBase : shared.tOlive, true),
    bere_mavi: mkBeret(shared.bereMavi),
  };

  // FFA Bounty Golden Crown
  const crownGroup = new THREE.Group(); crownGroup.position.set(0, 2.22, 0); crownGroup.visible = false; upperGroup.add(crownGroup);
  dPart(crownGroup, G.crownBand, shared.crownGold, 0, 0, 0);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    dPart(crownGroup, G.crownSpike, shared.crownGold, Math.cos(a) * 0.2, 0.14, Math.sin(a) * 0.2);
  }

  let curHat = '';
  function applyCosmetics(hat = 'none') {
    if (curHat === hat) return;
    curHat = hat;
    for (const k in hatMap) hatMap[k].visible = k === hat;
    if (defaultTopper) defaultTopper.visible = hat === 'none' || !hatMap[hat];
  }
  applyCosmetics(cosmetics.hat || 'none');

  // 3rd-person Held Weapons: [0: Turkish Officer Saber, 1: Spear, 2: Bow, 3: Crossbow, 4: Majör Sopası]
  const wSword = new THREE.Group(); wSword.position.set(0, -0.38, -0.22); armPivot.add(wSword);
  const saberModel = new THREE.Group();
  saberModel.rotation.order = 'ZYX'; saberModel.rotation.set(-Math.PI * 0.5, 0, Math.PI * 0.5);
  saberModel.scale.setScalar(1.05); wSword.add(saberModel);
  dPart(saberModel, G.saberGrip, shared.visor, 0, -0.105, 0);
  dPart(saberModel, G.saberPommel, shared.gold, 0, -0.22, 0);
  dPart(saberModel, G.saberCross, shared.gold, 0.008, 0.006, 0);
  dPart(saberModel, G.saberGuard, shared.gold, 0, 0, 0);
  dPart(saberModel, G.saberCollar, shared.gold, 0, 0.026, 0);
  part(saberModel, G.saberBlade, shared.steel, 0, 0.015, 0);
  dPart(saberModel, G.saberTassel, shared.crimson, 0.02, -0.275, 0.01, 0, 0, 0.15);

  const wSpear = new THREE.Group(); wSpear.position.set(0, -0.38, -0.35); armPivot.add(wSpear);
  part(wSpear, G.shaft, shared.wood, 0, 0, -0.35, Math.PI * 0.5, 0, 0);
  for (const rz of [-1.05, -0.55, 0.0]) dPart(wSpear, G.ring, shared.darkSteel, 0, 0, rz, Math.PI * 0.5, 0, 0);
  part(wSpear, G.pTip, shared.steel, 0, 0, -1.4, -Math.PI * 0.5, Math.PI * 0.25, 0);
  dPart(wSpear, G.spearTassel, shared.crimson, 0, -0.08, -1.16, 0, 0, Math.PI);
  const wBow = new THREE.Group(); wBow.position.set(0, -0.34, -0.42); armPivot.add(wBow);
  part(wBow, G.bowLimb, shared.wood, 0, 0.22, 0.05, 0.28, 0, 0); part(wBow, G.bowLimb, shared.wood, 0, -0.22, 0.05, -0.28, 0, 0);
  part(wBow, G.bStr, shared.string, 0, 0, 0.14);
  const wXbow = new THREE.Group(); wXbow.position.set(0, -0.36, -0.42); armPivot.add(wXbow);
  part(wXbow, G.xbStock, shared.wood, 0, 0, -0.05); part(wXbow, G.xbProd, shared.darkSteel, 0, 0.02, -0.32);
  part(wXbow, G.ring, shared.gold, 0, 0.05, -0.32, Math.PI * 0.5, 0, 0);
  const wBat = new THREE.Group(); wBat.position.set(0, -0.38, -0.28); armPivot.add(wBat);
  part(wBat, G.batGrip, shared.crimson, 0, 0, -0.05, Math.PI * 0.5, 0, 0);
  part(wBat, G.batBarrel, shared.batChrome, 0, 0, -0.56, Math.PI * 0.5, 0, 0);
  part(wBat, G.batCap, shared.gold, 0, 0, -0.94, Math.PI * 0.5, 0, 0);

  // 3rd-person CS Guns: [0: knife, 1: pistol, 2: smg, 3: rifle, 4: awp, 5..7: nade]
  const csKnife = new THREE.Group(); csKnife.position.set(0, -0.36, -0.26); armPivot.add(csKnife);
  part(csKnife, G.csKnifeBlade, shared.steel, 0, 0, -0.16); part(csKnife, G.saberCollar, shared.darkSteel, 0, 0, 0); part(csKnife, G.csPisBody, shared.visor, 0, 0, 0.04); csKnife.visible = false;
  const csPis = new THREE.Group(); csPis.position.set(0, -0.36, -0.32); armPivot.add(csPis);
  part(csPis, G.csPisBody, shared.darkSteel, 0, 0, 0); csPis.visible = false;
  const csSmg = new THREE.Group(); csSmg.position.set(0, -0.36, -0.38); armPivot.add(csSmg);
  part(csSmg, G.csSmgBody, shared.visor, 0, 0, 0); part(csSmg, G.csBarrel, shared.darkSteel, 0, 0.01, -0.34, Math.PI * 0.5, 0, 0); csSmg.visible = false;
  const csRifle = new THREE.Group(); csRifle.position.set(0, -0.34, -0.44); armPivot.add(csRifle);
  part(csRifle, G.csRifleBody, shared.wood, 0, 0, 0); part(csRifle, G.csBarrel, shared.darkSteel, 0, 0.03, -0.5, Math.PI * 0.5, 0, 0);
  part(csRifle, G.csRifleMag, shared.visor, 0, -0.12, -0.12, 0.25, 0, 0); part(csRifle, G.saberCollar, shared.darkSteel, 0, 0.06, -0.2); csRifle.visible = false;
  const csAwp = new THREE.Group(); csAwp.position.set(0, -0.34, -0.45); armPivot.add(csAwp);
  part(csAwp, G.csStock, shared.csOlive, 0, 0, 0); part(csAwp, G.csBarrel, shared.darkSteel, 0, 0.03, -0.58, Math.PI * 0.5, 0, 0);
  part(csAwp, G.csScope, shared.visor, 0, 0.095, -0.05, Math.PI * 0.5, 0, 0); part(csAwp, G.saberCollar, shared.darkSteel, 0, 0.055, -0.05); csAwp.visible = false;
  const csNade = new THREE.Group(); csNade.position.set(0, -0.38, -0.28); armPivot.add(csNade);
  part(csNade, G.csNadeCyl, shared.tOlive, 0, 0, 0); csNade.visible = false;
  const csWeapons = [csKnife, csPis, csSmg, csRifle, csAwp, csNade];
  const heldWeapons = [wSword, wSpear, wBow, wXbow, wBat];
  function setHeldWeapon(slot, isCs = false) {
    for (let i = 0; i < heldWeapons.length; i++) heldWeapons[i].visible = !isCs && i === slot;
    const csIdx = slot >= 5 ? 5 : Math.max(0, slot);
    for (let i = 0; i < csWeapons.length; i++) csWeapons[i].visible = isCs && i === csIdx;
  }

  const stunRing = dPart(upperGroup, G.stun, shared.stunGold, 0, 2.08, 0); stunRing.visible = false;
  const burnFlame = new THREE.Mesh(G.burnCone, shared.flameMat); burnFlame.position.set(0, 1.35, 0); burnFlame.visible = false; upperGroup.add(burnFlame);
  const backFlag = new THREE.Group(); backFlag.position.set(0, 1.25, 0.28); backFlag.visible = false; upperGroup.add(backFlag);
  dPart(backFlag, G.flagPole, shared.gold, 0, 0.85, 0);
  const backFlagCloth = dPart(backFlag, G.flagCloth, shared.flagBlue, 0, 1.5, 0.42);
  const hornMesh = dPart(armPivot, G.horn, shared.gold, 0, -0.38, -0.32, Math.PI * 0.35, 0, 0); hornMesh.visible = false;

  const hitBox = new THREE.Mesh(G.hitBox, hitBoxMat); hitBox.position.set(0, 0.96, 0);
  hitBox.castShadow = false; hitBox.receiveShadow = false; hitBox.visible = false; root.add(hitBox);

  function setCrouching(t = 0) {
    const c = Math.max(0, Math.min(1, t));
    upperGroup.position.y = -0.44 * c;
    leftLeg.scale.y = 1 - 0.36 * c; rightLeg.scale.y = 1 - 0.36 * c;
    leftLeg.position.y = 0.72 - 0.26 * c; rightLeg.position.y = 0.72 - 0.26 * c;
    hitBox.scale.y = 1 - 0.32 * c; hitBox.position.y = 0.96 - 0.30 * c;
  }

  if (cosmetics.isCs) {
    getGlbMeshMap('/models/character_parts.glb').then((map) => {
      if (!map) return;
      const vestMat = isJAsayis ? shared.jVest : isJCol ? shared.dCoyote : isKHarici ? shared.hJacket : shared.tVest;
      const addG = (parent, key, mat = null, cast = true) => {
        const c = cloneGlbPart(map[key], mat, cast); if (c) parent.add(c);
      };
      const clearMeshes = (grp, keepSet) => { for (const ch of [...grp.children]) { if (ch.isMesh && !keepSet?.has(ch)) grp.remove(ch); } };
      clearMeshes(upperGroup, new Set([stunRing, burnFlame]));
      addG(upperGroup, 'char_torso_base', bodyMat, true);
      if (!isKHarici) addG(upperGroup, 'char_torso_vest', vestMat, false);
      addG(upperGroup, 'char_head', null, true);
      clearMeshes(leftArmPivot); addG(leftArmPivot, 'char_arm_l', bodyMat, true);
      clearMeshes(armPivot, new Set([hornMesh])); addG(armPivot, 'char_arm_r', bodyMat, true);
      clearMeshes(leftLeg); addG(leftLeg, 'char_leg_l', legMat, true);
      clearMeshes(rightLeg); addG(rightLeg, 'char_leg_r', legMat, true);
      clearMeshes(hSubay); addG(hSubay, 'hat_subay_kepi_base', isJAsayis ? shared.jNavy : shared.hJacket, false); addG(hSubay, 'hat_subay_kepi_trim', null, false);
      clearMeshes(hKamKep); addG(hKamKep, 'hat_kamuflaj_kepi', fcBase, false);
      clearMeshes(crownGroup); addG(crownGroup, 'hat_crown', shared.crownGold, false);
    });
  }

  return {
    root, upperGroup, leftLeg, rightLeg, leftArmPivot, armPivot, hitBox, hitBoxMat,
    stunRing, burnFlame, backFlag, backFlagCloth, hornMesh, crownGroup,
    heldWeapons, setHeldWeapon, applyCosmetics, setCrouching,
    setBackFlag: (ft) => {
      backFlag.visible = ft === 'blue' || ft === 'red';
      if (backFlag.visible) backFlagCloth.material = ft === 'blue' ? shared.flagBlue : shared.flagRed;
    },
  };
}
