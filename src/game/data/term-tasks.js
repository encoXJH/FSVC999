// src/game/data/term-tasks.js — 节气卡的动手题（10-JIEQI §4.4）
// 数值、判定表和所有面向玩家的文字都在这里；规则在 src/game/term-tasks.js，界面在 src/game/ui/term-card.js。
// 事件卡面（term-cards.js）只带 kind / goal / terminals / tools，不带 solution 和 faults：
// 正确接法与错接现象留在规则层，界面读不到。

export const TERM_TASK_TEXT = Object.freeze({
  badge: '动手题',
  goal: '动手任务',
  tools: '器材', terminals: '端子',
  hint: '点一样器材，再点它要接的端子。也可以直接在画面里的配电箱上点。接错了可以拆掉重来。',
  placed: '已接到', unplaced: '手里拿着', empty: '空着',
  replaced: '{terminal}上原来接的是{from}，已换成{to}。',
  left: '还有 {n} 个端子空着。', ready: '三处都接好了，可以通电。',
  undo: '拆掉最后一根', reset: '全部拆掉', submit: '通电试一下',
  incomplete: '还有端子空着，先接完再通电。',
  picked: '你的接法', answer: '正确接法',
  radio: '这道题要亲手做：到配电箱上把器材接到端子，再点“通电试一下”。',
});

// 惊蛰·防雷：临时配电箱的三个端子。
// 正确接法：接地线 → 接地极；漏电保护器 → 箱体外壳；绝缘垫 → 用电设备。
// 器材是"绑"在端子上的：每个端子最多接一样，每样器材只能用一个端子。
export const TERM_TASKS = Object.freeze({
  jingzhe: {
    term: 'jingzhe',
    kind: 'wiring',
    goal: '让这台临时配电箱在雷雨天也能安全送电。',
    terminals: [
      { id: 'earth', label: '接地极', note: '打入地下的镀锌角钢' },
      { id: 'case', label: '箱体外壳', note: '铁皮箱体，漏电时可能带电' },
      { id: 'load', label: '用电设备', note: '塔吊和振捣棒的电源接口' },
    ],
    tools: [
      { id: 'ground', label: '接地线', note: '黄绿双色铜线，一头压着接地扁钢' },
      { id: 'rcd', label: '漏电保护器', note: '检测到漏电就自动跳闸' },
      { id: 'mat', label: '绝缘垫', note: '铺在设备脚下，隔开人和地' },
    ],
    // 正确接法；顺序无关。
    solution: { ground: 'earth', rcd: 'case', mat: 'load' },
    // 每样器材接错位置时，通电后看到的现象。
    faults: {
      ground: {
        case: '接地线接在了箱体外壳上：雷电流顺着箱体走，没有导入大地，箱体照样带电。',
        load: '接地线接在了用电设备上：设备外壳带电时电流才往地里走，箱体本身没有保护。',
      },
      rcd: {
        earth: '漏电保护器接在了接地极上：它保护的是接地线，不是人。',
        load: '漏电保护器接在了用电设备上：设备漏电它才跳闸，箱体外壳带电时没人管。',
      },
      mat: {
        earth: '绝缘垫铺在了接地极旁边：人站在设备前照样踩在湿地上。',
        case: '绝缘垫贴在了箱体外壳上：人碰箱体时仍然站在湿地上。',
      },
    },
    ok: '三处都接对了：接地线把雷电流导入大地，漏电保护器守着箱体外壳，绝缘垫隔开了人和地。',
  },
});
