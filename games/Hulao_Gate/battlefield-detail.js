/**
 * Epic Hulao Pass battlefield dressing:
 * Han-dynasty rammed-earth & masonry textures, instanced dry grass, boulders,
 * perimeter chevaux-de-frise (拒马鹿角), shattered war-chariot wheels & fallen polearms (折戟沉沙),
 * and flanking canyon cliffs sealing the fortress horizon.
 */
import { assignDetail, detailTextures, lcg } from "./procedural-maps.js";

export function enhanceBattlefield(T, scene, materials, lowOrTier, rand) {
  const tier = typeof lowOrTier === "string" ? lowOrTier : (lowOrTier ? "low" : "high");
  const low = tier === "low";
  const medium = tier === "medium";
  const rnd = lcg(9771);

  const masonry = detailTextures(T, (ctx, n) => {
    ctx.fillStyle = "#695d50";
    ctx.fillRect(0, 0, n, n);
    const rowH = 44;
    for (let row = 0; row < Math.ceil(n / rowH); row++) {
      const y = row * rowH;
      const offset = row % 2 ? -48 : 0;
      for (let x = -120 + offset; x < n; x += 96) {
        const d = rnd() * 26 - 13;
        ctx.fillStyle = `rgb(${116 + d},${103 + d * 0.9},${89 + d * 0.8})`;
        ctx.fillRect(x + 3, y + 3, 90, 38);
        ctx.fillStyle = "rgba(26,20,16,0.42)";
        ctx.fillRect(x + 3, y + 39, 90, 4);
        ctx.fillStyle = "rgba(232,206,168,0.10)";
        ctx.fillRect(x + 4, y + 4, 88, 2);
        for (let j = 0; j < 14; j++) {
          ctx.fillStyle = `rgba(38,28,22,${rnd() * 0.22})`;
          ctx.fillRect(x + 6 + rnd() * 78, y + 6 + rnd() * 28, rnd() * 9 + 0.6, rnd() * 2 + 0.4);
        }
      }
    }
    // Weathered war scorch & vertical rain streaks
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = `rgba(24,18,14,${0.06 + rnd() * 0.1})`;
      ctx.fillRect(rnd() * n, 0, 6 + rnd() * 22, n);
    }
  }, 512, 2.5);

  const wood = detailTextures(T, (ctx, n) => {
    const r = lcg(442);
    ctx.fillStyle = "#5c402c";
    ctx.fillRect(0, 0, n, n);
    for (let i = 0; i < 85; i++) {
      ctx.strokeStyle = `rgba(30,18,10,${0.1 + r() * 0.22})`;
      ctx.lineWidth = 0.6 + r() * 2.2;
      const x = r() * n;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.bezierCurveTo(x + 18, n * 0.3, x - 14, n * 0.6, x + 6, n);
      ctx.stroke();
    }
  }, 256, 1.5);

  const tiles = detailTextures(T, (ctx, n) => {
    const r = lcg(194);
    ctx.fillStyle = "#313334";
    ctx.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y += 20) {
      for (let x = -40; x < n; x += 32) {
        const shift = (y / 20) % 2 ? 16 : 0;
        const shade = 44 + r() * 24;
        ctx.fillStyle = `rgb(${shade},${shade + 1},${shade + 3})`;
        ctx.fillRect(x + shift, y, 30, 16);
        ctx.fillStyle = "rgba(10,10,12,0.52)";
        ctx.fillRect(x + shift, y + 15, 30, 4);
      }
    }
  }, 256, 1.9);

  const apply = (material, pack, roughness, metalness, scale) => {
    if (!material) return;
    assignDetail(T, material, pack, pack.map.repeat?.x || 1, pack.map.repeat?.y || 1, scale);
    material.roughness = roughness;
    material.metalness = metalness;
    if (material.color?.set) material.color.set(0xffffff);
    else material.color = 0xffffff;
  };
  masonry.map.repeat.set(2.4, 1.6);
  if (masonry.normalMap) masonry.normalMap.repeat.set(2.4, 1.6);
  wood.map.repeat.set(1.4, 2.2);
  if (wood.normalMap) wood.normalMap.repeat.set(1.4, 2.2);
  tiles.map.repeat.set(3.2, 3.2);
  if (tiles.normalMap) tiles.normalMap.repeat.set(3.2, 3.2);
  apply(materials.wall, masonry, 0.94, 0.03, 1.15);
  apply(materials.wallTop, masonry, 0.88, 0.05, 0.85);
  apply(materials.timber, wood, 0.88, 0.04, 0.8);
  apply(materials.roof, tiles, 0.72, 0.12, 0.6);

  const dummy = new T.Object3D();
  const color = new T.Color();

  // 1. Instanced Wind-Swept Dry Steppe Grass
  const bladePositions = [];
  const blade = 0.085;
  const height = 0.34;
  for (const yaw of [0, Math.PI / 3, (Math.PI * 2) / 3]) {
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    bladePositions.push(
      -blade * c, 0, -blade * s,
      blade * c, 0, blade * s,
      blade * 0.45 * c, height, blade * 0.45 * s,
      -blade * c, 0, -blade * s,
      blade * 0.45 * c, height, blade * 0.45 * s,
      -blade * 0.45 * c, height, -blade * 0.45 * s,
    );
  }
  const grassGeo = new T.BufferGeometry();
  grassGeo.setAttribute("position", new T.Float32BufferAttribute(bladePositions, 3));
  grassGeo.computeVertexNormals();
  const grassMat = new T.MeshStandardMaterial({ color: 0x837156, roughness: 1, side: T.DoubleSide });
  const grassCount = low ? 480 : medium ? 1300 : 2400;
  const grasses = new T.InstancedMesh(grassGeo, grassMat, grassCount);
  grasses.castShadow = false;
  for (let i = 0; i < grasses.count; i++) {
    let x;
    let z;
    if (i < grasses.count * 0.16) {
      x = (rand() > 0.5 ? 1 : -1) * (7.2 + rand() * 7);
      z = rand() * 108 - 54;
    } else {
      x = (rand() > 0.5 ? 1 : -1) * (13 + rand() * 62);
      z = (rand() - 0.5) * 144;
    }
    const h = 0.14 + rand() * 0.34;
    dummy.position.set(x, 0, z);
    dummy.rotation.set((rand() - 0.5) * 0.22, rand() * Math.PI * 2, (rand() - 0.5) * 0.26);
    dummy.scale.set(0.75 + rand() * 1.35, h / height, 0.75 + rand() * 1.35);
    dummy.updateMatrix();
    grasses.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.085 + rand() * 0.045, 0.14 + rand() * 0.1, 0.26 + rand() * 0.12);
    grasses.setColorAt(i, color);
  }
  grasses.instanceMatrix.needsUpdate = true;
  if (grasses.instanceColor) grasses.instanceColor.needsUpdate = true;
  scene.add(grasses);

  // 2. Instanced Battlefield Boulders & Scree
  const rockGeo = new T.DodecahedronGeometry(0.7, 1);
  const rockMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96, metalness: 0.02 });
  const rockCount = low ? 95 : medium ? 200 : 320;
  const rocks = new T.InstancedMesh(rockGeo, rockMat, rockCount);
  for (let i = 0; i < rocks.count; i++) {
    let x = (rand() - 0.5) * 170;
    const z = (rand() - 0.5) * 154;
    if (Math.abs(x) < 12 && rand() > 0.18) x += Math.sign(x || 1) * 18;
    const size = 0.14 + rand() * 0.65;
    dummy.position.set(x, size * 0.12 - 0.04, z);
    dummy.rotation.set(rand() * 4, rand() * 6, rand() * 4);
    dummy.scale.set(size * (0.75 + rand()), size * (0.28 + rand() * 0.35), size * (0.6 + rand()));
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    color.setHSL(0.075, 0.09, 0.29 + rand() * 0.17);
    rocks.setColorAt(i, color);
  }
  rocks.instanceMatrix.needsUpdate = true;
  if (rocks.instanceColor) rocks.instanceColor.needsUpdate = true;
  scene.add(rocks);

  // 3. Instanced Perimeter Chevaux-de-frise (鹿角拒马防线 — visually frames the playable arena!)
  const logMat = new T.MeshStandardMaterial({ color: 0xffffff, map: wood.map, roughness: 0.9, metalness: 0.03 });
  if (wood.normalMap) {
    logMat.normalMap = wood.normalMap;
    logMat.normalScale = new T.Vector2(0.65, 0.65);
  }
  const iron = new T.MeshStandardMaterial({ color: 0x585c62, metalness: 0.75, roughness: 0.42 });

  const stakePlacements = [];
  // East & West battle-line barricades at x = +-35.2
  for (const side of [-1, 1]) {
    for (let z = -50; z <= 50; z += 10) {
      stakePlacements.push({ x: side * (35.2 + (rand() - 0.5) * 0.8), z: z + (rand() - 0.5) * 1.6, yaw: side * 1.57 + (rand() - 0.5) * 0.22 });
    }
    // Inner tactical breastworks near camps
    for (let station = 0; station < 3; station++) {
      stakePlacements.push({ x: side * (17.5 + rand() * 3.5), z: -44 + station * 34, yaw: side * 0.38 });
    }
  }
  // Rear siege line behind player start (z = +57.5)
  for (const x of [-26, -16, -7, 7, 16, 26]) {
    stakePlacements.push({ x, z: 57.4 + (rand() - 0.5) * 0.6, yaw: (rand() - 0.5) * 0.2 });
  }

  // Each barricade unit has 4 crossed sharpened stakes + 1 horizontal crossbeam = 5 timber instances
  const stakeGeo = new T.ConeGeometry(0.12, 2.45, 6);
  const stakesMesh = new T.InstancedMesh(stakeGeo, logMat, stakePlacements.length * 5);
  stakesMesh.castShadow = !low;
  let sIdx = 0;
  for (const unit of stakePlacements) {
    const cy = Math.cos(unit.yaw);
    const sy = Math.sin(unit.yaw);
    for (let k = 0; k < 4; k++) {
      const localX = (k - 1.5) * 0.62;
      const tilt = (k % 2 === 0 ? 0.42 : -0.42);
      dummy.position.set(unit.x + localX * cy, 1.02, unit.z - localX * sy);
      dummy.rotation.set(tilt, unit.yaw, (k - 1.5) * 0.05);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      stakesMesh.setMatrixAt(sIdx++, dummy.matrix);
    }
    // Cross-beam
    dummy.position.set(unit.x, 0.86, unit.z);
    dummy.rotation.set(0, unit.yaw, Math.PI / 2);
    dummy.scale.set(0.85, 1.25, 0.85);
    dummy.updateMatrix();
    stakesMesh.setMatrixAt(sIdx++, dummy.matrix);
  }
  stakesMesh.instanceMatrix.needsUpdate = true;
  scene.add(stakesMesh);

  // 4. Instanced Fallen Battlefield Polearms & Arrows ("折戟沉沙" Three Kingdoms atmosphere)
  const relicCount = low ? 16 : medium ? 34 : 52;
  const shaftMesh = new T.InstancedMesh(new T.CylinderGeometry(0.025, 0.028, 2.4, 6), logMat, relicCount);
  const bladeMesh = new T.InstancedMesh(new T.ConeGeometry(0.065, 0.34, 4), iron, relicCount);
  for (let i = 0; i < relicCount; i++) {
    const side = i % 2 ? 1 : -1;
    const x = side * (9.5 + rand() * 26);
    const z = (rand() - 0.5) * 108;
    const tiltX = (rand() - 0.5) * 0.65 + 0.22;
    const tiltZ = (rand() - 0.5) * 0.65;
    const yaw = rand() * Math.PI * 2;
    dummy.position.set(x, 0.85, z);
    dummy.rotation.set(tiltX, yaw, tiltZ);
    dummy.scale.setScalar(0.85 + rand() * 0.3);
    dummy.updateMatrix();
    shaftMesh.setMatrixAt(i, dummy.matrix);

    // Position spearhead along tilted local +Y
    const up = new T.Vector3(0, 1.22 * (0.85 + (i % 3) * 0.08), 0);
    if (typeof up.applyEuler === "function") {
      // Optional in full Three.js; fallback offset in lightweight mocks
      up.set(Math.sin(tiltZ) * -1.1, Math.cos(tiltX) * 1.15, Math.sin(tiltX) * 1.1);
    } else {
      up.set(Math.sin(tiltZ) * -1.1, Math.cos(tiltX) * 1.15, Math.sin(tiltX) * 1.1);
    }
    dummy.position.set(x + up.x, 0.85 + up.y, z + up.z);
    dummy.updateMatrix();
    bladeMesh.setMatrixAt(i, dummy.matrix);
  }
  shaftMesh.instanceMatrix.needsUpdate = true;
  bladeMesh.instanceMatrix.needsUpdate = true;
  scene.add(shaftMesh);
  scene.add(bladeMesh);

  // 5. Chariot Wheel Ruts & Broken War-Chariot Wheels along flanks
  const trackMat = new T.MeshStandardMaterial({
    color: 0x352c22,
    transparent: true,
    opacity: 0.34,
    roughness: 1,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  for (const s of [-1.75, -0.6, 0.6, 1.75]) {
    const track = new T.Mesh(new T.PlaneGeometry(0.38, 116), trackMat);
    track.position.set(s * 2.1, 0.032, -4);
    track.rotation.x = -Math.PI / 2;
    scene.add(track);
  }

  if (!low) {
    const wheelCount = medium ? 4 : 8;
    const wheelMat = new T.MeshStandardMaterial({ color: 0x624936, roughness: 0.86, metalness: 0.08 });
    for (let i = 0; i < wheelCount; i++) {
      const side = i % 2 ? 1 : -1;
      const group = new T.Group();
      group.position.set(side * (14.5 + rand() * 14), 0.32, -42 + i * 12.5);
      group.rotation.set(0.35 + rand() * 0.6, rand() * Math.PI, side * 0.4);
      scene.add(group);
      const rim = new T.Mesh(new T.TorusGeometry(0.68, 0.055, 7, 18), wheelMat);
      rim.castShadow = true;
      group.add(rim);
      const hub = new T.Mesh(new T.CylinderGeometry(0.12, 0.12, 0.24, 10), iron);
      hub.rotation.x = Math.PI / 2;
      group.add(hub);
      for (let sp = 0; sp < 4; sp++) {
        const spoke = new T.Mesh(new T.CylinderGeometry(0.024, 0.024, 1.32, 6), wheelMat);
        spoke.rotation.z = (sp * Math.PI) / 4;
        group.add(spoke);
      }
    }
  }
}

/** Stratified loess-and-limestone peak with eroded ridges and vertex-colored strata. */
export function rockyPeak(T, scene, material, x, z, radius, height, rand) {
  const verts = [];
  const colors = [];
  const idx = [];
  const rings = 8;
  const seg = 16;
  const ridgePhase = rand() * Math.PI * 2;
  for (let j = 0; j <= rings; j++) {
    const t = j / rings;
    const profile = (1 - t) ** 0.82 * (1 + 0.08 * Math.sin(t * Math.PI * 3));
    const rr = radius * profile;
    for (let i = 0; i < seg; i++) {
      const angle = (i * 2 * Math.PI) / seg;
      const ridge = Math.cos(angle * 3 + ridgePhase) * 0.14 + Math.sin(angle * 5 - j * 0.4) * 0.08;
      const variation = 0.80 + ridge + rand() * 0.26;
      const y = height * t + Math.sin(angle * 3 + j) * 0.07 * height * (1 - t);
      verts.push(Math.sin(angle) * rr * variation, y, Math.cos(angle) * rr * variation);
      const soil = t < 0.32;
      const strata = Math.sin(t * 18) * 0.03;
      const n = (rand() - 0.5) * 0.045 + strata;
      const r = (soil ? 0.46 : 0.55) + n;
      const g = (soil ? 0.36 : 0.47) + n * 0.9;
      const b = (soil ? 0.26 : 0.39) + n * 0.75;
      colors.push(r, g, b);
      if (j < rings) {
        const a = j * seg + i;
        const bIndex = j * seg + ((i + 1) % seg);
        const c = (j + 1) * seg + i;
        const d = (j + 1) * seg + ((i + 1) % seg);
        idx.push(a, bIndex, c, bIndex, d, c);
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  material.vertexColors = true;
  if (material.color?.set) material.color.set(0xffffff);
  else material.color = 0xffffff;
  const mesh = new T.Mesh(geo, material);
  mesh.position.set(x, -2.2, z);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}
