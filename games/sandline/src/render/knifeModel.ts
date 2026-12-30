import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { externalAssetsEnabled } from '../game/externalAssets';

let importedTemplate: THREE.Group | undefined;
let importPromise: Promise<void> | undefined;

export function knifeAssetSource(): string {
  return importedTemplate ? 'classic-knife-glb' : 'procedural-tactical-knife';
}

export function loadKnifeAsset(anisotropy = 1): Promise<void> {
  if (!externalAssetsEnabled()) return Promise.resolve();
  return (importPromise ??= (async () => {
    const gltf = await new GLTFLoader().loadAsync(`${import.meta.env?.BASE_URL ?? '/'}assets/runtime/classic-knife.glb`);
    const model = gltf.scene,
      source = model.getObjectByName('classic-knife');
    model.name = 'classic-knife-knife';
    model.userData = { ...model.userData, ...source?.userData, assetSource: 'classic-knife-glb', assetKind: 'knife' };
    const textureAnisotropy = Number.isFinite(anisotropy) ? Math.max(1, Math.min(4, anisotropy)) : 1;
    model.traverse(o => {
      if (!(o instanceof THREE.Mesh)) return;
      o.castShadow = o.receiveShadow = true;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if (m instanceof THREE.MeshStandardMaterial) {
          for (const t of [m.map, m.normalMap, m.roughnessMap, m.metalnessMap, m.aoMap]) if (t) t.anisotropy = textureAnisotropy;
        }
      }
    });
    importedTemplate = model;
  })().catch(error => {
    importPromise = undefined;
    throw error;
  }));
}

/**
 * Authored procedural combat Bowie knife (+Y blade axis in local grip space, matching sampleKnifeMotion).
 */
export function createKnifeModel(): THREE.Group {
  if (importedTemplate) return importedTemplate.clone(true);
  const knife = new THREE.Group();
  knife.name = 'procedural-tactical-knife';
  knife.userData = { assetSource: 'procedural-tactical-knife', assetKind: 'knife' };

  for (const name of ['muzzle', 'magazine', 'bolt', 'pump', 'eject']) {
    const socket = new THREE.Group();
    socket.name = name;
    if (name === 'muzzle') socket.position.set(0.014, 0.28, 0);
    knife.add(socket);
  }

  const steel = new THREE.MeshStandardMaterial({ color: '#cfd5d8', metalness: 0.85, roughness: 0.24 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: '#454c50', metalness: 0.72, roughness: 0.42 });
  const gripMat = new THREE.MeshStandardMaterial({ color: '#242724', metalness: 0.08, roughness: 0.84 });

  // Ribbed ergonomic handle (-Y below guard, +Y blade above guard)
  const handle = new THREE.Mesh(new RoundedBoxGeometry(0.024, 0.115, 0.034, 2, 0.006), gripMat);
  handle.position.set(0, -0.045, 0);
  knife.add(handle);

  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.006, 0.036), darkSteel);
    rib.position.set(0, -0.08 + i * 0.022, 0);
    knife.add(rib);
  }

  // Pommel cap
  const pommel = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.022, 12), darkSteel);
  pommel.rotation.z = Math.PI / 2;
  pommel.position.set(0, -0.108, 0);
  knife.add(pommel);

  // Crossguard
  const guard = new THREE.Mesh(new RoundedBoxGeometry(0.028, 0.014, 0.064, 1, 0.003), darkSteel);
  guard.position.set(0, 0.016, -0.004);
  knife.add(guard);

  // Bowie clip-point blade extruded along +Y
  const shape = new THREE.Shape();
  shape.moveTo(-0.016, 0.022);
  shape.lineTo(0.015, 0.022);
  shape.lineTo(0.017, 0.185);
  shape.quadraticCurveTo(0.014, 0.245, 0.0, 0.278);
  shape.quadraticCurveTo(-0.01, 0.23, -0.015, 0.17);
  shape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.0045,
    bevelEnabled: true,
    bevelThickness: 0.0018,
    bevelSize: 0.002,
    bevelSegments: 1,
  });
  bladeGeo.rotateY(Math.PI / 2);
  bladeGeo.translate(-0.0022, 0, 0);
  const blade = new THREE.Mesh(bladeGeo, steel);
  blade.castShadow = true;
  knife.add(blade);

  // Fuller groove accent
  const fuller = new THREE.Mesh(new THREE.BoxGeometry(0.006, 0.13, 0.007), darkSteel);
  fuller.position.set(0, 0.1, 0.004);
  knife.add(fuller);

  return knife;
}
