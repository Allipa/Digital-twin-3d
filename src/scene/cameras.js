import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

/**
 * Requirement 1 — Multi-camera rig:
 * Supports Perspective, Orthographic, and true Isometric camera modes,
 * with synced OrbitControls and smooth focus transitions onto any target Box3.
 */
export class CameraRig {
  constructor(domElement, width, height) {
    this.domElement = domElement;
    this.width = width;
    this.height = height;
    this.aspect = width / height;
    this.frustumSize = 46;

    // Perspective Camera
    this.perspectiveCamera = new THREE.PerspectiveCamera(45, this.aspect, 0.1, 600);
    this.perspectiveCamera.position.set(34, 24, 42);

    // Orthographic Camera (shared by Orthographic & Isometric modes)
    this.orthoCamera = new THREE.OrthographicCamera(
      (-this.frustumSize * this.aspect) / 2,
      (this.frustumSize * this.aspect) / 2,
      this.frustumSize / 2,
      -this.frustumSize / 2,
      -200,
      600
    );
    this.orthoCamera.position.set(38, 30, 38);

    this.mode = 'perspective';
    this.activeCamera = this.perspectiveCamera;

    // OrbitControls attached to active camera
    this.controls = new OrbitControls(this.activeCamera, this.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 160;
    this.controls.target.set(0, 3, 0);

    // Default overview state
    this.defaultTarget = new THREE.Vector3(0, 3, 0);
    this.defaultPosition = new THREE.Vector3(34, 24, 42);

    // Smooth camera transition state
    this.transition = null;

    // Cancel auto-transition if user drags manually
    this.controls.addEventListener('start', () => {
      this.transition = null;
    });
  }

  /**
   * Switch between 'perspective', 'orthographic', and 'isometric'.
   */
  setMode(newMode) {
    if (!['perspective', 'orthographic', 'isometric'].includes(newMode)) return;

    const prevTarget = this.controls.target.clone();
    const prevPos = this.activeCamera.position.clone();
    const dist = prevPos.distanceTo(prevTarget);

    this.mode = newMode;

    if (newMode === 'perspective') {
      this.activeCamera = this.perspectiveCamera;
      this.activeCamera.position.copy(prevPos);
      this.controls.enableRotate = true;
      this.controls.minPolarAngle = 0.05;
      this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    } else if (newMode === 'orthographic') {
      this.activeCamera = this.orthoCamera;
      this.activeCamera.position.copy(prevPos);
      this._syncOrthoZoomFromDistance(dist);
      this.controls.enableRotate = true;
      this.controls.minPolarAngle = 0.05;
      this.controls.maxPolarAngle = Math.PI / 2 - 0.02;
    } else if (newMode === 'isometric') {
      this.activeCamera = this.orthoCamera;
      // True isometric angle: azimuth 45 deg, elevation arctan(1/sqrt(2)) ≈ 35.264 deg -> direction (1, 1, 1)
      const isoDist = Math.max(dist, 55);
      const isoDir = new THREE.Vector3(1, 1, 1).normalize();
      const targetPos = prevTarget.clone().addScaledVector(isoDir, isoDist);
      this._syncOrthoZoomFromDistance(Math.min(dist, 52));
      this.controls.enableRotate = true;
      // Lock polar angle to true isometric elevation so orbit stays isometric
      const isoPolar = Math.acos(1 / Math.sqrt(3)); // ~54.736° from +Y
      this.controls.minPolarAngle = isoPolar;
      this.controls.maxPolarAngle = isoPolar;
      this.animateTo(targetPos, prevTarget, this.orthoCamera.zoom, 0.55);
    }

    this.controls.object = this.activeCamera;
    this.controls.target.copy(prevTarget);
    this.controls.update();
  }

  _syncOrthoZoomFromDistance(distance) {
    // Match perceived scale between perspective FOV=45° and orthographic frustum
    const vHeight = 2 * Math.tan(THREE.MathUtils.degToRad(45 / 2)) * distance;
    const zoom = THREE.MathUtils.clamp(this.frustumSize / Math.max(vHeight, 1), 0.35, 6);
    this.orthoCamera.zoom = zoom;
    this.orthoCamera.updateProjectionMatrix();
  }

  /**
   * Smoothly focus the active camera onto an area's bounding box.
   */
  focusOnBox(box, preferredOffset = [14, 11, 18]) {
    const center = new THREE.Vector3();
    const size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    const maxDim = Math.max(size.x, size.y, size.z, 5);
    let targetPos;

    if (this.mode === 'isometric') {
      const isoDir = new THREE.Vector3(1, 1, 1).normalize();
      targetPos = center.clone().addScaledVector(isoDir, 55);
    } else {
      const offsetVec = new THREE.Vector3(...preferredOffset);
      const desiredDist = Math.max(maxDim * 1.45, 13);
      offsetVec.normalize().multiplyScalar(desiredDist);
      // Keep camera comfortably above ground
      offsetVec.y = Math.max(offsetVec.y, maxDim * 0.65, 5);
      targetPos = center.clone().add(offsetVec);
    }

    const desiredZoom = THREE.MathUtils.clamp(this.frustumSize / (maxDim * 1.55), 0.6, 4.5);
    this.animateTo(targetPos, center, desiredZoom, 0.85);
  }

  /**
   * Reset camera to full campus overview.
   */
  resetView() {
    if (this.mode === 'isometric') {
      const isoDir = new THREE.Vector3(1, 1, 1).normalize();
      const pos = this.defaultTarget.clone().addScaledVector(isoDir, 60);
      this.animateTo(pos, this.defaultTarget, 1.0, 0.75);
    } else {
      this.animateTo(this.defaultPosition, this.defaultTarget, 1.0, 0.75);
    }
  }

  animateTo(targetPosition, targetLookAt, targetOrthoZoom = null, duration = 0.8) {
    this.transition = {
      startPos: this.activeCamera.position.clone(),
      endPos: targetPosition.clone(),
      startTarget: this.controls.target.clone(),
      endTarget: targetLookAt.clone(),
      startZoom: this.orthoCamera.zoom,
      endZoom: targetOrthoZoom ?? this.orthoCamera.zoom,
      elapsed: 0,
      duration,
    };
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.aspect = width / height;

    this.perspectiveCamera.aspect = this.aspect;
    this.perspectiveCamera.updateProjectionMatrix();

    this.orthoCamera.left = (-this.frustumSize * this.aspect) / 2;
    this.orthoCamera.right = (this.frustumSize * this.aspect) / 2;
    this.orthoCamera.top = this.frustumSize / 2;
    this.orthoCamera.bottom = -this.frustumSize / 2;
    this.orthoCamera.updateProjectionMatrix();
  }

  update(delta) {
    if (this.transition) {
      this.transition.elapsed += delta;
      const t = Math.min(this.transition.elapsed / this.transition.duration, 1);
      // Cubic ease-out
      const ease = 1 - Math.pow(1 - t, 3);

      this.activeCamera.position.lerpVectors(
        this.transition.startPos,
        this.transition.endPos,
        ease
      );
      this.controls.target.lerpVectors(
        this.transition.startTarget,
        this.transition.endTarget,
        ease
      );

      if (this.activeCamera.isOrthographicCamera) {
        this.orthoCamera.zoom = THREE.MathUtils.lerp(
          this.transition.startZoom,
          this.transition.endZoom,
          ease
        );
        this.orthoCamera.updateProjectionMatrix();
      }

      if (t >= 1) {
        this.transition = null;
      }
    }

    this.controls.update();
  }
}
