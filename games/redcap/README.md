[![中文](https://img.shields.io/badge/%E4%B8%AD%E6%96%87-5c5348?style=for-the-badge)](./README.zh.md)
[![English](https://img.shields.io/badge/English-c48a3a?style=for-the-badge)](./README.md)

# Redcap (Platformer)

An original pixel-art browser platformer in the GameAgent Adventure hub: [`games/redcap/`](./).

Inspired by classic NES platformers with modern indie game feel: speed-scaled run & jump, coyote time, jump buffering, corner correction, dynamic Mushroom/Fire Flower blocks, multi-coin & hidden 1UP blocks, stomp & shell-bowling combos, midway checkpoints, rotating firebars, castle bosses with collapsing bridge finales, and a 4-channel Web Audio chiptune synthesizer. All sprites, music, and eight stages are 100% original tribute work—not a Nintendo product.

License: MIT, see [`LICENSE`](../../LICENSE) at the repository root.

The hero is **Azhuan (阿砖)**. Eight worlds: Grassland (`1-1`), Brick Cavern (`1-2`), Cloud Runway (`1-3`), Stonefire Castle (`1-4`), Frostfield (`2-1`), Azure Waterway (`2-2`), Moonlit Forest (`2-3`), and Magma Keep (`2-4`).

## Controls

| Key / Touch | Action |
|---|---|
| ← → / A D · Virtual `◀` `▶` | Move (and select stage on Title) |
| ↓ / S · Virtual `▼` | Crouch (Big / Fire form) |
| Z / Space / K / ↑ · Virtual `A` | Jump (hold for higher · tap to swim) |
| X / J / Shift · Virtual `B` | Sprint; shoot fireballs in Fire form |
| P / Esc · Topbar Pause | Pause menu |
| M · Topbar Audio | Cycle audio (Full / SFX only / Mute) |
| F · Topbar Fullscreen | Toggle fullscreen pixel-perfect view |

## Run & Test

Pure static ES modules, no build required:

```bash
python3 -m http.server 8080
# open http://localhost:8080/games/redcap/
```

Automated tests (Node 22+):

```bash
node --experimental-default-type=module --test games/redcap/js/fit.test.js games/redcap/js/engine.test.js
```
