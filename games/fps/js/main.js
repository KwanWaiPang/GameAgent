import { Game } from "./game.js";

const menu = document.getElementById("menu");
const pause = document.getElementById("pause");
const result = document.getElementById("result");
const webglFail = document.getElementById("webgl-fail");
const resultRank = document.getElementById("resultRank");
const resultTitle = document.getElementById("resultTitle");
const resultBody = document.getElementById("resultBody");
const resultStats = document.getElementById("resultStats");
const sensSlider = document.getElementById("sensSlider");
const sensVal = document.getElementById("sensVal");
const volSlider = document.getElementById("volSlider");
const volVal = document.getElementById("volVal");

const PREF_KEY = "gameagent_fps_prefs_v2";
function loadPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREF_KEY) || "{}") || {};
  } catch (_) {
    return {};
  }
}
function savePrefs(prefs) {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(prefs));
  } catch (_) {
    /* ignore */
  }
}

const prefs = {
  mapId: "random",
  difficulty: "normal",
  sensitivity: 1.0,
  volume: 0.75,
  ...loadPrefs(),
};

let game = null;
let lastMode = "assault";

function show(el) {
  el?.classList.remove("hidden");
}
function hide(el) {
  el?.classList.add("hidden");
}

function syncOptionButtons() {
  document.querySelectorAll("[data-map-pick]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.mapPick === prefs.mapId);
  });
  document.querySelectorAll("[data-diff-pick]").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.diffPick === prefs.difficulty);
  });
  if (sensSlider) sensSlider.value = String(prefs.sensitivity);
  if (sensVal) sensVal.textContent = Number(prefs.sensitivity).toFixed(2);
  if (volSlider) volSlider.value = String(prefs.volume);
  if (volVal) volVal.textContent = `${Math.round(prefs.volume * 100)}%`;
}
syncOptionButtons();

document.querySelectorAll("[data-map-pick]").forEach((btn) => {
  btn.addEventListener("click", () => {
    prefs.mapId = btn.dataset.mapPick || "random";
    savePrefs(prefs);
    syncOptionButtons();
  });
});

document.querySelectorAll("[data-diff-pick]").forEach((btn) => {
  btn.addEventListener("click", () => {
    prefs.difficulty = btn.dataset.diffPick || "normal";
    savePrefs(prefs);
    syncOptionButtons();
  });
});

sensSlider?.addEventListener("input", () => {
  prefs.sensitivity = Number(sensSlider.value) || 1.0;
  if (sensVal) sensVal.textContent = prefs.sensitivity.toFixed(2);
  game?.setSensitivity?.(prefs.sensitivity);
  savePrefs(prefs);
});

volSlider?.addEventListener("input", () => {
  prefs.volume = Number(volSlider.value);
  if (volVal) volVal.textContent = `${Math.round(prefs.volume * 100)}%`;
  game?.setVolume?.(prefs.volume);
  savePrefs(prefs);
});

function computeBattleRank(r) {
  const kills = r.kills || 0;
  const hs = r.stats?.headshots || 0;
  const score = (r.win ? 50 : 15) + kills * 7 + hs * 5 + (r.bestStreak || 0) * 4;
  if (r.win && score >= 95) return "S";
  if (score >= 65) return "A";
  if (score >= 38) return "B";
  return "C";
}

function renderBattleReport(r) {
  const rank = computeBattleRank(r);
  if (resultRank) {
    resultRank.textContent = rank;
    resultRank.className = `result-rank rank-${rank.toLowerCase()}`;
  }
  if (resultTitle) resultTitle.textContent = r.win ? "任务完成 · 战区肃清" : "行动终止";
  if (resultBody) resultBody.textContent = r.detail || "";

  if (resultStats) {
    const st = r.stats || {};
    const kills = r.kills ?? 0;
    const acc =
      st.shotsFired > 0
        ? `${Math.min(100, Math.round((st.shotsHit / st.shotsFired) * 100))}%`
        : "0%";
    const hsRate =
      kills > 0 ? `${Math.min(100, Math.round(((st.headshots || 0) / kills) * 100))}%` : "0%";
    const items = [
      ["击败敌军", `${kills}`],
      ["爆头击杀", `${st.headshots || 0} (${hsRate})`],
      ["射击命中率", acc],
      ["累计伤害", `${st.damageDealt || 0}`],
      ["最高连杀", `${r.bestStreak || st.bestStreak || 0}`],
      ["破片手雷击杀", `${st.grenadeKills || 0}`],
    ];
    resultStats.innerHTML = items
      .map(([k, v]) => `<div class="res-stat"><span>${k}</span><b>${v}</b></div>`)
      .join("");
  }
}

function start(mode) {
  lastMode = mode;
  hide(menu);
  hide(result);
  hide(pause);
  if (game) {
    game.dispose();
    game = null;
  }
  try {
    game = new Game({
      mode,
      mapId: prefs.mapId,
      difficulty: prefs.difficulty,
      sensitivity: prefs.sensitivity,
      volume: prefs.volume,
      onEnd: (r) => {
        renderBattleReport(r);
        show(result);
      },
    });
    window.__FPS_GAME__ = game;
  } catch (e) {
    try {
      game?.dispose?.();
    } catch (_) {
      /* ignore */
    }
    game = null;
    window.__FPS_GAME__ = null;
    document.querySelectorAll("body > canvas").forEach((c) => c.remove());
    if (String(e.message) === "WEBGL") {
      hide(menu);
      show(webglFail);
      return;
    }
    console.error(e);
    show(menu);
  }
}

function quitToMenu() {
  if (game) {
    game.dispose();
    game = null;
  }
  window.__FPS_GAME__ = null;
  hide(pause);
  hide(result);
  show(menu);
}

window.__FPS_START__ = start;

document.querySelectorAll(".mode-card").forEach((btn) => {
  btn.addEventListener("click", () => start(btn.dataset.mode));
});

document.getElementById("btnResume")?.addEventListener("click", () => {
  game?.resume();
});

document.getElementById("btnQuit")?.addEventListener("click", quitToMenu);
document.getElementById("btnMenu")?.addEventListener("click", quitToMenu);
document.getElementById("btnAgain")?.addEventListener("click", () => start(lastMode));

if (!window.WebGLRenderingContext) {
  hide(menu);
  show(webglFail);
}
