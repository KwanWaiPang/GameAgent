/**
 * 典藏级实体桌面棋盘（Three.js r180）。
 * 规则在 engine.js，此处负责三维场景、材质光照、程序化地标/建筑/棋子、物理感双骰、镜头跟随与事件特效。
 * 坐标：棋盘在 XZ 平面，Y 向上；起点在右下近处，顺时针走向 -X。
 */
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { getActiveMap, GROUP_COLORS, MAX_BUILD_LEVEL } from "./data.js";

const FONT = '"Noto Serif SC","Songti SC","SimSun","Microsoft YaHei",serif';

const BOARD_HALF = 10.2;
const FRAME = 0.76;
const OUTER = BOARD_HALF + FRAME;
const CORNER = 2.72;
const GUTTER = 0.07;
const SLOT = (BOARD_HALF * 2 - CORNER * 2) / 9;
const SIDE_W = SLOT - GUTTER;
const SIDE_D = CORNER - GUTTER;
const CORNER_SIZE = CORNER - GUTTER;
const TILE_H = 0.18;
const BASE_TOP = 0.26;
const PRINT_INSET = 0.095;

const CAM = {
  table: { pos: [0, 26.5, 15.2], target: [0, 0, 0.3] },
  top: { pos: [0, 32.5, 0.04], target: [0, 0, 0] },
  low: { pos: [14.6, 11.8, 14.8], target: [0, 0.2, 0] },
};

let ANISO = 8;

let theme = {
  paper: "#f4efe4",
  ink: "#2a2118",
  price: "#7a3030",
  center: "world",
  name: "世界之旅",
  en: "WORLD TOUR",
  felt: "#1c5a38",
};

/* ====================== 共享材质与几何体池（零重复分配、60fps 友好） ====================== */

const cardboardMat = new THREE.MeshStandardMaterial({
  color: 0xe6d6c0,
  roughness: 0.76,
  metalness: 0.02,
});
const brassMat = new THREE.MeshStandardMaterial({
  color: 0xd6b168,
  metalness: 0.86,
  roughness: 0.26,
});
const darkBrassMat = new THREE.MeshStandardMaterial({
  color: 0x8b6b35,
  metalness: 0.78,
  roughness: 0.36,
});
const stonePlinthMat = new THREE.MeshStandardMaterial({
  color: 0xdcd2c2,
  roughness: 0.72,
  metalness: 0.03,
});
const hedgeMat = new THREE.MeshStandardMaterial({
  color: 0x2d6e3e,
  roughness: 0.82,
  metalness: 0.02,
});
const houseWallMat = new THREE.MeshPhysicalMaterial({
  color: 0xf4ece0,
  roughness: 0.48,
  metalness: 0.02,
  clearcoat: 0.18,
});
const houseRoofMat = new THREE.MeshPhysicalMaterial({
  color: 0x1b8a42,
  roughness: 0.34,
  metalness: 0.04,
  clearcoat: 0.38,
  clearcoatRoughness: 0.28,
});
const villaWallMat = new THREE.MeshPhysicalMaterial({
  color: 0xf8f0e2,
  roughness: 0.42,
  metalness: 0.03,
  clearcoat: 0.25,
});
const villaRoofMat = new THREE.MeshPhysicalMaterial({
  color: 0x1f6e8c,
  roughness: 0.32,
  metalness: 0.08,
  clearcoat: 0.42,
});
const hotelWallMat = new THREE.MeshPhysicalMaterial({
  color: 0xfaf3e6,
  roughness: 0.36,
  metalness: 0.05,
  clearcoat: 0.32,
});
const hotelRoofMat = new THREE.MeshPhysicalMaterial({
  color: 0xb02a24,
  roughness: 0.28,
  metalness: 0.08,
  clearcoat: 0.45,
  clearcoatRoughness: 0.22,
});
const trimMat = new THREE.MeshStandardMaterial({ color: 0x32241a, roughness: 0.55 });
const windowMat = new THREE.MeshStandardMaterial({
  color: 0xffe8b8,
  emissive: 0xffb354,
  emissiveIntensity: 0.65,
  roughness: 0.22,
});
const ironMat = new THREE.MeshStandardMaterial({
  color: 0x26292e,
  roughness: 0.42,
  metalness: 0.72,
});
const copperMat = new THREE.MeshStandardMaterial({
  color: 0xb86b3d,
  roughness: 0.36,
  metalness: 0.76,
});
const crimsonMat = new THREE.MeshStandardMaterial({
  color: 0xb62924,
  roughness: 0.42,
  metalness: 0.12,
});

const GEO = {
  standBottom: new THREE.CylinderGeometry(0.17, 0.195, 0.034, 24),
  standRing: new THREE.CylinderGeometry(0.145, 0.16, 0.022, 24),
  // 小屋（1-2级）
  cottagePlinth: new THREE.BoxGeometry(0.22, 0.028, 0.22),
  cottageBody: new THREE.BoxGeometry(0.19, 0.14, 0.18),
  cottageRoof: new THREE.ConeGeometry(0.165, 0.12, 4),
  cottageChimney: new THREE.BoxGeometry(0.038, 0.08, 0.038),
  cottageDoor: new THREE.BoxGeometry(0.048, 0.068, 0.018),
  cottageWin: new THREE.BoxGeometry(0.042, 0.04, 0.018),
  // 花园别墅（3级）
  villaBase: new THREE.BoxGeometry(0.58, 0.03, 0.3),
  villaMain: new THREE.BoxGeometry(0.32, 0.21, 0.22),
  villaWing: new THREE.BoxGeometry(0.2, 0.16, 0.18),
  villaRoofMain: new THREE.ConeGeometry(0.25, 0.13, 4),
  villaRoofWing: new THREE.ConeGeometry(0.16, 0.1, 4),
  villaHedge: new THREE.BoxGeometry(0.18, 0.045, 0.05),
  // 豪华酒店（4级）
  hotelBase: new THREE.BoxGeometry(0.58, 0.036, 0.32),
  hotelBody: new THREE.BoxGeometry(0.48, 0.25, 0.24),
  hotelTower: new THREE.BoxGeometry(0.24, 0.14, 0.2),
  hotelRoof: new THREE.BoxGeometry(0.52, 0.04, 0.27),
  hotelCrown: new THREE.ConeGeometry(0.16, 0.11, 4),
  hotelCanopy: new THREE.BoxGeometry(0.16, 0.024, 0.09),
  hotelDoor: new THREE.BoxGeometry(0.085, 0.105, 0.02),
  hotelWin: new THREE.BoxGeometry(0.052, 0.044, 0.02),
  // 业主铭牌
  badgeFrame: new THREE.BoxGeometry(0.36, 0.032, 0.12),
  badgeFill: new THREE.BoxGeometry(0.31, 0.04, 0.085),
  // 特效几何体
  coin: new THREE.CylinderGeometry(0.11, 0.11, 0.03, 16),
  ring: new THREE.RingGeometry(0.18, 0.28, 32),
  spark: new THREE.OctahedronGeometry(0.06, 0),
};

function makeTex(canvas, repeat, isColor = true) {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = ANISO;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  tex.needsUpdate = true;
  return tex;
}

function speckle(ctx, w, h, n = 900) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 0.042;
    ctx.fillStyle = Math.random() > 0.5 ? `rgba(90,60,30,${a})` : `rgba(255,255,255,${a})`;
    ctx.fillRect(Math.random() * w, Math.random() * h, 1.4, 1.4);
  }
}

function hexToRgba(hex, a) {
  const n = String(hex).replace("#", "");
  const r = parseInt(n.slice(0, 2), 16);
  const g = parseInt(n.slice(2, 4), 16);
  const b = parseInt(n.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${a})`;
}

function bandOf(def) {
  if (def.type === "property") return GROUP_COLORS[def.group] || "#8d6e63";
  return (
    {
      station: "#282b30",
      utility: "#1565c0",
      chance: "#e66a12",
      fate: "#5e2a84",
      tax: "#4e6470",
      go: "#c62828",
      jail: "#4c5f6b",
      park: "#2e7d32",
      gotojail: "#b71c1c",
    }[def.type] || "#6d5a48"
  );
}

function categoryOf(def) {
  return (
    {
      property: "城市地产",
      station: "铁路车站",
      utility: "公用事业",
      chance: "机会",
      fate: "命运",
      tax: "税款",
      go: "起点",
      jail: "暂停",
      park: "休憩广场",
      gotojail: "强制暂停",
    }[def.type] || ""
  );
}

function splitName(name) {
  const chars = Array.from(name || "");
  if (chars.length <= 3) return [chars.join("")];
  const mid = Math.ceil(chars.length / 2);
  return [chars.slice(0, mid).join(""), chars.slice(mid).join("")];
}

function drawLines(ctx, lines, cx, cy, maxW, maxH, weight, color) {
  const longest = Math.max(...lines.map((l) => Array.from(l).length), 1);
  let size = Math.min(
    Math.floor((maxH / lines.length) * 0.86),
    Math.floor((maxW * 0.94) / longest)
  );
  size = Math.max(28, Math.min(size, 168));
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${weight} ${size}px ${FONT}`;
  const widest = Math.max(...lines.map((l) => ctx.measureText(l).width), 1);
  if (widest > maxW) {
    size = Math.max(22, Math.floor(size * (maxW / widest) * 0.96));
    ctx.font = `${weight} ${size}px ${FONT}`;
  }
  const gap = size * 1.12;
  const total = gap * lines.length;
  lines.forEach((line, i) => {
    ctx.fillText(line, cx, cy - total / 2 + gap * (i + 0.5));
  });
}

function motifFor(def) {
  return (
    {
      station: "rail",
      utility: "drop",
      chance: "spark",
      fate: "spark",
      go: "sail",
      jail: "gate",
      park: "tree",
      gotojail: "gate",
      tax: "market",
    }[def.type] || null
  );
}

function drawMotif(ctx, kind, x, y, s, color) {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = Math.max(2.2, s * 0.09);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const u = s * 0.46;
  const poly = (pts, fill = false) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    if (fill) ctx.fill();
    else ctx.stroke();
  };
  if (kind === "pagoda") {
    poly([[0, -u], [u, -u * 0.35], [-u, -u * 0.35]], true);
    poly([[0, -u * 0.15], [u * 0.82, u * 0.28], [-u * 0.82, u * 0.28]], true);
    ctx.fillRect(-u * 0.16, u * 0.28, u * 0.32, u * 0.42);
  } else if (kind === "bridge") {
    ctx.beginPath();
    ctx.moveTo(-u, u * 0.35);
    ctx.quadraticCurveTo(0, -u * 0.85, u, u * 0.35);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-u, u * 0.35);
    ctx.lineTo(u, u * 0.35);
    ctx.stroke();
  } else if (kind === "dome") {
    ctx.beginPath();
    ctx.arc(0, u * 0.1, u * 0.62, Math.PI, 0);
    ctx.fill();
    ctx.fillRect(-u * 0.72, u * 0.08, u * 1.44, u * 0.16);
    ctx.beginPath();
    ctx.arc(0, -u * 0.55, u * 0.1, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "sail") {
    poly([[-u * 0.15, u], [-u * 0.15, -u], [u * 0.7, u * 0.15]], true);
    ctx.beginPath();
    ctx.moveTo(-u * 0.7, u * 0.55);
    ctx.quadraticCurveTo(0, u * 0.15, u * 0.75, u * 0.55);
    ctx.stroke();
  } else if (kind === "gate") {
    ctx.strokeRect(-u * 0.7, -u * 0.15, u * 1.4, u * 0.9);
    ctx.beginPath();
    ctx.arc(0, -u * 0.15, u * 0.38, Math.PI, 0);
    ctx.stroke();
  } else if (kind === "peak") {
    poly([[-u, u * 0.55], [0, -u], [u * 0.35, u * 0.1], [u, u * 0.55]], true);
  } else if (kind === "tree") {
    ctx.beginPath();
    ctx.arc(0, -u * 0.15, u * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-u * 0.08, u * 0.2, u * 0.16, u * 0.45);
  } else if (kind === "wall") {
    ctx.fillRect(-u * 0.8, -u * 0.05, u * 1.6, u * 0.7);
    ctx.fillRect(-u * 0.15, -u * 0.55, u * 0.3, u * 0.55);
  } else if (kind === "lantern") {
    poly([[0, -u], [-u * 0.45, -u * 0.2], [-u * 0.35, u * 0.45], [u * 0.35, u * 0.45], [u * 0.45, -u * 0.2]], true);
  } else if (kind === "market") {
    poly([[-u, u * 0.15], [0, -u * 0.55], [u, u * 0.15]], true);
    ctx.fillRect(-u * 0.7, u * 0.15, u * 1.4, u * 0.12);
  } else if (kind === "oasis") {
    ctx.beginPath();
    ctx.ellipse(0, u * 0.35, u * 0.7, u * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(-u * 0.06, -u * 0.15, u * 0.12, u * 0.5);
    ctx.beginPath();
    ctx.arc(-u * 0.28, -u * 0.15, u * 0.22, 0, Math.PI * 2);
    ctx.arc(u * 0.28, -u * 0.2, u * 0.2, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === "spire") {
    poly([[0, -u], [u * 0.38, u * 0.55], [-u * 0.38, u * 0.55]], true);
    ctx.fillRect(-u * 0.5, u * 0.5, u, u * 0.14);
  } else if (kind === "rail") {
    ctx.beginPath();
    ctx.moveTo(-u, -u * 0.28);
    ctx.lineTo(u, -u * 0.28);
    ctx.moveTo(-u, u * 0.28);
    ctx.lineTo(u, u * 0.28);
    ctx.stroke();
    for (const x0 of [-u * 0.55, 0, u * 0.55]) {
      ctx.beginPath();
      ctx.moveTo(x0, -u * 0.28);
      ctx.lineTo(x0, u * 0.28);
      ctx.stroke();
    }
  } else if (kind === "drop") {
    ctx.beginPath();
    ctx.moveTo(0, -u);
    ctx.quadraticCurveTo(u * 0.85, u * 0.05, 0, u * 0.7);
    ctx.quadraticCurveTo(-u * 0.85, u * 0.05, 0, -u);
    ctx.fill();
  } else if (kind === "spark") {
    poly(
      [
        [0, -u],
        [u * 0.22, -u * 0.22],
        [u, 0],
        [u * 0.22, u * 0.22],
        [0, u],
        [-u * 0.22, u * 0.22],
        [-u, 0],
        [-u * 0.22, -u * 0.22],
      ],
      true
    );
  }
  ctx.restore();
}

function paintTile(def, printW, printD) {
  const square = Math.abs(printW - printD) < 0.25;
  const H = square ? 768 : 760;
  const W = Math.max(256, Math.round(H * (printW / printD)));
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  const band = bandOf(def);
  const bandH = Math.round(H * (square ? 0.16 : 0.22));

  // 象牙羊皮纸底纹
  const bgGrd = ctx.createLinearGradient(0, 0, 0, H);
  bgGrd.addColorStop(0, theme.paper || "#f6f0e4");
  bgGrd.addColorStop(1, "#ebe1ce");
  ctx.fillStyle = bgGrd;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = hexToRgba(band, 0.075);
  ctx.fillRect(0, 0, W, H);

  // 顶部色带与金属质感双压线
  const bandGrd = ctx.createLinearGradient(0, 0, 0, bandH);
  bandGrd.addColorStop(0, band);
  bandGrd.addColorStop(1, hexToRgba(band, 0.88));
  ctx.fillStyle = bandGrd;
  ctx.fillRect(0, 0, W, bandH);
  ctx.fillStyle = "rgba(255,248,225,0.34)";
  ctx.fillRect(0, bandH - 7, W, 4);
  ctx.fillStyle = "rgba(42,28,16,0.25)";
  ctx.fillRect(0, bandH, W, 4);

  // 复古雕花内框线
  ctx.strokeStyle = "rgba(92, 68, 42, 0.26)";
  ctx.lineWidth = 3;
  ctx.strokeRect(10, bandH + 10, W - 20, H - bandH - 20);

  const motif = def.motif || motifFor(def);
  if (motif) {
    drawMotif(ctx, motif, W / 2, bandH * 0.5, bandH * 0.68, "rgba(255,252,244,0.92)");
    // 地块中部淡雅城市纹章水印
    if (def.type === "property") {
      ctx.save();
      ctx.globalAlpha = 0.065;
      drawMotif(ctx, motif, W / 2, H * 0.55, Math.min(W, H) * 0.56, band);
      ctx.restore();
    }
  }

  const wm = { chance: "?", fate: "!", tax: "税", station: "铁", go: "起", jail: "停", park: "憩", gotojail: "止" }[
    def.type
  ];
  if (wm) {
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.fillStyle = band;
    ctx.font = `700 ${Math.floor(H * 0.4)}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(wm, W / 2, H * 0.58);
    ctx.restore();
  }

  const titleColor = def.type === "go" ? theme.price || "#9f2424" : theme.ink || "#2a2118";
  if (square) {
    drawLines(ctx, splitName(def.name), W / 2, H * 0.46, W * 0.82, H * 0.25, 700, titleColor);
    ctx.fillStyle = "#6d5848";
    ctx.font = `600 ${Math.floor(H * 0.054)}px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const foot = def.type === "go" ? "经过领取  $2000" : def.subtitle || categoryOf(def);
    ctx.fillText(foot, W / 2, H * 0.69);
    if (def.type === "go") {
      ctx.strokeStyle = "#c62828";
      ctx.lineWidth = 15;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (const shift of [-68, 12]) {
        ctx.beginPath();
        ctx.moveTo(W / 2 + shift + 52, H * 0.82 - 24);
        ctx.lineTo(W / 2 + shift, H * 0.82);
        ctx.lineTo(W / 2 + shift + 52, H * 0.82 + 24);
        ctx.stroke();
      }
    }
  } else {
    const cat = categoryOf(def);
    if (cat && cat !== def.name) {
      ctx.fillStyle = "#7a6552";
      ctx.font = `600 ${Math.floor(H * 0.041)}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0.2em";
      ctx.fillText(cat, W / 2, bandH + H * 0.066);
      if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
    }
    drawLines(
      ctx,
      splitName(def.name),
      W / 2,
      H * 0.53,
      W * 0.88,
      H * 0.33,
      700,
      titleColor
    );
    const price =
      def.type === "property" || def.type === "station" || def.type === "utility"
        ? `$${def.value}`
        : def.type === "tax"
          ? `缴 $${def.value}`
          : "";
    if (price) {
      ctx.fillStyle = "rgba(122,48,48,0.08)";
      roundBox(ctx, W * 0.16, H * 0.825, W * 0.68, H * 0.115, 10);
      ctx.fill();
      ctx.strokeStyle = "rgba(90,60,36,0.26)";
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = theme.price || "#7a3030";
      ctx.font = `700 ${Math.floor(H * 0.068)}px ${FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(price, W / 2, H * 0.885);
    }
  }

  speckle(ctx, W, H, square ? 650 : 450);
  return canvas;
}

function roundBox(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function plaque(ctx, title, en) {
  ctx.fillStyle = "rgba(255,250,240,0.93)";
  roundBox(ctx, 512 - 216, 466, 432, 156, 18);
  ctx.fill();
  ctx.strokeStyle = "#b58d47";
  ctx.lineWidth = 5;
  roundBox(ctx, 512 - 216, 466, 432, 156, 18);
  ctx.stroke();
  ctx.strokeStyle = "rgba(90,62,36,0.4)";
  ctx.lineWidth = 2;
  roundBox(ctx, 512 - 206, 476, 412, 136, 13);
  ctx.stroke();
  ctx.fillStyle = theme.ink || "#2a2118";
  ctx.font = `700 64px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, 512, 522);
  ctx.fillStyle = "#8a6239";
  ctx.font = `600 18px ${FONT}`;
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0.42em";
  ctx.fillText(en || "", 512, 574);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
}

function frameMap(ctx, S, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = 9;
  ctx.strokeRect(26, 26, S - 52, S - 52);
  ctx.strokeStyle = "rgba(181,141,71,0.75)";
  ctx.lineWidth = 3;
  ctx.strokeRect(42, 42, S - 84, S - 84);
}

function fillCoast(ctx, color, draw) {
  ctx.beginPath();
  draw(ctx);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.strokeStyle = "rgba(62, 44, 28, 0.55)";
  ctx.lineWidth = 5;
  ctx.stroke();
}

function cubicPoints(p0, p1, p2, p3, n = 28) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
    ]);
  }
  return pts;
}

function ribbon(ctx, pts, half, color) {
  const left = [];
  const right = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    let dx = b[0] - a[0];
    let dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    dx /= len;
    dy /= len;
    left.push([pts[i][0] - dy * half, pts[i][1] + dx * half]);
    right.push([pts[i][0] + dy * half, pts[i][1] - dx * half]);
  }
  ctx.beginPath();
  ctx.moveTo(left[0][0], left[0][1]);
  left.forEach((p) => ctx.lineTo(p[0], p[1]));
  for (let i = right.length - 1; i >= 0; i--) ctx.lineTo(right[i][0], right[i][1]);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function compassRose(ctx, x, y, r) {
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = "rgba(255,248,236,0.94)";
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#8a6436";
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = "#9a3b32";
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.76);
  ctx.lineTo(r * 0.17, 0);
  ctx.lineTo(0, r * 0.76);
  ctx.lineTo(-r * 0.17, 0);
  ctx.fill();
  ctx.fillStyle = "#5c4030";
  ctx.beginPath();
  ctx.moveTo(r * 0.76, 0);
  ctx.lineTo(0, r * 0.13);
  ctx.lineTo(-r * 0.76, 0);
  ctx.lineTo(0, -r * 0.13);
  ctx.fill();
  ctx.fillStyle = "#2a2118";
  ctx.font = `700 ${Math.floor(r * 0.34)}px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("北", 0, -r - r * 0.28);
  ctx.restore();
}

function mapLabel(ctx, text, x, y, color) {
  ctx.fillStyle = color;
  ctx.font = `700 34px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

function paintWorldCenter(ctx, S) {
  const sea = ctx.createRadialGradient(S * 0.5, S * 0.45, 80, S * 0.5, S * 0.5, S * 0.72);
  sea.addColorStop(0, "#9ad1df");
  sea.addColorStop(0.65, "#599fb9");
  sea.addColorStop(1, "#357391");
  ctx.fillStyle = sea;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = "rgba(255,255,255,0.22)";
  ctx.lineWidth = 2;
  for (const y of [160, 340, 520, 700, 860]) {
    ctx.beginPath();
    ctx.moveTo(36, y);
    ctx.lineTo(S - 36, y);
    ctx.stroke();
  }
  for (const x of [200, 380, 560, 740]) {
    ctx.beginPath();
    ctx.moveTo(x, 36);
    ctx.lineTo(x, S - 36);
    ctx.stroke();
  }
  const americas = (c) => {
    c.moveTo(120, 130);
    c.lineTo(250, 110);
    c.lineTo(330, 190);
    c.lineTo(300, 280);
    c.lineTo(250, 300);
    c.lineTo(210, 390);
    c.lineTo(250, 470);
    c.lineTo(290, 620);
    c.lineTo(240, 760);
    c.lineTo(150, 740);
    c.lineTo(120, 600);
    c.lineTo(160, 480);
    c.lineTo(130, 360);
    c.lineTo(100, 220);
  };
  const eurafrica = (c) => {
    c.moveTo(400, 150);
    c.lineTo(560, 120);
    c.lineTo(620, 210);
    c.lineTo(560, 280);
    c.lineTo(590, 360);
    c.lineTo(540, 470);
    c.lineTo(560, 680);
    c.lineTo(450, 760);
    c.lineTo(360, 640);
    c.lineTo(390, 470);
    c.lineTo(340, 300);
    c.lineTo(370, 190);
  };
  const asia = (c) => {
    c.moveTo(600, 150);
    c.lineTo(820, 90);
    c.lineTo(960, 180);
    c.lineTo(940, 320);
    c.lineTo(860, 400);
    c.lineTo(780, 360);
    c.lineTo(700, 420);
    c.lineTo(640, 300);
    c.lineTo(600, 210);
  };
  fillCoast(ctx, "#f0ddb8", americas);
  fillCoast(ctx, "#efd7aa", eurafrica);
  fillCoast(ctx, "#f3e2c0", asia);
  fillCoast(ctx, "#edd4a4", (c) => {
    c.moveTo(760, 520);
    c.lineTo(900, 500);
    c.lineTo(940, 600);
    c.lineTo(860, 680);
    c.lineTo(750, 640);
    c.lineTo(740, 560);
  });
  ctx.fillStyle = "#3f8f62";
  for (const [x, y, r] of [
    [190, 220, 36],
    [210, 340, 28],
    [220, 560, 34],
    [470, 230, 30],
    [480, 520, 40],
    [760, 220, 46],
    [860, 280, 32],
    [830, 580, 22],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "#f4d78e";
  ctx.lineWidth = 7;
  ctx.lineCap = "round";
  ctx.setLineDash([2, 16]);
  ctx.beginPath();
  ctx.moveTo(210, 250);
  ctx.quadraticCurveTo(360, 160, 490, 230);
  ctx.quadraticCurveTo(680, 140, 820, 250);
  ctx.quadraticCurveTo(900, 400, 830, 580);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#8d3b32";
  ctx.lineWidth = 4;
  for (const [x, y] of [
    [200, 250],
    [480, 220],
    [800, 230],
    [830, 590],
    [230, 600],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  mapLabel(ctx, "美洲", 200, 300, "#3a2918");
  mapLabel(ctx, "欧非", 470, 400, "#3a2918");
  mapLabel(ctx, "亚洲", 800, 300, "#3a2918");
  compassRose(ctx, 124, 856, 44);
  frameMap(ctx, S, "#f4efe4");
  plaque(ctx, theme.name || "世界之旅", theme.en);
}

function paintJiangnanCenter(ctx, S) {
  const field = ctx.createLinearGradient(0, 0, 0, S);
  field.addColorStop(0, "#d7ebc8");
  field.addColorStop(1, "#b7d7a4");
  ctx.fillStyle = field;
  ctx.fillRect(0, 0, S, S);
  ctx.strokeStyle = "rgba(255,255,255,0.35)";
  ctx.lineWidth = 2;
  for (let y = 80; y < 980; y += 46) {
    ctx.beginPath();
    ctx.moveTo(40, y);
    ctx.lineTo(980, y);
    ctx.stroke();
  }
  const spine = [
    ...cubicPoints([40, 220], [220, 40], [360, 360], [520, 240]),
    ...cubicPoints([520, 240], [700, 100], [760, 420], [980, 560]).slice(1),
  ];
  ribbon(ctx, spine, 78, "#1f6f86");
  ribbon(ctx, spine, 46, "#7ec9d4");
  ribbon(ctx, spine, 16, "rgba(255,255,255,0.45)");
  ctx.fillStyle = "#f4efe2";
  for (const [x, y, w] of [
    [300, 150, 90],
    [620, 180, 80],
    [760, 400, 86],
  ]) {
    roundBox(ctx, x - w / 2, y - 10, w, 22, 8);
    ctx.fill();
    ctx.strokeStyle = "#6a4a32";
    ctx.lineWidth = 4;
    ctx.stroke();
  }
  for (const [x, y] of [
    [240, 150],
    [430, 280],
    [700, 300],
  ]) {
    drawMotif(ctx, "pagoda", x, y, 70, "#2a2118");
  }
  mapLabel(ctx, "运河", 180, 120, "#1d332c");
  mapLabel(ctx, "太湖", 430, 430, "#1d332c");
  compassRose(ctx, 140, 860, 42);
  frameMap(ctx, S, "#f7fbf4");
  plaque(ctx, theme.name || "江南烟雨", theme.en);
}

function dune(ctx, y, amp, color) {
  ctx.beginPath();
  ctx.moveTo(0, y);
  for (let x = 0; x <= 1024; x += 8) {
    ctx.lineTo(x, y + Math.sin(x * 0.012) * amp + Math.sin(x * 0.03) * amp * 0.35);
  }
  ctx.lineTo(1024, 1024);
  ctx.lineTo(0, 1024);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function paintSilkCenter(ctx, S) {
  ctx.fillStyle = "#f6e2b0";
  ctx.fillRect(0, 0, S, S);
  dune(ctx, 180, 28, "#e7c27a");
  dune(ctx, 340, 36, "#d7a45a");
  dune(ctx, 560, 30, "#c98442");
  ctx.fillStyle = "#7a4a32";
  for (let i = 0; i < 9; i++) {
    const x = 80 + i * 110;
    const h = 90 + (i % 3) * 36;
    ctx.beginPath();
    ctx.arc(x, 250, h * 0.72, Math.PI, 0);
    ctx.fill();
  }
  ctx.fillStyle = "#5c3424";
  for (let i = 0; i < 8; i++) {
    const x = 140 + i * 110;
    ctx.beginPath();
    ctx.arc(x, 230, 48, Math.PI, 0);
    ctx.fill();
  }
  const road = cubicPoints([80, 470], [280, 620], [520, 300], [960, 430], 36);
  ribbon(ctx, road, 16, "#f8f1dc");
  ribbon(ctx, road, 4, "#8a5a32");
  ctx.fillStyle = "#2f7a52";
  for (const [x, y] of [
    [250, 520],
    [520, 390],
    [760, 470],
  ]) {
    ctx.beginPath();
    ctx.arc(x, y, 28, 0, Math.PI * 2);
    ctx.fill();
    drawMotif(ctx, "tree", x, y - 8, 36, "#143c28");
  }
  mapLabel(ctx, "天山", 512, 150, "#3a2416");
  mapLabel(ctx, "沙海", 180, 700, "#3a2416");
  compassRose(ctx, 900, 860, 42);
  frameMap(ctx, S, "#f8f1e0");
  plaque(ctx, theme.name || "丝路商队", theme.en);
}

function paintCenter() {
  const S = 1024;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = S;
  const ctx = canvas.getContext("2d");
  if (theme.center === "jiangnan") paintJiangnanCenter(ctx, S);
  else if (theme.center === "silk") paintSilkCenter(ctx, S);
  else paintWorldCenter(ctx, S);
  speckle(ctx, S, S, 1100);
  return canvas;
}

function paintCard(kind) {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 360;
  const ctx = canvas.getContext("2d");
  const chance = kind === "chance";
  ctx.fillStyle = chance ? "#db6320" : "#2c387e";
  ctx.fillRect(0, 0, 256, 360);
  const grd = ctx.createLinearGradient(0, 0, 256, 360);
  grd.addColorStop(0, "rgba(255,255,255,0.22)");
  grd.addColorStop(1, "rgba(0,0,0,0.22)");
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, 256, 360);
  ctx.strokeStyle = "#f5dfac";
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, 228, 332);
  ctx.lineWidth = 2;
  ctx.strokeRect(26, 26, 204, 308);
  ctx.fillStyle = "#fff8ee";
  ctx.font = `700 126px ${FONT}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(chance ? "?" : "!", 128, 142);
  ctx.font = `700 42px ${FONT}`;
  ctx.fillText(chance ? "机会" : "命运", 128, 252);
  return canvas;
}

/** 胡桃木纹理与凹凸贴图同时生成 */
function woodCanvases() {
  const colorCanvas = document.createElement("canvas");
  const bumpCanvas = document.createElement("canvas");
  colorCanvas.width = bumpCanvas.width = 1024;
  colorCanvas.height = bumpCanvas.height = 1024;
  const ctx = colorCanvas.getContext("2d");
  const bctx = bumpCanvas.getContext("2d");

  ctx.fillStyle = "#5c3620";
  ctx.fillRect(0, 0, 1024, 1024);
  bctx.fillStyle = "#808080";
  bctx.fillRect(0, 0, 1024, 1024);

  for (let y = 0; y < 1024; y += 2) {
    const wave =
      Math.sin(y * 0.032) * 18 +
      Math.sin(y * 0.095 + 1.4) * 10 +
      Math.cos(y * 0.24) * 4;
    const r = Math.max(40, Math.min(160, Math.floor(104 + wave)));
    const g = Math.max(22, Math.min(110, Math.floor(58 + wave * 0.48)));
    const b = Math.max(12, Math.min(72, Math.floor(32 + wave * 0.24)));
    ctx.fillStyle = `rgb(${r},${g},${b})`;
    ctx.globalAlpha = 0.62;
    ctx.fillRect(0, y, 1024, 2);

    const gray = Math.max(30, Math.min(225, Math.floor(128 + wave * 2.1)));
    bctx.fillStyle = `rgb(${gray},${gray},${gray})`;
    bctx.fillRect(0, y, 1024, 2);
  }
  ctx.globalAlpha = 1;

  // 拼接木板缝隙
  ctx.strokeStyle = "rgba(28,12,5,0.45)";
  bctx.strokeStyle = "#222222";
  ctx.lineWidth = bctx.lineWidth = 3;
  for (const y of [0, 256, 512, 768]) {
    ctx.beginPath();
    bctx.beginPath();
    ctx.moveTo(0, y + 6);
    bctx.moveTo(0, y + 6);
    for (let x = 0; x <= 1024; x += 48) {
      const yy = y + Math.sin(x * 0.01) * 2.5;
      ctx.lineTo(x, yy);
      bctx.lineTo(x, yy);
    }
    ctx.stroke();
    bctx.stroke();
  }

  for (let i = 0; i < 8; i++) {
    const x = 90 + ((i * 197) % 840);
    const y = 70 + ((i * 263) % 880);
    const rg = ctx.createRadialGradient(x, y, 2, x, y, 32);
    rg.addColorStop(0, "rgba(42,18,8,0.58)");
    rg.addColorStop(1, "rgba(42,18,8,0)");
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, y, 34, 0, Math.PI * 2);
    ctx.fill();
  }
  return { colorCanvas, bumpCanvas };
}

function feltCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#c8c8c8";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3800; i++) {
    const light = Math.random() > 0.5;
    ctx.fillStyle = light ? "rgba(255,255,255,0.16)" : "rgba(0,0,0,0.09)";
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 1, 2);
  }
  return canvas;
}

function gradientBg() {
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, "#2f271e");
  g.addColorStop(0.45, "#17130e");
  g.addColorStop(1, "#0b0907");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 16, 256);
  return canvas;
}

function layoutSlots() {
  const cells = new Array(40);
  const put = (i, x, z, w, d, rot) => {
    cells[i] = { i, x, z, w, d, rot };
  };
  const c = CORNER / 2;
  put(0, BOARD_HALF - c, BOARD_HALF - c, CORNER_SIZE, CORNER_SIZE, 0);
  put(10, -(BOARD_HALF - c), BOARD_HALF - c, CORNER_SIZE, CORNER_SIZE, 0);
  put(20, -(BOARD_HALF - c), -(BOARD_HALF - c), CORNER_SIZE, CORNER_SIZE, Math.PI);
  put(30, BOARD_HALF - c, -(BOARD_HALF - c), CORNER_SIZE, CORNER_SIZE, Math.PI);
  for (let k = 1; k <= 9; k++) {
    const along = BOARD_HALF - CORNER - SLOT * (k - 0.5);
    const back = -(BOARD_HALF - CORNER - SLOT * (k - 0.5));
    put(k, along, BOARD_HALF - c, SIDE_W, SIDE_D, 0);
    put(10 + k, -(BOARD_HALF - c), along, SIDE_W, SIDE_D, -Math.PI / 2);
    put(20 + k, back, -(BOARD_HALF - c), SIDE_W, SIDE_D, Math.PI);
    put(30 + k, BOARD_HALF - c, back, SIDE_W, SIDE_D, Math.PI / 2);
  }
  return cells;
}

function disposeHierarchy(root) {
  if (!root) return;
  const sharedGeos = new Set(Object.values(GEO));
  const sharedMats = new Set([
    cardboardMat,
    brassMat,
    darkBrassMat,
    stonePlinthMat,
    hedgeMat,
    houseWallMat,
    houseRoofMat,
    villaWallMat,
    villaRoofMat,
    hotelWallMat,
    hotelRoofMat,
    trimMat,
    windowMat,
    ironMat,
    copperMat,
    crimsonMat,
  ]);
  root.traverse((obj) => {
    if (obj.geometry && !sharedGeos.has(obj.geometry)) {
      obj.geometry.dispose();
    }
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m && !sharedMats.has(m)) {
          m.map?.dispose?.();
          m.dispose?.();
        }
      }
    }
  });
}

/* ====================== 精雕典藏级棋子（老爷车、绅士礼帽、苏格兰犬、远洋轮） ====================== */

function addPart(parent, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) {
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(x, y, z);
  if (rx || ry || rz) mesh.rotation.set(rx, ry, rz);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function buildToken(shape, color) {
  const root = new THREE.Group();
  const tint = new THREE.Color(color);
  const enamelMat = new THREE.MeshPhysicalMaterial({
    color: tint,
    roughness: 0.24,
    metalness: 0.22,
    clearcoat: 0.82,
    clearcoatRoughness: 0.16,
  });

  // 双层黄铜与珐琅底座
  addPart(root, GEO.standBottom, brassMat, 0, 0.017, 0);
  addPart(root, GEO.standRing, enamelMat, 0, 0.042, 0);

  const fig = new THREE.Group();
  fig.position.y = 0.052;
  root.add(fig);

  if (shape === "triangle") buildHat(fig, tint, enamelMat);
  else if (shape === "square") buildDog(fig, tint, enamelMat);
  else if (shape === "star") buildShip(fig, tint, enamelMat);
  else buildCar(fig, tint, enamelMat);

  root.scale.setScalar(1.74);
  return root;
}

function buildCar(fig, _color, paint) {
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xcbeeff,
    roughness: 0.06,
    metalness: 0.1,
    transparent: true,
    opacity: 0.65,
  });
  const rubber = new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.88 });
  const lamp = new THREE.MeshStandardMaterial({
    color: 0xfff5d6,
    emissive: 0xffdf8e,
    emissiveIntensity: 0.55,
    roughness: 0.25,
  });
  // 底盘与流线引擎盖
  addPart(fig, new RoundedBoxGeometry(0.28, 0.075, 0.54, 2, 0.025), paint, 0, 0.095, 0);
  addPart(fig, new RoundedBoxGeometry(0.2, 0.085, 0.24, 2, 0.028), paint, 0, 0.155, 0.11);
  // 驾驶舱与挡风玻璃
  addPart(fig, new RoundedBoxGeometry(0.21, 0.085, 0.2, 2, 0.025), paint, 0, 0.175, -0.06);
  addPart(fig, new THREE.BoxGeometry(0.19, 0.07, 0.02), glass, 0, 0.19, 0.045, -0.28, 0, 0);
  // 黄铜进气格栅与尾轮
  addPart(fig, new THREE.BoxGeometry(0.13, 0.08, 0.025), brassMat, 0, 0.135, 0.265);
  addPart(fig, new THREE.CylinderGeometry(0.062, 0.062, 0.036, 16), rubber, 0, 0.14, -0.27, Math.PI / 2, 0, 0);
  // 四轮 + 黄铜轮毂
  const wheelGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.048, 16);
  const hubGeo = new THREE.CylinderGeometry(0.034, 0.034, 0.054, 12);
  for (const [x, z] of [
    [-0.145, 0.16],
    [0.145, 0.16],
    [-0.145, -0.16],
    [0.145, -0.16],
  ]) {
    addPart(fig, wheelGeo, rubber, x, 0.068, z, 0, 0, Math.PI / 2);
    addPart(fig, hubGeo, brassMat, x, 0.068, z, 0, 0, Math.PI / 2);
  }
  addPart(fig, new THREE.SphereGeometry(0.026, 10, 10), lamp, -0.085, 0.14, 0.255);
  addPart(fig, new THREE.SphereGeometry(0.026, 10, 10), lamp, 0.085, 0.14, 0.255);
}

function buildHat(fig, color, silkMat) {
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: color.clone().multiplyScalar(0.42),
    roughness: 0.45,
    metalness: 0.15,
  });
  // 微翘帽檐
  addPart(fig, new THREE.CylinderGeometry(0.22, 0.235, 0.026, 28), silkMat, 0, 0.025, 0);
  addPart(fig, new THREE.TorusGeometry(0.22, 0.016, 10, 28), silkMat, 0, 0.034, 0, Math.PI / 2, 0, 0);
  // 微喇高礼帽筒
  addPart(fig, new THREE.CylinderGeometry(0.146, 0.126, 0.24, 28), silkMat, 0, 0.155, 0);
  // 缎带与黄铜帽扣
  addPart(fig, new THREE.CylinderGeometry(0.135, 0.132, 0.044, 28), ribbonMat, 0, 0.072, 0);
  addPart(fig, new THREE.BoxGeometry(0.052, 0.048, 0.02), brassMat, 0, 0.074, 0.132);
}

function buildDog(fig, _color, coatMat) {
  const noseMat = new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.35 });
  // 躯干与胸脯
  addPart(fig, new RoundedBoxGeometry(0.18, 0.145, 0.32, 2, 0.035), coatMat, 0, 0.145, -0.01);
  addPart(fig, new RoundedBoxGeometry(0.165, 0.15, 0.16, 2, 0.03), coatMat, 0, 0.245, 0.13);
  // 苏格兰犬标志性长方吻部与胡须
  addPart(fig, new RoundedBoxGeometry(0.115, 0.095, 0.13, 2, 0.02), coatMat, 0, 0.22, 0.235);
  // 黄铜项圈
  addPart(fig, new THREE.TorusGeometry(0.088, 0.016, 8, 20), brassMat, 0, 0.19, 0.11, 1.15, 0, 0);
  // 立耳
  const earGeo = new THREE.ConeGeometry(0.038, 0.095, 4);
  addPart(fig, earGeo, coatMat, -0.055, 0.35, 0.13, 0.12, Math.PI / 4, 0.12);
  addPart(fig, earGeo, coatMat, 0.055, 0.35, 0.13, 0.12, Math.PI / 4, -0.12);
  // 四足与翘尾
  const legGeo = new RoundedBoxGeometry(0.052, 0.11, 0.056, 2, 0.015);
  for (const [x, z] of [
    [-0.058, 0.1],
    [0.058, 0.1],
    [-0.058, -0.11],
    [0.058, -0.11],
  ]) {
    addPart(fig, legGeo, coatMat, x, 0.055, z);
  }
  addPart(fig, new THREE.ConeGeometry(0.03, 0.14, 8), coatMat, 0, 0.245, -0.18, -0.52, 0, 0);
  const eyeGeo = new THREE.SphereGeometry(0.017, 8, 8);
  addPart(fig, eyeGeo, noseMat, -0.042, 0.27, 0.205);
  addPart(fig, eyeGeo, noseMat, 0.042, 0.27, 0.205);
  addPart(fig, new THREE.SphereGeometry(0.022, 8, 8), noseMat, 0, 0.235, 0.302);
}

function buildShip(fig, color, hullMat) {
  const deckMat = new THREE.MeshStandardMaterial({ color: 0xf7f2e6, roughness: 0.45 });
  const darkMat = new THREE.MeshStandardMaterial({
    color: color.clone().multiplyScalar(0.38),
    roughness: 0.4,
    metalness: 0.5,
  });
  // 船体与破浪船首
  addPart(fig, new RoundedBoxGeometry(0.19, 0.085, 0.44, 2, 0.024), hullMat, 0, 0.065, -0.03);
  addPart(fig, new THREE.ConeGeometry(0.102, 0.22, 12), hullMat, 0, 0.068, 0.25, Math.PI / 2, 0, 0);
  // 双层白色客舱甲板与舰桥
  addPart(fig, new RoundedBoxGeometry(0.145, 0.055, 0.3, 2, 0.014), deckMat, 0, 0.13, -0.03);
  addPart(fig, new RoundedBoxGeometry(0.12, 0.048, 0.16, 2, 0.012), deckMat, 0, 0.175, 0.01);
  // 双倾斜烟囱
  const funnelGeo = new THREE.CylinderGeometry(0.028, 0.033, 0.105, 12);
  addPart(fig, funnelGeo, hullMat, 0, 0.235, 0.03, -0.18, 0, 0);
  addPart(fig, funnelGeo, darkMat, 0, 0.23, -0.055, -0.18, 0, 0);
}

/* ====================== 四阶精致建筑模型（小屋 / 洋房 / 花园别墅 / 豪华大酒店） ====================== */

function makeCottage() {
  const g = new THREE.Group();
  addPart(g, GEO.cottagePlinth, stonePlinthMat, 0, 0.014, 0);
  addPart(g, GEO.cottageBody, houseWallMat, 0, 0.098, 0);
  addPart(g, GEO.cottageRoof, houseRoofMat, 0, 0.22, 0, 0, Math.PI / 4, 0);
  addPart(g, GEO.cottageChimney, stonePlinthMat, 0.055, 0.235, -0.04);
  addPart(g, GEO.cottageDoor, trimMat, 0, 0.062, 0.092);
  addPart(g, GEO.cottageWin, windowMat, -0.052, 0.115, 0.092);
  addPart(g, GEO.cottageWin, windowMat, 0.052, 0.115, 0.092);
  return g;
}

function makeVilla() {
  const g = new THREE.Group();
  addPart(g, GEO.villaBase, stonePlinthMat, 0, 0.015, 0);
  addPart(g, GEO.villaMain, villaWallMat, -0.08, 0.135, 0);
  addPart(g, GEO.villaRoofMain, villaRoofMat, -0.08, 0.295, 0, 0, Math.PI / 4, 0);
  addPart(g, GEO.villaWing, villaWallMat, 0.14, 0.11, 0.02);
  addPart(g, GEO.villaRoofWing, villaRoofMat, 0.14, 0.235, 0.02, 0, Math.PI / 4, 0);
  addPart(g, GEO.villaHedge, hedgeMat, 0.14, 0.05, 0.125);
  addPart(g, GEO.cottageDoor, trimMat, -0.08, 0.068, 0.112);
  for (const x of [-0.17, -0.08, 0.01, 0.14]) {
    addPart(g, GEO.cottageWin, windowMat, x, 0.155, x > 0.08 ? 0.112 : 0.112);
  }
  return g;
}

function makeHotel() {
  const g = new THREE.Group();
  addPart(g, GEO.hotelBase, stonePlinthMat, 0, 0.018, 0);
  addPart(g, GEO.hotelBody, hotelWallMat, 0, 0.16, 0);
  addPart(g, GEO.hotelRoof, hotelRoofMat, 0, 0.298, 0);
  addPart(g, GEO.hotelTower, hotelWallMat, 0, 0.37, -0.01);
  addPart(g, GEO.hotelCrown, hotelRoofMat, 0, 0.49, -0.01, 0, Math.PI / 4, 0);
  addPart(g, GEO.hotelCanopy, brassMat, 0, 0.125, 0.145);
  addPart(g, GEO.hotelDoor, trimMat, 0, 0.072, 0.122);
  for (const rowY of [0.165, 0.235]) {
    for (const x of [-0.16, -0.08, 0.08, 0.16]) {
      addPart(g, GEO.hotelWin, windowMat, x, rowY, 0.122);
    }
  }
  for (const x of [-0.055, 0.055]) {
    addPart(g, GEO.hotelWin, windowMat, x, 0.37, 0.092);
  }
  return g;
}

/* ====================== 地块微缩立体地标（车站/水电/四角/城市纹章浮雕） ====================== */

function makeTileLandmark(def) {
  const g = new THREE.Group();
  if (def.type === "station") {
    // 复古蒸汽火车头微缩雕像
    addPart(g, new THREE.BoxGeometry(0.38, 0.025, 0.14), ironMat, 0, 0.013, 0);
    addPart(g, new THREE.CylinderGeometry(0.048, 0.048, 0.2, 12), ironMat, 0.04, 0.075, 0, 0, 0, Math.PI / 2);
    addPart(g, new THREE.BoxGeometry(0.11, 0.11, 0.11), crimsonMat, -0.09, 0.08, 0);
    addPart(g, new THREE.CylinderGeometry(0.022, 0.018, 0.07, 10), brassMat, 0.1, 0.135, 0);
    return g;
  }
  if (def.type === "utility") {
    if ((def.name || "").includes("电") || (def.name || "").includes("灯")) {
      // 黄铜发电线圈塔
      addPart(g, new THREE.CylinderGeometry(0.09, 0.11, 0.04, 14), ironMat, 0, 0.02, 0);
      addPart(g, new THREE.CylinderGeometry(0.035, 0.05, 0.16, 12), copperMat, 0, 0.11, 0);
      addPart(g, new THREE.SphereGeometry(0.045, 12, 10), brassMat, 0, 0.21, 0);
    } else {
      // 铜制水塔/井亭
      addPart(g, new THREE.CylinderGeometry(0.07, 0.09, 0.08, 12), stonePlinthMat, 0, 0.04, 0);
      addPart(g, new THREE.CylinderGeometry(0.085, 0.08, 0.11, 14), copperMat, 0, 0.135, 0);
      addPart(g, new THREE.ConeGeometry(0.1, 0.065, 14), ironMat, 0, 0.22, 0);
    }
    return g;
  }
  if (def.type === "go") {
    // 起点黄铜地球仪纪念碑
    addPart(g, new THREE.CylinderGeometry(0.15, 0.18, 0.06, 18), stonePlinthMat, 0, 0.03, 0);
    addPart(g, new THREE.CylinderGeometry(0.05, 0.065, 0.16, 14), crimsonMat, 0, 0.13, 0);
    addPart(g, new THREE.SphereGeometry(0.11, 16, 14), brassMat, 0, 0.28, 0);
    addPart(g, new THREE.TorusGeometry(0.135, 0.014, 8, 24), darkBrassMat, 0, 0.28, 0, 0.6, 0.3, 0);
    return g;
  }
  if (def.type === "park") {
    // 休憩公园长椅与松树
    addPart(g, new THREE.CylinderGeometry(0.035, 0.045, 0.12, 8), trimMat, -0.14, 0.06, 0);
    addPart(g, new THREE.ConeGeometry(0.14, 0.24, 10), hedgeMat, -0.14, 0.22, 0);
    addPart(g, new THREE.BoxGeometry(0.22, 0.04, 0.09), trimMat, 0.12, 0.05, 0.04);
    return g;
  }
  if (def.type === "jail" || def.type === "gotojail") {
    const mat = def.type === "gotojail" ? crimsonMat : ironMat;
    addPart(g, new THREE.CylinderGeometry(0.045, 0.055, 0.26, 10), mat, 0, 0.13, 0);
    addPart(g, new THREE.SphereGeometry(0.06, 10, 10), def.type === "gotojail" ? windowMat : brassMat, 0, 0.28, 0);
    return g;
  }
  if (def.type === "property" && def.motif) {
    // 未建房时展示精致黄铜微缩城市地标徽记
    addPart(g, new THREE.CylinderGeometry(0.105, 0.12, 0.024, 14), stonePlinthMat, 0, 0.012, 0);
    if (def.motif === "pagoda" || def.motif === "spire") {
      addPart(g, new THREE.ConeGeometry(0.075, 0.15, 6), brassMat, 0, 0.095, 0);
    } else if (def.motif === "dome") {
      addPart(g, new THREE.CylinderGeometry(0.07, 0.075, 0.05, 12), brassMat, 0, 0.045, 0);
      addPart(g, new THREE.SphereGeometry(0.068, 12, 10), brassMat, 0, 0.075, 0);
    } else if (def.motif === "wall" || def.motif === "gate") {
      addPart(g, new THREE.BoxGeometry(0.14, 0.09, 0.07), brassMat, 0, 0.065, 0);
    } else {
      addPart(g, new THREE.OctahedronGeometry(0.065, 0), brassMat, 0, 0.085, 0);
    }
    return g;
  }
  return null;
}

function addPips(group, size, geo, matRed, matDark) {
  const h = size / 2;
  const spread = size * 0.255;
  const r = size * 0.088;
  const layouts = {
    1: [[0, 0]],
    2: [[-1, -1], [1, 1]],
    3: [[-1, -1], [0, 0], [1, 1]],
    4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
    5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
    6: [[-1, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [1, 1]],
  };
  // +Y 为 1，-Y 为 6，+Z 为 2，-Z 为 5，+X 为 3，-X 为 4。对面之和为 7。
  const faces = [
    { v: 1, n: [0, 1, 0], u: [1, 0, 0], t: [0, 0, -1] },
    { v: 6, n: [0, -1, 0], u: [1, 0, 0], t: [0, 0, 1] },
    { v: 2, n: [0, 0, 1], u: [1, 0, 0], t: [0, 1, 0] },
    { v: 5, n: [0, 0, -1], u: [-1, 0, 0], t: [0, 1, 0] },
    { v: 3, n: [1, 0, 0], u: [0, 0, -1], t: [0, 1, 0] },
    { v: 4, n: [-1, 0, 0], u: [0, 0, 1], t: [0, 1, 0] },
  ];
  const inset = h - r * 0.35;
  for (const face of faces) {
    // 传统东亚/典藏骰子：1 点与 4 点朱红描点，其余深墨色
    const mat = face.v === 1 || face.v === 4 ? matRed : matDark;
    for (const [pu, pv] of layouts[face.v]) {
      const pip = new THREE.Mesh(geo, mat);
      pip.position.set(
        face.n[0] * inset + face.u[0] * pu * spread + face.t[0] * pv * spread,
        face.n[1] * inset + face.u[1] * pu * spread + face.t[1] * pv * spread,
        face.n[2] * inset + face.u[2] * pu * spread + face.t[2] * pv * spread
      );
      if (face.v === 1) pip.scale.setScalar(1.28);
      pip.castShadow = false;
      group.add(pip);
    }
  }
}

function clearGroup(group) {
  while (group.children.length) {
    const child = group.children[0];
    group.remove(child);
    disposeHierarchy(child);
  }
}

export class BoardView {
  constructor(canvas) {
    this.canvas = canvas;
    this.onPick = null;
    this.onHover = null;
    this.onDiceBounce = null;
    this.onStep = null;
    this._gen = 0;
    this._diceBusy = false;
    this._shownA = 0;
    this._shownB = 0;
    this._built = false;
    this._players = [];
    this.tokenMap = new Map();
    this.tiles = [];
    this._pickables = [];
    this._fx = [];
    this._springs = [];
    this.followMode = false;
    this._followTarget = new THREE.Vector3();
    this._hasFollowTarget = false;
    this.dieSize = 0.58;
    this.ready = this._boot();
  }

  get rolling() {
    return this._diceBusy;
  }

  async _boot() {
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
    this.renderer.setClearColor(0x100e0c, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.02;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    ANISO = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());

    this.scene = new THREE.Scene();
    this.scene.background = makeTex(gradientBg());
    this.scene.fog = new THREE.Fog(0x100e0c, 46, 108);

    this.camera = new THREE.PerspectiveCamera(46, 1, 0.08, 140);
    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.enablePan = true;
    this.controls.panSpeed = 0.75;
    this.controls.screenSpacePanning = false;
    this.controls.minDistance = 6.8;
    this.controls.maxDistance = 48;
    this.controls.minPolarAngle = 0.18;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.08;
    this.controls.target.set(...CAM.table.target);
    this.camera.position.set(...CAM.table.pos);
    this.controls.update();

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environmentIntensity = 0.55;
      pmrem.dispose();
    } catch (_) {}

    this.scene.add(new THREE.HemisphereLight(0xfff3e2, 0x3b2618, 0.58));
    this.scene.add(new THREE.AmbientLight(0xfff5ea, 0.14));
    const key = new THREE.DirectionalLight(0xfff3e0, 2.75);
    key.position.set(8.2, 17.5, 10.2);
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    key.shadow.camera.near = 2;
    key.shadow.camera.far = 44;
    key.shadow.camera.left = -16.5;
    key.shadow.camera.right = 16.5;
    key.shadow.camera.top = 16.5;
    key.shadow.camera.bottom = -16.5;
    key.shadow.bias = -0.00035;
    key.shadow.normalBias = 0.032;
    this.scene.add(key);

    const fill = new THREE.DirectionalLight(0xc8d8ff, 0.52);
    fill.position.set(-11, 9, -7);
    this.scene.add(fill);

    const rimLight = new THREE.DirectionalLight(0xffd79a, 0.42);
    rimLight.position.set(0, 7, -16);
    this.scene.add(rimLight);

    await Promise.race([
      (async () => {
        try {
          await document.fonts.load(`600 72px "Noto Serif SC"`);
        } catch (_) {}
        try {
          await document.fonts.ready;
        } catch (_) {}
      })(),
      new Promise((resolve) => setTimeout(resolve, 2500)),
    ]);

    this._buildRoom();
    this._buildBoard();
    this._bindPointer();
    this._resize = () => {
      const w = this.canvas.clientWidth || 1;
      const h = this.canvas.clientHeight || 1;
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h, false);
    };
    this._resize();
    this._ro = new ResizeObserver(() => this._resize());
    this._ro.observe(this.canvas);
    window.addEventListener("resize", this._resize);
    this._built = true;
    this._raf = requestAnimationFrame((now) => this._frame(now));
  }

  _buildRoom() {
    const { colorCanvas, bumpCanvas } = woodCanvases();
    const wood = makeTex(colorCanvas, [2.4, 2.4], true);
    const woodBump = makeTex(bumpCanvas, [2.4, 2.4], false);
    const tableTop = new THREE.MeshPhysicalMaterial({
      map: wood,
      bumpMap: woodBump,
      bumpScale: 0.025,
      roughness: 0.44,
      metalness: 0.04,
      clearcoat: 0.36,
      clearcoatRoughness: 0.35,
    });
    const edge = new THREE.MeshStandardMaterial({ color: 0x432717, roughness: 0.7 });
    const table = new THREE.Mesh(new THREE.BoxGeometry(70, 0.48, 70), [
      edge,
      edge,
      tableTop,
      edge,
      edge,
      edge,
    ]);
    table.position.y = -0.24;
    table.receiveShadow = true;
    table.castShadow = true;
    this.scene.add(table);

    const legGeo = new THREE.BoxGeometry(0.76, 6.6, 0.76);
    for (const [x, z] of [
      [15.4, 15.4],
      [15.4, -15.4],
      [-15.4, 15.4],
      [-15.4, -15.4],
    ]) {
      const leg = new THREE.Mesh(legGeo, edge);
      leg.position.set(x, -3.78, z);
      leg.castShadow = true;
      this.scene.add(leg);
    }

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({ color: 0x120f0c, roughness: 1 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -7.08;
    floor.receiveShadow = true;
    this.scene.add(floor);

    this._addBankersLamp(-13.3, 6.8);
    this._addBankChest(12.9, 5.2);
    this._addTableCompass(-12.8, -6.6);
  }

  /** 经典绿罩黄铜银行家台灯 */
  _addBankersLamp(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = 0.55;
    const emeraldShade = new THREE.MeshPhysicalMaterial({
      color: 0x176d43,
      emissive: 0x0e4226,
      emissiveIntensity: 0.45,
      roughness: 0.22,
      metalness: 0.05,
      clearcoat: 0.85,
      side: THREE.DoubleSide,
    });
    addPart(g, new THREE.CylinderGeometry(0.42, 0.48, 0.08, 24), brassMat, 0, 0.04, 0);
    addPart(g, new THREE.CylinderGeometry(0.3, 0.36, 0.05, 24), darkBrassMat, 0, 0.09, 0);
    addPart(g, new THREE.CylinderGeometry(0.042, 0.052, 1.52, 14), brassMat, 0, 0.85, 0);
    addPart(g, new THREE.BoxGeometry(0.86, 0.045, 0.045), brassMat, 0, 1.62, 0);
    const shade = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.82, 20, 1, false, 0, Math.PI),
      emeraldShade
    );
    shade.rotation.z = Math.PI / 2;
    shade.rotation.y = Math.PI / 2;
    shade.position.set(0, 1.56, 0.05);
    g.add(shade);
    const bulb = new THREE.PointLight(0xffb866, 22, 18, 2);
    bulb.position.set(0, 1.44, 0.12);
    g.add(bulb);
    this.scene.add(g);
  }

  /** 桌面银行金库木匣 + 金砖与钞票叠 */
  _addBankChest(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = -0.42;
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x5c331c, roughness: 0.56 });
    addPart(g, new RoundedBoxGeometry(1.86, 0.64, 1.24, 2, 0.04), boxMat, 0, 0.32, 0);
    addPart(g, new THREE.BoxGeometry(1.9, 0.05, 1.28), brassMat, 0, 0.63, 0);

    // 钞票与金条陈列
    const billColors = [0xd8ebd2, 0xf2e4c6, 0xd8e4f2];
    billColors.forEach((col, idx) => {
      const billMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.8 });
      addPart(g, new THREE.BoxGeometry(0.42, 0.09, 0.72), billMat, -0.5 + idx * 0.48, 0.69, -0.05);
    });
    for (let i = 0; i < 3; i++) {
      addPart(g, new THREE.BoxGeometry(0.32, 0.075, 0.14), brassMat, 0.35, 0.69 + (i === 2 ? 0.075 : 0), 0.36 + (i % 2) * 0.16 - (i === 2 ? 0.08 : 0));
    }

    const labelCanvas = document.createElement("canvas");
    labelCanvas.width = 256;
    labelCanvas.height = 96;
    const ctx = labelCanvas.getContext("2d");
    ctx.fillStyle = "#f4ebd8";
    ctx.fillRect(0, 0, 256, 96);
    ctx.strokeStyle = "#9c733b";
    ctx.lineWidth = 7;
    ctx.strokeRect(8, 8, 240, 80);
    ctx.fillStyle = "#342214";
    ctx.font = `700 46px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("世界银行", 128, 50);
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(1.04, 0.38),
      new THREE.MeshStandardMaterial({ map: makeTex(labelCanvas), roughness: 0.65 })
    );
    label.position.set(0, 0.33, 0.625);
    g.add(label);
    this.scene.add(g);
  }

  /** 航海黄铜罗盘摆件 */
  _addTableCompass(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    addPart(g, new THREE.CylinderGeometry(0.58, 0.64, 0.12, 28), brassMat, 0, 0.06, 0);
    const dialMat = new THREE.MeshStandardMaterial({ color: 0xf6efe0, roughness: 0.5 });
    addPart(g, new THREE.CylinderGeometry(0.48, 0.48, 0.02, 24), dialMat, 0, 0.125, 0);
    addPart(g, new THREE.ConeGeometry(0.06, 0.38, 4), crimsonMat, 0, 0.145, -0.14, -Math.PI / 2, 0, 0);
    addPart(g, new THREE.TorusGeometry(0.61, 0.035, 10, 28), darkBrassMat, 0, 0.12, 0, Math.PI / 2, 0, 0);
    this.scene.add(g);
  }

  _buildBoard() {
    const felt = makeTex(feltCanvas(), [4, 4]);
    this._feltMat = new THREE.MeshStandardMaterial({
      map: felt,
      color: theme.felt || "#1c5a38",
      roughness: 0.68,
      metalness: 0.03,
    });
    const mahoganyFrame = new THREE.MeshPhysicalMaterial({
      color: 0x4b2818,
      roughness: 0.38,
      metalness: 0.06,
      clearcoat: 0.45,
      clearcoatRoughness: 0.28,
    });

    // 红木斜面底座 + 绒面棋盘衬底
    const outerFrame = new THREE.Mesh(
      new RoundedBoxGeometry(OUTER * 2 + 0.34, 0.24, OUTER * 2 + 0.34, 3, 0.06),
      mahoganyFrame
    );
    outerFrame.position.y = BASE_TOP - 0.13;
    outerFrame.castShadow = true;
    outerFrame.receiveShadow = true;
    this.scene.add(outerFrame);

    const base = new THREE.Mesh(new THREE.BoxGeometry(OUTER * 2, 0.2, OUTER * 2), [
      mahoganyFrame,
      mahoganyFrame,
      this._feltMat,
      mahoganyFrame,
      mahoganyFrame,
      mahoganyFrame,
    ]);
    base.position.y = BASE_TOP - 0.095;
    base.castShadow = true;
    base.receiveShadow = true;
    this.scene.add(base);

    // 四边黄铜镶条与四角压花护角
    const stripLong = new THREE.BoxGeometry(OUTER * 2 - 0.3, 0.025, 0.055);
    const stripSide = new THREE.BoxGeometry(0.055, 0.025, OUTER * 2 - 0.3);
    for (const s of [-1, 1]) {
      addPart(this.scene, stripLong, brassMat, 0, BASE_TOP + 0.014, s * (OUTER - 0.14));
      addPart(this.scene, stripSide, brassMat, s * (OUTER - 0.14), BASE_TOP + 0.014, 0);
    }
    const cornerPlateGeo = new THREE.BoxGeometry(0.46, 0.03, 0.46);
    const boltGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.036, 14);
    for (const [sx, sz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ]) {
      addPart(this.scene, cornerPlateGeo, darkBrassMat, sx * (OUTER - 0.23), BASE_TOP + 0.015, sz * (OUTER - 0.23));
      addPart(this.scene, boltGeo, brassMat, sx * (OUTER - 0.25), BASE_TOP + 0.024, sz * (OUTER - 0.25));
    }

    this.boardRoot = new THREE.Group();
    this.boardRoot.position.y = BASE_TOP;
    this.scene.add(this.boardRoot);

    this.fxRoot = new THREE.Group();
    this.boardRoot.add(this.fxRoot);

    const gutter = new THREE.Mesh(
      new THREE.BoxGeometry(BOARD_HALF * 2, 0.014, BOARD_HALF * 2),
      new THREE.MeshStandardMaterial({ color: 0x0f1f16, roughness: 0.9 })
    );
    gutter.position.y = 0.008;
    gutter.receiveShadow = true;
    this.boardRoot.add(gutter);

    const info = layoutSlots();
    const inner = BOARD_HALF - CORNER + GUTTER / 2 - 0.03;
    const cells = getActiveMap().cells;
    info.forEach((cell, i) => {
      this.tiles[i] = this._createTile(cell, cells[i]);
    });

    const centerBody = new THREE.Mesh(
      new THREE.BoxGeometry(inner * 2, TILE_H - 0.008, inner * 2),
      cardboardMat
    );
    centerBody.position.y = (TILE_H - 0.008) / 2;
    centerBody.castShadow = true;
    centerBody.receiveShadow = true;
    this.boardRoot.add(centerBody);

    this._centerMat = new THREE.MeshStandardMaterial({
      map: makeTex(paintCenter()),
      roughness: 0.82,
      metalness: 0,
      color: 0xffffff,
    });
    const centerPrint = new THREE.Mesh(
      new THREE.PlaneGeometry(inner * 2 - 0.06, inner * 2 - 0.06),
      this._centerMat
    );
    centerPrint.rotation.x = -Math.PI / 2;
    centerPrint.position.y = TILE_H + 0.002;
    centerPrint.receiveShadow = true;
    this.boardRoot.add(centerPrint);

    this._cardStack("chance", -4.6, -1.2, 0.24);
    this._cardStack("fate", 4.75, -0.9, -0.28);

    this._dieGeo = new RoundedBoxGeometry(this.dieSize, this.dieSize, this.dieSize, 3, 0.072);
    this._dieMat = new THREE.MeshPhysicalMaterial({
      color: 0xf7f3eb,
      roughness: 0.2,
      metalness: 0,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18,
    });
    this._pipGeo = new THREE.SphereGeometry(this.dieSize * 0.088, 12, 10);
    this._pipMatDark = new THREE.MeshStandardMaterial({ color: 0x181818, roughness: 0.4 });
    this._pipMatRed = new THREE.MeshStandardMaterial({ color: 0xb7241e, roughness: 0.35 });
    this.dieA = this._makeDie();
    this.dieB = this._makeDie();
    this.boardRoot.add(this.dieA, this.dieB);
    this._diceRest = [new THREE.Vector3(-0.56, 0, 3.35), new THREE.Vector3(0.58, 0, 3.05)];
    this.resetTable();

    this.highlightMat = new THREE.MeshBasicMaterial({
      color: 0xf4d78a,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    this.highlight = new THREE.Group();
    this.highlight.visible = false;
    const unit = new THREE.PlaneGeometry(1, 1);
    this._frameParts = [0, 1, 2, 3].map(() => {
      const m = new THREE.Mesh(unit, this.highlightMat);
      m.rotation.x = -Math.PI / 2;
      m.raycast = () => {};
      this.highlight.add(m);
      return m;
    });
    this.boardRoot.add(this.highlight);

    this.ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.225, 0.018, 8, 28),
      new THREE.MeshStandardMaterial({
        color: 0xf2d98c,
        metalness: 0.76,
        roughness: 0.24,
        emissive: 0x9c6718,
        emissiveIntensity: 0.5,
      })
    );
    this.ring.rotation.x = Math.PI / 2;
    this.ring.position.y = 0.048;
    this.ring.visible = false;

    this._ndc = new THREE.Vector2();
    this._raycaster = new THREE.Raycaster();
  }

  _createTile(info, def) {
    const group = new THREE.Group();
    group.position.set(info.x, 0, info.z);
    group.rotation.y = info.rot;

    const body = new THREE.Mesh(new THREE.BoxGeometry(info.w, TILE_H, info.d), cardboardMat);
    body.position.y = TILE_H / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData.index = info.i;
    group.add(body);

    const rimMat = new THREE.MeshStandardMaterial({
      color: 0x3a2d22,
      roughness: 0.38,
      metalness: 0.14,
      emissive: 0x000000,
      emissiveIntensity: 0,
    });
    const rim = new THREE.Mesh(new THREE.PlaneGeometry(info.w - 0.012, info.d - 0.012), rimMat);
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = TILE_H + 0.0015;
    rim.receiveShadow = true;
    rim.userData.index = info.i;
    group.add(rim);

    const print = new THREE.Mesh(
      new THREE.PlaneGeometry(info.w - PRINT_INSET, info.d - PRINT_INSET),
      new THREE.MeshStandardMaterial({
        map: makeTex(paintTile(def, info.w - PRINT_INSET, info.d - PRINT_INSET)),
        roughness: 0.86,
        metalness: 0,
        color: 0xffffff,
      })
    );
    print.rotation.x = -Math.PI / 2;
    print.position.y = TILE_H + 0.004;
    print.receiveShadow = true;
    print.userData.index = info.i;
    group.add(print);

    // 立体黄铜镶边业主铭牌（购买后显现业主代表色）
    const ownerBadge = new THREE.Group();
    const badgeFillMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.32,
      metalness: 0.15,
      emissive: 0x000000,
      emissiveIntensity: 0.22,
    });
    addPart(ownerBadge, GEO.badgeFrame, brassMat, 0, 0.016, 0);
    const badgeFill = addPart(ownerBadge, GEO.badgeFill, badgeFillMat, 0, 0.022, 0);
    ownerBadge.position.set(0, TILE_H, -info.d / 2 + 0.068);
    ownerBadge.visible = false;
    group.add(ownerBadge);

    // 特殊地块与未建房城市的微缩立体地标
    const landmarkHost = new THREE.Group();
    const isCorner = Math.abs(info.w - info.d) < 0.25;
    landmarkHost.position.set(
      isCorner ? -info.w * 0.28 : 0,
      TILE_H,
      isCorner ? -info.d * 0.28 : -info.d / 2 + 0.24
    );
    const lm = makeTileLandmark(def);
    if (lm) landmarkHost.add(lm);
    group.add(landmarkHost);

    const buildings = new THREE.Group();
    buildings.position.set(0, TILE_H, 0);
    group.add(buildings);

    this.boardRoot.add(group);
    this._pickables.push(body, rim, print);
    return {
      group,
      rim,
      print,
      ownerBadge,
      badgeFill,
      landmarkHost,
      buildings,
      w: info.w,
      d: info.d,
      i: info.i,
      level: 0,
      sig: "",
    };
  }

  _cardStack(kind, x, z, rot) {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rot;
    // 黄铜卡托底座
    addPart(g, new THREE.BoxGeometry(1.42, 0.022, 2.06), darkBrassMat, 0, TILE_H + 0.011, 0);
    const top = new THREE.MeshStandardMaterial({
      map: makeTex(paintCard(kind)),
      roughness: 0.5,
      color: 0xffffff,
    });
    const side = new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.78 });
    const geo = new THREE.BoxGeometry(1.28, 0.02, 1.92);
    for (let i = 0; i < 6; i++) {
      const mats = i === 5 ? [side, side, top, side, side, side] : side;
      const card = new THREE.Mesh(geo, mats);
      card.position.y = TILE_H + 0.028 + i * 0.013;
      card.position.x = (i - 2.5) * 0.01;
      card.rotation.y = (i - 2.5) * 0.008;
      card.castShadow = true;
      card.receiveShadow = true;
      g.add(card);
    }
    this.boardRoot.add(g);
  }

  _makeDie() {
    const g = new THREE.Group();
    const body = new THREE.Mesh(this._dieGeo, this._dieMat);
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);
    addPips(g, this.dieSize, this._pipGeo, this._pipMatRed, this._pipMatDark);
    return g;
  }

  _dieQuat(value, yaw) {
    const face = new THREE.Quaternion();
    const x = new THREE.Vector3(1, 0, 0);
    const z = new THREE.Vector3(0, 0, 1);
    switch (value) {
      case 6:
        face.setFromAxisAngle(x, Math.PI);
        break;
      case 3:
        face.setFromAxisAngle(z, Math.PI / 2);
        break;
      case 4:
        face.setFromAxisAngle(z, -Math.PI / 2);
        break;
      case 2:
        face.setFromAxisAngle(x, -Math.PI / 2);
        break;
      case 5:
        face.setFromAxisAngle(x, Math.PI / 2);
        break;
      default:
        break;
    }
    const spin = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw || 0);
    return spin.multiply(face);
  }

  _seatDice() {
    const y = TILE_H + this.dieSize / 2;
    this.dieA.position.set(this._diceRest[0].x, y, this._diceRest[0].z);
    this.dieB.position.set(this._diceRest[1].x, y, this._diceRest[1].z);
  }

  resetTable() {
    if (!this.dieA) return;
    this._diceBusy = false;
    this._shownA = 0;
    this._shownB = 0;
    this.dieA.quaternion.copy(this._dieQuat(5, 0.42));
    this.dieB.quaternion.copy(this._dieQuat(3, -0.55));
    this._seatDice();
  }

  showDice(a, b) {
    if (this._diceBusy || !this.dieA) return;
    if (!(a > 0) || !(b > 0)) return;
    if (this._shownA === a && this._shownB === b) return;
    this._shownA = a;
    this._shownB = b;
    this.dieA.quaternion.copy(this._dieQuat(a, 0.35));
    this.dieB.quaternion.copy(this._dieQuat(b, -0.5));
    this._seatDice();
  }

  /**
   * 拟真抛投物理双骰：从桌侧高抛入盘心，经历三次阻尼重力弹跳、双骰侧向碰撞分离与终态四元数落定
   */
  rollDice(a, b, speedScale = 1) {
    const A = Math.max(1, Math.min(6, a | 0));
    const B = Math.max(1, Math.min(6, b | 0));
    const gen = this._gen;
    this._diceBusy = true;
    const dice = [this.dieA, this.dieB];
    const floorY = TILE_H + this.dieSize / 2;

    const throwYaw = (Math.random() - 0.5) * 0.7;
    const cosY = Math.cos(throwYaw);
    const sinY = Math.sin(throwYaw);
    const starts = [
      new THREE.Vector3(-2.4 * cosY - 5.1 * sinY, floorY + 2.55, 5.1 * cosY - 2.4 * sinY),
      new THREE.Vector3(-1.35 * cosY - 5.4 * sinY, floorY + 2.85, 5.4 * cosY - 1.35 * sinY),
    ];
    const ends = [
      new THREE.Vector3(-0.62 + (Math.random() - 0.5) * 0.35, floorY, 2.85 + (Math.random() - 0.5) * 0.45),
      new THREE.Vector3(0.68 + (Math.random() - 0.5) * 0.35, floorY, 2.45 + (Math.random() - 0.5) * 0.45),
    ];
    // 防止两颗骰子落点过近重叠
    const sep = ends[1].clone().sub(ends[0]);
    if (sep.length() < 0.92) {
      sep.setLength(0.95);
      ends[1].copy(ends[0]).add(sep);
    }

    const targets = [
      this._dieQuat(A, Math.random() * Math.PI * 2),
      this._dieQuat(B, Math.random() * Math.PI * 2),
    ];
    const spins = dice.map(() => ({
      x: (Math.random() > 0.5 ? 1 : -1) * (14 + Math.random() * 8),
      y: (Math.random() * 2 - 1) * 14,
      z: (Math.random() > 0.5 ? 1 : -1) * (14 + Math.random() * 8),
    }));

    const scale = typeof speedScale === "boolean" ? (speedScale ? 2 : 1) : Math.max(1, speedScale);
    const dur = Math.max(340, Math.round(1040 / Math.pow(scale, 0.72)));
    const t0 = performance.now();
    const bounceMarks = [0.44, 0.71, 0.88];
    const firedBounces = [false, false, false];

    dice.forEach((die) => {
      die.userData.snap = null;
    });

    return new Promise((resolve) => {
      const frame = (now) => {
        if (this._gen !== gen) {
          this._diceBusy = false;
          resolve();
          return;
        }
        const t = Math.min(1, (now - t0) / dur);

        bounceMarks.forEach((bm, bi) => {
          if (!firedBounces[bi] && t >= bm) {
            firedBounces[bi] = true;
            this.onDiceBounce?.(bi);
            if (bi === 0) {
              this._spawnRing(
                (ends[0].x + ends[1].x) * 0.5,
                (ends[0].z + ends[1].z) * 0.5,
                0xf5dfa0,
                0.85
              );
            }
          }
        });

        dice.forEach((die, i) => {
          const lag = i * 0.035;
          const u = Math.max(0, Math.min(1, (t - lag) / (1 - lag)));
          // 水平带阻尼推进 + 首次落地微偏转
          const easeXZ = 1 - Math.pow(1 - u, 2.35);
          const deflect = u > 0.44 ? Math.sin((u - 0.44) * Math.PI * 1.8) * (i === 0 ? -0.18 : 0.2) * (1 - u) : 0;
          const px = THREE.MathUtils.lerp(starts[i].x, ends[i].x, easeXZ) + deflect;
          const pz = THREE.MathUtils.lerp(starts[i].z, ends[i].z, easeXZ) - deflect * 0.5;

          // 分段重力抛物弹跳曲线
          let py = floorY;
          if (u < 0.44) {
            const k = u / 0.44;
            py = floorY + (starts[i].y - floorY) * (1 - k * k);
          } else if (u < 0.71) {
            const k = (u - 0.44) / 0.27;
            py = floorY + Math.sin(k * Math.PI) * 1.05;
          } else if (u < 0.88) {
            const k = (u - 0.71) / 0.17;
            py = floorY + Math.sin(k * Math.PI) * 0.38;
          } else {
            const k = (u - 0.88) / 0.12;
            py = floorY + Math.sin(k * Math.PI) * 0.09;
          }
          die.position.set(px, py, pz);

          if (u < 0.74) {
            const spinEase = 1 - Math.pow(1 - u / 0.74, 1.45);
            die.rotation.set(
              spins[i].x * spinEase,
              spins[i].y * spinEase,
              spins[i].z * spinEase
            );
            if (u > 0.68 && !die.userData.snap) {
              die.userData.snap = die.quaternion.clone();
            }
          } else {
            if (!die.userData.snap) die.userData.snap = die.quaternion.clone();
            const k = (u - 0.74) / 0.26;
            const e = k * k * (3 - 2 * k);
            die.quaternion.slerpQuaternions(die.userData.snap, targets[i], e);
          }
        });

        if (t < 1) requestAnimationFrame(frame);
        else {
          dice.forEach((die, i) => {
            die.position.copy(ends[i]);
            die.quaternion.copy(targets[i]);
            die.userData.snap = null;
          });
          this._diceRest[0].set(ends[0].x, 0, ends[0].z);
          this._diceRest[1].set(ends[1].x, 0, ends[1].z);
          this._shownA = A;
          this._shownB = B;
          this._diceBusy = false;
          resolve();
        }
      };
      requestAnimationFrame(frame);
    });
  }

  cut() {
    this._gen += 1;
    this._diceBusy = false;
    for (const token of this.tokenMap.values()) token.userData.busy = false;
  }

  setFollow(on) {
    this.followMode = !!on;
    if (this.followMode && this._players?.length) {
      const active = this._players.find((p) => !p.bankrupt);
      if (active) this.focusCell(active.position, false);
    }
    return this.followMode;
  }

  setCamera(name) {
    if (name === "closeup") {
      const active = this._players?.find((p) => !p.bankrupt);
      this.focusCell(active ? active.position : 0, true);
      return;
    }
    const preset = CAM[name] || CAM.table;
    this._cam = {
      fp: this.camera.position.clone(),
      ft: this.controls.target.clone(),
      tp: new THREE.Vector3(...preset.pos),
      tt: new THREE.Vector3(...preset.target),
      t0: performance.now(),
      dur: 660,
    };
  }

  /** 镜头平滑聚焦指定格子（特写或跟随落地） */
  focusCell(index, closeup = false) {
    const tile = this.tiles[index];
    if (!tile) return;
    const worldPos = new THREE.Vector3();
    tile.group.getWorldPosition(worldPos);
    if (!closeup && this.followMode) {
      this._followTarget.copy(worldPos);
      this._hasFollowTarget = true;
      return;
    }
    const outDir = new THREE.Vector3(worldPos.x, 0, worldPos.z);
    if (outDir.lengthSq() < 0.01) outDir.set(0, 0, 1);
    outDir.normalize();
    const camPos = worldPos
      .clone()
      .addScaledVector(outDir, closeup ? 6.8 : 11.5)
      .add(new THREE.Vector3(0, closeup ? 6.4 : 11.8, 0));
    this._cam = {
      fp: this.camera.position.clone(),
      ft: this.controls.target.clone(),
      tp: camPos,
      tt: worldPos.clone().setY(BASE_TOP + 0.25),
      t0: performance.now(),
      dur: 620,
    };
  }

  /** 将棋盘某格的三维位置投影到屏幕像素坐标，供浮动收支文字定位 */
  projectCellToScreen(index, yOffset = 0.9) {
    const tile = this.tiles[index];
    if (!tile || !this.canvas) return null;
    const v = new THREE.Vector3(0, TILE_H + yOffset, 0);
    tile.group.localToWorld(v);
    v.project(this.camera);
    if (v.z > 1) return null;
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
    };
  }

  setTheme(map) {
    if (!map || !this._built) return;
    theme = map;
    if (this._feltMat) this._feltMat.color.set(map.felt);
    if (this._centerMat) {
      const old = this._centerMat.map;
      this._centerMat.map = makeTex(paintCenter());
      this._centerMat.needsUpdate = true;
      if (old) old.dispose();
    }
    (map.cells || []).forEach((def, i) => {
      const tile = this.tiles[i];
      if (!tile?.print) return;
      const old = tile.print.material.map;
      tile.print.material.map = makeTex(
        paintTile(def, tile.w - PRINT_INSET, tile.d - PRINT_INSET)
      );
      tile.print.material.needsUpdate = true;
      if (old) old.dispose();
      clearGroup(tile.landmarkHost);
      const lm = makeTileLandmark(def);
      if (lm) tile.landmarkHost.add(lm);
      tile.level = 0;
      tile.sig = "";
    });
  }

  sync(state) {
    if (!this._built || !state) return;
    this._players = state.players;
    this._syncTokens(state);
    state.cells.forEach((cell, i) => {
      const tile = this.tiles[i];
      if (!tile) return;
      const sig = `${cell.level || 0}|${cell.owner == null ? "-" : cell.owner}`;
      if (tile.sig === sig) return;
      const prevLevel = tile.level || 0;
      tile.sig = sig;
      tile.level = cell.level || 0;
      this._paintOwnership(tile, cell, state);
      this._rebuildBuildings(tile, cell, tile.level > prevLevel);
    });
    const current = state.players[state.turn];
    if (current && !current.bankrupt && state.phase !== "ended") {
      this._highlightAt(current.position);
      if (this.followMode) {
        const token = this.tokenMap.get(current.id);
        if (token && !token.userData.busy) {
          token.getWorldPosition(this._followTarget);
          this._hasFollowTarget = true;
        }
      }
    } else {
      this.highlight.visible = false;
    }
    this.showDice(state.lastDiceA, state.lastDiceB);
  }

  _paintOwnership(tile, cell, state) {
    const owned = cell.owner != null;
    const color = owned ? state.players[cell.owner]?.color || "#f0d78c" : "#3a2d22";
    tile.rim.material.color.set(color);
    tile.rim.material.emissive.set(owned ? color : "#000000");
    tile.rim.material.emissiveIntensity = owned ? 0.34 : 0;

    if (tile.ownerBadge) {
      tile.ownerBadge.visible = owned;
      if (owned && tile.badgeFill) {
        tile.badgeFill.material.color.set(color);
        tile.badgeFill.material.emissive.set(color);
      }
    }
  }

  _rebuildBuildings(tile, cell, animateUpgrade = false) {
    clearGroup(tile.buildings);
    if (cell.type !== "property") return;
    const level = Math.max(0, Math.min(cell.level || 0, MAX_BUILD_LEVEL));
    // 有建筑时隐藏城市微缩浮雕，腾出顶部色带空间
    if (tile.landmarkHost) tile.landmarkHost.visible = level === 0;
    if (!level) return;

    if (level >= MAX_BUILD_LEVEL) {
      const hotel = makeHotel();
      hotel.position.set(0, 0, -tile.d / 2 + 0.24);
      tile.buildings.add(hotel);
    } else if (level === 3) {
      const villa = makeVilla();
      villa.position.set(0, 0, -tile.d / 2 + 0.23);
      tile.buildings.add(villa);
    } else {
      const gap = Math.min(0.36, (tile.w - 0.26) / level);
      const span = (level - 1) * gap;
      for (let i = 0; i < level; i++) {
        const cottage = makeCottage();
        cottage.position.set(-span / 2 + i * gap, 0, -tile.d / 2 + 0.21);
        tile.buildings.add(cottage);
      }
    }

    if (animateUpgrade) {
      tile.buildings.scale.set(0.75, 0.05, 0.75);
      this._springs.push({
        target: tile.buildings,
        t0: performance.now(),
        dur: 540,
      });
      this.playCellBurst(tile.i, 0xf6d36b, 14);
    } else {
      tile.buildings.scale.set(1, 1, 1);
    }
  }

  /* ====================== 3D 粒子、金币飞弧与冲击光环特效 ====================== */

  _spawnRing(x, z, colorHex = 0xf4d78a, maxRadius = 1.15) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(GEO.ring, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, TILE_H + 0.03, z);
    this.fxRoot.add(mesh);
    this._fx.push({
      kind: "ring",
      mesh,
      mat,
      maxRadius,
      t0: performance.now(),
      dur: 580,
    });
  }

  playCellBurst(index, colorHex = 0xf6d36b, count = 12) {
    const tile = this.tiles[index];
    if (!tile || !this.fxRoot) return;
    const x = tile.group.position.x;
    const z = tile.group.position.z;
    this._spawnRing(x, z, colorHex, 1.35);

    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 1,
      });
      const spark = new THREE.Mesh(GEO.spark, mat);
      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 0.55 + Math.random() * 0.85;
      spark.position.set(x, TILE_H + 0.14, z);
      this.fxRoot.add(spark);
      this._fx.push({
        kind: "spark",
        mesh: spark,
        mat,
        vx: Math.cos(ang) * spd,
        vy: 1.5 + Math.random() * 1.3,
        vz: Math.sin(ang) * spd,
        t0: performance.now(),
        dur: 680 + Math.random() * 220,
      });
    }
  }

  /** 收租时从租客向房东飞跃一串立体金币弧线 */
  playCoinTransfer(fromCellIndex, toPlayerId) {
    const fromTile = this.tiles[fromCellIndex];
    const toToken = this.tokenMap.get(toPlayerId);
    if (!fromTile || !toToken || !this.fxRoot) return;
    const start = new THREE.Vector3(fromTile.group.position.x, TILE_H + 0.32, fromTile.group.position.z);
    const end = toToken.position.clone().add(new THREE.Vector3(0, 0.45, 0));

    for (let i = 0; i < 7; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0xffd25a,
        metalness: 0.85,
        roughness: 0.2,
        emissive: 0x9a6408,
        emissiveIntensity: 0.35,
      });
      const coin = new THREE.Mesh(GEO.coin, mat);
      coin.visible = false;
      this.fxRoot.add(coin);
      this._fx.push({
        kind: "coin",
        mesh: coin,
        mat,
        start: start.clone(),
        end: end.clone(),
        delay: i * 55,
        t0: performance.now(),
        dur: 560,
      });
    }
  }

  _syncTokens(state) {
    const sig = state.players.map((p) => `${p.id}:${p.shape}:${p.color}`).join("|");
    if (sig !== this._tokenSig) {
      this._tokenSig = sig;
      for (const token of this.tokenMap.values()) {
        if (this.ring?.parent === token) token.remove(this.ring);
        this.boardRoot.remove(token);
        disposeHierarchy(token);
      }
      this.tokenMap.clear();
      for (const player of state.players) {
        const token = buildToken(player.shape, player.color);
        token.userData.id = player.id;
        token.userData.jitter = ((player.id * 17) % 7) * 0.03 - 0.09;
        token.userData.busy = false;
        this.boardRoot.add(token);
        this.tokenMap.set(player.id, token);
      }
    }
    const groups = new Map();
    for (const player of state.players) {
      const token = this.tokenMap.get(player.id);
      if (!token) continue;
      if (player.bankrupt) {
        token.visible = false;
        continue;
      }
      token.visible = true;
      if (!groups.has(player.position)) groups.set(player.position, []);
      groups.get(player.position).push(player);
    }
    for (const [index, list] of groups) {
      list.sort((a, b) => a.id - b.id);
      list.forEach((player, slot) => {
        const token = this.tokenMap.get(player.id);
        if (!token || token.userData.busy) return;
        token.position.copy(this._anchor(index, slot, list.length));
        this._faceIndex(token, index);
      });
    }
    const current = state.players[state.turn];
    const token = current && this.tokenMap.get(current.id);
    if (token && !current.bankrupt && state.phase !== "ended") {
      token.add(this.ring);
      this.ring.visible = true;
    } else this.ring.visible = false;
  }

  _anchor(index, slot, count) {
    const tile = this.tiles[index];
    const cols = count >= 3 ? 2 : Math.max(1, count);
    const col = slot % cols;
    const row = Math.floor(slot / cols);
    const gx = Math.min(0.34, (tile.w - 0.4) / Math.max(1, cols));
    const ox = (col - (cols - 1) / 2) * gx;
    const oz = tile.d / 2 - 0.48 - row * 0.3;
    const v = new THREE.Vector3(ox, TILE_H, oz);
    tile.group.updateWorldMatrix(true, false);
    tile.group.localToWorld(v);
    this.boardRoot.worldToLocal(v);
    return v;
  }

  _faceIndex(token, index) {
    const a = this.tiles[index].group.position;
    const b = this.tiles[(index + 1) % 40].group.position;
    token.rotation.set(0, Math.atan2(b.x - a.x, b.z - a.z) + (token.userData.jitter || 0), 0);
  }

  _occupancy(index, movingId) {
    const ids = [];
    for (const player of this._players) {
      if (player.bankrupt || player.id === movingId) continue;
      if (player.position === index) ids.push(player.id);
    }
    ids.push(movingId);
    ids.sort((a, b) => a - b);
    return { slot: Math.max(0, ids.indexOf(movingId)), count: ids.length };
  }

  _highlightAt(index) {
    const tile = this.tiles[index];
    if (!tile) {
      this.highlight.visible = false;
      return;
    }
    tile.group.add(this.highlight);
    this.highlight.position.set(0, TILE_H + 0.012, 0);
    const t = 0.055;
    const { w, d } = tile;
    this._frameParts[0].scale.set(w, t, 1);
    this._frameParts[0].position.set(0, 0, d / 2 - t / 2);
    this._frameParts[1].scale.set(w, t, 1);
    this._frameParts[1].position.set(0, 0, -d / 2 + t / 2);
    this._frameParts[2].scale.set(t, d, 1);
    this._frameParts[2].position.set(w / 2 - t / 2, 0, 0);
    this._frameParts[3].scale.set(t, d, 1);
    this._frameParts[3].position.set(-w / 2 + t / 2, 0, 0);
    this.highlight.visible = true;
  }

  async walk(playerId, from, steps, speedScale = 1) {
    const token = this.tokenMap.get(playerId);
    if (!token || steps <= 0) return;
    const gen = this._gen;
    token.userData.busy = true;
    const scale = typeof speedScale === "boolean" ? (speedScale ? 2 : 1) : Math.max(1, speedScale);
    const stepMs = Math.max(55, Math.round(170 / scale));
    try {
      for (let i = 1; i <= steps; i++) {
        if (this._gen !== gen) return;
        const index = (from + i) % 40;
        const occ = this._occupancy(index, playerId);
        const dest = this._anchor(index, occ.slot, occ.count);
        const start = token.position.clone();
        token.rotation.set(
          0,
          Math.atan2(dest.x - start.x, dest.z - start.z) + (token.userData.jitter || 0),
          0
        );
        this._highlightAt(index);
        await this._hop(token, start, dest, stepMs, 0.38, gen);
        this.onStep?.(index);
      }
      const finalIndex = (from + steps) % 40;
      const tile = this.tiles[finalIndex];
      if (tile) this._spawnRing(tile.group.position.x, tile.group.position.z, 0xf4d78a, 0.72);
    } finally {
      if (this._gen === gen) token.userData.busy = false;
    }
  }

  /** 高抛飞跃动画（用于连续三次对子、强制暂停或罚牌移送暂停格，杜绝瞬移） */
  async flyToTile(playerId, fromIndex, toIndex, speedScale = 1) {
    const token = this.tokenMap.get(playerId);
    if (!token || fromIndex === toIndex) return;
    const gen = this._gen;
    token.userData.busy = true;
    const scale = typeof speedScale === "boolean" ? (speedScale ? 2 : 1) : Math.max(1, speedScale);
    const ms = Math.max(260, Math.round(680 / Math.pow(scale, 0.7)));
    try {
      const occ = this._occupancy(toIndex, playerId);
      const start = this._anchor(fromIndex, 0, 1);
      const dest = this._anchor(toIndex, occ.slot, occ.count);
      token.position.copy(start);
      token.rotation.set(0, Math.atan2(dest.x - start.x, dest.z - start.z), 0);
      await this._hop(token, start, dest, ms, 2.15, gen);
      this._faceIndex(token, toIndex);
      this._highlightAt(toIndex);
      this.playCellBurst(toIndex, 0xe05a47, 10);
    } finally {
      if (this._gen === gen) token.userData.busy = false;
    }
  }

  _hop(token, start, dest, ms, arcHeight, gen) {
    return new Promise((resolve) => {
      const t0 = performance.now();
      const frame = (now) => {
        if (this._gen !== gen) {
          token.rotation.x = 0;
          resolve();
          return;
        }
        const t = Math.min(1, (now - t0) / ms);
        const e = t * t * (3 - 2 * t);
        token.position.lerpVectors(start, dest, e);
        token.position.y = start.y + (dest.y - start.y) * e + Math.sin(Math.PI * t) * arcHeight;
        token.rotation.x = Math.sin(Math.PI * t) * -0.26;
        if (this.followMode) {
          token.getWorldPosition(this._followTarget);
          this._hasFollowTarget = true;
        }
        if (t < 1) requestAnimationFrame(frame);
        else {
          token.position.copy(dest);
          token.rotation.x = 0;
          resolve();
        }
      };
      requestAnimationFrame(frame);
    });
  }

  _bindPointer() {
    let down = null;
    this.canvas.addEventListener("pointerdown", (ev) => {
      down = { x: ev.clientX, y: ev.clientY };
      this._cam = null;
    });
    this.canvas.addEventListener("pointerup", (ev) => {
      if (!down) return;
      const dx = ev.clientX - down.x;
      const dy = ev.clientY - down.y;
      down = null;
      if (dx * dx + dy * dy > 36) return;
      const index = this._pick(ev);
      if (index != null) this.onPick?.(index);
    });
    this.canvas.addEventListener("pointermove", (ev) => {
      const index = this._pick(ev);
      this.canvas.style.cursor = index == null ? "grab" : "pointer";
      this.onHover?.(index, ev.clientX, ev.clientY);
    });
    this.canvas.addEventListener("pointerleave", () => {
      this.canvas.style.cursor = "grab";
      this.onHover?.(null, 0, 0);
    });
    this.canvas.addEventListener("contextmenu", (ev) => ev.preventDefault());
  }

  _pick(ev) {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    this._ndc.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this._ndc.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    this._raycaster.setFromCamera(this._ndc, this.camera);
    const hits = this._raycaster.intersectObjects(this._pickables, false);
    if (!hits.length) return null;
    const index = hits[0].object.userData.index;
    return index == null ? null : index;
  }

  _updateEffects(now) {
    // 建筑弹性生长动画
    for (let i = this._springs.length - 1; i >= 0; i--) {
      const sp = this._springs[i];
      const t = Math.min(1, (now - sp.t0) / sp.dur);
      if (t >= 1) {
        sp.target.scale.set(1, 1, 1);
        this._springs.splice(i, 1);
      } else {
        // 阻尼弹簧过冲
        const overshoot = 1 - Math.exp(-6.2 * t) * Math.cos(10.5 * t);
        const xz = 0.8 + 0.2 * Math.min(1.12, overshoot);
        sp.target.scale.set(xz, Math.max(0.05, overshoot), xz);
      }
    }

    // 光环、粒子与飞跃金币
    for (let i = this._fx.length - 1; i >= 0; i--) {
      const fx = this._fx[i];
      const elapsed = now - fx.t0 - (fx.delay || 0);
      if (elapsed < 0) continue;
      const t = Math.min(1, elapsed / fx.dur);
      if (fx.kind === "ring") {
        const s = 0.4 + t * fx.maxRadius * 3.2;
        fx.mesh.scale.set(s, s, 1);
        fx.mat.opacity = (1 - t) * 0.88;
      } else if (fx.kind === "spark") {
        const dt = elapsed * 0.001;
        fx.mesh.position.y = TILE_H + 0.14 + fx.vy * dt - 2.4 * dt * dt;
        fx.mesh.position.x += fx.vx * 0.016;
        fx.mesh.position.z += fx.vz * 0.016;
        fx.mesh.rotation.x += 0.12;
        fx.mesh.rotation.y += 0.15;
        fx.mat.opacity = 1 - t;
      } else if (fx.kind === "coin") {
        fx.mesh.visible = true;
        const e = t * t * (3 - 2 * t);
        fx.mesh.position.lerpVectors(fx.start, fx.end, e);
        fx.mesh.position.y += Math.sin(t * Math.PI) * 1.65;
        fx.mesh.rotation.x += 0.24;
        fx.mesh.rotation.z += 0.18;
      }
      if (t >= 1) {
        this.fxRoot.remove(fx.mesh);
        fx.mat?.dispose?.();
        this._fx.splice(i, 1);
      }
    }
  }

  _frame(now) {
    if (!this._built) return;
    this._raf = requestAnimationFrame((t) => this._frame(t));

    if (this._cam) {
      const k = Math.min(1, (now - this._cam.t0) / this._cam.dur);
      const e = k * k * (3 - 2 * k);
      this.camera.position.lerpVectors(this._cam.fp, this._cam.tp, e);
      this.controls.target.lerpVectors(this._cam.ft, this._cam.tt, e);
      if (k >= 1) this._cam = null;
    } else if (this.followMode && this._hasFollowTarget) {
      const desiredTarget = this._followTarget.clone().setY(BASE_TOP + 0.18);
      const delta = desiredTarget.clone().sub(this.controls.target);
      if (delta.lengthSq() > 0.0001) {
        delta.multiplyScalar(0.085);
        this.controls.target.add(delta);
        this.camera.position.add(delta);
      }
    }

    // 限制平移边界，防止棋盘拖出视野
    this.controls.target.x = THREE.MathUtils.clamp(this.controls.target.x, -11.5, 11.5);
    this.controls.target.z = THREE.MathUtils.clamp(this.controls.target.z, -11.5, 11.5);
    this.controls.target.y = THREE.MathUtils.clamp(this.controls.target.y, -0.4, 2.6);

    if (this.highlightMat) {
      this.highlightMat.opacity = 0.72 + Math.sin(now * 0.004) * 0.22;
    }
    if (this.ring?.material) {
      this.ring.material.emissiveIntensity = 0.3 + Math.sin(now * 0.005) * 0.24;
    }

    this._updateEffects(now);
    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this._built = false;
    if (this._raf) cancelAnimationFrame(this._raf);
    window.removeEventListener("resize", this._resize);
    this._ro?.disconnect?.();
    this.controls?.dispose?.();
    this.renderer?.dispose?.();
  }
}
