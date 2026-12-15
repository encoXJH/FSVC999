// src/game/ai/talk.js — 工友聊天（05 §4；离线 04 §8.2）
// 喊工友的名字，他只说和这一局有关的事：还没说过的要紧记忆 → 眼下工地上的事 → 故事走到哪一步了。
// 不用随机数：同一局、同一时刻问同一个人，答案相同。
import { replies, variation } from '../data/voices.js';
import { TALK_TEMPLATES, TALK_LINES, TALK_AFFINITY, TALK_AFF_CAP } from '../data/text.js';
import { changeAffinity } from '../npc.js';
import { stormPlan, siteShutdown } from '../site-machinery.js';
import { relevantMemories } from '../memory.js';
import { PACKAGES } from '../data/packages.js';
import {
  accidentCount, craneIdle, craneShortage, criticalPackage, facadeCount, schoolStatus, toppedCount, totalProgress,
} from '../site-status.js';

const STRONG = 4;   // 权重不低于这个数的记忆才算"要紧"，说完一条少一条
const BEHIND = 20;  // 落后这么多天，李工和郑处长会提
const memoryKey = (m) => `${m.day}|${m.text}`;

// 和工友聊天会拉近距离：同一天里和同一个人聊多少次都只算一次，每次 +TALK_AFFINITY，涨到 TALK_AFF_CAP 为止。
// 多聊天是玩家主动做的事，人心这一项要靠它挣分。
export async function talkToNpc(state, npc) {
  const text = replyFor(state, npc);
  const n = state.npcs[npc];
  const last = n.talkAffDay ?? -1;
  let gained = 0;
  if (state.day !== last && n.aff < TALK_AFF_CAP) {
    n.talkAffDay = state.day;
    gained = changeAffinity(state, npc, TALK_AFFINITY);
  }
  n.talks++;
  return { speaker: npc, text, affinityDelta: gained };
}

function replyFor(state, npc) {
  const n = state.npcs[npc];
  const plan = stormPlan(state);
  if (npc === 'chen' && plan.restricted) {
    if (!state.cranes.n) return TALK_TEMPLATES.stormEmpty;
    if (plan.stopped || plan.all) return TALK_TEMPLATES.stormStopped.replace('{n}', state.cranes.n);
    return TALK_TEMPLATES.stormPartial.replace('{n}', Math.min(plan.secured.length, state.cranes.n));
  }
  if (siteShutdown(state) && Object.values(state.packages).some(p => !p.doneDay)) {
    if (npc === 'li' || npc === 'chen') return TALK_TEMPLATES.paused;
  }
  if (npc === 'chen' && state.flags.R04_choice === 'A' && state.events.fired.R04 + 5 > state.day && state.cranes.n) {
    return TALK_TEMPLATES.repair;
  }
  const told = n.told ||= [];
  // 要紧的记忆只说一次：说过的那条不再重复，同一条记忆不会每次聊天都冒出来
  const fresh = relevantMemories(state, npc, 30).find((m) => m.w >= STRONG && !told.includes(memoryKey(m)));
  if (fresh) {
    told.push(memoryKey(fresh));
    const template = fresh.s < 0 ? TALK_TEMPLATES.memory_negative : fresh.s > 0 ? TALK_TEMPLATES.memory_positive : TALK_TEMPLATES.memory_neutral;
    return template.replace('{mem}', fresh.text);
  }
  const ctx = context(state);
  // 故事走到这一步才有的那句话（once）也只说一次，说完就回到工地上的事
  const said = n.said ||= [];
  const line = TALK_LINES[npc].find((item) => when(state, item.when, ctx) && !(item.once && said.includes(item.when)));
  if (line.once) said.push(line.when);
  const text=variation(n,line.when,line.text,replies[npc]?.[line.when]);
  return text.replace(/\{(\w+)\}/g, (_, key) => ctx[key] ?? '');
}

// 聊天里用到的数字：都取此刻的值（口径在 site-status.js）
function context(state) {
  const short = craneShortage(state);
  const school = schoolStatus(state);
  const critical = criticalPackage(state);
  return {
    day: state.day,
    cranes: state.cranes.n,
    pct: totalProgress(state),
    topped: toppedCount(state),
    facade: facadeCount(state),
    pkg: critical ? PACKAGES[critical].name : '',
    cranePkg: short.first ? PACKAGES[short.first].name : '',
    lack: short.lack,
    idle: craneIdle(state),
    cash: Math.round(Math.abs(state.cash)),
    behind: Math.round(state.director?.behind || 0),
    morale: Math.round(state.metrics.morale),
    safety: Math.round(state.metrics.safety),
    accidents: accidentCount(state),
    crews: Object.values(state.crews).reduce((sum, crew) => sum + (crew.n || 0), 0),
    owed: Math.round(state.wagesOwed || 0),
    days: school.days,
    school: school.progress,
  };
}

function when(state, name, ctx) {
  const flags = state.flags;
  switch (name) {
    case 'always': return true;
    case 'all_done': return Object.keys(PACKAGES).every((id) => state.packages[id]?.doneDay);
    case 'cash_negative': return state.cash < 0;
    case 'behind': return !!ctx.pkg && ctx.behind >= BEHIND;
    case 'M2': return state.milestones.M2.done === true;
    case 'no_cranes': return ctx.lack > 0 && state.cranes.n === 0;
    case 'cranes': return state.cranes.n > 0;
    case 'site_open': return !state.packages.P01?.doneDay;
    case 'not_started': return (state.stats.wuDone || 0) === 0;
    case 'none_topped': return ctx.topped === 0;
    case 'crane_short': return ctx.lack > 0;
    case 'crane_idle': return ctx.idle >= 3;
    case 'xiaoyu': return flags.xiaoyu_enrolled === true;
    case 'E16': return flags.chen_leave === 'granted5' || flags.chen_leave === 'granted2';
    case 'wages_owed': return ctx.owed > 0;
    case 'morale_low': return ctx.morale < 40;
    case 'canteen_done': return !!state.packages.P09?.doneDay;
    case 'no_crews': return ctx.crews === 0;
    case 'humid_facade': return state.weather.today.type === 'humid' && ctx.facade > 0;
    case 'apprentice': return flags.apprentice === true;
    case 'well_protected': return flags.well === 'protected';
    case 'well_moved': return flags.well === 'moved';
    case 'well_buried': return flags.well === 'buried';
    case 'facade': return ctx.facade > 0;
    case 'safety_low': return ctx.safety < 50;
    case 'accidents': return ctx.accidents > 0;
    case 'school_soon': return ctx.days > 0 && ctx.days <= 200 && ctx.school < 70;
    case 'semester': return ctx.days <= 0 && state.milestones.M3.done === true && state.milestones.M3.onTime === true;
    default: return false;
  }
}
