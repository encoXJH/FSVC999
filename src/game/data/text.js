// src/game/data/text.js — 04-STORY §5 教程/闲话/政策评语、§8 离线模板
import { ECHO_CHAPTER } from './echo-trial.js';

export const TUTORIAL = Object.freeze([
  { id: 'G1', trigger: 'E01_end', text: '场平建议用 4 个土方队。点上方金色按钮，或对讲说“招四个土方队”。5 天后进场。', dispatch: 'earth' },
  { id: 'G2', trigger: 'first_radio', text: '时间可以按空格暂停，按 1、2、3 调速度：1× 每秒过一天，4× 最快。', highlight: 'speed' },
  { id: 'G3', trigger: 'earth_arrive', text: '挖机到了。点「工程包」看场平进度，点「现场调度」安排下一批工人。', highlight: 'packages' },
  { id: 'G4', trigger: 'E02_end', text: '场地清出来了，下一步靠结构队做基础、盖主体。先在「现场调度」给结构队点 ＋ 招人、塔吊点 ＋ 租设备，都要等进场。进场以后直接点楼，把队伍指派给它：指派过的满效率，自己找活的只有九成；不指派也会自己找活干。现场调度的「使用说明」里有用工参考。', dispatch: 'structure' },
  { id: 'G5', trigger: 'first_ST', text: '开始盖主体了，混凝土会自动补货。塔吊不够时楼名旁会有警示，可以点楼把塔吊指派给它，或到「现场调度」多租。', dispatch: 'crane' },
  { id: 'G6', trigger: 'first_rain', text: '下雨了。大雨天浇筑主体会扣质量：点那栋楼，选「暂停这栋楼」等雨停，或者把浇筑提前到晴天。日常小雨不用管。施工政策里的“雨天”可以改成冒雨施工抢进度，不过质量和安全都会差一点。没必要赶这一天，就先保稳。', dispatch: 'rain' },
  { id: 'G7', trigger: 'day_30', text: '第一笔进度款到了。甲方每 30 天按完成量付 90%，材料钱是当场就花出去的，账要算细。', highlight: 'cash' },
  { id: 'G8', trigger: 'first_memory_event', text: '你的每个选择，大家都记着。想聊天，就直接喊名字，比如"阿芳，最近伙食怎么样"。', highlight: 'radio' },
  { id: 'G9', trigger: 'day_60', text: '不知道哪儿卡了，就问我："李工，现在最卡的是哪里？"', highlight: null },
  { id: 'G10', trigger: 'first_FA_wait', text: '主体完了，验收要等 15 天。趁这几天，在「现场调度」给装饰队点 ＋，等他们先进场；验收一过，外装就能接上。', dispatch: 'finish' },
]);

// 10-JIEQI §6：托管开着时的教学。排工由李工代管，所以不教招人，改教节气卡和节气册。
export const TUTORIAL_STEWARD = Object.freeze([
  { id: 'S1', trigger: 'E01_end', text: '经理，招人、租塔吊这些排工的事，我先替你盯着，想自己来随时把顶栏的「托管」关掉。你把心思放在天时上：每到一个节气，工地上会有一件事要你拿主意，顺着节气做，活就干得快。', highlight: 'steward' },
  { id: 'S2', trigger: 'first_term', text: '刚才那张是节气卡。答对叫“顺时”，全场工效涨半个月；答错叫“逆时”，会慢一些。答过的节气都收在顶栏的「节气册」里，按 J 也能打开。', highlight: 'term' },
  { id: 'S3', trigger: 'earth_arrive', text: '挖机到了。你看左边，每个工程包都有进度条，鼠标放到楼上也能看。时间可以按空格暂停，按 1、2、3 调速度：1× 每秒过一天，4× 最快。', highlight: 'packages' },
  { id: 'S4', trigger: 'first_rain', text: '下雨了。雨天施工节奏由你定：「现场调度 → 施工政策 → 雨天」，选“雨天减速”会慢一点，选“冒雨施工”能抢进度，但更伤安全和质量。', dispatch: 'rain' },
  { id: 'S5', trigger: 'day_30', text: '第一笔进度款到了。甲方每 30 天按完成量付 90%，材料钱是当场就花出去的，账要算细。', highlight: 'cash' },
  { id: 'S6', trigger: 'first_memory_event', text: '你的每个选择，大家都记着。想聊天，就直接喊名字，比如"阿芳，立夏吃什么"。', highlight: 'radio' },
  { id: 'S7', trigger: 'first_trail', text: '井底那块石头的来历，黄师傅还会接着查。找到的线索都记在「节气册」最下面的寻迹手记里。', highlight: 'term' },
]);

export const STEWARD_TEXT = Object.freeze({
  on: '行，排工交给我。招人、租塔吊、退场我按计划来，动了什么会在对讲里跟你说。',
  off: '好，排工交还给你。要招人、租塔吊，到「现场调度」点 ＋，或者直接在对讲里说。',
  report: '排工：{list}。',
});

// 工友口述解锁（好感跨过 20 / 50 / 80 各解锁一段）。规则在 src/game/npc.js。
// {name} 工友的称呼，{no} 第几段（①②③），{n} 这一帧一共解锁了几段（多个工友同时解锁时合并成一条提示）。
export const ORAL_UNLOCK_TEXT = Object.freeze({
  one: '{name}的口述 {no} 已解锁',
  merged: '{n} 段新口述已解锁',
  marks: Object.freeze(['①', '②', '③']),
});

export const SITE_GUIDANCE = Object.freeze({
  title: '工地正在等施工队伍',
  pause: '已暂停时间：先让对应工种进场，校园才会真正开始生长。',
  later: '暂不招募',
  resumeHint: '预计第 {day} 天进场。时间仍暂停，点 1× 或按空格继续。',
  arrive: '队伍将在 5 天后进场，施工画面会随实际进度变化。',
  earth: { text: '场地和基坑还空着。先招 4 个土方队，场平、开挖和室外工程才有施工力量。', action: '招 4 个土方队并继续', n: 4 },
  structure: { text: '已有工作面可以施工，但结构队是 0。招募结构队后，基础、主体和网架才会逐步出现。', action: '招 4 个结构队并继续', n: 4 },
  finish: { text: '已有楼宇进入外装阶段，但装饰队是 0。装饰队进场后，立面和室外收尾才会继续变化。', action: '招 4 个装饰队并继续', n: 4 },
});

// 工友闲话：只在工地上真发生了事的时候说一句，说的是此刻的事（带楼名和数字）。
// 纯天气、纯心情的句子（高温、回南天、晴天、士气高、创优、夜景……）已经删掉：它们和这一局没有关系，
// 同一句每年重复，只会把对讲栏变成噪音。资金有专门的播报（data/finance-text.js），楼完工有落成台词
// （data/campus.js），这里不再重复。"出正负零"也删了：13 栋楼各说一句太碎，里程碑 M1 自己有字幕。
// 频率规则在 data/config.js 的 CHATTER_RULES，数字的口径在 site-status.js。不用随机数，轮着说。
// key：两句话是同一件事的两种说法时用同一个 key（只说其中一句）。
// moment：今天发生、过了今天就没了的事（封顶、周年、节后上工），不受 12 天间隔限制，隔 momentGapDays 天就能再说。
// cooldown：这一句隔多少天才能再说（不写：状态话用 cooldownDays，今天发生的事用 momentGapDays）。
export const CHATTER = Object.freeze([
  { cond: 'rain_continue', speaker: 'zhou', text: '雨天脚手架滑，大家慢一点！' },
  { cond: 'crane_short', speaker: 'chen', text: '经理，{pkg}那边塔吊不够，还缺 {n} 台。排队吊料都排到下午了。' },
  { cond: 'crane_idle', cooldown: 240, speaker: 'chen', text: '有 {n} 台塔吊还没派上活，租金照样在跑。' },   // 提醒省钱的句子少说
  { cond: 'morale_low', speaker: 'fang', text: '士气只剩 {morale} 了。这两天饭剩得多，大家心里有事。' },
  { cond: 'safety_low', speaker: 'zhou', text: '安全只剩 {safety} 了。开工前得再查一遍防护。' },
  { cond: 'quality_high', speaker: 'li', text: '这几栋，拿去评奖都不怕。' },
  { cond: 'st_done', moment: true, speaker: 'chen', text: '{pkg} 主体工程完成了！这是第 {topped} 栋封顶的楼。' },
  { cond: 'day_365', key: 'day_365', moment: true, speaker: 'li', text: '一年了。{topped} 栋楼封了顶，还有 {left} 栋没封顶。' },
  { cond: 'day_365_all', key: 'day_365', moment: true, speaker: 'li', text: '一年了。{topped} 栋楼全部封了顶。' },
  // 第 600 天前后有 11 天窗口，两种说法可能先后都成立：每年只说其中一句
  { cond: 'day_600_ok', key: 'day_600', moment: true, cooldown: 365, speaker: 'zheng', text: '林经理，我来看看。……总进度 {pct}%了，有学校的样子了。' },
  { cond: 'day_600_slow', key: 'day_600', moment: true, cooldown: 365, speaker: 'zheng', text: '林经理，我来看看。……总进度 {pct}%，比计划慢了些。' },
  { cond: 'spring_back', moment: true, speaker: 'fang', text: '新年好！我带了家里的线面，大家尝尝！' },
]);

export const POLICY_COMMENTS = Object.freeze({
  'shift.overtime': { speaker: 'li', text: '连轴转可以，但人不是机器。' },
  'shift.night': { speaker: 'zhou', text: '夜里视线差，我会加派两个人巡查。' },
  'shift.normal': { speaker: 'fang', text: '好，大家能睡个整觉了。' },
  'safety.basic': { speaker: 'zhou', text: '……这个钱，不该省。' },
  'safety.standard': { speaker: 'zhou', text: '恢复标准投入。我照常巡查。' },
  'safety.high': { speaker: 'zhou', text: '谢谢经理！安全帽我全换新的。' },
  'quality.excellent': { speaker: 'huang', text: '好！慢工出细活。' },
  'quality.pass': { speaker: 'li', text: '达标就是底线，底线不能破。' },
  'rain.continue': { speaker: 'zhou', text: '冒雨干，我要求所有人加防滑鞋套。' },
  'rain.stop': { speaker: 'li', text: '下雨就放慢进度，台风天全场停工。' },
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

// 速度档位在顶栏和对讲里的名字（数值在 data/config.js 的 SPEEDS：1× 每秒 1 天，2× 每秒 2 天，4× 每秒 4 天）
export const SPEED_LABELS = Object.freeze({ 0: '暂停', 1: '1×', 2: '2×', 3: '4×' });

// 指令回话（04-STORY §8.1）：由负责这一块的工友用自己的话说，句子里带具体的数字。
// 原来的实现让角色复述系统摘要（"已招募土方队 ×2"），这组模板一直没有被用上。
// {trade} 是工种名（"土方队""塔吊"），本身已经带量词，不再加"队"。
export const REPLY_TEMPLATES = Object.freeze({
  hire_ok: ['收到，{n} 个{trade}，第 {arrive} 天进场。', '好，{trade} {n} 个，我去联系。'],
  hire_truncated: ['市场上{trade}最多 {max} 个，这回只招到 {n} 个，第 {arrive} 天进场。'],
  hire_limited: ['银行收紧了，这回只招到 {n} 个{trade}，第 {arrive} 天进场。'],
  dismiss: ['{n} 个{trade}退场，退场费 {fee} 万。', '好，让他们结账走人。'],
  rent_crane: ['收到！{n} 台塔吊第 {arrive} 天进场，按施工进度安装。'],
  rent_crane_truncated: ['塔吊最多 {max} 台，这回只租到 {n} 台，第 {arrive} 天进场。'],
  return_crane: ['拆 {n} 台……收到。我心疼啊。'],
  set_priority_high: ['{pkg} 提到优先，人和塔吊先紧着它。'],
  set_priority_low: ['{pkg} 先放一放。'],
  set_priority_paused: ['{pkg} 停了，人我调去别处。'],
  set_priority_normal: ['{pkg} 恢复正常。'],
  lock: ['{n} 个{trade}专门盯 {pkg}，明白。'],
  lock_empty: ['场上还没有{trade}，先招人。'],
  unlock: ['{pkg} 的锁定解除了。'],
  assign_crane: ['{n} 台塔吊优先吊 {pkg}，收到。'],
  assign_crane_none: ['{pkg} 不再优先用塔吊，收到。'],
  assign_crane_empty: ['工地上还没有塔吊，先租几台。'],
  order_concrete: ['混凝土订好了，第 {day} 天进场。'],
  keep: ['{trade}保持 {n} {unit}，不用动。'],
  emergency: Object.freeze({
    typhoon_prep: ['收到，停工两天，安排防台加固！'],
    heat_break: ['凉茶我来熬！'],
    pump: ['抽水泵马上到。'],
    dehumid: ['等墙干了再刷。'],
    winter_cure: ['草帘、棉被都铺上。'],
  }),
  camera: ['带你去看{pkg}。'],
  speed: ['时间：{label}。'],
  no_event: ['经理，现在没有待处理的事件。'],
  validate_fail: ['经理，这个办不了：{reason}。'],
  recorded: ['已记录你的选择。'],
  too_many: ['……都安排了。'],
  unknown: ['经理，信号不好，没听清。你可以试试："招两个结构队"、"食堂优先"、"台风要来了，全部降臂"。'],
});

// 聊天（04-STORY §8.2）：喊工友的名字，他只说和这一局有关的事。
// 顺序：还没说过的要紧记忆 → 眼下工地上的事（带数字）→ 故事走到哪一步了。
// when 的判定在 ai/talk.js；数字的口径在 site-status.js。
// 和工友聊天时好感每次涨多少（同一个人每天只涨一次，涨到 TALK_AFF_CAP 为止）。
// 只靠聊天最多涨到 50：好感到 60 会触发一整套加成（事故概率 ×0.85、质量 +3、进度款 +5%），
// 那要让玩家在事件里做对选择才能拿到。
export const TALK_AFFINITY = 1;
export const TALK_AFF_CAP = 50;

export const TALK_TEMPLATES = Object.freeze({
  paused: '现在全场停工，等复工后再安排作业。',
  repair: '有一台塔吊正在检修，暂时不吊料。',
  stormEmpty: '现场没有塔吊，这回防台主要盯工棚和人员撤离。',
  stormStopped: '工地上这 {n} 台塔吊都停了，等防台结束再安排吊装。',
  stormPartial: '有 {n} 台塔吊已做防台处理，暂时不参与吊装。',
  memory_positive: '{mem}，我记着呢。',
  memory_negative: '{mem}……我没忘。',
  memory_neutral: '{mem}。这事我记着。',
});

// 每个工友按顺序能说的话：取第一条说得上的。always 是兜底。
// once：故事走到这一步才有的那句话，只说一次，说完就回到工地上的事。
// 眼下的事（缺塔吊、欠薪、落后、全部完工……）不带 once：每次问都报此刻的数。
export const TALK_LINES = Object.freeze({
  li: [
    { when: 'cash_negative', text: '账上透支 {cash} 万了。进度款每 30 天一结，材料钱是天天往外走的。' },
    { when: 'behind', text: '比计划落后 {behind} 天。关键线路在{pkg}，人和塔吊先紧着它。' },
    { when: 'all_done', text: '楼都盖完了，就等验收。' },
    { when: 'M2', once: true, text: '主体都封顶了。我在想，退休以后能不能来这儿听节课。' },
    { when: 'site_open', text: '场地还没交出去。场平做完，楼才能开工。' },
    { when: 'always', text: '总进度 {pct}%。{topped} 栋楼封了顶，眼下最要紧的是{pkg}。' },
  ],
  chen: [
    { when: 'no_cranes', text: '主体都等着塔吊呢，工地上一台也没有。' },
    { when: 'crane_short', text: '{cranePkg}那边还缺 {lack} 台塔吊。吊料排到下午，我在上面干着急。' },
    { when: 'crane_idle', text: '{idle} 台塔吊没活干，租金照样跑。要不退掉几台？' },
    { when: 'xiaoyu', once: true, text: '小雨报的就是咱们这所学校，软件技术专业。' },
    { when: 'E16', once: true, text: '小雨昨天又打电话了，说想学编程，我也不懂。' },
    { when: 'all_done', text: '楼都完工了。想想当时，是一钩一钩吊上去的。' },
    { when: 'cranes', text: '现在有 {cranes} 台塔吊在场，已经有 {topped} 栋楼封顶了。' },
    { when: 'always', text: '工地上还没有塔吊。' },
  ],
  fang: [
    { when: 'wages_owed', text: '工钱还欠着 {owed} 万。经理，工资是他们的命。' },
    { when: 'morale_low', text: '士气只剩 {morale} 了。饭剩得多，大家心里有事。经理，想想辙。' },
    { when: 'canteen_done', once: true, text: '听说新食堂开业要招窗口。我想去试试，做学生的饭。' },
    { when: 'no_crews', text: '还没队伍进场，灶上就我一个人。' },
    { when: 'all_done', text: '楼都盖完了。最后一顿散伙饭，我来做。' },
    { when: 'always', text: '吃了没？场上 {crews} 支队伍，士气 {morale}。锅边糊在灶上，自己盛。' },
  ],
  huang: [
    { when: 'humid_facade', text: '回南天，墙在出汗。{facade} 栋楼在做外装，刷上去也要起皮。' },
    { when: 'apprentice', once: true, text: '小陆今天自己支了一面墙。' },
    { when: 'well_protected', once: true, text: '那口井留在原地，我外婆要是知道，会高兴的。' },
    { when: 'well_moved', once: true, text: '井挪到了河边，编号我都记着。' },
    { when: 'well_buried', once: true, text: '那口井回填了。现在很少有人知道了。' },
    { when: 'facade', text: '{facade} 栋楼在做外装。慢工出细活，急不得。' },
    { when: 'all_done', text: '活儿都干完了。这片地上以后是大学。' },
    { when: 'none_topped', text: '还没楼封顶。模板支好了，碗正了饭才不歪。' },
    { when: 'always', text: '{topped} 栋楼封了顶。模板支好了，碗正了饭才不歪。' },
  ],
  zhou: [
    { when: 'safety_low', text: '安全只剩 {safety} 了。今天我又拦下几个没戴安全帽的，你也得说说他们。' },
    { when: 'accidents', text: '开工到现在出了 {accidents} 次事故。我不想再添一次。' },
    { when: 'always', text: '到今天 {day} 天，零事故。今晚我又能画一个勾。' },
  ],
  zheng: [
    { when: 'school_soon', text: '离开学还有 {days} 天，宿舍和食堂才完成 {school}%。孩子们可不等人。' },
    { when: 'behind', text: '进度表我每周都看。落后 {behind} 天，接下来的工期怎么排？' },
    { when: 'semester', once: true, text: '孩子们住进去了。我以前教数学，现在每天算的是工期。' },
    { when: 'all_done', text: '楼都盖完了，就等验收。' },
    { when: 'not_started', text: '开工了。合同工期 999 天，九月份孩子们可不等人。' },
    { when: 'always', text: '总进度 {pct}%，{topped} 栋楼封了顶。慢慢来，我要的是能用五十年的学校。' },
  ],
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
  // 提醒只报工地上此刻的实际数字：还缺多少、工作面多少、已有多少、在途多少
  reminderMessage: '{phase}：{trade}还缺 {missing} {unit}（{detail}）。',
  reminderDetail: '{facesLabel} {faces} {unit}，已有 {have} {unit}',
  reminderDetailPending: '{facesLabel} {faces} {unit}，已有 {have} {unit}，在途 {pending} {unit}',
  reminderFaces: { crew: '工作面', crane: '需求' },
  reminderPhases: {
    'earth-start': '开工', 'earth-work': '土方施工', 'structure-start': '基础施工', 'structure-st': '主体施工',
    'crane-start': '主体施工', 'finish-330': '外装施工',
  },
  craneUnit: '台', crewUnit: '个',
  indicators: '现场指标',
  metricLabels: { quality: '质量', safety: '安全', morale: '士气', trust: '信任' },
  resources: '队伍与塔吊',
  resourceLegend: '＋ 招人／租塔吊　− 减员／退租',
  concreteAuto: '混凝土自动补货',
  concreteStock: '库存 {n}',
  concreteTransit: '在途 {n}',
  resourceHelp: '混凝土按浇筑用量自动补货，材料费按实际用量结算。队伍和塔吊的数字是当前在场数量。＋ 招募队伍或租塔吊；− 撤减在场队伍或退租。在途数量和最早进场日另列，余下批次可能晚到。',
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
    rain: '雨天按天气减速。冒雨能抢进度，但会影响质量与安全。台风天全场停工。',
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
  kicker: '限时挑战 · 约 8 分钟',
  name: '开工到正负零',
  note: '从空地开始带 210 天：亲手派工、备料、防台、巡检。结束时按进度、安全、收支、节气评星，本机记前 5 名。',
  action: '开始限时挑战',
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
  { id: 'excavator', name: '挖掘机装车', day: 111, description: '亲手回转、下挖、卸土，装满两辆自卸车。' },
  { id: 'crane', name: '塔吊运梁', day: 186, description: '升钩越过楼顶，控制摆幅，把五根钢梁放稳。' },
  { id: 'typhoon', name: '台风将至', day: 148, description: '台风预警响起。按现场清单加固设施、组织撤人。' },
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

// 对讲栏（ui/radio.js）：默认收起成底部的一个小按钮，新消息在按钮上方短暂浮现；点开才显示全部记录和输入框
export const RADIO_TEXT = Object.freeze({
  open: '对讲',
  openTitle: '打开对讲机（Enter）',
  fold: '收起',
  foldTitle: '收起对讲机（Esc）',
});
