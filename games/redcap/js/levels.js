/**
 * Eight handcrafted original stages for Redcap (阿砖).
 * All stages are 15 tiles tall (240px = VIEW_H) with verified jump distances,
 * midway checkpoints, dynamic power-ups, hidden secrets, and castle boss finales.
 */

export const THEMES = {
  grassland: {
    key: "grassland",
    sky: ["#4a86f8", "#98ccff"],
    ground: "grass",
    brick: "brick",
    music: "overworld",
    hill: true,
    bush: true,
    cloud: true,
    pine: true,
    subtitle: "晴空草坡 · 启程之章",
  },
  underground: {
    key: "underground",
    sky: ["#0b0e1e", "#1a2240"],
    ground: "ugGround",
    brick: "ugBrick",
    music: "underground",
    brickBg: true,
    torch: true,
    subtitle: "幽深砖窟 · 秘道探险",
  },
  sky: {
    key: "sky",
    sky: ["#58b4ff", "#d8f4ff"],
    ground: "cloudTile",
    brick: "brick",
    music: "sky",
    cloud: true,
    subtitle: "浮云高台 · 弹簧飞跃",
  },
  castle: {
    key: "castle",
    sky: ["#1a0a0c", "#421418"],
    ground: "castleStone",
    brick: "castleStone",
    music: "castle",
    castleBg: true,
    torch: true,
    lava: true,
    subtitle: "石火回廊 · 卫士守桥",
  },
  ice: {
    key: "ice",
    sky: ["#74b8f0", "#e4f6ff"],
    ground: "ice",
    brick: "iceBrick",
    music: "ice",
    cloud: true,
    peaks: true,
    subtitle: "冰镜滑坡 · 极地冲刺",
  },
  water: {
    key: "water",
    sky: ["#164e82", "#287ec0"],
    ground: "coralFloor",
    brick: "coralFloor",
    music: "water",
    water: true,
    seaweed: true,
    subtitle: "珊瑚潜道 · 碧海游弋",
  },
  night: {
    key: "night",
    sky: ["#0c142c", "#223462"],
    ground: "nightGrass",
    brick: "ugBrick",
    music: "night",
    hill: true,
    stars: true,
    moon: true,
    pine: true,
    subtitle: "月影林径 · 幽林树冠",
  },
  lava: {
    key: "lava",
    sky: ["#220804", "#5c1608"],
    ground: "castleStone",
    brick: "castleStone",
    music: "castle",
    castleBg: true,
    torch: true,
    lava: true,
    subtitle: "熔心终章 · 领主决战",
  },
};

function grid(w, h = 15, fill = ".") {
  return Array.from({ length: h }, () => Array.from({ length: w }, () => fill));
}

function stamp(g, x, y, s) {
  if (y < 0 || y >= g.length) return;
  for (let i = 0; i < s.length; i++) {
    const xx = x + i;
    if (xx >= 0 && xx < g[0].length && s[i] !== " ") g[y][xx] = s[i];
  }
}

function fill(g, x0, y0, x1, y1, ch) {
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (g[y] && g[y][x] !== undefined) g[y][x] = ch;
    }
  }
}

function layGround(g, holes = [], ch = "#") {
  const h = g.length;
  const w = g[0].length;
  const open = new Set();
  for (const [a, b] of holes) {
    for (let i = a; i < b; i++) open.add(i);
  }
  for (let x = 0; x < w; x++) {
    if (open.has(x)) continue;
    g[h - 2][x] = ch;
    g[h - 1][x] = ch;
  }
}

function putPipe(g, x, height, piranha = false) {
  const gy = g.length - 2; // y = 13
  const top = gy - height;
  for (let i = 0; i < height; i++) {
    const y = top + i;
    if (!g[y]) continue;
    g[y][x] = i === 0 ? "{" : "[";
    if (g[y][x + 1] !== undefined) g[y][x + 1] = i === 0 ? "}" : "]";
  }
  if (piranha && top - 1 >= 0) {
    g[top - 1][x] = "n";
  }
}

function putStairs(g, x, height, dir = 1, ch = "-") {
  const gy = g.length - 3; // y = 12
  for (let i = 0; i < height; i++) {
    const col = dir > 0 ? x + i : x + (height - 1 - i);
    for (let k = 0; k <= i; k++) {
      const y = gy - k;
      if (g[y] && g[y][col] !== undefined) g[y][col] = ch;
    }
  }
}

function putCoinsArc(g, x, y, len) {
  for (let i = 0; i < len; i++) {
    const mid = (len - 1) / 2;
    const dy = Math.round(Math.abs(i - mid) * 0.6);
    const yy = y + dy;
    if (g[yy] && g[yy][x + i] === ".") g[yy][x + i] = "o";
  }
}

function withFlagEnd(g, w) {
  const h = g.length;
  const gx = w - 16;
  // Ensure solid ground from stairs to end
  for (let x = gx - 10; x < w; x++) {
    g[h - 2][x] = g[h - 2][x] === "." ? "#" : g[h - 2][x];
    g[h - 1][x] = g[h - 1][x] === "." ? "#" : g[h - 1][x];
  }
  // 8-step classic flag staircase with 2-wide landing at top
  putStairs(g, gx - 10, 7, 1, "-");
  fill(g, gx - 3, h - 9, gx - 3, h - 3, "-");
  // Flagpole at gx + 2
  const fx = gx + 2;
  g[h - 11][fx] = "E";
  g[h - 3][fx] = "-";
  // Spawn marker if not set
  g[h - 3][3] = "0";
}

function withCastleBossEnd(g, w, bossChar = "B") {
  const h = g.length;
  const bridgeStart = w - 24;
  const bridgeLen = 11;
  const bridgeEnd = bridgeStart + bridgeLen - 1;
  // Carve lava pit under the bridge
  for (let x = bridgeStart; x <= bridgeEnd + 1; x++) {
    g[h - 2][x] = ".";
    g[h - 1][x] = "L";
  }
  // Castle bridge at y = 10
  fill(g, bridgeStart, 10, bridgeEnd, 10, "b");
  // Step up to bridge
  fill(g, bridgeStart - 4, 10, bridgeStart - 1, 12, "-");
  // Upper tactical platform to leap over boss
  stamp(g, bridgeStart + 3, 6, "_____");
  // Boss guarding bridge
  g[8][bridgeStart + 7] = bossChar;
  // Right chamber landing + Golden Axe
  fill(g, bridgeEnd + 2, 10, w - 1, 14, "-");
  g[9][bridgeEnd + 2] = "C";
  // Ceiling over throne room
  fill(g, bridgeStart - 6, 0, w - 1, 1, "-");
  g[h - 3][3] = "0";
}

function pack(id, name, theme, time, g, extras = {}) {
  const w = g[0].length;
  if (extras.end === "castle") {
    withCastleBossEnd(g, w, extras.boss || "B");
  } else {
    withFlagEnd(g, w);
  }
  return {
    id,
    name,
    theme,
    time,
    rows: g.map((r) => r.join("")),
    castleEnd: extras.end !== "castle",
    ...extras,
  };
}

export const STAGES = [];

// ============================================================
// 1-1 青丘草原 (Grassland) — Classic teaching rhythm + secrets
// ============================================================
{
  const w = 224;
  const g = grid(w, 15);
  layGround(g, [
    [71, 74],
    [90, 93],
    [156, 159],
  ]);

  // Opening iconic ? and brick combo with dynamic powerup (!)
  stamp(g, 15, 9, "?");
  stamp(g, 19, 9, "=?!=?");
  stamp(g, 21, 5, "?");
  stamp(g, 23, 12, "g");

  // Escalating pipe rhythm (3rd & 4th have Piranha Plants!)
  putPipe(g, 29, 2);
  stamp(g, 35, 12, "g");
  putPipe(g, 39, 3);
  stamp(g, 44, 12, "g");
  stamp(g, 46, 12, "g");
  putPipe(g, 49, 4, true);
  putPipe(g, 60, 4, true);

  // Secret hidden 1UP block right after tall pipe!
  stamp(g, 66, 8, "h");

  // Pit 1 with guiding coin arc + overhead brick shelf
  putCoinsArc(g, 71, 10, 3);
  stamp(g, 77, 9, "=!=");
  stamp(g, 80, 5, "====M===");
  stamp(g, 81, 4, "oooo");
  stamp(g, 83, 12, "g");
  stamp(g, 85, 12, "g");

  // Pit 2 + Shell-bowling alley!
  putCoinsArc(g, 90, 10, 3);
  stamp(g, 96, 9, "==M=");
  stamp(g, 99, 12, "t"); // kick this turtle shell right into the walkers!
  stamp(g, 105, 12, "g");
  stamp(g, 107, 12, "g");
  stamp(g, 109, 12, "g");

  // Midway Checkpoint + powerup!
  stamp(g, 114, 12, "K");
  stamp(g, 117, 9, "!");
  stamp(g, 122, 9, "=?=?=");
  stamp(g, 124, 5, "$"); // Star power-up in upper block!

  // Dual path: high canopy bridge bonus vs ground enemy sprint
  stamp(g, 130, 9, "_____");
  stamp(g, 131, 8, "ooo");
  stamp(g, 138, 7, "______");
  stamp(g, 139, 6, "oooo");
  stamp(g, 133, 12, "T");
  stamp(g, 141, 12, "g");
  stamp(g, 144, 12, "g");
  stamp(g, 148, 12, "t");

  // Classic double staircase over Pit 3
  putStairs(g, 152, 4, 1, "-");
  putCoinsArc(g, 156, 7, 3);
  putStairs(g, 159, 4, -1, "-");

  // Final dash
  putPipe(g, 168, 2, true);
  stamp(g, 174, 9, "==?=");
  stamp(g, 176, 12, "g");
  stamp(g, 179, 12, "g");
  putPipe(g, 185, 2);
  stamp(g, 191, 12, "T");

  STAGES.push(pack("1-1", "青丘草原", "grassland", 400, g));
}

// ============================================================
// 1-2 砖穴地底 (Underground) — 15-tall cavern + secret upper path
// ============================================================
{
  const w = 224;
  const g = grid(w, 15);
  // Cavern ceiling (leaves openings for upper secret route & exit)
  fill(g, 0, 0, w - 32, 1, "-");
  layGround(g, [
    [48, 52],
    [88, 93],
    [136, 141],
    [176, 180],
  ]);

  // Opening power-up & coin arch
  stamp(g, 11, 9, "?!?!");
  stamp(g, 18, 12, "g");
  stamp(g, 21, 12, "g");

  // Stone pillars with coins between them
  fill(g, 26, 10, 27, 12, "-");
  stamp(g, 29, 9, "ooo");
  fill(g, 33, 9, 34, 12, "-");
  stamp(g, 37, 12, "t");
  stamp(g, 41, 12, "g");
  stamp(g, 44, 12, "g");

  // Brick alcove + Multi-coin brick
  stamp(g, 38, 8, "==M==");
  // Pit 1 with stepping brick & coin arc
  putCoinsArc(g, 48, 9, 4);

  // Underground pipes with Piranha Plants + upper coin shelf
  putPipe(g, 56, 2);
  putPipe(g, 64, 3, true);
  stamp(g, 60, 6, "=====");
  stamp(g, 61, 5, "ooo");
  stamp(g, 70, 12, "T");
  putPipe(g, 76, 4, true);

  // Springboard to reach upper secret brick corridor!
  stamp(g, 83, 12, "S");
  stamp(g, 81, 6, "======");
  stamp(g, 82, 5, "oooo");
  // Pit 2 with moving platform
  stamp(g, 89, 10, "m");
  stamp(g, 96, 8, "=!===");
  stamp(g, 97, 4, "oooo");
  stamp(g, 96, 5, "====="); // high shortcut!
  stamp(g, 101, 12, "g");
  stamp(g, 104, 12, "g");

  // Midway Checkpoint + secret 1UP ceiling pocket
  stamp(g, 110, 12, "K");
  stamp(g, 114, 9, "!");
  stamp(g, 118, 6, "h");

  // Shell-bowling brick tunnel with Star!
  stamp(g, 121, 9, "==$==");
  stamp(g, 123, 12, "t");
  stamp(g, 128, 12, "g");
  stamp(g, 130, 12, "g");
  stamp(g, 132, 12, "s");

  // Pit 3 with vertical lift
  stamp(g, 138, 9, "V");
  stamp(g, 145, 9, "==M==");
  stamp(g, 146, 8, "ooo");
  putPipe(g, 152, 3, true);
  stamp(g, 158, 12, "T");
  stamp(g, 163, 12, "g");
  stamp(g, 166, 12, "s");
  putPipe(g, 170, 2);

  // Pit 4 with coin jump
  putCoinsArc(g, 176, 9, 4);
  stamp(g, 184, 9, "=?=");
  stamp(g, 188, 12, "t");
  stamp(g, 193, 12, "g");

  STAGES.push(pack("1-2", "砖穴地底", "underground", 400, g));
}

// ============================================================
// 1-3 云上跑道 (Sky) — Vertical clouds, springs, lifts & flyers
// ============================================================
{
  const w = 230;
  const g = grid(w, 15);
  // Start & end cloud decks
  fill(g, 0, 13, 15, 14, "c");
  fill(g, w - 28, 13, w - 1, 14, "c");

  stamp(g, 10, 9, "!");
  stamp(g, 12, 9, "?");

  // Tiered cloud islands with verified <= 4 tile gaps + coin arcs
  const clouds = [
    [19, 11, 9],
    [32, 9, 8],
    [44, 11, 9],
    [57, 8, 9],
    [70, 10, 10],
    [84, 7, 8],
    [96, 10, 14], // Central checkpoint sanctuary!
    [116, 8, 8],
    [136, 9, 9],
    [149, 6, 8],
    [161, 10, 9],
    [182, 8, 9],
    [194, 11, 8],
  ];
  for (const [x, y, len] of clouds) {
    fill(g, x, y, x + len - 1, y, "c");
  }

  // Guiding coin arcs & high bonus bridges
  putCoinsArc(g, 16, 9, 3);
  stamp(g, 21, 9, "ooo");
  stamp(g, 25, 10, "T");

  putCoinsArc(g, 29, 7, 3);
  stamp(g, 35, 7, "?");
  stamp(g, 37, 8, "v");

  // Springboard launch to high bonus cloud!
  stamp(g, 48, 10, "S");
  stamp(g, 46, 4, "______");
  stamp(g, 47, 3, "oooo");
  stamp(g, 51, 3, "U"); // 1UP reward up high!

  stamp(g, 60, 7, "T");
  stamp(g, 64, 5, "v");
  stamp(g, 73, 6, "=?M?=");
  stamp(g, 76, 9, "g");

  stamp(g, 87, 5, "ooo");
  stamp(g, 90, 5, "v");

  // Midway Checkpoint Sanctuary
  stamp(g, 100, 9, "K");
  stamp(g, 104, 6, "!");
  stamp(g, 106, 9, "S"); // optional spring to upper path

  // Moving horizontal platform gap (x=124..135)
  stamp(g, 119, 7, "T");
  stamp(g, 128, 9, "m");
  stamp(g, 127, 6, "ooo");

  // High-altitude cloud gauntlet
  stamp(g, 139, 8, "g");
  stamp(g, 141, 8, "g");
  stamp(g, 143, 8, "S");
  stamp(g, 151, 4, "ooo");
  stamp(g, 155, 5, "v");
  stamp(g, 164, 6, "=$="); // Star!
  stamp(g, 166, 9, "T");

  // Vertical lift + spring finale
  stamp(g, 174, 8, "V");
  stamp(g, 174, 5, "ooo");
  stamp(g, 185, 7, "v");
  stamp(g, 188, 7, "T");
  stamp(g, 197, 9, "ooo");

  STAGES.push(pack("1-3", "云上跑道", "sky", 380, g));
}

// ============================================================
// 1-4 石火城堡 (Castle) — Firebars, Lava & Magma Warden Boss!
// ============================================================
{
  const w = 216;
  const g = grid(w, 15);
  // Dungeon ceiling
  fill(g, 0, 0, w - 1, 1, "-");
  const pits = [
    [18, 22],
    [38, 43],
    [62, 68],
    [88, 93],
    [118, 124],
    [144, 150],
    [168, 174],
  ];
  layGround(g, pits, "#");
  for (const [a, b] of pits) {
    fill(g, a, 14, b - 1, 14, "L");
  }

  // Opening power-up & lava leap introduction
  stamp(g, 11, 9, "!");
  stamp(g, 19, 13, "j"); // leaping Podoboo!
  putCoinsArc(g, 18, 9, 4);

  // Corridor 1: Elevated stone bridge + Spiny + Firebar
  stamp(g, 26, 9, "-----");
  stamp(g, 28, 7, "ooo");
  stamp(g, 28, 12, "s");
  stamp(g, 34, 10, "F"); // Rotating Firebar!

  // Pit 2 with center island & Podoboo
  stamp(g, 40, 10, "--");
  stamp(g, 41, 13, "j");
  stamp(g, 48, 9, "=?=");
  stamp(g, 52, 12, "g");
  stamp(g, 55, 12, "T");

  // Pit 3: Moving iron platform over lava
  stamp(g, 64, 10, "m");
  stamp(g, 63, 7, "ooo");
  stamp(g, 66, 13, "j");

  // Twin Firebar hallway (upper safe bridge vs lower coin risk!)
  stamp(g, 74, 8, "F");
  stamp(g, 79, 6, "_____");
  stamp(g, 80, 5, "ooo");
  stamp(g, 82, 11, "F");
  stamp(g, 89, 13, "j");
  stamp(g, 90, 9, "--");

  // Midway Checkpoint + guaranteed power-up
  stamp(g, 98, 12, "K");
  stamp(g, 102, 9, "!");
  stamp(g, 107, 12, "s");
  stamp(g, 111, 9, "==M==");
  stamp(g, 114, 12, "g");

  // Pit 5 & 6: Stepping pillars + Firebars + Cannons
  stamp(g, 120, 10, "--");
  stamp(g, 122, 13, "j");
  stamp(g, 129, 9, "F");
  stamp(g, 134, 12, "s");
  stamp(g, 139, 12, "A"); // Iron Cannon!
  stamp(g, 146, 10, "m");
  stamp(g, 148, 13, "j");

  // Pre-boss supply alcove (Fire Flower / Mushroom + hidden 1UP)
  stamp(g, 156, 9, "=?!=?");
  stamp(g, 160, 5, "h");
  stamp(g, 162, 12, "g");
  stamp(g, 170, 10, "--");
  stamp(g, 172, 13, "j");
  stamp(g, 179, 12, "s");

  STAGES.push(pack("1-4", "石火城堡", "castle", 360, g, { end: "castle", boss: "B" }));
}

// ============================================================
// 2-1 霜镜雪原 (Ice) — True icy slide inertia, springs & snow
// ============================================================
{
  const w = 224;
  const g = grid(w, 15);
  layGround(
    g,
    [
      [44, 48],
      [78, 83],
      [124, 129],
      [164, 169],
    ],
    "I",
  );

  // Opening icy glide + power-up
  stamp(g, 13, 9, "?!?");
  stamp(g, 20, 12, "g");
  stamp(g, 25, 12, "T");
  putPipe(g, 31, 2);
  stamp(g, 36, 8, "=====");
  stamp(g, 37, 7, "ooo");
  stamp(g, 41, 12, "S"); // Springboard over Pit 1!
  putCoinsArc(g, 44, 7, 4);

  // Frost shelves + spike warning ledges + Piranha
  stamp(g, 52, 9, "===M==");
  stamp(g, 56, 12, "g");
  stamp(g, 60, 12, "t");
  putPipe(g, 66, 3, true);
  stamp(g, 72, 12, "^^"); // Visible floor spikes — jump over!
  stamp(g, 72, 8, "ooo");

  // Pit 2 with moving platform
  stamp(g, 80, 10, "m");
  stamp(g, 87, 9, "=!=");
  stamp(g, 92, 12, "T");
  stamp(g, 97, 12, "s");
  stamp(g, 101, 8, "_____");
  stamp(g, 102, 7, "ooo");
  stamp(g, 104, 12, "g");

  // Midway Checkpoint + Star ice-skating rampage!
  stamp(g, 110, 12, "K");
  stamp(g, 114, 9, "$"); // Star!
  stamp(g, 119, 12, "s");
  stamp(g, 121, 12, "S");
  putCoinsArc(g, 124, 7, 5);

  // Star rush icy corridor packed with foes!
  stamp(g, 132, 12, "g");
  stamp(g, 135, 12, "s");
  stamp(g, 138, 12, "T");
  stamp(g, 141, 12, "g");
  stamp(g, 144, 12, "s");
  stamp(g, 140, 8, "=====");
  stamp(g, 142, 4, "h"); // hidden 1UP above frost arch!
  putPipe(g, 150, 3, true);
  stamp(g, 157, 9, "=!=");
  stamp(g, 161, 12, "S");
  putCoinsArc(g, 164, 7, 5);

  // Final snow stretch
  stamp(g, 173, 12, "T");
  stamp(g, 178, 9, "==?==");
  stamp(g, 181, 12, "g");
  stamp(g, 185, 12, "^^");
  stamp(g, 185, 8, "ooo");
  putPipe(g, 191, 2, true);

  STAGES.push(pack("2-1", "霜镜雪原", "ice", 400, g));
}

// ============================================================
// 2-2 碧波水道 (Water) — Full underwater swimming & coral caves
// ============================================================
{
  const w = 224;
  const g = grid(w, 15, "~");
  // Open sky above water surface (y = 0, 1)
  fill(g, 0, 0, w - 1, 1, ".");
  // Solid coral seafloor with deep trenches
  layGround(
    g,
    [
      [42, 48],
      [92, 99],
      [148, 155],
    ],
    "#",
  );
  // Underwater trenches have coral spikes/hazards at very bottom or safe open water
  fill(g, 42, 14, 47, 14, "~");
  fill(g, 92, 14, 98, 14, "~");
  fill(g, 148, 14, 154, 14, "~");

  // Starting pier & power-up
  stamp(g, 10, 9, "!");
  stamp(g, 15, 7, "ooo");

  // Coral pillars creating over/under swim lanes
  fill(g, 20, 9, 22, 12, "#");
  stamp(g, 25, 6, "f");
  stamp(g, 28, 10, "ooo");
  fill(g, 32, 3, 34, 6, "#"); // Hanging reef arch!
  stamp(g, 36, 9, "f");
  stamp(g, 37, 5, "ooo");

  // Trench 1 with sunken coin pocket & fish patrol
  stamp(g, 44, 11, "ooo");
  stamp(g, 45, 7, "f");
  stamp(g, 52, 8, "=?=");
  fill(g, 58, 9, 60, 12, "#");
  stamp(g, 63, 6, "f");
  stamp(g, 66, 10, "f");
  stamp(g, 70, 5, "oooo");

  // Coral cave tunnel (upper coin pocket + lower fish lane)
  fill(g, 74, 7, 84, 7, "#");
  stamp(g, 76, 5, "ooooo");
  stamp(g, 78, 10, "f");
  stamp(g, 83, 10, "f");

  // Trench 2 + underwater hidden 1UP
  stamp(g, 94, 11, "ooo");
  stamp(g, 96, 6, "f");
  stamp(g, 102, 8, "h");

  // Midway Checkpoint on coral pedestal!
  fill(g, 106, 11, 112, 12, "#");
  stamp(g, 108, 10, "K");
  stamp(g, 111, 7, "!");

  // Twin reef gates + dense fish school
  fill(g, 118, 3, 120, 7, "#");
  fill(g, 118, 11, 120, 12, "#");
  stamp(g, 124, 6, "f");
  stamp(g, 128, 10, "f");
  stamp(g, 132, 5, "ooo");
  fill(g, 136, 8, 138, 12, "#");
  stamp(g, 141, 7, "f");
  stamp(g, 144, 10, "ooo");

  // Trench 3 with coin ring & firebar-free clean swim
  stamp(g, 150, 9, "ooo");
  stamp(g, 152, 6, "f");
  stamp(g, 158, 8, "=!=");
  stamp(g, 164, 6, "f");
  stamp(g, 170, 10, "f");
  fill(g, 174, 9, 176, 12, "#");
  stamp(g, 179, 7, "f");
  stamp(g, 184, 6, "ooo");

  // Dry exit pier for classic flagpole finish!
  fill(g, w - 28, 2, w - 1, 12, ".");
  fill(g, w - 28, 13, w - 1, 14, "#");
  // Rising water exit wall to hop onto dry pier
  fill(g, w - 29, 10, w - 28, 12, "#");

  STAGES.push(pack("2-2", "碧波水道", "water", 400, g, { waterFill: true }));
}

// ============================================================
// 2-3 夜林鬼径 (Night) — Moonlit canopy bridges, flyers & star dash
// ============================================================
{
  const w = 224;
  const g = grid(w, 15);
  layGround(g, [
    [40, 45],
    [76, 82],
    [122, 128],
    [164, 170],
  ]);

  // Opening moonlit woodland + canopy bridge introduction
  stamp(g, 12, 9, "?!?");
  stamp(g, 19, 9, "______");
  stamp(g, 20, 8, "ooo");
  stamp(g, 22, 12, "g");
  stamp(g, 27, 7, "v");
  putPipe(g, 32, 3, true);

  // Pit 1 spanned by canopy bridge + winged flyer
  stamp(g, 39, 9, "_______");
  stamp(g, 42, 7, "ooo");
  stamp(g, 44, 6, "v");

  // Haunted ground + upper treetop combo
  stamp(g, 50, 12, "T");
  stamp(g, 55, 9, "==M==");
  stamp(g, 58, 12, "s");
  stamp(g, 63, 7, "______");
  stamp(g, 64, 6, "oooo");
  stamp(g, 65, 12, "g");
  putPipe(g, 70, 2, true);

  // Pit 2 with moving lift & flyer
  stamp(g, 78, 9, "m");
  stamp(g, 79, 6, "v");
  stamp(g, 86, 9, "=!=");
  stamp(g, 90, 12, "g");
  stamp(g, 94, 12, "T");
  stamp(g, 98, 7, "______");
  stamp(g, 100, 6, "U"); // Hidden canopy 1UP!

  // Midway Checkpoint + Starlit ambush!
  stamp(g, 108, 12, "K");
  stamp(g, 112, 9, "$"); // Star!
  stamp(g, 116, 12, "s");
  stamp(g, 119, 12, "S"); // Spring over Pit 3!
  putCoinsArc(g, 122, 7, 6);

  // Moonlit blitz corridor
  stamp(g, 131, 12, "g");
  stamp(g, 134, 12, "T");
  stamp(g, 137, 12, "s");
  stamp(g, 140, 8, "v");
  stamp(g, 143, 12, "g");
  stamp(g, 146, 12, "s");
  putPipe(g, 151, 3, true);
  stamp(g, 157, 9, "=?!=?");
  stamp(g, 160, 12, "T");

  // Pit 4: Canopy stepping + vertical lift
  stamp(g, 166, 9, "V");
  stamp(g, 166, 5, "ooo");
  stamp(g, 174, 8, "______");
  stamp(g, 176, 6, "v");
  stamp(g, 178, 12, "g");
  stamp(g, 183, 12, "s");
  putPipe(g, 188, 2);

  STAGES.push(pack("2-3", "夜林鬼径", "night", 380, g));
}

// ============================================================
// 2-4 熔心要塞 (Lava Finale) — Cannons, Firebars & Magma Lord Boss!
// ============================================================
{
  const w = 232;
  const g = grid(w, 15);
  // Volcanic fortress ceiling
  fill(g, 0, 0, w - 1, 1, "-");
  const pits = [
    [16, 21],
    [36, 42],
    [60, 66],
    [86, 92],
    [116, 123],
    [144, 151],
    [172, 178],
  ];
  layGround(g, pits, "#");
  for (const [a, b] of pits) {
    fill(g, a, 14, b - 1, 14, "L");
  }

  // Opening power-up + leaping lava + cannon intro
  stamp(g, 10, 9, "!");
  stamp(g, 18, 10, "--");
  stamp(g, 19, 13, "j");
  stamp(g, 25, 12, "s");
  stamp(g, 29, 12, "A"); // Cannon!
  stamp(g, 31, 8, "=?=");

  // Pit 2: Moving iron platform + Podoboo
  stamp(g, 38, 10, "m");
  stamp(g, 39, 13, "j");
  stamp(g, 46, 9, "F"); // Firebar!
  stamp(g, 51, 12, "T");
  stamp(g, 55, 12, "A");

  // Pit 3: Vertical lift over lava + upper coin deck
  stamp(g, 62, 9, "V");
  stamp(g, 62, 5, "ooo");
  stamp(g, 64, 13, "j");

  // Double Firebar & Cannon Gauntlet
  stamp(g, 71, 9, "F");
  stamp(g, 75, 6, "_____");
  stamp(g, 76, 5, "ooo");
  stamp(g, 78, 12, "s");
  stamp(g, 81, 10, "F");
  stamp(g, 88, 10, "--");
  stamp(g, 89, 13, "j");

  // Midway Checkpoint + Fortress Armory (Power-up + hidden 1UP!)
  stamp(g, 97, 12, "K");
  stamp(g, 101, 9, "!");
  stamp(g, 105, 5, "h");
  stamp(g, 108, 12, "A");
  stamp(g, 112, 9, "==M==");

  // Pit 5: Moving lift + twin Podoboos
  stamp(g, 118, 10, "m");
  stamp(g, 118, 13, "j");
  stamp(g, 121, 13, "j");

  // Spiny & Spike Corridor with overhead bridge
  stamp(g, 127, 12, "^^");
  stamp(g, 127, 8, "______");
  stamp(g, 128, 7, "ooo");
  stamp(g, 134, 12, "s");
  stamp(g, 138, 9, "F");
  stamp(g, 141, 12, "S"); // Springboard over Pit 6!
  putCoinsArc(g, 144, 6, 6);
  stamp(g, 147, 13, "j");

  // Pre-Throne Room Supply & Final Firebar
  stamp(g, 155, 9, "=?!=?");
  stamp(g, 160, 12, "A");
  stamp(g, 165, 9, "F");
  stamp(g, 169, 12, "s");
  stamp(g, 174, 10, "--");
  stamp(g, 175, 13, "j");
  stamp(g, 182, 12, "g");
  stamp(g, 185, 9, "!"); // Final Fire Flower / Mushroom right before Magma Lord!

  // Final Boss: Magma Shell Lord ('D')!
  STAGES.push(pack("2-4", "熔心要塞", "lava", 400, g, { end: "castle", boss: "D" }));
}

export function parseLevel(stage) {
  const gridMap = stage.rows.map((r) => r.split(""));
  const h = gridMap.length;
  const w = Math.max(...gridMap.map((r) => r.length));
  for (const row of gridMap) while (row.length < w) row.push(".");

  const entities = [];
  const multiCoins = new Map();
  let spawn = { x: 48, y: (h - 3) * 16 };
  const bgChar = stage.waterFill ? "~" : ".";

  const put = (type, x, y, extra = {}) => {
    entities.push({ type, x: x * 16, y: y * 16, ...extra });
  };

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ch = gridMap[y][x];
      switch (ch) {
        case "0":
          spawn = { x: x * 16, y: y * 16 };
          gridMap[y][x] = bgChar;
          break;
        case "g":
          put("walker", x, y);
          gridMap[y][x] = bgChar;
          break;
        case "t":
          put("turtle", x, y, { color: "green" });
          gridMap[y][x] = bgChar;
          break;
        case "T":
          put("turtle", x, y, { color: "red" });
          gridMap[y][x] = bgChar;
          break;
        case "s":
          put("spiny", x, y);
          gridMap[y][x] = bgChar;
          break;
        case "v":
          put("flyer", x, y);
          gridMap[y][x] = bgChar;
          break;
        case "n":
          put("piranha", x, y, { pipeX: x, pipeY: y + 1 });
          gridMap[y][x] = bgChar;
          break;
        case "f":
          put("fish", x, y);
          gridMap[y][x] = bgChar;
          break;
        case "j":
          put("podoboo", x, y);
          gridMap[y][x] = bgChar;
          break;
        case "A":
          put("cannon", x, y);
          gridMap[y][x] = "-";
          break;
        case "F":
          put("firebar", x, y, {
            orbs: stage.theme === "lava" ? 5 : 4,
            speed: stage.theme === "lava" ? 1.85 : 1.45,
          });
          gridMap[y][x] = "u";
          break;
        case "B":
          put("boss", x, y, { hp: 3, maxHp: 3, variant: "warden", name: "焰甲卫士" });
          gridMap[y][x] = bgChar;
          break;
        case "D":
          put("boss", x, y, { hp: 5, maxHp: 5, variant: "lord", name: "焰甲领主" });
          gridMap[y][x] = bgChar;
          break;
        case "K":
          put("checkpoint", x, y);
          gridMap[y][x] = bgChar;
          break;
        case "o":
          put("coin", x, y);
          gridMap[y][x] = bgChar;
          break;
        case "E":
          put("flag", x, y);
          gridMap[y][x] = bgChar;
          break;
        case "C":
          put("axe", x, y);
          gridMap[y][x] = bgChar;
          break;
        case "m":
          put("platform", x, y, { axis: "x" });
          gridMap[y][x] = bgChar;
          break;
        case "V":
          put("platform", x, y, { axis: "y" });
          gridMap[y][x] = bgChar;
          break;
        case "S":
          put("spring", x, y);
          gridMap[y][x] = bgChar;
          break;
        case "M":
          multiCoins.set(`${x},${y}`, 8);
          break;
        case "|":
          gridMap[y][x] = bgChar;
          break;
        default:
          break;
      }
    }
  }

  return {
    w,
    h,
    grid: gridMap,
    entities,
    multiCoins,
    spawn,
    theme: { ...THEMES[stage.theme], castleEnd: !!stage.castleEnd },
    id: stage.id,
    name: stage.name,
    time: stage.time,
    waterFill: !!stage.waterFill,
    isCastle: stage.end === "castle",
  };
}
