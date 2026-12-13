// src/game/data/config.js — 03-DATA §1、§4、§6–§10、§13 的常量与公式参数
// 全部原样搬运，注释注明来源章节

// §1 全局常量
export const START_DATE = '2023-03-01';
export const DEADLINE = 999;
export const SEMESTER_DAY = 916;
export const HARD_CAP = 1199;
// 档位 → 每秒推进的天数。1× 从每秒 2 天放慢到每秒 1 天（用户试玩后说"整体节奏太快，没有沉浸感"）：
// 1× 跑完 999 天约 17 分钟，原来只要 8 分钟；原来的 1×/2× 现在是 2×/4×。
export const SPEEDS = Object.freeze({ 1: 1, 2: 2, 3: 4 });
// 无人演示（?demo=1）和惊蛰短章不按正式局的节奏走：沿用原来的档位表（3 档 = 每秒 8 天），录像和短试玩的时长不变。
export const DEMO_SPEEDS = Object.freeze({ 1: 2, 2: 4, 3: 8 });
export const INIT = Object.freeze({ morale: 70, safety: 70, trust: 60, ownFunds: 3000 });

// 工友闲话（04-STORY §5.2）。不用随机数：轮着说，先说今天发生的事，再挑最久没说的那句。
// gapDays：两句状态话之间至少隔几天；cooldownDays：同一句状态话隔多少天才能再说（个别句子在 data/text.js 里另写）；
// momentGapDays：今天发生的事（封顶、周年）隔几天就能说；toppingMinWu：主体工程量不低于它的楼封顶时才喊一声。
export const CHATTER_RULES = Object.freeze({ gapDays: 12, momentGapDays: 3, cooldownDays: 120, toppingMinWu: 100 });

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
// 机会次数（所有动手玩法通用）：一局最多试这么多次。只有规定时间内没完成时可以"再试一次"，
// 每次重来都从头开始（画面和倒计时重置）。机会用完，按最后一次的结果结算；
// 限时内已经做完（哪怕有碰撞、有溢出、只找到一部分）就不再重试。
// 用户要求：每个动手类游戏给两次机会。网架吊装原来是 3 次，一并统一。
export const HANDSON_ATTEMPTS = 2;
export const TRUSS_ATTEMPTS = HANDSON_ATTEMPTS;   // 网架吊装沿用同一个数
// T24 巡检找茬：90 秒内在工地里找出 6 处隐患，找到的比例换算成原来 E15 的三个选项。
// 规则在 src/game/inspection.js（纯函数，不读时钟）。
export const INSPECTION_SECONDS = 90;       // 限时
export const INSPECTION_HAZARDS = 6;        // 隐患数量
export const INSPECTION_FULL = 5;           // 找到 5 处及以上：全部整改（原选项 A）
export const INSPECTION_PARTIAL = 2;        // 找到 2–4 处：先改最要紧的（原选项 B）；更少：过了这阵子再说（原选项 C）
export const INSPECTION_RESULT = Object.freeze({ full: 'A', partial: 'B', none: 'C' });
// 混凝土浇筑（E24 寒潮）：亲手操作布料杆，把一块楼板的每一格浇到标定线。
// 规则在 src/game/concrete-pour.js（纯函数，不读时钟、不用随机数）。
export const POUR_CELLS = 8;              // 楼板分成几格
export const POUR_FIELD = Object.freeze({ x: 16 });   // 楼板的半宽（米）：从 -16 到 16，每格 4 米
export const POUR_CART_SPEED = 9;          // 布料杆左右移动的速度（米/秒）
// 布料机的加减速：加速度 = (目标速度 − 当前速度) × POUR_CART_DAMP。8 时按住约 0.3 秒提到全速，松手滑行约 1 米。
// 第一版是匀速滑动（按下立刻全速、松手立刻停），没有机械感，也很难精准停在某一格上。
export const POUR_CART_DAMP = 8;
// 摊料：出料时正下方那一格拿到的比例，其余按离格线的远近分给左右相邻的格。
// 真实的混凝土会往两边摊开；这样对着格子中间浇最有效，对着格线浇会两格各涨一半。
// 摊料：出料口离最近的格线不到这个比例的格宽时，混凝土会往旁边那一格摊（越近摊得越多，在格线上时两格对半）。
// 0.3 表示格子中间约 40% 的范围全部进本格。真实的混凝土会往两边摊开；压着格线浇会两格各涨一半，都不容易合格。
export const POUR_SPREAD_NEAR = 0.3;         // 出料口在格子中间时，这一格拿到的比例（75%）；越靠近格线，摊给旁边那一格的越多，在格线上时两格对半
export const POUR_FILL_RATE = 0.55;        // 出料时每格高度的上涨速度（每秒）：一格浇到合格下限约 1.5 秒
// 出料速度的手感依据：合格带是 80%–100%。0.55/秒时从下限到上限有 0.36 秒，玩家看得到读数变化、来得及松手。
// 第一版是 0.9/秒：一格从空到溢出只有 1.1 秒，只能一下一下点按，没有判断的余地。
export const POUR_MIN = 0.8;               // 每格浇到这个高度算"浇够了"
export const POUR_MAX = 1.0;               // 超过这个高度就是溢出
export const POUR_MAX_FILL = 1.3;          // 溢出后最多还能涨到多高
export const POUR_SETTLE_SECONDS = 0.6;     // 所有格子都浇够后，停手这么久自动收面结束
export const POUR_TIME_LIMIT = 80;        // 限时（秒）：混凝土的初凝时间（非寒潮天，目前只在调试时用到）
export const POUR_COLD_SECONDS = 50;       // 寒潮天的限时：气温低，混凝土凝得快
// 限时的依据（规则层实测）：完美操作（每格对准中心、浇到 0.9 立即停手）浇完 8 格要 19 秒，其中出料 13 秒、移动 6 秒。
// 真人要判断何时松手、对准格子的中心，用时约为它的 1.6–1.9 倍，即 30–36 秒；寒潮天给 50 秒，留出十几秒余量。
// 历史版本：最初的 40 秒连完美操作都超时；加减速和摊料之前定过 75 秒，余量接近 4 倍，太宽松。
// 结果换算：全部格子合格且没有溢出 → 保温养护（A）；合格 5–7 格，或者有溢出 → 寒潮期间停止浇筑（B）；
// 合格不到 5 格 → 照常浇筑（C，最差：没浇好的楼板就留在那里了）
export const POUR_RESULT = Object.freeze({ clean: 'A', partial: 'B', poor: 'C' });
export const POUR_CLEAN_CELLS = 8;         // 最好的结果要求全部格子合格
export const POUR_PARTIAL_CELLS = 5;       // 合格这么多格及以上算中等
// 两个玩法的作业面摆在场地里的位置（世界坐标，米）。作业面是游戏层自建的临时摆件，要放在没有楼的空地上，
// 否则会和校园里的楼、塔吊重叠。空地的位置按 layout.js 里各楼的分布查过：楼群南侧（z < -200）和东南角是空地。
export const POUR_SITE = Object.freeze({ x: -120, z: -260 });   // 混凝土浇筑：楼群正南侧，镜头从南往北看，背后就是校园
export const PUMP_SITE = Object.freeze({ x: 150, z: -240 });    // 基坑抽水：东南角的空地，和浇筑面分开
// 塔吊吊装（E27）：操控塔吊把 5 根钢梁从料场吊到楼顶的指定位置。规则在 src/game/tower-crane.js（纯函数，不读时钟、不用随机数）。
// 作业面收拢成一小块：楼在塔吊的 +x 一侧，料场紧挨着楼的南侧（+z），回转只在 0–57° 之间，
// 不用再绕大臂转大半圈（用户试玩后说"绕一大圈有点头晕"）。
// 操作改成"往哪边走就按哪边"：A / D 左右、W / S 前后（都按当前画面方向）、Q / E 升降；大臂和小车自己在后面跟着动。
// 吊着的钢梁有摆动：吊钩的速度突然变化，钢梁会甩出去，要等它稳住才能放。
export const CRANE_BEAMS = 5;               // 要吊的钢梁数
export const CRANE_BEAM_LEN = 9;             // 钢梁长度（米）：沿 z 方向，横跨楼的宽度
export const CRANE_BEAM_H = 0.9;             // 钢梁高度（米）
export const CRANE_BEAM_W = 0.6;             // 钢梁宽度（米）：沿 x 方向
// 5 个落点在楼顶上的 x（z = 0），相邻 3 米。整体离塔吊 16 米起（原来是 11 米）：原来楼的左沿离塔身只有 7.9 米，
// 画面上塔吊紧贴着楼、驾驶室被楼挡住。整体右移 5 米后留出 12.9 米的空隙；回转范围反而更小（约 43°，原来 58°）。
export const CRANE_SLOT_X = Object.freeze([16, 19, 22, 25, 28]);
export const CRANE_YARD_Z = 11;              // 料场在楼的南侧（默认机位这一侧）11 米处
export const CRANE_YARD_SHIFT = 4;           // 料位比对应的落点靠近塔身 4 米：每趟都要横移，不能只前后走
export const CRANE_YARD_HALF = 5.2;          // 料场垫层的半宽（米，沿 z）
export const CRANE_YARD_MARGIN = 1.2;        // 垫层边线离最外侧料位中心多远（米，沿 x）
export const CRANE_ROOF = 16;                // 楼顶高度（米）：4 层框架，每层 4 米
export const CRANE_BUILDING_HALF = 5;        // 楼宽的一半（米）：z 从 -5 到 5
export const CRANE_BUILDING_MARGIN = 2;      // 楼的边线离最外侧落点中心多远（米，沿 x）
export const CRANE_YARD_FLOOR = 0.25;        // 料场垫木的高度（米）：钢梁搁在垫木上
export const CRANE_HOOK_DROP = 2.95;         // 吊钩滑轮组中心到吊具（横担）底的高度（米）
export const CRANE_HOOK_HALF = 0.25;         // 吊具的半宽（米，沿 x）
export const CRANE_HOOK_REACH = 1.3;         // 吊具的半长（米，沿 z）
export const CRANE_HOOK_GAP = 0.1;           // 吊具底 / 钢梁底与下方支撑面之间留的空隙（米）
export const CRANE_RIG = CRANE_HOOK_DROP + CRANE_BEAM_H / 2;   // 滑轮组中心到钢梁中心的距离（米）：吊着时钢梁顶面贴着吊具底
export const CRANE_START_HEIGHT = 8;         // 开局吊钩高度（米）：悬在 1 号钢梁上方
export const CRANE_TIME_LIMIT = 150;         // 限时（秒）。照着读数操作的自动驾驶约 27 秒（占 18%）。
// 原来 90 秒（余量约 3.3 倍）：用户试玩后说"塔吊游戏时间有点赶，多给一点时间"。加到 150 秒，余量约 5.5 倍，
// 和混凝土浇筑（50 秒对自动驾驶 19 秒）、挖掘机（150 秒对 47 秒）的宽松程度相当；没吊完还有一次机会。
export const CRANE_HOOK_SPEED = 7;           // 吊钩水平移动速度（米/秒）
export const CRANE_HOOK_ACCEL = 40;          // 吊钩水平移动的加减速（米/秒²）：全速松手后还会滑 0.6 米
export const CRANE_APPROACH_RADIUS = 2.5;    // 离目标这么近（米）开始自动减速
export const CRANE_APPROACH_MIN = 0.35;      // 靠近目标时速度最低降到全速的几成
export const CRANE_HOIST_SPEED = 10;         // 吊钩升降速度（米/秒）
export const CRANE_ANGLE_MIN = -0.3;         // 回转的作业范围（弧度）：比平台范围略宽，实际由平台范围说了算
export const CRANE_ANGLE_MAX = 1.2;          // 同上
export const CRANE_SWAY = 1.6;               // 钢梁摆动的回复系数：越大稳得越快
export const CRANE_SWAY_GAIN = 0.16;         // 吊钩的速度突然变化时，钢梁甩出去的程度。实测全速急停摆幅：晴天约 0.5 米，暴雨约 0.6 米
export const CRANE_WIND_GAIN = 0.3;          // 风力对摆动增益的加成：晴天 0.2 → +6%，暴雨 0.9 → +27%
export const CRANE_SWAY_MAX = 4;             // 摆幅封顶（米）
export const CRANE_SWAY_FADE = 1.2;          // 钢梁底离支撑面不足这么高（米）时摆动逐渐停住：搁到支撑面上就停在原地
export const CRANE_SWAY_KILL = 6;            // 贴近支撑面时摆动的衰减速率（1/秒）：落座后约 0.2 秒稳住
export const CRANE_PICK_Z = 0.8;             // 吊起：吊具沿 z 离钢梁中心这么近（米）；x 方向以"压在钢梁上"为准
export const CRANE_PLACE_X = 0.5;            // 放稳：钢梁沿 x 离落点这么近（米）
export const CRANE_PLACE_Z = 0.9;            // 放稳：沿 z 这么近（米）
export const CRANE_SLOW = 0.9;               // 放稳要求：钢梁摆动速度低于这个值（米/秒）
export const CRANE_BUMP = 0.4;               // 钢梁离已装好的梁这么近（米）算碰到（水平余量和高度余量共用）
export const CRANE_ZOOM_MIN = 16;            // 塔吊期间镜头离支点最近能到几米（平时是 40）：拉近了才看得清吊具和钢梁
export const CRANE_TROLLEY_MIN = 8;          // 小车离塔身最近能到几米：再近钢梁会碰到塔吊基础
export const CRANE_JIB = 30;                 // 大臂长度（米）：最远的落点离塔身 28 米，料位最远 27 米
export const CRANE_HEIGHT = 22;              // 吊钩最高能升到这里（米）。回转平台在 24 米、小车在 25.1 米，
// 吊钩只能升到小车下方。行进高度（钢梁底越过楼顶和已装好的梁）21.15 米，22 米够用
// 结果换算：5 根全部放稳且没有碰撞 → 吊装班组得力（原选项 A）；全部放稳但有碰撞 → 加派信号工（B）；没放满 → 改用汽车吊（C）
export const CRANE_RESULT = Object.freeze({ clean: 'A', bumped: 'B', incomplete: 'C' });
// 挖掘机出土（E28）：操控挖掘机把基坑里的土装到卡车上。规则在 src/game/excavator.js（纯函数，不读时钟、不用随机数）。
// 四个动作：回转（A/D）、大臂升降（W/S）、铲斗翻转（Q/E）、卸料（空格）。
export const EXC_TRUCKS = 2;                // 要装满的车数（用户试玩后要求降难度：时间不变，装两车就行。原来是 4 车）
export const EXC_TIME_LIMIT = 150;          // 限时（秒）。完美操作约 95 秒（回转不是瓶颈：实测把回转速度提到 1.5 用时几乎不变，时间花在大臂升降和铲斗翻转上），真人按 1.3–1.6 倍算约 124–152 秒
export const EXC_SLEW_SPEED = 0.9;          // 回转角速度（弧度/秒）
export const EXC_SLEW_ACCEL = 2.6;          // 回转的加减速（弧度/秒²）
export const EXC_BOOM_SPEED = 1.1;          // 大臂俯仰角速度（弧度/秒）
export const EXC_BUCKET_SPEED = 1.8;        // 铲斗翻转角速度（弧度/秒）
export const EXC_LOAD = 1 / 3;               // 一斗土能装满卡车的比例：每车正好 3 斗（原来写的 0.34 是 2.94 斗，不整齐）
export const EXC_DIG_REACH = 8.4;           // 土堆离挖掘机多远（米）：大臂放下去才够得着
export const EXC_DUMP_REACH = 5.5;          // 卡车车斗离挖掘机多远（米）：大臂抬起来时正好在车斗上方
export const EXC_DIG_R = 2.2;                 // 铲斗离土堆中心这么近（米）才挖得到土
export const EXC_DUMP_R = 2.2;              // 铲斗离卡车车斗中心这么近（米）才倒得进去
export const EXC_DUMP_MIN_HEIGHT = 3.6;      // 卸土时铲斗至少要离地这么高（米）：车斗挡板顶在 2.95 米，低了就穿进车斗了
export const EXC_SPILL = 0.15;              // 没对准就卸料：洒掉的比例
export const EXC_DIG_ANGLE = Math.PI * 0.5; // 土堆所在的方位角（弧度）
export const EXC_TRUCK_ANGLE = -Math.PI * 0.5; // 卡车所在的方位角（弧度）
export const EXC_REACH = 9;                 // 挖掘机工作半径（米）：大臂和斗杆伸出去的距离
// 结果换算：装满全部车 → 进度提前（原选项 A）；装满一半（EXC_PARTIAL_TRUCKS）及以上 → 按原计划（B）；更少 → 雇外运车队（C）
export const EXC_RESULT = Object.freeze({ full: 'A', partial: 'B', poor: 'C' });
export const EXC_PARTIAL_TRUCKS = 1;        // 装满这么多车及以上算中等：总车数的一半（装 2 车时就是 1 车）
// 基坑抽水（E07 梅雨泡坑）：雨还在下，操作抽水管把基坑里的积水抽到安全线以下。
// 规则在 src/game/pit-pump.js（纯函数，不读时钟；水位的变化由带种子的确定性函数给出，不用随机数）。
export const PUMP_TIME_LIMIT = 40;         // 限时（秒）。完美操作约 15 秒，真人约 20–25 秒
export const PUMP_FIELD = Object.freeze({ x: 20 });   // 基坑的半宽（米）：抽水管从 -20 到 20 移动
export const PUMP_PIPE_SPEED = 10;         // 抽水管左右移动的速度（米/秒）
export const PUMP_PIPE_DAMP = 8;           // 抽水管的加减速阻尼：按住约 0.3 秒提到全速，松手滑行约 1.2 米
export const PUMP_RATE = 0.16;             // 抽水时正下方水位每秒下降多少（0..1）
// 抽水速度要明显快过下雨回升（PUMP_RAIN_RATE），否则玩家按着抽水、水位却还在涨。
// 0.16 时，离正下方 5 米处（约六成效果）每秒净降 0.076，按两三秒就能看出变化。第一版是 0.11，太弱。
// 影响半径要大于相邻两处的间距（40 米 ÷ 5 处 = 8 米）：抽一处时旁边那一处也跟着降，玩家可以站在两处中间"一箭双雕"。
// 第一版是 7 米，连相邻处都够不着。
export const PUMP_RADIUS = 12;
export const PUMP_RAIN_RATE = 0.008;       // 下雨时每处水位每秒回升多少。
// 回升作用在全部 5 处上，抽水一次只作用在一处附近，所以回升不能高：
//   0.02 时雨势 ≥ 1 连完美操作都超时（E07 默认是大雨天，最好的结果根本拿不到）；
//   0.008 时雨势 0.5–1.2（小、中、大雨）都能在限时内抽完，暴雨（雨势 2）才抽不完。
export const PUMP_SAFE_LEVEL = 0.25;       // 所有位置的积水都降到这个水位以下算安全
export const PUMP_START_LEVEL = 0.6;       // 开始时每处的积水水位（0..1）：水面在坑的中段，往下抽的方向看得清
export const PUMP_SPOTS = 5;              // 基坑里分成几处积水
// 结果换算：限时内全部抽到安全线以下 → 抽排加固（A）；抽到一半以上 → 停工等雨停（B）；更少 → 边抽边干（C，风险最大）
export const PUMP_RESULT = Object.freeze({ full: 'A', partial: 'B', poor: 'C' });
export const PUMP_PARTIAL = 0.5;           // 抽到这个比例及以上算中等
// T24 本局延时片：每 3 天记一帧各楼的进度，竣工后按记录回放 30 秒。
// 规则在 src/game/timelapse.js（纯函数，不读时钟）；记录存在 state.timelapse 里，存档能带走。
export const TIMELAPSE_EVERY = 3;           // 每隔几天记一帧
export const TIMELAPSE_SECONDS = 30;        // 回放最长秒数
export const TIMELAPSE_MARKS = Object.freeze(['typhoon', 'topping', 'semester', 'done']);   // 回放时显示的事件标记
// 回放机位：镜头在校园正南侧上空，绕着校园中心做小幅度的缓慢环绕。height 是高度、radius 是离中心的水平距离（米），
// sweep 是整段回放里转过的弧度，lookY 是镜头注视点离地的高度。
// 原来是从玩家竣工那一刻的方位起绕 420 米高空转半圈：镜头离校园近一公里，雾按镜头到景物的距离累积，
// 整段回放被压成一片灰白（用户截图"都是雾霾"）。实测同一个晴天场景，只把镜头从 77 米高、213 米远
// 换到 420 米高、900 米远，画面就由清晰变成灰蒙蒙。
// 这一组是对比 9 组机位后选的：整座校园都在画面里，颜色和游玩时一致。
export const TIMELAPSE_CAM = Object.freeze({ height: 230, radius: 400, sweep: Math.PI / 6, lookY: 14 });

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
// T22：安全长期低位时重大事故更容易发生（03-DATA §7）
export const MAJOR_UNSAFE_RATE = 0.08;   // safety < MAJOR_UNSAFE_BELOW 时重大事故概率
export const MAJOR_UNSAFE_BELOW = 40;
// 重大事故的门槛：安全值低于此值才可能出重大事故，否则那次事故按重伤算。
// 原来是 45：标准安全设置下安全值常年在 70、加强时 88，基础时也有 50（见 tmp/safety-survey.mjs），
// 所以"基础安全"也没有重大事故，C 结局（重大事故）实际只能靠收红包触发。
// 调到 60 后（最终代码，40 局实测）：基础安全（安全值约 50）每局约 0.2 次重大事故，约一成是 C 结局、5% 因两次重大事故失败；
// 标准（70）和加强（88）仍然为 0。
export const MAJOR_SAFE_MIN = 60;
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
// 资金状态与负债结算（用户要求："资金为负，结尾应提到负债要还款；资金亏得太多，要有资金链断了无法继续建校的效果"）
// 过程中按资金分档：透支（只计息）→ 银行收紧（利息加倍、招人受限）→ 供应商停供（要材料的阶段停工，建不下去）。
export const FINANCE_TIGHT = -8000;        // 资金低于此值：银行收紧（利息加倍、招人受限）
export const FINANCE_CUTOFF = -23000;     // 资金低于此值：供应商停供，基础、主体、网架、外装停工；回到此值以上复工
export const FINANCE_CUTOFF_WAGE_RATE = 0.5; // 停供期间队伍的日费比例：没材料干等着，只拿一半。
// 停供线的位置要用机器人对照着定（改动前 20 个种子：激进打法竣工 13 局、不指派不下单 20 局全部建成）：
//   −15000：激进打法掉到 4 局，不下单的掉到 7 局——停供后没有进度款，资金越跌越深，再也回不到线以上；
//   −20000：激进打法 6 局、不下单的 18 局，仍然误伤（激进打法的资金最低点中位数就是 −22300 左右）；
//   −23000：只比失败线（−25000）高一点，留给真正亏空巨大的局面。
export const FINANCE_TIGHT_RATE_MULT = 2;  // 银行收紧后的利息倍率
export const FINANCE_TIGHT_HIRE_MAX = 1;  // 银行收紧后，一次最多招这么多个队（原来一次可以招多个）
export const FINANCE_TIGHT_INCOMING_CAP = 2; // 银行收紧后，还在路上的队伍最多这么多个；到工地的队伍不受限（裁不裁由玩家决定）
export const FINANCE_DEBT_SPLIT = 10000;   // 竣工结算后负债超过此值（万）：结局降为"负债经营"
export const FINANCE_DEBT_GRADE_MAX = 'B'; // 负债经营时评级的上限
export const FINANCE_REPAY_PER_MONTH = 300; // 预计还清时间：项目每月能拿出这么多万还债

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
  // 安全 200：没有重伤和重大事故、轻伤不超过 lightFree 次就满分；之后每次轻伤扣 25、重伤扣 80、重大扣 200。
  // 原来是零事故才满分：一局近 900 天，事故按概率每天抽签，零事故只能靠运气。
  safetyMax: 200, lightFree: 1, light: -25, severe: -80, major: -200,
  // 成本 150：利润率 6% 满分（原 10%）。开创"创优"会把利润率拉到 0 左右，认真保质量的玩家不该在成本上被重罚。
  costMax: 150, profitHigh: 0.06, profitLow: -0.10,
  // 人心 100：0.6 看全程平均士气（90 满分），0.4 看六位工友的平均好感（35 满分）。
  // 原来好感要接近 100 才满分，而一局里好感主要靠事件，实际平均只有 31（多和工友聊天能再往上走）。
  heartMax: 100, moraleW: 0.6, affW: 0.4, moraleFull: 90, affFull: 50,
  // 评级线同时是结局线：S 结局要 ≥ gradeS（第 916 天前竣工），A 结局要 ≥ gradeA（第 999 天前竣工）。
  // 原来的 900 / 650 是拍脑袋定的：实测里 900 分一局都到不了（最高 896），所以 S 结局永不出现。
  // S 线 860、A 线 700 按实测分布定（2026-12-12）；2026-12-13 用户要求评级分布为
  // S 11%、A 22%、B 31%、C 23%、D 12%，A 线调到 785（14 种打法各 100 局，见 PROGRESS 日志的 T32）。
  gradeS: 860, gradeA: 785, gradeB: 650, gradeC: 500,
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
