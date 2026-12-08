// src/game/data/hands-on-text.js — 混凝土浇筑和基坑抽水的面向玩家文字
// 规则与数值在 data/config.js（POUR_* / PUMP_*）；判定在 src/game/concrete-pour.js 和 src/game/pit-pump.js；
// 这里只有屏幕上的句子。

// 混凝土浇筑（E24 寒潮）
export const POUR_TEXT = Object.freeze({
  title: '混凝土浇筑',
  // 开场对讲只一句：玩法说明在面板上，玩家此刻要动手操作
  brief: '这一板混凝土交给你来浇。',
  keys: '← → 移动布料杆 · 按住空格出料',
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
  keys: '← → 移动抽水管 · 按住空格抽水',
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
