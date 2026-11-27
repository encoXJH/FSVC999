// src/game/data/packages.js — 03-DATA §2 的 16 个工程包
// 建筑 id 用 layout.js 的实际 id（文档与实际有出入，见 PROGRESS 文档问题 #2）
// phases 是该包的阶段序列，wu 是各阶段工作量，cap 是工作面上限 EX/FD/ST/FA
import { BUILDINGS } from '../../layout.js';

const B = Object.fromEntries(BUILDINGS.map((b) => [b.id, b]));

// 辅助：按前缀收集建筑 id（去重，layout.js 里 canteen_link 出现两次）
const byPrefix = (...prefixes) => [...new Set(BUILDINGS.filter((b) => prefixes.some((p) => b.id.startsWith(p))).map((b) => b.id))];

// 阶段定义：id, 工种组, 是否需要塔吊
export const PHASES = Object.freeze({
  SITE: { id: 'SITE', name: '场地', trade: 'earth', crane: false },
  EX:   { id: 'EX',   name: '开挖', trade: 'earth', crane: false },
  FD:   { id: 'FD',   name: '基础', trade: 'structure', crane: false },
  ST:   { id: 'ST',   name: '主体', trade: 'structure', crane: true },
  TR:   { id: 'TR',   name: '网架', trade: 'structure', crane: true },
  FA:   { id: 'FA',   name: '外装', trade: 'finish', crane: false },
  OUT:  { id: 'OUT',  name: '室外', trade: 'earth', crane: false },   // 土方或装饰都可以
});

// 阶段组（天气系数用）
export const PHASE_GROUP = Object.freeze({ SITE: 'EARTH', EX: 'EARTH', FD: 'STRUCT', ST: 'STRUCT', TR: 'STRUCT', FA: 'FINISH', OUT: 'EARTH' });

// 工程包定义
// wu: 各阶段工作量；cap: [EX, FD, ST, FA] 工作面上限；craneNeed: 塔吊需求
// prereq: 前置包 id 或函数（返回 true 表示可开工）
export const PACKAGES = Object.freeze({
  P01: {
    id: 'P01', name: '场地准备', buildings: [],
    phases: ['SITE'], wu: { SITE: 80 }, cap: { SITE: 4 }, craneNeed: 0,
    prereq: () => true,
  },
  P02: {
    id: 'P02', name: '教学主楼',
    buildings: byPrefix('tb_s', 'tb_w', 'tb_e', 'tb_pv', 'tb_t'),
    phases: ['EX', 'FD', 'ST', 'FA'], wu: { EX: 150, FD: 190, ST: 750, FA: 635 },
    cap: { EX: 2, FD: 3, ST: 5, FA: 5 }, craneNeed: 4,
    prereq: (done) => done.P01,
  },
  P03: {
    id: 'P03', name: '图书馆', buildings: ['tb_n'],
    phases: ['EX', 'FD', 'ST', 'FA'], wu: { EX: 35, FD: 45, ST: 180, FA: 150 },
    cap: { EX: 1, FD: 1, ST: 2, FA: 2 }, craneNeed: 2,
    prereq: (done) => done.P01,
  },
  P04: {
    id: 'P04', name: '五四大厅', buildings: ['tb_hall'],
    phases: ['EX', 'FD', 'ST', 'FA'], wu: { EX: 20, FD: 25, ST: 65, FA: 55 },
    cap: { EX: 1, FD: 1, ST: 1, FA: 1 }, craneNeed: 0,
    prereq: (done, pkg) => pkg.P02?.phaseIdx >= 2,   // P02 的 FD 完成（phaseIdx 2 = ST）
  },
  P05: {
    id: 'P05', name: '正门', buildings: ['tb_gate'],
    phases: ['EX', 'FD', 'ST', 'FA'], wu: { EX: 5, FD: 5, ST: 10, FA: 10 },
    cap: { EX: 1, FD: 1, ST: 1, FA: 1 }, craneNeed: 0,
    prereq: (done, pkg) => {
      const p = pkg.P02;
      const stIdx = PACKAGES.P02.phases.indexOf('ST');
      return !!p && (p.doneDay || p.phaseIdx > stIdx || (p.phaseIdx === stIdx && p.prog / PACKAGES.P02.wu.ST >= 0.5));
    },
  },
  P06: {
    id: 'P06', name: '西北宿舍',
    buildings: ['dorm_nw0', 'dorm_nw1', 'dorm_nw2', 'dorm_nw3', 'dorm_row', 'dorm_row_e', 'dorm_aux1', 'dorm_aux2', 'dorm_aux3',
      'nw_link1', 'nw_link2', 'nw_link3', 'row_link_w', 'row_link_e', 'aux_link_d', 'aux_link_n', 'canteen_link', 'dorm_link'],
    phases: ['EX', 'FD', 'ST', 'FA'], wu: { EX: 85, FD: 100, ST: 360, FA: 305 },
    cap: { EX: 2, FD: 2, ST: 3, FA: 3 }, craneNeed: 6,
    prereq: (done) => done.P01,
  },
  P07: {
    id: 'P07', name: 'C 形宿舍',
    buildings: ['dorm_c1', 'dorm_c2', 'dorm_c3', 'dorm_c4', 'dorm_c5', 'dorm_c6', 'dorm_c7',
      'dorm_l1', 'dorm_l2', 'dorm_l3', 'dorm_l4', 'dorm_l5', 'dorm_l6', 'podium', 'podium_s'],
    phases: ['EX', 'FD', 'ST', 'FA'], wu: { EX: 90, FD: 115, ST: 275, FA: 235 },
    cap: { EX: 2, FD: 2, ST: 2, FA: 2 }, craneNeed: 4,
    prereq: (done) => done.P01,
  },
  P08: {
    id: 'P08', name: '行政楼', buildings: ['admin'],
    phases: ['EX', 'FD', 'ST', 'FA'], wu: { EX: 15, FD: 20, ST: 50, FA: 40 },
    cap: { EX: 1, FD: 1, ST: 1, FA: 1 }, craneNeed: 1,
    prereq: (done) => done.P01,
  },
  P09: {
    id: 'P09', name: '食堂', buildings: ['canteen'],
    phases: ['EX', 'FD', 'ST', 'FA'], wu: { EX: 35, FD: 45, ST: 65, FA: 55 },
    cap: { EX: 1, FD: 1, ST: 1, FA: 1 }, craneNeed: 1,
    prereq: (done) => done.P01,
  },
  P10: {
    id: 'P10', name: '风雨长廊与船', buildings: ['corridor', 'ship'],
    phases: ['EX', 'FD', 'ST', 'FA'], wu: { EX: 10, FD: 10, ST: 10, FA: 10 },
    cap: { EX: 1, FD: 1, ST: 1, FA: 1 }, craneNeed: 0,
    prereq: (done, pkg) => (pkg.P02?.phaseIdx ?? 0) >= 3 && (pkg.P09?.phaseIdx ?? 0) >= 3,  // P02 和 P09 的 ST 都完成
  },
  P11: {
    id: 'P11', name: '实训楼', buildings: ['east_a'],
    phases: ['EX', 'FD', 'ST', 'FA'], wu: { EX: 20, FD: 25, ST: 65, FA: 55 },
    cap: { EX: 1, FD: 1, ST: 1, FA: 1 }, craneNeed: 1,
    prereq: (done) => done.P01,
  },
  P12: {
    id: 'P12', name: '体育馆', buildings: ['gym'],
    phases: ['EX', 'FD', 'ST', 'TR', 'FA'], wu: { EX: 30, FD: 40, ST: 80, TR: 60, FA: 75 },
    cap: { EX: 1, FD: 2, ST: 2, TR: 2, FA: 2 }, craneNeed: 0,
    prereq: (done) => done.P01,
    trussGate: true,   // TR 开始前必须先处理事件 E18
  },
  P13: {
    id: 'P13', name: '综合楼与实验楼', buildings: ['east_c', 'east_d1', 'east_d2', 'east_e'],
    phases: ['EX', 'FD', 'ST', 'FA'], wu: { EX: 145, FD: 180, ST: 395, FA: 330 },
    cap: { EX: 2, FD: 3, ST: 3, FA: 3 }, craneNeed: 3,
    prereq: (done) => done.P01,
  },
  P14: {
    id: 'P14', name: '东南宿舍', buildings: ['dorm_s'],
    phases: ['EX', 'FD', 'ST', 'FA'], wu: { EX: 25, FD: 30, ST: 120, FA: 100 },
    cap: { EX: 1, FD: 1, ST: 1, FA: 2 }, craneNeed: 2,
    prereq: (done) => done.P01,
  },
  P15: {
    id: 'P15', name: '运动场与看台', buildings: [],   // 文档说 stand_e，layout.js 里没有，全局处理
    phases: ['OUT'], wu: { OUT: 160 }, cap: { OUT: 3 }, craneNeed: 0,
    prereq: (done, pkg, flags) => {
      // P02–P14 的 ST（含 P12 的 TR）全部完成，且事件 E21 已处理
      const buildingPkgs = ['P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10', 'P11', 'P12', 'P13', 'P14'];
      const allST = buildingPkgs.every((id) => {
        const p = pkg[id];
        if (!p) return false;
        const def = PACKAGES[id];
        const stIdx = def.phases.indexOf('ST');
        const trIdx = def.phases.indexOf('TR');
        const lastIdx = trIdx >= 0 ? trIdx : stIdx;
        return p.phaseIdx > lastIdx || p.doneDay;
      });
      return allST && flags.E21_done;
    },
  },
  P16: {
    id: 'P16', name: '水系、道路与景观', buildings: [],
    phases: ['OUT'], wu: { OUT: 360 }, cap: { OUT: 5 }, craneNeed: 0,
    prereq: (done, pkg, flags) => PACKAGES.P15.prereq(done, pkg, flags),
  },
});

// 阶段顺序（同包内严格按序）
export const PHASE_ORDER = Object.freeze(['SITE', 'EX', 'FD', 'ST', 'TR', 'FA', 'OUT']);

// 主体验收等待天数（§2 阶段规则）
export const ACCEPT_WAIT = 15;

// 校验：58 栋建筑每栋恰好属于一个工程包
export function validateCoverage() {
  const seen = new Map();
  for (const pkg of Object.values(PACKAGES)) {
    for (const bid of pkg.buildings) {
      if (!B[bid]) return { ok: false, error: `unknown building ${bid} in ${pkg.id}` };
      if (seen.has(bid)) return { ok: false, error: `building ${bid} in both ${seen.get(bid)} and ${pkg.id}` };
      seen.set(bid, pkg.id);
    }
  }
  const uncovered = BUILDINGS.filter((b) => !seen.has(b.id)).map((b) => b.id);
  return { ok: true, covered: seen.size, total: BUILDINGS.length, uncovered };
}
