import './regionalUI.css';
import {regionView} from './regionalEconomy.js';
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
const features={
  house:art('road-cottage'),stall:art('road-stall'),plot:art('road-mint'),
  brew:home('pot-good'),stock:art('insulatedcellar'),contracts:'./assets/v2/props/prop_notice_board.webp',
  caravan:art('road-caravan'),rain:art('road-caravan'),hearth:home('hearth-lit'),gemhearth:art('runeburner'),
  glass:extra('greenhouse'),gemglass:extra('glassframe'),rack:art('seedrack'),shelf:art('shop-shelf'),
  gemshelf:art('shop'),seller:art('worker-seller'),gardener:art('worker-gardener'),courier:art('wagon'),
};
const context={house:'Домик',brew:'Котёл',stock:'Склад',stall:'Лавка',plot:'Мята',
  contracts:'Заказы',caravan:'Обоз',rain:'Груз',exit:'Наружу',host:'Настасья'};
export const regionalLabel=id=>id?.startsWith?.('reg-')?context[id.slice(4)]||'':'';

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
  forest:'лесной питомник и мастерская корневого лака',
  swamp:'влажный сад и воск из камыша',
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
const eventLive=v=>!routed(v)||v.rain!=='done';
const catalogue=v=>v.offers.filter(o=>!o.replacedBy&&!o.exclusive);
const property=['house','stall','plot'];
const lodging=['house','brew','stock'];
const process=['brew','stock','stall','plot','contracts','caravan','rain'];
const price=u=>u.price+(u.currency==='sapphire'?' сапф.':' мон.');
const actionKey=a=>[a.type,a.id,a.target,a.item,a.choice,a.step,a.orderId].filter(k=>k!=null).join('-');
const textUpdate=(node,t)=>{if(node&&node.textContent!==t)node.textContent=t;};

export function createRegionalUI({read,sheet,btn,img,modal,world,dispatch,close,suggestPlace,toast}){
  let cached,model;
  function view(){
    const s=read();
    if(s!==cached){model=regionView(s);cached=s;}
    return model;
  }
  function link(){
    const e=read().free?.expansion;
    if(!e)return '';
    const activity=e.late?.road.done&&eventLive(view());
    return `<button type="button" class="estate-path atlas-entry" data-action="atlas">
      ${img(iconFile('map'))}<span><b>Карта мира</b><small>${activity?'На тракте нужна помощь':'Сейчас: '+place(e.scene||'village')}</small></span></button>`;
  }
  // An overview only. It never submits a purchase or a contract remotely.
  function drawing(scenes,current,dest,route,v){
    const highlighted=new Set(route.slice(1).map((id,i)=>parent(id)===route[i]?id:route[i]));
    const lines=[],nodes=[];
    for(const [id,[x,y,name,file,d]] of Object.entries(lands)){
      const here=id===current,locked=id!=='village'&&!scenes[id].available;
      if(d)lines.push(`<path data-road="${id}" class="${locked?'closed':highlighted.has(id)?'follow':'open'}" d="${d}"/>`);
      const activity=id==='road'&&v.unlocked&&eventLive(v);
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
  function roadNotes(v,here){
    const entry=(id,title,sub,active=true)=>{
      const label=img(features[id])+`<span><b>${esc(title)}</b><small>${esc(sub)}</small></span>`;
      return here&&active?`<button type="button" class="atlas-work" data-action="atlas-mark-reg-${id}">${label}<em>Метка</em></button>`:
        `<div class="atlas-work">${label}</div>`;
    };
    const board=pending(v),jobs=board.map(o=>o.title).join(' · ');
    const choices=v.unlocked?entry('contracts','Заказы у колодца · '+board.length,jobs||'Новые поручения появятся в следующую смену.')+
      (routed(v)?entry('caravan','Обоз на развилке',v.caravan==='city'?'Обоз отправился в город.':'Обоз остановился у двора.',false):
        entry('caravan','Обоз на развилке',v.caravan==='seen'?'Путники ждут решения.':'Колесо телеги застряло у развилки.'))+
      (v.rain==='done'||!routed(v)?'':entry('rain','Груз под дождём',v.rain==='raised'?'Ящики под навесом.':'У телеги промокли ящики.')):'';
    const offers=catalogue(v);
    const built=property.map(id=>offers.find(o=>o.id===id)).filter(Boolean);
    return (v.unlocked?'':'<p class="small">Заказы и стройка откроются, когда раскроешь тайну Печати на тракте.</p>')+
      choices+'<h3 class="folio-heading">Подворье на тракте</h3>'+
      built.map(u=>entry(u.id,u.title,u.owned?(u.id==='house'?`Есть · склад ${v.used}/${v.capacity}`:'Есть'):'Построить · '+price(u),v.unlocked)).join('')+
      (offers.length?`<details class="journal-fold" data-atlas-plans><summary>Улучшения и помощники</summary>
        ${offers.filter(o=>!property.includes(o.id)&&!o.owned).map(o=>offerMarkup(o,false,'')).join('')}
        ${purchasedSection('road-plan',offers.filter(o=>o.owned).map(o=>offerMarkup(o,false,'')))}</details>`:'');
  }
  function atlas(dest,origin,reset=false,shop=null){
    const s=read(), e=expView(s,s.now), v=view(), current=e.scene||'village';
    dest=dest||current;
    const here=current===dest,q=e.scenes[dest],locked=q&&!q.available;
    const route=atlasRoute(current,dest),first=waypoint(e.scene,dest);
    const title=SCENES[dest]?.title||'Деревня и усадьба';
    const line=locked?esc(q.reason):here?'Ты здесь':route.map(place).join(' · ');
    const mark=first&&!locked?btn('Отметить проход: '+first.place,'atlas-mark'):'';
    const resources=q?.resources.filter(r=>r.visible).map(r=>r.title).join(', ');
    const jobs=dest==='village'?freeBoard(s).filter(o=>o.available||o.accepted):[];
    const clue=locked?'':here?(!q?'Дома есть котёл и сундук. Просьбы жителей ищи на доске.':
      q.done?'':q.detail):first?.id==='scene-exit'?'Сначала вернись к выходу.':SCENES[route[1]]?.way;
    const currentNotes=dest==='road'?roadNotes(v,here):dest==='village'?
      `<p class="small">Доска объявлений · ${jobs.length} · принято ${jobs.filter(j=>j.accepted).length}</p>`+
      (here?'<div class="late-links">'+btn('Отметить дом','walk-cauldron',secondary)+btn('Отметить доску','walk-board',secondary)+'</div>':''):'';
    const overview=`<section class="atlas-info" aria-live="polite">
      <h3>${esc(title)}</h3><span>${locked?lock:''}${line}</span>
      ${clue?'<p>'+esc(clue)+'</p>':''}${mark}</section>`;
    sheet('atlas','Карта мира','Ты здесь: '+place(current),
      drawing(e.scenes,current,dest,route,v)+overview+currentNotes+
      (resources?'<p class="small"><b>Можно найти:</b> '+resources+'.</p>':'')+
      (future[dest]?'<p class="atlas-later"><b>В планах:</b> '+future[dest]+'.</p>':'')+
      btn(origin==='book'?'В журнал':origin==='homestead'?'К улучшениям':origin==='premium'?'В лавку':'В меню',
        origin==='premium'?'atlas-return-shop':origin,secondary),
      {data:{origin,dest,shop}});
    if(reset)modal.querySelector('.sheet-body').scrollTop=0;
  }
  function markSite(id){
    const e=read().free?.expansion;
    if(!e?.late?.road.done||!Object.hasOwn(context,id.slice(4)))return false;
    const atRoad=e.scene==='road';
    const first=!atRoad&&waypoint(e.scene,'road');
    return suggestPlace(atRoad?id:first.id,(atRoad?context[id.slice(4)]:'Сначала: '+first.place)+' · метка на карте.');
  }
  function offerMarkup(u,local,confirm){
    const gem=u.currency==='sapphire',stamp=esc(price(u));
    const action=u.buttons[0],id=u.id;
    const label=esc(action.label)+' · '+stamp;
    const cost=gem?img(iconFile('sapphire')):img(iconFile('coin'));
    let control='';
    if(!u.owned){
      if(local&&u.available){
        if(!gem)control=btn(label,'region-use-'+actionKey(u.action),{event:u.action});
        else if(confirm!==id)control=btn(label,'region-confirm-'+id,secondary);
        else control=`<div class="region-confirm"><b>Сапфиры: ${read().sapphires} → ${read().sapphires-u.price}</b>
          <div class="late-controls">${btn('Потратить '+u.price,'region-use-'+actionKey(u.action),{event:u.action})}
          ${btn('Отмена','region-dismiss',secondary)}</div></div>`;
      }else control=`<span class="region-price">${cost} ${stamp}</span>`;
    }
    return `<article class="late-row region-offer ${gem?'is-sapphire':''}" data-region-project="${esc(id)}">
      <div class="late-intro">${img(features[id]||iconFile(u.icon))}<div><b>${esc(u.title)}</b>
      <small>${esc(u.owned?u.effect:u.text)}</small></div></div>
      ${local&&!u.owned&&u.reason?'<small class="late-hint">'+esc(u.reason)+'</small>':''}
      ${control}</article>`;
  }
  // An upgrade is bound to the fixture where it is fitted. The main store
  // can show the same price and result, but cannot perform a remote build.
  function projectList(id,v,confirm){
    const group=lodging.includes(id)?'house':id;
    if(!property.includes(group))return '';
    const all=catalogue(v).filter(o=>o.group===group),scope='road-'+group;
    const purchased=all.filter(o=>o.owned),pending=all.filter(o=>!o.owned);
    const vault=purchasedSection(scope,purchased.map(o=>offerMarkup(o,true,confirm)),{open:purchasedIsOpen(scope)});
    const foundation=pending.find(o=>o.id===group);
    const stock=pending.filter(o=>o!==foundation).map(o=>offerMarkup(o,true,confirm));
    return (foundation?offerMarkup(foundation,true,confirm):'')+
      (stock.length?'<h3 class="folio-heading">Улучшения и помощники</h3>':'')+vault+
      '<section class="catalog-stock" aria-label="На тракте">'+stock.join('')+'</section>';
  }
  function rowMarkup(r){
    const hints=new Set();
    const controls=r.buttons.map(b=>{
      const a=b.action;
      if(b.hint&&!b.selected&&!r.text?.includes(b.hint))hints.add(b.hint);
      const style=b.selected||r.buttons.length===1&&!b.disabled?'primary':'secondary';
      return `<button type="button" class="${style}" data-action="region-use-${esc(actionKey(a))}" ${eventAttrs(a)}
        ${a.orderId?'data-order-id="'+esc(a.orderId)+'"':''} ${a.type==='REGION_PRICE'?'aria-pressed="'+!!b.selected+'"':''}
        ${b.disabled?'disabled':''}>${esc(b.label)}</button>`;
    }).join('');
    const pic=({seedLunarflower:art('seedrack'),marshreed:sprite('reeds_01'),dust:iconFile('dust'),
      rare:sprite('mushroom_blue_01'),cargo:features.courier,choice:sprite('life_leaf'),cart:art('wheel'),
      route:features.caravan,lift:iconFile('telekinesis'),safe:iconFile('resin'),dry:iconFile('fire')})[r.id]||iconFile(r.icon);
    return `<article class="late-row${r.id==='price'?' late-prices':''}" data-region-row="${esc(r.id)}">
      <div class="late-intro">${img(pic)}<div><b>${esc(r.title)}</b><small>${esc(r.text)}</small></div></div>
      ${r.story?'<p class="late-quote">'+esc(r.story)+'</p>':''}
      ${controls?'<div class="late-controls">'+controls+'</div>':''}
      ${[...hints].map(h=>'<small class="late-hint">'+esc(h)+'</small>').join('')}</article>`;
  }
  function tabBar(id){
    if(!lodging.includes(id)||!view().owned.house)return '';
    return `<nav class="exp-tabs late-tabs" aria-label="Путевой дом">${lodging.map(k=>
      `<button type="button" class="secondary" data-action="region-tab-${k}" aria-pressed="${id===k}">${k==='house'?'Улучшения':context[k]}</button>`
    ).join('')}</nav>`;
  }
  function sectionRows(id,v){
    if(!process.includes(id)||property.includes(id)&&!v.owned[id])return [];
    return section(v,id)?.rows||[];
  }
  function fingerprint(id,v){
    return JSON.stringify([section(v,id)?.title,sectionRows(id,v).map(r=>[r.id,r.buttons]),v.demand,read().coins,read().sapphires]);
  }
  function open(id,options={}){
    const {reset=false,receipt='',confirm=''}=options;
    const v=view(),part=section(v,id),s=read();
    if(!part||!v.unlocked||!v.atRoad||!world()?.regionalReach('reg-'+id))return false;
    const title=property.includes(id)&&!v.owned[id]?v.offers.find(o=>o.id===id).title:part.title;
    const content=sectionRows(id,v);
    const event=id==='caravan'||id==='rain';
    const intro=event?`<div class="late-welcome">${img(features[id])}</div>`:
      (property.includes(id)&&!v.owned[id]?'':'<p class="late-desc">'+esc(part.text)+'</p>');
    const cash=event?part.text:id==='contracts'?'Торговый тракт':s.coins+' мон. · '+s.sapphires+' сапф.';
    const body=tabBar(id)+(receipt?'<div role="status" class="late-receipt">'+esc(receipt)+'</div>':'')+
      `<section class="late-section" data-region-section="${id}">${intro}${content.map(rowMarkup).join('')}`+
      (id==='stock'||id==='brew'?'':projectList(id,v,confirm))+'</section>';
    sheet('region',esc(title),cash,body,{data:{site:'reg-'+id,id,confirm,signature:fingerprint(id,v)}});
    if(reset)modal.querySelector('.sheet-body').scrollTop=0;
    return true;
  }
  function encounter(id){
    const e=read().free?.expansion;
    if(!id?.startsWith?.('reg-')||!e)return false;
    if(id==='reg-host'){
      const v=view();
      if(!v.unlocked||!v.atRoad||!world()?.regionalReach(id))return false;
      const line=e.late.town.done?'Ульяна с утра мукой всю кухню припорошила. Даже ругать не стала. Соскучилась я по этому беспорядку.':
        e.late.station.done?'На ярмарку собираюсь. Ульяна всегда у пекарни останавливалась. Может, там и встретимся.':
        'В первый раз за столько дней слышу стук колёс. Кажется, вот-вот Ульяна соскочит с телеги да крикнет: «Мама, держи хлеб!»';
      const orders=pending(v);
      sheet('region-host','Настасья','Хозяйка постоялого двора',
        `<div class="late-welcome">${img(art('portrait-innkeeper'))}<p>«${line}»</p></div>`+
        (orders.length?'<p class="small">У колодца: '+orders.map(o=>esc(o.title)).join(' · ')+'.</p>'+
          btn('Отметить доску у колодца','walk-reg-contracts',secondary):
          '<p class="small">Новые записи на доске будут к следующей смене.</p>'));
      return true;
    }
    return open(id.slice(4),{reset:true});
  }
  function use(key,id){
    const v=view();
    const candidates=sectionRows(id,v).flatMap(r=>r.buttons);
    if(property.includes(id))candidates.push(...v.offers.filter(o=>o.group===id).flatMap(o=>o.buttons));
    return candidates.find(b=>key==='region-use-'+actionKey(b.action));
  }
  function action(key,panel,data){
    if(!read().free?.expansion)return false;
    if(key==='atlas'||key==='atlas-road'&&panel!=='atlas'){
      const origin=['book','homestead','premium'].includes(panel)?panel:'menu';
      atlas(key==='atlas'?'':'road',origin,true,origin==='premium'?data:null);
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
      }else if(key.startsWith('atlas-mark-reg-')&&data.dest==='road'&&view().atRoad){
        close();if(!markSite(key.slice(11)))toast('Здесь больше нет метки.');
      }else return false;
      return true;
    }
    if(panel!=='region'||!key.startsWith('region-'))return false;
    const {id,site}=data,v=view();
    if(!v.unlocked||!v.atRoad||!world()?.regionalReach(site)){
      close();toast('Подойди поближе.');return true;
    }
    if(key.startsWith('region-tab-')&&lodging.includes(id)&&lodging.includes(key.slice(11))){
      if(!open(key.slice(11),{reset:true})){close();toast('Войди в путевой дом.');}
      return true;
    }
    if(key.startsWith('region-confirm-')||key==='region-dismiss'){
      open(id,{confirm:key.slice(15)});return true;
    }
    const b=use(key,id);
    if(!b||b.disabled)return true;
    const a=b.action;
    if(a.type==='REGION_BUY'&&v.offers.find(o=>o.id===a.id)?.currency==='sapphire'&&data.confirm!==a.id)return true;
    // Leave the sheet on a visible build or a decisive spell: the result is
    // in the world. Transfers and routine tasks stay at the same scroll offset.
    const leave=a.type==='REGION_BUY'&&property.includes(a.id)||
      a.type==='REGION_EVENT'&&!['look','raise'].includes(a.choice);
    let receipt='';
    if(dispatch(a,{keep:!leave,silent:!leave,receipt:msg=>receipt=msg})&&!leave){
      if(!open(id,{receipt}))close();
    }
    return true;
  }
  function tick(panel,data){
    if(panel!=='region')return;
    const v=view(),id=data.id;
    if(fingerprint(id,v)!==data.signature){open(id,{confirm:data.confirm});return;}
    // Updating only the text preserves focus, scroll and pending mobile taps.
    textUpdate(modal.querySelector('.late-desc'),section(v,id)?.text);
    const rows=modal.querySelectorAll('[data-region-row]');
    sectionRows(id,v).forEach((r,i)=>{
      textUpdate(rows[i]?.querySelector('.late-intro b'),r.title);
      textUpdate(rows[i]?.querySelector('.late-intro small'),r.text);
    });
  }
  function premium(){
    if(!read().free?.expansion?.late?.road.done)return [];
    return catalogue(view()).filter(o=>o.currency==='sapphire').map(o=>({...o,regional:true,icon:features[o.id]}));
  }
  return {link,encounter,action,tick,markSite,premium};
}
