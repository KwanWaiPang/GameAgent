// Procedural ancient Chinese military audio synthesizer using Web Audio API:
// War drums (战鼓), guzheng pentatonic chimes, sword/halberd clangs, cavalry hooves,
// Bagua spell resonance, stone petrification/shatter, thunder, and victory brass/chime stingers.

class ChineseBattleAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    try {
      const saved = localStorage.getItem("living-chess-cn-sound");
      if (saved === "0") this.enabled = false;
    } catch {}
  }

  ensure() {
    if (!this.enabled) return null;
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setEnabled(on) {
    this.enabled = !!on;
    try {
      localStorage.setItem("living-chess-cn-sound", this.enabled ? "1" : "0");
    } catch {}
  }

  noiseBuffer(ctx, duration = 0.4) {
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  // Deep Chinese war drum (战鼓)
  playDrum(power = 0.7, pitch = 88) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(pitch * 1.65, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.62, t + 0.24);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.32 * power, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.34);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.36);

    // Drumhead slap noise
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer(ctx, 0.12);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 340;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.16 * power, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    n.connect(f).connect(ng).connect(ctx.destination);
    n.start(t);
  }

  // Subtle jade click when picking a piece
  playSelect() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(880, t);
    osc.frequency.exponentialRampToValueAtTime(1174, t + 0.06);
    gain.gain.setValueAtTime(0.08, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.1);
  }

  // Footstep / piece march thud
  playStep(isHorse = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer(ctx, 0.08);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = isHorse ? 720 : 260;
    f.Q.value = isHorse ? 2.4 : 1.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(isHorse ? 0.14 : 0.11, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.075);
    n.connect(f).connect(g).connect(ctx.destination);
    n.start(t);
  }

  // Steel sword / halberd clash (金铁交鸣)
  playClang(intensity = 1.0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const freqs = [1180, 1790, 2640, 3920];
    freqs.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = idx % 2 ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(hz * (0.96 + Math.random() * 0.08), t);
      osc.frequency.exponentialRampToValueAtTime(hz * 0.88, t + 0.32);
      gain.gain.setValueAtTime((0.08 / (idx + 1)) * intensity, t);
      gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.24 + idx * 0.05);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.42);
    });
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer(ctx, 0.1);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2400;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.18 * intensity, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
    n.connect(hp).connect(ng).connect(ctx.destination);
    n.start(t);
  }

  // Blade whoosh (劈风声)
  playWhoosh() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer(ctx, 0.22);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(420, t);
    f.frequency.exponentialRampToValueAtTime(1650, t + 0.12);
    f.frequency.exponentialRampToValueAtTime(320, t + 0.22);
    f.Q.value = 1.6;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, t);
    g.gain.linearRampToValueAtTime(0.18, t + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    n.connect(f).connect(g).connect(ctx.destination);
    n.start(t);
  }

  // Strategist Bagua talisman spell (羽士八卦法阵)
  playSpell() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Chinese pentatonic shimmer (D5, E5, A5, B5, D6)
    const notes = [587.33, 659.25, 880, 987.77, 1174.66];
    notes.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      const st = t + i * 0.075;
      osc.frequency.setValueAtTime(hz, st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.11, st + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0008, st + 0.85);
      osc.connect(g).connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 0.9);
    });
  }

  // Stone petrification / terracotta shatter
  playStone(shatter = false) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer(ctx, shatter ? 0.55 : 0.35);
    const f = ctx.createBiquadFilter();
    f.type = shatter ? "bandpass" : "lowpass";
    f.frequency.setValueAtTime(shatter ? 980 : 420, t);
    f.frequency.exponentialRampToValueAtTime(140, t + (shatter ? 0.5 : 0.32));
    const g = ctx.createGain();
    g.gain.setValueAtTime(shatter ? 0.34 : 0.2, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + (shatter ? 0.52 : 0.34));
    n.connect(f).connect(g).connect(ctx.destination);
    n.start(t);
    this.playDrum(shatter ? 0.95 : 0.45, shatter ? 56 : 72);
  }

  // Thunder strike for Heavenly Thunder finisher
  playThunder() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer(ctx, 1.1);
    const f = ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(2200, t);
    f.frequency.exponentialRampToValueAtTime(95, t + 1.0);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.45, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.05);
    n.connect(f).connect(g).connect(ctx.destination);
    n.start(t);
  }

  // Check warning gong + drum (将军!)
  playCheck() {
    this.playDrum(0.85, 76);
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    [392, 587.33, 783.99].forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(hz, t + 0.04);
      g.gain.setValueAtTime(0.11 / (i + 1), t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.72);
      osc.connect(g).connect(ctx.destination);
      osc.start(t + 0.04);
      osc.stop(t + 0.76);
    });
  }

  // Victory / Defeat pentatonic guzheng phrase
  playFanfare(win = true) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const notes = win
      ? [293.66, 329.63, 440, 587.33, 659.25, 880]
      : [440, 392, 329.63, 293.66, 220];
    notes.forEach((hz, i) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "triangle";
      const st = t + i * 0.12;
      osc.frequency.setValueAtTime(hz, st);
      g.gain.setValueAtTime(0.001, st);
      g.gain.linearRampToValueAtTime(0.14, st + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, st + 1.1);
      osc.connect(g).connect(ctx.destination);
      osc.start(st);
      osc.stop(st + 1.15);
    });
    this.playDrum(0.9, win ? 92 : 62);
  }
}

export const audio = new ChineseBattleAudio();
