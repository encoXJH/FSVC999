// src/game/data/policies.js — 03-DATA §5 政策
export const POLICIES = Object.freeze({
  shift: {
    key: 'shift', name: '作息',
    options: {
      normal:   { value: 'normal',   name: '正常',       dailyCost: 0,    mult: 1.0,  morale: 0,    safety: 0,   quality: 0 },
      overtime: { value: 'overtime', name: '加班',       dailyCost: 1.1,  mult: 1.01, morale: -0.12, safety: -8,  quality: -3 },
      night:    { value: 'night',    name: '夜间连续',   dailyCost: 1.2,  mult: 1.05, morale: -0.2, safety: -12, quality: -5, accMult: 1.2 },
    },
    default: 'normal',
  },
  safety: {
    key: 'safety', name: '安全投入',
    options: {
      basic:    { value: 'basic',    name: '基础', dailyCost: 0.5, target: 50 },
      standard: { value: 'standard', name: '标准', dailyCost: 1.5, target: 70 },
      high:     { value: 'high',     name: '加强', dailyCost: 3.0, target: 88 },
    },
    default: 'standard',
  },
  quality: {
    key: 'quality', name: '质量标准',
    options: {
      pass:      { value: 'pass',      name: '达标', dailyCost: 0,   quality: 0,  mult: 1.0 },
      excellent: { value: 'excellent', name: '创优', dailyCost: 2.0, quality: 10, mult: 0.92 },
    },
    default: 'pass',
  },
  rain: {
    key: 'rain', name: '雨天',
    options: {
      stop:     { value: 'stop',     name: '雨天减速', dailyCost: 0, rainBonus: 0,    quality: 0,   safety: 0 },
      continue: { value: 'continue', name: '冒雨施工', dailyCost: 0, rainBonus: 0.25, quality: -10, safety: -15 },
    },
    default: 'stop',
  },
  meals: {
    key: 'meals', name: '伙食',
    options: {
      normal: { value: 'normal', name: '普通', dailyCost: 0,   morale: 0 },
      extra:  { value: 'extra',  name: '加餐', dailyCost: 0.8, morale: 0.06, fangAffPer30d: 2 },
    },
    default: 'normal',
  },
  wages: {
    key: 'wages', name: '工资',
    options: {
      ontime: { value: 'ontime', name: '按月足额', },
      delay:  { value: 'delay',  name: '暂缓发放', morale: -0.6, oweDays: 30 },
    },
    default: 'ontime',
  },
});

// 应急措施（§5）
export const EMERGENCY = Object.freeze({
  typhoon_prep: { key: 'typhoon_prep', name: '防台', cost: 120, desc: '塔吊降臂、加固临建、停工 2 天', zhouAff: 5 },
  heat_break:   { key: 'heat_break',   name: '防暑', cost: 30,  days: 30, desc: '避开午间、送凉茶', heatCoeff: 0.95, morale: 3 },
  pump:         { key: 'pump',         name: '基坑抽排', cost: 80, desc: '30 天内暴雨不再触发塌方判定' },
  dehumid:      { key: 'dehumid',      name: '回南天除湿', cost: 50, desc: 'FA 不扣质量，但 FA 效率 ×0.7' },
  winter_cure:  { key: 'winter_cure',  name: '寒潮保温养护', cost: 40, desc: 'ST 不扣质量' },
});
