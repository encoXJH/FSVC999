import {EVENTS} from './data/events.js';
const key='campus999.delivery.v1';
const sites={E01:'校门',E20:'教学楼',E21:'运动场',E03:'古井'};

// Store only the decision and date. Dialogue is resolved from the game's script.
export function rememberDelivery(state,storage=globalThis.localStorage){
  try{
    const rows=[];
    for(const id of Object.keys(sites)){
      const day=state.events.fired[id],choice=state.events.lastChoices?.[id]??state.flags[id+'_choice'];
      if(day && choice) rows.push({id,day,choice});
    }
    storage.setItem(key,JSON.stringify(rows));
  }catch { /* Storage restrictions must not interrupt the ending. */ }
}
export function deliveryMemories(storage=globalThis.localStorage){
  const result=new Map();
  try{
    for(const {id,day,choice} of JSON.parse(storage.getItem(key)||'[]')){
      if(!Object.hasOwn(sites,id)||!Number.isInteger(day)||day<1)continue;
      const ev=EVENTS[id],option=ev.options.find(o=>o.key===choice);
      if(option) result.set(sites[id],{day,title:ev.title,decision:option.label,
        quote:option.variants?null:option.reply?.text});
    }
  }catch { /* Old or incomplete records leave the normal tour intact. */ }
  return result;
}
