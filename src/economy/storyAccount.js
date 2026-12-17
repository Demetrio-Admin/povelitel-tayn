import {readOnlineConfig} from '../economy-online/onlineApi.js';

const sessionKey='koldovstvo.story-account.v1';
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
  async function req(path,body,access){
    let r;
    try{
      r=await fetch(config.url+path,{
        method:'POST',headers:{apikey:config.key,'Content-Type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},
        body:JSON.stringify(body),credentials:'omit',cache:'no-store',redirect:'error',referrerPolicy:'no-referrer',
      });
    }catch{throw new Error('Нет связи. Игра остаётся сохранённой в этом браузере.');}
    const data=await r.json().catch(()=>null);
    if(!r.ok){
      const social=/\/rpc\/economy_(?:social|coven)_/.test(path);
      const socialCode=String(data?.message||'').trim();
      const socialMessages={
        profile_required:'Сначала выбери имя в профиле.',
        rate_limited:'Подожди немного перед следующим сообщением.',
        chat_rate_limit:'Подожди несколько секунд перед следующим сообщением.',
        mail_rate_limit:'Подожди перед следующим письмом.',
        recipient_unavailable:'Игрок не найден или отключил почту.',
        nickname_taken:'Это имя уже занято.',
        invalid_nickname:'Имя: от 3 до 24 букв, цифр или пробелов.',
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
    if(!/^[a-f0-9-]{36}$/i.test(d?.user?.id)||!d.access_token||!d.refresh_token)throw new Error('Сначала подтверди почту по письму, затем войди.');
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
  async function rpc(name,body){
    if(!auth)throw new Error('Сначала войди в аккаунт.');
    const owner=auth.id;
    if(now()+20000>=auth.until)await renew();
    const used=auth.access;
    let result;
    try{result=await req('/rest/v1/rpc/'+name,body,used);}
    catch(e){if(e.status!==401||auth?.id!==owner)throw e;if(auth.access===used)await renew();result=await req('/rest/v1/rpc/'+name,body,auth.access);}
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
    async signIn(email,password){accept(await req('/auth/v1/token?grant_type=password',{email,password}));},
    async register(email,password,returnUrl){
      const data=await req('/auth/v1/signup?redirect_to='+encodeURIComponent(returnUrl),{email,password,code_challenge:null});
      if(data?.access_token){accept(data);return true;}
      return false;
    },
    clear(){remember(null);},
    async read(){
      const d=await rpc('economy_story_read',{});
      if(!Number.isSafeInteger(d?.revision)||d.revision<0||(d.revision>0&&!d.snapshot))throw new Error('Облако вернуло неполное сохранение.');
      return d;
    },
    async write(revision,snapshot){
      const d=await rpc('economy_story_write',{expected_revision:revision,checkpoint:snapshot});
      if(d!==revision+1)throw new Error('Сервер не подтвердил сохранение.');
      return d;
    },
  };
}

export function createStorySync({account,getSnapshot,onStatus=()=>{},delay=1500}){
  let revision=null, acknowledged=null, busy=false, timer=null, stopped=false;
  async function flush(){
    if(stopped||revision===null||busy)return;
    const raw=getSnapshot();
    if(!raw||raw===acknowledged)return;
    busy=true;
    let saved=false;
    try{
      revision=await account.write(revision,JSON.parse(raw));
      acknowledged=raw;
      saved=true;
      onStatus('Сохранено в облаке.');
    }catch(e){
      if(e.status===409)revision=null;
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
      revision=d.revision;
      const raw=getSnapshot();
      const backup=JSON.parse(raw||'null');
      // Keep local progress if it differs; never guess which device is newer.
      // Compare only the append-only action ledger, not volatile clock fields.
      const same=backup&&d.snapshot&&JSON.stringify(backup.history)===JSON.stringify(d.snapshot.history);
      if(d.revision&&raw&&!same)revision=null;
      acknowledged=same?raw:null;
      if(!d.revision&&raw)changed();
      return {...d,conflict:!!(d.revision&&raw&&!same)};
    },
    adopt(nextRevision, raw){revision=nextRevision;acknowledged=raw;},
    changed,flush,
    stop(){stopped=true;clearTimeout(timer);},
  };
}
