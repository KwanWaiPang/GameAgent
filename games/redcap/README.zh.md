[![中文](https://img.shields.io/badge/%E4%B8%AD%E6%96%87-c48a3a?style=for-the-badge)](./README.zh.md)
[![English](https://img.shields.io/badge/English-5c5348?style=for-the-badge)](./README.md)

# 红帽阿砖（平台跳跃）

浏览器像素平台跳跃游戏，挂在游戏馆「冒险」分区。

玩法致敬经典 FC《超级马里奥兄弟》并融入现代独立平台跳跃手感：变速跑跳、土狼时间、跳跃预输入、顶砖角修正、动态蘑菇/喷火花道具、多币砖与隐藏 1UP、踩怪/踢壳连击、中途检查点、旋转火链、城堡 Boss 与金斧断桥结算。所有像素美术、四声道芯片音乐与八大关卡均为原创作品，非任天堂产品。

许可：MIT，见仓库根目录 [`LICENSE`](../../LICENSE)。

主角叫「阿砖」。八大世界：青丘草原、砖穴地底、云上跑道、石火城堡、霜镜雪原、碧波水道、夜林鬼径、熔心要塞。

## 操作

| 键 / 触控 | 作用 |
|---|---|
| ← → / A D · 虚拟方向键 `◀` `▶` | 移动（支持标题页切关） |
| ↓ / S · 虚拟方向键 `▼` | 下蹲（强化/喷火形态） |
| Z / 空格 / K / ↑ · 虚拟按键 `A` | 跳跃（长按更高 · 水中连按游泳） |
| X / J / Shift · 虚拟按键 `B` | 冲刺；喷火帽时发射火球 |
| P / Esc · 顶栏暂停键 | 暂停菜单 |
| M · 顶栏声音键 | 切换声音模式（全开 / 仅音效 / 静音） |
| F · 顶栏全屏键 | 切换全屏像素级高清视图 |

## 运行与测试

纯静态 ES 模块，无需构建：

```bash
python3 -m http.server 8080
# 打开 http://localhost:8080/games/redcap/
```

单元测试（Node 22+）：

```bash
node --experimental-default-type=module --test games/redcap/js/fit.test.js games/redcap/js/engine.test.js
```
