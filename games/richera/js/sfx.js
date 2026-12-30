/**
 * 街市音效系统：融合 Kenney CC0 实体音效与东方五声音阶/锣鼓合成反馈。
 */

const clips = {
  die: typeof Audio !== "undefined" ? new Audio("./assets/kenney/dieThrow1.ogg") : null,
  die2: typeof Audio !== "undefined" ? new Audio("./assets/kenney/dieThrow2.ogg") : null,
  coin: typeof Audio !== "undefined" ? new Audio("./assets/kenney/chipsCollide1.ogg") : null,
  card: typeof Audio !== "undefined" ? new Audio("./assets/kenney/cardPlace1.ogg") : null,
};

let ctx = null;
let muted = false;

export function setMuted(on) {
  muted = !!on;
  return muted;
}

export function isMuted() {
  return muted;
}

function ensureCtx() {
  if (muted || typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

function playRawClip(name) {
  if (muted) return;
  const clip = clips[name];
  if (!clip) return;
  try {
    clip.currentTime = 0;
    clip.play().catch(() => {});
  } catch (_) {}
}

function tone(ac, { freq = 440, endFreq = null, type = "sine", gain = 0.11, start = 0, dur = 0.14 }) {
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq != null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), t0 + dur);
  }
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.016, dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(ac, { start = 0, dur = 0.12, gain = 0.14, freq = 600, q = 1.4 }) {
  const t0 = ac.currentTime + start;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.45));
  }
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(freq, t0);
  filter.Q.setValueAtTime(q, t0);
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(ac.destination);
  src.start(t0);
  src.stop(t0 + dur + 0.02);
}

export function playSfx(kind) {
  if (muted) return;
  if (kind === "die") {
    playRawClip(Math.random() > 0.5 ? "die" : "die2");
    return;
  }
  if (kind === "coin") {
    playRawClip("coin");
    return;
  }
  if (kind === "card") {
    playRawClip("card");
    return;
  }
  const ac = ensureCtx();
  if (!ac) return;
  try {
    switch (kind) {
      case "step":
        tone(ac, { freq: 230, endFreq: 150, type: "triangle", gain: 0.06, dur: 0.05 });
        break;
      case "build":
        playRawClip("coin");
        tone(ac, { freq: 523.25, type: "triangle", gain: 0.1, start: 0.04, dur: 0.11 });
        tone(ac, { freq: 659.25, type: "triangle", gain: 0.1, start: 0.12, dur: 0.12 });
        tone(ac, { freq: 783.99, type: "sine", gain: 0.11, start: 0.2, dur: 0.22 });
        break;
      case "trap":
        tone(ac, { freq: 360, endFreq: 190, type: "triangle", gain: 0.1, dur: 0.11 });
        noise(ac, { start: 0.02, dur: 0.05, gain: 0.08, freq: 920, q: 2.2 });
        break;
      case "sweep":
        noise(ac, { start: 0, dur: 0.22, gain: 0.12, freq: 1450, q: 1.1 });
        tone(ac, { freq: 587.33, endFreq: 880, type: "sine", gain: 0.09, start: 0.05, dur: 0.18 });
        break;
      case "explode":
        noise(ac, { start: 0, dur: 0.38, gain: 0.22, freq: 220, q: 0.8 });
        tone(ac, { freq: 135, endFreq: 38, type: "sawtooth", gain: 0.16, start: 0, dur: 0.34 });
        break;
      case "shield":
        tone(ac, { freq: 659.25, type: "sine", gain: 0.11, start: 0, dur: 0.14 });
        tone(ac, { freq: 987.77, type: "sine", gain: 0.12, start: 0.07, dur: 0.24 });
        break;
      case "godGood":
        // 五声音阶瑞音（宫-商-角-徵-宫）
        [523.25, 587.33, 659.25, 783.99, 1046.5].forEach((f, i) => {
          tone(ac, { freq: f, type: "sine", gain: 0.1, start: i * 0.07, dur: 0.22 });
        });
        break;
      case "godBad":
        tone(ac, { freq: 311.13, endFreq: 233.08, type: "sawtooth", gain: 0.07, start: 0, dur: 0.18 });
        tone(ac, { freq: 220, endFreq: 146.83, type: "triangle", gain: 0.1, start: 0.15, dur: 0.28 });
        break;
      case "gong":
        // 收市金锣与喜庆琶音
        tone(ac, { freq: 196, endFreq: 184, type: "triangle", gain: 0.18, start: 0, dur: 0.85 });
        tone(ac, { freq: 392, endFreq: 385, type: "sine", gain: 0.12, start: 0, dur: 0.65 });
        noise(ac, { start: 0, dur: 0.25, gain: 0.1, freq: 780, q: 1.6 });
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          tone(ac, { freq: f, type: "triangle", gain: 0.11, start: 0.18 + i * 0.09, dur: 0.28 });
        });
        break;
      default:
        playRawClip("card");
    }
  } catch (_) {}
}
