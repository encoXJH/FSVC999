import {stepDay} from '../sim.js';
import {execute} from '../commands.js';
import {getActiveEvent,applyChoice} from '../events.js';
import {stewardTick} from '../steward.js';
import {MANAGER_DECISIONS} from '../data/manager-decisions.js';
import {preciseProgress as progress} from '../site-status.js';

// Paired trials use identical weather and random streams across choices.
export function outlook(state, horizon = 14) {
  const choices=[['保持现状',null]];
  for(const [trade,name] of Object.entries({earth:'土方',structure:'结构',finish:'装饰'})){
    choices.push(['增派一支'+name+'队',{op:'hire',trade,n:1}]);
  }
  choices.push(['增租一台塔吊',{op:'rent_crane',trade:'crane',n:1}]);
  const rows=[];
  for(const [name,action] of choices){
    const s=structuredClone(state);
    if(action && !execute(s,action).ok)continue;
    let low=s.cash,events=0;
    const history=[{day:s.day,cash:Math.round(s.cash)}];
    for(let i=0;i<Math.min(14,horizon) && s.phase==='play' && !s.milestones.M4.done;i++){
      const event=getActiveEvent(s);
      if(event){
        const options=event.options.filter(o=>!o.locked);
        const pick=options.find(o=>o.key===MANAGER_DECISIONS[event.id]?.recommended)||options[0];
        if(!pick || !applyChoice(s,event.id,pick.key).ok)break;
        events++;
      }
      stewardTick(s);
      low=Math.min(low,s.cash);
      stepDay(s);
      history.push({day:s.day,cash:Math.round(s.cash)});
      low=Math.min(low,s.cash);
    }
    rows.push({name,history,action,days:s.day-state.day,events,low:Math.floor(low),cash:Math.round(s.cash),
      progress:+progress(s).toFixed(2),failed:s.phase==='failed'});
  }
  const best=rows.filter(r=>!r.failed && r.low>=0 && r.days===rows[0].days)
    .sort((a,b)=>b.progress-a.progress || b.cash-a.cash)[0];
  return {rows,best:best && best.progress>rows[0].progress ? best : null};
}

