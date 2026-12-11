# 02 · 技术架构与接口规范

> 本文给编程 AI 看：怎么在现有的 Three.js 项目上实现 `01-GDD.md`。
> 当前工作区（2026-12-01）：游戏只独立运行。下面早期 LLM 代理、调用、在线调试和浏览器语音输入部分为历史设计，不是现行接口。仍遵循最小侵入改造、纯逻辑模拟、原生 ES Modules。

---

## 1. 总体架构

```text
┌─────────────────────────── 浏览器 ───────────────────────────┐
│  boot.js（模式路由：game / film / viewer）                      │
│                                                               │
│  ┌──────── 逻辑层（纯 JS，可在 Node 中测试）────────┐           │
│  │ rng · state · sim(stepDay) · weather · economy   │           │
│  │ commands(validate/execute) · parser-offline      │           │
│  │ events · director · npc/memory · scoring         │           │
│  └───────────────▲──────────────────┬──────────────┘           │
│        指令（已校验）│                  │状态快照               │
│  ┌──────────────┴───────┐   ┌──────▼──────────────┐           │
│  │ AI 层 ai/*            │   │ 表现层               │           │
│  │ radio · npc talk ·    │   │ visual-bridge → 渲染 │           │
│  │ director gen · dress ·│   │ ui/* · audio ·       │           │
│  │ chronicle · validate  │   │ camera · picking     │           │
│  └──────────┬───────────┘   └─────────────────────┘           │
└─────────────┼────────────────────────────────────────────────┘
              │ POST /api/llm（不带 Key）
┌─────────────▼───────────── server.mjs（node:http）─────────────┐
│ 静态文件 · /api/llm 代理（注入 Key、超时、限流、kind 白名单）    │
│ /api/llm/status                                                │
└─────────────┬──────────────────────────────────────────────────┘
              ▼ OpenAI 兼容接口（DeepSeek、通义千问、Kimi 等，由 .env 配置）
```

**数据流约束**：AI 层只能产生两类东西：①「指令」，经 `commands.validate` 校验后执行；②「文本」，转义后展示。**AI 层永远不直接写 state。**唯一的例外是 `ai/validate.js` 校验通过的动态事件卡，它最终也要走 `events.applyChoice`。

---

## 2. 文件清单与职责

| 文件 | 职责 | 依赖 |
|---|---|---|
| `server.mjs` | 静态服务、LLM 代理、读取 `.env` | 只用 node 内置模块 |
| `src/game/boot.js` | 解析 URL 参数并进入对应模式；加载画面 | main.js 导出的渲染核心 |
| `src/game/rng.js` | mulberry32，状态可序列化 | 无 |
| `src/game/state.js` | `createState`、序列化、迁移 | data/* |
| `src/game/sim.js` | `stepDay(state)`，即每日推进的总调度 | 逻辑层各模块 |
| `src/game/alloc.js` | 队伍和塔吊的分配器 | data/packages |
| `src/game/weather.js` | 天气生成和预报 | data/climate、weather-script |
| `src/game/economy.js` | 成本、收款、透支、欠薪 | data/* |
| `src/game/milestones.js` | M1–M4 判定 | |
| `src/game/scoring.js` | 计分、评级、结局、成就 | |
| `src/game/commands.js` | 指令 schema、校验、执行 | |
| `src/game/parser-offline.js` | 离线自然语言解析 | data/aliases |
| `src/game/events.js` | 剧本和随机事件的触发、卡片、选项执行 | data/events |
| `src/game/effects.js`, `cond.js` | 解析并执行 04 的效果记法；解析条件表达式（白名单字段，不用 eval） | |
| `src/game/digest.js` | 生成给 LLM 的状态摘要（第 7.3 节） | |
| `src/game/intro.js`, `tutorial.js`, `ending.js` | 开场、教程 G1–G10、竣工演出与结局流程 | camera、ui |
| `src/game/demo.js` | `?demo=1` 的自动演示脚本 | |
| `src/game/director.js` | 张力值、随机事件调度 | |
| `src/game/npc.js`, `memory.js` | 好感、记忆、加成、工友闲话（轮着说，不用随机数） | data/npcs、data/text、site-status |
| `src/game/site-status.js` | 工地此刻的状态读数：总进度、封顶数、缺塔吊、开学倒计时（纯函数） | |
| `src/game/visual-bridge.js` | state 到 dayOf(b)、siteDay、env | layout.js |
| `src/game/chapters.js` | 游戏章节、原片镜头选段（纯函数） | data/campus、timeline.js |
| `src/game/camera.js` | `flyTo`、开场和结局镜头 | controls.js、timeline.js |
| `src/game/picking.js` | 代理盒拾取、悬停提示 | |
| `src/game/save.js` | localStorage 存档、校石题字、设置 | |
| `src/game/audio.js` | BGM、环境声、音效混音 | |
| `src/game/ai/llm.js` | 调用 /api/llm，处理超时、JSON 修复和日志 | |
| `src/game/ai/prompts.js` | 所有系统提示词，从 05 文档原样搬运 | |
| `src/game/ai/radio.js` | 本地对讲的完整流程：解析、校验、执行，按角色生成回话 | data/text |
| `src/game/ai/talk.js` | 和工友聊天：按记忆、眼下工地上的事、故事进展回答 | data/text、site-status |
| `src/game/ai/advisor.js` | 局势分析（"李工，现在最卡的是哪"） | |
| `src/game/ai/dress.js` | 事件正文包装 | |
| `src/game/ai/director-gen.js` | 动态事件生成 | |
| `src/game/ai/chronicle.js` | 纪念册和校石题字 | |
| `src/game/ai/validate.js` | LLM 输出的 schema 和边界校验 | |
| `src/game/ui/*.js` | hud、packages、metrics、policies、radio、modal、tooltip、ending、settings、debug、campus-book、cine | |
| `src/game/ui/game.css` | 样式变量与布局 | |
| `src/game/data/*.js` | 数值和文本，从 03、04 文档原样搬运 | |
| `src/game/data/campus.js` | 校名、校训、校园志、章节与字幕文字（04-STORY 第 9 节） | |
| `tests/*.test.mjs` | node:test 测试 | |
| `scripts/balance.mjs` | 机器人平衡测试 | |
| `scripts/shot.mjs` | playwright-core 截图，供 AI 自检画面 |
| `scripts/make-demo-saves.mjs` | 用机器人生成章节跳转存档 | |
| `scripts/pack.mjs` | 生成发布压缩包，并检查里面没有 Key | | |

`package.json` 需要改为 `"type": "module"`，scripts 写成：

```json
{
  "start": "node server.mjs",
  "test": "node --test tests/",
  "balance": "node scripts/balance.mjs",
  "shot": "node scripts/shot.mjs"
}
```

---

## 3. 状态结构（state，可完整 JSON 序列化）

```js
{
  version: 1, seed: 20230301, rng: { s: 123456789 },
  day: 1, playerName: '林经理',
  phase: 'play',              // play | event | ending | failed
  cash: 15204, wagesOwed: 0, contract: 122040, received: 0,
  spent: { material:0, labor:0, equip:0, overhead:0, policy:0, event:0, penalty:0, interest:0 },
  crews: { earth: { n:0, incoming:[{ arrive: 6, n: 2 }] }, structure: {...}, finish: {...} },
  cranes: { n:0, incoming:[] },
  policies: { shift:'normal', safety:'standard', quality:'pass', rain:'stop', meals:'normal', wages:'ontime' },
  emergency: { typhoonPrepFor:null, heatUntil:0, pumpUntil:0, dehumid:false, winterCure:false },
  packages: {
    P02: { phaseIdx:0, prog:0, wait:0, priority:'normal', locks:{ structure:0 }, pausedUntil:0,
           startDay:null, doneDay:null, wuDone:0, qSum:0 }, ...
  },
  metrics: { morale:70, safety:70, trust:60, quality:80, qualityAdj:0 },   // qualityAdj 来自事件效果，范围 −10..+10
  acc: { moraleSum:0, days:0 },
  weather: { today:{ type:'sunny', temp:16 }, forecast:[...] },
  milestones: { M1:{ done:false, day:null, onTime:null }, ... },
  npcs: { li:{ aff:0, mem:[{ day, tag, text, w, s }], talks:0, unlocked:0 }, chen:{...}, fang:{...}, huang:{...}, zhou:{...}, zheng:{...} },
  // s：记忆的正负，取 +1、−1 或 0；unlocked：口述实录已解锁的段数，取 0–3
  flags: {},                  // 例如 bribe_taken、well:'protected'、chen_leave:'granted5'、apprentice、major_accident
  mods: [{ kind:'prod', trade:'structure', mult:0.8, until: 210 }],
  events: { queue:[], active:null, fired:{}, lastDay:0, lastRandomDay:0, lastAiDay:0, cooldown:{} },
  accidents: { light:0, severe:0, major:0, log:[] },
  stats: { radioTotal:0, radioValid:0, nightDays:0, nightAccidentFree:true, minCash:15204, typhoonDamage:0 },
  facts: [],                  // 用于纪念册的事实，如 { day, text, weight }，最多 200 条，按权重裁剪
  director: { tension: 0 }
}
```

---

## 4. 每日推进的顺序（`stepDay`）

1. `weather = weatherFor(seed, day)`；生成 3 天预报；台风预警入队。
2. 处理到达的队伍和塔吊（`incoming` 中 `arrive <= day` 的项）。
3. 检查剧本事件条件，满足就入队。
4. 汇总当日修正：政策、角色加成、应急措施、`mods`（清除已过期的）。
5. `alloc`：
   - 列出可施工的阶段：前置满足、不在等待期、没有暂停。
   - 按"优先级档 → 包编号"排序。
   - 先满足 `locks`，再按档位轮询分配，直到达到工作面上限。
   - 塔吊按同样的顺序分给 ST 阶段，每个包分到需求数为止。
6. 生产：按 `03-DATA §4` 计算进度，累计质量，扣材料费；阶段完成时切换并处理等待期；包完工时写入 `facts` 并输出 `pkgDone` 事件。
7. 事故判定（`03-DATA §7`）。
8. 成本：人工（含欠薪逻辑）、塔吊、管理费、政策、透支利息。
9. 更新士气和安全。
10. 如果 `day % 30 === 0`，结算进度款。
11. 里程碑判定。
12. 导演：计算张力；按需抽随机事件，或请求 AI 生成（异步）。
13. 记录统计；`day++`；检查竣工和失败条件。
14. 返回 `outputs[]`，可能包含：

```js
{ type: 'notice' | 'event' | 'pkgDone' | 'milestone' | 'accident' | 'weatherWarn' | 'npcLine' | 'term' | 'termTip', ... }
// term：交节的物候（只出通知）；termTip：工地上有对应的活时才说的节气工地提示
```

**纯函数约束**：`stepDay` 不能 `await`。AI 动态事件采用"先下单，后到货"：导演在 state 里登记一个 `pendingAiEvent`，UI 层异步调用 LLM。结果回来并通过校验后，用 `events.enqueueCustom(card)` 入队；超时或失败就回退到随机池事件。

---

## 5. 渲染桥接（核心改造）

### 5.1 每栋楼的虚拟日 `dayOf(b)`

现在 `construction.update(day)` 用一个全局的 day 驱动全部建筑。游戏需要让每栋楼按所属工程包的进度，分别映射到原施工动画的时间轴上。

```js
// b.sched = { ex0, fd0, st0, st1, fa0, fa1 }，体育馆另有 b.truss = { d0:468, d1:520 }
function targetVday(b, pkg, def) {
  if (!pkg.startDay) return b.sched.ex0 - 1;            // 未开工：不可见
  if (pkg.doneDay) return 666;
  const ph = def.phases[pkg.phaseIdx];                   // 'EX' | 'FD' | 'ST' | 'TR' | 'FA'
  const k = stagger(pkg.prog / ph.wu, b);                // 0..1
  const s = b.sched;
  if (pkg.wait > 0) {                                    // 主体验收的 15 天等待
    const from = b.truss ? b.truss.d1 : s.st1;
    return lerp(from, s.fa0, 1 - pkg.wait / 15);
  }
  switch (ph.id) {
    case 'EX': return lerp(s.ex0, s.fd0, k);
    case 'FD': return lerp(s.fd0, s.st0, k);
    case 'ST': return lerp(s.st0, s.st1, k);
    case 'TR': return lerp(b.truss.d0, b.truss.d1, k);
    case 'FA': return lerp(s.fa0, s.fa1, k);
  }
}
// 错峰：同一个包里的楼不要齐刷刷一起长高
// o_b 由 hash(b.id) 得到，范围 0..0.3
const stagger = (k, b) => clamp01((k - o_b) / 0.7);
```

- **平滑**：每帧执行 `vis[b] += (target - vis[b]) * min(1, dt * 4)`，避免按天跳变。
- 工程包与建筑的对应关系见 `03-DATA §2`。启动时要校验：58 栋楼必须全部被覆盖，且不能重复。

### 5.2 全局场地日 `siteDay`

`world.js` 的地面着色器、树木和 `construction.js` 里的围挡、临建、灯、卡车、地标都依赖全局 day，统一改成由 `siteDay` 驱动：

```js
const p01 = P01 进度(0..1);
const B = P02–P14 的已完成 WU / 总 WU;
const O = P15+P16 的已完成 WU / 总 WU;
siteDay =
  !P01.done ? lerp(0, 40, p01)          // 围挡 2–16，场平 4–32
  : O === 0  ? 40 + 460 * B              // 材料堆场在 150 出现；最高到 500，不能提前出现水系和景观
  :            500 + 130 * O;            // 水系 >510、道路 540–572、跑道 578–604、树 600–640
// 竣工演出：用 6 秒把 siteDay 从 630 推到 666（拆围挡 632–648，升旗 640，屋顶旗 648）
```

### 5.3 `construction.js` 改造（向后兼容）

```js
function update(day, t, env) {
  const dayOf = typeof day === 'function' ? day : () => day;
  const siteDay = env.siteDay ?? (typeof day === 'number' ? day : 666);
  marks.update(siteDay, t, env.night);
  for (const b of BUILDINGS) {
    const bd = dayOf(b);
    // 原循环里所有的 day 都换成 bd
  }
  // 体育馆网架：lin(dayOf(gym), gym.truss.d0, gym.truss.d1)，其余与 gym 相关的判定也用 dayOf(gym)
  // 围挡、临建、灯、卡车：换成 siteDay
  // 夜间焊花：active = BUILDINGS.filter(b => dayOf(b) > b.sched.st0 && dayOf(b) < b.sched.fa1)
}
```

- 影片模式继续传数字，行为必须**逐像素一致**：用 `scripts/shot.mjs` 在 t=60 和 t=95 各截一张，与改造前对比。
- `main.js` 中的 `siteLights` 也改用 `siteDay`，判定为 `constructing = siteDay > 15 && siteDay < 640`。
- 树木改为 `trees.userData.update(siteDay, t)`。

### 5.4 `main.js` 拆分

把 `renderAt(t)` 拆成三个可复用的函数：

- `applyEnvironment(env)`：天空、太阳和月亮、雾、曝光、U 系列 uniform。
- `updateScene(dayOrFn, t, env)`：`constr.update` 和 `trees.update`。
- `renderFrame(opts)`：后期参数，包括 bar、pano、fade、endDim、sunVis 等。

各模式这样组合：

- **film**：`renderAt(t)` 保持原有行为。⚠️ 现有 `main.js` **没有实时播放循环**：原片是 playwright 逐帧调用 `window.renderAt(t)` 录出来的，模块加载时只会启动静态查看器。T01 需要新写 `filmLoop`：显示 `#ui`，用 `t += dt` 从 0 播到 `TL.DURATION`（127 秒），播完停在最后一帧；空格键暂停，`?t=60` 可以从指定秒数开始。`window.renderAt`、`window.TL`、`window.sceneReady` 这几个全局接口必须保留，供 `scripts/shot.mjs` 和录屏脚本使用。
- **game**：
  ```text
  gameFrame(dt) = 从 bridge 得到 env
                → applyEnvironment
                → updateScene(dayOf, realT, { night, siteDay })
                → 控制器负责镜头
                → renderFrame({ bar: 0 })
  ```
- 普通入口先展示静态主页，随后初始化 3D 渲染。影片、查看器和章节参数只作用于本次进入，刷新回主页，不自动继续存档；调试和演示参数保留。
- **viewer**：保持校园为完工状态。可用 WASD 平移、T 切换俯视、R 复位；右上工具栏提供天气预设，复用 `03-DATA` §12.1 的画面参数并渐变切换，只在下雨或相机、天气、视口变化时重绘，不修改游戏状态。

**阴影**：保持 `shadowMap.autoUpdate = false`。任意一栋楼的 vday 变化超过 0.5，或天气、时刻变化时，设置 `needsUpdate = true`，每秒最多 6 次。

**画质预设**：

| 档位 | 阴影贴图 | Bloom | pixelRatio |
|---|---|---|---|
| 高 | 4096 | 开 | 1 |
| 中（默认） | 2048 | 开 | 1 |
| 低 | 1024 | 关 | 0.75 |

### 5.5 天气到画面

`03-DATA §12.1` 的 env 参数**用 1.5 秒插值过渡**。台风时镜头加轻微抖动（振幅 0.3 m），塔吊吊臂摆动幅度加大，可以给 `construction` 加一个可选的 `env.wind` 参数。高温时调色偏暖：给 `uSat` 和曝光乘一个小系数。

### 5.6 拾取与镜头

- **拾取**：为每栋楼的每个 part 生成不可见的代理盒（宽 w、深 d、高 height、旋转 rot），`userData = { pkg, bid }`。注意 Raycaster **不检查 visible**，所以代理盒设为 `visible = false` 也能被射线命中。悬停检测节流到 10 Hz。
- **悬停提示**：显示楼名、所属工程包、当前阶段和百分比，没开工时显示"未开工"。点击后选中该工程包，镜头 `flyTo` 过去。
- **`camera.flyTo(center, radius)`**：1.2 秒缓入缓出，同时移动 OrbitControls 的 target 和相机位置。飞行时禁用用户输入。

- **动手玩法的镜头**：每个动手玩法开始前记下相机位置和注视点（`rememberView`），结束后用 `camFly.flyToView` 飞回去（`flyBack`）。飞行途中不经过 OrbitControls 的约束，到位后同步一次；`camFly.destination` 读正在飞向的机位，`camFly.stop()` 取消飞行。

### 5.7 开场与结局镜头

> 当前本地版：防台、寻迹和工地回响暂时收起施工侧栏，不改手动折叠、窄屏选择、输入和模拟。竣工演出可直接进入成果；成果对照用同机位、同光照重绘真实竣工状态和开工前的三维模型。对照采集失败不阻塞评分。完整演出和片尾可照常观看，快速成果也保留静态作品说明、完整片尾文字与纪念册入口。

- **标题画面**：以 `t = 0 → 27` 循环调用 `renderAt(t)`（影片模式的数据），隐藏影片原有的 UI，只叠加标题按钮。
- **开场倒带**：播放 `renderAt(27.5 → 40)`，其中有 `DAY` 轨从 666 倒带到 1 的效果。计数器文字改为"合同工期 999 天"，结束后无缝切入游戏，同时 siteDay 和所有楼的 vday 置为初始状态。开场第一行是校名，三行文字在 `data/campus.js`（04-STORY §9.7）。
- **结局**：
  1. 所有包完工后，siteDay 用 6 秒推到 666。
  2. 播放 `renderAt(100 → 127)`；`#big666` 的数字改成实际天数 N，文字改为"它用了 N 天"；全景溶解照常进行。
  3. 进入纪念册 UI。

### 5.8 影片式画面文字与原片镜头（T25）

> 章节卡、字幕、竖排标语、校园志都只是显示，不改任何数值。原片镜头期间时间暂停、游戏界面收起、游戏自己的音乐让位给原片配乐。

- **`src/game/chapters.js`（纯函数）**
  - `chapterIndex(state)`：此刻工地处在第几章（0 起）。看正在干的工程包最多的是哪个阶段，并列取靠后的；网架算在主体里。
  - `chapterAfter(current, state)`：章节只进不退。
  - `filmSegment(state, chapter)`：原片镜头放哪一段。钢网架、夜班、等待验收三段插曲优先，其余放当前这一章。
  - `chapterLines(item)`：这一段在原片里的字幕和竖排标语，裁到本段范围内。
- **`src/game/ui/cine.js`**：`createCineOverlay(root)` → `showChapter`、`hideChapter`、`showCaption`、`showSlogan`、`setCaption`、`setSlogan`、`setHud`、`setQuiet`、`setActive`、`clear`。
- **`src/game/ui/campus-book.js`**：`createCampusBook({ toolbar, host, getCampus, getStones, onCine, onOpen, onClose })`。
- **按键**：`G` 校园志，`C` 原片镜头。原片镜头里点一下画面或按任意键退出；按住不放的自动重复、带 Ctrl / Alt / Meta 的组合键和功能键不算。
- **调试接口**：`window.__game.cineState()`。
- **文字**：`src/game/data/campus.js`，来源是 04-STORY 第 9 节。

---

## 6. 服务器 `server.mjs`

- 只用 `node:http`、`node:fs`、`node:path`、`node:url`，**零依赖**。
- **静态服务**：根目录为仓库根，处理 MIME 类型（js、mjs、css、html、json、jpg、png、svg、mp3、ogg、woff2），禁止 `..` 路径穿越，`/` 映射到 `/index.html`。
- **`.env`**：启动时用简单的手写解析器读取（支持 `KEY=VALUE` 和 `#` 注释），读取以下变量：

  | 变量 | 默认值 |
  |---|---|
  | LLM_BASE_URL | `https://api.deepseek.com/v1` |
  | LLM_API_KEY | 无 |
  | LLM_MODEL | `deepseek-chat` |
  | PORT | 8000 |
  | LLM_TIMEOUT_MS | 30000（服务端上限；各类调用在客户端另有更短的超时，见 05 第 12 节） |
  | LLM_DAILY_LIMIT | 0，表示不限。公网部署时建议设为 2000；当天超出后 `/api/llm` 返回 `{ ok:false, error:'quota' }`，`/api/llm/status` 返回 `online:false`，游戏自动走离线 |

- `GET /api/llm/status` 返回 `{ online: boolean, model }`，**不返回 Key**。
- `POST /api/llm`：
  - 请求体是 `{ kind, messages, temperature?, max_tokens?, json? }`，大小不超过 64 KB。
  - `kind` 必须属于白名单：radio、talk、advisor、dress、event、chronicle、stone。
  - `max_tokens` 不超过 1200。
  - 转发到 `${BASE}/chat/completions`；`json: true` 时附加 `response_format: { type: 'json_object' }`。如果服务商不支持，去掉这个参数重试一次。
  - 返回 `{ ok: true, content, latencyMs }` 或 `{ ok: false, error }`。
  - 限流为每分钟 30 次。日志只记录 kind、耗时和 token 用量。
- 同时提供 `.env.example`，并把 `.env` 写进 `.gitignore`。`启动校园模型.bat` 改为检查 node 后执行 `node server.mjs`。

---

## 7. AI 层规范

### 7.1 `llm.js`

```js
export async function callLLM(kind, messages, { json = true, timeoutMs = 12000, temperature = 0.7, maxTokens = 600 } = {})
// 返回 { ok, data | text, latencyMs, raw }
```

- 使用 AbortController 控制超时。
- JSON 解析步骤：先去掉 Markdown 代码围栏，再截取第一个 `{` 到最后一个 `}` 之间的内容，然后 `JSON.parse`。
- **只有 radio** 在解析失败时，追加一条"你上一次的输出不是合法 JSON，请只输出 JSON"重试一次。
- 所有调用写入调试日志：kind、耗时、是否回退。
- 全局的 `aiMode`：
  - 自动模式：根据 `/api/llm/status` 判断在线还是离线。
  - 设置里可以强制离线。

### 7.2 降级矩阵

| 功能 | 在线 | 离线或失败时 |
|---|---|---|
| 对讲指令 | LLM 解析，并以角色口吻回话 | `parseOffline` 加模板回话 |
| 和 NPC 对话 | LLM 结合人设和记忆 | 按"好感档 × 话题"选模板句 |
| 局势分析 | LLM 结合状态摘要 | 规则分析：前三大瓶颈加模板 |
| 事件包装 | LLM 改写描述 | 使用原文 |
| 动态事件 | LLM 生成，经 validate 校验 | 从随机池抽 |
| 纪念册 | LLM 生成 JSON | 模板拼装 |
| 校石题字 | LLM 给 3 个候选 | 从模板库中挑 |

**任何一次 AI 调用都不能阻塞模拟**。对讲等待期间游戏处于暂停状态，界面显示"对讲中……"和取消按钮。

### 7.3 状态摘要 `digest(state)`

所有提示词共用同一份摘要，控制在 1200 字以内：

```text
【第237/999天 2023.10.23 多云24℃｜预报:小雨,小雨,晴】
【资金8640万 欠薪0｜质量82 安全71 士气68 信任64｜总进度31%｜落后参考进度12天】
【队伍 土方4(在途0) 结构9(在途2) 装饰0｜塔吊10/需求14】
【政策 作息:加班 安全:标准 质量:达标 雨天:停工 伙食:普通 工资:足额】
【工程】P02教学主楼 主体46%(结构5/5,塔吊4/4,优先) | P06西北宿舍 主体12%(结构2/3,塔吊3/6) | … 只列进行中的包，以及下一个将解锁的包
【瓶颈】1.P06缺塔吊3台 2.P13基础工作面未满 3.装饰队为0，外装将在约60天后开始
【待处理事件】无
【最近记忆】老陈:D150 台风前你下令降臂(+) …
```

---

## 8. 指令执行层（`commands.js`）

指令 schema 的完整定义见 `05-AI-PROMPTS.md §2`。执行层要求：

- `validate(state, cmd)` 返回 `{ ok: true }`，或者 `{ ok: false, code, human }`。`human` 是给角色回话用的中文原因，比如"市场上结构队最多 14 个，现在已经有 13 个"。
- 数量越界时**自动截断，并在回话里说明**，不要直接拒绝。比如要招 5 个，只能招 2 个，就招 2 个并告诉玩家。
- 每条指令执行后返回 `{ ok, summary }`，例如"已招募结构队 ×2，预计第 242 天进场"。
- 指令统计计入 `stats.radioValid`。

---

## 9. 存档

| localStorage 键 | 内容 |
|---|---|
| `campus999.save.v1` | 整个 state，自动存档：每 30 天、每次事件选择后、离开页面时 |
| `campus999.stones` | `[{ text, days, grade, ending, date }]`，最多 12 条，标题画面的校石上轮播显示 |
| `campus999.settings` | 画质、音量、AI 模式、朗读开关、是否跳过教程 |

兼容曾经选择「直接开工」的旧存档：若其 `state.tutorial.fastStart` 为 `true`，继续游戏时仍不出现本局的教学和自动招募引导；当前的新局不再创建此标记。

版本不一致时，提示"存档来自旧版本"，并提供"重新开始"选项。

---

## 10. 测试与验证

| 测试文件 | 覆盖内容 |
|---|---|
| `rng.test.mjs` | 同一种子生成相同序列；状态序列化后能恢复 |
| `weather.test.mjs` | 结果可复现；剧本天气覆盖正确；7–8 月高温频率在 20%–45% 之间 |
| `sim.test.mjs` | 1200 天随机机器人跑下来没有 NaN；前置依赖不被违反；里程碑判定正确；进度款按 30 天结算；58 栋楼的映射完整 |
| `alloc.test.mjs` | 遵守工作面上限、优先级和锁定；塔吊按需分配 |
| `commands.test.mjs` | 越界自动截断；拒绝未知的包；遵守市场上限；拒绝非法政策值 |
| `parser.test.mjs` | ≥ 40 句真实说法（见 `05` 第 6 节）的期望解析结果，通过率 ≥ 85% |
| `events.test.mjs` | 每个事件、每个选项都能执行；旗标和记忆写入正确 |
| `validate.test.mjs` | AI 事件越界被拒；"白送"选项被拒；超长文本被截断 |
| `bridge.test.mjs` | vday 单调不减；各阶段端点值正确；siteDay 分段正确 |
| `scoring.test.mjs` | 边界值；结局判定 |

**截图自检**（`scripts/shot.mjs`）：

- 用 playwright-core 启动本机的 Chrome 或 Edge（指定 `channel: 'chrome'` 或 `executablePath`）。
- 打开 `?debug=1&seed=1&jump=300` 这类地址，用调试接口快进到第 N 天后截图，保存到 `tmp/shots/`。
- 编程 AI 每完成一个视觉相关的任务，都要附上截图路径。

---

## 11. 调试与演示

**`?debug=1` 面板**：

- 显示种子、张力值，以及各包的阶段、WU 和分配到的队伍、塔吊数。
- 操作：快进到第 N 天（无渲染，直接调用 `stepDay`）、加钱、按 id 触发事件、切换 AI 在线/离线。
- 显示最近 20 次 LLM 调用。

**`?demo=1` 演示模式**：

- 固定种子 20230301，跳过教程，使用速度档 3（4 倍速）。
- 在预设时间点**自动输入对讲**（模拟打字效果）。比如：
  - 第 2 天："招三个土方队，先把场地平了"
  - 第 147 天（E04 台风预警弹出后）："全面防台，塔吊全部降臂，停工两天"，作为对 E04 的回答（answer_event A）
- 事件选择使用预设，保证录像效果稳定。

**章节试玩**（独立体验与评审演示）：主页底部入口打开独立卡片面板，标明各节点日期和可做的选择。数据来自 `assets/game/demo-saves/*.json` 中的 7 份预设快照（原六章和惊蛰短试玩）；试玩不写正式存档，回主页后「继续」只载入已有的正式存档。独立惊蛰章可用 `?chapter=term-echo`，玩法结束显示规则记录的纪念册节选，不触发正式竣工结算。用 `node scripts/make-echo-save.mjs` 只更新这一章的快照。

---

## 12. 性能与兼容

- **目标**：1080p 下，集显笔记本在"中"画质时 ≥ 40 FPS，独显 ≥ 60 FPS。
- **UI 更新**：最多 10 次/秒；文本用 `textContent`，有变化才写入。
- **对讲语音**：使用 `webkitSpeechRecognition`（zh-CN），不支持时隐藏麦克风按钮。⚠️ Chrome 的语音识别依赖境外服务，国内网络可能失败，所以失败时要提示"请改用键盘输入"。Edge 通常可用。
- **朗读**：使用 `speechSynthesis`，为不同角色设置不同的 pitch 和 rate，默认关闭。
- **出错处理**：全局 `onerror` 弹出提示并记录日志，不中断游戏循环。
