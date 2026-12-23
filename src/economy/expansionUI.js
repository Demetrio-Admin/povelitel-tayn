import { SAPPHIRE_FAMILIARS, sapphireOffer } from './sapphireFamiliars.js';
import './expansionUI.css';
import { plotHost, packPlots } from './packEffects.js';
import {purchasedSection,purchasedIsOpen} from './catalogueUI.js';
import { expansionStatus, walkReason } from './expansionProgress.js';
import * as economy from './expansionEconomy.js';
import * as inventory from './expansionInventory.js';
import * as pets from './expansionFamiliars.js';
import { freePremium } from './freeEconomy.js';
import { wildsLock } from './wilds.js';

// The journal describes geography, never a list of teleport destinations.
// All links point at the first *physical* landmark on the way.
export const SCENES = Object.freeze({
  garden: { title:'Зачарованный сад Веды', entrance:'veda-garden', place:'Сад Веды', way:'На запад от доски объявлений' },
  mill: { title:'Мельница Гордея', entrance:'mill', place:'Мельница', way:'На северо-восток от доски объявлений' },
  chamber: { title:'Тайная комната мельника', parent:'mill', entrance:'passage-chamber', place:'Тайная комната', way:'Дверь слева от колеса' },
  forest: { title:'Лес, который забыл весну', entrance:'forest-gate', place:'Лес', way:'Тропа на север от доски объявлений' },
  road: { title:'Торговый тракт', entrance:'trade-road', place:'Торговый тракт', way:'Через указатель у мельницы', picture:'inn' },
  station: { title:'Станция Гильдии', parent:'road', entrance:'passage-station', place:'Станция', way:'Под грузовой платформой на тракте', picture:'pump' },
  town: { title:'Торговый городок', parent:'road', entrance:'passage-town', place:'Городок', way:'По дороге караванов', picture:'fair-stall' },
  swamp: { title:'Болота шепчущих огней', parent:'forest', entrance:'passage-swamp', place:'Болота', way:'Через лес, под аркой у дуба' },
});
const village = { place:'Деревня' };
const placeName = id=>SCENES[id]?.place||village.place;
export function waypoint(current,target) {
  const dest=SCENES[target];
  if(current===target)return null;
  if((dest?.parent||null)===(current||null)&&dest)return {id:dest.entrance,place:dest.place};
  if(current)return {id:'scene-exit',place:placeName(SCENES[current]?.parent)};
  if(!dest)return null;
  const first=SCENES[dest.parent]||dest;
  return {id:first.entrance,place:first.place};
}
export const FAMILIARS=Object.freeze({
  ...SAPPHIRE_FAMILIARS,
  kapel: { title:'Капель', role:'Водяной лисёнок', art:'./assets/economy/world/spring/fox-sit.webp', unlock:'Пробуди Спящий родник.', ability:'Чутьё, водные проходы и садовая роса.' },
  veresk: { title:'Вереск', role:'Лесной оленёнок', unlock:'Освободи Вереска в лесу.', ability:'Корневые тропы и восстановление леса.' },
  owl: { title:'Лунная сова', role:'Хранительница отражений', unlock:'Освободи сову в болотных руинах.', ability:'Астральные следы и скрытые знаки.' },
  kryazh: { title:'Кряж', role:'Каменный барсучок', art:'./assets/economy/late/kryazh.webp',
    unlock:'После спасения станции пройди испытание. Договор: 220 монет, туманная мята и живой корень.', ability:'Удерживает механизмы, пока ты работаешь в другом месте.' },
  trill: { title:'Трель', role:'Ярмарочная сойка', art:'./assets/economy/late/trel.webp',
    unlock:'Встреть её на ярмарке. Договор станет доступен после 10-го этапа.', ability:'Запоминает звуки и повторяет их в другом месте.' },
  salamander: { title:'Огненная саламандра', role:'Тестовый премиум', unlock:'Тестовая лавка.', ability:'Ручная помощь у котла.' },
  griffin: { title:'Серебряный грифон', role:'Тестовый премиум', unlock:'Тестовая лавка.', ability:'Чутьё на редкое сырьё и усиление сбора.' },
  dragon: { title:'Астральный дракон', role:'Тестовый премиум', unlock:'Тестовая лавка.', ability:'Находки среди астральных следов.' },
});
const art=id=>'./assets/economy/expansion/'+id+'.webp';
export const petImage=id=>FAMILIARS[id]?.art||art(id);
const escape=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const roman=n=>['','I','II','III','IV','V'][n]||'';
const cash=n=>Number(n||0).toLocaleString('ru-RU');
const secondary={secondary:true};
const emptySto={bagUsed:0,bagLimit:50,chestUsed:0,chestLimit:100,chestReady:false,chest:{},overflow:{},upgrades:[]};
export const hasExpansion=s=>!!s.free?.expansion;
export const expView=(s,now)=>hasExpansion(s)?expansionStatus(s,now):null;
export const expStorage=s=>hasExpansion(s)?inventory.storageStatus(s):null;
export const expGarden=(s,now)=>hasExpansion(s)?economy.expandedGardenStatus(s,now):null;
export const iconFile=id=>!id?'./assets/sprites/icon_bundle.webp':id.includes('/')?'./'+id.replace(/^\.\//,''):
  './assets/sprites/'+(id.startsWith('icon_')?'':'icon_')+id+(id.endsWith('.webp')?'':'.webp');
export const expHouse=(s,now)=>hasExpansion(s)?economy.expansionShop(s,now):null;
export const estateCharms=s=>hasExpansion(s)?[...economy.estateGemOffers(s),economy.hearthCharm(s)].filter(Boolean):[];
// Different receipts, one wallet. Both the catalogue and pinned goals must
// quote the current step (not yesterday's price for expanding the bag).
export function catalogueSapphires(s) {
  if(!hasExpansion(s))return [];
  const bag=expStorage(s).upgrades.find(o=>o.id==='bag');
  return [
    ...estateCharms(s).map(o=>({...o,receipt:'ECON_PREMIUM'})),
    ...freePremium(s).map(o=>({...o,currency:'sapphire',receipt:'FREE_PREMIUM',day:o.id==='tray'?2:1})),
    ...(bag?[{...bag,day:1,receipt:'STORE_EXPAND',icon:'assets/ui/craft-bag.webp',owned:bag.final,
      title:bag.final?'Сумка':bag.title,text:bag.final?'Максимум: '+bag.limit+' предметов.':
        'Вместимость: '+bag.limit+' → '+(bag.limit+bag.add)+' предметов.'}]:[]),
  ];
}
export function expItem(id) {
  const x = economy.expansionItemDefinitions?.[id];
  return x ? (typeof x==='string'?{title:x}:x) : null;
}

function readChest(obj){return Object.entries(obj||{}).filter(([,n])=>Number(n)>0)}
export function createExpansionUI({read,now,clock,btn,actions,img,note,sheet,close,dispatch,walk,world,toast,itemImg,name,settings,workTasks,openBag,openKapel,openMainGarden,openRecipe,openProject,late,exploring,suggestPlace}) {
  const a=()=>expView(read(),now());
  const sto=()=>expStorage(read())||emptySto;
  const shop=()=>expHouse(read(),now());
  const heading=t=>`<h3 class="folio-heading">${t}</h3>`;
  const line=(t,small,status,key,pic,disabled=false)=>
    `<button type="button" class="folio-row exp-choice${disabled?' is-locked':''}" data-action="${key}" ${disabled?'disabled':''}>
      ${pic?img(pic):''}<span><strong>${escape(t)}</strong><small>${escape(small)}</small>${status?'<em>'+escape(status)+'</em>':''}</span><i aria-hidden="true">›</i></button>`;
  const section=(items)=>`<div class="folio-list">${items.join('')}</div>`;
  const status=(scene)=>a()?.scenes?.[scene];
  const sceneNow=()=>a()?.scene;
  const active=()=>a()?.familiar?.active;
  const canAct=(scene)=>sceneNow()===scene && !!status(scene)?.available && world()?.getScene?.()===scene;
  const transaction=(event,again)=>{if(dispatch(event,{keep:true,silent:true}))again?.();};
  const petSettings=(id)=>pets.expansionPetStatus?.(read(),id,now());
  let hintStep, hintCount=0;
  const taskLabel=(deadline,t=now())=>deadline>t?clock(deadline-t):'Готово';
  function workMarkup(goal) {
    const tasks=workTasks().filter(([id])=>sceneNow()||goal?.target!==id);
    if(!tasks.length)return '';
    return heading('В работе')+'<div class="exp-work-list">'+tasks.map(([id,title,entry])=>
      `<button type="button" class="secondary" data-action="${id==='late-line'?id:'walk-'+id}"><span>${title}</span> <b data-exp-task-time="${entry.readyAt}">${taskLabel(entry.readyAt)}</b></button>`).join('')+'</div>';
  }

  function displaySceneGoal(view=a()) {
    const id=view?.scene, q=view?.scenes?.[id];
    if(!q||!SCENES[id])return null;
    return {title:SCENES[id].title,detail:q.detail||q.objective||q.intro,target:q.focus,hint:q.hint,clue:q.clue,scene:id};
  }
  function journalMarkup(goal){
    const data=a();if(!data)return '';
    const id=data.scene, current=data.scenes[id], next=data.lead,wandering=exploring();
    const parts=[];
    if(id) {
      const via=SCENES[id].parent;
      parts.push(line('К выходу',via?'Сначала: '+placeName(via):'Тропа в деревню',
        wandering?'Отметить выход':'Подойти к выходу','trail-village',iconFile('map')));
    }
    for(const [key,d] of Object.entries(SCENES)){
      const q=data.scenes[key];
      if(!q||key===id||(!q.available&&!q.done&&next?.id!==key))continue;
      const path=waypoint(id,key);
      const enabled=q.available&&!!path;
      const progress=!enabled?q.reason:q.done?'Знакомое место':wandering?'Открытая тропа':next?.id===key&&!id&&goal?.id!==key?next.detail:q.detail||q.objective;
      const direction=(id||d.parent)&&enabled?'Сначала: '+path.place:d.way;
      const pic=d.picture?'./assets/economy/late/'+d.picture+'.webp':art(key);
      const row=line(d.place,progress,direction,'trail-'+key,pic,!enabled);
      if(d.picture&&!q.done)parts.splice(id?1:0,0,row);else parts.push(row);
    }
    const notes=(data.memories||[]).map(n=>note(escape(n.text))).join('');
    return (current?.intro?`<p class="small">${escape(current.intro)}</p>`:'')+
      (data.lens?.owned?line(data.familiar.owned.owl?'Артефакты':'Лунная линза',data.lens.equipped?'Линза надета':'Линза в коллекции','Снаряжение','exp-gear',iconFile('astral_lens')):'')+
      late().shortcut()+(parts.length?heading('Тропы')+(wandering?'<p class="small">Выбери тропу, чтобы ненадолго отметить её. Идти и входить будешь сам.</p>':'')+section(parts):'')+
      workMarkup(goal)+(notes?`<details class="journal-fold"><summary>Улики · ${data.memories.length}</summary>${notes}</details>`:'');
  }

  // Only world proximity callbacks invoke this function. Requests from the
  // HUD, the journal and timers use guide() and cannot dispatch EXP_WALK.
  function enter(target,choice) {
    const s=read(), from=s.free?.expansion?.scene||'village';
    if(!s.free?.expansion || from===target)return false;
    const reason=walkReason(s,target,choice);
    if(reason){toast(reason,true);return false;}
    if(target==='forest'&&!s.free.expansion.forest.route){
      const paths=(status('forest')?.routes||[]).filter(r=>r.available);
      if(!choice&&paths.length>1){
        sheet('exp-forest-route','Лесная тропа','У входа в лес',
          note('На тропе завал. Чем расчистим дорогу?')+
          actions(...paths.map(p=>btn(escape(p.label||p.title),'exp-forest-route-'+p.id)),btn('Отойти','close',secondary)));
        return true;
      }
      choice=choice||paths[0]?.id;
    }
    return dispatch({type:'EXP_WALK',id:from,target,...(choice?{choice}:{})},{silent:true});
  }
  function leave() {
    const here=sceneNow();
    return !!here&&enter(SCENES[here]?.parent||'village');
  }
  function guide(target){
    const from=sceneNow(), path=waypoint(from,target);
    close();
    if(!path){if(from&&!exploring())hint();return false;}
    const marked=exploring()?suggestPlace(path.id,path.place+' · тропа отмечена ненадолго.'):world()?.focus(path.id);
    if(!marked){
      toast('Сейчас сюда не пройти. '+(status(target)?.reason||'Проверь тропу.'),true);return false;
    }
    if(!exploring())toast(path.place+': подойди и коснись прохода.');
    return true;
  }
  function hint(){
    const scene=sceneNow(),q=status(scene);
    if(!scene||!q)return;
    const key=[scene,q.focus,q.detail].join('/');
    if(hintStep!==key){hintStep=key;hintCount=0;}
    world()?.hintScene?.(q.focus);
    toast((++hintCount>1&&q.clue)||q.hint||q.detail||q.objective);
  }
  function puzzle(event) {
    if(event?.type==='ECON_LIFE_RESTORE'&&event.target==='treesap'&&canAct('forest')){
      if(lifeRestoreReady())return dispatch(event);
      toast('Сок ещё не восстановился. Жизнь II помогает раз в пять минут.');
      return false;
    }
    if(!event||!['EXP_PUZZLE','EXP_GATHER'].includes(event.type)||!canAct(event.target))return false;
    if(event.id==='kryazh'&&event.target==='station'&&a()?.late?.station?.trial==='ready'){
      sheet('exp-contract','Договор с Кряжем','Каменный барсучок',
        `<div class="exp-preview">${img(petImage('kryazh'))}<p>Кряж удержит тяжёлый механизм, пока ты занят${read().hero==='witch'?'а':''} на другом конце зала.</p></div>`+
        note('На договор уйдут 220 монет, 1 туманная мята и 1 живой корень.')+
        actions(btn('Заключить договор','late-sign-kryazh'),btn('Не сейчас','close',secondary)),{data:{event}});
      return false;
    }
    const firstTalk=event.target==='swamp'&&event.id==='herbalist';
    const ok=dispatch(event,{silent:firstTalk});
    if(ok&&firstTalk)herbalist();
    return ok;
  }
  function handleSceneAction(key,panel){
    if(key.startsWith('trail-')&&(key==='trail-village'||Object.hasOwn(SCENES,key.slice(6))))guide(key.slice(6));
    else if(key.startsWith('exp-forest-route-')&&panel==='exp-forest-route'){
      const route=key.slice(17);
      if(status('forest')?.routes?.some(r=>r.id===route&&r.available))enter('forest',route);
    }else if(key.startsWith('exp-hint-source-')&&sceneNow()){
      close();
      const id=key.slice(16);
      if(exploring()){if(!suggestPlace(id))toast('Этого места не видно на текущей карте.');}
      else world()?.hintScene?.(id);
    }else return false;
    return true;
  }
  function encounter(id){
    if(!hasExpansion(read()))return false;
    const scene=Object.entries(SCENES).find(([,v])=>v.entrance===id)?.[0];
    if(scene){enter(scene);return true;}
    if(id==='house-chest'){storage('chest',true);return true;}
    if(id==='familiar'){collection();return true;}
    if(id==='bog-herbalist'){herbalist();return true;}
    if(id==='bed2'||id==='bed3'||id==='greenhouse'||id==='runeBed'){
      if(id==='greenhouse'&&!plot(id))openProject(id);
      else garden(id);
      return true;
    }
    return false;
  }
  function capacityMarkup() {
    if(!a())return '';
    const q=sto(), count=q.bagUsed / q.bagLimit,bag=q.upgrades?.find(u=>u.id==='bag');
    return `<div class="exp-capacity${count>=1?' is-full':''}">
        <strong>Сумка · ${q.bagUsed}/${q.bagLimit}</strong>
        <progress value="${Math.min(q.bagUsed,q.bagLimit)}" max="${q.bagLimit}" aria-label="Занято в сумке"></progress>
        <small>${q.overBy?'Старые вещи в безопасности. Освободи '+q.overBy+' ед. для нового сбора.':
          q.bagFree===0?'Сумка полна. Освободи место перед сбором.':'Свободно: '+q.bagFree+' ед.'}</small>
      </div><div class="bag-tools">
        ${bag&&!bag.final?btn('+10 · '+bag.price+' сапф.','store-expand-bag',secondary):''}
        ${q.chestReady?btn('К сундуку · '+q.chestUsed+'/'+q.chestLimit,'exp-storage',secondary):'<small>Сундук откроется с Лунной линзой.</small>'}
      </div>${q.overflowUsed?btn('Вещи на хранении · '+q.overflowUsed,'exp-overflow'):''}`;
  }
  function storage(tab='chest',atChest=false) {
    if(!a())return;
    const q=sto(), full=q.bagFree===0;
    const title={chest:'Домашний сундук',bag:'Запасы в сумке',overflow:'Вещи на хранении'}[tab];
    const stores={chest:q.chest,bag:read().inventory,overflow:q.overflow};
    const rules={chest:'Забрать в сумку',bag:'Оставить в сундуке',overflow:'Принять в сумку'};
    const mode={chest:'withdraw',bag:'deposit',overflow:'claim'}[tab];
    const space=mode==='deposit'?q.chestLimit-q.chestUsed:q.bagFree;
    const canUse=tab==='overflow'||(q.available&&atChest);
    const listed=canUse?readChest(stores[tab]).map(([id,n])=>
      `<div class="storage-row">${itemImg(id)}<span><strong>${escape(name(id))}</strong> × ${n}<small>${rules[tab]}</small></span>
        ${btn('1','store-'+mode+'-'+id,{secondary:true,disabled:!space})}
        ${btn(space<n&&space>0?String(space):'Все','bulk-'+mode+'-'+id,{secondary:true,disabled:!space||n<2})}</div>`):[];
    const nav=!atChest?'':`<nav class="exp-tabs" aria-label="Разделы хранилища">
      ${['bag','chest','overflow'].map(key=>`<button type="button" class="secondary" data-action="storage-tab-${key}" aria-pressed="${tab===key}">${{bag:'Сумка',chest:'Сундук',overflow:'Ожидают'}[key]}</button>`).join('')}</nav>`;
    const detail=tab==='overflow'?'Здесь ждут награды и готовые изделия, которым не хватило места. Ничего не пропадает.'
      : q.chestReady ? 'Варка у дома учитывает сумку и сундук. На вылазке и для сдачи заказа нужны вещи в сумке.'
      : 'Сундук откроется после находки Лунной линзы, перед дорогой в лес.';
    const chest=q.upgrades?.find(u=>u.id==='chest');
    sheet('exp-storage',title,`Сумка ${q.bagUsed}/${q.bagLimit} · Сундук ${q.chestUsed}/${q.chestLimit}`,
      nav+`<p>${detail}</p>`+
      (listed.length?section(listed):canUse?note('В этом разделе пока пусто.'):
        q.chestReady?actions(btn('Подойти к сундуку','exp-chest-walk')):'')+
      (canUse&&full&&mode!=='deposit'?note('В сумке нет свободных мест. Часть вещей можно оставить дома.'): '')+
      actions(atChest&&chest&&!chest.final?btn('Сундук +25 · достижение','store-expand-chest',secondary):'',
        !atChest?btn('В сумку','bag',secondary):''),{data:{tab,atChest}});
  }
  function expandStorage(id,atChest) {
    const q=sto().upgrades?.find(u=>u.id===id);
    if(!q||q.final)return;
    const currency=q.currency==='sapphire'?q.price+' сапфиров':'за достижение';
    const can=q.available&&(id==='bag'||atChest);
    sheet('exp-storage-upgrade',q.title,currency,
      note('Вместимость: '+q.limit+' → '+(q.limit+q.add)+' ед.')+
      (q.achievement?`<p>Достижение: «${escape(q.achievement)}».</p>`:'')+
      (!can?note(q.reason||'Сначала подойди к сундуку.'): '')+
      actions(btn(id==='bag'?'Расширить · '+currency:'Получить расширение','store-expand-confirm',{disabled:!can}),
        !atChest&&id==='chest'&&sto().chestReady?btn('К сундуку','exp-chest-walk',secondary):'',
        btn('Назад',atChest?'storage-tab-chest':'bag',secondary)),{data:{id,step:q.step,atChest}});
  }

  function pinned() {
    const id=settings.expSaving;
    if(!id)return null;
    const u=shop()?.offers.find(u=>u.id===id)||catalogueSapphires(read()).find(u=>u.id===id)||late().offer(id);
    return u&&!u.owned&&!u.building?u:null;
  }
  function equipment() {
    const lens=economy.artifactStatus?.(read())||a()?.lens;if(!lens)return;
    const tuning=shop()?.offers.find(o=>o.building&&['lens','artifact'].includes(o.id));
    sheet('exp-gear','Артефакты','Исследование и ремесло · смена бесплатна',
      `<div class="exp-preview">${img('./assets/sprites/icon_astral_lens.webp')}
        <div><h3>Лунная линза ${roman(lens.tier)}</h3><p>${escape(lens.effect||'Показывает следы, скрытые магией.')} Её нельзя продать или потерять.</p></div></div>`+
      note(lens.owned?(lens.equipped?'Линза в активном слоте.':'Линза в коллекции. Перед поиском следов надень её.'):'Найди линзу за дверью в тайной комнате мельника.')+
      (tuning?`<p><b>${escape(tuning.title)}</b> · <span data-exp-build-time="${tuning.finishAt}">${clock(tuning.finishAt-now())}</span></p>`:'')+
      actions(lens.owned?btn(lens.equipped?'Убрать из слота':'Надеть линзу','exp-equip'):'',lens.owned?btn('Улучшения линзы',lens.tier>=2?'exp-repair-artifact':'exp-repair-lens',secondary):'')+
      late().gearMarkup()+actions(btn('В гримуар','grimoire',secondary)));
  }
  function collection() {
    const f=a()?.familiar;if(!f)return;
    const keys=Object.keys(FAMILIARS).filter(id=>f.owned.owl||!['kryazh','trill'].includes(id));
    const visual=keys.filter(id=>!['salamander','griffin','dragon',...Object.keys(SAPPHIRE_FAMILIARS)].includes(id)||f.owned[id]).map(id=>{
      const t=FAMILIARS[id],owned=f.owned[id],selected=f.active===id;
      const place={kryazh:'station',trill:'town'}[id], met=id==='trill'&&a()?.late?.town?.trill;
      const trail=place&&status(place)?.available&&!met?btn(id==='kryazh'?'Найти Кряжа':'К сойке',place===sceneNow()?'exp-hint-source-'+id:'trail-'+place,secondary):'';
      return `<div class="exp-pet-line${selected?' is-active':''}">
        ${img(petImage(id))}<div><strong>${t.title}</strong><small>${t.role} · ${selected?'Рядом':owned?'В коллекции':met?'Знакомы':'Ещё не найден'}</small>
        <p>${owned?t.ability:t.unlock}</p></div>
        ${owned?actions(btn('Подробнее','exp-pet-'+id,secondary),
          !selected?btn('Позвать','exp-familiar-'+id):''):trail?actions(trail):''}
        </div>`;
    }).join('');
    sheet('exp-familiars','Фамильяры','1 активный спутник · смена бесплатна',
      actions(btn('Премиум-фамильяры в лавке ›','premium',secondary),wildsLock(read())?'':btn('Звёзды и обереги ›','wild:tab:fams',secondary))+
      `<p class="small">Спутники помогают разными способами. Уголёк остаётся рядом и не занимает слот.</p>${visual}`+
      actions(btn('Закрыть','close',secondary)));
  }
  function petCard(id,notice='') {
    const f=a()?.familiar,t=FAMILIARS[id];if(!t||!f?.owned?.[id])return;
    if(id==='kapel'){
      if(!read().free.adventure.claimed){
        close();
        if(sceneNow())guide('village');else toast('Сначала загляни в тайник Капеля. Нажми «Чутьё» на поляне.');
        return;
      }
      openKapel();return;
    }
    const v=petSettings(id)||{}, selected=f.active===id;
    const branches=Array.isArray(v.branches)?v.branches:Object.values(v.branches||{});
    const rows=branches.map(b=>{
      const u=b.next?.future?b.tiers?.[Math.max(0,b.level-1)]||b:b.next||b;
      const afford=u.available && !(u.owned||u.future);
      const text=b.effect+(b.level===1&&u.effect?' На II: '+u.effect:'');
      const requirements=Object.entries(u.materials||{}).map(([item,n])=>name(item)+' × '+n).join(', ');
      return `<article class="exp-pet-branch"><strong>${escape(b.title||u.title)}</strong><p>${escape(text)}</p>
        <small>${u.owned?'Освоено':u.future?'В разработке':[u.xp?'Опыт связи: '+u.xp:'',u.price?cash(u.price)+' монет':'',requirements].filter(Boolean).join(' · ')}</small>
        ${!u.owned&&u.reason?note(escape(u.reason)):''}
        ${b.ability&&!b.ability.available&&b.level>=2?note(escape(b.ability.reason)):''}
        ${afford?btn('Изучить · '+cash(u.price)+' монет','exp-pet-upgrade-'+b.id):''}</article>`;
    }).join('');
    sheet('exp-pet',t.title,selected?'Активный спутник':t.role,
      `<div class="exp-preview">${img(petImage(id))}<div><h3>Связь ${v.rankLabel||roman(v.rank)||'I'}</h3>
        <p>${v.xp!=null?cash(v.xp)+(v.nextXP?' / '+cash(v.nextXP):'')+' опыта связи. ':''}${t.ability}</p>
        ${v.charges?'<small>Осталось действий с ускорением: '+v.charges+'</small>':''}</div></div>`+
      (notice?note(notice):'')+rows+actions(...petActions(id,v,selected),!selected?btn('Позвать бесплатно','exp-familiar-'+id):'',
        id==='griffin'&&selected?btn('Открытые редкие источники','exp-griffin-sources',secondary):'',
        branches.length?btn('Все 5 ступеней','exp-pet-tiers',secondary):'',
        branches.length&&v.boost?.available?btn('Обучение · '+v.boost.price+' сапф.','exp-pet-boost',secondary):'',
        btn('Все фамильяры','exp-familiars',secondary)),{data:{id}});
  }
  function petTiers(id){
    const t=FAMILIARS[id],v=petSettings(id);
    if(!t||!v?.owned)return;
    const rows=pets.PET_RANKS.map((xp,i)=>`<article class="familiar-tier${v.rank>=i+1?' is-reached':''}" data-familiar-tier="${i+1}">
      <span class="familiar-step">${roman(i+1)}</span><div><strong>${i===0?'При знакомстве':i===1?'Доступна в этой игре':'В разработке'}</strong>
      <small>${xp} опыта связи · ${i?cash(pets.PET_PRICES[i])+' монет за ветку':'Бесплатно'}</small></div></article>`);
    sheet('exp-pet-tiers','Ступени · '+t.title,'Цена за одну ветку',`<div class="familiar-timeline">${rows.join('')}</div>`+
      note('Опыт связи не расходуется. Сейчас действуют I и II. Остальные ступени показаны как план.')+
      actions(btn('К умениям','exp-pet-'+id,secondary)));
  }
  function griffinSources(){
    const v=petSettings('griffin');
    if(!v?.owned||!v.active)return;
    const aRows=Object.values(a().scenes).flatMap(q=>(q.resources||[]).filter(r=>!r.locked).map(r=>[q.id,r]));
    const lines=aRows.map(([area,r])=>line(r.title,SCENES[area].place,v.branches.vision.level>=2?
      r.ready?'Можно собрать':'Снова через '+clock(r.remainingMs):'Источник открыт',
      area===sceneNow()?'exp-hint-source-'+r.id:'trail-'+area));
    sheet('exp-griffin','Острый взор','Только уже открытые источники',
      (lines.length?section(lines):note('Грифон пока не видит открытых редких источников в расширении.'))+
      actions(btn('Назад к грифону','exp-pet-griffin',secondary)));
  }
  function lifeRestoreReady(){
    const s=read(),e=s.free?.expansion;
    return s.magic.life>=2 && e?.scene==='forest' && (e.nodes?.treesap||0)>now() && (e.economy.lastRestore===undefined||e.economy.lastRestore+300000<=now());
  }
  function brewHelper(){
    const b=petSettings('salamander')?.branches?.heat?.ability;
    return active()==='salamander'&&b?.available?btn('Жар сердца · −'+Math.ceil(b.savedMs/1000)+' с','exp-brew-heat',secondary):'';
  }
  function premiumMarkup() {
    if(!a())return '';
    // The bag and fittings are already listed with the other upgrades.
    const offers=economy.expansionPremium(read(),now()).filter(o=>o.currency==='ruble');
    const line=o=>{
      const status=o.owned?'В коллекции':o.available?'Доступно':'Откроется в главе '+o.day;
      return `<button type="button" class="shop-pet" data-action="exp-offer-${o.id}">
        ${img(petImage(o.id))}
        <span><strong>${escape(o.title)}</strong><span>${escape(o.text||o.effect)}</span>
          ${o.owned?'':`<span class="shop-price">${cash(o.price)} ₽ · в тесте 0 ₽</span>`}
          <b class="${o.owned||o.available?'is-ready':''}">${status}</b></span>
        <i aria-hidden="true">›</i>
      </button>`;
    };
    const sapphire=Object.keys(SAPPHIRE_FAMILIARS).map(id=>sapphireOffer(read(),id)).filter(Boolean);
    const gemLine=o=>`<button type="button" class="shop-pet" data-action="exp-offer-${o.id}">
      <img alt="" src="${petImage(o.id)}" loading="lazy" decoding="async">
      <span><strong>${escape(o.title)}</strong><span>${escape(o.ability)}</span>${o.owned?'':`<span class="shop-price">${cash(o.price)} сапф.</span>`}
      <b class="${o.owned||o.available?'is-ready':''}">${escape(o.reason)}</b></span><i aria-hidden="true">›</i></button>`;
    return `<div class="shop-pet-jumps" aria-label="Перейти к разделу фамильяров">
      ${btn('3 за рубли','exp-shop-jump-rubles',secondary)}${btn('4 за сапфиры','exp-shop-jump-sapphires',secondary)}</div>
      <h3 data-shop-pet-section="rubles">За рубли</h3><section class="shop-pets catalog-stock" aria-label="Рублёвые фамильяры">${offers.filter(o=>!o.owned).map(line).join('')}</section>
      <h3 data-shop-pet-section="sapphires">За сапфиры</h3><section class="shop-pets catalog-stock" aria-label="Фамильяры за сапфиры">${sapphire.filter(o=>!o.owned).map(gemLine).join('')}</section>`+
      purchasedSection('shop-pets',offers.filter(o=>o.owned).map(line),{open:purchasedIsOpen('shop-pets')})+
      (sapphire.some(o=>o.owned)?purchasedSection('shop-sapphire-pets',sapphire.filter(o=>o.owned).map(gemLine),{open:purchasedIsOpen('shop-sapphire-pets')}):'');
  }
  function premiumOffer(id,shop=null) {
    const sapphire=sapphireOffer(read(),id);
    if(sapphire){
      const o=sapphire;
      sheet('exp-offer',o.title,o.owned?'В коллекции':'Цена: '+cash(o.price)+' сапф.',
        `<div class="item-showcase">${img(petImage(id))}</div><p>${escape(o.ability)}</p>`+
        (!o.owned?note(o.reason):'')+
        actions(o.owned?btn('Смотреть фамильяров','exp-familiars',secondary):btn('Получить · '+cash(o.price)+' сапф.','exp-offer-buy',{disabled:!o.available}),
          btn('К витрине','premium',secondary)),{data:{id,shop}});return;
    }
    const o=economy.expansionPremium(read(),now()).find(x=>x.id===id);if(!o)return;
    if(o.baseId){openProject(id);return;}
    const isDemo=o.currency==='ruble';
    sheet('exp-offer',o.title,o.owned?'В коллекции':isDemo?cash(o.price)+' ₽ · в тесте 0 ₽':'Цена: '+cash(o.price)+' сапф.',
      (FAMILIARS[id]?`<div class="item-showcase">${img(petImage(id))}</div>`:'')+`<p>${escape(o.text||o.effect)}</p>`+
      (o.owned?'':note(isDemo?'Это пробный доступ на этом устройстве. Платёж не создаётся и денег не спишут.':'Используются только заработанные в тесте сапфиры.'))+
      (!o.available&&!o.owned?note(o.reason):'')+
      actions(o.owned?(FAMILIARS[id]?btn('Смотреть фамильяров','exp-familiars',secondary):''):btn(isDemo?'Попробовать · 0 ₽':'Получить · '+cash(o.price)+' сапф.','exp-offer-buy',{disabled:!o.available}),
        btn('К витрине','premium',secondary)),{data:{id,shop}});
  }
  function petActions(id,v,selected){
    if(!selected)return [];
    return Object.values(v.branches||{}).filter(b=>b.ability).map(b=>btn(
      escape(b.title)+(b.ability?.savedMs>0?' · −'+Math.ceil(b.ability.savedMs/1000)+' с':''),
      'exp-pet-use-'+b.id,{secondary:true,disabled:!b.ability.available}));
  }
  function lifeTrial(){
    const t=economy.lifeTrial?.(read(),now());
    if(!t)return;
    const choices=t.choices||t.trial?.choices||[];
    sheet('exp-life','Жизнь II',t.title||'Урок древнего дерева',
      `<p>${escape(t.text||t.trial?.text||t.reason||'Сохрани живой росток.')}</p>`+
      actions(...choices.map(k=>btn(escape(k.title||k.label),'exp-life-choice-'+k.id,{disabled:t.available===false})),btn('К улучшению','exp-repair-life',secondary)));
  }
  function processSheet(){
    const q=shop(), allowed=q?.offers?.find(o=>o.id==='workshop')?.owned;
    const prep=economy.millStatus(read());
    sheet('exp-process','Ручное измельчение','Мастерская · корневой порошок',
      `<div class="item-summary">${itemImg('forestroot')}<p>1 живой корень → ${prep.amount} ед. порошка для новых рецептов.</p></div>`+
      (prep.reason||!allowed?note(prep.reason||'Сначала построй мастерскую.'): '')+
      actions(btn(prep.label||'Измельчить корень','exp-process-do',{disabled:!allowed||prep.available===false}),
        btn('К улучшениям','homestead',secondary)));
  }
  const growthName=id=>id==='herb'?'Лунная трава':name(id);
  function plot(id){
    const q=economy.expandedGardenStatus?.(read(),now());
    return (q?.plots||[]).find(p=>p.id===id);
  }
  function gardenExtra(id='bed') {
    const extra=Object.keys(packPlots).filter(k=>k!==id && plotHost(k)===id && plot(k));
    const seeds=read().packFixtures?.seeds;
    const hint=id==='bed' && extra.length?'<p class="small">Ящик для обычной травы. '+
      (seeds?'Семена быстрого роста: '+seeds+' · время −20%. Далее обычный посев.':'Обычный посев без затрат.')+'</p>':'';
    return plotControls(id)+hint+extra.map(k=>plotControls(k)).join('');
  }
  function plotControls(id) {
    const p=plot(id);if(!p)return '';
    const options=(p.plants||[]).filter(x=>id!=='bed'||x.id!=='herb').filter(x=>x.available||x.seed);
    const crop=p.crop, stage=crop||p;
    const controls=crop?[
      id!=='bed'||(p.item||crop.item)!=='herb'?btn('Собрать · '+growthName(p.item||crop.item),'exp-harvest-'+id,{disabled:!(p.ready??crop.readyAt<=now())}):'',
      p.canWater||p.water?.available?btn('Полить · −25% остатка','exp-water-'+id,secondary):'',
    ]:options.map(k=>{
      const seed=k.seed==='seedLunarflower'?' · −1 семя':k.seed==='forestroot'?' · −1 корень':'';
      return btn(escape(k.title)+' × '+k.yield+' · '+Math.ceil(k.ms/1000)+' с'+seed,'exp-plant-'+id+'-'+k.id,{secondary:true,disabled:!k.available});
    });
    const waiting=crop&&id!=='bed'&&stage.readyAt>now();
    if(!controls.some(Boolean)&&!waiting)return '';
    return `<div class="exp-ritual-control"><strong>${plotHost(id)!==id?p.title+' · ':''}${id==='bed'?'Новые семена и уход':crop?growthName(p.item)+' × '+p.yield:'Что посадим?'}</strong>
      ${!crop?options.filter(k=>!k.available).map(k=>'<small>'+escape(k.reason)+'</small>').join(''):''}
      ${waiting?`<small data-exp-build-time="${stage.readyAt}">${clock(stage.readyAt-now())}</small>`:''}
      ${actions(...controls)}</div>`;
  }
  function garden(id) {
    id=plotHost(id);
    if(id==='bed'){openMainGarden();return;}
    const p=plot(id);if(!p)return;
    const glass=id==='greenhouse';
    const subtitle=glass?economy.hasExpansionUpgrade(read(),'gemglass')?'Время роста −20% · купол ещё −15%':'Под стеклом · время роста −20%':id==='runeBed'?'Отдельная посадка лунной травы':'Новые культуры';
    sheet('exp-bed',p.title,subtitle,
      gardenExtra(id)+actions(btn('Улучшения сада','estate-garden',secondary),btn('Закрыть','close',secondary)),{data:{id}});
  }
  function herbalist() {
    sheet('exp-herbalist','Болотная травница','Болота шепчущих огней',
      `<p>${escape(a()?.memories?.find(n=>n.id==='herbalist')?.text||status('swamp')?.hint||'Ищи отражения в воде.')}</p>`+
      actions(btn('К отражениям','close')));
  }
  function action(key,panel,data){
    if(!hasExpansion(read()))return false;
    if(handleSceneAction(key,panel,data))return true;
    if(key==='late-sign-kryazh'&&panel==='exp-contract'&&canAct('station')&&data?.event?.id==='kryazh'){
      dispatch(data.event);
    }else if(key==='exp-storage'&&sto().chestReady){close();walk('house-chest');}
    else if(key==='exp-brew-heat'&&panel==='recipe'){
      const ability=petSettings('salamander')?.branches?.heat?.ability;
      if(ability?.available)transaction({type:'PET_ABILITY',target:'salamander',id:'heat',orderId:ability.orderId},openRecipe);
    }
    else if(key==='exp-overflow')storage('overflow',false);
    else if(key==='exp-chest-walk'&&sto().chestReady){close();if(!walk('house-chest'))toast('Сундук стоит в доме. Подойди ближе.');}
    else if(key.startsWith('storage-tab-')&&['bag','chest','overflow'].includes(key.slice(12)))storage(key.slice(12),data?.atChest);
    else if(/^(store|bulk)-(deposit|withdraw|claim)-/.test(key)&&panel==='exp-storage'){
      const [,quantity,mode,id]=key.match(/^(store|bulk)-(deposit|withdraw|claim)-(.+)$/);
      const type={deposit:'STORE_DEPOSIT',withdraw:'STORE_WITHDRAW',claim:'STORE_CLAIM'}[mode];
      if(type&&(mode==='claim'||data.atChest)){
        transaction({type,item:id,choice:quantity==='bulk'?'all':'one'},()=>storage(data.tab,data.atChest));
      }
    } else if(/^store-expand-(bag|chest)$/.test(key)){
      expandStorage(key.slice(13),data?.atChest);
    } else if(key==='store-expand-confirm'&&panel==='exp-storage-upgrade'){
      transaction({type:'STORE_EXPAND',id:data.id,step:String(data.step)},()=>data.atChest?storage('chest',true):openBag());
    } else if(key==='exp-gear')equipment();
    else if(key==='exp-equip'&&panel==='exp-gear'){
      transaction({type:'EXP_EQUIP',id:'lunar-lens',choice:a().lens.equipped?'remove':'equip'},equipment);
    } else if(key==='exp-familiars')collection();
    else if(key==='exp-pet-tiers'&&panel==='exp-pet')petTiers(data.id);
    else if(key==='exp-griffin-sources')griffinSources();
    else if(key==='exp-pet-boost'&&panel==='exp-pet'){
      sheet('exp-pet-boost','Ускорить обучение?',FAMILIARS[data.id]?.title||'Фамильяр',
        note('+50% опыта связи за следующие пять новых успешных действий. Не истекает со временем, не заменяет задания.')+
        actions(btn('Потратить 20 сапфиров','exp-pet-boost-confirm'),btn('Назад','exp-pet-'+data.id,secondary)),{data});
    } else if(key==='exp-pet-boost-confirm'&&panel==='exp-pet-boost'){
      transaction({type:'PET_BOOST',target:data.id},()=>petCard(data.id,'Ускорение на 5 действий активно.'));
    } else if(key.startsWith('exp-pet-upgrade-')&&panel==='exp-pet'){
      transaction({type:'PET_UPGRADE',target:data.id,id:key.slice(16),step:'2'},()=>petCard(data.id,'Умение усилено.'));
    } else if(key.startsWith('exp-pet-use-')&&panel==='exp-pet'){
      const id=key.slice(12),ability=petSettings(data.id)?.branches?.[id]?.ability;
      if(ability?.available){
        const {step,orderId}=ability;
        const event={type:'PET_ABILITY',target:data.id,id,...(step!=null?{step}:{}),...(orderId!=null?{orderId}:{})};
        close();dispatch(event);
      }
    } else if(key.startsWith('exp-pet-')&&Object.hasOwn(FAMILIARS,key.slice(8))){
      petCard(key.slice(8));
    } else if(key.startsWith('exp-familiar-')&&Object.hasOwn(FAMILIARS,key.slice(13))){
      if(active()!==key.slice(13))transaction({type:'EXP_FAMILIAR',id:key.slice(13)},collection);
    } else if(key==='exp-life-trial')lifeTrial();
    else if(key.startsWith('exp-life-choice-')&&panel==='exp-life'){
      const response=economy.lifeTrial(read());
      transaction({type:'ECON_LIFE_TRIAL',choice:key.slice(16),step:String(response.step)},()=>{
        if(economy.lifeTrial?.(read())?.passed)openProject('life','Испытание пройдено.');else lifeTrial();
      });
    } else if(key.startsWith('exp-repair-'))openProject(key.slice(11));
    else if(key==='exp-process')processSheet();
    else if(key==='exp-process-do'&&panel==='exp-process')transaction({type:'ECON_PROCESS',id:'rootpowder'},processSheet);
    else if(panel==='premium'&&/^exp-shop-jump-(rubles|sapphires)$/.test(key))
      document.querySelector('[data-shop-pet-section="'+key.slice(14)+'"]')?.scrollIntoView({block:'start'});
    else if(key.startsWith('exp-offer-')&&key!=='exp-offer-buy')premiumOffer(key.slice(10),panel==='premium'?data:null);
    else if(key==='exp-offer-buy'&&panel==='exp-offer'){
      const id=data.id;
      if(id==='bag')expandStorage('bag',false);
      else if(sapphireOffer(read(),id)?.available)transaction({type:'PET_SAPPHIRE',id},()=>premiumOffer(id,data.shop));
      else {
        const o=(economy.expansionPremium?.(read(),now())||[]).find(x=>x.id===id);
        if(o?.available) {
          const event=o.currency==='ruble'?{type:'PET_DEMO',id}:id==='bondboost'?{type:'PET_BOOST',target:active()}:{type:'ECON_PREMIUM',id};
          transaction(event,()=>premiumOffer(id,data.shop));
        }
      }
    } else if(/^exp-(plant|harvest|water)-/.test(key)){
      // Only a sheet opened by arriving at this particular plot can tend it.
      const [,operation,id,item]=key.split('-');
      if(sceneNow()||plotHost(id)!==(panel==='bed'?'bed':panel==='exp-bed'?data?.id:null))return true;
      const p=plot(id);
      if(operation==='plant'&&p?.plants.some(k=>k.id===item&&k.available))
        transaction({type:'ECON_PLANT',target:id,item},()=>garden(id));
      if(operation==='harvest'&&p?.ready)transaction({type:'ECON_HARVEST',target:id},()=>garden(id));
      if(operation==='water'&&p?.crop&&p.water?.available)
        transaction({type:'ECON_WATER',target:id,step:String(p.crop.plantedAt)},()=>garden(id));
    } else return false;
    return true;
  }
  function tick(root) {
    if(!hasExpansion(read()))return;
    for(const node of root.querySelectorAll('[data-exp-task-time]')){
      const label=taskLabel(Number(node.dataset.expTaskTime));
      if(node.textContent!==label)node.textContent=label;
    }
    for(const node of root.querySelectorAll('[data-exp-build-time]')){
      const left=Math.max(0,Number(node.dataset.expBuildTime)-now()), text=left?'Осталось '+clock(left):'Готово';
      if(node.textContent!==text)node.textContent=text;
      const button=node.parentElement.querySelector('[data-action^="exp-harvest-"]');
      if(!left && button){
        button.disabled=false;
        const water=node.parentElement.querySelector('[data-action^="exp-water-"]');
        if(water)water.hidden=true;
      }
    }
  }
  return {displaySceneGoal,journalMarkup,guide,enter,leave,hint,puzzle,action,encounter,tick,lifeRestoreReady,
    capacityMarkup,shopPinned:pinned,active,collection,equipment,premiumMarkup,gardenExtra,garden,herbalist,brewHelper};
}
