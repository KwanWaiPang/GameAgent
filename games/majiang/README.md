[![中文](https://img.shields.io/badge/%E4%B8%AD%E6%96%87-5c5348?style=for-the-badge)](./README.zh.md)
[![English](https://img.shields.io/badge/English-c48a3a?style=for-the-badge)](./README.md)

# Guangdong Mahjong 3D

A 3D Guangdong mahjong table in the Game Hub. One `index.html` page. Tile faces are drawn on canvas, and the table is rendered with Three.js.

## Play

- 136 tiles: characters, dots, bamboo, and honors
- Guangdong play: pung, kong, self-draw, and discard wins
- Self-draw, discard win, rob-kong, and kong-flower wins
- Fans include chicken hand, all pungs, mixed one suit, pure one suit, seven pairs, and thirteen orphans
- After a win, four horse tiles are drawn. 1, 5, 9, East, and Red Dragon count as hits
- One human against three local AIs. Hover a tile to lift it, click to see waits, click again to discard

## Local run

Start a static server at the repository root and open `/games/majiang/`.

```bash
python -m http.server 8080
```

Three.js r128 and Tailwind load from a CDN, so the first open needs a network.

## Controls

- Click to select, click again or double-click to discard
- Drag empty table space to nudge the camera
- Top-right buttons switch camera, sound, rules, and restart
- The hub link returns to the Game Hub
