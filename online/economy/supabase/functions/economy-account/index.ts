// economy-account: single-file Supabase Dashboard build
// The nickname is both the login and the displayed name. Match the original game's rules.
export const NICK_MIN=3, NICK_MAX=20, PASSWORD_MIN=8, PASSWORD_MAX_BYTES=72;
export function economyNickname(raw){
  const value=typeof raw==='string'?raw.trim():'';
  const latin=/[A-Za-z]/.test(value), cyrillic=/[А-Яа-яЁё]/.test(value);
  return value.length>=NICK_MIN&&value.length<=NICK_MAX&&/^[A-Za-zА-Яа-яЁё0-9_]+$/.test(value)&&latin!==cyrillic?value:null;
}
export function economyPassword(raw){
  return typeof raw==='string'&&raw.length>=PASSWORD_MIN&&new TextEncoder().encode(raw).length<=PASSWORD_MAX_BYTES;
}


const UUID=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const PUBLIC_KEY=/^sb_publishable_[A-Za-z0-9_-]+$/;
const ALIAS=/^[a-f0-9]{32}@economy-accounts\.invalid$/;
const MAX_BODY=2048;
async function input(req){
  const advertised=req.headers.get('content-length');
  if(advertised!==null&&Number(advertised)>MAX_BODY)throw Error();
  const stream=req.body?.getReader();
  if(!stream)throw Error();
  let total=0;
  let json='';
  const decoder=new TextDecoder('utf-8',{fatal:true});
  try {
    for(;;){
      const part=await stream.read();
      if(part.done)break;
      total+=part.value.byteLength;
      if(total>MAX_BODY){await stream.cancel();throw Error();}
      json+=decoder.decode(part.value,{stream:true});
    }
    return JSON.parse(json+decoder.decode());
  } finally {stream.releaseLock();}
}

const ORIGIN=/^https:\/\/[a-z0-9.-]+$/;
/** ECONOMY_ACCOUNT_ORIGIN may list several sites of the same game, comma-separated. */
export function siteOrigins(value){
  return String(value??'').split(',').map(o=>o.trim()).filter(Boolean);
}

/** The HTTP handler is dependency-injected for isolated integration tests. */
export function createEconomyAccountHandler({url,serviceKey,publicKey,origin,fetchFn=fetch,random=()=>crypto.randomUUID()}={}){
  const base=(url??'').replace(/\/$/,'');
  const origins=siteOrigins(origin);
  const ready=/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(base)&&
    !!serviceKey&&PUBLIC_KEY.test(publicKey??'')&&origins.length>0&&origins.every(o=>ORIGIN.test(o));
  const freshAlias=()=>random().replaceAll('-','')+'@economy-accounts.invalid';
  async function upstream(path,body,admin=false){
    const headers={'Content-Type':'application/json',apikey:admin?serviceKey:publicKey};
    if(admin)headers.Authorization='Bearer '+serviceKey;
    const r=await fetchFn(base+path,{
      method:'POST',headers,body:JSON.stringify(body),redirect:'error',cache:'no-store',signal:AbortSignal.timeout(8000),
    });
    return {ok:r.ok,status:r.status,data:await r.json().catch(()=>null)};
  }
  const lookup=nickname=>upstream('/rest/v1/rpc/economy_account_candidate',{target:nickname},true);
  return async function handle(request){
    const from=request.headers.get('origin');
    const allowed=!!from&&origins.includes(from);
    const headers={'Cache-Control':'no-store','Content-Type':'application/json','Vary':'Origin'};
    if(allowed)headers['Access-Control-Allow-Origin']=from;
    function failure(status,code){return new Response(JSON.stringify({code}),{status,headers});}
    if(!ready)return failure(503,'account_unavailable');
    if(!allowed)return failure(403,'origin_denied');
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{
      ...headers,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'apikey, content-type',
    }});
    if(request.method!=='POST')return failure(405,'bad_request');
    if(request.headers.get('apikey')!==publicKey)return failure(403,'origin_denied');
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type')??''))return failure(400,'bad_request');

    let body;
    try{body=await input(request);}catch{return failure(400,'bad_request');}
    const action=body?.action;
    if(action!=='register'&&action!=='login')return failure(400,'bad_request');
    if(Object.keys(body).some(k=>!['action','nickname','password'].includes(k)))return failure(400,'bad_request');
    const nickname=economyNickname(body.nickname);
    if(!nickname)return action==='register'?failure(400,'invalid_nickname'):failure(401,'invalid_credentials');
    if(!economyPassword(body.password))return action==='register'?failure(400,'weak_password'):failure(401,'invalid_credentials');

    let registered=false;
    try{
      const budget=await upstream('/rest/v1/rpc/economy_account_gate',{operation:action},true);
      if(!budget.ok||typeof budget.data!=='boolean')return failure(503,'account_unavailable');
      if(!budget.data)return failure(429,'too_many_attempts');
      let {ok,data:candidate}=await lookup(nickname);
      if(!ok||typeof candidate?.taken!=='boolean')return failure(503,'account_unavailable');

      if(action==='register'){
        if(candidate.taken)return failure(409,'nickname_taken');
        const email=freshAlias();
        const created=await upstream('/auth/v1/admin/users',{
          email,password:body.password,email_confirm:true,
          app_metadata:{economy_nickname_account:'v1',economy_nickname:nickname},
        },true);
        if(!created.ok){
          if(created.status===429)return failure(429,'too_many_attempts');
          // A case-insensitive duplicate can win the index race after the
          // existence check. GoTrue may flatten the transactional error.
          const latest=await lookup(nickname);
          if(latest.ok&&latest.data?.taken)return failure(409,'nickname_taken');
          if(created.data?.code==='weak_password'||created.data?.error_code==='weak_password')return failure(400,'weak_password');
          return failure(503,'account_unavailable');
        }
        ({ok,data:candidate}=await lookup(nickname));
        const newId=created.data?.id??created.data?.user?.id;
        if(!ok||!UUID.test(newId??'')||candidate?.id!==newId||candidate?.email!==email)return failure(503,'account_unavailable');
        registered=true;
      }
      const owner=UUID.test(candidate?.id??'')&&ALIAS.test(candidate?.email??'')?candidate.id:null;
      // Do not turn sign-in into a nickname-existence endpoint. Unknown and
      // legacy nicknames get the exact same public error as a wrong password.
      const granted=await upstream('/auth/v1/token?grant_type=password',{
        email:owner?candidate.email:freshAlias(),password:body.password,
      });
      if(granted.status===429)return failure(registered?503:429,registered?'account_created':'too_many_attempts');
      const d=granted.data;
      if(!granted.ok){
        if(registered)return failure(503,'account_created');
        if(granted.status>=500)return failure(503,'account_unavailable');
        return failure(401,'invalid_credentials');
      }
      if(!owner||d?.user?.id!==owner||d.user.is_anonymous===true||
        typeof d.access_token!=='string'||!d.access_token||typeof d.refresh_token!=='string'||!d.refresh_token){
        return failure(registered?503:401,registered?'account_created':'invalid_credentials');
      }
      return new Response(JSON.stringify({
        user:{id:owner},access_token:d.access_token,refresh_token:d.refresh_token,
        expires_in:Number(d.expires_in)||3600,
      }),{status:200,headers});
    }catch{
      // Do not log request data, credentials, or the upstream response.
      return failure(503,registered?'account_created':'account_unavailable');
    }
  };
}


// The Supabase server credentials are injected by the platform and never built into the game.
Deno.serve(createEconomyAccountHandler({
  url:Deno.env.get('SUPABASE_URL'),
  serviceKey:Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),
  publicKey:Deno.env.get('ECONOMY_ACCOUNT_PUBLISHABLE_KEY'),
  origin:Deno.env.get('ECONOMY_ACCOUNT_ORIGIN'),
}));
