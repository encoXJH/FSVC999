# 06 · 任务卡（给编程 AI 的施工单）

> 这份文档把整个项目拆成 20 多张任务卡，每张卡都能在**一次 AI 会话**里做完，并且有明确的验收标准。
> 人（指挥官）的工作：按 `08-PLAN.md` 的顺序，把"通用开工提示词"和卡号发给编程 AI，然后按卡上的"验收"一条条检查。
> 编程 AI 的工作：只做当前这张卡，做完交出证据，更新 `PROGRESS.md`。

---

## 0. 怎么用这份文档

1. **一张卡开一个新会话。**上下文越干净，AI 越不容易跑偏。做完一张卡就关掉会话，下一张卡重新开。
2. **发提示词**：复制第 1 节的"通用开工提示词"，把 `{卡号}` 换成要做的卡号，例如 `T05-A`。如果这张卡有"额外叮嘱"，接在后面一起发。
3. **AI 先复述再动手**：通用提示词要求 AI 先用几行字复述计划。复述有明显偏差时，直接回"不对，第 X 条应该是……"。
4. **验收**：按卡上"验收"一栏，亲自看一遍（跑命令、打开浏览器、看截图）。全部通过才算完成。
5. **没通过**：用第 4 节的"修 bug"或"纠偏"提示词，**在同一个会话里**继续让它改。连续两轮还修不好，就用"卡住了"提示词，或者 `git reset --hard` 回到上一张卡的提交，重新开会话再做一次。
6. **提交**：验收通过后确认 AI 已经 `git commit`，再开下一张卡。

**卡片编号说明**：任务卡是 `T00`–`T19`（两位数字，带 `-A`、`-B` 的是同一张卡拆成的两次会话）。`04-STORY.md` 里的教程步骤编号是 `G1`–`G10`，两者不是一回事。

---

## 1. 通用开工提示词（每张卡都用这一段）

```text
你是《999天：一座校园的诞生》项目的编程 AI。本次任务卡：{卡号}。

【开工前】
1. 完整阅读仓库根目录的 AGENTS.md，严格遵守其中的黄金规则和禁止事项。
2. 阅读 docs/game/PROGRESS.md，了解已完成的卡、遗留问题和文档问题。
3. 阅读 docs/game/06-TASKS.md 中 {卡号} 这张卡，以及卡片"必读"一栏列出的文档章节。必读之外的文档，需要时再查，不要整本通读。
4. 先用 5–10 行向我复述：你要新建或修改哪些文件、按什么顺序做、怎么验收、有哪些不确定点。
   不确定点请按 AGENTS.md 第 8 节的文档优先级自行选择并说明理由，然后直接开始，不必等我确认。
   只有以下情况必须停下来问我：要删除已有文件、要修改 src/layout.js 或 src/timeline.js 的数据、要新增 npm 依赖。

【做的时候】
- 只做本卡范围内的事。发现范围外的问题，记到 PROGRESS.md 的"遗留问题"，不要顺手改。
- 数值只能来自 03-DATA.md，面向玩家的文字只能来自 04-STORY.md，提示词只能来自 05-AI-PROMPTS.md。不许自己编数值和台词；文档里确实缺的，用"TODO(缺文档)"标出，并记到 PROGRESS.md 的"文档问题"。
- 写完一个模块就跑一次相关测试，不要攒到最后。

【交付】
1. 运行本卡"验收"一栏里的全部命令，把关键输出（测试通过数、截图路径、curl 结果）贴出来。
2. git add 并 git commit，提交信息格式："{卡号}: 一句话摘要"。
3. 按模板更新 docs/game/PROGRESS.md，并一起提交。
4. 最后输出一份"交付报告"：
   - 改动的文件列表
   - 验证证据
   - 没做完或有风险的地方（如实写，不要美化）
   - 建议的下一张卡
```

> 如果你用的工具不会自动读 `AGENTS.md`（比如部分网页版 AI），在提示词最前面加一句："仓库根目录的 AGENTS.md 是项目规则，请先读它。"

---

## 2. 依赖关系与推荐顺序

```text
T00 仓库准备
 └─ T01 服务器与模式路由（含截图工具）
     ├─ T02-A 数值数据 ─┬─ T03 模拟核心 ─┬─ T04 天气
     │                  │                ├─ T07 指令与离线解析 ─ T08 LLM 与对讲 ─┐
     │                  │                └─ T05-A 渲染桥接 ─ T05-B 拾取/镜头/天气画面
     │                  │                         └─ T06 界面 ─┬─ T14 存档设置
     ├─ T02-B 文本数据 ─┴──────────────────────────────────────┼─ T09 事件系统 ─┬─ T10 工友与记忆
     │                                                         │                ├─ T11 AI 导演
     │                                                         ├─ T12 开场与教程  └─ T16 数值平衡
     │                                                         └─ T13-A 结局流程 ─ T13-B 纪念册与校石
     └─ T15 音频（素材到位后随时可做）   T17 打磨   T18 演示与调试   T19 发布
```

| 卡 | 名称 | 前置 | 预计时长 | 可以并行的卡 |
|---|---|---|---|---|
| T00 | 仓库准备 | 无 | 0.5 h | |
| T01 | 服务器、模式路由、截图工具 | T00 | 2 h | T02-A、T02-B |
| T02-A | 数值数据搬运 | T00 | 1.5 h | T01、T02-B |
| T02-B | 文本数据搬运 | T00 | 2 h | T01、T02-A |
| T03 | 模拟核心 | T02-A | 3 h | |
| T04 | 天气 | T03 | 1 h | T05-A、T07 |
| T05-A | 渲染桥接 | T01、T03 | 3 h | T04、T07 |
| T05-B | 拾取、镜头、天气画面、画质 | T05-A、T04 | 2 h | T07 |
| T06 | 游戏界面 | T05-A | 3 h | T07 |
| T07 | 指令与离线解析 | T03 | 2.5 h | T04、T05、T06 |
| T08 | LLM 层与对讲机 | T06、T07 | 2.5 h | T09 |
| T09 | 事件系统 | T02-B、T06 | 3 h | T08 |
| T10 | 工友、记忆、工友档案 | T08、T09 | 2.5 h | T11、T13-A |
| T11 | AI 导演与动态事件 | T08、T09 | 2 h | T10 |
| T12 | 标题、开场、教程 | T06、T09 | 2 h | T13-A |
| T13-A | 竣工演出、结局、字幕、评分页 | T06、T09 | 2.5 h | T12 |
| T13-B | 纪念册与校石（AI） | T13-A、T08 | 2 h | T15 |
| T14 | 存档与设置 | T06 | 1 h | 任意 |
| T15 | 音频 | T06 | 1.5 h | 任意 |
| T16 | 数值平衡 | T09（最好 T11 之后再跑一轮） | 2 h | |
| T17 | 打磨与性能 | 全部功能卡 | 3 h | |
| T18 | 演示模式、章节跳转、调试面板 | T13-A、T16 | 2 h | T17 |
| T19 | 发布打包 | 全部 | 2 h | |

> **并行的原则**：同一时间最多开两个编程会话，并且两边**不能改同一个文件**。最安全的并行组合是"一边做逻辑（`src/game/*.js` 纯逻辑、`tests/`），一边做表现（`src/main.js`、`construction.js`、`ui/`）"，或者"一边写代码，一边搬文本数据"。两边都完成后再分别提交。

---

## 3. 任务卡

### T00 · 仓库准备

- **目标**：得到一个干净、可测试的起点。文档入库，建立 `game` 分支，打好基线标签。
- **前置（人先做）**：按 `README.md` 第 3 节，把文档包复制进仓库根目录。
- **必读**：AGENTS.md 全文；02 第 2 节（package.json 部分）。
- **改动文件**：`package.json`、`.gitignore`、`tests/smoke.test.mjs`、`src/game/`、`assets/game/` 下的空目录（放 `.gitkeep`）、`docs/game/PROGRESS.md`。
- **要求**：
  1. `git status` 有未提交的改动时，先列出来问人：保留还是丢弃。不要自作主张。
  2. 在当前提交上打标签 `film-baseline`，然后新建并切换到分支 `game`。以后所有工作都在 `game` 分支上。
  3. `package.json`：`"type"` 改为 `"module"`，`"name"` 改为 `"campus-999"`，scripts 按 02 第 2 节填写。保留 `three` 和 `playwright-core` 两个依赖，不加新依赖。
  4. `.gitignore` 包含：`node_modules/`、`.env`、`tmp/`、`*.log`。
  5. `tests/smoke.test.mjs`：用 `node:test` 导入 `src/layout.js`，断言 `BUILDINGS.length === 58`，并且每栋楼都有 `id` 和 `sched`。
  6. 按目标目录结构建好空目录：`src/game/{ai,ui,data}`、`tests`、`scripts`、`assets/game/{portraits,audio,img,demo-saves}`。
- **验收**：
  - `npm test`：1 个测试通过。
  - `git tag` 能看到 `film-baseline`，`git branch` 显示当前在 `game`。
  - 用原来的方式（`python -m http.server 8000`）打开页面，静态查看器照常显示。
- **额外叮嘱**：无。

---

### T01 · 服务器、模式路由、截图工具

- **目标**：
  - 用 `node server.mjs` 取代 Python 服务器，并提供 `/api/llm` 代理。
  - 实现 `?mode=game|film|viewer` 路由，影片模式能在浏览器里实时播放。
  - 做出 `scripts/shot.mjs`，以后所有画面类任务都靠它自检。
- **前置**：T00。
- **必读**：
  - 02 第 1、2 节，第 5.4 节（film 部分），第 6 节（服务器），第 10 节（截图自检）。
  - 05 第 11 节（安全）、第 12 节（服务商表）。
  - AGENTS.md 第 4 节 `main.js` 那一行。
- **改动文件**：`server.mjs`、`.env.example`、`scripts/shot.mjs`、`src/game/boot.js`、`src/main.js`（最小改动）、`index.html`（入口改为 boot.js）、`启动校园模型.bat`、`tests/server.test.mjs`。
- **要求**（按顺序做）：
  1. **先做截图工具，再动 main.js。**
     - `scripts/shot.mjs` 用 playwright-core 启动本机浏览器。依次尝试 `channel: 'msedge'`、`channel: 'chrome'`，也支持环境变量 `CHROME_PATH`。
     - 支持三种用法：
       - `--url "<地址>" --out <文件> [--wait <毫秒>]`：打开地址，截图。
       - `--film <秒数> --out <文件>`：打开页面，等 `window.sceneReady()` 为 true，把 `window.envOverride` 和 `window.camOverride` 设为 null，调用 `window.renderAt(秒数)`，**在同一个 evaluate 里**用 `canvas.toDataURL()` 取图并保存。
       - `--diff a.png b.png`：在浏览器里用 canvas 逐像素比较，输出差异像素比例（单通道差值大于 8 算一个差异像素）。
     - 无头模式下 WebGL 起不来时，自动加 `--enable-unsafe-swiftshader` 重试；还不行就用有头模式。
  2. 在**还没改动的代码**上（可以用 `git stash` 或在 `film-baseline` 标签上），截两张基线图：`tmp/shots/baseline-film-60.png` 和 `tmp/shots/baseline-film-95.png`。
  3. `server.mjs`：严格按 02 第 6 节实现。`.env.example` 写清四个服务商的 BASE_URL 和模型名示例（05 第 12 节），Key 留空。
  4. `main.js` 最小改动：
     - 把第 335 行以后"直接启动静态查看器"的代码，包进导出函数 `startViewer()`。
     - 导出 `init`、`renderAt`，以及 renderer、scene、camera、composer、constr、trees 等后续卡要用的对象（可以导出一个 `core` 对象）。
     - **不动渲染逻辑本身**。`window.renderAt`、`window.TL`、`window.sceneReady` 保留。
  5. `boot.js`：
     - 读 `?mode`，默认 `game`。
     - `viewer`：调用 `startViewer()`。
     - `film`：新写 `filmLoop`。显示 `#ui`，`t` 从 0（或 `?t=` 参数）按真实时间播放到 `TL.DURATION`，播完停在最后一帧；空格键暂停或继续。
     - `game`：本卡先显示查看器，再在左上角叠一行"游戏模式开发中"。
  6. `.bat`：检查 `node`，第一次运行时执行 `npm install`，然后 `node server.mjs`，再打开浏览器。不再依赖 Python。
  7. `tests/server.test.mjs`：在随机端口启动服务器，测试以下几项：
     - `/` 返回 html。
     - `/../package.json` 被拒绝。
     - `/api/llm/status` 在没有 Key 时返回 `online:false`，并且响应里不含 Key。
     - `POST /api/llm` 带非法 kind 时返回 400。
- **验收**：
  - `npm test` 全部通过。
  - `npm start` 后，三个地址都正常：
    - `/?mode=viewer`：和原来一样。
    - `/?mode=film`：影片从头播放，能看到章节字幕和天数计数。
    - `/`：查看器加"开发中"提示。
  - `node scripts/shot.mjs --film 60 --out tmp/shots/after-film-60.png`，然后和基线图 `--diff`，差异小于 0.5%。t=95 同样。
  - 浏览器开发者工具的 Network 面板里，看不到任何 Key。
- **额外叮嘱**：
  > 截图工具是后面所有画面任务的"眼睛"，请确保它在 Windows 上能用 Edge 跑通。基线截图必须在改 main.js 之前截。

---

### T02-A · 数值数据搬运

- **目标**：把 `03-DATA.md` 原样搬成 `src/game/data/*.js`，并用测试保证数据自洽。
- **前置**：T00。可以和 T01、T02-B 并行。
- **必读**：03 全文；02 第 3 节（状态结构）；AGENTS.md 第 5 节（目录）。
- **改动文件**：`src/game/data/config.js`、`packages.js`、`trades.js`、`policies.js`、`climate.js`、`weather-script.js`、`achievements.js`、`aliases.js`；`tests/data.test.mjs`。
- **要求**：
  1. **原样搬运**，不改任何数值。每个常量上方写注释，注明来源，比如 `// 03 §8`。
  2. 03 第 1、4、6–10、13 节的常量和公式参数放进 `config.js`；其他各节按文件名对号入座。
  3. 工程包和建筑的对应关系，用 `src/layout.js` 里的建筑 `id`。
  4. 只导出纯数据（对象、数组、常量），不写逻辑。数据对象最外层用 `Object.freeze`。
  5. `tests/data.test.mjs` 检查以下几项：
     - 58 栋建筑**每栋恰好属于一个工程包**，不漏也不重。
     - 每个包的前置包都存在，且不构成循环依赖。
     - 每个包的阶段序列合法：只能用 SITE、EX、FD、ST、TR、FA、OUT，且顺序正确。
     - 气候表有 12 个月。
     - 剧本天气的日期在 1–1199 之间。
     - 别名表里引用的包号都存在。
     - 16 个成就的 key 和 03 第 11 节一致。
- **验收**：`npm test` 全部通过；随机抽查 5 个数值，和 03 文档一致。
- **额外叮嘱**：
  > 这是搬运工作，不是设计工作。看到你觉得"不合理"的数值，也照抄，然后写进 PROGRESS 的"文档问题"。

---

### T02-B · 文本数据搬运

- **目标**：把 `04-STORY.md` 的人物、事件、教程、闲话、结局、字幕和离线模板，搬成结构化的 JS 数据。
- **前置**：T00。可以和 T01、T02-A 并行（只碰 `data/` 下的文本文件）。
- **必读**：04 第 0 节（文本规范、效果记法、数据结构），然后**按节逐段**处理第 2–8 节。不要一次读完 04 全文再写，容易漏。
- **改动文件**：`src/game/data/npcs.js`、`events.js`、`endings.js`、`text.js`；`tests/text.test.mjs`。
- **要求**：
  1. 事件严格按 04 第 0.3 节的结构。`effects` **保留 04 的记法字符串**（例如 `'aff.chen +5'`），由 T09 的解释器解析。这样搬运最不容易出错。
  2. `npcs.js`：六位工友的卡片（姓名、称呼、性格、口头禅、加成规则）、三段口述实录（带解锁阈值 20、50、80），以及次要人物。
  3. `text.js`：
     - 教程 G1–G10
     - 工友闲话、政策评语
     - 第 8 节的全部离线模板：对讲回话、聊天分档、局势分析、纪念册、校石候选。
  4. `endings.js`：
     - 各结局文本和工友后记
     - 片尾字幕全文，含建设者名录和声明。**声明一个字都不能改。**
  5. 所有中文原样保留，包括标点和占位符（如 `{player}`、`{N}`）。
  6. `tests/text.test.mjs` 检查以下几项：
     - 事件 id 不重复。
     - 每个选项都有 `key`、`label`、`hint`、`tag`，且 `tag` 属于 safe、fast、cheap、moral。
     - 每条 effect 字符串的第一个词，都在 04 第 0.2 节的记法表里。
     - `chain` 引用的事件 id 都存在。
     - `art` 字段的值都在 `07-ASSETS.md` 第 3 节的插画清单里。
     - 字幕里包含"人物、口述与名录均为虚构"这句。
- **验收**：
  - `npm test` 全部通过。
  - 事件总数和 04 一致：E01–E26，加上 E09b、E14x、E14M、E16b，再加随机池 R01–R12 和 R_COLLAPSE。数量请对照 04 自己数，并写进交付报告。
- **额外叮嘱**：
  > 04 很长（约 7 万字符），请按节处理：读一节、写一节、跑一次测试。不要概括、不要改写、不要"润色"任何一句台词。

---

### T03 · 模拟核心

- **目标**：实现纯逻辑的每日推进 `stepDay(state)`。不需要画面，在 Node 里就能把 999 天跑完。
- **前置**：T02-A。
- **必读**：02 第 3、4 节；03 第 1–11 节；01 第 3–8 节（理解意图）。
- **改动文件**：`src/game/rng.js`、`state.js`、`alloc.js`、`economy.js`、`milestones.js`、`scoring.js`、`sim.js`、`events.js`（只放空接口）、`director.js`（只放空接口）；`tests/helpers/bot.mjs`；`tests/rng.test.mjs`、`alloc.test.mjs`、`sim.test.mjs`、`scoring.test.mjs`。
- **要求**：
  1. 严格按 02 第 4 节的 14 步顺序实现。每一步写成一个小函数，`stepDay` 只负责按顺序调用。
  2. **纯函数约束**（AGENTS 黄金规则 5）：不碰 DOM 和 Three.js，不用 `Math.random`、`Date.now`。
  3. **天气先用桩函数**：`weatherFor` 永远返回晴天、25℃。T04 会替换它。
  4. **事件先留接口**：第 3 步和第 12 步只调用 `events.check(state)` 和 `director.tick(state)`，本卡里先写成空函数。
  5. `scoring.js` 实现 03 第 10 节的计分、评级和结局判定。结局判定顺序：失败 → C → S → A → B（见 01 第 16 节）。成就判定先实现不依赖事件的几个。
  6. `tests/helpers/bot.mjs` 导出 `runBot(strategy, seed, maxDays)`，T16 会复用。本卡先实现 balanced 一种策略（行为见 03 第 14 节）。
  7. 测试按 02 第 10 节的表格实现：rng、alloc、sim、scoring 四个测试文件。
- **验收**：
  - `npm test` 全部通过。
  - 运行 `node -e "import('./tests/helpers/bot.mjs').then(m=>console.log(m.runBot('balanced',1,1199).summary))"`，输出竣工天数、利润率和评分，并且没有 NaN。
  - 数值暂时不准没关系，T16 再调。但要把这次的输出写进 PROGRESS 作为基准。

---

### T04 · 天气

- **目标**：用确定性的天气生成器替换 T03 的桩函数，包括剧本天气覆盖和 3 天预报。
- **前置**：T03。
- **必读**：03 第 12 节全部；02 第 4 节第 1 步。
- **改动文件**：`src/game/weather.js`、`sim.js`（接入）、`tests/weather.test.mjs`。
- **要求**：
  1. `weatherFor(seed, day)` 是 `(seed, day)` 的纯函数，内部用 `seed` 和 `day` 派生独立的随机数，不消耗 `state.rng`。这样预报和实际天气永远一致。
  2. 先按 03 第 12.2 节的月度气候表生成，再用第 12.3 节的剧本天气覆盖（台风"杜苏芮""海葵""格美"等）。剧本里"预报为 typhoon、实际为 cloudy"的日子，要让预报和实际不同。
  3. `forecast(seed, day, 3)` 返回之后 3 天的天气。
  4. 台风前 3 天产出 `weatherWarn` 输出，供 UI 和事件使用。
- **验收**：
  - `npm test` 通过，`weather.test.mjs` 覆盖 02 第 10 节列出的三项。
  - 输出一年的天气统计表（各类型天数、按月分布）贴进交付报告，并肉眼确认 7–8 月高温多、3–6 月雨多。

---

### T05-A · 渲染桥接（核心）

- **目标**：让 3D 校园**跟着模拟状态长出来**。每栋楼按所属工程包的进度，独立播放施工动画。
- **前置**：T01、T03。可以和 T04、T07 并行（本卡只碰渲染文件和 `visual-bridge.js`）。
- **必读**：
  - 02 第 5.1–5.4 节；03 第 1 节（`SPEEDS`）、第 2 节（包和楼的对应）；AGENTS.md 第 4 节。
  - 源码：`src/construction.js` 的 `update` 函数（约第 1290 行起）、`src/world.js` 里用到 `U.day` 和 `trees.update` 的地方、`src/main.js` 的 `renderAt`。
- **改动文件**：`src/game/visual-bridge.js`、`src/construction.js`、`src/main.js`、`src/game/boot.js`、`tests/bridge.test.mjs`。
- **要求**：
  1. `visual-bridge.js`：实现 02 第 5.1 和 5.2 节的 `targetVday`、`stagger`、`siteDay`，以及每帧的平滑。这部分是纯函数，写进 `bridge.test.mjs`。
  2. `construction.update(day, t, env)`：按 02 第 5.3 节改成同时接受数字或函数。**传数字时，行为必须和原来完全一样。**
  3. `main.js`：按 02 第 5.4 节拆出 `applyEnvironment`、`updateScene`、`renderFrame`。`renderAt(t)` 改为调用这三个函数，行为不变。
  4. `boot.js` 的 game 模式：创建 state，每帧按速度档推进 `stepDay`（档位和每秒天数见 03 第 1 节 `SPEEDS`），再通过桥接渲染。用累加器处理小数天，一帧最多推进 3 天，防止卡顿时一次跳太多。
  5. 阴影按 02 第 5.4 节节流。
  6. **最小调试接口**（T18 会扩充成完整面板）：
     - `window.__game = { state, jump(n), setSpeed(k), hire(trade, n), finishAll() }`
     - `?debug=1&seed=1&jump=300` 加载后直接快进到第 300 天（不渲染中间过程）。
     - 快进时用简单的自动策略招人，否则楼不会长：土方 4、结构 8、装饰 6（第 330 天以后）、塔吊 10。
- **验收**：
  - `npm test` 通过，含 bridge 测试。
  - **影片回归**：film 模式在 t=60 和 t=95 的截图，和基线图的差异小于 0.5%。这一条不过，本卡就不算完成。
  - 用截图工具截以下几张，贴出路径：
    - `?mode=game&debug=1&seed=1&jump=1`：空地。
    - `jump=150`：有基坑、有围挡，个别楼刚出地面。
    - `jump=400`：多栋楼主体在建，有塔吊。
    - `jump=700`：多数楼外装完成，开始做景观。
    - 调用 `__game.finishAll()` 后：完整校园，和 viewer 模式基本一致。
  - 1 倍速下，屏幕上能看到楼层平滑地一层层长高，没有闪烁和跳变。
- **额外叮嘱**：
  > 这是整个项目技术风险最高的一张卡。请先改 construction.js 并跑影片回归，确认没破坏原片，再接游戏模式。每完成一步都截图对比。如果同一个包里的楼长得不自然，优先调 stagger 参数，不要改 layout.js 里的 sched。

---

### T05-B · 拾取、镜头、天气画面、画质档位

- **目标**：鼠标能指楼、点楼，镜头能飞过去；天气在画面上看得见；低配电脑也能跑。
- **前置**：T05-A、T04。
- **必读**：02 第 5.4 节（阴影、画质）、5.5 节、5.6 节；03 第 12.1 节（天气视觉参数）；`src/controls.js`。
- **改动文件**：`src/game/picking.js`、`src/game/camera.js`、`src/controls.js`、`src/main.js`（天气参数）、`src/construction.js`（可选的 `env.wind`）。
- **要求**：
  1. 拾取用不可见的代理盒，悬停检测节流到 10 Hz，按 02 第 5.6 节输出 `{ pkg, bid }`。
  2. `camera.flyTo(center, radius)`：1.2 秒缓入缓出，飞行时禁用用户输入。
  3. `controls.js`：输入框获得焦点时，屏蔽方向键和 T、R 快捷键。
  4. 天气参数用 1.5 秒插值过渡。台风时镜头轻微抖动，塔吊吊臂摆动加大。高温时画面偏暖。
  5. 画质三档按 02 第 5.4 节的表格实现，提供 `setQuality('high'|'mid'|'low')`。
- **验收**：
  - 悬停在教学楼上，控制台能打印出包号和楼 id。点击后镜头平滑飞过去。
  - 截图对比：同一天、同一机位，晴天、大雨、台风、高温四张图，差别肉眼明显。
  - 低画质档下，FPS 比中档明显更高（用开发者工具的性能面板，或 T18 之前临时在角落显示 FPS）。

