// Multi-level chess AI with piece-square tables, alpha-beta search, MVV-LVA ordering, and quiescence search.
// Operates strictly on chess.js instances so rules legality is always 100% authoritative.

import { Chess } from "chess.js";

const PIECE_VAL = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 20000 };

// Piece-square tables from White's perspective (rank 8 at index 0 -> rank 1 at index 7)
const PST = {
  p: [
    0, 0, 0, 0, 0, 0, 0, 0,
    50, 50, 50, 50, 50, 50, 50, 50,
    12, 12, 22, 32, 32, 22, 12, 12,
    6, 6, 12, 27, 27, 12, 6, 6,
    0, 0, 4, 24, 24, 4, 0, 0,
    5, -4, -8, 2, 2, -8, -4, 5,
    5, 10, 10, -20, -20, 10, 10, 5,
    0, 0, 0, 0, 0, 0, 0, 0,
  ],
  n: [
    -50, -40, -30, -30, -30, -30, -40, -50,
    -40, -20, 0, 4, 4, 0, -20, -40,
    -30, 4, 12, 18, 18, 12, 4, -30,
    -30, 6, 18, 24, 24, 18, 6, -30,
    -30, 4, 18, 24, 24, 18, 4, -30,
    -30, 6, 12, 16, 16, 12, 6, -30,
    -40, -20, 0, 5, 5, 0, -20, -40,
    -50, -40, -30, -30, -30, -30, -40, -50,
  ],
  b: [
    -20, -10, -10, -10, -10, -10, -10, -20,
    -10, 2, 0, 0, 0, 0, 2, -10,
    -10, 4, 8, 12, 12, 8, 4, -10,
    -10, 6, 10, 14, 14, 10, 6, -10,
    -10, 2, 12, 14, 14, 12, 2, -10,
    -10, 10, 10, 10, 10, 10, 10, -10,
    -10, 6, 0, 0, 0, 0, 6, -10,
    -20, -10, -10, -10, -10, -10, -10, -20,
  ],
  r: [
    0, 0, 2, 4, 4, 2, 0, 0,
    6, 12, 12, 12, 12, 12, 12, 6,
    -4, 0, 0, 0, 0, 0, 0, -4,
    -4, 0, 0, 0, 0, 0, 0, -4,
    -4, 0, 0, 0, 0, 0, 0, -4,
    -4, 0, 0, 0, 0, 0, 0, -4,
    -4, 0, 0, 0, 0, 0, 0, -4,
    0, 0, 4, 10, 10, 4, 0, 0,
  ],
  q: [
    -20, -10, -10, -5, -5, -10, -10, -20,
    -10, 0, 0, 0, 0, 0, 0, -10,
    -10, 0, 6, 6, 6, 6, 0, -10,
    -5, 0, 6, 8, 8, 6, 0, -5,
    0, 0, 6, 8, 8, 6, 0, -5,
    -10, 4, 6, 6, 6, 6, 0, -10,
    -10, 0, 4, 0, 0, 0, 0, -10,
    -20, -10, -10, -5, -5, -10, -10, -20,
  ],
  k: [
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -30, -40, -40, -50, -50, -40, -40, -30,
    -20, -30, -30, -40, -40, -30, -30, -20,
    -10, -20, -20, -20, -20, -20, -20, -10,
    20, 20, 0, 0, 0, 0, 20, 20,
    20, 32, 12, 0, 0, 12, 32, 20,
  ],
  k_end: [
    -40, -25, -20, -15, -15, -20, -25, -40,
    -25, -10, 0, 5, 5, 0, -10, -25,
    -20, 0, 18, 24, 24, 18, 0, -20,
    -15, 5, 24, 32, 32, 24, 5, -15,
    -15, 5, 24, 32, 32, 24, 5, -15,
    -20, 0, 18, 24, 24, 18, 0, -20,
    -25, -10, 0, 5, 5, 0, -10, -25,
    -40, -25, -20, -15, -15, -20, -25, -40,
  ],
};

function evaluate(chess) {
  if (chess.isCheckmate()) {
    return chess.turn() === "w" ? -99999 : 99999;
  }
  if (chess.isDraw()) return 0;

  const board = chess.board();
  let score = 0;
  let nonPawnMaterial = 0;
  let wBishops = 0;
  let bBishops = 0;

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (!p) continue;
      if (p.type !== "p" && p.type !== "k") nonPawnMaterial += PIECE_VAL[p.type];
      if (p.type === "b") {
        if (p.color === "w") wBishops++;
        else bBishops++;
      }
    }
  }
  const endgame = nonPawnMaterial < 2600;

  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const p = board[r][f];
      if (!p) continue;
      const idx = p.color === "w" ? r * 8 + f : (7 - r) * 8 + f;
      const table = p.type === "k" && endgame ? PST.k_end : PST[p.type];
      const val = PIECE_VAL[p.type] + table[idx];
      score += p.color === "w" ? val : -val;
    }
  }

  if (wBishops >= 2) score += 28;
  if (bBishops >= 2) score -= 28;
  return score;
}

function scoreMove(m) {
  let s = 0;
  if (m.captured) {
    s += 10 * PIECE_VAL[m.captured] - PIECE_VAL[m.piece] + 1000;
  }
  if (m.promotion) {
    s += PIECE_VAL[m.promotion] + 800;
  }
  if (m.san && (m.san.includes("+") || m.san.includes("#"))) {
    s += 120;
  }
  if (m.flags && (m.flags.includes("k") || m.flags.includes("q"))) {
    s += 65;
  }
  return s;
}

function quiesce(chess, alpha, beta, maximizing, qDepth, deadline) {
  const standPat = evaluate(chess);
  if (qDepth <= 0 || performance.now() > deadline) return standPat;

  if (maximizing) {
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
  } else {
    if (standPat <= alpha) return alpha;
    if (standPat < beta) beta = standPat;
  }

  const moves = chess
    .moves({ verbose: true })
    .filter((m) => m.captured || m.promotion);
  if (!moves.length) return standPat;
  moves.sort((a, b) => scoreMove(b) - scoreMove(a));

  for (const m of moves) {
    if (performance.now() > deadline) break;
    chess.move(m);
    const val = quiesce(chess, alpha, beta, !maximizing, qDepth - 1, deadline);
    chess.undo();
    if (maximizing) {
      if (val > alpha) alpha = val;
      if (alpha >= beta) return beta;
    } else {
      if (val < beta) beta = val;
      if (beta <= alpha) return alpha;
    }
  }
  return maximizing ? alpha : beta;
}

function alphaBeta(chess, depth, alpha, beta, maximizing, qDepth, deadline) {
  if (chess.isGameOver()) {
    if (chess.isCheckmate()) {
      return maximizing ? -99000 - depth * 100 : 99000 + depth * 100;
    }
    return 0;
  }
  if (depth <= 0 || performance.now() > deadline) {
    return qDepth > 0
      ? quiesce(chess, alpha, beta, maximizing, qDepth, deadline)
      : evaluate(chess);
  }

  const moves = chess.moves({ verbose: true });
  moves.sort((a, b) => scoreMove(b) - scoreMove(a));

  if (maximizing) {
    let best = -Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = alphaBeta(chess, depth - 1, alpha, beta, false, qDepth, deadline);
      chess.undo();
      if (val > best) best = val;
      if (best > alpha) alpha = best;
      if (alpha >= beta) break;
      if (performance.now() > deadline) break;
    }
    return best;
  } else {
    let best = Infinity;
    for (const m of moves) {
      chess.move(m);
      const val = alphaBeta(chess, depth - 1, alpha, beta, true, qDepth, deadline);
      chess.undo();
      if (val < best) best = val;
      if (best < beta) beta = best;
      if (beta <= alpha) break;
      if (performance.now() > deadline) break;
    }
    return best;
  }
}

const LEVEL_CFG = {
  1: { depth: 1, qDepth: 0, noise: 185, blunderRate: 0.22, timeMs: 120 },
  2: { depth: 2, qDepth: 1, noise: 95, blunderRate: 0.1, timeMs: 220 },
  3: { depth: 2, qDepth: 2, noise: 35, blunderRate: 0.03, timeMs: 360 },
  4: { depth: 3, qDepth: 2, noise: 12, blunderRate: 0.0, timeMs: 520 },
  5: { depth: 3, qDepth: 3, noise: 3, blunderRate: 0.0, timeMs: 850 },
};

/**
 * Compute a move for the current side to move on a cloned chess instance.
 * @param {import('chess.js').Chess} chess - Chess instance (not mutated).
 * @param {number} level - 1..5
 * @returns {object|null} verbose move object {from, to, promotion, san, ...}
 */
export function chooseBestMove(chess, level = 3) {
  const moves = chess.moves({ verbose: true });
  if (!moves.length) return null;
  if (moves.length === 1) return moves[0];

  const cfg = LEVEL_CFG[level] || LEVEL_CFG[3];
  const maximizing = chess.turn() === "w";
  const deadline = performance.now() + cfg.timeMs;

  // Clone via FEN so we never touch the live game
  const sim = new Chess(chess.fen());
  moves.sort((a, b) => scoreMove(b) - scoreMove(a));

  // Level 1/2 occasional human-like inaccuracy (avoid obvious self-mate if possible)
  if (cfg.blunderRate > 0 && Math.random() < cfg.blunderRate) {
    const pool = moves.slice(0, Math.min(moves.length, 8));
    return pool[Math.floor(Math.random() * pool.length)];
  }

  let scored = [];
  let alpha = -Infinity;
  let beta = Infinity;

  for (const m of moves) {
    sim.move(m);
    let val = alphaBeta(sim, cfg.depth - 1, alpha, beta, !maximizing, cfg.qDepth, deadline);
    sim.undo();
    // Small tie-breaking jitter scaled by skill level
    const noisyVal = val + (Math.random() - 0.5) * cfg.noise;
    scored.push({ move: m, val, noisyVal });
    if (maximizing && val > alpha) alpha = val;
    if (!maximizing && val < beta) beta = val;
    if (performance.now() > deadline && scored.length >= 6) break;
  }

  scored.sort((a, b) => (maximizing ? b.noisyVal - a.noisyVal : a.noisyVal - b.noisyVal));
  return scored[0].move;
}

export function computeHint(chess) {
  return chooseBestMove(chess, 4);
}
