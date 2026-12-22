// Chat and live game of the friends groups. The work is in netlify/lib/chat.mjs and game.mjs.
// The limit is per network address, so a family playing at home shares it.
import {getStore} from '@netlify/blobs';
import {blobStore,handleChat} from '../lib/chat.mjs';
export default req=>handleChat(req,blobStore(getStore('group-chat')));
export const config={path:'/api/chat',rateLimit:{windowLimit:300,windowSize:60,aggregateBy:['ip','domain']}};
