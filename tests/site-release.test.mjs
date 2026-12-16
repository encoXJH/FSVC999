import {deliveryMemories,rememberDelivery} from '../src/game/delivery-memory.js';
import {yardRemaining} from '../src/game/site-machinery.js';
import {campLife} from '../src/game/camp-life.js';
import {Matrix4} from 'three';
import test from 'node:test';
import assert from 'node:assert/strict';
import {createState} from '../src/game/state.js';
import {archiveSave,readSave,writeSave,clearSave,SAVE_KEY,loadSettings} from '../src/game/save.js';
import {Group,PerspectiveCamera,Vector3,LineCurve3} from 'three';
import {roadEffects} from '../src/game/road-effects.js';
import {lastCall} from '../src/game/ui/last-call.js';

test('跨日备份、三份手动存档与清除当前进度互不覆盖',()=>{
  const map=new Map();
  const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const state=createState(11);
  for(const slot of [1,2,3]){
    state.day=slot;
    assert.ok(archiveSave(slot,state,storage));
    assert.ok(writeSave(state,storage).ok);
  }
  assert.equal(readSave(storage,'backup').state.day,2);
  map.set(SAVE_KEY,'bad');
  assert.ok(writeSave(state,storage).ok);
  assert.equal(readSave(storage,'backup').state.day,2);
  assert.equal(archiveSave(4,state,storage),false);
  clearSave(storage);
  assert.equal(readSave(storage,'backup').ok,false);
  for(const i of [1,2,3]) assert.equal(readSave(storage,i).state.day,i);
  assert.equal(loadSettings({getItem:()=>'{"resolution":"bad"}'}).resolution,'100');
});

test('车轮扬尘随雨量切换，停工、远景和低画质关闭粒子',()=>{
  const g=new Group(),truck=new Group(),camera=new PerspectiveCamera();
  Object.assign(truck.userData,{off:.1,path:new LineCurve3(new Vector3(),new Vector3(3,0,0)),speed:.02});
  const update=roadEffects(g,[truck]),cloud=g.children[0];
  update(1,{camera,night:0});
  assert.equal(cloud.geometry.drawRange.count,20);
  update(2,{camera,night:1,rain:1});
  assert.equal(cloud.material.uniforms.wet.value,1);
  for(const env of [{low:true},{machinery:{stopped:true}},{machinery:{preparing:true}}]){
    update(2,{camera,...env});assert.equal(cloud.visible,false);
  }
  camera.position.z=200;
  update(3,{camera});assert.equal(cloud.visible,false);
});

test('交付日手持对讲机近景收手后正常退场',()=>{
  const scene=new Group(),camera=new PerspectiveCamera();
  const core={scene,camera,rain:{},applyEnvironment:()=>({}),updateScene(){},renderFrame(){}};
  const actor=lastCall(core,{x:0,z:0});
  for(const t of [0,1,2.6,4.7,5.55,6.1,7.8]){
    actor.draw(t,.6,false);
    scene.updateMatrixWorld();
    for(const m of scene.children[0].children){
      if(m.isSkinnedMesh){
        m.skeleton.update();
        assert.ok(m.skeleton.boneMatrices.every(Number.isFinite));
        continue;
      }
      assert.ok(m.count<=m.instanceMatrix.count);
      assert.ok(m.instanceMatrix.array.every(Number.isFinite));
    }
  }
  actor.hide();assert.equal(scene.children[0].visible,false);
  actor.dispose();assert.equal(scene.children.length,0);
});

test('工棚随进场启用，夜间开灯、停工收人、拆除后无残影',()=>{
  const root=new Group(),camera=new PerspectiveCamera();
  const life=campLife(root,[{m:new Matrix4()}],0,0);
  const env={camera,night:1,machinery:{staffed:true}};
  const [yard,lights]=root.children;
  life(0,0,env);
  assert.equal(yard.visible,false);
  life(1,1,env);
  assert.ok(lights.visible && yard.visible);
  const visible=()=>yard.children.filter(m=>m.visible).length;
  const populated=visible();
  env.machinery.stopped=true;
  life(1,2,env);
  assert.ok(visible()<populated);
  env.machinery.stopped=false;
  camera.position.z=40;
  life(1,3,{...env,low:true});
  assert.ok(visible()<populated);
  root.visible=false;
  life(1,4,env);
  assert.ok(!lights.visible && !yard.visible);
});

test('交付镜头借用车辆，退场还原焦距与现场原车',()=>{
  const scene=new Group(),camera=new PerspectiveCamera(),truck=new Group();
  truck.name='site-hauler';truck.visible=false;scene.add(truck);
  let restored=0;
  const focus=[];
  const core={scene,camera,rain:{},applyEnvironment:()=>({}),updateScene(){},renderFrame(){},
    focusShot(){const restore=()=>restored++;restore.set=v=>focus.push(v);return restore;}};
  const actor=lastCall(core,{x:0,z:0});
  actor.draw(1,0,false);
  assert.ok(scene.children[2].visible && !truck.visible);
  actor.draw(3,.5,false);
  assert.equal(scene.children[2].visible,false);
  actor.draw(7.9,0,false);
  assert.ok(focus[0]>focus[1] && focus[2]>focus[0]);
  actor.hide();actor.dispose();
  assert.equal(restored,1);
  assert.deepEqual(scene.children,[truck]);
});

test('漫游只保留最近一次交付的选择，不借用其他周目的对白',()=>{
  const map=new Map();
  const store={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)};
  const state=createState(1);
  state.events.fired={E01:1,E21:420};
  state.events.lastChoices={E01:'C',E21:'B'};
  rememberDelivery(state,store);
  const first=deliveryMemories(store);
  assert.match(first.get('校门').quote,/加两个菜/);
  assert.equal(first.get('运动场').day,420);
  state.events.lastChoices={E01:'A'};
  rememberDelivery(state,store);
  const next=deliveryMemories(store);
  assert.equal(next.size,1);
  assert.notEqual(first.get('校门').quote,next.get('校门').quote);
});
test('操场按清场方案减少料垛，完成后不再出现',()=>{
  const s=createState(1);
  s.flags.E21_done=true;
  s.events.fired.E21=400;
  for(const [key,days] of [['A',5],['B',40],['C',0]]){
    s.flags.E21_choice=key;
    s.flags.yardClearDay=400+days;
    s.day=400;
    assert.equal(yardRemaining(s),days?1:0);
    if(days){
      s.day+=1;
      assert.ok(Math.abs(yardRemaining(s)-(days-1)/days)<1e-8);
    }
    s.day=400+days;
    assert.equal(yardRemaining(s),0);
  }
});
