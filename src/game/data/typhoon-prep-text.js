// src/game/data/typhoon-prep-text.js — 台风限时抢险（T24）的面向玩家文字
// 规则与数值在 data/config.js；判定在 src/game/typhoon-prep.js；这里只有屏幕上的句子。
export const TYPHOON_PREP_TEXT = Object.freeze({
  title: '台风抢险',
  // 预警时李工在对讲里喊
  alarm: '台风要登陆了！{seconds} 秒内把工地收拾好：点塔吊降臂，点工棚加固，点集合点撤人。',
  hint: '点一样处理一样。塔吊降臂最要紧，工棚和撤人也别落下。',
  // 三类目标
  kinds: Object.freeze({ crane: '塔吊', camp: '工棚', muster: '撤人' }),
  done: '已处理',
  pending: '待处理',
  // 倒计时与进度
  timeLeft: '剩 {s} 秒',
  progress: '完成 {done}/{total}',
  // 结果：按档位给一句话
  result: Object.freeze({
    full: '全部收拾妥当。塔吊降臂、工棚加固、人员撤离，一样没落。',
    partial: '抢下了一部分。塔吊降了臂，工棚和撤人没来得及全做完。',
    none: '来不及了。风已经上来了，工地还按原样在干。',
  }),
  level: Object.freeze({ full: '全面防台', partial: '只降塔吊', none: '没防' }),
  // 自动模式（无人演示、调试）跳过时用
  auto: '（自动）按全面防台处理。',
});
