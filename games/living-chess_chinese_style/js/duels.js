// Real-time 3D Combat Choreography, Strategist Bagua Spell, Petrification, VFX Particles,
// and all 7 unlockable Ancient Chinese Checkmate Finishing Moves.

import * as THREE from "three";
import { audio } from "./audio.js";
import { squareToWorld } from "./scene.js";
import { createBaguaCircleTexture } from "./textures.js";

function shortestAngle(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}

export class DuelDirector {
  constructor(passScene) {
    this.passScene = passScene;
    this.scene = passScene.scene;
    this.fxGroup = new THREE.Group();
    this.scene.add(this.fxGroup);

    this.particles = []; // { mesh, vel, rotVel, life, maxLife, gravity, shrink }
    this.trails = []; // active 3D dynamic WeaponTip ribbon trails!
    this.tempObjects = new Set();
    this.tempDisposables = [];
    this.activeRun = null;

    this.sparkGeo = new THREE.SphereGeometry(0.055, 6, 6);
    this.shardGeo = new THREE.DodecahedronGeometry(0.11, 0);
    this.dustGeo = new THREE.SphereGeometry(0.16, 8, 6);
    this.baguaGoldTex = createBaguaCircleTexture("#f6d27a");
    this.baguaRedTex = createBaguaCircleTexture("#ff5d47");
    this.baguaJadeTex = createBaguaCircleTexture("#56e0ad");
  }

  track(obj) {
    this.fxGroup.add(obj);
    this.tempObjects.add(obj);
    return obj;
  }

  untrack(obj) {
    this.fxGroup.remove(obj);
    this.tempObjects.delete(obj);
  }

  clearTemp() {
    for (const obj of [...this.tempObjects]) {
      this.fxGroup.remove(obj);
    }
    this.tempObjects.clear();
    for (const tr of this.trails) {
      this.fxGroup.remove(tr.mesh);
      tr.mesh.geometry?.dispose?.();
      tr.mesh.material?.dispose?.();
    }
    this.trails.length = 0;
    for (const d of this.tempDisposables) {
      d.dispose?.();
    }
    this.tempDisposables.length = 0;
    this.passScene.fxLight.intensity = 0;
  }

  // Real-time 3D Luminous Sweeping Weapon Trail Ribbon tracing actual WeaponBase -> WeaponTip arc!
  startWeaponTrail(piece, colorHex = 0xffe69a, duration = 0.42) {
    const maxPts = 14;
    const positions = new Float32Array(maxPts * 2 * 3);
    const colors = new Float32Array(maxPts * 2 * 3);
    const indices = [];
    for (let i = 0; i < maxPts - 1; i++) {
      const a = i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.setDrawRange(0, 0);

    const mat = new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.86,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.frustumCulled = false;
    this.fxGroup.add(mesh);

    const col = new THREE.Color(colorHex);
    const trail = {
      piece,
      mesh,
      geo,
      mat,
      col,
      maxPts,
      samples: [], // { base: Vector3, tip: Vector3 }
      age: 0,
      duration,
      fadeOut: 0.22,
    };
    this.trails.push(trail);
    return trail;
  }

  spawnSparks(origin, colorHex, count = 24, speed = 4.2) {
    const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(this.sparkGeo, mat.clone());
      m.position.copy(origin);
      const a = Math.random() * Math.PI * 2;
      const up = 0.35 + Math.random() * 1.1;
      const spd = speed * (0.45 + Math.random() * 0.85);
      this.fxGroup.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(a) * spd, up * spd * 0.65, Math.sin(a) * spd),
        rotVel: null,
        life: 0,
        maxLife: 0.35 + Math.random() * 0.45,
        gravity: 9.5,
        shrink: true,
        bounce: false,
      });
    }
  }

  spawnDust(origin, colorHex = 0xbfb49e, count = 14) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.52, depthWrite: false });
      const m = new THREE.Mesh(this.dustGeo, mat);
      m.position.set(
        origin.x + (Math.random() - 0.5) * 0.7,
        origin.y + 0.12 + Math.random() * 0.5,
        origin.z + (Math.random() - 0.5) * 0.7
      );
      m.scale.setScalar(0.7 + Math.random() * 0.9);
      this.fxGroup.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3((Math.random() - 0.5) * 1.1, 0.7 + Math.random() * 0.9, (Math.random() - 0.5) * 1.1),
        rotVel: null,
        life: 0,
        maxLife: 0.85 + Math.random() * 0.6,
        gravity: -0.35,
        shrink: false,
        grow: true,
        bounce: false,
      });
    }
  }

  spawnStoneShards(origin, colorHex = 0x9b8f7c, count = 44) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshStandardMaterial({
        color: colorHex,
        roughness: 0.9,
        metalness: 0.06,
        transparent: true,
        opacity: 1,
      });
      const m = new THREE.Mesh(this.shardGeo, mat);
      m.position.set(
        origin.x + (Math.random() - 0.5) * 0.45,
        origin.y + 0.35 + Math.random() * 1.35,
        origin.z + (Math.random() - 0.5) * 0.45
      );
      m.scale.set(0.6 + Math.random() * 0.9, 0.5 + Math.random() * 0.9, 0.6 + Math.random() * 0.9);
      m.castShadow = true;
      this.fxGroup.add(m);
      const a = Math.random() * Math.PI * 2;
      const spd = 1.6 + Math.random() * 4.4;
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(Math.cos(a) * spd, 2.2 + Math.random() * 4.2, Math.sin(a) * spd),
        rotVel: new THREE.Vector3(Math.random() * 9, Math.random() * 9, Math.random() * 9),
        life: 0,
        maxLife: 1.55 + Math.random() * 0.7,
        gravity: 12.5,
        shrink: false,
        bounce: true,
      });
    }
  }

  spawnShockwave(origin, colorHex = 0xffe494, maxRadius = 1.65) {
    const geo = new THREE.RingGeometry(0.18, 0.34, 28);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.85,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(geo, mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(origin.x, 0.04, origin.z);
    this.fxGroup.add(m);
    this.particles.push({
      mesh: m,
      vel: new THREE.Vector3(),
      rotVel: null,
      life: 0,
      maxLife: 0.42,
      gravity: 0,
      shrink: false,
      expandTo: maxRadius / 0.34,
      bounce: false,
    });
  }

  spawnSlashArc(origin, yaw, colorHex = 0xffe69a, tilt = 0.35) {
    const geo = new THREE.RingGeometry(0.68, 1.08, 24, 1, -Math.PI * 0.45, Math.PI * 0.9);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.92,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(geo, mat);
    m.position.set(origin.x, origin.y + 1.18, origin.z);
    m.rotation.set(Math.PI * 0.5 + tilt, yaw, 0);
    this.fxGroup.add(m);
    this.particles.push({
      mesh: m,
      vel: new THREE.Vector3(),
      rotVel: new THREE.Vector3(0, 0, 5.5),
      life: 0,
      maxLife: 0.28,
      gravity: 0,
      shrink: false,
      expandTo: 1.38,
      bounce: false,
    });
  }

  spawnBaguaRing(pos, tex, radius = 1.2) {
    const mat = new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(pos.x, 0.035, pos.z);
    return this.track(mesh);
  }

  spawnLightPillar(pos, colorHex, radius = 0.65, height = 10) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.75, radius, height, 20, 1, true), mat);
    mesh.position.set(pos.x, height * 0.5, pos.z);
    return this.track(mesh);
  }

  spawnLightningBolt(from, to, colorHex = 0x99dcff, duration = 0.28) {
    const pts = [];
    const segs = 14;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const p = new THREE.Vector3().lerpVectors(from, to, t);
      if (i > 0 && i < segs) {
        const amp = Math.sin(t * Math.PI) * 0.55;
        p.x += (Math.random() - 0.5) * amp;
        p.z += (Math.random() - 0.5) * amp;
      }
      pts.push(p);
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 1 });
    const line = new THREE.Line(geo, mat);
    this.fxGroup.add(line);
    this.particles.push({
      mesh: line,
      vel: new THREE.Vector3(),
      rotVel: null,
      life: 0,
      maxLife: duration,
      gravity: 0,
      shrink: false,
      bounce: false,
    });
  }

  // Helper returning a promise driven by elapsed real time that cleanly aborts if skipped
  animate(duration, fn, runToken) {
    return new Promise((resolve) => {
      if (runToken.cancelled) {
        resolve(false);
        return;
      }
      const start = performance.now();
      const step = (now) => {
        if (runToken.cancelled) {
          resolve(false);
          return;
        }
        const elapsed = (now - start) / 1000;
        const t = duration <= 0 ? 1 : Math.min(1, elapsed / duration);
        fn(t, elapsed);
        if (t >= 1) {
          resolve(true);
        } else {
          requestAnimationFrame(step);
        }
      };
      requestAnimationFrame(step);
    });
  }

  wait(sec, runToken) {
    return this.animate(sec, () => {}, runToken);
  }

  skipCurrent() {
    if (this.activeRun) {
      this.activeRun.cancelled = true;
    }
  }

  // Brief visceral impact freeze-frame (hitstop) used on heavy clashes & finishing blows
  async hitstop(pieces, sec, runToken) {
    for (const p of pieces) p?.setAnimSpeed?.(0.06);
    await this.wait(sec, runToken);
    for (const p of pieces) p?.setAnimSpeed?.(1.0);
  }

  // Smoothly slide a piece along a short combat lunge or knockback vector
  async slidePiece(piece, deltaVec, duration, runToken) {
    const start = piece.root.position.clone();
    const end = start.clone().add(deltaVec);
    await this.animate(duration, (t) => {
      const e = 1 - Math.pow(1 - t, 3);
      piece.root.position.lerpVectors(start, end, e);
    }, runToken);
  }

  // Spawn 6 orbiting glowing Taoist Bagua Talisman strips (八卦符箓) for Strategist spell!
  spawnTalismanSwarm(center, colorHex, count = 6) {
    const strips = [];
    const geo = new THREE.PlaneGeometry(0.16, 0.44);
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.88,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      });
      const m = this.track(new THREE.Mesh(geo, mat));
      const a = (i / count) * Math.PI * 2;
      m.position.set(center.x + Math.cos(a) * 0.95, 0.75 + (i % 2) * 0.35, center.z + Math.sin(a) * 0.95);
      strips.push({ mesh: m, a });
    }
    return strips;
  }

  // Smoothly turn + march (or cavalry leap) a piece from its current position to targetVec
  async movePieceTo(piece, targetVec, runToken, { jump = false, speed = 4.8 } = {}) {
    const startPos = piece.root.position.clone();
    const dist = startPos.distanceTo(targetVec);
    if (dist < 0.02) return true;

    const targetYaw = Math.atan2(targetVec.x - startPos.x, targetVec.z - startPos.z);
    const startYaw = piece.root.rotation.y;
    const dYaw = shortestAngle(startYaw, targetYaw);

    await this.animate(0.14, (t) => {
      piece.root.rotation.y = startYaw + dYaw * t;
    }, runToken);
    if (runToken.cancelled) return false;

    piece.setPose(jump ? "charge" : "walk");
    const isHeavy = piece.type === "r" || piece.type === "k";
    const dur = Math.max(0.36, Math.min(1.05, dist / (jump ? speed : Math.min(speed, 4.1))));
    // Match skeletal stride frequency to world travel speed so boots plant cleanly without sliding!
    const actualSpeed = dist / Math.max(0.01, dur);
    piece.setAnimSpeed(THREE.MathUtils.clamp(actualSpeed / (jump ? 4.4 : 2.65), 0.78, 1.55));
    let lastStep = 0;
    await this.animate(dur, (t, el) => {
      const e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      piece.root.position.lerpVectors(startPos, targetVec, e);
      if (jump) {
        piece.root.position.y = Math.sin(t * Math.PI) * 1.48;
      }
      if (el - lastStep > (jump ? 0.16 : 0.22)) {
        lastStep = el;
        audio.playStep(jump, isHeavy, audio.spatialPan(piece.root.position, 0));
      }
    }, runToken);

    piece.setAnimSpeed(1.0);
    piece.root.position.copy(targetVec);
    piece.root.position.y = 0;
    if (jump) this.spawnDust(targetVec, 0xcabca4, 10);
    piece.setPose("idle");
    return !runToken.cancelled;
  }

  async faceYaw(piece, targetYaw, dur, runToken) {
    const startYaw = piece.root.rotation.y;
    const d = shortestAngle(startYaw, targetYaw);
    await this.animate(dur, (t) => {
      piece.root.rotation.y = startYaw + d * t;
    }, runToken);
    piece.root.rotation.y = targetYaw;
  }

  // Non-capture move (including castling & Knight leap)
  async playMove(piece, toSq, rookMove = null) {
    const runToken = { cancelled: false };
    this.activeRun = runToken;
    const targetPos = squareToWorld(toSq);
    const isKnight = piece.type === "n";

    if (rookMove) {
      const rookTarget = squareToWorld(rookMove.to);
      await Promise.all([
        this.movePieceTo(piece, targetPos, runToken, { jump: false, speed: 4.5 }),
        this.movePieceTo(rookMove.piece, rookTarget, runToken, { jump: false, speed: 5.5 }),
      ]);
      await Promise.all([
        this.faceYaw(piece, piece.baseYaw, 0.18, runToken),
        this.faceYaw(rookMove.piece, rookMove.piece.baseYaw, 0.18, runToken),
      ]);
    } else {
      await this.movePieceTo(piece, targetPos, runToken, { jump: isKnight, speed: isKnight ? 5.6 : 5.0 });
      await this.faceYaw(piece, piece.baseYaw, 0.18, runToken);
    }

    // Ensure final placement even if skipped
    piece.root.position.copy(targetPos);
    piece.root.rotation.y = piece.baseYaw;
    piece.setPose("idle");
    if (rookMove) {
      rookMove.piece.root.position.copy(squareToWorld(rookMove.to));
      rookMove.piece.root.rotation.y = rookMove.piece.baseYaw;
      rookMove.piece.setPose("idle");
    }
    audio.playDrum(0.45, 96, audio.spatialPan(targetPos, 0));
    this.activeRun = null;
  }

  // Dramatic Archetype-Specific 3D Martial Arts Duel on Capture!
  // Unique choreography per piece (Pawn shield-bash + spear-thrust, Cavalry rearing halberd slam,
  // Strategist floating Bagua talisman array, Rook shield-ram + overhead Modao earth-splitter,
  // Queen blade-lock standoff + 360° Wuxia spinning cleave, King dragon-authority slash).
  async playDuel(attacker, defender, destSq, { closeUps = true, onShowSkip = null, onHideSkip = null, onClash = null } = {}) {
    const runToken = { cancelled: false };
    this.activeRun = runToken;
    const destPos = squareToWorld(destSq);
    const defPos = defender.root.position.clone();
    const attStart = attacker.root.position.clone();
    const panOf = (v, fb = 0) => audio.spatialPan(v, fb);
    let clashFired = false;
    const triggerClashVoice = () => {
      if (!clashFired && !runToken.cancelled) {
        clashFired = true;
        onClash?.();
      }
    };
    const isSpell = attacker.type === "b";
    const isKnight = attacker.type === "n";
    const isQueen = attacker.type === "q";
    const isRook = attacker.type === "r";
    const isKing = attacker.type === "k";
    const isPawn = attacker.type === "p";
    const isHeavy = isRook || isKing || isKnight;
    const isNobleDuel = isQueen || isKing || isRook || isKnight || ["q", "k", "r"].includes(defender.type);

    const dir = new THREE.Vector3().subVectors(defPos, attStart);
    const flatDist = Math.hypot(dir.x, dir.z) || 1;
    dir.y = 0;
    dir.normalize();

    const attYaw = Math.atan2(dir.x, dir.z);
    const defYaw = Math.atan2(-dir.x, -dir.z);
    const sidePerp = new THREE.Vector3(-dir.z, 0, dir.x);
    const slashCol = attacker.color === "w" ? 0xffe494 : 0xff5a34;
    const defSlashCol = defender.color === "w" ? 0xffe494 : 0xff5a34;

    onShowSkip?.();
    audio.setIntensity("duel");
    if (isNobleDuel) {
      audio.playWarHorn(attacker.color === "w" ? 130.8 : 110.0, 1.05, 0.16);
    }

    // Helper to frame low cinematic duel camera with smooth lateral/orbit angle
    const frameDuelCam = (angleOffset = 0, radius = 3.55, height = 1.82, dur = 0.55) => {
      if (!closeUps) return;
      const mid = isSpell
        ? attStart.clone().lerp(defPos, 0.56)
        : defPos.clone().addScaledVector(dir, -0.64);
      const ca = Math.cos(angleOffset);
      const sa = Math.sin(angleOffset);
      const camDir = sidePerp.clone().multiplyScalar(ca).addScaledVector(dir, -0.26 + sa);
      camDir.normalize();
      const camPos = mid.clone().addScaledVector(camDir, radius).add(new THREE.Vector3(0, height, 0));
      camPos.x = THREE.MathUtils.clamp(camPos.x, -9.8, 9.8);
      camPos.z = THREE.MathUtils.clamp(camPos.z, -9.2, 9.2);
      this.passScene.moveCameraTo(camPos, mid.clone().add(new THREE.Vector3(0, 1.18, 0)), dur);
    };

    frameDuelCam(0, 3.65, 1.9, 0.52);

    if (isSpell) {
      // === STRATEGIST BAGUA TALISMAN FORMATION DUEL (羽士八卦奇阵) ===
      await Promise.all([
        this.faceYaw(attacker, attYaw, 0.22, runToken),
        this.faceYaw(defender, defYaw, 0.22, runToken),
      ]);
      if (!runToken.cancelled) {
        attacker.setPose("ready");
        defender.setPose("ready");
        audio.playDrawBlade(panOf(attacker.root.position, 0.2));
        await this.wait(0.25, runToken);
      }
      if (!runToken.cancelled) {
        attacker.setPose("cast");
        defender.setPose("defend");
        audio.playSpell();

        const isW = attacker.color === "w";
        const fxCol = isW ? 0xffe084 : 0xff4b32;
        const ring = this.spawnBaguaRing(defPos, isW ? this.baguaGoldTex : this.baguaRedTex, 1.32);
        const pillar = this.spawnLightPillar(defPos, fxCol, 0.64, 8.2);
        const talismans = this.spawnTalismanSwarm(defPos, fxCol, 6);
        this.passScene.fxLight.color.setHex(fxCol);
        this.passScene.fxLight.position.set(defPos.x, 2.2, defPos.z);

        const staffPos = attacker.getWeaponWorldPosition();
        const orb = this.track(
          new THREE.Mesh(new THREE.SphereGeometry(0.18, 14, 10), new THREE.MeshBasicMaterial({ color: fxCol }))
        );
        orb.position.copy(staffPos);
        frameDuelCam(0.45, 3.4, 1.7, 0.7);

        await this.animate(0.68, (t) => {
          ring.material.opacity = Math.min(1, t * 1.5) * 0.94;
          ring.rotation.z = t * 2.8;
          // Curved ascending energy bolt from Bagua staff tip!
          orb.position.lerpVectors(staffPos, defPos.clone().add(new THREE.Vector3(0, 1.25, 0)), t);
          orb.position.y += Math.sin(t * Math.PI) * 0.75;
          for (const tl of talismans) {
            const ang = tl.a + t * 5.2;
            const r = 1.05 - t * 0.28;
            tl.mesh.position.set(defPos.x + Math.cos(ang) * r, 0.6 + t * 1.05 + Math.sin(ang * 2) * 0.18, defPos.z + Math.sin(ang) * r);
            tl.mesh.lookAt(defPos.x, tl.mesh.position.y, defPos.z);
          }
          this.passScene.fxLight.intensity = t * 18;
        }, runToken);
        this.untrack(orb);

        if (!runToken.cancelled) {
          audio.playPainGrunt(defender.type === "q", ["r", "k", "n"].includes(defender.type), panOf(defPos, 0));
          audio.playStone(false, panOf(defPos, 0));
          triggerClashVoice();
          this.passScene.addShake(0.2);
          this.spawnSparks(defPos.clone().add(new THREE.Vector3(0, 1.2, 0)), fxCol, 42, 5.4);
          this.spawnShockwave(defPos, fxCol, 2.0);
          this.spawnDust(defPos, isW ? 0xd9cfa8 : 0x7a5c54, 18);
          defender.setPose("stagger");

          await this.animate(0.95, (t) => {
            ring.rotation.z += 0.06;
            ring.material.opacity = (1 - t) * 0.94;
            pillar.material.opacity = Math.sin(t * Math.PI) * 0.68;
            pillar.scale.x = pillar.scale.z = 1 + t * 0.4;
            for (const tl of talismans) {
              tl.mesh.position.y += 0.03;
              tl.mesh.material.opacity = (1 - t) * 0.85;
            }
            defender.petrify(Math.min(1, t * 1.35));
            defender.root.position.y = Math.sin(t * Math.PI) * 0.34;
            this.passScene.fxLight.intensity = (1 - t) * 20;
          }, runToken);
        }

        if (!runToken.cancelled) {
          defender.setPose("fall");
          audio.playBodyFall(false, panOf(defPos, 0));
          await this.wait(0.42, runToken);
          defender.root.visible = false;
          this.passScene.addFallenStatue(defender);
          await this.movePieceTo(attacker, destPos, runToken, { jump: false, speed: 5.4 });
        }
      }
    } else {
      // === MELEE / CAVALRY MARTIAL ARTS DUEL (阵前兵器绝技交锋) ===
      const duelSpacing = isKnight ? 1.48 : 1.28;
      const duelSpot = flatDist > duelSpacing + 0.15 ? defPos.clone().addScaledVector(dir, -duelSpacing) : attStart.clone();
      if (isKnight) audio.playHorseNeigh(panOf(attacker.root.position, -0.2));

      await Promise.all([
        this.movePieceTo(attacker, duelSpot, runToken, { jump: isKnight, speed: isKnight ? 6.0 : 5.0 }),
        this.faceYaw(defender, defYaw, 0.28, runToken),
      ]);

      // Stage 1: Standoff & Weapon Unsheathe (亮兵对峙!)
      if (!runToken.cancelled) {
        await this.faceYaw(attacker, attYaw, 0.14, runToken);
        attacker.setPose("ready");
        defender.setPose("ready");
        audio.playDrawBlade(panOf(attacker.root.position, -0.2));
        this.spawnDust(duelSpot, 0xcabca4, 8);
        await this.wait(0.32, runToken);
      }

      // Stage 2: Archetype-Specific Opening Exchange!
      if (!runToken.cancelled) {
        if (isPawn || isRook) {
          // Shield-Bash Opening (举盾破防!)
          frameDuelCam(-0.28, 3.3, 1.65, 0.55);
          attacker.setPose("defend");
          await this.slidePiece(attacker, dir.clone().multiplyScalar(0.28), 0.18, runToken);
          if (!runToken.cancelled) {
            const bashPt = attacker.root.position.clone().lerp(defPos, 0.55).add(new THREE.Vector3(0, 1.15, 0));
            audio.playShieldBash(panOf(bashPt, 0));
            this.passScene.addShake(isRook ? 0.22 : 0.14);
            this.spawnSparks(bashPt, 0xffdf92, 24, 4.4);
            this.spawnShockwave(defPos, slashCol, 1.35);
            defender.setPose("stagger");
            await this.slidePiece(defender, dir.clone().multiplyScalar(0.18), 0.18, runToken);
            await this.wait(0.18, runToken);
          }
        } else if (isQueen) {
          // Iconic Locked-Blades Wuxia Standoff (双刃相交角力 — direct homage to preview.jpg!)
          frameDuelCam(-0.26, 3.15, 1.62, 0.45);
          attacker.setPose("attack");
          defender.setPose("defend");
          this.startWeaponTrail(attacker, slashCol, 0.40);
          audio.playWhoosh(false, panOf(attacker.root.position, -0.2));
          await this.wait(0.34, runToken);
          if (!runToken.cancelled) {
            const clashPt = attacker.getWeaponWorldPosition().lerp(defender.getWeaponWorldPosition(), 0.5);
            clashPt.y = THREE.MathUtils.clamp(clashPt.y, 1.05, 1.75);
            // Both Marshals lock crossed blades in trembling muscular tension while camera orbits!
            attacker.setPose("bladelock");
            defender.setPose("bladelock");
            audio.playClang(1.18, true, panOf(clashPt, 0));
            this.passScene.addShake(0.18);
            this.spawnSparks(clashPt, 0xffe89e, 42, 5.4);
            this.passScene.fxLight.color.setHex(0xffd87e);
            this.passScene.fxLight.position.copy(clashPt);
            this.passScene.fxLight.intensity = 20;
            frameDuelCam(0.62, 3.00, 1.56, 0.65);
            await this.hitstop([attacker, defender], 0.08, runToken);
            if (!runToken.cancelled) {
              await this.wait(0.24, runToken);
              if (!runToken.cancelled) {
                this.spawnSparks(clashPt, 0xffa858, 26, 4.2);
                audio.playClang(0.85, true, panOf(clashPt, 0));
                await this.wait(0.30, runToken);
              }
            }
            this.passScene.fxLight.intensity = 0;
          }
        } else if (isKnight) {
          // Dramatic Rearing Warhorse + Sweeping Crescent Halberd Clash!
          frameDuelCam(0.32, 3.85, 1.88, 0.5);
          attacker.setPose("attack");
          defender.setPose("defend");
          this.startWeaponTrail(attacker, slashCol, 0.48);
          audio.playHorseNeigh(panOf(attacker.root.position, -0.15));
          audio.playWhoosh(true, panOf(attacker.root.position, -0.2));
          await this.wait(0.42, runToken);
          if (!runToken.cancelled) {
            const clashPt = attacker.getWeaponWorldPosition().lerp(defPos.clone().add(new THREE.Vector3(0, 1.35, 0)), 0.45);
            audio.playClang(1.18, false, panOf(clashPt, 0));
            this.passScene.addShake(0.22);
            this.spawnSparks(clashPt, 0xffe69c, 36, 5.4);
            this.spawnShockwave(defPos, slashCol, 1.6);
            this.spawnDust(attacker.root.position, 0xcabca4, 14);
            defender.setPose("parryimpact");
            await this.hitstop([attacker, defender], 0.06, runToken);
            await this.wait(0.26, runToken);
          }
        } else {
          // King / Standard Whip-Eased Opening Blade Exchange
          frameDuelCam(0.28, 3.45, 1.72, 0.5);
          attacker.setPose("attack");
          defender.setPose("defend");
          this.startWeaponTrail(attacker, slashCol, 0.42);
          audio.playWhoosh(isHeavy, panOf(attacker.root.position, -0.15));
          await this.wait(0.35, runToken);
          if (!runToken.cancelled) {
            const clashPt = attacker.getWeaponWorldPosition().lerp(defPos.clone().add(new THREE.Vector3(0, 1.28, 0)), 0.45);
            audio.playClang(1.08, false, panOf(clashPt, 0));
            this.passScene.addShake(0.16);
            this.spawnSparks(clashPt, 0xffe494, 34, 5.0);
            defender.setPose("parryimpact");
            await this.hitstop([attacker, defender], 0.05, runToken);
            await this.wait(0.28, runToken);
          }
        }
      }

      // Stage 3: Defender Desperate Counter-Riposte Deflected by Attacker (ParryImpact!)
      if (isNobleDuel && !runToken.cancelled) {
        defender.setPose("attack2");
        attacker.setPose("defend");
        this.startWeaponTrail(defender, defSlashCol, 0.42);
        audio.playWhoosh(false, panOf(defPos, 0.25));
        await this.wait(0.35, runToken);
        if (!runToken.cancelled) {
          const clashPt = defender.getWeaponWorldPosition().lerp(attacker.getWeaponWorldPosition(), 0.5);
          clashPt.y = THREE.MathUtils.clamp(clashPt.y, 1.0, 1.7);
          audio.playClang(0.98, false, panOf(clashPt, 0.15));
          attacker.setPose("parryimpact");
          this.passScene.addShake(0.14);
          this.spawnSparks(clashPt, 0xffbe6e, 32, 4.8);
          await this.hitstop([attacker, defender], 0.05, runToken);
          await this.wait(0.24, runToken);
        }
      }

      // Stage 4: Archetype-Specific Decisive Coup de Grâce with Live 3D Weapon Ribbon Trail!
      if (!runToken.cancelled) {
        frameDuelCam(isQueen ? -0.42 : 0.48, isKnight ? 3.7 : 3.2, 1.68, 0.42);
        const finishClip = isQueen
          ? "spinslash"
          : isRook || isKing
            ? "heavyslam"
            : isPawn
              ? "thrust"
              : "attack";
        const windupSec = finishClip === "heavyslam" ? 0.47 : finishClip === "spinslash" ? 0.40 : finishClip === "thrust" ? 0.38 : 0.44;

        attacker.setPose(finishClip);
        this.startWeaponTrail(attacker, slashCol, windupSec + 0.18);
        audio.playBattleCry(isQueen, panOf(attacker.root.position, -0.12));
        audio.playWhoosh(true, panOf(attacker.root.position, -0.1));
        this.spawnSlashArc(attacker.root.position, attYaw, slashCol, finishClip === "spinslash" ? 0.08 : -0.48);
        if (finishClip === "spinslash") {
          setTimeout(() => {
            if (!runToken.cancelled) this.spawnSlashArc(attacker.root.position, attYaw + Math.PI, slashCol, -0.08);
          }, 160);
        }
        await this.wait(windupSec, runToken);
      }

      if (!runToken.cancelled) {
        const hitPt = attacker.getWeaponWorldPosition().lerp(defPos.clone().add(new THREE.Vector3(0, 1.24, 0)), 0.55);
        audio.playClang(1.38, false, panOf(hitPt, 0));
        audio.playPainGrunt(defender.type === "q", ["r", "k", "n"].includes(defender.type), panOf(defPos, 0));
        triggerClashVoice();
        this.passScene.addShake(isHeavy ? 0.32 : 0.24);
        this.spawnSparks(hitPt, slashCol, 52, 6.4);
        this.spawnShockwave(defPos, slashCol, isHeavy ? 2.2 : 1.75);
        this.passScene.fxLight.color.setHex(slashCol);
        this.passScene.fxLight.position.copy(hitPt);
        this.passScene.fxLight.intensity = 24;

        // Crisp 65ms cinematic martial arts hitstop before 4-stage collapse!
        await this.hitstop([attacker, defender], 0.065, runToken);

        if (!runToken.cancelled) {
          defender.setPose("fall");
          audio.playBodyFall(isHeavy || ["r", "k", "n"].includes(defender.type), panOf(defPos, 0));
          audio.playStone(false, panOf(defPos, 0));
          this.spawnDust(defPos, 0xb8aa94, 24);

          // Petrify fallen warrior into ancient Qin terracotta across their 1.05s knee-buckle -> collapse!
          await this.animate(1.02, (t) => {
            defender.petrify(Math.min(1, t * 1.15));
            this.passScene.fxLight.intensity = (1 - t) * 24;
          }, runToken);

          if (!runToken.cancelled) {
            defender.root.visible = false;
            this.passScene.addFallenStatue(defender);
            await this.movePieceTo(attacker, destPos, runToken, { jump: false, speed: 4.8 });
            if (!runToken.cancelled && isNobleDuel) {
              // Brief heroic victory flourish!
              attacker.setPose("victory");
              await this.wait(0.62, runToken);
            }
          }
        }
      }
    }

    // Finalize state cleanly (handles both normal completion AND user Skip!)
    attacker.setAnimSpeed(1.0);
    defender.setAnimSpeed(1.0);
    this.clearTemp();
    audio.setIntensity("battle");
    onHideSkip?.();
    if (defender.root.visible) {
      defender.petrify(1);
      defender.root.visible = false;
      this.passScene.addFallenStatue(defender);
    }
    attacker.root.position.copy(destPos);
    attacker.root.rotation.y = attacker.baseYaw;
    attacker.setPose("idle");

    if (closeUps) {
      this.passScene.resetCamera(0.7);
    }
    this.activeRun = null;
  }

  // === ALL 7 CHECKMATE FINISHING MOVES (终局绝杀演出) ===
  async playFinisher(finisherKey, loserKing, winnerColor, { onShowSkip = null, onHideSkip = null } = {}) {
    const runToken = { cancelled: false };
    this.activeRun = runToken;
    onShowSkip?.();

    const pos = loserKing.root.position.clone();
    const pan = audio.spatialPan(pos, 0);
    const isWhiteWin = winnerColor === "w";
    const key = finisherKey === "auto" ? (isWhiteWin ? "heaven" : "abyss") : finisherKey;

    // Frame dramatic low hero shot on the defeated Emperor
    const camOff = new THREE.Vector3(2.8, 2.2, isWhiteWin ? 3.8 : -3.8);
    const camPos = pos.clone().add(camOff);
    camPos.x = THREE.MathUtils.clamp(camPos.x, -9.5, 9.5);
    camPos.z = THREE.MathUtils.clamp(camPos.z, -9.2, 9.2);
    this.passScene.moveCameraTo(camPos, pos.clone().add(new THREE.Vector3(0, 1.25, 0)), 0.75);
    await this.wait(0.65, runToken);

    if (!runToken.cancelled) {
      if (key === "surrender") {
        // 1. 解甲归降 (The Surrender)
        audio.playDrum(0.9, 64, pan);
        loserKing.setPose("kneel");
        await this.wait(1.3, runToken);
      } else if (key === "heaven") {
        // 2a. 天命金柱 (Imperial Golden Judgment — White Auto)
        audio.playSpell();
        const ring = this.spawnBaguaRing(pos, this.baguaGoldTex, 1.65);
        const pillar = this.spawnLightPillar(pos, 0xffe494, 0.85, 13);
        const core = this.spawnLightPillar(pos, 0xffffff, 0.3, 13);
        this.passScene.fxLight.color.setHex(0xffdf86);
        this.passScene.fxLight.position.set(pos.x, 3.0, pos.z);

        await this.animate(2.2, (t) => {
          ring.material.opacity = Math.sin(t * Math.PI) * 0.95;
          ring.rotation.z = t * 3.2;
          pillar.material.opacity = Math.sin(t * Math.PI) * 0.58;
          core.material.opacity = Math.sin(t * Math.PI) * 0.42;
          loserKing.root.position.y = Math.sin(Math.min(1, t * 1.15) * Math.PI * 0.5) * 0.85;
          loserKing.petrify(Math.min(1, t * 1.25));
          this.passScene.fxLight.intensity = Math.sin(t * Math.PI) * 28;
        }, runToken);
        if (!runToken.cancelled) {
          audio.playStone(true, pan);
          this.passScene.addShake(0.28);
          this.spawnSparks(pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xffe896, 65, 6.2);
          loserKing.root.visible = false;
          await this.wait(0.85, runToken);
        }
      } else if (key === "abyss") {
        // 2b. 玄墨深渊 (Obsidian Abyssal Seal — Black Auto)
        audio.playDrum(1.0, 52, pan);
        this.passScene.setAtmosphere({ fogTint: 0x160912, bgHex: 0x0e060b, exposure: 0.92, moonIntensity: 0.7, warmIntensity: 0.35 });
        const ring = this.spawnBaguaRing(pos, this.baguaRedTex, 1.7);
        const pillar = this.spawnLightPillar(pos, 0x9c1828, 0.95, 9);
        this.passScene.fxLight.color.setHex(0xe82a38);
        this.passScene.fxLight.position.set(pos.x, 1.2, pos.z);

        await this.animate(2.1, (t) => {
          ring.material.opacity = Math.min(1, t * 2) * (1 - Math.max(0, (t - 0.78) / 0.22));
          ring.rotation.z = -t * 3.0;
          pillar.material.opacity = Math.sin(t * Math.PI) * 0.45;
          loserKing.root.position.y = -Math.pow(t, 2) * 2.5;
          loserKing.root.rotation.y += 0.03;
          this.passScene.fxLight.intensity = Math.sin(t * Math.PI) * 24;
        }, runToken);
        if (!runToken.cancelled) {
          audio.playStone(true);
          this.passScene.addShake(0.26);
          this.spawnSparks(pos.clone().add(new THREE.Vector3(0, 0.4, 0)), 0xff4636, 52, 5.5);
          this.spawnDust(pos, 0x3b1b1e, 24);
          loserKing.root.visible = false;
          await this.wait(0.85, runToken);
        }
      } else if (key === "terracotta") {
        // 3. 陶俑碎甲 (Shattered Terracotta — Unlocked by Lv 1 Lu Yuan)
        audio.playStone(false);
        this.spawnDust(pos, 0xc9b99d, 18);
        await this.animate(1.15, (t) => {
          loserKing.petrify(t);
          loserKing.root.position.x = pos.x + Math.sin(t * 48) * 0.03 * t;
        }, runToken);
        if (!runToken.cancelled) {
          // 3 cracking tremors
          for (let c = 0; c < 3 && !runToken.cancelled; c++) {
            audio.playClang(0.55);
            this.spawnSparks(pos.clone().add(new THREE.Vector3(0, 0.9 + c * 0.3, 0)), 0xffb85c, 12, 2.5);
            this.passScene.addShake(0.1);
            await this.wait(0.24, runToken);
          }
        }
        if (!runToken.cancelled) {
          audio.playStone(true);
          this.passScene.addShake(0.36);
          loserKing.root.visible = false;
          this.spawnStoneShards(pos, loserKing.color === "w" ? 0xc6b89e : 0x70685e, 54);
          this.spawnDust(pos, 0xbfb39d, 26);
          await this.wait(1.3, runToken);
        }
      } else if (key === "thunder") {
        // 4. 九霄惊雷 (Heavenly Thunder — Unlocked by Lv 2 Huo Meng)
        this.passScene.setAtmosphere({ fogTint: 0x09111f, bgHex: 0x060b14, exposure: 0.86, moonIntensity: 0.55, warmIntensity: 0.25 });
        const sky = (x, z) => new THREE.Vector3(x + (Math.random() - 0.5) * 2.5, 13.5, z + (Math.random() - 0.5) * 2.5);

        // 2 warning strikes around the Emperor
        for (const [ox, oz] of [[-1.6, 1.1], [1.5, -1.2]]) {
          if (runToken.cancelled) break;
          const strikePt = new THREE.Vector3(pos.x + ox, 0.05, pos.z + oz);
          this.spawnLightningBolt(sky(strikePt.x, strikePt.z), strikePt, 0x8ed6ff, 0.28);
          audio.playThunder();
          this.passScene.addShake(0.18);
          this.spawnSparks(strikePt, 0x99e0ff, 20, 4.5);
          this.passScene.fxLight.color.setHex(0x8ed8ff);
          this.passScene.fxLight.position.set(strikePt.x, 2.5, strikePt.z);
          this.passScene.fxLight.intensity = 32;
          await this.wait(0.14, runToken);
          this.passScene.fxLight.intensity = 0;
          await this.wait(0.42, runToken);
        }
        // Main devastating thunderbolt!
        if (!runToken.cancelled) {
          const hitPt = pos.clone().add(new THREE.Vector3(0, 1.2, 0));
          for (let b = 0; b < 3; b++) {
            this.spawnLightningBolt(sky(pos.x, pos.z), hitPt, b === 0 ? 0xffffff : 0x7accff, 0.45);
          }
          audio.playThunder();
          audio.playStone(true);
          this.passScene.addShake(0.42);
          this.spawnSparks(hitPt, 0xb8ecff, 62, 6.8);
          this.passScene.fxLight.color.setHex(0xbbe8ff);
          this.passScene.fxLight.position.copy(hitPt);
          this.passScene.fxLight.intensity = 55;
          loserKing.setPose("fall");
          loserKing.petrify(1);
          await this.animate(0.95, (t) => {
            this.passScene.fxLight.intensity = Math.pow(1 - t, 2) * 55;
          }, runToken);
          await this.wait(0.65, runToken);
        }
      } else if (key === "blades") {
        // 5. 万剑归宗 (Ring of Ten Thousand Blades — Unlocked by Lv 3 Shen Wusheng)
        audio.playSpell();
        const ring = this.spawnBaguaRing(pos, isWhiteWin ? this.baguaGoldTex : this.baguaRedTex, 1.75);
        const bladeCol = isWhiteWin ? 0xffe494 : 0xff624a;
        const swordCount = 9;
        const swords = [];
        for (let i = 0; i < swordCount; i++) {
          const g = new THREE.Group();
          const bMat = new THREE.MeshBasicMaterial({ color: bladeCol });
          const guardMat = new THREE.MeshBasicMaterial({ color: 0xe2b85c });
          const blade = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.15, 0.02), bMat);
          blade.position.y = 0.2;
          g.add(blade);
          const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.045, 0.05), guardMat);
          guard.position.y = -0.36;
          g.add(guard);
          this.track(g);
          swords.push(g);
        }

        // Orbit & rise around the Emperor
        await this.animate(1.5, (t) => {
          ring.material.opacity = Math.min(1, t * 2) * 0.88;
          ring.rotation.z = t * 2.5;
          for (let i = 0; i < swordCount; i++) {
            const a = (i / swordCount) * Math.PI * 2 + t * 3.4;
            const r = 2.05;
            swords[i].position.set(pos.x + Math.cos(a) * r, 0.9 + t * 1.45, pos.z + Math.sin(a) * r);
            swords[i].lookAt(pos.x, 1.0, pos.z);
            swords[i].rotateX(Math.PI / 2);
          }
        }, runToken);

        // Converge inward simultaneously!
        if (!runToken.cancelled) {
          audio.playWhoosh();
          const starts = swords.map((s) => s.position.clone());
          const center = pos.clone().add(new THREE.Vector3(0, 1.05, 0));
          await this.animate(0.24, (t) => {
            for (let i = 0; i < swordCount; i++) {
              swords[i].position.lerpVectors(starts[i], center, t);
            }
          }, runToken);
          if (!runToken.cancelled) {
            audio.playClang(1.3);
            this.passScene.addShake(0.32);
            this.spawnSparks(center, bladeCol, 68, 6.4);
            loserKing.setPose("fall");
            loserKing.petrify(1);
            await this.wait(0.85, runToken);
          }
        }
      } else if (key === "legion") {
        // 6. 英魂归阵 (March of the Terracotta Fallen — Unlocked by Lv 4 Yue Zhen)
        audio.playDrum(0.95, 58);
        const ring = this.spawnBaguaRing(pos, this.baguaJadeTex, 1.85);
        const ghosts = [];
        const ghostCount = 5;
        for (let i = 0; i < ghostCount; i++) {
          const clone = loserKing.toStatueClone();
          const a = (i / ghostCount) * Math.PI * 2;
          clone.root.position.set(pos.x + Math.cos(a) * 1.9, -2.0, pos.z + Math.sin(a) * 1.9);
          clone.root.lookAt(pos.x, 0, pos.z);
          this.track(clone.root);
          this.tempDisposables.push(clone);
          ghosts.push({ obj: clone.root, a });
        }

        await this.animate(1.6, (t) => {
          ring.material.opacity = Math.sin(t * Math.PI) * 0.85;
          ring.rotation.z = -t * 1.6;
          for (const g of ghosts) {
            const r = 1.9 - t * 0.55;
            g.obj.position.set(pos.x + Math.cos(g.a) * r, -2.0 + Math.min(1, t * 1.4) * 2.0, pos.z + Math.sin(g.a) * r);
          }
          loserKing.petrify(t);
        }, runToken);
        if (!runToken.cancelled) {
          audio.playStone(true);
          this.passScene.addShake(0.28);
          this.spawnDust(pos, 0x76c9a8, 28);
          this.spawnSparks(pos.clone().add(new THREE.Vector3(0, 1.0, 0)), 0x62e8b6, 44, 4.5);
          loserKing.setPose("kneel");
          await this.wait(1.0, runToken);
        }
      } else if (key === "dawn") {
        // 7. 金乌破晓 (Imperial Dawn — Unlocked by Lv 5 King Xuanwu)
        audio.playFanfare(true);
        const pillar = this.spawnLightPillar(pos, 0xffd578, 1.4, 15);
        this.passScene.fxLight.color.setHex(0xffc966);
        this.passScene.fxLight.position.set(pos.x, 4.0, pos.z);

        await this.animate(2.4, (t) => {
          // Shift entire mountain pass atmosphere from midnight to golden sunrise!
          const rBg = Math.round(THREE.MathUtils.lerp(11, 88, t));
          const gBg = Math.round(THREE.MathUtils.lerp(18, 52, t));
          const bBg = Math.round(THREE.MathUtils.lerp(32, 34, t));
          const bgHex = (rBg << 16) | (gBg << 8) | bBg;
          this.passScene.setAtmosphere({
            bgHex,
            fogTint: bgHex,
            exposure: 1.18 + t * 0.42,
            moonIntensity: 1.55 + t * 1.2,
            warmIntensity: 0.85 + t * 2.1,
          });
          pillar.material.opacity = Math.sin(t * Math.PI) * 0.55;
          loserKing.root.position.y = t * 0.9;
          loserKing.petrify(Math.min(1, t * 1.3));
          this.passScene.fxLight.intensity = Math.sin(t * Math.PI) * 30;
          if (Math.random() < 0.35) {
            this.spawnSparks(pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.5 + Math.random() * 1.4, (Math.random() - 0.5) * 0.8)), 0xffe394, 3, 2.2);
          }
        }, runToken);
        if (!runToken.cancelled) {
          this.spawnSparks(pos.clone().add(new THREE.Vector3(0, 1.4, 0)), 0xffe89e, 75, 5.2);
          loserKing.root.visible = false;
          await this.wait(1.0, runToken);
        }
      }
    }

    // Cleanup & restore normal pass atmosphere smoothly
    this.clearTemp();
    onHideSkip?.();
    if (key !== "dawn") {
      this.passScene.setAtmosphere({ fogTint: 0x0c1424, bgHex: 0x0a111f, exposure: 1.2, moonIntensity: 1.65, warmIntensity: 1.15 });
    }
    this.passScene.resetCamera(0.95);
    this.activeRun = null;
  }

  update(dt) {
    // Update live 3D WeaponTip luminous blade trails!
    for (let i = this.trails.length - 1; i >= 0; i--) {
      const tr = this.trails[i];
      tr.age += dt;
      if (tr.age >= tr.duration + tr.fadeOut) {
        this.fxGroup.remove(tr.mesh);
        tr.geo.dispose();
        tr.mat.dispose();
        this.trails.splice(i, 1);
        continue;
      }
      if (tr.age <= tr.duration && tr.piece) {
        const tip = tr.piece.getWeaponWorldPosition();
        const base = tr.piece.getWeaponBaseWorldPosition();
        // Pull base 32% toward tip so the glowing trail hugs the blade steel rather than the wooden shaft!
        base.lerp(tip, 0.34);
        tr.samples.unshift({ base, tip });
        if (tr.samples.length > tr.maxPts) tr.samples.pop();
      }
      const n = tr.samples.length;
      if (n >= 2) {
        const posArr = tr.geo.attributes.position.array;
        const colArr = tr.geo.attributes.color.array;
        const fade = tr.age > tr.duration ? Math.max(0, 1 - (tr.age - tr.duration) / tr.fadeOut) : 1.0;
        for (let k = 0; k < n; k++) {
          const s = tr.samples[k];
          const w = (1 - k / (n - 1)) * fade;
          const idx = k * 6;
          posArr[idx] = s.tip.x;
          posArr[idx + 1] = s.tip.y;
          posArr[idx + 2] = s.tip.z;
          posArr[idx + 3] = s.base.x;
          posArr[idx + 4] = s.base.y;
          posArr[idx + 5] = s.base.z;
          // Bright luminous edge at WeaponTip fading softly inward toward blade root
          colArr[idx] = tr.col.r * w;
          colArr[idx + 1] = tr.col.g * w;
          colArr[idx + 2] = tr.col.b * w;
          colArr[idx + 3] = tr.col.r * w * 0.25;
          colArr[idx + 4] = tr.col.g * w * 0.25;
          colArr[idx + 5] = tr.col.b * w * 0.25;
        }
        tr.geo.attributes.position.needsUpdate = true;
        tr.geo.attributes.color.needsUpdate = true;
        tr.geo.setDrawRange(0, (n - 1) * 6);
      }
    }

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        this.fxGroup.remove(p.mesh);
        if (p.mesh.geometry && p.mesh.geometry !== this.sparkGeo && p.mesh.geometry !== this.shardGeo && p.mesh.geometry !== this.dustGeo) {
          p.mesh.geometry.dispose();
        }
        p.mesh.material?.dispose?.();
        this.particles.splice(i, 1);
        continue;
      }
      const u = p.life / p.maxLife;
      p.vel.y -= p.gravity * dt;
      p.mesh.position.addScaledVector(p.vel, dt);
      if (p.bounce && p.mesh.position.y < 0.06) {
        p.mesh.position.y = 0.06;
        p.vel.y = Math.abs(p.vel.y) * 0.36;
        p.vel.x *= 0.72;
        p.vel.z *= 0.72;
      }
      if (p.rotVel) {
        p.mesh.rotation.x += p.rotVel.x * dt;
        p.mesh.rotation.y += p.rotVel.y * dt;
        p.mesh.rotation.z += p.rotVel.z * dt;
      }
      if (p.expandTo) {
        const sc = 1 + (p.expandTo - 1) * (1 - Math.pow(1 - u, 2));
        p.mesh.scale.setScalar(sc);
      }
      if (p.shrink) p.mesh.scale.setScalar(Math.max(0.01, 1 - u));
      if (p.grow) p.mesh.scale.multiplyScalar(1 + dt * 1.1);
      if (p.mesh.material && "opacity" in p.mesh.material) {
        p.mesh.material.opacity = Math.max(0, (p.grow ? 0.52 : 1) * (1 - u));
      }
    }
  }
}
