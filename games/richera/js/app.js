import { createBoard } from "./board3d.js";
import {
  BAG_LIMIT,
  GODS,
  GROUP_COLOR,
  GROUP_NAME,
  GROUP_ORDER,
  HOSPITAL_INDEX,
  LEVEL_NAME,
  TOOLS,
} from "./data.js";
import {
  aiAction,
  applyChoice,
  buildOn,
  choices,
  commitRoll,
  createGame,
  current,
  describeCell,
  districtProgress,
  drainFx,
  endTurn,
  itemCounts,
  openBuild,
  openSell,
  planRoll,
  promptText,
  toolCells,
  useTool,
  wealthBreakdown,
} from "./engine.js";
import { isMuted, playSfx, setMuted } from "./sfx.js";

const $ = (id) => document.getElementById(id);

const TYPE_BLURB = {
  start: "走到或路过时领取俸禄 $2000，钱庄存款同时结算一成利息。",
  chance: "停留时抽取一张街坊机会牌。",
  fate: "停留时抽取一张吉凶命运牌。",
  shop: "售卖十二种奇巧街市道具，随身行囊最多存放六件。",
  bank: "自由存取银两。每次路过金城门时，钱庄存款结一成利息。",
  lottery: "押注 $500 摇彩，开出 6 点即独得头彩 $2000。",
  park: "入园品茗歇脚，笑纳茶水钱 $300。",
  tax: "缴纳随身现金的一成（至少 $200）。福神附体或护身符可免。",
  hospital: "寻常路过无事；被地雷或定时炸弹所伤则送此留医两回合。",
  temple: "香火显灵，随机迎请财神、穷神、福神或衰神随行。",
  jail: "羁押一回合，下回合亦可交纳保释金立刻脱身。",
  property: "买下后可逐级营造为茅屋、骑楼洋房与百货大厦；集齐同区四处租金提高五成。",
};

const PACE_TIERS = [
  { value: 1, label: "速度: 1×" },
  { value: 2, label: "速度: 2×" },
  { value: 3.2, label: "速度: 3×" },
];

const RANK_TITLES = ["状元 · 首富", "榜眼", "探花", "第四席"];

let state;
let board;
let busy = false;
let paceIdx = 0;
let round = 0;
let local = null;
let shownDie = 0;
let lastFxSeq = 0;
let activeDeedIndex = null;
let scrollTimer = null;
let closingShownForRound = -1;

function pace() {
  return PACE_TIERS[paceIdx].value;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms / pace()));
}

function esc(text) {
  return String(text).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

function humanHere() {
  const player = current(state);
  return !!(player && player.isHuman && !player.auto && !player.bankrupt);
}

function needsHuman() {
  if (state.phase !== "resolve" || !state.pending) return false;
  const payer = state.players[state.pending.payerId];
  return !!(payer && payer.isHuman && !payer.auto);
}

function actorIsAuto() {
  if (state.phase === "resolve" && state.pending) {
    const payer = state.players[state.pending.payerId];
    return !payer || !payer.isHuman || payer.auto;
  }
  const player = current(state);
  return !player.isHuman || player.auto;
}

function readSetup() {
  return {
    humanCount: Number($("humanCount").value),
    aiCount: Number($("aiCount").value),
    cash: Number($("startMoney").value),
    maxDay: Number($("maxDay").value),
    names: [$("playerName").value],
  };
}

function showDie(face) {
  const n = Math.max(1, Math.min(6, face | 0 || 1));
  $("die").dataset.face = String(n);
}

function spawnFloat(cellIndex, text, tone = "gain") {
  const layer = $("fxLayer");
  if (!layer || !board || cellIndex == null) return;
  const pt = board.projectCell(cellIndex, 0.95);
  if (!pt) return;
  const el = document.createElement("div");
  el.className = `float-pop ${tone}`;
  el.textContent = text;
  el.style.left = `${pt.x}px`;
  el.style.top = `${pt.y}px`;
  layer.appendChild(el);
  setTimeout(() => el.remove(), 1500);
}

function showEventScroll(seal, title, text, isBad = false) {
  const box = $("eventScroll");
  if (!box) return;
  if (scrollTimer) clearTimeout(scrollTimer);
  box.classList.toggle("is-bad", isBad);
  $("eventScrollIcon").textContent = seal;
  $("eventScrollTitle").textContent = title;
  $("eventScrollText").textContent = text;
  box.hidden = false;
  scrollTimer = setTimeout(() => {
    box.hidden = true;
  }, Math.max(1800, Math.round(3200 / Math.sqrt(pace()))));
}

function consumeEngineFx() {
  if (!state || !board) return;
  const { list, lastSeq } = drainFx(state, lastFxSeq);
  lastFxSeq = lastSeq;
  for (const fx of list) {
    board.playFx(fx);
    switch (fx.kind) {
      case "salary":
      case "money":
        playSfx("coin");
        if (fx.label) spawnFloat(fx.cell, fx.label, "gain");
        break;
      case "buy":
        playSfx("coin");
        if (fx.label) spawnFloat(fx.cell, `${fx.label} -$${Math.abs(fx.amount || 0)}`, "gold");
        break;
      case "build":
        playSfx("build");
        if (fx.label) spawnFloat(fx.cell, fx.label, "gold");
        break;
      case "demolish":
        playSfx("trap");
        if (fx.label) spawnFloat(fx.cell, fx.label, "loss");
        break;
      case "transfer": {
        playSfx("coin");
        spawnFloat(fx.cell, `${fx.reason} -$${fx.amount}`, "loss");
        const receiver = state.players[fx.toId];
        if (receiver && !receiver.bankrupt) {
          setTimeout(() => spawnFloat(receiver.position, `+$${fx.amount}`, "gain"), 240);
        }
        break;
      }
      case "pay":
        playSfx("card");
        spawnFloat(fx.cell, `${fx.reason} -$${fx.amount}`, "loss");
        break;
      case "trap_place":
      case "block":
      case "stick":
        playSfx("trap");
        if (fx.label) spawnFloat(fx.cell, fx.label, "gold");
        break;
      case "sweep":
        playSfx("sweep");
        if (fx.label) spawnFloat(fx.cell, fx.label, "gain");
        break;
      case "explode":
        playSfx("explode");
        if (fx.label) spawnFloat(fx.cell, fx.label, "loss");
        showEventScroll("爆", "街巷巨响 · 送医休养", `${state.players[fx.playerId]?.name || ""} 遭遇爆炸重创，急送杏林医馆！`, true);
        break;
      case "shield":
        playSfx("shield");
        if (fx.label) spawnFloat(fx.cell, fx.label, "gain");
        break;
      case "god": {
        const good = fx.tone === "good";
        playSfx(good ? "godGood" : "godBad");
        const who = state.players[fx.playerId]?.name || "";
        const icon = GODS[fx.godId]?.icon || "神";
        showEventScroll(icon, `${who} 请得${fx.godName}随行`, fx.blurb, !good);
        spawnFloat(fx.cell, `${fx.godName}附体`, good ? "gold" : "loss");
        break;
      }
      case "closing":
        playSfx("gong");
        break;
      default:
        break;
    }
  }
}

function fillActions(buttons, mode) {
  const box = $("modalActions");
  box.replaceChildren();
  buttons.forEach((item, index) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = item.label;
    if (item.blurb) btn.title = item.blurb;
    const kind = item.choice?.type;
    if (mode === "local") btn.dataset.local = String(index);
    else btn.dataset.choice = JSON.stringify(item.choice);
    if (["skip", "leave", "serve", "bust"].includes(kind) || item.label === "取消" || item.label === "返回") {
      btn.className = "ghost";
    }
    box.appendChild(btn);
  });
}

function renderDistrictPills(player) {
  if (player.bankrupt) return "";
  const pills = [];
  for (const g of GROUP_ORDER) {
    const prog = districtProgress(state, player.id, g);
    if (prog.owned <= 0) continue;
    pills.push(
      `<span class="pill district${prog.full ? " is-full" : ""}" style="--dc:${GROUP_COLOR[g]}" title="${GROUP_NAME[g]} ${prog.owned}/${prog.total}">${GROUP_NAME[g][0]}${prog.owned}/${prog.total}</span>`
    );
  }
  return pills.join("");
}

function renderClosingModal() {
  const modal = $("closingModal");
  if (!modal || !state || state.phase !== "ended" || !state.rankings) return;
  const top = state.rankings[0];
  $("closingTitle").textContent = top ? `${top.name} 荣登金城首富` : "金城鸣锣收市";
  $("closingSub").textContent = state.message || "";
  const maxWorth = Math.max(1, top?.worth || 1);

  $("closingList").innerHTML = state.rankings
    .map((row, idx) => {
      const pct = Math.max(6, Math.round((row.worth / maxWorth) * 100));
      const cash = row.cash ?? 0;
      const deposit = row.deposit ?? 0;
      const property = row.property ?? Math.max(0, row.worth - cash - deposit);
      const count = row.count ?? 0;
      return `<li class="closing-item rank-${idx}">
        <div class="closing-top">
          <div>
            <span class="rank-badge">${RANK_TITLES[idx] || `第 ${idx + 1} 名`}</span>
            <strong>${esc(row.name)}</strong>
            <span class="persona-tag">${esc(row.title || "")}</span>
          </div>
          <span class="closing-worth">$${row.worth}</span>
        </div>
        <div class="closing-bar-track">
          <div class="closing-bar-fill" style="width:${pct}%;--c:${row.color || "#e6b868"}"></div>
        </div>
        <div class="closing-breakdown">
          <span>现金 $${cash}</span>
          <span>钱庄存款 $${deposit}</span>
          <span>街坊产业 $${property}（${count}处）</span>
        </div>
      </li>`;
    })
    .join("");
  modal.hidden = false;
}

function render() {
  if (!state) return;
  const player = current(state);
  const shownDay = state.maxDay > 0 ? Math.min(state.day, state.maxDay) : state.day;
  const cap = state.maxDay > 0 ? ` / ${state.maxDay} 天` : " · 角逐到底";
  $("dayLabel").textContent =
    state.phase === "ended" && state.maxDay > 0
      ? `第 ${state.maxDay} / ${state.maxDay} 天 · 收市`
      : `第 ${shownDay}${cap}`;
  const phaseText = {
    idle: humanHere() ? "待掷骰" : `${player?.name || ""} 筹划中`,
    resolve: "待拍板",
    between: "驻足结算",
    ended: "已收市",
  };
  $("phaseBadge").textContent = phaseText[state.phase] || state.phase;
  $("message").textContent = state.message || "";
  const face = shownDie || state.lastDie || 0;
  showDie(face || 1);
  $("dieText").textContent = face ? `掷出 ${face} 点` : "按空格或按钮开步";

  const me = humanHere();
  $("rollBtn").disabled = busy || !me || state.phase !== "idle";
  $("buildBtn").disabled = busy || !me || state.phase !== "idle" || state.built;
  $("sellBtn").disabled = busy || !me || state.phase !== "idle";
  $("autoBtn").disabled = !player?.isHuman;
  $("autoBtn").textContent = player?.auto ? "取消托管" : "托管";
  $("paceBtn").textContent = PACE_TIERS[paceIdx].label;

  $("players").innerHTML = state.players
    .map((p) => {
      const wb = wealthBreakdown(state, p);
      const where = state.cells[p.position]?.name || "";
      const pills = [];
      if (p.god && GODS[p.god.id]) {
        const gSpec = GODS[p.god.id];
        pills.push(
          `<span class="pill ${gSpec.tone === "good" ? "god-good" : "god-bad"}">${gSpec.name} · ${p.god.left}回</span>`
        );
      }
      if (p.bomb) {
        pills.push(`<span class="pill bomb">定时炸弹 ${p.bomb.fuse}步</span>`);
      }
      if (p.halt > 0) {
        const why = p.haltWhy === "hospital" ? "医馆" : p.haltWhy === "jail" ? "拘所" : "停留";
        pills.push(`<span class="pill halt">${why} ${p.halt}回</span>`);
      }
      if (p.dir < 0 && !p.bankrupt) {
        pills.push(`<span class="pill halt">逆时针</span>`);
      }
      const distHtml = renderDistrictPills(p);
      if (distHtml) pills.push(distHtml);

      return `<li data-player-id="${p.id}" class="${p.id === state.turn && !p.bankrupt && state.phase !== "ended" ? "current" : ""} ${p.bankrupt ? "out" : ""}">
        <div class="who">
          <span class="who-left">
            <i class="dot" style="background:${p.color}"></i>
            <strong>${esc(p.name)}</strong>
            <span class="persona-tag">${esc(p.auto ? "托管中" : `${p.title} · ${p.strategyLabel}`)}</span>
          </span>
          <b class="cash-num">$${p.cash}</b>
        </div>
        <div class="wealth-row">
          <span>${p.bankrupt ? "已破产离场" : `在${esc(where)}${p.deposit ? ` · 存 $${p.deposit}` : ""}`}</span>
          <span>总资产 $${wb.worth}</span>
        </div>
        <div class="status-pills">${pills.join("")}</div>
      </li>`;
    })
    .join("");

  const bagEl = $("bagCount");
  if (bagEl) bagEl.textContent = `${player?.items?.length || 0} / ${BAG_LIMIT}`;

  const toolBox = $("tools");
  toolBox.replaceChildren();
  if (player && !player.bankrupt && (me || player.isHuman)) {
    const counts = itemCounts(player);
    for (const [id, n] of Object.entries(counts)) {
      const spec = TOOLS[id];
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `tool-chip${spec.passive ? " is-passive" : ""}`;
      btn.title = spec.blurb;
      btn.disabled = busy || !me || state.phase !== "idle" || state.toolUsed || spec.passive;
      btn.innerHTML = `
        <span class="tool-icon">${esc(spec.icon || spec.name[0])}</span>
        <span class="tool-meta">
          <strong>${esc(spec.name)}${n > 1 ? ` ×${n}` : ""}</strong>
          <span class="tool-sub">${spec.passive ? "遇事自动护主" : state.toolUsed ? "本回已施道具" : "点击施放"}</span>
        </span>
      `;
      btn.addEventListener("click", () => onTool(id));
      toolBox.appendChild(btn);
    }
  }
  if (!toolBox.childElementCount) {
    const empty = document.createElement("span");
    empty.className = "tools-empty";
    empty.textContent = me ? "行囊空空，路过「杂货铺」可置办奇巧道具。" : "轮到你行动时，可在此施放行囊道具。";
    toolBox.appendChild(empty);
  }

  $("log").innerHTML = state.log.slice(0, 16).map((line) => `<li>${esc(line)}</li>`).join("");

  const result = $("result");
  if (state.phase === "ended" && state.rankings) {
    result.hidden = false;
    result.innerHTML = `<strong>🏆 ${esc(state.message)}</strong><button type="button" id="openClosingBtn">查看收市财富榜</button>`;
    $("openClosingBtn")?.addEventListener("click", () => renderClosingModal());
    if (closingShownForRound !== round) {
      closingShownForRound = round;
      renderClosingModal();
    }
  } else {
    result.hidden = true;
  }

  const modal = $("modal");
  modal.querySelector(".modal-card")?.classList.toggle("slip", state.pending?.type === "ack" && !local);
  if (local) {
    modal.hidden = false;
    $("modalKicker").textContent = "施放道具";
    $("modalTitle").textContent = local.title;
    $("modalText").textContent = local.text;
    fillActions(local.buttons, "local");
  } else if (needsHuman()) {
    const prompt = promptText(state);
    modal.hidden = false;
    $("modalKicker").textContent = state.pending?.type === "ack" ? "金城邸报" : "街市拍板";
    $("modalTitle").textContent = prompt?.title || "决定";
    $("modalText").textContent = prompt?.text || state.message;
    fillActions(choices(state), "engine");
  } else {
    modal.hidden = true;
  }
}

function showDeed(index) {
  const info = describeCell(state, index);
  if (!info) return;
  activeDeedIndex = index;
  const bandEl = $("deedBand");
  if (info.type === "property") {
    $("deedKind").textContent = `${GROUP_NAME[info.group] || "街坊"} · 商铺地契`;
    bandEl.style.background = GROUP_COLOR[info.group] || "#a43c32";
    const distText = info.district
      ? " · 已集齐本区（租金×1.5）"
      : info.districtProgress
        ? ` · 本区 ${info.districtProgress.owned}/${info.districtProgress.total}`
        : "";
    $("deedOwner").textContent = `东家：${info.ownerName}${distText}`;
    $("deedTiers").innerHTML = LEVEL_NAME.map(
      (t, lvl) => `<span class="deed-tier${lvl === (info.level || 0) && info.owner != null ? " is-on" : ""}">${t}</span>`
    ).join("");
  } else {
    $("deedKind").textContent = "金城公共街坊";
    bandEl.style.background = "#5a3d2b";
    $("deedOwner").textContent = TYPE_BLURB[info.type] || "";
    $("deedTiers").innerHTML = "";
  }

  $("deedTitle").textContent = info.name;
  const table = $("deedTable");
  table.replaceChildren();
  if (info.type === "property") {
    const priceRow = document.createElement("tr");
    priceRow.innerHTML = `<td>铺面地价</td><td>$${info.price}</td>`;
    table.appendChild(priceRow);
    for (const row of info.rents) {
      const tr = document.createElement("tr");
      if (info.owner != null && row.level === (info.level || 0)) tr.className = "is-current";
      tr.innerHTML = `<td>${row.name}${info.district ? "（集齐加成）" : ""}</td><td>租金 $${row.rent}</td>`;
      table.appendChild(tr);
    }
    const cost = document.createElement("tr");
    cost.innerHTML = `<td>营造升级</td><td>$${info.upgrade} / 级</td>`;
    table.appendChild(cost);
    $("deedNote").textContent = `现况：${LEVEL_NAME[info.level] || "空地"}。${info.trap ? `⚠️ 街面设有 ${info.trap.ownerName} 的「${info.trap.name}」${info.trap.fuse ? `（引信 ${info.trap.fuse} 步）` : ""}。` : ""}`;
  } else {
    $("deedNote").textContent = info.trap ? `⚠️ 此处设有 ${info.trap.ownerName} 的「${info.trap.name}」。` : "点击「镜头特写」可近距离观赏街景地标。";
  }
  $("deed").hidden = false;
}

async function perform(action) {
  const live = state;
  const ticket = round;
  if (action.type === "roll") {
    const player = current(live);
    const plan = planRoll(live);
    if (!plan) return;
    shownDie = plan.face;
    playSfx("die");
    live.message = `${player.name} 掷出 ${plan.face} 点，正沿街前行…`;
    render();
    await board.play(plan, player.id);
    if (live !== state || ticket !== round) return;
    const visual = plan.hospital ? HOSPITAL_INDEX : plan.landing;
    commitRoll(live, plan);
    consumeEngineFx();
    const hop = live.extraHop;
    live.extraHop = null;
    if (hop != null && hop !== visual && !live.players[player.id].bankrupt) {
      await board.fly(player.id, visual, hop);
    }
    return;
  }
  if (action.type === "tool") {
    const res = useTool(state, action);
    if (!res?.ok) {
      state.message = res?.error || state.message;
      return;
    }
    consumeEngineFx();
    board.sync(state);
    render();
    if (res.roll) await perform({ type: "roll" });
    return;
  }
  if (action.type === "build") {
    const res = buildOn(state, action.index);
    if (!res.ok) state.message = res.error || state.message;
    else consumeEngineFx();
    return;
  }
  if (action.type === "end") {
    endTurn(state);
    consumeEngineFx();
    return;
  }
  const res = applyChoice(state, action);
  if (!res?.ok) state.message = res?.error || state.message;
  else {
    if (action.type === "ack") playSfx("card");
    consumeEngineFx();
  }
}

async function settle(ticket) {
  let guard = 0;
  while (state.phase !== "ended" && guard++ < 180) {
    if (ticket !== round || local) return;
    if (state.phase === "between") {
      const reader = current(state);
      await delay(!reader.isHuman || reader.auto ? 280 : 620);
      if (ticket !== round || state.phase !== "between") continue;
      endTurn(state);
      consumeEngineFx();
      board.sync(state);
      render();
      continue;
    }
    if (!actorIsAuto()) return;
    const action = aiAction(state);
    if (!action || action.type === "noop") return;
    await delay(230);
    if (ticket !== round) return;
    await perform(action);
    board.sync(state);
    render();
  }
}

async function userAct(action) {
  if (busy || state.phase === "ended") return;
  local = null;
  busy = true;
  const ticket = round;
  try {
    board.setPick(null);
    $("pickBar").hidden = true;
    await perform(action);
    if (ticket !== round) return;
    board.sync(state);
    render();
    await settle(ticket);
  } finally {
    if (ticket === round) {
      busy = false;
      board.sync(state);
      render();
    }
  }
}

function showLocal(title, text, buttons) {
  local = { title, text, buttons };
  render();
}

function onTool(tool) {
  if (busy || state.phase !== "idle" || !humanHere()) return;
  const me = current(state);
  if (tool === "shield" || tool === "waiver") {
    state.message = TOOLS[tool].blurb;
    render();
    return;
  }
  if (tool === "sweep" || tool === "reverse") {
    userAct({ type: "tool", tool });
    return;
  }
  if (tool === "remote") {
    showLocal(
      "遥控骰子",
      "指定 1 至 6 点并立刻按该点数前行（不受衰神减点影响）。",
      [1, 2, 3, 4, 5, 6]
        .map((face) => ({
          label: `${face} 点`,
          choice: { type: "local" },
          run: () => userAct({ type: "tool", tool, face }),
        }))
        .concat([{ label: "取消", run: () => { local = null; render(); } }])
    );
    return;
  }
  if (tool === "stay" || tool === "equalize" || tool === "tax") {
    const foes = state.players.filter((p) => !p.bankrupt && p.id !== me.id);
    showLocal(
      TOOLS[tool].name,
      TOOLS[tool].blurb,
      foes
        .map((p) => ({
          label: `${p.name}（现金 $${p.cash}）`,
          run: () => userAct({ type: "tool", tool, playerId: p.id }),
        }))
        .concat([{ label: "取消", run: () => { local = null; render(); } }])
    );
    return;
  }
  if (tool === "demolish") {
    const cells = state.cells.filter(
      (c) => c.type === "property" && c.owner != null && c.owner !== me.id && (c.level || 0) > 0
    );
    if (!cells.length) {
      state.message = "城中暂无其他东家的楼宇可供拆迁。";
      render();
      return;
    }
    showLocal(
      "拆迁令",
      "选一处对手的楼宇，将其降级一层。",
      cells
        .map((c) => ({
          label: `${c.name} · ${LEVEL_NAME[c.level]}（${state.players[c.owner]?.name || ""}）`,
          run: () => userAct({ type: "tool", tool, cell: c.index }),
        }))
        .concat([{ label: "取消", run: () => { local = null; render(); } }])
    );
    return;
  }
  const cells = toolCells(state, tool);
  if (!cells.length) {
    state.message = "当前没有可安放该道具的街格。";
    render();
    return;
  }
  board.setPick(cells);
  $("pickText").textContent = `请在沙盘点选高亮金框街格，安放「${TOOLS[tool].name}」`;
  $("pickBar").hidden = false;
  $("pickBar").dataset.tool = tool;
}

function setActiveCam(activeId) {
  for (const id of ["camIso", "camTop", "camLow", "camClose"]) {
    $(id)?.classList.toggle("is-on", id === activeId);
  }
}

function newGame(collapseSetup = false) {
  round += 1;
  closingShownForRound = -1;
  local = null;
  shownDie = 0;
  busy = false;
  board.setPick(null);
  $("pickBar").hidden = true;
  $("deed").hidden = true;
  $("closingModal").hidden = true;
  $("eventScroll").hidden = true;
  if (collapseSetup && $("setupDetails")) $("setupDetails").open = false;
  state = createGame(readSetup());
  lastFxSeq = state.fxSeq || 0;
  board.sync(state);
  render();
  settle(round);
}

function bind() {
  $("rollBtn").addEventListener("click", () => userAct({ type: "roll" }));
  $("buildBtn").addEventListener("click", () => {
    const res = openBuild(state);
    if (!res.ok) state.message = res.error;
    render();
  });
  $("sellBtn").addEventListener("click", () => {
    const res = openSell(state);
    if (!res.ok) state.message = res.error;
    render();
  });
  $("autoBtn").addEventListener("click", () => {
    const player = current(state);
    if (!player?.isHuman) return;
    player.auto = !player.auto;
    render();
    if (player.auto) settle(round);
  });
  $("paceBtn").addEventListener("click", () => {
    paceIdx = (paceIdx + 1) % PACE_TIERS.length;
    board.setPace(pace());
    render();
  });
  $("newBtn").addEventListener("click", () => newGame(true));

  $("camIso").addEventListener("click", () => {
    board.setCamera("iso");
    setActiveCam("camIso");
  });
  $("camTop").addEventListener("click", () => {
    board.setCamera("top");
    setActiveCam("camTop");
  });
  $("camLow").addEventListener("click", () => {
    board.setCamera("low");
    setActiveCam("camLow");
  });
  $("camClose")?.addEventListener("click", () => {
    board.setCamera("close");
    setActiveCam("camClose");
  });
  $("camFollow")?.addEventListener("click", () => {
    const on = board.setFollow(!$("camFollow").classList.contains("is-on"));
    $("camFollow").classList.toggle("is-on", on);
  });
  $("soundBtn")?.addEventListener("click", () => {
    const m = setMuted(!isMuted());
    $("soundBtn").textContent = m ? "音效: 关" : "音效: 开";
  });

  $("players")?.addEventListener("click", (ev) => {
    const li = ev.target.closest("[data-player-id]");
    if (!li || !state) return;
    const p = state.players[Number(li.dataset.playerId)];
    if (p && !p.bankrupt) {
      board.focusCell(p.position, true);
      setActiveCam("camClose");
    }
  });

  $("eventScroll")?.addEventListener("click", () => {
    $("eventScroll").hidden = true;
  });

  $("pickCancel").addEventListener("click", () => {
    board.setPick(null);
    $("pickBar").hidden = true;
  });
  $("deedClose").addEventListener("click", () => {
    $("deed").hidden = true;
  });
  $("deedFocus")?.addEventListener("click", () => {
    if (activeDeedIndex != null) {
      $("deed").hidden = true;
      board.focusCell(activeDeedIndex, true);
      setActiveCam("camClose");
    }
  });
  $("deed").addEventListener("click", (event) => {
    if (event.target === $("deed")) $("deed").hidden = true;
  });

  $("closingInspect")?.addEventListener("click", () => {
    $("closingModal").hidden = true;
  });
  $("closingRestart")?.addEventListener("click", () => {
    newGame(false);
  });
  $("closingModal")?.addEventListener("click", (event) => {
    if (event.target === $("closingModal")) $("closingModal").hidden = true;
  });

  $("modalActions").addEventListener("click", (event) => {
    const btn = event.target.closest("button");
    if (!btn || busy) return;
    if (btn.dataset.local != null) {
      local?.buttons?.[Number(btn.dataset.local)]?.run?.();
      return;
    }
    if (!btn.dataset.choice) return;
    userAct(JSON.parse(btn.dataset.choice));
  });

  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      $("deed").hidden = true;
      $("closingModal").hidden = true;
      if (!$("pickBar").hidden) {
        board.setPick(null);
        $("pickBar").hidden = true;
      }
      return;
    }
    if (event.code !== "Space") return;
    const tag = event.target?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || tag === "BUTTON") return;
    if (state?.phase !== "idle" || busy || !humanHere() || local) return;
    event.preventDefault();
    userAct({ type: "roll" });
  });
}

async function main() {
  try {
    if (document.fonts?.ready) {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2400))]);
    }
    board = createBoard($("scene"), {
      onInspect: (index) => {
        if ($("pickBar").hidden) showDeed(index);
      },
      onPick: (index) => {
        const tool = $("pickBar").dataset.tool;
        $("pickBar").hidden = true;
        board.setPick(null);
        if (tool) userAct({ type: "tool", tool, cell: index });
      },
      onStep: () => playSfx("step"),
    });
    bind();
    $("boot").hidden = true;
    newGame();
  } catch (error) {
    console.error(error);
    $("boot").hidden = false;
    $("boot").textContent = "这台浏览器未能启动三维街市画面，请检查网络或 WebGL 支持。";
  }
}

main();
