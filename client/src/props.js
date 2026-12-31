import * as THREE from 'three';
import { mergeStaticGroup } from './geoMerge.js';

const TORCH_SPOTS = [
  [-3.5, 1.98, -9.9], [3.5, 1.98, -9.9], [-3.5, 1.98, 9.9], [3.5, 1.98, 9.9],
  [-4.0, 1.98, -25.1], [4.0, 1.98, -25.1], [-4.0, 1.98, 25.1], [4.0, 1.98, 25.1],
];
const FLAG_BASES = { blue: { x: 0, y: 3.4, z: -31.8 }, red: { x: 0, y: 3.4, z: 31.8 } };
const FLAG_TEAMS = ['blue', 'red'];

export function isNearTorch(pt, radius = 2.5) {
  if (!pt) return false;
  for (let i = 0; i < TORCH_SPOTS.length; i++) {
    const [tx, ty, tz] = TORCH_SPOTS[i];
    if (Math.hypot(pt.x - tx, pt.y - ty, pt.z - tz) <= radius) return true;
  }
  return false;
}

/** Manages CTF waving castle flags & hilarious Men's Boxer Shorts (Don) atop castle towers. */
export function createProps(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const M = (c, r = 0.6, m = 0.1, ex = {}) =>
    new THREE.MeshStandardMaterial({ color: c, roughness: r, metalness: m, flatShading: true, ...ex });
  const mats = {
    gold: M(0xffc940, 0.25, 0.85),
    iron: M(0x3f4854, 0.45, 0.72),
    white: M(0xf8f9fb, 0.72, 0.02),
    band: M(0x1f2937, 0.8, 0.05),
    blue: M(0x2b6cb0, 0.55, 0.1, { emissive: 0x164c99, emissiveIntensity: 0.4 }),
    red: M(0xd93838, 0.55, 0.1, { emissive: 0x991616, emissiveIntensity: 0.4 }),
    blueBeam: M(0x4ea8ff, 0.2, 0, { emissive: 0x2b6cb0, emissiveIntensity: 1.1, transparent: true, opacity: 0.25, depthWrite: false }),
    redBeam: M(0xff6b6b, 0.2, 0, { emissive: 0xd93838, emissiveIntensity: 1.1, transparent: true, opacity: 0.25, depthWrite: false }),
  };

  // Build waving Men's Boxer Shorts (Don) atop all 6 castle spires — merged by material, castShadow=false
  const boxers = [];
  const staticPoles = new THREE.Group();
  function addBoxerSpire(x, baseY, z, team, scale = 1.0) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.06 * scale, 0.08 * scale, 3.2 * scale, 6), mats.iron);
    mast.position.set(x, baseY + 1.6 * scale, z); mast.castShadow = false; mast.receiveShadow = false; staticPoles.add(mast);
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.75 * scale, 0.08 * scale, 0.08 * scale), mats.gold);
    bar.position.set(x + 0.88 * scale, baseY + 3.05 * scale, z); bar.castShadow = false; bar.receiveShadow = false; staticPoles.add(bar);

    const clothParts = new THREE.Group();
    const cloth = new THREE.Group();
    cloth.position.set(x + 0.9 * scale, baseY + 3.0 * scale, z);
    group.add(cloth);
    const dotMat = team === 'blue' ? mats.blue : mats.red;
    const mk = (geo, mat, px, py, pz) => {
      const m = new THREE.Mesh(geo, mat); m.position.set(px * scale, py * scale, pz * scale); m.castShadow = false; m.receiveShadow = false; clothParts.add(m);
    };
    mk(new THREE.BoxGeometry(1.52 * scale, 0.26 * scale, 0.24 * scale), mats.band, 0, -0.13, 0);
    mk(new THREE.BoxGeometry(0.34 * scale, 0.14 * scale, 0.28 * scale), mats.gold, 0, -0.13, 0);
    mk(new THREE.BoxGeometry(1.48 * scale, 0.56 * scale, 0.2 * scale), mats.white, 0, -0.52, 0);
    mk(new THREE.BoxGeometry(0.64 * scale, 0.62 * scale, 0.2 * scale), mats.white, -0.42, -1.08, 0);
    mk(new THREE.BoxGeometry(0.64 * scale, 0.62 * scale, 0.2 * scale), mats.white, 0.42, -1.08, 0);
    mk(new THREE.BoxGeometry(0.08 * scale, 0.36 * scale, 0.22 * scale), mats.band, 0, -0.54, 0);
    mk(new THREE.BoxGeometry(0.66 * scale, 0.09 * scale, 0.22 * scale), dotMat, -0.42, -1.36, 0);
    mk(new THREE.BoxGeometry(0.66 * scale, 0.09 * scale, 0.22 * scale), dotMat, 0.42, -1.36, 0);
    for (const [dx, dy] of [[-0.44, -0.5], [0.44, -0.46], [-0.4, -0.98], [0.44, -1.04], [-0.14, -0.7], [0.16, -0.68]]) {
      mk(new THREE.BoxGeometry(0.18 * scale, 0.18 * scale, 0.24 * scale), dotMat, dx, dy, 0);
    }
    mergeStaticGroup(clothParts, cloth);
    boxers.push({ cloth, phase: x * 0.4 + z * 0.1 });
  }

  for (const [s, team] of [[-1, 'blue'], [1, 'red']]) {
    addBoxerSpire(0, 12.9, 34.55 * s, team, 1.48);
    addBoxerSpire(-11.2, 13.7, 33.8 * s, team, 0.92);
    addBoxerSpire(11.2, 13.7, 33.8 * s, team, 0.92);
  }
  mergeStaticGroup(staticPoles, group);

  // CTF objective flags (shown only in CTF modes)
  const flags = {};
  for (const team of FLAG_TEAMS) {
    const base = FLAG_BASES[team];
    const baseRing = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.1, 8), team === 'blue' ? mats.blue : mats.red);
    baseRing.position.set(base.x, base.y + 0.05, base.z); baseRing.visible = false; group.add(baseRing);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.18, 4.4, 0.18), team === 'blue' ? mats.blueBeam : mats.redBeam);
    beam.position.set(base.x, base.y + 2.2, base.z); beam.visible = false; group.add(beam);

    const poleGroup = new THREE.Group(); poleGroup.position.set(base.x, base.y, base.z); poleGroup.visible = false; group.add(poleGroup);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 2.8, 6), mats.gold);
    pole.position.y = 1.4; pole.castShadow = true; poleGroup.add(pole);
    const finial = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), mats.gold);
    finial.position.y = 2.86; poleGroup.add(finial);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.78, 0.08), team === 'blue' ? mats.blue : mats.red);
    cloth.position.set(0.64, 2.38, 0); cloth.castShadow = true; poleGroup.add(cloth);
    flags[team] = { team, state: 'home', baseRing, beam, poleGroup, cloth };
  }

  function setFlags(flagData) {
    for (let i = 0; i < FLAG_TEAMS.length; i++) {
      const team = FLAG_TEAMS[i];
      const f = flags[team];
      if (!flagData || !flagData[team]) {
        f.baseRing.visible = false; f.beam.visible = false; f.poleGroup.visible = false;
        continue;
      }
      const d = flagData[team]; f.state = d.state;
      f.baseRing.visible = true; f.beam.visible = d.state === 'home';
      f.poleGroup.visible = d.state !== 'carried';
      if (d.state !== 'carried') f.poleGroup.position.set(d.x, d.y, d.z);
    }
  }

  const resetSolo = () => setFlags(null);
  let waveT = 0;
  function update(dt) {
    waveT += dt;
    for (let i = 0; i < boxers.length; i++) {
      const b = boxers[i];
      b.cloth.rotation.y = Math.sin(waveT * 2.8 + b.phase) * 0.26;
      b.cloth.rotation.z = Math.sin(waveT * 4.1 + b.phase) * 0.08;
    }
    for (let i = 0; i < FLAG_TEAMS.length; i++) {
      const team = FLAG_TEAMS[i], f = flags[team];
      if (f.poleGroup.visible) f.cloth.rotation.y = Math.sin(waveT * 3.6 + (team === 'blue' ? 0 : 1.5)) * 0.22;
    }
  }

  return { group, setFlags, resetSolo, update };
}
