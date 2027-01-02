import { test } from "node:test";
import assert from "node:assert/strict";
import { STAGES, parseLevel } from "./levels.js";
import {
  TILE,
  BIG_H,
  DUCK_H,
  PLAYER_W,
  STEP,
  computeJumpVelocity,
  updateCrouchState,
  moveBody,
  isSolidTile,
} from "./physics.js";

// ==================== Minimal Headless DOM/Canvas Harness ====================
function createMockCanvas(width = 256, height = 240) {
  let pixels = new Uint8ClampedArray(width * height * 4);
  const ctx = {
    imageSmoothingEnabled: false,
    fillStyle: "#000",
    strokeStyle: "#000",
    lineWidth: 1,
    font: "8px monospace",
    textAlign: "left",
    textBaseline: "alphabetic",
    globalAlpha: 1,
    save() {},
    restore() {},
    translate() {},
    scale() {},
    clearRect() {},
    fillRect(x, y, w, h) {
      if (w === 1 && h === 1 && x >= 0 && y >= 0 && x < canvas.width && y < canvas.height) {
        const idx = (y * canvas.width + x) * 4;
        pixels[idx + 3] = 255;
      }
    },
    strokeRect() {},
    beginPath() {},
    arc() {},
    moveTo() {},
    lineTo() {},
    quadraticCurveTo() {},
    fill() {},
    stroke() {},
    fillText() {},
    drawImage() {},
    createLinearGradient() {
      return { addColorStop() {} };
    },
    getImageData(x, y, w, h) {
      return { width: w, height: h, data: new Uint8ClampedArray(pixels.length === w * h * 4 ? pixels : w * h * 4) };
    },
    putImageData(img) {
      pixels = new Uint8ClampedArray(img.data);
    },
  };
  const canvas = {
    _w: width,
    _h: height,
    get width() {
      return this._w;
    },
    set width(v) {
      this._w = v;
      pixels = new Uint8ClampedArray(Math.max(1, this._w) * Math.max(1, this._h) * 4);
    },
    get height() {
      return this._h;
    },
    set height(v) {
      this._h = v;
      pixels = new Uint8ClampedArray(Math.max(1, this._w) * Math.max(1, this._h) * 4);
    },
    style: {},
    parentElement: { clientWidth: 960 },
    getContext() {
      return ctx;
    },
    addEventListener() {},
    getBoundingClientRect() {
      return { left: 0, top: 0, width: 512, height: 480 };
    },
  };
  return canvas;
}

function installHeadlessGlobals() {
  globalThis.window = {
    innerWidth: 1280,
    innerHeight: 800,
    addEventListener() {},
  };
  globalThis.document = {
    createElement(tag) {
      if (tag === "canvas") return createMockCanvas(16, 16);
      return {};
    },
    querySelector() {
      return null;
    },
  };
  globalThis.getComputedStyle = () => ({ display: "none" });
  globalThis.requestAnimationFrame = () => 1;
  globalThis.localStorage = {
    _m: new Map(),
    getItem(k) {
      return this._m.get(k) ?? null;
    },
    setItem(k, v) {
      this._m.set(k, String(v));
    },
  };
}

function stepGame(game, frames = 1) {
  for (let i = 0; i < frames; i++) {
    game.update(STEP);
    game.tap.clear();
  }
}

// ==================== Level Integrity & Physics Unit Tests ====================
test("all 8 stages parse cleanly at 15 tiles high with valid spawns, checkpoints, and goals", () => {
  assert.equal(STAGES.length, 8);
  const expectedIds = ["1-1", "1-2", "1-3", "1-4", "2-1", "2-2", "2-3", "2-4"];
  STAGES.forEach((raw, idx) => {
    assert.equal(raw.id, expectedIds[idx]);
    const lv = parseLevel(raw);
    assert.equal(lv.h, 15, `${raw.id} must be 15 tiles high`);
    assert.ok(lv.w >= 200, `${raw.id} should be a full-length stage`);

    const sx = Math.floor(lv.spawn.x / TILE);
    const sy = Math.floor(lv.spawn.y / TILE);
    assert.equal(isSolidTile(lv.grid[sy][sx]), false, `${raw.id} spawn tile must be open`);
    assert.equal(isSolidTile(lv.grid[sy + 1][sx]), true, `${raw.id} spawn must stand on solid ground`);

    const cp = lv.entities.find((e) => e.type === "checkpoint");
    assert.ok(cp, `${raw.id} must have a midway checkpoint`);

    if (lv.isCastle) {
      assert.ok(lv.entities.some((e) => e.type === "axe"), `${raw.id} castle must have an axe`);
      assert.ok(lv.entities.some((e) => e.type === "boss"), `${raw.id} castle must have a boss`);
      assert.ok(lv.entities.some((e) => e.type === "firebar"), `${raw.id} castle must have firebars`);
      assert.ok(
        lv.grid.some((row) => row.includes("b")),
        `${raw.id} castle must have collapsible bridge tiles`,
      );
    } else {
      assert.ok(lv.entities.some((e) => e.type === "flag"), `${raw.id} must have a flagpole`);
    }

    assert.ok(
      lv.grid.some((row) => row.includes("!")),
      `${raw.id} must have at least one power-up block`,
    );

    for (let y = 0; y < lv.h; y++) {
      for (let x = 0; x < lv.w; x++) {
        if (lv.grid[y][x] === "{") assert.equal(lv.grid[y][x + 1], "}", `${raw.id} pipe top mismatch at ${x},${y}`);
        if (lv.grid[y][x] === "[") assert.equal(lv.grid[y][x + 1], "]", `${raw.id} pipe body mismatch at ${x},${y}`);
      }
    }
  });
});

test("speed-scaled jump impulse increases smoothly from standing to sprint", () => {
  const jStand = computeJumpVelocity(0);
  const jWalk = computeJumpVelocity(1.5);
  const jRun = computeJumpVelocity(2.5);
  assert.ok(jWalk < jStand);
  assert.ok(jRun < jWalk);
});

test("crouch hitbox preserves foot position and respects overhead ceilings", () => {
  const tileAt = (tx, ty) => {
    if (ty === 13) return "#";
    if (ty === 11 && tx === 2) return "=";
    return ".";
  };
  const p = {
    x: 2 * TILE + 2,
    y: 13 * TILE - BIG_H,
    w: PLAYER_W,
    h: BIG_H,
    power: "big",
    onGround: true,
    duck: false,
  };
  const footBefore = p.y + p.h;
  updateCrouchState(p, true, tileAt);
  assert.equal(p.duck, true);
  assert.equal(p.h, DUCK_H);
  assert.equal(p.y + p.h, footBefore);

  updateCrouchState(p, false, tileAt);
  assert.equal(p.duck, true, "cannot stand up inside 1-tile tunnel");

  p.x = 4 * TILE + 2;
  updateCrouchState(p, false, tileAt);
  assert.equal(p.duck, false);
  assert.equal(p.h, BIG_H);
  assert.equal(p.y + p.h, footBefore);
});

test("hidden blocks are passable from side/top and only trigger when bumped from below", () => {
  const grid = Array.from({ length: 15 }, () => Array.from({ length: 10 }, () => "."));
  grid[8][4] = "h";
  const tileAt = (tx, ty) => grid[ty]?.[tx] ?? ".";

  const walker = { x: 48, y: 129, w: 12, h: 14, vx: 2, vy: 0, onGround: false };
  assert.equal(moveBody(walker, 20, 0, tileAt, { allowHidden: true }), null);

  const faller = { x: 65, y: 112, w: 12, h: 14, vx: 0, vy: 4, onGround: false };
  assert.equal(moveBody(faller, 0, 4, tileAt, { allowHidden: true }), null);

  let bumped = null;
  const jumper = { x: 65, y: 144, w: 12, h: 15, vx: 0, vy: -4, onGround: false };
  assert.equal(
    moveBody(jumper, 0, -4, tileAt, {
      allowHidden: true,
      onBump: (tx, ty) => {
        bumped = [tx, ty];
      },
    }),
    "up",
  );
  assert.deepEqual(bumped, [4, 8]);
});

test("one-way platforms and corner correction work cleanly", () => {
  const tileAt1 = (tx, ty) => (ty === 9 && tx === 3 ? "_" : ".");
  const upBody = { x: 50, y: 158, w: 12, h: 15, vx: 0, vy: -4, onGround: false };
  assert.equal(moveBody(upBody, 0, -4, tileAt1), null);
  const downBody = { x: 50, y: 127, w: 12, h: 15, vx: 0, vy: 4, onGround: false };
  assert.equal(moveBody(downBody, 0, 4, tileAt1), "down");
  assert.equal(downBody.onGround, true);

  const tileAt2 = (tx, ty) => (tx === 4 && ty === 8 ? "-" : ".");
  const p = { x: 54, y: 145, w: 12, h: 15, vx: 0, vy: -3, onGround: false };
  assert.equal(moveBody(p, 0, -3, tileAt2, { allowCornerFix: true }), null);
  assert.ok(p.x + p.w <= 64);
  assert.equal(p.vy, -3);
});

// ==================== Full End-to-End Game Simulation Tests ====================
test("full Game engine regression across all 8 stages, items, combat, water, boss, pause & mobile pad", async () => {
  installHeadlessGlobals();
  const { Game } = await import("./engine.js");
  const canvas = createMockCanvas(512, 480);
  const game = new Game(canvas);

  // 1. Title screen + Stage select + Draw
  assert.equal(game.mode, "title");
  game.draw();
  game.tap.add("ArrowDown"); // select stage row
  stepGame(game, 1);
  assert.equal(game.menuIndex, 1);
  game.tap.add("ArrowRight"); // cycle 1-1 -> 1-2
  stepGame(game, 1);
  assert.equal(game.selectedStage, 1);
  game.tap.add("Enter");
  stepGame(game, 1);
  assert.equal(game.mode, "intro");
  assert.equal(game.stageIndex, 1);
  game.draw();

  // 2. Smoke-test ALL 8 stages (update + draw without errors)
  for (let i = 0; i < STAGES.length; i++) {
    game.startStage(i, false, true);
    game.mode = "play";
    stepGame(game, 25);
    game.draw();
    assert.equal(game.mode, "play", `stage ${STAGES[i].id} stayed stable`);
  }

  // 3. Dynamic power-ups (small -> mushroom -> big -> flower -> fire -> fireball kills spiny!)
  game.startStage(0, false, true);
  game.mode = "play";
  game.bump(21, 9, game.player); // '!' at (21, 9) in 1-1
  const mush = game.ents.find((e) => e.type === "mushroom");
  assert.ok(mush, "small player bumping ! spawns mushroom");
  stepGame(game, 40); // finish emerging
  assert.ok(mush.vx > 0, "mushroom must move horizontally after emerging");

  // Collect mushroom
  game.player.x = mush.x;
  game.player.y = mush.y;
  stepGame(game, 2);
  assert.equal(game.player.power, "big");
  assert.equal(game.player.h, BIG_H);
  game.growT = 0;

  // Now big player bumps another '!' -> spawns fire flower!
  game.setTile(10, 9, "!");
  game.bump(10, 9, game.player);
  const flower = game.ents.find((e) => e.type === "flower");
  assert.ok(flower, "big player bumping ! spawns fire flower");
  stepGame(game, 35); // finish emerging
  game.player.x = flower.x;
  game.player.y = flower.y;
  stepGame(game, 2);
  assert.equal(game.player.power, "fire");
  game.growT = 0;

  // Shoot fireball at a spiny
  const spiny = game.spawn({ type: "spiny", x: game.player.x + 24, y: game.player.y + 10 });
  game.ents.push(spiny);
  game.player.face = 1;
  game.tap.add("KeyX");
  stepGame(game, 15);
  assert.equal(spiny.dead, true, "fireball must defeat spiny");

  // 4. Multi-coin brick (M) pops 8 coins then becomes used ('u')
  game.setTile(12, 9, "M");
  game.level.multiCoins.set("12,9", 8);
  const coinsBefore = game.coins;
  for (let k = 0; k < 8; k++) game.bump(12, 9, game.player);
  assert.equal(game.coins, coinsBefore + 8);
  assert.equal(game.tile(12, 9), "u");

  // 5. Turtle shell stomp -> kick -> bowling -> stop
  const turtle = game.spawn({ type: "turtle", x: 180, y: 12 * TILE, color: "green" });
  const victim = game.spawn({ type: "walker", x: 210, y: 12 * TILE });
  game.ents.push(turtle, victim);
  game.stomp(turtle, false);
  assert.equal(turtle.shell, true);
  assert.equal(turtle.spin, 0);
  // Kick stationary shell right into walker
  game.player.x = turtle.x - 10;
  game.stomp(turtle, false);
  assert.ok(turtle.spin > 0);
  stepGame(game, 12);
  assert.equal(victim.dead, true, "kicked shell must bowl down walker");
  // Stomping moving shell stops it!
  game.stomp(turtle, false);
  assert.equal(turtle.spin, 0, "stomping a moving shell must stop it");

  // 6. Water swimming in Stage 2-2 (index 5)
  game.startStage(5, false, true);
  game.mode = "play";
  game.player.x = 64;
  game.player.y = 112;
  game.player.onGround = false;
  game.player.vy = 1.0;
  game.tap.add("Space");
  stepGame(game, 1);
  assert.ok(game.player.vy < 0, "pressing jump underwater must swim upward even when off ground");

  // 7. Pause & Virtual Mobile Controls
  game.startStage(0, false, true);
  game.mode = "play";
  const tBeforePause = game.timeLeft;
  game.togglePause();
  assert.equal(game.paused, true);
  stepGame(game, 20);
  assert.equal(game.timeLeft, tBeforePause, "timer must freeze while paused");
  game.draw();
  game.togglePause();
  assert.equal(game.paused, false);

  const startX = game.player.x;
  game.setVirtualButton("right", true);
  game.setVirtualButton("jump", true);
  stepGame(game, 10);
  game.setVirtualButton("right", false);
  game.setVirtualButton("jump", false);
  assert.ok(game.player.x > startX, "virtual gamepad right must move player");
  assert.ok(game.player.vy < 0 || !game.player.onGround, "virtual gamepad A must jump");

  // 8. Checkpoint + Death + Respawn + Game Over
  game.startStage(0, false, true);
  game.mode = "play";
  const cp = game.ents.find((e) => e.type === "checkpoint");
  game.player.x = cp.x;
  game.player.y = cp.y;
  stepGame(game, 2);
  assert.equal(cp.activated, true);
  assert.ok(game.checkpoint, "touching checkpoint must save respawn point");
  const livesBefore = game.lives;
  game.killPlayer();
  assert.equal(game.mode, "dead");
  stepGame(game, 140); // finish death sequence
  assert.equal(game.lives, livesBefore - 1);
  assert.equal(game.mode, "intro");
  assert.equal(game.player.x, game.checkpoint.x, "respawn must resume from checkpoint");

  // Lose remaining lives -> Game Over -> Continue
  game.lives = 1;
  game.mode = "play";
  game.killPlayer();
  stepGame(game, 140);
  assert.equal(game.mode, "over");
  game.draw();
  game.endIndex = 0; // Continue
  game.tap.add("Enter");
  stepGame(game, 1);
  assert.equal(game.lives, 3);
  assert.equal(game.mode, "intro");

  // 9. Final Castle Boss & Golden Axe Bridge Collapse -> Win Screen (Stage 2-4, index 7)
  game.startStage(7, false, true);
  game.mode = "play";
  const boss = game.ents.find((e) => e.type === "boss");
  const axe = game.ents.find((e) => e.type === "axe");
  assert.ok(boss && axe);
  // Approach boss to activate Boss HP bar
  game.player.x = boss.x - 100;
  game.player.y = boss.y;
  stepGame(game, 5);
  assert.equal(boss.active, true);
  game.draw();
  // Touch Golden Axe to collapse bridge & win game!
  game.player.x = axe.x;
  game.player.y = axe.y;
  stepGame(game, 2);
  assert.equal(game.mode, "clear");
  assert.equal(game.clearPhase, "collapse");
  // Step through bridge collapse + time drain + fireworks -> Win screen!
  game.timeLeft = 10;
  stepGame(game, 320);
  assert.equal(game.mode, "win", "clearing 2-4 must transition to Victory screen");
  game.draw();

  // 10. DPR & Multi-Resolution Pixel-Perfect Fit + Native Sprite Grid Verification
  assert.equal(game.atlas.castle.width, 48);
  assert.equal(game.atlas.castle.height, 48);
  assert.equal(game.atlas.hudCoin.a.width, 8);
  assert.equal(game.atlas.hudCoin.a.height, 8);
  assert.equal(game.atlas.coin.a.width, 10);
  assert.equal(game.atlas.coin.a.height, 12);
  assert.ok(game.atlas.big.idle.height >= 26, "Big hero sprite matches BIG_H hitbox");

  // Simulate 4K Retina (1920x1080 CSS @ DPR 2.0)
  canvas.parentElement = { clientWidth: 1860, clientHeight: 970 };
  globalThis.window.devicePixelRatio = 2;
  game.fit();
  assert.equal(game.scale, 8);
  assert.equal(canvas.width, 2048);
  assert.equal(canvas.height, 1920);
  assert.equal(canvas.style.width, "1024px");
  assert.equal(canvas.style.height, "960px");
  assert.equal(game.ctx.imageSmoothingEnabled, false);
  assert.equal(game.octx.imageSmoothingEnabled, false);
});
