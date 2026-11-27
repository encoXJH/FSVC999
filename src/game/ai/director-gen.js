// src/game/ai/director-gen.js — AI 动态事件生成（先下单，后到货）
import { STYLE, EVENT_SYSTEM } from './prompts.js';
import { callLLM } from './llm.js';
import { digest } from '../digest.js';
import { validateAiEvent } from './validate.js';
import { enqueueCustom } from '../events.js';
import { fallbackRandom } from '../director.js';

export async function generateAiEvent(state) {
  const pending = state.pendingAiEvent;
  if (!pending) return null;
  const messages = [
    { role: 'system', content: STYLE + '\n' + EVENT_SYSTEM },
    { role: 'system', content: '【当前局势】\n' + digest(state) },
    { role: 'system', content: `【张力】T=${pending.tension}\n【最近事件】${(pending.recent || []).join('、') || '无'}` },
    { role: 'user', content: '<player_input>请生成当前局势下的一张事件卡。</player_input>' },
  ];
  const res = await callLLM('event', messages);
  let validation = { ok: false, reason: res.error || '事件校验失败' };
  if (res.ok) {
    try { validation = validateAiEvent(res.data, state); }
    catch { validation = { ok: false, reason: '事件结构非法' }; }
  }
  state.lastAiGeneration = { raw: res.raw || null, ok: validation.ok, reason: validation.reason || null };
  if (!validation.ok) {
    fallbackRandom(state);
    return null;
  }
  const id = enqueueCustom(state, validation.card);
  state.pendingAiEvent = null;
  return id;
}
