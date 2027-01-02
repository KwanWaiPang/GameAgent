// Zero-backend peer-to-peer link play over public MQTT WebSocket brokers (matching Living Chess's play-a-friend mode).
// Uses tiny hand-rolled MQTT 3.1.1 CONNECT / SUBSCRIBE / PUBLISH / PINGREQ packets over native WebSocket.

const BROKERS = [
  "wss://broker.emqx.io:8084/mqtt",
  "wss://broker.hivemq.com:8884/mqtt",
  "wss://test.mosquitto.org:8081/mqtt",
];

const TOPIC_PREFIX = "gameagent/living-chess-cn/v1/";

function encodeStr(str) {
  const bytes = new TextEncoder().encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

function encodeVarLen(len) {
  const out = [];
  do {
    let b = len % 128;
    len = Math.floor(len / 128);
    if (len > 0) b |= 0x80;
    out.push(b);
  } while (len > 0);
  return new Uint8Array(out);
}

function concatBytes(...arrays) {
  const total = arrays.reduce((n, a) => n + a.length, 0);
  const out = new Uint8Array(total);
  let off = 0;
  for (const a of arrays) {
    out.set(a, off);
    off += a.length;
  }
  return out;
}

function mqttConnect(clientId) {
  const header = concatBytes(encodeStr("MQTT"), new Uint8Array([4, 2, 0, 45]));
  const payload = encodeStr(clientId);
  const rem = encodeVarLen(header.length + payload.length);
  return concatBytes(new Uint8Array([0x10]), rem, header, payload);
}

function mqttSubscribe(packetId, topic) {
  const vh = new Uint8Array([(packetId >> 8) & 0xff, packetId & 0xff]);
  const pl = concatBytes(encodeStr(topic), new Uint8Array([0]));
  const rem = encodeVarLen(vh.length + pl.length);
  return concatBytes(new Uint8Array([0x82]), rem, vh, pl);
}

function mqttPublish(topic, text) {
  const tBytes = encodeStr(topic);
  const mBytes = new TextEncoder().encode(text);
  const rem = encodeVarLen(tBytes.length + mBytes.length);
  return concatBytes(new Uint8Array([0x30]), rem, tBytes, mBytes);
}

function parseMqttPackets(buf, onPublish) {
  let off = 0;
  while (off + 2 <= buf.length) {
    const type = buf[off] >> 4;
    let mult = 1;
    let remLen = 0;
    let idx = off + 1;
    let done = false;
    while (idx < buf.length) {
      const b = buf[idx++];
      remLen += (b & 0x7f) * mult;
      if ((b & 0x80) === 0) {
        done = true;
        break;
      }
      mult *= 128;
    }
    if (!done || idx + remLen > buf.length) break;
    const end = idx + remLen;
    if (type === 3) {
      const tLen = (buf[idx] << 8) | buf[idx + 1];
      const topicStart = idx + 2;
      const qos = (buf[off] >> 1) & 3;
      const msgStart = topicStart + tLen + (qos > 0 ? 2 : 0);
      if (msgStart <= end) {
        const text = new TextDecoder().decode(buf.subarray(msgStart, end));
        onPublish(text);
      }
    }
    off = end;
  }
  return buf.subarray(off);
}

export function randomRoomCode() {
  const chars = "abcdefghjkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < 7; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

export function readRoomFromHash() {
  const h = (location.hash || "").replace(/^#/, "").trim();
  const m = h.match(/^room=([a-z0-9_-]{4,24})(?:&s=([wb]))?$/i);
  if (!m) return null;
  return { room: m[1].toLowerCase(), hostSide: m[2] === "b" ? "b" : "w" };
}

export function buildInviteUrl(room, hostSide) {
  const base = location.href.split("#")[0];
  return `${base}#room=${room}&s=${hostSide}`;
}

export class LinkRoom {
  constructor(room, peerId, callbacks = {}) {
    this.room = room;
    this.peerId = peerId || "p_" + Math.random().toString(36).slice(2, 10);
    this.topic = TOPIC_PREFIX + room;
    this.cb = callbacks;
    this.ws = null;
    this.closed = false;
    this.brokerIndex = 0;
    this.pingTimer = null;
    this.rxBuf = new Uint8Array(0);
    this.connect();
  }

  connect() {
    if (this.closed) return;
    const url = BROKERS[this.brokerIndex % BROKERS.length];
    try {
      const ws = new WebSocket(url, ["mqtt"]);
      ws.binaryType = "arraybuffer";
      this.ws = ws;
      let opened = false;

      const failTimer = setTimeout(() => {
        if (!opened && !this.closed) {
          try { ws.close(); } catch {}
        }
      }, 4500);

      ws.onopen = () => {
        opened = true;
        clearTimeout(failTimer);
        ws.send(mqttConnect("lccn_" + this.peerId));
        setTimeout(() => {
          if (ws.readyState === 1) {
            ws.send(mqttSubscribe(1, this.topic));
            this.cb.onReady?.();
            this.send({ type: "hello" });
          }
        }, 120);
        this.pingTimer = setInterval(() => {
          if (ws.readyState === 1) ws.send(new Uint8Array([0xc0, 0x00]));
        }, 25000);
      };

      ws.onmessage = (ev) => {
        const chunk = new Uint8Array(ev.data);
        this.rxBuf = concatBytes(this.rxBuf, chunk);
        this.rxBuf = parseMqttPackets(this.rxBuf, (text) => {
          try {
            const data = JSON.parse(text);
            if (!data || data.from === this.peerId) return;
            this.cb.onMessage?.(data);
          } catch {}
        });
      };

      ws.onclose = () => {
        clearTimeout(failTimer);
        clearInterval(this.pingTimer);
        if (!this.closed) {
          this.brokerIndex++;
          setTimeout(() => this.connect(), 1200);
        }
      };

      ws.onerror = () => {
        try { ws.close(); } catch {}
      };
    } catch {
      this.brokerIndex++;
      if (!this.closed) setTimeout(() => this.connect(), 1500);
    }
  }

  send(payload) {
    if (!this.ws || this.ws.readyState !== 1) return false;
    const text = JSON.stringify({ ...payload, from: this.peerId });
    this.ws.send(mqttPublish(this.topic, text));
    return true;
  }

  close() {
    this.closed = true;
    clearInterval(this.pingTimer);
    try {
      this.send({ type: "bye" });
      this.ws?.close();
    } catch {}
  }
}
