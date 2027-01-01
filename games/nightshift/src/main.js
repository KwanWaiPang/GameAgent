import { NightshiftGame } from './core/NightshiftGame.js';
const canvas = document.getElementById('game-canvas');
if (!canvas) {
    throw new Error('Fatal: #game-canvas not found in DOM.');
}
async function start(canvas) {
    const game = new NightshiftGame(canvas);
    await game.boot();
}
start(canvas).catch((err) => {
    console.error('nightshift：赛车 启动失败:', err);
    const statusEl = document.getElementById('loading-status');
    if (statusEl) {
        statusEl.textContent = `Initialization error: ${err instanceof Error ? err.message : String(err)}`;
    }
});
