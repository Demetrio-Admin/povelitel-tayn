// The same rules run in the browser and in economy-progress. No random or wall-clock input.
import {consumeHome,homeInventory} from './expansionInventory.js';
import {hasExpansionUpgrade as built} from './expansionEconomy.js';

const minute=60000;
export const regions=[
  // name, local product, trade ingredient, school, story milestone, guild dispute, apprentice
  ['Родная деревня','Мёд малиновки','herb','fire','Спаси малиновку','Инспектор запер деревенскую печь в ледяной скорлупе. Внутри осталась закваска Тихона.','Ася'],
  ['Древний лес','Янтарные семена','forestroot','life','Освободи Вереска','Гильдия собирает дань за воду. Разбуди корни, чтобы они пробились к роднику.','Радомир'],
  ['Болота','Лунный туман','marshreed','astral','Спаси лунную сову','На пристани подменили путевые огни. Призрачные лодки укажут настоящий путь.','Влада'],
  ['Торговый тракт','Поющая медь','resin','telekinesis','Восстанови тракт','На старой заставе опустили сразу два шлагбаума. Подними их, пока идёт обоз.','Ника'],
  ['Торговый городок','Часовое стекло','dust','fire','Заверши дело в городке','На документах мастеров проступили клейма Гильдии. Воск тает от слабого жара.','Яромир'],
  ['Северные земли','Полярный лёд','frost','fire','Три региона под твоей защитой','Северное сияние вмёрзло в башню. Освободи свет, сохранив стены.','Иней'],
  ['Подводный двор','Живая жемчужина','waterlily','life','Четыре региона под твоей защитой','Жемчужницы перестали дышать из-за гильдейской плотины. Оживи подводный сад.','Рута'],
  ['Парящие острова','Звёздная руда','rare','telekinesis','Пять регионов под твоей защитой','Старые якоря тянут острова к земле. Ослабь цепи и подними причал.','Альт'],
  ['Столица','Золотое перо','astraldust','astral','Шесть регионов под защитой и дело в городке','Совет предлагает вернуть тебе прежнюю печать. Покажи, что спрятано в её оттиске.','Элиза'],
];
export const schools={fire:'Огонь',telekinesis:'Телекинез',life:'Жизнь',astral:'Астрал'};
export const titles=['Хибара','Дом волшебника','Мастерская','Ведьмина усадьба','Магическое поместье','Магический замок','Академия','Великий орден','Магическая столица','Магическая империя'];
export const levels=[0,10,25,40,50,65,80,100];
export const specialties=['Изобилие','Мастерство','Хаос','Вечность'];
export const tierNames=['Сбор образцов','Первые ученики','Рунический обод','Тонкий огонь','Сдвоенные чары','Память воды','Звёздное стекло','Двойная перегонка','Живой металл','Дух котла'];
export const relics=['Медная малиновка','Сердце дуба','Зеркало совы','Крылатый ключ','Песочные часы','Полярная звезда','Око глубин','Компас ветров','Корона рассвета'];
export const itemNames={herb:'Лунная трава',forestroot:'Живой корень',marshreed:'Болотный камыш',resin:'Смола',dust:'Руническая пыль',frost:'Морозник',waterlily:'Кувшинка',rare:'Светящийся гриб',astraldust:'Астральная пыль',potion:'Целебный настой',feather:'Лёгкое перо',lantern:'Светящийся состав',tonic:'Хвойный тоник',balm:'Заживляющая мазь',mushroom:'Лесной гриб'};
export const sealOf=s=>s.seal||{bell:'',barrel:false,crate:false,shadow:'',trial:false,sample:false,rainAt:0,
  bonds:regions.map(()=>0),works:regions.map(()=>0),ready:regions.map(()=>0),stock:regions.map(()=>0),
  mastery:{fire:0,telekinesis:0,life:0,astral:0},art:0,spec:'',relics:[],best:0,week:-1,deliveries:0,cycle:0,variants:[],used:{},shift:0};
export const season=now=>Math.floor((now+5*3600000+3*86400000)/604800000);
const day=now=>Math.floor((now+5*3600000)/86400000);
export function dominion(s){
  const q=sealOf(s),e=s.free?.expansion;
  if(!e)return null;
  const count=q.bonds.filter(n=>n===100).length;
  const open=[true,!!e.forest.veresk,!!e.swamp.owl,!!e.late?.road.done,!!e.late?.town.done,count>=3,count>=4,count>=5,count>=6&&!!e.late?.town.done];
  const influence=q.bonds.map((n,i)=>open[i]?Math.max(10,n):0);
  const projects=Object.keys(e.economy.upgrades).filter(k=>built(s,k)).length+
    Object.values(s.free.upgrades).filter(Boolean).length+Object.values(e.trade?.owned||{}).filter(Boolean).length;
  const pts=influence.reduce((a,b)=>a+b,0), businesses=influence.filter(n=>n>=50).length;
  const students=influence.filter(n=>n>=80).length;
  const research=Object.values(q.mastery).reduce((a,b)=>a+b,0);
  const charters=Math.floor(q.deliveries/5);
  const value=charters*200+projects*100+pts*10+q.art*150+research*125+q.works.reduce((a,b)=>a+b,0)*90+q.relics.length*50+q.variants.length*75;
  const feats=[[!!s.potLevel,'Почини котёл'],[s.orders>0,'Выполни первый заказ'],[villageReady(s),openVillage(s)?'Улучши хозяйство или магию':'Разбей грядку'],
    [businesses>0,'Открой филиал'],[businesses>=2&&projects>=4,'2 филиала и 4 улучшения'],[students>=3,'Пригласи трёх учеников'],
    [count>=4,'Защити 4 региона'],[count>=6,'Защити 6 регионов'],[count===regions.length,'Защити все земли']];
  const stop=feats.findIndex(([ok])=>!ok),tier=stop<0?9:stop;
  return {charters,open,influence,pts,projects,businesses,students,tier,count,value,research,next:feats[tier]?.[1],title:titles[tier]};
}
export const paths={
 fire:['Удержать жар','Кузнечное пламя','Звезда горна'],
 telekinesis:['Двойной захват','Подъём груза','Парящий караван'],
 life:['Пение ростков','Память корней','Вечный сад'],
 astral:['Чтение следа','Голос теней','Глаз времени']
};
export function study(s,k){
  const q=sealOf(s),n=q.mastery[k],e=s.free.expansion,d=dominion(s);
  const task={
    fire:[!!q.bell,'Верни колокольчик Угольку'],
    telekinesis:[q.crate,'Сдвинь ящик у дома'],
    life:[e.forest.restored,'Восстанови древний дуб'],
    astral:[!!q.shadow,'Разгадай тайну тени']
  }[k];
  const price=(60+90*n)*(q.spec==='Мастерство'?.8:1);
  const reason=n>=3?'Все приёмы освоены':!s.magic[k]?'Сначала изучи школу':!task[0]?task[1]:
    n===0&&s.magic[k]<2?'Пройди испытание II ступени в гримуаре':
    n===1&&(!d.businesses||d.projects<3)?'Открой филиал и купи 3 улучшения':
    n===2&&(d.students<2||d.count<1)?'Два ученика и один регион под защитой':
    s.coins<price?'Накопи '+price+' монет':'';
  return {price,reason,title:paths[k][n],level:n+2};
}
export function localTask(s,i){
  const d=dominion(s),q=sealOf(s),n=d.influence[i],r=regions[i],k=r[3],inv=homeInventory(s);
  let title='',price=0,reason='',need={},note='',reward=0;
  if(!n)reason=r[4];
  if(n===10){
    title='Помочь жителям';note='Селяне ищут того, кому можно доверить припасы.';
    if(!i){if(!s.orders)reason='Выполни заказ на доске';else if(!q.bell)reason='Разгадай тайну дождя';}
    else need={[r[2]]:1};
  }
  if(n===25){title='Выкупить участок';price=30+i*20;note='Староста готов продать землю. Здесь можно будет открыть филиал.';if(i?!s.bed:!villageReady(s))reason=!i&&openVillage(s)?'Улучши хозяйство или магию':'Сначала разбей грядку дома';}
  if(n===40){title='Открыть филиал';price=45+25*i;need={resin:1};note='Участок твой. Оснасти мастерскую, чтобы начать местный промысел.';}
  if(n===50){title='Сорвать замысел Гильдии';note=r[5];if(!s.magic[k])reason='Нужна сила «'+schools[k]+'»';}
  if(n===65){title='Принять в ученики · '+r[6];price=60+30*i;note='После твоего вмешательства у Гильдии стало на одного ученика меньше. Подмастерье ускорит производство и возьмёт вторую смену.';if(!q.stock[i]&&(i!==0||!q.waxSale))reason='Забери первую партию филиала';}
  if(n===80){title='Поставить печать';note='Совет ждёт местную реликвию. Потребуется 2 ед. товара филиала и личное испытание.';if(q.stock[i]<2)reason='Нужно 2 ед. местной продукции';else if(i>0&&!q.mastery[k])reason='Освой первый приём школы «'+schools[k]+'»';}
  if(n===100){title='Под твоей защитой';note='Здесь действует Печать власти. Мастера предлагают тебе новые контракты.';reason='Покровительство получено';}
  if(!reason&&s.coins<price)reason='Не хватает '+(price-s.coins)+' монет';
  if(!reason)for(const id in need)if(!(inv[id]>=need[id]))reason='Нужно принести · '+itemNames[id];
  return {title,price,need,n,reason,note,next:levels[levels.indexOf(n)+1],reward};
}
// The marker belongs to the first SELECT. Old accounts must replay the
// original village payments byte-for-byte, even if they resume mid-quest.
export const openVillage=s=>s.history[0]?.id==='paths1';
export const villageReady=s=>!!s.bed||openVillage(s)&&
  ['hearth','sickle','mortar','fire','tk','pot'].some(id=>s.free?.upgrades[id]);
export const honeyPrice=s=>openVillage(s)?32:60;
export function yardWork(s){
  const q=sealOf(s),done=q.errands||{};
  const hot=s.magic.fire>=2,light=s.magic.telekinesis>=2;
  return {
    spark:{until:done.spark||0,pay:light?28:22,delay:150000},
    bloom:{until:done.bloom||0,pay:hot?20:14,delay:120000},
    herbs:{until:done.herbs||0,pay:18,delay:120000},
  };
}
export function swarmJob(s){
  const q=sealOf(s),n=q.bonds[0];
  if(!q.barrel||!villageReady(s)||![25,40].includes(n)||q.swarm==='paid')return null;
  const fee=n===25?75:45;
  if(!q.swarm&&s.coins>=fee&&homeInventory(s).resin)return null;
  return {fee:openVillage(s)?20:fee,spell:q.swarm==='warm'?'telekinesis':'fire'};
}
export function production(s,i){
  const q=sealOf(s),n=q.bonds[i],level=q.works[i],k=regions[i][3];
  const duration=Math.max(minute,(6+i)*minute-(n>=80?minute:0)-q.mastery[k]*30000-(built(s,'greenhouse')?30000:0));
  const pending=Math.max(0,q.ready[i]-s.now),amount=1+level+Number(n>=80);
  const price=75*(level+1)*(i+1);
  return {duration,pending,amount,price,level};
}
// A single compact replay per result. Three lamps, two mirrors, no real-time race.
// A torch wakes adjacent flowers. Redirect light with the mirrors instead.
export function garden(now,route=''){
  if(!/^[012ab]{0,14}$/.test(route))return null;
  const week=season(now), layout=week%3;
  let lit=0,woken=0,mirrors=0;
  for(const key of route){
    if(key==='a'||key==='b'){mirrors^=key==='a'?1:2;continue;}
    const j=(Number(key)+3-layout)%3;
    lit|=1<<j;
    if(j===1){lit|=mirrors&1?1:0;lit|=mirrors&2?4:0;}
    else woken|=1<<j;
  }
  const count=x=>[1,2,4].filter(i=>x&i).length;
  const all=lit===7,awake=count(woken),moves=route.length;
  return {week,lit,mirrors,layout,all,awake,moves,score:all?1000-awake*100-moves:0};
}
export function contract(s,i){
  const q=sealOf(s),c=q.deliveries,quantity=1+(c%3);
  const goods=['potion','tonic','balm','feather'],item=goods[(c+i)%goods.length];
  const pay=(c%5===4?50:0)+26+quantity*(9+i*2)+q.works[i]*4+q.mastery.fire*3+(built(s,'facade')?5:0);
  return {quantity,item,pay,number:c};
}
export const crestSummary=s=>{
  const d=dominion(s),q=sealOf(s);
  return {estate:d?.value||0,authority:d?.pts||0,academy:d?.students||0,magic:d?.research||0,
    collection:q.relics.length+q.variants.length,orders:q.deliveries,contest:q.best,week:q.week};
};

export function artPrice(s){return 35+sealOf(s).art*35}
export function supply(s){
  const q=sealOf(s);
  return !!q.bell&&(q.sample||built(s,'roof')&&s.now>=q.rainAt);
}
export function featherBatch(s){
  const q=sealOf(s);
  return ['FEATHER','feather',1+Number(q.art>=4)+Number(q.spec==='Изобилие'),{herb:1},Math.max(4,20-q.art-2*q.mastery.fire),0,0,0];
}
export function rainDelay(s){
  const q=sealOf(s);
  return (q.spec==='Вечность'?1:Math.max(2,8-Math.floor(q.art/2)-q.mastery.astral))*minute;
}
// The order stays the same on reload. The two ways of rescuing the
// bell give the swarm different paths across the flowers.
export function nectarPath(s){
  const q=sealOf(s),left=q.bell==='fire';
  return q.bonds[0]===80?(left?'2010':'0212'):(left?'102':'120');
}
export function trialFor(i){
  return [
    ['Замёрзшее зерно нужно сохранить живым. Что согреем первым?','Глиняные стенки','Сами зёрна',0],
    ['Колючий бурьян перехватывает всю воду. Куда направить её?','В крону','Под кору дуба',1],
    ['Поддельные лодки не оставляют отражений. За какой пойдём?','За рябью настоящих вёсел','За самым ярким светом',0],
    ['Ворота сомкнутся, стоит отпустить одну створку.','Сначала левая','Удержать обе одновременно',1],
    ['Под воском хрупкая бумага.','Вспышка огня','Прогреть нож для печати',1],
    ['Между льдинами слышен звон воздуха.','Нагреть шов','Раскалить всю башню',0],
    ['Глубинный цветок боится солнца.','Поднять на поверхность','Разбудить под водой',1],
    ['Причал уносит ветром.','Закрепить трос, затем поднять','Отпустить трос',0],
    ['Воскресить навязанную печать или оставить свой знак?','Вернуть клеймо Совета','Отпустить прошлое',1]
  ][i];
}
export const fieldEvents=[
 ['Крылатый урожай','Плоды рвутся в небо. Лови их до полудня.','telekinesis','herb','Подхватить корзину'],
 ['Чёрный иней','Цветы замерзают даже под стеклом.','fire','mushroom','Согреть землю'],
 ['Шёпот под корой','Старые деревья зовут на помощь.','life','resin','Оживить ветви'],
 ['Потерянные имена','С вывесок пропадают буквы.','astral','dust','Прочесть след']
];
export function phenomenon(s){
  const q=sealOf(s),pool=fieldEvents.filter(x=>s.magic[x[2]]),idx=(day(s.now)+q.cycle+q.shift)%pool.length;
  return {facts:pool[idx],ready:!q.nextEvent||s.now>=q.nextEvent};
}
export function applySeal(s,a,ok,fail){
  const e=s.free?.expansion;
  if(!e||s.stage!=='free')return fail('Сначала спаси малиновку.');
  const q=sealOf(s),d=dominion(s),now=s.now;
  const finish=(message,patch,extra={})=>ok('free',message,{...extra,seal:{...q,...patch}});
  const no=()=>fail('Это действие пока недоступно.');
  const set=(arr,i,n)=>arr.map((v,j)=>j===i?n:v);
  const spend=(needs,patch,msg,coins=0)=>{
    const taken=consumeHome(s,needs);
    if(!taken||s.coins+coins<0)return fail('Не хватает материалов или монет.');
    return finish(msg,patch,{...taken,coins:s.coins+coins});
  };
  if(a.id==='garden'){
    const g=garden(now,a.choice);
    if(!g?.all||a.step!==String(g.week)||g.score<=(q.week===g.week?q.best:0))return no();
    return finish('Рекорд недели · '+g.score,{week:g.week,best:g.score});
  }
  if(e.scene)return fail('Для этого вернись в родную деревню.');
  if(a.id==='bell'&&!q.bell&&['fire','telekinesis'].includes(a.spell)&&s.magic[a.spell]){
    return finish('Колокольчик спасён. Пробный флакон у тебя.',{bell:a.spell,trial:true,sample:true});
  }
  // Last deadline identifies the round. Both spark destinations share it.
  if(a.id==='errand'&&openVillage(s)){
    const id=a.target;
    if(!['spark','bloom','herbs'].includes(id))return no();
    const job=yardWork(s)[id];
    if(job.until>now||a.step!==String(job.until))return no();
    const patch={errands:{...q.errands,[id]:now+job.delay}};
    if(id==='spark')patch.lanternWish=a.choice;
    if(id==='herbs'){
      if(a.item!=='herb')return no();
      return spend({herb:2},patch,'Травы для Веды · +18 монет',job.pay);
    }
    const flower=id==='bloom',spell=flower?'fire':'telekinesis';
    if(a.spell!==spell||!s.magic[spell])return no();
    if(!flower&&a.choice==='resin')
      return finish('Искра пробудила цветок. +1 смола и 9 монет',patch,
        {coins:s.coins+9,inventory:{...s.inventory,resin:s.inventory.resin+1}});
    if(a.choice!==(flower?'thaw':'lamp'))return no();
    return finish((flower?'Цветок оттаял':'Фонарь зажёгся')+' · +'+job.pay+' мон.',patch,{coins:s.coins+job.pay});
  }
  if(a.id==='swarm'){
    const job=swarmJob(s);
    if(!job||a.spell!==job.spell||!s.magic[job.spell])return no();
    const {fee}=job;
    if(a.spell==='fire')
      return finish('Смола размягчилась. Приподними крышку.',{swarm:'warm'});
    return finish('Рой на свободе! +'+fee+' монет и смола.',{swarm:'paid'},
        {coins:s.coins+fee,inventory:{...s.inventory,resin:s.inventory.resin+1}});
  }
  if(a.id==='nectar'&&q.barrel){
    const first=a.step==='65'&&q.bonds[0]===65&&!q.firstFlight&&!q.waxSale&&!q.stock[0];
    const lesson=a.step==='80'&&q.bonds[0]===80&&q.waxSale&&!q.lesson&&q.stock[0]<2;
    if(!(first||lesson)||q.ready[0]<=now||a.choice!==nectarPath(s))return no();
    return finish('Рой вернулся с нектаром!',{[first?'firstFlight':'lesson']:true,ready:set(q.ready,0,now)});
  }
  if(a.id==='wax-sale'&&q.barrel&&q.bonds[0]===65&&!q.waxSale&&q.stock[0]>0){
    return finish('Тихон купил первый мёд. +'+honeyPrice(s)+' мон.',{stock:set(q.stock,0,q.stock[0]-1),waxSale:true},{coins:s.coins+honeyPrice(s)});
  }
  if(a.id==='wax-read'&&q.waxSale&&q.bonds[0]===100&&!q.waxRead)
    return finish('Медная малиновка указывает на родник.',{waxRead:true});
  if(a.id==='sample'&&q.bell&&!supply(s)&&now>=q.rainAt)return finish('Собран образец обратного дождя.',{sample:true});
  if(['crate','barrel'].includes(a.id)&&q.bell&&!q[a.id]){
    const isBox=a.id==='crate',msg=isBox?'Под ящиком обнаружился знак малиновки.':'Светлячки поселились у крыльца.';
    const patch={[a.id]:true};
    if(a.choice==='lift'&&s.magic.telekinesis>=2)return finish(msg,patch);
    if(!isBox&&a.choice==='trial'&&q.trial)return finish(msg,{...patch,trial:false});
    if(a.choice==='elixir'&&(!isBox||s.magic.telekinesis))return spend({feather:1},patch,msg);
    return no();
  }
  if(a.id==='shadow'&&q.barrel&&!q.shadow){
    if(a.choice==='echo'&&s.magic.astral)return finish('Тень вернулась к мельнику.',{shadow:'echo'});
    if(a.choice==='light')return spend({lantern:1},{shadow:'light'},'Тень вернулась к мельнику.');
    return no();
  }
  if(a.id==='art'&&q.bell&&q.art<10&&a.step===String(q.art)){
    if(q.art>=2&&!s.bed||q.art>=5&&!d.businesses||q.art>=8&&!d.students)return no();
    return spend({}, {art:q.art+1},tierNames[q.art]+' · котёл усилен',-artPrice(s));
  }
  if(a.id==='spec'&&q.art===10&&specialties.includes(a.choice)&&a.choice!==q.spec){
    return spend({},{spec:a.choice},'Дух котла · '+a.choice,q.spec?-90:0);
  }
  if(a.id==='study'&&Object.hasOwn(schools,a.spell)){
    const st=study(s,a.spell);
    if(st.reason||a.step!==String(st.level))return no();
    return spend({dust:1},{mastery:{...q.mastery,[a.spell]:st.level-1}},st.title+' · приём освоен',-st.price);
  }
  if(a.id==='invoke'&&Object.hasOwn(schools,a.spell)){
    const k=a.spell,level=q.mastery[k];
    if(!level||q.used[k]===q.cycle||a.step!==String(q.cycle))return no();
    const used={...q.used,[k]:q.cycle};
    if(k==='fire'&&s.brewing?.readyAt>now&&a.orderId===s.brewing.orderId){
      return finish('Пламя охватило котёл. Проверь варку.',{used},
        {brewing:{...s.brewing,readyAt:Math.max(now,s.brewing.readyAt-level*20000)}});
    }
    if(k==='telekinesis'){
      const stock=[...q.stock],ready=[...q.ready];
      let total=0,loads=0;
      for(let i=0;i<regions.length&&loads<2*level;i++){
        if(q.bonds[i]<50||ready[i]>now||stock[i]>=50)continue;
        const p=production(s,i),amount=Math.min(50-stock[i],p.amount);
        total+=amount;stock[i]+=amount;ready[i]=now+p.duration;loads++;
      }
      return total?finish('Караван собрал товары · +'+total,{used,stock,ready}):fail('Готовых партий пока нет.');
    }
    if(k==='life'){
      const plants=[s.crop,...Object.values(e.economy.plots).map(p=>p.crop)].filter(Boolean);
      if(!plants.length)return fail('Сначала посади растение на грядке.');
      // The plant reveals a motif. Neither its growth timer nor its yield changes.
      const variants=[...q.variants];
      for(let j=0;j<Math.min(level,plants.length);j++){
        const motif=(day(now)+q.cycle+j*4)%12;
        if(!variants.includes(motif))variants.push(motif);
      }
      return finish('На лепестках проступил узор. Новых находок · '+(variants.length-q.variants.length),{used,variants});
    }
    if(k==='astral'&&phenomenon(s).ready){
      const offset=Number(a.choice);
      if(![1,2,3].includes(offset)||offset>level)return no();
      return finish('Время дрогнуло. У дома новое явление.',{used,shift:q.shift+offset});
    }
    return no();
  }
  if(a.id==='event'&&q.bell){
    const {facts,ready}=phenomenon(s);
    if(!ready||a.spell!==facts[2]||a.step!==String(q.cycle))return no();
    const item=facts[3],k=facts[2],amount=1+q.mastery[k]+Number(built(s,'greenhouse'))+Number(q.art>=6);
    const variants=[...q.variants],discovery=(day(now)*7+q.cycle*5+regions.length)%12;
    if(!variants.includes(discovery)&&(q.cycle%3===0||q.spec==='Хаос'||q.art>=9&&q.cycle%2===0))variants.push(discovery);
    return finish(itemNames[item]+' +'+amount+(variants.length>q.variants.length?' · Новая находка!':''),
      {variants,cycle:q.cycle+1,nextEvent:now+(20-2*q.mastery.life)*minute},
      {inventory:{...s.inventory,[item]:(s.inventory[item]||0)+amount}});
  }
  if(!/^[0-8]$/.test(a.target||''))return no();
  const i=Number(a.target),n=d.influence[i],k=regions[i][3];
  if(a.id==='deed'){
    const t=localTask(s,i);
    if(t.reason||a.step!==String(n)||!t.next)return no();
    if(n===50&&a.spell!==k)return fail('Чары Гильдии устояли. Присмотрись к улике.');
    if(n===80&&a.choice!==String(trialFor(i)[3]))return fail('Печать погасла. Попробуй другое решение.');
    const patch={bonds:set(q.bonds,i,t.next)};
    if(n===40)patch.ready=set(q.ready,i,now+minute);
    if(n===80){
      patch.stock=set(q.stock,i,q.stock[i]-2);
      patch.relics=[...q.relics,i];
    }
    return spend(t.need,patch,n===80?'Печать принята · '+relics[i]:regions[i][0]+' · влияние '+t.next+'%',-t.price);
  }
  if(n<50)return no();
  const p=production(s,i);
  if(a.id==='expand'&&p.level<4&&a.step===String(p.level)){
    return spend({},{works:set(q.works,i,p.level+1)},'Мастерская расширена',-p.price);
  }
  if(a.id==='collect'&&!p.pending&&q.stock[i]<50){
    const amount=Math.min(50-q.stock[i],p.amount);
    return finish(regions[i][1]+' +'+amount,{stock:set(q.stock,i,q.stock[i]+amount),ready:set(q.ready,i,now+p.duration)});
  }
  if(a.id==='order'){
    const job=contract(s,i);
    if(q.stock[i]<job.quantity||a.step!==String(job.number))return no();
    return spend({[job.item]:1},{stock:set(q.stock,i,q.stock[i]-job.quantity),deliveries:q.deliveries+1},
      (job.number%5===4?'Новая хартия · сила +200':'Контракт выполнен')+' · +'+job.pay+' монет',job.pay);
  }
  return no();
}
