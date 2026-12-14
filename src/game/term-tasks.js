// src/game/term-tasks.js — 节气卡动手题的规则层（10-JIEQI §4.4）
// 纯函数：不读 DOM、时钟或 Math.random。界面把"哪样器材接在哪个端子"交进来，这里判定对错并解释现象。
// 判定结果与原来的三选一等价：全对 = 顺时，否则 = 逆时，所以回响、补救和平衡都不需要另设一套。
import { TERM_TASKS } from './data/term-tasks.js';

export function taskFor(term) {
  return TERM_TASKS[term] || null;
}

// 卡面上给界面的部分：东西一列按定义顺序，位置一列按"答案顺序"轮换 1 到 n-1 位，
// 这样没有任何一行是"上下相连"（第 i 样东西的答案不在第 i 个位置）。
// 顺序由节气名决定：固定、可复现。判定看 id，不看顺序；卡面里不带答案和错接说明。
export function taskCard(term) {
  const task = TERM_TASKS[term];
  if (!task) return null;
  const n = task.tools.length;
  const seed = [...term].reduce((sum, ch) => sum + ch.codePointAt(0), 0);
  const shift = n > 1 ? 1 + (seed % (n - 1)) : 0;
  const byAnswer = task.tools.map((tool) => task.terminals.find((terminal) => terminal.id === task.solution[tool.id]));
  const terminals = byAnswer.map((_, index) => byAnswer[(index + shift) % n]).map((terminal) => ({ ...terminal }));
  return { kind: task.kind, goal: task.goal, terminals, tools: task.tools.map((tool) => ({ ...tool })) };
}

// 接线状态：{ 器材 id: 端子 id }。一个端子只接一样器材，后接的会把先接的顶掉。
export function placeTool(task, wiring, toolId, terminalId) {
  if (!task.tools.some((tool) => tool.id === toolId) || !task.terminals.some((terminal) => terminal.id === terminalId)) return { ...wiring };
  const next = {};
  for (const [tool, terminal] of Object.entries(wiring)) if (terminal !== terminalId) next[tool] = terminal;
  next[toolId] = terminalId;
  return next;
}

export function removeTool(wiring, toolId) {
  const next = { ...wiring };
  delete next[toolId];
  return next;
}

export function removeLast(wiring) {
  const keys = Object.keys(wiring);
  return removeTool(wiring, keys[keys.length - 1]);
}

export function wiringComplete(task, wiring) {
  return task.tools.every((tool) => task.terminals.some((terminal) => terminal.id === wiring[tool.id]));
}

// 接错位置的器材 id 列表：通电后画面按它把线画成红色。
export function faultyTools(task, wiring) {
  return task.tools.filter((tool) => wiring[tool.id] !== task.solution[tool.id]).map((tool) => tool.id);
}

// 玩家实际接法的文字记录，写进对局状态，供雨中现场和纪念册显示"你当时是怎么接的"。
export function wiringLabel(task, wiring) {
  const name = (list, id) => list.find((item) => item.id === id)?.label || id;
  return task.tools.filter((tool) => wiring[tool.id]).map((tool) => `${tool.label}→${name(task.terminals, wiring[tool.id])}`).join('；');
}

// 提交接线：{ ok, correct, wiring, faults, summary }。summary 是不带答案的现象说明，给界面显示。
export function judgeWiring(task, wiring) {
  const complete = wiringComplete(task, wiring);
  const faulty = complete ? faultyTools(task, wiring) : [];
  const faults = faulty.map((toolId) => {
    const tool = task.tools.find((item) => item.id === toolId);
    return { tool: toolId, label: tool.label, terminal: wiring[toolId], text: task.faults[toolId]?.[wiring[toolId]] || '' };
  });
  const correct = complete && faults.length === 0;
  return {
    ok: complete, correct, wiring: { ...wiring }, faults,
    summary: !complete ? '' : correct ? task.ok : faults.map((fault) => fault.text).join(''),
  };
}
