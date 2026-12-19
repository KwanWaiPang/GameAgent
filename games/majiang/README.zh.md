[![中文](https://img.shields.io/badge/%E4%B8%AD%E6%96%87-c48a3a?style=for-the-badge)](./README.zh.md)
[![English](https://img.shields.io/badge/English-5c5348?style=for-the-badge)](./README.md)

# 广东麻将 · 3D

游戏馆里的立体广东推倒胡。单页 `index.html`，打开即玩。牌面由画布程序生成，牌桌用 Three.js 渲染。

## 玩法

- 136 张牌：万、筒、条和东南西北中发白，没有花牌
- 可碰、可明杠 / 暗杠 / 补杠，不可吃
- 自摸、点炮、抢杠胡、杠上开花
- 番型包括平胡、碰碰胡、混一色、清一色、七小对、十三幺
- 胡牌后翻 4 张马。一、五、九、东风、红中为中马
- 一人对三家本地 AI。悬停手牌会浮起，单击看听牌，再点一次打出

## 本地运行

从仓库根目录启动静态服务器，打开 `/games/majiang/`。

```bash
python -m http.server 8080
```

Three.js r128 与 Tailwind 从 CDN 加载，第一次打开需要联网。

## 操作

- 单击选牌，再次单击或双击打出
- 按住桌面空白处拖拽，微调视角
- 右上角可切换镜头、音效、规则和重开
- 「游戏馆」返回大厅
