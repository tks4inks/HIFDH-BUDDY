/* Runs only inside the Android and iPhone apps (see mobile/). In a browser it does nothing.
   It links the pages to the phone: practice time in, alarm and lock settings out, and speech to text. */
(()=>{
  const ios=window.webkit?.messageHandlers?.safha,android=window.safhaBridge;
  if(!ios&&!android)return;

  /* Address of the deployed website, for accounts and leaderboards. Empty keeps them hidden in the apps. */
  const API='https://quiet-palmier-0ae49f.netlify.app';

  /* ---------- messages ---------- */
  const waiting=new Map(),on={};let n=0;
  const call=(name,args={})=>new Promise(done=>{const id=++n;waiting.set(id,done);const m={id,call:name,args};ios?ios.postMessage(m):android.postMessage(JSON.stringify(m))});
  const got=t=>{const m=typeof t=='string'?JSON.parse(t):t;if(m.event)on[m.event]?.(m.value);else{waiting.get(m.id)?.(m.value);waiting.delete(m.id)}};
  if(ios)window.safhaNative=got;else android.onmessage=e=>got(e.data);

  window.safhaConfig={...window.safhaConfig,api:API,openUrl:url=>call('openUrl',{url:String(url)})};
  /* The pages are already on the phone, so the offline cache is not needed. */
  if(navigator.serviceWorker)navigator.serviceWorker.register=()=>Promise.reject(Error('not needed in the app'));

  /* ---------- practice time ---------- */
  const tell=p=>p&&call('practice',{date:p.date,seconds:Math.floor(p.seconds),goalSeconds:Math.round(p.goalSeconds),met:!!p.met});
  addEventListener('safha:practice',e=>tell(e.detail));
  addEventListener('load',()=>tell(window.safhaPractice));

  /* ---------- speech to text ---------- */
  let ear=null;
  class Recognition{
    lang='en-US';
    start(){if(ear)throw Error('already listening');ear=this;call('listen',{lang:this.lang})}
    stop(){call('unlisten')}
    abort(){if(ear==this)ear=null;call('unlisten')}
  }
  on.speech=({type,text})=>{
    const r=ear;if(!r)return;
    if(type=='result')return r.onresult?.({results:[[{transcript:text}]]});
    ear=null;if(type=='error')r.onerror?.({error:text});r.onend?.();
  };
  window.SpeechRecognition=window.webkitSpeechRecognition=Recognition;

  /* ---------- alarm and lock settings ---------- */
  const esc=s=>String(s).replace(/[&<>"']/g,c=>`&#${c.charCodeAt(0)};`);
  const hhmm=m=>`${String(m/60|0).padStart(2,'0')}:${String(m%60).padStart(2,'0')}`;
  const clock=m=>new Date(2000,0,1,m/60|0,m%60).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});
  const mins=()=>Math.round((window.safhaPractice?.goalSeconds||1200)/60);
  let S=null,apps=null,draft=null,box;
  const want=()=>S.next||S.plan;
  const line=()=>!S?'':S.locked?`Your phone is locked until you finish ${mins()} minutes today.`:S.plan.enabled?`Rings and locks at ${clock(S.plan.minute)} until you finish ${mins()} minutes.`:'Set a time. The alarm rings, then your phone stays locked until your practice is done.';
  const waits=()=>{
    if(S.next)return S.next.enabled?'Your new settings start tomorrow. Today keeps the old ones.':'The lock turns off tomorrow. Today it still applies.';
    const d=new Date(),t=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
    return S.plan.enabled&&S.startsOn>t?'The first lock is tomorrow.':'';
  };

  const css=document.createElement('style');
  css.textContent=`#lock{width:min(680px,94vw);max-height:92dvh}#lock .set{display:grid;gap:.8rem}#lock .set+.set{border-top:1px solid var(--line);padding-top:1.1rem}
  #lock .line{display:flex;gap:1rem;justify-content:space-between;align-items:center}#lock .line>div{min-width:0}#lock .line button{flex:none}#lock .okay{color:var(--ok);font-weight:700}
  #lock .tick{display:flex;gap:.8rem;align-items:center;min-height:44px}#lock input[type=checkbox]{width:1.4rem;height:1.4rem;flex:none;accent-color:var(--blue)}
  #lock .apps{max-height:16rem;overflow:auto;border:1px solid var(--line);border-radius:8px;padding:.2rem .9rem}#lock .state{background:var(--wash);border-radius:8px;padding:.8rem 1rem}`;
  document.head.append(css);

  function draw(){
    const p=draft,need=S.grants.filter(g=>!g.ok),later=waits(),and=S.platform=='android';
    box.innerHTML=`<div class="dh"><h2>Daily alarm and lock</h2><button class="x" data-shut>Close</button></div><div class="ab">
    <div class="state" role="status"><p><b>${esc(line())}</b></p>${later?`<p>${later}</p>`:''}${S.plan.enabled&&need.length?`<p>The lock cannot work until you allow ${need.map(g=>esc(g.name.toLowerCase())).join(', ')} below.</p>`:''}</div>
    <div class="set"><h3>1. Allow these on your phone</h3>${S.grants.map(g=>`<div class="line"><div><b>${esc(g.name)}</b><p class="note">${esc(g.why)}</p></div>${g.ok?'<span class="okay">Allowed</span>':`<button data-grant="${g.id}">Allow</button>`}</div>`).join('')}
    ${and&&need.length?`<div class="line"><p class="note">If Android says a setting is restricted, open App info, tap the three dots and choose Allow restricted settings.</p><button data-grant="info">App info</button></div>`:''}</div>
    <div class="set"><h3>2. Choose your time</h3><label>Alarm <input type="time" id="lt" value="${hhmm(p.minute)}"></label><p class="note">Your daily goal is ${mins()} minutes. Only time spent revising counts.</p></div>
    <div class="set"><h3>3. Choose what stays open</h3><p>Calls${and?', messages and the clock':''} always stay open. Add any app you may need in an emergency, such as a health or maps app.</p>
    ${and?`<div class="apps">${apps?apps.map(a=>`<label class="tick"><input type="checkbox" data-app="${esc(a.id)}" ${p.allowed.includes(a.id)?'checked':''}>${esc(a.name)}</label>`).join(''):'<p class="note">Looking for your apps…</p>'}</div>
    <label class="tick"><input type="checkbox" id="ls" ${p.blockSettings?'checked':''}>Also block phone Settings during the lock, so it can't be switched off there</label>`
    :`<div class="line"><p>${S.allowedCount?`${S.allowedCount} chosen`:'None chosen yet. Pick Messages, FaceTime and Safha Recall first.'}</p><button data-pick>Choose apps</button></div>`}</div>
    <div class="set"><p>${and?'':'On iPhone you can still switch this lock off in Settings, under Screen Time. Apple does not let an app prevent that. '}Making the lock easier, or turning it off, takes effect the next day. A lock always ends at midnight.</p>
    <div class="row"><button class="pri" data-on>${want().enabled?'Save changes':'Turn on the daily lock'}</button>${want().enabled?'<button data-off>Turn off</button>':''}${S.full&&!S.locked&&!S.plan.enabled?'<button data-leave>Leave full lock mode</button>':''}</div></div></div>`;
  }
  const redraw=()=>{if(!box?.open)return;const y=box.scrollTop,l=box.querySelector('.apps')?.scrollTop;draw();box.scrollTop=y;if(l)box.querySelector('.apps').scrollTop=l};
  const read=()=>{
    const [h,m]=(box.querySelector('#lt').value||'06:00').split(':').map(Number);
    draft={...draft,minute:h*60+m,blockSettings:box.querySelector('#ls')?.checked??true};
    if(apps)draft.allowed=[...box.querySelectorAll('[data-app]:checked')].map(x=>x.dataset.app);
    return draft;
  };
  async function open(){
    S=await call('state');draft={...want()};
    if(!box){
      box=document.createElement('dialog');box.id='lock';box.setAttribute('aria-label','Daily alarm and lock');document.body.append(box);
      box.addEventListener('change',read);
      box.addEventListener('click',async e=>{
        const b=e.target.closest('button');if(!b)return;const d=b.dataset;
        if('shut'in d)return box.close();
        read();
        if(d.grant)call('grant',{id:d.grant});
        else if('pick'in d)call('pick');
        else if('on'in d||'off'in d){S=await call('setPlan',{...draft,enabled:'on'in d});draft={...want()};redraw();card();box.scrollTop=0}
        else if('leave'in d){S=await call('leaveOwner');redraw()}
      });
    }
    box.showModal();draw();
    if(S.platform=='android'){apps=await call('apps');redraw()}
  }
  on.state=s=>{S=s;redraw();card()};

  /* The Today page has a calendar reminder. In the apps its place is taken by the alarm and lock. */
  function card(){
    const r=document.querySelector('.remind');if(!r||!S)return;
    const h=`<div><h2>Daily alarm and lock</h2><p>${esc(line())}</p></div><button data-lock>${S.plan.enabled?'Change':'Set it up'}</button>`;
    if(r.dataset.is!=h){r.dataset.is=h;r.innerHTML=h}
  }
  document.addEventListener('click',e=>{if(e.target.closest('[data-lock]'))open()});
  document.addEventListener('DOMContentLoaded',()=>{
    new MutationObserver(card).observe(document.querySelector('#main'),{childList:true,subtree:true});
    call('state').then(s=>{S=s;card()});
  });
})();
