import * as THREE from 'three';

/**
 * 6-stage atmospheric lighting keyframes (04:30 - 22:30):
 * เช้ามืด (Dawn) -> เช้า (Morning) -> เที่ยง (Noon) -> บ่าย (Afternoon) -> เย็น (Evening) -> ค่ำ (Night)
 */
const TIME_KEYFRAMES = [
  {
    // 04:30 - Pre-dawn (เช้ามืด)
    hour: 4.5,
    zenith: 0x0b1026,
    horizon: 0x26294a,
    fog: 0x1a1f3d,
    sunColor: 0x6b7db3,
    sunIntensity: 0.22,
    hemiSky: 0x27335c,
    hemiGround: 0x111626,
    hemiIntensity: 0.42,
    envIntensity: 0.32,
    exposure: 0.88,
    sunHalo: 0.15,
  },
  {
    // 05:30 - Dawn (เช้ามืด)
    hour: 5.5,
    zenith: 0x1e2b58,
    horizon: 0xd97b66,
    fog: 0x5c4f6b,
    sunColor: 0xff9e6d,
    sunIntensity: 0.55,
    hemiSky: 0x5b6ba3,
    hemiGround: 0x2c2430,
    hemiIntensity: 0.58,
    envIntensity: 0.48,
    exposure: 0.94,
    sunHalo: 0.55,
  },
  {
    // 07:00 - Morning (เช้า)
    hour: 7.0,
    zenith: 0x4b8fe2,
    horizon: 0xfbd3a8,
    fog: 0xd4d9e8,
    sunColor: 0xffc685,
    sunIntensity: 1.65,
    hemiSky: 0xaed6ff,
    hemiGround: 0x6e6259,
    hemiIntensity: 0.82,
    envIntensity: 0.82,
    exposure: 1.02,
    sunHalo: 0.45,
  },
  {
    // 12:00 - Noon (เที่ยง)
    hour: 12.0,
    zenith: 0x2b7de9,
    horizon: 0xbfe3ff,
    fog: 0xb7dcfa,
    sunColor: 0xfffef5,
    sunIntensity: 2.85,
    hemiSky: 0xd9eeff,
    hemiGround: 0x737b84,
    hemiIntensity: 1.05,
    envIntensity: 1.08,
    exposure: 1.1,
    sunHalo: 0.25,
  },
  {
    // 15:00 - Afternoon (บ่าย)
    hour: 15.0,
    zenith: 0x3b82dc,
    horizon: 0xdce7f5,
    fog: 0xc5d8ed,
    sunColor: 0xffe8ba,
    sunIntensity: 2.35,
    hemiSky: 0xc7e0ff,
    hemiGround: 0x786e60,
    hemiIntensity: 0.92,
    envIntensity: 0.96,
    exposure: 1.05,
    sunHalo: 0.35,
  },
  {
    // 17:45 - Evening / Sunset (เย็น)
    hour: 17.75,
    zenith: 0x3a3f78,
    horizon: 0xf47b4e,
    fog: 0xb86d63,
    sunColor: 0xff6e30,
    sunIntensity: 1.35,
    hemiSky: 0xd4847a,
    hemiGround: 0x422d2c,
    hemiIntensity: 0.68,
    envIntensity: 0.62,
    exposure: 0.98,
    sunHalo: 0.78,
  },
  {
    // 19:00 - Dusk transition
    hour: 19.0,
    zenith: 0x111a38,
    horizon: 0x4b3352,
    fog: 0x1d1d36,
    sunColor: 0x7c8db8,
    sunIntensity: 0.25,
    hemiSky: 0x28365e,
    hemiGround: 0x131724,
    hemiIntensity: 0.4,
    envIntensity: 0.3,
    exposure: 0.88,
    sunHalo: 0.12,
  },
  {
    // 20:30 - Night (ค่ำ)
    hour: 20.5,
    zenith: 0x050914,
    horizon: 0x101c36,
    fog: 0x0a1124,
    sunColor: 0x5c76a8,
    sunIntensity: 0.18,
    hemiSky: 0x1b294a,
    hemiGround: 0x0a0e17,
    hemiIntensity: 0.32,
    envIntensity: 0.22,
    exposure: 0.84,
    sunHalo: 0.0,
  },
  {
    // 23:00 - Late Night
    hour: 23.0,
    zenith: 0x040711,
    horizon: 0x0c152a,
    fog: 0x070d1c,
    sunColor: 0x4e6694,
    sunIntensity: 0.14,
    hemiSky: 0x16213d,
    hemiGround: 0x080b12,
    hemiIntensity: 0.28,
    envIntensity: 0.18,
    exposure: 0.82,
    sunHalo: 0.0,
  },
];

function createSkyDome() {
  const skyGeo = new THREE.SphereGeometry(260, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uZenithColor: { value: new THREE.Color(0x2b7de9) },
      uHorizonColor: { value: new THREE.Color(0xbfe3ff) },
      uSunColor: { value: new THREE.Color(0xfff5e0) },
      uSunDir: { value: new THREE.Vector3(0, 1, 0) },
      uSunHalo: { value: 0.3 },
    },
    vertexShader: `
      varying vec3 vWorldPosition;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPosition = worldPos.xyz;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform vec3 uZenithColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uSunHalo;
      varying vec3 vWorldPosition;

      void main() {
        vec3 dir = normalize(vWorldPosition);
        float h = clamp(dir.y, 0.0, 1.0);
        float grad = pow(h, 0.55);
        vec3 col = mix(uHorizonColor, uZenithColor, grad);

        // Soft solar glow near sun direction
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 12.0) * 0.45 * uSunHalo;
        float core = pow(sunDot, 180.0) * 0.9 * uSunHalo;
        col += uSunColor * (halo + core);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(skyGeo, skyMat);
  mesh.name = 'Atmospheric_SkyDome';
  return mesh;
}

/**
 * Requirements 4 & 8 — Lighting Rig + 6-Period Day-to-Night Atmospheric Cycle:
 * - HemisphereLight (sky & ground bounce)
 * - DirectionalLight (sun/moon with soft shadows)
 * - Procedural Atmospheric Sky Dome (zenith + horizon + sun halo)
 * - PointLights on lampposts (Front_Lamp_Globe_*) & car headlights (Car_*_Headlight_*)
 *   with Auto (เช้ามืด/เย็น/ค่ำ), ON, and OFF modes.
 */
export class LightingRig {
  constructor(scene, renderer = null) {
    this.scene = scene;
    this.renderer = renderer;
    this.timeOfDay = 12.0;
    this.pointLightMode = 'auto'; // 'auto' | 'on' | 'off'

    // Procedural Sky Dome
    this.skyDome = createSkyDome();
    this.scene.add(this.skyDome);

    // 1. Hemisphere Light
    this.hemiLight = new THREE.HemisphereLight(0xbcdfff, 0x4b5563, 0.85);
    this.hemiLight.position.set(0, 50, 0);
    this.scene.add(this.hemiLight);

    // 2. Sun / Moon Directional Light (with shadow map)
    this.sunLight = new THREE.DirectionalLight(0xfff5e0, 2.2);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 1;
    this.sunLight.shadow.camera.far = 190;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Visual sun sphere in sky
    this.sunMesh = new THREE.Mesh(
      new THREE.SphereGeometry(2.2, 20, 20),
      new THREE.MeshBasicMaterial({ color: 0xfff3c4, fog: false })
    );
    this.scene.add(this.sunMesh);

    // 3. Point lights containers (populated after GLB loads)
    this.lampLights = [];
    this.headlightLights = [];
    this.emissiveRefs = {
      lampGlobeMaterials: [],
      headlightMaterials: [],
      taillightMaterials: [],
    };
  }

  /**
   * Scan the calibrated GLB root and attach PointLights to lampposts & car headlights.
   */
  attachModelPointLights(root, emissiveRefs) {
    this.emissiveRefs = emissiveRefs;
    root.updateMatrixWorld(true);

    const lampPositions = [];
    const carHeadlightGroups = new Map();

    root.traverse((obj) => {
      if (!obj.isMesh) return;

      // Lamppost globes -> warm PointLight
      if (/Front_Lamp_Globe/i.test(obj.name)) {
        const box = new THREE.Box3().setFromObject(obj);
        const center = new THREE.Vector3();
        box.getCenter(center);
        lampPositions.push({ name: obj.name, pos: center });
      }

      // Car headlights -> group L & R per car
      const hlMatch = obj.name.match(/^(Car_\d+)_.*Headlight/i);
      if (hlMatch) {
        const carKey = hlMatch[1];
        const box = new THREE.Box3().setFromObject(obj);
        const center = new THREE.Vector3();
        box.getCenter(center);
        if (!carHeadlightGroups.has(carKey)) {
          carHeadlightGroups.set(carKey, []);
        }
        carHeadlightGroups.get(carKey).push(center);
      }
    });

    // Warm streetlight PointLights
    for (const lamp of lampPositions) {
      const light = new THREE.PointLight(0xffcb77, 0, 22, 1.5);
      light.position.copy(lamp.pos);
      light.position.y -= 0.15;
      light.name = `PointLight_${lamp.name}`;
      this.scene.add(light);
      this.lampLights.push(light);
    }

    // Cool-white car headlight PointLights
    for (const [carKey, positions] of carHeadlightGroups.entries()) {
      const avg = new THREE.Vector3();
      positions.forEach((p) => avg.add(p));
      avg.divideScalar(positions.length);

      const light = new THREE.PointLight(0xdbeeff, 0, 14, 1.7);
      light.position.set(avg.x, avg.y + 0.15, avg.z + 0.85);
      light.name = `PointLight_${carKey}_Headlights`;
      this.scene.add(light);
      this.headlightLights.push(light);
    }

    this.setTimeOfDay(this.timeOfDay);

    return {
      lampCount: this.lampLights.length,
      headlightCount: this.headlightLights.length,
      total: this.lampLights.length + this.headlightLights.length,
    };
  }

  setPointLightMode(mode) {
    this.pointLightMode = mode;
    this._updatePointLights();
  }

  _sampleKeyframe(hours) {
    const clamped = THREE.MathUtils.clamp(
      hours,
      TIME_KEYFRAMES[0].hour,
      TIME_KEYFRAMES[TIME_KEYFRAMES.length - 1].hour
    );

    let k0 = TIME_KEYFRAMES[0];
    let k1 = TIME_KEYFRAMES[TIME_KEYFRAMES.length - 1];

    for (let i = 0; i < TIME_KEYFRAMES.length - 1; i++) {
      if (clamped >= TIME_KEYFRAMES[i].hour && clamped <= TIME_KEYFRAMES[i + 1].hour) {
        k0 = TIME_KEYFRAMES[i];
        k1 = TIME_KEYFRAMES[i + 1];
        break;
      }
    }

    const span = Math.max(k1.hour - k0.hour, 0.001);
    const t = THREE.MathUtils.smoothstep((clamped - k0.hour) / span, 0, 1);

    const lerpColor = (c0, c1) => new THREE.Color(c0).lerp(new THREE.Color(c1), t);
    const lerpNum = (a, b) => THREE.MathUtils.lerp(a, b, t);

    return {
      zenith: lerpColor(k0.zenith, k1.zenith),
      horizon: lerpColor(k0.horizon, k1.horizon),
      fog: lerpColor(k0.fog, k1.fog),
      sunColor: lerpColor(k0.sunColor, k1.sunColor),
      sunIntensity: lerpNum(k0.sunIntensity, k1.sunIntensity),
      hemiSky: lerpColor(k0.hemiSky, k1.hemiSky),
      hemiGround: lerpColor(k0.hemiGround, k1.hemiGround),
      hemiIntensity: lerpNum(k0.hemiIntensity, k1.hemiIntensity),
      envIntensity: lerpNum(k0.envIntensity, k1.envIntensity),
      exposure: lerpNum(k0.exposure, k1.exposure),
      sunHalo: lerpNum(k0.sunHalo, k1.sunHalo),
    };
  }

  /**
   * Update full atmospheric lighting for any hour (04:30 – 22:30).
   */
  setTimeOfDay(hours) {
    this.timeOfDay = hours;
    const kf = this._sampleKeyframe(hours);

    // Solar arc: 05:30 sunrise -> 12:00 zenith -> 18:30 sunset
    const sunProgress = (hours - 5.5) / 13.0;
    const sunAngle = sunProgress * Math.PI;
    const radius = 82;

    const sunX = -Math.cos(sunAngle) * radius;
    const sunY = Math.sin(sunAngle) * radius;
    const sunZ = 28;

    const isDaytime = sunY > 2;
    if (isDaytime) {
      this.sunLight.position.set(sunX, sunY, sunZ);
      this.sunLight.castShadow = true;
    } else {
      // High cool moonlight angle during pre-dawn & night so silhouettes remain clean
      this.sunLight.position.set(24, 52, -26);
      this.sunLight.castShadow = false;
    }

    this.sunMesh.position.set(sunX, sunY, sunZ);
    this.sunMesh.visible = sunY > -3;
    this.sunMesh.material.color.copy(kf.sunColor);

    // Update Atmospheric Sky Dome
    const skyUniforms = this.skyDome.material.uniforms;
    skyUniforms.uZenithColor.value.copy(kf.zenith);
    skyUniforms.uHorizonColor.value.copy(kf.horizon);
    skyUniforms.uSunColor.value.copy(kf.sunColor);
    skyUniforms.uSunDir.value.set(sunX, sunY, sunZ).normalize();
    skyUniforms.uSunHalo.value = kf.sunHalo;

    // Background & Fog
    this.scene.background = kf.fog;
    if (this.scene.fog) {
      this.scene.fog.color.copy(kf.fog);
    }

    // Sun Directional Light
    this.sunLight.color.copy(kf.sunColor);
    this.sunLight.intensity = kf.sunIntensity;

    // Hemisphere Light
    this.hemiLight.color.copy(kf.hemiSky);
    this.hemiLight.groundColor.copy(kf.hemiGround);
    this.hemiLight.intensity = kf.hemiIntensity;

    // Reflections & Tone Mapping Exposure
    this.scene.environmentIntensity = kf.envIntensity;
    if (this.renderer) {
      this.renderer.toneMappingExposure = kf.exposure;
    }

    this._updatePointLights();
  }

  _updatePointLights() {
    let activeFactor = 0;

    if (this.pointLightMode === 'on') {
      activeFactor = 1;
    } else if (this.pointLightMode === 'off') {
      activeFactor = 0;
    } else {
      // Auto: ON during เช้ามืด (<= 06:15) and เย็น-ค่ำ (>= 17:30)
      if (this.timeOfDay >= 17.5) {
        activeFactor = THREE.MathUtils.clamp((this.timeOfDay - 17.5) / 1.0, 0, 1);
      } else if (this.timeOfDay <= 6.25) {
        activeFactor = THREE.MathUtils.clamp((6.25 - this.timeOfDay) / 0.85, 0, 1);
      } else {
        activeFactor = 0;
      }
    }

    for (const l of this.lampLights) {
      l.intensity = 28 * activeFactor;
    }
    for (const l of this.headlightLights) {
      l.intensity = 16 * activeFactor;
    }

    for (const mat of this.emissiveRefs.lampGlobeMaterials) {
      mat.emissiveIntensity = 3.5 * activeFactor;
    }
    for (const mat of this.emissiveRefs.headlightMaterials) {
      mat.emissiveIntensity = 4.0 * activeFactor;
    }
    for (const mat of this.emissiveRefs.taillightMaterials) {
      mat.emissiveIntensity = 2.2 * activeFactor;
    }
  }
}
