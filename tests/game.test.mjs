import test from 'node:test';import assert from 'node:assert/strict';
import {NONE,act,advance,seen,view,LIMIT} from '../netlify/lib/game.mjs';
const A={u:'a',n:'Amina'},B={u:'b',n:'Bilal'},C={u:'c',n:'Celine'},copy=structuredClone;
const pick=i=>({b:1,q:'Q'+i,cue:{p:1,ask:[[1,2,3,4]],keys:['1:1']},o:['w','x','y'],r:1,why:'because'}),self=i=>({b:1,q:'S'+i,cue:{p:2},a:{ar:'نص'}});
const start=(o={})=>({do:'start',rows:3,label:'Pages 1–2',cols:['Recall','P','M','W','T'],q:Array.from({length:15},(_,i)=>i<3?self(i):pick(i)),...o});
const run=(g,...m)=>{for(const [w,b,t] of m){const r=act(copy(g),w,b,t);assert.notEqual(typeof r,'string',r);g=r}return g};
const open=()=>run(copy(NONE),[A,start(),0],[B,{do:'join'},100],[C,{do:'join'},200]);
test('everyone answers, right ones score, the fastest earns more and picks next',()=>{
  let g=run(open(),[A,{do:'pick',i:5},1000]);assert.equal(g.st,'ask');assert.match(act(copy(g),{u:'z',n:'Z'},{do:'answer',i:5,c:1},1500),/Join/);
  g=run(g,[A,{do:'answer',i:5,c:1,ms:3000},5000],[B,{do:'answer',i:5,c:1,ms:2000},5500]);assert.equal(g.st,'ask');
  g=run(g,[C,{do:'answer',i:5,c:0},6000]);assert.equal(g.st,'show');assert.deepEqual(g.p.map(p=>p.s),[300,350,0]);assert.equal(g.turn,1);
  g=run(g,[C,{do:'next',i:5},7000]);assert.equal(g.st,'board');assert.match(act(copy(g),A,{do:'pick',i:6},8000),/Bilal's turn/);assert.match(act(copy(g),B,{do:'pick',i:5},8000),/gone/);assert.equal(act(copy(g),A,{do:'pick',i:6},7000+21000).st,'ask');
});
test('the right answer stays hidden until it is revealed, and ids never leave',()=>{
  const g=run(open(),[A,{do:'pick',i:5},1000],[A,{do:'answer',i:5,c:1},2000]);const v=JSON.stringify(view(g,'b',2000));assert.ok(!/"r":1|because/.test(v));assert.ok(!v.includes('"u"'));assert.equal(view(g,'a',2000).mine,1);
  assert.equal(view(run(g,[B,{do:'answer',i:5,c:1},2500],[C,{do:'answer',i:5,c:1},2600]),'b',3000).q.r,1);
});
test('time ends a question, and someone who left does not hold the others up',()=>{
  let g=run(open(),[A,{do:'pick',i:4},1000]);assert.equal(advance(copy(g),20000),null);assert.equal(advance(copy(g),1000+LIMIT*1000+3000).st,'show');
  g=run(g,[A,{do:'answer',i:4,c:1},30000]);assert.equal(g.st,'ask');g=seen(g,'b',30001);g=run(g,[B,{do:'answer',i:4,c:0},40500]);assert.equal(g.st,'show','Celine was last seen at 200');
});
test('recall cards are judged by the person, without a prize for speed',()=>{const g=run(open(),[A,{do:'pick',i:2},1000],[A,{do:'answer',i:2,ok:true},2000],[B,{do:'answer',i:2,ok:false},2100],[C,{do:'answer',i:2,ok:true},2200]);assert.deepEqual(g.p.map(p=>p.s),[300,0,300])});
test('the last tile ends the round and counts a win',()=>{let g=open(),t=1000;for(let i=0;i<15;i++){for(const w of [A,B,C])g=seen(g,w.u,t)||g;g=run(g,[[A,B,C][g.turn],{do:'pick',i},t]);for(const w of [A,B,C])g=run(g,[w,i<3?{do:'answer',i,ok:w==B}:{do:'answer',i,c:w==B?1:0},t+500]);g=run(g,[A,{do:'next',i},t+900]);t+=15000}
  assert.equal(g.st,'end');assert.equal(g.wins.b.w,1);assert.equal(g.p[1].s,3000+12*50);g=run(g,[C,start(),t]);assert.equal(g.st,'board');assert.equal(g.wins.b.w,1);assert.ok(g.ver>30)});
test('a running game cannot be replaced or ended by others, bad questions are refused',()=>{
  const g=open();assert.match(act(copy(g),B,start(),1000),/already/);assert.match(act(copy(g),B,{do:'end'},1000),/started/);assert.equal(act(copy(g),A,{do:'end'},1000).st,'end');
  assert.match(act(copy(NONE),A,start({q:[]}),0),/enough/);const evil=run(copy(NONE),[A,start({q:Array.from({length:15},()=>({...pick(1),x:'extra',cue:{p:1,ask:[['1;background:url(x)',2,3,4],[1,2,3,4]],keys:['1:1"><b>','2:3']}}))}),0]);assert.deepEqual(evil.q[0].cue.ask,[[1,2,3,4]]);assert.deepEqual(evil.q[0].cue.keys,['2:3']);assert.equal(evil.q[0].x,undefined);
});
