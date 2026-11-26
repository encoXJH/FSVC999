// ?demo=1 的离线可运行演示脚本。改这个数组即可调整录像节奏和对白。
import { execute } from './commands.js';
import { getActiveEvent } from './events.js';
import { PACKAGES } from './data/packages.js';
import { TRADES } from './data/trades.js';

export const DEMO_CHAPTERS = Object.freeze([
  { id: 'opening', name: '开场' },
  { id: 'typhoon', name: '台风' },
  { id: 'gaokao', name: '高考' },
  { id: 'truss', name: '网架' },
  { id: 'semester', name: '开学' },
  { id: 'finale', name: '结局前夜' },
]);

export const DEMO_SCRIPT = [
  { day: 2, radio: '招三个土方队，先把场地平了' },
  { event: 'E03', choice: 'A' },
  { event: 'E04', radio: '全面防台，塔吊全部降臂，停工两天', choice: 'A', fallbackMs: 2000 },
  { event: 'E16', choice: 'A' },
  { event: 'E17', choice: 'A' },
  { event: 'E18', choice: 'C' },
  { event: 'E20', choice: 'A', speech: '谢谢大家，这楼有你们的名字' },
];

function crewTotal(state, trade) {
  return state.crews[trade].n + state.crews[trade].incoming.reduce((sum, item) => sum + item.n, 0);
}
function craneTotal(state) {
  return state.cranes.n + state.cranes.incoming.reduce((sum, item) => sum + item.n, 0);
}
function ensureCrew(state, trade, target) {
  const n = Math.min(target, TRADES[trade].max) - crewTotal(state, trade);
  if (n > 0) execute(state, { op: 'hire', trade, n });
}
function ensureCranes(state, target) {
  const n = Math.min(target, TRADES.crane.max) - craneTotal(state);
  if (n > 0) execute(state, { op: 'rent_crane', n });
}
function hasActivePhase(state, phases) {
  return Object.entries(state.packages).some(([id, pkg]) => !pkg.doneDay && phases.includes(PACKAGES[id].phases[pkg.phaseIdx]));
}

// 画面之外按 balanced 配置补足资源，所有数值操作仍走指令校验。
function balanced(state) {
  const structureNeeded = hasActivePhase(state, ['FD', 'ST', 'TR']);
  const finishNeeded = hasActivePhase(state, ['ST', 'TR', 'FA']);
  // 第 2 天由分镜对讲招 3 队，第 3 天再补到 balanced 的 4 队，避免变成 7 队提前竣工。
  if (state.day >= 3) ensureCrew(state, 'earth', 4);
  if (state.packages.P01.doneDay && structureNeeded) {
    ensureCrew(state, 'structure', 6);
    if (hasActivePhase(state, ['ST', 'TR'])) ensureCranes(state, 10);
  }
  if (state.day >= 200 && structureNeeded) ensureCrew(state, 'structure', 8);
  if (state.day >= 330 && structureNeeded) ensureCrew(state, 'structure', 10);
  if (state.day >= 330 && finishNeeded) ensureCrew(state, 'finish', 8);
  if (state.day > 60 && hasActivePhase(state, ['ST', 'TR'])) ensureCranes(state, 10);
  if (!hasActivePhase(state, ['ST', 'TR']) && state.cranes.n > 0) execute(state, { op: 'return_crane', n: state.cranes.n });
  if (!structureNeeded && state.crews.structure.n > 0) execute(state, { op: 'dismiss', trade: 'structure', n: state.crews.structure.n });
  if (!hasActivePhase(state, ['FA']) && state.crews.finish.n > 0) execute(state, { op: 'dismiss', trade: 'finish', n: state.crews.finish.n });
}

export function createDemo({ state, radio, chooseEvent }) {
  const done = new Set();
  let lastDay = 0;
  let typing = false;
  let pendingChoice = null;
  let fallback = null;

  async function typeRadio(text) {
    if (typing) return;
    typing = true;
    radio.inputEl.value = '';
    for (const char of text) {
      radio.inputEl.value += char;
      await new Promise((resolve) => setTimeout(resolve, 45));
    }
    document.getElementById('radio-send').click();
    typing = false;
  }

  async function typeSpeechAndChoose(pending) {
    typing = true;
    const input = document.getElementById('modal-speech');
    if (input) {
      for (const char of pending.speech) {
        input.value += char;
        await new Promise((resolve) => setTimeout(resolve, 55));
      }
    }
    typing = false;
    if (state.events.active === pending.id) chooseEvent(pending.id, pending.choice, pending.speech);
  }

  function scheduleEvent(eventId, now) {
    const index = DEMO_SCRIPT.findIndex((entry) => entry.event === eventId);
    const entry = DEMO_SCRIPT[index];
    if (entry && !done.has(`event:${eventId}`)) {
      done.add(`event:${eventId}`);
      if (entry.radio) {
        fallback = { id: eventId, choice: entry.choice, at: now + (entry.fallbackMs || 2000) };
        void typeRadio(entry.radio);
      } else {
        pendingChoice = { id: eventId, choice: entry.choice, speech: entry.speech, at: now + 900 };
      }
      return;
    }
    if (entry) return;
    const active = getActiveEvent(state);
    const options = active?.options?.filter((option) => !option.locked) || [];
    const option = options.find((item) => item.tag === 'safe') || options[0];
    if (option) pendingChoice = { id: eventId, choice: option.key, at: now + 600 };
  }

  function tick() {
    if (state.phase !== 'play') return;
    if (lastDay !== state.day) {
      balanced(state);
      lastDay = state.day;
    }
    const now = performance.now();
    for (let i = 0; i < DEMO_SCRIPT.length; i++) {
      const entry = DEMO_SCRIPT[i];
      if (entry.day && state.day >= entry.day && !done.has(`day:${i}`)) {
        done.add(`day:${i}`);
        void typeRadio(entry.radio);
      }
    }
    if (fallback && now >= fallback.at) {
      if (state.events.active === fallback.id) chooseEvent(fallback.id, fallback.choice);
      fallback = null;
    }
    if (pendingChoice && now >= pendingChoice.at) {
      const pending = pendingChoice;
      pendingChoice = null;
      if (state.events.active === pending.id) {
        if (pending.speech) void typeSpeechAndChoose(pending);
        else chooseEvent(pending.id, pending.choice);
      }
    }
    if (state.events.active && !pendingChoice && !typing) scheduleEvent(state.events.active, now);
  }

  return {
    tick,
    script: DEMO_SCRIPT,
    get status() { return { typing, pendingChoice, fallback, done: [...done] }; },
  };
}
