import * as THREE from 'three';
import { moveAndCollide } from './physics.js';
import { buildDust2Map } from './csMapDust2.js';
import { buildCrossfireMap } from './csMapCrossfire.js';
import { buildCityMap } from './csMapCity.js';

const MAP_IDS = ['dust2', 'crossfire', 'city'];
const BUILDERS = { dust2: buildDust2Map, crossfire: buildCrossfireMap, city: buildCityMap };
const normalizeMapId = (id) => (MAP_IDS.includes(id) ? id : 'dust2');

const BUY_ZONES = {
  dust2: (team, p) => (team === 'blue' ? p.x >= 1.0 && p.x <= 22.0 && p.z >= -35.0 && p.z <= -21.0 : p.x >= -26.0 && p.x <= 14.0 && p.z >= 36.0 && p.z <= 50.0),
  crossfire: (team, p) => (team === 'blue' ? p.z >= 18 : p.z <= -22),
  city: (team, p) => (team === 'blue' ? p.z <= -33.0 : p.z >= 33.0),
};

const DEFAULT_LIGHTING = {
  bg: 0x6da9cf, fogColor: 0xc6d8e4, fogDensity: 0.0028,
  hemiSky: 0xa8d4ff, hemiGround: 0x887860, hemiInt: 1.08,
  sunColor: 0xffe9c4, sunInt: 2.65, sunPos: [42, 46, 26], shadowBound: 62, exposure: 1.08,
};

/** Multi-map facade for 101 CS (Dust 2, Half-Life Crossfire, Ruined City Island). */
export function createCsArena() {
  const group = new THREE.Group();
  group.visible = false;

  const colliders = [], ramps = [], dummies = [];
  const spawnPoint = { x: -4.2, y: 3.6, z: 42.5, yaw: 0 };
  const previewAnchor = { x: -4.2, y: 3.6, z: 42.5 };
  let activeKillY = -6.0, activeMapId = 'dust2', activeLighting = DEFAULT_LIGHTING, dummiesVisible = true;
  const cache = new Map();

  const M = (color, r = 0.72, m = 0.25, ex = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness: r, metalness: m, flatShading: true, ...ex });

  const dMats = {
    steel: M(0x283038, 0.48, 0.72), frame: M(0x414952, 0.54, 0.62),
    plate: M(0xb8a37c, 0.86, 0.05),
    plateHit: M(0xf5f2ea, 0.68, 0.04, { emissive: 0xffe0b2, emissiveIntensity: 0.45 }),
    white: M(0xf5f5f0, 0.76, 0.02),
    red: M(0xd93025, 0.52, 0.08, { emissive: 0x6e100a, emissiveIntensity: 0.25 }),
    olive: M(0x55644a, 0.82, 0.1), hpBack: M(0x161a22, 0.92, 0.05),
    hpFill: M(0xff3b3b, 0.42, 0, { emissive: 0xb81414, emissiveIntensity: 0.65 }),
    hitBox: M(0xff3b3b, 0.2, 0, { emissive: 0xff2200, emissiveIntensity: 1.4, transparent: true, opacity: 0.36, depthWrite: false }),
  };

  const addPart = (parent, geo, mat, x, y, z, cast = true, recv = true) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = recv;
    parent.add(m); return m;
  };

  function buildDummyList(parentGroup, specs) {
    const list = [];
    const safeSpecs = Array.isArray(specs) ? specs : [];
    for (let i = 0; i < safeSpecs.length; i++) {
      const spec = safeSpecs[i];
      const root = new THREE.Group();
      root.position.set(spec.x, spec.y, spec.z);
      parentGroup.add(root);

      const bodyGroup = new THREE.Group();
      root.add(bodyGroup);
      // Dark steel base/frame, olive/tan silhouette plate, white/red target bullseye
      addPart(bodyGroup, new THREE.BoxGeometry(0.92, 0.08, 0.42), dMats.steel, 0, 0.04, 0);
      addPart(bodyGroup, new THREE.BoxGeometry(0.14, 0.14, 0.66), dMats.steel, 0, 0.07, 0);
      addPart(bodyGroup, new THREE.BoxGeometry(0.1, 1.38, 0.1), dMats.frame, 0, 0.72, -0.05);
      addPart(bodyGroup, new THREE.BoxGeometry(0.76, 0.09, 0.09), dMats.frame, 0, 1.24, -0.04);
      const torso = addPart(bodyGroup, new THREE.BoxGeometry(0.64, 0.78, 0.08), dMats.plate, 0, 1.04, 0);
      addPart(bodyGroup, new THREE.BoxGeometry(0.46, 0.46, 0.03), dMats.white, 0, 1.06, 0.05, false);
      addPart(bodyGroup, new THREE.BoxGeometry(0.28, 0.28, 0.035), dMats.red, 0, 1.06, 0.058, false);
      addPart(bodyGroup, new THREE.BoxGeometry(0.12, 0.12, 0.04), dMats.white, 0, 1.06, 0.066, false);
      addPart(bodyGroup, new THREE.BoxGeometry(0.24, 0.1, 0.08), dMats.olive, 0, 1.48, 0);
      addPart(bodyGroup, new THREE.BoxGeometry(0.32, 0.36, 0.08), dMats.plate, 0, 1.7, 0);
      addPart(bodyGroup, new THREE.CylinderGeometry(0.085, 0.085, 0.035, 6), dMats.red, 0, 1.7, 0.05, false).rotation.x = Math.PI * 0.5;
      addPart(bodyGroup, new THREE.BoxGeometry(0.34, 0.08, 0.11), dMats.olive, 0, 1.9, 0.01);

      const hitBox = addPart(root, new THREE.BoxGeometry(0.92, 1.98, 0.72), dMats.hitBox, 0, 0.99, 0, false, false);
      hitBox.visible = false;
      const hpGroup = new THREE.Group();
      hpGroup.position.set(0, 2.34, 0);
      root.add(hpGroup);
      addPart(hpGroup, new THREE.BoxGeometry(1.12, 0.14, 0.04), dMats.hpBack, 0, 0, 0, false, false);
      const hpFill = addPart(hpGroup, new THREE.BoxGeometry(1.04, 0.09, 0.05), dMats.hpFill, 0, 0, 0.01, false, false);

      list.push({
        id: spec.id ?? i, group: root, bodyGroup, torso, hitBox, hpGroup, hpFill,
        spawnPos: { x: spec.x, y: spec.y, z: spec.z }, position: { x: spec.x, y: spec.y, z: spec.z },
        velocity: { x: 0, y: 0, z: 0 }, onGround: true, health: 100, maxHealth: 100,
        alive: true, respawnTimer: 0, hitFlash: 0, wobble: 0,
      });
    }
    return list;
  }

  function ensureMap(id) {
    const mapId = normalizeMapId(id);
    if (cache.has(mapId)) return cache.get(mapId);
    const built = BUILDERS[mapId]();
    const entry = {
      id: mapId, group: built.group, colliders: built.colliders || [], ramps: built.ramps || [],
      dummies: buildDummyList(built.group, built.dummySpecs),
      spawnPoint: built.spawnPoint || { x: 0, y: 0, z: 0, yaw: 0 },
      killY: Number.isFinite(built.killY) ? built.killY : -6.0,
      previewAnchor: built.previewAnchor || built.spawnPoint || { x: 0, y: 0, z: 0 },
      lighting: { ...DEFAULT_LIGHTING, ...(built.lighting || {}) },
    };
    built.group.visible = false;
    group.add(built.group);
    cache.set(mapId, entry);
    return entry;
  }

  function setMap(id) {
    const mapId = normalizeMapId(id);
    const entry = ensureMap(mapId);
    for (const [key, cached] of cache.entries()) cached.group.visible = key === mapId;
    activeMapId = mapId; activeKillY = entry.killY; activeLighting = entry.lighting;
    colliders.length = 0; colliders.push(...entry.colliders);
    ramps.length = 0; ramps.push(...entry.ramps);
    dummies.length = 0; dummies.push(...entry.dummies);
    Object.assign(spawnPoint, entry.spawnPoint);
    Object.assign(previewAnchor, entry.previewAnchor);
    for (const d of dummies) d.group.visible = dummiesVisible && d.alive;
    return entry;
  }

  function isInBuyZone(team, pos) {
    return pos ? BUY_ZONES[activeMapId](team, pos) : false;
  }

  function damageDummy(dummy, amount, knockbackVec) {
    if (!dummy || !dummy.alive) return false;
    dummy.health = Math.max(0, dummy.health - amount);
    dummy.hitFlash = 0.2; dummy.wobble = 0.35;
    if (knockbackVec) {
      dummy.velocity.x += knockbackVec.x || 0;
      dummy.velocity.y += knockbackVec.y || 0;
      dummy.velocity.z += knockbackVec.z || 0;
      if (knockbackVec.y > 0.1) dummy.onGround = false;
    }
    const r = dummy.health / dummy.maxHealth;
    dummy.hpFill.scale.x = Math.max(0.001, r);
    dummy.hpFill.position.x = -(1 - r) * 0.52;
    if (dummy.health <= 0) { dummy.alive = false; dummy.group.visible = false; dummy.respawnTimer = 2.2; return true; }
    return false;
  }

  const world = { colliders, ramps, get killY() { return activeKillY; } };
  function updateDummies(dt, camera) {
    if (!dummiesVisible) return;
    for (const d of dummies) {
      if (!d.alive) {
        if ((d.respawnTimer -= dt) <= 0) {
          d.alive = true; d.health = d.maxHealth; Object.assign(d.position, d.spawnPos);
          d.velocity.x = d.velocity.y = d.velocity.z = 0; d.onGround = true;
          d.hpFill.scale.x = 1; d.hpFill.position.x = 0; d.hitBox.visible = false; d.group.visible = true;
        }
        continue;
      }
      if (d.onGround) { const k = Math.max(0, 1 - 10 * dt); d.velocity.x *= k; d.velocity.z *= k; }
      if (Math.hypot(d.velocity.x, d.velocity.z) > 0.02 || !d.onGround || Math.abs(d.velocity.y) > 0.02) {
        moveAndCollide(d, d.velocity.x * dt, d.velocity.z * dt, dt, world);
      }
      d.group.position.set(d.position.x, d.position.y, d.position.z);
      d.hitFlash = Math.max(0, d.hitFlash - dt); d.wobble = Math.max(0, d.wobble - dt * 1.4);
      d.torso.material = d.hitFlash > 0 ? dMats.plateHit : dMats.plate;
      d.hitBox.visible = d.hitFlash > 0;
      d.bodyGroup.rotation.x = Math.sin(d.wobble * 28) * d.wobble * 0.35;
      if (camera) d.hpGroup.lookAt(camera.position);
    }
  }

  setMap('dust2');
  return {
    group, colliders, ramps, dummies, damageDummy, updateDummies,
    setDummiesVisible: (v) => { dummiesVisible = v; dummies.forEach((d) => { d.group.visible = v && d.alive; }); },
    setMap, getMapId: () => activeMapId, getLighting: () => activeLighting, isInBuyZone,
    spawnPoint, get killY() { return activeKillY; }, previewAnchor,
  };
}
