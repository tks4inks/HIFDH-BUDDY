// Accounts, leaderboards, streaks and progress sync. The work is in netlify/lib/api.mjs.
import {getDatabase} from '@netlify/database';
import {getUser,admin} from '@netlify/identity';
import {getStore} from '@netlify/blobs';
import {handle} from '../lib/api.mjs';
import {blobStore} from '../lib/chat.mjs';

let pool;
/* DATABASE_URL lets the app use any other Postgres. Without it, Netlify Database is used. */
const db=()=>{
  if(!pool){pool=getDatabase(process.env.DATABASE_URL?{connectionString:process.env.DATABASE_URL}:{}).pool;pool.on('error',e=>console.error('database connection:',e.message))}
  return pool;
};
export default (req,context)=>handle(req,{db,chat:()=>blobStore(getStore('group-chat')),identity:{getUser,deleteUser:id=>admin.deleteUser(id)},admins:process.env.ADMIN_EMAILS||'',country:context.geo?.country?.code});
export const config={path:['/api/session','/api/me','/api/sync','/api/board','/api/groups','/api/groups/*','/api/link/*','/api/emails','/api/hide'],rateLimit:{windowLimit:120,windowSize:60,aggregateBy:['ip','domain']}};
