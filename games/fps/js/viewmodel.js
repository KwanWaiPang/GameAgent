import * as THREE from "three";

function gunWoodMap() {
  if (gunWoodMap.tex) return gunWoodMap.tex;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#d7b48a";
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y++) {
    const band = 0.04 + (y % 9 === 0 ? 0.1 : 0) + Math.sin(y * 0.45) * 0.03;
    ctx.fillStyle = `rgba(70,36,12,${band})`;
    ctx.fillRect(0, y, 128, 1);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  gunWoodMap.tex = tex;
  return tex;
}

function muzzleStarMap() {
  if (muzzleStarMap.tex) return muzzleStarMap.tex;
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 60);
  g.addColorStop(0, "rgba(255,255,240,1)");
  g.addColorStop(0.26, "rgba(255,214,112,0.92)");
  g.addColorStop(0.62, "rgba(255,132,36,0.42)");
  g.addColorStop(1, "rgba(255,90,10,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);

  // 星芒尖刺
  ctx.save();
  ctx.translate(64, 64);
  for (let i = 0; i < 6; i++) {
    ctx.rotate(Math.PI / 3);
    const sg = ctx.createLinearGradient(0, 0, 62, 0);
    sg.addColorStop(0, "rgba(255,250,210,0.95)");
    sg.addColorStop(0.5, "rgba(255,180,68,0.55)");
    sg.addColorStop(1, "rgba(255,120,20,0)");
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(62, 0);
    ctx.lineTo(0, 6);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  muzzleStarMap.tex = tex;
  return tex;
}

/** 多瓣星芒立体枪口焰（取代原本的单调黄球） */
function createMuzzleFlash(size = 0.16) {
  const group = new THREE.Group();
  const mat = new THREE.MeshBasicMaterial({
    map: muzzleStarMap(),
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });

  const front = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat);
  const sideA = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.35, size * 0.62), mat);
  sideA.rotation.y = Math.PI / 2;
  sideA.position.z = -size * 0.35;
  const sideB = new THREE.Mesh(new THREE.PlaneGeometry(size * 1.35, size * 0.62), mat);
  sideB.rotation.y = Math.PI / 2;
  sideB.rotation.x = Math.PI / 2;
  sideB.position.z = -size * 0.35;

  group.add(front, sideA, sideB);
  group.userData.mat = mat;
  return group;
}

/**
 * 第一人称战术手套与迷彩袖口：固定在枪身左护木与右握把上，彻底解决“悬浮幽灵枪”问题
 */
function attachViewHands(gun, { leftPos, leftRot, rightPos, rightRot }) {
  const sleeveMat = new THREE.MeshStandardMaterial({
    color: 0x454e38,
    roughness: 0.88,
    metalness: 0.04,
  });
  const cuffMat = new THREE.MeshStandardMaterial({
    color: 0x2b3024,
    roughness: 0.82,
    metalness: 0.08,
  });
  const gloveMat = new THREE.MeshStandardMaterial({
    color: 0x212320,
    roughness: 0.72,
    metalness: 0.12,
  });
  const padMat = new THREE.MeshStandardMaterial({
    color: 0x373b34,
    roughness: 0.58,
    metalness: 0.22,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xc9a382,
    roughness: 0.78,
    metalness: 0.02,
  });
  const watchScreen = new THREE.MeshBasicMaterial({ color: 0x8be29b });

  function buildArm(isLeft) {
    const arm = new THREE.Group();
    arm.userData.noWood = true;

    // 小臂迷彩衣袖
    const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.086, 0.34), sleeveMat);
    forearm.position.set(0, -0.02, 0.21);
    arm.add(forearm);

    // 袖口收束带
    const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.09, 0.045), cuffMat);
    cuff.position.set(0, -0.015, 0.045);
    arm.add(cuff);

    // 左腕战术手表
    if (isLeft) {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.092, 0.024), gloveMat);
      strap.position.set(0, -0.014, 0.068);
      const dial = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.01, 0.026), watchScreen);
      dial.position.set(0.018, 0.034, 0.068);
      arm.add(strap, dial);
    }

    // 手腕露肤过渡
    const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.068, 0.025), skinMat);
    wrist.position.set(0, -0.01, 0.02);
    arm.add(wrist);

    // 战术半指/全指作战手套掌部 + 护具背甲
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.074, 0.076, 0.085), gloveMat);
    palm.position.set(0, -0.008, -0.025);
    arm.add(palm);

    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.02, 0.046), padMat);
    knuckle.position.set(0, 0.032, -0.026);
    arm.add(knuckle);

    // 握持四指与拇指
    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.056, 0.052), gloveMat);
    fingers.position.set(isLeft ? 0.012 : -0.008, 0.005, -0.076);
    fingers.rotation.y = isLeft ? 0.25 : -0.1;
    arm.add(fingers);

    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.028, 0.052), gloveMat);
    thumb.position.set(isLeft ? 0.036 : -0.036, 0.026, -0.035);
    thumb.rotation.y = isLeft ? -0.35 : 0.35;
    arm.add(thumb);

    arm.traverse((o) => {
      o.userData.noWood = true;
    });
    return arm;
  }

  const leftArm = buildArm(true);
  leftArm.position.set(...leftPos);
  leftArm.rotation.set(...leftRot);
  gun.add(leftArm);

  const rightArm = buildArm(false);
  rightArm.position.set(...rightPos);
  rightArm.rotation.set(...rightRot);
  gun.add(rightArm);

  return { leftArm, rightArm };
}

function finishGun(root) {
  root.traverse((obj) => {
    if (obj.userData?.noWood) return;
    const mat = obj.material;
    if (!mat || !mat.isMeshStandardMaterial) return;
    mat.envMapIntensity = mat.metalness > 0.4 ? 1.25 : 0.45;
    if (mat.metalness < 0.2 && !mat.map) {
      mat.map = gunWoodMap();
      mat.roughness = Math.min(mat.roughness, 0.72);
    }
  });
}

/**
 * 统一的一人称武器控制器：支持平滑开镜、鼠标摆动(Sway)、冲刺抱枪、切枪抬手、换弹倾侧、抛壳锚点
 */
function createViewController({
  root,
  gun,
  flash,
  ejectOffset = [0.055, 0.03, -0.02],
  hipPos,
  adsPos,
  hipRot = [0.03, 0.1, 0.03],
  adsRot = [0.01, 0.01, 0.0],
  recoilDecay = 8.5,
  kickAmount = 1.0,
  kickZ = 0.06,
  kickPitch = 0.11,
  flashDuration = 0.045,
  hideWhenScoped = false,
  onAnimatePart = null,
}) {
  const ejectAnchor = new THREE.Object3D();
  ejectAnchor.position.set(...ejectOffset);
  gun.add(ejectAnchor);

  const state = {
    recoil: 0,
    bob: 0,
    flashTimer: 0,
    adsLerp: 0,
    reloadLerp: 0,
    sprintLerp: 0,
    swayX: 0,
    swayY: 0,
  };

  return {
    root,
    gun,
    flash,
    state,
    setVisible(v) {
      root.visible = v;
    },
    getEjectWorldPos(outVec) {
      gun.updateMatrixWorld(true);
      return ejectAnchor.getWorldPosition(outVec);
    },
    kick() {
      state.recoil = kickAmount;
      state.flashTimer = flashDuration;
      if (flash.userData?.mat) {
        flash.userData.mat.opacity = 0.95;
      }
      flash.rotation.z = Math.random() * Math.PI * 2;
      flash.scale.setScalar(0.9 + Math.random() * 0.45);
    },
    update(dt, moving, reloading, opts = {}) {
      state.recoil = Math.max(0, state.recoil - dt * recoilDecay);
      if (state.flashTimer > 0) {
        state.flashTimer -= dt;
        const mat = flash.userData?.mat;
        if (mat) {
          mat.opacity = state.flashTimer > 0 ? (state.flashTimer / flashDuration) * 0.95 : 0;
        }
      }

      const aiming = !!opts.aiming && !reloading;
      const sprinting = !!opts.sprinting && moving && !aiming && !reloading;
      state.adsLerp = THREE.MathUtils.lerp(state.adsLerp, aiming ? 1 : 0, 1 - Math.pow(0.0002, dt));
      state.reloadLerp = THREE.MathUtils.lerp(state.reloadLerp, reloading ? 1 : 0, 1 - Math.pow(0.001, dt));
      state.sprintLerp = THREE.MathUtils.lerp(state.sprintLerp, sprinting ? 1 : 0, 1 - Math.pow(0.001, dt));

      // 鼠标视角惯性摆动
      const targetSwayX = THREE.MathUtils.clamp(-(opts.swayX || 0) * 0.04, -0.035, 0.035);
      const targetSwayY = THREE.MathUtils.clamp((opts.swayY || 0) * 0.04, -0.03, 0.03);
      state.swayX = THREE.MathUtils.lerp(state.swayX, targetSwayX, 1 - Math.pow(0.0005, dt));
      state.swayY = THREE.MathUtils.lerp(state.swayY, targetSwayY, 1 - Math.pow(0.0005, dt));

      const bobRate = moving ? (sprinting ? 14 : opts.crouching ? 7 : 10.2) : 2.1;
      state.bob += dt * bobRate;

      const bobScale = (1 - state.adsLerp * 0.78) * (sprinting ? 1.45 : 1);
      const bobY = Math.sin(state.bob) * (moving ? 0.012 : 0.0035) * bobScale;
      const bobX = Math.cos(state.bob * 0.5) * (moving ? 0.0085 : 0.0018) * bobScale;

      const bx = THREE.MathUtils.lerp(hipPos[0], adsPos[0], state.adsLerp);
      const by = THREE.MathUtils.lerp(hipPos[1], adsPos[1], state.adsLerp);
      const bz = THREE.MathUtils.lerp(hipPos[2], adsPos[2], state.adsLerp);

      const rx = THREE.MathUtils.lerp(hipRot[0], adsRot[0], state.adsLerp);
      const ry = THREE.MathUtils.lerp(hipRot[1], adsRot[1], state.adsLerp);
      const rz = THREE.MathUtils.lerp(hipRot[2], adsRot[2], state.adsLerp);

      const switchDrop = (1 - (opts.switchAlpha ?? 1)) * 0.22;
      const reloadDrop = state.reloadLerp * 0.14;
      const sprintX = state.sprintLerp * -0.07;
      const sprintY = state.sprintLerp * -0.045;

      const kz = state.recoil * kickZ * (1 - state.adsLerp * 0.38);
      const kp = state.recoil * kickPitch * (1 - state.adsLerp * 0.42);

      gun.position.set(
        bx + bobX + state.swayX * (1 - state.adsLerp * 0.65) + sprintX,
        by + bobY + state.swayY * (1 - state.adsLerp * 0.65) - reloadDrop - switchDrop + sprintY,
        bz + kz
      );
      gun.rotation.set(
        rx + kp - state.reloadLerp * 0.28 - state.sprintLerp * 0.16,
        ry + state.sprintLerp * 0.42 + state.reloadLerp * 0.22 + state.swayX * 0.9,
        rz + state.recoil * 0.02 + state.reloadLerp * 0.32 + state.sprintLerp * 0.14
      );

      // 枪口焰同步在枪管最前端
      flash.visible = !(hideWhenScoped && state.adsLerp > 0.72);
      gun.visible = !(hideWhenScoped && state.adsLerp > 0.72);

      onAnimatePart?.(state, opts);
    },
  };
}

/** 第一人称 AK-47 */
export function createAK47ViewModel() {
  const root = new THREE.Group();
  root.name = "ak47View";

  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.82, metalness: 0.05 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x2c302a, roughness: 0.42, metalness: 0.78 });
  const darkMetal = new THREE.MeshStandardMaterial({ color: 0x181a17, roughness: 0.38, metalness: 0.86 });
  const gripWood = new THREE.MeshStandardMaterial({ color: 0x8a5a2b, roughness: 0.78, metalness: 0.05 });

  const gun = new THREE.Group();

  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.086, 0.098, 0.42), metal);
  gun.add(receiver);

  const dustCover = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.042, 0.28), darkMetal);
  dustCover.position.set(0, 0.06, -0.02);
  gun.add(dustCover);

  // 右侧拉机柄（随射击往复运动）
  const boltHandle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.016, 0.03), darkMetal);
  boltHandle.position.set(0.056, 0.042, -0.05);
  gun.add(boltHandle);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.018, 0.38, 10), darkMetal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.02, -0.38);
  gun.add(barrel);

  const muzzle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.018, 0.06, 8), darkMetal);
  muzzle.rotation.x = Math.PI / 2;
  muzzle.position.set(0, 0.02, -0.58);
  gun.add(muzzle);

  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.084, 0.082, 0.21), wood);
  handguard.position.set(0, -0.018, -0.22);
  gun.add(handguard);

  const gasTube = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.017, 0.19, 8), wood);
  gasTube.rotation.x = Math.PI / 2;
  gasTube.position.set(0, 0.044, -0.21);
  gun.add(gasTube);

  const gasBlock = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.05, 0.06), metal);
  gasBlock.position.set(0, 0.055, -0.32);
  gun.add(gasBlock);

  const frontSight = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.052, 0.022), darkMetal);
  frontSight.position.set(0, 0.072, -0.5);
  gun.add(frontSight);

  const rearSight = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.028, 0.045), darkMetal);
  rearSight.position.set(0, 0.084, 0.07);
  gun.add(rearSight);

  const magGroup = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.068, 0.078), darkMetal);
    const t = i / 4;
    seg.position.set(0, -0.115 - t * 0.155, 0.02 + t * 0.058);
    seg.rotation.x = -0.35 * t;
    magGroup.add(seg);
  }
  gun.add(magGroup);

  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.052, 0.14, 0.068), gripWood);
  grip.position.set(0, -0.12, 0.12);
  grip.rotation.x = 0.35;
  gun.add(grip);

  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.09, 0.28), wood);
  stock.position.set(0, -0.005, 0.32);
  gun.add(stock);
  const stockEnd = new THREE.Mesh(new THREE.BoxGeometry(0.076, 0.118, 0.036), darkMetal);
  stockEnd.position.set(0, -0.012, 0.465);
  gun.add(stockEnd);

  finishGun(gun);
  attachViewHands(gun, {
    leftPos: [-0.055, -0.065, -0.18],
    leftRot: [0.18, -0.28, 0.22],
    rightPos: [0.02, -0.12, 0.17],
    rightRot: [0.22, 0.06, -0.08],
  });

  const flash = createMuzzleFlash(0.19);
  flash.position.set(0, 0.02, -0.64);
  gun.add(flash);
  root.add(gun);

  return createViewController({
    root,
    gun,
    flash,
    ejectOffset: [0.06, 0.04, -0.04],
    hipPos: [0.22, -0.26, -0.52],
    adsPos: [0.0, -0.155, -0.4],
    hipRot: [0.03, 0.1, 0.03],
    adsRot: [0.008, 0.0, 0.0],
    recoilDecay: 8.5,
    kickAmount: 1.0,
    kickZ: 0.065,
    kickPitch: 0.1,
    onAnimatePart(state) {
      boltHandle.position.z = -0.05 + state.recoil * 0.075;
    },
  });
}

/** 战术手枪 */
export function createPistolViewModel() {
  const root = new THREE.Group();
  root.name = "pistolView";
  const metal = new THREE.MeshStandardMaterial({ color: 0x262a28, roughness: 0.36, metalness: 0.82 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1a, roughness: 0.72, metalness: 0.22 });
  const sightGlow = new THREE.MeshBasicMaterial({ color: 0x9cff88 });

  const gun = new THREE.Group();
  const slide = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.052, 0.22), metal);
  slide.position.set(0, 0.02, -0.01);
  gun.add(slide);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.032, 0.19), frameMat);
  frame.position.set(0, -0.018, 0.0);
  gun.add(frame);

  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.1, 8), metal);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.018, -0.14);
  gun.add(barrel);

  const frontDot = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.012, 0.012), sightGlow);
  frontDot.position.set(0, 0.05, -0.105);
  gun.add(frontDot);

  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.125, 0.058), frameMat);
  handle.position.set(0, -0.082, 0.048);
  handle.rotation.x = 0.24;
  gun.add(handle);

  finishGun(gun);
  attachViewHands(gun, {
    leftPos: [-0.038, -0.095, 0.07],
    leftRot: [0.24, -0.22, 0.18],
    rightPos: [0.022, -0.095, 0.085],
    rightRot: [0.24, 0.08, -0.08],
  });

  const flash = createMuzzleFlash(0.13);
  flash.position.set(0, 0.02, -0.2);
  gun.add(flash);
  root.add(gun);

  return createViewController({
    root,
    gun,
    flash,
    ejectOffset: [0.035, 0.04, -0.01],
    hipPos: [0.19, -0.21, -0.4],
    adsPos: [0.0, -0.135, -0.33],
    hipRot: [0.02, 0.05, 0.02],
    adsRot: [0.0, 0.0, 0.0],
    recoilDecay: 11,
    kickAmount: 1.0,
    kickZ: 0.055,
    kickPitch: 0.15,
    flashDuration: 0.038,
    onAnimatePart(state) {
      slide.position.z = -0.01 + state.recoil * 0.045;
    },
  });
}

/** M4A1 卡宾枪（带全息红点镜） */
export function createM4ViewModel() {
  const root = new THREE.Group();
  root.name = "m4View";
  const polymer = new THREE.MeshStandardMaterial({ color: 0x2b302d, roughness: 0.55, metalness: 0.35 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x151816, roughness: 0.38, metalness: 0.85 });
  const accent = new THREE.MeshStandardMaterial({ color: 0x424b45, roughness: 0.48, metalness: 0.5 });

  const gun = new THREE.Group();
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.078, 0.09, 0.34), polymer);
  gun.add(receiver);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.022, 0.34), accent);
  rail.position.set(0, 0.052, -0.05);
  gun.add(rail);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.32, 10), dark);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.016, -0.32);
  gun.add(barrel);
  const handguard = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.072, 0.2), polymer);
  handguard.position.set(0, 0.004, -0.2);
  gun.add(handguard);
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.145, 0.056), dark);
  mag.position.set(0, -0.11, 0.015);
  mag.rotation.x = -0.08;
  gun.add(mag);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.068, 0.18), polymer);
  stock.position.set(0, 0.0, 0.23);
  gun.add(stock);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.11, 0.052), dark);
  grip.position.set(0, -0.085, 0.085);
  grip.rotation.x = 0.24;
  gun.add(grip);

  // 红点瞄具
  const optic = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.076, 16, 1, true), dark);
  optic.rotation.x = Math.PI / 2;
  optic.position.set(0, 0.086, -0.02);
  gun.add(optic);
  const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.0032, 6, 16), accent);
  bezel.position.set(0, 0.086, 0.018);
  gun.add(bezel);
  const reticle = new THREE.Mesh(
    new THREE.CircleGeometry(0.0038, 16),
    new THREE.MeshBasicMaterial({ color: 0xff2b1a, transparent: true, opacity: 0.95, toneMapped: false })
  );
  reticle.position.set(0, 0.086, 0.02);
  gun.add(reticle);

  finishGun(gun);
  attachViewHands(gun, {
    leftPos: [-0.052, -0.058, -0.17],
    leftRot: [0.18, -0.28, 0.22],
    rightPos: [0.018, -0.105, 0.135],
    rightRot: [0.22, 0.06, -0.08],
  });

  const flash = createMuzzleFlash(0.17);
  flash.position.set(0, 0.016, -0.5);
  gun.add(flash);
  root.add(gun);

  return createViewController({
    root,
    gun,
    flash,
    ejectOffset: [0.055, 0.032, -0.02],
    hipPos: [0.2, -0.24, -0.49],
    adsPos: [0.0, -0.145, -0.37],
    hipRot: [0.025, 0.08, 0.02],
    adsRot: [0.005, 0.0, 0.0],
    recoilDecay: 10.5,
    kickAmount: 0.85,
    kickZ: 0.052,
    kickPitch: 0.085,
    flashDuration: 0.035,
  });
}

/** 战术霰弹枪（含泵动护木往复动画） */
export function createShotgunViewModel() {
  const root = new THREE.Group();
  root.name = "shotgunView";
  const wood = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.82, metalness: 0.05 });
  const metal = new THREE.MeshStandardMaterial({ color: 0x2c302a, roughness: 0.42, metalness: 0.78 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x181a17, roughness: 0.38, metalness: 0.85 });

  const gun = new THREE.Group();
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.098, 0.28), metal);
  gun.add(receiver);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.44, 10), dark);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.024, -0.34);
  gun.add(barrel);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.34, 8), metal);
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, -0.022, -0.26);
  gun.add(tube);
  const pump = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.072, 0.16), wood);
  pump.position.set(0, -0.022, -0.2);
  gun.add(pump);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.085, 0.22), wood);
  stock.position.set(0, -0.015, 0.22);
  gun.add(stock);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.105, 0.058), wood);
  grip.position.set(0, -0.082, 0.07);
  grip.rotation.x = 0.22;
  gun.add(grip);

  finishGun(gun);
  const hands = attachViewHands(gun, {
    leftPos: [-0.048, -0.068, -0.18],
    leftRot: [0.18, -0.26, 0.2],
    rightPos: [0.02, -0.1, 0.12],
    rightRot: [0.2, 0.06, -0.08],
  });

  const flash = createMuzzleFlash(0.25);
  flash.position.set(0, 0.024, -0.58);
  gun.add(flash);
  root.add(gun);

  return createViewController({
    root,
    gun,
    flash,
    ejectOffset: [0.055, 0.032, -0.02],
    hipPos: [0.19, -0.26, -0.48],
    adsPos: [0.0, -0.16, -0.37],
    hipRot: [0.04, 0.09, 0.03],
    adsRot: [0.01, 0.0, 0.0],
    recoilDecay: 6.5,
    kickAmount: 1.35,
    kickZ: 0.095,
    kickPitch: 0.18,
    flashDuration: 0.055,
    onAnimatePart(state) {
      // 射击后泵动护木与左手后拉上膛
      const pumpPull = Math.sin(Math.min(1, state.recoil) * Math.PI) * 0.065;
      pump.position.z = -0.2 + pumpPull;
      hands.leftArm.position.z = -0.18 + pumpPull;
    },
  });
}

/** AWM 栓动狙击步枪（开镜进入高倍光学瞄准镜界面） */
export function createSniperViewModel() {
  const root = new THREE.Group();
  root.name = "sniperView";
  const polymer = new THREE.MeshStandardMaterial({ color: 0x3b4836, roughness: 0.68, metalness: 0.18 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x161916, roughness: 0.36, metalness: 0.86 });
  const glass = new THREE.MeshStandardMaterial({
    color: 0x88bbdd,
    roughness: 0.15,
    metalness: 0.65,
    transparent: true,
    opacity: 0.72,
  });

  const gun = new THREE.Group();
  const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.084, 0.34), polymer);
  gun.add(receiver);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.015, 0.56, 10), dark);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.018, -0.42);
  gun.add(barrel);
  const muzzleBrake = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.028, 0.07), dark);
  muzzleBrake.position.set(0, 0.018, -0.71);
  gun.add(muzzleBrake);

  const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.22, 12), dark);
  scope.rotation.x = Math.PI / 2;
  scope.position.set(0, 0.084, -0.02);
  gun.add(scope);
  const bellFront = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.06, 12), dark);
  bellFront.rotation.x = Math.PI / 2;
  bellFront.position.set(0, 0.084, -0.15);
  gun.add(bellFront);
  const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.012, 12), glass);
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, 0.084, -0.182);
  gun.add(lens);

  const boltKnob = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), dark);
  boltKnob.position.set(0.052, 0.025, 0.05);
  gun.add(boltKnob);

  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.1, 0.075), dark);
  mag.position.set(0, -0.09, 0.01);
  gun.add(mag);
  const stock = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.078, 0.24), polymer);
  stock.position.set(0, -0.01, 0.25);
  gun.add(stock);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.1, 0.052), polymer);
  grip.position.set(0, -0.082, 0.1);
  grip.rotation.x = 0.2;
  gun.add(grip);
  const bipod = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.022, 0.03), dark);
  bipod.position.set(0, -0.048, -0.28);
  gun.add(bipod);

  finishGun(gun);
  attachViewHands(gun, {
    leftPos: [-0.05, -0.058, -0.16],
    leftRot: [0.18, -0.28, 0.22],
    rightPos: [0.02, -0.105, 0.145],
    rightRot: [0.22, 0.06, -0.08],
  });

  const flash = createMuzzleFlash(0.24);
  flash.position.set(0, 0.018, -0.76);
  gun.add(flash);
  root.add(gun);

  return createViewController({
    root,
    gun,
    flash,
    ejectOffset: [0.055, 0.034, 0.02],
    hipPos: [0.2, -0.26, -0.52],
    adsPos: [0.0, -0.14, -0.34],
    hipRot: [0.02, 0.09, 0.02],
    adsRot: [0.0, 0.0, 0.0],
    recoilDecay: 5.8,
    kickAmount: 1.45,
    kickZ: 0.105,
    kickPitch: 0.2,
    flashDuration: 0.05,
    hideWhenScoped: true,
    onAnimatePart(state, opts) {
      const chamber = opts.chamberAlpha || 0;
      boltKnob.position.z = 0.05 + Math.sin(chamber * Math.PI) * 0.065;
      boltKnob.position.y = 0.025 + Math.sin(chamber * Math.PI) * 0.022;
    },
  });
}
