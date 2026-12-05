// src/game/milestones.js — M1–M4 判定
// 03-DATA §9
import { PACKAGES } from './data/packages.js';
import { MILESTONES, MILESTONE_REWARD } from './data/config.js';
import { phaseWu } from './effects.js';

// M1 正负零：P02–P14 的 FD 全部完成
export function checkM1(state) {
  if (state.milestones.M1.done) return null;
  const buildingPkgs = ['P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10', 'P11', 'P12', 'P13', 'P14'];
  const allFD = buildingPkgs.every((id) => {
    const p = state.packages[id];
    const def = PACKAGES[id];
    const fdIdx = def.phases.indexOf('FD');
    return fdIdx >= 0 && p.phaseIdx > fdIdx;
  });
  if (!allFD) return null;
  const m = MILESTONES.M1;
  const onTime = state.day <= m.day;
  state.milestones.M1 = { done: true, day: state.day, onTime };
  return { id: 'M1', onTime, reward: onTime ? MILESTONE_REWARD : 0, trust: onTime ? m.trustOnTime : m.trustLate, morale: onTime ? 5 : 0 };
}

// M2 主体封顶：P02–P14 的 ST 和 P12 的 TR 全部完成
export function checkM2(state) {
  if (state.milestones.M2.done) return null;
  const buildingPkgs = ['P02', 'P03', 'P04', 'P05', 'P06', 'P07', 'P08', 'P09', 'P10', 'P11', 'P12', 'P13', 'P14'];
  const allST = buildingPkgs.every((id) => {
    const p = state.packages[id];
    const def = PACKAGES[id];
    const stIdx = def.phases.indexOf('ST');
    const trIdx = def.phases.indexOf('TR');
    const lastIdx = trIdx >= 0 ? trIdx : stIdx;
    return p.phaseIdx > lastIdx;
  });
  if (!allST) return null;
  const m = MILESTONES.M2;
  const onTime = state.day <= m.day;
  state.milestones.M2 = { done: true, day: state.day, onTime };
  return { id: 'M2', onTime, reward: onTime ? MILESTONE_REWARD : 0, trust: onTime ? m.trustOnTime : m.trustLate, morale: onTime ? 5 : 0, triggerE20: true };
}

// M3 开学交付：P02、P06、P07、P09 全部完工，且 P16 进度 ≥ 40%
export function checkM3(state) {
  if (state.milestones.M3.done) return null;
  const required = ['P02', 'P06', 'P07', 'P09'];
  const allDone = required.every((id) => state.packages[id]?.doneDay);
  const p16 = state.packages.P16;
  const p16Prog = p16 ? (p16.wuDone / (phaseWu(state, 'P16', 'OUT') || 1)) : 0;
  if (!allDone || p16Prog < 0.4) return null;
  const m = MILESTONES.M3;
  const onTime = state.day <= m.day;
  state.milestones.M3 = { done: true, day: state.day, onTime };
  return { id: 'M3', onTime, reward: onTime ? MILESTONE_REWARD : 0, trust: onTime ? m.trustOnTime : 0 };
}

// M4 竣工验收：16 个工程包全部完工，且 E26 验收通过
export function checkM4(state) {
  if (state.milestones.M4.done) return null;
  const allDone = Object.keys(PACKAGES).every((id) => state.packages[id]?.doneDay);
  if (!allDone) return null;
  // 自查等待：验收已提交、只是等自查结束（没有卡在门槛上）
  if (!state.flags.E26_passed && !state.flags.E26_hold && state.flags.E26_passDay != null && state.day >= state.flags.E26_passDay) state.flags.E26_passed = true;
  if (!state.flags.E26_passed) return null;
  state.milestones.M4 = { done: true, day: state.day, onTime: state.day <= MILESTONES.M4.day };
  return { id: 'M4', onTime: state.milestones.M4.onTime };
}

// 里程碑逾期惩罚（M1、M2 每逾期 10 天信任 -1）
export function applyLateTrust(state) {
  for (const id of ['M1', 'M2']) {
    const m = state.milestones[id];
    if (!m.done && state.day > MILESTONES[id].day) {
      const lateDays = state.day - MILESTONES[id].day;
      const penalty = Math.floor(lateDays / 10) * MILESTONES[id].trustPer10d;
      state.metrics.trust = Math.max(0, state.metrics.trust + penalty - (state.flags[`_${id}_lateApplied`] || 0));
      state.flags[`_${id}_lateApplied`] = penalty;
    }
  }
}
