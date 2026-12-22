/* The group room: its chat and its game. Each is one small file in Netlify Blobs, so talking and playing never wake the database.
   The database is asked once, when the chat opens: a member gets a signed ticket that works for that room only.
   When someone leaves or is removed the room's epoch changes, which ends every ticket. Members fetch a new one by themselves. */
import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';
import {NONE,act,advance,seen,view,without} from './game.mjs';
const KEEP=200,DAYS=30,LIFE=2*36e5,TEXT=500;
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'authorization, content-type','access-control-allow-methods':'GET, POST, DELETE','access-control-max-age':'86400'};
const json=(o,status=200)=>Response.json(o,{status,headers:{'cache-control':'no-store',...CORS}});
const EMPTY={epoch:1,m:[]};

/* store: {get(key) -> {data,etag} or null, put(key,data,etag or null) -> true if nobody else wrote first, del(key)} */
export const blobStore=s=>({
  get:async k=>{const r=await s.getWithMetadata(k,{type:'json',consistency:'strong'});return r&&{data:r.data,etag:r.etag}},
  put:async(k,v,etag)=>(await s.setJSON(k,v,etag?{onlyIfMatch:etag}:{onlyIfNew:true})).modified,
  del:k=>s.delete(k)});
async function change(store,key,empty,f){
  for(let i=0;i<8;i++){const r=await store.get(key),d=f(structuredClone(r?.data||empty));if(!d)return null;if(await store.put(key,d,r?.etag))return d;await new Promise(x=>setTimeout(x,20+Math.random()*60*i))}
  throw Error('the room is busy');
}
const talk=(s,g,f)=>change(s,'room/'+g,EMPTY,f),play=(s,g,f)=>change(s,'game/'+g,NONE,f);
async function secret(store){
  let r=await store.get('key');if(!r){await store.put('key',{k:randomBytes(32).toString('base64url')},null);r=await store.get('key')}return r.data.k;
}
const sign=(p,k)=>createHmac('sha256',k).update(p).digest('base64url');
/* Called by the accounts server, after it has checked membership. */
export async function ticket(store,{group,user,name,owner}){
  const r=await store.get('room/'+group),p=Buffer.from(JSON.stringify({g:group,u:user,n:name,o:owner,e:(r?.data||EMPTY).epoch,x:Date.now()+LIFE})).toString('base64url');
  return `${p}.${sign(p,await secret(store))}`;
}
export const shutOut=(store,g)=>talk(store,g,d=>({...d,epoch:d.epoch+1}));
export const forgetUser=async(store,g,u)=>{await talk(store,g,d=>({epoch:d.epoch+1,m:d.m.filter(m=>m.u!=u)}));if(await store.get('game/'+g))await play(store,g,d=>without(d,u))};
export const closeRoom=async(store,g)=>{await talk(store,g,d=>({epoch:d.epoch+1,m:[],closed:true}));if(await store.get('game/'+g))await play(store,g,()=>NONE)};

export const cleanText=v=>typeof v=='string'?[...v.normalize('NFC').replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g,'').replace(/\n{3,}/g,'\n\n').trim()].slice(0,TEXT).join(''):'';
export async function handleChat(req,store){
  if(req.method=='OPTIONS')return new Response(null,{status:204,headers:CORS});
  try{
    const [p,s]=(req.headers.get('authorization')?.match(/^Ticket (\S{20,2000})$/)?.[1]||'').split('.'),good=p&&s&&sign(p,await secret(store));
    if(!good||good.length!=s.length||!timingSafeEqual(Buffer.from(good),Buffer.from(s)))return json({error:'ticket'},401);
    const t=JSON.parse(Buffer.from(p,'base64url'));if(t.x<Date.now())return json({error:'ticket'},401);
    const show=d=>({v:`${d.epoch}.${d.m.length}.${d.m.at(-1)?.id||0}`,m:d.m.map(({u,...m})=>({...m,me:u==t.u||undefined}))});
    const old=Date.now()-DAYS*864e5;
    if(req.method=='GET'){
      const at=new URL(req.url).searchParams,gv=at.get('g'),now=Date.now();
      const [d,g]=await Promise.all([store.get('room/'+t.g).then(r=>r?.data||EMPTY),gv==null?null:store.get('game/'+t.g).then(r=>r?.data||NONE)]);if(d.epoch!=t.e||d.closed)return json({error:'ticket'},401);
      const r=show({...d,m:d.m.filter(m=>m.t>old)});const out=r.v==at.get('v')?{v:r.v}:r;
      if(g){let x=g;if(advance(structuredClone(g),now)||seen(structuredClone(g),t.u,now)){x=await play(store,t.g,y=>advance(seen(y,t.u,now)||y,now)||y)}if(String(x.ver)!=gv)out.game=view(x,t.u,now)}
      return json(out);
    }
    const raw=await req.text();let b=null;try{b=raw.length<2e5&&JSON.parse(raw)}catch{}
    let bad=null;
    if(req.method=='POST'&&b?.game&&typeof b.game=='object'){
      const d=(await store.get('room/'+t.g))?.data||EMPTY;if(d.epoch!=t.e||d.closed)return json({error:'ticket'},401);
      const now=Date.now(),g=await play(store,t.g,g=>{bad=null;const x=act(g,{u:t.u,n:t.n},b.game,now);if(typeof x=='string'){bad=x;return null}return x});
      return bad?json({error:bad},400):json({game:view(g,t.u,now)});
    }
    const d=await talk(store,t.g,d=>{
      bad=null;if(d.epoch!=t.e||d.closed){bad=['ticket',401];return null}
      if(req.method=='POST'){
        const x=cleanText(b?.text);if(!x){bad=['Write something first.',400];return null}
        if(d.m.filter(m=>m.u==t.u&&m.t>Date.now()-3e4).length>=10){bad=['That is a lot of messages at once. Wait half a minute.',429];return null}
        return{...d,m:[...d.m.filter(m=>m.t>old),{id:randomBytes(6).toString('base64url'),u:t.u,n:t.n,t:Date.now(),x}].slice(-KEEP)};
      }
      if(req.method=='DELETE'){const m=d.m.find(m=>m.id==b?.id);if(!m)return d;if(m.u!=t.u&&!t.o){bad=['You can only delete your own messages.',403];return null}return{...d,m:d.m.filter(y=>y!=m)}}
      bad=['Not allowed.',405];return null;
    });
    return bad?json({error:bad[0]},bad[1]):json(show(d));
  }catch(e){console.error('chat failed:',e?.message);return json({error:'The chat did not answer. Try again.'},503)}
}
