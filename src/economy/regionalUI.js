import './regionalUI.css';
import {regionView,forestView,swampView} from './regionalEconomy.js';
import {SCENES, expView, iconFile, waypoint} from './expansionUI.js';
import {purchasedSection, purchasedIsOpen} from './catalogueUI.js';
import {freeBoard} from './freeEconomy.js';
import {eventAttrs} from './lateUI.js';

const art=key=>'./assets/economy/late/'+key+'.webp';
const home=key=>'./assets/economy/world/'+key+'.webp';
const extra=key=>'./assets/economy/expansion/'+key+'.webp';
const sprite=key=>'./assets/sprites/'+key+'.webp';
const esc=value=>String(value??'').replace(/[<>"'&]/g,k=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[k]));
const secondary={secondary:true};
const roadFeatures={
  house:art('road-cottage'),stall:art('road-stall'),plot:art('road-mint'),
  brew:home('pot-good'),stock:art('insulatedcellar'),contracts:'./assets/v2/props/prop_notice_board.webp',
  caravan:art('road-caravan'),rain:art('road-caravan'),hearth:home('hearth-lit'),gemhearth:art('runeburner'),
  glass:extra('greenhouse'),gemglass:extra('glassframe'),rack:art('seedrack'),shelf:art('shop-shelf'),
  gemshelf:art('shop'),seller:art('worker-seller'),gardener:art('worker-gardener'),courier:art('wagon'),
};
const roadLabels={house:'Домик',brew:'Котёл',stock:'Склад',stall:'Лавка',plot:'Мята',
  contracts:'Заказы',caravan:'Обоз',rain:'Груз',exit:'Наружу',host:'Настасья'};
const forestArt=id=>art('forest-'+id);
const forestLabels={house:'Лесной дом',brew:'Котёл',stock:'Кладовая',stall:'Лавка',plot:'Питомник',plot2:'Грядка II',
  contracts:'Заказы',irrigation:'Поливальня',roots:'Корни',lever:'Рычаг',seeds:'Семена',clearing:'Поляна',trail:'К дубу',exit:'Наружу',
  caretaker:'Лесничая','seed-fern':'Папоротник','seed-heather':'Куст вереска','seed-bell':'Колокольчик'};
const forestFeatures={...roadFeatures,house:forestArt('cottage'),stall:forestArt('stall'),plot:forestArt('nursery'),
  plot2:forestArt('nursery'),gemplot2:extra('glassframe'),irrigation:forestArt('sluice'),roots:sprite('life_leaf'),
  lever:forestArt('lever'),seeds:forestArt('seeds'),caretaker:forestArt('caretaker-portrait'),
  'seed-heather':sprite('flower_purple_01'),'seed-bell':sprite('flower_white_01'),
  shelf:forestArt('display'),gemshelf:forestArt('display'),hearth:forestArt('hearth'),gemhearth:forestArt('hearth')};
const swampArt=id=>art('swamp-'+id);
const swampLabels={house:'Дом на сваях',brew:'Котёл',stock:'Кладовая',stall:'Лавка',plot:'Камыш',
  contracts:'Заказы',outpost:'Заводь',trail:'К травнице',exit:'Наружу',
  'view-lower':'Нижний берег','view-upper':'Верхние мостки','lantern-ring':'Кольцо','lantern-notch':'Насечка',
  'false-light':'Огонёк',channel:'Канал',niche:'Ниша','basket-current':'Следы течения','basket-ring':'Корзина'};
const swampFeatures={...roadFeatures,house:swampArt('cottage'),stall:swampArt('stall'),plot:swampArt('reedbed'),
  rack:swampArt('rack'),glass:swampArt('reinforced-bed'),gemglass:swampArt('reinforced-bed'),
  hearth:swampArt('wax-hearth'),gemhearth:swampArt('wax-hearth-premium'),
  'lantern-ring':swampArt('lantern'),'lantern-notch':swampArt('lantern'),'false-light':swampArt('lantern-false'),niche:swampArt('niche'),
  'basket-ring':swampArt('basket')};
const districts={
  road:{id:'road',prefix:'reg-',labels:roadLabels,features:roadFeatures,view:regionView,label:'Торговый тракт',
    where:'На тракте',home:'Подворье на тракте',events:['caravan','rain'],person:'host',personAt:'Хозяйка постоялого двора',
    stateKey:'regional',locked:'Заказы и стройка откроются, когда раскроешь тайну Печати на тракте.'},
  forest:{id:'forest',prefix:'forest-',labels:forestLabels,features:forestFeatures,view:forestView,label:'Лесная поляна',
    where:'На поляне травника',home:'Лесное хозяйство',events:['irrigation','roots','lever','seeds','seed-fern','seed-heather','seed-bell'],
    person:'caretaker',personAt:'Лесничая',stateKey:'forestRegion',
    approach:{id:'clearing',where:'Поляна травника',entered:'inForestClearing',button:'Отметить лесное хозяйство',
      text:'Хозяйство слева от ожившего дуба. Иди через травяную поляну.',mark:'Вход на поляну травника'},
    locked:'Поляна травника откроется после того, как оживишь старый дуб.'},
  swamp:{id:'swamp',prefix:'swamp-',labels:swampLabels,features:swampFeatures,view:swampView,label:'Заводь на сваях',
    where:'На заводи',home:'Заводь на сваях',
    events:['view-lower','view-upper','lantern-ring','lantern-notch','false-light','channel','niche','basket-current','basket-ring'],
    atlasFeatures:{'view-lower':swampArt('lantern'),'basket-current':swampArt('basket')},
    stateKey:'swampRegion',
    approach:{id:'outpost',where:'Заводь на сваях',entered:'inSwampOutpost',button:'Отметить настил к заводи',
      text:'У травницы один мост. За ним, на правом берегу, заводь.',mark:'Настил к заводи'},
    locked:'Травница предложит обустроить заводь после спасения Лунной совы.'},
};
const site=(d,id)=>d.prefix+id;
function location(id){
  if(typeof id!=='string')return null;
  for(const d of Object.values(districts)){
    const key=id.slice(d.prefix.length);
    if(id.startsWith(d.prefix)&&Object.hasOwn(d.labels,key))return {d,key};
  }
  return null;
}
export const isRegionalSite=id=>!!location(id);
export function regionalLabel(id,s){
  const spot=location(id);
  if(!spot)return '';
  const {d,key}=spot;
  return key==='house'&&s?.free?.expansion?.[d.stateKey]?.owned.house?'Войти':d.labels[key];
}

// All exits form a tree rooted in the original village. Only the illustration
// uses these coordinates; gameplay still uses the real waypoint/door IDs.
const lands={
  swamp:   [18,16,'Болота',extra('owl'), 'M30 43 C33 30 19 34 18 16'],
  station: [48,11,'Станция',art('pump'), 'M66 39 C65 27 47 28 48 11'],
  town:    [81,15,'Городок',art('council'), 'M66 39 C72 28 82 34 81 15'],
  forest:  [30,43,'Лес',home('pine'), 'M44 76 C46 61 24 61 30 43'],
  road:    [66,39,'Тракт',art('inn'), 'M44 76 C44 60 64 62 66 39'],
  garden:  [16,68,'Сад Веды',extra('greenhouse'), 'M44 76 C33 68 27 77 16 68'],
  mill:    [82,60,'Мельница',home('riverside'), 'M44 76 C58 80 66 62 82 60'],
  village: [44,76,'Деревня',home('cottage')],
  chamber: [79,85,'Комната',art('arch'), 'M82 60 C89 70 77 73 79 85'],
};
const future={
  station:'теплица и перегонка эссенций',
  town:'ярмарочная лавка и оптовые партии настоек',
};
const parent=id=>SCENES[id]?.parent||'village';
const place=id=>id==='village'?'Деревня':SCENES[id].place;
const ancestry=id=>id==='village'?[id]:[id,...ancestry(parent(id))];
export function atlasRoute(from,to){
  const origin=ancestry(from||'village'),goal=ancestry(to);
  const common=origin.find(id=>goal.includes(id));
  return [...origin.slice(0,origin.indexOf(common)),...goal.slice(0,goal.indexOf(common)+1).reverse()];
}
const lock='<svg aria-hidden="true" viewBox="0 0 16 16" class="atlas-lock"><path fill="none" stroke="currentColor" stroke-width="2" d="M5 8V5a3 3 0 0 1 6 0v3"/><rect x="3" y="7" width="10" height="8" rx="1.5" fill="currentColor"/><circle cx="8" cy="10.5" r="1.3" fill="#382413"/></svg>';
const pin='<svg aria-hidden="true" viewBox="0 0 24 30" class="atlas-pin"><path d="M12 28S2 17 2 11a10 10 0 0 1 20 0c0 6-10 17-10 17Z" fill="#aa3b26" stroke="#ffe7a9" stroke-width="2"/><circle cx="12" cy="11" r="4" fill="#fff1ce"/></svg>';
const section=(view,key)=>view.sections.find(x=>x.id===key);
const pending=v=>section(v,'contracts')?.rows.filter(r=>r.buttons?.some(b=>['REGION_ACCEPT','REGION_DELIVER'].includes(b.action?.type)))||[];
const routed=v=>v.caravan==='city'||v.caravan==='inn';
const roadEvent=v=>!routed(v)||v.rain!=='done';
const catalogue=v=>v.offers.filter(o=>!o.replacedBy&&!o.exclusive);
const property=['house','stall','plot'];
const lodging=['house','brew','stock'];
const buildAt=id=>id==='plot2'?'plot':id;
const price=u=>u.price+(u.currency==='sapphire'?' сапф.':' мон.');
const actionKey=a=>[a.type,a.id,a.target,a.item,a.choice,a.step,a.orderId].filter(k=>k!=null).join('-');
const textUpdate=(node,t)=>{if(node&&node.textContent!==t)node.textContent=t;};

export function createRegionalUI({read,sheet,btn,img,modal,world,dispatch,close,suggestPlace,toast,activeMagic,clearMagic}){
  let cached,models;
  function view(id){
    const s=read();
    if(s!==cached){models={};cached=s;}
    return models[id]||=districts[id].view(s);
  }
  function onSite(d){
    if(read().free.expansion.scene!==d.id)return false;
    return !d.approach||!!world()?.[d.approach.entered]?.();
  }
  function hereCaption(current){
    const d=districts[current];
    return d?.approach&&onSite(d)?d.approach.where:place(current);
  }
  function availableEvents(d,v){
    if(!v.unlocked)return [];
    if(d.id==='road')return roadEvent(v)?['caravan']:[];
    if(d.id==='swamp')return [...(v.lightsOpen?['view-lower']:[]),...(v.basketOpen?['basket-current']:[])];
    return ['irrigation','seeds'].filter(id=>v[id+'Open']);
  }
  function link(){
    const e=read().free?.expansion;
    if(!e)return '';
    const activity=e.scene==='swamp'&&e.swamp?.owl?availableEvents(districts.swamp,view('swamp')).length?'На заводи нужна помощь':'':
      e.scene==='forest'&&e.forest?.restored?availableEvents(districts.forest,view('forest')).length?'На поляне нужна помощь':'':
      e.late?.road.done&&roadEvent(view('road'))?'На тракте нужна помощь':'';
    return `<button type="button" class="estate-path atlas-entry" data-action="atlas">
      ${img(iconFile('map'))}<span><b>Карта мира</b><small>${activity||('Сейчас: '+hereCaption(e.scene||'village'))}</small></span></button>`;
  }
  // An overview only. It never submits a purchase or a contract remotely.
  function drawing(scenes,current,dest,route){
    const highlighted=new Set(route.slice(1).map((id,i)=>parent(id)===route[i]?id:route[i]));
    const lines=[],nodes=[];
    for(const [id,[x,y,name,file,d]] of Object.entries(lands)){
      const here=id===current,locked=id!=='village'&&!scenes[id].available;
      if(d)lines.push(`<path data-road="${id}" class="${locked?'closed':highlighted.has(id)?'follow':'open'}" d="${d}"/>`);
      const activity=districts[id]&&!locked&&availableEvents(districts[id],view(id)).length>0;
      const picture=id==='forest'?img(home('birch'))+img(home('pine'))+img(home('maple')):
        id==='swamp'?img(sprite('reeds_01'))+img(file)+img(sprite('reeds_01')):
        id==='mill'?'<span class="atlas-mill">'+img(file)+'</span>':img(file);
      nodes.push(`<button type="button" class="atlas-place" style="left:${x}%;top:${y}%"
          data-action="atlas-${id}" aria-pressed="${id===dest}" ${here?'aria-current="location"':''}
          aria-label="${place(id)}${here?', ты здесь':locked?', путь закрыт':''}${activity?', событие':''}">
        <span class="atlas-scene${locked?' atlas-muted':''}">${picture}</span>
        ${here?pin:locked?lock:''}<b>${name}${activity?'<i>!</i>':''}</b></button>`);
    }
    return `<nav class="atlas-land" aria-label="Города и тропы" style="background-image:url('${art('region-atlas')}')">
      <svg class="atlas-ways" viewBox="0 0 100 100" aria-hidden="true">${lines.join('')}</svg>
      ${nodes.join('')}</nav>`;
  }
  function atlasEntry(d,id,title,sub,canMark=false){
    const label=img(d.atlasFeatures?.[id]||d.features[id]||iconFile('map'))+`<span><b>${esc(title)}</b><small>${esc(sub)}</small></span>`;
    return canMark?`<button type="button" class="atlas-work" data-action="atlas-mark-${site(d,id)}">${label}<em>Метка</em></button>`:
      `<div class="atlas-work">${label}</div>`;
  }
  function districtNotes(d,v,here){
    const inside=here&&onSite(d),entry=(id,title,sub,active=true)=>atlasEntry(d,id,title,sub,inside&&active);
    const board=pending(v),jobs=board.map(o=>o.title).join(' · ');
    const forest=d.id==='forest',swamp=d.id==='swamp',boardName=forest?'Лесные заказы':swamp?'Заказы заводи':'Заказы у колодца';
    const trail=d.approach&&here&&!inside&&v.unlocked?
      '<p class="small">'+esc(d.approach.text)+'</p>'+
        btn(d.approach.button,'atlas-mark-'+site(d,d.approach.id),secondary):'';
    const jobsNote=v.unlocked?entry('contracts',boardName+' · '+board.length,
      jobs||'Новые поручения появятся в следующую смену.'):'';
    const choices=!v.unlocked?'':swamp?swampNotes(v).map(([id,...copy])=>
      `<div data-swamp-atlas-note="${id}">${entry(id,...copy)}</div>`).join(''):forest?availableEvents(d,v).map(id=>entry(id,
      id==='irrigation'?'Сухой питомник':'Семена на опушке',
      id==='irrigation'?v.irrigation==='public'?'Рассада полита. На доске ждёт заказ на лак.':
        v.irrigation?'Работа у поливальни начата.':'Рассада лесничей клонится к земле.':
        v.seeds?'Поиски начаты.':'У опушки в траве вспыхивают светлячки.')).join(''):
      (routed(v)?entry('caravan','Обоз на развилке',v.caravan==='city'?'Обоз отправился в город.':'Обоз остановился у двора.',false):
        entry('caravan','Обоз на развилке',v.caravan==='seen'?'Путники ждут решения.':'Колесо телеги застряло у развилки.'))+
      (v.rain==='done'||!routed(v)?'':entry('rain','Груз под дождём',v.rain==='raised'?'Ящики под навесом.':'У телеги промокли ящики.'));
    const offers=catalogue(v);
    const built=property.map(id=>offers.find(o=>o.id===id)).filter(Boolean);
    return (v.unlocked?'':'<p class="small">'+esc(d.locked)+'</p>')+
      (trail?'<div class="atlas-trail">'+trail+'</div>':'')+jobsNote+choices+'<h3 class="folio-heading">'+d.home+'</h3>'+
      built.map(u=>entry(u.id,u.title,u.owned?(u.id==='house'?`Есть · склад ${v.used}/${v.capacity}`:'Есть'):'Построить · '+price(u),v.unlocked)).join('')+
      (offers.length?`<details class="journal-fold" data-atlas-plans><summary>Улучшения и помощники</summary>
        ${offers.filter(o=>!property.includes(o.id)&&!o.owned).map(o=>offerMarkup(d,o,false,'')).join('')}
        ${purchasedSection(d.id+'-plan',offers.filter(o=>o.owned).map(o=>offerMarkup(d,o,false,'')))}</details>`:'');
  }
  function swampNotes(v){
    const {lights,basket}=v;
    const started=!!lights?.views?.length;
    const signal=lights?.route==='safe'&&!lights.paid?'У доски ждёт заказ на воск для безопасного канала.':
      lights?.route?v.lightsWhen||'Загадка этой смены уже решена.':
      started?'Поиски начаты и не прервутся на рассвете.':
      v.lightsOpen?'У воды зажглись неподвижные и блуждающие огни.':v.lightsWhen||'Появляется в сумерках.';
    const basketDone=['returned','sown'].includes(basket);
    const current=basketDone?v.basketWhen||'Корзина возвращена.':
      basket?'Спасение начато. Корзина не исчезнет.':
      v.basketOpen?'У берега остались следы течения.':v.basketWhen||'Появляется утром или днём.';
    return [['view-lower','Ложный створ',signal,v.lightsOpen&&!lights?.route],
      ['basket-current','Унесённая корзина',current,v.basketOpen&&!basketDone]];
  }
  function journalMarkup(){
    const e=read().free?.expansion;
    if(!e)return '';
    const cards=[];
    for(const d of Object.values(districts)){
      const v=view(d.id);
      if(!v.unlocked)continue;
      const active=pending(v).filter(r=>r.buttons.some(b=>b.action?.type==='REGION_DELIVER'));
      cards.push(...active.map(r=>`<button type="button" class="atlas-work" data-action="walk-${site(d,'contracts')}">
        ${img(d.features.contracts)}<span><b>${esc(r.title)}</b><small>${d.label} · доска заказов</small></span><em>Метка</em></button>`));
    }
    return cards.length?`<details class="journal-fold region-contracts"><summary>Региональные заказы · ${cards.length}</summary>${cards.join('')}</details>`:'';
  }
  function localOrders(){
    const e=read().free?.expansion;
    const d=e?.scene==='swamp'&&districts.swamp;
    if(!d)return '';
    const v=view(d.id);
    if(!v.unlocked)return '';
    const rows=pending(v).map(r=>r.title);
    return `<button type="button" class="estate-path atlas-entry" data-action="walk-swamp-contracts">
      ${img(d.features.contracts)}<span><b>Доска на заводи</b><small>${rows.length?esc(rows.join(' · ')):'Что нового у причала'}</small></span></button>`;
  }
  function estateLinks(){
    const e=read().free?.expansion;
    if(!e)return '';
    const entries=[];
    if(e.forest?.restored)entries.push(btn(districts.forest.home,'atlas-forest',secondary));
    if(e.swamp?.owl)entries.push(btn(districts.swamp.home,'atlas-swamp',secondary));
    if(e.late?.road.done)entries.push(btn(districts.road.home,'atlas-road',secondary));
    return entries.length?`<div class="atlas-estates">${entries.join('')}</div>`:'';
  }
  function herbalist(){
    const e=read().free?.expansion;
    if(e?.scene!=='swamp'||!e.swamp?.owl)return null;
    const v=view('swamp');
    let greeting='За мостом есть место для твоего дома и лавки. Там же стоит доска с заказами.';
    if(v.lights?.route==='safe')greeting=v.lights.paid?
      'Мостки теперь видно даже в тумане. Воск держится на досках, будто их вчера смолили.':
      'По этому каналу уже можно ходить. Воск для мостков я попросила оставить у доски.';
    if(v.basket==='returned'||v.basket==='sown')greeting+=' А корзина теперь сохнет под навесом.';
    return {greeting,link:btn('Отметить настил к заводи','walk-swamp-outpost',secondary)};
  }
  function atlas(dest,origin,reset=false,shop=null){
    const s=read(), e=expView(s,s.now), current=e.scene||'village';
    dest=dest||current;
    const here=current===dest,q=e.scenes[dest],locked=q&&!q.available;
    const d=districts[dest],caption=hereCaption(current);
    const route=atlasRoute(current,dest),first=waypoint(e.scene,dest);
    const title=SCENES[dest]?.title||'Деревня и усадьба';
    const line=locked?esc(q.reason):here?'Ты здесь':route.map(place).join(' · ');
    const mark=first&&!locked?btn('Отметить проход: '+first.place,'atlas-mark'):'';
    const resources=q?.resources.filter(r=>r.visible).map(r=>r.title).join(', ');
    const jobs=dest==='village'?freeBoard(s).filter(o=>o.available||o.accepted):[];
    const clue=locked?'':here?(!q?'Дома есть котёл и сундук. Просьбы жителей ищи на доске.':
      q.done?'':q.detail):first?.id==='scene-exit'?'Сначала вернись к выходу.':SCENES[route[1]]?.way;
    const currentNotes=d?districtNotes(d,view(dest),here):dest==='village'?
      `<p class="small">Доска объявлений · ${jobs.length} · принято ${jobs.filter(j=>j.accepted).length}</p>`+
      (here?'<div class="late-links">'+btn('Отметить дом','walk-cauldron',secondary)+btn('Отметить доску','walk-board',secondary)+'</div>':''):'';
    const overview=`<section class="atlas-info" aria-live="polite">
      <h3>${esc(title)}</h3><span>${locked?lock:''}${line}</span>
      ${clue?'<p>'+esc(clue)+'</p>':''}${mark}</section>`;
    sheet('atlas','Карта мира','Ты здесь: '+caption,
      drawing(e.scenes,current,dest,route)+overview+currentNotes+
      (resources?'<p class="small"><b>Можно найти:</b> '+resources+'.</p>':'')+
      (future[dest]?'<p class="atlas-later"><b>В планах:</b> '+future[dest]+'.</p>':'')+
      btn(origin==='book'?'В журнал':origin==='homestead'?'К улучшениям':origin==='premium'?'В лавку':'В меню',
        origin==='premium'?'atlas-return-shop':origin,secondary),
      {data:{origin,dest,shop}});
    if(reset)modal.querySelector('.sheet-body').scrollTop=0;
  }
  function markSite(id){
    const e=read().free?.expansion;
    const found=location(id);
    if(!found||!e)return false;
    const {d,key}=found;
    if(!view(d.id).unlocked)return false;
    if(e.scene!==d.id){
      const first=waypoint(e.scene,d.id);
      return !!first&&suggestPlace(first.id,'Сначала: '+first.place+' · метка на карте.');
    }
    if(d.approach&&!onSite(d))return suggestPlace(site(d,d.approach.id),d.approach.mark+' · метка на карте.');
    return suggestPlace(id,d.labels[key]+' · метка на карте.');
  }
  function offerMarkup(d,u,local,confirm){
    const gem=u.currency==='sapphire',stamp=esc(price(u));
    const action=u.buttons[0],id=u.id;
    const label=esc(action.label)+' · '+stamp;
    const cost=gem?img(iconFile('sapphire')):img(iconFile('coin'));
    let control='';
    if(!u.owned){
      if(local&&!u.available)control=btn(label,'region-use-'+actionKey(u.action),{event:u.action,disabled:true,secondary:true});
      else if(local){
        if(!gem)control=btn(label,'region-use-'+actionKey(u.action),{event:u.action});
        else if(confirm!==id)control=btn(label,'region-confirm-'+id,secondary);
        else control=`<div class="region-confirm"><b>Сапфиры: ${read().sapphires} → ${read().sapphires-u.price}</b>
          <div class="late-controls">${btn('Потратить '+u.price,'region-use-'+actionKey(u.action),{event:u.action})}
          ${btn('Отмена','region-dismiss',secondary)}</div></div>`;
      }else control=`<span class="region-price">${cost} ${stamp}</span>`;
    }
    return `<article class="late-row region-offer ${gem?'is-sapphire':''}" data-region-project="${esc(id)}">
      <div class="late-intro">${img(d.features[id]||iconFile(u.icon))}<div><b>${esc(u.title)}</b>
      <small>${esc(u.owned?u.effect:u.text)}</small></div></div>
      ${local&&!u.owned&&u.reason?'<small class="late-hint">'+esc(u.reason)+'</small>':''}
      ${control}</article>`;
  }
  // An upgrade is bound to the fixture where it is fitted. The main store
  // can show the same price and result, but cannot perform a remote build.
  function projectList(d,id,v,confirm){
    const group=buildAt(id);
    if(!property.includes(group))return '';
    const all=catalogue(v).filter(o=>o.group===group),scope=d.id+'-'+group;
    const purchased=all.filter(o=>o.owned),pending=all.filter(o=>!o.owned);
    const vault=purchasedSection(scope,purchased.map(o=>offerMarkup(d,o,true,confirm)),{open:purchasedIsOpen(scope)});
    const foundation=pending.find(o=>o.id===group);
    const stock=pending.filter(o=>o!==foundation).map(o=>offerMarkup(d,o,true,confirm));
    return '<div class="region-projects">'+(foundation?offerMarkup(d,foundation,true,confirm):'')+
      (stock.length?'<h3 class="folio-heading">Улучшения и помощники</h3>':'')+vault+
      '<section class="catalog-stock" aria-label="'+d.where+'">'+stock.join('')+'</section></div>';
  }
  const commandMagic={life:'life',lever:'telekinesis',astral:'astral',
    'align-ring':'telekinesis','align-notch':'telekinesis',pull:'telekinesis'};
  const iconsByMagic={life:sprite('life_leaf'),telekinesis:iconFile('telekinesis'),astral:iconFile('astral_lens')};
  const familiarIcons={owl:extra('owl'),trace:home('spring/fox-sit')};
  function eventIcon(d,a){
    if(a.type!=='REGION_EVENT'||d.id==='road')return '';
    return iconsByMagic[commandMagic[a.choice]]||(d.id==='swamp'&&familiarIcons[a.choice])||'';
  }
  function rowMarkup(d,r){
    const hints=new Set();
    const controls=r.buttons.map(b=>{
      const a=b.action;
      if(b.hint&&!b.selected&&!r.text?.includes(b.hint))hints.add(b.hint);
      const style=b.selected||r.buttons.length===1&&!b.disabled?'primary':'secondary';
      const icon=eventIcon(d,a);
      return `<button type="button" class="${style}${icon?' region-spell':''}" data-action="region-use-${esc(actionKey(a))}" ${eventAttrs(a)}
        ${a.orderId?'data-order-id="'+esc(a.orderId)+'"':''} ${a.type==='REGION_PRICE'?'aria-pressed="'+!!b.selected+'"':''}
        ${b.disabled?'disabled':''}>${icon?img(icon):''}${esc(b.label)}</button>`;
    }).join('');
    const pic=(d.id==='swamp'&&d.features[r.id])||({seedLunarflower:art('seedrack'),marshreed:sprite('reeds_01'),dust:iconFile('dust'),forestroot:sprite('resin_log_01'),
      rare:sprite('mushroom_blue_01'),cargo:d.features.courier,choice:sprite('life_leaf'),cart:art('wheel'),
      route:d.features.caravan,lift:iconFile('telekinesis'),safe:iconFile('resin'),dry:iconFile('fire')})[r.id]||iconFile(r.icon);
    return `<article class="late-row${r.id==='price'?' late-prices':''}" data-region-row="${esc(r.id)}">
      <div class="late-intro">${img(pic)}<div><b>${esc(r.title)}</b><small>${esc(r.text)}</small></div></div>
      ${r.story?'<p class="late-quote">'+esc(r.story)+'</p>':''}
      ${controls?'<div class="late-controls">'+controls+'</div>':''}
      ${[...hints].map(h=>'<small class="late-hint">'+esc(h)+'</small>').join('')}</article>`;
  }
  function tabBar(d,id,v){
    if(!lodging.includes(id)||!v.owned.house)return '';
    return `<nav class="exp-tabs late-tabs" aria-label="${d.labels.house}">${lodging.map(k=>
      `<button type="button" class="secondary" data-action="region-tab-${k}" aria-pressed="${id===k}">${k==='house'?'Улучшения':k==='stock'?'Склад':d.labels[k]}</button>`
    ).join('')}</nav>`;
  }
  function sectionRows(id,v){
    if((property.includes(id)||id==='plot2')&&!v.owned[id])return [];
    return section(v,id)?.rows||[];
  }
  function fingerprint(id,v){
    return JSON.stringify([section(v,id)?.title,sectionRows(id,v).map(r=>[r.id,r.buttons]),v.demand,read().coins,read().sapphires,
      property.includes(buildAt(id))?v.offers.filter(o=>o.group===buildAt(id)).map(o=>[o.available,o.owned,o.reason]):null]);
  }
  const reaching=(d,id,v)=>!!(v.unlocked&&read().free?.expansion?.scene===d.id&&world()?.regionalReach(site(d,id)));
  function open(d,id,options={}){
    const {reset=false,receipt='',confirm=''}=options;
    const v=view(d.id),part=section(v,id),s=read();
    if(!part||!reaching(d,id,v))return false;
    const unbuilt=property.includes(id)&&!v.owned[id];
    const title=unbuilt?v.offers.find(o=>o.id===id)?.title||part.title:part.title;
    const content=sectionRows(id,v);
    const event=d.events.includes(id);
    const alreadyLit=d.id==='swamp'&&id.startsWith('lantern-')&&v.lights?.lanterns?.includes(id.slice(8));
    const picture=event&&(alreadyLit?swampArt('lantern-lit'):d.features[id]);
    const intro=event?(picture?`<div class="late-welcome">${img(picture)}</div>`:''):
      (unbuilt?'':'<p class="late-desc">'+esc(part.text)+'</p>');
    const cash=event?esc(part.text):id==='contracts'?d.label:s.coins+' мон. · '+s.sapphires+' сапф.';
    const jump=d.id!=='road'&&id==='stall'&&!unbuilt?
      btn('Улучшения и работники','region-projects',secondary):'';
    const body=tabBar(d,id,v)+(receipt?'<div role="status" class="late-receipt">'+esc(receipt)+'</div>':'')+
      `<section class="late-section" data-region="${d.id}" data-region-section="${id}">${intro}${jump}${content.map(r=>rowMarkup(d,r)).join('')}`+
      projectList(d,id,v,confirm)+'</section>';
    sheet('region',esc(title),cash,body,{data:{region:d.id,id,confirm,receipt,signature:fingerprint(id,v)}});
    if(reset)modal.querySelector('.sheet-body').scrollTop=0;
    return true;
  }
  function villager(d,e,v){
    const road=d.id==='road';
    const line=road?
      e.late.town.done?'Ульяна с утра мукой всю кухню припорошила. Даже ругать не стала. Соскучилась я по этому беспорядку.':
        e.late.station.done?'На ярмарку собираюсь. Ульяна всегда у пекарни останавливалась. Может, там и встретимся.':
        'В первый раз за столько дней слышу стук колёс. Кажется, вот-вот Ульяна соскочит с телеги да крикнет: «Мама, держи хлеб!»':
      v.owned.gardener?'Дашь один живой корень, приготовлю два посева. А урожай соберёшь сам. Так ни один корешок не повредим.':
      v.irrigation==='public'||v.irrigation==='paid'?'Рассада после полива прямо на глазах поднялась. Как окрепнет, отнесу пару саженцев к воротам Веды.':
      'Старый дуб ожил, и лес будто выдохнул. Теперь бы рассаду поднять. Если ищешь работу, просьбы жителей висят под навесом.';
    const orders=pending(v);
    const title=road?'Настасья':'Лукерья';
    sheet('region-host',title,d.personAt,
      `<div class="late-welcome">${img(road?art('portrait-innkeeper'):d.features.caretaker)}<p>«${esc(line)}»</p></div>`+
      (orders.length?`<p class="small">${road?'У колодца':'Под навесом'}: ${orders.map(o=>esc(o.title)).join(' · ')}.</p>`+
        btn(road?'Отметить доску у колодца':'Отметить доску под навесом','walk-'+site(d,'contracts'),secondary):
        '<p class="small">Новые записи на доске будут к следующей смене.</p>'));
    return true;
  }
  function encounter(id){
    const found=location(id),e=read().free?.expansion;
    if(!found||!e)return false;
    const {d,key}=found,v=view(d.id);
    if(!reaching(d,key,v))return false;
    if(key===d.person)return villager(d,e,v);
    // Magic picked in the existing palette works directly on the matching
    // physical fixture. Approaching without a spell still opens local actions.
    const selected=activeMagic?.();
    if(selected&&d.id!=='road'&&d.events.includes(key)){
      const cast=sectionRows(key,v).flatMap(r=>r.buttons)
        .find(b=>!b.disabled&&b.action.type==='REGION_EVENT'&&commandMagic[b.action.choice]===selected);
      if(cast){
        if(dispatch(cast.action))clearMagic?.();
        return true;
      }
    }
    return open(d,key,{reset:true});
  }
  function use(key,id,v){
    const candidates=sectionRows(id,v).flatMap(r=>r.buttons);
    if(property.includes(buildAt(id)))candidates.push(...catalogue(v).filter(o=>o.group===buildAt(id)).flatMap(o=>o.buttons));
    return candidates.find(b=>key==='region-use-'+actionKey(b.action));
  }
  function action(key,panel,data){
    if(!read().free?.expansion)return false;
    const atlasDirect=key.startsWith('atlas-')&&Object.hasOwn(districts,key.slice(6));
    if(key==='atlas'||atlasDirect&&panel!=='atlas'){
      const origin=['book','homestead','premium'].includes(panel)?panel:'menu';
      atlas(atlasDirect?key.slice(6):'',origin,true,origin==='premium'?data:null);
      return true;
    }
    if(panel==='atlas'){
      if(key.startsWith('atlas-')&&Object.hasOwn(lands,key.slice(6))){
        atlas(key.slice(6),data.origin,false,data.shop);
      }else if(key==='atlas-mark'){
        const s=read(),e=expView(s,s.now);
        const first=waypoint(e.scene,data.dest);
        if(first&&(data.dest==='village'||e.scenes[data.dest]?.available)){
          close();
          if(!suggestPlace(first.id,first.place+' · проход отмечен ненадолго.'))toast('Эта тропа сейчас скрыта.');
        }
      }else if(key.startsWith('atlas-mark-')&&location(key.slice(11))?.d.id===data.dest){
        close();if(!markSite(key.slice(11)))toast('Здесь больше нет метки.');
      }else return false;
      return true;
    }
    if(panel!=='region'||!key.startsWith('region-'))return false;
    const {id,region}=data,d=districts[region],v=view(region);
    if(!reaching(d,id,v)){
      close();toast('Подойди поближе.');return true;
    }
    if(key.startsWith('region-tab-')&&lodging.includes(id)&&lodging.includes(key.slice(11))){
      if(!open(d,key.slice(11),{reset:true})){close();toast('Сначала войди в дом.');}
      return true;
    }
    if(key==='region-projects'){
      const projects=modal.querySelector('.region-projects');
      projects?.scrollIntoView?.({block:'start'});
      projects?.querySelector('summary')?.focus({preventScroll:true});
      return true;
    }
    if(key.startsWith('region-confirm-')||key==='region-dismiss'){
      open(d,id,{confirm:key.slice(15)});return true;
    }
    const b=use(key,id,v);
    if(!b||b.disabled)return true;
    const a=b.action;
    if(a.type==='REGION_BUY'&&v.offers.find(o=>o.id===a.id)?.currency==='sapphire'&&data.confirm!==a.id)return true;
    // Leave the sheet on a visible build or a decisive spell: the result is
    // in the world. Transfers and routine tasks stay at the same scroll offset.
    const leave=a.type==='REGION_BUY'&&(d.id!=='road'||property.includes(a.id))||
      a.type==='REGION_EVENT'&&(d.id==='road'?!['look','raise'].includes(a.choice):
        d.id==='swamp'?!['look-lower','look-upper'].includes(a.choice):
          ['private','public','take','leave','lever'].includes(a.choice)||a.id==='irrigation'&&a.choice==='life');
    let receipt='';
    if(dispatch(a,{keep:!leave,silent:!leave,receipt:msg=>receipt=msg})){
      if(a.type==='REGION_EVENT'&&commandMagic[a.choice]&&commandMagic[a.choice]===activeMagic?.())clearMagic?.();
      if(!leave&&!open(d,id,{receipt}))close();
    }
    return true;
  }
  function tick(panel,data){
    if(panel==='atlas'&&data?.dest==='swamp'){
      const d=districts.swamp,v=view(d.id),inside=onSite(d);
      if(!v.unlocked)return;
      // The clock may cross dusk while a player studies the atlas. Update
      // just these two rows, not the map and its scroll/focus position.
      for(const [id,title,message,active] of swampNotes(v)){
        const row=modal.querySelector('[data-swamp-atlas-note="'+id+'"]'),canMark=inside&&active;
        if(!row)continue;
        if(!!row.querySelector('button')!==canMark)row.innerHTML=atlasEntry(d,id,title,message,canMark);
        else textUpdate(row.querySelector('small'),message);
      }
      return;
    }
    if(panel!=='region')return;
    const d=districts[data.region],v=view(d.id),id=data.id;
    if(fingerprint(id,v)!==data.signature){if(!open(d,id,data))close();return;}
    // Updating only the text preserves focus, scroll and pending mobile taps.
    textUpdate(modal.querySelector('.late-desc'),section(v,id)?.text);
    const rows=modal.querySelectorAll('[data-region-row]');
    sectionRows(id,v).forEach((r,i)=>{
      textUpdate(rows[i]?.querySelector('.late-intro b'),r.title);
      textUpdate(rows[i]?.querySelector('.late-intro small'),r.text);
    });
  }
  function premium(){
    if(!read().free?.expansion)return [];
    return Object.values(districts).flatMap(d=>{
      const v=view(d.id);
      if(!v.unlocked)return [];
      return catalogue(v).filter(o=>o.currency==='sapphire')
        .map(o=>({...o,regional:true,region:d.id,area:d.label,icon:d.features[o.id]||iconFile(o.icon)}));
    });
  }
  return {link,journalMarkup,localOrders,estateLinks,herbalist,encounter,action,tick,markSite,premium};
}
