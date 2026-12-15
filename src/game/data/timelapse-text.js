// src/game/data/timelapse-text.js — 本局延时片的面向玩家文字（T24）
// 规则与数值在 data/config.js；记录与回放插值在 src/game/timelapse.js；这里只有屏幕上的句子。
export const TIMELAPSE_TEXT = Object.freeze({
  title: '你这一局的延时摄影',
  subtitle: '第 {day} 天',
  // 回放时的事件字幕
  marks: Object.freeze({
    typhoon: '台风过境，全场停工',
    topping: '主体封顶',
    semester: '开学交付达标',
    done: '竣工',
  }),
  replay: '再看一遍',
  skip: '跳过',
  // 进度条上的小标记名（无障碍标签）
  markLabel: '{name}（第 {day} 天）',
  empty: '这一局太短，没有可回放的记录。',
});
