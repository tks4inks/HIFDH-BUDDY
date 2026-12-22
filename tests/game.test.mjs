import test from 'node:test';import assert from 'node:assert/strict';
import {NONE,act,advance,read,view,without,LIMIT} from '../netlify/lib/game.mjs';
const A={u:'a',n:'Amina'},B={u:'b',n:'Bilal'},C={u:'c',n:'Celine'},copy=structuredClone,H=36e5;
const pick=i=>({b:1,q:'Q'+i,cue:{p:1,ask:[[1,2,3,4]],keys:['1:1']},o:['w','x','y'],r:1,why:'because'}),self=i=>({b:1,q:'S'+i,cue:{p:2},a:{ar:'نص'}});
const start=(o={})=>({do:'start',rows:3,days:3,label:'Pages 1–2',cols:['Recall','P','M','W','T'],q:Array.from({length:15},(_,i)=>i<3?self(i):pick(i)),...o});
const run=(g,...m)=>{for(const [w,b,t] of m){const r=act(copy(g),w,b,t);assert.notEqual(typeof r,'string',r);g=r}return g};
const fresh=()=>run(copy(NONE),[A,start(),1000]),id=g=>g.rounds[0].id;
/* One person plays one tile: opened at t, their own clock says ms, the answer arrives after lag. */
const play=(g,w,i,t,ms,right=true,lag=100)=>run(g,[w,{do:'open',id:id(g),i},t],[w,{do:'answer',id:id(g),i,ms,...(i<3?{ok:right}:{c:right?1:0})},t+ms+lag]);
const score=(g,w,now=9*H)=>view(g,w.u,now).rounds[0].p.find(p=>p.me).s;
test('the shortest right answer earns the most, whoever played first, and points settle later',()=>{
  let g=play(fresh(),A,5,2000,9000);assert.equal(score(g,A),300);
  g=play(g,B,5,20*H,4000);assert.equal(score(g,B),300);assert.equal(score(g,A),240);
  g=play(g,C,5,50*H,6000);assert.deepEqual([A,B,C].map(w=>score(g,w)),[180,300,240]);
});
test('network delay does not count, and a time longer than the server saw is not believed',()=>{
  let g=play(fresh(),A,5,2000,5000,true,50);g=play(g,B,5,2000,4000,true,90000);assert.equal(g.rounds[0].p[1].a[5].ms,4000);assert.equal(score(g,B),300);
  g=run(g,[C,{do:'open',id:id(g),i:5},H],[C,{do:'answer',id:id(g),i:5,c:1,ms:1e9},H+7000]);assert.equal(g.rounds[0].p[2].a[5].ms,7000);
});
test('equal times share the points, wrong answers earn nothing, however fast',()=>{let g=play(fresh(),A,4,2000,5010);g=play(g,B,4,3000,4990);g=play(g,C,4,3000,900,false);assert.deepEqual([A,B,C].map(w=>score(g,w)),[200,200,0])});
test('recall tiles pay in full without a prize for speed',()=>{let g=play(fresh(),A,2,2000,30000);g=play(g,B,2,3000,2000);assert.deepEqual([A,B].map(w=>score(g,w)),[300,300])});
test('questions, answers and times stay hidden until you have opened and answered',()=>{
  let g=play(fresh(),A,5,2000,5000);let v=JSON.stringify(view(g,'b',9000));assert.ok(!/Q5|because|"ms"/.test(v));assert.ok(!v.includes('"u"'));
  g=run(g,[B,{do:'open',id:id(g),i:5},9000]);v=JSON.stringify(view(g,'b',9500));assert.ok(v.includes('Q5'));assert.ok(!/because|"r":1|"ms"/.test(v));
  g=run(g,[B,{do:'answer',id:id(g),i:5,c:0,ms:400},9600]);const m=view(g,'b',9700).rounds[0].mine[5];assert.equal(m.q.r,1);assert.deepEqual(m.all.map(x=>x.n),['Amina','Bilal']);
});
test('one question at a time, one answer each, and time runs out',()=>{
  let g=run(fresh(),[A,{do:'open',id:id(fresh()),i:5},2000]);g=run(g,[A,{do:'open',id:id(g),i:6},2100]);assert.equal(g.rounds[0].p[0].a[6],undefined);assert.match(act(copy(g),A,{do:'answer',id:id(g),i:6,c:1},2200),/first/);
  assert.equal(run(g,[A,{do:'answer',id:id(g),i:5,c:1,ms:LIMIT*1000+2000},2000+LIMIT*1000+2500]).rounds[0].p[0].a[5].ok,false);assert.equal(advance(copy(g),2000+5*6e4),null);assert.equal(advance(copy(g),2000+11*6e4).rounds[0].p[0].a[5].ok,false);
  g=play(fresh(),A,5,2000,3000,false);g=run(g,[A,{do:'open',id:id(g),i:5},9000],[A,{do:'answer',id:id(g),i:5,c:1,ms:1000},9900]);assert.equal(score(g,A),0);
});
test('a round closes after its days or by its maker, and counts the win once',()=>{
  let g=play(play(fresh(),A,5,2000,5000),B,5,3000,2000);assert.match(act(copy(g),B,{do:'close',id:id(g)},9000),/started/);assert.equal(advance(copy(g),70*H),null);
  const e=advance(copy(g),73*H);assert.equal(e.wins.b.w,1);assert.equal(e.wins.a,undefined);assert.equal(e.rounds[0].q,undefined);assert.deepEqual(view(e,'a',73*H).rounds[0].p.map(p=>[p.n,p.s]),[['Bilal',300],['Amina',240]]);
  assert.equal(advance(copy(e),200*H),null);assert.match(act(copy(e),C,{do:'open',id:id(e),i:4},74*H),/over/);assert.equal(run(g,[A,{do:'close',id:id(g)},9000]).wins.b.w,1);
});
test('several rounds at once, at most five; an unplayed closed round disappears',()=>{let g=fresh();for(let i=1;i<5;i++)g=run(g,[B,start(),1000]);assert.equal(new Set(g.rounds.map(r=>r.id)).size,5);assert.match(act(copy(g),C,start(),2000),/5 open/);assert.equal(run(g,[A,{do:'close',id:id(g)},3000]).rounds.length,4)});
test('bad questions are refused, old game files are upgraded, deleted people are removed',()=>{
  assert.match(act(copy(NONE),A,start({q:[]}),0),/enough/);const evil=run(copy(NONE),[A,start({q:Array.from({length:15},()=>({...pick(1),x:'extra',cue:{p:1,ask:[['1;background:url(x)',2,3,4],[1,2,3,4]],keys:['1:1"><b>','2:3']}}))}),0]).rounds[0];assert.deepEqual(evil.q[0].cue.ask,[[1,2,3,4]]);assert.deepEqual(evil.q[0].cue.keys,['2:3']);assert.equal(evil.q[0].x,undefined);
  assert.deepEqual(read({ver:7,st:'board',wins:{a:{n:'Amina',w:2}},p:[]}),{ver:8,rounds:[],wins:{a:{n:'Amina',w:2}}});
  const g=without(play(play(fresh(),A,5,2000,5000),B,5,3000,2000),'b');assert.equal(g.rounds[0].p.length,1);assert.equal(without(g,'a').rounds.length,0);
});
