[![中文](https://img.shields.io/badge/%E4%B8%AD%E6%96%87-5c5348?style=for-the-badge)](./README.zh.md)
[![English](https://img.shields.io/badge/English-c48a3a?style=for-the-badge)](./README.md)

# Game Hub

A web game collection — board games, wizard chess, a Monopoly-style journey, Guangdong mahjong, Hulao Gate, three Broomfield highland cups, a Hong Kong city roam, a drone RTS, three 3D shooters, a fan-style adventure, a Mario-like platformer, and a Dragon Ball fan adventure — served from one static hub for GitHub Pages.

**Live:** https://kwanwaipang.github.io/GameAgent/

Architecture: [ARCHITECTURE.md](./ARCHITECTURE.md).

---

## Games

| Path | Name | Type |
|---|---|---|
| [`games/go/`](./games/go/) | Go | Board |
| [`games/xiangqi/`](./games/xiangqi/) | Chinese Chess | Board |
| [`games/3D_xiangqi/`](./games/3D_xiangqi/) | Chinese Chess 3D | 3D xiangqi |
| [`games/gomoku/`](./games/gomoku/) | Gomoku | Board |
| [`games/junqi/`](./games/junqi/) | Junqi (dark chess) | Board |
| [`games/chess3d/`](./games/chess3d/) | Chess 3D | 3D board |
| [`games/wizard-chess-3d/`](./games/wizard-chess-3d/) | Wizard Chess 3D | Gothic hall |
| [`games/wizard-chess-sanctum/`](./games/wizard-chess-sanctum/) | Wizard Chess 2 | Sanctum |
| [`games/living-chess/`](./games/living-chess/) | Living Chess | 3D living-piece duels |
| [`games/living-chess_chinese_style/`](./games/living-chess_chinese_style/) | Living Chess · Iron & Jade | 3D ancient Chinese warrior chess |
| [`games/monopoly/`](./games/monopoly/) | World Tour | Board game |
| [`games/richera/`](./games/richera/) | Gold City Chronicle | 3D street-market richman |
| [`games/majiang/`](./games/majiang/) | Guangdong Mahjong 3D | 3D table game |
| [`games/fps/`](./games/fps/) | Tactical Assault | 3D FPS, red vs blue |
| [`games/street-duty/`](./games/street-duty/) | Street Duty | Full procedural FPS |
| [`games/sandline/`](./games/sandline/) | Sandline | Tactical round-based FPS |
| [`games/BattleDrones/`](./games/BattleDrones/) | Battle Drones | 3D RTS, single-player |
| [`games/pocket/`](./games/pocket/) | Pocket Adventure | First-person cartoon fan game |
| [`games/Hulao_Gate/`](./games/Hulao_Gate/) | Hulao Gate | Third-person action |
| [`games/broomfield-source/index_kimik3.1pro.html`](./games/broomfield-source/index_kimik3.1pro.html) | Broomfield · Highland Cup · Kimi | Highland flying-sport diorama |
| [`games/broomfield-source/index_sonnet5.5.html`](./games/broomfield-source/index_sonnet5.5.html) | Broomfield · Highland Cup · Sonnet | Highland flying-sport diorama |
| [`games/broomfield-source/index_gpt6.html`](./games/broomfield-source/index_gpt6.html) | Broomfield · Highland Cup · GPT | Highland flying-sport diorama |
| [`games/broomfield-source/index_gemini_neon.html`](./games/broomfield-source/index_gemini_neon.html) | Broomfield · Highland Cup · Gemini | Highland flying-sport diorama |
| [`games/broomfield-source/index_gemini_Carbon.html`](./games/broomfield-source/index_gemini_Carbon.html) | Broomfield · Highland Cup · Carbon | Highland flying-sport diorama |
| [`games/hongkong/`](./games/hongkong/) | Hong Kong Roam | City exploration |
| [`games/redcap/`](./games/redcap/) | Red Cap Quest | Mario-like platformer |
| [`games/Dragon_Ball/`](./games/Dragon_Ball/) | Dragon Ball · Seven-Star Quest | Third-person fan adventure |

- **Wizard Chess** (`wizard-chess-3d`): procedural stone pieces in a Gothic hall. `chess.js` rules, human vs AI, local two-player, and auto-demo. Three.js and chess.js load from a CDN.
- **Wizard Chess 2** (`wizard-chess-sanctum`): a second sanctum with the same chess rules.
- **Living Chess** (`living-chess`): single-page 3D chess vendored from [madebysourasith-sudo/living-chess-game](https://github.com/madebysourasith-sudo/living-chess-game). Medieval armies fight duels and fallen pieces turn to stone beside the board; includes five campaign opponents, AI, local pass-and-play, and play-a-friend by link (~42 MB self-contained page with Three.js r170 bundled).
- **Living Chess · Iron & Jade** (`living-chess_chinese_style`): original ancient Chinese military 3D living-chess edition built for this hub. Jade & Gold Imperial Guard vs Obsidian Iron Legion with articulated warriors, warhorse cavalry, Bagua-casting strategists, fallen terracotta statues, a 5-general campaign with 7 unlockable checkmate finishers, 5-level AI, local 2P, and link play.
- **Chinese Chess 3D** (`3D_xiangqi`): a Xiangqi tabletop (the river board). Take Red, or watch the AIs. This is not Western chess.
- **Tactical Assault** (`fps`): about five per side, assault or mini battle royale, weapon pickups.
- **Street Duty** (`street-duty`): local port of Claude-of-Duty; the player, two allies, and hostile waves. The three shooters do not replace each other.
- **Sandline** (`sandline`): a single-player tactical shooter adapted from sandline-threejs-fps. Desert and snow arenas, eight modes. Soldiers and guns are procedural. No Counter-Strike maps or models.
- **Battle Drones** (`BattleDrones`): a single-player RTS vendored from simonw/battledrones. Skirmish, survival, and operations stay. Online duels, the audio link, and the relay are removed. It keeps its own folder beside the three shooters.
- **Pocket Adventure** (`pocket`): first-person cartoon opening in Pallet Town; choose a starter and meet wild creatures in the grass.
- **Gold City Chronicle** (`richera`): a 3D street market. One die, land, buildings, tools, and visiting gods. Original names; a nod to classic richman boards, not a commercial copy.
- **Guangdong Mahjong 3D** (`majiang`): a 3D Guangdong table. Pung and kong are allowed. A win draws horse tiles. One human against three local AIs. Tile faces are procedural. Three.js loads from a CDN.
- **Hulao Gate** (`Hulao_Gate`): a third-person battlefield. Guan Yu against the western army and Lu Bu. Procedural lamellar armor, the pass, and dusk light. Not a commercial musou copy.
- **Broomfield · Highland Cup** (`broomfield-source`): five single-page highland flying-sport dioramas, listed in the hub Sports section. The Kimi page is a paper-styled pitch; the Sonnet page is a separate camera and control set; the GPT, Gemini, and Carbon pages add day, golden-hour, and night lighting plus a pixel-size slider. The match plays itself, and wind and the golden ball can be changed by hand. Not a commercial Quidditch product.
- **Hong Kong Roam** (`hongkong`): adapted from [Slop New York](https://github.com/mrdoob/slop-newyork). Walk, drive a red taxi, cycle, or fly. Lighting, traffic, and rendering stay with the original simulation; place names, signs, the map, and the taxi are Hong Kong.
- **Red Cap Quest** (`redcap`): eight original procedural stages. A Mario-like tribute, not a Nintendo product, and it does not use official assets or levels.
- **Dragon Ball · Seven-Star Quest** (`Dragon_Ball`): a single-page third-person fan adventure. Play as Son Goku, follow the Dragon Radar, collect seven Dragon Balls, defeat Raditz, and summon Shenron. It is listed in the hub Adventure section. It is not a licensed Dragon Ball product, and it is not released under the root MIT text.

---

## Layout

```
index.html                 # Hub
ARCHITECTURE.md            # Architecture (English)
ARCHITECTURE.zh.md         # 项目架构（中文）
THIRD_PARTY_NOTICES.md     # Third-party notices (English)
THIRD_PARTY_NOTICES.zh.md  # 第三方许可（中文）
css/                       # Hub and shared styles
assets/                    # Shared static assets
games/<name>/              # One folder per game
.github/workflows/pages.yml
```

Conventions:

1. The hub is a Three.js ring gallery plus a card list. Each game owns `games/<name>/index.html`.
2. Most games are static pages and need no build.
3. **Street Duty, Sandline, and Pocket Adventure** commit their Vite output as `index.html` + `assets/`. Pages deploys from the repository root.
4. **Battle Drones** is Vite too, on Node.js 24. `npm run build` writes `dist/`. Actions publishes that directory plus `LICENSE` and `NOTICE`. The repository does not commit `dist/`.

---

## Local preview

### Static hub

```bash
python -m http.server 8080
# open http://localhost:8080
```

### Street Duty / Sandline / Pocket Adventure

```bash
cd games/street-duty && npm ci && npm run dev   # :5173
cd games/sandline && npm ci && npm run dev      # :5191
cd games/pocket && npm ci && npm run dev        # :5174
```

Production build (writes the Pages `index.html` + `assets/`):

```bash
cd games/street-duty && npm run build
cd games/sandline && npm run build
cd games/pocket && npm run build
```

### Battle Drones

Node.js 24. The dev server is Vite's default port 5173.

```bash
cd games/BattleDrones && npm ci && npm run dev
cd games/BattleDrones && npm run build          # writes dist/
```

Details: [Street Duty](./games/street-duty/README.md) · [Sandline](./games/sandline/README.md) · [Pocket Adventure](./games/pocket/README.md) · [Battle Drones](./games/BattleDrones/README.md)

---

## Deploy

[`.github/workflows/pages.yml`](./.github/workflows/pages.yml) on push to `main`:

1. `npm ci && npm run build` for `games/street-duty`, `games/sandline`, and `games/pocket`, plus the Go KataGo bundle
2. On Node.js 24, `npm ci && npm run build` for `games/BattleDrones`, then publish `dist/` with `LICENSE` and `NOTICE`
3. Pack the static site (drop each built game's `src/` / `tools/` and similar dev files)
4. Publish to GitHub Pages

Prefer Settings → Pages → Source: **GitHub Actions**.

If Pages still serves the `main` root directly, the Vite build output for Street Duty, Sandline, and Pocket Adventure must be committed or the live site will miss `assets/`. Battle Drones reaches players through the Actions artifact: its playable files are `dist/`, and that directory is not stored on `main`.

---

## Docs

| Doc | Contents |
|---|---|
| [ARCHITECTURE.md](./ARCHITECTURE.md) | Hub layout, deploy flow, shooters, and the drone RTS |
| [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) | Sources and licenses |
| [games/street-duty/ARCHITECTURE.md](./games/street-duty/ARCHITECTURE.md) | Street Duty engine contract |
| [games/fps/README.md](./games/fps/README.md) | Tactical Assault |
| [games/sandline/README.md](./games/sandline/README.md) | Sandline |
| [games/BattleDrones/README.md](./games/BattleDrones/README.md) | Battle Drones |
| [games/pocket/README.md](./games/pocket/README.md) | Pocket Adventure |
| [games/richera/README.md](./games/richera/README.md) | Gold City Chronicle |
| [games/majiang/README.md](./games/majiang/README.md) | Guangdong Mahjong |
| [games/redcap/README.md](./games/redcap/README.md) | Red Cap Quest |
| [games/Hulao_Gate/README.md](./games/Hulao_Gate/README.md) | Hulao Gate |
| [games/hongkong/README.md](./games/hongkong/README.md) | Hong Kong Roam |
| [games/wizard-chess-3d/README.md](./games/wizard-chess-3d/README.md) | Wizard Chess |

Every guide has **中文 / English** buttons at the top. The highlighted button is the page you are reading.

---

## Copyright and license

Copyright (C) 2026 Kwan Wai-Pang.

Kwan Wai-Pang owns the copyright in the hub and in the original games. Open source means he grants the MIT License in [LICENSE](./LICENSE): others may use, copy, modify, and share that code if they keep this copyright notice and the MIT text. The copyright stays with him.

That grant covers the hub (`index.html`, `css/`, `js/hub-lobby.js`) and these games: Go, Gomoku, Junqi, Tactical Assault, Red Cap Quest, Wizard Chess, Wizard Chess 2, Chinese Chess 3D, Gold City Chronicle, Guangdong Mahjong, and Hulao Gate. Hulao Gate is listed in the hub Action section.

Games written by other people stay under their copyright. The root MIT text does not replace their licenses:

| Game | Copyright that stays | License |
|---|---|---|
| Chinese Chess | liwei | MIT |
| World Tour | Human Sean; hub adaptation by Kwan Wai-Pang | ISC |
| Street Duty | mshumer; hub adaptation by Kwan Wai-Pang | MIT |
| Pocket Adventure | Paulius; hub adaptation by Kwan Wai-Pang | MIT |
| Sandline | authors of sandline-threejs-fps; hub adaptation by Kwan Wai-Pang | MIT |
| Chess 3D | the Chess3D authors | GPL-3.0 |
| Hong Kong Roam | Mr.doob and the slop-hongkong authors; hub adaptation by Kwan Wai-Pang | MIT for the code; map data is ODbL |
| Battle Drones | Simon Willison and the upstream authors; single-player adaptation by Kwan Wai-Pang | Apache-2.0 |
| Living Chess | madebysourasith-sudo; hub return-link adaptation by Kwan Wai-Pang | No separate upstream license file (not covered by root MIT); bundled Three.js r170 is MIT |

Libraries such as Three.js and chess.js, and the CC0 Kenney board-game assets, keep their own terms. Inside Go, weekly problems at levels 4–9 are CC BY-NC-SA 4.0, so that part of `games/go/` is not in the MIT grant. `games/Dragon_Ball/` is listed in the hub Adventure section, but it remains a private fan page and is not released under this MIT text. The full list is [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
