import { Game } from "./engine.js";

const canvas = document.getElementById("game");
if (canvas) {
  const game = new Game(canvas);
  window.__REDCAP__ = game;

  const btnAudio = document.getElementById("btn-audio");
  const btnPause = document.getElementById("btn-pause");
  const btnFullscreen = document.getElementById("btn-fullscreen");
  const stageShell = document.querySelector(".stage-shell") || document.documentElement;

  const syncAudioLabel = () => {
    if (!btnAudio) return;
    const label = game.audioStateLabel();
    const icon = label === "静音" ? "🔇" : label === "仅音效" ? "🔉" : "🔊";
    btnAudio.textContent = `${icon} ${label}`;
  };

  const syncFullscreenLabel = () => {
    if (!btnFullscreen) return;
    const isFs = !!document.fullscreenElement;
    btnFullscreen.textContent = isFs ? "🗗 退出全屏" : "⛶ 全屏";
  };

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (stageShell.requestFullscreen) {
        await stageShell.requestFullscreen();
      }
    } catch {
      /* ignore fullscreen permission errors */
    }
    syncFullscreenLabel();
    requestAnimationFrame(() => game.fit());
  };

  game.onAudioStateChange = syncAudioLabel;
  syncAudioLabel();
  syncFullscreenLabel();

  btnAudio?.addEventListener("click", () => {
    game.cycleAudioMode();
    canvas.focus?.();
  });

  btnPause?.addEventListener("click", () => {
    game.togglePause();
    canvas.focus?.();
  });

  btnFullscreen?.addEventListener("click", () => {
    toggleFullscreen();
    canvas.focus?.();
  });

  document.addEventListener("fullscreenchange", () => {
    syncFullscreenLabel();
    game.fit();
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "KeyF" && !e.ctrlKey && !e.metaKey && !e.altKey) {
      toggleFullscreen();
    }
  });

  // Bind multi-touch virtual gamepad with smooth thumb-slide support across D-pad
  const padEl = document.getElementById("touch-controls");
  const dpadEl = document.getElementById("dpad-cluster");
  const activePointers = new Map(); // pointerId -> { act, btn, isDpad }

  const refreshButtons = () => {
    const heldActs = new Set();
    for (const { act } of activePointers.values()) {
      if (act) heldActs.add(act);
    }
    const allActs = ["left", "right", "down", "jump", "run"];
    for (const act of allActs) {
      game.setVirtualButton(act, heldActs.has(act));
    }
    padEl?.querySelectorAll(".pad-btn").forEach((btn) => {
      btn.classList.toggle("active", heldActs.has(btn.dataset.act));
    });
  };

  const actAtPoint = (x, y) => {
    const el = document.elementFromPoint(x, y)?.closest?.(".pad-btn");
    return el ? { act: el.dataset.act, btn: el } : { act: null, btn: null };
  };

  padEl?.addEventListener(
    "pointerdown",
    (e) => {
      const btn = e.target.closest?.(".pad-btn");
      if (!btn) return;
      e.preventDefault();
      try {
        btn.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }
      activePointers.set(e.pointerId, { act: btn.dataset.act, btn, isDpad: dpadEl?.contains(btn) });
      refreshButtons();
    },
    { passive: false },
  );

  padEl?.addEventListener(
    "pointermove",
    (e) => {
      const cur = activePointers.get(e.pointerId);
      if (!cur || !cur.isDpad) return;
      e.preventDefault();
      const hit = actAtPoint(e.clientX, e.clientY);
      if (hit.act && ["left", "right", "down"].includes(hit.act)) {
        cur.act = hit.act;
        cur.btn = hit.btn;
        refreshButtons();
      }
    },
    { passive: false },
  );

  const releasePointer = (e) => {
    if (!activePointers.has(e.pointerId)) return;
    activePointers.delete(e.pointerId);
    refreshButtons();
  };

  padEl?.addEventListener("pointerup", releasePointer);
  padEl?.addEventListener("pointercancel", releasePointer);
  window.addEventListener("blur", () => {
    activePointers.clear();
    refreshButtons();
  });

  // Re-fit canvas once touch controls and web fonts finish layout
  requestAnimationFrame(() => game.fit());
  document.fonts?.ready?.then(() => game.fit());
}
