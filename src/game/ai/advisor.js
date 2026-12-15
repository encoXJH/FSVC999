// src/game/ai/advisor.js — 局势分析（05 §5）
import { SEMESTER_DAY } from '../data/config.js';
import { stormPlan } from '../site-machinery.js';
import { ADVISOR_CREW, ADVISOR_FORMAT, SITE_GUIDANCE } from '../data/text.js';
import { ACCEPTANCE_TEXT } from '../data/acceptance-text.js';
import { PROGRESS_WITHHOLD_BELOW } from '../data/config.js';
import { PACKAGES } from '../data/packages.js';

const TRUST = ACCEPTANCE_TEXT.advisor;
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
import { allocate, canWork, phaseTrades } from '../alloc.js';
import { TRADES } from '../data/trades.js';
import { packageProgress } from '../effects.js';

// 局势分析主入口
export async function advisor(state) {
  return advisorOffline(state, detectBottlenecks(state));
}

// 离线规则分析
function advisorOffline(state, bottlenecks) {
  const top = bottlenecks.slice(0, 3);
  const reply = ADVISOR_FORMAT
    .replace('{issues}', top.map((b) => b.desc).join('；'))
    .replace('{advice}', top[0].advice.replace(/[。！？]+$/, ''));
  return {
    reply,
    suggestions: top.map((b) => ({ text: b.advice, actions: b.actions || [] })),
  };
}

// 瓶颈检测（04 §8.3 规则）
function detectBottlenecks(state) {
  const results = [];
  const trust = Math.round(state.metrics.trust);
  const hold = state.flags.E26_hold;

  // 规则 0（最优先）：验收卡在门槛上，或信任低到建设方扣发进度款
  if (hold && !state.flags.E26_passed) {
    const reasons = hold.reasons || [];
    const reason = reasons.includes('trust') && reasons.includes('quality') ? '返工和签字' : reasons.includes('trust') ? '签字' : '返工';
    results.push({
      desc: fill(TRUST.hold, { reason }),
      advice: fill(TRUST.holdAdvice, { days: Math.max(0, (state.flags.E26_passDay ?? state.day) - state.day) }),
      actions: [],
    });
  } else if (state.metrics.trust < PROGRESS_WITHHOLD_BELOW) {
    results.push({ desc: fill(TRUST.lowTrust, { t: trust }), advice: TRUST.lowTrustAdvice, actions: [] });
  }

  // 规则 1：离开学还有 d 天，宿舍和食堂才完成 p%
  const dormProgress = ['P06', 'P07', 'P14'].reduce((a, id) => a + packageProgress(state, id), 0) / 3;
  const canteenProgress = packageProgress(state, 'P09');
  const avgProgress = (dormProgress + canteenProgress) / 2;
  const daysToSchool = SEMESTER_DAY - state.day;
  const targets = ['P06','P07','P14','P09'].filter(id => {
    const p = state.packages[id];
    return !p.doneDay && p.priority !== 'paused' && p.priority !== 'high';
  });
  if (daysToSchool > 0 && daysToSchool <= 200 && avgProgress < 0.7 && targets.length) {
    results.push({
      desc: `离开学还有 ${daysToSchool} 天，宿舍和食堂才完成 ${Math.round(avgProgress * 100)}%`,
      advice: '把' + targets.map(id => PACKAGES[id].name).join('、') + '提到优先',
      actions: targets.map(pkg => ({ op: 'set_priority', pkg, level: 'high' })),
    });
  }

  // 规则 2：账上只剩 cash 万
  if (state.cash < 1000) {
    results.push({
      desc: `账上只剩 ${Math.round(state.cash)} 万`,
      advice: state.policies.shift === 'normal' ? '先核对闲置设备和队伍的日开销' : '先恢复正常作息，压低加班费',
      actions: state.policies.shift === 'normal' ? [] : [{ op: 'set_policy', key: 'shift', value: 'normal' }],
    });
  }

  // 规则 3：处于主体或网架阶段、此刻能施工的包缺塔吊（和待办列表、闲话同一口径）
  const assignments = allocate(state);
  for (const [id, p] of stormPlan(state).restricted ? [] : Object.entries(state.packages)) {
    const phase = PACKAGES[id].phases[p.phaseIdx];
    if (p.doneDay || !['ST', 'TR'].includes(phase) || !canWork(state, id)) continue;   // 暂停中、等验收的楼不分塔吊，不算缺
    const need = PACKAGES[id].craneNeed || 0;
    const got = assignments[id]?.cranes || 0;
    if (need > got) {
      results.push({
        desc: `${id}${PACKAGES[id].name} 缺 ${need - got} 台塔吊`,
        advice: `再租 ${need - got} 台塔吊`,
        actions: [{ op: 'rent_crane', n: need - got }],
      });
    }
  }

  // 规则 5：已经有楼在做外装（或刚做完主体、等验收，马上进外装），装饰队却一个都没有
  const finishSoon = Object.entries(state.packages).some(([id, pkg]) => !pkg.doneDay
    && (PACKAGES[id].phases[pkg.phaseIdx] === 'FA' || pkg.wait > 0));
  if (state.crews.finish.n === 0 && !state.crews.finish.incoming.length && state.day > 300 && finishSoon) {
    results.push({
      desc: '装饰队还是 0，外装将受影响',
      advice: '提前招装饰队',
      actions: [{ op: 'hire', trade: 'finish', n: 2 }],
    });
  }

  // 规则 8：士气只有 m
  if (state.metrics.morale < 50) {
    results.push({
      desc: `士气只有 ${Math.round(state.metrics.morale)}`,
      advice: '加餐，或者恢复正常作息',
      actions: [{ op: 'set_policy', key: 'meals', value: 'extra' }],
    });
  }

  // 规则 9：安全只有 s
  if (state.metrics.safety < 55) {
    results.push({
      desc: `安全只有 ${Math.round(state.metrics.safety)}`,
      advice: '安全投入调到"加强"',
      actions: [{ op: 'set_policy', key: 'safety', value: 'high' }],
    });
  }

  results.push(...crewBottlenecks(state));

  // 规则 11：一切正常
  if (results.length === 0) {
    results.push({ desc: '一切正常', advice: '保持节奏。慢就是快。', actions: [] });
  }

  return results;
}

function crewBottlenecks(state) {
  const results = [];
  for (const trade of ['earth', 'structure', 'finish']) {
    const crew = state.crews[trade];
    if (crew.n > 0) continue;
    // 室外阶段土方队和装饰队都可以干：别的工种已经在干（或已经在路上），这个工种就不缺
    const covered = (pkg) => phaseTrades(PACKAGES[pkg].phases[state.packages[pkg].phaseIdx])
      .some((t) => t !== trade && (state.crews[t].n > 0 || state.crews[t].incoming.length > 0));
    const id = Object.keys(PACKAGES).find((pkg) => canWork(state, pkg)
      && phaseTrades(PACKAGES[pkg].phases[state.packages[pkg].phaseIdx]).includes(trade) && !covered(pkg));
    if (!id) continue;
    const format = (template) => template.replace('{pkg}', PACKAGES[id].name).replace('{trade}', TRADES[trade].name);
    if (crew.incoming.length) {
      // 队伍已经在路上：只说哪天进场，不催招人
      const day = Math.min(...crew.incoming.map((team) => team.arrive));
      results.push({ desc: format(ADVISOR_CREW.onWay).replace('{day}', day), advice: ADVISOR_CREW.wait, actions: [] });
    } else {
      const n = SITE_GUIDANCE[trade].n;
      results.push({ desc: format(ADVISOR_CREW.missing), advice: format(ADVISOR_CREW.hire).replace('{n}', n), actions: [{ op: 'hire', trade, n }] });
    }
  }
  return results;
}
