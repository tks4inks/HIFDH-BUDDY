/* The group chat panel. It floats over the pages, so friends can write while they revise. It asks for new messages
   every 5 seconds while open, every 2 during a game, every 30 while folded, and rests when the app is hidden or nobody has done anything for 15 minutes. */
import * as P from './practice.js';
const KEY='safha.chat',$=s=>document.querySelector(s);
/* The game (game.js) shares this poll: g.on is set while its screen is open. */
export const g={on:false,ver:'',fast:()=>false,take(){}};
export const act=async b=>{const j=await ask('POST',{game:b});if(j.game)g.take(j.game)};
export const refresh=()=>{used=Date.now();return poll()};
export const inRoom=()=>room?.id;
let S,room=null,tick='',v='',msgs=[],open_=false,seen=0,timer=0,used=0,note='',busy=false;
export const setup=s=>{S=s};
const keep=()=>{try{room?localStorage.setItem(KEY,JSON.stringify({room,open:open_,seen})):localStorage.removeItem(KEY)}catch{}};
/* After a reload the folded chat comes back. */
export function resume(){try{const x=JSON.parse(localStorage.getItem(KEY)||'null');if(x?.room?.id){room=x.room;seen=x.seen||0;open_=false;used=Date.now();draw();poll()}}catch{}}
export function open(g,show=true){if(room?.id!=g.id){tick=v='';msgs=[];seen=0}room={id:g.id,name:g.name,owner:!!g.owner};open_=show;note='';used=Date.now();draw();return poll()}
/* Puts the panel back after the page under it was redrawn: beside the game on a wide screen, floating elsewhere. */
export const place=()=>{if(room&&(!$('#chat')||$('#dock')||$('#chat').parentNode!=document.body))draw()};
addEventListener('resize',()=>{if($('#dock'))place()});
export function close(id){if(!room||(id&&id!=room.id))return;clearTimeout(timer);room=null;tick=v='';msgs=[];seen=0;keep();$('#chat')?.remove()}

async function ask(method='GET',body){
  for(let i=0;i<2;i++){
    if(!tick)tick=await S.ticket(room.id);
    const r=await fetch(`${S.base}/api/chat${method=='GET'?`?v=${encodeURIComponent(v)}${g.on?`&g=${g.ver}`:''}`:''}`,{method,headers:{authorization:`Ticket ${tick}`,...(body?{'content-type':'application/json'}:{})},body:body&&JSON.stringify(body)}),j=await r.json().catch(()=>null);
    if(r.status==401){tick='';continue}
    if(!r.ok||!j)throw Error(j?.error||'The chat is not available on this site yet.');
    return j;
  }
  throw Error('You are not in that group.');
}
function take(j){
  v=j.v;if(!j.m)return;const last=msgs.at(-1)?.t||0,first=!msgs.length;msgs=j.m;
  const fresh=msgs.filter(m=>!m.me&&m.t>Math.max(last,seen));
  if(open_)seen=msgs.at(-1)?.t||seen;else if(fresh.length&&!first)S.toast(`${fresh.at(-1).n}: ${[...fresh.at(-1).x].slice(0,80).join('')}`);
  keep();list();
}
async function poll(){
  clearTimeout(timer);if(!room||document.hidden)return;const id=room.id;
  try{const j=await ask();if(room?.id!=id)return;say('');take(j);if(g.on&&j.game)g.take(j.game)}catch(e){if(room?.id!=id)return;if(/not (in|found)|Sign in/i.test(e.message)){S.toast(e.message);return close()}if(e.name!='TypeError'||!/fetch|load failed|network/i.test(e.message))console.error(e);say(e instanceof TypeError?'No connection. Trying again.':e.message)}
  if(!room)return;
  const quiet=Date.now()-Math.max(used,msgs.at(-1)?.t||0);
  if(quiet>9e5)return say('Paused. Tap here to go on.');
  if(g.on&&g.fast())return void(timer=setTimeout(poll,2e3));
  timer=setTimeout(poll,open_||g.on?(quiet>18e4?15e3:5e3):3e4);
}
const say=t=>{note=t;const n=$('#chat .cn');if(n){n.textContent=t;n.hidden=!t}};
const wake=()=>{const slept=/^Paused/.test(note);used=Date.now();if(slept){say('');poll()}};
for(const e of ['pointerdown','keydown'])addEventListener(e,x=>{if(room&&x.isTrusted)wake()},{capture:true,passive:true});
document.addEventListener('visibilitychange',()=>{if(room&&!document.hidden){used=Date.now();poll()}});

const time=t=>{const d=new Date(t),same=d.toDateString()==new Date().toDateString();return d.toLocaleString([],same?{hour:'numeric',minute:'2-digit'}:{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})};
function list(){
  const l=$('#chat ol'),e=S.esc,b=$('#chat .bub');
  if(b){const n=msgs.filter(m=>!m.me&&m.t>seen).length;b.innerHTML=`Chat${n?` <b class="cnt">${n}<span class="vh"> new</span></b>`:''}`}
  if(!l)return;const low=l.scrollHeight-l.scrollTop-l.clientHeight<60||!l.dataset.on;
  l.innerHTML=msgs.length?msgs.map((m,i)=>{const p=msgs[i-1],join=p&&p.n==m.n&&!p.me==!m.me&&m.t-p.t<3e5;return `<li class="${m.me?'mine':''}">${join?'':`<p class="by"><b dir="auto">${m.me?'You':e(m.n)}</b> <time>${time(m.t)}</time></p>`}<div><p class="tx" dir="auto">${e(m.x)}</p>${m.me||room.owner?`<button class="quiet" data-cd="${e(m.id)}" aria-label="Delete this message">Delete</button>`:''}</div></li>`}).join(''):'<li class="none">No messages yet. Say salam and tell the group what you are revising.</li>';
  l.dataset.on=1;if(low)l.scrollTop=l.scrollHeight;
}
function draw(){
  let c=$('#chat');if(!c){c=document.createElement('aside');c.id='chat';c.setAttribute('aria-label','Group chat');}
  const home=open_&&$('#dock')?.offsetParent?$('#dock'):document.body,draft=$('#ct')?.value;if(c.parentNode!=home)home.append(c);
  c.className=(open_?'open':'')+(home!=document.body?' docked':'');
  c.innerHTML=open_?`<div class="ch"><h2>${S.esc(room.name)}</h2><button class="quiet" data-ch="fold">Fold</button><button class="quiet" data-ch="close">Close</button></div><ol aria-live="polite"></ol><button class="cn quiet" hidden></button>
  <div class="cq"><button data-ch="start">I am starting now</button><button data-ch="share">Share my practice</button></div>
  <form id="cf"><label class="vh" for="ct">Message</label><textarea id="ct" rows="1" maxlength="500" dir="auto" placeholder="Write to the group" enterkeyhint="send"></textarea><button class="pri">Send</button></form>`
  :`<button class="bub pri" data-ch="open" aria-label="Open the chat of ${S.esc(room.name)}"></button>`;
  if(draft&&$('#ct'))$('#ct').value=draft;if(open_)seen=msgs.at(-1)?.t||seen;keep();list();say(note);
}
async function send(text){
  if(busy||!text.trim())return false;busy=true;
  try{take(await ask('POST',{text}));say('');const l=$('#chat ol');if(l)l.scrollTop=l.scrollHeight;return true}catch(e){say(e instanceof TypeError?'Not sent. You are offline.':e.message);return false}finally{busy=false}
}
/* The pages someone has open, for "Share my practice". */
const where=()=>{const [,a,b]=location.hash.split('/');return a=='b'&&+b?`, on pages ${2*b-1} and ${2*b}`:''};
document.addEventListener('click',async e=>{
  const t=e.target.closest('#chat button');if(!t||!room)return;const d=t.dataset;
  if(d.ch=='open'){open_=true;draw();poll();$('#ct')?.focus()}
  else if(d.ch=='fold'){open_=false;draw()}
  else if(d.ch=='close')close();
  else if(d.ch=='start'){t.disabled=true;await send(`I am starting my ${P.day().goal} minutes now${where()}. Who is with me?`);t.disabled=false}
  else if(d.ch=='share'){t.disabled=true;const x=P.day(),s=P.myStreak().n;await send(`${Math.floor(x.seconds/60)} of ${x.goal} minutes today${where()}.${x.met?' Goal met.':''}${s>1?` ${s} days in a row.`:''}`);t.disabled=false}
  else if(d.cd){t.disabled=true;try{take(await ask('DELETE',{id:d.cd}))}catch(x){t.disabled=false;say(x.message)}}
});
document.addEventListener('submit',async e=>{if(e.target.id!='cf')return;e.preventDefault();const x=$('#ct'),s=x.value;if(await send(s)){if(x.value==s)x.value='';x.focus()}});
/* Enter sends, Shift and Enter starts a new line. On a touch keyboard Enter is a new line. */
document.addEventListener('keydown',e=>{if(e.target.id=='ct'&&e.key=='Enter'&&!e.shiftKey&&!e.isComposing&&matchMedia('(pointer:fine)').matches){e.preventDefault();$('#cf').requestSubmit()}});
