import * as THREE from 'three';
import { makeDetailedWarrior, disposeDetailedWarrior } from './warrior-model.js';
import { enhanceBattlefield, rockyPeak } from './battlefield-detail.js';
import { detailTextures, lcg, makeCanvasTexture } from './procedural-maps.js';
import { createCombatEffects } from './combat-effects.js';
import { resolveCameraTarget, stepCameraDistance } from './camera-physics.js';
import { createCharacterAssets } from './character-assets.js';
import {
  chooseEnemyStrike,
  hitInStrike,
  canParry,
  canEnemyEngage,
  computeSurroundMove,
  evaluateArmorHit,
  accumulateBossPosture,
} from './combat-director.js';
import { createBattleAudio } from './battle-audio.js';

// 虎牢关 — Boutique Three Kingdoms WebGL Third-Person Action Experience.
const $ = (id) => document.getElementById(id);
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const TAU = Math.PI * 2;
const mobile = matchMedia('(pointer: coarse)').matches;
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const params = new URLSearchParams(location.search);

function detectInitialQuality() {
  const q = (params.get('q') || '').toLowerCase();
  if (q === 'low' || q === 'medium' || q === 'high') return q;
  const cores = navigator.hardwareConcurrency || 8;
  if (mobile || cores <= 4) return 'low';
  if (cores <= 6) return 'medium';
  return 'high';
}

const QUALITY_LABELS = { high: '高', medium: '中', low: '低' };
const QUALITY_ORDER = ['high', 'medium', 'low'];
let quality = detectInitialQuality();
let low = quality === 'low';

function maxEnemiesFor(tier) {
  return tier === 'low' ? 12 : tier === 'medium' ? 16 : 20;
}

let renderer, scene, camera, sunLight, clock, combatEffects, characterAssets, battleAudio;
let emberPoints, emberBase, beaconSmokes = [];
let player = null;
let phase = 'boot';
let elapsed = 0, battleDuration = 0, wave = 0, waveStarted = 0, pending = 0, spawnClock = 0, bossSpawned = false;
let kills = 0, combo = 0, comboChain = 0, maxCombo = 0, parriesCount = 0;
let comboStageClock = 0, comboDisplayClock = 0, toastTimer = 0, flashTimer = 0, parryFlashTimer = 0;
let shake = 0, shakeDirX = 0, shakeDirZ = 0, hitStop = 0, slowMoTimer = 0;
let cameraYaw = 0, cameraPitch = 0.22, cameraDistance = mobile ? 7.2 : 7.4, liveCamDist = cameraDistance;
let cameraX = 0, cameraY = 5.2, cameraZ = 50;
let lookX = 0, lookY = 2.05, lookZ = 42;
let enemies = [], fires = [], banners = [], blocked = [];
let keys = new Set(), pointer = { down: false, x: 0, y: 0, moved: 0 };
let joystick = { x: 0, y: 0, id: -1 };
let nextId = 1, lockTarget = null, hudClock = 0;
let warningRing = null, warningInner = null, warningShapes = null, lockReticle = null, parryShield = null;
let hpTrailPct = 100, bossTrailPct = 100;

let seeded = 731927;
const rand = () => ((seeded = (1664525 * seeded + 1013904223) >>> 0) / 4294967296);
const pick = (a, b) => a + (b - a) * rand();
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const tmpTip = new THREE.Vector3();

function groundHeightAt(x, z) {
  const outer = smooth(18, 46, Math.abs(x));
  const h = (Math.sin(x * 0.065) * 1.7 + Math.cos(z * 0.058 + x * 0.025) * 1.15 + Math.sin(z * 0.17 + x * 0.13) * 0.55) * outer;
  return Math.max(-0.4, h);
}

function mat(color, metal = 0, rough = 0.86) {
  return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal });
}

function terrainMaterial(draw, size, repeatX, repeatY, rough, strength) {
  const pack = detailTextures(THREE, draw, size, strength);
  pack.map.repeat.set(repeatX, repeatY);
  if (pack.normalMap) pack.normalMap.repeat.set(repeatX, repeatY);
  const material = new THREE.MeshStandardMaterial({ color: 0xffffff, map: pack.map, roughness: rough, metalness: 0.02 });
  if (pack.normalMap) {
    material.normalMap = pack.normalMap;
    material.normalScale = new THREE.Vector2(0.85, 0.85);
  }
  return material;
}

const materials = {
  wall: mat(0xffffff, 0.03, 0.94),
  wallTop: mat(0xffffff, 0.05, 0.88),
  roof: mat(0xffffff, 0.12, 0.72),
  timber: mat(0xffffff, 0.04, 0.88),
  redGate: mat(0x6e2018, 0.08, 0.68),
  bronze: mat(0xc49a5c, 0.68, 0.34),
  iron: mat(0x7c838a, 0.62, 0.38),
  rock: terrainMaterial((ctx, n) => {
    const rnd = lcg(640);
    ctx.fillStyle = '#73685c';
    ctx.fillRect(0, 0, n, n);
    for (let i = 0; i < 32; i++) {
      ctx.fillStyle = `rgba(${92 + rnd() * 42},${80 + rnd() * 30},${66 + rnd() * 24},${0.25 + rnd() * 0.35})`;
      ctx.beginPath();
      ctx.ellipse(rnd() * n, rnd() * n, 8 + rnd() * 26, 6 + rnd() * 16, rnd() * 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }, 256, 2, 2, 0.96, 1.9),
  bark: terrainMaterial((ctx, n) => {
    const rnd = lcg(220);
    ctx.fillStyle = '#523c2c';
    ctx.fillRect(0, 0, n, n);
    for (let i = 0; i < 42; i++) {
      ctx.strokeStyle = `rgba(24,14,8,${0.18 + rnd() * 0.34})`;
      ctx.lineWidth = 1 + rnd() * 2;
      const x = rnd() * n;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 8, n * 0.35, x - 6, n * 0.65, x + 2, n);
      ctx.stroke();
    }
  }, 256, 1, 3, 0.92, 1.4),
};
materials.bronze.envMapIntensity = 1.05;
materials.iron.envMapIntensity = 1.0;

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
function mesh(geo, material, parent, x = 0, y = 0, z = 0, cast = true) {
  const o = new THREE.Mesh(geo, material);
  o.position.set(x, y, z);
  o.castShadow = cast && !low;
  o.receiveShadow = cast && !low;
  parent.add(o);
  return o;
}
function box(parent, material, x, y, z, w, h, d, cast = true) {
  const o = mesh(UNIT_BOX, material, parent, x, y, z, cast);
  o.scale.set(w, h, d);
  return o;
}
function cyl(parent, material, x, y, z, rt, rb, h, n = 10, cast = true) {
  return mesh(new THREE.CylinderGeometry(rt, rb, h, n), material, parent, x, y, z, cast);
}
function cone(parent, material, x, y, z, r, h, n = 8, cast = true) {
  return mesh(new THREE.ConeGeometry(r, h, n), material, parent, x, y, z, cast);
}
function rodBetween(parent, material, a, b, r = 0.05, n = 8) {
  const vec = b.clone().sub(a);
  const ob = cyl(parent, material, (a.x + b.x) * 0.5, (a.y + b.y) * 0.5, (a.z + b.z) * 0.5, r, r, vec.length(), n, false);
  ob.quaternion.setFromUnitVectors(V(0, 1, 0), vec.normalize());
  return ob;
}
function decalTexture(draw, w = 256, h = 256) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

// ---------------------------------------------------------------------------
// Renderer, Cinematic Blood-Dusk Sky, Lighting & Quality Scaling
// ---------------------------------------------------------------------------
function setupRenderer() {
  const canvas = $('battle');
  if (!window.WebGLRenderingContext) {
    throw Error('当前浏览器不支持 WebGL。请换用新版 Chrome、Edge 或 Safari。');
  }
  renderer = new THREE.WebGLRenderer({ canvas, antialias: quality !== 'low', powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  if ('dithering' in renderer) renderer.dithering = true;

  const haze = 0x9e7152;
  scene = new THREE.Scene();
  scene.background = new THREE.Color(haze);
  scene.fog = new THREE.FogExp2(haze, 0.0068);
  camera = new THREE.PerspectiveCamera(mobile ? 63 : 51, innerWidth / Math.max(innerHeight, 1), 0.14, 440);

  // Blood-dusk sunset sky with layered cloud bands & molten sun halo over Hulao Pass
  const sunDir = new THREE.Vector3(-0.44, 0.34, -0.83).normalize();
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uSun: { value: sunDir } },
    vertexShader: 'varying vec3 vPos;void main(){vPos=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);}',
    fragmentShader: `varying vec3 vPos;uniform vec3 uSun;
      void main(){
        vec3 dir = normalize(vPos);
        float h = dir.y;
        vec3 zenith = vec3(0.09, 0.14, 0.25);
        vec3 mid = vec3(0.34, 0.25, 0.31);
        vec3 horizon = vec3(0.76, 0.45, 0.28);
        vec3 ground = vec3(0.32, 0.21, 0.15);
        vec3 col = mix(horizon, mid, smoothstep(0.0, 0.26, h));
        col = mix(col, zenith, smoothstep(0.24, 0.82, h));
        col = mix(ground, col, smoothstep(-0.14, 0.03, h));

        float sunDot = max(dot(dir, normalize(uSun)), 0.0);
        float cloudWave = sin(dir.x * 7.0 + dir.z * 3.5) * cos(dir.y * 18.0 + dir.x * 4.0);
        float cloudBand = smoothstep(0.03, 0.34, h) * (1.0 - smoothstep(0.34, 0.65, h));
        col += vec3(0.30, 0.13, 0.06) * max(0.0, cloudWave) * cloudBand * (0.4 + sunDot * 0.9);

        float disc = pow(sunDot, 420.0);
        float corona = pow(sunDot, 16.0);
        float hazeGlow = pow(sunDot, 3.2);
        col += vec3(1.0, 0.92, 0.74) * disc * 1.45;
        col += vec3(0.98, 0.56, 0.24) * corona * 0.42;
        col += vec3(0.84, 0.38, 0.18) * hazeGlow * 0.22;
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(320, 28, 16), skyMat);
  sky.renderOrder = -1;
  sky.frustumCulled = false;
  scene.add(sky);

  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(18, 16, 10), skyMat));
    scene.environment = pmrem.fromScene(envScene, 0.04, 0.1, 40).texture;
    pmrem.dispose();
  } catch (err) {
    console.warn('Hulao environment map skipped', err);
  }

  scene.add(new THREE.HemisphereLight(0xbccae0, 0x5c3c28, 0.76));

  sunLight = new THREE.DirectionalLight(0xffca92, 2.55);
  sunLight.position.set(-48, 44, -76);
  sunLight.shadow.camera.left = -46;
  sunLight.shadow.camera.right = 46;
  sunLight.shadow.camera.top = 48;
  sunLight.shadow.camera.bottom = -48;
  sunLight.shadow.camera.near = 10;
  sunLight.shadow.camera.far = 185;
  sunLight.shadow.bias = -0.00022;
  sunLight.shadow.normalBias = 0.042;
  if ('radius' in sunLight.shadow) sunLight.shadow.radius = 2.2;
  sunLight.target.position.set(0, 1, -4);
  scene.add(sunLight);
  scene.add(sunLight.target);

  // Cool sky fill + warm front-rim light so warrior faces & golden armor pop
  const skyFill = new THREE.DirectionalLight(0x7c9bc2, 0.55);
  skyFill.position.set(34, 22, 28);
  scene.add(skyFill);

  const heroKey = new THREE.DirectionalLight(0xffe7cc, 1.05);
  heroKey.position.set(8, 15, 68);
  scene.add(heroKey);

  applyQuality(quality, true);

  window.addEventListener('resize', () => {
    camera.aspect = innerWidth / Math.max(innerHeight, 1);
    camera.fov = innerWidth < 700 ? 63 : 51;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight, false);
  });
  clock = new THREE.Clock();
}

function applyQuality(nextTier, initial = false) {
  quality = QUALITY_ORDER.includes(nextTier) ? nextTier : 'high';
  low = quality === 'low';
  if (!renderer) return;

  const prCap = quality === 'low' ? 1.1 : quality === 'medium' ? 1.38 : 1.75;
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, prCap));
  renderer.setSize(innerWidth, innerHeight, false);
  renderer.shadowMap.enabled = !low;

  if (sunLight) {
    sunLight.castShadow = !low;
    const mapSize = quality === 'high' ? 2048 : 1024;
    if (sunLight.shadow.mapSize.x !== mapSize) {
      sunLight.shadow.mapSize.set(mapSize, mapSize);
      if (sunLight.shadow.map) {
        sunLight.shadow.map.dispose();
        sunLight.shadow.map = null;
      }
    }
  }
  if (scene?.fog) {
    scene.fog.density = quality === 'low' ? 0.0082 : quality === 'medium' ? 0.0072 : 0.0064;
  }
  if (combatEffects) combatEffects.setQuality(quality);
  if (characterAssets) characterAssets.setShadows(!low);
  if (emberPoints) emberPoints.visible = quality !== 'low';

  const label = `画质: ${QUALITY_LABELS[quality]}`;
  if ($('quality-btn')) $('quality-btn').textContent = label;
  if ($('pause-quality-btn')) $('pause-quality-btn').textContent = `画质档位：${QUALITY_LABELS[quality]}`;
  if (!initial) toast(`已切换至${QUALITY_LABELS[quality]}画质`, 1.1);
}

function cycleQuality() {
  const next = QUALITY_ORDER[(QUALITY_ORDER.indexOf(quality) + 1) % QUALITY_ORDER.length];
  applyQuality(next);
}

// ---------------------------------------------------------------------------
// Epic Hulao Pass World (Batched / Instanced Trees, Fortress, Braziers, Embers)
// ---------------------------------------------------------------------------
let needleMaterial = null;
function needleMaterialOnce() {
  if (needleMaterial) return needleMaterial;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const g = canvas.getContext('2d');
  const rnd = lcg(77);
  g.fillStyle = '#384432';
  g.fillRect(0, 0, 256, 256);
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(128, 16);
  g.bezierCurveTo(234, 68, 238, 152, 128, 238);
  g.bezierCurveTo(18, 152, 22, 68, 128, 16);
  g.fill();
  g.globalCompositeOperation = 'source-over';
  for (let i = 0; i < 85; i++) {
    const x = 36 + rnd() * 184;
    const y = 26 + rnd() * 194;
    g.fillStyle = `rgba(${44 + (rnd() * 26 | 0)},${58 + (rnd() * 28 | 0)},${34 + (rnd() * 18 | 0)},${0.35 + rnd() * 0.42})`;
    g.beginPath();
    g.ellipse(x, y, 6 + rnd() * 16, 3 + rnd() * 8, rnd() * 3, 0, TAU);
    g.fill();
  }
  const map = makeCanvasTexture(THREE, canvas, true);
  needleMaterial = new THREE.MeshStandardMaterial({
    map,
    color: 0xb7b296,
    roughness: 0.96,
    metalness: 0,
    alphaTest: 0.25,
    side: THREE.DoubleSide,
  });
  return needleMaterial;
}

function buildInstancedPines(placements) {
  const trunkGeo = new THREE.CylinderGeometry(0.06, 0.13, 2.5, 7);
  const trunks = new THREE.InstancedMesh(trunkGeo, materials.bark, placements.length);
  trunks.castShadow = !low;

  const cardsPerTree = 8;
  const cardGeo = new THREE.PlaneGeometry(2.1, 0.78);
  const foliage = new THREE.InstancedMesh(cardGeo, needleMaterialOnce(), placements.length * cardsPerTree);
  const dummy = new THREE.Object3D();
  let cIdx = 0;

  for (let i = 0; i < placements.length; i++) {
    const { x, z, s } = placements[i];
    const yBase = groundHeightAt(x, z);
    const yaw = rand() * TAU;
    dummy.position.set(x, yBase + 1.22 * s, z);
    dummy.rotation.set(0, yaw, (rand() - 0.5) * 0.06);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    for (let layer = 0; layer < 4; layer++) {
      const ly = yBase + (1.35 + layer * 0.48) * s;
      const rad = (1.15 - layer * 0.18) * s;
      for (let k = 0; k < 2; k++) {
        dummy.position.set(x, ly, z);
        dummy.rotation.set((rand() - 0.5) * 0.12, yaw + k * (Math.PI / 2) + layer * 0.42, 0);
        dummy.scale.set(rad, s, rad);
        dummy.updateMatrix();
        foliage.setMatrixAt(cIdx++, dummy.matrix);
      }
    }
  }
  trunks.instanceMatrix.needsUpdate = true;
  foliage.instanceMatrix.needsUpdate = true;
  scene.add(trunks);
  scene.add(foliage);
}

function makeGround() {
  const groundMat = terrainMaterial((ctx, n) => {
    const rnd = lcg(1204);
    ctx.fillStyle = '#685441';
    ctx.fillRect(0, 0, n, n);
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = `rgba(${98 + (rnd() * 52 | 0)},${74 + (rnd() * 36 | 0)},${48 + (rnd() * 24 | 0)},${0.14 + rnd() * 0.22})`;
      ctx.beginPath();
      ctx.ellipse(rnd() * n, rnd() * n, 18 + rnd() * 82, 10 + rnd() * 38, rnd() * 3, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 5200; i++) {
      const a = rnd() * 0.28;
      ctx.fillStyle = rnd() > 0.55 ? `rgba(202,172,126,${a})` : `rgba(38,28,18,${a})`;
      ctx.fillRect(rnd() * n, rnd() * n, rnd() * 2.4 + 0.3, rnd() * 1.4 + 0.3);
    }
  }, 512, 16, 16, 0.98, 2.15);

  const terrainGeo = new THREE.PlaneGeometry(340, 320, low ? 42 : 72, low ? 38 : 70);
  terrainGeo.rotateX(-Math.PI / 2);
  const pos = terrainGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    pos.setY(i, groundHeightAt(x, z));
  }
  terrainGeo.computeVertexNormals();
  const terrain = mesh(terrainGeo, groundMat, scene, 0, 0, 0, false);
  terrain.receiveShadow = true;

  // Paved Ancient Imperial Pass Road leading straight to Hulao Gatehouse
  const roadMat = terrainMaterial((ctx, n) => {
    const rnd = lcg(88);
    ctx.fillStyle = '#5a4c3d';
    ctx.fillRect(0, 0, n, n);
    // Flagstone slab joints along the imperial pass road
    ctx.strokeStyle = 'rgba(32,24,18,0.28)';
    ctx.lineWidth = 2;
    for (let y = 0; y < n; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(n, y);
      ctx.stroke();
    }
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = `rgba(${72 + (rnd() * 42 | 0)},${58 + (rnd() * 24 | 0)},${42 + (rnd() * 16 | 0)},${0.18 + rnd() * 0.28})`;
      ctx.fillRect(rnd() * n, rnd() * n, rnd() * 6 + 1, rnd() * 2 + 0.4);
    }
  }, 256, 2, 20, 0.94, 1.35);
  const road = mesh(new THREE.PlaneGeometry(14.6, 126), roadMat, scene, 0, 0.03, -3, false);
  road.rotation.x = -Math.PI / 2;
  road.receiveShadow = true;

  // Surrounding Loess Mountain Gorge & Flanking Canyon Cliffs sealing Hulao Gate
  const mountainMat = [0, 1, 2].map(() => new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }));
  for (let i = 0; i < 30; i++) {
    const side = i < 18 ? (rand() > 0.5 ? 1 : -1) : 0;
    const x = side ? side * pick(58, 152) : pick(-155, 155);
    const z = side ? pick(-170, 92) : pick(-195, -96);
    rockyPeak(THREE, scene, mountainMat[i % 3], x, z, pick(14, 35), pick(22, 58), rand);
  }
  // Massive canyon shoulders right where Hulao Fortress walls meet the cliffs (no empty horizon!)
  for (const side of [-1, 1]) {
    rockyPeak(THREE, scene, mountainMat[0], side * 66, -64, 24, 42, rand);
    rockyPeak(THREE, scene, mountainMat[1], side * 56, -42, 18, 30, rand);
    rockyPeak(THREE, scene, mountainMat[2], side * 62, -12, 20, 34, rand);
  }

  // Batched instanced pines (2 draw calls total!)
  const pines = [
    { x: 14, z: 34, s: 1.25 },
    { x: -15, z: 26, s: 1.05 },
    { x: 16, z: 6, s: 1.3 },
    { x: -17, z: 1, s: 1.1 },
  ];
  const extraTrees = low ? 14 : 30;
  for (let i = 0; i < extraTrees; i++) {
    const side = rand() > 0.5 ? 1 : -1;
    pines.push({ x: side * pick(22, 74), z: pick(-60, 64), s: pick(0.75, 1.55) });
  }
  buildInstancedPines(pines);

  // Drifting Glowing Battlefield Embers + Loess Dust Motes
  const moteCount = low ? 80 : 220;
  const moteGeo = new THREE.BufferGeometry();
  const motePos = new Float32Array(moteCount * 3);
  const moteCol = new Float32Array(moteCount * 3);
  emberBase = new Float32Array(moteCount * 4);
  for (let i = 0; i < moteCount; i++) {
    const x = (rand() - 0.5) * 72;
    const y = rand() * 6.5 + 0.2;
    const z = (rand() - 0.5) * 116;
    motePos[i * 3] = x;
    motePos[i * 3 + 1] = y;
    motePos[i * 3 + 2] = z;
    const isEmber = i % 3 === 0;
    emberBase[i * 4] = x;
    emberBase[i * 4 + 1] = y;
    emberBase[i * 4 + 2] = z;
    emberBase[i * 4 + 3] = isEmber ? 1 : 0;
    if (isEmber) {
      moteCol[i * 3] = 1.0;
      moteCol[i * 3 + 1] = 0.52 + rand() * 0.3;
      moteCol[i * 3 + 2] = 0.16;
    } else {
      moteCol[i * 3] = 0.84;
      moteCol[i * 3 + 1] = 0.72;
      moteCol[i * 3 + 2] = 0.56;
    }
  }
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteCol, 3));
  emberPoints = new THREE.Points(
    moteGeo,
    new THREE.PointsMaterial({
      size: 0.11,
      vertexColors: true,
      transparent: true,
      opacity: 0.62,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  );
  scene.add(emberPoints);
}

function plaqueTexture() {
  return decalTexture((g, w, h) => {
    g.fillStyle = '#1e1612';
    g.fillRect(0, 0, w, h);
    g.lineWidth = 8;
    g.strokeStyle = '#b99050';
    g.strokeRect(8, 8, w - 16, h - 16);
    g.lineWidth = 2;
    g.strokeStyle = '#70522c';
    g.strokeRect(16, 16, w - 32, h - 32);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#f2dba8';
    g.font = '900 50px "Noto Serif SC", Georgia, serif';
    g.fillText('虎 牢 關', w * 0.5, h * 0.53);
  }, 320, 112);
}

function bannerTexture(symbol, cloth = '#7a251e') {
  return decalTexture((g, w, h) => {
    g.fillStyle = cloth;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = '#c49f5e';
    g.lineWidth = 11;
    g.strokeRect(14, 16, w - 28, h - 32);
    g.strokeStyle = 'rgba(255,228,176,0.28)';
    g.lineWidth = 3;
    g.strokeRect(26, 28, w - 52, h - 56);
    g.fillStyle = '#f2dfb8';
    g.font = '900 132px "Noto Serif SC", Georgia, serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(symbol, w / 2, h * 0.48);
  }, 256, 320);
}

const bannerMaterials = new Map();
function getBannerMaterial(symbol, cloth) {
  const key = `${symbol}:${cloth}`;
  if (!bannerMaterials.has(key)) {
    bannerMaterials.set(key, new THREE.MeshStandardMaterial({
      map: bannerTexture(symbol, cloth),
      side: THREE.DoubleSide,
      roughness: 0.9,
      metalness: 0.04,
    }));
  }
  return bannerMaterials.get(key);
}

function makeBanner(x, z, scale = 1, side = 'red', yOffset = 0) {
  const grp = new THREE.Group();
  grp.position.set(x, yOffset, z);
  scene.add(grp);
  cyl(grp, materials.timber, 0, 3.6 * scale, 0, 0.05 * scale, 0.075 * scale, 7.2 * scale, 8);
  cyl(grp, materials.bronze, 0, 7.28 * scale, 0, 0.08 * scale, 0.13 * scale, 0.3 * scale, 6, false);
  cone(grp, materials.bronze, 0, 7.58 * scale, 0, 0.07 * scale, 0.36 * scale, 6, false);
  rodBetween(grp, materials.bronze, V(-0.75 * scale, 6.75 * scale, 0), V(0.75 * scale, 6.75 * scale, 0), 0.032 * scale);
  const geo = new THREE.PlaneGeometry(1.32 * scale, 2.2 * scale, 8, 6);
  const cloth = side === 'red' ? '#7a221b' : side === 'boss' ? '#2c1210' : '#244636';
  const sym = side === 'red' ? '涼' : side === 'boss' ? '呂' : '關';
  const flag = mesh(geo, getBannerMaterial(sym, cloth), grp, 0, 5.5 * scale, 0, false);
  flag.userData.base = new Float32Array(geo.attributes.position.array);
  banners.push(flag);
  return grp;
}

function hanPavilionRoof(x, y, z, width, depth, height) {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  scene.add(g);
  // Sweeping Han-dynasty double-eave hip roof with upturned corners (飞檐斗拱)
  box(g, materials.redGate, 0, -0.32, 0, width * 0.84, 0.56, depth * 0.82, true);
  const lowerEave = cyl(g, materials.roof, 0, 0.12, 0, width * 0.62, width * 0.78, 0.48, 4, true);
  lowerEave.rotation.y = Math.PI / 4;
  lowerEave.scale.set(1, 1, depth / width);

  const body = cone(g, materials.roof, 0, height * 0.56, 0, width * 0.68, height, 4, true);
  body.rotation.y = Math.PI / 4;
  body.scale.set(1, 1, depth / width);

  // Golden ridge beam & owl-tail finials (鸱吻正脊)
  box(g, materials.bronze, 0, height * 0.96, 0, width * 0.52, 0.24, 0.26, false);
  for (const s of [-1, 1]) {
    box(g, materials.bronze, s * width * 0.27, height * 1.08, 0, 0.24, 0.42, 0.28, false);
  }
}

function watchTower(x, z, beacon = false) {
  const base = cyl(scene, materials.wall, x, 5.8, z, 3.6, 4.5, 11.6, 4, true);
  base.rotation.y = Math.PI / 4;
  box(scene, materials.wallTop, x, 11.9, z, 7.6, 0.7, 7.6, true);
  box(scene, materials.redGate, x, 13.3, z, 5.4, 2.2, 5.4, true);
  hanPavilionRoof(x, 14.6, z, 8.2, 8.2, 3.3);

  if (beacon && !low) {
    // Rising war-smoke column from beacon watchtower
    for (let k = 0; k < 4; k++) {
      const puff = mesh(
        new THREE.PlaneGeometry(3.2 + k * 1.4, 3.2 + k * 1.4),
        new THREE.MeshBasicMaterial({
          map: smokeTexture(),
          color: 0x38302c,
          transparent: true,
          opacity: 0.22 - k * 0.04,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
        scene,
        x,
        17.5 + k * 2.8,
        z,
        false,
      );
      beaconSmokes.push({ mesh: puff, baseX: x, baseY: 17.5 + k * 2.8, phase: k * 1.4 + x * 0.1 });
    }
  }
}

function makeWall() {
  const gateZ = -65;
  // Towering Battered Fortress Walls (收分夯土城墙) spanning East-West into the canyon cliffs
  for (const sign of [-1, 1]) {
    const wallBody = cyl(scene, materials.wall, sign * 32, 5.8, gateZ, 26, 28.5, 11.6, 4, true);
    wallBody.rotation.y = Math.PI / 4;
    wallBody.scale.set(1.05, 1, 0.26);
    box(scene, materials.wallTop, sign * 31, 11.8, gateZ, 40, 0.65, 8.4, true);
    watchTower(sign * 12.2, gateZ + 0.8, false);
    watchTower(sign * 49.5, gateZ + 0.5, true);
  }

  // Batched Crenellations (垛口) across the entire fortress rampart in 1 InstancedMesh!
  const merlonPositions = [];
  for (const sign of [-1, 1]) {
    for (let x = 16; x <= 45; x += 2.6) {
      merlonPositions.push({ x: sign * x, y: 12.55, z: gateZ + 3.8 });
    }
  }
  for (let x = -7.5; x <= 7.5; x += 2.5) {
    merlonPositions.push({ x, y: 12.55, z: gateZ + 4.3 });
  }
  const merlonMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.45, 1.15, 0.75), materials.wallTop, merlonPositions.length);
  const dummy = new THREE.Object3D();
  merlonPositions.forEach((p, idx) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.updateMatrix();
    merlonMesh.setMatrixAt(idx, dummy.matrix);
  });
  merlonMesh.instanceMatrix.needsUpdate = true;
  scene.add(merlonMesh);

  // Central Hulao Gate Bastion, Recessed Dark Vaulted Archway & Double-Tiered Imperial Pavilion
  box(scene, materials.wall, -7.2, 6.0, gateZ + 0.6, 5.2, 12.0, 8.8, true);
  box(scene, materials.wall, 7.2, 6.0, gateZ + 0.6, 5.2, 12.0, 8.8, true);
  box(scene, materials.wall, 0, 10.2, gateZ + 0.6, 9.6, 3.6, 8.8, true);
  // Deep shadowed gate tunnel
  box(scene, new THREE.MeshBasicMaterial({ color: 0x0c0806 }), 0, 4.2, gateZ + 2.2, 9.2, 8.4, 2.2, false);

  // Crimson Lacquered Fortress Doors + Batched 64 Golden Bronze Door Studs (朱漆铜钉城门)
  for (const sign of [-1, 1]) {
    box(scene, materials.redGate, sign * 2.25, 4.2, gateZ + 3.45, 4.35, 8.3, 0.32, true);
  }
  const studMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 8, 6), materials.bronze, 64);
  let stIdx = 0;
  for (const sign of [-1, 1]) {
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 8; c++) {
        dummy.position.set(sign * (0.55 + (c % 4) * 0.98), 1.4 + r * 1.65 + (c >= 4 ? 0.82 : 0), gateZ + 3.64);
        dummy.scale.set(1, 1, 0.55);
        dummy.updateMatrix();
        studMesh.setMatrixAt(stIdx++, dummy.matrix);
      }
    }
  }
  studMesh.instanceMatrix.needsUpdate = true;
  scene.add(studMesh);

  // Two-story Imperial Gatehouse Hall (虎牢关重檐城楼)
  box(scene, materials.redGate, 0, 14.6, gateZ + 0.6, 15.6, 4.4, 7.2, true);
  hanPavilionRoof(0, 17.0, gateZ + 0.6, 19.6, 10.6, 2.8);
  box(scene, materials.redGate, 0, 19.4, gateZ + 0.6, 11.4, 2.6, 5.4, true);
  hanPavilionRoof(0, 21.0, gateZ + 0.6, 15.2, 8.6, 3.2);

  // "虎牢關" Illuminated Imperial Plaque
  const plaque = plaqueTexture();
  mesh(
    new THREE.PlaneGeometry(6.2, 1.9),
    new THREE.MeshStandardMaterial({
      map: plaque,
      roughness: 0.48,
      metalness: 0.25,
      emissive: 0x5c4222,
      emissiveMap: plaque,
      emissiveIntensity: 0.52,
    }),
    scene,
    0,
    13.8,
    gateZ + 4.35,
    false,
  );

  // Lu Bu's Great War Banners & Rampart Flags
  for (const s of [-1, 1]) {
    makeBanner(s * 8.2, gateZ + 5.8, 1.08, 'boss');
    makeBanner(s * 22, gateZ + 6.5, 0.96, 'red');
    makeBanner(s * 12.2, gateZ + 1.0, 0.72, 'red', 12.1);
  }
}

let tentMaterial = null;
function tentCloth() {
  if (tentMaterial) return tentMaterial;
  tentMaterial = terrainMaterial((ctx, n) => {
    const rnd = lcg(501);
    ctx.fillStyle = '#b4a285';
    ctx.fillRect(0, 0, n, n);
    ctx.fillStyle = '#6c241c';
    ctx.fillRect(0, n - 30, n, 18);
    for (let y = 0; y < n; y += 6) {
      ctx.fillStyle = `rgba(82,62,42,${0.05 + rnd() * 0.08})`;
      ctx.fillRect(0, y, n, 2);
    }
  }, 256, 2, 2, 0.95, 0.85);
  tentMaterial.side = THREE.DoubleSide;
  return tentMaterial;
}

let flameMap = null, smokeMap = null;
function flameTexture() {
  if (flameMap) return flameMap;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const g = canvas.getContext('2d');
  const glow = g.createRadialGradient(64, 168, 6, 64, 180, 78);
  glow.addColorStop(0, 'rgba(255,242,208,0.98)');
  glow.addColorStop(0.35, 'rgba(255,152,46,0.78)');
  glow.addColorStop(0.68, 'rgba(182,46,12,0.26)');
  glow.addColorStop(1, 'rgba(40,10,0,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 128, 256);
  g.globalCompositeOperation = 'destination-in';
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(64, 14);
  g.bezierCurveTo(114, 78, 98, 150, 72, 238);
  g.lineTo(56, 238);
  g.bezierCurveTo(24, 150, 18, 86, 64, 14);
  g.fill();
  flameMap = makeCanvasTexture(THREE, canvas, true);
  flameMap.wrapS = flameMap.wrapT = THREE.ClampToEdgeWrapping;
  return flameMap;
}

function smokeTexture() {
  if (smokeMap) return smokeMap;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d');
  const glow = g.createRadialGradient(64, 64, 8, 64, 64, 60);
  glow.addColorStop(0, 'rgba(176,164,150,0.48)');
  glow.addColorStop(1, 'rgba(176,164,150,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 128, 128);
  smokeMap = makeCanvasTexture(THREE, canvas, true);
  return smokeMap;
}

function makeFire(x, z, brazier = false) {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  scene.add(g);
  const fireY = brazier ? 0.92 : 0.32;

  if (brazier) {
    // Tripod Iron Siege Brazier (古战场铁火盆)
    cyl(g, materials.iron, 0, 0.86, 0, 0.68, 0.42, 0.38, 10, true);
    cyl(g, materials.bronze, 0, 1.02, 0, 0.72, 0.7, 0.08, 10, false);
    for (let leg = 0; leg < 3; leg++) {
      const a = (leg * TAU) / 3;
      const strut = cyl(g, materials.iron, Math.sin(a) * 0.36, 0.42, Math.cos(a) * 0.36, 0.055, 0.065, 0.9, 6, false);
      strut.rotation.z = -Math.sin(a) * 0.25;
      strut.rotation.x = Math.cos(a) * 0.25;
    }
    blocked.push({ x, z, r: 0.95, height: 1.4 });
  } else {
    cyl(g, materials.rock, 0, 0.1, 0, 0.62, 0.74, 0.2, 8, false);
    for (let j = 0; j < 3; j++) {
      const log = cyl(g, materials.bark, 0, 0.26, 0, 0.055, 0.07, 0.85, 6, false);
      log.rotation.z = Math.PI / 2;
      log.rotation.y = j * 1.15;
    }
  }

  const flame = new THREE.Group();
  flame.position.y = fireY;
  g.add(flame);
  const fMat = new THREE.MeshBasicMaterial({
    map: flameTexture(),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    opacity: 0.92,
  });
  for (let i = 0; i < 3; i++) {
    const plane = mesh(new THREE.PlaneGeometry(0.58, 1.18), fMat, flame, 0, 0.52, 0, false);
    plane.rotation.y = (i * Math.PI) / 3;
  }
  const insideMat = fMat.clone();
  insideMat.opacity = 0.75;
  insideMat.color = new THREE.Color(0xffe6ba);
  const inside = mesh(new THREE.PlaneGeometry(0.3, 0.76), insideMat, g, 0, fireY + 0.32, 0, false);
  const smoke = mesh(
    new THREE.PlaneGeometry(1.0, 1.0),
    new THREE.MeshBasicMaterial({ map: smokeTexture(), transparent: true, depthWrite: false, opacity: 0.14, side: THREE.DoubleSide }),
    g,
    0,
    fireY + 1.35,
    0,
    false,
  );
  const light = new THREE.PointLight(0xff7e38, low ? 3.2 : 7.5, brazier ? 9.5 : 7.0, 2);
  light.position.y = fireY + 0.55;
  g.add(light);
  fires.push({ flame, inside, smoke, light, baseY: fireY + 1.35, offset: rand() * 20 });
}

function makeCamp() {
  for (const side of [-1, 1]) {
    for (let j = 0; j < 4; j++) {
      const x = side * (22.5 + pick(0, 5.5));
      const z = -36 + j * 22 + pick(-2, 2);
      const tent = new THREE.Group();
      tent.position.set(x, 0, z);
      tent.rotation.y = side * -0.2;
      scene.add(tent);
      box(tent, materials.timber, 0, 0.06, 0, 5.4, 0.12, 3.6, false);
      const geo = new THREE.PlaneGeometry(4.5, 2.6, 8, 5);
      const attr = geo.attributes.position;
      for (let i = 0; i < attr.count; i++) {
        const px = attr.getX(i);
        const py = attr.getY(i);
        attr.setZ(i, Math.sin((py / 2.6 + 0.5) * Math.PI) * 0.14 * (1 - Math.min(1, Math.abs(px) / 2.25)));
      }
      geo.computeVertexNormals();
      for (const half of [-1, 1]) {
        const flap = mesh(geo, tentCloth(), tent, half * 1.08, 1.48, 0, true);
        flap.rotation.z = half * -0.58;
      }
      const ridge = cyl(tent, materials.timber, 0, 2.4, 0, 0.05, 0.05, 3.7, 6, false);
      ridge.rotation.x = Math.PI / 2;
      if (j % 2 === 0) makeBanner(x + side * 4.2, z, 0.66, j === 2 ? 'green' : 'red');
      blocked.push({ x, z, r: 3.65, height: 3.1 });
    }
  }

  // Allied War-Drum Platform behind player deployment zone & Gate Approach Braziers
  for (const side of [-1, 1]) {
    makeFire(side * 8.2, -52, true);
    makeFire(side * 9.6, -26, true);
    makeFire(side * 13.5, 16, false);
    makeBanner(side * 9.5, 48, 0.82, 'green');
  }
}

// ---------------------------------------------------------------------------
// Visual Combat Indicators (Boss Telegraphs, 3D Lock-on Reticle, Parry Ward)
// ---------------------------------------------------------------------------
function createCombatIndicators() {
  if (!warningRing) {
    const shockOuter = new THREE.RingGeometry(0.17, 1, 72);
    warningShapes = {
      shockwave: shockOuter,
      leap: new THREE.RingGeometry(0.04, 1, 64),
      cleave: new THREE.RingGeometry(0.08, 1, 64, 1, Math.PI / 2 - 2.65 / 2, 2.65),
      thrust: new THREE.RingGeometry(0.08, 1, 48, 1, Math.PI / 2 - 1.08 / 2, 1.08),
    };
    const matWarn = new THREE.MeshBasicMaterial({
      color: 0xff5533,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    });
    warningRing = new THREE.Mesh(shockOuter, matWarn);
    warningRing.rotation.order = 'YXZ';
    warningRing.rotation.x = -Math.PI / 2;
    warningRing.position.y = 0.095;
    warningRing.visible = false;
    warningRing.renderOrder = 3;
    warningRing.frustumCulled = false;
    scene.add(warningRing);

    // Contracting timing border ring so players can read exact impact instant!
    warningInner = new THREE.Mesh(
      new THREE.RingGeometry(0.94, 1.0, 64),
      new THREE.MeshBasicMaterial({
        color: 0xffe09a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.8,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    warningInner.rotation.x = -Math.PI / 2;
    warningInner.position.y = 0.105;
    warningInner.visible = false;
    warningInner.renderOrder = 4;
    warningInner.frustumCulled = false;
    scene.add(warningInner);
  }

  if (!lockReticle) {
    lockReticle = new THREE.Group();
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.78, 32),
      new THREE.MeshBasicMaterial({ color: 0xffd77e, side: THREE.DoubleSide, transparent: true, opacity: 0.82, depthWrite: false }),
    );
    ring.rotation.x = -Math.PI / 2;
    lockReticle.add(ring);
    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      new THREE.MeshBasicMaterial({ color: 0x8cf8be, transparent: true, opacity: 0.9 }),
    );
    diamond.position.y = 2.65;
    diamond.scale.set(0.85, 1.45, 0.85);
    lockReticle.add(diamond);
    lockReticle.userData.diamond = diamond;
    lockReticle.visible = false;
    scene.add(lockReticle);
  }

  if (!parryShield) {
    parryShield = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.32, 32, 1, Math.PI / 2 - 1.1, 2.2),
      new THREE.MeshBasicMaterial({
        color: 0x8ef7bf,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    );
    parryShield.rotation.order = 'YXZ';
    parryShield.rotation.x = -Math.PI / 2;
    parryShield.visible = false;
    parryShield.renderOrder = 5;
    scene.add(parryShield);
  }
}

function updateCombatIndicators() {
  if (lockReticle) {
    if (lockTarget && !lockTarget.dead && phase === 'playing') {
      lockReticle.visible = true;
      const s = lockTarget.kind === 'boss' ? 1.45 : lockTarget.kind === 'elite' ? 1.12 : 0.95;
      lockReticle.position.set(lockTarget.model.position.x, 0.07, lockTarget.model.position.z);
      lockReticle.children[0].scale.setScalar(s * (0.95 + Math.sin(elapsed * 7) * 0.06));
      lockReticle.children[0].rotation.z = elapsed * 1.8;
      lockReticle.userData.diamond.position.y = (lockTarget.kind === 'boss' ? 2.95 : 2.55) + Math.sin(elapsed * 6) * 0.1;
      lockReticle.userData.diamond.rotation.y = elapsed * 3.2;
    } else {
      lockReticle.visible = false;
    }
  }

  if (parryShield && player) {
    if (player.parry > 0 && phase === 'playing') {
      parryShield.visible = true;
      parryShield.position.set(player.model.position.x, 1.25, player.model.position.z);
      parryShield.rotation.y = player.model.rotation.y;
      parryShield.material.opacity = (player.parry / 0.28) * 0.78;
      parryShield.scale.setScalar(1.05 + (1 - player.parry / 0.28) * 0.25);
    } else {
      parryShield.visible = false;
    }
  }

  if (!warningRing) return;
  const boss = enemies.find((e) => e.kind === 'boss' && !e.dead && e.windup > 0 && e.strike);
  if (!boss) {
    warningRing.visible = false;
    if (warningInner) warningInner.visible = false;
    return;
  }
  const st = boss.strike;
  const cx = st.type === 'leap' && boss.leapGoal ? boss.leapGoal.x : boss.model.position.x;
  const cz = st.type === 'leap' && boss.leapGoal ? boss.leapGoal.z : boss.model.position.z;
  warningRing.visible = true;
  warningRing.position.set(cx, 0.095, cz);
  warningRing.geometry = warningShapes[st.type] || warningShapes.shockwave;
  warningRing.rotation.y = st.type === 'shockwave' || st.type === 'leap' ? 0 : boss.model.rotation.y;
  warningRing.scale.set(st.reach, st.reach, 1);
  warningRing.material.opacity = 0.28 + 0.28 * (0.5 + 0.5 * Math.sin(elapsed * 18));
  warningRing.material.color.setHex(st.type === 'shockwave' || st.type === 'leap' ? 0xff3420 : 0xff9b52);

  if (warningInner && (st.type === 'shockwave' || st.type === 'leap')) {
    warningInner.visible = true;
    warningInner.position.set(cx, 0.11, cz);
    const prog = clamp(1 - boss.windup / Math.max(0.2, st.windupTotal || st.windup), 0.12, 1);
    warningInner.scale.setScalar(st.reach * prog);
    warningInner.material.opacity = 0.35 + prog * 0.55;
  } else if (warningInner) {
    warningInner.visible = false;
  }
}

// ---------------------------------------------------------------------------
// Player & Enemy Entities, Combat Mechanics, AI & Lu Bu Boss Fight
// ---------------------------------------------------------------------------
function makeWarrior(kind = 'soldier') {
  return makeDetailedWarrior(THREE, kind, low);
}

function createPlayer() {
  const model = makeWarrior('hero');
  model.scale.setScalar(1.05);
  model.position.set(0, 0, 42);
  scene.add(model);
  characterAssets.attach(model, 'hero');
  player = {
    id: 0,
    model,
    hp: 100,
    maxHp: 100,
    energy: 80,
    attack: null,
    attackQueue: null,
    skillCD: 0,
    invuln: 0,
    dodge: 0,
    dodgeDir: V(),
    walk: 0,
    stepPhase: 0,
    hitStun: 0,
    parry: 0,
    parryCD: 0,
    riposteTimer: 0,
    motionToken: 1,
  };
  model.rotation.y = 0;
  return player;
}

function enemyStats(kind) {
  if (kind === 'boss') return { hp: 720, speed: 3.05, reach: 3.4, damage: 18, scale: 1.16, maxPosture: 100 };
  if (kind === 'elite') return { hp: 125, speed: 2.85, reach: 2.45, damage: 12, scale: 1.06, maxPosture: 50 };
  return { hp: 56, speed: 3.18, reach: 2.15, damage: 7, scale: 1.0, maxPosture: 25 };
}

function spawnEnemy(kind = 'soldier') {
  const dist = pick(19, 31);
  const angle = pick(-1.18, 1.18);
  const x = clamp(player.model.position.x + Math.sin(angle) * dist, -31, 31);
  let z = clamp(player.model.position.z - Math.cos(angle) * dist, -52, 48);
  if (kind === 'boss') z = -39;

  const st = enemyStats(kind);
  const model = makeWarrior(kind);
  model.scale.setScalar(st.scale);
  model.position.set(kind === 'boss' ? 0 : x, 0, z);
  scene.add(model);
  characterAssets.attach(model, kind);

  const enemy = {
    id: nextId++,
    kind,
    model,
    hp: st.hp,
    maxHp: st.hp,
    posture: 0,
    maxPosture: st.maxPosture,
    vulnerable: 0,
    enraged: false,
    roaring: 0,
    speed: st.speed,
    reach: st.reach,
    damage: st.damage,
    windup: 0,
    windupTotal: 0,
    strike: null,
    lastStrikeType: null,
    leapStart: null,
    leapGoal: null,
    glinted: false,
    attackCD: pick(0.25, 1.05),
    stun: 0,
    guardBroken: false,
    walk: rand() * TAU,
    dead: false,
    death: 0,
    hitFlash: 0,
    knock: V(),
    airY: 0,
    airVY: 0,
    motionToken: 1,
  };
  enemies.push(enemy);

  if (kind === 'boss') {
    createCombatIndicators();
    const bh = $('boss-hud');
    bh.hidden = false;
    bh.classList.remove('enraged');
    $('boss-phase').textContent = '无双飞将';
    $('boss-state').textContent = '方天画戟';
    $('boss-fill').style.width = '100%';
    $('boss-trail').style.width = '100%';
    $('boss-posture-fill').style.width = '0%';
    bossTrailPct = 100;
    lockTarget = enemy;
    battleAudio.waveHorn(3);
    toast('飞将吕布 · 亲临虎牢关前！', 2.6);
  }
  return enemy;
}

function waveData(n) {
  if (n === 1) return { count: 11, elite: 0, name: '第一阵 · 西凉先锋', goal: '击溃西凉军前锋' };
  if (n === 2) return { count: 16, elite: 4, name: '第二阵 · 铁甲压境', goal: '冲破西凉铁甲精锐' };
  return { count: 18, elite: 6, name: '第三阵 · 飞将当关', goal: '斩破吕布与虎牢守军' };
}

function beginWave(n) {
  wave = n;
  waveStarted = elapsed;
  const cfg = waveData(n);
  pending = cfg.count;
  spawnClock = 0;
  bossSpawned = false;
  $('objective').textContent = cfg.goal;
  $('stage').textContent = cfg.name;
  for (let i = 1; i <= 3; i++) {
    const pip = $(`pip-${i}`);
    if (pip) pip.classList.toggle('active', i <= n);
  }
  battleAudio.waveHorn(n);
  toast(['', '第一阵 · 西凉前锋来袭！', '第二阵 · 西凉铁甲精锐出动！', '决战虎牢 · 飞将将至！'][n], 2.3);
}

function resetGame() {
  for (const e of enemies) {
    characterAssets.detach(e.model);
    scene.remove(e.model);
    disposeDetailedWarrior(e.model);
  }
  enemies = [];
  combatEffects.clear();
  createCombatIndicators();
  if (warningRing) warningRing.visible = false;
  if (warningInner) warningInner.visible = false;
  if (lockReticle) lockReticle.visible = false;
  if (parryShield) parryShield.visible = false;

  if (player) {
    characterAssets.detach(player.model);
    scene.remove(player.model);
    disposeDetailedWarrior(player.model);
  }
  createPlayer();

  phase = 'playing';
  wave = 0;
  kills = 0;
  combo = 0;
  comboChain = 0;
  maxCombo = 0;
  parriesCount = 0;
  comboStageClock = 0;
  comboDisplayClock = 0;
  elapsed = 0;
  battleDuration = 0;
  shake = 0;
  hitStop = 0;
  slowMoTimer = 0;
  hudClock = 0;
  lockTarget = null;
  hpTrailPct = 100;
  bossTrailPct = 100;

  cameraYaw = 0;
  cameraPitch = 0.21;
  liveCamDist = cameraDistance;
  cameraX = 0;
  cameraY = 5.6;
  cameraZ = 50;
  lookX = 0;
  lookY = 2.05;
  lookZ = 42;

  $('ko-count').textContent = '0';
  $('combo').hidden = true;
  $('boss-hud').hidden = true;
  $('end-screen').hidden = true;
  $('pause-screen').hidden = true;
  $('start-screen').hidden = true;
  $('hud').hidden = false;
  $('mobile-controls').hidden = !mobile;
  keys.clear();
  joystick.x = joystick.y = 0;

  battleAudio.setAmbience(true);
  beginWave(1);
  refreshHud();
}

function moveSafe(obj, dx, dz, rad = 0.5) {
  let x = clamp(obj.position.x + dx, -33.6 + rad, 33.6 - rad);
  let z = clamp(obj.position.z + dz, -55.4 + rad, 55.4 - rad);
  for (const b of blocked) {
    const d = Math.hypot(x - b.x, z - b.z);
    const min = b.r + rad;
    if (d < min) {
      const nx = (x - b.x) / (d || 1);
      const nz = (z - b.z) / (d || 1);
      x = b.x + nx * min;
      z = b.z + nz * min;
    }
  }
  obj.position.x = x;
  obj.position.z = z;
}

function normalizeAngle(a) {
  return Math.atan2(Math.sin(a), Math.cos(a));
}
function rotateTo(obj, angle, dt, rate = 12) {
  obj.rotation.y += normalizeAngle(angle - obj.rotation.y) * Math.min(1, rate * dt);
}
function facingTo(x, z) {
  return Math.atan2(-x, -z);
}

function addCameraImpulse(amount, dirX = 0, dirZ = 0) {
  shake = Math.max(shake, amount);
  shakeDirX = dirX;
  shakeDirZ = dirZ;
}

// Soft melee auto-targeting when unlocked so combos connect smoothly
function findSoftAssistTarget(maxDist = 5.6) {
  if (lockTarget && !lockTarget.dead) return lockTarget;
  const p = player.model.position;
  const input = moveInput();
  const hasDir = Math.hypot(input.x, input.y) > 0.1;
  const prefX = hasDir ? Math.cos(cameraYaw) * input.x - Math.sin(cameraYaw) * input.y : -Math.sin(player.model.rotation.y);
  const prefZ = hasDir ? -Math.sin(cameraYaw) * input.x - Math.cos(cameraYaw) * input.y : -Math.cos(player.model.rotation.y);

  let best = null;
  let bestScore = Infinity;
  for (const e of enemies) {
    if (e.dead) continue;
    const dx = e.model.position.x - p.x;
    const dz = e.model.position.z - p.z;
    const d = Math.hypot(dx, dz);
    if (d > maxDist || d < 0.01) continue;
    const dot = (dx / d) * prefX + (dz / d) * prefZ;
    const score = d - dot * 1.4 - (e.kind === 'boss' ? 0.8 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = e;
    }
  }
  return best;
}

function requestAttack(kind = 'light') {
  if (phase !== 'playing' || !player || player.dodge > 0 || player.hitStun > 0) return;
  if (kind === 'skill') {
    if (player.skillCD > 0 || player.energy < 50) {
      if (player.skillCD <= 0) toast('无双气力不足', 0.7);
      return;
    }
    if (player.attack && player.attack.kind !== 'skill') {
      player.attack = null;
      launchAttack('skill');
    } else if (!player.attack) {
      launchAttack('skill');
    }
    return;
  }
  if (player.attack) {
    if (player.attack.t > 0.11 && player.attack.kind !== 'skill') {
      player.attackQueue = kind;
    }
    return;
  }
  launchAttack(kind);
}

function launchAttack(kind) {
  if (!player) return;
  player.parry = 0;
  let tier = 0;
  let comboFinisher = false;

  if (kind === 'light') {
    tier = comboStageClock > 0 && combo < 3 ? combo : 0;
    combo = (tier + 1) % 3;
    comboStageClock = 1.35;
  } else if (kind === 'heavy') {
    // Chaining Heavy right after Light performs the empowered Combo Finisher (春秋破军斩)
    comboFinisher = comboStageClock > 0 && combo > 0;
    combo = 0;
    comboStageClock = 0;
  } else {
    combo = 0;
    comboStageClock = 0;
  }

  const skill = kind === 'skill';
  const heavy = kind === 'heavy';
  if (skill) {
    player.energy = Math.max(0, player.energy - 50);
    player.skillCD = 10.0;
    player.invuln = Math.max(player.invuln, 0.98);
  }

  const riposte = player.riposteTimer > 0 && !skill;
  if (riposte) player.riposteTimer = 0;

  player.motionToken = (player.motionToken || 0) + 1;
  const assist = findSoftAssistTarget(heavy || skill ? 6.5 : 5.4);
  if (assist) {
    const v = assist.model.position.clone().sub(player.model.position);
    if (v.lengthSq() < 160) player.model.rotation.y = facingTo(v.x, v.z);
  }

  const clipState = skill ? 'skill' : heavy ? 'heavy' : ['attack1', 'attack2', 'attack3'][tier];
  const baseDamage = skill
    ? 62 // per wave across 3 waves!
    : heavy
      ? (comboFinisher ? 98 : 84)
      : [33, 42, 58][tier];

  player.attack = {
    kind,
    clipState,
    tier,
    comboFinisher,
    riposte,
    t: 0,
    duration: skill ? 1.06 : heavy ? 0.80 : [0.41, 0.44, 0.54][tier],
    activeStart: skill ? 0.14 : heavy ? 0.26 : [0.12, 0.13, 0.15][tier],
    activeEnd: skill ? 0.90 : heavy ? 0.54 : [0.29, 0.31, 0.39][tier],
    damage: Math.round(baseDamage * (riposte ? 1.45 : 1)),
    range: skill ? 9.0 : heavy ? (comboFinisher ? 5.7 : 5.25) : [4.3, 4.55, 5.15][tier],
    arc: skill ? TAU : heavy ? 2.55 : [2.25, 2.38, 5.4][tier],
    hit: new Set(),
    skillPulse: 0,
    slashed: false,
    slammed: false,
  };
  player.attackQueue = null;

  battleAudio.swing(skill ? 'skill' : heavy ? 'heavy' : `light${tier + 1}`);
  if (skill) {
    toast('青龙偃月 · 千军辟易！', 1.45);
    addCameraImpulse(0.36);
    combatEffects.emitShockwave(player.model.position, 0x6ff5b4, 7.6, 0.52);
    combatEffects.emitDust(player.model.position, 0xbba07a, 16, { spread: 5.2, lift: 2.4 });
  } else if (riposte) {
    toast('破招反击 · 斩！', 0.85);
  }
}

function applyBossPostureEvent(boss, eventKind) {
  if (boss.kind !== 'boss' || boss.dead || boss.vulnerable > 0) return;
  const res = accumulateBossPosture(boss.posture, boss.maxPosture, eventKind);
  boss.posture = res.posture;
  if (res.broken) {
    boss.vulnerable = 2.6;
    boss.stun = 2.6;
    boss.windup = 0;
    boss.strike = null;
    boss.motionToken++;
    combatEffects.emitShockwave(boss.model.position, 0xffe28a, 5.2, 0.48);
    combatEffects.emitSparks(boss.model.position.clone().add(V(0, 1.5, 0)), 0xfff0a8, 28, { speed: 15 });
    battleAudio.parrySuccess();
    toast('破势！吕布架势崩解！', 1.6);
  }
}

function triggerBossPhase2(boss) {
  if (boss.enraged || boss.dead) return;
  boss.enraged = true;
  boss.roaring = 0.95;
  boss.windup = 0;
  boss.strike = null;
  boss.stun = 0;
  boss.motionToken++;
  battleAudio.bossRoar();
  combatEffects.emitShockwave(boss.model.position, 0xff3b20, 7.5, 0.58);
  combatEffects.emitDust(boss.model.position, 0xa87c60, 20, { spread: 6.2, lift: 2.8 });
  combatEffects.emitSparks(boss.model.position.clone().add(V(0, 1.6, 0)), 0xff6232, 30, { speed: 16 });
  addCameraImpulse(0.42);
  $('boss-hud').classList.add('enraged');
  $('boss-phase').textContent = '鬼神觉醒';
  $('boss-state').textContent = '无双暴走';
  toast('吕布觉醒 · “谁敢与某决一死战！”', 2.2);

  // Non-lethal shock pushback if Guan Yu is right on top of him
  const away = player.model.position.clone().sub(boss.model.position).setY(0);
  if (away.lengthSq() < 25 && away.lengthSq() > 0.001) {
    away.normalize();
    moveSafe(player.model, away.x * 2.4, away.z * 2.4, 0.56);
  }
}

function doAttackDamage(atk, finalSkillWave = false) {
  const p = player.model.position;
  const fwdX = -Math.sin(player.model.rotation.y);
  const fwdZ = -Math.cos(player.model.rotation.y);
  let hits = 0;
  let guardedOnly = true;

  for (const enemy of enemies) {
    if (enemy.dead || atk.hit.has(enemy.id)) continue;
    const v = enemy.model.position.clone().sub(p);
    const dist = Math.hypot(v.x, v.z);
    if (dist > atk.range) continue;
    const yaw = facingTo(v.x, v.z);
    if (atk.arc < TAU && Math.abs(normalizeAngle(yaw - player.model.rotation.y)) > atk.arc * 0.5) continue;

    atk.hit.add(enemy.id);
    hits++;

    const armor = evaluateArmorHit(enemy, atk, p);
    if (!armor.guarded) guardedOnly = false;
    if (armor.guardBreak) {
      enemy.guardBroken = true;
      combatEffects.emitShockwave(enemy.model.position, 0xffcf78, 2.8, 0.32);
    }

    const vulnMult = enemy.vulnerable > 0 ? 1.35 : 1.0;
    const dealt = Math.round(atk.damage * armor.damageScale * vulnMult);
    enemy.hp -= dealt;
    enemy.motionToken = (enemy.motionToken || 0) + 1;
    enemy.hitFlash = armor.guarded ? 0.08 : 0.16;

    const baseStun = atk.kind === 'skill' ? 0.72 : atk.kind === 'heavy' ? 0.56 : atk.tier === 2 ? 0.38 : 0.24;
    if (!(enemy.kind === 'boss' && enemy.windup > 0 && atk.kind === 'light' && atk.tier < 2 && enemy.vulnerable <= 0)) {
      enemy.stun = Math.max(enemy.stun, baseStun * armor.stunScale);
    }

    const pushDir = v.setY(0);
    if (pushDir.lengthSq() < 0.001) pushDir.set(fwdX, 0, fwdZ);
    else pushDir.normalize();
    const knockMag = (atk.kind === 'skill' ? (finalSkillWave ? 15 : 6.5) : atk.kind === 'heavy' ? 9.5 : atk.tier === 2 ? 7.2 : 4.4) * armor.knockScale;
    enemy.knock.addScaledVector(pushDir, knockMag);

    // Vertical knock-up (击飞) on heavy finishers, Musou climax, or killing power blows!
    if (enemy.kind !== 'boss' && !armor.guarded && (finalSkillWave || atk.comboFinisher || (atk.kind === 'heavy' && enemy.hp <= 0))) {
      enemy.airVY = Math.max(enemy.airVY, finalSkillWave ? 6.8 : 5.2);
    }

    const sparkColor = armor.guarded
      ? 0xc8d4dc
      : atk.riposte
        ? 0xfff0a0
        : atk.kind === 'skill'
          ? 0x82f7be
          : atk.kind === 'heavy'
            ? 0xffc86e
            : 0xffb87c;
    const sparkCount = atk.kind === 'skill' ? 14 : atk.kind === 'heavy' || atk.riposte ? 16 : 9;
    combatEffects.emitSparks(
      enemy.model.position.clone().add(V(0, 1.38 + enemy.airY, 0)),
      sparkColor,
      sparkCount,
      { dirX: pushDir.x, dirZ: pushDir.z, speed: atk.kind === 'heavy' ? 15 : 12 },
    );

    if (enemy.kind === 'boss') {
      const postureKind = atk.kind === 'skill'
        ? (finalSkillWave ? 'skill' : 'light')
        : atk.kind === 'heavy'
          ? 'heavy'
          : atk.tier === 2
            ? 'light3'
            : 'light';
      applyBossPostureEvent(enemy, postureKind);
      $('boss-fill').style.width = `${Math.max(0, (enemy.hp / enemy.maxHp) * 100)}%`;
      if (!enemy.enraged && enemy.hp > 0 && enemy.hp / enemy.maxHp <= 0.55) {
        triggerBossPhase2(enemy);
      }
    }

    if (enemy.hp <= 0) killEnemy(enemy, atk);
  }

  if (hits > 0) {
    const stopDur = atk.kind === 'skill'
      ? (finalSkillWave ? 0.085 : 0.025)
      : atk.kind === 'heavy'
        ? 0.072
        : atk.tier === 2
          ? 0.05
          : 0.032;
    hitStop = Math.max(hitStop, stopDur);
    if (atk.kind !== 'skill') {
      const energyGain = (atk.tier === 2 ? 7 : atk.kind === 'heavy' ? 8 : 5) * hits;
      player.energy = clamp(player.energy + energyGain, 0, 100);
    }
    addCameraImpulse(Math.min(0.36, (atk.kind === 'heavy' ? 0.18 : 0.1) + hits * 0.03), fwdX, fwdZ);
    recordCombo(hits);
    battleAudio.hit(atk.riposte ? 'riposte' : atk.kind, guardedOnly);
  }
}

function killEnemy(e, atk = null) {
  if (e.dead) return;
  e.dead = true;
  e.death = 0;
  e.windup = 0;
  e.strike = null;
  e.motionToken = (e.motionToken || 0) + 1;
  if (atk && (atk.kind === 'heavy' || atk.kind === 'skill' || atk.tier === 2) && e.kind !== 'boss') {
    e.airVY = Math.max(e.airVY, 4.4);
  }
  kills++;
  $('ko-count').textContent = kills;
  battleAudio.enemyKill(e.kind);
  combatEffects.emitSparks(e.model.position.clone().add(V(0, 1.15, 0)), 0xf2ad6e, e.kind === 'boss' ? 28 : 11);
  combatEffects.emitDust(e.model.position, 0xa98c6c, e.kind === 'boss' ? 18 : 6);
  if (e === lockTarget) lockTarget = null;
  if (e.kind === 'boss') {
    slowMoTimer = 0.55;
    toast('温酒斩飞将 · 威震虎牢！', 2.6);
  }
}

function comboRankLabel(n) {
  if (n >= 50) return '万夫莫敌';
  if (n >= 30) return '威震华夏';
  if (n >= 15) return '勇冠三军';
  if (n >= 6) return '势如破竹';
  return '锋芒初露';
}

function recordCombo(hits) {
  comboChain += hits;
  if (comboChain > maxCombo) maxCombo = comboChain;
  const c = $('combo');
  c.hidden = false;
  $('combo-num').textContent = String(comboChain);
  $('combo-rank').textContent = comboRankLabel(comboChain);
  comboDisplayClock = 2.4;
}

function updateAttacks(dt) {
  const a = player.attack;
  if (!a) return;
  a.t += dt;
  const yaw = player.model.rotation.y;
  const fwdX = -Math.sin(yaw);
  const fwdZ = -Math.cos(yaw);

  // Forward martial step commitment during strike window
  if (a.t > a.activeStart * 0.6 && a.t < a.activeEnd) {
    const thrust = a.kind === 'skill' ? 2.2 : a.kind === 'heavy' ? (a.comboFinisher ? 4.4 : 2.8) : [3.2, 3.6, 4.1][a.tier];
    moveSafe(player.model, fwdX * thrust * dt, fwdZ * thrust * dt, 0.56);
  }

  if (a.kind === 'skill') {
    // Multi-wave Dragon Hurricane Ultimate: pulses at 0.16s, 0.44s, and 0.76s final blast!
    const thresholds = [0.16, 0.44, 0.76];
    if (a.skillPulse < thresholds.length && a.t >= thresholds[a.skillPulse]) {
      const isFinal = a.skillPulse === 2;
      a.hit.clear();
      combatEffects.slash(player.model.position, yaw + a.skillPulse * 1.8, isFinal ? 7.6 : 5.4, TAU, a.skillPulse === 1 ? 'skill2' : 'skill');
      if (isFinal) {
        combatEffects.emitShockwave(player.model.position, 0x8effc6, 8.8, 0.54);
        combatEffects.emitDust(player.model.position, 0xc8aa80, 18, { spread: 6.5, lift: 2.6 });
        battleAudio.shockwave();
      } else {
        battleAudio.swing('light3');
      }
      doAttackDamage(a, isFinal);
      a.skillPulse++;
    }
  } else {
    if (a.t >= a.activeStart && !a.slashed) {
      const slashStyle = a.kind === 'heavy' ? 'heavy' : `light${a.tier + 1}`;
      combatEffects.slash(player.model.position, yaw, a.range * 0.84, a.arc, slashStyle);
      a.slashed = true;
    }
    if (a.kind === 'heavy' && a.t >= a.activeStart + 0.1 && !a.slammed) {
      a.slammed = true;
      const slamPos = player.model.position.clone().add(V(fwdX * 2.2, 0.05, fwdZ * 2.2));
      combatEffects.emitShockwave(slamPos, a.comboFinisher ? 0xffdf88 : 0xe8b268, a.comboFinisher ? 4.2 : 3.0, 0.38);
      combatEffects.emitDust(slamPos, 0xb69772, a.comboFinisher ? 14 : 8, { spread: 3.8, lift: 1.9 });
      if (a.comboFinisher) battleAudio.shockwave();
    }
    if (a.t >= a.activeStart && a.t <= a.activeEnd) {
      doAttackDamage(a, false);
    }
  }

  // Procedural fallback rig motion (only visibly matters when GLB figure isn't mounted)
  const rig = player.model.userData.rig;
  if (rig && rig.visible) {
    const rightArm = rig.userData.rightArm;
    const leftArm = rig.userData.leftArm;
    const swing = smooth(0, a.duration * 0.55, a.t);
    const recover = smooth(a.duration * 0.62, a.duration, a.t);
    if (a.kind === 'skill') {
      rig.rotation.y = Math.min(1, a.t * 1.1) * TAU * 2;
      rightArm.rotation.set(0.2, 0.2, 1.2);
    } else if (a.kind === 'heavy') {
      const slam = smooth(0.22, 0.44, a.t);
      rightArm.rotation.x = (2.1 - slam * 2.4) * (1 - recover);
      rig.rotation.x = (-0.28 * slam) * (1 - recover);
    } else {
      const dir = a.tier === 1 ? -1 : 1;
      rig.rotation.y = dir * Math.sin(swing * Math.PI) * 0.46 * (1 - recover);
      rightArm.rotation.x = 0.24 + 0.85 * Math.sin(swing * Math.PI) * (1 - recover);
      rightArm.rotation.y = dir * (-0.55 + swing * 1.25) * (1 - recover);
      leftArm.rotation.x = 0.45 - 0.35 * Math.sin(swing * Math.PI) * (1 - recover);
    }
  }

  if (a.t >= a.duration) {
    player.attack = null;
    if (rig) {
      rig.rotation.set(0, 0, 0);
      rig.userData.rightArm.rotation.set(0.24, -0.1, 0.22);
      rig.userData.leftArm.rotation.set(0.45, 0.25, 0.18);
    }
    if (player.attackQueue) {
      const k = player.attackQueue;
      player.attackQueue = null;
      launchAttack(k);
    }
  }
}

function doParry() {
  if (phase !== 'playing' || !player || player.parryCD > 0 || player.dodge > 0 || player.hitStun > 0) return;
  if (player.attack && player.attack.kind === 'skill') return;
  player.parry = 0.28;
  player.parryCD = 0.72;
  player.attack = null;
  player.attackQueue = null;
  player.motionToken = (player.motionToken || 0) + 1;
  const assist = findSoftAssistTarget(5.2);
  if (assist) {
    const v = assist.model.position.clone().sub(player.model.position);
    player.model.rotation.y = facingTo(v.x, v.z);
  }
  battleAudio.parryStance();
}

function cycleLock() {
  const available = enemies.filter((e) => !e.dead && e.model.position.distanceToSquared(player.model.position) < 520);
  if (!available.length) {
    lockTarget = null;
    return;
  }
  available.sort((a, b) => {
    if (a.kind === 'boss' && b.kind !== 'boss') return -1;
    if (b.kind === 'boss' && a.kind !== 'boss') return 1;
    return a.model.position.distanceToSquared(player.model.position) - b.model.position.distanceToSquared(player.model.position);
  });
  if (lockTarget && available.length === 1 && available[0] === lockTarget) {
    lockTarget = null;
    toast('解除锁定', 0.7);
    return;
  }
  lockTarget = available[(Math.max(-1, available.indexOf(lockTarget)) + 1) % available.length];
  const label = lockTarget.kind === 'boss' ? '飞将吕布' : lockTarget.kind === 'elite' ? '西凉铁甲精锐' : '西凉前锋';
  toast(`锁定 · ${label}`, 0.8);
}

function doDodge() {
  if (phase !== 'playing' || !player || player.dodge > 0 || player.hitStun > 0) return;
  if (player.attack && player.attack.kind === 'skill') return;
  player.attack = null;
  player.attackQueue = null;
  player.parry = 0;
  // Preserve combo chain window briefly across an agile dodge!
  if (comboStageClock > 0) comboStageClock = Math.max(comboStageClock, 0.85);

  const input = moveInput();
  const dx = Math.cos(cameraYaw) * input.x - Math.sin(cameraYaw) * input.y;
  const dz = -Math.sin(cameraYaw) * input.x - Math.cos(cameraYaw) * input.y;
  player.dodgeDir.set(dx, 0, dz);
  if (player.dodgeDir.lengthSq() < 0.01) {
    player.dodgeDir.set(-Math.sin(player.model.rotation.y), 0, -Math.cos(player.model.rotation.y));
  }
  player.dodgeDir.normalize();
  player.model.rotation.y = facingTo(player.dodgeDir.x, player.dodgeDir.z);
  player.motionToken = (player.motionToken || 0) + 1;
  player.dodge = 0.45;
  player.invuln = 0.52;

  // Check for Perfect Dodge (极限闪避) against an imminent enemy strike!
  const imminent = enemies.some((e) => !e.dead && e.windup > 0 && e.windup < 0.28 && e.strike
    && e.model.position.distanceTo(player.model.position) <= e.strike.reach + 1.1);
  if (imminent) {
    player.energy = clamp(player.energy + 12, 0, 100);
    slowMoTimer = 0.18;
    combatEffects.emitSparks(player.model.position.clone().add(V(0, 1.1, 0)), 0x8ef7c2, 16, { speed: 10 });
    toast('极限闪避 · 行云流水！', 0.85);
    battleAudio.dodge(true);
  } else {
    battleAudio.dodge(false);
  }
  combatEffects.emitDust(player.model.position, 0xc2a47c, 9, { spread: 2.8, lift: 1.2 });
}

function moveInput() {
  let x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
  let y = (keys.has('w') || keys.has('arrowup') ? 1 : 0) - (keys.has('s') || keys.has('arrowdown') ? 1 : 0);
  x += joystick.x;
  y += joystick.y;
  const len = Math.hypot(x, y);
  return len > 1 ? { x: x / len, y: y / len } : { x, y };
}

function updatePlayer(dt) {
  const p = player;
  p.parry = Math.max(0, p.parry - dt);
  p.parryCD = Math.max(0, p.parryCD - dt);
  p.invuln = Math.max(0, p.invuln - dt);
  p.skillCD = Math.max(0, p.skillCD - dt);
  p.hitStun = Math.max(0, p.hitStun - dt);
  p.riposteTimer = Math.max(0, p.riposteTimer - dt);
  comboStageClock = Math.max(0, comboStageClock - dt);

  const input = moveInput();
  const moving = Math.hypot(input.x, input.y) > 0.05;
  const dx = Math.cos(cameraYaw) * input.x - Math.sin(cameraYaw) * input.y;
  const dz = -Math.sin(cameraYaw) * input.x - Math.cos(cameraYaw) * input.y;

  if (lockTarget && !lockTarget.dead && !p.attack && p.dodge <= 0) {
    const v = lockTarget.model.position.clone().sub(p.model.position);
    if (v.lengthSq() < 360) rotateTo(p.model, facingTo(v.x, v.z), dt, 7.5);
    else lockTarget = null;
  }

  const running = keys.has('shift') || Math.hypot(joystick.x, joystick.y) > 0.92;
  if (p.dodge > 0) {
    const dashSpeed = 14.8 * (0.55 + 0.65 * (p.dodge / 0.45));
    moveSafe(p.model, p.dodgeDir.x * dt * dashSpeed, p.dodgeDir.z * dt * dashSpeed, 0.56);
    p.dodge = Math.max(0, p.dodge - dt);
    if (p.model.userData.rig?.visible) {
      p.model.userData.rig.rotation.z = Math.sin((1 - p.dodge / 0.45) * Math.PI) * -0.32;
    }
  } else {
    if (p.model.userData.rig?.visible) p.model.userData.rig.rotation.z = 0;
    const factor = p.attack ? (p.attack.kind === 'skill' ? 0.35 : 0.32) : p.hitStun > 0 || p.parry > 0 ? 0.15 : 1;
    const speed = (running ? 8.4 : 5.85) * factor;
    if (moving) {
      moveSafe(p.model, dx * speed * dt, dz * speed * dt, 0.56);
      if (!p.attack && (!lockTarget || running)) rotateTo(p.model, facingTo(dx, dz), dt, 13.5);
      const prevStep = Math.floor(p.stepPhase / Math.PI);
      p.walk += dt * (running ? 11.2 : 8.4);
      p.stepPhase += dt * (running ? 11.2 : 8.4);
      if (Math.floor(p.stepPhase / Math.PI) !== prevStep && !p.attack) {
        battleAudio.step(running);
        if (running && !low) combatEffects.emitDust(p.model.position, 0xb79b76, 2, { spread: 1.1, lift: 0.6, life: 0.32, endSize: 0.5 });
      }
    } else {
      p.walk += dt * 1.5;
    }
  }

  // Procedural fallback limb motion
  const ud = p.model.userData;
  if (ud.rig?.visible) {
    const legs = ud.legs;
    const walkScale = moving && !p.attack && p.dodge <= 0 ? 1 : 0;
    legs[0].rotation.x = Math.sin(p.walk) * 0.52 * walkScale;
    legs[1].rotation.x = -Math.sin(p.walk) * 0.52 * walkScale;
    if (legs[0].userData?.shin) legs[0].userData.shin.rotation.x = -Math.max(0, -Math.cos(p.walk)) * 0.58 * walkScale;
    if (legs[1].userData?.shin) legs[1].userData.shin.rotation.x = -Math.max(0, Math.cos(p.walk)) * 0.58 * walkScale;
    ud.rig.position.y = moving ? Math.abs(Math.sin(p.walk)) * 0.06 : Math.sin(elapsed * 2) * 0.025;
    if (ud.rig.userData.cape) ud.rig.userData.cape.rotation.x = -0.1 + Math.sin(p.walk * 0.65) * 0.1;
  }

  if (p.attack) updateAttacks(dt);
  p.energy = clamp(p.energy + dt * 2.0, 0, 100);
}

function damagePlayer(amount, attacker, strike = null) {
  if (player.invuln > 0 || phase !== 'playing') return;

  if (canParry(player.parry, player.model.position, player.model.rotation.y, attacker.model.position)) {
    player.parry = 0;
    player.parryCD = 0.22; // Instant reset reward on successful Perfect Parry!
    player.energy = clamp(player.energy + 16, 0, 100);
    player.invuln = 0.42;
    player.riposteTimer = 2.1;
    parriesCount++;

    attacker.stun = attacker.kind === 'boss' ? 1.15 : 1.5;
    attacker.guardBroken = true;
    attacker.windup = 0;
    attacker.strike = null;
    attacker.attackCD = 1.75;
    attacker.motionToken = (attacker.motionToken || 0) + 1;
    if (attacker.kind === 'boss') applyBossPostureEvent(attacker, 'parry');

    const clashPos = player.model.position.clone().lerp(attacker.model.position, 0.42).add(V(0, 1.4, 0));
    combatEffects.emitSparks(clashPos, 0xfff2a6, 32, { speed: 16, lift: 5.5 });
    combatEffects.emitShockwave(clashPos, 0x96f7c4, 3.2, 0.34, { yaw: player.model.rotation.y });
    addCameraImpulse(0.25);
    hitStop = 0.082;
    parryFlashTimer = 0.16;
    $('parry-flash').classList.add('active');
    battleAudio.parrySuccess();
    toast('完美格挡 · 破招蓄势！', 0.95);
    return;
  }

  void strike;
  player.hp = Math.max(0, player.hp - amount);
  player.motionToken = (player.motionToken || 0) + 1;
  player.invuln = 0.85;
  player.hitStun = 0.24;
  player.attack = null;
  player.attackQueue = null;
  comboChain = 0;
  $('combo').hidden = true;

  addCameraImpulse(0.42);
  flashTimer = 0.2;
  $('hit-flash').classList.add('active');
  battleAudio.playerHurt();

  const away = player.model.position.clone().sub(attacker.model.position).setY(0);
  if (away.lengthSq() > 0.001) away.normalize();
  else away.set(0, 0, 1);
  moveSafe(player.model, away.x * 1.35, away.z * 1.35, 0.56);
  combatEffects.emitSparks(player.model.position.clone().add(V(0, 1.3, 0)), 0xf2b47e, 10);
  if (player.hp <= 0) finish(false);
}

function updateEnemies(dt) {
  const target = player.model.position;
  // Sort active enemies by distance to player so vanguard/flanking slots assign naturally
  const active = enemies.filter((e) => !e.dead);
  active.sort((a, b) => a.model.position.distanceToSquared(target) - b.model.position.distanceToSquared(target));
  const slotMap = new Map();
  active.forEach((e, idx) => slotMap.set(e, idx));

  for (const e of enemies) {
    const ud = e.model.userData;

    // Vertical knock-up & gravity bounce (击飞物理)
    if (e.airY > 0 || e.airVY > 0) {
      e.airVY -= 19.5 * dt;
      e.airY += e.airVY * dt;
      if (e.airY <= 0) {
        e.airY = 0;
        if (e.airVY < -3.5) {
          combatEffects.emitDust(e.model.position, 0xa88b6b, 6, { spread: 2.2, lift: 1.0 });
        }
        e.airVY = 0;
      }
    }
    e.model.position.y = e.airY;

    if (e.dead) {
      e.death += dt;
      moveSafe(e.model, e.knock.x * dt, e.knock.z * dt, e.kind === 'boss' ? 0.85 : 0.5);
      e.knock.multiplyScalar(Math.exp(-dt * 7));
      if (ud.rig?.visible) {
        ud.rig.rotation.z = lerp(ud.rig.rotation.z, 1.48, Math.min(1, dt * 4.5));
        ud.rig.position.y = lerp(ud.rig.position.y, -0.45, Math.min(1, dt * 4.5));
      }
      if (e.death > 1.85 && e.airY <= 0.01) {
        e.model.position.y -= dt * 0.45;
      }
      if (e.death > 2.35) {
        characterAssets.detach(e.model);
        scene.remove(e.model);
        disposeDetailedWarrior(e.model);
        e.remove = true;
      }
      continue;
    }

    e.stun = Math.max(0, e.stun - dt);
    e.vulnerable = Math.max(0, e.vulnerable - dt);
    e.roaring = Math.max(0, e.roaring - dt);
    e.hitFlash = Math.max(0, e.hitFlash - dt);
    e.attackCD = Math.max(0, e.attackCD - dt);
    if (e.kind === 'boss' && e.vulnerable <= 0 && e.posture > 0) {
      e.posture = Math.max(0, e.posture - dt * 3.2);
    }

    const delta = target.clone().sub(e.model.position);
    const dist = Math.max(0.01, Math.hypot(delta.x, delta.z));
    e.walking = false;

    if (e.roaring > 0) {
      rotateTo(e.model, facingTo(delta.x, delta.z), dt, 5);
    } else if (e.stun > 0) {
      moveSafe(e.model, e.knock.x * dt, e.knock.z * dt, e.kind === 'boss' ? 0.85 : 0.5);
      e.knock.multiplyScalar(Math.exp(-dt * 8.5));
    } else if (e.windup > 0 && e.strike) {
      e.windup -= dt;
      const st = e.strike;
      // Track player mildly only during early windup so directional attacks can still be side-dodged!
      const prog = 1 - e.windup / Math.max(0.15, e.windupTotal || st.windup);
      if (prog < 0.45 && st.type !== 'leap') {
        rotateTo(e.model, facingTo(delta.x, delta.z), dt, e.kind === 'boss' ? 4.2 : 5.5);
      }

      // Leap trajectory for Lu Bu's 天崩跃斩
      if (st.type === 'leap' && e.leapStart && e.leapGoal) {
        const lp = clamp(prog, 0, 1);
        const nx = lerp(e.leapStart.x, e.leapGoal.x, lp);
        const nz = lerp(e.leapStart.z, e.leapGoal.z, lp);
        moveSafe(e.model, nx - e.model.position.x, nz - e.model.position.z, 0.85);
        e.model.position.y = Math.sin(lp * Math.PI) * 2.6;
      }

      // Emit lethal glint at exact weapon-tip socket midway through windup!
      if (!e.glinted && e.windup <= 0.26) {
        e.glinted = true;
        if (characterAssets.getWeaponSocket(e.model, tmpTip)) {
          combatEffects.emitGlint(tmpTip, e.kind === 'boss' ? 0xff4d28 : 0xffb35c, e.kind === 'boss' ? 0.95 : 0.55);
        } else {
          combatEffects.emitGlint(e.model.position.clone().add(V(0, 1.85, 0)), 0xff8844, 0.6);
        }
      }

      if (ud.rig?.visible) {
        ud.rig.userData.rightArm.rotation.x = 1.35 + Math.sin(elapsed * 12) * 0.15;
      }

      if (e.windup <= 0) {
        e.model.position.y = 0;
        if (ud.rig?.visible) ud.rig.userData.rightArm.rotation.x = 0.24;

        // Short forward strike lunge on melee execution
        if (st.lunge && st.type !== 'leap' && st.type !== 'shockwave') {
          const lx = -Math.sin(e.model.rotation.y) * st.lunge * 0.45;
          const lz = -Math.cos(e.model.rotation.y) * st.lunge * 0.45;
          moveSafe(e.model, lx, lz, e.kind === 'boss' ? 0.85 : 0.5);
        }

        e.strike = null;
        e.lastStrikeType = st.type;
        e.attackCD = st.recovery;

        if (e.kind === 'boss' || e.kind === 'elite') {
          if (st.type === 'shockwave' || st.type === 'leap') {
            combatEffects.emitShockwave(e.model.position, 0xff4a24, st.reach, 0.48);
            combatEffects.emitDust(e.model.position, 0xb08d6c, 18, { spread: 5.5, lift: 2.4 });
            combatEffects.emitSparks(e.model.position.clone().add(V(0, 0.25, 0)), 0xff7638, 30, { speed: 15 });
            battleAudio.shockwave();
            addCameraImpulse(0.35);
          } else {
            combatEffects.slash(e.model.position, e.model.rotation.y, st.reach * 0.82, st.arc, 'boss_cleave');
            battleAudio.swing(st.type === 'cleave' ? 'heavy' : 'light2');
          }
        } else {
          battleAudio.swing('light1');
        }

        if (hitInStrike(st, e.model.position, target, e.model.rotation.y)) {
          damagePlayer(st.damage, e, st);
        }

        // Lu Bu Phase-2 signature 2-hit chain: 鬼神横扫 -> 飞将突刺!
        if (e.kind === 'boss' && st.chainFollowup && e.stun <= 0 && !e.dead && dist < 5.6) {
          const follow = chooseEnemyStrike('boss', e.hp / e.maxHp, () => 0.9, { distance: dist, isChain: true });
          e.strike = follow;
          e.windup = e.windupTotal = 0.44;
          e.glinted = false;
          e.motionToken++;
        }
      }
    } else {
      rotateTo(e.model, facingTo(delta.x, delta.z), dt, e.kind === 'boss' ? 5.8 : 7.8);
      const triggerRange = e.kind === 'boss' ? 7.8 : e.reach + 0.35;
      if (dist < triggerRange && e.attackCD <= 0 && (e.kind === 'boss' || dist < e.reach + 0.45)) {
        const nearbyAttacking = enemies.filter(
          (o) => o !== e && !o.dead && o.windup > 0 && o.model.position.distanceToSquared(target) < 110,
        ).length;
        if (canEnemyEngage(nearbyAttacking, e.kind)) {
          const st = chooseEnemyStrike(e.kind, e.hp / e.maxHp, rand, {
            distance: dist,
            lastType: e.lastStrikeType,
            allowVariety: true,
          });
          // Only pick non-leap for boss if within melee reach
          if (e.kind === 'boss' && st.type !== 'leap' && dist > 5.3) {
            // Close gap first
          } else {
            e.strike = st;
            e.windup = e.windupTotal = st.windup;
            e.glinted = false;
            e.guardBroken = false;
            e.motionToken++;
            if (st.type === 'leap') {
              e.leapStart = e.model.position.clone();
              const lead = target.clone().sub(e.model.position);
              if (lead.length() > 9.5) lead.setLength(9.5);
              e.leapGoal = e.model.position.clone().add(lead);
              e.leapGoal.x = clamp(e.leapGoal.x, -31, 31);
              e.leapGoal.z = clamp(e.leapGoal.z, -53, 53);
            }
            if (e.kind === 'boss') {
              battleAudio.bossTelegraph(st.type);
              if (st.type === 'shockwave') toast('吕布蓄势 · 方天裂地！', 1.1);
              else if (st.type === 'leap') toast('吕布腾空 · 天崩跃斩！', 1.0);
            }
          }
        }
      }

      if (!e.strike) {
        const slotIdx = slotMap.get(e) ?? 0;
        const move = computeSurroundMove(e, slotIdx, active.length, target, elapsed);
        if (dist > move.desiredDist || move.flanking) {
          let vx = move.vx;
          let vz = move.vz;
          for (const other of active) {
            if (other === e) continue;
            const ox = e.model.position.x - other.model.position.x;
            const oz = e.model.position.z - other.model.position.z;
            const d2 = ox * ox + oz * oz;
            if (d2 < 3.4 && d2 > 0.01) {
              const f = (3.4 - d2) * 0.36;
              vx += ox * f;
              vz += oz * f;
            }
          }
          const l = Math.hypot(vx, vz) || 1;
          const moveSpeed = e.speed * (move.flanking && dist < 5.2 ? 0.68 : 1) * (e.enraged ? 1.14 : 1);
          e.walking = true;
          moveSafe(e.model, (vx / l) * moveSpeed * dt, (vz / l) * moveSpeed * dt, e.kind === 'boss' ? 0.85 : 0.5);
          e.walk += dt * 8.2;
        }
      }
    }

    if (ud.rig?.visible) {
      if (e.stun <= 0) {
        const stride = e.walking ? 1 : 0;
        ud.legs[0].rotation.x = Math.sin(e.walk) * 0.42 * stride;
        ud.legs[1].rotation.x = -Math.sin(e.walk) * 0.42 * stride;
      }
      ud.rig.position.y = Math.sin(e.walk * 2) * 0.03;
      ud.rig.scale.setScalar(e.hitFlash > 0 ? 1 + e.hitFlash * 0.55 : 1);
    }
  }
  enemies = enemies.filter((e) => !e.remove);
}

function updateCharacterMotion(dt) {
  if (!characterAssets || !player) return;
  const p = player;
  const input = moveInput();
  const moving = Math.hypot(input.x, input.y) > 0.08;
  const running = keys.has('shift') || Math.hypot(joystick.x, joystick.y) > 0.92;

  const playerState = p.hitStun > 0
    ? 'hit'
    : p.dodge > 0
      ? 'dodge'
      : p.parry > 0
        ? 'parry'
        : p.attack
          ? p.attack.clipState
          : moving
            ? (running ? 'run' : 'walk')
            : 'idle';

  characterAssets.setState(p.model, playerState, p.motionToken || 0, p.attack?.duration || 0);
  characterAssets.setVisualState(p.model, {
    hitFlash: flashTimer > 0.06 ? flashTimer : 0,
    parryGlow: p.parry > 0 || p.riposteTimer > 0,
    enraged: false,
  });

  for (const e of enemies) {
    const motion = e.dead
      ? 'death'
      : e.roaring > 0
        ? 'roar'
        : e.stun > 0
          ? 'hit'
          : e.windup > 0
            ? (e.strike?.clip || 'attack')
            : e.walking
              ? (e.kind === 'boss' && e.enraged ? 'run' : 'walk')
              : 'idle';
    const dur = e.roaring > 0
      ? 0.95
      : e.windup > 0
        ? Math.max(0.35, (e.windupTotal || e.strike?.windup || 0.65) * 1.18)
        : 0;
    characterAssets.setState(e.model, motion, e.motionToken || e.id, dur);
    characterAssets.setVisualState(e.model, {
      hitFlash: e.hitFlash,
      enraged: Boolean(e.enraged),
      parryGlow: false,
    });
  }
  characterAssets.update(dt);
}

function updateWave(dt) {
  const cap = maxEnemiesFor(quality);
  if (pending > 0) {
    spawnClock -= dt;
    const active = enemies.filter((e) => !e.dead).length;
    if (spawnClock <= 0 && active < cap) {
      const cfg = waveData(wave);
      const idx = cfg.count - pending;
      const spawnElite = cfg.elite > 0 && idx > 0 && idx % Math.max(2, Math.floor(cfg.count / cfg.elite)) === 0;
      spawnEnemy(spawnElite ? 'elite' : 'soldier');
      pending--;
      spawnClock = pick(0.5, 1.25);
    }
  }
  if (wave === 3 && !bossSpawned && (elapsed - waveStarted > 6.5 || pending <= 12)) {
    spawnEnemy('boss');
    bossSpawned = true;
  }
  if (pending === 0 && !enemies.some((e) => !e.dead) && (wave < 3 || bossSpawned)) {
    if (wave < 3) beginWave(wave + 1);
    else finish(true);
  }
}

function updateEffects(dt) {
  combatEffects.update(dt, camera);
  updateCombatIndicators();

  for (const f of fires) {
    const w = elapsed * 6.4 + f.offset;
    f.flame.scale.y = 0.9 + Math.sin(w) * 0.12;
    f.flame.rotation.y = w * 0.48;
    f.inside.scale.y = 0.92 + Math.sin(w * 1.35) * 0.14;
    f.inside.rotation.y = f.flame.rotation.y;
    f.inside.material.opacity = 0.58 + Math.sin(w * 1.4) * 0.14;
    if (f.smoke) {
      f.smoke.position.y = f.baseY + Math.sin(w * 0.32) * 0.1;
      f.smoke.material.opacity = 0.11 + Math.sin(w * 0.5) * 0.03;
      f.smoke.rotation.y = w * 0.2;
    }
    f.light.intensity = (low ? 3.2 : 7.5) * (0.82 + Math.sin(w) * 0.18);
  }

  for (const s of beaconSmokes) {
    const t = elapsed * 0.7 + s.phase;
    s.mesh.position.x = s.baseX + Math.sin(t) * 1.1;
    s.mesh.rotation.z = t * 0.25;
    if (camera) s.mesh.quaternion.copy(camera.quaternion);
  }

  if (emberPoints && emberPoints.visible && !reduceMotion) {
    const pos = emberPoints.geometry.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const bx = emberBase[i * 4];
      const by = emberBase[i * 4 + 1];
      const bz = emberBase[i * 4 + 2];
      const isEmber = emberBase[i * 4 + 3] > 0.5;
      if (isEmber) {
        const y = ((by + elapsed * 1.15) % 6.8) + 0.15;
        pos.setXYZ(i, bx + Math.sin(elapsed * 1.8 + i) * 0.85, y, bz + Math.cos(elapsed * 1.3 + i) * 0.85);
      } else {
        pos.setXYZ(i, bx + Math.sin(elapsed * 0.7 + i) * 1.4, by + Math.sin(elapsed + i) * 0.2, bz);
      }
    }
    pos.needsUpdate = true;
  }

  if (!reduceMotion) {
    for (const flag of banners) {
      const pos = flag.geometry.attributes.position;
      const base = flag.userData.base;
      for (let i = 0; i < pos.count; i++) {
        const x = base[i * 3];
        const y = base[i * 3 + 1];
        pos.setZ(i, Math.sin(elapsed * 2.8 + x * 2.1 + y * 1.2) * 0.21 * (1 + Math.abs(x) * 0.38));
      }
      pos.needsUpdate = true;
      flag.geometry.computeVertexNormals();
    }
  }

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) $('toast').classList.remove('show');
  }
  if (flashTimer > 0) {
    flashTimer -= dt;
    if (flashTimer <= 0) $('hit-flash').classList.remove('active');
  }
  if (parryFlashTimer > 0) {
    parryFlashTimer -= dt;
    if (parryFlashTimer <= 0) $('parry-flash').classList.remove('active');
  }
  if (comboDisplayClock > 0) {
    comboDisplayClock -= dt;
    if (comboDisplayClock <= 0) {
      $('combo').hidden = true;
      comboChain = 0;
    }
  }
}

// ---------------------------------------------------------------------------
// Third-Person Action Camera (Dual-Combatant Lock Framing & Smooth Avoidance)
// ---------------------------------------------------------------------------
function updateCamera(dt) {
  if (!player) return;
  const focus = player.model.position;
  let desiredLookX = focus.x;
  let desiredLookY = 2.02;
  let desiredLookZ = focus.z;
  let dynamicDistBonus = 0;

  if (player.attack?.kind === 'skill') dynamicDistBonus += 1.25;
  else if (player.attack?.kind === 'heavy') dynamicDistBonus += 0.4;

  if (lockTarget && !lockTarget.dead) {
    const dir = lockTarget.model.position.clone().sub(focus);
    const d2 = dir.lengthSq();
    if (d2 < 480) {
      const desiredYaw = Math.atan2(-dir.x, -dir.z) + 0.12; // subtle over-shoulder offset so Guan Yu never occludes Lu Bu!
      cameraYaw += normalizeAngle(desiredYaw - cameraYaw) * Math.min(1, dt * 3.4);
      const bias = Math.min(1.65, Math.sqrt(d2) * 0.24);
      dir.normalize();
      desiredLookX += dir.x * bias;
      desiredLookZ += dir.z * bias;
      if (lockTarget.kind === 'boss') {
        desiredLookY = 2.18;
        dynamicDistBonus += 0.65;
      }
    } else {
      lockTarget = null;
    }
  }

  const lookFactor = 1 - Math.exp(-dt * 12);
  lookX = lerp(lookX, desiredLookX, lookFactor);
  lookY = lerp(lookY, desiredLookY, lookFactor);
  lookZ = lerp(lookZ, desiredLookZ, lookFactor);

  const wantDist = cameraDistance + dynamicDistBonus;
  const ca = Math.cos(cameraPitch);
  const sa = Math.sin(cameraPitch);
  const origin = V(focus.x, 2.05, focus.z);
  const desired = V(
    focus.x + Math.sin(cameraYaw) * wantDist * ca,
    1.12 + wantDist * 0.06 + wantDist * sa,
    focus.z + Math.cos(cameraYaw) * wantDist * ca,
  );
  const safeEnd = resolveCameraTarget(origin, desired, blocked, { groundHeightAt });
  const safeDist = origin.distanceTo(safeEnd);
  liveCamDist = stepCameraDistance(liveCamDist, safeDist, wantDist, dt);

  const dirFromOrigin = desired.clone().sub(origin);
  if (dirFromOrigin.lengthSq() > 1e-5) dirFromOrigin.normalize();
  const finalTarget = origin.clone().addScaledVector(dirFromOrigin, liveCamDist);
  const floorY = groundHeightAt(finalTarget.x, finalTarget.z) + 0.65;
  if (finalTarget.y < floorY) finalTarget.y = floorY;

  const posFactor = 1 - Math.exp(-dt * 11);
  cameraX = lerp(cameraX, finalTarget.x, posFactor);
  cameraY = lerp(cameraY, finalTarget.y, posFactor);
  cameraZ = lerp(cameraZ, finalTarget.z, posFactor);

  // Damped multi-frequency trauma + directional hit punch (smooth, weighty impact instead of white-noise jitter)
  let sx = 0, sy = 0, sz = 0;
  if (shake > 0.002 && !reduceMotion) {
    const t = performance.now() * 0.045;
    const trauma = shake * shake * 1.45;
    sx = Math.sin(t * 1.7) * trauma + shakeDirX * shake * 0.28;
    sy = Math.cos(t * 2.3) * trauma * 0.65;
    sz = Math.cos(t * 1.4) * trauma + shakeDirZ * shake * 0.28;
  }
  camera.position.set(cameraX + sx, cameraY + sy, cameraZ + sz);
  camera.lookAt(lookX, lookY, lookZ);
  shake = Math.max(0, shake - dt * 1.65);
}

// ---------------------------------------------------------------------------
// HUD, Radar & Settlement Screen
// ---------------------------------------------------------------------------
function formatTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function refreshHud() {
  if (!player) return;
  const hpPct = clamp(player.hp, 0, 100);
  hpTrailPct = hpPct > hpTrailPct ? hpPct : lerp(hpTrailPct, hpPct, 0.24);
  $('hp-fill').style.width = `${hpPct}%`;
  $('hp-trail').style.width = `${hpTrailPct}%`;
  $('hp-text').textContent = `${Math.ceil(player.hp)} / 100`;

  const enPct = clamp(player.energy, 0, 100);
  const musouReady = player.skillCD <= 0 && enPct >= 50;
  $('energy-fill').style.width = `${enPct}%`;
  $('energy-text').textContent = musouReady ? '无双就绪 (Q)' : `无双 ${Math.floor(enPct)}%`;
  $('energy-meter').classList.toggle('ready', musouReady);
  $('hero-emblem').classList.toggle('musou-ready', musouReady);
  $('skill-tile').classList.toggle('ready', musouReady);
  $('skill-state').textContent = player.skillCD > 0 ? `${player.skillCD.toFixed(1)}s` : enPct < 50 ? '蓄势中' : '就绪';
  $('parry-state').textContent = player.parryCD > 0 ? `${player.parryCD.toFixed(1)}s` : '就绪';
  $('hero-buff').hidden = player.riposteTimer <= 0;

  const lockEl = $('lock-pill');
  if (lockTarget && !lockTarget.dead) {
    lockEl.hidden = false;
    $('lock-name').textContent = lockTarget.kind === 'boss' ? '飞将 · 吕布' : lockTarget.kind === 'elite' ? '西凉铁甲精锐' : '西凉军前锋';
  } else {
    lockEl.hidden = true;
  }

  const boss = enemies.find((e) => e.kind === 'boss' && !e.dead);
  if (boss) {
    const bPct = clamp((boss.hp / boss.maxHp) * 100, 0, 100);
    bossTrailPct = bPct > bossTrailPct ? bPct : lerp(bossTrailPct, bPct, 0.22);
    $('boss-fill').style.width = `${bPct}%`;
    $('boss-trail').style.width = `${bossTrailPct}%`;
    $('boss-posture-fill').style.width = `${clamp((boss.posture / boss.maxPosture) * 100, 0, 100)}%`;
    $('boss-state').textContent = boss.vulnerable > 0 ? '破势硬直！' : boss.enraged ? '鬼神狂戟' : '方天画戟';
  }

  if (phase === 'playing') drawRadar();

  const threatening = enemies.find((e) => e.kind === 'boss' && !e.dead && e.windup > 0 && e.strike);
  const tip = $('battle-tip');
  if (tip) {
    tip.hidden = !threatening;
    if (threatening) {
      const hint = threatening.strike.type === 'shockwave'
        ? '贴身或闪出红圈 (Space)'
        : threatening.strike.type === 'leap'
          ? '闪离落点后反击 (Space)'
          : '完美格挡 (F) / 闪避 (Space)';
      tip.textContent = `⚠ ${threatening.strike.label} · ${hint}`;
    }
  }
}

function drawRadar() {
  const c = $('radar');
  const g = c.getContext('2d');
  const w = c.width;
  const h = c.height;
  const r = w / 2 - 10;
  g.clearRect(0, 0, w, h);
  g.save();
  g.translate(w / 2, h / 2);
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.clip();

  g.strokeStyle = 'rgba(218,187,136,0.22)';
  g.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    g.beginPath();
    g.arc(0, 0, (i * r) / 3, 0, TAU);
    g.stroke();
  }
  g.beginPath();
  g.moveTo(-r, 0);
  g.lineTo(r, 0);
  g.moveTo(0, -r);
  g.lineTo(0, r);
  g.stroke();

  g.rotate(-cameraYaw);
  const scale = 2.5;
  for (const e of enemies) {
    if (e.dead) continue;
    const x = (e.model.position.x - player.model.position.x) * scale;
    const y = (e.model.position.z - player.model.position.z) * scale;
    if (x * x + y * y > r * r) continue;
    g.fillStyle = e.kind === 'boss' ? '#ffd37a' : e.kind === 'elite' ? '#ef8450' : '#c64e38';
    g.beginPath();
    g.arc(x, y, e.kind === 'boss' ? 5.5 : e.kind === 'elite' ? 3.5 : 2.5, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#8ef5c0';
  g.beginPath();
  g.moveTo(0, -8);
  g.lineTo(-5, 6);
  g.lineTo(5, 6);
  g.fill();
  g.restore();
}

function toast(t, dur = 1.6) {
  $('toast').textContent = t;
  $('toast').classList.add('show');
  toastTimer = dur;
}

function evaluateBattleRank(won) {
  if (!won) return '败绩 · 重整旗鼓';
  const score = kills * 2 + maxCombo * 3 + parriesCount * 18 + player.hp * 0.6 - battleDuration * 0.35;
  if (score >= 170) return '神品 · 威震华夏';
  if (score >= 120) return '上品 · 勇冠三军';
  return '中品 · 虎牢破阵';
}

function finish(won) {
  if (phase !== 'playing') return;
  phase = 'end';
  battleAudio.finishFanfare(won);
  $('end-eyebrow').textContent = won ? 'VICTORY · 虎牢凯旋' : 'DEFEAT · 再整旗鼓';
  $('end-rank').textContent = evaluateBattleRank(won);
  $('end-title').textContent = won ? '威震虎牢' : '壮志未酬';
  $('end-copy').textContent = won
    ? '青龙偃月寒光凛冽，西凉铁骑与飞将吕布皆败于关前。'
    : '沙场胜败兵家常事，重整甲胄再战虎牢雄关。';
  $('end-ko').textContent = String(kills);
  $('end-combo').textContent = String(maxCombo);
  $('end-parry').textContent = String(parriesCount);
  $('end-time').textContent = formatTime(battleDuration);
  $('end-screen').hidden = false;
  $('mobile-controls').hidden = true;
}

function pause() {
  if (phase === 'playing') {
    phase = 'paused';
    battleAudio.setAmbience(false);
    $('pause-screen').hidden = false;
    $('mobile-controls').hidden = true;
    keys.clear();
  } else if (phase === 'paused') {
    phase = 'playing';
    battleAudio.setAmbience(true);
    $('pause-screen').hidden = true;
    $('mobile-controls').hidden = !mobile;
    clock.getDelta();
  }
}

// ---------------------------------------------------------------------------
// Input Bindings (Desktop Keyboard/Mouse + Mobile Virtual Joystick & Touch Pad)
// ---------------------------------------------------------------------------
function attachInputs() {
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if ([' ', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(k)) e.preventDefault();
    if (k === 'escape') {
      if (phase === 'playing' || phase === 'paused') pause();
      return;
    }
    if (phase !== 'playing' || e.repeat) return;
    if (k === 'f') doParry();
    if (k === 'tab') {
      e.preventDefault();
      cycleLock();
    }
    if (k === 'j') requestAttack('light');
    if (k === 'k') requestAttack('heavy');
    if (k === 'q') requestAttack('skill');
    if (k === ' ') doDodge();
  });
  window.addEventListener('keydown', (e) => keys.add(e.key.toLowerCase()));
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => {
    keys.clear();
    if (phase === 'playing') pause();
  });

  const canvas = $('battle');
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  canvas.addEventListener('pointerdown', (e) => {
    if (phase !== 'playing') return;
    e.preventDefault();
    pointer = { down: true, x: e.clientX, y: e.clientY, moved: 0, id: e.pointerId };
    canvas.setPointerCapture?.(e.pointerId);
    if (e.button === 2) requestAttack('heavy');
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!pointer.down || e.pointerId !== pointer.id || phase !== 'playing') return;
    const dx = e.clientX - pointer.x;
    const dy = e.clientY - pointer.y;
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    pointer.moved += Math.abs(dx) + Math.abs(dy);
    cameraYaw += dx * 0.0048;
    cameraPitch = clamp(cameraPitch + dy * 0.0032, -0.1, 0.78);
  });
  canvas.addEventListener('pointerup', (e) => {
    if (phase !== 'playing') return;
    if (pointer.down && e.pointerId === pointer.id && pointer.moved < 12 && e.button === 0 && !mobile) {
      requestAttack('light');
    }
    if (e.pointerId === pointer.id) pointer.down = false;
  });
  canvas.addEventListener('pointercancel', () => {
    pointer.down = false;
  });
  canvas.addEventListener('wheel', (e) => {
    if (phase !== 'playing') return;
    e.preventDefault();
    cameraDistance = clamp(cameraDistance + Math.sign(e.deltaY) * 0.65, 5.6, 14.5);
  }, { passive: false });

  const joy = $('joystick');
  const stick = $('stick');
  const moveJoy = (e) => {
    const rect = joy.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = e.clientX - cx;
    const dy = e.clientY - cy;
    const r = Math.min(43, Math.hypot(dx, dy));
    const a = Math.atan2(dy, dx);
    joystick.x = (Math.cos(a) * r) / 43;
    joystick.y = (-Math.sin(a) * r) / 43;
    stick.style.transform = `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px)`;
  };
  joy.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    joy.setPointerCapture?.(e.pointerId);
    joystick.id = e.pointerId;
    moveJoy(e);
  });
  joy.addEventListener('pointermove', (e) => {
    if (e.pointerId === joystick.id) moveJoy(e);
  });
  const stopJoy = (e) => {
    if (e.pointerId !== joystick.id) return;
    joystick.id = -1;
    joystick.x = joystick.y = 0;
    stick.style.transform = 'translate(0,0)';
  };
  joy.addEventListener('pointerup', stopJoy);
  joy.addEventListener('pointercancel', stopJoy);

  for (const [id, action] of [
    ['touch-attack', () => requestAttack('light')],
    ['touch-heavy', () => requestAttack('heavy')],
    ['touch-skill', () => requestAttack('skill')],
    ['touch-dodge', doDodge],
    ['touch-parry', doParry],
    ['touch-lock', cycleLock],
  ]) {
    $(id)?.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      action();
    });
  }

  $('start-btn').addEventListener('click', () => {
    battleAudio.unlock();
    resetGame();
  });
  $('restart-btn').addEventListener('click', resetGame);
  $('restart-pause').addEventListener('click', resetGame);
  $('resume-btn').addEventListener('click', pause);
  $('pause-btn').addEventListener('click', pause);
  $('quality-btn').addEventListener('click', cycleQuality);
  $('pause-quality-btn').addEventListener('click', cycleQuality);
  $('sound-btn').addEventListener('click', () => {
    const muted = battleAudio.setMuted(!battleAudio.isMuted());
    $('sound-btn').textContent = muted ? '✕' : '♪';
    if (!muted && phase === 'playing') battleAudio.setAmbience(true);
  });
}

// ---------------------------------------------------------------------------
// Main Simulation & Render Loop
// ---------------------------------------------------------------------------
function animate() {
  requestAnimationFrame(animate);
  const rawDt = Math.min(clock.getDelta(), 0.048);
  let simDt = phase === 'playing' && hitStop > 0 ? 0 : rawDt;
  hitStop = Math.max(0, hitStop - rawDt);
  if (slowMoTimer > 0) {
    slowMoTimer = Math.max(0, slowMoTimer - rawDt);
    simDt *= 0.42;
  }

  if (phase === 'playing') {
    elapsed += simDt;
    battleDuration += rawDt;
    updatePlayer(simDt);
    updateEnemies(simDt);
    updateWave(simDt);
    updateCharacterMotion(simDt);
    updateEffects(simDt);
    updateCamera(rawDt);
    hudClock += rawDt;
    if (hudClock >= 0.08) {
      refreshHud();
      hudClock = 0;
    }
  } else if (player) {
    if (phase === 'boot') {
      characterAssets.setState(player.model, 'idle', 0, 0);
      characterAssets.update(rawDt);
      cameraYaw = Math.sin(performance.now() * 0.00025) * 0.16;
    }
    updateCamera(rawDt);
    for (const f of fires) f.flame.rotation.y += rawDt * 0.45;
  }

  if (renderer) renderer.render(scene, camera);
}

try {
  battleAudio = createBattleAudio();
  setupRenderer();
  combatEffects = createCombatEffects(THREE, scene, { low, quality, random: rand });
  characterAssets = createCharacterAssets(THREE, { low, castShadows: !low });
  makeGround();
  makeWall();
  makeCamp();
  enhanceBattlefield(THREE, scene, materials, quality, rand);
  createPlayer();
  createCombatIndicators();
  attachInputs();

  characterAssets.prepare().then(({ loaded }) => {
    if (loaded) {
      console.info('Hulao: loaded rigged Three Kingdoms GLB character types:', loaded);
      if (phase === 'boot') $('boot-status').textContent = `骨骼武将已披挂 (${loaded}/4) · 点击执刀出阵`;
    }
  });

  phase = 'boot';
  updateCamera(1);
  $('boot-status').textContent = '战场已集结 · 点击执刀出阵';
  animate();

  window.__HULAO_READY__ = true;
  window.__HULAO_STATE__ = () => {
    const boss = enemies.find((e) => e.kind === 'boss' && !e.dead);
    return {
      phase,
      quality,
      wave,
      kills,
      maxCombo,
      parries: parriesCount,
      enemies: enemies.filter((e) => !e.dead).length,
      hp: player.hp,
      energy: player.energy,
      riposte: player.riposteTimer > 0,
      locked: lockTarget?.kind || null,
      parryReady: player.parryCD <= 0,
      bossHp: boss ? boss.hp : null,
      bossEnraged: boss ? boss.enraged : false,
      bossPosture: boss ? boss.posture : 0,
      drawCalls: renderer?.info?.render?.calls ?? 0,
      triangles: renderer?.info?.render?.triangles ?? 0,
      geometries: renderer?.info?.memory?.geometries ?? 0,
      textures: renderer?.info?.memory?.textures ?? 0,
      characterAssets: characterAssets.getStats(),
    };
  };
} catch (err) {
  console.error('Hulao Gate initialization failed', err);
  $('error-message').textContent = err.message || String(err);
  $('error-screen').hidden = false;
  $('boot-status').textContent = '无法初始化 WebGL';
}
