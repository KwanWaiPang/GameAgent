import * as THREE from "three";

/**
 * Sky gradient with subtle procedural cloud bands plus a PMREM probe so
 * MeshStandard metals pick up warm street reflections instead of flat grey.
 */
export function installLook(renderer, scene, { assault = true, fog = null } = {}) {
  const horizon = fog ? fog.clone() : new THREE.Color(assault ? 0xbcc4b0 : 0xbfd4e6);
  const top = new THREE.Color(assault ? 0x6f869c : 0x5696cc);
  const ground = new THREE.Color(assault ? 0x8d8674 : 0xc6b49a);
  const sun = new THREE.Color(assault ? 0xffe4b5 : 0xfff6dd);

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
      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
      }
      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
          f.y
        );
      }
      void main() {
        float h = vDir.y;
        vec3 col = mix(uHorizon, uTop, smoothstep(0.0, 0.72, h));
        col = mix(col, uGround, smoothstep(0.02, -0.35, h));
        if (h > 0.03) {
          vec2 uv = vDir.xz / (h + 0.24) * 1.4;
          float cloud = noise(uv * 1.8) * 0.6 + noise(uv * 4.2) * 0.4;
          float wisp = smoothstep(0.52, 0.84, cloud) * smoothstep(0.04, 0.28, h);
          col = mix(col, mix(uHorizon, vec3(0.98, 0.97, 0.94), 0.65), wisp * 0.24);
        }
        vec3 sunDir = normalize(vec3(0.45, 0.55, 0.25));
        float sunHalo = pow(max(dot(vDir, sunDir), 0.0), 18.0);
        float sunDisk = pow(max(dot(vDir, sunDir), 0.0), 220.0);
        col += uSun * (sunHalo * 0.14 + sunDisk * 0.9);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const probe = new THREE.Scene();
  const probeSky = new THREE.Mesh(new THREE.SphereGeometry(16, 24, 16), skyMat);
  probe.add(probeSky);
  const pmrem = new THREE.PMREMGenerator(renderer);
  // Keep sigmaRadians <= 0.04 so Three r160 never clips sample count
  const env = pmrem.fromScene(probe, 0.04).texture;
  pmrem.dispose();
  probeSky.geometry.dispose();

  scene.environment = env;
  scene.environmentIntensity = assault ? 0.74 : 0.86;
  scene.background = null;

  const dome = new THREE.Mesh(new THREE.SphereGeometry(350, 28, 18), skyMat);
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
        float core = exp(-x * x * 16.0);
        float along = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
        float alpha = (core * 0.92 + (1.0 - smoothstep(0.15, 1.0, x)) * 0.16) * along * uOpacity;
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(mix(uColor, vec3(1.0), core * 0.7), alpha);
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
