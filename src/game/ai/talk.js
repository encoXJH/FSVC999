// src/game/ai/talk.js — 工友聊天（05 §4；离线 04 §8.2）
import { TALK_TEMPLATES } from '../data/text.js';
import { NPCS } from '../data/npcs.js';
import { relevantMemories, addMemory } from '../memory.js';
import { changeAffinity } from '../npc.js';
import { restoreRng } from '../state.js';

export async function talkToNpc(state, npc) {
  const result = talkOffline(state, npc);

  const delta = Math.max(-5, Math.min(5, Math.round(result.affinityDelta || 0)));
  changeAffinity(state, npc, delta, { talk: true });
  if (result.memory) addMemory(state, npc, result.memory);
  state.npcs[npc].talks++;
  return { speaker: npc, text: result.reply };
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
