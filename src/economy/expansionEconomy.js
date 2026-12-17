// Economy v0.6 opt-in data. Do not apply these tables retroactively to the
// unmarked part of a Trial 7 ledger (or to any other local profile).
import { packPlots, seedBonus } from './packEffects.js';
import { creditTestPack } from './bank.js';
import { applyRuble } from './rubleCatalog.js';
import { grantPackEffects } from './packEffects.js';
import { applyTrade, forestSlot, swampSlot, herbPerks, sieveRecipe } from './lateEconomy.js';
import { artisanItems, artisanBatches, artisanFormula, artisanLock } from './recipeGrowth.js';
import { recipeResidents } from './lateRecipeOrders.js';
import { expansionSource } from './expansionProgress.js';
import { newExpansionStorage, storageStatus, homeInventory, consumeHome, applyExpansionStorage } from './expansionInventory.js';
import { newExpansionPets, petCollection, expansionPetStatus, applyExpansionPet, expansionAfterPets,
  petHeatWindow, petWalkMultiplier, petEnchantMs, petForge, petSaving } from './expansionFamiliars.js';

export { storageStatus, petCollection, expansionPetStatus };
const exp = s => s.free?.expansion;
const econ = s => exp(s)?.economy;
const surface = s => !exp(s)?.scene;
const raw = (title,sell,buy,source,icon) => ({ title,sell,buy,source,icon,ids:[],delay:0,spell:null });
const product = (title,icon) => ({ title,icon });
export const expansionItemDefinitions = Object.freeze({
  seedLunarflower: { ...product('Семена лунного цветка','moon_herb'),source:'Награда Веды за оживление зачарованного сада.' },
  lunarflower: raw('Лунный цветок',8,28,'Грядка · семена из сада Веды. Заменит траву в восстанавливающей настойке, если её не осталось.','moon_herb'),
  forestroot: raw('Живой корень',9,34,'Лес · у корней, после спасения Вереска','bundle'),
  pollen: raw('Серебряная пыльца',12,42,'Лес · восстанови древний дуб','dust'),
  treesap: raw('Сок древнего дерева',18,58,'Лес · кора восстановленного дуба','resin'),
  rootpowder: raw('Порошок живого корня',7,36,'Мастерская · ручной помол живого корня','compound'),
  marshreed: raw('Болотный камыш',8,30,'Болота · водные мостки Капеля','bundle'),
  mistflower: raw('Туманный цветок',16,55,'Болота · за переправой Вереска','frost_herb'),
  astraldust: raw('Астральная пыль',24,84,'Затопленные руины · Астрал I','dust'),
  mistmint: raw('Туманная мята',15,58,'Торговый тракт · за восстановленной переправой','frost_herb'),
  dewdrop: { ...product('Эссенция росы','potion_mana'),source:'Перегонный куб: туманная мята и лунная трава.' },
  reservewine: { ...product('Выдержанный эликсир','potion_stable'),source:'Погреб выдержки: эссенция росы.' },
  concentrate: { ...product('Концентрат','potion_warm'),source:'Чаша концентрации: два целебных настоя.' },
  restorative: product('Восстанавливающая настойка','potion_stable'),
  soothingbalm: product('Смягчающий бальзам','potion_brittle'),
  marshdraught: product('Настой туманного цветка','potion_warm'),
  starlight: product('Лунный эликсир','potion_mana'),
  ...artisanItems,
});
export function expandedSourceTarget(item) {
  if (item==='mistmint') return 'trade-road';
  if (item==='dewdrop') return 'trade-still';
  if (['forestroot','pollen','treesap'].includes(item)) return 'forest-gate';
  if (['marshreed','mistflower','astraldust'].includes(item)) return 'swamp-gate';
  if (item==='rootpowder') return 'mill';
  if (item==='lunarflower') return 'bed';
  if (item==='seedLunarflower') return 'veda-garden';
  return null;
}
export function expandedSupplyLock(s,item) {
  if (item==='lunarflower' && !exp(s)?.garden?.done) return 'Сначала помоги Веде в саду.';
  if (item==='rootpowder' && !hasExpansionUpgrade(s,'workshop')) return 'Нужна мастерская для ручного помола.';
  const source=expansionSource(s,item);
  return source?.locked?source.reason:'';
}
export function expansionDay(s) {
  const e=exp(s);
  return !e ? 0 : e.forest?.done ? 3 : e.lens?.owned && (s.magic.fire>=2 || s.magic.telekinesis>=2) ? 2 : 1;
}

// Nominal model includes distinct upgrades already in the game. Advanced
// optional purchases do not determine access to the three story regions.
export const expansionBudget = Object.freeze({
  1: { income:280, spending:620, existing:{ hearth:35,bed:40,growth:40,yield:85,fire:60,tk:60,'kapel-skills':150 } },
  2: { income:380, spending:730, existing:{ 'veresk-skills':150 } },
  3: { income:420, spending:1140, existing:{ 'owl-skills':150 } },
});
const offers = [
  ['floor','Крепкий пол',1,30,'bundle','Новые обычные варки на 3 с короче до других ускорений.'],
  ['window','Тёплое окно',1,45,'ember','Зона точного жара шире на 4 п.п. с каждой стороны.'],
  ['roof','Крыша с водостоком',1,75,'gather','Время роста новых посадок на грядках и в теплице −10%.',{},30000],
  ['bed2','Вторая грядка',2,70,'moon_herb','Ещё одно независимое место для посадки.'],
  ['seeds','Лесная селекция',2,60,'moon_herb','Можно выращивать живой корень на любой грядке.',{ forestroot:1 }],
  ['workshop','Мастерская помола',2,90,'alchemy','Мели живые корни. Порошок заменяет один корень в бальзаме.'],
  ['dryer','Сушильный стол',2,100,'ember','Новая пропитка: 90 → 65 с до прочих бонусов. Ручной помол даёт 2 порошка вместо 1.'],
  ['life','Жизнь II',2,90,'heart','После испытания можно одним заклинанием восстановить следующий сбор сока дуба.',{ forestroot:1,pollen:1 }],
  ['lens','Зачарование линзы',2,90,'astral_lens','Линза находит дополнительную пыльцу: +1 при первой добыче после зачарования.',{ pollen:1 },60000],
  ['stocktable','Хозяйственный стол',2,80,'bank','Лунная трава: 18 → 15 монет. Лесной гриб и смола: 20 → 16.'],
  ['facade','Фасад ведьминой лавки',3,150,'bundle','Региональные контракты приносят на 5 монет больше.',{},45000],
  ['capacity','Вместительный котёл',3,120,'alchemy','Открывает партию из шести настоев за 135 с до остальных ускорений.'],
  ['alchemy','Алхимический стол',3,130,'alchemy','Лесные и болотные составы варятся на 15% быстрее.'],
  ['land','Освоить новый участок',3,100,'map','Третья грядка и площадка для теплицы справа от огорода.'],
  ['greenhouse','Теплица',3,160,'moon_herb','Ещё одно место для посадки. Под стеклом время роста −20%. Посадка и сбор вручную.',{},60000],
  ['irrigation','Ручной полив',3,120,'drop','Один полив сокращает оставшееся время роста на 25%.'],
  ['artifact','Усиление артефакта',3,120,'astral_lens','Надень линзу: +1 астральная пыль при первом сборе после усиления.',{ astraldust:2,pollen:1 },90000],
  ['showcase','Витрина лавки',3,90,'coin','Обычные сменяющиеся заказы: +4 монеты чистыми за выдачу.'],
  ['seedrack','Кассета для рассады',2,85,'moon_herb','Новый лунный цветок: 120 → 90 с. Новый живой корень: 150 → 112,5 с. Другие бонусы сохраняются.',{ rootpowder:1 }],
  ['runeburner','Рунная жаровня',3,125,'ember','На 15% быстрее новые варки чая, лака, камышового воска, масла и кордиала.',{ rootpowder:1,pollen:1 }],
];
const earnedOfferState = (s,id) => {
  if (id==='dryer' && (s.dryer||s.free?.upgrades?.dryer)) return true;
  if (id==='life' && s.magic.life>=2) return true;
  if (id==='enchantedhearth') return !!econ(s)?.enchantedhearth;
  return econ(s)?.upgrades?.[id] ?? false;
};
export function hasExpansionUpgrade(s,id) {
  const v=earnedOfferState(s,id);
  return v===true || Number.isSafeInteger(v) && v>0&&v<=s.now;
}
const plots = [1050,1185,1320].map((x,i)=>({ id:'plot'+(i+1),x,y:4714 }));
// Fixed footprint, separate from the player's choice of outdoor beds.
export const greenhousePoint = Object.freeze({ x:1768, y:4772 });
export const houseStages = [
  'Заброшенная хибара','Уютный дом','Ведьмина лавка','Магическая усадьба','Центр магического ремесла',
];
export function houseStage(s,after) {
  if (!exp(s)) return 0;
  const built=id=>id===after || hasExpansionUpgrade(s,id);
  if (built('facade')) return 3;
  return ['floor','window','roof'].every(built) ? 2 : 1;
}
const candidatePlots = s => plots.filter(p=>![s.bed,...Object.values(econ(s)?.plots||{})].some(b=>b?.x===p.x));
const missingNeeds = (inv,needs) => Object.entries(needs).find(([k,n])=>(inv[k]||0)<n);
const niceItem = k => expansionItemDefinitions[k]?.title || ({ herb:'Лунная трава',mushroom:'Лесной гриб',
  resin:'Смола',dust:'Руническая пыль',rare:'Светящийся гриб' }[k]||k);
const missingLine = (stock,missing) => 'Не хватает: '+niceItem(missing[0])+' × '+(missing[1]-(stock[missing[0]]||0))+'.';

export function newExpansionEconomy() {
  return {
    economy:{ upgrades:{},plots:{},lifeTrial:0,marfa:null,processed:0,lensFinds:{} },
    storage:newExpansionStorage(), pets:newExpansionPets(),
  };
}

const lifeSteps = [
  ['На стебле от яркого света остаются пятна, а под комом земли заметно слабое свечение.',
    'root','Подать свет к корню','Рассеять свет по стеблю'],
  ['Одна жила прибавляет света в своих узлах. Соседняя его поглощает без следа.',
    'living','Соединить светлые узлы','Подпитать соседнюю жилу'],
  ['На конце появилось зелёное кольцо. Оно не гаснет даже в паузах.',
    'release','Снять подпитку','Удержать подпитку для следующего узла'],
];
export function lifeTrial(s) {
  const e=exp(s), n=econ(s)?.lifeTrial ?? 0, total=lifeSteps.length, passed=n>=total||s.magic.life>=2;
  const step = passed?total:n;
  const [text,id,success,miss] = lifeSteps[step] || ['Испытание пройдено.'];
  const choices = passed ? [] : [{ id,title:success },{ id:'miss-'+id,title:miss }];
  if (step%2===0) choices.reverse();
  const reason = !e || !s.magic.life ? 'Сначала освободи Вереска и изучи Жизнь I.'
    : s.xp<180 ? 'Маг 3-го уровня · '+s.xp+'/180 опыта.'
    : !e.forest?.restored ? 'Сначала оживи древний дуб.'
    : passed?'Испытание пройдено.':'';
  return { title:'Целый корень',step,total,requiredXP:180,text,choices,passed,reason,available:!reason };
}
function offerLock(s,id,day) {
  const e=exp(s), q=econ(s);
  if (!q) return 'Улучшения недоступны.';
  if (expansionDay(s)<day) return 'Откроется в главе '+day+'.';
  if (id==='bed2' && !s.bed) return 'Сначала разбей первую грядку.';
  if (id==='land' && !q.plots.bed2) return 'Сначала разбей вторую грядку.';
  if ((id==='bed2'||id==='land') && !candidatePlots(s).length) return 'Свободного участка нет.';
  if (id==='greenhouse' && !hasExpansionUpgrade(s,'land')) return 'Сначала освой новый участок.';
  if (id==='greenhouse' && s.xp<180) return 'Нужен 3-й уровень мага · '+s.xp+'/180 опыта.';
  if (id==='seeds' && !e.forest?.veresk) return 'Сначала помоги Вереску.';
  if (id==='workshop' && !e.mill?.done) return 'Оживи мельницу.';
  if (id==='dryer' && !s.free.sold?.S && !q.processed) return 'Сдай пропитку или измельчи первый корень.';
  if (id==='life' && !lifeTrial(s).passed) return lifeTrial(s).reason||'Пройди испытание Жизни.';
  if (id==='lens' && (!e.lens?.owned || !e.forest?.restored)) return 'Найди линзу и восстанови древний дуб.';
  if (id==='capacity' && !s.free.upgrades?.pot) return 'Сначала купи широкий котёл.';
  if (id==='alchemy' && !hasExpansionUpgrade(s,'workshop')) return 'Сначала обустрой мастерскую.';
  if (id==='irrigation' && !s.bed) return 'Сначала разбей грядку.';
  if (id==='artifact' && !s.magic.astral) return 'Сначала освой Астрал I.';
  if (id==='artifact' && !hasExpansionUpgrade(s,'lens')) return 'Сперва зачаруй Лунную линзу.';
  if (id==='seedrack' && !e.garden?.done) return 'Оживи сад Веды и возьми семена лунного цветка.';
  if (id==='seedrack' && !hasExpansionUpgrade(s,'workshop')) return 'Нужна мастерская: смели первый живой корень.';
  if (id==='runeburner' && !e.swamp?.roots) return 'Подними корневую переправу на болотах.';
  if (id==='runeburner' && !hasExpansionUpgrade(s,'alchemy')) return 'Сначала поставь алхимический стол.';
  return '';
}
function shopOffer(s,stock,[id,title,day,price,icon,effect,base={},ms=0]) {
    const owned=hasExpansionUpgrade(s,id), v=earnedOfferState(s,id), building=!owned&&!!v;
    const finishAt=building?v:null;
    const materials={ ...base };
    if (id==='artifact' && petForge(s)) materials.astraldust--;
    const enchant = id==='lens'||id==='artifact';
    const buildMs=enchant?petEnchantMs(s,ms):ms;
    const missing=missingNeeds(stock,materials);
    const lock=offerLock(s,id,day);
    const reason=owned?'Уже освоено.':building?'Работа началась.':lock||(!surface(s)?'Вернись к усадьбе, чтобы начать улучшение.':'')||
      (s.coins<price?'Не хватает монет: '+(price-s.coins)+'.':missing?missingLine(stock,missing):'');
    return { id,title,day,price,icon,effect,text:effect,materials,available:!reason,reason,owned,building,stageAfter:houseStage(s,id),
      buildMs,baseMs:ms,finishAt,remainingMs:building?Math.max(0,finishAt-s.now):0,canPlan:!lock&&!missing&&!building&&!owned,
      plots:(id==='bed2'||id==='land')?candidatePlots(s):[] };
}
export function expansionDryer(s) {
  return shopOffer(s,homeInventory(s),offers.find(([id])=>id==='dryer'));
}
export function expansionShop(s) {
  const day=expansionDay(s), stage=houseStage(s);
  if (!econ(s)) return { day:0,coins:s.coins,stage:0,stageName:'',stageTitle:'',offers:[],model:expansionBudget };
  const stock=homeInventory(s);
  const rows=offers.map(offer=>shopOffer(s,stock,offer));
  // An optional use for the proceeds, never an extra gate on a location.
  const sold=s.free.sold;
  const projects=sold.M||sold.L ? ['facade','showcase','alchemy']
    : sold.R||sold.O ? ['workshop','seeds','bed2'] : s.orders ? ['floor','window','roof'] : [];
  if (hasExpansionUpgrade(s,'land')) projects.unshift('greenhouse');
  else if (day>=3) projects.push('bed2','land');
  const choices=projects.map(id=>rows.find(u=>u.id===id)).filter(u=>u&&!u.owned&&!u.building);
  const suggested=(choices.find(u=>u.available)||choices.find(u=>u.canPlan))?.id;
  return { day,coins:s.coins,stage,stageName:houseStages[stage-1],stageTitle:houseStages[stage-1],offers:rows,model:expansionBudget,suggested };
}

const batchData = [
  ['R','restorative',1,{ forestroot:1,pollen:1,herb:1 },75,76,6,15],
  ['O','soothingbalm',1,{ forestroot:2,treesap:1,resin:1 },90,100,10,20],
  ['M','marshdraught',1,{ marshreed:2,mistflower:1,herb:1 },90,100,10,20],
  ['L','starlight',1,{ mistflower:1,astraldust:1,pollen:1 },105,100,10,20],
  ['PPP','potion',6,{ herb:6,mushroom:6 },135,132,12,30],
];
export function expandedRecipes(s) {
  return exp(s) ? [...batchData.filter(([kind])=>kind!=='PPP'||hasExpansionUpgrade(s,'capacity')),...artisanBatches] : [];
}
export function expandedRecipeLock(s,kind) {
  const e=exp(s);
  if (kind==='R'||kind==='O') return e?.forest?.restored ? '' : 'Оживи древний дуб в лесу.';
  if (kind==='M') return e?.swamp?.herbalist ? '' : 'Поговори с болотной травницей.';
  if (kind==='L') return s.magic.astral>0 && e?.swamp?.done ? '' : 'Нужен Астрал I после спасения совы.';
  if (kind==='PPP') return hasExpansionUpgrade(s,'capacity')?'':'Увеличь вместимость котла.';
  return artisanLock(s,kind);
}
const commissions = {
  R:[
    ['veda','Веда','После холодной ночи','Черёмуха отцвела в один день. Восстанавливающая настойка укрепит молодой подвой.',
      'Ветки оттаяли, почки целы. Весной попробуем привить их к твоей яблоне.'],
    ['miller','Гордей','Сырость у колеса','На нижней раме лучины чёрные. Настойка нужна для молодой лозы у плотины.',
      'Лоза снова взялась. Теперь берег удержит воду.'],
  ],
  O:[
    ['miller','Гордей','Натёртые руки','Колесо крутится, а я ключ держать не могу. Смягчи мне ладони, ладно?',
      'Теперь снова могу держать ключ. Спасибо и за мельницу, и за руки!'],
    ['goran','Горан','Ночной обход','Руки стянуло после дозора. Принеси бальзам, а я покажу следы на коре.',
      'Смотри: следы идут к дубу, но ни одного не видно на обратной тропе.'],
  ],
  M:[
    ['bog-herbalist','Болотная травница','Ночной кашель','У перевозчиков от сырого тумана хрипота. Собери травы у мостков, сварим им настой.',
      'Теперь дождутся рассвета у огня, а не в ледяной лодке.'],
    ['ferryman','Савва','Горло у воды','От тумана ни слова не выговоришь. Принеси тот состав, что советовала болотная травница.',
      'У пристани услышат мой голос даже без колокольчика.'],
  ],
  L:[
    ['scribe','Ровена','Чернила для утраченного имени','В старой записи пропали буквы. Лунный эликсир иногда возвращает следы пера.',
      'Имя проступило, а печать чужая. Я спрячу запись, пока мы не узнаем, кому она принадлежит.'],
    ['bog-herbalist','Болотная травница','Свет из чаши','Зеркальная вода перестала принимать звёзды. Капля эликсира покажет, где она застыла.',
      'В чаше снова отражаются звёзды. И всё же кто-то успел вычерпать из неё половину света.'],
  ],
};
const residentOrders = Object.freeze({ ...commissions,...recipeResidents });
export function expandedJobs(s,recipeFor) {
  const e=exp(s), q=econ(s), f=s.free;
  if (!q) return [];
  const job = (batch,slot,id,[target,client,title,text,thanks],extra={})=>{
    if (!batch?.unlocked) return null;
    const accepted=f.accepted.includes(id),ready=(s.inventory[batch.product]||0)>=batch.count;
    return { ...batch,slot,id,target,client,title,text,thanks,accepted,ready,
      available:true,reason:'',tracked:f.tracked===id,daily:false,prepaid:0,proceeds:batch.pay,...extra };
  };
  const jobs = Object.entries(residentOrders).map(([kind,list])=>{
    const n=f.turns[kind]||0;
    const id='job-'+kind+'-'+n;
    // The woodland board offers another hand-off of this commission, not
    // another reward. Actual old and already accepted rows remain readable.
    if(kind==='ROOTLACQUER'&&e.forestRegion&&!f.accepted.includes(id)&&forestSlot(s))return null;
    if(kind==='REEDWAX'&&e.swampRegion&&!f.accepted.includes(id)&&swampSlot(s))return null;
    return job(recipeFor(kind),kind,id,list[n%list.length],{ regional:true });
  });
  if (s.orders>=2 && !q.marfa) {
    const row=['marfa','Марфа','Посылка на заставу',
      'Два настоя к вечеру, по обычной цене. Я понесу их к дальней заставе. Оплачу, когда принесёшь.', 'Ладно. Договорились.'];
    const offer=job(recipeFor('P'),'marfa','job-marfa',row,{ expandedStory:true });
    if (offer) jobs.unshift({ ...offer,haggle:offer.ready&&offer.accepted,
      negotiation:'У меня мелочи не хватает. Может, десять монет скинешь? Мне ещё за переправу платить.' });
  }
  return jobs.filter(Boolean);
}
export function expandedJobOutcome(s,a,job,free) {
  if (!job.expandedStory || job.slot!=='marfa' || !free.expansion?.economy) return free;
  const e=free.expansion, q=e.economy;
  const outcome = a.choice==='discount'?'discount':a.choice==='decline'?'decline':'insist';
  return { ...free,expansion:{ ...e,economy:{ ...q,marfa:outcome } } };
}
export function expandedPayoutBonus(s,job) {
  if (job.regional) return hasExpansionUpgrade(s,'facade')?5:0;
  return job.common&&!job.daily&&!job.story&&!job.expandedStory&&hasExpansionUpgrade(s,'showcase')?4:0;
}
export function expandedTradeBuy(s,item,price) {
  return hasExpansionUpgrade(s,'stocktable') && ['herb','mushroom','resin'].includes(item)
    ? Math.max(1,Math.ceil(price*.8)) : price;
}
// Only the next sowing reads these factors. Never change a planted crop's
// readyAt when a building finishes, a gem is spent, or the save is reopened.
const specialtyPlant = item => item==='lunarflower' || item==='forestroot';
export function expandedGrowMs(s,ms,plot='bed',item='herb') {
  let time=ms;
  if (specialtyPlant(item) && hasExpansionUpgrade(s,'seedrack')) time*=.75;
  if (hasExpansionUpgrade(s,'roof')) time*=.9;
  if (hasExpansionUpgrade(s,'gemroof')) time*=.9;
  if (plot==='greenhouse' && hasExpansionUpgrade(s,'greenhouse')) {
    time*=.8;
    if (hasExpansionUpgrade(s,'gemglass')) time*=.85;
  }
  return Math.round(time);
}
export function expandedHeatWindow(s) {
  return (hasExpansionUpgrade(s,'window')?.04:0)+(hasExpansionUpgrade(s,'gemwindow')?.03:0)+petHeatWindow(s);
}
export const expandedMovementBonus = petWalkMultiplier;
export function premBrewModifiers(s,kind,input,ms,legacy=false) {
  const needs={ ...input };
  if (!econ(s)) return { needs,ms };
  sieveRecipe(s,kind,needs);
  const newRecipe=artisanFormula(kind);
  const common=['P','A','B','PP','PPP'].includes(kind), regional=!!newRecipe||['R','O','M','L'].includes(kind);
  const stock=homeInventory(s);
  if (kind==='O' && stock.rootpowder>0 && hasExpansionUpgrade(s,'workshop')) {
    needs.forestroot--; needs.rootpowder=1; // One unit of powder, not a second paid recipe.
  }
  if (kind==='R' && stock.lunarflower>0 && (stock.herb||0)<(needs.herb||0)) {
    delete needs.herb; needs.lunarflower=1;
  }
  // Count ordinary batches, not every brew. Existing v0.6 receipts
  // recorded only the total, so retain their exact saving rule on replay.
  const eligible = legacy ? s.free.brewSeq : s.free.commonBrews ?? s.free.brewSeq;
  if (common && petSaving(s) && eligible%4===3) {
    const expected=({P:4,A:3,B:3,PP:8,PPP:12})[kind];
    if (Object.values(needs).reduce((a,b)=>a+b,0)===expected) {
      const item=needs.herb>1?'herb':'mushroom';
      if (needs[item]>1) needs[item]--;
    }
  }
  let duration=ms-(common&&hasExpansionUpgrade(s,'floor')?3000:0);
  if (common&&hasExpansionUpgrade(s,'gemfloor')) duration-=3000;
  if (regional&&hasExpansionUpgrade(s,'alchemy')) duration*=.85;
  if (newRecipe&&hasExpansionUpgrade(s,'runeburner')) duration*=.85;
  if (econ(s).enchantedhearth) duration*=.85;
  // Do not shrink already short legacy batches to meaningless tap spam.
  const unmodified=newRecipe?.seconds ?? batchData.find(([k])=>k===kind)?.[4] ?? ({ P:60,A:60,B:60,PP:100,S:90,F:90,T:90 })[kind] ?? ms/1000;
  const floor=Math.min(ms,unmodified*1000*.45);
  return { needs,ms:Math.round(Math.max(floor,duration)) };
}

const plantDefs={
  herb:{ title:'Лунная трава',ms:90000,amount:2 },
  lunarflower:{ title:'Лунный цветок',ms:120000,amount:2,seed:'seedLunarflower' },
  forestroot:{ title:'Живой корень',ms:150000,amount:2,seed:'forestroot' },
};
export function expandedGardenStatus(s,now=s.now,legacy=false) {
  const e=exp(s), q=econ(s);
  if (!q) return { plots:[],available:false };
  const current=Number.isSafeInteger(now)?Math.max(now,s.now):s.now;
  if (current>s.now) s={ ...s,now:current };
  const inventory=homeInventory(s);
  const bed1=s.bed?{ ...s.bed,crop:s.crop }:null;
  const available=surface(s);
  const rows=[['bed',bed1],['bed2',q.plots.bed2],['bed3',q.plots.bed3]];
  if (hasExpansionUpgrade(s,'greenhouse')) rows.push(['greenhouse',q.plots.greenhouse]);
  for (const [id,spec] of Object.entries(packPlots))
    if (s.rubleOwned?.[spec.pack] && (id==='runeBed'||rows.some(([key,r])=>key===spec.host&&r)))
      rows.push([id,q.plots[id]]);
  const p = rows.filter(([,row])=>!!row)
    .map(([id,row])=>{
      const crop=row.crop??null;
      const item=crop?.item || (crop?'herb':null);
      const left=crop?Math.max(0,crop.readyAt-current):0;
      const yields=(which,glass=false)=>plantDefs[which].amount+Number(!!s.free.upgrades?.yield)+
        Number(!!s.free.premium?.tray)+(which==='herb'?herbPerks(s):Number(glass));
      const plants=Object.entries(plantDefs).filter(([item])=>!packPlots[id]||item==='herb').map(([item,def])=>{
        const duration=item==='herb'&&s.gardenLevel>=1?(!legacy&&s.gardenLevel===2?40000:60000):def.ms;
        const ms=expandedGrowMs(s,seedBonus(s,id)?duration*.8:duration,id==='glassTray'?'greenhouse':id,item);
        const glass=id==='greenhouse'&&specialtyPlant(item)&&hasExpansionUpgrade(s,'glassseedbed');
        const reason=!available?'Вернись к усадьбе.':id==='bed'&&e.trade?.line?.growMs?'Грядку заняла садовница.':crop?'На этой грядке уже есть посадка.'
          :item==='lunarflower'&&!e.garden?.done?'Сначала помоги Веде.'
          :item==='forestroot'&&!hasExpansionUpgrade(s,'seeds')&&!e.pets?.entries?.veresk?.progress?.seeds
            ?'Нужна лесная селекция или «Семена леса II» Вереска.'
          :def.seed&&!(inventory[def.seed]>0)?'Нужен посадочный материал: '+niceItem(def.seed)+'.':'';
        return { id:item,item,title:def.title,ms,growMs:ms,yield:yields(item,glass),glass,available:!reason,reason,seed:def.seed??null };
      });
      const waterReason=!available?'Вернись к усадьбе.':!hasExpansionUpgrade(s,'irrigation')?'Нужен ручной полив.'
        :!left?'Сейчас полив не нужен.':crop.watered?'На этот росток уже подали воду.':'';
      return { id,title:packPlots[id]?.title||(id==='greenhouse'?'Теплица':id==='bed'?'Первая грядка':id==='bed2'?'Вторая грядка':'Третья грядка'),
        x:row.x,y:row.y,crop,item,remainingMs:left,ready:!!crop&&!left,yield:item?yields(item,crop.glass===true):0,plants,
        water:{ available:!waterReason,reason:waterReason,savedMs:Math.floor(left*.25),step:String(crop?.plantedAt??0) } };
    });
  return { plots:p,available };
}
export function millStatus(s) {
  const e=exp(s), n=homeInventory(s).forestroot||0;
  const amount=hasExpansionUpgrade(s,'dryer')?2:1;
  const reason=!e?.mill?.done?'Оживи мельницу.':!surface(s)&&e.scene!=='mill'?'Подойди к мельнице или вернись домой.'
    :!hasExpansionUpgrade(s,'workshop')?'Купи мастерскую помола.'
    :!n?'Нужен живой корень.':'';
  return { id:'rootpowder',title:'Ручной помол',label:'Смолоть · 1 корень → '+amount+' порошка',
    amount,needs:{ forestroot:1 },produced:'rootpowder',
    available:!reason,reason,count:econ(s)?.processed||0 };
}
export function artifactStatus(s) {
  const e=exp(s);
  const owned=!!e?.lens?.owned, equipped=!!e?.lens?.equipped;
  const tier=!owned?0:hasExpansionUpgrade(s,'artifact')?3:hasExpansionUpgrade(s,'lens')?2:1;
  return { id:'lunar-lens',title:'Лунная линза',owned,equipped,tier,level:tier,
    effect:tier===3?'Находит следы, скрытую пыльцу и астральный осадок.':tier===2?
      'Видит скрытые следы и дополнительную пыльцу у дуба.':'Показывает невидимые следы в лесу.',
    finds:{ ...econ(s)?.lensFinds } };
}
// Gem fittings are permanent additions to completed coin projects, not a
// second way to skip the story, building time or manual cultivation.
const estateGems = [
  ['gemfloor','floor','Лунный паркет',50,'bundle','Новые обычные варки ещё на 3 с короче до других ускорений.'],
  ['gemwindow','window','Звёздный витраж',100,'ember','Зона точного жара шире ещё на 3 п.п. с каждой стороны.'],
  ['gemroof','roof','Лунный водосток',150,'drop','Время роста новых посадок на грядках и в теплице ещё −10%.'],
  ['gemglass','greenhouse','Сияющий купол',250,'moon_herb','Время роста новых посадок в теплице ещё −15%.'],
  ['glassseedbed','greenhouse','Стеклянные лотки',150,'moon_herb','В теплице +1 лунный цветок или живой корень с каждой новой посадки.'],
];
// A HUD badge or transaction must not construct the full catalogue of pet
// abilities, materials and tiers just to check the four estate fittings.
export function estateGemOffers(s) {
  if (!econ(s)) return [];
  return estateGems.map(([id,baseId,title,price,icon,effect])=>{
    const [,baseTitle,day]=offers.find(([k])=>k===baseId);
    const owned=hasExpansionUpgrade(s,id);
    const reason=owned?'Уже приобретено.':!hasExpansionUpgrade(s,baseId)?
      (earnedOfferState(s,baseId)?'Дождись завершения: ':'Сначала нужно улучшение: ')+'«'+baseTitle+'».'
      :id==='glassseedbed'&&!hasExpansionUpgrade(s,'seedrack')?'Сначала купи кассету для рассады.'
      :!surface(s)?'Вернись к усадьбе, чтобы начать улучшение.'
      :s.sapphires<price?'Не хватает сапфиров: '+(price-s.sapphires)+'.':'';
    return { id,baseId,title,price,icon,effect,text:effect,day,currency:'sapphire',available:!reason,reason,owned };
  });
}
// Private trial7 only, never on load or in a real checkout. An explicit,
// one-off test credit sufficient to compare each of the four finishes.
export function estateTrialGrant(s) {
  if (!econ(s) || !s.free.adventure) return null;
  const claimed=!!econ(s).estateGift;
  return { id:'estate',amount:550,claimed,available:!claimed };
}
// Legacy fitting: keep its chapter gate and receipt key. Unlike the new
// finishes, the existing hearth charm never required a coin upgrade.
export function hearthCharm(s) {
  if (!econ(s)) return null;
  const owned=!!econ(s).enchantedhearth, price=250;
  const reason=owned?'Уже приобретено.':expansionDay(s)<2?'Откроется со второй главы.':s.sapphires<price?
    'Не хватает сапфиров: '+(price-s.sapphires)+'.':'';
  const effect='На 15% меньше времени на новые варки до общего предела ускорения.';
  return { id:'enchantedhearth',baseId:'hearth',icon:'fire',title:'Зачарованный очаг',price,day:2,owned,currency:'sapphire',
    effect,text:effect,available:!reason,reason };
}
export function expansionPremium(s) {
  if (!econ(s)) return [];
  const bag=storageStatus(s).upgrades[0];
  return [ { ...bag,day:1,text:'Ещё 10 предметов в сумке. Сейчас: '+bag.limit+'.' }, ...estateGemOffers(s),hearthCharm(s),
    ...petCollection(s).items.filter(p=>p.demo).map(p=>({ ...p,price:p.price,currency:'ruble',
      text:({salamander:'Жар сердца: −15% остатка варки вручную; растёт через связь.',
        griffin:'Дополнительный материал за каждый четвёртый подходящий редкий сбор.',
        dragon:'Зачаровывает находки на 20% быстрее. Дополнительные тайны после Астрала.'})[p.id],
      available:p.canTest,reason:p.owned?'Демонстрация добавлена.':p.canTest?'Локальная демонстрация. Реальной оплаты нет.':
        'Откроется в главе '+p.day+'. Не оплачивается в тесте.' })),
  ];
}

const ECON = new Set([ 'ECON_BUY','ECON_LIFE_TRIAL','ECON_LIFE_RESTORE','ECON_PLANT','ECON_HARVEST',
  'ECON_WATER','ECON_PROCESS','ECON_PREMIUM','ECON_TRIAL_GIFT','ECON_BANK','ECON_RUBLE' ]);
export function isExpansionEconomyAction(type) { return ECON.has(type)||type.startsWith('TRADE_')||type.startsWith('STORE_')||type.startsWith('PET_'); }
export function applyExpansionEconomy(s,a,ok,fail) {
  const e=exp(s), q=econ(s);
  if (!q) return fail('Расширенное хозяйство недоступно.');
  const { type,id }=a;
  if (type.startsWith('TRADE_')) return applyTrade(s,a,ok,fail);
  if (type.startsWith('STORE_')) return applyExpansionStorage(s,a,ok,fail);
  if (type.startsWith('PET_')) return applyExpansionPet(s,a,ok,fail);
  const commit = (economy,message,patch={},back=s.free)=>
    ok('free',message,{ ...patch,free:{ ...back,expansion:{ ...back.expansion,economy } } });
  if (type==='ECON_BUY') {
    const def=offers.find(([k])=>k===id);
    const u=def && shopOffer(s,homeInventory(s),def);
    if (!u?.available) return fail(u?.reason||'Такого улучшения нет.');
    const spend=consumeHome(s,u.materials);
    if (!spend) return fail('Не хватает материалов.');
    let next={ ...q,upgrades:{ ...q.upgrades,[id]:u.buildMs?s.now+u.buildMs:true } };
    const patch={ inventory:spend.inventory,coins:s.coins-u.price };
    if (id==='dryer') patch.dryer=true;
    if (id==='life') patch.magic={ ...s.magic,life:2 };
    if (id==='bed2'||id==='land') {
      const point = a.target===undefined?u.plots[0]:u.plots.find(p=>p.id===a.target);
      if (!point) return fail('Выбери свободный участок.');
      const key=id==='bed2'?'bed2':'bed3';
      next={ ...next,plots:{ ...next.plots,[key]:{ x:point.x,y:point.y,crop:null } } };
    }
    if (id==='greenhouse') {
      if (a.target!==undefined && a.target!==id) return fail('Теплица стоит на отдельном участке.');
      next.plots={ ...next.plots,greenhouse:{ ...greenhousePoint,crop:null } };
    }
    const back=id==='dryer'?{ ...spend.free,upgrades:{ ...spend.free.upgrades,dryer:true } }:spend.free;
    return commit(next,u.title+' · −'+u.price+' монет'+(u.buildMs?' · Готово через '+Math.ceil(u.buildMs/1000)+' с.':''),patch,back);
  }
  if (type==='ECON_LIFE_TRIAL') {
    const t=lifeTrial(s);
    if (!t.available) return fail(t.reason);
    if (a.step!==undefined && a.step!==String(t.step)) return fail('Испытание уже перешло к другому шагу.');
    if (a.choice!==lifeSteps[t.step][1]) return fail('Свет не прошёл. Посмотри, как движется сила в корнях.');
    return commit({ ...q,lifeTrial:t.step+1 },t.step+1===t.total?'Испытание Жизни пройдено.':'Свет прошёл по корню.');
  }
  if (type==='ECON_LIFE_RESTORE') {
    const node=e.nodes?.treesap;
    if (!(s.magic.life>=2) || e.scene!=='forest' || a.target!=='treesap') return fail('Нужна Жизнь II у древнего дуба.');
    if (!(node>s.now)) return fail('Сок дуба уже восстановился.');
    if (q.lastRestore!==undefined && q.lastRestore+300000>s.now) return fail('Молодые корни ещё набираются силы.');
    return commit({ ...q,lastRestore:s.now },'Жизнь II пробудила сок дуба.',{},
      { ...s.free,expansion:{ ...e,nodes:{ ...e.nodes, treesap:s.now } } });
  }
  if (type==='ECON_BANK') return creditTestPack(s,id,ok,fail);
  if (type==='ECON_RUBLE') return applyRuble(s,a,ok,fail,grantPackEffects);
  if (type==='ECON_TRIAL_GIFT') {
    const grant=estateTrialGrant(s);
    if (!grant || grant.id!==id) return fail('Такой награды нет.');
    if (!grant.available) return fail('Тестовые сапфиры уже получены.');
    return commit({ ...q,estateGift:true },'Для теста: +'+grant.amount+' сапфиров. Без оплаты.',
      { sapphires:s.sapphires+grant.amount });
  }
  if (type==='ECON_PREMIUM') {
    if (id!=='enchantedhearth') {
      const u=estateGemOffers(s).find(x=>x.id===id);
      if (!u) return fail('Такого улучшения нет.');
      if (!u.available) return fail(u.reason);
      return commit({ ...q,upgrades:{ ...q.upgrades,[id]:true } },u.title+' · −'+u.price+' сапфиров.',
        { sapphires:s.sapphires-u.price });
    }
    const u=hearthCharm(s);
    if (!u?.available) return fail(u?.reason||'Такого улучшения нет.');
    return commit({ ...q,enchantedhearth:true },'Зачарованный очаг: −15% времени новых варок · −250 сапфиров.',
      { sapphires:s.sapphires-u.price });
  }
  if (type==='ECON_PROCESS') {
    const mill=millStatus(s);
    if (id!=='rootpowder'||!mill.available) return fail(mill.reason||'Выбери материал для помола.');
    const stock=consumeHome(s,mill.needs);
    if (!stock) return fail('Нужен живой корень.');
    const inventory={ ...stock.inventory,rootpowder:(stock.inventory.rootpowder||0)+mill.amount };
    return commit({ ...q,processed:q.processed+1 },'Порошок живого корня +'+mill.amount+'.',{ inventory },stock.free);
  }
  if (['ECON_PLANT','ECON_HARVEST','ECON_WATER'].includes(type)) {
    const g=expandedGardenStatus(s,s.now,a.rules!=='walk1'), bed=g.plots.find(p=>p.id===a.target);
    if (!g.available || !bed) return fail('Подойди к грядке у дома.');
    const patchCrop=(crop,message,patch={},back=s.free)=>{
      const state = bed.id==='bed'?q:{ ...q,plots:{ ...q.plots,[bed.id]:{ x:bed.x,y:bed.y,crop } } };
      return commit(state,message,{ ...patch,...(bed.id==='bed'?{ crop,planted:!!crop }: {}) },back);
    };
    if (type==='ECON_PLANT') {
      const p=bed.plants.find(p=>p.id===a.item);
      if (!p?.available) return fail(p?.reason||'Эту культуру здесь не посадить.');
      const spend=consumeHome(s,p.seed?{ [p.seed]:1 }:{});
      if (!spend) return fail('Не хватает семян.');
      return patchCrop({ item:p.id,plantedAt:s.now,readyAt:s.now+p.ms,...(p.glass?{ glass:true }:{}) },p.title+' · до урожая '+Math.ceil(p.ms/1000)+' с.',
        { inventory:spend.inventory,...(seedBonus(s,bed.id)?
          {packFixtures:{...s.packFixtures,seeds:s.packFixtures.seeds-1}}:{}) },spend.free);
    }
    if (type==='ECON_WATER') {
      if (!bed.water.available || !bed.water.savedMs) return fail(bed.water.reason||'Урожай почти созрел.');
      if (a.step!==undefined && a.step!==bed.water.step) return fail('На грядке уже другая посадка.');
      return patchCrop({ ...bed.crop,readyAt:bed.crop.readyAt-bed.water.savedMs,watered:true },
        'Остаток времени сократился на '+Math.ceil(bed.water.savedMs/1000)+' с.');
    }
    if (!bed.ready) return fail('Урожай ещё не готов.');
    const item=bed.item, inv={ ...s.inventory,[item]:(s.inventory[item]||0)+bed.yield };
    if (item==='lunarflower') inv.seedLunarflower=(inv.seedLunarflower||0)+1;
    return patchCrop(null,'Урожай: '+niceItem(item)+' +'+bed.yield+'.',
      { inventory:inv,harvested:true,harvests:s.harvests+1 });
  }
  return fail('Действие недоступно.');
}

export function expansionAfterAction(before,result,a) {
  const r=expansionAfterPets(before,result,a);
  if (!r?.ok || !econ(before) || a.type!=='EXP_GATHER') return r;
  const s=r.state,e=exp(s),q=e.economy;
  const tier=artifactStatus(s).tier;
  const item=a.id;
  const valid = item==='pollen'&&tier>=2 || item==='astraldust'&&tier>=3;
  if (!e.lens?.equipped || !valid || q.lensFinds[item]) return r;
  return { ...r, message:r.message+' · Лунная линза показала ещё 1: '+niceItem(item)+'.',
    state:{ ...s, inventory:{ ...s.inventory,[item]:(s.inventory[item]||0)+1 },
      free:{ ...s.free,expansion:{ ...e,economy:{ ...q,lensFinds:{ ...q.lensFinds,[item]:true } } } } } };
}
