// Main orchestrator for Ancient Chinese Military 3D Chess (国际象棋 · 铁甲风云)
// Coordinates chess.js authoritative rules, 3D scene & warriors, duels, finishers, AI, campaign, link-play, and UI.

import * as THREE from "three";
import { Chess } from "chess.js";
import { L, applyTranslations, formatMoveSAN, getLang, pieceName, setLang } from "./i18n.js";
import {
  GENERALS,
  allBeaten,
  finisherDesc,
  finisherTitle,
  isBeaten,
  isSpotless,
  isUnlockedGeneral,
  nextGeneralId,
  recordCampaignWin,
  selectFinisher,
  selectedFinisher,
  unlockedFinishers,
} from "./campaign.js";
import { chooseBestMove, computeHint } from "./ai.js";
import { LinkRoom, buildInviteUrl, randomRoomCode, readRoomFromHash } from "./net.js";
import { generatePortraits } from "./textures.js";
import { WarriorPiece, preloadWarriorAssets, render3DPortraitsAsync, streamWarriorTextures } from "./warriors.js";
import { ChinesePassScene, squareToWorld } from "./scene.js";
import { DuelDirector } from "./duels.js";
import { audio } from "./audio.js";
import { voice } from "./voice.js";

const $ = (id) => document.getElementById(id);

// === Core State ===
const chess = new Chess();
let portraits = {};
let passScene = null;
let duels = null;

// Piece map: square ("e2") -> WarriorPiece
const pieceMap = new Map();
const allPieces = new Set();

let gameGen = 0;
let matchActive = false;
let busy = false; // animating move / duel / finisher or AI thinking
let selectedSq = null;
let legalMoves = [];
let lastMove = null;
let hintMove = null;
let cursorSq = null;
let usedUndo = false;
let closeUps = true;
try {
  if (localStorage.getItem("living-chess-cn-closeups") === "0") closeUps = false;
} catch {}

let config = {
  mode: "camp", // camp | ia | duo | net
  generalId: nextGeneralId(),
  level: 3,
  playerSide: "w", // human side in camp / ia / net
  room: null,
};

let netRoom = null;
let peerJoined = false;
let pendingPromoResolve = null;

// === Responsive Portrait Class ===
function syncPortraitClass() {
  const portrait = window.innerHeight > window.innerWidth * 1.08 && window.innerWidth < 860;
  document.body.classList.toggle("portrait", portrait);
}

// === Board / 3D Piece Synchronization ===
function clearPieces3D() {
  for (const p of allPieces) {
    passScene.scene.remove(p.root);
    p.dispose?.();
  }
  allPieces.clear();
  pieceMap.clear();
  passScene.clearFallenStatues();
}

function spawnPiece3D(type, color, sq) {
  const w = new WarriorPiece(type, color, sq);
  w.root.position.copy(squareToWorld(sq));
  passScene.scene.add(w.root);
  allPieces.add(w);
  pieceMap.set(sq, w);
  return w;
}

function rebuildBoardFromChess() {
  clearPieces3D();
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (!cell) continue;
      spawnPiece3D(cell.type, cell.color, cell.square);
    }
  }
  // Recreate fallen statues beside the board from captured history
  const hist = chess.history({ verbose: true });
  for (const m of hist) {
    if (m.captured) {
      const victimColor = m.color === "w" ? "b" : "w";
      const temp = new WarriorPiece(m.captured, victimColor, null);
      passScene.addFallenStatue(temp);
      temp.dispose?.();
    }
  }
}

function getKingSquare(color) {
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (cell && cell.type === "k" && cell.color === color) return cell.square;
    }
  }
  return null;
}

function refreshHighlights() {
  const moveSqs = [];
  const capSqs = [];
  for (const m of legalMoves) {
    if (m.captured) capSqs.push(m.to);
    else moveSqs.push(m.to);
  }
  const checkSq = chess.isCheck() ? getKingSquare(chess.turn()) : null;
  passScene.setHighlights({
    selected: selectedSq,
    moves: moveSqs,
    captures: capSqs,
    lastMove,
    checkSq,
    hint: hintMove,
    cursor: cursorSq,
  });
}

// === UI Rendering ===
function populateStaticPortraits() {
  for (const img of document.querySelectorAll("img[data-i]")) {
    const key = img.dataset.i;
    if (portraits[key]) img.src = portraits[key];
  }
}

function refreshMenuUI() {
  const form = $("menu");
  const mode = form.querySelector('input[name="mode"]:checked')?.value || "camp";
  form.dataset.mode = mode;

  // Generals row
  const gLabels = document.querySelectorAll("#general-list label");
  let chosenG = parseInt(form.querySelector('input[name="adv"]:checked')?.value || "1", 10);
  if (!isUnlockedGeneral(chosenG)) {
    chosenG = nextGeneralId();
    const radio = form.querySelector(`input[name="adv"][value="${chosenG}"]`);
    if (radio) radio.checked = true;
  }

  for (const lbl of gLabels) {
    const id = parseInt(lbl.dataset.gid, 10);
    const g = GENERALS[id];
    const unlocked = isUnlockedGeneral(id);
    const beaten = isBeaten(id);
    const pure = isSpotless(id);
    lbl.classList.toggle("clos", !unlocked);
    lbl.classList.toggle("battu", beaten);
    lbl.classList.toggle("pur", pure);
    const input = lbl.querySelector("input");
    input.disabled = !unlocked;
    const nm = lbl.querySelector(".gname");
    if (nm && g) nm.textContent = L(g.name[0], g.name[1]);
  }

  const g = GENERALS[chosenG] || GENERALS[1];
  const mot = $("mot");
  mot.querySelector("b").textContent = `${L(g.name[0], g.name[1])} · ${L(g.title[0], g.title[1])}`;
  mot.querySelector("q").textContent = isBeaten(chosenG) ? L(g.defeat[0], g.defeat[1]) : L(g.quote[0], g.quote[1]);
  const rewardTitle = finisherTitle(g.reward);
  mot.querySelector("small").textContent = isBeaten(chosenG)
    ? L(`已破此关 · 解锁绝杀「${rewardTitle}」`, `Defeated · Unlocked “${rewardTitle}”`)
    : L(`胜之解锁终局绝杀「${rewardTitle}」`, `Win to unlock finisher “${rewardTitle}”`);

  // Finishing move picker
  const list = unlockedFinishers();
  const curFin = selectedFinisher();
  $("fin-name").textContent = finisherTitle(curFin);
  $("fin-desc").textContent = `${finisherDesc(curFin)} (${list.indexOf(curFin) + 1}/${list.length})`;
  $("prec").disabled = list.length <= 1;
  $("suiv").disabled = list.length <= 1;

  // Start / Resume button labels
  const goSpan = $("start-btn").querySelector("span");
  if (mode === "camp") {
    goSpan.textContent = L(`挑战 ${g.name[0]}`, `Challenge ${g.name[1]}`);
  } else if (mode === "net") {
    goSpan.textContent = L("创建战帖链接", "Create Invite Link");
  } else {
    goSpan.textContent = L("出阵开战", "Begin Battle");
  }
  $("resume").hidden = !matchActive;
}

function updateArmyPanel() {
  const isPlayerBlack = config.mode !== "duo" && config.playerSide === "b";
  const topColor = isPlayerBlack ? "w" : "b";
  const botColor = isPlayerBlack ? "b" : "w";

  // Mode subject label
  if (config.mode === "camp") {
    const g = GENERALS[config.generalId];
    $("sujet").textContent = L(`五关战役 · 第 ${g.id} 关`, `Campaign · Stage ${g.id}/5`);
  } else if (config.mode === "ia") {
    const lvlNames = [L("新兵", "Recruit"), L("校尉", "Captain"), L("偏将", "General"), L("谋士", "Tactician"), L("国手", "Grandmaster")];
    $("sujet").textContent = L(`自由对弈 · ${lvlNames[config.level - 1]}`, `Free Play · ${lvlNames[config.level - 1]}`);
  } else if (config.mode === "duo") {
    $("sujet").textContent = L("同屏双人对弈", "Local Two Players");
  } else {
    $("sujet").textContent = peerJoined ? L("邀友联机 · 已入阵", "Online · Connected") : L("邀友联机 · 候阵中", "Online · Waiting");
  }

  // Count remaining warriors & material
  const vals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const counts = { w: 0, b: 0 };
  const mat = { w: 0, b: 0 };
  for (const row of chess.board()) {
    for (const c of row) {
      if (!c) continue;
      counts[c.color]++;
      mat[c.color] += vals[c.type];
    }
  }

  const fillCamp = (elId, color) => {
    const el = $(elId);
    const isBlack = color === "b";
    const med = el.querySelector(".med");
    med.classList.toggle("r", isBlack);

    let nameText = isBlack ? L("玄铁赤焰军", "Obsidian Legion") : L("白玉金甲军", "Jade Imperial");
    let portraitKey = isBlack ? "m_k_b" : "m_k_w";
    if (config.mode === "camp" && color !== config.playerSide) {
      const g = GENERALS[config.generalId];
      nameText = L(g.name[0], g.name[1]);
      portraitKey = g.portraitKey;
    } else if (config.mode !== "duo" && color === config.playerSide) {
      nameText = L("我方主帅", "Commander");
      portraitKey = isBlack ? "m_q_b" : "m_q_w";
    }
    med.querySelector("img").src = portraits[portraitKey] || "";
    el.querySelector(".t").textContent = nameText;
    const diff = mat[color] - mat[color === "w" ? "b" : "w"];
    const adv = diff > 0 ? ` (+${diff})` : "";
    el.querySelector("p").textContent = L(`存兵 ${counts[color]} 员${adv}`, `${counts[color]} warriors${adv}`);
    el.querySelector(".plaque").textContent = L("轮到出阵", "To Move");
    el.classList.toggle("on", !chess.isGameOver() && chess.turn() === color);
  };

  fillCamp("haut", topColor);
  fillCamp("moi", botColor);
}

function updatePrisonersTray() {
  const hist = chess.history({ verbose: true });
  const enemyColor = config.playerSide === "b" ? "w" : "b";
  const taken = { q: 0, r: 0, b: 0, n: 0, p: 0 };
  for (const m of hist) {
    if (m.captured && (m.color !== enemyColor || config.mode === "duo")) {
      if (config.mode === "duo" || m.color === config.playerSide) {
        if (taken[m.captured] != null) taken[m.captured]++;
      }
    }
  }
  const container = $("prises-cards");
  container.innerHTML = "";
  for (const type of ["q", "r", "b", "n", "p"]) {
    const card = document.createElement("div");
    card.className = "carte" + (taken[type] > 0 ? " a" : "");
    const img = document.createElement("img");
    img.src = portraits[`f_${type}_${enemyColor}`] || "";
    img.alt = pieceName(type);
    const badge = document.createElement("b");
    badge.textContent = String(taken[type]);
    card.append(img, badge);
    container.append(card);
  }
}

function updateChronicle() {
  const hist = chess.history({ verbose: true });
  const list = $("moves");
  $("vide").hidden = hist.length > 0;
  list.innerHTML = "";
  for (let i = hist.length - 1; i >= 0; i--) {
    const m = hist[i];
    const li = document.createElement("li");
    const img = document.createElement("img");
    img.src = portraits[`m_${m.piece}_${m.color}`] || "";
    img.alt = "";
    const txt = document.createElement("span");
    const moveText = formatMoveSAN(m.san);
    txt.textContent = m.captured
      ? L(`${pieceName(m.piece)} 斩 ${pieceName(m.captured)} · ${moveText}`, `${pieceName(m.piece)} × ${pieceName(m.captured)} (${moveText})`)
      : `${pieceName(m.piece)} · ${moveText}`;
    const num = document.createElement("small");
    num.textContent = `#${Math.floor(i / 2) + 1}`;
    li.append(img, txt, num);
    list.append(li);
  }
}

function updateSidebarFigure(type, color, message) {
  const fig = $("fig").querySelector("img");
  fig.src = portraits[`f_${type}_${color}`] || "";
  if (message != null) $("dire").textContent = message;
}

function renderVoiceBanner(info) {
  const banner = $("voice-banner");
  if (!banner) return;
  if (!info || !info.text) {
    banner.classList.remove("show");
    return;
  }
  const sp = info.speaker || {};
  const spColor = sp.color || (info.persona === "dark" ? "b" : "w");
  const pKey = sp.portraitKey || (sp.type ? `m_${sp.type}_${spColor}` : spColor === "b" ? "m_k_b" : "m_k_w");
  const med = $("voice-med");
  if (med) med.classList.toggle("r", spColor === "b");
  const img = $("voice-img");
  if (img) img.src = portraits[pKey] || portraits.m_k_w || "";
  const who = $("voice-who");
  if (who) {
    who.textContent =
      sp.name ||
      (sp.type
        ? `${spColor === "b" ? L("玄铁军", "Obsidian") : L("白玉军", "Imperial")} · ${pieceName(sp.type)}`
        : L("军中传令", "Battlefield Herald"));
  }
  const txt = $("voice-text");
  if (txt) txt.textContent = info.text;
  const live = $("live");
  if (live) live.textContent = info.text;
  banner.classList.add("show");
}

function computeBoardStats() {
  const vals = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  let materialDiff = 0;
  let piecesLeft = 0;
  for (const row of chess.board()) {
    for (const c of row) {
      if (!c) continue;
      piecesLeft++;
      materialDiff += c.color === "w" ? vals[c.type] : -vals[c.type];
    }
  }
  return { materialDiff, piecesLeft };
}

function updateStatusUI() {
  const statusEl = $("status");
  statusEl.classList.remove("check");
  const over = chess.isGameOver();
  document.body.classList.toggle("over", over);
  $("end").hidden = !over;

  const isHumanTurn =
    !over &&
    (config.mode === "duo" || chess.turn() === config.playerSide);

  $("hint").disabled = !isHumanTurn || busy || config.mode === "net";
  $("undo").disabled = busy || chess.history().length === 0 || (config.mode === "net" && over);
  $("undo-label").textContent = config.mode === "net" ? L("鸣金认负", "Resign") : L("悔棋", "Undo");

  if (over) {
    if (chess.isCheckmate()) {
      const winner = chess.turn() === "w" ? "b" : "w";
      const playerWon = config.mode !== "duo" && winner === config.playerSide;
      if (config.mode === "duo") {
        statusEl.textContent = winner === "w" ? L("白玉金甲军大胜！", "Jade Army Wins!") : L("玄铁赤焰军大胜！", "Obsidian Wins!");
      } else {
        statusEl.textContent = playerWon ? L("大获全胜！", "Victory!") : L("兵败雄关", "Defeat");
      }
      $("end-sub").textContent = L("将死敌王，胜负已分。", "Checkmate — the crown has fallen.");
    } else {
      statusEl.textContent = L("握手言和", "Draw");
      $("end-sub").textContent = chess.isStalemate()
        ? L("逼和 · 无子可动。", "Stalemate.")
        : L("势均力敌，各收兵马。", "Drawn position.");
    }
    return;
  }

  const turnName = chess.turn() === "w" ? L("白玉金甲", "Jade & Gold") : L("玄铁赤焰", "Obsidian");
  if (chess.isCheck()) {
    statusEl.textContent = L("将军！", "Check!");
    statusEl.classList.add("check");
  } else if (config.mode === "net" && chess.turn() !== config.playerSide) {
    statusEl.textContent = L("候友军落子…", "Opponent's Turn…");
  } else if ((config.mode === "camp" || config.mode === "ia") && chess.turn() !== config.playerSide) {
    statusEl.textContent = L("敌军筹谋中…", "Enemy Thinking…");
  } else {
    statusEl.textContent = L(`${turnName}出阵`, `${turnName} to Move`);
  }
}

function syncAllHUD() {
  updateArmyPanel();
  updatePrisonersTray();
  updateChronicle();
  updateStatusUI();
  refreshHighlights();
}

// === Promotion Prompt ===
function askPromotion(color) {
  return new Promise((resolve) => {
    pendingPromoResolve = resolve;
    const dlg = $("promo");
    for (const btn of dlg.querySelectorAll("button[data-p]")) {
      btn.querySelector("img").src = portraits[`f_${btn.dataset.p}_${color}`] || "";
    }
    dlg.hidden = false;
  });
}

// === Move Execution Pipeline ===
async function executeMove(moveInput, { fromRemote = false } = {}) {
  if (busy) return false;
  const gen = gameGen;

  // Validate against authoritative chess.js
  const move = chess.move(moveInput);
  if (!move) return false;

  busy = true;
  selectedSq = null;
  legalMoves = [];
  hintMove = null;
  lastMove = { from: move.from, to: move.to };
  refreshHighlights();
  updateStatusUI();

  // Relay to friend in Play-a-Friend mode
  if (config.mode === "net" && !fromRemote && netRoom) {
    netRoom.send({ type: "move", from: move.from, to: move.to, promotion: move.promotion });
  }

  const attacker = pieceMap.get(move.from);
  let defender = null;
  let capturedSq = move.to;

  if (move.captured) {
    if (move.flags.includes("e")) {
      // En passant captures the pawn behind move.to
      capturedSq = move.to[0] + move.from[1];
    }
    defender = pieceMap.get(capturedSq);
  }

  // Handle Castling Rook pairing
  let rookMove = null;
  if (move.flags.includes("k") || move.flags.includes("q")) {
    const rank = move.color === "w" ? "1" : "8";
    const rFrom = (move.flags.includes("k") ? "h" : "a") + rank;
    const rTo = (move.flags.includes("k") ? "f" : "d") + rank;
    const rPiece = pieceMap.get(rFrom);
    if (rPiece) {
      rookMove = { piece: rPiece, from: rFrom, to: rTo };
    }
  }

  const moveStyleTag = {
    p: ["红缨破甲", "Spear Thrust"],
    n: ["铁骑冲阵", "Cavalry Charge"],
    b: ["八卦奇阵", "Bagua Formation"],
    r: ["陌刀裂地", "Modao Cleave"],
    q: ["惊鸿剑舞", "Phoenix Blade Dance"],
    k: ["龙威裁决", "Imperial Judgment"],
  }[move.piece] || ["阵前交锋", "Duel"];

  const caption = move.captured
    ? L(
        `「${moveStyleTag[0]}」${pieceName(move.piece)} 阵前斩杀 ${pieceName(move.captured)}！`,
        `${moveStyleTag[1]} — ${pieceName(move.piece)} vanquishes ${pieceName(move.captured)}!`
      )
    : rookMove
      ? L("「王车易位」调兵护驾，阵势一新。", "Imperial Castling — the formation shifts!")
      : L(`${pieceName(move.piece)} 进驻 ${move.to.toUpperCase()}`, `${pieceName(move.piece)} advances to ${move.to.toUpperCase()}`);
  updateSidebarFigure(move.promotion || move.piece, move.color, caption);

  // Plan contextual voice acting / battlefield commentary for this move!
  const historyUci = chess.history({ verbose: true }).map((m) => m.from + m.to);
  const { materialDiff, piecesLeft } = computeBoardStats();
  const vPlan = voice.planMoveCommentary({
    move,
    historyUci,
    isCheck: chess.isCheck(),
    isCheckmate: chess.isCheckmate(),
    isDraw: chess.isDraw(),
    isStalemate: chess.isStalemate(),
    playerSide: config.playerSide,
    mode: config.mode,
    materialDiff,
    piecesLeft,
  });

  if (attacker && defender) {
    await duels.playDuel(attacker, defender, move.to, {
      closeUps,
      onShowSkip: () => ($("passer").hidden = false),
      onHideSkip: () => ($("passer").hidden = true),
      onClash: () => {
        if (vPlan.onClash) {
          voice.speak(vPlan.onClash.key, {
            priority: vPlan.onClash.priority,
            cooldown: vPlan.onClash.cooldown || 0,
            delayMs: 260,
            speaker: vPlan.onClash.speaker,
          });
        }
      },
    });
    if (gen !== gameGen) return true;
    passScene.scene.remove(defender.root);
    defender.dispose?.();
    allPieces.delete(defender);
    pieceMap.delete(capturedSq);
  } else if (attacker) {
    await duels.playMove(attacker, move.to, rookMove);
    if (gen !== gameGen) return true;
  }

  // Update pieceMap keys
  if (attacker) {
    pieceMap.delete(move.from);
    if (move.promotion) {
      passScene.scene.remove(attacker.root);
      attacker.dispose?.();
      allPieces.delete(attacker);
      const promoted = spawnPiece3D(move.promotion, move.color, move.to);
      duels.spawnSparks(squareToWorld(move.to).add(new THREE.Vector3(0, 1.0, 0)), 0xffe494, 32, 4.5);
      audio.playSpell();
      if (vPlan.onPromo) {
        voice.speak(vPlan.onPromo.key, {
          priority: vPlan.onPromo.priority,
          delayMs: 140,
          speaker: vPlan.onPromo.speaker,
        });
      }
      pieceMap.set(move.to, promoted);
    } else {
      attacker.square = move.to;
      pieceMap.set(move.to, attacker);
    }
  }
  if (rookMove) {
    pieceMap.delete(rookMove.from);
    rookMove.piece.square = rookMove.to;
    pieceMap.set(rookMove.to, rookMove.piece);
  }

  // Check / Checkmate handling
  if (chess.isCheckmate()) {
    const loserColor = chess.turn();
    const winnerColor = loserColor === "w" ? "b" : "w";
    const loserKingSq = getKingSquare(loserColor);
    const loserKing = loserKingSq ? pieceMap.get(loserKingSq) : null;

    // Campaign progression unlock
    const giftBox = $("cadeau");
    giftBox.hidden = true;
    if (config.mode === "camp" && winnerColor === config.playerSide) {
      const unlocked = recordCampaignWin(config.generalId, !usedUndo);
      if (unlocked) {
        $("gift-kicker").textContent = L("破关嘉奖 · 新绝杀已解锁", "Campaign Reward Unlocked");
        $("gift-name").textContent = finisherTitle(unlocked);
        giftBox.hidden = false;
      }
      const g = GENERALS[config.generalId];
      $("again").querySelector("span").textContent =
        config.generalId < 5
          ? L(`进军第 ${config.generalId + 1} 关`, `Next Stage (${config.generalId + 1}/5)`)
          : L("再战玄武王", "Rematch Sovereign");
      updateSidebarFigure("k", winnerColor, L(g.defeat[0], g.defeat[1]));
      // Defeated Campaign General delivers their final spoken acknowledgment during the finisher!
      const gPersona = config.generalId === 5 ? "dark" : config.generalId === 3 ? "sage" : "hero";
      voice.speak(
        { zh: g.defeat[0], en: g.defeat[1], persona: gPersona },
        {
          priority: 8,
          delayMs: 260,
          speaker: { type: g.piece, color: "b", portraitKey: g.portraitKey, name: L(g.name[0], g.name[1]) },
        }
      );
    } else {
      $("again").querySelector("span").textContent = L("再战一局", "Play Again");
    }

    if (loserKing) {
      await duels.playFinisher(selectedFinisher(), loserKing, winnerColor, {
        onShowSkip: () => ($("passer").hidden = false),
        onHideSkip: () => ($("passer").hidden = true),
      });
      if (gen !== gameGen) return true;
    }
    const playerWon = config.mode === "duo" || winnerColor === config.playerSide;
    audio.playFanfare(playerWon);
    if (vPlan.onEnd) {
      voice.speak(vPlan.onEnd.key, {
        priority: vPlan.onEnd.priority,
        delayMs: 220,
        speaker: vPlan.onEnd.speaker,
      });
    }
  } else if (chess.isCheck()) {
    audio.playCheck();
    if (vPlan.onAfter) {
      voice.speak(vPlan.onAfter.key, {
        priority: vPlan.onAfter.priority,
        delayMs: 220,
        speaker: vPlan.onAfter.speaker,
      });
    }
  } else if (chess.isGameOver()) {
    audio.playDrum(0.8, 74);
    if (vPlan.onEnd) {
      voice.speak(vPlan.onEnd.key, {
        priority: vPlan.onEnd.priority,
        delayMs: 240,
        speaker: vPlan.onEnd.speaker,
      });
    }
  }

  busy = false;
  syncAllHUD();

  // Trigger AI turn if appropriate
  if (!chess.isGameOver() && (config.mode === "camp" || config.mode === "ia") && chess.turn() !== config.playerSide) {
    scheduleAIMove(gen);
  }
  return true;
}

function scheduleAIMove(gen) {
  busy = true;
  updateStatusUI();
  setTimeout(() => {
    if (gen !== gameGen || chess.isGameOver()) {
      busy = false;
      return;
    }
    const lvl = config.mode === "camp" ? GENERALS[config.generalId].level : config.level;
    const best = chooseBestMove(chess, lvl);
    busy = false;
    if (best && gen === gameGen) {
      executeMove({ from: best.from, to: best.to, promotion: best.promotion || "q" });
    } else {
      syncAllHUD();
    }
  }, 360);
}

// === Square Click / Selection Logic ===
async function handleSquareInteract(sq) {
  if (document.body.dataset.phase !== "play" || busy || chess.isGameOver()) return;
  if (config.mode !== "duo" && chess.turn() !== config.playerSide) return;

  // Attempt move if clicking a legal target square
  if (selectedSq) {
    const candidates = legalMoves.filter((m) => m.to === sq);
    if (candidates.length) {
      let chosen = candidates[0];
      if (candidates.some((m) => m.promotion)) {
        const promoPiece = await askPromotion(chess.turn());
        chosen = candidates.find((m) => m.promotion === promoPiece) || candidates[0];
      }
      await executeMove({ from: chosen.from, to: chosen.to, promotion: chosen.promotion });
      return;
    }
  }

  // Otherwise select a friendly piece on sq
  voice.noteUserActivity();
  const p = chess.get(sq);
  if (p && p.color === chess.turn()) {
    selectedSq = sq;
    legalMoves = chess.moves({ square: sq, verbose: true });
    audio.playSelect(audio.spatialPan(squareToWorld(sq), 0));
    updateSidebarFigure(
      p.type,
      p.color,
      L(
        `已点选 ${pieceName(p.type)}（${sq.toUpperCase()}），可选 ${legalMoves.length} 处落点。`,
        `Selected ${pieceName(p.type)} on ${sq.toUpperCase()} (${legalMoves.length} moves).`
      )
    );
    refreshHighlights();
  } else {
    selectedSq = null;
    legalMoves = [];
    refreshHighlights();
  }
}

// === Match Start / Undo / Link-Play ===
function startMatch({ mode, generalId, level, side, room = null }) {
  gameGen++;
  duels.skipCurrent();
  duels.clearTemp();
  passScene.setAtmosphere({ fogTint: 0x0c1424, bgHex: 0x0a111f, exposure: 1.2, moonIntensity: 1.65, warmIntensity: 1.15 });

  const resolvedSide = side === "r" ? (Math.random() < 0.5 ? "w" : "b") : side;
  config = {
    mode,
    generalId: generalId || nextGeneralId(),
    level: level || 3,
    playerSide: mode === "camp" ? "w" : mode === "duo" ? "w" : resolvedSide,
    room,
  };

  chess.reset();
  matchActive = true;
  busy = false;
  usedUndo = false;
  selectedSq = null;
  legalMoves = [];
  lastMove = null;
  hintMove = null;
  cursorSq = null;
  $("cadeau").hidden = true;
  $("promo").hidden = true;

  rebuildBoardFromChess();
  document.body.classList.remove("salon");
  document.body.dataset.phase = "play";
  passScene.setMenuOrbit(false);
  passScene.setSideView(config.playerSide, false);

  if (mode === "camp") {
    const g = GENERALS[config.generalId];
    updateSidebarFigure(g.piece, "b", `${L(g.name[0], g.name[1])}：${L(g.quote[0], g.quote[1])}`);
  } else {
    updateSidebarFigure("q", config.playerSide, L("金鼓已鸣，请择将出阵。", "The war drums sound. Select a warrior to move."));
  }

  audio.setIntensity("battle");
  audio.playWarHorn(130.8, 1.35, 0.22);
  audio.playDrum(0.92, 82);
  voice.resetMatch();
  if (mode === "camp") {
    const g = GENERALS[config.generalId];
    const persona = config.generalId === 5 ? "dark" : config.generalId === 3 ? "sage" : "hero";
    voice.speak(
      { zh: g.quote[0], en: g.quote[1], persona },
      {
        priority: 4,
        delayMs: 750,
        speaker: { type: g.piece, color: "b", portraitKey: g.portraitKey, name: L(g.name[0], g.name[1]) },
      }
    );
  } else {
    const debutKey = mode === "duo" ? "debut_duo" : config.playerSide === "b" ? "debut_b" : "debut_w";
    voice.speak(debutKey, {
      priority: 3,
      delayMs: 720,
      speaker: { type: mode === "duo" ? "b" : "k", color: mode === "duo" ? "w" : config.playerSide },
    });
  }
  syncAllHUD();

  // If AI plays White
  if ((mode === "camp" || mode === "ia") && config.playerSide === "b") {
    scheduleAIMove(gameGen);
  }
}

function openWaitRoom(sideChoice) {
  const hostSide = sideChoice === "r" ? (Math.random() < 0.5 ? "w" : "b") : sideChoice;
  const room = randomRoomCode();
  const url = buildInviteUrl(room, hostSide);

  if (netRoom) netRoom.close();
  peerJoined = false;

  $("lien").value = url;
  $("salon-title").textContent = L("邀友联机对弈", "Play a Friend");
  $("salon-t1").textContent = L("将下方战帖链接发给好友，对方打开后即刻开战。", "Send this link to your friend. The duel begins once they join.");
  $("salon-t2").textContent = L("正在连接驿站，静候友军赴约…", "Connecting and waiting for your friend…");
  document.body.classList.add("salon");
  document.body.dataset.phase = "menu";

  netRoom = new LinkRoom(room, null, {
    onReady: () => {
      $("salon-t2").textContent = L("战帖已备妥，静候友军入阵…", "Ready — waiting for your friend to open the link…");
    },
    onMessage: (msg) => {
      if (msg.type === "hello") {
        peerJoined = true;
        netRoom.send({ type: "start", hostSide });
        startMatch({ mode: "net", side: hostSide, room });
      } else if (msg.type === "move") {
        executeMove({ from: msg.from, to: msg.to, promotion: msg.promotion }, { fromRemote: true });
      } else if (msg.type === "resign") {
        updateSidebarFigure("k", config.playerSide, L("友军鸣金收兵，我方获胜！", "Your opponent resigned. Victory!"));
        audio.playFanfare(true);
      }
    },
  });
}

function joinRoomFromHash(info) {
  const guestSide = info.hostSide === "w" ? "b" : "w";
  if (netRoom) netRoom.close();
  peerJoined = false;

  $("lien").value = location.href;
  $("salon-title").textContent = L("正在赴约入阵", "Joining Match");
  $("salon-t1").textContent = L("已收到好友战帖，正在同步双方军阵。", "Connecting to your friend’s battlefield…");
  $("salon-t2").textContent = L("正在联络主帅…", "Connecting to host…");
  document.body.classList.add("salon");
  document.body.dataset.phase = "menu";

  netRoom = new LinkRoom(info.room, null, {
    onMessage: (msg) => {
      if ((msg.type === "start" || msg.type === "hello") && !peerJoined) {
        peerJoined = true;
        startMatch({ mode: "net", side: guestSide, room: info.room });
      } else if (msg.type === "move") {
        executeMove({ from: msg.from, to: msg.to, promotion: msg.promotion }, { fromRemote: true });
      } else if (msg.type === "resign") {
        updateSidebarFigure("k", config.playerSide, L("友军鸣金收兵，我方获胜！", "Your opponent resigned. Victory!"));
        audio.playFanfare(true);
      }
    },
  });
}

function undoTurn() {
  if (busy) return;
  if (config.mode === "net") {
    netRoom?.send({ type: "resign" });
    updateSidebarFigure("k", config.playerSide, L("我方已鸣金认负。", "You resigned the match."));
    return;
  }
  if (!chess.history().length) return;
  gameGen++;
  usedUndo = true;
  if ((config.mode === "camp" || config.mode === "ia") && chess.turn() === config.playerSide && chess.history().length >= 2) {
    chess.undo();
    chess.undo();
  } else {
    chess.undo();
  }
  selectedSq = null;
  legalMoves = [];
  hintMove = null;
  const h = chess.history({ verbose: true });
  lastMove = h.length ? { from: h[h.length - 1].from, to: h[h.length - 1].to } : null;
  rebuildBoardFromChess();
  audio.playSelect();
  voice.onUndo();
  syncAllHUD();
}

// === Pointer & Keyboard Input ===
function bindCanvasInput() {
  const canvas = $("gl");
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  let downPos = null;

  canvas.addEventListener("pointerdown", (ev) => {
    downPos = { x: ev.clientX, y: ev.clientY };
  });

  canvas.addEventListener("pointerup", (ev) => {
    if (!downPos) return;
    const dist = Math.hypot(ev.clientX - downPos.x, ev.clientY - downPos.y);
    downPos = null;
    if (dist > 8) return; // Ignore camera drag

    const rect = canvas.getBoundingClientRect();
    pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, passScene.camera);

    // Intersect pieces first, then board squares
    const pieceRoots = [...allPieces].map((p) => p.root);
    const pHits = raycaster.intersectObjects(pieceRoots, true);
    if (pHits.length) {
      let obj = pHits[0].object;
      while (obj && !obj.userData.piece) obj = obj.parent;
      const wp = obj?.userData?.piece;
      if (wp && wp.square) {
        handleSquareInteract(wp.square);
        return;
      }
    }

    const sqMeshes = [...passScene.squareMeshes.values()];
    const sHits = raycaster.intersectObjects(sqMeshes, false);
    if (sHits.length) {
      const sq = sHits[0].object.userData.square;
      if (sq) handleSquareInteract(sq);
    }
  });

  // Keyboard navigation (Arrow keys pick square, Enter selects/moves, Escape cancels/skips)
  window.addEventListener("keydown", (ev) => {
    if (document.body.dataset.phase !== "play") return;
    if (ev.key === "Escape") {
      if (!$("passer").hidden) duels.skipCurrent();
      else {
        selectedSq = null;
        legalMoves = [];
        refreshHighlights();
      }
      return;
    }
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter", " "].includes(ev.key)) return;
    if (document.activeElement && ["INPUT", "BUTTON"].includes(document.activeElement.tagName)) return;
    ev.preventDefault();
    if (!cursorSq) cursorSq = config.playerSide === "b" ? "e7" : "e2";
    let f = cursorSq.charCodeAt(0) - 97;
    let r = parseInt(cursorSq[1], 10);
    const flip = passScene.sideView === "b" ? -1 : 1;
    if (ev.key === "ArrowUp") r = Math.max(1, Math.min(8, r + flip));
    if (ev.key === "ArrowDown") r = Math.max(1, Math.min(8, r - flip));
    if (ev.key === "ArrowRight") f = Math.max(0, Math.min(7, f + flip));
    if (ev.key === "ArrowLeft") f = Math.max(0, Math.min(7, f - flip));
    cursorSq = String.fromCharCode(97 + f) + r;
    if (ev.key === "Enter" || ev.key === " ") {
      handleSquareInteract(cursorSq);
    } else {
      refreshHighlights();
    }
  });
}

// === Wire Up All UI Controls ===
function bindUIEvents() {
  // Language toggles
  for (const btn of document.querySelectorAll("[data-lang]")) {
    btn.addEventListener("click", () => {
      voice.stopAll();
      setLang(btn.dataset.lang);
      refreshMenuUI();
      if (matchActive) syncAllHUD();
    });
  }

  // Menu form changes
  const form = $("menu");
  form.addEventListener("change", () => refreshMenuUI());

  // Finishing move prev/next
  const cycleFinisher = (delta) => {
    const list = unlockedFinishers();
    if (list.length <= 1) return;
    const idx = list.indexOf(selectedFinisher());
    const next = list[(idx + delta + list.length) % list.length];
    selectFinisher(next);
    refreshMenuUI();
  };
  $("prec").addEventListener("click", () => cycleFinisher(-1));
  $("suiv").addEventListener("click", () => cycleFinisher(1));

  // Form submit -> Start game or open wait room
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const mode = form.querySelector('input[name="mode"]:checked')?.value || "camp";
    const generalId = parseInt(form.querySelector('input[name="adv"]:checked')?.value || "1", 10);
    const level = parseInt(form.querySelector('input[name="level"]:checked')?.value || "3", 10);
    const side = form.querySelector('input[name="side"]:checked')?.value || "w";
    if (mode === "net") {
      openWaitRoom(side);
    } else {
      if (netRoom) {
        netRoom.close();
        netRoom = null;
      }
      startMatch({ mode, generalId, level, side });
    }
  });

  // Menu voice audition button (试听当前名将/传令语音)
  $("voice-test")?.addEventListener("click", () => {
    audio.unlock();
    voice.unlock();
    if (!audio.enabled) {
      audio.setEnabled(true);
      voice.setMasterEnabled(true);
      $("son")?.setAttribute("aria-pressed", "true");
    }
    if (!voice.voiceEnabled) {
      voice.setVoiceEnabled(true);
      $("voix")?.setAttribute("aria-pressed", "true");
    }
    const mode = form.querySelector('input[name="mode"]:checked')?.value || "camp";
    if (mode === "camp") {
      const gid = parseInt(form.querySelector('input[name="adv"]:checked')?.value || "1", 10);
      const g = GENERALS[gid] || GENERALS[1];
      const persona = gid === 5 ? "dark" : gid === 3 ? "sage" : "hero";
      voice.speak(
        { zh: g.quote[0], en: g.quote[1], persona },
        { priority: 5, speaker: { type: g.piece, color: "b", portraitKey: g.portraitKey, name: L(g.name[0], g.name[1]) } }
      );
    } else {
      voice.speak("voice_ready", { priority: 5, speaker: { type: "k", color: "w" } });
    }
  });

  // Resume active game
  $("resume").addEventListener("click", () => {
    if (!matchActive) return;
    document.body.classList.remove("salon");
    document.body.dataset.phase = "play";
    passScene.setMenuOrbit(false);
    passScene.resetCamera(0.6);
    audio.setIntensity("battle");
    voice.speak("reprise", { priority: 3, delayMs: 320, speaker: { type: "k", color: config.playerSide } });
  });

  // Wait-room copy & back
  $("copier").addEventListener("click", async () => {
    const input = $("lien");
    try {
      await navigator.clipboard.writeText(input.value);
    } catch {
      input.select();
      document.execCommand("copy");
    }
    const sp = $("copier").querySelector("span");
    sp.textContent = L("已复制！", "Copied!");
    setTimeout(() => (sp.textContent = L("复制战帖", "Copy Link")), 1800);
  });

  $("sortir").addEventListener("click", () => {
    if (netRoom) {
      netRoom.close();
      netRoom = null;
    }
    document.body.classList.remove("salon");
    history.replaceState(null, "", location.href.split("#")[0]);
    refreshMenuUI();
  });

  // Play Again / Next Campaign Stage
  $("again").addEventListener("click", () => {
    if (config.mode === "camp" && chess.isCheckmate() && chess.turn() !== config.playerSide && config.generalId < 5) {
      startMatch({ mode: "camp", generalId: config.generalId + 1, level: GENERALS[config.generalId + 1].level, side: "w" });
    } else {
      startMatch({ mode: config.mode, generalId: config.generalId, level: config.level, side: config.playerSide });
    }
  });

  // Hint button (军师献策)
  $("hint").addEventListener("click", () => {
    if (busy || chess.isGameOver()) return;
    const best = computeHint(chess);
    if (!best) return;
    hintMove = { from: best.from, to: best.to };
    audio.playSelect(audio.spatialPan(squareToWorld(best.from), 0));
    voice.speak(
      {
        zh: `军师献策：请调${pieceName(best.piece)}出击！`,
        en: `Strategist advises: advance your ${pieceName(best.piece)}!`,
        persona: "sage",
      },
      { priority: 3, speaker: { type: "b", color: best.color } }
    );
    updateSidebarFigure(
      best.piece,
      best.color,
      L(
        `军师献策：调遣 ${pieceName(best.piece)}（${best.from.toUpperCase()} → ${best.to.toUpperCase()}）。`,
        `Strategist advises: ${pieceName(best.piece)} ${best.from.toUpperCase()} → ${best.to.toUpperCase()}.`
      )
    );
    refreshHighlights();
  });

  // Bottom dock tools
  $("undo").addEventListener("click", () => undoTurn());
  $("turn").addEventListener("click", () => {
    passScene.setSideView(passScene.sideView === "w" ? "b" : "w", false);
  });
  $("top").addEventListener("click", () => {
    const next = !passScene.topView;
    passScene.setTopView(next);
    $("top").setAttribute("aria-pressed", String(next));
  });
  $("pres").setAttribute("aria-pressed", String(closeUps));
  $("pres").addEventListener("click", () => {
    closeUps = !closeUps;
    try { localStorage.setItem("living-chess-cn-closeups", closeUps ? "1" : "0"); } catch {}
    $("pres").setAttribute("aria-pressed", String(closeUps));
  });
  $("son").setAttribute("aria-pressed", String(audio.enabled));
  $("son").addEventListener("click", () => {
    const next = !audio.enabled;
    audio.setEnabled(next);
    voice.setMasterEnabled(next);
    $("son").setAttribute("aria-pressed", String(next));
    if (next) {
      audio.unlock();
      voice.unlock();
      audio.playSelect();
    }
  });
  $("voix").setAttribute("aria-pressed", String(voice.voiceEnabled));
  $("voix").addEventListener("click", () => {
    const next = !voice.voiceEnabled;
    voice.setVoiceEnabled(next);
    $("voix").setAttribute("aria-pressed", String(next));
    if (next) {
      audio.unlock();
      voice.unlock();
      if (!audio.enabled) {
        audio.setEnabled(true);
        voice.setMasterEnabled(true);
        $("son").setAttribute("aria-pressed", "true");
      }
      voice.speak("voice_ready", { priority: 4, speaker: { type: "k", color: config.playerSide } });
    }
  });
  $("new").addEventListener("click", () => {
    duels.skipCurrent();
    voice.stopAll();
    audio.setIntensity("menu");
    document.body.classList.remove("salon");
    document.body.dataset.phase = "menu";
    passScene.setMenuOrbit(true);
    refreshMenuUI();
  });

  // Skip duel / finisher button
  $("passer").addEventListener("click", () => duels.skipCurrent());

  // Promotion choices
  for (const btn of $("promo").querySelectorAll("button[data-p]")) {
    btn.addEventListener("click", () => {
      $("promo").hidden = true;
      const fn = pendingPromoResolve;
      pendingPromoResolve = null;
      fn?.(btn.dataset.p);
    });
  }
}

// === Boot & Animation Loop ===
async function boot() {
  window.__LC_BOOT_STARTED__ = true;
  const setProgress = (pct, msg) => window.__LC_SET_PROGRESS__?.(pct, msg);

  try {
    setProgress(10, L("正在构筑云巅古关 3D 场景…", "Building 3D mountain pass…"));
    syncPortraitClass();
    window.addEventListener("resize", syncPortraitClass);

    applyTranslations();
    portraits = generatePortraits();
    populateStaticPortraits();

    passScene = new ChinesePassScene($("gl"));
    duels = new DuelDirector(passScene);
    audio.setCamera(passScene.camera);
    audio.onDrumBeat((power) => passScene.pulseWarDrums(power));
    voice.setCallbacks({
      onDuck: (ducked) => audio.setVoiceDuck(ducked),
      onSubtitle: (info) => renderVoiceBanner(info),
      onVoiceStart: (persona) => audio.playVoiceAccent(persona),
    });

    // Unlock atmospheric Great Wall wind, firelight crackle, ancient score & Web Speech on first gesture
    const unlockEvents = ["pointerdown", "pointerup", "click", "touchend", "keydown"];
    const unlockAudioOnce = () => {
      audio.unlock();
      voice.unlock();
      for (const evName of unlockEvents) {
        window.removeEventListener(evName, unlockAudioOnce, true);
      }
    };
    for (const evName of unlockEvents) {
      window.addEventListener(evName, unlockAudioOnce, { capture: true, passive: true });
    }

    // Periodic idle battlefield taunt checker when waiting for human turn
    setInterval(() => {
      const waitingHuman =
        matchActive &&
        document.body.dataset.phase === "play" &&
        !busy &&
        !chess.isGameOver() &&
        (config.mode === "duo" || chess.turn() === config.playerSide);
      if (!waitingHuman) return;
      const enemyColor = config.playerSide === "b" ? "w" : "b";
      const g = config.mode === "camp" ? GENERALS[config.generalId] : null;
      const enemySpeaker = g
        ? { type: g.piece, color: "b", portraitKey: g.portraitKey, name: L(g.name[0], g.name[1]) }
        : { type: "k", color: enemyColor };
      voice.tickIdle(true, enemySpeaker);
    }, 1000);

    // Phase 1 (Fast Boot): Load the 12 sculpted & rigged .glb models + terracotta maps with live progress
    try {
      await preloadWarriorAssets(passScene.renderer, (done, total) => {
        const pct = 16 + (done / Math.max(1, total)) * 72;
        setProgress(pct, L(`正在召唤 3D 兵马模型（${done}/${total}）…`, `Summoning 3D warriors (${done}/${total})…`));
      });
    } catch (err) {
      console.error("3D Chinese warrior GLB load degraded to fallback:", err);
    }

    setProgress(92, L("大军整肃列阵…", "Forming battle lines…"));
    passScene.populateGuardSentinels(WarriorPiece);

    // Set up initial picturesque 3D army formation behind the start menu!
    chess.reset();
    rebuildBoardFromChess();
    passScene.setMenuOrbit(true);

    bindUIEvents();
    bindCanvasInput();

    // Check if user opened a friend's invite link (#room=...)
    const invite = readRoomFromHash();
    if (invite) {
      joinRoomFromHash(invite);
    } else {
      // Default campaign radio to next unbeaten general
      const nextId = nextGeneralId();
      const radio = $("menu").querySelector(`input[name="adv"][value="${nextId}"]`);
      if (radio) radio.checked = true;
      refreshMenuUI();
      document.body.dataset.phase = "menu";
    }

    setProgress(100, L("列阵完毕！", "Ready!"));
    document.body.classList.add("in");

    // Render loop
    let prev = performance.now();
    function frame(now) {
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      const t = now / 1000;

      for (const p of allPieces) {
        p.update(t, dt);
      }
      duels.update(dt);
      passScene.update(t, dt);
      passScene.render();
    }
    requestAnimationFrame(frame);

    // Phase 2 & 3 (Non-blocking Background Upgrade): Stream high-res PBR textures into shared materials,
    // then incrementally capture WebGL-safe 2x SSAA 3D studio portraits 1 warrior per frame!
    streamWarriorTextures()
      .then(() =>
        render3DPortraitsAsync(passScene.renderer, passScene.envMap, (batch) => {
          portraits = { ...portraits, ...batch };
          populateStaticPortraits();
          if (matchActive) {
            updateArmyPanel();
            updatePrisonersTray();
          }
        })
      )
      .catch((err) => console.warn("Background PBR/portrait upgrade skipped:", err));
  } catch (err) {
    console.error("Boot failed:", err);
    window.__LC_SHOW_BOOT_ERROR__?.(
      L(
        `3D 场景初始化失败：${err?.message || err}（请确认浏览器已开启 WebGL / 硬件加速）`,
        `3D initialization failed: ${err?.message || err} (ensure WebGL is enabled)`
      )
    );
  }
}

boot();
