/* Sign-in, sync, leaderboards, friends groups and the "You" screen.
   The site signs people in with Netlify Identity, then keeps its own token, so a daily user stays signed in.
   In the phone app (window.safhaConfig, see native.js) sign-in happens in the phone's browser. */
import * as P from './practice.js';
import {GOALS,later} from './rules.js';
import * as chat from './chat.js';
import * as game from './game.js';
const $=(s,r=document)=>r.querySelector(s),main=$('#main'),store=(k,v)=>{try{if(v===undefined)return localStorage.getItem(k);v===null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}return null};
let A,token=store('safha.token'),me=null,groups=[];try{me=JSON.parse(store('safha.me')||'null')}catch{}
const app=window.safhaConfig,base=app?app.api||null:'',site=()=>(base||location.origin+location.pathname).replace(/\/$/,'');
/* A = {esc,st,save,IX,pp,route} from app.js */
export const init=a=>{A=a;game.init({...a,main,bySeg:()=>seg('by','What',BY,V.by)});st().dirty??={};if(token){if(Date.now()-(+store('safha.synced')||0)>6*36e5||Object.keys(st().dirty).length||P.outbox().days.length)sync();chat.resume()}};
const st=()=>A.st,esc=s=>A.esc(s),remember=m=>{me=m;store('safha.me',m?JSON.stringify(m):null)};
chat.setup({ticket:async id=>(await api(`groups/${id}/chat`,{method:'POST',body:{}})).ticket,base:base||'',esc,toast:t=>toast(t)});

class Err extends Error{constructor(m,status){super(m);this.status=status}}
async function api(path,{method='GET',body,...o}={}){
  if(base===null)throw new Err('Accounts are not connected in this app yet.',0);
  let r;try{r=await fetch(`${base}/api/${path}`,{method,headers:{...(token?{authorization:`Bearer ${token}`}:{}),...(body?{'content-type':'application/json'}:{})},body:body&&JSON.stringify(body),...o})}catch{throw new Err('No connection. Your practice is saved on this device and will be sent later.',0)}
  const j=await r.json().catch(()=>null);
  if(!r.ok||!j){if(r.status==401&&token&&path!='session'){token=null;store('safha.token',null)}throw new Err(j?.error||(r.status==404?'Accounts are not switched on for this site yet.':r.status==429?'Too many tries. Wait a minute.':'The server did not answer. Try again in a minute.'),r.status)}
  return j;
}
const identity=()=>import('./vendor/identity.js');

/* ---------- sync ---------- */
let busy=null,lastSync=0;
export function sync(){return busy??=run().catch(e=>{if(e.status!==0&&e.status!==401)console.warn('sync:',e.message)}).finally(()=>{busy=null})}
async function run(){
  if(!token)return;lastSync=Date.now();let more=true,rev=+store('safha.rev')||0,full=!rev&&!store('safha.full');
  for(let i=0;more&&i<20;i++){
    const o=P.outbox(),s=st(),ks=Object.keys(s.dirty).slice(0,40),want=new Set(ks),cards={};
    if(ks.length)for(const id in s.cards){const b=id.slice(0,id.indexOf('|'));if(want.has(b))(cards[b]??={})[id]=s.cards[id]}
    ks.forEach(k=>delete s.dirty[k]);let r;
    try{r=await api('sync',{method:'POST',body:{...o,cards,since:rev,full}})}catch(e){ks.forEach(k=>s.dirty[k]=1);throw e}
    if(!token)return;
    P.inbox(r,o.days);for(const c of r.cards)for(const id in c)s.cards[id]=later(s.cards[id],c[id]);
    rev=r.rev;A.save();store('safha.rev',String(rev));store('safha.full','1');store('safha.synced',String(Date.now()));full=false;more=r.more||Object.keys(s.dirty).length>0;
  }
}
P.onChange((o,justMet)=>{chip();if(justMet){const n=P.myStreak().n;toast(`Today's goal is met. ${n>1?`${n} days in a row.`:'Your streak starts today.'}`);if(token)sync()}});
/* Every sync wakes the database for about 5 minutes, which costs credits, so practice is sent when the app is left,
   at most every 15 minutes. Meeting the goal, the leaderboards and signing out send it at once. */
document.addEventListener('visibilitychange',()=>{if(token&&document.hidden&&Date.now()-lastSync>9e5&&(P.outbox().days.length||Object.keys(st().dirty).length))sync()});
addEventListener('online',()=>{if(token)sync()});

/* ---------- small pieces ---------- */
export function toast(t){$('.toast')?.remove();const d=document.createElement('div');d.className='toast';d.setAttribute('role','status');d.textContent=t;(document.querySelector('dialog[open]')||document.body).append(d);setTimeout(()=>d.remove(),6e3)}
export function chip(){const x=P.day(),el=$('#chip');if(!el)return;const m=Math.floor(x.seconds/60),t=x.met?`${m} min ✓`:`${m} of ${x.goal} min`;if(el.textContent!=t){el.textContent=t;el.setAttribute('aria-label',`Practice today: ${m} of ${x.goal} minutes`)}el.style.setProperty('--m',Math.min(100,x.seconds/x.goal/.6)+'%');el.classList.toggle('met',x.met);
  const big=$('#mins');if(big){big.textContent=m;$('#mbar').value=Math.min(x.goal*60,x.seconds);$('#pts').textContent=x.points}}
const seg=(name,label,l,cur)=>`<div class="seg" role="group" aria-label="${label}">${l.map(([v,t])=>`<button data-${name}="${v}" aria-pressed="${v==cur}">${t}</button>`).join('')}</div>`;
const goalPick=()=>{const g=P.goal();return `<label>Daily goal <select id="goal">${GOALS.map(x=>`<option value="${x}" ${x==(g.next||g.now)?'selected':''}>${x} minutes</option>`).join('')}</select></label>${g.next?`<p class="note">Changes to ${g.next} minutes tomorrow. Today stays at ${g.now}.</p>`:''}`};
const DAYS=['Su','Mo','Tu','We','Th','Fr','Sa'],plural=(n,w)=>`${n} ${w}${n==1?'':'s'}`;
function dots(n){let h='';for(let i=n-1;i>=0;i--){const d=P.today(-i),x=P.day(d),w=new Date(d+'T12:00').getDay();h+=`<li class="${x.met?'met':x.seconds>=60?'some':''} ${i?'':'now'}"><span aria-hidden="true">${DAYS[w]}</span><i title="${d}: ${Math.floor(x.seconds/60)} min"></i><span class="vh">${d}: ${x.met?'goal met':plural(Math.floor(x.seconds/60),'minute')}</span></li>`}return `<ul class="dots">${h}</ul>`}
const streakLine=s=>s.n?`${plural(s.n,'day')} in a row`:'No streak yet';
const restLine=s=>s.rests?`${plural(s.rests,'rest day')} saved. A missed day will use one.`:s.n?`${plural(7-s.n%7,'more day')} ${s.n%7==6?'earns':'earn'} a rest day.`:'Meet your goal today to start one.';
/* The panel on the Today screen. */
export function panel(){
  const x=P.day(),s=P.myStreak(),m=Math.floor(x.seconds/60);
  return `<section class="sec habit"><div class="stack"><h2>Today's practice</h2><p class="mins"><b id="mins">${m}</b> of ${x.goal} minutes</p><progress id="mbar" max="${x.goal*60}" value="${Math.min(x.goal*60,x.seconds)}" aria-label="Practice today"></progress>
  <div class="row">${goalPick()}</div></div>
  <div class="stack"><h2>${streakLine(s)}</h2>${dots(7)}<p class="note">${restLine(s)}</p></div>
  <div class="stack"><h2><span id="pts">${x.points}</span> points today</h2><p id="chase">${token?`${P.weekPoints()} this week.`:'Sign in to keep your streak on every device and compare with friends.'}</p><p><a href="#/ranks">${token?'See the leaderboards':'Sign in or create an account'}</a></p></div></section>`;
}
/* One line about the person just ahead: the nearest group first, then everyone. Asked only just after a sync, while the database is awake. */
let chased={at:0,h:store('safha.chase')||''};
export async function chase(){
  if(!token||!me?.name)return;
  if(busy)await busy;
  if(chased.at<lastSync&&Date.now()-lastSync<2e5){chased={at:Date.now(),h:''};try{if(!groups.length)groups=(await api('groups')).groups;const g=groups[0],b=await api(`board?by=points&day=${P.today()}&${g?`scope=group&group=${g.id}`:'scope=global'}`),i=b.rows.findIndex(r=>r.me),a=i>0?b.rows.slice(0,i).reverse().find(r=>r.value>b.me.value):null,where=g?`in ${esc(g.name)}`:'overall';
    chased.h=!b.me?'':a?`You are number ${b.me.rank} ${where}, ${plural(a.value-b.me.value,'point')} behind ${esc(a.name)}.`:b.total>1&&b.me.value?`You are first ${where} this week.`:'';store('safha.chase',chased.h)}catch{}}
  if(chased.h&&$('#chase'))$('#chase').innerHTML=chased.h;
}

/* ---------- signing in ---------- */
let form={mode:'in',msg:'',err:''},google=true;
const say=(k,m)=>{form.err=form.msg='';form[k]=m;const b=$('#fmsg');if(b){b.textContent=m;b.className=k=='err'?'err':'okmsg'}};
function signIn(why){
  if(base===null)return `<div class="box stack"><p>${why}</p><p>Accounts are not connected in this app yet. Your practice, goal and streak still work on this phone.</p></div>`;
  if(app)return `<div class="box stack"><p>${why}</p><button class="pri" data-ac="native">Sign in with your browser</button><p id="fmsg" role="status"></p></div>`;
  const up=form.mode=='up',lost=form.mode=='lost';
  return `<div class="box stack"><p>${why}</p>${google&&!lost?'<button class="pri" data-ac="google">Continue with Google</button><p class="or">or use any email address</p>':''}
  ${lost?'':seg('fm','Account',[['in','Sign in'],['up','Create account']],form.mode)}
  <form id="auth" class="stack"><label class="fl">Email <input type="email" name="email" autocomplete="email" required></label>${lost?'':`<label class="fl">Password <input type="password" name="pw" autocomplete="${up?'new':'current'}-password" minlength="${up?8:1}" required></label>`}
  <button class="${google&&!lost?'':'pri'}">${lost?'Send a reset link':up?'Create account':'Sign in'}</button></form>
  <p id="fmsg" role="status" class="${form.err?'err':'okmsg'}">${esc(form.err||form.msg)}</p>
  <p class="note">${lost?'<button class="quiet" data-fm="in">Back to sign in</button>':'<button class="quiet" data-fm="lost">Forgot your password?</button>'}</p></div>`;
}
async function askSettings(){if(app||base===null)return;try{const s=await(await identity()).getSettings();if(google!=!!s.providers?.google){google=!!s.providers?.google;if($('#auth')&&!$('#auth').email.value)A.route()}}catch{google=false;const b=$('[data-ac=google]');if(b&&!$('#auth').email.value)A.route()}}
const human=e=>{const c=e?.cause,m=String(c?.json?.error_description||c?.json?.msg||e?.message||e);if(c?.status==404)return 'Sign-in is not switched on for this site yet.';return /not confirmed/i.test(m)?'Open the link in the email we sent you, then sign in.':/grant|password|no user/i.test(m)&&!/at least|characters/i.test(m)?'That email and password do not match.':/already/i.test(m)?'That email already has an account. Sign in instead.':/failed to fetch|load failed|networkerror/i.test(m)?'No connection. Try again when you are online.':/not found|JSON|unavailable/i.test(m)?'Sign-in is not switched on for this site yet.':m};
/* Signing in can leave this page, so remember where the person was. */
const comeBack=()=>{if(/^#\/(link|join|g|ranks)\b/.test(location.hash))store('safha.next',location.hash)};
/* Identity has signed the person in. Swap that for our own token, then end the Identity session. */
async function enter(){
  const r=await api('session',{method:'POST'});await adopt(r);try{await(await identity()).logout()}catch{}
}
async function adopt(r){
  const prev=store('safha.who');
  if(prev&&prev!=r.me.email){P.forget();st().cards={};st().days={};st().dirty={}}
  else for(const id in st().cards)st().dirty[id.slice(0,id.indexOf('|'))]=1;
  store('safha.rev',null);store('safha.full',null);store('safha.who',r.me.email);token=r.token;store('safha.token',token);remember(r.me);A.save();
  await busy;await sync();
}
/* Returns true when the address held a sign-in result and has been dealt with. */
export async function callback(){
  if(app||!/^#(.*&)?(access_token|confirmation_token|recovery_token|invite_token|email_change_token|error)=/.test(location.hash))return false;
  const go=h=>{history.replaceState(null,'',location.pathname+(h||'#/you'))};
  try{
    if(/[#&]error=/.test(location.hash))throw Error(new URLSearchParams(location.hash.slice(1)).get('error_description')||'Sign-in was cancelled.');
    const r=await(await identity()).handleAuthCallback();
    if(r?.type=='recovery'){go('#/password');return true}
    await enter();const n=store('safha.next');store('safha.next',null);go(n);
  }catch(e){form.err=human(e);go('#/you')}
  return true;
}
export function password(){main.innerHTML=`<div class="stack narrow"><h1>Choose a new password</h1><form id="newpw" class="box stack"><label class="fl">New password <input type="password" name="pw" autocomplete="new-password" minlength="8" required></label><button class="pri">Save password</button><p id="fmsg" role="status"></p></form></div>`}
async function native(){
  let l;try{l=await api('link/start',{method:'POST',body:{}})}catch(e){return say('err',e.message)}
  say('msg',`Your code is ${l.id.slice(0,4)}-${l.id.slice(4)}. Sign in in the browser and check that it shows the same code.`);app.openUrl(`${site()}/#/link/${l.id}`);
  const end=Date.now()+15*6e4;
  const poll=async()=>{if(token||Date.now()>end)return;try{const r=await api('link/poll',{method:'POST',body:{secret:l.secret}});if(r.token){await adopt(r);return A.route()}}catch(e){if(e.status==410)return say('err',e.message)}setTimeout(poll,3e3)};setTimeout(poll,3e3);
}
export function link(id){
  store('safha.next',location.hash);
  const code=/^[A-Z0-9]{8}$/.test(id)?`${id.slice(0,4)}-${id.slice(4)}`:'';
  main.innerHTML=`<div class="stack narrow"><h1>Sign in to the phone app</h1>${!code?'<p>This link is not complete. Start again in the app.</p>':token?`<div class="box stack"><p>The app on your phone should show this code:</p><p class="big">${code}</p><p>Only continue if you just asked for this in your own app. It will be signed in as <b>${esc(me?.email||'')}</b>.</p><button class="pri" data-ac="approve" data-id="${id}">The codes match, sign me in</button><p id="fmsg" role="status"></p></div>`:signIn('Sign in here first. Then you confirm the code from your phone.')}</div>`;
  if(!token)askSettings();else store('safha.next',null);
}

/* ---------- profile ---------- */
const CC='AF AL DZ AS AD AO AI AG AR AM AW AU AT AZ BS BH BD BB BY BE BZ BJ BM BT BO BA BW BR BN BG BF BI KH CM CA CV KY CF TD CL CN CO KM CG CD CK CR CI HR CU CW CY CZ DK DJ DM DO EC EG SV GQ ER EE SZ ET FJ FI FR GF PF GA GM GE DE GH GI GR GL GD GP GU GT GG GN GW GY HT HN HK HU IS IN ID IR IQ IE IM IL IT JM JP JE JO KZ KE KI KP KR XK KW KG LA LV LB LS LR LY LI LT LU MO MG MW MY MV ML MT MH MQ MR MU YT MX FM MD MC MN ME MS MA MZ MM NA NR NP NL NC NZ NI NE NG MK MP NO OM PK PW PS PA PG PY PE PH PL PT PR QA RE RO RU RW KN LC VC WS SM ST SA SN RS SC SL SG SX SK SI SB SO ZA SS ES LK SD SR SE CH SY TW TJ TZ TH TL TG TO TT TN TR TM TC UG UA AE GB US UY UZ VU VA VE VN VG VI YE ZM ZW'.split(' ');
let names;try{names=new Intl.DisplayNames(['en'],{type:'region'})}catch{}
const land=c=>{try{return names?.of(c)||c}catch{return c}};
function profile(first){
  const c=me.country||me.suggest||'';
  return `<form id="profile" class="box stack"><label class="fl">Name on the leaderboards <input name="name" value="${esc(me.name||'')}" minlength="2" maxlength="24" autocomplete="nickname" required></label>
  <label class="fl">Country <select name="country"><option value="">Do not say</option>${CC.map(x=>[x,land(x)]).sort((a,b)=>a[1].localeCompare(b[1])).map(([x,n])=>`<option value="${x}" ${x==c?'selected':''}>${esc(n)}</option>`).join('')}</select></label>
  <label class="ck"><input type="checkbox" name="public" ${me.public||first?'checked':''}> <span>Show my name, country, points and streak on the public leaderboards. Friends in your groups always see them.</span></label>
  <label class="ck"><input type="checkbox" name="mail" ${me.mail?'checked':''}> <span>Send me emails about Quran revision and news of this app.</span></label>
  <div class="row"><button class="pri">Save</button></div><p id="fmsg" role="status"></p><p class="note">Your email address is never shown to other people.</p></form>`;
}
const needName=t=>`<div class="stack narrow"><h1>${t}</h1><p class="lead">Choose the name others will see.</p>${profile(true)}</div>`;

/* ---------- the mushaf map and milestones ---------- */
function progress(){const m={},t=P.today();for(const id in st().cards){const b=id.slice(0,id.indexOf('|')),c=st().cards[id],x=m[b]??={n:0,s:0,due:0};x.n++;x.s+=c[0];if(c[1]<=t)x.due++}for(const b in m)m[b].pct=Math.min(100,Math.round(m[b].s/(5*Math.max(m[b].n,40))*100));return m}
const STREAKS=[3,7,14,30,60,100,180,365],PAGES=[2,10,20,50,100,200,302,604];
function journey(){
  const m=progress(),pages=Object.keys(m).length*2,s=P.myStreak();
  const step=(l,v,f)=>{const n=l.find(x=>x>v),d=l.filter(x=>x<=v);return `<li><p><b>${n?f(n):'Every step reached'}</b>${n?` <span class="note">${v} of ${n}</span>`:''}</p><progress max="${n||1}" value="${n?v:1}" aria-label="${n?f(n):'Done'}"></progress>${d.length?`<p class="note">Reached: ${d.join(', ')}</p>`:''}</li>`};
  return `<section class="sec"><h2>Your mushaf</h2><p style="margin-top:.6rem">You have practised ${pages} of 604 pages here. A square is two pages, a row is a juz, and it darkens as your recall of them gets stronger.</p>
  <div class="map">${A.IX.piles.map(j=>{const bs=j.h.flatMap(h=>h.b);return `<div><a href="#/j/${j.n}" aria-label="Juz ${j.n}">${j.n}</a>${bs.map(b=>`<a class="c" href="#/b/${b}" style="--p:${m[b]?Math.max(18,m[b].pct):0}%" title="Pages ${A.pp(b)}" aria-label="Pages ${A.pp(b)}, strength ${m[b]?.pct||0}%"></a>`).join('')}</div>`}).join('')}</div></section>
  <section class="sec"><h2>Next milestones</h2><ul class="steps">${step(STREAKS,s.best,n=>`${n} days in a row`)}${step(PAGES,pages,n=>n==604?'The whole Quran':n==302?'Half the Quran':`${n} pages`)}</ul></section>`;
}
export function you(){
  if(token&&me&&!me.name){main.innerHTML=needName('Welcome');return}
  const s=P.myStreak(),x=P.day();
  main.innerHTML=`<h1>${me?.name&&token?esc(me.name):'You'}</h1>
  <section class="habit" style="margin-top:1.4rem"><div class="stack"><h2>${streakLine(s)}</h2><p>Best so far: ${plural(s.best,'day')}. ${restLine(s)}</p></div><div class="stack"><h2>${Math.floor(x.seconds/60)} of ${x.goal} minutes</h2>${goalPick()}</div><div class="stack"><h2>${P.weekPoints()} points</h2><p>This week, starting Monday. <a href="#/ranks">Leaderboards</a></p></div></section>
  <section class="sec"><h2>The last four weeks</h2>${dots(28)}</section>${journey()}
  <section class="sec narrow"><h2>${token?'Your account':'Sign in'}</h2><div style="margin-top:1rem">${token&&me?`<p style="margin-bottom:1rem">Signed in as ${esc(me.email)}.</p>${profile()}
  <div class="row" style="margin-top:1.2rem"><button data-ac="out">Sign out</button><button class="miss" data-ac="del">Delete my account</button></div><p id="amsg" role="status"></p>
  ${me.admin?'<div class="box stack" style="margin-top:2rem"><h3>Email list</h3><p>You see this because you own the app. The file marks who agreed to receive email. Write only to those people.</p><div class="row"><button data-ac="emails">Download the email list</button></div><p id="emsg" role="status"></p></div>':''}`:signIn('Keep your progress on every device, join the leaderboards and make a private group with your friends.')}</div></section>
  <p class="sec"><a href="#/method">How the app works, and its sources</a></p>`;
  form.err=form.msg='';
  if(!token)askSettings();
  else api('me').then(r=>{const old=JSON.stringify(me);remember(r.me);if(JSON.stringify(me)!=old&&location.hash=='#/you'&&!$('#profile')?.contains(document.activeElement))you()}).catch(e=>{if(e.status==401)A.route()});
}

/* ---------- leaderboards ---------- */
const V={scope:'global',by:'week'},BY=[['week','This week'],['all','All time'],['streak','Daily streak']];let seq=0;
export async function ranks(){
  if(!token){main.innerHTML=`<div class="stack narrow"><h1>Leaderboards</h1><p class="lead">See how your week compares with everyone, with your country, or only with friends in a private group.</p>${signIn('An account is free.')}</div>`;form.err=form.msg='';askSettings();return}
  if(!me?.name){main.innerHTML=needName('Leaderboards');return}
  main.innerHTML=`<h1>Leaderboards</h1><div class="bar"><div class="kinds" role="group" aria-label="Who" id="who"></div>${seg('by','What',BY,V.by)}</div><div id="board" aria-live="polite"><p class="wait">Loading…</p></div>`;
  who();const n=++seq;
  try{await sync();groups=(await api('groups')).groups;if(n!=seq||!$('#who'))return;if(V.scope.length>9&&!groups.some(g=>g.id==V.scope))V.scope='global';who();await board()}catch(e){if(n==seq&&$('#board'))token?$('#board').innerHTML=`<p role="alert">${esc(e.message)}</p><button data-retry style="margin-top:1rem">Try again</button>`:A.route()}
}
const who=()=>{if($('#who'))$('#who').innerHTML=[['global','Everyone'],['country',me.country?esc(land(me.country)):'My country'],...groups.map(g=>[g.id,esc(g.name)]),['new','New group']].map(([v,t])=>`<button data-scope="${v}" aria-pressed="${v==V.scope}">${t}</button>`).join('')};
const newGroup=`<div class="two"><form id="mk" class="box stack"><h2>Start a private group</h2><label class="fl">Group name <input name="name" minlength="2" maxlength="40" required></label><button class="pri">Make the group</button></form><form id="jn" class="box stack"><h2>Join with a code</h2><label class="fl">Code <input name="code" minlength="8" maxlength="9" autocapitalize="characters" autocomplete="off" required></label><button>Join</button></form></div><p id="fmsg" role="status" style="margin-top:1rem"></p>`;
async function board(){
  const el=$('#board'),n=++seq;
  if(V.scope=='new'){el.innerHTML=newGroup;return}
  const g=groups.find(x=>x.id==V.scope),b=await api(`board?scope=${g?'group&group='+g.id:V.scope}&by=${V.by=='streak'?'streak':'points'}&period=${V.by}&day=${P.today()}`);if(n!=seq||!$('#board'))return;
  const unit=v=>V.by=='streak'?plural(v,'day'):plural(v,'point'),i=b.rows.findIndex(r=>r.me),up=i>0?b.rows.slice(0,i).reverse().find(r=>r.value>b.me.value):null;let last=0;
  const note=!b.group&&!b.listed?'You are hidden from the public leaderboards. You can change that under <a href="#/you">You</a>.':V.scope=='country'&&!me.country?'Choose your country under <a href="#/you">You</a> to see this board.':!b.me?`Practise today to get on this board.`:up?`You are number ${b.me.rank} of ${b.total}. ${unit(up.value-b.me.value)} more and you catch ${esc(up.name)}`.replace(/\.?$/,'.'):b.total>1?`You are number ${b.me.rank} of ${b.total}.`:b.group?'Only you so far. Invite someone.':'You are the first one here.';
  el.innerHTML=`<p class="lead">${note}</p>${b.rows.length?`<ol class="ranks">${b.rows.map(r=>{const gap=r.pos>last+1;last=r.pos;return `${gap?'<li class="gapr" aria-hidden="true">…</li>':''}<li class="${r.me?'me':''}"><span class="rk">${r.rank}</span><span class="nm"><b dir="auto">${esc(r.name)}</b>${r.me?' <span class="note">you</span>':''}<span class="note">${[r.country&&V.scope!='country'?esc(land(r.country)):'',r.today?'goal met today':'',r.best>r.value?`best ${r.best}`:''].filter(Boolean).join(' · ')}</span></span><span class="vl">${unit(r.value)}</span>${r.id?`<button class="quiet" data-ac="${b.group?'kick':'hide'}" data-id="${r.id}" aria-label="Remove ${esc(r.name)}">Remove</button>`:''}</li>`}).join('')}</ol>`:''}
  ${g?`<div class="row" style="margin-top:1.5rem" ${$('#game')?'hidden':''}><a class="btn pri" href="#/g/${g.id}">Play and chat together</a></div><div class="box stack" style="margin-top:2rem"><h3>Invite friends to ${esc(g.name)}</h3><p>Send them this link, or the code <b>${g.code.slice(0,4)}-${g.code.slice(4)}</b>. ${plural(b.group.size,'person').replace('persons','people')} in the group.</p><div class="row"><button class="pri" data-ac="share">Share the invite link</button>${g.owner?'<button data-ac="recode">Make a new link</button><button class="miss" data-ac="gdel">Delete the group</button>':'<button data-ac="leave">Leave the group</button>'}</div><p id="fmsg" role="status"></p></div>`:''}
  <p class="note" style="margin-top:1.5rem">A day gives 10 points a minute up to 30 minutes, up to 200 for cards and right answers, and 50 for meeting your goal. Marking a card “Missed” costs nothing, so be honest.</p>`;
}
/* The groups screen, and one group's room with its rounds (game.js). */
export async function together(id){
  if(!token||!me?.name){main.innerHTML=token?needName('Groups'):`<div class="stack narrow"><h1>Groups</h1><p class="lead">Make a private group, play recall rounds together, each in your own time, and talk while you revise.</p>${signIn('An account is free.')}</div>`;form.err=form.msg='';if(!token)askSettings();return}
  const n=++seq,here=location.hash;if(!groups.length||!groups.some(g=>g.id==id)){main.innerHTML='<p class="wait">Loading…</p>';groups=(await api('groups')).groups;if(n!=seq||here!=location.hash)return}
  const g=groups.find(g=>g.id==id);
  if(!g){main.innerHTML=`<h1>Groups</h1><p class="lead" style="margin:.6rem 0 1.4rem">Play recall rounds with friends in your own time, talk while you revise, and see who is ahead.</p>${groups.length?`<ul class="tiles">${groups.map(g=>`<li><a class="tile" href="#/g/${g.id}"><b dir="auto">${esc(g.name)}</b><span>${plural(g.size,'person').replace('persons','people')}</span></a></li>`).join('')}</ul>`:''}<section class="sec">${newGroup}</section>`;return}
  V.scope=g.id;await game.room(g);if($('#board')&&location.hash==here)await board().catch(e=>{const b=$('#board');if(b)b.innerHTML=`<p role="alert">${esc(e.message)}</p>`});
}
export const leaveRoom=()=>{if(!/^#\/g\/./.test(location.hash))game.leave()},playing=()=>game.playing(),placeChat=()=>chat.place();
export async function join(code){
  if(!token||!me?.name){store('safha.next',location.hash);main.innerHTML=token?needName('You are invited to a group'):`<div class="stack narrow"><h1>You are invited to a group</h1>${signIn('Sign in or create a free account to join your friends.')}</div>`;if(!token)askSettings();return}
  store('safha.next',null);
  try{const r=await api('groups/join',{method:'POST',body:{code}});groups=r.groups;history.replaceState(null,'','#/g/'+r.id);await A.route()}catch(e){main.innerHTML=`<div class="stack narrow"><h1>That did not work</h1><p>${esc(e.message)}</p><p><a href="#/ranks">Go to the leaderboards</a></p></div>`}
}

/* ---------- events ---------- */
let sure=null;
/* A second press on the same button within 5 seconds confirms it. */
const confirmed=(t,label)=>{if(sure==t){sure=null;return true}sure=t;const was=t.textContent;t.textContent=label;setTimeout(()=>{if(sure==t)sure=null;t.textContent=was},5e3);return false};
document.addEventListener('click',async e=>{
  const t=e.target.closest('button');if(!t)return;const d=t.dataset,g=groups.find(x=>x.id==V.scope);
  try{
    if(d.scope){V.scope=d.scope;who();$('#board').innerHTML='<p class="wait">Loading…</p>';await board()}
    else if(d.by){V.by=d.by;document.querySelectorAll('[data-by]').forEach(x=>x.setAttribute('aria-pressed',x==t));if(V.scope!='new')await board()}
    else if(d.fm){form.mode=d.fm;form.err=form.msg='';A.route()}
    else if(d.ac=='google'){comeBack();(await identity()).oauthLogin('google')}
    else if(d.ac=='native'){t.disabled=true;await native();t.disabled=false}
    else if(d.ac=='approve'){t.disabled=true;await api('link/approve',{method:'POST',body:{id:d.id}});main.innerHTML='<div class="stack narrow"><h1>Done</h1><p class="lead">Go back to the Safha Recall app. It signs in by itself in a few seconds.</p></div>'}
    else if(d.ac=='out'){await sync();await api('session',{method:'DELETE'}).catch(()=>{});token=null;store('safha.token',null);store('safha.chase',null);chased={at:0,h:''};remember(null);groups=[];chat.close();A.route()}
    else if(d.ac=='del'){if(!confirmed(t,'Press again to delete for good'))return;await api('me',{method:'DELETE'});for(const k of ['token','rev','full','who','chase','synced'])store('safha.'+k,null);token=null;chat.close();remember(null);groups=[];A.route();toast('Your account and its data are deleted. This device keeps its own progress.')}
    else if(d.ac=='emails'){const r=await api('emails'),a=document.createElement('a');a.href=URL.createObjectURL(new Blob([r.csv],{type:'text/csv'}));a.download=`safha-emails-${P.today()}.csv`;a.click();$('#emsg').textContent=`${plural(r.count,'account')}, ${r.agreed} agreed to email.`}
    else if(d.ac=='share'){const url=`${site()}/#/join/${g.code}`;if(navigator.share)await navigator.share({title:g.name,text:`Join my Quran revision group "${g.name}"`,url}).catch(()=>{});else{await navigator.clipboard.writeText(url);say('msg','Link copied.')}}
    else if(d.ac=='recode'){groups=(await api(`groups/${g.id}/code`,{method:'POST',body:{}})).groups;await board();say('msg','The old link no longer works.')}
    else if(d.ac=='kick'||d.ac=='hide'){if(!confirmed(t,'Sure?'))return;d.ac=='kick'?groups=(await api(`groups/${g.id}/remove`,{method:'POST',body:{id:d.id}})).groups:await api('hide',{method:'POST',body:{id:d.id}});await board()}
    else if(d.ac=='leave'||d.ac=='gdel'){if(!confirmed(t,'Press again to confirm'))return;groups=(await api(d.ac=='leave'?`groups/${g.id}/leave`:`groups/${g.id}`,{method:d.ac=='leave'?'POST':'DELETE',body:{}})).groups;chat.close(g.id);V.scope='global';if($('#game'))location.hash='#/g';else{who();await board()}}
  }catch(x){if(d.ac=='google'){if(!/Redirecting/.test(x.message))say('err',human(x));return}t.disabled=false;const b=$('#amsg')&&['out','del'].includes(d.ac)?$('#amsg'):$('#fmsg')||$('#emsg');if(b){b.textContent=x.message;b.className='err'}else if($('#board'))$('#board').innerHTML=`<p role="alert">${esc(x.message)}</p>`}
});
document.addEventListener('submit',async e=>{
  const f=e.target;if(!['auth','newpw','profile','mk','jn'].includes(f.id))return;e.preventDefault();const v=Object.fromEntries(new FormData(f)),b=f.querySelector('button.pri')||f.querySelector('button');b.disabled=true;say('msg','One moment…');
  try{
    if(f.id=='auth'){const I=await identity();
      comeBack();
      if(form.mode=='lost'){await I.requestPasswordRecovery(v.email);say('msg','If that address has an account, a reset link is on its way.')}
      else if(form.mode=='up'){const u=await I.signup(v.email,v.pw);if(u.confirmedAt){await enter();A.route()}else say('msg',`We sent a link to ${v.email}. Open it to finish. Check the spam folder too.`)}
      else{await I.login(v.email,v.pw);await enter();A.route()}
    }else if(f.id=='newpw'){await(await identity()).updateUser({password:v.pw});await enter();location.hash='#/you'}
    else if(f.id=='profile'){const first=!me.name;remember((await api('me',{method:'PATCH',body:{name:v.name,country:v.country,public:!!v.public,mail:!!v.mail}})).me);chased.at=0;if(first)A.route();else say('msg','Saved.')}
    else{const r=await api(f.id=='mk'?'groups':'groups/join',{method:'POST',body:v});groups=r.groups;location.hash='#/g/'+r.id}
  }catch(x){say('err',['auth','newpw'].includes(f.id)?human(x):x.message)}
  b.disabled=false;
});
document.addEventListener('change',e=>{if(e.target.id=='goal'){P.setGoal(+e.target.value);A.route();if(token)sync()}});
