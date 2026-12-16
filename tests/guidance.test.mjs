import test from 'node:test';
import assert from 'node:assert/strict';
import { guidanceLevel, recordStall, dispatchSignal } from '../src/game/guidance.js';

test('经营难度按日期分段，短章不受设置影响', () => {
  assert.deepEqual([1,30,31,100,101,999].map(d => guidanceLevel('standard',d)), ['full','full','trade','trade','stall','stall']);
  assert.equal(guidanceLevel('experience',999),'full');
  assert.equal(guidanceLevel('challenge',1),'off');
  assert.equal(guidanceLevel('challenge',1,true),'full');
  assert.equal(dispatchSignal('off','earth',12),null);
  assert.equal(dispatchSignal('trade','earth',0),'earth');
});

test('连续七天无进展才预警，进场补齐或开工后清零', () => {
  const s = {stats:{wuDone:5}};
  const signal = () => dispatchSignal('stall','earth',s.stats.dispatchStall);
  for(let i=0;i<6;i++) recordStall(s,5,true);
  assert.equal(signal(),null);
  recordStall(s,5,true);
  assert.equal(signal(),'stall');
  assert.equal(dispatchSignal('stall',null,7),null);
  recordStall(s,5,false);
  assert.equal(s.stats.dispatchStall,0);
  recordStall(s,5,true);
  recordStall(s,4,true);
  assert.equal(s.stats.dispatchStall,0);
});
