// src/game/sim.js — 每日推进 stepDay（02-TECH §4 的 14 步）
// 纯函数约束：不碰 DOM、Three.js、Math.random、Date.now
import { restoreRng } from './state.js';
import { weatherFor, forecast, typhoonWarn } from './weather.js';
import { PACKAGES, PHASES, ACCEPT_WAIT } from './data/packages.js';
import { phaseWu } from './effects.js';
import { WEATHER } from './data/climate.js';
import { WORK_SCALE, MORALE_BASE, MORALE_RANGE, SHIFT_MULT, EXCELLENT_MULT, DISPATCH_IDLE, DISPATCH_IDLE_CRANE, POUR_RAIN_QUALITY, MORALE_PULL, MORALE_ANCHOR, SAFETY_PULL, QUALITY_BASE, QUALITY_NOISE, ACC_BASE, ACC_CREW_DIV, ACC_SAFETY_DIV, ACC_SAFETY_MID, SEVERE_RATE, MAJOR_RATE, MAJOR_UNSAFE_RATE, MAJOR_UNSAFE_BELOW, MAJOR_SAFE_MIN, FAIL_MAJOR, ZHOU_BONUS, ZHOU_PENALTY, ACC_LIGHT, ACC_SEVERE, ACC_MAJOR, PRICE, KEY_DAYS, HARD_CAP } from './data/config.js';
import { allocate, canWork, craneCoeff, phaseTrades } from './alloc.js';
import { dailyCost, applyDailyCost, materialCost, progressPayment, checkCashFail } from './economy.js';
import { checkM1, checkM2, checkM3, checkM4, applyLateTrust } from './milestones.js';
import { npcLine, changeAffinity } from './npc.js';
import { POLICIES } from './data/policies.js';
import { EVENTS } from './data/events.js';

// 事件系统（T09）和导演（T11 替换桩函数）
import { check as eventsCheckImpl, fireAccidentEvent, enqueue as enqueueEvent } from './events.js';
import { acceptanceTick } from './acceptance.js';
import { needsConcrete, useConcrete, arriveConcrete, restockConcrete, startConcreteDay } from './concrete.js';
import { materialsCutOff, financeState } from './finance.js';

// 要材料的施工阶段：供应商停供时这些阶段干不动
const MATERIAL_PHASES = new Set(['FD', 'ST', 'TR', 'FA']);
import { ACCEPTANCE_TEXT } from './data/acceptance-text.js';
import { directorTick } from './director.js';
import { passiveTermLine, termSiteReady } from './term-cards.js';
import { TERM_CONSEQUENCE_RULES } from './data/term-consequences.js';
import { coldPour, coldHandoffWait, noteLandscapeProgress, termConsequenceTick, accidentMultiplier as termAccidentMultiplier, noteTermAccident, hasDrainageConsequence } from './term-consequences.js';
function eventsCheck(state) { eventsCheckImpl(state); return []; }

// 汇总当日修正：政策、角色加成、应急措施、mods
function gatherMods(state) {
  const mods = {
    moraleDrift: 0, safetyTarget: 70, qualityDelta: 0,
    accMult: 1, matMult: 1, heatBreak: false,
    prodMult: { earth: 1, structure: 1, finish: 1, crane: 1 }, prodPkgMult: {},
  };
  if (state.policyRestore?.length) {
    const pending = [];
    for (const restore of state.policyRestore) {
      // 到期才处理；玩家在限期里手动改过这项政策就不恢复（见 effects.js 的 setTo）。
      // 旧存档没有 setTo，按原行为无条件恢复。
      if (restore.at > state.day) { pending.push(restore); continue; }
      if (restore.setTo === undefined || state.policies[restore.key] === restore.setTo) state.policies[restore.key] = restore.value;
    }
    state.policyRestore = pending;
  }

  const shift = state.policies.shift;
  let shiftSafety = 0;
  if (shift === 'overtime') { mods.moraleDrift -= 0.12; shiftSafety -= 8; mods.qualityDelta -= 3; }
  else if (shift === 'night') { mods.moraleDrift -= 0.2; shiftSafety -= 12; mods.qualityDelta -= 5; mods.accMult *= 1.2; }
  const safetyTargets = { basic: 50, standard: 70, high: 88 };
  mods.safetyTarget = (safetyTargets[state.policies.safety] || 70) + shiftSafety;
  if (state.policies.quality === 'excellent') mods.qualityDelta += 10;
  if (state.weather.today.type !== 'typhoon' && state.policies.rain === 'continue' && WEATHER[state.weather.today.type]?.env.rain > 0) {
    mods.qualityDelta -= 10; mods.safetyTarget -= 15;
  }
  if (state.policies.meals === 'extra') mods.moraleDrift += 0.06;
  if (state.policies.wages === 'delay') mods.moraleDrift -= 0.6;

  if (state.npcs.zhou.aff >= 60) mods.accMult *= ZHOU_BONUS;
  else if (state.npcs.zhou.aff <= -30) mods.accMult *= ZHOU_PENALTY;
  if (state.npcs.fang.aff >= 60) mods.moraleDrift += 0.05;
  else if (state.npcs.fang.aff <= -30) mods.moraleDrift -= 0.05;
  if (state.npcs.zhou.aff >= 60) mods.safetyTarget += 5;
  else if (state.npcs.zhou.aff <= -30) mods.safetyTarget -= 5;

  const weatherType = state.weather.today.type;
  mods.heatBreak = state.emergency.heatUntil >= state.day;
  if (weatherType === 'heat') {
    if (mods.heatBreak) mods.moraleDrift += 3;
    else {
      mods.moraleDrift -= 0.1;
      mods.safetyTarget -= 8;
    }
  }
  if (weatherType !== 'humid') state.emergency.dehumid = false;
  if (weatherType !== 'cold') state.emergency.winterCure = false;

  if (state.emergency.typhoonPrepFor === state.day && state.flags._typhoonPrepStopDay !== state.day) {
    for (const pkg of Object.values(state.packages)) pkg.pausedUntil = Math.max(pkg.pausedUntil, state.day + 1);
    state.flags._typhoonPrepStopDay = state.day;
  }

  const applyMod = (m) => {
    if (m.kind === 'prod') {
      if (m.trade === 'all') {
        for (const trade of Object.keys(mods.prodMult)) mods.prodMult[trade] *= m.mult;
      } else if (mods.prodMult[m.trade] !== undefined) {
        mods.prodMult[m.trade] *= m.mult;
      }
    } else if (m.kind === 'prodPkg') {
      mods.prodPkgMult[m.pkg] = (mods.prodPkgMult[m.pkg] || 1) * m.mult;
    } else if (m.kind === 'mat') mods.matMult *= m.mult;
    else if (m.kind === 'acc') mods.accMult *= m.mult;
  };
  state.mods = state.mods.filter((m) => m.until >= state.day);
  for (const m of state.mods) applyMod(m);
  for (const [key, kind] of [['prodModifiers', 'prod'], ['prodPkgModifiers', 'prodPkg'], ['matModifiers', 'mat'], ['accModifiers', 'acc']]) {
    state[key] = (state[key] || []).filter((m) => m.until >= state.day);
    for (const m of state[key]) applyMod({ ...m, kind });
  }
  return mods;
}

// 生产：按 03 §4 计算进度
function produce(state, assignments, mods, rng) {
  const outputs = [];
  const shift = state.policies.shift;
  const weather = WEATHER[state.weather.today.type] || WEATHER.sunny;

  for (const [pkgId, assign] of Object.entries(assignments)) {
    const pkg = state.packages[pkgId];
    const def = PACKAGES[pkgId];
    const phase = def.phases[pkg.phaseIdx];
    const phaseDef = PHASES[phase];
    if (!phaseDef) continue;
    const trades = phaseTrades(phase);
    const crews = trades.reduce((sum, trade) => sum + (assign[trade] || 0), 0);
    if (crews === 0) continue;
    // 工地调度（T24）：玩家指派的队伍满效率，自己找活的只有 DISPATCH_IDLE。
    // 分配器没给明细时（老存档、测试里的手写分配）视为全部由玩家指派，效率不变。
    const directed = assign.directed ?? crews;
    const idle = assign.idle ?? 0;

    // 基础进度 = 队伍数 × 1.0
    let prod = (directed + idle * DISPATCH_IDLE) / WORK_SCALE;
    // 天气系数
    const group = phaseDef.id === 'FA' ? 'FINISH' : (phaseDef.id === 'FD' || phaseDef.id === 'ST' || phaseDef.id === 'TR') ? 'STRUCT' : 'EARTH';
    let w = weather.W[group] ?? 1;
    if (state.weather.today.type === 'heat' && mods.heatBreak) w = weather.heatCoeff;
    if (state.weather.today.type !== 'typhoon' && state.policies.rain === 'continue' && weather.env.rain > 0) w = Math.min(0.9, w + 0.25);
    prod *= w;
    // 士气系数
    prod *= MORALE_BASE + MORALE_RANGE * state.metrics.morale / 100;
    // 作息和工种事件修正按混编队伍人数加权；非 OUT 阶段与原公式一致。
    let tradeMult = 0;
    for (const trade of trades) {
      let mult = mods.prodMult[trade] || 1;
      if (shift === 'overtime') mult *= SHIFT_MULT.overtime;
      else if (shift === 'night') mult *= SHIFT_MULT.night[trade] || 1.35;
      tradeMult += (assign[trade] || 0) * mult;
    }
    prod *= tradeMult / crews;
    // 质量政策
    if (state.policies.quality === 'excellent') prod *= EXCELLENT_MULT;
    // 塔吊系数（ST 阶段）；玩家指派的塔吊满效率，自己调来的只有 DISPATCH_IDLE_CRANE
    if (phaseDef.crane) {
      const cranes = assign.cranes || 0;
      const cranesDirected = assign.cranesDirected ?? cranes;
      const cranesIdle = assign.cranesIdle ?? 0;
      const mix = cranes > 0 ? (cranesDirected + cranesIdle * DISPATCH_IDLE_CRANE) / cranes : 1;
      prod *= craneCoeff(state, pkgId, cranes) * mix;
      prod *= mods.prodMult.crane;
    }
    // 工程包事件修正
    prod *= mods.prodPkgMult[pkgId] || 1;
    if (phase === 'FA' && state.weather.today.type === 'humid' && state.emergency.dehumid) prod *= 0.7;

    // 累计进度。供应商停供期间（资金低于停供线）没有材料：要材料的阶段干不动，工地建不下去（finance.js）。
    // 场平、开挖和室外收尾是土方和机械的活，不受影响。
    // 主体和网架要混凝土：没库存就停工，库存只够一部分就干到用完为止。
    const wu = phaseWu(state, pkgId, phase);
    const before = pkg.prog;
    const cutOff = MATERIAL_PHASES.has(phase) && materialsCutOff(state);
    let gain = cutOff ? 0 : Math.min(wu - before, prod);
    let short = false;
    if (needsConcrete(phase)) {
      const used = useConcrete(state, Math.max(0, gain));
      if (used < gain - 1e-9) short = true;
      gain = used;
    }
    pkg.prog = before + Math.max(0, gain);
    const actualProd = Math.max(0, pkg.prog - before);
    if (short) outputs.push({ type: 'concreteShort', pkg: pkgId, phase });
    if (cutOff) outputs.push({ type: 'materialCutOff', pkg: pkgId, phase });
    // 大雨及以上实际浇筑了主体或网架：界面据此提醒一次
    if (actualProd > 0 && needsConcrete(phase) && weather.env.rain >= 1) outputs.push({ type: 'rainPour', pkg: pkgId, wu: actualProd });
    if (actualProd > 0 && !pkg.startDay) pkg.startDay = state.day;
    pkg.wuDone += actualProd;
    state.stats.wuDone += actualProd;
    state.flags._unpaidValue = (state.flags._unpaidValue || 0) + actualProd * (PRICE[phase] || 0);

    // 材料费
    const matCost = materialCost(phase, actualProd, mods.matMult);
    state.cash -= matCost;
    state.spent.material += matCost;

    // 质量累计
    let q = QUALITY_BASE + mods.qualityDelta;
    if (state.npcs.li.aff >= 60) q += 3;
    if (phase === 'FA' && state.npcs.huang.aff >= 60) q += 3;
    if (phase === 'FA' && state.flags.apprentice) q += 4;
    if (state.flags.bribe_taken && ['P02', 'P03', 'P04', 'P05', 'P06', 'P07'].includes(pkgId) && phase === 'ST') q -= 6;
    if (phase === 'FA' && state.weather.today.type === 'humid' && !state.emergency.dehumid) q -= 10;
    // 大雨及以上浇筑主体或网架：当天计入的质量扣分（T24 混凝土）
    if (needsConcrete(phase) && weather.env.rain >= 1) q += POUR_RAIN_QUALITY;
    if (phase === 'ST' && state.weather.today.type === 'cold') {
      const protectedPour = actualProd > 0 && coldPour(state, pkgId, outputs);
      if (!protectedPour && !state.emergency.winterCure) q -= 4;
    }
    if (pkgId === TERM_CONSEQUENCE_RULES.planting.package && actualProd > 0) noteLandscapeProgress(state);
    q += rng.gauss(0, QUALITY_NOISE);
    pkg.qSum += q * actualProd;

    // 阶段完成
    if (pkg.prog >= wu && pkg.phaseIdx < def.phases.length - 1) {
      pkg.phaseIdx++;
      pkg.prog = 0;
      // ST/TR 完成后进入 15 天等待
      const newPhase = def.phases[pkg.phaseIdx];
      if (newPhase === 'FA' && (phase === 'ST' || phase === 'TR')) {
        pkg.wait = ACCEPT_WAIT + coldHandoffWait(state, pkgId);
      }
      if (phase === 'EX') pkg.excavatedDay = state.day;
      outputs.push({ type: 'phaseDone', pkg: pkgId, phase });
    } else if (pkg.prog >= wu && pkg.phaseIdx === def.phases.length - 1) {
      // 包完工
      pkg.doneDay = state.day;
      outputs.push({ type: 'pkgDone', pkg: pkgId });
      state.facts.push({ day: state.day, text: `${def.name}完工`, weight: 2 });
      if (pkgId === 'P16' && state.flags.well && !state.flags._wellFollowup) {
        const text = EVENTS.E03.followup[`well=${state.flags.well}`];
        if (text) {
          state.npcLines ||= [];
          state.npcLines.push({ speaker: state.flags.well === 'buried' ? 'huang' : 'system', text });
        }
        state.flags._wellFollowup = true;
      }
    }
  }
  return outputs;
}

function applyAccident(state, level, pkgId = null) {
  const effect = level === 'light' ? ACC_LIGHT : level === 'severe' ? ACC_SEVERE : ACC_MAJOR;
  state.cash += effect.cash;
  if (effect.cash < 0) state.spent.event -= effect.cash;
  state.metrics.morale = Math.max(0, Math.min(100, state.metrics.morale + effect.morale));
  if (effect.safety) state.metrics.safety = Math.max(0, Math.min(100, state.metrics.safety + effect.safety));
  if (effect.trust) state.metrics.trust = Math.max(0, Math.min(100, state.metrics.trust + effect.trust));
  state.accidents[level]++;
  state.accidents.log.push({ day: state.day, level });
  if (level === 'severe' && pkgId && state.packages[pkgId]) {
    const pkg = state.packages[pkgId];
    pkg.pausedUntil = Math.max(pkg.pausedUntil, state.day + effect.stopDays);
  } else if (level === 'major') {
    state.flags.major_accident = true;
    for (const pkg of Object.values(state.packages)) pkg.pausedUntil = Math.max(pkg.pausedUntil, state.day + effect.stopDays);
  }
  if (state.policies.shift === 'night') state.stats.nightAccidentFree = false;
  if (level === 'severe') fireAccidentEvent(state, 'severe', pkgId);
  else if (level === 'major') fireAccidentEvent(state, 'major', pkgId);
  return effect;
}

// 天气灾害：台风登陆只结算一次；抽排有效的基坑不做塌方判定。
function weatherHazards(state, rng, assignments) {
  const outputs = [];
  const typhoonKey = state.day === KEY_DAYS.typhoon1 ? 'typhoon1' : state.day === KEY_DAYS.typhoon2 ? 'typhoon2' : null;
  if (typhoonKey && !state.flags[`_${typhoonKey}Settled`]) {
    state.flags[`_${typhoonKey}Settled`] = true;
    if (!state.flags[typhoonKey] && state.emergency.typhoonPrepFor != null) state.flags[typhoonKey] = 'full';
    const level = state.flags[typhoonKey] || 'none';
    const factor = level === 'full' ? 0 : level === 'partial' ? 0.5 : 1;
    const def = WEATHER.typhoon;
    const loss = factor > 0 ? rng.int(def.loss[0], def.loss[1]) * factor : 0;
    state.cash -= loss;
    state.spent.event += loss;
    state.stats.typhoonDamage += loss;
    state.metrics.morale = Math.max(0, Math.min(100, state.metrics.morale + def.morale * factor));
    state.facts.push({ day: state.day, text: typhoonKey === 'typhoon1' ? '台风"杜苏芮"' : '台风"格美"', weight: 3 });
    outputs.push({ type: 'typhoon', id: typhoonKey, level, loss });
    if (typhoonKey === 'typhoon1' && level === 'full') {
      outputs.push({ type: 'notice', text: '杜苏芮过境。工地无人员受伤，2 台临时围挡倒伏，已修复。' });
    }
    const severe = factor > 0 && rng.chance(def.severeP * factor);
    if (severe) {
      const pkgId = Object.keys(assignments).find((id) => ['earth', 'structure', 'finish'].some((trade) => (assignments[id][trade] || 0) > 0));
      const effect = applyAccident(state, 'severe', pkgId);
      outputs.push({ type: 'accident', level: 'severe', effect, cause: 'typhoon' });
    }
    (state.stats.typhoonReports ||= {})[typhoonKey] = { day: state.day, level, loss, severe };
    state.emergency.typhoonPrepFor = null;
  }

  const weather = WEATHER[state.weather.today.type];
  const activeEX = Object.entries(state.packages).filter(([id, p]) => !p.doneDay && PACKAGES[id].phases[p.phaseIdx] === 'EX' && canWork(state, id) && !hasDrainageConsequence(state, id));
  if (weather?.collapse && activeEX.length && state.emergency.pumpUntil < state.day && rng.chance(weather.collapse)) {
    const [pkgId] = rng.pick(activeEX);
    const pkg = state.packages[pkgId];
    const actual = Math.min(pkg.prog, 5);
    const averageQ = pkg.wuDone > 0 ? pkg.qSum / pkg.wuDone : 0;
    pkg.prog -= actual;
    pkg.wuDone = Math.max(0, pkg.wuDone - actual);
    pkg.qSum = Math.max(0, pkg.qSum - averageQ * actual);
    state.stats.wuDone = Math.max(0, state.stats.wuDone - actual);
    state.flags._unpaidValue = (state.flags._unpaidValue || 0) - actual * PRICE.EX;
    const effect = applyAccident(state, 'light', pkgId);
    outputs.push({ type: 'collapse', pkg: pkgId, effect });
  }
  return outputs;
}

// 事故判定（03 §7）
function accidentCheck(state, assignments, mods, rng) {
  const outputs = [];
  const totalCrews = Object.values(state.crews).reduce((a, c) => a + (c.n || 0), 0);
  if (totalCrews === 0) return outputs;
  let p = ACC_BASE * (totalCrews / ACC_CREW_DIV) * (1 + Math.max(0, ACC_SAFETY_MID - state.metrics.safety) / ACC_SAFETY_DIV);
  p *= mods.accMult * termAccidentMultiplier(state, assignments);
  if (!rng.chance(p)) return outputs;

  // 判定严重度：安全长期低位时重大事故概率由 3% 升到 8%（03 §7）
  const roll = rng.next();
  const majorRate = state.metrics.safety < MAJOR_UNSAFE_BELOW ? MAJOR_UNSAFE_RATE : MAJOR_RATE;
  let level = 'light';
  if (roll < majorRate && state.metrics.safety < MAJOR_SAFE_MIN) level = 'major';
  else if (roll < majorRate + SEVERE_RATE) level = 'severe';

  const pkgId = Object.keys(assignments).find((id) => ['earth', 'structure', 'finish'].some((trade) => (assignments[id][trade] || 0) > 0));
  const effect = applyAccident(state, level, pkgId);
  noteTermAccident(state, pkgId, outputs);
  outputs.push({ type: 'accident', level, effect });
  return outputs;
}

// 更新士气和安全
function updateMetrics(state, mods) {
  state.metrics.morale += (MORALE_ANCHOR - state.metrics.morale) * MORALE_PULL + mods.moraleDrift;
  state.metrics.morale = Math.max(0, Math.min(100, state.metrics.morale));
  state.metrics.safety += (mods.safetyTarget - state.metrics.safety) * SAFETY_PULL;
  state.metrics.safety = Math.max(0, Math.min(100, state.metrics.safety));
  // 展示质量 = 加权平均 + qualityAdj
  let qSum = 0, wuSum = 0;
  for (const pkg of Object.values(state.packages)) {
    qSum += pkg.qSum;
    wuSum += pkg.wuDone;
  }
  state.metrics.quality = wuSum > 0 ? Math.max(0, Math.min(100, qSum / wuSum + state.metrics.qualityAdj)) : 80;
  state.acc.moraleSum += state.metrics.morale;
  state.acc.days++;
}

// 队伍和塔吊到达
function arrivals(state) {
  for (const crew of Object.values(state.crews)) {
    const arrived = crew.incoming.filter((i) => i.arrive <= state.day);
    for (const a of arrived) crew.n += a.n;
    crew.incoming = crew.incoming.filter((i) => i.arrive > state.day);
  }
  const craneArrived = state.cranes.incoming.filter((i) => i.arrive <= state.day);
  for (const a of craneArrived) state.cranes.n += a.n;
  state.cranes.incoming = state.cranes.incoming.filter((i) => i.arrive > state.day);
  // 峰值统计
  const totalCrews = Object.values(state.crews).reduce((a, c) => a + (c.n || 0), 0);
  if (totalCrews > state.stats.crewPeak) state.stats.crewPeak = totalCrews;
  if (state.cranes.n > state.stats.cranePeak) state.stats.cranePeak = state.cranes.n;
}

// 等待期递减
function tickWaits(state) {
  for (const pkg of Object.values(state.packages)) {
    if (pkg.wait > 0) pkg.wait--;
  }
}

// 主入口：每日推进
export function stepDay(state) {
  const rng = restoreRng(state);
  const outputs = [];

  // 1. 天气
  state.weatherOverride = (state.weatherOverride || []).filter((w) => w.until >= state.day);
  state.weather.today = weatherFor(state.seed, state.day, state.weatherOverride);
  state.weather.forecast = forecast(state.seed, state.day, 3, state.weatherOverride);
  if (WEATHER[state.weather.today.type]?.env.rain > 0) state.stats.rainDays++;
  const warn = typhoonWarn(state.seed, state.day, state.weatherOverride);
  if (warn) outputs.push(warn);

  // 2. 队伍和塔吊到达；混凝土订单到期进场，并清零昨天的用量
  arrivals(state);
  startConcreteDay(state);
  const concreteArrived = arriveConcrete(state);
  if (concreteArrived > 0) outputs.push({ type: 'concreteArrived', amount: concreteArrived });

  // 3. 剧本事件（T09 实现）
  outputs.push(...eventsCheck(state));
  rng.state = state.rng;
  // 非互动节气：播报物候；工地提示只在工地上有对应的活、且这个节气还没人说过时才说一句。不暂停、不改数值（10-JIEQI §3）
  const termLine = passiveTermLine(state.day);
  if (termLine) {
    outputs.push({ type: 'term', name: termLine.name, no: termLine.no, hou: termLine.hou });
    if (termSiteReady(state, termLine.term)) {
      state.terms ||= {};
      (state.terms.tips ||= {})[termLine.term] = state.day;
      outputs.push({ type: 'termTip', term: termLine.term, speaker: termLine.speaker, text: termLine.text });
    }
  }

  // 4. 汇总修正
  const mods = gatherMods(state);

  // 5. 分配
  const assignments = allocate(state);
  if (state.flags.rollingDispatch && !state.flags.fixedBriefOrder && state.policies.shift === 'night' &&
      Object.values(assignments).filter(a => a.idle + a.directed > 0).length >= 3) {
    const penalty = state.npcs.li.aff >= 60 ? 1 : 3;
    mods.qualityDelta -= penalty;
    if (!state.flags.nightReview) {
      state.flags.nightReview = true;
      state.npcLines.push({ speaker:'li', text:'经理，三处以上一起上夜班，当班质量会吃亏。把次要的工序挪到白天吧。' });
    }
  }

  // 6. 按当天实际派工统一备料，手动和托管共用，供应商停供时不下单。
  if (!materialsCutOff(state) && Object.entries(assignments).some(([id, crew]) =>
    crew.structure > 0 && needsConcrete(PACKAGES[id].phases[state.packages[id].phaseIdx]))) {
    restockConcrete(state);
  }
  outputs.push(...produce(state, assignments, mods, rng));

  // 7. 天气灾害与事故；节气后果以实际生产的工作面为准
  const termOutputs = termConsequenceTick(state, rng, assignments);
  outputs.push(...weatherHazards(state, rng, assignments));
  outputs.push(...accidentCheck(state, assignments, mods, rng));
  outputs.push(...termOutputs.filter((output) => output.outcome !== 'risk'
    || !outputs.some((item) => item.type === 'termConsequence' && item.outcome === 'miss' && item.term === output.term && item !== output)));

  // 8. 成本
  const costs = dailyCost(state);
  applyDailyCost(state, costs);
  // 资金状态变了（变得更紧，或者缓过来）时输出一次，界面据此提醒玩家；同一种状态只提醒一次。
  // 记录只存在资金不正常时（flags._financeState）：资金正常就不写这个字段，正常对局的存档和原来逐字一致。
  const finance = financeState(state.cash);
  const financeWas = state.flags._financeState || 'ok';
  if (finance !== financeWas) {
    if (finance === 'ok') delete state.flags._financeState;
    else state.flags._financeState = finance;
    outputs.push({ type: 'finance', from: financeWas, to: finance });
  }

  // 9. 士气和安全
  updateMetrics(state, mods);

  // 10. 进度款（每 30 天）
  if (state.day % 30 === 0) {
    if (state.policies.meals === 'extra') changeAffinity(state, 'fang', POLICIES.meals.options.extra.fangAffPer30d || 0);
    const unpaid = state.flags._unpaidValue || 0;
    const amount = unpaid > 0 ? progressPayment(state, unpaid) : 0;
    if (unpaid > 0) state.flags._unpaidValue = 0;
    outputs.push({ type: 'payment', amount });
  }

  // 11. 竣工验收复核（卡在门槛上时每 20 天一次），然后是里程碑
  const recheck = acceptanceTick(state);
  if (recheck) {
    const key = recheck.passed ? 'passed' : recheck.reasons.length > 1 ? 'both' : recheck.reasons[0];
    state.npcLines ||= [];
    state.npcLines.push({ speaker: recheck.passed ? 'li' : recheck.reasons[0] === 'quality' ? 'li' : 'zheng', text: ACCEPTANCE_TEXT.recheck[key] });
    outputs.push({ type: 'acceptance', ...recheck });
  }
  if (state.flags._acceptanceNeedsDecision) {
    state.flags._acceptanceNeedsDecision = false;
    enqueueEvent(state, 'E26R');
  }
  for (const check of [checkM1, checkM2, checkM3, checkM4]) {
    const m = check(state);
    if (m) {
      state.cash += m.reward || 0;
      state.otherIncome = (state.otherIncome || 0) + (m.reward || 0);
      state.metrics.trust = Math.max(0, Math.min(100, state.metrics.trust + (m.trust || 0)));
      if (m.morale) state.metrics.morale = Math.max(0, Math.min(100, state.metrics.morale + m.morale));
      outputs.push({ type: 'milestone', ...m });
    }
  }
  applyLateTrust(state);

  // 导演和闲话各自从持久游标继续，日末不能再被日初的局部游标覆盖。
  state.rng = rng.state;
  // 12. 导演（T11 实现）与工友闲话
  const dirOutput = directorTick(state);
  if (dirOutput) outputs.push(dirOutput);
  const chatter = npcLine(state);
  if (chatter) {
    if (!state.npcLines) state.npcLines = [];
    state.npcLines.push(chatter);
    outputs.push({ type: 'npcLine', ...chatter });
  }

  // 13. 等待期递减、统计
  tickWaits(state);
  if (state.policies.shift === 'night') state.stats.nightDays++;

  // 14. 失败判定
  if (checkCashFail(state)) {
    state.phase = 'failed';
    outputs.push({ type: 'failed', cause: 'cash' });
  }
  if (state.accidents.major >= FAIL_MAJOR) {
    state.phase = 'failed';
    outputs.push({ type: 'failed', cause: 'accidents' });
  }
  if (state.day >= HARD_CAP && !state.milestones.M4.done) {
    // 超期时如果验收正卡在门槛上，原因记为验收未通过，和单纯没干完区分开
    state.phase = 'failed';
    outputs.push({ type: 'failed', cause: state.flags.E26_hold ? 'acceptance' : 'overday' });
  }

  // state.day 是下一天；失败则保留实际失败日供统计与结局使用。
  if (state.phase !== 'failed') state.day++;
  return outputs;
}
