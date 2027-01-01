export class UIManager {
    loadingOverlay = document.getElementById('loading-overlay');
    loadingFill = document.getElementById('loading-bar-fill');
    loadingStatus = document.getElementById('loading-status');
    menuOverlay = document.getElementById('menu-overlay');
    menuBestScore = document.getElementById('menu-best-score');
    menuQualityBadge = document.getElementById('menu-quality-badge');
    settingsModal = document.getElementById('settings-modal');
    controlsModal = document.getElementById('controls-modal');
    hudOverlay = document.getElementById('hud-overlay');
    hudScore = document.getElementById('hud-score');
    hudDistance = document.getElementById('hud-distance');
    hudNearMiss = document.getElementById('hud-nearmiss');
    hudComboBox = document.getElementById('hud-combo-box');
    hudCombo = document.getElementById('hud-combo');
    hudComboBar = document.getElementById('hud-combo-bar');
    hudIntegrityText = document.getElementById('hud-integrity-text');
    hudIntegrityFill = document.getElementById('hud-integrity-fill');
    hudEventBanner = document.getElementById('hud-event-banner');
    hudEventKicker = document.getElementById('hud-event-kicker');
    hudEventTitle = document.getElementById('hud-event-title');
    hudCalloutFeed = document.getElementById('hud-callout-feed');
    hudCameraName = document.getElementById('hud-camera-name');
    hudTelemetry = document.getElementById('hud-telemetry');
    hudRpmFill = document.getElementById('hud-rpm-fill');
    hudGear = document.getElementById('hud-gear');
    hudSpeed = document.getElementById('hud-speed');
    hudNitroPct = document.getElementById('hud-nitro-pct');
    hudNitroFill = document.getElementById('hud-nitro-fill');
    pauseOverlay = document.getElementById('pause-overlay');
    gameoverOverlay = document.getElementById('gameover-overlay');
    goReason = document.getElementById('gameover-reason');
    goNewBest = document.getElementById('gameover-new-best');
    goFinalScore = document.getElementById('go-final-score');
    goDistance = document.getElementById('go-distance');
    goTopSpeed = document.getElementById('go-top-speed');
    goNearMisses = document.getElementById('go-near-misses');
    goBestScore = document.getElementById('go-best-score');
    bannerTime = 0;
    constructor(quality, cb) {
        this.syncSettingsControls(quality);
        // Main Menu buttons
        document.getElementById('btn-play').addEventListener('click', () => {
            cb.onUiSound(true);
            cb.onStartPlay();
        });
        document.getElementById('btn-settings').addEventListener('click', () => {
            cb.onUiSound();
            this.settingsModal.classList.add('active');
        });
        document.getElementById('btn-controls').addEventListener('click', () => {
            cb.onUiSound();
            this.controlsModal.classList.add('active');
        });
        // Settings Modal
        const closeSettings = () => {
            cb.onUiSound();
            this.settingsModal.classList.remove('active');
        };
        document.getElementById('btn-close-settings').addEventListener('click', closeSettings);
        document.getElementById('btn-save-settings').addEventListener('click', closeSettings);
        const qGroup = document.getElementById('quality-selector');
        qGroup.querySelectorAll('button[data-quality]').forEach((btn) => {
            btn.addEventListener('click', () => {
                const q = btn.dataset.quality;
                cb.onUiSound();
                cb.onQualitySelected(q);
                this.syncSettingsControls(quality);
            });
        });
        const drsBtn = document.getElementById('btn-toggle-drs');
        drsBtn.addEventListener('click', () => {
            cb.onUiSound();
            cb.onDrsToggled(!quality.dynamicResolutionEnabled);
            this.syncSettingsControls(quality);
        });
        const fpsBtn = document.getElementById('btn-toggle-fps');
        fpsBtn.addEventListener('click', () => {
            cb.onUiSound();
            cb.onTelemetryToggled(!quality.showTelemetry);
            this.syncSettingsControls(quality);
        });
        const volInput = document.getElementById('input-volume');
        const volLabel = document.getElementById('label-volume');
        volInput.addEventListener('input', () => {
            const pct = Number(volInput.value);
            volLabel.textContent = `${pct}%`;
            cb.onVolumeChanged(pct / 100);
        });
        // Controls Modal
        const closeControls = () => {
            cb.onUiSound();
            this.controlsModal.classList.remove('active');
        };
        document.getElementById('btn-close-controls').addEventListener('click', closeControls);
        document.getElementById('btn-ok-controls').addEventListener('click', closeControls);
        // Pause Overlay & HUD Pause button
        document.getElementById('btn-hud-pause').addEventListener('click', () => {
            cb.onUiSound();
            cb.onTogglePause();
        });
        document.getElementById('btn-resume').addEventListener('click', () => {
            cb.onUiSound(true);
            cb.onResume();
        });
        document.getElementById('btn-pause-restart').addEventListener('click', () => {
            cb.onUiSound(true);
            cb.onRestart();
        });
        document.getElementById('btn-pause-settings').addEventListener('click', () => {
            cb.onUiSound();
            this.settingsModal.classList.add('active');
        });
        document.getElementById('btn-pause-menu').addEventListener('click', () => {
            cb.onUiSound();
            cb.onReturnToMenu();
        });
        // Game Over Overlay
        document.getElementById('btn-play-again').addEventListener('click', () => {
            cb.onUiSound(true);
            cb.onRestart();
        });
        document.getElementById('btn-go-menu').addEventListener('click', () => {
            cb.onUiSound();
            cb.onReturnToMenu();
        });
    }
    get dialogOpen() {
        return this.controlsModal.classList.contains('active') || this.settingsModal.classList.contains('active');
    }
    closeDialog() {
        if (!this.dialogOpen)
            return false;
        this.controlsModal.classList.remove('active');
        this.settingsModal.classList.remove('active');
        return true;
    }
    syncSettingsControls(quality) {
        this.menuQualityBadge.textContent = quality.currentPreset;
        document.querySelectorAll('#quality-selector .seg-btn').forEach((el) => {
            const b = el;
            b.classList.toggle('active', b.dataset.quality === quality.currentPreset);
        });
        const drsBtn = document.getElementById('btn-toggle-drs');
        drsBtn.textContent = quality.dynamicResolutionEnabled ? 'ENABLED' : 'DISABLED';
        drsBtn.classList.toggle('active', quality.dynamicResolutionEnabled);
        const fpsBtn = document.getElementById('btn-toggle-fps');
        fpsBtn.textContent = quality.showTelemetry ? 'VISIBLE' : 'HIDDEN';
        fpsBtn.classList.toggle('active', quality.showTelemetry);
        this.hudTelemetry.classList.toggle('hidden', !quality.showTelemetry);
        const volInput = document.getElementById('input-volume');
        const volLabel = document.getElementById('label-volume');
        const pct = Math.round(quality.masterVolume * 100);
        volInput.value = String(pct);
        volLabel.textContent = `${pct}%`;
    }
    setLoadingProgress(pct, statusText) {
        this.loadingFill.style.width = `${Math.max(5, Math.min(100, pct))}%`;
        this.loadingStatus.textContent = statusText;
    }
    showMainMenu(bestScore) {
        this.loadingOverlay.classList.remove('active');
        this.pauseOverlay.classList.remove('active');
        this.gameoverOverlay.classList.remove('active');
        this.hudOverlay.classList.remove('active');
        this.menuBestScore.textContent = bestScore.toLocaleString('en-US');
        this.menuOverlay.classList.add('active');
    }
    showGameplayHUD() {
        this.hudCalloutFeed.replaceChildren();
        if (document.activeElement instanceof HTMLElement)
            document.activeElement.blur();
        this.loadingOverlay.classList.remove('active');
        this.menuOverlay.classList.remove('active');
        this.pauseOverlay.classList.remove('active');
        this.gameoverOverlay.classList.remove('active');
        this.settingsModal.classList.remove('active');
        this.controlsModal.classList.remove('active');
        this.hudOverlay.classList.add('active');
    }
    setPaused(paused) {
        this.pauseOverlay.classList.toggle('active', paused);
        if (!paused) {
            this.settingsModal.classList.remove('active');
        }
    }
    showGameOver(stats) {
        this.hudOverlay.classList.remove('active');
        this.pauseOverlay.classList.remove('active');
        document.getElementById('go-streak').textContent = String(stats.bestStreak);
        document.getElementById('go-drift').textContent = stats.driftPoints.toLocaleString('en-US');
        this.goReason.textContent = stats.reason;
        this.goNewBest.classList.toggle('hidden', !stats.isNewRecord);
        this.goFinalScore.textContent = stats.finalScore.toLocaleString('en-US');
        this.goDistance.textContent = `${stats.distanceKm.toFixed(2)} km`;
        this.goTopSpeed.textContent = `${Math.round(stats.topSpeedKmh)} km/h`;
        this.goNearMisses.textContent = String(stats.nearMisses);
        this.goBestScore.textContent = stats.bestScore.toLocaleString('en-US');
        this.gameoverOverlay.classList.add('active');
    }
    setCameraLabel(label) {
        this.hudCameraName.textContent = label;
    }
    showEventBanner(kicker, title, durationSec = 3.2) {
        this.hudEventKicker.textContent = kicker;
        this.hudEventTitle.textContent = title;
        this.hudEventBanner.classList.add('active');
        this.bannerTime = durationSec;
    }
    updateBanner(dt) {
        if (this.bannerTime <= 0)
            return;
        this.bannerTime -= dt;
        if (this.bannerTime <= 0)
            this.hudEventBanner.classList.remove('active');
    }
    pushCallout(text) {
        const chip = document.createElement('div');
        chip.className = 'callout-chip';
        chip.textContent = text;
        this.hudCalloutFeed.appendChild(chip);
        while (this.hudCalloutFeed.children.length > 3) {
            this.hudCalloutFeed.removeChild(this.hudCalloutFeed.firstChild);
        }
        window.setTimeout(() => {
            if (chip.parentElement)
                chip.parentElement.removeChild(chip);
        }, 1350);
    }
    updateHUD(data) {
        this.hudScore.textContent = Math.floor(data.score).toLocaleString('en-US');
        this.hudDistance.textContent = `${data.distanceKm.toFixed(2)} km`;
        this.hudNearMiss.textContent = String(data.nearMisses);
        this.hudCombo.textContent = `x${data.combo.toFixed(1)}`;
        this.hudComboBar.style.width = `${Math.round(data.comboBar * 100)}%`;
        this.hudComboBox.classList.toggle('hot', data.combo >= 2.0);
        const intPct = Math.ceil(data.integrity);
        this.hudIntegrityText.textContent = `${intPct}%`;
        this.hudIntegrityFill.style.width = `${intPct}%`;
        this.hudIntegrityFill.classList.toggle('warn', intPct <= 55 && intPct > 25);
        this.hudIntegrityFill.classList.toggle('critical', intPct <= 25);
        const spd = Math.round(data.speedKmh);
        this.hudSpeed.textContent = String(spd).padStart(3, '0');
        this.hudGear.textContent = data.gear === 0 ? 'R' : String(data.gear);
        const rpmPct = Math.min(100, Math.max(8, ((data.rpm - 900) / 7300) * 100));
        this.hudRpmFill.style.width = `${rpmPct.toFixed(1)}%`;
        const nitroPct = Math.round(data.nitroCharge);
        this.hudNitroPct.textContent = data.boostLocked ? `REFILL ${nitroPct}/18` : `${nitroPct}%`;
        this.hudNitroFill.style.width = `${nitroPct}%`;
        this.hudNitroFill.classList.toggle('active', data.isNitroActive);
        if (!this.hudTelemetry.classList.contains('hidden')) {
            this.hudTelemetry.textContent = `${Math.round(data.fps)} FPS • ${data.avgMs.toFixed(1)} ms • ${data.drawCalls} DC`;
        }
    }
}
