/**
 * Bounded, zero-per-hit-allocation 3D combat VFX system:
 *  - Velocity-streaked forged-metal sparks (InstancedMesh)
 *  - Expanding battlefield loess dust & ash puffs (InstancedMesh)
 *  - 3D tilted tapered crescent blade-wave trails with vertex-color gradients
 *  - Pooled ground/parry shockwave rings & weapon-tip telegraph star glints
 */

function buildCrescentArcGeometry(THREE, radius, arc, widthRatio = 0.34, segments = 40) {
  const positions = [];
  const colors = [];
  const indices = [];
  const innerBase = Math.max(0.25, radius * (1 - widthRatio));
  for (let i = 0; i <= segments; i++) {
    const u = i / segments; // 0 = tail, 1 = leading blade edge
    const angle = -arc * 0.5 + u * arc;
    const taper = Math.sin(Math.pow(u, 0.72) * Math.PI);
    const leadBoost = Math.pow(u, 1.35);
    const rOut = radius * (0.94 + 0.08 * taper);
    const rIn = rOut - (radius - innerBase) * (0.18 + 0.92 * taper);
    const ca = Math.cos(angle);
    const sa = Math.sin(angle);
    const lift = Math.sin(u * Math.PI) * 0.06;

    // Inner vertex (softer tail glow)
    positions.push(ca * rIn, sa * rIn, lift * 0.4);
    const inBright = 0.25 + 0.45 * leadBoost;
    colors.push(inBright * 0.75, inBright * 0.82, inBright * 0.72);

    // Outer cutting edge vertex (blazing hot leading edge)
    positions.push(ca * rOut, sa * rOut, lift);
    const outBright = 0.42 + 0.58 * Math.max(taper, leadBoost * 0.95);
    colors.push(Math.min(1, outBright * 1.15), Math.min(1, outBright * 1.06), Math.min(1, outBright * 0.92));

    if (i < segments) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

function buildStarGlintGeometry(THREE) {
  const positions = [];
  const indices = [];
  const arms = 4;
  positions.push(0, 0, 0);
  for (let i = 0; i < arms * 2; i++) {
    const a = (i * Math.PI) / arms;
    const r = i % 2 === 0 ? 1.0 : 0.2;
    positions.push(Math.cos(a) * r, Math.sin(a) * r, 0);
  }
  for (let i = 1; i <= arms * 2; i++) {
    const next = i === arms * 2 ? 1 : i + 1;
    indices.push(0, i, next);
  }
  const geo = new THREE.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  return geo;
}

export function createCombatEffects(THREE, scene, { low = false, quality = low ? 'low' : 'high', random = Math.random } = {}) {
  let tier = quality || (low ? 'low' : 'high');
  const maxSparks = 224;
  const maxDust = 112;
  const upAxis = new THREE.Vector3(0, 1, 0);
  const velVec = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();

  // 1. Velocity-Streaked Metallic Sparks (single InstancedMesh)
  const sparkGeometry = new THREE.OctahedronGeometry(0.5, 0);
  const sparkMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const sparkMesh = new THREE.InstancedMesh(sparkGeometry, sparkMaterial, maxSparks);
  sparkMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  sparkMesh.frustumCulled = false;
  sparkMesh.renderOrder = 6;
  scene.add(sparkMesh);

  const sparks = Array.from({ length: maxSparks }, () => ({
    active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    life: 0, max: 1, size: 0.08, streak: 1.8, gravity: 16,
  }));
  let sparkCursor = 0;

  // 2. Loess Dust & Smoke Puffs (single InstancedMesh)
  const dustGeometry = new THREE.DodecahedronGeometry(0.65, 0);
  const dustMaterial = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.34,
    depthWrite: false,
  });
  const dustMesh = new THREE.InstancedMesh(dustGeometry, dustMaterial, maxDust);
  dustMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  dustMesh.frustumCulled = false;
  dustMesh.renderOrder = 4;
  scene.add(dustMesh);

  const dusts = Array.from({ length: maxDust }, () => ({
    active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0,
    life: 0, max: 1, startSize: 0.25, endSize: 1.1, rot: 0,
  }));
  let dustCursor = 0;

  const zeroInstance = (mesh, index) => {
    dummy.position.set(0, -1000, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(0);
    dummy.updateMatrix();
    mesh.setMatrixAt(index, dummy.matrix);
  };
  for (let i = 0; i < maxSparks; i++) zeroInstance(sparkMesh, i);
  for (let i = 0; i < maxDust; i++) zeroInstance(dustMesh, i);
  sparkMesh.instanceMatrix.needsUpdate = true;
  dustMesh.instanceMatrix.needsUpdate = true;

  // 3. 3D Crescent Blade Trails Pool
  const arcGeometries = new Map();
  const trailCount = 14;
  const defaultArcGeo = buildCrescentArcGeometry(THREE, 1.0, 2.2);
  const trails = Array.from({ length: trailCount }, () => {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xf6d89e,
      vertexColors: true,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const pivot = new THREE.Group();
    const obj = new THREE.Mesh(defaultArcGeo, mat);
    obj.rotation.x = -Math.PI / 2;
    pivot.add(obj);
    pivot.visible = false;
    pivot.frustumCulled = false;
    obj.frustumCulled = false;
    obj.renderOrder = 5;
    scene.add(pivot);
    return { pivot, obj, active: false, t: 0, max: 0.3, base: 0.85, spinRate: 0, expandRate: 2.2 };
  });
  let trailCursor = 0;

  // 4. Ground & Parry Shockwave Rings Pool
  const shockGeo = new THREE.RingGeometry(0.76, 1.0, 48);
  const waves = Array.from({ length: 10 }, () => {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffcf7c,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.8,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const obj = new THREE.Mesh(shockGeo, mat);
    obj.rotation.x = -Math.PI / 2;
    obj.visible = false;
    obj.frustumCulled = false;
    obj.renderOrder = 5;
    scene.add(obj);
    return { obj, active: false, t: 0, max: 0.45, startR: 0.4, endR: 4.5, base: 0.82 };
  });
  let waveCursor = 0;

  // 5. Weapon-Tip Telegraph Star Glints Pool
  const glintGeo = buildStarGlintGeometry(THREE);
  const glints = Array.from({ length: 8 }, () => {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xff7043,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    });
    const obj = new THREE.Mesh(glintGeo, mat);
    obj.visible = false;
    obj.frustumCulled = false;
    obj.renderOrder = 8;
    scene.add(obj);
    return { obj, active: false, t: 0, max: 0.24, scale: 0.55 };
  });
  let glintCursor = 0;

  function sparkBudgetScale() {
    return tier === 'low' ? 0.45 : tier === 'medium' ? 0.75 : 1.0;
  }

  function activeSparkCap() {
    return tier === 'low' ? 80 : tier === 'medium' ? 148 : maxSparks;
  }

  function activeDustCap() {
    return tier === 'low' ? 36 : tier === 'medium' ? 72 : maxDust;
  }

  function emitSparks(center, hex, count, opts = {}) {
    const n = Math.max(1, Math.ceil(count * sparkBudgetScale()));
    const cap = activeSparkCap();
    const speed = opts.speed ?? 13;
    const lift = opts.lift ?? 4.8;
    const sizeScale = opts.size ?? 1.0;
    const dirX = opts.dirX ?? 0;
    const dirZ = opts.dirZ ?? 0;
    color.setHex(hex);

    for (let i = 0; i < n; i++) {
      const index = sparkCursor++ % cap;
      const p = sparks[index];
      p.active = true;
      p.x = center.x + (random() - 0.5) * 0.52;
      p.y = center.y + (random() - 0.5) * 0.34;
      p.z = center.z + (random() - 0.5) * 0.52;
      p.vx = (random() - 0.5) * speed + dirX * (2.5 + random() * 4.5);
      p.vy = 1.6 + random() * lift;
      p.vz = (random() - 0.5) * speed + dirZ * (2.5 + random() * 4.5);
      p.life = p.max = (opts.life ?? 0.34) + random() * 0.34;
      p.size = (0.042 + random() * 0.072) * sizeScale;
      p.streak = 1.8 + random() * 2.4;
      p.gravity = opts.gravity ?? 16.5;

      // Slight per-spark temperature variation
      const hot = (random() - 0.35) * 0.12;
      color.setHex(hex);
      if (color.offsetHSL) color.offsetHSL(0, 0, hot);
      sparkMesh.setColorAt(index, color);

      velVec.set(p.vx, p.vy, p.vz);
      const spd = Math.max(0.01, velVec.length());
      velVec.divideScalar(spd);
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.setFromUnitVectors(upAxis, velVec);
      dummy.scale.set(p.size * 0.55, p.size * p.streak, p.size * 0.55);
      dummy.updateMatrix();
      sparkMesh.setMatrixAt(index, dummy.matrix);
    }
    sparkMesh.instanceMatrix.needsUpdate = true;
    if (sparkMesh.instanceColor) sparkMesh.instanceColor.needsUpdate = true;
  }

  function emitDust(center, hex = 0xb99c78, count = 8, opts = {}) {
    const n = Math.max(1, Math.ceil(count * sparkBudgetScale()));
    const cap = activeDustCap();
    const spread = opts.spread ?? 3.4;
    const lift = opts.lift ?? 1.8;
    for (let i = 0; i < n; i++) {
      const index = dustCursor++ % cap;
      const d = dusts[index];
      const ang = random() * Math.PI * 2;
      const spd = (0.35 + random() * 0.85) * spread;
      d.active = true;
      d.x = center.x + Math.cos(ang) * 0.25;
      d.y = Math.max(0.08, center.y + random() * 0.2);
      d.z = center.z + Math.sin(ang) * 0.25;
      d.vx = Math.cos(ang) * spd;
      d.vy = 0.4 + random() * lift;
      d.vz = Math.sin(ang) * spd;
      d.life = d.max = (opts.life ?? 0.52) + random() * 0.36;
      d.startSize = (opts.startSize ?? 0.22) * (0.8 + random() * 0.4);
      d.endSize = (opts.endSize ?? 0.95) * (0.8 + random() * 0.5);
      d.rot = random() * 6.28;
      color.setHex(hex);
      if (color.offsetHSL) color.offsetHSL(0, -0.02, (random() - 0.5) * 0.08);
      dustMesh.setColorAt(index, color);
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(d.rot, d.rot * 0.7, 0);
      dummy.scale.setScalar(d.startSize);
      dummy.updateMatrix();
      dustMesh.setMatrixAt(index, dummy.matrix);
    }
    dustMesh.instanceMatrix.needsUpdate = true;
    if (dustMesh.instanceColor) dustMesh.instanceColor.needsUpdate = true;
  }

  function slash(position, yaw, radius, arc = 2.2, styleOrSkill = false) {
    const style = typeof styleOrSkill === 'string'
      ? styleOrSkill
      : (styleOrSkill ? 'skill' : 'light1');
    const isSkill = style === 'skill';
    const isHeavy = style === 'heavy';
    const isFinisher = style === 'light3';
    const isBoss = style.startsWith('boss');

    const trail = trails[trailCursor++ % trails.length];
    const rQuant = Math.round(radius * 10) / 10;
    const aQuant = Math.round(arc * 10) / 10;
    const widthRatio = isSkill || isHeavy ? 0.42 : isFinisher ? 0.38 : 0.30;
    const key = `${rQuant}:${aQuant}:${widthRatio}`;
    if (!arcGeometries.has(key)) {
      arcGeometries.set(key, buildCrescentArcGeometry(THREE, rQuant, aQuant, widthRatio, tier === 'low' ? 26 : 42));
    }

    trail.obj.geometry = arcGeometries.get(key);
    const tint = isBoss
      ? 0xff5a36
      : isSkill
        ? 0x74f2b8
        : isHeavy
          ? 0xffc66d
          : isFinisher
            ? 0xa6f0c6
            : 0xf5d69c;
    trail.obj.material.color.setHex(tint);

    const height = isSkill ? 1.05 : isHeavy ? 1.32 : style === 'light2' ? 1.12 : 1.24;
    trail.pivot.position.set(position.x, position.y + height, position.z);

    // Orient pivot so local -Z matches character forward (yaw = 0 faces -Z)
    // In Ring/Crescent XY plane rotated X=-PI/2: angle=0 points +X, so rotate Z by PI/2 inside obj so angle=0 points -Z!
    trail.obj.rotation.set(-Math.PI / 2, 0, Math.PI / 2);
    const tiltZ = style === 'light1'
      ? -0.34
      : style === 'light2'
        ? 0.38
        : isHeavy
          ? 1.18
          : style === 'boss_cleave'
            ? -0.22
            : 0.05;
    const tiltX = isHeavy ? -0.22 : 0;
    trail.pivot.rotation.order = 'YXZ';
    trail.pivot.rotation.set(tiltX, yaw, tiltZ);
    trail.pivot.scale.setScalar(0.92);

    trail.active = true;
    trail.t = 0;
    trail.max = isSkill ? 0.56 : isHeavy ? 0.36 : isFinisher ? 0.34 : 0.25;
    trail.base = isSkill ? 0.94 : isHeavy ? 0.9 : 0.82;
    trail.spinRate = isSkill ? ( styleOrSkill === 'skill2' ? -5.5 : 5.5 ) : isFinisher ? 2.4 : 0.8;
    trail.expandRate = isSkill ? 1.55 : isHeavy ? 1.9 : 1.85;
    trail.obj.material.opacity = trail.base;
    trail.pivot.visible = true;
  }

  function emitShockwave(center, hex = 0xffcf7a, maxRadius = 4.8, duration = 0.44, vertical = false) {
    const w = waves[waveCursor++ % waves.length];
    w.obj.material.color.setHex(hex);
    w.obj.position.set(center.x, vertical ? center.y : 0.08, center.z);
    if (vertical) {
      w.obj.rotation.set(0, vertical.yaw || 0, 0);
    } else {
      w.obj.rotation.set(-Math.PI / 2, 0, 0);
    }
    w.startR = Math.max(0.25, maxRadius * 0.16);
    w.endR = maxRadius;
    w.t = 0;
    w.max = duration;
    w.base = 0.86;
    w.active = true;
    w.obj.scale.setScalar(w.startR);
    w.obj.material.opacity = w.base;
    w.obj.visible = true;
  }

  function emitGlint(position, hex = 0xff8040, scale = 0.6, duration = 0.24) {
    const g = glints[glintCursor++ % glints.length];
    g.obj.material.color.setHex(hex);
    g.obj.position.copy(position);
    g.t = 0;
    g.max = duration;
    g.scale = scale;
    g.active = true;
    g.obj.scale.setScalar(scale * 0.3);
    g.obj.material.opacity = 0.95;
    g.obj.visible = true;
  }

  function update(dt, camera = null) {
    let sparkChanged = false;
    for (let i = 0; i < sparks.length; i++) {
      const p = sparks[i];
      if (!p.active) continue;
      sparkChanged = true;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        zeroInstance(sparkMesh, i);
        continue;
      }
      p.vy -= dt * p.gravity;
      p.vx *= 1 - Math.min(0.9, dt * 2.4);
      p.vz *= 1 - Math.min(0.9, dt * 2.4);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.y < 0.03) {
        p.y = 0.03;
        p.vy = Math.abs(p.vy) * 0.32;
        p.vx *= 0.7;
        p.vz *= 0.7;
      }
      const ratio = Math.max(0.05, p.life / p.max);
      velVec.set(p.vx, p.vy, p.vz);
      const spd = Math.max(0.01, velVec.length());
      velVec.divideScalar(spd);
      dummy.position.set(p.x, p.y, p.z);
      dummy.quaternion.setFromUnitVectors(upAxis, velVec);
      const s = p.size * ratio;
      dummy.scale.set(s * 0.55, s * Math.max(0.9, p.streak * (0.4 + ratio * 0.75)), s * 0.55);
      dummy.updateMatrix();
      sparkMesh.setMatrixAt(i, dummy.matrix);
    }
    if (sparkChanged) sparkMesh.instanceMatrix.needsUpdate = true;

    let dustChanged = false;
    for (let i = 0; i < dusts.length; i++) {
      const d = dusts[i];
      if (!d.active) continue;
      dustChanged = true;
      d.life -= dt;
      if (d.life <= 0) {
        d.active = false;
        zeroInstance(dustMesh, i);
        continue;
      }
      const prog = 1 - d.life / d.max;
      d.vx *= 1 - Math.min(0.9, dt * 3.2);
      d.vz *= 1 - Math.min(0.9, dt * 3.2);
      d.vy *= 1 - Math.min(0.9, dt * 2.0);
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.z += d.vz * dt;
      dummy.position.set(d.x, d.y, d.z);
      dummy.rotation.set(d.rot + prog * 0.8, d.rot * 0.7 + prog, 0);
      const s = (d.startSize + (d.endSize - d.startSize) * prog) * (1 - prog * 0.25);
      dummy.scale.set(s, s * 0.68, s);
      dummy.updateMatrix();
      dustMesh.setMatrixAt(i, dummy.matrix);
    }
    if (dustChanged) dustMesh.instanceMatrix.needsUpdate = true;

    for (const t of trails) {
      if (!t.active) continue;
      t.t += dt;
      if (t.t >= t.max) {
        t.active = false;
        t.pivot.visible = false;
        continue;
      }
      const prog = t.t / t.max;
      const scale = 0.92 + prog * (t.expandRate * 0.35);
      t.pivot.scale.setScalar(scale);
      t.obj.rotation.z = Math.PI / 2 + t.t * t.spinRate;
      t.obj.material.opacity = (1 - prog * prog) * t.base;
    }

    for (const w of waves) {
      if (!w.active) continue;
      w.t += dt;
      if (w.t >= w.max) {
        w.active = false;
        w.obj.visible = false;
        continue;
      }
      const prog = w.t / w.max;
      const easeOut = 1 - (1 - prog) * (1 - prog);
      w.obj.scale.setScalar(w.startR + (w.endR - w.startR) * easeOut);
      w.obj.material.opacity = (1 - prog) * w.base;
    }

    for (const g of glints) {
      if (!g.active) continue;
      g.t += dt;
      if (g.t >= g.max) {
        g.active = false;
        g.obj.visible = false;
        continue;
      }
      const prog = g.t / g.max;
      const pulse = Math.sin(prog * Math.PI);
      if (camera?.quaternion) g.obj.quaternion.copy(camera.quaternion);
      g.obj.scale.setScalar(g.scale * (0.45 + pulse * 0.95));
      g.obj.rotation.z += dt * 7;
      g.obj.material.opacity = pulse * 0.95;
    }
  }

  function setQuality(nextTier) {
    tier = nextTier || 'high';
  }

  function clear() {
    for (let i = 0; i < sparks.length; i++) {
      sparks[i].active = false;
      zeroInstance(sparkMesh, i);
    }
    sparkMesh.instanceMatrix.needsUpdate = true;
    for (let i = 0; i < dusts.length; i++) {
      dusts[i].active = false;
      zeroInstance(dustMesh, i);
    }
    dustMesh.instanceMatrix.needsUpdate = true;
    for (const t of trails) {
      t.active = false;
      t.pivot.visible = false;
    }
    for (const w of waves) {
      w.active = false;
      w.obj.visible = false;
    }
    for (const g of glints) {
      g.active = false;
      g.obj.visible = false;
    }
  }

  function dispose() {
    clear();
    scene.remove(sparkMesh);
    scene.remove(dustMesh);
    sparkGeometry.dispose();
    sparkMaterial.dispose();
    dustGeometry.dispose();
    dustMaterial.dispose();
    for (const t of trails) {
      scene.remove(t.pivot);
      t.obj.material.dispose();
    }
    for (const w of waves) {
      scene.remove(w.obj);
      w.obj.material.dispose();
    }
    for (const g of glints) {
      scene.remove(g.obj);
      g.obj.material.dispose();
    }
    shockGeo.dispose();
    glintGeo.dispose();
    defaultArcGeo.dispose();
    for (const geom of arcGeometries.values()) geom.dispose();
    arcGeometries.clear();
  }

  return {
    emitSparks,
    emitDust,
    slash,
    emitShockwave,
    emitGlint,
    setQuality,
    update,
    clear,
    dispose,
  };
}
