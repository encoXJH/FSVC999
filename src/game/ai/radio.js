// src/game/ai/radio.js — 本地对讲流程
// 本地解析、命令校验、规则结算与角色回话。回话由负责这一块的工友用自己的话说（data/text.js），
// 句子里带具体的数字；系统摘要（"已招募土方队 ×2"）不再由角色复述。
import { parseOffline } from '../parser-offline.js';
import { execute } from '../commands.js';
import { REPLY_ROUTE, REPLY_TEMPLATES as T, POLICY_COMMENTS, SPEED_LABELS } from '../data/text.js';
import { PACKAGES } from '../data/packages.js';
import { talkToNpc } from './talk.js';
import { advisor } from './advisor.js';
import { applyChoice, getActiveEvent } from '../events.js';
import { isManagerDecision, managerChoice, managerReceipt } from '../manager-decision.js';
import { MANAGER_DECISION_TEXT as DECISION } from '../data/manager-decisions.js';
import { taskFor } from '../term-tasks.js';
import { TERM_TASK_TEXT } from '../data/term-tasks.js';

const MAX_LINES = 3;
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
const bare = (text) => String(text || '').replace(/[。！!]+$/, '');

const decisionReply = (text = DECISION.clarify) => ({ speaker: 'li', text, lines: [{ speaker: 'li', text }], actions: [], valid: false, executed: 0 });
// 动手题不能靠"选 A"或说出选项文字来答，必须到配电箱上亲手接。
const taskReply = (kind) => decisionReply(TERM_TASK_TEXT[kind === 'wiring' ? 'wiring' : 'match'].radio);

function confirmManagerChoice(state, clean) {
  const event = getActiveEvent(state);
  const option = managerChoice(clean, event);
  if (!option) return decisionReply();
  const result = applyChoice(state, event.id, option.key);
  if (!result.ok) return decisionReply(result.error);
  const receipt = managerReceipt(result.decision);
  const text = result.reply ? `${result.reply.text}（${receipt}）` : receipt;
  return { speaker: result.reply?.npc || 'li', text, lines: [{ speaker: result.reply?.npc || 'li', text }],
    actions: [{ op: 'answer_event', option: option.key }], valid: true, executed: 1 };
}

// 对讲主入口
export async function radio(state, playerInput) {
  // 输入清洗
  const clean = playerInput.slice(0, 120).replace(/[<>]/g, '');
  if (!clean) return decisionReply('经理，信号不好，没听清。');

  if (isManagerDecision(state.events.active)) return confirmManagerChoice(state, clean);
  const activeTask = taskFor(getActiveEvent(state)?.card?.term);
  if (activeTask) return taskReply(activeTask.kind);

  const { actions, clarify, inquiry } = parseOffline(clean, state);
  const lines = [];
  let executed = 0;
  let suggestions = [];

  for (const action of actions) {
    if (action.op === 'answer_event') {
      if (!state.events.active) { lines.push({ speaker: 'li', text: T.no_event[0] }); continue; }
      const r = applyChoice(state, state.events.active, action.option);
      if (!r.ok) { lines.push({ speaker: 'li', text: fill(T.validate_fail[0], { reason: bare(r.error) }) }); continue; }
      executed++;
      // 节气卡和寻迹线索：和点卡片一样，把判定和效果说一声；普通事件：由回话的人说一句
      if (r.quiz) lines.push({ speaker: 'system', text: [r.quiz.verdict, r.quiz.effect || r.quiz.explain].filter(Boolean).join('：') });
      else if (r.reply?.text) lines.push({ speaker: r.reply.npc, text: r.reply.text });
      else lines.push({ speaker: 'system', text: T.recorded[0] });
      continue;
    }
    if (action.op === 'talk') {
      executed++;
      lines.push({ speaker: action.npc, text: (await talkToNpc(state, action.npc)).text });
      continue;
    }
    if (action.op === 'ask_advice') {
      executed++;
      const advice = await advisor(state);
      suggestions = advice.suggestions || [];
      lines.push({ speaker: 'li', text: advice.reply });
      continue;
    }
    const r = execute(state, action);
    if (!r.ok) { lines.push({ speaker: speakerOf(action), text: fill(T.validate_fail[0], { reason: bare(r.human) }) }); continue; }
    executed++;
    const line = lineFor(state, action, r);
    if (line?.text) lines.push(line);
  }

  // 没听懂：能追问的先追问（"停了"是问停哪一栋），否则才说信号不好
  if (!actions.length) lines.push({ speaker: 'li', text: clarify || T.unknown[0] });

  // 一句话里指令多了，只说前三条，其余一句带过
  const shown = lines.slice(0, MAX_LINES);
  if (lines.length > MAX_LINES) shown.push({ speaker: shown[shown.length - 1].speaker, text: T.too_many[0] });
  return {
    speaker: shown[0]?.speaker || 'li',
    text: shown.map((line) => line.text).join('；'),
    lines: shown,
    actions,
    valid: !!inquiry || executed > 0,
    executed,
    suggestions,
  };
}

// 这条指令由谁回话（04-STORY §8.1 的路由表）
function speakerOf(action) {
  if (REPLY_ROUTE[action.op]) return REPLY_ROUTE[action.op];
  if (action.op === 'set_policy') return REPLY_ROUTE[`set_policy.${action.key}`] || 'li';
  if (action.op === 'emergency') return REPLY_ROUTE[`emergency.${action.key}`] || 'li';
  return 'li';
}

// 同一句话有两个说法时，按这是第几次对讲交替着说（第一次用第一句）。不消耗 state.rng：
// 玩家对讲得多不多，不该改变后面的天气和事故。
function variant(state, list) {
  return list[Math.max(0, (state.stats.radioTotal || 1) - 1) % list.length];
}

// 一条执行成功的指令，工友怎么说
function lineFor(state, action, r) {
  const speaker = speakerOf(action);
  const op = r.op || action.op;   // set_count 实际换算成了招人、退人、租塔吊或拆塔吊
  switch (op) {
    case 'hire':
      return { speaker, text: fill(r.limited ? T.hire_limited[0] : r.truncated ? T.hire_truncated[0] : variant(state, T.hire_ok), r) };
    case 'dismiss': return { speaker, text: fill(variant(state, T.dismiss), r) };
    case 'rent_crane': return { speaker, text: fill(r.truncated ? T.rent_crane_truncated[0] : T.rent_crane[0], r) };
    case 'return_crane': return { speaker, text: fill(T.return_crane[0], r) };
    case 'set_priority': return { speaker, text: fill(T[`set_priority_${r.level}`][0], r) };
    case 'lock':
      if (r.n > 0 && state.crews[action.trade].n === 0) return { speaker, text: fill(T.lock_empty[0], r) };
      return { speaker, text: fill(r.n > 0 ? T.lock[0] : T.unlock[0], r) };
    case 'unlock': return { speaker, text: fill(T.unlock[0], r) };
    case 'assign_crane':
      if (r.n === 0 && action.n > 0) return { speaker, text: T.assign_crane_empty[0] };
      return { speaker, text: fill(r.n > 0 ? T.assign_crane[0] : T.assign_crane_none[0], r) };
    case 'order_concrete': return { speaker, text: fill(T.order_concrete[0], { day: r.at }) };
    case 'set_count': return { speaker, text: fill(T.keep[0], r) };
    case 'set_policy': {
      const comment = POLICY_COMMENTS[`${r.key}.${r.value}`];
      return comment ? { speaker: comment.speaker, text: comment.text } : { speaker, text: r.summary };
    }
    case 'emergency': return { speaker, text: r.already ? r.summary : (T.emergency[r.key]?.[0] ?? r.summary) };
    case 'camera': return { speaker, text: fill(T.camera[0], { pkg: PACKAGES[action.target]?.name || (action.target === 'stone' ? '校石' : '全景') }) };
    // 调速：顶栏的速度按钮会跟着变，对讲里只回一句现在是什么速度（原来会误报"信号不好，没听清"）
    case 'speed': return { speaker: 'system', text: fill(T.speed[0], { label: SPEED_LABELS[action.value] ?? String(action.value) }) };
    default: return null;
  }
}

// 生成执行摘要（供 UI 显示）
export function formatSummary(action, result) {
  if (!result.ok) return result.human || '办不了';
  return result.summary || '';
}
