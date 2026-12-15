import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';

/**
 * Desert adaptations of the procedural finishes in
 * https://github.com/wquguru/fable52-fps-repro (materials + hard-surface demos).
 * Painted corrugation, galvanized spangle and fuel-sheen stay on the shared
 * depot materials so the merged world keeps one draw per surface.
 */

export const CORRUGATION = { pitch: 0.278, fin: 0.07, slope: 0.068, fout: 0.072, depth: 0.036 };

/** ISO 6346 check digit for a 4-letter owner code plus 6 serial digits. */
export function iso6346(code: string): number {
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const c = code[i] ?? '0';
    let value: number;
    if (c >= '0' && c <= '9') value = Number(c);
    else {
      value = c.charCodeAt(0) - 55;
      value += Math.floor((value - 1) / 10);
    }
    sum += value * (1 << i);
  }
  return (sum % 11) % 10;
}

/** Vertical corrugation in the local XY plane, ridges toward +Z, centered on the origin. */
export function corrugatedPanel(length: number, height: number, spec = CORRUGATION): THREE.BufferGeometry {
  const seg: Array<readonly [number, number]> = [[spec.fin, 0], [spec.slope, spec.depth], [spec.fout, spec.depth], [spec.slope, 0]];
  const pts: Array<[number, number]> = [[0, 0]];
  let x = 0, z = 0, i = 0;
  while (x < length - 1e-6) {
    const [dx, zt] = seg[i++ % 4];
    const nx = Math.min(x + dx, length);
    const t = dx > 0 ? (nx - x) / dx : 1;
    z += (zt - z) * t;
    x = nx;
    pts.push([x, z]);
  }
  const positions: number[] = [], normals: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let k = 0; k < pts.length - 1; k++) {
    const [a, za] = pts[k], [b, zb] = pts[k + 1];
    const span = Math.hypot(b - a, zb - za) || 1;
    const nx = -(zb - za) / span, nz = (b - a) / span, o = positions.length / 3;
    positions.push(
      a - length / 2, -height / 2, za,
      b - length / 2, -height / 2, zb,
      b - length / 2, height / 2, zb,
      a - length / 2, height / 2, za,
    );
    for (let q = 0; q < 4; q++) normals.push(nx, 0, nz);
    uvs.push(a / length, 0, b / length, 0, b / length, 1, a / length, 1);
    indices.push(o, o + 1, o + 2, o, o + 2, o + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeBoundingBox();
  return geometry;
}

const HASH = /* glsl */`
float slHash13(vec3 p){
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}`;

function patch(material: THREE.Material, key: string, vertex: (source: string) => string, fragment: (source: string) => string, uniforms?: Record<string, THREE.IUniform>) {
  material.customProgramCacheKey = () => key;
  material.onBeforeCompile = shader => {
    if (uniforms) Object.assign(shader.uniforms, uniforms);
    shader.vertexShader = vertex(shader.vertexShader);
    shader.fragmentShader = fragment(shader.fragmentShader);
  };
}

const worldVarying = /* glsl */`
#include <common>
varying vec3 slWorld;
`;

const worldProject = /* glsl */`
#include <project_vertex>
slWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
`;

/** Painted corrugated steel: bottom-heavy rust, chipped ridges, vertex-color paint. */
export function finishCorrugatedPaint(material: THREE.MeshStandardMaterial): void {
  material.envMapIntensity = Math.max(material.envMapIntensity, 0.85);
  patch(material, 'sandline-corrugated-paint-v1',
    source => source.replace('#include <common>', worldVarying).replace('#include <project_vertex>', worldProject),
    source => source
      .replace('#include <common>', `${worldVarying}\n${HASH}\nfloat slRust;`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
{
  float streak = slHash13(vec3(floor(slWorld.x * 7.0), floor(slWorld.z * 7.0), 4.0));
  float mottle = slHash13(vec3(floor(slWorld.x * 1.6), floor(slWorld.y * 2.2), floor(slWorld.z * 1.6)));
  float low = smoothstep(1.45, 0.12, slWorld.y);
  float speckle = slHash13(slWorld * 7.5);
  slRust = smoothstep(0.58, 0.86, low * (0.28 + 0.72 * streak) + mottle * 0.16);
  float chip = (1.0 - slRust) * smoothstep(0.8, 0.97, speckle);
  vec3 paint = diffuseColor.rgb * (0.88 + 0.18 * speckle);
  vec3 rustCol = mix(vec3(0.16, 0.045, 0.018), vec3(0.46, 0.16, 0.045), speckle);
  diffuseColor.rgb = mix(paint, rustCol, slRust);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.15, 1.12, 1.05), chip);
}`).replace('#include <metalnessmap_fragment>', /* glsl */`#include <metalnessmap_fragment>
{
  float speckle = slHash13(slWorld * 7.5);
  float chip = (1.0 - slRust) * smoothstep(0.8, 0.97, speckle);
  metalnessFactor = mix(0.04, 0.62, chip);
  roughnessFactor = mix(mix(0.56, 0.3, chip), 0.95, slRust);
}`));
}

/** Zinc spangle for pipes, corner castings and door bars. */
export function finishGalvanized(material: THREE.MeshStandardMaterial): void {
  material.envMapIntensity = Math.max(material.envMapIntensity, 1.05);
  patch(material, 'sandline-galvanized-v1',
    source => source.replace('#include <common>', worldVarying).replace('#include <project_vertex>', worldProject),
    source => source
      .replace('#include <common>', `${worldVarying}\n${HASH}`)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
{
  float id = slHash13(floor(slWorld * 13.0));
  float ang = id * 6.28318;
  float flake = sin(dot(slWorld, vec3(cos(ang), sin(ang), 0.35)) * (26.0 + id * 36.0)) * 0.5 + 0.5;
  diffuseColor.rgb *= mix(0.84, 1.06, flake);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.64, 0.63), 0.16);
}`).replace('#include <metalnessmap_fragment>', /* glsl */`#include <metalnessmap_fragment>
{
  float id = slHash13(floor(slWorld * 13.0));
  float ang = id * 6.28318;
  float flake = sin(dot(slWorld, vec3(cos(ang), sin(ang), 0.35)) * (26.0 + id * 36.0)) * 0.5 + 0.5;
  roughnessFactor = mix(0.34, 0.6, flake);
  metalnessFactor = mix(0.5, 0.88, flake);
}`));
}

export interface FuelSheenUniforms {
  tPlanar: THREE.IUniform<THREE.Texture>;
  uPlanarWorld: THREE.IUniform<THREE.Matrix4>;
  uPlanarOn: THREE.IUniform<number>;
  dummy: THREE.Texture;
}

export function createFuelSheen(): FuelSheenUniforms {
  const dummy = new THREE.DataTexture(new Uint8Array([20, 24, 28, 255]), 1, 1);
  dummy.colorSpace = THREE.NoColorSpace;
  dummy.needsUpdate = true;
  dummy.name = 'fuel-sheen-placeholder';
  return {
    tPlanar: { value: dummy },
    uPlanarWorld: { value: new THREE.Matrix4() },
    uPlanarOn: { value: 0 },
    dummy,
  };
}

const FUEL_VERTEX = /* glsl */`
#include <common>
varying vec3 slWorld;
varying vec3 slWorldN;
varying vec4 slPlanar;
uniform mat4 uPlanarWorld;
varying vec3 slViewUp;
`;

const FUEL_COMMON = /* glsl */`
#include <common>
varying vec3 slWorld;
varying vec3 slWorldN;
varying vec4 slPlanar;
varying vec3 slViewUp;
uniform sampler2D tPlanar;
uniform float uPlanarOn;
float slSheen;
float slHash(vec2 p){return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);}
float slEdge(vec2 p, vec2 c, vec2 h){
  vec2 d = abs(p - c) - h;
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0);
}
float slPuddle(vec2 xz){
  vec2 cell = floor(xz * 0.16);
  float n = slHash(cell + 17.2);
  vec2 f = fract(xz * 0.16) - 0.5;
  float blob = (1.0 - smoothstep(0.03, 0.14, length(f))) * smoothstep(0.93, 0.988, n);
  float ring = exp(-abs(slEdge(xz, vec2(-8.0, 13.0), vec2(3.15, 1.5))) * 3.4);
  ring += exp(-abs(slEdge(xz, vec2(8.0, -13.0), vec2(3.15, 1.5))) * 3.4);
  float gutter = exp(-abs(xz.x - 5.8) * 8.0) * smoothstep(3.4, 5.0, xz.y) * (1.0 - smoothstep(11.0, 12.6, xz.y));
  float court = 1.0 - smoothstep(0.55, 1.45, length((xz - vec2(1.2, 5.5)) * vec2(0.9, 1.2)));
  return clamp(max(blob, court) + ring * 0.85 + gutter * 0.75, 0.0, 1.0);
}`;

/** Sparse fuel stains. High quality can replace the glint with a ground reflection. */
export function finishFuelSheen(material: THREE.MeshStandardMaterial, sheen: FuelSheenUniforms): void {
  const uniforms = { tPlanar: sheen.tPlanar, uPlanarWorld: sheen.uPlanarWorld, uPlanarOn: sheen.uPlanarOn };
  patch(material, 'sandline-fuel-sheen-v1',
    source => source
      .replace('#include <common>', FUEL_VERTEX)
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nslWorldN = normalize(mat3(modelMatrix) * objectNormal);`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nslWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nslPlanar = uPlanarWorld * vec4(slWorld, 1.0);\nslViewUp = normalize(mat3(modelViewMatrix) * vec3(0.0, 1.0, 0.0));`),
    source => source
      .replace('#include <common>', FUEL_COMMON)
      .replace('#include <color_fragment>', /* glsl */`#include <color_fragment>
{
  slSheen = slPuddle(slWorld.xz) * smoothstep(0.55, 0.9, slWorldN.y);
  diffuseColor.rgb *= mix(1.0, 0.22, slSheen);
  diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.12, 0.09, 0.05), slSheen * 0.55);
}`).replace('#include <normal_fragment_maps>', /* glsl */`#include <normal_fragment_maps>
normal = normalize(mix(normal, slViewUp, slSheen * 0.94));`).replace('#include <metalnessmap_fragment>', /* glsl */`#include <metalnessmap_fragment>
{
  roughnessFactor = mix(roughnessFactor, uPlanarOn > 0.5 ? 0.05 : 0.18, slSheen);
  metalnessFactor = mix(metalnessFactor, 0.18, slSheen);
}`).replace('#include <lights_fragment_maps>', /* glsl */`#include <lights_fragment_maps>
#if defined( RE_IndirectSpecular )
{
  vec3 glaze = mix(vec3(0.55, 0.66, 0.72), vec3(1.0, 0.74, 0.42), 0.4);
  radiance = mix(radiance, glaze, slSheen * (1.0 - uPlanarOn) * 0.85);
  if (uPlanarOn > 0.5) {
    vec2 puv = slPlanar.xy / max(slPlanar.w, 1e-4);
    float inside = step(0.0, puv.x) * step(puv.x, 1.0) * step(0.0, puv.y) * step(puv.y, 1.0);
    vec3 reflected = texture2D(tPlanar, puv).rgb;
    radiance = mix(radiance, reflected, slSheen * inside);
  }
}
#endif`));
}

/**
 * One shared ground mirror for the desert fuel stains.
 * The pass is off unless the caller shows the mesh, and it updates on alternate
 * frames so high quality does not reflect the whole scene every draw.
 */
export function mountFuelReflector(sheen: FuelSheenUniforms): Reflector {
  const reflector = new Reflector(new THREE.PlaneGeometry(72, 72), {
    textureWidth: 384,
    textureHeight: 384,
    clipBias: 0.003,
    multisample: 0,
    color: 0x9aaba8,
  });
  reflector.name = 'depot-fuel-reflector';
  reflector.rotation.x = -Math.PI / 2;
  reflector.position.y = 0.035;
  reflector.renderOrder = -20;
  reflector.frustumCulled = false;
  reflector.castShadow = false;
  reflector.receiveShadow = false;
  const mat = reflector.material as THREE.ShaderMaterial;
  mat.depthWrite = false;
  mat.colorWrite = false;
  const renderReflection = reflector.onBeforeRender;
  const inverse = new THREE.Matrix4();
  let tick = 0;
  reflector.onBeforeRender = function (renderer, scene, camera, geometry, material, group) {
    if ((++tick % 2) === 0) return;
    const enabled = sheen.uPlanarOn.value;
    sheen.uPlanarOn.value = 0;
    sheen.tPlanar.value = sheen.dummy;
    renderReflection.call(this, renderer, scene, camera, geometry, material, group);
    sheen.uPlanarOn.value = enabled;
    inverse.copy(reflector.matrixWorld).invert();
    sheen.uPlanarWorld.value.copy(mat.uniforms.textureMatrix.value).multiply(inverse);
    sheen.tPlanar.value = reflector.getRenderTarget().texture;
  };
  return reflector;
}

/** Glancing ice glint. The snow floor stays diffuse. */
export function finishIceGlint(material: THREE.MeshStandardMaterial): void {
  material.roughness = 0.58;
  material.envMapIntensity = 0.32;
  patch(material, 'sandline-ice-glint-v1', source => source, source => source.replace('#include <opaque_fragment>', /* glsl */`
{
  float fres = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 4.0);
  outgoingLight += vec3(0.68, 0.78, 0.86) * fres * 0.22;
}
#include <opaque_fragment>`));
}
