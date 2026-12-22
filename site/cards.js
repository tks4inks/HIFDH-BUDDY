// Builds flashcards and quiz questions from one batch (two facing pages).
export const KINDS={page:'Page map',flow:'What comes next',place:'Place on page',meaning:'Meaning',sound:'Sound',theme:'Themes and tafsir',words:'Uncommon words',length:'Verse length',tajwid:'Tajwid',twin:'Look-alikes'};
const side=p=>p%2?'right':'left',words=s=>s.split(' ');
const expand=r=>{const [s,x]=r.split(':'),[a,b]=x.split('-').map(Number);return Array.from({length:(b||a)-a+1},(_,i)=>`${s}:${a+i}`)};
const third=v=>{const y=(v.r[0][1]+v.r.at(-1)[1]+v.r.at(-1)[3])/2;return y<38?'top':y<63?'middle':'bottom'};
const lines=P=>[...new Set(P.v.flatMap(v=>v.r.map(r=>r[1])))].sort((a,b)=>a-b).map(y=>P.v.flatMap(v=>v.r).filter(r=>r[1]==y)).map(rs=>{const x0=Math.min(...rs.map(r=>r[0])),x1=Math.max(...rs.map(r=>r[0]+r[2]));return[x0,rs[0][1],x1-x0,rs[0][3]]});
export function deck(d,wd={}){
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
  const met=new Set();
  for(const v of vs){const x=wd[v.k];if(!x)continue;const w=words(v.ar);
    add(`len${v.k}`,'length','How many words are in this ayah? Recite it and count.',cue(v,{show:[v.k]}),{big:`${w.length} words`,ref:ref(v)},{ar:v.ar});
    for(const [a,z,e] of x.r||[]){const t=w.slice(a,z+1).map(same).join(' ');if(met.has(t))continue;met.add(t);const m=a==z&&x.m?.[a];
      add(`word${v.k}.${a}-${z}`,'words',`What does ${a==z?'the marked word':'the marked phrase'} mean${m?', and what is its root':''}?`,cue(v,{show:[v.k]}),{big:clean((x.g||[]).slice(a,z+1).join(' ')),ar:e,ref:`${m?`Root ${spaced(m[0])}. `:''}Explained by al-Muyassar. ${ref(v)}`},{ar:markAt(w,a,z)})}
    for(const k in x.t){const id=v.p+k,[a,z]=x.t[k][0];if(met.has(id)||COMMON.has(k)||z-a>2)continue;met.add(id);
      add(`tj${v.p}.${k}`,'tajwid','Which tajwid rule is in the marked words? Read them with it.',cue(v,{show:[v.k]}),{big:RULES[k][0],ar:RULES[k][1],en:RULES[k][2],ref:ref(v)},{ar:markAt(w,a,z)})}}
  return out;
}
const shuf=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
/* ---------- quiz ---------- */
export const TOPICS={recite:'Recite',page:'Pages',meaning:'Meaning',words:'Uncommon words',grammar:'Grammar',tajwid:'Tajwid',length:'Verse length',tafsir:'Tafsir and story'};
const TOPIC={recite:'recite',finish:'recite',next:'recite',prev:'recite',first:'page',last:'page',where:'page',count:'page',twin:'page',mean:'meaning',rev:'meaning',gloss:'words',which:'words',gharib:'words',explain:'words',root:'grammar',same:'grammar',kind:'grammar',form:'grammar',who:'grammar',ending:'grammar',vary:'grammar',rule:'tajwid',has:'tajwid',times:'tajwid',absent:'tajwid',len:'length',longest:'length',shortest:'length',sum:'length',theme:'tafsir',beat:'tafsir',after:'tafsir',opens:'tafsir',tafsir:'tafsir',ik:'tafsir'};
export const RULES={izhar:['Izhar halqi','إظهار حلقي','Noon sakinah or tanween is read clearly before ء هـ ع ح غ خ.'],idghamg:['Idgham with ghunnah','إدغام بغنة','Noon sakinah or tanween merges with nasal sound into ي ن م و.'],idghamn:['Idgham without ghunnah','إدغام بغير غنة','Noon sakinah or tanween merges fully into ل or ر.'],iqlab:['Iqlab','إقلاب','Noon sakinah or tanween turns into a hidden meem before ب.'],ikhfa:['Ikhfa haqiqi','إخفاء حقيقي','Noon sakinah or tanween is hidden before the fifteen ikhfa letters.'],izharm:['Izhar mutlaq','إظهار مطلق','Noon sakinah before ي or و inside one word stays clear.'],idghams:['Idgham shafawi','إدغام شفوي','Meem sakinah merges into another م.'],ikhfas:['Ikhfa shafawi','إخفاء شفوي','Meem sakinah is hidden before ب.'],izhars:['Izhar shafawi','إظهار شفوي','Meem sakinah is read clearly before every letter except م and ب.'],ghunnah:['Ghunnah on a doubled noon or meem','غنة النون والميم المشددتين','نّ and مّ are held with a nasal sound for two counts.'],lazim:['Madd lazim','مد لازم','A madd letter is followed by a fixed sukoon, so it is held for six counts.'],muttasil:['Madd muttasil','مد متصل','The madd letter and the hamzah are in the same word.'],munfasil:['Madd munfasil','مد منفصل','The madd letter ends one word and the hamzah starts the next.'],silahk:['Madd silah kubra','مد صلة كبرى','The pronoun ـه is lengthened before a hamzah.'],silahs:['Madd silah sughra','مد صلة صغرى','The pronoun ـه between two vowels is lengthened for two counts.'],iwad:['Madd iwad','مد عوض','Fathatan becomes a two-count alif when you stop.'],badal:['Madd badal','مد بدل','A hamzah comes before the madd letter.'],arid:['Madd arid lissukoon','مد عارض للسكون','Stopping gives the last letter a sukoon after a madd letter.'],qals:['Qalqalah sughra','قلقلة صغرى','One of ق ط ب ج د has sukoon and you read on.'],qalk:['Qalqalah kubra','قلقلة كبرى','You stop on one of ق ط ب ج د.'],shams:['Lam shamsiyyah','لام شمسية','The lam of ال is not pronounced and the next letter is doubled.'],raah:['Heavy ra (tafkhim)','راء مفخمة','The ra is read full.'],raal:['Light ra (tarqiq)','راء مرققة','The ra is read thin.'],lamh:['Heavy lam in the name Allah','لام الجلالة المفخمة','After fathah or dammah the lam is full.'],laml:['Light lam in the name Allah','لام الجلالة المرققة','After kasrah the lam is thin.']};
const FAMILY=[['izhar','idghamg','idghamn','iqlab','ikhfa','izharm'],['idghams','ikhfas','izhars','ghunnah'],['lazim','muttasil','munfasil','silahk','silahs','iwad','badal','arid'],['qals','qalk','shams','raah','raal','lamh','laml']];
const rule=k=>`${RULES[k][0]} (${RULES[k][1]})`;
const COMMON=new Set(['izhars','raah','ghunnah','arid','shams','iwad']);
const WAZN={1:'فَعَلَ',2:'فَعَّلَ',3:'فَاعَلَ',4:'أَفْعَلَ',5:'تَفَعَّلَ',6:'تَفَاعَلَ',7:'انْفَعَلَ',8:'افْتَعَلَ',9:'افْعَلَّ',10:'اسْتَفْعَلَ'},ROMAN=['','I','II','III','IV','V','VI','VII','VIII','IX','X'];
const spaced=r=>[...r].join(' ');
const WHO={'3MS':'He or it (هُوَ)','3FS':'She or it (هِيَ)','3MP':'They, masculine plural (هُمْ)','3FP':'They, feminine plural (هُنَّ)','2MS':'You, one man (أَنْتَ)','2FS':'You, one woman (أَنْتِ)','2MP':'You, masculine plural (أَنْتُمْ)','2FP':'You, feminine plural (أَنْتُنَّ)','1S':'I (أَنَا)','1P':'We (نَحْنُ)','2D':'You two (أَنْتُمَا)','3D':'They two (هُمَا)','3MD':'They two (هُمَا)','3FD':'They two (هُمَا)','2MD':'You two (أَنْتُمَا)','2FD':'You two (أَنْتُمَا)'};
/* What a word is, from its grammar tags. */
function kindOf(f){const t=f.split(' '),h=x=>t.includes(x);
  if(t[0]=='V')return h('IMPV')?'Command verb (فعل أمر)':`${h('PERF')?'Past':'Present'} verb, ${h('PASS')?'passive':'active'} (${h('PERF')?'فعل ماض':'فعل مضارع'}${h('PASS')?' مبني للمجهول':''})`;
  return h('PN')?null:h('ACT_PCPL')?'Active participle, the doer (اسم فاعل)':h('PASS_PCPL')?'Passive participle, the one acted on (اسم مفعول)':h('VN')?'Verbal noun, the act itself (مصدر)':h('ADJ')?'Adjective (صفة)':'Noun (اسم)'}
const tag=f=>f.split(' ').find(x=>x[0]=='#')?.slice(1)||'';
const KINDSOF=['Past verb, active (فعل ماض)','Past verb, passive (فعل ماض مبني للمجهول)','Present verb, active (فعل مضارع)','Present verb, passive (فعل مضارع مبني للمجهول)','Command verb (فعل أمر)','Active participle, the doer (اسم فاعل)','Passive participle, the one acted on (اسم مفعول)','Verbal noun, the act itself (مصدر)'];
const strong=k=>KINDSOF.includes(k);
const CASES={NOM:'Nominative (مرفوع)',ACC:'Accusative (منصوب)',GEN:'Genitive (مجرور)'},MOODS={IND:'Indicative (مرفوع)',SUBJ:'Subjunctive (منصوب)',JUS:'Jussive (مجزوم)'};
const clean=g=>g&&g.replace(/^\(?(and|so|then|but)\)? /i,'').replace(/[()[\]]/g,'').replace(/^./,c=>c.toUpperCase());
const same=w=>w.replace(/[\u06d6-\u06dc]/g,'').trim();
const cut=s=>{const w=s.split(' ');return w.length>14?w.slice(0,14).join(' ')+' …':s};
const markAt=(ws,a,z)=>{const lo=Math.max(0,a-5),hi=Math.min(ws.length,z+6);return(lo?'… ':'')+ws.slice(lo,hi).map((w,i)=>i+lo>=a&&i+lo<=z?`<mark>${w}</mark>`:w).join(' ')+(hi<ws.length?' …':'')};

/* Every question these pages can give, as [type, make]. A question is only written out when it is used.
   q: question, o: choices, r: right choice, ar/en: text shown with it, cue: place on the page, why: explanation.
   say: how a spoken or typed answer is checked: {m:'ar'|'en'|'num', t: the answer}. Without it, the answer is matched to the choices. */
export function bank(ds,wd,speak){
  const vs=ds.flatMap(d=>d.pages.flatMap(P=>P.v.map((v,i)=>({...v,p:P.p,d,ws:words(v.ar),x:wd[v.k]||{},first:!i,last:i==P.v.length-1}))));
  const seen={};vs.forEach(v=>seen[v.ar]=(seen[v.ar]||0)+1);
  const uniq=vs.filter(v=>seen[v.ar]==1),pages=ds.flatMap(d=>d.pages.map(P=>({...P,d})));
  const near=v=>shuf(uniq.filter(x=>x.k!=v.k)).sort((a,b)=>Math.abs(a.p-v.p)-Math.abs(b.p-v.p));
  const cue=v=>({p:v.p,ask:v.r,keys:[v.k]}),out=[];
  const mk=(right,wrong)=>{const w=[...new Set(wrong)].filter(x=>x&&x!=right).slice(0,3);if(w.length<2)return null;const o=shuf([right,...w]);return{o,r:o.indexOf(right)}};
  const add=(type,make,need=2)=>out.push([type,()=>{const x=make();if(!x)return null;const{right,wrong,...q}=x;const m=mk(right,wrong);if(!m&&!(speak&&q.say))return null;return{type,topic:TOPIC[type],...(m||{o:[right],r:0}),...q}}]);
  const at=v=>`This is ${v.k} on page ${v.p}.`,rtl={rtl:1},say=v=>({say:{m:'ar',t:v.ar}});
  const arWrong=v=>[...(v.tw||[]).map(t=>cut(t.ar)),...near(v).slice(0,6).map(x=>cut(x.ar))];
  const ps=pages.map(P=>P.p),byDist=(l,n,f)=>shuf(l).sort((a,b)=>Math.abs(f(a)-n)-Math.abs(f(b)-n));

  /* pages, recitation, meaning */
  for(const v of uniq){const base={cue:cue(v),d:v.d,why:at(v)};
    if(v.first)add('first',()=>({q:`Which ayah opens page ${v.p}?`,right:cut(v.ar),wrong:near(v).slice(0,5).map(x=>cut(x.ar)),...base,...rtl,...say(v)}));
    if(v.last)add('last',()=>({q:`Which ayah closes page ${v.p}?`,right:cut(v.ar),wrong:near(v).slice(0,5).map(x=>cut(x.ar)),...base,...rtl,...say(v)}));
    add('mean',()=>({q:'What does this ayah mean?',right:v.en,wrong:near(v).slice(0,6).map(x=>x.en),...base,ar:v.ar,say:{m:'en',t:v.en}}));
    add('rev',()=>({q:'Which ayah has this meaning?',right:cut(v.ar),wrong:arWrong(v),...base,en:v.en,...rtl,hide:1,...say(v)}));
    add('where',()=>({q:'Where is this ayah?',right:ds.length>1?`Page ${v.p}`:`Page ${v.p}, ${third(v)}`,wrong:ds.length>1?byDist(ps,v.p,x=>x).slice(0,7).map(p=>`Page ${p}`):shuf(ps.flatMap(p=>['top','middle','bottom'].map(t=>`Page ${p}, ${t}`))),...base,why:`${v.k} is on page ${v.p}, ${side(v.p)} side, ${third(v)}.`,ar:v.ar,hide:1}));
    if(v.tw)add('twin',()=>({q:`Which wording is on page ${v.p}?`,right:v.ar,wrong:[...v.tw.map(t=>t.ar),...near(v).slice(0,2).map(x=>x.ar)],...base,why:`${v.k} is on page ${v.p}. ${v.tw.map(t=>`${t.k} is on page ${t.p}`).join(', ')}.`,...rtl}));
    if(speak)add('recite',()=>({q:`Recite ayah ${v.k}, page ${v.p}.`,right:cut(v.ar),wrong:[],...base,...rtl,...say(v)}));
    if(v.ws.length>7){const h=Math.min(5,Math.ceil(v.ws.length/3)),tail=x=>{const w=x.ws.slice(Math.min(5,Math.ceil(x.ws.length/3)));return cut(w.join(' '))};
      add('finish',()=>({q:'How does this ayah go on?',ar:v.ws.slice(0,h).join(' ')+' …',right:tail(v),wrong:near(v).filter(x=>x.ws.length>7).slice(0,5).map(tail),...base,hide:1,...rtl,say:{m:'ar',t:v.ws.slice(h).join(' ')}}))}
  }
  vs.forEach((v,i)=>{const n=vs[i+1];if(!n||seen[v.ar]>1||seen[n.ar]>1||n.p-v.p>1)return;
    add('next',()=>({q:'Which ayah comes next?',right:cut(n.ar),wrong:arWrong(n).filter(x=>x!=cut(v.ar)),cue:cue(n),d:n.d,why:`${n.k} follows ${v.k}.`,ar:v.ar,...rtl,...say(n)}));
    add('prev',()=>({q:'Which ayah comes just before this one?',right:cut(v.ar),wrong:arWrong(v).filter(x=>x!=cut(n.ar)),cue:cue(v),d:v.d,why:`${v.k} comes before ${n.k}.`,ar:n.ar,...rtl,...say(v)}))});
  for(const P of pages){const c=P.v.length;add('count',()=>({q:`How many ayahs are on page ${P.p}?`,right:`${c}`,wrong:shuf([c-3,c-2,c-1,c+1,c+2,c+3].filter(x=>x>0)).map(String),cue:{p:P.p,all:1},d:P.d,why:`Page ${P.p} runs from ${P.v[0].k} to ${P.v.at(-1).k}.`,say:{m:'num',t:c}}))}

  /* length by word count */
  const about=c=>shuf([...new Set([1,2,3,Math.max(4,Math.round(c*.2))].flatMap(k=>[c-k,c+k]))].filter(x=>x>0)).map(String);
  for(const v of uniq)add('len',()=>({q:'How many words are in this ayah?',ar:v.ar,right:`${v.ws.length}`,wrong:about(v.ws.length),cue:cue(v),d:v.d,why:`${v.k} has ${v.ws.length} words as the mushaf spaces them.`,say:{m:'num',t:v.ws.length}}));
  for(const P of pages){const l=vs.filter(v=>v.p==P.p&&seen[v.ar]==1),s=[...l].sort((a,b)=>b.ws.length-a.ws.length);
    if(s.length>2&&vs.filter(v=>v.p==P.p&&v.ws.length>=s[0].ws.length).length==1)add('longest',()=>({q:`Which ayah on page ${P.p} has the most words?`,right:cut(s[0].ar),wrong:s.slice(1,6).map(x=>cut(x.ar)),cue:cue(s[0]),d:P.d,why:`${s[0].k} has ${s[0].ws.length} words.`,...rtl,hide:1}));
    if(s.length>2&&vs.filter(v=>v.p==P.p&&v.ws.length<=s.at(-1).ws.length).length==1)add('shortest',()=>({q:`Which ayah on page ${P.p} has the fewest words?`,right:cut(s.at(-1).ar),wrong:s.slice(0,-1).reverse().slice(0,5).map(x=>cut(x.ar)),cue:cue(s.at(-1)),d:P.d,why:`${s.at(-1).k} has ${s.at(-1).ws.length} words.`,...rtl,hide:1}));
    const len=vs.filter(v=>v.p==P.p);for(const x of s.slice(0,4))if(len.filter(y=>y.ws.length==x.ws.length).length==1&&s.length>3)add('sum',()=>({q:`Which ayah on page ${P.p} has ${x.ws.length} words?`,right:x.k,wrong:byDist(len.filter(y=>y.k!=x.k),x.ws.length,y=>y.ws.length).map(y=>y.k),cue:cue(x),d:P.d,why:`${x.k} has ${x.ws.length} words.`,hide:1}))}

  /* uncommon words: those al-Muyassar explains, or whose root is rare in the Quran */
  const W=vs.flatMap(v=>{const m=v.x.m||{},r=v.x.r||[],l=[];v.ws.forEach((w,i)=>{const g=m[i],e=r.find(x=>x[0]==i&&x[1]==i);if(g||e)l.push({v,i,w:same(w),g:v.x.g?.[i],m:g,e:e?.[2],rare:e||g&&g[3]<=20&&!g[2].includes('PN')})});return l});
  const rare=W.filter(x=>x.rare&&x.g&&!x.m?.[2].includes('PN'));
  const done=new Set();
  for(const x of rare){const id=x.w+clean(x.g);if(done.has(id))continue;done.add(id);
    const show={ar:markAt(x.v.ws,x.i,x.i),cue:cue(x.v),d:x.v.d,why:`${x.w} is in ${x.v.k}, page ${x.v.p}: “${clean(x.g)}”.${x.m?` Its root is ${spaced(x.m[0])}, used ${x.m[3]} time${x.m[3]==1?'':'s'} in the Quran.`:''}`};
    const others=()=>shuf(rare.filter(y=>y.w!=x.w&&y.m?.[0]!=x.m?.[0]&&clean(y.g).toLowerCase()!=clean(x.g).toLowerCase())).sort((a,b)=>(kindOf(b.m?.[2]||'N')==kindOf(x.m?.[2]||'N'))-(kindOf(a.m?.[2]||'N')==kindOf(x.m?.[2]||'N')));
    if(!x.m||x.m[3]<=60)add('gloss',()=>({q:'What does the marked word mean?',right:clean(x.g),wrong:others().slice(0,6).map(y=>clean(y.g)),...show,say:{m:'en',t:clean(x.g)}}));
    if(!x.m||x.m[3]<=60)add('which',()=>({q:`Which word means “${clean(x.g)}”?`,right:x.w,wrong:others().slice(0,6).map(y=>y.w),...show,ar:null,...rtl,hide:1,say:{m:'ar',t:x.w}}));
    if(x.e){const ot=()=>shuf(rare.filter(y=>y.e&&y.w!=x.w&&y.e!=x.e&&y.m?.[0]!=x.m?.[0])).sort((a,b)=>Math.abs(a.v.p-x.v.p)-Math.abs(b.v.p-x.v.p)).slice(0,6);
      add('gharib',()=>({q:`Al-Muyassar explains a word on page ${x.v.p} like this. Which word?`,right:x.w,wrong:ot().map(y=>y.w),...show,ar:x.e,...rtl,hide:1,say:{m:'ar',t:x.w}}));
      add('explain',()=>({q:'How does al-Muyassar explain the marked word?',right:x.e,wrong:ot().map(y=>y.e),...show,...rtl}))}}

  /* grammar */
  const G=W.filter(x=>x.m&&!x.m[2].includes('PN')),allRoots=[...new Set(G.map(x=>x.m[0]))],byRoot={};
  G.forEach(x=>(byRoot[x.m[0]]??=[]).push(x));
  const gset=new Set(),once=(t,x)=>{const id=t+x.w+x.m[2];if(gset.has(id))return false;gset.add(id);return true};
  const F=x=>x.m[2].split(' '),desc=x=>{const t=F(x),n=tag(x.m[2]),k=kindOf(x.m[2]),c=t.find(y=>CASES[y]);return k+(t[0]=='V'?WHO[n]?`, ${WHO[n].replace(/^[A-Z](?=[a-z])/,c=>c.toLowerCase())}`:'':(/P$/.test(n)?', plural':/D$/.test(n)?', dual':/S$/.test(n)?', singular':'')+(c?`, ${CASES[c].toLowerCase()}`:''))};
  for(const x of G){const [root,lem,f,n]=x.m,k=kindOf(f),t=F(x),show={ar:markAt(x.v.ws,x.i,x.i),cue:cue(x.v),d:x.v.d,why:`${x.w} comes from the root ${spaced(root)}. Here it is: ${desc(x)}. See ${x.v.k}, page ${x.v.p}.`};
    if(n<400&&once('root',{w:lem,m:['','','']})&&root.length>2){const sim=r=>[...r].filter(c=>root.includes(c)).length;add('root',()=>({q:'What is the root of the marked word?',right:spaced(root),wrong:shuf(allRoots.filter(r=>r!=root&&r.length>2)).sort((a,b)=>sim(b)-sim(a)).slice(0,5).map(spaced),...show,...rtl}))}
    if(strong(k)&&once('kind',x))add('kind',()=>({q:'What kind of word is the marked word?',right:k,wrong:shuf(KINDSOF.filter(y=>y!=k)).sort((a,b)=>(b[0]==k[0])-(a[0]==k[0])).slice(0,5),...show}));
    const vf=+f.match(/VF(\d+)/)?.[1];
    if(vf>1&&vf<11&&once('form',x))add('form',()=>({q:'Which verb pattern is the marked word built on?',right:`Form ${ROMAN[vf]}, ${WAZN[vf]}`,wrong:shuf(Object.keys(WAZN).filter(y=>y!=vf&&y!=9)).map(y=>`Form ${ROMAN[y]}, ${WAZN[y]}`),...show}));
    const nm=tag(f);
    if(t[0]=='V'&&WHO[nm]&&once('who',x))add('who',()=>({q:'Who is the marked verb about?',right:WHO[nm],wrong:shuf(Object.values(WHO)).filter(y=>y!=WHO[nm]).slice(0,5),...show}));
    const cs=t.find(y=>CASES[y]),md=t.find(y=>MOODS[y]);
    if(once('ending',x)){if(cs&&t[0]=='N')add('ending',()=>({q:'Which case is the marked word in?',right:CASES[cs],wrong:Object.values(CASES),...show}));
      else if(md&&t.includes('IMPF')&&(md!='IND'))add('ending',()=>({q:'Which mood is the marked verb in?',right:MOODS[md],wrong:Object.values(MOODS),...show}))}
  }
  for(const r in byRoot){const l=[...new Map(byRoot[r].map(x=>[x.w,x])).values()];if(l.length<2||r.length<3)continue;
    const d=new Map();l.forEach(x=>{const k=desc(x);d.set(k,(d.get(k)||0)+1)});
    if(l.length>2)for(const x of l){if(d.get(desc(x))>1)continue;
      add('vary',()=>({q:`These words all come from the root ${spaced(r)}. Which one is this: ${desc(x)}?`,right:x.w,wrong:shuf(l.filter(y=>y.w!=x.w&&desc(y)!=desc(x))).map(y=>y.w),cue:cue(x.v),d:x.v.d,why:`${x.w} is in ${x.v.k}, page ${x.v.p}, where it means “${clean(x.g)||'…'}”.`,...rtl,hide:1,say:{m:'ar',t:x.w}}))}
    for(const x of l.slice(0,3)){const y=l.find(z=>z.m[1]!=x.m[1]);if(!y||x.m[3]>400)continue;
      add('same',()=>({q:'Which word shares its root with the marked word?',right:y.w,wrong:shuf(G.filter(z=>z.m[0]!=r)).sort((a,b)=>[...b.m[0]].filter(c=>r.includes(c)).length-[...a.m[0]].filter(c=>r.includes(c)).length).slice(0,5).map(z=>z.w),ar:markAt(x.v.ws,x.i,x.i),cue:cue(x.v),d:x.v.d,why:`Both come from ${spaced(r)}. ${y.w} is in ${y.v.k}, page ${y.v.p}.`,...rtl}))}
  }

  /* tajwid */
  const inside=(v,a,z)=>new Set(Object.entries(v.x.t||{}).filter(([,l])=>l.some(e=>e[0]<=z&&e[1]>=a)).map(e=>e[0]));
  const tset=new Set();
  for(const v of vs){const t=v.x.t||{};
    for(const k in t){
      t[k].forEach(([a,z],i)=>{const id=k+v.ws.slice(a,z+1).join(' ');if(tset.has(id)||z-a>2||(COMMON.has(k)&&i))return;tset.add(id);
        add('rule',()=>{const h=inside(v,a,z),fam=FAMILY.find(f=>f.includes(k)),w=[...shuf(fam),...shuf(FAMILY.flat())].filter(x=>!h.has(x));
          return{q:`Which tajwid rule is in the marked word${a==z?'':'s'}?`,ar:markAt(v.ws,a,z),right:rule(k),wrong:w.map(rule),cue:cue(v),d:v.d,why:`${RULES[k][0]}: ${RULES[k][2]}${k=='arid'||k=='iwad'||k=='qalk'?' This applies when you stop here.':''}`}})});
      if(!COMMON.has(k)&&t[k].length&&t[k].length<9&&v.ws.length>5&&seen[v.ar]==1)add('times',()=>{const c=t[k].length;return{q:`How many times does ${RULES[k][0]} come in this ayah?`,ar:v.ar,right:`${c}`,wrong:shuf([c-2,c-1,c+1,c+2,c+3].filter(x=>x>=0)).map(String),cue:cue(v),d:v.d,why:`${RULES[k][2]} Look at: ${t[k].map(([a,z])=>v.ws.slice(a,z+1).join(' ')).join('، ')}`,say:{m:'num',t:c}}});
    }
    if(Object.keys(t).length>3&&v.ws.length>4&&v.ws.length<40&&seen[v.ar]==1)add('absent',()=>{const a=shuf(FAMILY.flat().filter(k=>!t[k]&&!COMMON.has(k)))[0];if(!a)return null;return{q:'Which of these rules does not come in this ayah?',ar:v.ar,right:rule(a),wrong:shuf(Object.keys(t)).map(rule),cue:cue(v),d:v.d,why:`${RULES[a][0]}: ${RULES[a][2]}`}});
  }
  for(const P of pages)for(const k of FAMILY.flat()){const on=vs.filter(v=>v.p==P.p&&seen[v.ar]==1),y=on.filter(v=>v.x.t?.[k]),no=on.filter(v=>v.x.t&&!v.x.t[k]);
    if(y.length&&no.length>1&&!COMMON.has(k))add('has',()=>{const v=shuf(y)[0],[a,z]=v.x.t[k][0];return{q:`Which of these ayahs on page ${P.p} has ${RULES[k][0]}?`,right:cut(v.ar),wrong:shuf(no).filter(n=>cut(n.ar)!=cut(v.ar)).map(x=>cut(x.ar)),cue:cue(v),d:P.d,why:`It comes at ${v.ws.slice(a,z+1).join(' ')}. ${RULES[k][2]}`,...rtl,hide:1}})}

  /* storyline and tafsir */
  const beats=ds.flatMap(d=>d.story.map(([r,t],i)=>({r,t,d,i,v:vs.find(x=>x.k==expand(r)[0])}))).filter(b=>b.v);
  const bc=b=>{const k=expand(b.r);return{p:b.v.p,ask:vs.filter(x=>k.includes(x.k)&&x.p==b.v.p).flatMap(x=>x.r),keys:k}},nb=b=>byDist(beats.filter(x=>x!=b&&x.r!=b.r),b.d.b,x=>x.d.b);
  beats.forEach((b,i)=>{const on=`They are on pages ${2*b.d.b-1}–${2*b.d.b}.`,base={cue:bc(b),d:b.d};
    add('theme',()=>({q:`What are ayahs ${b.r} about?`,right:b.t,wrong:nb(b).slice(0,5).map(x=>x.t),...base,why:on,say:{m:'en',t:b.t,loose:1}}));
    add('beat',()=>({q:'Which ayahs tell this part?',en:b.t,right:b.r,wrong:nb(b).slice(0,5).map(x=>x.r),...base,why:on,hide:1}));
    const n=beats[i+1];if(n&&n.d.b-b.d.b<2)add('after',()=>({q:'What comes next in the story?',en:b.t,right:n.t,wrong:nb(n).filter(x=>x!=b).slice(0,5).map(x=>x.t),cue:bc(n),d:n.d,why:`Next come ayahs ${n.r}.`,say:{m:'en',t:n.t,loose:1}}));
    const rest=beats.slice(i+1).filter(x=>x.d==b.d);if(rest.length>1)add('opens',()=>({q:`Which of these comes first on pages ${2*b.d.b-1}–${2*b.d.b}?`,right:b.t,wrong:shuf(rest).map(x=>x.t),...base,why:`It is ayahs ${b.r}.`,hide:1}));
  });
  const heads=ds.flatMap(d=>d.ik.map(([r,hs])=>({r,hs,d,v:vs.find(x=>x.k==r.split('-')[0])}))).filter(x=>x.v);
  heads.forEach(x=>x.hs.forEach(h=>{if(!heads.some(y=>y.r!=x.r&&y.hs.includes(h)))add('tafsir',()=>({q:`Ibn Kathir has a section called “${h}”. Which ayah is it under?`,right:x.r,wrong:shuf(heads.filter(y=>y.r!=x.r)).slice(0,6).map(y=>y.r),cue:cue(x.v),d:x.d,why:`It comes under ${x.r}, page ${x.v.p}.`,hide:1}))}));
  const tf=ds.flatMap(d=>(wd.tf?.[d.b]||[]).map(([r,l])=>({r,l,d,v:vs.find(x=>expand(r).includes(x.k))}))).filter(x=>x.v);
  tf.forEach(x=>x.l.forEach(s=>add('ik',()=>({q:'Ibn Kathir writes this about some ayahs on these pages. Which ones?',en:s,right:x.r,wrong:[...byDist(tf.filter(y=>y.r!=x.r),x.v.p,y=>y.v.p).map(y=>y.r),...nb({d:x.d}).map(y=>y.r)].filter(r=>!expand(r).some(k=>expand(x.r).includes(k))),cue:cue(x.v),d:x.d,why:`It is from his tafsir of ${x.r}, page ${x.v.p}.`,hide:1}))));
  return out;
}
/* n questions, taking the topics in turn so a mixed quiz stays mixed. */
export function quiz(ds,n,{wd={},topic='all',speak=false}={}){
  const all=bank(ds,wd,speak),T={},size={all:all.length};
  for(const [t,f] of all){const k=TOPIC[t];size[k]=(size[k]||0)+1;if(topic=='all'||topic==k)((T[topic=='all'?k:'x']??={})[t]??=[]).push(f)}
  const lanes=shuf(Object.values(T)).map(g=>shuf(Object.values(g)).map(shuf)),out=[],used=new Set();
  while(out.length<n&&lanes.some(g=>g.length))for(const g of lanes){let q=null;
    while(!q&&g.length){const l=g.shift(),f=l.pop();if(!f)continue;if(l.length)g.push(l);const x=f(),id=x&&x.q+(x.ar||'')+(x.en||'');if(x&&!used.has(id)){used.add(id);q=x}}
    if(q&&out.length<n)out.push(q)}
  return{qs:shuf(out),size};
}
