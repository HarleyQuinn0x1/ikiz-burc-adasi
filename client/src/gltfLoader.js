import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = typeof window !== 'undefined' ? new GLTFLoader() : null;
const glbCache = new Map();
const mapCache = new Map();
const loadedScenes = new Set();
let curQuality = 'high';
let curEnvMap = null;
let glbReadyHook = null;

function applyQualityToMat(m, level, envMap) {
  if (!m) return;
  if (m.userData._origNormalMap === undefined) {
    m.userData._origNormalMap = m.normalMap || null;
    m.userData._isMetallic = (m.metalness ?? 0) >= 0.32 || (m.roughness ?? 1) <= 0.48;
  }
  const wantNormal = level !== 'low' ? (m.userData._origNormalMap || null) : null;
  const wantEnv = level === 'high' && m.userData._isMetallic && envMap ? envMap : null;
  const aniso = level === 'high' ? 2 : 1;
  let dirty = false;
  if (m.normalMap !== wantNormal) { m.normalMap = wantNormal; dirty = true; }
  if (m.envMap !== wantEnv) {
    m.envMap = wantEnv;
    m.envMapIntensity = wantEnv ? 0.78 : 0;
    dirty = true;
  } else if (!wantEnv && m.envMapIntensity !== 0) {
    m.envMapIntensity = 0;
  }
  if (m.map && m.map.anisotropy !== aniso) { m.map.anisotropy = aniso; m.map.needsUpdate = true; }
  if (m.normalMap && m.normalMap.anisotropy !== aniso) { m.normalMap.anisotropy = aniso; m.normalMap.needsUpdate = true; }
  if (dirty) m.needsUpdate = true;
}

function normalizeGlbMaterials(root, forceNoShadow = false) {
  root.traverse((obj) => {
    if (!obj.isMesh) return;
    const isNoShadow = forceNoShadow
      || obj.name.startsWith('NO_SHADOW_')
      || Boolean(obj.parent?.name?.startsWith('NO_SHADOW_'));
    obj.castShadow = !isNoShadow;
    obj.receiveShadow = true;
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const m of mats) {
      if (!m) continue;
      if (m.map) { m.map.wrapS = THREE.RepeatWrapping; m.map.wrapT = THREE.RepeatWrapping; }
      if (m.normalMap) { m.normalMap.wrapS = THREE.RepeatWrapping; m.normalMap.wrapT = THREE.RepeatWrapping; m.normalScale?.set(1.0, 1.0); }
      const hasTex = Boolean(m.map || m.normalMap);
      m.flatShading = !hasTex;
      if (typeof m.opacity === 'number' && m.opacity < 0.99) m.transparent = true;
      applyQualityToMat(m, curQuality, curEnvMap);
      m.needsUpdate = true;
    }
  });
}

/** Updates normalMap, selective metallic IBL envMap & texture anisotropy across all loaded GLBs. */
export function setGlbQuality(level, envMap = null) {
  curQuality = level === 'low' || level === 'medium' ? level : 'high';
  curEnvMap = envMap || null;
  for (const scene of loadedScenes) {
    scene.traverse((obj) => {
      if (!obj.isMesh) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) applyQualityToMat(m, curQuality, curEnvMap);
    });
  }
}

export function setGlbReadyHook(fn) {
  glbReadyHook = typeof fn === 'function' ? fn : null;
}

/**
 * Loads and caches a Blender-exported `.glb` scene graph.
 * Safe no-op in headless Node environments (`typeof window === 'undefined'`).
 */
export function loadGlb(url) {
  if (!loader || !url) return Promise.resolve(null);
  if (glbCache.has(url)) return glbCache.get(url);
  const p = new Promise((resolve) => {
    loader.load(
      url,
      (gltf) => {
        const scene = gltf?.scene || null;
        if (scene) {
          normalizeGlbMaterials(scene, false);
          loadedScenes.add(scene);
        }
        resolve(scene);
      },
      undefined,
      () => resolve(null),
    );
  });
  glbCache.set(url, p);
  return p;
}

/**
 * Swaps a procedural static fallback group with a loaded Blender `.glb` map once ready.
 * Freezes every static node matrix, disposes fallback geometries, and notifies ready hook.
 */
export function swapStaticWithGlb(parentGroup, fallbackGroup, url) {
  if (!loader || !parentGroup || !url) return;
  loadGlb(url).then((scene) => {
    if (!scene) return;
    const clone = scene.clone(true);
    clone.name = `glb:${url}`;
    clone.traverse((o) => {
      o.matrixAutoUpdate = false;
      o.updateMatrix();
    });
    parentGroup.add(clone);
    if (fallbackGroup) {
      fallbackGroup.traverse((c) => {
        if (c.isMesh && c.geometry) c.geometry.dispose();
      });
      parentGroup.remove(fallbackGroup);
    }
    glbReadyHook?.(parentGroup, clone, url);
  });
}

/**
 * Loads a multi-asset `.glb` (weapons or character parts) and indexes direct child nodes by name.
 */
export function getGlbMeshMap(url) {
  if (!loader || !url) return Promise.resolve(null);
  if (mapCache.has(url)) return mapCache.get(url);
  const p = loadGlb(url).then((scene) => {
    if (!scene) return null;
    const map = {};
    for (const child of scene.children) {
      if (child.name) map[child.name] = child;
    }
    scene.traverse((obj) => {
      if (obj !== scene && obj.name && !map[obj.name]) {
        map[obj.name] = obj;
      }
    });
    return map;
  });
  mapCache.set(url, p);
  return p;
}

/** Clones a GLB mesh/group safely with shadows disabled (for FPS viewmodels / hats). */
export function cloneGlbPart(node, overrideMat = null, castShadow = false) {
  if (!node) return null;
  const clone = node.clone(true);
  clone.position.set(0, 0, 0);
  clone.rotation.set(0, 0, 0);
  clone.scale.set(1, 1, 1);
  clone.traverse((c) => {
    if (!c.isMesh) return;
    c.castShadow = castShadow;
    c.receiveShadow = castShadow;
    if (overrideMat) c.material = overrideMat;
  });
  return clone;
}
