import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { CSS2DRenderer } from 'three/examples/jsm/renderers/CSS2DRenderer.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

import './style.css';
import { AREAS, classifyNodeToArea } from './scene/areas.js';
import { calibrateModelWithBox3, setupFanPivots } from './scene/calibration.js';
import { enhanceMaterials } from './scene/materials.js';
import { convertIdenticalToInstancedMesh } from './scene/instancing.js';
import { CameraRig } from './scene/cameras.js';
import { LightingRig } from './scene/lighting.js';
import { AreaInteractor } from './scene/interaction.js';

const container = document.getElementById('canvas-container');
const loadingOverlay = document.getElementById('loading-overlay');
const loadingStatus = document.getElementById('loading-status');

// --- Scene & Renderers ---
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ec5fc);
scene.fog = new THREE.Fog(0x8ec5fc, 85, 240);

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setSize(container.clientWidth, container.clientHeight);
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
container.appendChild(renderer.domElement);

// Environment map so metallic car paint reflects light realistically (Requirement 5)
const pmremGenerator = new THREE.PMREMGenerator(renderer);
const envRT = pmremGenerator.fromScene(new RoomEnvironment(), 0.04);
scene.environment = envRT.texture;
scene.environmentIntensity = 0.85;

// Spatial UI CSS2DRenderer (Requirement 6)
const labelRenderer = new CSS2DRenderer();
labelRenderer.setSize(container.clientWidth, container.clientHeight);
labelRenderer.domElement.style.position = 'absolute';
labelRenderer.domElement.style.top = '0';
labelRenderer.domElement.style.left = '0';
labelRenderer.domElement.style.pointerEvents = 'none';
container.appendChild(labelRenderer.domElement);

// Surrounding subtle ground plane (receives shadows outside the campus plinth)
const groundMesh = new THREE.Mesh(
  new THREE.CircleGeometry(140, 64),
  new THREE.MeshStandardMaterial({
    color: 0x334155,
    roughness: 0.95,
    metalness: 0.0,
  })
);
groundMesh.rotation.x = -Math.PI / 2;
groundMesh.position.y = -0.04;
groundMesh.receiveShadow = true;
scene.add(groundMesh);

// --- Core Rigs ---
const cameraRig = new CameraRig(
  renderer.domElement,
  container.clientWidth,
  container.clientHeight
);
const lightingRig = new LightingRig(scene, renderer);

let fanPivots = [];
let isTimePlaying = false;

const areaInteractor = new AreaInteractor(scene, cameraRig, renderer.domElement, (selectedId) => {
  document.querySelectorAll('.area-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.area === selectedId);
  });
});

// --- UI Wiring ---
function buildAreaButtons() {
  const areaListEl = document.getElementById('area-list');
  areaListEl.innerHTML = '';

  for (const area of AREAS) {
    const btn = document.createElement('button');
    btn.className = 'area-btn';
    btn.dataset.area = area.id;
    btn.innerHTML = `
      <span class="area-swatch" style="background:${area.color}"></span>
      <span><strong>${area.code}</strong> ${area.name}</span>
    `;
    btn.addEventListener('click', () => {
      areaInteractor.selectArea(area.id);
    });
    areaListEl.appendChild(btn);
  }
}

function formatTimeLabel(hours) {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  const hh = String(h).padStart(2, '0');
  const mm = String(m).padStart(2, '0');

  let period = 'ค่ำ';
  if (hours < 6.25) period = 'เช้ามืด';
  else if (hours < 10.5) period = 'เช้า';
  else if (hours < 13.5) period = 'เที่ยง';
  else if (hours < 16.75) period = 'บ่าย';
  else if (hours < 19.0) period = 'เย็น';
  else period = 'ค่ำ';

  return `${hh}:${mm} · ${period}`;
}

function setTimeUI(hours) {
  const slider = document.getElementById('time-slider');
  const display = document.getElementById('time-display');
  slider.value = String(hours);
  display.textContent = formatTimeLabel(hours);
  lightingRig.setTimeOfDay(hours);

  // Highlight active preset button if close to one
  document.querySelectorAll('[data-time]').forEach((btn) => {
    const preset = parseFloat(btn.dataset.time);
    btn.classList.toggle('active', Math.abs(hours - preset) < 0.35);
  });
}

function bindUI() {
  buildAreaButtons();

  // Collapse/expand control panel
  const btnTogglePanel = document.getElementById('btn-toggle-panel');
  const panelBody = document.getElementById('panel-body');
  btnTogglePanel.addEventListener('click', () => {
    const collapsed = panelBody.classList.toggle('collapsed');
    btnTogglePanel.textContent = collapsed ? '+' : '−';
  });

  // 1. Camera Mode Buttons
  const camBtns = document.querySelectorAll('[data-camera]');
  camBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      camBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      cameraRig.setMode(btn.dataset.camera);
    });
  });

  document.getElementById('btn-reset-view').addEventListener('click', () => {
    areaInteractor.clearSelection();
    cameraRig.resetView();
  });

  // 3. Day-to-Night Time Controls
  const timeSlider = document.getElementById('time-slider');
  const btnPlayTime = document.getElementById('btn-play-time');

  timeSlider.addEventListener('input', (e) => {
    setTimeUI(parseFloat(e.target.value));
  });

  document.querySelectorAll('[data-time]').forEach((btn) => {
    btn.addEventListener('click', () => {
      isTimePlaying = false;
      btnPlayTime.textContent = '▶ เล่นจำลองเวลาอัตโนมัติ';
      setTimeUI(parseFloat(btn.dataset.time));
    });
  });

  btnPlayTime.addEventListener('click', () => {
    isTimePlaying = !isTimePlaying;
    btnPlayTime.textContent = isTimePlaying
      ? '⏸ หยุดจำลองเวลา'
      : '▶ เล่นจำลองเวลาอัตโนมัติ';
  });

  // 4. PointLight Mode (Auto / ON / OFF)
  const plBtns = document.querySelectorAll('[data-pointlight]');
  plBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      plBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      lightingRig.setPointLightMode(btn.dataset.pointlight);
    });
  });

  setTimeUI(12.0);
}

bindUI();

// --- Load GLB Model & Run Calibration / Pivot / Instancing Pipeline ---
const loader = new GLTFLoader();
loader.load(
  './model/building_84.glb',
  (gltf) => {
    loadingStatus.textContent = 'กำลังปรับ Calibration & Pivot...';

    // 1. Tag every mesh with its raycastable Area ID before instancing
    gltf.scene.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData.areaId = classifyNodeToArea(obj.name);
      }
    });

    // 2. Calibrate center & scale using Box3 (Requirement 7)
    const calibrated = calibrateModelWithBox3(gltf.scene, 60);
    scene.add(calibrated.root);

    // 3. Enhance materials (Car metalness + emissive setup for lamps & headlights — Requirement 5)
    const emissiveRefs = enhanceMaterials(calibrated.root);

    // 4. Attach PointLights to lampposts & car headlights BEFORE instancing removes individual meshes
    const lightStats = lightingRig.attachModelPointLights(calibrated.root, emissiveRefs);

    // 5. Wrap AC fans in THREE.Group pivots so they rotate cleanly on their axis (Requirement 7)
    fanPivots = setupFanPivots(calibrated.root);

    // 6. Convert identical static elements into THREE.InstancedMesh (Requirement 3)
    const instanceStats = convertIdenticalToInstancedMesh(calibrated.root);

    // 7. Register all 6 areas for Raycasting, Highlighting & Spatial UI (Requirements 2 & 6)
    areaInteractor.registerModel(calibrated.root);

    // Update telemetry pills
    document.getElementById('stat-instanced').textContent =
      `InstancedMesh: ${instanceStats.groupsCreated} กลุ่ม (${instanceStats.meshesConverted} ชิ้น)`;
    document.getElementById('stat-pivots').textContent =
      `AC Fan Pivots: ${fanPivots.length} ตัว`;
    document.getElementById('stat-lights').textContent =
      `PointLights: ${lightStats.lampCount} เสาไฟ + ${lightStats.headlightCount} ไฟรถ`;

    // Hide loading overlay
    loadingOverlay.classList.add('hidden');
  },
  (xhr) => {
    if (xhr.total) {
      const pct = Math.round((xhr.loaded / xhr.total) * 100);
      loadingStatus.textContent = `กำลังดาวน์โหลดโมเดล ${pct}%`;
    }
  },
  (err) => {
    console.error('Failed to load GLB:', err);
    loadingStatus.textContent = 'โหลดโมเดลไม่สำเร็จ — ตรวจสอบ Console';
  }
);

// --- Resize Handler ---
window.addEventListener('resize', () => {
  const w = container.clientWidth;
  const h = container.clientHeight;
  cameraRig.resize(w, h);
  renderer.setSize(w, h);
  labelRenderer.setSize(w, h);
});

// --- Animation Loop ---
const clock = new THREE.Clock();

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.1);

  // Day-to-night autoplay
  if (isTimePlaying) {
    let nextTime = lightingRig.timeOfDay + delta * 1.1;
    if (nextTime > 22.5) nextTime = 4.5;
    setTimeUI(nextTime);
  }

  // Update camera transitions & OrbitControls
  cameraRig.update(delta);

  // Update highlight pulse animation
  areaInteractor.update(delta);

  // Render 3D scene + Spatial UI
  renderer.render(scene, cameraRig.activeCamera);
  labelRenderer.render(scene, cameraRig.activeCamera);
}

animate();
