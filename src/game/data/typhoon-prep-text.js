// src/game/data/typhoon-prep-text.js — 台风限时抢险的面向玩家文字（T24）
// 规则与数值在 data/config.js；判定在 src/game/typhoon-prep.js；这里只有屏幕上的句子。
export const TYPHOON_PREP_TEXT = Object.freeze({
  title: '台风抢险',
  // 预警时小周在对讲里喊
  alarm: '台风要登陆了！{seconds} 秒内把工地收拾好。',
  // 面板上的玩法说明：玩家要知道找什么、长什么样、点哪里
  brief: '按清单逐个处理现场的金色标记。',
  howto: '带金色边框的就是可以点的目标；点完变成绿色。',
  // 三类目标：名字和"在画面里长什么样"
  kinds: Object.freeze({
    crane: '塔吊',
    camp: '工棚',
    muster: '撤人',
  }),
  looks: Object.freeze({
    crane: '点塔身，停吊并卸下臂架',
    camp: '成排的蓝色板房，金框罩着整片',
    muster: '校门内的空地，一根金色立柱',
  }),
  goal: '清单都点完，就是全面防台；漏掉太多，台风会照常刮走东西。',
  // 倒计时与进度
  timeLeft: '剩 {s} 秒',
  // 结果：按档位给一句话
  result: Object.freeze({
    full: '全场停工两天，班组负责完成剩余防护。',
    partial: '只完成了部分防护，仍有受损风险。',
    none: '防护不足，台风登陆时全场停工。',
  }),
  level: Object.freeze({ full: '全面防台', partial: '部分防台', none: '防护不足' }),
  // 自动模式（无人演示、调试）跳过时用
  auto: '（自动）按全面防台处理。',
});
