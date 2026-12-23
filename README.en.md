[简体中文](README.md) | **[English](README.en.md)**

# 12 Racers · 8×2 Tracks (16 Variants) · 36 Items · 27 Medals · 16 Karts · 4 Heat Levels · 3 Modes · 48 Corners · 16 Shortcuts — HOTPOT GP 麻辣大奖赛

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/frostulent/hotpot-gp/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/frostulent/hotpot-gp/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

> **Every drift cools your kart in the broth — stay in the red soup too long and you boil over.**

**HOTPOT GP 麻辣大奖赛 (v5)** is a bright, offline, zero-dependency **GPU WebGL 3D** chase-camera arcade kart racer set inside giant bubbling Chongqing hotpots. Carve sizzling red chili broth (麻辣红汤) for top-speed bursts, leap across bamboo/brass shortcut bridges, dive into clear bone broth (清汤), or kick your kart into a steam-spraying **cooling drift** before your thermal gauge hits **爆缸 Boil Over**!

---

## Quantified Depth & Game Systems

All source code lives as plain offline ES modules under `game/src/`:

- **Blender-Modeled (Cycles) v4 Key Art & Screenshots** ([hotpot_scene.py](blender/hotpot_scene.py), [composite_hud.py](blender/composite_hud.py)) — All four 1280×800 promotional key-art screenshots (`cover`, `drift`, `items`, `podium`) are procedurally modeled and rendered offline in Blender 4.2.9 LTS (Cycles CPU with OpenImageDenoise & punchy AgX color management) showcasing the beveled karts with drivers, glossy red chili oil & creamy bone broth, brass yin-yang S-curve divider, bamboo shortcut bridge, Chongqing lanterns, and steam plumes, with an arcade HUD composited via Python + PIL.
- **Live GPU WebGL 3D Renderer** ([renderer-webgl.js](game/src/renderer-webgl.js), [webgl-geom.js](game/src/webgl-geom.js), [webgl-math.js](game/src/webgl-math.js), fallback [render-pot.js](game/src/render-pot.js)) — Offline zero-dependency WebGL2/WebGL1 PBR engine rebuilt to match the v4 Blender key art (`1-cover.jpg` .. `4-podium.jpg`): linear GGX + clearcoat shading, procedural sky/hotpot environment reflections, soft PCF shadow mapping, ACES tone mapping, animated glossy red chili-oil & creamy bone broth, lathed bronze cauldron with brass rim & handles, smooth marching-squares brass dividers, beveled karts with glossy helmets/visors/toppings/exhaust flames, ribbed glowing red lanterns on sagging strings, bamboo shortcut bridges, skewers, `?` item crates, mint Fresnel shield bubble, backlit wispy steam, Chongqing skyline & mountains, and full 3D podium stage with gold trophy, 27-medal wall boards & confetti. Automatically falls back to `render-pot.js` on error or via `?renderer=2d`.
- **12 Racers** ([racers.js](game/src/racers.js)) — Player (`阿辣 A-La`) + 11 AI rivals (`老郭 Chef Guo`, `花椒妹 Peppercorn Mei`, `冰粉哥 Ice-Jelly Bo`, `毛肚王 King Tripe`, `鸭肠少爷 Drift Lin`, `香菜侠 Cilantro Hero`, `糍粑妞 Ciba Niu`, `卤蛋叔 Egg Uncle`, `藕片妹 Lotus Sister`, `蒜蓉王 Garlic King`, `麻酱姐 Sesame Boss`) with distinct personalities, heat caution, drift skill, item aggression, and rubber-banding ([ai-racers.js](game/src/ai-racers.js)).
- **8 Hotpot Tracks × 2 Directions = 16 Circuit Variants** ([tracks.js](game/src/tracks.js)) — Every track runs forward or reverse with **48 named corners** (6 per track) and **16 real playable plank/brass shortcuts** (2 per track):
  1. **鸳鸯锅 Yin-Yang Pot** — Iconic S-curve dual broth cauldron with opposite broth eyes
  2. **九宫格 Nine-Grid** — Famous Chongqing 9-compartment brass grid
  3. **串串香 Skewer Alley** — Bamboo-bridged street-food broth trough
  4. **冰粉摊 Ice-Jelly Stand** — Swirling turquoise ice-jelly ribbons & chili straights
  5. **火锅底料厂 Broth Factory** — High-speed spice-mill straights & twin cooling vats
  6. **缙云山夜赛 Jinyun Night GP** — Lantern-lit mountain hotpot finale
  7. **洪崖洞悬锅 Hongyadong Cliff** — Tiered golden-stilt cliffside cauldron with lantern bridges
  8. **长江索道 Yangtze Cableway** — High-speed jade river crossing under sky-cable arches
- **36 Named Hotpot Items** ([items.js](game/src/items.js)) — Including 辣椒涡轮 Chili Turbo, 花椒眩晕 Peppercorn Stun, 香菜护盾 Cilantro Shield, 冰粉降温 Ice-Jelly Coolant, 鸳鸯换边 Yin-Yang Swap, plus 12 expansion items (八角地雷 Star-Anise Mine, 脆笋冲锤 Bamboo-Shoot Ram, 枸杞回气 Goji Berry Surge, 红枣金钟 Red-Jujube Aegis, 葱花弹幕 Scallion Scatter, 木耳隐身 Wood-Ear Ghost, 粉丝拦网 Vermicelli Net, 海带旋风 Kelp Vortex, 平菇喷射 Oyster-Cap Jet, 玉米滚筒 Corn-Cob Roller, 姜丝烈焰 Ginger Flame, 冬瓜冰潮 Winter-Melon Wave) — every item has real physics & visual effects.
- **27 Achievement Medals** ([medals.js](game/src/medals.js)) — Live-evaluated mid-race and on finish with animated HUD popups and a persistent **27-Medal Wall (3×9)** on the Podium screen.
- **16 Ingredient Karts** ([karts.js](game/src/karts.js)) — Distinct 3D chassis/toppings and real stats (`speed`, `accel`, `grip`, `heatTolerance`, `driftCool`, `mass`), including new Garlic Wagon, Sesame Sled, Enoki Jet, and Winter-Melon Cruiser.
- **4 Heat Levels** ([heat-system.js](game/src/heat-system.js)) — `温热 Warm` (0–39%), `滚烫 Scalding` (40–69%, +5% speed), `沸腾 Boiling` (70–99%, +11% speed + warning), `爆缸 Boil Over` (100%, forced slowdown + steam explosion).
- **3 Race Modes** ([manifest.js](game/src/manifest.js), [drift-physics.js](game/src/drift-physics.js)) — **Grand Prix** (8-track 12-racer championship), **Time Trial** (solo hot-lap attack vs par time & 6 corners/track), and **Boil-Over Battle** (3-life thermal survival where broth runs 35% hotter and boiling over costs a life!).
- **12-Racer Championship Table & Persistence** ([championship.js](game/src/championship.js), [save.js](game/src/save.js)) — Full 12-racer points table (`25, 20, 16, 13, 10, 8, 6, 5, 4, 3, 2, 1`), localStorage records & medal saves.
- **Information-Dense 2D HUD & Procedural Synth Audio** ([hud.js](game/src/hud.js), [audio-synth.js](game/src/audio-synth.js)) — Big position indicator (`3RD / 12`), lap/speed/heat gauge, live left standings column, shortcut-aware minimap, named corner popups, bottom systems counter strip, and 100% offline Web Audio sound effects.
- **Deterministic Shots & Seeding** ([shots.js](game/src/shots.js), [random.js](game/src/random.js), [main.js](game/src/main.js)) — Supports `?seed=N`, `?renderer=2d`, and `?shot=cover|drift|items|podium`.

---

## Controls

| Input | Action |
|---|---|
| `W / A / S / D` or `Arrow Keys` | Drive & Steer |
| `Shift` or `Space` | **Drift** (Sheds heat fast + charges Mini-Turbo!) |
| `E` / `F` / `X` / `Enter` | Use Held Item |
| `P` or `Esc` | Pause / Resume |
| `R` | Restart Current Race |
| `M` | Toggle Procedural Audio |
| Touch Buttons | Auto-shown on touch / mobile viewports |

---

## Run Locally

```bash
node serve.ts
# Open http://localhost:8080
# Deterministic scenes:
#   http://localhost:8080/?shot=cover&seed=1
#   http://localhost:8080/?shot=drift&seed=1
#   http://localhost:8080/?shot=items&seed=1
#   http://localhost:8080/?shot=podium&seed=1
```
