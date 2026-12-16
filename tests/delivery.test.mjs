import test from 'node:test';
import assert from 'node:assert/strict';
import { createState } from '../src/game/state.js';
import { enqueue, applyChoice, getActiveEvent } from '../src/game/events.js';
import { allocate } from '../src/game/alloc.js';
import { rememberWell, deliveredWell, clearSave, clearSaveIfUnchanged, SAVE_KEY } from '../src/game/save.js';
import { createTrailSceneView } from '../src/game/trail-scene-view.js';
import { trailSceneStatus } from '../src/game/trail-scene.js';
import { Scene } from 'three';

test('自动收档保留竣工井位，手动清档移除，损坏值回退',()=>{
 const map=new Map(), storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
 storage.setItem(SAVE_KEY,'done');
 rememberWell('moved',storage);
 clearSaveIfUnchanged('done',storage);
 assert.equal(deliveredWell(storage),'moved');
 clearSave(storage);
 assert.equal(deliveredWell(storage),null);
 rememberWell('bogus',storage);
 assert.equal(deliveredWell(storage),null);
});

test('同级空闲队轮换，锁定队优先，固定短章不轮换',()=>{
 const s=createState(1);
 s.packages.P01.doneDay=1;
 s.crews.earth.n=1;
 s.events.autoDisabled=true;
 enqueue(s,'E02');applyChoice(s,'E02','C');
 assert.ok(s.flags.rollingDispatch);
 const front=()=>Object.keys(allocate(s)).find(id=>allocate(s)[id].earth);
 s.day=2;const a=front();
 s.day=3;const b=front();
 assert.ok(a&&b);assert.notEqual(a,b);
 s.packages[a].locks.earth=1;
 assert.equal(front(),a);
 s.packages[a].locks.earth=0;
 s.flags.fixedBriefOrder=true;
 const before=front();s.day++;
 assert.equal(front(),before);
});

test('古井三个结果的实际模型位置与显隐',()=>{
 const scene=new Scene(),v=createTrailSceneView(scene);
 const points=[];
 for(const well of ['protected','moved','buried']){
   const s=createState(1);s.flags.well=well;
   v.update(trailSceneStatus(s));
   const ring=scene.getObjectByName('site-well');
   assert.equal(ring.visible,well!=='buried');
   points.push(v.landmark());
 }
 assert.ok(points[0].distanceTo(points[1])>20);
 assert.deepEqual(points[0],points[2]);
});
test('拜师对话记住原址保护和迁井',()=>{
 for(const [well,pattern] of [['protected',/二十天/],['moved',/编号/],['buried',/贵州/]]){
  const s=createState(1);s.flags.well=well;s.events.autoDisabled=true;
  enqueue(s,'E19');assert.match(getActiveEvent(s).text,pattern);
 }
});
test('古井保护费用与黄师傅态度引起的改价一致',()=>{
 const s=createState(1);s.events.autoDisabled=true;s.npcs.huang.aff=-32;
 enqueue(s,'E03');
 const option=getActiveEvent(s).options.find(x=>x.key==='A');
 assert.match(option.hint,/200 万/);
 const cash=s.cash;applyChoice(s,'E03','A');assert.equal(cash-s.cash,200);
});

test('校门演出结束移除学生批次，重播不累积',async()=>{
 const {createArrival}=await import('../src/game/ui/arrival.js');
 const scene=new Scene();
 for(let i=0;i<3;i++){
  const draw=createArrival(scene);
  draw(true,1);
  draw.dispose();
  assert.equal(scene.children.length,0);
 }
});

