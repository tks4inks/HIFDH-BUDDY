import {createHash,randomBytes} from 'node:crypto';
import {GOALS,MAX_SECONDS,points,streak,later} from '../../site/rules.js';
import {ticket,shutOut,forgetUser,closeRoom} from './chat.mjs';

class Fail extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(s,m)=>{throw new Fail(s,m)};
const hash=s=>createHash('sha256').update(s).digest('hex');
const CODE='ABCDEFGHJKMNPQRSTUVWXYZ23456789',code=n=>Array.from(randomBytes(n*2)).filter(b=>b<CODE.length*8).slice(0,n).map(b=>CODE[b%CODE.length]).join('').padEnd(n,'A');
const UUID=/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i,DATE=/^\d{4}-\d\d-\d\d$/;
/* The phone app calls from its own origin. Every call but the first sign-in carries a bearer token, never a cookie. */
const CORS={'access-control-allow-origin':'*','access-control-allow-headers':'authorization, content-type','access-control-allow-methods':'GET, POST, PATCH, DELETE','access-control-max-age':'86400'};
const json=(o,status=200,h={})=>Response.json(o,{status,headers:{'cache-control':'no-store',...CORS,...h}});

/* Names are shown to other people: one line, no invisible or direction-changing characters. */
export function cleanName(v,max=24){
  const s=typeof v=='string'?v.normalize('NFC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu,'').replace(/\s+/g,' ').trim():'';
  return [...s].length>=2&&[...s].length<=max&&/\p{L}/u.test(s)&&!/@|https?:|www\./i.test(s)?s:null;
}
const int=(v,max)=>Number.isFinite(v)?Math.max(0,Math.min(max,Math.floor(v))):0;
const realDay=(d,back)=>{if(typeof d!='string'||!DATE.test(d))return false;const t=Date.parse(d+'T00:00:00Z');return !isNaN(t)&&new Date(t).toISOString().slice(0,10)==d&&t<=Date.now()+14*36e5&&t>=Date.now()-12*36e5-(back+1)*864e5};
const BACK=14; // days a device may have been offline and still report

export async function handle(req,ctx){
  if(req.method=='OPTIONS')return new Response(null,{status:204,headers:CORS});
  try{
    const url=new URL(req.url),path=url.pathname.replace(/^\/api\//,'').replace(/\/$/,'').split('/');
    let body={};
    if(req.method!='GET'){const raw=await req.text();if(raw.length>4e6)fail(413,'Too much at once.');if(raw)try{body=JSON.parse(raw)}catch{fail(400,'That request could not be read.')}if(!body||typeof body!='object'||Array.isArray(body))fail(400,'That request could not be read.')}
    return await route({req,ctx,url,body,path,q:(t,v)=>ctx.db().query(t,v),key:`${req.method} ${path[0]}`});
  }catch(e){
    if(e instanceof Fail)return json({error:e.message},e.status);
    console.error('account request failed:',e?.code||'',e?.message);
    return json({error:'The server could not do that just now. Try again in a minute.'},503);
  }
}
async function tx(ctx,f){const c=await ctx.db().connect();try{await c.query('BEGIN');const r=await f((t,v)=>c.query(t,v));await c.query('COMMIT');return r}catch(e){await c.query('ROLLBACK').catch(()=>{});throw e}finally{c.release()}}
const newSession=async(q,id)=>{const token=randomBytes(32).toString('base64url');await q('INSERT INTO sessions(token_hash,user_id) VALUES($1,$2)',[hash(token),id]);return token};
const isAdmin=(ctx,u)=>ctx.admins.toLowerCase().split(/[\s,;]+/).includes(u.email.toLowerCase());
const mine=(ctx,u)=>({name:u.name,email:u.email,country:u.country?.trim()||null,public:u.public,mail:u.mail_ok,goal:u.goal,goalAt:+u.goal_at,suggest:u.country?null:ctx.country||null,admin:isAdmin(ctx,u)});

async function route(r){
  const {req,ctx,url,body,path,q,key}=r;
  /* Sign-in: Netlify Identity has checked the person (cookie), we hand this device its own token. */
  if(key=='POST session'){
    const who=await ctx.identity.getUser();if(!who?.id||!who.email)fail(401,'Sign in first.');
    const {rows:[u]}=await q('INSERT INTO users(id,email) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET email=excluded.email,seen_at=now() RETURNING *',[who.id,who.email]);
    return json({token:await newSession(q,u.id),me:mine(ctx,u)});
  }
  if(key=='POST link'&&path[1]=='start'){
    await q("DELETE FROM links WHERE created_at<now()-interval '15 minutes'");
    const id=code(8),secret=randomBytes(32).toString('base64url');await q('INSERT INTO links(id,secret_hash) VALUES($1,$2)',[id,hash(secret)]);return json({id,secret});
  }
  if(key=='POST link'&&path[1]=='poll'){
    return tx(ctx,async q=>{
      const {rows:[l]}=await q("SELECT * FROM links WHERE secret_hash=$1 AND created_at>now()-interval '15 minutes' FOR UPDATE",[hash(String(body.secret))]);
      if(!l)fail(410,'That sign-in expired. Start again.');if(!l.user_id)return json({waiting:true});
      await q('DELETE FROM links WHERE id=$1',[l.id]);const {rows:[u]}=await q('SELECT * FROM users WHERE id=$1',[l.user_id]);
      return json({token:await newSession(q,u.id),me:mine(ctx,u)});
    });
  }
  const token=req.headers.get('authorization')?.match(/^Bearer (\S{20,100})$/)?.[1];if(!token)fail(401,'Sign in first.');
  const {rows:[u]}=await q('SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1',[hash(token)]);if(!u)fail(401,'Sign in first.');

  if(key=='DELETE session'){await q('DELETE FROM sessions WHERE token_hash=$1',[hash(token)]);return json({ok:true})}
  if(key=='POST link'&&path[1]=='approve'){
    const {rowCount}=await q("UPDATE links SET user_id=$1 WHERE id=$2 AND user_id IS NULL AND created_at>now()-interval '15 minutes'",[u.id,String(body.id)]);
    if(!rowCount)fail(410,'That sign-in expired. Start again in the app.');return json({ok:true});
  }
  if(key=='GET me')return json({me:mine(ctx,u)});
  if(key=='PATCH me'){
    const name=cleanName(body.name);if(!name)fail(400,'Choose a name of 2 to 24 characters, without links or email addresses.');
    const country=/^[A-Z]{2}$/.test(body.country)?body.country:null,mail=body.mail===true;
    const {rows:[n]}=await q('UPDATE users SET name=$2,country=$3,public=$4,mail_ok=$5,mail_ok_at=CASE WHEN $5 AND NOT mail_ok THEN now() WHEN $5 THEN mail_ok_at END WHERE id=$1 RETURNING *',[u.id,name,country,body.public===true,mail]);
    return json({me:mine(ctx,n)});
  }
  if(key=='DELETE me'){
    const {rows:rooms}=await q('SELECT g.id,g.owner=$1 AS own FROM groups g JOIN members m ON m.group_id=g.id WHERE m.user_id=$1',[u.id]);
    for(const g of rooms)await(g.own?closeRoom(ctx.chat(),g.id):forgetUser(ctx.chat(),g.id,u.id));
    // Then Identity: if that fails the account is still whole and the person can try again.
    try{await ctx.identity.deleteUser(u.id)}catch(e){if(e?.status!=404)throw e}
    await q('DELETE FROM users WHERE id=$1',[u.id]);return json({ok:true});
  }
  if(key=='POST sync')return json(await sync(ctx,u,body));
  if(key=='GET board')return json(await board(r,u));
  if(path[0]=='groups')return json(await groups(r,u));
  if(key=='GET emails'){
    if(!isAdmin(ctx,u))fail(403,'Only the owner of the app can do that.');
    const {rows}=await q('SELECT email,name,country,mail_ok,mail_ok_at,created_at,seen_at FROM users ORDER BY created_at');
    const cell=v=>{let s=v==null?'':v instanceof Date?v.toISOString():String(v);if(/^[=+\-@\t\r]/.test(s))s="'"+s;return `"${s.replace(/"/g,'""')}"`};
    const csv='\ufeff'+['email,name,country,agreed_to_email,agreed_on,joined,last_signed_in',...rows.map(x=>[x.email,x.name,x.country,x.mail_ok?'yes':'no',x.mail_ok_at,x.created_at,x.seen_at].map(cell).join())].join('\r\n');
    return json({csv,count:rows.length,agreed:rows.filter(x=>x.mail_ok).length});
  }
  if(key=='POST hide'){if(!isAdmin(ctx,u))fail(403,'Only the owner of the app can do that.');if(!UUID.test(body.id))fail(400,'No such person.');await q('UPDATE users SET hidden=true WHERE id=$1',[body.id]);return json({ok:true})}
  fail(404,'Not found.');
}

async function sync(ctx,u,b){
  const device=/^[\w-]{8,40}$/.test(b.device)?b.device:fail(400,'This device has no id.');
  const days=(Array.isArray(b.days)?b.days:[]).filter(d=>realDay(d?.day,BACK)).slice(0,BACK+3);
  return tx(ctx,async q=>{
    await q('SELECT 1 FROM users WHERE id=$1 FOR UPDATE',[u.id]); // one sync at a time for each person
    let goal=u.goal,goalAt=+u.goal_at;
    if(GOALS.includes(b.goal)&&int(b.goalAt,Date.now()+6e4)>goalAt){goal=b.goal;goalAt=int(b.goalAt,Date.now()+6e4);await q('UPDATE users SET goal=$2,goal_at=$3 WHERE id=$1',[u.id,goal,goalAt])}
    for(const d of days){
      const seconds=int(d.seconds,MAX_SECONDS),correct=int(d.correct,seconds/3),cards=int(d.cards,seconds);
      await q('INSERT INTO practice VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(user_id,day,device) DO UPDATE SET seconds=greatest(practice.seconds,excluded.seconds),cards=greatest(practice.cards,excluded.cards),correct=greatest(practice.correct,excluded.correct)',[u.id,d.day,device,seconds,cards,correct]);
      const {rows:[t]}=await q('SELECT least(sum(seconds),$3)::int seconds,sum(cards)::int cards,sum(correct)::int correct FROM practice WHERE user_id=$1 AND day=$2',[u.id,d.day,MAX_SECONDS]);
      const met=t.seconds>=60*(GOALS.includes(d.goal)?d.goal:goal);
      // A goal once met stays met, so changing it later never takes a day away.
      const {rows:[o]}=await q('SELECT met FROM days WHERE user_id=$1 AND day=$2',[u.id,d.day]),m=met||!!o?.met;
      await q('INSERT INTO days VALUES($1,$2,$3,$4,$5) ON CONFLICT(user_id,day) DO UPDATE SET seconds=excluded.seconds,points=excluded.points,met=excluded.met',[u.id,d.day,t.seconds,points({...t,met:m}),m]);
    }
    const {rows:met}=await q('SELECT day::text FROM days WHERE user_id=$1 AND met ORDER BY day',[u.id]),s=streak(met.map(x=>x.day));
    if(days.length)await q('UPDATE users SET streak=$2,best=$3,streak_until=$4 WHERE id=$1',[u.id,s.n,s.best,s.until]);
    /* cards */
    const batches=Object.entries(b.cards&&typeof b.cards=='object'?b.cards:{}).filter(([k])=>/^\d{1,3}$/.test(k)&&+k>=1&&+k<=302).slice(0,60);
    for(const [k,cards] of batches){
      const ok=Object.entries(cards||{}).filter(([id,c])=>id.startsWith(k+'|')&&id.length<80&&Array.isArray(c)&&Number.isInteger(c[0])&&c[0]>=0&&c[0]<=5&&DATE.test(c[1])).slice(0,1500);if(!ok.length)continue;
      const {rows:[old]}=await q('SELECT cards FROM progress WHERE user_id=$1 AND batch=$2',[u.id,+k]),all={...old?.cards};
      for(const [id,c] of ok)all[id]=later(all[id],c[2]?[c[0],c[1],int(c[2],Date.now()/6e4+1)]:[c[0],c[1]]);
      await q("INSERT INTO progress VALUES($1,$2,$3,nextval('progress_rev')) ON CONFLICT(user_id,batch) DO UPDATE SET cards=excluded.cards,rev=excluded.rev",[u.id,+k,JSON.stringify(all)]);
    }
    const {rows:pr}=await q('SELECT batch,cards,rev FROM progress WHERE user_id=$1 AND rev>$2 ORDER BY rev LIMIT 61',[u.id,int(b.since,Number.MAX_SAFE_INTEGER)]),more=pr.length>60;if(more)pr.pop();
    /* The last year of days lets a new phone show the same streak and calendar. */
    const {rows:hist}=await q("SELECT d.day::text,d.seconds,d.points,d.met,coalesce((SELECT sum(seconds) FROM practice p WHERE p.user_id=d.user_id AND p.day=d.day AND p.device<>$2),0)::int other,coalesce((SELECT sum(cards) FROM practice p WHERE p.user_id=d.user_id AND p.day=d.day AND p.device<>$2),0)::int \"otherCards\",coalesce((SELECT sum(correct) FROM practice p WHERE p.user_id=d.user_id AND p.day=d.day AND p.device<>$2),0)::int \"otherCorrect\" FROM days d WHERE d.user_id=$1 AND d.day>current_date-$3::int ORDER BY d.day",[u.id,device,b.full?400:BACK+3]);
    return{goal,goalAt,streak:s,days:hist,cards:pr.map(x=>x.cards),rev:pr.length?+pr.at(-1).rev:int(b.since,Number.MAX_SAFE_INTEGER),more};
  });
}

const TOP=50;
async function board({url,q,ctx},u){
  const g=k=>url.searchParams.get(k),scope=g('scope'),by=g('by')=='streak'?'streak':'points',all=g('period')=='all',day=realDay(g('day'),1)?g('day'):new Date().toISOString().slice(0,10);
  const v=[u.id],arg=x=>{v.push(x);return '$'+v.length};let from='users u',where='u.name IS NOT NULL',group=null;
  if(scope=='group'){
    if(!UUID.test(g('group')||''))fail(404,'That group was not found.');
    const {rows:[x]}=await q('SELECT g.*,(SELECT count(*)::int FROM members WHERE group_id=g.id) size FROM groups g JOIN members m ON m.group_id=g.id AND m.user_id=$1 WHERE g.id=$2',[u.id,g('group')]);
    if(!x)fail(404,'You are not in that group.');group={id:x.id,name:x.name,code:x.code,size:x.size,owner:x.owner==u.id};
    from+=` JOIN members m ON m.user_id=u.id AND m.group_id=${arg(x.id)}`;
  }else{
    where+=' AND u.public AND NOT u.hidden';
    if(scope=='country'){if(!u.country)return{rows:[],me:null,total:0,country:null};where+=` AND u.country=${arg(u.country)}`}
  }
  // Someone west of the date line can still be on yesterday, so a streak is shown until it has ended everywhere.
  const alive="u.streak_until>=(now() AT TIME ZONE 'UTC'-interval '12 hours')::date";
  const value=by=='streak'?`CASE WHEN ${alive} THEN u.streak ELSE 0 END`:`coalesce((SELECT sum(d.points) FROM days d WHERE d.user_id=u.id${all?'':" AND d.day>=date_trunc('week',now() AT TIME ZONE 'UTC')::date"}),0)::int`;
  const inner=`SELECT u.id,u.name,u.country,u.best,${value} AS value${group?`,EXISTS(SELECT 1 FROM days d WHERE d.user_id=u.id AND d.met AND d.day=${arg(day)}::date) AS today`:''} FROM ${from} WHERE ${where}`;
  const {rows}=await q(`WITH s AS (${inner}),r AS (SELECT *,rank() OVER (ORDER BY value DESC)::int AS rank,row_number() OVER (ORDER BY value DESC,name,id)::int AS pos,count(*) OVER()::int AS total FROM s ${group?'':'WHERE value>0'}),i AS (SELECT pos FROM r WHERE id=$1) SELECT * FROM r WHERE pos<=${group?200:TOP} OR abs(pos-(SELECT pos FROM i))<=2 ORDER BY pos`,v);
  const adm=isAdmin(ctx,u),out=rows.map(x=>({rank:x.rank,pos:x.pos,name:x.name,country:x.country?.trim()||null,value:x.value,best:by=='streak'?x.best:undefined,today:x.today,me:x.id==u.id||undefined,id:(group?.owner||adm)&&x.id!=u.id?x.id:undefined}));
  return{rows:out,me:out.find(x=>x.me)||null,total:rows[0]?.total||0,group,country:scope=='country'?u.country:undefined,listed:u.public&&!u.hidden&&!!u.name};
}

async function groups({req,path,body,q,ctx},u){
  const [,id,act]=path,m=req.method;
  const list=async()=>({groups:(await q('SELECT g.id,g.name,g.code,g.owner=$1 AS owner,(SELECT count(*)::int FROM members x WHERE x.group_id=g.id) size FROM groups g JOIN members m ON m.group_id=g.id WHERE m.user_id=$1 ORDER BY m.joined_at',[u.id])).rows});
  if(m=='GET'&&!id)return list();
  if(!u.name)fail(400,'Choose your name first, so your friends know who you are.');
  const room=async q=>{const {rows:[x]}=await q('SELECT count(*)::int n FROM members WHERE user_id=$1',[u.id]);if(x.n>=20)fail(400,'You can be in 20 groups at most.')};
  if(m=='POST'&&!id){
    const name=cleanName(body.name,40);if(!name)fail(400,'Give the group a name of 2 to 40 characters.');await room(q);
    const g=await tx(ctx,async q=>{const {rows:[g]}=await q('INSERT INTO groups(name,owner,code) VALUES($1,$2,$3) RETURNING id',[name,u.id,code(8)]);await q('INSERT INTO members(group_id,user_id) VALUES($1,$2)',[g.id,u.id]);return g});
    return{...await list(),id:g.id};
  }
  if(m=='POST'&&id=='join'){
    const g=await tx(ctx,async q=>{
      const {rows:[g]}=await q('SELECT id FROM groups WHERE code=$1 FOR UPDATE',[String(body.code||'').toUpperCase().replace(/[^A-Z0-9]/g,'')]);if(!g)fail(404,'No group has that code. Ask your friend for a new link.');
      const {rows:[x]}=await q('SELECT count(*)::int n,coalesce(bool_or(user_id=$2),false) inside FROM members WHERE group_id=$1',[g.id,u.id]);
      if(!x.inside){if(x.n>=200)fail(400,'That group is full.');await room(q);await q('INSERT INTO members(group_id,user_id) VALUES($1,$2)',[g.id,u.id])}return g});
    return{...await list(),id:g.id};
  }
  if(!UUID.test(id||''))fail(404,'That group was not found.');
  const {rows:[g]}=await q('SELECT g.* FROM groups g JOIN members m ON m.group_id=g.id AND m.user_id=$2 WHERE g.id=$1',[id,u.id]);if(!g)fail(404,'You are not in that group.');
  const own=()=>g.owner==u.id||fail(403,'Only the person who made the group can do that.');
  if(m=='POST'&&act=='leave'){if(g.owner==u.id)fail(400,'You made this group. Delete it instead.');await q('DELETE FROM members WHERE group_id=$1 AND user_id=$2',[id,u.id]);await shutOut(ctx.chat(),id);return list()}
  if(m=='POST'&&act=='remove'){own();if(!UUID.test(body.id)||body.id==u.id)fail(400,'No such person.');await q('DELETE FROM members WHERE group_id=$1 AND user_id=$2',[id,body.id]);await q('UPDATE groups SET code=$2 WHERE id=$1',[id,code(8)]);await shutOut(ctx.chat(),id);return list()}
  if(m=='POST'&&act=='chat')return{ticket:await ticket(ctx.chat(),{group:id,user:u.id,name:u.name,owner:g.owner==u.id})};
  if(m=='POST'&&act=='code'){own();await q('UPDATE groups SET code=$2 WHERE id=$1',[id,code(8)]);return list()}
  if(m=='DELETE'){own();await closeRoom(ctx.chat(),id);await q('DELETE FROM groups WHERE id=$1',[id]);return list()}
  fail(404,'Not found.');
}
