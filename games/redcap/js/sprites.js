/**
 * Procedural 16-bit / NES-plus pixel atlas for Redcap (红帽阿砖).
 * 100% original tribute pixel art — unified 1:1 logical pixel grid with zero stretched sprites.
 */

export { TILE } from "./physics.js";

export const PAL = {
  ".": null,
  // Outlines & Metals
  K: "#141018",
  X: "#222430",
  d: "#424654",
  D: "#727886",
  A: "#aeb8c8",
  // Reds & Scarlets (Cap, tunic, hazards)
  R: "#e83028",
  r: "#9e1612",
  q: "#ff6e58",
  // Blues (Overalls, cavern stone)
  B: "#366ed8",
  b: "#1d428e",
  c: "#72acff",
  // Skin & Warm tones
  S: "#ffd2a2",
  s: "#d68c58",
  // Hair, Leather & Earth browns
  H: "#4e2610",
  n: "#462210",
  N: "#7c4622",
  M: "#9e5e2e",
  m: "#d89448",
  // Whites, Ivories & Golds
  W: "#fffaf0",
  w: "#d8ceba",
  Y: "#ffd838",
  y: "#c88612",
  O: "#ff922e",
  o: "#c45212",
  // Greens (Grass, pipes, turtles, 1UP)
  G: "#36b848",
  g: "#1a7628",
  Z: "#86ea58",
  // Ice, Water, Coral & Moonlit Night
  I: "#e6f7ff",
  i: "#92cef2",
  T: "#46b0ea",
  t: "#2066a8",
  U: "#2a3e74",
  u: "#172246",
  P: "#f878a8",
  p: "#b63668",
  V: "#54ba92",
  v: "#266e58",
};

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

function paint(str, pal = PAL) {
  const rows = str
    .trim()
    .split("\n")
    .map((l) => l.trim());
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const { c, ctx } = makeCanvas(w, h);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const col = pal[row[x]];
      if (!col) continue;
      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function recolor(src, map) {
  const { c, ctx } = makeCanvas(src.width, src.height);
  ctx.drawImage(src, 0, 0);
  const img = ctx.getImageData(0, 0, src.width, src.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 8) continue;
    const key = `${d[i]},${d[i + 1]},${d[i + 2]}`;
    const next = map[key];
    if (!next) continue;
    d[i] = next[0];
    d[i + 1] = next[1];
    d[i + 2] = next[2];
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function flipH(src) {
  const { c, ctx } = makeCanvas(src.width, src.height);
  ctx.translate(src.width, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(src, 0, 0);
  return c;
}

function makeColorMap(pairs) {
  const out = {};
  for (const [fromHex, toHex] of pairs) {
    out[`${hexRgb(fromHex)}`] = hexRgb(toHex);
  }
  return out;
}

function trimBottom(c) {
  const ctx = c.getContext("2d");
  const { width, height } = c;
  const img = ctx.getImageData(0, 0, width, height).data;
  let bottom = height - 1;
  while (bottom > 0) {
    let found = false;
    for (let x = 0; x < width; x++) {
      if (img[(bottom * width + x) * 4 + 3] > 0) {
        found = true;
        break;
      }
    }
    if (found) break;
    bottom--;
  }
  const newH = bottom + 1;
  if (newH === height) return c;
  const { c: out, ctx: octx } = makeCanvas(width, newH);
  octx.drawImage(c, 0, 0, width, newH, 0, 0, width, newH);
  return out;
}

// Fire 阿砖: Crisp dark K outline keeps ivory-white cap & tunic razor-sharp against bright skies/clouds!
const FIRE_MAP = makeColorMap([
  [PAL.R, PAL.W],
  [PAL.q, PAL.Y],
  [PAL.r, PAL.w],
  [PAL.B, PAL.R],
  [PAL.c, PAL.q],
  [PAL.b, PAL.r],
]);

const STAR_MAPS = [
  makeColorMap([
    [PAL.R, PAL.Y],
    [PAL.q, PAL.W],
    [PAL.r, PAL.y],
    [PAL.B, PAL.O],
    [PAL.c, PAL.Y],
    [PAL.b, PAL.r],
  ]),
  makeColorMap([
    [PAL.R, PAL.T],
    [PAL.q, PAL.I],
    [PAL.r, PAL.t],
    [PAL.B, PAL.Z],
    [PAL.c, PAL.W],
    [PAL.b, PAL.g],
  ]),
  makeColorMap([
    [PAL.R, PAL.P],
    [PAL.q, PAL.W],
    [PAL.r, PAL.p],
    [PAL.B, PAL.Y],
    [PAL.c, PAL.W],
    [PAL.b, PAL.o],
  ]),
];

// ================= PROTAGONIST: 阿砖 (Small 16x16, outlined & shaded) =================
const HERO_S = {
  idle: `
....KKKKKK......
...KRqqWRRK.....
..KrRRRRRRRRKK..
..KHHHSSSSKKKK..
.KHSHSSKSSKSK...
.KHSHSSSSSSssK..
..KHHSSssssSK...
..KRKBBBBBBKRK..
.KRRBYBccBYBRRK.
.KWWKBBBBBBKWWK.
..KKKBBbbBBKKK..
...KBbBKKBbBK...
..KNNNK..KNNNK..
..KnnnK..KnnnK..
..KKKKK..KKKKK..
................
`,
  walk0: `
....KKKKKK......
...KRqqWRRK.....
..KrRRRRRRRRKK..
..KHHHSSSSKKKK..
.KHSHSSKSSKSK...
.KHSHSSSSSSssK..
..KHHSSssssSK...
...KKBBBBBBKK...
..KRBYBccBYBRK..
..KWWBBBBBBWWK..
...KKBBbbBBKK...
...KBBBKBBBK....
...KNNNKNNNK....
...KnnnKKnnnK...
...KKKK..KKKK...
................
`,
  walk1: `
................
....KKKKKK......
...KRqqWRRK.....
..KrRRRRRRRRKK..
..KHHHSSSSKKKK..
.KHSHSSKSSKSK...
.KHSHSSSSSSssK..
..KHHSSssssSK...
.KWRRBYBBYBRRWK.
.KK.KBBBBBBK.KK.
...KBBBKKBBBK...
..KNNNK..KNNNK..
..KnnnK..KnnnK..
..KKKK....KKKK..
................
................
`,
  walk2: `
....KKKKKK......
...KRqqWRRK.....
..KrRRRRRRRRKK..
..KHHHSSSSKKKK..
.KHSHSSKSSKSK...
.KHSHSSSSSSssK..
..KHHSSssssSK...
..KRRBBBBBBKK...
.KWWBYBccBYBRK..
..KKKBBBBBBWWK..
...KBBBKKBBBK...
..KNNNK..KNNK...
..KnnnK..KnnnK..
..KKKK....KKKK..
................
................
`,
  run0: `
.....KKKKKK.....
....KRqqWRRK....
...KrRRRRRRRRKK.
...KHHHSSSSKKKK.
..KHSHSSKSSKSK..
..KHSHSSSSSSssK.
...KHHSSssssSK..
.KWRRBBBBBBKRWK.
..KKRBYBBYBRKK..
....KBBBBBBK....
...KBBBKKBBBK...
..KNNNK..KNNNK..
..KnnnK...KnnnK.
..KKKK.....KKKK.
................
................
`,
  run1: `
................
.....KKKKKK.....
....KRqqWRRK....
...KrRRRRRRRRKK.
...KHHHSSSSKKKK.
..KHSHSSKSSKSK..
..KHSHSSSSSSssK.
...KHHSSssssSK..
..KRRBYBBYBRRWK.
..KWWBBBBBBKKK..
...KKBBBBBBKK...
...KNNNKKNNNK...
...KnnnKKnnnK...
...KKKK..KKKK...
................
................
`,
  run2: `
.....KKKKKK.....
....KRqqWRRK....
...KrRRRRRRRRKK.
...KHHHSSSSKKKK.
..KHSHSSKSSKSK..
..KHSHSSSSSSssK.
...KHHSSssssSK..
.KWRKBBBBBBKRRK.
..KKRBYBBYBRWWK.
....KBBBBBBKKK..
..KBBBKKKKBBBK..
.KNNNK....KNNNK.
.KnnnK....KnnnK.
.KKKK......KKKK.
................
................
`,
  jump: `
....KKKKKK..KK..
...KRqqWRRKKWWK.
..KrRRRRRRRRRRK.
..KHHHSSSHKKKK..
.KHSHSSKSSKSK...
.KHSHSSSSSSssK..
..KHHSSssssSK...
.KWRRBBBBBBKK...
.KK.KBYBBYBRK...
....KBBBBBBK....
...KBBBKKBBBK...
..KNNNK..KNNNK..
..KnnnK...KnnnK.
..KKKK.....KKKK.
................
................
`,
  fall: `
....KKKKKK......
...KRqqWRRK.....
..KrRRRRRRRRKK..
..KHHHSSSSKKKK..
.KHSHSSKSSKSK...
.KHSHSSSSSSssK..
.KWWHSSssssSWWK.
.KRRRBBBBBBRRRK.
..KKKBYBBYBKKK..
....KBBBBBBK....
...KBBBKKBBBK...
..KNNK....KNNK..
..KnnnK..KnnnK..
..KKKK....KKKK..
................
................
`,
  skid: `
.....KKKKKK.....
....KRqqWRRK....
...KrRRRRRRRRK..
...KHHHSSSHKKK..
..KHSHSSKSSKSK..
..KHSHSSSSSSssK.
...KHHSSssssSK..
..KRRBBBBBBKK...
.KWWKBYBBYBRWK..
..KKKBBBBBBKK...
..KBBBBKKBBBK...
.KNNNK....KNNNK.
.KnnnK....KnnnK.
.KKKK......KKKK.
................
................
`,
  climb: `
....KKKKKK......
...KRqqWRRK.....
..KrRRRRRRRRKK..
..KHHHSSSSKKKK..
.KHSHSSKSSKSK...
.KHSHSSSSSSssK..
..KHHSSssssSK...
..KRRBBBBBBWWK..
..KKKBYBBYBRRK..
....KBBBBBBWWK..
...KBBBKKBBBK...
...KNNK..KNNNK..
...KnnK...KnnnK.
...KKKK...KKKK..
................
................
`,
  swim0: `
....KKKKKK......
...KRqqWRRK.....
..KrRRRRRRRRKK..
..KHHHSSSSKKKK..
.KHSHSSKSSKSK...
.KHSHSSSSSSssK..
..KHHSSssssSK...
.KWWKBBBBBBKWWK.
..KKRBYBBYBRKK..
...KBBBBBBBBK...
..KBBBKKKKBBBK..
..KnnnK..KnnnK..
..KKKK....KKKK..
................
................
................
`,
  swim1: `
....KKKKKK......
...KRqqWRRK.....
..KrRRRRRRRRKK..
..KHHHSSSSKKKK..
.KHSHSSKSSKSK...
.KHSHSSSSSSssK..
..KHHSSssssSK...
..KRRBBBBBBRRK..
.KWWKBYBBYBKWWK.
..KKKBBBBBBKKK..
....KBBKKBBK....
...KNNNKKNNNK...
...KKKK..KKKK...
................
................
................
`,
  hurt: `
....KKKKKK......
...KRqqWRRK.....
..KrRRRRRRRRKK..
..KHHHSSSSKKKK..
.KHSHSWKSSWKSK..
.KHSHSKWSSKWSK..
..KHHSSssssSK...
.KWWRBBBBBBRWWK.
..KKKBYBBYBKKK..
....KBBBBBBK....
...KBBKKKKBBK...
..KNNNK..KNNNK..
..KKKK....KKKK..
................
................
................
`,
  victory: `
....KKKKKK..KK..
...KRqqWRRKKWWK.
..KrRRRRRRRRRRK.
..KHHHSSSSKRRK..
.KHSHSSKSSKSKK..
.KHSHSSSSSSssK..
..KHHSSssssSK...
..KRKBBBBBBKK...
.KWWBYBccBYBK...
..KKKBBBBBBK....
...KBBBKKBBBK...
..KNNNK..KNNNK..
..KnnnK..KnnnK..
..KKKKK..KKKKK..
................
................
`,
  die: `
....KKKKKK......
...KRqqWRRK.....
..KrRRRRRRRRKK..
..KSSKWKKWKSSK..
.KSSSSKSSKSSSSK.
..KSSKWKKWKSSK..
.KWWRBBBBBBRWWK.
..KKKBYBBYBKKK..
....KBBBBBBK....
...KBBKKKKBBK...
..KNNNK..KNNNK..
..KnnnK..KnnnK..
..KKKK....KKKK..
................
................
................
`,
};

// ================= PROTAGONIST: 阿砖 (Big 16x28, consistent 26-27px stature & crisp visor) =================
const HERO_B = {
  idle: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSSSssK
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
...KKHSSSSSSK...
..KRRKBBBBBBKK..
.KRRRBYBccBYBRK.
.KRRRBBBBBBBBRK.
.KRRKBBBBBBBBKRK
.KWWKBBcBBcBBKWK
.KwwKBBBBBBBBKwK
..KKKBBbBBbBBKK.
...KBBBBKKBBBBK.
...KBcBK..KBcBK.
...KBBBK..KBBBK.
...KBbBK..KBbBK.
..KmmmmK..KmmmmK
..KNNNNK..KNNNNK
.KNNNNNK..KNNNNN
.KnnnnnK..Knnnnn
.KKKKKKK..KKKKKK
................
`,
  walk0: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSSSssK
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
...KKHSSSSSSK...
...KRKBBBBBBKK..
..KRRBYBccBYBRK.
..KRRBBBBBBBBRRK
..KWWBBBBBBBBWWK
..KwwBBcBBcBBwwK
...KKBBBBBBBBKK.
...KBBBBKKBBBBK.
...KBcBK..KBBBK.
...KBBBK..KBbBK.
...KBbBK..KmmmK.
..KmmmmK..KNNNNK
..KNNNNK..KNNNNK
..KNNNNK..KnnnnK
..KnnnnK..KKKKKK
..KKKKKK........
................
................
`,
  walk1: `
................
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSSSssK
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
...KKHSSSSSSK...
.KWRRKBBBBBBKRRK
.KwwRBYBccBYBRWK
..KKKBBBBBBBBKKK
....KBBcBBcBBK..
...KBBBBKKBBBBK.
..KBBBBK..KBBBBK
..KBcBK....KBcBK
..KBBBK....KBBBK
..KBbBK....KBbBK
..KmmmK....KmmmK
.KNNNNK....KNNNN
.KNNNNNK..KNNNNN
.KnnnnnK..Knnnnn
.KKKKKKK..KKKKKK
................
................
`,
  walk2: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSSSssK
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
...KKHSSSSSSK...
..KRRKBBBBBBKK..
.KRRRBYBccBYBRK.
.KWWKBBBBBBBBRRK
.KwwKBBBBBBBBWWK
..KKKBBcBBcBBKK.
....KBBBBBBBBK..
...KBBBBKKBBBBK.
...KBcBK..KBBBK.
..KBBBK....KBbBK
..KBbBK....KmmmK
..KmmmK...KNNNNK
.KNNNNK...KNNNNK
.KNNNNK...KnnnnK
.KnnnnK...KKKKKK
.KKKKKK.........
................
................
`,
  run0: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSSSssK
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
...KKHSSSSSSK...
KWRRRKBBBBBBKRWK
KwwKKRBYBBYBRwwK
.KKKKBBBBBBBBKK.
....KBBcBBcBBK..
...KBBBBBBBBBBK.
..KBBBBKKKKBBBBK
..KBcBK....KBcBK
..KBBBK....KBBBK
..KBbBK....KmmmK
.KmmmmK...KNNNNK
.KNNNNK...KNNNNK
.KNNNNK...KnnnnK
.KnnnnK...KKKKKK
.KKKKKK.........
................
................
................
`,
  run1: `
................
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSSSssK
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
...KKHSSSSSSK...
..KRRKBBBBBBKRK.
.KRRRBYBccBYBRWK
.KWWKBBBBBBBBwwK
..KKKBBcBBcBBKK.
....KBBBBBBBBK..
...KBBBBKKBBBBK.
...KBcBK..KBBBK.
...KBBBK..KBbBK.
...KBbBK..KmmmK.
..KmmmmK..KNNNNK
..KNNNNK..KNNNNK
..KnnnnK..KnnnnK
..KKKKKK..KKKKKK
................
................
................
`,
  run2: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSSSssK
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
...KKHSSSSSSK...
KWRRKBBBBBBKRRK.
KwwKRBYBBYBRWWK.
.KKKBBBBBBBBwwK.
...KBBBcBBcBBKK.
..KBBBBBBBBBBBK.
.KBBBBKKKKKBBBBK
.KBcBK.....KBcBK
.KBBBK.....KBBBK
.KmmmK.....KBbBK
KNNNNK.....KmmmK
KNNNNK....KNNNNK
KnnnnK....KnnnnK
KKKKKK....KKKKKK
................
................
................
................
`,
  jump: `
....KKKKKKKK.KK.
...KRqqWWqRRKWWK
..KrRRqWWRRRKwwK
..KrRRRRRRRRRRRK
..KHHHHSSSSKRRRK
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSSSssK
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
...KKHSSSSSSK...
.KWRRRBBBBBBKK..
.KwwKRBYBBYBRK..
..KKKBBBBBBBBK..
....KBBcBBcBBK..
...KBBBBBBBBBBK.
..KBBBBKKKKBBBBK
..KBcBK....KBcBK
..KBBBK....KBBBK
..KBbBK....KmmmK
.KmmmmK...KNNNNK
.KNNNNK...KNNNNK
.KnnnnK...KnnnnK
.KKKKKK...KKKKKK
................
................
................
................
`,
  fall: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSSSssK
KWWHSHSSSSSSsWWK
KwwKHHSSSsssKwwK
.KRRKKHSSSSKRRK.
..KRRRBBBBBBRRK.
...KKRBYBBYBRKK.
....KBBBBBBBBK..
...KBBBcBBcBBBK.
...KBBBBKKBBBBK.
..KBBBBK..KBBBBK
..KBcBK....KBcBK
..KBBBK....KBBBK
..KmmmK....KmmmK
.KNNNNK....KNNNK
.KNNNNK....KNNNK
.KnnnnK....KnnnK
.KKKKKK....KKKKK
................
................
................
................
`,
  skid: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRK.
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSSSssK
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
...KKHSSSSSSK...
..KRRRBBBBBBKK..
.KWWKRBYBBYBRWK.
.KwwKBBBBBBBBwwK
..KKKBBcBBcBBKK.
...KBBBBBBBBBK..
..KBBBBKKKKBBBK.
..KBcBK....KBcBK
.KBBBBK....KBBBK
.KmmmmK....KmmmK
KNNNNNK....KNNNK
KNNNNNK....KNNNK
KnnnnnK....KnnnK
KKKKKKK....KKKKK
................
................
................
................
`,
  throw: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSSSssK
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
...KKHSSSSSSK...
..KRRKBBBBBBKK..
.KRRRBYBccBYBRKK
.KWWKBBBBBBBBRWK
.KwwKBBBBBBBBwwK
..KKKBBcBBcBBKK.
....KBBBBBBBBK..
...KBBBBKKBBBBK.
...KBcBK..KBcBK.
...KBBBK..KBBBK.
...KBbBK..KBbBK.
..KmmmmK..KmmmmK
..KNNNNK..KNNNNK
.KNNNNNK..KNNNNN
.KnnnnnK..Knnnnn
.KKKKKKK..KKKKKK
................
................
`,
  duck: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
.KRRRBYBccBYBRK.
.KWWKBBBBBBBBWWK
..KKKBBbBBbBBKK.
...KBBBBBBBBBBK.
..KmmmmKKKKmmmmK
.KNNNNNK..KNNNNN
.KnnnnnK..Knnnnn
.KKKKKKK..KKKKKK
`,
  climb: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSSSssK
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
...KKHSSSSSSK...
..KRRKBBBBBBWWK.
..KRRBYBccBYBRK.
..KKKBBBBBBBBWWK
....KBBcBBcBBKK.
...KBBBBKKBBBBK.
...KBcBK..KBcBK.
...KBBBK..KBBBK.
...KmmmK..KmmmK.
..KNNNNK..KNNNNK
..KNNNNK..KNNNNK
..KnnnnK..KnnnnK
..KKKKKK..KKKKKK
................
................
................
................
................
`,
  swim0: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
KWWRRKBBBBBBKWWK
KwwRRRBYBBYBRwwK
.KKKKBBBBBBBBKK.
...KBBBBKKBBBBK.
..KBBBBK..KBBBBK
..KBBBK....KBBBK
..KNNNK....KNNNK
..KnnnK....KnnnK
..KKKKK....KKKKK
................
................
................
................
................
................
................
................
................
................
`,
  swim1: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
..KRRRBBBBBBRRK.
.KWWKRBYBBYBRWWK
..KKKBBBBBBBBKK.
....KBBBBBBBBK..
....KBBBKKBBBK..
....KNNNKKNNNK..
....KnnnKKnnnK..
....KKKK..KKKK..
................
................
................
................
................
................
................
................
................
................
`,
  hurt: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KHHHHSSSSKKKK.
.KHSHSWWKSSWWKSK
.KHSHSKWKSSKWKSK
.KHSHSSSSSSSSssK
..KHHSSSssssSK..
KWWRRRBBBBBBRWWK
.KKKKRBYBBYBRKK.
....KBBBBBBBBK..
...KBBBBKKBBBBK.
..KBBBBK..KBBBBK
..KBBBK....KBBBK
.KNNNNK....KNNNK
.KnnnnK....KnnnK
.KKKKKK....KKKKK
................
................
................
................
................
................
................
................
................
`,
  victory: `
....KKKKKKKK.KK.
...KRqqWWqRRKWWK
..KrRRqWWRRRKwwK
..KrRRRRRRRRRRRK
..KHHHHSSSSKRRRK
.KHSHSSWKSSWKSK.
.KHSHSSKKSSKKSK.
.KHSHSSSSSSSSssK
.KHSHSSSSSSsssK.
..KHHSSSssssSK..
...KKHSSSSSSK...
..KRRKBBBBBBKK..
.KRRRBYBccBYBK..
.KWWKBBBBBBBBK..
.KwwKBBcBBcBBK..
..KKKBBBBBBBBK..
...KBBBBKKBBBBK.
...KBcBK..KBcBK.
...KBBBK..KBBBK.
...KBbBK..KBbBK.
..KmmmmK..KmmmmK
..KNNNNK..KNNNNK
.KNNNNNK..KNNNNN
.KnnnnnK..Knnnnn
.KKKKKKK..KKKKKK
................
................
................
`,
  die: `
....KKKKKKKK....
...KRqqWWqRRKK..
..KrRRqWWRRRRRK.
..KrRRRRRRRRRRKK
..KSSKWKSSKWKSSK
.KSSSSKKSSKKSSSK
..KSSKWKSSKWKSSK
.KSSSSssssssSSSK
KWWRRRBBBBBBRWWK
.KKKKRBYBBYBRKK.
....KBBBBBBBBK..
...KBBBBKKBBBBK.
..KBBBBK..KBBBBK
..KBBBK....KBBBK
.KNNNNK....KNNNK
.KnnnnK....KnnnK
.KKKKKK....KKKKK
................
................
................
................
................
................
................
................
................
................
`,
};

// ================= ENEMIES (Crisp 16-bit shading & silhouettes) =================
const WALKER = {
  a: `
.....KKKKKK.....
....KNmmmmNK....
...KNmmMMmmNK...
..KNMWKMMKWMNK..
.KNMMWKMMKWMMNK.
.KNMMKKMMKKMMNK.
.KNNMMMMMMMMNNK.
..KNNnWWWWnNNK..
...KKKKKKKKKK...
....KSSSSSSK....
..KKKSSssSSKKK..
.KnnnK....KnnnK.
.KKKKK....KKKKK.
`,
  b: `
.....KKKKKK.....
....KNmmmmNK....
...KNmmMMmmNK...
..KNMWKMMKWMNK..
.KNMMWKMMKWMMNK.
.KNMMKKMMKKMMNK.
.KNNMMMMMMMMNNK.
..KNNnWWWWnNNK..
...KKKKKKKKKK...
....KSSSSSSK....
...KKSSssSSKK...
..KnnnK..KnnnK..
..KKKKK..KKKKK..
`,
  c: `
................
.....KKKKKK.....
....KNmmmmNK....
...KNmmMMmmNK...
..KNMWKMMKWMNK..
.KNMMWKMMKWMMNK.
.KNMMKKMMKKMMNK.
.KNNMMMMMMMMNNK.
..KNNnWWWWnNNK..
...KKKKKKKKKK...
....KSSssSSK....
...KnnnKKnnnK...
...KKKKKKKKKK...
`,
  squish: `
................
................
................
................
...KKKKKKKKKK...
..KNmmMMMMmmNK..
.KNMWKMMMMKWMNK.
.KNNnWWWWWWnNNK.
..KKKKKKKKKKKK..
`,
};

const TURTLE = {
  a: `
.......KKKKK....
......KSSSSSK...
.....KSWKSSSSK..
.....KSKKSSssK..
......KSSsssK...
...KKKKGGGGKKKK.
..KWWWWGZZGGGGK.
.KWwKGGGGZGGgGGK
.KWwKGgGGGGGGgGK
..KWKGGGZZGGGGK.
..KKKggGGGGggKK.
...KKKKKKKKKKK..
..KNNNK...KNNNK.
..KnnnK...KnnnK.
..KKKKK...KKKKK.
`,
  b: `
.......KKKKK....
......KSSSSSK...
.....KSWKSSSSK..
.....KSKKSSssK..
......KSSsssK...
...KKKKGGGGKKKK.
..KWWWWGZZGGGGK.
.KWwKGGGGZGGgGGK
.KWwKGgGGGGGGgGK
..KWKGGGZZGGGGK.
..KKKggGGGGggKK.
...KKKKKKKKKKK..
...KNNNKKKNNNK..
...KnnnK.KnnnK..
...KKKKK.KKKKK..
`,
  shell: `
....KKKKKKKK....
...KGGZZZZGGK...
..KGZGGggGGZGK..
.KGGGGGGGGGGGGK.
.KGggGGZZGGggGK.
.KWWWWGGGGWWWWK.
..KwwwwwwwwwwK..
...KKKKKKKKKK...
`,
  shellSpin: `
....KKKKKKKK....
...KZZWWWWZZK...
..KGGGGggGGGGK..
.KWWWWZZZZWWWWK.
.KGggGGGGGGggGK.
.KWWWWWWWWWWWWK.
..KwwwwwwwwwwK..
...KKKKKKKKKK...
`,
};

const SPINY = {
  a: `
...K...KK...K...
..KWK.KWWK.KWK..
..KwwKKWWKKwwK..
..KRRRRRRRRRRK..
.KRRqqRRRRqqRRK.
.KRROKRRRRKORRK.
.KRRWKRRRRKWRRK.
.KRRRRRRRRRRRRK.
..KrrrRRRRrrrK..
...KKKKKKKKKK...
..KNNNK..KNNNK..
..KKKKK..KKKKK..
`,
  b: `
....K..KK..K....
...KWKKWWKKWK...
..KwwKKWWKKwwK..
..KRRRRRRRRRRK..
.KRRqqRRRRqqRRK.
.KRROKRRRRKORRK.
.KRRWKRRRRKWRRK.
.KRRRRRRRRRRRRK.
..KrrrRRRRrrrK..
...KKKKKKKKKK...
...KNNNKKNNNK...
...KKKKKKKKKK...
`,
};

const FLYER = {
  a: `
.KKK........KKK.
KWWWK......KWWWK
KWWwWK....KWwWWK
.KWWwKKKKKKwWWK.
..KWKNmmmmNKWK..
...KNmMMMMmNK...
..KNMWKMMKWMNK..
..KNMMKMMKMMNK..
..KNNMMMMMMNNK..
...KKKKKKKKKK...
...KnnK..KnnK...
...KKKK..KKKK...
`,
  b: `
................
................
................
..KKK.KKKK.KKK..
.KWWWKNmmNKWWWK.
KWWwWMMMMMMWwWWK
.KWWMWKMMKWMWWK.
..KKMMKMMKMMKK..
..KNNMMMMMMNNK..
...KKKKKKKKKK...
..KnnK....KnnK..
..KKKK....KKKK..
`,
};

const PIRANHA = {
  a: `
....KKKKKKKK....
...KRRRRRRRRK...
..KRWWRRRRWWRK..
.KRRWWRRRRWWRRK.
.KRKKKKKKKKKKRK.
.KRKWKWKKWKWKRK.
..KRRRRWWWRRRK..
...KrrRRRRrrK...
....KKKKKKKK....
......KGGK......
...KKKGGGGKKK...
..KGZZGgGGZZGK..
...KgggGGgggK...
....KKKGGKKK....
......KGgK......
...KKKGGGGKKK...
..KGZZGgGGZZGK..
...KgggGGgggK...
....KKKGGKKK....
......KGgK......
.....KGGGGK.....
.....KKKKKK.....
`,
  b: `
...KKK....KKK...
..KRRRKKKKRRRK..
.KRWWWRRRRWWWRK.
.KRWWKWKKWKWWKR.
.KRRWKWKKWKWRRK.
..KRRRWWWWRRRK..
...KrrRRRRrrK...
....KKKKKKKK....
......KGGK......
......KGgK......
...KKKGGGGKKK...
..KGZZGgGGZZGK..
...KgggGGgggK...
....KKKGGKKK....
......KGgK......
...KKKGGGGKKK...
..KGZZGgGGZZGK..
...KgggGGgggK...
....KKKGGKKK....
......KGgK......
.....KGGGGK.....
.....KKKKKK.....
`,
};

const FISH = {
  a: `
......KKKKK.....
....KKPPPPPK....
..KKTTTTTTTPKK..
.KTTIITTWKKTTPK.
KTTIIITTKKTTTPPK
KTTTiiTTTTTTKPPK
.KttTTTTTTTTKPK.
..KKtttTTTttKK..
....KKOOOOOK....
......KKKKK.....
`,
  b: `
......KKKKK.....
....KKPPPPPK....
..KKTTTTTTTPK...
.KTTIITTWKKTTKK.
KTTIIITTKKTTTTPK
KTTTiiTTTTTTTPPK
.KttTTTTTTTTKPK.
..KKtttTTTttKK..
...KKKOOOOOK....
.....KKKKKK.....
`,
};

const LAVA_BUBBLE = {
  a: `
......KKKK......
.....KRRRRK.....
....KRROORRK....
...KROOYYOORK...
..KROYWWWWYORK..
..KROYWKWKWYOK..
..KROYWWWWYORK..
..KRROYYYYORRK..
...KRROOOORRK...
....KrrrrrrK....
.....KKKKKK.....
`,
  b: `
.......KK.......
.....KKRRKK.....
....KRROORRK....
...KROYYYYORK...
..KROYWWWWYORK..
..KROYWKWKWYOK..
..KRROYYYYORRK..
...KRROOOORRK...
....KRRRRRRK....
.....KrrrrK.....
......KKKK......
`,
};

const CANNON = `
.KKKKKKKKKKKKKK.
KdAAAAAAAAAAAAdK
KADDDDDDDDDDDDAK
KdDWWWWDDDDDDDdK
KdDWKKKDDDDDDDdK
KdKKKKKKDDDDDYdK
KdKKKKKKDDDDYyDK
KdKKKKKKDDDDDYdK
KdDWKKKDDDDDDDdK
KdDDDDDDDDDDDDdK
KddddddddddddddK
KKKKKKKKKKKKKKKK
KXXdAAAAAAAAddXK
KXXdDDDDDDDDddXK
KXXdddddddddddXK
KKKKKKKKKKKKKKKK
`;

const CANNONBALL = `
....KKKKKKKK....
..KKdAAAAAAdKK..
.KdAAWWWWDDddK..
.KdAWWDDDDDDddK.
.KdDDDDKKDDDDdK.
.KdDDDWKKDDDDdK.
.KdDDDDDDDDDDdK.
.KddDDDDDDDDddK.
..KKddddddddKK..
....KKKKKKKK....
`;

// ================= BOSS: 焰甲卫士 / 焰甲领主 (24x24) =================
const BOSS = {
  a: `
.....KKKK......KKKK.....
....KWWWWK....KWWWWK....
...KWwRRRRKKKKRRRRwWK...
...KKRRqqRRRRRRqqRRKK...
..KRRRROOORRRROOORRRRK..
.KRRRROYWKRRRRKWYORRRRK.
.KRRRRROOORRRROOORRRRRK.
..KRRRRKWWWWWWWWKRRRRK..
.KKKdddKRRRRRRRRKdddKKK.
KdAAWddKRqqYYqqRKddWAAdK
KdDDDDdKRRYYYYRRKdDDDDdK
KdDDDDdKrrYYYYrrKdDDDDdK
.KddddKKYYYYYYYYKKddddK.
..KKKKKYYWWWWWWYYKKKKK..
..KRRRRKYYYYYYYYKRRRRK..
..KrrrrKyyyyyyyyKrrrrK..
...KKKKKYYYYYYYYKKKKK...
...KRRRRKKKKKKKKRRRRK...
..KrrrrK........KrrrrK..
..KWwWWK........KWWwWK..
..KKKKKK........KKKKKK..
`,
  b: `
.....KKKK......KKKK.....
....KWWWWK....KWWWWK....
...KWwRRRRKKKKRRRRwWK...
...KKRRqqRRRRRRqqRRKK...
..KRRRROOORRRROOORRRRK..
.KRRRROYWKRRRRKWYORRRRK.
.KRRRRROOORRRROOORRRRRK.
..KRRRRKWWWWWWWWKRRRRK..
.KKKdddKRRRRRRRRKdddKKK.
KdAAWddKRqqYYqqRKddWAAdK
KdDDDDdKRRYYYYRRKdDDDDdK
KdDDDDdKrrYYYYrrKdDDDDdK
.KddddKKYYYYYYYYKKddddK.
..KKKKKYYWWWWWWYYKKKKK..
..KRRRRKYYYYYYYYKRRRRK..
..KrrrrKyyyyyyyyKrrrrK..
...KKKKKYYYYYYYYKKKKK...
....KRRRRKKKKKKRRRRK....
....KrrrrK....KrrrrK....
....KWwWWK....KWWwWK....
....KKKKKK....KKKKKK....
`,
  roar: `
.....KKKK......KKKK.....
....KWWWWK....KWWWWK....
...KWwRRRRKKKKRRRRwWK...
...KKRRqqRRRRRRqqRRKK...
..KRRROOOORRRROOOORRRK..
.KRRROYYWKRRRRKWYYORRRK.
.KRRRROOOORRRROOOORRRRK.
..KRRRRKWKWWWWKWKRRRRK..
.KKKdddKYYYYYYYYKdddKKK.
KdAAWddKOOWWWWOOddWAAdK.
KdDDDDdKRRRRRRRRKdDDDDdK
KdDDDDdKrrKWKWrrKdDDDDdK
.KddddKKYYYYYYYYKKddddK.
..KKKKKYYWWWWWWYYKKKKK..
..KRRRRKYYYYYYYYKRRRRK..
..KrrrrKyyyyyyyyKrrrrK..
...KKKKKYYYYYYYYKKKKK...
...KRRRRKKKKKKKKRRRRK...
..KrrrrK........KrrrrK..
..KWwWWK........KWWwWK..
..KKKKKK........KKKKKK..
`,
};

// ================= ITEMS & INTERACTABLES =================
const MUSHROOM = `
....KKKKKKKK....
..KKRRRRRRRRKK..
.KRRWWWRRRRWWWK.
KRWWWWWRRRWWWWWK
KRWWWWWWRRRWWWRK
KRqqWWWRRRRRRRRK
KRRRRRRRRRRRRRRK
.KrrrRRRRRRrrrK.
..KKKKKKKKKKKK..
...KSSSSSSSSK...
...KSSKSSKSSK...
...KSSKSSKSSK...
...KSSssssSSK...
....KKKKKKKK....
`;

const ONEUP = `
....KKKKKKKK....
..KKGGGGGGGGKK..
.KGGWWWGGGGWWWK.
KGWWWWWGGGWWWWWK
KGWWWWWWGGGWWWGK
KGZZWWWGGGGGGGGK
KGGGGGGGGGGGGGGK
.KgggGGGGGGgggK.
..KKKKKKKKKKKK..
...KSSSSSSSSK...
...KSSKSSKSSK...
...KSSKSSKSSK...
...KSSssssSSK...
....KKKKKKKK....
`;

const FLOWER = {
  a: `
....KKKKKKKK....
..KKOOOOOOOOOK..
.KOOYYYYYYYYYOK.
.KOYWWWWWWWWWYOK
.KOYWWKWWKWWWYOK
.KOOYYYYYYYYYOK.
..KKOOOOOOOOOK..
....KKKKKKKK....
......KGGK......
...KKKGGGGKKK...
..KGZZGgGGZZGK..
...KgggGGgggK...
....KKKKKKKK....
`,
  b: `
....KKKKKKKK....
..KKRRRRRRRRRK..
.KRROOOOOOOOORK.
.KROYYYYYYYYYORK
.KROYWKWWKWYYORK
.KRROOOOOOOOORK.
..KKRRRRRRRRRK..
....KKKKKKKK....
......KGGK......
...KKKGGGGKKK...
..KGZZGgGGZZGK..
...KgggGGgggK...
....KKKKKKKK....
`,
};

const STAR = {
  a: `
......KKKK......
.....KYYYYK.....
.....KYWWYK.....
.KKKKYYYYYYKKKK.
KYYYYWWYYYYYYYYK
.KYYYKYKKYKYYYK.
..KYYKYKKYKYYK..
...KYYYYYYYYK...
..KYYYYyyYYYYK..
.KYYYKK..KKYYYK.
.KKKK......KKKK.
`,
  b: `
......KKKK......
.....KWWWWK.....
.....KWWWWK.....
.KKKKWWYYWWKKKK.
KWWYYYYYYYYYYWWK
.KYYYKYKKYKYYYK.
..KYYWWWWWWYYK..
...KYYYYYYYYK...
..KYYYYOOOOYYK..
.KYYYKK..KKYYYK.
.KKKK......KKKK.
`,
};

// Properly centered 10x12 world coin (matches e.w = 10, e.h = 12!)
const COIN = {
  a: `
..KKKKKK..
.KYYYYYYK.
KYYWWWWYYK
KYWWyyYYYK
KYWyyyyYYK
KYWyyyyYYK
KYWyyyyYYK
KYWyyyyYYK
KYYyyyyYYK
KYYYyyYYYK
.KyyyyyyK.
..KKKKKK..
`,
  b: `
...KKKK...
..KYYYYK..
.KYYWWYYK.
.KYWyyYYK.
.KYWyyYYK.
.KYWyyYYK.
.KYWyyYYK.
.KYWyyYYK.
.KYYyyYYK.
.KYYyyYYK.
..KyyyyK..
...KKKK...
`,
  c: `
....KK....
...KYYK...
...KWWK...
...KYyK...
...KYyK...
...KYyK...
...KYyK...
...KYyK...
...KYyK...
...KyyK...
...KyyK...
....KK....
`,
};

// Native 8x8 HUD Coin (zero scaling blur/squishing!)
const HUD_COIN = {
  a: `
..KKKK..
.KYYYYK.
KYWWyyYK
KYWyyyYK
KYWyyyYK
KYyyyyYK
.KyyyyK.
..KKKK..
`,
  b: `
..KKKK..
..KYYK..
.KYWWYK.
.KYyyYK.
.KYyyYK.
.KYyyYK.
..KyyK..
..KKKK..
`,
  c: `
...KK...
..KYYK..
..KWWK..
..KYyK..
..KYyK..
..KYyK..
..KyyK..
...KK...
`,
};

const FIREBALL = {
  a: `
...KKKK...
.KKYYYYKK.
KYYWWWWYYK
KYWWWWWWYK
KYYOOOOYYK
.KKRRRRKK.
...KKKK...
`,
  b: `
...KKKK...
.KKOOOOKK.
KOOYYYYOOK
KOYWWWWYOK
KOOYYYYOOK
.KKRRRRKK.
...KKKK...
`,
};

const AXE = {
  a: `
.....KKKKK....
....KYYYYYK...
..KKYYWWWYYKK.
.KYYWWYYYWWYYK
.KYYWWYYYWWYYK
.KYYYyyyyyYYYK
..KKYYYYYYYKK.
....KKYYYKK...
.....KmmMK....
.....KmMMK....
.....KmMMK....
.....KmMMK....
.....KnnNK....
.....KKKKK....
`,
  b: `
.....KKKKK....
....KWWWWWK...
..KKWWYYYWWKK.
.KWWYYYYYYYWWK
.KWWYYYYYYYWWK
.KYYYOOOOOYYYK
..KKYYYYYYYKK.
....KKYYYKK...
.....KmmMK....
.....KmMMK....
.....KmMMK....
.....KmMMK....
.....KnnNK....
.....KKKKK....
`,
};

const SPRING = {
  idle: `
.KKKKKKKKKKKK.
KWWWWWWWWWWWWK
KRRRRRRRRRRRRK
KqqqqRRRRqqqqK
.KKKKKKKKKKKK.
...KAAAAAAK...
..KADDDDDDAK..
...KAAAAAAK...
..KADDDDDDAK..
...KAAAAAAK...
.KKKKKKKKKKKK.
KdAAAAAAAAAddK
.KKKKKKKKKKKK.
`,
  mid: `
..............
..............
.KKKKKKKKKKKK.
KWWWWWWWWWWWWK
KRRRRRRRRRRRRK
KqqqqRRRRqqqqK
.KKKKKKKKKKKK.
...KAAAAAAK...
..KADDDDDDAK..
...KAAAAAAK...
.KKKKKKKKKKKK.
KdAAAAAAAAAddK
.KKKKKKKKKKKK.
`,
  comp: `
..............
..............
..............
..............
..............
.KKKKKKKKKKKK.
KWWWWWWWWWWWWK
KRRRRRRRRRRRRK
.KKKKKKKKKKKK.
..KADDDDDDAK..
.KKKKKKKKKKKK.
KdAAAAAAAAAddK
.KKKKKKKKKKKK.
`,
};

const CHECKPOINT_OFF = `
..KK..........
.KWWKKKKKKKK..
.KAWddddddddK.
.KADAAAAAAAADK
.KADddddddddK.
.KAWKKKKKKKK..
..KAK.........
..KAK.........
..KAK.........
..KAK.........
..KAK.........
..KAK.........
..KAK.........
..KAK.........
.KdddK........
KKKKKKK.......
`;

const CHECKPOINT_ON = {
  a: `
..KK..........
.KYYKKKKKKKK..
.KYWRRRRRRRRK.
.KAWqqYYYYqqRK
.KADRRRRRRRRK.
.KAWKKKKKKKK..
..KAK.........
..KAK.........
..KAK.........
..KAK.........
..KAK.........
..KAK.........
..KAK.........
..KAK.........
.KdddK........
KKKKKKK.......
`,
  b: `
..KK..........
.KWWKKKKKKKK..
.KYWRRRRRRRRK.
.KAWYYqqqqYYRK
.KADRRRRRRRRK.
.KAWKKKKKKKK..
..KAK.........
..KAK.........
..KAK.........
..KAK.........
..KAK.........
..KAK.........
..KAK.........
..KAK.........
.KdddK........
KKKKKKK.......
`,
};

// ================= TILES (16x16 Seamless & Bevelled) =================
const GRASS = `
KZZZZZZZZZZZZZZK
ZGGGGGGGGGGGGGGZ
GZZGGGGZZGGGGZZG
GGGgGGGGgGGgGGGG
ggKggggKggKggggg
NmmMMmNNMmmMMmNN
mMMMMMnNmMMMMMnN
MMMMMMnNMMMMMMnN
nNNNNnnNnNNNNnnN
NMmmMMNNMmmMMMNN
mMMMMMnNmMMMMMnN
MMMMMMnNMMMMMMnN
NnnNNNnnnNNNNnnN
NmMMMMNNMmmMMmNN
nNNNNNnnnNNNNNnN
nnnnnnnnnnnnnnnn
`;

const SUBSOIL = `
NNNNNNNNNNNNNNNN
NmmMMmNNMmmMMmNN
mMMMMMnNmMMMMMnN
MMMMMMnNMMMMMMnN
nNNNNnnNnNNNNnnN
NMmmMMNNMmmMMMNN
mMMMMMnNmMMMMMnN
MMMMMMnNMMMMMMnN
NnnNNNnnnNNNNnnN
NmmMMmNNMmmMMmNN
mMMMMMnNmMMMMMnN
MMMMMMnNMMMMMMnN
nNNNNnnNnNNNNnnN
NMmmMMNNMmmMMMNN
nNNNNNnnnNNNNNnN
nnnnnnnnnnnnnnnn
`;

const BRICK = `
KmmmmmmnKmmmmmmn
mMMMMMMnKMMMMMMn
mMMmmMMnKMMmmMMn
nNNNNNNnKNNNNNNn
KKKKKKKKKKKKKKKK
mmmnKmmmmmmnKmmm
MMMnKMMMMMMnKMMM
mMMnKMMmmMMnKMMm
NNNnKNNNNNNnKNNN
KKKKKKKKKKKKKKKK
KmmmmmmnKmmmmmmn
mMMMMMMnKMMMMMMn
mMMmmMMnKMMmmMMn
nNNNNNNnKNNNNNNn
KKKKKKKKKKKKKKKK
nnnnnnnnnnnnnnnn
`;

const QBLOCK_A = `
KWWWWWWWWWWWWWyK
WYYYYYYYYYYYYYYy
WYKKYYYYYYYYKKYy
WYWWYYKKKKYYWWYy
WYYYYKWWWWKYYYYy
WYYYKWKYYKWKYYYy
WYYYYYYKKWYYYYYy
WYYYYYKWKYYYYYYy
WYYYYYKYYYYYYYYy
WYYYYYYYYYYYYYYy
WYYYYYKWKYYYYYYy
WYYYYYYKYYYYYYYy
WYKKYYYYYYYYKKYy
WYWWYYYYYYYYWWYy
yOyyyyyyyyyyyyOy
KyyyyyyyyyyyyyyK
`;

const QBLOCK_B = `
KWWWWWWWWWWWWWyK
WYYYWWWWWWWWYYYy
WYKKYYYYYYYYKKYy
WYWWYYKKKKYYWWYy
WYYYYKWWWWKYYYYy
WYYYKWKYYKWKYYYy
WYYYYYYKKWYYYYYy
WYYYYYKWKYYYYYYy
WYYYYYKYYYYYYYYy
WYYYYYYYYYYYYYYy
WYYYYYKWKYYYYYYy
WYYYYYYKYYYYYYYy
WYKKYYYYYYYYKKYy
WYWWYYYYYYYYWWYy
yOyyyyyyyyyyyyOy
KyyyyyyyyyyyyyyK
`;

const QBLOCK_C = `
KYYYYYYYYYYYYYoK
YOOOOOOOOOOOOOOo
YOKKOOOOOOOOOKKo
YOYyOOOKKKOOOYYo
YOOOOKYYYYKOOOOo
YOOOKYKOOOYKOOOo
YOOOOOOKKYOOOOOo
YOOOOOKYKOOOOOOo
YOOOOOKOOOOOOOOo
YOOOOOOOOOOOOOOo
YOOOOOKYKOOOOOOo
YOOOOOOKOOOOOOOo
YOKKOOOOOOOOOKKo
YOYYOOOOOOOOYYOo
oOooooooooooooOo
KooooooooooooooK
`;

const USED = `
KAAAAAAAAAAAAAdK
ADDDDDDDDDDDDDDd
ADKKDDDDDDDDKKDd
ADAWDDDDDDDDAWDd
ADDDDDDDDDDDDDDd
ADDDDDdDDdDDDDDd
ADDDDDDDDDDDDDDd
ADDDDDDDDDDDDDDd
ADDDDDDDDDDDDDDd
ADDDDDdDDdDDDDDd
ADDDDDDDDDDDDDDd
ADDDDDDDDDDDDDDd
ADKKDDDDDDDDKKDd
ADAWDDDDDDDDAWDd
dXddddddddddddXd
KXXXXXXXXXXXXXXK
`;

const HARD = `
KWWWWWWWWWWWWWWK
WAAAAAAAAAAAAAdX
WADDDDDDDDDDDddX
WADAAAAAAAAAdddX
WADADDDDDDDDdddX
WADADDDDDDDDdddX
WADADDDDDDDDdddX
WADADDDDDDDDdddX
WADADDDDDDDDdddX
WADADDDDDDDDdddX
WADADDDDDDDDdddX
WADADDDDDDDDdddX
WADddddddddddddX
WddddddddddddddX
dXXXXXXXXXXXXXXX
KXXXXXXXXXXXXXXK
`;

const UG_GROUND = `
KccccccccccccccK
cUUUUUUUUUUUUUUu
cUccUUUUUUccUUUu
cUUUUUUUUUUUUUUu
uUUUUuuUUUUuuUUu
uuuuuuuuuuuuuuuu
cUUUUUUccUUUUUUu
cUccUUUUUUUccUUu
uUUUUUUUUUUUUUUu
uuuuuuuuuuuuuuuu
cUUUUccUUUUccUUu
cUUUUUUUUUUUUUUu
uUUuuUUUUUUuuUUu
uuuuuuuuuuuuuuuu
uUUUUUUUUUUUUUUu
KuuuuuuuuuuuuuuK
`;

const UG_BRICK = `
KccccccuKccccccu
cUUUUUUuKUUUUUUu
cUccUUUuKUccUUUu
uuuuuuuuKuuuuuuu
KKKKKKKKKKKKKKKK
cccuKccccccuKccc
UUUuKUUUUUUuKUUU
cUUuKUccUUUuKUUc
uuuuKuuuuuuuKuuu
KKKKKKKKKKKKKKKK
KccccccuKccccccu
cUUUUUUuKUUUUUUu
cUccUUUuKUccUUUu
uuuuuuuuKuuuuuuu
KKKKKKKKKKKKKKKK
uuuuuuuuuuuuuuuu
`;

const CLOUD_TILE = `
..KKKKKKKKKKKK..
.KWWWWWWWWWWWWK.
KWWIIIIIIIIIIWWK
KWIWWWWWWWWWWIIK
KWIIIIIIIIIIIIWK
KWIIiIIIIIIiIIWK
KWiIIIIIIIIIIiWK
.KWiiiiiiiiiiWK.
..KKKKKKKKKKKK..
.KWIIiiiiiiIIWK.
KWIIIiiiiiiIIIWK
KWiiiTTTTTTiiiWK
.KWiiTTTTTTiiWK.
..KWWWWWWWWWWK..
...KKKKKKKKKK...
................
`;

const BRIDGE_TILE = `
KKKKKKKKKKKKKKKK
KmmmmmmmmmmmmmmK
KMMMMMMMMMMMMMMK
KmMKKmMMMMmKKMmK
KNNNNNNNNNNNNNNK
KKKKKKKKKKKKKKKK
..KMnK....KMnK..
..KnnK....KnnK..
..KKKK....KKKK..
................
................
................
................
................
................
................
`;

const ICE_TILE = `
KWWWWWWWWWWWWWWK
WIIIIIIIIIIIIIIW
WIWWWWWWWWWWWWII
WIIiIIIIIIIIiIIT
iTTiiIIIIIIiiTTt
iTTTTiiiiiiTTTTt
iTTIITTiiTTIITTt
iTTIITTTTTTIITTt
iTTTTTTiiTTTTTTt
iTTiiTTTTTTiiTTt
iTTIITTiiTTIITTt
iTTTTTTiiTTTTTTt
tTTTTTTTTTTTTTTt
ttTTTttttttTTTtt
tttttttttttttttt
KttttttttttttttK
`;

const ICE_BRICK = `
KWWWWWWtKWWWWWWt
WIIIIIIiKIIIIIIi
WIiiTTIiKIiiTTIi
ttttttttKttttttt
KKKKKKKKKKKKKKKK
WWWtKWWWWWWtKWWW
IIIiKIIIIIIiKIII
iTTiKIiiTTIiKITi
ttttKtttttttKttt
KKKKKKKKKKKKKKKK
KWWWWWWtKWWWWWWt
WIIIIIIiKIIIIIIi
WIiiTTIiKIiiTTIi
ttttttttKttttttt
KKKKKKKKKKKKKKKK
tttttttttttttttt
`;

const CASTLE_STONE = `
KAAAAAAdKAAAAAAd
ADDDDDDdKDDDDDDd
ADDddDDdKDDddDDd
ddddddddKddddddd
KKKKKKKKKKKKKKKK
AAAdKAAAAAAdKAAA
DDDdKDDDDDDdKDDD
dDDdKDDddDDdKDDd
ddddKdddddddKddd
KKKKKKKKKKKKKKKK
KAAAAAAdKAAAAAAd
ADDDDDDdKDDDDDDd
ADDddDDdKDDddDDd
ddddddddKddddddd
KKKKKKKKKKKKKKKK
XXXXXXXXXXXXXXXX
`;

const CASTLE_BRIDGE = `
KKKKKKKKKKKKKKKK
KYYYYYYYYYYYYYYK
KAAAAAAAAAAAAAAK
KDDKKDDDDDDKKDDK
KddddddddddddddK
KKKKKKKKKKKKKKKK
..KAdK....KAdK..
..KXXK....KXXK..
..KKKK....KKKK..
................
................
................
................
................
................
................
`;

const NIGHT_GRASS = `
KVVVVVVVVVVVVVVK
VVVVVVVVVVVVVVVV
ViVVVVViVVVViVVV
vvvKvvvvKvvKvvvv
uUUuuUUuuUUuuUUu
UccUUUUuUccUUUUu
UUUUUUUuUUUUUUUu
uuuuuuuuuuuuuuuu
uUUccUUuUUUccUUu
UUUUUUUuUUUUUUUu
uUUUUUUuUUUUUUUu
uuuuuuuuuuuuuuuu
uUccUUUuUccUUUUu
UUUUUUUuUUUUUUUu
uuuuuuuuuuuuuuuu
KuuuuuuuuuuuuuuK
`;

const CORAL_FLOOR = `
KTTTTTTTTTTTTTTK
TIIiTTTTIIiTTTTT
TVVvvVVtTVVvvVVt
tvvKvvvvtvvKvvvt
tUUUUUUUUUUUUUUt
tUPpUUUVvUUUPpUt
tUUUUUUUUUUUUUUt
tuuuuuuuuuuuuuut
tUVvUUUPpUUUVvUt
tUUUUUUUUUUUUUUt
tuuuuuuuuuuuuuut
tUPpUUUUUUUUVvUt
tUUUUUUUUUUUUUUt
tuuuuuuuuuuuuuut
KKKKKKKKKKKKKKKK
tuuuuuuuuuuuuuut
`;

const PIPE_TOP_L = `
KKKKKKKKKKKKKKKK
KZZZZZZZZZZZZGGK
KGZZWWZZZZGGGGGK
KGZZWWZZZZGGGGGK
KGZZWWZZZZGGGGGK
KGZZWWZZZZGGGGGK
KggggggggggggggK
KKKKKKKKKKKKKKKK
..KGGGGGGGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
`;

const PIPE_TOP_R = `
KKKKKKKKKKKKKKKK
KGGGGGGGGgGGGGGK
KGGGGGGGGgGGgggK
KGGGGGGGGgGGgggK
KGGGGGGGGgGGgggK
KGGGGGGGGgGGgggK
KggggggggggggggK
KKKKKKKKKKKKKKKK
KGGGGGGGgGGGGK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
`;

const PIPE_L = `
..KGGGGGGGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
..KGZWWZZGGGGGGK
`;

const PIPE_R = `
KGGGGGGGgGGGGK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
KGGGGGGGgGgggK..
`;

const LAVA_A = `
..WW....YY....WW
.YWWY..OYYO..YWW
OOYYOOOOYYOOOOYY
RRRRRRRRRRRRRRRR
rROOrrROOrrROOrr
RRRRRRRRRRRRRRRR
OOYYOOOOYYOOOOYY
RRRRRRRRRRRRRRRR
rrrrRRRRrrrrRRRR
RRRRRRRRRRRRRRRR
rROOrrROOrrROOrr
RRRRRRRRRRRRRRRR
OOYYOOOOYYOOOOYY
RRRRRRRRRRRRRRRR
rrrrrrrrrrrrrrrr
KKKKKKKKKKKKKKKK
`;

const LAVA_B = `
YY....WW....YY..
YYO..YWWY..OYYO.
YYOOOOYYOOOOYYOO
RRRRRRRRRRRRRRRR
rrROOrrROOrrROOr
RRRRRRRRRRRRRRRR
YYOOOOYYOOOOYYOO
RRRRRRRRRRRRRRRR
RRRRrrrrRRRRrrrr
RRRRRRRRRRRRRRRR
rrROOrrROOrrROOr
RRRRRRRRRRRRRRRR
YYOOOOYYOOOOYYOO
RRRRRRRRRRRRRRRR
rrrrrrrrrrrrrrrr
KKKKKKKKKKKKKKKK
`;

const WATER_TOP_A = `
..WW....II....WW
.IWWI..ITTI..IWW
IITTTTIITTTTIITT
TTTTTTTTTTTTTTTT
TttTTTttTTTttTTT
TTTTTTTTTTTTTTTT
tTTttTTttTTttTTt
TTTTTTTTTTTTTTTT
tttttttttttttttt
TTTTTTTTTTTTTTTT
TttTTTttTTTttTTT
TTTTTTTTTTTTTTTT
tTTttTTttTTttTTt
TTTTTTTTTTTTTTTT
TttTTTttTTTttTTT
tttttttttttttttt
`;

const WATER_TOP_B = `
II....WW....II..
TTI..IWWI..ITTI.
TTTTIITTTTIITTTT
TTTTTTTTTTTTTTTT
TTTttTTTttTTTttT
TTTTTTTTTTTTTTTT
ttTTttTTttTTttTT
TTTTTTTTTTTTTTTT
tttttttttttttttt
TTTTTTTTTTTTTTTT
TTTttTTTttTTTttT
TTTTTTTTTTTTTTTT
ttTTttTTttTTttTT
TTTTTTTTTTTTTTTT
TTTttTTTttTTTttT
tttttttttttttttt
`;

const SPIKE = `
................
................
...KK......KK...
..KWdK....KWdK..
..KWIWK..KWIWK..
.KWIIWK..KWIIWK.
.KWIidK..KWIidK.
KWIIidK..KWIIidK
KWIIiidKKWIIiidK
KWIIiidKKWIIiidK
KAAIIidKKAAIIidK
KddddddddddddddK
KKKKKKKKKKKKKKKK
................
................
................
`;

// ================= NATIVE-GRID SCENERY & ARCHITECTURE (Zero Stretching!) =================
const CLOUD = `
..........KKKKKKKK..............
........KKWWWWWWWWKK............
.......KWWWWWWWWWWWWK...KKKKK...
.....KKWWWWWWWWWWWWWWKKKWWWWWK..
...KKWWWWWWWWWWWWWWWWWWWWWWWWWK.
..KWWWWWWWWWWWWWWWWWWWWWWWWWWWWK
.KWWWWWWIIIIIIIIWWWWIIIIWWWWWWWK
.KWWIIIIIIIIIIIIIIIIIIIIIIIIWWWK
..KWiiiiiiiiiiiiiiiiiiiiiiiiWWK.
...KKiiiiiiiiiiiiiiiiiiiiiiKK...
.....KKKKKKKKKKKKKKKKKKKKKK.....
`;

const CLOUD_SMALL = `
......KKKKKKKK......
....KKWWWWWWWWKK....
..KKWWWWWWWWWWWWKK..
.KWWWWWWWWWWWWWWWWK.
.KWWIIIIIIIIIIIIWWK.
..KWiiiiiiiiiiiiWK..
...KKKKKKKKKKKKKK...
`;

const BUSH = `
............KKKKKKKK............
..........KKZZZZZZZZKK..........
........KKZZGGGGGGGGZZKK........
......KKZZGGGGgRRgGGGGZZKK......
....KKZZGGGGGGGGGGGGGGGGZZKK....
..KKZZGGGGgYYgGGGGGGgRRgGGZZKK..
.KZZGGGGGGGGGGGGgGGGGGGGGGGGZZK.
.KGggggGGGGGGGGgggGGGGGGGGggggK.
..KggggggggggggggggggggggggggK..
...KKKKKKKKKKKKKKKKKKKKKKKKKK...
`;

// Native 18x26 Pine Tree (never stretched vertically!)
const PINE = `
........KK........
.......KGGK.......
......KGZZGK......
.....KGZGGZGK.....
....KGgGGGGgGK....
...KggggGGGGggK...
....KKKKKKKKKK....
......KGZZGK......
.....KGZGGZGK.....
....KGZGGGGZGK....
...KGgGGGGGGgGK...
..KgggGGGGGGgggK..
...KKKKKKKKKKKK...
.....KGZGGZGK.....
....KGZGGGGZGK....
...KGZGGGGGGZGK...
..KGgGGGGGGGGgGK..
.KggggGGGGGGggggK.
..KKKKKKKKKKKKKK..
.......KmmMK......
.......KmMMK......
.......KmMMK......
.......KmMMK......
.......KnnNK......
......KNNNNNK.....
......KKKKKKK.....
`;

const TORCH = {
  a: `
....KK....
...KYYK...
..KYWWYK..
..KOYYOK..
..KRYYRK..
...KKKK...
..KAAAAK..
...KDDK...
...KddK...
...KddK...
...KKKK...
`,
  b: `
.....KK...
....KYYK..
...KYWWYK.
..KOYYOK..
..KRYYRK..
...KKKK...
..KAAAAK..
...KDDK...
...KddK...
...KddK...
...KKKK...
`,
};

const FLAG = {
  a: `
WW..............
WWKKKKKKKK......
WWKRRRRRRKK.....
WWKRYYRRRRKK....
WWKRYWWYRRRKK...
WWKRYYRRRRKK....
WWKRRRRRRKK.....
WWKKKKKKKK......
WW..............
`,
  b: `
WW..............
WW..KKKKKK......
WWKKRRRRRRKK....
WWKRRRRYYRRKK...
WWKRRRYWWYRKK...
WWKRRRRYYRRKK...
WWKKRRRRRRKK....
WW..KKKKKK......
WW..............
`,
};

const DUST = `
.KKK.
KWWWK
KWIWK
.KKK.
`;

const DEBRIS = `
KmmK
mMMm
mMMn
KnnK
`;

const ICE_DEBRIS = `
KWWK
WiiI
iTTi
KttK
`;

const STONE_DEBRIS = `
KAAK
ADdd
dXXd
KKKK
`;

const HEART_ICON = `
.KK..KK.
KRRKKRRK
KRqRRRRK
KRRRRRRK
.KRRRRK.
..KRRK..
...KK...
........
`;

const HUD_CP_ICON = `
.KK.....
.KYKKKK.
.KYRRRK.
.KYRYYK.
.KWKKKK.
.KW.....
.KW.....
KKK.....
`;

/**
 * Build native 48x48 pixel-art End-of-Stage Fortress (replaces stretched 24x21 sprite!).
 */
function buildNativeCastle() {
  const W = 48;
  const H = 48;
  const { c, ctx } = makeCanvas(W, H);
  const rect = (x, y, w, h, col) => {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
  };

  // Helper to fill brick masonry inside an area
  const masonry = (x0, y0, w, h) => {
    rect(x0, y0, w, h, PAL.D);
    for (let ry = 0; ry < h; ry += 4) {
      const y = y0 + ry;
      // Mortar horizontal line
      rect(x0, y + 3, w, 1, PAL.d);
      // Top bevel highlight
      rect(x0, y, w, 1, PAL.A);
      const shift = (ry / 4) % 2 === 0 ? 0 : 4;
      for (let rx = shift; rx < w; rx += 8) {
        rect(x0 + rx, y, 1, 3, PAL.d);
      }
    }
  };

  // Upper keep tower (x: 10..37, y: 8..22)
  rect(9, 7, 30, 17, PAL.K);
  masonry(10, 8, 28, 15);
  // Keep top battlements (5 merlons)
  for (let i = 0; i < 5; i++) {
    const bx = 9 + i * 6;
    rect(bx, 3, 6, 5, PAL.K);
    rect(bx + 1, 4, 4, 4, PAL.D);
    rect(bx + 1, 4, 4, 1, PAL.A);
  }
  // Tiny crimson pennant atop center keep
  rect(23, 0, 1, 4, PAL.W);
  rect(24, 0, 4, 2, PAL.R);
  rect(24, 1, 3, 1, PAL.Y);

  // Keep arched slit windows
  for (const wx of [15, 29]) {
    rect(wx, 12, 4, 7, PAL.K);
    rect(wx + 1, 13, 2, 5, PAL.X);
    rect(wx + 1, 13, 1, 2, PAL.Y);
  }

  // Lower fortress wall & flanking turrets (x: 1..46, y: 22..47)
  rect(1, 22, 46, 26, PAL.K);
  masonry(2, 23, 44, 24);
  // Lower wall battlements across full width (8 merlons)
  for (let i = 0; i < 8; i++) {
    const bx = 1 + i * 6;
    rect(bx, 18, 5, 5, PAL.K);
    rect(bx + 1, 19, 3, 4, PAL.D);
    rect(bx + 1, 19, 3, 1, PAL.A);
  }
  // Cornice shadow band below lower merlons
  rect(2, 23, 44, 1, PAL.X);
  rect(2, 24, 44, 1, PAL.A);

  // Side turret windows
  for (const wx of [6, 38]) {
    rect(wx, 29, 4, 8, PAL.K);
    rect(wx + 1, 30, 2, 6, PAL.X);
    rect(wx + 1, 30, 1, 2, PAL.O);
  }

  // Grand arched central gateway with stone archivolts & iron portcullis teeth
  rect(17, 29, 14, 19, PAL.A);
  rect(18, 28, 12, 1, PAL.A);
  rect(18, 30, 12, 18, PAL.K);
  rect(19, 29, 10, 19, PAL.K);
  rect(19, 31, 10, 17, PAL.X);
  rect(20, 30, 8, 1, PAL.X);
  // Portcullis iron spikes at top of archway
  for (let gx = 20; gx <= 27; gx += 2) {
    rect(gx, 31, 1, 3, PAL.D);
    rect(gx, 34, 1, 1, PAL.A);
  }
  // Base foundation plinth
  rect(0, 46, 48, 2, PAL.K);
  rect(1, 45, 46, 1, PAL.d);

  return c;
}

/**
 * Build native pixel-art rounded hill (exact width & height, zero stretching!).
 */
function buildNativeHill(w, h) {
  const { c, ctx } = makeCanvas(w, h);
  const half = w / 2;
  for (let x = 0; x < w; x++) {
    const nx = (x + 0.5 - half) / half; // -1..1
    if (Math.abs(nx) >= 1) continue;
    // Smooth dome curve quantized strictly to integer pixel rows
    const curve = Math.pow(1 - nx * nx, 0.72);
    const topY = Math.max(0, h - Math.max(2, Math.round(curve * (h - 1))));
    // 1px dark pixel outline
    ctx.fillStyle = PAL.K;
    ctx.fillRect(x, topY, 1, 1);
    if (topY + 1 < h) {
      // Sunlit left-top rim highlight vs right slope shadow
      const isLeftSlope = nx < 0.28;
      ctx.fillStyle = isLeftSlope ? PAL.Z : PAL.G;
      ctx.fillRect(x, topY + 1, 1, Math.min(2, h - topY - 1));
    }
    for (let y = topY + 3; y < h; y++) {
      const shade = nx > 0.42 || (nx > 0.22 && (x + y) % 2 === 0);
      ctx.fillStyle = shade ? PAL.g : PAL.G;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  // Decorative pixel lozenge spots (classic 16-bit hill texture)
  const spots =
    w >= 56
      ? [
          [Math.round(w * 0.44), Math.round(h * 0.36)],
          [Math.round(w * 0.3), Math.round(h * 0.62)],
          [Math.round(w * 0.58), Math.round(h * 0.58)],
        ]
      : [
          [Math.round(w * 0.45), Math.round(h * 0.42)],
          [Math.round(w * 0.32), Math.round(h * 0.66)],
        ];
  for (const [sx, sy] of spots) {
    ctx.fillStyle = PAL.Z;
    ctx.fillRect(sx, sy, 2, 4);
    ctx.fillStyle = PAL.g;
    ctx.fillRect(sx + 2, sy + 1, 1, 3);
  }
  return c;
}

/**
 * Build native 76x54 pixel-art Snow-Capped Mountain Peak (replaces anti-aliased lineTo polygons!).
 */
function buildNativeSnowPeak() {
  const w = 76;
  const h = 54;
  const { c, ctx } = makeCanvas(w, h);
  const apexX = 36;
  for (let y = 2; y < h; y++) {
    const dy = y - 2;
    const leftX = Math.max(0, apexX - Math.floor(dy * 0.68));
    const rightX = Math.min(w - 1, apexX + Math.floor(dy * 0.74));
    const ridgeX = apexX + Math.floor(Math.sin(dy * 0.25) * 2) + Math.floor(dy * 0.06);

    for (let x = leftX; x <= rightX; x++) {
      if (x === leftX || x === rightX) {
        ctx.fillStyle = PAL.t;
      } else {
        // Jagged snow-cap line around dy = 18..23
        const jag = ((x * 7) % 5) - 2;
        const isSnow = dy < 19 + jag;
        if (x <= ridgeX) {
          ctx.fillStyle = isSnow ? PAL.W : PAL.i;
        } else {
          ctx.fillStyle = isSnow ? PAL.I : PAL.T;
        }
      }
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

/**
 * Build native 26x26 pixel-art Crescent Moon with dithered starlight halo (replaces blurry ctx.arc!).
 */
function buildNativeMoon() {
  const S = 26;
  const { c, ctx } = makeCanvas(S, S);
  const cx = 12.5;
  const cy = 12.5;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const r2 = dx * dx + dy * dy;
      const cutDx = x - (cx + 4.2);
      const cutDy = y - (cy - 2.6);
      const cutR2 = cutDx * cutDx + cutDy * cutDy;

      if (r2 <= 88 && cutR2 > 62) {
        // Crisp crescent body
        const edge = r2 > 72 || cutR2 < 74;
        ctx.fillStyle = edge ? PAL.Y : PAL.W;
        ctx.fillRect(x, y, 1, 1);
      } else if (r2 <= 144 && (x + y) % 2 === 0) {
        // Crisp 1-bit pixel-dithered starlight glow
        ctx.fillStyle = "rgba(255, 244, 184, 0.22)";
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
  return c;
}

function frames(obj, trim = false) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const c = paint(v);
    out[k] = trim ? trimBottom(c) : c;
  }
  return out;
}

function flipPack(pack) {
  const out = {};
  for (const [k, v] of Object.entries(pack)) out[k] = flipH(v);
  return out;
}

function recolorPack(pack, map) {
  const out = {};
  for (const [k, v] of Object.entries(pack)) out[k] = recolor(v, map);
  return out;
}

export function buildAtlas() {
  const small = frames(HERO_S, true);
  const big = frames(HERO_B, true);
  const fireSmall = recolorPack(small, FIRE_MAP);
  const fireBig = recolorPack(big, FIRE_MAP);

  const starSmall = STAR_MAPS.map((m) => recolorPack(small, m));
  const starBig = STAR_MAPS.map((m) => recolorPack(big, m));

  const walker = frames(WALKER, true);
  const turtle = frames(TURTLE, true);
  const redTurtleMap = makeColorMap([
    [PAL.G, PAL.R],
    [PAL.Z, PAL.q],
    [PAL.g, PAL.r],
  ]);
  const redTurtle = recolorPack(turtle, redTurtleMap);

  const boss = frames(BOSS, true);
  // Distinct golden-crowned obsidian/crimson palette for 2-4 Final Magma Lord!
  const bossLord = recolorPack(
    boss,
    makeColorMap([
      [PAL.D, PAL.y],
      [PAL.d, PAL.n],
      [PAL.A, PAL.Y],
      [PAL.R, "#c81d25"],
      [PAL.r, "#640d14"],
      [PAL.q, PAL.O],
    ]),
  );
  const hurtMap = makeColorMap([
    [PAL.R, PAL.W],
    [PAL.q, PAL.Y],
    [PAL.r, PAL.w],
    ["#c81d25", PAL.W],
    ["#640d14", PAL.w],
  ]);
  const bossHurt = recolorPack(boss, hurtMap);
  const bossLordHurt = recolorPack(bossLord, hurtMap);

  const pine = paint(PINE);
  const pineSnow = recolor(
    pine,
    makeColorMap([
      [PAL.Z, PAL.W],
      [PAL.G, PAL.I],
      [PAL.g, PAL.V],
    ]),
  );
  const pineNight = recolor(
    pine,
    makeColorMap([
      [PAL.Z, PAL.V],
      [PAL.G, PAL.v],
      [PAL.g, PAL.u],
      [PAL.M, PAL.u],
      [PAL.m, PAL.U],
    ]),
  );

  const hill = buildNativeHill(56, 26);
  const hillLarge = buildNativeHill(64, 30);
  const hillNightMap = makeColorMap([
    [PAL.Z, PAL.V],
    [PAL.G, PAL.v],
    [PAL.g, PAL.u],
  ]);
  const hillNight = recolor(hill, hillNightMap);

  const bush = paint(BUSH);
  const bushNight = recolor(
    bush,
    makeColorMap([
      [PAL.Z, PAL.V],
      [PAL.G, PAL.v],
      [PAL.g, PAL.u],
    ]),
  );

  return {
    small,
    big,
    fireSmall,
    fireBig,
    smallL: flipPack(small),
    bigL: flipPack(big),
    fireSmallL: flipPack(fireSmall),
    fireBigL: flipPack(fireBig),
    starSmall,
    starBig,
    starSmallL: starSmall.map(flipPack),
    starBigL: starBig.map(flipPack),

    walker,
    turtle,
    redTurtle,
    spiny: frames(SPINY, true),
    flyer: frames(FLYER, true),
    piranha: frames(PIRANHA, true),
    fish: frames(FISH, true),
    lavaBubble: frames(LAVA_BUBBLE, true),
    cannon: paint(CANNON),
    cannonball: trimBottom(paint(CANNONBALL)),
    boss,
    bossL: flipPack(boss),
    bossHurt,
    bossHurtL: flipPack(bossHurt),
    bossLord,
    bossLordL: flipPack(bossLord),
    bossLordHurt,
    bossLordHurtL: flipPack(bossLordHurt),

    mushroom: trimBottom(paint(MUSHROOM)),
    oneup: trimBottom(paint(ONEUP)),
    flower: frames(FLOWER, true),
    star: frames(STAR, true),
    coin: frames(COIN),
    hudCoin: frames(HUD_COIN),
    fireball: frames(FIREBALL, true),
    axe: frames(AXE, true),
    spring: frames(SPRING, true),
    checkpointOff: trimBottom(paint(CHECKPOINT_OFF)),
    checkpointOn: frames(CHECKPOINT_ON, true),

    brick: paint(BRICK),
    ugBrick: paint(UG_BRICK),
    iceBrick: paint(ICE_BRICK),
    qblock: frames({ a: QBLOCK_A, b: QBLOCK_B, c: QBLOCK_C }),
    used: paint(USED),
    hard: paint(HARD),
    grass: paint(GRASS),
    subsoil: paint(SUBSOIL),
    dirt: paint(SUBSOIL),
    ugGround: paint(UG_GROUND),
    cloudTile: paint(CLOUD_TILE),
    bridge: paint(BRIDGE_TILE),
    castleStone: paint(CASTLE_STONE),
    castleBridge: paint(CASTLE_BRIDGE),
    nightGrass: paint(NIGHT_GRASS),
    coralFloor: paint(CORAL_FLOOR),
    pipeL: paint(PIPE_L),
    pipeR: paint(PIPE_R),
    pipeTopL: paint(PIPE_TOP_L),
    pipeTopR: paint(PIPE_TOP_R),
    lava: frames({ a: LAVA_A, b: LAVA_B }),
    waterTop: frames({ a: WATER_TOP_A, b: WATER_TOP_B }),
    ice: paint(ICE_TILE),
    spike: paint(SPIKE),

    cloud: paint(CLOUD),
    cloudSmall: paint(CLOUD_SMALL),
    bush,
    bushNight,
    hill,
    hillLarge,
    hillNight,
    pine,
    pineSnow,
    pineNight,
    snowPeak: buildNativeSnowPeak(),
    moon: buildNativeMoon(),
    torch: frames(TORCH),
    castle: buildNativeCastle(),
    flag: frames(FLAG),
    heart: paint(HEART_ICON),
    hudCp: paint(HUD_CP_ICON),
    debris: paint(DEBRIS),
    iceDebris: paint(ICE_DEBRIS),
    stoneDebris: paint(STONE_DEBRIS),
    dust: paint(DUST),
  };
}
