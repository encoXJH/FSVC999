// src/game/data/term-tasks.js — 节气卡的动手题（10-JIEQI §4.4）
// 数值、判定表和所有面向玩家的文字都在这里；规则在 src/game/term-tasks.js，界面在 src/game/ui/term-card.js。
// 事件卡面（term-cards.js）只带 kind / goal / terminals / tools，不带 solution 和 faults：
// 正确接法与错接现象留在规则层，界面读不到。
//
// 共 6 道（2026-12-13 从 1 道加到 6 道）：惊蛰接线的器材和端子是固定的实物；其余 5 道是"把东西配到该去的位置"，
// 考的是各卡原有的知识点——正确答案取自该卡原来的正确选项，错接说明取自原来的错误选项和讲解，不新增事实。
// 只有 kind: 'wiring' 的惊蛰在三维配电箱上做（界面会收起侧栏、镜头飞到配电箱）；其余 5 道只在卡面上做。
//
// 卡面上"东西"和"位置"两列的显示顺序由题目决定（order）：固定、可复现，且保证不会"上下相连"
//（第一样东西的答案不在第一个位置），否则照着第一行配第一行就全对（用户指出）。
// 规则层判定看的是 id，不看顺序，所以打乱不影响判定。

// 文字分两套：wiring 是惊蛰接线的说法（器材、端子、通电），match 是"配到该去的位置"的说法（东西、位置、提交）。
// 界面上显示哪一套由题目的 kind 决定（term-card.js 的 buildTask、events.js 的 applyTask）。
export const TERM_TASK_TEXT = Object.freeze({
  badge: '动手题',
  wiring: Object.freeze({
    tools: '器材', terminals: '端子',
    hint: '点一样器材，再点它要接的端子。也可以直接在画面里的配电箱上点。接错了可以拆掉重来。',
    placed: '已接到', unplaced: '手里拿着',
    replaced: '{terminal}上原来接的是{from}，已换成{to}。',
    left: '还有 {n} 个端子空着。', ready: '三处都接好了，可以通电。',
    undo: '拆掉最后一根', reset: '全部拆掉', submit: '通电试一下',
    picked: '你的接法', answer: '正确接法',
    incomplete: '还有端子空着，先接完再通电。',
    radio: '这道题要亲手做：到配电箱上把器材接到端子，再点“通电试一下”。',
  }),
  match: Object.freeze({
    tools: '要安排的东西', terminals: '位置',
    hint: '点一样东西，再点它该去的位置。配错了可以撤回重来。',
    placed: '已放在', unplaced: '手里拿着',
    replaced: '{terminal}上原来放的是{from}，已换成{to}。',
    left: '还有 {n} 个位置空着。', ready: '三处都配好了，可以提交。',
    undo: '撤回最后一处', reset: '全部撤回', submit: '提交',
    picked: '你的安排', answer: '正确安排',
    incomplete: '还有位置空着，先配完再提交。',
    radio: '这道题要亲手做：在节气卡上把东西配到该去的位置，再点“提交”。',
  }),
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

  // 清明·雨季开挖：题面是"这坑怎么挖才稳妥"，正确做法是坑顶截水、坑底集水、挖出的土远离坑边。
  qingming: {
    term: 'qingming',
    kind: 'match',
    goal: '春雨要下一连几天：给基坑安排三样东西，让它雨季也挖得稳。',
    terminals: [
      { id: 'pit_top', label: '坑顶', note: '基坑上口一圈，雨水会从这里往坑里流' },
      { id: 'pit_bottom', label: '坑底', note: '基坑最下面，积水会汇到这里' },
      { id: 'far', label: '远离坑边', note: '离坑口至少几米外，不给坑壁加压' },
    ],
    tools: [
      { id: 'ditch', label: '截水沟', note: '沿着坑顶挖的一圈沟，把地表水引走' },
      { id: 'sump', label: '集水井', note: '坑底的低洼处，水泵从这里抽水' },
      { id: 'spoil', label: '挖出的土', note: '开挖时挖出来的大量土方' },
    ],
    solution: { ditch: 'pit_top', sump: 'pit_bottom', spoil: 'far' },
    faults: {
      ditch: {
        pit_bottom: '截水沟挖在了坑底：雨水早就顺着坑壁流进来了，沟只能接住最后一点。',
        far: '截水沟挖在了远处：坑顶这一圈没有挡住，雨水照样往坑里灌。',
      },
      sump: {
        pit_top: '集水井留在了坑顶：坑底的水没有地方汇，水泵也抽不到。',
        far: '集水井留在了远处：坑里的水得等它自己流过去，坑底早就泡软了。',
      },
      spoil: {
        pit_top: '挖出的土堆在了坑边：土吸饱了水又重又软，坑壁被压得更容易滑塌。',
        pit_bottom: '挖出的土堆在了坑底：坑底被垫高，积水排不出去。',
      },
    },
    ok: '三处都配对了：坑顶的截水沟把雨水引走，坑底的集水井让水泵抽得上水，挖出的土远离坑边不给坑壁加压。',
  },

  // 小暑·导线发热：同样大的电流，越细的电阻越大、发热越多；大功率设备要配粗电缆。
  xiaoshu: {
    term: 'xiaoshu',
    kind: 'match',
    goal: '配电箱里有一路在发烫：给三种用电设备配上合适的电缆。',
    terminals: [
      { id: 'thin', label: '细线', note: '截面小，电阻大' },
      { id: 'thick', label: '粗电缆', note: '截面大，电阻小' },
      { id: 'none', label: '不接', note: '这一路用不上电缆' },
    ],
    tools: [
      { id: 'tower', label: '塔吊', note: '几十千瓦的大功率设备' },
      { id: 'lamp', label: '照明灯', note: '几百瓦的小功率设备' },
      { id: 'idle', label: '备用回路', note: '暂时没有设备接的一路' },
    ],
    solution: { tower: 'thick', lamp: 'thin', idle: 'none' },
    faults: {
      tower: {
        thin: '塔吊接了细线：同样大的电流下细线电阻大，发热多——发烫的就是这一路。',
        none: '塔吊没有接电缆：设备开不了工。',
      },
      lamp: {
        thick: '照明灯接了粗电缆：电阻是小了，可灯只要那么小的电流，粗线用不上，也难接到灯头上。',
        none: '照明灯没有接电缆：这一路不亮。',
      },
      idle: {
        thin: '备用回路接了细线：没有设备用电，却白占了一路线。',
        thick: '备用回路接了粗电缆：没有设备用电，却白占了一路粗电缆。',
      },
    },
    ok: '三处都配对了：大功率的塔吊用粗电缆，电阻小、发热少；小功率的照明灯用细线就够；备用回路不用接。',
  },

  // 立秋·防台：吊臂松开回转制动后会被风吹到顺风方向，迎风面积最小；锁死反而横着挨吹。
  liqiu: {
    term: 'liqiu',
    kind: 'match',
    goal: '台风要来了：给工地上三样怕风的东西安排防台做法。',
    terminals: [
      { id: 'free', label: '松开制动', note: '让它能跟着风自由转动' },
      { id: 'lower', label: '降到最低', note: '把高处的东西放下来' },
      { id: 'tie', label: '拉缆风绳', note: '从几个方向拉住它' },
    ],
    tools: [
      { id: 'jib', label: '塔吊吊臂', note: '几十米长，挂在塔顶' },
      { id: 'hook', label: '吊钩', note: '空钩悬在半空' },
      { id: 'shed', label: '工棚', note: '工人住的临建板房' },
    ],
    solution: { jib: 'free', hook: 'lower', shed: 'tie' },
    faults: {
      jib: {
        lower: '吊臂降到了最低：吊臂横在风里，迎风面积没有变小，锁死一样危险。',
        tie: '吊臂用缆风绳拉死了：横着挨吹，塔身受到的风力最大。',
      },
      hook: {
        free: '吊钩留在半空"自由转动"：空钩在风里摆来摆去，容易撞到楼。',
        tie: '吊钩用缆风绳拉着：绳子吃不上力，钩子照样在风里晃。',
      },
      shed: {
        free: '工棚"松开制动"：板房不会自己转向，风一掀就翻了。',
        lower: '工棚"降到最低"：板房已经贴地了，再降就进地里了。',
      },
    },
    ok: '三处都配对了：吊臂松开制动，让它自己转到顺风方向，迎风面积最小；吊钩降到最低，不在风里晃；工棚拉紧缆风绳。',
  },

  // 立冬·一氧化碳：木炭不通风燃烧会产生一氧化碳；取暖要通风、烟道要通、电暖器远离可燃物。
  lidong: {
    term: 'lidong',
    kind: 'match',
    goal: '天冷了，宿舍里三处取暖的做法各归其位。',
    terminals: [
      { id: 'vent', label: '开窗通风', note: '让屋里的空气和外面换' },
      { id: 'flue', label: '接好烟道', note: '把燃烧的废气排到屋外' },
      { id: 'away', label: '远离可燃物', note: '离床铺、衣物、纸箱远一点' },
    ],
    tools: [
      { id: 'charcoal', label: '木炭火盆', note: '明火燃烧，屋里门窗关着' },
      { id: 'stove', label: '取暖炉', note: '烧煤或烧柴的炉子' },
      { id: 'heater', label: '电暖器', note: '不发烟，但表面很烫' },
    ],
    solution: { charcoal: 'vent', stove: 'flue', heater: 'away' },
    faults: {
      charcoal: {
        flue: '木炭火盆接了烟道：火盆没有烟道可接，废气还是留在屋里。',
        away: '木炭火盆只"远离可燃物"：屋里照样不通风，一氧化碳照样积起来。',
      },
      stove: {
        vent: '取暖炉只开了窗：废气没有排出去，风一吹又灌回屋里。',
        away: '取暖炉只"远离可燃物"：炉子的废气全留在屋里。',
      },
      heater: {
        vent: '电暖器旁边开窗：电暖器不发烟，开窗防不了一氧化碳，倒把热气放跑了。',
        flue: '电暖器接了烟道：电暖器没有废气，烟道用不上。',
      },
    },
    ok: '三处都配对了：木炭火盆最危险，屋里必须通风；取暖炉的废气要由烟道排到屋外；电暖器不发烟，但要远离可燃物。',
  },

  // 大雪·低温拆模：气温低，水化反应慢，强度长得慢；没到强度不能拆模，要保温养护。
  daxue: {
    term: 'daxue',
    kind: 'match',
    goal: '气温降到了个位数：给三处刚浇的混凝土安排做法。',
    terminals: [
      { id: 'keep', label: '保温养护', note: '盖保温材料，把热量留住' },
      { id: 'wait', label: '等强度上来', note: '多等几天，不急着拆' },
      { id: 'strip', label: '照常拆模', note: '按夏天的节奏来' },
    ],
    tools: [
      { id: 'slab', label: '刚浇的楼板', note: '正盖着模板，强度还很低' },
      { id: 'beam', label: '梁和柱的侧模', note: '木工班长在催着拆' },
      { id: 'summer', label: '夏天浇的旧楼板', note: '早过了养护期，强度已经上来' },
    ],
    solution: { slab: 'keep', beam: 'wait', summer: 'strip' },
    faults: {
      slab: {
        wait: '刚浇的楼板只"等强度上来"：不保温，气温低，水化反应慢，强度照样长得慢。',
        strip: '刚浇的楼板"照常拆模"：强度没到就拆，楼板会开裂，严重的会坍塌。',
      },
      beam: {
        keep: '梁柱的侧模"保温养护"：侧模一直不拆，混凝土散热慢，但木工班长的活全压住了。',
        strip: '梁柱的侧模"照常拆模"：气温低，强度长得慢，没到拆模强度就拆，构件会开裂。',
      },
      summer: {
        keep: '夏天浇的旧楼板"保温养护"：它早过了养护期，保温是白费材料和人工。',
        wait: '夏天浇的旧楼板"等强度上来"：强度早就上来了，再等只是耽误工期。',
      },
    },
    ok: '三处都配对了：刚浇的楼板要保温养护，把水化反应需要的温度留住；梁柱侧模等强度上来再拆；夏天浇的旧楼板强度已经上来，照常拆模。',
  },
});
