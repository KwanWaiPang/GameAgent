import {
  MAPS,
  useMap,
  rentOf,
  upgradeCost,
  isDeed,
  buildLevelLabel,
  getDeedCard,
  listBankSellActions,
  BANK_BUYBACK_RATE,
  GROUP_ORDER,
  GROUP_COLORS,
  GROUP_LABELS,
  groupOwnership,
  playerNetWorth,
} from "./data.js";
import {
  createInitialState,
  currentPlayer,
  rollDicePair,
  applyDiceMove,
  willTripleDoublesJail,
  confirmDialog,
  shouldAutoAct,
  autoAct,
  setAllHumanAuto,
  sellActionToBank,
  giveUpAndBankrupt,
  tryTrade,
  aiAcceptsTrade,
  drainEvents,
} from "./engine.js";
import { BoardView } from "./board3d.js";
import { playSfx, setMuted, isMuted } from "./audio.js";

const clickAudio = document.getElementById("clickAudio");
const selectAudio = document.getElementById("selectAudio");

const els = {
  turnLabel: document.getElementById("turnLabel"),
  turnDot: document.getElementById("turnDot"),
  phaseBadge: document.getElementById("phaseBadge"),
  dayCount: document.getElementById("dayCount"),
  speedIndicator: document.getElementById("speedIndicator"),
  message: document.getElementById("message"),
  result: document.getElementById("result"),
  players: document.getElementById("playerList"),
  log: document.getElementById("logList"),
  dice: document.getElementById("diceBtn"),
  diceSum: document.getElementById("diceSum"),
  miniDieA: document.getElementById("miniDieA"),
  miniDieB: document.getElementById("miniDieB"),
  dialog: document.getElementById("dialog"),
  dialogKicker: document.getElementById("dialogKicker"),
  dialogTitle: document.getElementById("dialogTitle"),
  dialogText: document.getElementById("dialogText"),
  dialogMeta: document.getElementById("dialogMeta"),
  dialogOk: document.getElementById("dialogOk"),
  dialogCancel: document.getElementById("dialogCancel"),
  tip: document.getElementById("cellTip"),
  deedOverlay: document.getElementById("deedOverlay"),
  deedBand: document.getElementById("deedBand"),
  deedGroupTag: document.getElementById("deedGroupTag"),
  deedKind: document.getElementById("deedKind"),
  deedTitle: document.getElementById("deedTitle"),
  deedPricePill: document.getElementById("deedPricePill"),
  deedOwner: document.getElementById("deedOwner"),
  deedTiers: document.getElementById("deedTiers"),
  deedRentTable: document.querySelector("#deedRentTable tbody"),
  deedCostTable: document.querySelector("#deedCostTable tbody"),
  deedNote: document.getElementById("deedNote"),
  deedFocus: document.getElementById("deedFocus"),
  deedClose: document.getElementById("deedClose"),
  startMoney: document.getElementById("startMoney"),
  humanCount: document.getElementById("humanCount"),
  aiCount: document.getElementById("aiCount"),
  btnNew: document.getElementById("btnNew"),
  setupDetails: document.getElementById("setupDetails"),
  btnSpeed: document.getElementById("btnSpeed"),
  btnAuto: document.getElementById("btnAuto"),
  btnSell: document.getElementById("btnSell"),
  btnTrade: document.getElementById("btnTrade"),
  btnSound: document.getElementById("btnSound"),
  playerName: document.getElementById("playerName"),
  tradeOverlay: document.getElementById("tradeOverlay"),
  tradePartner: document.getElementById("tradePartner"),
  tradeGive: document.getElementById("tradeGive"),
  tradeTake: document.getElementById("tradeTake"),
  tradeCash: document.getElementById("tradeCash"),
  tradeCashAsk: document.getElementById("tradeCashAsk"),
  tradeStatus: document.getElementById("tradeStatus"),
  tradeOk: document.getElementById("tradeOk"),
  tradeClose: document.getElementById("tradeClose"),
  assetOverlay: document.getElementById("assetOverlay"),
  assetStatus: document.getElementById("assetStatus"),
  assetList: document.getElementById("assetList"),
  assetBankrupt: document.getElementById("assetBankrupt"),
  assetClose: document.getElementById("assetClose"),
  bootNote: document.getElementById("bootNote"),
  mapPick: document.getElementById("mapPick"),
  brandSub: document.getElementById("brandSub"),
  fxLayer: document.getElementById("fxLayer"),
  cardToast: document.getElementById("cardToast"),
  cardToastDeck: document.getElementById("cardToastDeck"),
  cardToastTitle: document.getElementById("cardToastTitle"),
  cardToastText: document.getElementById("cardToastText"),
  cardToastTag: document.getElementById("cardToastTag"),
  camTable: document.getElementById("camTable"),
  camTop: document.getElementById("camTop"),
  camLow: document.getElementById("camLow"),
  camClose: document.getElementById("camClose"),
  camFollow: document.getElementById("camFollow"),
};

const PIECE_NAME = { round: "车", triangle: "帽", square: "犬", star: "船" };
const DIE_GLYPHS = ["", "⚀", "⚁", "⚂", "⚃", "⚄", "⚅"];
const SPEED_TIERS = [
  { scale: 1, label: "1× 标准", btn: "速度：1×" },
  { scale: 2, label: "2× 快捷", btn: "速度：2×" },
  { scale: 3.2, label: "3× 极速", btn: "速度：3×" },
];

const view = new BoardView(document.getElementById("scene"));
view.onDiceBounce = () => playSfx("diceBounce");
view.onStep = () => playSfx("step");

let state = null;
let busy = false;
let speedIdx = 0;
let autoHumans = false;
let round = 0;
let lastEventSeq = 0;
let activeDeedIndex = null;
let cardToastTimer = null;

function playHtmlAudio(el) {
  if (!el || isMuted()) return;
  try {
    el.currentTime = 0;
    const p = el.play();
    if (p && p.catch) p.catch(() => {});
  } catch (_) {}
}

function delay(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function speedScale() {
  return SPEED_TIERS[speedIdx].scale;
}

function speedMs() {
  return Math.max(170, Math.round((state?.speedMs || 700) / speedScale()));
}

function esc(s) {
  return String(s).replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  }[ch]));
}

function pieceChip(pl) {
  const label = PIECE_NAME[pl.shape] || "子";
  return `<span class="piece-pip" style="--c:${pl.color}" title="${esc(pl.tokenLabel || pl.name)}">${label}</span>`;
}

function spawnFloatingPop(cellIndex, text, tone = "gain") {
  if (!els.fxLayer || cellIndex == null) return;
  const pt = view.projectCellToScreen(cellIndex, 1.05);
  if (!pt) return;
  const node = document.createElement("div");
  node.className = `float-pop ${tone}`;
  node.textContent = text;
  node.style.left = `${pt.x}px`;
  node.style.top = `${pt.y}px`;
  els.fxLayer.appendChild(node);
  setTimeout(() => node.remove(), 1500);
}

function showCardToast({ deck, title, text, tag }) {
  if (!els.cardToast) return;
  if (cardToastTimer) clearTimeout(cardToastTimer);
  els.cardToast.classList.toggle("is-chance", deck === "chance");
  els.cardToast.classList.toggle("is-fate", deck === "fate");
  els.cardToastDeck.textContent = deck === "fate" ? "命运卡 · FATE" : deck === "chance" ? "机会卡 · CHANCE" : "桌面通报";
  els.cardToastTitle.textContent = title || "旅途事件";
  els.cardToastText.textContent = text || "";
  els.cardToastTag.textContent = tag || "";
  els.cardToast.hidden = false;
  cardToastTimer = setTimeout(() => {
    els.cardToast.hidden = true;
  }, Math.max(1800, Math.round(3400 / Math.sqrt(speedScale()))));
}

/** 消费引擎事件队列，驱动三维特效、音效与非阻塞提示 */
async function processNewEvents(my = round) {
  if (!state) return;
  const { events, lastSeq } = drainEvents(state, lastEventSeq);
  lastEventSeq = lastSeq;

  for (const evt of events) {
    if (my !== round) return;
    switch (evt.type) {
      case "pass_go":
        playSfx("bonus");
        view.playCellBurst(0, 0xf6d36b, 14);
        spawnFloatingPop(0, `起点 +$${evt.amount}`, "gain");
        break;
      case "go_bonus":
        playSfx("bonus");
        view.playCellBurst(0, 0xf6d36b, 16);
        spawnFloatingPop(0, `礼金 +$${evt.amount}`, "gain");
        break;
      case "buy":
        playSfx("buy");
        view.playCellBurst(evt.cellIndex, 0xf5cf70, 12);
        spawnFloatingPop(evt.cellIndex, `购入 -$${Math.abs(evt.amount)}`, "build");
        break;
      case "auction":
        playSfx("buy");
        view.playCellBurst(evt.cellIndex, 0xf5cf70, 14);
        spawnFloatingPop(evt.cellIndex, `竞得 $${Math.abs(evt.amount)}`, "build");
        break;
      case "upgrade":
        playSfx("upgrade");
        spawnFloatingPop(evt.cellIndex, `扩建 ${buildLevelLabel(evt.level)}`, "build");
        break;
      case "rent": {
        playSfx("rent");
        view.playCoinTransfer(evt.cellIndex, evt.creditorId);
        spawnFloatingPop(evt.cellIndex, `租金 -$${evt.amount}`, "loss");
        const ownerPos = state.players[evt.creditorId]?.position;
        if (ownerPos != null) {
          setTimeout(() => spawnFloatingPop(ownerPos, `收租 +$${evt.amount}`, "gain"), 260);
        }
        break;
      }
      case "tax":
        playSfx("tax");
        view.playCellBurst(evt.cellIndex, 0xd85344, 8);
        spawnFloatingPop(evt.cellIndex, `缴税 -$${Math.abs(evt.amount)}`, "loss");
        break;
      case "card": {
        playSfx("card");
        const tagBits = [];
        if (evt.amount > 0) tagBits.push(`+$${evt.amount}`);
        else if (evt.amount < 0) tagBits.push(`-$${Math.abs(evt.amount)}`);
        if (evt.jail > 0) tagBits.push(`暂停 ${evt.jail} 天`);
        showCardToast({
          deck: evt.deck,
          title: evt.cardTitle,
          text: evt.cardText,
          tag: tagBits.join(" · "),
        });
        if (evt.amount > 0) spawnFloatingPop(evt.cellIndex, `+$${evt.amount}`, "gain");
        else if (evt.amount < 0) spawnFloatingPop(evt.cellIndex, `-$${Math.abs(evt.amount)}`, "loss");
        if (evt.teleportTo != null && evt.fromIndex != null && evt.fromIndex !== evt.teleportTo) {
          await view.flyToTile(evt.playerId, evt.fromIndex, evt.teleportTo, speedScale());
        }
        break;
      }
      case "jail": {
        playSfx("warn");
        if (
          evt.reason !== "triple_doubles" &&
          evt.fromIndex != null &&
          evt.fromIndex !== evt.cellIndex
        ) {
          await view.flyToTile(evt.playerId, evt.fromIndex, evt.cellIndex, speedScale());
        }
        spawnFloatingPop(10, `暂停 ${evt.days} 天`, "loss");
        break;
      }
      case "sell":
        playSfx("rent");
        spawnFloatingPop(evt.cellIndex, `变卖 +$${evt.amount}`, "gain");
        break;
      case "trade":
        playSfx("buy");
        showCardToast({
          deck: "trade",
          title: "地产交易达成",
          text: evt.headline,
          tag: "契约已过户",
        });
        break;
      case "win":
        playSfx("win");
        if (state.winner) {
          view.playCellBurst(state.winner.position, 0xffd86b, 24);
        }
        break;
      default:
        break;
    }
  }
}

function showTip(i, x, y) {
  if (!state || i == null) {
    hideTip();
    return;
  }
  const cell = state.cells[i];
  let extra = "";
  if (isDeed(cell)) {
    const owner = cell.owner == null ? "世界银行（未售）" : esc(state.players[cell.owner]?.name || "—");
    const lvl = cell.type === "property" ? ` · ${buildLevelLabel(cell.level)}` : "";
    extra = `<div>业主：${owner}${lvl}</div><div>当前租金：$${rentOf(cell, state)}</div><div class="tip-hint">点击查看实体地契</div>`;
  } else if (cell.subtitle) {
    extra = `<div>${esc(cell.subtitle)}</div>`;
  } else if (cell.type === "tax") {
    extra = `<div>向银行缴纳 $${cell.value}</div>`;
  } else if (cell.type === "chance" || cell.type === "fate") {
    extra = `<div>停留抽取一张${esc(cell.name)}卡</div>`;
  }
  els.tip.hidden = false;
  els.tip.innerHTML = `<strong>${esc(cell.name)}</strong>${extra}`;
  const w = 236;
  els.tip.style.left = `${Math.min(window.innerWidth - w, Math.max(8, x + 14))}px`;
  els.tip.style.top = `${Math.min(window.innerHeight - 104, Math.max(8, y + 16))}px`;
}

function hideTip() {
  els.tip.hidden = true;
}

function openDeed(index) {
  if (!state) return;
  const cell = state.cells[index];
  const deed = getDeedCard(cell, state);
  if (!deed) return;

  activeDeedIndex = index;
  hideTip();
  playHtmlAudio(selectAudio);

  els.deedKind.textContent = deed.kindLabel;
  els.deedTitle.textContent = deed.name;
  els.deedPricePill.textContent = `地契估值 $${deed.price}`;
  els.deedBand.style.background =
    deed.groupColor ||
    (deed.type === "station" ? "#2c3138" : deed.type === "utility" ? "#1565c0" : "#8d6e63");

  if (deed.groupInfo && deed.groupLabel) {
    els.deedGroupTag.textContent =
      deed.ownerId == null
        ? `${deed.groupLabel}（共 ${deed.groupInfo.total} 处）`
        : `${deed.groupLabel} · 持有 ${deed.groupInfo.owned}/${deed.groupInfo.total}${deed.groupInfo.full ? " · 已集齐" : ""}`;
  } else {
    els.deedGroupTag.textContent = deed.kindLabel;
  }

  const ownerName = deed.ownerId == null ? "尚未出售（世界银行）" : state.players[deed.ownerId]?.name || "—";
  let status = "";
  if (deed.type === "property") {
    status = `现况：${buildLevelLabel(deed.level)}`;
  } else if (deed.type === "station") {
    status = deed.ownerId == null ? "无人持有" : `业主已持 ${deed.stationOwned} 座车站`;
  } else if (deed.type === "utility") {
    status = deed.ownerId == null ? "无人持有" : `业主已持 ${deed.utilOwned} 处事业`;
  }
  els.deedOwner.textContent = `业主：${ownerName}${status ? ` · ${status}` : ""}`;

  if (deed.type === "property") {
    const tierNames = ["空地", "小屋", "洋房", "别墅", "酒店"];
    els.deedTiers.innerHTML = tierNames
      .map((t, lvl) => `<span class="tier-pill${lvl === deed.level ? " is-active" : ""}">${t}</span>`)
      .join("");
  } else {
    els.deedTiers.innerHTML = "";
  }

  const activeLevel =
    deed.type === "property"
      ? deed.level
      : deed.type === "station"
        ? deed.stationOwned || 0
        : deed.utilOwned || 0;

  els.deedRentTable.innerHTML = deed.rows
    .map((row) => {
      const active = deed.ownerId != null && row.level === activeLevel;
      return `<tr class="${active ? "is-current" : ""}">
        <th scope="row">${esc(row.label)}</th>
        <td>$${row.value}</td>
      </tr>`;
    })
    .join("");

  els.deedCostTable.innerHTML = deed.costs
    .map(
      (row) => `<tr>
        <th scope="row">${esc(row.label)}</th>
        <td>$${row.value}</td>
      </tr>`
    )
    .join("");

  els.deedNote.textContent = deed.note || "";
  els.deedOverlay.hidden = false;
}

function closeDeed() {
  els.deedOverlay.hidden = true;
}

function setDiceReadout(a, b, text) {
  if (a > 0 && b > 0) {
    if (els.miniDieA) els.miniDieA.textContent = DIE_GLYPHS[a] || "⚄";
    if (els.miniDieB) els.miniDieB.textContent = DIE_GLYPHS[b] || "⚂";
  }
  if (els.diceSum) els.diceSum.textContent = text;
}

async function animateDice(a, b) {
  setDiceReadout(a, b, "双骰抛投中…");
  await view.rollDice(a, b, speedScale());
  const dbl = a === b ? " · 对子!" : "";
  setDiceReadout(a, b, `${a} + ${b} = ${a + b}${dbl}`);
}

async function playTurnRoll(my = round) {
  const p = currentPlayer(state);
  const from = p.position;
  const pair = rollDicePair();
  playHtmlAudio(selectAudio);
  await animateDice(pair.a, pair.b);
  if (my !== round) return;

  // 若连续第三次对子，不向前走步，而是直接飞入 10 号暂停格
  const tripleJail = willTripleDoublesJail(state, pair);
  if (tripleJail) {
    await view.flyToTile(p.id, from, 10, speedScale());
  } else {
    await view.walk(p.id, from, pair.sum, speedScale());
  }
  if (my !== round) return;

  p.position = from;
  state = applyDiceMove(state, pair);
  render();
  await processNewEvents(my);
  render();
}

function renderPlayerGroupPips(pl) {
  if (pl.bankrupt) return "";
  const chips = [];
  for (const g of GROUP_ORDER) {
    const info = groupOwnership(state, pl.id, g);
    if (info.owned <= 0) continue;
    chips.push(
      `<span class="group-pip${info.full ? " is-full" : ""}" style="--gc:${GROUP_COLORS[g]}" title="${GROUP_LABELS[g]} ${info.owned}/${info.total}">${info.owned}/${info.total}</span>`
    );
  }
  const stations = state.cells.filter((c) => c.type === "station" && c.owner === pl.id).length;
  if (stations > 0) {
    chips.push(
      `<span class="group-pip${stations === 4 ? " is-full" : ""}" style="--gc:#2c3138" title="铁路车站 ${stations}/4">铁${stations}</span>`
    );
  }
  const utils = state.cells.filter((c) => c.type === "utility" && c.owner === pl.id).length;
  if (utils > 0) {
    chips.push(
      `<span class="group-pip${utils === 2 ? " is-full" : ""}" style="--gc:#1565c0" title="公用事业 ${utils}/2">电${utils}</span>`
    );
  }
  return chips.length ? `<div class="group-pips">${chips.join("")}</div>` : "";
}

function renderDialogMeta() {
  if (!state?.pendingDialog || !els.dialogMeta) return;
  const dlg = state.pendingDialog;
  const cell = state.cells[dlg.cellIndex];
  const p = currentPlayer(state);
  if (!cell || !p) {
    els.dialogMeta.hidden = true;
    return;
  }
  els.dialogKicker.textContent =
    dlg.kind === "buy" ? `${cell.group ? GROUP_LABELS[cell.group] + " · " : ""}新地契收购` : "产业营造升级";

  const bits = [`当前现金：$${p.money}`];
  if (dlg.kind === "buy") {
    bits.push(`购后余额：$${p.money - cell.value}`);
    bits.push(`基础租金：$${rentOf({ ...cell, owner: p.id }, state)}`);
    if (cell.group) {
      const info = groupOwnership(state, p.id, cell.group);
      bits.push(`同色进度：${info.owned}/${info.total}`);
    }
  } else if (dlg.kind === "upgrade") {
    const cost = upgradeCost(cell);
    const nextRent = rentOf({ ...cell, level: (cell.level || 0) + 1 }, state);
    bits.push(`建后余额：$${p.money - cost}`);
    bits.push(`租金提升：$${rentOf(cell, state)} → $${nextRent}`);
  }
  els.dialogMeta.innerHTML = bits.join(" · ");
  els.dialogMeta.hidden = false;
}

function render() {
  if (!state) return;
  const p = currentPlayer(state);

  els.turnLabel.textContent = state.phase === "ended" ? "对局结束" : `${p.name} 行动`;
  els.turnDot.style.background = p?.color || "#888";
  els.dayCount.textContent = `第 ${state.day} 天`;
  if (els.speedIndicator) els.speedIndicator.textContent = SPEED_TIERS[speedIdx].label;
  els.message.textContent = state.message || "";

  const phaseMap = {
    ready: "待掷骰",
    moving: "行进中",
    event: "结算中",
    dialog: "请决策",
    raise: "变卖凑钱",
    ended: "已完赛",
  };
  els.phaseBadge.textContent = phaseMap[state.phase] || state.phase;

  if (state.phase === "ended" && state.winner) {
    const wWorth = playerNetWorth(state, state.winner.id);
    els.result.hidden = false;
    els.result.innerHTML = `<strong>🏆 ${esc(state.winner.name)} 获胜</strong><br/><small>最终总资产 $${wWorth}</small>`;
  } else {
    els.result.hidden = true;
    els.result.textContent = "";
  }

  els.players.innerHTML = state.players
    .map((pl) => {
      const props = state.cells.filter((c) => c.owner === pl.id).length;
      const worth = playerNetWorth(state, pl.id);
      const where = state.cells[pl.position]?.name || "起点";
      const stopBadge = pl.stop > 0 ? `<span class="stop-tag">停 ${pl.stop}天</span>` : "";
      const role = pl.auto ? "托管中" : pl.aiTitle || (pl.isHuman ? "玩家" : "电脑");
      return `<li data-player-id="${pl.id}" class="${pl.bankrupt ? "bankrupt" : ""} ${pl.id === state.turn && state.phase !== "ended" ? "current" : ""}">
        <span class="token-wrap">${pieceChip(pl)}</span>
        <div class="name-row">
          <span class="name">${esc(pl.name)}</span>
          <span class="role-tag">${esc(role)}</span>
          ${stopBadge}
        </div>
        <span class="money">$${pl.bankrupt ? 0 : pl.money}</span>
        <div class="props">
          <span>${pl.bankrupt ? "已破产" : `在${esc(where)} · ${props}处`}</span>
          <span>总资产 $${worth}</span>
        </div>
        ${renderPlayerGroupPips(pl)}
      </li>`;
    })
    .join("");

  els.log.innerHTML = state.log
    .slice(0, 16)
    .map((t) => `<li>${esc(t)}</li>`)
    .join("");

  if (!view.rolling) {
    if (state.lastDiceA > 0 && state.lastDiceB > 0) {
      const dbl = state.lastDiceA === state.lastDiceB ? " · 对子" : "";
      setDiceReadout(
        state.lastDiceA,
        state.lastDiceB,
        `${state.lastDiceA} + ${state.lastDiceB} = ${state.lastDiceA + state.lastDiceB}${dbl}`
      );
    } else {
      setDiceReadout(5, 3, "按空格或按钮掷骰");
    }
  }

  view.sync(state);

  const canRoll = !busy && state.phase === "ready" && p && p.isHuman && !p.auto;
  if (els.dice) els.dice.disabled = !canRoll;

  const canSell =
    !busy && p && p.isHuman && !p.auto && !p.bankrupt && (state.phase === "ready" || state.phase === "raise");
  if (els.btnSell) els.btnSell.disabled = !canSell;
  const canTrade =
    canSell && state.phase === "ready" && state.players.some((pl) => !pl.bankrupt && pl.id !== p.id);
  if (els.btnTrade) els.btnTrade.disabled = !canTrade;

  if (state.phase === "dialog" && state.pendingDialog) {
    els.dialog.hidden = false;
    els.dialogTitle.textContent = state.pendingDialog.title;
    els.dialogText.textContent = state.pendingDialog.text;
    els.dialogOk.disabled = !state.pendingDialog.canConfirm;
    els.dialogCancel.textContent = state.pendingDialog.kind === "buy" ? "放弃（进入竞拍）" : "暂不扩建";
    renderDialogMeta();
  } else {
    els.dialog.hidden = true;
  }

  if (state.phase === "raise" && p?.isHuman && !p.auto) {
    renderAssetPanel();
  } else if (!els.assetOverlay.hidden && state.phase !== "raise") {
    renderAssetPanel();
  }
  if (state.phase !== "raise" && state.phase !== "ready" && !els.assetOverlay.hidden) {
    els.assetOverlay.hidden = true;
  }
}

function renderAssetPanel() {
  if (!state || !els.assetOverlay) return;
  const p = currentPlayer(state);
  const debt = state.pendingDebt;
  const actions = listBankSellActions(state, p.id);
  const rate = Math.round(BANK_BUYBACK_RATE * 100);

  if (debt) {
    els.assetStatus.innerHTML = `待支付 <strong>$${debt.amount}</strong>（${esc(debt.label)}）<br/>当前现金 <strong>$${p.money}</strong>，尚差 <strong>$${Math.max(0, debt.amount - p.money)}</strong>`;
  } else {
    els.assetStatus.innerHTML = `当前现金 <strong>$${p.money}</strong>。可随时按 ${rate}% 回收价变卖产业周转资金。`;
  }

  if (!actions.length) {
    els.assetList.innerHTML = `<li class="asset-empty">名下没有可变卖的建筑或地契。</li>`;
  } else {
    els.assetList.innerHTML = actions
      .map((a, idx) => {
        const dotColor = a.group ? GROUP_COLORS[a.group] : "#546e7a";
        return `<li>
          <div class="asset-meta">
            <span class="asset-name"><i class="color-dot" style="background:${dotColor}"></i> ${esc(a.name)}</span>
            <span class="asset-detail">${esc(a.detail)} · 回收 <span class="asset-price">+$${a.price}</span></span>
          </div>
          <button type="button" data-sell-idx="${idx}">${esc(a.label)}</button>
        </li>`;
      })
      .join("");
    els.assetList.querySelectorAll("[data-sell-idx]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const i = Number(btn.getAttribute("data-sell-idx"));
        await onSellAction(actions[i]);
      });
    });
  }

  const inDebt = state.phase === "raise";
  els.assetBankrupt.hidden = !inDebt;
  els.assetClose.hidden = inDebt;
  els.assetOverlay.hidden = false;
}

function openAssetPanel() {
  if (!state) return;
  const p = currentPlayer(state);
  if (!p?.isHuman || p.auto || p.bankrupt) return;
  if (state.phase !== "ready" && state.phase !== "raise") return;
  renderAssetPanel();
}

function closeAssetPanel() {
  if (state?.phase === "raise") return;
  els.assetOverlay.hidden = true;
}

async function onSellAction(action) {
  if (!state || !action || busy) return;
  state = sellActionToBank(state, action);
  render();
  await processNewEvents(round);
  if (state.phase !== "raise") {
    closeAssetPanel();
    runAutoLoop();
  } else {
    renderAssetPanel();
  }
}

async function onGiveUpBankrupt() {
  if (!state || state.phase !== "raise") return;
  state = giveUpAndBankrupt(state);
  els.assetOverlay.hidden = true;
  render();
  await processNewEvents(round);
  runAutoLoop();
}

async function runAutoLoop(my = round) {
  while (state && my === round && shouldAutoAct(state) && state.phase !== "ended") {
    busy = true;
    render();
    if (my !== round) return;
    if (state.phase === "ready") {
      await delay(speedMs() * 0.32);
      if (my !== round) return;
      await playTurnRoll(my);
    } else {
      await delay(speedMs() * 0.72);
      if (my !== round) return;
      state = autoAct(state);
      render();
      await processNewEvents(my);
      render();
    }
    await delay(speedMs() * 0.38);
  }
  if (my !== round) return;
  busy = false;
  render();
}

async function onDice() {
  if (!state || busy || state.phase !== "ready") return;
  const p = currentPlayer(state);
  if (!p.isHuman || p.auto) return;
  const my = round;
  busy = true;
  render();
  await playTurnRoll(my);
  if (my !== round) return;
  busy = false;
  render();
  await runAutoLoop(my);
}

async function onDialog(yes) {
  if (!state || state.phase !== "dialog") return;
  const my = round;
  state = confirmDialog(state, yes);
  render();
  await processNewEvents(my);
  render();
  runAutoLoop(my);
}

function startNew(opts = {}) {
  round += 1;
  const my = round;
  view.cut();
  busy = false;
  if (els.cardToast) els.cardToast.hidden = true;
  const startMoney = Number(els.startMoney.value) || 15000;
  const humanCount = Math.max(1, Number(els.humanCount.value) || 1);
  const aiCount = Math.max(0, Number(els.aiCount.value) || 0);
  const you = (els.playerName?.value || "旅行者").trim().slice(0, 12) || "旅行者";
  const names = [you];
  const map = useMap(chosenMapId());
  view.setTheme(map);
  if (els.brandSub) els.brandSub.textContent = `${map.name} · 典藏桌面对局`;
  try {
    sessionStorage.setItem("mono-map", map.id);
  } catch (_) {}
  state = createInitialState({ startMoney, humanCount, aiCount, names });
  lastEventSeq = state.eventSeq || 0;
  if (autoHumans) setAllHumanAuto(state, true);
  playHtmlAudio(clickAudio);
  if (opts.collapseSetup && els.setupDetails) els.setupDetails.open = false;
  render();
  view.resetTable();
  runAutoLoop(my);
}

function deedChecks(listEl, ownerId, name) {
  const cells = state.cells.filter((c) => isDeed(c) && c.owner === ownerId);
  listEl.innerHTML = cells.length
    ? cells
        .map((c) => {
          const dotColor = c.group ? GROUP_COLORS[c.group] : c.type === "station" ? "#2c3138" : "#1565c0";
          return `<li>
            <label>
              <input type="checkbox" data-idx="${c.index}" />
              <i class="color-dot" style="background:${dotColor}"></i>
              <span>${esc(c.name)}（$${c.value}${c.level ? ` · ${buildLevelLabel(c.level)}` : ""}）</span>
            </label>
          </li>`;
        })
        .join("")
    : `<li class="asset-empty">${esc(name)} 名下暂无地契</li>`;
}

function selectedIdx(listEl) {
  return [...listEl.querySelectorAll("input[type=checkbox]:checked")].map((el) => Number(el.dataset.idx));
}

function fillTradePartner() {
  const p = currentPlayer(state);
  els.tradePartner.innerHTML = state.players
    .filter((pl) => !pl.bankrupt && pl.id !== p.id)
    .map((pl) => `<option value="${pl.id}">${esc(pl.name)}（现金 $${pl.money} · ${esc(pl.aiTitle || "")}）</option>`)
    .join("");
}

function refreshTradeLists() {
  const p = currentPlayer(state);
  const toId = Number(els.tradePartner.value);
  const to = state.players[toId];
  deedChecks(els.tradeGive, p.id, "你");
  deedChecks(els.tradeTake, toId, to?.name || "对方");
}

function openTradePanel() {
  if (!state || state.phase !== "ready") return;
  const p = currentPlayer(state);
  if (!p?.isHuman || p.auto) return;
  fillTradePartner();
  if (!els.tradePartner.options.length) {
    els.message.textContent = "场上没有可交易的对象";
    return;
  }
  els.tradeCash.value = "0";
  if (els.tradeCashAsk) els.tradeCashAsk.value = "0";
  els.tradeStatus.hidden = true;
  els.tradeStatus.textContent = "";
  refreshTradeLists();
  els.tradeOverlay.hidden = false;
}

function closeTradePanel() {
  if (els.tradeOverlay) els.tradeOverlay.hidden = true;
}

async function submitTrade() {
  if (!state) return;
  const p = currentPlayer(state);
  const offer = {
    fromId: p.id,
    toId: Number(els.tradePartner.value),
    give: selectedIdx(els.tradeGive),
    take: selectedIdx(els.tradeTake),
    cashFrom: Number(els.tradeCash.value) || 0,
    cashTo: Number(els.tradeCashAsk?.value) || 0,
  };
  const partner = state.players[offer.toId];
  if (partner && !partner.isHuman) {
    if (!aiAcceptsTrade(state, offer)) {
      els.tradeStatus.hidden = false;
      els.tradeStatus.textContent = `${partner.name}（${partner.aiTitle}）婉拒了此提案：认为筹码不足以弥补同色组战略价值。`;
      playSfx("warn");
      return;
    }
  }
  const result = tryTrade(state, offer);
  if (!result.ok) {
    els.tradeStatus.hidden = false;
    els.tradeStatus.textContent = result.reason;
    return;
  }
  closeTradePanel();
  render();
  await processNewEvents(round);
}

function setActiveCamButton(activeBtn) {
  for (const btn of [els.camTable, els.camTop, els.camLow, els.camClose]) {
    if (btn) btn.classList.toggle("is-on", btn === activeBtn);
  }
}

view.onPick = (index) => {
  if (!state) return;
  if (isDeed(state.cells[index])) {
    openDeed(index);
  } else {
    view.focusCell(index, false);
  }
};
view.onHover = (index, x, y) => {
  if (index == null) hideTip();
  else showTip(index, x, y);
};

els.dice?.addEventListener("click", onDice);

function chosenMapId() {
  return document.querySelector("#mapPick .map-card.is-on")?.dataset.map || "world";
}

function renderMapPicker() {
  let saved = "world";
  try {
    saved = sessionStorage.getItem("mono-map") || "world";
  } catch (_) {}
  if (!MAPS.some((map) => map.id === saved)) saved = "world";
  els.mapPick.innerHTML = MAPS.map(
    (map) => `<button type="button" class="map-card${map.id === saved ? " is-on" : ""}" data-map="${map.id}">
      <span class="map-swatch" style="--felt:${map.felt};--paper:${map.paper}"></span>
      <span>
        <span class="map-name">${esc(map.name)}</span>
        <span class="map-tag">${esc(map.tag)} · ${esc(map.blurb)}</span>
      </span>
    </button>`
  ).join("");
}

els.mapPick?.addEventListener("click", (ev) => {
  const btn = ev.target.closest("[data-map]");
  if (!btn || btn.classList.contains("is-on")) return;
  els.mapPick.querySelectorAll(".map-card").forEach((card) => {
    card.classList.toggle("is-on", card === btn);
  });
  startNew();
});

els.players?.addEventListener("click", (ev) => {
  const row = ev.target.closest("[data-player-id]");
  if (!row || !state) return;
  const pl = state.players[Number(row.dataset.playerId)];
  if (pl && !pl.bankrupt) {
    view.focusCell(pl.position, true);
    setActiveCamButton(els.camClose);
  }
});

els.cardToast?.addEventListener("click", () => {
  els.cardToast.hidden = true;
});

els.btnNew.addEventListener("click", () => startNew({ collapseSetup: true }));
els.dialogOk.addEventListener("click", () => onDialog(true));
els.dialogCancel.addEventListener("click", () => onDialog(false));
els.btnSell?.addEventListener("click", openAssetPanel);
els.btnTrade?.addEventListener("click", openTradePanel);
els.tradeClose?.addEventListener("click", closeTradePanel);
els.tradeOk?.addEventListener("click", submitTrade);
els.tradePartner?.addEventListener("change", refreshTradeLists);
els.tradeOverlay?.addEventListener("click", (ev) => {
  if (ev.target === els.tradeOverlay) closeTradePanel();
});
els.assetClose?.addEventListener("click", closeAssetPanel);
els.assetBankrupt?.addEventListener("click", onGiveUpBankrupt);
els.assetOverlay?.addEventListener("click", (ev) => {
  if (ev.target === els.assetOverlay && state?.phase !== "raise") closeAssetPanel();
});
els.deedClose.addEventListener("click", closeDeed);
els.deedFocus?.addEventListener("click", () => {
  if (activeDeedIndex != null) {
    closeDeed();
    view.focusCell(activeDeedIndex, true);
    setActiveCamButton(els.camClose);
  }
});
els.deedOverlay.addEventListener("click", (ev) => {
  if (ev.target === els.deedOverlay) closeDeed();
});

els.camTable?.addEventListener("click", () => {
  view.setCamera("table");
  setActiveCamButton(els.camTable);
});
els.camTop?.addEventListener("click", () => {
  view.setCamera("top");
  setActiveCamButton(els.camTop);
});
els.camLow?.addEventListener("click", () => {
  view.setCamera("low");
  setActiveCamButton(els.camLow);
});
els.camClose?.addEventListener("click", () => {
  const p = state ? currentPlayer(state) : null;
  view.focusCell(p ? p.position : 0, true);
  setActiveCamButton(els.camClose);
});
els.camFollow?.addEventListener("click", () => {
  const on = view.setFollow(!view.followMode);
  els.camFollow.classList.toggle("is-on", on);
});
els.btnSound?.addEventListener("click", () => {
  const m = setMuted(!isMuted());
  els.btnSound.textContent = m ? "音效: 关" : "音效: 开";
});

document.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") {
    closeDeed();
    closeTradePanel();
    if (els.cardToast) els.cardToast.hidden = true;
    if (state?.phase !== "raise") closeAssetPanel();
  }
  if (ev.code === "Space") {
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA" || tag === "BUTTON") return;
    ev.preventDefault();
    onDice();
  }
});

els.btnSpeed.addEventListener("click", () => {
  speedIdx = (speedIdx + 1) % SPEED_TIERS.length;
  els.btnSpeed.textContent = SPEED_TIERS[speedIdx].btn;
  render();
});

els.btnAuto.addEventListener("click", () => {
  autoHumans = !autoHumans;
  els.btnAuto.textContent = autoHumans ? "取消托管" : "开启托管";
  if (state) {
    setAllHumanAuto(state, autoHumans);
    render();
    runAutoLoop();
  }
});

function syncCounts() {
  const h = Number(els.humanCount.value);
  if (h + Number(els.aiCount.value) > 4) {
    els.aiCount.value = String(Math.max(0, 4 - h));
  }
  if (h + Number(els.aiCount.value) < 2) {
    els.aiCount.value = "1";
  }
}
els.humanCount.addEventListener("change", syncCounts);
els.aiCount.addEventListener("change", syncCounts);

renderMapPicker();

try {
  await view.ready;
  if (els.bootNote) els.bootNote.hidden = true;
  startNew();
} catch (err) {
  console.error(err);
  if (els.bootNote) {
    els.bootNote.hidden = false;
    els.bootNote.textContent = "立体棋盘没有加载成功。请检查网络后刷新，页面需要加载 Three.js。";
  }
}
