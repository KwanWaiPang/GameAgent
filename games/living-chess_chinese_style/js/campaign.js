// Five-general campaign progression & unlockable checkmate finishing moves
import { L } from "./i18n.js";

export const GENERALS = [
  null,
  {
    id: 1,
    piece: "p",
    level: 1,
    reward: "terracotta",
    name: ["陆远", "Lu Yuan"],
    title: ["新募校尉", "the Recruit"],
    quote: [
      "「兵书刚翻过三页，将军手下留情。」",
      "“I read three pages of Sun Tzu last night. Go easy on me.”",
    ],
    defeat: [
      "「末将心服口服，这一战学到了不少！」",
      "“Was that decent? I think I almost held the line!”",
    ],
    portraitKey: "m_p_b",
  },
  {
    id: 2,
    piece: "n",
    level: 2,
    reward: "thunder",
    name: ["霍猛", "Huo Meng"],
    title: ["铁骑先锋", "the Vanguard"],
    quote: [
      "「先冲阵，后思量！铁蹄所向皆坦途。」",
      "“I charge first and read the terrain later.”",
    ],
    defeat: [
      "「战马早嗅到了伏兵，偏偏我没听它的。」",
      "“My warhorse saw the ambush. I did not.”",
    ],
    portraitKey: "m_n_b",
  },
  {
    id: 3,
    piece: "b",
    level: 3,
    reward: "blades",
    name: ["沈无声", "Shen Wusheng"],
    title: ["羽扇暗探", "the Whisperer"],
    quote: [
      "「将军下一手落子，在下早已推演三巡。」",
      "“I heard your next move before your hand reached the piece.”",
    ],
    defeat: [
      "「妙算终有一失……且歇片刻。」",
      "“Silence at last. Well played, Commander.”",
    ],
    portraitKey: "m_b_b",
  },
  {
    id: 4,
    piece: "r",
    level: 4,
    reward: "legion",
    name: ["岳镇", "Yue Zhen"],
    title: ["镇关重将", "the Gatekeeper"],
    quote: [
      "「百年雄关铜墙铁壁，未曾放过半步敌骑。」",
      "“No banner has crossed my fortress gate in a hundred years.”",
    ],
    defeat: [
      "「关门已开，将军请过。」",
      "“The fortress gate stands open. March on.”",
    ],
    portraitKey: "m_r_b",
  },
  {
    id: 5,
    piece: "k",
    level: 5,
    reward: "dawn",
    name: ["玄武王", "King Xuanwu"],
    title: ["玄甲霸主", "Sovereign of Obsidian"],
    quote: [
      "「晓光破云之时，唯有玄甲之冕长存。」",
      "“Only one imperial crown will stand at dawn. Mine.”",
    ],
    defeat: [
      "「天命既移……便让晨光洒满雄关罢。」",
      "“Then let the morning sun rise over the pass.”",
    ],
    portraitKey: "m_k_b",
  },
];

export const FINISHERS = {
  auto: {
    name: ["天命归属", "Heaven or Abyss"],
    desc: ["白玉金柱裁决 / 玄墨深渊封印", "Imperial light for Jade, Abyssal seal for Obsidian"],
  },
  surrender: {
    name: ["解甲归降", "The Surrender"],
    desc: ["败王垂剑伏地，偃旗息鼓", "The defeated Emperor kneels and yields the crown"],
  },
  terracotta: {
    name: ["陶俑碎甲", "Shattered Terracotta"],
    desc: ["帝王化作古陶兵俑，烈光裂体粉碎", "Petrifies into ancient terracotta and shatters apart"],
  },
  thunder: {
    name: ["九霄惊雷", "Heavenly Thunder"],
    desc: ["乌云压关，数道苍金天雷贯顶而下", "Storm clouds summon forked lightning across the pass"],
  },
  blades: {
    name: ["万剑归宗", "Ring of Ten Thousand Blades"],
    desc: ["九柄青铜玉剑悬空成阵，齐贯中宫", "Nine floating celestial swords converge in a strike"],
  },
  legion: {
    name: ["英魂归阵", "March of the Fallen"],
    desc: ["战殁石俑破雾重临，列阵合围败王", "Spectral stone statues rise to encircle the fallen king"],
  },
  dawn: {
    name: ["金乌破晓", "Imperial Dawn"],
    desc: ["云开日出，万丈朝霞化敌王为金尘", "Sunrise breaks over the peaks, dissolving the foe in gold"],
  },
};

export const FINISHER_ORDER = Object.keys(FINISHERS);

const STORAGE_KEY = "living-chess-cn-campaign-v1";
let state = { beaten: [], spotless: [], finisher: "auto" };

try {
  const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
  if (raw && Array.isArray(raw.beaten)) {
    state = {
      beaten: raw.beaten.filter((id) => GENERALS[id]),
      spotless: Array.isArray(raw.spotless) ? raw.spotless.filter((id) => GENERALS[id]) : [],
      finisher: FINISHERS[raw.finisher] ? raw.finisher : "auto",
    };
  }
} catch {}

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

export const isBeaten = (id) => state.beaten.includes(id);
export const isSpotless = (id) => state.spotless.includes(id);
export const isUnlockedGeneral = (id) => id === 1 || isBeaten(id) || isBeaten(id - 1);
export const nextGeneralId = () => [1, 2, 3, 4, 5].find((id) => !isBeaten(id)) || 5;
export const allBeaten = () => state.beaten.length === 5;

export const isUnlockedFinisher = (key) =>
  key === "auto" ||
  key === "surrender" ||
  GENERALS.some((g, id) => g && g.reward === key && isBeaten(id));

export const unlockedFinishers = () => FINISHER_ORDER.filter(isUnlockedFinisher);
export const selectedFinisher = () => (isUnlockedFinisher(state.finisher) ? state.finisher : "auto");

export function selectFinisher(key) {
  if (isUnlockedFinisher(key)) {
    state.finisher = key;
    save();
  }
}

export function finisherTitle(key) {
  const f = FINISHERS[key] || FINISHERS.auto;
  return L(f.name[0], f.name[1]);
}

export function finisherDesc(key) {
  const f = FINISHERS[key] || FINISHERS.auto;
  return L(f.desc[0], f.desc[1]);
}

export function recordCampaignWin(generalId, spotless) {
  const g = GENERALS[generalId];
  if (!g) return null;
  const firstTime = !isBeaten(generalId);
  if (firstTime) {
    state.beaten.push(generalId);
    state.finisher = g.reward;
  }
  if (spotless && !isSpotless(generalId)) {
    state.spotless.push(generalId);
  }
  save();
  return firstTime ? g.reward : null;
}
