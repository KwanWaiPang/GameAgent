import * as THREE from "three";

/**
 * Sky gradient plus a PMREM probe so MeshStandard metals pick up the street
 * instead of a flat grey environment. The dome ignores fog so the horizon
 * stays a colour, while buildings still fade into the map fog.
 */
export function installLook(renderer, scene, { assault = true, fog = null } = {}) {
  const horizon = fog ? fog.clone() : new THREE.Color(assault ? 0xb4bca8 : 0xb9d0e4);
  const top = new THREE.Color(assault ? 0x7f92a4 : 0x6aa4d4);
  const ground = new THREE.Color(assault ? 0x8b8472 : 0xc6b49a);
  const sun = new THREE.Color(assault ? 0xffe2b0 : 0xfff6dd);

  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: top },
      uHorizon: { value: horizon },
      uGround: { value: ground },
      uSun: { value: sun },
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 uTop;
      uniform vec3 uHorizon;
      uniform vec3 uGround;
      uniform vec3 uSun;
      void main() {
        float h = vDir.y;
        vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.72, h));
        col = mix(col, uGround, smoothstep(0.02, -0.35, h));
        float sunDisk = pow(max(dot(vDir, normalize(vec3(0.45, 0.55, 0.25))), 0.0), 180.0);
        col += uSun * sunDisk * 0.85;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const probe = new THREE.Scene();
  const probeSky = new THREE.Mesh(new THREE.SphereGeometry(16, 24, 16), skyMat);
  probe.add(probeSky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const env = pmrem.fromScene(probe, 0.06).texture;
  pmrem.dispose();
  probeSky.geometry.dispose();

  scene.environment = env;
  scene.environmentIntensity = assault ? 0.62 : 0.78;
  scene.background = null;

  const dome = new THREE.Mesh(new THREE.SphereGeometry(340, 28, 18), skyMat);
  dome.name = "sky-dome";
  dome.frustumCulled = false;
  dome.renderOrder = -10;
  scene.add(dome);
  return { env, dome };
}

const streakGeo = new THREE.PlaneGeometry(1, 1);
const _mid = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _view = new THREE.Vector3();
const _side = new THREE.Vector3();
const _normal = new THREE.Vector3();
const _basis = new THREE.Matrix4();
const _quat = new THREE.Quaternion();

/** Additive ribbon. Local +Y runs from the muzzle to the impact. */
export function createStreak() {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    uniforms: {
      uColor: { value: new THREE.Color(0xffe2a0) },
      uOpacity: { value: 1 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec2 vUv;
      uniform vec3 uColor;
      uniform float uOpacity;
      void main() {
        float x = abs(vUv.x - 0.5) * 2.0;
        float core = exp(-x * x * 14.0);
        float alpha = (core * 0.9 + (1.0 - smoothstep(0.15, 1.0, x)) * 0.16) * uOpacity;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(mix(uColor, vec3(1.0), core * 0.65), alpha);
      }
    `,
  });
  const mesh = new THREE.Mesh(streakGeo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  mesh.visible = false;
  return mesh;
}

export function orientStreak(mesh, ax, ay, az, bx, by, bz, camera, width) {
  _dir.set(bx - ax, by - ay, bz - az);
  const length = Math.max(0.05, _dir.length());
  _dir.multiplyScalar(1 / length);
  _mid.set(ax, ay, az).addScaledVector(_dir, length * 0.5);
  camera.getWorldPosition(_view).sub(_mid);
  _side.crossVectors(_dir, _view);
  if (_side.lengthSq() < 1e-8) _side.set(1, 0, 0);
  _side.normalize();
  _normal.crossVectors(_side, _dir).normalize();
  _basis.makeBasis(_side, _dir, _normal);
  _quat.setFromRotationMatrix(_basis);
  mesh.position.copy(_mid);
  mesh.quaternion.copy(_quat);
  mesh.scale.set(width, length, 1);
}
