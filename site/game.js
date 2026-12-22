/* The group room: rounds that friends play when it suits them, the scores, the group's chat and its leaderboard.
   The person who starts a round makes its questions here from the app's own cards and quizzes; netlify/lib/game.mjs keeps the score. */
import * as P from './practice.js';
import * as chat from './chat.js';
import {deck,quiz,TOPICS} from './cards.js';
const $=(s,r=document)=>r.querySelector(s);
/* G: what the server last said. at: the round on screen. look: an answered tile being looked at. clk: this device's clock for the open question. */
let A,G=null,gid=null,at=null,look=null,clk=null,shift=0,drawn='',err='',busy=false,setup_=false,imgs={};
export const init=a=>{A=a};
const esc=s=>A.esc(s),plural=(n,w)=>`${n} ${w}${n==1?'':'s'}`,secs=ms=>ms==null?'no answer':`${(ms/1000).toFixed(1)} s`;
/* Question text comes from another member's device, so everything is escaped except the marks around a word. */
const safe=s=>esc(s||'').replace(/&lt;(\/?)mark&gt;/g,'<$1mark>');

/* ---------- making a round ---------- */
/* How hard each kind of question is, so the tiles go from easy to hard. */
const HARD={first:1,last:2,count:2,where:3,twin:5,next:1,finish:2,prev:4,mean:1,rev:3,gloss:1,which:2,gharib:4,explain:5,who:1,root:2,kind:2,same:3,ending:4,form:4,vary:5,has:2,rule:2,absent:4,times:5,longest:1,shortest:1,len:3,sum:4,theme:1,beat:2,opens:2,after:3,tafsir:4,ik:5,page:1,flow:2,place:4};
const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const order=(l,n)=>shuf(l).slice(0,n*3).sort((a,b)=>a.h-b.h).filter((x,i,a)=>a.length<=n||Math.floor(i*n/a.length)!=Math.floor((i-1)*n/a.length)).slice(0,n).map(x=>x.q);
async function makeRound(bs,label,topics,rows,days){
  const [ds,wd]=await Promise.all([Promise.all(bs.map(A.load)),A.loadWords(bs)]);
  const cards=ds.flatMap(d=>deck(d,wd).filter(c=>['page','flow','place'].includes(c.kind)&&(c.a.ar||c.a.big)).map(c=>({h:HARD[c.kind],q:{b:d.b,q:c.q,ar:c.ar,en:c.en,cue:c.cue,a:c.a}})));
  const cols=[['Recall',order(cards,rows)],...topics.map(t=>[TOPICS[t],order(quiz(ds,rows*3,{wd,topic:t}).qs.map(q=>({h:HARD[q.type]||3,q:{b:q.d.b,q:q.q,ar:q.ar,en:q.en,cue:q.cue,hide:q.hide,o:q.o,r:q.r,rtl:q.rtl,why:q.why}})),rows)])];
  return{do:'start',label,rows,days,cols:cols.map(c=>c[0]),q:cols.flatMap(c=>Array.from({length:rows},(_,i)=>c[1][i]||null))};
}

/* ---------- the room ---------- */
const PICK=['page','recite','meaning','words','tafsir','grammar','tajwid','length'];let topics=['recite','meaning','words','tafsir'],rows=3,scope='today',days=3;
export async function room(g){
  if(gid!=g.id){G=null;at=look=clk=null;setup_=false}
  gid=g.id;err='';drawn='';
  A.main.innerHTML=`<div class="room"><div class="stage"><p class="meta"><a href="#/g">Groups</a></p><h1>${esc(g.name)}</h1><div id="game" class="gm"><p class="wait">Opening the room…</p></div></div><div id="dock"></div>
  <section class="under"><h2>Group leaderboard</h2><div style="margin:1rem 0">${A.bySeg()}</div><div id="board"><p class="wait">Loading…</p></div></section></div>`;
  chat.g.on=true;chat.g.take=take;chat.g.ver='';
  await chat.open(g,innerWidth>=1000||(chat.inRoom()==g.id&&!!$('#chat.open')));
}
export const leave=()=>{chat.g.on=false};
const round=()=>G?.rounds.find(r=>r.id==at);
export const playing=()=>{const r=chat.g.on&&round();return !!r&&!r.closed&&!!(r.cur||look!=null||Object.keys(r.mine).length<r.total)};
function take(g){
  if(G&&g.ver<G.ver)return;G=g;chat.g.ver=g.ver;shift=g.now-Date.now();
  if(at&&!round())at=null;const c=round()?.cur;
  if(!c){if(clk?.sent&&round()?.mine[clk.sent.i])look=clk.sent.i;clk=null}else if(clk?.k!=at+'|'+c.i)start(c);
  A.practising();draw();
}
/* The clock starts when the question, with its page photo, is on this screen. It is kept on the device, so a reload does not restart it. */
const CK='safha.clock';
function start(c){
  const k=at+'|'+c.i;let old=null;try{old=JSON.parse(localStorage.getItem(CK)||'null')}catch{}
  clk={k,from:old?.k==k?old.from:null,stop:null,open:false};look=null;if(clk.from)return;
  const mine=clk,go=()=>{if(clk!=mine||mine.from)return;mine.from=Date.now();try{localStorage.setItem(CK,JSON.stringify({k,from:mine.from}))}catch{}P.touch();drawn='';draw()};
  const wait=new Promise(r=>setTimeout(r,8e3));
  Promise.race([wait,A.load(c.q.b).then(d=>{imgs[c.q.b]=d;const i=new Image();i.src=`pages/${String(c.q.cue.p).padStart(3,'0')}.webp`;return i.decode()}).catch(()=>wait)]).then(go);
}
async function move(b,tries=1){
  if(busy)return false;busy=true;err='';let ok=false;
  for(let i=0;i<tries&&!ok;i++){try{await chat.act(b);ok=true;err=''}catch(e){const net=!e.message||e instanceof TypeError||/try again|answer/i.test(e.message);err=net?tries>1&&i<tries-1?'The connection is slow. Your time is saved, sending again…':'No connection. Try again.':e.message;show();if(!net)break;if(i<tries-1)await new Promise(r=>setTimeout(r,1500*(i+1)))}}
  busy=false;show();return ok;
}
const show=()=>{const n=$('#gerr');if(n)n.textContent=err};
/* The time is fixed at the moment of the tap; how long it takes to reach the server does not matter. */
function answer(x){const c=round()?.cur;if(!c||clk.sent)return;clk.stop??=Date.now();clk.sent={do:'answer',id:at,i:c.i,ms:clk.from?clk.stop-clk.from:undefined,...x};send()}
async function send(){const m=clk?.sent;if(!m)return;const k=m.i,q=round()?.cur?.q;if(await move(m,6)){look=k;try{localStorage.removeItem(CK)}catch{}P.count(q&&!q.a&&round()?.mine[k]?.ok?'r':'c');drawn='';draw()}else{drawn='';draw()}}

const left=t=>{const h=(t-Date.now()-shift)/36e5;return h>=36?`${Math.round(h/24)} days left`:h>=2?`${Math.round(h)} hours left`:h>0?'less than 2 hours left':'closing'};
const scores=r=>r.p.length?`<ul class="sc">${r.p.map(p=>`<li class="${p.me?'me':''}"><b dir="auto">${esc(p.n)}</b><span class="pt">${p.s}</span><span class="note">${p.k==r.total?'finished':`${p.k} of ${r.total} played`}${p.on&&!p.me&&p.k<r.total?', playing now':''}</span></li>`).join('')}</ul>`:'<p class="note" style="margin:.5rem 0 1rem">Nobody has played yet.</p>';
const wins=()=>G.wins.length?`<p class="note">Rounds won: ${G.wins.map(w=>`${esc(w.n)} ${w.w}`).join(', ')}</p>`:'';
function lobby(){
  const open=G.rounds.filter(r=>!r.closed),past=G.rounds.filter(r=>r.closed).sort((a,b)=>b.closed-a.closed);
  return `${open.length?`<h2>Open rounds</h2><ul class="rounds">${open.map(r=>{const k=Object.keys(r.mine).length;return `<li class="box stack"><div class="row between"><h3>${esc(r.label)}</h3><span class="note">${left(r.end)}</span></div><p class="note">Started by ${r.own?'you':esc(r.by)}. ${plural(r.total,'tile')}.</p>${scores(r)}<div class="row"><button class="${k<r.total?'pri':''}" data-round="${r.id}">${!k&&!r.cur?'Play':k<r.total?`Go on, ${r.total-k} left`:'See your answers'}</button>${r.own?`<button class="quiet" data-shut="${r.id}">Close the round</button>`:''}</div></li>`}).join('')}</ul>`:''}
  ${open.length&&!setup_?`<div class="row" style="margin-top:1.2rem"><button data-new>Start another round</button></div>`:`<div style="margin-top:${open.length?1.2:0}rem">${setup()}</div>`}
  ${past.length?`<h2 style="margin-top:2rem">Finished rounds</h2><ul class="list" style="margin-top:.6rem">${past.map(r=>{const w=r.p.filter(p=>p.s==r.p[0].s);return `<li><b>${esc(r.label)}</b><p>${r.p.map(p=>`${esc(p.n)} ${p.s}`).join(', ')}</p><p class="note">${r.p.length<2?'Only one person played.':`${w.map(p=>p.me?'You':esc(p.n)).join(' and ')} won.`}</p></li>`}).join('')}</ul>${wins()}`:wins()}`;
}
function setup(){
  const b=A.today(),h=A.pile(b),opt=(v,t)=>`<option value="${v}" ${scope==v?'selected':''}>${t}</option>`,radio=(n,l,cur)=>`<div class="chips">${l.map(([v,t])=>`<label><input type="radio" name="${n}" value="${v}" ${cur==v?'checked':''}><span>${t}</span></label>`).join('')}</div>`;
  return `<form id="mkgame" class="box stack"><h2>Start a round</h2><p>Everyone gets the same questions and plays when it suits them. Your clock starts when a question shows on your screen. The shortest right answer earns the most, whoever plays first.</p>
  <label class="fl">Pages <select name="scope">${opt('today',`Today's pages, ${A.pp(b)}`)}${opt('hizb',`Ten pages, ${2*h.b[0]-1}–${2*h.b.at(-1)}`)}${A.IX.piles.map(j=>opt('j'+j.n,`Juz ${j.n}`)).join('')}</select></label>
  <fieldset><legend>Recall, and four more topics</legend><div class="chips">${PICK.map(t=>`<label><input type="checkbox" name="t" value="${t}" ${topics.includes(t)?'checked':''}><span>${TOPICS[t]}</span></label>`).join('')}</div></fieldset>
  <fieldset><legend>Length</legend>${radio('rows',[[3,'15 tiles, about 8 minutes'],[5,'25 tiles, about 14 minutes']],rows)}</fieldset>
  <fieldset><legend>Open for</legend>${radio('days',[[1,'1 day'],[3,'3 days'],[7,'7 days']],days)}</fieldset>
  <button class="pri">Start the round</button></form>`;
}
function board(r){
  const k=Object.keys(r.mine).length;
  return `<p class="lead">${k==r.total?'You have played every tile. Your points can still change until the round closes.':k?'Pick your next tile.':'Pick any tile to begin. Your clock starts when the question shows.'}</p><div class="grid">${r.cols.map((c,x)=>`<div class="col"><p>${esc(c)}</p>${Array.from({length:r.rows},(_,y)=>{const i=x*r.rows+y,m=r.mine[i],v=(y+1)*100;return r.gone.includes(i)?'<button disabled class="gone"></button>':m?`<button class="${m.ok?'won':'lost'}" data-look="${i}" aria-label="${esc(c)} for ${v}: ${m.ok?`right, ${m.pts} points`:'missed'}. See the answer">${m.ok?'+'+m.pts:'0'}</button>`:`<button data-tile="${i}" aria-label="${esc(c)} for ${v}">${v}</button>`}).join('')}</div>`).join('')}</div>`;
}
const place=n=>n==1?'shortest':n==2?'2nd shortest':n==3?'3rd shortest':`${n}th shortest`;
function question(r,i,q,m){
  const live=!m,sent=live&&clk?.sent,peek=!!m||(q.a&&(clk?.open||sent)),d=imgs[q.b],ready=!live||clk?.from;
  if(!ready)return `<div class="ghead"><p><b>${esc(r.cols[Math.floor(i/r.rows)])} for ${(i%r.rows+1)*100}</b></p></div><p class="wait">Getting the question ready. Your clock has not started.</p>`;
  const cue=d?A.cuePage(d,peek?q.cue:{p:q.cue.p,...(q.hide?{}:{ask:q.cue.ask,show:q.cue.show,secret:q.cue.secret})},peek):'<div class="pg blank"></div>';
  const ans=q.a&&peek?`<div class="ans">${q.a.big?`<p class="big">${esc(q.a.big)}</p>`:''}${q.a.ar?`<p class="ar" dir="rtl" lang="ar">${safe(q.a.ar)}</p>`:''}${q.a.en?`<p class="lead">${esc(q.a.en)}</p>`:''}${q.a.ref?`<p class="note">${esc(q.a.ref)}</p>`:''}</div>`:'';
  const res=!m?'':m.ok?`<b class="good-t">Right. +${m.pts}</b>${q.a?'':` ${secs(m.ms)}${m.of>1?`, the ${place(m.rank)} so far`:''}.`} `:`<b class="miss-t">${m.ms==null?'Time ran out.':'Not this time.'}</b> `;
  return `<div class="ghead"><p><b>${esc(r.cols[Math.floor(i/r.rows)])} for ${(i%r.rows+1)*100}</b></p>${live?'<p id="clock" class="clock" role="timer"></p>':''}</div>${live?'<progress id="cbar" max="1" value="1" aria-hidden="true"></progress>':''}
  <div class="gq"><div class="stack"><h2>${esc(q.q)}</h2>${q.ar?`<p class="ar" dir="rtl" lang="ar">${safe(q.ar)}</p>`:''}${q.en?`<p class="lead">${esc(q.en)}</p>`:''}
  ${q.o?`<div class="opts">${q.o.map((o,j)=>`<button class="opt ${m?j==q.r?'right':j==m.c?'wrong':'':sent&&sent.c==j?'mine':''}" ${m||sent?'disabled':''} ${q.rtl?'dir="rtl" lang="ar"':''} data-ans="${j}"><span>${safe(o)}</span></button>`).join('')}</div>`:''}
  ${ans}${q.a&&live&&!sent?clk.open?'<div class="row"><button class="miss" data-self="0">Missed it</button><button class="good" data-self="1">I had it</button></div>':'<p>Recite or say the answer first, without rushing. Speed earns nothing extra here.</p><div><button class="pri" data-peek>Show the answer</button></div>':''}
  ${sent?busy?'<p class="note">Sending your answer…</p>':'<div><button class="pri" data-resend>Send my answer again</button></div>':''}
  ${m?`<p>${res}${esc(q.why||'')}</p>${m.all.length>1?`<ol class="times">${m.all.map(p=>`<li class="${p.me?'me':''}"><span dir="auto">${p.me?'You':esc(p.n)}</span><span>${q.a?p.ok?'had it':'missed it':p.ok?secs(p.ms):p.ms==null?'no answer':'wrong'}</span><b>+${p.pts}</b></li>`).join('')}</ol>`:''}<div><button class="pri" data-back>${Object.keys(r.mine).length<r.total?'Next tile':'Back to the board'}</button></div>`:''}</div>${cue}</div>`;
}
function draw(){
  const el=$('#game');if(!el||!G)return;const r=round(),c=r?.cur,m=look!=null&&r?.mine?.[look];
  /* While a question is open, news about other players must not redraw it. */
  const key=!r?'L'+G.ver+setup_:c?['Q',at,c.i,clk?.from,clk?.open,!!clk?.sent,busy,!!imgs[c.q.b]].join():m?['A',G.ver,at,look,!!imgs[m.q.b]].join():['B',at,G.ver].join();
  if(key==drawn||(!r&&$('#mkgame')?.contains(document.activeElement)))return;drawn=key;
  const q=c?.q||m?.q;if(q&&!imgs[q.b])A.load(q.b).then(d=>{imgs[q.b]=d;draw()}).catch(()=>{});
  el.innerHTML=(!r?lobby():r.closed?`<h2>${esc(r.label)}</h2><p>This round is closed.</p><button data-out>All rounds</button>`:`<div class="row between"><p><b>${esc(r.label)}</b> <span class="note">${left(r.end)}</span></p>${c?'':'<button class="quiet" data-out>All rounds</button>'}</div>${c?'':scores(r)}<div class="play">${c?question(r,c.i,c.q):m?question(r,look,m.q,m):board(r)}</div>`)+`<p id="gerr" class="err" role="status">${esc(err)}</p>`;
  clock();
}
function clock(){
  const c=round()?.cur,n=$('#clock');if(!c||!n||!clk?.from)return;
  const t=c.lim-((clk.stop||Date.now())-clk.from)/1000;n.textContent=`${Math.max(0,Math.ceil(t))} s`;$('#cbar').value=Math.max(0,t/c.lim);
  if(t<=0&&!clk.sent)answer({out:true});
}
setInterval(()=>{if(chat.g.on)clock()},200);
const top=()=>$('#game')?.scrollIntoView({block:'start'});
document.addEventListener('click',async e=>{
  const t=e.target.closest('#game button');if(!t)return;const d=t.dataset;
  if(d.tile){t.disabled=true;if(!await move({do:'open',id:at,i:+d.tile}))t.disabled=false;top()}
  else if(d.ans){t.classList.add('mine');answer({c:+d.ans})}
  else if('peek'in d){clk.stop=Date.now();clk.open=true;draw()}
  else if(d.self)answer({ok:d.self=='1'});
  else if('resend'in d)send();
  else if(d.look){look=+d.look;draw();top()}
  else if('back'in d){look=null;drawn='';draw();A.practising();top()}
  else if(d.round){at=d.round;look=null;const c=round()?.cur;if(c)start(c);A.practising();drawn='';draw();top()}
  else if('out'in d){at=look=null;drawn='';draw();A.practising()}
  else if('new'in d){setup_=true;draw()}
  else if(d.shut){if(t.dataset.sure)move({do:'close',id:d.shut});else{t.dataset.sure=1;t.textContent='Press again to close it for everyone';setTimeout(()=>{delete t.dataset.sure;t.textContent='Close the round'},5e3)}}
});
document.addEventListener('change',e=>{if(e.target.name=='t'&&e.target.closest('#mkgame')){const on=[...document.querySelectorAll('#mkgame [name=t]:checked')];if(on.length>4)on.find(x=>x!=e.target).checked=false}});
document.addEventListener('submit',async e=>{
  if(e.target.id!='mkgame')return;e.preventDefault();const f=new FormData(e.target),b=e.target.querySelector('.pri');
  topics=f.getAll('t');rows=+f.get('rows');days=+f.get('days');scope=f.get('scope');if(topics.length!=4){err='Choose four topics.';return show()}
  b.disabled=true;b.textContent='Making the questions…';b.focus();b.blur();
  const had=new Set(G.rounds.map(r=>r.id));let made=false;
  try{const j=scope[0]=='j'&&A.IX.piles.find(x=>x.n==scope.slice(1)),bs=j?j.h.flatMap(h=>h.b):scope=='hizb'?A.pile(A.today()).b:[A.today()],label=j?`Juz ${j.n}`:`Pages ${2*bs[0]-1}–${2*bs.at(-1)}`;
    made=await move(await makeRound(bs,label,topics,rows,days));if(made)chat.send(`I started a round on ${label}. It is open for ${plural(days,'day')}, so play when it suits you.`)}catch{err='The questions did not load. Check your connection and try again.';show()}
  if(made){const r=G.rounds.find(r=>!had.has(r.id)&&r.own);setup_=false;at=r?.id||null;drawn='';draw();top()}else{b.disabled=false;b.textContent='Start the round'}
});
