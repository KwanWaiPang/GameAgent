// Moonlit Ancient Chinese Mountain Pass 3D Scene (云巅古关棋台)
// Features: polished White-Jade & Ink-Jade marble chessboard, carved bronze cloud frame,
// Great Wall battlements, flickering bronze fire braziers, waving war banners (漢 / 玄),
// misty ink-wash mountain peaks, luminous full moon, drifting ember/snow particles,
// fallen terracotta statue galleries beside the board, and smooth cinematic OrbitControls camera.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import {
  createBannerTexture,
  createFortressStoneTexture,
  createJadeBoardTextures,
} from "./textures.js";

export const SQ_SIZE = 1.6;
export const BOARD_HALF = SQ_SIZE * 4;

// Convert chess algebraic square ("e2") to world (x, z).
// White starts on ranks 1–2 (+Z side), Black on ranks 7–8 (-Z side).
export function squareToWorld(sq) {
  const file = sq.charCodeAt(0) - 97; // a=0..h=7
  const rank = parseInt(sq[1], 10) - 1; // 1->0..8->7
  return new THREE.Vector3((file - 3.5) * SQ_SIZE, 0, (3.5 - rank) * SQ_SIZE);
}

export function worldToSquare(x, z) {
  const file = Math.floor(x / SQ_SIZE + 4);
  const rank = Math.floor(4 - z / SQ_SIZE);
  if (file < 0 || file > 7 || rank < 0 || rank > 7) return null;
  return String.fromCharCode(97 + file) + (rank + 1);
}

export class ChinesePassScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    const coarse = matchMedia("(pointer: coarse)").matches;
    const low = coarse || (navigator.hardwareConcurrency || 8) <= 4;
    this.low = low;

    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, low ? 1.35 : 1.75));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b1220);
    this.scene.fog = new THREE.FogExp2(0x0d1524, 0.0155);

    this.camera = new THREE.PerspectiveCamera(40, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 220);
    this.camera.position.set(0, 12.8, 15.2);

    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.minDistance = 6.5;
    this.controls.maxDistance = 30;
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minPolarAngle = 0.12;
    this.controls.enablePan = false;
    this.controls.target.set(0, 0.6, 0);

    this.flames = [];
    this.brazierLights = [];
    this.banners = [];
    this.squareMeshes = new Map();
    this.highlightMeshes = new Map();
    this.statueGroup = new THREE.Group();
    this.scene.add(this.statueGroup);
    this.fallenSlots = { w: 0, b: 0 };

    // Camera transition state
    this.camAnim = null;
    this.shakeAmount = 0;
    this.menuOrbit = true;
    this.sideView = "w"; // "w" or "b"
    this.topView = false;

    this.setupLighting();
    this.buildSkyAndMountains();
    this.buildFortressTerrace();
    this.buildBoard();
    this.buildParticles();

    window.addEventListener("resize", () => this.resize());
  }

  setupLighting() {
    this.hemi = new THREE.HemisphereLight(0x9fc2f0, 0x3b271a, 0.95);
    this.scene.add(this.hemi);

    // Cool moonlight key from behind the fortress peaks
    this.moonLight = new THREE.DirectionalLight(0xcde0ff, 1.55);
    this.moonLight.position.set(-10, 19, -14);
    this.moonLight.castShadow = true;
    this.moonLight.shadow.mapSize.set(this.low ? 1024 : 2048, this.low ? 1024 : 2048);
    this.moonLight.shadow.camera.left = -13;
    this.moonLight.shadow.camera.right = 13;
    this.moonLight.shadow.camera.top = 13;
    this.moonLight.shadow.camera.bottom = -13;
    this.moonLight.shadow.camera.near = 2;
    this.moonLight.shadow.camera.far = 55;
    this.moonLight.shadow.bias = -0.00045;
    this.scene.add(this.moonLight);

    // Warm golden rim fill so gold lamellar armor gleams on both sides
    this.warmKey = new THREE.DirectionalLight(0xffcf94, 0.85);
    this.warmKey.position.set(11, 13, 12);
    this.scene.add(this.warmKey);

    // Dynamic duel/finisher spotlight
    this.fxLight = new THREE.PointLight(0xffd284, 0, 16, 1.5);
    this.fxLight.position.set(0, 4, 0);
    this.scene.add(this.fxLight);
  }

  buildSkyAndMountains() {
    // Luminous Full Moon (边关明月)
    const moon = new THREE.Mesh(
      new THREE.SphereGeometry(2.8, 24, 20),
      new THREE.MeshBasicMaterial({ color: 0xf6eed8 })
    );
    moon.position.set(-18, 24, -52);
    this.scene.add(moon);

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(4.4, 24, 18),
      new THREE.MeshBasicMaterial({
        color: 0xbcd3f5,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      })
    );
    halo.position.copy(moon.position);
    this.scene.add(halo);
    this.moonMesh = moon;

    // Starfield
    const starCount = this.low ? 220 : 480;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      const r = 82 + Math.random() * 20;
      starPos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      starPos[i * 3 + 1] = Math.cos(phi) * r * 0.65 + 8;
      starPos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
    this.stars = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xdfe9ff, size: 0.28, transparent: true, opacity: 0.72, depthWrite: false })
    );
    this.scene.add(this.stars);

    // Ink-wash silhouette Chinese Guilin/Great-Wall mountain peaks surrounding the pass
    const mountainMat = new THREE.MeshStandardMaterial({
      color: 0x162234,
      roughness: 0.96,
      metalness: 0.02,
      flatShading: true,
    });
    const peaks = [
      [-34, -36, 15, 24], [-18, -42, 13, 28], [4, -44, 17, 25], [26, -38, 14, 29],
      [42, -16, 16, 22], [40, 18, 15, 20], [-42, -10, 16, 23], [-38, 22, 14, 19],
      [-14, 42, 18, 21], [18, 44, 16, 23],
    ];
    for (const [px, pz, rad, h] of peaks) {
      const m = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), mountainMat);
      m.position.set(px, h * 0.34 - 7, pz);
      m.rotation.y = (px + pz) * 0.13;
      this.scene.add(m);
    }

    // Valley sea of clouds far below
    const cloudMat = new THREE.MeshBasicMaterial({
      color: 0x182538,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    const cloud = new THREE.Mesh(new THREE.CircleGeometry(95, 40), cloudMat);
    cloud.rotation.x = -Math.PI / 2;
    cloud.position.y = -4.8;
    this.scene.add(cloud);
  }

  buildFortressTerrace() {
    const stoneTex = createFortressStoneTexture(505);
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x807769,
      map: stoneTex.map,
      normalMap: stoneTex.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughness: 0.9,
      metalness: 0.05,
    });
    const darkStoneMat = new THREE.MeshStandardMaterial({
      color: 0x4b453e,
      map: stoneTex.map,
      roughness: 0.94,
      metalness: 0.04,
    });
    const bronzeMat = new THREE.MeshStandardMaterial({
      color: 0x8c6d3e,
      roughness: 0.38,
      metalness: 0.72,
    });

    // Main stone fortress courtyard terrace
    const terrace = new THREE.Mesh(new THREE.BoxGeometry(24, 3.2, 22), stoneMat);
    terrace.position.y = -1.85;
    terrace.receiveShadow = true;
    this.scene.add(terrace);

    // Raised stone platform supporting the fallen statue galleries & chessboard
    const dais = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.35, 16.4), darkStoneMat);
    dais.position.y = -0.35;
    dais.receiveShadow = true;
    this.scene.add(dais);

    // Great Wall style perimeter battlements (城墙与女墙垛口)
    const addWallSide = (x, z, len, rotY) => {
      const grp = new THREE.Group();
      grp.position.set(x, -0.25, z);
      grp.rotation.y = rotY;
      this.scene.add(grp);

      const base = new THREE.Mesh(new THREE.BoxGeometry(len, 1.35, 0.95), stoneMat);
      base.position.y = 0.65;
      base.castShadow = true;
      base.receiveShadow = true;
      grp.add(base);

      const count = Math.floor(len / 1.75);
      for (let i = 0; i < count; i++) {
        const mx = -len * 0.5 + (i + 0.5) * (len / count);
        const merlon = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.78, 0.98), stoneMat);
        merlon.position.set(mx, 1.65, 0);
        merlon.castShadow = true;
        merlon.receiveShadow = true;
        grp.add(merlon);
      }
    };
    addWallSide(0, -10.5, 23.6, 0);
    addWallSide(0, 10.5, 23.6, Math.PI);
    addWallSide(-11.5, 0, 21.4, Math.PI / 2);
    addWallSide(11.5, 0, 21.4, -Math.PI / 2);

    // Four Corner Bronze Fire Braziers (青铜烽火鼎) + Dynamic Firelight
    const brazierCoords = [
      [-9.6, -8.8], [9.6, -8.8], [-9.6, 8.8], [9.6, 8.8],
    ];
    for (const [bx, bz] of brazierCoords) {
      const grp = new THREE.Group();
      grp.position.set(bx, -0.25, bz);
      this.scene.add(grp);

      const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 1.35, 8), darkStoneMat);
      ped.position.y = 0.68;
      ped.castShadow = true;
      grp.add(ped);

      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.42, 0.52, 12), bronzeMat);
      bowl.position.y = 1.56;
      bowl.castShadow = true;
      grp.add(bowl);

      const embers = new THREE.Mesh(
        new THREE.SphereGeometry(0.56, 12, 8),
        new THREE.MeshBasicMaterial({ color: 0xff6e24 })
      );
      embers.scale.y = 0.35;
      embers.position.y = 1.76;
      grp.add(embers);

      // Layered stylized flame cones
      const outerFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.42, 1.35, 9),
        new THREE.MeshBasicMaterial({ color: 0xff7b22, transparent: true, opacity: 0.85 })
      );
      outerFlame.position.y = 2.38;
      grp.add(outerFlame);

      const innerFlame = new THREE.Mesh(
        new THREE.ConeGeometry(0.22, 0.85, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe488, transparent: true, opacity: 0.94 })
      );
      innerFlame.position.y = 2.2;
      grp.add(innerFlame);

      const pt = new THREE.PointLight(0xff8e36, 16, 18, 1.6);
      pt.position.set(bx, 3.0, bz);
      this.scene.add(pt);

      this.flames.push({ outer: outerFlame, inner: innerFlame, seed: bx * 0.7 + bz });
      this.brazierLights.push({ light: pt, base: 16, seed: bx * 0.7 + bz });
    }

    // Four Tall Ancient Chinese War Banners (汉 / 玄 战旗) flanking the battlefield
    const whiteBannerTex = createBannerTexture("漢", "#1e4b3a", "#e4bc68", "#f7edd2");
    const blackBannerTex = createBannerTexture("玄", "#691818", "#d49a48", "#f7e2be");
    const bannerSpecs = [
      [-9.8, 4.6, whiteBannerTex, 0.3],
      [9.8, 4.6, whiteBannerTex, -0.3],
      [-9.8, -4.6, blackBannerTex, 0.3],
      [9.8, -4.6, blackBannerTex, -0.3],
    ];
    for (const [x, z, tex, ry] of bannerSpecs) {
      const pole = new THREE.Group();
      pole.position.set(x, -0.25, z);
      pole.rotation.y = ry;
      this.scene.add(pole);

      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 6.2, 8), bronzeMat);
      shaft.position.y = 3.1;
      pole.add(shaft);

      const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.45, 8), bronzeMat);
      crossbar.rotation.z = Math.PI / 2;
      crossbar.position.set(0, 5.75, 0);
      pole.add(crossbar);

      const finial = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.45, 6), bronzeMat);
      finial.position.y = 6.35;
      pole.add(finial);

      const clothGeo = new THREE.PlaneGeometry(1.25, 2.75, 4, 10);
      const clothMat = new THREE.MeshStandardMaterial({
        map: tex,
        side: THREE.DoubleSide,
        roughness: 0.72,
        metalness: 0.08,
      });
      const cloth = new THREE.Mesh(clothGeo, clothMat);
      cloth.position.set(0, 4.35, 0.05);
      pole.add(cloth);
      this.banners.push({ mesh: cloth, basePos: clothGeo.attributes.position.array.slice(), seed: x + z });
    }
  }

  buildBoard() {
    const jade = createJadeBoardTextures();
    const lightMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: jade.light.map,
      normalMap: jade.light.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.24,
      metalness: 0.08,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: jade.dark.map,
      normalMap: jade.dark.normalMap,
      normalScale: new THREE.Vector2(0.35, 0.35),
      roughness: 0.2,
      metalness: 0.14,
    });
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x3b2618,
      roughness: 0.52,
      metalness: 0.28,
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd3a756,
      roughness: 0.3,
      metalness: 0.82,
    });

    // Outer lacquered wood & gilded bronze board frame
    const outerSize = SQ_SIZE * 8 + 1.1;
    const frame = new THREE.Mesh(new THREE.BoxGeometry(outerSize, 0.34, outerSize), frameMat);
    frame.position.y = -0.18;
    frame.receiveShadow = true;
    this.scene.add(frame);

    // Gilded corner brackets & inner border rail
    const railLen = SQ_SIZE * 8 + 0.16;
    for (const [rx, rz, w, d] of [
      [0, -railLen / 2, railLen + 0.12, 0.1],
      [0, railLen / 2, railLen + 0.12, 0.1],
      [-railLen / 2, 0, 0.1, railLen],
      [railLen / 2, 0, 0.1, railLen],
    ]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), goldTrimMat);
      rail.position.set(rx, 0.01, rz);
      this.scene.add(rail);
    }

    // 64 Individual Polished Jade Tiles + Interactive Highlight Pads
    const tileGeo = new THREE.BoxGeometry(SQ_SIZE - 0.02, 0.14, SQ_SIZE - 0.02);
    const ringGeo = new THREE.PlaneGeometry(SQ_SIZE * 0.88, SQ_SIZE * 0.88);
    for (let rank = 1; rank <= 8; rank++) {
      for (let f = 0; f < 8; f++) {
        const sq = String.fromCharCode(97 + f) + rank;
        const pos = squareToWorld(sq);
        const isLight = (f + rank) % 2 === 0;
        const tile = new THREE.Mesh(tileGeo, isLight ? lightMat : darkMat);
        tile.position.set(pos.x, -0.07, pos.z);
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

    // Subtle stone ledges along left & right sides where fallen stone statues stand
    const galleryMat = new THREE.MeshStandardMaterial({ color: 0x3e3a34, roughness: 0.88, metalness: 0.06 });
    for (const sx of [-8.2, 8.2]) {
      const ledge = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.22, 13.8), galleryMat);
      ledge.position.set(sx, -0.14, 0);
      ledge.receiveShadow = true;
      this.scene.add(ledge);
    }
  }

  buildParticles() {
    // Drifting golden lantern embers & nocturnal pass mist motes
    const count = this.low ? 90 : 180;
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
        color: 0xffc878,
        size: 0.09,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      })
    );
    this.scene.add(this.embers);
  }

  // Highlight states: selected, legalMove, legalCapture, lastMove, check, hint, cursor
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

  // Place a petrified fallen warrior statue in the gallery beside the board
  addFallenStatue(warrior) {
    const statue = warrior.toStatueClone();
    const color = warrior.color;
    const idx = this.fallenSlots[color]++;
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    // White fallen stand along left stone terrace, Black fallen along right stone terrace
    const sideSign = color === "w" ? -1 : 1;
    const x = sideSign * (7.65 + col * 1.15);
    const z = -5.6 + row * 1.55;
    statue.root.position.set(x, -0.04, z);
    statue.root.rotation.y = sideSign > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
    this.statueGroup.add(statue.root);
    return statue;
  }

  clearFallenStatues() {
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
      pos: new THREE.Vector3(0, 12.2, sign * 14.8),
      target: new THREE.Vector3(0, 0.4, 0),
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

  setAtmosphere({ fogTint = 0x0d1524, exposure = 1.18, moonIntensity = 1.55, warmIntensity = 0.85, bgHex = 0x0b1220 }) {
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
    // Animate flickering bronze fire braziers
    for (const f of this.flames) {
      const flick = 0.86 + Math.sin(time * 9.5 + f.seed) * 0.14 + Math.cos(time * 17 + f.seed) * 0.08;
      f.outer.scale.set(1, flick, 1);
      f.inner.scale.set(1, 0.82 + Math.sin(time * 13 + f.seed) * 0.2, 1);
    }
    for (const b of this.brazierLights) {
      b.light.intensity = b.base + Math.sin(time * 8.2 + b.seed) * 2.8 + Math.cos(time * 15 + b.seed) * 1.4;
    }

    // Wind ripple on Chinese war banners
    for (const b of this.banners) {
      const attr = b.mesh.geometry.attributes.position;
      const arr = attr.array;
      const base = b.basePos;
      for (let i = 0; i < arr.length; i += 3) {
        const y = base[i + 1];
        const hang = Math.max(0, (1.375 - y) / 2.75);
        arr[i + 2] = base[i + 2] + Math.sin(time * 2.8 + y * 1.7 + b.seed) * 0.22 * hang;
      }
      attr.needsUpdate = true;
    }

    // Gently rising golden embers
    if (this.embers) {
      const pos = this.embers.geometry.attributes.position;
      const arr = pos.array;
      for (let i = 0; i < arr.length; i += 3) {
        arr[i + 1] += dt * (0.28 + (i % 5) * 0.06);
        arr[i] += Math.sin(time * 0.8 + i) * dt * 0.15;
        if (arr[i + 1] > 11.5) arr[i + 1] = 0.2;
      }
      pos.needsUpdate = true;
    }

    // Menu cinematic slow orbit vs active game controls
    if (this.menuOrbit) {
      const a = time * 0.12;
      this.camera.position.set(Math.sin(a) * 14.5 + 2.4, 8.6 + Math.sin(time * 0.3) * 0.6, Math.cos(a) * 14.5);
      this.controls.target.set(-1.6, 0.7, 0);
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
