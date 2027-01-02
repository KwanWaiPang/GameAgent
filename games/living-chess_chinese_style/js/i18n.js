// Bilingual (Chinese / English) localization for Living Chess — Ancient Chinese Military Edition

let currentLang = "zh";
try {
  const saved = localStorage.getItem("living-chess-cn-lang");
  if (saved === "zh" || saved === "en") currentLang = saved;
  else if (navigator.language && !navigator.language.toLowerCase().startsWith("zh")) currentLang = "en";
} catch {}

export const getLang = () => currentLang;
export const L = (zh, en) => (currentLang === "en" ? en : zh);

export const PIECE_NAMES = {
  zh: { p: "步卒", n: "铁骑", b: "军师", r: "重甲车", q: "女帅", k: "帝王" },
  en: { p: "Footman", n: "Cavalry", b: "Strategist", r: "Siege Rook", q: "Marshal", k: "Emperor" },
};

export const PIECE_SHORT = {
  zh: { p: "卒", n: "骑", b: "师", r: "车", q: "帅", k: "王" },
  en: { p: "P", n: "N", b: "B", r: "R", q: "Q", k: "K" },
};

export const pieceName = (type) => PIECE_NAMES[currentLang][type] || type;

export const UI_TEXT = {
  titre: ["国际象棋", "Imperial Chess"],
  sous: ["汉白玉与玄铁之阵，双军阵前决胜。", "Two imperial armies. One board of jade."],
  attente: ["大军列阵中，请稍候…", "The armies are taking their places…"],
  jeu: ["对局模式", "Mode"],
  m_camp: ["五关战役", "Campaign"],
  m_ia: ["自由对弈", "Free Play"],
  m_duo: ["同屏双人", "Two Players"],
  m_net: ["邀友联机", "Play a Friend"],
  adversaire: ["当关名将", "Campaign General"],
  niveau: ["敌军智略", "AI Strength"],
  n1: ["新兵", "Recruit"],
  n2: ["校尉", "Captain"],
  n3: ["偏将", "General"],
  n4: ["谋士", "Tactician"],
  n5: ["国手", "Grandmaster"],
  pieces: ["执掌军阵", "Your Army"],
  blancs: ["白玉金甲", "Jade & Gold"],
  rouges: ["玄铁赤焰", "Obsidian"],
  hasard: ["听天由命", "Random"],
  fin: ["终局绝杀", "Finishing Move"],
  reprendre: ["继续战局", "Resume"],
  rejouer: ["再战一局", "Play Again"],
  conseil: ["军师献策", "Hint"],
  chronique: ["战报纪略", "Chronicle"],
  vide: ["尚未鸣鼓开战。", "No moves yet."],
  annuler: ["悔棋", "Undo"],
  tourner: ["换边", "Flip"],
  dessus: ["俯瞰", "Top View"],
  gros: ["决斗特写", "Close-ups"],
  son: ["金鼓声效", "Sound"],
  voix: ["将领语音", "Voices"],
  nouvelle: ["军帐菜单", "Menu"],
  a_voixTest: ["试听将领语音", "Audition Commander Voice"],
  passer: ["跳过演出", "Skip"],
  abandon: ["鸣金认负", "Resign"],
  promo: ["步卒晋升封将", "Promote Your Soldier"],
  p5: ["女帅 · 后", "Marshal (Q)"],
  p4: ["重甲 · 车", "Siege (R)"],
  p3: ["军师 · 象", "Sage (B)"],
  p2: ["铁骑 · 马", "Cavalry (N)"],
  copier: ["复制战帖", "Copy Link"],
  retour: ["返回军帐", "Back to Menu"],
  hubBack: ["← 游戏馆", "← Game Hub"],
  prisTitle: ["阵亡石俑", "Fallen Statues"],
  camReset: ["正视角", "Reset Cam"],
  a_plateau: [
    "3D 古风国际象棋棋盘。可用方向键选格，回车确认走子。",
    "3D chessboard. Arrow keys pick a square, Enter selects and moves.",
  ],
  a_armees: ["双方军阵", "Both Armies"],
  a_coups: ["战报记录，最新在前", "Moves played, most recent first"],
  a_promo: ["步卒升变选择", "Pawn promotion"],
  a_prec: ["上一个终局绝杀", "Previous finishing move"],
  a_suiv: ["下一个终局绝杀", "Next finishing move"],
  a_lien: ["好友联机邀请链接", "Invite link for your friend"],
};

export function setLang(lang) {
  currentLang = lang === "en" ? "en" : "zh";
  try {
    localStorage.setItem("living-chess-cn-lang", currentLang);
  } catch {}
  applyTranslations();
}

export function applyTranslations() {
  const idx = currentLang === "en" ? 1 : 0;
  document.documentElement.lang = currentLang === "en" ? "en" : "zh-CN";
  document.title = L("国际象棋 · 铁甲风云 · 游戏馆", "Imperial Chess · Game Hub");
  for (const el of document.querySelectorAll("[data-t]")) {
    const entry = UI_TEXT[el.dataset.t];
    if (entry) el.textContent = entry[idx];
  }
  for (const el of document.querySelectorAll("[data-a]")) {
    const entry = UI_TEXT[el.dataset.a];
    if (entry) el.setAttribute("aria-label", entry[idx]);
  }
  for (const el of document.querySelectorAll("[data-lang]")) {
    el.setAttribute("aria-pressed", String(el.dataset.lang === currentLang));
  }
}

export function formatMoveSAN(san) {
  if (currentLang === "en") return san;
  if (san.startsWith("O-O-O")) return "长易位" + san.slice(5);
  if (san.startsWith("O-O")) return "短易位" + san.slice(3);
  const map = { K: "王", Q: "帅", R: "车", B: "师", N: "骑" };
  return san.replace(/[KQRBN]/g, (ch) => map[ch] || ch);
}
