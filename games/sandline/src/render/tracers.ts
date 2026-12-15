import * as THREE from 'three';

const tracerVertex = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const tracerFragment = /* glsl */`
varying vec2 vUv;
uniform float uLife;
void main() {
  float x = abs(vUv.x - 0.5) * 2.0;
  float core = exp(-x * x * 16.0);
  float along = smoothstep(0.0, 0.06, vUv.y) * smoothstep(1.0, 0.78, vUv.y);
  float alpha = (core * 0.9 + (1.0 - smoothstep(0.15, 1.0, x)) * 0.12) * along * uLife;
  if (alpha < 0.02) discard;
  vec3 color = mix(vec3(1.0, 0.5, 0.14), vec3(1.0, 0.96, 0.8), core);
  gl_FragColor = vec4(color, alpha);
}
`;

export interface Tracer {
  mesh: THREE.Mesh;
  life: number;
  max: number;
  ax: number; ay: number; az: number;
  bx: number; by: number; bz: number;
  width: number;
}

const scratch = {
  mid: new THREE.Vector3(),
  dir: new THREE.Vector3(),
  view: new THREE.Vector3(),
  side: new THREE.Vector3(),
  normal: new THREE.Vector3(),
  basis: new THREE.Matrix4(),
  quaternion: new THREE.Quaternion(),
};

export function createTracers(count = 24): Tracer[] {
  return Array.from({ length: count }, () => {
    const material = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: { uLife: { value: 0 } },
      vertexShader: tracerVertex,
      fragmentShader: tracerFragment,
    });
    material.name = 'tracer-streak';
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), material);
    mesh.name = 'tracer-streak';
    mesh.frustumCulled = false;
    mesh.visible = false;
    mesh.renderOrder = 3;
    return { mesh, life: 0, max: 1, ax: 0, ay: 0, az: 0, bx: 0, by: 0, bz: 0, width: 0.03 };
  });
}

/** Ribbon faces the camera, local +Y runs from muzzle to impact. */
export function placeTracer(tracer: Tracer, camera: THREE.Camera): void {
  const { mid, dir, view, side, normal, basis, quaternion } = scratch;
  dir.set(tracer.bx - tracer.ax, tracer.by - tracer.ay, tracer.bz - tracer.az);
  const length = Math.max(0.05, dir.length());
  dir.multiplyScalar(1 / length);
  mid.set(tracer.ax, tracer.ay, tracer.az).addScaledVector(dir, length * 0.5);
  camera.getWorldPosition(view).sub(mid);
  side.crossVectors(dir, view);
  if (side.lengthSq() < 1e-8) side.set(1, 0, 0);
  side.normalize();
  normal.crossVectors(side, dir).normalize();
  basis.makeBasis(side, dir, normal);
  quaternion.setFromRotationMatrix(basis);
  tracer.mesh.position.copy(mid);
  tracer.mesh.quaternion.copy(quaternion);
  tracer.mesh.scale.set(tracer.width, length, 1);
  const material = tracer.mesh.material as THREE.ShaderMaterial;
  material.uniforms.uLife.value = tracer.max > 0 ? Math.max(0, tracer.life / tracer.max) : 0;
}
