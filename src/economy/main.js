import {villageReady} from './dominion.js';
import './ui.css';
import './sheets.css';
import './bank.css';
import './sky.css';
import { canReheat } from './packEffects.js';
import './portraits.css';
import {portraitMarkup} from './portraits.js';
import {createSkyClock} from './sky.js';
import {bankReady} from './bank.js';
import {createSheets} from './sheets.js';
import {initialState,loadState,saveState,resetState,reduce,getGoal,getOrder,dailyStatus,potUpgradeStatus,extraOrders,speedStatus,brewStatus,growthStatus,TERMS,SAVE_KEY,OPENING} from './state.js';
import {villageUI, money} from './villageUI.js';
import {springGuide} from './springUI.js';
import {hintMarkup,hintText} from './explorationUI.js';
import {CACHE2_TARGET,WATER_TARGET,WATER_ITEM,familiarStatus} from './familiarProgress.js';
import {createFamiliarUI, familiarHUD, WATER_LILY_ART} from './familiarUI.js';
import {freeLevel,freeSource,freeBoard} from './freeEconomy.js';
import {createLateUI,eventAttrs,portraitFor} from './lateUI.js';
import {createRegionalUI,isRegionalSite,regionalLabel} from './regionalUI.js';
import {createExpansionUI,expItem,iconFile,expView,SCENES,FAMILIARS,petImage} from './expansionUI.js';
import {sealSpell, sealMemory} from './firstOrders.js';
import {playExpulsion} from './expulsion.js';
import {audioSettings,audioCue,actionSound,createEstateAudio} from './estateAudio.js';
import {createStoryAccount,createStorySync} from './storyAccount.js';
import {NICK_MIN,NICK_MAX,PASSWORD_MIN,accountNickname,accountPassword} from '../economy-online/accountRules.js';
import {createFunnel} from '../economy-online/funnel.js';
import './storyAccount.css';
import './socialHall.css';
import {bankPill,communityTabs,dockMarkup,drawOnlineBadges,fitOnlineKeyboard,moreCard} from './mobileNav.js';

const $=id=>document.getElementById(id);
function setLabel(node,text){if(node.textContent!==text)node.textContent=text;}
function setAttr(node,key,value){if(node.getAttribute(key)!==String(value))node.setAttribute(key,value);}
const SPRITE='./assets/sprites/', ART='./assets/economy/world/', HERO='./assets/heroes/lunar-v1/';
const ITEM={
  feather:['Лёгкое перо','icon_potion_mana.webp'],
  wood:['Дрова','herb_bundle_01.webp'],stone:['Камни','rock_small_01.webp'],
  herb:['Лунная трава','icon_moon_herb.webp'],mushroom:['Лесной гриб','icon_mushroom.webp'],
  resin:['Смола','icon_resin.webp'],dust:['Руническая пыль','icon_dust.webp'],rare:['Светящийся гриб','mushroom_blue_01.webp'],
  potion:['Целебный настой','icon_potion_life.webp'],coating:['Смоляная пропитка','icon_reinforced_resin.webp'],
  tonic:['Хвойный тоник','icon_potion_guard.webp'],balm:['Заживляющая мазь','icon_potion_brittle.webp'],
  frost:['Морозник','icon_frost_herb.webp'],essence:['Согревающая эссенция','icon_potion_warm.webp'],
  lantern:['Светящийся состав','icon_potion_mana.webp'],
};
const SPELL={
  fire:['Огонь',SPRITE+'icon_fire.webp'],telekinesis:['Телекинез',SPRITE+'icon_telekinesis.webp'],
  life:['Жизнь',SPRITE+'life_leaf.webp'],astral:['Астрал',SPRITE+'icon_astral_lens.webp'],
};
const NAMES={seal:'Камень под золой',cat:'Уголёк',bellows:'Печные мехи',cobweb:'Паутина',rubbish:'Старый хлам',broom:'Пол',hearth:'Печка',cauldron:'Котёл',goran:'Горан',cart:'Лекарь',veda:'Веда',bird:'Малиновка',bed:'Грядка',log:'Бревно',trail:'Валун',lantern:'Переправа',rare:'Светящийся гриб',spring:'Замёрзший родник',dust1:'Рунный камень',dust2:'Рунный камень',resin1:'Янтарная смола',resin2:'Янтарная смола'};
const modal=$('eco-modal'),intro=$('eco-intro');
const sheets=createSheets(modal,[$('eco-world'),$('eco-hud'),intro]);
// A replay has its own ledger, controls and URL. Switching slots never resets either game.
const params=new URL(location.href).searchParams;
// The standalone Site is indexed at /. The build's local economy.html entry
// can still play the original demo, as can an explicit ?journey=legacy link.
const testHome=/\/(?:index\.html)?$/.test(location.pathname);
const journey=params.get('journey')??(testHome?'trial7':null);
const trial7=journey==='trial7', storyProfile=journey==='trial6'||trial7;
const trial7Label='Тестовая игра';
const skyClock=trial7 ? createSkyClock($('eco-sky')) : null;
if(storyProfile)modal.dataset.journey=journey;
if(trial7){
  $('eco-app').dataset.journey=journey;
  document.title='Колдовство. Печать власти';
}
const trialProfile=journey==='trial'||journey==='trial5'||storyProfile;
const slot=trialProfile?'.'+journey:'', settingsKey='koldovstvo.economy.alpha.settings'+slot;
let storyAccount=null;
// Anonymous opening funnel (migration 007): only the online build, never with ?notrack.
const funnel=trial7?createFunnel({projectRef:import.meta.env.VITE_ECONOMY_ONLINE_PROJECT_REF,
  publishableKey:import.meta.env.VITE_ECONOMY_ONLINE_PUBLISHABLE_KEY,storage:window.localStorage,search:location.search,
  viewport:Math.round(innerWidth)+'x'+Math.round(innerHeight),build:'economy-pechat-vlasti'}):null;
if(trial7&&import.meta.env.VITE_ECONOMY_ONLINE_PROJECT_REF){
  try{storyAccount=createStoryAccount({env:import.meta.env,session:window.sessionStorage});}catch{}
}
const storyOwner=storyAccount?.owner();
const ledgerSuffix=slot+(storyOwner?'.account.'+storyOwner:'');
let storySync, storyStatus='', storyBusy=false;
let socialHall, socialLoad, socialSelection=0;
const socialNames={profile:'Профиль',chat:'Чат',mail:'Почта',rank:'Рейтинг',coven:'Ковены',contract:'Контракт'};
const onlineNav=!!storyAccount;
const app=$('eco-app');
let unread=0,unreadRequest=null,unreadVersion=0,unreadAvailable=true,lastSocialTab='chat',onlineBadgesKey='';
let socialBack=null;
const renderOnlineBadges=(force=false)=>{
  if(!onlineNav)return;
  // HUD updates are frequent. Do not query or mutate the navigation on every frame.
  const daily=playing()&&!!state.free&&dailyStatus(state,validNow()).claimable;
  const key=unread+'/'+state.sapphires+'/'+daily;
  if(force||onlineBadgesKey!==key){
    onlineBadgesKey=key;
    drawOnlineBadges(app,unread,state.sapphires,daily);
  }
};
const setUnread=value=>{
  if(!Number.isSafeInteger(value)||value<0)return;
  unreadVersion++;
  if(unread!==value){unread=value;renderOnlineBadges();}
};
function refreshUnread(){
  if(!storyOwner||!unreadAvailable||document.hidden||navigator.onLine===false||unreadRequest)return;
  const version=unreadVersion;
  unreadRequest=storyAccount.social.mailUnread().then(value=>{
    // A slower count from a previous poll cannot undo a just-opened letter.
    if(version===unreadVersion)setUnread(value);
  }).catch(e=>{if(e?.status===404||e?.code==='PGRST202')unreadAvailable=false;}).finally(()=>{unreadRequest=null;});
}
if(onlineNav){
  app.dataset.onlineNav='true';
  const worldDock=document.createElement('div');worldDock.className='coven-world-nav';
  worldDock.innerHTML=dockMarkup('world',true);$('eco-hud').append(worldDock);
  const old=$('eco-profile');
  old.dataset.action='social-profile';old.setAttribute('aria-label','Профиль игрока');
  // The bank and the upgrades share one compact group beside the wallet.
  const bank=$('eco-gems'),quick=$('eco-quick-economy');
  const label=document.createElement('span'),balance=document.createElement('span');
  label.className='quick-bank-label';label.textContent='Банк';
  balance.className='quick-bank-balance';balance.append(...bank.children);
  bank.dataset.action='nav-bank';bank.replaceChildren(label,balance);
  quick.prepend(bank);quick.hidden=false;
  // Move the existing spell palette control, preserving its game-owned hooks.
  const template=document.querySelector('.controls [data-action="palette"]');
  app.querySelectorAll('.controls [data-hud-icon],.topbar [data-action="book"] [data-hud-icon]').forEach(icon=>delete icon.dataset.hudIcon);
  const spellHud=template.cloneNode(true);
  for(const node of spellHud.querySelectorAll('[id]')){
    const original=template.querySelector('#'+node.id);
    original.removeAttribute('id');
  }
  spellHud.className='online-spell-toggle';spellHud.hidden=true;$('eco-hud').append(spellHud);
  fitOnlineKeyboard(app,modal);
}

if(storyAccount&&/(?:^|[&#])(?:access_token|error_description)=/.test(location.hash)){
  const failed=new URLSearchParams(location.hash.slice(1)).has('error_description');
  params.set('old-account','1');
  history.replaceState(null,'',location.pathname+location.search);
  storyStatus=failed?'Не получилось подтвердить почту старого аккаунта. Можно продолжить как гость.':'Почта подтверждена. Выбери «Вход старого аккаунта по почте».';
}
const taleKey=(owner=storyOwner)=>SAVE_KEY+slot+(owner?'.account.'+owner:'');
const apiaryKey='koldovstvo.apiary.paused'+ledgerSuffix;
let apiaryPaused=false;
try{apiaryPaused=localStorage.getItem(apiaryKey)==='1';}catch{}
function trackApiary(active){
  apiaryPaused=!active;
  if(newVillage())setMode(active?'story':'roam',false);
  try{localStorage.setItem(apiaryKey,active?'0':'1');}catch{}
  if(active&&!settings.questVisible){settings.questVisible=true;saveSettings();}
  render();
}
let backupChecked=false;
const storage={
  getItem:k=>localStorage.getItem(k+ledgerSuffix),
  setItem(k,v){
    if(trial7&&k===SAVE_KEY){
      const backup=SAVE_KEY+'.pre-familiar-v1'+ledgerSuffix;
      if(!backupChecked && localStorage.getItem(backup)===null){
        const previous=localStorage.getItem(k+ledgerSuffix);
        let updated=false;
        try{updated=JSON.parse(previous)?.familiarRevision===1}catch{ /* Preserve unparseable old saves too. */ }
        if(previous!==null && !updated)localStorage.setItem(backup,previous);
      }
      backupChecked=true;
      // This metadata distinguishes new ledgers from older raw saves;
      // the reducer's state schema, events and slot stay the same.
      v=JSON.stringify({...JSON.parse(v),familiarRevision:1});
    }
    const previous=localStorage.getItem(k+ledgerSuffix);
    localStorage.setItem(k+ledgerSuffix,v);
    if(storySync&&k===SAVE_KEY&&previous!==v){
      try{if(JSON.parse(previous||'{}').history?.length!==JSON.parse(v).history?.length)storySync.changed();}
      catch{storySync.changed();}
    }
  },
  removeItem:k=>localStorage.removeItem(k+ledgerSuffix),
};
// Following the new-profile link from a blank landing screen must not
// create (or overwrite) the regular user's save.
const persist=()=> (!trialProfile && state.stage==='select') || saveState(state,storage);
let state=loadState(storage), world, near=null, position=null, chosen=state.hero||'witch', cutscene=null,catLine=0,cutsceneReplay=false;
let placing=false,palette=false,spell=null, panel=null,panelData=null, toastTimer,settings={music:true,questVisible:true,guideVisible:false};
let hintSubject=null,appliedGuide;
try{settings={...settings,...JSON.parse(localStorage.getItem(settingsKey)||'{}')}}catch{}
settings.guideVisible=settings.guideVisible===true;
settings.questVisible=settings.questVisible!==false;
settings.investmentVisible=trial7 ? (settings.investmentVisible ?? !!(settings.saving||settings.expSaving)) : settings.investmentVisible!==false;
if(trial7)Object.assign(settings,audioSettings(settings));
const sound=trial7?createEstateAudio(settings):null;
const bgm=trial7?null:new Audio('./next/audio/home.mp3');
if(bgm){bgm.loop=true;bgm.volume=.28;bgm.preload='none';}
let currentCue=null,stepAt=0;
function playMusic(){
  if(sound){currentCue=audioCue(state,position,currentCue,cutsceneReplay);sound.setCue(currentCue);}
  else if(settings.music&&state.stage!=='select'&&!document.hidden)bgm.play().catch(()=>{});
}
function playAction(action,before,after){
  const cue=actionSound(action,before,after);
  if(cue)sound?.play(cue);
}
function audioOptions(){
  const slider=(title,key)=>`<label class="audio-volume"><span>${title}</span><input type="range" min="0" max="100" step="5" aria-label="${title}" data-audio-volume="${key}" value="${settings[key]}"><b>${settings[key]}%</b></label>`;
  return `<div class="journal-options audio-options" role="group" aria-label="Звук">${optionSwitch('Музыка','music',settings.music)}${slider('Громкость музыки','musicVolume')}${optionSwitch('Звуки игры','effects',settings.effects)}${slider('Громкость звуков','effectsVolume')}</div>`;
}
function saveSettings(){try{localStorage.setItem(settingsKey,JSON.stringify(settings))}catch{}}
function enterFree(){
  if(!state.free && ['away','returned'].includes(state.bird)){
    // A previous build cannot replay FREE_START. Keep the matching original
    // slot intact for rollback without rewriting or mixing the two profiles.
    try{
      const backup=SAVE_KEY+'.pre-free-v1';
      if(storage.getItem(backup)===null){
        const original=storage.getItem(SAVE_KEY);
        if(original)storage.setItem(backup,original);
      }
    }catch{ /* restricted local storage: runtime state still works */ }
    const migrated=reduce(state,{type:'FREE_START',id:storyProfile?journey:undefined,now:Math.max(state.now,Date.now())});
    if(migrated.ok)state=migrated.state;
  }
  if(trial7 && state.free?.adventure && !state.free.expansion){
    // A byte-for-byte recovery copy of the previously playable profile;
    // a first-ever completion of the prologue has no old free save.
    try{
      const path=SAVE_KEY+'.pre-expansion-v1';
      const original=storage.getItem(SAVE_KEY);
      const old=original&&JSON.parse(original);
      if(old?.history?.some(e=>e.type==='FREE_START') &&
        !old.history.some(e=>e.type==='EXPANSION_START') && storage.getItem(path)===null)storage.setItem(path,original);
    }catch{ /* no change to unrelated slots or stored recovery copies */ }
    const expanded=reduce(state,{type:'EXPANSION_START',now:Math.max(state.now,Date.now())});
    if(expanded.ok)state=expanded.state;
  }
}
enterFree();
persist();
funnel?.open(state.hero);funnel?.observe(state);

const btn=(label,action,opts={})=>`<button type="button" class="${opts.secondary?'secondary':'primary'}" data-action="${action}" ${opts.event?eventAttrs(opts.event):''} ${opts.disabled?'disabled':''}>${label}</button>`;
const actions=(...buttons)=>`<div class="actions">${buttons.join('')}</div>`;
const img=(file,alt='')=>`<img src="${file}" alt="${alt}" draggable="false">`;
const itemIcon=key=>key===WATER_ITEM?WATER_LILY_ART:
  expItem(key)?.icon?iconFile(expItem(key).icon):SPRITE+(ITEM[key]?.[1]||'icon_bundle.webp');
const itemImg=key=>img(itemIcon(key),'');
const coin=(n)=>`<span>${img(SPRITE+'icon_coin.webp')} ${money(n)}</span>`;
const gems=(n)=>`<span>${img(SPRITE+'icon_sapphire.webp')} ${n} ${n%100>=11&&n%100<=14?'сапфиров':n%10===1?'сапфир':n%10>=2&&n%10<=4?'сапфира':'сапфиров'}</span>`;
const reward=(...values)=>`<div class="reward-line">${values.filter(Boolean).join(' · ')}</div>`;
const note=text=>`<div class="notice">${text}</div>`;
const row=(label,value,extra='')=>`<div class="stat-row"><span>${label}</span><b class="${extra}">${value}</b></div>`;
const stats=(...rows)=>`<div class="stat-list">${rows.join('')}</div>`;
const owned=(key,count)=>Math.min(state.inventory[key]||0,count);
const enough=needs=>Object.entries(needs).every(([k,n])=>(state.inventory[k]||0)>=n);
const name=key=>key===WATER_ITEM?'Кувшинка':ITEM[key]?.[0]||expItem(key)?.title||key;
const actor=()=>state.hero==='warlock'?'Колдун':'Ведьма';
const heroFile=(which=state.hero||chosen)=>HERO+(which==='warlock'?'warlock':'hero')+'_down.webp';
const portraitFile=id=>'./assets/economy/ui/portrait-'+id+'.webp';
const seconds=ms=>Math.round(ms/1000)+' с';
const roman=n=>['','I','II','III','IV','V'][n]||'I';
const clock=ms=>`${Math.floor(Math.max(0,Math.ceil(ms/1000))/60)}:${String(Math.max(0,Math.ceil(ms/1000))%60).padStart(2,'0')}`;
const validNow=()=>Math.max(state.now,Date.now());
const order=()=>getOrder(state);
const playing=()=>!['select','expulsion'].includes(state.stage);
const art=(key)=>ART+key+'.webp';
const oldPot=()=>art('pot-old'),goodPot=()=>art(state.potLevel===2?'pot-upgrade':'pot-good');
function toast(message,warn=false,portrait=''){
  if(!message)return;
  if(warn&&panel){
    const sheet=modal.querySelector('.sheet');if(sheet){let e=sheet.querySelector('.modal-notice');
      if(!e){e=document.createElement('div');e.className='modal-notice';e.setAttribute('role','alert');(sheet.querySelector('.actions')||sheet.lastElementChild).before(e);}
      e.textContent=message;e.scrollIntoView({block:'nearest'});return;}
  }
  const el=$('eco-toast');el.textContent=message;el.classList.toggle('warn',warn);el.hidden=false;clearTimeout(toastTimer);
  if(portrait)el.insertAdjacentHTML('afterbegin',portraitMarkup(portrait,'portrait-toast'));
  toastTimer=setTimeout(()=>{el.hidden=true;},portrait?Math.max(4000,Math.min(10000,message.length*62)):
    trial7?Math.max(1650,Math.min(5200,message.length*48)):3600);
}
function requiredSpell(id){
  if(state.free){
    if(id==='seal')return sealSpell(state);
    if(id==='spring'&&!state.springOpen)return 'fire';
    if(id==='trail'&&!state.trailOpen)return 'telekinesis';
    const node=freeSource(state,id);
    if(node)return node.ready?node.spell:null;
  }
  if(id==='hearth'&&state.stage==='repair'&&state.hearthRepaired&&!state.hearthLit)return 'fire';
  if(id==='log'&&!state.logMoved&&state.potLevel)return 'telekinesis';
  if(id==='trail'&&state.stage==='trail')return 'telekinesis';
  if(id==='lantern'&&state.stage==='deliver')return 'fire';
  if(id?.startsWith('resin')&&state.trailOpen)return 'fire';
  return null;
}
// A nearby ritual attunes the hand temporarily. Walking away restores
// the spell the player was using elsewhere; ordinary magic stays manual.
const ritualSpell=()=>(!exploring()||flight?.active()&&state.seal?.waxRead)&&position?.atShrine&&!placing&&springGuide(state)?.spell;
function drawSpells(goal=getGoal(state)){
  const needed=!exploring()&&requiredSpell(goal.target);
  const selected=ritualSpell()||spell;
  const el=$('eco-spells');
  const html=Object.entries(SPELL).filter(([id])=>state.magic[id]>0||id==='fire'||id==='telekinesis').map(([id,[label,file]])=>`<button class="medal spell-button${selected===id?' selected':''}${needed===id&&!selected?' suggested':''}" type="button" data-action="spell-${id}" aria-label="${label} ${roman(state.magic[id])}" aria-pressed="${selected===id}" >${img(file)}<span>${label} ${roman(state.magic[id])}</span></button>`).join('');
  if(el.dataset.markup!==html){
    el.innerHTML=html+'<button type="button" class="medal spell-button" data-action="grimoire">'+img('./assets/v2/ui/ui_icon_grimoire.webp')+'<span>Гримуар</span></button>';
    el.dataset.markup=html;
  }
  el.hidden=!palette;
  const toggle=document.querySelector(onlineNav?'.online-spell-toggle':'[data-action="palette"]');
  setAttr(toggle,'aria-expanded',String(palette));
  toggle.classList.toggle('selected',!!selected);
  const icon=selected?SPELL[selected][1]:'./assets/v2/ui/ui_tab_hero.webp';
  if($('eco-spell-icon').getAttribute('src')!==icon)$('eco-spell-icon').src=icon;
  setLabel($('eco-spell-label'),selected?SPELL[selected][0]:'Магия');
}
function loadVisibleIcons(root){
  for(const icon of root.querySelectorAll('img[data-hud-icon]')){
    if(icon.closest('[hidden]')||icon.closest('[data-early] [data-destination="community"]'))continue;
    icon.src=icon.dataset.hudIcon;
    delete icon.dataset.hudIcon;
  }
}
function drawContext(goal){
  const local=state.free?.expansion?.scene;
  if(local){
    const target=position?.scene===local&&!position.sceneLoading&&position.sceneTarget;
    const label=target==='scene-exit'?({swamp:'В лес',chamber:'К мельнице',station:'На тракт',town:'На тракт'}[local]||'В деревню'):
      target==='passage-station'?'На станцию':target==='passage-town'?'В городок':
      target==='passage-chamber'?'В комнату':target==='passage-swamp'?'На болота':
      target==='herbalist'?'Травница':target==='treesap'&&expansion.lifeRestoreReady()?'Жизнь II':
      regionalLabel(target,state);
    $('eco-context').hidden=!label||!!panel||palette||!playing();
    setLabel($('eco-interact-label'),label);
    loadVisibleIcons($('eco-context'));
    setAttr($('eco-guide'),'aria-label','Подсказка Уголька');
    return;
  }
  goal??=getGoal(state);
  const id=near;
  const contextual=$('eco-context');contextual.hidden=palette||(id==='shrine' && position?.atShrine && state.free?.adventure?.started)||!playing()||!id||!!panel||placing||state.stage==='place'||(tutorial()&&settings.questVisible&&id!==goal.target&&id!=='cat');
  if(!contextual.hidden){
    const need=requiredSpell(id),node=freeSource(state,id,validNow()),label=node?.remainingMs?'Когда снова?':need?(spell===need?'Применить':'Магия'):({'trade-road':'На тракт','late-shop':'Лавка','trade-log':'Грибница','trade-still':'Куб','trade-annex':'Амбар','trade-hive':'Опылители',shrine:'Родник','fox-cache':'Открыть',[CACHE2_TARGET]:'Открыть',[WATER_TARGET]:'Заводь',kapel:state.free?.adventure?.claimed?'Капель':'Чутьё',cat:'Поговорить',bellows:'Мехи',cobweb:'Снять',rubbish:'Разобрать',broom:'Подмести',bed:'Грядка','bed-site':'Грядка','house-chest':'Сундук','veda-garden':'В сад',mill:'К мельнице',chamber:'В комнату','forest-gate':'В лес','swamp-gate':'На болота',familiar:'Фамильяр',greenhouse:'Теплица',runeBed:'Рунная грядка',bed2:'Грядка II',bed3:'Грядка III',hearth:state.free?'Улучшения':'Печка',goran:state.stage==='heal'?'Помочь':'Горан',cauldron:'Котёл',board:'Заказы'}[id]||(node?.ready||/^(wood|stone|herb|mushroom)/.test(id)?'Собрать':'Действовать'));
    setLabel($('eco-interact-label'),label);
    loadVisibleIcons(contextual);
  }
  setAttr($('eco-guide'),'aria-label',goal.apiary?goal.title+'. '+goal.cta:exploring()?'Подсказка Уголька':near===goal.target?'Взаимодействовать с целью':'К цели');
}
const tutorial=()=>!flight?.active()&&state.bird==='injured'&&!state.free&&['cleanup','repair','goran','first','heal'].includes(state.stage);
const exploring=()=>trial7&&state.bird!=='injured';
const showGuide=()=>!exploring()&&settings.guideVisible;
// Keep the ledger's destination, and use the same instruction in the
// journal and on the map. A save resumes at exactly the pending step.
function screenGoal(view=expView(state,validNow()),g=getGoal(state)){
  const id=g.target;
  if(state.free)return expansion.displaySceneGoal(view)||free.screenGoal(g,view);
  if(!tutorial())return g;
  const say=(title,detail)=>({...g,title,detail});
  if(state.stage==='cleanup'&&state.hook)return say('Найди обруч для котла','В куче досок что-то блестит. Малиновка ждёт.');
  if(state.stage==='cleanup')return say(g.detail,{
    cobweb:'Нажми на паутину над котлом.',
    rubbish:'В куче досок что-то блестит.',
    broom:'Возьми метлу у стены.',
  }[id]);
  if(state.stage==='repair'){
    if(id.startsWith('wood'))return say('Собери дрова',state.hearthLit?'Ещё одна связка нужна для котла.':'Для печки нужна связка дров.');
    if(id.startsWith('stone'))return say('Собери камни для печки','Камни: '+state.inventory.stone+' из 2');
    if(id==='hearth')return state.hearthRepaired
      ?say('Зажги печку','Коснись печки и примени Огонь.')
      :state.hook?say('Растопи печку','Сложи дрова в печку.'):say('Почини печку','Коснись печки. Всё для ремонта есть.');
    if(id==='cauldron')return say('Почини котёл',state.hook?'Закрепи обруч, и можно варить настой.':'Закрепи медный обруч над огнём.');
  }
  if(state.stage==='goran')return say('Поговори с Гораном','Охотник принёс раненую малиновку.');
  if(state.stage==='heal')return say('Дай малиновке настой','Вернись к Горану у крыльца.');
  if(id.startsWith('herb'))return say('Сорви лунную траву','Первый ингредиент настоя для малиновки.');
  if(id==='log')return say('Подними бревно','Под ним гриб. Примени Телекинез.');
  if(id.startsWith('mushroom'))return say('Собери лесной гриб','Последний ингредиент для настоя.');
  if(id==='cauldron'&&!state.brewing)return say('Свари настой для малиновки',g.detail);
  if(state.brewing&&state.brewing.readyAt<=state.now)return say('Настой готов','Забери его из котла.');
  return g;
}
function drawHUD(){
  // Don't build the spell palette or fetch any in-game HUD art behind the picker.
  if(!free||state.stage==='select'){$('eco-hud').hidden=true;return;}
  const now=validNow(),goal=getGoal(state),view=expView(state,now),g=screenGoal(view,goal);
  if(hintSubject&&!sameHint(g))dismissHint();
  // Until the robin is saved the first screen shows the world, the goal and coins only.
  if(trial7)$('eco-app').toggleAttribute('data-early',state.stage!=='free');
  if(trial7){
    const sky=skyClock(state,now);
    setLabel($('eco-phase'),sky.label);
    world?.setLight(sky.tone);
    const app=$('eco-app'), available=!!state.free, prelude=!available&&!state.hearthRepaired;
    if(view?.scene){if(app.dataset.scene!==view.scene)app.dataset.scene=view.scene;}
    else if(app.dataset.scene)delete app.dataset.scene;
    const mark=$('eco-guide').querySelector('.quest-flourish'),symbol=g.apiary?String(g.num):exploring()?'?':'✦';
    if(mark.textContent!==symbol)mark.textContent=symbol;
    app.classList.toggle('is-exploring',exploring());
    app.classList.toggle('is-prelude',prelude);
    app.classList.toggle('is-learning',!available&&!prelude);
    for(const id of ['village','homestead'])document.querySelector('.dock[data-action="'+id+'"]').hidden=!available;
    for(const id of ['bag','palette'])document.querySelector('.dock[data-action="'+id+'"]').hidden=prelude;
    $('eco-profile').disabled=prelude&&!onlineNav;
    if(onlineNav)document.querySelector('.online-spell-toggle').hidden=prelude;
    const companion=$('eco-companion'), pet=view?.familiar?.active;
    companion.hidden=!pet||(pet==='kapel'&&!state.free.adventure.claimed);
    if(pet&&companion.dataset.pet!==pet){
      const name=FAMILIARS[pet].title;
      companion.dataset.pet=pet;
      companion.setAttribute('aria-label',name+' · Фамильяры');
      companion.querySelector('img').src=petImage(pet);
      companion.querySelector('span').textContent=({owl:'Сова',salamander:'Спутник',griffin:'Грифон',dragon:'Дракон',hedgehog:'Ёж',moth:'Мотылёк',magpie:'Сорока',hare:'Заяц'})[pet]||name;
    }
  }
  if(trial7)$('eco-app').classList.toggle('at-shrine',!!(position?.atShrine && state.free?.adventure?.started && !state.free.adventure.fox));
  const hud=$('eco-hud');
  hud.hidden=!world?.isReady()||!playing()||cutsceneReplay;
  const viewMode=villageMode(),room=!hud.hidden&&!placing&&!palette&&!spell;
  const follow=!viewMode||viewMode==='story';
  const guided=flight?.update(follow&&!hud.hidden&&(emberGame()||state.seal?.waxRead)&&!flightOff&&settings.questVisible&&!placing&&!palette&&!spell,position?.atShrine);
  if($('eco-avatar').getAttribute('src')!==heroFile())$('eco-avatar').src=heroFile();
  setLabel($('eco-coins'),String(state.coins));setLabel($('eco-sapphires'),String(state.sapphires));
  const {level,nextXP}=freeLevel(state);
  setLabel($('eco-level'),'Ур. '+level);setLabel($('eco-xp'),state.xp+'/'+nextXP);
  const bank=trial7&&bankReady(state);
  $('eco-gems').disabled=!onlineNav&&(trial7?!bank:!state.free);
  setAttr($('eco-gems'),'aria-label',(onlineNav||bank?'Банк · ':state.free?'Лавка · ':'')+state.sapphires+' сапфиров');
  if(trial7)setAttr($('eco-gems'),'title',bank?'Банк сапфиров · без оплаты':'Банк откроется после спасения малиновки');
  setAttr($('eco-xp-bar').parentElement,'aria-valuemax',String(nextXP));
  const prog=state.xp;$('eco-xp-bar').style.width=100*prog/nextXP+'%';setAttr($('eco-xp-bar').parentElement,'aria-valuenow',String(prog));
  setLabel($('eco-goal-title'),g.title);setLabel($('eco-goal-detail'),g.detail);
  $('eco-quest-banner').classList.toggle('pv-tracking',!!g.apiary);
  world?.setFirstFlight(!!guided);
  world?.setApiaryFocus(follow&&!guided&&settings.questVisible?g.apiary:null);
  const scene=follow&&!guided&&trial7&&settings.questVisible&&room?g.apiary:null;
  yard?.update(scene);
  roam?.update(!!(room&&viewMode&&viewMode!=='all'&&!scene&&!guided),!!(room&&viewMode==='all'));
  if(g.apiary){
    $('eco-guide').removeAttribute('aria-controls');$('eco-guide').removeAttribute('aria-expanded');
    setAttr($('eco-guide'),'title',g.cta);
    setAttr($('eco-guide'),'aria-describedby','eco-goal-detail');
  }else if(exploring()){
    setAttr($('eco-guide'),'aria-controls','eco-explore-hint');
    setAttr($('eco-guide'),'aria-expanded',String(!!hintSubject&&!hintSubject.withinJournal));
    setAttr($('eco-guide'),'aria-describedby','eco-goal-title eco-goal-detail');
    setAttr($('eco-guide'),'title','Подсказка Уголька');
  }else{
    $('eco-guide').removeAttribute('aria-controls');$('eco-guide').removeAttribute('aria-expanded');
    $('eco-guide').removeAttribute('aria-describedby');$('eco-guide').removeAttribute('title');
  }
  $('eco-quest-banner').hidden=!settings.questVisible;
  $('eco-quest-banner').classList.toggle('tutorial',tutorial());
  free.drawInvestment(placing);
  if(panel==='book'){
    const detail=$('eco-journal-detail');
    if(detail&&detail.textContent!==g.detail)detail.textContent=g.detail;
  }
  document.querySelector('.menu-button')?.classList.toggle('has-daily',playing()&&(!trial7||!!state.free)&&dailyStatus(state,validNow()).claimable);
  drawWork();drawSpells(goal);drawContext(goal);
  renderOnlineBadges();
  if(!hud.hidden)loadVisibleIcons(hud);
}
function springControl(){
  const pet=!state.free?.expansion&&familiarHUD(state,validNow());
  if(pet)return pet;
  const a=springGuide(state,exploring());
  if(state.free?.expansion&&(state.free.expansion.scene||!a||a.claimed||!position?.atShrine&&!a.fox))return '';
  if(exploring()&&!(a?.stage==='sense'&&position?.atShrine))return '';
  if(!a?.link || (!settings.questVisible && !position?.atShrine && !a.fox))return '';
  const help=a.spell && position?.atShrine;
  const key=exploring()?'fox-sense':help?'spring-hint':a.action;
  const label=help?'Подсказка':a.stage==='cache'?(near==='fox-cache'?'Открыть':'Тайник')
    :a.fox?'Чутьё':a.stage==='awaken'?'Пробудить':'Родник';
  const picture=help?'cat':a.fox?'spring/fox-sit':a.spell?'spring/moon':'spring/sleep';
  const title=help?'Подсказка Уголька':a.link;
  return `<button class="spring-control" type="button" data-action="${key}" aria-label="${title}">${img(art(picture))}${label}</button>`;
}
function workTasks(){
  if(!state.free)return [];
  // The HUD only needs the latest timers, not every candidate planting
  // option, resource check and growth forecast at each plot.
  const {economy,trade:shop,regional:road,forestRegion:forest,swampRegion:swamp}=state.free.expansion||{};
  const plots=economy?.plots;
  const timer=at=>at?{readyAt:at}:null;
  return [['cauldron','Котёл',state.brewing],['bed','Грядка',state.crop],
    ['bed2','Грядка II',plots?.bed2?.crop],['bed3','Грядка III',plots?.bed3?.crop],
    ['runeBed','Рунная грядка',plots?.runeBed?.crop],['bed','Рассада I',plots?.seedA?.crop],
    ['bed','Рассада II',plots?.seedB?.crop],['greenhouse','Лоток',plots?.glassTray?.crop],
    ['greenhouse','Теплица',plots?.greenhouse?.crop],['trade-log','Грибница',timer(shop?.logAt)],
    ['trade-still','Куб',timer(shop?.distill?.[0]?.at)],['trade-still','Погреб',timer(shop?.cellarAt)],
    ['late-line','Сборщик',timer(shop?.routeAt)],['late-line','Смена',timer(shop?.line?.at)],
    ['reg-brew','Масло',timer(road?.brew?.at)],['reg-plot','Мята',timer(road?.crop?.at)],
    ['reg-stock','Возчик',timer(road?.cargo?.at)],['forest-brew','Лак',timer(forest?.brew?.at)],
    ['forest-plot','Корень',timer(forest?.crop?.at)],['forest-plot2','Корень II',timer(forest?.crop2?.at)],
    ['forest-stock','Возчик',timer(forest?.cargo?.at)],['swamp-brew','Воск',timer(swamp?.brew?.at)],
    ['swamp-plot','Камыш',timer(swamp?.crop?.at)],['swamp-stock','Возчик',timer(swamp?.cargo?.at)]].filter(([, ,t])=>t?.readyAt!=null);
}
function drawWork(){
  const el=$('eco-work');
  document.querySelector('.dock[data-action="village"]').classList.toggle('has-order',
    !!state.free&&freeBoard(state).some(o=>o.accepted&&o.ready));
  // One work cue leaves the middle of the trail clear for the physical
  // exit. All timers are listed in the journal and keep running off-site.
  const queue=workTasks().sort((a,b)=>a[2].readyAt-b[2].readyAt);
  const control=springControl();
  const tasks=trial7?(control?[]:queue.slice(0,1)):queue;
  const stamp=placing?'placing':tasks.map(([id,title])=>id+'-'+title+'-'+queue.length).join(':')+control;
  el.hidden=!stamp||palette;
  if(el.dataset.tasks!==stamp){
    el.dataset.tasks=stamp;
    el.innerHTML=placing?'<button type="button" data-action="cancel-place">Выбери участок · Отмена ×</button>':
      tasks.map(([id,title])=>`<button type="button" data-action="${id==='late-line'?id:'walk-'+id}">${title} <b></b>${trial7&&queue.length>1?'<small>+'+(queue.length-1)+'</small>':''}</button>`).join('')+control;
  }
  if(!placing)tasks.forEach(([, ,t],i)=>{
    const left=t.readyAt-validNow(), b=el.children[i].firstElementChild;
    const value=left>0?clock(left):'Готово';
    if(b.textContent!==value)b.textContent=value;
    b.parentElement.classList.toggle('ready',left<=0);
  });
}
function renderWorld(){
  const goal=state.free?.adventure?screenGoal():getGoal(state);
  world?.setTutorialVisible(trial7?tutorial():settings.questVisible&&tutorial());
  if(world&&showGuide()!==appliedGuide){appliedGuide=showGuide();world.setGuideVisible(appliedGuide);}
  world?.render(state,exploring()?{}:goal);world?.setSpell(ritualSpell()||spell);world?.setPlacement((placing||state.stage==='place')&&!panel);world?.setPaused(!playing()||!!panel||cutsceneReplay);
}
function render(){
  if(!world&&!worldRequest&&state.stage!=='select')startWorld();
  drawHUD();
  if(world)renderWorld();
  if(sound)playMusic();
}
function dispatch(action,{keep=false,silent=false,receipt}={}){
  const before=state;const result=reduce(state,{...action,now:validNow()});
  if(!result.ok){toast(result.message,true);return false;}
  state=result.state;
  if(hintSubject)dismissHint();
  if(action.type==='HEAL')enterFree();
  if(newVillage()&&state.free){
    const a=action;
    if(a.type==='HEAL'||a.type==='FREE_SELL'||a.type==='FOX_CACHE'||
      a.type==='SEAL'&&(a.id==='swarm'&&a.spell==='telekinesis'||a.id==='wax-sale'||a.id==='deed'&&a.target==='0'&&
        ((a.step==='25'&&(state.coins<45||!state.inventory.resin))||(a.step==='10'&&!villageReady(state)))))
      setMode('roam',false);
  }
  if(state.bed)placing=false;
  playAction(action,before,state);
  if(!persist())toast('Не удалось сохранить игру. Прогресс этой сессии останется до закрытия страницы.',true);
  funnel?.observe(state);
  if(before.stage!==state.stage||action.type==='EXP_WALK')near=null;
  if(action.type==='EXP_WALK'){
    clearTimeout(toastTimer);$('eco-toast').hidden=true;
    spell=null;palette=false;placing=false;
  }
  if(!keep)closeSheet(false);
  render();
  if(newVillage()&&villageMode()==='roam'){
    if(action.type==='HEAL')roam?.tell('Горан дал 20 монет. Здесь можно колдовать, брать заказы или просто гулять.',3800);
    if(action.type==='FREE_SELL')roam?.tell('Заказ выполнен. +'+(state.coins-before.coins)+' монет. Теперь решай, во что вложить заработок.');
    if(action.type==='SEAL'&&action.id==='swarm'&&state.seal.swarm==='paid')roam?.tell('Рой спасён. Тихон заплатил 20 монет и отдал смолу. На что потратишь?');
    if(action.type==='SEAL'&&action.id==='deed'&&action.step==='10')roam?.tell('Тихон ищет напарника. Хватит одного улучшения на выбор — хозяйство или магия.',6500);
    if(action.type==='SEAL'&&action.id==='wax-sale')roam?.tell('За первый мёд ты получил 32 монеты. Ася хочет в ученицы. На обучение нужно 60.');
  }
  if(action.type==='EXP_WALK'&&action.target!=='village'&&!before.free.expansion[action.target]?.entered&&!before.free.expansion.late?.[action.target]?.entered){
    const q=expView(state,validNow())?.scenes?.[action.target];
    if(q?.intro&&q.intro!==q.detail)toast(q.intro);
  }else if(!silent)toast(result.message,false,portraitFor(action));
  receipt?.(result.message);
  return true;
}
function closeSheet(renderAgain=true){
  if(!panel)return;
  if(panel==='social'){socialHall?.destroy();socialSelection++;socialBack=null;}
  if(hintSubject?.withinJournal)dismissHint();
  panel=null;panelData=null;world?.setPaused(!playing());
  world?.setPlacement(placing||state.stage==='place');drawContext();
  if(renderAgain){drawHUD();renderWorld();}
  sheets.hide();
}
function sheet(kind,title,sub,content,{portrait=null,data=null,focus=true}={}){
  if(panel==='social'&&kind!=='social'){socialHall?.destroy();socialSelection++;socialBack=null;}
  if(hintSubject)dismissHint();
  if(palette){palette=false;drawSpells();drawWork();}
  panel=kind;panelData=data;
  const navSection=onlineNav&&{
    menu:'more',settings:'more',help:'more',book:'journal',village:'journal','journal-orders':'journal',bag:'bag',
    social:({profile:null,chat:'community',mail:'community',rank:'more',coven:'more',contract:'journal'}[data?.kind]??''),
    'story-profile':'community',premium:'', 'ruble-offer':'','bank-locked':'',
  }[kind];
  const full=onlineNav&&navSection!==undefined;
  const pill=full&&kind!=='premium'&&kind!=='bank-locked'?bankPill(state.sapphires):'';
  const close=full?`<button class="sheet-close" type="button" data-action="${kind==='social'&&socialBack?'social-back':kind==='journal-orders'?'book':['settings','help'].includes(kind)?'menu':kind==='ruble-offer'?'ruble-back':'close'}" aria-label="${(kind==='social'&&socialBack)||['journal-orders','settings','help','ruble-offer'].includes(kind)?'Назад':'Закрыть'}"><i aria-hidden="true"></i></button>`:
    '<button class="sheet-close" type="button" data-action="close" aria-label="Закрыть">×</button>';
  sheets.show(kind,`<section class="sheet${full?' online-section':''}" role="dialog" aria-modal="true" aria-label="${title}">
      ${full?'':close}<header class="sheet-head">${full?close:''}${!full&&portrait?portraitMarkup(portrait):''}<div><h2>${title}</h2>${sub?`<p class="sub">${sub}</p>`:''}</div>${pill}</header>
      <div class="sheet-body">${content}</div>${full?dockMarkup(navSection):''}</section>`,focus);
  if(full)renderOnlineBadges(true);
  if(tutorial()&&settings.questVisible){
    // Only the next action. No prompts on optional bonuses, no highlighted
    // controls until a waiting brew is ready for collection.
    const g=getGoal(state),toPress={
      clean:data===g.target?'clean':null,repair:data===g.target?'repair':null,
      'magic-hint':data?.target===g.target?'hint-'+data?.need:null,
      goran:'goran',heal:'heal',
      recipe:g.target==='cauldron'?(state.brewing?'collect':(['add-herb','add-mushroom','brew'][state.brew.length])):null,
    }[kind];
    if(toPress)modal.querySelector('[data-action="'+toPress+'"]')?.classList.add('tutorial-action');
  }
  world?.setPaused(true);world?.setPlacement(false);drawContext();
  if(kind==='recipe'||kind==='brew-rush'){
    if(heatFrame)cancelAnimationFrame(heatFrame);
    animateHeat();
  }
}
function newVillage(){return trial7&&state.history[0]?.id==='paths1';}
function emberGame(){return newVillage()||trial7&&state.history[0]?.id==='ember1';}
function villageMode(){
  if(!newVillage()||!state.free?.expansion||state.free.expansion.scene)return null;
  return settings.visitStart===state.history[0].now?settings.visitMode||'roam':'roam';
}
function setMode(mode,redraw=true){
  if(!newVillage())return;
  settings.visitStart=state.history[0].now;settings.visitMode=mode;
  if(mode==='story'){
    apiaryPaused=false;settings.questVisible=true;
    try{localStorage.setItem(apiaryKey,'0');}catch{}
  }
  saveSettings();
  if(redraw)render();
}
async function startOpening(){
  if(!trial7||params.get('opening')==='classic')return showSelection();
  const {thaw}=await import('./thaw.js');
  if(state.stage!=='select')return;
  thaw(intro,{heroFile,account:storyAccount,classic:showSelection,sound,begin(hero){
    if(!dispatch({type:'SELECT',hero,id:'paths1'},{silent:true}))return;
    endIntro();
  }});
}
function showSelection(){
  cutscene?.cancel();cutscene=null;cutsceneReplay=false;
  intro.hidden=false;intro.className='intro-screen choose';world?.setPaused(true);drawHUD();
  intro.innerHTML=`<div class="intro-title"><div class="moon">☽</div><h1>Колдовство</h1><div class="ornament">ПЕЧАТЬ ВЛАСТИ</div><h2>Выберите героя</h2></div>
    <div class="hero-choices">${['witch','warlock'].map(id=>`<button type="button" class="hero-choice ${chosen===id?'active':''}" aria-pressed="${chosen===id}" data-action="choose-${id}">${img(heroFile(id))}<strong>${id==='witch'?'Ведьма':'Колдун'}</strong></button>`).join('')}</div>
    <div class="intro-start"><p>Одна судьба. Свой путь.</p>${btn('Начать историю','start-story')}${storyAccount?'<button type="button" class="slot-return" data-action="story-profile">Уже играли? Войти</button>':trialProfile?'<button type="button" class="slot-return" data-action="trial-profile">'+(trial7?'Старое сохранение':'Вернуться к своей игре')+'</button>':
      '<button type="button" class="slot-return" data-action="trial7-profile">'+trial7Label+'</button>'}</div>`;
}
function showExile(replay=false){
  cutscene?.cancel();
  cutsceneReplay=replay;
  intro.hidden=false;intro.className='intro-screen eco-cinematic';world?.setPaused(true);drawHUD();
  cutscene=playExpulsion(intro,state.hero,replay,endIntro,storyProfile,trial7);if(sound)playMusic();
}
function endIntro(){
  cutscene?.cancel();cutscene=null;
  if(cutsceneReplay){cutsceneReplay=false;intro.hidden=true;intro.replaceChildren();world?.setPaused(false);render();return;}
  if(!dispatch({type:'INTRO',step:OPENING},{silent:emberGame()}))return;
  if(emberGame()){
    const enter=()=>{
      if(!emberGame()||!world?.isReady())return;
      intro.hidden=true;intro.replaceChildren();world.setPaused(false);playMusic();render();
    };
    if(world?.isReady())enter();
    else worldRequest?.then(()=>world?.loaded).then(enter).catch(()=>showSelection());
    return;
  }
  intro.hidden=true;intro.replaceChildren();world?.setPaused(false);playMusic();render();
  if(state.hook)knockSheet();
  else toast('Уголёк: «Я бы и сам снял паутину. Но к лапам липнет!»');
}
// The new opening: the hunter knocks before the first chore, so every
// repair in the hut has a reason. The mark on the feather starts the mystery.
let knockPending=false;
function knockSheet(){
  // Three short beats: who asks, the mystery, the first task. Everything else
  // is said later in the hut, when the player already acts.
  const line=storyProfile?'В лавке Гильдии птиц не лечат. А ты, говорят, '+(state.hero==='warlock'?'спас':'спасла')+' мальчишку у ворот. Поможешь?':
    'Малиновка попала в силок. В лавке сказали: «Настой на птицу? Нет». Поможешь?';
  sheet('knock','Стук в дверь','Горан, охотник',`<p>«${line}»</p>
    <div class="hero-art">${img(art('robin-hurt'))}<span>На пере знак: месяц и звезда.</span></div>
    <p>Уголёк: «Котёл течёт. В хламе был медный обруч!»</p>${reward(coin(TERMS.help))}${actions(btn('Я помогу','close'))}`,{portrait:portraitFile('goran')});
  knockPending=true;
}
const cleanupText={
  cobweb:['Паутина','На старой стене серебрится паутина. Уголёк проводит её взглядом.','Снять паутину'],
  rubbish:['Старый хлам','Среди сломанных досок что-то блеснуло. Может, здесь есть хоть что-нибудь полезное?','Разобрать хлам'],
  broom:['Пыльный пол','Доски ещё крепкие. Под слоем пыли и листьев прячется тёплое дерево.','Подмести пол'],
};
function cleanSheet(id){
  const [title,text,label]=cleanupText[id];
  sheet('clean',title,'Заброшенная хибара',`<div class="hero-art">${img(art(id))}<span>${text}</span></div>${actions(btn(label,'clean'))}`,{data:id});
}
function requirementRows(req){
  return stats(...Object.entries(req).map(([id,n])=>row(`${itemImg(id)} ${name(id)}`,`${state.inventory[id]||0} / ${n}`,(state.inventory[id]||0)>=n?'ready':'missing')));
}
function repairSheet(id){
  const isHearth=id==='hearth';
  const req=state.hook?(isHearth?{wood:1}:{}):isHearth?{wood:1,stone:2}:{wood:1};
  const description=state.hook?(isHearth?'Печь холодная, но целая. Сложи дрова, а огонь дадут твои руки.':'Медный обруч из хлама как раз по размеру. Закрепи его, и котёл перестанет течь.')
    :isHearth?'Камни рассыпались, дымоход осыпался. Сложи камни заново, чтобы огонь больше не гас.':'В хламе нашёлся медный обруч. Закрепи его и установи котёл над огнём. Старый котёл ещё послужит.';
  const visuals=isHearth?[art('hearth-broken'),art('hearth-repaired')]:[oldPot(),goodPot()];
  sheet('repair',isHearth?'Восстановление печки':'Починка котла','Первое улучшение дома',
    `<div class="art-compare"><div>${img(visuals[0])}<strong>Сломано</strong></div><b class="arrow">→</b><div>${img(visuals[1])}<strong>Работает</strong></div></div><p>${description}</p>${requirementRows(req)}${actions(btn(isHearth?'Восстановить печку':'Починить котёл','repair',{disabled:!enough(req)||(!isHearth&&!state.hearthLit)}),getGoal(state).target!==id?btn(screenGoal().title,'go',{secondary:true}):'')}`,{data:id});
}
function goranSheet(){
  if(state.stage==='goran'){
    const line=storyProfile?'В лавке Гильдии мне сказали: „На птицу зелья не положено“. А я слышал, что ты '+(state.hero==='warlock'?'спас':'спасла')+' того мальчишку у ворот.':
      'Вот ты где. В лесу нашёл малиновку в силке. В городской лавке сказали: „Зачем тратить настой на птицу?“';
    sheet('goran','Горан','Охотник',`<p>«${line}»</p>
      <div class="hero-art">${img(art('robin-hurt'))}<span>Горан бережно поднимает с травы дрожащую малиновку.</span></div>
      <p>«Сумеешь помочь? У меня всего двадцать монет. Но ведь и ей хочется жить».</p>${reward(coin(TERMS.help))}${actions(btn('Я попробую помочь','goran'))}`,{portrait:portraitFile('goran')});
  }else if(state.hook&&state.bird==='injured'&&['cleanup','repair','first'].includes(state.stage)){
    sheet('talk','Горан','Ждёт у крыльца',`<div class="hero-art">${img(art('robin-hurt'))}<span>Малиновка греется у Горана в ладонях.</span></div><p>«Держится, но слабеет. Как сваришь настой, неси сразу сюда».</p>${actions(btn('Иду','close'))}`,{portrait:portraitFile('goran')});
  }else if(state.stage==='heal'){
    sheet('heal','У Горана','Первый настой',`<p>Горан раскрывает ладонь. Малиновка едва заметно шевелит крылышком.</p><div class="hero-art">${itemImg('potion')}<span>Настой уже готов. Дай ей сделать глоток.</span></div>${reward(coin(TERMS.help),gems(5))}${actions(btn('Дать птице настой','heal'))}`,{portrait:portraitFile('goran')});
  }else if(state.stage==='bird'){
    birdSheet();
  }else if(order()?.target==='goran'&&['contract','sell'].includes(state.stage))orderSheet();
  else sheet('talk','Горан','Охотник',`<p>«Ещё вчера казалось, что здесь никто не живёт. Теперь из трубы дым, а в лесу слухи о новом лекаре».</p>${actions(btn('До встречи','close'))}`,{portrait:portraitFile('goran')});
}
function birdSheet(){
  sheet('bird','Знакомая малиновка','Спасибо за помощь',`<div class="hero-art">${img(art('robin'))}<span>Птичка оставляет у порога гриб. Кажется, она запомнила, кто её спас.</span></div><p>«Пусть возвращается, когда захочет», — мурлычет Уголёк.</p>${actions(btn('Принять подарок','bird'))}`);
}
function orderSheet(){
  const o=order();if(!o)return;
  const selling=state.stage==='sell',portrait=o.target==='goran'?'goran':o.target==='veda'?'veda':null;
  const title=selling?'Передача заказа':o.title;
  sheet('order',title,`${o.client} · Заказ ${state.orders+1}`,
    `${selling?`<div class="hero-art">${itemImg(o.product)}<span>Заказ готов: ${name(o.product)} × ${o.count}. Клиент проверяет работу.</span></div>`:`<p>«${o.text}»</p><div class="hero-art">${itemImg(o.product)}<span>${name(o.product)} × ${o.count}</span></div>`}${reward(coin(o.pay),o.xp? '+'+o.xp+' опыта':'')}${!selling&&o.fee?note(`Расходники: ${o.fee} монет. Стоимость известна заранее.`):''}
      ${selling?actions(btn('Передать заказ','sell')):actions(btn('Взять заказ','contract'))}`,
    {portrait:portrait?portraitFile(portrait):null,data:o.id});
}
const gardenHint=left=>state.crop?.item&&state.crop.item!=='herb'
  ? name(state.crop.item)+(left?' растёт.':' · можно собирать.') :left?'Трава растёт, можно заняться заказом.':'Лунная трава расцвела. Собери урожай.';
function timerMarkup(t,type){
  const duration=t.readyAt-(t.startedAt??t.plantedAt), left=Math.max(0,t.readyAt-validNow());
  return `<div class="timer" data-timer="${type}"><strong data-time>${left?clock(left):'Готово!'}</strong><div class="timer-track"><i style="width:${100*Math.max(0,Math.min(1,1-left/Math.max(duration,1)))}%"></i></div><small>${type==='brew'?'Поддержи жар, улучши мастерскую или вернись за готовым настоем.':gardenHint(left)}</small></div>`;
}
function recipeIngredients(o){
  return `<div class="ingredients">${Object.entries(o.needs).map(([id,n])=>`<div class="ingredient ${owned(id,n)>=n?'ready':'missing'}">${itemImg(id)}<span>${name(id)}</span><b>${state.inventory[id]||0} / ${n}</b></div>`).join('')}</div>`;
}
function catDialogue(){
  if(storyProfile){
    const boy=state.hero==='warlock';
    const chapter=state.free?.chapter;
    const a=springGuide(state,exploring());
    if(a && catLine%3===0)return '«'+a.hint+'»';
    const line=!state.hearthLit
      ? [`А ты и правда ${boy?'отдал':'отдала'} мальчишке последний флакон? Я бы тоже отдал. Только никому не говори.`,
        'Мою подстилку не выбрасывай, пожалуйста. Да, это вот эта куча тряпок.',
        'Слышишь? Тихо. Давно тут никто не ходил, кроме меня.']
      : !chapter
        ? ['У тебя руки дрожат. Согрей их у печки. Я пока посторожу огонь.',
          'Я могу научить тебя держать ровный жар. Прямо как у меня под боком.',
          state.bird==='injured'&&state.stage!=='repair'?'Птицу не трону. Даю слово.':'Котёл-то медный! Старый, а ещё нас с тобой переживёт.']
        : chapter.rune===2
          ? [sealMemory,'Кажется, там кто-то пел. Или это ветер? Дай мне минутку.',
            'Вот на нашей вывеске будет малиновка. Гильдии оставим их луну.']
          : [`Ты ${boy?'пришёл':'пришла'} сюда с пустыми руками. А теперь к нам уже за помощью идут.`,
            chapter.rune?'Плита лежит лицом в землю. Интересно, кто отвернул её от света?':'Месяц на пере. Будто кто-то крошечную печать поставил.',
            state.brewing?'Я присмотрю за котлом. А ты прогуляйся, пока он булькает.':'Знаешь, чего не хватает этому дому? Второго завтрака.'];
    return '«'+line[catLine%line.length]+'»';
  }
  if(state.free&&state.cat.talked&&state.orders===0&&catLine===0)return '«У гильдии на вывеске золотой грифон. А у нас будет малиновка. Под её крылом найдётся место для каждого».';
  if(!state.cat.talked)return '«Ну наконец-то! Печать отняли, а руки-то у тебя остались. И магия. Мне кажется, у нас ещё всё получится».';
  if(!state.hearthLit)return ['«Камни держат тепло, дрова дают огонь. А когда печь оживёт, покажу тебе маленький ведьминский секрет».','«Я нашёл здесь неплохой дом. Правда, пока паукам он нравится больше, чем мне».','«Гильдия? Ух, лучше не произноси это слово. Давай устроимся по-своему».'][catLine%3];
  if(!state.cat.heat)return '«Видишь, как огонь то разгорается, то слабеет? Можно научиться удерживать нужный жар. Варить получится заметно быстрее!»';
  if(state.brewing)return ['«Присмотрись к огню в котле. Поймай золотую зону на шкале жара — настой будет готов раньше».','«От бурного пузырения зелья лучше не становятся. Один точный магический импульс полезнее десятка случайных».','«Не обязательно сторожить котёл. Можно проверить новое улучшение мастерской, пока настой варится».'][catLine%3];
  if(state.free)return ['«Загляни в сумку. С косогора уже срезали траву? Там видно, где выросла новая».','«Котёл ничего не знает о заказах. Он варит, когда в нём есть что варить. Можешь сделать запас».','«Тот ледяной родник даже в июле не оттаивает. Я бы попробовал Огонь. Посильнее».'][catLine%3];
  if(state.orders>=1&&!state.bellows)return '«Помнишь мехи из старой мастерской? С хорошей тягой работа пойдёт ещё быстрее! Их можно приобрести за сапфиры».';
  return ['«Слушай. Сегодня я видел, как малиновка устроилась на ветке. Кажется, она решила, что ты её друг».','«Сколько уже людей знают наш дом! А ведь недавно ты пришёл'+(state.hero==='warlock'?'':'ла')+' сюда с пустыми карманами».','«Когда-нибудь у нас будет целый сад с травами. И отдельная подушка, если ты понимаешь, о чём я».'][catLine%3];
}
function speedSummary(){
  const v=speedStatus(state);
  return `<div class="speed-strip" aria-label="Скорость варки"><span>${img(SPRITE+'icon_fire.webp')} Скорость варки</span><b data-speed-percent="${v.percent}">${v.percent?'−'+v.percent+'% времени':'Обычная'}</b></div>`;
}
function catSheet(){
  const status=speedStatus(state), a=springGuide(state,exploring());
  sheet('cat','Уголёк','Твой первый союзник',
    `<div class="cat-dialogue">${img(art(state.cat.petted?'cat-play':'cat'),'Уголёк')}<p>${catDialogue()}</p></div>
      ${state.cat.petted?'<div class="cat-affection">♥ Уголёк доверяет тебе</div>':''}${state.hearthLit?speedSummary():''}
      ${status.canTeach?note('Бесплатный урок: навсегда сократи время варки на '+TERMS.heatPercent+'%.'):''}
      ${actions(btn(state.cat.talked?'Поболтать ещё':'Поговорить','cat-talk'),btn('Погладить','cat-pet',{secondary:true}),
        status.canTeach?btn('Научи управлять жаром','cat-teach'):'',
        a?.link&&!a.claimed?btn(exploring()?'Отметить район родника':a.link,a.action,{secondary:true}):'',
        state.brewing?btn('К котлу',state.free?'walk-cauldron':'open-recipe',{secondary:true}):'')}`,
    {portrait:art('cat')});
}
function heatLesson(){
  if(!speedStatus(state).canTeach){catSheet();return;}
  sheet('heat-lesson','Секрет жаркого очага','Урок Уголька',
    `<div class="hero-art">${img(art('cat'))}<span>«Разожги ровное пламя, чтобы настой томился, а не кипел. Это магия, а не соревнование, кто сильнее дует!»</span></div>
     <p>Поймай золотой жар в котле. Ты сможешь вручную поддерживать жар каждой варки. Освоенная настройка останется навсегда.</p>
     ${state.free?free.lessonPreview():stats(row('Обычная партия','60 с'),row('После урока',seconds(TERMS.pMs*(1-TERMS.heatPercent/100)),'ready'))}
     ${actions(btn('Освоить приём · бесплатно','teach-confirm'),btn('Назад к Угольку','open-cat',{secondary:true}))}`);
}
function workshopSheet(){
  if(state.free){free.home();return;}
  if(state.bird==='injured'){
    sheet('workshop','Мастерская','Первый огонь',
      speedSummary()+note('Уголёк поможет приручить жар. Когда спасёшь малиновку, откроются улучшения очага, грядка и новые рецепты.')
      +actions(btn('К Угольку','open-cat'),btn('Вернуться','close', {secondary:true})));return;
  }
  const s=speedStatus(state),base=state.potLevel===2?TERMS.improvedMs.P:TERMS.pMs;
  const duration=(pct)=>seconds(base*(100-pct)/100);
  sheet('workshop','Мастерская','Улучшения варки',
    `${speedSummary()}<div class="workshop-card"><div class="hero-art">${img(art('cat'))}<span><b>Ровный жар</b><br>Урок Уголька: −15% времени.</span></div>
     ${state.cat.heat?'<div class="upgrade-owned">✓ Освоено</div>':actions(btn('Изучить бесплатно','cat-teach',{disabled:!s.canTeach}),!s.canTeach?note(s.teachReason):'')}</div>
     <div class="workshop-card"><div class="hero-art">${img(art('bellows'))}<span><b>Печные мехи</b><br>Ещё −15% времени.</span></div>
     ${state.bellows?'<div class="upgrade-owned">✓ Установлены</div>':`${stats(row('Обычная партия',duration(s.percent)),row('После улучшения',duration(s.percent+TERMS.bellowsPercent),'ready'))}${actions(btn('Подробнее · '+s.price+' сапфира','open-bellows'))}${!s.canBuy?note(s.reason):''}`}</div>
     ${state.potLevel===1?actions(btn('Прочный котёл II','open-pot-upgrade',{secondary:true})):''}
     ${actions(state.brewing?btn('Вернуться к варке','open-recipe'):btn('К гримуару','book',{secondary:true}),btn('Выйти в мир','close',{secondary:true}))}`);
}
function bellowsSheet(){
  const v=speedStatus(state),base=state.potLevel===2?TERMS.improvedMs.P:TERMS.pMs;
  const nowMs=base*(100-v.percent)/100,afterMs=base*(100-v.percent-(state.bellows?0:TERMS.bellowsPercent))/100;
  sheet('bellows','Печные мехи','Постоянное улучшение',
    `<div class="item-showcase">${img(art('bellows'),'Печные мехи')}</div><p>Деревянные мехи усиливают тягу и поддерживают ровное пламя. Они появятся рядом с печкой и навсегда сократят время каждой варки.</p>
     ${stats(row('Простая партия',seconds(nowMs)+' → '+seconds(afterMs),'ready'),row('Сапфиры',`${state.sapphires} / ${v.price}`,state.sapphires>=v.price?'ready':'missing'))}
     ${v.canBuy?'':note(v.reason)}${actions(btn(state.bellows?'Уже установлены':'Установить · '+v.price+' сапфира','buy-bellows',{disabled:!v.canBuy}),btn('Назад','open-workshop',{secondary:true}))}`);
}
function heatMarkup(b){
  if(canReheat(state,validNow())) return '<p class="heat-tip">Жар ускользнул. Тёплая печь даёт ещё одну попытку.</p>'+btn('Разогреть настой ещё раз','pack-reheat');
  if(!b.canTend)return b.tended?`<div class="heat-result ${b.tendHit?'success':''}">${b.tendHit?'✦ Жар пойман! −'+Math.ceil(b.savedMs/1000)+' с':'Жар ускользнул. Настой всё равно приготовится.'}</div>`:'';
  return `<section class="heat-control" aria-label="Ручное управление жаром"><div class="heat-heading">${img(SPRITE+'icon_fire.webp')}<div><b>Поймай золотой жар</b><small>${state.rubleOwned?.warmHome&&!state.brewing.reheated?'Две попытки':'Одна попытка'} · до −${Math.ceil(b.savingMs/1000)} с</small></div></div>
    <div class="heat-meter" data-heat-meter data-in-zone="${b.inZone}" role="img" aria-label="Указатель тепла и золотая зона"><i class="heat-zone" style="left:${b.zoneStart*100}%;width:${(b.zoneEnd-b.zoneStart)*100}%"></i><b class="heat-marker" style="left:${b.phase*100}%"></b></div>
    <p class="heat-tip" data-heat-tip>Когда огонёк попадёт в золотую область, нажми кнопку.</p>
    ${btn('Поддержать жар','brew-tend')}</section>`;
}
function accelerationSheet(){
  const b=brewStatus(state,validNow());if(!b||b.ready){recipeSheet();return;}
  sheet('brew-rush','Ускорить варку','Магический импульс',
    `<div class="hero-art">${img(SPRITE+'icon_sapphire.webp')}<span>Настой будет готов немедленно. Сапфиры спишутся один раз; забрать готовый настой нужно самостоятельно.</span></div>
     ${stats(row('Осталось времени',`<span data-rush-time>${clock(b.remainingMs)}</span> → готово`),row('Стоимость',`<span data-brew-price="${b.price}">${b.price}</span> сапф.`,b.canAccelerate?'ready':'missing'))}
     <p class="small">Твой кошелёк: ${state.sapphires} сапф. Цена уменьшается по мере готовности.</p>
     ${actions(btn('Завершить · '+b.price+' сапф.','brew-accelerate-confirm',{disabled:!b.canAccelerate}),btn('Не сейчас','open-recipe',{secondary:true}))}`,
    {data:{orderId:b.orderId,startedAt:b.startedAt,price:b.price}});
}
function refreshBrewUI(){
  if(!panel||!(panel==='recipe'||panel==='brew-rush')||!state.brewing)return;
  const b=brewStatus(state,validNow());if(!b)return;
  const meter=modal.querySelector('[data-heat-meter]');
  if(meter){meter.dataset.inZone=String(b.inZone);meter.classList.toggle('in-zone',b.inZone);meter.querySelector('.heat-marker').style.left=(b.phase*100)+'%';
    const tend=modal.querySelector('[data-action="brew-tend"]');if(tend)tend.disabled=!b.canTend;
    const tip=modal.querySelector('[data-heat-tip]');if(tip){const message=b.ready?'Настой уже готов.':b.inZone?'Сейчас! Поддержи жар.':'Когда огонёк попадёт в золотую область, нажми кнопку.';if(tip.textContent!==message)tip.textContent=message;}
  }
  const p=modal.querySelector('[data-brew-price]');if(p&&p.dataset.brewPrice!==String(b.price)){p.dataset.brewPrice=String(b.price);p.textContent=String(b.price)}
  const retry=modal.querySelector('[data-action="pack-reheat"]');if(retry)retry.disabled=b.ready;
  const rushBtn=modal.querySelector('[data-action="brew-accelerate"]'),confirm=modal.querySelector('[data-action="brew-accelerate-confirm"]'),rushTime=modal.querySelector('[data-rush-time]');
  if(rushBtn){rushBtn.disabled=!b.canAccelerate;const label=b.ready?'Настой уже готов':`Завершить сейчас · ${b.price} сапф.`;if(rushBtn.textContent!==label)rushBtn.textContent=label;}
  if(confirm){confirm.disabled=!b.canAccelerate;const label=b.ready?'Настой уже готов':`Завершить · ${b.price} сапф.`;if(confirm.textContent!==label)confirm.textContent=label;if(panelData)panelData.price=Math.min(panelData.price,b.price);}
  if(rushTime&&rushTime.textContent!==clock(b.remainingMs))rushTime.textContent=clock(b.remainingMs);
}
function recipeSheet(){
  if(!state.potLevel){toast('Сперва почини котёл.',true);return;}
  const o=order();
  if(state.free&&!state.brewing){free.recipes();return;}
  if(!['first','order','free'].includes(state.stage)||!o){
    sheet('recipe-info','Котёл','Алхимическая мастерская',`<div class="hero-art">${img(goodPot())}<span>Котёл исправен. Вода уже тёплая.</span></div><p>Принимай заказы жителей и приводи сюда ингредиенты. Новые рецепты появятся в гримуаре.</p>${actions(btn('Улучшения мастерской','open-workshop'),state.orders>=TERMS.potUpgradeOrders&&state.potLevel===1?btn('Улучшить котёл','open-pot-upgrade'):'',btn('Гримуар','book',{secondary:true}))}`);return;
  }
  if(state.brewing){
    const b=brewStatus(state,validNow()),ready=b.ready;
    sheet('recipe','Котёл · '+name(o.product),state.free?'Варка · '+o.count+' шт.':o.title,
      `<div class="hero-art brew-heat-art">${img(goodPot())}<span>${o.count} ${o.count===1?'порция':'порции'} · ${state.free?name(o.product):'магический настой'}</span></div>
      ${timerMarkup(state.brewing,'brew')}${heatMarkup(b)}
      ${state.free?free.potLinks():speedSummary()}
      ${actions(state.free?.expansion?expansion.brewHelper():'',btn('Забрать готовое','collect',{disabled:!ready}),btn(ready?'Настой уже готов':'Завершить сейчас · '+b.price+' сапф.','brew-accelerate',{secondary:true,disabled:!b.canAccelerate}),state.hearthLit&&!state.cat.heat?btn('Уголёк: урок жара','open-cat',{secondary:true}):!state.free?btn('Улучшения','open-workshop',{secondary:true}):'',state.free?.expansion?btn('Книга рецептов','recipe-book',{secondary:true}):'',btn('Выйти в мир','close',{secondary:true}))}`);
    refreshBrewUI();return;
  }
  const next=o.steps[state.brew.length],canStart=enough(o.needs)&&(o.id!=='p2'||state.harvested)&&state.coins>=o.fee;
  const kind=o.kind==='G'?'brew':o.kind==='F'?'craft':'batch';
  let steps='';
  if(o.steps.length){
    steps=`<p class="small">${tutorial()?(canStart?(next?'Добавь в котёл: '+name(next).toLowerCase()+'.':'Всё в котле. Можно варить!'):screenGoal().title):'Первый раз осваиваем этот состав вручную.'}</p><div class="ingredients">${o.steps.map(id=>`<button type="button" class="ingredient ingredient-button ${state.brew.includes(id)?'ready':''}" data-action="add-${id}" ${id!==next||!canStart?'disabled':''}>${itemImg(id)}<span>${name(id)}</span><b>${state.brew.includes(id)?'В котле':!canStart?(state.inventory[id]||0)+' / '+o.needs[id]:id===next?'Добавить':'Следом'}</b></button>`).join('')}</div>`;
  } else steps='<p class="small">Рецепт знаком. Отмерь ингредиенты и начни варку самостоятельно.</p>';
  sheet('recipe',name(o.product),o.title,
    `<div class="hero-art">${itemImg(o.product)}<span>Приготовь ${o.count===1?'одну порцию':o.count+' настоя'}. ${seconds(o.ms)} варки.</span></div>
    ${speedSummary()}${tutorial()?'':recipeIngredients(o)}${o.id==='p2'&&!state.harvested?note('Собери первый урожай с грядки.'):''}${steps}
    ${o.fee?note('Расходники для фонаря: '+o.fee+' монет.'):''}
    ${actions(tutorial()&&!canStart?btn('Найти ингредиент','go'):'',btn(o.kind==='G'?'Сварить настой':o.kind==='F'?'Смешать светящийся состав':o.kind==='S'?'Сварить пропитку':'Сварить два настоя',kind,{disabled:!canStart||!!next}),btn('Улучшения мастерской','open-workshop',{secondary:true}),state.orders>=TERMS.potUpgradeOrders&&state.potLevel===1?btn('Улучшить котёл','open-pot-upgrade',{secondary:true}):'')}`);
}
function vedaSheet(){
  if(state.stage==='veda'){
    sheet('veda','Веда','Травница',`<p>«Зачем бегать в лес за каждой травинкой? Посади её под окном. А я покажу, как согреть корни щепоткой огня».</p>
    <div class="hero-art">${img(art('bed'))}<span>Обычная лунная трава. С одной грядки — две порции за урожай.</span></div>${reward(coin(TERMS.bed))}${actions(btn('Показать место под грядку','veda'))}`,{portrait:portraitFile('veda')});
    return;
  }
  if(state.stage==='mortar'||state.stage==='dryer'){
    const type=state.stage,price=TERMS[type],mortar=type==='mortar';
    const tool=mortar?'Ступка':'Сушильный стол';
    sheet('buy',tool,'Мастерская · новое применение',`<div class="hero-art">${img(art(mortar?'mortar':'dryer'))}<span>${mortar?'Измельчает руническую пыль для смоляной пропитки.':'Сушит смоляные составы: варка занимает 65 вместо 90 секунд.'}</span></div>
      ${stats(row('Монеты',`${state.coins} / ${price}`,state.coins>=price?'ready':'missing'))}${actions(btn('Купить '+tool.toLowerCase(),'buy-'+type,{disabled:state.coins<price}))}`,{portrait:portraitFile('veda')});
    return;
  }
  if(order()?.target==='veda'&&['contract','sell'].includes(state.stage)){orderSheet();return;}
  sheet('talk','Веда','Травница',`<p>«Смола к смоле, пыль к пыли. Посмотри, как от твоих рук меняется лесная хатка. И не забывай о грядке».</p>${actions(btn('До встречи','close'))}`,{portrait:portraitFile('veda')});
}
function placeSheet(pos){
  if(!pos){toast('Выбери одно из отмеченных свободных мест.',true);return;}
  sheet('place','Первая грядка','Выбранное место',`<div class="hero-art">${img(art('bed'))}<span>Деревянная грядка для лунной травы. Урожай можно собирать вручную.</span></div>${stats(row('Монеты',`${state.coins} / ${TERMS.bed}`,state.coins>=TERMS.bed?'ready':'missing'))}${actions(btn('Построить грядку','place',{disabled:state.coins<TERMS.bed}),btn('Выбрать другое место','close',{secondary:true}))}`,{data:pos});
}
function gardenTraining(g){
  if(!g.nextLevel)return `<div class="upgrade-owned">✓ Тёплая земля II · ${seconds(TERMS.growMs)} → ${seconds(g.growMs)}</div>`;
  const lesson=`Тёплая земля ${roman(g.nextLevel)}`;
  const hint=g.available
    ? `Нужно ${g.requiredXP} очков опыта. Они не тратятся, а чары останутся навсегда.`
    : g.reason+(g.price?` Цена: ${g.price} монет.`:'');
  return `<div class="workshop-card">
    ${row(img(SPRITE+'icon_fire.webp')+lesson,seconds(g.growMs)+' → '+seconds(g.nextMs),g.available?'ready':'')}
    <p class="small">${hint}</p>
    ${g.available?actions(btn(g.price?'Улучшить за '+g.price+' монет':'Освоить бесплатно','garden-upgrade-'+g.nextLevel)):''}
  </div>`;
}
function bedSheet(){
  if(state.free){free.garden();return;}
  if(!state.bed){toast('Сначала поставь свою грядку.');return;}
  const g=growthStatus(state,validNow()),target=getGoal(state).target;
  const next=target==='veda'&&state.stage==='contract'?'Взять заказ у Веды'
    :target.startsWith('mushroom')?'За грибами для заказа':'';
  const task=state.crop
    ? timerMarkup(state.crop,'bed')+actions(btn('Собрать урожай','harvest',{disabled:g.remainingMs>0}),
      next?btn(next,'go',{secondary:true}):btn('Выйти в сад','close',{secondary:true}))
    : actions(btn('Посадить лунную траву','plant'));
  const title=g.level?'Грядка · ур. '+roman(g.level):'Грядка';
  sheet('bed',title,`Лунная трава · ${TERMS.harvest} порции за ${seconds(g.growMs)}`,task+gardenTraining(g),
    {portrait:state.crop?SPRITE+ITEM.herb[1]:art('bed')});
}
function confirmGarden(){
  const g=growthStatus(state,validNow());
  if(!g.available||g.nextLevel!==2){bedSheet();return;}
  sheet('garden-upgrade','Тёплая земля II','Урок Веды',`<p>Огненная руна сохранит тепло у корней. Рост ускорится навсегда.</p>
    ${stats(row('Время роста',seconds(g.growMs)+' → '+seconds(g.nextMs),'ready'),row('Останется монет',String(state.coins-g.price)))}
    ${actions(btn('Изучить за '+g.price+' монет','garden-confirm-2'),btn('Назад к грядке','garden-back',{secondary:true}))}`,
    {portrait:portraitFile('veda')});
}
function upgradeSheet(){
  const req={dust:TERMS.upgradeDust};
  const can=state.stage==='upgrade'&&state.xp>=TERMS.upgradeXP&&state.coins>=TERMS.upgrade&&enough(req)&&state.logMoved;
  sheet('upgrade','Телекинез II','Гримуар · новый уровень дара',`<div class="art-compare"><div>${img(SPRITE+'icon_telekinesis.webp')}<strong>Телекинез I</strong></div><b class="arrow">→</b><div>${img(SPRITE+'icon_telekinesis.webp')}<strong>Телекинез II</strong></div></div>
    <p>Не просто сильнее: теперь можно поднимать тяжёлые валуны и открывать скрытые тропы.</p>${stats(row('Опыт',`${state.xp} / ${TERMS.upgradeXP}`,state.xp>=TERMS.upgradeXP?'ready':'missing'),row(`${itemImg('dust')} Руническая пыль`,`${state.inventory.dust} / ${TERMS.upgradeDust}`,enough(req)?'ready':'missing'),row('Монеты',`${state.coins} / ${TERMS.upgrade}`,state.coins>=TERMS.upgrade?'ready':'missing'))}${actions(btn('Изучить Телекинез II','upgrade',{disabled:!can}))}`);
}
function lanternSheet(){
  if(state.stage==='lantern'){
    sheet('lantern','Девочка у реки','Огонёк на другом берегу',`<p>«Папа каждый вечер возвращается на лодке. Когда дождь, наш дом с воды не виден. А если зажечь волшебный фонарь, который не гаснет?»</p><div class="hero-art">${itemImg('rare')}<span>Твой светящийся гриб мог бы стать сердцем фонаря. Для оправы нужны пропитки; научись их делать.</span></div>${actions(btn('Я помогу','lantern',{disabled:!state.inventory.rare}))}`);return;
  }
  if(state.stage==='complaint'){
    sheet('complaint','Паромщик недоволен','Два причала?',`<p>«Красиво-то красиво, а меня на лодке этот свет ослепляет! В воде отражается так, будто у нас два причала».</p><p>Он предлагает оплатить ещё одну работу: сделать козырёк, который уберёт блики. Или забрать фонарь для берега.</p>${stats(row(`${itemImg('resin')} Смола для козырька`,`${state.inventory.resin} / 1`,state.inventory.resin>=1?'ready':'missing'))}
    ${actions(btn('Исправить фонарь · +70 монет','settle-repair',{disabled:state.inventory.resin<1}),btn('Продать для берега · +55','settle-shore',{secondary:true}),btn('Сначала найти смолу','close',{secondary:true}))}`);return;
  }
  if(state.stage==='done'){doneSheet();return;}
  if(order()?.target==='lantern'&&['contract','sell'].includes(state.stage)){orderSheet();return;}
  sheet('talk','Переправа','Свет в сумерках',`<p>На другом берегу видны огоньки. Волшебный свет поможет людям находить дорогу домой.</p>${actions(btn('Вернуться','close'))}`);
}
function potUpgradeSheet(){
  const status=potUpgradeStatus(state);
  sheet('pot-upgrade','Улучшение котла','Алхимическая мастерская',
    `<div class="art-compare"><div>${img(art('pot-good'))}<strong>Старый котёл</strong></div><b class="arrow">→</b><div>${img(art('pot-upgrade'))}<strong>Прочный котёл</strong></div></div>
      <p>Прочный чугунный котёл лучше удерживает тепло. Знакомые составы будут готовиться быстрее.</p>
      ${stats(row('Простой настой',seconds(TERMS.pMs*(1-speedStatus(state).percent/100))+' → '+seconds(TERMS.improvedMs.P*(1-speedStatus(state).percent/100))),row('Смоляная пропитка',seconds(TERMS.dryMs*(1-speedStatus(state).percent/100))+' → '+seconds(TERMS.improvedMs.S*(1-speedStatus(state).percent/100))),row('Светящийся состав',seconds(TERMS.fMs*(1-speedStatus(state).percent/100))+' → '+seconds(TERMS.improvedMs.F*(1-speedStatus(state).percent/100))),row('Монеты',`${state.coins} / ${TERMS.potUpgrade}`,state.coins>=TERMS.potUpgrade?'ready':'missing'),row(`${itemImg('resin')} Смола`,`${state.inventory.resin} / ${TERMS.potUpgradeResin}`,state.inventory.resin>=TERMS.potUpgradeResin?'ready':'missing'))}
      ${status.available?'':note(status.reason)}${actions(btn('Улучшить котёл','pot-upgrade',{disabled:!status.available}),btn('Назад к котлу','open-recipe',{secondary:true}))}`);
}
function extraSheet(){
  const list=extraOrders(state,validNow());
  sheet('extra','Новые заказы','Жители возвращаются',list.map(o=>`<div class="extra-order"><h3>${o.title}</h3><p class="small">${o.client} · ${o.text}</p>${recipeIngredients(o)}${reward(coin(o.pay))}${o.available?'':note(o.reason)}${btn('Взять заказ','extra-'+o.kind,{disabled:!o.available})}</div>`).join('')+actions(btn('Назад','homestead',{secondary:true})));
}
function doneSheet(){
  sheet('done','Печать власти','Первый сюжет завершён',`<p>На другом берегу вспыхнул ответный огонёк. Твоё имя уже знают лесники, травница, лекарь и паромщик. Тебе больше не нужно возвращаться за чужой печатью.</p><div class="hero-art">${img(heroFile())}<span>В доме горит печь. Есть первый сад, мастерская и своё дело.</span></div>
    ${stats(row('Выполнено заказов',String(state.orders)),row('Монеты',String(state.coins)),row('Сапфиры',String(state.sapphires)),row('Телекинез',roman(state.magic.telekinesis)))}<p class="small">Следующая часть откроет обучение помощников и расширение усадьбы. Пока принимай дополнительные ручные заказы или ухаживай за грядкой.</p>${actions(btn('Новые ручные заказы','extra'),btn('Посмотреть хозяйство','homestead',{secondary:true}),btn('Вернуться в мир','close',{secondary:true}))}`);
}
function bagSheet(){
  sheet('bag','Сумка','Ингредиенты и готовые составы',`<div class="bag-grid">${Object.entries(ITEM).map(([id,[label]])=>`<div class="bag-item ${state.inventory[id]?'':'empty'}">${itemImg(id)}<span>${label}</span><b>${state.inventory[id]||0}</b></div>`).join('')}</div>${actions(btn('Закрыть сумку','close'))}`);
}
function optionSwitch(label,actionName,checked){
  return `<button type="button" class="journal-switch" role="switch" aria-checked="${checked}" data-action="${actionName}"><span>${label}</span><i aria-hidden="true"></i></button>`;
}
function changeGuidance(actionName){
  const route=actionName==='toggle-route';
  if(route&&exploring())return;
  const key=route?'guideVisible':actionName.endsWith('-investment')?'investmentVisible':'questVisible';
  settings[key]=actionName.startsWith('hide-')?false:!settings[key];
  saveSettings();
  if(route){appliedGuide=showGuide();world.setGuideVisible(appliedGuide);}
  else {
    if(key==='questVisible'&&!settings.questVisible&&hintSubject&&!hintSubject.withinJournal)dismissHint();
    world.setTutorialVisible(trial7?tutorial():settings.questVisible&&tutorial());
    drawHUD();
  }
  if(key==='investmentVisible'&&trial7){settings.showSuggestion=settings.investmentVisible;saveSettings();drawHUD();}
  // Do not redraw the entire journal when only a switch has changed.
  modal.querySelector(`[data-action="${actionName}"]`)?.setAttribute('aria-checked',String(settings[key]));
  if(actionName.startsWith('hide-')){
    document.querySelector(onlineNav?'.coven-world-nav [data-action="book"]':'.topbar [data-action="book"].hud-button')?.focus({preventScroll:true});
    toast(key==='questVisible'?'Задание осталось в журнале. Там его можно вернуть на экран.':'Вернуть улучшение на экран можно в журнале.');
  }
}
function bookSheet(){
  const g=screenGoal(),o=['first','heal','contract','order','sell','deliver'].includes(state.stage)?order():null;
  sheet('book','Журнал',actor()+' · Печать власти',
    `<div class="notice journal-goal"><b>${g.title}</b><br><span id="eco-journal-detail">${g.detail}</span></div>
    ${btn('Идти к цели','go')}
    ${onlineNav?actions(btn('Заказы','nav-orders',{secondary:true})):''}
    <div class="journal-options">
      ${optionSwitch('Задание на экране','toggle-quest',settings.questVisible)}
      ${optionSwitch('Путь на карте','toggle-route',settings.guideVisible)}
    </div>
    ${stats(row(`${img(SPRITE+'icon_fire.webp')} Огонь`,roman(state.magic.fire)),row(`${img(SPRITE+'icon_telekinesis.webp')} Телекинез`,roman(state.magic.telekinesis)),row('Опыт',String(state.xp)))}
    ${o?`<h3>Текущий рецепт</h3><div class="hero-art">${itemImg(o.product)}<span>${name(o.product)} × ${o.count}</span></div>${recipeIngredients(o)}`:''}
    ${trial7?'':actions(state.stage==='upgrade'?btn('Усилить Телекинез','open-upgrade'):'',btn('Соседи · Заказы','village',{secondary:true}),btn('Улучшения','homestead',{secondary:true}))}`);
}
function homesteadSheet(){
  if(state.bird==='injured'){
    sheet('homestead','Улучшения','Твоя хижина',
      stats(row('Печь',state.hearthLit?'Горит':state.hearthRepaired?'Починена':'Сломана'),row('Котёл',state.potLevel?'Починен':'Старый'))
      +note('Спаси малиновку, чтобы улучшить очаг, разбить грядку или открыть новые силы.')
      +actions(btn('К текущей цели','go')));return;
  }
  sheet('homestead','Хозяйство','Всё начинается с хижины',
    `${stats(row('Печь',state.hearthLit?'Горит':state.hearthRepaired?'Починена':'Сломана'),row('Котёл',state.potLevel===2?'Прочный':state.potLevel?'Починен':'Старый'),row('Время варки','−'+speedStatus(state).percent+'%'),row('Мехи',state.bellows?'Установлены':'Не установлены'),row('Грядка',state.bed?(state.crop?(state.crop.readyAt<=validNow()?'Созрела':'Растёт'):'Пустая'):'Нет'),row('Ступка',state.mortar?'Есть':'Не куплена'),row('Сушильный стол',state.dryer?'Есть':'Не куплен'),row('Выполнено заказов',String(state.orders)),row('Помощники','Появятся позже'))}
    <p>Сначала освой ремесло самостоятельно. Позже новые помощники смогут повторять знакомую работу, но особые заказы останутся за тобой.</p>
    ${actions(btn('Улучшения мастерской','open-workshop'),state.orders>=TERMS.potUpgradeOrders&&state.potLevel===1?btn('Улучшить котёл','open-pot-upgrade'):'',state.stage==='done'?btn('Новые ручные заказы','extra'):'',btn('Текущая цель','go',{secondary:true}),btn('Назад','menu',{secondary:true}))}`);
}
function dailySheet(){
  const d=dailyStatus(state,validNow());
  const claimed=d.claimable&&d.next===1?0:d.streak;
  sheet('daily','Лунный календарь','Награда за вход',`<p>Каждый новый день приносит больше сапфиров. Пропущенный день начинает серию заново; уже полученные сапфиры остаются у тебя.</p>
    <div class="week">${(d.rewards||TERMS.daily).map((n,i)=>`<div class="day ${i<claimed?'claimed':''} ${d.claimable&&i+1===d.next?'next':''}"><span>${i+1}</span>${img(SPRITE+'icon_sapphire.webp')}<b>${n}</b></div>`).join('')}</div>
    ${d.claimable?reward(gems(d.reward)):note('Награда сегодня уже получена. Новый игровой день в 00:00 (UTC+5).')}
    ${actions(btn(d.claimable?'Получить награду':'Сегодня получено','daily-claim',{disabled:!d.claimable}))}${late.weekMarkup()}${actions(btn('Назад','menu',{secondary:true}))}`,{data:{resetAt:d.resetAt}});
}
function menuSheet(){
  const d=dailyStatus(state,validNow());
  if(!trial7){
    sheet('menu','Главное меню','Ведьминское меню',
      actions(btn(trial7Label,'trial7-profile'),btn('Журнал','book'),state.free?.adventure?.claimed?btn('Капель · умения','familiar'):'',
        btn('Гримуар','grimoire'),state.free?btn('Лавка сапфиров','premium'):'',btn('Улучшения','homestead'),
        btn(d.claimable?'Лунный календарь · награда':'Лунный календарь','daily'),btn('Сумка','bag',{secondary:true}),
        btn(settings.music?'Музыка: включена':'Музыка: выключена','music',{secondary:true}),btn('Посмотреть вступление','replay-intro',{secondary:true}),
        testHome&&!trialProfile?'':btn(trialProfile?'Вернуться к своей игре':'Пробное прохождение','trial-profile',{secondary:true}),
        btn('Начать заново','reset',{secondary:true}),btn('Продолжить игру','close',{secondary:true})));
    return;
  }
  if(onlineNav){
    sheet('menu','Ещё','',
      moreCard('social-rank','Рейтинг','ui_icon_crown','Маги и ковены')+
      moreCard('social-coven','Ковены','ui_icon_squad','Найти единомышленников')+
      '<div class="coven-options">'+
      actions(btn('Настройки','nav-settings',{secondary:true}),btn('Помощь','nav-help',{secondary:true}),
        state.free?btn(d.claimable?'Лунный календарь · +'+d.reward+' сапф.':'Лунный календарь','daily',{secondary:true}):'',
        btn('Гримуар','grimoire',{secondary:true}))+
      (state.free?regional.link()+late.shortcut():'')+'</div>');
    return;
  }
  sheet('menu','Меню','Печать власти',
    (storyAccount?actions(btn('Общество · профиль, чат и почта','social-profile')):'')+
    (state.free?actions(btn(d.claimable?'Лунный календарь · +'+d.reward+' сапф.':'Лунный календарь','daily')):'')+
    (bankReady(state)?actions(btn('Ведьмина лавка','shop-store-open',{secondary:true})):'')+
    regional.link()+late.shortcut()+audioOptions()+
    actions(btn('Посмотреть вступление','replay-intro',{secondary:true}),
      storyAccount?'':btn('Старое сохранение','trial-profile',{secondary:true}),
      storyOwner?'':btn('Начать заново','reset',{secondary:true})));
}
async function openSocial(kind='profile'){
  if(!storyAccount||!Object.hasOwn(socialNames,kind))return;
  socialHall?.destroy();
  const version=++socialSelection;
  const communication=kind==='chat'||kind==='mail';
  if(communication)lastSocialTab=kind;
  socialBack=kind==='rank'||kind==='coven'?'menu':kind==='contract'?'nav-orders':null;
  sheet('social',communication?'Общение':socialNames[kind],'',
    (communication?communityTabs(kind):'')+'<div data-social-pane aria-label="'+socialNames[kind]+'"><p role="status">Открываю…</p></div>',
    {data:{kind}});
  const container=modal.querySelector('[data-social-pane]');
  try{
    socialLoad??=import('./socialHall.js');
    const {createSocialHall,storyMilestones}=await socialLoad;
    if(panel!=='social'||version!==socialSelection)return;
    socialHall??=createSocialHall({
      api:storyOwner?storyAccount.social:null,
      getStory:()=>({hero:actor(),portrait:heroFile(state.hero||chosen),level:freeLevel(state).level,xp:state.xp,orders:state.orders,achievements:storyMilestones(state)}),
      cloudStatus:()=>storyStatus,
      go:target=>target==='login'?storyProfileSheet():openSocial(target),
      accountTools:action,
      refreshUnread,onUnread:setUnread,
    });
    container.replaceChildren();
    socialHall.mount(container,kind);
  }catch{
    socialLoad=null;
    if(container.isConnected)container.textContent='Не удалось открыть раздел. Игру можно продолжить.';
  }
}
function onlineSettings(){
  sheet('settings','Настройки','',audioOptions()+
    actions(btn('Посмотреть вступление','replay-intro',{secondary:true}),
      storyOwner?'':btn('Начать заново','reset',{secondary:true}),btn('Назад','menu',{secondary:true})));
}
function onlineHelp(){
  sheet('help','Помощь','',
    '<p>Журнал подскажет, чем заняться дальше. Чтобы вернуться к герою, нажми «Мир». Можно играть без регистрации.</p>'+
    actions(btn('Открыть журнал','book',{secondary:true}),btn('Назад','menu',{secondary:true})));
}
function onlineOrders(){
  sheet('journal-orders','Заказы','Журнал',
    actions(state.free?btn('Заказы жителей','village',{secondary:true}):'',
      btn('Первый контракт','social-contract',{secondary:true}),btn('Назад в журнал','book',{secondary:true})));
}
function setStoryStatus(message){
  storyStatus=message;
  const node=modal.querySelector('[data-story-status]');
  if(node)node.textContent=message;
}
function storyProfileSheet(mode='login'){
  if(!storyAccount)return;
  if(storyOwner){openSocial('profile');return;}
  const registration=mode==='signup',legacy=mode==='legacy';
  const secret=(name,label,again=false)=>'<label><span>'+label+'</span><span class="story-password"><input type="password" name="'+name+
    '" autocomplete="'+(registration?'new-password':'current-password')+'"'+
    (registration?' minlength="'+PASSWORD_MIN+'" placeholder="'+(again?'Ещё раз':'От '+PASSWORD_MIN+' символов')+'"':'')+
    ' required><button type="button" class="quiet" data-story-reveal aria-pressed="false" aria-label="Показать '+label.toLowerCase()+'">Показать</button></span></label>';
  const login=legacy?'<label>Почта<input type="email" name="email" autocomplete="username" required></label>':
    '<label>Никнейм<input type="text" name="nickname" autocomplete="username" autocapitalize="off" spellcheck="false" aria-describedby="'+
    (registration?'story-id-hint':'story-form-info')+'" maxlength="'+NICK_MAX+'" placeholder="Имя персонажа" required></label>';
  sheet('story-profile',registration?'Создать аккаунт':legacy?'Вход старого аккаунта':'С возвращением',
    registration?'Ваше имя в мире магии':legacy?'Для аккаунтов, созданных по почте':'Можно продолжить без регистрации',
    '<p id="story-form-info">'+(registration?'Никнейм будет логином и именем в игре. Гостевой прогресс останется с вами.':
      legacy?'Этот вход нужен только для старых аккаунтов.':'Гостевая игра сохраняется на этом устройстве. Аккаунт нужен, чтобы продолжить на другом.')+'</p>'+
    '<form class="story-form" data-story-form="'+mode+'">'+login+
    (registration?'<small id="story-id-hint">'+NICK_MIN+'–'+NICK_MAX+' символов: буквы одного алфавита, цифры и _.</small>':'')+
    secret('password','Пароль')+(registration?secret('password2','Повторите пароль',true):'')+
    (registration?'<small>Сохраните пароль: автоматического восстановления пока нет.</small>':'')+
    '<button class="primary" type="submit">'+(registration?'Создать аккаунт':'Войти')+'</button></form><p data-story-status role="status"></p>'+
    actions(registration||legacy?btn('Назад ко входу','story-profile',{secondary:true}):btn('Создать аккаунт','story-signup',{secondary:true}),
      !legacy&&!registration&&params.get('old-account')==='1'?btn('Вход старого аккаунта по почте','story-legacy-login',{secondary:true}):'',
      btn('Продолжить игру','close',{secondary:true})));
  setStoryStatus(storyStatus);
}
function storedStory(raw){
  if(!raw)return null;
  try{
    const draft=loadState({getItem:()=>raw},0);
    return draft.stage==='select'?null:draft;
  }catch{return null;}
}
async function storyLogin(form){
  if(storyBusy||!storyAccount||storyOwner)return;
  storyBusy=true;
  const submit=form.querySelector('button[type="submit"]');
  submit.disabled=true;
  const {email,nickname,password,password2}=Object.fromEntries(new FormData(form));
  const mode=form.dataset.storyForm;
  setStoryStatus('');
  try{
    if(mode!=='legacy'){
      if(!accountNickname(nickname))throw new Error('Никнейм: 3–20 символов. Буквы одного алфавита, цифры и _. Нужна хотя бы одна буква.');
      if(mode==='signup'){
        if(!accountPassword(password))throw new Error('Пароль: от 8 символов, не больше 72 байт.');
        if(password!==password2)throw new Error('Пароли не совпадают.');
      }
    }
    form.elements.password.value='';
    if(form.elements.password2)form.elements.password2.value='';
    setStoryStatus('Связываюсь с сервером…');
    if(mode==='signup')await storyAccount.register(nickname.trim(),password);
    else if(mode==='legacy')await storyAccount.signInLegacy(email.trim(),password);
    else await storyAccount.signIn(nickname.trim(),password);
    const cloud=await storyAccount.read();
    const key=taleKey(storyAccount.owner());
    const previous=localStorage.getItem(key);
    if(cloud.snapshot){
      const raw=JSON.stringify(cloud.snapshot);
      if(!storedStory(raw))throw new Error('Облачное сохранение не распознано. Текущая игра не изменена.');
      // Do not replace any unsynced local run automatically.
      if(!previous)localStorage.setItem(key,raw);
    }else if(!previous){
      const guest=localStorage.getItem(taleKey(null));
      // The account continues the guest game; the cloud sync uploads it for
      // verification after the reload, so a refused move never blocks sign-in.
      if(storedStory(guest))localStorage.setItem(key,guest);
    }
    location.reload();
  }catch(e){storyAccount.clear();setStoryStatus(e.message);}
  finally{storyBusy=false;submit.disabled=false;}
}
async function storyDownload(){
  if(!storyOwner||storyBusy)return;
  storyBusy=true;
  try{
    const cloud=await storyAccount.read();
    const raw=cloud.snapshot&&JSON.stringify(cloud.snapshot);
    if(!storedStory(raw)){setStoryStatus('Облачного сохранения для этой истории пока нет.');return;}
    const current=localStorage.getItem(taleKey());
    if(current)localStorage.setItem(taleKey()+'.before-cloud',current);
    storySync?.stop();
    localStorage.setItem(taleKey(),raw);
    location.reload();
  }catch(e){setStoryStatus(e.message);}
  finally{storyBusy=false;}
}
function startStoryAccount(){
  if(!storyOwner)return;
  funnel?.mark('account',state.hero);
  storySync=createStorySync({account:storyAccount,getSnapshot:()=>localStorage.getItem(taleKey()),onStatus:setStoryStatus});
  storySync.start().then(result=>{
    // Another device went further along this same game: take the cloud copy.
    if(result.behind){storyDownload();return;}
    if(result.unavailable){setStoryStatus('Облачная проверка ещё не включена. Игра сохраняется в этом браузере.');return;}
    if(result.conflict)setStoryStatus('Есть разные сохранения. Игра на устройстве не перезаписана. В профиле можно загрузить облачное.');
    else if(result.revision)setStoryStatus('Сохранение в облаке подключено.');
    else setStoryStatus('Облако подключено. Гостевой режим по-прежнему доступен.');
  }).catch(error=>setStoryStatus(error.message));
}
function confirmReset(){
  if(storyOwner)return;
  sheet('reset','Начать заново?',trial7?'Только тестовая игра':trialProfile?'Только пробное прохождение':'Только текущее сохранение',`<p>Будет удалён прогресс только этой игры. Основная игра и другие сохранения не изменятся.</p>${actions(btn('Удалить прогресс','reset-confirm'),btn('Отмена','menu',{secondary:true}))}`);
}
function magicHint(id,need){
  if(state.free){
    const target=freeSource(state,id);
    const line=id==='seal'?(need==='fire'?'Под золой мокрый мох. Высуши его слабым пламенем, чтобы увидеть край плиты.':
      'Мох осыпался. Подхвати плиту Телекинезом и переверни. Не касайся её руками.')
      : target?'Собрать: '+name(target.item)+' × '+target.amount+'. Снова появится через '+clock(target.delay)+'.'
      : id==='spring'?'Растопи лёд, чтобы здесь вырос морозник.':id==='trail'?'Сдвинь валун и открой Грибную тропу.':'Подними бревно, чтобы открыть грибницу.';
    const rank=roman(state.magic[need]);
    sheet('magic-hint',NAMES[id]||'Магия','Действие · '+SPELL[need][0]+' '+rank,
      `<div class="hero-art">${img(SPELL[need][1])}<span>${line}</span></div>`+
      actions(btn('Применить: '+SPELL[need][0]+' '+rank,'hint-'+need),btn('Отойти','close',{secondary:true})),
      {data:{target:id,need}});return;
  }
  if(spell&&spell!==need){toast('Здесь нужен '+SPELL[need][0]+'. Выбери нужный дар.',true);return;}
  sheet('magic-hint',NAMES[id]||'Магия','Применение дара',`<div class="hero-art">${img(SPELL[need][1])}<span>${need==='fire'?'Зажги дрова. На этом огне можно будет варить зелья.':'Подними бревно, чтобы достать гриб для малиновки.'}</span></div>${actions(btn('Применить: '+SPELL[need][0],'hint-'+need))}`,{data:{target:id,need}});
}
function castAt(id,need){
  if(exploring()&&spell!==need){
    toast(spell?'На этот дар ничего не отзывается.':'Здесь чувствуется волшебство. Выбери дар в меню «Магия».');
    return;
  }
  if(spell!==need){magicHint(id,need);return;}
  if(dispatch({type:'CAST',spell,target:id})){spell=null;drawSpells();world?.setSpell(ritualSpell()||null);}
}
const village=villageUI({read:()=>state,place:()=>position,walk:walkBase,
  closeSheet,sheet,btn,actions,dispatch,itemImg,name,toast,lanternSheet});
// Visiting an object in another area can only approach the next doorway.
// Crossing it is a separate, local action; guidance never changes the map.
function walkBase(id,focus=false,description){
  if(isRegionalSite(id))return regional.markSite(id);
  const scene=state.free?.expansion?.scene;
  const destination=id==='bog-herbalist'?'swamp':Object.keys(SCENES).find(k=>SCENES[k].entrance===id);
  if(destination&&scene!==destination)return expansion.guide(destination);
  if(scene&&id!=='bog-herbalist')return expansion.guide('village');
  if(exploring())return suggestPlace(scene==='swamp'&&id==='bog-herbalist'?'herbalist':id,description);
  return focus?world?.focus(id):world?.interact(id);
}
function focusBase(id){return walkBase(id,true);}
const regional=createRegionalUI({read:()=>state,sheet,btn,img,modal,world:()=>world,dispatch,close:closeSheet,suggestPlace,toast,
  activeMagic:()=>spell,clearMagic:()=>{spell=null;drawSpells();world?.setSpell(ritualSpell()||null);}});
let free,dominionUI,yard,flight,roam,flightOff=false;
const initFreeUI=createFreeUI=>createFreeUI({trial7,onlineNav,storyPaused:()=>apiaryPaused,read:()=>state,where:()=>position,now:validNow,clock,sheet,closeSheet,btn,actions,dispatch,regional,
  walk:walkBase,focus:focusBase,exploring,expansion:()=>expansion,late:()=>late,worldReady:()=>world?.loaded,
  estatePreview:(...args)=>world?.estatePreview(...args),startPlacement:()=>{if(state.free?.expansion?.scene){expansion.guide('village');return;}placing=true;closeSheet();if(!exploring())world.focus('place');toast('Коснись свободного участка у дома.');},
  toast,itemImg,name,img,stats,row,coin,gems,reward,note,timerMarkup,optionSwitch,settings,saveSettings,recipeSheet,
  icon:itemIcon,
  clientErrand:id=>village.encounter(id),cast:castAt,useSpell:id=>{spell=id;world?.setSpell(ritualSpell()||id);drawSpells();drawContext();},
});
const familiar=createFamiliarUI({read:()=>state,now:validNow,clock,sheet,btn,actions,close:closeSheet,dispatch,
  walk:walkBase,focus:focusBase,toast,itemImg,showGarden:bedSheet,findRare:foxFindRare,
  collection:()=>expansion.collection(), getActive:()=>expansion.active()});
const expansion=createExpansionUI({read:()=>state,now:validNow,clock,btn,actions,img,note,sheet,close:closeSheet,dispatch,late:()=>late,exploring,suggestPlace,
  walk:walkBase,world:()=>world,toast,itemImg,name,settings,workTasks,openProject:(...args)=>free.openProject(...args),openBag:(...args)=>free.bag(...args),openKapel:familiar.open,openMainGarden:bedSheet,openRecipe:recipeSheet});
const late=createLateUI({read:()=>state,clock,btn,actions,img,sheet,dispatch,modal,
  openCalendar:dailySheet,openGear:expansion.equipment,openProject:(...args)=>free.openProject(...args)});
function springHint(highlight=true){
  const a=springGuide(state,exploring());
  if(!a || panel || !position?.atShrine)return;
  if(exploring()){if(highlight)offerHint();return;}
  if(highlight)world.hintAdventure?.();
  toast('Уголёк: «'+a.hint+'»');
}
function touchSpring(){
  const a=springGuide(state,exploring());
  if(a.stage==='available'){dispatch({type:'SPRING_START'});return;}
  if(a.stage==='awaken'){dispatch({type:'SPRING_AWAKEN'});return;}
  if(a.spell){if(!exploring())springHint();else toast(a.detail);return;}
  toast(a.hint);
}
// Only the world's completed pointer gestures enter this callback. No
// button, elapsed timer or guided walk can solve either part of the ritual.
function onAdventure(event){
  if(panel || !trial7 || !playing() || cutsceneReplay || placing || !position?.atShrine)return false;
  if(!['SPRING_MOVE','SPRING_HEAT'].includes(event.type))return false;
  return dispatch(event);
}
function followSpring(){
  const a=springGuide(state,exploring());
  if(!a?.link)return;
  if(exploring()){if(a.target&&!walkBase(a.target))toast(a.hint||a.detail);return;}
  if(a.action==='fox-sense'){foxSense();return;}
  if(a.stage==='cache' && near!=='fox-cache'){
    // Following the fox is not the same as opening the treasure.
    focusBase(a.target);
    toast('Иди за каплями. Коснись тайника, чтобы открыть его.');
    return;
  }
  if(!walkBase(a.target))toast(a.detail);
}
function foxSense(){
  const a=springGuide(state,exploring());
  if(!a?.fox)return;
  if(state.free?.expansion && expansion.active() && expansion.active()!=='kapel'){
    toast('Позови Капеля в активный слот.');expansion.collection();return;
  }
  if(state.free?.expansion?.scene){expansion.guide('village');return;}
  if(exploring()&&a.stage==='sense'&&!position?.atShrine&&near!=='kapel'){walkBase('kapel');return;}
  if(a.stage==='sense'){dispatch({type:'FOX_SENSE'});return;}
  if(a.stage==='cache'){followSpring();return;}
  // At low bond, highlight a new place to try Telekinesis. Lessons are
  // recorded by the ledger, not by opening the card or following a route.
  const {xp,xpDust}=familiarStatus(state,validNow());
  const stones=free.sourceData('dust').filter(n=>!n.locked);
  const source=(xp<15?stones.find(n=>n.ready&&!xpDust.includes(n.id)):null) || stones[0];
  if(!source || !source.ready){
    toast(source?'Капель ждёт. Пыль появится через '+clock(source.remainingMs)+'.':'Капель не чует новых следов.');
    return;
  }
  focusBase(source.id);
  toast('Капель чует руническую пыль! Коснись камня и примени Телекинез.');
}
function foxFindRare(){
  const groups=[['rare','frost'],['dust','resin']];
  const ready=ids=>ids.flatMap(id=>free.sourceData(id)).filter(n=>n.ready).sort((a,b)=>a.distance-b.distance)[0];
  const source=ready(groups[0])||ready(groups[1]);
  if(!source){toast('Поблизости нет свежих магических следов.');return;}
  focusBase(source.id);
  toast('Капель учуял след: '+name(source.item).toLowerCase()+'. Сбор остаётся за тобой.');
}
function onInteract(id){
  if(panel||!playing()||cutsceneReplay||!id)return;
  if(flight?.interact(id))return;
  if(palette){palette=false;drawSpells();drawWork();}
  if(id.startsWith('pv/')&&villageMode()==='roam'&&state.orders)return roam.story();
  if(id.startsWith('pv/'))return dominionUI.visit(id.slice(3));
  if(id==='bog-herbalist'&&free.encounter(id))return;
  if(regional.encounter(id)||late.encounter(id)||expansion.encounter(id))return;
  if(state.free?.adventure){
    if(id==='shrine'){touchSpring();return;}
    if(id==='kapel'){if(state.free.adventure.claimed)familiar.open();else foxSense();return;}
    if(id==='fox-cache'){dispatch({type:'FOX_CACHE'});return;}
    if(id===CACHE2_TARGET){dispatch({type:'FOX_CACHE2',target:id});return;}
    if(id===WATER_TARGET){familiar.water();return;}
  }
  if(free.encounter(id)||village.encounter(id))return;
  const source=freeSource(state,id,validNow());
  if(source?.remainingMs){toast(name(source.item)+' · снова через '+clock(source.remainingMs));return;}
  if(id==='cat'){catSheet();return;}
  if(id==='bellows'){bellowsSheet();return;}
  const need=requiredSpell(id);
  if(need){castAt(id,need);return;}
  if(cleanupText[id]&&!state.cleaned.includes(id)){if(trial7)dispatch({type:'CLEAN',id});else cleanSheet(id);return;}
  if(/^(wood|stone|herb|mushroom|dust|rare)\d*$/.test(id)){
    if(dispatch({type:'GATHER',id})&&source){
      const left=Math.max(0,(state.nodes[id]?.readyAt||0)-validNow());
      if(left)toast(name(source.item)+' +1 · Снова через '+clock(left));
    }
    return;
  }
  if(id==='hearth'){
    if(state.stage==='repair'&&!state.hearthRepaired){repairSheet(id);return;}
    if(state.stage==='upgrade'){upgradeSheet();return;}
    sheet('hearth','Печка','Дом',`<div class="hero-art">${img(art(state.hearthLit?'hearth-lit':'hearth-broken'))}<span>${state.hearthLit?'Тепло и запах дыма. Здесь впервые стало по-настоящему уютно.':'Старая печь ждёт ремонта.'}</span></div>${actions(state.hearthLit?btn('Улучшения мастерской','open-workshop'):'',btn('Продолжить','close',{secondary:true}))}`);return;
  }
  if(id==='cauldron'){if(!state.potLevel&&state.stage==='repair')repairSheet(id);else recipeSheet();return;}
  if(id==='goran'){goranSheet();return;}
  if(id==='veda'){vedaSheet();return;}
  if(id==='bird'){birdSheet();return;}
  if(id==='bed'){bedSheet();return;}
  if(id==='lantern'){lanternSheet();return;}
  if(id==='cart'){
    if(order()?.target==='cart'&&['contract','sell'].includes(state.stage))orderSheet();
    else sheet('talk','Тележка лекаря','Дорога в деревню',`<p>Лекарь проезжает мимо поляны. Скоро он снова вернётся за настоем.</p>${actions(btn('Вернуться','close'))}`);return;
  }
  if(id==='log'){toast(state.logMoved?'Бревно уже поднято.':'Сначала приведи дом в порядок. Потом бревно можно будет поднять Телекинезом.');return;}
  if(id==='trail'){toast(state.trailOpen?'Проход открыт.':'Камень тяжёлый. Нужно изучить Телекинез II.');return;}
  if(spell)toast('Здесь этот дар не нужен.',true);
}
function chooseSpell(id){
  if(!SPELL[id]||!playing()||!(state.magic[id]>0))return;
  if(ritualSpell()){palette=false;drawSpells();drawWork();springHint();return;}
  palette=false;drawWork();spell=spell===id?null:id;drawSpells();world?.setSpell(spell);drawContext();
  if(spell)toast(SPELL[spell][0]+' выбран. Коснись нужного объекта.');
}
function goToGoal(){
  if(free&&state.free&&screenGoal().apiary)return dominionUI.show('story');
  if(exploring()){offerHint();return;}
  closeSheet();const goal=screenGoal();
  if(state.free?.expansion?.scene){expansion.hint();return;}
  if(goal.id==='forest'){
    const view=expView(state,validNow());
    if(view?.scenes.forest&&!view.scenes.forest.available){
      if(view.lens?.owned&&!view.lens.equipped)expansion.equipment();else free.grimoire();
      return;
    }
  }
  if(goal.target==='shrine'||goal.target==='fox-cache'){followSpring();return;}
  if(goal.target==='place'){world?.focus('place');toast('Коснись одного из свободных участков на поляне.');return;}
  if(!goal.target){toast(goal.detail);return;}
  if(goal.scene&&state.free?.expansion?.scene!==goal.scene){expansion.guide(goal.scene);return;}
  if(!walkBase(goal.target)){world?.focus(goal.target);toast(goal.detail);}
}
const hintKey=g=>[state.free?.expansion?.scene,g.id,g.target,g.title,g.stage].join('/');
const sameHint=g=>hintSubject?.key===hintKey(g);
function dismissHint(returnFocus=false){
  if(!hintSubject)return false;
  const {withinJournal}=hintSubject;
  hintSubject=null;
  if(withinJournal){
    const box=$('eco-journal-hint'),button=modal.querySelector('[data-action="go"]');
    if(box){box.hidden=true;box.replaceChildren();}
    button?.setAttribute('aria-expanded','false');
    if(returnFocus)button?.focus({preventScroll:true});
  }else{
    $('eco-explore-hint').hidden=true;$('eco-explore-hint').replaceChildren();
    $('eco-guide').hidden=false;$('eco-quest-hide').hidden=false;
    $('eco-guide').setAttribute('aria-expanded','false');
    if(returnFocus)$('eco-guide').focus({preventScroll:true});
  }
  return true;
}
function offerHint(){
  const withinJournal=panel==='book',g=screenGoal();
  if(panel&&!withinJournal)closeSheet();
  if(sameHint(g)&&hintSubject.withinJournal===withinJournal){dismissHint(true);return;}
  dismissHint();world?.markSuggestion?.(null);
  const box=$(withinJournal?'eco-journal-hint':'eco-explore-hint');if(!box)return;
  hintSubject={key:hintKey(g),withinJournal};
  clearTimeout(toastTimer);$('eco-toast').hidden=true;
  box.innerHTML=hintMarkup(hintText(state,g),!!g.target);
  box.hidden=false;
  if(withinJournal)modal.querySelector('[data-action="go"]')?.setAttribute('aria-expanded','true');
  else {$('eco-guide').hidden=true;$('eco-quest-hide').hidden=true;}
  box.querySelector('p')?.focus({preventScroll:true});
}
function suggestPlace(id,text){
  if(!world?.markSuggestion?.(id))return false;
  const marked=$('eco-world').querySelector('canvas')?.hasAttribute('data-suggestion');
  toast(marked?(text||'Место отмечено ненадолго.'):'Метка снята.');
  return true;
}
function markGoal(){
  const g=screenGoal();
  if(!sameHint(g)||!g.target){dismissHint();return;}
  dismissHint();closeSheet();
  const here=state.free?.expansion?.scene;
  if(g.scene&&g.scene!==here){expansion.guide(g.scene);return;}
  const id=g.target==='place'?'bed-site':g.target,clue=g.clue!==hintText(state,g)?g.clue:undefined;
  if(here?suggestPlace(id,clue):walkBase(id,false,clue))return;
  toast(g.clue||hintText(state,g));
}
// The input latch is deliberately independent of the world clock. A tester
// may have advanced the game's time; reloading the ledger never replays UI.
let bankUnlockAt=0;
function bankAction(key,data){
  if(!trial7||!bankReady(state)||!playing()||cutsceneReplay)return;
  if(key==='bank'){
    free.premium(panel==='homestead'?data:null);
    modal.querySelector('.sheet-body').scrollTop=0;
    return;
  }
  if(panel!=='premium')return;
  if(key==='bank-back'){
    if(data?.category)free.catalogue(data.category,{selected:data.selected,reveal:true});
    return;
  }
  if(performance.now()<bankUnlockAt)return;
  const before=state.sapphires;
  if(!dispatch({type:'ECON_BANK',id:key.slice(5)},{keep:true,silent:true}))return;
  bankUnlockAt=performance.now()+650;
  const warning=modal.querySelector('.modal-notice')?.textContent;
  // Refresh all displayed prices and the old one-time gift balance without
  // stacking a confirmation or losing the chosen project/scroll position.
  free.premium(data);
  const status=modal.querySelector('[data-bank-status]');
  status.textContent='Зачислено +'+(state.sapphires-before)+' сапфиров. Списано 0 ₽.';
  status.classList.add('is-credited');
  const buttons=modal.querySelectorAll('.bank-pack:enabled');
  const focus=document.activeElement;
  for(const button of buttons){button.dataset.wait='';button.disabled=true;}
  setTimeout(()=>{
    for(const button of buttons){delete button.dataset.wait;button.disabled=false;}
    if(focus?.isConnected && document.activeElement===document.body)focus.focus({preventScroll:true});
  },650);
  if(warning)toast(warning,true);
}
modal.addEventListener('toggle',event=>{
  if(event.target.matches?.('details[data-rain-hint]')&&event.target.open)funnel?.mark('rain_hint',state.hero);
},true);
function action(actionName){
  if(actionName.startsWith('pv/'))return dominionUI.handle(actionName.slice(3));
  const data=panelData;
  if(onlineNav){
    if(actionName==='social-back'){if(socialBack)action(socialBack);else closeSheet();return;}
    if(actionName==='nav-world'){if(panel)closeSheet();else if(palette){palette=false;drawHUD();}return;}
    if(actionName==='nav-community'){openSocial(lastSocialTab);return;}
    if(actionName==='nav-settings'){onlineSettings();return;}
    if(actionName==='nav-help'){onlineHelp();return;}
    if(actionName==='nav-orders'){onlineOrders();return;}
    if(actionName==='nav-bank'){
      if(!bankReady(state))sheet('bank-locked','Банк','После спасения малиновки',
        '<p>После первого приключения здесь откроются сапфиры и наборы. Сейчас тестовые покупки недоступны.</p>');
      else bankAction('bank',data);
      return;
    }
  }
  if(actionName.startsWith('social-')&&Object.hasOwn(socialNames,actionName.slice(7))){openSocial(actionName.slice(7));return;}
  if(actionName==='show-goal-marker'&&exploring()){markGoal();return;}
  if(actionName==='close-goal-hint'){dismissHint(true);return;}
  if(actionName==='trial-profile'||actionName==='trial7-profile'){
    if(actionName==='trial-profile' && !trialProfile && panel!=='slot'){
      sheet('slot','Пробное прохождение','Отдельное сохранение',
        '<p>Здесь можно пройти начало ещё раз. Текущая игра сохранится. Если уже пробовал, продолжишь с того же места.</p>'+
        actions(btn('Открыть пробную игру','trial-profile'),btn('Назад','menu',{secondary:true})));return;
    }
    const url=new URL(location.href);
    if(actionName==='trial7-profile')url.searchParams.set('journey','trial7');
    else if(trialProfile){if(testHome)url.searchParams.set('journey','legacy');else url.searchParams.delete('journey');}
    else url.searchParams.set('journey','trial5');
    if(persist())location.assign(url.href);else toast('Сохранение недоступно. Сейчас переключаться небезопасно.',true);
    return;
  }
  if(actionName==='palette'){if(placing){placing=false;render();}palette=!palette;drawHUD();return;}
  if(actionName==='cancel-place'){placing=false;render();return;}
  if(placing&&!panel&&actionName!=='place'){placing=false;render();}
  if(actionName==='bank'||actionName.startsWith('bank-'))return bankAction(actionName,data);
  if(playing()&&!cutsceneReplay&&(regional.action(actionName,panel,data)||late.action(actionName,panel,data)||expansion.action(actionName,panel,data)))return;
  if(state.free?.adventure && !cutsceneReplay){
    if(actionName==='spring-go'){closeSheet();followSpring();return;}
    if(actionName==='spring-hint'){springHint();return;}
    if(actionName==='fox-sense'){closeSheet();foxSense();return;}
    if(familiar.action(actionName,panel,data))return;
  }
  if(playing()&&!cutsceneReplay&&(free.action(actionName,panel,data)||village.action(actionName,panel,data)))return;
  if(actionName==='grimoire'){free.grimoire();return;}
  if(actionName==='first-fire'||actionName==='first-tk'){
    closeSheet();spell=null;chooseSpell(actionName==='first-fire'?'fire':'telekinesis');return;
  }
  if(actionName==='story-profile'||actionName==='story-signup'||actionName==='story-legacy-login'){
    if(actionName==='story-signup')setStoryStatus('');
    storyProfileSheet(actionName==='story-signup'?'signup':actionName==='story-legacy-login'?'legacy':'login');return;
  }
  if(actionName==='story-download'){
    sheet('story-profile','Загрузить облачную игру?','Локальная копия останется в этом браузере',
      actions(btn('Загрузить и продолжить','story-download-confirm'),btn('Отмена','story-profile',{secondary:true}))+'<p data-story-status role="status"></p>');
    return;
  }
  if(actionName==='story-download-confirm'){storyDownload();return;}
  if(actionName==='story-logout'){storySync?.stop();storyAccount.clear();location.reload();return;}
  if(actionName==='choose-witch'||actionName==='choose-warlock'){chosen=actionName.slice(7);showSelection();return;}
  if(actionName==='start-story'){if(dispatch({type:'SELECT',hero:chosen},{silent:true})){showExile();playMusic()}return;}
  if(actionName==='cutscene-next'){cutscene?.next();return;}
  if(actionName==='skip-cutscene'){endIntro();return;}
  if(actionName==='close'){const knocked=knockPending;knockPending=false;closeSheet();
    if(knocked)toast('Уголёк: «Этот знак на пере… я его где-то видел».');return;}
  if(actionName==='book'){bookSheet();return;}
  if(['hide-quest','toggle-quest','toggle-route','hide-investment','toggle-investment'].includes(actionName)){changeGuidance(actionName);return;}
  if(actionName==='bag'){bagSheet();return;}
  if(actionName==='menu'){menuSheet();return;}
  if(actionName==='homestead'){homesteadSheet();return;}
  if(actionName==='daily'){dailySheet();return;}
  if(actionName==='daily-claim'){if(dispatch({type:'DAILY'}))dailySheet();return;}
  if(actionName==='replay-intro'){closeSheet();showExile(true);return;}
  if(actionName==='reset'){confirmReset();return;}
  if(actionName==='reset-confirm'){if(storyOwner)return;releaseWorld();state=resetState(storage);placing=palette=false;settings.saving=null;settings.expSaving=null;settings.investmentVisible=!trial7;saveSettings();saveState(state,storage);closeSheet(false);spell=null;chosen='witch';catLine=0;bgm?.pause();render();startOpening();return;}
  if(actionName==='music'||(sound&&actionName==='effects')){
    settings[actionName]=!settings[actionName];saveSettings();
    if(sound){sound.setSettings(settings);sound.unlock();playMusic();
      modal.querySelector(`[data-action="${actionName}"]`)?.setAttribute('aria-checked',String(settings[actionName]));
    }else{if(settings.music)playMusic();else bgm.pause();menuSheet();}
    return;
  }
  if(actionName==='go'){goToGoal();return;}
  if(actionName==='interact'){
    if(state.free?.expansion?.scene){
      if(position?.sceneTarget&&!position.sceneLoading)world?.visit(position.sceneTarget,true);
      return;
    }
    if(near)world?.interact(near);else if(!exploring())goToGoal();return;}
  if(actionName.startsWith('spell-')){chooseSpell(actionName.slice(6));return;}
  if(actionName.startsWith('hint-')&&panel==='magic-hint'&&data?.target&&data.need===actionName.slice(5)){
    closeSheet();spell=data.need;castAt(data.target,data.need);return;
  }
  if(actionName.startsWith('hint-')){closeSheet();const id=actionName.slice(5);spell=null;chooseSpell(id);return;}
  if(actionName==='open-cat'){catSheet();return;}
  if(actionName==='cat-talk'){
    const first=!state.cat.talked;
    if(first)dispatch({type:'CAT_TALK'},{keep:true});
    if(storyProfile||!first)catLine++;
    world?.reactCat?.();catSheet();return;
  }
  if(actionName==='cat-pet'){if(!state.cat.petted)dispatch({type:'CAT_PET'},{keep:true});else toast('Уголёк довольно мурлычет.');world?.reactCat?.();catSheet();return;}
  if(actionName==='cat-teach'){heatLesson();return;}
  if(actionName==='teach-confirm'){if(dispatch({type:'CAT_TEACH'},{keep:true})){world?.reactCat?.();catSheet();}return;}
  if(actionName==='open-workshop'){workshopSheet();return;}
  if(actionName==='open-bellows'){bellowsSheet();return;}
  if(actionName==='buy-bellows'){if(dispatch({type:'BUY_BELLOWS'},{keep:true}))workshopSheet();return;}
  if(actionName==='pack-reheat'){const b=brewStatus(state,validNow());if(b&&dispatch({type:'PACK_REHEAT',orderId:b.orderId},{keep:true}))recipeSheet();return;}
  if(actionName==='brew-tend'){const b=brewStatus(state,validNow());if(b&&dispatch({type:'BREW_TEND',orderId:b.orderId,startedAt:b.startedAt},{keep:true}))recipeSheet();return;}
  if(actionName==='brew-accelerate'){accelerationSheet();return;}
  if(actionName==='brew-accelerate-confirm'){const b=brewStatus(state,validNow());if(b?.ready){recipeSheet();return;}if(data&&dispatch({type:'BREW_ACCELERATE',...data},{keep:true}))recipeSheet();return;}
  if(actionName==='open-upgrade'){upgradeSheet();return;}
  if(actionName==='open-pot-upgrade'){potUpgradeSheet();return;}
  if(actionName==='open-recipe'){recipeSheet();return;}
  if(actionName==='pot-upgrade'){if(dispatch({type:'POT_UPGRADE'}))recipeSheet();return;}
  if(actionName==='extra'){extraSheet();return;}
  if(actionName.startsWith('extra-')){const kind=actionName.slice(6),o=extraOrders(state,validNow()).find(x=>x.kind===kind);if(o)dispatch({type:'EXTRA',kind,orderId:o.id});return;}
  if(actionName==='clean'){dispatch({type:'CLEAN',id:data});return;}
  if(actionName==='repair'){dispatch({type:'REPAIR',target:data});return;}
  if(actionName==='place'){
    if(dispatch({type:'PLACE',position:data,valid:true},{silent:!!state.free})&&state.free)free.builtBed();
    return;
  }
  if(actionName==='garden-back'){bedSheet();return;}
  if(actionName==='garden-upgrade-2'){confirmGarden();return;}
  if(actionName==='garden-upgrade-1'||actionName==='garden-confirm-2'){
    if(dispatch({type:'GARDEN_UPGRADE',step:actionName.slice(-1)},{keep:true}))bedSheet();
    return;
  }
  if(actionName==='upgrade'){dispatch({type:'UPGRADE',spell:'telekinesis'});return;}
  if(actionName.startsWith('buy-')){dispatch({type:'BUY',item:actionName.slice(4)});return;}
  if(actionName.startsWith('settle-')){if(dispatch({type:'SETTLE',choice:actionName.slice(7)}))doneSheet();return;}
  if(actionName.startsWith('add-')){
    if(dispatch({type:'ADD',item:actionName.slice(4),orderId:order()?.id},{keep:true})){recipeSheet();}return;
  }
  const map={goran:'GORAN',heal:'HEAL',contract:'CONTRACT',sell:'SELL',veda:'VEDA',plant:'PLANT',harvest:'HARVEST',bird:'BIRD',lantern:'LANTERN',brew:'BREW',batch:'BATCH',craft:'CRAFT',collect:'COLLECT'};
  if(map[actionName]){
    const withOrder=['contract','sell','brew','batch','craft','collect'].includes(actionName);
    const ok=dispatch({type:map[actionName],...(withOrder?{orderId:order()?.id}:{})});
    if(ok&&actionName==='heal'&&state.free)free.welcome();
    if(ok&&['brew','batch','craft'].includes(actionName))recipeSheet();
    if(ok&&actionName==='plant')bedSheet();
    if(ok&&actionName==='sell'&&state.stage==='done')doneSheet();
    return;
  }
}
function tick(active=true){
  if(!free)return;
  const now=validNow();
  if(!playing())return;
  // A suspended device may never fire visibilitychange. A pause is not a
  // personal sale. Hired sellers still use the full elapsed wall time.
  const present=active&&!document.hidden&&now-state.now<=2500;
  const old=state,newer=reduce(state,{type:'TICK',now,active:present});
  if(newer.ok)state=newer.state;
  // Timed upgrades need to affect the map immediately, even when the
  // player hasn't interacted since ordering the work. Refresh only once.
  const finished=Object.entries(state.free?.expansion?.economy?.upgrades||{})
    .filter(([,at])=>Number.isSafeInteger(at)&&at>old.now&&at<=state.now).map(([id])=>id);
  if(finished.length&&panel==='homestead'){
    const {category,selected}=panelData;
    free.catalogue(category,{...panelData,...(finished.includes(selected)?{before:old,message:'Готово!'}:{})});
  }
  // Only announce a readiness transition seen live, never an old completed
  // offline batch or a timer replay. The actual collection remains explicit.
  if (!document.hidden && state.now-old.now<3000 && old.brewing && state.brewing &&
      old.brewing.readyAt>old.now && state.brewing.readyAt<=state.now) sound?.play('potion');
  if (finished.length && !document.hidden && state.now-old.now<3000) sound?.play('upgrade');
  // Persist actual timed receipts, not every frame of the sales clock.
  const traded=old.history!==state.history||old.coins!==state.coins||old.sapphires!==state.sapphires;
  // A delivery or a new regional encounter changes the world without a sale.
  const before=old.free?.expansion,after=state.free?.expansion;
  const beforeRoad=before?.regional,afterRoad=after?.regional,beforeForest=before?.forestRegion,afterForest=after?.forestRegion;
  const beforeSwamp=before?.swampRegion,afterSwamp=after?.swampRegion;
  const regionalChanged=beforeRoad?.cargo!==afterRoad?.cargo||beforeRoad?.caravan!==afterRoad?.caravan||
    beforeForest?.cargo!==afterForest?.cargo||beforeForest?.irrigation!==afterForest?.irrigation||beforeForest?.seeds!==afterForest?.seeds||
    beforeSwamp?.cargo!==afterSwamp?.cargo||beforeSwamp?.lights!==afterSwamp?.lights||beforeSwamp?.basket!==afterSwamp?.basket;
  if(panel==='daily'&&(traded||now>=panelData?.resetAt))dailySheet();
  if(panel==='homestead'&&traded&&!finished.length&&panelData?.category)free.catalogue(panelData.category,panelData);
  if(traded||regionalChanged||finished.length||JSON.stringify(old.gathered)!==JSON.stringify(state.gathered)||JSON.stringify(old.daily)!==JSON.stringify(state.daily)){render();persist();}
  else drawHUD();
  if(panel==='pv-story')dominionUI.tick(modal);
  if(panel){free.tick(modal);familiar.tick(modal);expansion.tick(modal);late.tick(panel,panelData,traded);regional.tick(panel,panelData);}
  if(panel==='brew-rush'||(panel==='recipe'&&!heatFrame))refreshBrewUI();
  for(const node of modal.querySelectorAll('[data-timer]')){
    const t=node.dataset.timer==='brew'?state.brewing:state.crop;if(!t)continue;
    const left=Math.max(0,t.readyAt-now),duration=t.readyAt-(t.startedAt??t.plantedAt);
    node.querySelector('[data-time]').textContent=left?clock(left):'Готово!';
    if(!left&&node.dataset.timer==='bed')node.querySelector('small').textContent=gardenHint(left);
    node.querySelector('.timer-track i').style.width=100*Math.max(0,Math.min(1,1-left/Math.max(duration,1)))+'%';
    const button=modal.querySelector(node.dataset.timer==='brew'?'[data-action="collect"]':'[data-action="harvest"], [data-action="exp-harvest-bed"]');
    if(button)button.disabled=left>0;
  }
}
$('eco-app').addEventListener('submit',e=>{if(e.target.matches('form[data-story-form]')){e.preventDefault();storyLogin(e.target);}});
$('eco-app').addEventListener('click',e=>{
  const reveal=e.target.closest('button[data-story-reveal]');
  if(reveal){
    const input=reveal.parentElement.querySelector('input'),show=input.type==='password';
    input.type=show?'text':'password';reveal.setAttribute('aria-pressed',String(show));
    reveal.setAttribute('aria-label',(show?'Скрыть':'Показать')+' пароль');reveal.textContent=show?'Скрыть':'Показать';
    return;
  }
  const el=e.target.closest('button[data-action]');if(!el||el.disabled)return;
  e.preventDefault();if(e.isTrusted)sound?.unlock();
  const before=state;action(el.dataset.action);
  if(before===state && /^(menu|close|book|bag|village|homestead|daily|premium|bank|bank-back|palette|nav-(world|community|bank|settings|help|orders)|social-(chat|mail|rank|coven|profile|back|contract)|home-(house|brew|garden|magic)|project-.+|preview-.+|cancel-project|choose-(witch|warlock))$/.test(el.dataset.action))sound?.play('tap');
});
$('eco-app').addEventListener('input',e=>{
  const el=e.target.closest('input[data-audio-volume]');if(!el||!sound)return;
  const key=el.dataset.audioVolume;
  if(!['musicVolume','effectsVolume'].includes(key))return;
  settings[key]=Math.max(0,Math.min(100,Number(el.value)||0));
  el.nextElementSibling.textContent=settings[key]+'%';sound.setSettings(settings);if(e.isTrusted)sound.unlock();
});
$('eco-guide').addEventListener('click',goToGoal);
$('eco-app').addEventListener('change',e=>{if(e.target.matches('[data-audio-volume]')&&sound)saveSettings();});
window.addEventListener('keydown',e=>{if(e.key==='Escape'&&!e.defaultPrevented){if(cutsceneReplay||state.stage==='expulsion'){e.preventDefault();endIntro();return;}if(dismissHint(true))return;if(panel)closeSheet();else if(palette){palette=false;drawSpells();drawWork();}else if(placing){placing=false;render();}else if(spell){spell=null;drawSpells();world?.setSpell(ritualSpell()||null);}else if(playing()&&world)menuSheet();}});
if(storyOwner){
  window.setInterval(refreshUnread,60_000);
  window.addEventListener('online',refreshUnread);
  document.addEventListener('visibilitychange',refreshUnread);
  void refreshUnread();
}
window.addEventListener('pagehide',()=>{persist();sound?.visible(false);bgm?.pause();});
window.addEventListener('pageshow',e=>{if(e.persisted&&!document.hidden)sound?.visible(true);});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){sound?.visible(false);persist();bgm?.pause();}
  else{tick(false);playMusic();sound?.visible(true);funnel?.open(state.hero);}
});
if(sound){
  const gesture=e=>{if(e.isTrusted)sound.unlock();};
  $('eco-app').addEventListener('pointerdown',e=>{if(e.pointerType==='mouse')gesture(e);},true);
  $('eco-app').addEventListener('pointerup',e=>{if(e.pointerType!=='mouse')gesture(e);},true);
  $('eco-app').addEventListener('click',e=>{if(!e.detail)gesture(e);},true);
  window.addEventListener('keydown',gesture,true);
}else $('eco-app').addEventListener('pointerdown',()=>{if(playing()&&bgm.paused)playMusic()},{once:true});
const worldHost=$('eco-world'), loadingPanel=worldHost.firstElementChild;
const worldEvents={onInteract,onAdventure,onAdventureHint:()=>springHint(false),trial7,
  onExpansion:event=>!panel&&!cutsceneReplay&&expansion.puzzle(event),
  onExpansionHint:text=>!panel&&toast(text),
  onExitExpansion:()=>!panel&&!cutsceneReplay&&expansion.leave(),
  onSceneLink:scene=>!panel&&!cutsceneReplay&&expansion.enter(scene),
  onPosition:update=>{
    const crossed=trial7 && (!!position?.atShrine!==!!update.atShrine || position?.scene!==update.scene);
    const changed=near!==update.near||position?.sceneTarget!==update.sceneTarget||position?.sceneLoading!==update.sceneLoading;
    const prior=position;
    near=update.near;position=update;
    if(sound)playMusic();
    if(sound && prior && prior.scene===update.scene && !panel && playing() && !cutsceneReplay && !update.sceneLoading){
      const stride=update.walked-prior.walked, now=performance.now();
      if(stride>0&&stride<80&&Math.floor(update.walked/55)!==Math.floor(prior.walked/55)&&now-stepAt>=290){
        stepAt=now;sound.play('footstep');
      }
    }
    if(crossed){drawHUD();world?.setSpell(ritualSpell()||spell);}
    else if(changed)drawContext();
  },onPlaceBed:placeSheet};

// Start during the exile sequence (including an interrupted one), never while
// browsing heroes. A loaded game goes straight to its saved world and scene.
let worldRequest;
async function startWorld(){
  // Keep the journal, estate and shop sheets out of the hero picker.
  const request=worldRequest=Promise.all([import('./world.js'),import('./freeUI.js')]);
  try{
    const [{createWorld},{createFreeUI,createDominionUI,createYard,createFlight,createRoam}]=await request;
    if(request!==worldRequest)return;
    free??=initFreeUI(createFreeUI);
    dominionUI??=createDominionUI({read:()=>state,sheet,dispatch,toast,track:trackApiary,closeSheet,mark:key=>funnel?.mark(key,state.hero)});
    roam??=createRoam({hud:$('eco-hud'),world:()=>world,read:()=>state,dispatch,settings,saveSettings,mode:setMode,now:validNow,sound,toast,act:action});
    yard??=createYard({leave:()=>setMode('roam'),hud:$('eco-hud'),world:()=>world,read:()=>state,dispatch,show:key=>dominionUI.show(key),sound,mark:key=>funnel?.mark(key,state.hero)});
    flight??=createFlight({hud:$('eco-hud'),world:()=>world,read:()=>state,dispatch,now:validNow,menu:menuSheet,
      leave:()=>{if(newVillage())return setMode('roam');flightOff=true;render();}});
    const game=world=createWorld(worldHost,{...worldEvents,heroId:state.hero,bootState:state});
    // Project the latest state before the first frame, even after a fast skip.
    render();
    await game.loaded;
    if(world===game)render();
  }catch(error){
    if(request!==worldRequest)return;
    console.error('Не удалось открыть карту',error);
    worldHost.textContent='Не удалось загрузить карту. Обнови страницу.';
  }
}
function releaseWorld(){
  roam?.update(false,false);flight?.update(false);flightOff=false;
  yard?.update(null);
  worldRequest=null;
  world?.destroy();
  world=position=near=null;
  delete $('eco-app').dataset.scene;
  appliedGuide=undefined;
  worldHost.replaceChildren(loadingPanel);
}

render();if(state.stage==='select')startOpening();else if(state.stage==='expulsion'){if(emberGame())endIntro();else showExile();}else intro.hidden=true;
setInterval(tick,350);
// Don't run a permanent second animation loop on the world map.
let heatFrame;
function animateHeat(){
  heatFrame=null;
  if(!state.brewing||!(panel==='recipe'||panel==='brew-rush'))return;
  refreshBrewUI();
  if(state.brewing.readyAt>validNow()&&modal.querySelector('[data-heat-meter]'))heatFrame=requestAnimationFrame(animateHeat);
}

startStoryAccount();
