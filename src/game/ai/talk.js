// src/game/ai/talk.js — 工友聊天（05 §4；离线 04 §8.2）
import { STYLE, TALK_SYSTEM, TALK_PERSONAS } from './prompts.js';
import { callLLM, isOnline } from './llm.js';
import { TALK_TEMPLATES } from '../data/text.js';
import { NPCS } from '../data/npcs.js';
import { relevantMemories, addMemory } from '../memory.js';
import { changeAffinity } from '../npc.js';
import { restoreRng, dateOf } from '../state.js';

export async function talkToNpc(state, npc, topic) {
  let result = null;
  if (isOnline()) result = await talkOnline(state, npc, topic);
  if (!result) result = talkOffline(state, npc, topic);

  const delta = Math.max(-5, Math.min(5, Math.round(result.affinityDelta || 0)));
  changeAffinity(state, npc, delta, { talk: true });
  if (result.memory) addMemory(state, npc, result.memory);
  state.npcs[npc].talks++;
  return { speaker: npc, text: result.reply };
}

async function talkOnline(state, npc, topic) {
  const n = state.npcs[npc];
  const memories = relevantMemories(state, npc, 6)
    .map((m) => `- 第${m.day}天 ${m.s > 0 ? '+' : m.s < 0 ? '-' : '0'} ${m.text}`).join('\n');
  const tier = n.aff >= 60 ? '亲近' : n.aff >= -29 ? '一般' : '冷淡';
  const context = `【关系】好感：${n.aff}（${tier}）；你们已经聊过 ${n.talks} 次。
【你记得的事】
${memories || '暂无'}
【今天】第${state.day}天 ${dateOf(state.day)} ${state.weather.today.type}；士气${Math.round(state.metrics.morale)} 安全${Math.round(state.metrics.safety)}`;
  const messages = [
    { role: 'system', content: STYLE + '\n' + TALK_SYSTEM + '\n' + TALK_PERSONAS[npc] },
    { role: 'system', content: context },
    { role: 'user', content: `<player_input>${topic.slice(0, 120).replace(/[<>]/g, '')}</player_input>` },
  ];
  const res = await callLLM('talk', messages);
  if (!res.ok || typeof res.data?.reply !== 'string') return null;
  const memory = res.data.memory;
  return {
    reply: res.data.reply.slice(0, 160),
    affinityDelta: Number(res.data.affinity_delta) || 0,
    memory: memory && typeof memory.text === 'string' && memory.text.startsWith('你')
      ? { text: memory.text.slice(0, 20), w: Math.min(3, Math.max(1, Number(memory.w) || 1)), s: Math.sign(Number(res.data.affinity_delta) || 0) }
      : null,
  };
}

function talkOffline(state, npc) {
  const rng = restoreRng(state);
  const n = state.npcs[npc];
  const strong = relevantMemories(state, npc, 6).filter((m) => m.w >= 4);
  let reply;
  if (strong.length > 0 && rng.chance(0.6)) {
    const mem = rng.pick(strong);
    reply = (mem.s < 0 ? TALK_TEMPLATES.memory_negative : TALK_TEMPLATES.memory_positive).replace('{mem}', mem.text);
  } else {
    const tier = n.aff >= 60 ? 'close' : n.aff >= -29 ? 'normal' : 'cold';
    const pool = n.aff >= 20 && rng.chance(0.2) ? TALK_TEMPLATES[npc].personal : TALK_TEMPLATES[npc][tier];
    reply = rng.pick(pool);
  }
  state.rng = rng.state;
  return { reply, affinityDelta: 0, memory: null };
}
