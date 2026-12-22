import test from 'node:test';import assert from 'node:assert/strict';
import {streak,points,later,addDays} from '../site/rules.js';
const run=(from,n)=>Array.from({length:n},(_,i)=>addDays(from,i));
test('streak counts days in a row and ends the day after tomorrow without rest days',()=>{assert.deepEqual(streak(run('2027-02-26',4)),{n:4,best:4,rests:0,until:'2027-03-02'})});
test('a missed day without a rest day starts again',()=>{const s=streak([...run('2027-01-01',3),...run('2027-01-05',2)]);assert.equal(s.n,2);assert.equal(s.best,3)});
test('seven days earn a rest day, which covers one missed day',()=>{const s=streak([...run('2027-01-01',7),'2027-01-09']);assert.equal(s.n,8);assert.equal(s.rests,0);assert.equal(streak(run('2027-01-01',7)).until,'2027-01-09');assert.equal(streak([...run('2027-01-01',7),'2027-01-10']).n,1)});
test('no more than two rest days are kept',()=>assert.equal(streak(run('2027-01-01',30)).rests,2));
test('points stop growing after 30 minutes and 200 answer points',()=>{assert.equal(points({seconds:14400,cards:9000,correct:900,met:true}),550);assert.equal(points({seconds:600,cards:5,correct:2,met:false}),111)});
test('the later grading of a card wins',()=>{assert.deepEqual(later([3,'2027-01-08',100],[0,'2027-01-01',200]),[0,'2027-01-01',200]);assert.deepEqual(later([3,'2027-01-08',300],[0,'2027-01-01',200]),[3,'2027-01-08',300])});
