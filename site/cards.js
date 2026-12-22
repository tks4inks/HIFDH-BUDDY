// Builds flashcards and quiz questions from one batch (two facing pages).
export const KINDS={page:'Page map',flow:'What comes next',place:'Place on page',meaning:'Meaning',sound:'Sound',theme:'Themes and tafsir',twin:'Look-alikes'};
const side=p=>p%2?'right':'left',words=s=>s.split(' ');
const expand=r=>{const [s,x]=r.split(':'),[a,b]=x.split('-').map(Number);return Array.from({length:(b||a)-a+1},(_,i)=>`${s}:${a+i}`)};
const third=v=>{const y=(v.r[0][1]+v.r.at(-1)[1]+v.r.at(-1)[3])/2;return y<38?'top':y<63?'middle':'bottom'};
const lines=P=>[...new Set(P.v.flatMap(v=>v.r.map(r=>r[1])))].sort((a,b)=>a-b).map(y=>P.v.flatMap(v=>v.r).filter(r=>r[1]==y)).map(rs=>{const x0=Math.min(...rs.map(r=>r[0])),x1=Math.max(...rs.map(r=>r[0]+r[2]));return[x0,rs[0][1],x1-x0,rs[0][3]]});
export function deck(d){
  const out=[],add=(id,kind,q,cue,a,x={})=>out.push({id:`${d.b}|${id}`,kind,q,cue,a,...x});
  const vs=d.pages.flatMap(P=>P.v.map(v=>({...v,p:P.p})));
  const ref=v=>`${v.k}, page ${v.p}`,cue=(v,x={})=>({p:v.p,ask:v.r,keys:[v.k],...x}),full=v=>({ar:v.ar,en:v.en,ref:ref(v)});
  for(const P of d.pages){const f={...P.v[0],p:P.p},l={...P.v.at(-1),p:P.p};
    add(`first${P.p}`,'page',`Which ayah opens page ${P.p}?`,cue(f),full(f));
    add(`last${P.p}`,'page',`Which ayah closes page ${P.p}?`,cue(l),full(l));
    add(`count${P.p}`,'page',`How many ayahs are on page ${P.p}?`,{p:P.p,all:1},{big:`${P.v.length} ayahs`,ref:`From ${f.k} to ${l.k}`});
    add(`nums${P.p}`,'page',`Page ${P.p}: what are its first and last ayah numbers?`,{p:P.p,all:1},{big:`${f.k} to ${l.k}`});
    P.v.filter(v=>v.k.endsWith(':1')).forEach(v=>add(`sur${v.k}`,'page',`A surah begins on page ${P.p}. Recite its opening ayah.`,cue({...v,p:P.p}),full({...v,p:P.p})));
  }
  const [A,Z]=d.pages;
  add('turn1','page',`You finish page ${A.p}. How does page ${Z.p} begin?`,cue({...Z.v[0],p:Z.p}),full({...Z.v[0],p:Z.p}),{ar:A.v.at(-1).ar});
  if(d.next)add('turn2','page',`You finish page ${Z.p} and turn over. What comes next?`,{p:Z.p,ask:Z.v.at(-1).r,show:[Z.v.at(-1).k]},{ar:d.next.ar,en:d.next.en,ref:`${d.next.k}, page ${d.next.p}`},{ar:Z.v.at(-1).ar});
  vs.forEach((v,i)=>{const n=vs[i+1],pr=vs[i-1],w=words(v.ar);
    if(n)add(`next${v.k}`,'flow',`What comes after ${v.k}?`,cue(n,n.p==v.p?{show:[v.k]}:{}),full(n),{ar:v.ar});
    if(pr)add(`prev${v.k}`,'flow',`What comes before ${v.k}?`,cue(pr,pr.p==v.p?{show:[v.k]}:{}),full(pr),{ar:v.ar});
    if(w.length>6)add(`fin${v.k}`,'flow','Finish this ayah.',cue(v),full(v),{ar:w.slice(0,Math.min(4,Math.ceil(w.length/3))).join(' ')+' …'});
    if(w.length>9)add(`end${v.k}`,'flow',`Which ayah on page ${v.p} ends like this?`,cue(v),full(v),{ar:'… '+w.slice(-3).join(' ')});
    add(`mean${v.k}`,'meaning','What does this ayah mean?',cue(v,{show:[v.k]}),{en:v.en,ref:ref(v)},{ar:v.ar});
    add(`rev${v.k}`,'meaning','Recite the ayah with this meaning.',cue(v),{ar:v.ar,ref:ref(v)},{en:v.en});
    if(v.tr)add(`tr${v.k}`,'sound','Which ayah sounds like this? Give its number and page.',{p:v.p,keys:[v.k],ask:v.r,secret:1},full(v),{en:words(v.tr).slice(0,9).join(' ')+(words(v.tr).length>9?' …':'')});
    add(`pos${v.k}`,'place','Where is this ayah? Name the page, the side, and top, middle or bottom.',{p:v.p,ask:v.r,keys:[v.k],secret:1},{big:`Page ${v.p}, ${side(v.p)} side, ${third(v)}`,ref:v.k},{ar:v.ar});
    v.tw?.forEach((t,j)=>add(`tw${v.k}.${j}`,'twin',`${v.k} is close to ${t.k} on page ${t.p}. How does ${t.k} differ?`,cue(v,{show:[v.k]}),{ar:t.ar,vs:v.ar,ref:`${t.k}, page ${t.p}. The words that differ are marked.`},{ar:v.ar}));
  });
  for(const P of d.pages)lines(P).forEach((r,i)=>add(`line${P.p}.${i}`,'place',`What is written on text line ${i+1} of page ${P.p}?`,{p:P.p,ask:[r],line:1},{ref:`Line ${i+1}, counting only lines of ayah text`}));
  d.story.forEach(([r,t],i)=>{const k=expand(r),v=vs.find(x=>x.k==k[0]),on=vs.filter(x=>k.includes(x.k)&&x.p==v.p),c={p:v.p,ask:on.flatMap(x=>x.r),keys:k};
    add(`th${i}`,'theme','Which ayahs tell this?',c,{big:r,ar:v.ar,ref:`Begins on page ${v.p}`},{en:t});
    add(`st${i}`,'theme',`What are ayahs ${r} about?`,{...c,show:k},{en:t,ref:`Pages ${A.p}–${Z.p}: ${d.t}`},{ar:v.ar})});
  d.ik.forEach(([r,hs])=>hs.forEach((h,j)=>{const v=vs.find(x=>x.k==r.split('-')[0]);if(!v)return;const k=expand(r);add(`ik${r}.${j}`,'theme','Ibn Kathir has a section with this title. Which ayah is it under?',{p:v.p,ask:vs.filter(x=>k.includes(x.k)&&x.p==v.p).flatMap(x=>x.r),keys:k},{big:r,ar:v.ar,en:v.en},{en:h})}));
  return out;
}
const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
export function quiz(ds,n){
  const vs=ds.flatMap(d=>d.pages.flatMap(P=>P.v.map((v,i)=>({...v,p:P.p,d,first:!i,last:i==P.v.length-1}))));
  const seen={};vs.forEach(v=>seen[v.ar]=(seen[v.ar]||0)+1);
  const uniq=vs.filter(v=>seen[v.ar]==1),near=v=>shuf(uniq.filter(x=>x.k!=v.k)).sort((a,b)=>Math.abs(a.p-v.p)-Math.abs(b.p-v.p));
  const cue=v=>({p:v.p,ask:v.r,keys:[v.k]}),T={};
  const put=(type,o)=>(T[type]??=[]).push(o);
  const mk=(right,wrong)=>{const w=[...new Set(wrong)].filter(x=>x!=right).slice(0,3);if(w.length<2)return null;const o=shuf([right,...w]);return{o,r:o.indexOf(right)}};
  const add=(type,q,right,wrong,c,d,why,x={})=>{const m=mk(right,wrong);if(m)put(type,{q,...m,cue:c,d,why,...x})};
  const cut=s=>{const w=s.split(' ');return w.length>14?w.slice(0,14).join(' ')+' …':s};
  const arWrong=v=>[...(v.tw||[]).map(t=>cut(t.ar)),...near(v).slice(0,6).map(x=>cut(x.ar))];
  for(const v of uniq){const at=`This is ${v.k} on page ${v.p}.`,rtl={rtl:1};
    if(v.first)add('first',`Which ayah opens page ${v.p}?`,cut(v.ar),near(v).slice(0,5).map(x=>cut(x.ar)),cue(v),v.d,at,rtl);
    if(v.last)add('last',`Which ayah closes page ${v.p}?`,cut(v.ar),near(v).slice(0,5).map(x=>cut(x.ar)),cue(v),v.d,at,rtl);
    add('mean','What does this ayah mean?',v.en,near(v).slice(0,6).map(x=>x.en),cue(v),v.d,at,{ar:v.ar});
    add('rev','Which ayah has this meaning?',cut(v.ar),arWrong(v),cue(v),v.d,at,{en:v.en,...rtl,hide:1});
    const ps=ds.flatMap(d=>d.pages.map(P=>P.p));
    add('where','Where is this ayah?',ds.length>1?`Page ${v.p}`:`Page ${v.p}, ${third(v)}`,ds.length>1?shuf(ps).sort((a,b)=>Math.abs(a-v.p)-Math.abs(b-v.p)).slice(0,7).map(p=>`Page ${p}`):shuf(ps.flatMap(p=>['top','middle','bottom'].map(t=>`Page ${p}, ${t}`))),cue(v),v.d,`${v.k} is on page ${v.p}, ${side(v.p)} side, ${third(v)}.`,{ar:v.ar,hide:1});
    if(v.tw)add('twin',`Which wording is on page ${v.p}?`,v.ar,[...v.tw.map(t=>t.ar),...near(v).slice(0,2).map(x=>x.ar)],cue(v),v.d,`${v.k} is on page ${v.p}. ${v.tw.map(t=>`${t.k} is on page ${t.p}`).join(', ')}.`,rtl);
  }
  vs.forEach((v,i)=>{const n=vs[i+1];if(n&&seen[v.ar]==1&&seen[n.ar]==1&&n.p-v.p<2)add('next','Which ayah comes next?',cut(n.ar),arWrong(n).filter(x=>x!=cut(v.ar)),cue(n),n.d,`${n.k} follows ${v.k}.`,{ar:v.ar,rtl:1})});
  for(const d of ds){
    for(const P of d.pages){const c=P.v.length;add('count',`How many ayahs are on page ${P.p}?`,`${c}`,shuf([c-3,c-2,c-1,c+1,c+2,c+3].filter(x=>x>0)).map(String),{p:P.p,all:1},d,`Page ${P.p} runs from ${P.v[0].k} to ${P.v.at(-1).k}.`)}
    const beats=ds.flatMap(e=>e.story.map(s=>[...s,e]));
    d.story.forEach(([r,t])=>{const k=expand(r),v=vs.find(x=>x.k==k[0]),c={p:v.p,ask:vs.filter(x=>k.includes(x.k)&&x.p==v.p).flatMap(x=>x.r),keys:k};
      add('theme',`What are ayahs ${r} about?`,t,shuf(beats.filter(b=>b[0]!=r)).sort((a,b)=>Math.abs(a[2].b-d.b)-Math.abs(b[2].b-d.b)).slice(0,5).map(b=>b[1]),c,d,`They are on pages ${d.pages[0].p}–${d.pages[1].p}.`)});
    d.ik.forEach(([r,hs])=>{const v=vs.find(x=>x.k==r.split('-')[0]);if(!v)return;const others=ds.flatMap(e=>e.ik).filter(x=>x[0]!=r);
      hs.forEach(h=>{if(!others.some(x=>x[1].includes(h)))add('tafsir',`Ibn Kathir has a section called “${h}”. Which ayah is it under?`,r,shuf(others).map(x=>x[0]).slice(0,6),cue(v),d,`It comes under ${r}, page ${v.p}.`,{hide:1})})});
  }
  // Take question types in turn so every quiz is mixed.
  for(const k in T)T[k]=shuf(T[k]);
  const out=[],keys=shuf(Object.keys(T)),used=new Set();
  while(out.length<n){let any=false;for(const k of keys){let q;while((q=T[k].pop())){const id=k+(q.ar||q.en||q.q);if(!used.has(id)){used.add(id);break}}if(q&&out.length<n){out.push(q);any=true}}if(!any)break}
  return shuf(out);
}
