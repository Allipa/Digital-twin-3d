import * as THREE from 'three';

/**
 * Requirement 7 — Calibration with Box3:
 * Centers the loaded GLB model on X/Z, rests its lowest point on Y = 0,
 * and normalizes its largest horizontal/overall extent to `targetSize`.
 *
 * Returns a root THREE.Group containing the calibrated model + bounding info.
 */
export function calibrateModelWithBox3(loadedScene, targetSize = 60) {
  const calibratedRoot = new THREE.Group();
  calibratedRoot.name = 'Calibrated_Campus_Root';

  loadedScene.updateMatrixWorld(true);
  const rawBox = new THREE.Box3().setFromObject(loadedScene);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  rawBox.getSize(rawSize);
  rawBox.getCenter(rawCenter);

  const maxDim = Math.max(rawSize.x, rawSize.y, rawSize.z) || 1;
  const scaleFactor = targetSize / maxDim;

  // Offset the model so X/Z are centered at 0 and ground (min.y) sits cleanly at Y = 0
  loadedScene.position.set(
    -rawCenter.x * scaleFactor,
    -rawBox.min.y * scaleFactor,
    -rawCenter.z * scaleFactor
  );
  loadedScene.scale.setScalar(scaleFactor);

  calibratedRoot.add(loadedScene);
  calibratedRoot.updateMatrixWorld(true);

  const finalBox = new THREE.Box3().setFromObject(calibratedRoot);
  const finalSize = new THREE.Vector3();
  const finalCenter = new THREE.Vector3();
  finalBox.getSize(finalSize);
  finalBox.getCenter(finalCenter);

  return {
    root: calibratedRoot,
    scaleFactor,
    box: finalBox,
    size: finalSize,
    center: finalCenter,
  };
}

/**
 * Requirement 7 — Pivot Groups for sub-part rotation:
 * Finds all AC condenser fan meshes (`*_AC_*_Fan` / `Roof_Equip_Fan_*`),
 * wraps each in a `THREE.Group` positioned at the fan's exact local bounding-box center,
 * offsets the mesh by `-center`, and determines the spin axis from its thinnest dimension.
 */
export function setupFanPivots(root) {
  const fanMeshes = [];
  root.traverse((obj) => {
    if (obj.isMesh && /_Fan(_\d+)?$/i.test(obj.name)) {
      fanMeshes.push(obj);
    }
  });

  const pivots = [];

  for (const fanMesh of fanMeshes) {
    const parent = fanMesh.parent;
    if (!parent) continue;

    // Ensure geometry bounding box is available
    fanMesh.geometry.computeBoundingBox();
    const geomBox = fanMesh.geometry.boundingBox.clone();
    const localCenter = new THREE.Vector3();
    const localSize = new THREE.Vector3();
    geomBox.getCenter(localCenter);
    geomBox.getSize(localSize);

    // Determine spin axis: a fan blade/disc is thinnest along its rotation axis
    let axis = 'z';
    if (localSize.x <= localSize.y && localSize.x <= localSize.z) {
      axis = 'x';
    } else if (localSize.y <= localSize.x && localSize.y <= localSize.z) {
      axis = 'y';
    } else {
      axis = 'z';
    }

    // Create pivot Group at the mesh's exact center in parent space
    const pivot = new THREE.Group();
    pivot.name = `${fanMesh.name}_Pivot`;

    // Copy mesh's transform into pivot, shifted by localCenter (in mesh's local space)
    pivot.position.copy(fanMesh.position);
    pivot.quaternion.copy(fanMesh.quaternion);
    pivot.scale.copy(fanMesh.scale);

    // Move pivot to the geometry center transformed by the mesh's local SRT
    const worldOffset = localCenter
      .clone()
      .multiply(fanMesh.scale)
      .applyQuaternion(fanMesh.quaternion);
    pivot.position.add(worldOffset);

    // Re-parent the fan mesh inside the pivot and zero its transform except -localCenter
    parent.add(pivot);
    pivot.add(fanMesh);
    fanMesh.position.copy(localCenter).negate();
    fanMesh.quaternion.identity();
    fanMesh.scale.set(1, 1, 1);

    // Mark so instancing pass does not merge animated fan parts
    fanMesh.userData.isAnimatedPivotChild = true;
    pivot.userData.areaId = fanMesh.userData.areaId;

    // Give each fan a slightly varied angular speed for natural realism
    const speed = 7.5 + (pivots.length % 5) * 1.1;
    pivots.push({
      group: pivot,
      mesh: fanMesh,
      axis,
      speed,
    });
  }

  return pivots;
}

/**
 * Rotate all AC fan pivot groups around their calibrated local axis.
 */
export function updateFanPivots(pivots, delta, enabled = true) {
  if (!enabled || !pivots.length) return;
  for (const p of pivots) {
    p.group.rotation[p.axis] += p.speed * delta;
  }
}
