// Runs the account API against a real, empty Postgres: TEST_DATABASE_URL=postgres://... npm test
import test,{before,after} from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import pg from 'pg';import {handle,cleanName} from '../netlify/lib/api.mjs';import {handleChat,cleanText} from '../netlify/lib/chat.mjs';import {addDays} from '../site/rules.js';
const url=process.env.TEST_DATABASE_URL,skip=!url&&'TEST_DATABASE_URL is not set';
let pool,who=null,gone=[];const today=new Date().toISOString().slice(0,10),DEV='device-aaaa';
before(async()=>{if(!url)return;pool=new pg.Pool({connectionString:url});await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public');await pool.query(await readFile(new URL('../netlify/database/migrations/0001_accounts.sql',import.meta.url),'utf8'))});
after(()=>pool?.end());
/* An in-memory stand-in for Netlify Blobs, with the same first-writer-wins rule. */
const mem=new Map();let etag=0;const chat={get:async k=>{const r=mem.get(k);return r?structuredClone(r):null},put:async(k,v,e)=>{const r=mem.get(k);if(e?r?.etag!=e:r)return false;mem.set(k,{data:structuredClone(v),etag:String(++etag)});return true}};
const ctx=()=>({db:()=>pool,chat:()=>chat,identity:{getUser:async()=>who,deleteUser:async id=>{gone.push(id)}},admins:'Owner@x.test',country:'GB'});
async function call(method,path,body,token){const r=await handle(new Request('https://app.test/api/'+path,{method,headers:token?{authorization:'Bearer '+token}:{},body:body&&JSON.stringify(body)}),ctx());return{status:r.status,...await r.json()}}
let n=0;async function person(name,country,pub=true,email){who={id:`00000000-0000-4000-8000-${String(++n).padStart(12,'0')}`,email:email||`${name}@x.test`};const s=await call('POST','session');who=null;if(name)await call('PATCH','me',{name,country,public:pub},s.token);return s.token}
const day=(d,seconds,o={})=>({day:d,goal:20,seconds,cards:0,correct:0,...o}),push=(t,days,o={})=>call('POST','sync',{device:DEV,days,...o},t);

test('nobody gets in without signing in',{skip},async()=>{who=null;assert.equal((await call('POST','session')).status,401);assert.equal((await call('GET','me')).status,401);assert.equal((await call('GET','me',null,'x'.repeat(43))).status,401)});
test('names are cleaned',()=>{assert.equal(cleanName('  Umm   Salma '),'Umm Salma');assert.equal(cleanName('a\u202eb'),'ab');assert.equal(cleanName('عبد الله'),'عبد الله');for(const x of ['a','x@y.com','http://a','12',null,'n'.repeat(25)])assert.equal(cleanName(x),null)});
test('practice becomes points and a streak, devices add up, resending changes nothing',{skip},async()=>{
  const t=await person('Amina','GB');
  let r=await push(t,[day(addDays(today,-2),1300),day(addDays(today,-1),1200),day(today,700,{cards:10,correct:5})]);
  assert.equal(r.streak.n,2);assert.equal(r.days.at(-1).points,110+25);assert.equal(r.days.at(-1).met,false);
  r=await call('POST','sync',{device:'device-bbbb',days:[day(today,600)]},t);assert.equal(r.days.at(-1).seconds,1300);assert.equal(r.days.at(-1).other,700);assert.equal(r.days.at(-1).met,true);assert.equal(r.streak.n,3);
  const again=await call('POST','sync',{device:'device-bbbb',days:[day(today,600)]},t);assert.deepEqual(again.days,r.days);
});
test('impossible reports are trimmed or ignored',{skip},async()=>{
  const t=await person('Faker','GB',false);const r=await push(t,[day(addDays(today,3),9e9),day(addDays(today,-60),9e9),day('2026-02-31',99),day(today,9e9,{cards:9e9,correct:9e9})],{goal:1,goalAt:Date.now()});
  assert.equal(r.days.length,1);assert.equal(r.days[0].seconds,14400);assert.equal(r.days[0].points,550);assert.equal(r.goal,20);
});
test('boards: global, country, hidden people, streaks',{skip},async()=>{
  const b=await person('Bilal','NG'),c=await person('Celine','GB');await push(b,[day(today,1800)]);await push(c,[day(today,60)]);
  const g=await call('GET',`board?scope=global&by=points&period=all&day=${today}`,null,b);assert.ok(!g.rows.some(r=>r.name=='Faker'));assert.equal(g.rows[0].name,'Amina');assert.equal(g.me.name,'Bilal');assert.equal(g.me.rank,2);assert.ok(g.rows.every(r=>!r.id));
  const gb=await call('GET','board?scope=country&period=all',null,c);assert.deepEqual(gb.rows.map(r=>r.name),['Amina','Celine']);
  const s=await call('GET','board?scope=global&by=streak',null,c);assert.equal(s.rows[0].name,'Amina');assert.equal(s.rows[0].value,3);assert.equal(s.me,null);
  await pool.query("UPDATE users SET streak_until='2026-01-01' WHERE name='Amina'");assert.equal((await call('GET','board?scope=global&by=streak',null,c)).rows[0].name,'Bilal');
});
test('groups are private and run by their maker',{skip},async()=>{
  const a=await person('Aisha','GB',false),b=await person('Bashir','NG'),x=await person('Outsider','NG');
  const g=(await call('POST','groups',{name:'Family'},a)),code=g.groups[0].code;assert.match(code,/^[A-Z2-9]{8}$/);
  assert.equal((await call('GET',`board?scope=group&group=${g.id}`,null,x)).status,404);assert.equal((await call('POST','groups/join',{code:'WRONGONE'},x)).status,404);
  await call('POST','groups/join',{code:code.slice(0,4).toLowerCase()+'-'+code.slice(4)},b);await push(b,[day(today,1200)]);
  const r=await call('GET',`board?scope=group&group=${g.id}&day=${today}`,null,a);assert.deepEqual(r.rows.map(y=>[y.name,y.today]),[['Bashir',true],['Aisha',false]]);
  assert.equal((await call('POST',`groups/${g.id}/remove`,{id:'00000000-0000-4000-8000-000000000001'},b)).status,403);assert.equal((await call('DELETE',`groups/${g.id}`,null,b)).status,403);assert.equal((await call('DELETE',`groups/${g.id}`,null,x)).status,404);
  const k=await call('POST',`groups/${g.id}/remove`,{id:r.rows[0].id},a);assert.equal(k.groups[0].size,1);assert.notEqual(k.groups[0].code,code);assert.equal((await call('GET',`board?scope=group&group=${g.id}`,null,b)).status,404);
  assert.equal((await call('DELETE',`groups/${g.id}`,null,a)).groups.length,0);
});
test('card progress follows the person, the later grading wins',{skip},async()=>{
  const t=await person('Dawud','GB');let r=await push(t,[],{cards:{1:{'1|a':[2,'2026-12-25',1000],'2|wrong':[1,'2026-12-25',1]}},since:0});assert.deepEqual(r.cards,[{'1|a':[2,'2026-12-25',1000]}]);
  r=await push(t,[],{cards:{1:{'1|a':[0,'2026-12-22',900],'1|b':[1,'2026-12-23',950]}},since:r.rev});assert.deepEqual(r.cards[0]['1|a'],[2,'2026-12-25',1000]);assert.ok(r.cards[0]['1|b']);
  assert.equal((await push(t,[],{since:r.rev})).cards.length,0);
});
test('a phone app signs in once, only after approval',{skip},async()=>{
  const t=await person('Esa','GB'),l=await call('POST','link/start',{});assert.equal((await call('POST','link/poll',{secret:l.secret})).waiting,true);assert.equal((await call('POST','link/poll',{secret:l.id})).status,410);
  assert.equal((await call('POST','link/approve',{id:l.id})).status,401);await call('POST','link/approve',{id:l.id},t);const r=await call('POST','link/poll',{secret:l.secret});assert.equal(r.me.name,'Esa');assert.equal((await call('GET','me',null,r.token)).me.name,'Esa');assert.equal((await call('POST','link/poll',{secret:l.secret})).status,410);
});
test('only the owner gets the email list, and formulas in it are harmless',{skip},async()=>{
  const o=await person('Owner','GB',true,'owner@x.test'),t=await person('Fatima','GB',true,'=cmd@x.test');assert.equal((await call('GET','emails',null,t)).status,403);
  const r=await call('GET','emails',null,o);assert.match(r.csv,/"'=cmd@x\.test"/);assert.equal(r.agreed,0);await call('PATCH','me',{name:'Fatima',mail:true},t);assert.equal((await call('GET','emails',null,o)).agreed,1);
});
test('leaving: sign out ends one device, deleting removes everything',{skip},async()=>{
  const t=await person('Gone','GB');await push(t,[day(today,1200)]);await call('POST','groups',{name:'Mine'},t);assert.equal((await call('DELETE','me',null,t)).ok,true);assert.equal(gone.length,1);assert.equal((await call('GET','me',null,t)).status,401);
  const {rows:[r]}=await pool.query("SELECT (SELECT count(*) FROM groups WHERE name='Mine')::int g,(SELECT count(*) FROM days d LEFT JOIN users u ON u.id=d.user_id WHERE u.id IS NULL)::int d");assert.deepEqual(r,{g:0,d:0});
});

test('group chat: members only, removal ends access, own messages only',{skip},async()=>{
  const say=async(method,t,body,q='')=>{const r=await handleChat(new Request('https://app.test/api/chat'+q,{method,headers:t?{authorization:'Ticket '+t}:{},body:body&&JSON.stringify(body)}),chat);return{status:r.status,...await r.json()}};
  const a=await person('Hafsa','GB'),b=await person('Idris','GB'),x=await person('Stranger','GB'),g=await call('POST','groups',{name:'Chatters'},a);await call('POST','groups/join',{code:g.groups[0].code},b);
  const door=async t=>(await call('POST',`groups/${g.id}/chat`,{},t));assert.equal((await door(x)).status,404);const ta=(await door(a)).ticket,tb=(await door(b)).ticket;
  assert.equal((await say('GET')).status,401);assert.equal((await say('GET',ta.slice(0,-2)+'xx')).status,401);const [p,s]=ta.split('.'),forged=Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(p,'base64url')),g:'other'})).toString('base64url');assert.equal((await say('GET',forged+'.'+s)).status,401);
  await Promise.all([say('POST',ta,{text:'  Salam <b>\u202e '}),say('POST',tb,{text:'wa alaykum'}),say('POST',ta,{text:'page 3'})]);const r=await say('GET',ta);assert.equal(r.m.length,3);assert.ok(r.m.some(m=>m.x=='Salam <b>'&&m.me));assert.ok(!JSON.stringify(r).includes('00000000-0000'));
  assert.equal((await say('GET',ta,null,'?v='+r.v)).m,undefined);assert.equal((await say('POST',ta,{text:' '})).status,400);
  const hers=r.m.find(m=>m.me).id,his=r.m.find(m=>!m.me).id;assert.equal((await say('DELETE',tb,{id:hers})).status,403);assert.equal((await say('DELETE',ta,{id:his})).m.length,2);
  const uid=(await call('GET',`board?scope=group&group=${g.id}`,null,a)).rows.find(y=>y.name=='Idris').id;await call('POST',`groups/${g.id}/remove`,{id:uid},a);assert.equal((await say('GET',tb)).status,401);assert.equal((await door(b)).status,404);
  assert.equal((await say('GET',ta)).status,401);const t2=(await door(a)).ticket;assert.equal((await say('GET',t2)).m.length,2);
  let last;for(let i=0;i<11;i++)last=await say('POST',t2,{text:'x'+i});assert.equal(last.status,429);await call('DELETE',`groups/${g.id}`,null,a);assert.equal((await say('GET',t2)).status,401);
});
test('chat text is trimmed to 500 characters',()=>assert.equal([...cleanText('ا'.repeat(900))].length,500));
