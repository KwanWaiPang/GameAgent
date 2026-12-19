import { BLACK, GoEngine } from "./engine.js";
import { matchToSgf, matchWorthSaving, restoreMatch, snapshotMatch } from "./match-save.js";

function assert(cond, msg) {
  if (!cond) throw new Error(msg);
}

function testRoundTrip() {
  const engine = new GoEngine(9, 7.5);
  assert(engine.play(2, 2).ok, "black");
  assert(engine.play(6, 6).ok, "white");
  assert(engine.pass().ok, "pass");
  const snap = snapshotMatch(engine, { mode: "ai", difficulty: "k6", humanColor: "black" });
  assert(matchWorthSaving(snap), "worth saving");
  const restored = restoreMatch(snap);
  assert(restored, "restored");
  assert(restored.moveHistory.length === 3, "moves restored");
  assert(restored.board[2][2] === BLACK, "black stone");
  assert(restored.toPlay !== BLACK, "after black pass white to play");
  assert(restored.consecutivePasses === 1, "one pass");
}

function testHandicapAndScore() {
  const engine = new GoEngine(9, 0);
  assert(engine.applyHandicap(2).ok, "handicap");
  assert(engine.play(4, 4).ok, "white plays");
  engine.beginScoring({ markDead: false });
  engine.deadMarks = new Set();
  const snap = snapshotMatch(engine, { mode: "human" });
  const restored = restoreMatch(snap);
  assert(restored.handicap === 2, "handicap kept");
  assert(restored.phase === "scoring", "scoring kept");
  assert(restored.board[4][4] === 2, "white stone kept");
}

function testSgf() {
  const engine = new GoEngine(9, 7.5);
  engine.play(2, 2);
  engine.pass();
  const sgf = matchToSgf(engine, { blackName: "黑", whiteName: "白" });
  assert(sgf.includes("SZ[9]"), sgf);
  assert(sgf.includes(";B[cc]"), sgf);
  assert(sgf.includes(";W[]"), sgf);
}

testRoundTrip();
testHandicapAndScore();
testSgf();
console.log("All match save tests passed.");
