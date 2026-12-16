# 素材、授权与 AI 使用说明

## 当前授权状态

本文件区分“项目已有素材”和“本次新增素材”，不把未知来源写成已获授权。原项目影像的作者、拍摄许可和再分发范围仍需项目方确认；当前包仅用于非商业参赛评审。**正式公开传播或商用前，必须补齐授权，或替换相关文件。**

## 项目已有素材

| 文件 | 用途 | 来源与当前授权记录 |
|---|---|---|
| `assets/sat.jpg`、`assets/sat_ground.jpg` | 地面与树木分布 | 原项目已有卫星影像；地图服务商、作者和再分发许可待确认，不视为可商用素材 |
| `assets/pano_aerial_front.jpg` | 加载背景、竣工实景溶解 | 原项目已有航拍；拍摄者与使用许可待确认 |
| `assets/pano_admin.jpg` | 原项目素材 | 原项目已有航拍；拍摄者与使用许可待确认 |
| `assets/pano_aerial_field.jpg` | 原项目素材 | 原项目已有航拍；拍摄者与使用许可待确认 |
| `assets/pano_boat.jpg` | 原项目素材 | 原项目已有航拍；拍摄者与使用许可待确认 |
| `assets/pano_corridor.jpg` | 原项目素材 | 原项目已有影像；拍摄者与使用许可待确认 |
| `assets/pano_field.jpg` | 原项目素材 | 原项目已有影像；拍摄者与使用许可待确认 |
| `assets/pano_front.jpg` | 原项目素材 | 原项目已有影像；拍摄者与使用许可待确认 |
| `assets/pano_hall.jpg` | 原项目素材 | 原项目已有影像；拍摄者与使用许可待确认 |
| `assets/pano_sail.jpg` | 原项目素材 | 原项目已有影像；拍摄者与使用许可待确认 |
| `assets/loading-poster.jpg` | 加载画面 | 原校园模型画面；随原项目影像授权一并确认 |
| `assets/school_logo.jpg`、`assets/logo.svg`、`assets/logo_small.png` | 旧校徽文件，当前页面不引用 | 学校标志权利归原权利人；未取得书面授权前不用于展示 |
| `assets/favicon-16.png`、`assets/favicon-32.png`、`assets/favicon-180.png` | 旧图标文件，当前页面不引用 | 原项目图标；当前已由项目内 `assets/icon.svg` 替代 |

校园三维模型、施工动画和原 127 秒影片为本次改造前的项目成果。模型依据公开影像等资料还原，不是官方测绘；原始作者署名和影像授权仍需项目方补充。

## 本次新增素材

校赛版封面 campus-first.jpg 和 campus-evening.jpg 用当前校园的实时三维场景在同一机位渲染，沿用原模型的素材说明。便携包未包含旧校徽、未使用的全景图和 Piper 模型。

| 文件 | 来源 | 授权与说明 |
|---|---|---|
| `assets/icon.svg` | 项目内绘制的“999”标识 | 不使用校徽或外部图像 |
| `assets/game/img/readme-campus.png` | 本作 `?demo=1` 实际运行截图 | 游戏画面含原项目模型与航拍背景，随上述原素材授权范围使用 |
| `assets/game/portraits/*.webp`（9 张） | `scripts/make-portraits.py` 用 Pillow 原创绘制 | 扁平插画风格，非照片、非 AI 生成；人物均为虚构，特征取自 `docs/game/07-ASSETS.md` 第 2 节 |
| `assets/game/img/*.webp`（25 张事件插画） | `scripts/make-event-art.py` 用 Pillow 原创绘制 | 扁平场景插画，画面按 `docs/game/07-ASSETS.md` 第 3 节的描述绘制；不含文字、校名、校徽、真实人物 |
| `assets/game/demo-saves/*.json` | balanced 规则机器人生成 | 项目状态数据，无外部素材 |
| `assets/game/manifest.json` | 项目素材清单 | 记录游戏实际加载的音频与图片文件 |
| `assets/game/audio/*.mp3`（26 个） | 23 个由 `scripts/make-audio.mjs` 原创合成；`sfx_event.mp3`、`sfx_alarm.mp3`、`sfx_type.mp3` 来自 Freesound | 原创合成的背景音乐、工地环境声、界面音效、网架吊装现场声、混凝土浇筑与基坑抽水现场声不含外部采样或 AI 演唱。三个通知音是 2026-12-04 从 Freesound 下载的 CC0 素材（作者 Qvantor、MichaelAtOz、Jummit，链接与处理方式见 `docs/game/07-ASSETS.md` 第 7 节）；页面标注 CC0，发布前由项目方复核 |
| `assets/game/video/home.mp4` | 用户提供的原施工影片，项目内压缩 | 127 秒主页视频；作者和再分发许可随原项目素材待确认 |
| `assets/game/tts/` 中的 Piper 语音模型与配置 | Piper / rhasspy 官方模型库 | huayan 中文语音模型；用于本机离线合成，原始许可见随附文件与模型来源，发布前需复核 |
| `src/game/data/solar-terms.js`、`src/game/data/trail.js` | 项目内编写 | 节气历法、物候、民俗与公共历史知识的游戏化改写；不是地方志原文或官方校史资料 |

## 第三方软件

| 项目 | 用途 | 授权 |
|---|---|---|
| [Three.js](https://threejs.org/) 0.170.0 | 三维渲染；发布包包含其 `build/` 与 `examples/jsm/` | MIT，保留原版权与许可文件 |
| [Playwright Core](https://playwright.dev/) | 开发期浏览器验证，不进入发布包 | Apache-2.0 |
| Node.js / Python | Windows x64 便携包附 Node.js v24.22.3，Python 不随包分发 | Node.js 随附许可见 runtime/LICENSE.txt |

## AI 使用说明

校赛优化阶段另使用 OpenAI Codex 辅助完成对讲回归、短章编程、界面调整、评分模拟和打包核验。可复核过程见《校赛说明.md》。

- **游戏内**：没有在线大模型接入。文字对讲、工友记忆、事件导演和纪念册在本机运行；可选角色朗读只用本机资源。
- **开发过程**：代码、测试与文档由 AI 编程助手辅助完成，包括 Kimi（Trae）与 Claude Code；按任务卡执行并保留测试、截图和提交记录。玩法、角色、故事、数值与素材取舍由项目方审定。
- **美术与音频**：当前没有正式 AI 生成头像或事件插画入库，缺失插画使用人物首字。原有 26 个游戏音频里 23 个由项目脚本原创合成；3 个通知音是 Freesound 的 CC0 素材（见上表），不来自即梦或 Suno；主页影片和 Piper 模型按上表单独标注。
- **虚构声明**：工友、口述、古井和压舱石等情节为虚构，与真实领导、教职工和建设单位人员无关。两场台风名称与日期参考真实年份，其余天气由气候规则生成；节气与地方文化内容按公共知识作科普性改写，历史人物与文化遗产的引用不属于角色原型。

完整合规声明见 [README.md](README.md#合规与致谢)。

## 交付日补充配音

校门前的两句对讲录音保存在 `assets/game/audio/handover0.mp3` 和 `handover1.mp3`。台词为本作编写，使用项目本机 Piper 中文 huayan 模型合成，并使用游戏内老陈的音色参数处理。两段录音用于交付日演出及其回放，正式发行前应一并复核模型与输出音频的授权范围。
