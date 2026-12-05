import { MANAGER_DECISIONS, MANAGER_DECISION_TEXT as T } from './data/manager-decisions.js';

export function isManagerDecision(id) {
  return Object.hasOwn(MANAGER_DECISIONS, id);
}

const normalize = (text) => text.normalize('NFKC').replace(/\s+/g, '').replace(/[。.!！]+$/u, '');
const PLACE_INDEX = { 一: 0, 二: 1, 三: 2, 1: 0, 2: 1, 3: 2 };

// 只接受完整选项或明确报号，不用关键词包含、相似度和 LLM 猜测经理意图。
// event.options 的顺序是界面上的显示顺序（规则层会轮换），所以"选 A"和"第二个"都按显示顺序解析：
// 玩家看到第一个按钮写着 B，说"选 A"选中的就是它。选项的键只用于程序内部，不对玩家显示。
export function managerChoice(input, event) {
  if (!isManagerDecision(event?.id)) return null;
  const text = normalize(input);
  const key = text.match(/^(?:我)?(?:就)?(?:选(?:择)?|确认)?([ABC])(?:键|选项|方案)?(?:吧|了)?$/i)?.[1]?.toUpperCase();
  const place = text.match(/^(?:我)?(?:就)?(?:选(?:择)?|确认)?第([一二三123])(?:个|项)(?:吧|了)?$/)?.[1];
  const index = key ? 'ABC'.indexOf(key) : place !== undefined ? PLACE_INDEX[place] : -1;
  const aliases = MANAGER_DECISIONS[event.id].aliases;
  const at = index >= 0 ? event.options[index] : null;
  return (at && !at.locked ? at : null)
    || (index < 0 && event.options.find((option) => !option.locked
      && [option.label, ...(aliases[option.key] || [])].some((label) => normalize(label) === text))) || null;
}

export const managerReceipt = (label) => T.recorded.replace('{choice}', () => label);
