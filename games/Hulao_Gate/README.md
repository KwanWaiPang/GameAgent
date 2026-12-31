[![中文](https://img.shields.io/badge/%E4%B8%AD%E6%96%87-5c5348?style=for-the-badge)](./README.zh.md)
[![English](https://img.shields.io/badge/English-c48a3a?style=for-the-badge)](./README.md)

# Hulao Gate (虎牢关)

Copyright (C) 2026 Kwan Wai-Pang. Original code and repository-authored 3D character assets in this folder are released under the MIT License at the repository root ([`LICENSE`](../../LICENSE)).

An original Three.js third-person 3D action game inspired by the Hulao Pass battle in *Romance of the Three Kingdoms*. Players take the role of Guan Yu wielding the Green Dragon Crescent Blade against the Xiliang Vanguard, Heavy Ironclad Elites, and finally Lu Bu at dusk before Hulao Fortress. It is an independent creation and does not use trademarks, models, textures, or audio from commercial *Dynasty Warriors* games.

## Play

Static ES module architecture — no npm build step or bundler required. Served on GitHub Pages at:

https://kwanwaipang.github.io/GameAgent/games/Hulao_Gate/

Three.js `0.160.1` loads via `importmap` from jsDelivr. Run locally over HTTP (not `file://`):

```bash
python3 -m http.server 8000
```

## Controls

| Action | Desktop | Mobile / Touch |
|---|---|---|
| Move | `WASD` / Arrow keys | Virtual joystick (bottom-left) |
| Sprint | `Shift` | Full joystick deflection |
| Camera | Drag mouse | Drag right side of screen |
| Zoom | Mouse wheel | Automatic combat framing |
| 3-Hit Light Combo | `J` / Left click (`横江斩 → 回风斩 → 青龙摆尾`) | `斩` |
| Armor-Breaking Heavy / Combo Finisher | `K` / Right click (`春秋重劈` / after Light: `破军斩`) | `重` |
| Musou Ultimate | `Q` (costs 50 Musou: `青龙偃月 · 千军辟易`) | `无双` |
| Dodge (Perfect Dodge bonus) | `Space` | `闪` |
| Perfect Parry & Riposte | `F` (`横刀破招`, empowers next attack `1.45×`) | `挡` |
| Target Lock-on | `Tab` | `锁` |
| Quality Preset | Top-right `画质: 高/中/低` or `?q=high\|medium\|low` | Top-right `画质` |
| Pause | `Esc` | Top-right `Ⅱ` |

## Key Features

- **Rigged Skinned GLB Characters + Articulated Fallback**: Ships four repository-authored, MIT-licensed glTF 2.0 `.glb` models (`guanyu.glb`, `lubu.glb`, `soldier.glb`, `elite.glb`) built deterministically via `tools/build-characters.py`. Each model embeds a 16-tile PBR atlas (`baseColor`, `metallicRoughness`, `normal`) into a single `SkinnedMesh` draw call driven by a 26-joint skeleton (including beard, twin pheasant plumes, cape, and `WeaponTip` socket) and 13–16 skeletal animation clips. Automatically falls back to articulated procedural warriors (`warrior-model.js`) if GLB loading is unavailable.
- **Fluid Weighty Combat**: Distinct 3-stage light combo, `Light → Heavy` combo finisher with vertical knock-up (`击飞`), 3-wave hurricane Musou ultimate, Perfect Dodge slow-mo (`极限闪避`), and Perfect Parry (`完美格挡`) granting Riposte criticals and Boss posture damage.
- **Tactical Enemy AI & Multi-Phase Lu Bu Boss Fight**: Outer troops spread into flanking surround rings while Xiliang Heavy Ironclad Elites guard frontal light strikes until broken. Lu Bu wields a 5-move kit (`飞将突刺`, `横扫千军`, `方天裂地`, gap-closing `天崩跃斩`, and Phase-2 2-hit `鬼神横扫` chains), awakens at `≤ 55%` HP (`鬼神觉醒`), and features a Posture / Stagger break system (`架势破防`).
- **Epic Dusk Fortress & Scalable Performance**: Han-dynasty double-eave Hulao Gatehouse, battered rammed-earth ramparts, canyon cliffs, iron siege braziers, beacon smoke, and instanced pines, grass, boulders, chevaux-de-frise barricades, and fallen polearms. Pooled `InstancedMesh` sparks/dust and 3D tapered crescent blade waves ensure zero per-hit GPU allocations across High / Medium / Low quality presets.
- **Procedural Web Audio Foley**: Real-time synthesized blade whooshes, forged-steel parry clashes, armor poise clanks, footsteps, war-drums, bronze horns, and dusk wind ambience (`battle-audio.js`).

## Architecture & Files

```text
index.html                  Entry HTML, Three Kingdoms HUD, pause & battle report screens
style.css                   Responsive desktop/mobile styling & traditional lacquer/gold theme
game.js                     Main simulation loop, scene builder, combat controller & quality manager
character-assets.js         GLB loader, SkeletonUtils cloner, AnimationMixer state machine & sockets
warrior-model.js            Articulated procedural warrior fallback & memory disposal
combat-director.js          Stateless strike contracts, surround AI, elite poise & boss posture rules
combat-effects.js           Pooled InstancedMesh sparks/dust, 3D crescent trails, shockwaves & glints
battle-audio.js             Procedural Web Audio synthesizer for combat foley, drums & ambience
battlefield-detail.js       PBR masonry/timber/tile maps, instanced grass, barricades & peaks
camera-physics.js           Obstacle line-of-sight avoidance, ground clearance & zoom damping
procedural-maps.js          Deterministic canvas albedo & tangent-space normal map generator
assets/characters/          manifest.json + MIT-licensed rigged GLBs (guanyu, lubu, soldier, elite)
tools/build-characters.py   Deterministic Python glTF 2.0 character & animation compiler
```

## Verification

```bash
node --check games/Hulao_Gate/game.js
node --test games/Hulao_Gate/camera-physics.test.mjs games/Hulao_Gate/character-assets.test.mjs games/Hulao_Gate/combat-director.test.mjs
node games/Hulao_Gate/visuals.test.mjs
```
