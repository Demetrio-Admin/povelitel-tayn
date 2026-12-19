import './socialHall.css';
import {createSocialTabs} from './socialTabs.js';
import {createOnlinePlayer} from '../economy-online/onlineApi.js';

const node=(tag,text,className)=>{
  const e=document.createElement(tag);
  if(text)e.textContent=text;
  if(className)e.className=className;
  return e;
};
const button=(text,handler,primary=false)=>{
  const el=node('button',text,primary?'primary':'secondary');
  el.type='button';
  el.addEventListener('click',handler);
  return el;
};

const dated=(ts)=>{
  const d=new Date(ts);
  return Number.isNaN(d.getTime())?'':new Intl.DateTimeFormat('ru-RU',{dateStyle:'long'}).format(d);
};
const medals={first_brew:'Первый настой',first_order:'Первый покупатель'};
export function storyMilestones(s){
  return [
    {label:'Своими руками',description:'Очистить хибару.',earned:['cobweb','rubbish','broom'].every(id=>s.cleaned?.includes(id))},
    {label:'Малиновка',description:'Спасти птицу.',earned:s.bird==='away'||s.bird==='returned'},
    {label:'Первая выручка',description:'Выполнить первый заказ.',earned:Number(s.orders)>0},
    {label:'Источник ожил',description:'Закончить приключение у родника.',earned:!!s.free?.adventure?.claimed},
    {label:'Своя лавка',description:'Открыть лавку усадьбы.',earned:!!s.history?.some(e=>e.type==='TRADE_OPEN')},
  ];
}

const titles={gather_herb:'Взять лунную траву',gather_mushroom:'Взять лесной гриб',start_brew:'Сварить настой',collect_brew:'Забрать настой',deliver_order:'Сдать заказ'};
const notices={revision_conflict:'На другом устройстве уже есть изменения. Список обновился.',
  brew_busy:'Котёл уже занят.',not_ready:'Настой ещё не готов.',already_delivered:'Заказ уже сдан.',
  missing_ingredients:'Проверь ингредиенты.',ingredient_complete:'Этого ингредиента уже достаточно.',
  batch_complete:'Настой уже готов.',missing_potion:'Сначала собери готовый настой.'};

export function createSocialHall({api,getStory,cloudStatus,go,accountTools,refreshUnread=()=>{},onUnread=()=>{}}){
  let profile, view=0, busy=false, verifiedNotice='';
  const optional=async(method,legacy)=>{
    try{return await method();}
    catch(e){if(e.code!=='PGRST202'&&e.status!==404)throw e;return legacy();}
  };
  const displayApi=api&&{
    ...api,rank:()=>optional(api.rankV2,api.rank),mail:()=>optional(api.mailV2,api.mail),
  };
  const tabs=api&&createSocialTabs({api:displayApi,modern:true,onUnread,onGo:go,onProfile:()=>go('profile'),
    afterChange:({type})=>{if(type==='read')refreshUnread();}});
  let stopCoven;

  const contract=api&&createOnlinePlayer({api:api.contract});
  let timer=0, tray=null;
  function cleanup(){
    view++;
    tabs?.destroy();
    stopCoven?.(); stopCoven=null;
    clearInterval(timer);
    timer=0;
    tray=null;
  }
  function blocks(labels){
    const grid=node('dl',null,'social-summary');
    for(const [label,value] of labels){
      const item=node('div');
      item.append(node('dt',label),node('dd',String(value??0)));
      grid.append(item);
    }
    return grid;
  }
  function profilePanel(root){
    const story=getStory();
    const card=node('div',null,'social-local');
    const signature=node('div',null,'social-signature');
    const portrait=node('img');
    portrait.src=story.portrait;portrait.alt='';portrait.loading='lazy';
    signature.append(portrait,node('h3',story.hero));
    card.append(signature,blocks([['Уровень',story.level],['Опыт',story.xp],['Заказы',story.orders]]));
    const list=node('ul',null,'social-medals');
    for(const m of story.achievements){
      const li=node('li',null,m.earned?'earned':'');
      li.append(node('strong',(m.earned?'✓ ':'')+m.label),node('small',m.description));
      list.append(li);
    }
    const next=story.achievements.find(m=>!m.earned);
    if(next)card.append(node('p','Следующее достижение: '+next.label+' · '+next.description,'social-next-achievement'));
    card.append(node('h4','Достижения истории'),list);
    root.append(card);
    if(!api){
      root.append(node('p','Ты играешь гостем. История сохранена на этом устройстве. Для чата, почты и общего рейтинга нужен аккаунт.'),button('Войти или создать аккаунт',()=>go('login'),true));
      return;
    }
    const identity=node('section',null,'social-account');
    identity.append(node('h3','Публичный профиль'),node('p','Показываем выбранное имя, не почту. Публичный профиль и письма можно отключить.'));
    root.append(identity);
    const token=view;
    function makeForm(p,notice=''){
      if(view!==token)return;
      const form=node('form',null,'story-form social-name-form');
      const name=node('input');name.required=true;name.minLength=3;name.maxLength=24;name.autocomplete='nickname';name.value=p?.nickname||'';
      // A nickname account logs in with its name, so the server locks it.
      if(p?.nickname_locked)name.readOnly=true;
      const named=node('label',p?.nickname_locked?'Никнейм и логин':'Имя игрока');named.append(name);
      const toggle=(label,checked)=>{
        const e=node('label',label,'social-check');
        const i=node('input');i.type='checkbox';i.checked=!!checked;e.prepend(i);
        return [e,i];
      };
      const [visibility,visible]=toggle('Показывать в списке игроков и рейтинге',p?.visible);
      const [mail,acceptMail]=toggle('Принимать письма от игроков',p?.accept_mail);
      const syncMail=()=>{acceptMail.disabled=!visible.checked;if(acceptMail.disabled)acceptMail.checked=false;};
      visible.addEventListener('change',syncMail);syncMail();
      const commit=node('button','Сохранить профиль','primary');commit.type='submit';
      const status=node('p',notice,'social-feedback');status.setAttribute('role','status');
      form.append(named,visibility,mail,commit,status);
      form.addEventListener('submit',async e=>{
        e.preventDefault();
        if(commit.disabled)return;
        commit.disabled=true;status.textContent='Сохраняю…';
        try{
          const data=await api.saveProfile({nickname:name.value.trim(),visible:visible.checked,accept_mail:acceptMail.checked});
          profile=data;
          if(view===token)makeForm(data,'Профиль сохранён.');
        }catch(error){if(view===token)status.textContent=error.message;}
        finally{commit.disabled=false;}
      });
      const extras=node('div',null,'social-verified');
      if(p?.joined_at)extras.append(node('p','В игре с '+dated(p.joined_at)));
      const known=(p?.achievements||[]).filter(m=>Object.hasOwn(medals,m)).map(m=>medals[m]);
      extras.append(blocks([['Опыт в рейтинге',p?.xp??0],['Контрактные монеты',p?.coins??0]]));
      if(known.length)extras.append(node('p','Подтверждённые достижения: '+known.join(', ')));
      identity.replaceChildren(node('h3',p?.nickname||'Публичный профиль'),node('p','Показываем имя, а не почту. Имя автора видно в чате, если он сам отправил сообщение.'),form,extras);
    }
    if(profile!==undefined)makeForm(profile);
    else{
      const progress=node('p','Загружаю профиль…');progress.setAttribute('role','status');identity.append(progress);
      api.profile().then(p=>{profile=p;makeForm(p);}).catch(e=>{
        if(view!==token)return;progress.textContent=e.message;
        identity.append(button('Обновить профиль',()=>go('profile')));
      });
    }
    const settings=node('div',null,'social-settings');
    const sync=node('p',cloudStatus(),'social-feedback');sync.setAttribute('role','status');sync.dataset.storyStatus='';
    settings.append(node('h3','Сохранение в облаке'),sync,
      button('Загрузить из облака',()=>accountTools('story-download')),
      button('Выйти из аккаунта',()=>accountTools('story-logout')));
    root.append(settings);
  }
  function drawContract(tick=false){
    if(!tray)return;
    const s=contract.state, region=tray;
    const timerMs=s?.brew ? Math.max(0,Date.parse(s.brew.ready_at)-s.localServerTime-(performance.now()-s.localObserved)) : 0;
    const clockText=timerMs>0?'Варится: '+Math.ceil(timerMs/1000)+' с.':'Настой готов.';
    const current=region.querySelector('[data-contract-timer]');
    if(tick){
      if(current&&!busy){
        current.textContent=clockText;
        const collect=region.querySelector('[data-verified-collect]');
        if(collect)collect.disabled=timerMs>0||!!contract.pending;
      }
      return;
    }
    region.replaceChildren();
    region.append(node('h3','Первый контракт'),node('p','Подготовь настой для заказчика. Опыт за этот контракт считает сервер, поэтому он засчитывается в рейтинг. В сюжетной сумке ничего не изменится.'));
    const status=node('p',verifiedNotice,'social-feedback');status.setAttribute('role','status');
    if(!s){
      region.append(status,button('Обновить контракт',()=>contractRun('read')));
      return;
    }
    const inventory=s.inventory,r=s.recipe;
    region.append(blocks([['Лунная трава',inventory.herb+' / '+r.herb],['Грибы',inventory.mushroom+' / '+r.mushroom],['Настой',inventory.potion+' / '+r.potion]]));
    if(s.brew){const t=node('p',clockText);t.dataset.contractTimer='';region.append(t);}
    if(s.order_delivered)region.append(node('p','Заказ сдан. Опыт начислен один раз.'));
    else region.append(node('p','Награда: '+s.reward.coins+' монет и '+s.reward.xp+' опыта.'));
    const active={
      gather_herb:!s.brew&&!inventory.potion&&inventory.herb<r.herb,
      gather_mushroom:!s.brew&&!inventory.potion&&inventory.mushroom<r.mushroom,
      start_brew:!s.brew&&!inventory.potion&&inventory.herb>=r.herb&&inventory.mushroom>=r.mushroom,
      collect_brew:!!s.brew&&timerMs<=0,
      deliver_order:inventory.potion>=s.order_potions,
    };
    const controls=node('div',null,'actions');
    for(const [key,label] of Object.entries(titles)){
      const b=button(label,()=>contractRun(key),key==='deliver_order'||key==='start_brew');
      if(key==='collect_brew')b.dataset.verifiedCollect='';
      b.disabled=busy||!!contract.pending||s.order_delivered||!active[key];
      controls.append(b);
    }
    if(contract.pending){const b=button('Проверить отправленное действие',()=>contractRun('retry'));b.disabled=busy;controls.append(b);}
    region.append(status,controls);
  }
  async function contractRun(command){
    if(busy||!tray)return;
    busy=true;verifiedNotice='Связываюсь с сервером…';
    drawContract();
    try{
      const r=await (command==='read'?contract.read():command==='retry'?contract.retry():contract.send(command));
      r.state.localServerTime=Date.parse(r.state.server_now);r.state.localObserved=performance.now();
      verifiedNotice=r.ok?r.replayed?'Запрос уже обработан. Повторного начисления нет.':'Состояние получено с сервера.':notices[r.code]||'Действие не выполнено.';
      if(command==='deliver_order'||r.state.order_delivered)profile=undefined;
    }catch(e){verifiedNotice=e.message||'Нет связи с сервером.';}
    finally{
      busy=false;
      if(tray){tray.replaceChildren();drawContract();}
    }
  }
  return {
    mount(root,kind){
      cleanup();
      if(kind==='profile'){profilePanel(root);return;}
      if(!api){root.append(node('p','Этот раздел доступен после входа. Играть без аккаунта можно как раньше.'),button('Войти или создать аккаунт',()=>go('login'),true));return;}
      if(kind==='contract'){
        tray=root;
        if(!contract.state)contractRun('read');else drawContract();
        timer=setInterval(()=>drawContract(true),1000);
        return;
      }
      if(kind==='coven'){
        const token=view;
        const loading=node('p','Открываю список ковенов…');loading.setAttribute('role','status');root.append(loading);
        import('./communityFeatures.js').then(({mountCovenView})=>{
          if(view!==token||!root.isConnected)return;
          root.replaceChildren();
          stopCoven=mountCovenView(root,{rpc:api.community});
        }).catch(()=>{
          if(view===token&&loading.isConnected)loading.textContent='Не удалось открыть ковены. Попробуй снова позже.';
        });
        return;
      }
      if(kind==='rank')root.append(node('p','В рейтинге только подтверждённый сервером опыт. Пройди «Контракт», чтобы получить первые очки.','social-rank-note'));
      const slot=node('div');root.append(slot);tabs.mount(slot,kind);
    },
    destroy:cleanup,
  };
}
