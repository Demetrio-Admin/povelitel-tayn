const devConfigKeys = {
  ref:'VITE_ECONOMY_ONLINE_PROJECT_REF',
  key:'VITE_ECONOMY_ONLINE_PUBLISHABLE_KEY',
};

// The spike must not inherit the live game's environment, session or ledger.
export function readOnlineConfig(env={}){
  const ref = String(env[devConfigKeys.ref]??'').trim();
  const key = String(env[devConfigKeys.key]??'').trim();
  if(!ref&&!key)return null;
  if(!/^[a-z0-9]{20}$/.test(ref))throw Error('Нужен ID отдельного тестового проекта Supabase.');
  if(!/^sb_publishable_[A-Za-z0-9_-]+$/.test(key))throw Error('Для браузера подходит только publishable key, не секретный ключ.');
  return Object.freeze({url:'https://'+ref+'.supabase.co',key});
}
export class OnlineTransportError extends Error {
  constructor(kind){super(kind);this.kind=kind;}
}
const stateVersion = value=>value?.state&&Number.isSafeInteger(value.state.revision)&&value.state.revision>=0 &&
  typeof value.state.player_id==='string' && typeof value.state.server_now==='string';

export function createOnlineApi({config,fetch=globalThis.fetch,now=()=>Date.now()}){
  let session=null, refresh=null, epoch=0;
  async function fetchJson(path,payload,token){
    let response;
    try {
      response=await fetch(config.url+path,{
        method:'POST',headers:{apikey:config.key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},
        body:JSON.stringify(payload),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      });
    }catch{throw new OnlineTransportError('network');}
    if(!response.ok) return {status:response.status};
    try { return {status:response.status,data:await response.json()}; }
    catch { throw new OnlineTransportError('protocol'); }
  }
  async function token(grant,values){
    const sameEpoch=epoch; const r=await fetchJson('/auth/v1/token?grant_type='+grant,values);
    if(sameEpoch!==epoch)throw new OnlineTransportError('authentication');
    const d=r.data;
    if(r.status===429)throw new OnlineTransportError('rate_limit');
    if(r.status>=500)throw new OnlineTransportError('network');
    if(!d?.access_token||!d?.refresh_token)throw new OnlineTransportError('authentication');
    session={access:d.access_token,refresh:d.refresh_token,
      expiresAt:now()+1000*(Number(d.expires_in)||3600)};
  }
  async function renew(){
    if(!session)throw new OnlineTransportError('authentication');
    if(!refresh){
      const inFlight=token('refresh_token',{refresh_token:session.refresh});
      refresh=inFlight;
      inFlight.finally(()=>{if(refresh===inFlight)refresh=null;}).catch(()=>{});
    }
    await refresh;
  }
  async function rpc(name,payload){
    if(!session)throw new OnlineTransportError('authentication');
    if(now()+15000>=session.expiresAt)await renew();
    const sameEpoch=epoch,used=session.access;
    let r=await fetchJson('/rest/v1/rpc/'+name,payload,used);
    if(sameEpoch!==epoch)throw new OnlineTransportError('authentication');
    if(r.status===401){
      if(session?.access===used)await renew();
      r=await fetchJson('/rest/v1/rpc/'+name,payload,session?.access);
    }
    if(sameEpoch!==epoch||r.status===401||r.status===403)throw new OnlineTransportError('authentication');
    if(r.status===429)throw new OnlineTransportError('rate_limit');
    if(r.status>=500)throw new OnlineTransportError('network');
    if(!stateVersion(r.data)||typeof r.data.code!=='string'||typeof r.data.ok!=='boolean')throw new OnlineTransportError('protocol');
    return r.data;
  }
  return {
    async signIn(email,password){epoch++;session=null;refresh=null;await token('password',{email,password});},
    signOut(){epoch++;session=null;refresh=null;},
    read(){return rpc('economy_get_state',{});},
    act(body){return rpc('economy_action',body);},
  };
}

export function createOnlinePlayer({api,requestId=()=>crypto.randomUUID()}){
  let state=null, pending=null, running=false;
  async function perform(call){
    if(running)throw new OnlineTransportError('busy');
    running=true;
    try {
      const r=await call();
      if(!stateVersion(r))throw new OnlineTransportError('protocol');
      state=r.state;
      return r;
    }finally{running=false;}
  }
  return {
    get state(){return state;},
    get pending(){return pending?.p_action??null;},
    async read(){
      // Re-reading never silently reissues a spend or an order handoff.
      return perform(()=>api.read());
    },
    async send(action){
      if(running)throw new OnlineTransportError('busy');
      if(!state||pending)throw new OnlineTransportError('pending');
      pending={p_request_id:requestId(),p_expected_revision:state.revision,p_action:action};
      return this.retry();
    },
    async retry(){
      if(!pending)throw new OnlineTransportError('no_pending');
      const r=await perform(()=>api.act(pending));
      pending=null;
      return r;
    },
  };
}

