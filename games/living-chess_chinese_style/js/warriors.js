// Articulated 3D ancient Chinese military chess pieces (White: Jade & Gold Imperial Army; Black: Obsidian & Crimson Iron Legion)
// Each piece has articulated limbs/weapons/cape (plus articulated warhorse for Cavalry/Knight),
// smooth procedural animation states (idle, walk, charge, attack, cast, defend, stagger, fall, kneel, statue),
// and real-time petrification into ancient terracotta / carved stone statues.

import * as THREE from "three";
import { createBrocadeTexture, createLamellarTexture, createTerracottaTexture } from "./textures.js";

let sharedKit = null;

export function getWarriorKit() {
  if (sharedKit) return sharedKit;
  const lamellar = createLamellarTexture(303);
  const brocade = createBrocadeTexture(404);
  const terracotta = createTerracottaTexture(606);

  const std = (color, metalness, roughness, tex = null, extra = {}) => {
    const m = new THREE.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      ...extra,
    });
    if (tex) {
      m.map = tex.map;
      m.normalMap = tex.normalMap;
      m.normalScale = new THREE.Vector2(0.85, 0.85);
    }
    return m;
  };

  sharedKit = {
    box: new THREE.BoxGeometry(1, 1, 1),
    sph: new THREE.SphereGeometry(1, 16, 12),
    cyl: new THREE.CylinderGeometry(1, 1, 1, 14),
    cone: new THREE.ConeGeometry(1, 1, 12),
    torus: new THREE.TorusGeometry(1, 0.14, 10, 24),
    terracottaTex: terracotta,
    // White Army: White-Jade & Gilded Ming/Tang Imperial Guard
    w: {
      armor: std(0xf2e3c2, 0.72, 0.3, lamellar),
      armorPlate: std(0xdfb863, 0.78, 0.26, lamellar),
      robe: std(0xf6f0e3, 0.05, 0.78, brocade),
      accent: std(0x1f6249, 0.08, 0.68, brocade),
      gold: std(0xecc66c, 0.84, 0.24),
      blade: std(0xf4f8fc, 0.9, 0.16),
      glowBlade: std(0xfff5cf, 0.45, 0.22, null, { emissive: 0xffd778, emissiveIntensity: 0.75 }),
      skin: std(0xd9ae89, 0.02, 0.56),
      hair: std(0x1d1714, 0.08, 0.72),
      wood: std(0x6e4124, 0.06, 0.65),
      plume: std(0xc9352a, 0.06, 0.66),
      horse: std(0xefe8d8, 0.08, 0.58),
      base: std(0xe8dfc8, 0.12, 0.42),
      baseRing: std(0xdcb25a, 0.8, 0.28),
      gem: std(0x3ad49a, 0.2, 0.2, null, { emissive: 0x249c70, emissiveIntensity: 0.9 }),
      statueColor: new THREE.Color(0xb6a892),
    },
    // Black Army: Obsidian & Vermilion Northern Iron Legion
    b: {
      armor: std(0x282d36, 0.76, 0.34, lamellar),
      armorPlate: std(0x413235, 0.74, 0.32, lamellar),
      robe: std(0x6d1818, 0.06, 0.76, brocade),
      accent: std(0xb32620, 0.1, 0.64, brocade),
      gold: std(0xc98a42, 0.78, 0.3),
      blade: std(0xd2dde6, 0.9, 0.2),
      glowBlade: std(0xffc9b0, 0.5, 0.25, null, { emissive: 0xe64026, emissiveIntensity: 0.7 }),
      skin: std(0xc89e7e, 0.02, 0.58),
      hair: std(0x111014, 0.08, 0.7),
      wood: std(0x321c15, 0.08, 0.68),
      plume: std(0xe63a28, 0.06, 0.62, null, { emissive: 0x541008, emissiveIntensity: 0.35 }),
      horse: std(0x1e2026, 0.14, 0.54),
      base: std(0x1d1d22, 0.22, 0.44),
      baseRing: std(0xc84232, 0.68, 0.32, null, { emissive: 0x4e120c, emissiveIntensity: 0.35 }),
      gem: std(0xff4c36, 0.2, 0.2, null, { emissive: 0xd92818, emissiveIntensity: 1.0 }),
      statueColor: new THREE.Color(0x686159),
    },
  };
  return sharedKit;
}

function addMesh(parent, geo, mat, x, y, z, sx = 1, sy = 1, sz = 1, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}

export class WarriorPiece {
  constructor(type, color, square = null) {
    this.type = type; // p, n, b, r, q, k
    this.color = color; // w, b
    this.square = square;
    this.kit = getWarriorKit();
    this.pal = this.kit[color];
    this.root = new THREE.Group();
    this.root.userData.piece = this;

    // Facing: White (+Z or -Z? Board ranks: rank 1 is at +Z, rank 8 is at -Z.
    // White faces -Z (toward rank 8, ry = Math.PI if front is +Z). We build warriors facing +Z so ry=PI faces -Z!)
    this.baseYaw = color === "w" ? Math.PI : 0;
    this.root.rotation.y = this.baseYaw;

    this.rig = new THREE.Group();
    this.root.add(this.rig);

    this.parts = {
      hips: null,
      torso: null,
      head: null,
      leftArm: null,
      rightArm: null,
      leftLeg: null,
      rightLeg: null,
      cape: null,
      horse: null,
      horseLegs: [],
      weaponTip: null,
      orb: null,
    };

    this.pose = "idle";
    this.poseTime = 0;
    this.phaseSeed = Math.random() * Math.PI * 2;
    this.petrifyAmount = 0;
    this.petrifyMaterials = null;
    this.scaleFactor = { p: 0.72, n: 0.78, b: 0.86, r: 0.88, q: 0.94, k: 1.0 }[type] || 0.82;

    this.buildBase();
    if (type === "n") {
      this.buildCavalry();
    } else {
      this.buildHumanoid();
    }

    // Tag all meshes so raycasting finds the owning piece immediately
    this.root.traverse((obj) => {
      if (obj.isMesh) obj.userData.piece = this;
    });
  }

  buildBase() {
    const k = this.kit;
    const p = this.pal;
    const r = this.type === "k" || this.type === "q" ? 0.56 : this.type === "r" || this.type === "n" ? 0.54 : 0.48;
    addMesh(this.root, k.cyl, p.base, 0, 0.06, 0, r, 0.12, r);
    const ring = addMesh(this.root, k.torus, p.baseRing, 0, 0.12, 0, r * 0.94, r * 0.94, r * 0.55, Math.PI / 2, 0, 0);
    ring.castShadow = false;
    this.rig.position.y = 0.12;
  }

  buildHumanoid() {
    const k = this.kit;
    const p = this.pal;
    const s = this.scaleFactor;
    const isQueen = this.type === "q";
    const isKing = this.type === "k";
    const isRook = this.type === "r";
    const isBishop = this.type === "b";
    const isPawn = this.type === "p";

    const hips = new THREE.Group();
    hips.position.y = 0.78 * s;
    this.rig.add(hips);
    this.parts.hips = hips;

    // Legs
    const legSpread = isRook ? 0.17 * s : 0.13 * s;
    const buildLeg = (side) => {
      const leg = new THREE.Group();
      leg.position.set(side * legSpread, 0, 0);
      hips.add(leg);
      addMesh(leg, k.cyl, p.robe, 0, -0.22 * s, 0, 0.1 * s, 0.42 * s, 0.1 * s);
      // Greave (护胫)
      addMesh(leg, k.cyl, p.armor, 0, -0.52 * s, 0.01 * s, 0.08 * s, 0.34 * s, 0.085 * s);
      // War boot (战靴)
      addMesh(leg, k.box, p.wood, 0, -0.71 * s, 0.05 * s, 0.14 * s, 0.12 * s, 0.25 * s);
      return leg;
    };
    this.parts.leftLeg = buildLeg(-1);
    this.parts.rightLeg = buildLeg(1);

    // Battle Skirt / Lamellar Tassets (甲裙 / 战袍下摆)
    if (isQueen || isBishop || isKing) {
      addMesh(hips, k.cone, p.robe, 0, -0.34 * s, 0, (isQueen ? 0.36 : 0.33) * s, 0.74 * s, (isQueen ? 0.34 : 0.31) * s);
      addMesh(hips, k.box, p.accent, 0, -0.28 * s, 0.19 * s, 0.18 * s, 0.52 * s, 0.04 * s);
    } else {
      for (const side of [-1, 1]) {
        addMesh(hips, k.box, p.armorPlate, side * 0.19 * s, -0.18 * s, 0, 0.05 * s, 0.34 * s, 0.24 * s, 0, 0, side * 0.14);
      }
      addMesh(hips, k.box, p.accent, 0, -0.22 * s, 0.15 * s, 0.2 * s, 0.42 * s, 0.04 * s);
    }

    // Waist belt + imperial buckle (革带与玉扣)
    addMesh(hips, k.cyl, p.accent, 0, 0.06 * s, 0, 0.22 * s, 0.11 * s, 0.18 * s);
    addMesh(hips, k.box, p.gold, 0, 0.06 * s, 0.18 * s, 0.12 * s, 0.1 * s, 0.04 * s);

    // Torso
    const torso = new THREE.Group();
    torso.position.y = 0.08 * s;
    hips.add(torso);
    this.parts.torso = torso;

    const chestW = isRook ? 0.52 * s : isQueen ? 0.36 * s : isKing ? 0.46 * s : 0.42 * s;
    const chestH = 0.56 * s;
    const chestD = isRook ? 0.34 * s : 0.28 * s;
    addMesh(torso, k.box, isBishop ? p.robe : p.armor, 0, chestH * 0.5, 0, chestW, chestH, chestD);

    // Gilded cross-sash & Heart-protecting mirror (护心宝镜)
    if (!isPawn) {
      const mirror = addMesh(torso, k.cyl, p.gold, 0, chestH * 0.58, chestD * 0.52, 0.11 * s, 0.035 * s, 0.11 * s, Math.PI / 2, 0, 0);
      mirror.castShadow = false;
    }
    if (isBishop) {
      // Diagonal Taoist/Strategist Bagua stole
      addMesh(torso, k.box, p.accent, 0, chestH * 0.5, chestD * 0.52, 0.12 * s, chestH * 0.96, 0.03 * s, 0, 0, 0.42);
    }

    // Flowing war cape (战袍披风)
    if (isKing || isQueen || isBishop || isRook) {
      const cape = new THREE.Group();
      cape.position.set(0, chestH * 0.92, -chestD * 0.48);
      torso.add(cape);
      const capeW = isKing ? 0.54 * s : isQueen ? 0.48 * s : 0.42 * s;
      const capeH = (isKing ? 1.18 : 1.05) * s;
      addMesh(cape, k.box, isKing || isQueen ? p.accent : p.robe, 0, -capeH * 0.5, -0.04 * s, capeW, capeH, 0.035 * s, 0.1, 0, 0);
      addMesh(cape, k.box, p.gold, 0, -capeH + 0.03 * s, -0.08 * s, capeW * 1.02, 0.05 * s, 0.04 * s, 0.1, 0, 0);
      this.parts.cape = cape;
    }

    // Neck & Head
    const head = new THREE.Group();
    head.position.set(0, chestH + 0.12 * s, 0);
    torso.add(head);
    this.parts.head = head;
    addMesh(head, k.cyl, p.skin, 0, -0.05 * s, 0, 0.08 * s, 0.12 * s, 0.08 * s);
    addMesh(head, k.sph, p.skin, 0, 0.11 * s, 0, 0.15 * s, 0.17 * s, 0.15 * s);
    // Eyes
    addMesh(head, k.box, p.hair, -0.055 * s, 0.13 * s, 0.135 * s, 0.035 * s, 0.018 * s, 0.02 * s);
    addMesh(head, k.box, p.hair, 0.055 * s, 0.13 * s, 0.135 * s, 0.035 * s, 0.018 * s, 0.02 * s);

    // Distinct Chinese Headgear per piece archetype
    if (isPawn) {
      // Conical iron/bronze helmet (兜鍪) + red-tasseled plume
      addMesh(head, k.cone, p.armor, 0, 0.25 * s, 0, 0.2 * s, 0.22 * s, 0.2 * s);
      addMesh(head, k.cyl, p.gold, 0, 0.36 * s, 0, 0.025 * s, 0.08 * s, 0.025 * s);
      addMesh(head, k.cone, p.plume, 0, 0.34 * s, -0.08 * s, 0.06 * s, 0.18 * s, 0.06 * s, -0.7, 0, 0);
    } else if (isBishop) {
      // Hair bun + Taoist/Strategist jade lotus crown (道冠 / 纶巾) + long goatee
      addMesh(head, k.sph, p.hair, 0, 0.18 * s, -0.02 * s, 0.155 * s, 0.14 * s, 0.155 * s);
      addMesh(head, k.cyl, p.gold, 0, 0.34 * s, 0, 0.085 * s, 0.16 * s, 0.085 * s);
      addMesh(head, k.box, p.gem, 0, 0.35 * s, 0.08 * s, 0.05 * s, 0.07 * s, 0.03 * s);
      addMesh(head, k.cyl, p.gold, 0, 0.33 * s, 0, 0.014 * s, 0.34 * s, 0.014 * s, 0, 0, Math.PI / 2);
      // Flowing beard
      addMesh(head, k.cone, p.hair, 0, -0.05 * s, 0.12 * s, 0.06 * s, 0.2 * s, 0.04 * s, Math.PI, 0, 0);
    } else if (isRook) {
      // Watchtower Crenelated Fortress Helm (城垛战盔) — unmistakable Rook silhouette!
      addMesh(head, k.cyl, p.armor, 0, 0.24 * s, 0, 0.19 * s, 0.18 * s, 0.19 * s);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        addMesh(head, k.box, p.gold, Math.cos(a) * 0.15 * s, 0.36 * s, Math.sin(a) * 0.15 * s, 0.1 * s, 0.11 * s, 0.1 * s);
      }
      // Face guard / beard
      addMesh(head, k.box, p.hair, 0, 0.0 * s, 0.13 * s, 0.12 * s, 0.11 * s, 0.05 * s);
    } else if (isQueen) {
      // Imperial Phoenix Crown (凤冠) with soaring golden/obsidian wings + jewel
      addMesh(head, k.sph, p.hair, 0, 0.16 * s, -0.03 * s, 0.16 * s, 0.16 * s, 0.17 * s);
      addMesh(head, k.cyl, p.gold, 0, 0.26 * s, 0, 0.16 * s, 0.07 * s, 0.16 * s);
      // Crown spires / phoenix wings
      const spireMat = this.color === "w" ? p.gold : p.armor;
      addMesh(head, k.cone, spireMat, 0, 0.42 * s, 0.04 * s, 0.055 * s, 0.26 * s, 0.04 * s);
      addMesh(head, k.cone, spireMat, -0.11 * s, 0.38 * s, 0.02 * s, 0.045 * s, 0.22 * s, 0.04 * s, 0, 0, 0.35);
      addMesh(head, k.cone, spireMat, 0.11 * s, 0.38 * s, 0.02 * s, 0.045 * s, 0.22 * s, 0.04 * s, 0, 0, -0.35);
      addMesh(head, k.sph, p.gem, 0, 0.32 * s, 0.14 * s, 0.042 * s, 0.052 * s, 0.03 * s);
    } else if (isKing) {
      // Iconic Chinese Emperor Mian-Guan (十二旒冕冠) with flat ceremonial mortarboard & hanging jade beads!
      addMesh(head, k.cyl, p.hair, 0, 0.23 * s, 0, 0.155 * s, 0.16 * s, 0.155 * s);
      // Flat imperial board (冕板)
      addMesh(head, k.box, p.armor, 0, 0.34 * s, 0, 0.44 * s, 0.042 * s, 0.34 * s);
      addMesh(head, k.box, p.gold, 0, 0.365 * s, 0, 0.46 * s, 0.018 * s, 0.36 * s);
      // Hanging bead strings (旒) in front and back
      for (let i = -2; i <= 2; i++) {
        addMesh(head, k.cyl, this.color === "w" ? p.gold : p.gem, i * 0.08 * s, 0.25 * s, 0.16 * s, 0.012 * s, 0.15 * s, 0.012 * s);
        addMesh(head, k.cyl, this.color === "w" ? p.gold : p.gem, i * 0.08 * s, 0.25 * s, -0.16 * s, 0.012 * s, 0.15 * s, 0.012 * s);
      }
      // Imperial beard
      addMesh(head, k.cone, p.hair, 0, -0.05 * s, 0.13 * s, 0.075 * s, 0.22 * s, 0.045 * s, Math.PI, 0, 0);
    }

    // Articulated Arms + Layered Beast Pauldrons (兽面肩甲)
    const armX = chestW * 0.5 + 0.1 * s;
    const buildArm = (side) => {
      const arm = new THREE.Group();
      arm.position.set(side * armX, chestH * 0.86, 0);
      torso.add(arm);

      // Pauldron
      const pMat = isRook ? p.armorPlate : p.gold;
      addMesh(arm, k.box, pMat, side * 0.05 * s, 0.04 * s, 0, (isRook ? 0.26 : 0.2) * s, 0.1 * s, 0.22 * s, 0, 0, side * -0.35);
      if (isRook) {
        // Battlement crenelations on heavy shoulders
        addMesh(arm, k.box, p.gold, side * 0.09 * s, 0.12 * s, 0, 0.1 * s, 0.09 * s, 0.18 * s);
      }
      // Upper arm & bracer
      addMesh(arm, k.cyl, p.robe, 0, -0.16 * s, 0, 0.07 * s, 0.28 * s, 0.07 * s);
      addMesh(arm, k.cyl, p.armor, 0, -0.38 * s, 0.04 * s, 0.062 * s, 0.24 * s, 0.062 * s, -0.25, 0, 0);
      addMesh(arm, k.sph, p.skin, 0, -0.51 * s, 0.08 * s, 0.055 * s, 0.055 * s, 0.055 * s);
      return arm;
    };
    const leftArm = buildArm(-1);
    const rightArm = buildArm(1);
    this.parts.leftArm = leftArm;
    this.parts.rightArm = rightArm;

    // Signature Ancient Chinese Weapons & Offhand Equipment!
    const weaponTip = new THREE.Object3D();
    if (isPawn) {
      // Right: Red-tasseled Long Spear (红缨枪)
      const spear = new THREE.Group();
      spear.position.set(0, -0.5 * s, 0.1 * s);
      spear.rotation.x = 0.25;
      rightArm.add(spear);
      addMesh(spear, k.cyl, p.wood, 0, 0.35 * s, 0, 0.025 * s, 1.85 * s, 0.025 * s);
      addMesh(spear, k.cone, p.blade, 0, 1.38 * s, 0, 0.055 * s, 0.3 * s, 0.03 * s);
      addMesh(spear, k.cone, p.plume, 0, 1.18 * s, 0, 0.075 * s, 0.14 * s, 0.075 * s, Math.PI, 0, 0);
      weaponTip.position.set(0, 1.48 * s, 0);
      spear.add(weaponTip);

      // Left: Round bronze-rimmed rattan shield (团牌) with glowing rune cross
      const shield = new THREE.Group();
      shield.position.set(-0.08 * s, -0.44 * s, 0.14 * s);
      shield.rotation.y = -0.35;
      leftArm.add(shield);
      addMesh(shield, k.cyl, this.color === "w" ? p.wood : p.armor, 0, 0, 0, 0.28 * s, 0.045 * s, 0.28 * s, Math.PI / 2, 0, 0);
      addMesh(shield, k.torus, p.gold, 0, 0, 0.02 * s, 0.27 * s, 0.27 * s, 0.15 * s);
      addMesh(shield, k.sph, p.gem, 0, 0, 0.04 * s, 0.065 * s, 0.065 * s, 0.035 * s);
      leftArm.rotation.x = -0.55;
      rightArm.rotation.x = -0.35;
    } else if (isBishop) {
      // Right: Glowing Imperial Feather Fan / Jade Rune Staff (羽扇法杖)
      const staff = new THREE.Group();
      staff.position.set(0, -0.48 * s, 0.1 * s);
      staff.rotation.x = 0.2;
      rightArm.add(staff);
      addMesh(staff, k.cyl, p.gold, 0, 0.28 * s, 0, 0.028 * s, 1.55 * s, 0.028 * s);
      // Bagua ring crown on staff
      addMesh(staff, k.torus, p.gold, 0, 1.12 * s, 0, 0.13 * s, 0.13 * s, 0.18 * s);
      const orb = addMesh(staff, k.sph, p.gem, 0, 1.12 * s, 0, 0.075 * s, 0.075 * s, 0.075 * s);
      this.parts.orb = orb;
      weaponTip.position.set(0, 1.15 * s, 0);
      staff.add(weaponTip);

      // Left: White crane feather fan (鹤羽扇)
      const fan = new THREE.Group();
      fan.position.set(0, -0.48 * s, 0.14 * s);
      fan.rotation.set(-0.5, 0.3, 0.2);
      leftArm.add(fan);
      addMesh(fan, k.cyl, p.gold, 0, 0.08 * s, 0, 0.015 * s, 0.2 * s, 0.015 * s);
      addMesh(fan, k.sph, p.robe, 0, 0.26 * s, 0, 0.18 * s, 0.24 * s, 0.025 * s);
      leftArm.rotation.x = -0.6;
      rightArm.rotation.x = -0.45;
    } else if (isRook) {
      // Right: Massive Tang Modao Greatsword / Halberd (陌刀)
      const modao = new THREE.Group();
      modao.position.set(0, -0.5 * s, 0.12 * s);
      modao.rotation.x = 0.22;
      rightArm.add(modao);
      addMesh(modao, k.cyl, p.wood, 0, 0.2 * s, 0, 0.036 * s, 1.3 * s, 0.036 * s);
      addMesh(modao, k.box, p.gold, 0, 0.78 * s, 0, 0.16 * s, 0.05 * s, 0.09 * s);
      addMesh(modao, k.box, p.blade, 0, 1.24 * s, 0.01 * s, 0.11 * s, 0.88 * s, 0.028 * s);
      addMesh(modao, k.cone, p.blade, 0, 1.76 * s, 0.01 * s, 0.065 * s, 0.2 * s, 0.025 * s);
      weaponTip.position.set(0, 1.78 * s, 0);
      modao.add(weaponTip);

      // Left: Heavy rectangular fortress tower shield (城楼大盾)
      const tShield = new THREE.Group();
      tShield.position.set(-0.08 * s, -0.35 * s, 0.16 * s);
      tShield.rotation.y = -0.35;
      leftArm.add(tShield);
      addMesh(tShield, k.box, p.armor, 0, 0, 0, 0.36 * s, 0.68 * s, 0.06 * s);
      addMesh(tShield, k.box, p.gold, 0, 0.34 * s, 0.01 * s, 0.38 * s, 0.06 * s, 0.07 * s);
      addMesh(tShield, k.box, p.gold, 0, 0, 0.035 * s, 0.16 * s, 0.16 * s, 0.03 * s, 0, 0, Math.PI / 4);
      leftArm.rotation.x = -0.4;
      rightArm.rotation.x = -0.35;
    } else if (isQueen) {
      // Right: Luminous Imperial Dragon-Phoenix Jian Sword / Scepter (凤鸣御剑)
      const sword = new THREE.Group();
      sword.position.set(0, -0.5 * s, 0.12 * s);
      sword.rotation.x = 0.55;
      rightArm.add(sword);
      addMesh(sword, k.cyl, p.gold, 0, -0.06 * s, 0, 0.024 * s, 0.22 * s, 0.024 * s);
      addMesh(sword, k.box, p.gold, 0, 0.06 * s, 0, 0.2 * s, 0.045 * s, 0.06 * s);
      addMesh(sword, k.box, p.glowBlade, 0, 0.62 * s, 0, 0.055 * s, 1.08 * s, 0.022 * s);
      addMesh(sword, k.cone, p.glowBlade, 0, 1.24 * s, 0, 0.038 * s, 0.22 * s, 0.02 * s);
      weaponTip.position.set(0, 1.3 * s, 0);
      sword.add(weaponTip);

      // Left: Secondary parry blade / phoenix fan-dagger
      const offBlade = new THREE.Group();
      offBlade.position.set(0, -0.5 * s, 0.1 * s);
      offBlade.rotation.x = 0.7;
      leftArm.add(offBlade);
      addMesh(offBlade, k.box, p.gold, 0, 0.04 * s, 0, 0.14 * s, 0.035 * s, 0.05 * s);
      addMesh(offBlade, k.box, p.blade, 0, 0.42 * s, 0, 0.04 * s, 0.72 * s, 0.018 * s);
      leftArm.rotation.x = -0.5;
      rightArm.rotation.x = -0.75;
    } else if (isKing) {
      // Right: Imperial Dragon Jian Sword (天子剑)
      const jian = new THREE.Group();
      jian.position.set(0, -0.5 * s, 0.12 * s);
      jian.rotation.x = 0.35;
      rightArm.add(jian);
      addMesh(jian, k.cyl, p.gold, 0, -0.06 * s, 0, 0.03 * s, 0.26 * s, 0.03 * s);
      addMesh(jian, k.box, p.gold, 0, 0.08 * s, 0, 0.24 * s, 0.06 * s, 0.07 * s);
      addMesh(jian, k.box, p.blade, 0, 0.66 * s, 0, 0.07 * s, 1.12 * s, 0.026 * s);
      addMesh(jian, k.cone, p.blade, 0, 1.31 * s, 0, 0.045 * s, 0.22 * s, 0.024 * s);
      weaponTip.position.set(0, 1.38 * s, 0);
      jian.add(weaponTip);

      // Left: Imperial Jade Seal / Command Tally (虎符玉印)
      addMesh(leftArm, k.box, p.gold, 0, -0.52 * s, 0.12 * s, 0.1 * s, 0.12 * s, 0.1 * s);
      leftArm.rotation.x = -0.4;
      rightArm.rotation.x = -0.55;
    }
    this.parts.weaponTip = weaponTip;
  }

  // Knight (铁骑): Sculpted articulated 3D armored warhorse + mounted Chinese cavalryman!
  buildCavalry() {
    const k = this.kit;
    const p = this.pal;
    const s = this.scaleFactor;

    const horse = new THREE.Group();
    horse.position.y = 0.56 * s;
    this.rig.add(horse);
    this.parts.horse = horse;

    // Horse barrel / torso + armored saddle blanket (马铠与战鞍)
    addMesh(horse, k.box, p.horse, 0, 0.12 * s, 0, 0.38 * s, 0.36 * s, 0.88 * s);
    addMesh(horse, k.box, p.accent, 0, 0.14 * s, -0.02 * s, 0.42 * s, 0.32 * s, 0.52 * s);
    addMesh(horse, k.box, p.gold, 0, 0.02 * s, -0.02 * s, 0.44 * s, 0.06 * s, 0.54 * s);

    // Horse neck & head with armored chanfron (马首铠)
    const neck = new THREE.Group();
    neck.position.set(0, 0.24 * s, 0.36 * s);
    neck.rotation.x = 0.48;
    horse.add(neck);
    addMesh(neck, k.box, p.horse, 0, 0.24 * s, 0, 0.22 * s, 0.48 * s, 0.24 * s);
    // Flowing mane
    addMesh(neck, k.box, p.hair, 0, 0.26 * s, -0.13 * s, 0.08 * s, 0.46 * s, 0.08 * s);
    // Horse head & muzzle
    const hHead = new THREE.Group();
    hHead.position.set(0, 0.48 * s, 0.06 * s);
    hHead.rotation.x = -0.78;
    neck.add(hHead);
    addMesh(hHead, k.box, p.horse, 0, 0, 0.12 * s, 0.19 * s, 0.2 * s, 0.36 * s);
    addMesh(hHead, k.box, p.gold, 0, 0.07 * s, 0.14 * s, 0.15 * s, 0.08 * s, 0.32 * s);
    // Ears
    addMesh(hHead, k.cone, p.horse, -0.07 * s, 0.14 * s, -0.02 * s, 0.035 * s, 0.11 * s, 0.035 * s);
    addMesh(hHead, k.cone, p.horse, 0.07 * s, 0.14 * s, -0.02 * s, 0.035 * s, 0.11 * s, 0.035 * s);
    this.parts.horseNeck = neck;

    // Tail
    addMesh(horse, k.cone, p.hair, 0, -0.04 * s, -0.48 * s, 0.08 * s, 0.42 * s, 0.08 * s, -0.4, 0, 0);

    // 4 Articulated Horse Legs
    const legPos = [
      [-0.14 * s, -0.04 * s, 0.3 * s],
      [0.14 * s, -0.04 * s, 0.3 * s],
      [-0.14 * s, -0.04 * s, -0.3 * s],
      [0.14 * s, -0.04 * s, -0.3 * s],
    ];
    for (const [lx, ly, lz] of legPos) {
      const hLeg = new THREE.Group();
      hLeg.position.set(lx, ly, lz);
      horse.add(hLeg);
      addMesh(hLeg, k.cyl, p.horse, 0, -0.24 * s, 0, 0.055 * s, 0.46 * s, 0.055 * s);
      addMesh(hLeg, k.cyl, p.wood, 0, -0.48 * s, 0, 0.062 * s, 0.08 * s, 0.062 * s);
      this.parts.horseLegs.push(hLeg);
    }

    // Mounted Armored Cavalryman (骑将)
    const torso = new THREE.Group();
    torso.position.set(0, 0.34 * s, -0.02 * s);
    horse.add(torso);
    this.parts.torso = torso;

    addMesh(torso, k.box, p.armor, 0, 0.24 * s, 0, 0.36 * s, 0.44 * s, 0.24 * s);
    addMesh(torso, k.cyl, p.gold, 0, 0.28 * s, 0.13 * s, 0.085 * s, 0.03 * s, 0.085 * s, Math.PI / 2, 0, 0);

    // Flowing rider cape
    const cape = new THREE.Group();
    cape.position.set(0, 0.42 * s, -0.14 * s);
    torso.add(cape);
    addMesh(cape, k.box, p.accent, 0, -0.34 * s, -0.06 * s, 0.36 * s, 0.68 * s, 0.03 * s, 0.28, 0, 0);
    this.parts.cape = cape;

    // Rider Head + Pheasant-Feather Winged Helm (凤翅雉翎盔)
    const head = new THREE.Group();
    head.position.set(0, 0.52 * s, 0);
    torso.add(head);
    this.parts.head = head;
    addMesh(head, k.sph, p.skin, 0, 0.09 * s, 0, 0.125 * s, 0.14 * s, 0.125 * s);
    addMesh(head, k.cone, p.armor, 0, 0.21 * s, 0, 0.16 * s, 0.18 * s, 0.16 * s);
    // Twin curved pheasant plumes (双雉翎)
    addMesh(head, k.box, p.plume, -0.12 * s, 0.34 * s, -0.08 * s, 0.025 * s, 0.38 * s, 0.04 * s, -0.45, 0, 0.45);
    addMesh(head, k.box, p.plume, 0.12 * s, 0.34 * s, -0.08 * s, 0.025 * s, 0.38 * s, 0.04 * s, -0.45, 0, -0.45);

    // Rider arms + Cavalry Crescent Halberd / Glaive (方天戟 / 雁翎刀)
    const leftArm = new THREE.Group();
    leftArm.position.set(-0.24 * s, 0.38 * s, 0.04 * s);
    torso.add(leftArm);
    addMesh(leftArm, k.cyl, p.armor, 0, -0.18 * s, 0.08 * s, 0.055 * s, 0.34 * s, 0.055 * s, -0.65, 0, 0);
    this.parts.leftArm = leftArm;

    const rightArm = new THREE.Group();
    rightArm.position.set(0.24 * s, 0.38 * s, 0.02 * s);
    torso.add(rightArm);
    addMesh(rightArm, k.cyl, p.armor, 0, -0.18 * s, 0.06 * s, 0.055 * s, 0.34 * s, 0.055 * s, -0.4, 0, 0);

    const halberd = new THREE.Group();
    halberd.position.set(0, -0.32 * s, 0.16 * s);
    halberd.rotation.x = 0.25;
    rightArm.add(halberd);
    addMesh(halberd, k.cyl, p.wood, 0, 0.28 * s, 0, 0.024 * s, 1.55 * s, 0.024 * s);
    addMesh(halberd, k.cone, p.blade, 0, 1.15 * s, 0, 0.05 * s, 0.26 * s, 0.025 * s);
    // Crescent side-blade (月牙刃)
    addMesh(halberd, k.box, p.blade, 0, 0.94 * s, 0.09 * s, 0.02 * s, 0.26 * s, 0.16 * s, 0.15, 0, 0);
    addMesh(halberd, k.cone, p.plume, 0, 0.8 * s, 0, 0.065 * s, 0.12 * s, 0.065 * s, Math.PI, 0, 0);

    const tip = new THREE.Object3D();
    tip.position.set(0, 1.24 * s, 0);
    halberd.add(tip);
    this.parts.rightArm = rightArm;
    this.parts.weaponTip = tip;
    rightArm.rotation.x = -0.5;
  }

  setPose(pose) {
    if (this.pose !== pose) {
      this.pose = pose;
      this.poseTime = 0;
    }
  }

  // Smoothly petrify every material on this warrior into ancient weathered terracotta / stone!
  petrify(amount) {
    const a = Math.max(0, Math.min(1, amount));
    this.petrifyAmount = a;
    if (!this.petrifyMaterials) {
      this.petrifyMaterials = new Map();
      this.root.traverse((obj) => {
        if (obj.isMesh && obj.material) {
          const orig = obj.material;
          const clone = orig.clone();
          clone.userData.origColor = orig.color.clone();
          clone.userData.origMetal = orig.metalness ?? 0.2;
          clone.userData.origRough = orig.roughness ?? 0.5;
          clone.userData.origEmissive = orig.emissive ? orig.emissive.clone() : new THREE.Color(0x000000);
          clone.userData.origEmissiveI = orig.emissiveIntensity ?? 0;
          obj.material = clone;
          this.petrifyMaterials.set(obj, clone);
        }
      });
    }
    const targetColor = this.pal.statueColor;
    for (const mat of this.petrifyMaterials.values()) {
      mat.color.copy(mat.userData.origColor).lerp(targetColor, a);
      mat.metalness = THREE.MathUtils.lerp(mat.userData.origMetal, 0.06, a);
      mat.roughness = THREE.MathUtils.lerp(mat.userData.origRough, 0.94, a);
      if (mat.emissive) {
        mat.emissiveIntensity = mat.userData.origEmissiveI * (1 - a);
      }
      if (a > 0.45 && mat.map !== this.kit.terracottaTex.map) {
        mat.map = this.kit.terracottaTex.map;
        mat.normalMap = this.kit.terracottaTex.normalMap;
        mat.normalScale = new THREE.Vector2(1.1, 1.1);
        mat.needsUpdate = true;
      }
    }
  }

  // Create a solemn petrified terracotta statue clone to stand beside the chessboard
  toStatueClone() {
    const statue = new WarriorPiece(this.type, this.color, null);
    statue.setPose("statue");
    statue.petrify(1);
    statue.update(0, 0);
    statue.root.scale.setScalar(0.84);
    statue.root.traverse((o) => {
      if (o.isMesh) {
        o.userData.piece = null;
        o.castShadow = true;
        o.receiveShadow = true;
      }
    });
    return statue;
  }

  getWeaponWorldPosition(out = new THREE.Vector3()) {
    if (this.parts.weaponTip) {
      this.root.updateMatrixWorld(true);
      return this.parts.weaponTip.getWorldPosition(out);
    }
    return this.root.getWorldPosition(out).add(new THREE.Vector3(0, 1.2, 0));
  }

  update(time, dt) {
    this.poseTime += dt;
    const t = time + this.phaseSeed;
    const p = this.parts;
    const s = this.scaleFactor;

    if (this.pose === "statue") {
      if (p.rightArm) p.rightArm.rotation.set(-0.22, 0, -0.05);
      if (p.leftArm) p.leftArm.rotation.set(-0.25, 0, 0.05);
      if (p.torso) p.torso.rotation.set(0.05, 0, 0);
      if (p.head) p.head.rotation.set(0.14, 0, 0);
      return;
    }

    // Reset rig offsets smoothly for normal poses
    if (this.pose !== "fall" && this.pose !== "kneel") {
      this.rig.position.y = THREE.MathUtils.lerp(this.rig.position.y, 0.12, Math.min(1, dt * 10));
      this.rig.rotation.x = THREE.MathUtils.lerp(this.rig.rotation.x, 0, Math.min(1, dt * 10));
      this.rig.rotation.z = THREE.MathUtils.lerp(this.rig.rotation.z, 0, Math.min(1, dt * 10));
    }

    if (p.orb) {
      p.orb.position.y = 1.12 * s + Math.sin(t * 3.2) * 0.035;
      p.orb.rotation.y = t * 1.8;
    }

    if (this.pose === "idle") {
      const breathe = Math.sin(t * 1.85);
      if (p.torso) {
        p.torso.rotation.set(breathe * 0.025, Math.sin(t * 0.7) * 0.04, 0);
      }
      if (p.head) {
        p.head.rotation.set(breathe * 0.02, Math.sin(t * 0.55) * 0.08, 0);
      }
      if (p.cape) {
        p.cape.rotation.x = 0.08 + Math.sin(t * 2.3) * 0.06;
      }
      if (p.rightArm) {
        p.rightArm.rotation.set(-0.45 + breathe * 0.05, 0, -0.05);
      }
      if (p.leftArm) {
        p.leftArm.rotation.set(-0.42 - breathe * 0.04, 0, 0.05);
      }
      if (p.leftLeg) p.leftLeg.rotation.x = 0;
      if (p.rightLeg) p.rightLeg.rotation.x = 0;
      if (p.horse) {
        p.horse.position.y = 0.56 * s + breathe * 0.015;
        p.horse.rotation.x = 0;
        if (p.horseNeck) p.horseNeck.rotation.x = 0.48 + Math.sin(t * 1.4) * 0.06;
        p.horseLegs.forEach((leg) => (leg.rotation.x = 0));
      }
    } else if (this.pose === "walk" || this.pose === "charge") {
      const spd = this.pose === "charge" ? 13 : 9.5;
      const w = Math.sin(this.poseTime * spd);
      if (p.leftLeg && p.rightLeg) {
        p.leftLeg.rotation.x = w * 0.58;
        p.rightLeg.rotation.x = -w * 0.58;
      }
      if (p.torso) {
        p.torso.rotation.set(0.14, -w * 0.12, 0);
      }
      if (p.rightArm) {
        p.rightArm.rotation.set(-0.55 - w * 0.35, 0, -0.1);
      }
      if (p.leftArm) {
        p.leftArm.rotation.set(-0.45 + w * 0.25, 0, 0.1);
      }
      if (p.cape) {
        p.cape.rotation.x = 0.38 + Math.sin(this.poseTime * 11) * 0.12;
      }
      if (p.horse) {
        p.horse.position.y = 0.56 * s + Math.abs(Math.sin(this.poseTime * spd)) * 0.09;
        p.horse.rotation.x = Math.sin(this.poseTime * spd) * 0.12;
        if (p.horseNeck) p.horseNeck.rotation.x = 0.56 + Math.sin(this.poseTime * spd) * 0.12;
        p.horseLegs.forEach((leg, i) => {
          const phase = i < 2 ? 0 : Math.PI;
          leg.rotation.x = Math.sin(this.poseTime * spd + phase + (i % 2) * 0.3) * 0.65;
        });
      }
    } else if (this.pose === "attack") {
      // Dramatic wind-up -> rapid forward cleave -> follow-through
      const u = Math.min(1, this.poseTime / 0.58);
      let swing = 0;
      let twist = 0;
      if (u < 0.38) {
        const k = u / 0.38;
        swing = -0.5 - k * 1.35; // raise weapon high behind shoulder
        twist = -k * 0.45;
      } else if (u < 0.68) {
        const k = (u - 0.38) / 0.3;
        swing = -1.85 + k * 2.55; // decisive downward slash/thrust
        twist = -0.45 + k * 0.95;
      } else {
        const k = (u - 0.68) / 0.32;
        swing = 0.7 - k * 1.15;
        twist = 0.5 - k * 0.5;
      }
      if (p.rightArm) p.rightArm.rotation.set(swing, 0, -0.22);
      if (p.leftArm) p.leftArm.rotation.set(-0.7 + twist * 0.4, 0, 0.2);
      if (p.torso) p.torso.rotation.set(u > 0.38 && u < 0.72 ? 0.22 : -0.08, twist, 0);
      if (p.cape) p.cape.rotation.x = 0.42;
      if (p.horse) {
        // Warhorse rears up during wind-up and slams down on strike!
        const rear = u < 0.42 ? Math.sin((u / 0.42) * Math.PI * 0.5) : Math.max(0, 1 - (u - 0.42) / 0.35);
        p.horse.rotation.x = -rear * 0.42;
        p.horse.position.y = 0.56 * s + rear * 0.2;
        p.horseLegs[0].rotation.x = -rear * 0.85;
        p.horseLegs[1].rotation.x = -rear * 0.75;
      }
    } else if (this.pose === "cast") {
      // Strategist channels Bagua spell with raised staff & circling fan
      const u = Math.min(1, this.poseTime / 1.1);
      const lift = Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.5);
      if (p.rightArm) p.rightArm.rotation.set(-0.45 - lift * 1.25, 0, -0.28);
      if (p.leftArm) p.leftArm.rotation.set(-0.55 - lift * 0.75, 0.35 * Math.sin(this.poseTime * 6), 0.28);
      if (p.torso) p.torso.rotation.set(-0.08 * lift, Math.sin(this.poseTime * 4) * 0.08, 0);
      if (p.cape) p.cape.rotation.x = 0.32 + Math.sin(this.poseTime * 9) * 0.14;
    } else if (this.pose === "defend") {
      if (p.leftArm) p.leftArm.rotation.set(-1.15, 0.45, 0.25);
      if (p.rightArm) p.rightArm.rotation.set(-1.05, -0.35, -0.25);
      if (p.torso) p.torso.rotation.set(-0.1, -0.18, 0);
      if (p.horse) p.horse.rotation.x = -0.14;
    } else if (this.pose === "stagger") {
      const u = Math.min(1, this.poseTime / 0.36);
      const knock = Math.sin(u * Math.PI);
      if (p.torso) p.torso.rotation.set(-0.35 * knock, 0.22 * knock, 0.14 * knock);
      if (p.rightArm) p.rightArm.rotation.set(-0.2 + 0.5 * knock, 0, -0.4 * knock);
      if (p.leftArm) p.leftArm.rotation.set(-0.2 + 0.4 * knock, 0, 0.4 * knock);
    } else if (this.pose === "fall") {
      const u = Math.min(1, this.poseTime / 0.72);
      const ease = 1 - Math.pow(1 - u, 3);
      this.rig.rotation.x = -ease * (Math.PI * 0.48);
      this.rig.position.y = 0.12 + ease * 0.06;
      if (p.rightArm) p.rightArm.rotation.set(-0.8 * (1 - ease), 0, -0.6 * ease);
      if (p.leftArm) p.leftArm.rotation.set(-0.6 * (1 - ease), 0, 0.6 * ease);
      if (p.head) p.head.rotation.x = 0.35 * ease;
    } else if (this.pose === "kneel") {
      const u = Math.min(1, this.poseTime / 0.9);
      const ease = 1 - Math.pow(1 - u, 3);
      this.rig.position.y = 0.12 - ease * 0.32 * s;
      if (p.torso) p.torso.rotation.set(0.38 * ease, 0, 0);
      if (p.head) p.head.rotation.set(0.45 * ease, 0, 0);
      if (p.rightArm) p.rightArm.rotation.set(0.3 * ease, 0, -0.2);
      if (p.leftArm) p.leftArm.rotation.set(0.25 * ease, 0, 0.2);
      if (p.leftLeg) p.leftLeg.rotation.x = -0.95 * ease;
      if (p.rightLeg) p.rightLeg.rotation.x = 0.85 * ease;
    }
  }
}
