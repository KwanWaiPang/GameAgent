[![中文](https://img.shields.io/badge/%E4%B8%AD%E6%96%87-c48a3a?style=for-the-badge)](./README.zh.md)
[![English](https://img.shields.io/badge/English-5c5348?style=for-the-badge)](./README.md)

# 虎牢关 (Hulao Gate)

版权所有 (C) 2026 Kwan Wai-Pang。本目录原创代码与仓库自研生成的三维角色模型均适用仓库根目录 MIT 许可（[`LICENSE`](../../LICENSE)）。

基于 Three.js 0.160.1 开发的原创三国题材第三人称 3D 动作游戏，取材自《三国演义》虎牢关之战。玩家扮演关羽，手执青龙偃月刀，在残阳暮色下的虎牢雄关迎战西凉前锋与铁甲精锐，最终决战飞将吕布。本项目为独立原创作品，未使用任何商业无双游戏的商标、模型、贴图或音频资产。

## 在线与本地运行

纯静态 ES Module 架构，无需 npm 或打包构建工具。GitHub Pages 地址：

https://kwanwaipang.github.io/GameAgent/games/Hulao_Gate/

本地调试请通过 HTTP 服务访问（请勿直接双击 `file://`）：

```bash
python3 -m http.server 8000
```

## 操作键位

| 动作 | 桌面端（键鼠） | 移动端（触屏） |
|---|---|---|
| 移动 | `WASD` / 方向键 | 左下虚拟摇杆 |
| 疾奔 | `Shift` | 摇杆推到底 |
| 视角旋转 | 按住鼠标拖动 | 右侧空白区滑动 |
| 镜头缩放 | 鼠标滚轮 | 战斗智能构图 |
| 三段轻击连斩 | `J` / 左键单击（`横江斩 → 回风斩 → 青龙摆尾`） | `斩` |
| 破甲重劈 / 连段终结 | `K` / 右键（`春秋重劈`，轻击后衔接触发`破军裂地斩`） | `重` |
| 无双奥义 | `Q`（消耗 50 无双：`青龙偃月 · 千军辟易`） | `无双` |
| 踏步闪避（含极限闪避） | `Space` | `闪` |
| 完美格挡与破招反击 | `F`（`横刀破招`，成功后下次攻击 `1.45×` 暴击） | `挡` |
| 目标锁定切换 | `Tab` | `锁` |
| 画质切换 | 右上角 `画质: 高/中/低` 或 URL `?q=high\|medium\|low` | 右上角 `画质` |
| 暂停菜单 | `Esc` | 右上角 `Ⅱ` |

## 核心特性

- **三国骨骼 GLB 角色与关节程序化双轨机制**：内置 4 套由 `tools/build-characters.py` 确定性编译生成的原创 MIT 授权 glTF 2.0 骨骼蒙皮模型（`guanyu.glb` 关羽、`lubu.glb` 吕布、`soldier.glb` 西凉前锋、`elite.glb` 西凉铁甲精锐）。每个角色内嵌 16 宫格 PBR 贴图图集（基础色、金属粗糙度、切线法线），合并为 **单次 `SkinnedMesh` Draw Call**，配备 26 根骨骼（含长髯、双翎雉尾、披风及 `WeaponTip` 刀尖挂点）与 13–16 段骨骼关键帧动画；通过 `SkeletonUtils.clone` 共享网格与材质，若资源离线则无缝回退至带肘膝关节的程序化武将模型。
- **扎实爽快的冷兵器战斗与打击反馈**：差异化三段轻击、轻重衔接破军终结技、三段飓风+裂地终结的多段无双技、极限闪避子弹时间回气、完美格挡金铁交鸣与破招蓄势增益；配合三维倾斜渐变月牙刀光、速度方向拉伸金属火花、黄土扬尘、震地波环与敌人垂直击飞坠地物理。
- **协同包围 AI 与吕布多阶段破势 Boss 战**：外围敌军自动散开为环绕游走阵型，避免机械重叠排队；西凉铁甲精锐具备正面轻击霸体，需用三段终结、重劈、完美格挡或绕背击破。吕布拥有五种高辨识度招式（`飞将突刺`、`横扫千军`、内圈安全的 `方天裂地`、远距突进 `天崩跃斩` 及二阶段 `鬼神横扫` 二连击），55% 血量以下触发 `鬼神觉醒` 咆哮震退，并引入 `架势槽` 破防机制。
- **史诗暮色虎牢关城与高/中/低画质分级**：汉代重檐飞檐城楼、收分夯土城墙、朱漆铜钉城门、两侧峡谷峭壁、铁火盆、角楼狼烟，以及全面 `InstancedMesh` 批量化的松林、荒草、乱石、鹿角拒马防线与“折戟沉沙”古战场遗迹。支持高、中、低三档画质实时切换与零泄漏特效对象池。
- **Web Audio 程序化战场音效**：无需外部音频下载，实时合成刀戟挥砍风声、甲胄碰撞、完美格挡金铁共鸣、脚步、开阵战鼓号角、吕布觉醒怒吼及战场风声环境音。

## 本地自动化检查

```bash
node --experimental-default-type=module --check games/Hulao_Gate/game.js
node --experimental-default-type=module --test games/Hulao_Gate/camera-physics.test.mjs games/Hulao_Gate/character-assets.test.mjs games/Hulao_Gate/combat-director.test.mjs
node --experimental-default-type=module games/Hulao_Gate/visuals.test.mjs
```

调试面板可通过浏览器控制台调用 `window.__HULAO_READY__` 与 `window.__HULAO_STATE__()` 查看实时波次、Draw Calls、三角面数、显存几何体/贴图数与骨骼角色挂载状态。
