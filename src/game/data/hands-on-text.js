// src/game/data/hands-on-text.js — 动手玩法的面向玩家文字（混凝土浇筑、基坑抽水、塔吊吊装、挖掘机出土）
// 规则与数值在 data/config.js；判定在各玩法的规则层；这里只有屏幕上的句子。

// 所有动手玩法共用：机会次数和"再试一次"（规则在 src/game/attempts.js）
// 只有规定时间内没完成才有"再试一次"；游戏已经完成（限时内做完了）就只显示"继续"。
export const HANDSON_TEXT = Object.freeze({
  attempt: '第 {n} / {total} 次',
  attemptLast: '第 {n} / {total} 次 · 这是最后一次机会',
  retry: '再试一次（还剩 {left} 次）',
  settle: '就这样结算',
});


// 混凝土浇筑（E24 寒潮）
export const POUR_TEXT = Object.freeze({
  title: '混凝土浇筑',
  // 开场对讲只一句：玩法说明在面板上，玩家此刻要动手操作
  brief: '这一板混凝土交给你来浇。',
  keys: '← → 移动布料杆 · 按住空格出料 · 鼠标拖动转视角 · R 视角复位',
  timeLeft: '剩 {s} 秒',
  progress: '合格 {good} / {total} 格',
  overflow: '溢出 {n} 格',
  // 当前这一格的读数：浇到多少、够不够
  readout: Object.freeze({
    empty: '这一格还没浇',
    filling: '这一格浇了 {pct}%',
    enough: '这一格浇够了',
    over: '这一格溢出了',
    offSlab: '布料杆在楼板外',
  }),
  // 合格区间提示（一直显示，玩家要知道浇到多少才停手）
  range: '每格浇到 80%–100% 之间才算合格',
  // 当前步骤（规则层 pourHint 给出键，这里给句子）
  step: Object.freeze({
    moveToSlab: '按 ← 或 → 把布料杆移到楼板上',
    pourHere: '按住空格，往这一格里浇混凝土',
    keepPouring: '继续按住空格：浇到 80% 就够了，到 100% 之前松手',
    cellDone: '这一格浇够了：松开空格，移到下一格',
    overfilled: '这一格浇过头了：松开空格，移到下一格',
  }),
  // 结果：按换算出的原选项给一句话
  result: Object.freeze({
    A: '每一格都浇得刚刚好，一次没溢。盖好草帘，保温养护。',
    B: '板浇完了，但有几格不合格。寒潮期间先停浇，这一段等回温再补。',
    C: '这一板没浇好。后面的照常浇，李工多留了几组试块。',
  }),
  next: '继续',
});

// 基坑抽水（E07 梅雨泡坑）
export const PUMP_TEXT = Object.freeze({
  title: '基坑抽水',
  brief: '泵交给你了，先把坑里的水抽下去。',
  keys: '← → 移动抽水管 · 按住空格抽水 · 鼠标拖动转视角 · R 视角复位',
  timeLeft: '剩 {s} 秒',
  progress: '已抽到安全线 {safe} / {total} 处',
  rain: Object.freeze({ light: '雨小了', normal: '雨还在下', heavy: '雨下大了' }),
  level: Object.freeze({ safe: '安全', high: '积水 {pct}%' }),
  // 当前步骤（规则层 pumpHint 给出键，这里给句子）
  step: Object.freeze({
    goLeft: '积水最深的那处在左边：按 ← 移过去',
    goRight: '积水最深的那处在右边：按 → 移过去',
    pumpHere: '按住空格，把这里的积水抽下去',
    keepPumping: '继续按住空格：抽到安全线以下（水位低于 25%）',
  }),
  result: Object.freeze({
    A: '积水全抽下去了，边坡保住了。三台泵 24 小时不停。',
    B: '抽了一部分，雨还在下。先停工，等雨停了再说。',
    C: '水没抽完。只能边抽边干，小周每天量三次边坡。',
  }),
  next: '继续',
});

// 塔吊吊装（E27）
export const CRANE_TEXT = Object.freeze({
  title: '塔吊吊装',
  brief: '五根钢梁交给你吊了。',
  keys: 'A / D 左右 · W / S 前后（都按画面方向）· Q 升 · E 降 · 鼠标拖动转视角 · R 视角复位',
  timeLeft: '剩 {s} 秒',
  progress: '已放稳 {placed} / {total} 根',
  bumps: '碰撞 {n} 次',
  readout: Object.freeze({
    gap: '离下方 {h} 米',
    sway: '钢梁摆动 {s} 米',
  }),
  aim: Object.freeze({
    // 该按哪个键：左右、前后各一句，带上剩余量。方向按当前画面算
    left: '按 A 左移（还差 {d} 米）',
    right: '按 D 右移（还差 {d} 米）',
    forward: '按 W 前移（还差 {d} 米）',
    back: '按 S 后移（还差 {d} 米）',
    sideOk: '左右已对准',
    depthOk: '前后已对准',
  }),
  step: Object.freeze({
    toYard: '空钩回料场：按下面的读数，把吊具移到发光的钢梁上方',
    toBeamMiddle: '吊具在钢梁上方，但不在中间：按读数挪到钢梁中间',
    hookResting: '吊具贴着支撑面：按 Q 升起来再移动',
    lowerAtYard: '对准了：按 E 把吊具降下去，吊起这根钢梁',
    waitPickup: '吊起中……',
    hookBlocked: '吊具被挡住了：先按 Q 升高，再按读数移动',
    raiseFromYard: '钢梁贴着料场：按 Q 升到楼顶以上，钢梁不能低空进楼',
    raiseFirst: '钢梁还贴着屋面：先按 Q 升起来',
    raiseOverBeam: '前面有已装好的梁挡着：按 Q 升到它上方再过去',
    blockedByBuilding: '钢梁不能低空进楼：按 Q 升到楼顶以上',
    blockedByBeam: '钢梁被已装好的梁挡住了：按 Q 升高',
    blockedByYard: '钢梁被料场的钢梁挡住了：按 Q 升高',
    onPlacedBeam: '钢梁离已装好的梁太近：按 Q 升高，再挪到空位',
    toTarget: '按下面的读数，把钢梁送到楼顶发光的落点上',
    lowerAtTarget: '对准了：按 E 把钢梁降下去',
    waitSteady: '别动，等钢梁稳住',
  }),
  result: Object.freeze({
    A: '五根梁稳稳放好，一次没碰。吊装班组得力。',
    B: '五根梁都上去了，碰了几次。加派信号工。',
    C: '时间到了，没吊完。改用汽车吊。',
  }),
  next: '继续',
});

// 挖掘机出土（E28）
export const EXC_TEXT = Object.freeze({
  title: '挖掘机出土',
  brief: '这几车土你来装。',
  keys: 'A / D 回转（逆 / 顺时针）· W / S 大臂升降 · Q / E 铲斗收放 · 鼠标拖动转视角 · R 视角复位',
  timeLeft: '剩 {s} 秒',
  progress: '已装满 {trucks} / {total} 车',
  truckFill: '这辆车 {pct}%',
  spilled: '洒掉 {n} 斗',
  readout: Object.freeze({
    bucket: '铲斗',
    full: '满斗',
    empty: '空斗',
    boom: '大臂 {pct}%',
  }),
  step: Object.freeze({
    slewToPile: '按 A / D 把铲斗转到土堆（金色圆圈）上方',
    boomDownAtPile: '按 S 把大臂放下去，铲斗碰到土就挖满',
    closeBucket: '按 Q 把铲斗收回来',
    waitDig: '挖到了，转去卡车',
    slewToTruck: '按 A / D 把铲斗转到卡车车斗（金色圆圈）上方',
    raiseOverTruck: '铲斗太低了：按 W 抬起大臂，升到车斗上方',
    openBucket: '对准车斗：按 E 把铲斗翻过来倒土',
    waitDump: '倒土中……',
  }),
  result: Object.freeze({
    A: '两车全部装满，一斗没洒。进度提前。',
    B: '装了几车，洒了一些。按原计划。',
    C: '没装完。雇外运车队。',
  }),
  next: '继续',
});
