// src/game/data/aliases.js — 03-DATA §15 离线解析别名表
export const PKG_ALIASES = Object.freeze({
  P01: ['场地', '场平', '围挡', '临建', '平整'],
  P02: ['教学楼', '主楼', '城堡', '教学区', '教学主楼'],
  P03: ['图书馆', '北楼'],
  P04: ['五四大厅', '大厅', '中庭'],
  P05: ['正门', '门楼', '城门'],
  P06: ['西北宿舍', '北宿舍', '西宿舍', '斜宿舍'],
  P07: ['C形宿舍', 'C宿舍', '弧形宿舍', '连廊', '二楼平台'],
  P08: ['行政楼', '办公楼'],
  P09: ['食堂', '饭堂'],
  P10: ['风雨长廊', '长廊', '船'],
  P11: ['实训楼'],
  P12: ['体育馆', '网架', '场馆'],
  P13: ['综合楼', '实验楼', '东区'],
  P14: ['东南宿舍', '南宿舍', '绿宿舍'],
  P15: ['运动场', '操场', '跑道', '看台'],
  P16: ['护城河', '水系', '道路', '景观', '绿化', '校石', '喷泉'],
});

// 组别名（一个词对应多个包）
export const GROUP_ALIASES = Object.freeze({
  '宿舍': ['P06', 'P07', 'P14'],
  '所有宿舍': ['P06', 'P07', 'P14'],
  '开学要用的': ['P02', 'P06', 'P07', 'P09'],
  '开学那几个': ['P02', 'P06', 'P07', 'P09'],
  '室外': ['P15', 'P16'],
  '景观工程': ['P15', 'P16'],
});

export const TRADE_ALIASES = Object.freeze({
  earth: ['土方', '挖掘', '挖机'],
  structure: ['结构', '主体', '钢筋', '木工', '模板', '混凝土'],
  finish: ['装饰', '装修', '外装', '幕墙', '涂料'],
  crane: ['塔吊', '吊车', '塔机'],
});

// 数字
export const NUM_WORDS = Object.freeze({
  '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5,
  '六': 6, '七': 7, '八': 8, '九': 9, '十': 10,
  '几个': 2, '一些': 2, '全部': -1, '所有': -1,   // -1 表示"当前数量"
});

// 动作词
export const ACTION_WORDS = Object.freeze({
  hire: ['招', '雇', '加', '调来', '进场', '再来'],
  dismiss: ['撤', '退', '解散', '遣散', '减'],
  rent_crane: ['租'],
  return_crane: ['拆'],
  set_priority_high: ['优先', '先做', '抢', '赶'],
  set_priority_paused: ['暂停', '停'],
  set_priority_low: ['放一放', '靠后'],
});

// 政策词
export const POLICY_WORDS = Object.freeze({
  '加班': { key: 'shift', value: 'overtime' },
  '夜班': { key: 'shift', value: 'night' },
  '通宵': { key: 'shift', value: 'night' },
  '正常作息': { key: 'shift', value: 'normal' },
  '安全投入': { key: 'safety', value: 'high' },
  '创优': { key: 'quality', value: 'excellent' },
  '达标': { key: 'quality', value: 'pass' },
  '冒雨': { key: 'rain', value: 'continue' },
  '接着干': { key: 'rain', value: 'continue' },
  '雨天减速': { key: 'rain', value: 'stop' },
  '停工避雨': { key: 'rain', value: 'stop' },
  '加餐': { key: 'meals', value: 'extra' },
  '发工资': { key: 'wages', value: 'ontime' },
  '工资发了': { key: 'wages', value: 'ontime' },
  '缓一缓': { key: 'wages', value: 'delay' },
});

// 应急词
export const EMERGENCY_WORDS = Object.freeze({
  '台风': 'typhoon_prep', '防台': 'typhoon_prep', '降臂': 'typhoon_prep',
  '防暑': 'heat_break', '凉茶': 'heat_break',
  '抽水': 'pump', '抽排': 'pump',
  '除湿': 'dehumid',
  '保温': 'winter_cure',
});

// 混凝土订单（T24）。解析前会把中文数字转成阿拉伯数字（"一批" → "1批"），所以用正则而不是固定词。
// 必须带订购动词和"混凝土"：光说"浇筑"是在问施工（"今天浇筑吗""别浇筑了"），"要涂料""买材料"是别的材料，
// "混凝土要多少"是在问数量，都不能当成下单。名词后面的动词不含"要"，避免把问句当订单。
export const CONCRETE_PATTERN = /(订|进|要|买|再来|补|采购)[^，。；]{0,4}混凝土|混凝土[^，。；]{0,4}(订|进|买|再来|补|采购)|订料|进料|进\d*批/;

// 否定词。"暂停"也算：玩家说"暂停加班""暂停浇筑"是叫停，不是设置。
export const NEGATION_WORDS = ['别', '不要', '停止', '取消', '暂停', '先别', '不用'];
