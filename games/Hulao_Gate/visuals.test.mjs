// Node smoke test of procedural model, battlefield, and pooled VFX construction, independent of WebGL.
import { strict as assert } from 'node:assert';
import { makeDetailedWarrior, disposeDetailedWarrior } from './warrior-model.js';
import { enhanceBattlefield, rockyPeak } from './battlefield-detail.js';
import { createCombatEffects } from './combat-effects.js';

class V {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  toArray() { return [this.x, this.y, this.z]; }
  setScalar(x) { this.x = this.y = this.z = x; return this; }
  clone() { return new V(this.x, this.y, this.z); }
  add(v) { this.x += v.x; this.y += v.y; this.z += v.z; return this; }
  sub(v) { this.x -= v.x; this.y -= v.y; this.z -= v.z; return this; }
  multiplyScalar(n) { this.x *= n; this.y *= n; this.z *= n; return this; }
  divideScalar(n) { this.x /= n; this.y /= n; this.z /= n; return this; }
  normalize() { return this; }
  length() { return Math.hypot(this.x, this.y, this.z) || 1; }
}
class E {
  constructor() {
    this.children = [];
    this.position = new V();
    this.scale = new V(1, 1, 1);
    this.rotation = new V();
    this.quaternion = { setFromUnitVectors() {}, copy() {} };
    this.userData = {};
  }
  add(o) { this.children.push(o); return this; }
  remove(o) { this.children = this.children.filter((c) => c !== o); return this; }
}
class G {
  constructor() { this.attributes = { position: { array: [], count: 0 } }; }
  setIndex(x) { this.index = x; }
  setAttribute(k, v) { this.attributes[k] = v; }
  computeVertexNormals() {}
  dispose() { this.disposed = true; }
}
class M extends E { constructor(geo, mat) { super(); this.geometry = geo; this.material = mat; } }
class Material {
  constructor(p) { Object.assign(this, p); this.color = new C(); }
  clone() { return new Material({ ...this }); }
  dispose() { this.disposed = true; }
}
class C {
  set() { return this; }
  setHex() { return this; }
  setHSL() { return this; }
  offsetHSL() { return this; }
}
class X extends E {
  constructor(geo, mat, count) {
    super();
    this.geometry = geo;
    this.material = mat;
    this.count = count;
    this.instanceMatrix = { setUsage() {} };
    this.instanceColor = {};
  }
  setMatrixAt() {}
  setColorAt() {}
}
class Texture { constructor() { this.repeat = { set() {} }; } }

const handler = {
  get(_, key) {
    if (key === 'Group') return E;
    if (key === 'Mesh') return M;
    if (key === 'InstancedMesh') return X;
    if (key === 'MeshStandardMaterial' || key === 'MeshBasicMaterial') return Material;
    if (key === 'Vector3') return V;
    if (key === 'Color') return C;
    if (key === 'CanvasTexture') return Texture;
    if (key === 'Object3D') return class extends E { updateMatrix() { this.matrix = {}; } };
    if (key === 'BufferGeometry') return G;
    if (key === 'Float32BufferAttribute') return class { constructor(data, n) { this.array = data; this.count = data.length / n; } };
    if (key === 'Shape') return class { moveTo() {} lineTo() {} closePath() {} };
    if (['DoubleSide', 'RepeatWrapping', 'SRGBColorSpace', 'NoColorSpace', 'LinearSRGBColorSpace', 'AdditiveBlending', 'DynamicDrawUsage'].includes(key)) return 1;
    if (key === 'Vector2') return class { constructor(x = 0, y = 0) { this.x = x; this.y = y; } };
    if ([
      'SphereGeometry', 'BoxGeometry', 'CylinderGeometry', 'ExtrudeGeometry',
      'ConeGeometry', 'CircleGeometry', 'PlaneGeometry', 'TorusGeometry',
      'DodecahedronGeometry', 'LatheGeometry', 'TetrahedronGeometry',
      'OctahedronGeometry', 'RingGeometry',
    ].includes(key)) return class extends G {};
    throw Error('Unmocked Three member: ' + key);
  },
};
const T = new Proxy({}, handler);
globalThis.document = {
  createElement: () => ({
    width: 0,
    height: 0,
    getContext: () => new Proxy({}, {
      get: (_, p) => (p === 'createLinearGradient' || p === 'createRadialGradient' ? () => ({ addColorStop() {} }) : () => {}),
    }),
  }),
};

for (const k of ['hero', 'boss', 'elite', 'soldier']) {
  const a = makeDetailedWarrior(T, k, k === 'soldier');
  assert(a.userData.rig);
  assert.equal(a.userData.legs.length, 2);
  assert(a.userData.legs[0].userData.shin);
  assert(a.userData.weapon);
  assert(a.userData.weaponTip);
  assert(a.userData.rig.userData.leftArm);
  assert(a.userData.rig.userData.rightArm);
  assert(a.userData.rig.userData.rightArm.userData.forearm);
  if (k === 'hero' || k === 'boss') assert(a.userData.rig.userData.cape);
  disposeDetailedWarrior(a);
  console.log(k, 'articulated fallback construction & disposal OK');
}

const scene = new E();
const mat = { wall: new Material({}), wallTop: new Material({}), roof: new Material({}), timber: new Material({}) };
enhanceBattlefield(T, scene, mat, 'medium', Math.random);
rockyPeak(T, scene, new Material({}), 12, -50, 17, 30, Math.random);
assert(scene.children.length > 0);
assert(mat.wall.map);

const fx = createCombatEffects(T, scene, { quality: 'high' });
fx.emitSparks(new V(0, 1, 0), 0xffaa44, 12);
fx.emitDust(new V(0, 0, 0), 0xaa8866, 8);
fx.slash(new V(0, 0, 0), 0, 4.2, 2.3, 'light1');
fx.slash(new V(0, 0, 0), 0.5, 5.2, 2.5, 'heavy');
fx.emitShockwave(new V(0, 0, 0), 0xffcc66, 4.5, 0.4);
fx.emitGlint(new V(0, 1.8, 0), 0xff5522, 0.6);
fx.setQuality('low');
fx.update(0.05);
fx.clear();
fx.dispose();
console.log('battlefield & pooled 3D VFX lifecycle OK');
