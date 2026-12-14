import * as THREE from 'three';

/**
 * Requirement 5 + Metal Doors — PBR material refinement:
 * - Enhances car paint & rim materials with realistic metalness + roughness + environment reflections
 * - Enhances steel/metal doors (rolling shutters, metal door frames & bars) with metallic sheen
 * - Configures shadow casting/receiving and collects emissive materials for lampposts & car lights
 */
export function enhanceMaterials(root) {
  const lampGlobeMaterials = new Set();
  const headlightMaterials = new Set();
  const taillightMaterials = new Set();

  const carMetallicMaterials = new Set([
    'Mat_Car_Silver',
    'Mat_Car_Black',
    'Mat_Car_White',
    'Mat_Car_Beige',
  ]);

  const metalDoorMaterials = new Set([
    'Mat_Shop_Shutter',
    'Mat_Door_WhiteAlum',
  ]);

  root.traverse((obj) => {
    if (!obj.isMesh) return;

    obj.castShadow = true;
    obj.receiveShadow = true;

    const materials = Array.isArray(obj.material) ? obj.material : [obj.material];

    for (const mat of materials) {
      if (!mat) continue;

      const matName = mat.name || '';

      // 1. Car body surfaces -> metallic finish
      if (
        carMetallicMaterials.has(matName) ||
        (/^Car_/i.test(obj.name) && /Body|Cabin|Bumper|Rim/i.test(obj.name))
      ) {
        if ('metalness' in mat) {
          if (matName === 'Mat_Car_Silver' || /Rim/i.test(obj.name)) {
            mat.metalness = 0.92;
            mat.roughness = 0.18;
          } else if (matName === 'Mat_Car_Black') {
            mat.metalness = 0.85;
            mat.roughness = 0.2;
          } else {
            mat.metalness = 0.78;
            mat.roughness = 0.24;
          }
          mat.envMapIntensity = 1.45;
          mat.needsUpdate = true;
        }
      }

      // 2. Metal / Steel Doors (rolling shutters, shutter frames, corridor aluminum/steel doors)
      if (
        metalDoorMaterials.has(matName) ||
        /RollShutter|ShutterDoor/i.test(obj.name)
      ) {
        if ('metalness' in mat) {
          if (matName === 'Mat_Shop_Shutter' || /RollShutter|ShutterDoor_Panel/i.test(obj.name)) {
            // Galvanized steel rolling shutter door
            mat.metalness = 0.88;
            mat.roughness = 0.26;
            mat.envMapIntensity = 1.45;
          } else if (/ShutterDoor_Frame/i.test(obj.name)) {
            // Clone if shared with non-door dark frames so only metal door frame gets steel finish
            const steelFrameMat = mat.clone();
            steelFrameMat.metalness = 0.85;
            steelFrameMat.roughness = 0.28;
            steelFrameMat.envMapIntensity = 1.4;
            obj.material = steelFrameMat;
            continue;
          } else {
            // Aluminum / steel corridor door frame & bars
            mat.metalness = 0.76;
            mat.roughness = 0.26;
            mat.envMapIntensity = 1.35;
          }
          mat.needsUpdate = true;
        }
      }

      // Subtle reflectivity on glass
      if (matName === 'Mat_Glass_Dark') {
        mat.metalness = 0.25;
        mat.roughness = 0.12;
        mat.envMapIntensity = 1.25;
        mat.needsUpdate = true;
      }

      // Collect emissive materials for dynamic PointLight sync
      if (matName === 'Mat_Lamp_Globe' || /Front_Lamp_Globe/i.test(obj.name)) {
        mat.emissive = new THREE.Color(0xffd27d);
        mat.emissiveIntensity = 0;
        lampGlobeMaterials.add(mat);
      }

      if (matName === 'Mat_Car_Headlight' || /Headlight/i.test(obj.name)) {
        mat.emissive = new THREE.Color(0xeef6ff);
        mat.emissiveIntensity = 0;
        headlightMaterials.add(mat);
      }

      if (matName === 'Mat_Car_Taillight' || /Taillight/i.test(obj.name)) {
        mat.emissive = new THREE.Color(0xff2a2a);
        mat.emissiveIntensity = 0;
        taillightMaterials.add(mat);
      }
    }
  });

  return {
    lampGlobeMaterials: Array.from(lampGlobeMaterials),
    headlightMaterials: Array.from(headlightMaterials),
    taillightMaterials: Array.from(taillightMaterials),
  };
}
