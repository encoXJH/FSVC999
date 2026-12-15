// src/game/data/term-tasks.js — 节气卡的动手题（10-JIEQI §4.4）
// 数值、判定表和所有面向玩家的文字都在这里；规则在 src/game/term-tasks.js，界面在 src/game/ui/term-card.js。
// 事件卡面（term-cards.js）只带 kind / goal / terminals / tools，不带 solution 和 faults：
// 正确接法与错接现象留在规则层，界面读不到。
//
// 惊蛰在三维场景中标注巡检位置。沿用旧存档的字段名，不模拟电气接线。
export const TERM_TASK_TEXT = Object.freeze({
  badge: '现场任务',
  wiring: Object.freeze({
    tools: '巡查记录', terminals: '检查位置',
    hint: '选一条记录，再点下面的位置或场景里的编号。仅作隐患辨认，请勿自行操作电气设备。',
    placed: '已标记', unplaced: '请选择位置',
    replaced: '{terminal}的标记已更新。', left: '还有 {n} 处未标记', ready: '三处都已标记，请交给小周复核。',
    undo: '撤销', reset: '重置', submit: '提交巡查单',
    picked: '你的标记', answer: '复核结果', incomplete: '请标完三个位置。',
    radio: '请把三条巡查记录标到对应的位置，再提交巡查单。',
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

export const TERM_TASKS = Object.freeze({
  jingzhe: {
    term: 'jingzhe', kind: 'wiring',
    goal: '雨前巡查 · 哪处需要复核？',
    terminals: [
      { id: 'earth', label: '① 警戒区', note: '左侧围栏' },
      { id: 'case', label: '② 配电箱', note: '正面箱门' },
      { id: 'load', label: '③ 用电设备', note: '右侧机具' },
    ],
    tools: [
      { id: 'ground', label: '人员误入', note: '隔离带有缺口' },
      { id: 'rcd', label: '雨水渗入', note: '箱门关不严' },
      { id: 'mat', label: '异常振动', note: '电机有异响' },
    ],
    solution: { ground: 'earth', rcd: 'case', mat: 'load' },
    faults: {
      ground: { case: '隔离带缺口在警戒区。', load: '隔离带缺口在警戒区。' },
      rcd: { earth: '进水记录指向配电箱。', load: '进水记录指向配电箱。' },
      mat: { case: '异常振动来自右侧机具。', earth: '异常振动来自右侧机具。' },
    },
    ok: '三处位置都对了。小周已封闭现场，等专业人员复查。',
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
