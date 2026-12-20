import {readOnlineConfig} from '../economy-online/onlineApi.js';

const sessionKey='koldovstvo.story-account.v1';
const PROGRESS_BATCH=500;
const sameEvents=(a,b,n)=>JSON.stringify(a.slice(0,n))===JSON.stringify(b.slice(0,n));
export function createStoryAccount({env,session,fetch=globalThis.fetch,now=Date.now}){
  let config;
  try { config=readOnlineConfig(env); } catch { return null; }
  if(!config)return null;
  let auth=null,refresh=null;
  try {
    const saved=JSON.parse(session.getItem(sessionKey));
    if(/^[a-f0-9-]{36}$/i.test(saved?.id)&&saved.access&&saved.refresh&&Number.isFinite(saved.until))auth=saved;
  }catch{}
  function remember(next){
    auth=next;
    try{if(next)session.setItem(sessionKey,JSON.stringify(next));else session.removeItem(sessionKey);}catch{}
  }
  const accountPath='/functions/v1/economy-account', progressPath='/functions/v1/economy-progress';
  async function req(path,body,access){
    const account=path===accountPath, progress=path===progressPath;
    let r;
    try{
      r=await fetch(config.url+path,{
        method:'POST',headers:{apikey:config.key,'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},
        body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      });
    }catch{throw new Error(account?'Не удалось связаться со входом по нику. Гостевой прогресс сохранён в этом браузере.':'Нет связи. Игра остаётся сохранённой в этом браузере.');}
    const data=await r.json().catch(()=>null);
    if(!r.ok){
      if(account){
        const accountMessages={
          invalid_nickname:'Никнейм: 3–20 символов. Буквы одного алфавита, цифры и _. Нужна хотя бы одна буква.',
          weak_password:'Проверь пароль: от 8 символов, не больше 72 байт.',
          nickname_taken:'Этот никнейм уже занят.',
          invalid_credentials:'Неверный никнейм или пароль.',
          too_many_attempts:'Слишком много попыток. Попробуй чуть позже.',
          account_created:'Аккаунт создан. Нажми «Войти» и укажи никнейм и пароль. Гостевая игра сохранена.',
        };
        throw new Error(Object.hasOwn(accountMessages,data?.code)?accountMessages[data.code]:'Вход по нику пока недоступен. Гостевой прогресс сохранён в этом браузере.');
      }
      if(progress){
        // The server replays the ledger; it never trusts a balance from here.
        const progressMessages={
          clock_ahead:'Часы устройства спешат. Проверь время: прогресс сохранён в этом браузере.',
          clock_behind:'Сервер не подтвердил старые ходы. Прогресс сохранён в этом браузере.',
          invalid_progress:'Сервер не подтвердил ход игры. Прогресс сохранён в этом браузере.',
          stale_progress:'Облачный прогресс изменился на другом устройстве. Текущая игра сохранена в браузере.',
          rules_mismatch:'Вышла новая версия игры. Обнови страницу, прогресс сохранён.',
          progress_too_large:'Сохранение слишком большое для облака. Игра остаётся в этом браузере.',
          sign_in_required:'Войди снова, чтобы сохранять прогресс в облаке.',
        };
        const error=new Error(Object.hasOwn(progressMessages,data?.code)?progressMessages[data.code]:'Облачное сохранение пока недоступно. Игра остаётся в этом браузере.');
        error.status=r.status;error.code=data?.code||'';error.at=data?.at;error.revision=data?.revision;error.count=data?.count;
        throw error;
      }
      const social=/\/rpc\/economy_(?:social|coven)_/.test(path);
      const socialCode=String(data?.message||'').trim();
      const socialMessages={
        profile_required:'Сначала выбери имя в профиле.',
        rate_limited:'Подожди немного перед следующим сообщением.',
        chat_rate_limit:'Подожди несколько секунд перед следующим сообщением.',
        mail_rate_limit:'Подожди перед следующим письмом.',
        recipient_unavailable:'Игрок не найден или отключил почту.',
        nickname_taken:'Это имя уже занято.',
        invalid_nickname:'Имя: от 3 до 24 букв, цифр, пробелов или _.',
        nickname_locked:'Никнейм используется для входа. Его нельзя изменить здесь.',
        message_not_found:'Письмо недоступно.',
        invalid_message:'Проверь длину и текст сообщения.',
        invalid_body:'Проверь длину и текст сообщения.',
        invalid_subject:'Проверь длину темы письма.',
        invalid_query:'Проверь имя игрока для поиска.',
        invalid_profile_options:'Почта доступна, когда профиль виден другим игрокам.',
      };
      const own=Object.prototype.hasOwnProperty.call(socialMessages,socialCode);
      const error=new Error(social&&own?socialMessages[socialCode]:
        social&&(r.status===404||data?.code==='PGRST202')?'Социальные функции ещё не подключены к базе.':
        social&&data?.code==='23505'?'Это имя уже занято.':
        social&&data?.code==='22023'?'Проверь имя и поля формы.':
        social&&r.status===403?'Войди снова, чтобы открыть этот раздел.':
        r.status===429?'Слишком много попыток. Попробуй чуть позже.':
        r.status===409?'Облачный прогресс изменился на другом устройстве. Текущая игра сохранена в браузере.':
        data?.error_code==='email_not_confirmed'?'Сначала подтверди почту по письму.':
        r.status===401||r.status===400?'Не удалось войти или выполнить запрос. Проверь почту и пароль.':
        'Облачное сохранение пока недоступно. Игра остаётся в этом браузере.');
      error.status=r.status;
      error.code=data?.code||'';
      if(social)error.reason=socialCode;
      throw error;
    }
    return data;
  }
  function accept(d){
    if(!/^[a-f0-9-]{36}$/i.test(d?.user?.id)||!d.access_token||!d.refresh_token)throw new Error('Сервер не подтвердил вход. Игра остаётся сохранённой в этом браузере.');
    remember({id:d.user.id,access:d.access_token,refresh:d.refresh_token,until:now()+(Number(d.expires_in)||3600)*1000});
  }
  async function renew(){
    if(!auth)throw new Error('Сначала войди в аккаунт.');
    if(!refresh){
      const prior=auth;
      refresh=req('/auth/v1/token?grant_type=refresh_token',{refresh_token:prior.refresh}).then(d=>{if(auth!==prior||d.user?.id!==prior.id)throw new Error('Войди снова.');accept(d);}).finally(()=>{refresh=null;});
    }
    await refresh;
  }
  async function rpc(name,body){return signed('/rest/v1/rpc/'+name,body);}
  async function signed(path,body){
    if(!auth)throw new Error('Сначала войди в аккаунт.');
    const owner=auth.id;
    if(now()+20000>=auth.until)await renew();
    const used=auth.access;
    let result;
    try{result=await req(path,body,used);}
    catch(e){if(e.status!==401||auth?.id!==owner)throw e;if(auth.access===used)await renew();result=await req(path,body,auth.access);}
    if(auth?.id!==owner)throw new Error('Аккаунт изменился.');
    return result;
  }
  return {
    owner:()=>auth?.id||null,
    social:{
      // Keep new public entry points explicitly enumerated. Features never
      // accept arbitrary RPC names from a remote record or DOM attribute.
      community:(method,body={})=>{
        if(!['economy_coven_list','economy_coven_detail','economy_coven_join','economy_coven_leave','economy_social_features'].includes(method))
          return Promise.reject(new Error('Неизвестный раздел.'));
        return rpc(method,body);
      },
      mailUnread:()=>rpc('economy_social_mail_unread',{}),
      mailReply:(message_id,subject,body)=>rpc('economy_social_mail_reply',{message_id,subject,body}),
      mailV2:()=>rpc('economy_social_mail_v2',{}),
      rankV2:()=>rpc('economy_social_rank_v2',{}),
      dominionRank:category=>rpc('economy_dominion_rank',{category}),
      profile:()=>rpc('economy_social_profile',{}),
      saveProfile:({nickname,visible,accept_mail})=>rpc('economy_social_profile_save',{nickname,visible,accept_mail}),
      directory:query=>rpc('economy_social_directory',{query}),
      chat:()=>rpc('economy_social_chat',{}),
      chatSend:body=>rpc('economy_social_chat_send',{body}),
      mail:()=>rpc('economy_social_mail',{}),
      mailSend:(recipient,subject,body)=>rpc('economy_social_mail_send',{recipient,subject,body}),
      mailRead:message_id=>rpc('economy_social_mail_read',{message_id}),
      rank:()=>rpc('economy_social_rank',{}),
      contract:{read:()=>rpc('economy_get_state',{}),act:payload=>rpc('economy_action',payload)},
    },
    // Nickname accounts go through the economy-account Edge function, which
    // owns the hidden auth address. Email sign-in remains for older accounts.
    async signIn(nickname,password){accept(await req(accountPath,{action:'login',nickname,password}));},
    async register(nickname,password){accept(await req(accountPath,{action:'register',nickname,password}));},
    async signInLegacy(email,password){accept(await req('/auth/v1/token?grant_type=password',{email,password}));},
    clear(){remember(null);},
    // Verified progress (migration 006). Before the first verified upload the
    // server may offer an older unverified checkpoint as `legacy`.
    async read(){
      let d;
      try{d=await rpc('economy_progress_read',{});}
      catch(e){
        // Rollout order: until migration 006 is installed, still offer the old
        // checkpoint for download, but never write an unverified snapshot.
        if(e.status!==404&&e.code!=='PGRST202')throw e;
        const old=await rpc('economy_story_read',{});
        return {revision:0,snapshot:old?.snapshot??null,legacy:!!old?.snapshot,verified:null,unavailable:true};
      }
      if(!Number.isSafeInteger(d?.revision)||d.revision<0||(d.revision>0&&!Array.isArray(d.snapshot?.history)))throw new Error('Облако вернуло неполное сохранение.');
      return d;
    },
    // Send the ledger events after the `from` already verified ones. Long
    // imports go in batches; each accepted batch is one server revision.
    async write(revision,snapshot,from=0){
      const history=Array.isArray(snapshot?.history)?snapshot.history:[];
      if(from<0||from>history.length)throw new Error('Сервер не подтвердил сохранение.');
      let result={revision,count:from};
      while(result.count<history.length){
        const d=await signed(progressPath,{version:snapshot.version,revision:result.revision,from:result.count,
          events:history.slice(result.count,result.count+PROGRESS_BATCH)});
        if(d?.revision!==result.revision+1||!Number.isSafeInteger(d.count)||d.count<=result.count)throw new Error('Сервер не подтвердил сохранение.');
        result={revision:d.revision,count:d.count,verified:d.verified};
      }
      return result;
    },
  };
}

export function createStorySync({account,getSnapshot,onStatus=()=>{},delay=1500}){
  // revision/count: the server record this device last saw. null = do not write.
  let revision=null, count=0, acknowledged=null, busy=false, timer=null, stopped=false;
  async function flush(){
    if(stopped||revision===null||busy)return;
    const raw=getSnapshot();
    if(!raw||raw===acknowledged)return;
    const snapshot=JSON.parse(raw);
    if(!Array.isArray(snapshot.history)||snapshot.history.length<=count){acknowledged=raw;return;}
    busy=true;
    let saved=false;
    try{
      ({revision,count}=await account.write(revision,snapshot,count));
      acknowledged=raw;
      saved=true;
      onStatus('Сохранено и проверено сервером.');
    }catch(e){
      // A competing device or a refused move stops writing until the player decides.
      if(e.status===409||e.status===422)revision=null;
      onStatus(e.message);
    }finally{
      busy=false;
      if(saved&&getSnapshot()!==acknowledged)changed();
    }
  }
  function changed(){
    clearTimeout(timer);
    if(!stopped)timer=setTimeout(flush,delay);
  }
  return {
    async start(){
      const d=await account.read();
      if(stopped)return d;
      if(d.unavailable){revision=null;return {...d,behind:false,conflict:false};}
      const raw=getSnapshot();
      const local=JSON.parse(raw||'null')?.history||[];
      const cloud=d.revision?d.snapshot.history:[];
      // Never guess which device is newer: only a strict extension is safe.
      const ahead=sameEvents(local,cloud,cloud.length)&&local.length>=cloud.length;
      const behind=!ahead&&cloud.length>local.length&&sameEvents(cloud,local,local.length);
      revision=ahead?d.revision:null;
      count=ahead?cloud.length:0;
      acknowledged=ahead&&local.length===cloud.length?raw:null;
      if(ahead&&local.length>cloud.length)changed();
      return {...d,behind,conflict:!!d.revision&&!ahead&&!behind};
    },
    adopt(nextRevision,raw){revision=nextRevision;acknowledged=raw;count=JSON.parse(raw||'null')?.history?.length||0;},
    changed,flush,
    stop(){stopped=true;clearTimeout(timer);},
  };
}
