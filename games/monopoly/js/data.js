/**
 * 环线大富翁数据。地图在 maps.js，开局前用 useMap 切换。
 * 玩法骨架参考 HumanSean/javascript-monopoly（ISC）
 */

import { MAPS } from "./maps.js";

export { MAPS };

let activeMap = MAPS[0];

/** 当前地图的 40 格。引擎按这个现绑来开局。 */
export let BOARD = activeMap.cells;

export function useMap(id) {
  activeMap = MAPS.find((map) => map.id === id) || MAPS[0];
  BOARD = activeMap.cells;
  return activeMap;
}

export function getActiveMap() {
  return activeMap;
}

export const CELL_COUNT = 40;

/** 棋子配色与经典造型（车 / 帽 / 犬 / 船） */
export const TOKEN_PRESETS = [
  { id: "red", color: "#e0483e", accent: "#ffd0c8", shape: "round", label: "老爷车" },
  { id: "blue", color: "#3b7dd8", accent: "#c4defb", shape: "triangle", label: "绅士帽" },
  { id: "green", color: "#2fa36b", accent: "#c8eed8", shape: "square", label: "苏格兰犬" },
  { id: "gold", color: "#d99b26", accent: "#fff3c4", shape: "star", label: "远洋轮" },
];

export const AI_NAMES = ["艾米", "鲍勃", "卡罗"];

/** 不同 AI 的策略性格 */
export const AI_PROFILES = [
  {
    id: "conservative",
    title: "稳健理财",
    reserveBuy: 2200,
    reserveBuild: 1800,
    auctionRatio: 0.88,
    monopolyDrive: 1.25,
    tradeMargin: 80,
  },
  {
    id: "tycoon",
    title: "地产大亨",
    reserveBuy: 1400,
    reserveBuild: 1100,
    auctionRatio: 1.05,
    monopolyDrive: 1.45,
    tradeMargin: -120,
  },
  {
    id: "raider",
    title: "竞拍猎手",
    reserveBuy: 1700,
    reserveBuild: 1400,
    auctionRatio: 1.15,
    monopolyDrive: 1.35,
    tradeMargin: 0,
  },
];

export const GROUP_ORDER = ["brown", "sky", "pink", "orange", "red", "yellow", "green", "navy"];

export const GROUP_LABELS = {
  brown: "棕组",
  sky: "浅蓝",
  pink: "粉组",
  orange: "橙组",
  red: "红组",
  yellow: "黄组",
  green: "绿组",
  navy: "深蓝",
};

export const GROUP_COLORS = {
  brown: "#8d6e63",
  sky: "#29b6f6",
  pink: "#ec407a",
  orange: "#ff9800",
  red: "#e53935",
  yellow: "#e6b800",
  green: "#43a047",
  navy: "#283593",
};

/** 机会卡（偏旅途奇遇、商业机会与调度） */
export const CHANCE_CARDS = [
  { title: "头等舱升舱红利", text: "旅行社贵宾返利，获得 $2000", money: 2000, jail: 0 },
  { title: "跨国贸易分红", text: "沿途商号结算分红，获得 $3000", money: 3000, jail: 0 },
  { title: "街头导览打赏", text: "为游客指路获好评，导游小费收入 $800", money: 800, jail: 0 },
  { title: "旅途拾金不昧", text: "归还失主皮箱，获赠谢礼 $1200", money: 1200, jail: 0 },
  { title: "古董集市淘货", text: "转手纪念邮册，净赚 $1500", money: 1500, jail: 0 },
  { title: "环球航线超支", text: "改签豪华游轮舱位，花费 $2000", money: -2000, jail: 0 },
  { title: "行李超重补票", text: "托运纪念品超重，支付 $900", money: -900, jail: 0 },
  { title: "通讯漫游账单", text: "换新通讯设备与漫游费，花费 $1300", money: -1300, jail: 0 },
  { title: "超速罚单", text: "沿海公路超速行驶：罚款 $2000，暂停 2 天", money: -2000, jail: 2 },
  { title: "签证延期核验", text: "证件过期被勒令前往暂停格等候 2 天", money: 0, jail: 2 },
  { title: "风平浪静", text: "晴空万里，在甲板上喝了杯咖啡，无事发生", money: 0, jail: 0 },
];

/** 命运卡（偏命运转折、税务稽查与意外得失） */
export const FATE_CARDS = [
  { title: "慈善表彰奖金", text: "扶老奶奶过马路，市政厅奖励 $1000", money: 1000, jail: 0 },
  { title: "幸运博物彩券", text: "旅行纪念彩券中头奖，获得 $2500", money: 2500, jail: 0 },
  { title: "学术考察津贴", text: "地理学会奖学金到账 $3000", money: 3000, jail: 0 },
  { title: "跳蚤市场闲置", text: "卖掉旧望远镜，赚了 $500", money: 500, jail: 0 },
  { title: "遭遇扒手", text: "热闹车站失窃，损失 $2600", money: -2600, jail: 0 },
  { title: "急诊医疗账单", text: "水土不服看急诊，医院账单 $800", money: -800, jail: 0 },
  { title: "护照遗失补办", text: "领事馆加急补办证件，花费 $1000", money: -1000, jail: 0 },
  { title: "剧院夜场门票", text: "观赏当地歌剧，花费 $400", money: -400, jail: 0 },
  { title: "税务稽查", text: "漏报通关关税：罚款 $1000，暂停 1 天", money: -1000, jail: 1 },
  { title: "违建整顿", text: "地产修缮违规查处：罚款 $1000，暂停 2 天", money: -1000, jail: 2 },
];

/** 保留 CARDS 合集导出以向后兼容 */
export const CARDS = [...CHANCE_CARDS, ...FATE_CARDS];

export const MAX_BUILD_LEVEL = 4; // 1 栋小屋 / 2 栋洋房 / 3 栋花园别墅 / 第 4 级为大酒店

/** 国家地产租金系数：空地 / 1栋 / 2栋 / 别墅 / 酒店 */
export const PROPERTY_RENT_FACTORS = [0.25, 0.55, 0.95, 1.5, 2.8];

export function isDeed(cell) {
  return cell && (cell.type === "property" || cell.type === "station" || cell.type === "utility");
}

/** 同色组全部地产 */
export function groupProperties(state, group) {
  if (!state || !group) return [];
  return state.cells.filter((c) => c.type === "property" && c.group === group);
}

/** 某玩家在某色组拥有的数量与总数 */
export function groupOwnership(state, playerId, group) {
  const cells = groupProperties(state, group);
  const owned = playerId == null ? 0 : cells.filter((c) => c.owner === playerId).length;
  return { owned, total: cells.length, full: cells.length > 0 && owned === cells.length };
}

/** 是否集齐某一色组（空地租金翻倍） */
export function ownsFullGroup(state, playerId, group) {
  return groupOwnership(state, playerId, group).full;
}

export function canUpgrade(cell, _state = null) {
  // 不强制集齐同色才能盖房（缩短残局）；玩家间交易另见 tryTrade
  return !!(cell && cell.type === "property");
}

export function stationRentByCount(count) {
  const n = Math.max(1, Math.min(4, count || 1));
  return 250 * n * n;
}

export function rentOf(cell, state) {
  if (!cell) return 0;
  if (cell.type === "property") {
    const level = cell.level || 0;
    let rent = Math.round(
      cell.value * PROPERTY_RENT_FACTORS[Math.min(level, MAX_BUILD_LEVEL)]
    );
    // 集齐同色且尚未盖房：空地租金 ×2（经典大富翁）
    if (
      level === 0 &&
      state &&
      ownsFullGroup(state, cell.owner, cell.group)
    ) {
      rent *= 2;
    }
    return rent;
  }
  if (cell.type === "station" && state) {
    const owned = state.cells.filter(
      (c) => c.type === "station" && c.owner === cell.owner
    ).length;
    return stationRentByCount(Math.max(1, owned));
  }
  if (cell.type === "utility") {
    const owned =
      state && cell.owner != null
        ? state.cells.filter((c) => c.type === "utility" && c.owner === cell.owner).length
        : 1;
    return Math.round(cell.value * (owned >= 2 ? 0.65 : 0.4));
  }
  return 0;
}

export function upgradeCost(cell) {
  return Math.round(cell.value / 2);
}

/** 卖给银行的折旧比例（半价回收，避免原价套利） */
export const BANK_BUYBACK_RATE = 0.5;

/** 卖掉一级建筑（房子/酒店）回收价 */
export function buildingSellPrice(cell) {
  return Math.round(upgradeCost(cell) * BANK_BUYBACK_RATE);
}

/** 卖掉空地/车站/水电回收价（须先拆完建筑） */
export function landSellPrice(cell) {
  return Math.round((cell.value || 0) * BANK_BUYBACK_RATE);
}

export function buildLevelLabel(level) {
  if (!level) return "空地";
  if (level === 1) return "1 栋小屋";
  if (level === 2) return "2 栋洋房";
  if (level === 3) return "花园别墅";
  return "豪华酒店";
}

/** 计算玩家总资产（现金 + 名下地产及建筑原值） */
export function playerNetWorth(state, playerId) {
  const player = state?.players?.[playerId];
  if (!player || player.bankrupt) return 0;
  let total = player.money || 0;
  for (const cell of state.cells) {
    if (cell.owner !== playerId || !isDeed(cell)) continue;
    total += cell.value || 0;
    if (cell.type === "property") {
      total += (cell.level || 0) * upgradeCost(cell);
    }
  }
  return total;
}

/** 列出某玩家可向银行变卖的操作 */
export function listBankSellActions(state, playerId) {
  const actions = [];
  state.cells.forEach((cell) => {
    if (cell.owner !== playerId || !isDeed(cell)) return;
    if ((cell.level || 0) > 0 && cell.type === "property") {
      const price = buildingSellPrice(cell);
      const label =
        (cell.level || 0) >= MAX_BUILD_LEVEL
          ? "拆售酒店"
          : (cell.level || 0) === 3
            ? "降级别墅"
            : "拆售 1 级";
      actions.push({
        cellIndex: cell.index,
        kind: "building",
        name: cell.name,
        group: cell.group || null,
        detail: `${buildLevelLabel(cell.level)} → ${buildLevelLabel(cell.level - 1)}`,
        label,
        price,
      });
    } else if ((cell.level || 0) === 0) {
      actions.push({
        cellIndex: cell.index,
        kind: "land",
        name: cell.name,
        group: cell.group || null,
        detail: "地契归还银行",
        label: "卖掉地产",
        price: landSellPrice(cell),
      });
    }
  });
  actions.sort((a, b) => b.price - a.price);
  return actions;
}

/**
 * 生成地契卡展示数据（与对局公式一致）
 */
export function getDeedCard(cell, state) {
  if (!isDeed(cell)) return null;

  const houseCost = upgradeCost(cell);
  const groupInfo =
    cell.group && state ? groupOwnership(state, cell.owner, cell.group) : null;
  const base = {
    index: cell.index,
    name: cell.name,
    motif: cell.motif || null,
    icon: cell.mark || "",
    type: cell.type,
    group: cell.group || null,
    groupLabel: cell.group ? GROUP_LABELS[cell.group] || cell.group : null,
    groupColor: cell.group ? GROUP_COLORS[cell.group] : null,
    groupInfo,
    price: cell.value,
    ownerId: cell.owner,
    level: cell.level || 0,
    currentRent: cell.owner != null ? rentOf(cell, state) : 0,
  };

  if (cell.type === "property") {
    const rents = PROPERTY_RENT_FACTORS.map((f) => Math.round(cell.value * f));
    const fullGroupDouble = groupInfo?.full && (cell.level || 0) === 0;
    return {
      ...base,
      kindLabel: "城市地产契",
      fullGroupDouble,
      rows: [
        {
          label: fullGroupDouble ? "空地租金（同色翻倍）" : "空地租金",
          value: fullGroupDouble ? rents[0] * 2 : rents[0],
          level: 0,
        },
        { label: "1 栋小屋", value: rents[1], level: 1 },
        { label: "2 栋洋房", value: rents[2], level: 2 },
        { label: "花园别墅（3 级）", value: rents[3], level: 3 },
        { label: "豪华酒店（满级）", value: rents[4], level: 4 },
      ],
      costs: [
        { label: "地契原价", value: cell.value },
        { label: "每级营造费", value: houseCost },
        { label: "银行回收建筑", value: buildingSellPrice(cell) },
        { label: "银行回收空地", value: landSellPrice(cell) },
      ],
      note: "停在自家地产上可扩建升级；集齐同色地产时，未建房空地租金翻倍。向银行变卖按 50% 折旧回收，须先拆建筑再卖地。",
    };
  }

  if (cell.type === "station") {
    const stationOwned =
      state && cell.owner != null
        ? state.cells.filter((c) => c.type === "station" && c.owner === cell.owner).length
        : 0;
    return {
      ...base,
      kindLabel: "枢纽车站契",
      stationOwned,
      rows: [
        { label: "持有 1 座车站", value: stationRentByCount(1), level: 1 },
        { label: "持有 2 座车站", value: stationRentByCount(2), level: 2 },
        { label: "持有 3 座车站", value: stationRentByCount(3), level: 3 },
        { label: "持有 4 座车站", value: stationRentByCount(4), level: 4 },
      ],
      costs: [
        { label: "地契原价", value: cell.value },
        { label: "银行回收价", value: landSellPrice(cell) },
      ],
      note: "铁路枢纽联动计费，名下车站越多票价越高。向银行变卖按 50% 折旧回收。",
    };
  }

  const utilOwned =
    state && cell.owner != null
      ? state.cells.filter((c) => c.type === "utility" && c.owner === cell.owner).length
      : 0;
  return {
    ...base,
    kindLabel: "公用事业契",
    utilOwned,
    rows: [
      { label: "持有 1 处事业", value: Math.round(cell.value * 0.4), level: 1 },
      { label: "集齐 2 处事业", value: Math.round(cell.value * 0.65), level: 2 },
    ],
    costs: [
      { label: "特许经营价", value: cell.value },
      { label: "银行回收价", value: landSellPrice(cell) },
    ],
    note: "他人停留时收取公用事业使用费；集齐两处公用事业时费率提升。向银行变卖按 50% 回收。",
  };
}
