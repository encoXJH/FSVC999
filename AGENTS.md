# AGENTS.md：写给所有参与本项目的 AI 编程助手

> 你正在把一个 Three.js 校园三维模型，改造成 AI 原生游戏《999天：一座校园的诞生》。
> 动手前必须读完本文件，再读 `docs/game/PROGRESS.md`，以及 `docs/game/06-TASKS.md` 里你当前任务卡"必读"一栏列出的章节。

## 1. 项目一句话

玩家扮演总包项目经理，用**对讲机（自然语言或语音）**指挥一群有记忆、有性格的 AI 工友，在 999 天内把一片空地建成真实的福州软件职业技术学院新校区。竣工时，AI 为这一局写下专属的"竣工纪念册"。

## 2. 黄金规则（违反任何一条都视为任务失败）

1. **规则管数值，AI 管理解和叙事。** LLM 不能直接修改游戏数值。它只能输出结构化指令或文本，指令必须经 `src/game/commands.js` 校验后，由规则引擎执行。
2. **没网也必须能完整通关。** 没有 API Key、断网、超时或 LLM 返回非法内容时，自动降级到离线解析器和模板文本，游戏不能卡死。
3. **不破坏原有的影片模式和查看器模式。** `?mode=film` 播放原 127 秒影片，`?mode=viewer` 是静态查看器，两者都必须保持可用。
4. **不引入构建工具和前端框架。** 保持原生 ES Modules 加 importmap，不用 React、Vue、Vite 或 TypeScript 编译。新增依赖前必须先说明理由。
5. **模拟核心是纯函数。** `src/game/sim.js` 及其依赖不能访问 DOM、Three.js、`Math.random` 或 `Date.now`。随机数只能来自 `state.rng`（带种子），同一种子加同一操作序列，必须得到同样结果。
6. **数据与内容放在 `src/game/data/`，不写死在逻辑里。** 数值、事件文本、角色设定都以 `docs/game/03-DATA.md` 和 `docs/game/04-STORY.md` 为唯一来源。
7. **API Key 只能放在服务器端的 `.env`。** 前端代码、仓库和日志里都不能出现 Key。`.env` 必须写进 `.gitignore`。
8. **每个任务都要交付验证证据。** 要么是测试通过的输出，要么是截图，要么是可复现的操作步骤。不能只说"完成了"。
9. **小步提交。** 一个任务卡对应一个或多个提交。提交信息格式为 `T05: 渲染桥接 - 按建筑虚拟日驱动施工动画`。
10. **结束前更新 `docs/game/PROGRESS.md`。** 写清做了什么、怎么验证的、遗留问题、下一步建议。

## 3. 运行方式（改造完成后的目标状态）

```bash
npm install                 # 安装 three 等依赖；如镜像源不可用，加 --registry=https://registry.npmjs.org
cp .env.example .env        # 可选：填入 LLM_API_KEY；不填就是离线模式
npm start                   # node server.mjs，默认 http://127.0.0.1:8000/
npm test                    # node --test tests/
npm run balance             # node scripts/balance.mjs，数值平衡报告
```

URL 参数：`?mode=game`（默认）、`?mode=film`、`?mode=viewer`、`?seed=123`、`?demo=1`（录像演示模式）、`?debug=1`（显示调试面板）。

## 4. 现有代码要点（改动前必读）

| 文件 | 作用 | 改造注意 |
|---|---|---|
| `src/layout.js` | 58 栋建筑的数据，在 `BUILDINGS` 中。每栋有 `id`、`parts`、`floors`、`sched{ex0,fd0,st0,st1,fa0,fa1}` 和 `cranes`；`SITE` 是场地数据 | 只读，不要改数值，游戏数据另放一处 |
| `src/construction.js` | `createConstruction(U).update(day, t, env)` 用**一个全局 day（0–666）**驱动所有建筑的施工动画 | 要改成支持"每栋楼各自的虚拟日"，同时兼容旧调用 |
| `src/world.js` | 地面着色器用 `U.day` 控制场平、水系（大于 510）、道路景观（540–612）和桥（≥548）；树木 `update(day)` 在 600–640 长出 | 由游戏层的 `siteDay` 驱动 |
| `src/timeline.js` | 影片的时间轴：`TOTAL_DAYS=999`，`SHOW_SCALE=999/666`，`START_DATE=2023-03-01`，`SHOTS`/`CHAPTERS` 是镜头和章节 | 开场和结局会复用其中的镜头 |
| `src/main.js` | 渲染器、后期（Bloom、GradeShader 调色、全景溶解 `uPano`）、`renderAt(t)`、静态查看器启动 | 拆出可复用的 `applyEnv` 和 `renderFrame`。⚠️ 现状：模块加载时**直接启动静态查看器**（第 335 行以后：设置 envOverride 和 camOverride、隐藏 `#ui`、`renderAt(15)` 循环），**没有影片播放循环**。原影片是用 playwright 逐帧调用 `window.renderAt(t)` 录制的。T01 要把这段启动代码挪进 `boot.js`，按模式分流，并新写一个实时播放的影片循环 |
| `src/controls.js` | OrbitControls、方向键平移、T 键俯视、R 键复位 | 新增 `flyTo` 和输入框焦点保护 |

**两套日历：** 模型施工进度是 0–666 的"模型日"；游戏和 HUD 用的是 1–999 的"日历日"，换算为 `日历日 = 模型日 × 1.5`。游戏中每栋楼的模型日，由它所在工程包的进度换算得到，详见 `docs/game/02-TECH.md` 第 5 节。

## 5. 目标目录结构

```text
server.mjs                 静态服务和 /api/llm 代理（只用 node:http，零依赖）
.env.example               LLM_BASE_URL / LLM_API_KEY / LLM_MODEL / PORT
src/game/
  boot.js                  模式路由与游戏入口
  rng.js state.js sim.js   随机数、状态和每日推进（纯逻辑）
  weather.js economy.js scoring.js milestones.js
  commands.js parser-offline.js
  events.js director.js npc.js memory.js
  effects.js cond.js       事件效果解释器、条件表达式解析（不用 eval）
  digest.js                给 LLM 的状态摘要
  solar-terms.js term-cards.js steward.js   节气历法、节气卡与寻迹规则、托管调度（10-JIEQI）
  intro.js tutorial.js ending.js demo.js
  visual-bridge.js         state → dayOf(b) / siteDay / env
  camera.js picking.js save.js audio.js
  ai/llm.js ai/prompts.js ai/radio.js ai/talk.js ai/advisor.js ai/dress.js
  ai/director-gen.js ai/chronicle.js ai/validate.js
  ui/*.js ui/game.css
  data/config.js           03 第 1、4、6–10、13 节的常量与公式参数
  data/packages.js trades.js policies.js climate.js weather-script.js
  data/events.js npcs.js achievements.js endings.js text.js aliases.js
tests/*.test.mjs tests/helpers/bot.mjs
scripts/balance.mjs scripts/shot.mjs scripts/make-demo-saves.mjs scripts/pack.mjs
assets/game/{portraits,audio,img,demo-saves}/
tmp/                       截图和临时文件，已写进 .gitignore
```

## 6. 代码风格

- 中文注释只写在需要解释"为什么"的地方。
- 函数尽量短，常量用大写。
- 所有面向玩家的文字放在 `data/text.js` 或 `data/events.js`，不散落在 UI 代码里。
- UI 统一用 `src/game/ui/game.css` 里的 CSS 变量：金色 `#f3c873`，衬线字体 `"Noto Serif SC"`，深色半透明面板。

## 7. 禁止事项

- 不要删除或大改 `timeline.js` 里的影片数据。
- 不要让 LLM 输出的内容直接 `innerHTML`，一律先转义。
- 不要在游戏循环里每帧调用 LLM。LLM 只在玩家发出对讲、对话、事件包装、导演生成和结局这些时机调用。
- 不要使用真实人物姓名。文档里的角色都是虚构的；学校领导和真实员工不能出现在游戏里。
- 不要为了让测试变绿而删除或弱化测试。

## 8. 文档冲突时以谁为准

- 数值：以 `03-DATA.md` 为准。
- 面向玩家的文字（事件、台词、结局、字幕）：以 `04-STORY.md` 为准。
- 提示词、JSON 协议、离线解析：以 `05-AI-PROMPTS.md` 为准。
- 接口、文件划分、状态结构：以 `02-TECH.md` 为准。
- `01-GDD.md` 只说明设计意图，和上面几份冲突时让位。

发现冲突时，按上面的优先级选一个继续做，**不要停下来等**，但必须写进 `PROGRESS.md` 的"文档问题"一栏，由人来决定是否改文档。

## 9. 文档索引

- `docs/game/01-GDD.md`：玩法设计（做什么）
- `docs/game/02-TECH.md`：技术架构和接口（怎么做）
- `docs/game/03-DATA.md`：数值表（唯一数据源）
- `docs/game/04-STORY.md`：角色、事件文本、结局字幕（唯一内容源）
- `docs/game/05-AI-PROMPTS.md`：游戏内 LLM 提示词和 JSON 协议
- `docs/game/06-TASKS.md`：任务卡（你当前要做的那一张）
- `docs/game/07-ASSETS.md`：美术、音频素材清单和文件命名（需要接入素材时读）
- `docs/game/10-JIEQI.md`：节气卡、学科小挑战、寻迹解谜和托管（主题改造，新增内容以它为准）
- `docs/game/PROGRESS.md`：进度日志（开工前读，收工后写）
- `docs/game/README.md`、`08-PLAN.md`、`09-PITCH.md`：写给人看的指挥手册、排期和参赛材料，编程时一般不用读
