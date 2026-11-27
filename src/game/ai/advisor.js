// src/game/ai/advisor.js — 局势分析（05 §5）
// 在线时用 LLM，离线时用规则分析
import { STYLE, ADVISOR_SYSTEM } from './prompts.js';
import { callLLM, isOnline } from './llm.js';
import { digest } from '../digest.js';
import { ADVISOR_CREW, ADVISOR_FORMAT, SITE_GUIDANCE } from '../data/text.js';
import { PACKAGES } from '../data/packages.js';
import { allocate, canWork, phaseTrades } from '../alloc.js';
import { TRADES } from '../data/trades.js';
import { packageProgress } from '../effects.js';

// 局势分析主入口
export async function advisor(state) {
  const bottlenecks = detectBottlenecks(state);

  if (isOnline()) {
    try {
      const result = await advisorOnline(state, bottlenecks);
      if (result) return result;
    } catch { /* 在线结构或网络异常时由离线规则接管 */ }
  }
  return advisorOffline(state, bottlenecks);
}

// 在线 LLM 分析
async function advisorOnline(state, bottlenecks) {
  const messages = [
    { role: 'system', content: STYLE + '\n' + ADVISOR_SYSTEM },
    { role: 'system', content: '【当前局势】\n' + digest(state) },
    { role: 'system', content: '【瓶颈清单】\n' + bottlenecks.map((b, i) => `${i + 1}.${b.desc} → 建议：${b.advice}`).join('\n') },
    { role: 'user', content: '<player_input>现在最卡的是哪里？</player_input>' },
  ];

  const res = await callLLM('advisor', messages);
  if (!res.ok) return null;

  const data = res.data;
  if (!data || typeof data.reply !== 'string') return null;

  if (Array.isArray(data.suggestions) && data.suggestions.some((s) => !s || typeof s !== 'object' || Array.isArray(s))) return null;
  return {
    reply: data.reply,
    suggestions: Array.isArray(data.suggestions) ? data.suggestions.map((s) => ({
      text: typeof s.text === 'string' ? s.text : '',
      actions: Array.isArray(s.actions) ? s.actions : [],
    })) : [],
  };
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

  // 规则 1：离开学还有 d 天，宿舍和食堂才完成 p%
  const dormProgress = ['P06', 'P07', 'P14'].reduce((a, id) => a + packageProgress(state, id), 0) / 3;
  const canteenProgress = packageProgress(state, 'P09');
  const avgProgress = (dormProgress + canteenProgress) / 2;
  const daysToSchool = 916 - state.day;
  if (daysToSchool > 0 && daysToSchool <= 200 && avgProgress < 0.7) {
    results.push({
      desc: `离开学还有 ${daysToSchool} 天，宿舍和食堂才完成 ${Math.round(avgProgress * 100)}%`,
      advice: '把宿舍和食堂提到优先',
      actions: [{ op: 'set_priority', pkg: 'P06', level: 'high' }, { op: 'set_priority', pkg: 'P09', level: 'high' }],
    });
  }

  // 规则 2：账上只剩 cash 万
  if (state.cash < 1000) {
    results.push({
      desc: `账上只剩 ${Math.round(state.cash)} 万`,
      advice: '撤掉闲着的队伍，把加班停一停',
      actions: [{ op: 'set_policy', key: 'shift', value: 'normal' }],
    });
  }

  // 规则 3：处于 ST 的包缺塔吊
  const assignments = allocate(state);
  for (const [id, p] of Object.entries(state.packages)) {
    const phase = PACKAGES[id].phases[p.phaseIdx];
    if (p.doneDay || phase !== 'ST') continue;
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

  // 规则 5：约 d 天后进外装，装饰队还是 0
  if (state.crews.finish.n === 0 && state.day > 300) {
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
    const id = Object.keys(PACKAGES).find((pkg) => canWork(state, pkg)
      && phaseTrades(PACKAGES[pkg].phases[state.packages[pkg].phaseIdx]).includes(trade));
    if (!id) continue;
    const format = (template) => template.replace('{pkg}', PACKAGES[id].name).replace('{trade}', TRADES[trade].name);
    if (crew.incoming.length) {
      const day = Math.min(...crew.incoming.map((team) => team.arrive));
      results.push({ desc: format(ADVISOR_CREW.onWay).replace('{day}', day), advice: ADVISOR_CREW.wait, actions: [] });
    } else {
      const n = SITE_GUIDANCE[trade].n;
      results.push({ desc: format(ADVISOR_CREW.missing), advice: format(ADVISOR_CREW.hire).replace('{n}', n), actions: [{ op: 'hire', trade, n }] });
    }
  }
  return results;
}
