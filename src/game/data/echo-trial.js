export const ECHO_CHAPTER = Object.freeze({
  id: 'term-echo', day: 6, name: '惊蛰 · 工地回响',
  description: '在配电箱上亲手接线，跟着小周去雨里的工地，再翻开只记录本次选择的纪念册节选。',
});

export const ECHO_TRIAL = Object.freeze({ seed: 20230391, rainUntil: 14, endDay: 15, speed: 3, surroundingsDelayMs: 1600, eventId: 'J_jingzhe' });
export const ECHO_SCENE = Object.freeze({ x: 0, y: 0.18, z: 80, radius: 44, narrowRadius: 47, seconds: 0.95 });
// 配电点的镜头取景（相对配电点坐标）。宽屏时面板在左、配电箱放右半屏；窄屏时面板在下、配电箱放上半屏。
export const ECHO_SHOTS = Object.freeze({
  wide: { frame: [-2.6, 1.5, 0.9], from: [-2.6, 5.7, 12.5], seconds: 0.9 },
  narrow: { frame: [0, -2.2, 0.9], from: [0, 5.5, 21], seconds: 0.9 },
});

export const ECHO_TEXT = Object.freeze({
  recommended: '推荐试玩 · 不影响正式存档',
  preview: '在配电箱上亲手接线，再去雨里的工地看看它带来了什么。',
  phases: { choice: '01 / 03 · 雨前决定', site: '02 / 03 · 雨中现场', book: '03 / 03 · 记住结果' },
  briefing: '大雨要来了。你是项目经理，给临时用电定一个方案。',
  choiceSaved: '方案已记下。下雨后，你会在现场看到它带来的结果。',
  visit: '去雨里看现场', arriving: '春雨落下，镜头正转向临时配电点…',
  scene: '临时配电点', before: '你在雨前选了', today: '现场发生了',
  repair: '补做防雷检查', skipRepair: '暂不补救', followSite: '看看后来怎么样',
  statuses: {
    risk: { title: '配电箱已停用，来得及补救', light: '隐患待查', text: '大雨中，小周发现这处临电有隐患，已经先停用。现在可以补做检查，也可以先不补救、看看后果。' },
    ok: { title: '雨前检查派上了用场', light: '检查通过', text: '小周按你在雨前定下的方案复查了临电，接地和漏电保护都已落实。' },
    rescued: { title: '补检完成，隐患排除', light: '补检完成', text: '小周补做了临时用电检查，处理了这处隐患。你仍答错了那道题，但改变了现场结果。' },
    miss: { title: '未补救，发生了用电事故', light: '事故处置', text: '这次没有及时补检，春雨中发生了临时用电事故。小周正在组织断电和处置。' },
  },
  heading: '纪念册节选 · 惊蛰',
  note: '这是短试玩留下的记录，不代表校园已经竣工，也不写入正式存档。',
  noOutcome: '试玩结束时，先前的用电风险尚未结算。这一页不把未发生的事写成事实。',
  read: '翻开纪念册节选', replay: '重玩本章', home: '返回主页',
  recordChoice: '雨前 · 第 {day} 天', recordRescue: '雨中 · 第 {day} 天', recordResult: '结果 · 第 {day} 天',
  recordPending: '结果 · 尚未结算', recordedRescue: '你请小周补做了防雷检查。',
  entries: '节气回响实录', factLine: '第 {day} 天 · {text}',
  memoryHeading: '小周后来记得',
});
