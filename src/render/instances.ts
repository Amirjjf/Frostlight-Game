import { Frustum, InstancedMesh, LOD, Matrix4, Quaternion, Sphere, Vector3, type Object3D, type PerspectiveCamera, type TypedArray } from 'three';

function swap(data: TypedArray, size: number, a: number, b: number) {
  for (let k = 0; k < size; k++) {
    const i = a * size + k, j = b * size + k, temp = data[i];
    data[i] = data[j];
    data[j] = temp;
  }
}

// Each outdoor LOD bins a whole district by distance. Its bounding sphere
// covers every bin, even when all the nearest twigs are behind the camera.
// Keep the visible instances at the front of each bin, without discarding
// the others. All finishes on one model share the same transform buffer.
function batch(mesh: InstancedMesh) {
  const bounds = mesh.geometry.boundingSphere!.clone();
  const meshes = [mesh];
  const matrices = mesh.instanceMatrix;
  let colors = mesh.instanceColor;
  const triangles = Math.min(mesh.geometry.drawRange.count, mesh.geometry.index?.count ?? 0) / 3;
  let version = -1, total = 0, visible = 0;
  return {
    add(other: InstancedMesh) {
      bounds.union(other.geometry.boundingSphere!);
      colors ??= other.instanceColor;
      meshes.push(other);
    },
    select(frustum: Frustum, moved: boolean, eye: Vector3, sphere: Sphere, matrix: Matrix4) {
      if (version !== matrices.version || total !== mesh.count || moved) {
        total = mesh.count;
        // The distant LODs can have tens of thousands of six-triangle
        // stones. It costs less to clip those few vertices on the GPU.
        const clip = triangles >= 36;
        visible = clip ? 0 : total;
        let changed = false;
        for (let i = 0; clip && i < total; i++) {
          mesh.getMatrixAt(i, matrix);
          sphere.copy(bounds).applyMatrix4(matrix);
          // Between selections the eye can shift 20 cm and turn 0.029
          // radians. Leave another 10 cm for the sinking paving shader.
          sphere.radius += 0.3 + 0.03 * eye.distanceTo(sphere.center);
          if (!frustum.intersectsSphere(sphere)) continue;
          if (i !== visible) {
            swap(matrices.array, 16, i, visible);
            if (colors) swap(colors.array, 3, i, visible);
            changed = true;
          }
          visible++;
        }
        if (changed) {
          matrices.needsUpdate = true;
          if (colors) colors.needsUpdate = true;
        }
        version = matrices.version;
      }
      for (const part of meshes) {
        part.count = visible;
        if (!visible) part.visible = false;
      }
    },
    restore() {
      for (const part of meshes) {
        part.count = total;
        if (!visible) part.visible = true;
      }
    },
  };
}

export function streetInstances(root: Object3D) {
  const levels: LOD[] = [];
  const bins = new Map<InstancedMesh['instanceMatrix'], ReturnType<typeof batch>>();
  // The outdoor assembly stores instance transforms in world space.
  for (const object of root.children) {
    if (!(object instanceof LOD) || !object.autoUpdate || !object.children.length ||
        !object.children.every(child => child instanceof InstancedMesh && child.visible &&
          child.geometry.boundingSphere && !child.material.transparent)) continue;
    levels.push(object);
    object.autoUpdate = false;
    for (const mesh of object.children as InstancedMesh[]) {
      const bin = bins.get(mesh.instanceMatrix);
      if (bin) bin.add(mesh);
      else bins.set(mesh.instanceMatrix, batch(mesh));
    }
  }
  const groups = Array.from(bins.values());
  const frustum = new Frustum(), matrix = new Matrix4(), lens = new Matrix4(), sphere = new Sphere();
  const eye = new Vector3(Infinity, Infinity, Infinity), facing = new Quaternion();
  let selected = false;
  return {
    select(camera: PerspectiveCamera, shadows: boolean) {
      camera.updateMatrixWorld();
      for (const level of levels) level.update(camera);
      // On shadow refreshes leave all bins intact. An offscreen tree can
      // still cast a shadow on the street.
      if (shadows) return;
      selected = true;
      const moved = eye.distanceToSquared(camera.position) > 0.04 ||
        Math.abs(facing.dot(camera.quaternion)) < 0.9999 || !lens.equals(camera.projectionMatrix);
      if (moved) {
        eye.copy(camera.position);
        facing.copy(camera.quaternion);
        lens.copy(camera.projectionMatrix);
        frustum.setFromProjectionMatrix(matrix.multiplyMatrices(lens, camera.matrixWorldInverse));
      }
      for (const group of groups) group.select(frustum, moved, eye, sphere, matrix);
    },
    restore() {
      if (!selected) return;
      for (const group of groups) group.restore();
      selected = false;
    },
    dispose() {
      for (const level of levels) level.autoUpdate = true;
    },
  };
}
