// The tract is an optional physical workshop, not a second estate save.
// Timers and all prices are derived from accepted journal events. No screen
// state, coordinates, money, quantities or rewards are imported from the UI.
import { storageStatus } from './expansionInventory.js';
import { freeItems } from './freeEconomy.js';
import { artisanFormula, artisanLock } from './recipeGrowth.js';
import { TRADE_TERMS, marketStart, regionalLedger, deliverRegionalOrder, roadQuote, roadCustomerMs,
  serveRoad, tradeAt } from './lateEconomy.js';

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
const growMs = r => r.owned.glass ? 127500 : 150000;
const oil = artisanFormula('MINTOIL');
const oilNeeds = r => r.dryResin ? {...oil.needs,resin:0} : oil.needs;
const brewMs = r => Math.round(oil.seconds*1000*(r.owned.hearth?0.9:1));
const quota = (s,now) => Math.floor((now-marketStart(s))/shift);
const both = (s,r,item) => count(s.inventory,item)+count(r.stock,item);
const lack = (s,r,needs) => {
  const miss=Object.entries(needs).find(([id,n])=>both(s,r,id)<n);
  return miss?'Не хватает: '+name(miss[0])+' × '+(miss[1]-both(s,r,miss[0]))+'.':'';
};
const empty = () => ({
  owned:{},stock:{},crop:null,brew:null,cargo:null,harvests:0,brewed:0,shipments:0,
  price:'normal',shelf:{},duty:false,nextAt:0,sold:0,net:0,commission:0,last:null,
  caravan:null,rain:null,settledAt:0,orders:0,dryResin:false,
});

// A started encounter, open reservation, or cart mid-rescue never times out.
// Only a paid (not cancelled) encounter may be replaced in the next shift.
export function regionalState(s,now=s.now) {
  const r=expansion(s)?.regional;
  if(!r)return empty();
  if(r.settledAt&&now>=r.settledAt&&r.rain!=='raised')
    return {...r,caravan:null,rain:null,settledAt:0};
  return r;
}

// One paid-for trip, not a farm. Goods in transit are outside both stock
// counts and wait on the wagon if the owner fills the main chest meanwhile.
export function regionAt(s,now) {
  const e=expansion(s),r=regionalState(s,now);
  let storage=e.storage,regional=r;
  if(r.cargo&&r.cargo.at<=now) {
    const {item,n}=r.cargo,st=storageStatus(s);
    if(st.chestReady&&st.chestUsed+n<=st.chestLimit) {
      const chest={...storage.chest}; add(chest,item,n);
      storage={...storage,chest};
      regional={...r,cargo:null,shipments:r.shipments+1};
    }
  }
  if(regional===e.regional)return s;
  return {...s,free:{...s.free,expansion:{...e,regional,storage}}};
}

const command=(suffix,props={})=>({type:'REGION_'+suffix,...props});
const button=(label,action,hint='',selected=false)=>({label,action,hint,disabled:!!hint,selected});
const row=(id,title,text,buttons=[],icon='bundle')=>({id,title,text,buttons,icon});
const section=(id,title,text,rows)=>({id,title,text,rows});
const projects=[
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
const buildings={house:'путевой дом',plot:'мятную грядку',stall:'лавку у тракта'};
const staff=['seller','gardener','courier'];
function offers(s,r,access) {
  const e=expansion(s);
  return projects.map(([id,title,price,group,icon,effect,materials={},baseId])=>{
    const owned=!!r.owned[id],currency=baseId?'sapphire':'coin';
    const replacedBy=owned&&projects.find(p=>p[7]===id&&r.owned[p[0]])?.[0]||null;
    const exclusive=!!(baseId&&!owned&&r.owned[baseId]);
    const funds=baseId?s.sapphires:s.coins;
    const supply=Object.entries(materials).map(([k,n])=>name(k)+' × '+n).join(', ');
    const reason=owned?'Уже куплено.':exclusive?'Уже есть обычный вариант. Эффекты не складываются.':
      id!==group&&!r.owned[group]?'Сначала построй '+buildings[group]+'.':
      id==='seller'&&!r.sold?'Лично продай первый флакон на тракте.':
      id==='gardener'&&!r.harvests?'Сначала собери мяту со своей грядки.':
      id==='courier'&&!e?.late?.station?.done?'Помоги Прохору на станции.':
      id==='courier'&&!r.orders?'Сдай первый заказ у постоялого двора.':
      access||(funds<price?'Не хватает '+(baseId?'сапфиров: ':'монет: ')+(price-funds)+'.':'')||lack(s,r,materials);
    const action=command('BUY',{id});
    return {id,title,price,group,icon,effect,day:id==='courier'?7:5,materials,baseId:baseId||null,
      credit:0,currency,owned,replacedBy,exclusive,available:!reason,reason,action,
      text:effect+(supply?' Материал: '+supply+'.':''),
      buttons:[button(owned?'Уже куплено':staff.includes(id)?'Нанять':id===group?'Построить':'Купить',action,reason)]};
  });
}
function brewSection(s,r,now,access,room) {
  const batch=r.brew,wait=batch?batch.at-now:0;
  const lock=access||(!r.owned.house?'Поставь путевой дом.':batch?
    wait>0?'Масло ещё варится.':room<1?'Нет места в сумке и кладовой.':'':artisanLock(s,'MINTOIL')||lack(s,r,oilNeeds(r)));
  const recipe=Object.keys(oil.needs).map(k=>k==='resin'&&r.dryResin?'Смолу дал возница':name(k)+' '+both(s,r,k)+'/1').join(' · ');
  const info=batch?wait>0?'Осталось '+clock(wait)+'. Можно уйти и вернуться.':'Котёл остыл, масло можно разлить.':
    recipe+'. Сначала берём из кладовой, затем из сумки.';
  return section('brew','Дорожный котёл','Одного флакона масла хватит на все фонари двора.',[
    row('mintoil','Мятное масло',info,[button(batch?'Забрать масло':'Сварить · '+clock(brewMs(r)),
      command(batch?'COLLECT':'BREW'),lock)],oil.icon)]);
}
function plotSection(s,r,now,access,room) {
  const crop=r.crop,wait=crop?crop.at-now:0;
  const lock=access||(!r.owned.plot?'Устрой мятную грядку.':crop?
    wait>0?'Мята ещё растёт.':room<crop.n?'Освободи места для всего урожая: '+crop.n+'.':'':
    !both(s,r,'mistmint')?'Найди туманную мяту за переправой.':'');
  const buttons=[button(crop?'Собрать × '+crop.n:'Посадить · '+clock(growMs(r)),command(crop?'HARVEST':'PLANT'),lock)];
  if(!crop&&r.owned.gardener)buttons.push(button('Дарья · два посева',command('PLANT',{choice:'help'}),lock));
  return section('plot','Мятная грядка','Туманная мята идёт на масло или эссенцию росы.',[
    row('mistmint',crop?(crop.assisted?'Дарья · ':'')+clock(wait):'Веточек: '+both(s,r,'mistmint'),
      crop?'Урожай: '+crop.n+'. Срывай вручную.':'Одна веточка → две. Поливать не нужно.'+
        (r.owned.gardener?' Дарья пересадит одну: получишь три за '+clock(growMs(r)*2)+'.':''),
      buttons,'frost_herb')]);
}
function stockSection(s,r,now,access,bagFree) {
  const free=capacity(r)-sum(r.stock),rows=[];
  const lock=access||(!r.owned.house?'Нужен путевой дом.':'');
  if(r.cargo)rows.push(row('cargo','Федот · '+name(r.cargo.item)+' × '+r.cargo.n,
    r.cargo.at>now?'До усадьбы: '+clock(r.cargo.at-now)+'.':'Федот ждёт у дома. Освободи место в сундуке.'));
  const keys=new Set([...Object.keys(r.stock),...Object.keys(s.inventory)]);
  for(const item of keys) {
    const held=count(r.stock,item),bag=count(s.inventory,item);
    if(!held&&!bag)continue;
    const buttons=[];
    const transfer=(op,label,max,hint)=>{
      buttons.push(button(label+' 1',command(op,{item,choice:'one'}),lock||hint));
      if(max>1)buttons.push(button(label+' '+max,command(op,{item,choice:'all'}),lock||hint));
    };
    if(held)transfer('WITHDRAW','Забрать',Math.min(bagFree,held),!bagFree?'Сумка полна.':'');
    if(bag)transfer('DEPOSIT','Оставить',Math.min(free,bag),!free?'Кладовая полна.':'');
    if(held&&r.owned.courier&&!r.cargo)
      transfer('SHIP','В усадьбу',Math.min(4,held),!storageStatus(s).chestReady?'Открой домашний сундук.':'');
    rows.push(row(item,name(item),'В кладовой: '+held+' · с собой: '+bag,buttons,icon(item)));
  }
  return section('stock','Кладовая · '+sum(r.stock)+'/'+capacity(r),
    'Запасы остаются на тракте. Сундук усадьбы отдельно.'+(r.owned.courier?' Посылка до 4 вещей, в пути 120 с.':''),rows);
}
function stallSection(s,r,t,access,room,nextMs) {
  const n=sum(r.shelf),limit=shelfCapacity(r),rows=[];
  const lock=access||(!r.owned.stall?'Сначала построй лавку.':!t?.opened?'Открой лавку Саввы в усадьбе.':'');
  const q=roadQuote(r);
  const title=!n?'Витрина пуста':t.demand<q.units?'Спрос исчерпан':!r.duty&&access?'Нет продавца':'К покупателю · '+clock(nextMs);
  const text=(r.duty?'Назар берёт 10% с продажи.':'Лично, только пока играешь на тракте.')+
    ' Тара 2. Спрос общий: '+(t?.demand??demand)+'/'+demand+'.';
  rows.push(row('price',title,text,['low','normal','high'].map(choice=>{
    const v=roadQuote(r,'potion',choice);
    return button(v.label+' '+v.gross,command('PRICE',{choice}),lock||(r.price===choice?'Выбрано.':''),r.price===choice);
  }),'bank'));
  if(r.owned.seller)rows.push(row('duty',r.duty?'Назар у прилавка':'Торгуешь лично','Отключить и вернуть продавца можно бесплатно.',
    [button(r.duty?'Торговать лично':'Позвать Назара',command('DUTY',{choice:r.duty?'off':'on'}),lock)],'bank'));
  for(const item of ['potion','tonic','mintoil']) {
    const held=count(r.shelf,item),have=both(s,r,item),max=Math.min(have,limit-n),u=roadQuote(r,item);
    const reason=lock||(!have?'Сначала свари.':!max?'Витрина полна.':'');
    const buttons=[button('Выставить 1',command('STOCK',{item,choice:'one'}),reason)];
    if(max>1)buttons.push(button('Выставить '+max,command('STOCK',{item,choice:'all'}),reason));
    if(held)buttons.push(button('Снять × '+held,command('UNSTOCK',{item}),lock||(room<held?'Нет места для снятых флаконов.':'')));
    rows.push(row(item,name(item)+' · '+held+' на полке','В запасе: '+have+'. Цена '+u.gross+' → +'+u.net+
      ' чистыми. Спрос: '+u.units+'.',buttons,icon(item)));
  }
  return section('stall','Витрина · '+n+'/'+limit,'Продано: '+r.sold+' · +'+r.net+' монет. '+(lock||''),rows);
}

const routed = r => r.caravan==='city'||r.caravan==='inn';
function contracts(s,r,now) {
  const late=expansion(s)?.late, index=quota(s,now);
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
    if(t?.delivered[id]===quota(s,now))return row(id,card.title+' · выполнен','Общее место уже использовано. Смена через '+clock(t.resetAt-now)+'.',[],icon(q.item));
    const lock=access||(Object.keys(t?.contracts||{}).length>=(t?.owned.desk?2:1)?'Освободи место в контрактах.':'');
    return row(id,q.title,q.client+': «'+q.text+'» '+detail,[button('Принять',command('ACCEPT',{id,orderId:q.orderId}),lock)],icon(q.item));
  });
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

export function regionView(s,now=s.now) {
  if(Number.isSafeInteger(now)&&now>s.now) {
    const future=tradeAt(s,now);
    s={...(expansion(future)?.regional?regionAt(future,now):future),now};
  } else now=s.now;
  const e=expansion(s),t=e?.trade,r=regionalState(s,now);
  const unlocked=!!e?.late?.road?.done,atRoad=e?.scene==='road';
  const access=!unlocked?'Восстанови тракт и открой Печать.':!atRoad?'Вернись на торговый тракт.':'';
  const used=sum(r.stock),limit=capacity(r),bagFree=storageStatus(s).bagFree||0,room=limit-used+bagFree;
  const nextMs=roadCustomerMs(s,r,t),shiftMs=(t?.resetAt??marketStart(s)+(quota(s,now)+1)*shift)-now;
  const built=Object.keys(buildings).filter(k=>r.owned[k]).length;
  const summary=unlocked?'Построено: '+built+'/3 · заказов выполнено: '+r.orders:'Путь к подворью пока закрыт.';
  return {...r,unlocked,atRoad,capacity:limit,used,demand:t?.demand??demand,nextMs,shiftMs,summary,
    offers:offers(s,r,access),
    sections:[
      section('house','Путевой дом',r.owned.house?'Внутри отдельный котёл и кладовая.':'Дом и свой котёл на торговом тракте.',[]),
      brewSection(s,r,now,access,room),stockSection(s,r,now,access,bagFree),
      plotSection(s,r,now,access,room),stallSection(s,r,t,access,room,nextMs),
      contractSection(s,r,t,access,now), ...events(s,r,access),
    ]};
}

function findButton(view,a) {
  const equal=b=>['type','id','item','choice','orderId'].every(k=>b.action[k]===a[k]);
  if(a.type==='REGION_BUY')return view.offers.find(o=>o.id===a.id)?.buttons.find(equal);
  for(const section of view.sections)for(const row of section.rows) {
    const b=row.buttons.find(equal);
    if(b)return b;
  }
}
export function applyRegion(s,a,ok,fail) {
  const e=expansion(s),now=s.now;
  if(!e?.late?.road?.done||e.scene!=='road')return fail('Вернись на восстановленный тракт.');
  if(a.type==='REGION_SERVE')return serveRoad(s,a,ok,fail);
  const view=regionView(s),btn=findButton(view,a);
  if(!btn||btn.disabled)return fail(btn?.hint||'Действие больше недоступно.');
  const current=regionalState(s),t=regionalLedger(s),{type,id,item,choice}=a;
  const r={...current,stock:{...current.stock},shelf:{...current.shelf},owned:{...current.owned}};
  let coins=s.coins,sapphires=s.sapphires;
  const inventory={...s.inventory},space=storageStatus(s).bagFree;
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
    const bag=Math.min(space,n);
    if(bag)add(inventory,key,bag);
    if(n>bag)add(r.stock,key,n-bag);
    return n>bag?' В кладовую: '+(n-bag)+'.':'';
  }
  function finish(msg) {
    if(r.duty&&r.nextAt&&r.nextAt<now)r.nextAt=now;
    return ok('free',msg,{coins,sapphires,inventory,free:{...s.free,expansion:{...e,regional:r,trade:t}}});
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
      take('mistmint',1);
      const assisted=choice==='help';
      r.crop={at:now+growMs(r)*(assisted?2:1),n:assisted?3:2,assisted};
      return finish(assisted?'Дарья приняла веточку на два посева.':'Мята посажена.');
    }
    case 'REGION_HARVEST':{
      const n=r.crop.n;r.crop=null;r.harvests++;
      return finish('Туманная мята +'+n+'.'+give('mistmint',n));
    }
    case 'REGION_BREW':{
      pay(oilNeeds(r));r.dryResin=false;r.brew={at:now+brewMs(r)};
      return finish('Мятное масло варится. Можно уйти.');
    }
    case 'REGION_COLLECT':
      r.brew=null;r.brewed++;
      return finish('Мятное масло +1.'+give('mintoil',1));
    case 'REGION_DEPOSIT':{
      const n=choice==='all'?Math.min(inventory[item],view.capacity-view.used):1;
      inventory[item]-=n;add(r.stock,item,n);
      return finish('В кладовую: '+name(item)+' × '+n+'.');
    }
    case 'REGION_SHIP':
    case 'REGION_WITHDRAW':{
      const freight=type==='REGION_SHIP';
      const n=choice==='all'?Math.min(freight?4:space,r.stock[item]):1;
      take(item,n);
      if(freight)r.cargo={item,n,at:now+120000};
      else add(inventory,item,n);
      return finish((freight?'Федот в пути: ':'В сумку: ')+name(item)+' × '+n+'.');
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
      return finish(r.duty?'Назар вышел на смену.':'Теперь торгуешь лично.');
    case 'REGION_ACCEPT':{
      const q=contracts(s,r,now).find(q=>q.id===id);
      t.contracts[id]=q;
      return finish('Принят заказ «'+q.title+'». Товар спишется при сдаче.');
    }
    case 'REGION_CANCEL':
      delete t.contracts[id];
      return finish('Заказ снят. Запасы не менялись.');
    case 'REGION_DELIVER':{
      const q=t.contracts[id];
      take(q.item,q.n);
      if(q.event)r.settledAt=t.resetAt;
      deliverRegionalOrder(t,id,now);coins+=q.net;r.orders++;
      return finish('+'+q.net+' монет. '+q.thanks);
    }
    case 'REGION_EVENT':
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
