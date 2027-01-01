import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Merges all static Mesh children inside staticGroup by material + shadow flags into targetParent. */
export function mergeStaticGroup(staticGroup, targetParent) {
  staticGroup.updateMatrixWorld(true);
  const buckets = new Map();
  staticGroup.traverse((obj) => {
    if (!obj.isMesh || !obj.geometry || !obj.material) return;
    const key = `${obj.material.uuid}|${obj.castShadow ? 1 : 0}|${obj.receiveShadow ? 1 : 0}`;
    let b = buckets.get(key);
    if (!b) {
      b = { mat: obj.material, castShadow: obj.castShadow, receiveShadow: obj.receiveShadow, geos: [] };
      buckets.set(key, b);
    }
    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    g.applyMatrix4(obj.matrixWorld);
    b.geos.push(g);
    obj.geometry.dispose();
  });

  const mergedMeshes = [];
  for (const b of buckets.values()) {
    if (!b.geos.length) continue;
    const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
    if (b.geos.length > 1) for (let i = 0; i < b.geos.length; i++) b.geos[i].dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, b.mat);
    mesh.castShadow = b.castShadow;
    mesh.receiveShadow = b.receiveShadow;
    mesh.matrixAutoUpdate = false;
    mesh.updateMatrix();
    targetParent.add(mesh);
    mergedMeshes.push(mesh);
  }
  staticGroup.clear();
  return mergedMeshes;
}
