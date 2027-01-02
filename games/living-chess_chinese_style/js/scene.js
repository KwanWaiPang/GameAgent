// Moonlit Ancient Chinese Great Wall Mountain Pass 3D Scene (云巅古关棋台)
// Features: PMREM IBL moonlit-firelight environment lighting, mirror-polished clearcoat White-Jade & Ink-Jade
// marble chessboard with inlaid gold grid lines, Great Wall battlements & upturned-eave watchtowers (敌楼飞檐),
// tripod bronze fire braziers with animated GLSL shader flames, waving war banners (漢 / 玄) & crimson pennants,
// sculpted craggy ink-wash mountain peaks, cratered full moon, drifting valley mist & golden embers,
// fallen terracotta statue galleries beside the board, and cinematic OrbitControls camera.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  createBannerTexture,
  createFortressStoneTexture,
  createJadeBoardTextures,
  createMistTexture,
  createMoonTexture,
  lcg,
} from "./textures.js";

export const SQ_SIZE = 1.6;
export const BOARD_HALF = SQ_SIZE * 4;

// Convert chess algebraic square ("e2") to world (x, z).
// White starts on ranks 1-2 (+Z side), Black on ranks 7-8 (-Z side).
export function squareToWorld(sq) {
  const file = sq.charCodeAt(0) - 97;
  const rank = parseInt(sq[1], 10) - 1;
  return new THREE.Vector3((file - 3.5) * SQ_SIZE, 0, (3.5 - rank) * SQ_SIZE);
}

export function worldToSquare(x, z) {
  const file = Math.floor(x / SQ_SIZE + 4);
  const rank = Math.floor(4 - z / SQ_SIZE);
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return String.fromCharCode(97 + file) + (rank + 1);
}

// Custom GLSL animated fire shader for authentic flickering brazier flames!
const FLAME_VERT = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    vec3 p = position;
    float h = clamp((p.y + 0.65) / 1.35, 0.0, 1.0);
    float swayX = sin(uTime * 6.5 + h * 4.5 + uSeed) * 0.12 * h * h;
    float swayZ = cos(uTime * 5.2 + h * 3.8 + uSeed * 1.7) * 0.10 * h * h;
    p.x += swayX;
    p.z += swayZ;
    p.xz *= 1.0 - h * 0.35;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
  }
`;

const FLAME_FRAG = /* glsl */ `
  uniform float uTime;
  uniform float uSeed;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }
  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    vec2 uv = vUv;
    float n1 = noise(vec2(uv.x * 5.0 + uSeed, uv.y * 4.2 - uTime * 3.4));
    float n2 = noise(vec2(uv.x * 11.0 - uSeed, uv.y * 8.5 - uTime * 6.2));
    float turb = n1 * 0.65 + n2 * 0.35;

    float edgeX = 1.0 - abs(uv.x * 2.0 - 1.0);
    float shape = smoothstep(0.05, 0.45, edgeX) * smoothstep(1.0, 0.12, uv.y);
    float flame = smoothstep(0.24, 0.78, shape + turb * 0.55 - uv.y * 0.42);
    if (flame < 0.03) discard;

    vec3 colOuter = vec3(0.95, 0.24, 0.04);
    vec3 colMid = vec3(1.0, 0.62, 0.14);
    vec3 colCore = vec3(1.0, 0.96, 0.76);
    float coreMask = smoothstep(0.42, 0.92, flame * (1.0 - uv.y * 0.65));
    vec3 col = mix(colOuter, colMid, smoothstep(0.15, 0.6, flame));
    col = mix(col, colCore, coreMask);
    gl_FragColor = vec4(col * 1.45, flame * 0.88);
  }
`;

export class ChinesePassScene {
  constructor(canvas) {
    this.canvas = canvas;
    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: "high-performance",
      });
    } catch {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: false,
        alpha: false,
      });
    }
    canvas.addEventListener("webglcontextlost", (ev) => {
      ev.preventDefault();
      console.warn("WebGL context lost — waiting for restore");
    });
    const coarse = matchMedia("(pointer: coarse)").matches;
    const low = coarse || (navigator.hardwareConcurrency || 8) <= 4;
    this.low = low;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.35 : 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.2;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0a111f);
    this.scene.fog = new THREE.FogExp2(0x0c1424, 0.0135);

    this.camera = new THREE.PerspectiveCamera(40, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 240);
    this.camera.position.set(0, 12.6, 15.0);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 5.5;
    this.controls.maxDistance = 30;
    this.controls.maxPolarAngle = Math.PI * 0.475;
    this.controls.minPolarAngle = 0.12;
    this.controls.enablePan = false;
    this.controls.target.set(0, 0.75, 0);

    this.flameMats = [];
    this.brazierLights = [];
    this.banners = [];
    this.mistClouds = [];
    this.warDrums = [];
    this.lanterns = [];
    this.beaconSmoke = [];
    this.sentinelClones = [];
    this.squareMeshes = new Map();
    this.highlightMeshes = new Map();
    this.statueGroup = new THREE.Group();
    this.scene.add(this.statueGroup);
    this.statueClones = [];
    this.fallenSlots = { w: 0, b: 0 };

    // Camera transition state
    this.camAnim = null;
    this.shakeAmount = 0;
    this.menuOrbit = true;
    this.sideView = "w";
    this.topView = false;

    this.envMap = this.buildMoonlitPassEnvironment();
    if (this.envMap) this.scene.environment = this.envMap;
    this.fortressStoneTex = createFortressStoneTexture(505);

    this.setupLighting();
    this.buildSkyAndMountains();
    this.buildFortressTerrace();
    this.buildWatchtowersAndWall();
    this.buildChineseMilitaryProps();
    this.buildBoard();
    this.buildParticles();

    window.addEventListener("resize", () => this.resize());
  }

  // Procedural PMREM HDR-style Moonlit Pass + Warm Brazier Firelight Environment Map
  // Gives real metallic specular gleams on gold lamellar armor, obsidian plates, blades, and mirror-jade tiles!
  buildMoonlitPassEnvironment() {
    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);

      const envScene = new THREE.Scene();
      envScene.background = new THREE.Color(0x0f1a2d);

      // Sky hemisphere dome gradient
      const domeGeo = new THREE.SphereGeometry(28, 24, 16);
      const domeMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        vertexShader: `varying vec3 vPos; void main() { vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
        fragmentShader: `
          varying vec3 vPos;
          void main() {
            vec3 d = normalize(vPos);
            float h = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
            vec3 ground = vec3(0.16, 0.12, 0.09);
            vec3 horizon = vec3(0.28, 0.34, 0.48);
            vec3 zenith = vec3(0.14, 0.24, 0.42);
            vec3 col = mix(ground, horizon, smoothstep(0.32, 0.52, h));
            col = mix(col, zenith, smoothstep(0.52, 0.92, h));
            // Luminous silver-blue moon light lobe
            vec3 moonDir = normalize(vec3(-0.32, 0.46, -0.82));
            float moonDot = max(0.0, dot(d, moonDir));
            col += vec3(1.9, 2.1, 2.6) * pow(moonDot, 16.0);
            col += vec3(0.45, 0.55, 0.78) * pow(moonDot, 3.0);
            // Soft warm imperial sky fill from front-right so faces & armor fronts catch rich golden luster
            vec3 keyDir = normalize(vec3(0.55, 0.55, 0.62));
            col += vec3(1.25, 0.98, 0.68) * pow(max(0.0, dot(d, keyDir)), 6.0);
            gl_FragColor = vec4(col, 1.0);
          }
        `,
      });
      envScene.add(new THREE.Mesh(domeGeo, domeMat));

      // Four warm fiery brazier reflection panels + crisp moonlit & front-rim studio strips
      // Gives gleaming razor-sharp specular highlights across obsidian & champagne-gold armor (like preview.jpg!)
      const warmMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.9, 1.35, 0.44) });
      for (const [x, y, z] of [[-12, 4.5, -10], [12, 4.5, -10], [-12, 4.5, 10], [12, 4.5, 10]]) {
        const p = new THREE.Mesh(new THREE.SphereGeometry(2.8, 12, 10), warmMat);
        p.position.set(x, y, z);
        envScene.add(p);
      }
      const rimMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 2.35, 3.1) });
      const overhead = new THREE.Mesh(new THREE.BoxGeometry(18, 0.6, 5), rimMat);
      overhead.position.set(0, 14, -5);
      envScene.add(overhead);
      const sideStripL = new THREE.Mesh(new THREE.BoxGeometry(0.8, 10, 14), rimMat);
      sideStripL.position.set(-16, 7, -2);
      envScene.add(sideStripL);
      const sideStripR = new THREE.Mesh(new THREE.BoxGeometry(0.8, 10, 14), warmMat);
      sideStripR.position.set(16, 7, 3);
      envScene.add(sideStripR);

      const rt = pmrem.fromScene(envScene, 0.032);
      domeGeo.dispose();
      domeMat.dispose();
      warmMat.dispose();
      rimMat.dispose();
      pmrem.dispose();
      return rt.texture;
    } catch (err) {
      console.warn("PMREM environment fallback:", err);
      return null;
    }
  }

  setupLighting() {
    this.hemi = new THREE.HemisphereLight(0x9ec2f5, 0x382214, 0.64);
    this.scene.add(this.hemi);

    // Crisp moonlit key light casting deep soft shadows across the marble chessboard
    this.moonLight = new THREE.DirectionalLight(0xd8e8ff, 1.92);
    this.moonLight.position.set(-10, 18, -14);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.mapSize.set(this.low ? 1024 : 2048, this.low ? 1024 : 2048);
    this.moonLight.shadow.camera.left = -13;
    this.moonLight.shadow.camera.right = 13;
    this.moonLight.shadow.camera.top = 13;
    this.moonLight.shadow.camera.bottom = -13;
    this.moonLight.shadow.camera.near = 2;
    this.moonLight.shadow.camera.far = 55;
    this.moonLight.shadow.bias = -0.00035;
    this.moonLight.shadow.normalBias = 0.02;
    this.scene.add(this.moonLight);

    // Warm golden front-right hero key so faces, silk robes, and champagne-gold armor gleam!
    this.warmKey = new THREE.DirectionalLight(0xffd292, 1.28);
    this.warmKey.position.set(11, 13, 13);
    this.scene.add(this.warmKey);

    // Strong cool opposite rim fill for crisp obsidian armor edge highlights (like preview.jpg!)
    this.rimFill = new THREE.DirectionalLight(0x98c6ff, 0.96);
    this.rimFill.position.set(12, 8.5, -14);
    this.scene.add(this.rimFill);

    // Dynamic duel/finisher clash flash light
    this.fxLight = new THREE.PointLight(0xffd284, 0, 16, 1.5);
    this.fxLight.position.set(0, 4, 0);
    this.scene.add(this.fxLight);
  }

  buildCraggyMountain(rad, height, seed) {
    const rnd = lcg(seed);
    const geo = new THREE.ConeGeometry(rad, height, 24, 14, true);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const colBase = new THREE.Color(0x101928);
    const colMid = new THREE.Color(0x1c2b40);
    const colPeak = new THREE.Color(0x4c607a);
    const tmp = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      let z = pos.getZ(i);
      const hNorm = (y + height * 0.5) / height; // 0 at base, 1 at peak
      const ang = Math.atan2(z, x);
      // Craggy Chinese ink-wash vertical ridge striations & jagged karst spires!
      const ridge =
        Math.sin(ang * 5.0 + seed) * 0.22 +
        Math.cos(ang * 9.0 - hNorm * 4.5 + seed * 0.7) * 0.14 +
        Math.sin(ang * 15.0 + hNorm * 7.0) * 0.06;
      const radialScale = 1.0 + ridge * (1.0 - hNorm * 0.45) + (rnd() - 0.5) * 0.05;
      x *= radialScale;
      z *= radialScale;
      // Stepped cliff shoulders
      y += Math.sin(hNorm * Math.PI * 3.0 + ang * 3.0) * height * 0.045 * (1.0 - hNorm);
      pos.setXYZ(i, x, y, z);

      tmp.copy(colBase).lerp(colMid, Math.min(1, hNorm * 1.4));
      if (hNorm > 0.62) {
        tmp.lerp(colPeak, (hNorm - 0.62) / 0.38 * 0.62);
      }
      colors[i * 3] = tmp.r;
      colors[i * 3 + 1] = tmp.g;
      colors[i * 3 + 2] = tmp.b;
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  buildSkyAndMountains() {
    // Photographic Cratered Full Moon (边关明月) + Atmospheric Halo
    const moonTex = createMoonTexture();
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(3.4, 32, 24),
      new THREE.MeshBasicMaterial({ map: moonTex, color: 0xfff8e8, fog: false })
    );
    moon.position.set(16, 22, -56);
    this.scene.add(moon);
    this.moonMesh = moon;

    for (const [rad, op, col] of [
      [5.2, 0.22, 0xd4e4ff],
      [8.2, 0.09, 0x8fb2e6],
    ]) {
      const halo = new THREE.Mesh(
        new THREE.SphereGeometry(rad, 24, 18),
        new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: op,
          depthWrite: false,
          blending: THREE.AdditiveBlending,
          fog: false,
        })
      );
      halo.position.copy(moon.position);
      this.scene.add(halo);
    }

    // Starfield
    const starCount = this.low ? 260 : 560;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 88 + Math.random() * 24;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r * 0.68 + 8;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe6efff, size: 0.3, transparent: true, opacity: 0.78, depthWrite: false, fog: false })
    );
    this.scene.add(this.stars);

    // Sculpted Craggy Chinese Ink-Wash Mountain Peaks (水墨奇峰)
    const mountainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.94,
      metalness: 0.04,
      flatShading: true,
    });
    const peaks = [
      [-38, -40, 17, 29, 101], [-22, -46, 15, 34, 202], [2, -48, 19, 28, 303], [26, -42, 16, 33, 404],
      [44, -22, 18, 26, 505], [44, 16, 17, 23, 606], [-44, -14, 18, 27, 707], [-40, 22, 16, 22, 808],
      [-16, 46, 20, 24, 909], [20, 48, 18, 25, 1010],
    ];
    for (const [px, pz, rad, h, seed] of peaks) {
      const m = new THREE.Mesh(this.buildCraggyMountain(rad, h, seed), mountainMat);
      m.position.set(px, h * 0.34 - 8.5, pz);
      m.rotation.y = seed * 0.37;
      this.scene.add(m);
    }

    // Layered Drifting Valley Mist & Nocturnal Clouds
    const mistTex = createMistTexture();
    const mistCoords = [
      [-22, 11, -36, 26, 0.34], [12, 14, -40, 30, 0.28], [28, 9, -30, 24, 0.32],
      [-28, 3, -24, 28, 0.26], [24, 2, -22, 26, 0.24], [0, 16, -46, 36, 0.22],
    ];
    for (const [cx, cy, cz, sz, op] of mistCoords) {
      const mat = new THREE.MeshBasicMaterial({
        map: mistTex,
        transparent: true,
        opacity: op,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(sz, sz * 0.45), mat);
      mesh.position.set(cx, cy, cz);
      mesh.lookAt(0, cy, 0);
      this.scene.add(mesh);
      this.mistClouds.push({ mesh, baseX: cx, baseZ: cz, seed: cx * 0.2 + cz });
    }

    // Valley sea of clouds far below the pass
    const cloud = new THREE.Mesh(
      new THREE.CircleGeometry(105, 40),
      new THREE.MeshBasicMaterial({ color: 0x162234, transparent: true, opacity: 0.62, depthWrite: false })
    );
    cloud.rotation.x = -Math.PI / 2;
    cloud.position.y = -4.9;
    this.scene.add(cloud);
  }

  // Sculpted Chinese Great Wall Watchtowers (敌楼) with curved upturned eaves (飞檐) + winding wall wings!
  buildWatchtowersAndWall() {
    const stoneTex = this.fortressStoneTex || createFortressStoneTexture(505);
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x6f675b,
      map: stoneTex.map,
      normalMap: stoneTex.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.92,
      metalness: 0.05,
    });
    const roofTileMat = new THREE.MeshStandardMaterial({
      color: 0x262e3a,
      roughness: 0.56,
      metalness: 0.22,
    });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x4d1d18, roughness: 0.68, metalness: 0.08 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xc99c4a, roughness: 0.34, metalness: 0.82 });
    const glowMat = new THREE.MeshBasicMaterial({ color: 0xffb85c });
    const pennantMat = new THREE.MeshStandardMaterial({
      color: 0x9e1c18,
      side: THREE.DoubleSide,
      roughness: 0.72,
      metalness: 0.08,
    });

    const addWatchtower = (x, y, z, rotY, sc = 1.0) => {
      const grp = new THREE.Group();
      grp.position.set(x, y, z);
      grp.rotation.y = rotY;
      grp.scale.setScalar(sc);
      this.scene.add(grp);

      // Sloped stone watchtower base (敌台)
      const base = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.2, 5.4, 4), stoneMat);
      base.rotation.y = Math.PI / 4;
      base.position.y = 2.7;
      grp.add(base);

      // Upper battlements around tower deck
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        for (let m = -1; m <= 1; m++) {
          const merlon = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.72, 0.42), stoneMat);
          const ox = m * 1.15;
          const oz = 1.85;
          merlon.position.set(
            ox * Math.cos(a) - oz * Math.sin(a),
            5.75,
            ox * Math.sin(a) + oz * Math.cos(a)
          );
          merlon.rotation.y = a;
          grp.add(merlon);
        }
      }

      // Warm glowing arched embrasure windows on front face
      for (const wx of [-0.85, 0.85]) {
        const win = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.2), glowMat);
        win.position.set(wx, 3.6, 1.95);
        grp.add(win);
      }

      // Traditional Chinese Wooden Pavilion Superstructure (箭楼木构)
      const hall = new THREE.Mesh(new THREE.BoxGeometry(2.7, 1.75, 2.5), woodMat);
      hall.position.y = 6.35;
      grp.add(hall);
      const hallGlow = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.65, 2.56), glowMat);
      hallGlow.position.y = 6.3;
      grp.add(hallGlow);

      // Sweeping Double-Eave Upturned Chinese Roof (重檐歇山飞檐顶)
      const addEave = (ey, w, h, d) => {
        const roof = new THREE.Mesh(new THREE.ConeGeometry(w, h, 4), roofTileMat);
        roof.rotation.y = Math.PI / 4;
        roof.position.y = ey;
        grp.add(roof);
        // Upturned corner eave tips
        for (let i = 0; i < 4; i++) {
          const a = (i * Math.PI) / 2 + Math.PI / 4;
          const tip = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 0.55), goldMat);
          tip.position.set(Math.cos(a) * w * 0.92, ey - h * 0.42 + 0.14, Math.sin(a) * w * 0.92);
          tip.rotation.y = -a;
          tip.rotation.z = 0.28;
          grp.add(tip);
        }
      };
      addEave(7.75, 3.25, 1.15, 3.0);
      addEave(8.75, 2.25, 0.95, 2.1);

      // Roof ridge beam & golden finial
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.2, 0.18), goldMat);
      ridge.position.y = 9.25;
      grp.add(ridge);

      // Fluttering crimson war pennant atop watchtower
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.8, 6), goldMat);
      pole.position.set(1.6, 7.6, 1.4);
      grp.add(pole);
      const flagGeo = new THREE.PlaneGeometry(1.4, 0.85, 4, 2);
      const flag = new THREE.Mesh(flagGeo, pennantMat);
      flag.position.set(2.3, 8.55, 1.4);
      grp.add(flag);
      this.banners.push({ mesh: flag, basePos: flagGeo.attributes.position.array.slice(), seed: x + z * 0.5, horizontal: true });
    };

    // Place scenic watchtowers on the flanking mountain ridges
    addWatchtower(-19.5, -1.6, -18.5, 0.45, 1.18);
    addWatchtower(20.5, -1.2, -19.0, -0.45, 1.15);
    addWatchtower(-24.0, -2.4, 14.0, 1.2, 0.95);
    addWatchtower(24.0, -2.4, 14.0, -1.2, 0.95);

    // Winding Great Wall wings connecting courtyard terrace to the watchtowers!
    for (const [x1, z1, x2, z2] of [
      [-11.5, -10.5, -19.5, -18.5],
      [11.5, -10.5, 20.5, -19.0],
      [-19.5, -18.5, -31.0, -27.0],
      [20.5, -19.0, 32.0, -26.5],
    ]) {
      const len = Math.hypot(x2 - x1, z2 - z1);
      const midX = (x1 + x2) * 0.5;
      const midZ = (z1 + z2) * 0.5;
      const ang = Math.atan2(x2 - x1, z2 - z1);
      const seg = new THREE.Mesh(new THREE.BoxGeometry(1.6, 3.6, len), stoneMat);
      seg.position.set(midX, -0.8, midZ);
      seg.rotation.y = ang;
      this.scene.add(seg);
    }

    // Distant Great Wall Beacon Signal Towers (边关烽火台 + 狼烟烽火) on misty mountain ridges!
    for (const [bx, by, bz] of [[-32, 3.5, -34], [34, 4.2, -32]]) {
      const bGrp = new THREE.Group();
      bGrp.position.set(bx, by, bz);
      this.scene.add(bGrp);
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 2.2, 4.5, 4), stoneMat);
      tower.rotation.y = Math.PI / 4;
      tower.position.y = 2.2;
      bGrp.add(tower);
      const glow = new THREE.Mesh(
        new THREE.SphereGeometry(0.95, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0xff7824, fog: false })
      );
      glow.position.y = 4.9;
      bGrp.add(glow);
      // Rising wolf-smoke beacon puffs (狼烟)
      for (let i = 0; i < 4; i++) {
        const puff = new THREE.Mesh(
          new THREE.SphereGeometry(0.9 + i * 0.35, 8, 6),
          new THREE.MeshBasicMaterial({ color: 0x3b4252, transparent: true, opacity: 0.28 - i * 0.05, depthWrite: false })
        );
        puff.position.set(0, 6.2 + i * 2.1, 0);
        bGrp.add(puff);
        this.beaconSmoke.push({ mesh: puff, baseY: 6.2 + i * 2.1, idx: i, seed: bx + i });
      }
    }
  }

  // Authentic Ancient Chinese Military Courtyard Props:
  // Ox-Hide War Drums (牛皮大战鼓台), Weapon Racks (兵器架), & Swaying Fortress Lanterns (城楼赤金战灯)!
  buildChineseMilitaryProps() {
    const lacquerMat = new THREE.MeshPhysicalMaterial({
      color: 0x6b1412,
      roughness: 0.34,
      metalness: 0.14,
      clearcoat: 0.55,
      envMapIntensity: 1.2,
    });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x331c13, roughness: 0.72, metalness: 0.08 });
    const bronzeMat = new THREE.MeshPhysicalMaterial({
      color: 0xd2a44c,
      roughness: 0.26,
      metalness: 0.88,
      clearcoat: 0.35,
      envMapIntensity: 1.6,
    });
    const steelMat = new THREE.MeshPhysicalMaterial({ color: 0xdce4ec, roughness: 0.16, metalness: 0.94, envMapIntensity: 1.8 });
    const tasselMat = new THREE.MeshStandardMaterial({ color: 0xc22820, roughness: 0.65, metalness: 0.05 });

    // Painted ox-hide war drumhead texture with golden imperial dragon-swirl motif
    const drumCanvas = document.createElement("canvas");
    drumCanvas.width = drumCanvas.height = 256;
    const dg = drumCanvas.getContext("2d");
    const radG = dg.createRadialGradient(128, 128, 16, 128, 128, 124);
    radG.addColorStop(0, "#ead9b4");
    radG.addColorStop(0.75, "#ccb07c");
    radG.addColorStop(1, "#8d6d40");
    dg.fillStyle = radG;
    dg.fillRect(0, 0, 256, 256);
    dg.strokeStyle = "#8a1e18";
    dg.lineWidth = 8;
    dg.beginPath();
    dg.arc(128, 128, 102, 0, Math.PI * 2);
    dg.stroke();
    dg.lineWidth = 4;
    dg.beginPath();
    dg.arc(128, 128, 62, 0, Math.PI * 2);
    dg.stroke();
    dg.fillStyle = "#7c1814";
    dg.font = '700 84px "ZCOOL XiaoWei", "Noto Serif SC", serif';
    dg.textAlign = "center";
    dg.textBaseline = "middle";
    dg.fillText("戰", 128, 132);
    const drumHeadTex = new THREE.CanvasTexture(drumCanvas);
    drumHeadTex.colorSpace = THREE.SRGBColorSpace;
    const drumHeadMat = new THREE.MeshStandardMaterial({ map: drumHeadTex, roughness: 0.72, metalness: 0.05 });

    // Barrel drum body profile
    const barrelPts = [
      new THREE.Vector2(0.56, -0.42),
      new THREE.Vector2(0.68, -0.22),
      new THREE.Vector2(0.72, 0.0),
      new THREE.Vector2(0.68, 0.22),
      new THREE.Vector2(0.56, 0.42),
    ];
    const barrelGeo = new THREE.LatheGeometry(barrelPts, 20);
    const headGeo = new THREE.CircleGeometry(0.56, 20);

    // 1. Four Imperial War Drums on Carved Lacquer Trestles (四方点将大战鼓!)
    const drumCoords = [
      [-6.8, -9.1, 0.22],
      [6.8, -9.1, -0.22],
      [-6.8, 9.1, Math.PI - 0.22],
      [6.8, 9.1, Math.PI + 0.22],
    ];
    for (const [dx, dz, rotY] of drumCoords) {
      const grp = new THREE.Group();
      grp.position.set(dx, -0.22, dz);
      grp.rotation.y = rotY;
      this.scene.add(grp);

      // Carved lacquer wooden trestle frame
      for (const sx of [-0.62, 0.62]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.85, 0.14), darkWoodMat);
        post.position.set(sx, 0.92, 0);
        post.castShadow = true;
        grp.add(post);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.95), darkWoodMat);
        foot.position.set(sx, 0.07, 0);
        grp.add(foot);
      }
      const cross = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.12, 0.14), lacquerMat);
      cross.position.set(0, 1.82, 0);
      grp.add(cross);

      // Drum body assembly (pulses when audio war drums strike!)
      const drumPivot = new THREE.Group();
      drumPivot.position.set(0, 1.18, 0);
      drumPivot.rotation.x = Math.PI / 2;
      grp.add(drumPivot);

      const body = new THREE.Mesh(barrelGeo, lacquerMat);
      body.castShadow = true;
      drumPivot.add(body);
      for (const [hy, rotX] of [[0.42, -Math.PI / 2], [-0.42, Math.PI / 2]]) {
        const hd = new THREE.Mesh(headGeo, drumHeadMat);
        hd.position.y = hy;
        hd.rotation.x = rotX;
        drumPivot.add(hd);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.032, 8, 20), bronzeMat);
        rim.position.y = hy;
        rim.rotation.x = Math.PI / 2;
        drumPivot.add(rim);
      }
      this.warDrums.push({ pivot: drumPivot, pulse: 0 });
    }

    // 2. Two Traditional Ancient Chinese Weapon Racks (营门兵器架: 红缨枪 + 方天戟 + 团牌)
    for (const [rx, ryRot] of [[-10.45, Math.PI / 2], [10.45, -Math.PI / 2]]) {
      const rack = new THREE.Group();
      rack.position.set(rx, -0.22, 0);
      rack.rotation.y = ryRot;
      this.scene.add(rack);

      for (const px of [-1.25, 1.25]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 1.65, 0.11), darkWoodMat);
        post.position.set(px, 0.82, 0);
        rack.add(post);
        const base = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.68), darkWoodMat);
        base.position.set(px, 0.06, 0);
        rack.add(base);
      }
      for (const by of [0.42, 1.38]) {
        const bar = new THREE.Mesh(new THREE.BoxGeometry(2.7, 0.09, 0.08), lacquerMat);
        bar.position.set(0, by, 0);
        rack.add(bar);
      }
      // 5 arrayed spears & halberds resting upright on the rack
      for (let i = -2; i <= 2; i++) {
        const sx = i * 0.48;
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.026, 2.75, 6), darkWoodMat);
        shaft.position.set(sx, 1.42, 0.06);
        shaft.rotation.x = -0.08;
        rack.add(shaft);
        const tip = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.36, 4), steelMat);
        tip.position.set(sx, 2.94, -0.05);
        rack.add(tip);
        const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.16, 8), tasselMat);
        tuft.rotation.x = Math.PI;
        tuft.position.set(sx, 2.72, -0.03);
        rack.add(tuft);
      }
    }

    // 3. Eight Hanging Swaying Chinese Fortress War Lanterns (城楼赤金战灯)
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xffa644 });
    const lanternRedMat = new THREE.MeshStandardMaterial({
      color: 0xb82218,
      emissive: 0xd94218,
      emissiveIntensity: 0.95,
      roughness: 0.45,
    });
    const lanternCoords = [
      [-4.2, -9.9], [4.2, -9.9], [-4.2, 9.9], [4.2, 9.9],
      [-10.9, -2.5], [-10.9, 2.5], [10.9, -2.5], [10.9, 2.5],
    ];
    for (const [lx, lz] of lanternCoords) {
      const post = new THREE.Group();
      post.position.set(lx, 1.2, lz);
      this.scene.add(post);

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.15, 6), darkWoodMat);
      pole.position.y = 1.05;
      post.add(pole);

      // Hanging lantern pivot that sways smoothly in the mountain wind!
      const swing = new THREE.Group();
      swing.position.set(0, 2.08, 0);
      post.add(swing);

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.44, 6), lanternRedMat);
      body.position.y = -0.34;
      swing.add(body);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), lanternMat);
      core.position.y = -0.34;
      swing.add(core);
      const capTop = new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.14, 6), bronzeMat);
      capTop.position.y = -0.10;
      swing.add(capTop);
      const capBot = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.14, 0.06, 6), bronzeMat);
      capBot.position.y = -0.58;
      swing.add(capBot);
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.055, 0.24, 6), tasselMat);
      tassel.position.y = -0.74;
      swing.add(tassel);

      this.lanterns.push({ pivot: swing, seed: lx * 0.6 + lz * 0.4 });
    }
  }

  // Place 4 monumental sculpted Qin Terracotta Sentinel Guardians along the outer fortress battlements (matching preview.jpg!)
  populateGuardSentinels(WarriorClass) {
    if (this.sentinelClones.length) return;
    try {
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x524c44, roughness: 0.92, metalness: 0.05 });
      const specs = [
        ["r", "w", -10.1, -6.9, 0.6],
        ["r", "b", 10.1, -6.9, -0.6],
        ["p", "w", -10.1, 6.9, Math.PI - 0.6],
        ["p", "b", 10.1, 6.9, Math.PI + 0.6],
      ];
      for (const [type, col, x, z, ry] of specs) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.48, 1.15), stoneMat);
        plinth.position.set(x, -0.02, z);
        plinth.castShadow = true;
        plinth.receiveShadow = true;
        this.scene.add(plinth);

        const temp = new WarriorClass(type, col, null);
        const statue = temp.toStatueClone();
        temp.dispose?.();
        statue.root.position.set(x, 0.22, z);
        statue.root.rotation.y = ry;
        statue.root.scale.setScalar(1.06);
        this.scene.add(statue.root);
        this.sentinelClones.push(statue);
      }
    } catch (err) {
      console.warn("Guard sentinels fallback:", err);
    }
  }

  pulseWarDrums(power = 0.7) {
    for (const d of this.warDrums) {
      d.pulse = Math.max(d.pulse, Math.min(1, power));
    }
  }

  buildFortressTerrace() {
    const stoneTex = this.fortressStoneTex || createFortressStoneTexture(505);
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x7a7164,
      map: stoneTex.map,
      normalMap: stoneTex.normalMap,
      normalScale: new THREE.Vector2(1.1, 1.1),
      roughness: 0.88,
      metalness: 0.06,
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: 0x45403a,
      map: stoneTex.map,
      normalMap: stoneTex.normalMap,
      roughness: 0.92,
      metalness: 0.06,
    });
    const bronzeMat = new THREE.MeshPhysicalMaterial({
      color: 0x8f6e3d,
      roughness: 0.34,
      metalness: 0.84,
      clearcoat: 0.25,
      envMapIntensity: 1.4,
    });

    // Main stone fortress courtyard terrace
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(24, 3.2, 22), stoneMat);
    terrace.position.y = -1.85;
    terrace.receiveShadow = true;
    this.scene.add(terrace);

    // Raised carved stone platform supporting the fallen statue galleries & chessboard
    const dais = new THREE.Mesh(new THREE.BoxGeometry(19.8, 0.35, 16.6), darkStoneMat);
    dais.position.y = -0.35;
    dais.receiveShadow = true;
    this.scene.add(dais);

    // Great Wall style perimeter battlements (城墙与女墙垛口)
    const addWallSide = (x, z, len, rotY) => {
      const grp = new THREE.Group();
      grp.position.set(x, -0.25, z);
      grp.rotation.y = rotY;
      this.scene.add(grp);

      const base = new THREE.Mesh(new THREE.BoxGeometry(len, 1.38, 0.98), stoneMat);
      base.position.y = 0.66;
      base.castShadow = true;
      base.receiveShadow = true;
      grp.add(base);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(len + 0.1, 0.12, 1.12), darkStoneMat);
      cap.position.y = 1.36;
      grp.add(cap);

      const count = Math.floor(len / 1.75);
      for (let i = 0; i < count; i++) {
        const mx = -len * 0.5 + (i + 0.5) * (len / count);
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.82, 0.98), stoneMat);
        merlon.position.set(mx, 1.76, 0);
        merlon.castShadow = true;
        merlon.receiveShadow = true;
        grp.add(merlon);
      }
    };
    addWallSide(0, -10.5, 23.6, 0);
    addWallSide(0, 10.5, 23.6, Math.PI);
    addWallSide(-11.5, 0, 21.4, Math.PI / 2);
    addWallSide(11.5, 0, 21.4, -Math.PI / 2);

    // Four Sculpted Tripod Bronze Fire Braziers (青铜三足烽火鼎) + Animated GLSL Shader Flames!
    const cauldronProfile = [
      new THREE.Vector2(0.01, 0.0),
      new THREE.Vector2(0.36, 0.04),
      new THREE.Vector2(0.62, 0.18),
      new THREE.Vector2(0.74, 0.42),
      new THREE.Vector2(0.84, 0.58),
      new THREE.Vector2(0.78, 0.62),
      new THREE.Vector2(0.64, 0.52),
    ];
    const cauldronGeo = new THREE.LatheGeometry(cauldronProfile, 20);
    const brazierCoords = [
      [-9.6, -8.8], [9.6, -8.8], [-9.6, 8.8], [9.6, 8.8],
    ];
    for (const [bx, bz] of brazierCoords) {
      const grp = new THREE.Group();
      grp.position.set(bx, -0.25, bz);
      this.scene.add(grp);

      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.82, 0.92, 8), darkStoneMat);
      ped.position.y = 0.46;
      ped.castShadow = true;
      grp.add(ped);

      // 3 sculpted tripod bronze ding legs (鼎足)
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 0.58, 8), bronzeMat);
        leg.position.set(Math.cos(a) * 0.44, 1.15, Math.sin(a) * 0.44);
        leg.rotation.z = -Math.cos(a) * 0.18;
        leg.rotation.x = Math.sin(a) * 0.18;
        grp.add(leg);
      }

      const bowl = new THREE.Mesh(cauldronGeo, bronzeMat);
      bowl.position.y = 1.24;
      bowl.castShadow = true;
      grp.add(bowl);

      // Twin bronze ding ear handles
      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 16), bronzeMat);
        ear.position.set(s * 0.82, 1.82, 0);
        grp.add(ear);
      }

      const embers = new THREE.Mesh(
        new THREE.SphereGeometry(0.58, 14, 8),
        new THREE.MeshBasicMaterial({ color: 0xff6218 })
      );
      embers.scale.y = 0.34;
      embers.position.y = 1.76;
      grp.add(embers);

      // Crossed animated GLSL shader flame planes (volumetric fire from every camera angle!)
      const seed = bx * 0.7 + bz;
      const flameMat = new THREE.ShaderMaterial({
        uniforms: { uTime: { value: 0 }, uSeed: { value: seed } },
        vertexShader: FLAME_VERT,
        fragmentShader: FLAME_FRAG,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      });
      this.flameMats.push(flameMat);
      for (let k = 0; k < 3; k++) {
        const fp = new THREE.Mesh(new THREE.PlaneGeometry(1.18, 1.65, 4, 8), flameMat);
        fp.position.y = 2.48;
        fp.rotation.y = (k / 3) * Math.PI;
        grp.add(fp);
      }

      const pt = new THREE.PointLight(0xff8a30, 20, 20, 1.55);
      pt.position.set(bx, 3.05, bz);
      this.scene.add(pt);
      this.brazierLights.push({ light: pt, base: 20, seed });
    }

    // Four Tall Ancient Chinese War Banners (漢 / 玄 战旗) flanking the battlefield
    const whiteBannerTex = createBannerTexture("漢", "#184634", "#dfb65e", "#f7edd2");
    const blackBannerTex = createBannerTexture("玄", "#691616", "#cf9240", "#f7e2be");
    const bannerSpecs = [
      [-9.9, 4.6, whiteBannerTex, 0.32],
      [9.9, 4.6, whiteBannerTex, -0.32],
      [-9.9, -4.6, blackBannerTex, 0.32],
      [9.9, -4.6, blackBannerTex, -0.32],
    ];
    for (const [x, z, tex, ry] of bannerSpecs) {
      const pole = new THREE.Group();
      pole.position.set(x, -0.25, z);
      pole.rotation.y = ry;
      this.scene.add(pole);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 6.4, 10), bronzeMat);
      shaft.position.y = 3.2;
      pole.add(shaft);

      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 1.48, 8), bronzeMat);
      crossbar.rotation.z = Math.PI / 2;
      crossbar.position.set(0, 5.9, 0);
      pole.add(crossbar);

      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.48, 8), bronzeMat);
      finial.position.y = 6.52;
      pole.add(finial);

      const clothGeo = new THREE.PlaneGeometry(1.25, 2.8, 5, 12);
      const clothMat = new THREE.MeshStandardMaterial({
        map: tex,
        side: THREE.DoubleSide,
        roughness: 0.72,
        metalness: 0.1,
      });
      const cloth = new THREE.Mesh(clothGeo, clothMat);
      cloth.position.set(0, 4.46, 0.05);
      pole.add(cloth);
      this.banners.push({ mesh: cloth, basePos: clothGeo.attributes.position.array.slice(), seed: x + z, horizontal: false });
    }
  }

  buildBoard() {
    const jade = createJadeBoardTextures();
    // Mirror-polished clearcoat marble/jade chessboard tiles (reflects moonlight & firelight like preview.jpg!)
    const lightMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: jade.light.map,
      normalMap: jade.light.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.17,
      metalness: 0.06,
      clearcoat: 0.95,
      clearcoatRoughness: 0.08,
      envMapIntensity: 1.55,
    });
    const darkMat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: jade.dark.map,
      normalMap: jade.dark.normalMap,
      normalScale: new THREE.Vector2(0.28, 0.28),
      roughness: 0.15,
      metalness: 0.12,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.75,
    });
    const frameMat = new THREE.MeshPhysicalMaterial({
      color: 0x2d1b12,
      roughness: 0.42,
      metalness: 0.25,
      clearcoat: 0.45,
      envMapIntensity: 1.2,
    });
    const goldTrimMat = new THREE.MeshPhysicalMaterial({
      color: 0xd9af58,
      roughness: 0.22,
      metalness: 0.9,
      clearcoat: 0.4,
      envMapIntensity: 1.75,
    });

    // Outer lacquered rosewood & gilded bronze board frame
    const outerSize = SQ_SIZE * 8 + 1.15;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(outerSize, 0.34, outerSize), frameMat);
    frame.position.y = -0.18;
    frame.receiveShadow = true;
    this.scene.add(frame);

    // Gilded bronze border rails + 4 ornate corner finials
    const railLen = SQ_SIZE * 8 + 0.18;
    for (const [rx, rz, w, d] of [
      [0, -railLen / 2, railLen + 0.14, 0.12],
      [0, railLen / 2, railLen + 0.14, 0.12],
      [-railLen / 2, 0, 0.12, railLen],
      [railLen / 2, 0, 0.12, railLen],
    ]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, d), goldTrimMat);
      rail.position.set(rx, 0.01, rz);
      this.scene.add(rail);
    }
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const corner = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.42), goldTrimMat);
        corner.position.set(sx * (outerSize * 0.5 - 0.16), 0.02, sz * (outerSize * 0.5 - 0.16));
        this.scene.add(corner);
      }
    }

    // Gleaming Recessed Gilded Bronze Grid Seams between all 64 squares!
    const seamMat = goldTrimMat;
    const fullSpan = SQ_SIZE * 8;
    for (let i = 1; i < 8; i++) {
      const off = (i - 4) * SQ_SIZE;
      const barX = new THREE.Mesh(new THREE.BoxGeometry(fullSpan, 0.02, 0.026), seamMat);
      barX.position.set(0, -0.004, off);
      this.scene.add(barX);
      const barZ = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.02, fullSpan), seamMat);
      barZ.position.set(off, -0.004, 0);
      this.scene.add(barZ);
    }

    // 64 Individual Mirror-Polished Jade Tiles (with natural per-tile marble rotation) + Interactive Highlight Pads
    const tileGeo = new THREE.BoxGeometry(SQ_SIZE - 0.028, 0.14, SQ_SIZE - 0.028);
    const ringGeo = new THREE.PlaneGeometry(SQ_SIZE * 0.88, SQ_SIZE * 0.88);
    for (let rank = 1; rank <= 8; rank++) {
      for (let f = 0; f < 8; f++) {
        const sq = String.fromCharCode(97 + f) + rank;
        const pos = squareToWorld(sq);
        const isLight = (f + rank) % 2 === 0;
        const tile = new THREE.Mesh(tileGeo, isLight ? lightMat : darkMat);
        tile.position.set(pos.x, -0.07, pos.z);
        // Natural stone-cut grain rotation so adjacent squares never look cloned
        tile.rotation.y = ((f * 3 + rank * 7) % 4) * (Math.PI * 0.5);
        tile.receiveShadow = true;
        tile.userData.square = sq;
        this.scene.add(tile);
        this.squareMeshes.set(sq, tile);

        const hlMat = new THREE.MeshBasicMaterial({
          color: 0x3fd69a,
          transparent: true,
          opacity: 0,
          depthWrite: false,
        });
        const hl = new THREE.Mesh(ringGeo, hlMat);
        hl.rotation.x = -Math.PI / 2;
        hl.position.set(pos.x, 0.012, pos.z);
        hl.userData.square = sq;
        this.scene.add(hl);
        this.highlightMeshes.set(sq, hl);
      }
    }

    // Carved stone ledges along left & right sides where fallen terracotta statues stand
    const galleryMat = new THREE.MeshStandardMaterial({ color: 0x3a3630, roughness: 0.86, metalness: 0.08 });
    for (const sx of [-8.25, 8.25]) {
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.22, 14.0), galleryMat);
      ledge.position.set(sx, -0.14, 0);
      ledge.receiveShadow = true;
      this.scene.add(ledge);
    }
  }

  buildParticles() {
    // Drifting golden lantern embers & nocturnal pass motes
    const count = this.low ? 110 : 220;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 24;
      pos[i * 3 + 1] = 0.4 + Math.random() * 11;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 22;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    this.embers = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: 0xffc876,
        size: 0.085,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    this.scene.add(this.embers);
  }

  setHighlights({
    selected = null,
    moves = [],
    captures = [],
    lastMove = null,
    checkSq = null,
    hint = null,
    cursor = null,
  }) {
    for (const hl of this.highlightMeshes.values()) {
      hl.material.opacity = 0;
    }
    const paint = (sq, hex, opacity) => {
      if (!sq) return;
      const hl = this.highlightMeshes.get(sq);
      if (!hl) return;
      hl.material.color.setHex(hex);
      hl.material.opacity = opacity;
    };
    if (lastMove) {
      paint(lastMove.from, 0xd8a84e, 0.24);
      paint(lastMove.to, 0xf2c665, 0.34);
    }
    if (hint) {
      paint(hint.from, 0x52c7f2, 0.42);
      paint(hint.to, 0x52c7f2, 0.52);
    }
    if (cursor) {
      paint(cursor, 0xf8e7b6, 0.28);
    }
    for (const sq of moves) paint(sq, 0x35c98e, 0.42);
    for (const sq of captures) paint(sq, 0xe84232, 0.56);
    if (selected) paint(selected, 0xffd76e, 0.62);
    if (checkSq) paint(checkSq, 0xff2b20, 0.72);
  }

  addFallenStatue(warrior) {
    const statue = warrior.toStatueClone();
    const color = warrior.color;
    const idx = this.fallenSlots[color]++;
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const sideSign = color === "w" ? -1 : 1;
    const x = sideSign * (7.65 + col * 1.15);
    const z = -5.6 + row * 1.55;
    statue.root.position.set(x, -0.03, z);
    statue.root.rotation.y = sideSign > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    this.statueGroup.add(statue.root);
    this.statueClones.push(statue);
    return statue;
  }

  clearFallenStatues() {
    for (const s of this.statueClones) {
      this.statueGroup.remove(s.root);
      s.dispose?.();
    }
    this.statueClones.length = 0;
    while (this.statueGroup.children.length) {
      this.statueGroup.remove(this.statueGroup.children[0]);
    }
    this.fallenSlots = { w: 0, b: 0 };
  }

  getDefaultCameraPose(side = this.sideView, top = this.topView) {
    const sign = side === "w" ? 1 : -1;
    if (top) {
      return {
        pos: new THREE.Vector3(0, 19.2, sign * 2.2),
        target: new THREE.Vector3(0, 0, 0),
      };
    }
    return {
      pos: new THREE.Vector3(0, 11.8, sign * 14.5),
      target: new THREE.Vector3(0, 0.65, 0),
    };
  }

  moveCameraTo(pos, target, duration = 0.75) {
    this.camAnim = {
      t: 0,
      dur: Math.max(0.05, duration),
      fromPos: this.camera.position.clone(),
      fromTarget: this.controls.target.clone(),
      toPos: pos.clone(),
      toTarget: target.clone(),
    };
  }

  resetCamera(duration = 0.65) {
    const pose = this.getDefaultCameraPose();
    this.moveCameraTo(pose.pos, pose.target, duration);
  }

  setSideView(side, immediate = false) {
    this.sideView = side === "b" ? "b" : "w";
    const pose = this.getDefaultCameraPose();
    if (immediate) {
      this.camAnim = null;
      this.camera.position.copy(pose.pos);
      this.controls.target.copy(pose.target);
    } else {
      this.moveCameraTo(pose.pos, pose.target, 0.75);
    }
  }

  setTopView(on) {
    this.topView = !!on;
    this.resetCamera(0.6);
  }

  setMenuOrbit(on) {
    this.menuOrbit = !!on;
    this.controls.enabled = !on;
  }

  setAtmosphere({ fogTint = 0x0c1424, exposure = 1.2, moonIntensity = 1.65, warmIntensity = 1.15, bgHex = 0x0a111f }) {
    this.scene.background.setHex(bgHex);
    this.scene.fog.color.setHex(fogTint);
    this.renderer.toneMappingExposure = exposure;
    this.moonLight.intensity = moonIntensity;
    this.warmKey.intensity = warmIntensity;
  }

  addShake(amount) {
    this.shakeAmount = Math.max(this.shakeAmount, amount);
  }

  resize() {
    const w = window.innerWidth;
    const h = Math.max(1, window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }

  update(time, dt) {
    // Animate GLSL fire shaders + flickering bronze fire braziers
    for (const fm of this.flameMats) {
      fm.uniforms.uTime.value = time;
    }
    for (const b of this.brazierLights) {
      b.light.intensity = b.base + Math.sin(time * 8.6 + b.seed) * 3.4 + Math.cos(time * 16.2 + b.seed) * 1.6;
    }

    // Wind ripple on Chinese war banners & watchtower pennants
    for (const b of this.banners) {
      const attr = b.mesh.geometry.attributes.position;
      const arr = attr.array;
      const base = b.basePos;
      for (let i = 0; i < arr.length; i += 3) {
        if (b.horizontal) {
          const x = base[i];
          const hang = Math.max(0, (x + 0.7) / 1.4);
          arr[i + 2] = base[i + 2] + Math.sin(time * 5.2 - x * 2.8 + b.seed) * 0.2 * hang;
        } else {
          const y = base[i + 1];
          const hang = Math.max(0, (1.4 - y) / 2.8);
          arr[i + 2] = base[i + 2] + Math.sin(time * 2.9 + y * 1.8 + b.seed) * 0.24 * hang;
        }
      }
      attr.needsUpdate = true;
    }

    // Gentle drift of moonlit clouds
    for (const c of this.mistClouds) {
      c.mesh.position.x = c.baseX + Math.sin(time * 0.08 + c.seed) * 2.8;
    }

    // Swaying fortress lanterns & rising beacon tower wolf-smoke (狼烟)
    for (const l of this.lanterns) {
      l.pivot.rotation.z = Math.sin(time * 2.1 + l.seed) * 0.09;
      l.pivot.rotation.x = Math.cos(time * 1.7 + l.seed) * 0.06;
    }
    for (const s of this.beaconSmoke) {
      const cyc = ((time * 0.35 + s.idx * 0.25) % 1.0);
      s.mesh.position.y = 5.4 + cyc * 9.5;
      s.mesh.position.x = Math.sin(time * 0.7 + s.seed) * (0.6 + cyc * 1.8);
      s.mesh.scale.setScalar(0.75 + cyc * 1.35);
    }
    // Resonating 3D fortress war drums on drum beats!
    for (const d of this.warDrums) {
      if (d.pulse > 0.005) {
        const sc = 1 + d.pulse * 0.11;
        d.pivot.scale.set(sc, 1 + d.pulse * 0.05, sc);
        d.pulse *= Math.exp(-14 * dt);
      } else {
        d.pivot.scale.set(1, 1, 1);
      }
    }

    // Gently rising golden embers
    if (this.embers) {
      const pos = this.embers.geometry.attributes.position;
      const arr = pos.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += dt * (0.3 + (i % 5) * 0.06);
        arr[i] += Math.sin(time * 0.8 + i) * dt * 0.16;
        if (arr[i + 1] > 11.5) arr[i + 1] = 0.2;
      }
      pos.needsUpdate = true;
    }

    // Menu cinematic slow hero orbit vs active game controls
    if (this.menuOrbit) {
      const a = time * 0.13;
      this.camera.position.set(Math.sin(a) * 13.8 + 2.2, 7.6 + Math.sin(time * 0.32) * 0.55, Math.cos(a) * 13.8);
      this.controls.target.set(-1.4, 0.95, 0);
      this.camera.lookAt(this.controls.target);
    } else if (this.camAnim) {
      this.camAnim.t += dt;
      const u = Math.min(1, this.camAnim.t / this.camAnim.dur);
      const ease = u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
      this.camera.position.lerpVectors(this.camAnim.fromPos, this.camAnim.toPos, ease);
      this.controls.target.lerpVectors(this.camAnim.fromTarget, this.camAnim.toTarget, ease);
      this.controls.update();
      if (u >= 1) this.camAnim = null;
    } else {
      this.controls.update();
    }

    // Camera impact shake decay
    if (this.shakeAmount > 0.002) {
      const s = this.shakeAmount;
      this.camera.position.x += (Math.random() - 0.5) * s;
      this.camera.position.y += (Math.random() - 0.5) * s * 0.8;
      this.shakeAmount *= Math.exp(-9 * dt);
    } else {
      this.shakeAmount = 0;
    }
  }

  render() {
    this.renderer.render(this.scene, this.camera);
  }
}
