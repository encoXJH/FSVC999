// src/game/sim.js — 每日推进 stepDay（02-TECH §4 的 14 步）
// 纯函数约束：不碰 DOM、Three.js、Math.random、Date.now
import { restoreRng, monthOf } from './state.js';
import { weatherFor, forecast, typhoonWarn } from './weather.js';
import { PACKAGES, PHASES, ACCEPT_WAIT } from './data/packages.js';
import { TRADES } from './data/trades.js';
import { WEATHER } from './data/climate.js';
import { MORALE_BASE, MORALE_RANGE, SHIFT_MULT, EXCELLENT_MULT, MORALE_PULL, MORALE_ANCHOR, SAFETY_PULL, QUALITY_BASE, QUALITY_NOISE, ACC_BASE, ACC_CREW_DIV, ACC_SAFETY_DIV, ACC_SAFETY_MID, SEVERE_RATE, MAJOR_RATE, MAJOR_SAFE_MIN, ZHOU_BONUS, ZHOU_PENALTY, ACC_LIGHT, ACC_SEVERE, ACC_MAJOR } from './data/config.js';
import { allocate, craneCoeff } from './alloc.js';
import { dailyCost, applyDailyCost, materialCost, progressPayment, checkCashFail } from './economy.js';
import { checkM1, checkM2, checkM3, checkM4, applyLateTrust } from './milestones.js';
import { npcLine } from './npc.js';

// 事件系统（T09）和导演（T11 替换桩函数）
import { check as eventsCheckImpl, fireAccidentEvent } from './events.js';
import { directorTick } from './director.js';
function eventsCheck(state) { eventsCheckImpl(state); return []; }

// 汇总当日修正：政策、角色加成、应急措施、mods
function gatherMods(state) {
  const mods = {
    moraleDrift: 0, safetyTarget: 70, qualityDelta: 0,
    accMult: 1, prodMult: { earth: 1, structure: 1, finish: 1, crane: 1 },
  };
  // 政策
  const shift = state.policies.shift;
  if (shift === 'overtime') { mods.moraleDrift -= 0.12; mods.safetyTarget -= 8; mods.qualityDelta -= 3; }
  else if (shift === 'night') { mods.moraleDrift -= 0.2; mods.safetyTarget -= 12; mods.qualityDelta -= 5; mods.accMult *= 1.2; }
  const safetyTargets = { basic: 50, standard: 70, high: 88 };
  mods.safetyTarget = safetyTargets[state.policies.safety] || 70;
  if (state.policies.quality === 'excellent') mods.qualityDelta += 10;
  if (state.policies.rain === 'continue' && WEATHER[state.weather.today.type]?.env.rain > 0) {
    mods.qualityDelta -= 10; mods.safetyTarget -= 15;
  }
  if (state.policies.meals === 'extra') mods.moraleDrift += 0.06;
  if (state.policies.wages === 'delay') mods.moraleDrift -= 0.6;
  // 角色加成
  if (state.npcs.zhou.aff >= 60) mods.accMult *= ZHOU_BONUS;
  else if (state.npcs.zhou.aff <= -30) mods.accMult *= ZHOU_PENALTY;
  if (state.npcs.fang.aff >= 60) mods.moraleDrift += 0.05;
  else if (state.npcs.fang.aff <= -30) mods.moraleDrift -= 0.05;
  if (state.npcs.zhou.aff >= 60) mods.safetyTarget += 5;
  else if (state.npcs.zhou.aff <= -30) mods.safetyTarget -= 5;
  // 应急措施
  if (state.emergency.heatUntil >= state.day && state.weather.today.type === 'heat') {
    mods.moraleDrift += 3;
  }
  // mods（清除过期）
  state.mods = state.mods.filter((m) => m.until >= state.day);
  for (const m of state.mods) {
    if (m.kind === 'prod') mods.prodMult[m.trade] = (mods.prodMult[m.trade] || 1) * m.mult;
    else if (m.kind === 'acc') mods.accMult *= m.mult;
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
    const trade = phaseDef.trade;
    const crews = assign[trade] || 0;
    if (crews === 0) continue;

    // 基础进度 = 队伍数 × 1.0
    let prod = crews * 1.0;
    // 天气系数
    const group = phaseDef.id === 'FA' ? 'FINISH' : (phaseDef.id === 'FD' || phaseDef.id === 'ST' || phaseDef.id === 'TR') ? 'STRUCT' : 'EARTH';
    let w = weather.W[group] ?? 1;
    if (state.policies.rain === 'continue' && weather.env.rain > 0) w = Math.min(0.9, w + 0.25);
    prod *= w;
    // 士气系数
    prod *= MORALE_BASE + MORALE_RANGE * state.metrics.morale / 100;
    // 作息系数
    if (shift === 'overtime') prod *= 1.2;
    else if (shift === 'night') prod *= (SHIFT_MULT.night[trade] || 1.35);
    // 质量政策
    if (state.policies.quality === 'excellent') prod *= EXCELLENT_MULT;
    // 塔吊系数（ST 阶段）
    if (phaseDef.crane) {
      prod *= craneCoeff(state, pkgId, assign.cranes || 0);
    }
    // 事件修正
    prod *= mods.prodMult[trade] || 1;

    // 累计进度
    const wu = def.wu[phase] || 0;
    const before = pkg.prog;
    pkg.prog = Math.min(wu, pkg.prog + prod);
    const actualProd = pkg.prog - before;
    if (actualProd > 0 && !pkg.startDay) pkg.startDay = state.day;
    pkg.wuDone += actualProd;
    state.stats.wuDone += actualProd;

    // 材料费
    const matCost = materialCost(phase, actualProd);
    state.cash -= matCost;
    state.spent.material += matCost;

    // 质量累计
    let q = QUALITY_BASE + mods.qualityDelta;
    if (state.npcs.li.aff >= 60) q += 3;
    if (phase === 'FA' && state.npcs.huang.aff >= 60) q += 3;
    if (phase === 'FA' && state.flags.apprentice) q += 4;
    if (state.flags.bribe_taken && ['P02', 'P03', 'P04', 'P05', 'P06', 'P07'].includes(pkgId) && phase === 'ST') q -= 6;
    q += rng.gauss(0, QUALITY_NOISE);
    pkg.qSum += q * actualProd;

    // 阶段完成
    if (pkg.prog >= wu && pkg.phaseIdx < def.phases.length - 1) {
      pkg.phaseIdx++;
      pkg.prog = 0;
      // ST/TR 完成后进入 15 天等待
      const newPhase = def.phases[pkg.phaseIdx];
      if (newPhase === 'FA' && (phase === 'ST' || phase === 'TR')) {
        pkg.wait = ACCEPT_WAIT;
      }
      outputs.push({ type: 'phaseDone', pkg: pkgId, phase });
    } else if (pkg.prog >= wu && pkg.phaseIdx === def.phases.length - 1) {
      // 包完工
      pkg.doneDay = state.day;
      outputs.push({ type: 'pkgDone', pkg: pkgId });
      state.facts.push({ day: state.day, text: `${def.name}完工`, weight: 2 });
    }
  }
  return outputs;
}

// 事故判定（03 §7）
function accidentCheck(state, assignments, mods, rng) {
  const outputs = [];
  const totalCrews = Object.values(state.crews).reduce((a, c) => a + (c.n || 0), 0);
  if (totalCrews === 0) return outputs;
  let p = ACC_BASE * (totalCrews / ACC_CREW_DIV) * (1 + Math.max(0, ACC_SAFETY_MID - state.metrics.safety) / ACC_SAFETY_DIV);
  p *= mods.accMult;
  if (!rng.chance(p)) return outputs;

  // 判定严重度
  const roll = rng.next();
  let level = 'light';
  if (roll < MAJOR_RATE && state.metrics.safety < MAJOR_SAFE_MIN) level = 'major';
  else if (roll < MAJOR_RATE + SEVERE_RATE) level = 'severe';

  const effect = level === 'light' ? ACC_LIGHT : level === 'severe' ? ACC_SEVERE : ACC_MAJOR;
  state.cash += effect.cash;
  state.metrics.morale = Math.max(0, Math.min(100, state.metrics.morale + effect.morale));
  if (effect.safety) state.metrics.safety = Math.max(0, Math.min(100, state.metrics.safety + effect.safety));
  if (effect.trust) state.metrics.trust = Math.max(0, Math.min(100, state.metrics.trust + effect.trust));
  state.accidents[level]++;
  state.accidents.log.push({ day: state.day, level });
  if (level === 'major') state.flags.major_accident = true;
  if (level !== 'light') state.stats.nightAccidentFree = false;
  // 事故触发事件（E14 重伤、E14M 重大）
  if (level === 'severe') fireAccidentEvent(state, 'severe');
  else if (level === 'major') fireAccidentEvent(state, 'major');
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
  state.weather.today = weatherFor(state.seed, state.day);
  state.weather.forecast = forecast(state.seed, state.day, 3);
  if (WEATHER[state.weather.today.type]?.env.rain > 0) state.stats.rainDays++;
  const warn = typhoonWarn(state.seed, state.day);
  if (warn) outputs.push(warn);

  // 2. 队伍和塔吊到达
  arrivals(state);

  // 3. 剧本事件（T09 实现）
  outputs.push(...eventsCheck(state));

  // 4. 汇总修正
  const mods = gatherMods(state);

  // 5. 分配
  const assignments = allocate(state);

  // 6. 生产
  outputs.push(...produce(state, assignments, mods, rng));

  // 7. 事故
  outputs.push(...accidentCheck(state, assignments, mods, rng));

  // 8. 成本
  const costs = dailyCost(state);
  applyDailyCost(state, costs);

  // 9. 士气和安全
  updateMetrics(state, mods);

  // 10. 进度款（每 30 天）
  if (state.day % 30 === 0) {
    // 本期完成 WU 价值 = 最近 30 天的 wuDone × 平均单价（简化：用合同单价加权）
    let wuValue = 0;
    for (const [pkgId, pkg] of Object.entries(state.packages)) {
      const def = PACKAGES[pkgId];
      const phase = def.phases[pkg.phaseIdx];
      // 简化：用当前阶段的单价估算
      wuValue += (pkg.wuDone - (state.flags[`_wu_${pkgId}`] || 0)) * 20;  // 平均单价约 20
      state.flags[`_wu_${pkgId}`] = pkg.wuDone;
    }
    const amount = progressPayment(state, wuValue);
    outputs.push({ type: 'payment', amount });
  }

  // 11. 里程碑
  for (const check of [checkM1, checkM2, checkM3, checkM4]) {
    const m = check(state);
    if (m) {
      state.cash += m.reward || 0;
      state.metrics.trust = Math.max(0, Math.min(100, state.metrics.trust + (m.trust || 0)));
      if (m.morale) state.metrics.morale = Math.max(0, Math.min(100, state.metrics.morale + m.morale));
      outputs.push({ type: 'milestone', ...m });
    }
  }
  applyLateTrust(state);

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
  state.rng = rng.state;

  // 14. 失败判定
  if (checkCashFail(state)) {
    state.phase = 'failed';
    outputs.push({ type: 'failed', cause: 'cash' });
  }
  if (state.accidents.major >= 3) {
    state.phase = 'failed';
    outputs.push({ type: 'failed', cause: 'accidents' });
  }
  if (state.day > 1199 && !state.milestones.M4.done) {
    state.phase = 'failed';
    outputs.push({ type: 'failed', cause: 'overday' });
  }

  state.day++;
  return outputs;
}
