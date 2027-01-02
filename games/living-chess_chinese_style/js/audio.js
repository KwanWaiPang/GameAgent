// Cinema-Grade Ancient Chinese Military Audio & Dynamic Battlefield Soundscape Engine
// Features:
//  - Stereo Stone-Fortress Convolution Reverb & Master Limiter/Compressor
//  - Continuous Highland Pass Wind (边关朔风) + Crackling Bronze Fire Braziers (烽火噼啪)
//  - Generative Ancient Chinese Pentatonic Score (物理建模古琴/古筝 + 洞箫 + 编钟 + 更鼓)
//  - Urgent Martial War-Drum Cadence during 3D Duels (阵前急擂战鼓)
//  - Layered Combat SFX: Blade Draw (拔剑出鞘), Lamellar Armor Steps (甲叶踏石),
//    Multi-Beat Cavalry Hooves & Warhorse Neigh (铁蹄战马嘶鸣), Ancient Bronze War-Horn (古战号角),
//    Multi-Partial Forged Steel Clangs & Blade-Lock Sparks (金铁交鸣/架招), Shield Bash (重盾撞击),
//    Martial Battle Exertion Cry, Armored Collapse, Terracotta Petrification, & Bronze War-Gong (鸣金铜锣).

class ChineseBattleAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.sfxBus = null;
    this.ambBus = null;
    this.reverb = null;
    this.enabled = true;
    this.ambStarted = false;
    this.intensity = "menu"; // menu | battle | duel
    this.voiceDucked = false;
    this.camera = null;
    this.musicTimer = null;
    this.crackleTimer = null;
    this.duelDrumTimer = null;
    this.motifStep = 0;
    this.drumCallback = null; // Optional visual callback to pulse 3D fortress war drums!

    try {
      const saved = localStorage.getItem("living-chess-cn-sound");
      if (saved === "0") this.enabled = false;
    } catch {}

    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", () => {
        if (!this.ctx) return;
        if (document.hidden || !this.enabled) {
          this.ctx.suspend().catch(() => {});
        } else {
          this.ctx.resume().catch(() => {});
        }
      });
    }
  }

  onDrumBeat(fn) {
    this.drumCallback = fn;
  }

  setCamera(camera) {
    this.camera = camera;
  }

  // Compute authentic camera-relative stereo pan (-0.75..+0.75) from a 3D world position!
  spatialPan(worldPos, fallbackPan = 0) {
    if (!worldPos || !this.camera) return fallbackPan;
    const dx = worldPos.x - this.camera.position.x;
    const dy = worldPos.y - this.camera.position.y;
    const dz = worldPos.z - this.camera.position.z;
    const dist = Math.hypot(dx, dy, dz) || 1;
    const el = this.camera.matrixWorld?.elements;
    if (!el) return fallbackPan;
    const pan = ((dx * el[0] + dy * el[1] + dz * el[2]) / dist) * 1.15;
    return Math.max(-0.75, Math.min(0.75, pan));
  }

  applyBusGains(tc = 0.16) {
    if (!this.ctx || !this.enabled) return;
    const t = this.ctx.currentTime;
    const baseAmb = this.intensity === "duel" ? 0.52 : this.intensity === "battle" ? 0.85 : 0.72;
    const ambTarget = this.voiceDucked ? baseAmb * 0.42 : baseAmb;
    const sfxTarget = this.voiceDucked ? 0.62 : 0.96;
    if (this.ambBus) {
      this.ambBus.gain.cancelScheduledValues(t);
      this.ambBus.gain.setTargetAtTime(ambTarget, t, tc);
    }
    if (this.sfxBus) {
      this.sfxBus.gain.cancelScheduledValues(t);
      this.sfxBus.gain.setTargetAtTime(sfxTarget, t, tc * 0.8);
    }
  }

  // Smoothly duck background music, wind & SFX while general voice lines play!
  setVoiceDuck(active) {
    this.voiceDucked = !!active;
    this.applyBusGains(active ? 0.12 : 0.34);
  }

  wire(...nodes) {
    for (let i = 0; i < nodes.length - 1; i++) {
      nodes[i].connect(nodes[i + 1]);
    }
    return nodes[nodes.length - 1];
  }

  ensure() {
    if (!this.enabled) return null;
    try {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        const ctx = new AC();
        this.ctx = ctx;

        // Master dynamics compressor prevents clipping during intense clashes & finishers
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -10;
        comp.knee.value = 18;
        comp.ratio.value = 4.5;
        comp.attack.value = 0.004;
        comp.release.value = 0.16;

        const master = ctx.createGain();
        master.gain.value = 0.92;
        this.wire(comp, master, ctx.destination);
        this.master = comp;

        // Synthesized Stone-Fortress Courtyard Stereo Reverb Impulse Response (2.2s tail)
        this.reverb = ctx.createConvolver();
        this.reverb.buffer = this.buildFortressImpulse(ctx, 2.25);
        const revGain = ctx.createGain();
        revGain.gain.value = 0.36;
        this.wire(this.reverb, revGain, this.master);

        this.sfxBus = ctx.createGain();
        this.sfxBus.gain.value = 0.95;
        this.sfxBus.connect(this.master);
        this.sfxBus.connect(this.reverb);

        this.ambBus = ctx.createGain();
        this.ambBus.gain.value = 0.85;
        this.ambBus.connect(this.master);
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume().catch(() => {});
      }
      if (!this.ambStarted) {
        this.startAmbience();
      }
      return this.ctx;
    } catch (err) {
      console.warn("Web Audio init skipped:", err);
      return null;
    }
  }

  buildFortressImpulse(ctx, dur = 2.2) {
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * dur);
    const buf = ctx.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = buf.getChannelData(ch);
      let lp = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len;
        // Early stone wall reflections + smooth exponential mountain canyon decay
        const env = Math.pow(1 - t, 2.75) * (0.85 + 0.15 * Math.sin(i * 0.013 + ch * 1.4));
        const white = Math.random() * 2 - 1;
        // Low-pass damp high frequencies over time like real stone & night air
        const alpha = 0.42 * (1 - t * 0.72);
        lp += alpha * (white - lp);
        d[i] = lp * env;
      }
      // Subtle early courtyard stone reflections (22ms, 48ms, 86ms)
      for (const [ms, amp] of [[22, 0.32], [48, 0.22], [86, 0.14]]) {
        const idx = Math.floor((ms / 1000) * sr) + ch * 29;
        if (idx < len) d[idx] += amp;
      }
    }
    return buf;
  }

  setEnabled(on) {
    this.enabled = !!on;
    try {
      localStorage.setItem("living-chess-cn-sound", this.enabled ? "1" : "0");
    } catch {}
    if (!this.enabled) {
      this.stopDuelDrums();
      if (this.ambBus && this.ctx) {
        this.ambBus.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.15);
      }
    } else {
      const ctx = this.ensure();
      if (ctx && this.ambBus) {
        this.ambBus.gain.setTargetAtTime(0.85, ctx.currentTime, 0.25);
      }
    }
  }

  // Called on first user gesture so ambient wind, firelight crackle & Chinese music begin naturally
  unlock() {
    if (!this.enabled) return;
    this.ensure();
  }

  setIntensity(mode) {
    this.intensity = mode;
    if (!this.enabled || !this.ctx) return;
    if (mode === "duel") {
      this.startDuelDrums();
    } else {
      this.stopDuelDrums();
    }
    this.applyBusGains(mode === "duel" ? 0.22 : 0.38);
  }

  noiseBuffer(ctx, duration = 0.4, pink = false) {
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    if (!pink) {
      for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } else {
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + w * 0.0555179;
        b1 = 0.99332 * b1 + w * 0.0750759;
        b2 = 0.96900 * b2 + w * 0.1538520;
        b3 = 0.86650 * b3 + w * 0.3104856;
        b4 = 0.55000 * b4 + w * 0.5329522;
        b5 = -0.7616 * b5 - w * 0.0168980;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.095;
        b6 = w * 0.115926;
      }
    }
    return buf;
  }

  // Physical-Modeling Karplus-Strong Plucked Silk String (古琴 / 古筝!)
  playGuqinNote(freq, { volume = 0.11, duration = 2.6, bright = 0.42, pan = 0 } = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const sr = ctx.sampleRate;
    const len = Math.floor(sr * duration);
    const period = Math.max(4, Math.round(sr / freq));
    const buf = ctx.createBuffer(1, len, sr);
    const d = buf.getChannelData(0);

    // Initial fingernail/silk-string pluck excitation
    const ring = new Float32Array(period);
    for (let i = 0; i < period; i++) {
      const n = (Math.random() * 2 - 1) * bright + Math.sin((i / period) * Math.PI * 2) * (1 - bright);
      ring[i] = n;
    }
    let ptr = 0;
    const damp = 0.9945 - Math.min(0.004, (freq / 1200) * 0.003);
    for (let i = 0; i < len; i++) {
      const next = (ptr + 1) % period;
      const sample = (ring[ptr] + ring[next]) * 0.5 * damp;
      ring[ptr] = sample;
      // Soft attack envelope to avoid initial click
      const atk = i < 90 ? i / 90 : 1.0;
      d[i] = sample * atk;
      ptr = next;
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = Math.min(4800, freq * 5.2);
    const g = ctx.createGain();
    g.gain.value = volume;

    let node = this.wire(src, lp, g);
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      node = this.wire(node, p);
    }
    node.connect(this.ambBus);
    node.connect(this.reverb);
    src.start(ctx.currentTime);
  }

  // Haunting Breathy Xiao Bamboo Flute (边关洞箫)
  playXiaoNote(freq, { volume = 0.048, duration = 2.8, pan = 0 } = {}) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freq * 0.985, t);
    osc.frequency.exponentialRampToValueAtTime(freq, t + 0.16);

    // Subtle second harmonic & gentle expressive vibrato
    const osc2 = ctx.createOscillator();
    osc2.type = "triangle";
    osc2.frequency.setValueAtTime(freq * 2, t);
    const g2 = ctx.createGain();
    g2.gain.value = 0.14;

    const vib = ctx.createOscillator();
    vib.frequency.value = 4.8;
    const vibG = ctx.createGain();
    vibG.gain.setValueAtTime(0.0, t);
    vibG.gain.linearRampToValueAtTime(freq * 0.011, t + 0.7);
    this.wire(vib, vibG, osc.frequency);

    // Breathy flute air-edge hiss
    const air = ctx.createBufferSource();
    air.buffer = this.noiseBuffer(ctx, duration);
    const af = ctx.createBiquadFilter();
    af.type = "bandpass";
    af.frequency.value = freq * 2.1;
    af.Q.value = 6.5;
    const ag = ctx.createGain();
    ag.gain.value = 0.28;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t);
    env.gain.linearRampToValueAtTime(volume, t + 0.45);
    env.gain.setValueAtTime(volume * 0.85, t + duration * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0005, t + duration);

    osc.connect(env);
    this.wire(osc2, g2, env);
    this.wire(air, af, ag, env);

    let out = env;
    if (ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = pan;
      out = this.wire(out, p);
    }
    out.connect(this.ambBus);
    out.connect(this.reverb);

    osc.start(t);
    osc2.start(t);
    vib.start(t);
    air.start(t);
    osc.stop(t + duration + 0.05);
    osc2.stop(t + duration + 0.05);
    vib.stop(t + duration + 0.05);
    air.stop(t + duration + 0.05);
  }

  // Solemn Bronze Bianzhong Chime Bell (青铜编钟)
  playBianzhong(freq, volume = 0.045, pan = 0) {
    const ctx = this.ctx;
    if (!ctx || !this.enabled) return;
    const t = ctx.currentTime;
    const ratios = [1.0, 2.02, 2.98, 4.18];
    ratios.forEach((r, idx) => {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(freq * r, t);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(volume / (idx + 1), t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0004, t + 2.6 / (idx * 0.55 + 1));
      osc.connect(g);
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = pan;
        this.wire(g, p, this.ambBus);
        p.connect(this.reverb);
      } else {
        g.connect(this.ambBus);
        g.connect(this.reverb);
      }
      osc.start(t);
      osc.stop(t + 2.7);
    });
  }

  // Continuous Nocturnal Great Wall Wind + Crackling Braziers + Generative Ancient Chinese Score!
  startAmbience() {
    if (this.ambStarted || !this.ctx) return;
    this.ambStarted = true;
    const ctx = this.ctx;

    // 1. Continuous Stereo Mountain Pass Wind (边关夜风)
    const windBuf = this.noiseBuffer(ctx, 5.0, true);
    for (const [panVal, baseHz, lfoRate, gainVal] of [
      [-0.55, 240, 0.11, 0.13],
      [0.55, 340, 0.083, 0.11],
    ]) {
      const src = ctx.createBufferSource();
      src.buffer = windBuf;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = baseHz;
      bp.Q.value = 1.9;

      const lfo = ctx.createOscillator();
      lfo.frequency.value = lfoRate;
      const lfoG = ctx.createGain();
      lfoG.gain.value = baseHz * 0.48;
      this.wire(lfo, lfoG, bp.frequency);

      const g = ctx.createGain();
      g.gain.value = gainVal;
      let node = this.wire(src, bp, g);
      if (ctx.createStereoPanner) {
        const p = ctx.createStereoPanner();
        p.pan.value = panVal;
        node = this.wire(node, p);
      }
      node.connect(this.ambBus);
      src.start();
      lfo.start();
    }

    // 2. Warm Bronze Brazier Fire Bed & Stochastic Embers Crackle (烽火噼啪)
    const fireBuf = this.noiseBuffer(ctx, 3.0, true);
    const fireSrc = ctx.createBufferSource();
    fireSrc.buffer = fireBuf;
    fireSrc.loop = true;
    const fireLp = ctx.createBiquadFilter();
    fireLp.type = "lowpass";
    fireLp.frequency.value = 190;
    const fireG = ctx.createGain();
    fireG.gain.value = 0.09;
    this.wire(fireSrc, fireLp, fireG, this.ambBus);
    fireSrc.start();

    this.crackleTimer = setInterval(() => {
      if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
      if (Math.random() > 0.52) return;
      const t = this.ctx.currentTime;
      const n = this.ctx.createBufferSource();
      n.buffer = this.noiseBuffer(this.ctx, 0.032);
      const hp = this.ctx.createBiquadFilter();
      hp.type = "bandpass";
      hp.frequency.value = 2200 + Math.random() * 2600;
      hp.Q.value = 3.2;
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0.025 + Math.random() * 0.035, t);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.028);
      let out = this.wire(n, hp, g);
      if (this.ctx.createStereoPanner) {
        const p = this.ctx.createStereoPanner();
        p.pan.value = Math.random() < 0.5 ? -0.68 : 0.68;
        out = this.wire(out, p);
      }
      out.connect(this.ambBus);
      n.start(t);
    }, 340);

    // 3. Generative Ancient Chinese Martial Pentatonic Background Score (D-Shang / A-Yu mode!)
    // Expressive traditional phrases: D3=146.83, E3=164.81, G3=196, A3=220, B3=246.94, D4=293.66, E4=329.63, G4=392, A4=440, B4=493.88, D5=587.33
    const phrases = [
      [293.66, 329.63, 440.0, 392.0, 329.63, 293.66, 220.0, 293.66],
      [440.0, 493.88, 587.33, 440.0, 392.0, 329.63, 293.66, 220.0],
      [220.0, 293.66, 329.63, 392.0, 440.0, 329.63, 293.66, 196.0],
      [587.33, 493.88, 440.0, 392.0, 440.0, 329.63, 293.66, 220.0],
    ];
    let phraseIdx = 0;

    const scheduleNextNote = () => {
      if (this.enabled && this.ctx && this.ctx.state === "running" && this.intensity !== "duel") {
        const phrase = phrases[phraseIdx % phrases.length];
        const idx = this.motifStep % phrase.length;
        const hz = phrase[idx];

        // Guqin / Guzheng silk pluck
        this.playGuqinNote(hz, {
          volume: this.intensity === "battle" ? 0.088 : 0.072,
          duration: 2.8,
          bright: idx === 0 ? 0.55 : 0.36,
          pan: (idx % 2 === 0 ? -0.28 : 0.28),
        });

        // Low octave bass resonance or Bronze Bianzhong chime on phrase start
        if (idx === 0) {
          this.playGuqinNote(hz * 0.5, { volume: 0.075, duration: 3.4, bright: 0.25, pan: -0.15 });
          if (phraseIdx % 2 === 0) {
            this.playBianzhong(hz * 0.5, 0.032, 0.35);
          }
          if (this.intensity === "battle") {
            this.playDrum(0.28, 66, -0.2);
          }
        }

        // Haunting Xiao bamboo flute floats in on expressive phrase peaks
        if ((idx === 2 || idx === 6) && Math.random() < 0.65) {
          this.playXiaoNote(hz * (hz < 300 ? 2 : 1), {
            volume: 0.038,
            duration: 3.2,
            pan: idx === 2 ? -0.35 : 0.35,
          });
        }

        this.motifStep++;
        if (this.motifStep % phrase.length === 0) {
          phraseIdx++;
        }
      }
      // Natural breathing classical phrasing pauses between bars
      const endOfPhrase = this.motifStep % 8 === 0;
      const delay = endOfPhrase ? 2600 + Math.random() * 1400 : 880 + Math.random() * 680;
      this.musicTimer = setTimeout(scheduleNextNote, delay);
    };
    this.musicTimer = setTimeout(scheduleNextNote, 900);
  }

  // Urgent accelerating Chinese War-Drum Roll during close-up 3D Duels (阵前擂鼓!)
  startDuelDrums() {
    this.stopDuelDrums();
    let beat = 0;
    const tick = () => {
      if (!this.enabled || this.intensity !== "duel") return;
      const accent = beat % 4 === 0 ? 0.58 : beat % 2 === 0 ? 0.40 : 0.26;
      const pitch = beat % 4 === 0 ? 74 : 92;
      this.playDrum(accent, pitch, beat % 2 === 0 ? -0.35 : 0.35);
      beat++;
      const ms = beat % 4 === 0 ? 340 : 210;
      this.duelDrumTimer = setTimeout(tick, ms);
    };
    tick();
  }

  stopDuelDrums() {
    if (this.duelDrumTimer) {
      clearTimeout(this.duelDrumTimer);
      this.duelDrumTimer = null;
    }
  }

  // Helper to route SFX node with optional stereo panner into sfxBus (dry + fortress reverb)
  connectSfx(node, pan = 0) {
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      this.wire(node, p, this.sfxBus);
    } else {
      node.connect(this.sfxBus);
    }
  }

  // Deep Ancient Chinese Ox-Hide War Drum (牛皮大战鼓)
  playDrum(power = 0.72, pitch = 84, pan = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.drumCallback?.(power);

    // Deep resonant drum body
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(pitch * 1.85, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.54, t + 0.28);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.38 * power, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0008, t + 0.44);
    osc.connect(gain);
    this.connectSfx(gain, pan);
    osc.start(t);
    osc.stop(t + 0.46);

    // Sub-bass chest thump
    const sub = ctx.createOscillator();
    const sg = ctx.createGain();
    sub.type = "sine";
    sub.frequency.setValueAtTime(pitch * 0.78, t);
    sub.frequency.exponentialRampToValueAtTime(34, t + 0.34);
    sg.gain.setValueAtTime(0.28 * power, t);
    sg.gain.exponentialRampToValueAtTime(0.0008, t + 0.36);
    sub.connect(sg);
    this.connectSfx(sg, pan);
    sub.start(t);
    sub.stop(t + 0.38);

    // Mallet-on-rawhide slap transient
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer(ctx, 0.14);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 390;
    f.Q.value = 1.2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.22 * power, t);
    ng.gain.exponentialRampToValueAtTime(0.001, t + 0.10);
    this.wire(n, f, ng);
    this.connectSfx(ng, pan);
    n.start(t);
  }

  // Ancient Chinese Bronze War-Horn (古战青铜号角!)
  playWarHorn(baseHz = 110, dur = 1.45, volume = 0.22) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    osc1.type = "sawtooth";
    osc1.frequency.setValueAtTime(baseHz * 0.94, t);
    osc1.frequency.exponentialRampToValueAtTime(baseHz, t + 0.22);
    osc1.frequency.setValueAtTime(baseHz, t + dur * 0.72);
    osc1.frequency.exponentialRampToValueAtTime(baseHz * 0.96, t + dur);

    const osc2 = ctx.createOscillator();
    osc2.type = "sawtooth";
    osc2.frequency.setValueAtTime(baseHz * 1.498, t); // fifth harmonic brass richness

    // Subtle organic lip/breath vibrato for authentic bronze war-horn resonance
    const vib = ctx.createOscillator();
    vib.frequency.value = 4.6;
    const vibG = ctx.createGain();
    vibG.gain.setValueAtTime(0, t);
    vibG.gain.linearRampToValueAtTime(baseHz * 0.014, t + 0.45);
    this.wire(vib, vibG, osc1.frequency);

    // Resonant brass horn formant filter
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(280, t);
    lp.frequency.exponentialRampToValueAtTime(780, t + 0.32);
    lp.frequency.exponentialRampToValueAtTime(340, t + dur);
    lp.Q.value = 3.2;

    const g1 = ctx.createGain();
    g1.gain.value = 1.0;
    const g2 = ctx.createGain();
    g2.gain.value = 0.28;

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0008, t);
    env.gain.linearRampToValueAtTime(volume, t + 0.26);
    env.gain.setValueAtTime(volume * 0.88, t + dur * 0.65);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    this.wire(osc1, g1, lp);
    this.wire(osc2, g2, lp);
    lp.connect(env);
    this.connectSfx(env, (Math.random() - 0.5) * 0.3);

    osc1.start(t);
    osc2.start(t);
    vib.start(t);
    osc1.stop(t + dur + 0.05);
    osc2.stop(t + dur + 0.05);
    vib.stop(t + dur + 0.05);
  }

  // Crisp Jade Piece Selection Chime (点兵玉佩清响)
  playSelect(pan = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    for (const [hz, vol, dec] of [[880, 0.075, 0.14], [1760, 0.035, 0.09]]) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(hz, t);
      osc.frequency.exponentialRampToValueAtTime(hz * 1.12, t + 0.05);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + dec);
      osc.connect(g);
      this.connectSfx(g, pan);
      osc.start(t);
      osc.stop(t + dec + 0.02);
    }
  }

  // Sword / Blade Unsheathe Metallic Ring (拔剑出鞘 · 铮!)
  playDrawBlade(pan = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer(ctx, 0.34);
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.setValueAtTime(2200, t);
    bp.frequency.exponentialRampToValueAtTime(5400, t + 0.24);
    bp.Q.value = 6.5;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, t);
    ng.gain.linearRampToValueAtTime(0.16, t + 0.06);
    ng.gain.exponentialRampToValueAtTime(0.0008, t + 0.32);
    this.wire(n, bp, ng);
    this.connectSfx(ng, pan);
    n.start(t);

    // Steel blade singing harmonic
    for (const [hz, vol] of [[2480, 0.055], [3860, 0.032]]) {
      const osc = ctx.createOscillator();
      osc.type = "sine";
      osc.frequency.setValueAtTime(hz * 0.96, t);
      osc.frequency.exponentialRampToValueAtTime(hz * 1.03, t + 0.28);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.55);
      osc.connect(g);
      this.connectSfx(g, pan);
      osc.start(t);
      osc.stop(t + 0.58);
    }
  }

  // Armored Footstep (甲叶铿锵踏石) OR Multi-Beat Cavalry Hooves (铁骑踏玉)!
  playStep(isHorse = false, heavy = false, panOverride = null) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const pan =
      panOverride != null
        ? Math.max(-0.85, Math.min(0.85, panOverride + (Math.random() - 0.5) * 0.12))
        : (Math.random() - 0.5) * 0.4;

    if (isHorse) {
      // Authentic double-beat stone hoof clop ("clip-clop"!)
      for (const [off, pitch, amp] of [[0.0, 820, 0.16], [0.068, 660, 0.12]]) {
        const st = t + off;
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuffer(ctx, 0.065);
        const f = ctx.createBiquadFilter();
        f.type = "bandpass";
        f.frequency.value = pitch * (0.9 + Math.random() * 0.2);
        f.Q.value = 3.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(amp, st);
        g.gain.exponentialRampToValueAtTime(0.0008, st + 0.055);
        this.wire(n, f, g);
        this.connectSfx(g, pan);
        n.start(st);
      }
    } else {
      // Heavy marble boot heel thud
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer(ctx, 0.09);
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = heavy ? 190 : 270;
      f.Q.value = 1.2;
      const g = ctx.createGain();
      g.gain.setValueAtTime(heavy ? 0.19 : 0.12, t);
      g.gain.exponentialRampToValueAtTime(0.0008, t + 0.085);
      this.wire(n, f, g);
      this.connectSfx(g, pan);
      n.start(t);

      // Subtle lamellar armor scale rattle (甲叶轻响)
      const arm = ctx.createBufferSource();
      arm.buffer = this.noiseBuffer(ctx, 0.07);
      const hp = ctx.createBiquadFilter();
      hp.type = "bandpass";
      hp.frequency.value = 3100 + Math.random() * 900;
      hp.Q.value = 4.2;
      const ag = ctx.createGain();
      ag.gain.setValueAtTime(heavy ? 0.07 : 0.04, t + 0.015);
      ag.gain.exponentialRampToValueAtTime(0.0006, t + 0.075);
      this.wire(arm, hp, ag);
      this.connectSfx(ag, pan);
      arm.start(t + 0.015);
    }
  }

  // Warhorse Dramatic Dual-Formant Whinny + Breath Snort on Rear & Charge (战马嘶鸣)
  playHorseNeigh(pan = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;

    // Glottal harmonic source with lively equine pitch contour & laryngeal flutter
    const src = ctx.createOscillator();
    src.type = "sawtooth";
    src.frequency.setValueAtTime(340, t);
    src.frequency.exponentialRampToValueAtTime(560, t + 0.14);
    src.frequency.exponentialRampToValueAtTime(410, t + 0.40);
    src.frequency.exponentialRampToValueAtTime(255, t + 0.72);

    const flutter = ctx.createOscillator();
    flutter.frequency.setValueAtTime(25, t);
    flutter.frequency.linearRampToValueAtTime(19, t + 0.72);
    const flG = ctx.createGain();
    flG.gain.value = 34;
    this.wire(flutter, flG, src.frequency);

    // Parallel dual-formant equine vocal tract (F1 & F2)
    const mix = ctx.createGain();
    mix.gain.setValueAtTime(0.0008, t);
    mix.gain.linearRampToValueAtTime(0.14, t + 0.07);
    mix.gain.setValueAtTime(0.11, t + 0.36);
    mix.gain.exponentialRampToValueAtTime(0.0008, t + 0.76);

    for (const [fStart, fPeak, fEnd, qVal, gainVal] of [
      [880, 1420, 620, 4.2, 0.85],
      [2150, 2750, 1520, 5.5, 0.42],
    ]) {
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.Q.value = qVal;
      bp.frequency.setValueAtTime(fStart, t);
      bp.frequency.exponentialRampToValueAtTime(fPeak, t + 0.15);
      bp.frequency.exponentialRampToValueAtTime(fEnd, t + 0.72);
      const fg = ctx.createGain();
      fg.gain.value = gainVal;
      this.wire(src, bp, fg, mix);
    }

    // Nostril breath snort burst at start
    const snort = ctx.createBufferSource();
    snort.buffer = this.noiseBuffer(ctx, 0.24, true);
    const sbp = ctx.createBiquadFilter();
    sbp.type = "bandpass";
    sbp.frequency.value = 1150;
    sbp.Q.value = 1.8;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.14, t);
    sg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    this.wire(snort, sbp, sg, mix);

    this.connectSfx(mix, pan);
    src.start(t);
    flutter.start(t);
    snort.start(t);
    src.stop(t + 0.78);
    flutter.stop(t + 0.78);
  }

  // Layered Forged Steel Blade Clash & Sparks (金铁交鸣 / 双刃架招!)
  playClang(intensity = 1.0, bladeLock = false, pan = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;
    // Authentic inharmonic forged steel modal partials
    const partials = [980, 1520, 2240, 3190, 4460, 5880];
    partials.forEach((hz, idx) => {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = idx < 2 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(hz * jitter, t);
      osc.frequency.exponentialRampToValueAtTime(hz * jitter * 0.95, t + 0.45);
      const decay = (bladeLock ? 0.65 : 0.42) / (1 + idx * 0.25);
      g.gain.setValueAtTime((0.095 / (idx * 0.7 + 1)) * intensity, t);
      g.gain.exponentialRampToValueAtTime(0.0006, t + decay);
      osc.connect(g);
      this.connectSfx(g, pan);
      osc.start(t);
      osc.stop(t + decay + 0.04);
    });

    // Crisp metallic impact crack + spark sizzle burst
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer(ctx, bladeLock ? 0.36 : 0.14);
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 2600;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.26 * intensity, t);
    ng.gain.exponentialRampToValueAtTime(0.0008, t + (bladeLock ? 0.34 : 0.12));
    this.wire(n, hp, ng);
    this.connectSfx(ng, pan);
    n.start(t);

    // Subtle heavy body shock under decisive hits
    if (intensity >= 1.1) {
      this.playDrum(0.45 * intensity, 76, pan);
    }

    // Authentic steel-on-steel grinding scrape during Queen blade-lock standoff!
    if (bladeLock) {
      const scrape = ctx.createBufferSource();
      scrape.buffer = this.noiseBuffer(ctx, 0.44);
      const sbp = ctx.createBiquadFilter();
      sbp.type = "bandpass";
      sbp.frequency.setValueAtTime(3400, t + 0.04);
      sbp.frequency.exponentialRampToValueAtTime(1950, t + 0.42);
      sbp.Q.value = 9.0;
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.001, t + 0.04);
      sg.gain.linearRampToValueAtTime(0.11, t + 0.12);
      sg.gain.exponentialRampToValueAtTime(0.0006, t + 0.46);
      this.wire(scrape, sbp, sg);
      this.connectSfx(sg, pan);
      scrape.start(t + 0.04);
    }
  }

  // Heavy Bronze/Wood Shield Bash (重盾格挡撞击)
  playShieldBash(pan = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.playDrum(0.75, 118, pan);
    const osc = ctx.createOscillator();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(420, t);
    osc.frequency.exponentialRampToValueAtTime(210, t + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.14, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + 0.22);
    osc.connect(g);
    this.connectSfx(g, pan);
    osc.start(t);
    osc.stop(t + 0.24);
  }

  // Thick Weapon Air-Slash Whoosh (兵器劈风)
  playWhoosh(heavy = false, pan = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const dur = heavy ? 0.32 : 0.22;
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer(ctx, dur, true);
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.setValueAtTime(heavy ? 240 : 480, t);
    f.frequency.exponentialRampToValueAtTime(heavy ? 1180 : 2100, t + dur * 0.45);
    f.frequency.exponentialRampToValueAtTime(heavy ? 180 : 320, t + dur);
    f.Q.value = heavy ? 1.4 : 2.1;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.001, t);
    g.gain.linearRampToValueAtTime(heavy ? 0.34 : 0.22, t + dur * 0.38);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    this.wire(n, f, g);
    this.connectSfx(g, pan);
    n.start(t);
  }

  // Realistic 3-Formant Martial Exertion Kiai Shout (将士发力喝声 · 喝!/哈!)
  playBattleCry(female = false, pan = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const dur = female ? 0.24 : 0.29;
    const f0 = (female ? 275 : 138) * (0.94 + Math.random() * 0.12);

    // Glottal pulse excitation + aggressive chesty pitch contour
    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(f0 * 0.96, t);
    osc.frequency.exponentialRampToValueAtTime(f0 * 1.24, t + 0.045);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.78, t + dur);

    // Subtle vocal cord grit/rasp vibrato
    const rasp = ctx.createOscillator();
    rasp.frequency.value = female ? 34 : 28;
    const raspG = ctx.createGain();
    raspG.gain.value = f0 * 0.045;
    this.wire(rasp, raspG, osc.frequency);

    // Breath aspiration burst ("h-" onset before the martial vowel)
    const asp = ctx.createBufferSource();
    asp.buffer = this.noiseBuffer(ctx, dur, true);
    const aspG = ctx.createGain();
    aspG.gain.setValueAtTime(0.55, t);
    aspG.gain.exponentialRampToValueAtTime(0.06, t + 0.08);
    asp.connect(aspG);

    const vocalSrc = ctx.createGain();
    vocalSrc.gain.value = 1.0;
    osc.connect(vocalSrc);
    aspG.connect(vocalSrc);

    // 3 Parallel Human Vocal-Tract Formant Filters (F1, F2, F3 for fierce martial /a/-/ʌ/ kiai!)
    const formants = female
      ? [[860, 5.5, 0.75], [1420, 7.0, 0.48], [2880, 9.0, 0.20]]
      : [[680, 5.2, 0.85], [1160, 6.8, 0.52], [2480, 8.5, 0.22]];

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0008, t);
    env.gain.linearRampToValueAtTime(0.14, t + 0.028);
    env.gain.setValueAtTime(0.11, t + dur * 0.42);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    for (const [hz, qv, amp] of formants) {
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(hz * 1.06, t);
      bp.frequency.exponentialRampToValueAtTime(hz * 0.92, t + dur);
      bp.Q.value = qv;
      const fg = ctx.createGain();
      fg.gain.value = amp;
      this.wire(vocalSrc, bp, fg, env);
    }

    this.connectSfx(env, pan);
    osc.start(t);
    rasp.start(t);
    asp.start(t);
    osc.stop(t + dur + 0.04);
    rasp.stop(t + dur + 0.04);
  }

  // Defender Armored Impact Gasp / Stagger Grunt (中招闷哼 · 呃!)
  playPainGrunt(female = false, heavy = false, pan = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const dur = heavy ? 0.28 : 0.22;
    const f0 = (female ? 240 : heavy ? 96 : 122) * (0.94 + Math.random() * 0.12);

    const osc = ctx.createOscillator();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(f0 * 1.08, t);
    osc.frequency.exponentialRampToValueAtTime(f0 * 0.66, t + dur);

    const breath = ctx.createBufferSource();
    breath.buffer = this.noiseBuffer(ctx, dur, true);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.42, t);
    bg.gain.exponentialRampToValueAtTime(0.04, t + dur);
    breath.connect(bg);

    const srcMix = ctx.createGain();
    srcMix.gain.value = 1.0;
    osc.connect(srcMix);
    bg.connect(srcMix);

    // Muffled closed-mouth /ə/-/ʊ/ chest formants
    const formants = female
      ? [[610, 5.0, 0.72], [1240, 6.5, 0.36]]
      : [[460, 4.8, 0.82], [980, 6.2, 0.38]];

    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0008, t);
    env.gain.linearRampToValueAtTime(0.115, t + 0.025);
    env.gain.exponentialRampToValueAtTime(0.0008, t + dur);

    for (const [hz, qv, amp] of formants) {
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(hz, t);
      bp.frequency.exponentialRampToValueAtTime(hz * 0.84, t + dur);
      bp.Q.value = qv;
      const fg = ctx.createGain();
      fg.gain.value = amp;
      this.wire(srcMix, bp, fg, env);
    }

    this.connectSfx(env, pan);
    osc.start(t);
    breath.start(t);
    osc.stop(t + dur + 0.04);
  }

  // Ultra-subtle traditional acoustic signature tying spoken lines into the fortress courtyard mix
  playVoiceAccent(persona = "hero") {
    const ctx = this.ensure();
    if (!ctx) return;
    if (persona === "sage") {
      this.playGuqinNote(440.0, { volume: 0.042, duration: 1.2, bright: 0.4, pan: 0.15 });
    } else if (persona === "emperor") {
      this.playBianzhong(440.0, 0.022, 0);
    } else if (persona === "dark") {
      this.playDrum(0.24, 58, 0);
    } else if (persona === "female") {
      this.playGuqinNote(587.33, { volume: 0.036, duration: 1.0, bright: 0.5, pan: -0.15 });
    }
  }

  // Heavy Armored Collapse onto Marble + Cascading Plate Clatter (重甲倒地)
  playBodyFall(heavy = false, pan = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    this.playDrum(heavy ? 0.85 : 0.58, heavy ? 54 : 68, pan);
    // Cascading lamellar armor & weapon clatter
    for (const [off, hz, amp] of [[0.03, 2100, 0.12], [0.11, 2950, 0.08], [0.20, 1750, 0.06]]) {
      const st = t + off;
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer(ctx, 0.08);
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = hz;
      bp.Q.value = 4.5;
      const g = ctx.createGain();
      g.gain.setValueAtTime(amp, st);
      g.gain.exponentialRampToValueAtTime(0.0006, st + 0.075);
      this.wire(n, bp, g);
      this.connectSfx(g, pan);
      n.start(st);
    }
  }

  // Strategist Bagua Talisman Spell (羽士八卦符阵 · 古筝急扫 + 玉磬空鸣)
  playSpell() {
    const ctx = this.ensure();
    if (!ctx) return;
    // Rapid sweeping Guzheng pentatonic arpeggio!
    const notes = [293.66, 329.63, 440.0, 587.33, 659.25, 880.0, 1174.66];
    notes.forEach((hz, i) => {
      setTimeout(() => {
        this.playGuqinNote(hz, { volume: 0.12, duration: 1.9, bright: 0.65, pan: (i - 3) * 0.22 });
      }, i * 52);
    });
    this.playBianzhong(293.66, 0.085, 0);
  }

  // Terracotta Petrification Rumble & Ceramic Fracture / Shatter (化俑石化 / 碎甲)
  playStone(shatter = false, pan = 0) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const dur = shatter ? 0.85 : 0.58;
    const n = ctx.createBufferSource();
    n.buffer = this.noiseBuffer(ctx, dur, true);
    const f = ctx.createBiquadFilter();
    f.type = shatter ? "bandpass" : "lowpass";
    f.frequency.setValueAtTime(shatter ? 1450 : 480, t);
    f.frequency.exponentialRampToValueAtTime(110, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(shatter ? 0.42 : 0.26, t);
    g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    this.wire(n, f, g);
    this.connectSfx(g, pan);
    n.start(t);

    // Crisp ceramic / stone fracture cracks
    const cracks = shatter ? 6 : 3;
    for (let i = 0; i < cracks; i++) {
      const st = t + i * (shatter ? 0.045 : 0.11);
      const cn = ctx.createBufferSource();
      cn.buffer = this.noiseBuffer(ctx, 0.045);
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 1800 + i * 350;
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(shatter ? 0.2 : 0.11, st);
      cg.gain.exponentialRampToValueAtTime(0.0008, st + 0.04);
      this.wire(cn, hp, cg);
      this.connectSfx(cg, Math.max(-0.85, Math.min(0.85, pan + (Math.random() - 0.5) * 0.45)));
      cn.start(st);
    }
    this.playDrum(shatter ? 1.0 : 0.5, shatter ? 52 : 68, pan);
  }

  // Rolling Mountain Thunder for Heavenly Thunder Finisher (九霄惊雷)
  playThunder() {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    // Sharp lightning crack + deep rolling canyon thunder
    const crack = ctx.createBufferSource();
    crack.buffer = this.noiseBuffer(ctx, 0.24);
    const chp = ctx.createBiquadFilter();
    chp.type = "bandpass";
    chp.frequency.value = 1900;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.45, t);
    cg.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    this.wire(crack, chp, cg);
    this.connectSfx(cg, 0);
    crack.start(t);

    const roll = ctx.createBufferSource();
    roll.buffer = this.noiseBuffer(ctx, 1.85, true);
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.setValueAtTime(860, t);
    lp.frequency.exponentialRampToValueAtTime(75, t + 1.75);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.55, t);
    rg.gain.exponentialRampToValueAtTime(0.0008, t + 1.8);
    this.wire(roll, lp, rg);
    this.connectSfx(rg, 0);
    roll.start(t);
  }

  // Shimmering Ancient Chinese Bronze War-Gong (大铜锣 · 鸣金 / 凯旋)
  playGong(bright = true) {
    const ctx = this.ensure();
    if (!ctx) return;
    const t = ctx.currentTime;
    const base = bright ? 174.6 : 130.8;
    const partials = [1.0, 1.41, 1.73, 2.24, 2.88, 3.62, 4.71];
    partials.forEach((r, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? "triangle" : "sine";
      osc.frequency.setValueAtTime(base * r * 1.03, t);
      osc.frequency.exponentialRampToValueAtTime(base * r, t + 0.25);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, t);
      g.gain.linearRampToValueAtTime(0.11 / (idx * 0.65 + 1), t + 0.04 + idx * 0.015);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 3.0 / (idx * 0.35 + 1));
      osc.connect(g);
      this.connectSfx(g, (idx % 2 === 0 ? -0.25 : 0.25));
      osc.start(t);
      osc.stop(t + 3.2);
    });
  }

  // Check Warning: War-Horn + Deep War-Drum + Bronze Chime (将军!)
  playCheck() {
    this.playDrum(0.95, 72);
    this.playWarHorn(146.83, 1.15, 0.22);
    this.playBianzhong(587.33, 0.08, 0);
  }

  // Victory / Defeat Imperial Guzheng + Bronze Gong + War-Horn Fanfare!
  playFanfare(win = true) {
    const ctx = this.ensure();
    if (!ctx) return;
    this.stopDuelDrums();
    this.playGong(win);
    this.playDrum(0.95, win ? 88 : 56);
    if (win) {
      this.playWarHorn(146.83, 1.75, 0.2);
    }
    const notes = win
      ? [293.66, 329.63, 440.0, 587.33, 659.25, 880.0]
      : [440.0, 392.0, 329.63, 293.66, 220.0];
    notes.forEach((hz, i) => {
      setTimeout(() => {
        this.playGuqinNote(hz, { volume: 0.14, duration: 2.6, bright: 0.58, pan: (i - 2.5) * 0.18 });
      }, i * 145);
    });
  }
}

export const audio = new ChineseBattleAudio();
