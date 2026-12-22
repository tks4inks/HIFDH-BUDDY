/* Practice time, daily goal, points and streak, kept on this device. Works offline and signed out.
   The phone app's lock reads window.safhaPractice and the "safha:practice" event:
   {date:'YYYY-MM-DD', seconds, goalSeconds, met} */
import {GOALS,MAX_SECONDS,points,streak} from './rules.js';
const KEY='safha.practice.v1';
export const today=(o=0)=>{const d=new Date();d.setDate(d.getDate()+o);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`};
let p;
const read=()=>{let x={};try{x=JSON.parse(localStorage.getItem(KEY)||'{}')||{}}catch{}
  // days: {day:{s,c,r own seconds, cards, right answers; os,oc,or the same from your other devices; g goal; m met; u not sent yet}}
  p={device:x.device||crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join(''),goal:GOALS.includes(x.goal)?x.goal:20,goalAt:x.goalAt||0,next:x.next||null,days:x.days||{}};
  if(p.next&&p.next.from<=today()){p.goal=p.next.goal;p.next=null}return p};
const write=()=>{try{localStorage.setItem(KEY,JSON.stringify(p))}catch{}};
read();write();

const row=(d=today())=>p.days[d]??={s:0,c:0,r:0,os:0,oc:0,or:0,g:p.goal,m:false};
const total=x=>({seconds:Math.min(MAX_SECONDS,(x.s||0)+(x.os||0)),cards:(x.c||0)+(x.oc||0),correct:(x.r||0)+(x.or||0),met:!!x.m});
export const day=(d=today())=>{const x=p.days[d]||{g:p.goal};const t=total(x);if(d==today())t.seconds=Math.min(MAX_SECONDS,t.seconds+Math.floor(pend.s));return{...t,goal:x.g||p.goal,points:points(t)}};
export const goal=()=>({now:p.days[today()]?.g||p.goal,next:p.next?.goal||null});
/* A higher goal starts now unless today is already met. A lower one starts tomorrow, so it is no way out of the phone lock. */
export function setGoal(g,at=Date.now()){
  if(!GOALS.includes(g))return;flush();const x=row(),first=!p.goalAt;p.goalAt=at;
  if(g==x.g){p.goal=g;p.next=null}else if(first||(g>x.g&&!x.m)){p.goal=x.g=g;p.next=null}else p.next={goal:g,from:today(1)};
  write();tell();
}
export function myStreak(){const s=streak(Object.keys(p.days).filter(d=>p.days[d].m)),t=today();return s.until&&s.until>=t?s:{...s,n:0,rests:0,until:null}}
export const weekPoints=()=>{const d=new Date(),n=(d.getDay()+6)%7;let sum=0;for(let i=0;i<=n;i++)sum+=day(today(-i)).points;return sum};

/* ---------- counting ---------- */
const pend={s:0,c:0,r:0};let limit=0,last=0,at=0,wrote=0;
/* Which screen is open: 0 = not practising, otherwise the seconds that may pass without a touch. */
export const screen=s=>{limit=s};
export const touch=()=>{last=Date.now()};
for(const e of ['pointerdown','keydown','wheel','scroll','input','touchmove'])addEventListener(e,x=>{if(x.isTrusted&&!x.target.closest?.('#chat'))touch()},{capture:true,passive:true});
export const count=(k,n=1)=>{pend[k]+=n;flush()};
export function flush(){
  if(!pend.s&&!pend.c&&!pend.r)return;
  read();const x=row(),s=Math.floor(pend.s);x.s=Math.min(MAX_SECONDS,x.s+s);x.c+=pend.c;x.r+=pend.r;pend.s-=s;pend.c=pend.r=0;x.u=1;
  if(!x.m&&total(x).seconds>=x.g*60)x.m=true;
  wrote=Date.now();write();tell();
}
const subs=[];export const onChange=f=>subs.push(f);
function tell(){
  const x=day(),was=window.safhaPractice,o={date:today(),seconds:x.seconds,goalSeconds:x.goal*60,met:x.met};
  window.safhaPractice=o;dispatchEvent(new CustomEvent('safha:practice',{detail:o}));
  const now=o.met&&was&&!was.met&&was.date==o.date;subs.forEach(f=>f(o,now));
}
setInterval(()=>{
  const n=Date.now(),dt=Math.min(2,(n-at)/1000);at=n;
  if(document.hidden||!limit||n-last>limit*1000){if(pend.s>=1)flush();else if(window.safhaPractice?.date!=today()){read();tell()}return}
  pend.s+=dt;const x=p.days[today()];
  if(n-wrote>5000||(!x?.m&&total(x||{}).seconds+Math.floor(pend.s)>=(x?.g||p.goal)*60))flush();else subs.forEach(f=>f(null));
},1000);
addEventListener('visibilitychange',()=>{at=Date.now();if(document.hidden)flush()});addEventListener('pagehide',flush);
addEventListener('storage',e=>{if(e.key==KEY){read();tell()}});

/* ---------- sending to and taking from the account ---------- */
export const outbox=()=>{flush();const lo=today(-14);return{device:p.device,goal:p.next?.goal||p.goal,goalAt:p.goalAt,days:Object.entries(p.days).filter(([d,x])=>x.u&&d>=lo).map(([d,x])=>({day:d,goal:x.g,seconds:x.s,cards:x.c,correct:x.r}))}};
export function inbox(r,sent){
  flush();read();
  for(const d of r.days){const x=row(d.day);if(!x.s&&d.met&&d.seconds<x.g*60)x.g=GOALS.filter(g=>g*60<=d.seconds).at(-1)||x.g;x.os=d.other;x.oc=d.otherCards;x.or=d.otherCorrect;x.m=x.m||d.met;const s=sent.find(q=>q.day==d.day);if(s&&s.seconds==x.s&&s.cards==x.c&&s.correct==x.r)delete x.u}
  const t=row();if(!t.m&&total(t).seconds>=t.g*60){t.m=true;t.u=1}
  write();
  if(r.goalAt>p.goalAt)setGoal(r.goal,r.goalAt);else tell();
}
/* Leaving an account or switching to another one must not carry one person's days into the next. */
export const forget=()=>{localStorage.removeItem(KEY);read();write();tell()};
tell();
