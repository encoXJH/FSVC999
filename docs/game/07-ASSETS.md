# 07 · 美术与音频素材（清单、生成提示词、授权）

> 本文给**人**和**生图、作曲 AI** 看：要做哪些素材、叫什么文件名、用什么提示词、怎么登记授权。
> 编程 AI 只需要看第 3 节（插画 key 白名单）、第 5、6 节（音频文件名）和第 7 节（授权表）。
> 素材不是通关的前提：缺头像时显示名字首字，缺插画时事件弹窗改用讲述人的头像，缺音频时静默（见 06 的 T08、T09、T15）。所以**素材和编程完全并行**，不要让素材拖住编程。

---

## 1. 美术总纲

| 项 | 规范 |
|---|---|
| 风格 | 温暖写实的数字插画，有笔触感，略带电影感。不要照片写实，不要动漫大眼，不要 3D 卡通 |
| 光线 | 以清晨和黄昏的金色侧光为主，夜景用钠灯的橙色加深蓝天空 |
| 配色 | 呼应 UI：金色 `#f3c873`、深蓝夜色 `#0d1b2a`、混凝土灰、安全帽黄、警示红只用作点缀 |
| 构图 | 头像为胸像、3/4 侧脸、视线略高于镜头；插画为 16:9，主体放在三分线上，**右侧留出 1/3 的安静区域**，因为事件弹窗的文字会盖在右边 |
| 禁止 | 画面里出现文字、水印、真实学校的 logo 和校名、真实人物的脸、血迹和伤者、品牌标志 |
| 格式 | 生成后统一转成 WebP（质量 82）；头像 512×512，插画 1280×720，单张小于 250 KB |

**推荐工具**：即梦（字节跳动）、通义万相、可灵、Midjourney、Stable Diffusion（SDXL）。国内工具对中文提示词理解更好；Midjourney 用英文提示词。

**保持角色一致的做法**：

1. 每个角色先生成 4 张候选头像，挑一张做"定妆照"。
2. 后面凡是插画里出现这个角色，都把定妆照作为参考图上传（即梦叫"参考图"，Midjourney 用 `--cref <图片链接> --cw 60`）。
3. 所有提示词都以下面的**统一风格前缀**开头，结尾加上统一的负面提示词。

```text
【统一风格前缀 · 中文】温暖写实数字插画，细腻笔触，电影感光影，金色侧光，柔和景深，福建南方建筑工地，2023 年，
【统一风格前缀 · 英文】warm realistic digital painting, painterly brush strokes, cinematic lighting, golden side light, soft depth of field, construction site in Fujian southern China, 2023,
【负面提示词】文字, 水印, logo, 签名, 畸形手指, 多余肢体, 血迹, 动漫, 3D 渲染, 塑料感, 过度锐化
【negative】text, watermark, logo, signature, deformed hands, extra limbs, blood, anime, 3d render, plastic skin, oversharpened
```

---

## 2. 角色头像（`assets/game/portraits/{id}.webp`）

**共同要求**：胸像，3/4 侧脸，纯色深蓝灰背景（`#1b2430` 附近），头顶留少量空间，表情是"平时的样子"。好感很高或很低时不换图，靠台词表达。

| id | 角色 | 中文提示词（接在风格前缀后） | 英文提示词（接在风格前缀后） |
|---|---|---|---|
| `li` | 李卫东，58 岁总工程师，福建三明人 | 58 岁中国男性总工程师，清瘦，花白短发，戴白色安全帽，老花镜推在额头，深蓝色旧工装，胸前口袋插两支笔，手里卷着图纸，神情沉稳克制，嘴角略紧，胸像，3/4 侧脸，纯色深蓝灰背景 | 58-year-old Chinese chief engineer, lean, short grey hair, white hard hat, reading glasses pushed up on forehead, worn navy work jacket, two pens in chest pocket, holding rolled blueprints, calm restrained expression, bust portrait, three-quarter view, plain dark blue-grey background |
| `chen` | 陈水生，46 岁塔吊班长，安徽六安人 | 46 岁中国男性塔吊司机，皮肤晒得黝黑，笑起来眼角很多皱纹，黄色安全帽，橙色反光背心，脖子上挂着对讲机，露出爽朗的笑容，胸像，3/4 侧脸，纯色深蓝灰背景 | 46-year-old Chinese tower crane operator, deeply tanned skin, crow's feet when smiling, yellow hard hat, orange hi-vis vest, walkie-talkie hanging from neck, hearty open smile, bust portrait, three-quarter view, plain dark blue-grey background |
| `fang` | 王秀芳，41 岁食堂负责人兼后勤，福清人 | 41 岁中国女性，工地食堂负责人，圆脸，头发盘起戴白色厨师帽，系深红色围裙，袖子挽到手肘，干练热心的神情，胸像，3/4 侧脸，纯色深蓝灰背景 | 41-year-old Chinese woman running a construction site canteen, round face, hair tied up under a white cook cap, dark red apron, sleeves rolled to elbows, brisk and warm-hearted expression, bust portrait, three-quarter view, plain dark blue-grey background |
| `huang` | 黄德水，62 岁木工、模板老师傅，福州本地人 | 62 岁中国男性老木匠，瘦削，满脸风霜皱纹，灰白胡茬，旧蓝色安全帽，耳朵上夹一支木工铅笔，粗布工作服沾着木屑，眼神固执而骄傲，胸像，3/4 侧脸，纯色深蓝灰背景 | 62-year-old Chinese master carpenter, wiry, weathered wrinkled face, grey stubble, old blue hard hat, carpenter's pencil tucked behind ear, coarse work clothes with sawdust, stubborn proud gaze, bust portrait, three-quarter view, plain dark blue-grey background |
| `zhou` | 周晓晴，26 岁安全员 | 26 岁中国年轻女性安全员，齐耳短发，红色安全帽，戴细框眼镜，荧光黄反光背心，怀里抱着夹板和一叠检查表，神情认真倔强，胸像，3/4 侧脸，纯色深蓝灰背景 | 26-year-old young Chinese female safety officer, short bob hair, red hard hat, thin-rimmed glasses, fluorescent yellow hi-vis vest, holding a clipboard with checklists, earnest determined expression, bust portrait, three-quarter view, plain dark blue-grey background |
| `zheng` | 郑立群，52 岁校方基建处处长（虚构），当过数学老师 | 52 岁中国男性学校基建处处长，微胖，短发两鬓斑白，浅蓝色衬衫外套深色夹克，胸前别着访客证，戴白色安全帽，眉头微皱但眼神温和，像一位老教师，胸像，3/4 侧脸，纯色深蓝灰背景 | 52-year-old Chinese school infrastructure director, slightly heavy-set, short hair greying at temples, light blue shirt under dark jacket, visitor badge clipped on chest, white hard hat, slightly furrowed brow but kind eyes like a veteran teacher, bust portrait, three-quarter view, plain dark blue-grey background |
| `qian` | 钱有福，钢材供应商（配角） | 中年中国男性商人，发福，油亮的背头，金丝眼镜，深色 polo 衫，手腕上一块大金表，堆着客套的笑，坐在汽车驾驶座里，车窗外是工地，胸像 | middle-aged Chinese businessman, plump, slicked-back glossy hair, gold-rimmed glasses, dark polo shirt, large gold wristwatch, polite but calculating smile, sitting in a car driver's seat with construction site outside window, bust portrait |
| `xiaolu` | 陆小川，19 岁木工学徒，贵州人（配角） | 19 岁中国少年学徒，瘦高，晒黑的脸，略显腼腆的笑，安全帽有点歪，旧 T 恤外套工作服，手里拿着一把刨子，胸像，3/4 侧脸，纯色深蓝灰背景 | 19-year-old Chinese apprentice carpenter, tall and thin, tanned face, shy smile, slightly tilted hard hat, old T-shirt under work jacket, holding a hand plane, bust portrait, three-quarter view, plain dark blue-grey background |
| `xiaoyu` | 陈小雨，老陈的女儿，2024 届考生（配角） | 18 岁中国女高中生，马尾辫，蓝白色校服，背着书包，眼神明亮带点紧张，轮廓和塔吊司机父亲有几分相似，胸像，3/4 侧脸，纯色深蓝灰背景 | 18-year-old Chinese high school girl, ponytail, blue and white school uniform, backpack, bright slightly nervous eyes, faintly resembling her crane-operator father, bust portrait, three-quarter view, plain dark blue-grey background |

> 刘大海和学生代表不需要头像，台词里显示名字首字即可。
> 头像在游戏里会缩成 64×64 显示，请生成后缩小看一眼，确认还认得出是谁（帽子颜色是最好的区分：李工白、老陈黄、小周红、黄师傅蓝）。

---

## 3. 事件插画（`assets/game/img/{key}.webp`）

下面 25 个 key 是 `04-STORY.md` 里实际用到的**完整白名单**，T02-B 的测试会用它校验。**一个都不能少，也不能改名。**插画属于"可以做"的范围，来不及时优先做前 10 个（表中标 ★）。

| key | 事件 | 画面描述（中文提示词，接在风格前缀后） | 英文关键词（接在风格前缀后） |
|---|---|---|---|
| `groundbreaking` ★ | E01 开工 | 清晨薄雾中的一大片空地，远处几台挖掘机静静停着，一位中年男人把一卷图纸递向镜头，地上是泥泞的车辙，天边微微泛金 | misty dawn over a vast empty muddy site, excavators idle in distance, a middle-aged man handing a rolled blueprint toward camera, tire tracks in mud, faint golden horizon |
| `blueprint` | E02 先抢哪头 | 集装箱办公室里，一张巨大的校园总图摊在桌上，一只粗糙的手指从城堡式教学楼划向宿舍区，台灯光，桌角有保温杯和安全帽 | inside a shipping-container site office, large campus master plan spread on desk, a rough finger tracing from castle-like teaching building to dormitories, desk lamp light, thermos and hard hat on table |
| `old_well` ★ | E03 古井 | 基坑角落里露出一圈长满青苔的青石井栏，井水映着天空，一位老木匠蹲在坑边静静看着，挖掘机的铲斗停在半空 | a mossy old stone well curb exposed in the corner of an excavation pit, water reflecting the sky, an old carpenter squatting at the edge quietly looking, excavator bucket frozen mid-air |
| `typhoon` ★ | E04、E17 台风 | 台风来临前的工地，乌云压顶，十几台塔吊的吊臂全部转向同一个方向，工人们拉紧缆风绳，地上的防尘网被风掀起 | construction site before a typhoon, heavy dark clouds, a dozen tower crane jibs all turned to the same direction, workers tightening guy ropes, dust nets lifted by wind |
| `heat` | E05 高温 | 正午烈日，热浪扭曲了空气，钢筋堆反着白光，一位系红围裙的女人抬着两桶绿豆汤走向脚手架下的树荫，工人们围过来 | blazing noon sun, heat haze distorting air, rebar piles glaring white, a woman in red apron carrying two buckets of mung bean soup toward shade under scaffolding, workers gathering |
| `envelope` ★ | E06 牛皮纸袋 | 傍晚停在工地围挡外的黑色轿车里，副驾驶座上放着一个鼓鼓的牛皮纸袋，车窗外塔吊的剪影，画面昏暗、略带压抑 | dusk inside a black sedan parked outside site hoarding, a thick kraft paper envelope on the passenger seat, tower crane silhouettes through window, dim slightly oppressive mood |
| `flooded_pit` | E07 梅雨泡坑 | 连日阴雨，基坑里积了半米深的浑水，边坡在掉土，一个人打着黑伞站在坑边，雨丝在灯光下发亮 | days of rain, foundation pit flooded half a metre with muddy water, slope crumbling, a figure with black umbrella standing at pit edge, rain streaks glinting in light |
| `spring_festival` | E08 春节 | 工地食堂门口贴着红纸和春联，挂着两个红灯笼，几个工人拖着行李箱和编织袋，冬日暖阳，远处是还没封顶的楼 | site canteen entrance with red paper notices and couplets, two red lanterns, workers with suitcases and woven bags, winter sunlight, unfinished buildings in background |
| `wage_protest` | E09 讨薪 | 清晨七点，三十多个工人沉默地站在项目部板房门口，没有人喊叫，只有一个系围裙的女人挤在人群前面，气氛凝重克制 | 7am, thirty workers standing silently in front of the site office prefab, no shouting, a woman in apron squeezing to the front, heavy restrained atmosphere |
| `steel_price` | E10 钢材涨价 | 堆场上成捆的螺纹钢，近景是一张被手指按住的报价单和计算器，背景虚化的塔吊 | bundles of ribbed rebar stacked in yard, close-up of a price sheet held down by fingers next to a calculator, blurred tower cranes behind |
| `change_order` | E11 设计变更 | 会议桌上一份盖着红章的变更单和几张修改过的图纸，一只手拿着红笔，窗外是正在长高的教学楼 | a change order sheet with red stamp and marked-up drawings on a meeting table, a hand holding a red pen, teaching building rising outside window |
| `inspection` | E12 质量抽检 | 几个戴安全帽的人围着一根混凝土柱，一台钻芯机正在取样，旁边放着回弹仪和记录本，光线冷静 | several people in hard hats around a concrete column, a core drill taking a sample, rebound hammer and notebook nearby, cool neutral light |
| `night_noise` | E13 夜里的投诉 | 深夜，工地塔吊亮着刺眼的灯，近景是一栋居民楼的窗户，窗帘拉开一角，有人举着手机在拍 | late night, site tower cranes with glaring lights, foreground a residential building window, curtain pulled aside, someone filming with a phone |
| `accident` ★ | E14 事故 | 只画物件：一顶摔裂的黄色安全帽躺在混凝土楼面上，旁边拉着红白警示带，远处有模糊的救护车灯光，**不出现任何人物** | objects only: a cracked yellow hard hat lying on concrete floor, red-and-white warning tape, blurred ambulance lights in distance, no people at all |
| `checklist` | E15 整改单 | 桌上摊着一摞写满字的检查表，有红笔圈出的问题，一支没盖笔帽的笔，旁边是一个画满小勾的笔记本，台灯，夜里 | a stack of filled-in safety checklists on desk with issues circled in red, an uncapped pen, a notebook full of small tick marks, desk lamp, night |
| `gaokao` ★ | E16 老陈请假 | 塔吊下面，一个晒黑的中年男人搓着手站在板房门口，手机屏幕亮着，上面是女儿穿校服的照片，背景是高高的塔吊驾驶室 | beneath a tower crane, a tanned middle-aged man rubbing his hands at a prefab office door, phone screen glowing with a photo of his daughter in school uniform, tall crane cab behind |
| `truss` ★ | E18 网架怎么吊 | 体育馆主体之上，巨大的钢网架被吊起，夕阳从网格中穿过，投下复杂的影子，几台起重机协同作业 | above a gymnasium structure, a huge steel space truss being lifted, sunset light piercing the grid casting intricate shadows, several cranes working together |
| `apprentice` | E19 小陆想拜师 | 木工棚里，一位老师傅在刨木头，木花卷起，旁边一个瘦高的少年蹲着专注地看，午后的光从棚顶缝隙漏下来 | carpentry shed, an old master planing wood with curls of shavings, a tall thin teenager squatting beside watching intently, afternoon light leaking through roof gaps |
| `topping_out` ★ | E20 封顶 | 楼顶最高处挂着红绸，工人们站在楼面上抬头仰望，有人点燃了一挂鞭炮，烟雾在夕阳里散开，远处是体育馆合拢的网架 | red silk ribbon on the highest point of a building, workers on the roof slab looking up, firecrackers smoking in sunset glow, completed gymnasium truss in the distance |
| `yard_clear` | E21 操场清场 | 操场上堆着钢筋、模板和砂石，几台装载机在搬运，地面上隐约露出跑道的轮廓，傍晚的光 | sports field covered with rebar, formwork and sand piles, loaders hauling, faint outline of a running track emerging, evening light |
| `first_students` ★ | E22 开学了 | 九月清晨，崭新的宿舍楼前，拖着行李箱的新生和家长排着队，一个中年男人站在门口迎接，远处城堡式教学楼沐浴在阳光里 | September morning, freshmen and parents with suitcases queuing in front of a brand-new dormitory, a middle-aged man welcoming at the door, castle-like teaching building bathed in sunlight behind |
| `humid_wall` | E23 回南天 | 刚刷好的白墙上布满细密的水珠，一只粗糙的手指抹过墙面留下一道水痕，窗外是灰蒙蒙的湿雾 | freshly painted white wall covered in fine water droplets, a rough finger wiping a streak through them, grey humid fog outside window |
| `cold` | E24 寒潮 | 寒夜里，刚浇筑的混凝土楼面上盖着草帘和塑料膜，几盏暖黄的灯，工人呼出白气，远处塔吊的灯光 | cold night, freshly poured concrete slab covered with straw mats and plastic sheeting, a few warm yellow lamps, workers' breath visible, crane lights in distance |
| `urging` | E25 郑处长来催了 | 板房墙上钉着一张进度表，一个红笔画的大圈特别醒目，一个穿夹克的背影站在表前，桌上的茶已经凉了 | a progress chart pinned on prefab office wall, a large red circle drawn on it, back view of a man in jacket standing before it, cold tea on desk |
| `final_inspection` | E26 竣工验收 | 落成的校园，城堡式教学楼前，一群拿着图纸的人在仔细查看，一位老工程师穿着干净的白衬衫，阳光很好 | completed campus, in front of a castle-like teaching building, a group with drawings inspecting carefully, an old engineer in a clean white shirt, bright sunlight |

> **AI 动态事件**（T11）没有专属插画，统一用发起人的头像，或者按事件内容从上表中挑最接近的一张。

---

## 4. 主视觉与界面图

| 文件 | 尺寸 | 用途 | 中文提示词要点 |
|---|---|---|---|
| `assets/game/img/key_visual_16x9.webp` | 1920×1080 | 参赛海报横版、README 头图、视频封面 | 黄昏，半边是钢筋塔吊林立的工地、半边是落成的城堡式校园，两者在画面中间无缝过渡；前景是戴各色安全帽的工人背影，仰望同一个方向。**左侧留出标题位置** |
| `assets/game/img/key_visual_9x16.webp` | 1080×1920 | 竖版海报、短视频封面 | 同一构图的竖版：下半部是工人背影和塔吊，上半部是校园和天空，顶部留出标题位置 |
| `assets/game/img/icon.png` | 512×512 | 浏览器标签图标、作品图标 | 极简：一台金色塔吊的剪影，吊钩上挂着数字"999"，深蓝底 |
| `assets/game/img/stone.webp` | 1024×512 | 可选：标题画面和评分页的校石卡片底图，题字由程序叠加（来自 `campus999.stones`）。没有这张图时，用 CSS 画一块深灰色石板代替 | 一块横卧的花岗岩校石，正面平整、可以刻字，**石面上不要有任何文字**，背景是草坪和虚化的教学楼 |

> 标题文字（"999天 · 一座校园的诞生"）不要让 AI 画在图上，统一在 PPT、视频或网页里用字体叠加，这样不会出现错别字。推荐免费可商用的字体：思源宋体（Noto Serif SC）、站酷庆科黄油体（标题用）。

---

## 5. 音乐（`assets/game/audio/`）

| 文件名 | 用途 | 时长 | 要求 |
|---|---|---|---|
| `bgm_title.mp3` | 标题画面、竣工演出、纪念册 | 2–3 分钟 | 可以循环 |
| `bgm_build.mp3` | 游戏主体 | 2–3 分钟 | **必须无缝循环**；音量动态小，不能抢对讲的声音 |
| `bgm_tension.mp3` | 张力大于 70、台风、赶工 | 1.5–2 分钟 | 可以循环 |
| `song_ending.mp3` | 片尾字幕（04 第 7 节），歌名《托起》 | 3–3.5 分钟 | 有人声；没有时，字幕改用 `bgm_title` |

**推荐工具**：Suno、天工 SkyMusic、海绵音乐。生成后用 Audacity（免费）裁剪、淡入淡出、统一响度到 −16 LUFS，导出 MP3 192 kbps。

**无缝循环的做法**：生成一首 3 分钟的曲子，在 Audacity 里找两个节拍点相同的位置切开，首尾各做 50 毫秒交叉淡化。游戏里用 Web Audio 的 `loop`，不要用 `<audio loop>`，后者在循环点会有空隙。

**风格提示词**（Suno 的 Style 栏用英文，效果更稳定）：

```text
bgm_title:
Instrumental, cinematic piano and strings, warm nostalgic, slow tempo 70 bpm, gentle cello melody,
soft swelling, hopeful, East Asian pentatonic touch, documentary film score, no vocals

bgm_build:
Instrumental, light upbeat loop, 100 bpm, marimba and pizzicato strings, soft electronic pulse,
subtle percussion like distant hammering, positive and busy, minimal, background music for a
management game, no vocals, seamless loop

bgm_tension:
Instrumental, tense cinematic, 120 bpm, low strings ostinato, taiko drums, rising synth pads,
storm approaching, urgent but not horror, no vocals
```

```text
song_ending（Style 栏）:
Mandarin Chinese folk ballad, male and female duet, acoustic guitar and piano, warm strings,
slow 72 bpm, heartfelt, documentary ending song, building to an emotional final chorus
```

### 5.1 片尾曲《托起》歌词（原创，可以自由使用和修改）

```text
[Verse 1]
三月的雾 还没散开
一卷图纸 交到手上来
泥地里 第一道车辙
是谁 先把天亮踩出来

塔吊转过 一个又一个夏天
安全帽下 晒黑了脸
食堂的灯 亮到很晚
有人在等 回家的车票钱

[Pre-Chorus]
没有人 会记得名字
可钢筋记得 混凝土记得

[Chorus]
一层一层 把它托起来
一天一天 把光垒起来
九百九十九个日落
换一扇窗 为陌生的孩子开
你住进来的时候
我们已经离开
楼记得 楼记得
是谁把它 托起来

[Verse 2]
台风来的 那个晚上
吊臂朝着 同一个方向
古井还在 新楼的旁边
老师傅说 它见过外婆的模样

女儿考场外 那几天的假
师傅收下 一个徒弟娃
本子上画满 平安的勾
九百多个 夜里没出差

[Pre-Chorus]
没有人 会记得名字
可钢筋记得 混凝土记得

[Chorus]
一层一层 把它托起来
一天一天 把光垒起来
九百九十九个日落
换一扇窗 为陌生的孩子开
你住进来的时候
我们已经离开
楼记得 楼记得
是谁把它 托起来

[Bridge]
九月的早上 铃声响了
走廊里 有人在笑
那一级台阶 是我铺的
那一盏灯 是我装好

[Final Chorus]
一层一层 把它托起来
一天一天 把光垒起来
九百九十九个日落
都变成 你们的未来
你住进来的时候
我们已经离开
楼记得 楼记得
每一个 托起它的人

[Outro]
每一栋楼
都有人把它 一层一层 托起来
```

> 注意："九百多个夜里没出差"指没出差错。如果歌手唱出来有歧义，可以改成"九百多个夜里都平安"。

---

## 6. 音效与语音

### 6.1 音效清单（`assets/game/audio/`。T15 按这里的文件名加载，生成或下载后不要改名）

| 文件名 | 用途 | 时长 | 搜索关键词（Freesound 筛选 CC0，或 Pixabay Sound Effects） |
|---|---|---|---|
| `sfx_radio_click.mp3` | 对讲机按下和松开 | 0.1–0.2 s | `walkie talkie click`, `radio push to talk`, `PTT click` |
| `sfx_radio_static.mp3` | 按下后的短暂电流噪声 | 0.3–0.5 s | `radio static short`, `walkie talkie squelch`, `radio noise burst` |
| `sfx_type.mp3` | 回话打字机效果（极轻） | 0.05 s | `soft keyboard tick`, `typewriter soft`, `ui tick` |
| `sfx_event.mp3` | 事件弹窗出现 | 0.5–1 s | `paper slide`, `notification soft low`, `card flip` |
| `sfx_pkg_done.mp3` | 一个工程包完工 | 1–2 s | `success chime warm`, `bell achievement soft` |
| `sfx_milestone.mp3` | 里程碑达成 | 2–3 s | `fanfare short orchestral`, `achievement orchestral hit` |
| `sfx_alarm.mp3` | 事故、预警（短促，不要吓人） | 0.8–1.5 s | `warning beep short`, `alert two tone`, `site alarm short` |
| `amb_site_day.mp3` | 白天工地底噪（循环） | 30–60 s | `construction site ambience`, `building site distant` |
| `amb_excavator.mp3` | 挖机（EX 阶段，循环） | 20–40 s | `excavator idle`, `digger engine loop` |
| `amb_crane_beep.mp3` | 塔吊提示音（ST 阶段，间歇触发） | 2–4 s | `crane warning beep`, `tower crane horn` |
| `amb_rain.mp3` | 雨（循环） | 30–60 s | `rain on metal roof`, `rain ambience loop` |
| `amb_wind.mp3` | 风、台风（循环） | 30–60 s | `strong wind howling`, `storm wind loop` |
| `amb_night_insects.mp3` | 夏夜虫鸣（夜班，循环） | 30–60 s | `summer night crickets`, `night insects ambience` |

**处理**：统一转成 MP3（44.1 kHz，128 kbps）。环境声循环的首尾做交叉淡化。所有文件放在一起，总大小控制在 15 MB 以内。

「探探学校」复用雨声和风声，不播放工地机械、角色或施工音乐；音量沿用总音量和音效设置，游览中也可独立开关。

**来源优先级**：

1. Freesound（freesound.org）：只选许可证为 **CC0** 的，免署名，最省事。
2. Pixabay Sound Effects：可商用，免署名，但要遵守 Pixabay 的内容许可。
3. 自己录：手机录对讲机按键、键盘、雨声，效果往往最真实。

每下载一个文件，**马上**登记到第 7 节的授权表，不要事后补。

### 6.2 语音

| 场景 | 方案 | 说明 |
|---|---|---|
| 游戏内朗读角色回话（可选） | 浏览器 `speechSynthesis`，语言 zh-CN | 免费、离线可用。用语速和音调区分角色：李工 0.9 / 0.8，老陈 1.1 / 1.0，阿芳 1.05 / 1.2，黄师傅 0.85 / 0.7，小周 1.0 / 1.3，郑处长 0.95 / 0.9（语速 / 音调） |
| 语音输入 | `webkitSpeechRecognition` | 见 02 第 12 节。Chrome 在国内可能失败，Edge 通常可用 |
| 宣传视频的旁白 | 讯飞配音、火山引擎（豆包）语音合成、Azure TTS（如"云希""晓晓"） | 选沉稳的男声或温暖的女声；导出 WAV 后在剪辑软件里加轻微混响 |
| 宣传视频里的角色台词（可选） | 同上，每个角色固定一个音色 | 只在视频里用，游戏内不放预录语音，免得体积太大 |

---

## 7. 素材授权登记表

**规则**：每一个进入仓库的素材文件，都要在这张表里有一行。T19 会把这张表整理成 `CREDITS.md`，04 第 7 节片尾字幕里的"音乐""音效"两行也从这里取。

| 文件 | 类型 | 来源或工具 | 作者或账号 | 授权 | 链接 | 备注 |
|---|---|---|---|---|---|---|
| `assets/game/portraits/*.webp`（9 张） | 头像 | 原创绘制 `scripts/make-portraits.py` | 本项目生成 | 原创，可自由使用 | — | 512×512，WebP 质量 82；扁平插画，不是生图模型或照片 |
| `assets/game/img/*.webp`（25 张） | 插画 | 原创绘制 `scripts/make-event-art.py` | 本项目生成 | 原创，可自由使用 | — | 1280×720，WebP 质量 82；扁平场景插画，按第 3 节的画面描述绘制 |
| `assets/game/audio/sfx_radio_click.mp3` | 音效 | Freesound | {作者名} | CC0 | {链接} | 已裁剪 |
| `assets/game/audio/song_ending.mp3` | 歌曲 | Suno（示例） | 本人生成，歌词原创 | 需付费订阅才能商用，**提交前确认** | — | 歌词见 07 第 5.1 节 |
| `assets/game/audio/bgm_title.mp3` | 音乐 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 70 BPM，钢琴与弦乐，219.5 秒循环 |
| `assets/game/audio/bgm_build.mp3` | 音乐 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 100 BPM，马林巴与拨弦，115.2 秒无缝循环 |
| `assets/game/audio/bgm_tension.mp3` | 音乐 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 120 BPM，低音弦乐与太鼓，96 秒循环 |
| `assets/game/audio/song_ending.mp3` | 音乐 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 72 BPM 器乐版，160 秒；未含人声 |
| `assets/game/audio/amb_site_day.mp3` | 环境音 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 工地底噪，30 秒循环 |
| `assets/game/audio/amb_excavator.mp3` | 环境音 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 挖机低鸣，30 秒循环 |
| `assets/game/audio/amb_crane_beep.mp3` | 环境音 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 塔吊三声提示，3 秒 |
| `assets/game/audio/amb_rain.mp3` | 环境音 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 雨声，30 秒循环 |
| `assets/game/audio/amb_wind.mp3` | 环境音 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 风声，30 秒循环 |
| `assets/game/audio/amb_night_insects.mp3` | 环境音 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 夏夜虫鸣，30 秒循环 |
| `assets/game/audio/sfx_radio_click.mp3` | 音效 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 对讲机按键，0.16 秒 |
| `assets/game/audio/sfx_radio_static.mp3` | 音效 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 电流噪声，0.45 秒 |
| `assets/game/audio/sfx_type.mp3` | 音效 | Freesound | Jummit | CC0 | https://freesound.org/people/Jummit/sounds/528561/ | Soft UI Button Click；裁到 0.1 秒、提升 9.6 dB，2026-12-04 下载（页面标注 CC0，未取得作者书面确认） |
| `assets/game/audio/sfx_event.mp3` | 音效 | Freesound | Qvantor | CC0 | https://freesound.org/people/Qvantor/sounds/879787/ | Soft Notification；裁到 1.0 秒并淡出、提升 4.7 dB，2026-12-04 下载（页面标注 CC0，未取得作者书面确认） |
| `assets/game/audio/sfx_pkg_done.mp3` | 音效 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 工程包完工，1.8 秒 |
| `assets/game/audio/sfx_milestone.mp3` | 音效 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 里程碑，3 秒 |
| `assets/game/audio/sfx_alarm.mp3` | 音效 | Freesound | MichaelAtOz | CC0 | https://freesound.org/people/MichaelAtOz/sounds/427961/ | AlerTwo；切掉 120 Hz 以下、补 0.25 秒静音、提升 9.2 dB，2026-12-04 下载（页面标注 CC0，未取得作者书面确认） |
| `assets/game/audio/sfx_truss_hoist.mp3` | 音效 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 网架吊装：吊钩咬合吊起一段，0.7 秒 |
| `assets/game/audio/sfx_truss_place.mp3` | 音效 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 网架吊装：构件落在支座上，0.9 秒 |
| `assets/game/audio/sfx_truss_clang.mp3` | 音效 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 网架吊装：钢构件相撞，0.8 秒；现场声，不是通知音 |
| `assets/game/audio/amb_truss_motor.mp3` | 环境音 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 网架吊装：卷扬机运转，按住按键时响，2 秒，可循环 |
| `assets/game/audio/amb_pour_flow.mp3` | 环境音 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 混凝土浇筑：湿料出料，按住空格时循环，2.4 秒 |
| `assets/game/audio/sfx_pour_ok.mp3` | 音效 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 混凝土浇筑：一格刚浇到合格，0.7 秒 |
| `assets/game/audio/sfx_pour_over.mp3` | 音效 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 混凝土浇筑：一格溢出，0.8 秒 |
| `assets/game/audio/amb_pump_run.mp3` | 环境音 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 基坑抽水：水泵运转，按住空格时循环，2.4 秒 |
| `assets/game/audio/sfx_pump_safe.mp3` | 音效 | 原创合成 `scripts/make-audio.mjs` | 本项目生成 | 原创，可自由使用 | — | 基坑抽水：一处积水刚降到安全线以下，0.9 秒 |
| `assets/game/video/home.mp4` | 主页视频 | 用户提供 `final_v2.mp4`，项目内 ffmpeg 压缩 | 用户 | 用户提供素材，正式发布前确认授权 | — | 127 秒，1920×1080，60fps，目标 4Mbps，H.264 + AAC，56.6MB |
| `assets/game/tts/zh_CN-huayan-medium.onnx` | 离线语音模型 | Piper / rhasspy 官方模型库 | huayan 数据集作者 | 按原模型许可，发布前复核 | https://huggingface.co/rhasspy/piper-voices | 约 63MB，配套同名 `.onnx.json`，仅本地推理 |
| …… | | | | | | |

**仓库里原有的素材，也要确认来源**：

| 文件 | 需要确认的事 |
|---|---|
| `assets/school_logo.jpg`、`assets/logo.svg`、`assets/logo_small.png` | 学校校徽和标志。**没有学校书面授权时，参赛版本不要显示**，改用第 4 节的 `icon.png` |
| `assets/pano_*.jpg`（9 张全景图） | 谁拍的？有没有使用许可？结局会溶解到 `pano_aerial_front.jpg`，这张最关键 |
| `assets/sat.jpg`、`assets/sat_ground.jpg` | 卫星图的来源（地图服务商一般禁止商用和二次分发），在 `CREDITS.md` 中注明来源，并说明仅作非商业参赛用途 |

**AI 生成内容的注意事项**：

- 各平台的条款会更新，提交前到官网核对一次"生成内容能否用于比赛和公开展示"，截图保存。
- 付费和免费账号的商用权限常常不同（例如 Suno 免费版不可商用）。比赛如果有奖金或后续商用，按商用标准来。
- 在 `CREDITS.md` 和答辩材料里如实写明哪些素材由 AI 生成（见 09 第 6 节）。

---

## 8. 录屏设置（录参赛视频用）

| 项 | 设置 |
|---|---|
| 软件 | OBS Studio（免费） |
| 分辨率和帧率 | 1920×1080，60 fps |
| 编码 | 有 NVIDIA 显卡用 NVENC，没有用 x264；码率控制 CQP 或 CRF，数值 18 |
| 来源 | "窗口捕获"浏览器窗口；浏览器按 F11 全屏 |
| 声音 | 只录桌面音频；旁白后期另配 |
| 录之前 | 关掉浏览器的书签栏和扩展图标；画质设为"高"；用 `?demo=1` 跑演示脚本（T18）；需要纯净画面时按 Tab 收起面板 |
| 剪辑 | 剪映专业版或 DaVinci Resolve（免费）；按 09 第 3 节的分镜剪 |
