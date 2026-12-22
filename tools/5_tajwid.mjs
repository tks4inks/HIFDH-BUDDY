// Finds where each tajwid rule applies in the app's own text, and stores it by word.
// Needs @quran.ws/tajweed (MIT) and @quran.ws/tajweed-rules (CC BY 4.0) unpacked in D.
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
const D='/tmp/dl/',ROOT=new URL('..',import.meta.url).pathname;
const {Tajweed}=await import(D+'_quran.ws_tajweed/package/dist/index.js');
const T=new Tajweed(JSON.parse(readFileSync(D+'_quran.ws_tajweed-rules/package/rules.json')));
const MAP={'izhar-halqi':'izhar','idgham-bi-ghunnah':'idghamg','idgham-bila-ghunnah':'idghamn','iqlab':'iqlab','ikhfa-haqiqi':'ikhfa','izhar-mutlaq':'izharm','idgham-shafawi':'idghams','ikhfa-shafawi':'ikhfas','izhar-shafawi':'izhars','mushaddadatan':'ghunnah','madd-lazim':'lazim','madd-arid':'arid','laam-al-tarif':'shams'};
const HUK={'madd-muttasil':'muttasil','madd-munfasil':'munfasil','madd-silah-kubra':'silahk','madd-silah-sughra':'silahs','madd-iwad':'iwad','madd-badal':'badal','qalqalah-sughra':'qals','qalqalah-kubra':'qalk','qalqalah-mutatarrifa':'qalk','raa-tafkheem':'raah','raa-tarqeeq':'raal','lam-jalalah-tafkheem':'lamh','lam-jalalah-tarqeeq':'laml'};
const out={};
for(const f of readdirSync(ROOT+'site/data/b'))for(const P of JSON.parse(readFileSync(ROOT+'site/data/b/'+f)).pages)for(const v of P.v){
  const cp=[...v.ar],w=[];let n=0;cp.forEach((c,i)=>{w[i]=n;if(c==' ')n++});w.push(n);
  let sp=T.analyze(v.ar).map(s=>({k:HUK[s.hukumId]||MAP[s.categoryId],a:s.start,z:s.end})).filter(s=>s.k);
  // يا أيها and ها أنتم are written as one word but read as two, so they are munfasil only.
  sp=sp.filter(s=>s.k!='muttasil'||!sp.some(o=>o.k=='munfasil'&&o.a<s.z&&s.a<o.z));
  const r={};for(const s of sp){const e=[w[s.a],w[Math.max(s.a,s.z-1)]],l=r[s.k]??=[];if(!l.some(x=>x[0]==e[0]&&x[1]==e[1]))l.push(e)}
  out[v.k]=r;
}
writeFileSync('/tmp/w/tajwid.json',JSON.stringify(out));
const c={};Object.values(out).forEach(r=>Object.entries(r).forEach(([k,l])=>c[k]=(c[k]||0)+l.length));console.log(Object.keys(out).length,c);
