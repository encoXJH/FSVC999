import { ECHO_CHAPTER, ECHO_TRIAL } from './data/echo-trial.js';
import { TERM_CONSEQUENCES } from './data/term-consequences.js';
import { createState } from './state.js';
import { execute } from './commands.js';
import { stepDay } from './sim.js';
import { check, applyChoice, eventById } from './events.js';
import { getConsequence, termChronicleFacts } from './term-consequences.js';

export function createEchoTrialState(seed = ECHO_TRIAL.seed) {
  const state = createState(seed);
  execute(state, { op: 'hire', trade: 'earth', n: 4 });
  while (state.day < ECHO_CHAPTER.day) {
    stepDay(state);
    if (state.events.active) applyChoice(state, state.events.active, 'A');
  }
  // 隔离的试玩预报保证玩家能看到回响；发不发生事故仍由正常模拟决定。
  state.weatherOverride.push({ type: 'heavy_rain', until: ECHO_TRIAL.rainUntil });
  check(state);
  return state;
}

export function echoTrialFinished(state) {
  if (state.phase !== 'play' || state.milestones.M4.done) return true;
  const entry = getConsequence(state, 'jingzhe');
  return (entry?.day && state.day > entry.day + 1) || state.day >= ECHO_TRIAL.endDay;
}

export function echoTrialChoice(state) {
  const key = state.events.lastChoices?.[ECHO_TRIAL.eventId];
  const picked = eventById(ECHO_TRIAL.eventId)?.options.find((option) => option.key === key);
  const entry = getConsequence(state, 'jingzhe');
  // 亲手接线时显示玩家实际接法；按选项键作答（无人演示、调试）时仍显示原选项文字。
  const label = state.termTasks?.jingzhe?.label || picked?.label;
  return label && entry ? { label, day: entry.answerDay, rescueDay: entry.rescueDay } : null;
}

export function echoTrialExcerpt(state) {
  const entry = getConsequence(state, 'jingzhe');
  const def = TERM_CONSEQUENCES.jingzhe;
  const fact = termChronicleFacts(state).find((row) => row.term === 'jingzhe');
  const memory = state.npcs[def.speaker].mem.find(({ day, text }) => day === entry?.day && text === def.memory[entry?.outcome]);
  return { fact, memory, choice: echoTrialChoice(state) };
}

