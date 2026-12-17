import { applySapphireFamiliar } from './sapphireFamiliars.js';
// The expansion adds progression to the existing one-slot familiar system.
// The adventure module owns selection and story gates; this module owns
// optional skills, deduplicated bond XP and local demo entitlements.
import { expansionFamiliars, expansionSource } from './expansionProgress.js';

export const PET_RANKS = Object.freeze([0,15,75,250,700]);
export const PET_PRICES = Object.freeze([0,50,250,850,2500]);
const ROMAN = ['','I','II','III','IV','V'];
export const petDemoPrices = Object.freeze({ salamander:500, griffin:1500, dragon:3000 });
const items = { rare:'светящийся гриб', frost:'морозник', waterlily:'кувшинка',
  forestroot:'живой корень', pollen:'серебряная пыльца', treesap:'сок древнего дерева', mistmint:'туманная мята',
  lunarflower:'лунный цветок', mistflower:'туманный цветок', astraldust:'астральная пыль',
  herb:'лунная трава', resin:'смола', mushroom:'лесной гриб', dust:'руническая пыль' };
const branch = (id,title,materials,first,second,action=false) => ({ id,title,materials,first,second,action });
const branches = {
  kapel: [],
  veresk: [
    branch('roots','Чутьё корней',{ forestroot:1 },'Находит живые корни и поднимает корневую переправу.',
      'Один раз находит тайник с двумя живыми корнями у древнего дуба.',true),
    branch('cover','Лесной покров',{ pollen:1 },'Замечает ослабленные деревья.',
      'Ускоряет восстановление сока древнего дуба на 50% остатка, один раз за сбор.',true),
    branch('seeds','Семена леса',{ lunarflower:1 },'Узнаёт семена лесных растений.',
      'У ожившего дуба научит растить корень дома без покупки селекции и даст один корень.',true),
  ],
  owl: [
    branch('gaze','Лунный взор',{ mistflower:1 },'Сова видит, где отражение не совпадает с настоящим знаком.',
      'Раскрывает скрытый тайник у руин, в нём 1 астральная пыль.',true),
    branch('echo','Эхо прошлого',{ pollen:1 },'Показывает первый магический след в руинах.',
      'Открывает дополнительное воспоминание о магистре.',true),
    branch('stars','Звёздное чутьё',{ astraldust:1 },'Различает россыпь астральной пыли.',
      'Дополнительная астральная пыль на каждом третьем подходящем сборе.'),
  ],
  kryazh: [
    branch('strength','Каменное плечо',{ forestroot:1 },'Может удержать тормоз тележки в пекарском переулке.',
      'На тракте приподнимает плиту у переправы. Под ней два живых корня, один раз.',true),
    branch('patience','Выдержка',{ mistmint:1 },'Держит противовес, пока ты у рычага.',
      'На тракте держит шлюз полива. Сокращает остаток роста туманной мяты на 40% один раз за сбор.',true),
    branch('cache','Каменные тайники',{ dust:1 },'Может открыть тайник на станции с одной рунической пылью.',
      'Открывает второй тайник в нише за фреской у мельника: одна астральная пыль.',true),
  ],
  salamander: [
    branch('heat','Жар сердца',{ resin:2 },'Один раз за варку вручную убирает 15% оставшегося времени.',
      'Один раз за варку вручную убирает 25% оставшегося времени.',true),
    branch('temper','Закалка',{ dust:1 },'Чуть расширяет точную зону жара: на 2 п.п. с каждой стороны.',
      'Расширяет точную зону жара на 5 п.п. с каждой стороны.'),
    branch('clean','Чистое пламя',{ herb:2 },'Саламандра учится удерживать чистый жар.',
      'Каждая четвёртая обычная варка экономит один ингредиент, если мерная ложка ещё не сработала.'),
  ],
  griffin: [
    branch('vision','Острый взор',{ pollen:1 },'Показывает открытые редкие источники.',
      'Показывает, какие из открытых редких источников уже восстановились.'),
    branch('favor','Благосклонность ветра',{ treesap:1 },'Дополнительный материал на каждом четвёртом подходящем редком сборе.',
      'Дополнительный материал на каждом третьем подходящем редком сборе.'),
    branch('wind','Попутный ветер',{ mistflower:1 },'Под открытым небом скорость +8%.',
      'Под открытым небом скорость +16%.'),
  ],
  dragon: [
    branch('resonance','Резонанс',{ astraldust:1 },'Время зачарования линзы и артефакта на 20% меньше.',
      'Время зачарования линзы и артефакта на 30% меньше.'),
    branch('forge','Звёздная кузница',{ dust:1 },'Помогает настраивать артефакты после Астрала.',
      'На усовершенствование артефакта нужно на 1 астральную пыль меньше.'),
    branch('call','Астральный зов',{ mistflower:1 },'После Астрала подсказывает необязательную находку у руин.',
      'Показывает вдобавок отражение занятия древних магистров.',true),
  ],
};

export const newExpansionPets = () => ({ licensed: {}, entries: {} });
const eOf = s => s.free?.expansion;
const petsOf = s => eOf(s)?.pets;
const entryOf = (s,id) => petsOf(s)?.entries?.[id] || { xp:0, seen:{}, levels:{}, charges:0, progress:{} };
const unlockDay = id => id==='salamander'?2:3;
const currentDay = s => {
  const e = eOf(s);
  return e?.forest?.done ? 3 : e?.lens?.owned && (s.magic.fire>=2 || s.magic.telekinesis>=2) ? 2 : 1;
};
export function activeFamiliarId(s) { return eOf(s) ? expansionFamiliars(s).active : null; }
export function familiarSkill(s,id,skill) {
  return eOf(s) && Object.hasOwn(branches,id) && expansionFamiliars(s).owned[id] ? entryOf(s,id).levels[skill] || 1 : 0;
}
const isActive = (s,id) => activeFamiliarId(s)===id;
const patchEntry = (s,id,next) => {
  const e=eOf(s), pets=e.pets;
  return { ...s.free, expansion:{ ...e, pets:{ ...pets, entries:{ ...pets.entries, [id]:next } } } };
};

function abilityStatus(s,id,key,level,legacy) {
  const e=eOf(s), p=entryOf(s,id).progress;
  let reason = !isActive(s,id) ? 'Сначала позови этого фамильяра.' : '';
  let step = null;
  let orderId = null;
  if (id==='salamander' && key==='heat') {
    const b=s.brewing;
    orderId = b?.orderId || null;
    const remaining = Math.max(0,(b?.readyAt ?? s.now)-s.now);
    const savedMs = Math.floor(remaining*(level===2?.25:.15));
    reason ||= !legacy && e?.scene ? 'Вернись к котлу в усадьбе.'
      : !b ? 'Сначала начни варку.' : b.salamander ? 'Саламандра уже помогла с этой партией.'
      : !savedMs ? 'Варка уже закончилась.' : '';
    return { available:!reason,reason,step,orderId,savedMs };
  }
  if (id==='veresk') {
    if (level<2) reason ||= 'Нужно изучить вторую ступень.';
    if (key==='cover') {
      const remaining = Math.max(0,(e?.nodes?.treesap || 0)-s.now);
      step = String(e?.nodes?.treesap || 0);
      reason ||= e?.scene!=='forest' ? 'Подойди к древнему дубу в лесу.'
        : !remaining ? 'Сок уже можно собрать.' : p.cover===step ? 'На этот сбор Вереск уже помог.' : '';
      return { available:!reason,reason,step,orderId,savedMs:Math.floor(remaining/2) };
    }
    reason ||= e?.scene!=='forest' || !e.forest?.restored ? 'Сначала подойди к ожившему древнему дубу.'
      : p[key] ? 'Уже использовано.' : '';
  }
  if (id==='kryazh') {
    if (key==='cache') {
      reason ||= !p.cache ? (e.scene==='station' ? '' : 'Первый тайник на станции.')
        : level<2 ? 'Для второго тайника нужна вторая ступень.' : p.niche ? 'Оба тайника уже открыты.'
        : e.scene!=='chamber'||!e.late?.niche ? 'Открой Астралом II нишу в комнате мельника.' : '';
      step = p.cache ? 'niche' : 'cache';
    } else {
      reason ||= level<2 ? 'Нужна вторая ступень.' : e.scene!=='road' ? 'Иди на торговый тракт.' : '';
      if (key==='patience') {
        const remaining = Math.max(0,(e?.nodes?.mistmint || 0)-s.now);
        step = String(e.nodes.mistmint || 0);
        reason ||= !remaining ? 'Мяту уже можно собрать.' : p.patience===step ? 'На этот сбор Кряж уже помог.' : '';
        return { available:!reason,reason,step,orderId,savedMs:Math.ceil(.4*remaining) };
      }
      if (p.strength) reason ||= 'Плиту уже подняли.';
    }
  }
  if (id==='owl' || id==='dragon') {
    if (id==='owl' && level<2) reason ||= 'Нужно изучить вторую ступень.';
    if (!s.magic.astral || !e?.swamp?.done) reason ||= 'Сначала освободи сову и освой Астрал I.';
    else if (e.scene!=='swamp') reason ||= 'Подойди к отражениям в затопленных руинах.';
    else if (id==='dragon' ? p['call'+level] : p[key]) reason ||= 'Уже исследовано.';
  }
  return { available:!reason,reason,step,orderId };
}

function bondStatus(s,id,owned,legacy) {
  const p = entryOf(s,id);
  const old = id==='kapel' && owned ? (s.free.adventure?.claimed ? 10 : 0)+5*(s.free.adventure?.familiar?.marks?.length || 0) : 0;
  const xp = owned ? p.xp+old : 0;
  const rank = owned ? PET_RANKS.filter(n=>xp>=n).length : 0;
  const nextXP = PET_RANKS[Math.max(1,rank)] ?? null;
  const status = (branches[id] || []).map(b=>{
    const level = owned ? familiarSkill(s,id,b.id):0;
    const tiers = PET_RANKS.map((threshold,i)=>{
      const step=i+1, materials = step===2 ? { ...b.materials } : {};
      const have = step<=level, future=step>2, price=PET_PRICES[i];
      const missing = Object.entries(materials).find(([key,n])=>(s.inventory[key] || 0)<n);
      const reason = !owned ? 'Сначала познакомься с фамильяром.' : have ? 'Уже изучено.'
        : future ? 'Ступень запланирована, сейчас недоступна.' : step!==2 ? 'Откроется после знакомства.'
        : xp<threshold ? 'Связь: '+xp+'/'+threshold+' опыта.'
        : s.coins<price ? 'Не хватает монет: '+(price-s.coins)+'.'
        : missing ? 'Не хватает: '+items[missing[0]]+' × '+(missing[1]-(s.inventory[missing[0]]||0))+'.' : '';
      return { level:step,rankLabel:ROMAN[step],price,xp:threshold,materials,owned:have,future,reason,
        available:!reason,effect:step===1 ? b.first : step===2 ? b.second : 'Будущая ступень; пока без игрового эффекта.' };
    });
    const extra = b.action ? abilityStatus(s,id,b.id,level,legacy) : null;
    return { id:b.id,title:b.title,level,next:tiers[level]??null,tiers,ability:extra,
      effect:level>=2?b.second:b.first };
  });
  return { xp,rank,rankLabel:ROMAN[rank],nextXP,charges:p.charges, branches:Object.fromEntries(status.map(b=>[b.id,b])),
    boost:{ price:20, charges:p.charges, available:owned&&isActive(s,id)&&!p.charges&&s.sapphires>=20,
      reason: !owned ? 'Сначала познакомься.' : !isActive(s,id) ? 'Сначала позови фамильяра.' :
        p.charges ? 'Действует ещё на '+p.charges+' новых действий.' :
        s.sapphires<20 ? 'Не хватает сапфиров: '+(20-s.sapphires)+'.' : '' },
    memories:{ ...p.progress } };
}

export function expansionPetStatus(s,id,now=s.now,legacy=false) {
  if (Number.isSafeInteger(now) && now>s.now) s={...s,now};
  const sel=expansionFamiliars(s);
  if (!Object.hasOwn(sel.owned,id)) return null;
  const present=sel.owned[id];
  const row = { id,title:sel.names[id],name:sel.names[id],owned:present,present,
    active:sel.active===id,demo:Object.hasOwn(petDemoPrices,id),currency:Object.hasOwn(petDemoPrices,id)?'ruble':null,
    price:petDemoPrices[id]??0,day:Object.hasOwn(petDemoPrices,id)?unlockDay(id):id==='trill'?11:id==='kryazh'?7:id==='owl'?3:id==='veresk'?2:1 };
  return { ...row, canTest: !!petsOf(s)&&row.demo&&!present&&currentDay(s)>=row.day,
    ...bondStatus(s,id,present,legacy),
    sightings:id==='griffin'&&row.active?griffinSightings(s):[] };
}

function griffinSightings(s) {
  const actualTimes=familiarSkill(s,'griffin','vision')>=2;
  const rows=[];
  if (s.trailOpen) rows.push({ item:'rare',title:'Светящийся гриб',scene:'Грибная тропа',
    remainingMs:Math.max(0,(s.nodes.rare?.readyAt||0)-s.now),target:'rare' });
  if (s.springOpen) rows.push({ item:'frost',title:'Морозник',scene:'Тёплый источник',
    remainingMs:Math.max(0,(s.nodes.frost?.readyAt||0)-s.now),target:'frost' });
  for (const id of ['pollen','treesap','mistflower','astraldust','mistmint']) {
    const r=expansionSource(s,id);
    if (r?.visible) rows.push({ item:id,title:r.title,scene:r.scene==='road'?'Тракт':r.scene==='forest'?'Лес':'Болота',remainingMs:r.remainingMs,
      target:r.scene==='road'?'trade-road':r.scene==='forest'?'forest-gate':'swamp-gate' });
  }
  return rows.map(({remainingMs,...row})=>({...row,ready:actualTimes?!remainingMs:null,
    remainingMs:actualTimes?remainingMs:null}));
}

export function petCollection(s) {
  if (!eOf(s)) return { active:null,items:[],owned:{} };
  const sel=expansionFamiliars(s), list=Object.keys(sel.owned).map(id=>expansionPetStatus(s,id));
  return { active:sel.active,items:list,owned:{ ...sel.owned } };
}

function award(p,mark,base,boostOnly=false) {
  if (p.seen[mark]) return [p,0];
  const boosted = p.charges>0;
  if (boostOnly && !boosted) return [p,0];
  const xp = boostOnly?base*.5:boosted?base*1.5:base;
  return [{ ...p, xp:p.xp+xp, charges:p.charges-Number(boosted), seen:{ ...p.seen,[mark]:true } },xp];
}

export function applyExpansionPet(s,a,ok,fail) {
  if(a.type==='PET_SAPPHIRE')return applySapphireFamiliar(s,a,ok,fail);
  const e=eOf(s);
  const id = a.type==='PET_DEMO' ? a.id : a.target;
  const q = petsOf(s) && expansionPetStatus(s,id,s.now,a.rules!=='walk1');
  if (!q) return fail('Выбери фамильяра.');
  const p = entryOf(s,id);
  const commit = (next, message, patch = {}) => ok('free',message,{ free:patchEntry(s,id,next), ...patch });
  if (a.type==='PET_DEMO') {
    if (!q.canTest) return fail(q.owned?'Демонстрация уже открыта.':'Предложение откроется в следующей главе.');
    if (a.choice!==undefined && a.choice!=='activate') return fail('Это локальная демонстрация, оплатить её нельзя.');
    return ok('free','Демонстрация добавлена в коллекцию. Реальных списаний нет.',{
      free:{ ...s.free, expansion:{ ...e,pets:{ ...e.pets,licensed:{ ...e.pets.licensed,[id]:true } } } },
    });
  }
  if (!q.owned) return fail('Этого фамильяра пока нет в коллекции.');
  if (a.type==='PET_BOOST') {
    if (!q.boost.available) return fail(q.boost.reason);
    return commit({...p,charges:5},'Следующие 5 новых достижений дадут на 50% больше опыта связи · −20 сапфиров.',
      { sapphires:s.sapphires-20 });
  }
  if (a.type==='PET_UPGRADE') {
    if (!Object.hasOwn(q.branches,a.id)) return fail('Выбери умение.');
    const b=q.branches[a.id], u=b.next;
    if (!u?.available || u.level!==2) return fail(u?.reason || 'Другой ступени пока нет.');
    if (a.step!==undefined && a.step!==String(u.level)) return fail('Проверь ступень умения.');
    const inventory={ ...s.inventory };
    for (const [k,v] of Object.entries(u.materials)) inventory[k]-=v;
    return commit({ ...p,levels:{ ...p.levels,[a.id]:u.level } },b.title+' II · −'+u.price+' монет',
      { inventory,coins:s.coins-u.price });
  }
  if (a.type!=='PET_ABILITY' || !Object.hasOwn(q.branches,a.id)) return fail('Такого умения нет.');
  const b=q.branches[a.id], ability=b.ability;
  if (!ability?.available) return fail(ability?.reason || 'Это умение действует само.');
  if (ability.step!==null && a.step!==ability.step) return fail('Проверь текущее состояние объекта.');
  if (ability.orderId!==null && a.orderId!==ability.orderId) return fail('Эта варка уже закончилась.');
  const key=a.id;
  const usage=id==='dragon' ? 'call'+b.level : id==='kryazh' && key==='cache' ? ability.step : key;
  const accelerated = key==='cover' ? 'treesap' : key==='patience' ? 'mistmint' : null;
  let next={ ...p,progress:{ ...p.progress,[usage]:accelerated?String(e.nodes[accelerated]-ability.savedMs):true } };
  const [earned,xp]=award(next,'ability-'+usage,5);
  next=earned;
  const suffix=xp?' · Связь +'+xp+' опыта.':'';
  const inv = (k,n)=>({ ...s.inventory,[k]:(s.inventory[k]||0)+n });
  if (id==='salamander') return commit(next,'Жар сердца: −'+Math.ceil(ability.savedMs/1000)+' с.'+suffix,
    { brewing:{ ...s.brewing, readyAt:s.brewing.readyAt-ability.savedMs,salamander:true } });
  if (accelerated) {
    const free=patchEntry(s,id,next), exp=free.expansion;
    const text=accelerated==='treesap'?'Лесной покров: сок дуба восстановится раньше.':'Кряж придержал шлюз: туманная мята вырастет раньше.';
    return commit(next,text+suffix,{
      free:{ ...free,expansion:{ ...exp,nodes:{ ...exp.nodes,[accelerated]:exp.nodes[accelerated]-ability.savedMs } } },
    });
  }
  if (id==='veresk') {
    if (key==='roots') return commit(next,'Под корой найдены два живых корня.'+suffix,{ inventory:inv('forestroot',2) });
    return commit(next,'Вереск показал, как выращивать живой корень. +1 живой корень.'+suffix, { inventory:inv('forestroot',1) });
  }
  if (id==='kryazh') {
    if (key==='strength') return commit(next,'Под плитой два живых корня.'+suffix,{ inventory:inv('forestroot',2) });
    return usage==='niche' ? commit(next,'Кряж приподнял дно ниши. Астральная пыль +1.'+suffix,{ inventory:inv('astraldust',1) })
      : commit(next,'В кладке станции нашлась руническая пыль +1.'+suffix,{ inventory:inv('dust',1) });
  }
  if (id==='owl') return key==='gaze' ? commit(next,'В свете совы проявилась ниша в стене. Астральная пыль +1.'+suffix,
    { inventory:inv('astraldust',1) }) : commit(next,'Эхо: к чаше у руин подходит человек в вывернутом плаще Гильдии.'+suffix);
  return commit(next,b.level===2?'Звёздное отражение показало пустое место в круге магистров. Астральная пыль +1.'+suffix
    :'Астральный зов: в воде у дальней ступени остался звёздный песок. Астральная пыль +1.'+suffix,
    { inventory:inv('astraldust',1) });
}

const rareIDs = new Set(['rare','frost','waterlily','pollen','treesap','mistflower','astraldust','mistmint']);
export function petHeatWindow(s) {
  return isActive(s,'salamander') ? familiarSkill(s,'salamander','temper')>=2?.05:.02 : 0;
}
export function petWalkMultiplier(s) {
  const e=eOf(s), outside=!e?.scene || e.walked && e.scene!=='chamber';
  return isActive(s,'griffin') && outside ? (familiarSkill(s,'griffin','wind')===2?1.16:1.08) : 1;
}
export function petEnchantMs(s,ms) {
  return isActive(s,'dragon') ? Math.round(ms*(familiarSkill(s,'dragon','resonance')===2?.7:.8)):ms;
}
export function petForge(s) { return isActive(s,'dragon') && familiarSkill(s,'dragon','forge')>=2; }
export function petSaving(s) { return isActive(s,'salamander') && familiarSkill(s,'salamander','clean')>=2; }

// Only real, meaningful effects. Same discovery, first crop species, first
// use of a recipe or first sale in that market cannot grant XP again.
export function expansionAfterPets(before,result,a) {
  const next=result?.state;
  if (!result?.ok || !petsOf(before) || !petsOf(next) || a.type.startsWith('PET_') || a.type.startsWith('STORE_')) return result;
  const b=eOf(before), e=eOf(next), active=activeFamiliarId(next);
  let id=active, mark=null, amount=5, bonus=null, override=null, n=entryOf(next,id), boostOnly=false;
  const gathered = a.type==='EXP_GATHER' ? a.id : a.type==='FOX_WATER_HARVEST' ? 'waterlily'
    : a.type==='GATHER' && rareIDs.has(a.id) ? a.id
    : a.type==='CAST' && /^(?:dust|resin)[12]$/.test(a.target||'') ? a.target : null;
  // Renewing resource counters only count a validated action and are
  // committed only when the capacity wrapper accepts the complete pickup.
  if (gathered && rareIDs.has(gathered) && (id==='griffin'||id==='owl'&&gathered==='astraldust'&&familiarSkill(next,'owl','stars')===2)) {
    const k=id==='owl'?'stars':'favor', limit=id==='owl'||familiarSkill(next,'griffin','favor')===2?3:4;
    const count=(n.progress[k]||0)+1;
    n={ ...n, progress:{ ...n.progress,[k]:count % limit } };
    override=n;
    if (count>=limit) bonus=gathered;
  }
  if (!b.forest?.veresk && e.forest?.veresk) { id='veresk'; mark='rescue'; }
  else if (!b.swamp?.owl && e.swamp?.owl) { id='owl'; mark='rescue'; }
  else if (!b.late?.station.kryazh && e.late?.station.kryazh) { id='kryazh'; mark='contract'; }
  else if (id==='hedgehog' && a.type==='FOREST_EVENT') mark='forest-'+a.id+'-'+a.choice;
  else if (id==='moth' && a.type==='FREE_BREW' && a.choice==='moth') mark='scarce-ink-'+a.kind;
  else if (id==='magpie' && ['TRADE_DELIVER','FREE_SELL'].includes(a.type)) mark='trade-'+(a.id||a.target||'order').split(':')[0];
  else if (id==='hare' && a.type==='SWAMP_EVENT') mark='swamp-'+a.id+'-'+a.choice;
  else if (id==='kryazh' && a.type==='EXP_WALK' && ['forest','road','town'].includes(a.target)) mark='explore-'+a.target;
  else if (id==='kryazh' && a.type==='EXP_PUZZLE' && a.id==='balance-lock') mark='task-brake';
  else if (id==='veresk' && a.type==='EXP_PUZZLE' && a.id==='bridge-roots') mark='task-bridge';
  else if (id==='owl' && a.type==='EXP_PUZZLE' && ['wheel-track','road-seal','vial','astral-niche'].includes(a.id)) mark='task-'+a.id;
  else if (id==='kapel' && a.type==='FOX_CACHE' && !before.free.adventure?.claimed && next.free.adventure?.claimed) {
    mark='cache-legacy'; amount=10; boostOnly=true;
  } else if (id==='kapel' && (next.free.adventure?.familiar?.marks?.length||0)>(before.free.adventure?.familiar?.marks?.length||0)) {
    mark='lesson-legacy-'+a.target; boostOnly=true;
  } else if (id && gathered) {
    const likes=id==='griffin'?rareIDs.has(gathered) : id==='veresk'?['forestroot','pollen','treesap'].includes(gathered)
      : id==='owl'||id==='dragon'?['astraldust','mistflower'].includes(gathered)
      : id==='kryazh'?['mistmint','forestroot'].includes(gathered) : false;
    if (likes) mark='gather-'+gathered;
  } else if (id==='veresk' && (!b.forest?.roots && e.forest?.roots || !b.forest?.restored && e.forest?.restored ||
    !b.swamp?.roots && e.swamp?.roots)) {
    mark='task-'+a.id;
  } else if (id==='kapel' && (!b.swamp?.water && e.swamp?.water || !b.garden?.done && e.garden?.done)) {
    mark='task-'+a.id;
  } else if (id && a.type==='FREE_SELL' && next.orders>before.orders) {
    const [,kind,n]=/^job-(R|O|M|L|F|T|P|B|A)-(\d+)$/.exec(a.orderId||'')||[];
    if (kind && (id==='veresk'&&['R','O'].includes(kind)||id==='owl'&&['M','L'].includes(kind)||
      id==='dragon'&&['M','L'].includes(kind)||id==='kapel'&&['F','T'].includes(kind)||
      id==='griffin'&&['F','T','R','O','M','L'].includes(kind)))
      mark='contract-'+kind+'-'+(Number(n)%2);
  } else if (id==='salamander' && a.type==='FREE_BREW' && next.brewing) {
    mark='recipe-'+next.brewing.recipe.kind;
  } else if (id==='dragon' && a.type==='ECON_BUY' && ['lens','artifact'].includes(a.id)) {
    mark='enchant-'+a.id;
  }
  if (!id || !mark && !override) return result;
  const p=override || entryOf(next,id);
  const [earned,xp]=mark?award(p,mark,amount,boostOnly):[p,0];
  if (!xp && !override) return result;
  const spec=expansionPetStatus(next,id);
  return { ...result,message:result.message+(xp?' · '+spec.name+': связь +'+xp+' опыта':'')+
    (bonus?' · '+spec.name+' нашёл ещё 1: '+(items[bonus]||bonus)+'.':''),
    state:{ ...next, free:patchEntry(next,id,earned), inventory:bonus
      ? { ...next.inventory,[bonus]:(next.inventory[bonus]||0)+1 } : next.inventory } };
}
