// src/game/ai/radio.js — 对讲流程（05 §3.3）
// 在线时用 LLM，失败或离线时用离线解析器；执行指令；把执行结果追加到回话后面
import { STYLE, RADIO_SYSTEM, RADIO_FEWSHOT } from './prompts.js';
import { callLLM, isOnline } from './llm.js';
import { parseOffline } from '../parser-offline.js';
import { execute, validateActionSchema } from '../commands.js';
import { digest } from '../digest.js';
import { REPLY_ROUTE, REPLY_TEMPLATES } from '../data/text.js';
import { PACKAGES } from '../data/packages.js';
import { TRADES } from '../data/trades.js';
import { POLICIES, EMERGENCY } from '../data/policies.js';
import { talkToNpc } from './talk.js';
import { advisor } from './advisor.js';
import { applyChoice } from '../events.js';

// 对讲主入口
export async function radio(state, playerInput) {
  // 输入清洗
  const clean = playerInput.slice(0, 120).replace(/[<>]/g, '');
  if (!clean) return { speaker: 'li', text: '经理，信号不好，没听清。', actions: [], valid: false, executed: 0 };

  let result;
  if (isOnline()) {
    result = await radioOnline(state, clean);
    if (!result) result = radioOffline(state, clean);
  } else {
    result = radioOffline(state, clean);
  }

  // 执行指令
  const summaries = [];
  let speaker = result.speaker || 'li';
  let talkResult = null;
  let eventReply = null;
  let executed = 0;
  for (const action of result.actions || []) {
    let r;
    if (action.op === 'answer_event') {
      if (!state.events.active) r = { ok: false, human: '现在没有待处理的事件' };
      else {
        r = applyChoice(state, state.events.active, action.option);
        if (r.ok) {
          r.summary = '已记录你的选择';
          eventReply = r.reply;
          if (eventReply) speaker = eventReply.npc;
        } else r.human = r.error;
      }
    } else r = execute(state, action);
    if (r.ok) executed++;
    if (r.ok && r.summary) summaries.push(r.summary);
    if (!r.ok && r.human) summaries.push(`（${r.human}）`);
    // 更新 speaker 路由
    if (REPLY_ROUTE[action.op]) speaker = REPLY_ROUTE[action.op];
    else if (action.op === 'set_policy') speaker = REPLY_ROUTE[`set_policy.${action.key}`] || 'li';
    else if (action.op === 'emergency') speaker = REPLY_ROUTE[`emergency.${action.key}`] || 'li';
    else if (action.op === 'answer_event') speaker = eventReply?.npc || speaker;
    else if (action.op === 'talk') {
      speaker = action.npc;
      talkResult = await talkToNpc(state, action.npc, action.topic || clean);
    }
  }

  // 分析是这次的正式回话，不能再额外朗读解析层的空回复或兜底文案。
  const advice = result.actions?.some((action) => action.op === 'ask_advice') ? await advisor(state) : null;
  if (advice) speaker = 'li';
  let text = advice?.reply || talkResult?.text || eventReply?.text || result.reply || '';
  if (summaries.length > 0) {
    const summaryText = summaries.slice(0, 3).join('；');
    text = text ? `${text}（${summaryText}）` : summaryText;
  }
  if (result.clarify) text = result.clarify;
  if (!text) text = REPLY_TEMPLATES.unknown[0];

  return { speaker, text, actions: result.actions || [], valid: executed > 0, executed, suggestions: advice?.suggestions || [] };
}

// 在线 LLM 解析
async function radioOnline(state, input) {
  const messages = [
    { role: 'system', content: STYLE + '\n' + RADIO_SYSTEM },
    { role: 'system', content: '【当前局势】\n' + digest(state) },
  ];
  // few-shot
  for (const shot of RADIO_FEWSHOT) {
    messages.push({ role: 'user', content: `<player_input>${shot.user}</player_input>` });
    messages.push({ role: 'assistant', content: shot.assistant });
  }
  messages.push({ role: 'user', content: `<player_input>${input}</player_input>` });

  const res = await callLLM('radio', messages);
  if (!res.ok) return null;

  const data = res.data;
  if (!data || typeof data !== 'object') return null;

  if (!Array.isArray(data.actions) || data.actions.length > 6) return null;
  // 05 §3.3：非法 action 单独丢弃；有 clarify 时任何指令都不执行。
  const clarify = typeof data.clarify === 'string' && data.clarify.trim() ? data.clarify : null;
  const actions = clarify ? [] : data.actions.filter(validateActionSchema);
  const speaker = typeof data.speaker === 'string' ? data.speaker : 'li';
  const reply = typeof data.reply === 'string' ? data.reply : '';

  return { actions, speaker, reply, clarify };
}

// 离线解析器
function radioOffline(state, input) {
  const { actions, clarify } = parseOffline(input, state);
  // 用模板生成回话
  let reply = '';
  if (actions.length === 0 && !clarify) {
    reply = REPLY_TEMPLATES.unknown[0];
  }
  return { actions, speaker: 'li', reply, clarify };
}

// 生成执行摘要（供 UI 显示）
export function formatSummary(action, result) {
  if (!result.ok) return result.human || '办不了';
  return result.summary || '';
}
