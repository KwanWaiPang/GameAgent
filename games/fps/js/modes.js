import * as THREE from "three";
import { Enemy, LootCrate } from "./enemy.js";
import { createSafeZoneVisual } from "./world.js";
import { createArsenal, pickupWeapon, isWeaponLoot, distributeAmmo } from "./weapons.js";

export const DIFFICULTY_PRESETS = {
  rookie: {
    id: "rookie",
    label: "新兵",
    hpMul: 0.78,
    dmgMul: 0.72,
    speedMul: 0.9,
    lives: 4,
  },
  normal: {
    id: "normal",
    label: "标准",
    hpMul: 1.0,
    dmgMul: 1.0,
    speedMul: 1.0,
    lives: 3,
  },
  veteran: {
    id: "veteran",
    label: "老兵",
    hpMul: 1.24,
    dmgMul: 1.22,
    speedMul: 1.08,
    lives: 3,
  },
};

function getDiff(ctx) {
  return DIFFICULTY_PRESETS[ctx.difficulty] || DIFFICULTY_PRESETS.normal;
}

function pruneGone(list) {
  for (let i = list.length - 1; i >= 0; i--) {
    if (list[i].gone) list.splice(i, 1);
  }
}

/** 补给权重：涵盖弹药、急救、防弹插板、破片手雷与五款枪械 */
const LOOT_WEIGHTS = [
  { kind: "ammo", w: 28 },
  { kind: "health", w: 18 },
  { kind: "armor", w: 12 },
  { kind: "grenade", w: 10 },
  { kind: "m4", w: 12 },
  { kind: "rifle", w: 10 },
  { kind: "shotgun", w: 9 },
  { kind: "pistol", w: 4 },
  { kind: "sniper", w: 2 },
];

function rollLootKind() {
  const total = LOOT_WEIGHTS.reduce((s, x) => s + x.w, 0);
  let r = Math.random() * total;
  for (const x of LOOT_WEIGHTS) {
    r -= x.w;
    if (r <= 0) return x.kind;
  }
  return "ammo";
}

function makeLootKinds(count, { maxSniper = 1 } = {}) {
  const kinds = [];
  let snipers = 0;
  for (let i = 0; i < count; i++) {
    let k = rollLootKind();
    if (k === "sniper") {
      if (snipers >= maxSniper) k = Math.random() < 0.5 ? "m4" : "shotgun";
      else snipers += 1;
    }
    kinds.push(k);
  }
  if (!kinds.includes("ammo")) kinds[0] = "ammo";
  if (!kinds.includes("health")) kinds[Math.min(1, kinds.length - 1)] = "health";
  if (kinds.length >= 4 && !kinds.includes("armor")) kinds[2] = "armor";
  return kinds;
}

function pickAllyStartWeapon() {
  const r = Math.random();
  if (r < 0.5) return "rifle";
  if (r < 0.84) return "m4";
  return "shotgun";
}

function spawnUnit(ctx, team, baseSp, opts = {}) {
  const { scene, world } = ctx;
  const diff = getDiff(ctx);
  const isBlue = team === "blue";
  const sp = baseSp.clone();
  sp.x += (Math.random() - 0.5) * (opts.jitter ?? 6);
  sp.z += (Math.random() - 0.5) * (opts.jitter ?? 6);
  sp.y = 0;
  world.resolvePosition(sp, 0.45);

  const hpBase = opts.hp ?? 70;
  const spdBase = opts.speed ?? 3.55;
  const dmgBase = opts.damage;

  const e = new Enemy(scene, world, sp, {
    team,
    archetype: opts.archetype || "assaulter",
    label: opts.label,
    isBoss: opts.isBoss,
    armorHp: opts.armorHp,
    hp: Math.round(hpBase * (isBlue ? diff.hpMul : 1)),
    speed: spdBase * (isBlue ? diff.speedMul : 1),
    damage: dmgBase != null ? Math.max(3, Math.round(dmgBase * (isBlue ? diff.dmgMul : 1))) : undefined,
    reactRange: opts.reactRange ?? 60,
    fireRange: opts.fireRange ?? 46,
    holdZone: opts.holdZone || null,
    weaponId: opts.weaponId || (team === "red" ? pickAllyStartWeapon() : undefined),
    onThrowGrenade: opts.onThrowGrenade || ctx.onBossThrowGrenade || null,
  });
  ctx.enemies.push(e);
  return e;
}

function spawnLootField(ctx, kinds, spread, bias = {}) {
  const { scene, world } = ctx;
  const center = bias.center || new THREE.Vector3(0, 0, 0);
  const radius = bias.radius ?? spread * 0.45;
  for (let i = 0; i < kinds.length; i++) {
    let p;
    if (bias.preferInside !== false && Math.random() < 0.78) {
      const ang = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * Math.max(6, radius * 0.85);
      p = new THREE.Vector3(center.x + Math.cos(ang) * r, 0, center.z + Math.sin(ang) * r);
    } else {
      p = new THREE.Vector3(
        center.x + (Math.random() - 0.5) * spread,
        0,
        center.z + (Math.random() - 0.5) * spread
      );
    }
    world.resolvePosition(p, 0.6);
    ctx.loot.push(new LootCrate(scene, p, kinds[i]));
  }
}

function applyLoot(ctx, kind, hud, sfx) {
  sfx.pickup();
  if (kind === "ammo") {
    const filled = distributeAmmo(ctx.arsenal);
    const gAdd = ctx.player.addGrenade?.(1) || 0;
    const gNote = gAdd > 0 ? ` · 手雷 +${gAdd}` : "";
    if (!filled.length && !gAdd) {
      hud.toast("弹药与手雷已满");
    } else if (filled.length === 1) {
      hud.toast(`弹药 → ${filled[0].name} +${filled[0].gained}${gNote}`);
    } else if (filled.length > 1) {
      hud.toast(`弹药补给：${filled.map((f) => f.name).join("、")}${gNote}`);
    } else {
      hud.toast(`战术手雷 +${gAdd}`);
    }
    hud.setArsenal?.(ctx.arsenal);
    return;
  }
  if (kind === "health") {
    const result = ctx.player.takeMedkit?.(45);
    if (result === "stored") {
      hud.toast(`收纳急救包 ×${ctx.player.medkits}（按 F 使用）`);
    } else {
      hud.toast("使用急救包 +45 生命");
    }
    return;
  }
  if (kind === "armor") {
    const gained = ctx.player.addArmor?.(35) ?? 0;
    hud.toast(gained > 0 ? `装备战术防弹插板 +${gained} 护甲` : "护甲已满");
    return;
  }
  if (kind === "grenade") {
    const gained = ctx.player.addGrenade?.(2) ?? 0;
    hud.toast(gained > 0 ? `补充破片手雷 +${gained}（按 G 投掷）` : "破片手雷已满");
    return;
  }
  if (isWeaponLoot(kind)) {
    const arsenal = ctx.arsenal || ctx._game?.arsenal;
    const result = pickupWeapon(arsenal, kind);
    if (!result) return;
    if (result.status === "ammo") {
      hud.toast(`补充 ${result.name} 备弹`);
    } else {
      hud.toast(`入库 ${result.name} · 按 ${result.slot} 切换`);
    }
    hud.setArsenal?.(arsenal);
  }
}

function playerYaw(player) {
  return player?.controls?.getObject?.()?.rotation?.y ?? 0;
}

const STREAK_REWARDS = [
  { at: 3, id: "uav", label: "连杀×3 · 无人机侦察（雷达与视野高亮敌军 14 秒）" },
  { at: 5, id: "care", label: "连杀×5 · 战术空投箱已投送至附近" },
  { at: 7, id: "strike", label: "连杀×7 · 迫击炮区域压制！" },
];

function flashUav(ctx, seconds = 14) {
  const until = performance.now() + seconds * 1000;
  ctx._uavUntil = until;
  for (const e of ctx.enemies) {
    if (!e.alive || e.team !== "blue") continue;
    e.setUavMarked?.(until);
  }
}

function dropCarePackage(ctx, near) {
  const dropCenter = near.clone();
  dropCenter.x += (Math.random() - 0.5) * 3;
  dropCenter.z += 3.5;
  dropCenter.y = 0;
  ctx.world.resolvePosition(dropCenter, 0.8);
  ctx.fx?.spawnAirdropBeacon?.(dropCenter);

  const kinds = [
    "armor",
    "grenade",
    "health",
    Math.random() < 0.45 ? "sniper" : Math.random() < 0.5 ? "m4" : "shotgun",
  ];
  for (let i = 0; i < kinds.length; i++) {
    const p = dropCenter.clone();
    p.x += (i - 1.5) * 1.35;
    p.z += (Math.random() - 0.5) * 1.2;
    p.y = 0;
    ctx.world.resolvePosition(p, 0.6);
    ctx.loot.push(new LootCrate(ctx.scene, p, kinds[i]));
  }
}

function tacticalStrike(ctx, origin, radius = 34, dmg = 55) {
  let hit = 0;
  let blasts = 0;
  for (const e of ctx.enemies) {
    if (!e.alive || e.team !== "blue") continue;
    const d = Math.hypot(e.position.x - origin.x, e.position.z - origin.z);
    if (d <= radius) {
      if (blasts < 3) {
        ctx.fx?.spawnExplosion?.(e.position, { radius: 6.5, playerPos: ctx.player.position });
        blasts += 1;
      }
      e.damageBy(dmg, { hitZone: "body", armorPen: 0.9, from: origin });
      hit += 1;
    }
  }
  if (blasts > 0) ctx.sfx?.explosion?.(10);
  return hit;
}

/** 据点战 5 波阶梯式兵种编成 */
const ASSAULT_WAVES = [
  {
    title: "先锋侦察分队",
    roster: ["assaulter", "assaulter", "assaulter", "assaulter", "breacher"],
  },
  {
    title: "近战破门突击组",
    roster: ["assaulter", "assaulter", "breacher", "breacher", "assaulter"],
  },
  {
    title: "高地狙杀与侧翼掩护",
    roster: ["assaulter", "breacher", "marksman", "marksman", "assaulter"],
  },
  {
    title: "重甲攻坚小队",
    roster: ["heavy", "assaulter", "breacher", "marksman", "assaulter"],
  },
  {
    title: "★ 蓝方战地指挥官与亲卫队",
    roster: ["commander", "heavy", "marksman", "breacher", "assaulter"],
    bossWave: true,
  },
];

export function createAssaultMode(ctx) {
  const { world, player, hud, sfx } = ctx;
  const diff = getDiff(ctx);
  world.setZoneVisible?.(true);

  let wave = 1;
  let kills = 0;
  let streak = 0;
  let bestStreak = 0;
  let capture = 0;
  const captureNeed = 100;
  let spawnTimer = 0;
  let allyTimer = 0;
  let enemiesAlive = 0;
  let leaveZoneTimer = 0;
  let lives = diff.lives;
  let respawnTimer = 0;
  let respawning = false;
  let bossDefeatedBonusGiven = false;
  const claimedStreaks = new Set();
  const maxWave = ASSAULT_WAVES.length;
  const allyCount = 4;

  ctx.arsenal = createArsenal("rifle");
  player.grantSpawnProtect?.(4.5);
  player.medkits = 1;
  player.armor = 35;
  player.grenades = 2;
  hud.setKills?.(0);
  hud.setStreak?.(0);
  hud.setLives?.(lives);
  hud.setArsenal?.(ctx.arsenal);
  hud.clearKillFeed?.();

  hud.setMode("据点清剿 · 红方");
  hud.setMap?.(world.map, diff.label);
  hud.toast(
    `【${world.map?.name || "战区"} · ${diff.label}】5 波攻防 + 终波指挥官 Boss · 占领中央据点获胜`
  );
  hud.setCapture?.(0, "");
  player.getObject().position.set(0, player.eyeHeight, 26);

  spawnLootField(
    ctx,
    makeLootKinds(11, { maxSniper: 1 }),
    world.size * 0.52,
    { center: world.zoneCenter, radius: world.zoneRadius + 15, preferInside: true }
  );

  function spawnAllies() {
    const alive = ctx.enemies.filter((e) => e.alive && e.team === "red").length;
    const need = allyCount - alive;
    for (let i = 0; i < need; i++) {
      const ang = ((alive + i) / allyCount) * Math.PI * 2 + Math.PI / allyCount;
      const sp = player.position.clone();
      const ring = 9 + (i % 3) * 2.2;
      sp.x += Math.cos(ang) * ring;
      sp.z += Math.sin(ang) * ring;
      spawnUnit(ctx, "red", sp, {
        archetype: i === 1 ? "breacher" : "assaulter",
        hp: 98,
        speed: 4.15,
        damage: 10,
        jitter: 1.6,
        reactRange: 68,
        fireRange: 52,
        holdZone: null,
      });
    }
  }

  function spawnWave() {
    pruneGone(ctx.enemies);
    spawnAllies();
    const spec = ASSAULT_WAVES[Math.min(wave - 1, ASSAULT_WAVES.length - 1)];
    const roster = spec.roster;
    for (let i = 0; i < roster.length; i++) {
      const archId = roster[i];
      const sp = world.spawnPoints[(i * 3 + wave) % world.spawnPoints.length].clone();
      if (sp.distanceTo(player.position) < 26) {
        sp.x = -sp.x;
        sp.z = -sp.z;
      }
      if (sp.distanceTo(player.position) < 22) {
        sp.x += sp.x >= 0 ? 18 : -18;
        sp.z += sp.z >= 0 ? 18 : -18;
      }
      spawnUnit(ctx, "blue", sp, {
        archetype: archId,
        isBoss: archId === "commander",
        hp: 62 + wave * 11,
        speed: 3.65 + wave * 0.16,
        damage: 6 + Math.floor(wave * 1.0),
        reactRange: archId === "marksman" ? 78 : 65,
        fireRange: archId === "marksman" ? 76 : 50,
        jitter: 4,
      });
    }

    if (spec.bossWave) {
      sfx.bossAlert?.();
      hud.setPhaseBanner?.(`⚠ 终波决战：${spec.title} 突入战场！`, true);
      hud.pushKillFeed?.(`⚠ 警告：蓝方战地指挥官登场！`);
    } else {
      hud.setPhaseBanner?.(`第 ${wave}/${maxWave} 波 · ${spec.title}（${roster.length} 人）`, false);
      hud.pushKillFeed?.(`—— 波次 ${wave}/${maxWave}：${spec.title} ——`);
    }
  }

  function grantStreakReward(reward) {
    if (claimedStreaks.has(reward.id)) return;
    claimedStreaks.add(reward.id);
    hud.toast(reward.label);
    hud.pushKillFeed?.(reward.label);
    if (reward.id === "uav") flashUav(ctx, 14);
    if (reward.id === "care") dropCarePackage(ctx, player.position.clone());
    if (reward.id === "strike") {
      const n = tacticalStrike(ctx, player.position.clone(), 34, 55);
      hud.toast(n > 0 ? `迫击炮压制命中 ${n} 名蓝方` : "区域压制已覆盖周边街区");
    }
  }

  spawnAllies();
  spawnWave();

  return {
    id: "assault",
    getRadarState() {
      return {
        zoneCenter: world.zoneCenter,
        zoneRadius: world.zoneRadius,
        uavActive: !!(ctx._uavUntil && performance.now() < ctx._uavUntil),
      };
    },
    update(dt) {
      if (ctx._uavUntil && performance.now() > ctx._uavUntil) {
        for (const e of ctx.enemies) e.clearUavMark?.();
        ctx._uavUntil = 0;
      }

      for (const crate of ctx.loot) {
        crate.update(dt);
        if (player.alive) {
          const kind = crate.tryPickup(player.position);
          if (kind) applyLoot(ctx, kind, hud, sfx);
        }
      }

      if (!player.alive) {
        if (!respawning) {
          lives -= 1;
          streak = 0;
          claimedStreaks.clear();
          hud.setStreak?.(0);
          hud.setLives?.(Math.max(0, lives));
          hud.pushKillFeed?.(lives > 0 ? `你被击倒 · 剩余 ${lives} 残机` : "你被击倒 · 行动失败");
          if (lives <= 0) {
            return {
              done: true,
              win: false,
              kills,
              bestStreak,
              wave,
              detail: `行动失败 · 击杀 ${kills} · 最高连杀 ${bestStreak} · 占领 ${((capture / captureNeed) * 100).toFixed(0)}%`,
            };
          }
          respawning = true;
          respawnTimer = 3.8;
          hud.toast(`${respawnTimer.toFixed(0)} 秒后重新部署`);
        } else {
          respawnTimer -= dt;
          hud.setObjective(`重部署倒计时 ${Math.max(0, respawnTimer).toFixed(1)}s · 残机 ${lives}`);
          if (respawnTimer <= 0) {
            const sp = world.spawnPoints[Math.floor(Math.random() * world.spawnPoints.length)];
            let x = sp.x;
            let z = sp.z + 8;
            if (Math.hypot(x, z - 26) < 8) z = 26;
            player.respawnAt(x, z, 4.5);
            world.resolvePosition(player.position, 0.45);
            player.getObject().position.y = player.eyeHeight;
            respawning = false;
            hud.toast("已重部署 · 护甲与手雷已补齐");
            hud.pushKillFeed?.("你已重返战场");
          }
        }
        return { done: false };
      }

      const inZone =
        Math.hypot(player.position.x - world.zoneCenter.x, player.position.z - world.zoneCenter.z) <=
        world.zoneRadius;

      const bluesInZone = ctx.enemies.filter((e) => {
        if (!e.alive || e.team !== "blue") return false;
        return (
          Math.hypot(e.position.x - world.zoneCenter.x, e.position.z - world.zoneCenter.z) <=
          world.zoneRadius + 1.2
        );
      }).length;

      const redsInZone = ctx.enemies.filter((e) => {
        if (!e.alive || e.team !== "red") return false;
        return (
          Math.hypot(e.position.x - world.zoneCenter.x, e.position.z - world.zoneCenter.z) <=
          world.zoneRadius + 1.2
        );
      }).length;

      const friendsInZone = redsInZone + (inZone ? 1 : 0);
      let capNote = "";
      if (friendsInZone > 0) {
        leaveZoneTimer = 0;
        if (bluesInZone > 0) {
          const net = friendsInZone - bluesInZone;
          const rate = net > 0 ? 5.5 + Math.min(6, net) * 1.25 : 2.2;
          capture = Math.min(captureNeed, capture + dt * rate);
          capNote = "争夺中";
        } else {
          capture = Math.min(captureNeed, capture + dt * (11 + Math.min(6, friendsInZone) * 1.15));
          capNote = "占领中";
        }
      } else {
        leaveZoneTimer += dt;
        if (leaveZoneTimer > 1.6) capture = Math.max(0, capture - dt * 1.15);
      }

      enemiesAlive = ctx.enemies.filter((e) => e.alive && e.team === "blue").length;
      const alliesAlive = ctx.enemies.filter((e) => e.alive && e.team === "red").length;
      if (enemiesAlive === 0) {
        spawnTimer += dt;
        if (spawnTimer > 2.0 && wave < maxWave) {
          wave += 1;
          spawnTimer = 0;
          capture = Math.min(captureNeed, capture + 7);
          spawnWave();
        } else if (spawnTimer > 2.0 && wave >= maxWave) {
          capture = Math.min(captureNeed, capture + dt * 6);
        }
      }
      if (alliesAlive < allyCount) {
        allyTimer += dt;
        if (allyTimer > 8) {
          allyTimer = 0;
          spawnAllies();
        }
      } else allyTimer = 0;

      const capPct = Math.min(100, (capture / captureNeed) * 100);
      world.updateZoneVisual?.(capPct, capNote === "争夺中", friendsInZone > 0, dt);
      hud.setCapture?.(capPct, capNote || (friendsInZone > 0 ? "战术区" : ""));
      hud.setZoneHint?.({
        dx: world.zoneCenter.x - player.position.x,
        dz: world.zoneCenter.z - player.position.z,
        dist: Math.hypot(
          world.zoneCenter.x - player.position.x,
          world.zoneCenter.z - player.position.z
        ),
        outside: !inZone,
        yaw: playerYaw(player),
        label: inZone ? capNote || "据点内" : friendsInZone > 0 ? "友军占领中" : "前往中央据点",
      });

      hud.setObjective(
        `波次 ${wave}/${maxWave} · 敌 ${enemiesAlive} · 友 ${alliesAlive + 1}`
      );
      hud.setKills?.(kills);
      hud.setStreak?.(streak);
      hud.setLives?.(lives);

      if (capture >= captureNeed) {
        return {
          done: true,
          win: true,
          kills,
          bestStreak,
          wave,
          detail: `成功肃清并占领据点 · 击杀 ${kills} · 最高连杀 ${bestStreak} · 难度 ${diff.label}`,
        };
      }
      return { done: false };
    },
    onKill(victim) {
      kills += 1;
      streak += 1;
      bestStreak = Math.max(bestStreak, streak);
      hud.setKills?.(kills);
      hud.setStreak?.(streak);

      if (victim?.isBoss && !bossDefeatedBonusGiven) {
        bossDefeatedBonusGiven = true;
        capture = Math.min(captureNeed, capture + 18);
        dropCarePackage(ctx, victim.position.clone());
        hud.setPhaseBanner?.("★ 蓝方战地指挥官已被击破！占领进度 +18%", false);
        hud.pushKillFeed?.("★ 斩首成功：击破蓝方战地指挥官！");
      } else {
        const tag = victim?.archetypeLabel || "蓝方";
        hud.pushKillFeed?.(`击破 ${tag} · 连杀 ${streak}`);
      }

      for (const reward of STREAK_REWARDS) {
        if (streak >= reward.at) grantStreakReward(reward);
      }
    },
    dispose() {
      for (const c of ctx.loot) c.dispose?.();
      ctx.loot.length = 0;
      hud.setStreak?.(0);
      hud.setBoss?.(null);
      hud.clearKillFeed?.();
    },
  };
}

export function createRoyaleMode(ctx) {
  const { scene, world, player, hud, sfx } = ctx;
  const diff = getDiff(ctx);
  world.setZoneVisible?.(false);

  let kills = 0;
  let streak = 0;
  let bestStreak = 0;
  const claimedStreaks = new Set();
  const zone = createSafeZoneVisual(scene);
  let radius = 82;
  let targetRadius = 82;
  const center = new THREE.Vector3(
    (Math.random() - 0.5) * 18,
    0,
    (Math.random() - 0.5) * 18
  );
  const nextCenter = center.clone();
  let nextRadius = 54;
  zone.setCenter(center.x, center.z);
  zone.setRadius(radius);
  zone.clearNextZone?.();

  let phase = 0;
  let phaseTimer = 0;
  let warned = false;
  let airdropsDone = 0;
  let guardSpawned = false;
  const phases = [
    { wait: 40, r: 54, dmg: 7, warn: 12 },
    { wait: 35, r: 34, dmg: 11, warn: 10 },
    { wait: 30, r: 17, dmg: 16, warn: 9 },
    { wait: 26, r: 7, dmg: 24, warn: 8 },
  ];

  ctx.arsenal = createArsenal("rifle");
  player.grantSpawnProtect?.(5);
  player.medkits = 1;
  player.armor = 30;
  player.grenades = 2;
  hud.setKills?.(0);
  hud.setStreak?.(0);
  hud.setLives?.(null);
  hud.setArsenal?.(ctx.arsenal);
  hud.setCapture?.(0, "");
  hud.clearKillFeed?.();

  hud.setMode("迷你大逃杀 · 红方");
  hud.setMap?.(world.map, diff.label);
  hud.toast(
    `【${world.map?.name || "战区"} · ${diff.label}】关注雷达白圈与橙烟空投 · 淘汰全部蓝方吃鸡`
  );

  const start = world.spawnPoints[Math.floor(Math.random() * world.spawnPoints.length)].clone();
  player.getObject().position.set(start.x, player.eyeHeight, start.z);

  const allyCount = 4;
  for (let i = 0; i < allyCount; i++) {
    const ang = (i / allyCount) * Math.PI * 2;
    const sp = start.clone();
    const ring = 8.5 + (i % 3) * 2;
    sp.x += Math.cos(ang) * ring;
    sp.z += Math.sin(ang) * ring;
    spawnUnit(ctx, "red", sp, {
      archetype: i === 2 ? "breacher" : "assaulter",
      hp: 100,
      speed: 4.2,
      damage: 10,
      reactRange: 68,
      fireRange: 52,
      jitter: 1.5,
    });
  }

  const botRoster = [
    "assaulter",
    "breacher",
    "marksman",
    "assaulter",
    "heavy",
    "breacher",
    "assaulter",
  ];
  for (let i = 0; i < botRoster.length; i++) {
    const sp = world.spawnPoints[(i * 2 + 2) % world.spawnPoints.length].clone();
    if (sp.distanceTo(start) < 28) {
      sp.x = -sp.x;
      sp.z = -sp.z;
    }
    if (sp.distanceTo(start) < 24) {
      sp.x += 28;
      sp.z -= 22;
    }
    const archId = botRoster[i];
    spawnUnit(ctx, "blue", sp, {
      archetype: archId,
      hp: 78,
      speed: 3.85,
      damage: 7,
      reactRange: archId === "marksman" ? 78 : 64,
      fireRange: archId === "marksman" ? 76 : 50,
      jitter: 7,
    });
  }

  const kinds = makeLootKinds(16, { maxSniper: 1 });
  spawnLootField(ctx, kinds, world.size - 24, {
    center,
    radius,
    preferInside: true,
  });

  function planNextZone(r) {
    nextRadius = r;
    const pull = Math.min(14, Math.max(4, (radius - r) * 0.35));
    nextCenter.set(
      center.x + (Math.random() - 0.5) * pull,
      0,
      center.z + (Math.random() - 0.5) * pull
    );
    const d = Math.hypot(nextCenter.x - center.x, nextCenter.z - center.z);
    const maxOff = Math.max(2, radius - nextRadius - 2);
    if (d > maxOff) {
      nextCenter.x = center.x + ((nextCenter.x - center.x) / d) * maxOff;
      nextCenter.z = center.z + ((nextCenter.z - center.z) / d) * maxOff;
    }
    zone.setNextZone?.(nextCenter.x, nextCenter.z, nextRadius);
  }

  function spawnAirdrop() {
    airdropsDone += 1;
    const dropAt = nextCenter.clone();
    dropAt.x += (Math.random() - 0.5) * Math.min(10, nextRadius * 0.4);
    dropAt.z += (Math.random() - 0.5) * Math.min(10, nextRadius * 0.4);
    world.resolvePosition(dropAt, 1.0);

    // 降落伞 + 橘色空投烟柱
    ctx.fx?.spawnAirdropBeacon?.(dropAt);

    const airdropKinds = ["armor", "grenade", "health", "m4", "sniper"];
    spawnLootField(ctx, airdropKinds, 7, {
      center: dropAt,
      radius: 4.5,
      preferInside: true,
    });

    // 第一波空投伴随蓝方空投重装指挥官守卫（提高中盘博弈张力）
    const aliveBlue = ctx.enemies.filter((e) => e.alive && e.team === "blue").length;
    if (!guardSpawned && aliveBlue > 0) {
      guardSpawned = true;
      const guardPos = dropAt.clone();
      guardPos.x += 5;
      guardPos.z += 4;
      spawnUnit(ctx, "blue", guardPos, {
        archetype: "commander",
        label: "★ 空投守卫指挥官",
        isBoss: true,
        hp: 82,
        speed: 3.7,
        damage: 9,
        holdZone: dropAt.clone(),
        jitter: 2,
      });
      sfx.bossAlert?.();
      hud.setPhaseBanner?.(`⚠ 空投 #${airdropsDone} 降临 · 蓝方重装指挥官正在接管空投区！`, true);
      hud.pushKillFeed?.(`⚠ 空投守卫指挥官已空降至橙烟信标处`);
    } else {
      hud.toast(`空投 #${airdropsDone} 降落 · 抬头寻找橙色信号烟柱`);
      hud.pushKillFeed?.(`空投 #${airdropsDone} 落地 · 含 AWM / 护甲 / 手雷`);
      hud.setPhaseBanner?.(`空投 #${airdropsDone} 已降落 · 橙烟标示方位`, true);
    }
  }

  if (phases[0]) planNextZone(phases[0].r);

  return {
    id: "royale",
    zone,
    getRadarState() {
      return {
        safeCenter: center,
        safeRadius: radius,
        nextCenter: warned ? nextCenter : null,
        nextRadius: warned ? nextRadius : null,
        uavActive: !!(ctx._uavUntil && performance.now() < ctx._uavUntil),
      };
    },
    update(dt) {
      if (ctx._uavUntil && performance.now() > ctx._uavUntil) {
        for (const e of ctx.enemies) e.clearUavMark?.();
        ctx._uavUntil = 0;
      }

      const cur = phases[phase] || phases[phases.length - 1];
      phaseTimer += dt;

      if (phase < phases.length && !warned && phaseTimer >= cur.wait - cur.warn) {
        warned = true;
        planNextZone(cur.r);
        hud.toast(`缩圈预警 ${cur.warn}s · 白圈为下一安全区`);
        hud.setPhaseBanner?.(`缩圈倒计时 ${cur.warn}s · 前往雷达白圈`, true);
        hud.pushKillFeed?.(`缩圈预警 · 目标半径 ${cur.r}m`);
      }

      if (phase < phases.length && phaseTimer >= cur.wait) {
        targetRadius = cur.r;
        center.copy(nextCenter);
        zone.setCenter(center.x, center.z);
        zone.clearNextZone?.();
        phase += 1;
        phaseTimer = 0;
        warned = false;
        hud.toast(`安全区收缩中 → ${targetRadius.toFixed(0)}m`);
        hud.setPhaseBanner?.(`第 ${phase} 圈收缩`, false);
        if (airdropsDone < 3) spawnAirdrop();
      }

      const shrinkSpeed = phase >= 3 ? 0.28 : 0.16;
      radius = THREE.MathUtils.lerp(radius, targetRadius, dt * shrinkSpeed);
      zone.setRadius(radius);

      const zoneDmg = (phases[Math.max(0, phase - 1)] || phases[0]).dmg;
      const dist = Math.hypot(player.position.x - center.x, player.position.z - center.z);
      const outside = dist > radius;
      if (outside && player.alive) {
        player.damage(zoneDmg * dt, center);
        hud.flashDamage(center, playerYaw(player), player.position);
      }

      hud.setZoneHint?.({
        dx: (warned ? nextCenter.x : center.x) - player.position.x,
        dz: (warned ? nextCenter.z : center.z) - player.position.z,
        dist: Math.hypot(
          (warned ? nextCenter.x : center.x) - player.position.x,
          (warned ? nextCenter.z : center.z) - player.position.z
        ),
        outside,
        radius,
        yaw: playerYaw(player),
        label: warned ? "前往下一白圈" : outside ? "危险 · 速回安全区" : "安全区内",
      });

      for (const e of ctx.enemies) {
        if (!e.alive) continue;
        const ed = Math.hypot(e.position.x - center.x, e.position.z - center.z);
        if (ed > radius) {
          e.damageBy((zoneDmg + 2) * dt);
          e.holdZone = (warned ? nextCenter : center).clone();
          e.patrolTarget = e.holdZone.clone();
          e.seekCoverUntil = 0;
          e.state = "patrol";
          e.sprintBoost = Math.max(e.sprintBoost || 1, 1.5);
        }
      }

      for (const crate of ctx.loot) {
        crate.update(dt);
        if (player.alive) {
          const kind = crate.tryPickup(player.position);
          if (kind) applyLoot(ctx, kind, hud, sfx);
        }
      }

      const aliveBlue = ctx.enemies.filter((e) => e.alive && e.team === "blue").length;
      const aliveRed = ctx.enemies.filter((e) => e.alive && e.team === "red").length;
      const phaseLabel = phase >= phases.length ? "终圈决战" : `第 ${phase + 1} 圈`;
      const left = phase < phases.length ? Math.max(0, cur.wait - phaseTimer) : 0;
      hud.setObjective(
        `${phaseLabel} · 区 ${radius.toFixed(0)}m · 敌 ${aliveBlue} · 友 ${aliveRed + (player.alive ? 1 : 0)}${
          warned ? ` · 缩圈 ${left.toFixed(0)}s` : left > 0 ? ` · ${left.toFixed(0)}s` : ""
        }`
      );
      hud.setKills?.(kills);
      hud.setStreak?.(streak);

      if (!player.alive) {
        return {
          done: true,
          win: false,
          kills,
          bestStreak,
          detail: `被淘汰 · 击杀 ${kills} · 最高连杀 ${bestStreak} · 存活至 ${phaseLabel}`,
        };
      }
      if (aliveBlue === 0) {
        return {
          done: true,
          win: true,
          kills,
          bestStreak,
          detail: `大吉大利，成功吃鸡！击杀 ${kills} · 最高连杀 ${bestStreak} · 难度 ${diff.label}`,
        };
      }
      return { done: false };
    },
    onKill(victim) {
      kills += 1;
      streak += 1;
      bestStreak = Math.max(bestStreak, streak);
      hud.setKills?.(kills);
      hud.setStreak?.(streak);
      const tag = victim?.archetypeLabel || "蓝方";
      hud.pushKillFeed?.(`淘汰 ${tag} · 击杀 ${kills}`);
      for (const reward of STREAK_REWARDS.slice(0, 2)) {
        if (streak >= reward.at && !claimedStreaks.has(reward.id)) {
          claimedStreaks.add(reward.id);
          hud.toast(reward.label);
          hud.pushKillFeed?.(reward.label);
          if (reward.id === "uav") flashUav(ctx, 14);
          if (reward.id === "care") dropCarePackage(ctx, player.position.clone());
        }
      }
    },
    dispose() {
      zone.dispose?.();
      for (const c of ctx.loot) c.dispose?.();
      ctx.loot.length = 0;
      hud.setStreak?.(0);
      hud.setBoss?.(null);
      hud.setPhaseBanner?.("", false);
      hud.clearKillFeed?.();
    },
  };
}
