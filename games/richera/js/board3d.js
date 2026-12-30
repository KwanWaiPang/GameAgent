/**
 * 金城夜市立体沙盘（Three.js r180）。
 * 规则在 engine.js，此处负责东方街市多层沙盘、特色地标、四阶商铺建筑、立体人物棋子、
 * 四神仙专属灵偶、贴身定时炸弹、路障地雷清道特效、六面 Kenney 物理骰子与镜头系统。
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { CELL_COUNT, GROUP_COLOR, GROUP_NAME, HOSPITAL_INDEX, LEVEL_NAME } from "./data.js";

const FONT = '"Noto Serif SC", "Songti SC", "SimSun", serif';
const HALF = 6.5;
const STEP = (HALF * 2) / 8;
const TILE = 1.46;

const CAM = {
  iso: { pos: [12.4, 13.2, 12.6], target: [0, 0.15, 0] },
  top: { pos: [0, 19.2, 0.05], target: [0, 0, 0] },
  low: { pos: [8.4, 4.6, 11.4], target: [0, 0.3, 0] },
};

const TYPE_STYLE = {
  start: { band: "#a42824", paper: "#fbf0dc", ink: "#5e1614", tag: "城门发饷" },
  chance: { band: "#6a3d9a", paper: "#f6f0fa", ink: "#341d52", tag: "街坊奇遇" },
  fate: { band: "#24376b", paper: "#eef1f9", ink: "#172347", tag: "吉凶气数" },
  shop: { band: "#b5691e", paper: "#fbf3e4", ink: "#4a2a0b", tag: "百货行囊" },
  bank: { band: "#1b6e4a", paper: "#edf8f2", ink: "#0f3d28", tag: "存银生息" },
  lottery: { band: "#a62c56", paper: "#fdf0f4", ink: "#4d1227", tag: "博彩头奖" },
  park: { band: "#2c7c4b", paper: "#eef9f0", ink: "#153f25", tag: "品茗歇脚" },
  tax: { band: "#6c4830", paper: "#f9f3eb", ink: "#382416", tag: "官府厘金" },
  hospital: { band: "#3a6d8c", paper: "#f0f7fb", ink: "#18364a", tag: "杏林休养" },
  temple: { band: "#9c2b23", paper: "#fbf0e4", ink: "#4f1410", tag: "迎神祈福" },
  jail: { band: "#323844", paper: "#eef1f5", ink: "#1c2028", tag: "羁押候审" },
};

const PAWN_URL = [
  "./assets/kenney/pieceRed_border00.png",
  "./assets/kenney/pieceBlue_border00.png",
  "./assets/kenney/pieceGreen_border00.png",
  "./assets/kenney/pieceYellow_border00.png",
];

/* ====================== 共享材质与几何体池 ====================== */

function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.58, metalness: 0.06, ...extra });
}

const MAT = {
  woodDark: std("#3d2518", { roughness: 0.68 }),
  woodWarm: std("#7b4b2a", { roughness: 0.62 }),
  thatch: std("#c89d5c", { roughness: 0.85 }),
  lacquerRed: new THREE.MeshPhysicalMaterial({
    color: 0x8e2226,
    roughness: 0.34,
    metalness: 0.08,
    clearcoat: 0.48,
    clearcoatRoughness: 0.25,
  }),
  gold: std("#e6b95c", { metalness: 0.82, roughness: 0.24 }),
  brass: std("#b88c42", { metalness: 0.76, roughness: 0.32 }),
  stone: std("#8d949e", { roughness: 0.78 }),
  stoneLight: std("#dfd6c7", { roughness: 0.68 }),
  wallCream: std("#f6ecdc", { roughness: 0.55 }),
  wallWhite: std("#eef3f7", { roughness: 0.5 }),
  jade: new THREE.MeshPhysicalMaterial({
    color: 0x267e6c,
    roughness: 0.24,
    metalness: 0.08,
    clearcoat: 0.6,
  }),
  water: new THREE.MeshPhysicalMaterial({
    color: 0x1e6678,
    roughness: 0.14,
    metalness: 0.1,
    clearcoat: 0.85,
  }),
  iron: std("#22252a", { metalness: 0.65, roughness: 0.38 }),
  lanternGlow: std("#ff9d42", { emissive: 0xff6f1e, emissiveIntensity: 1.45, roughness: 0.3 }),
  windowGlow: std("#ffe2a8", { emissive: 0xffb454, emissiveIntensity: 0.85, roughness: 0.25 }),
  foliage: std("#2b6e44", { roughness: 0.8 }),
  crimson: std("#c8372d", { roughness: 0.45 }),
};

const GEO = {
  tileStone: new RoundedBoxGeometry(TILE, 0.17, TILE, 2, 0.03),
  ring: new THREE.RingGeometry(0.18, 0.3, 32),
  spark: new THREE.OctahedronGeometry(0.065, 0),
  coin: new THREE.CylinderGeometry(0.1, 0.1, 0.028, 14),
  sphereSmall: new THREE.SphereGeometry(0.085, 12, 10),
  lanternBody: new THREE.SphereGeometry(0.095, 12, 10),
  lanternCap: new THREE.CylinderGeometry(0.055, 0.055, 0.025, 10),
  winBox: new THREE.BoxGeometry(0.068, 0.078, 0.02),
};

const SHARED_GEOS = new Set(Object.values(GEO));
const SHARED_MATS = new Set(Object.values(MAT));

function addMesh(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  if (rx || ry || rz) m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

function disposeObject(obj) {
  if (!obj) return;
  obj.traverse((node) => {
    if (node.geometry && !SHARED_GEOS.has(node.geometry)) {
      node.geometry.dispose?.();
    }
    const mats = node.material ? (Array.isArray(node.material) ? node.material : [node.material]) : [];
    for (const mat of mats) {
      if (mat && !SHARED_MATS.has(mat)) {
        if (!mat.userData?.keepMap) mat.map?.dispose?.();
        mat.dispose?.();
      }
    }
  });
}

function cellCenter(index) {
  const side = Math.floor(index / 8);
  const along = HALF - ((index % 8) + 0.5) * STEP;
  if (side === 0) return new THREE.Vector3(along, 0, HALF);
  if (side === 1) return new THREE.Vector3(-HALF, 0, along);
  if (side === 2) return new THREE.Vector3(-along, 0, -HALF);
  return new THREE.Vector3(HALF, 0, -along);
}

function cellYaw(index) {
  const side = Math.floor(index / 8);
  return -side * (Math.PI / 2);
}

function outward(index) {
  const center = cellCenter(index);
  const dir = new THREE.Vector3(center.x, 0, center.z);
  if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1);
  return dir.normalize();
}

function forwardTangent(index, dirSign = 1) {
  const next = ((index + (dirSign >= 0 ? 1 : -1)) % CELL_COUNT + CELL_COUNT) % CELL_COUNT;
  const a = cellCenter(index);
  const b = cellCenter(next);
  const v = b.sub(a);
  if (v.lengthSq() < 1e-6) return new THREE.Vector3(-1, 0, 0);
  return v.normalize();
}

function tokenPos(index, seat) {
  const center = cellCenter(index);
  const out = outward(index);
  const side = new THREE.Vector3(-out.z, 0, out.x);
  return center
    .clone()
    .add(out.clone().multiplyScalar(0.36))
    .add(side.multiplyScalar((seat - 1.5) * 0.28))
    .setY(0.245);
}

/* ====================== 程序化古风纹理生成 ====================== */

function skyGradientTex() {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  const grd = g.createLinearGradient(0, 0, 0, 256);
  grd.addColorStop(0, "#1c2847");
  grd.addColorStop(0.48, "#141b30");
  grd.addColorStop(0.82, "#1c1824");
  grd.addColorStop(1, "#0e0c12");
  g.fillStyle = grd;
  g.fillRect(0, 0, 16, 256);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function cobblestoneTex() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 512;
  const g = canvas.getContext("2d");
  g.fillStyle = "#2b303a";
  g.fillRect(0, 0, 512, 512);
  const rows = 12;
  const rh = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 7;
    const cw = 512 / cols;
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset + 3;
      const y = r * rh + 3;
      const shade = 52 + ((r * 17 + c * 31) % 22);
      g.fillStyle = `rgb(${shade}, ${shade + 4}, ${shade + 11})`;
      g.beginPath();
      g.roundRect(x, y, cw - 6, rh - 6, 7);
      g.fill();
      g.strokeStyle = "rgba(255,255,255,0.06)";
      g.lineWidth = 1.5;
      g.stroke();
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  return tex;
}

function tilePlaqueTexture(cell, aniso = 8) {
  const S = 384;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const g = canvas.getContext("2d");

  const isProp = cell.type === "property";
  const style = isProp
    ? {
        band: GROUP_COLOR[cell.group] || "#c4473a",
        paper: "#f8f0e0",
        ink: "#2b1d12",
        tag: `${GROUP_NAME[cell.group] || "街坊"} · 商铺`,
      }
    : TYPE_STYLE[cell.type] || { band: "#6d4a32", paper: "#f6efe4", ink: "#2a2118", tag: "街市" };

  // 宣纸石板底色
  const bg = g.createLinearGradient(0, 0, 0, S);
  bg.addColorStop(0, style.paper);
  bg.addColorStop(1, "#eadcc4");
  g.fillStyle = bg;
  g.fillRect(0, 0, S, S);

  // 顶部琉璃瓦色牌头（朝向内坊一侧）
  const bandH = 88;
  g.fillStyle = style.band;
  g.fillRect(0, 0, S, bandH);
  g.fillStyle = "rgba(255, 236, 190, 0.35)";
  g.fillRect(0, bandH - 6, S, 4);
  g.fillStyle = "rgba(35, 20, 10, 0.25)";
  g.fillRect(0, bandH, S, 4);

  // 中式回纹内框
  g.strokeStyle = "rgba(110, 76, 42, 0.35)";
  g.lineWidth = 4;
  g.strokeRect(14, bandH + 12, S - 28, S - bandH - 26);

  // 牌头副标
  g.fillStyle = "#fff9ee";
  g.font = `600 26px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(style.tag, S / 2, bandH * 0.5);

  // 淡雅水印字
  const wm = isProp ? (GROUP_NAME[cell.group] || "")[0] : cell.name[0];
  if (wm) {
    g.save();
    g.globalAlpha = 0.065;
    g.fillStyle = style.band;
    g.font = `700 170px ${FONT}`;
    g.fillText(wm, S / 2, S * 0.6);
    g.restore();
  }

  // 主地名书法字
  g.fillStyle = style.ink;
  const fontSize = cell.name.length >= 3 ? 68 : 78;
  g.font = `700 ${fontSize}px ${FONT}`;
  g.fillText(cell.name, S / 2, isProp ? S * 0.55 : S * 0.6);

  // 地产价格签
  if (isProp) {
    g.fillStyle = "rgba(164, 40, 36, 0.1)";
    g.beginPath();
    g.roundRect(72, S - 78, S - 144, 46, 12);
    g.fill();
    g.strokeStyle = "rgba(164, 40, 36, 0.32)";
    g.lineWidth = 2;
    g.stroke();
    g.fillStyle = "#962922";
    g.font = `700 34px ${FONT}`;
    g.fillText(`$${cell.price}`, S / 2, S - 54);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = aniso;
  return tex;
}

function courtPlazaTexture() {
  const S = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = S;
  canvas.height = S;
  const g = canvas.getContext("2d");

  const bg = g.createRadialGradient(S / 2, S / 2, 60, S / 2, S / 2, S * 0.68);
  bg.addColorStop(0, "#26324a");
  bg.addColorStop(1, "#182030");
  g.fillStyle = bg;
  g.fillRect(0, 0, S, S);

  // 广场青石方砖暗格
  g.strokeStyle = "rgba(226, 181, 106, 0.08)";
  g.lineWidth = 2;
  for (let p = 64; p < S; p += 64) {
    g.beginPath();
    g.moveTo(p, 40);
    g.lineTo(p, S - 40);
    g.moveTo(40, p);
    g.lineTo(S - 40, p);
    g.stroke();
  }

  // 双层描金边饰
  g.strokeStyle = "#d9ab5c";
  g.lineWidth = 10;
  g.strokeRect(32, 32, S - 64, S - 64);
  g.strokeStyle = "rgba(226, 181, 106, 0.45)";
  g.lineWidth = 3;
  g.strokeRect(52, 52, S - 104, S - 104);

  // 四区方位篆牌
  g.fillStyle = "rgba(243, 228, 196, 0.42)";
  g.font = `700 40px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText("南 市 商 埠", S / 2, S - 96);
  g.fillText("北 岸 盐 漕", S / 2, 96);
  g.save();
  g.translate(96, S / 2);
  g.rotate(-Math.PI / 2);
  g.fillText("东 坊 灯 市", 0, 0);
  g.restore();
  g.save();
  g.translate(S - 96, S / 2);
  g.rotate(Math.PI / 2);
  g.fillText("西 园 雅 集", 0, 0);
  g.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function badgeSprite(text, bg = "#2a140e", fg = "#ffd37a", scale = 0.36) {
  const canvas = document.createElement("canvas");
  canvas.width = 96;
  canvas.height = 96;
  const g = canvas.getContext("2d");
  g.fillStyle = bg;
  g.beginPath();
  g.arc(48, 48, 40, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = fg;
  g.lineWidth = 5;
  g.stroke();
  g.fillStyle = fg;
  g.font = `700 44px ${FONT}`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(String(text), 48, 50);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
  sprite.scale.set(scale, scale, scale);
  return sprite;
}

/* ====================== 街市特色公共建筑地标 ====================== */

function addHangingLantern(parent, x, y, z) {
  addMesh(parent, GEO.lanternBody, MAT.lanternGlow, x, y, z);
  addMesh(parent, GEO.lanternCap, MAT.gold, x, y + 0.09, z);
  addMesh(parent, GEO.lanternCap, MAT.gold, x, y - 0.09, z);
}

function makeSpecialLandmark(cell) {
  const g = new THREE.Group();
  switch (cell.type) {
    case "start": {
      // 金城门：双柱飞檐朱漆城门牌楼
      addMesh(g, new THREE.CylinderGeometry(0.055, 0.065, 0.56, 10), MAT.lacquerRed, -0.32, 0.28, 0);
      addMesh(g, new THREE.CylinderGeometry(0.055, 0.065, 0.56, 10), MAT.lacquerRed, 0.32, 0.28, 0);
      addMesh(g, new THREE.BoxGeometry(0.84, 0.08, 0.14), MAT.gold, 0, 0.52, 0);
      addMesh(g, new THREE.BoxGeometry(0.98, 0.07, 0.26), MAT.lacquerRed, 0, 0.62, 0);
      addMesh(g, new THREE.ConeGeometry(0.32, 0.16, 4), MAT.gold, 0, 0.73, 0, 0, Math.PI / 4, 0);
      addHangingLantern(g, -0.24, 0.42, 0.06);
      addHangingLantern(g, 0.24, 0.42, 0.06);
      return g;
    }
    case "shop": {
      // 杂货铺：条纹布篷市集货摊
      addMesh(g, new THREE.BoxGeometry(0.46, 0.18, 0.28), MAT.woodWarm, 0, 0.09, 0);
      addMesh(g, new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8), MAT.woodDark, -0.2, 0.24, 0.1);
      addMesh(g, new THREE.CylinderGeometry(0.025, 0.025, 0.36, 8), MAT.woodDark, 0.2, 0.24, 0.1);
      addMesh(g, new THREE.BoxGeometry(0.54, 0.05, 0.36), MAT.crimson, 0, 0.41, 0.02, 0.16, 0, 0);
      addHangingLantern(g, 0.24, 0.33, 0.12);
      return g;
    }
    case "bank": {
      // 钱庄：翠瓦飞檐银号 + 屋顶大金元宝招牌
      addMesh(g, new THREE.BoxGeometry(0.48, 0.32, 0.34), MAT.wallCream, 0, 0.16, 0);
      addMesh(g, new THREE.BoxGeometry(0.58, 0.07, 0.42), MAT.jade, 0, 0.35, 0);
      // 金元宝
      addMesh(g, new THREE.CylinderGeometry(0.16, 0.09, 0.09, 14), MAT.gold, 0, 0.44, 0);
      addMesh(g, new THREE.SphereGeometry(0.075, 12, 10), MAT.gold, 0, 0.47, 0);
      return g;
    }
    case "lottery": {
      // 彩票亭：朱金摇奖鼓亭
      addMesh(g, new THREE.CylinderGeometry(0.22, 0.24, 0.2, 12), MAT.lacquerRed, 0, 0.1, 0);
      addMesh(g, new THREE.CylinderGeometry(0.13, 0.13, 0.16, 14), MAT.gold, 0, 0.29, 0, 0, 0, Math.PI / 2);
      return g;
    }
    case "park": {
      // 公园：六角翠瓦凉亭 + 庭院绿树
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        addMesh(g, new THREE.CylinderGeometry(0.02, 0.02, 0.28, 6), MAT.lacquerRed, Math.cos(a) * 0.16, 0.14, Math.sin(a) * 0.16);
      }
      addMesh(g, new THREE.ConeGeometry(0.28, 0.18, 6), MAT.jade, 0, 0.36, 0);
      addMesh(g, new THREE.CylinderGeometry(0.03, 0.04, 0.14, 8), MAT.woodDark, 0.26, 0.07, -0.06);
      addMesh(g, new THREE.SphereGeometry(0.13, 10, 10), MAT.foliage, 0.26, 0.22, -0.06);
      return g;
    }
    case "tax": {
      // 税所：官署门楼与铜牌
      addMesh(g, new THREE.BoxGeometry(0.46, 0.28, 0.3), MAT.stone, 0, 0.14, 0);
      addMesh(g, new THREE.BoxGeometry(0.54, 0.07, 0.36), MAT.woodDark, 0, 0.31, 0);
      addMesh(g, new THREE.BoxGeometry(0.18, 0.09, 0.03), MAT.brass, 0, 0.22, 0.16);
      return g;
    }
    case "hospital": {
      // 医馆：白墙青瓦杏林医馆 + 悬壶铜葫芦
      addMesh(g, new THREE.BoxGeometry(0.46, 0.3, 0.32), MAT.wallWhite, 0, 0.15, 0);
      addMesh(g, new THREE.BoxGeometry(0.54, 0.06, 0.38), MAT.stone, 0, 0.33, 0);
      addMesh(g, new THREE.BoxGeometry(0.14, 0.045, 0.025), MAT.crimson, 0, 0.19, 0.165);
      addMesh(g, new THREE.BoxGeometry(0.045, 0.14, 0.025), MAT.crimson, 0, 0.19, 0.165);
      addMesh(g, new THREE.SphereGeometry(0.055, 10, 10), MAT.gold, 0, 0.41, 0);
      addMesh(g, new THREE.SphereGeometry(0.038, 10, 10), MAT.gold, 0, 0.48, 0);
      return g;
    }
    case "temple": {
      // 土地庙：朱红飞檐神龛 + 门前铜香炉
      addMesh(g, new THREE.BoxGeometry(0.42, 0.28, 0.3), MAT.lacquerRed, 0, 0.14, -0.03);
      addMesh(g, new THREE.ConeGeometry(0.36, 0.18, 4), MAT.gold, 0, 0.36, -0.03, 0, Math.PI / 4, 0);
      addMesh(g, new THREE.CylinderGeometry(0.075, 0.06, 0.1, 12), MAT.brass, 0, 0.06, 0.18);
      return g;
    }
    case "jail": {
      // 拘所：青石望楼与木栅栏
      addMesh(g, new THREE.BoxGeometry(0.42, 0.34, 0.3), MAT.iron, 0, 0.17, 0);
      for (const x of [-0.12, -0.04, 0.04, 0.12]) {
        addMesh(g, new THREE.CylinderGeometry(0.014, 0.014, 0.22, 6), MAT.stoneLight, x, 0.14, 0.16);
      }
      return g;
    }
    default:
      return null;
  }
}

/* ====================== 四阶地产建筑（空地招幌 → 茅屋 → 骑楼洋房 → 百货大厦） ====================== */

function makePropertyStructure(level, ownerColor, districtColor) {
  const group = new THREE.Group();
  const roofMat = std(ownerColor || districtColor || "#c4473a", { roughness: 0.42, metalness: 0.08 });
  const flagMat = std(ownerColor || "#e2b56a", { emissive: ownerColor || "#000000", emissiveIntensity: 0.18 });

  if (level <= 0) {
    // 已购空地：界桩 + 商号招幌旗，清晰标明归属
    addMesh(group, new THREE.BoxGeometry(0.44, 0.03, 0.34), MAT.stoneLight, 0, 0.015, 0);
    addMesh(group, new THREE.CylinderGeometry(0.02, 0.022, 0.42, 8), MAT.woodDark, -0.16, 0.21, 0);
    const flag = addMesh(group, new THREE.BoxGeometry(0.22, 0.15, 0.022), flagMat, -0.03, 0.31, 0);
    flag.userData.flutter = true;
    addMesh(group, new THREE.BoxGeometry(0.24, 0.024, 0.03), MAT.gold, -0.03, 0.39, 0);
    return group;
  }

  if (level === 1) {
    // 一阶：市井茅屋茶铺（木墙、茅草坡顶、纸窗暖光、檐下小红灯笼）
    addMesh(group, new THREE.BoxGeometry(0.44, 0.035, 0.38), MAT.stoneLight, 0, 0.018, 0);
    addMesh(group, new THREE.BoxGeometry(0.38, 0.22, 0.32), MAT.woodWarm, 0, 0.14, 0);
    addMesh(group, new THREE.ConeGeometry(0.33, 0.22, 4), MAT.thatch, 0, 0.35, 0, 0, Math.PI / 4, 0);
    addMesh(group, new THREE.BoxGeometry(0.14, 0.04, 0.04), roofMat, 0, 0.45, 0);
    addMesh(group, GEO.winBox, MAT.windowGlow, -0.08, 0.15, 0.162);
    addMesh(group, new THREE.BoxGeometry(0.075, 0.12, 0.02), MAT.woodDark, 0.08, 0.11, 0.162);
    addHangingLantern(group, 0.2, 0.22, 0.16);
    return group;
  }

  if (level === 2) {
    // 二阶：双层雕花骑楼洋房（飞檐琉璃顶、二楼露台栏杆、垂挂金字招牌）
    addMesh(group, new THREE.BoxGeometry(0.5, 0.04, 0.42), MAT.stoneLight, 0, 0.02, 0);
    addMesh(group, new THREE.BoxGeometry(0.44, 0.46, 0.36), MAT.wallCream, 0, 0.27, 0);
    addMesh(group, new THREE.BoxGeometry(0.52, 0.045, 0.42), MAT.woodDark, 0, 0.26, 0.02);
    addMesh(group, new THREE.BoxGeometry(0.54, 0.075, 0.44), roofMat, 0, 0.52, 0);
    addMesh(group, new THREE.ConeGeometry(0.34, 0.14, 4), roofMat, 0, 0.62, 0, 0, Math.PI / 4, 0);
    // 骑楼立柱与垂挂招牌
    addMesh(group, new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), MAT.woodDark, -0.19, 0.13, 0.19);
    addMesh(group, new THREE.CylinderGeometry(0.02, 0.02, 0.22, 8), MAT.woodDark, 0.19, 0.13, 0.19);
    addMesh(group, new THREE.BoxGeometry(0.06, 0.22, 0.03), flagMat, 0.26, 0.36, 0.12);
    addMesh(group, new THREE.BoxGeometry(0.07, 0.025, 0.04), MAT.gold, 0.26, 0.48, 0.12);
    for (const x of [-0.11, 0.11]) {
      addMesh(group, GEO.winBox, MAT.windowGlow, x, 0.15, 0.182);
      addMesh(group, GEO.winBox, MAT.windowGlow, x, 0.38, 0.182);
    }
    return group;
  }

  // 三阶：四层金城百货大厦（层叠飞檐、璀璨灯窗、顶层重檐阁楼与鎏金宝顶）
  addMesh(group, new THREE.BoxGeometry(0.54, 0.045, 0.46), MAT.stoneLight, 0, 0.022, 0);
  addMesh(group, new THREE.BoxGeometry(0.44, 0.88, 0.38), MAT.wallCream, 0, 0.48, 0);
  for (const h of [0.32, 0.62, 0.92]) {
    addMesh(group, new THREE.BoxGeometry(0.52, 0.05, 0.44), roofMat, 0, h, 0);
  }
  addMesh(group, new THREE.BoxGeometry(0.28, 0.18, 0.26), MAT.lacquerRed, 0, 1.03, 0);
  addMesh(group, new THREE.ConeGeometry(0.25, 0.16, 4), MAT.gold, 0, 1.2, 0, 0, Math.PI / 4, 0);
  // 竖立大金匾招牌
  addMesh(group, new THREE.BoxGeometry(0.065, 0.44, 0.035), flagMat, 0.26, 0.56, 0.12);
  addMesh(group, new THREE.BoxGeometry(0.08, 0.03, 0.045), MAT.gold, 0.26, 0.79, 0.12);
  for (let row = 0; row < 4; row++) {
    for (const x of [-0.11, 0, 0.11]) {
      addMesh(group, GEO.winBox, MAT.windowGlow, x, 0.16 + row * 0.2, 0.192);
    }
  }
  return group;
}

/* ====================== 四神仙专属立体灵偶（财神 / 穷神 / 福神 / 衰神） ====================== */

function makeGodFigurine(godId) {
  const g = new THREE.Group();
  g.userData.godId = godId;

  if (godId === "wealth") {
    // 财神：红袍金带、双翅乌纱财神帽、手托金元宝 + 金光环
    addMesh(g, new THREE.ConeGeometry(0.11, 0.22, 12), MAT.crimson, 0, 0.11, 0);
    addMesh(g, GEO.sphereSmall, MAT.wallCream, 0, 0.26, 0);
    addMesh(g, new THREE.CylinderGeometry(0.075, 0.08, 0.06, 12), MAT.lacquerRed, 0, 0.33, 0);
    addMesh(g, new THREE.BoxGeometry(0.26, 0.024, 0.035), MAT.gold, 0, 0.33, -0.02);
    // 手捧小金元宝
    addMesh(g, new THREE.CylinderGeometry(0.065, 0.04, 0.04, 10), MAT.gold, 0, 0.16, 0.1);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.17, 0.014, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0xffd35a })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.03;
    g.add(halo);
    const tag = badgeSprite("财", "#8c1d18", "#ffe07d", 0.24);
    tag.position.set(0, 0.48, 0);
    g.add(tag);
    return g;
  }

  if (godId === "fortune") {
    // 福神：翠玉吉服、如意莲花宝冠 + 碧玉护体光圈
    addMesh(g, new THREE.ConeGeometry(0.11, 0.22, 12), MAT.jade, 0, 0.11, 0);
    addMesh(g, GEO.sphereSmall, MAT.wallCream, 0, 0.26, 0);
    addMesh(g, new THREE.SphereGeometry(0.05, 10, 10), MAT.gold, 0, 0.35, 0);
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.18, 0.015, 8, 24),
      new THREE.MeshBasicMaterial({ color: 0x56f0be })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = 0.04;
    g.add(halo);
    const tag = badgeSprite("福", "#145943", "#9effdc", 0.24);
    tag.position.set(0, 0.48, 0);
    g.add(tag);
    return g;
  }

  if (godId === "poor") {
    // 穷神：灰蓝破衲、头顶阴云团
    const greyMat = std("#5c6675", { roughness: 0.88 });
    addMesh(g, new THREE.ConeGeometry(0.1, 0.21, 10), greyMat, 0, 0.105, 0);
    addMesh(g, GEO.sphereSmall, std("#d2cbc0"), 0, 0.25, 0);
    // 阴云
    const cloudMat = std("#383f4d", { roughness: 0.9 });
    addMesh(g, new THREE.SphereGeometry(0.075, 10, 8), cloudMat, -0.04, 0.4, 0);
    addMesh(g, new THREE.SphereGeometry(0.065, 10, 8), cloudMat, 0.05, 0.39, 0.02);
    const tag = badgeSprite("穷", "#2c3340", "#cbd5e1", 0.24);
    tag.position.set(0, 0.54, 0);
    g.add(tag);
    return g;
  }

  // 衰神：紫靛歪帽符灵 + 眩晕紫环
  const purpleMat = std("#5d3c8a", { roughness: 0.65 });
  addMesh(g, new THREE.ConeGeometry(0.1, 0.21, 10), purpleMat, 0, 0.105, 0);
  addMesh(g, GEO.sphereSmall, std("#ded6eb"), 0, 0.25, 0);
  addMesh(g, new THREE.ConeGeometry(0.07, 0.13, 8), purpleMat, 0.02, 0.35, 0, 0, 0, -0.28);
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(0.15, 0.013, 8, 20),
    new THREE.MeshBasicMaterial({ color: 0xb98eff })
  );
  halo.rotation.x = 1.2;
  halo.position.y = 0.34;
  g.add(halo);
  const tag = badgeSprite("衰", "#3b2063", "#e2ccff", 0.24);
  tag.position.set(0, 0.5, 0);
  g.add(tag);
  return g;
}

/* ====================== 立体人物棋子（含方向指针、贴身炸弹挂点、神仙挂点） ====================== */

function makePlayerPawn(seat, player, loader) {
  const root = new THREE.Group();
  const outfitMat = std(player.color, { roughness: 0.42, metalness: 0.1 });

  // 漆金底座 + 醒目行进方向金箭头（转向道具会旋转底座指针！）
  const baseGroup = new THREE.Group();
  addMesh(baseGroup, new THREE.CylinderGeometry(0.2, 0.23, 0.05, 22), MAT.woodDark, 0, 0.025, 0);
  addMesh(baseGroup, new THREE.CylinderGeometry(0.175, 0.19, 0.03, 22), outfitMat, 0, 0.058, 0);
  const arrow = addMesh(baseGroup, new THREE.ConeGeometry(0.065, 0.14, 4), MAT.gold, 0, 0.062, 0.23, Math.PI / 2, 0, 0);
  arrow.scale.set(1, 1, 0.45);
  root.add(baseGroup);
  root.userData.baseGroup = baseGroup;

  // 立体衣袍身躯 + Kenney 棋子纹章立牌
  addMesh(root, new THREE.CylinderGeometry(0.095, 0.145, 0.26, 16), outfitMat, 0, 0.2, 0);
  addMesh(root, new THREE.SphereGeometry(0.095, 14, 12), MAT.wallCream, 0, 0.37, 0);
  // 角色头饰特征（红短打发带 / 青布衫书生巾 / 绿蓑衣斗笠 / 老金员外金冠）
  if (seat === 0) {
    addMesh(root, new THREE.TorusGeometry(0.092, 0.018, 8, 18), outfitMat, 0, 0.4, 0, Math.PI / 2, 0, 0);
  } else if (seat === 1) {
    addMesh(root, new THREE.CylinderGeometry(0.082, 0.088, 0.075, 8), outfitMat, 0, 0.45, 0);
  } else if (seat === 2) {
    addMesh(root, new THREE.ConeGeometry(0.17, 0.08, 16), MAT.thatch, 0, 0.45, 0);
  } else {
    addMesh(root, new THREE.CylinderGeometry(0.075, 0.065, 0.08, 12), MAT.gold, 0, 0.46, 0);
  }

  const tex = loader.load(PAWN_URL[seat] || PAWN_URL[0]);
  tex.colorSpace = THREE.SRGBColorSpace;
  const crestMat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  crestMat.userData = { keepMap: true };
  const crest = new THREE.Sprite(crestMat);
  crest.scale.set(0.28, 0.34, 1);
  crest.position.set(0, 0.22, 0.14);
  root.add(crest);

  // 贴身定时炸弹挂载槽（踩中炸弹后全程跟随闪烁倒数！）
  const bombSlot = new THREE.Group();
  bombSlot.position.set(0, 0.62, 0);
  bombSlot.visible = false;
  addMesh(bombSlot, new THREE.SphereGeometry(0.11, 14, 12), MAT.iron, 0, 0, 0);
  addMesh(bombSlot, new THREE.CylinderGeometry(0.016, 0.016, 0.09, 6), MAT.crimson, 0, 0.12, 0);
  const spark = addMesh(bombSlot, new THREE.OctahedronGeometry(0.042, 0), MAT.lanternGlow, 0, 0.18, 0);
  bombSlot.userData.spark = spark;
  const fuseHost = new THREE.Group();
  fuseHost.position.set(0, 0.29, 0);
  bombSlot.add(fuseHost);
  bombSlot.userData.fuseHost = fuseHost;
  bombSlot.userData.shownFuse = -1;
  root.add(bombSlot);
  root.userData.bombSlot = bombSlot;

  // 神仙灵偶环绕挂载槽
  const godSlot = new THREE.Group();
  godSlot.position.set(0.28, 0.42, -0.12);
  root.add(godSlot);
  root.userData.godSlot = godSlot;
  root.userData.shownGod = "";

  return root;
}

/* ====================== 地面陷阱模型（木马路障 / 脉冲地雷 / 定时炸弹） ====================== */

function makeTrap(trap) {
  const group = new THREE.Group();
  if (trap.kind === "block") {
    // 传统街巷红白木拒马路障
    addMesh(group, new THREE.CylinderGeometry(0.026, 0.026, 0.34, 8), MAT.woodWarm, -0.2, 0.15, -0.07, 0.32, 0, 0);
    addMesh(group, new THREE.CylinderGeometry(0.026, 0.026, 0.34, 8), MAT.woodWarm, -0.2, 0.15, 0.07, -0.32, 0, 0);
    addMesh(group, new THREE.CylinderGeometry(0.026, 0.026, 0.34, 8), MAT.woodWarm, 0.2, 0.15, -0.07, 0.32, 0, 0);
    addMesh(group, new THREE.CylinderGeometry(0.026, 0.026, 0.34, 8), MAT.woodWarm, 0.2, 0.15, 0.07, -0.32, 0, 0);
    addMesh(group, new THREE.BoxGeometry(0.5, 0.075, 0.055), MAT.crimson, 0, 0.24, 0);
    addMesh(group, new THREE.BoxGeometry(0.16, 0.078, 0.058), MAT.wallWhite, 0, 0.24, 0);
  } else if (trap.kind === "mine") {
    // 铸铁机关地雷 + 呼吸警示灯芯
    addMesh(group, new THREE.CylinderGeometry(0.19, 0.22, 0.055, 16), MAT.iron, 0, 0.028, 0);
    addMesh(group, new THREE.TorusGeometry(0.16, 0.016, 6, 16), MAT.brass, 0, 0.055, 0, Math.PI / 2, 0, 0);
    const core = addMesh(
      group,
      new THREE.CylinderGeometry(0.08, 0.09, 0.035, 12),
      std("#ff3b24", { emissive: 0xff3311, emissiveIntensity: 0.9 }),
      0,
      0.068,
      0
    );
    core.userData.pulse = true;
  } else {
    // 地上待触发的定时炸弹
    addMesh(group, new THREE.CylinderGeometry(0.13, 0.16, 0.03, 12), MAT.brass, 0, 0.015, 0);
    addMesh(group, new THREE.SphereGeometry(0.135, 16, 12), MAT.iron, 0, 0.145, 0);
    addMesh(group, new THREE.CylinderGeometry(0.016, 0.016, 0.1, 6), MAT.crimson, 0, 0.29, 0);
    const sp = addMesh(group, new THREE.OctahedronGeometry(0.04, 0), MAT.lanternGlow, 0, 0.35, 0);
    sp.userData.pulse = true;
    const tag = badgeSprite(trap.fuse ?? 8, "#2a140e", "#ffb85c", 0.3);
    tag.position.set(0, 0.52, 0);
    group.add(tag);
  }
  return group;
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function createBoard(canvas, hooks = {}) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.background = skyGradientTex();
  scene.fog = new THREE.Fog(0x141b2d, 25, 52);

  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environmentIntensity = 0.42;
    pmrem.dispose();
  } catch (_) {}

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 90);
  camera.position.set(...CAM.iso.pos);
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(...CAM.iso.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = true;
  controls.panSpeed = 0.75;
  controls.screenSpacePanning = false;
  controls.minPolarAngle = 0.18;
  controls.maxPolarAngle = Math.PI / 2.06;
  controls.minDistance = 6.5;
  controls.maxDistance = 32;
  controls.update();

  // 暮色天光 + 暖金斜阳主光 + 内坊灯火补光
  scene.add(new THREE.HemisphereLight(0xbcd0f0, 0x422a1d, 0.82));
  const sun = new THREE.DirectionalLight(0xffdfb0, 1.95);
  sun.position.set(11, 17, 9);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.near = 2;
  sun.shadow.camera.far = 42;
  sun.shadow.camera.left = -15;
  sun.shadow.camera.right = 15;
  sun.shadow.camera.top = 15;
  sun.shadow.camera.bottom = -15;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);

  const rim = new THREE.DirectionalLight(0x7aa2ff, 0.48);
  rim.position.set(-12, 8, -10);
  scene.add(rim);

  const plazaLight = new THREE.PointLight(0xff9d42, 11, 16, 1.8);
  plazaLight.position.set(0, 2.4, 0);
  scene.add(plazaLight);

  /* ====================== 沙盘底座、青石街面、内坊水系拱桥与远景古都 ====================== */

  // 外案木台 + 朱漆描金沙盘台座
  addMesh(scene, new THREE.BoxGeometry(20.5, 0.48, 20.5), MAT.woodDark, 0, -0.38, 0);
  addMesh(scene, new RoundedBoxGeometry(15.2, 0.26, 15.2, 2, 0.05), MAT.lacquerRed, 0, -0.04, 0);
  addMesh(scene, new THREE.BoxGeometry(15.32, 0.04, 15.32), MAT.gold, 0, 0.075, 0);

  // 青石板街面衬底
  const cobblePlane = new THREE.Mesh(
    new THREE.PlaneGeometry(14.7, 14.7),
    new THREE.MeshStandardMaterial({ map: cobblestoneTex(), roughness: 0.84 })
  );
  cobblePlane.rotation.x = -Math.PI / 2;
  cobblePlane.position.y = 0.098;
  cobblePlane.receiveShadow = true;
  scene.add(cobblePlane);

  // 内坊庭院广场（水道、青石拱桥、八角掷骰台、挑灯灯串）
  const court = new THREE.Mesh(
    new THREE.PlaneGeometry(10.8, 10.8),
    new THREE.MeshStandardMaterial({ map: courtPlazaTexture(), roughness: 0.78 })
  );
  court.rotation.x = -Math.PI / 2;
  court.position.y = 0.105;
  court.receiveShadow = true;
  scene.add(court);

  // 穿城碧水河道与石栏拱桥（位于北侧内坊，避开中央南侧骰子落点）
  const canal = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.03, 1.35), MAT.water);
  canal.position.set(0, 0.112, -2.25);
  canal.receiveShadow = true;
  scene.add(canal);
  addMesh(scene, new THREE.BoxGeometry(10.2, 0.06, 0.1), MAT.stoneLight, 0, 0.13, -1.55);
  addMesh(scene, new THREE.BoxGeometry(10.2, 0.06, 0.1), MAT.stoneLight, 0, 0.13, -2.95);

  // 青石拱桥
  const bridge = new THREE.Group();
  bridge.position.set(0, 0.12, -2.25);
  addMesh(bridge, new THREE.BoxGeometry(1.3, 0.14, 1.75), MAT.stoneLight, 0, 0.08, 0);
  addMesh(bridge, new THREE.BoxGeometry(1.26, 0.12, 0.96), MAT.stoneLight, 0, 0.18, 0);
  for (const x of [-0.56, 0.56]) {
    addMesh(bridge, new THREE.BoxGeometry(0.08, 0.16, 1.7), MAT.stone, x, 0.24, 0);
    for (const z of [-0.75, 0, 0.75]) {
      addMesh(bridge, new THREE.CylinderGeometry(0.045, 0.045, 0.24, 8), MAT.stoneLight, x, 0.28, z);
    }
  }
  scene.add(bridge);

  // 内坊庭树与景石
  for (const [tx, tz] of [
    [-3.4, -3.5],
    [3.5, -3.4],
    [-3.6, 2.8],
    [3.6, 2.8],
  ]) {
    addMesh(scene, new THREE.CylinderGeometry(0.05, 0.07, 0.36, 8), MAT.woodDark, tx, 0.28, tz);
    addMesh(scene, new THREE.SphereGeometry(0.28, 12, 10), MAT.foliage, tx, 0.56, tz);
    addHangingLantern(scene, tx + 0.16, 0.42, tz + 0.12);
  }

  // 中央八角掷骰石台
  const diceStage = new THREE.Group();
  diceStage.position.set(0, 0.11, 1.55);
  addMesh(diceStage, new THREE.CylinderGeometry(1.65, 1.78, 0.08, 8), MAT.stone, 0, 0.04, 0);
  addMesh(diceStage, new THREE.CylinderGeometry(1.48, 1.52, 0.03, 8), MAT.lacquerRed, 0, 0.09, 0);
  addMesh(diceStage, new THREE.TorusGeometry(1.5, 0.025, 8, 8), MAT.gold, 0, 0.105, 0, Math.PI / 2, 0, Math.PI / 8);
  scene.add(diceStage);

  // 四角高挑街灯柱与喜庆灯笼
  const lanterns = [];
  for (const [cx, cz] of [
    [7.45, 7.45],
    [-7.45, 7.45],
    [-7.45, -7.45],
    [7.45, -7.45],
  ]) {
    addMesh(scene, new THREE.CylinderGeometry(0.14, 0.18, 0.16, 10), MAT.stone, cx, 0.18, cz);
    addMesh(scene, new THREE.CylinderGeometry(0.045, 0.055, 1.25, 8), MAT.woodDark, cx, 0.85, cz);
    const armX = cx > 0 ? -0.22 : 0.22;
    addMesh(scene, new THREE.BoxGeometry(0.5, 0.04, 0.04), MAT.woodDark, cx + armX, 1.42, cz);
    const lMesh = addMesh(scene, GEO.lanternBody, MAT.lanternGlow, cx + armX * 1.8, 1.28, cz);
    lanterns.push(lMesh);
  }

  // 远景古都飞檐城郭剪影
  const skyline = new THREE.Group();
  const skyMatA = std("#1a2336", { roughness: 0.85 });
  const skyMatB = std("#212c42", { roughness: 0.82 });
  for (let i = 0; i < 20; i++) {
    const angle = (i / 20) * Math.PI * 2 + 0.08;
    const radius = 12.6 + (i % 2) * 0.6;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const tiers = 1 + (i % 3);
    const tower = new THREE.Group();
    tower.position.set(x, -0.35, z);
    tower.rotation.y = -angle;
    let y = 0;
    for (let t = 0; t < tiers; t++) {
      const w = 1.15 - t * 0.2;
      const h = 0.85 - t * 0.1;
      addMesh(tower, new THREE.BoxGeometry(w, h, w * 0.85), i % 2 ? skyMatA : skyMatB, 0, y + h / 2, 0);
      addMesh(tower, new THREE.ConeGeometry(w * 0.78, 0.24, 4), skyMatB, 0, y + h + 0.1, 0, 0, Math.PI / 4, 0);
      addMesh(tower, GEO.winBox, MAT.windowGlow, 0, y + h * 0.52, w * 0.43);
      y += h + 0.14;
    }
    skyline.add(tower);
  }
  scene.add(skyline);

  /* ====================== 32 格街坊地块、特殊地标与建筑槽 ====================== */

  const tileMats = [];
  const pickRings = [];
  const pickables = [];
  const landmarkRoot = new THREE.Group();
  const buildingRoot = new THREE.Group();
  const trapRoot = new THREE.Group();
  const fxRoot = new THREE.Group();
  scene.add(landmarkRoot, buildingRoot, trapRoot, fxRoot);

  const buildings = new Array(CELL_COUNT).fill(null);
  const buildingKeys = new Array(CELL_COUNT).fill("");
  const buildingLevels = new Array(CELL_COUNT).fill(0);

  for (let i = 0; i < CELL_COUNT; i++) {
    const center = cellCenter(i);
    const mat = new THREE.MeshStandardMaterial({ color: 0xdfd6c7, roughness: 0.74 });
    const tile = new THREE.Mesh(GEO.tileStone, mat);
    tile.position.set(center.x, 0.17, center.z);
    tile.receiveShadow = true;
    tile.castShadow = true;
    tile.userData.index = i;
    scene.add(tile);
    tileMats.push(mat);
    pickables.push(tile);

    // 道具落点选择金框
    const pRing = new THREE.Mesh(
      new THREE.RingGeometry(0.56, 0.68, 4),
      new THREE.MeshBasicMaterial({
        color: 0xffd36a,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.88,
      })
    );
    pRing.rotation.x = -Math.PI / 2;
    pRing.rotation.z = Math.PI / 4;
    pRing.position.set(center.x, 0.272, center.z);
    pRing.visible = false;
    scene.add(pRing);
    pickRings.push(pRing);
  }

  /* ====================== 六面真实贴图 Kenney 3D 骰子 ====================== */

  const loader = new THREE.TextureLoader();
  const pipMats = [1, 2, 3, 4, 5, 6].map((n) => {
    const tex = loader.load(`./assets/kenney/dieWhite_border${n}.png`);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = maxAniso;
    return new THREE.MeshStandardMaterial({
      map: tex,
      roughness: 0.32,
      metalness: 0.02,
    });
  });
  // BoxGeometry 6 个面顺序：+X(3), -X(4), +Y(1), -Y(6), +Z(2), -Z(5)，对面之和皆为 7
  const dieFaceMaterials = [
    pipMats[2], // +X = 3
    pipMats[3], // -X = 4
    pipMats[0], // +Y = 1
    pipMats[5], // -Y = 6
    pipMats[1], // +Z = 2
    pipMats[4], // -Z = 5
  ];
  const die = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.66, 0.66), dieFaceMaterials);
  die.castShadow = true;
  die.receiveShadow = true;
  const DIE_FLOOR_Y = 0.22 + 0.33;
  die.position.set(0, DIE_FLOOR_Y, 1.55);
  scene.add(die);

  function dieQuatForFace(face, yaw = 0.18) {
    const q = new THREE.Quaternion();
    const ax = new THREE.Vector3(1, 0, 0);
    const az = new THREE.Vector3(0, 0, 1);
    switch (face) {
      case 1:
        break;
      case 6:
        q.setFromAxisAngle(ax, Math.PI);
        break;
      case 2:
        q.setFromAxisAngle(ax, -Math.PI / 2);
        break;
      case 5:
        q.setFromAxisAngle(ax, Math.PI / 2);
        break;
      case 3:
        q.setFromAxisAngle(az, Math.PI / 2);
        break;
      case 4:
        q.setFromAxisAngle(az, -Math.PI / 2);
        break;
      default:
        break;
    }
    const spinY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    return spinY.multiply(q);
  }

  const marker = new THREE.Mesh(
    new THREE.RingGeometry(0.54, 0.68, 32),
    new THREE.MeshBasicMaterial({
      color: 0xe2b56a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
    })
  );
  marker.rotation.x = -Math.PI / 2;
  marker.position.y = 0.268;
  scene.add(marker);

  const tokens = [];
  const activeFx = [];
  const springs = [];
  let animating = false;
  let pickSet = null;
  let hoverIndex = null;
  let camAnim = null;
  let followMode = false;
  const followTarget = new THREE.Vector3();
  let hasFollow = false;
  let shakeTime = 0;
  let running = true;
  let speedScale = 1;

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  }

  function initStaticBoard(state) {
    state.cells.forEach((cell, index) => {
      const tex = tilePlaqueTexture(cell, maxAniso);
      const plane = new THREE.Mesh(
        new THREE.PlaneGeometry(TILE * 0.93, TILE * 0.93),
        new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82 })
      );
      const center = cellCenter(index);
      const yaw = cellYaw(index);
      plane.rotation.order = "YXZ";
      plane.rotation.y = yaw;
      plane.rotation.x = -Math.PI / 2;
      plane.position.set(center.x, 0.258, center.z);
      plane.receiveShadow = true;
      plane.userData.index = index;
      scene.add(plane);
      pickables.push(plane);

      // 特殊街市建筑永久微缩地标
      if (cell.type !== "property") {
        const lm = makeSpecialLandmark(cell);
        if (lm) {
          const inn = outward(index).multiplyScalar(-0.26);
          lm.position.set(center.x + inn.x, 0.258, center.z + inn.z);
          lm.rotation.y = yaw;
          lm.userData.index = index;
          landmarkRoot.add(lm);
          pickables.push(lm);
        }
      }
    });
  }

  function ensureTokens(state) {
    while (tokens.length < state.players.length) {
      const seat = tokens.length;
      const token = makePlayerPawn(seat, state.players[seat], loader);
      token.userData.cell = 0;
      token.position.copy(tokenPos(0, seat));
      scene.add(token);
      tokens.push(token);
    }
  }

  let ownerColors = ["#e23b3b", "#3c7ad9", "#2f9e62", "#e0a12a"];

  function placeBuilding(index, cell) {
    const owned = cell.owner != null;
    const lvl = cell.level || 0;
    const key = `${lvl}:${cell.owner ?? "-"}`;
    if (buildingKeys[index] === key) return;

    const prevLvl = buildingLevels[index] || 0;
    const wasOwned = buildingKeys[index] && !buildingKeys[index].endsWith(":-");

    if (buildings[index]) {
      buildingRoot.remove(buildings[index]);
      disposeObject(buildings[index]);
      const at = pickables.indexOf(buildings[index]);
      if (at >= 0) pickables.splice(at, 1);
      buildings[index] = null;
    }
    buildingKeys[index] = key;
    buildingLevels[index] = lvl;

    if (cell.type !== "property" || !owned) return;

    const ownerColor = ownerColors[cell.owner] || "#e2b56a";
    const districtColor = GROUP_COLOR[cell.group] || "#c4473a";
    const model = makePropertyStructure(lvl, ownerColor, districtColor);
    const center = cellCenter(index);
    const inn = outward(index).multiplyScalar(-0.24);
    model.position.set(center.x + inn.x, 0.258, center.z + inn.z);
    model.rotation.y = cellYaw(index);
    model.userData.index = index;
    buildingRoot.add(model);
    buildings[index] = model;
    pickables.push(model);

    if (lvl > prevLvl || (!wasOwned && owned)) {
      model.scale.set(0.72, 0.06, 0.72);
      springs.push({ target: model, t0: performance.now(), dur: 520 });
    }
  }

  let trapSig = "";
  function syncTraps(traps) {
    const nextSig = traps.map((t) => `${t.id}:${t.kind}:${t.at}:${t.fuse ?? ""}`).join("|");
    if (nextSig === trapSig) return;
    trapSig = nextSig;
    for (const child of [...trapRoot.children]) {
      trapRoot.remove(child);
      disposeObject(child);
    }
    for (const trap of traps) {
      const model = makeTrap(trap);
      const center = cellCenter(trap.at);
      const out = outward(trap.at).multiplyScalar(0.14);
      model.position.set(center.x + out.x, 0.26, center.z + out.z);
      model.rotation.y = cellYaw(trap.at);
      trapRoot.add(model);
    }
  }

  function syncPawnAttachments(player, token) {
    // 1. 行进方向指针旋转
    const tang = forwardTangent(player.position, player.dir);
    if (token.userData.baseGroup) {
      token.userData.baseGroup.rotation.y = Math.atan2(tang.x, tang.z);
    }

    // 2. 贴身定时炸弹同步
    const bombSlot = token.userData.bombSlot;
    if (bombSlot) {
      if (player.bomb && !player.bankrupt) {
        bombSlot.visible = true;
        if (bombSlot.userData.shownFuse !== player.bomb.fuse) {
          bombSlot.userData.shownFuse = player.bomb.fuse;
          for (const c of [...bombSlot.userData.fuseHost.children]) {
            bombSlot.userData.fuseHost.remove(c);
            disposeObject(c);
          }
          bombSlot.userData.fuseHost.add(badgeSprite(player.bomb.fuse, "#5c120e", "#ffcf70", 0.28));
        }
      } else {
        bombSlot.visible = false;
        bombSlot.userData.shownFuse = -1;
      }
    }

    // 3. 附身神仙立体灵偶同步
    const godSlot = token.userData.godSlot;
    if (godSlot) {
      const godKey = !player.bankrupt && player.god ? player.god.id : "";
      if (token.userData.shownGod !== godKey) {
        token.userData.shownGod = godKey;
        for (const c of [...godSlot.children]) {
          godSlot.remove(c);
          disposeObject(c);
        }
        if (godKey) {
          godSlot.add(makeGodFigurine(godKey));
        }
      }
    }
  }

  function updateTileHighlights(activeCellIndex = -1, activeColor = "#e2b56a") {
    for (let i = 0; i < tileMats.length; i++) {
      const canPick = pickSet?.has(i);
      const isHover = hoverIndex === i;
      pickRings[i].visible = !!canPick;
      if (canPick) {
        tileMats[i].emissive.setHex(isHover ? 0xffe082 : 0xdca84a);
        tileMats[i].emissiveIntensity = isHover ? 0.52 : 0.26;
      } else if (i === activeCellIndex) {
        tileMats[i].emissive.set(activeColor);
        tileMats[i].emissiveIntensity = 0.22;
      } else if (isHover) {
        tileMats[i].emissive.setHex(0xe2b56a);
        tileMats[i].emissiveIntensity = 0.12;
      } else {
        tileMats[i].emissive.setHex(0x000000);
        tileMats[i].emissiveIntensity = 0;
      }
    }
  }

  let labelsReady = false;
  let lastActivePos = -1;
  let lastActiveColor = "#e2b56a";

  function sync(state) {
    if (!state) return;
    ownerColors = state.players.map((p) => p.color);
    if (!labelsReady) {
      initStaticBoard(state);
      labelsReady = true;
    }
    ensureTokens(state);
    state.cells.forEach((cell, index) => {
      placeBuilding(index, cell);
    });
    syncTraps(state.traps);

    state.players.forEach((player, seat) => {
      const token = tokens[seat];
      if (!token) return;
      token.visible = !player.bankrupt;
      if (!animating) {
        token.userData.cell = player.position;
        token.position.copy(tokenPos(player.position, seat));
      }
      syncPawnAttachments(player, token);
    });

    const here = state.players[state.turn];
    if (here && !here.bankrupt && state.phase !== "ended") {
      const spot = cellCenter(here.position);
      marker.visible = true;
      marker.position.set(spot.x, 0.268, spot.z);
      marker.material.color.set(here.color || "#e2b56a");
      lastActivePos = here.position;
      lastActiveColor = here.color || "#e2b56a";
      if (followMode && !animating) {
        followTarget.copy(spot);
        hasFollow = true;
      }
    } else {
      marker.visible = false;
      lastActivePos = -1;
    }
    updateTileHighlights(lastActivePos, lastActiveColor);
  }

  /* ====================== 3D 场景事件视觉特效（爆炸、清道、神仙降临、护盾、飞钱、收市烟花） ====================== */

  function spawnRing(x, z, colorHex = 0xffd36a, maxScale = 2.6, dur = 560) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(GEO.ring, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.28, z);
    fxRoot.add(mesh);
    activeFx.push({ kind: "ring", mesh, mat, maxScale, t0: performance.now(), dur });
  }

  function spawnSparks(x, y, z, colorHex = 0xffb84d, count = 14, speed = 1.3) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
      const mesh = new THREE.Mesh(GEO.spark, mat);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = (0.45 + Math.random() * 0.8) * speed;
      mesh.position.set(x, y, z);
      fxRoot.add(mesh);
      activeFx.push({
        kind: "spark",
        mesh,
        mat,
        y0: y,
        vx: Math.cos(ang) * spd,
        vy: (1.4 + Math.random() * 1.3) * speed,
        vz: Math.sin(ang) * spd,
        t0: performance.now(),
        dur: 650 + Math.random() * 240,
      });
    }
  }

  function playFx(fx) {
    if (!fx) return;
    const c = fx.cell != null ? cellCenter(fx.cell) : new THREE.Vector3();

    if (fx.kind === "explode") {
      shakeTime = performance.now() + 420;
      spawnRing(c.x, c.z, 0xff4d26, 4.2, 620);
      spawnSparks(c.x, 0.35, c.z, 0xff6a2b, 20, 1.55);
      const mat = new THREE.MeshBasicMaterial({ color: 0xff9238, transparent: true, opacity: 0.9 });
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 12), mat);
      ball.position.set(c.x, 0.42, c.z);
      fxRoot.add(ball);
      activeFx.push({ kind: "fireball", mesh: ball, mat, t0: performance.now(), dur: 480 });
      return;
    }

    if (fx.kind === "sweep" && Array.isArray(fx.cells)) {
      fx.cells.forEach((cellIdx, idx) => {
        setTimeout(() => {
          const pos = cellCenter(cellIdx);
          spawnRing(pos.x, pos.z, 0x7ef5d8, 2.4, 420);
          spawnSparks(pos.x, 0.3, pos.z, 0xffe48f, 6, 0.9);
        }, idx * 55);
      });
      return;
    }

    if (fx.kind === "god") {
      const col =
        fx.godId === "wealth"
          ? 0xffcf4d
          : fx.godId === "fortune"
            ? 0x4ef0b8
            : fx.godId === "poor"
              ? 0x8090a8
              : 0xb082ff;
      spawnRing(c.x, c.z, col, 3.4, 780);
      spawnSparks(c.x, 0.4, c.z, col, 16, 1.2);
      const mat = new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.56, 3.4, 18, 1, true), mat);
      beam.position.set(c.x, 1.85, c.z);
      fxRoot.add(beam);
      activeFx.push({ kind: "beam", mesh: beam, mat, t0: performance.now(), dur: 820 });
      return;
    }

    if (fx.kind === "shield") {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x56f2c2,
        transparent: true,
        opacity: 0.58,
        wireframe: false,
        depthWrite: false,
      });
      const dome = new THREE.Mesh(new THREE.SphereGeometry(0.55, 18, 14), mat);
      dome.position.set(c.x, 0.45, c.z);
      fxRoot.add(dome);
      activeFx.push({ kind: "dome", mesh: dome, mat, t0: performance.now(), dur: 580 });
      spawnRing(c.x, c.z, 0x56f2c2, 2.5, 520);
      return;
    }

    if (fx.kind === "transfer" && fx.toId != null && tokens[fx.toId]) {
      const start = new THREE.Vector3(c.x, 0.45, c.z);
      const end = tokens[fx.toId].position.clone().add(new THREE.Vector3(0, 0.45, 0));
      for (let i = 0; i < 6; i++) {
        const mat = new THREE.MeshStandardMaterial({
          color: 0xffcf56,
          metalness: 0.85,
          roughness: 0.2,
          emissive: 0x8a5808,
          emissiveIntensity: 0.35,
        });
        const coin = new THREE.Mesh(GEO.coin, mat);
        coin.visible = false;
        fxRoot.add(coin);
        activeFx.push({
          kind: "coin",
          mesh: coin,
          mat,
          start: start.clone(),
          end: end.clone(),
          delay: i * 50,
          t0: performance.now(),
          dur: 540,
        });
      }
      return;
    }

    if (fx.kind === "buy" || fx.kind === "build" || fx.kind === "salary") {
      spawnRing(c.x, c.z, 0xffd36a, 2.5, 520);
      spawnSparks(c.x, 0.34, c.z, 0xffd36a, 10, 1.0);
      return;
    }

    if (fx.kind === "demolish" || fx.kind === "trap_place" || fx.kind === "block") {
      spawnRing(c.x, c.z, 0xe26a48, 2.2, 460);
      spawnSparks(c.x, 0.32, c.z, 0xd8c3a5, 9, 0.85);
      return;
    }

    if (fx.kind === "closing") {
      const colors = [0xffd35a, 0xff5e4d, 0x56f0be, 0xffa64d];
      colors.forEach((col, idx) => {
        setTimeout(() => {
          const ang = (idx / colors.length) * Math.PI * 2;
          spawnSparks(Math.cos(ang) * 2.2, 2.2, Math.sin(ang) * 2.2, col, 22, 1.6);
        }, idx * 210);
      });
    }
  }

  /* ====================== 物理感单骰投掷与走路动画 ====================== */

  async function spinDie(face) {
    const targetQuat = dieQuatForFace(face, (Math.random() - 0.5) * 0.8);
    const startPos = new THREE.Vector3((Math.random() - 0.5) * 1.6, DIE_FLOOR_Y + 2.2, 3.1);
    const endPos = new THREE.Vector3((Math.random() - 0.5) * 0.45, DIE_FLOOR_Y, 1.55 + (Math.random() - 0.5) * 0.35);
    const spin = {
      x: (Math.random() > 0.5 ? 1 : -1) * (13 + Math.random() * 6),
      y: (Math.random() * 2 - 1) * 12,
      z: (Math.random() > 0.5 ? 1 : -1) * (13 + Math.random() * 6),
    };
    const dur = Math.max(260, Math.round(740 / Math.pow(speedScale, 0.7)));
    const t0 = performance.now();
    let snapQuat = null;
    let bounced = false;

    await new Promise((resolve) => {
      function step(now) {
        const u = Math.min(1, (now - t0) / dur);
        const easeXZ = 1 - Math.pow(1 - u, 2.2);
        const px = THREE.MathUtils.lerp(startPos.x, endPos.x, easeXZ);
        const pz = THREE.MathUtils.lerp(startPos.z, endPos.z, easeXZ);

        let py = DIE_FLOOR_Y;
        if (u < 0.46) {
          const k = u / 0.46;
          py = DIE_FLOOR_Y + (startPos.y - DIE_FLOOR_Y) * (1 - k * k);
        } else if (u < 0.76) {
          if (!bounced) {
            bounced = true;
            spawnRing(px, pz, 0xf5d487, 1.6, 360);
          }
          const k = (u - 0.46) / 0.3;
          py = DIE_FLOOR_Y + Math.sin(k * Math.PI) * 0.88;
        } else {
          const k = (u - 0.76) / 0.24;
          py = DIE_FLOOR_Y + Math.sin(k * Math.PI) * 0.24;
        }
        die.position.set(px, py, pz);

        if (u < 0.72) {
          const s = 1 - Math.pow(1 - u / 0.72, 1.4);
          die.rotation.set(spin.x * s, spin.y * s, spin.z * s);
          if (u > 0.66 && !snapQuat) snapQuat = die.quaternion.clone();
        } else {
          if (!snapQuat) snapQuat = die.quaternion.clone();
          const k = (u - 0.72) / 0.28;
          const e = k * k * (3 - 2 * k);
          die.quaternion.slerpQuaternions(snapQuat, targetQuat, e);
        }

        if (u < 1) requestAnimationFrame(step);
        else resolve();
      }
      requestAnimationFrame(step);
    });
    die.position.copy(endPos);
    die.quaternion.copy(targetQuat);
    await wait(Math.max(30, Math.round(70 / speedScale)));
  }

  function moveAlong(id, index, height) {
    const token = tokens[id];
    const start = token.position.clone();
    const end = tokenPos(index, id);
    const baseDur = height > 1 ? 660 : 210;
    const dur = Math.max(65, Math.round(baseDur / speedScale));
    const t0 = performance.now();
    if (token.userData.baseGroup) {
      token.userData.baseGroup.rotation.y = Math.atan2(end.x - start.x, end.z - start.z);
    }
    return new Promise((resolve) => {
      function step(now) {
        const u = Math.min(1, (now - t0) / dur);
        const e = u * u * (3 - 2 * u);
        token.position.lerpVectors(start, end, e);
        token.position.y += Math.sin(u * Math.PI) * height;
        if (followMode) {
          followTarget.copy(token.position);
          hasFollow = true;
        }
        if (u < 1) requestAnimationFrame(step);
        else {
          token.userData.cell = index;
          token.position.copy(end);
          hooks.onStep?.(index);
          resolve();
        }
      }
      requestAnimationFrame(step);
    });
  }

  async function play(plan, playerId) {
    animating = true;
    try {
      await spinDie(plan.face);
      for (const index of plan.path) await moveAlong(playerId, index, 0.36);
      if (plan.hospital) {
        const blastEvent = plan.events.find((e) => e.type === "mine" || e.type === "explode");
        if (blastEvent) playFx({ kind: "explode", cell: blastEvent.at });
        await moveAlong(playerId, HOSPITAL_INDEX, 1.75);
      }
    } finally {
      animating = false;
    }
  }

  async function fly(playerId, from, to) {
    animating = true;
    try {
      tokens[playerId].position.copy(tokenPos(from, playerId));
      tokens[playerId].userData.cell = from;
      await moveAlong(playerId, to, 1.85);
    } finally {
      animating = false;
    }
  }

  function setPick(indices) {
    pickSet = indices?.length ? new Set(indices) : null;
    updateTileHighlights(lastActivePos, lastActiveColor);
    canvas.style.cursor = pickSet ? "pointer" : "";
  }

  function setPace(paceValue) {
    speedScale = Math.max(1, Number(paceValue) || 1);
  }

  function setFollow(on) {
    followMode = !!on;
    if (followMode && lastActivePos >= 0) {
      followTarget.copy(cellCenter(lastActivePos));
      hasFollow = true;
    }
    return followMode;
  }

  function focusCell(index, closeup = true) {
    const center = cellCenter(index);
    const out = outward(index);
    const camPos = center
      .clone()
      .addScaledVector(out, closeup ? 5.8 : 9.2)
      .add(new THREE.Vector3(0, closeup ? 5.2 : 8.8, 0));
    camAnim = {
      from: camera.position.clone(),
      to: camPos,
      targetFrom: controls.target.clone(),
      targetTo: center.clone().setY(0.3),
      t0: performance.now(),
      dur: 620,
    };
  }

  function setCamera(mode) {
    if (mode === "close") {
      focusCell(lastActivePos >= 0 ? lastActivePos : 0, true);
      return;
    }
    const preset = CAM[mode] || CAM.iso;
    camAnim = {
      from: camera.position.clone(),
      to: new THREE.Vector3(...preset.pos),
      targetFrom: controls.target.clone(),
      targetTo: new THREE.Vector3(...preset.target),
      t0: performance.now(),
      dur: 640,
    };
  }

  function projectCell(index, yOffset = 0.85) {
    if (index == null || index < 0 || index >= CELL_COUNT) return null;
    const v = cellCenter(index).setY(0.26 + yOffset);
    v.project(camera);
    if (v.z > 1) return null;
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
    };
  }

  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let down = null;

  function hitIndex(event) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(pickables, true);
    for (const hit of hits) {
      let node = hit.object;
      while (node) {
        if (node.userData?.index != null) return node.userData.index;
        node = node.parent;
      }
    }
    return null;
  }

  canvas.addEventListener("pointerdown", (event) => {
    down = { x: event.clientX, y: event.clientY };
    camAnim = null;
  });
  canvas.addEventListener("pointermove", (event) => {
    const idx = hitIndex(event);
    if (idx !== hoverIndex) {
      hoverIndex = idx;
      updateTileHighlights(lastActivePos, lastActiveColor);
    }
    if (pickSet) {
      canvas.style.cursor = idx != null && pickSet.has(idx) ? "pointer" : "not-allowed";
    } else {
      canvas.style.cursor = idx != null ? "pointer" : "grab";
    }
  });
  canvas.addEventListener("pointerleave", () => {
    hoverIndex = null;
    updateTileHighlights(lastActivePos, lastActiveColor);
  });
  canvas.addEventListener("pointerup", (event) => {
    if (!down) return;
    const dx = event.clientX - down.x;
    const dy = event.clientY - down.y;
    down = null;
    if (dx * dx + dy * dy > 28) return;
    const index = hitIndex(event);
    if (index == null) return;
    if (pickSet) {
      if (pickSet.has(index)) hooks.onPick?.(index);
      return;
    }
    hooks.onInspect?.(index);
  });

  function updateFx(now, time) {
    // 建筑弹性生长
    for (let i = springs.length - 1; i >= 0; i--) {
      const sp = springs[i];
      const t = Math.min(1, (now - sp.t0) / sp.dur);
      if (t >= 1) {
        sp.target.scale.set(1, 1, 1);
        springs.splice(i, 1);
      } else {
        const over = 1 - Math.exp(-6 * t) * Math.cos(10 * t);
        const xz = 0.78 + 0.22 * Math.min(1.12, over);
        sp.target.scale.set(xz, Math.max(0.06, over), xz);
      }
    }

    // 招幌微摆
    buildingRoot.traverse((node) => {
      if (node.userData?.flutter) {
        node.rotation.y = Math.sin(time * 3.4 + node.position.x) * 0.14;
      }
    });

    // 特效粒子更新
    for (let i = activeFx.length - 1; i >= 0; i--) {
      const fx = activeFx[i];
      const elapsed = now - fx.t0 - (fx.delay || 0);
      if (elapsed < 0) continue;
      const t = Math.min(1, elapsed / fx.dur);
      if (fx.kind === "ring") {
        const s = 0.5 + t * fx.maxScale;
        fx.mesh.scale.set(s, s, 1);
        fx.mat.opacity = (1 - t) * 0.9;
      } else if (fx.kind === "spark") {
        const dt = elapsed * 0.001;
        fx.mesh.position.y = fx.y0 + fx.vy * dt - 2.6 * dt * dt;
        fx.mesh.position.x += fx.vx * 0.016;
        fx.mesh.position.z += fx.vz * 0.016;
        fx.mesh.rotation.x += 0.15;
        fx.mesh.rotation.y += 0.14;
        fx.mat.opacity = 1 - t;
      } else if (fx.kind === "fireball") {
        const s = 0.6 + t * 3.2;
        fx.mesh.scale.setScalar(s);
        fx.mat.opacity = (1 - t) * 0.85;
      } else if (fx.kind === "beam") {
        const s = 1 + t * 0.55;
        fx.mesh.scale.set(s, 1 + t * 0.3, s);
        fx.mat.opacity = (1 - t) * 0.55;
      } else if (fx.kind === "dome") {
        const s = 0.85 + Math.sin(t * Math.PI) * 0.45;
        fx.mesh.scale.setScalar(s);
        fx.mat.opacity = (1 - t) * 0.6;
      } else if (fx.kind === "coin") {
        fx.mesh.visible = true;
        const e = t * t * (3 - 2 * t);
        fx.mesh.position.lerpVectors(fx.start, fx.end, e);
        fx.mesh.position.y += Math.sin(t * Math.PI) * 1.5;
        fx.mesh.rotation.x += 0.22;
        fx.mesh.rotation.z += 0.18;
      }
      if (t >= 1) {
        fxRoot.remove(fx.mesh);
        disposeObject(fx.mesh);
        activeFx.splice(i, 1);
      }
    }
  }

  function frame(now) {
    if (!running) return;
    requestAnimationFrame(frame);
    const time = now * 0.001;

    if (camAnim) {
      const k = Math.min(1, (now - camAnim.t0) / camAnim.dur);
      const e = k * k * (3 - 2 * k);
      camera.position.lerpVectors(camAnim.from, camAnim.to, e);
      controls.target.lerpVectors(camAnim.targetFrom, camAnim.targetTo, e);
      if (k >= 1) camAnim = null;
    } else if (followMode && hasFollow) {
      const desired = followTarget.clone().setY(0.24);
      const delta = desired.sub(controls.target);
      if (delta.lengthSq() > 0.0001) {
        delta.multiplyScalar(0.085);
        controls.target.add(delta);
        camera.position.add(delta);
      }
    }

    // 爆炸微震屏反馈
    if (now < shakeTime) {
      const mag = ((shakeTime - now) / 420) * 0.12;
      camera.position.x += (Math.random() - 0.5) * mag;
      camera.position.y += (Math.random() - 0.5) * mag;
    }

    controls.target.x = THREE.MathUtils.clamp(controls.target.x, -7.8, 7.8);
    controls.target.z = THREE.MathUtils.clamp(controls.target.z, -7.8, 7.8);
    controls.target.y = THREE.MathUtils.clamp(controls.target.y, -0.3, 2.2);

    tokens.forEach((token, seat) => {
      if (!token.visible) return;
      if (!animating) {
        const base = tokenPos(token.userData.cell || 0, seat);
        token.position.copy(base);
        token.position.y += Math.sin(time * 2.3 + seat) * 0.022;
      }
      // 贴身炸弹火花闪烁
      const bombSlot = token.userData.bombSlot;
      if (bombSlot?.visible && bombSlot.userData.spark) {
        const s = 0.8 + Math.sin(time * 18) * 0.35;
        bombSlot.userData.spark.scale.setScalar(s);
        bombSlot.position.y = 0.62 + Math.abs(Math.sin(time * 5.5)) * 0.05;
      }
      // 附身神仙灵偶轻盈环绕悬浮
      const godSlot = token.userData.godSlot;
      if (godSlot && godSlot.children.length) {
        const ang = time * 1.4 + seat;
        godSlot.position.set(Math.cos(ang) * 0.3, 0.42 + Math.sin(time * 3.1) * 0.05, Math.sin(ang) * 0.3);
      }
    });

    marker.scale.setScalar(1 + Math.sin(time * 4.2) * 0.055);
    for (let i = 0; i < pickRings.length; i++) {
      if (pickRings[i].visible) {
        pickRings[i].scale.setScalar(0.96 + Math.sin(time * 5 + i * 0.4) * 0.05);
      }
    }
    trapRoot.traverse((node) => {
      if (node.userData?.pulse && node.material?.emissiveIntensity != null) {
        node.material.emissiveIntensity = 0.4 + (Math.sin(time * 8) * 0.5 + 0.5) * 0.9;
      }
    });
    for (const l of lanterns) {
      l.position.y = 1.28 + Math.sin(time * 2.1 + l.position.x) * 0.015;
    }

    updateFx(now, time);
    controls.update();
    renderer.render(scene, camera);
  }

  const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => resize()) : null;
  ro?.observe(canvas);
  window.addEventListener("resize", resize);
  resize();
  requestAnimationFrame(frame);

  return {
    sync,
    play,
    fly,
    playFx,
    setPick,
    setPace,
    setFollow,
    focusCell,
    setCamera,
    projectCell,
    resize,
    dispose() {
      running = false;
      ro?.disconnect();
      window.removeEventListener("resize", resize);
      controls.dispose();
      renderer.dispose();
    },
  };
}

export const LEVELS = LEVEL_NAME;
