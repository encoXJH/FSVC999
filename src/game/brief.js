// 「开学之前」与正式局共用每日模拟、调度、事件和验收。仅选定节点等玩家决定。
import { createState } from './state.js';
import { stepDay } from './sim.js';
import { execute } from './commands.js';
import { setSteward, stewardTick } from './steward.js';
import { applyChoice, getActiveEvent } from './events.js';
import { MANAGER_DECISIONS } from './data/manager-decisions.js';

const STOPS = new Set(['J_mangzhong', 'E04', 'E16']);
export function createBrief() {
  const state = createState(20230301);
  // 短章自动处理场平交接，保留录制时固定的调度顺序。
  state.flags.fixedBriefOrder = true;
  return runBrief(state, 'start');
}

function runBrief(state, stop) {
  const history = {};
  function choose(key) {
    if (stop === 'start') {
      if (![2, 4].includes(key)) return false;
      const hired = execute(state, { op: 'hire', trade: 'earth', n: key });
      if (!hired.ok) return false;
      history.start = key;
    } else {
      if (!STOPS.has(stop)) return false;
      const event = getActiveEvent(state);
      const opt = event.options.find(
        (o) =>
          !o.locked &&
          (event.id === 'J_mangzhong'
            ? Number.isInteger(key) && key >= o.range[0] && key <= o.range[1]
            : o.key === key)
      );
      if (!opt) return false;
      const result = applyChoice(state, stop, opt.key);
      if (!result.ok) return false;
      history[stop] = { key, label: opt.label, reply: result.reply?.text, correct: result.quiz?.correct };
    }
    stop = null;
    return true;
  }
  function advance() {
    if (stop) return;
    const event = getActiveEvent(state);
    if (event) {
      if (STOPS.has(event.id)) {
        stop = event.id;
        return;
      }
      const preferred =
        MANAGER_DECISIONS[event.id]?.recommended ||
        (event.id === 'E26R' ? 'A' : null) ||
        state.events.activeOptions?.find((o) => o.correct)?.key;
      const allowed = event.options.filter((o) => !o.locked);
      const option = allowed.find((o) => o.key === preferred) || allowed[0];
      if (!option || !applyChoice(state, event.id, option.key).ok) throw Error('未能结算事件 ' + event.id);
      if (event.id === 'E16b') history.letter = {day: state.day, text: event.text};
    }
    // 让首批队伍独立完成场平，交接之后才开始托管。
    if (state.packages.P01.doneDay && !state.steward?.on) setSteward(state, true);
    stewardTick(state);
    stepDay(state);
    if (state.milestones.M4.done || state.phase === 'failed') stop = 'finish';
    else if (STOPS.has(state.events.active)) stop = state.events.active;
    else if (state.stats.typhoonReports?.typhoon1 && !history.storm) {
      history.storm = state.stats.typhoonReports.typhoon1;
      stop = 'storm';
    }
  }
  return {
    state,
    history,
    choose,
    advance,
    get stop() {
      return stop;
    },
    resume() {
      if (stop === 'storm') stop = null;
    },
  };
}

// Each branch gets the same random stream per sample. No progression or
// random draws leak back into the player's timeline.
export function forecastStorm(state, samples = 24) {
  if (state.events.active !== 'E04') return [];
  return getActiveEvent(structuredClone(state)).options.filter(o => !o.locked).map(({key}) => {
    let cost, damage = 0, injuries = 0;
    for (let i = 1; i <= samples; i++) {
      const copy = structuredClone(state);
      copy.rng.s = (copy.rng.s + Math.imul(i, 0x9e3779b9)) >>> 0;
      const branch = runBrief(copy, 'E04');
      if (!branch.choose(key)) return null;
      cost = state.cash - copy.cash;
      while (!branch.stop && copy.day < state.day + 8) branch.advance();
      const report = branch.history.storm;
      if (!report) return null;
      damage += report.loss;
      injuries += Number(report.severe);
    }
    const average = Math.round(damage / samples);
    return { key, cost: Math.round(cost), average, injuries, samples };
  }).filter(Boolean);
}

export function briefOutcome(state, history) {
  const {M3, M4} = state.milestones;
  const {major, severe} = state.accidents;
  const deficit = state.cash < 0;
  const safe = !major && !severe;
  const opening = M4.done && M3.onTime && safe;
  const kind = !safe ? 'safety' : !M4.done ? 'unfinished' : !M3.onTime ? 'late'
    : deficit ? 'deficit' : !M4.onTime ? 'overtime' : history.E16?.key === 'A' ? 'care'
    : state.metrics.quality >= 85 ? 'craft' : 'steady';
  return {kind, opening, deficit};
}
