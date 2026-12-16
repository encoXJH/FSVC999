import test from 'node:test';
import assert from 'node:assert/strict';
import {opening,animateVoice} from '../src/game/lip-sync.js';

test('speech envelope follows decoded audio across silence and sample rates',()=>{
  for(const rate of [22050,48000]){
    const samples=new Float32Array(rate);
    samples.fill(.03,rate*.2,rate*.4);
    samples.fill(.17,rate*.6,rate*.8);
    const at=t=>opening(samples,rate,t);
    assert.ok(at(.3)>0 && at(.3)<at(.7));
    for(const t of [-1,0,.5,.9,1]) assert.equal(at(t),0);
  }
});

test('interrupting speech closes the jaw and cancels its frame',t=>{
  const pending=new Set(),values=[];
  globalThis.requestAnimationFrame=fn=>pending.add(fn) && fn;
  globalThis.cancelAnimationFrame=fn=>pending.delete(fn);
  t.after(()=>{delete globalThis.requestAnimationFrame;delete globalThis.cancelAnimationFrame;});
  const job={jaw:v=>values.push(v)};
  animateVoice(job,()=>1);
  assert.ok(values[0]>0);
  job.closeJaw();
  assert.equal(values.at(-1),0);
  assert.equal(pending.size,0);
});
