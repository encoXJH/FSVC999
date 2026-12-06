// src/game/term-consequences.js — 节气卡的工地回响（10-JIEQI §4.1）
// 纯规则：准备、风险、补救、实际施工后果与回忆；不读 DOM、时钟或 Math.random。
import { TERM_CONSEQUENCES as DEFS, TERM_CONSEQUENCE_RULES as RULES, TERM_SITE_ADDITIONS as SITE, TERM_CONSEQUENCE_TEXT as TEXT } from './data/term-consequences.js';
import { PACKAGES } from './data/packages.js';
import { HARD_CAP } from './data/config.js';
import { applyEffects } from './effects.js';
import { addMemory } from './memory.js';
import { changeAffinity } from './npc.js';
import { canWork } from './alloc.js';
import { createRng, deriveSeed } from './rng.js';

export function consequenceFor(term) {
  return DEFS[term] || Object.values(DEFS).find((def) => def.term === term) || null;
}

function ensure(state) {
  state.termConsequences ||= {};
  return state.termConsequences;
}

export function getConsequence(state, term) {
  return state.termConsequences?.[term] || state.terms?.log?.[term]?.consequence || null;
}

export function syncConsequences(state) {
  const entries = ensure(state);
  for (const [term, entry] of Object.entries(entries)) {
    if (state.terms?.log?.[term]) state.terms.log[term].consequence = entry;
  }
  return entries;
}

export function recordTermAnswer(state, term, correct) {
  const def = consequenceFor(term);
  if (!def) return null;
  const entry = {
    term, correct, answerDay: state.day, until: def.kind === 'planting' ? HARD_CAP : state.day + RULES[def.kind].window - 1,
    status: 'pending', outcome: null, pkg: null, rescue: null, rescueDay: null, warnedDay: null,
  };
  ensure(state)[term] = entry;
  if (state.terms?.log?.[term]) state.terms.log[term].consequence = entry;
  return correct ? def.ready : def.risk;
}

function activePackages(state, phases) {
  return Object.entries(state.packages).filter(([id, pkg]) =>
    !pkg.doneDay && phases.includes(PACKAGES[id].phases[pkg.phaseIdx]) && canWork(state, id));
}

function findTarget(state, def, assignments) {
  if (def.target === 'crane') {
    return Object.keys(assignments).find((id) => (assignments[id].cranes || 0) > 0
      && canWork(state, id) && ['ST', 'TR'].includes(PACKAGES[id].phases[state.packages[id].phaseIdx])) || null;
  }
  if (def.target === 'structure') return Object.keys(assignments).find((id) => assignments[id].structure > 0
    && PACKAGES[id].phases[state.packages[id].phaseIdx] === 'ST') || null;
  if (def.target === 'pit') return activePackages(state, ['EX'])[0]?.[0] || null;
  if (def.target === 'earthwork') return activePackages(state, ['SITE', 'EX'])[0]?.[0] || null;
  return Object.keys(assignments).find((id) => ['earth', 'structure', 'finish'].some((trade) => (assignments[id][trade] || 0) > 0)) || null;
}

function hasRescue(state, entry, def) {
  if (def.rescue === 'pump') return state.emergency.pumpUntil >= state.day;
  if (def.rescue === 'heat_break') return state.emergency.heatUntil >= state.day;
  if (def.rescue === 'winter_cure') return entry.rescue === 'winter_cure' || state.emergency.winterCure;
  if (def.rescue === 'transplant_care') return entry.rescue === 'transplant_care';
  return state.policies.safety === 'high' || (entry.rescue === 'safety' && state.day <= entry.until);
}

// 只给这张卡的风险窗口做专项交底，不覆盖玩家原有的全场安全政策。
export function rescueSafety(state, term) {
  const def = consequenceFor(term);
  if (!def || def.rescue !== 'safety') return { ok: false, error: '这张卡不需要专项安全交底' };
  const entry = getConsequence(state, term);
  if (!entry || entry.correct || entry.outcome || state.day > entry.until) return { ok: false, error: '当前没有待补救的交底' };
  entry.rescue = 'safety';
  entry.rescueDay = state.day;
  syncConsequences(state);
  return { ok: true, summary: `${def.term}专项安全交底已落实，原安全投入政策不变` };
}

function workingInWeather(state, def, assignments) {
  if (!def.weather?.includes(state.weather.today.type)) return false;
  if (def.kind === 'lightning') {
    return Object.keys(assignments).some((id) => ['SITE', 'EX'].includes(PACKAGES[id].phases[state.packages[id].phaseIdx]));
  }
  return Object.keys(assignments).length > 0;
}

function applicable(state, def, pkg) {
  return !!pkg && (!def.weather || def.weather.includes(state.weather.today.type));
}

function outputFor(def, entry, outcome, pkg) {
  const text = outcome === 'risk' ? def.riskWarning : outcome === 'miss' ? def.riskText : outcome === 'rescued' ? def.rescued : def.safe;
  return {
    type: 'termConsequence', term: entry.term, termName: def.term, kind: def.kind, outcome,
    pkg: pkg || null, title: outcome === 'miss' ? def.missTitle || def.riskTitle : outcome === 'risk' ? def.riskTitle : def.safeTitle,
    speaker: def.speaker, text: text.replaceAll('{pkg}', PACKAGES[pkg]?.name || def.targetName),
    detail: outcome === 'risk' ? def.warningText : outcome === 'miss'
      ? def.accidentText?.replaceAll('{pkg}', PACKAGES[pkg]?.name || def.targetName) || '' : '',
    correct: entry.correct,
  };
}

function remember(state, def, outcome, pkg) {
  addMemory(state, def.speaker, { text: def.memory[outcome], w: outcome === 'miss' ? 4 : 3, s: outcome === 'miss' ? -1 : 1 });
  state.facts.push({ day: state.day, text: def.fact[outcome], w: 3 });
  if (outcome === 'miss' && !['curing', 'planting'].includes(def.kind)) changeAffinity(state, def.speaker, -2);
  if (pkg) state.flags[`term_${def.term}_pkg`] = pkg;
}

function markRescue(state, def) {
  const term = Object.keys(DEFS).find((key) => DEFS[key] === def);
  const entry = term ? getConsequence(state, term) : null;
  if (!entry || entry.correct || entry.outcome || state.day > entry.until) return null;
  entry.rescue = def.rescue;
  entry.rescueDay = state.day;
  syncConsequences(state);
  return entry;
}

// 补救保留原指令的费用和有效期，不会把原来的答错改成顺时。
export function noteRescue(state, key) {
  const def = Object.values(DEFS).find((item) => item.rescue === key);
  return def ? markRescue(state, def) : null;
}


export function noteSafetyRescue(state, value) {
  if (value !== 'high') return null;
  let rescued = null;
  for (const def of Object.values(DEFS)) {
    if (def.rescue === 'safety') rescued = markRescue(state, def) || rescued;
  }
  return rescued;
}

export function rescueForTerm(state, term) {
  const def = consequenceFor(term);
  const entry = getConsequence(state, term);
  if (!def || !entry || entry.correct || entry.outcome || hasRescue(state, entry, def)) return null;
  const label = def.kind === 'heat' ? '立即防暑、送凉茶' : def.kind === 'drainage' ? '立即抽排加固'
    : def.kind === 'curing' || def.kind === 'planting' ? TEXT[def.rescue] : '加强安全投入';
  return { key: def.rescue, label };
}

function settle(state, def, entry, outcome, pkg, outputs, effectsApplied = false) {
  entry.status = 'settled';
  entry.outcome = outcome;
  entry.pkg = pkg || null;
  entry.day = state.day;
  if (outcome === 'miss' && !effectsApplied) {
    if (def.kind === 'drainage') applyEffects(state, [`rework ${pkg} ${RULES.drainage.rework}`, 'accident light']);
    else if (def.kind === 'crane') {
      state.packages[pkg].pausedUntil = Math.max(state.packages[pkg].pausedUntil, state.day + RULES.crane.stopDays - 1);
    }
  }
  remember(state, def, outcome, pkg);
  const output = outputFor(def, entry, outcome, pkg);
  if (def.kind === 'curing') output.detail = SITE.curingWait.replace('{days}', entry.waitDays);
  outputs.push(output);
  syncConsequences(state);
}

function warn(state, def, entry, pkg, outputs) {
  entry.warnedDay = state.day;
  entry.pkg = pkg;
  entry.status = 'risk';
  outputs.push(outputFor(def, entry, 'risk', pkg));
  syncConsequences(state);
}

// 只针对当天实际浇筑的第一包；决定质量之前记录结算，避免第二次扣原有寒潮质量。
export function coldPour(state, pkg, outputs) {
  const entry = getConsequence(state, 'daxue');
  if (!entry || entry.outcome || state.day > entry.until || state.weather.today.type !== 'cold') return false;
  const protectedPour = entry.correct || hasRescue(state, entry, DEFS.daxue);
  entry.waitDays = protectedPour ? RULES.curing.protectedWait : RULES.curing.reviewWait;
  settle(state, DEFS.daxue, entry, entry.correct ? 'ok' : protectedPour ? 'rescued' : 'miss', pkg, outputs, true);
  return protectedPour;
}

export function coldHandoffWait(state, pkg) {
  const entry = getConsequence(state, 'daxue');
  if (entry?.pkg !== pkg || !entry.waitDays) return 0;
  // 这批混凝土在施工期间也已经过了若干天，不能在整个主体结束时重新算一遍。
  entry.handoffExtra = Math.max(0, entry.waitDays - (state.day - entry.day));
  syncConsequences(state);
  return entry.handoffExtra;
}

export function noteLandscapeProgress(state) {
  const entry = getConsequence(state, 'guyu');
  if (!entry || entry.plantedDay || entry.outcome) return;
  entry.plantedDay = state.day;
  syncConsequences(state);
}

export function rescueTransplant(state) {
  const entry = getConsequence(state, 'guyu');
  if (state.phase !== 'play' || !entry?.plantedDay || !entry.warnedDay
    || state.day > entry.plantedDay + RULES.planting.establishDays || entry.rescue) return { ok: false, error: SITE.plantingClosed };
  return markRescue(state, DEFS.guyu) ? { ok: true, summary: SITE.plantingReady } : { ok: false, error: SITE.plantingClosed };
}

function plantingTick(state, entry, outputs) {
  // 赶工局若谷雨前已做完室外工程，试栽也可以直接落在已移交的景观上。
  if (!entry.plantedDay && state.packages[RULES.planting.package].doneDay) noteLandscapeProgress(state);
  if (!entry.plantedDay) return;
  const pkg = RULES.planting.package;
  if (state.day >= entry.plantedDay + RULES.planting.establishDays) {
    settle(state, DEFS.guyu, entry, entry.correct ? 'ok' : hasRescue(state, entry, DEFS.guyu) ? 'rescued' : 'miss', pkg, outputs, true);
  } else if (!entry.correct && !entry.warnedDay) warn(state, DEFS.guyu, entry, pkg, outputs);
}

function forecastMatch(state, entry, def) {
  return (state.weather.forecast || []).some((weather, index) => state.day + index + 1 <= entry.until && def.weather.includes(weather.type));
}

// 在生产后结算，基坑返工扣的是真实完成量；风险预警不重复记为事故。
export function termConsequenceTick(state, _rng, assignments) {
  const outputs = [];
  // 独立随机流：新增节气判定不能改变原有事故、导演和闲话的抽签序列。
  for (const [term, entry] of Object.entries(ensure(state))) {
    if (entry.outcome) continue;
    const def = DEFS[term];
    // 存档里出现不认识的节气键时跳过：这里抛错会顺着 stepDay 冒到帧循环，把整局冻住。
    if (!def) continue;
    if (state.day > entry.until) {
      entry.status = 'expired';
      entry.outcome = 'missed';
      entry.day = state.day;
      syncConsequences(state);
      continue;
    }
    if (def.kind === 'planting') { plantingTick(state, entry, outputs); continue; }
    const pkg = findTarget(state, def, assignments);
    if (def.kind === 'curing') {
      if (pkg && !entry.correct && !entry.warnedDay && !hasRescue(state, entry, def) && forecastMatch(state, entry, def)) {
        warn(state, def, entry, pkg, outputs);
      }
      continue;
    }
    if (!applicable(state, def, pkg)) {
      // 只用玩家能看到的预报，给可抽排的实际基坑留出补救机会。
      if (def.kind === 'drainage' && pkg && !entry.correct && !entry.warnedDay && !hasRescue(state, entry, def)
        && forecastMatch(state, entry, def)) {
        warn(state, def, entry, pkg, outputs);
      }
      continue;
    }
    const rescued = !entry.correct && hasRescue(state, entry, def);

    if (def.kind === 'lightning' || def.kind === 'heat') {
      if (entry.correct || rescued) settle(state, def, entry, rescued ? 'rescued' : 'ok', pkg, outputs);
      else if (!entry.warnedDay) {
        // 只预警一次；真正事故仍由原有概率、轻/重伤和费用规则结算。
        warn(state, def, entry, pkg, outputs);
      }
      continue;
    }
    if (def.kind === 'crane') {
      // 独立的种子随机流不占用主 RNG；只在未准备且未补救时判定险情。
      if (!entry.correct && !rescued) {
        const roll = createRng(deriveSeed(state.seed, entry.answerDay, 731)).next();
        if (roll >= RULES.crane.probability) continue;
      }
    }
    settle(state, def, entry, entry.correct ? 'ok' : rescued ? 'rescued' : 'miss', pkg, outputs);
  }
  return outputs;
}

// 原有事故判定命中后，补上原因、人物记忆和现场说明；不重复扣事故费用。
export function noteTermAccident(state, pkg, outputs) {
  for (const [term, entry] of Object.entries(state.termConsequences || {})) {
    const def = DEFS[term];
    if (!['lightning', 'heat'].includes(def.kind) || entry.correct || entry.outcome) continue;
    if (hasRescue(state, entry, def) || !applicable(state, def, pkg || findTarget(state, def, {}))) continue;
    settle(state, def, entry, 'miss', pkg || findTarget(state, def, {}), outputs, true);
    return;
  }
}

// 专项基坑险情已经结算时，跳过同一工程包当天的普通塌方判定。
export function hasDrainageConsequence(state, pkg) {
  const entry = getConsequence(state, 'mangzhong');
  // 普通塌方检查在专项结算之后；只排除当天已由专项处理的同一个坑。
  return entry?.day === state.day && entry.pkg === pkg && ['ok', 'miss'].includes(entry.outcome);
}

export function accidentMultiplier(state, assignments = {}) {
  let mult = 1;
  for (const [term, entry] of Object.entries(state.termConsequences || {})) {
    if (entry.correct || entry.outcome || state.day > entry.until) continue;
    const def = DEFS[term];
    if (!['lightning', 'heat'].includes(def.kind)) continue;
    if (!workingInWeather(state, def, assignments)) continue;
    mult *= hasRescue(state, entry, def) ? RULES[def.kind].rescueAccMult : RULES[def.kind].accidentMult;
  }
  return mult;
}

// 纪念册使用规则实际写入的事实，不从答题结果推断已兑现的后果。
export function termChronicleFacts(state) {
  return Object.entries(state.termConsequences || {}).flatMap(([term, entry]) => {
    const text = DEFS[term]?.fact[entry.outcome];
    const fact = text && state.facts.find((row) => row.day === entry.day && row.text === text);
    return fact ? [{ ...fact, term }] : [];
  }).sort((a, b) => a.day - b.day);
}

// 供测试和 UI 读取；不直接暴露可改写的规则定义。
export function consequenceSnapshot(state) {
  return JSON.parse(JSON.stringify(syncConsequences(state)));
}
