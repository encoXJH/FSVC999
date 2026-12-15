// src/game/data/campus.js — 校园志、影片式字幕、原片镜头和章节卡的面向玩家文字（04-STORY §9）
// 校名、校训和楼栋用途只取自项目里已有的资料：三维模型上的校名牌与校训牌、原片字幕、01-GDD 的工程包说明。
// 不写校史、校友和真实人物。

export const SCHOOL = Object.freeze({
  name: '福州软件职业技术学院',
  line: '福州软件职业技术学院 · 新校区',
  motto: '厚德笃行 · 励学强技',
});

// 游戏章节按游戏自己的施工阶段划分（见 chapters.js 的 chapterIndex）：
// 场地准备 → 基坑与基础 → 主体结构 → 外装 → 室外工程。章名取自原片，film 是这一章用原片第几章的镜头和配乐。
// 不照搬原片的 8 章：原片的"钢网架吊装""夜以继日"在游戏里不是独立阶段，"竣工验收"在游戏里由竣工演出负责。
export const GAME_CHAPTERS = Object.freeze([
  { no: '01', zh: '施工准备', en: 'SITE PREPARATION', film: '01' },
  { no: '02', zh: '基坑与基础', en: 'EXCAVATION & FOUNDATIONS', film: '02' },
  { no: '03', zh: '主体结构', en: 'SUPERSTRUCTURE', film: '03' },
  // 原片这一章叫"雨季 · 外装"：游戏里外装从春天就开始了，不写季节
  { no: '04', zh: '外装', en: 'FACADES', film: '04' },
  { no: '05', zh: '室外工程 · 运动场', en: 'SITE WORKS · SPORTS FIELDS', film: '07' },
]);

// 插曲：原片里最出彩的三段镜头，在游戏里对应时刻出现（见 chapters.js 的 filmSegment），不进章节轮换。
export const INTERLUDES = Object.freeze({
  truss: { kicker: 'INTERLUDE', tag: '插曲', zh: '钢网架吊装', en: 'STEEL ROOF TRUSS', film: '05' },
  night: { kicker: 'INTERLUDE', tag: '插曲', zh: '夜以继日', en: 'THROUGH THE NIGHT', film: '06' },
  completion: { kicker: 'INTERLUDE', tag: '插曲', zh: '竣工验收', en: 'COMPLETION', film: '08' },
});

// 校园志：16 个工程包将来在校园里是什么。what 写楼本身，forSchool 写它对学生意味着什么，
// caption 是落成时画面左下角的那一行字幕，line 是落成时工友在对讲里说的一句（只在落成那一刻说一次）。
export const PLACES = Object.freeze({
  P01: {
    name: '场地准备', en: 'SITE PREPARATION',
    what: '围挡、场平、施工便道和临建板房。',
    forSchool: '一切从这片空地开始。',
    caption: { zh: '场地准备 · 从一片空地开始', en: 'SITE PREPARATION' },
  },
  P02: {
    name: '教学主楼', en: 'THE MAIN TEACHING COMPLEX', plan: 'A-1',
    what: '城堡式的教学楼群：南北两翼、东西两翼围成院落，中央是通高的大厅，四周一圈塔楼。',
    forSchool: '以后每天上课的地方。正门两侧的塔楼楼顶会升起旗。',
    caption: { zh: '教学主楼 · 城堡式建筑群', en: 'THE MAIN TEACHING COMPLEX' },
    line: { speaker: 'li', text: '教学主楼交出去了。城堡一样的楼，以后每天都有孩子从里面进出。' },
  },
  P03: {
    name: '图书馆', en: 'THE LIBRARY', plan: 'A-1 北翼',
    what: '主楼北侧的一翼。',
    forSchool: '看书、自习、查资料的地方。',
    caption: { zh: '图书馆 · 主楼北侧', en: 'THE LIBRARY' },
  },
  P04: {
    name: '五四大厅', en: 'THE CENTRAL HALL', plan: 'A-1 中央大厅',
    what: '主楼中庭的大厅。',
    forSchool: '中庭的大厅，集会和典礼可以在这里办。',
    caption: { zh: '五四大厅 · 主楼中庭', en: 'THE CENTRAL HALL' },
  },
  P05: {
    name: '正门', en: 'THE MAIN GATE', plan: 'A-1 主入口',
    what: '主楼南面的门楼，像一座城门，门楣上挂着校名。',
    forSchool: '从城门走进城堡。校门口的影壁上刻着校训：厚德笃行，励学强技。',
    caption: { zh: '正门 · 城门上的校名', en: 'THE MAIN GATE' },
    line: { speaker: 'huang', text: '正门完工了。门楼一立，像座城门，校名就挂在这上头。' },
  },
  P06: {
    name: '西北宿舍', en: 'NORTH-WEST DORMITORIES', plan: 'B-2-1 ~ B-2-9',
    what: '九层、八层和十三层的宿舍楼，楼与楼之间有架空连廊。',
    forSchool: '学生住的地方。',
    caption: { zh: '西北宿舍 · 楼与楼之间有连廊', en: 'NORTH-WEST DORMITORIES' },
  },
  P07: {
    name: 'C 形宿舍', en: 'THE C-SHAPED DORMITORY', plan: '10 号宿舍楼',
    what: '六层的弧形宿舍楼，围出一个院子，院子里是产业园的门厅。',
    forSchool: '老陈说，六楼那块楼板是他吊上去的。',
    caption: { zh: 'C 形宿舍 · 六楼那块楼板', en: 'THE C-SHAPED DORMITORY' },
  },
  P08: {
    name: '行政楼', en: 'THE ADMINISTRATION BUILDING', plan: 'B-3',
    what: '三层小楼，底层是一排拱窗。',
    forSchool: '学校办公的地方。',
    caption: { zh: '行政楼 · 三层小楼', en: 'THE ADMINISTRATION BUILDING' },
  },
  P09: {
    name: '食堂', en: 'THE CANTEEN', plan: 'B-1',
    what: '三层的食堂。',
    forSchool: '阿芳说，以后学生的饭也在这里做。',
    caption: { zh: '食堂 · 锅边糊很香', en: 'THE CANTEEN' },
    line: { speaker: 'fang', text: '食堂完工了！等开学，我也想来这儿给学生做锅边糊。' },
  },
  P10: {
    name: '风雨长廊与船', en: 'THE COVERED WALKWAY & THE SHIP', plan: 'B-1 至 A-1 廊桥',
    what: '连接食堂和教学楼的廊桥，院子边停着一艘福船。',
    forSchool: '从食堂到教学楼，下雨天不用打伞。',
    caption: { zh: '风雨长廊与船 · 雨天不用打伞', en: 'THE COVERED WALKWAY & THE SHIP' },
    line: { speaker: 'chen', text: '长廊和船都弄好了。学生以后下雨天不用打伞，就能从食堂走到教学楼。' },
  },
  P11: {
    name: '实训楼', en: 'THE TRAINING BUILDING', plan: 'D-1',
    what: '东区的一栋楼。',
    forSchool: '学手艺、练操作的地方。',
    caption: { zh: '实训楼 · 练手艺的地方', en: 'THE TRAINING BUILDING' },
  },
  P12: {
    name: '体育馆', en: 'THE GYMNASIUM', plan: 'D-2',
    what: '食堂和风雨操场，屋顶是钢网架。',
    forSchool: '下雨天也能上体育课。',
    caption: { zh: '体育馆 · 风雨操场', en: 'THE GYMNASIUM' },
    line: { speaker: 'li', text: '体育馆完工了。风雨操场，下雨天也能上体育课。' },
  },
  P13: {
    name: '综合楼与实验楼', en: 'THE EAST COMPLEX', plan: 'D-3',
    what: '东区的教学楼和几栋单体。',
    forSchool: '实验室和综合教室。',
    caption: { zh: '综合楼与实验楼 · 东区', en: 'THE EAST COMPLEX' },
  },
  P14: {
    name: '东南宿舍', en: 'SOUTH-EAST DORMITORY', plan: 'F-4',
    what: '十一层的宿舍楼。',
    forSchool: '南面的宿舍，离操场不远。',
    caption: { zh: '东南宿舍 · 离操场不远', en: 'SOUTH-EAST DORMITORY' },
  },
  P15: {
    name: '运动场与看台', en: 'SPORTS FIELDS & STANDS',
    what: '两条跑道、足球场和球场。',
    forSchool: '操场一直当材料堆场用，所有楼封顶以后才铺跑道。',
    caption: { zh: '运动场 · 先作材料堆场，最后铺设跑道', en: 'THE FIELD WAS A MATERIAL YARD FIRST' },
    line: { speaker: 'huang', text: '操场终于不是材料堆场了。跑道铺好了。' },
  },
  P16: {
    name: '水系、道路与景观', en: 'MOAT, ROADS & LANDSCAPE',
    what: '护城河、三座桥、道路、绿化、喷泉、旗杆和校石。',
    forSchool: '从校门进来，先看见校石，再往里是喷泉广场。',
    caption: { zh: '水系、道路与景观 · 护城河、喷泉和校石', en: 'MOAT, ROADS & LANDSCAPE' },
  },
});

// 里程碑和台风过境时的字幕；slogan 是画面右侧的竖排标语。
// 台风按防台结果分三句：塔吊是不是真的降了臂，只有"全面防台"那一档才是。
export const MOMENT_CAPTIONS = Object.freeze({
  M1: { zh: '正负零 · 每一栋楼的基础都出了地面', en: 'ALL FOUNDATIONS ABOVE GROUND' },
  M2: { zh: '主体封顶 · 最后一斗混凝土', en: 'TOPPING OUT', slogan: '百年大计 · 质量第一' },
  M3: { zh: '开学交付 · 教学主楼、宿舍和食堂', en: 'READY FOR THE FIRST SEMESTER', slogan: SCHOOL.motto },
  typhoon: {
    full: { zh: '台风过境 · 全场停工防台', en: 'THE TYPHOON PASSES' },
    partial: { zh: '台风过境 · 防护只完成了一部分', en: 'THE TYPHOON PASSES' },
    none: { zh: '台风过境 · 工地直面风雨', en: 'THE TYPHOON PASSES' },
  },
});

// 原片里没有字幕的段落，在原片镜头里补一句（章节卡之外的那一行）。只说这一段在做什么，不说还没发生的事。
// 键是原片的章节号；第 8 章在游戏里只会在"楼都盖完、等待验收"的时候出现。
export const CHAPTER_CAPTIONS = Object.freeze({
  '01': { zh: '施工准备 · 围挡、场平、施工便道', en: 'SITE PREPARATION' },
  '02': { zh: '基坑与基础 · 楼要从地下盖起', en: 'EXCAVATION & FOUNDATIONS' },
  '03': { zh: '主体结构 · 一层一层往上长', en: 'SUPERSTRUCTURE' },
  '05': { zh: '钢网架 · 体育馆的屋顶', en: 'STEEL ROOF TRUSS' },
  '06': { zh: '夜以继日 · 灯亮到天明', en: 'THROUGH THE NIGHT' },
  '08': { zh: '竣工验收 · 等待签字', en: 'COMPLETION' },
});

export const CAMPUS_BOOK_TEXT = Object.freeze({
  title: '校园志',
  button: '校园志',
  buttonTitle: '校园志（G）：这所学校里将来有什么',
  close: '合上',
  built: '已落成 {done} / {total}',
  status: { pending: '未开工', done: '第 {day} 天落成' },
  what: '这是什么',
  forSchool: '以后',
  caption: '落成字幕',
  plan: '总图编号',
  motto: '校训',
  stone: '校石上的字',
  stoneEmpty: '还没有人刻字。竣工以后可以在校石上留一句话。',
});

export const CINE_TEXT = Object.freeze({
  button: '原片镜头',
  buttonTitle: '原片镜头（C）：把时间停住，用原片的镜头和光影看一遍此刻的校园',
  hint: '原片镜头 · 点一下画面或按任意键，回到工地',
  unavailable: '手头这件事忙完，再看原片镜头',
  soundtrack: '/assets/game/video/home.mp4',
});

// 原片镜头的速度：1 = 镜头和配乐都按原片的速度走完这一段（8–12 秒）。黑边高度和原片一致（main.js 的 BAR）。
export const CINE_VIEW = Object.freeze({ rate: 1 });

export const TITLE_TEXT = Object.freeze({ school: SCHOOL.line });

// 开场倒带时的三行字（原来的文字写死在 intro.js 里，挪到这里）
export const INTRO_TEXT = Object.freeze({
  contract: '合同工期 999 天',
  rewind: '回到起点 · {n} 天',
  dayOne: '第 1 天',
  empty: '2023 年 3 月 1 日，这里还什么都没有',
});
