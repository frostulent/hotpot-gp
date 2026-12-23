**[简体中文](README.md)** | [English](README.en.md)

# 12 车手 · 8×2 赛道（16 种变体）· 36 道具 · 27 奖牌 · 16 卡丁车 · 4 档热度 · 3 模式 · 48 弯道 · 16 捷径 — HOTPOT GP 麻辣大奖赛

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/frostulent/hotpot-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/frostulent/hotpot-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

> **在汤里每一次漂移都能给卡丁车降温——在红汤里待太久，就会爆缸。**

**《HOTPOT GP 麻辣大奖赛》v5**：一款离线、零依赖的 **GPU WebGL 3D** 追逐视角街机卡丁车游戏，赛道在巨型沸腾的重庆火锅里。冲麻辣红汤加速、跳竹子/黄铜捷径桥、钻清汤降温，或者甩一记喷蒸汽的**冷却漂移**——别让热度槽冲到**爆缸**。

---

## 量化深度与游戏系统

全部源码是 `game/src/` 下的纯离线 ES 模块：

- **Blender 建模（Cycles）v4 关键美术图与截图**（[hotpot_scene.py](blender/hotpot_scene.py)、[composite_hud.py](blender/composite_hud.py)）——四张 1280×800 宣传关键图（`cover`、`drift`、`items`、`podium`）在 Blender 4.2.9 LTS 里程序化建模、离线渲染（Cycles CPU + OpenImageDenoise + punchy AgX 色彩管理），展示倒角卡丁车与车手、油亮的红油与奶白清汤、黄铜鸳鸯 S 形隔板、竹子捷径桥、重庆灯笼与蒸汽柱，街机 HUD 用 Python + PIL 合成。
- **实时 GPU WebGL 3D 渲染器**（[renderer-webgl.js](game/src/renderer-webgl.js)、[webgl-geom.js](game/src/webgl-geom.js)、[webgl-math.js](game/src/webgl-math.js)，回退 [render-pot.js](game/src/render-pot.js)）——离线零依赖 WebGL2/WebGL1 PBR 引擎，按 v4 Blender 关键图（`1-cover.jpg` .. `4-podium.jpg`）重建对齐：线性 GGX + 清漆着色、程序化天空/火锅环境反射、软 PCF 阴影、ACES 色调映射、动画油亮红油与奶白清汤、车削青铜锅体配黄铜锅沿与把手、平滑 marching-squares 黄铜隔板、倒角卡丁车配亮面头盔/面罩/配料/排气火焰、带肋发光红灯笼串、竹子捷径桥、串串、`?` 道具箱、薄荷色菲涅尔护盾泡、背光缥缈蒸汽、重庆天际线与群山、完整 3D 领奖台配金奖杯、27 奖牌墙与五彩纸屑。出问题或加 `?renderer=2d` 自动回退 `render-pot.js`。
- **12 名车手**（[racers.js](game/src/racers.js)）——玩家（`阿辣 A-La`）+ 11 个 AI 对手（`老郭 Chef Guo`、`花椒妹 Peppercorn Mei`、`冰粉哥 Ice-Jelly Bo`、`毛肚王 King Tripe`、`鸭肠少爷 Drift Lin`、`香菜侠 Cilantro Hero`、`糍粑妞 Ciba Niu`、`卤蛋叔 Egg Uncle`、`藕片妹 Lotus Sister`、`蒜蓉王 Garlic King`、`麻酱姐 Sesame Boss`），各有性格、热度谨慎度、漂移技术、道具攻击性与橡皮筋追赶（[ai-racers.js](game/src/ai-racers.js)）。
- **8 条火锅赛道 × 正反跑 = 16 种变体**（[tracks.js](game/src/tracks.js)）——每条赛道可正跑或反跑，共 **48 个命名弯道**（每条 6 个）与 **16 条真能走的木板/黄铜捷径**（每条 2 条）：
  1. **鸳鸯锅 Yin-Yang Pot** — 标志性 S 形双汤锅，两侧汤眼相反
  2. **九宫格 Nine-Grid** — 重庆著名的九格黄铜格栅
  3. **串串香 Skewer Alley** — 竹桥相连的街头小吃汤槽
  4. **冰粉摊 Ice-Jelly Stand** — 旋转的蓝绿色冰粉丝带与辣椒直道
  5. **火锅底料厂 Broth Factory** — 高速香料磨坊直道与双冷却缸
  6. **缙云山夜赛 Jinyun Night GP** — 灯笼照亮的山地火锅收官战
  7. **洪崖洞悬锅 Hongyadong Cliff** — 层叠金色吊脚楼悬崖锅配灯笼桥
  8. **长江索道 Yangtze Cableway** — 索道拱门下高速穿越翡翠色江面
- **36 种火锅道具**（[items.js](game/src/items.js)）——包括辣椒涡轮 Chili Turbo、花椒眩晕 Peppercorn Stun、香菜护盾 Cilantro Shield、冰粉降温 Ice-Jelly Coolant、鸳鸯换边 Yin-Yang Swap，外加 12 种扩展道具（八角地雷 Star-Anise Mine、脆笋冲锤 Bamboo-Shoot Ram、枸杞回气 Goji Berry Surge、红枣金钟 Red-Jujube Aegis、葱花弹幕 Scallion Scatter、木耳隐身 Wood-Ear Ghost、粉丝拦网 Vermicelli Net、海带旋风 Kelp Vortex、平菇喷射 Oyster-Cap Jet、玉米滚筒 Corn-Cob Roller、姜丝烈焰 Ginger Flame、冬瓜冰潮 Winter-Melon Wave）——每种都有真实物理与画面效果。
- **27 枚成就奖牌**（[medals.js](game/src/medals.js)）——比赛途中与完赛时实时判定，带动画 HUD 弹窗，领奖台上有持久保存的 **27 奖牌墙（3×9）**。
- **16 辆食材卡丁车**（[karts.js](game/src/karts.js)）——各有 3D 车身/配料与真实属性（`speed` 速度、`accel` 加速、`grip` 抓地、`heatTolerance` 耐热、`driftCool` 漂移降温、`mass` 质量），包括新增的蒜蓉车 Garlic Wagon、麻酱雪橇 Sesame Sled、金针菇喷射 Enoki Jet、冬瓜巡洋舰 Winter-Melon Cruiser。
- **4 档热度**（[heat-system.js](game/src/heat-system.js)）——`温热 Warm`（0–39%）、`滚烫 Scalding`（40–69%，+5% 速度）、`沸腾 Boiling`（70–99%，+11% 速度 + 警告）、`爆缸 Boil Over`（100%，强制减速 + 蒸汽爆炸）。
- **3 种模式**（[manifest.js](game/src/manifest.js)、[drift-physics.js](game/src/drift-physics.js)）——**大奖赛 Grand Prix**（8 赛道 12 车手锦标赛）、**计时赛 Time Trial**（单人刷圈，对标标准时间与每赛道 6 弯道）、**爆缸大乱斗 Boil-Over Battle**（3 条命热度生存，汤温高 35%，爆缸丢一条命！）。
- **12 车手锦标赛积分表与存档**（[championship.js](game/src/championship.js)、[save.js](game/src/save.js)）——完整 12 车手积分表（`25, 20, 16, 13, 10, 8, 6, 5, 4, 3, 2, 1`），localStorage 记录与奖牌存档。
- **信息密集 2D HUD 与程序化合成音效**（[hud.js](game/src/hud.js)、[audio-synth.js](game/src/audio-synth.js)）——大号名次指示（`3RD / 12`）、圈数/速度/热度槽、左侧实时排名列、带捷径的小地图、命名弯道弹窗、底部系统计数条，以及 100% 离线 Web Audio 音效。
- **确定性定格与种子**（[shots.js](game/src/shots.js)、[random.js](game/src/random.js)、[main.js](game/src/main.js)）——支持 `?seed=N`、`?renderer=2d`、`?shot=cover|drift|items|podium`。

---

## 操作

| 按键 | 动作 |
|---|---|
| `W / A / S / D` 或方向键 | 驾驶与转向 |
| `Shift` 或空格 | **漂移**（快速降温 + 攒小喷！） |
| `E` / `F` / `X` / 回车 | 使用持有道具 |
| `P` 或 `Esc` | 暂停 / 继续 |
| `R` | 重开当前比赛 |
| `M` | 开关程序化音效 |
| 触屏按钮 | 触屏/移动端自动出现 |

---

## 本地运行

```bash
node serve.ts
# 打开 http://localhost:8080
# 确定性定格场景：
#   http://localhost:8080/?shot=cover&seed=1
#   http://localhost:8080/?shot=drift&seed=1
#   http://localhost:8080/?shot=items&seed=1
#   http://localhost:8080/?shot=podium&seed=1
```
