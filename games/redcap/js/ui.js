/**
 * Two-pass pixel-perfect + HD UI renderer for Redcap (红帽阿砖):
 * - Pass 1 (256x240 pixel buffer): 100% pure integer pixel-art skies, dithered retro bands,
 *   multi-layer parallax scenery, HUD pixel icons, Boss segmented bar, and decorative pixel plaques.
 *   Zero blurry anti-aliased arcs/curves and zero stretched/squished sprites!
 * - Pass 2 (Native backing canvas): Razor-sharp high-DPI typography for HUD, menus, stage titles,
 *   and victory stats at 1080p, 2K, 4K, and Retina displays.
 */

import { TILE, VIEW_W, VIEW_H } from "./physics.js";
import { STAGES } from "./levels.js";

const UI_FONT_STACK =
  "ui-monospace, 'SFMono-Regular', Menlo, Consolas, 'Noto Sans Mono CJK SC', 'PingFang SC', 'Microsoft YaHei', sans-serif";

function parseHex(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function lerpHex(hexA, hexB, t) {
  const a = parseHex(hexA);
  const b = parseHex(hexB);
  const r = Math.round(a[0] + (b[0] - a[0]) * t);
  const g = Math.round(a[1] + (b[1] - a[1]) * t);
  const bl = Math.round(a[2] + (b[2] - a[2]) * t);
  return `rgb(${r},${g},${bl})`;
}

/**
 * Draw an authentic 16-bit stepped pixel sky with crisp checkerboard-dithered band seams.
 */
function drawPixelSky(ctx, topHex, botHex, bands = 12) {
  const bandH = Math.ceil(VIEW_H / bands);
  const colors = [];
  for (let i = 0; i < bands; i++) {
    colors.push(lerpHex(topHex, botHex, bands <= 1 ? 0 : i / (bands - 1)));
  }
  for (let i = 0; i < bands; i++) {
    const y0 = i * bandH;
    const h = Math.min(bandH, VIEW_H - y0);
    ctx.fillStyle = colors[i];
    ctx.fillRect(0, y0, VIEW_W, h);

    // 2px crisp pixel-art checkerboard dither transition at each band seam
    if (i > 0 && y0 < VIEW_H) {
      ctx.fillStyle = colors[i - 1];
      for (let x = 0; x < VIEW_W; x += 2) {
        ctx.fillRect(x, y0, 1, 1);
      }
      if (y0 + 1 < VIEW_H) {
        for (let x = 1; x < VIEW_W; x += 4) {
          ctx.fillRect(x, y0 + 1, 1, 1);
        }
      }
    }
  }
}

/**
 * Draw an integer-aligned pixel rectangle border (no 0.5px anti-aliased blur!).
 */
function drawPixelFrame(ctx, x, y, w, h, borderCol, thickness = 1) {
  ctx.fillStyle = borderCol;
  ctx.fillRect(x, y, w, thickness);
  ctx.fillRect(x, y + h - thickness, w, thickness);
  ctx.fillRect(x, y, thickness, h);
  ctx.fillRect(x + w - thickness, y, thickness, h);
}

/**
 * Draw crisp pixel-styled text at native backing resolution (`scale = canvas.width / VIEW_W`).
 */
export function drawText(
  ctx,
  text,
  x,
  y,
  color = "#fffaf0",
  size = 8,
  align = "left",
  bold = true,
  scale = 1,
) {
  const pxSize = Math.max(7, Math.round(size * scale));
  const rx = Math.round(x * scale);
  const ry = Math.round(y * scale);
  const o = Math.max(1, Math.round(scale * 0.72));
  const drop = Math.max(1, Math.round(scale * 0.95));

  ctx.save();
  ctx.font = `${bold ? "700 " : "500 "}${pxSize}px ${UI_FONT_STACK}`;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#100e18";
  ctx.fillText(text, rx - o, ry);
  ctx.fillText(text, rx + o, ry);
  ctx.fillText(text, rx, ry - o);
  ctx.fillText(text, rx, ry + o);
  ctx.fillText(text, rx + drop, ry + drop);
  ctx.fillStyle = color;
  ctx.fillText(text, rx, ry);
  ctx.restore();
}

/**
 * Draw integer-stepped pixel dome silhouettes for far-horizon ridges (zero quadraticCurveTo blur!).
 */
function drawDistantPixelRidges(ctx, camX, baseY, period, ridgeW, ridgeH, color) {
  const off = Math.floor(camX) % period;
  ctx.fillStyle = color;
  for (let bx = -period; bx < VIEW_W + period; bx += period) {
    const startX = bx - off;
    const half = ridgeW / 2;
    for (let dx = 0; dx < ridgeW; dx += 2) {
      const sx = startX + dx;
      if (sx + 2 <= 0 || sx >= VIEW_W) continue;
      const nx = (dx + 1 - half) / half;
      const h = Math.max(2, Math.round((1 - nx * nx) * ridgeH));
      ctx.fillRect(sx, baseY - h, 2, h);
    }
  }
}

/**
 * Draw crisp pixel-dithered lantern glow around a wall torch (replaces blurry ctx.arc!).
 */
function drawPixelTorchGlow(ctx, cx, cy, flicker) {
  const rOuter = flicker ? 11 : 10;
  ctx.fillStyle = "rgba(255, 168, 52, 0.12)";
  ctx.fillRect(cx - rOuter, cy - rOuter + 2, rOuter * 2, rOuter * 2 - 4);
  ctx.fillRect(cx - rOuter + 2, cy - rOuter, rOuter * 2 - 4, rOuter * 2);
  ctx.fillStyle = "rgba(255, 212, 88, 0.18)";
  ctx.fillRect(cx - 6, cy - 5, 12, 10);
  ctx.fillRect(cx - 5, cy - 6, 10, 12);
}

export function drawSkyAndParallax(ctx, level, camX, time, atlas) {
  const th = level.theme;
  const viewCamX = Math.round(camX);
  const gy = (level.h - 2) * TILE;

  // 1. Crisp 16-bit banded + dithered pixel sky
  drawPixelSky(ctx, th.sky[0], th.sky[1] || th.sky[0], 12);

  // 2. Twinkling pixel stars & native pixel-art Crescent Moon (2-3 Night)
  if (th.stars) {
    for (let i = 0; i < 48; i++) {
      const sx =
        ((((i * 79) % (VIEW_W + 40)) - ((viewCamX * 0.08) % (VIEW_W + 40)) + VIEW_W + 40) %
          (VIEW_W + 40)) -
        20;
      const sy = 24 + ((i * 37) % 106);
      const twinkle = Math.sin(time * 3.2 + i * 1.7) > 0.32;
      const ix = Math.round(sx);
      if (twinkle && i % 6 === 0) {
        ctx.fillStyle = "#7898d4";
        ctx.fillRect(ix - 1, sy, 3, 1);
        ctx.fillRect(ix, sy - 1, 1, 3);
        ctx.fillStyle = "#fffaf0";
        ctx.fillRect(ix, sy, 1, 1);
      } else {
        ctx.fillStyle = twinkle ? "#fffaf0" : "#6e88c0";
        ctx.fillRect(ix, sy, 1, 1);
      }
    }
  }
  if (th.moon && atlas.moon) {
    const mx = 192 - Math.round((viewCamX * 0.04) % 36);
    ctx.drawImage(atlas.moon, mx, 28);
  }

  // 3. Sky world (1-3): distant lower cloud-sea horizon deck
  if (th.key === "sky") {
    drawDistantPixelRidges(ctx, viewCamX * 0.14, VIEW_H, 64, 72, 26, "rgba(255, 250, 240, 0.45)");
    drawDistantPixelRidges(ctx, viewCamX * 0.22 + 24, VIEW_H, 52, 58, 18, "rgba(255, 250, 240, 0.72)");
  }

  // 4. Underground cavern masonry & ceiling stalactites (1-2)
  if (th.brickBg) {
    const off = Math.floor(viewCamX * 0.2) % 32;
    for (let y = 32; y < VIEW_H - 32; y += 16) {
      const rowShift = (y / 16) % 2 === 0 ? 0 : 16;
      for (let x = -32; x < VIEW_W + 32; x += 32) {
        const bx = x - off + rowShift;
        ctx.fillStyle = "rgba(46, 64, 122, 0.26)";
        ctx.fillRect(bx, y, 29, 13);
        ctx.fillStyle = "rgba(110, 148, 224, 0.14)";
        ctx.fillRect(bx, y, 29, 1);
        ctx.fillRect(bx, y, 1, 13);
      }
    }
    // Cavern stalactite silhouettes under ceiling
    const stalOff = Math.floor(viewCamX * 0.32) % 48;
    ctx.fillStyle = "#141a34";
    for (let x = -48; x < VIEW_W + 48; x += 48) {
      const sx = x - stalOff;
      ctx.fillRect(sx + 8, 32, 6, 4);
      ctx.fillRect(sx + 9, 36, 4, 4);
      ctx.fillRect(sx + 10, 40, 2, 3);
      ctx.fillRect(sx + 28, 32, 4, 3);
      ctx.fillRect(sx + 29, 35, 2, 3);
    }
  }

  // 5. Castle & Lava Fortress colonnade, pixel Gothic arches, banners & magma glow (1-4, 2-4)
  if (th.castleBg) {
    const isLava = th.key === "lava";
    if (isLava) {
      // Lower volcanic magma horizon glow
      ctx.fillStyle = "rgba(180, 42, 12, 0.24)";
      ctx.fillRect(0, VIEW_H - 64, VIEW_W, 32);
      ctx.fillStyle = "rgba(240, 88, 20, 0.28)";
      ctx.fillRect(0, VIEW_H - 44, VIEW_W, 20);
    }

    const off = Math.floor(viewCamX * 0.25) % 64;
    const pillarCol = isLava ? "rgba(88, 22, 14, 0.55)" : "rgba(58, 22, 28, 0.55)";
    const bevelCol = isLava ? "rgba(168, 56, 32, 0.28)" : "rgba(120, 56, 64, 0.26)";
    const winCol = isLava ? "rgba(255, 118, 32, 0.2)" : "rgba(210, 68, 48, 0.16)";

    for (let x = -64; x < VIEW_W + 64; x += 64) {
      const px = x - off;
      // Stone column + upper lintel
      ctx.fillStyle = pillarCol;
      ctx.fillRect(px + 4, 32, 16, VIEW_H - 64);
      ctx.fillRect(px + 20, 32, 44, 14);
      ctx.fillStyle = bevelCol;
      ctx.fillRect(px + 4, 32, 2, VIEW_H - 64);
      ctx.fillRect(px + 18, 32, 2, VIEW_H - 64);
      // Stepped pixel Gothic arch window
      ctx.fillStyle = winCol;
      ctx.fillRect(px + 33, 54, 18, 26);
      ctx.fillRect(px + 35, 51, 14, 3);
      ctx.fillRect(px + 38, 49, 8, 2);
      // Window iron mullion cross
      ctx.fillStyle = pillarCol;
      ctx.fillRect(px + 41, 49, 2, 31);
      ctx.fillRect(px + 33, 64, 18, 2);
      // Royal crimson/gold hanging banner on pillar
      ctx.fillStyle = isLava ? "#9e1612" : "#781822";
      ctx.fillRect(px + 8, 50, 8, 20);
      ctx.fillRect(px + 8, 70, 3, 3);
      ctx.fillRect(px + 13, 70, 3, 3);
      ctx.fillStyle = "#c88612";
      ctx.fillRect(px + 8, 50, 8, 2);
      ctx.fillRect(px + 11, 55, 2, 8);
    }
  }

  // 6. Flickering Wall Torches with crisp pixel-dithered glow
  if (th.torch && atlas.torch) {
    const off = Math.floor(viewCamX * 0.45) % 96;
    const flicker = Math.floor(time * 8) % 2 === 0;
    const tf = flicker ? atlas.torch.a : atlas.torch.b;
    for (let x = -96; x < VIEW_W + 96; x += 96) {
      const tx = x - off + 36;
      const ty = 78;
      drawPixelTorchGlow(ctx, tx + 5, ty + 3, flicker);
      ctx.drawImage(tf, tx, ty);
    }
  }

  // 7. Distant Snow-Capped Pixel Mountain Range (2-1 Frostfield — native 76x54 pixel art!)
  if (th.peaks && atlas.snowPeak) {
    drawDistantPixelRidges(ctx, viewCamX * 0.1, gy, 112, 124, 62, "rgba(116, 174, 224, 0.48)");
    const off = Math.floor(viewCamX * 0.18) % 104;
    for (let x = -104; x < VIEW_W + 104; x += 104) {
      ctx.drawImage(atlas.snowPeak, x - off, gy - atlas.snowPeak.height);
    }
  }

  // 8. Distant Pixel Hill Silhouettes (1-1 Grassland & 2-3 Night Forest)
  if (th.hill) {
    const ridgeCol = th.key === "night" ? "rgba(20, 36, 68, 0.78)" : "rgba(56, 142, 114, 0.44)";
    drawDistantPixelRidges(ctx, viewCamX * 0.16, gy, 120, 128, 56, ridgeCol);
  }

  // 9. Layered Drifting Pixel Clouds (native 1:1 sprites!)
  if (th.cloud && atlas.cloud) {
    const off1 = Math.floor(viewCamX * 0.22 + time * 4) % 144;
    const off2 = Math.floor(viewCamX * 0.35 + time * 6) % 112;
    for (let x = -144; x < VIEW_W + 144; x += 144) {
      const idx = Math.abs(Math.round(x / 144)) % 2;
      ctx.drawImage(atlas.cloud, x - off1, 34 + idx * 14);
    }
    for (let x = -112; x < VIEW_W + 112; x += 112) {
      const idx = Math.abs(Math.round(x / 112)) % 2;
      ctx.drawImage(atlas.cloudSmall, x - off2 + 52, 60 + idx * 12);
    }
  }

  // 10. Midground Hills & Pines (100% native 1:1 pixel dimensions — zero stretching!)
  if (th.hill && atlas.hill) {
    const hillImg = th.key === "night" ? atlas.hillNight : atlas.hill;
    const off = Math.floor(viewCamX * 0.42) % 96;
    for (let x = -96; x < VIEW_W + 96; x += 96) {
      ctx.drawImage(hillImg, x - off, gy - hillImg.height);
    }
  }
  if ((th.pine || th.key === "ice") && atlas.pine) {
    const pineImg =
      th.key === "ice" ? atlas.pineSnow : th.key === "night" ? atlas.pineNight : atlas.pine;
    const off = Math.floor(viewCamX * 0.58) % 84;
    for (let x = -84; x < VIEW_W + 84; x += 84) {
      ctx.drawImage(pineImg, x - off + 20, gy - pineImg.height);
    }
  }

  // 11. Underwater Stepped Pixel Sunbeams, Coral Silhouettes & Swaying Kelp (2-2)
  if (th.water) {
    const rayOff = Math.floor(viewCamX * 0.2) % 80;
    ctx.fillStyle = "rgba(150, 232, 255, 0.08)";
    for (let rx = -80; rx < VIEW_W + 80; rx += 80) {
      const base = rx - rayOff;
      // Integer scanline sunbeam (2px steps -> crisp pixel diagonal!)
      for (let y = 32; y < VIEW_H; y += 2) {
        const shift = Math.floor((y - 32) * 0.14);
        ctx.fillRect(base + shift, y, 20, 2);
      }
    }
    // Distant seabed coral fan silhouettes
    drawDistantPixelRidges(ctx, viewCamX * 0.28, gy, 88, 64, 24, "rgba(18, 62, 108, 0.55)");

    if (th.seaweed) {
      const off = Math.floor(viewCamX * 0.55) % 64;
      for (let x = -64; x < VIEW_W + 64; x += 64) {
        const bx = x - off + 18;
        for (let seg = 0; seg < 7; seg++) {
          const sway = Math.round(Math.sin(time * 2.5 + seg * 0.7 + x) * 2);
          ctx.fillStyle = seg % 2 === 0 ? "#36b878" : "#1e7e56";
          ctx.fillRect(bx + sway, gy - 4 - seg * 4, 3, 4);
          ctx.fillStyle = "#86ea98";
          ctx.fillRect(bx + sway, gy - 4 - seg * 4, 1, 2);
        }
        // Small pink coral branch beside kelp
        const cx = bx + 22;
        ctx.fillStyle = "#b63668";
        ctx.fillRect(cx, gy - 10, 2, 10);
        ctx.fillRect(cx - 3, gy - 8, 3, 2);
        ctx.fillRect(cx + 2, gy - 7, 3, 2);
        ctx.fillStyle = "#f878a8";
        ctx.fillRect(cx, gy - 11, 2, 2);
        ctx.fillRect(cx - 3, gy - 9, 2, 1);
        ctx.fillRect(cx + 3, gy - 8, 2, 1);
      }
    }
  }
}

// ==================== HUD (Pass 1 Pixel Layer + Pass 2 HD Text Layer) ====================

export function drawHUDPixels(ctx, game) {
  // Top bar pixel strip with subtle 1px bottom bevel
  ctx.fillStyle = "rgba(10, 12, 22, 0.58)";
  ctx.fillRect(0, 0, VIEW_W, 24);
  ctx.fillStyle = "rgba(255, 216, 56, 0.25)";
  ctx.fillRect(0, 24, VIEW_W, 1);

  // Native 8x8 HUD spinning coin & 8x8 heart (drawn 1:1 with zero squishing!)
  const cf = ["a", "b", "c", "b"][Math.floor(game.t * 8) % 4];
  const coinSpr = game.atlas.hudCoin?.[cf] || game.atlas.hudCoin?.a || game.atlas.coin.a;
  ctx.drawImage(coinSpr, 70, 3);
  ctx.drawImage(game.atlas.heart, 70, 13);

  // Pixel power badge pill
  const pillCol =
    game.star > 0
      ? "rgba(255, 216, 56, 0.22)"
      : game.player?.power === "fire"
        ? "rgba(232, 48, 40, 0.26)"
        : game.player?.power === "big"
          ? "rgba(54, 184, 72, 0.24)"
          : "rgba(120, 136, 168, 0.18)";
  ctx.fillStyle = pillCol;
  ctx.fillRect(122, 12, 28, 10);
  drawPixelFrame(ctx, 122, 12, 28, 10, "rgba(255, 250, 240, 0.24)", 1);

  // Checkpoint mini pixel pennant if reached
  if (game.checkpoint && game.atlas.hudCp) {
    ctx.drawImage(game.atlas.hudCp, 166, 8);
  }

  // Boss HP Bar pixel frame & segments
  const boss = game.ents.find((e) => e.type === "boss" && !e.dead && e.active);
  if (boss) {
    const bw = 116;
    const bx = Math.round((VIEW_W - bw) / 2);
    const by = VIEW_H - 18;
    ctx.fillStyle = "rgba(14, 10, 16, 0.84)";
    ctx.fillRect(bx - 4, by - 11, bw + 8, 23);
    drawPixelFrame(ctx, bx - 4, by - 11, bw + 8, 23, "#ffd838", 1);

    const segW = Math.floor((bw - (boss.maxHp - 1) * 2) / boss.maxHp);
    for (let i = 0; i < boss.maxHp; i++) {
      const sx = bx + i * (segW + 2);
      ctx.fillStyle = "#141018";
      ctx.fillRect(sx - 1, by + 1, segW + 2, 8);
      ctx.fillStyle = i < boss.hp ? "#e83028" : "#362228";
      ctx.fillRect(sx, by + 2, segW, 6);
      if (i < boss.hp) {
        ctx.fillStyle = "#ff922e";
        ctx.fillRect(sx, by + 2, segW, 2);
        ctx.fillStyle = "#ffd838";
        ctx.fillRect(sx, by + 2, 2, 1);
      }
    }
  }
}

export function drawHUDText(hdCtx, game, scale = 1) {
  // Column 1: Hero Name + 6-digit Score
  drawText(hdCtx, "阿砖", 8, 9.5, "#ffd838", 6.8, "left", true, scale);
  drawText(hdCtx, String(game.score).padStart(6, "0"), 8, 19.5, "#fffaf0", 8, "left", true, scale);

  // Column 2: Coins & Lives
  drawText(hdCtx, `×${String(game.coins).padStart(2, "0")}`, 80, 10, "#fffaf0", 7.2, "left", true, scale);
  drawText(hdCtx, `×${Math.max(0, game.lives)}`, 80, 20, "#ff9494", 7.2, "left", true, scale);

  // Column 3: World ID & Power Badge
  drawText(hdCtx, `W ${game.level.id}`, 123, 9.5, "#92e2ff", 7, "left", true, scale);
  const badge =
    game.star > 0
      ? { label: "星耀", col: "#ffd838" }
      : game.player?.power === "fire"
        ? { label: "喷火", col: "#ff8650" }
        : game.player?.power === "big"
          ? { label: "强化", col: "#86ea58" }
          : { label: "标准", col: "#d4dce8" };
  drawText(hdCtx, badge.label, 136, 19.5, badge.col, 6.4, "center", true, scale);

  // Column 4: Checkpoint indicator
  if (game.checkpoint) {
    drawText(hdCtx, "CP", 176, 15.5, "#86ea58", 6.8, "left", true, scale);
  }

  // Column 5: Timer
  const secs = Math.max(0, Math.ceil(game.timeLeft));
  const urgent = secs <= 100 && Math.floor(game.t * 6) % 2 === 0;
  drawText(hdCtx, "TIME", 248, 9.5, "#ffd838", 6.8, "right", true, scale);
  drawText(
    hdCtx,
    String(secs).padStart(3, "0"),
    248,
    19.5,
    urgent ? "#ff5440" : "#fffaf0",
    8,
    "right",
    true,
    scale,
  );

  // Boss Name Label
  const boss = game.ents.find((e) => e.type === "boss" && !e.dead && e.active);
  if (boss) {
    drawText(hdCtx, boss.name || "焰甲领主", VIEW_W / 2, VIEW_H - 20.5, "#ffb048", 6.8, "center", true, scale);
  }
}

export function drawHUD(ctx, game) {
  drawHUDPixels(ctx, game);
  drawHUDText(ctx, game, 1);
}

// ==================== TITLE SCREEN ====================

export function drawTitlePixels(ctx, game) {
  const A = game.atlas;
  const now = performance.now() / 1000;

  // Crisp pixel-banded daylight sky
  drawPixelSky(ctx, "#3c7cf6", "#a8dcff", 12);

  // Drifting pixel clouds
  const cx1 = ((24 + now * 8) % (VIEW_W + 48)) - 36;
  const cx2 = ((160 + now * 5) % (VIEW_W + 48)) - 36;
  ctx.drawImage(A.cloud, Math.round(cx1), 22);
  ctx.drawImage(A.cloudSmall, Math.round(cx2), 46);

  // Native 1:1 hills, pines, ground, bush & pipe (ZERO sprite stretching!)
  const hillL = A.hillLarge || A.hill;
  ctx.drawImage(hillL, -8, 208 - hillL.height);
  ctx.drawImage(A.hill, 124, 208 - A.hill.height);
  ctx.drawImage(A.pine, 72, 208 - A.pine.height);
  ctx.drawImage(A.pine, 186, 208 - A.pine.height);
  for (let i = 0; i < 16; i++) {
    ctx.drawImage(A.grass, i * 16, 208);
    ctx.drawImage(A.subsoil, i * 16, 224);
  }
  ctx.drawImage(A.bush, 18, 208 - A.bush.height);
  ctx.drawImage(A.pipeTopL, 212, 176);
  ctx.drawImage(A.pipeTopR, 228, 176);
  ctx.drawImage(A.pipeL, 212, 192);
  ctx.drawImage(A.pipeR, 228, 192);

  // Animated hero & foes on ground
  const wf = Math.floor(now * 7) % 3;
  const heroSpr = A.big[`run${wf}`] || A.big.idle;
  ctx.drawImage(heroSpr, 44, 208 - heroSpr.height);
  const walkSpr = A.walker[["a", "b", "c"][wf]] || A.walker.a;
  ctx.drawImage(walkSpr, 114, 208 - walkSpr.height);
  const turtSpr = Math.floor(now * 5) % 2 === 0 ? A.turtle.a : A.turtle.b;
  ctx.drawImage(turtSpr, 148, 208 - turtSpr.height);

  // Floating ? blocks flanking the central TOP score badge (zero text overlap!)
  const qb = A.qblock[["a", "b", "a", "c"][Math.floor(now * 5) % 4]];
  ctx.drawImage(qb, 44, 152);
  ctx.drawImage(A.brick, 168, 152);
  ctx.drawImage(qb, 184, 152);
  const cf = ["a", "b", "c", "b"][Math.floor(now * 9) % 4];
  ctx.drawImage(A.coin[cf], 47, 136 + Math.round(Math.sin(now * 5) * 2));

  // Decorative Pixel Title Plaque (pure integer pixel rects)
  const px = 26;
  const py = 14;
  const pw = 204;
  const ph = 56;
  ctx.fillStyle = "#14101c";
  ctx.fillRect(px + 3, py + 3, pw, ph);
  ctx.fillStyle = "#9e1612";
  ctx.fillRect(px, py, pw, ph);
  ctx.fillStyle = "#d83828";
  ctx.fillRect(px + 2, py + 2, pw - 4, ph - 6);
  ctx.fillStyle = "#ff6e58";
  ctx.fillRect(px + 3, py + 3, pw - 6, 2);
  drawPixelFrame(ctx, px + 1, py + 1, pw - 2, ph - 2, "#ffd838", 2);

  // Corner gold rivets
  ctx.fillStyle = "#fffaf0";
  ctx.fillRect(px + 5, py + 5, 2, 2);
  ctx.fillRect(px + pw - 7, py + 5, 2, 2);
  ctx.fillRect(px + 5, py + ph - 7, 2, 2);
  ctx.fillRect(px + pw - 7, py + ph - 7, 2, 2);

  // Menu Panel (integer pixel frame aligned with pointerdown y: 80..146)
  const mx = 36;
  const my = 80;
  const mw = 184;
  const mh = 65;
  ctx.fillStyle = "rgba(14, 18, 36, 0.84)";
  ctx.fillRect(mx, my, mw, mh);
  drawPixelFrame(ctx, mx, my, mw, mh, "rgba(255, 216, 56, 0.65)", 1);
  drawPixelFrame(ctx, mx + 2, my + 2, mw - 4, mh - 4, "rgba(255, 250, 240, 0.16)", 1);

  const activeY = my + 6 + game.menuIndex * 19;
  ctx.fillStyle = "rgba(255, 216, 56, 0.2)";
  ctx.fillRect(mx + 5, activeY, mw - 10, 15);
}

export function drawTitleText(hdCtx, game, scale = 1) {
  const now = performance.now() / 1000;
  const py = 14;

  drawText(hdCtx, "红帽阿砖", VIEW_W / 2, py + 30, "#fffaf0", 19, "center", true, scale);
  drawText(hdCtx, "REDCAP · 八大世界大冒险", VIEW_W / 2, py + 46, "#ffd838", 7.5, "center", true, scale);

  const mx = 36;
  const my = 80;
  const st = STAGES[game.selectedStage] || STAGES[0];
  const rows = [
    "开始冒险  START",
    `选关 ◀ ${st.id} ${st.name} ▶`,
    `音乐音效: ${game.audioStateLabel()}`,
  ];
  rows.forEach((label, idx) => {
    const ry = my + 16.5 + idx * 19;
    const active = game.menuIndex === idx;
    if (active && Math.floor(now * 6) % 2 === 0) {
      drawText(hdCtx, "▶", mx + 9, ry, "#ffd838", 7.5, "left", true, scale);
    }
    drawText(hdCtx, label, mx + 22, ry, active ? "#ffd838" : "#fffaf0", 7.6, "left", true, scale);
  });

  drawText(
    hdCtx,
    `TOP  ${String(game.bestScore).padStart(6, "0")}`,
    VIEW_W / 2,
    162,
    "#ffd838",
    7.8,
    "center",
    true,
    scale,
  );
  drawText(
    hdCtx,
    "↑↓选择 · ←→换关 · 空格/点击开始 · F全屏",
    VIEW_W / 2,
    233,
    "#fffaf0",
    6.8,
    "center",
    true,
    scale,
  );
}

export function drawTitleScreen(ctx, game) {
  drawTitlePixels(ctx, game);
  drawTitleText(ctx, game, 1);
}

// ==================== STAGE INTRO ====================

export function drawIntroPixels(ctx, game) {
  ctx.fillStyle = "#0e101c";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Decorative framed stage card
  ctx.fillStyle = "#161b30";
  ctx.fillRect(38, 56, VIEW_W - 76, 124);
  drawPixelFrame(ctx, 38, 56, VIEW_W - 76, 124, "#ffd838", 1);
  drawPixelFrame(ctx, 41, 59, VIEW_W - 82, 118, "rgba(255, 250, 240, 0.18)", 1);

  const spr =
    game.power === "fire"
      ? game.atlas.fireBig.idle
      : game.power === "big"
        ? game.atlas.big.idle
        : game.atlas.small.idle;
  ctx.drawImage(spr, 96, 158 - spr.height);
}

export function drawIntroText(hdCtx, game, scale = 1) {
  const id = game.level?.id || "1-1";
  const name = game.level?.name || "青丘草原";
  const sub = game.level?.theme?.subtitle || "";

  drawText(hdCtx, `WORLD  ${id}`, VIEW_W / 2, 82, "#ffd838", 10.5, "center", true, scale);
  drawText(hdCtx, name, VIEW_W / 2, 103, "#fffaf0", 12.5, "center", true, scale);
  if (sub) drawText(hdCtx, sub, VIEW_W / 2, 119, "#92d0ff", 7, "center", true, scale);

  drawText(hdCtx, `×  ${Math.max(0, game.lives)}`, 120, 152, "#fffaf0", 9.5, "left", true, scale);

  if (game.checkpoint) {
    drawText(hdCtx, "★ 从中途检查点继续", VIEW_W / 2, 198, "#86ea58", 7.5, "center", true, scale);
  }
}

export function drawIntroScreen(ctx, game) {
  drawIntroPixels(ctx, game);
  drawIntroText(ctx, game, 1);
}

// ==================== PAUSE OVERLAY ====================

export function drawPausePixels(ctx, game) {
  ctx.fillStyle = "rgba(8, 10, 20, 0.7)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  const bx = 50;
  const by = 56;
  const bw = 156;
  const bh = 118;
  ctx.fillStyle = "#161c32";
  ctx.fillRect(bx, by, bw, bh);
  drawPixelFrame(ctx, bx, by, bw, bh, "#ffd838", 2);
  ctx.fillStyle = "rgba(255, 216, 56, 0.35)";
  ctx.fillRect(bx + 12, by + 25, bw - 24, 1);

  const activeRy = by + 42 + game.pauseIndex * 18;
  ctx.fillStyle = "rgba(255, 216, 56, 0.22)";
  ctx.fillRect(bx + 8, activeRy - 11, bw - 16, 15);
}

export function drawPauseText(hdCtx, game, scale = 1) {
  const bx = 50;
  const by = 56;
  drawText(hdCtx, "PAUSED · 游戏暂停", VIEW_W / 2, by + 19, "#ffd838", 9.2, "center", true, scale);

  const items = [
    "继续游戏  RESUME",
    "重玩本关  RESTART",
    `声音模式: ${game.audioStateLabel()}`,
    "返回标题  TITLE",
  ];
  items.forEach((label, idx) => {
    const ry = by + 42 + idx * 18;
    const active = game.pauseIndex === idx;
    if (active) drawText(hdCtx, "▶", bx + 13, ry, "#ffd838", 7.6, "left", true, scale);
    drawText(hdCtx, label, bx + 26, ry, active ? "#ffd838" : "#fffaf0", 7.6, "left", true, scale);
  });
}

export function drawPauseOverlay(ctx, game) {
  drawPausePixels(ctx, game);
  drawPauseText(ctx, game, 1);
}

// ==================== GAME OVER ====================

export function drawGameOverPixels(ctx, game) {
  drawPixelSky(ctx, "#0e0a14", "#24121e", 8);
  ctx.fillStyle = "rgba(20, 14, 26, 0.85)";
  ctx.fillRect(40, 48, VIEW_W - 80, 148);
  drawPixelFrame(ctx, 40, 48, VIEW_W - 80, 148, "#e83028", 2);
  drawPixelFrame(ctx, 43, 51, VIEW_W - 86, 142, "rgba(255, 216, 56, 0.32)", 1);

  const ry = 162 + game.endIndex * 18;
  ctx.fillStyle = "rgba(255, 216, 56, 0.18)";
  ctx.fillRect(54, ry - 11, VIEW_W - 108, 15);
}

export function drawGameOverText(hdCtx, game, scale = 1) {
  drawText(hdCtx, "GAME OVER", VIEW_W / 2, 76, "#ff5c48", 15, "center", true, scale);
  drawText(
    hdCtx,
    `到达关卡  ${game.level?.id || "1-1"} ${game.level?.name || ""}`,
    VIEW_W / 2,
    98,
    "#dcd2be",
    7.6,
    "center",
    true,
    scale,
  );
  drawText(
    hdCtx,
    `SCORE  ${String(game.score).padStart(6, "0")}`,
    VIEW_W / 2,
    118,
    "#fffaf0",
    8.6,
    "center",
    true,
    scale,
  );
  drawText(
    hdCtx,
    `BEST   ${String(game.bestScore).padStart(6, "0")}`,
    VIEW_W / 2,
    133,
    "#ffd838",
    7.8,
    "center",
    true,
    scale,
  );

  const opts = ["从本关继续  CONTINUE", "返回标题    TITLE"];
  opts.forEach((label, idx) => {
    const ry = 162 + idx * 18;
    const active = game.endIndex === idx;
    if (active) drawText(hdCtx, "▶", 60, ry, "#ffd838", 7.6, "left", true, scale);
    drawText(hdCtx, label, 74, ry, active ? "#ffd838" : "#fffaf0", 7.6, "left", true, scale);
  });
}

export function drawGameOverScreen(ctx, game) {
  drawGameOverPixels(ctx, game);
  drawGameOverText(ctx, game, 1);
}

// ==================== VICTORY SCREEN ====================

export function drawWinPixels(ctx, game) {
  drawPixelSky(ctx, "#141c48", "#c86446", 12);

  // Twinkling twilight stars
  for (let i = 0; i < 32; i++) {
    ctx.fillStyle = i % 3 === 0 ? "#ffd838" : "#fffaf0";
    ctx.fillRect((i * 53) % VIEW_W, 12 + ((i * 29) % 104), 1, 1);
  }

  // Ground terrace + native 48x48 fortress
  ctx.drawImage(game.atlas.hill, 12, 208 - game.atlas.hill.height);
  for (let i = 0; i < 16; i++) {
    ctx.drawImage(game.atlas.grass, i * 16, 208);
    ctx.drawImage(game.atlas.subsoil, i * 16, 224);
  }
  ctx.drawImage(game.atlas.bush, 28, 208 - game.atlas.bush.height);
  ctx.drawImage(game.atlas.castle, 178, 160);

  // Celebrating 阿砖
  const heroSpr =
    game.power === "fire"
      ? game.atlas.fireBig.victory
      : game.power === "big"
        ? game.atlas.big.victory
        : game.atlas.small.victory;
  const hop = Math.abs(Math.sin(game.t * 5)) * 8;
  ctx.drawImage(heroSpr, 118, Math.round(208 - heroSpr.height - hop));

  // Stats card pixel frame
  ctx.fillStyle = "rgba(14, 18, 36, 0.78)";
  ctx.fillRect(46, 78, 164, 58);
  drawPixelFrame(ctx, 46, 78, 164, 58, "#ffd838", 1);
}

export function drawWinText(hdCtx, game, scale = 1) {
  drawText(hdCtx, "全关卡通关!", VIEW_W / 2, 46, "#ffd838", 15.5, "center", true, scale);
  drawText(hdCtx, "红帽阿砖征服了八大世界", VIEW_W / 2, 65, "#fffaf0", 8.5, "center", true, scale);

  drawText(
    hdCtx,
    `最终得分  ${String(game.score).padStart(6, "0")}`,
    VIEW_W / 2,
    96,
    "#fffaf0",
    7.8,
    "center",
    true,
    scale,
  );
  drawText(
    hdCtx,
    `历史最高  ${String(game.bestScore).padStart(6, "0")}`,
    VIEW_W / 2,
    111,
    "#ffd838",
    7.8,
    "center",
    true,
    scale,
  );
  drawText(
    hdCtx,
    `累计金币  ×${game.totalCoins}`,
    VIEW_W / 2,
    126,
    "#86ea58",
    7.8,
    "center",
    true,
    scale,
  );

  drawText(hdCtx, "按空格 / 点击返回标题", VIEW_W / 2, 232, "#fffaf0", 7, "center", true, scale);
}

export function drawWinScreen(ctx, game) {
  drawWinPixels(ctx, game);
  drawWinText(ctx, game, 1);
}

// ==================== STAGE CLEAR BANNER ====================

export function drawClearBannerText(hdCtx, game, scale = 1) {
  if (game.mode !== "clear") return;
  const label = game.level.isCastle ? "要塞突破!" : "STAGE CLEAR!";
  drawText(hdCtx, label, VIEW_W / 2, 64, "#ffd838", 13, "center", true, scale);
  if (game.clearBonusText) {
    drawText(hdCtx, game.clearBonusText, VIEW_W / 2, 82, "#fffaf0", 8, "center", true, scale);
  }
}

export function drawClearBanner(ctx, game) {
  drawClearBannerText(ctx, game, 1);
}
