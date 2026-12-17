// Regional workshops are optional physical places, not separate estate saves.
// Timers and all prices are derived from accepted journal events. No screen
// state, coordinates, money, quantities or rewards are imported from the UI.
import { storageStatus } from './expansionInventory.js';
import { hasExpansionUpgrade } from './expansionEconomy.js';
import { activeFamiliarId } from './expansionFamiliars.js';
import { freeItems } from './freeEconomy.js';
import { artisanFormula, artisanLock } from './recipeGrowth.js';
import { FOREST_ORDER, SWAMP_ORDER, TRADE_TERMS, marketStart, marketQuota, forestSlot, swampSlot, regionalLedger, deliverRegionalOrder,
  regionalProducts, regionalQuote, regionalCustomerMs, serveRegional, tradeAt } from './lateEconomy.js';
import { recipeResidents } from './lateRecipeOrders.js';
import { skyAt } from './sky.js';

const { shift, visitor, demand } = TRADE_TERMS;
const expansion = s => s.free?.expansion;
const sum = stock => Object.values(stock).reduce((a,b)=>a+b,0);
const clock = ms => {
  const sec=Math.ceil(ms/1000);
  return sec<=0?'Готово':sec<60?sec+' с':Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0');
};
const name = id => freeItems[id]?.title || ({stone:'Камень',wood:'Доска'})[id] || 'Припас';
const icon = id => freeItems[id]?.icon || ({potion:'potion_stable',tonic:'potion_warm',resin:'resin',herb:'moon_herb',mushroom:'mushroom'})[id] || 'bundle';
const count = (stock,id) => Object.hasOwn(stock,id) ? stock[id] : 0;
const add = (stock,id,n) => { stock[id]=count(stock,id)+n; };
const capacity = r => r.owned.house ? (r.owned.rack ? 16 : 12) : 0;
const shelfCapacity = r => r.owned.stall ? (r.owned.shelf ? 6 : 4) : 0;
const growMs = (r,g) => Math.round((g.growth||150000)*(r.owned.glass?.85:1));
const oil = artisanFormula('MINTOIL'), lacquer=artisanFormula('ROOTLACQUER'), wax=artisanFormula('REEDWAX');
const recipeNeeds = (r,g) => g.id==='road'&&r.dryResin ? {...g.recipe.needs,resin:0} : g.recipe.needs;
const brewMs = (r,g) => Math.round(g.recipe.seconds*1000*(r.owned.hearth?(g.hearthFactor||.9):1));
const millOutput = s => hasExpansionUpgrade(s,'dryer')?2:1;
const both = (s,r,item) => count(s.inventory,item)+count(r.stock,item);
const lack = (s,r,needs) => {
  const miss=Object.entries(needs).find(([id,n])=>both(s,r,id)<n);
  return miss?'Не хватает: '+name(miss[0])+' × '+(miss[1]-both(s,r,miss[0]))+'.':'';
};
const empty = () => ({
  owned:{},stock:{},crop:null,brew:null,cargo:null,harvests:0,brewed:0,shipments:0,
  price:'normal',shelf:{},duty:false,nextAt:0,sold:0,net:0,commission:0,last:null,
  orders:0,
});

// A started encounter, open reservation, or cart mid-rescue never times out.
// Only a paid (not cancelled) encounter may be replaced in the next shift.
export function regionalState(s,now=s.now) {
  const r=expansion(s)?.regional;
  if(!r)return {...empty(),caravan:null,rain:null,settledAt:0,dryResin:false};
  if(r.settledAt&&now>=r.settledAt&&r.rain!=='raised')
    return {...r,caravan:null,rain:null,settledAt:0};
  return r;
}
export function forestRegionState(s,now=s.now) {
  const r=expansion(s)?.forestRegion;
  if(!r)return {...empty(),crop2:null,irrigation:null,seeds:null,irrigationAt:0,seedsAt:0,bonusWater:false,seedLegacy:false};
  const resetIrrigation=r.irrigationAt&&now>=r.irrigationAt;
  const resetSeeds=r.seedsAt&&now>=r.seedsAt;
  if(!resetIrrigation&&!resetSeeds)return r;
  return {...r,...(resetIrrigation?{irrigation:null,irrigationAt:0}:{}),...(resetSeeds?{seeds:null,seedsAt:0}:{})};
}
const newLights=()=>({views:[],revealed:false,lanterns:[],route:null,paid:false,finishAt:0});
export function swampRegionState(s,now=s.now) {
  const r=expansion(s)?.swampRegion;
  if(!r)return {...empty(),lights:newLights(),basket:null,basketAt:0,boards:false,plantQueue:false};
  const resetLights=r.lights.finishAt&&now>=r.lights.finishAt;
  const resetBasket=r.basketAt&&now>=r.basketAt;
  if(!resetLights&&!resetBasket)return r;
  return {...r,...(resetLights?{lights:newLights()}:{}),...(resetBasket?{basket:null,basketAt:0}:{})};
}

// One paid-for trip, not a farm. Goods in transit are outside both stock
// counts and wait on the wagon if the owner fills the main chest meanwhile.
export function regionAt(s,now) {
  const e=expansion(s),patch={};
  for(const [key,read] of [['regional',regionalState],['forestRegion',forestRegionState],['swampRegion',swampRegionState]]) {
    if(!e[key])continue;
    let r=read(s,now);
    if(r.cargo&&r.cargo.at<=now) {
      const {item,n,trailer}=r.cargo,st=storageStatus(s);
      // The trailer and cart are one journey. Never partly unload a mixed
      // parcel or start another trip when the home chest cannot hold it.
      if(st.chestReady&&st.chestUsed+n+(trailer?.n||0)<=st.chestLimit) {
        const chest={...e.storage.chest}; add(chest,item,n);
        if(trailer)add(chest,trailer.item,trailer.n);
        patch.storage={...e.storage,chest};
        r={...r,cargo:null,shipments:r.shipments+1};
      }
    }
    if(r!==e[key])patch[key]=r;
  }
  if(!Object.keys(patch).length)return s;
  return {...s,free:{...s.free,expansion:{...e,...patch}}};
}

const command=(suffix,props={})=>({type:'REGION_'+suffix,...props});
const button=(label,action,hint='',selected=false)=>({label,action,hint,disabled:!!hint,selected});
const row=(id,title,text,buttons=[],icon='bundle')=>({id,title,text,buttons,icon});
const section=(id,title,text,rows)=>({id,title,text,rows});
const roadProjects=[
  ['house','Путевой дом',180,'house','alchemy','В доме появятся свой котёл и кладовая на 12 предметов.'],
  ['stall','Лавка у тракта',120,'stall','bank','4 места. Здесь берут настои, тоники и мятное масло. Для розницы открой лавку Саввы в усадьбе.'],
  ['plot','Мятная грядка',90,'plot','frost_herb','Одна веточка туманной мяты даст две за 150 с.'],
  ['rack','Дубовый стеллаж',120,'house','bundle','Кладовая: 12 → 16 мест.'],
  ['hearth','Глиняная печь',140,'house','ember','Новая варка масла на 10% быстрее: 85 → 76,5 с.',{reedwax:1}],
  ['gemhearth','Печь из лунного камня',250,'house','ember','Та же скорость: 85 → 76,5 с. Вместо глиняной печи, без воска.',{},'hearth'],
  ['glass','Тёплый парник',225,'plot','moon_herb','Новая мята растёт на 15% быстрее: 150 → 127,5 с.',{reedwax:1}],
  ['gemglass','Хрустальный парник',150,'plot','moon_herb','Те же 127,5 с. Вместо тёплого парника, без воска.',{},'glass'],
  ['shelf','Лакированная полка',145,'stall','bundle','На витрине поместятся 6 флаконов вместо 4.',{rootlacquer:1}],
  ['gemshelf','Серебряная полка',190,'stall','bundle','Те же 6 мест. Вместо лакированной полки, без лака.',{},'shelf'],
  ['seller','Продавец Назар',150,'stall','bank','Продаёт выставленные флаконы даже без тебя. Комиссия 10%, спрос общий.'],
  ['gardener','Садовница Дарья',190,'plot','moon_herb','Два посева за поручение. Из одной веточки вырастут три, сбор у грядки.'],
  ['courier','Возчик Федот',220,'house','bundle','Везёт до 4 одинаковых вещей из кладовой в сундук усадьбы за 120 с.'],
];
const forestProjects=[
  ['house','Лесной дом',120,'house','alchemy','В доме появятся свой котёл и кладовая на 12 предметов.'],
  ['stall','Лесная лавка',85,'stall','bank','4 места. Здесь берут настои, тоники и лесной лак. Розница после знакомства с лавкой Саввы.'],
  ['plot','Лесной питомник',70,'plot','moon_herb','Выращивай живой корень. Нужна лесная селекция или «Семена леса II» Вереска.'],
  ['rack','Полки из ольхи',100,'house','bundle','Кладовая: 12 → 16 мест.'],
  ['plot2','Вторая грядка',95,'plot','moon_herb','Вторая независимая грядка для живых корней.',{mintoil:1}],
  ['gemplot2','Рунная грядка',150,'plot','moon_herb','Вторая грядка, как обычная. Не требует флакона масла.',{},'plot2'],
  ['hearth','Медный очаг',125,'house','ember','Новая варка лака на 10% быстрее: 80 → 72 с.',{reedwax:1}],
  ['gemhearth','Очаг из лунного камня',190,'house','ember','Те же 72 с. Вместо медного очага, без воска.',{},'hearth'],
  ['shelf','Лакированная витрина',110,'stall','bundle','На витрине поместятся 6 флаконов вместо 4.',{rootlacquer:1}],
  ['gemshelf','Серебряная витрина',150,'stall','bundle','Те же 6 мест. Вместо лакированной витрины, без лака.',{},'shelf'],
  ['seller','Продавец Ефим',150,'stall','bank','Продаёт выставленные флаконы даже без тебя. Комиссия 10%, спрос общий.'],
  ['gardener','Лесничая Лукерья',190,'plot','moon_herb','Два посева за поручение. Из одного живого корня вырастут три, сбор у грядки.'],
];
const swampProjects=[
  ['house','Дом на сваях',140,'house','alchemy','Котёл для камышового воска и отдельная кладовая на 12 предметов.'],
  ['stall','Лавка у причала',95,'stall','bank','4 места для настоев, тоников и воска. Торговля после открытия ставни Саввы.'],
  ['plot','Камышовый садок',75,'plot','drop','Один стебель даёт три через 180 с. Туманный цветок ищи в дикой заводи.'],
  ['rack','Сухие полки',105,'house','bundle','Кладовая: 12 → 16 мест.'],
  ['glass','Защищённые короба',110,'plot','drop','Борта укрывают ростки. Новый камыш вырастет за 153 вместо 180 с.',{mintoil:1}],
  ['gemglass','Рунные короба',150,'plot','drop','Те же 153 с. Вместо защищённых коробов, без мятного масла.',{},'glass'],
  ['hearth','Глиняная плавильня',125,'house','ember','В новой плавильне воск готовится за 68 вместо 80 с.',{rootlacquer:1}],
  ['gemhearth','Сапфировая плавильня',190,'house','ember','Те же 68 с. Вместо глиняной плавильни, без лесного лака.',{},'hearth'],
  ['seller','Продавец Мирон',150,'stall','bank','Торгует только выставленным товаром, даже когда ты не здесь. 10% за продажу, спрос общий.'],
  ['gardener','Помощница Устинья',190,'plot','drop','Один посев в запас. Отдай ей стебель заранее, после ручного сбора Устинья засадит садок.'],
];
const regions={
  road:{
    id:'road',key:'regional',open:s=>!!expansion(s)?.late?.road?.done,progress:'Восстанови тракт и открой Печать.',
    projects:roadProjects,state:regionalState,recipe:oil,plant:'mistmint',title:'Путевой дом',brew:'Дорожный котёл',
    houseText:'Дом и свой котёл на торговом тракте.',recipeText:'Одного флакона масла хватит на все фонари двора.',
    plotTitle:'Мятная грядка',plotText:'Туманная мята идёт на масло или эссенцию росы.',
    place:'на тракте',go:'на торговый тракт',seller:'Назар',call:'Назара',gardener:'Дарья',
    seedClue:'Найди туманную мяту за переправой.',
    buildings:{house:'путевой дом',plot:'мятную грядку',stall:'лавку у тракта'},
  },
  forest:{
    id:'forest',key:'forestRegion',open:s=>!!expansion(s)?.forest?.restored,progress:'Оживи древний дуб.',
    projects:forestProjects,state:forestRegionState,recipe:lacquer,plant:'forestroot',title:'Лесной дом',brew:'Лесной котёл',
    houseText:'Дом и свой котёл на поляне у древнего дуба.',recipeText:'Лесной лак бережёт дерево от сырости и не скрывает узоры.',
    plotTitle:'Лесной питомник',plotText:'Живой корень можно вырастить. Пыльцу и сок дуба по-прежнему ищи в диком лесу.',
    place:'в лесу',go:'на лесную поляну',seller:'Ефим',call:'Ефима',gardener:'Лукерья',
    seedClue:'Найди живой корень у древнего дуба.',
    buildings:{house:'лесной дом',plot:'лесной питомник',stall:'лесную лавку'},
  },
  swamp:{
    id:'swamp',key:'swampRegion',open:s=>!!expansion(s)?.swamp?.owl&&s.magic?.astral>=1,progress:'Освободи лунную сову и освой Астрал I.',
    projects:swampProjects,state:swampRegionState,recipe:wax,plant:'marshreed',title:'Дом на сваях',brew:'Болотный котёл',
    houseText:'Дом и свой котёл на правом берегу, за мостом у травницы.',recipeText:'Камышовый воск держит воду снаружи, а тепло внутри.',
    plotTitle:'Камышовый садок',plotText:'В коробах растёт камыш. Туманный цветок и астральную пыль ищи в болотах.',
    place:'на болотах',go:'к болотной пристани',seller:'Мирон',call:'Мирона',gardener:'Устинья',
    seedClue:'Возьми стебель болотного камыша у водных мостков.',
    buildings:{house:'дом на сваях',plot:'камышовый садок',stall:'лавку у причала'},
    growth:180000,yield:3,hearthFactor:.85,
  },
};
const staff=['seller','gardener','courier'];
const actionFor=(g,suffix,props={})=>command(suffix,{...(g.id==='road'?{}:{target:g.id}),...props});
function offers(s,r,g,access) {
  const e=expansion(s);
  return g.projects.map(([id,title,price,group,icon,effect,materials={},baseId])=>{
    const owned=!!r.owned[id],currency=baseId?'sapphire':'coin';
    const replacedBy=owned&&g.projects.find(p=>p[7]===id&&r.owned[p[0]])?.[0]||null;
    const exclusive=!!(baseId&&!owned&&r.owned[baseId]);
    const funds=baseId?s.sapphires:s.coins;
    const supply=Object.entries(materials).map(([k,n])=>name(k)+' × '+n).join(', ');
    const reason=owned?'Уже куплено.':exclusive?'Уже есть обычный вариант. Эффекты не складываются.':
      id!==group&&!r.owned[group]?'Сначала построй '+g.buildings[group]+'.':
      id==='seller'&&!r.sold?'Лично продай первый флакон '+g.place+'.':
      ['gardener','plot2','gemplot2'].includes(id)&&!r.harvests?'Сначала собери урожай со своей грядки.':
      id==='courier'&&!e?.late?.station?.done?'Помоги Прохору на станции.':
      id==='courier'&&!r.orders?'Сдай первый заказ у постоялого двора.':
      access||(funds<price?'Не хватает '+(baseId?'сапфиров: ':'монет: ')+(price-funds)+'.':'')||lack(s,r,materials);
    const action=actionFor(g,'BUY',{id});
    return {id,title,price,group,icon,effect,day:g.id==='forest'?2:g.id==='swamp'?3:id==='courier'?7:5,materials,baseId:baseId||null,
      credit:0,currency,owned,replacedBy,exclusive,available:!reason,reason,action,
      text:effect+(supply?' Материал: '+supply+'.':''),
      buttons:[button(owned?'Уже куплено':staff.includes(id)?'Нанять':id===group?'Построить':'Купить',action,reason)]};
  });
}
function brewSection(s,r,g,now,access,room) {
  const {kind,needs,product,title,icon}=g.recipe;
  const batch=r.brew,wait=batch?batch.at-now:0,batchName=g.id==='forest'?'лак':g.id==='swamp'?'воск':'масло';
  const lock=access||(!r.owned.house?'Сначала построй '+g.buildings.house+'.':batch?
    wait>0?'Котёл ещё занят.':room<1?'Нет места в сумке и кладовой.':'':artisanLock(s,kind)||lack(s,r,recipeNeeds(r,g)));
  const recipe=Object.keys(needs).map(k=>k==='resin'&&r.dryResin?'Смолу дал возница':name(k)+' '+both(s,r,k)+'/'+needs[k]).join(' · ');
  const info=batch?wait>0?'Осталось '+clock(wait)+'. Можно уйти и вернуться.':'Котёл остыл, '+batchName+' можно разлить.':
    recipe+'. Сначала берём из кладовой, затем из сумки.';
  const rows=[
    row(product,title,info,[button(batch?'Забрать '+batchName:'Сварить · '+clock(brewMs(r,g)),
      actionFor(g,batch?'COLLECT':'BREW'),lock)],icon)];
  if(g.id==='forest'){
    const n=millOutput(s),bag=storageStatus(s),freed=count(r.stock,'forestroot')||bag.bagUsed<=bag.bagLimit?1:0;
    const why=access||(!r.owned.house?'Сначала построй '+g.buildings.house+'.':!hasExpansionUpgrade(s,'workshop')?
      'Купи мастерскую помола в деревне.':lack(s,r,{forestroot:1})||(room+freed<n?'Не хватает места для порошка.':''));
    rows.push(row('rootpowder','Ручной помол','Один живой корень → порошок × '+n+'.',
      [button('Смолоть корень',actionFor(g,'PROCESS',{id:'rootpowder'}),why)],'compound'));
  }
  return section('brew',g.brew,g.recipeText,rows);
}
const cropKey = id=>id==='plot2'?'crop2':'crop';
function plotSection(s,r,g,now,access,room,id='plot') {
  const e=expansion(s),crop=r[cropKey(id)],wait=crop?crop.at-now:0,forest=g.id==='forest';
  const learn=forest&&!e?.economy?.upgrades?.seeds&&!e?.pets?.entries?.veresk?.progress?.seeds ?
    'Нужна лесная селекция или «Семена леса II» Вереска.':'';
  const n=crop?crop.n+Number(!crop.assisted&&!!r.bonusWater):0;
  const lock=access||(!r.owned[id]?'Сначала устрой '+(id==='plot2'?'вторую грядку':g.buildings.plot)+'.':crop?
    wait>0?'Урожай ещё растёт.':room<n?'Освободи места для всего урожая: '+n+'.':'':
    learn||(!both(s,r,g.plant)?g.seedClue:''));
  const cycle=(type,props={})=>actionFor(g,type,{...(forest?{id}:{}),...props});
  const swamp=g.id==='swamp';
  const buttons=[button(crop?'Собрать × '+n:'Посадить · '+clock(growMs(r,g)),cycle(crop?'HARVEST':'PLANT'),lock)];
  if(!swamp&&!crop&&r.owned.gardener)buttons.push(button(g.gardener+' · два посева',cycle('PLANT',{choice:'help'}),lock||
    (forest&&[r.crop,r.crop2].some(q=>q?.assisted)?'Лукерья уже занята на соседней грядке.':'')));
  if(swamp&&crop&&r.owned.gardener)buttons.push(button(r.plantQueue?'Стебель уже отложен':'Оставить стебель Устинье',
    actionFor(g,'ASSIGN'),access||(r.plantQueue?'Следующий посев подготовлен.':lack(s,r,{marshreed:1}))));
  const intro=forest?'Один живой корень → два.':swamp?'Один стебель → три.':'Одна веточка → две. Поливать не нужно.';
  return section(id,id==='plot2'?'Вторая грядка':g.plotTitle,g.plotText,[
    row(g.plant,crop?(crop.assisted?g.gardener+' · ':'')+clock(wait):name(g.plant)+' · '+both(s,r,g.plant),
      (crop?'Урожай: '+n+'. Собери вручную.':intro+
        (r.owned.gardener&&!swamp?' Садовница пересадит один: получишь три за '+clock(growMs(r,g)*2)+'.':''))+
        (r.bonusWater&&!crop?.assisted?' +1 корень при следующем ручном сборе.':'')+
        (r.plantQueue?' Устинья посеет один раз после сбора.':''),
      buttons,icon(g.plant))]);
}
const networkCargo=e=>e?.regional?.cargo||e?.forestRegion?.cargo||e?.swampRegion?.cargo;
const trailerLine=t=>t?' + '+name(t.item)+' × '+t.n:'';
// Sealed stock can't be auto-sold, spent in an upgrade or loaded twice.
// Local orders take their reserved wax first. Shipment prep is possible
// while another cart is out; dispatch still uses the shared courier slot.
function dockCrates(s,r,g,lock,free) {
  const rows=[],e=expansion(s);
  for(const id of ['local','freight']) {
    const crate=r.crates[id],n=sum(crate),local=id==='local';
    const title=local?'Местные заказы':'Отправка в усадьбу';
    const clue=local?'Воск из ящика идёт на местный заказ первым.':'Выбери товар для отдельного рейса. До усадьбы 120 с.';
    rows.push(row('crate-'+id,title+' · '+n+'/4',clue,[],'bundle'));
    for(const [item,held] of Object.entries(crate)) {
      if(!held)continue;
      const buttons=[button('В кладовую · 1',actionFor(g,'RELEASE',{id,item}),lock||(!free?'В кладовой нет места.':''))];
      if(!local)buttons.push(button('В усадьбу · '+held,actionFor(g,'DISPATCH',{id,item}),lock||
        (!e.regional?.owned.courier?'Найми возчика на тракте.':networkCargo(e)?'Возчик занят.':
          !storageStatus(s).chestReady?'Открой домашний сундук.':'')));
      rows.push(row(id+'-'+item,name(item)+' × '+held,title,buttons,icon(item)));
    }
  }
  return rows;
}
function stockSection(s,r,g,now,access,bagFree) {
  const e=expansion(s),courier=!!e?.regional?.owned.courier;
  const cargo=networkCargo(e);
  const trailer=!!s.rubleOwned?.carrier&&courier;
  const hitch=trailer&&r.trailerItem&&count(r.stock,r.trailerItem)?r.trailerItem:null;
  const free=capacity(r)-sum(r.stock),rows=[];
  const lock=access||(!r.owned.house?'Сначала построй '+g.buildings.house+'.':'');
  if(r.cargo)rows.push(row('cargo','Федот · '+name(r.cargo.item)+' × '+r.cargo.n+trailerLine(r.cargo.trailer),
    r.cargo.at>now?'До усадьбы: '+clock(r.cargo.at-now)+'.':'Федот ждёт у дома. Освободи место в сундуке.'));
  if(hitch&&!cargo)rows.push(row('trailer','В прицеп: '+name(hitch)+' × '+Math.min(2,r.stock[hitch]),
    'Отправь другой товар в усадьбу, и Федот повезёт оба. До отправки товар остаётся в кладовой.',
    [button('Снять с прицепа',actionFor(g,'TRAILER',{item:hitch,choice:'off'}),lock)]));
  if(r.crates)rows.push(...dockCrates(s,r,g,lock,free));
  const keys=new Set([...Object.keys(r.stock),...Object.keys(s.inventory)]);
  for(const item of keys) {
    const held=count(r.stock,item),bag=count(s.inventory,item);
    if(!held&&!bag)continue;
    const buttons=[];
    const transfer=(op,label,max,hint)=>{
      const extra=op==='SHIP'&&hitch?{id:hitch}:{};
      buttons.push(button(label+' 1',actionFor(g,op,{item,...extra,choice:'one'}),lock||hint));
      if(max>1)buttons.push(button(label+' '+max,actionFor(g,op,{item,...extra,choice:'all'}),lock||hint));
    };
    if(held)transfer('WITHDRAW','Забрать',Math.min(bagFree,held),!bagFree?'Сумка полна.':'');
    if(bag)transfer('DEPOSIT','Оставить',Math.min(free,bag),!free?'Кладовая полна.':'');
    if(held&&courier&&!r.cargo&&hitch!==item)
      transfer('SHIP',hitch?'С прицепом ·':'В усадьбу',Math.min(4,held),cargo?'Федот ещё занят на другом маршруте.':
        !storageStatus(s).chestReady?'Открой домашний сундук.':'');
    if(held&&trailer&&!cargo&&!hitch&&Object.keys(r.stock).length>1)
      buttons.push(button('В прицеп '+Math.min(2,held),actionFor(g,'TRAILER',{item,choice:'on'}),lock));
    if(r.crates&&held){
      if(item===wax.product && sum(r.crates.local)<4)
        buttons.push(button('В заказы · 1',actionFor(g,'RESERVE',{id:'local',item}),lock));
      if(sum(r.crates.freight)<4)
        buttons.push(button('В отправку · 1',actionFor(g,'RESERVE',{id:'freight',item}),lock));
    }
    rows.push(row(item,name(item),'В кладовой: '+held+' · с собой: '+bag,buttons,icon(item)));
  }
  return section('stock','Кладовая · '+sum(r.stock)+'/'+capacity(r),
    'Запасы остаются '+g.place+'. Сундук усадьбы отдельно.'+
    (trailer?' Телега: до 4 вещей. Выбери в прицеп до 2 вещей другого вида, затем отправь основной груз. 120 с.':
      courier?' Посылка до 4 вещей, в пути 120 с.':g.id!=='road'?' Позже Федот с тракта сможет забрать груз.':''),rows);
}
function stallSection(s,r,g,t,access,room,nextMs) {
  const n=sum(r.shelf),limit=shelfCapacity(r),rows=[];
  const lock=access||(!r.owned.stall?'Сначала построй лавку.':!t?.opened?'Открой лавку Саввы в усадьбе.':'');
  const q=regionalQuote(g.id,r);
  const title=!n?'Витрина пуста':t.demand<q.units?'Спрос исчерпан':!r.duty&&access?'Нет продавца':'К покупателю · '+clock(nextMs);
  const text=(r.duty?g.seller+' берёт 10% с продажи.':'Лично, только пока играешь '+g.place+'.')+
    ' Тара 2. Спрос общий: '+(t?.demand??demand)+'/'+demand+'.';
  rows.push(row('price',title,text,['low','normal','high'].map(choice=>{
    const v=regionalQuote(g.id,r,'potion',choice);
    return button(v.label+' '+v.gross,actionFor(g,'PRICE',{choice}),lock||(r.price===choice?'Выбрано.':''),r.price===choice);
  }),'bank'));
  if(r.owned.seller)rows.push(row('duty',r.duty?g.seller+' у прилавка':'Торгуешь лично','Отключить и вернуть продавца можно бесплатно.',
    [button(r.duty?'Торговать лично':'Позвать '+g.call,actionFor(g,'DUTY',{choice:r.duty?'off':'on'}),lock)],'bank'));
  for(const item of regionalProducts(g.id)) {
    const held=count(r.shelf,item),have=both(s,r,item),max=Math.min(have,limit-n),u=regionalQuote(g.id,r,item);
    const reason=lock||(!have?'Сначала свари.':!max?'Витрина полна.':'');
    const buttons=[button('Выставить 1',actionFor(g,'STOCK',{item,choice:'one'}),reason)];
    if(max>1)buttons.push(button('Выставить '+max,actionFor(g,'STOCK',{item,choice:'all'}),reason));
    if(held)buttons.push(button('Снять × '+held,actionFor(g,'UNSTOCK',{item}),lock||(room<held?'Нет места для снятых флаконов.':'')));
    rows.push(row(item,name(item)+' · '+held+' на полке','В запасе: '+have+'. Цена '+u.gross+' → +'+u.net+
      ' чистыми. Спрос: '+u.units+'.',buttons,icon(item)));
  }
  return section('stall','Витрина · '+n+'/'+limit,'Продано: '+r.sold+' · +'+r.net+' монет. '+(lock||''),rows);
}

const routed = r => r.caravan==='city'||r.caravan==='inn';
function contracts(s,r,now) {
  const late=expansion(s)?.late, index=marketQuota(s,now);
  const city=late?.town?.done, tier=city?2:late?.station?.done?1:0;
  const event=routed(r)&&!r.settledAt?r.caravan:null;
  // These are replacements for "mint-lamp" and "road", never additional
  // daily slots. The card's version changes with the destination and tier.
  function card(id,title,client,text,item,n,net,thanks,route=null) {
    return {regional:true,id,title,client,text,item,n,net,thanks,event:route,
      orderId:[id,index,tier,route||'base'].join(':')};
  }
  const lamp=event==='city'
    ? card('mint-lamp','К утренней ярмарке','Старший возница',
      'До рынка пропустят, но у заставы стоят ещё три подводы. Дай по настою каждому вознице.',
      'potion',3,66,'Возницы зажгли фонари и повели обоз к рынку.',event)
    : card('mint-lamp',event?'Огонь для ночлега':index%2?'Запотевшие стёкла':'Свет у ворот',
      event?'Хозяйка двора':index%2?'Фонарщик':'Настасья',
      event?'Путники ночуют во дворе. Смажу стекло мятным маслом, и ворота будет видно сквозь дождь.':
        index%2?'В холод стекло белеет изнутри. Капля мятного масла вернёт свет всем фонарям переправы.':
        'У ворот туман. Один флакон мятного масла спасёт путников от лишнего крюка.',
      'mintoil',1,oil.gross,'Старый фонарь засиял. С дороги кто-то махнул в ответ.',event);
  const road=index%2
    ? card('road','Перед дальним перевалом','Конюх','От хвойного запаха дорога кажется короче. Сегодня у нас долгая смена.',
      'tonic',tier?2:1,tier?80:40,'Конюх спрятал тоник за пазуху и вышел к лошадям.')
    : card('road','Походная аптечка','Караванщица','Везём лесорубам свежие припасы. Положишь настои в последний ящик?',
      'potion',tier+2,(tier+2)*22,'Караванщица мелом нарисовала на ящике листок: «Сразу найдут».');
  return [lamp,road];
}
function contractSection(s,r,t,access,now) {
  const rows=contracts(s,r,now).map(card=>{
    const id=card.id,active=t?.contracts[id],q=active?.regional?active:card;
    const have=both(s,r,q.item),label=name(q.item)+' × '+q.n+' · +'+q.net+' монет';
    const detail=label+' · в наличии '+have+'.';
    if(active&&!active.regional)return row(id,card.title,'Партия уже отложена в усадьбе. Отправь или верни её там.');
    if(active)return row(id,q.title+' · принят',q.client+': «'+q.text+'» '+detail,
      [button('Сдать · +'+q.net,command('DELIVER',{id}),access||(have<q.n?'Не хватает: '+(q.n-have)+'.':'')),
       button('Отказаться',command('CANCEL',{id}),access)],icon(q.item));
    if(t?.delivered[id]===marketQuota(s,now))return row(id,card.title+' · выполнен','Общее место уже использовано. Смена через '+clock(t.resetAt-now)+'.',[],icon(q.item));
    const lock=access||(Object.keys(t?.contracts||{}).length>=(t?.owned.desk?2:1)?'Освободи место в контрактах.':'');
    return row(id,q.title,q.client+': «'+q.text+'» '+detail,[button('Принять',command('ACCEPT',{id,orderId:q.orderId}),lock)],icon(q.item));
  });
  if(!access&&activeFamiliarId(s)==='magpie'){
    const next=marketStart(s,'road')+(marketQuota(s,now)+1)*shift;
    const target=contracts(s,{...r,caravan:null},next).find(o=>o.id==='road');
    if(target)rows.unshift(row('magpie','Янтарная сорока · слух о следующем обозе',
      'Следующая смена через '+clock(next-now)+'. «'+target.title+'»: '+name(target.item)+' × '+target.n+'.',[],icon(target.item)));
  }
  return section('contracts','Заказы у постоялого двора',
    'Вместо «Огонька у ворот» и «Постоялого двора» из усадьбы. Принятый заказ ждёт без срока. Товар списывается при сдаче.',rows);
}
function events(s,r,access) {
  const cast=(name,choice,title,reason='')=>button(title,command('EVENT',{id:name,choice}),access||reason);
  const magic=k=>s.magic?.[k]>=1?'':'Сначала освой заклинание.';
  const solved=routed(r);
  const caravan=solved?
    row('route',r.caravan==='city'?'Обоз движется в город':'Обоз остановился на ночлег',
      r.settledAt?'Заказ выполнен.':'Заказ ждёт у постоялого двора. Если место занято, заказ останется до следующей смены.'):
    r.caravan==='seen'?row('choice','Под колесом проросли корни',
      'Расплети их, чтобы продолжить путь в город: понадобятся 3 настоя. Или подними оглоблю и верни обоз во двор: там закажут мятное масло.',
      [cast('caravan','city','Жизнь · в город',magic('life')),cast('caravan','inn','Телекинез · к двору',magic('telekinesis'))],'heart'):
    row('cart','Колесо увязло','Возница: «Если потянем ещё раз, сломаем ось. Посмотри, что там?»',
      [cast('caravan','look','Осмотреть колесо')]);
  const rain=!solved?row('locked','Подступают тучи','Сначала помоги обозу на развилке.'):
    r.rain==='done'?row('safe','Ящики сухие','Возница оставил сухую смолу для дорожной печи.'):
    r.rain==='raised'?row('dry','Под навесом всё ещё сыро','Просуши доски или натри их воском. В награду сохранишь порцию смолы для следующей варки.',
      [cast('rain','fire','Огонь · просушить',magic('fire')),
       cast('rain','wax','Защитить воском',lack(s,r,{reedwax:1}))],'ember'):
    row('lift','Дождь заливает ящики','Промокнут и письма, и свёртки. Переставь ящики под навес.',
      [cast('rain','raise','Телекинез · поднять',magic('telekinesis'))]);
  return [section('caravan','Обоз на развилке','Торговый тракт · у развилки',[caravan]),
    section('rain','Груз под дождём','Торговый тракт · у навеса',[rain])];
}

const cycleEnd=(s,now,g)=>marketStart(s,g.id)+(marketQuota(s,now,g.id)+1)*shift;
const forestIrrigationOpen=r=>!['private','paid'].includes(r.irrigation);
const forestSeedsOpen=r=>!['take','leave'].includes(r.seeds);
function forestOrder(s,r,now) {
  const index=marketQuota(s,now,'forest'),publicJob=r.irrigation==='public';
  const [,client,title,text,thanks]=recipeResidents.ROOTLACQUER[index%2];
  const premium=!publicJob&&index%2===1?2:0;
  return {regional:'forest',id:FOREST_ORDER,orderId:'forest:'+index+':'+(publicJob?'water':'trade'),
    item:lacquer.product,n:1,net:lacquer.gross-lacquer.fee+premium,xp:lacquer.xp,event:publicJob?'irrigation':null,
    title:publicJob?'Питомник после засухи':title,client:publicJob?'Лукерья':client,
    text:publicJob?'Вода пошла к саженцам. Теперь покрой лесным лаком деревянные бортики, чтобы канавка прослужила дольше.':
      text+(premium?' За срочный переплёт доплачу 2 монеты.':'')+' Оставь флакон у лесничей.',
    thanks:publicJob?'Лукерья проверила сток. «Теперь корни не пересохнут, а доски переживут сырую весну».':thanks};
}
function forestContractSection(s,r,g,t,access,now) {
  return specialtyContractSection(s,r,g,t,access,now,{
    card:forestOrder(s,r,now),status:forestSlot(s,now),formula:lacquer,title:'Заказы лесной поляны',
    same:'Тот же заказ на лак, что в деревне.',reserved:'Заказ на лак уже приняли в деревне. Сдай или отмени его там.',
    spent:'Место для лесного заказа в этой смене использовано.',
  });
}
function swampOrder(s,r,now) {
  const index=marketQuota(s,now,'swamp'),safe=r.lights.route==='safe'&&!r.lights.paid;
  const [,client,title,text,thanks]=recipeResidents.REEDWAX[index%2];
  return {regional:'swamp',id:SWAMP_ORDER,orderId:'swamp:'+index+':'+(safe?'channel':'trade'),
    item:wax.product,n:1,net:wax.gross-wax.fee,xp:wax.xp,event:safe?'channel':null,
    title:safe?'Метки безопасного канала':title,client:safe?'Болотная травница':client,
    text:safe?'Новый створ держится. Обмажем метки камышовым воском, чтобы их не размыло после дождя.':
      text+' Оставь воск у причала, его заберут с ближайшей лодкой.',
    thanks:safe?'Травница покрыла зарубки воском. Лодка прошла по створу и не задела ни одной сваи.':thanks};
}
function swampContractSection(s,r,g,t,access,now) {
  return specialtyContractSection(s,r,g,t,access,now,{
    card:swampOrder(s,r,now),status:swampSlot(s,now),formula:wax,title:'Заказы болотной пристани',
    same:'Тот же заказ на воск, что на общей доске.',reserved:'Заказ на воск уже принят. Сдай или отмени его у прежнего заказчика.',
    spent:'Место для болотного заказа в этой смене уже использовано.',
  });
}
function specialtyContractSection(s,r,g,t,access,now,opts) {
  const active=!!t?.contracts[opts.card.id],card=t?.contracts[opts.card.id]||opts.card;
  const title=card.title+(active?' · принят':''),have=both(s,r,card.item)+(r.crates?.local?.[card.item]||0);
  const label=name(card.item)+' × '+card.n+' · +'+card.net+' монет, +'+card.xp+' опыта';
  const {status,formula}=opts;
  let buttons=[],note=card.client+': «'+card.text+'» '+label+'. В наличии '+have+'.';
  if(active) {
    buttons=[button('Сдать · +'+card.net,actionFor(g,'DELIVER',{id:card.id}),access||
      (have<card.n?'Не хватает: '+(card.n-have)+'.':'')),
      button('Отказаться',actionFor(g,'CANCEL',{id:card.id}),access)];
  } else if(status==='accepted'){
    note=opts.reserved;
  } else if(status==='spent'){
    note=opts.spent+' Следующее через '+clock(cycleEnd(s,now,g)-now)+'.';
  } else {
    const lock=access||(Object.keys(t?.contracts||{}).length>=(t?.owned.desk?2:1)?'Освободи место в общих контрактах.':'')||
      artisanLock(s,formula.kind);
    buttons=[button('Принять',actionFor(g,'ACCEPT',{id:card.id,orderId:card.orderId}),lock)];
  }
  return section('contracts',opts.title,opts.same+' Сдаётся один раз за смену. Принятый заказ ждёт без срока.',
    [row(card.id,title,note,buttons,formula.icon)]);
}
function forestEvents(s,r,g,access,room) {
  const cast=(name,choice,title,reason='')=>button(title,actionFor(g,'EVENT',{id:name,choice}),access||reason);
  const magic=k=>s.magic?.[k]>=1?'':'Сначала освой заклинание.';
  const slot=forestSlot(s);
  const used=slot==='spent'?'Лесной заказ в этой смене уже закрыт. Дождись смены.':
    slot==='accepted'?'Уже принят лесной заказ. Сначала сдай или отмени его.':'';
  const veresk=activeFamiliarId(s)==='veresk'?[cast('irrigation','veresk','Позвать Вереска')]:[];
  const roots=row('roots','Корни под заслонкой',r.irrigation==='seen'?
    'Размокли только тонкие корни. Пробуди их Жизнью или попроси Вереска разнять их.':'Сначала посмотри мокрые следы у канавки.',
    r.irrigation==='seen'?[cast('irrigation','life','Жизнь · разжать корни',magic('life')),...veresk]:[],'heart');
  const lever=row('lever','Рычаг старого шлюза',r.irrigation==='roots'?
    'Рычаг теперь свободен. Приподними его Телекинезом.':'Корни держат заслонку. Отпусти их Жизнью.',
    r.irrigation==='roots'?[cast('irrigation','lever','Телекинез · поднять рычаг',magic('telekinesis'))]:[],'drop');
  let canal;
  if(!r.irrigation)canal=row('trail','Мокрые следы','Вода есть в ручье, но не доходит к саженцам. Проверь, где земля ещё мокрая.',
    [cast('irrigation','look','Осмотреть следы')],'drop');
  else if(r.irrigation==='seen')canal=row('trail','Следы сходятся у корней','У старого шлюза под заслонку набились живые корни.');
  else if(r.irrigation==='roots')canal=row('trail','Корни отпустили шлюз','Дальше нужен рычаг рядом с канавкой.');
  else if(r.irrigation==='lifted')canal=row('choice','Два отвода',
    'Вода пойдёт только в один отвод. К своей грядке: +1 корень при следующем ручном сборе вместо оплаты. К саженцам лесничей: заказ на лак.',
    [cast('irrigation','private','В свою грядку',!r.owned.plot?'Сначала устрой питомник.':r.bonusWater?'У тебя ещё есть вода для ручного сбора.':used),
     cast('irrigation','public','К саженцам лесничей')],'drop');
  else if(r.irrigation==='private')canal=row('done','Вода идёт в твою грядку',
    r.bonusWater?'При следующем ручном сборе получишь ещё один живой корень.':'Сбор уже получил дополнительный корень.');
  else if(r.irrigation==='public')canal=row('done','Канавка питает саженцы','Лукерья оставила заказ на лак. Он ждёт у доски, даже если смена уже закончилась.');
  else canal=row('done','Рассада спасена','Заказ оплачен. Проверь питомник снова в следующую смену.');

  const seedNote=row('trail','Следы на опушке',!r.seeds?
    'Три растения тянутся к свету. У одного светлячки кружат под увядшим цветком.':
    r.seeds==='seen'?'Жёлтые огоньки ищут высокий стебель с одним поникшим бледным колокольчиком.':
    'У бледного колокольчика мягкий свет.',!r.seeds?[cast('seeds','look','Осмотреть опушку')]:[], 'dust');
  const found=r.seeds==='seen';
  // False leads are observations, not paid receipts or failed attempts.
  const fern=row('fern','Папоротник','На нём новые листья, но ни одного цветка. Светлячки пролетели мимо.',[],'moon_herb');
  const heather=row('heather','Куст вереска','Мелкие цветы живые, а огоньки не останавливаются на ветках.',[],'frost_herb');
  const bell=found?row('bell','Бледный колокольчик','Под чашечкой собрались огоньки. Стебель сухой только у основания.',
    [cast('seeds','bell','Осмотреть колокольчик')],'dust'):
    r.seeds==='identified'?row('bell','Колокольчик поник','Пробуди стебель Жизнью, чтобы цветок раскрылся.',
      [cast('seeds','life','Жизнь · оживить',magic('life'))],'heart'):
    r.seeds==='restored'?row('bell','Цветок раскрылся',
      'Можно взять одну порцию пыльцы вместо лесного заказа за эту смену или оставить куст расти.',
      [cast('seeds','take','Забрать пыльцу',used||(r.irrigation==='public'?'Лукерья уже ждёт лак. Сдай её заказ.':room<1?'Нет места для пыльцы.':'')),
       cast('seeds','leave','Оставить цвести')],'dust'):
    row('bell','Бледный колокольчик',r.seeds==='leave'?'Куст остался цвести. Его увидишь и в следующую смену.':
      r.seeds==='take'?'Пыльца уже у тебя. Растение осталось на опушке.':'Сперва присмотрись к огонькам на опушке.');
  return [
    section('irrigation','Сухой питомник','Лесная поляна · у канавки',[canal,...(!access&&activeFamiliarId(s)==='hedgehog'&&!r.irrigation
      ?[row('hedgehog','Моховой ёж осмотрел стебли','Саженцы не больны: у корней пересохла земля. Проследи, куда должна идти вода.',[],'drop')]:[])]),
    section('roots','Живые корни','Лесная поляна · у стока',[roots]),
    section('lever','Рычаг заслонки','Лесная поляна · у шлюза',[lever]),
    section('seeds','Семена на опушке','Лесная поляна · у светлячков',[seedNote,...(!access&&activeFamiliarId(s)==='hedgehog'&&!['restored','take','leave'].includes(r.seeds)
      ?[row('hedgehog','Моховой ёж ищет причину','Земля влажная, но один поникший стебель перестал отзываться. Дело не в поливе.',[],'heart')]:[])]),
    section('seed-fern','Папоротник','Лесная поляна · опушка',[fern]),
    section('seed-heather','Куст вереска','Лесная поляна · опушка',[heather]),
    section('seed-bell','Бледный колокольчик','Лесная поляна · опушка',[bell]),
    section('caretaker','Лесничая Лукерья','Следит за рассадой у ручья',[
      row('caretaker','Не только монеты','«Сок берут у старого дуба, мёд у пчёл. За живым корнем раньше ходили далеко. Теперь часть можно растить у канавки».')]),
  ];
}
// Align with the existing sky clock, not the device's timezone. Once a
// player has inspected a light/read the current, there is no more clock gate.
export function swampEventWindows(s,r=swampRegionState(s),now=s.now) {
  const epoch=s.history?.find(a=>a.type==='EXPANSION_START')?.now ?? s.now;
  const elapsed=Math.max(0,now-epoch),phase=skyAt(elapsed).phase;
  const period=24*60000,dusk=14*60000,inside=elapsed%period;
  const evening=phase==='evening',daylight=phase==='morning'||phase==='day';
  const startedLights=r.lights.views.length>0,startedBasket=!!r.basket;
  const lightsOpen=!r.lights.route&&(startedLights||evening);
  const basketOpen=!['returned','sown'].includes(r.basket)&&(startedBasket||daylight);
  const lightsWhen=r.lights.route?(r.lights.paid||r.lights.route==='niche'?'Новый створ после смены.':'Заказ ждёт у причала.'):
    startedLights?'Огни можно проверять без спешки.':evening?'Огни видны в сумерках.':
      'До сумерек '+clock((dusk-inside+period)%period)+'.';
  const basketWhen=['returned','sown'].includes(r.basket)?'Корзина спасена до новой смены.':
    startedBasket?'Корзину не унесёт, можно вернуться позже.':daylight?'Днём течение хорошо видно.':'До рассвета '+clock(period-inside)+'.';
  return {lightsOpen,basketOpen,lightsWhen,basketWhen};
}
function swampEvents(s,r,g,access,room,windows) {
  const cast=(name,choice,title,reason='')=>button(title,actionFor(g,'EVENT',{id:name,choice}),access||reason);
  const magic=k=>s.magic?.[k]>=1?'':'Сначала освой заклинание.';
  const {lightsOpen,basketOpen,lightsWhen,basketWhen}=windows,l=r.lights,active=activeFamiliarId(s);
  const used=swampSlot(s);
  const slot=used==='spent'?'Болотный заказ в этой смене уже закрыт. Дождись смены.':
    used==='accepted'?'Уже принят заказ на воск. Сначала сдай или отмени его.':'';
  const lowerSeen=l.views.includes('lower'),upperSeen=l.views.includes('upper');
  const lower=row('view-lower','Нижний настил',
    lowerSeen?'Ложный огонёк перепрыгивает с воды на воду. Настоящий держится на месте возле сваи с петлёй.':
      'Отсюда видны две сваи и три огня. Проверь, сидит ли каждый огонёк на своём месте.',
    lowerSeen||l.route?[]:[cast('lights','look-lower','Посмотреть с настила',lightsOpen?'':lightsWhen)],'map');
  const upperButtons=!upperSeen&&!l.route?[cast('lights','look-upper','Сравнить с верхнего берега',lightsOpen?'':lightsWhen)]:
    upperSeen&&lowerSeen&&!l.revealed?[cast('lights','astral','Астрал · проявить крепления',magic('astral')),
      ...(active==='owl'?[cast('lights','owl','Попросить сову проявить крепления')]:[])]:[];
  const upper=row('view-upper','Верхний берег',
    l.revealed?'У старой арки два фонаря на сваях: один с кольцом, другой с зарубкой. Над водой нет опоры.':
      upperSeen?'Теперь видно: огонёк без сваи меняет место вместе с наблюдателем. Сравни оба берега и прояви крепления Астралом.':
        'С верхнего берега видно, какой огонёк держится на опоре. Сравни с видом от моста.',
    upperButtons,'astral_lens');
  const lantern=(k,title,mark)=>row('lantern-'+k,title,l.lanterns.includes(k)?'Фонарь держит створ.':
    !l.revealed?'Сначала прояви опоры с верхнего берега.':'На опоре видна метка. Направь луч к '+mark+'.',
    l.revealed&&!l.lanterns.includes(k)&&!l.route?[
      cast('lights','align-'+k,'Телекинез · к '+mark,magic('telekinesis')),
      cast('lights','miss-'+k,'К блику на воде',magic('telekinesis')),
    ]:[],'ember');
  const ready=l.lanterns.length===2;
  const channel=row('channel','Безопасный створ',l.route==='safe'?
    l.paid?'Воск уже держит метки на сваях. Лодки идут мимо отмели.':'Травница оставила на доске заказ на воск.':
    l.route==='niche'?'Ты уже взял астральную пыль из ниши вместо оплаты.':ready?
      'Отсюда видно весь проход. Если отметишь безопасный канал, травница закажет воск. Альтернатива — заглянуть в боковую нишу.':
      'Пройти по мосткам можно после выравнивания двух фонарей.',
    ready&&!l.route?[cast('lights','safe','Показать травнице створ')]:[],'drop');
  const niche=row('niche','Сухая ниша',l.route==='niche'?'Астральная пыль уже у тебя.':l.route==='safe'?'Ты выбрал помочь травнице.':
    ready?'В камне за мостками осела астральная пыль. Можно забрать одну порцию вместо платы за болотный заказ.':
    'Боковая ниша откроется после выравнивания фонарей.',
    ready&&!l.route?[cast('lights','niche','Собрать астральную пыль',slot||(room<1?'Нет места для пыли.':''))]:[],'dust');
  const traced=r.basket==='traced',pulled=r.basket==='retrieved';
  const current=row('basket-current','След течения',pulled?
    'Среди сухих завязок остался пригодный для посева стебель. Верни корзину целиком или посади стебель вместо платы за болотный заказ.':
    traced?'Капель увидел, что корзину держит обратное течение. Обойди протоку к причальному кольцу.':
      r.basket?'Корзина снова у травницы.':'На воде покачивается оборванная перевязь. Капель может показать, куда унесло корзину.',
    pulled?[cast('basket','return','Вернуть корзину'),
      cast('basket','sow','Посадить стебель из корзины',slot||(l.route==='safe'&&!l.paid?'Травница уже ждёт воск.':
        !r.owned.plot?'Для стебля нужен камышовый садок.':r.crop?'В садке уже есть посадка.':''))]:
      r.basket?[]:[cast('basket','trace','Капель · проследить течение',!basketOpen?basketWhen:active!=='kapel'?'Выбери Капель активным.':'')],'drop');
  const ring=row('basket-ring','Причальное кольцо',traced?
    'Корзина цепляется за камыш. Подтяни её к кольцу, не тащи через заросли.':
    pulled?'Корзина у настила. Вернись к травнице у зарубок.':'Сначала найди обратное течение вместе с Капелем.',
    traced?[cast('basket','pull','Телекинез · подтянуть корзину',magic('telekinesis'))]:[],'bundle');
  return [
    section('view-lower','Ложный створ','Болотная пристань · нижний настил',[lower,...(!access&&active==='hare'
      ?[row('hare','Туманный заяц · следы на настиле',lightsOpen?'Свежий след ведёт к настилу и обрывается у воды. Оглянись с двух берегов.':lightsWhen,[],'map')]:[])]),
    section('view-upper','Ложный створ','Болотная пристань · верхний берег',[upper]),
    section('lantern-ring','Фонарь с кольцом','Болотная пристань · первая опора',[lantern('ring','Кольцо','свае с петлёй')]),
    section('lantern-notch','Фонарь с зарубкой','Болотная пристань · вторая опора',[lantern('notch','Зарубка','плоской свае')]),
    section('channel','Безопасный канал','Болотная пристань · за мостками',[channel]),
    section('niche','Сухая ниша','Болотная пристань · за мостками',[niche]),
    section('false-light','Огонёк без опоры','Болотная пристань · над водой',[
      row('glow','На воде нет крепления','С этого берега видишь огонёк, а с другого он уже над другой кувшинкой.')]),
    section('basket-current','Унесённая корзина','Болотная пристань · у зарубок',[current,...(!access&&active==='hare'&&!r.basket
      ?[row('hare','Туманный заяц · след у зарубок',basketOpen?'Заяц заметил свежий след на мокрых досках у зарубок. Для течения понадобится своё средство.':basketWhen,[],'map')]:[])]),
    section('basket-ring','Унесённая корзина','Болотная пристань · причальное кольцо',[ring]),
    section('keeper','Помощница Устинья','Болотная пристань',[
      row('keeper','Камыш на зиму','«Молодой камыш не любит резкого течения. Старые короба укрывают его, пока он не пустит корни».')]),
  ];
}

function buildRegionView(s,now,g) {
  if(Number.isSafeInteger(now)&&now>s.now) {
    const future=tradeAt(s,now);
    const e=expansion(future);
    s={...(e?.regional||e?.forestRegion||e?.swampRegion?regionAt(future,now):future),now};
  } else now=s.now;
  const e=expansion(s),t=e?.trade,r=g.state(s,now),forest=g.id==='forest',swamp=g.id==='swamp';
  const unlocked=g.open(s),atRegion=e?.scene===g.id;
  const access=!unlocked?g.progress:!atRegion?'Вернись '+g.go+'.':'';
  const used=sum(r.stock),limit=capacity(r),bagFree=storageStatus(s).bagFree||0,room=limit-used+bagFree;
  const nextMs=regionalCustomerMs(g.id,s,r,t),shiftMs=(t?.resetAt??cycleEnd(s,now,g))-now;
  const built=Object.keys(g.buildings).filter(k=>r.owned[k]).length;
  const summary=unlocked?'Построено: '+built+'/3 · заказов выполнено: '+r.orders:'Путь к подворью пока закрыт.';
  const windows=swamp?swampEventWindows(s,r,now):null;
  const local=forest?{atForest:atRegion,irrigationOpen:unlocked&&forestIrrigationOpen(r),seedsOpen:unlocked&&forestSeedsOpen(r)}:
    swamp?{atSwamp:atRegion,...windows,lightsOpen:unlocked&&windows.lightsOpen,basketOpen:unlocked&&windows.basketOpen}:{atRoad:atRegion};
  return {...r,...local,unlocked,atRegion,capacity:limit,used,demand:t?.demand??demand,nextMs,shiftMs,summary,
    offers:offers(s,r,g,access),
    sections:[
      section('house',g.title,r.owned.house?'Внутри отдельный котёл и кладовая.':g.houseText,[]),
      brewSection(s,r,g,now,access,room),stockSection(s,r,g,now,access,bagFree),
      plotSection(s,r,g,now,access,room),stallSection(s,r,g,t,access,room,nextMs),
      ...(forest?[plotSection(s,r,g,now,access,room,'plot2'),forestContractSection(s,r,g,t,access,now),
        ...forestEvents(s,r,g,access,room)]:swamp?[swampContractSection(s,r,g,t,access,now),
        ...swampEvents(s,r,g,access,room,windows)]:[contractSection(s,r,t,access,now), ...events(s,r,access)]),
    ]};
}
export const regionView=(s,now=s.now)=>buildRegionView(s,now,regions.road);
export const forestView=(s,now=s.now)=>buildRegionView(s,now,regions.forest);
export const swampView=(s,now=s.now)=>buildRegionView(s,now,regions.swamp);

function findButton(view,a) {
  const equal=b=>['type','id','item','choice','orderId','target'].every(k=>b.action[k]===a[k]);
  if(a.type==='REGION_BUY')return view.offers.find(o=>o.id===a.id)?.buttons.find(equal);
  for(const section of view.sections)for(const row of section.rows) {
    const b=row.buttons.find(equal);
    if(b)return b;
  }
}
export function applyRegion(s,a,ok,fail) {
  const e=expansion(s),now=s.now;
  const g=a.target===undefined?regions.road:a.target==='forest'?regions.forest:a.target==='swamp'?regions.swamp:null;
  if(!g||!g.open(s)||e.scene!==g.id)return fail(g?.id==='forest'?'Вернись на лесную поляну после оживления дуба.':
    g?.id==='swamp'?'Пристань откроется после спасения лунной совы. Нужно подойти на болотах.':'Вернись на восстановленный тракт.');
  if(a.type==='REGION_SERVE')return serveRegional(g.id,s,a,ok,fail);
  const view=buildRegionView(s,now,g),btn=findButton(view,a);
  if(!btn||btn.disabled)return fail(btn?.hint||'Действие больше недоступно.');
  const forest=g.id==='forest',swamp=g.id==='swamp',current=g.state(s),t=regionalLedger(s,g.id),{type,id,item,choice}=a;
  const r={...current,stock:{...current.stock},shelf:{...current.shelf},owned:{...current.owned}};
  let coins=s.coins,sapphires=s.sapphires,xp=s.xp;
  const inventory={...s.inventory},bag=storageStatus(s),space=bag.bagFree;
  function take(key,n) {
    const local=Math.min(n,count(r.stock,key));
    if(local) {
      r.stock[key]-=local;
      if(!r.stock[key])delete r.stock[key];
    }
    if(local<n)add(inventory,key,local-n);
  }
  function pay(needs) {for(const [key,n] of Object.entries(needs))take(key,n);}
  function give(key,n) {
    const personal=Math.min(Math.max(0,bag.bagLimit-sum(inventory)),n);
    if(personal)add(inventory,key,personal);
    if(n>personal)add(r.stock,key,n-personal);
    return n>personal?' В кладовую: '+(n-personal)+'.':'';
  }
  function finish(msg) {
    if(r.duty&&r.nextAt&&r.nextAt<now)r.nextAt=now;
    if(r.trailerItem&&!count(r.stock,r.trailerItem))delete r.trailerItem;
    return ok('free',msg,{coins,sapphires,xp,inventory,free:{...s.free,expansion:{...e,[g.key]:r,trade:t}}});
  }
  switch(type) {
    case 'REGION_BUY':{
      const u=view.offers.find(o=>o.id===id);
      pay(u.materials);
      if(u.currency==='coin')coins-=u.price;
      else sapphires-=u.price;
      r.owned[id]=true;
      if(u.baseId)r.owned[u.baseId]=true;
      if(id==='seller') {r.duty=true;if(sum(r.shelf))r.nextAt=now+visitor;}
      return finish(u.title+' · −'+u.price+(u.currency==='coin'?' монет.':' сапфиров.'));
    }
    case 'REGION_PLANT':{
      take(g.plant,1);
      const assisted=choice==='help';
      r[cropKey(id)]={at:now+growMs(r,g)*(assisted?2:1),n:assisted?3:g.yield||2,assisted};
      return finish(assisted?g.gardener+' взяла семена на два посева.':
        forest?'Живой корень посажен.':swamp?'Камыш посажен.':'Мята посажена.');
    }
    case 'REGION_ASSIGN':{
      take(g.plant,1);r.plantQueue=true;
      return finish('Устинья отложила стебель. После ручного сбора она посеет его сама.');
    }
    case 'REGION_HARVEST':{
      const key=cropKey(id),crop=r[key];
      const extra=!!(r.bonusWater&&!crop.assisted);
      const n=crop.n+Number(extra);r[key]=null;r.harvests++;
      if(extra)r.bonusWater=false;
      const sow=swamp&&r.plantQueue;
      if(sow){r.crop={at:now+growMs(r,g),n:g.yield,assisted:true}; r.plantQueue=false;}
      return finish(name(g.plant)+' +'+n+'.'+give(g.plant,n)+(sow?' Устинья засадила освободившийся ряд.':''));
    }
    case 'REGION_BREW':{
      pay(recipeNeeds(r,g));
      if(g.id==='road')r.dryResin=false;
      r.brew={at:now+brewMs(r,g)};
      return finish(g.recipe.title+' варится. Можно уйти.');
    }
    case 'REGION_COLLECT':
      r.brew=null;r.brewed++;
      return finish(g.recipe.title+' +1.'+give(g.recipe.product,1));
    case 'REGION_PROCESS':
      take('forestroot',1);
      return finish('Порошок живого корня +'+millOutput(s)+'.'+give('rootpowder',millOutput(s)));
    case 'REGION_RESERVE':
    case 'REGION_RELEASE':
    case 'REGION_DISPATCH':{
      const crate={...r.crates[id]};
      r.crates={...r.crates,[id]:crate};
      if(type==='REGION_RESERVE'){
        take(item,1);
        add(crate,item,1);
        return finish('Отложено в ящик: '+name(item)+'.');
      }
      const n=type==='REGION_DISPATCH'?crate[item]:1;
      crate[item]-=n;
      if(!crate[item])delete crate[item];
      if(type==='REGION_DISPATCH'){
        r.cargo={item,n,at:now+120000};
        return finish('Рейс с пристани: '+name(item)+' × '+n+'.');
      }
      add(r.stock,item,n);
      return finish('В кладовую: '+name(item)+'.');
    }
    case 'REGION_DEPOSIT':{
      const n=choice==='all'?Math.min(inventory[item],view.capacity-view.used):1;
      inventory[item]-=n;add(r.stock,item,n);
      return finish('В кладовую: '+name(item)+' × '+n+'.');
    }
    case 'REGION_TRAILER':
      if(choice==='on')r.trailerItem=item;
      else delete r.trailerItem;
      return finish(choice==='on'?'Выбери основной груз для Федота.':'Прицеп свободен.');
    case 'REGION_SHIP':
    case 'REGION_WITHDRAW':{
      const freight=type==='REGION_SHIP';
      const n=choice==='all'?Math.min(freight?4:space,r.stock[item]):1;
      take(item,n);
      if(freight) {
        r.cargo={item,n,at:now+120000};
        if(id) {
          // findButton already required the selected distinct stock key.
          const countInTrailer=Math.min(2,r.stock[id]);
          take(id,countInTrailer);
          r.cargo.trailer={item:id,n:countInTrailer};
          delete r.trailerItem;
        }
      }
      else add(inventory,item,n);
      return finish((freight?'Федот в пути: ':'В сумку: ')+name(item)+' × '+n+(freight?trailerLine(r.cargo.trailer):'')+'.');
    }
    case 'REGION_STOCK':{
      const n=choice==='all'?Math.min(both(s,r,item),shelfCapacity(r)-sum(r.shelf)):1;
      if(!sum(r.shelf))r.nextAt=now+visitor;
      take(item,n);add(r.shelf,item,n);
      return finish('На витрине: '+name(item)+' × '+n+'.');
    }
    case 'REGION_UNSTOCK':{
      const n=r.shelf[item];delete r.shelf[item];
      if(!sum(r.shelf))r.nextAt=0;
      return finish('Снято с витрины: '+n+'.'+give(item,n));
    }
    case 'REGION_PRICE':
      r.price=choice;
      return finish('Цена изменена. Спрос прежний.');
    case 'REGION_DUTY':
      r.duty=choice==='on';if(sum(r.shelf))r.nextAt=now+visitor;
      return finish(r.duty?g.seller+' вышел на смену.':'Теперь торгуешь лично.');
    case 'REGION_ACCEPT':{
      const q=forest?forestOrder(s,r,now):swamp?swampOrder(s,r,now):contracts(s,r,now).find(q=>q.id===id);
      t.contracts[id]=q;
      return finish('Принят заказ «'+q.title+'». Товар спишется при сдаче.');
    }
    case 'REGION_CANCEL':
      delete t.contracts[id];
      return finish('Заказ снят. Запасы не менялись.');
    case 'REGION_DELIVER':{
      const q=t.contracts[id];
      const reserved=Math.min(r.crates?.local?.[q.item]||0,q.n);
      if(reserved){
        const local={...r.crates.local};
        local[q.item]-=reserved;
        if(!local[q.item])delete local[q.item];
        r.crates={...r.crates,local};
      }
      if(q.n>reserved)take(q.item,q.n-reserved);
      if(q.event==='irrigation'){r.irrigation='paid';r.irrigationAt=t.resetAt;}
      else if(q.event==='channel')r.lights={...r.lights,paid:true,finishAt:t.resetAt};
      else if(q.event)r.settledAt=t.resetAt;
      deliverRegionalOrder(t,id,now);coins+=q.net;r.orders++;
      xp+=q.xp||0;
      return finish('+'+q.net+' монет'+(q.xp?' · +'+q.xp+' опыта':'')+'. '+q.thanks);
    }
    case 'REGION_EVENT':
      if(swamp&&id==='lights'){
        const l={...r.lights};
        if(choice==='look-lower'||choice==='look-upper'){
          l.views=[...l.views,choice.slice(5)];r.lights=l;
          return finish(choice==='look-lower'?'У одной сваи есть петля. Третий огонёк не держится на месте.':
            'С другого берега видно: ложный огонёк перескочил, а оба настоящих остались над сваями.');
        }
        if(choice==='astral'||choice==='owl'){
          l.revealed=true;r.lights=l;
          return finish('В тумане проступили две настоящие опоры: у кольца петля, у зарубки плоская свая.');
        }
        if(choice==='miss-ring'||choice==='miss-notch')return fail('Луч ушёл в воду, а опора по-прежнему в тени. Попробуй направить к метке.');
        if(choice==='align-ring'||choice==='align-notch'){
          l.lanterns=[...l.lanterns,choice.slice(6)];r.lights=l;
          if(l.lanterns.length===2){
            r.boards=true; return finish('Оба луча встретились. На верхнем берегу открылся сухой настил к островку.');
          }
          return finish('Луч держится на метке. Теперь видно второй фонарь.');
        }
        if(choice==='safe'){
          l.route='safe';r.lights=l;
          return finish('Травница запомнила безопасный створ и оставила заказ на воск.');
        }
        if(choice==='niche'){
          l.route='niche';l.finishAt=t.resetAt;r.lights=l;
          t.delivered[SWAMP_ORDER]=marketQuota(s,now,g.id);
          return finish('Астральная пыль +1 вместо платы за болотный заказ.'+give('astraldust',1));
        }
        return fail('Выбери другое действие у фонаря.');
      }
      if(swamp&&id==='basket'){
        if(choice==='trace'){r.basket='traced';return finish('Капель заметил обратную струю. Иди вниз по правому берегу к причальному кольцу.');}
        if(choice==='pull'){r.basket='retrieved';return finish('Корзина у настила. Возвращайся к зарубкам.');}
        r.basket=choice==='sow'?'sown':'returned';r.basketAt=t.resetAt;
        if(choice==='sow'){
          t.delivered[SWAMP_ORDER]=marketQuota(s,now,g.id);
          r.crop={at:now+growMs(r,g),n:g.yield,assisted:true};
          return finish('Стебель из корзины посажен. Урожай будет через '+clock(growMs(r,g))+'.');
        }
        return finish('Травница затянула новую перевязь. «Спасибо. В следующий раз привяжу потуже».');
      }
      if(forest&&id==='irrigation'){
        const next={look:'seen',life:'roots',veresk:'roots',lever:'lifted',private:'private',public:'public'};
        if(!Object.hasOwn(next,choice))return fail('Эта часть шлюза не меняется.');
        r.irrigation=next[choice];
        if(choice==='private'){
          r.bonusWater=true;r.irrigationAt=t.resetAt;
          t.delivered[FOREST_ORDER]=marketQuota(s,now,g.id);
        }
        return finish({
          look:'Мокрая дорожка приводит к корням под заслонкой.',
          life:'Корни разжались. Рычаг шлюза теперь можно поднять.',
          veresk:'Вереск разнял живые корни и поднял голову. Рычаг свободен.',
          lever:'Вода поднялась к развилке. Выбери отвод.',
          private:'Вода ушла к твоей грядке. Следующий ручной сбор принесёт ещё один живой корень.',
          public:'Саженцы снова получают воду. Лукерья оставила на доске заказ на лак.',
        }[choice]);
      }
      if(forest&&id==='seeds'){
        const next={look:'seen',bell:'identified',life:'restored',take:'take',leave:'leave'};
        if(!Object.hasOwn(next,choice))return fail('Светлячки летят мимо.');
        r.seeds=next[choice];
        if(choice==='take'||choice==='leave')r.seedsAt=t.resetAt;
        if(choice==='take'){
          t.delivered[FOREST_ORDER]=marketQuota(s,now,g.id);
          return finish('Серебряная пыльца +1 вместо лесного заказа.'+give('pollen',1));
        }
        if(choice==='leave')r.seedLegacy=true;
        return finish({look:'Огоньки кружат у поникшего цветка.',bell:'Под бледной чашечкой собрались светлячки.',
          life:'Колокольчик раскрылся.',leave:'Колокольчик продолжит цвести.'}[choice]);
      }
      if(id==='caravan') {
        r.caravan=choice==='look'?'seen':choice;
        return finish(choice==='look'?'Корни оплели ось. Куда направить обоз?':
          choice==='city'?'Обоз двинулся в город. На доске ждут три настоя.':'Обоз ночует во дворе. На доске заказ на масло.');
      }
      if(choice==='raise') {r.rain='raised';return finish('Ящики под навесом. Осталось уберечь груз от сырости.');}
      if(choice==='wax')take('reedwax',1);
      r.rain='done';r.dryResin=true;
      return finish('Груз спасён. Для следующей варки масла на тракте смола уже есть.');
    default:return fail('Действие недоступно.');
  }
}
