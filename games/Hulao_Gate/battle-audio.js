/**
 * Procedural Web Audio Battle Sound & Foley Engine for Hulao Gate.
 * Zero external audio assets: synthesizes blade whooshes, forged-steel clashes,
 * armor impacts, war-drums, bronze horns, footsteps, and dusk wind ambience.
 */
export function createBattleAudio() {
  let ctx = null;
  let master = null;
  let noiseBuffer = null;
  let ambienceGain = null;
  let ambienceSource = null;
  let muted = false;

  function ensure() {
    if (muted) return null;
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        ctx = new AudioCtx();
        master = ctx.createGain();
        master.gain.value = 0.72;
        master.connect(ctx.destination);

        const len = Math.floor(ctx.sampleRate * 1.4);
        noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = noiseBuffer.getChannelData(0);
        let b0 = 0;
        let b1 = 0;
        let b2 = 0;
        for (let i = 0; i < len; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.950 * b2 + white * 0.048;
          data[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + white * 0.22) * 1.4));
        }
      } catch {
        return null;
      }
    }
    if (ctx.state === 'suspended') ctx.resume?.();
    return ctx;
  }

  function noiseBurst(dur, filterType, fStart, fEnd, q, peakGain, delay = 0) {
    const a = ensure();
    if (!a || !noiseBuffer) return;
    try {
      const now = a.currentTime + delay;
      const src = a.createBufferSource();
      src.buffer = noiseBuffer;
      src.loop = true;
      const startOffset = Math.random() * 0.8;

      const filter = a.createBiquadFilter();
      filter.type = filterType;
      filter.Q.setValueAtTime(q, now);
      filter.frequency.setValueAtTime(Math.max(30, fStart), now);
      filter.frequency.exponentialRampToValueAtTime(Math.max(30, fEnd), now + dur);

      const g = a.createGain();
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakGain), now + Math.min(0.02, dur * 0.25));
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);

      src.connect(filter);
      filter.connect(g);
      g.connect(master);
      src.start(now, startOffset);
      src.stop(now + dur + 0.02);
    } catch { /* ignore restricted audio errors */ }
  }

  function tone(type, fStart, fEnd, dur, peakGain, attack = 0.006, delay = 0) {
    const a = ensure();
    if (!a) return;
    try {
      const now = a.currentTime + delay;
      const osc = a.createOscillator();
      const g = a.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(22, fStart), now);
      if (fEnd !== fStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(22, fEnd), now + dur);
      }
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peakGain), now + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(g);
      g.connect(master);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    } catch { /* ignore */ }
  }

  function setAmbience(active) {
    if (!ctx || !noiseBuffer) return;
    try {
      if (active && !muted) {
        if (!ambienceSource) {
          ambienceSource = ctx.createBufferSource();
          ambienceSource.buffer = noiseBuffer;
          ambienceSource.loop = true;
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 340;
          ambienceGain = ctx.createGain();
          ambienceGain.gain.value = 0.038;
          ambienceSource.connect(lp);
          lp.connect(ambienceGain);
          ambienceGain.connect(master);
          ambienceSource.start();
        } else if (ambienceGain) {
          ambienceGain.gain.setTargetAtTime(0.038, ctx.currentTime, 0.25);
        }
      } else if (ambienceGain) {
        ambienceGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.15);
      }
    } catch { /* ignore */ }
  }

  return {
    unlock() {
      ensure();
    },

    setMuted(nextMuted) {
      muted = Boolean(nextMuted);
      if (master && ctx) {
        master.gain.setTargetAtTime(muted ? 0.0001 : 0.72, ctx.currentTime, 0.04);
      }
      if (muted) setAmbience(false);
      return muted;
    },

    isMuted() {
      return muted;
    },

    setAmbience,

    swing(kind = 'light1') {
      if (kind === 'skill') {
        // Dragon Musou activation: war-drum + brass horn fifth + hurricane gale
        tone('sine', 115, 34, 0.48, 0.34, 0.01);
        tone('sawtooth', 146.8, 148, 0.58, 0.085, 0.04);
        tone('sawtooth', 220.0, 222, 0.62, 0.065, 0.06);
        noiseBurst(0.75, 'bandpass', 260, 1450, 1.4, 0.22);
        return;
      }
      if (kind === 'heavy') {
        noiseBurst(0.30, 'bandpass', 520, 150, 1.8, 0.22);
        tone('triangle', 145, 58, 0.22, 0.12, 0.015);
        return;
      }
      const tier = kind === 'light3' ? 2 : kind === 'light2' ? 1 : 0;
      const startF = [920, 1080, 680][tier];
      const endF = [260, 320, 180][tier];
      noiseBurst(0.17 + tier * 0.05, 'bandpass', startF, endF, 2.2, 0.15 + tier * 0.03);
      tone('sine', 190 - tier * 24, 78, 0.12 + tier * 0.03, 0.06, 0.008);
    },

    hit(kind = 'light', guarded = false) {
      if (guarded) {
        // Dull iron armor poise clank
        tone('triangle', 430, 390, 0.13, 0.14, 0.003);
        tone('sine', 780, 710, 0.10, 0.09, 0.002);
        noiseBurst(0.08, 'highpass', 1400, 700, 1.2, 0.10);
        return;
      }
      const heavy = kind === 'heavy' || kind === 'skill' || kind === 'riposte';
      // Low body impact punch + sharp blade cut transient + subtle steel ring
      tone('sine', heavy ? 148 : 122, heavy ? 36 : 46, heavy ? 0.22 : 0.13, heavy ? 0.28 : 0.19, 0.004);
      noiseBurst(heavy ? 0.14 : 0.085, 'bandpass', heavy ? 1800 : 2200, 480, 1.3, heavy ? 0.22 : 0.15);
      tone('triangle', heavy ? 980 : 1240, heavy ? 860 : 1120, heavy ? 0.16 : 0.08, heavy ? 0.075 : 0.04, 0.002);
    },

    parryStance() {
      noiseBurst(0.09, 'bandpass', 1350, 620, 2.5, 0.09);
      tone('triangle', 520, 660, 0.08, 0.06, 0.004);
    },

    parrySuccess() {
      // Resonant forged bronze-steel clash + sub shockwave
      const partials = [
        [635, 622, 0.34, 0.16],
        [1345, 1320, 0.28, 0.13],
        [2180, 2130, 0.22, 0.09],
        [3240, 3160, 0.16, 0.06],
      ];
      for (const [f0, f1, d, g] of partials) {
        tone('sine', f0, f1, d, g, 0.002);
      }
      tone('sine', 140, 42, 0.24, 0.24, 0.004);
      noiseBurst(0.14, 'highpass', 2400, 1100, 1.1, 0.18);
    },

    dodge(perfect = false) {
      noiseBurst(0.16, 'bandpass', 760, 220, 1.7, 0.13);
      if (perfect) {
        tone('sine', 660, 990, 0.18, 0.11, 0.005);
        tone('triangle', 990, 1320, 0.20, 0.07, 0.01, 0.04);
      }
    },

    step(running = false) {
      noiseBurst(running ? 0.065 : 0.05, 'lowpass', running ? 380 : 280, 110, 0.9, running ? 0.055 : 0.036);
    },

    shockwave() {
      tone('sine', 108, 26, 0.48, 0.34, 0.008);
      tone('triangle', 74, 24, 0.42, 0.20, 0.012);
      noiseBurst(0.42, 'lowpass', 620, 95, 1.0, 0.24);
    },

    bossTelegraph(type = 'cleave') {
      if (type === 'shockwave' || type === 'leap') {
        tone('sawtooth', 110, 92, 0.36, 0.09, 0.03);
        tone('sine', 220, 175, 0.36, 0.09, 0.02);
      } else {
        tone('triangle', 340, 520, 0.16, 0.08, 0.01);
      }
    },

    bossRoar() {
      tone('sawtooth', 98, 72, 0.78, 0.14, 0.05);
      tone('sawtooth', 147, 108, 0.78, 0.11, 0.06);
      tone('sine', 90, 32, 0.65, 0.30, 0.01);
      noiseBurst(0.70, 'bandpass', 480, 160, 1.2, 0.22);
    },

    playerHurt() {
      tone('sine', 118, 36, 0.26, 0.28, 0.004);
      tone('sawtooth', 84, 44, 0.20, 0.11, 0.006);
      noiseBurst(0.14, 'lowpass', 950, 220, 1.0, 0.18);
    },

    enemyKill(kind = 'soldier') {
      const boss = kind === 'boss';
      tone('sine', boss ? 105 : 95, boss ? 26 : 38, boss ? 0.55 : 0.22, boss ? 0.32 : 0.16, 0.006);
      noiseBurst(boss ? 0.38 : 0.14, 'lowpass', 520, 120, 0.9, boss ? 0.22 : 0.10);
      if (boss) {
        tone('triangle', 293.66, 293.66, 0.75, 0.12, 0.02, 0.08);
        tone('triangle', 440.0, 440.0, 0.85, 0.10, 0.02, 0.18);
      }
    },

    waveHorn(wave = 1) {
      // War-drum cadence + distant bronze horn
      for (let i = 0; i < Math.min(3, wave + 1); i++) {
        tone('sine', 96, 36, 0.24, 0.20, 0.006, i * 0.16);
        noiseBurst(0.09, 'lowpass', 340, 110, 0.8, 0.09, i * 0.16);
      }
      if (wave === 3) {
        tone('sawtooth', 130.8, 130.8, 0.85, 0.085, 0.08, 0.34);
        tone('sawtooth', 196.0, 196.0, 0.90, 0.07, 0.10, 0.42);
      }
    },

    finishFanfare(won = true) {
      setAmbience(false);
      if (won) {
        const notes = [293.66, 369.99, 440.0, 587.33];
        notes.forEach((f, idx) => {
          tone('triangle', f, f, 0.52, 0.12, 0.015, idx * 0.13);
          tone('sine', f * 0.5, f * 0.5, 0.55, 0.10, 0.02, idx * 0.13);
        });
      } else {
        tone('sawtooth', 146.8, 98.0, 0.75, 0.10, 0.04);
        tone('sine', 98.0, 49.0, 0.85, 0.20, 0.02);
      }
    },
  };
}
