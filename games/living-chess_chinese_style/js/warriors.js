// Realistic Sculpted & Rigged Ancient Chinese Military 3D Chess Warriors
// Loads 12 bespoke glTF 2.0 (.glb) skinned models (6 White Jade-Gold Imperial + 6 Black Obsidian-Crimson Legion)
// using a throttled concurrency pool with timeout & retries, progressive background PBR texture streaming,
// AnimationMixer skeletal blending, exact WeaponTip socket tracking, smooth Qin-style terracotta petrification,
// and WebGL1/WebGL2-safe 2x SSAA async studio 3D UI portrait rendering.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";

const PIECE_TYPES = ["p", "n", "b", "r", "q", "k"];
const COLORS = ["w", "b"];

// Material recipes binding shared external PBR maps (albedo + metallicRoughness + normal)
// Ordered in visual priority so faces, lamellar armor, shields & blades stream in first!
const TEXTURED_MATS = {
  face_m_w: { clamp: true, normalScale: 0.7, envI: 0.75, physical: false, fbColor: 0xe3bfa0, fbMetal: 0.0, fbRough: 0.56 },
  face_f_w: { clamp: true, normalScale: 0.6, envI: 0.8, physical: false, fbColor: 0xebd0b8, fbMetal: 0.0, fbRough: 0.52 },
  face_m_b: { clamp: true, normalScale: 0.75, envI: 0.75, physical: false, fbColor: 0xd4aa8a, fbMetal: 0.0, fbRough: 0.58 },
  face_f_b: { clamp: true, normalScale: 0.65, envI: 0.8, physical: false, fbColor: 0xe0bca2, fbMetal: 0.0, fbRough: 0.54 },
  armor_w: { clamp: false, normalScale: 1.35, envI: 1.85, physical: true, clearcoat: 0.46, clearcoatRoughness: 0.16, fbColor: 0xcab07e, fbMetal: 0.80, fbRough: 0.24 },
  armor_b: { clamp: false, normalScale: 1.42, envI: 2.05, physical: true, clearcoat: 0.54, clearcoatRoughness: 0.14, fbColor: 0x161820, fbMetal: 0.90, fbRough: 0.22 },
  shield_w: { clamp: true, normalScale: 1.25, envI: 1.55, physical: true, clearcoat: 0.40, clearcoatRoughness: 0.20, fbColor: 0xdfcfad, fbMetal: 0.52, fbRough: 0.30 },
  shield_b: { clamp: true, normalScale: 1.35, envI: 1.65, physical: true, clearcoat: 0.38, clearcoatRoughness: 0.22, emberGlow: true, fbColor: 0x20181c, fbMetal: 0.82, fbRough: 0.28 },
  shield_tower_w: { clamp: true, normalScale: 1.30, envI: 1.60, physical: true, clearcoat: 0.42, clearcoatRoughness: 0.20, fbColor: 0xd9cba8, fbMetal: 0.55, fbRough: 0.28 },
  shield_tower_b: { clamp: true, normalScale: 1.38, envI: 1.75, physical: true, clearcoat: 0.42, clearcoatRoughness: 0.20, emberGlow: true, fbColor: 0x1c1a20, fbMetal: 0.86, fbRough: 0.26 },
  blade_steel: { clamp: false, normalScale: 0.75, envI: 2.25, physical: true, clearcoat: 0.65, clearcoatRoughness: 0.06, fbColor: 0xdbe3eb, fbMetal: 0.96, fbRough: 0.14 },
  blade_gold: { clamp: false, normalScale: 0.75, envI: 2.05, physical: true, clearcoat: 0.65, clearcoatRoughness: 0.08, emissive: 0xffd268, emissiveI: 0.48, fbColor: 0xf4d480, fbMetal: 0.92, fbRough: 0.16 },
  blade_crimson: { clamp: false, normalScale: 0.80, envI: 2.00, physical: true, clearcoat: 0.58, clearcoatRoughness: 0.10, emberGlow: true, fbColor: 0x301c22, fbMetal: 0.90, fbRough: 0.18 },
  ivory_plate: { clamp: false, normalScale: 0.90, envI: 1.80, physical: true, clearcoat: 0.56, clearcoatRoughness: 0.14, fbColor: 0xd4be92, fbMetal: 0.82, fbRough: 0.20 },
  obsidian_plate: { clamp: false, normalScale: 1.00, envI: 2.18, physical: true, clearcoat: 0.66, clearcoatRoughness: 0.12, fbColor: 0x14161e, fbMetal: 0.94, fbRough: 0.18 },
  gold_w: { clamp: false, normalScale: 1.10, envI: 2.05, physical: true, clearcoat: 0.52, clearcoatRoughness: 0.14, fbColor: 0xdfb456, fbMetal: 0.95, fbRough: 0.18 },
  gold_b: { clamp: false, normalScale: 1.10, envI: 1.98, physical: true, clearcoat: 0.48, clearcoatRoughness: 0.16, fbColor: 0x8e8680, fbMetal: 0.94, fbRough: 0.20 },
  robe_w: { clamp: false, normalScale: 0.9, envI: 0.85, physical: false, fbColor: 0xf0e9da, fbMetal: 0.04, fbRough: 0.72 },
  robe_b: { clamp: false, normalScale: 0.9, envI: 0.9, physical: false, fbColor: 0x5c181a, fbMetal: 0.06, fbRough: 0.7 },
  accent_w: { clamp: false, normalScale: 0.95, envI: 0.95, physical: false, fbColor: 0x1e5c45, fbMetal: 0.08, fbRough: 0.64 },
  accent_b: { clamp: false, normalScale: 0.95, envI: 0.95, physical: false, fbColor: 0xa8241e, fbMetal: 0.08, fbRough: 0.64 },
  horse_w: { clamp: false, normalScale: 0.7, envI: 0.95, physical: false, fbColor: 0xede6d8, fbMetal: 0.02, fbRough: 0.52 },
  horse_b: { clamp: false, normalScale: 0.75, envI: 1.15, physical: true, clearcoat: 0.28, clearcoatRoughness: 0.35, fbColor: 0x1f2026, fbMetal: 0.1, fbRough: 0.42 },
  hair: { clamp: false, normalScale: 1.0, envI: 0.95, physical: false, fbColor: 0x181515, fbMetal: 0.04, fbRough: 0.55 },
  plume_w: { clamp: false, normalScale: 0.9, envI: 0.9, physical: false, fbColor: 0xd03226, fbMetal: 0.02, fbRough: 0.72 },
  plume_b: { clamp: false, normalScale: 0.9, envI: 0.95, physical: false, emissive: 0x3d0c06, emissiveI: 0.25, fbColor: 0xde3b22, fbMetal: 0.02, fbRough: 0.68 },
  wood: { clamp: false, normalScale: 0.9, envI: 0.9, physical: false, fbColor: 0x54341e, fbMetal: 0.04, fbRough: 0.72 },
  leather: { clamp: false, normalScale: 0.95, envI: 0.85, physical: false, fbColor: 0x3f271a, fbMetal: 0.05, fbRough: 0.66 },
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
  bladelock: ["bladelock", "defend", "ready"],
  parryimpact: ["parryimpact", "stagger", "defend"],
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
  "parryimpact",
  "stagger",
  "fall",
  "kneel",
  "victory",
]);

const cache = {
  ready: false,
  texturesReady: false,
  promise: null,
  texturesPromise: null,
  materials: new Map(),
  templates: new Map(), // `${color}_${type}` -> { scene, clips }
  terracotta: null,
  contactShadowTex: null,
  maxAniso: 4,
};

// Run async jobs with a strict concurrency cap so browsers & local dev servers never drop sockets
async function runPool(items, concurrency, worker) {
  const results = new Array(items.length);
  let nextIdx = 0;
  const n = Math.min(concurrency, items.length);
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (true) {
        const i = nextIdx++;
        if (i >= items.length) break;
        results[i] = await worker(items[i], i);
      }
    })
  );
  return results;
}

async function fetchWithRetry(url, { timeoutMs = 18000, retries = 2 } = {}) {
  let lastErr = null;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), timeoutMs) : null;
    try {
      const resp = await fetch(url, ctrl ? { signal: ctrl.signal } : undefined);
      if (!resp.ok) throw new Error(`HTTP ${resp.status} for ${url}`);
      return resp;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      }
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
  throw lastErr;
}

async function loadImageTexture(url, { srgb = false, clamp = false, maxAniso = 4 } = {}) {
  const resp = await fetchWithRetry(url, { timeoutMs: 15000, retries: 2 });
  const blob = await resp.blob();
  const objUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Image decode failed: ${url}`));
      el.src = objUrl;
    });
    const tex = new THREE.Texture(img);
    tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    tex.flipY = false;
    tex.wrapS = tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
    tex.anisotropy = maxAniso;
    tex.needsUpdate = true;
    return tex;
  } finally {
    URL.revokeObjectURL(objUrl);
  }
}

async function loadGlbParsed(gltfLoader, url) {
  const resp = await fetchWithRetry(url, { timeoutMs: 22000, retries: 2 });
  const buf = await resp.arrayBuffer();
  return new Promise((resolve, reject) => {
    gltfLoader.parse(buf, "", resolve, reject);
  });
}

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
  try {
    const w = albedoImg?.naturalWidth || albedoImg?.width || 0;
    const h = albedoImg?.naturalHeight || albedoImg?.height || 0;
    if (!w || !h) return null;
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
  } catch (err) {
    console.warn("Ember emissive extraction fallback:", err);
    return null;
  }
}

// Create all 29 shared PBR materials up front with accurate base fallback colors so GLBs render immediately!
function ensureSharedMaterials() {
  if (cache.materials.size > 0) return;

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

  for (const [name, cfg] of Object.entries(TEXTURED_MATS)) {
    const common = {
      color: cfg.fbColor ?? 0xd8d0c0,
      metalness: cfg.fbMetal ?? 0.25,
      roughness: cfg.fbRough ?? 0.55,
      normalScale: new THREE.Vector2(cfg.normalScale, cfg.normalScale),
      envMapIntensity: cfg.envI,
    };
    if (cfg.emissive) {
      common.emissive = new THREE.Color(cfg.emissive);
      common.emissiveIntensity = cfg.emissiveI || 0.4;
    } else if (cfg.emberGlow) {
      common.emissive = new THREE.Color(0x521208);
      common.emissiveIntensity = 0.22;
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
  }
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

// Phase 1 (Fast Boot): Load the 12 sculpted .glb models + 3 terracotta maps with bounded concurrency & retries!
export async function preloadWarriorAssets(renderer = null, onProgress = null) {
  if (cache.ready) return;
  if (cache.promise) return cache.promise;

  cache.promise = (async () => {
    cache.maxAniso = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 4;
    if (!cache.contactShadowTex) {
      cache.contactShadowTex = createContactShadowTexture();
    }
    ensureSharedMaterials();

    const gltfLoader = new GLTFLoader();
    const modBase = new URL("../assets/models/", import.meta.url);
    const texBase = new URL("../assets/textures/", import.meta.url);

    const jobs = [];
    for (const color of COLORS) {
      for (const type of PIECE_TYPES) {
        jobs.push({ kind: "glb", key: `${color}_${type}` });
      }
    }
    jobs.push({ kind: "terracotta" });

    let completed = 0;
    const total = jobs.length;
    onProgress?.(0, total);

    await runPool(jobs, 6, async (job) => {
      try {
        if (job.kind === "glb") {
          const url = new URL(`${job.key}.glb`, modBase).href;
          const gltf = await loadGlbParsed(gltfLoader, url);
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
          cache.templates.set(job.key, {
            scene: gltf.scene,
            clips: indexClips(gltf.animations),
          });
        } else if (job.kind === "terracotta") {
          const [tcAlb, tcMr, tcNrm] = await Promise.all([
            loadImageTexture(new URL("terracotta_albedo.png", texBase).href, { srgb: true, maxAniso: cache.maxAniso }),
            loadImageTexture(new URL("terracotta_mr.png", texBase).href, { srgb: false, maxAniso: cache.maxAniso }),
            loadImageTexture(new URL("terracotta_normal.png", texBase).href, { srgb: false, maxAniso: cache.maxAniso }),
          ]);
          cache.terracotta = { map: tcAlb, mr: tcMr, normalMap: tcNrm };
        }
      } catch (err) {
        console.warn(`Asset load fallback (${job.kind}:${job.key || "terracotta"}):`, err);
      } finally {
        completed++;
        onProgress?.(completed, total);
      }
    });

    if (cache.templates.size > 0) {
      cache.ready = true;
    } else {
      cache.promise = null;
      throw new Error("无法加载任何 3D 兵马模型（请检查网络或本地 HTTP 服务）");
    }
  })();

  return cache.promise;
}

// Phase 2 (Non-Blocking Background Streaming): Stream all 78 PBR maps cleanly into shared materials in-place!
export async function streamWarriorTextures() {
  if (cache.texturesReady) return;
  if (cache.texturesPromise) return cache.texturesPromise;

  cache.texturesPromise = (async () => {
    ensureSharedMaterials();
    const texBase = new URL("../assets/textures/", import.meta.url);
    const maxAniso = cache.maxAniso;
    const entries = Object.entries(TEXTURED_MATS);

    await runPool(entries, 4, async ([name, cfg]) => {
      const mat = cache.materials.get(name);
      if (!mat) return;
      try {
        const [alb, mr, nrm] = await Promise.all([
          loadImageTexture(new URL(`${name}_albedo.png`, texBase).href, { srgb: true, clamp: cfg.clamp, maxAniso }),
          loadImageTexture(new URL(`${name}_mr.png`, texBase).href, { srgb: false, clamp: cfg.clamp, maxAniso }),
          loadImageTexture(new URL(`${name}_normal.png`, texBase).href, { srgb: false, clamp: cfg.clamp, maxAniso }),
        ]);

        mat.color.setHex(0xffffff);
        mat.map = alb;
        mat.roughnessMap = mr;
        mat.metalnessMap = mr;
        mat.roughness = 1.0;
        mat.metalness = 1.0;
        mat.normalMap = nrm;
        mat.normalScale.set(cfg.normalScale, cfg.normalScale);

        if (cfg.emberGlow && alb.image) {
          const emTex = buildEmberEmissiveTexture(alb.image);
          if (emTex) {
            if (!cfg.clamp) emTex.wrapS = emTex.wrapT = THREE.RepeatWrapping;
            mat.emissive = new THREE.Color(0xff5220);
            mat.emissiveMap = emTex;
            mat.emissiveIntensity = name === "shield_b" ? 1.45 : 0.95;
          }
        }
        mat.needsUpdate = true;
      } catch (err) {
        console.warn(`Texture fallback kept for material ${name}:`, err);
      }
    });

    cache.texturesReady = true;
  })();

  return cache.texturesPromise;
}

// ---------------------------------------------------------------------------
// Offscreen Studio 3D Portrait Photoshoot (WebGL1/WebGL2 Safe, 2x SSAA, Non-Blocking!)
// Uses standard non-multisampled render targets (samples: 0) at 2x resolution downsampled on 2D canvas,
// completely eliminating the WebGL2 MSAA readRenderTargetPixels error and rendering 1 model per frame.
// ---------------------------------------------------------------------------
export async function render3DPortraitsAsync(renderer, envMap = null, onBatch = null) {
  if (!cache.ready || !renderer) return {};
  const portraits = {};

  const studio = new THREE.Scene();
  if (envMap) studio.environment = envMap;

  studio.add(new THREE.HemisphereLight(0xcbe0ff, 0x3b2618, 1.05));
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
  const sealChars = { p: "卒", n: "骑", b: "师", r: "车", q: "帅", k: "王" };

  // Reuse two non-multisampled 2x supersampled render targets (zero WebGL2 MSAA readPixels bugs!)
  const rtOpts = {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    samples: 0,
  };
  const rtMed = new THREE.WebGLRenderTarget(320, 320, rtOpts);
  const rtFull = new THREE.WebGLRenderTarget(320, 426, rtOpts);
  const pixMed = new Uint8Array(320 * 320 * 4);
  const pixFull = new Uint8Array(320 * 426 * 4);

  const tmpCanvas = document.createElement("canvas");
  const outCanvas = document.createElement("canvas");

  const captureFromRT = (rt, pixels, outW, outH, bgDrawFn, overlayDrawFn) => {
    const rw = rt.width;
    const rh = rt.height;

    const prevTarget = renderer.getRenderTarget();
    const prevClearColor = new THREE.Color();
    renderer.getClearColor(prevClearColor);
    const prevClearAlpha = renderer.getClearAlpha();
    const prevShadow = renderer.shadowMap.enabled;
    const prevExp = renderer.toneMappingExposure;

    try {
      renderer.shadowMap.enabled = false;
      renderer.toneMappingExposure = 1.24;
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear(true, true, true);
      renderer.render(studio, cam);
      renderer.readRenderTargetPixels(rt, 0, 0, rw, rh, pixels);
    } finally {
      renderer.setRenderTarget(prevTarget);
      renderer.setClearColor(prevClearColor, prevClearAlpha);
      renderer.shadowMap.enabled = prevShadow;
      renderer.toneMappingExposure = prevExp;
    }

    // Flip Y from WebGL bottom-up to 2D canvas top-down
    tmpCanvas.width = rw;
    tmpCanvas.height = rh;
    const tg = tmpCanvas.getContext("2d");
    const idata = tg.createImageData(rw, rh);
    for (let y = 0; y < rh; y++) {
      const srcRow = (rh - 1 - y) * rw * 4;
      const dstRow = y * rw * 4;
      idata.data.set(pixels.subarray(srcRow, srcRow + rw * 4), dstRow);
    }
    tg.putImageData(idata, 0, 0);

    // Downsample 2x render into final crisp anti-aliased portrait
    outCanvas.width = outW;
    outCanvas.height = outH;
    const og = outCanvas.getContext("2d");
    og.imageSmoothingEnabled = true;
    og.imageSmoothingQuality = "high";
    og.clearRect(0, 0, outW, outH);
    if (bgDrawFn) bgDrawFn(og, outW, outH);
    og.drawImage(tmpCanvas, 0, 0, rw, rh, 0, 0, outW, outH);
    if (overlayDrawFn) overlayDrawFn(og, outW, outH);
    return outCanvas.toDataURL("image/png");
  };

  try {
    for (const color of COLORS) {
      const isW = color === "w";
      for (const type of PIECE_TYPES) {
        // Yield between pieces so the 3D scene runs smoothly at 60 FPS while portraits upgrade!
        await new Promise((r) => requestAnimationFrame(r));

        const tpl = cache.templates.get(`${color}_${type}`);
        if (!tpl) continue;

        const clone = cloneSkinned(tpl.scene);
        studio.add(clone);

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

        const batch = {};

        // 1. Medallion Close-up Portrait (Head & Shoulders, 160x160)
        cam.aspect = 1.0;
        cam.fov = 26;
        cam.updateProjectionMatrix();
        const headFocusY = type === "n" ? box.max.y - 0.56 : box.max.y - (type === "k" || type === "q" ? 0.44 : 0.36);
        const mDist = type === "n" ? 2.15 : 1.55;
        cam.position.set(mDist * 0.24, headFocusY + 0.08, mDist * 0.96);
        cam.lookAt(0, headFocusY, 0);

        batch[`m_${type}_${color}`] = captureFromRT(
          rtMed,
          pixMed,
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
        const fDist = ((span * 0.5) / Math.tan(THREE.MathUtils.degToRad(cam.fov * 0.5))) * 1.12;
        cam.position.set(fDist * 0.34, center.y + span * 0.06, fDist * 0.94);
        cam.lookAt(0, center.y + 0.04, 0);

        batch[`f_${type}_${color}`] = captureFromRT(
          rtFull,
          pixFull,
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

        Object.assign(portraits, batch);
        onBatch?.(batch);

        mixer.stopAllAction();
        mixer.uncacheRoot(clone);
        clone.traverse((n) => {
          if (n.isSkinnedMesh) n.skeleton?.dispose?.();
        });
        studio.remove(clone);
      }
    }
  } catch (err) {
    console.warn("3D studio portrait photoshoot skipped gracefully:", err);
  } finally {
    rtMed.dispose();
    rtFull.dispose();
  }

  return portraits;
}

// Dignified fallback statue if a specific GLB fails to download in offline/flaky environments
function buildFallbackWarrior(type, color) {
  const grp = new THREE.Group();
  const isW = color === "w";
  const bodyMat = new THREE.MeshStandardMaterial({
    color: isW ? 0xe6dac0 : 0x2a2d36,
    metalness: isW ? 0.45 : 0.72,
    roughness: 0.36,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: isW ? 0xdcb052 : 0xc83a2c,
    metalness: 0.85,
    roughness: 0.25,
  });
  const heights = { p: 1.35, n: 1.75, b: 1.65, r: 1.72, q: 1.88, k: 2.02 };
  const h = heights[type] || 1.5;

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.18, 16), trimMat);
  plinth.position.y = 0.09;
  grp.add(plinth);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.3, h * 0.65, 14), bodyMat);
  torso.position.y = 0.18 + h * 0.325;
  grp.add(torso);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), bodyMat);
  head.position.y = 0.18 + h * 0.74;
  grp.add(head);
  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.28, 8), trimMat);
  crest.position.y = 0.18 + h * 0.92;
  grp.add(crest);
  grp.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
      o.receiveShadow = true;
    }
  });
  return grp;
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
    this.weaponBase = null;
    this.weaponTip = null;
    this.secBones = null;
    this.modelRoot = null;
    this.animSpeedScale = 1.0;

    // Subtle soft ground contact shadow (living warriors stand directly on the polished jade board!)
    if (!cache.contactShadowTex) cache.contactShadowTex = createContactShadowTexture();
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

    // Mount sculpted & skinned GLB character (or graceful fallback miniature if missing)
    const tpl = cache.templates.get(`${color}_${type}`);
    if (tpl) {
      const figure = cloneSkinned(tpl.scene);
      // Heroic tabletop stature matching 1.6-unit chessboard tiles cleanly
      const boardScale = { p: 1.04, n: 1.0, b: 1.04, r: 1.06, q: 1.06, k: 1.08 }[type] || 1.04;
      figure.scale.setScalar(boardScale);
      this.rig.add(figure);
      this.modelRoot = figure;

      this.weaponBase = figure.getObjectByName("Weapon") || null;
      this.weaponTip = figure.getObjectByName("WeaponTip") || null;
      this.secBones = {
        cape1: figure.getObjectByName("Cape1") || null,
        cape2: figure.getObjectByName("Cape2") || null,
        cape3: figure.getObjectByName("Cape3") || null,
        hair1: figure.getObjectByName("Hair1") || null,
        hair2: figure.getObjectByName("Hair2") || null,
        plumeL: figure.getObjectByName("PlumeL") || null,
        plumeR: figure.getObjectByName("PlumeR") || null,
        horseTail: figure.getObjectByName("HorseTail") || null,
        head: figure.getObjectByName("Head") || null,
      };

      this.mixer = new THREE.AnimationMixer(figure);
      for (const [poseKey, clip] of Object.entries(tpl.clips)) {
        this.actions[poseKey] = this.mixer.clipAction(clip);
      }
      this.setPose("idle", true);
      if (this.mixer) this.mixer.update(this.phaseSeed);
    } else {
      const fallback = buildFallbackWarrior(type, color);
      this.rig.add(fallback);
      this.modelRoot = fallback;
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

  getWeaponBaseWorldPosition(out = new THREE.Vector3()) {
    if (this.weaponBase) {
      this.root.updateMatrixWorld(true);
      return this.weaponBase.getWorldPosition(out);
    }
    return this.root.getWorldPosition(out).add(new THREE.Vector3(0, 0.95, 0));
  }

  setAnimSpeed(scale) {
    this.animSpeedScale = Math.max(0, scale);
  }

  update(time, dt) {
    this.poseTime += dt * this.animSpeedScale;
    if (this.mixer && this.pose !== "statue") {
      this.mixer.update(dt * this.animSpeedScale);

      // Additive real-time Highland Pass wind flutter on capes, plumes, hair & horse tail
      // Smoothly freezes as petrifyAmount -> 1 so fallen warriors turn to solid terracotta mid-breeze!
      const live = Math.max(0, 1 - this.petrifyAmount * 1.15);
      const sb = this.secBones;
      if (sb && live > 0.01) {
        const ph = time * 2.7 + this.phaseSeed * 4.3;
        const windAmp = (this.pose === "charge" ? 1.85 : this.pose === "walk" ? 1.35 : 1.0) * live;
        if (sb.cape1) {
          sb.cape1.rotation.x += Math.sin(ph) * 0.055 * windAmp;
          sb.cape1.rotation.z += Math.cos(ph * 0.85) * 0.035 * windAmp;
        }
        if (sb.cape2) {
          sb.cape2.rotation.x += Math.sin(ph - 0.95) * 0.085 * windAmp;
          sb.cape2.rotation.z += Math.cos(ph * 0.85 - 0.95) * 0.055 * windAmp;
        }
        if (sb.cape3) {
          sb.cape3.rotation.x += Math.sin(ph - 1.85) * 0.115 * windAmp;
          sb.cape3.rotation.z += Math.cos(ph * 0.85 - 1.85) * 0.075 * windAmp;
        }
        if (sb.hair1) sb.hair1.rotation.x += Math.sin(ph * 1.15 - 0.4) * 0.045 * windAmp;
        if (sb.hair2) sb.hair2.rotation.z += Math.cos(ph * 1.05 - 1.1) * 0.065 * windAmp;
        if (sb.plumeL) {
          sb.plumeL.rotation.x += Math.sin(ph * 1.45) * 0.075 * windAmp;
          sb.plumeL.rotation.z += Math.cos(ph * 1.1) * 0.045 * windAmp;
        }
        if (sb.plumeR) {
          sb.plumeR.rotation.x += Math.sin(ph * 1.45 + 0.5) * 0.075 * windAmp;
          sb.plumeR.rotation.z -= Math.cos(ph * 1.1 + 0.5) * 0.045 * windAmp;
        }
        if (sb.horseTail) {
          sb.horseTail.rotation.z += Math.sin(ph * 0.9) * 0.095 * windAmp;
        }
        // Subtle independent battlefield head-scan on Idle so all 32 warriors feel genuinely alive!
        if (sb.head && this.pose === "idle") {
          const scan = Math.sin(time * 0.62 + this.phaseSeed * 6.7);
          const scanSlow = Math.sin(time * 0.27 + this.phaseSeed * 11.3);
          sb.head.rotation.y += scan * scanSlow * 0.16 * live;
        }
      }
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
