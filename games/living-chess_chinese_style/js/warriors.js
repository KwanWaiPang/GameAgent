// Realistic Sculpted & Rigged Ancient Chinese Military 3D Chess Warriors
// Loads 12 bespoke glTF 2.0 (.glb) skinned models (6 White Jade-Gold Imperial + 6 Black Obsidian-Crimson Legion)
// with shared high-resolution PBR texture maps, AnimationMixer skeletal blending, exact WeaponTip socket tracking,
// smooth real-time Qin-style terracotta petrification, and studio-lit offscreen 3D UI portrait rendering.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";

const PIECE_TYPES = ["p", "n", "b", "r", "q", "k"];
const COLORS = ["w", "b"];

// Material recipes binding shared external PBR maps (albedo + metallicRoughness + normal)
const TEXTURED_MATS = {
  face_m_w: { clamp: true, normalScale: 0.7, envI: 0.75, physical: false },
  face_f_w: { clamp: true, normalScale: 0.6, envI: 0.8, physical: false },
  face_m_b: { clamp: true, normalScale: 0.75, envI: 0.75, physical: false },
  face_f_b: { clamp: true, normalScale: 0.65, envI: 0.8, physical: false },
  armor_w: { clamp: false, normalScale: 1.25, envI: 1.45, physical: true, clearcoat: 0.38, clearcoatRoughness: 0.22 },
  armor_b: { clamp: false, normalScale: 1.35, envI: 1.55, physical: true, clearcoat: 0.42, clearcoatRoughness: 0.2 },
  ivory_plate: { clamp: false, normalScale: 0.85, envI: 1.35, physical: true, clearcoat: 0.55, clearcoatRoughness: 0.16 },
  obsidian_plate: { clamp: false, normalScale: 0.95, envI: 1.65, physical: true, clearcoat: 0.62, clearcoatRoughness: 0.15 },
  gold_w: { clamp: false, normalScale: 1.1, envI: 1.75, physical: true, clearcoat: 0.45, clearcoatRoughness: 0.16 },
  gold_b: { clamp: false, normalScale: 1.1, envI: 1.55, physical: true, clearcoat: 0.35, clearcoatRoughness: 0.22 },
  robe_w: { clamp: false, normalScale: 0.9, envI: 0.85, physical: false },
  robe_b: { clamp: false, normalScale: 0.9, envI: 0.9, physical: false },
  accent_w: { clamp: false, normalScale: 0.95, envI: 0.95, physical: false },
  accent_b: { clamp: false, normalScale: 0.95, envI: 0.95, physical: false },
  shield_w: { clamp: true, normalScale: 1.2, envI: 1.35, physical: true, clearcoat: 0.35, clearcoatRoughness: 0.24 },
  shield_b: { clamp: true, normalScale: 1.3, envI: 1.45, physical: true, clearcoat: 0.32, clearcoatRoughness: 0.25, emberGlow: true },
  blade_steel: { clamp: false, normalScale: 0.75, envI: 2.0, physical: true, clearcoat: 0.55, clearcoatRoughness: 0.08 },
  blade_gold: { clamp: false, normalScale: 0.75, envI: 1.85, physical: true, clearcoat: 0.6, clearcoatRoughness: 0.1, emissive: 0xffd268, emissiveI: 0.42 },
  blade_crimson: { clamp: false, normalScale: 0.8, envI: 1.8, physical: true, clearcoat: 0.5, clearcoatRoughness: 0.12, emberGlow: true },
  hair: { clamp: false, normalScale: 1.0, envI: 0.95, physical: false },
  plume_w: { clamp: false, normalScale: 0.9, envI: 0.9, physical: false },
  plume_b: { clamp: false, normalScale: 0.9, envI: 0.95, physical: false, emissive: 0x3d0c06, emissiveI: 0.25 },
  wood: { clamp: false, normalScale: 0.9, envI: 0.9, physical: false },
  leather: { clamp: false, normalScale: 0.95, envI: 0.85, physical: false },
  horse_w: { clamp: false, normalScale: 0.7, envI: 0.95, physical: false },
  horse_b: { clamp: false, normalScale: 0.75, envI: 1.15, physical: true, clearcoat: 0.28, clearcoatRoughness: 0.35 },
};

const SOLID_MATS = {
  jade_w: { color: 0x34d498, metalness: 0.12, roughness: 0.14, emissive: 0x1ca874, emissiveIntensity: 0.78, clearcoat: 0.85, clearcoatRoughness: 0.08 },
  gem_b: { color: 0xff462c, metalness: 0.15, roughness: 0.14, emissive: 0xe62c14, emissiveIntensity: 1.05, clearcoat: 0.85, clearcoatRoughness: 0.08 },
  pearl_w: { color: 0xf7f1e0, metalness: 0.22, roughness: 0.16, clearcoat: 0.9, clearcoatRoughness: 0.08 },
};

const CLIP_ALIASES = {
  idle: ["idle"],
  ready: ["ready", "defend", "idle"],
  walk: ["walk"],
  charge: ["charge", "run", "walk"],
  attack: ["attack1", "attack"],
  attack2: ["attack2", "attack1", "attack"],
  thrust: ["thrust", "attack1"],
  spinslash: ["spinslash", "attack2", "attack1"],
  heavyslam: ["heavyslam", "attack2", "attack1"],
  cast: ["cast", "attack1"],
  defend: ["defend", "idle"],
  stagger: ["stagger", "hit"],
  fall: ["fall", "death"],
  kneel: ["kneel", "fall"],
  victory: ["victory", "idle"],
  statue: ["statue", "idle"],
};

const ONE_SHOT_POSES = new Set([
  "attack",
  "attack2",
  "thrust",
  "spinslash",
  "heavyslam",
  "cast",
  "stagger",
  "fall",
  "kneel",
  "victory",
]);

const cache = {
  ready: false,
  promise: null,
  materials: new Map(),
  templates: new Map(), // `${color}_${type}` -> { scene, clips }
  terracotta: null,
  contactShadowTex: null,
};

function createContactShadowTexture() {
  const n = 128;
  const c = document.createElement("canvas");
  c.width = c.height = n;
  const g = c.getContext("2d");
  const grad = g.createRadialGradient(n / 2, n / 2, 6, n / 2, n / 2, n / 2);
  grad.addColorStop(0, "rgba(6, 8, 12, 0.56)");
  grad.addColorStop(0.55, "rgba(6, 8, 12, 0.28)");
  grad.addColorStop(1, "rgba(6, 8, 12, 0.0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, n, n);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Extracts an emissive mask so ONLY molten crimson cracks/edges glow while obsidian iron stays dark metallic!
function buildEmberEmissiveTexture(albedoImg) {
  const w = albedoImg.width;
  const h = albedoImg.height;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d");
  g.drawImage(albedoImg, 0, 0);
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const gr = d[i + 1];
    const b = d[i + 2];
    // Detect molten red-orange pixels (high red, significantly lower blue)
    const ember = Math.max(0, (r - Math.max(gr * 0.75, b * 1.45) - 55) / 140);
    const k = Math.min(1, ember * 1.35);
    d[i] = Math.round(r * k);
    d[i + 1] = Math.round(gr * k * 0.9);
    d[i + 2] = Math.round(b * k * 0.6);
    d[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  return tex;
}

function loadTextureAsync(loader, url, { srgb = false, clamp = false, maxAniso = 8 } = {}) {
  return new Promise((resolve, reject) => {
    loader.load(
      url,
      (tex) => {
        tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
        tex.flipY = false;
        tex.wrapS = tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
        tex.anisotropy = maxAniso;
        tex.needsUpdate = true;
        resolve(tex);
      },
      undefined,
      reject
    );
  });
}

async function loadPBRMaterialSet(texLoader, maxAniso) {
  const baseUrl = new URL("../assets/textures/", import.meta.url);

  // Load terracotta petrification PBR maps first
  const [tcAlb, tcMr, tcNrm] = await Promise.all([
    loadTextureAsync(texLoader, new URL("terracotta_albedo.png", baseUrl).href, { srgb: true, maxAniso }),
    loadTextureAsync(texLoader, new URL("terracotta_mr.png", baseUrl).href, { srgb: false, maxAniso }),
    loadTextureAsync(texLoader, new URL("terracotta_normal.png", baseUrl).href, { srgb: false, maxAniso }),
  ]);
  cache.terracotta = { map: tcAlb, mr: tcMr, normalMap: tcNrm };

  // Build solid gem / pearl materials
  for (const [name, cfg] of Object.entries(SOLID_MATS)) {
    const mat = new THREE.MeshPhysicalMaterial({
      color: cfg.color,
      metalness: cfg.metalness,
      roughness: cfg.roughness,
      emissive: cfg.emissive ? new THREE.Color(cfg.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: cfg.emissiveIntensity || 0,
      clearcoat: cfg.clearcoat || 0,
      clearcoatRoughness: cfg.clearcoatRoughness || 0.15,
      envMapIntensity: 1.5,
    });
    mat.name = name;
    cache.materials.set(name, mat);
  }

  // Load all textured PBR materials in parallel
  await Promise.all(
    Object.entries(TEXTURED_MATS).map(async ([name, cfg]) => {
      const [alb, mr, nrm] = await Promise.all([
        loadTextureAsync(texLoader, new URL(`${name}_albedo.png`, baseUrl).href, { srgb: true, clamp: cfg.clamp, maxAniso }),
        loadTextureAsync(texLoader, new URL(`${name}_mr.png`, baseUrl).href, { srgb: false, clamp: cfg.clamp, maxAniso }),
        loadTextureAsync(texLoader, new URL(`${name}_normal.png`, baseUrl).href, { srgb: false, clamp: cfg.clamp, maxAniso }),
      ]);

      const common = {
        color: 0xffffff,
        map: alb,
        roughnessMap: mr,
        metalnessMap: mr,
        roughness: 1.0,
        metalness: 1.0,
        normalMap: nrm,
        normalScale: new THREE.Vector2(cfg.normalScale, cfg.normalScale),
        envMapIntensity: cfg.envI,
      };

      if (cfg.emberGlow && alb.image) {
        const emTex = buildEmberEmissiveTexture(alb.image);
        if (!cfg.clamp) emTex.wrapS = emTex.wrapT = THREE.RepeatWrapping;
        common.emissive = new THREE.Color(0xff5220);
        common.emissiveMap = emTex;
        common.emissiveIntensity = name === "shield_b" ? 1.45 : 0.95;
      } else if (cfg.emissive) {
        common.emissive = new THREE.Color(cfg.emissive);
        common.emissiveIntensity = cfg.emissiveI || 0.4;
      }

      const mat = cfg.physical
        ? new THREE.MeshPhysicalMaterial({
            ...common,
            clearcoat: cfg.clearcoat || 0,
            clearcoatRoughness: cfg.clearcoatRoughness || 0.2,
          })
        : new THREE.MeshStandardMaterial(common);

      mat.name = name;
      cache.materials.set(name, mat);
    })
  );
}

function indexClips(animations) {
  const byLower = new Map();
  for (const clip of animations || []) {
    byLower.set(clip.name.toLowerCase(), clip);
  }
  const resolved = {};
  for (const [pose, aliases] of Object.entries(CLIP_ALIASES)) {
    for (const a of aliases) {
      if (byLower.has(a)) {
        resolved[pose] = byLower.get(a);
        break;
      }
    }
  }
  return resolved;
}

export async function preloadWarriorAssets(renderer = null) {
  if (cache.ready) return;
  if (cache.promise) return cache.promise;

  cache.promise = (async () => {
    const maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
    cache.contactShadowTex = createContactShadowTexture();

    const texLoader = new THREE.TextureLoader();
    const gltfLoader = new GLTFLoader();
    const modBase = new URL("../assets/models/", import.meta.url);

    // Load shared textures AND all 12 GLB templates concurrently
    const texTask = loadPBRMaterialSet(texLoader, maxAniso);
    const modelJobs = [];
    for (const color of COLORS) {
      for (const type of PIECE_TYPES) {
        const key = `${color}_${type}`;
        modelJobs.push(
          gltfLoader.loadAsync(new URL(`${key}.glb`, modBase).href).then((gltf) => ({ key, gltf }))
        );
      }
    }

    const [, loadedModels] = await Promise.all([texTask, Promise.all(modelJobs)]);

    for (const { key, gltf } of loadedModels) {
      gltf.scene.traverse((obj) => {
        if (!obj.isMesh) return;
        const mName = obj.material?.name || "";
        const sharedMat = cache.materials.get(mName);
        if (sharedMat) {
          obj.material?.dispose?.();
          obj.material = sharedMat;
        }
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (obj.isSkinnedMesh) {
          obj.frustumCulled = false;
        }
      });
      cache.templates.set(key, {
        scene: gltf.scene,
        clips: indexClips(gltf.animations),
      });
    }

    cache.ready = true;
  })();

  return cache.promise;
}

// ---------------------------------------------------------------------------
// Offscreen Studio 3D Portrait Photoshoot (Renders REAL 3D Sculpted Models for UI!)
// ---------------------------------------------------------------------------
export function render3DPortraits(renderer, envMap = null) {
  if (!cache.ready || !renderer) return {};
  const portraits = {};

  const studio = new THREE.Scene();
  if (envMap) studio.environment = envMap;

  const hemi = new THREE.HemisphereLight(0xcbe0ff, 0x3b2618, 1.05);
  studio.add(hemi);
  const key = new THREE.DirectionalLight(0xffe1b0, 2.2);
  key.position.set(2.4, 3.6, 3.8);
  studio.add(key);
  const rim = new THREE.DirectionalLight(0x88b8ff, 1.9);
  rim.position.set(-2.6, 2.8, -2.5);
  studio.add(rim);
  const fill = new THREE.DirectionalLight(0xffb478, 0.75);
  fill.position.set(-2.2, 1.1, 2.5);
  studio.add(fill);

  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 30);

  // Save renderer state cleanly
  const prevTarget = renderer.getRenderTarget();
  const prevSize = new THREE.Vector2();
  renderer.getSize(prevSize);
  const prevPR = renderer.getPixelRatio();
  const prevClearColor = new THREE.Color();
  renderer.getClearColor(prevClearColor);
  const prevClearAlpha = renderer.getClearAlpha();
  const prevShadow = renderer.shadowMap.enabled;
  const prevExp = renderer.toneMappingExposure;

  renderer.shadowMap.enabled = false;
  renderer.toneMappingExposure = 1.24;

  const captureToCanvas = (w, h, bgDrawFn, overlayDrawFn) => {
    const rt = new THREE.WebGLRenderTarget(w, h, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      samples: 4,
    });
    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, true);
    renderer.render(studio, cam);

    const pixels = new Uint8Array(w * h * 4);
    renderer.readRenderTargetPixels(rt, 0, 0, w, h, pixels);
    rt.dispose();

    // Flip Y from WebGL bottom-up to 2D canvas top-down
    const imgCanvas = document.createElement("canvas");
    imgCanvas.width = w;
    imgCanvas.height = h;
    const ig = imgCanvas.getContext("2d");
    const idata = ig.createImageData(w, h);
    for (let y = 0; y < h; y++) {
      const srcRow = (h - 1 - y) * w * 4;
      const dstRow = y * w * 4;
      idata.data.set(pixels.subarray(srcRow, srcRow + w * 4), dstRow);
    }
    ig.putImageData(idata, 0, 0);

    const out = document.createElement("canvas");
    out.width = w;
    out.height = h;
    const og = out.getContext("2d");
    if (bgDrawFn) bgDrawFn(og, w, h);
    og.drawImage(imgCanvas, 0, 0);
    if (overlayDrawFn) overlayDrawFn(og, w, h);
    return out.toDataURL("image/png");
  };

  const sealChars = { p: "卒", n: "骑", b: "师", r: "车", q: "帅", k: "王" };

  for (const color of COLORS) {
    const isW = color === "w";
    for (const type of PIECE_TYPES) {
      const tpl = cache.templates.get(`${color}_${type}`);
      if (!tpl) continue;

      const clone = cloneSkinned(tpl.scene);
      studio.add(clone);

      // Step into Idle heroic stance so portrait shows live poised warrior!
      const mixer = new THREE.AnimationMixer(clone);
      if (tpl.clips.idle) {
        const act = mixer.clipAction(tpl.clips.idle);
        act.play();
        mixer.update(0.15);
      }
      clone.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(clone);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());

      // 1. Medallion Close-up Portrait (Head & Shoulders, 160x160)
      cam.aspect = 1.0;
      cam.fov = 26;
      cam.updateProjectionMatrix();
      const headFocusY = type === "n" ? box.max.y - 0.56 : box.max.y - (type === "k" || type === "q" ? 0.44 : 0.36);
      const mDist = type === "n" ? 2.15 : 1.55;
      cam.position.set(mDist * 0.24, headFocusY + 0.08, mDist * 0.96);
      cam.lookAt(0, headFocusY, 0);

      portraits[`m_${type}_${color}`] = captureToCanvas(
        160,
        160,
        (g, w, h) => {
          const grad = g.createRadialGradient(w * 0.42, h * 0.32, 10, w * 0.5, h * 0.5, w * 0.62);
          if (isW) {
            grad.addColorStop(0, "#756544");
            grad.addColorStop(0.65, "#2b3932");
            grad.addColorStop(1, "#12181c");
          } else {
            grad.addColorStop(0, "#8c2620");
            grad.addColorStop(0.65, "#331214");
            grad.addColorStop(1, "#12090d");
          }
          g.fillStyle = grad;
          g.fillRect(0, 0, w, h);
        },
        null
      );

      // 2. Full-Body Hero Figure (210x280 transparent cutout + subtle imperial seal)
      cam.aspect = 210 / 280;
      cam.fov = 31;
      cam.updateProjectionMatrix();
      const span = Math.max(1.75, size.y * 1.06);
      const fDist = (span * 0.5) / Math.tan(THREE.MathUtils.degToRad(cam.fov * 0.5)) * 1.12;
      cam.position.set(fDist * 0.34, center.y + span * 0.06, fDist * 0.94);
      cam.lookAt(0, center.y + 0.04, 0);

      portraits[`f_${type}_${color}`] = captureToCanvas(
        210,
        280,
        (g, w, h) => {
          const aura = g.createRadialGradient(w * 0.5, h * 0.52, 8, w * 0.5, h * 0.52, w * 0.48);
          aura.addColorStop(0, isW ? "rgba(235,200,118,0.22)" : "rgba(218,56,40,0.24)");
          aura.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = aura;
          g.fillRect(0, 0, w, h);
        },
        (g, w, h) => {
          // Traditional cinnabar imperial seal stamp in lower-left corner
          const sx = 14;
          const sy = h - 42;
          g.fillStyle = "rgba(176, 36, 30, 0.92)";
          g.fillRect(sx, sy, 28, 28);
          g.strokeStyle = "#f0d390";
          g.lineWidth = 1.5;
          g.strokeRect(sx, sy, 28, 28);
          g.fillStyle = "#fdf2da";
          g.font = '700 17px "Noto Serif SC", serif';
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(sealChars[type], sx + 14, sy + 14.5);
        }
      );

      mixer.stopAllAction();
      mixer.uncacheRoot(clone);
      clone.traverse((n) => {
        if (n.isSkinnedMesh) n.skeleton?.dispose?.();
      });
      studio.remove(clone);
    }
  }

  // Restore renderer cleanly
  renderer.setRenderTarget(prevTarget);
  renderer.setPixelRatio(prevPR);
  renderer.setSize(prevSize.x, prevSize.y, false);
  renderer.setClearColor(prevClearColor, prevClearAlpha);
  renderer.shadowMap.enabled = prevShadow;
  renderer.toneMappingExposure = prevExp;

  return portraits;
}

// ---------------------------------------------------------------------------
// WarriorPiece: Live Articulated 3D Chess Character Instance
// ---------------------------------------------------------------------------
export class WarriorPiece {
  constructor(type, color, square = null) {
    this.type = type; // p, n, b, r, q, k
    this.color = color; // w, b
    this.square = square;

    this.root = new THREE.Group();
    this.root.userData.piece = this;

    // White starts on ranks 1-2 (+Z) and faces -Z (ry = PI); Black starts on ranks 7-8 (-Z) and faces +Z (ry = 0).
    this.baseYaw = color === "w" ? Math.PI : 0;
    this.root.rotation.y = this.baseYaw;

    this.rig = new THREE.Group();
    this.root.add(this.rig);

    this.pose = null;
    this.poseTime = 0;
    this.phaseSeed = Math.random() * 2.0;
    this.petrifyAmount = 0;
    this.petrifyMaterials = null;
    this.statueColor = new THREE.Color(color === "w" ? 0xbcb09a : 0x676058);

    this.mixer = null;
    this.actions = {};
    this.activeAction = null;
    this.weaponTip = null;
    this.modelRoot = null;
    this.animSpeedScale = 1.0;

    // Subtle soft ground contact shadow (living warriors stand directly on the polished jade board!)
    const shRad = type === "n" ? 0.66 : type === "k" || type === "q" || type === "r" ? 0.52 : 0.44;
    const shadow = new THREE.Mesh(
      new THREE.CircleGeometry(shRad, 22),
      new THREE.MeshBasicMaterial({
        map: cache.contactShadowTex,
        transparent: true,
        opacity: 0.92,
        depthWrite: false,
      })
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.008;
    shadow.userData.isContactShadow = true;
    this.root.add(shadow);
    this.contactShadow = shadow;

    // Mount sculpted & skinned GLB character
    const tpl = cache.templates.get(`${color}_${type}`);
    if (tpl) {
      const figure = cloneSkinned(tpl.scene);
      // Heroic tabletop stature matching 1.6-unit chessboard tiles cleanly
      const boardScale = { p: 1.04, n: 1.0, b: 1.04, r: 1.06, q: 1.06, k: 1.08 }[type] || 1.04;
      figure.scale.setScalar(boardScale);
      this.rig.add(figure);
      this.modelRoot = figure;

      this.weaponTip = figure.getObjectByName("WeaponTip") || null;

      this.mixer = new THREE.AnimationMixer(figure);
      for (const [poseKey, clip] of Object.entries(tpl.clips)) {
        this.actions[poseKey] = this.mixer.clipAction(clip);
      }
      this.setPose("idle", true);
      if (this.mixer) this.mixer.update(this.phaseSeed);
    }

    // Tag all meshes so raycasting hits the owning piece reliably
    this.root.traverse((obj) => {
      if (obj.isMesh && !obj.userData.isContactShadow) {
        obj.userData.piece = this;
      }
    });
  }

  setPose(pose, immediate = false) {
    const isOneShot = ONE_SHOT_POSES.has(pose);
    if (!isOneShot && this.pose === pose) return;
    this.pose = pose;
    this.poseTime = 0;

    if (!this.mixer) return;
    const nextAction = this.actions[pose] || this.actions.idle;
    if (!nextAction) return;

    const prev = this.activeAction;
    if (prev && prev !== nextAction) {
      prev.fadeOut(immediate ? 0.01 : isOneShot ? 0.09 : 0.16);
    }
    nextAction.reset();
    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1);
    nextAction.setLoop(isOneShot ? THREE.LoopOnce : THREE.LoopRepeat, isOneShot ? 1 : Infinity);
    nextAction.clampWhenFinished = isOneShot;
    if (pose === "charge") {
      nextAction.setEffectiveTimeScale(1.18);
    } else if (pose === "attack" || pose === "attack2") {
      nextAction.setEffectiveTimeScale(1.08);
    } else {
      nextAction.setEffectiveTimeScale(1.0);
    }
    if (prev && prev !== nextAction && !immediate) {
      nextAction.fadeIn(isOneShot ? 0.09 : 0.16);
    }
    nextAction.play();
    this.activeAction = nextAction;
  }

  // Smooth real-time Qin-Terracotta / Carved Stone petrification!
  petrify(amount) {
    const a = Math.max(0, Math.min(1, amount));
    this.petrifyAmount = a;
    if (!this.petrifyMaterials) {
      this.petrifyMaterials = new Map();
      this.rig.traverse((obj) => {
        if (!obj.isMesh || !obj.material) return;
        const orig = obj.material;
        const clone = orig.clone();
        clone.userData.origColor = orig.color.clone();
        clone.userData.origMetal = orig.metalness ?? 0.3;
        clone.userData.origRough = orig.roughness ?? 0.5;
        clone.userData.origClearcoat = orig.clearcoat ?? 0;
        clone.userData.origEmissiveI = orig.emissiveIntensity ?? 0;
        clone.userData.origEnvI = orig.envMapIntensity ?? 1.0;
        obj.material = clone;
        this.petrifyMaterials.set(obj, clone);
      });
    }

    const tc = cache.terracotta;
    for (const mat of this.petrifyMaterials.values()) {
      mat.color.copy(mat.userData.origColor).lerp(this.statueColor, a);
      mat.metalness = THREE.MathUtils.lerp(mat.userData.origMetal, 0.06, a);
      mat.roughness = THREE.MathUtils.lerp(mat.userData.origRough, 0.94, a);
      if ("clearcoat" in mat) {
        mat.clearcoat = mat.userData.origClearcoat * (1 - a);
      }
      if ("envMapIntensity" in mat) {
        mat.envMapIntensity = THREE.MathUtils.lerp(mat.userData.origEnvI, 0.5, a);
      }
      if (mat.emissive) {
        mat.emissiveIntensity = mat.userData.origEmissiveI * (1 - a);
      }
      if (a > 0.4 && tc && mat.map !== tc.map) {
        mat.map = tc.map;
        mat.roughnessMap = tc.mr;
        mat.metalnessMap = tc.mr;
        mat.normalMap = tc.normalMap;
        mat.normalScale = new THREE.Vector2(1.4, 1.4);
        mat.needsUpdate = true;
      }
    }
  }

  // Solemn petrified terracotta warrior monument to stand beside the chessboard!
  toStatueClone() {
    const statue = new WarriorPiece(this.type, this.color, null);
    statue.setPose("statue", true);
    if (statue.mixer) statue.mixer.update(0.05);
    statue.petrify(1);
    statue.root.scale.setScalar(0.82);
    statue.root.traverse((o) => {
      if (o.isMesh) {
        o.userData.piece = null;
        if (!o.userData.isContactShadow) {
          o.castShadow = true;
          o.receiveShadow = true;
        }
      }
    });
    return statue;
  }

  getWeaponWorldPosition(out = new THREE.Vector3()) {
    if (this.weaponTip) {
      this.root.updateMatrixWorld(true);
      return this.weaponTip.getWorldPosition(out);
    }
    return this.root.getWorldPosition(out).add(new THREE.Vector3(0, 1.35, 0));
  }

  setAnimSpeed(scale) {
    this.animSpeedScale = Math.max(0, scale);
  }

  update(_time, dt) {
    this.poseTime += dt * this.animSpeedScale;
    if (this.mixer && this.pose !== "statue") {
      this.mixer.update(dt * this.animSpeedScale);
    }
  }

  dispose() {
    if (this.mixer && this.modelRoot) {
      this.mixer.stopAllAction();
      this.mixer.uncacheRoot(this.modelRoot);
    }
    if (this.petrifyMaterials) {
      for (const m of this.petrifyMaterials.values()) m.dispose?.();
      this.petrifyMaterials.clear();
    }
    this.root.traverse((obj) => {
      if (obj.isSkinnedMesh) obj.skeleton?.dispose?.();
    });
    this.contactShadow?.geometry?.dispose?.();
    this.contactShadow?.material?.dispose?.();
  }
}
