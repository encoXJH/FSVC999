# 工地频道-999

**从第一铲土，到第一声上课铃。**

一款以福州软件职业技术学院新校区为舞台的 3D 建设经营游戏。你是项目经理，手里有一张图纸、有限的预算和 **999 天**。等第一批新生到校时，这片空地会变成什么样？

## [下载 Windows 安装包 ↓](https://github.com/encoXJH/FSVC999/releases/download/v1.0.1/FSVC999-Setup-v1.0.1-x64.exe)

**v1.0.1** · Windows 64 位 · 约 235 MiB · 支持离线游玩 · [查看发布说明](https://github.com/encoXJH/FSVC999/releases/tag/v1.0.1)

也可以从仓库根目录下载 [游戏安装包_工地频道-999.exe](./游戏安装包_工地频道-999.exe)。两个入口提供同一份安装包，文件名不同。

1. 双击下载的 `.exe` 文件，按向导安装。桌面版已包含运行环境，无需另装 Node.js。
2. 从开始菜单打开 **工地频道-999**。按 `F11` 可切换全屏与窗口。
3. 第一次玩，推荐选 **快速体验**。约 3 分钟，从挖下第一铲土一直玩到竣工验收。

<details>
<summary>下载遇到 404 或想校验安装包？</summary>

仓库目前为私有，请先登录有访问权限的 GitHub 账号。也可以打开[版本发布页](https://github.com/encoXJH/FSVC999/releases/tag/v1.0.1)，在 Assets 下选择「工地频道-999.exe · Windows x64 安装包」。

安装包未做数字签名。可在下载目录打开 PowerShell，运行以下命令核对 SHA-256。从仓库根目录下载时，请将文件名替换为 `游戏安装包_工地频道-999.exe`。

```powershell
Get-FileHash .\FSVC999-Setup-v1.0.1-x64.exe -Algorithm SHA256
```

预期值为 `270919440bbcefb698c53d45834501d520201383ee5f07e42659ca81d318f228`。

</details>

## 同一个机位，开工与竣工

| 开工 | 竣工 |
| :---: | :---: |
| ![开工时的校园空地](assets/game/img/campus-first.jpg) | ![竣工时，教学楼和运动场已经落成](assets/game/img/campus-evening.jpg) |

在首页拖动「开工 / 竣工」滑杆，就能看到这片地的变化。进入「校园漫游」，还可以沿着教学楼、宿舍和运动场走一圈。

## 选一种玩法

| 首页入口 | 目标 | 适合谁 |
| --- | --- | --- |
| **快速体验** · 约 3 分钟 | 操作挖掘机、决定防台方案、参加验收 | 第一次来工地，想先看看故事 |
| **开始建设** · 999 天 | 调度队伍和塔吊，在预算内完成 16 个工程包 | 想从头经营整座校园，推荐先选标准模式 |
| **限时挑战** · 约 8 分钟 | 亲自调度 210 天，按进度、安全、收支和节气表现评星 | 想挑战本机排行榜 |

完整经营会自动保存进度，下次点击「继续建设」即可。快速体验和限时挑战都不会覆盖正式存档。桌面版与浏览器版的存档各自保存在本机，互不通用。

## 你愿意为一口井等 20 天吗？

挖掘机在基坑边停下了。土里露出一圈青石井栏，井里还有水。黄师傅说，他小时候常跟外婆来这里打水。

- **原址保留**，花 150 万元改成景观井，这项工程延后 20 天。
- **迁到河边**，把石块逐一编号再搬走，花 80 万元，延后 8 天。
- **回填施工**，工期照旧，黄师傅却会记住这个决定。

交付后，再回到校园看看。你还能找到那圈青石井栏吗？

## 从源码运行

<details>
<summary>浏览器版启动步骤与代码导航</summary>

先安装 [Node.js](https://nodejs.org/zh-cn) 和 npm。建议使用 Node.js LTS 版本。根目录的安装包由 Git LFS 管理，仅运行源码时可以跳过该文件的下载。

```bash
git clone --branch FSVC-game --single-branch https://github.com/encoXJH/FSVC999.git
cd FSVC999
npm ci --omit=optional
npm start
```

用 Edge 或 Chrome 打开 [http://127.0.0.1:8000/](http://127.0.0.1:8000/)。按 `Ctrl+C` 停止服务。Windows 用户首次安装依赖后，也可以双击 [开始游戏.bat](开始游戏.bat) 启动。要继续原来的存档，请使用同一浏览器、地址和端口。

| 想了解的内容 | 对应文件 |
| --- | --- |
| 页面入口与本地服务 | [index.html](index.html) · [server.mjs](server.mjs) |
| Three.js 场景与相机 | [main.js](src/main.js) · [controls.js](src/controls.js) |
| 校园布局与建筑模型 | [layout.js](src/layout.js) · [construction.js](src/construction.js) |
| 游戏流程与每日施工模拟 | [boot.js](src/game/boot.js) · [sim.js](src/game/sim.js) |
| 工程、人物与事件 | [游戏数据](src/game/data/) · [游戏界面](src/game/ui/) · [素材](assets/game/) |

</details>
