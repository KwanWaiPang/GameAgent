import * as THREE from "three";

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);
const _dummy = new THREE.Object3D();
const _zeroMat = new THREE.Matrix4().makeScale(0, 0, 0);

function makeSmokeTex() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  g.addColorStop(0, "rgba(255,255,255,0.95)");
  g.addColorStop(0.45, "rgba(255,255,255,0.55)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * 统一特效与投掷物系统（对象池复用，零动态增删光源，避免 PBR Shader 重编译卡顿）
 */
export function createFxSystem(scene, world) {
  const root = new THREE.Group();
  root.name = "fps-fx-root";
  scene.add(root);

  // 1. 通用粒子池（火花 / 弹着点烟尘 / 爆炸火球 / 空投彩烟）—— 单次 Draw Call
  const MAX_PARTICLES = 320;
  const positions = new Float32Array(MAX_PARTICLES * 3);
  const colors = new Float32Array(MAX_PARTICLES * 3);
  const sizes = new Float32Array(MAX_PARTICLES);
  const alphas = new Float32Array(MAX_PARTICLES);
  const kinds = new Float32Array(MAX_PARTICLES); // 0 = spark, 1 = soft smoke

  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  pGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  pGeo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  pGeo.setAttribute("aAlpha", new THREE.BufferAttribute(alphas, 1));
  pGeo.setAttribute("aKind", new THREE.BufferAttribute(kinds, 1));

  const pMat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    uniforms: {
      uScale: { value: Math.max(300, window.innerHeight * 0.72) },
    },
    vertexShader: /* glsl */ `
      attribute float aSize;
      attribute float aAlpha;
      attribute float aKind;
      varying vec3 vColor;
      varying float vAlpha;
      varying float vKind;
      uniform float uScale;
      void main() {
        vColor = color;
        vAlpha = aAlpha;
        vKind = aKind;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = clamp(aSize * uScale / max(0.4, -mv.z), 1.5, 220.0);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vColor;
      varying float vAlpha;
      varying float vKind;
      void main() {
        vec2 p = gl_PointCoord * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float mask = vKind > 0.5
          ? pow(1.0 - r, 1.65) * 0.72
          : pow(1.0 - smoothstep(0.0, 1.0, r), 2.1);
        float a = mask * vAlpha;
        if (a < 0.01) discard;
        gl_FragColor = vec4(vColor, a);
      }
    `,
  });
  const pointsMesh = new THREE.Points(pGeo, pMat);
  pointsMesh.frustumCulled = false;
  pointsMesh.renderOrder = 4;
  root.add(pointsMesh);

  const particles = Array.from({ length: MAX_PARTICLES }, () => ({
    x: 0, y: -999, z: 0,
    vx: 0, vy: 0, vz: 0,
    r: 1, g: 1, b: 1,
    size: 0, grow: 0,
    gravity: 0,
    life: 0, maxLife: 1,
    kind: 0,
  }));
  let pCursor = 0;

  function emitParticle(opts) {
    const p = particles[pCursor];
    pCursor = (pCursor + 1) % MAX_PARTICLES;
    p.x = opts.x;
    p.y = opts.y;
    p.z = opts.z;
    p.vx = opts.vx || 0;
    p.vy = opts.vy || 0;
    p.vz = opts.vz || 0;
    p.r = opts.r ?? 1;
    p.g = opts.g ?? 0.85;
    p.b = opts.b ?? 0.45;
    p.size = opts.size ?? 0.12;
    p.grow = opts.grow ?? 0;
    p.gravity = opts.gravity ?? 9.5;
    p.life = p.maxLife = opts.life ?? 0.35;
    p.kind = opts.smoke ? 1 : 0;
  }

  // 2. 黄铜弹壳抛射池（InstancedMesh —— 单次 Draw Call）
  const MAX_CASINGS = 28;
  const casingGeo = new THREE.CylinderGeometry(0.006, 0.007, 0.042, 6);
  const casingMat = new THREE.MeshStandardMaterial({
    color: 0xd4aa4a,
    roughness: 0.32,
    metalness: 0.82,
  });
  const casingMesh = new THREE.InstancedMesh(casingGeo, casingMat, MAX_CASINGS);
  casingMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  casingMesh.frustumCulled = false;
  root.add(casingMesh);
  const casings = Array.from({ length: MAX_CASINGS }, (_, i) => {
    casingMesh.setMatrixAt(i, _zeroMat);
    return {
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      rot: new THREE.Euler(),
      spin: new THREE.Vector3(),
      life: 0,
      bounced: false,
    };
  });
  let casingCursor = 0;

  // 3. 弹孔贴花池（InstancedMesh —— 单次 Draw Call）
  const MAX_DECALS = 40;
  const decalGeo = new THREE.CircleGeometry(0.065, 8);
  const decalMat = new THREE.MeshBasicMaterial({
    color: 0x1a1916,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const decalMesh = new THREE.InstancedMesh(decalGeo, decalMat, MAX_DECALS);
  decalMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  decalMesh.frustumCulled = false;
  root.add(decalMesh);
  const decals = Array.from({ length: MAX_DECALS }, (_, i) => {
    decalMesh.setMatrixAt(i, _zeroMat);
    return { life: 0, mat: new THREE.Matrix4() };
  });
  let decalCursor = 0;

  // 4. 固定单槽爆炸闪光灯（常驻场景，平时 intensity = 0，杜绝动态增删光源卡顿）
  const blastLight = new THREE.PointLight(0xffa448, 0, 22, 2);
  blastLight.position.set(0, -50, 0);
  root.add(blastLight);
  let blastLightTimer = 0;

  // 5. 爆炸冲击波地面环池
  const shockRings = [];
  const ringGeo = new THREE.RingGeometry(0.65, 1.0, 36);
  ringGeo.rotateX(-Math.PI / 2);

  // 6. 活跃手雷与空投信标
  const grenades = [];
  const airdrops = [];
  const smokeTex = makeSmokeTex();

  // 7. 战场空气浮尘（营造空间纵深感）
  const MOTE_COUNT = 70;
  const motePos = new Float32Array(MOTE_COUNT * 3);
  for (let i = 0; i < MOTE_COUNT; i++) {
    motePos[i * 3] = (Math.random() - 0.5) * 44;
    motePos[i * 3 + 1] = 0.5 + Math.random() * 7.5;
    motePos[i * 3 + 2] = (Math.random() - 0.5) * 44;
  }
  const moteGeo = new THREE.BufferGeometry();
  moteGeo.setAttribute("position", new THREE.BufferAttribute(motePos, 3));
  const moteMat = new THREE.PointsMaterial({
    color: 0xebe4d0,
    size: 0.07,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const motes = new THREE.Points(moteGeo, moteMat);
  motes.frustumCulled = false;
  root.add(motes);

  // 8. 屏幕震动（Trauma 阻尼模型，不永久偏移准星）
  let trauma = 0;
  let shakeTime = 0;

  function addShake(amount) {
    trauma = Math.min(1, trauma + amount);
  }

  function spawnWallImpact(point, normal, surface = "concrete") {
    const isMetal = surface === "metal";
    const sparkCount = isMetal ? 9 : 4;
    for (let i = 0; i < sparkCount; i++) {
      const sp = 2.2 + Math.random() * (isMetal ? 5.5 : 3.2);
      emitParticle({
        x: point.x + normal.x * 0.04,
        y: point.y + normal.y * 0.04,
        z: point.z + normal.z * 0.04,
        vx: normal.x * sp + (Math.random() - 0.5) * 3.8,
        vy: normal.y * sp + 0.8 + Math.random() * 2.6,
        vz: normal.z * sp + (Math.random() - 0.5) * 3.8,
        r: 1.0,
        g: isMetal ? 0.82 : 0.76,
        b: isMetal ? 0.42 : 0.52,
        size: isMetal ? 0.08 : 0.065,
        gravity: 13,
        life: 0.16 + Math.random() * 0.14,
      });
    }
    // 弹着点烟尘
    for (let i = 0; i < 3; i++) {
      emitParticle({
        x: point.x + normal.x * 0.06,
        y: point.y + normal.y * 0.06,
        z: point.z + normal.z * 0.06,
        vx: normal.x * (0.6 + Math.random() * 0.9) + (Math.random() - 0.5) * 0.8,
        vy: 0.35 + Math.random() * 0.75,
        vz: normal.z * (0.6 + Math.random() * 0.9) + (Math.random() - 0.5) * 0.8,
        r: isMetal ? 0.62 : 0.74,
        g: isMetal ? 0.64 : 0.71,
        b: isMetal ? 0.66 : 0.63,
        size: 0.18 + Math.random() * 0.14,
        grow: 0.85,
        gravity: -0.3,
        life: 0.38 + Math.random() * 0.22,
        smoke: true,
      });
    }
    // 弹孔贴花
    if (normal.lengthSq() > 0.2) {
      const slot = decals[decalCursor];
      decalCursor = (decalCursor + 1) % MAX_DECALS;
      _dummy.position.copy(point).addScaledVector(normal, 0.012);
      _dummy.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
      _dummy.scale.setScalar(0.85 + Math.random() * 0.4);
      _dummy.updateMatrix();
      slot.mat.copy(_dummy.matrix);
      slot.life = 14;
    }
  }

  function spawnEnemyHit(point, shotDir, { headshot = false, armored = false, killed = false } = {}) {
    const count = killed ? 16 : headshot ? 13 : armored ? 10 : 7;
    for (let i = 0; i < count; i++) {
      const bounce = armored ? -1.4 : -0.45;
      const spread = killed ? 4.6 : headshot ? 3.8 : 2.8;
      emitParticle({
        x: point.x,
        y: point.y,
        z: point.z,
        vx: shotDir.x * bounce + (Math.random() - 0.5) * spread,
        vy: 1.1 + Math.random() * (headshot ? 3.6 : 2.4),
        vz: shotDir.z * bounce + (Math.random() - 0.5) * spread,
        r: armored ? 0.68 : 1.0,
        g: armored ? 0.88 : headshot ? 0.88 : 0.72,
        b: armored ? 1.0 : headshot ? 0.28 : 0.36,
        size: headshot ? 0.11 : armored ? 0.09 : 0.08,
        gravity: 11,
        life: 0.2 + Math.random() * 0.18,
      });
    }
    if (killed) {
      for (let i = 0; i < 5; i++) {
        emitParticle({
          x: point.x,
          y: point.y,
          z: point.z,
          vx: (Math.random() - 0.5) * 1.5,
          vy: 0.6 + Math.random() * 1.1,
          vz: (Math.random() - 0.5) * 1.5,
          r: 0.85,
          g: 0.88,
          b: 0.92,
          size: 0.26,
          grow: 0.9,
          gravity: -0.4,
          life: 0.45,
          smoke: true,
        });
      }
    }
  }

  function spawnCasing(origin, rightDir, forwardDir) {
    const c = casings[casingCursor];
    casingCursor = (casingCursor + 1) % MAX_CASINGS;
    c.pos.copy(origin);
    c.vel
      .copy(rightDir)
      .multiplyScalar(1.6 + Math.random() * 0.9)
      .addScaledVector(forwardDir, -0.3 + Math.random() * 0.4);
    c.vel.y = 1.3 + Math.random() * 0.8;
    c.rot.set(Math.random(), Math.random(), Math.random());
    c.spin.set(10 + Math.random() * 12, 6 + Math.random() * 8, 12 + Math.random() * 10);
    c.life = 1.8;
    c.bounced = false;
  }

  function spawnExplosion(pos, { radius = 7.5, playerPos = null } = {}) {
    blastLight.position.set(pos.x, pos.y + 0.7, pos.z);
    blastLight.intensity = 16;
    blastLightTimer = 0.28;

    // 火焰核心
    for (let i = 0; i < 26; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 2.0 + Math.random() * 7.5;
      const hot = i < 12;
      emitParticle({
        x: pos.x + (Math.random() - 0.5) * 0.4,
        y: pos.y + 0.2 + Math.random() * 0.3,
        z: pos.z + (Math.random() - 0.5) * 0.4,
        vx: Math.cos(ang) * spd,
        vy: 1.8 + Math.random() * 6.2,
        vz: Math.sin(ang) * spd,
        r: 1.0,
        g: hot ? 0.85 : 0.46,
        b: hot ? 0.35 : 0.12,
        size: hot ? 0.38 : 0.52,
        grow: 1.4,
        gravity: 6.5,
        life: 0.28 + Math.random() * 0.26,
        smoke: !hot,
      });
    }
    // 升腾浓烟
    for (let i = 0; i < 16; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 0.8 + Math.random() * 3.2;
      emitParticle({
        x: pos.x + Math.cos(ang) * 0.5,
        y: pos.y + 0.35,
        z: pos.z + Math.sin(ang) * 0.5,
        vx: Math.cos(ang) * spd,
        vy: 1.2 + Math.random() * 2.2,
        vz: Math.sin(ang) * spd,
        r: 0.28,
        g: 0.27,
        b: 0.25,
        size: 0.65 + Math.random() * 0.45,
        grow: 1.6,
        gravity: -0.6,
        life: 1.1 + Math.random() * 0.7,
        smoke: true,
      });
    }

    // 地面冲击波环
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffb74d,
      transparent: true,
      opacity: 0.75,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.set(pos.x, 0.09, pos.z);
    ring.scale.setScalar(0.5);
    root.add(ring);
    shockRings.push({ mesh: ring, mat: ringMat, age: 0, maxAge: 0.42, maxRadius: radius * 0.95 });

    if (playerPos) {
      const d = playerPos.distanceTo(pos);
      if (d < 24) {
        addShake(Math.max(0.12, (1 - d / 24) * 0.82));
      }
    }
  }

  /**
   * 投掷战术破片手雷（物理抛物线 + 墙体反弹 + 地面脉冲预警圈）
   */
  function throwGrenade(origin, dir, opts = {}) {
    const team = opts.team || "red";
    const group = new THREE.Group();
    const body = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 10, 8),
      new THREE.MeshStandardMaterial({ color: 0x3b4632, roughness: 0.6, metalness: 0.35 })
    );
    body.scale.y = 1.22;
    const led = new THREE.Mesh(
      new THREE.SphereGeometry(0.035, 6, 6),
      new THREE.MeshBasicMaterial({ color: team === "blue" ? 0xff5252 : 0xffca28 })
    );
    led.position.y = 0.12;
    group.add(body, led);
    group.position.copy(origin);
    root.add(group);

    const warnMat = new THREE.MeshBasicMaterial({
      color: team === "blue" ? 0xff5252 : 0xffb300,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const warnRing = new THREE.Mesh(new THREE.RingGeometry(0.85, 1.0, 32), warnMat);
    warnRing.rotation.x = -Math.PI / 2;
    warnRing.position.set(origin.x, 0.07, origin.z);
    root.add(warnRing);

    const vel = dir.clone().normalize().multiplyScalar(opts.speed ?? 17.5);
    vel.y += opts.upBoost ?? 3.8;

    grenades.push({
      team,
      group,
      led,
      warnRing,
      warnMat,
      pos: origin.clone(),
      vel,
      fuse: opts.fuse ?? 1.95,
      maxFuse: opts.fuse ?? 1.95,
      radius: opts.radius ?? 7.8,
      onBounce: opts.onBounce || null,
      onExplode: opts.onExplode || null,
    });
  }

  /**
   * 空投降落伞与橘色信号烟柱（让玩家远距离即可抬头看到空投方位）
   */
  function spawnAirdropBeacon(pos) {
    const group = new THREE.Group();
    const pod = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.85, 1.15),
      new THREE.MeshStandardMaterial({ color: 0x37474f, roughness: 0.55, metalness: 0.35 })
    );
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(1.18, 0.18, 1.18),
      new THREE.MeshBasicMaterial({ color: 0xff9800 })
    );
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(1.9, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
      new THREE.MeshStandardMaterial({
        color: 0xd86b28,
        roughness: 0.85,
        side: THREE.DoubleSide,
      })
    );
    canopy.position.y = 3.2;
    group.add(pod, stripe, canopy);

    // 垂直光柱信标（无 PointLight 开销）
    const beamMat = new THREE.MeshBasicMaterial({
      map: smokeTex,
      color: 0xff9800,
      transparent: true,
      opacity: 0.36,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const beam = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 26), beamMat);
    beam.position.set(pos.x, 13, pos.z);
    root.add(beam);

    group.position.set(pos.x, 26, pos.z);
    root.add(group);
    airdrops.push({
      pos: pos.clone(),
      group,
      canopy,
      beam,
      beamMat,
      age: 0,
      landed: false,
      smokeAcc: 0,
      maxAge: 24,
    });
  }

  function update(dt, camera, playerPos) {
    shakeTime += dt;
    trauma = Math.max(0, trauma - dt * 2.15);

    if (blastLightTimer > 0) {
      blastLightTimer -= dt;
      blastLight.intensity = Math.max(0, (blastLightTimer / 0.28) * 16);
      if (blastLightTimer <= 0) blastLight.intensity = 0;
    }

    // 更新通用粒子
    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particles[i];
      if (p.life > 0) {
        p.life -= dt;
        p.vy -= p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.y < 0.03 && p.gravity > 0) {
          p.y = 0.03;
          p.vy = Math.abs(p.vy) * 0.25;
          p.vx *= 0.6;
          p.vz *= 0.6;
        }
        p.size += p.grow * dt;
        const frac = Math.max(0, p.life / p.maxLife);
        positions[i * 3] = p.x;
        positions[i * 3 + 1] = p.y;
        positions[i * 3 + 2] = p.z;
        colors[i * 3] = p.r;
        colors[i * 3 + 1] = p.g;
        colors[i * 3 + 2] = p.b;
        sizes[i] = p.size;
        alphas[i] = p.kind > 0.5 ? Math.sin(frac * Math.PI) * 0.78 : frac;
        kinds[i] = p.kind;
      } else {
        alphas[i] = 0;
        sizes[i] = 0;
      }
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
    pGeo.attributes.aSize.needsUpdate = true;
    pGeo.attributes.aAlpha.needsUpdate = true;
    pGeo.attributes.aKind.needsUpdate = true;

    // 更新弹壳
    for (let i = 0; i < MAX_CASINGS; i++) {
      const c = casings[i];
      if (c.life <= 0) {
        casingMesh.setMatrixAt(i, _zeroMat);
        continue;
      }
      c.life -= dt;
      c.vel.y -= 9.8 * dt;
      c.pos.addScaledVector(c.vel, dt);
      if (c.pos.y < 0.025) {
        c.pos.y = 0.025;
        if (!c.bounced) {
          c.vel.y = Math.abs(c.vel.y) * 0.28;
          c.vel.x *= 0.5;
          c.vel.z *= 0.5;
          c.bounced = true;
        } else {
          c.vel.set(0, 0, 0);
          c.spin.set(0, 0, 0);
        }
      }
      c.rot.x += c.spin.x * dt;
      c.rot.y += c.spin.y * dt;
      c.rot.z += c.spin.z * dt;
      _dummy.position.copy(c.pos);
      _dummy.rotation.copy(c.rot);
      _dummy.scale.setScalar(1);
      _dummy.updateMatrix();
      casingMesh.setMatrixAt(i, _dummy.matrix);
    }
    casingMesh.instanceMatrix.needsUpdate = true;

    // 更新弹孔贴花
    for (let i = 0; i < MAX_DECALS; i++) {
      const d = decals[i];
      if (d.life > 0) {
        d.life -= dt;
        decalMesh.setMatrixAt(i, d.life > 0 ? d.mat : _zeroMat);
      }
    }
    decalMesh.instanceMatrix.needsUpdate = true;

    // 更新冲击波环
    for (let i = shockRings.length - 1; i >= 0; i--) {
      const r = shockRings[i];
      r.age += dt;
      const t = r.age / r.maxAge;
      if (t >= 1) {
        root.remove(r.mesh);
        r.mat.dispose();
        shockRings.splice(i, 1);
        continue;
      }
      r.mesh.scale.setScalar(0.5 + r.maxRadius * (1 - Math.pow(1 - t, 2.4)));
      r.mat.opacity = 0.72 * (1 - t);
    }

    // 更新物理破片手雷
    for (let i = grenades.length - 1; i >= 0; i--) {
      const g = grenades[i];
      g.fuse -= dt;
      g.vel.y -= 17.5 * dt;

      // 子步进碰撞
      const steps = 3;
      const sdt = dt / steps;
      for (let s = 0; s < steps; s++) {
        const prevX = g.pos.x;
        const prevZ = g.pos.z;
        g.pos.x += g.vel.x * sdt;
        for (const col of world.colliders) {
          if (col.containsPoint(g.pos, 0.12)) {
            g.pos.x = prevX;
            g.vel.x *= -0.52;
            break;
          }
        }
        g.pos.z += g.vel.z * sdt;
        for (const col of world.colliders) {
          if (col.containsPoint(g.pos, 0.12)) {
            g.pos.z = prevZ;
            g.vel.z *= -0.52;
            break;
          }
        }
        g.pos.y += g.vel.y * sdt;
        if (g.pos.y <= 0.11) {
          g.pos.y = 0.11;
          if (Math.abs(g.vel.y) > 1.4) {
            g.onBounce?.(g.pos);
          }
          g.vel.y = Math.abs(g.vel.y) > 0.8 ? -g.vel.y * 0.38 : 0;
          g.vel.x *= 0.88;
          g.vel.z *= 0.88;
        }
      }

      g.group.position.copy(g.pos);
      g.group.rotation.x += g.vel.z * dt * 2.2;
      g.group.rotation.z -= g.vel.x * dt * 2.2;

      // 引信闪烁与预警圈
      const blink = Math.sin((g.maxFuse - g.fuse) * (14 + (1 - g.fuse / g.maxFuse) * 28)) > 0;
      g.led.visible = blink;
      g.warnRing.position.set(g.pos.x, 0.07, g.pos.z);
      const pulse = 1 - Math.max(0, g.fuse / g.maxFuse);
      g.warnRing.scale.setScalar(0.8 + pulse * (g.radius * 0.82));
      g.warnMat.opacity = 0.16 + pulse * 0.34;

      // 尾迹微烟
      if (Math.random() < 0.45) {
        emitParticle({
          x: g.pos.x,
          y: g.pos.y + 0.08,
          z: g.pos.z,
          vx: (Math.random() - 0.5) * 0.25,
          vy: 0.35,
          vz: (Math.random() - 0.5) * 0.25,
          r: 0.85,
          g: 0.78,
          b: 0.62,
          size: 0.11,
          grow: 0.35,
          gravity: -0.2,
          life: 0.26,
          smoke: true,
        });
      }

      if (g.fuse <= 0) {
        root.remove(g.group);
        root.remove(g.warnRing);
        g.group.traverse((o) => {
          o.geometry?.dispose?.();
          o.material?.dispose?.();
        });
        g.warnRing.geometry.dispose();
        g.warnMat.dispose();
        spawnExplosion(g.pos, { radius: g.radius, playerPos });
        g.onExplode?.(g.pos, g.radius);
        grenades.splice(i, 1);
      }
    }

    // 更新空投伞降与彩烟
    for (let i = airdrops.length - 1; i >= 0; i--) {
      const a = airdrops[i];
      a.age += dt;
      if (!a.landed) {
        a.group.position.y = Math.max(0.45, a.group.position.y - dt * 7.4);
        a.group.rotation.y += dt * 0.7;
        a.group.position.x = a.pos.x + Math.sin(a.age * 2.1) * 0.28;
        if (a.group.position.y <= 0.46) {
          a.landed = true;
          a.canopy.visible = false;
          a.group.visible = false; // 地面已有真实 LootCrate 阵列接管
        }
      }
      if (camera) {
        camera.getWorldPosition(_v1);
        a.beam.lookAt(_v1.x, a.beam.position.y, _v1.z);
      }
      a.beamMat.opacity = Math.max(0, 0.34 * (1 - a.age / a.maxAge));

      // 橘色信号烟
      a.smokeAcc += dt;
      if (a.smokeAcc > 0.14 && a.age < a.maxAge - 2) {
        a.smokeAcc = 0;
        emitParticle({
          x: a.pos.x + (Math.random() - 0.5) * 0.8,
          y: 0.45,
          z: a.pos.z + (Math.random() - 0.5) * 0.8,
          vx: (Math.random() - 0.5) * 0.7 + 0.25,
          vy: 1.6 + Math.random() * 1.1,
          vz: (Math.random() - 0.5) * 0.7,
          r: 1.0,
          g: 0.52,
          b: 0.14,
          size: 0.45,
          grow: 1.15,
          gravity: -0.45,
          life: 2.2,
          smoke: true,
        });
      }

      if (a.age >= a.maxAge) {
        root.remove(a.group);
        root.remove(a.beam);
        a.group.traverse((o) => {
          o.geometry?.dispose?.();
          o.material?.dispose?.();
        });
        a.beam.geometry.dispose();
        a.beamMat.dispose();
        airdrops.splice(i, 1);
      }
    }

    // 浮尘围绕玩家缓慢飘动
    if (playerPos) {
      const arr = moteGeo.attributes.position.array;
      for (let i = 0; i < MOTE_COUNT; i++) {
        let x = arr[i * 3];
        let y = arr[i * 3 + 1] + Math.sin(shakeTime * 0.8 + i) * dt * 0.12;
        let z = arr[i * 3 + 2] + Math.cos(shakeTime * 0.6 + i * 1.7) * dt * 0.12;
        if (x - playerPos.x > 22) x -= 44;
        else if (x - playerPos.x < -22) x += 44;
        if (z - playerPos.z > 22) z -= 44;
        else if (z - playerPos.z < -22) z += 44;
        arr[i * 3] = x;
        arr[i * 3 + 1] = THREE.MathUtils.clamp(y, 0.4, 8.2);
        arr[i * 3 + 2] = z;
      }
      moteGeo.attributes.position.needsUpdate = true;
    }
  }

  function sampleShake() {
    if (trauma <= 0.001) return { pitch: 0, yaw: 0, roll: 0 };
    const mag = trauma * trauma;
    return {
      pitch: Math.sin(shakeTime * 67) * mag * 0.022,
      yaw: Math.cos(shakeTime * 53) * mag * 0.016,
      roll: Math.sin(shakeTime * 79 + 1.1) * mag * 0.028,
    };
  }

  function onResize() {
    pMat.uniforms.uScale.value = Math.max(300, window.innerHeight * 0.72);
  }

  function dispose() {
    for (const g of grenades) {
      g.group.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
      g.warnRing.geometry.dispose();
      g.warnMat.dispose();
    }
    grenades.length = 0;
    for (const a of airdrops) {
      a.group.traverse((o) => {
        o.geometry?.dispose?.();
        o.material?.dispose?.();
      });
      a.beam.geometry.dispose();
      a.beamMat.dispose();
    }
    airdrops.length = 0;
    for (const r of shockRings) r.mat.dispose();
    shockRings.length = 0;
    pGeo.dispose();
    pMat.dispose();
    casingGeo.dispose();
    casingMat.dispose();
    decalGeo.dispose();
    decalMat.dispose();
    ringGeo.dispose();
    moteGeo.dispose();
    moteMat.dispose();
    smokeTex.dispose();
    scene.remove(root);
  }

  return {
    root,
    grenades,
    addShake,
    sampleShake,
    spawnWallImpact,
    spawnEnemyHit,
    spawnCasing,
    spawnExplosion,
    throwGrenade,
    spawnAirdropBeacon,
    update,
    onResize,
    dispose,
  };
}
