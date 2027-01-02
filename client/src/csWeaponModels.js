import * as THREE from 'three';
import { getTextures } from './textures.js';
import { getGlbMeshMap, cloneGlbPart } from './gltfLoader.js';

let cachedKnifeGeo = null;
let cachedKnifeArc = null;

function getCsExtraGeos() {
  if (!cachedKnifeGeo) {
    // Curved tactical dagger blade
    const sh = new THREE.Shape();
    sh.moveTo(-0.022, 0);
    sh.quadraticCurveTo(-0.024, 0.14, -0.008, 0.27);
    sh.quadraticCurveTo(0.018, 0.19, 0.024, 0.11);
    sh.lineTo(0.022, 0);
    sh.closePath();
    const blade = new THREE.ExtrudeGeometry(sh, { depth: 0.01, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.002, bevelSegments: 1, curveSegments: 8 });
    blade.translate(0, 0, -0.005);

    const es = new THREE.Shape();
    es.moveTo(0.02, 0.01);
    es.lineTo(0.025, 0.11);
    es.quadraticCurveTo(0.018, 0.19, -0.008, 0.27);
    es.lineTo(-0.004, 0.255);
    es.quadraticCurveTo(0.012, 0.185, 0.017, 0.108);
    es.lineTo(0.014, 0.01);
    es.closePath();
    const edge = new THREE.ExtrudeGeometry(es, { depth: 0.005, bevelEnabled: false, curveSegments: 8 });
    edge.translate(0, 0, -0.0025);
    cachedKnifeGeo = { blade, edge };
  }
  if (!cachedKnifeArc) {
    cachedKnifeArc = new THREE.TorusGeometry(0.28, 0.018, 4, 12, Math.PI * 0.58);
  }
  return { knife: cachedKnifeGeo, arc: cachedKnifeArc };
}

/** Builds detailed multi-part procedural CS FPS viewmodels with PBR materials and textures. */
export function buildCsViewmodels(vmRoot, baseMats) {
  const tex = getTextures();
  const M = (c, r, m, ex = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });
  const pm = {
    steel: M(0xd6e2ef, 0.22, 0.88),
    edge: M(0xf5fbff, 0.12, 0.95, { emissive: 0x243447, emissiveIntensity: 0.16 }),
    gunmetal: M(0x4b5866, 0.28, 0.86),
    dark: M(0x1f252e, 0.44, 0.72),
    polymer: M(0x282d35, 0.82, 0.08),
    olive: M(0x4b5d3f, 0.78, 0.1, tex.camoGreen ? { map: tex.camoGreen } : {}),
    wood: M(0xa66534, 0.78, 0.04, tex.woodGrain ? { map: tex.woodGrain } : {}),
    leather: M(0x3a2618, 0.9, 0.02, tex.leather ? { map: tex.leather } : {}),
    brass: M(0xdcb046, 0.24, 0.88),
    glass: M(0x38bdf8, 0.1, 0.25, { emissive: 0x0284c7, emissiveIntensity: 0.85, transparent: true, opacity: 0.72 }),
    redDot: M(0xff3b3b, 0.1, 0, { emissive: 0xff1e1e, emissiveIntensity: 2.0 }),
    sightGreen: M(0x4ade80, 0.2, 0, { emissive: 0x22c55e, emissiveIntensity: 1.6 }),
    he: M(0x4b6344, 0.74, 0.22),
    flash: M(0xd8dee9, 0.42, 0.58),
    smoke: M(0x52606d, 0.68, 0.3),
    red: M(0xe63946, 0.5, 0.1),
    blue: M(0x38bdf8, 0.4, 0.1),
    green: M(0x4ade80, 0.5, 0.1),
  };

  const part = (p, g, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = false; mesh.receiveShadow = false;
    p.add(mesh); return mesh;
  };
  const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const cyl = (rt, rb, h, s = 8) => new THREE.CylinderGeometry(rt, rb, h, s);
  const extra = getCsExtraGeos();

  // 0: Tactical Dagger / Knife
  const knifeVm = new THREE.Group(); vmRoot.add(knifeVm);
  part(knifeVm, cyl(0.02, 0.023, 0.145, 8), pm.leather, 0, -0.075, 0, 0.12);
  const kRing = cyl(0.0235, 0.0235, 0.01, 8), kTooth = box(0.012, 0.016, 0.012);
  for (let i = 0; i < 4; i++) part(knifeVm, kRing, pm.dark, 0, -0.125 + i * 0.032, 0.008 - i * 0.004, 0.12);
  part(knifeVm, cyl(0.024, 0.014, 0.032, 6), pm.gunmetal, 0, -0.16, 0.014, 0.12);
  part(knifeVm, box(0.095, 0.022, 0.032), pm.gunmetal, 0, 0, 0.004);
  part(knifeVm, extra.knife.blade, pm.steel, 0, 0.008, 0, -0.08, Math.PI * 0.5);
  part(knifeVm, extra.knife.edge, pm.edge, 0, 0.008, 0, -0.08, Math.PI * 0.5);
  for (let i = 0; i < 3; i++) part(knifeVm, kTooth, pm.dark, 0, 0.04 + i * 0.028, 0.022, -0.08);
  const knifeTrail = new THREE.Group(); knifeTrail.visible = false; vmRoot.add(knifeTrail);
  part(knifeTrail, extra.arc, baseMats.slashTrail || pm.edge, 0.02, -0.02, -0.45, Math.PI * 0.5, 0.12, -0.45);

  // 1: Pistol (chamfered two-tone slide, serrations, glowing iron sights, rail, trigger guard)
  const pisVm = new THREE.Group(); vmRoot.add(pisVm);
  const pisSlide = new THREE.Group(); pisVm.add(pisSlide);
  part(pisSlide, box(0.052, 0.056, 0.34), pm.gunmetal, 0, 0.042, -0.14);
  part(pisSlide, box(0.044, 0.014, 0.335), pm.steel, 0, 0.071, -0.14);
  part(pisSlide, box(0.026, 0.022, 0.068), pm.dark, 0.018, 0.056, -0.11);
  const pSerr = box(0.055, 0.036, 0.007), pRearS = box(0.01, 0.014, 0.012);
  for (let i = 0; i < 4; i++) part(pisSlide, pSerr, pm.dark, 0, 0.042, -0.02 - i * 0.016);
  part(pisSlide, box(0.012, 0.014, 0.012), pm.sightGreen, 0, 0.084, -0.295);
  part(pisSlide, pRearS, pm.sightGreen, -0.014, 0.084, 0.012);
  part(pisSlide, pRearS, pm.sightGreen, 0.014, 0.084, 0.012);
  part(pisVm, cyl(0.011, 0.011, 0.05, 8), pm.dark, 0, 0.042, -0.32, Math.PI * 0.5);
  part(pisVm, box(0.046, 0.044, 0.29), pm.polymer, 0, -0.006, -0.105);
  part(pisVm, box(0.04, 0.014, 0.09), pm.dark, 0, -0.03, -0.2);
  part(pisVm, box(0.018, 0.008, 0.095), pm.polymer, 0, -0.062, -0.075);
  part(pisVm, box(0.018, 0.034, 0.012), pm.polymer, 0, -0.046, -0.12);
  part(pisVm, box(0.012, 0.032, 0.01), pm.steel, 0, -0.036, -0.065, 0.25);
  part(pisVm, box(0.044, 0.165, 0.068), pm.leather, 0, -0.09, 0.02, -0.22);
  part(pisVm, box(0.048, 0.018, 0.076), pm.dark, 0, -0.172, 0.04, -0.22);

  // 2: SMG (Picatinny rail, reflex red-dot optic, perforated shroud, foregrip, ribbed mag, wire stock)
  const smgVm = new THREE.Group(); vmRoot.add(smgVm);
  part(smgVm, box(0.076, 0.105, 0.48), pm.dark, 0, 0, -0.16);
  part(smgVm, box(0.05, 0.014, 0.42), pm.gunmetal, 0, 0.06, -0.15);
  const smgOptW = box(0.008, 0.044, 0.046), smgRib = box(0.048, 0.012, 0.064), smgWire = box(0.014, 0.018, 0.22);
  part(smgVm, box(0.048, 0.02, 0.07), pm.dark, 0, 0.075, -0.13);
  part(smgVm, smgOptW, pm.dark, -0.022, 0.104, -0.13);
  part(smgVm, smgOptW, pm.dark, 0.022, 0.104, -0.13);
  part(smgVm, box(0.046, 0.008, 0.046), pm.dark, 0, 0.124, -0.13);
  part(smgVm, box(0.038, 0.038, 0.005), pm.glass, 0, 0.102, -0.135);
  part(smgVm, box(0.006, 0.006, 0.006), pm.redDot, 0, 0.102, -0.13);
  part(smgVm, cyl(0.028, 0.03, 0.19, 8), pm.gunmetal, 0, 0.01, -0.45, Math.PI * 0.5);
  part(smgVm, cyl(0.017, 0.018, 0.16, 8), pm.dark, 0, 0.01, -0.57, Math.PI * 0.5);
  part(smgVm, cyl(0.022, 0.022, 0.045, 8), pm.steel, 0, 0.01, -0.64, Math.PI * 0.5);
  part(smgVm, cyl(0.018, 0.02, 0.11, 7), pm.polymer, 0, -0.095, -0.34, 0.06);
  part(smgVm, box(0.044, 0.21, 0.06), pm.gunmetal, 0, -0.145, -0.22, 0.15);
  for (let i = 0; i < 3; i++) part(smgVm, smgRib, pm.dark, 0, -0.1 - i * 0.048, -0.215 - i * 0.007, 0.15);
  part(smgVm, box(0.048, 0.14, 0.058), pm.leather, 0, -0.11, 0.02, -0.18);
  part(smgVm, smgWire, pm.gunmetal, -0.032, 0.01, 0.18);
  part(smgVm, smgWire, pm.gunmetal, 0.032, 0.01, 0.18);
  part(smgVm, box(0.072, 0.12, 0.022), pm.polymer, 0, -0.015, 0.29);

  // 3: AK-47 Rifle (wood stock/handguards, gas tube, front sight tower, rear leaf sight, banana mag)
  const rifleVm = new THREE.Group(); vmRoot.add(rifleVm);
  part(rifleVm, box(0.072, 0.098, 0.44), pm.dark, 0, 0, -0.13);
  part(rifleVm, box(0.066, 0.026, 0.36), pm.gunmetal, 0, 0.052, -0.11);
  part(rifleVm, box(0.028, 0.016, 0.022), pm.steel, 0.044, 0.02, -0.2);
  part(rifleVm, box(0.064, 0.112, 0.29), pm.wood, 0, -0.025, 0.23, -0.09);
  part(rifleVm, box(0.066, 0.12, 0.018), pm.dark, 0, -0.038, 0.375, -0.09);
  // Handguards & gas tube
  part(rifleVm, box(0.068, 0.062, 0.27), pm.wood, 0, -0.02, -0.45);
  part(rifleVm, box(0.054, 0.04, 0.23), pm.wood, 0, 0.036, -0.44);
  part(rifleVm, cyl(0.014, 0.014, 0.22, 7), pm.dark, 0, 0.044, -0.56, Math.PI * 0.5);
  // Barrel, gas block, slanted muzzle brake & sights
  part(rifleVm, cyl(0.015, 0.017, 0.44, 8), pm.gunmetal, 0, 0.008, -0.71, Math.PI * 0.5);
  part(rifleVm, box(0.028, 0.058, 0.038), pm.dark, 0, 0.028, -0.63);
  part(rifleVm, cyl(0.018, 0.018, 0.055, 8), pm.dark, 0, 0.008, -0.94, Math.PI * 0.5);
  part(rifleVm, box(0.036, 0.024, 0.065), pm.dark, 0, 0.072, -0.32); // Rear leaf sight (gez)
  part(rifleVm, box(0.018, 0.072, 0.02), pm.dark, 0, 0.048, -0.87);   // Front sight tower (arpacık)
  part(rifleVm, box(0.006, 0.022, 0.008), pm.sightGreen, 0, 0.078, -0.87);
  // Curved multi-segment banana magazine
  part(rifleVm, box(0.042, 0.115, 0.074), pm.dark, 0, -0.095, -0.23, 0.16);
  part(rifleVm, box(0.04, 0.125, 0.072), pm.gunmetal, 0, -0.195, -0.268, 0.42);
  part(rifleVm, box(0.044, 0.014, 0.076), pm.dark, 0, -0.252, -0.296, 0.42);
  part(rifleVm, box(0.044, 0.15, 0.056), pm.wood, 0, -0.11, 0.04, -0.22);
  part(rifleVm, box(0.018, 0.009, 0.085), pm.dark, 0, -0.062, -0.08);
  part(rifleVm, box(0.012, 0.028, 0.01), pm.steel, 0, -0.045, -0.065, 0.25);

  // 4: AWP Sniper Rifle (sculpted olive chassis, cheek riser, fluted barrel, bipod, twin-ring scope, bolt)
  const awpVm = new THREE.Group(); vmRoot.add(awpVm);
  part(awpVm, box(0.086, 0.105, 0.72), pm.olive, 0, -0.02, -0.18);
  part(awpVm, box(0.076, 0.125, 0.28), pm.olive, 0, -0.045, 0.27);
  part(awpVm, box(0.072, 0.042, 0.18), pm.polymer, 0, 0.028, 0.26); // Cheek riser
  part(awpVm, box(0.078, 0.138, 0.026), pm.dark, 0, -0.045, 0.415); // Buttpad
  part(awpVm, box(0.048, 0.1, 0.075), pm.polymer, 0, -0.1, 0.08, -0.2);
  part(awpVm, box(0.044, 0.085, 0.12), pm.dark, 0, -0.085, -0.18); // Box magazine
  // Heavy fluted barrel, slotted brake & folded bipod
  part(awpVm, cyl(0.019, 0.024, 0.72, 8), pm.dark, 0, 0.026, -0.8, Math.PI * 0.5);
  part(awpVm, cyl(0.023, 0.023, 0.025, 8), pm.gunmetal, 0, 0.026, -0.56, Math.PI * 0.5);
  part(awpVm, box(0.056, 0.046, 0.105), pm.gunmetal, 0, 0.026, -1.18);
  const bipodG = cyl(0.011, 0.011, 0.26, 6), sRingG = box(0.054, 0.056, 0.026);
  part(awpVm, bipodG, pm.dark, -0.048, -0.048, -0.6, Math.PI * 0.5, 0, -0.06);
  part(awpVm, bipodG, pm.dark, 0.048, -0.048, -0.6, Math.PI * 0.5, 0, 0.06);
  part(awpVm, box(0.042, 0.018, 0.34), pm.dark, 0, 0.044, -0.17);
  part(awpVm, sRingG, pm.gunmetal, 0, 0.08, -0.24);
  part(awpVm, sRingG, pm.gunmetal, 0, 0.08, -0.1);
  part(awpVm, cyl(0.026, 0.026, 0.24, 10), pm.dark, 0, 0.105, -0.15, Math.PI * 0.5);
  part(awpVm, cyl(0.038, 0.028, 0.11, 10), pm.dark, 0, 0.105, -0.32, Math.PI * 0.5);
  part(awpVm, cyl(0.042, 0.042, 0.05, 10), pm.gunmetal, 0, 0.105, -0.39, Math.PI * 0.5);
  part(awpVm, cyl(0.032, 0.028, 0.07, 10), pm.dark, 0, 0.105, -0.01, Math.PI * 0.5);
  part(awpVm, cyl(0.028, 0.028, 0.012, 10), pm.glass, 0, 0.105, 0.024, Math.PI * 0.5);
  part(awpVm, cyl(0.016, 0.016, 0.024, 8), pm.brass, 0, 0.138, -0.17);
  const awpBolt = new THREE.Group(); awpBolt.position.set(0.048, 0.032, -0.02); awpVm.add(awpBolt);
  part(awpBolt, box(0.068, 0.018, 0.018), pm.steel, 0.02, 0, 0);
  part(awpBolt, new THREE.SphereGeometry(0.018, 8, 6), pm.dark, 0.058, -0.01, 0);

  // 5/6/7: Shared-geometry Grenades (colored band, ridges, fuse collar, spoon lever, pull-pin ring)
  const nG = {
    body: cyl(0.052, 0.05, 0.145, 10), band: cyl(0.056, 0.056, 0.032, 10), ridge: cyl(0.054, 0.054, 0.012, 10),
    fuse: cyl(0.022, 0.028, 0.034, 8), spoon: box(0.02, 0.11, 0.014), pin: new THREE.TorusGeometry(0.018, 0.004, 6, 12),
  };
  const mkNadeVm = (bm, bd) => {
    const g = new THREE.Group(); vmRoot.add(g);
    part(g, nG.body, bm, 0, 0, 0); part(g, nG.band, bd, 0, 0.01, 0);
    part(g, nG.ridge, pm.dark, 0, -0.045, 0); part(g, nG.ridge, pm.dark, 0, 0.05, 0);
    part(g, nG.fuse, pm.gunmetal, 0, 0.088, 0); part(g, nG.spoon, pm.steel, 0.052, 0.035, 0, 0, 0, -0.14);
    part(g, nG.pin, pm.brass, -0.028, 0.095, 0.018, 0, 0.4);
    return g;
  };
  const viewmodels = [
    knifeVm, pisVm, smgVm, rifleVm, awpVm,
    mkNadeVm(pm.he, pm.red), mkNadeVm(pm.flash, pm.blue), mkNadeVm(pm.smoke, pm.green),
  ];

  // Layered muzzle flash star burst
  const muzzleFlash = new THREE.Group(); vmRoot.add(muzzleFlash);
  part(muzzleFlash, new THREE.OctahedronGeometry(0.11, 0), baseMats.muzzle);
  part(muzzleFlash, box(0.28, 0.045, 0.045), baseMats.muzzle, 0, 0, 0, 0, 0, 0.4);
  part(muzzleFlash, box(0.045, 0.28, 0.045), baseMats.muzzle, 0, 0, 0, 0, 0, 0.4);
  muzzleFlash.visible = false;

  getGlbMeshMap('/models/weapons_cs.glb').then((map) => {
    if (!map) return;
    const swap = (grp, key, keepSet) => {
      const src = map[key]; if (!src) return;
      const clone = cloneGlbPart(src, null, false);
      for (const ch of [...grp.children]) { if (!keepSet?.has(ch)) grp.remove(ch); }
      grp.add(clone);
    };
    swap(knifeVm, 'cs_knife'); swap(pisVm, 'cs_pistol', new Set([pisSlide]));
    swap(smgVm, 'cs_smg'); swap(rifleVm, 'cs_rifle');
    swap(awpVm, 'cs_awp', new Set([awpBolt]));
    swap(viewmodels[5], 'cs_he'); swap(viewmodels[6], 'cs_flash'); swap(viewmodels[7], 'cs_smoke');
  });

  return { knifeVm, knifeTrail, pisVm, pisSlide, smgVm, rifleVm, awpVm, awpBolt, viewmodels, muzzleFlash };
}
