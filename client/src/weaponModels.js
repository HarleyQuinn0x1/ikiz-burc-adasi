import * as THREE from 'three';
import { getKnightAssets } from './knightMesh.js';
import { getTextures } from './textures.js';
import { getGlbMeshMap, cloneGlbPart } from './gltfLoader.js';

let cachedSaberExtra = null;
let cachedSpearHead = null;
let cachedTrailArc = null;

function getExtraGeos() {
  if (!cachedSaberExtra) {
    // Central fuller groove (kan oluğu) along curved Turkish saber spine
    const fShape = new THREE.Shape();
    fShape.moveTo(-0.010, 0.08);
    fShape.lineTo(-0.012, 0.22);
    fShape.lineTo(-0.005, 0.44);
    fShape.lineTo(0.010, 0.62);
    fShape.lineTo(0.020, 0.62);
    fShape.lineTo(0.006, 0.44);
    fShape.lineTo(0.000, 0.22);
    fShape.lineTo(0.002, 0.08);
    fShape.closePath();
    const fuller = new THREE.ExtrudeGeometry(fShape, { depth: 0.0212, bevelEnabled: false, curveSegments: 1 });
    fuller.translate(0, 0, -0.0106);

    // Bright honed cutting edge strip tracing outer saber curve
    const eShape = new THREE.Shape();
    eShape.moveTo(0.0272, 0.01);
    eShape.lineTo(0.0232, 0.16);
    eShape.lineTo(0.0252, 0.36);
    eShape.lineTo(0.0392, 0.56);
    eShape.lineTo(0.0612, 0.72);
    eShape.lineTo(0.067, 0.86);
    eShape.lineTo(0.055, 0.81);
    eShape.lineTo(0.049, 0.72);
    eShape.lineTo(0.028, 0.56);
    eShape.lineTo(0.014, 0.36);
    eShape.lineTo(0.012, 0.16);
    eShape.lineTo(0.016, 0.01);
    eShape.closePath();
    const edge = new THREE.ExtrudeGeometry(eShape, { depth: 0.006, bevelEnabled: false, curveSegments: 1 });
    edge.translate(0, 0, -0.003);

    cachedSaberExtra = { fuller, edge };
  }
  if (!cachedSpearHead) {
    // Forged leaf-shaped spearhead
    const sh = new THREE.Shape();
    sh.moveTo(0, 0);
    sh.lineTo(-0.038, 0.05);
    sh.quadraticCurveTo(-0.068, 0.14, 0, 0.32);
    sh.quadraticCurveTo(0.068, 0.14, 0.038, 0.05);
    sh.closePath();
    const leaf = new THREE.ExtrudeGeometry(sh, { depth: 0.014, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.004, bevelSegments: 1, curveSegments: 8 });
    leaf.translate(0, 0, -0.007);
    leaf.rotateX(-Math.PI * 0.5);
    cachedSpearHead = leaf;
  }
  if (!cachedTrailArc) {
    cachedTrailArc = new THREE.TorusGeometry(0.46, 0.028, 4, 14, Math.PI * 0.62);
  }
  return { saber: cachedSaberExtra, spearHead: cachedSpearHead, trailArc: cachedTrailArc };
}

/** Builds detailed multi-part procedural medieval FPS viewmodels with PBR material separation. */
export function buildMedievalViewmodels(vmRoot, baseMats) {
  const tex = getTextures();
  const M = (c, r, m, ex = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });
  const pm = {
    steel: M(0xd6e2ef, 0.24, 0.86),
    edge: M(0xf5fbff, 0.13, 0.94, { emissive: 0x243447, emissiveIntensity: 0.14 }),
    fuller: M(0x52606e, 0.36, 0.82),
    darkIron: M(0x3a434e, 0.42, 0.8),
    brass: M(0xe0b248, 0.24, 0.88, { emissive: 0x4f3200, emissiveIntensity: 0.16 }),
    wood: M(0xb87842, 0.8, 0.04, tex.woodGrain ? { map: tex.woodGrain } : {}),
    darkWood: M(0x7c4c2a, 0.82, 0.04, tex.woodGrain ? { map: tex.woodGrain } : {}),
    leather: M(0x5a3922, 0.9, 0.02, tex.leather ? { map: tex.leather } : {}),
    bone: M(0xe9dfc9, 0.68, 0.04),
    string: M(0xf8f0dc, 0.84, 0.0),
    feather: M(0xc82b2b, 0.78, 0.0),
    flame: baseMats.flame,
  };

  const part = (parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
    m.castShadow = false; m.receiveShadow = false;
    parent.add(m); return m;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);
  const cone = (r, h, s = 6) => new THREE.ConeGeometry(r, h, s);

  const { G: sG } = getKnightAssets();
  const extra = getExtraGeos();

  // 0: Turkish Officer Saber (fuller groove, honed edge, brass D-guard, ribbed leather grip, tassel)
  const swordVm = new THREE.Group(); vmRoot.add(swordVm);
  const saberPivot = new THREE.Group(); saberPivot.rotation.y = -Math.PI * 0.34; swordVm.add(saberPivot);
  part(saberPivot, sG.saberGrip, pm.leather, 0, -0.105, 0);
  const saberRingGeo = cyl(0.024, 0.024, 0.008, 8);
  for (let i = 0; i < 4; i++) part(saberPivot, saberRingGeo, pm.brass, 0, -0.165 + i * 0.04, 0);
  part(saberPivot, sG.saberPommel, pm.brass, 0, -0.22, 0);
  part(saberPivot, sG.saberTassel, pm.feather, 0.02, -0.275, 0.01, 0, 0, 0.15);
  part(saberPivot, cyl(0.015, 0.015, 0.014, 6), pm.brass, 0.018, -0.245, 0.01);
  part(saberPivot, sG.saberCross, pm.brass, 0.008, 0.006, 0);
  part(saberPivot, sG.saberGuard, pm.brass, 0, 0, 0);
  part(saberPivot, sG.saberCollar, pm.brass, 0, 0.026, 0);
  part(saberPivot, sG.saberBlade, pm.steel, 0, 0.015, 0);
  part(saberPivot, extra.saber.fuller, pm.fuller, 0, 0.015, 0);
  part(saberPivot, extra.saber.edge, pm.edge, 0, 0.015, 0);

  const swordTrail = new THREE.Group(); swordTrail.visible = false; vmRoot.add(swordTrail);
  part(swordTrail, extra.trailArc, baseMats.slashTrail, 0.05, 0.02, -0.62, Math.PI * 0.48, 0.18, -0.5);
  part(swordTrail, extra.trailArc, baseMats.slashTrail, 0.02, 0.06, -0.65, Math.PI * 0.48, 0.15, -0.45).scale.setScalar(0.84);

  // 1: Spear (wood-grain shaft, spaced iron rings, leather wrap, leaf-shaped forged steel tip, tassel)
  const spearVm = new THREE.Group(); vmRoot.add(spearVm);
  part(spearVm, cyl(0.022, 0.025, 1.5, 8), pm.wood, 0, 0, -0.14, Math.PI * 0.5);
  part(spearVm, cyl(0.0265, 0.0265, 0.24, 8), pm.leather, 0, 0, 0.16, Math.PI * 0.5);
  const spearRingGeo = cyl(0.0285, 0.0285, 0.028, 8);
  for (const rz of [-0.82, -0.66, -0.34, 0.02, 0.3]) {
    part(spearVm, spearRingGeo, pm.darkIron, 0, 0, rz, Math.PI * 0.5);
  }
  part(spearVm, cone(0.026, 0.09, 6), pm.darkIron, 0, 0, 0.64, Math.PI * 0.5);
  part(spearVm, cyl(0.033, 0.027, 0.11, 8), pm.darkIron, 0, 0, -0.89, Math.PI * 0.5);
  part(spearVm, box(0.13, 0.022, 0.034), pm.brass, 0, 0, -0.92);
  part(spearVm, extra.spearHead, pm.steel, 0, 0, -0.93);
  part(spearVm, cyl(0.014, 0.018, 0.024, 6), pm.brass, 0, -0.028, -0.87);
  part(spearVm, cone(0.026, 0.12, 6), pm.feather, 0, -0.095, -0.87, 0, 0, Math.PI);
  part(spearVm, box(0.014, 0.09, 0.014), pm.feather, 0.016, -0.09, -0.87, 0.15, 0, -0.18);
  const spearTrail = new THREE.Group(); spearTrail.visible = false; spearVm.add(spearTrail);
  const spearTrailGeo = box(0.022, 0.022, 0.85);
  part(spearTrail, spearTrailGeo, baseMats.spearTrail, 0.07, 0.035, -0.62);
  part(spearTrail, spearTrailGeo, baseMats.spearTrail, -0.07, -0.035, -0.58);

  // 2: Recurve Bow (multi-segment curved limbs, leather grip, bone nock tips, dynamic string, 3-vane arrow)
  const bowVm = new THREE.Group(); vmRoot.add(bowVm);
  part(bowVm, box(0.044, 0.21, 0.056), pm.leather, 0, 0, 0);
  const bowCollarGeo = box(0.05, 0.022, 0.062), bowLimb1 = box(0.036, 0.22, 0.044), bowLimb2 = box(0.032, 0.21, 0.038), bowLimb3 = box(0.028, 0.18, 0.03), bowTipG = box(0.024, 0.11, 0.024), bowNockG = cone(0.016, 0.045, 5), bowStrGeo = cyl(0.0045, 0.0045, 1.0, 5);
  part(bowVm, bowCollarGeo, pm.brass, 0, 0.11, -0.004);
  part(bowVm, bowCollarGeo, pm.brass, 0, -0.11, -0.004);
  part(bowVm, box(0.052, 0.014, 0.068), pm.brass, 0.028, 0.045, -0.012);
  for (const s of [-1, 1]) {
    part(bowVm, bowLimb1, pm.wood, 0, s * 0.21, 0.025, s * 0.22);
    part(bowVm, bowLimb2, pm.darkWood, 0, s * 0.39, 0.092, s * 0.48);
    part(bowVm, bowLimb3, pm.wood, 0, s * 0.525, 0.18, s * 0.62);
    part(bowVm, bowTipG, pm.bone, 0, s * 0.6, 0.205, -s * 0.35);
    part(bowVm, bowNockG, pm.bone, 0, s * 0.645, 0.185, s * 0.45);
  }
  const bowStrTop = part(bowVm, bowStrGeo, pm.string, 0, 0.32, 0.22);
  const bowStrBot = part(bowVm, bowStrGeo, pm.string, 0, -0.32, 0.22);

  const nockedArrow = new THREE.Group(); bowVm.add(nockedArrow);
  part(nockedArrow, cyl(0.009, 0.009, 0.72, 6), pm.wood, 0, 0, -0.08, Math.PI * 0.5);
  part(nockedArrow, cyl(0.012, 0.012, 0.024, 6), pm.brass, 0, 0, -0.42, Math.PI * 0.5);
  part(nockedArrow, cone(0.024, 0.095, 4), pm.edge, 0, 0, -0.47, -Math.PI * 0.5, Math.PI * 0.25);
  part(nockedArrow, box(0.046, 0.006, 0.04), pm.steel, 0, 0, -0.43);
  part(nockedArrow, box(0.016, 0.016, 0.024), pm.bone, 0, 0, 0.285);
  const vaneGeo = box(0.006, 0.036, 0.12);
  for (let i = 0; i < 3; i++) {
    const fg = new THREE.Group(); fg.rotation.z = (i * Math.PI * 2) / 3; fg.position.z = 0.22;
    part(fg, vaneGeo, pm.feather, 0, 0.02, 0);
    nockedArrow.add(fg);
  }
  const nockedFlame = part(nockedArrow, cone(0.055, 0.17, 6), pm.flame, 0, 0, -0.5, -Math.PI * 0.5);
  nockedFlame.visible = false;

  // 3: Crossbow (sculpted stock, buttstock, metal prod limbs, foot stirrup, sight rail, trigger guard, bolt)
  const xbowVm = new THREE.Group(); vmRoot.add(xbowVm);
  part(xbowVm, box(0.082, 0.078, 0.62), pm.wood, 0, -0.02, 0.02);
  part(xbowVm, box(0.068, 0.1, 0.22), pm.darkWood, 0, -0.065, 0.34, -0.22);
  part(xbowVm, box(0.07, 0.115, 0.024), pm.darkIron, 0, -0.088, 0.445, -0.22);
  part(xbowVm, box(0.048, 0.095, 0.065), pm.leather, 0, -0.09, 0.19, -0.35);
  // Trigger guard & trigger
  part(xbowVm, box(0.032, 0.009, 0.095), pm.brass, 0, -0.098, 0.08);
  part(xbowVm, box(0.022, 0.038, 0.012), pm.darkIron, 0, -0.078, 0.095, 0.28);
  // Top sight rail & peep/front sight
  part(xbowVm, box(0.046, 0.018, 0.48), pm.darkIron, 0, 0.026, -0.04);
  const xbRailTrim = box(0.01, 0.02, 0.48), xbProd1 = box(0.18, 0.036, 0.048), xbProd2 = box(0.16, 0.028, 0.038), xbCap = box(0.024, 0.034, 0.034), xbStir = box(0.014, 0.014, 0.13), xbStr = cyl(0.0045, 0.0045, 0.36, 5);
  part(xbowVm, xbRailTrim, pm.brass, 0.022, 0.028, -0.04);
  part(xbowVm, xbRailTrim, pm.brass, -0.022, 0.028, -0.04);
  part(xbowVm, box(0.042, 0.036, 0.012), pm.brass, 0, 0.052, 0.14);
  part(xbowVm, box(0.01, 0.034, 0.012), pm.edge, 0, 0.052, -0.27);
  for (const s of [-1, 1]) {
    part(xbowVm, xbProd1, pm.darkIron, s * 0.12, 0.01, -0.26, 0, -s * 0.2);
    part(xbowVm, xbProd2, pm.steel, s * 0.26, 0.01, -0.2, 0, -s * 0.44);
    part(xbowVm, xbCap, pm.brass, s * 0.33, 0.01, -0.16);
    part(xbowVm, xbStir, pm.darkIron, s * 0.055, -0.02, -0.34);
  }
  part(xbowVm, box(0.125, 0.016, 0.016), pm.darkIron, 0, -0.02, -0.4);
  const xbowStrL = part(xbowVm, xbStr, pm.string, -0.16, 0.026, -0.1, 0, 0.35, Math.PI * 0.5);
  const xbowStrR = part(xbowVm, xbStr, pm.string, 0.16, 0.026, -0.1, 0, -0.35, Math.PI * 0.5);

  const xbowBoltMesh = new THREE.Group(); xbowVm.add(xbowBoltMesh);
  part(xbowBoltMesh, cyl(0.01, 0.01, 0.44, 6), pm.darkIron, 0, 0.046, -0.14, Math.PI * 0.5);
  part(xbowBoltMesh, cone(0.024, 0.09, 4), pm.edge, 0, 0.046, -0.39, -Math.PI * 0.5, Math.PI * 0.25);
  part(xbowBoltMesh, box(0.048, 0.006, 0.07), pm.feather, 0, 0.046, 0.04);

  const xbowCrank = new THREE.Group(); xbowCrank.position.set(0.07, -0.01, 0.14); xbowVm.add(xbowCrank);
  part(xbowCrank, cyl(0.016, 0.016, 0.06, 6), pm.steel, 0.02, 0, 0, 0, 0, Math.PI * 0.5);
  part(xbowCrank, box(0.02, 0.115, 0.022), pm.brass, 0.04, 0.045, 0.03);
  part(xbowCrank, cyl(0.013, 0.013, 0.045, 6), pm.wood, 0.065, 0.09, 0.03, 0, 0, Math.PI * 0.5);

  // 4: Majör Sopası (gleaming tapered steel bat w/ ribbed leather grip & gold bands)
  const batVm = new THREE.Group(); vmRoot.add(batVm);
  part(batVm, cyl(0.024, 0.031, 0.29, 8), pm.leather, 0, -0.06, 0);
  const batRingGeo = cyl(0.0285, 0.0285, 0.012, 8);
  for (let i = 0; i < 4; i++) part(batVm, batRingGeo, pm.feather, 0, -0.14 + i * 0.055, 0);
  part(batVm, cyl(0.04, 0.038, 0.04, 8), pm.brass, 0, -0.215, 0);
  part(batVm, cyl(0.042, 0.028, 0.26, 10), pm.steel, 0, 0.2, 0);
  part(batVm, cyl(0.062, 0.042, 0.44, 12), pm.edge, 0, 0.54, 0);
  part(batVm, cyl(0.065, 0.063, 0.045, 12), pm.brass, 0, 0.42, 0);
  part(batVm, cyl(0.065, 0.063, 0.06, 12), pm.brass, 0, 0.78, 0);

  getGlbMeshMap('/models/weapons_medieval.glb').then((map) => {
    if (!map) return;
    const swap = (grp, key, keepSet) => {
      const src = map[key]; if (!src) return;
      const clone = cloneGlbPart(src, null, false);
      for (const ch of [...grp.children]) { if (!keepSet?.has(ch)) grp.remove(ch); }
      grp.add(clone);
    };
    swap(saberPivot, 'med_saber');
    swap(spearVm, 'med_spear', new Set([spearTrail]));
    swap(bowVm, 'med_bow', new Set([bowStrTop, bowStrBot, nockedArrow]));
    swap(xbowVm, 'med_xbow', new Set([xbowBoltMesh, xbowCrank, xbowStrL, xbowStrR]));
    swap(batVm, 'med_bat');
  });

  return {
    swordVm, swordTrail, spearVm, spearTrail, bowVm, bowStrTop, bowStrBot, nockedArrow, nockedFlame,
    xbowVm, xbowBoltMesh, xbowCrank, xbowStrL, xbowStrR, batVm,
  };
}
