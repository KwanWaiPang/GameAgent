export function createHud() {
  const els = {
    root: document.getElementById("hud"),
    modeLabel: document.getElementById("modeLabel"),
    objective: document.getElementById("objective"),
    hpBar: document.getElementById("hpBar"),
    hpText: document.getElementById("hpText"),
    armorBar: document.getElementById("armorBar"),
    armorText: document.getElementById("armorText"),
    ammoText: document.getElementById("ammoText"),
    weaponName: document.getElementById("weaponName"),
    weaponRole: document.getElementById("weaponRole"),
    scoreText: document.getElementById("scoreText"),
    combatSubText: document.getElementById("combatSubText"),
    toast: document.getElementById("toast"),
    crosshair: document.getElementById("crosshair"),
    sniperScope: document.getElementById("sniperScope"),
    hitMarker: document.getElementById("hitMarker"),
    damageVignette: document.getElementById("damageVignette"),
    zoneHint: document.getElementById("zoneHint"),
    zoneArrow: document.getElementById("zoneArrow"),
    zoneHintText: document.getElementById("zoneHintText"),
    reloadTrack: document.getElementById("reloadTrack"),
    reloadBar: document.getElementById("reloadBar"),
    medkitText: document.getElementById("medkitText"),
    grenadeText: document.getElementById("grenadeText"),
    helpText: document.getElementById("helpText"),
    hitDir: document.getElementById("hitDir"),
    weaponStrip: document.getElementById("weaponStrip"),
    captureHud: document.getElementById("captureHud"),
    captureBar: document.getElementById("captureBar"),
    capturePct: document.getElementById("capturePct"),
    captureLabel: document.getElementById("captureLabel"),
    bossHud: document.getElementById("bossHud"),
    bossName: document.getElementById("bossName"),
    bossHpText: document.getElementById("bossHpText"),
    bossArmorTrack: document.getElementById("bossArmorTrack"),
    bossArmorBar: document.getElementById("bossArmorBar"),
    bossHpBar: document.getElementById("bossHpBar"),
    radarWrap: document.getElementById("radarWrap"),
    radarCanvas: document.getElementById("radarCanvas"),
    radarCaption: document.getElementById("radarCaption"),
    killFeed: document.getElementById("killFeed"),
    streakChip: document.getElementById("streakChip"),
    livesChip: document.getElementById("livesChip"),
    phaseBanner: document.getElementById("phaseBanner"),
    mapChip: document.getElementById("mapChip"),
    killFlash: document.getElementById("killFlash"),
    killConfirm: document.getElementById("killConfirm"),
  };

  const radarCtx = els.radarCanvas ? els.radarCanvas.getContext("2d") : null;

  let toastTimer = 0;
  let hitTimer = 0;
  let killTimer = 0;
  let dmgTimer = 0;
  let fireClear = 0;
  let hitDirTimer = 0;
  let phaseBannerTimer = 0;
  let arsenalRef = null;
  let stripSig = "";
  const feedLines = [];

  const SLOT_NAMES = {
    pistol: "手枪",
    rifle: "AK",
    m4: "M4",
    shotgun: "霰弹",
    sniper: "AWM",
  };
  const SLOT_IDS = ["pistol", "rifle", "m4", "shotgun", "sniper"];

  const MULTIKILL_LABELS = {
    2: "双杀 DOUBLE KILL",
    3: "三杀 TRIPLE KILL",
    4: "四杀 QUAD KILL",
    5: "五杀战神 RAMPAGE",
  };

  const api = {
    show() {
      els.root.classList.remove("hidden");
      els.root.setAttribute("aria-hidden", "false");
    },
    hide() {
      els.root.classList.add("hidden");
      els.root.setAttribute("aria-hidden", "true");
      els.zoneHint?.classList.add("hidden");
      els.hitDir?.classList.add("hidden");
      els.reloadTrack?.classList.add("hidden");
      els.captureHud?.classList.add("hidden");
      els.bossHud?.classList.add("hidden");
      els.sniperScope?.classList.add("hidden");
      els.crosshair?.classList.remove("hidden");
      els.killFeed?.classList.add("hidden");
      els.streakChip?.classList.add("hidden");
      els.livesChip?.classList.add("hidden");
      els.phaseBanner?.classList.add("hidden");
      els.mapChip?.classList.add("hidden");
      els.killFlash?.classList.remove("on", "headshot");
      els.killConfirm?.classList.remove("show", "headshot", "multikill");
    },
    setMode(text) {
      els.modeLabel.textContent = text;
    },
    setMap(map, diffLabel = "") {
      if (!els.mapChip) return;
      if (!map?.name) {
        els.mapChip.classList.add("hidden");
        els.mapChip.textContent = "";
        return;
      }
      els.mapChip.classList.remove("hidden");
      els.mapChip.textContent = diffLabel ? `${map.name} · ${diffLabel}` : map.name;
      els.mapChip.title = map.blurb || map.name;
    },
    setObjective(text) {
      els.objective.textContent = text;
    },
    setScore(text) {
      els.scoreText.textContent = text;
    },
    setKills(n) {
      const v = Math.max(0, n | 0);
      els.scoreText.textContent = String(v);
      els.scoreText.dataset.kills = String(v);
    },
    setStreak(n) {
      if (!els.streakChip) return;
      const v = Math.max(0, n | 0);
      if (v <= 0) {
        els.streakChip.classList.add("hidden");
        els.streakChip.textContent = "";
        return;
      }
      els.streakChip.classList.remove("hidden");
      els.streakChip.textContent = `连杀 ${v}`;
      els.streakChip.classList.toggle("hot", v >= 5);
    },
    setLives(n) {
      if (!els.livesChip) return;
      if (n == null || n < 0) {
        els.livesChip.classList.add("hidden");
        return;
      }
      els.livesChip.classList.remove("hidden");
      els.livesChip.textContent = `残机 ${n}`;
    },
    setScope(scoped) {
      if (!els.sniperScope) return;
      els.sniperScope.classList.toggle("hidden", !scoped);
      els.crosshair?.classList.toggle("hidden", !!scoped);
      els.root?.classList.toggle("is-scoped", !!scoped);
    },
    setBoss(boss) {
      if (!els.bossHud) return;
      if (!boss || !boss.alive) {
        els.bossHud.classList.add("hidden");
        return;
      }
      els.bossHud.classList.remove("hidden");
      const hpFrac = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
      const arFrac = boss.maxArmorHp > 0 ? Math.max(0, Math.min(1, boss.armorHp / boss.maxArmorHp)) : 0;
      if (els.bossName) els.bossName.textContent = boss.archetypeLabel || "★ 战地指挥官";
      if (els.bossHpText) els.bossHpText.textContent = `${Math.ceil(boss.hp)} HP`;
      if (els.bossHpBar) els.bossHpBar.style.transform = `scaleX(${hpFrac})`;
      if (els.bossArmorTrack) els.bossArmorTrack.classList.toggle("hidden", boss.maxArmorHp <= 0);
      if (els.bossArmorBar) els.bossArmorBar.style.transform = `scaleX(${arFrac})`;
    },
    pushKillFeed(text) {
      if (!els.killFeed || !text) return;
      feedLines.unshift(String(text));
      if (feedLines.length > 5) feedLines.length = 5;
      els.killFeed.innerHTML = feedLines.map((t) => `<div>${t}</div>`).join("");
      els.killFeed.classList.remove("hidden");
    },
    clearKillFeed() {
      feedLines.length = 0;
      if (els.killFeed) {
        els.killFeed.innerHTML = "";
        els.killFeed.classList.add("hidden");
      }
    },
    setPhaseBanner(text, warn = false) {
      if (!els.phaseBanner) return;
      if (!text) {
        els.phaseBanner.classList.add("hidden");
        phaseBannerTimer = 0;
        return;
      }
      els.phaseBanner.textContent = text;
      els.phaseBanner.classList.remove("hidden");
      els.phaseBanner.classList.toggle("warn", !!warn);
      phaseBannerTimer = warn ? 4.6 : 2.9;
    },
    setCapture(pct, note = "") {
      if (!els.captureHud) return;
      const p = Math.max(0, Math.min(100, pct || 0));
      if (p <= 0.05 && !note) {
        els.captureHud.classList.add("hidden");
        return;
      }
      els.captureHud.classList.remove("hidden");
      els.captureHud.classList.toggle("contested", note === "争夺中");
      els.captureHud.classList.toggle("capturing", note === "占领中");
      if (els.captureBar) els.captureBar.style.transform = `scaleX(${p / 100})`;
      if (els.capturePct) els.capturePct.textContent = `${p.toFixed(0)}%`;
      if (els.captureLabel) els.captureLabel.textContent = note || "占领";
    },
    setSpread(spread, aiming = false) {
      if (!els.crosshair) return;
      const gap = Math.max(4, Math.min(28, 4 + spread * 220));
      els.crosshair.style.setProperty("--ch-gap", `${gap.toFixed(1)}px`);
      els.crosshair.classList.toggle("ads", !!aiming);
    },
    setArsenal(arsenal) {
      arsenalRef = arsenal;
      if (!els.weaponStrip || !arsenal) return;
      const ownedIds = SLOT_IDS.filter((id) => arsenal.owned[id]);
      const sig = ownedIds.join(",") + "|" + arsenal.activeId + "|all";
      if (sig !== stripSig) {
        stripSig = sig;
        els.weaponStrip.innerHTML = "";
        for (let i = 0; i < SLOT_IDS.length; i++) {
          const id = SLOT_IDS[i];
          const lo = arsenal.owned[id];
          const btn = document.createElement("div");
          const owned = !!lo;
          btn.className =
            "weapon-slot" +
            (owned ? "" : " empty") +
            (id === arsenal.activeId ? " active" : "");
          btn.dataset.id = id;
          btn.addEventListener("click", (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            window.__FPS_GAME__?.trySelectWeapon?.(id);
          });
          if (owned) {
            btn.innerHTML = `<span class="slot-key">${i + 1}</span><span class="slot-name">${SLOT_NAMES[id]}</span><span class="slot-ammo">${lo.mag}/${lo.reserve}</span>`;
          } else {
            btn.innerHTML = `<span class="slot-key">${i + 1}</span><span class="slot-name">${SLOT_NAMES[id]}</span><span class="slot-ammo">—</span>`;
          }
          els.weaponStrip.appendChild(btn);
        }
      } else {
        for (const node of els.weaponStrip.children) {
          const id = node.dataset.id;
          const lo = arsenal.owned[id];
          node.classList.toggle("empty", !lo);
          node.classList.toggle("active", id === arsenal.activeId);
          const ammo = node.querySelector(".slot-ammo");
          if (ammo) ammo.textContent = lo ? `${lo.mag}/${lo.reserve}` : "—";
        }
      }
    },
    toast(text) {
      els.toast.textContent = text;
      els.toast.classList.add("show");
      toastTimer = 2.6;
    },
    setZoneHint(info) {
      if (!els.zoneHint || !info) {
        els.zoneHint?.classList.add("hidden");
        return;
      }
      els.zoneHint.classList.remove("hidden");
      els.zoneHint.classList.toggle("outside", !!info.outside);
      const worldAng = Math.atan2(info.dx || 0, info.dz || 0);
      const yaw = info.yaw || 0;
      let rel = worldAng - yaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      if (els.zoneArrow) {
        els.zoneArrow.style.transform = `rotate(${(rel * 180) / Math.PI}deg)`;
      }
      const dist = info.dist != null ? info.dist.toFixed(0) : "—";
      const extra =
        info.radius != null
          ? ` · 区 ${info.radius.toFixed(0)}m · 距 ${dist}m`
          : ` · ${dist}m`;
      if (els.zoneHintText) {
        els.zoneHintText.textContent = `${info.label || "指引"}${extra}`;
      }
    },
    /** 2D 战术雷达绘制：街区建筑、据点/毒圈、补给箱、友军、交火敌军与 Boss */
    updateRadar({ player, yaw = 0, world, enemies = [], loot = [], radarState = {} }) {
      if (!radarCtx || !player) return;
      const w = els.radarCanvas.width;
      const h = els.radarCanvas.height;
      const cx = w / 2;
      const cy = h / 2;
      const radiusPx = cx - 4;
      const rangeM = 65;
      const scale = radiusPx / rangeM;
      const cos = Math.cos(yaw);
      const sin = Math.sin(yaw);
      const px = player.position.x;
      const pz = player.position.z;
      const now = performance.now();
      const uav = !!radarState.uavActive;

      els.radarWrap?.classList.toggle("uav-on", uav);
      if (els.radarCaption) {
        els.radarCaption.textContent = uav ? "UAV 侦察连线中" : "战术雷达 65m";
      }

      const toScreen = (wx, wz) => {
        const dx = wx - px;
        const dz = wz - pz;
        return {
          x: cx + (dx * cos - dz * sin) * scale,
          y: cy + (dx * sin + dz * cos) * scale,
        };
      };

      radarCtx.clearRect(0, 0, w, h);
      radarCtx.save();
      radarCtx.beginPath();
      radarCtx.arc(cx, cy, radiusPx, 0, Math.PI * 2);
      radarCtx.clip();

      // 雷达底盘与距离环
      radarCtx.fillStyle = "rgba(10, 18, 12, 0.88)";
      radarCtx.fillRect(0, 0, w, h);

      radarCtx.strokeStyle = "rgba(183, 213, 154, 0.14)";
      radarCtx.lineWidth = 1;
      for (const rFrac of [0.33, 0.66, 0.99]) {
        radarCtx.beginPath();
        radarCtx.arc(cx, cy, radiusPx * rFrac, 0, Math.PI * 2);
        radarCtx.stroke();
      }

      // 视角扇区
      radarCtx.fillStyle = "rgba(183, 213, 154, 0.08)";
      radarCtx.beginPath();
      radarCtx.moveTo(cx, cy);
      radarCtx.arc(cx, cy, radiusPx, -Math.PI * 0.72, -Math.PI * 0.28);
      radarCtx.closePath();
      radarCtx.fill();

      // 地图建筑轮廓（旋转对齐玩家朝向）
      if (world?.radarRects) {
        radarCtx.save();
        radarCtx.translate(cx, cy);
        radarCtx.fillStyle = "rgba(180, 192, 168, 0.18)";
        for (const b of world.radarRects) {
          const dx = b.x - px;
          const dz = b.z - pz;
          if (dx * dx + dz * dz > (rangeM + 18) * (rangeM + 18)) continue;
          const sx = (dx * cos - dz * sin) * scale;
          const sy = (dx * sin + dz * cos) * scale;
          radarCtx.save();
          radarCtx.translate(sx, sy);
          radarCtx.rotate(yaw);
          radarCtx.fillRect((-b.w * scale) / 2, (-b.d * scale) / 2, b.w * scale, b.d * scale);
          radarCtx.restore();
        }
        radarCtx.restore();
      }

      // 据点环（Assault）
      if (radarState.zoneCenter && radarState.zoneRadius) {
        const zp = toScreen(radarState.zoneCenter.x, radarState.zoneCenter.z);
        radarCtx.strokeStyle = "rgba(184, 233, 134, 0.8)";
        radarCtx.lineWidth = 1.6;
        radarCtx.beginPath();
        radarCtx.arc(zp.x, zp.y, radarState.zoneRadius * scale, 0, Math.PI * 2);
        radarCtx.stroke();
      }

      // 大逃杀毒圈与下一白圈（Royale）
      if (radarState.safeCenter && radarState.safeRadius) {
        const sp = toScreen(radarState.safeCenter.x, radarState.safeCenter.z);
        radarCtx.strokeStyle = "rgba(126, 200, 227, 0.85)";
        radarCtx.lineWidth = 1.6;
        radarCtx.beginPath();
        radarCtx.arc(sp.x, sp.y, radarState.safeRadius * scale, 0, Math.PI * 2);
        radarCtx.stroke();
      }
      if (radarState.nextCenter && radarState.nextRadius) {
        const np = toScreen(radarState.nextCenter.x, radarState.nextCenter.z);
        radarCtx.strokeStyle = "rgba(245, 250, 255, 0.85)";
        radarCtx.setLineDash([3, 3]);
        radarCtx.lineWidth = 1.3;
        radarCtx.beginPath();
        radarCtx.arc(np.x, np.y, radarState.nextRadius * scale, 0, Math.PI * 2);
        radarCtx.stroke();
        radarCtx.setLineDash([]);
      }

      // 附近物资点
      for (const c of loot) {
        if (!c.alive || !c.mesh) continue;
        const p = toScreen(c.mesh.position.x, c.mesh.position.z);
        if (Math.hypot(p.x - cx, p.y - cy) > radiusPx - 3) continue;
        radarCtx.fillStyle = c.kind === "sniper" ? "#ce93d8" : "rgba(216, 194, 138, 0.7)";
        radarCtx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
      }

      // 友军与暴露敌军
      for (const e of enemies) {
        if (!e.alive) continue;
        const distM = Math.hypot(e.position.x - px, e.position.z - pz);
        if (distM > rangeM + 4) continue;
        const p = toScreen(e.position.x, e.position.z);
        const clampedDist = Math.hypot(p.x - cx, p.y - cy);
        let bx = p.x;
        let by = p.y;
        if (clampedDist > radiusPx - 4) {
          const k = (radiusPx - 4) / clampedDist;
          bx = cx + (p.x - cx) * k;
          by = cy + (p.y - cy) * k;
        }

        if (e.team === "red") {
          radarCtx.fillStyle = "#ff6e6e";
          radarCtx.beginPath();
          radarCtx.arc(bx, by, 2.8, 0, Math.PI * 2);
          radarCtx.fill();
        } else {
          // 敌方：开火 3 秒内、距离 <18m、Boss 或 UAV 期间显示在雷达上
          const firing = now - (e.lastFiredAt || 0) < 3200;
          const revealed = uav || e.isBoss || firing || distM < 18 || !!e._uavMark;
          if (!revealed) continue;
          radarCtx.fillStyle = e.isBoss ? "#ffd54f" : "#40c4ff";
          radarCtx.beginPath();
          radarCtx.arc(bx, by, e.isBoss ? 4.4 : 3.0, 0, Math.PI * 2);
          radarCtx.fill();
          if (e.isBoss) {
            radarCtx.strokeStyle = "#ff6f00";
            radarCtx.lineWidth = 1.4;
            radarCtx.stroke();
          }
        }
      }

      // 玩家自身箭头（中心朝上）
      radarCtx.fillStyle = "#f4ffe8";
      radarCtx.beginPath();
      radarCtx.moveTo(cx, cy - 5);
      radarCtx.lineTo(cx + 4, cy + 4);
      radarCtx.lineTo(cx, cy + 2);
      radarCtx.lineTo(cx - 4, cy + 4);
      radarCtx.closePath();
      radarCtx.fill();

      radarCtx.restore();
    },
    updatePlayer(player, loadout) {
      const now = performance.now();
      const pct = player.hp / player.maxHp;
      els.hpBar.style.transform = `scaleX(${Math.max(0, pct)})`;
      let hpLabel = `${Math.ceil(player.hp)}`;
      if (player.isSpawnProtected) hpLabel += " 护";
      els.hpText.textContent = hpLabel;

      if (els.armorBar) {
        const arPct = player.armor / Math.max(1, player.maxArmor);
        els.armorBar.style.transform = `scaleX(${Math.max(0, Math.min(1, arPct))})`;
      }
      if (els.armorText) {
        els.armorText.textContent = `${Math.round(player.armor)}`;
      }

      if (els.medkitText) {
        els.medkitText.textContent = `[F] 急救 ×${player.medkits}`;
        els.medkitText.classList.toggle("dim", player.medkits <= 0);
      }
      if (els.grenadeText) {
        els.grenadeText.textContent = `[G] 手雷 ×${player.grenades}`;
        els.grenadeText.classList.toggle("dim", player.grenades <= 0);
      }
      if (els.helpText) {
        const cdLeft = Math.max(0, ((player.helpCdUntil || 0) - now) / 1000);
        if (cdLeft > 0.1) {
          els.helpText.textContent = `[H] 支援 ${cdLeft.toFixed(0)}s`;
          els.helpText.classList.remove("ready");
          els.helpText.classList.add("dim");
        } else {
          els.helpText.textContent = `[H] 支援 就绪`;
          els.helpText.classList.add("ready");
          els.helpText.classList.remove("dim");
        }
      }

      if (els.combatSubText && player.stats) {
        const acc =
          player.stats.shotsFired > 0
            ? `${Math.min(100, Math.round((player.stats.shotsHit / player.stats.shotsFired) * 100))}%`
            : "—";
        els.combatSubText.textContent = `命中 ${acc} · 爆头 ${player.stats.headshots}`;
      }

      if (loadout.reloading) {
        const total = loadout.def.reloadMs || 2500;
        const left = Math.max(0, loadout.reloadEnds - now);
        const done = 1 - left / total;
        els.reloadTrack?.classList.remove("hidden");
        if (els.reloadBar) els.reloadBar.style.transform = `scaleX(${Math.min(1, Math.max(0, done))})`;
        els.ammoText.textContent = `${loadout.mag} / ${loadout.reserve}`;
        els.ammoText.dataset.reload = `换弹 ${(left / 1000).toFixed(1)}s`;
      } else if (loadout.chamberUntil && now < loadout.chamberUntil) {
        const left = Math.max(0, loadout.chamberUntil - now);
        const total = loadout.def.chamberMs || 1250;
        els.reloadTrack?.classList.remove("hidden");
        if (els.reloadBar) {
          els.reloadBar.style.transform = `scaleX(${Math.min(1, Math.max(0, 1 - left / total))})`;
        }
        els.ammoText.textContent = `${loadout.mag} / ${loadout.reserve}`;
        els.ammoText.dataset.reload = `拉栓 ${(left / 1000).toFixed(1)}s`;
      } else {
        els.reloadTrack?.classList.add("hidden");
        if (els.reloadBar) els.reloadBar.style.transform = "scaleX(0)";
        els.ammoText.textContent = `${loadout.mag} / ${loadout.reserve}`;
        delete els.ammoText.dataset.reload;
        if (loadout.mag <= 0 && loadout.reserve > 0) {
          els.ammoText.dataset.reload = "空仓 · 按 R";
        } else if (loadout.mag <= 0) {
          els.ammoText.dataset.reload = "弹药耗尽";
        }
      }
      els.weaponName.textContent = loadout.def.name;
      if (els.weaponRole) els.weaponRole.textContent = loadout.def.role || "当前武器";
      els.root.classList.toggle("reloading", !!loadout.reloading);
      els.root.classList.toggle("empty-mag", loadout.mag <= 0);
      if (arsenalRef) api.setArsenal(arsenalRef);
    },
    flashHit(headshot = false, armored = false) {
      els.hitMarker.classList.toggle("headshot", !!headshot);
      els.hitMarker.classList.toggle("armor", !!(armored && !headshot));
      els.hitMarker.classList.remove("kill");
      els.hitMarker.classList.add("show");
      hitTimer = headshot ? 0.22 : 0.14;
    },
    flashKill(headshot = false, multiKill = 1) {
      els.hitMarker.classList.add("show", "kill");
      els.hitMarker.classList.remove("armor");
      els.hitMarker.classList.toggle("headshot", !!headshot);
      hitTimer = headshot ? 0.4 : 0.3;
      killTimer = multiKill >= 2 ? 0.75 : headshot ? 0.48 : 0.34;
      if (els.killFlash) {
        els.killFlash.classList.toggle("headshot", !!headshot);
        els.killFlash.classList.add("on");
      }
      if (els.killConfirm) {
        const mk = MULTIKILL_LABELS[Math.min(5, multiKill)];
        els.killConfirm.textContent = mk
          ? headshot
            ? `${mk} · 爆头`
            : mk
          : headshot
            ? "爆头击破 HEADSHOT"
            : "目标击破";
        els.killConfirm.classList.toggle("headshot", !!headshot);
        els.killConfirm.classList.toggle("multikill", multiKill >= 2);
        els.killConfirm.classList.add("show");
      }
    },
    flashDamage(fromPos, playerYaw = 0, playerPos = null) {
      els.damageVignette.classList.add("on");
      dmgTimer = 0.28;
      if (els.hitDir && fromPos && playerPos) {
        const dx = fromPos.x - playerPos.x;
        const dz = fromPos.z - playerPos.z;
        let rel = Math.atan2(dx, dz) - playerYaw;
        while (rel > Math.PI) rel -= Math.PI * 2;
        while (rel < -Math.PI) rel += Math.PI * 2;
        els.hitDir.classList.remove("hidden");
        els.hitDir.style.setProperty("--hit-rot", `${(rel * 180) / Math.PI}deg`);
        hitDirTimer = 0.85;
      }
    },
    flashFire() {
      els.crosshair.classList.add("fire");
      fireClear = 0.05;
    },
    tick(dt) {
      if (toastTimer > 0) {
        toastTimer -= dt;
        if (toastTimer <= 0) els.toast.classList.remove("show");
      }
      if (hitTimer > 0) {
        hitTimer -= dt;
        if (hitTimer <= 0) {
          els.hitMarker.classList.remove("show", "headshot", "armor", "kill");
        }
      }
      if (killTimer > 0) {
        killTimer -= dt;
        if (killTimer <= 0) {
          els.killFlash?.classList.remove("on", "headshot");
          els.killConfirm?.classList.remove("show", "headshot", "multikill");
        }
      }
      if (dmgTimer > 0) {
        dmgTimer -= dt;
        if (dmgTimer <= 0) els.damageVignette.classList.remove("on");
      }
      if (hitDirTimer > 0) {
        hitDirTimer -= dt;
        if (hitDirTimer <= 0) els.hitDir?.classList.add("hidden");
      }
      if (fireClear > 0) {
        fireClear -= dt;
        if (fireClear <= 0) els.crosshair.classList.remove("fire");
      }
      if (phaseBannerTimer > 0) {
        phaseBannerTimer -= dt;
        if (phaseBannerTimer <= 0) els.phaseBanner?.classList.add("hidden");
      }
    },
  };

  return api;
}
