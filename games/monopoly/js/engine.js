/**
 * 环线大富翁核心规则与策略 AI（本地人机）
 * 回合节奏参考 HumanSean/javascript-monopoly（ISC）
 */

import {
  BOARD,
  CARDS,
  CHANCE_CARDS,
  FATE_CARDS,
  CELL_COUNT,
  TOKEN_PRESETS,
  AI_NAMES,
  AI_PROFILES,
  rentOf,
  upgradeCost,
  canUpgrade,
  MAX_BUILD_LEVEL,
  buildLevelLabel,
  buildingSellPrice,
  landSellPrice,
  listBankSellActions,
  isDeed,
  groupProperties,
  ownsFullGroup,
  playerNetWorth,
} from "./data.js";

export { listBankSellActions, playerNetWorth };

export function createInitialState(opts = {}) {
  const {
    startMoney = 15000,
    humanCount = 1,
    aiCount = 1,
    speedMs = 700,
    names = [],
    rng = Math.random,
  } = opts;

  const total = Math.min(4, Math.max(2, humanCount + aiCount));
  const humans = Math.min(Math.max(0, humanCount), total);
  const ais = total - humans;

  const players = [];
  let humanSeq = 0;
  let aiSeq = 0;
  for (let i = 0; i < humans + ais; i++) {
    const token = TOKEN_PRESETS[i];
    const isHuman = i < humans;
    const profile = !isHuman ? AI_PROFILES[aiSeq % AI_PROFILES.length] : null;
    const fallback = isHuman
      ? humanSeq === 0
        ? "旅行者"
        : `旅伴${humanSeq + 1}`
      : AI_NAMES[aiSeq] || `AI${aiSeq + 1}`;
    const name = String(names[i] || fallback).trim().slice(0, 12) || fallback;
    if (isHuman) humanSeq++;
    else aiSeq++;
    players.push({
      id: i,
      name,
      color: token.color,
      accent: token.accent || "#fff",
      tokenId: token.id,
      tokenLabel: token.label || "",
      shape: token.shape || "round",
      money: startMoney,
      position: 0,
      stop: 0,
      bankrupt: false,
      isHuman,
      auto: false,
      doubles: 0,
      aiProfileId: profile?.id || null,
      aiTitle: profile?.title || (isHuman ? "玩家" : "电脑"),
    });
  }

  const cells = BOARD.map((c, index) => ({
    ...c,
    index,
    owner: null,
    level: 0,
  }));

  return {
    rng,
    players,
    cells,
    turn: 0,
    day: 1,
    phase: "ready", // ready | moving | event | dialog | raise | ended
    speedMs,
    winner: null,
    lastDice: 0,
    lastDiceA: 0,
    lastDiceB: 0,
    message: "按「掷双骰」或空格键，开始这一轮环球旅行。",
    lastHeadline: "",
    log: [],
    pendingDialog: null,
    /** 欠款待变卖凑钱：{ amount, creditorId, label, kind, cellIndex, sideEffects? } */
    pendingDebt: null,
    /** 掷出对子后保留回合 */
    pendingExtraTurn: false,
    /** 结构化事件队列，供 3D 特效与 UI 提示消费，避免回合切换吞掉反馈 */
    eventSeq: 0,
    recentEvents: [],
  };
}

export function cloneState(state) {
  const { rng: _rng, ...rest } = state;
  const copy = JSON.parse(JSON.stringify(rest));
  copy.rng = state.rng || Math.random;
  return copy;
}

export function currentPlayer(state) {
  return state.players[state.turn];
}

export function activePlayers(state) {
  return state.players.filter((p) => !p.bankrupt);
}

function pushLog(state, text) {
  state.log.unshift(text);
  if (state.log.length > 50) state.log.length = 50;
}

function emitEvent(state, evt) {
  state.eventSeq = (state.eventSeq || 0) + 1;
  const item = { seq: state.eventSeq, ...evt };
  if (!Array.isArray(state.recentEvents)) state.recentEvents = [];
  state.recentEvents.push(item);
  if (state.recentEvents.length > 24) {
    state.recentEvents.splice(0, state.recentEvents.length - 24);
  }
  if (evt.headline) {
    state.lastHeadline = evt.headline;
  }
  return item;
}

/** 取出尚未消费的事件（传入上次已处理的 seq） */
export function drainEvents(state, afterSeq = 0) {
  if (!state || !Array.isArray(state.recentEvents)) return { events: [], lastSeq: afterSeq };
  const events = state.recentEvents.filter((e) => e.seq > afterSeq);
  const lastSeq = events.length ? events[events.length - 1].seq : afterSeq;
  return { events, lastSeq };
}

function rand(state, min, maxInclusive) {
  const r = typeof state?.rng === "function" ? state.rng() : Math.random();
  return Math.floor(r * (maxInclusive - min + 1)) + min;
}

export function nextAliveTurn(state, from) {
  let i = from;
  for (let n = 0; n < state.players.length; n++) {
    i = (i + 1) % state.players.length;
    if (!state.players[i].bankrupt) return i;
  }
  return from;
}

export function advanceTurn(state, _guard = 0) {
  if (_guard > state.players.length + 2) {
    state.phase = "ready";
    state.message = "等待下一位旅行者";
    return state;
  }
  const leaving = currentPlayer(state);
  if (leaving) leaving.doubles = 0;
  const next = nextAliveTurn(state, state.turn);
  if (next <= state.turn) state.day += 1;
  state.turn = next;
  state.phase = "ready";
  state.pendingDialog = null;
  state.pendingDebt = null;

  const p = currentPlayer(state);
  if (p.stop > 0) {
    const where =
      state.cells[p.position].type === "jail" ? "暂停中" : "度假中";
    const skipMsg = `${p.name} 仍在${where}（剩余 ${p.stop} 天）`;
    state.lastHeadline = skipMsg;
    pushLog(state, skipMsg);
    emitEvent(state, {
      type: "skip",
      playerId: p.id,
      cellIndex: p.position,
      headline: skipMsg,
    });
    p.stop -= 1;
    return advanceTurn(state, _guard + 1);
  }

  state.message = state.lastHeadline
    ? `${state.lastHeadline} · 轮到 ${p.name}`
    : `轮到 ${p.name}`;
  return state;
}

export function passGoBonus(state, player, stepsCrossedGo) {
  if (!stepsCrossedGo) return;
  player.money += 2000;
  const text = `${player.name} 路过起点，领取 $2000`;
  pushLog(state, text);
  emitEvent(state, {
    type: "pass_go",
    playerId: player.id,
    cellIndex: 0,
    amount: 2000,
    headline: text,
  });
}

export function willTripleDoublesJail(state, pair) {
  const player = currentPlayer(state);
  if (!player || !pair || pair.a !== pair.b) return false;
  return (player.doubles || 0) + 1 >= 3;
}

export function applyMove(state, steps) {
  const player = currentPlayer(state);
  if (player.bankrupt || state.phase === "ended") return state;

  state.lastHeadline = "";
  state.lastDice = steps;
  state.phase = "moving";

  const from = player.position;
  const to = (from + steps) % CELL_COUNT;
  const crossed = from + steps >= CELL_COUNT;
  player.position = to;
  passGoBonus(state, player, crossed);

  const diceText =
    state.lastDiceA > 0 && state.lastDiceB > 0
      ? `${state.lastDiceA}+${state.lastDiceB}=${steps}`
      : String(steps);
  state.message = `${player.name} 掷出 ${diceText}，抵达「${state.cells[to].name}」`;
  pushLog(state, state.message);
  return resolveLanding(state);
}

/** 掷两枚骰子 */
export function rollDicePair(rng = Math.random) {
  const a = Math.floor(rng() * 6) + 1;
  const b = Math.floor(rng() * 6) + 1;
  return { a, b, sum: a + b };
}

export function applyDiceMove(state, pair) {
  state.lastHeadline = "";
  state.lastDiceA = pair.a;
  state.lastDiceB = pair.b;
  const player = currentPlayer(state);
  player.doubles = player.doubles || 0;
  const isDouble = pair.a === pair.b;
  if (isDouble) player.doubles += 1;
  else player.doubles = 0;

  if (isDouble && player.doubles >= 3) {
    const fromIndex = player.position;
    player.doubles = 0;
    state.pendingExtraTurn = false;
    player.position = 10;
    player.stop = Math.max(player.stop || 0, 2);
    state.phase = "event";
    const msg = `${player.name} 连续三次掷出对子，强制移送暂停 2 天`;
    state.message = msg;
    pushLog(state, msg);
    emitEvent(state, {
      type: "jail",
      reason: "triple_doubles",
      playerId: player.id,
      fromIndex,
      cellIndex: 10,
      days: player.stop,
      headline: msg,
    });
    return finishEvent(state);
  }

  state.pendingExtraTurn = isDouble;
  return applyMove(state, pair.sum);
}

export function rollAndMove(state) {
  return applyDiceMove(state, rollDicePair(state?.rng || Math.random));
}

function resolveLanding(state) {
  const player = currentPlayer(state);
  const cell = state.cells[player.position];
  state.phase = "event";

  switch (cell.type) {
    case "go": {
      const bonus = 500 * rand(state, 1, 4);
      player.money += bonus;
      const msg = `${player.name} 停在起点，额外获得旅途礼金 $${bonus}`;
      state.message = msg;
      pushLog(state, msg);
      emitEvent(state, {
        type: "go_bonus",
        playerId: player.id,
        cellIndex: 0,
        amount: bonus,
        headline: msg,
      });
      return finishEvent(state);
    }
    case "property":
    case "station":
    case "utility":
      return resolveProperty(state, cell);
    case "chance":
    case "fate":
      return resolveCard(state, cell.type);
    case "tax": {
      const pay = cell.value || 1000;
      return requirePayment(state, {
        amount: pay,
        creditorId: null,
        kind: "tax",
        cellIndex: cell.index,
        label: `缴纳「${cell.name}」$${pay}`,
      });
    }
    case "jail": {
      const msg = `${player.name} 路过「${cell.name}」，平安无事`;
      state.message = msg;
      pushLog(state, msg);
      return finishEvent(state);
    }
    case "gotojail": {
      const fromIndex = player.position;
      player.position = 10;
      player.stop = rand(state, 1, 3);
      state.pendingExtraTurn = false;
      player.doubles = 0;
      const msg = `${player.name} 触发「${cell.name}」，暂停 ${player.stop} 天`;
      state.message = msg;
      pushLog(state, msg);
      emitEvent(state, {
        type: "jail",
        reason: "gotojail",
        playerId: player.id,
        fromIndex,
        cellIndex: 10,
        days: player.stop,
        headline: msg,
      });
      return finishEvent(state);
    }
    case "park": {
      const msg = `${player.name} 在「${cell.name}」悠闲歇脚`;
      state.message = msg;
      pushLog(state, msg);
      return finishEvent(state);
    }
    case "casino": {
      const n = rand(state, 1, 6);
      const win = n * 500;
      player.money += win;
      const msg = `${player.name} 幸运骰掷出 ${n}，赢得 $${win}`;
      state.message = msg;
      pushLog(state, msg);
      emitEvent(state, {
        type: "bonus",
        playerId: player.id,
        cellIndex: cell.index,
        amount: win,
        headline: msg,
      });
      return finishEvent(state);
    }
    case "trip": {
      const days = rand(state, 1, 3);
      const cost = days * 1000;
      return requirePayment(state, {
        amount: cost,
        creditorId: null,
        kind: "tax",
        cellIndex: cell.index,
        label: `度假 ${days} 天，花费 $${cost}`,
        sideEffects: { stop: days },
      });
    }
    case "bonus": {
      const gain = 500 * rand(state, 1, 6);
      player.money += gain;
      const msg = `${player.name} 意外收获 $${gain}`;
      state.message = msg;
      pushLog(state, msg);
      emitEvent(state, {
        type: "bonus",
        playerId: player.id,
        cellIndex: cell.index,
        amount: gain,
        headline: msg,
      });
      return finishEvent(state);
    }
    default:
      return finishEvent(state);
  }
}

/* ====================== 策略估值与 AI 决策系统 ====================== */

function getAiProfile(player) {
  if (!player) return AI_PROFILES[0];
  return AI_PROFILES.find((p) => p.id === player.aiProfileId) || AI_PROFILES[0];
}

/** 估算场上对手单格最高租金威胁，用于动态保留现金 */
function maxOpponentRentThreat(state, playerId) {
  let maxRent = 0;
  for (const c of state.cells) {
    if (c.owner == null || c.owner === playerId) continue;
    const owner = state.players[c.owner];
    if (!owner || owner.bankrupt) continue;
    const r = rentOf(c, state);
    if (r > maxRent) maxRent = r;
  }
  return maxRent;
}

/**
 * 评估一块地契对指定玩家的战略价值（考虑同色垄断完成度、阻断对手垄断、车站/公用事业联动）
 */
export function evaluatePropertyStrategicValue(state, cell, playerId) {
  if (!isDeed(cell)) return 0;
  const base = deedWorth(cell);
  const profile = getAiProfile(state.players[playerId]);
  const drive = profile?.monopolyDrive || 1.3;

  if (cell.type === "property" && cell.group) {
    const mates = groupProperties(state, cell.group);
    const otherMates = mates.filter((c) => c.index !== cell.index);
    const myOwned = otherMates.filter((c) => c.owner === playerId).length;
    const enemyOwners = new Map();
    for (const m of otherMates) {
      if (m.owner != null && m.owner !== playerId && !state.players[m.owner]?.bankrupt) {
        enemyOwners.set(m.owner, (enemyOwners.get(m.owner) || 0) + 1);
      }
    }
    let factor = 1.0;
    // 买下即可集齐同色！
    if (otherMates.length > 0 && myOwned === otherMates.length) {
      factor = 1.45 * drive;
    } else if (myOwned > 0 && enemyOwners.size === 0) {
      factor = 1.18 * Math.sqrt(drive);
    } else if (myOwned > 0) {
      factor = 1.1;
    }
    // 阻断某位对手集齐同色
    for (const count of enemyOwners.values()) {
      if (otherMates.length > 0 && count === otherMates.length) {
        factor += 0.52;
      }
    }
    return Math.round(base * factor);
  }

  if (cell.type === "station") {
    const myStations = state.cells.filter(
      (c) => c.type === "station" && c.owner === playerId && c.index !== cell.index
    ).length;
    const mult = [1.05, 1.3, 1.6, 1.95][Math.min(3, myStations)];
    return Math.round(base * mult);
  }

  if (cell.type === "utility") {
    const myUtils = state.cells.filter(
      (c) => c.type === "utility" && c.owner === playerId && c.index !== cell.index
    ).length;
    return Math.round(base * (myUtils >= 1 ? 1.35 : 0.98));
  }

  return base;
}

export function aiShouldBuy(state, player, cell) {
  if (!player || !cell || player.money < cell.value) return false;
  const profile = getAiProfile(player);
  const threat = maxOpponentRentThreat(state, player.id);
  const strategic = evaluatePropertyStrategicValue(state, cell, player.id);
  const ratio = strategic / Math.max(1, cell.value);

  let reserve = profile.reserveBuy + Math.min(1400, Math.round(threat * 0.25));
  // 高战略价值地产（凑齐同色、卡对手脖子、多车站）允许压低现金储备果断拿下
  if (ratio >= 1.55) {
    reserve = Math.min(600, Math.round(reserve * 0.3));
  } else if (ratio >= 1.25) {
    reserve = Math.round(reserve * 0.65);
  }
  return player.money - cell.value >= reserve;
}

export function aiShouldUpgrade(state, player, cell) {
  if (!player || !cell || !canUpgrade(cell, state) || (cell.level || 0) >= MAX_BUILD_LEVEL) {
    return false;
  }
  const cost = upgradeCost(cell);
  if (player.money < cost) return false;
  const profile = getAiProfile(player);
  const threat = maxOpponentRentThreat(state, player.id);
  const fullGroup = ownsFullGroup(state, player.id, cell.group);
  const hotZone = ["orange", "red", "yellow", "green", "navy"].includes(cell.group);

  let reserve = profile.reserveBuild + Math.min(1200, Math.round(threat * 0.22));
  if (fullGroup) reserve = Math.round(reserve * 0.65);
  if (hotZone && (cell.level || 0) >= 2) reserve = Math.round(reserve * 0.8);
  return player.money - cost >= reserve;
}

function resolveProperty(state, cell) {
  const player = currentPlayer(state);

  if (cell.owner == null) {
    const canBuy = player.money >= cell.value;
    state.pendingDialog = {
      kind: "buy",
      title: "购买地产",
      text: `是否花费 $${cell.value} 购买「${cell.name}」？`,
      canConfirm: canBuy,
      cellIndex: cell.index,
    };
    if (player.isHuman && !player.auto) {
      state.phase = "dialog";
      state.message = state.pendingDialog.text;
      return state;
    }
    return confirmDialog(state, canBuy && aiShouldBuy(state, player, cell));
  }

  if (cell.owner === player.id) {
    if (!canUpgrade(cell, state) || cell.level >= MAX_BUILD_LEVEL) {
      const msg =
        cell.level >= MAX_BUILD_LEVEL
          ? `「${cell.name}」已是豪华酒店，无需扩建`
          : `停在自家产业「${cell.name}」`;
      state.message = msg;
      pushLog(state, msg);
      return finishEvent(state);
    }
    const cost = upgradeCost(cell);
    const canUp = player.money >= cost;
    const nextLabel = buildLevelLabel((cell.level || 0) + 1);
    state.pendingDialog = {
      kind: "upgrade",
      title: "扩建地产",
      text: `是否花费 $${cost} 将「${cell.name}」扩建为${nextLabel}？（当前：${buildLevelLabel(cell.level)}）`,
      canConfirm: canUp,
      cellIndex: cell.index,
    };
    if (player.isHuman && !player.auto) {
      state.phase = "dialog";
      state.message = state.pendingDialog.text;
      return state;
    }
    return confirmDialog(state, canUp && aiShouldUpgrade(state, player, cell));
  }

  // 付租
  const owner = state.players[cell.owner];
  if (owner.bankrupt) {
    cell.owner = null;
    cell.level = 0;
    return resolveProperty(state, cell);
  }
  const rent = rentOf(cell, state);
  return requirePayment(state, {
    amount: rent,
    creditorId: owner.id,
    kind: "rent",
    cellIndex: cell.index,
    label: `支付「${cell.name}」租金 $${rent} 给 ${owner.name}`,
  });
}

function resolveCard(state, deckKind = "chance") {
  const player = currentPlayer(state);
  const pool =
    deckKind === "fate"
      ? FATE_CARDS
      : deckKind === "chance"
        ? CHANCE_CARDS
        : CARDS;
  const card = pool[rand(state, 0, pool.length - 1)];
  const deckLabel = deckKind === "fate" ? "命运卡" : "机会卡";
  const fromIndex = player.position;
  const headline = `${player.name} 抽到${deckLabel}「${card.title || deckLabel}」：${card.text}`;
  state.message = headline;
  pushLog(state, headline);

  const sideEffects = {};
  if (card.jail > 0) {
    sideEffects.position = 10;
    sideEffects.stop = card.jail;
    state.pendingExtraTurn = false;
    player.doubles = 0;
  }

  emitEvent(state, {
    type: "card",
    deck: deckKind === "fate" ? "fate" : "chance",
    playerId: player.id,
    cellIndex: fromIndex,
    cardTitle: card.title || deckLabel,
    cardText: card.text,
    amount: card.money,
    jail: card.jail || 0,
    fromIndex,
    teleportTo: card.jail > 0 ? 10 : null,
    headline,
  });

  if (card.money >= 0) {
    player.money += card.money;
    applySideEffects(player, sideEffects);
    return afterMoneyChange(state);
  }
  return requirePayment(state, {
    amount: -card.money,
    creditorId: null,
    kind: "card_fine",
    cellIndex: fromIndex,
    label: card.text,
    sideEffects,
  });
}

function applySideEffects(player, sideEffects) {
  if (!sideEffects) return;
  if (sideEffects.position != null) player.position = sideEffects.position;
  if (sideEffects.stop != null) player.stop = sideEffects.stop;
}

/**
 * 需要支付一笔费用：现金足够则直接付；否则进入变卖凑钱
 */
function requirePayment(state, debt) {
  const player = currentPlayer(state);
  if (player.money >= debt.amount) {
    return settlePayment(state, debt);
  }
  state.pendingDebt = {
    amount: debt.amount,
    creditorId: debt.creditorId ?? null,
    kind: debt.kind || "debt",
    cellIndex: debt.cellIndex ?? player.position,
    label: debt.label,
    sideEffects: debt.sideEffects || null,
  };
  const msg = `${player.name} 现金不足，需凑齐 $${debt.amount}（${debt.label}）`;
  state.message = msg;
  pushLog(state, msg);

  if (player.isHuman && !player.auto) {
    state.phase = "raise";
    return state;
  }
  return autoRaiseFunds(state);
}

function settlePayment(state, debt) {
  const player = currentPlayer(state);
  const amount = debt.amount;
  if (player.money < amount) return state;
  const fromIndex = player.position;
  player.money -= amount;
  let owner = null;
  if (debt.creditorId != null) {
    owner = state.players[debt.creditorId];
    if (owner && !owner.bankrupt) owner.money += amount;
  }
  applySideEffects(player, debt.sideEffects);
  state.pendingDebt = null;
  const msg = `${player.name} ${debt.label}`;
  state.message = msg;
  pushLog(state, msg);

  if (debt.kind === "rent" && owner) {
    emitEvent(state, {
      type: "rent",
      playerId: player.id,
      creditorId: owner.id,
      cellIndex: debt.cellIndex ?? fromIndex,
      amount,
      headline: msg,
    });
  } else if (debt.kind === "tax") {
    emitEvent(state, {
      type: "tax",
      playerId: player.id,
      cellIndex: debt.cellIndex ?? fromIndex,
      amount: -amount,
      headline: msg,
    });
  }
  return afterMoneyChange(state);
}

/** 尝试用当前现金结清欠款 */
export function trySettleDebt(state) {
  const debt = state.pendingDebt;
  if (!debt || state.phase !== "raise") return state;
  const player = currentPlayer(state);
  if (player.money >= debt.amount) {
    return settlePayment(state, debt);
  }
  return state;
}

function canManageAssets(state, playerId) {
  if (!state || state.phase === "ended") return false;
  const p = state.players[playerId];
  if (!p || p.bankrupt) return false;
  if (state.phase === "raise") return state.turn === playerId;
  if (state.phase === "ready") return state.turn === playerId;
  return false;
}

/** 卖掉一级建筑给银行（半价） */
export function sellBuildingToBank(state, cellIndex) {
  const player = currentPlayer(state);
  if (!canManageAssets(state, player.id)) return state;
  const cell = state.cells[cellIndex];
  if (!cell || cell.owner !== player.id || cell.type !== "property") return state;
  if ((cell.level || 0) <= 0) return state;
  const price = buildingSellPrice(cell);
  const oldLevel = cell.level;
  cell.level -= 1;
  player.money += price;
  const what = oldLevel >= MAX_BUILD_LEVEL ? "酒店" : oldLevel === 3 ? "别墅" : "1 栋房子";
  const msg = `${player.name} 向银行拆售「${cell.name}」的${what}，回收 $${price}`;
  state.message = msg;
  pushLog(state, msg);
  emitEvent(state, {
    type: "sell",
    kind: "building",
    playerId: player.id,
    cellIndex,
    amount: price,
    level: cell.level,
    headline: msg,
  });
  return trySettleDebt(state);
}

/** 卖掉空地/车站/水电给银行（半价；须无建筑） */
export function sellLandToBank(state, cellIndex) {
  const player = currentPlayer(state);
  if (!canManageAssets(state, player.id)) return state;
  const cell = state.cells[cellIndex];
  if (!cell || cell.owner !== player.id || !isDeed(cell)) return state;
  if ((cell.level || 0) > 0) return state;
  const price = landSellPrice(cell);
  cell.owner = null;
  cell.level = 0;
  player.money += price;
  const msg = `${player.name} 向银行卖掉「${cell.name}」，回收 $${price}`;
  state.message = msg;
  pushLog(state, msg);
  emitEvent(state, {
    type: "sell",
    kind: "land",
    playerId: player.id,
    cellIndex,
    amount: price,
    headline: msg,
  });
  return trySettleDebt(state);
}

export function sellActionToBank(state, action) {
  if (!action) return state;
  if (action.kind === "building") return sellBuildingToBank(state, action.cellIndex);
  if (action.kind === "land") return sellLandToBank(state, action.cellIndex);
  return state;
}

/** 欠款时主动宣告破产 */
export function giveUpAndBankrupt(state) {
  if (state.phase !== "raise" || !state.pendingDebt) return state;
  const player = currentPlayer(state);
  const creditorId = state.pendingDebt.creditorId;
  state.pendingDebt = null;
  declareBankrupt(state, player, creditorId);
  return state.phase === "ended" ? state : finishEvent(state);
}

/** 评估变卖某项资产的战略损失（越小越优先变卖） */
function liquidationPainScore(state, playerId, action) {
  const cell = state.cells[action.cellIndex];
  if (!cell) return 0;
  if (action.kind === "building") {
    // 优先拆单处过高的非核心建筑，保留核心同色组基础建筑
    const full = cell.group && ownsFullGroup(state, playerId, cell.group);
    return action.price * (full ? 1.15 : 0.85);
  }
  // 卖地损失：破坏已集齐同色组代价最高；多座车站次之；孤立散地代价最低
  let penalty = action.price;
  if (cell.type === "property" && cell.group) {
    if (ownsFullGroup(state, playerId, cell.group)) penalty *= 2.6;
    else {
      const mates = groupProperties(state, cell.group);
      const myCount = mates.filter((c) => c.owner === playerId).length;
      if (myCount >= 2) penalty *= 1.55;
    }
  } else if (cell.type === "station") {
    const count = state.cells.filter((c) => c.type === "station" && c.owner === playerId).length;
    penalty *= 1 + count * 0.35;
  }
  return penalty;
}

/** AI/托管：按最小战略损失变卖直到凑齐或破产 */
export function autoRaiseFunds(state) {
  if (!state.pendingDebt) return state;
  state.phase = "raise";
  const player = currentPlayer(state);
  let guard = 0;
  while (
    state.pendingDebt &&
    player.money < state.pendingDebt.amount &&
    guard++ < 48
  ) {
    const actions = listBankSellActions(state, player.id);
    if (!actions.length) break;
    // 孤立低价值散地 vs 拆建筑：按战略损失排序，若无散地或拆建筑损失更低则先拆建筑
    const sorted = actions
      .slice()
      .sort((a, b) => liquidationPainScore(state, player.id, a) - liquidationPainScore(state, player.id, b));
    const pick = sorted[0];
    if (!pick) break;
    state = sellActionToBank(state, pick);
  }
  if (state.phase === "ended") return state;
  if (state.pendingDebt && player.money < state.pendingDebt.amount) {
    return giveUpAndBankrupt(state);
  }
  return trySettleDebt(state);
}

function playerAuctionCap(state, p, cell) {
  if (p.isHuman && !p.auto) {
    return Math.min(p.money - 800, Math.floor((cell.value || 0) * 0.75));
  }
  const profile = getAiProfile(p);
  const strategic = evaluatePropertyStrategicValue(state, cell, p.id);
  const threat = maxOpponentRentThreat(state, p.id);
  const ratio = strategic / Math.max(1, cell.value || 1);
  const reserve =
    ratio >= 1.5
      ? 700
      : Math.round(profile.reserveBuy * 0.8 + Math.min(1000, threat * 0.2));
  const maxWilling = Math.floor(strategic * profile.auctionRatio);
  return Math.min(p.money - reserve, maxWilling);
}

/** 拒买后进入竞拍：电脑按战略估值与性格加价竞拍 */
function runAuction(state, cell, skipId) {
  if (!cell || cell.owner != null) return finishEvent(state);
  let bid = Math.max(100, Math.floor((cell.value || 0) * 0.2));
  let winner = null;
  for (let round = 0; round < 10; round++) {
    let raised = false;
    for (let i = 0; i < state.players.length; i++) {
      const p = state.players[i];
      if (!p || p.bankrupt || p.id === skipId) continue;
      if (winner && winner.id === p.id) continue;
      const cap = playerAuctionCap(state, p, cell);
      if (cap < bid + 50) continue;
      bid = Math.min(cap, bid + 50 + rand(state, 20, 180));
      winner = p;
      raised = true;
    }
    if (!raised) break;
  }
  if (!winner) {
    const msg = `「${cell.name}」无人出价，流拍归还银行`;
    state.message = msg;
    pushLog(state, msg);
    emitEvent(state, {
      type: "auction_pass",
      cellIndex: cell.index,
      headline: msg,
    });
    return finishEvent(state);
  }
  winner.money -= bid;
  cell.owner = winner.id;
  cell.level = 0;
  const msg = `${winner.name} 在拍卖中以 $${bid} 竞得「${cell.name}」`;
  state.message = msg;
  pushLog(state, msg);
  emitEvent(state, {
    type: "auction",
    playerId: winner.id,
    cellIndex: cell.index,
    amount: -bid,
    headline: msg,
  });
  return finishEvent(state);
}

export function confirmDialog(state, yes) {
  const dlg = state.pendingDialog;
  state.pendingDialog = null;
  if (!dlg) return finishEvent(state);

  const player = currentPlayer(state);
  const cell = state.cells[dlg.cellIndex];

  if (!yes) {
    if (dlg.kind === "buy") {
      const preMsg = `${player.name} 放弃原价购买，「${cell.name}」进入竞拍`;
      pushLog(state, preMsg);
      return runAuction(state, cell, player.id);
    }
    const msg = `${player.name} 暂不扩建「${cell.name}」`;
    state.message = msg;
    pushLog(state, msg);
    return finishEvent(state);
  }

  if (dlg.kind === "buy") {
    if (player.money < cell.value) {
      state.message = "现金不足，无法购买";
      return finishEvent(state);
    }
    player.money -= cell.value;
    cell.owner = player.id;
    cell.level = 0;
    const msg = `${player.name} 花费 $${cell.value} 购入「${cell.name}」`;
    state.message = msg;
    pushLog(state, msg);
    emitEvent(state, {
      type: "buy",
      playerId: player.id,
      cellIndex: cell.index,
      amount: -cell.value,
      headline: msg,
    });
    return finishEvent(state);
  }

  if (dlg.kind === "upgrade") {
    const cost = upgradeCost(cell);
    if (
      !canUpgrade(cell, state) ||
      player.money < cost ||
      cell.level >= MAX_BUILD_LEVEL
    ) {
      state.message = "无法升级";
      return finishEvent(state);
    }
    player.money -= cost;
    cell.level += 1;
    const msg = `${player.name} 花费 $${cost} 将「${cell.name}」扩建为${buildLevelLabel(cell.level)}`;
    state.message = msg;
    pushLog(state, msg);
    emitEvent(state, {
      type: "upgrade",
      playerId: player.id,
      cellIndex: cell.index,
      level: cell.level,
      amount: -cost,
      headline: msg,
    });
    return finishEvent(state);
  }

  return finishEvent(state);
}

function afterMoneyChange(state) {
  checkBankrupt(state);
  if (state.phase === "ended") return state;
  return finishEvent(state);
}

function finishEvent(state) {
  checkBankrupt(state);
  if (state.phase === "ended") return state;
  const p = currentPlayer(state);
  if (state.pendingExtraTurn && p && !p.bankrupt && (p.stop || 0) <= 0) {
    state.pendingExtraTurn = false;
    state.phase = "ready";
    state.pendingDialog = null;
    state.pendingDebt = null;
    const extraMsg = `${p.name} 掷出对子，获得额外一回合！`;
    pushLog(state, extraMsg);
    state.message = state.lastHeadline
      ? `${state.lastHeadline} · ${extraMsg}`
      : extraMsg;
    emitEvent(state, {
      type: "doubles_again",
      playerId: p.id,
      cellIndex: p.position,
      headline: extraMsg,
    });
    return state;
  }
  state.pendingExtraTurn = false;
  return advanceTurn(state);
}

/** 现金为负时破产；税费/卡牌等无债权人则地产充公 */
function checkBankrupt(state) {
  const player = currentPlayer(state);
  if (!player || player.bankrupt) return;
  if (player.money >= 0) return;
  declareBankrupt(state, player, null);
}

/**
 * 宣告破产。
 * @param {number|null} creditorId 债权人（付不起租金时地产过户给对方）；null 则充公
 */
function declareBankrupt(state, player, creditorId) {
  if (!player || player.bankrupt) return;
  player.bankrupt = true;
  player.stop = 0;
  player.money = 0;

  const creditor =
    creditorId != null && !state.players[creditorId]?.bankrupt
      ? state.players[creditorId]
      : null;
  let transferred = 0;
  state.cells.forEach((c) => {
    if (c.owner !== player.id) return;
    if (creditor) {
      c.owner = creditor.id;
      transferred += 1;
    } else {
      c.owner = null;
      c.level = 0;
    }
  });

  const msg = creditor
    ? `${player.name} 破产离场，名下 ${transferred} 处产业归 ${creditor.name}`
    : `${player.name} 破产离场，名下地产归还银行`;
  state.message = msg;
  pushLog(state, msg);
  emitEvent(state, {
    type: "bankrupt",
    playerId: player.id,
    creditorId: creditor?.id ?? null,
    headline: msg,
  });

  const alive = activePlayers(state);
  if (alive.length <= 1) {
    state.phase = "ended";
    state.winner = alive[0] || null;
    const winMsg = state.winner
      ? `${state.winner.name} 赢得世界之旅大富翁桂冠！`
      : "对局结束";
    state.message = winMsg;
    pushLog(state, winMsg);
    if (state.winner) {
      emitEvent(state, {
        type: "win",
        playerId: state.winner.id,
        headline: winMsg,
      });
    }
  }
}

export function shouldAutoAct(state) {
  const p = currentPlayer(state);
  if (!p || p.bankrupt || state.phase === "ended") return false;
  if (state.phase === "dialog") return !p.isHuman || p.auto;
  if (state.phase === "raise") return !p.isHuman || p.auto;
  if (state.phase === "ready") return !p.isHuman || p.auto;
  return false;
}

export function autoAct(state) {
  if (state.phase === "raise") {
    return autoRaiseFunds(state);
  }
  if (state.phase === "dialog") {
    const dlg = state.pendingDialog;
    if (!dlg) return finishEvent(state);
    const p = currentPlayer(state);
    const cell = state.cells[dlg.cellIndex];
    if (dlg.kind === "buy") {
      return confirmDialog(state, dlg.canConfirm && aiShouldBuy(state, p, cell));
    }
    if (dlg.kind === "upgrade") {
      return confirmDialog(state, dlg.canConfirm && aiShouldUpgrade(state, p, cell));
    }
    return confirmDialog(state, false);
  }
  return state;
}

export function setAllHumanAuto(state, on) {
  state.players.forEach((p) => {
    if (p.isHuman) p.auto = on;
  });
  return state;
}

export function deedWorth(cell) {
  if (!isDeed(cell)) return 0;
  let v = cell.value || 0;
  if (cell.type === "property") v += (cell.level || 0) * upgradeCost(cell);
  return v;
}

/**
 * 玩家间交易：give 为 from 出让的格子，take 为对方出让的格子，
 * cashFrom 为 from 付给对方的现金，cashTo 为对方付给 from 的现金（可选）。
 */
export function tryTrade(state, { fromId, toId, give = [], take = [], cashFrom = 0, cashTo = 0 }) {
  const from = state.players[fromId];
  const to = state.players[toId];
  if (!from || !to || from.bankrupt || to.bankrupt || fromId === toId) {
    return { ok: false, reason: "无法与该玩家交易" };
  }
  const payOut = Math.max(0, Math.floor(Number(cashFrom) || 0));
  const payIn = Math.max(0, Math.floor(Number(cashTo) || 0));
  if (from.money < payOut) return { ok: false, reason: "你的现金不足" };
  if (to.money < payIn) return { ok: false, reason: "对方现金不足" };
  for (const i of give) {
    if (!state.cells[i] || state.cells[i].owner !== fromId) {
      return { ok: false, reason: "所选产业不属于你" };
    }
  }
  for (const i of take) {
    if (!state.cells[i] || state.cells[i].owner !== toId) {
      return { ok: false, reason: "对方没有该产业" };
    }
  }
  if (!give.length && !take.length && payOut <= 0 && payIn <= 0) {
    return { ok: false, reason: "请选择要交换的产业或现金" };
  }

  from.money = from.money - payOut + payIn;
  to.money = to.money + payOut - payIn;
  for (const i of give) state.cells[i].owner = toId;
  for (const i of take) state.cells[i].owner = fromId;
  const bits = [];
  if (give.length) bits.push(`出让 ${give.map((i) => state.cells[i].name).join("、")}`);
  if (take.length) bits.push(`换得 ${take.map((i) => state.cells[i].name).join("、")}`);
  if (payOut) bits.push(`支付 $${payOut}`);
  if (payIn) bits.push(`收现 $${payIn}`);
  const msg = `${from.name} 与 ${to.name} 达成交易：${bits.join("，")}`;
  state.message = msg;
  pushLog(state, msg);
  emitEvent(state, {
    type: "trade",
    playerId: fromId,
    partnerId: toId,
    give: [...give],
    take: [...take],
    cashFrom: payOut,
    cashTo: payIn,
    headline: msg,
  });
  return { ok: true };
}

export function tradeNetFor(state, offer, whoId) {
  const giveVal = (offer.give || []).reduce((s, i) => s + deedWorth(state.cells[i]), 0);
  const takeVal = (offer.take || []).reduce((s, i) => s + deedWorth(state.cells[i]), 0);
  const cashOut = Math.max(0, Math.floor(Number(offer.cashFrom) || 0));
  const cashIn = Math.max(0, Math.floor(Number(offer.cashTo) || 0));
  const netCashToPartner = cashOut - cashIn;
  if (whoId === offer.toId) return giveVal + netCashToPartner - takeVal;
  return takeVal - giveVal - netCashToPartner;
}

function countFullGroups(cells, playerId) {
  const groups = new Set(cells.filter((c) => c.type === "property" && c.group).map((c) => c.group));
  let count = 0;
  for (const g of groups) {
    const list = cells.filter((c) => c.type === "property" && c.group === g);
    if (list.length > 0 && list.every((c) => c.owner === playerId)) count++;
  }
  return count;
}

/**
 * 策略交易评估：考虑同色组垄断溢价与防套利保护
 */
export function aiAcceptsTrade(state, offer) {
  const ai = state.players[offer.toId];
  if (!ai || ai.bankrupt) return false;
  const cashToFrom = Math.max(0, Math.floor(Number(offer.cashTo) || 0));
  const cashFromProposer = Math.max(0, Math.floor(Number(offer.cashFrom) || 0));
  if (cashToFrom > 0 && ai.money - cashToFrom < 1500) return false;

  const profile = getAiProfile(ai);

  // 评估 AI 收到与失去地契的战略价值
  const gainStrategic = (offer.give || []).reduce(
    (s, idx) => s + evaluatePropertyStrategicValue(state, state.cells[idx], ai.id),
    0
  );
  const loseStrategic = (offer.take || []).reduce(
    (s, idx) => s + evaluatePropertyStrategicValue(state, state.cells[idx], ai.id),
    0
  );

  // 模拟交易后双方同色垄断组数变化，防止玩家按原价白嫖关键拼图
  const beforeAiGroups = countFullGroups(state.cells, ai.id);
  const beforeFromGroups = countFullGroups(state.cells, offer.fromId);
  const simCells = state.cells.map((c) => ({ ...c }));
  for (const idx of offer.give || []) if (simCells[idx]) simCells[idx].owner = ai.id;
  for (const idx of offer.take || []) if (simCells[idx]) simCells[idx].owner = offer.fromId;
  const afterAiGroups = countFullGroups(simCells, ai.id);
  const afterFromGroups = countFullGroups(simCells, offer.fromId);

  const aiMonopolyDelta = afterAiGroups - beforeAiGroups;
  const proposerMonopolyDelta = afterFromGroups - beforeFromGroups;

  let requiredMargin = profile?.tradeMargin ?? 0;
  // 若此交易帮对方凑齐新同色组，而 AI 自身没有凑齐新同色组，要求至少 35% 战略溢价
  if (proposerMonopolyDelta > aiMonopolyDelta) {
    const takenFace = (offer.take || []).reduce((s, idx) => s + deedWorth(state.cells[idx]), 0);
    requiredMargin += Math.max(500, Math.round(takenFace * 0.35));
  }
  // 若此交易破坏 AI 已集齐的同色组，大幅提高门槛
  if (aiMonopolyDelta < 0) {
    requiredMargin += 1200;
  }

  const strategicNet = gainStrategic + (cashFromProposer - cashToFrom) - loseStrategic;
  return strategicNet >= requiredMargin;
}
