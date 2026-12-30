/**
 * 桌面音效合成器（Web Audio API）+ 原有音效降级兼容。
 * 零外部音频依赖，模拟木桌骰子碰撞、金币叮当、盖房敲击、翻牌与胜利号角。
 */

let ctx = null;
let muted = false;

function ensureCtx() {
  if (muted) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === "suspended") {
    ctx.resume().catch(() => {});
  }
  return ctx;
}

export function setMuted(on) {
  muted = !!on;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(ac, { freq = 440, endFreq = null, type = "sine", gain = 0.12, start = 0, dur = 0.12 }) {
  const t0 = ac.currentTime + start;
  const osc = ac.createOscillator();
  const g = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq != null) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
  }
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.014, dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.015);
}

function noiseBurst(ac, { start = 0, dur = 0.045, gain = 0.1, bandFreq = 1200, q = 2.2 }) {
  const t0 = ac.currentTime + start;
  const len = Math.max(1, Math.floor(ac.sampleRate * dur));
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.42));
  }
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(bandFreq, t0);
  filter.Q.setValueAtTime(q, t0);
  const g = ac.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(ac.destination);
  src.start(t0);
  src.stop(t0 + dur + 0.01);
}

export function playSfx(kind) {
  const ac = ensureCtx();
  if (!ac) return;
  try {
    switch (kind) {
      case "diceBounce": {
        const f = 780 + Math.random() * 480;
        noiseBurst(ac, { dur: 0.036, gain: 0.13, bandFreq: f, q: 3.2 });
        tone(ac, { freq: 240 + Math.random() * 110, endFreq: 110, type: "triangle", gain: 0.07, dur: 0.04 });
        break;
      }
      case "step": {
        tone(ac, { freq: 210, endFreq: 135, type: "triangle", gain: 0.075, dur: 0.055 });
        noiseBurst(ac, { dur: 0.022, gain: 0.045, bandFreq: 640, q: 1.8 });
        break;
      }
      case "buy": {
        tone(ac, { freq: 523.25, type: "triangle", gain: 0.11, start: 0, dur: 0.11 });
        tone(ac, { freq: 659.25, type: "triangle", gain: 0.12, start: 0.07, dur: 0.13 });
        tone(ac, { freq: 1046.5, type: "sine", gain: 0.1, start: 0.14, dur: 0.22 });
        break;
      }
      case "upgrade": {
        noiseBurst(ac, { start: 0, dur: 0.035, gain: 0.1, bandFreq: 950, q: 2.5 });
        noiseBurst(ac, { start: 0.085, dur: 0.035, gain: 0.11, bandFreq: 1180, q: 2.5 });
        tone(ac, { freq: 440, type: "triangle", gain: 0.1, start: 0.15, dur: 0.1 });
        tone(ac, { freq: 660, type: "triangle", gain: 0.11, start: 0.22, dur: 0.14 });
        tone(ac, { freq: 880, type: "sine", gain: 0.11, start: 0.29, dur: 0.22 });
        break;
      }
      case "rent": {
        tone(ac, { freq: 988, type: "sine", gain: 0.09, start: 0, dur: 0.09 });
        tone(ac, { freq: 1318.5, type: "sine", gain: 0.1, start: 0.065, dur: 0.16 });
        break;
      }
      case "tax":
      case "warn": {
        tone(ac, { freq: 330, endFreq: 245, type: "sawtooth", gain: 0.06, start: 0, dur: 0.14 });
        tone(ac, { freq: 247, endFreq: 175, type: "sawtooth", gain: 0.065, start: 0.12, dur: 0.2 });
        break;
      }
      case "card": {
        noiseBurst(ac, { start: 0, dur: 0.055, gain: 0.11, bandFreq: 1950, q: 1.5 });
        tone(ac, { freq: 587.33, type: "sine", gain: 0.08, start: 0.04, dur: 0.14 });
        break;
      }
      case "bonus": {
        tone(ac, { freq: 587.33, type: "sine", gain: 0.1, start: 0, dur: 0.1 });
        tone(ac, { freq: 783.99, type: "sine", gain: 0.1, start: 0.08, dur: 0.12 });
        tone(ac, { freq: 1174.66, type: "sine", gain: 0.11, start: 0.16, dur: 0.24 });
        break;
      }
      case "win": {
        const notes = [523.25, 659.25, 783.99, 1046.5];
        notes.forEach((n, idx) => {
          tone(ac, {
            freq: n,
            type: "triangle",
            gain: 0.12,
            start: idx * 0.11,
            dur: idx === 3 ? 0.48 : 0.16,
          });
        });
        break;
      }
      default:
        tone(ac, { freq: 480, type: "sine", gain: 0.06, dur: 0.05 });
    }
  } catch (_) {}
}
