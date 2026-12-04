// 10-JIEQI §6.1：建议不包含指令或效果；真正的选项与结算以 04 §3 为准。
const typhoon = {
  recommended: 'A',
  advice: '我建议全面防台。只降塔吊顾不上临建，抢工则要自己承担台风损失。',
  aliases: { A: ['全面防台', '全面防台，塔吊全部降臂，停工两天'], B: ['只降塔吊'], C: ['抢工'] },
};

export const MANAGER_DECISIONS = Object.freeze({
  E04: typhoon,
  E17: typhoon,
  E08: {
    recommended: 'B',
    advice: '我建议轮流返乡。大家都能抽空回家，工地也不断线；这段时间做得慢，还得多花一笔钱。',
    aliases: { A: ['全员返乡'], C: ['留守赶工'] },
  },
});

export const MANAGER_DECISION_TEXT = Object.freeze({
  pending: '待经理拍板',
  byline: '李工建议',
  recommended: '李工推荐',
  help: '方案尚未执行。请点选一项，或对讲明确报出「选 A / B / C」。',
  clarify: '经理，方案还没执行。请点选一项，或明确说「选 A」「选 B」「选 C」。',
  stale: '这项决定当前不再等待确认。',
  recorded: '经理已拍板：{choice}',
});
