// src/game/ai/validate.js — AI 动态事件严格校验（05 §8.4）
import { BANNED } from '../data/text.js';
import { parseEffect } from '../effects.js';

const SPEAKERS = ['li', 'chen', 'fang', 'huang', 'zhou', 'zheng'];
const TAGS = ['safe', 'fast', 'cheap', 'moral'];
const THEMES = ['台风', '高考', '春节', '古井', '红包', '讨薪', '事故'];
const REAL_NAMES = ['习近平', '毛泽东', '邓小平', '钟南山', '袁隆平'];
const LIMITS = { cash: 300, morale: 8, safety: 8, trust: 8, quality: 4 };

export function validateAiEvent(card, state) {
  const fail = (reason) => ({ ok: false, reason });
  if (!card || typeof card !== 'object') return fail('不是对象');
  if (typeof card.title !== 'string' || card.title.length === 0 || card.title.length > 12) return fail('标题超长');
  if (typeof card.text !== 'string' || card.text.length === 0 || card.text.length > 120) return fail('正文超长');
  if (!SPEAKERS.includes(card.speaker)) return fail('不存在的 npc');
  if (!Array.isArray(card.options) || card.options.length < 2 || card.options.length > 3) return fail('选项数量非法');
  const allText = card.title + card.text + JSON.stringify(card.options);
  if (BANNED.some((w) => allText.includes(w))) return fail('含敏感词');
  if (REAL_NAMES.some((w) => allText.includes(w))) return fail('含真实人名');
  if (THEMES.some((w) => allText.includes(w))) return fail('使用剧本专属主题');

  const options = [];
  for (const opt of card.options) {
    if (!opt || typeof opt !== 'object' || Array.isArray(opt)) return fail('选项不是对象');
    if (typeof opt.label !== 'string' || opt.label.length === 0 || opt.label.length > 16) return fail('选项文字超长');
    if (typeof opt.hint !== 'string' || opt.hint.length > 20) return fail('hint 超长');
    if (!TAGS.includes(opt.tag)) return fail('tag 非法');
    if (typeof opt.reply !== 'string' || opt.reply.length > 40) return fail('reply 超长');
    if (!Array.isArray(opt.effects) || opt.effects.length < 1 || opt.effects.length > 3) return fail('效果数量非法');
    const effects = [];
    let positive = false, negative = false;
    for (const effect of opt.effects) {
      const converted = validateEffect(effect, state);
      if (!converted.ok) return fail(converted.reason);
      effects.push(converted.effect);
      if (converted.negative) negative = true; else positive = true;
    }
    if (!positive || !negative) return fail('选项必须同时有正面和负面效果');
    options.push({ label: opt.label, hint: opt.hint, tag: opt.tag, reply: opt.reply, effects });
  }
  return { ok: true, card: { title: card.title, speaker: card.speaker, text: card.text, options } };
}

function convertedEffect(notation, negative) {
  try {
    parseEffect(notation);
  } catch {
    return { ok: false, reason: '转换后的效果无法解析' };
  }
  return { ok: true, effect: notation, negative };
}

function validateEffect(effect, state) {
  const fail = (reason) => ({ ok: false, reason });
  if (!effect || typeof effect !== 'object') return fail('效果不是对象');
  const { type, value } = effect;
  if (typeof type !== 'string') return fail('未知的效果 key');
  if (type === 'aff') {
    if (!SPEAKERS.includes(effect.npc) || !Number.isFinite(value) || value < -12 || value > 12) return fail('aff 越界');
    return convertedEffect(`aff.${effect.npc} ${value}`, value < 0);
  }
  if (type === 'delay') {
    const pkg = state.packages[effect.pkg];
    if (!pkg || !pkg.startDay || pkg.doneDay) return fail('delay 的包不在施工中');
    if (!Number.isInteger(effect.days) || effect.days < 1 || effect.days > 7) return fail('delay 天数越界');
    return convertedEffect(`delay ${effect.pkg} ${effect.days}`, true);
  }
  if (type === 'prod') {
    if (!['earth', 'structure', 'finish'].includes(effect.trade)) return fail('prod 工种非法');
    if (!Number.isFinite(effect.mult) || effect.mult < 0.85 || effect.mult > 1.15) return fail('prod 倍率越界');
    if (!Number.isInteger(effect.days) || effect.days < 3 || effect.days > 20) return fail('prod 天数越界');
    return convertedEffect(`prod ${effect.trade} ×${effect.mult} ${effect.days}d`, effect.mult < 1);
  }
  if (Object.hasOwn(LIMITS, type)) {
    if (!Number.isFinite(value) || value < -LIMITS[type] || value > LIMITS[type]) return fail(`${type} 越界`);
    return convertedEffect(`${type} ${value}`, value < 0);
  }
  return fail('未知的效果 key');
}
