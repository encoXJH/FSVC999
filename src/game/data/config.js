// src/game/data/config.js — 03-DATA §1、§4、§6–§10、§13 的常量与公式参数
// 全部原样搬运，注释注明来源章节

// §1 全局常量
export const START_DATE = '2023-03-01';
export const DEADLINE = 999;
export const SEMESTER_DAY = 916;
export const HARD_CAP = 1199;
export const SPEEDS = Object.freeze({ 1: 2, 2: 4, 3: 8 });
export const INIT = Object.freeze({ morale: 70, safety: 70, trust: 60, ownFunds: 3000 });

// §1 关键日期
export const KEY_DAYS = Object.freeze({
  typhoon1: 150,    // 杜苏芮登陆
  spring1: 347,     // 春节
  gaokao: 465,      // 高考
  typhoon2: 513,    // 格美登陆
  spring2: 701,     // 春节
  semester: 916,    // 开学
  deadline: 999,
});

// §4 生产效率公式参数
export const WORK_SCALE = 1.193;         // T16 第 7 轮：整体施工耗时系数
export const MORALE_BASE = 0.8;          // M = 0.8 + 0.45 * morale/100
export const MORALE_RANGE = 0.45;
export const SHIFT_MULT = Object.freeze({ normal: 1.0, overtime: 1.01, night: { structure: 1.05, finish: 1.05, earth: 1.01 } });
export const EXCELLENT_MULT = 0.92;      // 创优效率
export const CRANE_BASE = 0.3;           // 塔吊不足时效率下限
export const CRANE_RANGE = 0.7;          // C = 0.3 + 0.7 * min(1, got/need)
export const CHEN_BONUS = 1.1;           // 老陈好感 ≥60
export const CHEN_PENALTY = 0.8;         // 老陈好感 ≤−30
// T24 工地调度：玩家亲自指派的队伍和塔吊满效率；没人指派、自己找活的只有这个比例。
// 游戏不会因为玩家没指挥而停工，只是主动指挥的人快很多。
export const DISPATCH_IDLE = 0.9;        // 未指派队伍的工作效率
export const DISPATCH_IDLE_CRANE = 0.9;  // 未指派塔吊的效率（乘在塔吊系数上）
// T24 混凝土：主体（ST）和网架（TR）施工要消耗混凝土，没库存就停工。
// 下单不扣钱：钱仍按原来的材料费在施工时扣，这里只改"什么时候能干"。
export const CONCRETE_ORDER_WU = 30;      // 每张订单的量（按工作量计）：实测每天用 5–11，约够 3–6 天
export const CONCRETE_LEAD_DAYS = 2;      // 下单到进场的天数
export const CONCRETE_MAX_ORDERS = 2;     // 同时在途的订单上限
export const CONCRETE_STORAGE_WU = 180;   // 场地能堆的量（库存 + 在途）
export const CONCRETE_RESERVE_WU = 60;    // 开工时仓库里的应急料
export const CONCRETE_EMERGENCY_WU = 20;  // 没人下单、库存空了时的紧急采购：量小
export const CONCRETE_EMERGENCY_COST = 5;  // 紧急采购每批的加急费（万）：不作为的人不会停工，只是多花钱
export const POUR_RAIN_QUALITY = -10;     // 大雨及以上浇筑主体，当天计入的质量扣分（与冒雨施工同一档）
// T24 台风限时抢险：预警后限时处理场景里的塔吊、工棚和撤人集合点，完成度换算成原有的三档防台。
export const TYPHOON_PREP_SECONDS = 60;   // 限时
export const TYPHOON_PREP_FULL = 0.8;     // 完成度达到此值算"全面防台"
export const TYPHOON_PREP_PARTIAL = 0.4;  // 达到此值算"只降塔吊"，否则"没防"
export const TYPHOON_PREP_WEIGHTS = Object.freeze({ crane: 1, camp: 1, muster: 1 });   // 三类目标等权
// T24 网架吊装：亲手开吊车把 6 段网架吊到位。规则在 src/game/truss-lift.js（纯函数，不读时钟）。
export const TRUSS_SEGMENTS = 6;          // 要吊的段数
export const TRUSS_TIME_LIMIT = 180;      // 限时（秒）。原 120 秒：玩家要升起来、绕开已装好的段、再对位降下，120 秒偏紧
export const TRUSS_FIELD = Object.freeze({ x: 28, z: 17 });   // 场地半宽、半深（米）：南北收在体育馆屋顶（半深 17.4 米）之内
export const TRUSS_YARD = Object.freeze({ x: 0, z: 10 });     // 料场：空钩到这里降下才能吊起
export const TRUSS_SLOT_Z0 = -12;         // 第一个落点（最远）的 z
export const TRUSS_SLOT_GAP = 3;          // 相邻落点的间距
export const TRUSS_START_HEIGHT = 4;      // 开局吊钩高度：悬在料场上方，要先降下来
export const TRUSS_WIND = 1.6;            // 风摆加速度（米/秒²）
export const TRUSS_SWAY = 2.3;            // 吊钩阻尼：越大停得越快。全速松手约滑行 3 米
export const TRUSS_SPEED = 7;             // 吊钩移动速度（米/秒）
export const TRUSS_LIFT_SPEED = 3.5;      // 升降速度（米/秒）
export const TRUSS_MAX_HEIGHT = 10;       // 吊钩最高能升到几米
export const TRUSS_CLEAR_HEIGHT = 3;      // 吊着构件升到这个高度以上，经过已装好的段不会碰
export const TRUSS_LAND_HEIGHT = 0.5;     // 吊钩离地低于这个值才算落地（料场吊起、落点放稳都要落地）
export const TRUSS_SNAP = 1.5;            // 落位容差（米）
export const TRUSS_SLOW = 1.2;            // 放稳要求的速度上限（米/秒）
export const TRUSS_BUMP = 1.5;            // 离已装好的段这么近（米）且吊得低，就算碰撞
// 结果换算：全部放稳且没有碰撞 → 整体提升（原选项 A）；有碰撞但放满 → 分块吊装（原选项 C）；否则高空散装（原选项 B）
export const TRUSS_RESULT = Object.freeze({ clean: 'A', bumped: 'C', incomplete: 'B' });
// T24 巡检找茬：90 秒内在工地里找出 6 处隐患，找到的比例换算成原来 E15 的三个选项。
// 规则在 src/game/inspection.js（纯函数，不读时钟）。
export const INSPECTION_SECONDS = 90;       // 限时
export const INSPECTION_HAZARDS = 6;        // 隐患数量
export const INSPECTION_FULL = 5;           // 找到 5 处及以上：全部整改（原选项 A）
export const INSPECTION_PARTIAL = 2;        // 找到 2–4 处：先改最要紧的（原选项 B）；更少：过了这阵子再说（原选项 C）
export const INSPECTION_RESULT = Object.freeze({ full: 'A', partial: 'B', none: 'C' });
// T24 本局延时片：每 3 天记一帧各楼的进度，竣工后按记录回放 30 秒。
// 规则在 src/game/timelapse.js（纯函数，不读时钟）；记录存在 state.timelapse 里，存档能带走。
export const TIMELAPSE_EVERY = 3;           // 每隔几天记一帧
export const TIMELAPSE_SECONDS = 30;        // 回放最长秒数
export const TIMELAPSE_MARKS = Object.freeze(['typhoon', 'topping', 'semester', 'done']);   // 回放时显示的事件标记

// §5 政策（详见 policies.js）
// §6 指标动态
export const MORALE_PULL = 0.01;         // (60 - morale) * 0.01
export const MORALE_ANCHOR = 60;
export const SAFETY_PULL = 0.05;         // (target - safety) * 0.05
export const QUALITY_BASE = 78;
export const QUALITY_NOISE = 2;          // N(0, 2)
export const QUALITY_ADJ_MAX = 10;       // qualityAdj 范围 ±10

// §7 安全事故
export const ACC_BASE = 0.0035;
export const ACC_CREW_DIV = 20;
export const ACC_SAFETY_DIV = 25;
export const ACC_SAFETY_MID = 70;
export const SEVERE_RATE = 0.17;         // 重伤
export const MAJOR_RATE = 0.03;          // 重大
export const MAJOR_SAFE_MIN = 45;        // safety >= 45 时重大改判重伤
// T22：安全长期低位时重大事故更容易发生（03-DATA §7）
export const MAJOR_UNSAFE_RATE = 0.08;   // safety < MAJOR_UNSAFE_BELOW 时重大事故概率
export const MAJOR_UNSAFE_BELOW = 40;
export const FAIL_MAJOR = 2;             // 累计重大事故达到此数即失败
export const ZHOU_BONUS = 0.85;          // 小周好感 ≥60
export const ZHOU_PENALTY = 1.2;         // 小周好感 ≤−30

// 事故后果
export const ACC_LIGHT = Object.freeze({ cash: -20, morale: -3, safety: 2 });
export const ACC_SEVERE = Object.freeze({ cash: -200, morale: -10, trust: -10, stopDays: 7 });
export const ACC_MAJOR = Object.freeze({ cash: -2000, morale: -25, trust: -30, stopDays: 30 });

// §8 经济
export const PRICE = Object.freeze({ SITE: 30, EX: 7, FD: 17, ST: 22, TR: 20, FA: 19, OUT: 14 });  // 万元/WU
export const MATERIAL_RATE = 0.6;        // 材料成本 = WU 价值 × 60%
export const PREPAY_RATE = 0.1;          // 预付款 = 合同额 × 10%
export const PROGRESS_RATE = 0.9;        // T16 第 2/5 轮：改善中期现金流，最终仍结算到 97%
export const PROGRESS_TRUST_BONUS = 0.05;   // 郑处长好感 ≥60
export const PROGRESS_TRUST_PENALTY = 0.05; // 信任 < 40
// T22：信任低到建设方停止按合同拨款（03-DATA §8）
export const PROGRESS_WITHHOLD_BELOW = 20;  // 信任低于此值：进度款比例降到 PROGRESS_WITHHOLD_RATE
export const PROGRESS_WITHHOLD_RATE = 0.5;
export const FINAL_RATE = 0.97;          // 竣工结算到 97%
export const OVERHEAD = 6;               // 管理费/天
export const MILESTONE_REWARD = 500;     // M1–M3 按期各奖
export const EARLY_BONUS_PER_DAY = 20;   // 提前奖
export const EARLY_BONUS_MAX = 3000;
export const LATE_PENALTY_PER_DAY = 50;  // 延期罚款
export const LATE_PENALTY_MAX = 12000;
export const INTEREST_RATE = 0.0003;     // 透支日息 0.03%
export const FAIL_CASH = -25000;         // 资金低于此值持续 30 天失败
export const FAIL_CASH_DAYS = 30;

// T22 竣工验收门槛（03-DATA §9、04-STORY E26）
export const ACCEPT_TRUST_MIN = 30;      // 信任低于此值：验收不通过，整改到回升
export const ACCEPT_QUALITY_MIN = 70;    // 质量低于此值：验收不通过，返工
export const ACCEPT_QUALITY_PASS = 75;   // 返工后质量达到此值才通过
export const ACCEPT_REWORK_QUALITY = 3;  // 每轮整改把各工程包已记录的质量提高的点数
export const ACCEPT_REWORK_COST = 300;   // 每轮质量整改的费用
export const ACCEPT_RECHECK_DAYS = 20;   // 两次复核之间的天数
// 验收整改通知（E26R）：连续逐项返工才补信任，第 n 轮取第 n 个值（用完取最后一个）。
// 返工费用写在事件数据里（cash -600），这里只放依赖"连续次数"的信任值。
export const REMEDY_REWORK_TRUST = Object.freeze([6, 12, 18]);
export const REMEDY_PUSHBACK_TRUST = -10;   // 把问题推给分包和天气
export const REMEDY_EXPLAIN_TRUST = 3;      // 请李工出面逐栋说明：小幅加信任，不打断连续返工的记录
// 三个选项等概率乱选时每轮期望 = (6 − 10 + 3) / 3 ≈ −0.33：信任不会自己回到门槛，要靠连续几轮都选返工。

// §9 里程碑（详见 milestones.js）
export const MILESTONES = Object.freeze({
  M1: { day: 300, trustOnTime: 10, trustLate: -10, trustPer10d: -1 },
  M2: { day: 560, trustOnTime: 10, trustLate: -10, trustPer10d: -1 },
  M3: { day: 916, trustOnTime: 15, trustLate: 0 },
  M4: { day: 999 },
});

// §10 计分
export const SCORE = Object.freeze({
  durationMax: 300, durationEarly: 850, durationLate: 999, durationHard: 1199,
  qualityMax: 250, qualityBase: 60, qualityRange: 32, bribePenalty: -60,
  safetyMax: 200, light: -15, severe: -50, major: -200,
  costMax: 150, profitHigh: 0.10, profitLow: -0.10,
  heartMax: 100, moraleW: 0.6, affW: 0.4,
  gradeS: 900, gradeA: 800, gradeB: 650, gradeC: 500,
});

// §13 AI 导演参数
export const DIRECTOR = Object.freeze({
  progressW: 25, progressDiv: 40,
  cashW: 25, cashAnchor: 3000,
  moraleW: 25, moraleAnchor: 60, moraleDiv: 40,
  safetyW: 25, safetyAnchor: 70, safetyDiv: 40,
  eventW: 8, eventMax: 25, eventDays: 30,
  challengeMultLow: 2, restMultHigh: 3, challengeMultHigh: 0.3,
  tensionLow: 35, tensionHigh: 70,
  scriptGap: 20, randomCooldown: 120, randomGap: 15,
  aiCooldown: 60, aiChance: 0.4,
});

// §13 AI 事件效果白名单
export const AI_EVENT_LIMITS = Object.freeze({
  cash: [-300, 300],
  morale: [-8, 8], safety: [-8, 8], quality: [-4, 4], trust: [-8, 8],
  aff: [-12, 12],
  delayDays: [1, 7],
  prodMult: [0.85, 1.15], prodDays: [3, 20],
});

// §14 平衡目标（T16 用）
export const BALANCE_GOALS = Object.freeze({
  // T24：会指派的稳健玩法比旧规则快约 20 天，竣工日下限相应放宽
  balanced: { finish: [880, 960], profit: [0.03, 0.10], minCash: -5000, score: [700, 850] },
  rush: { finish: [720, 820], profit: [-0.05, 0.05], avgAccidents: 2 },
  cautious: { finish: [1000, 1080], profit: [0.05, 0.12] },
  // T22：乱选要付代价。随机玩法不再要求 90% 通关，而是要求大多数种子失败，且失败必须来自选择而非崩溃。
  random: { maxFinishRate: 0.5, minFailRate: 0.5 },
});
