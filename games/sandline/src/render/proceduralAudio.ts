import { enhanceSniperShot, renderSnowStep } from './combatSoundDesign';

const TAU = Math.PI * 2;

function rng(seed: number): () => number {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) / 4294967296) * 2 - 1;
  };
}

function finalize(data: Float32Array, rate: number, ceiling = 0.78, fadeIn = 0.0015, fadeOut = 0.02): Float32Array {
  if (!data.length) return data;
  let mean = 0;
  for (let i = 0; i < data.length; i++) mean += data[i];
  mean /= data.length;

  let peak = 0;
  const fi = Math.max(1, rate * fadeIn);
  const fo = Math.max(1, rate * fadeOut);
  for (let i = 0; i < data.length; i++) {
    const env = Math.min(1, i / fi, (data.length - 1 - i) / fo);
    const v = (data[i] - mean) * env;
    data[i] = v;
    const av = Math.abs(v);
    if (av > peak) peak = av;
  }
  const gain = ceiling / Math.max(peak, 0.001);
  for (let i = 0; i < data.length; i++) data[i] *= gain;
  return data;
}

function addNoiseBurst(
  out: Float32Array,
  rate: number,
  rand: () => number,
  {
    start = 0,
    duration = 0.12,
    gain = 0.5,
    lpHz = 3200,
    hpHz = 120,
    attack = 0.002,
    decay = 0.06,
  }: {
    start?: number;
    duration?: number;
    gain?: number;
    lpHz?: number;
    hpHz?: number;
    attack?: number;
    decay?: number;
  },
): void {
  const offset = Math.max(0, Math.round(start * rate));
  const count = Math.min(out.length - offset, Math.ceil(duration * rate));
  if (count <= 0) return;
  const aLp = 1 - Math.exp((-TAU * lpHz) / rate);
  const aHp = 1 - Math.exp((-TAU * hpHz) / rate);
  let lp = 0;
  let hp = 0;
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    const n = rand();
    lp += aLp * (n - lp);
    hp += aHp * (lp - hp);
    const bp = lp - hp;
    const env = Math.min(1, t / Math.max(0.0004, attack)) * Math.exp(-t / Math.max(0.004, decay));
    out[offset + i] += bp * gain * env;
  }
}

function addToneSweep(
  out: Float32Array,
  rate: number,
  {
    start = 0,
    duration = 0.12,
    f0 = 180,
    f1 = 55,
    gain = 0.45,
    attack = 0.001,
    decay = 0.06,
    harmonic = 0.25,
  }: {
    start?: number;
    duration?: number;
    f0?: number;
    f1?: number;
    gain?: number;
    attack?: number;
    decay?: number;
    harmonic?: number;
  },
): void {
  const offset = Math.max(0, Math.round(start * rate));
  const count = Math.min(out.length - offset, Math.ceil(duration * rate));
  if (count <= 0) return;
  let phase = 0;
  for (let i = 0; i < count; i++) {
    const t = i / rate;
    const k = Math.min(1, t / Math.max(0.001, duration));
    const freq = f0 + (f1 - f0) * Math.pow(k, 0.55);
    phase += (TAU * freq) / rate;
    const env = Math.min(1, t / Math.max(0.0004, attack)) * Math.exp(-t / Math.max(0.004, decay));
    const sig = Math.sin(phase) + harmonic * Math.sin(phase * 2.02);
    out[offset + i] += sig * gain * env;
  }
}

function renderGunshot(
  rate: number,
  seed: number,
  opts: { dur: number; punchF0: number; punchF1: number; crackHz: number; bodyHz: number; decay: number; drive: number; ceiling?: number },
): Float32Array {
  const out = new Float32Array(Math.ceil(rate * opts.dur));
  const rand = rng(seed);
  // Supersonic muzzle crack
  addNoiseBurst(out, rate, rand, { start: 0, duration: 0.028, gain: 1.05, lpHz: opts.crackHz, hpHz: 900, attack: 0.0005, decay: 0.011 });
  // Chamber pressure punch
  addToneSweep(out, rate, { start: 0, duration: 0.14, f0: opts.punchF0, f1: opts.punchF1, gain: 0.85, attack: 0.0006, decay: 0.038, harmonic: 0.35 });
  // Propellant blast body
  addNoiseBurst(out, rate, rand, { start: 0.002, duration: opts.dur * 0.88, gain: 0.82, lpHz: opts.bodyHz, hpHz: 95, attack: 0.0015, decay: opts.decay });
  // Early courtyard slap-back reflection
  addNoiseBurst(out, rate, rand, { start: 0.055, duration: opts.dur * 0.7, gain: 0.24, lpHz: opts.bodyHz * 0.62, hpHz: 140, attack: 0.008, decay: opts.decay * 1.45 });
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * opts.drive);
  return finalize(out, rate, opts.ceiling ?? 0.82, 0.0006, 0.03);
}

function renderMechClick(rate: number, seed: number, pitches: Array<[number, number, number]>): Float32Array {
  const dur = Math.max(...pitches.map(([t]) => t)) + 0.12;
  const out = new Float32Array(Math.ceil(rate * dur));
  const rand = rng(seed);
  for (const [start, freq, amp] of pitches) {
    addToneSweep(out, rate, { start, duration: 0.045, f0: freq, f1: freq * 0.68, gain: amp * 0.55, attack: 0.0005, decay: 0.014, harmonic: 0.45 });
    addNoiseBurst(out, rate, rand, { start, duration: 0.05, gain: amp * 0.65, lpHz: freq * 2.4, hpHz: freq * 0.55, attack: 0.0006, decay: 0.016 });
  }
  return finalize(out, rate, 0.68, 0.0008, 0.015);
}

function renderSandStep(variant: number, rate: number): Float32Array {
  const v = ((variant % 4) + 4) % 4;
  const dur = 0.21 + v * 0.01;
  const out = new Float32Array(Math.ceil(rate * dur));
  const rand = rng(91021 + v * 131);
  // Boot heel thud on packed sand/stone
  addToneSweep(out, rate, { start: 0, duration: 0.075, f0: 112 + v * 7, f1: 48, gain: 0.36, attack: 0.002, decay: 0.024, harmonic: 0.15 });
  // Grit crunch
  addNoiseBurst(out, rate, rand, { start: 0.003, duration: 0.11, gain: 0.72, lpHz: 3100 + v * 220, hpHz: 320, attack: 0.004, decay: 0.036 });
  addNoiseBurst(out, rate, rand, { start: 0.065, duration: 0.1, gain: 0.38, lpHz: 4200, hpHz: 850, attack: 0.008, decay: 0.032 });
  return finalize(out, rate, 0.7, 0.002, 0.02);
}

function renderExplosion(rate: number, seed: number, bomb = false): Float32Array {
  const dur = bomb ? 2.6 : 1.65;
  const out = new Float32Array(Math.ceil(rate * dur));
  const rand = rng(seed);
  addNoiseBurst(out, rate, rand, { start: 0, duration: 0.07, gain: 1.2, lpHz: 4800, hpHz: 240, attack: 0.0006, decay: 0.028 });
  addToneSweep(out, rate, { start: 0, duration: bomb ? 0.95 : 0.55, f0: bomb ? 96 : 115, f1: 28, gain: 1.05, attack: 0.001, decay: bomb ? 0.34 : 0.2, harmonic: 0.32 });
  addNoiseBurst(out, rate, rand, { start: 0.008, duration: dur * 0.92, gain: 0.95, lpHz: bomb ? 920 : 1250, hpHz: 42, attack: 0.004, decay: bomb ? 0.62 : 0.38 });
  addNoiseBurst(out, rate, rand, { start: 0.14, duration: dur * 0.8, gain: 0.42, lpHz: 2200, hpHz: 180, attack: 0.02, decay: bomb ? 0.55 : 0.32 });
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.65);
  return finalize(out, rate, bomb ? 0.86 : 0.82, 0.001, 0.08);
}

/** Radio walkie-talkie tactical voice cue: PTT squelch + expressive radio cadence + squelch off */
function renderRadioVoice(id: string, rate: number): Float32Array {
  const patterns: Record<string, Array<[number, number, number]>> = {
    grenade: [[0.06, 620, 0.11], [0.19, 780, 0.14]],
    planted: [[0.06, 440, 0.14], [0.22, 520, 0.14], [0.38, 660, 0.18]],
    defusing: [[0.06, 540, 0.13], [0.22, 620, 0.16]],
    defused: [[0.06, 523, 0.13], [0.2, 659, 0.14], [0.35, 784, 0.22]],
    'round-start': [[0.06, 466, 0.12], [0.2, 587, 0.18]],
    'round-win': [[0.06, 523, 0.13], [0.2, 659, 0.14], [0.34, 784, 0.24]],
    'round-loss': [[0.06, 392, 0.16], [0.24, 311, 0.24]],
    'round-draw': [[0.06, 440, 0.14], [0.22, 440, 0.16]],
    'match-win': [[0.06, 523, 0.12], [0.19, 659, 0.12], [0.32, 784, 0.14], [0.47, 1046, 0.28]],
    'match-loss': [[0.06, 370, 0.16], [0.24, 311, 0.18], [0.44, 247, 0.28]],
  };
  const notes = patterns[id] ?? patterns['round-start'];
  const end = notes[notes.length - 1][0] + notes[notes.length - 1][2] + 0.1;
  const out = new Float32Array(Math.ceil(rate * end));
  const rand = rng(55109 + id.length * 97);

  // PTT squelch open & close
  addNoiseBurst(out, rate, rand, { start: 0, duration: 0.045, gain: 0.35, lpHz: 3400, hpHz: 950, attack: 0.001, decay: 0.015 });
  addNoiseBurst(out, rate, rand, { start: end - 0.065, duration: 0.05, gain: 0.3, lpHz: 3200, hpHz: 900, attack: 0.001, decay: 0.016 });
  // Subtle radio carrier hiss
  addNoiseBurst(out, rate, rand, { start: 0.03, duration: end - 0.08, gain: 0.045, lpHz: 2800, hpHz: 700, attack: 0.01, decay: end });

  for (const [start, freq, dur] of notes) {
    addToneSweep(out, rate, { start, duration: dur, f0: freq, f1: freq * 0.985, gain: 0.42, attack: 0.008, decay: dur * 0.65, harmonic: 0.38 });
  }
  // Band-limit saturation for authentic comms speaker timbre
  for (let i = 0; i < out.length; i++) out[i] = Math.tanh(out[i] * 1.35);
  return finalize(out, rate, 0.62, 0.002, 0.015);
}

function renderSeamlessBed(kind: 'wind' | 'city' | 'tension' | 'menu', rate: number): Float32Array {
  const dur = kind === 'menu' ? 8.0 : 4.0;
  const len = Math.ceil(rate * dur);
  const out = new Float32Array(len);
  const rand = rng(kind === 'wind' ? 7001 : kind === 'city' ? 7002 : kind === 'tension' ? 7003 : 7004);

  if (kind === 'menu') {
    // Atmospheric tactical desert minor-9th pad loop (seamless harmonics of 1/dur Hz)
    const freqs = [110, 164.81, 220, 261.63, 329.63];
    for (let i = 0; i < len; i++) {
      const t = i / rate;
      const swell = 0.72 + 0.28 * Math.sin((TAU * t) / dur);
      let s = 0;
      for (let k = 0; k < freqs.length; k++) {
        const f = Math.round(freqs[k] * dur) / dur;
        s += Math.sin(TAU * f * t + k * 0.7) * (k === 0 ? 0.36 : 0.16);
      }
      // Subtle heartbeat pulse every 2 seconds
      const beatT = t % 2.0;
      const pulse = Math.sin(TAU * 55 * beatT) * Math.exp(-beatT / 0.09) * 0.24;
      out[i] = (s * swell + pulse) * 0.5;
    }
  } else {
    const cutoff = kind === 'wind' ? 520 : kind === 'city' ? 280 : 180;
    const a = 1 - Math.exp((-TAU * cutoff) / rate);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const t = i / rate;
      lp += a * (rand() - lp);
      const lfo = 0.68 + 0.32 * Math.sin((TAU * t) / dur);
      out[i] = lp * lfo + (kind === 'tension' ? 0.18 * Math.sin(TAU * 55 * t) : 0);
    }
  }

  // Crossfade ends for click-free looping
  const xfade = Math.floor(rate * 0.12);
  for (let i = 0; i < xfade; i++) {
    const w = i / xfade;
    out[i] = out[i] * w + out[len - xfade + i] * (1 - w);
  }
  return finalize(out, rate, kind === 'menu' ? 0.45 : 0.38, 0.005, 0.005);
}

/**
 * Deterministically synthesizes PCM samples for every ID in `SOUND_LIBRARY` (all 56 entries).
 */
export function renderProceduralSound(id: string, rate = 44100): Float32Array {
  if (id.startsWith('voice/')) {
    return renderRadioVoice(id.slice(6), rate);
  }
  if (id.startsWith('step-snow-')) {
    const idx = Number(id.match(/step-snow-(\d)/)?.[1] ?? 1) - 1;
    return renderSnowStep(idx, rate);
  }
  if (id.startsWith('step-')) {
    const idx = Number(id.slice(5)) - 1;
    return renderSandStep(idx, rate);
  }

  switch (id) {
    case 'rifle-shot':
      return renderGunshot(rate, 1011, { dur: 0.42, punchF0: 155, punchF1: 46, crackHz: 6500, bodyHz: 2100, decay: 0.085, drive: 1.75 });
    case 'pistol-shot':
      return renderGunshot(rate, 1022, { dur: 0.32, punchF0: 230, punchF1: 72, crackHz: 7200, bodyHz: 2600, decay: 0.058, drive: 1.55 });
    case 'smg-shot':
      return renderGunshot(rate, 1033, { dur: 0.28, punchF0: 210, punchF1: 68, crackHz: 6800, bodyHz: 2800, decay: 0.048, drive: 1.5, ceiling: 0.76 });
    case 'shotgun-shot':
      return renderGunshot(rate, 1044, { dur: 0.62, punchF0: 118, punchF1: 36, crackHz: 5200, bodyHz: 1650, decay: 0.14, drive: 2.05, ceiling: 0.86 });
    case 'sniper-shot-v4': {
      const dry = renderGunshot(rate, 1055, { dur: 0.52, punchF0: 175, punchF1: 42, crackHz: 8200, bodyHz: 2400, decay: 0.11, drive: 1.9 });
      return enhanceSniperShot(dry, rate);
    }
    case 'shot-tail': {
      const out = new Float32Array(Math.ceil(rate * 0.65));
      addNoiseBurst(out, rate, rng(1066), { start: 0, duration: 0.62, gain: 0.6, lpHz: 1350, hpHz: 160, attack: 0.015, decay: 0.19 });
      return finalize(out, rate, 0.52, 0.006, 0.05);
    }
    case 'weapon-mech':
      return renderMechClick(rate, 2001, [[0, 1450, 0.9], [0.024, 2200, 0.65]]);
    case 'reload-out':
      return renderMechClick(rate, 2002, [[0, 820, 0.8], [0.045, 580, 0.7]]);
    case 'reload-in':
      return renderMechClick(rate, 2003, [[0, 640, 0.75], [0.038, 1180, 1.0]]);
    case 'reload-bolt':
      return renderMechClick(rate, 2004, [[0, 1280, 0.85], [0.085, 1620, 1.0]]);
    case 'pistol-out':
      return renderMechClick(rate, 2005, [[0, 1050, 0.75], [0.035, 760, 0.6]]);
    case 'pistol-in':
      return renderMechClick(rate, 2006, [[0, 880, 0.7], [0.032, 1480, 0.95]]);
    case 'shotgun-pump':
      return renderMechClick(rate, 2007, [[0, 920, 0.9], [0.11, 1340, 1.0]]);
    case 'shell-1':
    case 'shell-2': {
      const f = id === 'shell-1' ? 3850 : 4280;
      return renderMechClick(rate, id === 'shell-1' ? 2101 : 2102, [[0, f, 0.7], [0.065, f * 1.06, 0.45], [0.12, f * 0.98, 0.25]]);
    }
    case 'ricochet-1':
    case 'ricochet-2': {
      const out = new Float32Array(Math.ceil(rate * 0.28));
      addToneSweep(out, rate, {
        start: 0,
        duration: 0.25,
        f0: id === 'ricochet-1' ? 2900 : 2400,
        f1: id === 'ricochet-1' ? 980 : 1450,
        gain: 0.65,
        attack: 0.001,
        decay: 0.085,
        harmonic: 0.2,
      });
      return finalize(out, rate, 0.6, 0.001, 0.02);
    }
    case 'gear-rustle': {
      const out = new Float32Array(Math.ceil(rate * 0.24));
      addNoiseBurst(out, rate, rng(2201), { start: 0, duration: 0.22, gain: 0.65, lpHz: 2600, hpHz: 420, attack: 0.015, decay: 0.075 });
      return finalize(out, rate, 0.55, 0.004, 0.02);
    }
    case 'body-hit-1-v1':
    case 'body-hit-2-v1':
    case 'body-hit-3-v1':
    case 'hurt-body-v1':
    case 'sniper-hit-v2': {
      const heavy = id === 'sniper-hit-v2' || id === 'hurt-body-v1';
      const out = new Float32Array(Math.ceil(rate * 0.2));
      addToneSweep(out, rate, { start: 0, duration: 0.14, f0: heavy ? 170 : 210, f1: 58, gain: 0.85, attack: 0.0008, decay: 0.042, harmonic: 0.25 });
      addNoiseBurst(out, rate, rng(2300 + id.length), { start: 0, duration: 0.12, gain: 0.65, lpHz: 2400, hpHz: 220, attack: 0.001, decay: 0.032 });
      return finalize(out, rate, 0.76, 0.0008, 0.018);
    }
    case 'impact': {
      const out = new Float32Array(Math.ceil(rate * 0.18));
      addNoiseBurst(out, rate, rng(2401), { start: 0, duration: 0.16, gain: 0.85, lpHz: 3400, hpHz: 260, attack: 0.0006, decay: 0.035 });
      addToneSweep(out, rate, { start: 0, duration: 0.08, f0: 240, f1: 75, gain: 0.45, attack: 0.0006, decay: 0.022 });
      return finalize(out, rate, 0.72, 0.0006, 0.018);
    }
    case 'hit':
      return renderMechClick(rate, 2501, [[0, 1480, 0.9]]);
    case 'kill': {
      const out = new Float32Array(Math.ceil(rate * 0.24));
      addToneSweep(out, rate, { start: 0, duration: 0.1, f0: 1180, f1: 880, gain: 0.6, attack: 0.001, decay: 0.045 });
      addToneSweep(out, rate, { start: 0.035, duration: 0.18, f0: 1560, f1: 1520, gain: 0.55, attack: 0.002, decay: 0.085 });
      return finalize(out, rate, 0.7, 0.001, 0.02);
    }
    case 'grenade-throw': {
      const out = new Float32Array(Math.ceil(rate * 0.24));
      addToneSweep(out, rate, { start: 0, duration: 0.04, f0: 1900, f1: 2400, gain: 0.4, attack: 0.001, decay: 0.015 });
      addNoiseBurst(out, rate, rng(2601), { start: 0.02, duration: 0.2, gain: 0.7, lpHz: 2400, hpHz: 380, attack: 0.012, decay: 0.065 });
      return finalize(out, rate, 0.65, 0.001, 0.02);
    }
    case 'grenade-explosion':
    case 'grenade-explosion-v2':
      return renderExplosion(rate, 2701, false);
    case 'bomb-explosion-v3':
      return renderExplosion(rate, 2702, true);
    case 'grenade-distant': {
      const out = new Float32Array(Math.ceil(rate * 1.3));
      addNoiseBurst(out, rate, rng(2703), { start: 0, duration: 1.25, gain: 0.75, lpHz: 580, hpHz: 45, attack: 0.03, decay: 0.42 });
      return finalize(out, rate, 0.6, 0.01, 0.08);
    }
    case 'ui-confirm': {
      const out = new Float32Array(Math.ceil(rate * 0.16));
      addToneSweep(out, rate, { start: 0, duration: 0.07, f0: 660, f1: 660, gain: 0.5, attack: 0.002, decay: 0.035 });
      addToneSweep(out, rate, { start: 0.045, duration: 0.11, f0: 880, f1: 880, gain: 0.55, attack: 0.002, decay: 0.05 });
      return finalize(out, rate, 0.6, 0.001, 0.015);
    }
    case 'ui-cancel': {
      const out = new Float32Array(Math.ceil(rate * 0.16));
      addToneSweep(out, rate, { start: 0, duration: 0.14, f0: 420, f1: 280, gain: 0.55, attack: 0.002, decay: 0.055 });
      return finalize(out, rate, 0.58, 0.001, 0.015);
    }
    case 'ui-round': {
      const out = new Float32Array(Math.ceil(rate * 0.35));
      addToneSweep(out, rate, { start: 0, duration: 0.32, f0: 523.25, f1: 523.25, gain: 0.55, attack: 0.003, decay: 0.13, harmonic: 0.3 });
      return finalize(out, rate, 0.64, 0.002, 0.025);
    }
    case 'wind':
      return renderSeamlessBed('wind', rate);
    case 'city-bed':
      return renderSeamlessBed('city', rate);
    case 'tension-bed':
      return renderSeamlessBed('tension', rate);
    case 'menu-score':
      return renderSeamlessBed('menu', rate);
    default:
      return renderMechClick(rate, 9999, [[0, 720, 0.7]]);
  }
}
