import { KEY_DAYS } from './data/config.js';
import { materialsCutOff } from './finance.js';

// 施工日结后 day 已指向次日，画面天气仍是刚结算的那一天。
export function stormPlan(state) {
  const start = state.emergency.typhoonPrepFor ?? state.flags._typhoonPrepStopDay;
  const full = start != null && state.day >= start && state.day < start + 2;
  const storm = state.weather.today.type === 'typhoon';
  const key = ['typhoon1', 'typhoon2'].find(k =>
    state.day >= KEY_DAYS[k] - 3 && state.day <= KEY_DAYS[k] + (storm ? 2 : 1));
  const level = key && state.flags[key];
  const secured = (key && state.flags[key + 'Cranes']) || [];
  const all = full || level === 'full' || (level === 'partial' && !state.flags[key + 'Cranes']);
  return { stopped: full || storm, all, secured, restricted: full || storm || all || secured.length > 0 };
}

// 全场停工看所有未完工的工程包。个别楼栋整改不影响其余工作面。
export function siteShutdown(state) {
  return state.phase === 'failed' || Object.values(state.packages).every(p =>
    p.doneDay || p.priority === 'paused' || p.pausedUntil >= state.day);
}

export function yardCleared(state) {
  if (!state.flags.E21_done) return false;
  const choice = state.flags.E21_choice;
  if (choice === 'C' || state.packages.P15.doneDay) return true;
  const until = state.flags.yardClearDay ?? ((state.events.fired.E21 || 0) + (choice === 'B' ? 40 : 5));
  return state.day >= until;
}

export function yardRemaining(state){
  if(yardCleared(state))return 0;
  if(!state.flags.E21_done)return 1;
  const duration=state.flags.E21_choice==='B'?40:5;
  const end=state.flags.yardClearDay??((state.events.fired.E21||0)+duration);
  return Math.max(0,Math.min(1,(end-state.day)/duration));
}

export function siteMachinery(state, assignments, buildingPackages, prep) {
  const plan = stormPlan(state);
  const stopped = plan.stopped || materialsCutOff(state) || siteShutdown(state);
  const targets = prep && new Set(Object.values(prep.cranes));
  const secured = new Set(prep ? prep.done.map(id => prep.cranes[id]).filter(Boolean) : plan.secured);
  const slots = new Map(Object.entries(assignments).map(([id, a]) => [id, a.structure > 0 ? a.cranes || 0 : 0]));
  const job = bid => {
    const pkg = buildingPackages.get(bid);
    const p = state.packages[pkg];
    if (!p || stopped || p.doneDay || p.priority === 'paused' || p.pausedUntil >= state.day) return null;
    return assignments[pkg];
  };
  let repair = state.flags.R04_choice === 'A' && state.events.fired.R04 + 5 > state.day;
  return {
    staffed:Object.values(assignments).some(a=>a.earth || a.structure || a.finish),
    yardCleared: yardCleared(state), yardRemaining:yardRemaining(state),
    digging: bid => !!job(bid)?.earth && !(state.events.active === 'E03' && state.events.activePkg === buildingPackages.get(bid)),
    welding: bid => !!job(bid)?.structure,
    pausedForRepair: repair,
    stopped, preparing: !!prep, count: state.cranes.n,
    crane(key, bid) {
      if (targets && !targets.has(key)) return 'absent';
      if (secured.has(key) || plan.all) return 'secured';
      const pkg = buildingPackages.get(bid);
      const left = slots.get(pkg) || 0;
      if (!left || !job(bid)?.structure || prep) return 'idle';
      slots.set(pkg, left - 1);
      if (repair) { repair = false; return 'repair'; }
      return 'working';
    },
  };
}
