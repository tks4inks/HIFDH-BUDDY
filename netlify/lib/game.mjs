/* The group game: a board of topics and points that everyone in the group plays at the same time.
   One person picks a tile, all answer it, each right answer earns the tile, the fastest right one earns 50 more and picks next.
   Pure functions over one plain object, so the whole game can be tested without a server.
   st: 'none' | 'board' (waiting for a pick) | 'ask' | 'show' (answer revealed) | 'end' */
export const LIMIT=40,LIMIT_SELF=75;
const AWAY=4e4,SHOW=3e4,IDLE=15*6e4,LATE=2500;
export const NONE={ver:1,st:'none',p:[],wins:{}};
const str=(v,n)=>typeof v=='string'?v.slice(0,n):'',int=(v,a,b)=>Number.isInteger(v)&&v>=a&&v<=b;
const key=k=>typeof k=='string'&&/^\d{1,3}:\d{1,3}$/.test(k),keys=l=>Array.isArray(l)?l.filter(key).slice(0,60):undefined;
/* Questions are made on a member's device, so nothing in them is trusted: only known fields, of known shape, are kept. */
function cleanCue(c){if(!c||!int(c.p,1,604))return null;
  const ask=Array.isArray(c.ask)?c.ask.filter(r=>Array.isArray(r)&&r.length==4&&r.every(n=>Number.isFinite(n)&&n>=-5&&n<=105)).slice(0,80):undefined;
  return{p:c.p,ask,keys:keys(c.keys),show:keys(c.show),all:c.all?1:undefined,line:c.line?1:undefined,secret:c.secret?1:undefined}}
function cleanQ(q){
  if(!q)return null;const cue=cleanCue(q.cue),base={b:q.b,q:str(q.q,300),ar:str(q.ar,3000),en:str(q.en,2000),cue,hide:q.hide?1:undefined};if(!int(q.b,1,302)||!cue||!base.q)return null;
  if(q.a){const a={big:str(q.a.big,200),ar:str(q.a.ar,3000),en:str(q.a.en,2000),ref:str(q.a.ref,200)};return a.big||a.ar||a.en?{...base,a}:null}
  const o=Array.isArray(q.o)?q.o.slice(0,4).map(x=>str(x,2000)):[];
  return o.length>=3&&o.every(Boolean)&&int(q.r,0,o.length-1)?{...base,o,r:q.r,rtl:q.rtl?1:undefined,why:str(q.why,800)}:null;
}
const active=(g,now)=>g.p.map((x,i)=>i).filter(i=>now-g.p[i].at<AWAY);
const value=(g,i)=>(i%g.rows+1)*100;
const bump=g=>{g.ver++;return g};
function settle(g,now){
  const v=value(g,g.cur.i),ans=g.cur.ans,right=Object.keys(ans).filter(i=>ans[i].ok).sort((a,b)=>ans[a].ms-ans[b].ms);
  for(const i of right){ans[i].pts=v;g.p[i].s+=v;g.p[i].r++}
  if(right.length&&Object.keys(ans).length>1&&!g.q[g.cur.i].a){ans[right[0]].pts+=50;ans[right[0]].fast=1;g.p[right[0]].s+=50}
  const on=active(g,now),n=g.p.length;
  if(right.length)g.turn=+right[0];else{let k=g.turn;for(let j=0;j<n;j++){k=(k+1)%n;if(on.includes(k))break}g.turn=k}
  g.done.push(g.cur.i);g.st='show';g.t=now;return bump(g);
}
function onward(g,now){
  g.cur=null;g.t=now;
  if(g.q.every((q,i)=>!q||g.done.includes(i)))finish(g);else g.st='board';
  return bump(g);
}
function finish(g){
  const top=Math.max(0,...g.p.map(x=>x.s));if(top&&g.p.filter(x=>x.r||x.s).length>0&&g.p.length>1)for(const x of g.p)if(x.s==top)g.wins[x.u]={n:x.n,w:(g.wins[x.u]?.w||0)+1};
  g.st='end';g.cur=null;g.q=[];
}
/* What time alone changes: the clock runs out, or a revealed answer has been up long enough. Returns null if nothing is due. */
export function advance(g,now){
  if(g.st=='ask'){const lim=(g.q[g.cur.i].a?LIMIT_SELF:LIMIT)*1000,n=Object.keys(g.cur.ans).length;if(now>g.t+lim+LATE||(n&&active(g,now).every(i=>g.cur.ans[i])))return settle(g,now)}
  else if(g.st=='show'&&now>g.t+SHOW)return onward(g,now);
  else if(g.st=='board'&&now-Math.max(g.t,...g.p.map(x=>x.at))>IDLE){finish(g);return bump(g)}
  return null;
}
export function seen(g,u,now){const x=g.p.find(x=>x.u==u);if(!x||g.st=='none'||g.st=='end'||now-x.at<12e3)return null;if(now-x.at>AWAY)g.ver++;x.at=now;return g}
/* One move. Returns the new game, or a sentence saying why not. */
export function act(g,who,b,now){
  const late=advance(g,now);if(late)g=late;
  const me=g.p.findIndex(x=>x.u==who.u),live=!['none','end'].includes(g.st);if(live&&me>=0)g.p[me].at=now;
  if(b.do=='start'){
    if(live&&active(g,now).some(i=>i!=me))return 'A game is already going on. Join that one.';
    const rows=b.rows==3?3:5,cols=(Array.isArray(b.cols)?b.cols:[]).slice(0,5).map(c=>str(c,40)).filter(Boolean),q=(Array.isArray(b.q)?b.q:[]).slice(0,rows*5).map(cleanQ);
    if(cols.length!=5||q.length!=rows*5||q.filter(Boolean).length<rows*3)return 'These pages did not give enough questions. Choose more pages.';
    return bump({ver:g.ver,wins:g.wins,id:now.toString(36),label:str(b.label,80),rows,cols,q,done:[],p:[{u:who.u,n:who.n,s:0,r:0,at:now}],turn:0,cur:null,st:'board',t:now});
  }
  if(!live)return 'That game is over.';
  if(b.do=='join'){if(me<0){if(g.p.length>=12)return 'This game is full.';g.p.push({u:who.u,n:who.n,s:0,r:0,at:now})}return bump(g)}
  if(me<0)return 'Join the game first.';
  if(b.do=='pick'){
    if(g.st!='board')return g;if(!g.q[b.i]||g.done.includes(b.i))return 'That tile is gone.';
    if(g.turn!=me&&active(g,now).includes(g.turn)&&now-g.t<2e4)return `It is ${g.p[g.turn].n}'s turn to pick.`;
    g.st='ask';g.t=now;g.cur={i:b.i,ans:{}};return bump(g);
  }
  if(b.do=='answer'){
    if(g.st!='ask'||b.i!=g.cur.i||g.cur.ans[me])return g;const q=g.q[b.i];
    g.cur.ans[me]={ok:q.a?b.ok===true:b.c===q.r,c:q.a?undefined:int(b.c,0,3)?b.c:-1,ms:Math.max(0,Math.min(now-g.t,Number.isFinite(b.ms)?b.ms:now-g.t))};
    return advance(bump(g),now)||g;
  }
  if(b.do=='next')return g.st=='show'&&b.i==g.cur.i?onward(g,now):g;
  if(b.do=='end'){if(me!=0&&active(g,now).includes(0))return 'Only the person who started the game can end it.';finish(g);return bump(g)}
  return 'That move is not known.';
}
/* What one member may see: no answers before they are revealed, and no ids. */
export function view(g,u,now){
  const wins=Object.entries(g.wins).map(([k,x])=>({n:x.n,w:x.w,me:k==u||undefined})).sort((a,b)=>b.w-a.w).slice(0,20);
  if(g.st=='none')return{ver:g.ver,st:'none',wins};
  const on=active(g,now),c=g.cur,q=c&&g.q[c.i],open=g.st=='show';
  return{ver:g.ver,id:g.id,st:g.st,label:g.label,rows:g.rows,cols:g.cols,wins,turn:g.turn,t:g.t,now,done:g.done,gone:g.q.flatMap((q,i)=>q?[]:[i]),
    p:g.p.map((x,i)=>({n:x.n,s:x.s,r:x.r,on:on.includes(i),me:x.u==u||undefined,in:c&&c.ans[i]?1:undefined,...(open?c.ans[i]&&{ok:c.ans[i].ok,pts:c.ans[i].pts,fast:c.ans[i].fast}:{})})),
    ...(c?{i:c.i,pts:value(g,c.i),lim:q.a?LIMIT_SELF:LIMIT,mine:c.ans[g.p.findIndex(x=>x.u==u)]?.c,q:open?q:{...q,r:undefined,why:undefined}}:{})};
}
export const without=(g,u)=>({...NONE,ver:g.ver+1,wins:Object.fromEntries(Object.entries(g.wins).filter(([k])=>k!=u))});
