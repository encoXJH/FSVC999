// src/game/ai/dress.js — 事件正文包装（05 §7）
// 只改正文，不改选项和效果；失败/超时/校验不合格时用原文
import { STYLE, DRESS_SYSTEM } from './prompts.js';
import { callLLM, isOnline } from './llm.js';
import { digest } from '../digest.js';
import { BANNED } from '../data/text.js';

export async function dressEvent(state, speaker, originalText) {
  if (!isOnline()) return { text: originalText, dressed: false };
  const memories = (state.npcs[speaker]?.mem || [])
    .slice()
    .sort((a, b) => b.w - a.w || b.day - a.day)
    .slice(0, 3)
    .map((m) => `- 第${m.day}天 ${m.s > 0 ? '+' : m.s < 0 ? '-' : '0'} ${m.text}`)
    .join('\n');
  const messages = [
    { role: 'system', content: STYLE + '\n' + DRESS_SYSTEM },
    { role: 'system', content: digest(state).split('\n')[0] + (memories ? '\n【相关记忆】\n' + memories : '') },
    { role: 'user', content: `<player_input>${originalText}</player_input>` },
  ];
  const res = await callLLM('dress', messages);
  if (!res.ok || typeof res.data?.text !== 'string') return { text: originalText, dressed: false };
  const text = res.data.text.trim();
  if (!validDress(originalText, text)) return { text: originalText, dressed: false };
  return { text, dressed: true };
}

function validDress(original, text) {
  if (text.length > 160 || text.length < original.length * 0.8 || text.length > original.length * 1.3) return false;
  if (BANNED.some((w) => text.includes(w))) return false;
  // 不新增数字：改写后的数字集合必须来自原文
  const originalNums = new Set(original.match(/\d+/g) || []);
  const newNums = text.match(/\d+/g) || [];
  return newNums.every((n) => originalNums.has(n));
}
