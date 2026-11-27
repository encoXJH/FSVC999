import { DISPATCH_MILESTONES as MILESTONES } from './data/dispatch-plan.js';
import { PACKAGES, PHASES } from './data/packages.js';
import { canWork } from './alloc.js';

export function nextDispatchReminder(state) {
  if (!state.tutorial?.enabled || state.phase !== 'play' || !state.events.fired.E01 || state.events.active) return null;
  const dismissed = state.tutorial.dispatchDismissed || [];
  const plan = (step, capacity = step.target) => {
    const { id, trade } = step;
    if (dismissed.includes(id)) return null;
    const crew = trade === 'crane' ? state.cranes : state.crews[trade];
    const target = Math.min(step.target, capacity);
    const pending = crew.incoming.reduce((sum, batch) => sum + batch.n, 0);
    const missing = target - crew.n - pending;
    return missing > 0 ? { id, trade, target, missing } : null;
  };
  if (!state.packages.P01.doneDay) return plan(MILESTONES.earth);

  let structure = 0;
  let finish = 0;
  let cranes = 0;
  let cranesNeededNow = false;
  for (const [id, def] of Object.entries(PACKAGES)) {
    const pkg = state.packages[id];
    if (!pkg || pkg.doneDay) continue;
    const phases = def.phases.slice(pkg.phaseIdx);
    structure += Math.max(0, ...phases.map((phase) => PHASES[phase].trade === 'structure' ? (def.cap[phase] || 0) : 0));
    finish += phases.includes('FA') ? def.cap.FA : 0;
    if (def.craneNeed && phases.some((phase) => PHASES[phase].crane)) {
      cranes += def.craneNeed;
      if (!cranesNeededNow && PHASES[phases[0]].crane && canWork(state, id)) cranesNeededNow = true;
    }
  }
  const expansion = MILESTONES.structure.findLast((step) => step.day <= state.day);
  return plan(expansion, structure)
    || (cranesNeededNow && plan(MILESTONES.crane, cranes))
    || (state.day >= MILESTONES.finish.day && plan(MILESTONES.finish, finish))
    || null;
}
