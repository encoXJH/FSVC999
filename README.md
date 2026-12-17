# 工地频道-999 ｜ 999天：一座校园的诞生

> 从第一铲土，到第一声上课铃。

你是福州软件职业技术学院新校区的项目经理。开工第一天，脚下还是一片空地。先花 40 万元派 4 个土方队进场，还是先派 2 个，把钱留给后面的工程？你要在 **999 天内** 交付整座校园，迎接第一批新生。

| 开工 | 竣工 |
| :---: | :---: |
| ![开工时的空地](assets/game/img/campus-first.jpg) | ![同一机位下建成的校园](assets/game/img/campus-evening.jpg) |

这是一款基于 Three.js 的 3D 校园建设经营游戏。镜头跟随施工现场，从开挖基坑到主体封顶，再到铺设运动场。你可以在首页拖动「开工 / 竣工」滑杆对照两幅画面，也可以进入「校园漫游」自由参观。

## 快速启动

准备好 [Node.js](https://nodejs.org/zh-cn) 和 npm，建议使用 Node.js LTS 版本。首次运行需要联网安装依赖，之后可以在本机离线游玩。

```bash
git clone --branch FSVC-game --single-branch https://github.com/encoXJH/FSVC999.git
cd FSVC999
npm ci --omit=optional
npm start
```

用 Edge 或 Chrome 打开 [http://127.0.0.1:8000/](http://127.0.0.1:8000/)。游戏期间请保持终端开启，按 `Ctrl+C` 可停止服务。

- **使用 ZIP 压缩包时**，解压后在包含 `package.json` 的目录打开终端，从 `npm ci --omit=optional` 开始执行。
- **在 Windows 上再次启动时**，双击 [开始游戏.bat](开始游戏.bat) 即可自动打开浏览器。启动脚本不会安装依赖，请先完成首次安装。

## 第一次玩选哪个？

| 首页入口 | 玩法 |
| --- | --- |
| **快速体验** · 约 3 分钟 | 推荐先玩。挖下第一铲土，决定防台方案，体验竣工验收。 |
| **开始建设** · 999 天 | 完整经营 16 个工程包。可选体验、标准或挑战模式，标准模式的前 30 天有详细教学。 |
| **限时挑战** · 约 8 分钟 | 独立调度 210 天，按基础进度、安全、收支和节气表现评星，成绩记入本机榜单。 |

完整经营会自动存档，下次从「继续建设」接着玩。**快速体验和限时挑战都不会覆盖正式存档。** 存档保存在当前浏览器中，请使用相同的浏览器、地址和端口继续游戏。

## 工地上要做什么？

- **调度施工**。打开「调度」查看哪栋楼缺人、哪台塔吊闲着。安排土方队开挖，再调结构队进场，别让队伍到了却没活干。
- **应对天气**。大雨将至，正在浇筑的楼要不要停工？结合天气预报、节气提示和李工的对讲消息，在工期、预算、质量和安全之间做取舍。
- **亲自上场**。操作挖掘机、浇筑混凝土、吊装钢网架。交付后，还可以在「典藏馆」回看自己留下的校石题字。

## 代码导航

| 路径 | 内容 |
| --- | --- |
| [index.html](index.html) / [server.mjs](server.mjs) | 浏览器入口与 Node.js 本地服务 |
| [src/main.js](src/main.js) / [src/controls.js](src/controls.js) | Three.js 场景渲染、相机和漫游控制 |
| [src/layout.js](src/layout.js) / [src/construction.js](src/construction.js) | 校园布局与建筑模型 |
| [src/game/boot.js](src/game/boot.js) / [src/game/sim.js](src/game/sim.js) | 游戏入口与每日施工模拟 |
| [src/game/data/](src/game/data/) / [src/game/ui/](src/game/ui/) | 工程、人物、节气与事件数据，以及游戏界面 |
| [assets/game/](assets/game/) | 插画、音频、影片与试玩存档 |
