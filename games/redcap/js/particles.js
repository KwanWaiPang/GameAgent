/**
 * Lightweight pixel-art particle, floating score, firework, and ambient weather system.
 */

import { VIEW_W, VIEW_H } from "./physics.js";

const STAR_COLORS = ["#fff8e8", "#f8d030", "#ff7850", "#70e8ff", "#90f060"];
const FIREWORK_PALETTES = [
  ["#fff8e8", "#f8d030", "#fc9838"],
  ["#fff8e8", "#ff6888", "#e52521"],
  ["#fff8e8", "#70e8ff", "#3d73c8"],
  ["#fff8e8", "#90f060", "#3cb043"],
];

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
      for (let i = 0; i < 34; i++) {
        this.ambient.push({
          kind: "snow",
          x: Math.random() * VIEW_W,
          y: Math.random() * VIEW_H,
          vx: -0.18 - Math.random() * 0.25,
          vy: 0.35 + Math.random() * 0.45,
          size: i % 3 === 0 ? 2 : 1,
          phase: Math.random() * Math.PI * 2,
        });
      }
    } else if (themeName === "night") {
      for (let i = 0; i < 18; i++) {
        this.ambient.push({
          kind: "firefly",
          x: Math.random() * VIEW_W,
          y: 42 + Math.random() * 145,
          vx: (Math.random() - 0.5) * 0.25,
          vy: (Math.random() - 0.5) * 0.18,
          phase: Math.random() * Math.PI * 2,
        });
      }
    } else if (themeName === "castle" || themeName === "lava") {
      const count = themeName === "lava" ? 26 : 16;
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
      for (let i = 0; i < 20; i++) {
        this.ambient.push({
          kind: "bubble",
          x: Math.random() * VIEW_W,
          y: 36 + Math.random() * (VIEW_H - 48),
          vy: -0.28 - Math.random() * 0.32,
          size: i % 4 === 0 ? 3 : 2,
          phase: Math.random() * Math.PI * 2,
        });
      }
    } else if (themeName === "grassland" || themeName === "sky") {
      for (let i = 0; i < 10; i++) {
        this.ambient.push({
          kind: "petal",
          x: Math.random() * VIEW_W,
          y: 30 + Math.random() * 150,
          vx: -0.22 - Math.random() * 0.18,
          vy: 0.12 + Math.random() * 0.16,
          phase: Math.random() * Math.PI * 2,
          color: themeName === "sky" ? "#fff8e8" : i % 2 === 0 ? "#ffe090" : "#ffffff",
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

  scoreText(x, y, text, color = "#fff8e8") {
    this.items.push({
      kind: "text",
      x,
      y,
      text: String(text),
      color,
      vy: -0.55,
      t: 0.78,
      maxT: 0.78,
    });
  }

  dust(x, y, count = 2, spread = 0.45) {
    for (let i = 0; i < count; i++) {
      this.items.push({
        kind: "dust",
        x: x + (Math.random() - 0.5) * 6,
        y: y - 2,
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
      color: "#fff8e8",
      size: 2,
      t: 0.2,
      maxT: 0.2,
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
      x: x + 1,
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
        size: i % 2 === 0 ? 2 : 1,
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
      color: "#fff8e8",
      t: 0.18,
      maxT: 0.18,
    });
    this.sparkleBurst(x, y, 5, ["#fff8e8", "#f8d030"]);
  }

  fireBurst(x, y) {
    this.sparkleBurst(x, y, 7, ["#fff8e8", "#f8d030", "#fc9838", "#e52521"]);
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
    for (let i = 0; i < 14; i++) {
      const ang = (Math.PI * 2 * i) / 14 + Math.random() * 0.2;
      const spd = 0.8 + Math.random() * 1.6;
      this.items.push({
        kind: "spark",
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: pal[i % pal.length],
        size: i % 3 === 0 ? 2 : 1,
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
        ctx.fillStyle = "rgba(255,255,255,0.82)";
        ctx.fillRect(x, y, a.size, a.size);
      } else if (a.kind === "firefly") {
        const glow = 0.35 + 0.65 * Math.abs(Math.sin(a.phase));
        ctx.fillStyle = `rgba(180,255,140,${(glow * 0.35).toFixed(2)})`;
        ctx.fillRect(x - 1, y - 1, 3, 3);
        ctx.fillStyle = `rgba(248,255,190,${glow.toFixed(2)})`;
        ctx.fillRect(x, y, 1, 1);
      } else if (a.kind === "ember") {
        ctx.fillStyle = a.hot ? "#f8d030" : "#fc7028";
        ctx.fillRect(x, y, 1, 2);
      } else if (a.kind === "bubble") {
        ctx.fillStyle = "rgba(216,244,255,0.55)";
        ctx.fillRect(x, y, a.size, a.size);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(x, y, 1, 1);
      } else if (a.kind === "petal") {
        ctx.fillStyle = a.color;
        ctx.fillRect(x, y, 2, 1);
      }
    }
  }

  drawWorld(ctx, camX, atlas, time) {
    for (const p of this.items) {
      const sx = Math.round(p.x - camX);
      const sy = Math.round(p.y);
      if (p.kind === "debris") {
        const img = p.theme === "ice" ? atlas.iceDebris : p.theme === "castle" ? atlas.stoneDebris : atlas.debris;
        if (img) ctx.drawImage(img, sx, sy);
      } else if (p.kind === "coinPop") {
        const cf = ["a", "b", "c", "b"][Math.floor(time * 16) % 4];
        const img = atlas.coin[cf] || atlas.coin.a;
        if (img) ctx.drawImage(img, sx, sy);
      } else if (p.kind === "dust") {
        const alpha = Math.max(0, p.t / p.maxT);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        if (atlas.dust) ctx.drawImage(atlas.dust, sx, sy);
        ctx.restore();
      } else if (p.kind === "spark") {
        ctx.fillStyle = p.color;
        ctx.fillRect(sx, sy, p.size, p.size);
      } else if (p.kind === "ring") {
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.t / p.maxT) * 0.85;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sx, sy, p.r, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (p.kind === "waterBubble") {
        ctx.fillStyle = "rgba(220,248,255,0.75)";
        ctx.fillRect(sx, sy, 2, 2);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(sx, sy, 1, 1);
      } else if (p.kind === "text") {
        ctx.font = "bold 7px monospace";
        ctx.fillStyle = "#101018";
        ctx.fillText(p.text, sx + 1, sy + 1);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, sx, sy);
      }
    }
  }
}
