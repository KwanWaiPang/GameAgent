/**
 * Pixel-perfect particle, floating score, firework, and ambient weather system.
 * All world particles render strictly on the integer pixel grid (zero blurry anti-aliased arcs);
 * floating score popups render in the high-DPI overlay pass for crystal-clear readability.
 */

import { VIEW_W, VIEW_H } from "./physics.js";

const STAR_COLORS = ["#fffaf0", "#ffd838", "#ff6e58", "#72e8ff", "#86ea58"];
const FIREWORK_PALETTES = [
  ["#fffaf0", "#ffd838", "#ff922e"],
  ["#fffaf0", "#ff7898", "#e83028"],
  ["#fffaf0", "#72e8ff", "#366ed8"],
  ["#fffaf0", "#86ea58", "#36b848"],
];

/**
 * Draw a crisp 1px midpoint integer pixel circle (replaces blurry anti-aliased ctx.arc).
 */
function drawPixelRing(ctx, cx, cy, r, color) {
  const radius = Math.max(1, Math.round(r));
  let x = radius;
  let y = 0;
  let err = 1 - x;
  ctx.fillStyle = color;
  while (x >= y) {
    ctx.fillRect(cx + x, cy + y, 1, 1);
    ctx.fillRect(cx + y, cy + x, 1, 1);
    ctx.fillRect(cx - y, cy + x, 1, 1);
    ctx.fillRect(cx - x, cy + y, 1, 1);
    ctx.fillRect(cx - x, cy - y, 1, 1);
    ctx.fillRect(cx - y, cy - x, 1, 1);
    ctx.fillRect(cx + y, cy - x, 1, 1);
    ctx.fillRect(cx + x, cy - y, 1, 1);
    y++;
    if (err < 0) {
      err += 2 * y + 1;
    } else {
      x--;
      err += 2 * (y - x) + 1;
    }
  }
}

/**
 * Draw a crisp 5-pixel cross star sparkle on the integer pixel grid.
 */
function drawPixelCross(ctx, x, y, coreColor, armColor) {
  ctx.fillStyle = armColor;
  ctx.fillRect(x - 1, y, 3, 1);
  ctx.fillRect(x, y - 1, 1, 3);
  ctx.fillStyle = coreColor;
  ctx.fillRect(x, y, 1, 1);
}

export class ParticleSystem {
  constructor() {
    this.items = [];
    this.ambient = [];
    this.shakeT = 0;
    this.shakeMag = 0;
    this.hitstop = 0;
  }

  clear() {
    this.items = [];
    this.ambient = [];
    this.shakeT = 0;
    this.shakeMag = 0;
    this.hitstop = 0;
  }

  initAmbient(themeName) {
    this.ambient = [];
    if (themeName === "ice") {
      for (let i = 0; i < 36; i++) {
        this.ambient.push({
          kind: "snow",
          x: Math.random() * VIEW_W,
          y: Math.random() * VIEW_H,
          vx: -0.18 - Math.random() * 0.24,
          vy: 0.34 + Math.random() * 0.44,
          size: i % 4 === 0 ? 2 : 1,
          phase: Math.random() * Math.PI * 2,
        });
      }
    } else if (themeName === "night") {
      for (let i = 0; i < 20; i++) {
        this.ambient.push({
          kind: "firefly",
          x: Math.random() * VIEW_W,
          y: 38 + Math.random() * 150,
          vx: (Math.random() - 0.5) * 0.24,
          vy: (Math.random() - 0.5) * 0.18,
          phase: Math.random() * Math.PI * 2,
        });
      }
    } else if (themeName === "castle" || themeName === "lava") {
      const count = themeName === "lava" ? 28 : 18;
      for (let i = 0; i < count; i++) {
        this.ambient.push({
          kind: "ember",
          x: Math.random() * VIEW_W,
          y: Math.random() * VIEW_H,
          vx: (Math.random() - 0.5) * 0.3,
          vy: -0.35 - Math.random() * 0.55,
          phase: Math.random() * Math.PI * 2,
          hot: i % 2 === 0,
        });
      }
    } else if (themeName === "water") {
      for (let i = 0; i < 22; i++) {
        this.ambient.push({
          kind: "bubble",
          x: Math.random() * VIEW_W,
          y: 36 + Math.random() * (VIEW_H - 48),
          vy: -0.26 - Math.random() * 0.32,
          size: i % 4 === 0 ? 3 : 2,
          phase: Math.random() * Math.PI * 2,
        });
      }
    } else if (themeName === "grassland" || themeName === "sky") {
      for (let i = 0; i < 12; i++) {
        this.ambient.push({
          kind: "petal",
          x: Math.random() * VIEW_W,
          y: 28 + Math.random() * 156,
          vx: -0.22 - Math.random() * 0.18,
          vy: 0.12 + Math.random() * 0.16,
          phase: Math.random() * Math.PI * 2,
          color: themeName === "sky" ? "#fffaf0" : i % 3 === 0 ? "#ff98b8" : i % 2 === 0 ? "#ffe488" : "#fffaf0",
        });
      }
    }
  }

  shake(mag = 2.5, dur = 0.16) {
    if (mag >= this.shakeMag || this.shakeT <= 0) {
      this.shakeMag = mag;
      this.shakeT = Math.max(this.shakeT, dur);
    }
  }

  freeze(dur = 0.035) {
    this.hitstop = Math.max(this.hitstop, dur);
  }

  scoreText(x, y, text, color = "#fffaf0") {
    this.items.push({
      kind: "text",
      x,
      y,
      text: String(text),
      color,
      vy: -0.55,
      t: 0.82,
      maxT: 0.82,
    });
  }

  dust(x, y, count = 2, spread = 0.45) {
    for (let i = 0; i < count; i++) {
      this.items.push({
        kind: "dust",
        x: x + (Math.random() - 0.5) * 6,
        y: y - 3,
        vx: (i % 2 ? 1 : -1) * (spread * (0.6 + Math.random() * 0.6)),
        vy: -0.35 - Math.random() * 0.35,
        t: 0.24 + Math.random() * 0.08,
        maxT: 0.32,
      });
    }
  }

  skidSpark(x, y, dir) {
    this.items.push({
      kind: "spark",
      x,
      y: y - 1,
      vx: dir * (0.4 + Math.random() * 0.6),
      vy: -0.5 - Math.random() * 0.5,
      color: "#fffaf0",
      size: 2,
      t: 0.2,
      maxT: 0.2,
    });
  }

  fireTrail(x, y, hot = true) {
    this.items.push({
      kind: "spark",
      x: x + (Math.random() - 0.5) * 2,
      y: y + (Math.random() - 0.5) * 2,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.25 - Math.random() * 0.25,
      color: hot ? "#ffd838" : "#ff6e58",
      size: 1,
      grav: 0.01,
      t: 0.16,
      maxT: 0.16,
    });
  }

  brickDebris(x, y, theme = "brick") {
    const dirs = [
      [-1.35, -3.4],
      [1.35, -3.4],
      [-0.95, -2.2],
      [0.95, -2.2],
    ];
    for (const [vx, vy] of dirs) {
      this.items.push({
        kind: "debris",
        x: x + 4,
        y: y + 4,
        vx,
        vy,
        theme,
        spin: Math.random() * 6,
        t: 0.72,
        maxT: 0.72,
      });
    }
  }

  coinPop(x, y) {
    this.items.push({
      kind: "coinPop",
      x: x + 3,
      y: y - 8,
      vy: -3.5,
      t: 0.48,
      maxT: 0.48,
    });
  }

  sparkleBurst(x, y, count = 8, colors = STAR_COLORS) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.35;
      const spd = 0.7 + Math.random() * 1.4;
      this.items.push({
        kind: "spark",
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 0.3,
        color: colors[i % colors.length],
        size: i % 3 === 0 ? 3 : i % 2 === 0 ? 2 : 1,
        cross: i % 3 === 0,
        t: 0.34 + Math.random() * 0.16,
        maxT: 0.5,
      });
    }
  }

  stompRing(x, y) {
    this.items.push({
      kind: "ring",
      x,
      y,
      r: 3,
      maxR: 13,
      color: "#fffaf0",
      t: 0.18,
      maxT: 0.18,
    });
    this.sparkleBurst(x, y, 6, ["#fffaf0", "#ffd838"]);
  }

  fireBurst(x, y) {
    this.items.push({
      kind: "ring",
      x,
      y,
      r: 2,
      maxR: 9,
      color: "#ffd838",
      t: 0.14,
      maxT: 0.14,
    });
    this.sparkleBurst(x, y, 8, ["#fffaf0", "#ffd838", "#ff922e", "#e83028"]);
  }

  waterBubble(x, y) {
    this.items.push({
      kind: "waterBubble",
      x: x + (Math.random() - 0.5) * 6,
      y,
      vx: (Math.random() - 0.5) * 0.25,
      vy: -0.65 - Math.random() * 0.4,
      t: 0.6 + Math.random() * 0.4,
      maxT: 1.0,
    });
  }

  firework(x, y) {
    const pal = FIREWORK_PALETTES[Math.floor(Math.random() * FIREWORK_PALETTES.length)];
    this.items.push({
      kind: "ring",
      x,
      y,
      r: 2,
      maxR: 18,
      color: pal[1],
      t: 0.28,
      maxT: 0.28,
    });
    for (let i = 0; i < 16; i++) {
      const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.18;
      const spd = 0.8 + Math.random() * 1.65;
      this.items.push({
        kind: "spark",
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: pal[i % pal.length],
        size: i % 3 === 0 ? 2 : 1,
        cross: i % 4 === 0,
        grav: 0.04,
        t: 0.55 + Math.random() * 0.25,
        maxT: 0.8,
      });
    }
  }

  update(dt, camDelta = 0) {
    if (this.shakeT > 0) this.shakeT = Math.max(0, this.shakeT - dt);
    if (this.hitstop > 0) this.hitstop = Math.max(0, this.hitstop - dt);

    for (const p of this.items) {
      p.t -= dt;
      if (p.kind === "text") {
        p.y += p.vy;
        p.vy *= 0.96;
      } else if (p.kind === "dust") {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.03;
      } else if (p.kind === "debris") {
        p.vy += 0.22;
        p.x += p.vx;
        p.y += p.vy;
        p.spin += 0.35;
      } else if (p.kind === "coinPop") {
        p.vy += 0.22;
        p.y += p.vy;
      } else if (p.kind === "spark") {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += p.grav || 0.05;
      } else if (p.kind === "ring") {
        const prog = 1 - Math.max(0, p.t / p.maxT);
        p.r = 2 + (p.maxR - 2) * prog;
      } else if (p.kind === "waterBubble") {
        p.x += p.vx + Math.sin(p.t * 10) * 0.15;
        p.y += p.vy;
      }
    }
    this.items = this.items.filter((p) => p.t > 0);

    for (const a of this.ambient) {
      a.phase += dt * 3;
      if (a.kind === "snow") {
        a.x += a.vx + Math.sin(a.phase) * 0.25 - camDelta * 0.25;
        a.y += a.vy;
      } else if (a.kind === "firefly") {
        a.x += a.vx + Math.sin(a.phase * 0.7) * 0.2 - camDelta * 0.35;
        a.y += a.vy + Math.cos(a.phase) * 0.15;
      } else if (a.kind === "ember") {
        a.x += a.vx + Math.sin(a.phase) * 0.22 - camDelta * 0.2;
        a.y += a.vy;
      } else if (a.kind === "bubble") {
        a.x += Math.sin(a.phase) * 0.22 - camDelta * 0.3;
        a.y += a.vy;
        if (a.y < 32) {
          a.y = VIEW_H - 12;
          a.x = Math.random() * VIEW_W;
        }
        continue;
      } else if (a.kind === "petal") {
        a.x += a.vx + Math.sin(a.phase) * 0.2 - camDelta * 0.25;
        a.y += a.vy;
      }
      if (a.x < -4) a.x += VIEW_W + 8;
      if (a.x > VIEW_W + 4) a.x -= VIEW_W + 8;
      if (a.y < -4) a.y += VIEW_H + 8;
      if (a.y > VIEW_H + 4) a.y -= VIEW_H + 8;
    }
  }

  getShakeOffset() {
    if (this.shakeT <= 0) return { x: 0, y: 0 };
    const m = this.shakeMag * Math.min(1, this.shakeT * 8);
    return {
      x: Math.round((Math.random() - 0.5) * 2 * m),
      y: Math.round((Math.random() - 0.5) * 2 * m),
    };
  }

  drawAmbient(ctx) {
    for (const a of this.ambient) {
      const x = Math.round(a.x);
      const y = Math.round(a.y);
      if (a.kind === "snow") {
        ctx.fillStyle = a.size > 1 ? "#fffaf0" : "#d8f2ff";
        ctx.fillRect(x, y, a.size, a.size);
      } else if (a.kind === "firefly") {
        const bright = Math.sin(a.phase) > -0.15;
        if (bright) {
          ctx.fillStyle = "rgba(150, 255, 130, 0.32)";
          ctx.fillRect(x - 1, y, 3, 1);
          ctx.fillRect(x, y - 1, 1, 3);
        }
        ctx.fillStyle = bright ? "#f4ffb4" : "#78c870";
        ctx.fillRect(x, y, 1, 1);
      } else if (a.kind === "ember") {
        ctx.fillStyle = a.hot ? "#ffd838" : "#ff6e30";
        ctx.fillRect(x, y, 1, a.hot ? 2 : 1);
      } else if (a.kind === "bubble") {
        if (a.size >= 3) {
          ctx.fillStyle = "#92cef2";
          ctx.fillRect(x, y, 3, 3);
          ctx.fillStyle = "#1c5a96";
          ctx.fillRect(x + 1, y + 1, 1, 1);
          ctx.fillStyle = "#fffaf0";
          ctx.fillRect(x, y, 1, 1);
        } else {
          ctx.fillStyle = "#bce8ff";
          ctx.fillRect(x, y, 2, 2);
          ctx.fillStyle = "#fffaf0";
          ctx.fillRect(x, y, 1, 1);
        }
      } else if (a.kind === "petal") {
        ctx.fillStyle = a.color;
        ctx.fillRect(x, y, 2, 1);
      }
    }
  }

  /**
   * Draw strictly pixel-aligned world particles into the 256x240 pixel buffer.
   * If includeTexts is true (e.g. legacy caller), draws low-res text; normally false
   * because drawFloatingTexts renders crisp native-DPI score popups on the backing canvas.
   */
  drawWorld(ctx, camX, atlas, time, includeTexts = false) {
    const viewCamX = Math.round(camX);
    for (const p of this.items) {
      const sx = Math.round(p.x) - viewCamX;
      const sy = Math.round(p.y);
      if (p.kind === "debris") {
        const img = p.theme === "ice" ? atlas.iceDebris : p.theme === "castle" ? atlas.stoneDebris : atlas.debris;
        if (img) ctx.drawImage(img, sx, sy);
      } else if (p.kind === "coinPop") {
        const cf = ["a", "b", "c", "b"][Math.floor(time * 16) % 4];
        const img = atlas.coin[cf] || atlas.coin.a;
        if (img) {
          ctx.drawImage(img, sx, sy);
          if (p.t > p.maxT * 0.5) drawPixelCross(ctx, sx + 5, sy - 2, "#fffaf0", "#ffd838");
        }
      } else if (p.kind === "dust") {
        if (p.t > p.maxT * 0.35 && atlas.dust) {
          ctx.drawImage(atlas.dust, sx, sy);
        } else {
          ctx.fillStyle = "#e6f7ff";
          ctx.fillRect(sx + 1, sy + 1, 2, 2);
        }
      } else if (p.kind === "spark") {
        if (p.cross && p.t > p.maxT * 0.45) {
          drawPixelCross(ctx, sx, sy, "#fffaf0", p.color);
        } else {
          ctx.fillStyle = p.color;
          const sz = Math.min(2, p.size);
          ctx.fillRect(sx, sy, sz, sz);
        }
      } else if (p.kind === "ring") {
        if (p.t > 0) {
          drawPixelRing(ctx, sx, sy, p.r, p.color);
        }
      } else if (p.kind === "waterBubble") {
        ctx.fillStyle = "#bce8ff";
        ctx.fillRect(sx, sy, 2, 2);
        ctx.fillStyle = "#fffaf0";
        ctx.fillRect(sx, sy, 1, 1);
      } else if (p.kind === "text" && includeTexts) {
        ctx.font = "bold 7px monospace";
        ctx.fillStyle = "#101018";
        ctx.fillText(p.text, sx + 1, sy + 1);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, sx, sy);
      }
    }
  }

  /**
   * Render crisp high-DPI floating score & checkpoint popups directly on the backing canvas.
   */
  drawFloatingTexts(hdCtx, camX, drawTextFn, scale = 1, shake = { x: 0, y: 0 }) {
    const viewCamX = Math.round(camX);
    for (const p of this.items) {
      if (p.kind !== "text") continue;
      const lx = Math.round(p.x) - viewCamX + shake.x;
      const ly = Math.round(p.y) + shake.y;
      drawTextFn(hdCtx, p.text, lx, ly, p.color, 6.5, "left", true, scale);
    }
  }
}
