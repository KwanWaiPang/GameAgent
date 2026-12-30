/**
 * Canvas renderer for backgrounds, parallax scenery, HUD, Boss bar,
 * Title screen, World Intro, Pause Menu, Game Over, and Victory screens.
 */

import { TILE, VIEW_W, VIEW_H } from "./physics.js";
import { STAGES } from "./levels.js";

/**
 * Draw crisp pixel-readable text with a 1px dark shadow/outline.
 */
export function drawText(ctx, text, x, y, color = "#fffaf0", size = 8, align = "left", bold = true) {
  ctx.save();
  ctx.font = `${bold ? "bold " : ""}${size}px monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#12101a";
  ctx.fillText(text, Math.round(x) + 1, Math.round(y) + 1);
  ctx.fillText(text, Math.round(x) - 1, Math.round(y));
  ctx.fillText(text, Math.round(x) + 1, Math.round(y));
  ctx.fillText(text, Math.round(x), Math.round(y) - 1);
  ctx.fillStyle = color;
  ctx.fillText(text, Math.round(x), Math.round(y));
  ctx.restore();
}

export function drawSkyAndParallax(ctx, level, camX, time, atlas) {
  const th = level.theme;
  // Multi-stop vertical sky gradient (pixelated bands feel retro & crisp)
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, th.sky[0]);
  grad.addColorStop(1, th.sky[1] || th.sky[0]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Twinkling stars + Crescent Moon (Night)
  if (th.stars) {
    for (let i = 0; i < 48; i++) {
      const sx = (((i * 79) % (VIEW_W + 40)) - ((camX * 0.08) % (VIEW_W + 40)) + VIEW_W + 40) % (VIEW_W + 40) - 20;
      const sy = 18 + ((i * 37) % 108);
      const twinkle = Math.sin(time * 3.2 + i * 1.7) > 0.35;
      ctx.fillStyle = twinkle ? "#fffaf0" : "#7894cc";
      ctx.fillRect(Math.round(sx), sy, twinkle && i % 5 === 0 ? 2 : 1, 1);
    }
  }
  if (th.moon) {
    const mx = 204 - Math.round((camX * 0.04) % 40);
    ctx.fillStyle = "rgba(255,244,180,0.16)";
    ctx.beginPath();
    ctx.arc(mx, 44, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff4b8";
    ctx.beginPath();
    ctx.arc(mx, 44, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = th.sky[0];
    ctx.beginPath();
    ctx.arc(mx + 4, 41, 9, 0, Math.PI * 2);
    ctx.fill();
  }

  // Underground stone brick wall silhouette
  if (th.brickBg) {
    const off = Math.floor(camX * 0.2) % 32;
    ctx.fillStyle = "rgba(48, 64, 120, 0.22)";
    for (let y = 32; y < VIEW_H - 32; y += 16) {
      const rowShift = (y / 16) % 2 === 0 ? 0 : 16;
      for (let x = -32; x < VIEW_W + 32; x += 32) {
        ctx.fillRect(x - off + rowShift, y, 28, 12);
      }
    }
  }

  // Castle arched pillars & banners
  if (th.castleBg) {
    const off = Math.floor(camX * 0.25) % 64;
    ctx.fillStyle = th.key === "lava" ? "rgba(95, 24, 14, 0.42)" : "rgba(64, 22, 26, 0.45)";
    for (let x = -64; x < VIEW_W + 64; x += 64) {
      const px = x - off;
      ctx.fillRect(px + 6, 32, 14, VIEW_H - 64);
      ctx.fillRect(px + 20, 32, 44, 14);
      // Gothic arch cutout
      ctx.fillStyle = th.key === "lava" ? "rgba(255, 110, 36, 0.14)" : "rgba(220, 70, 50, 0.12)";
      ctx.fillRect(px + 30, 54, 18, 28);
      ctx.fillStyle = th.key === "lava" ? "rgba(95, 24, 14, 0.42)" : "rgba(64, 22, 26, 0.45)";
    }
  }

  // Wall torches (Underground / Castle / Lava)
  if (th.torch && atlas.torch) {
    const off = Math.floor(camX * 0.45) % 96;
    const tf = Math.floor(time * 8) % 2 === 0 ? atlas.torch.a : atlas.torch.b;
    for (let x = -96; x < VIEW_W + 96; x += 96) {
      const tx = Math.round(x - off + 36);
      const ty = 78;
      ctx.fillStyle = "rgba(255, 180, 60, 0.14)";
      ctx.beginPath();
      ctx.arc(tx + 5, ty + 3, 13, 0, Math.PI * 2);
      ctx.fill();
      ctx.drawImage(tf, tx, ty);
    }
  }

  // Distant snowy peaks (Ice)
  if (th.peaks) {
    const off = Math.floor(camX * 0.18) % 120;
    for (let x = -120; x < VIEW_W + 120; x += 120) {
      const px = x - off;
      ctx.fillStyle = "#98c8ec";
      ctx.beginPath();
      ctx.moveTo(px, 208);
      ctx.lineTo(px + 48, 128);
      ctx.lineTo(px + 96, 208);
      ctx.fill();
      ctx.fillStyle = "#e8f8ff";
      ctx.beginPath();
      ctx.moveTo(px + 36, 148);
      ctx.lineTo(px + 48, 128);
      ctx.lineTo(px + 60, 148);
      ctx.lineTo(px + 52, 144);
      ctx.lineTo(px + 44, 150);
      ctx.fill();
    }
  }

  // Distant silhouettes (Grassland / Night)
  if (th.hill) {
    const farOff = Math.floor(camX * 0.16) % 128;
    ctx.fillStyle = th.key === "night" ? "rgba(24, 42, 74, 0.72)" : "rgba(62, 148, 118, 0.42)";
    for (let x = -128; x < VIEW_W + 128; x += 128) {
      const mx = x - farOff;
      ctx.beginPath();
      ctx.moveTo(mx, 208);
      ctx.quadraticCurveTo(mx + 64, 136, mx + 128, 208);
      ctx.fill();
    }
  }

  // Layered drifting clouds
  if (th.cloud) {
    const off1 = Math.floor(camX * 0.22 + time * 4) % 140;
    const off2 = Math.floor(camX * 0.35 + time * 6) % 110;
    for (let x = -140; x < VIEW_W + 140; x += 140) {
      ctx.drawImage(atlas.cloud, Math.round(x - off1), 36 + ((Math.abs(x) / 140) % 2) * 14);
    }
    for (let x = -110; x < VIEW_W + 110; x += 110) {
      ctx.drawImage(atlas.cloudSmall, Math.round(x - off2 + 52), 62 + ((Math.abs(x) / 110) % 2) * 12);
    }
  }

  // Midground hills & pines
  const gy = (level.h - 2) * TILE;
  if (th.hill && atlas.hill) {
    const off = Math.floor(camX * 0.42) % 96;
    for (let x = -96; x < VIEW_W + 96; x += 96) {
      const hx = Math.round(x - off);
      ctx.drawImage(atlas.hill, hx, gy - 26, 56, 26);
    }
  }
  if (th.pine && atlas.pine) {
    const off = Math.floor(camX * 0.58) % 84;
    for (let x = -84; x < VIEW_W + 84; x += 84) {
      ctx.drawImage(atlas.pine, Math.round(x - off + 20), gy - 22, 16, 22);
    }
  }

  // Underwater sunlight shafts & swaying kelp
  if (th.water) {
    ctx.fillStyle = "rgba(140, 228, 255, 0.08)";
    const rayOff = Math.floor(camX * 0.2) % 72;
    for (let x = -72; x < VIEW_W + 72; x += 72) {
      ctx.beginPath();
      ctx.moveTo(x - rayOff, 32);
      ctx.lineTo(x - rayOff + 22, 32);
      ctx.lineTo(x - rayOff + 46, VIEW_H);
      ctx.lineTo(x - rayOff + 14, VIEW_H);
      ctx.fill();
    }
    if (th.seaweed) {
      const off = Math.floor(camX * 0.55) % 64;
      ctx.fillStyle = "#268a62";
      for (let x = -64; x < VIEW_W + 64; x += 64) {
        const bx = Math.round(x - off + 18);
        for (let seg = 0; seg < 6; seg++) {
          const sway = Math.round(Math.sin(time * 2.5 + seg * 0.7 + x) * 2);
          ctx.fillRect(bx + sway, gy - 4 - seg * 5, 3, 5);
        }
      }
    }
  }
}

export function drawHUD(ctx, game) {
  // Subtle translucent top header strip for guaranteed contrast on all sky colors
  ctx.fillStyle = "rgba(12, 14, 24, 0.42)";
  ctx.fillRect(0, 0, VIEW_W, 24);
  ctx.fillStyle = "rgba(255, 250, 240, 0.14)";
  ctx.fillRect(0, 24, VIEW_W, 1);

  // Column 1: Name + Score
  drawText(ctx, "阿砖", 8, 9, "#ffd838", 7);
  drawText(ctx, String(game.score).padStart(6, "0"), 8, 19, "#fffaf0", 8);

  // Column 2: Coins & Lives
  const cf = ["a", "b", "c", "b"][Math.floor(game.t * 8) % 4];
  const coinSpr = game.atlas.coin[cf] || game.atlas.coin.a;
  ctx.drawImage(coinSpr, 68, 3, 8, 8);
  drawText(ctx, `×${String(game.coins).padStart(2, "0")}`, 78, 10, "#fffaf0", 7);

  ctx.drawImage(game.atlas.heart, 68, 13, 7, 7);
  drawText(ctx, `×${Math.max(0, game.lives)}`, 78, 20, "#ff8888", 7);

  // Column 3: World ID & Power Badge
  drawText(ctx, `W ${game.level.id}`, 124, 10, "#90e0ff", 7);
  const badge =
    game.star > 0
      ? { label: "星耀", col: "#ffd838" }
      : game.player?.power === "fire"
        ? { label: "喷火", col: "#ff7840" }
        : game.player?.power === "big"
          ? { label: "强化", col: "#84e858" }
          : { label: "标准", col: "#c8d0e0" };
  drawText(ctx, badge.label, 124, 20, badge.col, 7);

  // Column 4: Checkpoint indicator (tiny flag if reached)
  if (game.checkpoint) {
    drawText(ctx, "CP", 168, 15, "#84e858", 7);
  }

  // Column 5: Timer (flashes when hurry!)
  const secs = Math.max(0, Math.ceil(game.timeLeft));
  const urgent = secs <= 100 && Math.floor(game.t * 6) % 2 === 0;
  drawText(ctx, "TIME", 248, 9, "#ffd838", 7, "right");
  drawText(ctx, String(secs).padStart(3, "0"), 248, 19, urgent ? "#ff5040" : "#fffaf0", 8, "right");

  // Boss HP Bar if a boss is active and alive
  const boss = game.ents.find((e) => e.type === "boss" && !e.dead && e.active);
  if (boss) {
    const bw = 112;
    const bx = Math.round((VIEW_W - bw) / 2);
    const by = VIEW_H - 18;
    ctx.fillStyle = "rgba(16, 10, 14, 0.78)";
    ctx.fillRect(bx - 4, by - 10, bw + 8, 22);
    ctx.strokeStyle = "#ffd838";
    ctx.lineWidth = 1;
    ctx.strokeRect(bx - 3.5, by - 9.5, bw + 7, 21);
    drawText(ctx, boss.name || "焰甲领主", VIEW_W / 2, by - 2, "#ff9430", 7, "center");
    const segW = Math.floor((bw - (boss.maxHp - 1) * 2) / boss.maxHp);
    for (let i = 0; i < boss.maxHp; i++) {
      ctx.fillStyle = i < boss.hp ? "#e83028" : "#382428";
      ctx.fillRect(bx + i * (segW + 2), by + 2, segW, 6);
      if (i < boss.hp) {
        ctx.fillStyle = "#ff9430";
        ctx.fillRect(bx + i * (segW + 2), by + 2, segW, 2);
      }
    }
  }
}

export function drawTitleScreen(ctx, game) {
  const A = game.atlas;
  const now = performance.now() / 1000;

  // Sky gradient
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#4080f8");
  grad.addColorStop(1, "#a6d8ff");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Drifting clouds
  const cx1 = (24 + now * 8) % (VIEW_W + 40) - 32;
  const cx2 = (160 + now * 5) % (VIEW_W + 40) - 32;
  ctx.drawImage(A.cloud, Math.round(cx1), 22);
  ctx.drawImage(A.cloudSmall, Math.round(cx2), 44);

  // Hills, pines, ground
  ctx.drawImage(A.hill, -8, 178, 64, 30);
  ctx.drawImage(A.hill, 118, 178, 64, 30);
  ctx.drawImage(A.pine, 72, 184, 16, 24);
  ctx.drawImage(A.pine, 186, 184, 16, 24);
  for (let i = 0; i < 16; i++) {
    ctx.drawImage(A.grass, i * 16, 208);
    ctx.drawImage(A.subsoil, i * 16, 224);
  }
  ctx.drawImage(A.bush, 22, 200);
  ctx.drawImage(A.pipeTopL, 212, 176);
  ctx.drawImage(A.pipeTopR, 228, 176);
  ctx.drawImage(A.pipeL, 212, 192);
  ctx.drawImage(A.pipeR, 228, 192);

  // Lively animated characters on ground
  const wf = Math.floor(now * 7) % 3;
  const heroSpr = A.big[`run${wf}`] || A.big.idle;
  ctx.drawImage(heroSpr, 42, 208 - heroSpr.height);
  const walkSpr = A.walker[["a", "b", "c"][wf]] || A.walker.a;
  ctx.drawImage(walkSpr, 114, 208 - walkSpr.height);
  const turtSpr = Math.floor(now * 5) % 2 === 0 ? A.turtle.a : A.turtle.b;
  ctx.drawImage(turtSpr, 146, 208 - turtSpr.height);

  // Floating ? block & spinning coin
  const qb = A.qblock[["a", "b", "a", "c"][Math.floor(now * 5) % 4]];
  ctx.drawImage(qb, 92, 152);
  ctx.drawImage(A.brick, 76, 152);
  ctx.drawImage(A.brick, 108, 152);
  const cf = ["a", "b", "c", "b"][Math.floor(now * 9) % 4];
  ctx.drawImage(A.coin[cf], 96, 136 + Math.round(Math.sin(now * 5) * 2));

  // Decorative Pixel Title Plaque
  const px = 26;
  const py = 18;
  const pw = 204;
  const ph = 54;
  ctx.fillStyle = "#181422";
  ctx.fillRect(px + 3, py + 3, pw, ph);
  ctx.fillStyle = "#b83024";
  ctx.fillRect(px, py, pw, ph);
  ctx.fillStyle = "#e84830";
  ctx.fillRect(px + 2, py + 2, pw - 4, ph - 6);
  ctx.strokeStyle = "#ffd838";
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
  // Corner gold rivets
  ctx.fillStyle = "#fffaf0";
  ctx.fillRect(px + 4, py + 4, 3, 3);
  ctx.fillRect(px + pw - 7, py + 4, 3, 3);
  ctx.fillRect(px + 4, py + ph - 7, 3, 3);
  ctx.fillRect(px + pw - 7, py + ph - 7, 3, 3);

  drawText(ctx, "红帽阿砖", VIEW_W / 2, py + 29, "#fffaf0", 20, "center");
  drawText(ctx, "REDCAP  ·  八大世界大冒险", VIEW_W / 2, py + 45, "#ffd838", 8, "center");

  // Menu Panel
  const mx = 36;
  const my = 80;
  const mw = 184;
  const mh = 64;
  ctx.fillStyle = "rgba(16, 20, 38, 0.78)";
  ctx.fillRect(mx, my, mw, mh);
  ctx.strokeStyle = "rgba(255, 250, 240, 0.5)";
  ctx.lineWidth = 1;
  ctx.strokeRect(mx + 0.5, my + 0.5, mw - 1, mh - 1);

  const st = STAGES[game.selectedStage] || STAGES[0];
  const rows = [
    `开始冒险`,
    `选关 ◀ ${st.id} ${st.name} ▶`,
    `音乐音效: ${game.audioStateLabel()}`,
  ];
  rows.forEach((label, idx) => {
    const ry = my + 17 + idx * 17;
    const active = game.menuIndex === idx;
    if (active) {
      ctx.fillStyle = "rgba(255, 216, 56, 0.2)";
      ctx.fillRect(mx + 4, ry - 10, mw - 8, 14);
      if (Math.floor(now * 6) % 2 === 0) {
        drawText(ctx, "▶", mx + 10, ry, "#ffd838", 8);
      }
    }
    drawText(ctx, label, mx + 24, ry, active ? "#ffd838" : "#fffaf0", 8);
  });

  // High Score & Footer hint
  drawText(ctx, `TOP  ${String(game.bestScore).padStart(6, "0")}`, VIEW_W / 2, 160, "#ffd838", 8, "center");
  drawText(ctx, "↑↓选择 · ←→换关 · 空格/点击开始", VIEW_W / 2, 234, "#fffaf0", 7, "center");
}

export function drawIntroScreen(ctx, game) {
  ctx.fillStyle = "#10121e";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Subtle decorative horizontal rules
  ctx.fillStyle = "#ffd838";
  ctx.fillRect(48, 66, VIEW_W - 96, 1);
  ctx.fillRect(48, 166, VIEW_W - 96, 1);

  const id = game.level?.id || "1-1";
  const name = game.level?.name || "青丘草原";
  const sub = game.level?.theme?.subtitle || "";

  drawText(ctx, `WORLD  ${id}`, VIEW_W / 2, 90, "#ffd838", 11, "center");
  drawText(ctx, name, VIEW_W / 2, 110, "#fffaf0", 13, "center");
  if (sub) drawText(ctx, sub, VIEW_W / 2, 125, "#90c8ff", 7, "center");

  const spr = game.power === "fire" ? game.atlas.fireBig.idle : game.power === "big" ? game.atlas.big.idle : game.atlas.small.idle;
  ctx.drawImage(spr, 96, 152 - spr.height);
  drawText(ctx, `×  ${Math.max(0, game.lives)}`, 122, 148, "#fffaf0", 10);

  if (game.checkpoint) {
    drawText(ctx, "从检查点继续", VIEW_W / 2, 186, "#84e858", 8, "center");
  }
}

export function drawPauseOverlay(ctx, game) {
  ctx.fillStyle = "rgba(8, 10, 20, 0.68)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const bx = 54;
  const by = 58;
  const bw = 148;
  const bh = 114;
  ctx.fillStyle = "#181e34";
  ctx.fillRect(bx, by, bw, bh);
  ctx.strokeStyle = "#ffd838";
  ctx.lineWidth = 2;
  ctx.strokeRect(bx + 1, by + 1, bw - 2, bh - 2);

  drawText(ctx, "PAUSED  暂停", VIEW_W / 2, by + 20, "#ffd838", 10, "center");
  ctx.fillStyle = "rgba(255,216,56,0.35)";
  ctx.fillRect(bx + 12, by + 26, bw - 24, 1);

  const items = [
    "继续游戏  RESUME",
    "重玩本关  RESTART",
    `声音: ${game.audioStateLabel()}`,
    "返回标题  TITLE",
  ];
  items.forEach((label, idx) => {
    const ry = by + 44 + idx * 17;
    const active = game.pauseIndex === idx;
    if (active) {
      ctx.fillStyle = "rgba(255, 216, 56, 0.22)";
      ctx.fillRect(bx + 8, ry - 10, bw - 16, 14);
      drawText(ctx, "▶", bx + 14, ry, "#ffd838", 8);
    }
    drawText(ctx, label, bx + 28, ry, active ? "#ffd838" : "#fffaf0", 8);
  });
}

export function drawGameOverScreen(ctx, game) {
  ctx.fillStyle = "#100c14";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  drawText(ctx, "GAME OVER", VIEW_W / 2, 74, "#ff5848", 16, "center");
  drawText(ctx, `到达关卡  ${game.level?.id || "1-1"} ${game.level?.name || ""}`, VIEW_W / 2, 96, "#dcd2be", 8, "center");
  drawText(ctx, `SCORE  ${String(game.score).padStart(6, "0")}`, VIEW_W / 2, 116, "#fffaf0", 9, "center");
  drawText(ctx, `BEST   ${String(game.bestScore).padStart(6, "0")}`, VIEW_W / 2, 130, "#ffd838", 8, "center");

  const opts = ["从本关继续  CONTINUE", "返回标题    TITLE"];
  opts.forEach((label, idx) => {
    const ry = 162 + idx * 18;
    const active = game.endIndex === idx;
    if (active) drawText(ctx, "▶", 64, ry, "#ffd838", 8);
    drawText(ctx, label, 78, ry, active ? "#ffd838" : "#fffaf0", 8);
  });
}

export function drawWinScreen(ctx, game) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, "#141c44");
  grad.addColorStop(0.65, "#423278");
  grad.addColorStop(1, "#c86848");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Stars
  for (let i = 0; i < 30; i++) {
    ctx.fillStyle = "#fffaf0";
    ctx.fillRect((i * 53) % VIEW_W, (i * 29) % 120, 1, 1);
  }

  // Ground terrace + fortress
  for (let i = 0; i < 16; i++) {
    ctx.drawImage(game.atlas.grass, i * 16, 208);
    ctx.drawImage(game.atlas.subsoil, i * 16, 224);
  }
  ctx.drawImage(game.atlas.castle, 178, 160, 48, 48);

  // Celebrating 阿砖!
  const heroSpr =
    game.power === "fire"
      ? game.atlas.fireBig.victory
      : game.power === "big"
        ? game.atlas.big.victory
        : game.atlas.small.victory;
  const hop = Math.abs(Math.sin(game.t * 5)) * 8;
  ctx.drawImage(heroSpr, 118, Math.round(208 - heroSpr.height - hop));

  // Fireworks particles rendered by caller
  drawText(ctx, "全关卡通关!", VIEW_W / 2, 48, "#ffd838", 16, "center");
  drawText(ctx, "阿砖征服了八大世界", VIEW_W / 2, 66, "#fffaf0", 9, "center");

  ctx.fillStyle = "rgba(16, 18, 34, 0.72)";
  ctx.fillRect(46, 78, 164, 58);
  ctx.strokeStyle = "#ffd838";
  ctx.lineWidth = 1;
  ctx.strokeRect(46.5, 78.5, 163, 57);

  drawText(ctx, `最终得分  ${String(game.score).padStart(6, "0")}`, VIEW_W / 2, 97, "#fffaf0", 8, "center");
  drawText(ctx, `历史最高  ${String(game.bestScore).padStart(6, "0")}`, VIEW_W / 2, 112, "#ffd838", 8, "center");
  drawText(ctx, `收集金币  ×${game.totalCoins}`, VIEW_W / 2, 126, "#84e858", 8, "center");

  drawText(ctx, "按空格 / 点击返回标题", VIEW_W / 2, 232, "#fffaf0", 7, "center");
}

export function drawClearBanner(ctx, game) {
  if (game.mode !== "clear") return;
  const label = game.level.isCastle ? "要塞突破!" : "STAGE CLEAR!";
  drawText(ctx, label, VIEW_W / 2, 64, "#ffd838", 13, "center");
  if (game.clearBonusText) {
    drawText(ctx, game.clearBonusText, VIEW_W / 2, 82, "#fffaf0", 8, "center");
  }
}
