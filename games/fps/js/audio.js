/** 枪声与战术音效：优先播放 WAV 采样，叠加程序化噪声冲击与距离空间感，支持主音量调节 */
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.noiseBuf = null;
    this.volume = 0.75;
    this.buffers = {};
    this.ready = this.loadAll();
  }

  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);

      // 预生成 1 秒白噪声 Buffer，供爆炸/霰弹/脚步/撞击滤波复用
      const len = this.ctx.sampleRate;
      const nb = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const ch = nb.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
      this.noiseBuf = nb;
    }
    if (this.ctx.state === "suspended") this.ctx.resume();
    return this.ctx;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, Number(v) || 0));
    if (this.master && this.ctx) {
      this.master.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.02);
    }
  }

  outNode() {
    this.ensure();
    return this.master || this.ctx?.destination;
  }

  async loadAll() {
    const files = {
      ak: "./assets/ak47_shot.wav",
      pistol: "./assets/pistol_shot.wav",
      reload: "./assets/reload.wav",
    };
    const ctx = this.ensure();
    if (!ctx) return;
    await Promise.all(
      Object.entries(files).map(async ([key, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) throw new Error(String(res.status));
          const arr = await res.arrayBuffer();
          this.buffers[key] = await ctx.decodeAudioData(arr.slice(0));
        } catch (e) {
          console.warn("SFX load failed", key, e);
        }
      })
    );
  }

  playBuffer(key, opts = {}) {
    const ctx = this.ensure();
    const buf = this.buffers[key];
    const dest = this.outNode();
    if (!ctx || !buf || !dest) return false;
    const src = ctx.createBufferSource();
    const g = ctx.createGain();
    src.buffer = buf;
    src.playbackRate.value = opts.rate ?? 1;
    g.gain.value = opts.gain ?? 0.7;
    if (opts.lowpass && ctx.createBiquadFilter) {
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.value = opts.lowpass;
      src.connect(f);
      f.connect(g);
    } else {
      src.connect(g);
    }
    g.connect(dest);
    src.start(0);
    return true;
  }

  noise(dur, { freq = 1200, type = "bandpass", gain = 0.08, q = 0.9, delay = 0 } = {}) {
    const ctx = this.ensure();
    const dest = this.outNode();
    if (!ctx || !this.noiseBuf || !dest) return;
    const t0 = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(freq, t0);
    filter.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(dest);
    src.start(t0, Math.random() * 0.4, dur + 0.02);
  }

  tone(freq, dur, type = "square", gain = 0.04, slide = 0, delay = 0) {
    const ctx = this.ensure();
    const dest = this.outNode();
    if (!ctx || !dest) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(28, freq + slide), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(dest);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  shoot(heavy = false, weaponId = "") {
    this.ensure();
    this.tone(48, 0.035, "triangle", 0.06, -24);
    if (weaponId === "shotgun") {
      this.noise(0.22, { freq: 950, type: "lowpass", gain: 0.28 });
      this.tone(95, 0.16, "sawtooth", 0.12, -72);
      this.tone(52, 0.15, "triangle", 0.09, -32);
      // 泵动上膛声
      this.noise(0.06, { freq: 2400, type: "bandpass", gain: 0.05, delay: 0.28 });
      this.tone(360, 0.045, "square", 0.025, -90, 0.31);
      return;
    }
    if (weaponId === "sniper") {
      this.playBuffer("ak", { gain: 0.85, rate: 0.72 });
      this.noise(0.26, { freq: 1600, type: "lowpass", gain: 0.24 });
      this.tone(175, 0.16, "sawtooth", 0.11, -115);
      this.tone(68, 0.22, "triangle", 0.09, -42);
      // 拉栓机械声
      this.tone(520, 0.04, "square", 0.028, -120, 0.42);
      this.tone(640, 0.045, "square", 0.03, 140, 0.62);
      return;
    }
    if (weaponId === "m4") {
      const ok = this.playBuffer("ak", {
        gain: 0.88,
        rate: 1.1 + Math.random() * 0.05,
      });
      this.noise(0.06, { freq: 2800, type: "bandpass", gain: 0.06 });
      if (!ok) {
        this.tone(160, 0.09, "sawtooth", 0.065, -90);
        this.tone(72, 0.08, "triangle", 0.045, -35);
      }
      return;
    }
    const key = heavy ? "ak" : "pistol";
    const ok = this.playBuffer(key, {
      gain: heavy ? 1.02 : 0.86,
      rate: 0.96 + Math.random() * 0.08,
    });
    if (!ok) {
      this.noise(heavy ? 0.11 : 0.07, { freq: 1400, type: "lowpass", gain: 0.14 });
      this.tone(heavy ? 120 : 200, heavy ? 0.11 : 0.07, "sawtooth", 0.07, -90);
    }
  }

  /** 敌/我 AI 枪声：按距离衰减 + 远距低通滤波 */
  enemyShoot(distance = 12, weaponId = "rifle") {
    this.ensure();
    const d = Math.max(4, distance);
    const gain = Math.min(1.15, 1.38 * (17 / (d + 7)));
    const lowpass = Math.max(1100, 11000 / (1 + d * 0.055));
    const rate =
      weaponId === "sniper"
        ? 0.72
        : weaponId === "shotgun"
          ? 0.82
          : weaponId === "m4"
            ? 1.08
            : 0.94 + Math.random() * 0.1;
    const ok = this.playBuffer(weaponId === "pistol" ? "pistol" : "ak", {
      gain,
      rate,
      lowpass,
    });
    if (!ok) {
      this.tone(140, 0.11, "sawtooth", 0.08 * gain, -100);
    }
  }

  step(sprinting = false) {
    this.noise(0.055, {
      freq: sprinting ? 950 : 720,
      type: "lowpass",
      gain: sprinting ? 0.032 : 0.02,
    });
  }

  hit() {
    this.tone(920, 0.042, "square", 0.045, -220);
    this.tone(240, 0.03, "triangle", 0.022, -80);
  }

  armorHit() {
    this.tone(1680, 0.05, "triangle", 0.05, -520);
    this.noise(0.04, { freq: 3800, type: "bandpass", gain: 0.045, q: 2.2 });
  }

  headshot() {
    this.tone(1320, 0.06, "square", 0.058, -320);
    this.tone(740, 0.085, "sine", 0.04, 110);
  }

  kill(headshot = false, streak = 1) {
    this.ensure();
    const boost = Math.min(260, (streak - 1) * 55);
    if (headshot) {
      this.tone(1480 + boost, 0.075, "square", 0.06, -400);
      this.tone(880 + boost * 0.5, 0.11, "sine", 0.045, 130, 0.03);
      this.tone(180, 0.12, "triangle", 0.035, -60);
    } else {
      this.tone(980 + boost, 0.06, "square", 0.05, -320);
      this.tone(540 + boost * 0.4, 0.095, "sine", 0.038, 95, 0.025);
      this.tone(145, 0.1, "triangle", 0.03, -40);
    }
  }

  grenadeThrow() {
    this.tone(620, 0.035, "triangle", 0.03, 240);
    this.noise(0.08, { freq: 1800, type: "bandpass", gain: 0.045 });
  }

  grenadeBounce(distance = 8) {
    const g = Math.min(0.05, 0.3 / (distance + 4));
    this.tone(1150, 0.03, "triangle", g, -300);
  }

  explosion(distance = 6) {
    const att = Math.min(1.2, 20 / (Math.max(2, distance) + 8));
    this.noise(0.65, { freq: 520, type: "lowpass", gain: 0.38 * att });
    this.noise(0.32, { freq: 1450, type: "bandpass", gain: 0.18 * att });
    this.tone(82, 0.42, "sine", 0.22 * att, -52);
    this.tone(125, 0.24, "sawtooth", 0.11 * att, -85);
  }

  bossAlert() {
    this.tone(330, 0.18, "sawtooth", 0.06, 110, 0);
    this.tone(440, 0.24, "sawtooth", 0.065, 140, 0.19);
    this.tone(220, 0.35, "triangle", 0.055, -60, 0.42);
  }

  reload() {
    if (!this.playBuffer("reload", { gain: 0.58 })) {
      this.tone(320, 0.06, "triangle", 0.03);
      this.tone(240, 0.05, "triangle", 0.02, 0, 0.18);
    }
  }

  hurt() {
    this.tone(108, 0.13, "sawtooth", 0.05, -45);
    this.noise(0.07, { freq: 420, type: "lowpass", gain: 0.06 });
  }

  pickup() {
    this.tone(540, 0.055, "sine", 0.035, 140);
    this.tone(760, 0.06, "sine", 0.028, 90, 0.05);
  }

  horn() {
    this.ensure();
    this.tone(290, 0.18, "sawtooth", 0.065, -30);
    this.tone(435, 0.24, "square", 0.05, -60, 0.06);
    this.tone(580, 0.22, "triangle", 0.045, 40, 0.16);
  }

  win() {
    this.tone(440, 0.11, "sine", 0.045, 0, 0);
    this.tone(554, 0.11, "sine", 0.045, 0, 0.1);
    this.tone(660, 0.18, "sine", 0.055, 0, 0.2);
  }

  lose() {
    this.tone(220, 0.18, "sawtooth", 0.045, -60, 0);
    this.tone(165, 0.26, "sawtooth", 0.045, -75, 0.16);
  }
}
