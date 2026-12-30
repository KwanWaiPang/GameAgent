import * as THREE from "three";
import { PointerLockControls } from "../vendor/PointerLockControls.js";

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

export class Player {
  constructor(camera, domElement, world) {
    this.camera = camera;
    this.world = world;
    this.controls = new PointerLockControls(camera, domElement);
    this.controls.pointerSpeed = 1.0;
    this.velocity = new THREE.Vector3();
    this.direction = new THREE.Vector3();
    this.keys = {
      forward: false,
      back: false,
      left: false,
      right: false,
      sprint: false,
      jump: false,
      crouch: false,
      leanL: false,
      leanR: false,
      reload: false,
      help: false,
      medkit: false,
      grenade: false,
    };
    this.moveAxis = { x: 0, z: 0 };
    this.touchSprint = false;
    this.leanAmount = 0;
    this._leanApplied = 0;
    this.standHeight = 1.7;
    this.crouchHeight = 1.05;
    this.eyeHeight = this.standHeight;
    this._eyeCurrent = this.standHeight;
    this.onGround = true;

    this.hp = 100;
    this.maxHp = 100;
    this.armor = 30;
    this.maxArmor = 60;
    this.alive = true;
    this.radius = 0.45;

    this.regenDelay = 4;
    this.regenRate = 15;
    this._timeSinceDamage = 999;
    this.spawnProtectUntil = 0;
    this.medkits = 0;
    this.grenades = 2;
    this.maxGrenades = 3;
    this.grenadeCdUntil = 0;
    this.helpCdUntil = 0;

    this._lastHitFrom = null;
    this._weaponKey = null;
    this._stepTimer = 0.35;
    this.onStep = null;

    // 统计数据（用于结算战报）
    this.stats = {
      shotsFired: 0,
      shotsHit: 0,
      headshots: 0,
      damageDealt: 0,
      grenadeKills: 0,
    };

    this.yawObject = this.controls.getObject();
    this.yawObject.position.set(0, this.eyeHeight, 16);

    this._onKeyDown = (e) => this.onKey(e, true);
    this._onKeyUp = (e) => this.onKey(e, false);
    document.addEventListener("keydown", this._onKeyDown);
    document.addEventListener("keyup", this._onKeyUp);
  }

  setSensitivity(val) {
    const s = Math.max(0.25, Math.min(2.5, Number(val) || 1));
    this.controls.pointerSpeed = s;
  }

  clearKeys() {
    for (const k of Object.keys(this.keys)) {
      this.keys[k] = false;
    }
    this.moveAxis.x = 0;
    this.moveAxis.z = 0;
    this.touchSprint = false;
  }

  onKey(e, down) {
    const tag = e.target?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    switch (e.code) {
      case "KeyW":
        this.keys.forward = down;
        break;
      case "KeyS":
        this.keys.back = down;
        break;
      case "KeyA":
        this.keys.left = down;
        break;
      case "KeyD":
        this.keys.right = down;
        break;
      case "ShiftLeft":
      case "ShiftRight":
        this.keys.sprint = down;
        break;
      case "Space":
        if (down) this.keys.jump = true;
        break;
      case "KeyZ":
      case "KeyC":
      case "ControlLeft":
        this.keys.crouch = down;
        break;
      case "KeyQ":
        this.keys.leanL = down;
        break;
      case "KeyE":
        this.keys.leanR = down;
        break;
      case "KeyH":
        if (down && !e.repeat) this.keys.help = true;
        break;
      case "KeyF":
        if (down && !e.repeat) this.keys.medkit = true;
        break;
      case "KeyG":
        if (down && !e.repeat) this.keys.grenade = true;
        break;
      case "KeyR":
        if (down && !e.repeat) this.keys.reload = true;
        break;
      case "Digit1":
      case "Digit2":
      case "Digit3":
      case "Digit4":
      case "Digit5":
      case "Numpad1":
      case "Numpad2":
      case "Numpad3":
      case "Numpad4":
      case "Numpad5":
        if (down) this._weaponKey = e.code;
        break;
      default:
        break;
    }
  }

  consumeReloadRequest() {
    if (!this.keys.reload) return false;
    this.keys.reload = false;
    return true;
  }

  consumeHelpRequest() {
    if (!this.keys.help) return false;
    this.keys.help = false;
    return true;
  }

  consumeMedkitRequest() {
    if (!this.keys.medkit) return false;
    this.keys.medkit = false;
    return true;
  }

  consumeGrenadeRequest() {
    if (!this.keys.grenade) return false;
    this.keys.grenade = false;
    return true;
  }

  addGrenade(count = 1) {
    const before = this.grenades;
    this.grenades = Math.min(this.maxGrenades, this.grenades + count);
    return this.grenades - before;
  }

  addArmor(amount = 30) {
    const before = this.armor;
    this.armor = Math.min(this.maxArmor, this.armor + amount);
    return Math.round(this.armor - before);
  }

  tryUseMedkit(healAmount = 45) {
    if (!this.alive || this.medkits <= 0) return "none";
    if (this.hp >= this.maxHp - 0.5) return "full";
    this.medkits -= 1;
    this.heal(healAmount);
    return "used";
  }

  consumeWeaponKey() {
    const code = this._weaponKey;
    this._weaponKey = null;
    return code;
  }

  get crouching() {
    return !!this.keys.crouch;
  }

  get sprinting() {
    return !!((this.keys.sprint || this.touchSprint) && !this.keys.crouch);
  }

  get leaning() {
    return Math.abs(this.leanAmount) > 0.05;
  }

  lock() {
    this.controls.lock();
  }

  unlock() {
    this.controls.unlock();
  }

  get position() {
    return this.yawObject.position;
  }

  getObject() {
    return this.yawObject;
  }

  grantSpawnProtect(seconds = 4) {
    this.spawnProtectUntil = performance.now() + seconds * 1000;
  }

  get isSpawnProtected() {
    return performance.now() < this.spawnProtectUntil;
  }

  damage(amount, fromPos = null) {
    if (!this.alive) return;
    if (this.isSpawnProtected) return;
    let remaining = amount;
    if (this.armor > 0) {
      const absorb = Math.min(this.armor, amount * 0.42);
      this.armor = Math.max(0, this.armor - absorb);
      remaining = Math.max(0, amount - absorb);
    }
    this.hp = Math.max(0, this.hp - remaining);
    this._timeSinceDamage = 0;
    if (fromPos) this._lastHitFrom = { x: fromPos.x, z: fromPos.z, at: performance.now() };
    if (this.hp <= 0) {
      this.alive = false;
      this.hp = 0;
    }
  }

  respawnAt(x, z, protectSec = 4) {
    this.alive = true;
    this.hp = this.maxHp;
    this.armor = Math.max(this.armor, 30);
    this.grenades = Math.max(this.grenades, 2);
    this._timeSinceDamage = 99;
    this._lastHitFrom = null;
    this.yawObject.position.set(x, this.eyeHeight, z);
    this.grantSpawnProtect(protectSec);
  }

  heal(amount) {
    this.hp = Math.min(this.maxHp, this.hp + amount);
  }

  takeMedkit(healAmount = 45) {
    if (this.hp >= this.maxHp - 0.5) {
      this.medkits += 1;
      return "stored";
    }
    this.heal(healAmount);
    return "used";
  }

  tryAutoMedkit() {
    if (!this.alive || this.medkits <= 0) return false;
    if (this.hp >= this.maxHp * 0.72) return false;
    if (this._timeSinceDamage < 0.6) return false;
    this.medkits -= 1;
    this.heal(45);
    return true;
  }

  applyRegen(dt) {
    if (!this.alive || this.hp >= this.maxHp) return;
    this._timeSinceDamage += dt;
    if (this.tryAutoMedkit()) return;
    if (this._timeSinceDamage < this.regenDelay) return;
    this.hp = Math.min(this.maxHp, this.hp + this.regenRate * dt);
  }

  update(dt) {
    if (!this.alive) return;

    this.applyRegen(dt);

    const wantEye = this.keys.crouch ? this.crouchHeight : this.standHeight;
    this._eyeCurrent = THREE.MathUtils.lerp(this._eyeCurrent, wantEye, 1 - Math.pow(0.0006, dt));
    this.eyeHeight = this._eyeCurrent;

    const leanWant =
      this.keys.sprint || this.keys.crouch
        ? 0
        : (this.keys.leanR ? 1 : 0) - (this.keys.leanL ? 1 : 0);
    this.leanAmount = THREE.MathUtils.lerp(this.leanAmount, leanWant, 1 - Math.pow(0.00015, dt));
    if (Math.abs(this.leanAmount) < 0.02) this.leanAmount = 0;

    const sprinting = this.sprinting;
    let base = sprinting ? 10.8 : 6.7;
    if (this.keys.crouch) base *= 0.56;
    const speed = base * dt;

    this.direction.set(0, 0, 0);
    if (this.keys.forward) this.direction.z -= 1;
    if (this.keys.back) this.direction.z += 1;
    if (this.keys.left) this.direction.x -= 1;
    if (this.keys.right) this.direction.x += 1;
    this.direction.x += this.moveAxis.x;
    this.direction.z -= this.moveAxis.z;
    const movingInput = this.direction.lengthSq() > 0.004;
    if (movingInput) this.direction.normalize();

    this.controls.getDirection(_forward);
    _forward.y = 0;
    if (_forward.lengthSq() > 1e-6) _forward.normalize();
    _right.crossVectors(_forward, _up).normalize();

    _move.set(0, 0, 0);
    _move.addScaledVector(_forward, -this.direction.z * speed);
    _move.addScaledVector(_right, this.direction.x * speed);

    const leanOff = this.leanAmount * 0.44;
    const leanDelta = leanOff - this._leanApplied;
    this._leanApplied = leanOff;
    _move.addScaledVector(_right, leanDelta);

    if (this.onGround && this.keys.jump) {
      if (!this.keys.crouch) {
        this.velocity.y = 7.6;
        this.onGround = false;
      }
      this.keys.jump = false;
    }
    this.velocity.y -= 22 * dt;

    const pos = this.position;
    pos.x += _move.x;
    pos.z += _move.z;
    pos.y += this.velocity.y * dt;

    if (pos.y <= this.eyeHeight) {
      pos.y = this.eyeHeight;
      this.velocity.y = 0;
      this.onGround = true;
    } else if (this.onGround) {
      pos.y = this.eyeHeight;
    }

    this.world.resolvePosition(pos, this.radius);

    if (movingInput && this.onGround && !this.keys.crouch) {
      this._stepTimer -= dt;
      if (this._stepTimer <= 0) {
        this._stepTimer = sprinting ? 0.29 : 0.42;
        this.onStep?.(sprinting);
      }
    }
  }

  dispose() {
    document.removeEventListener("keydown", this._onKeyDown);
    document.removeEventListener("keyup", this._onKeyUp);
  }
}
