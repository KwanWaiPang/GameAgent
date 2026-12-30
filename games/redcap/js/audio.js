/**
 * 4-channel NES-inspired Web Audio chiptune synthesizer & SFX engine.
 * Original melodies & sound effects — zero external audio dependencies.
 */

let ac = null;
let noiseBuf = null;
let musicOn = true;
let sfxOn = true;
let muted = false;

let currentTheme = "overworld";
let overrideTheme = null; // e.g. "star" or "boss"
let stepAcc = 0;
let stepIdx = 0;
let hurryMode = false;

function getCtx() {
  if (typeof window === "undefined") return null;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  if (!ac) {
    try {
      ac = new AC();
    } catch {
      return null;
    }
  }
  return ac;
}

function getNoiseBuffer(ctx) {
  if (noiseBuf && noiseBuf.sampleRate === ctx.sampleRate) return noiseBuf;
  const len = Math.floor(ctx.sampleRate * 0.5);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  noiseBuf = buf;
  return buf;
}

function midiToHz(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}

function tone(freq, dur, type = "square", vol = 0.08, slideTo = 0, delay = 0) {
  if (muted || freq <= 0) return;
  const ctx = getCtx();
  if (!ctx || ctx.state === "suspended") return;
  const t0 = ctx.currentTime + delay;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo > 0) {
    o.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  }
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(ctx.destination);
  o.start(t0);
  o.stop(t0 + dur + 0.015);
}

function noise(dur, vol = 0.07, hpFreq = 900, lpFreq = 4500, delay = 0) {
  if (muted) return;
  const ctx = getCtx();
  if (!ctx || ctx.state === "suspended") return;
  const t0 = ctx.currentTime + delay;
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  const hp = ctx.createBiquadFilter();
  hp.type = "highpass";
  hp.frequency.setValueAtTime(hpFreq, t0);
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.setValueAtTime(lpFreq, t0);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(hp).connect(lp).connect(g).connect(ctx.destination);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

function seqNotes(notes, type = "square", vol = 0.06, stepMs = 75) {
  notes.forEach((n, i) => {
    if (!n) return;
    const freq = typeof n === "number" ? n : n[0];
    const dur = typeof n === "number" ? stepMs / 1000 : n[1];
    tone(freq, dur, type, vol, 0, (i * stepMs) / 1000);
  });
}

// Original multi-channel chiptune loops (MIDI notes; 0 = rest)
// 16-step or 32-step patterns with tempo (steps/sec)
const SONGS = {
  overworld: {
    rate: 7.4,
    lead: [72, 0, 76, 79, 0, 76, 72, 74, 76, 0, 79, 81, 79, 0, 76, 0, 74, 0, 77, 81, 0, 79, 76, 74, 72, 74, 76, 79, 76, 0, 72, 0],
    harm: [64, 0, 67, 72, 0, 67, 64, 67, 67, 0, 72, 74, 72, 0, 67, 0, 65, 0, 69, 74, 0, 71, 67, 65, 64, 65, 67, 72, 67, 0, 64, 0],
    bass: [48, 0, 55, 0, 48, 0, 55, 0, 52, 0, 55, 0, 48, 52, 55, 0, 50, 0, 57, 0, 55, 0, 50, 0, 48, 0, 52, 0, 55, 0, 48, 0],
    drum: [1, 0, 2, 0, 1, 0, 2, 1, 1, 0, 2, 0, 1, 2, 2, 0, 1, 0, 2, 0, 1, 0, 2, 1, 1, 0, 2, 0, 1, 0, 2, 2],
  },
  underground: {
    rate: 6.6,
    lead: [55, 58, 62, 0, 55, 58, 63, 0, 55, 58, 62, 60, 58, 0, 55, 0, 53, 56, 60, 0, 53, 56, 62, 0, 55, 58, 62, 65, 62, 0, 55, 0],
    harm: [0, 0, 55, 0, 0, 0, 58, 0, 0, 0, 55, 0, 53, 0, 50, 0, 0, 0, 53, 0, 0, 0, 56, 0, 0, 0, 55, 0, 58, 0, 50, 0],
    bass: [43, 0, 0, 43, 46, 0, 43, 0, 43, 0, 46, 0, 41, 0, 43, 0, 41, 0, 0, 41, 44, 0, 41, 0, 43, 0, 46, 0, 50, 0, 43, 0],
    drum: [1, 0, 0, 2, 0, 0, 1, 0, 1, 0, 0, 2, 0, 2, 1, 0, 1, 0, 0, 2, 0, 0, 1, 0, 1, 0, 2, 0, 1, 2, 0, 0],
  },
  sky: {
    rate: 7.8,
    lead: [76, 79, 84, 0, 83, 79, 76, 0, 74, 79, 83, 0, 81, 79, 76, 0, 77, 81, 86, 0, 84, 81, 79, 76, 74, 76, 79, 83, 84, 0, 79, 0],
    harm: [67, 72, 76, 0, 74, 72, 67, 0, 67, 71, 74, 0, 72, 71, 67, 0, 69, 72, 77, 0, 76, 72, 71, 67, 65, 67, 71, 74, 76, 0, 72, 0],
    bass: [48, 55, 60, 0, 48, 55, 60, 0, 47, 55, 59, 0, 45, 52, 57, 0, 41, 48, 53, 0, 48, 55, 60, 0, 43, 50, 55, 0, 48, 0, 55, 0],
    drum: [0, 0, 2, 0, 1, 0, 2, 0, 0, 0, 2, 0, 1, 0, 2, 2],
  },
  castle: {
    rate: 7.6,
    lead: [60, 63, 66, 63, 60, 63, 67, 63, 59, 62, 65, 62, 59, 62, 67, 62, 58, 61, 64, 61, 58, 61, 66, 61, 57, 60, 63, 66, 67, 0, 60, 0],
    harm: [55, 0, 58, 0, 55, 0, 60, 0, 53, 0, 56, 0, 53, 0, 59, 0, 52, 0, 55, 0, 52, 0, 58, 0, 51, 0, 54, 0, 55, 0, 51, 0],
    bass: [36, 0, 36, 43, 36, 0, 42, 0, 35, 0, 35, 41, 35, 0, 43, 0, 34, 0, 34, 40, 34, 0, 42, 0, 33, 36, 39, 42, 43, 0, 36, 0],
    drum: [1, 2, 1, 0, 1, 2, 1, 2, 1, 2, 1, 0, 1, 2, 2, 2],
  },
  boss: {
    rate: 9.2,
    lead: [64, 64, 67, 64, 70, 69, 67, 64, 62, 62, 65, 62, 69, 67, 65, 62, 64, 67, 70, 71, 70, 67, 64, 62, 60, 63, 66, 69, 71, 0, 64, 0],
    harm: [57, 0, 60, 0, 63, 62, 60, 0, 55, 0, 58, 0, 62, 60, 58, 0, 57, 60, 63, 64, 63, 60, 57, 55, 53, 56, 59, 62, 64, 0, 57, 0],
    bass: [40, 40, 47, 40, 46, 40, 43, 40, 38, 38, 45, 38, 44, 38, 41, 38, 40, 43, 46, 47, 46, 43, 40, 38, 36, 39, 42, 45, 47, 47, 40, 0],
    drum: [1, 2, 1, 2, 1, 1, 2, 2],
  },
  ice: {
    rate: 7.0,
    lead: [79, 0, 74, 79, 83, 0, 81, 79, 78, 0, 74, 78, 81, 0, 79, 0, 76, 0, 72, 76, 79, 81, 83, 79, 78, 76, 74, 78, 79, 0, 74, 0],
    harm: [71, 0, 67, 71, 74, 0, 72, 71, 69, 0, 66, 69, 72, 0, 71, 0, 67, 0, 64, 67, 71, 72, 74, 71, 69, 67, 66, 69, 71, 0, 67, 0],
    bass: [55, 0, 50, 0, 55, 0, 50, 0, 50, 0, 54, 0, 57, 0, 55, 0, 48, 0, 52, 0, 55, 0, 52, 0, 50, 0, 54, 0, 55, 0, 50, 0],
    drum: [2, 0, 0, 2, 1, 0, 2, 0],
  },
  water: {
    rate: 5.4,
    lead: [64, 67, 72, 71, 67, 64, 62, 67, 71, 69, 67, 64, 65, 69, 74, 72, 69, 65, 67, 71, 74, 72, 0, 72],
    harm: [60, 0, 64, 62, 0, 60, 59, 0, 62, 60, 0, 59, 60, 0, 65, 64, 0, 60, 62, 0, 67, 64, 0, 64],
    bass: [48, 0, 55, 48, 0, 55, 43, 0, 50, 43, 0, 50, 41, 0, 48, 41, 0, 48, 43, 0, 50, 48, 0, 48],
    drum: [0, 0, 0, 2, 0, 0],
  },
  night: {
    rate: 6.8,
    lead: [69, 0, 72, 76, 75, 76, 72, 0, 69, 0, 71, 74, 72, 71, 68, 0, 69, 72, 76, 81, 79, 76, 74, 72, 71, 74, 76, 72, 69, 0, 64, 0],
    harm: [64, 0, 69, 72, 71, 72, 69, 0, 64, 0, 68, 71, 69, 68, 64, 0, 64, 69, 72, 76, 74, 72, 71, 69, 68, 71, 72, 68, 64, 0, 61, 0],
    bass: [45, 0, 52, 0, 45, 0, 52, 0, 44, 0, 52, 0, 40, 0, 44, 0, 45, 0, 52, 0, 48, 0, 50, 0, 40, 0, 44, 0, 45, 0, 40, 0],
    drum: [1, 0, 2, 0, 0, 2, 1, 0, 1, 0, 2, 0, 1, 0, 2, 2],
  },
  star: {
    rate: 11.2,
    lead: [72, 72, 72, 0, 72, 0, 72, 76, 74, 74, 74, 0, 74, 0, 74, 79, 76, 76, 76, 0, 76, 0, 79, 81, 79, 76, 74, 76, 79, 0, 84, 0],
    harm: [67, 67, 67, 0, 67, 0, 67, 72, 69, 69, 69, 0, 69, 0, 69, 74, 72, 72, 72, 0, 72, 0, 74, 76, 74, 72, 69, 72, 74, 0, 79, 0],
    bass: [48, 55, 60, 55, 48, 55, 60, 55, 50, 57, 62, 57, 50, 57, 62, 57, 52, 59, 64, 59, 52, 59, 64, 59, 55, 62, 67, 62, 55, 59, 62, 55],
    drum: [1, 2, 1, 2, 1, 2, 1, 2],
  },
};

const SFX = {
  jump: () => {
    tone(260, 0.14, "square", 0.075, 590);
    tone(195, 0.08, "triangle", 0.04, 340);
  },
  jumpRun: () => {
    tone(310, 0.16, "square", 0.08, 740);
    tone(240, 0.1, "triangle", 0.045, 440);
  },
  swim: () => {
    tone(220, 0.11, "triangle", 0.07, 460);
    noise(0.05, 0.025, 1200, 3200);
  },
  spring: () => {
    tone(200, 0.22, "square", 0.08, 920);
    tone(300, 0.18, "triangle", 0.055, 1100, 0.03);
  },
  bounce: () => tone(420, 0.12, "square", 0.065, 760),
  coin: () => {
    tone(988, 0.07, "square", 0.065);
    tone(1319, 0.18, "square", 0.06, 0, 0.06);
  },
  bump: () => {
    tone(135, 0.09, "square", 0.085, 72);
    noise(0.04, 0.04, 200, 900);
  },
  break: () => {
    noise(0.16, 0.1, 300, 2600);
    tone(210, 0.12, "sawtooth", 0.06, 75);
    tone(140, 0.14, "square", 0.05, 55, 0.04);
  },
  stomp: (combo = 1) => {
    const pitch = Math.min(8, Math.max(1, combo));
    const base = 170 + (pitch - 1) * 58;
    tone(base, 0.11, "triangle", 0.095, base * 0.55);
    tone(base * 1.5, 0.08, "square", 0.05, base * 2.1, 0.02);
  },
  kick: () => {
    tone(260, 0.09, "square", 0.08, 120);
    noise(0.05, 0.045, 700, 2400);
  },
  skid: () => {
    noise(0.06, 0.028, 1800, 4200);
  },
  powerAppear: () => {
    seqNotes([330, 392, 494, 587, 659], "square", 0.05, 50);
  },
  power: () => {
    seqNotes([523, 659, 784, 1047, 784, 1047, 1319], "square", 0.065, 58);
  },
  powerDown: () => {
    seqNotes([659, 523, 440, 349, 262], "square", 0.065, 55);
  },
  fire: () => {
    tone(780, 0.08, "sawtooth", 0.055, 220);
    noise(0.05, 0.03, 1400, 3800);
  },
  cannon: () => {
    noise(0.18, 0.11, 140, 900);
    tone(120, 0.16, "triangle", 0.09, 45);
  },
  checkpoint: () => {
    seqNotes([523, 659, 784, 1047, 1319], "square", 0.065, 65);
    seqNotes([262, 330, 392, 523, 659], "triangle", 0.05, 65);
  },
  pipe: () => {
    tone(210, 0.24, "triangle", 0.075, 95);
    tone(160, 0.24, "square", 0.04, 70, 0.05);
  },
  hurry: () => {
    seqNotes([784, 880, 988, 1047, 988, 1175], "square", 0.065, 60);
  },
  bossHit: () => {
    noise(0.16, 0.1, 220, 1800);
    tone(220, 0.18, "sawtooth", 0.08, 95);
  },
  bossDefeat: () => {
    noise(0.35, 0.12, 120, 1400);
    seqNotes([392, 349, 311, 262, 220, 175, 131], "sawtooth", 0.075, 75);
  },
  bridge: () => {
    noise(0.08, 0.07, 250, 1500);
    tone(160, 0.07, "square", 0.05, 90);
  },
  die: () => {
    seqNotes([494, 523, 0, 440, 392, 349, 330, 262], "square", 0.075, 95);
  },
  flag: () => {
    seqNotes([392, 523, 659, 784, 1047, 784, 1047], "square", 0.07, 85);
    seqNotes([196, 262, 330, 392, 523, 392, 523], "triangle", 0.05, 85);
  },
  stageClear: () => {
    seqNotes([523, 659, 784, 1047, 988, 1047, 1319], "square", 0.07, 90);
  },
  firework: () => {
    noise(0.14, 0.085, 800, 4200);
    tone(660, 0.1, "square", 0.04, 240);
  },
  tick: () => {
    tone(880, 0.03, "square", 0.035);
  },
  oneup: () => {
    seqNotes([659, 784, 1319, 1047, 1175, 1568], "square", 0.07, 70);
  },
  pause: () => {
    tone(659, 0.06, "square", 0.055);
    tone(523, 0.07, "square", 0.055, 0, 0.065);
  },
  menuMove: () => {
    tone(520, 0.04, "square", 0.045);
  },
  menuSelect: () => {
    tone(659, 0.05, "square", 0.055);
    tone(988, 0.09, "square", 0.055, 0, 0.055);
  },
  gameOver: () => {
    seqNotes([523, 494, 466, 440, 392, 349, 330, 262], "triangle", 0.08, 120);
  },
};

export const audio = {
  get musicOn() {
    return musicOn;
  },
  get muted() {
    return muted;
  },
  resume() {
    const ctx = getCtx();
    if (ctx && ctx.state === "suspended") {
      ctx.resume?.().catch(() => {});
    }
  },
  sfx(name, arg) {
    if (!sfxOn || muted) return;
    SFX[name]?.(arg);
  },
  setTheme(name) {
    currentTheme = SONGS[name] ? name : "overworld";
    stepIdx = 0;
  },
  setOverride(name) {
    if (overrideTheme !== name) {
      overrideTheme = name && SONGS[name] ? name : null;
      stepIdx = 0;
    }
  },
  setHurry(flag) {
    hurryMode = !!flag;
  },
  // Backwards-compatible property used by older code if referenced
  get _hurry() {
    return hurryMode;
  },
  set _hurry(v) {
    hurryMode = !!v;
  },
  toggleMusic() {
    musicOn = !musicOn;
    return musicOn;
  },
  toggleMute() {
    muted = !muted;
    return muted;
  },
  tick(dt, active = true) {
    if (!active || !musicOn || muted) return;
    const ctx = getCtx();
    if (!ctx || ctx.state === "suspended") return;

    const song = SONGS[overrideTheme || currentTheme] || SONGS.overworld;
    const speed = hurryMode && !overrideTheme ? song.rate * 1.28 : song.rate;
    const stepDur = 1 / speed;
    stepAcc += dt;
    if (stepAcc < stepDur) return;
    stepAcc -= stepDur;

    const i = stepIdx++;
    const lead = song.lead[i % song.lead.length];
    const harm = song.harm[i % song.harm.length];
    const bass = song.bass[i % song.bass.length];
    const drum = song.drum[i % song.drum.length];

    if (lead) tone(midiToHz(lead), stepDur * 0.82, "square", 0.026);
    if (harm) tone(midiToHz(harm), stepDur * 0.72, "square", 0.014);
    if (bass) tone(midiToHz(bass), stepDur * 0.9, "triangle", 0.036);
    if (drum === 1) {
      tone(110, 0.05, "triangle", 0.04, 48);
    } else if (drum === 2) {
      noise(0.035, 0.016, 2600, 6500);
    }
  },
};
