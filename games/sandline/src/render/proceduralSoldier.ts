import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import type { Team } from '../game/types';

type Bucket = { positions: number[]; normals: number[]; indices: number[]; skinIndex: number[]; skinWeight: number[] };

const up = new THREE.Vector3(0, 1, 0);
const quat = new THREE.Quaternion();
const axis = new THREE.Vector3();
const center = new THREE.Vector3();
const radial = new THREE.Vector3();
const normal = new THREE.Vector3();

function bucket(): Bucket {
  return { positions: [], normals: [], indices: [], skinIndex: [], skinWeight: [] };
}

function addTube(
  out: Bucket,
  a: THREE.Vector3,
  b: THREE.Vector3,
  r0: number,
  r1: number,
  bone: number,
  parent: number,
  rings = 6,
  segs = 10,
  scaleX = 1,
  scaleZ = 1,
) {
  axis.subVectors(b, a);
  const length = axis.length() || 1e-4;
  quat.setFromUnitVectors(up, axis.multiplyScalar(1 / length));
  const base = out.positions.length / 3;
  const row = segs + 1;
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    center.lerpVectors(a, b, t);
    const radius = r0 + (r1 - r0) * t;
    const parentWeight = t < 0.24 ? ((0.24 - t) / 0.24) * 0.42 : 0;
    for (let s = 0; s <= segs; s++) {
      const angle = (s / segs) * Math.PI * 2;
      radial.set(Math.cos(angle) * radius * scaleX, 0, Math.sin(angle) * radius * scaleZ).applyQuaternion(quat);
      normal.copy(radial).normalize();
      out.positions.push(center.x + radial.x, center.y + radial.y, center.z + radial.z);
      out.normals.push(normal.x, normal.y, normal.z);
      out.skinIndex.push(bone, parent, 0, 0);
      out.skinWeight.push(1 - parentWeight, parentWeight, 0, 0);
    }
  }
  for (let i = 0; i < rings; i++) {
    for (let s = 0; s < segs; s++) {
      const v = base + i * row + s;
      const w = v + row;
      out.indices.push(v, w, v + 1, w, w + 1, v + 1);
    }
  }
}

function addBox(
  out: Bucket,
  c: THREE.Vector3,
  sx: number,
  sy: number,
  sz: number,
  bone: number,
  parent: number,
  parentWeight = 0,
) {
  const geo = new THREE.BoxGeometry(sx, sy, sz);
  geo.translate(c.x, c.y, c.z);
  const pos = geo.getAttribute('position');
  const norm = geo.getAttribute('normal');
  const idx = geo.getIndex()!;
  const base = out.positions.length / 3;
  for (let i = 0; i < pos.count; i++) {
    out.positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
    out.normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
    out.skinIndex.push(bone, parent, 0, 0);
    out.skinWeight.push(1 - parentWeight, parentWeight, 0, 0);
  }
  for (let i = 0; i < idx.count; i++) {
    out.indices.push(base + idx.getX(i));
  }
  geo.dispose();
}

function addSphere(
  out: Bucket,
  c: THREE.Vector3,
  radius: number,
  bone: number,
  parent: number,
  width = 12,
  height = 8,
  y0 = 0,
  y1 = Math.PI,
  sx = 1,
  sy = 1,
  sz = 1,
) {
  const base = out.positions.length / 3;
  const row = width + 1;
  for (let y = 0; y <= height; y++) {
    const v = y0 + (y1 - y0) * (y / height);
    const cy = Math.cos(v);
    const sr = Math.sin(v);
    for (let x = 0; x <= width; x++) {
      const u = (x / width) * Math.PI * 2;
      normal.set(Math.cos(u) * sr, cy, Math.sin(u) * sr);
      out.positions.push(c.x + normal.x * radius * sx, c.y + normal.y * radius * sy, c.z + normal.z * radius * sz);
      out.normals.push(normal.x, normal.y, normal.z);
      out.skinIndex.push(bone, parent, 0, 0);
      out.skinWeight.push(1, 0, 0, 0);
    }
  }
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = base + y * row + x;
      const w = v + row;
      out.indices.push(v, w, v + 1, w, w + 1, v + 1);
    }
  }
}

function meshFrom(bucketData: Bucket, materialName: string, roughness: number, metalness = 0, meshName = materialName) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(bucketData.positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(bucketData.normals, 3));
  geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bucketData.skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(bucketData.skinWeight, 4));
  geometry.setIndex(bucketData.indices);
  const material = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness, metalness, name: materialName });
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = meshName;
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

function track(name: string, frames: number, duration: number, sample: (t: number) => THREE.Quaternion) {
  const times: number[] = [];
  const values: number[] = [];
  const q = new THREE.Quaternion();
  for (let i = 0; i < frames; i++) {
    const t = i / (frames - 1);
    times.push(t * duration);
    q.copy(sample(t));
    values.push(q.x, q.y, q.z, q.w);
  }
  return new THREE.QuaternionKeyframeTrack(`mixamorig${name}.quaternion`, times, values);
}

const euler = new THREE.Euler();
function swing(x: number, y = 0, z = 0) {
  return new THREE.Quaternion().setFromEuler(euler.set(x, y, z));
}

function clips() {
  const idle = new THREE.AnimationClip('Idle', 2.4, [
    track('Spine2', 9, 2.4, t => swing(Math.sin(t * Math.PI * 2) * 0.03)),
    track('Head', 9, 2.4, t => swing(Math.sin(t * Math.PI * 2) * 0.02, 0, 0)),
    track('LeftArm', 2, 2.4, () => swing(0.15, 0, 0.18)),
    track('RightArm', 2, 2.4, () => swing(0.35, 0, -0.12)),
    track('LeftForeArm', 2, 2.4, () => swing(-0.25)),
    track('RightForeArm', 2, 2.4, () => swing(-0.55)),
  ]);
  const stride = (amount: number, bend: number, arm: number, duration: number, name: string) =>
    new THREE.AnimationClip(name, duration, [
      track('Hips', 13, duration, t => swing(0, 0, Math.sin(t * Math.PI * 2) * 0.04)),
      track('Spine', 13, duration, t => swing(0.06, Math.sin(t * Math.PI * 2) * 0.05)),
      track('Spine2', 13, duration, t => swing(0.08, Math.sin(t * Math.PI * 2 + Math.PI) * 0.08)),
      track('LeftUpLeg', 13, duration, t => swing(Math.sin(t * Math.PI * 2) * amount)),
      track('RightUpLeg', 13, duration, t => swing(Math.sin(t * Math.PI * 2 + Math.PI) * amount)),
      track('LeftLeg', 13, duration, t => swing(Math.max(0, -Math.sin(t * Math.PI * 2)) * bend)),
      track('RightLeg', 13, duration, t => swing(Math.max(0, -Math.sin(t * Math.PI * 2 + Math.PI)) * bend)),
      track('LeftArm', 13, duration, t => swing(Math.sin(t * Math.PI * 2 + Math.PI) * arm, 0, 0.12)),
      track('RightArm', 13, duration, t => swing(Math.sin(t * Math.PI * 2) * arm * 0.45, 0, -0.08)),
      track('LeftForeArm', 13, duration, t => swing(-0.35 - Math.max(0, Math.sin(t * Math.PI * 2)) * 0.25)),
      track('RightForeArm', 13, duration, () => swing(-0.7)),
      track('Head', 13, duration, t => swing(-0.04, Math.sin(t * Math.PI * 2) * 0.03)),
    ]);
  return [idle, stride(0.62, 0.85, 0.45, 0.92, 'Walk'), stride(0.95, 1.15, 0.7, 0.62, 'Run')];
}

/**
 * Upgraded procedural skinned tactical operator using the exact Mixamo joint hierarchy:
 * - Full pelvis & hip saddle (zero groin/thigh gap)
 * - Anatomical tactical trousers, molded knee pads, and combat boots
 * - Plate carrier vest, magazine pouches, backpack, shoulder pauldrons, and gloved hands
 * - Balaclava mask + wrap-around ballistic visor/goggles + helmet/beret/shemagh variants
 */
export function proceduralSoldier(): GLTF {
  const scene = new THREE.Group();
  scene.name = 'procedural-soldier';
  scene.userData.proceduralSoldier = true;
  scene.userData.importedSoldier = true;

  const bones: THREE.Bone[] = [];
  const index = new Map<string, number>();
  const joint = (name: string, parent: THREE.Object3D, x: number, y: number, z: number) => {
    const bone = new THREE.Bone();
    bone.name = `mixamorig${name}`;
    bone.position.set(x, y, z);
    parent.add(bone);
    index.set(name, bones.length);
    bones.push(bone);
    return bone;
  };

  const hips = joint('Hips', scene, 0, 0.98, 0);
  const spine = joint('Spine', hips, 0, 0.12, 0);
  const spine1 = joint('Spine1', spine, 0, 0.13, 0);
  const spine2 = joint('Spine2', spine1, 0, 0.14, 0);
  const neck = joint('Neck', spine2, 0, 0.14, 0);
  joint('Head', neck, 0, 0.1, 0);

  for (const [side, sign] of [['Left', -1], ['Right', 1]] as const) {
    const upLeg = joint(`${side}UpLeg`, hips, sign * 0.1, -0.06, 0);
    const leg = joint(`${side}Leg`, upLeg, 0, -0.44, 0);
    const foot = joint(`${side}Foot`, leg, 0, -0.42, 0.02);
    joint(`${side}ToeBase`, foot, 0, -0.05, 0.14);
    const arm = joint(`${side}Arm`, spine2, sign * 0.18, 0.02, 0);
    const fore = joint(`${side}ForeArm`, arm, 0, -0.28, 0);
    const hand = joint(`${side}Hand`, fore, 0, -0.26, 0);
    joint(`${side}HandMiddle1`, hand, 0, -0.07, -0.035);
    joint(`${side}HandIndex1`, hand, sign * 0.028, -0.055, -0.02);
    joint(`${side}HandPinky1`, hand, sign * -0.028, -0.05, -0.012);
  }

  scene.updateMatrixWorld(true);
  const at = (name: string) => bones[index.get(name)!].getWorldPosition(new THREE.Vector3());
  const bIdx = (name: string) => index.get(name)!;

  const groups: Record<string, Bucket> = {
    skin: bucket(),
    cloth: bucket(),
    armor: bucket(),
    boot: bucket(),
    helm: bucket(),
    cap: bucket(),
    scarf: bucket(),
    eye: bucket(),
  };

  const link = (group: string, from: string, to: string, r0: number, r1: number, sx = 1, sz = 1) => {
    addTube(groups[group], at(from), at(to), r0, r1, bIdx(to), bIdx(from), 6, 12, sx, sz);
  };

  // Pelvis & waist belt (bridges Hips down past UpLeg roots so no gap ever opens)
  addTube(
    groups.cloth,
    at('Hips').add(new THREE.Vector3(0, -0.09, 0)),
    at('Spine').add(new THREE.Vector3(0, 0.02, 0)),
    0.165,
    0.168,
    bIdx('Hips'),
    bIdx('Spine'),
    5,
    14,
    1.12,
    0.84,
  );
  addBox(groups.boot, at('Hips').add(new THREE.Vector3(0, 0.02, 0)), 0.37, 0.055, 0.27, bIdx('Hips'), bIdx('Spine'), 0.2);

  // Torso & Ballistic Plate Carrier
  link('cloth', 'Spine', 'Spine1', 0.168, 0.178, 1.14, 0.82);
  link('cloth', 'Spine1', 'Spine2', 0.178, 0.192, 1.18, 0.82);
  addBox(groups.armor, at('Spine1').add(new THREE.Vector3(0, 0.06, 0)), 0.37, 0.34, 0.27, bIdx('Spine2'), bIdx('Spine1'), 0.45);
  // Front magazine pouches
  for (const px of [-0.1, 0, 0.1]) {
    addBox(groups.boot, at('Spine1').add(new THREE.Vector3(px, -0.01, -0.15)), 0.075, 0.11, 0.05, bIdx('Spine1'), bIdx('Spine'), 0.3);
  }
  // Tactical assault pack on back
  addBox(groups.armor, at('Spine1').add(new THREE.Vector3(0, 0.07, 0.165)), 0.27, 0.31, 0.11, bIdx('Spine2'), bIdx('Spine1'), 0.35);

  // Collar, Neck & Head (Note: character faces -Z in local bind space)
  link('cloth', 'Spine2', 'Neck', 0.088, 0.074);
  link('skin', 'Neck', 'Head', 0.066, 0.078);
  const headPos = at('Head');
  addSphere(groups.skin, headPos.clone().add(new THREE.Vector3(0, 0.045, 0)), 0.108, bIdx('Head'), bIdx('Neck'), 14, 10, 0, Math.PI, 0.94, 1.05, 0.98);
  // Balaclava lower face mask
  addSphere(groups.boot, headPos.clone().add(new THREE.Vector3(0, 0.018, -0.008)), 0.111, bIdx('Head'), bIdx('Neck'), 14, 8, Math.PI * 0.44, Math.PI * 0.95, 0.95, 1.0, 1.02);
  // Wrap-around tactical ballistic goggles / visor
  addBox(groups.eye, headPos.clone().add(new THREE.Vector3(0, 0.052, -0.088)), 0.168, 0.048, 0.065, bIdx('Head'), bIdx('Head'));
  addBox(groups.boot, headPos.clone().add(new THREE.Vector3(0, 0.052, -0.075)), 0.182, 0.056, 0.05, bIdx('Head'), bIdx('Head'));

  // Headgear options: Helmet (opt-helm), Patrol Cap/Beret (opt-cap), Desert Shemagh Wrap (opt-scarf)
  addSphere(groups.helm, headPos.clone().add(new THREE.Vector3(0, 0.065, 0.006)), 0.128, bIdx('Head'), bIdx('Neck'), 14, 8, 0, Math.PI * 0.6, 1.02, 1.0, 1.06);
  addBox(groups.helm, headPos.clone().add(new THREE.Vector3(0, 0.06, 0.09)), 0.21, 0.08, 0.06, bIdx('Head'), bIdx('Head'));

  addSphere(groups.cap, headPos.clone().add(new THREE.Vector3(0, 0.082, -0.005)), 0.118, bIdx('Head'), bIdx('Head'), 12, 6, 0, Math.PI * 0.52);
  addBox(groups.cap, headPos.clone().add(new THREE.Vector3(0, 0.08, -0.105)), 0.16, 0.016, 0.08, bIdx('Head'), bIdx('Head'));

  addSphere(groups.scarf, headPos.clone().add(new THREE.Vector3(0, 0.058, 0.005)), 0.124, bIdx('Head'), bIdx('Neck'), 12, 8, 0, Math.PI * 0.68);
  addTube(groups.scarf, at('Neck').add(new THREE.Vector3(0, -0.03, 0)), headPos.clone().add(new THREE.Vector3(0, -0.01, -0.03)), 0.105, 0.095, bIdx('Head'), bIdx('Neck'), 4, 10);

  // Limbs
  for (const [side, sign] of [['Left', -1], ['Right', 1]] as const) {
    // Upper thigh & lower leg with fuller tactical trouser proportions
    addSphere(groups.cloth, at(`${side}UpLeg`), 0.106, bIdx(`${side}UpLeg`), bIdx('Hips'), 10, 8);
    link('cloth', `${side}UpLeg`, `${side}Leg`, 0.105, 0.086, 1.02, 1.05);
    // Molded knee pad
    addBox(groups.armor, at(`${side}Leg`).add(new THREE.Vector3(0, 0.02, -0.068)), 0.11, 0.11, 0.055, bIdx(`${side}Leg`), bIdx(`${side}UpLeg`), 0.35);
    link('cloth', `${side}Leg`, `${side}Foot`, 0.084, 0.064);

    // Combat boot
    addSphere(groups.boot, at(`${side}Foot`), 0.068, bIdx(`${side}Foot`), bIdx(`${side}Leg`), 8, 6);
    link('boot', `${side}Foot`, `${side}ToeBase`, 0.066, 0.052, 0.96, 1.12);
    addBox(groups.boot, at(`${side}Foot`).add(new THREE.Vector3(0, -0.035, 0.05)), 0.108, 0.065, 0.21, bIdx(`${side}Foot`), bIdx(`${side}Leg`), 0.15);

    // Shoulder pauldron, sleeves & gloved hands
    addBox(groups.armor, at(`${side}Arm`).add(new THREE.Vector3(sign * 0.03, 0.02, 0)), 0.12, 0.13, 0.15, bIdx(`${side}Arm`), bIdx('Spine2'), 0.45);
    link('cloth', `${side}Arm`, `${side}ForeArm`, 0.074, 0.062);
    link('cloth', `${side}ForeArm`, `${side}Hand`, 0.06, 0.048);
    addSphere(groups.boot, at(`${side}Hand`).add(new THREE.Vector3(0, -0.03, -0.01)), 0.048, bIdx(`${side}Hand`), bIdx(`${side}ForeArm`), 8, 6, 0, Math.PI, 0.88, 1.15, 1.0);
  }

  const spec: Record<string, [string, number, number, string]> = {
    skin: ['skin', 0.68, 0.02, 'skin'],
    cloth: ['cloth', 0.86, 0.02, 'cloth'],
    armor: ['armor', 0.62, 0.18, 'armor'],
    boot: ['boot', 0.74, 0.08, 'boot'],
    helm: ['helm', 0.48, 0.28, 'opt-helm'],
    cap: ['cap', 0.82, 0.04, 'opt-cap'],
    scarf: ['scarf', 0.88, 0.02, 'opt-scarf'],
    eye: ['eye', 0.18, 0.72, 'eye'],
  };
  const meshes = Object.entries(groups).map(([key, data]) => {
    const [materialName, rough, metal, meshName] = spec[key];
    return meshFrom(data, materialName, rough, metal, meshName);
  });
  const skeleton = new THREE.Skeleton(bones);
  scene.remove(hips);
  meshes[0].add(hips);
  for (const surface of meshes) {
    surface.bind(skeleton);
    scene.add(surface);
  }
  scene.updateMatrixWorld(true);
  return { scene, animations: clips(), cameras: [], scenes: [scene], asset: {}, parser: null, userData: {} } as unknown as GLTF;
}

const PALETTE: Record<Team | 'boss', Record<string, string>> = {
  blue: {
    skin: '#cfa37a',
    cloth: '#2c4359',
    armor: '#1d2f42',
    boot: '#171b20',
    helm: '#253646',
    eye: '#56b4d3',
    cap: '#354d63',
    scarf: '#5d707a',
  },
  red: {
    skin: '#c4936b',
    cloth: '#6c533d',
    armor: '#7a342a',
    boot: '#231913',
    helm: '#4a3328',
    eye: '#e09f3e',
    cap: '#7c4332',
    scarf: '#cbb898',
  },
  boss: {
    skin: '#c4936b',
    cloth: '#2a1d1d',
    armor: '#8f1d1d',
    boot: '#171312',
    helm: '#d4a034',
    eye: '#ffca28',
    cap: '#b8860b',
    scarf: '#a62626',
  },
};

export function paintProceduralSoldier(model: THREE.Object3D, team: Team, variant = 0, isBoss = false) {
  const colors = isBoss ? PALETTE.boss : PALETTE[team];
  const gear = isBoss ? 'helm' : team === 'blue' ? (variant % 3 === 1 ? 'cap' : 'helm') : variant % 3 === 0 ? 'scarf' : variant % 3 === 1 ? 'cap' : 'helm';
  model.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const source = object.material as THREE.MeshStandardMaterial;
    const key = source.name;
    const next = source.clone();
    next.name = key;
    next.color.set(colors[key] ?? '#666666');
    if (key === 'eye') {
      next.emissive.set(colors.eye);
      next.emissiveIntensity = isBoss ? 0.55 : 0.22;
    }
    object.material = next;
    object.castShadow = true;
    if (object.name.startsWith('opt-')) {
      object.visible = object.name === `opt-${gear}`;
    }
  });
}
