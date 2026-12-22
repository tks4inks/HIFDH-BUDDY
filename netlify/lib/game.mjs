/* Group rounds. A round is a board of topics and points that stays open for days, so friends play it when and where it suits them.
   Every player has a clock of their own: it starts when a question shows on their device and stops when they answer, so a slow
   network costs nothing. Among the right answers to a question the shortest time earns the most, whoever played first, and the
   points settle as later players finish. Pure functions over one plain object, so all of it can be tested without a server. */
export const LIMIT=40,LIMIT_SELF=75,OPEN=5;
const DAY=864e5,NOW=6e4,LOST=10*6e4,PAST=5;
export const NONE={ver:1,rounds:[],wins:{}};
/* What the shortest, second shortest... right answer earns of a tile. */
const SHARE=[1,.8,.6,.5];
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
/* A game file from before rounds stayed open keeps only its wins. */
export const read=g=>g.rounds?g:{ver:g.ver+1,rounds:[],wins:g.wins||{}};
const value=(r,i)=>(i%r.rows+1)*100,answered=e=>e&&e.ms!==undefined,tiles=r=>r.q.flatMap((q,i)=>q?[i]:[]);
const tenth=ms=>Math.round(ms/100);
/* Points for one tile as things stand: [player index] -> {pts, rank, of}. Equal times to a tenth of a second share a rank.
   Recall tiles are spoken and judged by the player, so reciting fast earns nothing extra there. */
export function points(r,i){
  const out={},ok=r.p.map((p,k)=>[k,p.a[i]]).filter(([,e])=>answered(e)&&e.ok);
  for(const [k,e] of ok){const rank=ok.filter(([,x])=>tenth(x.ms)<tenth(e.ms)).length;out[k]=r.q[i].a?{pts:value(r,i)}:{pts:Math.round(value(r,i)*(SHARE[rank]??.4)/10)*10,rank:rank+1,of:ok.length}}
  return out;
}
const totals=r=>{const s=r.p.map(()=>0);for(const i of tiles(r)){const x=points(r,i);for(const k in x)s[k]+=x[k].pts}return s};
const count=p=>Object.values(p.a).filter(answered).length;
function close(g,r,now){
  const s=totals(r),top=Math.max(0,...s),played=r.p.filter(p=>count(p)).length;
  if(top&&played>1)r.p.forEach((p,k)=>{if(s[k]==top)g.wins[p.u]={n:p.n,w:(g.wins[p.u]?.w||0)+1}});
  r.res=r.p.map((p,k)=>({u:p.u,n:p.n,s:s[k],k:count(p)})).filter(x=>x.k);r.total=tiles(r).length;r.closed=now;delete r.q;delete r.p;
  const old=g.rounds.filter(x=>x.closed).sort((a,b)=>b.closed-a.closed).slice(PAST);g.rounds=g.rounds.filter(x=>!old.includes(x)&&!(x==r&&!r.res.length));
}
/* What time alone changes: a round's days are over, or a question was opened and never answered. Null if nothing is due. */
export function advance(g,now){
  let due=false;
  for(const r of [...g.rounds]){if(r.closed)continue;if(now>r.end){close(g,r,now);due=true;continue}
    for(const p of r.p)for(const i in p.a)if(!answered(p.a[i])&&now-p.a[i].o>LOST){p.a[i]={ms:null,ok:false};due=true}}
  if(due)g.ver++;return due?g:null;
}
/* One move. Returns the new game, or a sentence saying why not. */
export function act(g,who,b,now){
  advance(g,now);const open=g.rounds.filter(r=>!r.closed),done=()=>{g.ver++;return g};
  if(b.do=='start'){
    if(open.length>=OPEN)return `The group has ${OPEN} open rounds already. Finish or close one first.`;
    const rows=b.rows==3?3:5,cols=(Array.isArray(b.cols)?b.cols:[]).slice(0,5).map(c=>str(c,40)).filter(Boolean),q=(Array.isArray(b.q)?b.q:[]).slice(0,rows*5).map(cleanQ);
    if(cols.length!=5||q.length!=rows*5||q.filter(Boolean).length<rows*3)return 'These pages did not give enough questions. Choose more pages.';
    let id=now.toString(36);while(g.rounds.some(r=>r.id==id))id+='x';
    g.rounds.push({id,by:who.u,byn:who.n,label:str(b.label,80),rows,cols,q,t:now,end:now+(int(b.days,1,7)?b.days:3)*DAY,p:[]});return done();
  }
  const r=open.find(r=>r.id==b.id);if(!r)return 'That round is over.';
  let p=r.p.find(p=>p.u==who.u);
  if(b.do=='open'){
    if(!r.q[b.i])return 'That tile is empty.';
    if(!p){if(r.p.length>=50)return 'This round is full.';p={u:who.u,n:who.n,a:{}};r.p.push(p)}
    if(p.a[b.i]||Object.values(p.a).some(e=>!answered(e)))return g; // already seen, or another question is still running
    p.a[b.i]={o:now};p.at=now;return done();
  }
  if(b.do=='answer'){
    const e=p?.a[b.i],q=r.q[b.i];if(!e)return 'Open the question first.';if(answered(e))return g;
    /* The player's own device measures the time. It can only be shorter than the server's by the time messages travelled. */
    const span=now-e.o,ms=Number.isFinite(b.ms)?Math.max(300,Math.min(b.ms,span)):span,late=b.out===true||ms>(q.a?LIMIT_SELF:LIMIT)*1000+1000;
    p.a[b.i]=late?{ms:null,ok:false}:{ms:Math.round(ms),ok:q.a?b.ok===true:b.c===q.r,c:!q.a&&int(b.c,0,3)?b.c:undefined};p.at=now;return done();
  }
  if(b.do=='close'){if(r.by!=who.u)return 'Only the person who started the round can close it.';close(g,r,now);return done()}
  return 'That move is not known.';
}
/* What one member may see: a question only once they have opened it, its answer and the others' times only once they have answered. No ids. */
export function view(g,u,now){
  const wins=Object.entries(g.wins).map(([k,x])=>({n:x.n,w:x.w,me:k==u||undefined})).sort((a,b)=>b.w-a.w).slice(0,20);
  return{ver:g.ver,now,wins,rounds:g.rounds.map(r=>{
    const base={id:r.id,label:r.label,by:r.byn,own:r.by==u||undefined,t:r.t};
    if(r.closed)return{...base,closed:r.closed,total:r.total,p:r.res.map(x=>({n:x.n,s:x.s,k:x.k,me:x.u==u||undefined})).sort((a,b)=>b.s-a.s)};
    const s=totals(r),k=r.p.findIndex(p=>p.u==u),me=r.p[k],mine={};let cur;
    for(const i in me?.a||{}){const e=me.a[i],q=r.q[i];
      if(!answered(e)){cur={i:+i,o:e.o,lim:q.a?LIMIT_SELF:LIMIT,pts:value(r,+i),q:{...q,r:undefined,why:undefined}};continue}
      const x=points(r,+i);mine[i]={ok:e.ok,ms:e.ms,c:e.c,...x[k],q,all:r.p.flatMap((p,j)=>answered(p.a[i])?[{n:p.n,me:j==k||undefined,ok:p.a[i].ok,ms:p.a[i].ms,pts:x[j]?.pts||0}]:[]).sort((a,b)=>b.ok-a.ok||(a.ms??1e9)-(b.ms??1e9))}}
    return{...base,end:r.end,rows:r.rows,cols:r.cols,total:tiles(r).length,gone:r.q.flatMap((q,i)=>q?[]:[i]),mine,cur,p:r.p.map((p,j)=>({n:p.n,s:s[j],k:count(p),me:j==k||undefined,on:now-(p.at||0)<NOW||undefined})).sort((a,b)=>b.s-a.s)};
  })};
}
/* Someone deleted their account: their answers, rounds and wins go too. */
export const without=(g,u)=>({ver:g.ver+1,wins:Object.fromEntries(Object.entries(g.wins).filter(([k])=>k!=u)),rounds:g.rounds.filter(r=>r.by!=u).map(r=>r.closed?{...r,res:r.res.filter(p=>p.u!=u)}:{...r,p:r.p.filter(p=>p.u!=u)})});
