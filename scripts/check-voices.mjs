import {createState} from '../src/game/state.js';
import {stepDay} from '../src/game/sim.js';
import {getActiveEvent,applyChoice} from '../src/game/events.js';
import {setSteward,stewardTick} from '../src/game/steward.js';
import {MANAGER_DECISIONS} from '../src/game/data/manager-decisions.js';
for(const seed of [20230301,20230302,20230303]){
 const s=createState(seed), lines=new Map();
 setSteward(s,true);
 for(let i=0;i<1800 && s.phase==='play' && !s.milestones.M4.done;i++){
   const e=getActiveEvent(s);
   if(e){
     const options=e.options.filter(o=>!o.locked);
     const key=MANAGER_DECISIONS[e.id]?.recommended ?? s.events.activeOptions?.find(o=>o.correct)?.key;
     const result=applyChoice(s,e.id,(options.find(o=>o.key===key)||options[0]).key);
     if(!result.ok) throw Error(e.id);
     if(result.reply && !result.quiz) (s.events.replies ||= []).push(result.reply);
   }else{
     stewardTick(s);stepDay(s);
   }
   for(const l of [...(s.npcLines||[]),...(s.events.replies||[])]){
     const id=(l.speaker||l.npc)+' '+l.text;
     lines.set(id,(lines.get(id)||0)+1);
   }
   s.npcLines=[];s.events.replies=[];
 }
 console.log(seed,s.day,s.milestones.M4.done,lines.size,[...lines].filter(([,n])=>n>1));
}
