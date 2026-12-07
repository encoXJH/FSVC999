// src/game/data/text.js — 04-STORY §5 教程/闲话/政策评语、§8 离线模板
import { ECHO_CHAPTER } from './echo-trial.js';

export const TUTORIAL = Object.freeze([
  { id: 'G1', trigger: 'E01_end', text: '经理，场地交给你了。对讲机里说“招两个土方队，开始场地准备”，或者到「现场调度」的土方队那一行点两次 ＋。队伍不会马上到，行里会写最早哪天进场。', dispatch: 'earth' },
  { id: 'G2', trigger: 'first_radio', text: '收到。队伍 5 天后进场。时间可以按空格暂停，按 1、2、3 调速度。', highlight: 'speed' },
  { id: 'G3', trigger: 'earth_arrive', text: '挖机到了。你看左边，每个工程包都有进度条，鼠标放到楼上也能看。', highlight: 'packages' },
  { id: 'G4', trigger: 'E02_end', text: '场地清出来了，下一步靠结构队做基础、盖主体。先在「现场调度」给结构队点 ＋ 招人、塔吊点 ＋ 租设备，都要等进场。进场以后点右边「调度」里的待办，或者直接点楼，把队伍指派给它：指派过的满效率，自己找活的只有九成。场调度的「使用说明」里有用工参考。', dispatch: 'structure' },
  { id: 'G5', trigger: 'first_ST', text: '楼开始盖主体了。主体要混凝土：看「调度」面板下面的库存，快用完就点「订一批」，两天后进场；没料这栋楼会停工。塔吊不够时楼名旁会有警示，可以点楼把塔吊指派给它，或到「现场调度」多租。', dispatch: 'crane' },
  { id: 'G6', trigger: 'first_rain', text: '下雨了。大雨天浇筑主体会扣质量：点那栋楼，选「暂停这栋楼」等雨停，或者把浇筑提前到晴天。日常小雨不用管。施工政策里的“雨天”可以改成冒雨施工抢进度，不过质量和安全都会差一点。气放慢；选“冒雨施工”，能抢进度，但更伤安全和质量。没必要赶这一天，就先保稳。', dispatch: 'rain' },
  { id: 'G7', trigger: 'day_30', text: '第一笔进度款到了。甲方每 30 天按完成量付 90%，材料钱是当场就花出去的，账要算细。', highlight: 'cash' },
  { id: 'G8', trigger: 'first_memory_event', text: '你的每个选择，大家都记着。想聊天，就直接喊名字，比如"阿芳，最近伙食怎么样"。', highlight: 'radio' },
  { id: 'G9', trigger: 'day_60', text: '不知道哪儿卡了，就问我："李工，现在最卡的是哪里？"', highlight: null },
  { id: 'G10', trigger: 'first_FA_wait', text: '主体完了，验收要等 15 天。趁这几天，在「现场调度」给装饰队点 ＋，等他们先进场；验收一过，外装就能接上。', dispatch: 'finish' },
]);

// 10-JIEQI §6：托管开着时的教学。排工由李工代管，所以不教招人，改教节气卡和节气册。
export const TUTORIAL_STEWARD = Object.freeze([
  { id: 'S1', trigger: 'E01_end', text: '经理，招人、租塔吊这些排工的事，我先替你盯着，想自己来随时把顶栏的「托管」关掉。你把心思放在天时上：每到一个节气，工地上会有一件事要你拿主意，顺着节气做，活就干得快。', highlight: 'steward' },
  { id: 'S2', trigger: 'first_term', text: '刚才那张是节气卡。答对叫“顺时”，全场工效涨半个月；答错叫“逆时”，会慢一些。答过的节气都收在顶栏的「节气册」里，按 J 也能打开。', highlight: 'term' },
  { id: 'S3', trigger: 'earth_arrive', text: '挖机到了。你看左边，每个工程包都有进度条，鼠标放到楼上也能看。时间可以按空格暂停，按 1、2、3 调速度。', highlight: 'packages' },
  { id: 'S4', trigger: 'first_rain', text: '下雨了。雨天干不干由你定：「现场调度 → 施工政策 → 雨天」，选“停工避雨”会慢一点，选“冒雨施工”能抢进度，但更伤安全和质量。', dispatch: 'rain' },
  { id: 'S5', trigger: 'day_30', text: '第一笔进度款到了。甲方每 30 天按完成量付 90%，材料钱是当场就花出去的，账要算细。', highlight: 'cash' },
  { id: 'S6', trigger: 'first_memory_event', text: '你的每个选择，大家都记着。想聊天，就直接喊名字，比如"阿芳，立夏吃什么"。', highlight: 'radio' },
  { id: 'S7', trigger: 'first_trail', text: '井底那块石头的来历，黄师傅还会接着查。找到的线索都记在「节气册」最下面的寻迹手记里。', highlight: 'term' },
]);

export const STEWARD_TEXT = Object.freeze({
  on: '行，排工交给我。招人、租塔吊、退场我按计划来，动了什么会在对讲里跟你说。',
  off: '好，排工交还给你。要招人、租塔吊，到「现场调度」点 ＋，或者直接在对讲里说。',
  report: '排工：{list}。',
});

export const SITE_GUIDANCE = Object.freeze({
  title: '工地正在等施工队伍',
  pause: '已暂停时间：先让对应工种进场，校园才会真正开始生长。',
  later: '暂不招募',
  resumeHint: '预计第 {day} 天进场。时间仍暂停，点 1× 或按空格继续。',
  arrive: '队伍将在 5 天后进场，施工画面会随实际进度变化。',
  earth: { text: '场地和基坑还空着。先招 2 个土方队，场平、开挖和室外工程才有施工力量。', action: '招 2 个土方队并继续', n: 2 },
  structure: { text: '已有工作面可以施工，但结构队是 0。招募结构队后，基础、主体和网架才会逐步出现。', action: '招 4 个结构队并继续', n: 4 },
  finish: { text: '已有楼宇进入外装阶段，但装饰队是 0。装饰队进场后，立面和室外收尾才会继续变化。', action: '招 4 个装饰队并继续', n: 4 },
});

export const CHATTER = Object.freeze([
  { cond: 'rain_continue', speaker: 'zhou', text: '雨天脚手架滑，大家慢一点！' },
  { cond: 'crane_short', speaker: 'chen', text: '经理，塔吊不够分啊，排队吊料都排到下午了。' },
  { cond: 'crane_idle', speaker: 'chen', text: '有几台塔吊闲着晒太阳呢，租金照样在跑。' },
  { cond: 'morale_low', speaker: 'fang', text: '这两天饭剩得多，大家心里有事。' },
  { cond: 'morale_high', speaker: 'fang', text: '今天食堂的饭一粒都没剩！' },
  { cond: 'cash_negative', speaker: 'li', text: '账上红了。别慌，先保关键线路。' },
  { cond: 'cash_very_negative', speaker: 'li', text: '再透支下去，银行要来人了。' },
  { cond: 'safety_low', speaker: 'zhou', text: '我今天拦了七个没戴安全帽的。七个！' },
  { cond: 'fd_done', speaker: 'li', text: '{pkg} 出正负零了。' },
  { cond: 'st_done', speaker: 'chen', text: '{pkg} 最后一斗混凝土吊上去了！' },
  { cond: 'pkg_done', speaker: 'huang', text: '{pkg} 的活儿，我摸过了，扎实。' },
  { cond: 'night_view', speaker: 'chen', text: '夜里从驾驶室往下看，整个福州都是灯。' },
  { cond: 'heat', speaker: 'fang', text: '绿豆汤在门口，自己舀！' },
  { cond: 'humid', speaker: 'huang', text: '墙在出汗，人也在出汗。' },
  { cond: 'day_365', speaker: 'li', text: '一年了。整整一年。' },
  { cond: 'day_600', speaker: 'zheng', text: '林经理，我来看看。……不错，有学校的样子了。' },
  { cond: 'spring_back', speaker: 'fang', text: '新年好！我带了家里的线面，大家尝尝！' },
  { cond: 'quality_high', speaker: 'li', text: '这几栋，拿去评奖都不怕。' },
  { cond: 'chen_sunny', speaker: 'chen', text: '今天能见度好，我在上面看见鼓山了。' },
  { cond: 'excellent_30d', speaker: 'huang', text: '创优好，慢工出细活。' },
]);

export const POLICY_COMMENTS = Object.freeze({
  'shift.overtime': { speaker: 'li', text: '连轴转可以，但人不是机器。' },
  'shift.night': { speaker: 'zhou', text: '夜里视线差，我会加派两个人巡查。' },
  'shift.normal': { speaker: 'fang', text: '好，大家能睡个整觉了。' },
  'safety.basic': { speaker: 'zhou', text: '……这个钱，不该省。' },
  'safety.high': { speaker: 'zhou', text: '谢谢经理！安全帽我全换新的。' },
  'quality.excellent': { speaker: 'huang', text: '好！慢工出细活。' },
  'quality.pass': { speaker: 'li', text: '达标就是底线，底线不能破。' },
  'rain.continue': { speaker: 'zhou', text: '冒雨干，我要求所有人加防滑鞋套。' },
  'rain.stop': { speaker: 'li', text: '雨天歇一歇，质量有保证。' },
  'meals.extra': { speaker: 'fang', text: '加餐！今晚红烧肉！' },
  'meals.normal': { speaker: 'fang', text: '哎，好吧，我想办法把素菜做香一点。' },
  'wages.delay': { speaker: 'fang', text: '经理……这可是他们的命钱啊。' },
  'wages.ontime': { speaker: 'fang', text: '这才对嘛。' },
});

export const REPLY_ROUTE = Object.freeze({
  hire: 'li', dismiss: 'li',
  rent_crane: 'chen', return_crane: 'chen',
  set_priority: 'li', lock: 'li', unlock: 'li',
  'set_policy.shift': 'li', 'set_policy.quality': 'li',
  'set_policy.safety': 'zhou', 'set_policy.rain': 'zhou',
  'set_policy.meals': 'fang', 'set_policy.wages': 'fang',
  'emergency.typhoon_prep': 'chen', 'emergency.heat_break': 'fang',
  'emergency.pump': 'li', 'emergency.winter_cure': 'li', 'emergency.dehumid': 'huang',
  ask_advice: 'li', camera: 'li', unknown: 'li',
});

export const REPLY_TEMPLATES = Object.freeze({
  hire_ok: ['收到，{n} 个{trade}队，第 {arrive} 天进场。', '好，{trade}队 {n} 个，我去联系。'],
  hire_truncated: ['市场上{trade}队最多 {max} 个，这回只招到 {n} 个。'],
  hire_fail: ['经理，{trade}队已经招满了，市场上没人了。'],
  dismiss: ['{n} 个{trade}队退场，退场费 {fee} 万。', '好，让他们结账走人。'],
  rent_crane: ['收到收到！{n} 台塔吊，第 {arrive} 天立起来！'],
  return_crane: ['拆 {n} 台……收到。我心疼啊。'],
  set_priority_high: ['{pkg} 提到优先，人和塔吊先紧着它。'],
  set_priority_low: ['{pkg} 先放一放。', '{pkg} 停了，人我调去别处。'],
  lock: ['{n} 个{trade}队专门盯 {pkg}，明白。'],
  camera: ['带你去看{pkg}。'],
  validate_fail: ['经理，这个办不了：{reason}。'],
  unknown: ['经理，信号不好，没听清。你可以试试："招两个结构队"、"食堂优先"、"台风要来了，全部降臂"。'],
});

export const TALK_TEMPLATES = Object.freeze({
  memory_positive: '{mem}，我记着呢。',
  memory_negative: '{mem}……我没忘。',
  li: {
    close: ['经理，你现在看图纸比我还快了。', '有你在，我能安心退休。'],
    normal: ['嗯。有事说事。', '进度表我每天看。'],
    cold: ['……按规范来就行。', '你定吧。'],
    personal: ['我在想，退休以后能不能来这儿听节课。'],
  },
  chen: {
    close: ['经理！今天风小，上面看得老远了！', '有你这句话，我在上面踏实。'],
    normal: ['收到收到，有啥吩咐？', '塔吊都好着呢。'],
    cold: ['收到。', '……还有事吗？'],
    personal: ['小雨昨天又打电话了，说想学编程，我也不懂。'],
  },
  fang: {
    close: ['经理，你又瘦了，来一碗！', '大家都说你是好经理。'],
    normal: ['吃了没？', '今天有鱼丸汤。'],
    cold: ['饭在锅里，自己盛。', '……忙着呢。'],
    personal: ['我那个小本子上，也有你的生日哦。'],
  },
  huang: {
    close: ['后生，你过来看，这个角收得多漂亮。', '手艺人就服你这样的。'],
    normal: ['慢工出细活。', '模板支好了。'],
    cold: ['嗯。', '活我会干好的，你放心。'],
    personal: ['以前这里是田，我外婆家就在那边。'],
  },
  zhou: {
    close: ['林经理，今天又是一个勾！', '谢谢你一直支持我。'],
    normal: ['安全帽戴好，这不是商量。', '今天巡查完了，三处整改。'],
    cold: ['……我会写进日志的。', '你说了算。'],
    personal: ['我有个本子，平安的晚上就画一个勾。'],
  },
  zheng: {
    close: ['林经理，有你在，我晚上睡得着。', '孩子们会喜欢这里的。'],
    normal: ['九月份，孩子们可不等人。', '进度我每周都看。'],
    cold: ['合同里写得很清楚。', '我需要一个解释。'],
    personal: ['我以前教数学。现在每天算的是工期。'],
  },
});

export const ADVISOR_RULES = Object.freeze([
  { id: 1, desc: '离开学还有 {d} 天，宿舍和食堂才完成 {p}%', advice: '把宿舍和食堂提到优先' },
  { id: 2, desc: '账上只剩 {cash} 万', advice: '撤掉闲着的队伍，把加班停一停' },
  { id: 3, desc: '{pkg} 缺 {k} 台塔吊', advice: '再租 {k} 台，或者把塔吊先让给 {critical}' },
  { id: 4, desc: '{pkg} 还能再上 {k} 个{trade}队', advice: '再招 {k} 个{trade}队' },
  { id: 5, desc: '{pkg} 约 {d} 天后进外装，装饰队还是 0', advice: '提前招装饰队' },
  { id: 6, desc: '{trade}队有 {k} 个闲着', advice: '撤掉 {k} 个，或开新的工作面' },
  { id: 7, desc: '{k} 台塔吊在空转', advice: '退掉 {k} 台' },
  { id: 8, desc: '士气只有 {m}', advice: '加餐，或者恢复正常作息' },
  { id: 9, desc: '安全只有 {s}', advice: '安全投入调到"加强"' },
  { id: 10, desc: '比计划落后 {d} 天', advice: '盯住关键线路：{critical}' },
  { id: 11, desc: '一切正常', advice: '保持节奏。慢就是快。' },
]);

export const ADVISOR_FORMAT = '经理，现在最要紧的是：{issues}。建议：{advice}。';
export const ADVISOR_CREW = Object.freeze({
  onWay: '{pkg}还在等{trade}，最早第 {day} 天进场',
  wait: '让时间推进，等队伍到场再开工',
  missing: '{pkg}有工作面，但还没有{trade}',
  hire: '招 {n} 个{trade}',
});

export const START_TEXT = Object.freeze({
  standard: '开始建设',
  tagline: '跟着二十四节气，把一片空地建成校园',
  confirmReplace: '开始新局？新局保存时会覆盖目前的存档。',
  loading: '正在准备工地…',
  chapterUnavailable: '这个试玩章节不存在或没有完整安装。',
  startupFailed: '工地没能打开',
  startupHint: '请从主页重试。正式存档没有被替换。',
  startupHome: '返回主页',
});

export const VIEWER_TEXT = Object.freeze({
  title: '游览操作',
  move: '移动（非俯视时）',
  top: '切换俯视',
  reset: '重置视角',
  weather: '天气',
  weatherHint: '只影响游览，不改变施工天气。',
  soundOn: '环境音：开',
  soundOff: '环境音：关',
});

export const DISPATCH_TEXT = Object.freeze({
  title: '现场调度',
  help: '使用说明',
  locate: '定位到调度',
  reminderTitle: '调度提醒',
  dismissReminder: '暂不提醒',
  reminderMessage: '{phase}：{trade}建议补到 {target} {unit}，还差 {missing} {unit}。',
  reminderPhases: {
    'earth-start': '开工', 'structure-start': '场平完成', 'crane-start': '进入主体',
    'structure-200': '第 200 天扩编', 'structure-330': '第 330 天扩编', 'finish-330': '外装准备',
  },
  craneUnit: '台', crewUnit: '个',
  indicators: '现场指标',
  metricLabels: { quality: '质量', safety: '安全', morale: '士气', trust: '信任' },
  resources: '队伍与塔吊',
  resourceLegend: '＋ 招人／租塔吊　− 减员／退租',
  resourceHelp: '数字是当前在场数量。＋ 招募队伍或租塔吊；− 撤减在场队伍或退租。在途数量和最早进场日另列，余下批次可能晚到。',
  allocationHelp: '招租会产生费用；进场后按天计费。队伍和塔吊按工程阶段和工程包优先级自动分配。',
  incoming: '+{n} 在途 · 最早第 {day} 天',
  stationed: '{name}在场数量',
  less: '减少{name}', more: '招募{name}', returnCrane: '退租塔吊', rentCrane: '租用塔吊',
  policies: '施工政策',
  policyLegend: '全场生效 · 按天结算',
  policyHelp: '下拉选择适用于全场，从下一次每日结算起体现。',
  planTitle: '竣工用工参考',
  planSteps: [
    '开工后把土方队招到 4 个；场地准备完工后，结构队先招到 6 个。',
    '有楼进入主体时把塔吊租到 10 台；第 200 天左右把结构队补到 8 个，第 330 天左右补到 10 个、装饰队招到 8 个。',
    '作息、安全、质量等可先用默认设置。所有楼都不再需要基础、主体或网架施工后，再撤结构队、退塔吊。',
    '总进度 100% 还要通过「竣工验收」。如果正在自查或整改，恢复时间等待验收。第 999 天是合同期限，逾期仍能竣工，第 1199 天截止。',
  ],
  policyNotes: {
    shift: '加班或夜间连续可提速，但增加开支，并压低士气、安全和质量。',
    safety: '提高投入可改善安全，但每日费用更高。',
    quality: '创优提高质量，也会增加费用、放慢施工。',
    rain: '避雨按天气降效；冒雨可抢进度，但会损害安全和质量。',
    meals: '加餐有助于提升士气，但会增加每日开支。',
    wages: '暂缓发放可缓解现金压力，但会积欠工资、降低士气。',
  },
});

export const COMPLETION_STATUS_TEXT = Object.freeze({
  pending: '待竣工验收',
  waiting: '验收中 · 剩 {days} 天',
  settling: '验收结算中',
});

export const COMPACT_PANEL_TEXT = Object.freeze({ packages: '工程包', metrics: DISPATCH_TEXT.title, label: '工地管理面板' });

export const STONE_CANDIDATES = Object.freeze({
  typhoon_x2: ['风雨同舟九百天', '台风过后城堡还在'],
  zero_accident: ['平安收工九百夜', '零事故'],
  xiaoyu_enrolled: ['吊钩稳了再放', '愿你在此长大'],
  well: ['古井仍在', '此地曾是田野'],
  apprentice: ['手艺有人接'],
  S: ['开学快乐', '孩子们欢迎回家'],
  fail: ['未完待续'],
  general: ['楼记得', '一层一层托起来', '致所有建设者', '九百九十九个清晨', '慢就是快', '吃饱了才有力气', '给五十年后的你们', '我们来过', '一砖一瓦皆有人', '请替我们好好读书'],
});

export const ERROR_TEXT = Object.freeze({
  title: '出了点小问题',
  description: '本局进度已尝试自动保存。点击继续游戏，可以从当前画面接着玩。',
  button: '继续游戏',
});

export const VOICE_SETTINGS_TEXT = Object.freeze({ level: '角色语音', enabled: '自动朗读角色回话及事件' });

export const JUDGE_ENTRY_TEXT = Object.freeze({
  kicker: '评委章节 · 约 8 分钟',
  name: '开工到正负零',
  note: '从空地开始带 210 天：亲手派工、备料、防台、巡检。结束时按进度、安全、花费评星，本机记前 5 名。',
  action: '开始评委章节',
});

export const CHAPTER_PICKER_TEXT = Object.freeze({
  title: '章节试玩',
  close: '关闭章节试玩',
  intro: '选一个施工节点，直接进入并做出你的选择，不必从头重玩。',
  saveNote: '试玩使用独立进度，不会写入正式存档。',
  day: '第 {day} 天',
});

export const DEMO_CHAPTERS = Object.freeze([
  ECHO_CHAPTER,
  { id: 'opening', name: '工地起步', day: 1, description: '从一片空地开始，给工地安排第一批施工队。' },
  { id: 'typhoon', name: '台风将至', day: 148, description: '台风预警响起。决定是否停工、给塔吊降臂。' },
  { id: 'gaokao', name: '高考请假', day: 451, description: '老陈想请假陪女儿高考。工期正紧，你怎么安排？' },
  { id: 'truss', name: '体育馆网架', day: 357, description: '体育馆主体完工，屋顶要吊钢网架。亲手开吊车，把 6 段网架吊到落点上。' },
  { id: 'semester', name: '开学交付', day: 917, description: '学生就要进校，看看宿舍和食堂能否如期交付。' },
  { id: 'finale', name: '竣工验收', day: 921, description: '选择迎检方式，看校园交付后的结局。' },
]);

export const FILM_TEXT = Object.freeze({
  watch: '观看原片',
  back: '← 返回主页',
  loading: '正在缓冲原片…',
  play: '播放原声',
  playPrompt: '点一下继续播放。',
  unavailable: '视频暂时无法播放。',
  liveFallback: '改用实时影片',
  soundOn: '开启原声',
  soundOff: '静音',
});

export const BANNED = Object.freeze(['傻逼', '草泥马', '妈的', '他妈的']);