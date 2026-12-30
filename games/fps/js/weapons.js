/** 五武器：手枪 / AK-47 / M4 / 霰弹 / 栓狙
 * 伤害按「职责」拉开：AK 重、M4 快而稳、霰弹近战爆发、栓狙一击、手枪高机动补枪。
 */
export const DEFAULT_ZONE_MUL = { head: 2, body: 1, limb: 0.75 };

export const WEAPONS = {
  pistol: {
    id: "pistol",
    name: "战术手枪",
    short: "手枪",
    role: "副武器 · 快拔补枪",
    damage: 27,
    rpm: 260,
    magSize: 14,
    reserve: 56,
    reloadMs: 1950,
    spread: 0.015,
    range: 75,
    heavy: false,
    view: "pistol",
    adsFov: 56,
    adsSpreadMul: 0.32,
    kick: 0.026,
    armorPen: 0.65,
    zoneMul: { head: 1.9, body: 1, limb: 0.78 },
  },
  rifle: {
    id: "rifle",
    name: "AK-47",
    short: "AK",
    role: "重型突击 · 高穿甲",
    damage: 25,
    rpm: 600,
    magSize: 30,
    reserve: 210,
    reloadMs: 2450,
    spread: 0.0105,
    range: 115,
    heavy: true,
    view: "ak",
    adsFov: 50,
    adsSpreadMul: 0.22,
    kick: 0.031,
    armorPen: 0.82,
    zoneMul: { head: 2.05, body: 1, limb: 0.75 },
  },
  m4: {
    id: "m4",
    name: "M4A1",
    short: "M4",
    role: "精准卡宾 · 红点速射",
    damage: 19,
    rpm: 750,
    magSize: 30,
    reserve: 210,
    reloadMs: 2250,
    spread: 0.008,
    range: 125,
    heavy: true,
    view: "m4",
    adsFov: 46,
    adsSpreadMul: 0.18,
    kick: 0.024,
    armorPen: 0.75,
    zoneMul: { head: 2, body: 1, limb: 0.75 },
  },
  shotgun: {
    id: "shotgun",
    name: "战术霰弹",
    short: "霰弹",
    role: "近战破门 · 8弹丸齐射",
    damage: 11,
    rpm: 82,
    magSize: 7,
    reserve: 35,
    reloadMs: 2650,
    spread: 0.078,
    range: 30,
    heavy: true,
    view: "shotgun",
    pellets: 8,
    adsFov: 58,
    adsSpreadMul: 0.68,
    hipSpreadMul: 1.12,
    kick: 0.082,
    armorPen: 0.6,
    zoneMul: { head: 1.38, body: 1, limb: 0.82 },
  },
  sniper: {
    id: "sniper",
    name: "AWM 栓狙",
    short: "栓狙",
    role: "超远精确 · 光学狙击镜",
    damage: 62,
    rpm: 46,
    magSize: 5,
    reserve: 25,
    reloadMs: 2950,
    spread: 0.0025,
    range: 185,
    heavy: true,
    view: "sniper",
    chamberMs: 1250,
    adsSpreadMul: 0.06,
    hipSpreadMul: 14,
    adsFov: 22,
    scoped: true,
    kick: 0.105,
    armorPen: 0.96,
    zoneMul: { head: 2.6, body: 1, limb: 0.88 },
  },
};

export const WEAPON_IDS = ["pistol", "rifle", "m4", "shotgun", "sniper"];

export function zoneMultiplier(def, hitZone = "body") {
  const table = def?.zoneMul || DEFAULT_ZONE_MUL;
  if (hitZone === "head") return table.head ?? DEFAULT_ZONE_MUL.head;
  if (hitZone === "limb") return table.limb ?? DEFAULT_ZONE_MUL.limb;
  return table.body ?? DEFAULT_ZONE_MUL.body;
}

export const WEAPON_HOTKEYS = {
  Digit1: "pistol",
  Digit2: "rifle",
  Digit3: "m4",
  Digit4: "shotgun",
  Digit5: "sniper",
  Numpad1: "pistol",
  Numpad2: "rifle",
  Numpad3: "m4",
  Numpad4: "shotgun",
  Numpad5: "sniper",
};

export function weaponSlotIndex(id) {
  const i = WEAPON_IDS.indexOf(id);
  return i >= 0 ? i + 1 : 0;
}

export function createLoadout(primary = "rifle", opts = {}) {
  const def = WEAPONS[primary] || WEAPONS.rifle;
  const reserve = opts.reserve != null ? opts.reserve : def.reserve;
  return {
    def,
    mag: def.magSize,
    reserve,
    reloading: false,
    reloadEnds: 0,
    lastShot: 0,
    chamberUntil: 0,
  };
}

/** 武器库：开局默认携带主武器 AK-47 + 备用手枪 */
export function createArsenal(startId = "rifle") {
  const id = WEAPONS[startId] ? startId : "rifle";
  const owned = Object.create(null);
  owned.pistol = createLoadout("pistol");
  owned[id] = createLoadout(id);
  return {
    owned,
    activeId: id,
    get active() {
      return this.owned[this.activeId] || this.owned.rifle || Object.values(this.owned)[0];
    },
  };
}

export function pickupWeapon(arsenal, kind) {
  const def = WEAPONS[kind];
  if (!def || !arsenal) return null;
  if (arsenal.owned[kind]) {
    const lo = arsenal.owned[kind];
    const add = def.magSize * 2;
    const cap = def.reserve * 2;
    lo.reserve = Math.min(cap, lo.reserve + add);
    return { status: "ammo", id: kind, name: def.name, slot: weaponSlotIndex(kind) };
  }
  arsenal.owned[kind] = createLoadout(kind);
  return { status: "stowed", id: kind, name: def.name, slot: weaponSlotIndex(kind) };
}

export function selectWeapon(arsenal, id) {
  if (!arsenal?.owned?.[id]) return false;
  if (arsenal.activeId === id) return false;
  arsenal.activeId = id;
  return true;
}

export function updateArsenalReloads(arsenal, now) {
  if (!arsenal?.owned) return;
  for (const id of Object.keys(arsenal.owned)) {
    updateReload(arsenal.owned[id], now);
  }
}

export function distributeAmmo(arsenal, amount = null) {
  if (!arsenal?.active) return [];
  const filled = [];
  const active = arsenal.active;
  const addActive = amount != null ? amount : active.def.magSize * 2;
  const capActive = active.def.reserve * 2;
  const before = active.reserve;
  active.reserve = Math.min(capActive, active.reserve + addActive);
  if (active.reserve > before) {
    filled.push({ id: active.def.id, name: active.def.name, gained: active.reserve - before });
  }
  let spill = Math.max(0, addActive - (active.reserve - before));
  if (spill <= 0) return filled;
  for (const id of WEAPON_IDS) {
    if (spill <= 0) break;
    if (id === active.def.id) continue;
    const lo = arsenal.owned[id];
    if (!lo) continue;
    const cap = lo.def.reserve * 2;
    const room = cap - lo.reserve;
    if (room <= 0) continue;
    const give = Math.min(room, Math.max(lo.def.magSize, Math.floor(spill)));
    lo.reserve += give;
    spill -= give;
    filled.push({ id, name: lo.def.name, gained: give });
  }
  return filled;
}

export function cycleWeapon(arsenal, dir = 1) {
  if (!arsenal) return false;
  const ownedIds = WEAPON_IDS.filter((id) => arsenal.owned[id]);
  if (ownedIds.length < 2) return false;
  const idx = ownedIds.indexOf(arsenal.activeId);
  const next = ownedIds[(idx + (dir >= 0 ? 1 : -1) + ownedIds.length) % ownedIds.length];
  return selectWeapon(arsenal, next);
}

export function listOwnedWeapons(arsenal) {
  if (!arsenal) return [];
  return WEAPON_IDS.filter((id) => arsenal.owned[id]).map((id) => {
    const lo = arsenal.owned[id];
    return {
      id,
      name: lo.def.name,
      slot: weaponSlotIndex(id),
      active: id === arsenal.activeId,
      mag: lo.mag,
      reserve: lo.reserve,
    };
  });
}

export function tryReload(loadout, now, sfx) {
  if (loadout.reloading) return false;
  if (loadout.mag >= loadout.def.magSize) return false;
  if (loadout.reserve <= 0) return false;
  loadout.reloading = true;
  loadout.reloadEnds = now + loadout.def.reloadMs;
  sfx?.reload();
  return true;
}

export function updateReload(loadout, now) {
  if (!loadout.reloading) return;
  if (now < loadout.reloadEnds) return;
  const need = loadout.def.magSize - loadout.mag;
  const take = Math.min(need, loadout.reserve);
  loadout.mag += take;
  loadout.reserve -= take;
  loadout.reloading = false;
}

export function canShoot(loadout, now) {
  if (loadout.reloading) return false;
  if (loadout.mag <= 0) return false;
  if (loadout.chamberUntil && now < loadout.chamberUntil) return false;
  const interval = 60000 / loadout.def.rpm;
  return now - loadout.lastShot >= interval;
}

export function consumeShot(loadout, now) {
  loadout.mag -= 1;
  loadout.lastShot = now;
  if (loadout.def.chamberMs) {
    loadout.chamberUntil = now + loadout.def.chamberMs;
  }
}

export function isWeaponLoot(kind) {
  return WEAPON_IDS.includes(kind);
}
