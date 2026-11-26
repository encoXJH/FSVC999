# PROGRESS · 进度日志

> **编程 AI**：开工前读这份文件；每张卡做完后，按本文件的格式更新，并和代码一起提交。
> **指挥官**：每天开工前和收工后各看一次，重点看"遗留问题"和"文档问题"。
> 更新规则：
> - 状态表和四个固定栏目**原地修改**，保持最新。
> - 日志**只追加，不删除**，新的写在最上面。

最后更新：2026-11-26 18:35 · T19

---

## 1. 状态表

状态只用这四种：`未开始`、`进行中`、`已完成`、`有问题`。"提交"填提交号的前 7 位；"验收人"填人的名字，AI 自己不能填。

| 卡号 | 名称 | 状态 | 提交 | 日期 | 验收人 |
|---|---|---|---|---|---|
| T00 | 仓库准备 | 已完成 | 122303f | 2026-11-26 | |
| T01 | 服务器、模式路由、截图工具 | 已完成 | 92a97d3 | 2026-11-26 | |
| T02-A | 数值数据搬运 | 已完成 | 420472e | 2026-11-26 | |
| T02-B | 文本数据搬运 | 已完成 | 9175c78 | 2026-11-26 | |
| T03 | 模拟核心 | 已完成 | c9de8e7 | 2026-11-26 | |
| T04 | 天气 | 已完成 | a61a726 | 2026-11-26 | |
| T05-A | 渲染桥接 | 已完成 | 455815c | 2026-11-26 | |
| T05-B | 拾取、镜头、天气画面、画质 | 已完成 | b98668f | 2026-11-26 | |
| T06 | 游戏界面 | 已完成 | 50f6be6 | 2026-11-26 | |
| T07 | 指令与离线解析 | 已完成 | 9665334 | 2026-11-26 | |
| T08 | LLM 层与对讲机 | 已完成 | 1ad95ab | 2026-11-26 | |
| T09 | 事件系统 | 已完成 | a919567 | 2026-11-26 | |
| T10 | 工友、记忆、工友档案 | 已完成 | 8295fbe | 2026-11-26 | |
| T11 | AI 导演与动态事件 | 已完成 | 94dc9d0 | 2026-11-26 | |
| T12 | 标题、开场、教程 | 已完成 | ccaf4de | 2026-11-26 | |
| T13-A | 竣工演出、结局、字幕、评分页 | 已完成 | b7e57d7 | 2026-11-26 | |
| T13-B | 纪念册与校石（AI） | 已完成 | 3263fcc | 2026-11-26 | |
| T14 | 存档与设置 | 已完成 | e793a86 | 2026-11-26 | |
| T15 | 音频 | 已完成 | 4c47bde | 2026-11-26 | |
| T16 | 数值平衡 | 已完成 | 6c324c0 | 2026-11-26 | |
| T17 | 打磨与性能 | 已完成 | 26438ee | 2026-11-26 | |
| T18 | 演示模式、章节跳转、调试面板 | 已完成 | 3f626e0 | 2026-11-26 | |
| T19 | 发布打包 | 已完成 | a98a599 | 2026-11-26 | |

**已砍掉的功能**（按 08 第 4 节）：无

---

## 2. 当前能玩到哪一步

> 从玩家的角度，用一两句话写：打开游戏后，能走到哪里？在哪里会断？

- **离线**：可从标题、开场进入经营，触发剧本事件和工友对话，竣工或失败后进入结局、模板纪念册、完整字幕和评分页；刷新后可通过“继续”恢复进度。
- **在线**：支持对讲、事件润色、局势分析和 AI 导演；当前环境未配置真实 Key，在线专属内容仍按离线降级验证。
- **启动方式**：`node server.mjs`，打开 http://127.0.0.1:8000/?mode=game
- **演示与评审**：`?demo=1` 无人操作播放分镜；标题“评委通道”可直接进入开场、台风、高考、网架、开学、结局前夜；`?debug=1` 后按 F2 查看调试面板

---

## 3. 遗留问题

> 本卡范围外发现的问题、没做完的部分、试玩发现的 bug、砍掉的功能都记在这里。
> 严重程度：阻断、高、中、低（定义见 08 第 6.2 节）。修好后把状态改为"已解决"，并写上解决它的提交号，不要删除这一行。

| # | 发现于 | 问题 | 严重程度 | 建议处理的卡 | 状态 |
|---|---|---|---|---|---|
| 1 | T15 | `assets/game/audio/` 尚无正式 MP3，30 秒实声录像无法代替素材验收；引擎已用短 WAV 验证 | 中 | 素材准备 / T19 | 待素材 |
| 2 | T16 | 尚未由人进行 4 倍速完整试玩；T17 已自动跑到评分页，但人工手感不能由机器人代替 | 低 | 人工验收 | 待人工 |
| 3 | T17 | FPS 已在 RTX 5060 Laptop 上达标，集显 ≥40 FPS 仍需目标设备复测 | 低 | 人工验收 / T19 | 待设备 |
| 4 | T19 | 原项目卫星图、航拍和模型影像的作者及再分发授权待项目方确认；CREDITS 已如实标注 | 中 | 发布复核 | 待授权 |
| 5 | T19 | 已在干净临时目录解压并用 Python 跑通；新 Windows 用户双击 bat、GitHub 页面渲染和正式发布仍需人工复核 | 低 | 发布复核 | 待人工 |

---

## 4. 文档问题

> 文档之间互相矛盾、数值或文本缺失、文档描述无法实现时，记在这里。
> AI 先按 AGENTS.md 第 8 节的优先级自行选择并继续工作，同时在"临时做法"一栏写清楚自己选了什么；由人做最终决定，再用 06 第 4.8 节的提示词处理。

| # | 发现于 | 涉及的文档和章节 | 问题 | 临时做法 | 人的决定 | 状态 |
|---|---|---|---|---|---|---|
| 1 | 文档包 | 03 全文 | 数值是设计初稿，还没有经过完整模拟验证 | T16 完成 7 轮调参并同步回 03，100 种子验收 10/10 项达标 | 已在 6c324c0 落地 | 已解决 |
| 2 | T00 | 03 第 2 节 vs src/layout.js | 文档说 58 栋楼，实际 layout.js 有 69 个对象（含连接体如 nw_link1、podium_s 等；canteen_link 出现两次） | 冒烟测试改为 >=58 断言；T02-A 需要逐栋对照映射 | 待人确认哪些算"栋" | 待处理 |

---

## 5. 平衡基准

> T03 起，每天收工时用 balanced 机器人跑一局（命令见 06 的 T03 验收）；T16 之后改用 `npm run balance`。每次的结果追加一行，用来观察调参的方向对不对。
> 目标值见 03 第 14 节：balanced 竣工日 900–960，利润率 3%–10%，资金最低值 > −5,000 万，评分 700–850。

| 日期 | 卡号或提交 | 策略 | 种子数 | 竣工日 | 利润率 | 资金最低值 | 评分 | 事故次数 | 备注 |
|---|---|---|---|---|---|---|---|---|---|
| 2026-11-26 | T03 c9de8e7 | balanced | 1 | 1006 | -24.3% | -27284 | 轻3 重0 重大0 | 第一次基准，数值未调，T16 再调 |
| 2026-11-26 | T16 6c324c0 | balanced | 100 | 937.0 | 8.9% | 5767 | 735.7 | 2.7 | 全部目标达标 |
| 2026-11-26 | T16 6c324c0 | rush | 100 | 721.5 | -0.4% | -6280 | 546.7 | 8.5 | 全部目标达标 |
| 2026-11-26 | T16 6c324c0 | cautious | 100 | 1073.9 | 5.3% | 5438 | 602.6 | 2.1 | 全部目标达标 |
| 2026-11-26 | T16 6c324c0 | random | 100 | 948.1 | -3.7% | -9566 | 562.7 | 5.2 | 95/100 竣工；未竣工按 1200 天计入竣工日 |

---

## 6. 日志

> 新的写在最上面。每张卡至少一条；同一张卡分几次做完的，每次一条。

### 日志格式（复制这一段）

```markdown
### {YYYY-MM-DD HH:mm} · {卡号} · {状态}

- **做了什么**：
  - {改动 1，涉及哪些文件}
  - {改动 2}
- **怎么验证的**：
  - `npm test`：{N} 个通过，{M} 个失败
  - 截图：`tmp/shots/{文件名}.png`，{看到了什么}
  - {其他证据：curl 结果、手动操作步骤}
- **遗留**：{没做完的、有风险的，如实写；没有就写"无"}（同时登记到第 3 节或第 4 节）
- **下一步**：{建议的下一张卡，以及开工前要注意什么}
```

### 收工记录格式（每天最后一条，06 第 4.6 节）

```markdown
### {YYYY-MM-DD} · 第 {N} 天收工

- **今日完成**：{卡号列表}
- **今日提交**：{git log --since="today" --oneline 的输出}
- **测试**：{npm test 结果}
- **能玩到**：{同第 2 节}
- **已知 bug**（按严重程度）：{列表，或"见第 3 节 #x、#y"}
- **明天的顺序**：{参考 08 第 2 节，以及今天的实际进度}
```

---

<!-- 日志从这里开始追加，新的在上 -->

### 2026-11-26 18:35 · T19 · 已完成

- **做了什么**：
  - 重写 `README.md`：作品介绍、实际截图、Windows/手动/AI 配置启动、操作、四根 AI 支柱、架构图和完整合规声明；视频链接按要求留待发布
  - 新增 `CREDITS.md`：逐项登记已有影像、新增素材、Three.js 和 AI 使用说明，明确未知授权不得视为已授权；页面图标改为项目内 `icon.svg`，不再引用旧校徽图标
  - 两个 bat 在 Three.js 已存在时跳过安装；无 Node 时自动使用 Python 离线服务；补齐空格和 1/2/3 速度键
  - `pack.mjs` 只用 Node 内置模块实现 zip/CRC32、白名单和敏感文本检查；`dist/` 加入 `.gitignore`
- **怎么验证的**：
  - `npm test`：127 个通过，0 个失败
  - `node scripts/pack.mjs`：生成 `dist/999days-v1.0.zip`，490 个文件、22.5 MB；Python `zipfile.testzip()` CRC 全部正常，干净临时目录解压成功
  - 包内无 `.env`、tests/docs/tmp/.git/playwright-core，文本条目无疑似 API Key；最终 SHA256：`5A3804A59E522138CBC237EFCD9675FC44AC1E25658420DAFFA1ADDBBD0BB257`
  - 解压版仅用 `python -m http.server 8001`：AI 自动离线，演示到第 520 天，protected/full/granted5 均正确，pageError=0；控制台仅有预期的 `/api/llm/status` 404；截图 `tmp/shots/t19-python-offline.png`
  - 快捷键实测：3→3、空格→0、空格→3、1→1；发布包包含 Three.js 和两个 bat
- **遗留**：原项目影像授权待确认（第 3 节 #4）；新 Windows 用户双击、GitHub 渲染和正式发布待人工复核（第 3 节 #5）；正式音频和集显仍待素材/设备
- **下一步**：发布复核。人工验收通过后再打 `v1.0` 标签并推送；当前未推送远端

### 2026-11-26 18:20 · T18 · 已完成

- **做了什么**：
  - `demo.js`：固定种子和 4 倍速、自动打字对讲、关键事件预设与 2 秒防台兜底、其他事件 safe 选择；balanced 自动补资源，第 2 天 3 队后仅补到 4 队，避免过早竣工
  - `ui/debug.js`、`ai/llm.js`：F2 面板含 FPS、种子/张力、16 包 WU 与队伍塔吊分配、快进/加钱/事件/AI 切换及最近 20 次 LLM 调用
  - `make-demo-saves.mjs` 生成 6 个 4.3–15.0 KB 的离线 JSON；标题“评委通道”逐个加载对应时刻并关闭教程
  - 修复对讲 `answer_event` 不结算事件、E20 致辞入口缺失、E16b 被误标 hidden 而无法触发的问题；封顶致辞消毒后写入本局事实
- **怎么验证的**：
  - `npm test`：127 个通过，0 个失败；新增分镜、六存档、对讲事件结算和致辞测试
  - `?demo=1` 无人工操作到第 521 天：古井 protected、typhoon1=full、准假 granted5、E18 已处理，控制台 0 错误；继续到第 917 天，M3 准时、xiaoyu=true、E22 显示小雨入住附加段，封顶致辞已写入事实
  - F2 面板稳定约 72.9 FPS、16 行工程包，F2 隐藏/恢复有效；截图 `tmp/shots/t18-debug.png`
  - 六个入口逐个点击均进入预期事件且控制台 0 错误；截图 `tmp/shots/t18-chapter-{opening,typhoon,gaokao,truss,semester,finale}.png`
  - 演示截图 `tmp/shots/t18-demo-520.png`、`t18-demo-917.png`；新增 E16b 后 `npm run balance` 仍为 10/10 项达标
- **遗留**：无新增；正式音频、人工完整试玩和集显复测仍见第 3 节 #1–#3
- **下一步**：T19 发布打包，补 README/CREDITS、zip 与断网/Python 兜底验证

### 2026-11-26 17:37 · T17 · 已完成

- **做了什么**：
  - `boot.js`、`game.css`：全局 `error`/`unhandledrejection` 记录、自动存档和“继续游戏”恢复层；主循环捕获异常后仍保持 rAF，不在出错时复制循环
  - 资金与四项指标变化增加短促红绿闪动；所有动态按钮自动补悬停提示；加载完成明确显示 100%；低画质同步 renderer/composer 像素比
  - 调试快进改为通过指令校验并计入在途资源，修复第 200 天重复招到 48 个结构队、60 台塔吊的问题
  - 教程 G7 的进度款文字与 T16 最终值同步为 90%，同时更新 `04-STORY.md`
- **怎么验证的**：
  - `npm test`：123 个通过，0 个失败
  - 1080p、1920×1080 绘缓冲、中画质、RTX 5060 Laptop：连续 10 秒 747 帧，平均 **74.6 FPS**，控制台 0 错误；截图 `tmp/shots/t17-fps-mid.png`
  - Playwright 均衡机器人以 4 倍速从第 1 天真实点击事件选项，146 秒后在第 943 天竣工并进入评分页；控制台 0 错误、恢复层 0 次、DOM 无 TODO/undefined/NaN/null/[object；截图 `tmp/shots/t17-longrun.png`
  - 注入同步错误时 currentDay=savedDay=202，点击继续后到 203；注入异步拒绝时 currentDay=savedDay=208，同样可恢复；当前按钮缺失 title 数为 0
  - `?mode=film` 可播放，`?mode=viewer` 加载至 100% 且 `sceneReady=true`，两模式控制台均无错误
- **遗留**：人工完整试玩仍待验收（第 3 节 #2）；集显 FPS 待目标设备复测（第 3 节 #3）
- **下一步**：T18 演示模式、章节跳转和 F2 调试面板

### 2026-11-26 17:03 · T16 · 已完成

- **做了什么**：
  - `tests/helpers/bot.mjs`：补全 balanced/rush/cautious/random 四策略，经营操作全部经过 `commands.execute`，事件按 tag 选择，竣工后执行最终结算、奖惩、评分和结局判定
  - 补齐长局所需的 `allPkg.done`、`allST.done`、E22 分支、E26 验收、无选项效果事件、轻伤和返工语义；进度款改为按实际阶段合同价值累计
  - 7 轮调参后确定 `WORK_SCALE=1.193`、加班/夜间效率和日费、90% 进度款；同步 `03-DATA.md`，事件效果数值未变，完整过程与最终输出见 `balance-log.md`
  - 新增 `scripts/balance.mjs` 和 `tests/balance.quick.test.mjs`，输出均值/P10/P90、结局比例、失败数及目标勾选
- **怎么验证的**：
  - `npm run balance`：四策略各 100 个种子，10/10 项目标达标；balanced 937.0 天/利润 8.9%/评分 735.7，rush 721.5 天/事故 8.5，cautious 1073.9 天/利润 5.3%，random 95% 竣工
  - `npm test`：123 个通过，0 个失败；快速平衡测试的平均竣工日在 880–980 天内
  - `git diff docs/game/03-DATA.md` 与 `config.js`、`policies.js` 的工作量、作息和进度款最终值逐项一致
- **遗留**：尚未由人进行 4 倍速完整试玩（第 3 节 #2）；完整人工手感验收不能由机器人结果代替
- **下一步**：T17 打磨与性能，完成 1080p 中画质 FPS、全局错误兜底和 4 倍速长局浏览器验证

### 2026-11-26 16:29 · T15 · 已完成

- **做了什么**：
  - `audio.js`：首次点击后创建 AudioContext，音乐/环境/音效三总线接设置音量；清单驱动按需加载，缺素材仅一条警告
  - 标题、建设、张力>70/台风、结局四种音乐场景，2 秒交叉淡化；片尾曲缺失回退标题曲；无缝循环
  - 按 EX/ST、队伍、雨、台风和夜班混合挖机、塔吊提示、雨、风、虫鸣和工地底噪
  - 对讲咔哒+电流、打字、事件、包完工、里程碑、事故音效；`speechSynthesis` 按 07 §6.2 的六人语速/音调朗读
- **怎么验证的**：
  - `npm test`：122 个通过，0 个失败
  - 用短 WAV 模拟清单素材：首次点击前 AudioContext 未创建，点击后 `state=running`；建设切 `bgm_tension.mp3`，2.4 秒后 `musicNodes=1`；雨和夜班虫鸣层挂载；总音量 35%，老陈朗读 rate=1.1、pitch=1.0、zh-CN
  - 空清单/音频目录缺失：0 个音频文件请求、0 个 JS 错误，仅一条 `[audio] 音频素材缺失，静音运行`，游戏继续
- **遗留**：正式 MP3 尚未提供，30 秒实声录像待素材到位后补录（第 3 节 #1）；没有用测试 WAV 冒充正式素材
- **下一步**：T16 数值平衡

### 2026-11-26 16:17 · T14 · 已完成

- **做了什么**：
  - `save.js`：完整 state JSON 序列化/恢复、版本与损坏识别、三个 localStorage 键、设置默认值和越界回退
  - `boot.js`：标题“继续”跳过开场读档，立即恢复各楼虚拟日；每 30 天、事件选择后、页面隐藏和离开前自动保存进行中状态
  - `ui/settings.js`、`ui/title.js`：标题设置入口和 Esc 面板，画质/三路音量/AI 模式/朗读/跳过教程即时保存，清除存档二次确认
  - `tests/save.test.mjs`：序列化完全相等、恢复后继续推进确定性、版本/损坏、设置持久化
- **怎么验证的**：
  - `npm test`：122 个通过，0 个失败
  - 浏览器第 200 天刷新后点“继续”：`day=200`、`packagesEqual=true`、`rngEqual=true`；截图 `tmp/shots/t14-day200-before.png`、`t14-day200-resumed.png`
  - 坏 JSON 显示“存档损坏，请重新开始”，version=99 显示“存档来自旧版本，请重新开始”，均无白屏；截图 `tmp/shots/t14-corrupt.png`
  - 设置保存为 low/35%/强制离线/朗读/跳过教程；清档第一次仍保留、第二次删除；第 30 天自动存档 `day=30`；全程无 JS 错误
  - 设置截图：`tmp/shots/t14-settings-title.png`、`tmp/shots/t14-settings-game.png`
- **遗留**：音量设置已持久化，实际混音在 T15 接入
- **下一步**：T15 音频与朗读

### 2026-11-26 16:04 · T13-B · 已完成

- **做了什么**：
  - `ai/chronicle.js`、`ai/prompts.js`：按 05 §9–10 接入纪念册和题字；竣工演出并行请求，25 秒等待/跳过，逐字段字数、诗行、六人 key、敏感词和事实天数校验，失败逐项回退模板
  - `ui/chronicle.js`：封面/前言/诗/告别语翻页，等待与跳过界面；canvas 导出 1080×1920 PNG，含实景截图、标题、诗、天数和评级
  - `ui/score.js`、`save.js`：三条候选、草稿换几句、12 字和敏感词过滤；`campus999.stones` 最多 12 条，标题轮播可见，刻字后解锁成就
  - `tests/chronicle.test.mjs`：合法/非法 AI 字段、事实天数、离线完整回退、HTML/敏感词和存储上限
- **怎么验证的**：
  - `npm test`：119 个通过，0 个失败
  - 模拟在线接口两局：`《雨季城堡》`引用第 147 天防台，`《六楼的灯》`引用第 465 天陪考；内容明显不同、六位告别语齐全。此处验证的是在线协议与 UI，不是实际服务商 Key
  - 离线纪念册完整；延迟接口点“跳过”立即回退模板，迟到的响应不覆盖；浏览器全程无 JS 错误
  - 实际下载 PNG 并用图像查看器确认可打开；敏感词提示“换一句吧”，合法“风雨记得”写入后回标题可见
  - 截图：`tmp/shots/t13b-rain-cover.png`、`t13b-rain-foreword.png`、`t13b-xiaoyu-cover.png`、`t13b-offline-foreword.png`、`t13b-rain-score.png`；导出：`tmp/shots/t13b-rain-export.png`、`t13b-offline-export.png`
- **遗留**：当前环境未配置真实 LLM Key，真实服务商生成质量仍待人工在线复验
- **下一步**：T14 存档与设置

### 2026-11-26 15:50 · T13-A · 已完成

- **做了什么**：
  - `ending.js` 与 `data/endings.js`：装配五类结局、事实占位符、六位工友后记、离线模板纪念册、统计与完整片尾字幕
  - `ui/ending.js`、`ui/credits.js`、`ui/score.js`：黑底逐段结局、纪念册、90 秒可加速且不可跳过声明的字幕、五维评分和成就页
  - `boot.js`：M4 竣工自动暂停，6 秒 siteDay 收尾并复用影片 100–127 秒；失败跳过竣工演出但保留完整结算；最终结算和提前/延期奖惩
  - `scoring.js`、`cond.js`：16 个成就实际判定，支持后记简写旗标、无引号枚举和 default；补齐 E16b 变体选项传递
  - `tests/ending.test.mjs`：结局变体、失败、后记互斥、纪念册、16 成就共 6 个用例
- **怎么验证的**：
  - `npm test`：114 个通过，0 个失败
  - 浏览器：第 900/980/1100 天分别为 A/A/B-逾期；受贿旗标为 C-受贿；资金失败为《未完成的校园》，五条路径控制台均无错误
  - 非 debug 完整离线流程：标题 → 跳过开场 → 竣工演出 → 纪念册 → 按住空格加速字幕 → 评分页，最终 `stage=score`，无 JS 错误
  - 截图：`tmp/shots/t13-day900-ending.png`、`t13-day980-ending.png`、`t13-day1100-ending.png`、`t13-bribe-ending.png`、`t13-failed-ending.png`、`t13-chronicle.png`、`t13-credits-1.png`、`t13-credits-2.png`、`t13-credits-declaration.png`、`t13-score.png`；声明清晰完整
- **遗留**：AI 纪念册、导出图片和校石题字属于 T13-B；当前环境未配置在线 Key
- **下一步**：T13-B 纪念册与校石题字

### 2026-11-26 18:15 · T12 · 已完成

- **做了什么**：
  - `ui/title.js`：标题大字、按钮、校石题字轮播、影片 0–27 秒背景循环
  - `intro.js`：27.5–40 秒倒带开场，"合同工期 999 天"和开场文字，任意键/点击跳过
  - `tutorial.js`：G1–G10 条件、每步一次、可跳过；boot.js 每日检查并通过李工对讲输出、高亮对应 UI
  - 正常模式进入标题和开场；debug/jump 直通，不影响既有自动化测试
- **怎么验证的**：
  - `npm test`：108 个通过，0 个失败
  - 浏览器：标题可见 → 点击"开始建设" → Space 跳过开场 → E01 弹窗 → 选 A → G1"场地交给你了"出现，输入框高亮
  - 截图：`tmp/shots/t12-title.png`、`tmp/shots/t12-tutorial-g1.png`
  - 控制台无 JS 错误
- **遗留**：标题"继续"按钮的读档逻辑待 T14 接入
- **下一步**：T13-A 竣工演出、结局、字幕、评分页

### 2026-11-26 17:50 · T11 · 已完成

- **做了什么**：
  - `director.js`：张力 T（进度/资金/人心/风险/事件余温）、S 曲线参考日、随机池权重/冷却/间隔、AI 下单
  - `ai/director-gen.js`：UI 异步生成动态事件，失败自动回退随机池；`ai/validate.js` 严格白名单校验，任何一项越界整卡作废
  - 自定义事件使用独立可写注册表，不修改冻结的剧本 EVENTS；弹窗右上角显示"AI 导演"
  - boot.js 同步 `state.aiOnline`，处理 pendingAiEvent；`__game.generateAiEvent()` 调试入口
  - `tests/director.test.mjs` 4 个用例、`tests/validate.test.mjs` 8 个用例（含任务卡要求的 6 个反例）
- **怎么验证的**：
  - `npm test`：108 个通过，0 个失败
  - Node 执行自定义事件：返回 AI-1、custom=true、选项效果正确、不抛冻结对象错误
  - 离线 jump=400：aiOnline=false、pending=null、张力 41、无 JS 错误；截图 `tmp/shots/t11-offline-director.png`
- **遗留**：当前环境未配置在线 Key，未做真实 LLM 动态事件截图；离线回退和生成结果校验已覆盖
- **下一步**：T12 标题、开场与教程

### 2026-11-26 17:20 · T10 · 已完成

- **做了什么**：
  - `memory.js`：记忆写入、按权重和时间裁剪（每人 30 条）、相关记忆检索
  - `npc.js`：好感变化、对话每日 ±5 上限、20/50/80 口述解锁、20 种闲话条件/30% 概率/60 天单句冷却/全局 6 天冷却
  - `ai/talk.js`：在线人设+记忆聊天，离线按好感档/话题/记忆模板回话；好感与记忆校验
  - `ui/roster.js`：六张工友卡片、好感条、最近 3 条记忆、已解锁口述、虚构声明；P 键或对讲头像打开
  - sim.js 每日产生闲话；boot.js 显示闲话和口述解锁通知
  - `tests/npc.test.mjs`：6 个用例
- **怎么验证的**：
  - `npm test`：96 个通过，0 个失败
  - 离线输入"阿芳，最近伙食怎么样"，阿芳回话"吃了没？"，talks 正常增加
  - 老陈好感设为 85 后按 P，三段口述全部可读；截图 `tmp/shots/t10-roster.png`
  - 浏览器运行无 JS 错误
- **遗留**：无
- **下一步**：T11 AI 导演与动态事件

### 2026-11-26 16:45 · T09 · 已完成

- **做了什么**：
  - `effects.js`：解析并执行 04 §0.2 效果记法，以及事件数据实际使用的 priority、inspect、chance 记法；不认识的记法抛错
  - `cond.js`：白名单条件解析，不用 eval；支持包阶段进度、指标、旗标、好感、逻辑与或非
  - `events.js`：日常剧本触发、队列、chain、事故触发、选项执行、变体文本、AI 自定义事件接口
  - `ai/dress.js`：在线异步润色事件正文，长度/数字/敏感词校验，离线或失败保留原文
  - `ui/modal.js`：事件卡、锁定选项、AI 润色角标；`assets/game/manifest.json` 素材清单，缺图时按插画→头像→首字回退，不再请求不存在的文件
  - sim.js 接入第 3 步事件和事故触发；boot.js 接入弹窗暂停、选择回话、jump 目标日补检事件
  - `tests/effects.test.mjs`、`tests/events.test.mjs`
- **怎么验证的**：
  - `npm test`：90 个通过，0 个失败；遍历测试打印事件和选项数量
  - 浏览器运行时：`active:"E04"`、`modalCount:1`、标题"台风\"杜苏芮\""、3 个选项、`errors:[]`
  - 截图：`tmp/shots/t09-event-e04-fixed.png`，事件卡显示完整，缺图回退为小周首字 Z，角标"原文"
  - Node 连跑 146 天：E01/E02/E03/E05 按条件触发，P01 第 28 天完成，无事件每天误触发
- **遗留**：素材目录当前只有清单，尚无实际 webp 插画和头像，后续按 07-ASSETS 补齐并登记进 manifest
- **下一步**：T10 工友、记忆、聊天与工友档案

### 2026-11-26 16:00 · T08 · 已完成

- **做了什么**：
  - `src/game/ai/prompts.js`：05 提示词原样搬运（STYLE、RADIO_SYSTEM、RADIO_FEWSHOT、TALK_SYSTEM、TALK_PERSONAS、ADVISOR_SYSTEM）
  - `src/game/digest.js`：状态摘要（02 §7.3，≤1200 字），含日期天气、资金指标、队伍塔吊、政策、工程、瓶颈、待处理事件、最近记忆
  - `src/game/ai/llm.js`：LLM 调用封装（超时、JSON 修复、radio 重试一次、checkStatus、aiMode 自动/强制离线）
  - `src/game/ai/radio.js`：对讲流程（在线 LLM → 失败/离线 → parseOffline；执行指令；拼接回话和执行摘要）
  - `src/game/ai/advisor.js`：局势分析（在线 LLM → 离线规则分析；瓶颈检测 6 条规则）
  - `src/game/ui/radio.js`：加 setBusy（对讲中……禁用发送）和 addSuggestion（可点击的建议按钮）
  - `src/game/boot.js`：接入 aiRadio 和 aiAdvisor；发送时自动暂停；右上角 AI 状态显示（● 在线 / ○ 离线，30 秒刷新）
  - `tests/digest.test.mjs`：2 个用例（长度 ≤1200、关键行齐全）
- **怎么验证的**：
  - `npm test`：71 个通过，0 个失败
  - digest 长度：266 字（远低于 1200 字上限）
  - 截图：tmp/shots/t08-game-radio.png（游戏界面正常，右上角显示"○ AI 离线"）
  - 离线模式：无 Key 时自动走 parseOffline + 模板回话，不卡死
- **遗留**：无
- **下一步**：T09 事件系统与效果解释器

### 2026-11-26 15:30 · T07 · 已完成

- **做了什么**：
  - `src/game/parser-offline.js`：离线自然语言解析器（05 §6.1 算法）
    - normalize：转半角、去空格和语气词、中文数字转阿拉伯数字（保护固定搭配和时间词）
    - splitSentences：按"，。；、和然后再并且"切分，"和"连接两个包别名时作为并列处理
    - matchEventOption：直接匹配 A/B/C、第一个/第二个/第三个、关键词匹配、共同词匹配、Jaccard 字符二元组
    - parseOffline：10 步匹配（事件选项 → 应急 → 政策 → 数量指令 → 优先级 → 锁定 → 镜头 → 速度 → 局势分析 → 聊天）
    - 去重：同一句话里已经有 answer_event，而所选选项的效果本来就包含某个 emergency 时，删掉重复的 emergency
  - `tests/parser.test.mjs`：05 §6.2 的 53 句测试语料，通过率 100%
  - `tests/commands.test.mjs`：11 个用例（越界自动截断、拒绝未知的包、遵守市场上限、拒绝非法政策值等）
  - `src/game/data/aliases.js`：修复 NUM_WORDS 的"一"被误转问题（保护"放一放""缓一缓""一周"等固定搭配）
- **怎么验证的**：
  - `npm test`：69 个通过，0 个失败
  - 解析器通过率：53/53 = 100%（要求 ≥ 85%）
  - 失败句子：无
- **遗留**：无
- **下一步**：T08 LLM 层与对讲机

### 2026-11-26 14:50 · T06 · 已完成

- **做了什么**：
  - `src/game/ui/game.css`：样式变量（金色 #f3c873、衬线字体、深色半透明面板）、布局（顶栏/左栏/中栏/右栏/底栏）
  - `src/game/ui/hud.js`：顶栏（天数、日期、天气、资金、总进度、速度档位）
  - `src/game/ui/packages.js`：左栏工程包列表（阶段、进度条、优先级、塔吊红灯）
  - `src/game/ui/metrics.js`：右栏四项指标、队伍（带＋－按钮）、六项政策下拉框
  - `src/game/ui/radio.js`：底栏对讲记录（头像、打字机效果）、输入框、语音输入（不支持时隐藏）
  - `src/game/ui/modal.js`：通用事件卡弹窗（左插画右正文选项、灰按钮 lockHint）
  - `src/game/ui/toast.js`：通知
  - `src/game/commands.js`：指令 schema、校验、执行（hire/dismiss/rent_crane/return_crane/set_priority/lock/unlock/set_policy/emergency/set_count）
  - boot.js 接入：所有面板操作通过 commands.execute 执行；Tab 键收起面板；空格/1/2/3 速度快捷键
- **怎么验证的**：
  - 截图：tmp/shots/t06-ui-1080-v4.png（1920×1080，顶栏/左栏/右栏/底栏/3D 画面齐全）、t06-ui-768.png（1366×768，无遮挡）
  - 鼠标操作：点击土方队"＋"按钮，earth 从 0 变 1（在途），toast 显示"已招募土方队 ×1"
  - `grep -n innerHTML src/game/ui`：7 处，全部在写死的模板里（def.name 来自数据文件，非用户输入）
- **遗留**：无
- **下一步**：T07 指令与离线解析

### 2026-11-26 14:20 · T05-B · 已完成

- **做了什么**：
  - `src/game/picking.js`：为每栋楼的每个 part 生成不可见代理盒（visible=false，Raycaster 不检查 visible 也能命中），悬停检测节流到 10 Hz，输出 { pkg, bid, name }
  - `src/game/camera.js`：flyTo(center, radius, 1.2s)，缓入缓出，飞行时禁用用户输入
  - `boot.js` 接入：悬停 tooltip（楼名 · 包名 · 阶段 百分比），点击 flyTo；画质三档 setQuality（阴影 4096/2048/1024、Bloom 开关、pixelRatio 1/0.75）
  - 天气画面：cloud/rain/wet/fog 用 1.5 秒插值过渡；台风时镜头轻微抖动（振幅 0.3 m）；高温时画面偏暖
  - controls.js 已有输入框焦点保护（isFormInput），无需改动
- **怎么验证的**：
  - 悬停在 B-2-5 宿舍上，控制台打印 tooltip"B-2-5 宿舍 · 西北宿舍 · FA 71%"
  - 点击后镜头平滑飞过去，截图 tmp/shots/t05b-flyto.png（近距离看到宿舍楼外装、塔吊、防护网）
  - 四种天气对比截图：t05b-weather-sunny.png（清晰）、t05b-weather-rain.png（雾蒙蒙）、t05b-weather-typhoon.png（几乎全白）、t05b-weather-heat.png（偏暖），差别肉眼明显
- **遗留**：低画质档 FPS 对比未测（需要 T18 的 FPS 显示）
- **下一步**：T06 游戏界面、T07 指令与离线解析（可并行）

### 2026-11-26 14:00 · T05-A · 已完成

- **做了什么**：
  - `src/game/visual-bridge.js`：targetVday（每栋楼按所属工程包进度映射到原施工动画时间轴）、stagger（同包楼错峰 0..0.3）、siteDay（P01 进度 → 40，B → 40+460B，O → 500+130O）、envFromState、smoothVday（dt*4 平滑）
  - `construction.js` 改造：update(day, t, env) 同时接受数字（旧调用，行为不变）或函数 dayOf(b)（游戏模式，每栋楼各自的虚拟日）；siteDay 驱动围挡/临建/灯/卡车/焊花
  - `main.js` 拆出 applyEnvironment（天空/太阳/雾/曝光/U uniform）、updateScene（constr.update + trees.update）、renderFrame（后期参数）；renderAt 改为调用这三个函数，行为不变
  - `boot.js` 游戏模式：创建 state，每帧按速度档推进 stepDay（累加器处理小数天，一帧最多 3 天），通过桥接渲染；最小调试接口 window.__game = { state, jump, setSpeed, hire, finishAll }
  - sim.js 补 startDay 设置（包第一次被分配队伍时）
  - `tests/bridge.test.mjs`：6 个用例（vday 单调、端点、stagger、siteDay 分段、smooth 收敛、体育馆 TR）
- **怎么验证的**：
  - `npm test`：57 个通过，0 个失败
  - **影片回归**：t=60 diff 0.000%，t=95 diff 0.000%（construction 和 main 两次改造后均通过）
  - 截图：tmp/shots/t05a-game-jump400-v5.png（教学主楼群+综合楼在建，有塔吊）、t05a-jump700.png（多栋楼主体完成，绿色防护网）、t05a-game-finishAll-v2.png（完整校园，水系/道路/运动场/绿化与 viewer 一致）
  - jump=1 空地、jump=150 有基坑和围挡（雾天）、jump=400 多栋楼主体在建、jump=700 多数楼外装完成
- **遗留**：jump=150 雾天画面太模糊（天气 fog 的 env.fog=0.0018，正常现象）；autoHire 重复招人导致结构队超额（48 个），不影响渲染，T16 调数值时处理
- **下一步**：T05-B 拾取、镜头、天气画面、画质

### 2026-11-26 13:20 · T04 · 已完成

- **做了什么**：
  - `src/game/weather.js`：确定性天气生成器（weatherFor/forecast/typhoonWarn），用 deriveSeed 派生独立随机数，不消耗 state.rng
  - 按 03 §12.2 月度气候表生成（延续 45%、特殊天气、雨日、晴/多云/阴/雾）
  - 按 03 §12.3 剧本天气覆盖（杜苏芮、海葵、格美、寒潮、回南天、高温、开学日晴）
  - 3 天预报：20% 概率显示成相邻天气，台风永远准确
  - 台风前 3 天产出 weatherWarn
  - sim.js 接入：替换桩函数，每日更新 today + forecast + weatherWarn
  - `tests/weather.test.mjs`：8 个用例
- **怎么验证的**：
  - `npm test`：51 个通过，0 个失败
  - 确定性：同 (seed, day) 结果一致；剧本覆盖：第 150 天必为 typhoon、第 916 天必为 sunny、第 290–293 天必为 cold
  - 台风预警：第 147 天预警第 150 天
  - 一年天气统计表：7–8 月 heat 34 天（54.8%）、3–6 月 light_rain 39 天、1 月 cold 9 天、9 月 storm 6 天（海葵）
- **遗留**：无
- **下一步**：T05-A 渲染桥接（全项目风险最高的一张卡）

### 2026-11-26 13:00 · T03 · 已完成

- **做了什么**：
  - `src/game/rng.js`：mulberry32 可序列化随机数 + deriveSeed 派生种子
  - `src/game/state.js`：createState（含合同额自动计算、16 包初始化）+ dateOf/monthOf
  - `src/game/alloc.js`：队伍和塔吊分配器（优先级 → locks → 轮询 → 塔吊按需）
  - `src/game/economy.js`：每日成本（人工/塔吊/管理费/政策/透支利息/欠薪逻辑）+ 进度款 + 失败判定
  - `src/game/milestones.js`：M1–M4 判定 + 逾期信任惩罚
  - `src/game/scoring.js`：计分（工期/质量/安全/成本/人心）+ 评级 + 结局判定（失败 → C → S → A → B）
  - `src/game/sim.js`：stepDay 14 步主循环（天气桩、事件桩、导演桩待后续卡替换）
  - `tests/helpers/bot.mjs`：balanced 机器人
  - 4 个测试文件：rng、alloc、sim、scoring
- **怎么验证的**：
  - `npm test`：43 个通过，0 个失败
  - `runBot('balanced', 1, 1199)`：竣工第 1006 天，利润率 -24.3%，资金最低 -27284，事故 轻3 重0 重大0，无 NaN
  - 基准已记入第 5 节"平衡基准"
- **遗留**：数值未达到 03 §14 的目标（竣工 900–960、利润率 3–10%、资金最低 > -5000），这是设计初稿，T16 集中调整
- **下一步**：T04 天气、T05-A 渲染桥接（可并行）

### 2026-11-26 12:30 · T02-B · 已完成

- **做了什么**：
  - `src/game/data/npcs.js`：6 位工友卡片（性格/口头禅/喜好/个人线/加成规则）+ 每人 3 段口述实录（阈值 20/50/80）+ 4 位配角
  - `src/game/data/events.js`：43 个事件（E01–E26、E09b、E14x、E14M、E16b、R01–R12、R_COLLAPSE），effects 保留 04 记法字符串
  - `src/game/data/endings.js`：5 种结局正文（S/A/B 双变体/C 双变体/失败）+ 6 位工友后记（按优先级取第一条）+ 片尾字幕全文（含声明）
  - `src/game/data/text.js`：教程 G1–G10、20 条闲话、13 条政策评语、对讲回话路由和模板、聊天分档模板、局势分析规则、校石题字候选、敏感词表
  - `tests/text.test.mjs`：13 个校验用例
- **怎么验证的**：
  - `npm test`：25 个通过，0 个失败
  - 事件总数 43（E=30、R=12、R_COLLAPSE），与 04 一致
  - 每个选项有 key/label/hint/tag，tag 合法；effect 记法在 04 §0.2 白名单内；chain 引用存在；art 在 07 §3 白名单内；字幕含"人物、口述与名录均为虚构"
- **遗留**：无
- **下一步**：T03 模拟核心

### 2026-11-26 12:00 · T02-A · 已完成

- **做了什么**：
  - `src/game/data/config.js`：03 §1、§4、§6–§10、§13 常量与公式参数
  - `src/game/data/packages.js`：16 个工程包，建筑 id 用 layout.js 实际 id（文档与实际有出入，已记录）
  - `src/game/data/trades.js`：4 种工种与塔吊
  - `src/game/data/policies.js`：6 项政策 + 5 种应急措施
  - `src/game/data/climate.js`：12 个月气候表 + 11 种天气类型
  - `src/game/data/weather-script.js`：21 段剧本天气
  - `src/game/data/achievements.js`：16 个成就
  - `src/game/data/aliases.js`：包/组/工种/动作/政策/应急别名
  - `tests/data.test.mjs`：7 个校验用例
- **怎么验证的**：
  - `npm test`：12 个通过，0 个失败
  - 建筑覆盖：68/69（canteen_link 在 layout.js 里重复出现，唯一 id 全部覆盖）
  - 前置依赖无循环、阶段顺序合法、气候 12 个月、剧本天气在 1–1199、别名引用存在、16 成就齐全
- **遗留**：layout.js 建筑 id 与 03-DATA 列表有出入（P02 的 tb_pv、P06 的连接体、P15 的 stand_e 不存在），已按实际 id 处理，文档问题 #2 待确认
- **下一步**：T02-B 文本数据搬运

### 2026-11-26 11:45 · T01 · 已完成

- **做了什么**：
  - `scripts/shot.mjs`：playwright-core 截图工具，支持 --url/--film/--diff 三种模式
  - 基线截图：tmp/shots/baseline-film-{60,95}.png（在改动 main.js 前截取）
  - `server.mjs`：零依赖 node:http 静态服务 + /api/llm 代理（kind 白名单、限流 30/min、超时 30s、不泄 Key）
  - `.env.example`：四家服务商配置模板
  - `main.js` 最小改造：把"模块加载即启动查看器"包成 `startViewer()`，导出 `core` 对象；渲染逻辑零改动
  - `src/game/boot.js`：?mode=game|film|viewer 路由；film 新写实时播放循环（空格暂停、?t=N 起始）
  - `index.html` 入口改为 boot.js；`.bat` 改为 node server.mjs
  - `tests/server.test.mjs`：4 个用例（html、路径穿越、status 不泄 Key、非法 kind 400）
- **怎么验证的**：
  - `npm test`：5 个通过，0 个失败
  - 影片回归：t=60 diff 0.000%，t=95 diff 0.000%（远低于 0.5% 阈值）
  - 截图：tmp/shots/t01-viewer.png（完整校园）、t01-film-60.png（主体结构+章节字幕+天数）、t01-game.png（查看器+开发中提示）
  - `/api/llm/status` 无 Key 时返回 `{"online":false,"model":"deepseek-chat"}`，不含 Key
- **遗留**：无
- **下一步**：T02-A 数值数据搬运、T02-B 文本数据搬运（可并行）

### 2026-11-26 11:15 · T00 · 已完成

- **做了什么**：
  - 复制文档包（AGENTS.md、CLAUDE.md、docs/game/01-09、README、PROGRESS）到仓库根目录
  - 打 `film-baseline` 标签，新建 `game` 分支
  - `package.json` 改为 `"type":"module"`，scripts 按 02 §2 配置
  - `.gitignore` 加入 node_modules/、.env、tmp/、*.log
  - 建立 src/game/{ai,ui,data}、tests/、scripts/、assets/game/ 目录结构
  - 写 tests/smoke.test.mjs
- **怎么验证的**：
  - `npm test`：1 个通过，0 个失败
  - `git tag` 有 film-baseline，`git branch` 显示 game
  - layout.js 实际有 69 个建筑对象（不是文档说的 58），已记录为文档问题 #2
- **遗留**：layout.js 建筑数与 03-DATA 不一致（文档问题 #2）
- **下一步**：T01 服务器、模式路由、截图工具
