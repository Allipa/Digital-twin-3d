import * as THREE from 'three';

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

/**
 * Compute a structural signature for a BufferGeometry so identical repeated
 * components (windows, louvers, roof grid panels, pergola slats, bollards, AC bodies, etc.)
 * exported as separate meshes from Blender can be detected and batched into InstancedMesh.
 */
function getGeometrySignature(geometry) {
  const pos = geometry.attributes.position;
  if (!pos) return null;

  geometry.computeBoundingBox();
  const box = geometry.boundingBox;
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);

  const indexCount = geometry.index ? geometry.index.count : 0;

  // Sample first & last vertex for extra collision safety
  const fx = round3(pos.getX(0));
  const fy = round3(pos.getY(0));
  const fz = round3(pos.getZ(0));
  const last = pos.count - 1;
  const lx = round3(pos.getX(last));
  const ly = round3(pos.getY(last));
  const lz = round3(pos.getZ(last));

  return [
    pos.count,
    indexCount,
    round3(size.x),
    round3(size.y),
    round3(size.z),
    round3(center.x),
    round3(center.y),
    round3(center.z),
    fx,
    fy,
    fz,
    lx,
    ly,
    lz,
  ].join('|');
}

/**
 * Requirement 3 — Convert identical static meshes into THREE.InstancedMesh.
 * Groups by (areaId + material + geometrySignature) so each InstancedMesh belongs
 * cleanly to one raycastable area and preserves exact materials, shadows, and transforms.
 */
export function convertIdenticalToInstancedMesh(root) {
  root.updateMatrixWorld(true);
  const invRootMatrix = root.matrixWorld.clone().invert();

  const buckets = new Map();

  root.traverse((obj) => {
    if (!obj.isMesh || obj.isInstancedMesh) return;
    // Skip animated pivot children (e.g., spinning AC fans)
    if (obj.userData.isAnimatedPivotChild) return;
    // Skip multi-material meshes for clean single-material instancing
    if (Array.isArray(obj.material) || !obj.material) return;

    const geomSig = getGeometrySignature(obj.geometry);
    if (!geomSig) return;

    const areaId = obj.userData.areaId || 'unassigned';
    const key = `${areaId}::${obj.material.uuid}::${geomSig}`;

    if (!buckets.has(key)) {
      buckets.set(key, []);
    }
    buckets.get(key).push(obj);
  });

  const instancedContainer = new THREE.Group();
  instancedContainer.name = 'Instanced_Elements_Group';
  root.add(instancedContainer);

  let groupsCreated = 0;
  let meshesConverted = 0;
  const tempMat = new THREE.Matrix4();

  for (const [, meshes] of buckets.entries()) {
    if (meshes.length < 2) continue;

    const template = meshes[0];
    const instancedMesh = new THREE.InstancedMesh(
      template.geometry,
      template.material,
      meshes.length
    );

    instancedMesh.name = `Instanced_${template.name}_x${meshes.length}`;
    instancedMesh.castShadow = template.castShadow;
    instancedMesh.receiveShadow = template.receiveShadow;
    instancedMesh.userData.areaId = template.userData.areaId;
    instancedMesh.userData.isInstancedGroup = true;

    meshes.forEach((mesh, idx) => {
      tempMat.multiplyMatrices(invRootMatrix, mesh.matrixWorld);
      instancedMesh.setMatrixAt(idx, tempMat);
      // Remove original redundant mesh from scene graph
      if (mesh.parent) {
        mesh.parent.remove(mesh);
      }
    });

    instancedMesh.instanceMatrix.needsUpdate = true;
    instancedMesh.computeBoundingBox();
    instancedMesh.computeBoundingSphere();

    instancedContainer.add(instancedMesh);
    groupsCreated += 1;
    meshesConverted += meshes.length;
  }

  return {
    groupsCreated,
    meshesConverted,
    drawCallsSaved: meshesConverted - groupsCreated,
  };
}
