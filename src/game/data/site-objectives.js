export const FIRST_WORK_GOALS = Object.freeze({
  A: { packages: ['P02', 'P03'], required: 1, track: '教学主楼或图书馆' },
  B: { packages: ['P06', 'P07', 'P09'], required: 1, track: '宿舍或食堂' },
  C: { packages: null, required: 2, track: '至少两个建筑工作面' },
});

export const SITE_OBJECTIVE_BRIEFS = Object.freeze({
  E02: {
    title: '场平交接 · 决定首批工作面',
    task: '决定接下来先把施工力量放在哪一边。选完可以回到「现场目标」，看真实开工日期。',
    options: {
      A: '提高教学主楼、图书馆的优先级；仍需队伍和工作面到位。',
      B: '提高宿舍、食堂的优先级；不是立即开工或保证按期。',
      C: '不额外调整工程包的优先级，让现有调度继续分配队伍。',
    },
  },
  E04: {
    title: '第一次防台 · 保护施工现场',
    task: '这次由你平衡停工与风险。台风过境后，这一场的直接损失和重伤结果会单独记录。',
    options: {
      A: '花钱加固并安排停工；按全面防台结算本场台风。',
      B: '只处理塔吊；本场仍可能有直接损失和人员风险。',
      C: '保留当前施工安排；承担未防护时的台风风险。',
    },
  },
});

export const SITE_GOAL_TEXT = Object.freeze({
  label: '现场目标', handoff: '场平交接', storm: '第一次防台',
  handoffProgress: '场平 {percent}% · 完成后选开工顺序',
  handoffReady: '场平完成 · 选首批工作面',
  handoffStatus: '第 {day} 天完成场平。',
  handoffNext: '场平完成后，由你决定首批工作面。',
  unpicked: '等你决定。', picked: '你选了「{choice}」。',
  trackShort: '跟进开工 · {track}', track: '关注{track}的实际开工日期。',
  started: '第 {day} 天 · {name}开工', startsSummary: '已有 {count} 处建筑工作面开工', beforeChoice: '选方案前已开工',
  followDig: '已开工 · 跟进首个基坑开挖',
  followDigHint: '已有相关工作面在选方案前开工，接下来跟进实际完成的开挖。',
  excavated: '第 {day} 天 · {name}完成开挖',
  digLegacy: '相关工作面已完成开挖，旧档没有确切日期。',
  locate: '定位工区',
  weatherWatch: '关注天气预报，等第一次防台预警。',
  forecast: '台风将至 · 待你拍板', forecastDate: '预警已到，预计第 {day} 天登陆。',
  chosenStorm: '方案已选 · 等台风过境', waitStorm: '方案已记录；第 {day} 天按真实规则结算。',
  archive: '早期记录 · 开工与第一次防台',
  stormAfter: '防台结果 · 损失 {loss} 万', stormLegacy: '台风已过 · 旧档无单场记录',
  directLoss: '第 {day} 天过境，直接损失 {loss} 万。',
  severe: '本场台风触发重伤事故。', noSevere: '本场台风未触发重伤事故。',
  legacyLoss: '旧档只保留累计台风损失，不能用它推断本场结果。',
});
