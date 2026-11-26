// src/game/data/achievements.js — 03-DATA §11 成就（16 个）
export const ACHIEVEMENTS = Object.freeze([
  { key: 'luban',         name: '鲁班之志',     cond: 'quality>=92 && grade=="S"' },
  { key: 'zero_accident', name: '零事故',       cond: 'accidents.total==0' },
  { key: 'on_semester',   name: '准时开学',     cond: 'milestones.M3.onTime' },
  { key: 'xiaoyu',        name: '小雨的宿舍',   cond: 'flags.xiaoyu_enrolled && milestones.M3.onTime' },
  { key: 'well',          name: '古井留声',     cond: 'flags.well=="protected" || flags.well=="moved"' },
  { key: 'clean_hands',   name: '清白',         cond: 'flags.clean_hands' },
  { key: 'typhoon_x2',    name: '风雨同舟',     cond: 'flags.typhoon1=="full" && flags.typhoon2=="full" && stats.typhoonDamage==0' },
  { key: 'reunion',       name: '团圆',         cond: 'flags.reunion' },
  { key: 'night_sparks',  name: '焊花',         cond: 'stats.nightDays>=60 && stats.nightAccidentFree' },
  { key: 'thrifty',       name: '精打细算',     cond: 'profit>=0.12' },
  { key: 'one_sentence',  name: '一句话的力量', cond: 'stats.radioValid>=30' },
  { key: 'listener',      name: '倾听者',       cond: 'all npcs talks>=3' },
  { key: 'hundred_days',  name: '提前百日',     cond: 'finishDay<899' },
  { key: 'comeback',      name: '逆风翻盘',     cond: 'stats.minCash<-5000 && profit>=0' },
  { key: 'master',        name: '薪火',         cond: 'flags.apprentice' },
  { key: 'stone',         name: '校石有字',     cond: 'stones.length>0' },
]);
