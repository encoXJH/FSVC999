// src/game/effects.js — 事件效果解释器（04 §0.2）
// 解析并执行效果记法字符串，不认识的记法抛错
import { PACKAGES } from './data/packages.js';
import { TRADES } from './data/trades.js';
import { POLICIES, EMERGENCY } from './data/policies.js';
import { EVENTS } from './data/events.js';
import { execute } from './commands.js';
import { restoreRng } from './state.js';
import { addMemory } from './memory.js';
import { changeAffinity } from './npc.js';
import { ACC_LIGHT, PRICE } from './data/config.js';
import { settleWages } from './economy.js';
import { submitAcceptance } from './acceptance.js';
import { ACCEPTANCE_TEXT } from './data/acceptance-text.js';

const ACCEPT_REASON_TEXT = ACCEPTANCE_TEXT.reasons;

// 解析单条效果记法，返回对象
export function parseEffect(str) {
  const parts = str.trim().split(/\s+/);
  const head = parts[0];

  // cash ±N；E09 的 half 选项还要同步减半欠薪
  if (head === 'cash') {
    if (parts[1] === '-{owed/2}') return { type: 'cash', owedHalf: true };
    return { type: 'cash', value: Number(parts[1]) };
  }
  // morale/safety/trust/quality ±N
  if (['morale', 'safety', 'trust', 'quality'].includes(head)) return { type: head, value: Number(parts[1]) };
  // aff.<npc> ±N 或 aff.all ±N
  if (head.startsWith('aff.')) return { type: 'aff', npc: head.slice(4), value: Number(parts[1]) };
  // flag k=v 或 flag k
  if (head === 'flag') {
    const kv = parts[1];
    if (kv.includes('=')) {
      const [k, v] = kv.split('=');
      return { type: 'flag', key: k, value: v };
    }
    return { type: 'flag', key: kv, value: true };
  }
  // mem <npc> "摘要" wN
  if (head === 'mem') {
    const npc = parts[1];
    const textMatch = str.match(/"([^"]+)"/);
    const text = textMatch ? textMatch[1] : '';
    const wMatch = str.match(/w(\d)/);
    const w = wMatch ? Number(wMatch[1]) : 1;
    return { type: 'mem', npc, text, w };
  }
  // prod <trade> ×m Nd
  if (head === 'prod') {
    const trade = parts[1];
    const mult = Number(parts[2].replace('×', ''));
    const days = Number(parts[3].replace('d', ''));
    return { type: 'prod', trade, mult, days };
  }
  // prodPkg <Pxx> ×m Nd
  if (head === 'prodPkg') {
    const pkg = parts[1];
    const mult = Number(parts[2].replace('×', ''));
    const days = Number(parts[3].replace('d', ''));
    return { type: 'prodPkg', pkg, mult, days };
  }
  // mat ×m Nd
  if (head === 'mat') {
    const mult = Number(parts[1].replace('×', ''));
    const days = Number(parts[2].replace('d', ''));
    return { type: 'mat', mult, days };
  }
  // acc ×m Nd
  if (head === 'acc') {
    const mult = Number(parts[1].replace('×', ''));
    const days = Number(parts[2].replace('d', ''));
    return { type: 'acc', mult, days };
  }
  // delay <target> N
  if (head === 'delay') {
    const target = parts[1];
    const days = Number(parts[2]);
    return { type: 'delay', target, days };
  }
  // wu <Pxx>.<阶段> ±N
  if (head === 'wu') {
    const [pkg, phase] = parts[1].split('.');
    const value = Number(parts[2]);
    return { type: 'wu', pkg, phase, value };
  }
  // rework <Pxx> N
  if (head === 'rework') return { type: 'rework', pkg: parts[1], value: Number(parts[2]) };
  if (head === 'accident') return { type: 'accident', level: parts[1] };
  // contract +N
  if (head === 'contract') return { type: 'contract', value: Number(parts[1]) };
  // policy k=v [Nd]
  if (head === 'policy') {
    const [k, v] = parts[1].split('=');
    const days = parts[2] ? Number(parts[2].replace('d', '')) : null;
    return { type: 'policy', key: k, value: v, days };
  }
  // emergency <key>
  if (head === 'emergency') return { type: 'emergency', key: parts[1], ...(parts[2] === 'free' ? { free: true } : {}) };
  // crew <trade> ±N
  if (head === 'crew') {
    const trade = parts[1];
    const value = Number(parts[2]);
    return { type: 'crew', trade, value };
  }
  // payWages
  if (head === 'payWages') return { type: 'payWages' };
  // weather <type> Nd
  if (head === 'weather') {
    const weatherType = parts[1];
    const days = Number(parts[2].replace('d', ''));
    return { type: 'weather', weatherType, days };
  }
  // priority <Pxx> <level>
  if (head === 'priority') return { type: 'priority', pkg: parts[1], level: parts[2] };
  // inspect <honest/fake/accompany>（E12 质量抽检）
  if (head === 'inspect') return { type: 'inspect', mode: parts[1] };
  // chance <p> <effect...>（概率效果）
  if (head === 'chance') {
    const prob = Number(parts[1]);
    const subEffects = parts.slice(2).join(' ');
    return { type: 'chance', prob, subEffects };
  }
  // chain <Eid> +Nd [p%]
  if (head === 'chain') {
    const eventId = parts[1];
    const days = Number(parts[2].replace('+', '').replace('d', ''));
    const prob = parts[3] ? Number(parts[3].replace('p', '').replace('%', '')) / 100 : 1;
    return { type: 'chain', eventId, days, prob };
  }
  // fact "文字" wN
  if (head === 'fact') {
    const textMatch = str.match(/"([^"]+)"/);
    const text = textMatch ? textMatch[1] : '';
    const wMatch = str.match(/w(\d)/);
    const w = wMatch ? Number(wMatch[1]) : 1;
    return { type: 'fact', text, w };
  }

  throw new Error(`不认识的效果记法: ${str}`);
}

// 执行效果
export function applyEffect(state, effect) {
  switch (effect.type) {
    case 'cash':
      if (effect.owedHalf) {
        const amount = (state.wagesOwed || 0) / 2;
        state.cash -= amount;
        state.spent.labor += amount;
        state.wagesOwed = Math.max(0, (state.wagesOwed || 0) - amount);
      } else {
        state.cash += effect.value;
        if (effect.value < 0) state.spent.event -= effect.value;
        else if (state._currentOptionEffects?.some((item) => item.type === 'contract')) state.received += effect.value;
        else state.otherIncome = (state.otherIncome || 0) + effect.value;
      }
      break;
    case 'morale':
      state.metrics.morale = clamp(state.metrics.morale + effect.value, 0, 100);
      break;
    case 'safety':
      state.metrics.safety = clamp(state.metrics.safety + effect.value, 0, 100);
      break;
    case 'trust':
      state.metrics.trust = clamp(state.metrics.trust + effect.value, 0, 100);
      break;
    case 'quality': {
      const before = state.metrics.qualityAdj || 0;
      const after = clamp(before + effect.value, -10, 10);
      state.metrics.qualityAdj = after;
      state.metrics.quality = clamp(state.metrics.quality + after - before, 0, 100);
      break;
    }
    case 'aff':
      if (effect.npc === 'all') {
        for (const npc of ['li', 'chen', 'fang', 'huang', 'zhou', 'zheng']) changeAffinity(state, npc, effect.value);
      } else {
        changeAffinity(state, effect.npc, effect.value);
      }
      break;
    case 'flag':
      state.flags[effect.key] = effect.value;
      break;
    case 'mem': {
      const affEffect = state._currentOptionEffects?.find((e) => e.type === 'aff' && (e.npc === effect.npc || e.npc === 'all'));
      const s = affEffect ? Math.sign(affEffect.value) : 0;
      if (effect.npc === 'all') {
        for (const npc of ['li', 'chen', 'fang', 'huang', 'zhou', 'zheng']) addMemory(state, npc, { ...effect, s });
      } else {
        addMemory(state, effect.npc, { ...effect, s });
      }
      break;
    }
    case 'prod':
      if (!state.prodModifiers) state.prodModifiers = [];
      state.prodModifiers.push({ trade: effect.trade, mult: effect.mult, until: state.day + effect.days - 1 });
      break;
    case 'prodPkg':
      if (!state.prodPkgModifiers) state.prodPkgModifiers = [];
      state.prodPkgModifiers.push({ pkg: effect.pkg, mult: effect.mult, until: state.day + effect.days - 1 });
      break;
    case 'mat':
      if (!state.matModifiers) state.matModifiers = [];
      state.matModifiers.push({ mult: effect.mult, until: state.day + effect.days - 1 });
      break;
    case 'acc':
      if (!state.accModifiers) state.accModifiers = [];
      state.accModifiers.push({ mult: effect.mult, until: state.day + effect.days - 1 });
      break;
    case 'delay': {
      const targets = resolveDelayTargets(state, effect.target);
      for (const pkgId of targets) {
        if (state.packages[pkgId]) state.packages[pkgId].pausedUntil = Math.max(state.packages[pkgId].pausedUntil, state.day + effect.days - 1);
      }
      break;
    }
    case 'wu': {
      const pkg = state.packages[effect.pkg];
      if (pkg && PACKAGES[effect.pkg]?.wu?.[effect.phase] !== undefined) {
        if (!pkg.wuDelta) pkg.wuDelta = {};
        pkg.wuDelta[effect.phase] = (pkg.wuDelta[effect.phase] || 0) + effect.value;
      }
      break;
    }
    case 'rework': {
      const pkg = state.packages[effect.pkg];
      if (pkg) {
        const actual = Math.min(pkg.prog, effect.value);
        const averageQ = pkg.wuDone > 0 ? pkg.qSum / pkg.wuDone : 0;
        const phase = PACKAGES[effect.pkg].phases[pkg.phaseIdx];
        pkg.prog = Math.max(0, pkg.prog - effect.value);
        pkg.wuDone = Math.max(0, (pkg.wuDone || 0) - actual);
        pkg.qSum = Math.max(0, pkg.qSum - averageQ * actual);
        state.stats.wuDone = Math.max(0, state.stats.wuDone - actual);
        state.flags._unpaidValue = (state.flags._unpaidValue || 0) - actual * (PRICE[phase] || 0);
      }
      break;
    }
    case 'accident': {
      if (effect.level === 'light') {
        state.accidents.light++;
        state.accidents.log.push({ day: state.day, level: 'light' });
        state.cash += ACC_LIGHT.cash;
        if (state.policies.shift === 'night') state.stats.nightAccidentFree = false;
        if (ACC_LIGHT.cash < 0) state.spent.event -= ACC_LIGHT.cash;
        state.metrics.morale = clamp(state.metrics.morale + ACC_LIGHT.morale, 0, 100);
        state.metrics.safety = clamp(state.metrics.safety + ACC_LIGHT.safety, 0, 100);
      }
      break;
    }
    case 'contract':
      state.contract += effect.value;
      break;
    case 'policy': {
      const oldValue = state.policies[effect.key];
      state.policies[effect.key] = effect.value;
      if (effect.days) {
        if (!state.policyRestore) state.policyRestore = [];
        // setTo：这次限时政策设成的值。到期时只有玩家没再动过它才恢复成原值，
        // 否则会把玩家之后的手动选择覆盖掉（例如事件安排加班 30 天，第 10 天玩家改成夜班）。
        state.policyRestore.push({ key: effect.key, value: oldValue, setTo: effect.value, at: state.day + effect.days });
      }
      break;
    }
    case 'emergency':
      execute(state, { op: 'emergency', key: effect.key }, { free: effect.free === true });
      break;
    case 'crew': {
      const def = TRADES[effect.trade];
      if (effect.value > 0) {
        state.crews[effect.trade].incoming.push({ arrive: state.day + 3, n: effect.value });
      } else {
        state.crews[effect.trade].n = Math.max(0, state.crews[effect.trade].n + effect.value);
      }
      break;
    }
    case 'payWages':
      settleWages(state);
      state.policies.wages = 'ontime';
      break;
    case 'weather':
      if (!state.weatherOverride) state.weatherOverride = [];
      state.weatherOverride.push({ type: effect.weatherType, until: state.day + effect.days - 1 });
      break;
    case 'priority':
      execute(state, { op: 'set_priority', pkg: effect.pkg, level: effect.level });
      break;
    case 'chance': {
      const rng = restoreRng(state);
      const hit = rng.next() < effect.prob;
      state.rng = rng.state;
      if (hit) {
        const subEffects = effect.subEffects.split(/(?=cash |morale |safety |trust |quality |aff\.|flag |mem |prod |prodPkg |mat |acc |delay |wu |rework |contract |policy |emergency |crew |payWages|weather |chain |fact |priority |inspect )/);
        for (const subStr of subEffects) {
          if (subStr.trim()) applyEffect(state, parseEffect(subStr.trim()));
        }
      }
      break;
    }
    case 'inspect': {
      const Q = state.metrics.quality;
      if (effect.mode === 'final') {
        // 竣工验收：门槛、整改与复核在 acceptance.js；这里只把结果告诉玩家
        const selfCheck = state._currentOptionEffects?.some((item) => item.type === 'delay' && item.target === 'all' && item.days === 7) ? 7 : 0;
        const result = submitAcceptance(state, selfCheck, 0.5);
        state.npcLines ||= [];
        state.npcLines.push({ speaker: 'li', text: result.passed
          ? (selfCheck ? '自查结束后，第 7 天正式验收。' : '验收通过。')
          : `验收没有通过：${result.reasons.map((reason) => ACCEPT_REASON_TEXT[reason]).join('；')}。${result.waitDays} 天后复核。` });
        break;
      }
      if (effect.mode === 'fake') {  // 样板段走独立判定，不套用普通抽检的返工台词。
        let report = '样板段检查结束，其他工作面尚未抽检。';
        if (Q >= 80) {
          state.metrics.trust = clamp(state.metrics.trust + 4, 0, 100);
        } else {
          const rng = restoreRng(state);
          const caught = rng.chance(0.5);
          state.rng = rng.state;
          if (caught) {
            state.metrics.trust = clamp(state.metrics.trust - 15, 0, 100);
            changeAffinity(state, 'li', -10);
            state.flags.fake_sample = true;
            report = '样板段被识破，建设方扣了信任分。';
          }
        }
        (state.npcLines ||= []).push({ speaker: 'zheng', text: report });
        checkBribeExposure(state, 0.3);
        break;
      }
      if (Q >= 85) {
        state.metrics.trust = clamp(state.metrics.trust + 6, 0, 100);
        changeAffinity(state, 'li', 3);
      } else if (Q >= 75) {
        state.metrics.trust = clamp(state.metrics.trust + 2, 0, 100);
      } else {
        const top2 = Object.entries(state.packages)
          .filter(([id, p]) => !p.doneDay && ['ST', 'FA'].includes(PACKAGES[id].phases[p.phaseIdx]))
          .sort(([a], [b]) => packageProgress(state, b) - packageProgress(state, a))
          .slice(0, 2);
        for (const [id] of top2) applyEffect(state, { type: 'rework', pkg: id, value: 20 });
        state.cash -= 150;
        state.spent.event += 150;
        state.metrics.trust = clamp(state.metrics.trust - 8, 0, 100);
      }
      if (effect.mode === 'accompany' && state.npcs.li.aff >= 30) {
        state.metrics.trust = clamp(state.metrics.trust + 2, 0, 100);
      }
      checkBribeExposure(state, 0.3);
      break;
    }
    case 'chain':
      if (!state.pendingEvents) state.pendingEvents = [];
      state.pendingEvents.push({ eventId: effect.eventId, at: state.day + effect.days, prob: effect.prob });
      break;
    case 'fact':
      if (!state.facts) state.facts = [];
      state.facts.push({ day: state.day, text: effect.text.replace('{day}', state.day), w: effect.w });
      break;
    default:
      throw new Error(`未知效果类型: ${effect.type}`);
  }
}

// 解析并执行一组效果
export function applyEffects(state, effectStrings, optionEffects) {
  state._currentOptionEffects = optionEffects?.map(parseEffect) || [];
  for (const str of effectStrings || []) {
    const effect = parseEffect(str);
    applyEffect(state, effect);
  }
  delete state._currentOptionEffects;
}

function resolveDelayTargets(state, target) {
  if (target === 'all') return Object.keys(state.packages);
  const phase = { activeST: 'ST', activeFA: 'FA', activeEX: 'EX' }[target];
  if (phase) {
    return Object.entries(state.packages)
      .filter(([id, p]) => !p.doneDay && PACKAGES[id].phases[p.phaseIdx] === phase)
      .map(([id]) => id);
  }
  return [target];
}

function checkBribeExposure(state, probability) {
  if (!state.flags.bribe_taken || state.flags.bribe_exposed) return;
  const rng = restoreRng(state);
  const exposed = rng.chance(probability);
  state.rng = rng.state;
  if (!exposed) return;
  state.flags.bribe_exposed = true;
  state.npcLines ||= [];
  state.npcLines.push({ speaker: 'zheng', text: EVENTS.E06.expose.text });
  state.metrics.trust = clamp(state.metrics.trust - 30, 0, 100);
  state.cash -= 500;
  state.spent.event += 500;
  changeAffinity(state, 'li', -30);
  changeAffinity(state, 'zheng', -30);
}

// 每包只存工作量 delta；prog/wuDone 始终表示实际完成量。
export function phaseWu(state, pkgId, phase) {
  const base = PACKAGES[pkgId]?.wu?.[phase] || 0;
  return Math.max(0, base + (state.packages[pkgId]?.wuDelta?.[phase] || 0));
}

export function packageWu(state, pkgId) {
  const def = PACKAGES[pkgId];
  if (!def) return 0;
  return def.phases.reduce((sum, phase) => sum + phaseWu(state, pkgId, phase), 0);
}

export function packageProgress(state, pkgId) {
  const pkg = state.packages[pkgId];
  if (!pkg) return 0;
  if (pkg.doneDay) return 1;
  const total = packageWu(state, pkgId);
  return total > 0 ? clamp((pkg.wuDone || 0) / total, 0, 1) : 0;
}

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
