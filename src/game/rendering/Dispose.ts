import * as THREE from 'three';

/**
 * Recursively disposes geometries, materials, and owned CanvasTextures in an Object3D subtree.
 * Skips any resource explicitly flagged with `userData.shared = true` so pooled or cached
 * textures (such as the shared contact-shadow texture) remain alive.
 */
export function disposeObjectSubtree(root: THREE.Object3D): void {
  const seenGeo = new Set<THREE.BufferGeometry>();
  const seenMat = new Set<THREE.Material>();
  const seenTex = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh | THREE.Line | THREE.Points;
    if (mesh.geometry && !mesh.geometry.userData?.shared) {
      seenGeo.add(mesh.geometry);
    }
    const matOrArr = (mesh as THREE.Mesh).material;
    if (!matOrArr) return;
    const mats = Array.isArray(matOrArr) ? matOrArr : [matOrArr];
    for (const mat of mats) {
      if (!mat || mat.userData?.shared) continue;
      seenMat.add(mat);
      const record = mat as unknown as Record<string, unknown>;
      for (const key of [
        'map',
        'normalMap',
        'bumpMap',
        'roughnessMap',
        'metalnessMap',
        'emissiveMap',
        'alphaMap',
        'aoMap',
        'clearcoatRoughnessMap',
        'sheenColorMap',
        'specularIntensityMap',
      ]) {
        const val = record[key];
        if (val instanceof THREE.Texture && !val.userData?.shared) {
          seenTex.add(val);
        }
      }
    }
  });

  seenTex.forEach((t) => t.dispose());
  seenMat.forEach((m) => m.dispose());
  seenGeo.forEach((g) => g.dispose());
}
