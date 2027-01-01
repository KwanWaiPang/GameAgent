const BEST_SCORE_KEY = 'nightshift_best_score_v1';
export class ScoreManager {
    score = 0;
    bestScore = 0;
    distanceMeters = 0;
    topSpeedKmh = 0;
    nearMisses = 0;
    survivalTime = 0;
    streak = 0;
    bestStreak = 0;
    driftTime = 0;
    driftPoints = 0;
    driftGrace = 0;
    sincePass = Infinity;
    comboMultiplier = 1.0;
    comboTimer = 0; // 0..1 normalized decay bar
    comboMaxDuration = 5.2;
    constructor() {
        this.loadBestScore();
    }
    get distanceKm() {
        return this.distanceMeters / 1000;
    }
    get difficulty() {
        // Ramps smoothly from 0.0 -> 1.4 over ~140 seconds + distance
        return Math.min(1.45, this.survivalTime / 110.0 + this.distanceKm * 0.08);
    }
    update(dt, speedMps, speedKmh, isNitro, isWrecked) {
        if (isWrecked)
            return;
        if (speedKmh > 30)
            this.survivalTime += dt;
        this.sincePass += dt;
        if (this.sincePass > this.comboMaxDuration)
            this.streak = 0;
        const dMeters = Math.max(0, speedMps * dt);
        this.distanceMeters += dMeters;
        if (speedKmh > this.topSpeedKmh) {
            this.topSpeedKmh = speedKmh;
        }
        // High-speed Risk Bonus: driving >175 km/h sustains combo bar & multiplies distance points!
        const highSpeedRisk = speedKmh > 175 ? (speedKmh - 175) / 115 : 0;
        if (highSpeedRisk > 0.15) {
            this.comboTimer = Math.min(1.0, this.comboTimer + highSpeedRisk * 0.28 * dt);
        }
        else if (this.comboMultiplier > 1.0) {
            this.comboTimer -= (dt / this.comboMaxDuration);
            if (this.comboTimer <= 0) {
                this.comboTimer = 0;
                this.comboMultiplier = Math.max(1.0, +(this.comboMultiplier - 0.5).toFixed(1));
                if (this.comboMultiplier > 1.0)
                    this.comboTimer = 0.65;
            }
        }
        const nitroBonus = isNitro ? 1.45 : 1.0;
        const baseRate = dMeters * (1.15 + highSpeedRisk * 1.85) * nitroBonus;
        this.score += baseRate * this.comboMultiplier;
    }
    registerNearMiss(closingSpeedKmh, clearance = 1.48) {
        this.nearMisses++;
        this.streak++;
        this.bestStreak = Math.max(this.bestStreak, this.streak);
        this.sincePass = 0;
        this.comboMultiplier = Math.min(8.0, +(this.comboMultiplier + 0.5).toFixed(1));
        this.comboTimer = 1.0;
        const speedBonus = Math.round(Math.max(0, closingSpeedKmh - 60) * 1.8);
        const precision = Math.round(160 * Math.max(0, 1 - clearance / 1.48));
        const chain = Math.min(6, this.streak - 1) * 45;
        const points = Math.round((250 + speedBonus + precision + chain) * this.comboMultiplier);
        this.score += points;
        return { points, multiplier: this.comboMultiplier };
    }
    // Brief counter-steer corrections keep a slide alive. A stationary burnout
    // or pulling the handbrake while driving straight cannot earn points.
    updateDrift(dt, speed, slip, heading, handbrake) {
        if (!handbrake || speed < 72 || slip < 0.6 || Math.abs(heading) < 0.11) {
            this.driftGrace -= dt;
            if (this.driftGrace <= 0)
                this.driftTime = 0;
            return 0;
        }
        this.driftGrace = 0.22;
        const prev = Math.floor(this.driftTime / 0.4);
        this.driftTime += dt;
        if (Math.floor(this.driftTime / 0.4) === prev)
            return 0;
        const bonus = this.registerBonus(Math.round((65 + 0.5 * speed) * (1 + Math.min(5, prev) * 0.25)));
        this.driftPoints += bonus;
        return bonus;
    }
    registerBonus(rawPoints) {
        const pts = Math.round(rawPoints * Math.max(1.0, this.comboMultiplier * 0.5));
        this.score += pts;
        this.comboTimer = 1.0;
        return pts;
    }
    onCollisionPenalty() {
        this.streak = 0;
        this.driftTime = this.driftGrace = 0;
        this.sincePass = Infinity;
        this.comboMultiplier = 1.0;
        this.comboTimer = 0;
    }
    finalizeRun() {
        const finalScore = Math.floor(this.score);
        let isNewRecord = false;
        if (finalScore > this.bestScore) {
            this.bestScore = finalScore;
            isNewRecord = true;
            this.saveBestScore();
        }
        return { isNewRecord, finalScore, bestScore: this.bestScore };
    }
    reset() {
        this.score = 0;
        this.distanceMeters = 0;
        this.topSpeedKmh = 0;
        this.nearMisses = 0;
        this.survivalTime = 0;
        this.onCollisionPenalty();
        this.driftPoints = this.bestStreak = 0;
    }
    loadBestScore() {
        try {
            const v = Number(localStorage.getItem(BEST_SCORE_KEY) || '0');
            if (Number.isFinite(v) && v > 0)
                this.bestScore = Math.floor(v);
        }
        catch {
            // Ignore storage errors
        }
    }
    saveBestScore() {
        try {
            localStorage.setItem(BEST_SCORE_KEY, String(this.bestScore));
        }
        catch {
            // Ignore storage errors
        }
    }
}
