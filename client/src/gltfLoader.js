import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

const loader = typeof window !== 'undefined' ? new GLTFLoader() : null;
const glbCache = new Map();
const mapCache = new Map();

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
      const hasTex = Boolean(m.map || m.normalMap);
      m.flatShading = !hasTex;
      if (m.map) { m.map.wrapS = THREE.RepeatWrapping; m.map.wrapT = THREE.RepeatWrapping; m.map.anisotropy = 2; }
      if (m.normalMap) { m.normalMap.wrapS = THREE.RepeatWrapping; m.normalMap.wrapT = THREE.RepeatWrapping; m.normalMap.anisotropy = 2; m.normalScale?.set(1.0, 1.0); }
      if (typeof m.opacity === 'number' && m.opacity < 0.99) {
        m.transparent = true;
      }
      m.needsUpdate = true;
    }
  });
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
        if (scene) normalizeGlbMaterials(scene, false);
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
 * Colliders/ramps/sky domes remain untouched on the parent group for zero physics drift.
 */
export function swapStaticWithGlb(parentGroup, fallbackGroup, url) {
  if (!loader || !parentGroup || !url) return;
  loadGlb(url).then((scene) => {
    if (!scene) return;
    const clone = scene.clone(true);
    clone.name = `glb:${url}`;
    clone.matrixAutoUpdate = false;
    clone.updateMatrix();
    parentGroup.add(clone);
    if (fallbackGroup) fallbackGroup.visible = false;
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
    // Also index nested named nodes when glTF wraps primitives in a single group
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
