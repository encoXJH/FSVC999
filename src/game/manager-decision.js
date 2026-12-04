import { MANAGER_DECISIONS, MANAGER_DECISION_TEXT as T } from './data/manager-decisions.js';

export function isManagerDecision(id) {
  return Object.hasOwn(MANAGER_DECISIONS, id);
}

const normalize = (text) => text.normalize('NFKC').replace(/\s+/g, '').replace(/[。.!！]+$/u, '');

// 只接受完整选项或明确报号，不用关键词包含、相似度和 LLM 猜测经理意图。
export function managerChoice(input, event) {
  if (!isManagerDecision(event?.id)) return null;
  const text = normalize(input);
  const key = text.match(/^(?:我)?(?:就)?(?:选(?:择)?|确认)?([ABC])(?:键|选项|方案)?(?:吧|了)?$/i)?.[1]?.toUpperCase();
  const place = text.match(/^(?:我)?(?:就)?(?:选(?:择)?|确认)?第([一二三123])(?:个|项)(?:吧|了)?$/)?.[1];
  const selected = key || (place ? event.options['一二三123'.indexOf(place) % 3]?.key : null);
  const aliases = MANAGER_DECISIONS[event.id].aliases;
  return event.options.find((option) => !option.locked && (selected === option.key
    || (!selected && [option.label, ...(aliases[option.key] || [])].some((label) => normalize(label) === text)))) || null;
}

export const managerReceipt = (label) => T.recorded.replace('{choice}', () => label);
