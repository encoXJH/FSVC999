import test from 'node:test';
import assert from 'node:assert/strict';
import {crewMotion, walkingHeading} from '../src/game/crew-motion.js';

test('crew gestures follow the work front clock and settle between signals',()=>{
  const at=t=>crewMotion(0,t,0,0);
  assert.ok(at(.3).blink<.1 && at(.5).blink===1);
  assert.ok(at(2.71).call>.9 && at(7).call===0);
  assert.ok(at(2).upper<-1.5 && at(7).upper>-.2);
  assert.ok(crewMotion(1,0,0,0).pitch>.5);
  assert.equal(crewMotion(1,0,0,0).call,0);
  assert.notEqual(crewMotion(0,2,.25,0).yaw,at(2).yaw);
  for(let role=0;role<3;role++){
    const edge=8-role*2.23;
    const before=crewMotion(role,edge-.00001,0,1);
    const after=crewMotion(role,edge+.00001,0,1);
    for(const key in before) assert.ok(Math.abs(before[key]-after[key])<.001,key);
  }
});

test('walking turns ease through both endpoints and anticipate reversal',()=>{
  for(const end of [Math.PI/2,Math.PI*1.5]){
    assert.ok(Math.abs(walkingHeading(end))<1e-10);
    assert.ok(walkingHeading(end-.09)*walkingHeading(end+.09)<0);
  }
  for(let i=1;i<=630;i++)
    assert.ok(Math.abs(walkingHeading(i/100)-walkingHeading((i-1)/100))<.076);
});
