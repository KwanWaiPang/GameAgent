// Procedural PBR textures (jade marble, lamellar mountain-pattern armor, carved fortress stone,
// terracotta petrification, war banners) AND crisp canvas-drawn Chinese ink-and-gold portraits
// for medallions, chronicle icons, prisoner cards, and standing sidebar figures.

import * as THREE from "three";

export function lcg(seed) {
  let s = seed >>> 0;
  return () => ((s = (1664525 * s + 1013904223) >>> 0) / 4294967296);
}

function makeCanvas(w, h = w) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function makeTex(canvas, srgb = true, repeatX = 1, repeatY = 1) {
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeatX, repeatY);
  t.anisotropy = 8;
  return t;
}

function normalFromCanvas(srcCanvas, strength = 1.8) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const ctx = srcCanvas.getContext("2d");
  const img = ctx.getImageData(0, 0, w, h).data;
  const outC = makeCanvas(w, h);
  const octx = outC.getContext("2d");
  const out = octx.createImageData(w, h);
  const lum = (x, y) => {
    const px = (x + w) % w;
    const py = (y + h) % h;
    const i = (py * w + px) * 4;
    return (img[i] + img[i + 1] + img[i + 2]) / 765;
  };
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (lum(x + 1, y) - lum(x - 1, y)) * strength;
      const dy = (lum(x, y + 1) - lum(x, y - 1)) * strength;
      const inv = 1 / Math.hypot(dx, dy, 1);
      const i = (y * w + x) * 4;
      out.data[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      out.data[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      out.data[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      out.data[i + 3] = 255;
    }
  }
  octx.putImageData(out, 0, 0);
  return makeTex(outC, false);
}

// 1. High-res White-jade (汉白玉) & Ink-emerald jade (墨玉) marble tile textures (512x512)
export function createJadeBoardTextures() {
  const makeMarble = (baseHex, veinHex, vein2Hex, goldHint, seed) => {
    const n = 512;
    const c = makeCanvas(n);
    const g = c.getContext("2d");
    const rnd = lcg(seed);
    g.fillStyle = baseHex;
    g.fillRect(0, 0, n, n);

    // Rich cloudy mineral depth layers
    for (let i = 0; i < 72; i++) {
      const x = rnd() * n;
      const y = rnd() * n;
      const r = 36 + rnd() * 130;
      const grad = g.createRadialGradient(x, y, 4, x, y, r);
      grad.addColorStop(0, vein2Hex);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = grad;
      g.fillRect(0, 0, n, n);
    }

    // Organic branching diagonal jade/marble veins
    for (let v = 0; v < 22; v++) {
      g.strokeStyle = v % 5 === 0 ? goldHint : v % 2 === 0 ? veinHex : vein2Hex;
      g.lineWidth = 0.7 + rnd() * 2.4;
      g.beginPath();
      let x = rnd() * n;
      let y = 0;
      g.moveTo(x, y);
      for (let s = 1; s <= 18; s++) {
        x += (rnd() - 0.38) * 34;
        y = (s / 18) * n;
        g.lineTo(x, y);
      }
      g.stroke();
    }

    // Subtle beveled tile frame edge
    g.strokeStyle = "rgba(218, 184, 114, 0.28)";
    g.lineWidth = 6;
    g.strokeRect(5, 5, n - 10, n - 10);
    return {
      map: makeTex(c, true),
      normalMap: normalFromCanvas(c, 0.45),
    };
  };

  return {
    light: makeMarble("#ece4d1", "rgba(164,146,118,0.40)", "rgba(214,202,176,0.34)", "rgba(216,184,110,0.22)", 101),
    dark: makeMarble("#14221e", "rgba(52,92,78,0.46)", "rgba(8,14,13,0.52)", "rgba(182,148,84,0.18)", 202),
  };
}

// 1b. Realistic cratered lunar full moon texture (边关明月)
export function createMoonTexture() {
  const n = 256;
  const c = makeCanvas(n);
  const g = c.getContext("2d");
  const rnd = lcg(8088);

  const base = g.createRadialGradient(n * 0.44, n * 0.42, 12, n * 0.5, n * 0.5, n * 0.52);
  base.addColorStop(0, "#fffbf0");
  base.addColorStop(0.7, "#ebe2cc");
  base.addColorStop(1, "#c8bea6");
  g.fillStyle = base;
  g.fillRect(0, 0, n, n);

  // Lunar maria (dark basalt plains)
  for (let i = 0; i < 28; i++) {
    const x = n * (0.18 + rnd() * 0.64);
    const y = n * (0.18 + rnd() * 0.64);
    const r = 14 + rnd() * 44;
    const m = g.createRadialGradient(x, y, 2, x, y, r);
    m.addColorStop(0, `rgba(118, 114, 108, ${0.14 + rnd() * 0.16})`);
    m.addColorStop(1, "rgba(118, 114, 108, 0)");
    g.fillStyle = m;
    g.fillRect(0, 0, n, n);
  }
  // Fine bright crater rims
  for (let i = 0; i < 36; i++) {
    const x = rnd() * n;
    const y = rnd() * n;
    const r = 2 + rnd() * 9;
    g.strokeStyle = `rgba(255, 250, 236, ${0.12 + rnd() * 0.16})`;
    g.lineWidth = 1.1;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.stroke();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 1c. Soft drifting nocturnal cloud / valley mist sprite texture
export function createMistTexture() {
  const n = 256;
  const c = makeCanvas(n);
  const g = c.getContext("2d");
  const rnd = lcg(9099);
  for (let i = 0; i < 18; i++) {
    const x = n * (0.28 + rnd() * 0.44);
    const y = n * (0.34 + rnd() * 0.32);
    const r = 34 + rnd() * 62;
    const gr = g.createRadialGradient(x, y, 4, x, y, r);
    gr.addColorStop(0, "rgba(168, 192, 224, 0.18)");
    gr.addColorStop(1, "rgba(168, 192, 224, 0)");
    g.fillStyle = gr;
    g.fillRect(0, 0, n, n);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 2. Chinese mountain-pattern lamellar armor (山文甲 / 鱼鳞甲) texture
export function createLamellarTexture(seed = 303) {
  const n = 256;
  const c = makeCanvas(n);
  const g = c.getContext("2d");
  const rnd = lcg(seed);
  g.fillStyle = "#9d9a92";
  g.fillRect(0, 0, n, n);

  const cw = 16;
  const ch = 20;
  for (let row = -1; row < n / ch + 2; row++) {
    for (let col = -1; col < n / cw + 2; col++) {
      const ox = col * cw + (row % 2 ? cw * 0.5 : 0);
      const oy = row * ch;
      const shade = 148 + Math.floor((rnd() - 0.5) * 28);
      g.fillStyle = `rgb(${shade},${shade},${shade - 6})`;
      g.beginPath();
      g.moveTo(ox, oy + 2);
      g.lineTo(ox + cw * 0.5, oy + ch * 0.45);
      g.lineTo(ox + cw * 0.46, oy + ch * 0.96);
      g.lineTo(ox - cw * 0.46, oy + ch * 0.96);
      g.lineTo(ox - cw * 0.5, oy + ch * 0.45);
      g.closePath();
      g.fill();
      g.strokeStyle = "rgba(28,24,20,0.68)";
      g.lineWidth = 1.6;
      g.stroke();
      // Central ridge highlight (山-character rib)
      g.strokeStyle = "rgba(248,242,226,0.48)";
      g.lineWidth = 1.1;
      g.beginPath();
      g.moveTo(ox, oy + 4);
      g.lineTo(ox, oy + ch * 0.85);
      g.stroke();
    }
  }
  return {
    map: makeTex(c, true, 2.5, 2.5),
    normalMap: normalFromCanvas(c, 2.6),
  };
}

// 3. Silk brocade weave texture (锦缎战袍)
export function createBrocadeTexture(seed = 404) {
  const n = 256;
  const c = makeCanvas(n);
  const g = c.getContext("2d");
  const rnd = lcg(seed);
  g.fillStyle = "#c9c4b8";
  g.fillRect(0, 0, n, n);

  // Subtle woven threads
  for (let y = 0; y < n; y += 3) {
    g.fillStyle = y % 6 === 0 ? "rgba(255,250,238,0.16)" : "rgba(40,32,22,0.12)";
    g.fillRect(0, y, n, 1);
  }
  // Cloud-scroll brocade motif (祥云纹)
  g.strokeStyle = "rgba(255,244,210,0.22)";
  g.lineWidth = 2;
  for (let y = 32; y < n; y += 64) {
    for (let x = 32; x < n; x += 64) {
      g.beginPath();
      g.arc(x, y, 16, 0.2, Math.PI * 1.65);
      g.stroke();
      g.beginPath();
      g.arc(x + 12, y + 6, 9, Math.PI * 0.7, Math.PI * 2.1);
      g.stroke();
    }
  }
  for (let i = 0; i < 600; i++) {
    g.fillStyle = `rgba(30,24,18,${rnd() * 0.06})`;
    g.fillRect(rnd() * n, rnd() * n, 2, 2);
  }
  return {
    map: makeTex(c, true, 2, 2),
    normalMap: normalFromCanvas(c, 1.0),
  };
}

// 4. Ancient fortress stone / Great Wall brick texture (城砖)
export function createFortressStoneTexture(seed = 505) {
  const n = 256;
  const c = makeCanvas(n);
  const g = c.getContext("2d");
  const rnd = lcg(seed);
  g.fillStyle = "#6c6458";
  g.fillRect(0, 0, n, n);

  const bh = 32;
  const bw = 64;
  for (let row = 0; row < n / bh; row++) {
    const off = (row % 2) * (bw / 2);
    for (let col = -1; col <= n / bw; col++) {
      const x = col * bw + off;
      const y = row * bh;
      const v = 96 + Math.floor((rnd() - 0.5) * 34);
      g.fillStyle = `rgb(${v + 8},${v + 2},${v - 8})`;
      g.fillRect(x + 2, y + 2, bw - 4, bh - 4);
      // Weathering speckle
      for (let k = 0; k < 24; k++) {
        const s = 60 + Math.floor(rnd() * 90);
        g.fillStyle = `rgba(${s},${s - 4},${s - 10},0.25)`;
        g.fillRect(x + 3 + rnd() * (bw - 6), y + 3 + rnd() * (bh - 6), 3, 2);
      }
    }
  }
  return {
    map: makeTex(c, true, 3, 1.5),
    normalMap: normalFromCanvas(c, 2.2),
  };
}

// 5. Terracotta / Carved Stone Statue texture (古陶兵俑 / 汉白玉雕像)
export function createTerracottaTexture(seed = 606) {
  const n = 256;
  const c = makeCanvas(n);
  const g = c.getContext("2d");
  const rnd = lcg(seed);
  g.fillStyle = "#918677";
  g.fillRect(0, 0, n, n);
  for (let i = 0; i < 3600; i++) {
    const d = 100 + Math.floor(rnd() * 70);
    g.fillStyle = `rgba(${d},${d - 8},${d - 18},0.24)`;
    g.fillRect(rnd() * n, rnd() * n, 1 + rnd() * 3, 1 + rnd() * 3);
  }
  // Fine antiquity hairline cracks
  g.strokeStyle = "rgba(34,28,22,0.52)";
  for (let i = 0; i < 9; i++) {
    g.lineWidth = 0.7 + rnd() * 1.1;
    g.beginPath();
    let x = rnd() * n;
    let y = rnd() * n;
    g.moveTo(x, y);
    for (let s = 0; s < 7; s++) {
      x += (rnd() - 0.5) * 34;
      y += (rnd() - 0.5) * 34;
      g.lineTo(x, y);
    }
    g.stroke();
  }
  return {
    map: makeTex(c, true, 2, 2),
    normalMap: normalFromCanvas(c, 2.4),
  };
}

// 6. War banner texture with bold Chinese imperial seal character (战旗)
export function createBannerTexture(char, bgHex, borderHex, inkHex) {
  const c = makeCanvas(256, 512);
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, bgHex);
  grad.addColorStop(1, "#140b09");
  g.fillStyle = grad;
  g.fillRect(0, 0, 256, 512);

  g.strokeStyle = borderHex;
  g.lineWidth = 12;
  g.strokeRect(18, 18, 220, 440);
  g.lineWidth = 3;
  g.strokeRect(32, 32, 192, 412);

  // Medallion circle behind character
  g.beginPath();
  g.arc(128, 220, 76, 0, Math.PI * 2);
  g.strokeStyle = borderHex;
  g.lineWidth = 5;
  g.stroke();

  g.fillStyle = inkHex;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = '700 116px "ZCOOL XiaoWei", "Noto Serif SC", "Songti SC", serif';
  g.fillText(char, 128, 224);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// 7. Bagua magic circle texture for Strategist (Bishop) spell & finishers
export function createBaguaCircleTexture(hexColor = "#f4cf7a") {
  const n = 512;
  const c = makeCanvas(n);
  const g = c.getContext("2d");
  const cx = n / 2;
  const cy = n / 2;

  g.strokeStyle = hexColor;
  g.shadowColor = hexColor;
  g.shadowBlur = 12;

  // Concentric rings
  for (const [r, lw] of [[236, 4], [220, 2], [168, 3.5], [108, 2.5], [56, 2]]) {
    g.lineWidth = lw;
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.stroke();
  }

  // Octagon inner frame
  g.lineWidth = 2.5;
  g.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    const x = cx + Math.cos(a) * 168;
    const y = cy + Math.sin(a) * 168;
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.closePath();
  g.stroke();

  // Eight trigrams (八卦: 乾兑离震巽坎艮坤)
  const trigrams = [
    [1, 1, 1], [0, 1, 1], [1, 0, 1], [0, 0, 1],
    [1, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, 0],
  ];
  for (let i = 0; i < 8; i++) {
    g.save();
    g.translate(cx, cy);
    g.rotate((i / 8) * Math.PI * 2);
    g.lineWidth = 6;
    const lines = trigrams[i];
    for (let j = 0; j < 3; j++) {
      const y = -182 - j * 13;
      if (lines[j]) {
        g.beginPath();
        g.moveTo(-24, y);
        g.lineTo(24, y);
        g.stroke();
      } else {
        g.beginPath();
        g.moveTo(-24, y);
        g.lineTo(-5, y);
        g.moveTo(5, y);
        g.lineTo(24, y);
        g.stroke();
      }
    }
    g.restore();
  }

  // Taiji symbol in center
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx, cy - 28, 28, -Math.PI / 2, Math.PI / 2);
  g.arc(cx, cy + 28, 28, -Math.PI / 2, Math.PI / 2, true);
  g.stroke();
  g.fillStyle = hexColor;
  g.beginPath();
  g.arc(cx, cy - 28, 7, 0, Math.PI * 2);
  g.arc(cx, cy + 28, 7, 0, Math.PI * 2);
  g.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// 8. Procedural ancient Chinese ink-and-gold character portraits & standing figures for UI
export function generatePortraits() {
  const portraits = {};
  const types = ["p", "n", "b", "r", "q", "k"];
  const colors = ["w", "b"];

  const drawWarriorArt = (g, w, h, type, color, fullBody) => {
    const isW = color === "w";
    const bg1 = isW ? "#746245" : "#7e2522";
    const bg2 = isW ? "#291e12" : "#220a0b";
    if (!fullBody) {
      const grad = g.createRadialGradient(w * 0.4, h * 0.3, w * 0.08, w * 0.5, h * 0.5, w * 0.55);
      grad.addColorStop(0, bg1);
      grad.addColorStop(1, bg2);
      g.fillStyle = grad;
      g.fillRect(0, 0, w, h);
    }

    const armorMain = isW ? "#e6d8ba" : "#292c34";
    const armorTrim = isW ? "#d7a94e" : "#c83e32";
    const robeMain = isW ? "#f4eee1" : "#6b1818";
    const accent = isW ? "#2b6b50" : "#e35a38";
    const skin = isW ? "#dfb896" : "#cfa382";
    const gold = "#ebca78";

    const cx = w * 0.5;
    const scale = fullBody ? w / 180 : w / 118;
    const baseY = fullBody ? h * 0.9 : h * 1.05;

    g.save();
    g.translate(cx, baseY);
    g.scale(scale, scale);

    // Subtle ground aura for full body
    if (fullBody) {
      const aura = g.createRadialGradient(0, -105, 8, 0, -105, 76);
      aura.addColorStop(0, isW ? "rgba(235,202,120,0.22)" : "rgba(200,56,42,0.24)");
      aura.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = aura;
      g.fillRect(-85, -210, 170, 220);
    }

    // Cape / Robe silhouette
    g.fillStyle = robeMain;
    g.beginPath();
    g.moveTo(-26, -122);
    g.quadraticCurveTo(-48, -56, -44, 0);
    g.lineTo(44, 0);
    g.quadraticCurveTo(48, -56, 26, -122);
    g.closePath();
    g.fill();
    g.strokeStyle = armorTrim;
    g.lineWidth = 2.2;
    g.stroke();

    // Armored torso & mountain-pattern breastplate
    g.fillStyle = armorMain;
    g.beginPath();
    g.moveTo(-24, -126);
    g.lineTo(24, -126);
    g.lineTo(30, -56);
    g.lineTo(0, -40);
    g.lineTo(-30, -56);
    g.closePath();
    g.fill();
    g.strokeStyle = armorTrim;
    g.lineWidth = 2;
    g.stroke();

    // Pauldrons (肩甲)
    for (const s of [-1, 1]) {
      g.fillStyle = armorMain;
      g.beginPath();
      g.ellipse(s * 28, -116, 15, 10, s * 0.4, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = armorTrim;
      g.stroke();
    }

    // Heart-protecting bronze mirror (护心镜)
    g.fillStyle = gold;
    g.beginPath();
    g.arc(0, -96, 10, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#5c3f16";
    g.lineWidth = 1.6;
    g.stroke();

    // Sash / Belt
    g.fillStyle = accent;
    g.fillRect(-26, -68, 52, 10);
    g.fillStyle = gold;
    g.fillRect(-7, -70, 14, 14);

    // Special mount silhouette for Knight (铁骑战马)
    if (type === "n") {
      g.fillStyle = isW ? "#efe7d6" : "#22242a";
      g.beginPath();
      g.moveTo(-50, -34);
      g.quadraticCurveTo(-56, -78, -32, -96);
      g.lineTo(-18, -110);
      g.lineTo(-6, -98);
      g.lineTo(-18, -76);
      g.lineTo(-14, -30);
      g.closePath();
      g.fill();
      g.strokeStyle = armorTrim;
      g.lineWidth = 2;
      g.stroke();
      // Horse eye & bridle
      g.fillStyle = gold;
      g.beginPath();
      g.arc(-28, -94, 2.2, 0, Math.PI * 2);
      g.fill();
    }

    // Head
    g.fillStyle = skin;
    g.beginPath();
    g.ellipse(0, -142, 14, 16, 0, 0, Math.PI * 2);
    g.fill();
    // Eyes & expression
    g.fillStyle = "#1d1510";
    g.fillRect(-7, -144, 4, 2.4);
    g.fillRect(3, -144, 4, 2.4);
    g.strokeStyle = "#5a3424";
    g.lineWidth = 1.3;
    g.beginPath();
    g.moveTo(-4, -134);
    g.lineTo(4, -134);
    g.stroke();
    // Beard for King / Rook / Strategist
    if (type === "k" || type === "r" || type === "b") {
      g.fillStyle = isW ? "#2b241f" : "#121012";
      g.beginPath();
      g.moveTo(-9, -132);
      g.quadraticCurveTo(0, -112, 9, -132);
      g.lineTo(0, -124);
      g.closePath();
      g.fill();
    }

    // Iconic headgear & signature weapon per piece type
    if (type === "p") {
      // Conical helmet + crimson/gold plume + long spear + round shield
      g.fillStyle = armorMain;
      g.beginPath();
      g.moveTo(-18, -148);
      g.quadraticCurveTo(0, -172, 18, -148);
      g.closePath();
      g.fill();
      g.strokeStyle = armorTrim;
      g.stroke();
      g.fillStyle = isW ? "#c83828" : "#f05032";
      g.beginPath();
      g.moveTo(0, -162);
      g.quadraticCurveTo(10, -178, 16, -158);
      g.lineTo(0, -156);
      g.fill();
      // Spear
      g.strokeStyle = "#6c4424";
      g.lineWidth = 3.2;
      g.beginPath();
      g.moveTo(34, -4);
      g.lineTo(38, -182);
      g.stroke();
      g.fillStyle = "#e6eef2";
      g.beginPath();
      g.moveTo(38, -198);
      g.lineTo(44, -176);
      g.lineTo(32, -176);
      g.closePath();
      g.fill();
      // Round shield
      g.fillStyle = isW ? "#8a6838" : "#241d1c";
      g.beginPath();
      g.arc(-32, -76, 18, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = armorTrim;
      g.lineWidth = 3;
      g.stroke();
    } else if (type === "n") {
      // Winged cavalry helm + curved sabre/halberd
      g.fillStyle = armorMain;
      g.beginPath();
      g.arc(0, -149, 15, Math.PI, 0);
      g.fill();
      g.strokeStyle = gold;
      g.lineWidth = 2.4;
      g.beginPath();
      g.moveTo(-4, -164);
      g.quadraticCurveTo(-24, -192, -32, -172);
      g.moveTo(4, -164);
      g.quadraticCurveTo(24, -192, 32, -172);
      g.stroke();
      // Halberd
      g.strokeStyle = "#5c391e";
      g.lineWidth = 3.4;
      g.beginPath();
      g.moveTo(34, -2);
      g.lineTo(42, -186);
      g.stroke();
      g.fillStyle = "#e6eef4";
      g.beginPath();
      g.moveTo(42, -198);
      g.lineTo(54, -166);
      g.quadraticCurveTo(40, -172, 38, -158);
      g.closePath();
      g.fill();
    } else if (type === "b") {
      // Taoist / Strategist lotus crown + feather fan / jade rune staff
      g.fillStyle = "#1d1815";
      g.beginPath();
      g.arc(0, -152, 14, Math.PI, 0);
      g.fill();
      g.fillStyle = gold;
      g.fillRect(-7, -174, 14, 14);
      g.beginPath();
      g.moveTo(-14, -166);
      g.lineTo(14, -166);
      g.strokeStyle = gold;
      g.lineWidth = 2.5;
      g.stroke();
      // Glowing feather fan / Bagua staff
      g.strokeStyle = gold;
      g.lineWidth = 3;
      g.beginPath();
      g.moveTo(32, -10);
      g.lineTo(36, -162);
      g.stroke();
      g.fillStyle = isW ? "#f8f4e8" : "#ff884a";
      g.beginPath();
      g.ellipse(36, -166, 16, 22, 0.2, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = accent;
      g.lineWidth = 2;
      g.stroke();
    } else if (type === "r") {
      // Watchtower battlement helmet crest + massive Modao greatsword
      g.fillStyle = armorMain;
      g.fillRect(-16, -168, 32, 18);
      // Crenelations (城垛)
      g.fillStyle = gold;
      g.fillRect(-17, -176, 8, 9);
      g.fillRect(-4, -176, 8, 9);
      g.fillRect(9, -176, 8, 9);
      // Massive broad Modao blade
      g.fillStyle = "#dce4ea";
      g.beginPath();
      g.moveTo(30, -80);
      g.lineTo(40, -196);
      g.lineTo(52, -182);
      g.lineTo(40, -78);
      g.closePath();
      g.fill();
      g.strokeStyle = gold;
      g.lineWidth = 2;
      g.stroke();
    } else if (type === "q") {
      // Phoenix crown (凤冠) + glowing imperial sword & crescent blade
      g.fillStyle = gold;
      g.beginPath();
      g.moveTo(-16, -152);
      g.lineTo(-10, -176);
      g.lineTo(-3, -162);
      g.lineTo(0, -184);
      g.lineTo(3, -162);
      g.lineTo(10, -176);
      g.lineTo(16, -152);
      g.closePath();
      g.fill();
      // Glowing jade/crimson jewel
      g.fillStyle = isW ? "#3fd19a" : "#ff4238";
      g.beginPath();
      g.arc(0, -164, 4, 0, Math.PI * 2);
      g.fill();
      // Raised glowing Jian sword
      g.strokeStyle = isW ? "#fff5cf" : "#e8eef2";
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(30, -76);
      g.lineTo(46, -192);
      g.stroke();
      g.strokeStyle = gold;
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(22, -80);
      g.lineTo(38, -74);
      g.stroke();
    } else if (type === "k") {
      // Emperor Mian-guan crown (十二旒冕冠) with hanging jade beads + Dragon Jian
      g.fillStyle = "#191512";
      g.fillRect(-12, -166, 24, 15);
      g.fillStyle = isW ? "#221a12" : "#120c0c";
      g.fillRect(-26, -172, 52, 7);
      g.strokeStyle = gold;
      g.lineWidth = 2;
      g.strokeRect(-26, -172, 52, 7);
      // Hanging pearl beads (旒)
      g.fillStyle = isW ? "#f8ebd0" : "#ff5a44";
      for (let bx = -18; bx <= 18; bx += 7.2) {
        g.fillRect(bx - 1, -165, 2, 13);
      }
      // Imperial Dragon Sword
      g.strokeStyle = "#f2f6f8";
      g.lineWidth = 4.5;
      g.beginPath();
      g.moveTo(32, -62);
      g.lineTo(38, -194);
      g.stroke();
      g.strokeStyle = gold;
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(23, -68);
      g.lineTo(43, -64);
      g.stroke();
    }

    // Seal badge in bottom corner for full body
    if (fullBody) {
      const ch = { p: "卒", n: "骑", b: "师", r: "车", q: "帅", k: "王" }[type];
      g.fillStyle = isW ? "rgba(182,42,36,0.92)" : "rgba(182,42,36,0.92)";
      g.fillRect(-62, -40, 26, 26);
      g.strokeStyle = "#f2d699";
      g.lineWidth = 1.4;
      g.strokeRect(-62, -40, 26, 26);
      g.fillStyle = "#fbf2de";
      g.font = '700 16px "Noto Serif SC", serif';
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(ch, -49, -27);
    }

    g.restore();
  };

  for (const type of types) {
    for (const color of colors) {
      // Medallion (128x128)
      const mc = makeCanvas(128, 128);
      drawWarriorArt(mc.getContext("2d"), 128, 128, type, color, false);
      portraits[`m_${type}_${color}`] = mc.toDataURL("image/png");

      // Full-body figure (200x260)
      const fc = makeCanvas(200, 260);
      drawWarriorArt(fc.getContext("2d"), 200, 260, type, color, true);
      portraits[`f_${type}_${color}`] = fc.toDataURL("image/png");
    }
  }
  return portraits;
}
