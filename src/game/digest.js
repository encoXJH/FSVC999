// src/game/digest.js — 状态摘要（02 §7.3，≤1200 字）
import { PACKAGES } from './data/packages.js';
import { TRADES } from './data/trades.js';
import { POLICIES } from './data/policies.js';
import { dateOf } from './state.js';
import { termStatus } from './term-cards.js';
import { allocate, canWork, phaseTrades } from './alloc.js';
import { packageWu, phaseWu } from './effects.js';

const PRIORITY_NAMES = { high: '优先', normal: '', low: '靠后', paused: '暂停' };
const PHASE_NAMES = { SITE: '场地', EX: '土方', FD: '基础', ST: '主体', TR: '网架', FA: '外装', OUT: '室外' };

export function digest(state) {
  const lines = [];

  // 第一行：日期天气
  const date = dateOf(state.day);
  const w = state.weather.today;
  const forecast = (state.weather.forecast || []).map((f) => f.type).join(',');
  lines.push(`【第${state.day}/999天 ${date} ${w.type}${w.temp}℃｜预报:${forecast}】`);

  // 第二行：资金、指标、总进度
  const cash = Math.round(state.cash);
  const owed = state.wagesOwed ? ` 欠薪${Math.round(state.wagesOwed)}` : ' 欠薪0';
  // 总进度 = 已完成 WU / 总 WU
  let wuDone = 0, wuTotal = 0;
  for (const id of Object.keys(PACKAGES)) {
    wuTotal += packageWu(state, id);
    wuDone += state.packages[id]?.wuDone || 0;
  }
  const totalProgress = wuTotal > 0 ? Math.round((wuDone / wuTotal) * 100) : 0;
  const refDay = Math.round(state.day * 0.666);
  const behind = state.day - refDay;
  const behindStr = behind > 0 ? `｜落后参考进度${behind}天` : '';
  lines.push(`【资金${cash}万${owed}｜质量${Math.round(state.metrics.quality)} 安全${Math.round(state.metrics.safety)} 士气${Math.round(state.metrics.morale)} 信任${Math.round(state.metrics.trust)}｜总进度${totalProgress}%${behindStr}】`);

  // 第三行：队伍和塔吊
  const assignments = allocate(state);
  const crews = Object.entries(state.crews).map(([k, c]) => {
    const incoming = c.incoming.reduce((a, i) => a + i.n, 0);
    return `${TRADES[k].name}${c.n}(在途${incoming})`;
  }).join(' ');
  const craneNeed = Object.entries(state.packages).reduce((sum, [id, p]) => {
    const phase = PACKAGES[id].phases[p.phaseIdx];
    return sum + (!p.doneDay && ['ST', 'TR'].includes(phase) ? PACKAGES[id].craneNeed || 0 : 0);
  }, 0);
  lines.push(`【队伍 ${crews}｜塔吊${state.cranes.n}/需求${craneNeed}】`);

  // 第四行：政策
  const policies = Object.entries(state.policies).map(([k, v]) => {
    const def = POLICIES[k];
    return `${def.name}:${def.options[v]?.name || v}`;
  }).join(' ');
  lines.push(`【政策 ${policies}】`);

  // 第五行：工程（进行中的包 + 下一个可开工的包）
  const CREW_KEYS = ['earth', 'structure', 'finish'];
  const isActive = ([id, p]) => !p.doneDay && (p.wuDone > 0 || p.startDay || CREW_KEYS.some((t) => (assignments[id]?.[t] || 0) > 0) || (assignments[id]?.cranes || 0) > 0);
  const activeIds = new Set(Object.entries(state.packages).filter(isActive).map(([id]) => id));
  const activePkgs = Object.entries(state.packages)
    .filter(isActive)
    .map(([id, p]) => {
      const def = PACKAGES[id];
      const phaseId = def.phases[p.phaseIdx];
      const phase = PHASE_NAMES[phaseId] || phaseId;
      const progress = Math.round(p.prog / (phaseWu(state, id, phaseId) || 1) * 100);
      // 只列三个工种；分配结果里的 directed / idle 等是调度明细，不属于工种
      const crews = CREW_KEYS.filter((t) => (assignments[id]?.[t] || 0) > 0).map((t) => `${TRADES[t].name}${assignments[id][t]}`).join(',');
      const cranes = assignments[id]?.cranes || 0;
      const priority = PRIORITY_NAMES[p.priority] || '';
      return `${id}${def.name} ${phase}${progress}%(${crews}${crews ? ',' : ''}塔吊${cranes}${priority ? ',' + priority : ''})`;
    });
  const nextPkg = Object.entries(state.packages)
    .filter(([id, p]) => !activeIds.has(id) && !p.doneDay && p.wuDone === 0 && canWork(state, id))
    .sort(([a], [b]) => a.localeCompare(b))[0];
  if (nextPkg) activePkgs.push(`${nextPkg[0]}${PACKAGES[nextPkg[0]].name} 待开工`);
  lines.push(`【工程】${activePkgs.join(' | ') || '无'}`);

  // 第六行：瓶颈
  const bottlenecks = [];
  for (const [id, p] of Object.entries(state.packages)) {
    if (!activeIds.has(id)) continue;
    const def = PACKAGES[id];
    const phaseId = def.phases[p.phaseIdx];
    const craneNeed = ['ST', 'TR'].includes(phaseId) ? def.craneNeed || 0 : 0;
    const craneGot = assignments[id]?.cranes || 0;
    if (craneNeed > craneGot) bottlenecks.push(`${id}缺塔吊${craneNeed - craneGot}台`);
    const trades = phaseTrades(phaseId);
    const need = def.cap[phaseId] || 0;
    const got = trades.reduce((sum, trade) => sum + (assignments[id]?.[trade] || 0), 0);
    if (trades.length && need > got) bottlenecks.push(`${id}缺${phaseId === 'OUT' ? '施工队' : TRADES[trades[0]]?.name}${need - got}个`);
  }
  if (state.crews.finish.n === 0 && state.day > 300) bottlenecks.push('装饰队为0，外装将受影响');
  if (state.cash < 0) bottlenecks.push(`资金为负${Math.round(state.cash)}万`);
  lines.push(`【瓶颈】${bottlenecks.slice(0, 3).map((b, i) => `${i + 1}.${b}`).join(' ') || '无'}`);

  // 节气：让工友的回话和导演事件能贴着当前节气说（10-JIEQI §7）
  const term = termStatus(state.day);
  lines.push(`【节气】${term.name}${term.next ? `，${term.next.days}天后${term.next.name}` : ''}`);

  // 第七行：待处理事件
  const activeEvent = state.events.active;
  lines.push(`【待处理事件】${activeEvent || '无'}`);

  // 第八行：最近记忆（最多 3 条）
  const memories = [];
  for (const [npc, npcState] of Object.entries(state.npcs || {})) {
    for (const m of (npcState.mem || []).slice(-2)) {
      memories.push(`${npc}:D${m.day} ${m.text}(${m.s > 0 ? '+' : m.s < 0 ? '-' : '0'})`);
    }
  }
  if (memories.length > 0) lines.push(`【最近记忆】${memories.slice(0, 3).join(' …')}`);

  return lines.join('\n');
}
