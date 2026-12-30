import * as THREE from "three";
import { createWorld } from "./world.js";
import { Player } from "./player.js";
import { Sfx } from "./audio.js";
import { createHud } from "./hud.js";
import { createFxSystem } from "./fx.js";
import {
  createArsenal,
  tryReload,
  updateReload,
  updateArsenalReloads,
  canShoot,
  consumeShot,
  selectWeapon,
  cycleWeapon,
  WEAPON_HOTKEYS,
  WEAPONS,
  zoneMultiplier,
} from "./weapons.js";
import { createAssaultMode, createRoyaleMode } from "./modes.js";
import {
  createAK47ViewModel,
  createPistolViewModel,
  createM4ViewModel,
  createShotgunViewModel,
  createSniperViewModel,
} from "./viewmodel.js";
import { isTouchPlay, mountTouchControls } from "./touch.js";
import { installLook, createStreak, orientStreak } from "./look.js";

const _ejectPos = new THREE.Vector3();
const _camRight = new THREE.Vector3();
const _camFwd = new THREE.Vector3();
const _blastDir = new THREE.Vector3();
const _savedQuat = new THREE.Quaternion();
const _shakeEuler = new THREE.Euler(0, 0, 0, "YXZ");

export class Game {
  constructor({
    mode,
    mapId = null,
    difficulty = "normal",
    sensitivity = 1.0,
    volume = 0.75,
    onEnd,
    onQuit,
  }) {
    this.modeName = mode;
    this.difficulty = difficulty;
    this.onEnd = onEnd;
    this.onQuit = onQuit;
    this.running = false;
    this.paused = false;
    this.clock = new THREE.Clock();
    this.sfx = new Sfx();
    this.sfx.setVolume(volume);
    this.hud = createHud();
    this.enemies = [];
    this.loot = [];
    this.shooting = false;
    this.aiming = false;
    this.baseFov = 75;
    this.adsFov = 48;
    this._disposed = false;

    this._swayX = 0;
    this._swayY = 0;
    this.multiKillCount = 0;
    this.lastKillAt = 0;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      this.baseFov,
      window.innerWidth / window.innerHeight,
      0.08,
      420
    );
    this.camera.rotation.order = "YXZ";
    this._lookEuler = new THREE.Euler(0, 0, 0, "YXZ");

    try {
      this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    } catch (e) {
      throw new Error("WEBGL");
    }
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = mode === "royale" ? 1.08 : 1.38;
    document.body.appendChild(this.renderer.domElement);

    const urlMap =
      typeof location !== "undefined"
        ? new URLSearchParams(location.search).get("map")
        : null;
    const preferMap = urlMap || (mapId && mapId !== "random" ? mapId : null);

    this.world = createWorld(this.scene, {
      size: mode === "royale" ? 210 : 170,
      mapId: preferMap || undefined,
    });
    this.lookAssets = installLook(this.renderer, this.scene, {
      assault: mode !== "royale",
      fog: this.scene.fog?.color || null,
    });
    this.fx = createFxSystem(this.scene, this.world);

    this.player = new Player(this.camera, this.renderer.domElement, this.world);
    this.player.setSensitivity(sensitivity);
    this.player.onStep = (sprinting) => this.sfx.step(sprinting);
    this.arsenal = createArsenal("rifle");

    // 第一人称武器（五款带战术手套与袖口）
    this.viewAk = createAK47ViewModel();
    this.viewM4 = createM4ViewModel();
    this.viewShotgun = createShotgunViewModel();
    this.viewSniper = createSniperViewModel();
    this.viewPistol = createPistolViewModel();
    this.camera.add(this.viewAk.root);
    this.camera.add(this.viewM4.root);
    this.camera.add(this.viewShotgun.root);
    this.camera.add(this.viewSniper.root);
    this.camera.add(this.viewPistol.root);
    this.muzzleLight = new THREE.PointLight(0xffc56a, 0, 7, 2);
    this.muzzleLight.position.set(0.12, -0.1, -0.4);
    this.camera.add(this.muzzleLight);
    this.scene.add(this.camera);
    this.activeView = this.viewAk;
    this.syncViewModel();

    this.raycaster = new THREE.Raycaster();
    this.tracers = [];
    this.tracerPool = [];
    this.kickRecover = 0;
    this.fovPunch = 0;
    this._enemyMeshCache = [];
    this._enemyMeshCacheAt = 0;
    this.switchUntil = 0;
    this.switchDuration = 260;

    const ctx = {
      scene: this.scene,
      world: this.world,
      player: this.player,
      hud: this.hud,
      sfx: this.sfx,
      fx: this.fx,
      difficulty: this.difficulty,
      enemies: this.enemies,
      loot: this.loot,
      _game: this,
      onBossThrowGrenade: (from, targetPos, boss) => this.handleBossGrenade(from, targetPos, boss),
    };
    Object.defineProperty(ctx, "arsenal", {
      get: () => this.arsenal,
      set: (v) => {
        this.arsenal = v;
        this.syncViewModel();
        this.hud.setArsenal?.(this.arsenal);
      },
    });
    Object.defineProperty(ctx, "loadout", {
      get: () => this.loadout,
      set: (v) => {
        if (v?.def?.id) {
          this.arsenal.owned[v.def.id] = v;
          this.arsenal.activeId = v.def.id;
          this.syncViewModel();
          this.hud.setArsenal?.(this.arsenal);
        }
      },
    });

    this.mode =
      mode === "royale" ? createRoyaleMode(ctx) : createAssaultMode(ctx);
    this.syncViewModel();
    this.hud.setArsenal?.(this.arsenal);

    this._onResize = () => this.onResize();
    this._onMouseDown = (e) => {
      if (e.button === 0) this.shooting = true;
      if (e.button === 2) {
        e.preventDefault();
        this.aiming = true;
      }
    };
    this._onMouseUp = (e) => {
      if (e.button === 0) this.shooting = false;
      if (e.button === 2) this.aiming = false;
    };
    this._onMouseMove = (e) => {
      if (!this.running || this.paused || !this.player.controls.isLocked) return;
      this._swayX = THREE.MathUtils.clamp(this._swayX + (e.movementX || 0) * 0.015, -1, 1);
      this._swayY = THREE.MathUtils.clamp(this._swayY + (e.movementY || 0) * 0.015, -1, 1);
    };
    this._onContextMenu = (e) => {
      if (this.player?.controls?.isLocked || this.touchPlay) e.preventDefault();
    };
    this._onWheel = (e) => {
      if (!this.running || this.paused || this._ended) return;
      if (!this.player.controls.isLocked && !this.touchPlay) return;
      e.preventDefault();
      this.cycleOwnedWeapon(e.deltaY > 0 ? 1 : -1, { toast: false });
    };
    this._onLock = () => this.onLock();
    this._onUnlock = () => this.onUnlock();

    window.addEventListener("resize", this._onResize);
    document.addEventListener("mousedown", this._onMouseDown);
    document.addEventListener("mouseup", this._onMouseUp);
    document.addEventListener("mousemove", this._onMouseMove);
    document.addEventListener("contextmenu", this._onContextMenu);
    document.addEventListener("wheel", this._onWheel, { passive: false });
    this.player.controls.addEventListener("lock", this._onLock);
    this.player.controls.addEventListener("unlock", this._onUnlock);

    this.hud.show();
    this.running = true;
    this.animate = this.animate.bind(this);
    requestAnimationFrame(this.animate);

    this.touchPlay = isTouchPlay();
    this.touch = null;
    if (this.touchPlay) {
      this.touch = mountTouchControls(this);
      this.paused = false;
      this.onLock();
    } else {
      this.player.lock();
    }
  }

  get loadout() {
    return this.arsenal.active;
  }

  setSensitivity(v) {
    this.player?.setSensitivity(v);
  }

  setVolume(v) {
    this.sfx?.setVolume(v);
  }

  cycleOwnedWeapon(dir = 1, opts = {}) {
    if (cycleWeapon(this.arsenal, dir)) {
      this.aiming = false;
      this.switchUntil = performance.now() + this.switchDuration;
      this.syncViewModel();
      this.hud.setArsenal?.(this.arsenal);
      if (opts.toast !== false) this.hud.toast?.(`切换 ${this.loadout.def.name}`);
      return true;
    }
    return false;
  }

  trySelectWeapon(id, opts = {}) {
    if (!this.arsenal.owned[id]) {
      const name = WEAPONS[id]?.name || id;
      const slotNum = ["pistol", "rifle", "m4", "shotgun", "sniper"].indexOf(id) + 1;
      this.hud.toast?.(`未持有 ${name}${slotNum ? ` · 拾取后按 ${slotNum}` : ""}`);
      return false;
    }
    if (!selectWeapon(this.arsenal, id)) return false;
    this.aiming = false;
    this.switchUntil = performance.now() + this.switchDuration;
    this.syncViewModel();
    this.hud.setArsenal?.(this.arsenal);
    if (opts.toast !== false) this.hud.toast?.(`切换 ${this.loadout.def.name}`);
    return true;
  }

  onLock() {
    this.paused = false;
    document.getElementById("pause")?.classList.add("hidden");
    if (!this._hintShown) {
      this._hintShown = true;
      if (this.touchPlay) {
        this.hud.toast?.("左摇杆移动 · 右半屏瞄准 · 射/镜/雷/枪");
      } else {
        const hint = document.getElementById("controlHint");
        hint?.classList.add("show");
        window.setTimeout(() => hint?.classList.remove("show"), 7500);
      }
    }
  }

  onUnlock() {
    this.aiming = false;
    this.shooting = false;
    this.player?.clearKeys?.();
    this.hud.setScope?.(false);
    if (this.touchPlay) return;
    if (!this.running || this._ended) return;
    this.paused = true;
    document.getElementById("pause")?.classList.remove("hidden");
  }

  onResize() {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.fx?.onResize?.();
  }

  resume() {
    if (this.touchPlay) {
      this.paused = false;
      document.getElementById("pause")?.classList.add("hidden");
      this.touch?.setVisible(true);
      return;
    }
    this.player.lock();
  }

  _isMoving() {
    const k = this.player.keys;
    const a = this.player.moveAxis;
    return !!(
      k.forward ||
      k.back ||
      k.left ||
      k.right ||
      Math.hypot(a?.x || 0, a?.z || 0) > 0.08
    );
  }

  syncViewModel() {
    const view = this.loadout?.def?.view || "ak";
    const map = {
      ak: this.viewAk,
      m4: this.viewM4,
      shotgun: this.viewShotgun,
      sniper: this.viewSniper,
      pistol: this.viewPistol,
    };
    for (const [key, vm] of Object.entries(map)) {
      vm.setVisible(key === view);
    }
    this.activeView = map[view] || this.viewAk;
  }

  refreshEnemyMeshCache(force = false) {
    const now = performance.now();
    if (!force && now - this._enemyMeshCacheAt < 80) return this._enemyMeshCache;
    this._enemyMeshCache = [];
    for (const e of this.enemies) {
      if (!e.alive || e.gone || e.team !== "blue") continue;
      e.mesh.updateMatrixWorld(true);
      e.mesh.traverse((o) => {
        if (o.isMesh && !o.isSprite) this._enemyMeshCache.push(o);
      });
    }
    this._enemyMeshCacheAt = now;
    return this._enemyMeshCache;
  }

  resolvePlayerHit(enemyHit) {
    let enemy = null;
    let obj = enemyHit.object;
    let hitZone = obj.userData?.hitZone || null;
    while (obj) {
      if (!enemy) enemy = this.enemies.find((en) => en.mesh === obj);
      if (!hitZone && obj.userData?.hitZone) hitZone = obj.userData.hitZone;
      if (enemy && hitZone) break;
      obj = obj.parent;
    }
    return { enemy, hitZone };
  }

  stabilizeLook() {
    const cam = this.camera;
    const e = this._lookEuler;
    e.setFromQuaternion(cam.quaternion, "YXZ");
    const leanRoll = (this.player?.leanAmount || 0) * 0.16;
    e.z = leanRoll;
    const lim = Math.PI / 2 - 0.05;
    e.x = THREE.MathUtils.clamp(e.x, -lim, lim);
    cam.quaternion.setFromEuler(e);
    cam.rotation.set(e.x, e.y, e.z, "YXZ");
  }

  applyLookPitch(delta) {
    const cam = this.camera;
    const e = this._lookEuler;
    e.setFromQuaternion(cam.quaternion, "YXZ");
    e.z = (this.player?.leanAmount || 0) * 0.16;
    e.x += delta;
    const lim = Math.PI / 2 - 0.05;
    e.x = THREE.MathUtils.clamp(e.x, -lim, lim);
    cam.quaternion.setFromEuler(e);
    cam.rotation.set(e.x, e.y, e.z, "YXZ");
  }

  applyLookDelta(dx, dy) {
    const cam = this.camera;
    const e = this._lookEuler;
    e.setFromQuaternion(cam.quaternion, "YXZ");
    e.y -= dx;
    e.x -= dy;
    e.z = (this.player?.leanAmount || 0) * 0.16;
    const lim = Math.PI / 2 - 0.05;
    e.x = THREE.MathUtils.clamp(e.x, -lim, lim);
    cam.quaternion.setFromEuler(e);
    cam.rotation.set(e.x, e.y, e.z, "YXZ");
    this._swayX = THREE.MathUtils.clamp(this._swayX + dx * 10, -1, 1);
    this._swayY = THREE.MathUtils.clamp(this._swayY + dy * 10, -1, 1);
  }

  /** H：吹号求助（含 12 秒冷却） */
  callForHelp() {
    const now = performance.now();
    if (now < (this.player.helpCdUntil || 0)) {
      const left = Math.ceil((this.player.helpCdUntil - now) / 1000);
      this.hud.toast?.(`支援号角冷却中（${left}s）`);
      return;
    }
    this.player.helpCdUntil = now + 12000;
    this._helpUntil = now + 14000;
    this.sfx.horn?.();
    this.hud.toast?.("吹响支援号角！红方队友正在集结冲锋");
    const player = this.player;
    let focus = null;
    let focusDist = 46;
    for (const e of this.enemies) {
      if (!e.alive || e.gone || e.team !== "blue") continue;
      const d = e.position.distanceTo(player.position);
      const score = e.isBoss ? d * 0.65 : d;
      if (score < focusDist) {
        focusDist = score;
        focus = e;
      }
    }
    for (const e of this.enemies) {
      if (!e.alive || e.gone || e.team !== "red") continue;
      e.respondToHelp?.(player, focus, now + 14000);
    }
  }

  /** G：玩家投掷战术破片手雷 */
  throwPlayerGrenade(now) {
    if (!this.player.alive) return;
    if (this.player.grenades <= 0) {
      this.hud.toast?.("没有破片手雷 · 可从弹药箱/手雷箱补充");
      return;
    }
    if (now < this.player.grenadeCdUntil) return;
    this.player.grenades -= 1;
    this.player.grenadeCdUntil = now + 950;
    this.sfx.grenadeThrow();

    const origin = this.camera.getWorldPosition(new THREE.Vector3());
    const dir = new THREE.Vector3();
    this.camera.getWorldDirection(dir);
    origin.addScaledVector(dir, 0.55);
    origin.y -= 0.12;

    this.fx.throwGrenade(origin, dir, {
      team: "red",
      speed: 18.5,
      upBoost: 3.6,
      fuse: 1.85,
      radius: 8.2,
      onBounce: (pos) => {
        this.sfx.grenadeBounce(pos.distanceTo(this.player.position));
      },
      onExplode: (pos, radius) => {
        this.sfx.explosion(pos.distanceTo(this.player.position));
        for (const e of this.enemies) {
          if (!e.alive || e.team !== "blue") continue;
          const d = Math.hypot(e.position.x - pos.x, e.position.z - pos.z);
          if (d > radius) continue;
          // 墙体遮挡衰减
          const eye = new THREE.Vector3(pos.x, 0.8, pos.z);
          _blastDir.set(e.position.x - pos.x, 0.4, e.position.z - pos.z);
          const len = _blastDir.length() || 1;
          _blastDir.multiplyScalar(1 / len);
          const wall = this.world.raycastSolid(eye, _blastDir, len);
          const occluded = Number.isFinite(wall) && wall + 0.25 < len;
          const falloff = 1 - (d / radius) * 0.72;
          const dmg = Math.round(145 * falloff * (occluded ? 0.35 : 1));
          if (dmg <= 2) continue;
          const killed = e.damageBy(dmg, {
            hitZone: "body",
            armorPen: 0.92,
            from: pos,
          });
          this.player.stats.damageDealt += Math.round(e.lastHitInfo?.dmgApplied ?? dmg);
          this.hud.flashHit(false, e.lastHitInfo?.armored);
          if (killed) {
            this.player.stats.grenadeKills += 1;
            this.registerPlayerKill(e, false);
          }
        }
        // 贴脸自伤提示（低倍率保护）
        const selfD = this.player.position.distanceTo(pos);
        if (selfD < 3.6 && this.player.alive) {
          this.player.damage(Math.round((1 - selfD / 3.6) * 26), pos);
          this.hud.flashDamage(pos, this.player.controls.getObject().rotation.y, this.player.position);
        }
      },
    });
  }

  /** Boss 投掷战术迫击雷（地面显示脉冲红圈预警，提供走位反制乐趣） */
  handleBossGrenade(from, targetPos) {
    if (!this.running || this._ended) return;
    this.sfx.grenadeThrow();
    this.hud.toast?.("⚠ 小心！蓝方指挥官投掷了高爆破片雷！");
    const dir = targetPos.clone().sub(from);
    const flatDist = Math.hypot(dir.x, dir.z) || 10;
    dir.y = 0;
    dir.normalize();

    this.fx.throwGrenade(from, dir, {
      team: "blue",
      speed: Math.min(18, Math.max(9, flatDist * 0.72)),
      upBoost: 5.5,
      fuse: 2.25,
      radius: 6.8,
      onBounce: (pos) => this.sfx.grenadeBounce(pos.distanceTo(this.player.position)),
      onExplode: (pos, radius) => {
        this.sfx.explosion(pos.distanceTo(this.player.position));
        if (this.player.alive) {
          const pd = Math.hypot(this.player.position.x - pos.x, this.player.position.z - pos.z);
          if (pd <= radius) {
            const dmg = Math.round(46 * (1 - (pd / radius) * 0.7));
            this.player.damage(dmg, pos);
            this.sfx.hurt();
            this.hud.flashDamage(pos, this.player.controls.getObject().rotation.y, this.player.position);
          }
        }
        for (const ally of this.enemies) {
          if (!ally.alive || ally.team !== "red") continue;
          const ad = Math.hypot(ally.position.x - pos.x, ally.position.z - pos.z);
          if (ad <= radius) {
            ally.damageBy(Math.round(42 * (1 - (ad / radius) * 0.7)), { hitZone: "body", from: pos });
          }
        }
      },
    });
  }

  registerPlayerKill(enemy, headshot) {
    const now = performance.now();
    if (now - this.lastKillAt <= 4500) {
      this.multiKillCount += 1;
    } else {
      this.multiKillCount = 1;
    }
    this.lastKillAt = now;
    if (headshot) this.player.stats.headshots += 1;

    this.sfx.kill?.(headshot, this.multiKillCount);
    this.hud.flashKill?.(headshot, this.multiKillCount);
    this.fovPunch = Math.min(10, this.fovPunch + (headshot ? 5.2 : 3.5));
    this.fx?.addShake(headshot ? 0.24 : 0.16);
    this.mode.onKill?.(enemy);
  }

  fireRay(origin, baseDir, spread, range, damage) {
    const dir = baseDir.clone();
    dir.x += (Math.random() - 0.5) * spread;
    dir.y += (Math.random() - 0.5) * spread;
    dir.z += (Math.random() - 0.5) * spread;
    dir.normalize();

    this.raycaster.set(origin, dir);
    this.raycaster.far = range;
    const targets = this.refreshEnemyMeshCache();
    const hitsEnemy = this.raycaster.intersectObjects(targets, false);
    const enemyHit = hitsEnemy[0];
    const wallHit = this.world.raycastSolidDetail(origin, dir, range);
    const wallDist = wallHit ? wallHit.dist : Infinity;
    const blocked =
      Number.isFinite(wallDist) &&
      (!enemyHit || wallDist + 0.05 < enemyHit.distance);

    let hitSomething = false;
    if (enemyHit && !blocked) {
      const { enemy, hitZone: rawZone } = this.resolvePlayerHit(enemyHit);
      if (enemy && enemy.alive && enemy.team === "blue") {
        const hitZone = rawZone === "head" || rawZone === "limb" ? rawZone : "body";
        const zoneMul = zoneMultiplier(this.loadout.def, hitZone);
        const headshot = hitZone === "head";
        const killed = enemy.damageBy(damage, {
          hitZone,
          zoneMul,
          headshot,
          armorPen: this.loadout.def.armorPen ?? 0.75,
          from: this.player.position,
        });
        const hitInfo = enemy.lastHitInfo;
        hitSomething = true;
        this.player.stats.damageDealt += Math.round(hitInfo?.dmgApplied ?? damage);

        this.fx?.spawnEnemyHit(enemyHit.point, dir, {
          headshot,
          armored: !!hitInfo?.armored,
          killed,
        });

        if (headshot) this.sfx.headshot();
        else if (hitInfo?.armored) this.sfx.armorHit();
        else this.sfx.hit();

        this.hud.flashHit(headshot, hitInfo?.armored);
        if (hitInfo?.armorBroken) {
          this.hud.toast?.(`击碎 ${enemy.archetypeLabel} 防弹护甲！`);
        }

        if (killed) {
          this.registerPlayerKill(enemy, headshot);
        }
      }
    } else if (blocked && wallHit) {
      this.fx?.spawnWallImpact(wallHit.point, wallHit.normal, wallHit.surface);
    }

    const traceDist = blocked ? wallDist : enemyHit?.distance ?? range;
    this.spawnTracer(origin, dir, traceDist, { team: "player" });
    this.muzzleLight.intensity = 7;
    return hitSomething;
  }

  shoot(now) {
    if (!this.player.alive) return;
    if (!this.player.controls.isLocked && !this.touchPlay) return;
    if (now < this.switchUntil) return;
    updateReload(this.loadout, now);
    if (!canShoot(this.loadout, now)) {
      if (this.loadout.mag <= 0) tryReload(this.loadout, now, this.sfx);
      return;
    }
    consumeShot(this.loadout, now);
    if (this.loadout.mag <= 0) tryReload(this.loadout, now, this.sfx);

    const def = this.loadout.def;
    this.sfx.shoot(def.heavy, def.id);
    this.activeView?.kick();
    this.hud.flashFire();

    // 抛射黄铜弹壳
    if (this.activeView?.getEjectWorldPos) {
      this.activeView.getEjectWorldPos(_ejectPos);
      _camRight.set(1, 0, 0).applyQuaternion(this.camera.quaternion);
      _camFwd.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
      this.fx?.spawnCasing(_ejectPos, _camRight, _camFwd);
    }

    const ads = this.aiming && !this.loadout.reloading;
    const kick = (def.kick ?? 0.024) * (ads ? 0.55 : 1);
    this.applyLookPitch(-kick * 1.05);
    this.kickRecover += kick * 0.78;
    this.fovPunch = Math.min(8.5, this.fovPunch + kick * 85);
    this.fx?.addShake(Math.min(0.22, kick * 2.2));

    const origin = this.camera.getWorldPosition(new THREE.Vector3());
    const baseDir = new THREE.Vector3();
    this.camera.getWorldDirection(baseDir);

    let spread = def.spread;
    if (ads) spread *= def.adsSpreadMul ?? 0.25;
    else spread *= def.hipSpreadMul ?? 1;

    const moving = this._isMoving();
    if (this.player.sprinting && moving) spread *= 1.55;
    else if (moving) spread *= 1.22;
    if (this.player.crouching) spread *= 0.7;

    this.hud.setSpread?.(spread, ads);

    const pellets = def.pellets || 1;
    const range = def.range;
    this.player.stats.shotsFired += 1;
    let anyHit = false;
    for (let i = 0; i < pellets; i++) {
      if (this.fireRay(origin, baseDir, spread, range, def.damage)) {
        anyHit = true;
      }
    }
    if (anyHit) this.player.stats.shotsHit += 1;
  }

  spawnTracer(origin, dir, dist, opts = {}) {
    const team = opts.team || (opts.enemy ? "blue" : "player");
    const weaponRange = this.loadout?.def?.range ?? 95;
    const cap = team === "player" ? Math.max(95, weaponRange) : 95;
    const len = Math.min(Math.max(dist, 0.05), cap);
    const end = origin.clone().addScaledVector(dir, len);
    const color = team === "blue" ? 0x4fc3f7 : team === "red" ? 0xff6e5a : 0xffe49e;
    const opacity = team === "player" ? 0.88 : 0.94;

    let entry = this.tracerPool.pop();
    if (!entry) {
      const line = createStreak();
      entry = { line, mat: line.material };
    }
    entry.mat.uniforms.uColor.value.setHex(color);
    entry.mat.uniforms.uOpacity.value = opacity;
    entry.line.visible = true;
    const width = team === "player" ? 0.045 : 0.03;
    orientStreak(entry.line, origin.x, origin.y, origin.z, end.x, end.y, end.z, this.camera, width);
    this.scene.add(entry.line);
    this.tracers.push({
      ...entry,
      ax: origin.x,
      ay: origin.y,
      az: origin.z,
      bx: end.x,
      by: end.y,
      bz: end.z,
      width,
      life: team === "player" ? 0.09 : 0.16,
      maxLife: team === "player" ? 0.09 : 0.16,
      fade: opacity,
    });
  }

  updateTracers(dt) {
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      if (t.mat?.uniforms?.uOpacity) {
        t.mat.uniforms.uOpacity.value = Math.max(
          0,
          t.fade * (t.life > 0 ? t.life / (t.maxLife || 0.09) : 0)
        );
        if (t.life > 0) {
          orientStreak(t.line, t.ax, t.ay, t.az, t.bx, t.by, t.bz, this.camera, t.width);
        }
      }
      if (t.life <= 0) {
        this.scene.remove(t.line);
        t.line.visible = false;
        this.tracerPool.push({ line: t.line, mat: t.mat || t.line.material });
        this.tracers.splice(i, 1);
      }
    }
  }

  animate() {
    if (this._disposed) return;
    requestAnimationFrame(this.animate);
    const dt = Math.min(0.05, this.clock.getDelta());
    if (this.muzzleLight && this.muzzleLight.intensity > 0) {
      this.muzzleLight.intensity = Math.max(0, this.muzzleLight.intensity - dt * 48);
    }
    const now = performance.now();

    if (this.running && !this.paused && !this._ended) {
      const weaponKey = this.player.consumeWeaponKey?.();
      if (weaponKey && WEAPON_HOTKEYS[weaponKey]) {
        this.trySelectWeapon(WEAPON_HOTKEYS[weaponKey]);
      }
      updateArsenalReloads(this.arsenal, now);
      if (this.player.consumeReloadRequest()) {
        tryReload(this.loadout, now, this.sfx);
      }
      if (this.player.consumeHelpRequest?.()) {
        this.callForHelp();
      }
      if (this.player.consumeGrenadeRequest?.()) {
        this.throwPlayerGrenade(now);
      }
      if (this.player.consumeMedkitRequest?.()) {
        const used = this.player.tryUseMedkit?.(45);
        if (used === "used") {
          this.sfx.pickup();
          this.hud.toast?.("使用急救包 +45 生命");
        } else if (used === "full") {
          this.hud.toast?.("生命值已满");
        } else {
          this.hud.toast?.("没有急救包 · 可拾取绿色医疗箱");
        }
      }

      if (!this.loadout.reloading && this.loadout.mag <= 0 && this.loadout.reserve > 0) {
        tryReload(this.loadout, now, this.sfx);
      }
      this.player.update(dt);

      const isAds =
        this.aiming &&
        !this.loadout.reloading &&
        !(this.loadout.chamberUntil && now < this.loadout.chamberUntil);
      const isScoped = !!(isAds && this.loadout?.def?.scoped);
      this.hud.setScope?.(isScoped);

      const adsFov = this.loadout?.def?.adsFov ?? this.adsFov;
      const sprintFovBoost = this.player.sprinting && this._isMoving() && !isAds ? 3.5 : 0;
      const wantFov = (isAds ? adsFov : this.baseFov + sprintFovBoost) + this.fovPunch;
      this.camera.fov = THREE.MathUtils.lerp(
        this.camera.fov,
        wantFov,
        1 - Math.pow(0.0006, dt)
      );
      this.camera.updateProjectionMatrix();
      this.fovPunch = this.fovPunch > 0.01 ? Math.max(0, this.fovPunch - dt * 26) : 0;

      {
        const def = this.loadout.def;
        let sp = def.spread * (isAds ? def.adsSpreadMul ?? 0.25 : def.hipSpreadMul ?? 1);
        const moving = this._isMoving();
        if (this.player.sprinting && moving) sp *= 1.55;
        else if (moving) sp *= 1.22;
        if (this.player.crouching) sp *= 0.7;
        this.hud.setSpread?.(sp, isAds);
      }

      if (this.kickRecover > 0.0001) {
        const step = Math.min(this.kickRecover, this.kickRecover * 7.5 * dt + 0.0015);
        this.applyLookPitch(step);
        this.kickRecover -= step;
      } else {
        this.kickRecover = 0;
      }

      this.stabilizeLook();

      if (this.shooting) this.shoot(now);

      const moving = this._isMoving();
      this._swayX = THREE.MathUtils.lerp(this._swayX, 0, 1 - Math.pow(0.001, dt));
      this._swayY = THREE.MathUtils.lerp(this._swayY, 0, 1 - Math.pow(0.001, dt));

      const switchAlpha =
        now < this.switchUntil
          ? 1 - (this.switchUntil - now) / this.switchDuration
          : 1;
      const chamberAlpha =
        this.loadout.chamberUntil && now < this.loadout.chamberUntil
          ? 1 - (this.loadout.chamberUntil - now) / (this.loadout.def.chamberMs || 1250)
          : 0;

      this.syncViewModel();
      this.activeView?.update(dt, moving, this.loadout.reloading, {
        aiming: isAds,
        crouching: this.player.crouching,
        sprinting: this.player.sprinting,
        swayX: this._swayX,
        swayY: this._swayY,
        switchAlpha,
        chamberAlpha,
      });

      this.refreshEnemyMeshCache(true);

      let activeBoss = null;
      for (const e of this.enemies) {
        if (e.alive && e.isBoss && e.team === "blue") activeBoss = e;
        e._lootList = this.loot;
        e.update(dt, this.player, this.enemies, (shot) => {
          if (!shot) return;
          this.sfx.enemyShoot(shot.dist, shot.weaponId);
          const wantDist = shot.traceDist ?? shot.dist ?? 40;
          const wallHit = this.world.raycastSolidDetail(shot.origin, shot.dir, wantDist + 1);
          const wallDist = wallHit ? wallHit.dist : Infinity;
          const blocked =
            Number.isFinite(wallDist) &&
            wallDist + 0.08 < (shot.hit ? shot.traceDist : shot.dist);
          const traceDist = blocked ? wallDist : wantDist;
          this.spawnTracer(shot.origin, shot.dir, traceDist, {
            team: shot.team || e.team,
          });
          if (blocked) {
            if (wallHit && shot.dist < 34 && Math.random() < 0.45) {
              this.fx?.spawnWallImpact(wallHit.point, wallHit.normal, wallHit.surface);
            }
            return;
          }
          if (!shot.hit) return;
          if (shot.targetKind === "player") {
            if (shot.team === "blue" && this.player.alive) {
              const from = shot.origin || e.position;
              this.player.damage(shot.damage, from);
              this.sfx.hurt();
              this.fx?.addShake(Math.min(0.32, shot.damage * 0.018));
              this.hud.flashDamage(
                from,
                this.player.controls.getObject().rotation.y,
                this.player.position
              );
            }
            return;
          }
          const victim = shot.targetUnit;
          if (!victim?.alive || victim.gone) return;
          if (victim.team === shot.team) return;
          const hitZone = shot.headshot ? "head" : "body";
          victim.damageBy(shot.damage, {
            hitZone,
            headshot: hitZone === "head",
            from: e.position,
          });
        });
      }
      for (let i = this.enemies.length - 1; i >= 0; i--) {
        if (this.enemies[i].gone) this.enemies.splice(i, 1);
      }

      this.hud.setBoss?.(activeBoss);
      this.fx?.update(dt, this.camera, this.player.position);
      this.updateTracers(dt);
      const result = this.mode.update(dt);
      this.hud.updatePlayer(this.player, this.loadout);
      this.hud.updateRadar?.({
        player: this.player,
        yaw: this.player.controls.getObject().rotation.y,
        world: this.world,
        enemies: this.enemies,
        loot: this.loot,
        radarState: this.mode.getRadarState?.() || {},
      });
      this.hud.tick(dt);

      if (result?.done) {
        this._ended = true;
        this.running = false;
        this.hud.setScope?.(false);
        this.player.unlock();
        if (result.win) this.sfx.win();
        else this.sfx.lose();
        this.onEnd?.({
          ...result,
          stats: { ...this.player.stats },
        });
      }
    } else {
      this.hud.tick(dt);
    }

    this.touch?.setVisible(this.running && !this.paused && !this._ended);

    // 渲染前施加瞬时屏幕震动，渲染后立即还原，绝不污染玩家准星朝向
    const shake = this.fx ? this.fx.sampleShake() : null;
    if (shake && (shake.pitch || shake.yaw || shake.roll)) {
      _savedQuat.copy(this.camera.quaternion);
      _shakeEuler.setFromQuaternion(this.camera.quaternion, "YXZ");
      _shakeEuler.x += shake.pitch;
      _shakeEuler.y += shake.yaw;
      _shakeEuler.z += shake.roll;
      this.camera.quaternion.setFromEuler(_shakeEuler);
      this.renderer.render(this.scene, this.camera);
      this.camera.quaternion.copy(_savedQuat);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  }

  dispose() {
    this._disposed = true;
    this.running = false;
    this.touch?.dispose();
    this.touch = null;
    this.player.unlock();
    this.mode?.dispose?.();
    for (const e of this.enemies) {
      try {
        e.remove?.();
      } catch (_) {
        /* ignore */
      }
    }
    this.enemies.length = 0;
    for (const l of this.loot) {
      try {
        l.dispose?.();
      } catch (_) {
        /* ignore */
      }
    }
    this.loot.length = 0;
    for (const t of this.tracers) {
      this.scene.remove(t.line);
      t.mat?.dispose?.();
    }
    this.tracers.length = 0;
    for (const t of this.tracerPool) {
      t.mat?.dispose?.();
    }
    this.tracerPool.length = 0;
    this.fx?.dispose?.();
    this.lookAssets?.env?.dispose?.();
    this.lookAssets?.dome?.geometry?.dispose?.();
    this.lookAssets?.dome?.material?.dispose?.();
    this.world?.dispose?.();
    this.player.dispose();
    this.player.controls.removeEventListener("lock", this._onLock);
    this.player.controls.removeEventListener("unlock", this._onUnlock);
    window.removeEventListener("resize", this._onResize);
    document.removeEventListener("mousedown", this._onMouseDown);
    document.removeEventListener("mouseup", this._onMouseUp);
    document.removeEventListener("mousemove", this._onMouseMove);
    document.removeEventListener("contextmenu", this._onContextMenu);
    document.removeEventListener("wheel", this._onWheel);
    this.hud.hide();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
