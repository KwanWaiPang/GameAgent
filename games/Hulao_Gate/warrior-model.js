/**
 * Late-Han-inspired procedural warriors (reliable fallback when GLB assets are unavailable).
 * Features articulated shoulder/elbow and hip/knee hierarchies, hand-held Three Kingdoms
 * polearms (Green Dragon Crescent Blade, Sky Piercer Halberd, Xiliang Heavy Glaive & Spear),
 * and shared PBR detail kits to keep draw calls and GPU memory bounded.
 */
import { assignDetail, detailTextures, lcg } from "./procedural-maps.js";

const cache = new WeakMap();
let tintState = 17;
const nextTint = () => ((tintState = (1664525 * tintState + 1013904223) >>> 0) / 4294967296);

function kitFor(T) {
  if (cache.has(T)) return cache.get(T);
  const rnd = lcg(90210);
  const weave = detailTextures(T, (g, n) => {
    g.fillStyle = "#c8c2b6";
    g.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y += 4) {
      g.fillStyle = y % 8 ? "rgba(70,58,42,0.16)" : "rgba(255,250,240,0.18)";
      g.fillRect(0, y, n, 1);
    }
    for (let x = 0; x < n; x += 4) {
      g.fillStyle = "rgba(40,32,24,0.08)";
      g.fillRect(x, 0, 1, n);
    }
  }, 128, 1.15);
  const metal = detailTextures(T, (g, n) => {
    g.fillStyle = "#b7b8b4";
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 1800; i++) {
      g.strokeStyle = `rgba(38,38,42,${0.06 + rnd() * 0.18})`;
      g.lineWidth = 0.4 + rnd();
      const y = rnd() * n;
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(n, y + (rnd() - 0.5) * 6);
      g.stroke();
    }
    for (let y = 0; y < n; y += 16) {
      g.fillStyle = "rgba(22,20,18,0.28)";
      g.fillRect(0, y, n, 2);
    }
  }, 128, 1.75);
  const skin = detailTextures(T, (g, n) => {
    g.fillStyle = "#c8b09a";
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 700; i++) {
      g.fillStyle = `rgba(90,60,40,${rnd() * 0.08})`;
      g.fillRect(rnd() * n, rnd() * n, rnd() * 2 + 0.4, rnd() * 2 + 0.4);
    }
  }, 128, 0.32);
  const leather = detailTextures(T, (g, n) => {
    g.fillStyle = "#8a7360";
    g.fillRect(0, 0, n, n);
    for (let y = 0; y < n; y += 7) {
      g.fillStyle = "rgba(40,26,16,0.14)";
      g.fillRect(0, y, n, 2);
    }
  }, 128, 0.9);

  const std = (color, metalness, roughness, detail, rx, ry, normalScale) => {
    const material = new T.MeshStandardMaterial({ color, metalness, roughness });
    if (detail) assignDetail(T, material, detail, rx, ry, normalScale);
    return material;
  };

  const kit = {
    T,
    boxGeo: new T.BoxGeometry(1, 1, 1),
    sphereGeo: new T.SphereGeometry(1, 16, 12),
    cylGeo: new T.CylinderGeometry(1, 1, 1, 12),
    skin: std(0x9a7254, 0, 0.56, skin, 2, 2, 0.28),
    jujubeSkin: std(0x9e4838, 0, 0.54, skin, 2, 2, 0.28),
    skinShadow: std(0x6e4836, 0, 0.66, skin, 2, 2, 0.28),
    eyeWhite: std(0xe6ddd0, 0, 0.25, null),
    iris: std(0x1f1916, 0, 0.16, null),
    hair: std(0x181615, 0.05, 0.72, null),
    steel: std(0xc0c8cc, 0.62, 0.32, metal, 3, 3, 0.45),
    edge: std(0xedf0ec, 0.75, 0.2, metal, 2, 2, 0.2),
    iron: std(0x6e767c, 0.55, 0.42, metal, 3, 3, 0.55),
    darkIron: std(0x3a3e44, 0.62, 0.38, metal, 3, 3, 0.55),
    gold: std(0xd4aa5c, 0.72, 0.32, metal, 2, 2, 0.4),
    bronze: std(0xb08952, 0.62, 0.38, metal, 2, 2, 0.4),
    green: std(0x28664b, 0.04, 0.82, weave, 3, 3, 0.45),
    greenDark: std(0x1d4d38, 0.04, 0.86, weave, 3, 3, 0.4),
    red: std(0x942922, 0.04, 0.8, weave, 3, 3, 0.4),
    redDark: std(0x6e1e1a, 0.04, 0.84, weave, 3, 3, 0.4),
    dustCloth: std(0x705e4a, 0, 0.92, weave, 3, 3, 0.4),
    greyCloth: std(0x46484d, 0.05, 0.88, weave, 3, 3, 0.4),
    leather: std(0x3a2a1e, 0.06, 0.74, leather, 2, 2, 0.55),
    boot: std(0x221a15, 0.08, 0.8, leather, 2, 2, 0.4),
    wood: std(0x52261c, 0.06, 0.64, leather, 2, 2, 0.55),
    cord: std(0xa82820, 0.04, 0.68, weave, 2, 2, 0.3),
  };
  cache.set(T, kit);
  return kit;
}

function sharedLathe(T, kit, key, points, segments) {
  if (!kit[key]) {
    kit[key] = new T.LatheGeometry(points.map((p) => new T.Vector2(p[0], p[1])), segments);
  }
  return kit[key];
}

function vary(material, owned, amount) {
  const copy = material.clone();
  owned.push(copy);
  const t = nextTint();
  if (copy.color && typeof copy.color.offsetHSL === "function") {
    copy.color.offsetHSL((t - 0.5) * 0.02, (t - 0.5) * 0.06, (t - 0.5) * amount);
  }
  return copy;
}

function build(T, kind, low) {
  const k = kitFor(T);
  const hero = kind === "hero";
  const boss = kind === "boss";
  const elite = kind === "elite";
  const size = hero ? 1.12 : boss ? 1.24 : elite ? 1.06 : 1;
  const detail = hero || boss || !low;
  const ownedGeometry = [];
  const ownedMaterials = [];
  const shared = new Set([k.boxGeo, k.sphereGeo, k.cylGeo]);
  const root = new T.Group();
  const rig = new T.Group();
  root.add(rig);

  const faceSkin = hero ? k.jujubeSkin : k.skin;
  const cloth = hero ? k.green : boss ? k.redDark : elite ? vary(k.greyCloth, ownedMaterials, 0.05) : vary(k.dustCloth, ownedMaterials, 0.08);
  const skirt = hero ? k.greenDark : boss ? k.red : elite ? k.redDark : k.leather;
  const armor = hero ? k.gold : boss ? k.darkIron : elite ? k.darkIron : k.iron;
  const trim = hero ? k.gold : boss ? k.gold : k.bronze;

  const part = (parent, geom, material, x, y, z, sx = 1, sy = 1, sz = 1, casts = false) => {
    if (!shared.has(geom)) ownedGeometry.push(geom);
    const mesh = new T.Mesh(geom, material);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    mesh.castShadow = !low && casts;
    mesh.receiveShadow = !low && (hero || boss);
    parent.add(mesh);
    return mesh;
  };
  const box = (p, m, x, y, z, w, h, d, casts = false) => part(p, k.boxGeo, m, x, y, z, w, h, d, casts);
  const ball = (p, m, x, y, z, rx, ry, rz, casts = false) => part(p, k.sphereGeo, m, x, y, z, rx, ry, rz, casts);
  const cyl = (p, m, x, y, z, r1, r2, h, seg = 12, casts = false) => {
    if (Math.abs(r1 - r2) < 1e-4 && seg === 12) {
      return part(p, k.cylGeo, m, x, y, z, r1, h, r1, casts);
    }
    return part(p, new T.CylinderGeometry(r1, r2, h, seg), m, x, y, z, 1, 1, 1, casts);
  };
  const shape = (p, m, pts, x, y, z, depth = 0.03, bevel = 0.006) => {
    const s = new T.Shape();
    s.moveTo(...pts[0]);
    for (let i = 1; i < pts.length; i++) s.lineTo(...pts[i]);
    s.closePath();
    const geom = new T.ExtrudeGeometry(s, {
      depth,
      bevelEnabled: bevel > 0,
      steps: 1,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 1,
      curveSegments: 6,
    });
    geom.computeVertexNormals();
    return part(p, geom, m, x, y, z, 1, 1, 1, hero || boss);
  };

  const bodyCast = hero || boss;
  // Heroic V-tapered armored torso
  const torsoGeo = sharedLathe(T, k, "torsoLathe", [
    [0.155, 0.0],
    [0.142, 0.16],
    [0.188, 0.36],
    [0.215, 0.54],
    [0.168, 0.66],
    [0.072, 0.72],
  ], detail ? 16 : 10);
  shared.add(torsoGeo);
  part(rig, torsoGeo, armor, 0, 1.02, 0, 1.06, 1, 0.78, bodyCast);
  if (hero) {
    // Emerald battle-robe lapels & waist wrap over golden scale armor
    box(rig, k.green, -0.11, 1.38, -0.11, 0.12, 0.38, 0.06, true);
    box(rig, k.green, 0.11, 1.38, -0.11, 0.12, 0.38, 0.06, true);
  }
  if (hero || boss || elite) {
    // Heart-protecting bronze/gold mirror (护心宝镜)
    const mirror = box(rig, trim, 0, 1.44, -0.165, 0.12, 0.12, 0.025, bodyCast);
    mirror.rotation.z = Math.PI / 4;
  }
  cyl(rig, k.leather, 0, 1.09, 0, 0.172, 0.172, 0.08, 12);
  box(rig, trim, 0, 1.09, -0.15, 0.09, 0.08, 0.035);

  // Articulated Legs (Hip -> Thigh -> Knee -> Shin/Greave -> Boot)
  const legs = [];
  for (const side of [-1, 1]) {
    const leg = new T.Group();
    leg.position.set(side * 0.115, 1.0, 0.0);
    rig.add(leg);
    cyl(leg, cloth, 0, -0.22, 0, 0.094, 0.076, 0.44, 10, bodyCast);
    // Side armored tasset on thigh
    const tasset = box(leg, skirt, side * 0.075, -0.18, 0, 0.03, 0.38, 0.22, bodyCast);
    tasset.rotation.z = side * -0.15;

    const shin = new T.Group();
    shin.position.set(0, -0.45, 0.01);
    leg.add(shin);
    ball(shin, trim, 0, 0.0, -0.05, 0.048, 0.052, 0.03);
    cyl(shin, armor, 0, -0.22, 0, 0.068, 0.052, 0.40, 10, bodyCast);
    box(shin, k.boot, 0, -0.48, -0.04, 0.105, 0.10, 0.22, bodyCast);
    leg.userData.shin = shin;
    legs.push(leg);
  }

  // Front戰袍 apron
  shape(rig, hero ? k.green : skirt, [[-0.085, 0], [0.085, 0], [0.10, -0.48], [0, -0.56], [-0.10, -0.48]], 0, 1.05, -0.145, 0.018, 0.004);

  // Articulated Arms (Shoulder + Layered Beast Pauldron -> UpperArm -> Forearm -> Hand)
  const arms = [];
  for (const side of [-1, 1]) {
    const arm = new T.Group();
    arm.position.set(side * 0.28, 1.58, 0.01);
    rig.add(arm);

    const pauldron = box(arm, armor, side * 0.05, 0.02, 0, 0.22, 0.09, 0.22, true);
    pauldron.rotation.z = side * -0.35;
    if (detail) {
      const rim = box(arm, trim, side * 0.075, -0.025, 0, 0.20, 0.045, 0.20, false);
      rim.rotation.z = side * -0.42;
    }
    cyl(arm, cloth, side * 0.02, -0.15, 0, 0.064, 0.054, 0.30, 10, bodyCast);

    const forearm = new T.Group();
    forearm.position.set(side * 0.03, -0.30, 0);
    arm.add(forearm);
    cyl(forearm, armor, 0, -0.14, -0.01, 0.056, 0.044, 0.26, 10, bodyCast);
    box(forearm, faceSkin, 0, -0.30, -0.02, 0.065, 0.075, 0.065, bodyCast);
    arm.userData.forearm = forearm;
    arms.push(arm);
  }
  rig.userData.leftArm = arms[0];
  rig.userData.rightArm = arms[1];

  // Neck & Head
  cyl(rig, faceSkin, 0, 1.76, 0, 0.064, 0.07, 0.14, 10, bodyCast);
  const head = new T.Group();
  head.position.set(0, 1.84, 0);
  rig.add(head);
  const skull = sharedLathe(T, k, "headGeoV2", [
    [0.062, 0],
    [0.084, 0.06],
    [0.094, 0.15],
    [0.090, 0.23],
    [0.066, 0.29],
    [0.024, 0.34],
    [0, 0.35],
  ], detail ? 16 : 10);
  shared.add(skull);
  part(head, skull, faceSkin, 0, 0, 0, 1, 1, 1, bodyCast);
  box(head, k.skinShadow, 0, 0.15, -0.10, 0.028, 0.055, 0.035);
  for (const side of [-1, 1]) {
    ball(head, k.eyeWhite, side * 0.036, 0.185, -0.09, 0.016, 0.01, 0.01);
    ball(head, k.iris, side * 0.036, 0.185, -0.098, 0.007, 0.007, 0.006);
    const brow = box(head, k.hair, side * 0.038, 0.21, -0.092, 0.036, 0.009, 0.014);
    brow.rotation.z = side * -0.28;
  }

  if (hero) {
    // Guan Yu's iconic long five-strand beard & emerald warrior headscarf
    const beard = shape(head, k.hair, [
      [-0.072, 0.04], [0.072, 0.04], [0.068, -0.12], [0.042, -0.38], [0, -0.52], [-0.042, -0.38], [-0.068, -0.12],
    ], 0, 0.09, -0.085, 0.035, 0.008);
    beard.rotation.x = -0.06;
    cyl(head, k.green, 0, 0.28, 0.005, 0.102, 0.098, 0.11, 12, true);
    cyl(head, k.greenDark, 0, 0.36, 0.015, 0.055, 0.082, 0.09, 10, true);
    box(head, k.gold, 0, 0.26, -0.102, 0.052, 0.036, 0.016);
  } else if (boss) {
    // Lu Bu's Purple-Gold Crown + Twin Sweeping Pheasant Tail Plumes (双翎雉尾紫金冠)
    cyl(head, k.gold, 0, 0.26, 0, 0.105, 0.10, 0.09, 12, true);
    cyl(head, k.gold, 0, 0.35, 0.01, 0.048, 0.072, 0.12, 10, true);
    for (const side of [-1, 1]) {
      for (let seg = 0; seg < 5; seg++) {
        const t = seg / 4;
        const plumeSeg = box(
          head,
          seg % 2 === 0 ? k.cord : k.gold,
          side * (0.06 + t * 0.26),
          0.36 + Math.sin(t * 2.3) * 0.32 - t * 0.12,
          0.04 + t * 0.88,
          0.022,
          0.028,
          0.24,
          true,
        );
        plumeSeg.rotation.x = -0.45 + t * 0.75;
        plumeSeg.rotation.y = side * -0.25;
      }
    }
  } else {
    const helmet = sharedLathe(T, k, "helmetGeoV2", [
      [0.128, 0.13],
      [0.108, 0.18],
      [0.096, 0.28],
      [0.046, 0.36],
      [0, 0.42],
    ], detail ? 14 : 9);
    shared.add(helmet);
    part(head, helmet, armor, 0, 0, 0, 1, 1, 1, bodyCast);
    for (const side of [-1, 1]) {
      const guard = box(head, armor, side * 0.096, 0.09, -0.02, 0.018, 0.12, 0.08);
      guard.rotation.y = side * 0.35;
    }
    if (elite || detail) {
      const plume = box(head, k.cord, 0, 0.43, 0.08, 0.03, 0.09, elite ? 0.28 : 0.16);
      plume.rotation.x = -0.32;
    }
  }

  // Flowing Battle Cloak
  if (hero || boss) {
    const cape = new T.Group();
    cape.position.set(0, 1.58, 0.12);
    rig.add(cape);
    const cols = 4;
    const rows = 7;
    const verts = [];
    const uvs = [];
    const idx = [];
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const v = r / rows;
        const x = (u - 0.5) * 2 * (0.21 + v * 0.18);
        const y = -v * (boss ? 1.12 : 0.98);
        const z = v * 0.22 + (1 - (u - 0.5) * (u - 0.5) * 4) * 0.04 * v;
        verts.push(x, y, z);
        uvs.push(u, v);
        if (r < rows && c < cols) {
          const a = r * (cols + 1) + c;
          const b = a + cols + 1;
          idx.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setIndex(idx);
    geo.setAttribute("position", new T.Float32BufferAttribute(verts, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uvs, 2));
    geo.computeVertexNormals();
    const clothMat = (boss ? k.red : k.greenDark).clone();
    clothMat.side = T.DoubleSide;
    ownedMaterials.push(clothMat);
    part(cape, geo, clothMat, 0, 0, 0, 1, 1, 1, true);
    rig.userData.cape = cape;
  }

  // Hand-Attached Three Kingdoms Polearm (Parented directly to right forearm hand grip!)
  const weapon = new T.Group();
  weapon.position.set(0, -0.30, -0.03);
  arms[1].userData.forearm.add(weapon);
  // Default martial diagonal carry angle so procedural model holds the weapon naturally
  arms[1].rotation.set(0.24, -0.1, 0.22);
  arms[1].userData.forearm.rotation.set(0.52, 0, -0.12);
  arms[0].rotation.set(0.45, 0.25, 0.18);
  arms[0].userData.forearm.rotation.set(0.55, 0, 0.22);

  const weaponTip = new T.Object3D();
  weapon.add(weaponTip);

  if (hero) {
    cyl(weapon, k.wood, 0, 0.35, 0, 0.027, 0.027, 2.2, 8, true);
    box(weapon, k.gold, 0, 1.38, -0.01, 0.09, 0.14, 0.12, true);
    const blade = shape(weapon, k.edge, [
      [0.02, 0], [-0.05, 0.04], [-0.18, 0.24], [-0.26, 0.56], [-0.20, 0.88], [-0.04, 1.06], [0.07, 0.82], [0.04, 0.42],
    ], 0, 1.38, 0, 0.022, 0.004);
    blade.rotation.y = Math.PI / 2;
    box(weapon, k.cord, 0, 1.24, 0.06, 0.04, 0.2, 0.04);
    weaponTip.position.set(0, 2.28, -0.10);
  } else if (boss) {
    cyl(weapon, k.wood, 0, 0.42, 0, 0.029, 0.029, 2.35, 8, true);
    box(weapon, k.gold, 0, 1.48, 0, 0.09, 0.14, 0.09, true);
    const spear = part(weapon, new T.ConeGeometry(0.05, 0.72, 4), k.edge, 0, 1.90, 0, 0.65, 1, 1.2, true);
    spear.rotation.y = Math.PI / 4;
    for (const s of [-1, 1]) {
      const ear = shape(weapon, k.steel, [
        [0.03 * s, 0], [0.22 * s, -0.12], [0.28 * s, 0.18], [0.22 * s, 0.48], [0.04 * s, 0.34],
      ], 0, 1.46, 0, 0.018, 0.003);
      ear.rotation.y = Math.PI / 2;
    }
    box(weapon, k.cord, 0, 1.30, 0.05, 0.045, 0.24, 0.045);
    weaponTip.position.set(0, 2.26, 0);
  } else if (elite) {
    cyl(weapon, k.wood, 0, 0.45, 0, 0.025, 0.025, 2.25, 7, false);
    part(weapon, new T.ConeGeometry(0.045, 0.48, 4), k.steel, 0, 1.80, 0, 1, 1, 1, false);
    const axe = shape(weapon, k.edge, [[-0.03, 0], [-0.24, -0.08], [-0.26, 0.22], [-0.04, 0.30]], 0, 1.42, 0, 0.016, 0.002);
    axe.rotation.y = Math.PI / 2;
    weaponTip.position.set(0, 2.02, -0.08);
  } else {
    cyl(weapon, k.wood, 0, 0.50, 0, 0.021, 0.022, 2.25, 7, false);
    box(weapon, k.cord, 0, 1.50, 0, 0.05, 0.16, 0.05);
    const tip = part(weapon, new T.ConeGeometry(0.044, 0.38, 4), k.steel, 0, 1.78, 0, 1, 1, 1, false);
    tip.rotation.y = Math.PI / 4;
    weaponTip.position.set(0, 1.96, 0);
  }

  const shadow = new T.Mesh(
    new T.CircleGeometry(0.48 * size, 20),
    new T.MeshBasicMaterial({ color: 0x100c09, transparent: true, opacity: 0.32, depthWrite: false })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.02;
  root.add(shadow);
  ownedGeometry.push(shadow.geometry);
  ownedMaterials.push(shadow.material);

  root.userData = {
    rig,
    legs,
    weapon,
    weaponTip,
    head,
    metal: armor,
    team: cloth,
    size,
    shadow,
    ownedGeometry,
    ownedMaterials,
  };
  return root;
}

export function makeDetailedWarrior(THREE, kind = "soldier", low = false) {
  return build(THREE, kind, low);
}

export function disposeDetailedWarrior(root) {
  if (!root) return;
  for (const geo of new Set(root.userData.ownedGeometry || [])) geo.dispose?.();
  for (const material of new Set(root.userData.ownedMaterials || [])) material.dispose?.();
}
