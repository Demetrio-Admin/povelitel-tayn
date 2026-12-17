// Private trial only. The journal stores a SKU plus (for В дорогу) two
// choices, never a client-provided price, balance, benefit or receipt.
import { bankReady } from './bank.js';
import { applyExpansionPet, expansionPetStatus, petDemoPrices } from './expansionFamiliars.js';

const entries = [
  ['bag', 'Сумка путника', 50, 'start', 'bundle',
    'С собой можно взять 60 предметов вместо 50. Следующие расширения остаются в сумке.'],
  ['knife', 'Серебряный нож', 50, 'start', 'mushroom',
    'Первый сбор лесных грибов даёт ещё один гриб. Нож снова готов после начала новой варки.'],
  ['floor', 'Лунный пол', 50, 'start', 'bundle',
    'Лунный паркет в доме. Новые обычные варки на 3 с короче до остальных ускорений.'],
  ['roadPack', 'В дорогу', 90, 'start', 'bundle',
    'Два разных улучшения на выбор: сумка, серебряный нож или лунный пол. По отдельности стоят 100 ₽.'],
  ['runeBed', 'Рунная грядка', 150, 'estate', 'moon_herb',
    'Ещё одна грядка в огороде усадьбы. У неё своя посадка и свой сбор.'],
  ['forestPack', 'Лесное хозяйство', 250, 'estate', 'moon_herb',
    'Навес и второй лоток в лесном питомнике. Две независимые посадки живого корня.'],
  ['waxPack', 'Воск и камыш', 320, 'estate', 'ember',
    'Плавильня: 80 → 68 с. Рунные короба: 180 → 153 с. Уже начатые партии не меняются.'],
  ['carrier', 'Возчик с прицепом', 450, 'trade', 'bundle',
    'Федот может везти сразу два разных товара: до 4 в телеге и до 2 в прицепе за один рейс.'],
  ['clerk', 'Приказчица Инесса', 650, 'trade', 'bank',
    'Меняет цену по остатку и спросу в выбранных пределах. Комиссия 10%, новых покупателей не добавляет.'],
  ['salamander', 'Огненная саламандра', petDemoPrices.salamander, 'familiar', 'ember',
    'Вручную убирает 15% остатка варки. Сила растёт вместе с вашей связью.'],
  ['griffin', 'Серебряный грифон', petDemoPrices.griffin, 'familiar', 'gather',
    'Дополнительная находка за каждый четвёртый подходящий редкий сбор.'],
  ['dragon', 'Астральный дракон', petDemoPrices.dragon, 'familiar', 'astral_lens',
    'Зачарование на 20% быстрее. Открывает дополнительные тайны после Астрала.'],
  ['firstBrew', 'Первая варка', 100, 'pack', 'potion_stable',
    'Полка у котла на два готовых зелья и 5 флаконов для заказов. Экономия по 2 монеты за флакон.'],
  ['greenCorner', 'Зелёный уголок', 190, 'pack', 'moon_herb',
    'Два места для лунной травы. Семена ускоряют первые 4 посадки на 20%, дальше можно сажать обычную траву бесплатно.'],
  ['marketStall', 'Лавка на вырост', 290, 'pack', 'bank',
    'Ещё 2 места на витрине, новый товар и 6 флаконов для продаж в деревне. Общий спрос не меняется.'],
  ['warmHome', 'Тёплый дом', 490, 'pack', 'ember',
    'Печь, новый стол и ставни. Если жар не удался, можно попробовать ещё раз, один раз за партию.'],
  ['masterGreenhouse', 'Теплица мастера', 690, 'pack', 'moon_herb',
    'Застеклённая пристройка с отдельным лотком для лунной травы.'],
  ['dockWarehouse', 'Причальный склад', 890, 'pack', 'bundle',
    'Два ящика на пристани по 4 предмета: для местных заказов и для отправки. Отложенное не попадает на витрину.'],
  ['guild', 'Артель', 1190, 'pack', 'bank',
    'Возчик с прицепом и приказчица Инесса, а также сменные вывески для лавки и телеги.'],
  ['luxuryHome', 'Дом ведьмы: полное убранство', 1490, 'pack', 'alchemy',
    'Витражи, резные шкафы, украшенный котёл и огни у входа. На доход и сроки не влияет.'],
];
const starters = ['bag','knife','floor'];
const complete = (s,key) => {
  const value = s.free.expansion.economy.upgrades[key];
  return value === true || (Number.isSafeInteger(value) && value > 0 && value <= s.now);
};

// Old coin and sapphire receipts are left byte-for-byte unchanged. Their
// installed equivalents count as held, not a second paid slot or refund.
function rights(s) {
  const e=s.free.expansion, w=e.swampRegion?.owned;
  return { ...s.rubleOwned, ...e.pets?.licensed,
    bag:e.storage.bagLevel>=1, knife:!!s.free.premium.knife, floor:complete(s,'gemfloor'),
    forestPack:!!e.forestRegion?.owned.plot2, waxPack:!!(w?.hearth && w?.glass),
    clerk:!!e.trade?.owned.clerk };
}
function brewedWax(s) {
  if (s.free.expansion.swampRegion?.brewed>0) return true;
  // A finished manual home batch also counts, even when it was sold/used.
  let wax=false;
  for (const event of s.history) {
    if (event.type==='FREE_BREW') wax=event.kind==='REEDWAX';
    if (event.type==='COLLECT' && wax) return true;
  }
  return false;
}

export function rubleCatalog(s) {
  if (!bankReady(s)) return [];
  const e = s.free.expansion, t = e.trade, f = e.forestRegion, w = e.swampRegion;
  const have = rights(s);
  const shipped = [e.regional,f,w].some(r=>r?.shipments>0);
  const courier = e.regional?.owned.courier && shipped ? '' : 'Заверши обычный рейс Федота.';
  const clerk = !t?.opened ? 'Открой лавку у Саввы.' : !t.owned.seller ? 'Сначала найми продавца Павла.' : '';
  const floor = complete(s,'floor') ? '' : 'Сначала постели крепкий пол в доме.';
  const remaining = starters.filter(id=>!have[id]);
  const options = remaining.filter(id=>id!=='floor'||!floor);
  const locks = {
    floor,
    roadPack:remaining.length<2 ? 'Остальные улучшения уже есть. Выбери недостающее отдельно.' : options.length<2 ? floor : '',
    runeBed:s.bed ? '' : 'Сначала поставь обычную грядку в усадьбе.',
    forestPack:!f?.owned.plot ? 'Построй лесной питомник.' : !f.harvests ? 'Собери первый урожай в питомнике.' : '',
    waxPack:!w?.owned.house ? 'Построй дом на сваях.' : !w.owned.plot ? 'Поставь камышовый садок на пристани.'
      : !brewedWax(s) ? 'Свари и забери первую партию камышового воска.' : '',
    carrier:courier, clerk,
    firstBrew:s.orders>0 ? '' : 'Выполни первый оплачиваемый заказ.',
    greenCorner:s.harvests>0 ? '' : 'Собери первый урожай в усадьбе.',
    marketStall:t?.opened ? '' : 'Открой лавку у Саввы.',
    warmHome:floor || (!s.hearthRepaired ? 'Почини печь.' : ''),
    masterGreenhouse:complete(s,'greenhouse') ? '' : 'Заверши строительство обычной теплицы.',
    dockWarehouse:!w?.owned.house ? 'Построй дом на сваях.' : courier,
    guild:have.carrier || have.clerk ? 'Сотрудник уже есть. Второго можно нанять отдельно.' : clerk || courier,
    luxuryHome:['floor','window','roof'].every(id=>complete(s,id)) ? '' : 'Закончи ремонт пола, окна и крыши.',
  };
  return entries.map(([id,title,nominal,category,icon,copy])=>{
    const owned=!!have[id];
    let price=nominal, text=copy, lock=locks[id] || '';
    if (category==='familiar') {
      const pet=expansionPetStatus(s,id);
      if (!pet?.canTest) lock='Предложение откроется в главе '+pet?.day+'.';
    }
    if (id==='waxPack' && !owned) {
      if (w?.owned.hearth) { price=150; text='Плавильня уже есть. Только рунные короба: новый камыш растёт 153 вместо 180 с.'; }
      if (w?.owned.glass) { price=190; text='Короба уже есть. Только плавильня: новая партия воска за 68 вместо 80 с.'; }
    }
    const obsolete=!owned && (id==='roadPack' && remaining.length<2 || id==='guild' && !!(have.carrier||have.clerk));
    const reason=owned ? 'Уже есть.' : lock;
    return { id,title,price:s.rublePrices?.[id] ?? price,nominal,category,icon,currency:'ruble',
      text,owned,obsolete,available:!reason,reason,choices:id==='roadPack' ? options : [] };
  });
}

// Never read quantities, prices or identities of rewards from the UI.
export function applyRuble(s,a,ok,fail,grantPackEffects) {
  if (a.type!=='ECON_RUBLE'||!bankReady(s)) return fail('Магазин откроется после спасения малиновки.');
  if (['target','item','hero','spell','orderId','kind','step'].some(k=>a[k]!==undefined))
    return fail('Проверь состав набора.');
  const row=rubleCatalog(s).find(q=>q.id===a.id);
  if (!row?.available) return fail(row?.reason||'Нет такого предложения.');
  const {id}=row;
  const grants=[id];
  if (id==='roadPack') {
    const pair=typeof a.choice==='string' ? a.choice.split(',') : [];
    if (pair.length!==2 || pair[0]===pair[1] || !pair.every(k=>row.choices.includes(k)))
      return fail('Выбери два разных доступных улучшения.');
    grants.push(...pair);
  } else if (a.choice!==undefined) return fail('Выбери предложение без дополнений.');
  if (id==='guild') grants.push('carrier','clerk');
  if (row.category==='familiar') {
    // Share the established unlock, duplicate and one-active-familiar rules.
    const demo=applyExpansionPet(s,{type:'PET_DEMO',id,rules:a.rules},ok,fail);
    if (!demo.ok) return demo;
    s=demo.state;
  }
  const free={...s.free}, e=free.expansion={...free.expansion};
  const owned={...s.rubleOwned};
  for (const grant of grants) {
    owned[grant]=true;
    if (grant==='bag') e.storage={...e.storage,bagLevel:1};
    if (grant==='knife') free.premium={...free.premium,knife:true};
    if (grant==='floor') e.economy={...e.economy,upgrades:{...e.economy.upgrades,gemfloor:true}};
    if (grant==='forestPack') e.forestRegion={...e.forestRegion,owned:{...e.forestRegion.owned,plot2:true}};
    if (grant==='clerk') e.trade={...e.trade,owned:{...e.trade.owned,clerk:true}};
    if (grant==='waxPack') {
      const parts={...e.swampRegion.owned};
      if (!parts.hearth) parts.hearth=parts.gemhearth=true;
      if (!parts.glass) parts.glass=parts.gemglass=true;
      e.swampRegion={...e.swampRegion,owned:parts};
    }
  }
  let next={...s,free,rubleOwned:owned,rublePrices:{...s.rublePrices,[id]:row.price}};
  if (row.category==='pack' || id==='runeBed' || id==='forestPack') next=grantPackEffects(next,id);
  return ok('free',row.title+' · добавлено. Тест: 0 ₽, без списаний.',next);
}
