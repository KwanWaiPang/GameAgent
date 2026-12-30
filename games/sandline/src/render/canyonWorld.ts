import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAP_BOXES, MAP_SIZE, getActiveMap } from '../game/map';

const mod = (n: number, p: number) => ((n % p) + p) % p;
const hash = (x: number, y: number, seed: number) => {
  let h = Math.imul(x + seed, 374761393) ^ Math.imul(y + 17, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};

function noise(u: number, v: number, cx: number, cy: number, seed: number): number {
  const x = u * cx, y = v * cy, ix = Math.floor(x), iy = Math.floor(y);
  const sx = x - ix, sy = y - iy;
  const tx = sx * sx * (3 - 2 * sx), ty = sy * sy * (3 - 2 * sy);
  const sample = (dx: number, dy: number) => hash(mod(ix + dx, cx), mod(iy + dy, cy), seed);
  return THREE.MathUtils.lerp(
    THREE.MathUtils.lerp(sample(0, 0), sample(1, 0), tx),
    THREE.MathUtils.lerp(sample(0, 1), sample(1, 1), tx),
    ty,
  );
}

function fbm(u: number, v: number, seed: number): number {
  return (
    noise(u, v, 5, 5, seed) * 0.52 +
    noise(u, v, 11, 11, seed + 7) * 0.28 +
    noise(u, v, 24, 24, seed + 19) * 0.2
  );
}

type Paint = (u: number, v: number, x: number, y: number) => [number, number, number];
function makeTex(size: number, paint: Paint): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [r, g, b] = paint(x / size, y / size, x, y);
      const i = (y * size + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, r));
      img.data[i + 1] = Math.max(0, Math.min(255, g));
      img.data[i + 2] = Math.max(0, Math.min(255, b));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

/**
 * 血战回廊 (Red Canyon Corridor): Symmetrical terracotta sandstone colonnade arena
 * with basalt tactical bunkers, corrugated steel containers, A/B site floor markings,
 * and towering red canyon mesa cliffs outside the perimeter.
 */
export function createCanyonWorld(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'Sandline / red canyon corridor';

  const sandstoneTex = makeTex(256, (u, v, x, y) => {
    const strata = Math.sin(v * Math.PI * 14 + fbm(u, v, 101) * 2.6) * 0.5 + 0.5;
    const blockY = mod(v * 6, 1), blockX = mod(u * 3 + Math.floor(v * 6) * 0.5, 1);
    const mortar = Math.min(blockX, 1 - blockX, blockY, 1 - blockY) < 0.025 ? 0.62 : 1;
    const base = (165 + strata * 42 + (hash(x, y, 17) - 0.5) * 14) * mortar;
    return [base * 1.14, base * 0.78, base * 0.54];
  });

  const sandFloorTex = makeTex(256, (u, v, x, y) => {
    const ripple = Math.sin(u * 42 + fbm(u, v, 303) * 5) * 9;
    const base = 176 + fbm(u, v, 211) * 34 + ripple + (hash(x, y, 31) - 0.5) * 10;
    return [base * 1.08, base * 0.82, base * 0.58];
  });

  const basaltTex = makeTex(256, (u, v, x, y) => {
    const grain = fbm(u, v, 509);
    const trim = u < 0.05 || u > 0.95 || v < 0.05 || v > 0.95 ? 1.25 : 1;
    const base = (72 + grain * 36 + (hash(x, y, 61) - 0.5) * 10) * trim;
    return [base, base * 0.96, base * 0.92];
  });

  const containerTex = makeTex(256, (u, v) => {
    const rib = Math.sin(u * Math.PI * 36) * 16;
    const base = 92 + fbm(u, v, 709) * 24 + rib;
    return [base * 0.86, base * 0.98, base * 0.88];
  });

  const skyTex = makeTex(512, (u, v) => {
    const h = Math.max(0, Math.min(1, (0.55 - v) * 2.1));
    const cloud = THREE.MathUtils.smoothstep(fbm(u * 1.5, v * 2.2, 907), 0.42, 0.78);
    const r = THREE.MathUtils.lerp(228, 86, Math.pow(h, 0.72)) + cloud * 22;
    const g = THREE.MathUtils.lerp(168, 72, Math.pow(h, 0.8)) + cloud * 16;
    const b = THREE.MathUtils.lerp(116, 98, Math.pow(h, 0.92)) + cloud * 12;
    return [r, g, b];
  });

  const wallMat = new THREE.MeshStandardMaterial({ map: sandstoneTex, roughness: 0.88, metalness: 0.04, vertexColors: true });
  const crateMat = new THREE.MeshStandardMaterial({ map: basaltTex, roughness: 0.76, metalness: 0.16, vertexColors: true });
  const containerMat = new THREE.MeshStandardMaterial({ map: containerTex, roughness: 0.58, metalness: 0.35, vertexColors: true });
  const floorMat = new THREE.MeshStandardMaterial({ map: sandFloorTex, roughness: 0.96, metalness: 0.02 });

  const wallParts: THREE.BufferGeometry[] = [];
  const crateParts: THREE.BufferGeometry[] = [];
  const containerParts: THREE.BufferGeometry[] = [];

  MAP_BOXES.forEach((b, index) => {
    const g = new THREE.BoxGeometry(b.w, b.h, b.d);
    g.translate(b.x, b.h / 2, b.z);
    const p = g.getAttribute('position'), n = g.getAttribute('normal'), uv = g.getAttribute('uv');
    const colors = new Float32Array(p.count * 3);
    const scale = b.kind === 'wall' ? 1 / 4.8 : 1 / 2.4;
    for (let i = 0; i < p.count; i++) {
      const nx = Math.abs(n.getX(i)), ny = n.getY(i);
      uv.setXY(i, (nx > 0.5 ? p.getZ(i) : p.getX(i)) * scale, (Math.abs(ny) > 0.5 ? p.getZ(i) : p.getY(i)) * scale);
      const ao = 0.82 + 0.18 * Math.min(1, p.getY(i) / 1.4);
      const shade = (0.94 + (index % 3) * 0.025) * (ny > 0.5 ? 1.04 : ny < -0.5 ? 0.8 : 0.96) * ao;
      colors.set([shade, shade, shade], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    if (b.kind === 'wall') wallParts.push(g);
    else if (b.kind === 'container') containerParts.push(g);
    else crateParts.push(g);
  });

  // Outer canyon mesa cliffs beyond perimeter walls (purely visual backdrop)
  for (const [cx, cz, cw, cd, ch] of [
    [-34, -12, 14, 24, 15],
    [34, 10, 14, 26, 16],
    [-16, -30, 26, 12, 14],
    [18, 30, 24, 12, 13],
  ] as const) {
    const cliff = new THREE.BoxGeometry(cw, ch, cd);
    cliff.translate(cx, ch / 2 - 0.2, cz);
    const p = cliff.getAttribute('position');
    const colors = new Float32Array(p.count * 3).fill(0.86);
    cliff.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    wallParts.push(cliff);
  }

  const addBatch = (name: string, parts: THREE.BufferGeometry[], mat: THREE.Material, shadow = true) => {
    if (!parts.length) return;
    const merged = mergeGeometries(parts, false)!;
    parts.forEach(part => part.dispose());
    const mesh = new THREE.Mesh(merged, mat);
    mesh.name = name;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    root.add(mesh);
  };

  addBatch('canyon:sandstone-walls', wallParts, wallMat);
  addBatch('canyon:basalt-crates', crateParts, crateMat);
  addBatch('canyon:tactical-containers', containerParts, containerMat);

  const floorGeo = new THREE.PlaneGeometry(MAP_SIZE.width + 6, MAP_SIZE.depth + 6);
  floorGeo.rotateX(-Math.PI / 2);
  const fUv = floorGeo.getAttribute('uv'), fPos = floorGeo.getAttribute('position');
  for (let i = 0; i < fUv.count; i++) fUv.setXY(i, fPos.getX(i) / 4.5, fPos.getZ(i) / 4.5);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.name = 'canyon:packed-sand-floor';
  floor.receiveShadow = true;
  root.add(floor);

  // Painted A / B bomb-site tactical rings on the canyon floor
  const sites = getActiveMap().bombSites ?? [];
  for (const site of sites) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d')!;
    ctx.strokeStyle = 'rgba(242, 198, 122, 0.72)';
    ctx.lineWidth = 6;
    ctx.setLineDash([16, 10]);
    ctx.beginPath();
    ctx.arc(64, 64, 54, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(242, 198, 122, 0.78)';
    ctx.font = 'bold 54px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(site.id, 64, 66);
    const decalTex = new THREE.CanvasTexture(c);
    decalTex.colorSpace = THREE.SRGBColorSpace;
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(site.radius * 2, site.radius * 2),
      new THREE.MeshBasicMaterial({ map: decalTex, transparent: true, depthWrite: false }),
    );
    decal.rotation.x = -Math.PI / 2;
    decal.position.set(site.x, 0.02, site.z);
    root.add(decal);
  }

  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(160, 32, 16),
    new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, depthWrite: false, fog: false, toneMapped: false }),
  );
  sky.name = 'canyon:sunset-sky';
  sky.renderOrder = -100;
  root.add(sky);

  let triangles = 0;
  root.traverse(o => {
    if (o instanceof THREE.Mesh) {
      triangles += (o.geometry.index?.count ?? o.geometry.attributes.position.count) / 3;
    }
  });

  root.userData = {
    bounds: { ...MAP_SIZE },
    materialBatches: root.children.length,
    triangles,
    authoredParts: MAP_BOXES.length + 6,
    assetsReady: Promise.resolve(),
    textureStatus: { ready: 5, total: 5, failed: 0 },
    collisionParity: MAP_BOXES.map(b => ({ ...b })),
  };
  return root;
}
