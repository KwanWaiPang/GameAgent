[![中文](https://img.shields.io/badge/%E4%B8%AD%E6%96%87-c48a3a?style=for-the-badge)](./THIRD_PARTY_NOTICES.zh.md)
[![English](https://img.shields.io/badge/English-5c5348?style=for-the-badge)](./THIRD_PARTY_NOTICES.md)

# 第三方组件说明

本仓库「游戏馆」聚合多个开源实现，并在统一界面下适配。英文版见页顶按钮。

---

## 中国象棋（`games/xiangqi/`）

- 来源：[中国象棋 in HTML5](https://github.com/KwanWaiPang/Chess/tree/master/Chinese_Chess)（原作：一叶孤舟 / itlwei）
- 许可证：MIT（`games/xiangqi/LICENSE`）

## 巫师棋 2（`games/wizard-chess-sanctum/`）

- 来源：本目录独立程序化场景与棋子
- 规则库：[chess.js](https://github.com/jhlywa/chess.js) 1.4.0（BSD-2-Clause），运行时经 jsDelivr 加载
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) r180（MIT），运行时经 jsDelivr 加载

## 国际象棋 · Living Chess（`games/living-chess/`）

- 来源：[madebysourasith-sudo/living-chess-game](https://github.com/madebysourasith-sudo/living-chess-game)（在线版：<https://madebysourasith-sudo.github.io/living-chess-game/>），修订 `be851f45778f230055d5acb3b7ca1eb2d3e14e91`
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) r170（MIT），已随单页内嵌（版权声明保留在 `games/living-chess/index.html` 内）
- 说明：完整引入上游单页源码与预览图，已接入大厅「棋类」分类；返回游戏馆链接与页面元信息为馆内适配。上游仓库未附带独立开源许可文件，原作版权归 madebysourasith-sudo，不适用仓库根目录 MIT 许可

## 国际象棋 · 铁甲风云（`games/living-chess_chinese_style/`）

- 来源：本仓库原创中国古代军人风格程序化 3D 国际象棋（参考 Living Chess 玩法结构独立编写）
- 许可证：MIT（仓库根目录 [`LICENSE`](./LICENSE)）
- 规则库：[chess.js](https://github.com/jhlywa/chess.js) 1.4.0（BSD-2-Clause），运行时经 jsDelivr 加载
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) r160（MIT），含 `OrbitControls`，运行时经 jsDelivr 加载

## 中国象棋 · 3D（`games/3D_xiangqi/`）

- 来源：本目录原创规则与立体沙盘
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) r160（MIT），运行时经 cdnjs 加载
- 说明：楚河汉界规则（九宫、马腿、炮架、将死等），不是国际象棋

## 巫师棋 · 3D（`games/wizard-chess-3d/`）

- 来源：本仓库原创程序化场景与棋子
- 规则库：[chess.js](https://github.com/jhlywa/chess.js) 1.4.0（BSD-2-Clause），运行时经 jsDelivr 加载
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) r160（MIT），含 `OrbitControls`，运行时经 jsDelivr 加载
- 说明：哥特圣殿风格为原创实现，不包含参考站的专有模型或贴图。纯静态页，游玩时需要联网

## 国际象棋 3D（`games/chess3d/`）

- 来源：[FrenchYann/Chess3D](https://github.com/FrenchYann/Chess3D)
- AI：[Garbochess-JS](https://github.com/glinscott/Garbochess-JS)
- 许可证：GNU GPL v3（`games/chess3d/LICENSE.md`）
- 说明：修改与再分发需遵守 GPL

## 围棋（`games/go/`）

- 对局引擎与分级 AI：本仓库原创
- KataGo 浏览器档：
  - 引擎移植自 [Web KaTrain](https://github.com/Sir-Teo/web-katrain)（MIT），其中的神经网络前向与搜索来自 [KataGo](https://github.com/lightvector/KataGo)（MIT）
  - 模型 `g170-b6c96-s175395328-d26788732`，KataGo 仓库公开的测试用小网络
- 练习题一到三级：馆内原创（已加厚，含多手练习）
- 每周一题（解题四到九级）：
  - 作者：安永吉（八段）与 David Ormerod，Go Game Guru
  - 来源：[gogameguru/go-problems](https://github.com/gogameguru/go-problems)
  - 许可证：[CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/)
  - 说明：抽出标成 Correct 的正解，改成中文目标和对战练习。这是改编，不是原谱全文。仅供非商业使用
- 古典解题（十级起）与官子（公有领域）：
  - 碁经众妙（林元美，1812）。正解谱转录见 [u-go.net classical problems](https://www.u-go.net/classic/)（Ulrich Goertz；底稿来自 Flygo，经许可再分发）
  - 玄玄棋经（严德甫、晏天章，约 1349）。SGF 由 Jean-Pierre Vesinet 整理，经 u-go.net 发布
  - 玄览。谱面转录 Flygo → u-go.net
  - 官子谱。谱面转录 Flygo → u-go.net
- 未收录：101 围棋网、goproblems.com，以及赵治勋、李昌镐的现代题集。这些题目不能再分发
- 说明：tsumego.tasuki.org 的公有领域棋形（发阳论等）曾以无正解、只可观看的形式试收；因无法自动核对，已从分级解题撤下。阅读工具 `games/go/tools/tsumego-read.mjs` 仍保留，但 `problems.js` 不再导入
- 19 路经典全谱为公有领域，由 Andries Brouwer（CWI）汇集。他声明不主张权利，并认为这些对局属于公有领域：<https://homepages.cwi.nl/~aeb/go/games/>
  - 当湖十局（范西屏、施襄夏，1739）、施襄夏对程兰如、徐星友对程兰如、烂柯，以及唐宋对局
  - 秀策耳赤之局（1846）与御城棋；对太田雄藏、对海老泽健造、对村濑秀甫
  - 本因坊道策御城棋、本因坊秀伯御城棋、本因坊丈和名局（1835，对赤星因彻）

## 大富翁 · 世界之旅（`games/monopoly/`）

- 玩法骨架参考：[HumanSean/javascript-monopoly](https://github.com/HumanSean/javascript-monopoly)（ISC）
- 许可：ISC（`games/monopoly/LICENSE`）
- 说明：实体棋「世界之旅」式环线；城市与界面为游戏馆原创配置，不是商业大富翁产品的官方地图
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) r180（MIT），含 `OrbitControls`、`RoundedBoxGeometry`、`RoomEnvironment`，运行时经 jsDelivr 加载

## 大富翁 · 街市（`games/richera/`）

- 来源：本仓库原创
- 许可证：MIT（仓库根目录 [`LICENSE`](./LICENSE)）
- 说明：三维街市沙盘。玩法致敬经典富翁类棋（单骰、买地盖楼、道具、钱庄、神仙），地名、人物、牌面与画面均为原创，不是商业作品的地图、角色或文案复刻
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) r180（MIT），含 `OrbitControls`，运行时经 jsDelivr 加载
- 骰子、棋子和音效：[Kenney Board Game Pack](https://kenney.nl/assets/boardgame-pack)（CC0），见 `games/richera/assets/kenney/license.txt`

## 射击 · 红蓝对战（`games/fps/`）

- 渲染库：[Three.js](https://github.com/mrdoob/three.js) r160（MIT）
- 指针锁定：Three.js examples `PointerLockControls`（MIT）
- 枪声素材：基于维基共享资源「9 mm gunshot-mike-koenig-123.wav」（CC BY-SA 4.0）；换弹片段改编自 [Mixkit](https://mixkit.co/free-sound-effects/)
- 玩法、场景、AK 第一人称模型与角色：本仓库原创

## 射击 · 沙漠（`games/sandline/`）

- 来源：[xilinnihao-afk/sandline-threejs-fps](https://github.com/xilinnihao-afk/sandline-threejs-fps) 0.39
- 许可证：MIT（`games/sandline/LICENSE`）
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) 0.180.0（MIT）
- 物理：[Rapier](https://github.com/dimforge/rapier) `@dimforge/rapier3d-compat`（Apache-2.0），仅用于第一人称摄像机代理
- 说明：游戏目录使用上游客户端、界面、程序化枪械，以及沙漠旧城和雪地竞技场。未随源码发行的 Counter-Strike / Valve 地图、角色、经典手臂和音频没有纳入。缺少人物模型时使用程序化士兵。原作者版权声明保留在 `games/sandline/LICENSE`。

## 无人机战争（`games/BattleDrones/`）

- 来源：[simonw/battledrones](https://github.com/simonw/battledrones)，修订 `ca4f13b36013e1980289046e731a295d2bf02a3e`
- 许可证：Apache-2.0（`games/BattleDrones/LICENSE`）
- 署名：`games/BattleDrones/NOTICE`。上游作者包括 Simon Willison。馆内单机改编为 Kwan Wai-Pang，2026
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) 0.185.1（MIT）
- 说明：在线对战、四人房间、声波链路和中继已去掉。遭遇战、生存、战役、AI、地图、美术和音效保留。根目录 MIT 文本不能把这个目录改成 MIT

## 射击 · 城市（`games/street-duty/`）

- 来源：[mshumer/Claude-of-Duty](https://github.com/mshumer/Claude-of-Duty)
- 许可证：MIT（`games/street-duty/LICENSE`）
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) r180（MIT）
- 说明：游戏馆以独立入口本地完整落地（Vite + `src/`，不是外链或 iframe）。中文标题、暂停菜单、大厅返回、队友与突击导演为适配层。原作者版权声明保持不变

## 神奇宝贝（`games/pocket/`）

- 来源：[PauliusOS/pallet-town-3d](https://github.com/PauliusOS/pallet-town-3d)
- 许可证：MIT（`games/pocket/LICENSE`）
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) r185（MIT）
- 说明：第一人称 3D 卡通粉丝向。中文界面、游戏馆入口与 Pages 打包为适配层。宝可梦为权利方商标，本页为非官方粉丝向

## 平台跳跃（`games/redcap/`）

- 来源：本仓库原创
- 许可证：MIT（仓库根目录 [`LICENSE`](./LICENSE)）
- 说明：网页平台跳跃。角色「阿砖」、关卡与全部像素图、音效均为程序生成的原创素材。玩法向超级马里奥系列致敬，不是任天堂产品，未使用任天堂精灵、音乐或关卡拷贝

## 广东麻将 · 3D（`games/majiang/`）

- 来源：本目录原创规则、程序化牌面与立体牌桌
- 许可证：MIT（仓库根目录 [`LICENSE`](./LICENSE)）
- 版权：Kwan Wai-Pang
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) r128（MIT），运行时经 cdnjs 加载
- 界面：[Tailwind CSS](https://tailwindcss.com/)（MIT），运行时经官方 CDN 加载
- 说明：已接入大厅「桌游」分类。返回游戏馆的链接是馆内适配。广东推倒胡规则，含碰杠、胡牌与买马

## 五子棋（`games/gomoku/`）与军棋（`games/junqi/`）

- 来源：本仓库原创
- 许可证：MIT（仓库根目录 [`LICENSE`](./LICENSE)）
- 版权：Kwan Wai-Pang

## 香港漫游（`games/hongkong/`）

- 来源：[mrdoob/slop-newyork](https://github.com/mrdoob/slop-newyork)，香港街道数据来自 [keithligh/slop-hongkong](https://github.com/keithligh/slop-hongkong)
- 许可证：MIT（`games/hongkong/LICENSE`）
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) 开发分支（MIT），运行时经 jsDelivr 加载 WebGPU / TSL 构建
- 地理数据：地政总署与 © OpenStreetMap 贡献者（ODbL）。详细范围是香港岛、九龙和维多利亚港
- 说明：已接入大厅「城市」分类。返回游戏馆的链接是馆内适配。没有单体模型时楼宇由街道数据挤出

## 高地杯（`games/broomfield-source/`）

- 来源：本目录的单页实现。大厅「运动」分类接入 `index_kimik3.1pro.html`、`index_sonnet5.5.html`、`index_gpt6.html`、`index_gemini_neon.html` 与 `index_gemini_Carbon.html`
- Kimi 页内嵌 [Three.js](https://github.com/mrdoob/three.js) r160（MIT），版权声明保留在该文件内
- Sonnet 页使用自写 WebGL，不加载 Three.js
- GPT 页内嵌 Three.js（MIT），版权声明保留在该文件内
- Gemini 页内嵌 Three.js（MIT），版权声明保留在该文件内
- Carbon 页内嵌 Three.js r180（MIT），版权声明保留在该文件内
- 说明：高地飞行球赛沙盘，不是商业魁地奇产品。返回游戏馆的链接是馆内适配

## 虎牢关（`games/Hulao_Gate/`）

- 来源：本仓库原创。已接入大厅「动作」分类。
- 许可证：MIT（仓库根目录 [`LICENSE`](./LICENSE)）
- 版权：Kwan Wai-Pang
- 渲染库：[Three.js](https://github.com/mrdoob/three.js) r160（MIT），运行时经 jsDelivr 加载
- 说明：原创第三人称动作游戏，取材虎牢关传说。不是商业无双游戏的复制品，未使用其商标、美术、模型、音乐或素材。

## 龙珠同人页（`games/Dragon_Ball/`）

- 已接入大厅「冒险」分类。页面仍标了 `noindex`，标题写明是私人同人版。返回游戏馆的链接是馆内适配。
- 不适用根目录 MIT。版权仍归 Kwan Wai-Pang，本文件不把这个目录当作开源代码提供。
- 这是同人作品，不是获授权的龙珠产品。

---

本仓库为聚合：大厅与原创静态页为 MIT；各子目录若自带许可则从其许可。`games/chess3d/` 为 **GPL-3.0**，`games/BattleDrones/` 为 **Apache-2.0**。根目录 MIT 文本不能改掉这两个目录的许可证。围棋每周一题（四到九级）为 CC BY-NC-SA 4.0。香港漫游中的 OpenStreetMap 数据仍为 ODbL。
