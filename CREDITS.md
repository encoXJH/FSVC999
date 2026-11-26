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

| 文件 | 来源 | 授权与说明 |
|---|---|---|
| `assets/icon.svg` | 项目内绘制的“999”标识 | 不使用校徽或外部图像 |
| `assets/game/img/readme-campus.png` | 本作 `?demo=1` 实际运行截图 | 游戏画面含原项目模型与航拍背景，随上述原素材授权范围使用 |
| `assets/game/demo-saves/*.json` | balanced 规则机器人生成 | 项目状态数据，无外部素材 |
| `assets/game/manifest.json` | 项目素材清单 | 当前不含正式头像、插画或音频文件名 |

`assets/game/portraits/`、`assets/game/audio/` 目前没有正式头像或 MP3。缺失插画使用人物首字，缺失音频静音运行；没有把设计文档中的即梦、Suno、Freesound 示例当成已入库素材。

## 第三方软件

| 项目 | 用途 | 授权 |
|---|---|---|
| [Three.js](https://threejs.org/) 0.170.0 | 三维渲染；发布包包含其 `build/` 与 `examples/jsm/` | MIT，保留原版权与许可文件 |
| [Playwright Core](https://playwright.dev/) | 开发期浏览器验证，不进入发布包 | Apache-2.0 |
| Node.js / Python | 本地 HTTP 服务，不随包分发 | 各自许可证 |

## AI 使用说明

- **游戏内**：可配置兼容 OpenAI 格式的大语言模型，默认示例为 DeepSeek。AI 用于对讲理解、角色聊天、事件包装、动态事件、纪念册与题字；所有数值由规则决定。当前仓库未配置真实 Key，离线路径已验证，真实服务商生成质量仍需人工复验。
- **开发过程**：代码与测试主要由 Kimi（Trae）辅助生成，按任务卡执行并保留测试、截图和提交记录；玩法、角色、故事、数值与文档来自项目设计资料，由项目方审定。
- **美术与音频**：目前没有正式 AI 生成头像、插画或音乐入库。后续使用即梦、Suno、Freesound 等素材时，应逐项补充作者、链接、授权条款和裁剪记录，并更新本文件。
- **虚构声明**：人物、口述与名录均为虚构，与真实领导、教职工和建设单位人员无关。两场台风名称与日期参考真实年份，其余天气由气候规则生成。

完整合规声明见 [README.md](README.md#合规与致谢)。
