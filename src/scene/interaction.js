import * as THREE from 'three';
import { CSS2DObject } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { AREA_MAP, AREAS } from './areas.js';

/**
 * Requirements 2 & 6 — Raycasting, Highlighting, Spatial UI, and Camera Focus:
 * - Raycasts against all meshes & InstancedMeshes belonging to the 6 defined areas
 * - On click:
 *   1. Shows Spatial UI (CSS2DObject) displaying the area's Thai name & details
 *   2. Highlights the area (emissive tint + glowing bounding outline & ground highlight)
 *   3. Focuses the camera smoothly onto the area's bounding box
 */
export class AreaInteractor {
  constructor(scene, cameraRig, domElement, onSelectChange) {
    this.scene = scene;
    this.cameraRig = cameraRig;
    this.domElement = domElement;
    this.onSelectChange = onSelectChange;

    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.pointerDownPos = { x: 0, y: 0 };

    this.raycastTargets = [];
    this.areaMeshes = new Map(); // areaId -> Array<Mesh | InstancedMesh>
    this.areaBoxes = new Map(); // areaId -> THREE.Box3
    this.originalMaterials = new Map(); // mesh -> original material

    this.selectedAreaId = null;
    this.highlightGroup = new THREE.Group();
    this.highlightGroup.name = 'Area_Highlight_Group';
    this.scene.add(this.highlightGroup);

    this.spatialLabel = null;
    this.highlightPulseTime = 0;

    this._bindEvents();
  }

  /**
   * Register all meshes & InstancedMeshes inside `root` into their respective area buckets
   * and compute each area's exact world Box3.
   */
  registerModel(root) {
    root.updateMatrixWorld(true);

    for (const area of AREAS) {
      this.areaMeshes.set(area.id, []);
      this.areaBoxes.set(area.id, new THREE.Box3());
    }

    root.traverse((obj) => {
      if (!obj.isMesh) return;
      const areaId = obj.userData.areaId;
      if (!areaId || !this.areaMeshes.has(areaId)) return;

      this.raycastTargets.push(obj);
      this.areaMeshes.get(areaId).push(obj);

      // Expand area bounding box accurately for both Mesh and InstancedMesh
      const meshBox = new THREE.Box3().setFromObject(obj);
      if (!meshBox.isEmpty()) {
        this.areaBoxes.get(areaId).union(meshBox);
      }
    });
  }

  _bindEvents() {
    this.domElement.addEventListener('pointerdown', (e) => {
      this.pointerDownPos.x = e.clientX;
      this.pointerDownPos.y = e.clientY;
    });

    this.domElement.addEventListener('pointermove', (e) => {
      this._updatePointer(e);
      const hitAreaId = this._raycastArea();
      this.domElement.style.cursor = hitAreaId ? 'pointer' : 'grab';
    });

    this.domElement.addEventListener('pointerup', (e) => {
      // Ignore drags (OrbitControls pan/rotate)
      const dx = e.clientX - this.pointerDownPos.x;
      const dy = e.clientY - this.pointerDownPos.y;
      if (Math.hypot(dx, dy) > 5) return;

      // Only respond to primary click
      if (e.button !== 0) return;

      this._updatePointer(e);
      const hitAreaId = this._raycastArea();
      if (hitAreaId) {
        this.selectArea(hitAreaId);
      } else {
        this.clearSelection();
      }
    });
  }

  _updatePointer(event) {
    const rect = this.domElement.getBoundingClientRect();
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
  }

  _raycastArea() {
    if (!this.raycastTargets.length) return null;
    this.raycaster.setFromCamera(this.pointer, this.cameraRig.activeCamera);
    const hits = this.raycaster.intersectObjects(this.raycastTargets, false);
    if (!hits.length) return null;
    return hits[0].object.userData.areaId || null;
  }

  /**
   * Select an area by ID (from 3D raycast click or UI button).
   */
  selectArea(areaId) {
    const area = AREA_MAP[areaId];
    const box = this.areaBoxes.get(areaId);
    if (!area || !box || box.isEmpty()) return;

    this._clearHighlightMeshes();
    this._removeSpatialLabel();

    this.selectedAreaId = areaId;
    this.highlightPulseTime = 0;

    // 1. Apply emissive highlight to all meshes in this area
    const highlightColor = new THREE.Color(area.color);
    const meshes = this.areaMeshes.get(areaId) || [];
    for (const mesh of meshes) {
      if (!mesh.material || Array.isArray(mesh.material)) continue;
      if (!this.originalMaterials.has(mesh)) {
        this.originalMaterials.set(mesh, mesh.material);
      }
      const cloned = mesh.material.clone();
      if ('emissive' in cloned) {
        cloned.emissive = cloned.emissive.clone().lerp(highlightColor, 0.45);
        cloned.emissiveIntensity = Math.max(cloned.emissiveIntensity || 0, 0.35);
      }
      mesh.material = cloned;
    }

    // 2. Add glowing bounding wireframe & ground highlight pad around the area
    this._createAreaHighlightOverlay(box, area.color);

    // 3. Create Spatial UI floating above the area
    this._createSpatialLabel(area, box);

    // 4. Focus camera target on the area
    this.cameraRig.focusOnBox(box, area.cameraOffset);

    if (this.onSelectChange) {
      this.onSelectChange(areaId);
    }
  }

  clearSelection() {
    if (!this.selectedAreaId) return;
    this._clearHighlightMeshes();
    this._removeSpatialLabel();
    this.selectedAreaId = null;

    if (this.onSelectChange) {
      this.onSelectChange(null);
    }
  }

  _clearHighlightMeshes() {
    // Restore original materials
    for (const [mesh, origMat] of this.originalMaterials.entries()) {
      if (mesh.material && mesh.material !== origMat) {
        mesh.material.dispose();
      }
      mesh.material = origMat;
    }
    this.originalMaterials.clear();

    // Clear overlay meshes
    while (this.highlightGroup.children.length > 0) {
      const child = this.highlightGroup.children[0];
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
      this.highlightGroup.remove(child);
    }
  }

  _createAreaHighlightOverlay(box, colorHex) {
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const color = new THREE.Color(colorHex);
    const pad = 0.4;

    // Clean, steady wireframe bounding box (no coplanar ground plane -> zero z-fighting)
    const boxGeom = new THREE.BoxGeometry(size.x + pad, size.y + pad, size.z + pad);
    const edges = new THREE.EdgesGeometry(boxGeom);
    boxGeom.dispose();
    const lineMat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      depthTest: true,
      depthWrite: false,
    });
    const wireframe = new THREE.LineSegments(edges, lineMat);
    wireframe.position.copy(center);
    wireframe.renderOrder = 2;
    wireframe.name = 'Highlight_Wireframe';
    this.highlightGroup.add(wireframe);

    // Crisp outer perimeter outline slightly above base (avoids overlapping floor slabs)
    const halfX = (size.x + pad * 2.2) / 2;
    const halfZ = (size.z + pad * 2.2) / 2;
    const y = Math.max(box.min.y, 0.0) + 0.12;
    const borderPoints = [
      new THREE.Vector3(center.x - halfX, y, center.z - halfZ),
      new THREE.Vector3(center.x + halfX, y, center.z - halfZ),
      new THREE.Vector3(center.x + halfX, y, center.z + halfZ),
      new THREE.Vector3(center.x - halfX, y, center.z + halfZ),
    ];
    const borderGeom = new THREE.BufferGeometry().setFromPoints(borderPoints);
    const borderMat = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
    });
    const borderLoop = new THREE.LineLoop(borderGeom, borderMat);
    borderLoop.renderOrder = 3;
    borderLoop.name = 'Highlight_BaseBorder';
    this.highlightGroup.add(borderLoop);
  }

  _createSpatialLabel(area, box) {
    const center = new THREE.Vector3();
    box.getCenter(center);

    const wrapper = document.createElement('div');
    wrapper.className = 'spatial-label';
    wrapper.style.setProperty('--spatial-accent', area.color);

    wrapper.innerHTML = `
      <div class="spatial-card">
        <div class="spatial-card-head">
          <span class="spatial-badge">Area ${area.code}</span>
          <button class="spatial-close" title="ปิด">✕</button>
        </div>
        <div class="spatial-title">${area.name}</div>
        <div class="spatial-desc">${area.description}</div>
      </div>
      <div class="spatial-stem"></div>
      <div class="spatial-dot"></div>
    `;

    const closeBtn = wrapper.querySelector('.spatial-close');
    closeBtn.addEventListener('pointerdown', (e) => e.stopPropagation());
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.clearSelection();
    });

    const labelObj = new CSS2DObject(wrapper);
    labelObj.position.set(center.x, box.max.y + 1.2, center.z);
    labelObj.center.set(0.5, 1.0);
    this.scene.add(labelObj);
    this.spatialLabel = labelObj;
  }

  _removeSpatialLabel() {
    if (this.spatialLabel) {
      this.scene.remove(this.spatialLabel);
      this.spatialLabel = null;
    }
  }

  update() {
    // Keep highlight steady (no pulsing/flickering)
  }
}
