import test from 'node:test';
import assert from 'node:assert/strict';
import {STEPS,stepsFor,mix} from '../site/steps.js';
import {GOALS} from '../site/rules.js';
test('the steps of every goal add up to the goal',()=>{
  for(const g of GOALS)for(const b of [1,2]){const {ks,len}=stepsFor(g,b);assert.equal(ks.length*len,g*60);assert.equal(new Set(ks).size,ks.length);assert.ok(ks.every(k=>STEPS[k]));assert.ok(len>=300)}
});
test('20 minutes is four five-minute steps, and 15 takes story and test in turn',()=>{
  assert.deepEqual(stepsFor(20,1),{ks:['recite','recall','understand','test'],len:300});
  assert.equal(stepsFor(15,1).ks[2],'understand');assert.equal(stepsFor(15,2).ks[2],'test');
});
test('a recall step serves due cards first, then new kinds in turn, and loses none',()=>{
  const c=[['a',1],['a',1],['b',1],['a',0],['b',2],['a',1]].map(([kind,r],i)=>({kind,r,i})),m=mix(c,x=>x.r);
  assert.deepEqual(m.map(x=>x.i),[3,0,2,1,5,4]);
});
