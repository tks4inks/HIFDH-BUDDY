import {deck,quiz,KINDS,TOPICS} from './cards.js';
import {recite,number,meaning,choose,words,listen,canListen} from './speech.js';
import * as P from './practice.js';
import * as acc from './accounts.js';
import {GOALS} from './rules.js';
import {STEPS,stepsFor,mix} from './steps.js';
const $=(s,r=document)=>r.querySelector(s),main=$('#main'),dk=$('#deck'),ay=$('#ayah'),op=$('#opts'),en=$('#end'),sb=$('#step');
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let IX,cache={};
const get=u=>fetch(u).then(r=>{if(!r.ok)throw Error(r.status);return r.json()});
const load=b=>cache[b]??=get(`data/b/${b}.json`).catch(e=>{delete cache[b];throw e});
/* word meanings, grammar and tajwid for some batches, merged */
const wcache={},loadWords=async bs=>{const l=await Promise.all(bs.map(b=>wcache[b]??=get(`data/w/${b}.json`).catch(e=>{delete wcache[b];throw e})));return Object.assign({tf:Object.fromEntries(bs.map((b,i)=>[b,l[i].tf]))},...l.map(x=>x.v))};

/* ---------- progress, kept on this device ---------- */
const KEY='safha.v1',DAY=864e5,GAP=[0,1,3,7,14,30];
let st={cards:{},days:{},plan:{b:1,done:null},time:'06:00'};
try{st={...st,...JSON.parse(localStorage.getItem(KEY)||'{}')}}catch{}
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(st))}catch{}};
const today=(o=0)=>{const d=new Date(Date.now()+o*DAY);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
const grade=(id,g)=>{const b=st.cards[id]?.[0]||0,n=g==0?0:g==1?Math.max(1,b):Math.min(5,b+1);st.cards[id]=[n,today(GAP[n]),Math.floor(Date.now()/6e4)];(st.dirty??={})[id.split('|')[0]]=1;P.count('c');st.days[today()]=(st.days[today()]||0)+1;save()};
const stat=b=>{let n=0,due=0,s=0;const pre=b+'|',t=today();for(const k in st.cards)if(k.startsWith(pre)){n++;s+=st.cards[k][0];if(st.cards[k][1]<=t)due++}return{n,due,pct:n?Math.min(100,Math.round(s/(5*Math.max(n,40))*100)):0}};

/* ---------- pieces ---------- */
const B=b=>IX.batches.find(x=>x.b==b),pp=b=>`${2*b-1}–${2*b}`;
const box=(r,c,x='')=>`<i class="${c}" style="left:${r[0]}%;top:${r[1]}%;width:${r[2]}%;height:${r[3]}%" ${x}></i>`;
const img=p=>`<img src="pages/${String(p).padStart(3,'0')}.webp" alt="Mushaf page ${p}" draggable="false">`;
const pageOf=(d,p)=>d.pages.find(x=>x.p==p);
/* A page photo with ayahs covered. cue: {p, ask:[rects], show:[keys]} */
function cuePage(d,c,open){
  const P=pageOf(d,c.p);if(!P||(c.secret&&!open))return'<div class="pg blank"></div>';
  const near=(a,b)=>a.some(r=>Math.abs(r[1]-b[1])<.6);
  let h='';
  for(const v of P.v)for(const r of v.r){
    if(c.show?.includes(v.k))continue;
    if(open&&(c.all||c.keys?.includes(v.k)||(c.line&&near(c.ask,r))))continue;
    h+=box(r,'cov');
  }
  for(const r of c.ask||[])if(!open||!c.line)h+=box(r,open?'hl':'ask');
  return `<div class="pg">${img(c.p)}${h}</div>`;
}
function strip(d,c){
  const rs=c.ask?.length?c.ask:null;if(!rs)return'';
  const x0=c.p==1?17:c.p==2?37:Math.min(...pageOf(d,c.p).v.flatMap(v=>v.r.map(r=>r[0])))-1,x1=c.p==1?64:c.p==2?83:Math.max(...pageOf(d,c.p).v.flatMap(v=>v.r.map(r=>r[0]+r[2])))+1;
  const y0=Math.min(...rs.map(r=>r[1]))-.6,y1=Math.max(...rs.map(r=>r[1]+r[3]))+.6,w=x1-x0,k=1072/750;
  return `<div class="strip" style="aspect-ratio:${w}/${((y1-y0)*k).toFixed(2)}"><div class="pg" style="--w:${(1e4/w).toFixed(2)}%;--l:${(-x0/w*100).toFixed(2)}%;--t:${(-y0/(y1-y0)*100).toFixed(2)}%">${img(c.p)}${c.line?'':rs.map(r=>box(r,'hl')).join('')}</div></div>`;
}
const spread=(b,tag='div')=>`<${tag} class="spread" ${tag=='a'?`href="#/b/${b}" aria-label="Open pages ${pp(b)}"`:''}><div class="pg">${img(2*b-1)}</div><div class="pg">${img(2*b)}</div></${tag}>`;
const tile=b=>{const x=B(b),s=stat(b);return`<li><a class="tile ${s.n?'has':''}" style="--m:${s.pct}%" href="#/b/${b}"><b>Pages ${pp(b)}</b><span>${esc(x.t)}</span>${s.due?`<span>${s.due} due</span>`:''}</a></li>`};

/* ---------- views ---------- */
const nextB=b=>{const i=IX.batches.findIndex(x=>x.b==b);return(IX.batches[i+1]||IX.batches[0]).b};
/* Meeting the daily goal marks today's pages as revised, if they were opened today.
   Pages chosen after the goal was met are kept for tomorrow (hold). */
function planNow(){
  const p=st.plan,t=today();
  if(p.done&&p.done<t){p.b=nextB(p.b);p.done=null;save()}
  if(!B(p.b))p.b=1;
  if(!p.done&&p.hold!=t&&st.day?.d==t&&st.day.b==p.b&&st.day.touched&&P.day().met){p.done=t;save()}
  return p;
}
/* What was done today: s = seconds in each step, done = finished steps. */
function dayRow(){const b=planNow().b;if(st.day?.d!=today()||st.day.b!=b)st.day={d:today(),b,s:{},done:{}};return st.day}
const touched=b=>{if(b!=planNow().b)return;const y=dayRow();if(!y.touched){y.touched=1;save()}};
const setPages=page=>{st.plan={b:Math.ceil(page/2),done:null,...(P.day().met?{hold:today()}:{})};save()};
const isNew=()=>!st.seen&&st.plan.b==1&&!st.plan.done&&!Object.keys(st.cards).length&&!Object.keys(st.days).length;
/* Choosing where to revise: by juz, surah or page. */
let by='juz';
const placeField=()=>by=='page'?`<label class="fl">Page <input type="number" id="place" min="1" max="604" inputmode="numeric" required value="${2*planNow().b-1}"></label>`
  :`<label class="fl">${by=='juz'?'Juz':'Surah'} <select id="place">${(by=='juz'?IX.piles.map(j=>[j.start,`Juz ${j.n}, page ${j.start}`]):IX.surahs.map(s=>[s.p,`${s.n}. ${esc(s.en)}, page ${s.p}`])).map(([v,t])=>`<option value="${v}">${t}</option>`).join('')}</select></label>`;
const placePick=()=>`<div class="seg" role="group" aria-label="Choose by">${[['juz','Juz'],['surah','Surah'],['page','Page']].map(([v,t])=>`<button type="button" data-place="${v}" aria-pressed="${by==v}">${t}</button>`).join('')}</div><div id="pf">${placeField()}</div>`;
function welcome(){
  const g=P.goal().now;
  main.innerHTML=`<form id="hello" class="stack hello"><h1>Where are you revising?</h1>${placePick()}
  <fieldset><legend><h2>How long each day?</h2></legend><div class="chips">${GOALS.map(x=>`<label><input type="radio" name="goal" value="${x}" ${x==g?'checked':''}><span>${x} min</span></label>`).join('')}</div></fieldset>
  <button class="pri">Start</button><button type="button" class="quiet" data-skip>Skip, start at page 1</button>
  <p class="note">You can change both at any time. Used the app before? <a href="#/you">Sign in</a></p></form>`;
}
function changePages(){by='page';ay.innerHTML=`<div class="dh"><h3>Change pages</h3><button class="x" data-close>Close</button></div><form id="move" class="ab">${placePick()}<button class="pri">Go to these pages</button></form>`;ay.showModal()}
const pathNow=()=>{const y=dayRow(),{ks,len}=stepsFor(P.goal().now,y.b),k=ks.find(x=>!y.done[x])||'more',x=P.day();
  const left=k!='more'?len-(y.s[k]||0):x.met?300:x.goal*60-x.seconds;return{y,ks,len,k,left,mins:Math.max(1,Math.ceil(left/60)),met:x.met}};
async function home(){
  if(isNew())return welcome();
  const p=planNow(),x=B(p.b),[d,wd]=await Promise.all([load(p.b),loadWords([p.b])]),n=deck(d,wd).length,w=pathNow(),begun=w.ks.some(k=>w.y.done[k]||w.y.s[k]);
  const due=IX.batches.map(q=>[q.b,stat(q.b).due]).filter(q=>q[1]&&q[0]!=p.b).sort((a,b)=>b[1]-a[1]).slice(0,8);
  const note=w.met?p.done?`Today's goal is met. Alhamdulillah. Tomorrow: pages ${pp(nextB(p.b))}.`:"Today's goal is met. These pages are ready for tomorrow.":p.done?'Marked as revised. Your minutes still count towards your goal.':"Today's two pages";
  main.innerHTML=`<section class="today"><div class="stack"><p class="meta">${note}</p>
  <div class="row between"><h1>Pages ${2*p.b-1} and ${2*p.b}</h1><button class="quiet" data-change>Change</button></div><p class="lead">${esc(x.t)}</p>
  <button class="${w.met?'':'pri '}go" data-step="${w.k}">${w.met||w.k=='more'?'Keep going':begun?`Next: ${STEPS[w.k]}`:'Start'}, about ${w.mins} min</button>
  <ol class="path">${w.ks.map(k=>`<li class="${w.y.done[k]?'did':k==w.k&&!w.met?'now':''}"><button data-step="${k}"><i aria-hidden="true"></i><span>${STEPS[k]}</span><span class="vh">${w.y.done[k]?'done':''}</span></button></li>`).join('')}</ol>
  <div class="row more"><button class="quiet" data-deck="${p.b}">All ${n} flashcards</button><a class="btn quiet" href="#/b/${p.b}">Open the pages</a>${w.met&&p.done?'':`<button class="quiet" data-done>${p.done?'Undo “revised”':'I revised these away from the app'}</button>`}</div></div>${spread(p.b,'a')}</section>
  ${acc.panel()}
  <section class="sec remind"><div><h2>Daily reminder</h2><p>Adds a repeating event to your phone or computer calendar.</p></div><div class="row"><label>Time <input type="time" id="rt" value="${esc(st.time)}"></label><button data-ics>Add to calendar</button></div></section>
  <section class="sec">${due.length?`<details class="fold"><summary><h3>Older pages due again</h3></summary><p class="note" style="margin-top:.6rem">Your Recall steps bring these back a few at a time.</p><ul class="tiles" style="margin-top:1rem">${due.map(q=>tile(q[0])).join('')}</ul></details>`:''}
  <details class="fold"><summary><h3>Around these pages</h3></summary><ul class="tiles" style="margin-top:1rem">${pileOf(p.b).b.map(tile).join('')}</ul><p style="margin-top:1rem"><a href="#/piles">See every pile</a></p></details></section>`;
  acc.chase();
}

/* ---------- the steps of the day ---------- */
/* run: the step in progress. s = seconds in it so far, at = the day's practice seconds when last looked, n and ok = answers. */
let run=null;
const here=()=>location.hash||'#/',isDeck=k=>/^recall|^more/.test(k),over=()=>run&&run.s>=run.len;
function begin(k){
  P.flush();const y=dayRow(),w=pathNow(),b=y.b;
  if(k=='more'||y.done[k])y.s[k]=0;
  run={k,b,s:y.s[k]||0,len:k=='more'?w.left:w.len,at:P.day().seconds,n:0,ok:0,deck:isDeck(k),hash:isDeck(k)?'#/':/^test/.test(k)?`#/q/b/${b}`:`#/b/${b}`};
  if(k=='recite')mode='cover';tab=k=='understand'?'story':'page';
  if(here()==run.hash)enter();else location.hash=run.hash;
}
function pause(){if(!run)return;const y=dayRow();if(y.b==run.b)y.s[run.k]=run.s;if(run.k=='recite')mode='read';run=null;save();stepBar()}
function finish(){
  if(!run)return;P.flush();const r=run,y=dayRow(),same=y.b==r.b;if(same)y.done[r.k]=1;pause();hush();
  const p=planNow(),w=pathNow(),c=w.ks.filter(k=>w.y.done[k]).length,s=P.myStreak().n;
  const did=r.k=='recite'?`Pages ${pp(r.b)} recited.`:r.k=='understand'?`You went through the story of pages ${pp(r.b)}.`:!r.n?'':`You answered ${r.n} ${r.deck?'card':'question'}${r.n==1?'':'s'}${r.ok?`, ${r.ok} of them ${r.deck?'solid':'right'}`:''}.`;
  en.innerHTML=`<div class="fin"><svg viewBox="0 0 48 48" width="64" height="64" aria-hidden="true"><circle cx="24" cy="24" r="22" fill="none" stroke="currentColor" stroke-width="2.5"/><path d="m14 25 7 7 14-15" fill="none" stroke="currentColor" stroke-width="3.5"/></svg>
  <h2>${w.met?"Today's goal is met":r.k=='more'?'Well done':`Step ${c} of ${w.ks.length} done`}</h2>${did?`<p>${did}</p>`:''}
  ${w.met?`<p>${p.done?`Pages ${pp(p.b)} are marked as revised. Tomorrow: pages ${pp(nextB(p.b))}.`:''}${s>1?` ${s} days in a row.`:''}</p><button class="pri" data-home>Finish for today</button><button data-step="${w.k}">${w.k=='more'?'Keep going':`Keep going: ${STEPS[w.k]}`}</button>`
  :`<button class="pri" data-step="${w.k}">${w.k=='more'?`Keep going, about ${w.mins} min left`:`Next: ${STEPS[w.k]}`}</button><button data-home>Done for now</button>`}</div>`;
  dk.close();en.showModal();practising();
}
/* The bar under the pages and the quiz while a step runs. The Recall step shows its time inside the deck. */
function stepBar(){
  const on=!!run&&!run.deck;sb.hidden=!on;document.body.classList.toggle('stepping',on);
  if(on)sb.innerHTML=`<div><b>${STEPS[run.k]}</b><span class="note" id="stime"></span><progress id="sp2" aria-label="Time in this step"></progress></div><button data-finish>Finish step</button><span class="vh" role="status" id="sup"></span>`;
  tick();
}
function tick(){
  if(!run)return;const e=over(),bar=$(run.deck?'#dtime':'#sp2');if(bar){bar.max=run.len;bar.value=Math.min(run.s,run.len)}
  if(run.deck||!$('#stime'))return;
  const t=e?'Time is up':`${Math.max(1,Math.ceil((run.len-run.s)/60))} min left`;if($('#stime').textContent!=t)$('#stime').textContent=t;
  $('#step button').classList.toggle('pri',e);if(e&&!$('#sup').textContent)$('#sup').textContent='The time of this step is up.';
}
P.onChange((o,justMet)=>{
  if(IX&&justMet)planNow();
  if(!run)return;const n=P.day().seconds,dt=n-run.at;run.at=n;
  if(dt>0&&dt<10)run.s+=dt;   // a bigger jump is practice from another device
  if(o){const y=dayRow();if(y.b==run.b)y.s[run.k]=run.s;save()}
  tick();
});
const pileOf=b=>IX.piles.flatMap(j=>j.h).find(h=>h.b.includes(b));
const range=a=>`pages ${2*a[0]-1}–${2*a.at(-1)}`;
function piles(){
  main.innerHTML=`<h1>Piles</h1><p class="lead" style="margin-top:.6rem">Two pages make a batch. Five batches make a ten-page pile. Two of those make the twenty-page juz pile. All 30 are here, pages 1 to 604.</p>
  <div class="row" style="margin-top:1.2rem"><label>Find a surah <select id="surah"><option value="">Choose</option>${IX.surahs.map(s=>`<option value="${Math.ceil(s.p/2)}">${s.n}. ${esc(s.en)}, page ${s.p}</option>`).join('')}</select></label></div>`+
  IX.piles.map(j=>`<details class="juz" ${j.h.some(h=>h.b.includes(planNow().b))?'open':''}><summary><h2>Juz ${j.n}: ${esc(j.t)}</h2><span class="note">${range(j.h.flatMap(h=>h.b)).replace('p','P')}</span></summary><div class="stack"><p>${esc(j.s)}</p><div class="row"><a class="btn pri" href="#/j/${j.n}">Open the 20-page pile</a></div></div>
  ${j.h.map(h=>`<div class="hz"><div class="row"><h3>${esc(h.t)}</h3><a href="#/h/${h.n}">Open ${range(h.b)}</a></div><ul class="tiles">${h.b.map(tile).join('')}</ul></div>`).join('')}</details>`).join('');
}
async function pile(kind,n){
  const j=kind=='j'?IX.piles.find(x=>x.n==n):IX.piles.find(x=>x.h.some(h=>h.n==n));if(!j)return piles();
  const h=kind=='h'?j.h.find(x=>x.n==n):null,o=h||j,bs=h?h.b:j.h.flatMap(x=>x.b),ds=await Promise.all(bs.map(load));
  const startNote=kind=='j'&&j.start!=2*bs[0]-1?` In your mushaf juz ${n} itself begins on page ${j.start}.`:'';
  main.innerHTML=`<p class="meta">${h?`Hizb pile ${n}, <a href="#/j/${j.n}">inside juz ${j.n}</a>`:`Juz pile ${n}`} · ${range(bs)}</p><h1>${esc(o.t)}</h1><p class="lead" style="margin-top:.8rem">${esc(o.s)}</p>${startNote?`<p class="note" style="margin-top:.5rem">${startNote}</p>`:''}
  <div class="row" style="margin-top:1.3rem"><button class="pri" data-deck="${bs.join()}">Start flashcards</button><a class="btn" href="#/q/${kind}/${n}">Take the quiz</a></div>
  ${kind=='j'?`<div class="row" style="margin-top:1rem">${j.h.map(x=>`<a class="btn" href="#/h/${x.n}">${range(x.b).replace('pages','Pages')}</a>`).join('')}</div>`:''}
  <section class="sec"><h2>The thread of the pile</h2>${ds.map(d=>`<section style="margin-top:1.8rem"><h3><a href="#/b/${d.b}">Pages ${pp(d.b)}</a>: ${esc(d.t)}</h3>${tale(d,r=>`<span class="note">${r}</span>`)}</section>`).join('')}</section>`;
}
/* The story as one continuous reading; each paragraph ends with the ayahs it tells. */
const telling=d=>d.prose||d.story.map(s=>s[1]);
const tale=(d,ref)=>`<div class="tale">${telling(d).map((t,i)=>`<p>${esc(t)} ${ref(d.story[i][0])}</p>`).join('')}</div>`;
const opening=d=>{let o='';for(const s of telling(d)[0].split(/(?<=[.?!]) /)){if(o&&o.length+s.length>170)break;o+=(o&&' ')+s}return o};
/* Words, tafsir sections and reasons for revelation, one under the other, with jumps to each. */
function deeper(d,wd){
  const ws=wordList(d,wd),parts=[
    ['Words to know',ws.length,()=>`<ul class="wl">${ws.map(w=>`<li><p class="ar" dir="rtl" lang="ar">${w.w}</p><div>${w.en?`<p><b>${esc(w.en)}</b></p>`:''}${w.ex?`<p dir="rtl" lang="ar" class="ex">${esc(w.ex)}</p>`:''}<p class="note">${w.k}${w.root?` · root <span dir="rtl" lang="ar">${w.root}</span>, ${w.n==1?'once':`${w.n} times`} in the Quran`:''}</p></div></li>`).join('')}</ul>`],
    ["Ibn Kathir's sections",d.ik.length,()=>`<ul class="story">${d.ik.map(([r,h])=>`<li><button data-find="${r}" title="Show on the page">${r}</button><p>${h.map(esc).join('<br>')}</p></li>`).join('')}</ul>`],
    ['Reasons for revelation',d.rev?.length||0,()=>`<p class="note" style="margin-top:.6rem">Ayahs for which al-Wahidi (d. 468 AH) gives a report in <i>Asbab al-Nuzul</i>. He gathered strong and weak reports together, so ask a teacher before you quote one.</p><ul class="rv">${d.rev.map(r=>`<li class="taf"><button data-rev="${r}">Read the report on ${r}</button></li>`).join('')}</ul>`]].filter(x=>x[1]);
  return `${parts.length>1?`<div class="jump">${parts.map((x,i)=>`<button data-jump="${i}">${x[0]}</button>`).join('')}</div>`:''}${parts.map((x,i)=>`<section class="part" id="part${i}"><h2>${x[0]}</h2>${x[2]()}</section>`).join('')||'<p class="note" style="margin-top:1rem">Nothing listed for these pages. Tap an ayah on the page to read its tafsir.</p>'}`;
}
/* Words explained in the gharib book first, then words from rare roots. */
function wordList(d,wd){
  const out=[],seen=new Set();
  for(const v of d.pages.flatMap(p=>p.v)){
    const x=wd[v.k];if(!x)continue;const w=v.ar.split(' '),at=new Set();
    const put=(a,z,ex)=>{const t=w.slice(a,z+1).join(' '),id=nm(t);for(let i=a;i<=z;i++)at.add(i);if(seen.has(id))return;seen.add(id);const m=a==z?x.m?.[a]:null;out.push({k:v.k,w:t,ex,en:x.g?.slice(a,z+1).filter((g,i,l)=>g!=l[i-1]).join(' '),root:m?.[0]?[...m[0]].join(' '):'',n:m?.[3]})};
    for(const [a,z,ex] of x.r||[])put(a,z,ex);
    for(const i in x.m||{})if(x.m[i][3]&&x.m[i][3]<=10&&!at.has(+i)&&!/\bPN\b/.test(x.m[i][2]))put(+i,+i,'');
  }
  return out;
}
let mode='read',tab='page';
const TABS=[['page','Page'],['story','Story'],['words','Words and tafsir']];
function showTab(t){tab=t;document.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.tab==t));document.querySelectorAll('[data-pane]').forEach(x=>{x.hidden=x.dataset.pane!=t})}
async function study(b){
  touched(b);
  const [d,wd]=await Promise.all([load(b),loadWords([b])]),i=IX.batches.findIndex(x=>x.b==b),pv=IX.batches[i-1],nx=IX.batches[i+1],n=deck(d,wd).length,h=pileOf(b);
  const su=[...new Set(d.pages.flatMap(p=>p.v.map(v=>+v.k.split(':')[0])))].map(s=>IX.surahs[s-1].en).join(', ');
  main.innerHTML=`<div class="study"><p class="meta">${esc(su)} · <a href="#/h/${h.n}">${esc(h.t)}</a></p><h1>Pages ${2*b-1} and ${2*b}: ${esc(d.t)}</h1>
  <div class="seg tabs" role="group" aria-label="What to show">${TABS.map(([v,t])=>`<button data-tab="${v}">${t}</button>`).join('')}</div>
  <section data-pane="page"><div class="seg small" role="group" aria-label="Page view">${[['read','Read'],['first','First word'],['cover','Covered']].map(m=>`<button data-mode="${m[0]}" aria-pressed="${mode==m[0]}">${m[1]}</button>`).join('')}</div>
  <p class="note" id="hint"></p><div class="spread" id="sp"></div></section>
  <section data-pane="story"><h2 class="vh">The story of these pages</h2>${tale(d,r=>`<button data-find="${r}" title="Show on the page">${r}</button>`)}
  <p class="note" style="margin-top:.6rem">A retelling written for this app from the ayahs and Ibn Kathir's tafsir. It is not a translation. Tap a number to see those ayahs on the page, or tap any ayah on the page to read his tafsir in full.</p></section>
  <section data-pane="words">${deeper(d,wd)}</section>
  <div class="row drill"><button data-deck="${b}">All ${n} flashcards</button><a class="btn" href="#/q/b/${b}">Quiz</a></div>
  <div class="pn">${pv?`<a class="btn" href="#/b/${pv.b}">Pages ${pp(pv.b)}</a>`:'<span></span>'}${nx?`<a class="btn" href="#/b/${nx.b}">Pages ${pp(nx.b)}</a>`:''}</div></div>`;
  showTab(tab);paint(d);
}
function paint(d,find){
  const sp=$('#sp');if(!sp)return;
  sp.innerHTML=d.pages.map(P=>`<div class="pg active">${img(P.p)}${P.v.map(v=>{
    const f=find?.includes(v.k);
    return v.r.map((r,i)=>{let q=r;if(mode=='first'&&i==0){q=[r[0],r[1],Math.max(0,r[2]-v.w),r[3]]}
      return (f?box(r,'hl'):'')+(mode=='read'||f?'':box(q,'cov',`data-c="${v.k}"`))+`<button class="hit" style="position:absolute;left:${r[0]}%;top:${r[1]}%;width:${r[2]}%;height:${r[3]}%" data-k="${v.k}" ${i?'tabindex="-1" aria-hidden="true"':`aria-label="Ayah ${v.k}"`}></button>`}).join('')}).join('')}</div>`).join('');
  $('#hint').textContent=mode=='read'?'Tap an ayah for its meaning, look-alikes and tafsir.':'Recite, then tap an ayah to check it. Tap again to cover it.';
}
async function openAyah(k,d){
  const v=d.pages.flatMap(p=>p.v).find(x=>x.k==k),P=d.pages.find(p=>p.v.includes(v)),[s,a]=k.split(':');
  ay.innerHTML=`<div class="dh"><h3>${esc(IX.surahs[s-1].en)} ${k}</h3><button class="x" data-close>Close</button></div><div class="ab"><p class="note">Page ${P.p}, ayah ${P.v.indexOf(v)+1} of ${P.v.length} on the page</p>
  <p class="ar" dir="rtl" lang="ar">${v.ar}</p><p><i>${esc(v.tr)}</i></p><p class="lead">${esc(v.en)}</p>
  ${v.tw?`<div class="stack"><h3>Do not mix with</h3>${v.tw.map(t=>`<div><p class="note">${esc(IX.surahs[t.k.split(':')[0]-1].en)} ${t.k}, page ${t.p}</p><p class="ar" dir="rtl" lang="ar">${diff(v.ar,t.ar)}</p></div>`).join('')}</div>`:''}
  <div class="taf"><button data-taf="${k}">Read Ibn Kathir on this ayah</button></div>${d.rev?.some(r=>expand(r).includes(k))?`<div class="taf"><button data-rev="${k}">Read why it was revealed</button></div>`:''}</div>`;
  ay.showModal();
}
const nm=w=>w.replace(/[\u0610-\u061a\u064b-\u065f\u0670\u06d6-\u06ed\u0888\u08c8-\u08ff]/g,'');
function diff(a,b){const A=a.split(' ').map(nm),Bw=b.split(' '),B=Bw.map(nm),m=A.length,n=B.length,L=Array.from({length:m+1},()=>Array(n+1).fill(0));
  for(let i=m-1;i>=0;i--)for(let j=n-1;j>=0;j--)L[i][j]=A[i]==B[j]?L[i+1][j+1]+1:Math.max(L[i+1][j],L[i][j+1]);
  let i=0,j=0,o=[];while(j<n){if(i<m&&A[i]==B[j]){o.push(Bw[j]);i++;j++}else if(i<m&&L[i+1][j]>L[i][j+1])i++;else{o.push(`<mark>${Bw[j]}</mark>`);j++}}return o.join(' ')}
async function tafsir(btn){
  const why=btn.dataset.rev,k=(btn.dataset.taf||why).split('-')[0],box=btn.parentElement;btn.disabled=true;btn.textContent='Opening…';
  try{const j=await get(`https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@v1.2.3/tafsir/${why?'en-asbab-al-nuzul-by-al-wahidi':'en-tafisr-ibn-kathir'}/${k.replace(':','/')}.json`);
    if(!j.text)throw 0;
    box.innerHTML=`<h3>${why?`Asbab al-Nuzul, al-Wahidi, on ${why}`:'Tafsir Ibn Kathir (abridged)'}</h3>`+j.text.split(/\n\n+/).map(p=>{p=p.trim();const ar=/[\u0600-\u06ff]/.test(p)&&!/[a-z]{4}/i.test(p);return ar?`<p dir="rtl" lang="ar">${esc(p)}</p>`:p.length<110&&!/[.,:;"')?!]$/.test(p)?`<h4>${esc(p)}</h4>`:`<p>${esc(p)}</p>`}).join('');
  }catch{btn.disabled=false;btn.textContent='Try again';if(!$('.err',box))box.insertAdjacentHTML('beforeend','<p class="err note">This text could not be opened. It needs an internet connection, and in the tafsir a few ayahs are only covered under the ayah before them.</p>')}
}

/* ---------- flashcards ---------- */
let D;
const rank=c=>{const s=st.cards[c.id];return s?(s[1]<=today()?0:2):1};
const cardsOf=async bs=>{const [ds,wd]=await Promise.all([Promise.all(bs.map(load)),loadWords(bs)]);return ds.flatMap(d=>deck(d,wd).map(c=>({...c,d})))};
async function openDeck(bs){
  const all=await cardsOf(bs);bs.forEach(touched);
  D={all,kind:'all',i:0,open:false,done:0,bs};pick(all.some(c=>c.kind==st.kind)?st.kind:'all');dk.showModal();practising();
}
/* A Recall step: today's pages, and what is due from the three older sets with the most due cards. */
async function openRecall(){
  const r=run,old=IX.batches.map(q=>[q.b,stat(q.b).due]).filter(q=>q[1]&&q[0]!=r.b).sort((a,b)=>b[1]-a[1]).slice(0,3).map(q=>q[0]);
  let all=await cardsOf([r.b]);
  try{all=[...all,...(await cardsOf(old)).filter(c=>rank(c)==0)]}catch{}   // offline, today's pages are enough
  if(run!=r)return;touched(r.b);
  D={all,kind:'all',i:0,open:false,done:0,bs:[r.b],step:1};pick('all');dk.showModal();practising();tick();
}
function pick(k){hush();D.kind=k;const l=D.all.filter(c=>k=='all'||c.kind==k);D.list=D.step?mix(l,rank):l.map((c,i)=>[rank(c),D.bs.length>1?Math.random():i,c]).sort((a,b)=>a[0]-b[0]||a[1]-b[1]).map(x=>x[2]);D.i=0;D.open=false;D.heard=null;draw()}
const optsBtn=l=>`<button class="ob" data-opts>Options${l?`: ${l}`:''}</button>`;
function deckOptions(){const cnt=k=>D.all.filter(x=>x.kind==k).length;
  op.innerHTML=`<div class="dh"><h3>Options</h3><button class="x" data-close>Close</button></div><div class="ab"><h3>Kind of card</h3><div class="kinds wrap" role="group" aria-label="Kind of card"><button data-kind="all" aria-pressed="${D.kind=='all'}">All ${D.all.length}</button>${Object.entries(KINDS).filter(([k])=>cnt(k)).map(([k,l])=>`<button data-kind="${k}" aria-pressed="${D.kind==k}">${l} ${cnt(k)}</button>`).join('')}</div></div>`;op.showModal()}
/* Cards answered by reciting get a microphone. */
const canSay=c=>canListen&&c.a.ar&&!c.a.vs&&['page','flow','meaning'].includes(c.kind);
/* "Finish this ayah" shows its first words, so only the rest is listened for. */
const given=c=>c.q=='Finish this ayah.'?c.ar.split(' ').length-1:0,rest=c=>c.a.ar.split(' ').slice(given(c)).join(' ');
const marks=r=>r.ws.map(w=>`<span class="${w.s=='ok'?'got':'missed'}">${w.w}</span>`).join(' ');
function draw(){
  const n=D.list.length,c=D.list[D.i],head=`<div class="dh">${D.step?`<progress id="dtime" max="${run?.len||1}" value="${Math.min(run?.s||0,run?.len||1)}" aria-label="Time in this step"></progress>`:`<progress max="${n||1}" value="${D.i}" aria-label="Cards answered"></progress>`}${optsBtn(D.kind=='all'?'':KINDS[D.kind])}<button class="x" data-close>Close</button></div>`;
  if(!c){dk.innerHTML=head+`<div class="face"><h2>That is the whole deck</h2><p>${D.done} cards answered. The ones you missed come back today, the rest in 1 to 30 days.</p></div><div class="df">${D.step?'<button class="pri" data-finish>Finish step</button>':'<button class="pri" data-close>Finish</button>'}</div>`;return}
  const o=D.open,a=c.a,say=canSay(c);
  dk.innerHTML=head+`<div class="card ${o?'flip':''}">${cuePage(c.d,c.cue,o)}<div class="face"><p class="note">${KINDS[c.kind]}${D.step&&c.d.b!=run?.b?`, from pages ${pp(c.d.b)}`:''}</p><h2>${esc(c.q)}</h2>${c.ar?`<p class="ar" dir="rtl" lang="ar">${c.ar}</p>`:''}${c.en?`<p class="lead">${esc(c.en)}</p>`:''}<div id="dlive">${!o&&D.err?`<p class="note" role="alert">${esc(D.err)}</p>`:''}</div>
  ${o?`<div class="ans">${a.big?`<p class="big">${esc(a.big)}</p>`:''}${strip(c.d,c.cue)}${a.ar?`<p class="ar" dir="rtl" lang="ar">${D.heard?a.ar.split(' ').slice(0,given(c)).concat(marks(D.heard)).join(' '):a.vs?diff(a.vs,a.ar):a.ar}</p>`:''}${D.heard?`<p class="note">${D.heard.hit} of ${D.heard.all} words heard.</p>`:''}${a.en?`<p class="lead">${esc(a.en)}</p>`:''}${a.ref?`<p class="note">${esc(a.ref)}</p>`:''}</div>`:''}</div></div>
  <div class="df">${o?`<button class="miss" data-g="0">Missed</button><button data-g="1">Shaky</button><button class="good" data-g="2">Solid</button>`:`${say?`<button class="mic ${mic?'on':''}" data-cmic aria-pressed="${!!mic}">${micIcon}<span>${mic?'Stop':'Recite'}</span></button>`:''}<button class="pri" data-flip>Show answer</button>`}</div>`;
  (o?$('[data-g="2"]',dk):$('[data-flip]',dk)).focus({preventScroll:true});
}
function flip(){clearTimeout(D.auto);hush();D.open=true;draw()}
function cardMic(){
  if(mic){mic.stop();return}
  const c=D.list[D.i],d=D;D.err='';D.heard=null;
  mic=listen({lang:'ar-SA',onText:t=>{
    if(D!=d||D.open||D.list[D.i]!=c)return;P.touch();const r=recite(rest(c),t);D.heard=r;$('#dlive').innerHTML=live(null,{m:'ar',...r});
    clearTimeout(D.auto);if(r.score>=.85&&r.at==r.all)D.auto=setTimeout(()=>{if(D==d&&!D.open&&D.list[D.i]==c)flip()},900);
  },onEnd:m=>{mic=null;if(D!=d||D.open)return;const h=$('#dlive').innerHTML;D.err=m||'';draw();if(!m)$('#dlive').innerHTML=h}});draw();
}
function answer(g){const c=D.list[D.i];grade(c.id,g);D.done++;if(D.step&&run){run.n++;if(g==2)run.ok++}if(g==0&&!c.again)D.list.splice(Math.min(D.i+6,D.list.length),0,{...c,again:1});D.i++;D.open=false;D.heard=null;D.err='';if(D.step&&over())finish();else draw()}

/* ---------- quiz ---------- */
let Q,mic=null,ai=false;
fetch('/api/check').then(r=>r.ok?r.json():null).then(j=>{ai=!!j?.on}).catch(()=>{});
const hush=()=>{mic?.drop();mic=null};
const speaking=()=>st.how=='say'||!!Q?.voice;   // voice: this one question is recited
async function startQuiz(kind,n){
  let bs,name,back=`#/${kind}/${n}`;
  if(kind=='b'){if(!B(+n))return piles();bs=[+n];name=`Pages ${pp(+n)}`}else{const j=kind=='j'?IX.piles.find(x=>x.n==n):null,h=j?null:IX.piles.flatMap(x=>x.h).find(x=>x.n==n);if(!j&&!h)return piles();bs=j?j.h.flatMap(x=>x.b):h.b;name=j?`Juz ${n}, ${range(bs)}`:`${range(bs).replace('p','P')}`}
  const [ds,wd]=await Promise.all([Promise.all(bs.map(load)),loadWords(bs)]);
  Q={ds,wd,n:kind=='b'?10:kind=='h'?20:30,name,back,topic:run?'all':st.topic||'all'};bs.forEach(touched);deal();if(!Q.qs.length)deal('all');
}
function deal(topic=Q.topic){hush();Q.voice=false;const {qs,size}=quiz(Q.ds,Q.n,{wd:Q.wd,topic,speak:speaking()});Object.assign(Q,{qs,size,topic,i:0,ok:0,miss:[]});fresh();qdraw()}
const fresh=()=>{Q.said='';Q.err='';Q.choices=false;Q.res=null;Q.pick=null;Q.auto=null;Q.voice=false;const q=Q.qs[Q.i];Q.lang=q?.say?.m=='ar'?'ar':q?.say?.m=='en'?'en':Q.lang||'en'};
/* Compares what was said or typed so far with the answer. */
function check(q,said){
  const m=q.say?.m;
  if(m=='ar'){const r=recite(q.say.t,said);return{m,...r,right:r.score>=.85&&r.extra<=Math.max(2,r.all*.3)}}
  if(m=='num'){const n=number(said);return{m,n,right:n===q.say.t}}
  if(m=='en'&&Q.lang=='en'){const r=meaning(q.say.t,said);return{m,...r,right:r.score>=(q.say.loose?.35:.5)}}
  if(m=='en')return{m,other:1,right:false,score:0};
  const i=choose(q.o,said);return{m:'pick',i,right:i===q.r};
}
function live(q,r){
  if(r.m=='ar')return `<p class="ar track" dir="rtl" lang="ar">${r.ws.map(w=>w.s=='wait'?`<span class="wait-w" aria-label="not said yet">${'ـ'.repeat(3)}</span>`:`<span class="${w.s=='ok'?'got':'gap'}">${w.s=='ok'?w.w:'ـــ'}</span>`).join(' ')}</p><p class="note">${r.hit} of ${r.all} words matched${r.extra?`, ${r.extra} extra`:''}</p>`;
  if(r.m=='num')return `<p class="note">${r.n==null?'Say or type a number.':`Heard: <b>${r.n}</b>`}</p>`;
  if(r.m=='en')return `<p class="note">${r.other?ai?'The AI compares an Arabic explanation when you press Check.':'Press Check, then judge your Arabic explanation against the meaning shown.':Q.said?`${r.hit} of ${r.all} key words of the translation so far`:'Say the meaning in your own words.'}</p>`;
  return `<p class="note">${r.i==null?'Say a letter, or the words of a choice.':`Heard choice <b>${'ABCD'[r.i]}</b>`}</p>`;
}
function result(q){
  const r=Q.res;let h='';
  if(r.m=='ar')h=`<p class="ar track" dir="rtl" lang="ar">${r.ws.map(w=>`<span class="${w.s=='ok'?'got':'missed'}">${w.w}</span>`).join(' ')}</p><p class="note">${r.hit} of ${r.all} words matched.${r.hit<r.all?' The underlined words were not heard.':''}</p>`;
  else if(r.m=='en')h=`<p class="lead track">${r.ws.map(w=>`<span class="${w.s=='ok'?'got':''}">${esc(w.w)}</span>`).join(' ')}</p>${r.other?'':`<p class="note">You said ${r.hit} of ${r.all} key words.</p>`}`;
  else if(r.m=='num')h=`<p class="big">${q.say.t}</p>`;
  if(r.ai)h+=`<p class="aibox"><b>AI check:</b> ${esc(r.ai)}</p>`;
  return h;
}
const micIcon='<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 15a4 4 0 0 0 4-4V6a4 4 0 1 0-8 0v5a4 4 0 0 0 4 4Zm7-4a1 1 0 1 0-2 0 5 5 0 0 1-10 0 1 1 0 1 0-2 0 7 7 0 0 0 6 6.92V21a1 1 0 1 0 2 0v-3.08A7 7 0 0 0 19 11Z"/></svg>';
function sayBox(q,dn){
  if(dn)return Q.said?`<div class="saybox"><p class="note">Your answer</p><p ${/[\u0621-\u064a]/.test(Q.said)?'class="ar said" dir="rtl" lang="ar"':'class="lead"'}>${esc(Q.said)}</p></div>`:'';
  const m=q.say?.m,ar=Q.lang=='ar';
  return `<div class="saybox"><div class="row between"><label for="said"><b>Your answer</b></label>${m=='ar'?'<span class="note">Arabic</span>':`<div class="seg small" role="group" aria-label="Language you speak"><button data-lang="ar" aria-pressed="${ar}">Arabic</button><button data-lang="en" aria-pressed="${!ar}">English</button></div>`}</div>
  <textarea id="said" rows="3" ${ar?'dir="rtl" lang="ar"':'lang="en"'} autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="${canListen?'Speak, or type here':'Type here, or use the microphone on your keyboard'}">${esc(Q.said)}</textarea>
  <div class="row">${canListen?`<button class="mic ${mic?'on':''}" data-mic aria-pressed="${!!mic}">${micIcon}<span>${mic?'Stop':m=='ar'?'Recite':'Speak'}</span></button>`:''}<button class="pri" data-check>Check</button>${m?`<button class="quiet" data-choices>Show choices</button>`:''}</div>
  ${Q.err?`<p class="note" role="alert">${esc(Q.err)}</p>`:canListen?'':'<p class="note">This browser cannot turn speech into text. Chrome, Edge and Safari usually can.</p>'}
  <div id="live">${live(q,check(q,Q.said))}</div></div>`;
}
function qdraw(){
  const q=Q.qs[Q.i],say=speaking();
  const bar=`<div class="qbar"><progress max="${Q.qs.length||1}" value="${Q.i+!!Q.res}" aria-label="Progress"></progress>${optsBtn(Q.topic=='all'?'':TOPICS[Q.topic])}</div>`;
  if(!q){hush();main.innerHTML=`<div class="quiz stack">${bar}<p class="meta">${esc(Q.name)}</p><h1>${Q.ok} of ${Q.qs.length} right</h1>${Q.miss.length?`<h2>Look at these again</h2><ul class="list">${Q.miss.map(m=>{const full=m.say?.m=='ar'&&m.say.t;return`<li><b>${esc(m.q)}</b>${m.ar?`<p class="ar" dir="rtl" lang="ar">${m.ar}</p>`:''}${m.en?`<p>${esc(m.en)}</p>`:''}<p ${m.rtl?'class="ar" dir="rtl" lang="ar"':''}>${full||(m.rtl?m.o[m.r]:esc(m.o[m.r]))}</p><a href="#/b/${m.d.b}">Open pages ${pp(m.d.b)}</a></li>`}).join('')}</ul>`:'<p class="lead">Nothing missed.</p>'}<div class="row">${run?'<button class="pri" data-finish>Finish step</button><button data-again>More questions</button>':`<button class="pri" data-again>New questions</button><a class="btn" href="${Q.back}">Back to the pages</a>`}</div></div>`;return}
  const dn=!!Q.res,right=Q.res?.right,few=q.o.length<3,opts=!few&&(!say||Q.choices||dn||!q.say);
  const seenOpts=!say||Q.choices||!q.say,letters=say&&!dn;
  main.innerHTML=`<div class="quiz">${bar}<p class="meta">${esc(Q.name)} · ${TOPICS[q.topic]}</p>
  <div class="q ${dn?'done':''}"><div><h2>${esc(q.q)}</h2>${q.ar?`<p class="ar" dir="rtl" lang="ar">${q.ar}</p>`:''}${q.en?`<p class="lead" style="margin-top:.6rem">${esc(q.en)}</p>`:''}
  ${opts&&(!dn||seenOpts)?`<div class="opts">${q.o.map((o,i)=>`<button class="opt ${dn?i==q.r?'right':i==Q.pick?'wrong':'':''}" ${dn?'disabled':''} ${q.rtl?'dir="rtl" lang="ar"':''} data-o="${i}">${letters?`<b class="ltr">${'ABCD'[i]}</b>`:''}<span>${q.rtl?o:esc(o)}</span></button>`).join('')}</div>`:''}
  ${say?sayBox(q,dn):!dn&&canListen&&q.say?.m=='ar'?`<div style="margin-top:1rem"><button class="mic" data-voice>${micIcon}<span>Recite the answer</span></button></div>`:''}
  <div aria-live="polite" class="stack" style="margin-top:1.2rem">${dn?`<p><b>${right?'Correct.':say&&Q.said?'Not matched yet.':'Not this one.'}</b> ${esc(q.why)}</p>${say&&q.say?result(q):''}${Q.wait?'<p class="note">Asking the AI to compare the meaning…</p>':''}${strip(q.d,q.cue)}<div class="row"><button class="pri" data-next>${Q.i+1<Q.qs.length?'Next question':'See result'}</button>${!right&&say&&Q.said?'<button data-mine>I had it right</button><button data-retake>Try again</button>':''}</div>`:''}</div></div>${cuePage(q.d,dn?q.cue:{p:q.cue.p,...(q.hide?{p:q.cue.p}:{ask:q.cue.ask})},dn)}</div></div>`;
  if(q.hide&&!dn)$('.q .pg').style.visibility='hidden';
  if(dn)$('[data-next]').focus({preventScroll:true});
}
function quizOptions(){const say=st.how=='say';
  op.innerHTML=`<div class="dh"><h3>Options</h3><button class="x" data-close>Close</button></div><div class="ab"><h3>How you answer</h3><div class="seg" role="group" aria-label="How you answer"><button data-how="pick" aria-pressed="${!say}">Choose</button><button data-how="say" aria-pressed="${say}">Speak or type</button></div>
  <h3>Topic</h3><div class="kinds wrap" role="group" aria-label="Question topic"><button data-topic="all" aria-pressed="${Q.topic=='all'}">All ${Q.size.all.toLocaleString('en')}</button>${Object.entries(TOPICS).filter(([k])=>Q.size[k]).map(([k,l])=>`<button data-topic="${k}" aria-pressed="${Q.topic==k}">${l} ${Q.size[k].toLocaleString('en')}</button>`).join('')}</div></div>`;op.showModal()}
/* Writes what was heard into the box and compares it at once. */
function heard(t){
  if(!Q||Q.res)return;Q.said=t;P.touch();const q=Q.qs[Q.i],bx=$('#said');if(!bx)return;if(bx.value!=t){bx.value=t;bx.scrollTop=bx.scrollHeight}
  const r=check(q,t);$('#live').innerHTML=live(q,r);
  clearTimeout(Q.auto);
  // A full recitation is accepted by itself once the last word is heard.
  if(mic&&r.m=='ar'&&r.right&&r.at==r.all)Q.auto=setTimeout(()=>{if(Q&&!Q.res&&Q.qs[Q.i]==q)settle(r)},900);
}
function settle(r,pick=null){
  const q=Q.qs[Q.i];clearTimeout(Q.auto);hush();Q.res=r;Q.pick=pick;
  if(run)run.n++;
  if(r.right){Q.ok++;if(run)run.ok++;P.count('r')}else Q.miss.push(q);
  st.days[today()]=(st.days[today()]||0)+1;save();
  const ask=ai&&!r.right&&r.m=='en'&&Q.said.trim();Q.wait=!!ask;qdraw();if(ask)askAI(q,r);
}
const overturn=q=>{if(Q.res.right)return;Q.res.right=true;Q.ok++;if(run)run.ok++;P.count('r');const i=Q.miss.lastIndexOf(q);if(i>=0)Q.miss.splice(i,1)};
async function askAI(q,r){
  let j=null;try{const x=await fetch('/api/check',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({question:q.q,ayah:(q.ar||q.en||'').replace(/<[^>]+>/g,'').slice(0,1500),expected:q.say.t.slice(0,1500),said:Q.said.slice(0,1200)})});if(x.ok)j=await x.json()}catch{}
  if(!Q||Q.res!==r)return;Q.wait=false;
  r.ai=j?j.note:'The AI check did not answer. Judge this one yourself.';if(j?.verdict=='right')overturn(q);qdraw();
}
function toggleMic(){
  const q=Q.qs[Q.i];if(mic){mic.stop();return}
  Q.err='';const lang=q.say?.m=='ar'||Q.lang=='ar'?'ar-SA':'en-US';
  mic=listen({lang,before:$('#said')?.value||'',onText:heard,onEnd:m=>{mic=null;if(!Q||Q.res)return;if(m)Q.err=m;qdraw()}});qdraw();
}

/* ---------- method ---------- */
function method(){main.innerHTML=`<article class="prose"><h1>Why two pages at a time</h1>
<p class="lead">When your mushaf lies open, you see an odd page on the right and an even page on the left. That is one batch here, so the picture you memorized is the picture you are tested on.</p>
<h2>The page itself is a memory aid</h2><p>Your mushaf has 15 lines to a page and every page ends at the end of an ayah. The Turkish Encyclopedia of Islam says mushafs written this way were called <i>mushaf al-huffaz</i>, because they helped people who memorize. It also mentions a manuscript by Yaqut al-Musta'simi with the same layout, so the idea is older than print.</p>
<p>That is why the cards ask what opens a page, what closes it, how many ayahs it holds, and what a certain line begins with. The turn from one page to the next gets its own cards, since that join is not visible when you recite.</p>
<h2>How the early Muslims divided their revision</h2><p>Aws ibn Hudhayfah asked the Companions how they divided the Qur'an. They answered: three surahs, five, seven, nine, eleven, thirteen, then the mufassal. That is a full reading in seven days (Abu Dawud 1393).</p>
<p>The thirty equal parts came later. Ibn Taymiyyah writes that division by letter count began in Iraq in the time of al-Hajjaj, and he preferred stopping at whole surahs, because equal parts can cut a passage in the middle. So use the juz piles for steady daily work, and read whole surahs when you recite in prayer.</p>
<h2>Look-alike ayahs</h2><p>Scholars have written guides to similarly worded ayahs since early times, among them al-Kisa'i's <i>Mutashabih al-Qur'an</i> and al-Kirmani's <i>al-Burhan</i>. This app compares every ayah with the whole Qur'an by wording and shows the closest matches. A computer made that list, so your teacher's list comes first.</p>
<h2>How pages match the juz</h2><p>Ten- and twenty-page piles start at pages 1, 21, 41 and so on, so that each is a clean count of pages. In your mushaf most juz begin one page later: juz 2 on page 22, juz 3 on page 42. Juz 7 begins on page 121 and juz 11 on page 201. The last pile runs to page 604.</p>
<h2>When cards return</h2><p>A missed card comes back a few cards later and stays due today. A solid one returns after 1, 3, 7, 14 and then 30 days. Without an account, progress stays in this browser. With one, it follows you to your other devices.</p>
<h2>The steps of the day</h2><p>Today splits your goal into steps of about five minutes: recite the covered pages, recall with flashcards, understand the story, test yourself. The Recall step starts with cards that are due, older pages included. Do the steps in any order, or open every card, quiz and page yourself, because all practice counts. When you meet your goal, today's pages are marked as revised if you opened them, and tomorrow moves on.</p>
<h2>Daily goal, streak and points</h2><p>Practice time runs while a page, a card or a quiz is open and you are using it. It stops when you put the phone down. Lowering your goal starts the next day. A streak counts the days you met your goal, and every seven days earn a rest day, up to two, which covers a day you miss. Points stop growing after about half an hour, because a little every day holds the Quran better than one long evening.</p>
<h2>What an account stores</h2><p>Your email address, the name and country you choose, your groups, practice time, points and card progress. Other people see only your name, country, points and streak. Group chats are kept for 30 days, and the last 200 messages at most. Only the members can open them, but they are not end-to-end encrypted. Your email is used to sign you in, and for messages only if you agreed to them. You can delete the account and all of it under <a href="#/you">You</a>. Voice recordings are never stored.</p>
<h2>Answering by voice</h2><p>In a quiz or on a flashcard, press the microphone beside a question that asks you to recite. To speak or type every quiz answer, open Options and pick “Speak or type”. Recite or answer aloud and your words appear in the box while the app compares them with the answer. Recitation is matched word by word. An English meaning is matched on its key words, so if you said it well in other words, press “I had it right”.</p>
<p>The browser does the listening. Chrome, Edge, Safari and Samsung Internet usually support it, and most of them send the sound to their own speech service. This app does not record or store it. If your browser cannot listen, use the microphone on your phone's keyboard, or type.</p>
<p>Speech to text can tell which words you said. It cannot hear whether your makhraj, madd or ghunnah was right, and it may miss a wrong vowel. Your teacher's ear is still the test.</p>
<h2>Words, grammar and tajwid</h2><p>Uncommon words are the ones <i>al-Muyassar fi Gharib al-Qur'an</i> explains, plus words whose root comes twenty times or fewer in the Quran. Roots, word types and cases come from the Quranic Arabic Corpus. Tajwid rules were found by a computer applying a published rule set for Hafs from 'Asim to every ayah here. Rules that need a stop are marked as such.</p>
<h2>Sources</h2><ul>
<li>Page photos and page numbers: the Madinah mushaf file supplied for this project (King Fahd Complex).</li>
<li>Translation by Abdullah Yusuf Ali, and the transliteration, from the supplied Quran411 file.</li>
<li>Tafsir: Ibn Kathir, abridged English edition. Section titles are used in the cards, and the full text opens from an <a href="https://github.com/spa5k/tafsir_api">online copy</a>.</li>
<li>Reasons for revelation: <i>Asbab al-Nuzul</i> by al-Wahidi, in English, opened from the same online copy.</li>
<li>Arabic text on the cards: <a href="https://github.com/quran-ws/quran-text">quran-text</a> (CC BY 4.0), in the King Fahd Complex Hafs font.</li>
<li>Uncommon words: <i>al-Muyassar fi Gharib al-Qur'an</i>, from the same online copy. English under each word: <a href="https://www.npmjs.com/package/@kmaslesa/holy-quran-word-by-word-full-data">word by word data</a>.</li>
<li>Grammar: the <a href="http://corpus.quran.com">Quranic Arabic Corpus</a> by Kais Dukes (version 0.4), in the <a href="https://github.com/mustafa0x/quran-morphology">corrected Arabic edition</a>.</li>
<li>Tajwid: <a href="https://github.com/quran-ws/quran-tajweed">quran-tajweed</a> rules (CC BY 4.0), adapted: stored by word, and يا أيها counted as munfasil only.</li>
<li>Reading: <a href="https://islamansiklopedisi.org.tr/mushaf">Mushaf, TDV İslâm Ansiklopedisi</a>; <a href="https://islamqa.info/en/answers/109885/the-division-of-the-quran-into-parts-and-portions">The division of the Qur'an into parts</a>, which cites Abu Dawud 1393 and Majmu' al-Fatawa 13/409–416; <a href="https://dergipark.org.tr/en/pub/amailad/article/1840176">a study of verbal similarities in memorizing</a>.</li></ul>
<p>The page stories are retellings written for this app from the ayahs and Ibn Kathir's tafsir. They are a memory aid, not a tafsir. Please have a teacher check them before you share the app widely.</p></article>`}

/* ---------- routing and events ---------- */
let cur;
/* Practice time runs on the pages, cards and quizzes. Reading a page needs no touch for up to 3 minutes. */
const practising=()=>{const a=location.hash.split('/')[1];P.screen(en.open?0:dk.open?60:a=='b'?180:a=='q'?60:a=='j'||a=='h'?120:a=='g'&&acc.playing()?60:0)};
async function route(){
  const [,a,b,c]=location.hash.split('/');cur=null;acc.leaveRoom();practising();
  document.querySelectorAll('.top nav a').forEach(x=>{const h=x.getAttribute('href');x.toggleAttribute('aria-current',h==(run?'#/':['method','you','ranks'].includes(a)?'#/'+a:a=='join'||a=='g'?'#/g':['link','password'].includes(a)?'#/you':a?'#/piles':'#/'))});
  try{
    if(!a)await home();else if(a=='piles')piles();else if(a=='method')method();else if(a=='you')acc.you();else if(a=='ranks')await acc.ranks();else if(a=='g')await acc.together(b);else if(a=='join')await acc.join(b||'');else if(a=='link')acc.link(b||'');else if(a=='password')acc.password();else if(a=='q')await startQuiz(b,c);
    else if(a=='b'&&B(+b)){cur=await load(+b);await study(+b)}else if(a=='j'||a=='h')await pile(a,+b);else piles();
  }catch(e){console.error(e);main.innerHTML='<div class="stack"><h1>This page did not load</h1><p>Check your connection, then try again.</p><div><button data-retry>Try again</button></div></div>'}
  acc.placeChat();
}
const expand=r=>{const [s,x]=r.split(':'),[a,b]=x.split('-').map(Number);return Array.from({length:(b||a)-a+1},(_,i)=>`${s}:${a+i}`)};
document.addEventListener('click',e=>{
  const t=e.target.closest('button,[data-c]');if(!t)return;const d=t.dataset;
  if('retry'in d)route();
  else if(d.deck)openDeck(d.deck.split(',').map(Number)).catch(()=>alertLine('The cards did not load. Check your connection.'));
  else if(d.step)begin(d.step);
  else if('finish'in d)finish();
  else if('home'in d){if(here()=='#/')enter();else location.hash='#/'}
  else if('change'in d)changePages();
  else if('skip'in d){st.seen=1;save();home()}
  else if(d.place){by=d.place;t.parentElement.querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x==t));$('#pf').innerHTML=placeField()}
  else if(d.tab){showTab(d.tab);if(d.tab!='page')scrollTo(0,0)}
  else if(d.jump)$('#part'+d.jump).scrollIntoView({behavior:calm()});
  else if('opts'in d){if(dk.open)deckOptions();else quizOptions()}
  else if('cmic'in d)cardMic();
  else if('voice'in d){Q.voice=true;Q.lang='ar';qdraw();toggleMic()}
  else if('done'in d){st.plan.done=st.plan.done?null:today();if(st.plan.done)st.days[today()]=(st.days[today()]||0)+1;save();home()}
  else if('ics'in d)ics();
  else if(d.mode){mode=d.mode;document.querySelectorAll('[data-mode]').forEach(x=>x.setAttribute('aria-pressed',x.dataset.mode==mode));paint(cur)}
  else if(d.k){if(mode=='read')openAyah(d.k,cur);else document.querySelectorAll(`[data-c="${d.k}"]`).forEach(x=>x.classList.toggle('off'))}
  else if(d.find){const k=expand(d.find);showTab('page');paint(cur,k);const h=$(`[data-k="${k[0]}"]`);h?.scrollIntoView({block:'center',inline:'center',behavior:calm()})}
  else if(d.taf||d.rev)tafsir(t);
  else if('close'in d)t.closest('dialog').close();
  else if(d.kind){op.close();if(!D.step){st.kind=d.kind;save()}pick(d.kind)}
  else if('flip'in d)flip();
  else if(d.g)answer(+d.g);
  else if(d.o!=null)settle({m:'pick',right:+d.o==Q.qs[Q.i].r},+d.o);
  else if('next'in d){if(over())Q.qs.length=Q.i+1;Q.i++;fresh();qdraw();scrollTo(0,0)}
  else if('again'in d){deal();scrollTo(0,0)}
  else if(d.topic){op.close();if(!run){st.topic=d.topic;save()}deal(d.topic)}
  else if(d.how){op.close();if(d.how!=(st.how||'pick')){st.how=d.how;save();deal()}}
  else if(d.lang){Q.lang=d.lang;hush();qdraw()}
  else if('mic'in d)toggleMic();
  else if('choices'in d){hush();Q.choices=true;qdraw()}
  else if('check'in d){if(!Q.said.trim()){$('#said').focus();return}const r=check(Q.qs[Q.i],Q.said);if(r.m=='pick'&&r.i==null){$('#live').innerHTML='<p class="note" role="alert">That did not match one choice. Say its letter, or tap it.</p>';return}settle(r,r.i??null)}
  else if('mine'in d){overturn(Q.qs[Q.i]);qdraw()}
  else if('retake'in d){const q=Q.qs[Q.i],i=Q.miss.lastIndexOf(q);if(i>=0)Q.miss.splice(i,1);if(run)run.n--;const v=Q.voice;fresh();Q.voice=v;qdraw()}
});
const calm=()=>matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth';
const alertLine=m=>main.insertAdjacentHTML('afterbegin',`<p role="alert">${esc(m)}</p>`);
dk.addEventListener('keydown',e=>{if(!D||!D.list[D.i])return;if(D.open&&/^[123]$/.test(e.key)){e.preventDefault();answer(e.key-1)}});
dk.addEventListener('close',()=>{if(dk.open)return;practising();P.flush();hush();if(run?.deck)pause();if(D&&(D.done||D.step)&&!Q)route();D=null});
en.addEventListener('close',()=>{if(!en.open)practising()});
en.addEventListener('cancel',e=>{e.preventDefault();$('[data-home]',en).click()});
for(const x of [dk,ay,op])x.addEventListener('click',e=>{if(e.target==x)x.close()});
function ics(){
  const t=$('#rt').value||'06:00';st.time=t;save();const s=today().replace(/-/g,'')+'T'+t.replace(':','')+'00',url=location.href.split('#')[0];
  const f=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Safha Recall//EN','BEGIN:VEVENT',`UID:safha-daily-${Date.now()}@safha-recall`,`DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g,'')}`,`DTSTART:${s}`,'DURATION:PT20M','RRULE:FREQ=DAILY','SUMMARY:Quran revision: two pages',`DESCRIPTION:Open your two pages: ${url}`,`URL:${url}`,'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Quran revision','TRIGGER:PT0M','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([f],{type:'text/calendar'}));a.download='quran-revision.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5e3);
}
document.addEventListener('input',e=>{if(e.target.id=='said')heard(e.target.value)});
document.addEventListener('change',e=>{if(e.target.id=='surah'&&e.target.value)location.hash=`#/b/${e.target.value}`});
document.addEventListener('submit',e=>{
  const id=e.target.id;if(id!='hello'&&id!='move')return;e.preventDefault();setPages(+$('#place').value);
  if(id=='move'){ay.close();home();return}
  st.seen=1;save();P.setGoal(+new FormData(e.target).get('goal'));begin('recite');
});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mic)mic.stop()});
function enter(){
  hush();Q=null;[dk,ay,op,en].forEach(x=>x.open&&x.close());stepBar();
  return route().then(()=>{scrollTo(0,0);main.focus({preventScroll:true});if(run?.deck&&!dk.open)return openRecall()}).catch(()=>{pause();alertLine('The cards did not load. Check your connection.')});
}
addEventListener('hashchange',()=>{if(run&&run.hash!=here())pause();if(!run)tab='page';enter()});
get('data/index.json').then(async x=>{IX=x;acc.init({esc,st,save,IX,pp,route,load,loadWords,cuePage,practising,today:()=>planNow().b,pile:pileOf});acc.chip();await acc.callback();return route()}).catch(()=>{main.innerHTML='<h1>The app did not load</h1><p>Check your connection and refresh.</p>'});
if('serviceWorker'in navigator&&location.protocol=='https:')navigator.serviceWorker.register('sw.js').catch(()=>{});
