// src/game/data/truss-lift-text.js — 网架吊装的面向玩家文字（T24）
// 规则与数值在 data/config.js；判定在 src/game/truss-lift.js；这里只有屏幕上的句子。
export const TRUSS_LIFT_TEXT = Object.freeze({
  title: '网架吊装',
  // 开场对讲只一句：玩法说明在面板上，玩家此刻要动手操作。
  brief: '网架交给你吊了。',
  keys: '← → ↑ ↓ 移动吊钩 · Q 升 · E 降 · 鼠标拖动转视角 · R 视角复位',
  timeLeft: '剩 {s} 秒',
  progress: '已放稳 {placed}/{total}',
  bumps: '碰撞 {n} 次',
  // 当前这一步该做什么（规则层 trussHint 给出键，这里给句子和要按的键）
  step: Object.freeze({
    toYard: '按 ↓ 把吊钩移到料场（棕色垫板）上方',
    lowerAtYard: '按 E 把吊钩降到料场上，吊起下一段',
    toSlot: '按 ↑ 把构件送到最远的金色落点上方',
    liftOver: '前面是已装好的段：先按 Q 升到 3 米以上再过去',
    // 吊钩贴着屋面时不能平移（规则如此），提示里要写清升起来之后去哪里
    liftToYard: '吊钩贴着屋面，不能平移：先按 Q 升起来，再按 ↓ 回料场',
    liftToSlot: '吊钩贴着屋面，不能平移：先按 Q 升起来，再按 ↑ 送到最远的金色落点',
    lowerAtSlot: '按 E 把构件降到落点上',
    waitStop: '别动，等吊钩停稳',
  }),
  // 读数：吊钩离地高度和当前速度（放稳要求：离地低于 0.5 米、速度低于 1.2 米/秒）
  readout: Object.freeze({ height: '吊钩离地 {h} 米', speed: '速度 {v} 米/秒', slow: '够慢', fast: '太快' }),
  // 对准读数：离目标多远、偏在哪边、风往哪吹（箭头按当前画面朝向，镜头转了会跟着变）
  aim: Object.freeze({
    title: '对准',
    far: '离目标 {d} 米',
    near: '已进入范围',
    offset: '偏{side} {d} 米',
    sides: Object.freeze({ left: '左', right: '右', far: '远', near: '近' }),
    wind: '风 {level}',
    windLevels: Object.freeze({ calm: '微风', breeze: '有风', strong: '风大' }),
    windPush: '风正往{side}推',
  }),
  // 结果：按换算出的原选项给一句话
  result: Object.freeze({
    A: '6 段全部稳稳放好，一次没碰。整体提升。',
    C: '放满了，但碰了几次。分块吊装，老陈指挥。',
    B: '时间到了，没放满。改成高空散装。',
  }),
  next: '继续',
  auto: '（自动）按整体提升处理。',
  // 机会次数：面板上一直标注"第几次、还剩几次"
  attempt: '第 {n} / {total} 次',
  attemptLast: '第 {n} / {total} 次 · 这是最后一次机会',
  retryHint: '没拿到最好的结果可以再试一次（共 {total} 次机会）',
  // 结果出来后：还能重来时给"再试一次"，并说明上一次差在哪
  retry: '再试一次（还剩 {left} 次）',
  retryWhy: Object.freeze({
    B: '上次时间到了，只放稳 {placed} / {total} 段。再来一次：吊起后先升到 3 米以上再平移，能少走弯路。',
    C: '上次 6 段都放稳了，但碰了 {bumps} 次。再来一次：经过已装好的段之前先升到 3 米以上，一次不碰就是整体提升。',
  }),
});
