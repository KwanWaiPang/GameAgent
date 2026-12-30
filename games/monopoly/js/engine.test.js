import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAPS,
  useMap,
  rentOf,
  upgradeCost,
  getDeedCard,
  playerNetWorth,
} from "./data.js";
import {
  createInitialState,
  applyDiceMove,
  confirmDialog,
  sellBuildingToBank,
  sellLandToBank,
  tryTrade,
  aiAcceptsTrade,
  evaluatePropertyStrategicValue,
  willTripleDoublesJail,
  shouldAutoAct,
  autoAct,
  rollDicePair,
  drainEvents,
} from "./engine.js";

function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test("三张地图均为 40 格且关键槽位一致", () => {
  for (const map of MAPS) {
    useMap(map.id);
    assert.equal(map.cells.length, 40);
    assert.equal(map.cells[0].type, "go");
    assert.equal(map.cells[10].type, "jail");
    assert.equal(map.cells[20].type, "park");
    assert.equal(map.cells[30].type, "gotojail");
  }
  useMap("world");
});

test("买地、升级、同色翻倍租金与半价变卖", () => {
  const state = createInitialState({
    startMoney: 15000,
    humanCount: 1,
    aiCount: 1,
    rng: mulberry32(42),
  });

  // 玩家 0 走到第 3 格（墨西哥，$800，brown 组）
  applyDiceMove(state, { a: 1, b: 2, sum: 3 });
  assert.equal(state.phase, "dialog");
  assert.equal(state.pendingDialog.kind, "buy");
  confirmDialog(state, true);
  assert.equal(state.cells[3].owner, 0);
  assert.equal(state.players[0].money, 14200);

  // 未集齐同色时，空地租金 = 800 * 0.25 = 200
  assert.equal(rentOf(state.cells[3], state), 200);

  // 集齐同色（古巴 1 + 墨西哥 3）后，空地租金翻倍 = 400
  state.cells[1].owner = 0;
  assert.equal(rentOf(state.cells[3], state), 400);

  // 地契卡展示同步反映同色翻倍
  const deed = getDeedCard(state.cells[3], state);
  assert.equal(deed.fullGroupDouble, true);
  assert.equal(deed.rows[0].value, 400);

  // 扩建一级后按建筑等级计租，且可向银行半价拆售
  state.turn = 0;
  state.phase = "ready";
  state.cells[3].level = 2;
  const beforeWorth = playerNetWorth(state, 0);
  assert.equal(beforeWorth, 14200 + 600 + 800 + 2 * upgradeCost(state.cells[3]));
  sellBuildingToBank(state, 3);
  assert.equal(state.cells[3].level, 1);
  assert.equal(state.players[0].money, 14200 + 200);
  sellBuildingToBank(state, 3);
  sellLandToBank(state, 3);
  assert.equal(state.cells[3].owner, null);
});

test("对子可再掷，连续三次对子强制入暂停格且记录传送事件", () => {
  const state = createInitialState({
    startMoney: 15000,
    humanCount: 2,
    aiCount: 0,
    rng: mulberry32(9),
  });

  // 第一次对子 (1+1=2 -> 命运格或普通格；用 2+2=4 所得税)
  applyDiceMove(state, { a: 2, b: 2, sum: 4 });
  assert.equal(state.turn, 0, "对子后应保留当前玩家回合");
  assert.equal(state.players[0].doubles, 1);

  // 第二次对子 (1+1=2 -> 阿根廷 6，买下)
  applyDiceMove(state, { a: 1, b: 1, sum: 2 });
  confirmDialog(state, true);
  assert.equal(state.turn, 0);
  assert.equal(state.players[0].doubles, 2);

  // 第三次对子预判为 true，执行后直接进 10 号暂停格并轮换到下一玩家
  assert.equal(willTripleDoublesJail(state, { a: 3, b: 3, sum: 6 }), true);
  const { lastSeq } = drainEvents(state, 0);
  applyDiceMove(state, { a: 3, b: 3, sum: 6 });
  assert.equal(state.players[0].position, 10);
  assert.ok(state.players[0].stop >= 2);
  assert.equal(state.turn, 1);
  const { events } = drainEvents(state, lastSeq);
  assert.ok(events.some((e) => e.type === "jail" && e.reason === "triple_doubles"));
});

test("机会卡与命运卡独立抽取并保留事件标题不被回合切换吞没", () => {
  const state = createInitialState({
    startMoney: 15000,
    humanCount: 2,
    aiCount: 0,
    rng: mulberry32(15),
  });
  // 1+1=2 落到第 2 格「命运」
  applyDiceMove(state, { a: 1, b: 1, sum: 2 });
  const { events } = drainEvents(state, 0);
  const cardEvt = events.find((e) => e.type === "card");
  assert.ok(cardEvt, "应产出卡牌事件");
  assert.equal(cardEvt.deck, "fate");
  assert.ok(state.message.includes("命运卡"), "回合提示应保留刚发生的命运卡摘要");
});

test("AI 具备同色垄断估值意识，拒绝被玩家原价套利关键拼图", () => {
  const state = createInitialState({
    startMoney: 15000,
    humanCount: 1,
    aiCount: 1,
    rng: mulberry32(21),
  });
  // 玩家拥有 sky 组 6 和 8，只差 9（美国，$1400）即可集齐同色；AI 持有 9
  state.cells[6].owner = 0;
  state.cells[8].owner = 0;
  state.cells[9].owner = 1;
  // 玩家拿一块孤立的 11（荷兰，$1600）想平换 9（账面 $1600 > $1400，旧 AI 会傻傻同意）
  state.cells[11].owner = 0;

  const cheapSnipe = {
    fromId: 0,
    toId: 1,
    give: [11],
    take: [9],
    cashFrom: 0,
  };
  assert.equal(
    aiAcceptsTrade(state, cheapSnipe),
    false,
    "AI 应识别出该交易帮玩家凑齐同色组并拒绝低溢价交换"
  );

  // 玩家补足合理溢价现金后，AI 才会接受并达成交易
  const fairOffer = {
    fromId: 0,
    toId: 1,
    give: [11],
    take: [9],
    cashFrom: 1400,
  };
  assert.equal(aiAcceptsTrade(state, fairOffer), true);
  const res = tryTrade(state, fairOffer);
  assert.equal(res.ok, true);
  assert.equal(state.cells[9].owner, 0);
  assert.equal(state.cells[11].owner, 1);

  // 同时验证战略估值：凑齐同色的最后一块地战略价值显著高于地契原价
  state.cells[16].owner = 1;
  state.cells[18].owner = 1;
  const keyVal = evaluatePropertyStrategicValue(state, state.cells[19], 1);
  assert.ok(keyVal > state.cells[19].value * 1.6);
});

test("全 AI 多人对局可稳定推进且现金始终非负", () => {
  const rng = mulberry32(108);
  const state = createInitialState({
    startMoney: 12000,
    humanCount: 0,
    aiCount: 3,
    rng,
  });
  let steps = 0;
  while (state.phase !== "ended" && steps++ < 2500) {
    assert.equal(shouldAutoAct(state), true);
    if (state.phase === "ready") {
      applyDiceMove(state, rollDicePair(rng));
    } else {
      autoAct(state);
    }
    for (const p of state.players) {
      assert.ok(p.money >= 0, `${p.name} 现金不应为负数`);
    }
  }
  assert.ok(steps > 10);
});
