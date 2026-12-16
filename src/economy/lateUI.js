import './lateUI.css';
import {tradeView} from './lateEconomy.js';
import {iconFile} from './expansionUI.js';

const art=id=>'./assets/economy/late/'+id+'.webp';
const paintings={
  log:'mushroom-log',gemlog:'mushroom-log',seller:'worker-seller',clerk:'worker-seller-premium',
  gardener:'worker-gardener',apprentice:'worker-apprentice',alchemist:'worker-alchemist',mechanic:'portrait-mechanic',
  collector:'worker-collector',shelf:'shop-shelf',showcaseplus:'shop',pollinators:'hive',still:'still',
  gemstill:'still',annex:'annex',stall:'fair-stall',herbarium:'herbarium',insulatedcellar:'insulatedcellar',sortingtray:'sortingtray',
};
const portraits={
  innkeeper:'innkeeper',driver:'daughter','fair-driver':'daughter',keeper:'mechanic',workshop:'mechanic',apothecary:'apothecary',
};
export function portraitFor(action){
  const who=action.type==='EXP_PUZZLE'&&portraits[action.id];
  return who?art('portrait-'+who):'';
}
const escape=s=>String(s??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const secondary={secondary:true};
const tabs=[['counter','Прилавок'],['contracts','Контракты'],['line','Помощники']];
const physical={TRADE_OPEN:'late-shop',TRADE_LOG:'trade-log',TRADE_DISTILL:'trade-still',TRADE_CELLAR:'trade-still',TRADE_BLEND:'trade-still'};
const sites={'late-shop':'counter','trade-log':'log','trade-still':'still'};
const projects={'trade-annex':'annex','trade-hive':'pollinators'};
const walks={'late-shop':'Отметить прилавок','trade-log':'Отметить грибницу','trade-still':'Отметить куб'};
const tabTitle={counter:'Своя лавка',contracts:'Контракты',line:'Помощники',log:'Грибница',still:'Перегонный куб'};
const actionKey=a=>['type','id','target','item','choice','step'].map(k=>a[k]).filter(n=>n!=null).join('-');
export const eventAttrs=a=>['type','id','target','item','choice'].filter(k=>a[k]!=null)
  .map(k=>'data-'+(k==='type'?'event':k)+'="'+escape(a[k])+'"').join(' ');

// One economic projection for the physical shop and the four existing
// upgrade groups. Only a world encounter grants access to a workstation.
export function createLateUI({read,clock,btn,actions,img,sheet,dispatch,modal,openCalendar,openGear,openProject}){
  let cached,model,products;
  function view(){
    const s=read();
    if(!s.free?.expansion)return null;
    if(cached!==s){model=tradeView(s);cached=s;products=null;}
    return model;
  }
  function offers(){
    const raw=view()?.offers;if(!raw)return [];
    if(!products){
      const replacements=new Map(raw.filter(u=>u.owned&&u.baseId).map(u=>[u.baseId,u.title]));
      products=raw.map(u=>({...u,commerce:true,upgradedTo:replacements.get(u.id),
        icon:paintings[u.id]?art(paintings[u.id]):u.icon,action:u.action||{type:'TRADE_BUY',id:u.id}}));
    }
    return products;
  }
  const offer=id=>offers().find(o=>o.id===id);
  const section=id=>view()?.sections.find(x=>x.id===id);
  function shortcut(){
    if(!read().free?.expansion?.swamp?.owl)return '';
    const v=view();
    return `<button type="button" class="estate-path late-entrance" data-action="late-counter">
      ${img(art('shop'))}<span><b>${v.opened?'Своя лавка':'Савва ждёт у прилавка'}</b>
      <small>${escape(v.opened?v.summary:'Открыть лавку и принять первый заказ')}</small></span><i aria-hidden="true">›</i></button>`;
  }
  function projectLinks(category){
    if(!read().free.expansion.swamp.owl)return '';
    const links={
      house:[['Своя лавка','late-counter'],['Найм','project-seller']],
      brew:[['Перегонка','project-still']],
      garden:[['Грибница','project-log'],['Садовник','project-gardener']],
      magic:[['Снаряжение','exp-gear'],['Артефакты','project-waylamp']],
    };
    return `<div class="late-links">${links[category].map(([label,id])=>btn(label,id,secondary)).join('')}</div>`;
  }
  function afterPurchase(u){
    const id=u.id;
    if(u.upgradedTo)return '';
    if(id==='log'||id==='gemlog')return btn(walks['trade-log'],'walk-trade-log',secondary);
    if(['still','gemstill','cellar','herbarium','insulatedcellar'].includes(id))return btn(walks['trade-still'],'walk-trade-still',secondary);
    if(id==='sortingtray')return btn('Ящики мастерской','late-line',secondary);
    if(u.group==='artifacts')return btn('Снаряжение','exp-gear',secondary);
    if(id==='seller'||id==='clerk')return btn('К прилавку','late-counter',secondary);
    if(u.group==='staff')return btn('Работа помощников','late-line',secondary);
    if(u.group==='shop')return btn('К прилавку','late-counter',secondary);
    return '';
  }
  function rowMarkup(r,site){
    const buttons=(r.buttons||[]).filter(b=>b.action);
    const hints=new Set(), links=new Set();
    const controls=buttons.map(b=>{
      const a=b.action, place=physical[a.type];
      if(place&&site!==place){if(view().atHome)links.add(place);return '';}
      if(a.type==='TRADE_STOCK'&&a.item==='potion'&&b.hint==='Свари в котле.')return btn('Сварить настой','walk-cauldron');
      if(b.hint&&!b.selected&&!r.text?.includes(b.hint))hints.add(b.hint);
      if(a.type==='TRADE_BUY')return btn(escape(b.label),'project-'+a.id,secondary);
      const selected=['TRADE_PRICE','TRADE_RULE','TRADE_PIN','TRADE_EQUIP'].includes(a.type)?' aria-pressed="'+!!b.selected+'"':'';
      const style=b.selected||buttons.length===1&&!b.disabled?'primary':'secondary';
      const label=escape(b.label);
      return `<button type="button" class="${style}" data-action="late-use-${escape(actionKey(a))}" ${eventAttrs(a)}
        ${selected} ${b.disabled?'disabled':''}>${a.type==='TRADE_PRICE'?label.replace(' ','<br>'):label}</button>`;
    });
    for(const place of links){
      const need=place==='trade-log'?'log':place==='trade-still'?'still':'';
      if(need&&!offer(need)?.owned)controls.push(btn('Посмотреть улучшение','project-'+need,secondary));
      else controls.push(btn(walks[place],'walk-'+place));
    }
    const pic=paintings[r.id]?art(paintings[r.id]):r.icon&&iconFile(r.icon);
    const prices=buttons.some(b=>b.action.type==='TRADE_PRICE');
    return `<article class="late-row${prices?' late-prices':''}" data-trade-row="${escape(r.id)}">
      <div class="late-intro">${pic?img(pic):''}<div><b>${escape(r.title)}</b>${r.text?'<small>'+escape(r.text)+'</small>':''}</div></div>
      ${r.story?`<p class="late-quote">${escape(r.story)}</p>`:''}
      ${r.recipeKind?btn('Рецепт','formula-'+r.recipeKind,secondary):''}
      ${controls.length?'<div class="late-controls">'+controls.join('')+'</div>':''}
      ${[...hints].map(h=>'<small class="late-hint">'+escape(h)+'</small>').join('')}</article>`;
  }
  function content(id,site){
    const part=section(id);
    if(!part)return '';
    const rows=part.rows.filter(r=>id!=='artifacts'||r.id!=='lunar-lens'&&r.id!=='lens'&&!r.buttons?.some(b=>b.action?.type==='EXP_EQUIP'));
    return `<section class="late-section" data-trade-section="${id}">
      ${id==='week'?'<h3 class="folio-heading">'+escape(part.title)+'</h3>':''}
      ${part.text?'<p class="late-desc">'+escape(part.text)+'</p>':''}${rows.map(r=>rowMarkup(r,site)).join('')}</section>`;
  }
  const weekMarkup=()=>read().free?.expansion?.swamp?.owl?content('week'):'';
  const gearMarkup=()=>read().free?.expansion?.swamp?.owl?content('artifacts')+btn('Улучшения артефактов','project-waylamp',secondary):'';
  function meter(v){
    const timer=(key,ms)=>`<b data-late-clock="${key}">${clock(ms)}</b>`;
    const t=read().free.expansion.trade;
    const caption='Продано: '+v.sold+' · чистыми '+v.net+' мон.';
    const account=v.sold?`<details class="late-earnings"><summary>${caption}</summary>
      Выручка ${t.gross} · тара −${t.gross-t.net-t.commission} · комиссия −${t.commission}</details>`:'<small>'+caption+'</small>';
    return `<div class="late-demand">
      <div><span>Спрос</span><strong>${v.demand} / 24</strong></div>
      <div><span>До обновления</span>${timer('shiftMs',v.shiftMs)}</div>
      <progress value="${v.demand}" max="24" aria-label="Остаток спроса"></progress>
      ${account}
      ${v.nextMs>0?'<small>Покупатель через '+timer('nextMs',v.nextMs)+'</small>':''}
      </div>`;
  }
  // The cut-in lives on this counter, not in another quest dialog. A player
  // who solved the mystery before starting a shop won't meet a second shadow.
  function visitor(){
    return `<section class="late-visitor" role="status" aria-label="Первая гостья">
      <b>Савва открыл лавку · +2 травы и +2 гриба</b>
      <div>${img('./assets/chapter2/resident_woman.webp')}
        <p><strong>Путница</strong>«С самого тракта за мной кто-то идёт. Я остановлюсь, а он делает ещё шаг…»</p></div>
      <div>${img('./assets/economy/world/cat.webp')}
        <p><strong>Уголёк</strong>«Гостья ушла. А тень-то здесь! Гляди, сова нашла на ней Печать Гильдии».</p></div>
      ${btn('К началу тракта','trail-road',secondary)}</section>`;
  }
  function footer(id){
    const links={
      counter:[['Найм','project-seller'],[offer('shelf')?.owned?'Витрина':'Ещё полка','project-'+(offer('shelf')?.owned?'showcaseplus':'shelf')],['Все заказы','village']],
      contracts:[['К прилавку','late-counter'],['К столу контрактов','project-desk']],
      line:[['Найм и цены','project-seller'],['Грибница','late-log'],['Перегонка','late-still']],
      log:[['Улучшить','project-log'],['Помощники','late-line']],
      still:[['Улучшить','project-still'],['Контракты','late-contracts']],
    };
    return `<div class="late-links">${links[id].map(([t,k])=>btn(t,k,secondary)).join('')}</div>`;
  }
  function open(id,site=null,reset=true,message='',opening=false){
    const v=view();if(!v)return;
    if(!v.opened)id='counter';
    const page=section(id);if(!page)return;
    const nav=v.opened&&tabs.some(([key])=>key===id)?`<nav class="exp-tabs late-tabs" aria-label="Своя лавка">
      ${tabs.map(([key,label])=>`<button type="button" class="secondary" aria-pressed="${id===key}" data-action="late-${key}">${label}</button>`).join('')}</nav>`:'';
    const cash=read().coins+' мон. · '+read().sapphires+' сапф.';
    const intro=v.opened?'':`<div class="late-welcome">${img(art('shop'))}<div><b>Первая полка</b>
      <p>Здесь будут покупать твои настои. Позже можно нанять продавца и принимать заказы со всего тракта.</p></div></div>`;
    const prompt=opening&&!read().free.expansion.late?.road?.inn?visitor():
      message?`<div role="status" class="late-receipt">${escape(message)}</div>`:'';
    sheet('late-shop',tabTitle[id],cash,nav+intro+prompt+
      (v.opened&&id==='counter'?meter(v):'')+
      (!v.atHome?btn('К выходу отсюда','trail-village',secondary):'')+
      (id==='line'?footer(id):'')+content(id,site)+(v.opened&&id!=='line'?footer(id):''),
      {data:{page:id,site,demand:v.demand,structure:structure(page)},focus:reset});
    const body=modal.querySelector('.sheet-body');if(reset)body.scrollTop=0;
  }
  function encounter(id){
    if(Object.hasOwn(projects,id)&&view()){openProject(projects[id]);return true;}
    if(!Object.hasOwn(sites,id)||!view())return false;
    open(sites[id],id);return true;
  }
  function action(key,panel,data){
    if(!key.startsWith('late-')||!read().free?.expansion)return false;
    if(key==='late-confirm')return false;
    if(key==='late-week'){openCalendar();return true;}
    if(key==='late-artifacts'){openGear();return true;}
    if(key.startsWith('late-use-')){
      const id=panel==='daily'?'week':panel==='exp-gear'?'artifacts':panel==='late-shop'?data?.page:null;
      const button=id&&section(id)?.rows.flatMap(r=>r.buttons||[]).find(b=>b.action&&'late-use-'+actionKey(b.action)===key);
      if(!button||button.disabled)return true;
      const a=button.action;
      if(physical[a.type]&&data?.site!==physical[a.type])return true;
      if(a.type==='TRADE_BUY'){openProject(a.id);return true;}
      let note='';
      if(dispatch(a,{keep:true,silent:true,receipt:text=>note=text})){
        if(panel==='daily')openCalendar();
        else if(panel==='exp-gear')openGear();
        else open(id,data.site,a.type==='TRADE_OPEN',note,a.type==='TRADE_OPEN');
      }
      return true;
    }
    const page=key.slice(5);
    if(!Object.hasOwn(tabTitle,page))return false;
    open(page,panel==='late-shop'?data?.site:null);
    return true;
  }
  // Only rebuild when actions or availability change (e.g. a finished pot).
  // Text-only updates leave the player's scroll and pointer target intact.
  function structure(page){
    return JSON.stringify(page.rows.map(r=>[r.id,r.buttons.map(b=>[b.action,b.label,b.disabled,b.selected])]));
  }
  function tick(panel,data,traded){
    if(panel!=='late-shop')return;
    const v=view(),page=section(data.page);
    if(!page)return;
    if(traded||data.demand!==v.demand||data.structure!==structure(page)){
      const el=modal.querySelector('.sheet-body'),focused=document.activeElement?.dataset.action;
      const at=el.scrollTop,account=modal.querySelector('.late-earnings')?.open;
      open(data.page,data.site,false);
      if(account)modal.querySelector('.late-earnings')?.setAttribute('open','');
      modal.querySelector('.sheet-body').scrollTop=at;
      if(focused)Array.from(modal.querySelectorAll('button')).find(b=>b.dataset.action===focused)?.focus({preventScroll:true});
    }else{
      const update=(el,text)=>{if(el&&el.textContent!==text)el.textContent=text;};
      update(modal.querySelector('.late-desc'),page.text);
      const rows=modal.querySelectorAll('.late-row');
      page.rows.forEach((row,i)=>{
        update(rows[i]?.querySelector('.late-intro b'),row.title);
        update(rows[i]?.querySelector('.late-intro small'),row.text);
      });
      for(const node of modal.querySelectorAll('[data-late-clock]'))update(node,clock(v[node.dataset.lateClock]));
    }
  }
  function workshopPreview(){
    return view()?.owned.still?'Роса, выдержка и концентрат · отдельные заказы':
      'Эссенция росы, выдержанный эликсир и концентрат · когда откроется куб';
  }
  return {offers,offer,shortcut,projectLinks,afterPurchase,gearMarkup,weekMarkup,encounter,action,tick,workshopPreview};
}
