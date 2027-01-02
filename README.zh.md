[![中文](https://img.shields.io/badge/%E4%B8%AD%E6%96%87-c48a3a?style=for-the-badge)](./README.zh.md)
[![English](https://img.shields.io/badge/English-5c5348?style=for-the-badge)](./README.md)

# 游戏馆

中文网页游戏集合：棋类、巫师棋、大富翁、麻将、虎牢关、高地杯、香港漫游、无人机战争、射击、神奇宝贝、平台跳跃与龙珠冒险。统一大厅入口，纯前端运行，可部署到 GitHub Pages。

**在线地址：** https://kwanwaipang.github.io/GameAgent/

更完整的架构说明见 [ARCHITECTURE.zh.md](./ARCHITECTURE.zh.md)。

---

## 馆内游戏

| 路径 | 名称 | 类型 |
|---|---|---|
| [`games/go/`](./games/go/) | 围棋 | 棋类 |
| [`games/xiangqi/`](./games/xiangqi/) | 中国象棋 | 棋类 |
| [`games/3D_xiangqi/`](./games/3D_xiangqi/) | 中国象棋 · 3D | 3D 棋类（楚河汉界） |
| [`games/gomoku/`](./games/gomoku/) | 五子棋 | 棋类 |
| [`games/junqi/`](./games/junqi/) | 军棋 | 棋类 |
| [`games/chess3d/`](./games/chess3d/) | 国际象棋 · 3D | 3D 棋类 |
| [`games/wizard-chess-3d/`](./games/wizard-chess-3d/) | 巫师棋 · 3D | 3D 棋类（哥特圣殿） |
| [`games/wizard-chess-sanctum/`](./games/wizard-chess-sanctum/) | 巫师棋 2 | 3D 棋类（圣殿） |
| [`games/living-chess/`](./games/living-chess/) | 国际象棋 · Living Chess | 3D 棋类（中世纪决斗） |
| [`games/living-chess_chinese_style/`](./games/living-chess_chinese_style/) | 国际象棋 · 铁甲风云 | 3D 棋类（中国古风） |
| [`games/monopoly/`](./games/monopoly/) | 大富翁 · 世界之旅 | 桌游 |
| [`games/richera/`](./games/richera/) | 大富翁 · 街市 | 桌游（3D 街市沙盘） |
| [`games/majiang/`](./games/majiang/) | 广东麻将 · 3D | 桌游（3D 推倒胡） |
| [`games/fps/`](./games/fps/) | 射击 · 红蓝对战 | 3D FPS（红蓝对抗） |
| [`games/street-duty/`](./games/street-duty/) | 射击 · 城市 | 3D FPS（全程序化街战） |
| [`games/sandline/`](./games/sandline/) | 射击 · 沙漠 | 3D FPS（战术回合） |
| [`games/BattleDrones/`](./games/BattleDrones/) | 无人机战争 | 3D 即时战略（单机） |
| [`games/pocket/`](./games/pocket/) | 神奇宝贝 | 第一人称 3D 卡通粉丝向开局 |
| [`games/Hulao_Gate/`](./games/Hulao_Gate/) | 虎牢关 | 第三人称动作 |
| [`games/broomfield-source/index_kimik3.1pro.html`](./games/broomfield-source/index_kimik3.1pro.html) | 高地杯 · Kimi | 高地飞行球赛沙盘 |
| [`games/broomfield-source/index_sonnet5.5.html`](./games/broomfield-source/index_sonnet5.5.html) | 高地杯 · Sonnet | 高地飞行球赛沙盘 |
| [`games/broomfield-source/index_gpt6.html`](./games/broomfield-source/index_gpt6.html) | 高地杯 · GPT | 高地飞行球赛沙盘 |
| [`games/broomfield-source/index_gemini_neon.html`](./games/broomfield-source/index_gemini_neon.html) | 高地杯 · Gemini | 高地飞行球赛沙盘 |
| [`games/broomfield-source/index_gemini_Carbon.html`](./games/broomfield-source/index_gemini_Carbon.html) | 高地杯 · Carbon | 高地飞行球赛沙盘 |
| [`games/hongkong/`](./games/hongkong/) | 香港漫游 | 城市探索 |
| [`games/redcap/`](./games/redcap/) | 平台跳跃 | 网页平台跳跃（马里奥式致敬） |
| [`games/Dragon_Ball/`](./games/Dragon_Ball/) | 龙珠冒险 | 第三人称同人冒险 |

- **巫师棋 · 3D**（`wizard-chess-3d`）：哥特圣殿中的程序化石甲棋子；`chess.js` 规则，人机 / 本地双人 / 自动演示。运行时从 CDN 加载 Three.js 与 chess.js。
- **巫师棋 2**（`wizard-chess-sanctum`）：另一座圣殿式巫师棋，同样使用国际象棋规则。
- **国际象棋 · Living Chess**（`living-chess`）：源自 [madebysourasith-sudo/living-chess-game](https://github.com/madebysourasith-sudo/living-chess-game) 的单页 3D 国际象棋。中世纪双军捉对厮杀，战败棋子化作石像立于棋盘旁；支持五位战役对手、AI、同屏双人与发链接联机（内置全部资源与 Three.js r170，首次加载约 42 MB）。
- **国际象棋 · 铁甲风云**（`living-chess_chinese_style`）：本仓库原创的中国古代军人风格 3D 国际象棋。白玉金甲军对阵玄铁赤焰军，含步卒、战马铁骑、八卦军师、城垛陌刀重甲、凤冠女帅与十二旒冕冠帝王，支持阵前单挑、战败化陶俑、五关名将战役解锁七种终局绝杀、五档 AI、同屏双人与链接联机。
- **中国象棋 · 3D**（`3D_xiangqi`）：楚河汉界立体沙盘，可接管红方或观看 AI 对弈。
- **射击 · 红蓝对战**（`fps`）：红蓝各约 5 人、据点 / 大逃杀、可拾取武器。
- **射击 · 城市**（`street-duty`）：Claude-of-Duty 本地完整落地；玩家 + 2 队友 + 动态敌方波次。三款射击互不替换。
- **射击 · 沙漠**（`sandline`）：改写自 sandline-threejs-fps 的单机战术射击。沙漠旧城与雪地竞技场，八种模式。人物和枪是程序化的，不含 Counter-Strike 地图或模型。
- **无人机战争**（`BattleDrones`）：引自 simonw/battledrones 的单机即时战略。遭遇战、生存和战役都保留。在线对战、声波链路和中继已去掉。它单独成目录，和三款射击并列。
- **神奇宝贝**（`pocket`）：第一人称 3D 卡通真新镇开局；选御三家、高草遇敌。不是获授权的神奇宝贝产品。
- **大富翁 · 街市**（`richera`）：三维街市沙盘。单骰买地盖楼、道具和神仙。原创地名，致敬富翁类棋，不是商业作品复刻。
- **广东麻将 · 3D**（`majiang`）：立体推倒胡牌桌。可碰可杠，胡牌后买马。一人对三家本地 AI。牌面程序生成，运行时从 CDN 加载 Three.js。
- **虎牢关**（`Hulao_Gate`）：第三人称动作战场。关羽对西凉军与吕布。程序化甲片、关城和暮色光照，不是商业无双的复刻。
- **高地杯**（`broomfield-source`）：五份单页高地飞行球赛，挂在大厅「运动」分类。Kimi 页是纸感沙盘，Sonnet 页是另一套镜头和操作，GPT 页、Gemini 页与 Carbon 页可切日夜、像素大小和找球手加速。比赛自行进行，可调风向并干预金飞球。不是商业魁地奇产品。
- **香港漫游**（`hongkong`）：由 [Slop New York](https://github.com/mrdoob/slop-newyork) 改编。步行、红色的士、单车或直升机。灯光、车流和画面保持原模拟；地名、路牌、地图和的士改为香港。
- **平台跳跃**（`redcap`）：八关原创程序像素。玩法向超级马里奥致敬，不是任天堂产品，未使用官方素材或关卡。
- **龙珠冒险**（`Dragon_Ball`）：单页第三人称同人冒险。扮演孙悟空，用龙珠雷达集齐七颗龙珠，打倒拉蒂兹，再召唤神龙。挂在大厅「冒险」分类。不是获授权的龙珠产品，也不按根目录 MIT 文本开放。

---

## 仓库结构

```
index.html                 # 大厅入口
ARCHITECTURE.md            # Architecture (English)
ARCHITECTURE.zh.md         # 项目架构（中文）
THIRD_PARTY_NOTICES.md     # Third-party notices (English)
THIRD_PARTY_NOTICES.zh.md  # 第三方许可（中文）
css/                       # 大厅与共用样式
assets/                    # 共用静态资源
games/<name>/              # 各游戏独立目录
.github/workflows/pages.yml
```

约定：

1. 大厅是 Three.js 圆形展厅，并保留卡片列表；每个游戏自包含入口 `games/<name>/index.html`。
2. 多数游戏是纯静态页面，无需构建。
3. **射击 · 城市 / 射击 · 沙漠 / 神奇宝贝**：Vite 构建产物提交为 `index.html` + `assets/`（Pages 从仓库根目录部署）。
4. **无人机战争**同样用 Vite，构建使用 Node.js 24。`npm run build` 写出 `dist/`。Actions 发布这个目录，并附上 `LICENSE` 与 `NOTICE`。仓库不提交 `dist/`。

---

## 本地预览

### 静态馆（棋类 / 巫师棋 / 大富翁 / 广东麻将 / 射击 · 红蓝对战 / 平台跳跃）

```bash
python -m http.server 8080
# 打开 http://localhost:8080
```

### 射击 · 城市 / 射击 · 沙漠 / 神奇宝贝开发

```bash
cd games/street-duty && npm ci && npm run dev   # :5173
cd games/sandline && npm ci && npm run dev      # :5191
cd games/pocket && npm ci && npm run dev        # :5174
```

生产构建（同步到 Pages 用的 `index.html` + `assets/`）：

```bash
cd games/street-duty && npm run build
cd games/sandline && npm run build
cd games/pocket && npm run build
```

### 无人机战争

使用 Node.js 24。开发服务器是 Vite 默认端口 5173。

```bash
cd games/BattleDrones && npm ci && npm run dev
cd games/BattleDrones && npm run build          # 写出 dist/
```

详情：[射击 · 城市](./games/street-duty/README.zh.md) · [射击 · 沙漠](./games/sandline/README.zh.md) · [神奇宝贝](./games/pocket/README.zh.md) · [无人机战争](./games/BattleDrones/README.zh.md)

---

## 部署

工作流 [`.github/workflows/pages.yml`](./.github/workflows/pages.yml) 在推送 `main` 时：

1. `npm ci && npm run build`（`games/street-duty`、`games/sandline`、`games/pocket`），并构建围棋 KataGo 包
2. 在 Node.js 24 上对 `games/BattleDrones` 执行 `npm ci && npm run build`，发布 `dist/`，并附上 `LICENSE` 与 `NOTICE`
3. 打包静态站（去掉各构建游戏的 `src/` / `tools/` 等开发文件）
4. 发布到 GitHub Pages

推荐：Settings → Pages → Source 选 **GitHub Actions**。

若仍用从 `main` 根目录部署的旧方式，射击 · 城市、射击 · 沙漠和神奇宝贝的 Vite 产物必须提交进仓库，否则线上会缺 `assets/`。无人机战争只通过 Actions 的产物上线：可玩文件在 `dist/`，这个目录不在 `main` 上。

---

## 文档索引

| 文档 | 内容 |
|---|---|
| [ARCHITECTURE.zh.md](./ARCHITECTURE.zh.md) | 馆级架构、数据流、射击与无人机战争 |
| [THIRD_PARTY_NOTICES.zh.md](./THIRD_PARTY_NOTICES.zh.md) | 第三方来源与许可 |
| [games/street-duty/ARCHITECTURE.zh.md](./games/street-duty/ARCHITECTURE.zh.md) | 射击 · 城市引擎合同 |
| [games/street-duty/README.zh.md](./games/street-duty/README.zh.md) | 射击 · 城市说明 |
| [games/fps/README.zh.md](./games/fps/README.zh.md) | 射击 · 红蓝对战说明 |
| [games/sandline/README.zh.md](./games/sandline/README.zh.md) | 射击 · 沙漠说明 |
| [games/BattleDrones/README.zh.md](./games/BattleDrones/README.zh.md) | 无人机战争说明 |
| [games/pocket/README.zh.md](./games/pocket/README.zh.md) | 神奇宝贝说明 |
| [games/richera/README.zh.md](./games/richera/README.zh.md) | 大富翁 · 街市说明 |
| [games/majiang/README.zh.md](./games/majiang/README.zh.md) | 广东麻将说明 |
| [games/redcap/README.zh.md](./games/redcap/README.zh.md) | 平台跳跃说明 |
| [games/Hulao_Gate/README.zh.md](./games/Hulao_Gate/README.zh.md) | 虎牢关说明 |
| [games/hongkong/README.zh.md](./games/hongkong/README.zh.md) | 香港漫游说明 |
| [games/wizard-chess-3d/README.zh.md](./games/wizard-chess-3d/README.zh.md) | 巫师棋说明 |

每份说明页顶都有「中文 / English」按钮，点一下即切换到另一语言的同名文档。

---

## 版权与许可

版权所有 (C) 2026 Kwan Wai-Pang。

大厅和原创游戏的版权归 Kwan Wai-Pang。开源是他给出的使用许可，不是把版权让出去。根目录 [LICENSE](./LICENSE) 的 MIT 许可允许他人使用、复制、修改和再分发这些代码，但必须保留版权声明和 MIT 文本。

这份许可覆盖大厅（`index.html`、`css/`、`js/hub-lobby.js`），以及围棋、五子棋、军棋、射击 · 红蓝对战、平台跳跃、巫师棋、巫师棋 2、中国象棋 · 3D、大富翁 · 街市、广东麻将、虎牢关。虎牢关挂在大厅「动作」分类。

别人写的游戏，版权仍归原作者。根目录的 MIT 文本不能改掉他们的许可证：

| 游戏 | 仍有效的版权 | 许可证 |
|---|---|---|
| 中国象棋 | liwei | MIT |
| 大富翁 · 世界之旅 | Human Sean；馆内改编为 Kwan Wai-Pang | ISC |
| 射击 · 城市 | mshumer；馆内改编为 Kwan Wai-Pang | MIT |
| 神奇宝贝 | Paulius；馆内改编为 Kwan Wai-Pang | MIT |
| 射击 · 沙漠 | sandline-threejs-fps 的作者；馆内改编为 Kwan Wai-Pang | MIT |
| 国际象棋 · 3D | Chess3D 的作者 | GPL-3.0 |
| 香港漫游 | Mr.doob 与 slop-hongkong 的作者；馆内改编为 Kwan Wai-Pang | 代码为 MIT；地图数据为 ODbL |
| 无人机战争 | Simon Willison 与上游作者；单机改编为 Kwan Wai-Pang | Apache-2.0 |
| 国际象棋 · Living Chess | madebysourasith-sudo；馆内返回入口适配为 Kwan Wai-Pang | 上游仓库未单列许可，不适用根目录 MIT；内嵌 Three.js r170 为 MIT |

Three.js、chess.js，以及大富翁 · 街市使用的 Kenney CC0 素材，各自保留原许可。围棋每周一题（四到九级）是 CC BY-NC-SA 4.0，所以 `games/go/` 的这一部分不在 MIT 许可里。`games/Dragon_Ball/` 已挂在大厅「冒险」分类，但仍是私人同人页，不按这份 MIT 文本开放。完整名单见 [THIRD_PARTY_NOTICES.zh.md](./THIRD_PARTY_NOTICES.zh.md)。
