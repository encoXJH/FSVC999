import { EVENTS } from './data/events.js';
import { PACKAGES } from './data/packages.js';
import { KEY_DAYS } from './data/config.js';
import { FIRST_WORK_GOALS, SITE_GOAL_TEXT as T } from './data/site-objectives.js';
import { phaseWu } from './effects.js';

const lossFormat = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 1 });
const validDay = (day) => Number.isFinite(day) && day > 0;
export const goalText = (template, fields) => template.replace(/\{(\w+)\}/g, (_, key) => fields[key] ?? '');

function playerChoice(state, id) {
  const key = state.events.lastChoices?.[id] ?? state.flags?.[`${id}_choice`];
  return EVENTS[id].options.find((option) => option.key === key) ?? null;
}

function observedWork(state, ids, field, choiceDay, label) {
  return ids.flatMap((id) => {
    const day = state.packages[id]?.[field];
    if (!validDay(day)) return [];
    const name = PACKAGES[id].name;
    return [{ id, day, name, text: goalText(label, { day, name }), earlier: validDay(choiceDay) && day < choiceDay }];
  }).sort((a, b) => a.day - b.day || a.id.localeCompare(b.id));
}

function needsExcavation(state, id) {
  const stage = PACKAGES[id].phases.indexOf('EX');
  const pkg = state.packages[id];
  return stage >= 0 && !pkg.doneDay && pkg.phaseIdx <= stage;
}

function handoffGoal(state) {
  const site = state.packages.P01;
  const choice = playerChoice(state, 'E02');
  const percent = site.doneDay ? 100 : Math.max(0, Math.min(99, Math.floor(site.prog / (phaseWu(state, 'P01', 'SITE') || 1) * 100)));
  const lines = [site.doneDay ? goalText(T.handoffStatus, { day: site.doneDay }) : T.handoffNext];
  if (!choice) return { title: T.handoff, short: site.doneDay ? T.handoffReady : goalText(T.handoffProgress, { percent }),
    stage: site.doneDay ? 'decision' : 'progress', lines: site.doneDay ? [...lines, T.unpicked] : lines, starts: [] };

  const goal = FIRST_WORK_GOALS[choice.key];
  const ids = goal.packages ?? Object.keys(PACKAGES).filter((id) => PACKAGES[id].buildings.length > 0);
  const choiceDay = state.events.firstHandoffChoiceDay;
  const observed = observedWork(state, ids, 'startDay', choiceDay, T.started);
  const starts = observed.slice(0, goal.required);
  lines.push(goalText(T.picked, { choice: choice.label }));
  if (starts.length < goal.required) return { title: T.handoff, short: goalText(T.trackShort, goal), stage: 'progress',
    lines: [...lines, goalText(T.track, goal)], starts };

  // 场平交接卡弹出前，当天有些工程可能已动工；不要把这段进度归功于尚未作出的排序。
  if (starts.every((start) => start.earlier)) {
    const pendingDig = ids.some((id) => needsExcavation(state, id));
    const dug = observedWork(state, ids, 'excavatedDay', choiceDay, T.excavated);
    const reached = dug.find((item) => !item.earlier) || (!pendingDig ? dug[0] : null);
    lines.push(T.followDigHint);
    if (reached) return { title: T.handoff, short: reached.text, stage: 'complete', lines, starts: [...starts, reached] };
    if (pendingDig) return { title: T.handoff, short: T.followDig, stage: 'progress', lines, starts };
    lines.push(T.digLegacy);
  }
  const short = starts.length === 1 ? starts[0].text : goalText(T.startsSummary, { count: starts.length });
  return { title: T.handoff, short, stage: 'complete', lines, starts };
}

function firstStormGoal(state) {
  const choice = playerChoice(state, 'E04');
  const report = state.stats.typhoonReports?.typhoon1;
  const lines = choice ? [goalText(T.picked, { choice: choice.label })] : [];
  if (report && Number.isFinite(report.loss) && validDay(report.day) && typeof report.severe === 'boolean') {
    const loss = lossFormat.format(report.loss);
    return { title: T.storm, short: goalText(T.stormAfter, { loss }), stage: 'complete', starts: [],
      lines: [...lines, goalText(T.directLoss, { day: report.day, loss }), report.severe ? T.severe : T.noSevere] };
  }
  if (state.flags._typhoon1Settled || state.day > KEY_DAYS.typhoon1) {
    return { title: T.storm, short: T.stormLegacy, stage: 'record', starts: [], lines: [...lines, T.legacyLoss] };
  }
  if (choice) return { title: T.storm, short: T.chosenStorm, stage: 'armed', starts: [],
    lines: [...lines, goalText(T.waitStorm, { day: KEY_DAYS.typhoon1 })] };

  const warning = state.events.active === 'E04' || state.events.queue?.includes('E04') || !!state.events.fired?.E04
    || state.weather.forecast?.slice(0, KEY_DAYS.typhoon1 - state.day).some(({ type }) => type === 'typhoon');
  if (warning) return { title: T.storm, short: T.forecast, stage: 'decision', starts: [],
    lines: [goalText(T.forecastDate, { day: KEY_DAYS.typhoon1 }), T.unpicked] };
  return { title: T.storm, short: T.weatherWatch, stage: 'upcoming', starts: [], lines: [T.weatherWatch] };
}

// 只观察现有工程与事件记录，不推进时间、不设置目标胜负。
export function siteObjectives(state) {
  const handoff = handoffGoal(state);
  const storm = firstStormGoal(state);
  const active = storm.stage !== 'upcoming' ? storm : handoff;
  const archived = (active.stage === 'complete' || active.stage === 'record') && !!state.events.fired?.E17;
  return { summary: archived ? T.archive : active.short, stage: archived ? 'record' : active.stage, items: [handoff, storm] };
}
