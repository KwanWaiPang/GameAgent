import type { FirearmKind } from '../game/types';

const mapCache = new Map<string, string>();
const weaponCache = new Map<string, string>();

/**
 * Generates crisp, cached 16:10 tactical map preview artwork so the main menu
 * and loading cards always look rich without triggering 404s on missing .jpg files.
 */
export function getMapPreviewUrl(mapId: string): string {
  const cached = mapCache.get(mapId);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const c = document.createElement('canvas');
  c.width = 640;
  c.height = 400;
  const ctx = c.getContext('2d')!;

  if (mapId === 'snow') {
    const sky = ctx.createLinearGradient(0, 0, 0, 250);
    sky.addColorStop(0, '#51697c');
    sky.addColorStop(0.6, '#8da4b5');
    sky.addColorStop(1, '#c6d4dc');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 640, 400);

    // Distant ice ridge
    ctx.fillStyle = '#738b9d';
    ctx.beginPath();
    ctx.moveTo(0, 230);
    ctx.lineTo(110, 155);
    ctx.lineTo(240, 205);
    ctx.lineTo(390, 140);
    ctx.lineTo(520, 195);
    ctx.lineTo(640, 160);
    ctx.lineTo(640, 260);
    ctx.lineTo(0, 260);
    ctx.closePath();
    ctx.fill();

    // Snow ground
    const floor = ctx.createLinearGradient(0, 225, 0, 400);
    floor.addColorStop(0, '#cfd9de');
    floor.addColorStop(1, '#8ea0ad');
    ctx.fillStyle = floor;
    ctx.fillRect(0, 225, 640, 175);

    // Symmetrical Ice World monoliths
    ctx.fillStyle = '#b4c6d0';
    ctx.fillRect(72, 130, 145, 135);
    ctx.fillRect(423, 130, 145, 135);
    ctx.fillStyle = '#89a0ae';
    ctx.fillRect(217, 130, 26, 135);
    ctx.fillRect(397, 130, 26, 135);

    // Low stone crates in crossway
    ctx.fillStyle = '#585147';
    ctx.fillRect(195, 240, 66, 38);
    ctx.fillRect(379, 240, 66, 38);
  } else if (mapId === 'canyon') {
    const sky = ctx.createLinearGradient(0, 0, 0, 245);
    sky.addColorStop(0, '#3e2723');
    sky.addColorStop(0.55, '#8d4932');
    sky.addColorStop(1, '#dfa36b');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 640, 400);

    // Sun glow
    const sun = ctx.createRadialGradient(320, 165, 8, 320, 165, 150);
    sun.addColorStop(0, 'rgba(255,235,180,0.85)');
    sun.addColorStop(1, 'rgba(255,180,100,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(0, 0, 640, 320);

    // Canyon floor
    const floor = ctx.createLinearGradient(0, 225, 0, 400);
    floor.addColorStop(0, '#b57b52');
    floor.addColorStop(1, '#5d3826');
    ctx.fillStyle = floor;
    ctx.fillRect(0, 225, 640, 175);

    // Twin sandstone colonnades
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const w = 48 - i * 8;
        const h = 165 - i * 26;
        const x = 320 + side * (120 + i * 58) - w / 2;
        const y = 245 - h + i * 10;
        ctx.fillStyle = side < 0 ? '#8c4b34' : '#733b28';
        ctx.fillRect(x, y, w, h);
        ctx.fillStyle = '#d49464';
        ctx.fillRect(x, y, 6, h);
      }
    }
    // Central basalt bunker
    ctx.fillStyle = '#383432';
    ctx.fillRect(256, 212, 128, 48);
    ctx.strokeStyle = '#e6b875';
    ctx.lineWidth = 2;
    ctx.strokeRect(256, 212, 128, 48);
  } else {
    // Desert Old Quarter / Dust aesthetic
    const sky = ctx.createLinearGradient(0, 0, 0, 240);
    sky.addColorStop(0, '#5d8aa6');
    sky.addColorStop(0.65, '#9ec0cf');
    sky.addColorStop(1, '#dfd3bc');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, 640, 400);

    const floor = ctx.createLinearGradient(0, 230, 0, 400);
    floor.addColorStop(0, '#d8be94');
    floor.addColorStop(1, '#8c6f4b');
    ctx.fillStyle = floor;
    ctx.fillRect(0, 230, 640, 170);

    // Sandstone buildings & central arch
    ctx.fillStyle = '#cbb089';
    ctx.fillRect(48, 108, 185, 145);
    ctx.fillStyle = '#a88c67';
    ctx.fillRect(233, 108, 22, 145);

    ctx.fillStyle = '#d8c09c';
    ctx.fillRect(410, 122, 182, 132);
    ctx.fillStyle = '#73583d';
    ctx.beginPath();
    ctx.arc(500, 215, 28, Math.PI, 0);
    ctx.lineTo(528, 254);
    ctx.lineTo(472, 254);
    ctx.closePath();
    ctx.fill();

    // Freight container & wood crates
    ctx.fillStyle = '#48636a';
    ctx.fillRect(110, 216, 135, 58);
    ctx.fillStyle = '#a67b4b';
    ctx.fillRect(320, 232, 62, 44);
  }

  // Tactical HUD grid overlay
  ctx.strokeStyle = 'rgba(235, 214, 165, 0.12)';
  ctx.lineWidth = 1;
  for (let x = 64; x < 640; x += 64) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 400);
    ctx.stroke();
  }
  for (let y = 64; y < 400; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(640, y);
    ctx.stroke();
  }

  const url = c.toDataURL('image/jpeg', 0.88);
  mapCache.set(mapId, url);
  return url;
}

/**
 * Generates crisp side-profile weapon blueprint illustrations for the Supply Shop (`B`).
 */
export function getShopWeaponArtUrl(kind: FirearmKind): string {
  const cached = weaponCache.get(kind);
  if (cached) return cached;
  if (typeof document === 'undefined') return '';

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 220;
  const ctx = c.getContext('2d')!;

  // Subtle blueprint crosshair ticks
  ctx.strokeStyle = 'rgba(223, 194, 132, 0.13)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(36, 110);
  ctx.lineTo(476, 110);
  ctx.moveTo(256, 26);
  ctx.lineTo(256, 194);
  ctx.stroke();

  const metal = '#cfd6d2';
  const dark = '#6d7874';
  const wood = '#c88d55';
  const accent = '#f0c980';

  ctx.save();
  ctx.lineJoin = 'round';

  if (kind === 'rifle') {
    // AK-47 side silhouette (facing right)
    ctx.fillStyle = wood;
    ctx.beginPath();
    ctx.moveTo(58, 108);
    ctx.lineTo(155, 92);
    ctx.lineTo(155, 118);
    ctx.lineTo(66, 144);
    ctx.closePath();
    ctx.fill();
    // Receiver
    ctx.fillStyle = metal;
    ctx.fillRect(155, 84, 132, 34);
    ctx.fillStyle = dark;
    ctx.fillRect(160, 76, 118, 10);
    // Red-dot optic
    ctx.fillStyle = accent;
    ctx.fillRect(195, 58, 46, 16);
    // Handguard + gas tube + barrel
    ctx.fillStyle = wood;
    ctx.fillRect(287, 88, 78, 24);
    ctx.fillStyle = dark;
    ctx.fillRect(287, 78, 68, 10);
    ctx.fillStyle = metal;
    ctx.fillRect(365, 92, 92, 8);
    ctx.fillRect(435, 76, 10, 22);
    // Pistol grip
    ctx.fillStyle = wood;
    ctx.beginPath();
    ctx.moveTo(172, 118);
    ctx.lineTo(194, 118);
    ctx.lineTo(178, 168);
    ctx.lineTo(156, 165);
    ctx.closePath();
    ctx.fill();
    // Curved 7.62 magazine
    ctx.fillStyle = dark;
    ctx.beginPath();
    ctx.moveTo(238, 118);
    ctx.quadraticCurveTo(250, 168, 286, 188);
    ctx.lineTo(262, 194);
    ctx.quadraticCurveTo(224, 170, 214, 118);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'm4') {
    // M4A1 tactical carbine
    ctx.fillStyle = dark;
    ctx.fillRect(62, 88, 86, 42);
    ctx.fillRect(92, 94, 65, 16);
    ctx.fillStyle = metal;
    ctx.fillRect(154, 82, 126, 36);
    ctx.fillStyle = accent;
    ctx.fillRect(190, 58, 48, 18);
    ctx.fillStyle = dark;
    ctx.fillRect(280, 84, 88, 26);
    ctx.fillStyle = metal;
    ctx.fillRect(368, 92, 88, 8);
    ctx.fillRect(392, 72, 12, 24);
    // Grip & 5.56 mag
    ctx.fillStyle = dark;
    ctx.fillRect(168, 118, 22, 48);
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.moveTo(232, 118);
    ctx.lineTo(258, 118);
    ctx.lineTo(270, 182);
    ctx.lineTo(242, 184);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'smg') {
    // MP5 compact SMG
    ctx.fillStyle = dark;
    ctx.fillRect(88, 94, 72, 12);
    ctx.fillRect(78, 86, 16, 42);
    ctx.fillStyle = metal;
    ctx.fillRect(160, 82, 125, 34);
    ctx.fillStyle = dark;
    ctx.fillRect(285, 86, 74, 24);
    ctx.fillStyle = metal;
    ctx.fillRect(359, 92, 48, 10);
    ctx.fillStyle = dark;
    ctx.fillRect(178, 116, 22, 46);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(244, 116);
    ctx.quadraticCurveTo(254, 158, 276, 180);
    ctx.lineTo(258, 184);
    ctx.quadraticCurveTo(236, 160, 226, 116);
    ctx.closePath();
    ctx.fill();
  } else if (kind === 'shotgun') {
    // Nova pump shotgun
    ctx.fillStyle = wood;
    ctx.beginPath();
    ctx.moveTo(52, 122);
    ctx.lineTo(152, 96);
    ctx.lineTo(152, 120);
    ctx.lineTo(60, 154);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = metal;
    ctx.fillRect(152, 86, 110, 32);
    ctx.fillRect(262, 88, 198, 9);
    ctx.fillStyle = dark;
    ctx.fillRect(262, 101, 165, 9);
    ctx.fillStyle = accent;
    ctx.fillRect(288, 98, 94, 22);
  } else if (kind === 'sniper') {
    // AWP sniper rifle
    ctx.fillStyle = '#7f9379';
    ctx.beginPath();
    ctx.moveTo(44, 102);
    ctx.lineTo(295, 92);
    ctx.lineTo(295, 118);
    ctx.lineTo(190, 126);
    ctx.lineTo(175, 160);
    ctx.lineTo(152, 158);
    ctx.lineTo(158, 124);
    ctx.lineTo(48, 140);
    ctx.closePath();
    ctx.fill();
    // Fluted long barrel + muzzle brake
    ctx.fillStyle = metal;
    ctx.fillRect(295, 94, 172, 8);
    ctx.fillRect(458, 90, 18, 16);
    // 3x Scope
    ctx.fillStyle = accent;
    ctx.fillRect(168, 60, 118, 16);
    ctx.fillRect(156, 56, 18, 24);
    ctx.fillRect(276, 54, 24, 28);
    ctx.fillStyle = dark;
    ctx.fillRect(192, 76, 12, 16);
    ctx.fillRect(248, 76, 12, 16);
    ctx.fillRect(212, 120, 36, 26);
  } else if (kind === 'deagle') {
    // Desert Eagle .50 AE
    ctx.fillStyle = metal;
    ctx.fillRect(165, 68, 192, 36);
    ctx.fillStyle = accent;
    ctx.fillRect(240, 72, 112, 12);
    ctx.fillStyle = dark;
    ctx.fillRect(172, 104, 130, 14);
    ctx.beginPath();
    ctx.moveTo(175, 114);
    ctx.lineTo(218, 114);
    ctx.lineTo(196, 182);
    ctx.lineTo(154, 178);
    ctx.closePath();
    ctx.fill();
  } else {
    // USP Tactical Pistol
    ctx.fillStyle = metal;
    ctx.fillRect(178, 74, 158, 28);
    ctx.fillStyle = dark;
    ctx.fillRect(182, 102, 138, 12);
    ctx.beginPath();
    ctx.moveTo(186, 112);
    ctx.lineTo(224, 112);
    ctx.lineTo(206, 176);
    ctx.lineTo(168, 173);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  const url = c.toDataURL('image/png');
  weaponCache.set(kind, url);
  return url;
}
