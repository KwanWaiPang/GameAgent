/**
 * Redcap (红帽阿砖) core game engine.
 * Fixed-timestep 60Hz simulation, SMB-crafted kinematics, 8 distinct worlds,
 * checkpoints, firebars, castle bosses, fireworks, keyboard + touch support,
 * and a two-pass DPR-aware pixel-perfect + HD UI rendering pipeline.
 */

import { buildAtlas } from "./sprites.js";
import { STAGES, parseLevel } from "./levels.js";
import { audio } from "./audio.js";
import { computeCanvasMetrics } from "./fit.js";
import {
  TILE,
  VIEW_W,
  VIEW_H,
  STEP,
  PHYS,
  PLAYER_W,
  SMALL_H,
  BIG_H,
  ICY,
  HAZARD,
  WATER,
  QITEM,
  aabb,
  isSolidTile,
  isOneWayTile,
  computeJumpVelocity,
  updateCrouchState,
  moveBody,
} from "./physics.js";
import { ParticleSystem } from "./particles.js";
import {
  drawText,
  drawSkyAndParallax,
  drawHUDPixels,
  drawHUDText,
  drawTitlePixels,
  drawTitleText,
  drawIntroPixels,
  drawIntroText,
  drawPausePixels,
  drawPauseText,
  drawGameOverPixels,
  drawGameOverText,
  drawWinPixels,
  drawWinText,
  drawClearBannerText,
} from "./ui.js";

const STOMP_PTS = [100, 200, 400, 800, 1000, 2000, 4000, 8000];
const BEST_KEY = "redcap_best_score_v1";

function loadBestScore() {
  try {
    const v = parseInt(localStorage.getItem(BEST_KEY) || "0", 10);
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
}

function saveBestScore(score) {
  try {
    localStorage.setItem(BEST_KEY, String(score));
  } catch {
    /* ignore storage errors */
  }
}

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.atlas = buildAtlas();
    this.particles = new ParticleSystem();

    // Logical 256x240 pure pixel-art world buffer
    this.off = document.createElement("canvas");
    this.off.width = VIEW_W;
    this.off.height = VIEW_H;
    this.octx = this.off.getContext("2d");
    this.octx.imageSmoothingEnabled = false;
    this.ctx.imageSmoothingEnabled = false;

    // Input state (keyboard + external virtual gamepad)
    this.keys = new Set();
    this.tap = new Set();
    this.padHeld = new Set();

    // Progression & UI state
    this.mode = "title";
    this.lives = 3;
    this.coins = 0;
    this.totalCoins = 0;
    this.score = 0;
    this.bestScore = loadBestScore();
    this.stageIndex = 0;
    this.selectedStage = 0;
    this.menuIndex = 0;
    this.pauseIndex = 0;
    this.endIndex = 0;
    this.power = "small";
    this.checkpoint = null;

    // Runtime world state
    this.t = 0;
    this.camX = 0;
    this.viewCamX = 0;
    this.ents = [];
    this.fireballs = [];
    this.bossFire = [];
    this.bumps = [];
    this.level = null;
    this.player = null;
    this.timeLeft = 400;
    this.invuln = 0;
    this.star = 0;
    this.growT = 0;
    this.shrinkT = 0;
    this.throwT = 0;
    this.clearT = 0;
    this.deadT = 0;
    this.introT = 0;
    this.paused = false;
    this.hurry = false;
    this.stompCombo = 0;
    this.clearPhase = "";
    this.clearBonusText = "";
    this.fireworksLeft = 0;
    this.fireworkCool = 0;
    this.collapseX = 0;
    this.collapseCool = 0;
    this.acc = 0;
    this.metrics = null;

    this.fit();
    this.bindViewportObservers();
    window.__REDCAP__ = this;
    this.bindInput();

    this._loop = this.loop.bind(this);
    this.last = performance.now();
    requestAnimationFrame(this._loop);
  }

  /** Observe window resize, container resize, fullscreen, orientation, and monitor DPR changes. */
  bindViewportObservers() {
    const onResize = () => this.fit();
    window.addEventListener("resize", onResize);
    window.addEventListener("orientationchange", onResize);
    document.addEventListener?.("fullscreenchange", onResize);

    if (typeof ResizeObserver === "function" && this.canvas.parentElement) {
      this._ro = new ResizeObserver(() => this.fit());
      this._ro.observe(this.canvas.parentElement);
    }

    const watchDpr = () => {
      if (typeof window.matchMedia !== "function") return;
      const dpr = window.devicePixelRatio || 1;
      const mql = window.matchMedia(`(resolution: ${dpr}dppx)`);
      const handler = () => {
        mql.removeEventListener?.("change", handler);
        this.fit();
        watchDpr();
      };
      mql.addEventListener?.("change", handler);
    };
    watchDpr();
  }

  /** External virtual gamepad API (used by app.js touch controls). */
  setVirtualButton(action, isDown) {
    const map = {
      left: "ArrowLeft",
      right: "ArrowRight",
      down: "ArrowDown",
      jump: "Space",
      run: "ShiftLeft",
      pause: "KeyP",
    };
    const code = map[action];
    if (!code) return;
    audio.resume();
    if (isDown) {
      if (!this.padHeld.has(code)) this.tap.add(code);
      this.padHeld.add(code);
    } else {
      this.padHeld.delete(code);
    }
  }

  audioStateLabel() {
    if (audio.muted) return "静音";
    return audio.musicOn ? "全开" : "仅音效";
  }

  cycleAudioMode() {
    audio.resume();
    if (!audio.muted && audio.musicOn) {
      audio.toggleMusic(); // SFX only
    } else if (!audio.muted && !audio.musicOn) {
      audio.toggleMute(); // Muted
    } else {
      audio.toggleMute(); // Unmute
      if (!audio.musicOn) audio.toggleMusic(); // Full on
    }
    audio.sfx("menuMove");
    this.onAudioStateChange?.();
  }

  togglePause() {
    if (this.mode === "play") {
      this.paused = !this.paused;
      this.pauseIndex = 0;
      audio.sfx("pause");
    }
  }

  bindInput() {
    const down = (code) => {
      if (!this.keys.has(code)) this.tap.add(code);
      this.keys.add(code);
    };
    const up = (code) => this.keys.delete(code);

    window.addEventListener("keydown", (e) => {
      if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"].includes(e.code)) {
        e.preventDefault();
      }
      audio.resume();
      down(e.code);
    });
    window.addEventListener("keyup", (e) => up(e.code));
    window.addEventListener("blur", () => {
      this.keys.clear();
      this.padHeld.clear();
    });

    // Click / tap directly on canvas menus (title, pause, game over, win, intro)
    this.canvas.addEventListener("pointerdown", (e) => {
      audio.resume();
      const r = this.canvas.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const vx = ((e.clientX - r.left) / r.width) * VIEW_W;
      const vy = ((e.clientY - r.top) / r.height) * VIEW_H;

      if (this.mode === "title") {
        if (vx >= 36 && vx <= 220 && vy >= 80 && vy <= 146) {
          const row = Math.min(2, Math.max(0, Math.floor((vy - 84) / 19)));
          this.menuIndex = row;
          if (row === 1) {
            if (vx < 105) this.tap.add("ArrowLeft");
            else if (vx > 165) this.tap.add("ArrowRight");
            else this.tap.add("Enter");
          } else {
            this.tap.add("Enter");
          }
        } else {
          this.tap.add("Enter");
        }
      } else if (this.mode === "intro") {
        this.tap.add("Space");
      } else if (this.paused) {
        if (vx >= 50 && vx <= 206 && vy >= 84 && vy <= 172) {
          const row = Math.min(3, Math.max(0, Math.floor((vy - 86) / 18)));
          this.pauseIndex = row;
          this.tap.add("Enter");
        }
      } else if (this.mode === "over") {
        if (vy >= 148 && vy <= 192) {
          this.endIndex = vy < 171 ? 0 : 1;
        }
        this.tap.add("Enter");
      } else if (this.mode === "win") {
        this.tap.add("Enter");
      }
    });
  }

  held(a, b) {
    return this.keys.has(a) || this.padHeld.has(a) || (b && (this.keys.has(b) || this.padHeld.has(b)));
  }

  pressed(code) {
    return this.tap.has(code);
  }

  fit() {
    const p = this.canvas.parentElement;
    const dpr = window.devicePixelRatio || 1;
    let availCssW = 0;
    let availCssH = 0;

    if (p && p.clientWidth > 0 && p.clientHeight > 0) {
      const cs = typeof getComputedStyle === "function" ? getComputedStyle(p) : {};
      const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
      const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
      availCssW = Math.max(120, p.clientWidth - padX);
      availCssH = Math.max(120, p.clientHeight - padY);
    } else {
      // Fallback for headless tests or pre-layout initialization
      const topbar = document.querySelector?.(".topbar");
      const pad = document.querySelector?.(".touch-controls");
      const help = document.querySelector?.(".redcap-help");
      const padH = pad && getComputedStyle(pad).display !== "none" ? (pad.offsetHeight || 0) + 10 : 0;
      const helpH = help && getComputedStyle(help).display !== "none" ? (help.offsetHeight || 0) + 8 : 0;
      const chrome = (topbar?.offsetHeight || 0) + padH + helpH + 36;
      availCssW = Math.max(160, p?.clientWidth || window.innerWidth || 960);
      availCssH = Math.max(160, (window.innerHeight || 800) - chrome);
    }

    const m = computeCanvasMetrics(availCssW, availCssH, dpr, VIEW_W, VIEW_H, 12);
    const resized = this.canvas.width !== m.backingW || this.canvas.height !== m.backingH;
    if (resized) {
      this.canvas.width = m.backingW;
      this.canvas.height = m.backingH;
    }
    this.canvas.style.width = `${m.displayW}px`;
    this.canvas.style.height = `${m.displayH}px`;
    this.scale = m.renderScale;
    this.metrics = m;
    this.octx.imageSmoothingEnabled = false;
    this.ctx.imageSmoothingEnabled = false;

    // Setting canvas.width/height clears the backing bitmap; immediately repaint so resizes never flash blank
    if (resized && (this.level || this.mode === "title" || this.mode === "over")) {
      this.draw();
    }
  }

  startStage(i = this.stageIndex, keepPower = false, resetCheckpoint = true) {
    this.stageIndex = Math.max(0, Math.min(STAGES.length - 1, i));
    const raw = STAGES[this.stageIndex];
    this.level = parseLevel(raw);
    if (resetCheckpoint) this.checkpoint = null;

    audio.setTheme(this.level.theme.music);
    audio.setOverride(null);
    audio.setHurry(false);

    this.timeLeft = raw.time;
    this.ents = this.level.entities.map((e) => this.spawn(e));
    this.fireballs = [];
    this.bossFire = [];
    this.bumps = [];
    this.particles.clear();
    this.particles.initAmbient(this.level.theme.key);

    const pw = keepPower ? this.player?.power || this.power : "small";
    this.power = pw;

    // Spawn at checkpoint if active on this stage
    const sp = this.checkpoint ? { x: this.checkpoint.x, y: this.checkpoint.y } : this.level.spawn;
    if (this.checkpoint) {
      const cp = this.ents.find((e) => e.type === "checkpoint");
      if (cp) cp.activated = true;
    }
    this.player = this.makePlayer(sp.x, sp.y, pw);
    this.camX = Math.max(0, Math.min(sp.x - 64, Math.max(0, this.level.w * TILE - VIEW_W)));
    this.viewCamX = Math.round(this.camX);

    this.invuln = 0;
    this.star = 0;
    this.growT = 0;
    this.shrinkT = 0;
    this.throwT = 0;
    this.clearT = 0;
    this.deadT = 0;
    this.introT = 1.9;
    this.mode = "intro";
    this.paused = false;
    this.hurry = false;
    this.stompCombo = 0;
    this.clearPhase = "";
    this.clearBonusText = "";
    this.fireworksLeft = 0;
    this.fireworkCool = 0;
  }

  spawn(e) {
    const base = { ...e, vx: 0, vy: 0, dead: false, t: 0, face: -1, onGround: false };
    if (e.type === "walker" || e.type === "spiny" || e.type === "turtle") {
      base.w = 14;
      base.h = 14;
      base.vx = -0.58;
      base.y += 2;
    }
    if (e.type === "turtle") {
      base.shell = false;
      base.spin = 0;
      base.wakeT = 0;
      base.shellCombo = 0;
      base.kickGrace = 0;
    }
    if (e.type === "flyer") {
      base.w = 14;
      base.h = 14;
      base.baseY = e.y;
      base.vx = -0.45;
    }
    if (e.type === "piranha") {
      base.w = 14;
      base.h = 22;
      base.phase = Math.random() * 2;
      base.pipeX = e.pipeX ?? Math.floor(e.x / TILE);
      base.pipeY = e.pipeY ?? Math.floor(e.y / TILE) + 1;
    }
    if (e.type === "fish") {
      base.w = 14;
      base.h = 10;
      base.vx = -0.42;
      base.baseY = e.y;
    }
    if (e.type === "podoboo") {
      base.w = 12;
      base.h = 12;
      base.homeY = (this.level?.h ? this.level.h - 1 : 14) * TILE + 8;
      base.y = base.homeY;
      base.vy = 0;
      base.waitT = 0.6 + Math.random() * 1.1;
    }
    if (e.type === "cannon") {
      base.w = 16;
      base.h = 16;
      base.cool = 1.4;
    }
    if (e.type === "cannonball") {
      base.w = 12;
      base.h = 10;
    }
    if (e.type === "firebar") {
      base.w = 16;
      base.h = 16;
      base.angle = Math.random() * Math.PI * 2;
      base.orbs = e.orbs || 4;
      base.speed = e.speed || 1.5;
    }
    if (e.type === "boss") {
      base.w = 22;
      base.h = 22;
      base.y -= 6;
      base.homeX = e.x;
      base.minX = e.x - 96;
      base.maxX = e.x + 28;
      base.vx = -0.55;
      base.jumpCool = 1.8;
      base.fireCool = 1.5;
      base.roarT = 0;
      base.hurtT = 0;
      base.active = false;
      base.falling = false;
    }
    if (e.type === "checkpoint") {
      base.w = 14;
      base.h = 24;
      base.y -= 8;
      base.activated = false;
    }
    if (e.type === "coin") {
      base.w = 10;
      base.h = 12;
      base.x += 3;
      base.y += 2;
    }
    if (e.type === "flag") {
      base.w = 10;
      base.h = 128;
      base.clothY = e.y + 6;
    }
    if (e.type === "axe") {
      base.w = 14;
      base.h = 14;
      base.x += 1;
      base.y += 2;
    }
    if (e.type === "platform") {
      base.w = 48;
      base.h = 8;
      base.axis = e.axis || "x";
      if (base.axis === "y") {
        base.vy = 0.55;
        base.minY = Math.max(48, e.y - 44);
        base.maxY = Math.min(200, e.y + 44);
      } else {
        base.vx = 0.65;
        base.minX = e.x - 36;
        base.maxX = e.x + 44;
      }
    }
    if (e.type === "spring") {
      base.w = 14;
      base.h = 14;
      base.x += 1;
      base.y += 2;
      base.animT = 0;
    }
    if (e.type === "mushroom" || e.type === "oneup" || e.type === "star" || e.type === "flower") {
      base.w = 14;
      base.h = 14;
      base.x += 1;
      base.targetVx = e.type === "flower" ? 0 : e.type === "star" ? 1.15 : 0.85;
      base.vx = 0;
      base.emerge = 0.48;
    }
    return base;
  }

  makePlayer(x, y, power) {
    const big = power !== "small";
    return {
      x,
      y: y + (16 - (big ? BIG_H : SMALL_H)),
      vx: 0,
      vy: 0,
      w: PLAYER_W,
      h: big ? BIG_H : SMALL_H,
      power,
      face: 1,
      onGround: false,
      duck: false,
      skid: false,
      walk: 0,
      coyote: 0,
      buffer: 0,
      swimT: 0,
      dead: false,
      sliding: false,
    };
  }

  addScore(n, x, y, color = "#fffaf0") {
    this.score += n;
    if (this.score > this.bestScore) {
      this.bestScore = this.score;
      saveBestScore(this.bestScore);
    }
    if (x != null) this.particles.scoreText(x, y, n, color);
  }

  addCoin(n = 1) {
    this.coins += n;
    this.totalCoins += n;
    audio.sfx("coin");
    this.addScore(200);
    while (this.coins >= 100) {
      this.coins -= 100;
      this.lives += 1;
      audio.sfx("oneup");
      this.particles.scoreText(this.player.x, this.player.y - 10, "1UP", "#86ea58");
      this.particles.sparkleBurst(this.player.x + 6, this.player.y, 10, ["#86ea58", "#fffaf0", "#ffd838"]);
    }
  }

  tile(tx, ty) {
    const g = this.level.grid;
    if (ty < 0) return ".";
    if (ty >= g.length) return ".";
    if (tx < 0 || tx >= g[0].length) return "#";
    return g[ty][tx];
  }

  setTile(tx, ty, ch) {
    if (this.level.grid[ty] && this.level.grid[ty][tx] !== undefined) {
      this.level.grid[ty][tx] = ch;
    }
  }

  bump(tx, ty, who, fromShell = false) {
    if (!fromShell && who !== this.player) return;
    const ch = this.tile(tx, ty);
    this.bumps.push({ tx, ty, t: 0.13 });

    // Multi-coin brick
    if (ch === "M") {
      const key = `${tx},${ty}`;
      const left = (this.level.multiCoins.get(key) || 1) - 1;
      this.addCoin();
      this.particles.coinPop(tx * TILE, ty * TILE);
      if (left <= 0) {
        this.level.multiCoins.delete(key);
        this.setTile(tx, ty, "u");
      } else {
        this.level.multiCoins.set(key, left);
      }
      this.bumpEnemyAbove(tx, ty);
      return;
    }

    // Breakable brick
    if (ch === "=") {
      if (fromShell || this.player.power !== "small") {
        this.setTile(tx, ty, this.level.waterFill ? "~" : ".");
        audio.sfx("break");
        this.particles.shake(2.2, 0.12);
        this.addScore(50, tx * TILE, ty * TILE);
        const debrisTheme =
          this.level.theme.key === "ice" ? "ice" : this.level.theme.castleBg ? "castle" : "brick";
        this.particles.brickDebris(tx * TILE, ty * TILE, debrisTheme);
      } else {
        audio.sfx("bump");
      }
      this.bumpEnemyAbove(tx, ty);
      return;
    }

    // Question / Power-up / Hidden blocks
    if (QITEM[ch]) {
      let item = QITEM[ch];
      if (item === "powerup") {
        item = this.player.power === "small" ? "mushroom" : "flower";
      }
      this.setTile(tx, ty, "u");
      if (item === "coin") {
        this.addCoin();
        this.particles.coinPop(tx * TILE, ty * TILE);
      } else {
        audio.sfx("powerAppear");
        const spawned = this.spawn({ type: item, x: tx * TILE, y: ty * TILE });
        this.ents.push(spawned);
      }
      this.bumpEnemyAbove(tx, ty);
      return;
    }

    audio.sfx("bump");
  }

  bumpEnemyAbove(tx, ty) {
    const box = { x: tx * TILE - 2, y: (ty - 1) * TILE - 4, w: 20, h: 20 };
    for (const e of this.ents) {
      if (e.dead) continue;
      if (["walker", "turtle", "spiny"].includes(e.type) && aabb(e, box)) {
        e.dead = true;
        this.addScore(200, e.x, e.y);
        audio.sfx("kick");
        this.particles.stompRing(e.x + e.w / 2, e.y + e.h / 2);
      } else if (["mushroom", "oneup", "star"].includes(e.type) && e.emerge <= 0 && aabb(e, box)) {
        e.vy = -3.2;
        e.vx *= -1;
      }
    }
  }

  inWater(body) {
    const tx = Math.floor((body.x + body.w / 2) / TILE);
    const ty = Math.floor((body.y + body.h / 2) / TILE);
    return WATER.has(this.tile(tx, ty));
  }

  hurt() {
    if (this.invuln > 0 || this.star > 0 || this.player.dead) return;
    if (this.player.power !== "small") {
      const wasBig = this.player.power !== "small";
      this.player.power = this.player.power === "fire" ? "big" : "small";
      if (this.player.power === "small" && wasBig) {
        this.player.y += this.player.h - SMALL_H;
        this.player.h = SMALL_H;
        this.player.duck = false;
      }
      this.power = this.player.power;
      this.invuln = 2.0;
      this.shrinkT = 0.45;
      this.particles.shake(2.5, 0.16);
      this.particles.freeze(0.05);
      audio.sfx("powerDown");
      return;
    }
    this.killPlayer();
  }

  killPlayer() {
    if (this.player.dead) return;
    this.player.dead = true;
    this.player.vy = -4.6;
    this.player.vx = 0;
    this.deadT = 2.1;
    this.mode = "dead";
    audio.setOverride(null);
    audio.sfx("die");
    this.particles.shake(3, 0.22);
  }

  stomp(e, holdJump) {
    this.player.vy = holdJump ? -PHYS.stompBounceHigh : -PHYS.stompBounce;
    this.stompCombo += 1;
    audio.sfx("stomp", this.stompCombo);
    this.particles.stompRing(e.x + e.w / 2, e.y + 4);
    this.particles.freeze(0.028);

    const n = STOMP_PTS[Math.min(this.stompCombo - 1, STOMP_PTS.length - 1)];
    if (this.stompCombo >= 8) {
      this.lives += 1;
      audio.sfx("oneup");
      this.particles.scoreText(e.x, e.y - 4, "1UP", "#86ea58");
    } else {
      this.addScore(n, e.x, e.y - 4, this.stompCombo >= 3 ? "#ffd838" : "#fffaf0");
    }

    if (e.type === "turtle" && !e.shell) {
      e.shell = true;
      e.y += 4;
      e.h = 10;
      e.vx = 0;
      e.spin = 0;
      e.wakeT = 6.0;
      return;
    }
    if (e.type === "turtle" && e.shell) {
      if (e.spin !== 0) {
        e.spin = 0;
        e.vx = 0;
        e.wakeT = 6.0;
      } else {
        e.spin = (this.player.x + this.player.w / 2 < e.x + e.w / 2 ? 1 : -1) * 4.1;
        e.vx = e.spin;
        e.shellCombo = 0;
        e.kickGrace = 0.2;
        audio.sfx("kick");
      }
      return;
    }
    e.dead = true;
    e.squash = 0.35;
  }

  loop(now) {
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.acc += dt;
    let n = 0;
    while (this.acc >= STEP && n < 5) {
      this.update(STEP);
      this.acc -= STEP;
      n++;
    }
    this.draw();
    this.tap.clear();
    requestAnimationFrame(this._loop);
  }

  update(dt) {
    const playMusic = this.mode === "play" && !this.paused;
    audio.tick(dt, playMusic);

    if (this.pressed("KeyM")) {
      this.cycleAudioMode();
    }

    if (this.pressed("KeyP") || this.pressed("Escape")) {
      this.togglePause();
    }

    // ---- TITLE MENU ----
    if (this.mode === "title") {
      this.t += dt;
      if (this.pressed("ArrowUp") || this.pressed("KeyW")) {
        this.menuIndex = (this.menuIndex + 2) % 3;
        audio.sfx("menuMove");
      }
      if (this.pressed("ArrowDown") || this.pressed("KeyS")) {
        this.menuIndex = (this.menuIndex + 1) % 3;
        audio.sfx("menuMove");
      }
      if (this.menuIndex === 1) {
        if (this.pressed("ArrowLeft") || this.pressed("KeyA")) {
          this.selectedStage = (this.selectedStage + STAGES.length - 1) % STAGES.length;
          audio.sfx("menuMove");
        }
        if (this.pressed("ArrowRight") || this.pressed("KeyD")) {
          this.selectedStage = (this.selectedStage + 1) % STAGES.length;
          audio.sfx("menuMove");
        }
      }
      if (this.pressed("Space") || this.pressed("Enter") || this.pressed("KeyZ")) {
        audio.resume();
        if (this.menuIndex === 2) {
          this.cycleAudioMode();
        } else {
          audio.sfx("menuSelect");
          this.lives = 3;
          this.coins = 0;
          this.totalCoins = 0;
          this.score = 0;
          this.power = "small";
          this.startStage(this.menuIndex === 1 ? this.selectedStage : 0, false, true);
        }
      }
      return;
    }

    // ---- PAUSE MENU ----
    if (this.paused) {
      if (this.pressed("ArrowUp") || this.pressed("KeyW")) {
        this.pauseIndex = (this.pauseIndex + 3) % 4;
        audio.sfx("menuMove");
      }
      if (this.pressed("ArrowDown") || this.pressed("KeyS")) {
        this.pauseIndex = (this.pauseIndex + 1) % 4;
        audio.sfx("menuMove");
      }
      if (this.pressed("Space") || this.pressed("Enter") || this.pressed("KeyZ")) {
        if (this.pauseIndex === 0) {
          this.paused = false;
          audio.sfx("pause");
        } else if (this.pauseIndex === 1) {
          audio.sfx("menuSelect");
          this.startStage(this.stageIndex, false, true);
        } else if (this.pauseIndex === 2) {
          this.cycleAudioMode();
        } else {
          audio.sfx("menuSelect");
          this.paused = false;
          this.mode = "title";
        }
      }
      return;
    }

    // ---- GAME OVER / WIN ----
    if (this.mode === "over") {
      if (this.pressed("ArrowUp") || this.pressed("KeyW") || this.pressed("ArrowDown") || this.pressed("KeyS")) {
        this.endIndex = 1 - this.endIndex;
        audio.sfx("menuMove");
      }
      if (this.pressed("Space") || this.pressed("Enter") || this.pressed("KeyZ")) {
        audio.sfx("menuSelect");
        if (this.endIndex === 0) {
          this.lives = 3;
          this.score = 0;
          this.coins = 0;
          this.power = "small";
          this.startStage(this.stageIndex, false, true);
        } else {
          this.mode = "title";
        }
      }
      return;
    }

    if (this.mode === "win") {
      this.t += dt;
      this.particles.update(dt, 0);
      this.fireworkCool -= dt;
      if (this.fireworkCool <= 0) {
        this.fireworkCool = 0.65;
        this.particles.firework(36 + Math.random() * 184, 34 + Math.random() * 75);
        audio.sfx("firework");
      }
      if (this.pressed("Space") || this.pressed("Enter") || this.pressed("KeyZ")) {
        audio.sfx("menuSelect");
        this.mode = "title";
      }
      return;
    }

    // ---- STAGE INTRO ----
    if (this.mode === "intro") {
      this.introT -= dt;
      if (
        this.introT <= 0 ||
        (this.introT < 1.3 && (this.pressed("Space") || this.pressed("Enter") || this.pressed("KeyZ")))
      ) {
        this.mode = "play";
        this.invuln = Math.max(this.invuln, 1.4);
      }
      return;
    }

    // ---- PLAYER DEATH ----
    if (this.mode === "dead") {
      this.player.vy += 12 * dt;
      this.player.y += this.player.vy * 60 * dt;
      this.particles.update(dt, 0);
      this.deadT -= dt;
      if (this.deadT <= 0) {
        this.lives -= 1;
        this.power = "small";
        if (this.lives <= 0) {
          this.mode = "over";
          this.endIndex = 0;
          audio.sfx("gameOver");
        } else {
          this.startStage(this.stageIndex, false, false);
        }
      }
      return;
    }

    // ---- STAGE CLEAR / CASTLE COLLAPSE ----
    if (this.mode === "clear") {
      this.t += dt;
      this.particles.update(dt, 0);
      this.updateClear(dt);
      return;
    }

    // ---- HITSTOP FREEZE ----
    if (this.particles.hitstop > 0) {
      this.particles.update(dt, 0);
      return;
    }

    // ---- ACTIVE PLAY ----
    this.t += dt;
    this.timeLeft -= dt * 2.2;
    if (!this.hurry && this.timeLeft <= 100) {
      this.hurry = true;
      audio.setHurry(true);
      audio.sfx("hurry");
    }
    if (this.timeLeft <= 0) {
      this.timeLeft = 0;
      this.killPlayer();
      return;
    }

    if (this.invuln > 0) this.invuln -= dt;
    if (this.star > 0) {
      this.star -= dt;
      if (Math.floor(this.t * 24) % 2 === 0) {
        this.particles.sparkleBurst(this.player.x + 6, this.player.y + this.player.h / 2, 1);
      }
      if (this.star <= 0) {
        this.star = 0;
        const bossActive = this.ents.some((e) => e.type === "boss" && !e.dead && e.active);
        audio.setOverride(bossActive ? "boss" : null);
      }
    }
    if (this.growT > 0) this.growT -= dt;
    if (this.shrinkT > 0) this.shrinkT -= dt;
    if (this.throwT > 0) this.throwT -= dt;

    for (const b of this.bumps) b.t -= dt;
    this.bumps = this.bumps.filter((b) => b.t > 0);

    const prevCamX = this.camX;
    const groundedBefore = this.player.onGround;
    this.updatePlayer(dt);
    if (this.player.onGround && groundedBefore) this.stompCombo = 0;

    this.updateEnts(dt);
    this.updateFire(dt);

    // Classic Mario forward camera with gentle lookahead
    const look = this.player.face > 0 ? 92 : 108;
    const follow = this.player.x - look;
    if (follow > this.camX) {
      this.camX = Math.min(follow, Math.max(0, this.level.w * TILE - VIEW_W));
    }
    // Keep player inside left screen boundary (classic SMB)
    if (this.player.x < this.camX) {
      this.player.x = this.camX;
      if (this.player.vx < 0) this.player.vx = 0;
    }

    this.particles.update(dt, this.camX - prevCamX);
  }

  updateClear(dt) {
    const p = this.player;
    this.clearT -= dt;

    if (this.clearPhase === "collapse") {
      this.collapseCool -= dt;
      if (this.collapseCool <= 0) {
        this.collapseCool = 0.085;
        let found = false;
        for (let tx = this.collapseX; tx >= 0; tx--) {
          if (this.tile(tx, 10) === "b") {
            this.setTile(tx, 10, ".");
            this.collapseX = tx - 1;
            this.particles.brickDebris(tx * TILE, 10 * TILE, "castle");
            this.particles.shake(2.4, 0.12);
            audio.sfx("bridge");
            found = true;
            break;
          }
        }
        if (!found) {
          const boss = this.ents.find((e) => e.type === "boss" && !e.dead);
          if (boss) {
            boss.falling = true;
            audio.sfx("bossDefeat");
            this.addScore(5000, boss.x, boss.y, "#ffd838");
            this.particles.shake(4, 0.35);
          }
          this.clearPhase = "walk";
          audio.sfx("stageClear");
        }
      }
      const boss = this.ents.find((e) => e.type === "boss" && !e.dead);
      if (boss && boss.falling) {
        boss.vy += 0.25;
        boss.y += boss.vy;
        if (boss.y > this.level.h * TILE + 24) boss.dead = true;
      }
      return;
    }

    if (this.clearPhase === "slide") {
      p.sliding = true;
      const baseTop = (this.level.h - 3) * TILE;
      if (p.y + p.h < baseTop) {
        p.y = Math.min(baseTop - p.h, p.y + 2.3);
        p.vy = 0;
        const flag = this.ents.find((e) => e.type === "flag");
        if (flag) flag.clothY = Math.min(baseTop - 16, p.y + 4);
      } else {
        p.sliding = false;
        p.x += 14;
        p.y = (this.level.h - 2) * TILE - p.h;
        this.clearPhase = "walk";
        audio.sfx("stageClear");
      }
      return;
    }

    const boss = this.ents.find((e) => e.type === "boss" && !e.dead);
    if (boss && boss.falling) {
      boss.vy += 0.25;
      boss.y += boss.vy;
      if (boss.y > this.level.h * TILE + 24) boss.dead = true;
    }

    const doorX = this.level.isCastle ? (this.level.w - 4) * TILE : (this.level.w - 7) * TILE;
    if (p.x < doorX) {
      p.x += 1.25;
      p.face = 1;
      p.walk += 0.22;
      p.onGround = true;
    } else {
      p.vx = 0;
    }

    if (this.timeLeft > 0) {
      const drain = Math.min(this.timeLeft, 3.2);
      this.timeLeft -= drain;
      this.addScore(Math.ceil(drain) * 50);
      if (Math.floor(this.t * 25) % 2 === 0) audio.sfx("tick");
    } else if (this.fireworksLeft > 0) {
      this.fireworkCool -= dt;
      if (this.fireworkCool <= 0) {
        this.fireworksLeft -= 1;
        this.fireworkCool = 0.42;
        this.particles.firework(this.camX + 48 + Math.random() * 160, 44 + Math.random() * 68);
        this.addScore(500);
        audio.sfx("firework");
      }
    } else if (this.clearT <= 0) {
      if (this.stageIndex >= STAGES.length - 1) {
        this.mode = "win";
        this.fireworkCool = 0.2;
      } else {
        this.startStage(this.stageIndex + 1, true, true);
      }
    }
  }

  updatePlayer(dt) {
    const p = this.player;
    if (this.growT > 0 || this.shrinkT > 0.25) {
      p.vx = 0;
      p.vy = 0;
      return;
    }

    const left = this.held("ArrowLeft", "KeyA");
    const right = this.held("ArrowRight", "KeyD");
    const down = this.held("ArrowDown", "KeyS");
    const jumpHeld = this.held("Space", "KeyZ") || this.held("KeyK", "ArrowUp");
    const jumpTapped =
      this.pressed("Space") || this.pressed("KeyZ") || this.pressed("KeyK") || this.pressed("ArrowUp");
    const runHeld = this.held("ShiftLeft", "KeyX") || this.held("KeyJ");
    const fireTapped = this.pressed("KeyX") || this.pressed("KeyJ") || this.pressed("ShiftLeft");

    const wet = this.inWater(p);
    const tileAt = (tx, ty) => this.tile(tx, ty);

    updateCrouchState(p, down && !wet, tileAt);

    if (p.onGround) p.coyote = PHYS.coyoteTime;
    else p.coyote = Math.max(0, p.coyote - dt);

    if (jumpTapped) p.buffer = PHYS.jumpBuffer;
    else p.buffer = Math.max(0, p.buffer - dt);

    const footTx = Math.floor((p.x + p.w / 2) / TILE);
    const footTy = Math.floor((p.y + p.h + 1) / TILE);
    const ice = !wet && ICY.has(this.tile(footTx, footTy));

    const maxSpd = wet ? (runHeld ? PHYS.maxSwimRun : PHYS.maxSwim) : runHeld ? PHYS.maxRun : PHYS.maxWalk;
    let acc = runHeld ? PHYS.runAcc : PHYS.walkAcc;
    if (ice && p.onGround) acc *= PHYS.iceAccMul;
    if (!p.onGround) acc *= PHYS.airAccMul;
    const decel = ice ? PHYS.iceDecel : PHYS.decel;
    const skidDecel = ice ? PHYS.iceSkid : PHYS.skid;

    p.skid = false;
    if (!p.duck || !p.onGround) {
      if (left && !right) {
        if (p.vx > 0.45 && p.onGround) {
          p.skid = true;
          p.vx -= skidDecel;
        } else {
          const reverseBoost = !p.onGround && p.vx > 0 ? PHYS.airReverseMul : 1;
          p.vx -= acc * reverseBoost;
        }
        p.face = -1;
      } else if (right && !left) {
        if (p.vx < -0.45 && p.onGround) {
          p.skid = true;
          p.vx += skidDecel;
        } else {
          const reverseBoost = !p.onGround && p.vx < 0 ? PHYS.airReverseMul : 1;
          p.vx += acc * reverseBoost;
        }
        p.face = 1;
      } else if (p.onGround) {
        if (p.vx > 0) p.vx = Math.max(0, p.vx - decel);
        if (p.vx < 0) p.vx = Math.min(0, p.vx + decel);
      } else if (wet) {
        p.vx *= 0.96;
      }
    } else if (p.onGround) {
      const duckDecel = ice ? PHYS.iceDecel * 0.85 : decel * 0.85;
      if (p.vx > 0) p.vx = Math.max(0, p.vx - duckDecel);
      if (p.vx < 0) p.vx = Math.min(0, p.vx + duckDecel);
    }

    p.vx = Math.max(-maxSpd, Math.min(maxSpd, p.vx));
    if (Math.abs(p.vx) > 0.16 && p.onGround && !p.duck) {
      p.walk += 0.12 + Math.abs(p.vx) * 0.095;
    }

    if (wet) {
      if (p.swimT > 0) p.swimT -= dt;
      if (jumpTapped) {
        const nearSurface = !WATER.has(this.tile(footTx, Math.floor((p.y - 4) / TILE)));
        p.vy = nearSurface ? -PHYS.swimSurfaceHop : -PHYS.swimStroke;
        p.onGround = false;
        p.coyote = 0;
        p.buffer = 0;
        p.swimT = 0.25;
        audio.sfx("swim");
        this.particles.waterBubble(p.x + p.w / 2, p.y + 4);
      }
      p.vy = Math.min(PHYS.swimMaxFall, p.vy + PHYS.swimGrav);
    } else {
      if (p.buffer > 0 && p.coyote > 0) {
        const absVx = Math.abs(p.vx);
        p.vy = computeJumpVelocity(absVx);
        p.onGround = false;
        p.coyote = 0;
        p.buffer = 0;
        audio.sfx(absVx > 1.85 ? "jumpRun" : "jump");
        this.particles.dust(p.x + p.w / 2, p.y + p.h, 2, 0.55);
      }

      let grav = PHYS.gravFall;
      if (p.vy < 0) {
        if (jumpHeld) {
          grav = Math.abs(p.vy) < 0.72 ? PHYS.gravApex : PHYS.gravHold;
        } else {
          grav = PHYS.gravRelease;
        }
      }
      p.vy = Math.min(PHYS.maxFall, p.vy + grav);
    }

    const wasGround = p.onGround;
    const preVy = p.vy;
    p.onGround = false;
    moveBody(p, p.vx, 0, tileAt);
    moveBody(p, 0, p.vy, tileAt, {
      allowCornerFix: true,
      allowHidden: true,
      onBump: (tx, ty, who) => this.bump(tx, ty, who),
    });

    if (p.onGround && !wasGround && preVy > 1.6) {
      this.particles.dust(p.x + p.w / 2, p.y + p.h, 3, 0.6);
    }
    if (p.skid && p.onGround && Math.floor(this.t * 20) % 2 === 0) {
      this.particles.skidSpark(p.x + p.w / 2, p.y + p.h, -Math.sign(p.vx));
      if (Math.floor(this.t * 20) % 6 === 0) audio.sfx("skid");
    }

    if (p.y > this.level.h * TILE + 12) {
      this.killPlayer();
      return;
    }
    const midTx = Math.floor((p.x + p.w / 2) / TILE);
    const midTy = Math.floor((p.y + p.h / 2) / TILE);
    const lowTy = Math.floor((p.y + p.h - 2) / TILE);
    const feetCh = this.tile(midTx, lowTy);
    const midCh = this.tile(midTx, midTy);
    if (feetCh === "L" || midCh === "L") {
      this.killPlayer();
      return;
    }
    if (HAZARD.has(feetCh) || HAZARD.has(midCh)) {
      this.hurt();
    }

    if (p.power === "fire" && fireTapped && !p.duck) {
      if (this.fireballs.length < 2) {
        audio.sfx("fire");
        this.throwT = 0.14;
        this.fireballs.push({
          x: p.x + (p.face > 0 ? p.w : -6),
          y: p.y + 8,
          vx: p.face * 4.1,
          vy: 1.5,
          w: 7,
          h: 7,
          t: 2.2,
          bounces: 0,
        });
      }
    }
  }

  updateEnts(dt) {
    const p = this.player;
    const tileAt = (tx, ty) => this.tile(tx, ty);
    const jumpHeld = this.held("Space", "KeyZ") || this.held("KeyK", "ArrowUp");

    for (const e of this.ents) {
      if (e.dead && e.squash != null) {
        e.squash -= dt;
        continue;
      }
      if (e.dead) continue;
      e.t += dt;

      const nearView = e.x < this.camX + VIEW_W + 44 && e.x > this.camX - 56;
      if (
        !nearView &&
        ["walker", "spiny", "turtle", "flyer", "fish", "cannon", "podoboo"].includes(e.type) &&
        !(e.type === "turtle" && e.spin)
      ) {
        continue;
      }

      if (
        e.type === "walker" ||
        e.type === "spiny" ||
        (e.type === "turtle" && !e.shell) ||
        (e.type === "turtle" && e.spin)
      ) {
        if (e.type === "turtle" && e.kickGrace > 0) e.kickGrace -= dt;
        if (e.type === "turtle" && e.spin) e.vx = e.spin;

        if (e.type === "turtle" && e.color === "red" && !e.shell && e.onGround) {
          const leadX = e.vx > 0 ? e.x + e.w + 2 : e.x - 2;
          const underCh = this.tile(Math.floor(leadX / TILE), Math.floor((e.y + e.h + 2) / TILE));
          if (!isSolidTile(underCh) && !isOneWayTile(underCh)) {
            e.vx *= -1;
          }
        }

        e.vy = Math.min(PHYS.maxFall, e.vy + PHYS.gravFall);
        const hitX = moveBody(e, e.vx, 0, tileAt);
        if (hitX) {
          if (e.type === "turtle" && e.spin) {
            const bx = hitX === "right" ? Math.floor((e.x + e.w + 1) / TILE) : Math.floor((e.x - 1) / TILE);
            const by = Math.floor((e.y + e.h / 2) / TILE);
            const bch = this.tile(bx, by);
            if (bch === "=" || QITEM[bch]) {
              this.bump(bx, by, e, true);
            }
            audio.sfx("bump");
          }
          e.vx *= -1;
          if (e.type === "turtle" && e.spin) e.spin = e.vx;
        }
        e.onGround = false;
        moveBody(e, 0, e.vy, tileAt);
        if (e.y > this.level.h * TILE + 16) e.dead = true;
      }

      if (e.type === "turtle" && e.shell && !e.spin) {
        if (e.kickGrace > 0) e.kickGrace -= dt;
        e.vy = Math.min(PHYS.maxFall, e.vy + PHYS.gravFall);
        moveBody(e, 0, e.vy, tileAt);
        e.wakeT -= dt;
        if (e.wakeT <= 0) {
          e.shell = false;
          e.y -= 4;
          e.h = 14;
          e.vx = p.x < e.x ? -0.58 : 0.58;
        }
      }

      if (e.type === "flyer") {
        e.x += e.vx;
        e.y = e.baseY + Math.sin(e.t * 3.4) * 14;
        const ahead = Math.floor((e.vx > 0 ? e.x + e.w : e.x) / TILE);
        if (isSolidTile(this.tile(ahead, Math.floor(e.y / TILE)))) e.vx *= -1;
      }

      if (e.type === "fish") {
        e.x += e.vx;
        e.y = e.baseY + Math.sin(e.t * 2.4) * 10;
        const ahead = Math.floor((e.vx > 0 ? e.x + e.w : e.x) / TILE);
        if (isSolidTile(this.tile(ahead, Math.floor((e.y + 4) / TILE)))) e.vx *= -1;
      }

      if (e.type === "piranha") {
        e.phase += dt * 1.45;
        const nearPipe = Math.abs(p.x + p.w / 2 - (e.pipeX * TILE + 16)) < 26;
        const wave = Math.sin(e.phase);
        if (nearPipe && wave < 0.25) {
          e.hidden = true;
          e.y = e.pipeY * TILE;
        } else {
          e.hidden = wave < -0.35;
          const rise = Math.max(0, (wave + 0.35) / 1.35);
          e.y = e.pipeY * TILE - Math.round(rise * 20);
        }
      }

      if (e.type === "podoboo") {
        if (e.waitT > 0) {
          e.waitT -= dt;
          e.y = e.homeY;
          if (e.waitT <= 0) {
            e.vy = -5.1;
            this.particles.fireBurst(e.x + 6, (this.level.h - 1) * TILE);
          }
        } else {
          e.vy += 0.16;
          e.y += e.vy;
          if (Math.floor(e.t * 20) % 3 === 0) {
            this.particles.fireTrail(e.x + 6, e.y + 10, false);
          }
          if (e.y >= e.homeY) {
            e.y = e.homeY;
            e.vy = 0;
            e.waitT = 1.15;
          }
        }
      }

      if (e.type === "cannon") {
        e.cool -= dt;
        const dist = Math.abs(p.x - e.x);
        if (e.cool <= 0 && dist > 26 && dist < 210) {
          e.cool = 2.4;
          const dir = p.x < e.x ? -1 : 1;
          const b = this.spawn({ type: "cannonball", x: e.x + dir * 12, y: e.y + 3 });
          b.vx = dir * 1.95;
          this.ents.push(b);
          this.particles.dust(e.x + (dir > 0 ? 16 : 0), e.y + 8, 3, 0.7);
          audio.sfx("cannon");
        }
      }
      if (e.type === "cannonball") {
        e.x += e.vx;
        if (e.x < this.camX - 40 || e.x > this.camX + VIEW_W + 40) e.dead = true;
      }

      if (e.type === "firebar") {
        e.angle += e.speed * dt;
        const cx = e.x + 8;
        const cy = e.y + 8;
        for (let k = 1; k <= e.orbs; k++) {
          const ox = cx + Math.cos(e.angle) * (k * 9) - 3;
          const oy = cy + Math.sin(e.angle) * (k * 9) - 3;
          if (aabb(p, { x: ox, y: oy, w: 6, h: 6 })) {
            this.hurt();
          }
        }
      }

      if (e.type === "boss") {
        if (!e.active && p.x > e.x - 196) {
          e.active = true;
          if (this.star <= 0) audio.setOverride("boss");
        }
        if (e.active) {
          if (e.hurtT > 0) e.hurtT -= dt;
          if (e.roarT > 0) e.roarT -= dt;
          e.face = p.x < e.x ? -1 : 1;
          e.vy = Math.min(PHYS.maxFall, e.vy + 0.2);

          const spd = e.variant === "lord" ? 0.8 : 0.58;
          if (e.x <= e.minX) e.vx = spd;
          else if (e.x >= e.maxX) e.vx = -spd;
          moveBody(e, e.vx, 0, tileAt);
          e.onGround = false;
          moveBody(e, 0, e.vy, tileAt);

          e.jumpCool -= dt;
          if (e.jumpCool <= 0 && e.onGround) {
            e.vy = e.variant === "lord" ? -4.5 : -3.8;
            e.jumpCool = e.variant === "lord" ? 1.7 : 2.3;
          }

          e.fireCool -= dt;
          if (e.fireCool <= 0) {
            e.roarT = 0.35;
            e.fireCool = e.variant === "lord" ? 1.55 : 2.2;
            audio.sfx("fire");
            this.bossFire.push({
              x: e.x + (e.face < 0 ? -8 : e.w),
              y: e.y + 6,
              vx: e.face * (e.variant === "lord" ? 2.15 : 1.7),
              vy: 0,
              w: 10,
              h: 8,
              t: 3.5,
            });
            if (e.variant === "lord") {
              this.bossFire.push({
                x: e.x + (e.face < 0 ? -8 : e.w),
                y: e.y + 12,
                vx: e.face * 1.9,
                vy: -0.35,
                w: 10,
                h: 8,
                t: 3.5,
              });
            }
          }

          if (aabb(p, e)) {
            if (this.star > 0) {
              this.damageBoss(e, 5);
            } else {
              this.hurt();
            }
          }
        }
      }

      if (e.type === "platform") {
        const oldX = e.x;
        const oldY = e.y;
        if (e.axis === "y") {
          e.y += e.vy;
          if (e.y < e.minY || e.y > e.maxY) e.vy *= -1;
        } else {
          e.x += e.vx;
          if (e.x < e.minX || e.x > e.maxX) e.vx *= -1;
        }
        const dx = e.x - oldX;
        const dy = e.y - oldY;
        const feetBox = { x: p.x, y: p.y + p.h - 3, w: p.w, h: 6 };
        if (p.vy >= 0 && p.y + p.h <= oldY + 7 && aabb(feetBox, e)) {
          p.y = e.y - p.h;
          p.vy = 0;
          p.onGround = true;
          p.x += dx;
          if (dy > 0) p.y += dy;
        }
      }

      if (e.type === "spring") {
        if (e.animT > 0) e.animT -= dt;
        if (p.vy > 0 && aabb(p, e)) {
          p.vy = jumpHeld ? -PHYS.springBounceHigh : -PHYS.springBounce;
          p.onGround = false;
          e.animT = 0.28;
          audio.sfx("spring");
          this.particles.dust(e.x + 7, e.y + 4, 3, 0.7);
        }
      }

      if (e.type === "checkpoint" && !e.activated && aabb(p, e)) {
        e.activated = true;
        this.checkpoint = { x: e.x, y: e.y + 8 };
        audio.sfx("checkpoint");
        this.particles.sparkleBurst(e.x + 8, e.y + 6, 12, ["#ffd838", "#ff6e58", "#fffaf0"]);
        this.particles.scoreText(e.x - 10, e.y - 6, "CHECKPOINT!", "#86ea58");
      }

      if (["mushroom", "oneup", "star", "flower"].includes(e.type)) {
        if (e.emerge > 0) {
          e.emerge -= dt;
          e.y -= 16 / (0.48 * 60);
          if (e.emerge <= 0) {
            e.vx = e.targetVx;
          }
        } else if (e.type !== "flower") {
          e.vy = Math.min(PHYS.maxFall, e.vy + PHYS.gravFall);
          const hit = moveBody(e, e.vx, 0, tileAt);
          if (hit) e.vx *= -1;
          e.onGround = false;
          moveBody(e, 0, e.vy, tileAt);
          if (e.type === "star" && e.onGround) e.vy = -3.6;
          if (e.y > this.level.h * TILE + 16) e.dead = true;
        }
      }

      if (e.type === "coin" && aabb(p, e)) {
        e.dead = true;
        this.addCoin();
        this.particles.sparkleBurst(e.x + 5, e.y + 6, 5, ["#ffd838", "#fffaf0"]);
      }

      if (e.type === "mushroom" && e.emerge <= 0.1 && aabb(p, e)) {
        e.dead = true;
        audio.sfx("power");
        if (p.power === "small") {
          p.power = "big";
          p.y -= BIG_H - SMALL_H;
          p.h = BIG_H;
          this.growT = 0.6;
        }
        this.power = p.power;
        this.particles.sparkleBurst(p.x + 6, p.y + 10, 10);
        this.addScore(1000, e.x, e.y, "#ffd838");
      }

      if (e.type === "flower" && e.emerge <= 0.1 && aabb(p, e)) {
        e.dead = true;
        audio.sfx("power");
        if (p.power === "small") {
          p.power = "big";
          p.y -= BIG_H - SMALL_H;
          p.h = BIG_H;
          this.growT = 0.5;
        } else {
          p.power = "fire";
          this.growT = 0.35;
        }
        this.power = p.power;
        this.particles.sparkleBurst(p.x + 6, p.y + 10, 12, ["#fffaf0", "#ffd838", "#ff7030"]);
        this.addScore(1000, e.x, e.y, "#ff922e");
      }

      if (e.type === "star" && e.emerge <= 0.1 && aabb(p, e)) {
        e.dead = true;
        this.star = 9.5;
        audio.setOverride("star");
        audio.sfx("power");
        this.particles.sparkleBurst(p.x + 6, p.y + 10, 14);
        this.addScore(1000, e.x, e.y, "#ffd838");
      }

      if (e.type === "oneup" && e.emerge <= 0.1 && aabb(p, e)) {
        e.dead = true;
        this.lives += 1;
        audio.sfx("oneup");
        this.particles.sparkleBurst(e.x + 7, e.y + 7, 10, ["#86ea58", "#fffaf0"]);
        this.particles.scoreText(e.x, e.y - 4, "1UP", "#86ea58");
      }

      if (e.type === "flag" && aabb(p, { x: e.x - 2, y: e.y, w: 14, h: e.h })) {
        const ratio = Math.max(0, Math.min(1, (p.y - e.y) / 104));
        const pts = ratio < 0.16 ? 5000 : ratio < 0.36 ? 2000 : ratio < 0.56 ? 800 : ratio < 0.78 ? 400 : 100;
        this.addScore(pts, e.x, p.y, "#ffd838");
        this.clearBonusText = pts >= 5000 ? "旗顶满分 +5000!" : `旗杆奖励 +${pts}`;
        this.mode = "clear";
        this.clearPhase = "slide";
        this.clearT = 3.2;
        this.fireworksLeft = pts >= 2000 ? 3 : 1;
        this.fireworkCool = 0.25;
        this.power = p.power;
        p.x = e.x - p.w + 4;
        p.vx = 0;
        audio.setOverride(null);
        audio.sfx("flag");
        return;
      }

      if (e.type === "axe" && aabb(p, e)) {
        e.dead = true;
        this.mode = "clear";
        this.clearPhase = "collapse";
        this.collapseX = Math.floor(e.x / TILE) - 1;
        this.collapseCool = 0.05;
        this.clearT = 3.4;
        this.fireworksLeft = 3;
        this.fireworkCool = 0.3;
        this.clearBonusText = this.stageIndex === STAGES.length - 1 ? "熔心领主败北!" : "石桥崩塌!";
        this.power = p.power;
        p.vx = 0;
        this.bossFire = [];
        audio.setOverride(null);
        audio.sfx("flag");
        this.particles.sparkleBurst(e.x + 7, e.y + 7, 12, ["#ffd838", "#fffaf0"]);
        return;
      }

      const hostile =
        ["walker", "spiny", "turtle", "flyer", "piranha", "fish", "podoboo", "cannonball"].includes(e.type) &&
        !e.dead &&
        !e.hidden;

      if (hostile && aabb(p, e)) {
        if (e.type === "turtle" && e.kickGrace > 0) continue;

        const stompable = ["walker", "turtle", "flyer", "cannonball"].includes(e.type);
        const stomped = p.vy > 0.25 && p.y + p.h - e.y < 11;

        if (this.star > 0) {
          e.dead = true;
          this.addScore(200, e.x, e.y, "#ffd838");
          this.particles.stompRing(e.x + e.w / 2, e.y + e.h / 2);
          audio.sfx("kick");
        } else if (e.type === "turtle" && e.shell && e.spin === 0) {
          e.spin = (p.x + p.w / 2 < e.x + e.w / 2 ? 1 : -1) * 4.1;
          e.vx = e.spin;
          e.shellCombo = 0;
          e.kickGrace = 0.22;
          audio.sfx("kick");
          this.particles.dust(e.x + 7, e.y + 10, 2);
        } else if (stomped && stompable) {
          this.stomp(e, jumpHeld);
        } else {
          this.hurt();
        }
      }

      if (e.type === "turtle" && e.spin) {
        for (const o of this.ents) {
          if (o === e || o.dead) continue;
          if (["walker", "turtle", "spiny", "flyer"].includes(o.type) && aabb(e, o)) {
            o.dead = true;
            e.shellCombo = (e.shellCombo || 0) + 1;
            const pts = STOMP_PTS[Math.min(e.shellCombo, STOMP_PTS.length - 1)];
            if (e.shellCombo >= 7) {
              this.lives += 1;
              audio.sfx("oneup");
              this.particles.scoreText(o.x, o.y - 4, "1UP", "#86ea58");
            } else {
              this.addScore(pts, o.x, o.y - 4, "#ffd838");
            }
            audio.sfx("kick");
            this.particles.stompRing(o.x + o.w / 2, o.y + o.h / 2);
          }
        }
      }
    }

    this.ents = this.ents.filter((e) => !e.dead || (e.squash != null && e.squash > 0));
  }

  damageBoss(boss, dmg = 1) {
    boss.hp -= dmg;
    boss.hurtT = 0.24;
    this.particles.fireBurst(boss.x + boss.w / 2, boss.y + boss.h / 2);
    this.particles.shake(2.5, 0.14);
    if (boss.hp <= 0) {
      boss.dead = true;
      audio.sfx("bossDefeat");
      this.addScore(5000, boss.x, boss.y, "#ffd838");
      this.particles.firework(boss.x + boss.w / 2, boss.y + boss.h / 2);
      audio.setOverride(this.star > 0 ? "star" : null);
    } else {
      audio.sfx("bossHit");
    }
  }

  updateFire(dt) {
    const p = this.player;
    const tileAt = (tx, ty) => this.tile(tx, ty);

    for (const f of this.fireballs) {
      f.t -= dt;
      f.vy = Math.min(4.2, f.vy + 0.3);
      if (Math.floor(f.t * 30) % 2 === 0) {
        this.particles.fireTrail(f.x + 3, f.y + 3, true);
      }

      const hitX = moveBody(f, f.vx, 0, tileAt);
      if (hitX) {
        f.t = 0;
        this.particles.fireBurst(f.x + 3, f.y + 3);
        audio.sfx("bump");
        continue;
      }
      const hitY = moveBody(f, 0, f.vy, tileAt);
      if (hitY === "down") {
        f.vy = -3.0;
        f.bounces += 1;
        if (f.bounces > 5) f.t = 0;
      } else if (hitY === "up") {
        f.t = 0;
        this.particles.fireBurst(f.x + 3, f.y + 3);
        continue;
      }

      for (const e of this.ents) {
        if (e.dead || e.hidden) continue;
        if (e.type === "boss" && aabb(f, e)) {
          f.t = 0;
          this.damageBoss(e, 1);
          break;
        }
        if (["walker", "turtle", "spiny", "flyer", "piranha", "fish"].includes(e.type) && aabb(f, e)) {
          e.dead = true;
          f.t = 0;
          this.addScore(200, e.x, e.y, "#ff922e");
          this.particles.fireBurst(e.x + e.w / 2, e.y + e.h / 2);
          audio.sfx("kick");
          break;
        }
      }
    }
    this.fireballs = this.fireballs.filter(
      (f) => f.t > 0 && f.y < this.level.h * TILE + 12 && f.x > this.camX - 24 && f.x < this.camX + VIEW_W + 24,
    );

    for (const bf of this.bossFire) {
      bf.t -= dt;
      bf.x += bf.vx;
      bf.y += bf.vy;
      if (Math.floor(bf.t * 24) % 2 === 0) {
        this.particles.fireTrail(bf.x + 4, bf.y + 4, false);
      }
      if (aabb(p, bf)) {
        bf.t = 0;
        this.hurt();
      }
    }
    this.bossFire = this.bossFire.filter((b) => b.t > 0 && b.x > this.camX - 24 && b.x < this.camX + VIEW_W + 24);
  }

  // ==================== TWO-PASS PIXEL-PERFECT + HD UI RENDERING ====================
  drawImg(img, x, y, flip = false) {
    if (!img) return;
    const ctx = this.octx;
    const sx = Math.round(x) - this.viewCamX;
    const sy = Math.round(y);
    if (flip) {
      ctx.save();
      ctx.translate(sx + img.width, sy);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(img, sx, sy);
    }
  }

  tileSprite(ch, tx, ty) {
    const A = this.atlas;
    const th = this.level.theme;
    switch (ch) {
      case "#": {
        const above = this.tile(tx, ty - 1);
        if (th.ground === "grass" && above === "#") return A.subsoil;
        return A[th.ground] || A.grass;
      }
      case "=":
      case "M":
        return A[th.brick] || A.brick;
      case "-":
        return th.castleBg ? A.castleStone : A.hard;
      case "b":
        return A.castleBridge;
      case "_":
        return A.bridge;
      case "u":
        return A.used;
      case "?":
      case "!":
      case "@":
      case "$":
      case "U": {
        const qf = ["a", "b", "a", "c"][Math.floor(this.t * 5) % 4];
        return A.qblock[qf];
      }
      case "x":
      case "h":
        return null;
      case "I":
        return A.ice;
      case "c":
        return A.cloudTile;
      case "L":
        return Math.floor(this.t * 4) % 2 === 0 ? A.lava.a : A.lava.b;
      case "~": {
        const above = this.tile(tx, ty - 1);
        if (above === ".") {
          return Math.floor(this.t * 3.5) % 2 === 0 ? A.waterTop.a : A.waterTop.b;
        }
        return null;
      }
      case "^":
        return A.spike;
      case "{":
        return A.pipeTopL;
      case "}":
        return A.pipeTopR;
      case "[":
        return A.pipeL;
      case "]":
        return A.pipeR;
      default:
        return null;
    }
  }

  draw() {
    const octx = this.octx;
    const hdCtx = this.ctx;
    octx.imageSmoothingEnabled = false;
    hdCtx.imageSmoothingEnabled = false;

    const hdScale = Math.max(1, this.canvas.width / VIEW_W);
    let shake = { x: 0, y: 0 };

    // Pass 1: Draw 100% pure integer pixel-art world & UI pixel plaques/icons onto 256x240 buffer
    if (this.mode === "title") {
      drawTitlePixels(octx, this);
    } else if (this.mode === "intro") {
      drawIntroPixels(octx, this);
    } else if (this.mode === "over") {
      drawGameOverPixels(octx, this);
    } else if (this.mode === "win") {
      drawWinPixels(octx, this);
      this.particles.drawWorld(octx, 0, this.atlas, this.t, false);
    } else {
      shake = this.drawWorldPixels();
    }

    // Blit 256x240 pixel-art buffer onto integer-scaled physical backing canvas with nearest-neighbor
    hdCtx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    hdCtx.drawImage(this.off, 0, 0, this.canvas.width, this.canvas.height);

    // Pass 2: Render razor-sharp high-DPI typography directly onto the backing canvas
    if (this.mode === "title") {
      drawTitleText(hdCtx, this, hdScale);
    } else if (this.mode === "intro") {
      drawIntroText(hdCtx, this, hdScale);
    } else if (this.mode === "over") {
      drawGameOverText(hdCtx, this, hdScale);
    } else if (this.mode === "win") {
      drawWinText(hdCtx, this, hdScale);
    } else {
      this.particles.drawFloatingTexts(hdCtx, this.viewCamX, drawText, hdScale, shake);
      drawHUDText(hdCtx, this, hdScale);
      drawClearBannerText(hdCtx, this, hdScale);
      if (this.paused) drawPauseText(hdCtx, this, hdScale);
    }
  }

  drawWorldPixels() {
    const ctx = this.octx;
    const th = this.level.theme;
    const shake = this.particles.getShakeOffset();
    this.viewCamX = Math.round(this.camX);

    ctx.save();
    ctx.translate(shake.x, shake.y);

    drawSkyAndParallax(ctx, this.level, this.viewCamX, this.t, this.atlas);

    if (this.level.waterFill) {
      ctx.fillStyle = "rgba(28, 124, 206, 0.22)";
      ctx.fillRect(0, 32, VIEW_W, VIEW_H - 32);
    }

    // Foreground bushes (native 1:1 sprite, including moonlit night bushes!)
    if (th.bush || th.key === "night") {
      const gy = (this.level.h - 2) * TILE;
      const bushImg = th.key === "night" ? this.atlas.bushNight : this.atlas.bush;
      const off = Math.floor(this.viewCamX * 0.72) % 108;
      for (let x = -108; x < VIEW_W + 108; x += 108) {
        ctx.drawImage(bushImg, x - off + 24, gy - bushImg.height);
      }
    }

    // Piranha plants behind pipes
    for (const e of this.ents) {
      if (e.type === "piranha") this.drawEnt(e);
    }

    // Visible tiles on snapped integer camera grid
    const x0 = Math.max(0, Math.floor(this.viewCamX / TILE) - 1);
    const x1 = Math.min(this.level.w - 1, Math.floor((this.viewCamX + VIEW_W) / TILE) + 1);
    for (let y = 0; y < this.level.h; y++) {
      for (let x = x0; x <= x1; x++) {
        const ch = this.level.grid[y][x];
        const spr = this.tileSprite(ch, x, y);
        if (!spr) continue;
        const bump = this.bumps.find((b) => b.tx === x && b.ty === y);
        const yoff = bump ? -Math.round(Math.sin((1 - bump.t / 0.13) * Math.PI) * 4.5) : 0;
        ctx.drawImage(spr, x * TILE - this.viewCamX, y * TILE + yoff);
      }
    }

    // Native 48x48 End-of-stage Fortress (drawn 1:1, zero stretching!)
    if (th.castleEnd) {
      const cx = (this.level.w - 8) * TILE - this.viewCamX;
      const cy = (this.level.h - 2) * TILE - this.atlas.castle.height;
      ctx.drawImage(this.atlas.castle, cx, cy);
    }

    for (const e of this.ents) {
      if (e.type !== "piranha") this.drawEnt(e);
    }

    for (const f of this.fireballs) {
      const img = Math.floor(this.t * 16) % 2 === 0 ? this.atlas.fireball.a : this.atlas.fireball.b;
      this.drawImg(img, f.x - 2, f.y - 2);
    }
    for (const bf of this.bossFire) {
      const img = Math.floor(this.t * 14) % 2 === 0 ? this.atlas.fireball.a : this.atlas.fireball.b;
      this.drawImg(img, bf.x - 1, bf.y - 2, bf.vx < 0);
    }

    this.drawPlayer();
    this.particles.drawWorld(ctx, this.viewCamX, this.atlas, this.t, false);
    this.particles.drawAmbient(ctx);

    ctx.restore();

    // Unshaken HUD & Pause pixel frames
    drawHUDPixels(ctx, this);
    if (this.paused) drawPausePixels(ctx, this);

    return shake;
  }

  drawEnt(e) {
    if (e.dead && !e.squash) return;
    const A = this.atlas;
    const frame = Math.floor(this.t * 8) % 2 === 0;
    let img = null;
    let flip = e.vx > 0;

    if (e.type === "walker") {
      const wf = Math.floor(this.t * 9) % 3;
      img = e.squash ? A.walker.squish : A.walker[["a", "b", "c"][wf]];
    } else if (e.type === "turtle") {
      const pack = e.color === "red" ? A.redTurtle : A.turtle;
      if (e.shell) {
        const shaking = e.spin === 0 && e.wakeT < 1.5 && Math.floor(this.t * 18) % 2 === 0;
        img = e.spin !== 0 && frame ? pack.shellSpin : pack.shell;
        if (shaking) this.drawImg(img, e.x + 1, e.y - (img.height - e.h));
        else this.drawImg(img, e.x - 1, e.y - (img.height - e.h));
        return;
      }
      img = frame ? pack.a : pack.b;
    } else if (e.type === "spiny") {
      img = frame ? A.spiny.a : A.spiny.b;
    } else if (e.type === "flyer") {
      img = frame ? A.flyer.a : A.flyer.b;
    } else if (e.type === "piranha") {
      img = e.hidden ? null : frame ? A.piranha.a : A.piranha.b;
      flip = false;
    } else if (e.type === "fish") {
      img = frame ? A.fish.a : A.fish.b;
    } else if (e.type === "podoboo") {
      if (e.waitT > 0) return;
      img = frame ? A.lavaBubble.a : A.lavaBubble.b;
      flip = false;
    } else if (e.type === "cannon") {
      img = A.cannon;
      flip = this.player && this.player.x > e.x;
    } else if (e.type === "cannonball") {
      img = A.cannonball;
    } else if (e.type === "firebar") {
      const cx = e.x + 8;
      const cy = e.y + 8;
      const orbImg = frame ? A.fireball.a : A.fireball.b;
      for (let k = 1; k <= e.orbs; k++) {
        const ox = cx + Math.cos(e.angle) * (k * 9) - orbImg.width / 2;
        const oy = cy + Math.sin(e.angle) * (k * 9) - orbImg.height / 2;
        this.drawImg(orbImg, ox, oy);
      }
      return;
    } else if (e.type === "boss") {
      const isLord = e.variant === "lord";
      const hurt = e.hurtT > 0 && Math.floor(this.t * 24) % 2 === 0;
      const pack = hurt
        ? e.face < 0
          ? isLord
            ? A.bossLordHurt
            : A.bossHurt
          : isLord
            ? A.bossLordHurtL
            : A.bossHurtL
        : e.face < 0
          ? isLord
            ? A.bossLord
            : A.boss
          : isLord
            ? A.bossLordL
            : A.bossL;
      img = e.roarT > 0 ? pack.roar : frame ? pack.a : pack.b;
      this.drawImg(img, e.x - 1, e.y - (img.height - e.h));
      return;
    } else if (e.type === "checkpoint") {
      img = e.activated ? (frame ? A.checkpointOn.a : A.checkpointOn.b) : A.checkpointOff;
      this.drawImg(img, e.x, e.y + e.h - img.height);
      return;
    } else if (e.type === "coin") {
      img = A.coin[["a", "b", "c", "b"][Math.floor(this.t * 10) % 4]];
      flip = false;
    } else if (e.type === "mushroom") {
      img = A.mushroom;
      flip = false;
    } else if (e.type === "flower") {
      img = frame ? A.flower.a : A.flower.b;
      flip = false;
    } else if (e.type === "star") {
      img = frame ? A.star.a : A.star.b;
      flip = false;
    } else if (e.type === "oneup") {
      img = A.oneup;
      flip = false;
    } else if (e.type === "axe") {
      img = frame ? A.axe.a : A.axe.b;
      flip = false;
    } else if (e.type === "spring") {
      img = e.animT > 0.14 ? A.spring.comp : e.animT > 0 ? A.spring.mid : A.spring.idle;
      this.drawImg(img, e.x - 1, e.y + e.h - img.height);
      return;
    } else if (e.type === "flag") {
      const ctx = this.octx;
      const px = Math.round(e.x) - this.viewCamX + 7;
      const top = Math.round(e.y);
      const bottom = (this.level.h - 2) * TILE;
      ctx.fillStyle = "#141018";
      ctx.fillRect(px - 1, top, 4, bottom - top);
      ctx.fillStyle = "#fffaf0";
      ctx.fillRect(px, top, 2, bottom - top);
      ctx.fillStyle = "#141018";
      ctx.fillRect(px - 3, top - 5, 8, 6);
      ctx.fillStyle = "#ffd838";
      ctx.fillRect(px - 2, top - 4, 6, 4);
      ctx.fillStyle = "#fffaf0";
      ctx.fillRect(px - 1, top - 3, 2, 2);
      const cloth = Math.floor(this.t * 6) % 2 === 0 ? A.flag.a : A.flag.b;
      this.drawImg(cloth, e.x + 6, e.clothY != null ? e.clothY : e.y + 6);
      return;
    } else if (e.type === "platform") {
      const ctx = this.octx;
      const sx = Math.round(e.x) - this.viewCamX;
      const sy = Math.round(e.y);
      const isIron = this.level.theme.castleBg;
      ctx.fillStyle = "#141018";
      ctx.fillRect(sx, sy, e.w, e.h);
      ctx.fillStyle = isIron ? "#727886" : "#d89448";
      ctx.fillRect(sx + 1, sy + 1, e.w - 2, e.h - 2);
      ctx.fillStyle = isIron ? "#aeb8c8" : "#ffd838";
      ctx.fillRect(sx + 1, sy + 1, e.w - 2, 2);
      ctx.fillStyle = isIron ? "#424654" : "#7c4622";
      ctx.fillRect(sx + 1, sy + e.h - 2, e.w - 2, 1);
      ctx.fillStyle = "#141018";
      for (let rx = 4; rx < e.w - 3; rx += 10) {
        ctx.fillRect(sx + rx, sy + 4, 2, 2);
      }
      return;
    }

    if (img) {
      this.drawImg(img, e.x - Math.floor((img.width - e.w) / 2), e.y - (img.height - e.h), flip);
    }
  }

  drawPlayer() {
    const p = this.player;
    if (
      this.invuln > 0 &&
      this.growT <= 0 &&
      this.shrinkT <= 0 &&
      Math.floor(this.t * 20) % 2 === 0 &&
      this.mode === "play"
    ) {
      return;
    }

    const fire = p.power === "fire";
    let big = p.power !== "small";
    if (this.growT > 0.15) big = Math.floor(this.t * 20) % 2 === 0;
    if (this.shrinkT > 0) big = Math.floor(this.t * 20) % 2 === 0;

    let pack;
    let packL;
    if (this.star > 0) {
      const si = Math.floor(this.t * 16) % this.atlas.starSmall.length;
      pack = big ? this.atlas.starBig[si] : this.atlas.starSmall[si];
      packL = big ? this.atlas.starBigL[si] : this.atlas.starSmallL[si];
    } else if (fire) {
      pack = big ? this.atlas.fireBig : this.atlas.fireSmall;
      packL = big ? this.atlas.fireBigL : this.atlas.fireSmallL;
    } else {
      pack = big ? this.atlas.big : this.atlas.small;
      packL = big ? this.atlas.bigL : this.atlas.smallL;
    }

    const use = p.face < 0 ? packL : pack;
    const wet = this.inWater(p);
    let pose = "idle";
    if (p.dead) pose = "die";
    else if (this.shrinkT > 0.1) pose = "hurt";
    else if (p.sliding) pose = "climb";
    else if (p.duck && use.duck) pose = "duck";
    else if (this.throwT > 0 && use.throw) pose = "throw";
    else if (wet && !p.onGround) pose = p.swimT > 0.1 ? "swim1" : "swim0";
    else if (!p.onGround) pose = p.vy > 0.55 ? "fall" : "jump";
    else if (p.skid) pose = "skid";
    else if (Math.abs(p.vx) > 2.05) pose = `run${Math.floor(p.walk) % 3}`;
    else if (Math.abs(p.vx) > 0.16) pose = `walk${Math.floor(p.walk) % 3}`;

    const img = use[pose] || use.idle;
    if (!img) return;
    const y = p.y + p.h - img.height;
    this.drawImg(img, p.x - Math.floor((img.width - p.w) / 2), y);
  }
}
