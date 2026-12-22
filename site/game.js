/* The group room: a live board of topics and points, the scores, the group's chat and its leaderboard.
   The person who starts a round makes its questions here from the app's own cards and quizzes; netlify/lib/game.mjs keeps the score. */
import * as P from './practice.js';
import * as chat from './chat.js';
import {deck,quiz,TOPICS} from './cards.js';
const $=(s,r=document)=>r.querySelector(s);
let A,G=null,gid=null,shift=0,drawn='',shown=0,err='',opened=false,busy=false,counted='',imgs={};
export const init=a=>{A=a};
const esc=s=>A.esc(s),plural=(n,w)=>`${n} ${w}${n==1?'':'s'}`;
/* Question text comes from another member's device, so everything is escaped except the marks around a word. */
const safe=s=>esc(s||'').replace(/&lt;(\/?)mark&gt;/g,'<$1mark>');

/* ---------- making a round ---------- */
/* How hard each kind of question is, so the tiles go from easy to hard. */
const HARD={first:1,last:2,count:2,where:3,twin:5,next:1,finish:2,prev:4,mean:1,rev:3,gloss:1,which:2,gharib:4,explain:5,who:1,root:2,kind:2,same:3,ending:4,form:4,vary:5,has:2,rule:2,absent:4,times:5,longest:1,shortest:1,len:3,sum:4,theme:1,beat:2,opens:2,after:3,tafsir:4,ik:5,page:1,flow:2,place:4};
const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const order=(l,n)=>shuf(l).slice(0,n*3).sort((a,b)=>a.h-b.h).filter((x,i,a)=>a.length<=n||Math.floor(i*n/a.length)!=Math.floor((i-1)*n/a.length)).slice(0,n).map(x=>x.q);
async function makeRound(bs,label,topics,rows){
  const [ds,wd]=await Promise.all([Promise.all(bs.map(A.load)),A.loadWords(bs)]);
  const cards=ds.flatMap(d=>deck(d,wd).filter(c=>['page','flow','place'].includes(c.kind)&&(c.a.ar||c.a.big)).map(c=>({h:HARD[c.kind],q:{b:d.b,q:c.q,ar:c.ar,en:c.en,cue:c.cue,a:c.a}})));
  const cols=[['Recall',order(cards,rows)],...topics.map(t=>[TOPICS[t],order(quiz(ds,rows*3,{wd,topic:t}).qs.map(q=>({h:HARD[q.type]||3,q:{b:q.d.b,q:q.q,ar:q.ar,en:q.en,cue:q.cue,hide:q.hide,o:q.o,r:q.r,rtl:q.rtl,why:q.why}})),rows)])];
  return{do:'start',label,rows,cols:cols.map(c=>c[0]),q:cols.flatMap(c=>Array.from({length:rows},(_,i)=>c[1][i]||null))};
}

/* ---------- the room ---------- */
const PICK=['page','recite','meaning','words','tafsir','grammar','tajwid','length'];let topics=['recite','meaning','words','tafsir'],rows=3,scope='today';
export async function room(g){
  if(gid!=g.id){G=null;drawn='';opened=false;chat.g.ver=''}
  gid=g.id;err='';drawn='';
  A.main.innerHTML=`<div class="room"><div class="stage"><p class="meta"><a href="#/g">Groups</a></p><h1>${esc(g.name)}</h1><div id="game" class="gm" aria-live="off"><p class="wait">Opening the room…</p></div></div><div id="dock"></div>
  <section class="under"><h2>Group leaderboard</h2><div style="margin:1rem 0">${A.bySeg()}</div><div id="board"><p class="wait">Loading…</p></div></section></div>`;
  chat.g.on=true;chat.g.take=take;chat.g.fast=()=>!!G&&['board','ask','show'].includes(G.st);chat.g.ver='';
  await chat.open(g,innerWidth>=1000||(chat.inRoom()==g.id&&!!$('#chat.open')));
}
export const leave=()=>{chat.g.on=false};
const mine=()=>G?.p?.find(p=>p.me),running=()=>G&&['board','ask','show'].includes(G.st);
function take(g){
  if(G&&g.ver<G.ver&&g.id==G.id)return;
  const was=G;G=g;chat.g.ver=g.ver;if(g.now)shift=g.now-Date.now();
  if(was&&was.st!='ask'&&g.st=='ask'||(!was&&g.st=='ask'))shown=0;
  if(g.st=='show'&&mine()?.ok!==undefined){const k=g.id+g.i;if(counted!=k){counted=k;P.count(g.q.a?'c':mine().ok?'r':'c')}}
  A.practising();draw();
}
export const playing=()=>chat.g.on&&running()&&!!mine();
async function move(b){if(busy)return;busy=true;err='';try{await chat.act(b)}catch(e){err=e instanceof TypeError?'No connection. Try again.':e.message}busy=false;const n=$('#gerr');if(n)n.textContent=err;chat.refresh()}

const scores=()=>{const top=Math.max(1,...G.p.map(p=>p.s));return `<ul class="sc">${G.p.map((p,i)=>[p,i]).sort((a,b)=>b[0].s-a[0].s).map(([p,i])=>`<li class="${p.me?'me':''} ${p.on?'':'off'}"><b dir="auto">${esc(p.n)}</b><span class="pt">${p.s}</span><span class="note">${G.st=='show'?p.ok===undefined?'no answer':p.ok?`right, +${p.pts}${p.fast?' fastest':''}`:'not this time':G.st=='ask'?p.in?'answered':'thinking…':!p.on?'away':G.st=='board'&&i==G.turn?'picks next':''}</span></li>`).join('')}</ul>`};
const wins=()=>G.wins?.length?`<p class="note">Rounds won: ${G.wins.map(w=>`${esc(w.n)} ${w.w}`).join(', ')}</p>`:'';
function setup(){
  const b=A.today(),h=A.pile(b),opt=(v,t)=>`<option value="${v}" ${scope==v?'selected':''}>${t}</option>`;
  return `<form id="mkgame" class="box stack"><h2>${G.st=='end'?'Play another round':'Start a round'}</h2><p>Everyone answers the same questions at the same time. One friend picks a tile, a right answer earns its points, and the fastest earns 50 more.</p>
  <label class="fl">Pages <select name="scope">${opt('today',`Today's pages, ${A.pp(b)}`)}${opt('hizb',`Ten pages, ${2*h.b[0]-1}–${2*h.b.at(-1)}`)}${A.IX.piles.map(j=>opt('j'+j.n,`Juz ${j.n}`)).join('')}</select></label>
  <fieldset><legend>Recall, and four more topics</legend><div class="chips">${PICK.map(t=>`<label><input type="checkbox" name="t" value="${t}" ${topics.includes(t)?'checked':''}><span>${TOPICS[t]}</span></label>`).join('')}</div></fieldset>
  <fieldset><legend>Length</legend><div class="chips">${[[3,'15 tiles, about 10 minutes'],[5,'25 tiles, about 18 minutes']].map(([n,t])=>`<label><input type="radio" name="rows" value="${n}" ${rows==n?'checked':''}><span>${t}</span></label>`).join('')}</div></fieldset>
  <button class="pri">Start the round</button></form>`;
}
function board(){
  const turn=G.p[G.turn],my=turn?.me,late=Date.now()+shift-G.t>2e4,can=mine()&&(my||late||!turn?.on);
  return `<p class="lead" id="turn">${my?'Your turn. Pick a tile.':turn?.on&&!late?`${esc(turn.n)} is picking a tile.`:'Anyone can pick the next tile.'}</p><div class="grid" style="--rows:${G.rows}">${G.cols.map((c,x)=>`<div class="col"><p>${esc(c)}</p>${Array.from({length:G.rows},(_,y)=>{const i=x*G.rows+y,gone=G.done.includes(i)||G.gone.includes(i);return `<button data-tile="${i}" ${gone||!can?'disabled':''} class="${gone?'gone':''}" aria-label="${esc(c)} for ${(y+1)*100}">${gone?'':(y+1)*100}</button>`}).join('')}</div>`).join('')}</div>`;
}
function question(){
  const q=G.q,open=G.st=='show',me=mine(),d=imgs[q.b],done=me?.in||open,peek=open||(q.a&&(opened||done)),cue=d?A.cuePage(d,open||peek?q.cue:{p:q.cue.p,...(q.hide?{}:{ask:q.cue.ask,show:q.cue.show,secret:q.cue.secret})},peek):'<div class="pg blank"></div>';
  const ans=q.a&&peek?`<div class="ans">${q.a.big?`<p class="big">${esc(q.a.big)}</p>`:''}${q.a.ar?`<p class="ar" dir="rtl" lang="ar">${safe(q.a.ar)}</p>`:''}${q.a.en?`<p class="lead">${esc(q.a.en)}</p>`:''}${q.a.ref?`<p class="note">${esc(q.a.ref)}</p>`:''}</div>`:'';
  const res=me?.ok===undefined?'':me.ok?`<b class="good-t">Right. +${me.pts}</b> `:'<b class="miss-t">Not this time.</b> ';
  return `<div class="ghead"><p><b>${esc(G.cols[Math.floor(G.i/G.rows)])} for ${G.pts}</b></p><p id="clock" class="clock" role="timer"></p></div><progress id="cbar" max="1" value="1" aria-hidden="true"></progress>
  <div class="gq"><div class="stack"><h2>${esc(q.q)}</h2>${q.ar?`<p class="ar" dir="rtl" lang="ar">${safe(q.ar)}</p>`:''}${q.en?`<p class="lead">${esc(q.en)}</p>`:''}
  ${q.o?`<div class="opts">${q.o.map((o,i)=>`<button class="opt ${open?i==q.r?'right':i==G.mine?'wrong':'':i==G.mine?'mine':''}" ${done||!me?'disabled':''} ${q.rtl?'dir="rtl" lang="ar"':''} data-ans="${i}"><span>${safe(o)}</span></button>`).join('')}</div>`:''}
  ${ans}${q.a&&!done&&me?opened?'<div class="row"><button class="miss" data-self="0">Missed it</button><button class="good" data-self="1">I had it</button></div>':'<p>Recite or say the answer first. Then check yourself.</p><div><button class="pri" data-peek>Show the answer</button></div>':''}
  ${open?`<p>${res}${esc(q.why||'')}</p><div><button class="pri" data-gnext>Back to the board</button></div>`:done&&!open?'<p class="note">Waiting for the others.</p>':''}</div>${cue}</div>`;
}
function draw(){
  const el=$('#game');if(!el||!G)return;const me=mine();
  const key=[G.id,G.st,G.i,me?.in,!!me,opened,G.st=='board'?[G.done.length,G.turn,G.p[G.turn]?.on]:'',G.i!=null&&!!imgs[G.q?.b],G.wins?.length].join();
  if(key==drawn){const s=$('.sc',el);if(s)s.outerHTML=scores();return}
  drawn=key;
  if(G.st!='ask')opened=false;
  if(G.q&&!imgs[G.q.b])A.load(G.q.b).then(d=>{imgs[d.b]=d;draw()}).catch(()=>{});
  const over=G.st=='end',best=[...G.p||[]].sort((a,b)=>b.s-a.s),first=best.filter(p=>p.s==best[0].s);
  el.innerHTML=(G.st=='none'?setup()+wins():over?`<div class="stack"><h2>${!best[0].s?'The round is over':first.some(p=>p.me)&&first.length==1?'You won this round':`${first.map(p=>esc(p.n)).join(' and ')} won this round`}</h2>${scores()}${wins()}</div><div style="margin-top:1.5rem">${setup()}</div>`
  :`<p class="note">${esc(G.label)}</p>${scores()}${me?'':'<div class="row" style="margin:.8rem 0"><button class="pri" data-gjoin>Join this round</button></div>'}<div class="play">${G.st=='board'?board():question()}</div>${G.p[0].me||!G.p[0].on?'<p style="margin-top:1rem"><button class="quiet" data-gend>End this round</button></p>':''}`)+`<p id="gerr" class="err" role="status">${esc(err)}</p>`;
  if(G.st=='ask'&&!shown){shown=Date.now();$('.play',el).scrollIntoView({block:'nearest'})}
  clock();
}
function clock(){
  const c=$('#clock');if(G?.st=='board'){const t=Date.now()+shift-G.t;if(t>2e4&&t<2.2e4&&!drawn.endsWith('L')){drawn='';draw();drawn+='L'}return}
  if(!c||!G)return;if(G.st!='ask'){c.textContent='';$('#cbar').hidden=true;return}
  const left=Math.max(0,G.lim-(Date.now()+shift-G.t)/1000);c.textContent=`${Math.ceil(left)} s`;$('#cbar').value=left/G.lim;
}
setInterval(()=>{if(chat.g.on)clock()},250);
document.addEventListener('click',e=>{
  const t=e.target.closest('#game button');if(!t)return;const d=t.dataset;
  if(d.tile)move({do:'pick',i:+d.tile});
  else if(d.ans){t.classList.add('mine');document.querySelectorAll('#game .opt').forEach(x=>x.disabled=true);move({do:'answer',i:G.i,c:+d.ans,ms:Date.now()-shown})}
  else if(d.self)move({do:'answer',i:G.i,ok:d.self=='1',ms:Date.now()-shown});
  else if('peek'in d){opened=true;draw()}
  else if('gnext'in d)move({do:'next',i:G.i});
  else if('gjoin'in d)move({do:'join'});
  else if('gend'in d)move({do:'end'});
});
document.addEventListener('change',e=>{if(e.target.name=='t'&&e.target.closest('#mkgame')){const on=[...document.querySelectorAll('#mkgame [name=t]:checked')];if(on.length>4)on.find(x=>x!=e.target).checked=false}});
document.addEventListener('submit',async e=>{
  if(e.target.id!='mkgame')return;e.preventDefault();const f=new FormData(e.target),b=e.target.querySelector('.pri'),n=$('#gerr');
  topics=f.getAll('t');rows=+f.get('rows');scope=f.get('scope');if(topics.length!=4){n.textContent='Choose four topics.';return}
  b.disabled=true;n.textContent='Making the questions…';
  try{const j=scope[0]=='j'&&A.IX.piles.find(x=>x.n==scope.slice(1)),bs=j?j.h.flatMap(h=>h.b):scope=='hizb'?A.pile(A.today()).b:[A.today()];
    await chat.act(await makeRound(bs,j?`Juz ${j.n}`:`Pages ${2*bs[0]-1}–${2*bs.at(-1)}`,topics,rows))}catch(x){const m=$('#gerr');if(m)m.textContent=x instanceof TypeError?'No connection. Try again.':x.message}
  b.disabled=false;chat.refresh();
});
