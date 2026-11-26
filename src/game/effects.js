// src/game/effects.js — 事件效果解释器（04 §0.2）
// 解析并执行效果记法字符串，不认识的记法抛错
import { PACKAGES } from './data/packages.js';
import { TRADES } from './data/trades.js';
import { POLICIES, EMERGENCY } from './data/policies.js';
import { execute } from './commands.js';
import { restoreRng } from './state.js';
import { addMemory } from './memory.js';
import { changeAffinity } from './npc.js';
import { ACC_LIGHT } from './data/config.js';

// 解析单条效果记法，返回对象
export function parseEffect(str) {
  const parts = str.trim().split(/\s+/);
  const head = parts[0];

  // cash ±N
  if (head === 'cash') return { type: 'cash', value: Number(parts[1]) };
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
  if (head === 'emergency') return { type: 'emergency', key: parts[1] };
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
      state.cash += effect.value;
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
    case 'quality':
      state.metrics.qualityAdj = clamp((state.metrics.qualityAdj || 0) + effect.value, -10, 10);
      break;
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
      state.prodModifiers.push({ trade: effect.trade, mult: effect.mult, until: state.day + effect.days });
      break;
    case 'prodPkg':
      if (!state.prodPkgModifiers) state.prodPkgModifiers = [];
      state.prodPkgModifiers.push({ pkg: effect.pkg, mult: effect.mult, until: state.day + effect.days });
      break;
    case 'mat':
      if (!state.matModifiers) state.matModifiers = [];
      state.matModifiers.push({ mult: effect.mult, until: state.day + effect.days });
      break;
    case 'acc':
      if (!state.accModifiers) state.accModifiers = [];
      state.accModifiers.push({ mult: effect.mult, until: state.day + effect.days });
      break;
    case 'delay': {
      const targets = resolveDelayTargets(state, effect.target);
      for (const pkgId of targets) {
        if (state.packages[pkgId]) state.packages[pkgId].pausedUntil = state.day + effect.days;
      }
      break;
    }
    case 'wu': {
      const pkg = state.packages[effect.pkg];
      if (pkg) {
        pkg.wuDone = Math.max(0, (pkg.wuDone || 0) + effect.value);
      }
      break;
    }
    case 'rework': {
      const pkg = state.packages[effect.pkg];
      if (pkg) {
        const actual = Math.min(pkg.prog, effect.value);
        pkg.prog = Math.max(0, pkg.prog - effect.value);
        pkg.wuDone = Math.max(0, (pkg.wuDone || 0) - actual);
        state.stats.wuDone = Math.max(0, state.stats.wuDone - actual);
      }
      break;
    }
    case 'accident': {
      if (effect.level === 'light') {
        state.accidents.light++;
        state.accidents.log.push({ day: state.day, level: 'light' });
        state.cash += ACC_LIGHT.cash;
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
        state.policyRestore.push({ key: effect.key, value: oldValue, at: state.day + effect.days });
      }
      break;
    }
    case 'emergency':
      execute(state, { op: 'emergency', key: effect.key });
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
      state.wagesOwed = 0;
      state.policies.wages = 'ontime';
      break;
    case 'weather':
      if (!state.weatherOverride) state.weatherOverride = [];
      state.weatherOverride.push({ type: effect.weatherType, until: state.day + effect.days });
      break;
    case 'priority':
      execute(state, { op: 'set_priority', pkg: effect.pkg, level: effect.level });
      break;
    case 'chance': {
      // 概率效果：用 state.rng 决定是否执行
      const rng = state._rng || (state._rng = restoreRng(state));
      if (rng.next() < effect.prob) {
        // 递归执行子效果
        const subEffects = effect.subEffects.split(/(?=cash |morale |safety |trust |quality |aff\.|flag |mem |prod |prodPkg |mat |acc |delay |wu |rework |contract |policy |emergency |crew |payWages|weather |chain |fact |priority |inspect )/);
        for (const subStr of subEffects) {
          if (subStr.trim()) {
            const subEffect = parseEffect(subStr.trim());
            applyEffect(state, subEffect);
          }
        }
      }
      break;
    }
    case 'inspect': {
      // E26 竣工验收：低质量返工 20 天；受贿线按剧本概率曝光。
      if (effect.mode === 'final') {
        const Q = state.metrics.quality + (state.metrics.qualityAdj || 0);
        if (Q < 75) {
          for (const pkg of Object.values(state.packages)) {
            if (!pkg.doneDay) pkg.pausedUntil = Math.max(pkg.pausedUntil, state.day + 20);
          }
          state.cash -= 300;
          state.spent.event += 300;
        }
        if (state.flags.bribe_taken) {
          const rng = restoreRng(state);
          if (rng.chance(0.5)) state.flags.bribe_exposed = true;
          state.rng = rng.state;
        }
        state.flags.E26_passed = true;
        break;
      }
      // E12 质量抽检：根据 mode 和展示质量 Q 结算
      const Q = state.metrics.quality + (state.metrics.qualityAdj || 0);
      if (effect.mode === 'fake') {
        state.metrics.trust = clamp(state.metrics.trust - 2, 0, 100);
      } else if (effect.mode === 'accompany') {
        state.metrics.trust = clamp(state.metrics.trust + 1, 0, 100);
      }
      // settlement
      if (Q >= 85) {
        state.metrics.trust = clamp(state.metrics.trust + 6, 0, 100);
        state.npcs.li.aff = clamp(state.npcs.li.aff + 3, -100, 100);
      } else if (Q >= 75) {
        state.metrics.trust = clamp(state.metrics.trust + 2, 0, 100);
      } else {
        // reworkTop2 20：进度最高的两个包返工 20 WU
        const top2 = Object.entries(state.packages)
          .filter(([, p]) => p.progress > 0 && p.progress < 1)
          .sort(([, a], [, b]) => b.progress - a.progress)
          .slice(0, 2);
        for (const [id] of top2) {
          state.packages[id].wuDone = Math.max(0, (state.packages[id].wuDone || 0) - 20);
        }
        state.cash -= 150;
        state.metrics.trust = clamp(state.metrics.trust - 8, 0, 100);
      }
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
  if (target === 'activeST') return Object.entries(state.packages).filter(([, p]) => p.phase === 'ST' && p.progress > 0 && p.progress < 1).map(([id]) => id);
  if (target === 'activeFA') return Object.entries(state.packages).filter(([, p]) => p.phase === 'FA' && p.progress > 0 && p.progress < 1).map(([id]) => id);
  if (target === 'activeEX') return Object.entries(state.packages).filter(([, p]) => p.phase === 'EX' && p.progress > 0 && p.progress < 1).map(([id]) => id);
  return [target];
}

function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
