import * as THREE from "three";
import { WEAPONS, isWeaponLoot } from "./weapons.js";

const _tmp = new THREE.Vector3();
const _tmp2 = new THREE.Vector3();
const _side = new THREE.Vector3();
const _move = new THREE.Vector3();
const _shotDir = new THREE.Vector3();
const _aim = new THREE.Vector3();
const _closest = new THREE.Vector3();

export const ARCHETYPES = {
  assaulter: {
    id: "assaulter",
    label: "突击兵",
    weapon: "rifle",
    hpMul: 1.0,
    speedMul: 1.0,
    armor: 0,
    scale: 1.1,
  },
  breacher: {
    id: "breacher",
    label: "破门手",
    weapon: "shotgun",
    hpMul: 0.92,
    speedMul: 1.26,
    armor: 0,
    scale: 1.08,
  },
  marksman: {
    id: "marksman",
    label: "狙击手",
    weapon: "sniper",
    hpMul: 0.85,
    speedMul: 0.94,
    armor: 0,
    scale: 1.1,
  },
  heavy: {
    id: "heavy",
    label: "重甲兵",
    weapon: "m4",
    hpMul: 1.45,
    speedMul: 0.82,
    armor: 75,
    scale: 1.2,
  },
  commander: {
    id: "commander",
    label: "★ 战地指挥官",
    weapon: "m4",
    hpMul: 3.2,
    speedMul: 0.88,
    armor: 150,
    scale: 1.32,
    isBoss: true,
  },
};

function mat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.82,
    metalness: opts.metalness ?? 0.1,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
}

/**
 * AI 世界空间枪模：枪口严格朝向角色正前方（+Z），修正旧版枪托朝前的方向错误
 */
export function buildWorldGun(weaponId = "rifle") {
  const gun = new THREE.Group();
  gun.name = `worldGun_${weaponId}`;
  const metal = mat(0x2a2e28, { roughness: 0.42, metalness: 0.62 });
  const dark = mat(0x141814, { roughness: 0.46, metalness: 0.5 });
  const wood = mat(0x6b4f32, { roughness: 0.85, metalness: 0.05 });
  const polymer = mat(0x3a434c, { roughness: 0.55, metalness: 0.28 });

  const inner = new THREE.Group();
  // 内部仍按 -Z 建模，随后整体旋转 PI 令枪口朝 +Z 正前方
  if (weaponId === "pistol") {
    const slide = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.17), metal);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.09, 6), dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.12;
    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.1, 0.05), dark);
    grip.position.set(0, -0.06, 0.03);
    inner.add(slide, barrel, grip);
  } else if (weaponId === "m4") {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.072, 0.28), polymer);
    const optic = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.06, 8), dark);
    optic.rotation.x = Math.PI / 2;
    optic.position.set(0, 0.055, -0.02);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.25, 6), dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.25;
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.11, 0.048), dark);
    mag.position.set(0, -0.085, 0.01);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.055, 0.14), polymer);
    stock.position.z = 0.19;
    inner.add(receiver, optic, barrel, mag, stock);
  } else if (weaponId === "shotgun") {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.064, 0.08, 0.24), metal);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.019, 0.34, 8), dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.28;
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.24, 6), metal);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(0, -0.03, -0.19);
    const pump = new THREE.Mesh(new THREE.BoxGeometry(0.058, 0.058, 0.11), wood);
    pump.position.set(0, -0.022, -0.13);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.065, 0.17), wood);
    stock.position.z = 0.17;
    inner.add(receiver, barrel, tube, pump, stock);
  } else if (weaponId === "sniper") {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.065, 0.26), polymer);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.46, 8), dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.36;
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.15, 8), dark);
    scope.rotation.x = Math.PI / 2;
    scope.position.set(0, 0.058, -0.02);
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.08, 0.045), dark);
    mag.position.set(0, -0.07, 0.02);
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.058, 0.19), polymer);
    stock.position.z = 0.19;
    inner.add(receiver, barrel, scope, mag, stock);
  } else {
    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.072, 0.29), metal);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.28, 8), dark);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.z = -0.27;
    const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.115, 0.055), dark);
    mag.position.set(0, -0.09, -0.01);
    mag.rotation.x = 0.22;
    const woodStock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.062, 0.17), wood);
    woodStock.position.z = 0.19;
    const hg = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.052, 0.13), wood);
    hg.position.z = -0.11;
    inner.add(receiver, barrel, mag, woodStock, hg);
  }

  inner.rotation.y = Math.PI;
  gun.add(inner);
  gun.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  gun.position.set(0.16, 0.24, 0.25);
  gun.rotation.set(-0.04, -0.12, 0.04);
  gun.userData.weaponId = weaponId;
  return gun;
}

function createStatusSprite() {
  const canvas = document.createElement("canvas");
  canvas.width = 192;
  canvas.height = 56;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const spriteMat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: false,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(spriteMat);
  sprite.scale.set(1.25, 0.36, 1);
  sprite.position.set(0, 2.08, 0);
  sprite.renderOrder = 8;
  sprite.visible = false;
  sprite.userData = { canvas, ctx: canvas.getContext("2d"), tex, lastSig: "" };
  return sprite;
}

function redrawStatusSprite(sprite, { label, team, hpFrac, armorFrac, isBoss, uav }) {
  const u = sprite.userData;
  const hpQ = Math.round(hpFrac * 25);
  const arQ = Math.round(armorFrac * 20);
  const sig = `${label}|${team}|${hpQ}|${arQ}|${isBoss ? 1 : 0}|${uav ? 1 : 0}`;
  if (u.lastSig === sig) return;
  u.lastSig = sig;

  const ctx = u.ctx;
  ctx.clearRect(0, 0, 192, 56);

  // 背板
  ctx.fillStyle = isBoss ? "rgba(24, 14, 10, 0.85)" : "rgba(10, 14, 12, 0.74)";
  ctx.strokeStyle = isBoss
    ? "#ffca28"
    : team === "red"
      ? "rgba(255, 110, 96, 0.75)"
      : uav
        ? "#80d8ff"
        : "rgba(79, 195, 247, 0.7)";
  ctx.lineWidth = isBoss ? 3 : 2;
  ctx.beginPath();
  ctx.roundRect(12, 6, 168, 44, 8);
  ctx.fill();
  ctx.stroke();

  // 兵种名
  ctx.font = isBoss ? "bold 17px 'Noto Sans SC', sans-serif" : "600 15px 'Noto Sans SC', sans-serif";
  ctx.fillStyle = isBoss ? "#ffe082" : team === "red" ? "#ffcdd2" : "#e1f5fe";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(label, 96, 19);

  // 护甲条（若有）
  if (armorFrac > 0.01) {
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(24, 30, 144, 5);
    ctx.fillStyle = "#4dd0e1";
    ctx.fillRect(24, 30, Math.max(2, 144 * Math.min(1, armorFrac)), 5);
  }

  // 血条
  const barY = armorFrac > 0.01 ? 37 : 33;
  const barH = armorFrac > 0.01 ? 7 : 9;
  ctx.fillStyle = "rgba(255,255,255,0.15)";
  ctx.fillRect(24, barY, 144, barH);
  ctx.fillStyle =
    team === "red"
      ? "#ef5350"
      : isBoss
        ? "#ff9800"
        : hpFrac < 0.35
          ? "#ff7043"
          : "#29b6f6";
  ctx.fillRect(24, barY, Math.max(3, 144 * Math.max(0, Math.min(1, hpFrac))), barH);

  u.tex.needsUpdate = true;
}

/**
 * 关节化战术士兵模型：
 * - 移除旧版丑陋的 1.32 倍半透明胶囊壳（outline/halo）
 * - 构建左右腿关节、腰部躯干枢轴、持枪双臂，支持行走迈步、冲刺前倾、受击/射击后坐力
 * - 按 5 种兵种（突击/破门/狙击/重甲/指挥官）打造差异化剪影
 */
function makeTeamCharacter(team = "blue", weaponId = "rifle", archetypeId = "assaulter") {
  const g = new THREE.Group();
  const isRed = team === "red";
  const arch = ARCHETYPES[archetypeId] || ARCHETYPES.assaulter;
  const isBoss = !!arch.isBoss;
  const isHeavy = archetypeId === "heavy" || isBoss;
  const isBreacher = archetypeId === "breacher";
  const isMarksman = archetypeId === "marksman";

  const skin = mat(0xd2b08c, { roughness: 0.78 });
  const pants = mat(
    isRed ? 0x3b1c1c : isBoss ? 0x161c28 : 0x1a273b,
    { roughness: 0.88 }
  );
  const shirt = mat(
    isRed ? 0x7e2828 : isBoss ? 0x1f2d42 : isMarksman ? 0x253b3c : 0x29486d,
    { roughness: 0.84 }
  );
  const vestColor = isRed
    ? 0xc62828
    : isBoss
      ? 0x163252
      : isHeavy
        ? 0x243b55
        : isBreacher
          ? 0x1d5d8f
          : 0x1976d2;
  const vest = mat(vestColor, { roughness: 0.6, metalness: 0.22 });
  const boot = mat(0x1b1714, { roughness: 0.8 });
  const headCover = mat(
    isRed ? 0x5c1616 : isBoss ? 0x122238 : isMarksman ? 0x263a38 : 0x1b3654,
    { roughness: 0.58, metalness: 0.22 }
  );
  const accentHex = isRed
    ? 0xffca28
    : isBoss
      ? 0xffca28
      : isBreacher
        ? 0xffa726
        : isMarksman
          ? 0x64ffda
          : 0x80d8ff;
  const accent = mat(accentHex, {
    roughness: 0.35,
    metalness: 0.3,
    emissive: accentHex,
    emissiveIntensity: isBoss ? 0.35 : 0.14,
  });
  const teamBright = mat(isRed ? 0xff4444 : isBoss ? 0xffb300 : 0x29b6f6, {
    roughness: 0.42,
    metalness: 0.15,
  });
  const armorSteel = mat(isBoss ? 0x2c3440 : 0x37474f, {
    roughness: 0.35,
    metalness: 0.78,
  });

  // 1. 骨盆衔接块（消除腰腿断层）
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.16, 0.25), pants);
  pelvis.position.y = 0.8;
  pelvis.castShadow = true;
  pelvis.userData.hitZone = "body";
  g.add(pelvis);

  // 2. 左右腿枢轴（髋关节位于 y = 0.78）
  function buildLeg(sideSign) {
    const pivot = new THREE.Group();
    pivot.position.set(sideSign * 0.115, 0.78, 0);

    const thigh = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.36, 0.175), pants);
    thigh.position.set(0, -0.18, 0);
    thigh.castShadow = true;
    thigh.userData.hitZone = "limb";
    pivot.add(thigh);

    const kneePad = new THREE.Mesh(new THREE.BoxGeometry(0.165, 0.1, 0.06), armorSteel);
    kneePad.position.set(0, -0.35, 0.085);
    kneePad.userData.hitZone = "limb";
    pivot.add(kneePad);

    const shin = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.34, 0.155), pants);
    shin.position.set(0, -0.52, -0.01);
    shin.castShadow = true;
    shin.userData.hitZone = "limb";
    pivot.add(shin);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.11, 0.26), boot);
    shoe.position.set(0, -0.72, 0.035);
    shoe.castShadow = true;
    shoe.userData.hitZone = "limb";
    pivot.add(shoe);

    return pivot;
  }
  const legL = buildLeg(-1);
  const legR = buildLeg(1);
  g.add(legL, legR);

  // 3. 上半身枢轴（腰部位于 y = 0.84）
  const upper = new THREE.Group();
  upper.position.set(0, 0.84, 0);
  g.add(upper);

  const torsoW = isHeavy ? 0.48 : 0.42;
  const torso = new THREE.Mesh(new THREE.BoxGeometry(torsoW, 0.54, 0.27), shirt);
  torso.position.y = 0.26;
  torso.castShadow = true;
  torso.userData.hitZone = "body";
  upper.add(torso);

  const vestMesh = new THREE.Mesh(new THREE.BoxGeometry(torsoW + 0.04, 0.43, 0.31), vest);
  vestMesh.position.y = 0.29;
  vestMesh.castShadow = true;
  vestMesh.userData.hitZone = "body";
  upper.add(vestMesh);

  // 重甲兵 / 指挥官 胸前防弹插板（护甲未破时可见）
  let armorPlate = null;
  if (isHeavy) {
    armorPlate = new THREE.Mesh(new THREE.BoxGeometry(torsoW + 0.06, 0.34, 0.06), armorSteel);
    armorPlate.position.set(0, 0.3, 0.17);
    armorPlate.castShadow = true;
    armorPlate.userData.hitZone = "body";
    upper.add(armorPlate);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.11, 0.32), armorSteel);
    collar.position.set(0, 0.55, -0.01);
    collar.userData.hitZone = "body";
    upper.add(collar);
  }

  for (const px of [-0.13, 0, 0.13]) {
    const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.11, 0.065), accent);
    pouch.position.set(px, 0.15, 0.175);
    pouch.userData.hitZone = "body";
    upper.add(pouch);
  }

  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.38, 0.16), vest);
  pack.position.set(0, 0.3, -0.21);
  pack.castShadow = true;
  pack.userData.hitZone = "body";
  upper.add(pack);

  // 指挥官专属双天线与金红披肩
  if (isBoss) {
    for (const ax of [-0.12, 0.12]) {
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.55, 6), armorSteel);
      ant.position.set(ax, 0.72, -0.24);
      upper.add(ant);
    }
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.03, 6, 6), accent);
    tip.position.set(0.12, 1.0, -0.24);
    upper.add(tip);
  }

  // 肩甲与阵营识别章
  const shW = isHeavy ? 0.16 : 0.11;
  for (const s of [-1, 1]) {
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(shW, isHeavy ? 0.18 : 0.14, 0.24),
      isHeavy ? armorSteel : teamBright
    );
    pad.position.set(s * (torsoW * 0.5 + 0.07), 0.48, 0.01);
    pad.userData.hitZone = "body";
    upper.add(pad);

    const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.18), accent);
    stripe.position.set(s * (torsoW * 0.5 + 0.08 + shW * 0.4), 0.48, 0.01);
    upper.add(stripe);
  }

  // 双臂与世界枪模（双手自然前伸持枪）
  function buildArm(sideSign) {
    const armPivot = new THREE.Group();
    armPivot.position.set(sideSign * (torsoW * 0.5 + 0.06), 0.45, 0.02);
    const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.26, 0.13), shirt);
    upperArm.position.set(0, -0.11, 0.05);
    upperArm.rotation.x = -0.55;
    upperArm.castShadow = true;
    upperArm.userData.hitZone = "limb";

    const foreArm = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.24, 0.115), boot);
    foreArm.position.set(sideSign * -0.04, -0.22, 0.19);
    foreArm.rotation.x = -1.15;
    foreArm.rotation.z = sideSign * 0.22;
    foreArm.castShadow = true;
    foreArm.userData.hitZone = "limb";

    armPivot.add(upperArm, foreArm);
    return armPivot;
  }
  const armL = buildArm(-1);
  const armR = buildArm(1);
  upper.add(armL, armR);

  // 头部组件（相对 upper 的 y = 0.74 -> 世界 y ≈ 1.58）
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0.01);
  upper.add(headGroup);

  const face = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), skin);
  face.position.set(0, -0.02, 0.02);
  face.userData.hitZone = "head";
  headGroup.add(face);

  // 战术面罩遮住下半脸，干练冷峻
  const mask = new THREE.Mesh(
    new THREE.BoxGeometry(0.25, 0.13, 0.255),
    mat(isRed ? 0x341414 : 0x182432, { roughness: 0.85 })
  );
  mask.position.set(0, -0.075, 0.025);
  mask.userData.hitZone = "head";
  headGroup.add(mask);

  const helmet = new THREE.Mesh(
    new THREE.BoxGeometry(isHeavy ? 0.32 : 0.29, 0.18, 0.31),
    headCover
  );
  helmet.position.set(0, 0.07, 0.0);
  helmet.castShadow = true;
  helmet.userData.hitZone = "head";
  headGroup.add(helmet);

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(isMarksman ? 0.24 : 0.27, 0.075, 0.06),
    accent
  );
  visor.position.set(0, 0.01, 0.145);
  visor.userData.hitZone = "head";
  headGroup.add(visor);

  if (isMarksman) {
    // 狙击手宽檐侦察帽造型
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.03, 12), headCover);
    brim.position.set(0, 0.03, 0.0);
    brim.userData.hitZone = "head";
    headGroup.add(brim);
  } else if (isBoss) {
    // 指挥官金色冠饰
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.28), accent);
    crest.position.set(0, 0.19, 0.01);
    crest.userData.hitZone = "head";
    headGroup.add(crest);
  } else if (isRed) {
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.07, 0.04), teamBright);
    badge.position.set(0, 0.09, 0.16);
    badge.userData.hitZone = "head";
    headGroup.add(badge);
  }

  const headHit = new THREE.Mesh(
    new THREE.SphereGeometry(0.29, 8, 8),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  headHit.position.set(0, 0.02, 0.02);
  headHit.userData.hitZone = "head";
  headGroup.add(headHit);

  // 武器挂载在 upper 上
  const gun = buildWorldGun(weaponId);
  upper.add(gun);

  // 脚下干净的阵营战术环（无半透明大胶囊遮挡角色细节）
  const ringMat = new THREE.MeshBasicMaterial({
    color: isRed ? 0xff5252 : isBoss ? 0xffca28 : 0x29b6f6,
    transparent: true,
    opacity: isBoss ? 0.65 : 0.36,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const groundRing = new THREE.Mesh(
    new THREE.RingGeometry(isBoss ? 0.52 : 0.36, isBoss ? 0.68 : 0.45, 28),
    ringMat
  );
  groundRing.rotation.x = -Math.PI / 2;
  groundRing.position.y = 0.03;
  g.add(groundRing);

  // 指挥官光环圈
  let auraRing = null;
  if (isBoss) {
    auraRing = new THREE.Mesh(
      new THREE.RingGeometry(2.2, 2.38, 40),
      new THREE.MeshBasicMaterial({
        color: 0xffb300,
        transparent: true,
        opacity: 0.22,
        depthWrite: false,
        side: THREE.DoubleSide,
      })
    );
    auraRing.rotation.x = -Math.PI / 2;
    auraRing.position.y = 0.035;
    g.add(auraRing);
  }

  // 头顶战术信息条
  const statusSprite = createStatusSprite();
  if (isBoss) {
    statusSprite.position.y = 2.25;
    statusSprite.scale.set(1.55, 0.44, 1);
  }
  g.add(statusSprite);

  g.scale.setScalar(arch.scale || 1.1);

  g.userData = {
    body: vestMesh,
    head: helmet,
    headHit,
    armorPlate,
    team,
    gun,
    upper,
    legL,
    legR,
    armL,
    armR,
    groundRing,
    ringMat,
    auraRing,
    statusSprite,
  };

  return g;
}

/** 射线是否打中站立角色（胸/头球体），与弹道一致 */
export function rayHitsStandingTarget(origin, dir, pos, maxDist) {
  const points = [
    { y: 1.25, r: 0.48, head: false },
    { y: 1.7, r: 0.32, head: true },
  ];
  let best = null;
  for (const p of points) {
    _aim.set(pos.x, p.y, pos.z);
    _tmp.copy(_aim).sub(origin);
    const t = _tmp.dot(dir);
    if (t < 0.05 || t > maxDist) continue;
    _closest.copy(origin).addScaledVector(dir, t);
    if (_closest.distanceTo(_aim) <= p.r) {
      if (!best || t < best.dist) best = { dist: t, headshot: p.head };
    }
  }
  return best;
}

function hasLineOfSight(world, origin, targetPos, maxDist) {
  _shotDir.copy(targetPos).sub(origin);
  const dist = _shotDir.length();
  if (dist < 0.2) return true;
  _shotDir.multiplyScalar(1 / dist);
  const wall = world.raycastSolid(origin, _shotDir, Math.min(dist, maxDist));
  return !(Number.isFinite(wall) && wall + 0.12 < dist);
}

export class Enemy {
  constructor(scene, world, position, opts = {}) {
    this.scene = scene;
    this.world = world;
    this.team = opts.team === "red" ? "red" : "blue";
    this.archetype = ARCHETYPES[opts.archetype] ? opts.archetype : "assaulter";
    const arch = ARCHETYPES[this.archetype];
    this.archetypeLabel = opts.label || arch.label;
    this.isBoss = Boolean(opts.isBoss || arch.isBoss);

    const startWeapon = opts.weaponId || arch.weapon || "rifle";
    this.mesh = makeTeamCharacter(this.team, startWeapon, this.archetype);
    this.mesh.position.copy(position);
    this.mesh.position.y = 0;
    scene.add(this.mesh);

    const baseHp = opts.hp ?? 70;
    this.hp = Math.round(baseHp * (opts.ignoreArchScale ? 1 : arch.hpMul));
    this.maxHp = this.hp;
    this.armorHp = opts.armorHp != null ? opts.armorHp : arch.armor || 0;
    this.maxArmorHp = this.armorHp;

    const baseSpd = opts.speed ?? 3.6;
    this.speed = baseSpd * (opts.ignoreArchScale ? 1 : arch.speedMul);
    this.alive = true;
    this.radius = this.isBoss ? 0.52 : 0.42;
    this.fireCd = 0.35 + Math.random() * 0.5;
    this.state = "patrol";
    this.patrolTarget = position.clone();
    this.reactRange = opts.reactRange ?? (this.archetype === "marksman" ? 76 : 58);
    this.fireRange = opts.fireRange ?? 44;
    this.fade = 1;
    this.scoreValue = opts.scoreValue ?? (this.isBoss ? 3 : 1);
    this.walkPhase = Math.random() * Math.PI * 2;
    this._flashTimers = [];
    this.recoilAnim = 0;
    this.damagedAt = 0;
    this.lastFiredAt = 0;
    this.lastHitInfo = null;

    this.strafeSign = Math.random() < 0.5 ? 1 : -1;
    this.tacticCd = Math.random() * 0.6;
    this.idealRange = 8 + Math.random() * 8;
    this.moveDir = new THREE.Vector3();
    this.lastPos = position.clone();
    this.stuckTimer = 0;
    this.sprintBoost = 1;
    this.currentTarget = null;
    this.seekCoverUntil = 0;
    this.coverTarget = null;
    this.tacticRole = null;
    this.tacticPartner = null;
    this.tacticRoleUntil = 0;
    this.flankSlot = (Math.random() * 6) | 0;
    this.helpUntil = 0;
    this.helpFocus = null;
    this.holdZone = opts.holdZone || null;
    this.lootCd = 0.4 + Math.random() * 0.8;

    // 指挥官光环与投弹技能
    this.rallyBuffUntil = 0;
    this.grenadeCd = 4.5 + Math.random() * 2.5;
    this.onThrowGrenade = opts.onThrowGrenade || null;

    // 狙击手红外瞄准预警激光
    this.snipeWindup = 0;
    this.laserLine = null;
    if (this.archetype === "marksman" && this.team === "blue") {
      const lGeo = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(0, 0, 0),
        new THREE.Vector3(0, 0, 1),
      ]);
      const lMat = new THREE.LineBasicMaterial({
        color: 0xff3d3d,
        transparent: true,
        opacity: 0.0,
      });
      this.laserLine = new THREE.Line(lGeo, lMat);
      this.laserLine.frustumCulled = false;
      this.laserLine.visible = false;
      scene.add(this.laserLine);
    }

    this.equipWeapon(startWeapon, { silent: true, damageOverride: opts.damage });
  }

  get position() {
    return this.mesh.position;
  }

  get isAlly() {
    return this.team === "red";
  }

  static weaponRank(id) {
    return { pistol: 1, rifle: 2, m4: 3, shotgun: 3, sniper: 4 }[id] || 0;
  }

  /** 修复旧版 e.root 未定义导致 UAV 侦察失效的 Bug */
  setUavMarked(until) {
    this._uavMark = until;
    const u = this.mesh?.userData;
    if (u?.ringMat) {
      u.ringMat.color.setHex(0x80d8ff);
      u.ringMat.opacity = 0.85;
    }
    if (u?.body?.material) {
      u.body.material.emissive.setHex(0x1e56a0);
      u.body.material.emissiveIntensity = 0.52;
    }
  }

  clearUavMark() {
    if (!this._uavMark) return;
    delete this._uavMark;
    const u = this.mesh?.userData;
    if (u?.ringMat) {
      u.ringMat.color.setHex(this.isAlly ? 0xff5252 : this.isBoss ? 0xffca28 : 0x29b6f6);
      u.ringMat.opacity = this.isBoss ? 0.65 : 0.36;
    }
    if (u?.body?.material) {
      u.body.material.emissive.setHex(0x000000);
      u.body.material.emissiveIntensity = 0;
    }
  }

  equipWeapon(weaponId, opts = {}) {
    const def = WEAPONS[weaponId] || WEAPONS.rifle;
    this.weaponId = def.id;
    this.weaponDef = def;
    if (opts.damageOverride != null) {
      this.damage = opts.damageOverride;
    } else if (def.pellets) {
      this.damage = Math.max(8, Math.round(def.damage * def.pellets * 0.19));
    } else {
      this.damage = Math.max(4, Math.round(def.damage * 0.3));
    }
    this.fireRange =
      this.archetype === "marksman"
        ? 82
        : Math.min(72, Math.max(22, def.range * 0.56));
    this.baseFireGap = def.chamberMs
      ? Math.max(1.05, def.chamberMs / 1000)
      : Math.max(0.11, 60 / def.rpm);
    this.shotSpread =
      this.archetype === "marksman"
        ? 0.012
        : (def.spread || 0.014) * (def.hipSpreadMul || 1) * 1.45;

    if (this.archetype === "breacher" || def.id === "shotgun") {
      this.idealRange = 4.5 + Math.random() * 3.2;
    } else if (this.archetype === "marksman" || def.id === "sniper") {
      this.idealRange = 20 + Math.random() * 10;
    } else if (this.archetype === "heavy" || this.isBoss) {
      this.idealRange = 9 + Math.random() * 5;
    } else {
      this.idealRange = 8 + Math.random() * 8;
    }

    const upper = this.mesh.userData.upper || this.mesh;
    const old = this.mesh.userData.gun;
    if (old) {
      upper.remove(old);
      old.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
    }
    const gun = buildWorldGun(def.id);
    upper.add(gun);
    this.mesh.userData.gun = gun;
  }

  tryLoot(lootList, radius = 1.9) {
    if (!this.alive || this.isBoss || !lootList?.length) return null;
    let best = null;
    let bestDist = radius;
    for (const crate of lootList) {
      if (!crate.alive || crate.taken) continue;
      const dx = crate.mesh.position.x - this.position.x;
      const dz = crate.mesh.position.z - this.position.z;
      const d = Math.hypot(dx, dz);
      if (d < bestDist) {
        bestDist = d;
        best = crate;
      }
    }
    if (!best) return null;
    const kind = best.kind;
    if (isWeaponLoot(kind) && this.archetype === "assaulter") {
      const cur = Enemy.weaponRank(this.weaponId);
      const next = Enemy.weaponRank(kind);
      if (next <= cur) return null;
      const got = best.tryPickup(this.position, radius + 0.2);
      if (!got) return null;
      this.equipWeapon(got);
      return got;
    }
    if (kind === "health") {
      if (this.hp >= this.maxHp * 0.9) return null;
      const got = best.tryPickup(this.position, radius + 0.2);
      if (!got) return null;
      this.hp = Math.min(this.maxHp, this.hp + 35);
      return got;
    }
    return null;
  }

  damageBy(amount, opts = {}) {
    if (!this.alive) return false;
    const zone = opts.hitZone || (opts.headshot ? "head" : "body");
    const mul =
      opts.zoneMul != null
        ? opts.zoneMul
        : zone === "head"
          ? 2
          : zone === "limb"
            ? 0.75
            : 1;
    let dmg = amount * mul;
    const headshot = zone === "head";
    let armored = false;
    let armorBroken = false;

    // 胸甲机制：爆头绕过胸甲；高穿甲武器（栓狙/AK）削甲更快
    if (!headshot && this.armorHp > 0) {
      armored = true;
      const pen = opts.armorPen ?? 0.72;
      const absorbRatio = Math.max(0.25, 0.62 - pen * 0.28);
      const absorbed = Math.min(this.armorHp, dmg * absorbRatio);
      this.armorHp = Math.max(0, this.armorHp - absorbed * (0.85 + pen * 0.45));
      dmg = Math.max(2, dmg - absorbed);
      if (this.armorHp <= 0.1) {
        this.armorHp = 0;
        armorBroken = true;
        if (this.mesh.userData.armorPlate) {
          this.mesh.userData.armorPlate.visible = false;
        }
      }
    }

    const applied = Math.min(this.hp, dmg);
    this.hp -= dmg;
    this.damagedAt = performance.now();
    this.recoilAnim = Math.min(1, this.recoilAnim + 0.55);

    const flashTarget = headshot
      ? this.mesh.userData.head
      : armored && this.mesh.userData.armorPlate?.visible
        ? this.mesh.userData.armorPlate
        : this.mesh.userData.body;
    if (flashTarget?.material) {
      const tint = headshot ? 0xffd54f : armored ? 0x80deea : 0xffe082;
      flashTarget.material.emissive = new THREE.Color(tint);
      flashTarget.material.emissiveIntensity = headshot ? 0.9 : 0.65;
      const tid = setTimeout(() => {
        if (flashTarget.material) {
          if (this._uavMark && flashTarget === this.mesh.userData.body) {
            flashTarget.material.emissive.setHex(0x1e56a0);
            flashTarget.material.emissiveIntensity = 0.52;
          } else {
            flashTarget.material.emissiveIntensity = 0;
          }
        }
      }, 85);
      this._flashTimers.push(tid);
    }

    const killed = this.hp <= 0;
    this.lastHitInfo = {
      killed,
      headshot,
      armored,
      armorBroken,
      dmgApplied: applied,
    };

    if (killed) {
      this.alive = false;
      this.hp = 0;
      this.state = "down";
      if (this.laserLine) this.laserLine.visible = false;
      if (this.mesh.userData.statusSprite) this.mesh.userData.statusSprite.visible = false;
      return true;
    }

    this.state = "chase";
    this.strafeSign *= -1;
    this.tacticCd = 0;
    this.sprintBoost = this.archetype === "breacher" ? 1.48 : 1.32;

    if (!this.isBoss && this.archetype !== "heavy") {
      const hpFrac = this.hp / Math.max(1, this.maxHp);
      const ally = this.isAlly;
      const longHide = hpFrac < 0.4;
      const hideMs =
        this.archetype === "breacher"
          ? 240
          : ally
            ? longHide
              ? 850
              : 280
            : longHide
              ? 1350
              : 620;
      this.seekCoverUntil = performance.now() + hideMs + Math.random() * 350;
      this.pickCoverAwayFrom(opts.from || null);
      if (ally && !longHide) this.tacticRole = "push";
    }
    return false;
  }

  respondToHelp(player, focusBlue, until) {
    if (!this.alive || this.team !== "red") return;
    this.helpUntil = until || performance.now() + 14000;
    this.helpFocus = focusBlue || null;
    this.seekCoverUntil = 0;
    this.coverTarget = null;
    this.sprintBoost = 1.45;
    this.reactRange = Math.max(this.reactRange, 68);
    if (player?.position) {
      this.patrolTarget.copy(player.position);
      this.patrolTarget.x += (Math.random() - 0.5) * 5;
      this.patrolTarget.z += (Math.random() - 0.5) * 5;
    }
    this.state = focusBlue?.alive ? "chase" : "patrol";
  }

  pickCoverAwayFrom(threatPos) {
    const cover = this.world.coverPoints;
    if (!cover?.length) return;
    let best = null;
    let bestScore = -Infinity;
    for (const c of cover) {
      const travel = this.position.distanceTo(c);
      if (travel > 22) continue;
      let score = -travel * 0.4;
      if (threatPos) {
        score += c.distanceTo(threatPos) * 0.55;
        const fromThreat = _aim.set(threatPos.x, 1.5, threatPos.z);
        const coverEye = _tmp2.set(c.x, 1.2, c.z);
        const blocked = !hasLineOfSight(this.world, fromThreat, coverEye, 48);
        score += blocked ? 8 : -2;
      }
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    if (best) {
      this.coverTarget = best.clone();
      this.coverTarget.x += (Math.random() - 0.5) * 1.2;
      this.coverTarget.z += (Math.random() - 0.5) * 1.2;
    } else if (threatPos) {
      _tmp2.copy(this.position).sub(threatPos);
      _tmp2.y = 0;
      if (_tmp2.lengthSq() > 0.01) {
        _tmp2.normalize();
        this.coverTarget = this.position
          .clone()
          .addScaledVector(_tmp2, 6)
          .addScaledVector(_side.set(-_tmp2.z, 0, _tmp2.x), this.strafeSign * 3);
      }
    }
  }

  pickPatrol() {
    const sp = this.world.spawnPoints;
    const cover = this.world.coverPoints;
    if (this.holdZone && Math.random() < 0.72) {
      this.patrolTarget = this.holdZone.clone();
      this.patrolTarget.x += (Math.random() - 0.5) * 5;
      this.patrolTarget.z += (Math.random() - 0.5) * 5;
      return;
    }
    if (cover?.length && Math.random() < 0.55) {
      this.patrolTarget = cover[Math.floor(Math.random() * cover.length)].clone();
    } else {
      this.patrolTarget = sp[Math.floor(Math.random() * sp.length)].clone();
    }
    this.patrolTarget.x += (Math.random() - 0.5) * 4;
    this.patrolTarget.z += (Math.random() - 0.5) * 4;
  }

  replanCombat(toTarget, dist, units) {
    const fwd = _tmp2.copy(toTarget).normalize();
    const aggressive =
      this.isAlly ||
      this.archetype === "breacher" ||
      this.tacticRole === "push";
    const suppress =
      this.archetype === "marksman" ||
      this.tacticRole === "suppress";

    let slotAngle = this.flankSlot * ((Math.PI * 2) / 6);
    if (units && this.currentTarget) {
      const mates = [];
      for (const u of units) {
        if (!u.alive || u.team !== this.team) continue;
        if (u.currentTarget === this.currentTarget || u === this) mates.push(u);
      }
      const idx = Math.max(0, mates.indexOf(this));
      const n = Math.max(2, mates.length);
      slotAngle = (idx / n) * Math.PI * 2 + (this.isAlly ? 0.35 : 0);
      this.flankSlot = idx;
    }
    const ring = suppress
      ? this.idealRange + 3
      : aggressive
        ? Math.max(4.2, this.idealRange - 1.5)
        : this.idealRange;
    const aimX = this.position.x + toTarget.x;
    const aimZ = this.position.z + toTarget.z;
    const wantX = aimX + Math.cos(slotAngle) * ring;
    const wantZ = aimZ + Math.sin(slotAngle) * ring;
    this.moveDir.set(wantX - this.position.x, 0, wantZ - this.position.z);

    if (suppress) {
      _side.set(-fwd.z, 0, fwd.x).multiplyScalar(this.strafeSign * 0.45);
      this.moveDir.copy(_side).addScaledVector(fwd, dist > ring + 4 ? 0.3 : dist < ring - 3 ? -0.45 : 0.02);
      this.sprintBoost = 0.95;
    } else if (aggressive && dist > this.idealRange - 0.5) {
      this.moveDir.addScaledVector(fwd, 1.05);
      this.sprintBoost = this.archetype === "breacher" ? 1.48 : 1.38;
    } else if (dist < this.idealRange - 2.5) {
      _side.set(-fwd.z, 0, fwd.x).multiplyScalar(this.strafeSign);
      this.moveDir.copy(_side).multiplyScalar(1.05).addScaledVector(fwd, -0.35);
      this.sprintBoost = 1.15;
    } else {
      const press = aggressive ? 0.6 + Math.random() * 0.45 : 0.25 + Math.random() * 0.55;
      _side.set(-fwd.z, 0, fwd.x).multiplyScalar(this.strafeSign);
      this.moveDir.copy(_side).multiplyScalar(0.85).addScaledVector(fwd, press);
      this.sprintBoost = aggressive ? 1.32 : 1.15;
    }

    if (this.moveDir.lengthSq() > 0.0001) this.moveDir.normalize();
    if (Math.random() < 0.18) this.strafeSign *= -1;
    this.tacticCd = suppress ? 0.95 + Math.random() * 0.8 : 0.42 + Math.random() * 0.8;
  }

  syncTactics(units, now) {
    if (this.archetype === "marksman" || this.archetype === "breacher" || this.isBoss) return;
    if (now < this.tacticRoleUntil && this.tacticPartner?.alive) return;
    this.tacticRole = null;
    this.tacticPartner = null;
    if (!this.currentTarget || !units?.length) return;
    let best = null;
    let bestD = 16;
    for (const u of units) {
      if (u === this || !u.alive || u.team !== this.team) continue;
      if (u.currentTarget !== this.currentTarget && u.state === "patrol") continue;
      const d = this.position.distanceTo(u.position);
      if (d < bestD) {
        bestD = d;
        best = u;
      }
    }
    if (!best) return;
    const meFirst = (this.mesh.uuid || "") < (best.mesh.uuid || "");
    this.tacticRole = meFirst ? "suppress" : "push";
    this.tacticPartner = best;
    this.tacticRoleUntil = now + 2200 + Math.random() * 1200;
    if (!best.tacticPartner || best.tacticPartner === this || now > best.tacticRoleUntil) {
      best.tacticRole = meFirst ? "push" : "suppress";
      best.tacticPartner = this;
      best.tacticRoleUntil = this.tacticRoleUntil;
    }
  }

  pickTarget(player, units) {
    let best = null;
    let bestDist = Infinity;
    const helping = this.helpUntil && performance.now() < this.helpUntil;
    const range = helping ? Math.max(this.reactRange, 72) : this.reactRange;

    if (helping && this.helpFocus?.alive && !this.helpFocus.gone) {
      const d = this.position.distanceTo(this.helpFocus.position);
      if (d < range + 14) {
        return { kind: "unit", ref: this.helpFocus, dist: d };
      }
    }

    if (this.team === "blue" && player?.alive) {
      const d = this.position.distanceTo(player.position);
      if (d < range && d < bestDist) {
        bestDist = d;
        best = { kind: "player", ref: player, dist: d };
      }
    }

    for (const u of units) {
      if (!u || u === this || !u.alive || u.gone) continue;
      if (u.team === this.team) continue;
      const d = this.position.distanceTo(u.position);
      // 友军优先集火 Boss
      const scoreDist = u.isBoss ? d * 0.72 : d;
      if (d < range && scoreDist < bestDist) {
        bestDist = scoreDist;
        best = { kind: "unit", ref: u, dist: d };
      }
    }
    return best;
  }

  update(dt, player, units, onFire) {
    if (!this.alive) {
      this.fade -= dt * 0.75;
      this.mesh.rotation.x = THREE.MathUtils.lerp(this.mesh.rotation.x, Math.PI / 2, dt * 3.5);
      this.mesh.position.y = THREE.MathUtils.lerp(this.mesh.position.y, 0.14, dt * 2.5);
      this.mesh.traverse((o) => {
        if (o.material && !o.isSprite) {
          o.material.transparent = true;
          o.material.opacity = Math.max(0, this.fade);
        }
      });
      if (this.fade <= 0) this.remove();
      return;
    }

    const now = performance.now();
    if (this._uavMark && now > this._uavMark) {
      this.clearUavMark();
    }

    const list = units || [];
    const rallied = now < this.rallyBuffUntil;

    // 指挥官光环：鼓舞 16m 内蓝方友军移速与射速
    if (this.isBoss && this.team === "blue") {
      if (this.mesh.userData.auraRing) {
        const pulse = 1 + Math.sin(now * 0.004) * 0.08;
        this.mesh.userData.auraRing.scale.setScalar(pulse);
      }
      for (const u of list) {
        if (u !== this && u.alive && u.team === "blue") {
          if (this.position.distanceTo(u.position) <= 16) {
            u.rallyBuffUntil = now + 500;
          }
        }
      }
    }

    const seekingCover = now < this.seekCoverUntil && this.coverTarget;
    const target = this.pickTarget(player, list);
    this.currentTarget = target;
    if (target) this.syncTactics(list, now);

    let toTarget = null;
    let dist = Infinity;
    let los = false;
    const originProbe = _tmp2.set(this.position.x, 1.48, this.position.z);

    if (target) {
      const tp = target.ref.position;
      toTarget = _tmp.copy(tp).sub(this.position);
      toTarget.y = 0;
      dist = toTarget.length();
      const aimY = target.kind === "player" ? target.ref.eyeHeight ?? 1.7 : 1.45;
      los = hasLineOfSight(
        this.world,
        originProbe,
        _aim.set(tp.x, aimY, tp.z),
        this.fireRange + 4
      );
      if (!los && !seekingCover && !this.isBoss && Math.random() < 0.45) {
        this.seekCoverUntil = now + 520 + Math.random() * 420;
        this.pickCoverAwayFrom(tp);
      }
      this.state = dist < this.fireRange * 0.58 ? "attack" : "chase";
    } else if (this.state !== "patrol") {
      this.state = "patrol";
      this.tacticRole = null;
      this.tacticPartner = null;
    }

    // 指挥官战术投弹技能（带预警圈，给玩家走位空间）
    if (this.isBoss && this.onThrowGrenade && target && dist >= 9 && dist <= 34) {
      this.grenadeCd -= dt;
      if (this.grenadeCd <= 0) {
        this.grenadeCd = 7.2 + Math.random() * 2.4;
        const from = new THREE.Vector3(this.position.x, 1.85, this.position.z);
        this.onThrowGrenade(from, target.ref.position.clone(), this);
      }
    }

    if (this.isAlly && this.helpUntil && now < this.helpUntil && player?.position) {
      const toHelp = _tmp2.copy(player.position).sub(this.position);
      toHelp.y = 0;
      if (toHelp.length() > 10) {
        this.patrolTarget.copy(player.position);
        this.patrolTarget.x += (Math.random() - 0.5) * 4;
        this.patrolTarget.z += (Math.random() - 0.5) * 4;
        if (!target) this.state = "patrol";
      }
    }

    this.fireCd = Math.max(0, this.fireCd - dt * (rallied ? 1.22 : 1));
    this.tacticCd = Math.max(0, this.tacticCd - dt);
    this.sprintBoost = THREE.MathUtils.lerp(this.sprintBoost, 1, dt * 1.8);
    const speedEff = this.speed * (rallied ? 1.18 : 1);
    let moving = false;

    // 狙击手正在红外锁定时停步稳瞄
    const snipeLocking = this.archetype === "marksman" && this.snipeWindup > 0;

    if (!snipeLocking && seekingCover && this.coverTarget) {
      const to = _tmp2.copy(this.coverTarget).sub(this.position);
      to.y = 0;
      if (to.length() < 1.2) {
        this.seekCoverUntil = 0;
        if (this.tacticRole === "push") this.tacticCd = 0;
      } else {
        to.normalize();
        const rush = this.tacticRole === "push" || this.isAlly ? 1.35 : 1.15;
        this.position.addScaledVector(to, speedEff * rush * dt);
        this.mesh.lookAt(this.position.x + to.x, this.position.y, this.position.z + to.z);
        moving = true;
      }
    } else if (!snipeLocking && this.state === "patrol") {
      if (this.isAlly && player?.position) {
        const toP = _tmp2.copy(player.position).sub(this.position);
        toP.y = 0;
        const nearPlayer = toP.length();
        if (nearPlayer < 4.8 && nearPlayer > 0.05) {
          toP.normalize();
          _side.set(-toP.z, 0, toP.x).multiplyScalar(this.strafeSign);
          const shove = nearPlayer < 2.2 ? 1.6 : 1.1;
          this.position.addScaledVector(_side, speedEff * shove * dt);
          this.position.addScaledVector(toP, -(nearPlayer < 2.2 ? 1.1 : 0.45) * speedEff * dt);
          this.mesh.lookAt(this.position.x + toP.x, this.position.y, this.position.z + toP.z);
          moving = true;
        } else if (this.holdZone) {
          const toZ = _tmp2.copy(this.holdZone).sub(this.position);
          toZ.y = 0;
          if (toZ.length() > 6) {
            this.patrolTarget.copy(this.holdZone);
            this.patrolTarget.x += (Math.random() - 0.5) * 4;
            this.patrolTarget.z += (Math.random() - 0.5) * 4;
          }
        } else if (toP.length() > 12) {
          this.patrolTarget.copy(player.position);
          const obj = player.getObject?.() || player.yawObject;
          let fx = 0;
          let fz = -1;
          if (obj?.getWorldDirection) {
            obj.getWorldDirection(_tmp);
            fx = _tmp.x;
            fz = _tmp.z;
            const len = Math.hypot(fx, fz) || 1;
            fx /= len;
            fz /= len;
          }
          const flank = this.strafeSign || 1;
          this.patrolTarget.x += fx * 2.2 - fz * flank * 3.6;
          this.patrolTarget.z += fz * 2.2 + fx * flank * 3.6;
        }
      }
      if (!moving) {
        const to = _tmp2.copy(this.patrolTarget).sub(this.position);
        to.y = 0;
        if (to.length() < 1.4) this.pickPatrol();
        else {
          to.normalize();
          _side.set(-to.z, 0, to.x).multiplyScalar(Math.sin(this.walkPhase * 0.35) * 0.35);
          _move.copy(to).add(_side).normalize();
          this.position.addScaledVector(_move, speedEff * 0.72 * dt);
          this.mesh.lookAt(this.position.x + to.x, this.position.y, this.position.z + to.z);
          moving = true;
        }
      }
    } else if (toTarget) {
      if (dist > 0.01) {
        this.mesh.lookAt(
          this.position.x + toTarget.x,
          this.position.y,
          this.position.z + toTarget.z
        );
      }

      if (!snipeLocking) {
        if (this.tacticCd <= 0 || this.moveDir.lengthSq() < 0.01) {
          this.replanCombat(toTarget, dist, list);
        }
        const step = speedEff * this.sprintBoost * dt;
        this.position.addScaledVector(this.moveDir, step);
        moving = true;

        const moved = this.position.distanceTo(this.lastPos);
        if (moved < step * 0.2) {
          this.stuckTimer += dt;
          if (this.stuckTimer > 0.35) {
            this.strafeSign *= -1;
            this.flankSlot = (this.flankSlot + 1) % 6;
            this.replanCombat(toTarget, dist, list);
            this.stuckTimer = 0;
          }
        } else {
          this.stuckTimer = 0;
        }
        this.lastPos.copy(this.position);
      }
    }

    // 狙击手瞄准激光预警逻辑（瞄准 0.82s 后击发，提供清晰反制窗口）
    let readyToFire = false;
    if (this.archetype === "marksman" && this.team === "blue") {
      if (toTarget && los && dist < this.fireRange && this.fireCd <= 0) {
        this.snipeWindup += dt;
        if (this.laserLine) {
          const posAttr = this.laserLine.geometry.attributes.position;
          const aimY = target.kind === "player" ? (player.eyeHeight ?? 1.7) - 0.12 : 1.38;
          posAttr.setXYZ(0, this.position.x, 1.52, this.position.z);
          posAttr.setXYZ(1, target.ref.position.x, aimY, target.ref.position.z);
          posAttr.needsUpdate = true;
          this.laserLine.visible = true;
          this.laserLine.material.opacity = 0.25 + Math.min(0.65, this.snipeWindup * 0.75);
        }
        if (this.snipeWindup >= 0.82) {
          readyToFire = true;
          this.snipeWindup = 0;
          if (this.laserLine) this.laserLine.visible = false;
        }
      } else {
        this.snipeWindup = 0;
        if (this.laserLine) this.laserLine.visible = false;
      }
    } else if (toTarget && los && dist < this.fireRange && this.fireCd <= 0) {
      readyToFire = true;
    }

    if (readyToFire && target) {
      if (dist > 0.01) {
        this.mesh.lookAt(
          this.position.x + toTarget.x,
          this.position.y,
          this.position.z + toTarget.z
        );
      }
      const gap = this.baseFireGap || 0.45;
      const burst = !this.weaponDef?.chamberMs && this.weaponId !== "shotgun" && Math.random() < 0.55;
      this.fireCd = burst ? gap * 0.38 : gap * (0.72 + Math.random() * 0.3);
      this.lastFiredAt = now;
      this.recoilAnim = Math.min(1, this.recoilAnim + 0.42);

      const origin = new THREE.Vector3(this.position.x, 1.5, this.position.z);
      const aimPos =
        target.kind === "player"
          ? _aim.set(player.position.x, player.eyeHeight ?? 1.7, player.position.z)
          : _aim.set(target.ref.position.x, 1.42, target.ref.position.z);
      _shotDir.subVectors(aimPos, origin);
      const spread = (this.shotSpread || 0.025) + dist * 0.001;
      _shotDir.x += (Math.random() - 0.5) * spread;
      _shotDir.y += (Math.random() - 0.5) * spread * 0.7;
      _shotDir.z += (Math.random() - 0.5) * spread;
      _shotDir.normalize();

      const wallDist = this.world.raycastSolid(origin, _shotDir, this.fireRange + 2);
      const maxShot = Number.isFinite(wallDist) ? wallDist : this.fireRange + 2;
      const hitInfo = rayHitsStandingTarget(origin, _shotDir, target.ref.position, maxShot);
      const hit =
        !!hitInfo &&
        (!Number.isFinite(wallDist) || hitInfo.dist + 0.05 <= wallDist);

      onFire?.({
        damage: this.damage,
        hit,
        headshot: !!(hit && hitInfo.headshot),
        origin,
        dir: _shotDir.clone(),
        dist,
        traceDist: hit
          ? hitInfo.dist
          : Math.min(Number.isFinite(wallDist) ? wallDist : dist + 2, this.fireRange + 4),
        team: this.team,
        weaponId: this.weaponId,
        targetKind: target.kind,
        targetUnit: target.kind === "unit" ? target.ref : null,
      });
    }

    this.lootCd = Math.max(0, (this.lootCd || 0) - dt);
    if (this.lootCd <= 0 && this._lootList) {
      this.tryLoot(this._lootList);
      this.lootCd = 0.55 + Math.random() * 0.7;
    }

    // 关节化肢体动画（双腿迈步摆动 + 躯干呼吸/后坐仰冲）
    this.recoilAnim = Math.max(0, this.recoilAnim - dt * 6);
    const u = this.mesh.userData;
    if (moving) {
      const cadence = 8.5 * Math.min(1.4, this.sprintBoost);
      this.walkPhase += dt * cadence;
      const swing = Math.sin(this.walkPhase) * 0.52;
      if (u.legL) u.legL.rotation.x = swing;
      if (u.legR) u.legR.rotation.x = -swing;
      if (u.upper) {
        u.upper.rotation.x = 0.08 * this.sprintBoost - this.recoilAnim * 0.16;
        u.upper.rotation.y = Math.cos(this.walkPhase) * 0.05;
      }
      this.mesh.position.y = Math.abs(Math.cos(this.walkPhase)) * 0.035;
    } else {
      this.walkPhase += dt * 2.2;
      if (u.legL) u.legL.rotation.x = THREE.MathUtils.lerp(u.legL.rotation.x, 0, dt * 10);
      if (u.legR) u.legR.rotation.x = THREE.MathUtils.lerp(u.legR.rotation.x, 0, dt * 10);
      if (u.upper) {
        u.upper.rotation.x = Math.sin(this.walkPhase) * 0.015 - this.recoilAnim * 0.18;
        u.upper.rotation.y = THREE.MathUtils.lerp(u.upper.rotation.y, 0, dt * 8);
      }
      this.mesh.position.y = 0;
    }

    // 头顶状态条按需显隐与重绘
    if (u.statusSprite && player?.position) {
      const playerDist = this.position.distanceTo(player.position);
      const recentlyHit = now - this.damagedAt < 4500;
      const showTag =
        this.isBoss ||
        !!this._uavMark ||
        recentlyHit ||
        (this.isAlly ? playerDist < 22 && (this.hp < this.maxHp * 0.95 || now < this.helpUntil) : playerDist < 18 && los);
      u.statusSprite.visible = showTag;
      if (showTag) {
        redrawStatusSprite(u.statusSprite, {
          label: this.isAlly ? "红方友军" : this.archetypeLabel,
          team: this.team,
          hpFrac: this.hp / Math.max(1, this.maxHp),
          armorFrac: this.maxArmorHp > 0 ? this.armorHp / this.maxArmorHp : 0,
          isBoss: this.isBoss,
          uav: !!this._uavMark,
        });
      }
    }

    this.world.resolvePosition(this.position, this.radius);
  }

  remove() {
    for (const tid of this._flashTimers) clearTimeout(tid);
    this._flashTimers.length = 0;
    if (this.laserLine) {
      this.scene.remove(this.laserLine);
      this.laserLine.geometry.dispose();
      this.laserLine.material.dispose();
      this.laserLine = null;
    }
    this.scene.remove(this.mesh);
    this.mesh.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          m.map?.dispose?.();
          m.dispose?.();
        }
      }
    });
    this.gone = true;
  }
}

const LOOT_COLORS = {
  ammo: 0xc4a574,
  health: 0x6bbf7a,
  armor: 0x4dd0e1,
  grenade: 0xffa726,
  rifle: 0xc4a574,
  m4: 0x90a4ae,
  shotgun: 0xff8a65,
  sniper: 0xce93d8,
  pistol: 0xb0bec5,
};

const LOOT_LABEL = {
  ammo: "AMMO",
  health: "MED",
  armor: "ARMOR",
  grenade: "FRAG",
  rifle: "AK",
  m4: "M4",
  shotgun: "SG",
  sniper: "AWM",
  pistol: "P",
};

function makeCrateMat(color, opts = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.roughness ?? 0.55,
    metalness: opts.metalness ?? 0.35,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
  });
}

/**
 * 战术补给箱网格：移除逐箱 PointLight（彻底消除拾取/空投时的 PBR Shader 重编译掉帧），
 * 改用高辨识度自发光灯条与地面光环。
 */
function buildLootCrateMesh(kind) {
  const accent = LOOT_COLORS[kind] ?? 0x7ec8e3;
  const root = new THREE.Group();

  const bodyMat = makeCrateMat(0x4a5340, { roughness: 0.62, metalness: 0.28 });
  const lidMat = makeCrateMat(0x3d4536, { roughness: 0.58, metalness: 0.32 });
  const trimMat = makeCrateMat(0x2a2e28, { roughness: 0.45, metalness: 0.55 });
  const accentMat = makeCrateMat(accent, {
    roughness: 0.35,
    metalness: 0.25,
    emissive: accent,
    emissiveIntensity: 0.38,
  });
  const latchMat = makeCrateMat(0xb8a06a, { roughness: 0.35, metalness: 0.7 });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.62, 0.78), bodyMat);
  body.position.y = 0.31;
  body.castShadow = true;
  body.receiveShadow = true;
  root.add(body);

  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.1, 0.82), lidMat);
  lid.position.y = 0.67;
  lid.castShadow = true;
  root.add(lid);

  const stripeF = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.2, 0.04), accentMat);
  stripeF.position.set(0, 0.34, 0.4);
  const stripeB = stripeF.clone();
  stripeB.position.z = -0.4;
  root.add(stripeF, stripeB);

  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.05, 0.12), latchMat);
  latch.position.set(0, 0.74, 0.28);
  root.add(latch);

  const bead = new THREE.Mesh(
    new THREE.SphereGeometry(0.075, 10, 10),
    makeCrateMat(accent, {
      roughness: 0.2,
      metalness: 0.3,
      emissive: accent,
      emissiveIntensity: 0.85,
    })
  );
  bead.position.set(0.36, 0.78, 0);
  root.add(bead);

  const halo = new THREE.Mesh(
    new THREE.RingGeometry(0.55, 0.88, 28),
    new THREE.MeshBasicMaterial({
      color: accent,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  halo.rotation.x = -Math.PI / 2;
  halo.position.y = 0.03;
  root.add(halo);

  const label = LOOT_LABEL[kind] || "LOOT";
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 48;
  const ctx2d = canvas.getContext("2d");
  ctx2d.clearRect(0, 0, 128, 48);
  ctx2d.fillStyle = "rgba(12,16,10,0.8)";
  ctx2d.fillRect(6, 6, 116, 36);
  ctx2d.strokeStyle = `#${accent.toString(16).padStart(6, "0")}`;
  ctx2d.lineWidth = 3;
  ctx2d.strokeRect(6, 6, 116, 36);
  ctx2d.fillStyle = "#f4fae6";
  ctx2d.font = "bold 22px monospace";
  ctx2d.textAlign = "center";
  ctx2d.textBaseline = "middle";
  ctx2d.fillText(label, 64, 24);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const tag = new THREE.Mesh(
    new THREE.PlaneGeometry(0.74, 0.28),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  tag.position.set(0, 1.06, 0);
  root.add(tag);

  root.userData = { bead, halo, accent, label, tag, trimMat };
  return root;
}

export class LootCrate {
  constructor(scene, position, kind = "ammo") {
    this.scene = scene;
    this.kind = kind;
    this.alive = true;
    this.taken = false;
    this.mesh = buildLootCrateMesh(kind);
    this.mesh.position.copy(position);
    this.mesh.position.y = 0;
    scene.add(this.mesh);
    this.pulse = Math.random() * Math.PI * 2;
    this.baseY = 0;
  }

  update(dt) {
    if (!this.alive || !this.mesh) return;
    this.pulse += dt * 1.7;
    const bob = 0.04 + Math.sin(this.pulse) * 0.05;
    this.mesh.position.y = this.baseY + bob;
    this.mesh.rotation.y += dt * 0.45;
    const u = this.mesh.userData;
    if (u?.tag) {
      u.tag.rotation.y = -this.mesh.rotation.y;
    }
    if (u?.halo?.material) {
      u.halo.material.opacity = 0.26 + Math.sin(this.pulse * 1.5) * 0.16;
      u.halo.scale.setScalar(1 + Math.sin(this.pulse) * 0.06);
    }
    if (u?.bead?.material) {
      u.bead.material.emissiveIntensity = 0.55 + Math.sin(this.pulse * 2.2) * 0.35;
    }
  }

  tryPickup(playerPos, radius = 1.8) {
    if (!this.alive || !this.mesh) return null;
    const dx = playerPos.x - this.mesh.position.x;
    const dz = playerPos.z - this.mesh.position.z;
    if (dx * dx + dz * dz <= radius * radius) {
      this.alive = false;
      this.taken = true;
      this.hideForPickup();
      return this.kind;
    }
    return null;
  }

  hideForPickup() {
    if (!this.mesh) return;
    const mesh = this.mesh;
    mesh.visible = false;
    if (mesh.parent) this.scene.remove(mesh);
    this.mesh = null;
    const dispose = () => this._disposeObject(mesh);
    if (typeof requestIdleCallback === "function") {
      requestIdleCallback(dispose, { timeout: 240 });
    } else {
      setTimeout(dispose, 0);
    }
  }

  _disposeObject(root) {
    if (!root) return;
    root.traverse((o) => {
      if (o.geometry) o.geometry.dispose();
      const mats = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
      for (const m of mats) {
        if (!m) continue;
        if (m.map) m.map.dispose?.();
        m.dispose?.();
      }
    });
  }

  disposeMesh() {
    if (!this.mesh) return;
    if (this.mesh.parent) this.scene.remove(this.mesh);
    this._disposeObject(this.mesh);
    this.mesh = null;
  }

  dispose() {
    if (!this.taken) this.disposeMesh();
    this.alive = false;
    this.taken = true;
    this.gone = true;
  }
}
