export const QUALITY_PRESETS = {
    LOW: {
        name: 'LOW',
        pixelRatioCap: 1.0,
        msaaSamples: 0,
        enablePlanarReflection: false,
        planarReflectionScale: 0.25,
        shadowMapSize: 1024,
        enableShadows: false,
        rainCount: 2500,
        sprayMaxParticles: 120,
        bloomStrength: 0.28,
        lensRainStrength: 0.0,
        motionBlurStrength: 0.0,
        anisotropy: 2,
    },
    MEDIUM: {
        name: 'MEDIUM',
        pixelRatioCap: 1.25,
        msaaSamples: 2,
        enablePlanarReflection: true,
        planarReflectionScale: 0.35,
        shadowMapSize: 1024,
        enableShadows: true,
        rainCount: 5500,
        sprayMaxParticles: 240,
        bloomStrength: 0.34,
        lensRainStrength: 0.55,
        motionBlurStrength: 0.35,
        anisotropy: 4,
    },
    HIGH: {
        name: 'HIGH',
        pixelRatioCap: 1.5,
        msaaSamples: 4,
        enablePlanarReflection: true,
        planarReflectionScale: 0.5,
        shadowMapSize: 2048,
        enableShadows: true,
        rainCount: 9000,
        sprayMaxParticles: 380,
        bloomStrength: 0.38,
        lensRainStrength: 0.85,
        motionBlurStrength: 0.55,
        anisotropy: 8,
    },
    ULTRA: {
        name: 'ULTRA',
        pixelRatioCap: 2.0,
        msaaSamples: 4,
        enablePlanarReflection: true,
        planarReflectionScale: 0.65,
        shadowMapSize: 2048,
        enableShadows: true,
        rainCount: 13000,
        sprayMaxParticles: 520,
        bloomStrength: 0.42,
        lensRainStrength: 1.0,
        motionBlurStrength: 0.7,
        anisotropy: 16,
    },
};
const STORAGE_KEY = 'nightshift_settings_v1';
export class QualityManager {
    currentPreset = 'HIGH';
    dynamicResolutionEnabled = true;
    drsScale = 1.0;
    masterVolume = 0.8;
    showTelemetry = false;
    frameTimes = new Float64Array(90);
    writeIndex = 0;
    samples = 0;
    totalMs = 0;
    drsCooldown = 0;
    listeners = [];
    constructor() {
        this.loadFromStorage();
    }
    get spec() {
        return QUALITY_PRESETS[this.currentPreset];
    }
    setPreset(preset) {
        this.currentPreset = preset;
        this.drsScale = 1.0;
        this.clearHistory();
        this.saveToStorage();
        const s = this.spec;
        for (const cb of this.listeners)
            cb(s);
    }
    onChange(cb) {
        this.listeners.push(cb);
    }
    /**
     * Monitors real frame duration (ms) and scales internal render resolution smoothly
     * if GPU falls below 50 FPS or recovers consistently above 59 FPS.
     */
    clearHistory() {
        this.writeIndex = this.samples = this.totalMs = 0;
        this.drsCooldown = 1;
    }
    recordFrame(dtSeconds) {
        const ms = dtSeconds * 1000;
        if (this.samples === this.frameTimes.length)
            this.totalMs -= this.frameTimes[this.writeIndex];
        else
            this.samples++;
        this.totalMs += ms;
        this.frameTimes[this.writeIndex] = ms;
        this.writeIndex = (this.writeIndex + 1) % this.frameTimes.length;
        const avgMs = this.totalMs / this.samples;
        const fps = 1000 / Math.max(1, avgMs);
        let drsChanged = false;
        this.drsCooldown -= dtSeconds;
        if (this.dynamicResolutionEnabled && this.samples >= 60 && this.drsCooldown <= 0) {
            if (avgMs > 20.5 && this.drsScale > 0.68) {
                this.drsScale = Math.max(0.68, +(this.drsScale - 0.08).toFixed(2));
                this.drsCooldown = 2.0;
                drsChanged = true;
            }
            else if (avgMs < 17.15 && this.drsScale < 1.0) {
                this.drsScale = Math.min(1.0, +(this.drsScale + 0.06).toFixed(2));
                this.drsCooldown = 3.0;
                drsChanged = true;
            }
        }
        return { fps, avgMs, drsChanged };
    }
    saveToStorage() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify({
                preset: this.currentPreset,
                drs: this.dynamicResolutionEnabled,
                vol: this.masterVolume,
                telemetry: this.showTelemetry,
            }));
        }
        catch {
            // Ignore storage quota / private mode restrictions
        }
    }
    loadFromStorage() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw)
                return;
            const parsed = JSON.parse(raw);
            if (typeof parsed.preset === 'string' && Object.hasOwn(QUALITY_PRESETS, parsed.preset)) {
                this.currentPreset = parsed.preset;
            }
            if (typeof parsed.drs === 'boolean')
                this.dynamicResolutionEnabled = parsed.drs;
            if (typeof parsed.vol === 'number')
                this.masterVolume = Math.max(0, Math.min(1, parsed.vol));
            if (typeof parsed.telemetry === 'boolean')
                this.showTelemetry = parsed.telemetry;
        }
        catch {
            // Default settings
        }
    }
}
