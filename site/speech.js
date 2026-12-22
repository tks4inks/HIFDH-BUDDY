// Turns speech into text with the browser's own recogniser, and compares what was said with the answer.

/* ---------- Arabic ---------- */
// Speech engines return everyday spelling and the mushaf uses Uthmani spelling, so compare the consonant outline only.
export const bare=w=>w.replace(/[\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed\u0888\u08c8-\u08ff]/g,'').replace(/[ٱأإآاء]/g,'').replace(/[ىئ]/g,'ي').replace(/ؤ/g,'و').replace(/ة/g,'ه').replace(/[^\u0621-\u064a]/g,'')||(/[ٱأإآاء]/.test(w)?'ا':'');
// Opening letters are read by name.
const NAMES={ا:'الف',ل:'لام',م:'ميم',ص:'صاد',ر:'را',ك:'كاف',ه:'ها',ي:'يا',ع:'عين',ط:'طا',س:'سين',ح:'حا',ق:'قاف',ن:'نون'};
const OPENERS=new Set(['الم','المص','الر','المر','كهيعص','طه','طسم','طس','يس','ص','حم','عسق','ق','ن']);
export const words=s=>s.split(/\s+/).filter(Boolean);
const letters=w=>w.replace(/[\u0610-\u061a\u0640\u064b-\u065f\u0670\u06d6-\u06ed]/g,'').replace(/[ٱأإآ]/g,'ا');
/* Target words, each with the outlines that count as saying it. */
const targets=s=>words(s).map((w,i)=>{const l=letters(w),o=[bare(w)];if(i<2&&OPENERS.has(l)&&/[\u0653\u06e4]|^[نقص]/.test(w))o.push(bare([...l].map(c=>NAMES[c]).join('')));return{w,o}});
function dist(a,b){const m=a.length,n=b.length;let p=Array.from({length:n+1},(_,i)=>i);for(let i=1;i<=m;i++){const c=[i];for(let j=1;j<=n;j++)c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]!=b[j-1]));p=c}return p[n]}
const like=(a,b)=>{if(!a||!b)return false;if(a==b)return true;const L=Math.max(a.length,b.length);return Math.abs(a.length-b.length)<3&&dist(a,b)<=(L>=7?2:L>=4?1:0)};
/* Lines the words said up with the words of the ayah. Skipping costs a little, so a stray word does not jump far ahead. */
export function recite(target,said){
  const T=targets(target),S=words(said).map(bare).filter(Boolean),m=T.length,n=S.length,C=.06,G=4;
  const best=Array.from({length:m+1},()=>new Float64Array(n+1)),mv=Array.from({length:m+1},()=>new Uint8Array(n+1));
  const eq=(i,s)=>T[i].o.some(o=>like(o,s));
  for(let i=m;i>=0;i--)for(let j=n;j>=0;j--){
    let b=0,k=0;const t=(v,x)=>{if(v>b+1e-9){b=v;k=x}};
    if(i<m&&j<n){
      if(eq(i,S[j]))t(best[i+1][j+1]+1,1);
      for(let g=2;g<=G&&j+g<=n;g++)if(eq(i,S.slice(j,j+g).join('')))t(best[i+1][j+g]+1,g+2);   // one word heard as several
      if(i+1<m&&like(T[i].o[0]+T[i+1].o[0],S[j]))t(best[i+2][j+1]+2,2);                           // two words heard as one
    }
    if(i<m)t(best[i+1][j]-C,8);if(j<n)t(best[i][j+1]-C,9);
    best[i][j]=b;mv[i][j]=k;
  }
  const ok=Array(m).fill(false);let i=0,j=0,extra=0,at=0;
  while(i<m||j<n){const k=mv[i][j];if(!k){extra+=n-j;break}
    if(k==1){ok[i++]=true;j++}else if(k==2){ok[i]=ok[i+1]=true;i+=2;j++}else if(k<=6){ok[i++]=true;j+=k-2}else if(k==8)i++;else{j++;extra++}
    if(k<8)at=i}
  const hit=ok.filter(Boolean).length;
  return{ws:T.map((t,i)=>({w:t.w,s:ok[i]?'ok':i<at?'miss':'wait'})),hit,all:m,extra,at,score:m?hit/m:0};
}

/* ---------- numbers ---------- */
const EN={zero:0,one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const AR=[['واحد|واحده|احد|احدي',1],['اثنان|اثنين|اثنتان|اثنتين|اثنا|اثني|اثنتا',2],['ثلاثه|ثلاث',3],['اربعه|اربع',4],['خمسه|خمس',5],['سته|ست',6],['سبعه|سبع',7],['ثمانيه|ثماني|ثمان',8],['تسعه|تسع',9],['عشره|عشر',10],['عشرون|عشرين',20],['ثلاثون|ثلاثين',30],['اربعون|اربعين',40],['خمسون|خمسين',50],['ستون|ستين',60],['سبعون|سبعين',70],['ثمانون|ثمانين',80],['تسعون|تسعين',90],['مئه|مائه|ميه',100]].flatMap(([w,n])=>w.split('|').map(x=>[x,n]));
const ARN=Object.fromEntries(AR);
const plain=w=>letters(w).replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/ؤ/g,'و');
export function number(s){
  const d=s.replace(/[٠-٩]/g,c=>c.charCodeAt(0)-0x660).match(/\d+/g);if(d)return+d.at(-1);
  let tot=0,any=false,prev=0;
  for(let w of words(s.toLowerCase().replace(/[-,.]/g,' '))){
    if(w=='hundred'){tot=(tot||1)*100;any=true;prev=100;continue}
    let n=EN[w]??ARN[plain(w)]??ARN[plain(w).replace(/^و/,'')];if(n==null)continue;
    // a new number after a finished one replaces it: "ten, no, twelve"
    const joins=any&&(prev>=20&&n<10&&/[a-z]/.test(w)||/^و/.test(w)&&plain(w)!='واحد'||n==10&&prev<10&&/[\u0621-\u064a]/.test(w)||prev==100);
    tot=joins?tot+n:n;any=true;prev=n;
  }
  return any?tot:null;
}

/* ---------- English meaning ---------- */
const STOP=new Set('a an the and or but of to in on at by for from with as is are was were be been being am do does did done have has had having it its this that these those there then than so if not no nor who whom which what when where how why he she they them his her their him you your yours we us our i me my mine will shall would should may might can could must let also all any some such into unto upon up out over off about very indeed verily lo o oh ye thou thee thy thine hath doth dost hast art shalt wilt say said says one ones thing things'.split(' '));
const SAME=['god allah lord','fire hell hellfire blaze','garden gardens paradise heaven jannah','heavens sky skies heaven','messenger messengers apostle apostles prophet prophets','pray prayer prayers salah worship','charity zakat zakah alms spend spent','book scripture','believe faith believers believer believing believed','disbelieve disbelievers unbelievers unbeliever reject rejected faithless deny denied','sin sins wrong evil wicked','reward recompense','punishment penalty chastisement torment wrath','fear righteous pious god-fearing taqwa','merciful mercy gracious compassionate','forgive forgiving forgiveness pardon','know knowledge knower knows knowing knoweth','mankind people men man humans human humanity','create created creator creation','signs sign verses revelations ayat','path way road','lie lies falsehood false','day judgment judgement resurrection'];
const stem=w=>w.replace(/'s$/,'').replace(/(eth|est|ing|edly|ed|ies|es|s|ly)$/,m=>m=='ies'?'y':'').replace(/(.)\1$/,'$1').replace(/e$/,'');
const GROUP={};SAME.forEach((g,i)=>g.split(' ').forEach(w=>(GROUP[stem(w)]??=new Set()).add(i)));
const toks=s=>words(s.toLowerCase().replace(/[^a-z0-9' ]+/g,' ')).map(w=>w.replace(/^'+|'+$/g,'')).filter(w=>w&&!STOP.has(w));
const close=(a,b)=>a==b||(a.length>4&&b.length>4&&dist(a,b)<2)||[...(GROUP[a]||[])].some(g=>GROUP[b]?.has(g));
/* How many of the key words of the meaning were said, in any order. */
export function meaning(target,said){
  const S=toks(said).map(stem),seen=new Set(),ws=words(target).map(w=>{const t=toks(w).map(stem);if(!t.length)return{w,s:'skip'};const hit=t.some(x=>S.some(y=>close(x,y)));t.forEach(x=>seen.add(x+'|'+hit));return{w,s:hit?'ok':'wait'}});
  const all=seen.size,hit=[...seen].filter(x=>x.endsWith('true')).length;return{ws,hit,all,score:all?hit/all:0};
}

/* ---------- picking a choice by voice ---------- */
export function choose(opts,said){
  const s=said.trim().toLowerCase();if(!s)return null;
  const L=s.match(/^(?:(?:option|answer|letter|choice|number)\s+)?([a-d])\.?$/);if(L&&opts[L[1].charCodeAt(0)-97])return L[1].charCodeAt(0)-97;
  const num=number(s);if(opts.every(o=>/^\d+$/.test(o)))return num==null?null:(i=>i<0?null:i)(opts.findIndex(o=>+o==num));
  const sc=opts.map(o=>{const ar=/[\u0621-\u064a]/.test(o);if(ar){const t=words(o.replace('…','')).join(' '),r=recite(t,said);return r.hit/Math.max(1,Math.min(r.all,Math.max(3,words(said).length)))}
    const nums=o.match(/\d+/g);let v=meaning(o,said);const T=toks(said);let x=T.length?v.hit/Math.max(1,Math.min(v.all,Math.max(2,T.length))):0;if(nums){const have=(said.match(/\d+/g)||[]).concat(num!=null?[String(num)]:[]);x=x*.5+nums.filter(n=>have.includes(n)).length/nums.length*.5}return x});
  const best=Math.max(...sc),i=sc.indexOf(best);return best>=.4&&sc.filter(x=>x>best-.08).length==1?i:null;
}

/* ---------- microphone ---------- */
const SR=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
export const canListen=!!SR;
const WHY={'not-allowed':'The microphone is blocked for this site. Allow it in your browser settings, or type your answer.','service-not-allowed':'This browser does not allow speech to text here. You can type your answer.','audio-capture':'No microphone was found. You can type your answer.',network:'Speech to text needs an internet connection. You can type your answer.','language-not-supported':'This browser cannot listen in that language. You can type your answer.'};
/* Keeps listening through pauses until stop() is called. onText gets everything heard so far. */
export function listen({lang,before='',onText,onEnd}){
  let on=true,kept=before.trim(),live='',r,fails=0;
  // Android repeats earlier words in continuous mode, so there it listens phrase by phrase.
  const cont=!/Android/i.test(globalThis.navigator?.userAgent||'');
  const join=(...a)=>a.map(x=>x.trim()).filter(Boolean).join(' ');
  const end=m=>{if(!on)return;on=false;onEnd(m)};
  const start=()=>{
    r=new SR();r.lang=lang;r.interimResults=true;r.continuous=cont;r.maxAlternatives=1;live='';
    r.onresult=e=>{fails=0;live=join(...Array.from(e.results,x=>x[0].transcript));if(on)onText(join(kept,live))};
    r.onerror=e=>{if(WHY[e.error])end(WHY[e.error]);else if(e.error!='no-speech'&&e.error!='aborted')fails++};
    r.onend=()=>{kept=join(kept,live);live='';if(!on)return;if(++fails>6)return end('');setTimeout(()=>{if(on)try{start()}catch{end('')}},150)};
    r.start();
  };
  try{start()}catch{on=false;queueMicrotask(()=>onEnd('The microphone could not start. You can type your answer.'))}
  return{stop(){if(!on)return;on=false;try{r.stop()}catch{}onEnd('')},drop(){on=false;try{r.abort()}catch{}}};
}
