// Days 4–10: the ledger is the sole clock. A sold bottle, an order and a
// display shelf never share stock. Jobs have a finite, pre-paid assignment.
import { consumeHome, homeInventory } from './expansionInventory.js';
import { artisanItems, artisanKindFor, artisanLock } from './recipeGrowth.js';
import { recipeContracts } from './lateRecipeOrders.js';

const MINUTE=60000, DAY=1440*MINUTE;
const localDay=now=>Math.floor((now+5*60*MINUTE)/DAY);
const exp=s=>s.free?.expansion;
const shop=s=>exp(s)?.trade;
const time=ms=>{
  if(ms<=0)return 'готово';
  const n=Math.ceil(ms/1000);
  return n>=60?Math.floor(n/60)+':'+String(n%60).padStart(2,'0'):n+' с';
};
export const TRADE_DAILY=Object.freeze([4,6,8,10,12,15,20]);
export const TRADE_TERMS=Object.freeze({shift:30*MINUTE, visitor:45000, demand:24, tare:2,
  gardener:90000, brew:MINUTE, rawCapacity:6, stockCapacity:8, outputCapacity:10});
const {shift,visitor,demand,tare,gardener,brew,rawCapacity,stockCapacity,outputCapacity}=TRADE_TERMS;
const rates={
  low:    {label:'Низкая',gross:20,units:3},
  normal: {label:'Обычная',gross:26,units:4},
  high:   {label:'Высокая',gross:32,units:6},
};
const productTitles={potion:'Целебный настой',tonic:'Хвойный тоник',restorative:'Восстанавливающая настойка',
  dewdrop:'Эссенция росы',reservewine:'Выдержанный эликсир',concentrate:'Концентрат',
  ...Object.fromEntries(Object.entries(artisanItems).map(([id,item])=>[id,item.title]))};
const products=['potion','tonic'];
const total=t=>t.stock.potion+t.stock.tonic;
const cap=t=>stockCapacity+(t.owned.showcaseplus?4:0)+(t.owned.shelf?4:0)+(t.owned.marketStall?2:0);
const rawLimit=t=>rawCapacity+(t.owned.gemlog?2:0)+(t.owned.annex?4:0)+(t.owned.pollinators?4:0);
const outputLimit=t=>outputCapacity+(t.owned.annex?4:0)+(t.owned.sortingtray?4:0);
const slotMs=t=>t.owned.showcaseplus?36000:visitor;
const weekOf=(t,at)=>Math.floor((localDay(at)-t.firstDay)/7);
const week=(no=0)=>({no,sales:0,orders:0,crops:0,claimed:[]});
function progress(t,id,now){
  const no=weekOf(t,now);
  if(t.week.no!==no)t.week=week(no);
  t.week[id]++;
}
function sceneDay(s){
  const e=exp(s),a=e?.late;
  return !e?.swamp?.owl?3:a?.town?.done?10:a?.town?.lantern?9:a?.town?.vial?8:
    a?.station?.done?7:a?.station?.stopped?6:a?.road?.done?5:4;
}
function createShop(s){
  // The rescue recipe 'G' alone does not teach a two-bottle batch.
  let manual=0, herb=false, kind=null;
  const planted=new Map();
  for(const a of s.history){
    if(a.type==='FREE_BREW')kind=a.kind;
    if(a.type==='COLLECT'){ if(['P','PP','PPP'].includes(kind))manual++; kind=null; }
    if(a.type==='PLANT')planted.set('bed','herb');
    if(a.type==='ECON_PLANT')planted.set(a.target,a.item);
    if(a.type==='HARVEST'||a.type==='ECON_HARVEST'){
      const id=a.type==='HARVEST'?'bed':a.target;
      if(planted.get(id)==='herb'||(id==='bed'&&!planted.has(id)))herb=true;
      planted.delete(id);
    }
  }
  return {opened:true,firstDay:localDay(s.now),openedAt:s.now,manual,herb,
    price:'normal',adaptive:false,duty:false,stock:{potion:0,tonic:0},cursor:0,
    demand,resetAt:s.now+shift,nextAt:0,sold:0,net:0,commission:0,gross:0,last:null,
    owned:{},tiers:{},slots:{research:exp(s).lens?.equipped?'lunar-lens':null,craft:null},
    week:week(),contracts:{},delivered:{},contractsNet:0,pin:null,logAt:0,logCount:0,
    bin:{herb:0,mushroom:0,potion:0},line:null,distill:[],distilled:0,cellarAt:0,
    routeAt:0,rareCount:0,brewCount:0};
}
// Mutate detached transaction records only.
const clone=t=>({...t,stock:{...t.stock},owned:{...t.owned},tiers:{...t.tiers},slots:{...t.slots},
  line:t.line&&{...t.line},bin:{...t.bin},week:{...t.week},contracts:{...t.contracts},
  delivered:{...t.delivered},distill:[...t.distill]});
const patchTrade=(s,t)=>({...s,free:{...s.free,expansion:{...exp(s),trade:t}}});
// Road orders can precede Savva's optional tutorial. Use one book from the
// very first reservation; opening the shutters never resets its quotas.
export function marketStart(s,region='road') {
  const marker=region==='swamp'?'owl':region==='forest'?'tree-heart':'road-seal';
  return shop(s)?.openedAt ?? s.history?.find(a=>a.type==='EXP_PUZZLE'&&a.id===marker)?.now ?? s.now;
}
export function regionalLedger(s,region='road') {
  const t=shop(s);
  if(t)return clone(t);
  const openedAt=marketStart(s,region);
  return {...createShop(s),opened:false,openedAt,resetAt:openedAt+(Math.floor((s.now-openedAt)/shift)+1)*shift};
}
export function deliverRegionalOrder(t,id,at) {
  const q=t.contracts[id];
  t.contractsNet+=q.net;
  t.delivered[id]=Math.floor((at-t.openedAt)/shift);
  delete t.contracts[id];
  progress(t,'orders',at);
}
export const FOREST_ORDER='forest-lacquer';
export const SWAMP_ORDER='swamp-wax';
export const marketQuota=(s,now=s.now,region='road')=>Math.floor((now-marketStart(s,region))/shift);
const lacquerJob=id=>typeof id==='string'&&/^job-ROOTLACQUER-\d+$/.test(id);
const waxJob=id=>typeof id==='string'&&/^job-REEDWAX-\d+$/.test(id);
function specialtySlot(s,now,region,slot,oldJob) {
  const t=shop(s),quota=marketQuota(s,now,region);
  if(t?.contracts[slot]||s.free?.accepted?.some(oldJob))return 'accepted';
  if(t?.delivered[slot]===quota)return 'spent';
  const since=marketStart(s,region)+quota*shift;
  for(let i=(s.history?.length||0)-1;i>=0;i--){
    const a=s.history[i];
    if(a.now<since)break;
    if(a.type==='FREE_SELL'&&oldJob(a.orderId))return 'spent';
  }
  return '';
}
export const forestSlot=(s,now=s.now)=>specialtySlot(s,now,'forest',FOREST_ORDER,lacquerJob);
export const swampSlot=(s,now=s.now)=>specialtySlot(s,now,'swamp',SWAMP_ORDER,waxJob);
function rate(t) {
  if(!(t.duty&&t.owned.clerk&&t.adaptive))return t.price;
  const n=total(t);
  const suggested=n*6<=t.demand?'high':n*4<=t.demand?'normal':'low';
  return t.clerkBand==='lower'&&suggested==='high'||t.clerkBand==='upper'&&suggested==='low'?'normal':suggested;
}
const clerkBands={full:'20–32',lower:'20–26',upper:'26–32'};
function terms(t,price=rate(t)){
  const {gross,units,label}=rates[price],fee=t.duty?Math.ceil(gross/10):0;
  return {label,gross,units,fee,net:gross-(t.vials>0?0:tare)-fee};
}
function roll(t,at,r){
  if(at<t.resetAt)return;
  if(t.demand<terms(t).units&&t.nextAt)t.nextAt=Math.max(t.nextAt,t.resetAt+slotMs(t));
  for(const [id,q] of r)if(q.nextAt&&t.demand<regionalQuote(id,q).units)
    q.nextAt=Math.max(q.nextAt,t.resetAt+visitor);
  t.resetAt+=(Math.floor((at-t.resetAt)/shift)+1)*shift;
  t.demand=demand;
}
function sale(t,at){
  const price=rate(t),q=terms(t,price);
  if(!total(t)||t.demand<q.units||!t.nextAt||t.nextAt>at)return false;
  const item=t.stock[products[t.cursor]]?products[t.cursor]:products[1-t.cursor];
  if(t.vials>0)t.vials--;
  t.stock[item]--; t.cursor=item==='potion'?1:0;
  t.demand-=q.units;
  t.sold++; t.net+=q.net; t.commission+=q.fee; t.gross+=q.gross;
  t.last={at,item,price,net:q.net,commission:q.fee};
  t.nextAt=total(t)?at+slotMs(t):0;
  progress(t,'sales',at);
  return true;
}
const sellerDue=t=>!t.duty||!t.nextAt||!total(t)?Infinity:
  t.demand<terms(t).units?Math.max(t.resetAt+slotMs(t),t.nextAt):t.nextAt;

// All tills share one demand pool and one offline cursor. A specialty
// product uses twice the demand of a bottle, regardless of which region.
const regionalMarkets={
  road:{key:'regional',products:['potion','tonic','mintoil'],place:'На тракте'},
  forest:{key:'forestRegion',products:['potion','tonic','rootlacquer'],place:'В лесу'},
  swamp:{key:'swampRegion',products:['potion','tonic','reedwax'],place:'На болотах'},
};
const marketIds=Object.keys(regionalMarkets);
const outlet=(s,id)=>exp(s)?.[regionalMarkets[id].key];
export const regionalProducts=id=>regionalMarkets[id].products;
const regionalItem=(id,r)=>regionalProducts(id).find(k=>r.shelf[k]);
export function regionalQuote(id,r,item=regionalItem(id,r),price=r.price) {
  const q=rates[price],factor=['mintoil','rootlacquer','reedwax'].includes(item)?2:1;
  const gross=q.gross*factor,fee=r.duty?Math.ceil(gross/10):0;
  return {item,price,label:q.label,gross,fee,net:gross-tare-fee,units:q.units*factor};
}
const regionalDue=(t,id,r)=>!r?.duty||!r.nextAt?Infinity:
  t.demand<regionalQuote(id,r).units?Math.max(t.resetAt+visitor,r.nextAt):r.nextAt;
function regionalSale(t,id,r,at) {
  const q=regionalQuote(id,r);
  if(!q.item||!r.nextAt||r.nextAt>at||t.demand<q.units)return false;
  r.shelf[q.item]--;
  r.sold++; r.net+=q.net; r.commission+=q.fee;
  r.last={...q,at};
  r.nextAt=regionalItem(id,r)?at+visitor:0;
  t.demand-=q.units;
  progress(t,'sales',at);
  return true;
}
const cloneOutlet=r=>({...r,shelf:{...r.shelf}});
function patchMarket(s,t,outlets) {
  const delta=outlets.reduce((net,[id,r])=>net+r.net-outlet(s,id).net,t.net-shop(s).net);
  const state=patchTrade({...s,coins:s.coins+delta},t);
  for(const [id,r] of outlets)state.free.expansion[regionalMarkets[id].key]=r;
  return state;
}
const brewTime=t=>(t.owned.alchemist?45000:brew)-(t.owned.mechanic?10000:0);
const growthTime=t=>gardener-(t.owned.mechanic?15000:0);
const distillTime=t=>60000-(t.owned.mechanic?10000:0)-(t.owned.herbarium?12000:0);
const cellarTime=t=>t.owned.insulatedcellar?90000:120000;
function put(t,item,n,at){
  if(!total(t))t.nextAt=at+slotMs(t);
  t.stock[item]+=n;
}
function advanceLine(t,at){
  const l=t.line;
  if(l.phase==='garden'){
    t.bin.herb+=2+l.extra; t.bin.mushroom+=2;
    if(l.brew){
      t.bin.herb-=2; t.bin.mushroom-=2;
      l.phase='brew'; l.at=at+l.brewMs;
      return;
    }
  }else{
    // At most six automatic bottles per assignment go on the shelf.
    // Extra mastery output waits, unspent, for a separate order.
    const room=t.owned.shelf||t.owned.marketStall||!t.stock.tonic?cap(t)-total(t):0;
    const listed=Math.min(2,l.retail,room);
    if(listed)put(t,'potion',listed,at);
    t.bin.potion+=2-listed; l.retail-=listed; t.brewCount++;
  }
  l.remaining--;
  if(!l.remaining)t.line=null;
  else{l.phase='garden';l.at=at+l.growMs;}
}

// Advance only confirmed work orders. The longest possible catch-up is one
// finite shift (<=4 crops and 4 batches) plus the shelf already filled by hand.
// No loop scans elapsed minutes, days, or empty demand windows.
export function tradeAt(s,now){
  const current=shop(s);
  if(!current)return s;
  const outlets=marketIds.map(id=>[id,outlet(s,id)]).filter(([,r])=>r);
  if(now<current.resetAt&&now<(current.line?.at??Infinity)&&now<sellerDue(current)&&
    outlets.every(([id,r])=>now<regionalDue(current,id,r))&&current.week.no===weekOf(current,now))return s;
  const t=clone(current),r=outlets.map(([id,entry])=>[id,cloneOutlet(entry)]);
  for(;;){
    const saleAt=sellerDue(t),workAt=t.line?.at??Infinity,other=r.map(([id,entry])=>regionalDue(t,id,entry));
    const at=Math.min(saleAt,workAt,...other);
    if(at>now)break;
    roll(t,at,r);
    if(at===saleAt){
      if(!sale(t,at))throw new Error('Несогласованный таймер прилавка');
    }else if(other.includes(at)){
      const [id,entry]=r[other.indexOf(at)];
      if(!regionalSale(t,id,entry,at))throw new Error('Несогласованный таймер региональной лавки');
    }else advanceLine(t,at);
  }
  roll(t,now,r);
  const number=weekOf(t,now);
  if(number!==t.week.no)t.week=week(number);
  return patchMarket(s,t,r);
}

// Personal service requires actual foreground ticks. A WeakMap is a view-only
// stopwatch: partial seconds never enter a save, nor turn time away into sales.
// Only a completed customer visit becomes a validated TRADE_SERVE receipt.
const live=new WeakMap();
const regionalLive=new WeakMap();
const regionalPersonal=(s,id)=>exp(s)?.scene===id&&outlet(s,id)?.nextAt&&!outlet(s,id).duty;
export function regionalCustomerMs(id,s,r,t) {
  if(!r.nextAt||!t)return 0;
  if(t.demand<regionalQuote(id,r).units)return t.resetAt-s.now+visitor;
  return Math.max(0,r.nextAt-s.now,r.duty?0:visitor-(regionalLive.get(s)||0));
}
export function serveRegional(id,s,a,ok,fail) {
  const current=outlet(s,id);
  if(!regionalPersonal(s,id)||a.step!==String(current.sold))return fail('Этот покупатель уже ушёл.');
  const t=clone(shop(s)),r=cloneOutlet(current);
  if(!regionalSale(t,id,r,s.now))return fail('Покупатель ещё не пришёл.');
  const {coins,free}=patchMarket(s,t,[[id,r]]);
  return ok('free',regionalMarkets[id].place+' продано: +'+r.last.net+' монет.',{coins,free});
}
const personalShelf=t=>t?.opened&&!t.duty&&total(t)>0;
const personal=t=>personalShelf(t)&&t.demand>=terms(t).units;
export function carryTradeTime(before,next){
  const a=shop(before),b=shop(next);
  if(personalShelf(a)&&personalShelf(b)&&a.sold===b.sold&&a.nextAt===b.nextAt)
    live.set(next,live.get(before)||0);
  const id=exp(next)?.scene;
  if(Object.hasOwn(regionalMarkets,id)&&regionalPersonal(before,id)&&regionalPersonal(next,id)){
    const x=outlet(before,id),y=outlet(next,id);
    if(x.sold===y.sold&&x.nextAt===y.nextAt)regionalLive.set(next,regionalLive.get(before)||0);
  }
}
export function tickTrade(before,next,active){
  const a=shop(before),t=shop(next);
  carryTradeTime(before,next);
  const id=exp(next)?.scene;
  if(active&&a&&t&&Object.hasOwn(regionalMarkets,id)&&regionalPersonal(before,id)&&regionalPersonal(next,id)&&
      a.demand>=regionalQuote(id,outlet(before,id)).units&&t.demand>=regionalQuote(id,outlet(next,id)).units){
    const elapsed=(regionalLive.get(next)||0)+(next.now-before.now);
    regionalLive.set(next,elapsed);
    const r=outlet(next,id);
    if(elapsed>=visitor&&next.now>=r.nextAt)
      return {type:'REGION_SERVE',now:next.now,step:String(r.sold),rules:'walk1',...(id==='road'?{}:{target:id})};
  }
  if(!active||!personal(a)||!personal(t))return null;
  const elapsed=(live.get(next)||0)+(next.now-before.now);
  live.set(next,elapsed);
  if(elapsed<slotMs(t)||next.now<t.nextAt)return null;
  return {type:'TRADE_SERVE',now:next.now,step:String(t.sold),rules:'walk1'};
}
export function tradeAfterAction(before,result,a){
  if(!result?.ok)return result;
  const s=result.state,current=shop(s);
  if(!current?.opened)return result;
  const t={...current};
  if(a.type==='EXP_EQUIP'){
    t.slots={...t.slots,research:exp(s).lens.equipped?'lunar-lens':null};
  }else if(a.type==='COLLECT'){
    if(before.brewing?.product==='potion')t.manual++;
    if(rareIngredient[before.brewing?.recipe?.kind])t.rareCount++;
  }else if(a.type==='HARVEST'||a.type==='ECON_HARVEST'){
    const item=a.type==='HARVEST'?'herb':a.target==='bed'?before.crop?.item||'herb':
      exp(before).economy.plots[a.target]?.crop?.item;
    if(item!=='herb')return result;
    t.herb=true;t.week={...t.week};progress(t,'crops',s.now);
  }else return result;
  return {...result,state:patchTrade(s,t)};
}
const rareIngredient={R:'pollen',O:'treesap',M:'mistflower',L:'astraldust',T:'frost',F:'rare'};
export function sieveRecipe(s,kind,needs){
  const t=shop(s),item=rareIngredient[kind];
  if(!item||t?.slots.craft!=='sieve'||!t.owned.sieve)return;
  const every=t.tiers.sieve===2?2:3;
  if(t.rareCount%every===every-1&&needs[item]&&homeInventory(s)[item])needs[item]--;
}
export function herbPerks(s){
  const t=shop(s);
  return Number(!!t?.owned.pollinators)+(t?.slots.craft==='sprout'?(t.tiers.sprout||1):0);
}


// Premium replacements grant the ordinary flag, not a second production
// slot. When upgrading an existing version return its exact market value.
const catalog=[
  ['log','Грибное бревно',4,90,'estate','mushroom','Посей 1 лесной гриб. Через 90 с вырастут 3.'],
  ['gemlog','Зачарованное бревно',4,150,'estate','mushroom','Запас сырья +2. Садовнику доступен четвёртый цикл.','log'],
  ['shelf','Вторая полка',4,140,'shop','bundle','Покажи настой и тоник вместе. Ещё 4 места для флаконов.'],
  ['showcaseplus','Зачарованная витрина',4,450,'shop','alchemy','Ещё 4 места. Покупатель раз в 36 с вместо 45, спрос тот же.',true],
  ['portfolio','Купеческий портфель',4,200,'shop','bundle','Сохрани малый заказ, даже если его сменит новый.',true],
  ['seller','Продавец Павел',5,150,'staff','bank','Торгует в твоё отсутствие. Комиссия 10% за проданный флакон.'],
  ['clerk','Старшая приказчица Инесса',5,320,'staff','bank','Как Павел, плюс цена по остатку. Сама меняет её, если разрешишь.','seller'],
  ['desk','Стол контрактов',5,175,'shop','bundle','Два заказа в резерве одновременно вместо одного.'],
  ['gardener','Садовница Фрося',6,190,'staff','moon_herb','Выращивает траву и грибы на одну смену после ручного урожая.'],
  ['pollinators','Домик опылителей',6,500,'estate','moon_herb','Ещё 1 трава за урожай. +4 места для каждого вида сырья.',true],
  ['still','Перегонный куб',7,185,'estate','alchemy','Из туманной мяты и травы сделай эссенцию росы.'],
  ['gemstill','Серебряный куб',7,300,'estate','alchemy','После первой ручной перегонки можно поставить две партии в очередь.','still'],
  ['mechanic','Мастер Прохор',7,260,'staff','ember','Для новых смен: рост на 15 с, варка на 10 с быстрее. Ускоряет перегонку.'],
  ['apprentice','Ученик Матвей',8,230,'staff','alchemy','Варит освоенный настой из травы и грибов. Пара за 60 с.'],
  ['alchemist','Старший алхимик Тихон',8,420,'staff','alchemy','Пара за 45 с. На зачарованном бревне варит до 8 настоев за смену.','apprentice'],
  ['collector','Сборщик Влас',8,210,'staff','gather','За 2 минуты приносит с освоенной поляны 2 травы и 2 гриба.'],
  ['annex','Участок за садом',8,240,'estate','map','Пристройка с амбаром: по 4 дополнительных места под сырьё и готовые настои.'],
  ['cellar','Погреб выдержки',9,220,'estate','drop','Выдержи эссенцию росы 2 минуты для продажи знатокам.'],
  ['stall','Место на ярмарке',10,210,'shop','bank','Второй городской заказ на четыре настоя: 96 монет.'],
  ['waylamp','Путевой фонарь',5,120,'artifacts','ember','Освещает вторую точку маршрута в путешествиях.'],
  ['moonlamp','Лунный фонарь',5,250,'artifacts','astral_lens','Светит шире путевого фонаря.',true],
  ['sieve','Серебряное сито',7,145,'artifacts','dust','Сохраняет редкий компонент каждой третьей ручной варки.'],
  ['goldsieve','Золотое сито',7,250,'artifacts','dust','После освоения куба дополнительно даёт эссенцию росы.',true],
  ['bowl','Чаша концентрации',8,500,'artifacts','alchemy','Соедини два готовых настоя в особый концентрат.',true],
  ['herbarium','Шкаф сухих трав',7,135,'estate','alchemy','Каждая новая перегонка на 12 с короче. Очередь прежняя.'],
  ['insulatedcellar','Тёплый погреб',9,125,'estate','drop','Новая выдержка: 120 → 90 с. Открытые банки не меняются.'],
  ['sortingtray','Зачарованные ящики',8,190,'estate','bundle','Ещё 4 места для настоев в ящике. Размер смены и спрос не меняются.',true],
];
const offerMaterials=Object.freeze({
  herbarium:Object.freeze({ mintoil:1 }),
  insulatedcellar:Object.freeze({ reedwax:1 }),
  sortingtray:Object.freeze({ rootlacquer:1 }),
});
const gates={4:'Нужен свой прилавок.',5:'Снова открыт торговый тракт.',6:'После восстановления оранжереи.',
  7:'После расследования на станции.',8:'После знакомства с тайной городского отвара.',
  9:'Когда Ульяна вспомнит семью.',10:'Когда торговый совет откроет городские контракты.'};
const artifactIds=['waylamp','moonlamp','sieve','goldsieve','bowl','sprout','lunar-lens'];
const artifactSlot=id=>['waylamp','moonlamp','lunar-lens'].includes(id)?'research':'craft';
const titles=Object.fromEntries([...catalog.map(([id,title])=>[id,title]),['sprout','Печать ростка'],['lunar-lens','Лунная линза']]);
const manualLock='Сначала свари пару целебных настоев и забери их из котла.';
function practice(s,t,id){
  if(['apprentice','alchemist','bowl'].includes(id)&&!t.manual)return manualLock;
  if(id==='goldsieve'&&!t.distilled)return 'Проведи одну перегонку вручную.';
  if(['bowl','cellar'].includes(id)&&!t.owned.still)return 'Сначала установи перегонный куб.';
  if(id==='herbarium'&&!t.owned.still)return 'Сначала установи перегонный куб.';
  if(id==='insulatedcellar'&&!t.owned.cellar)return 'Сначала устрой погреб выдержки.';
  if(id==='collector'&&!(s.nodes.herb1&&s.nodes.mushroom1))return 'Собери траву и гриб на поляне у дома.';
  if(id==='gardener'){
    if(!s.bed||!t.herb)return 'Выращивай лунную траву и забери урожай с грядки.';
    if(!t.logCount)return 'Вырастить и собрать грибы на бревне нужно сначала вручную.';
  }
  return '';
}
function offerRows(s,t,day,home,stock=homeInventory(s)){
  return catalog.map(([id,title,level,price,group,icon,effect,premium])=>{
    const owned=!!t?.owned[id], baseId=typeof premium==='string'?premium:null;
    const credit=!owned&&baseId&&t?.owned[baseId]?catalog.find(row=>row[0]===baseId)[3]:0;
    const currency=premium?'sapphire':'coin', money=premium?s.sapphires:s.coins;
    const materials=offerMaterials[id]||{};
    const needed=Object.entries(materials).find(([k,n])=>(stock[k]||0)<n);
    const supply=Object.entries(materials).map(([k,n])=>productTitles[k]+' × '+n).join(', ');
    const reason=owned?'Уже есть.':day<4?'Сначала спаси лунную сову.':!t?.opened?gates[4]:
      day<level?gates[level]:practice(s,t,id)||home||(money<price?
        'Не хватает '+(premium?'сапфиров: ':'монет: ')+(price-money)+'.':'')||
        (needed?'Не хватает: '+productTitles[needed[0]]+' × '+(needed[1]-(stock[needed[0]]||0))+'.':'');
    const action={type:'TRADE_BUY',id};
    const timing=id==='herbarium'?' Новая партия: '+(t?.owned?.mechanic?'50 → 38':'60 → 48')+' с.':'';
    return {id,title,price,group,day:level,currency,icon,effect:effect+timing,baseId,credit,owned,materials,
      text:effect+timing+(!owned&&supply?' Материал: '+supply+'.':'')+(credit?' Возврат: '+credit+' монет.':''),reason,available:!reason,action,
      buttons:[{label:owned?'Уже есть':group==='staff'?'Нанять':'Купить',disabled:!!reason,hint:reason,action}]};
  });
}
const contracts=[
  ['small','Лекарю в дорогу','potion',2,20,4],
  ['voice','Для певчих','tonic',1,40,4],
  ['road','Постоялый двор','potion',4,22,5],
  ['mist','Мастерская Прохора','dewdrop',1,45,7],
  ['special','Первая помощь Ульяне','restorative',1,70,8],
  ['focus','Заказ портного','concentrate',1,55,8],
  ['mature','Эликсир знатока','reservewine',1,68,9],
  ['town','Торговый городок','potion',6,23,10],
  ['fair','Собственное место на ярмарке','potion',4,24,10],
  ...recipeContracts.map(spec=>[spec.id,spec.title,spec.item,spec.count,spec.unitPrice,spec.stage,spec]),
];
const merits=[['sales','Продай 4 флакона в розницу',4],['orders','Выполни контракт лавки',1],['crops','Собери 3 урожая травы или грибов',3]];
const away='Вернись в усадьбу.';
const button=(label,action,hint='',selected=false)=>({label,action,disabled:!!hint,hint,selected});
const row=(id,title,text,buttons=[],icon='bundle')=>({id,title,text,buttons,icon});
const section=(id,title,text,rows)=>({id,title,text,rows});
const command=(suffix,props={})=>({type:'TRADE_'+suffix,...props});
const nextCustomer=(s,t)=>!total(t)?0:t.demand<terms(t).units?t.resetAt-s.now+slotMs(t):
  Math.max(0,t.nextAt-s.now,t.duty?0:slotMs(t)-(live.get(s)||0));
function counterRows(s,t,home,stock){
  const q=terms(t),listed=total(t),rows=[];
  for(const item of products){
    if(item!=='potion'&&!t.owned.shelf&&!t.owned.marketStall)continue;
    const n=stock[item]||0, room=cap(t)-listed;
    const lock=home||(!n?'Свари в котле.':!room?'На полках нет места.':'');
    const buttons=[button('Выставить 1',command('STOCK',{item,choice:'one'}),lock)];
    if(n>1&&room>1)buttons.push(button('Выставить '+Math.min(n,room),command('STOCK',{item,choice:'all'}),lock));
    if(t.stock[item])buttons.push(button('Снять всё',command('UNSTOCK',{item}),home));
    rows.push(row(item,productTitles[item]+' · '+t.stock[item]+' на полке',
      'В сумке и сундуке: '+n+'. '+(!n&&item==='potion'?'В котёл: 2 лунные травы и 2 лесных гриба.':'На полках занято '+listed+'/'+cap(t)+'.'),
      buttons,item==='tonic'?'potion_warm':'potion_stable'));
  }
  const prices=Object.keys(rates).map(choice=>{
    const u=terms(t,choice),selected=choice===t.price&&!t.adaptive;
    return button(u.label+' '+u.gross+' · +'+u.net,command('PRICE',{choice}),selected?'Выбрано.':home,selected);
  });
  rows.push(row('price','За флакон · '+q.gross+' → '+q.net,
    (t.vials>0?'Тара 0 · своих флаконов: '+t.vials+' (потом 2 монеты)':'Тара 2')+(t.duty?', комиссия '+q.fee:'')+'. Спрос за флакон: 3 / 4 / 6.',prices,'bank'));
  if(t.sign) {
    const signs={sun:'Солнце',moon:'Луна',leaf:'Лист'};
    const buttons=Object.entries(signs).map(([choice,label])=>button(label,command('SIGN',{choice}),
      choice===t.sign?'На вывеске.':home,choice===t.sign));
    rows.push(row('sign','Артель · '+signs[t.sign],'Вывеска на лавке и телеге. Смена бесплатна.',buttons,'bundle'));
  }
  if(t.owned.seller){
    const who=t.owned.clerk?'Инесса':'Павел';
    const buttons=[button(t.duty?'Торговать лично':'Позвать продавца',command('DUTY',{choice:t.duty?'off':'on'}),home)];
    if(t.owned.clerk&&t.duty)buttons.push(button(t.adaptive?'Отключить правило':'Цена по остатку',
      command('RULE',{choice:t.adaptive?'off':'on'}),home,t.adaptive));
    rows.push(row('duty',t.duty?who+' за прилавком':'Личная торговля',
      (t.duty?'10% с продажи. Прилавок работает без тебя.':'Только при открытой игре, без комиссии.')+
      (t.adaptive?' Мало товара: дороже. Много: дешевле.':''),buttons,'bank'));
    if(t.duty&&t.owned.clerk&&t.adaptive) {
      const band=t.clerkBand||'full';
      rows.push(row('clerk-band','Пределы цены · '+clerkBands[band]+' мон.',
        'Инесса учитывает запас и оставшийся спрос. Сейчас за флакон: '+q.gross+' мон.',
        Object.entries(clerkBands).map(([choice,label])=>button(label,command('RULE',{choice}),
          choice===band?'Выбрано.':home,choice===band)),'bank'));
    }
  }
  return rows;
}


function contractRows(s,t,day,home,stock){
  const rows=[];
  const quota=Math.floor((s.now-t.openedAt)/shift);
  const daily=quota%2?'voice':'small';
  for(const [id,title,item,n,price,level,spec] of contracts){
    const pinned=t.pin===id,active=t.contracts[id],short=['small','voice'].includes(id);
    if(!active&&short&&id!==daily&&!pinned)continue;
    if(!active&&((id==='fair'&&!t.owned.stall)||(id==='mist'&&!t.owned.still)||
      (id==='mature'&&!t.owned.cellar)||(id==='focus'&&!t.owned.bowl)))continue;
    const kind=spec&&artisanKindFor(item);
    const story=spec?{ client:spec.client, story:day>=level?spec.text:'', recipeKind:kind }:{};
    const label=(spec?spec.client+' · ':'')+productTitles[item]+' × '+n+' · +'+(n*price)+' монет';
    const icon=artisanItems[item]?.icon||'bundle';
    if(active?.regional){
      rows.push(row(id,active.title+' · тракт','Заказ принят на тракте. Сдай или отмени его у постоялого двора.',[],icon));
      continue;
    }
    if(active){
      rows.push({...row(id,title+' · собрано',label+'. Партия отложена отдельно.',
        [button('Отправить · +'+n*price,command('DELIVER',{id}),home),button('Вернуть в сумку',command('CANCEL',{id}),home)],icon),...story});
      continue;
    }
    const have=(stock[item]||0)+(item==='potion'?t.bin.potion:0);
    const already=t.delivered[id]===quota||id==='special'&&t.delivered[id]!==undefined;
    const lock=(kind&&artisanLock(s,kind))||(day<level?gates[level]:already?id==='special'?'Разовый заказ выполнен.':'Следующий через '+time(t.resetAt-s.now)+'.':
      Object.keys(t.contracts).length>=(t.owned.desk?2:1)?'Сначала отправь отложенную партию.':
      have<n?'Не хватает: '+(n-have)+'.':'');
    const buttons=[button('Отложить × '+n,command('CONTRACT',{id}),home||lock)];
    if(t.owned.portfolio&&short&&!already)buttons.push(button(pinned?'Отпустить':'Сохранить',command('PIN',{id}),home,pinned));
    rows.push({...row(id,title+(pinned?' · в портфеле':''),label+'. В наличии '+have+'.'+(lock?' '+lock:''),buttons,icon),...story});
  }
  return rows;
}
function logRows(s,t,home,stock){
  if(!t.owned.log)return [row('log','Бревно для грибницы','Доступно в улучшениях лавки за 90 монет. Первый урожай собирают вручную.')];
  const planted=!!t.logAt,ready=planted&&t.logAt<=s.now;
  const lock=home||(t.line?.growMs?'Грибницу заняла садовница.':planted?!ready?'Растёт.':'':!stock.mushroom?'Нужен 1 лесной гриб.':'');
  return [row('log','Грибное бревно · '+(planted?time(t.logAt-s.now):'свободно'),
    '1 лесной гриб → 3 гриба за 90 с. Собрано урожаев: '+t.logCount+'.',
    [button(planted?'Собрать 3 гриба':'Засеять бревно',command('LOG',{choice:planted?'harvest':'plant'}),lock)],'mushroom')];
}
function lineRows(s,t,home,stock){
  const rows=[],o=t.owned,bin=t.bin;
  const grow=o.gemlog?4:3,cook=o.gemlog&&o.alchemist?4:3;
  const needSeeds=!stock.herb||!stock.mushroom?'Нужны 1 трава и 1 гриб для посева.':'';
  const needRoom='Освободи ящики: забери запас или отложи настои для контракта.';
  const extra=Number(!!o.pollinators);
  const gate=home||(t.line?'Смена ещё идёт.':!o.gardener?'Нужна садовница Фрося.':
    s.crop||t.logAt?'Собери урожай с первой грядки и бревна.':needSeeds);
  const rawGate=gate||(bin.herb+(2+extra)*grow>rawLimit(t)||bin.mushroom+2*grow>rawLimit(t)?needRoom:'');
  const batchGate=home||(t.line?'Смена ещё идёт.':!o.apprentice?'Найми ученика.':!t.manual?manualLock:
    bin.potion+2>outputLimit(t)?needRoom:bin.herb+(stock.herb||0)<2||bin.mushroom+(stock.mushroom||0)<2?
      'Нужны 2 травы и 2 гриба.':'');
  const fullGate=gate||(!o.apprentice?'Найми ученика.':!t.manual?manualLock:
    !o.seller?'Найми продавца.':!t.duty?'Поручи прилавок продавцу.':
    bin.potion+2*cook>outputLimit(t)||bin.herb+extra*cook+2>rawLimit(t)||bin.mushroom+2>rawLimit(t)?needRoom:'');
  const status=t.line?(t.line.phase==='brew'?'Варка':'Рост')+' · '+time(t.line.at-s.now)+' · осталось партий: '+t.line.remaining:'Мастерская свободна';
  rows.push(row('line',status,'Одна смена занимает грядку и бревно. Посев: 1 трава + 1 гриб. '+
    (t.line?'Всё принято, можно уйти.':fullGate||'До 6 настоев на полку, остаток в ящик для опта.'),
    [button('Вся линия · '+2*cook+' настоев',command('LINE'),fullGate),
     button('Только посев · '+grow+' сбора',command('GROW'),rawGate),
     button('Сварить 2 из запаса',command('BATCH'),batchGate)],'alchemy'));
  const contents=bin.herb+bin.mushroom+bin.potion;
  rows.push(row('bin','Ящики мастерской','Трава '+bin.herb+'/'+rawLimit(t)+' · Грибы '+bin.mushroom+'/'+rawLimit(t)+
    ' · Настои '+bin.potion+'/'+outputLimit(t)+'.',[button('Забрать в сумку',command('TAKE'),home||(!contents?'Ящики пусты.':''))]));
  if(o.collector)rows.push(row('collector','Влас · '+(t.routeAt?time(t.routeAt-s.now):'у дома'),
    'По знакомой тропе за 2 травами и 2 грибами.',
    [button(t.routeAt?'Взять припасы':'Послать на поляну',command('ROUTE',{choice:t.routeAt?'take':'send'}),
      home||(t.routeAt>s.now?'Ещё в пути.':''))],'gather'));
  return rows;
}
function workshopRows(s,t,home,stock){
  const rows=[],o=t.owned,q=t.distill,capacity=o.gemstill&&t.distilled?2:1;
  if(o.still){
    const why=home||(q.length>=capacity?'Куб занят.':!stock.mistmint||!stock.herb?'Нужны туманная мята с тракта и лунная трава.':'');
    const buttons=[button('Перегнать',command('DISTILL',{choice:'start'}),why)];
    if(q.length)buttons.push(button('Снять эссенцию',command('DISTILL',{choice:'take'}),home||(q[0].at>s.now?'Ещё не готово.':'')));
    rows.push(row('still','Перегонный куб · '+q.length+'/'+capacity,
      'Мята с тракта + лунная трава → эссенция росы. Прохор берёт по 45 монет. Нужна и для звёздного кордиала. '+
      (q.length?'Первая: '+time(q[0].at-s.now)+'.':'Новая партия: '+distillTime(t)/1000+' с.'),
      buttons,'alchemy'));
  }else rows.push(row('still','Эссенция росы','Мята с тракта + лунная трава. Нужен перегонный куб по чертежу станции. Прохор берёт по 45 монет.',
    [button('Посмотреть куб',command('BUY',{id:'still'}))],'alchemy'));
  if(o.cellar)rows.push(row('cellar','Погреб выдержки','Эссенция росы → выдержанный эликсир · контракт 68 монет. '+
    (t.cellarAt?'Готовность: '+time(t.cellarAt-s.now)+'.':'Новая партия: '+cellarTime(t)/1000+' с.'),
    [button(t.cellarAt?'Забрать эликсир':'Начать выдержку',command('CELLAR',{choice:t.cellarAt?'take':'start'}),
      home||(t.cellarAt?t.cellarAt>s.now?'Выдержка не закончена.':'':!stock.dewdrop?'Нужна эссенция росы.':''))],'drop'));
  else rows.push(row('cellar','Выдержанный эликсир','Эссенция росы → эликсир · контракт 68 монет. Нужен погреб после возвращения памяти Ульяне.',
    [button('Посмотреть погреб',command('BUY',{id:'cellar'}))],'drop'));
  if(o.bowl)rows.push(row('bowl','Чаша концентрации','Два готовых настоя → концентрат · контракт для портного, 55 монет.',
    [button('Соединить',command('BLEND'),home||(t.slots.craft!=='bowl'?'Надень чашу.':(stock.potion||0)<2?'Нужны два настоя.':''))],'alchemy'));
  else rows.push(row('bowl','Концентрат','Два готовых настоя → концентрат · контракт для портного, 55 монет. Нужна чаша концентрации.',
    [button('Посмотреть чашу',command('BUY',{id:'bowl'}))],'alchemy'));
  return rows;
}
function artifactRows(s,t,home,stock){
  const rows=[];
  if(!t.owned.sprout&&sceneDay(s)>=7)rows.push(row('sprout','Печать ростка · чертёж станции',
    'Собери из живого корня и смолы. Ремесло: +1 лунная трава на ручном сборе.',
    [button('Создать печать',command('CRAFT',{id:'sprout'}),home||(!stock.forestroot||!stock.resin?'Нужны корень и смола.':''))],'moon_herb'));
  for(const id of artifactIds){
    const lens=id==='lunar-lens';
    if(!(lens?exp(s).lens?.owned:t.owned[id]))continue;
    const slot=artifactSlot(id),equipped=t.slots[slot]===id;
    const [,,,,,icon,effect]=catalog.find(([key])=>key===id)||[];
    const buttons=[button(equipped?'Снять':'Надеть',command('EQUIP',{id,choice:equipped?'remove':'equip'}),'',equipped)];
    const perk={waylamp:'Шире поле света.',moonlamp:'Шире поле света.',sieve:'Сохраняет каждую вторую порцию вместо третьей.',
      goldsieve:'На каждую вторую перегонку ещё одна эссенция.',sprout:'С ручного сбора ещё одна трава.',
      bowl:'Из каждой третьей пары получится 2 концентрата.'}[id];
    if(!lens&&t.tiers[id]!==2)buttons.push(button('Усилить · 40',command('POLISH',{id}),home||
      (s.coins<40||!stock.resin||!stock.dust?'Нужны смола, пыль и 40 монет.':'')));
    const description=effect||(lens?'Открывает следы в лесу. Зачарование доступно в улучшениях.':'+1 трава при ручном сборе.');
    rows.push(row(id,titles[id]+(equipped?' · надето':'')+(t.tiers[id]===2?' II':''),
      description+(perk?(t.tiers[id]===2?' ':' Усиление: ')+perk:''),buttons,icon||(lens?'astral_lens':'moon_herb')));
  }
  return rows;
}
function tradeBoard(s){
  const t=shop(s),day=sceneDay(s),unlocked=day>=4,opened=!!t?.opened;
  const home=exp(s)?.scene?away:'',stock=homeInventory(s);
  const offers=offerRows(s,t,day,home,stock);
  const base={day,opened,unlocked,atHome:!home,title:'Ведьмина лавка',owned:t?.owned||{},offers,
    demand:t?.demand??demand,stock:t?.stock||{potion:0,tonic:0},price:t?rate(t):'normal',sold:t?.sold||0,
    net:t?.net||0,nextMs:t?nextCustomer(s,t):0,shiftMs:t?t.resetAt-s.now:shift};
  if(!opened){
    const lock=!unlocked?'Спаси лунную сову на болотах.':home;
    const summary=lock||'Савва готов превратить ставню в прилавок.';
    return {...base,summary,sections:[section('counter','Первая полка',summary,[
      row('open','Ставня у дома','Савва: «Доски с меня. Вот две травы и два гриба на первую варку».',
        [button('Открыть лавку бесплатно',command('OPEN'),lock)],'bank')])]};
  }
  const status=!total(t)?'Полка пуста. Добавь настой из котла.':
    t.demand<terms(t).units?'Спроса по этой цене нет.':'Товар выставлен.';
  const summary=total(t)+' на полке · '+t.sold+' продано · +'+t.net+' монет';
  return {...base,summary,sections:[
    section('counter','Прилавок',status+' '+(t.duty?'Продавец работает и без тебя.':'Личные продажи идут, пока игра открыта.'),
      counterRows(s,t,home,stock)),
    section('contracts','Контракты','Отложенные флаконы не попадут на полку. Получено: '+t.contractsNet+' монет.',contractRows(s,t,day,home,stock)),
    section('log','Грибница','Урожай для котла и будущей линии.',logRows(s,t,home,stock)),
    section('line','Смена','Работникам можно поручать только знакомый настой.',lineRows(s,t,home,stock)),
    section('still','Мастерская','Освоить новую смесь можно только вручную.',workshopRows(s,t,home,stock)),
    section('artifacts','Артефакты','Путь: '+(titles[t.slots.research]||'свободно')+' · Ремесло: '+(titles[t.slots.craft]||'свободно')+'. Смена бесплатна.',
      artifactRows(s,t,home,stock)),
    section('week','Неделя мастера','По 10 сапфиров за дело. Осталось дней: '+(7-(localDay(s.now)-t.firstDay)%7)+'.',
      merits.map(([id,title,goal])=>{
        const done=t.week.claimed.includes(id),n=Math.min(goal,t.week[id]);
        return row(id,title,n+'/'+goal,[button(done?'Получено':'+10 сапфиров',command('MERIT',{id}),
          done?'Уже получено.':n<goal?'Заверши дело.':'')],'dust');
      })),
  ]};
}
export function tradeView(s){return tradeBoard(s);}


// A command must exist on this state's actual action list. No client-supplied
// price, quantity, duration, recipe cost or displayed balance is a receipt.
function currentButton(s,a){
  const v=tradeBoard(s);
  if(a.type==='TRADE_BUY')return v.offers.find(o=>o.id===a.id)?.buttons[0];
  const matches=b=>['type','id','choice','item'].every(key=>b.action[key]===a[key]);
  for(const group of v.sections){
    for(const entry of group.rows){
      const b=entry.buttons.find(matches);
      if(b)return b;
    }
  }
  return null;
}
export function applyTrade(s,a,ok,fail){
  const current=shop(s),{type,id,item,choice}=a,now=s.now;
  if(!exp(s)?.swamp?.owl)return fail('Сначала спаси лунную сову.');
  if(type==='TRADE_SERVE'){
    if(!personal(current)||a.step!==String(current.sold))return fail('Этот покупатель уже ушёл.');
    const t=clone(current);
    if(!sale(t,now))return fail('Покупатель ещё не пришёл.');
    return ok('free','Продано: +'+t.last.net+' монет.',{free:patchTrade(s,t).free,coins:s.coins+t.last.net});
  }
  const action=currentButton(s,a);
  if(!action||action.disabled)return fail(action?.hint||'Действие уже недоступно.');
  const t=current?clone(current):createShop(s);
  let inventory={...s.inventory},free=s.free,coins=s.coins,sapphires=s.sapphires;
  function spend(needs){
    const from=consumeHome(s,needs);
    if(!from)return false;
    inventory=from.inventory;free=from.free;
    return true;
  }
  function give(k,n){if(n)inventory[k]=(inventory[k]||0)+n;}
  function finish(msg){
    // If inventory levels make adaptive pricing affordable again, never
    // charge a customer for a time earlier than the current action.
    if(t.duty&&t.nextAt&&t.nextAt<now)t.nextAt=now;
    return ok('free',msg,{inventory,coins,sapphires,free:{...free,expansion:{...free.expansion,trade:t}}});
  }
  switch(type){
    case 'TRADE_OPEN':{
      if(!t.opened){
        const fresh=createShop(s);
        t.opened=true; t.manual=fresh.manual; t.herb=fresh.herb; t.slots=fresh.slots;
      }
      give('herb',2);give('mushroom',2);
      return finish('Савва открыл лавку. +2 травы и +2 гриба.'+
        (exp(s).late?.road?.done?'':' Первая гостья ушла, а тень осталась. Сова увидела на ней Печать Гильдии. След ведёт к тракту.'));
    }
    case 'TRADE_BUY':{
      const u=offerRows(s,t,sceneDay(s),'').find(item=>item.id===id);
      if(Object.keys(u.materials).length&&!spend(u.materials))return fail('Не хватает материалов.');
      if(u.currency==='sapphire'){sapphires-=u.price;coins+=u.credit;}
      else coins-=u.price;
      t.owned[id]=true;
      if(u.baseId)t.owned[u.baseId]=true;
      if((id==='seller'||id==='clerk')&&!current.owned.seller){
        t.duty=true;
        if(total(t))t.nextAt=now+slotMs(t);
      }
      return finish(u.title+' · −'+u.price+(u.currency==='sapphire'?' сапфиров':' монет')+(u.credit?' · возврат '+u.credit+' монет.':'.'));
    }
    case 'TRADE_SIGN':
      t.sign=choice;
      return finish('У лавки и телеги новая вывеска.');
    case 'TRADE_STOCK':{
      const n=choice==='one'?1:Math.min(cap(t)-total(t),homeInventory(s)[item]);
      if(!n||!spend({[item]:n}))return fail('Не хватает готовых флаконов.');
      put(t,item,n,now);
      return finish('На прилавок: '+n+' шт.');
    }
    case 'TRADE_UNSTOCK':{
      give(item,t.stock[item]);t.stock[item]=0;
      if(!total(t))t.nextAt=0;
      return finish('Товар снят с прилавка.');
    }
    case 'TRADE_PRICE':
      t.price=choice;t.adaptive=false;
      return finish('Новая цена '+rates[choice].gross+'. Спрос не изменился.');
    case 'TRADE_DUTY':
      t.duty=choice==='on'; t.adaptive=false;
      if(total(t))t.nextAt=now+slotMs(t);
      return finish(t.duty?'Продавец приступил к работе.':'Лично, без комиссии и без продаж в отсутствие.');
    case 'TRADE_RULE':
      if(Object.hasOwn(clerkBands,choice)) {
        t.clerkBand=choice;
        return finish('Инесса выставляет от '+clerkBands[choice].replace('–',' до ')+' монет за флакон.');
      }
      t.adaptive=choice==='on';
      return finish(t.adaptive?'Инесса подбирает цену по остатку.':'Выбрана постоянная цена.');
    case 'TRADE_PIN':
      t.pin=t.pin===id?null:id;
      return finish(t.pin?'Предложение сохранено.':'Портфель свободен.');
    case 'TRADE_CONTRACT':{
      const [,,key,n,price]=contracts.find(([k])=>k===id);
      const fromBin=key==='potion'?Math.min(n,t.bin.potion):0;
      if(n>fromBin&&!spend({[key]:n-fromBin}))return fail('Эта партия неполная.');
      t.bin.potion-=fromBin;
      t.contracts[id]={item:key,n,net:n*price};
      if(t.pin===id)t.pin=null;
      return finish('Партия отложена. Отправь её, чтобы получить '+n*price+' монет.');
    }
    case 'TRADE_CANCEL':{
      const q=t.contracts[id]; give(q.item,q.n);delete t.contracts[id];
      return finish('Заказ снят. Запасы возвращены.');
    }
    case 'TRADE_DELIVER':{
      const q=t.contracts[id];coins+=q.net;t.contractsNet+=q.net;
      t.delivered[id]=Math.floor((now-t.openedAt)/shift);delete t.contracts[id];
      progress(t,'orders',now);
      const story=recipeContracts.find(c=>c.id===id)?.thanks;
      return finish('Заказ отправлен. +'+q.net+' монет.'+(story?' '+story:''));
    }
    case 'TRADE_LOG':
      if(choice==='plant'){
        if(!spend({mushroom:1}))return fail('Нужен лесной гриб.');
        t.logAt=now+gardener;
        return finish('Грибница прижилась. Сбор через 90 с.');
      }
      t.logAt=0;t.logCount++;give('mushroom',3);progress(t,'crops',now);
      return finish('Грибница: +3 гриба.');
    case 'TRADE_GROW':
    case 'TRADE_LINE':{
      if(!spend({herb:1,mushroom:1}))return fail('Нужны семена и грибница.');
      const cook=type==='TRADE_LINE';
      const n=t.owned.gemlog&&(!cook||t.owned.alchemist)?4:3;
      t.line={phase:'garden',growMs:growthTime(t),brewMs:brewTime(t),brew:cook,
        remaining:n,extra:Number(!!t.owned.pollinators),retail:cook?6:0,at:now+growthTime(t)};
      return finish('Фрося приняла семена на одну смену. Первая грядка и бревно заняты.');
    }
    case 'TRADE_BATCH':{
      const needs={};
      for(const k of ['herb','mushroom']){
        const n=Math.min(2,t.bin[k]);
        t.bin[k]-=n;
        if(n<2)needs[k]=2-n;
      }
      if(!spend(needs))return fail('Нужны 2 травы и 2 гриба.');
      t.line={phase:'brew',brew:true,remaining:1,retail:0,at:now+brewTime(t)};
      return finish('Одна пара настоев отправится в ящик.');
    }
    case 'TRADE_TAKE':
      for(const [k,n] of Object.entries(t.bin)){give(k,n);t.bin[k]=0;}
      return finish('Ящики опустели, запасы у тебя.');
    case 'TRADE_ROUTE':
      if(choice==='send'){t.routeAt=now+120000;return finish('Влас вышел на поляну.');}
      give('herb',2);give('mushroom',2);t.routeAt=0;
      return finish('Влас принёс 2 травы и 2 гриба.');
    case 'TRADE_DISTILL':
      if(choice==='start'){
        if(!spend({mistmint:1,herb:1}))return fail('Нужны туманная мята и трава.');
        const start=Math.max(now,t.distill.at(-1)?.at||0);
        const extra=t.distilled&&t.slots.craft==='goldsieve'?
          1+Number(t.tiers.goldsieve===2&&(t.distilled+t.distill.length)%2===1):0;
        t.distill.push({at:start+distillTime(t),n:1+extra});
        return finish('Куб нагревается.');
      }else{
        const batch=t.distill.shift();t.distilled++;give('dewdrop',batch.n);
        return finish('Эссенция росы: +'+batch.n+'.');
      }
    case 'TRADE_CELLAR':
      if(choice==='start'){
        if(!spend({dewdrop:1}))return fail('Нужна эссенция росы.');
        t.cellarAt=now+cellarTime(t);
        return finish('Эликсир отправлен в погреб.');
      }
      t.cellarAt=0;give('reservewine',1);
      return finish('Выдержанный эликсир готов.');
    case 'TRADE_BLEND':{
      if(!spend({potion:2}))return fail('Нужны два настоя.');
      t.blends=(t.blends||0)+1;
      const n=1+Number(t.tiers.bowl===2&&t.blends%3===0);
      give('concentrate',n);
      return finish('Концентрат: +'+n+'.');
    }
    case 'TRADE_CRAFT':
      if(!spend({forestroot:1,resin:1}))return fail('Нужны живой корень и смола.');
      t.owned.sprout=true;return finish('Печать ростка готова.');
    case 'TRADE_EQUIP':{
      const slot=artifactSlot(id);
      t.slots[slot]=choice==='remove'?null:id;
      if(slot==='research')free={...free,expansion:{...free.expansion,
        lens:{...exp(s).lens,equipped:t.slots.research==='lunar-lens'}}};
      return finish(choice==='remove'?'Предмет убран.':titles[id]+' теперь с тобой.');
    }
    case 'TRADE_POLISH':
      if(!spend({resin:1,dust:1}))return fail('Нужны смола и пыль.');
      coins-=40;t.tiers[id]=2;return finish('Усиление: '+titles[id]+' II.');
    case 'TRADE_MERIT':
      t.week.claimed=[...t.week.claimed,id];sapphires+=10;return finish('За дело недели: +10 сапфиров.');
    default:return fail('Неизвестная операция лавки.');
  }
}

