// src/game/data/inspection-text.js — 巡检找茬的面向玩家文字（T24）
// 规则与数值在 data/config.js；判定在 src/game/inspection.js；这里只有屏幕上的句子。
export const INSPECTION_TEXT = Object.freeze({
  title: '安全巡检',
  brief: '小周把整改单交给你：工地上有 6 处隐患。转动镜头，把它们找出来点一下。',
  keys: '点一处隐患算找到一处 · 拖动鼠标转镜头 · 滚轮缩放',
  timeLeft: '剩 {s} 秒',
  progress: '已找到 {found}/{total}',
  // 六类隐患：每处显示的样子和名字
  kinds: Object.freeze({
    edge: '临边缺口',
    box: '配电箱没上锁',
    helmet: '没戴安全帽',
    rebar: '钢筋堆在通道上',
    ladder: '脚手架缺一道护栏',
    fire: '灭火器过期',
  }),
  // 找到时的提示
  found: '找到一处：{name}。',
  // 结果：按换算出的原选项给一句话
  result: Object.freeze({
    A: '6 处几乎都找出来整改了。小周把你的签字看了很久。',
    B: '只找出最要紧的几处。剩下的，小周说她盯着。',
    C: '几乎没找出来。整改单被你压在了抽屉里。',
  }),
  next: '继续',
});
