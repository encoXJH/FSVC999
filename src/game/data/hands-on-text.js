// src/game/data/hands-on-text.js — 混凝土浇筑和基坑抽水的面向玩家文字
// 规则与数值在 data/config.js（POUR_* / PUMP_*）；判定在 src/game/concrete-pour.js 和 src/game/pit-pump.js；
// 这里只有屏幕上的句子。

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
  keys: 'A / D 回转（逆 / 顺时针）· W / S 小车前后 · Q / E 吊钩升降 · 鼠标拖动转视角 · R 视角复位',
  timeLeft: '剩 {s} 秒',
  progress: '已放稳 {placed} / {total} 根',
  bumps: '碰撞 {n} 次',
  readout: Object.freeze({
    height: '吊钩离地 {h} 米',
    sway: '钢梁摆动 {s} 米',
    steady: '稳住了',
    swaying: '还在晃',
  }),
  aim: Object.freeze({
    title: '对准',
    far: '离目标 {d} 米',
    near: '已对准',
    low: '比目标低 {d} 米',
    high: '比目标高 {d} 米',
    level: '高度正好',
    // 该按哪个键：回转和小车各一句，带上剩余量（还差多少度、多少米）。
    // 回转写"顺时针 / 逆时针"（俯视时的转向）：视角转了之后"往左 / 往右"会随镜头变，看不出该按哪个
    slewLeft: '按 A 逆时针转（还差 {d}°）',
    slewRight: '按 D 顺时针转（还差 {d}°）',
    trolleyIn: '按 S 小车收回（还差 {d} 米）',
    trolleyOut: '按 W 小车伸出（还差 {d} 米）',
    turnOk: '回转已对准',
    trolleyOk: '小车已对准',
  }),
  step: Object.freeze({
    toYard: '空钩回料场：按 A / D 转到料场（棕色垫板）上方，按 S / W 把小车退到 30 米',
    lowerAtYard: '在料场上方：按 E 把吊钩降下去，吊起下一根',
    waitPickup: '吊起中……',
    raiseFirst: '吊钩比目标低：先按 Q 升到目标高度以上',
    blockedByBuilding: '钢梁不能低空进楼：先按 Q 把吊钩升到楼顶以上，再转过去',
    toTarget: '按下面的读数把钢梁送到金色落点上方',
    lowerAtTarget: '对准了：按 E 降下来',
    raiseAtTarget: '太低了：按 Q 升一点',
    lowerWhileSwaying: '吊钩到位了，钢梁还在晃：按 E 降下来，等它稳住',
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
