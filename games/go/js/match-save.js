/**
 * 当前对局的本地保存和 SGF 导出。
 * 解题和经典棋谱不走这里，它们各有自己的进度。
 */

import { BLACK, GoEngine } from "./engine.js";

export const MATCH_SAVE_KEY = "go-hub-match-v1";

const SGF_FILES = "abcdefghijklmnopqrstuvwxyz";

export function snapshotMatch(engine, meta = {}) {
  return {
    v: 1,
    mode: meta.mode || "human",
    size: engine.size,
    komi: engine.komi,
    handicap: engine.handicap || 0,
    difficulty: meta.difficulty || "k6",
    humanColor: meta.humanColor || "black",
    toPlay: engine.toPlay,
    phase: engine.phase,
    consecutivePasses: engine.consecutivePasses,
    moves: engine.moveHistory.map((move) =>
      move.type === "pass"
        ? { type: "pass", color: move.color }
        : { type: "play", x: move.x, y: move.y, color: move.color }
    ),
    deadMarks: [...engine.deadMarks],
    resultType: engine.result?.type || null,
    resignLoser: engine.result?.type === "resign" ? (engine.result.winner === BLACK ? 2 : 1) : null,
  };
}

export function matchWorthSaving(snapshot) {
  if (!snapshot || snapshot.v !== 1) return false;
  if (!["human", "ai", "record"].includes(snapshot.mode)) return false;
  return (snapshot.moves && snapshot.moves.length > 0) || snapshot.handicap >= 2 || snapshot.phase !== "playing";
}

export function restoreMatch(snapshot) {
  if (!matchWorthSaving(snapshot)) return null;
  const size = Number(snapshot.size);
  const komi = Number(snapshot.komi);
  if (![9, 13, 19].includes(size) || !Number.isFinite(komi)) return null;

  const engine = new GoEngine(size, komi, { autoDead: false });
  if (snapshot.handicap >= 2) {
    const placed = engine.applyHandicap(snapshot.handicap);
    if (!placed.ok) return null;
  }

  for (const move of snapshot.moves || []) {
    if (move.type === "pass") {
      const res = engine.pass();
      if (!res.ok) return null;
      continue;
    }
    if (engine.toPlay !== move.color) return null;
    const res = engine.play(move.x, move.y);
    if (!res.ok) return null;
  }

  if (snapshot.phase === "scoring" || snapshot.resultType === "score") {
    if (engine.phase === "playing") engine.beginScoring({ markDead: false });
    engine.deadMarks = new Set(Array.isArray(snapshot.deadMarks) ? snapshot.deadMarks : []);
    if (snapshot.resultType === "score") {
      const scored = engine.score();
      if (!scored.ok) return null;
    }
  } else if (snapshot.resultType === "resign") {
    const loser = snapshot.resignLoser === 2 ? 2 : 1;
    const res = engine.resign(loser);
    if (!res.ok) return null;
  }

  return engine;
}

function sgfPoint(x, y) {
  return `${SGF_FILES[x] || ""}${SGF_FILES[y] || ""}`;
}

export function matchToSgf(engine, meta = {}) {
  const lines = [
    "(;FF[4]GM[1]CA[UTF-8]",
    `SZ[${engine.size}]KM[${engine.komi}]`,
  ];
  if (meta.blackName || meta.whiteName) {
    lines.push(`PB[${meta.blackName || "黑"}]PW[${meta.whiteName || "白"}]`);
  }
  if (engine.handicap >= 2) {
    const setup = new GoEngine(engine.size, engine.komi, { autoDead: false });
    setup.applyHandicap(engine.handicap);
    const stones = [];
    for (let y = 0; y < engine.size; y++) {
      for (let x = 0; x < engine.size; x++) {
        if (setup.board[y][x] === BLACK) stones.push(`[${sgfPoint(x, y)}]`);
      }
    }
    lines.push(`HA[${engine.handicap}]PL[W]`);
    if (stones.length) lines.push(`AB${stones.join("")}`);
  }
  for (const move of engine.moveHistory) {
    const tag = move.color === BLACK ? "B" : "W";
    lines.push(move.type === "pass" ? `;${tag}[]` : `;${tag}[${sgfPoint(move.x, move.y)}]`);
  }
  if (engine.result?.type === "resign") {
    lines.push(`RE[${engine.result.winner === BLACK ? "B" : "W"}+R]`);
  } else if (engine.result?.type === "score" && engine.result.text) {
    lines.push(`RE[${engine.result.text}]`);
  }
  lines.push(")");
  return lines.join("");
}
