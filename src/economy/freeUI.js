import './freeUI.css';
import { art as images, entities } from './worldData.js';
import { neighbours } from './village.js';
import { money } from './villageUI.js';
import { getGoal, growthStatus, TERMS } from './state.js';
import {
  freeBoard, freeRecipes, freeUpgrades, freePremium, freeSource, freeTrial, freeLevel, freeItems,
} from './freeEconomy.js';

// The ledger owns quantities, payouts, unlocked recipes and trial progress.
// This layer only remembers which sheet is open and what to show on the map.
const sprite = file => './assets/sprites/icon_' + file + '.webp';
const art = key => images[key] ? './' + images[key] : sprite('journal');
const seconds = ms => Math.ceil(ms / 1000) + ' с';
const secondary = {secondary: true};
const people = {
  goran: ['Горан', 'Охотник', 'npc-goran', 'Она вернулась. Вьёт гнездо у моего окна. А ведь в городе даже флакона для неё пожалели.'],
  veda: ['Веда', 'Травница', 'npc-veda', 'Всю весну под окном ничего не росло. Посадила один кустик лунной травы, и теперь ступеньки не видно.'],
  cart: ['Лекарь', 'Лесной тракт', 'stall', 'Укладываю флаконы в овечью шерсть. Иначе после первой же кочки везёшь в деревню мокрую телегу.'],
  daughter: ['Лада', 'Дочь паромщика', 'npc_ilaria', 'Я просыпаюсь от скрипа причала. Значит, папа вернулся. А вот он наш дом с воды не всегда видит.'],
  ferryman: ['Савва', 'Паромщик', 'savva', 'Вчера перевозил гуся. Сперва он отобрал у меня завтрак. А потом ещё и на весло уселся.'],
  ...Object.fromEntries(neighbours.map(v => [v.id, [v.name, v.role, v.k, v.greeting]])),
};
const upgradeIcon = {
  hearth: art('hearth-lit'), bed: art('bed'), sickle: sprite('gather'), mortar: art('mortar'),
  fire: sprite('fire'), tk: sprite('telekinesis'), pot: art('pot-upgrade'), growth: sprite('ember'),
  yield: sprite('moon_herb'), dryer: art('dryer'), knife: sprite('gather'), spoon: sprite('alchemy'),
  tray: sprite('bundle'), case: sprite('bank'),
};
const paths = {
  fire: { title: 'Огонь', name: 'fire', target: 'spring', item: 'frost', kind: 'T',
    first: 'Зажечь печку, прогреть смолу на дереве.', second: 'Растопить лёд у родника. На берегу расцветёт морозник для согревающего состава.',
    journey: 'К замёрзшему роднику', unlocked: 'springOpen', gate: 'ice' },
  tk: { title: 'Телекинез', name: 'telekinesis', target: 'trail', item: 'rare', kind: 'F',
    first: 'Сдвинуть бревно, снять пыль с рунного камня.', second: 'Поднять валун на Грибной тропе. За ним растёт светящийся гриб для фонаря.',
    journey: 'К валуну', unlocked: 'trailOpen', gate: 'moss-rock' },
};
const waypoints = { rare:'trail', frost:'spring', mushroom1:'log' };
const scrollRow = (action, src, title, detail, status = '', mode = '') =>
  `<button type="button" class="folio-row ${mode}" data-action="${action}">
    <img alt="" src="${src}"><span><strong>${title}</strong><small>${detail}</small>${status ? `<em>${status}</em>` : ''}</span><i aria-hidden="true">›</i>
  </button>`;
const side = (title,action) => `<button class="folio-link" type="button" data-action="${action}">${title}</button>`;
const sub = heading => `<h3 class="folio-heading">${heading}</h3>`;
const stack = (...rows) => `<div class="folio-list">${rows.filter(Boolean).join('')}</div>`;
const pair = (text,status) => `<div class="folio-line"><span>${text}</span><b>${status}</b></div>`;

export function createFreeUI({
  read, where, now, clock, sheet, closeSheet, btn, actions, dispatch, walk, startPlacement,
  toast, itemImg, name, img, stats, row, coin, gems, reward, note, timerMarkup, optionSwitch,
  settings, saveSettings, recipeSheet, cast, useSpell, clientErrand, icon,
}) {
  const account = () => money(read().coins);
  const product = item => freeItems[item]?.title || name(item);
  const known = id => freeUpgrades(read()).find(u => u.id === id);
  const recipe = kind => freeRecipes(read()).find(r => r.kind === kind);
  const card = id => freeBoard(read()).find(o => o.id === id);
  const label = o => `${product(o.product)} × ${o.count}`;
  const path = id => { closeSheet(); if (!walk(id)) toast('Сейчас туда не пройти. Проверь путь в журнале.',true); };
  const pathButton = (id, text, opts = {}) => btn(text,'walk-'+id,opts);
  const amount = (item,n) => (read().inventory[item] || 0) + ' / ' + n;
  const active = () => read().stage === 'free';
  const formatSeconds = ms => ms > 0 ? clock(ms) : 'Готово';
  const timer = (ms, ready = 'Готово') => `<span data-remaining="${ms}" data-ready="${ready}">${ms > now() ? clock(ms - now()) : ready}</span>`;
  const personPic = target => ['goran','veda'].includes(target)
    ? './assets/economy/ui/portrait-'+target+'.webp' : art(people[target]?.[2] || 'board');

  function welcome() {
    sheet('handoff','Первый полёт','У крыльца',
      `<div class="folio-bird">${img(art('robin'))}<p>Малиновка рванулась вверх и села на вывеску. Горан молча снял шапку.</p></div>
      <p>«Слышишь? Это она. Первая, кому твоя печать из гильдии и даром не нужна», — мурлыкнул Уголёк.</p>
      ${reward(coin(TERMS.help),gems(5))}
      ${note('Горан просит ещё два настоя для лесников. Это 40 монет чистыми. Хватит на первую грядку. А можно накопить на новую силу.')}
      ${actions(btn('Посмотреть заказы','village'),btn('Исследовать поляну','close',secondary))}`);
  }

  function progress() {
    const s = read(), level = freeLevel(s);
    return `<div class="folio-progress">${pair('Уровень '+level.level,`${s.xp} / ${level.nextXP} опыта`)}
      <progress value="${s.xp}" max="${level.nextXP}"></progress></div>`;
  }
  function pendingErrands(s) {
    const pending = neighbours.filter(v => s.village?.[v.id]?.accepted);
    return pending.length ? sub('Личные поручения')+stack(...pending.map(v=>
      scrollRow('walk-'+v.id,personPic(v.id),v.title,v.name,'Встретиться'))) : '';
  }
  function journal() {
    const s = read(), goal = getGoal(s), accepted = freeBoard(s).filter(o => o.accepted);
    const saved = settings.saving && known(settings.saving);
    sheet('book','Журнал','Личные цели и поручения',
      `<div class="notice journal-goal"><b>${goal.title}</b><br><span id="eco-journal-detail">${goal.detail}</span></div>
      ${btn('Идти к цели','go')}
      <div class="journal-options">${optionSwitch('Задание на экране','toggle-quest',settings.questVisible)}
      ${optionSwitch('Путь на карте','toggle-route',settings.guideVisible)}</div>
      ${saved && !saved.owned ? sub('На что коплю')+upgradeRow(saved) : ''}
      ${accepted.length ? sub('Мои заказы')+stack(...accepted.map(orderRow)) : ''}${pendingErrands(s)}
      ${actions(btn('Доска объявлений','village',secondary),btn('Гримуар · развитие сил','grimoire',secondary),btn('Хозяйство','homestead',secondary))}`);
  }

  function sourceData(item) {
    const s = read(), position = where(), points = entities(s);
    const dist = id => {
      const p = points.find(q => q.id === id);
      return p && position ? Math.hypot(position.x-p.x,position.y-p.y) : Infinity;
    };
    return (freeItems[item]?.ids || []).map((id,i) => {
      const point = freeSource(s,id,now());
      return {...point,id,index:i+1,distance:dist(id)};
    }).sort((a,b) => Number(a.locked)-Number(b.locked) || Number(b.ready)-Number(a.ready)
      || a.remainingMs-b.remainingMs || a.distance-b.distance);
  }

  function supplies(needs) {
    const s = read();
    return `<div class="ingredients">${Object.entries(needs).map(([id,n]) =>
      `<button type="button" class="ingredient ingredient-button ${s.inventory[id]>=n?'ready':'missing'}" data-action="item-${id}">
        ${itemImg(id)}<span>${product(id)}</span><b>${amount(id,n)}</b>${s.inventory[id]>=n?'':'<small>Где взять?</small>'}</button>`).join('')}</div>`;
  }
  function bag() {
    const s = read();
    const grid = ids => `<div class="bag-grid">${ids.map(item =>
      `<button type="button" class="bag-item" data-action="item-${item}">
        ${itemImg(item)}<span>${product(item)}</span><b>${s.inventory[item] || 0}</b></button>`).join('')}</div>`;
    const supplies = ['herb','mushroom','resin','dust','rare','frost'];
    const recipes = [...new Set(freeRecipes(s).map(o=>o.product))];
    sheet('bag','Сумка','Нажми на предмет, чтобы узнать, где его найти',
      `${sub('Ингредиенты')}${grid(supplies)}${sub('Готовые составы')}${grid(recipes)}
       ${actions(pathButton('cauldron','К котлу'),btn('Доска объявлений','village',secondary))}`);
  }

  function itemSheet(item) {
    const s = read(), spec = freeItems[item], stock = s.inventory[item] || 0;
    if (!spec?.ids?.length) {
      const r = freeRecipes(s).find(r=>r.product===item);
      if (r) formula(r.kind,false);
      return;
    }
    const list = sourceData(item);
    const count = list.filter(q=>q.ready).length;
    const line = list.map((src,i) => {
      const gate = src.locked && waypoints[src.id], dest = gate || src.id;
      const status = src.locked ? src.reason : src.ready ? 'Можно собрать' : clock(src.remainingMs);
      return `<button type="button" class="source-row" data-action="walk-${dest}">
        <span>${i===0 && src.ready ? 'Ближайшее место' : 'Место '+src.index}</span>
        <b data-source="${src.id}" class="${src.ready?'ready':''}">${status}</b><i aria-hidden="true">›</i></button>`;
    }).join('');
    sheet('item-'+item,product(item),'В сумке: '+stock+' · '+account(),
      `<div class="item-summary">${itemImg(item)}<p>${spec.source}</p></div>
      ${pair('Можно собрать',`<span data-count="${item}">${count} из ${list.length}</span>`)}
      <p class="small">Выбери место, чтобы пойти к нему. После сбора сырьё появится снова через ${clock(spec.delay)}.</p>
      <div class="source-list">${line}</div>
      ${item==='herb' && s.bed ? side(s.crop ? 'Грядка · '+timer(s.crop.readyAt,'урожай созрел') : 'Грядка · можно сеять','walk-bed') : ''}
      ${sub('Торговля поштучно')}
      ${actions(btn('Продать 1 · +'+money(spec.sell),'raw-'+item,{secondary:true,disabled:!stock}),
        btn('Купить 1 · '+money(spec.buy),'restock-'+item,{secondary:true,disabled:s.coins<spec.buy||list.every(x=>x.locked)}),
        btn('В сумку','bag',secondary))}`, {data:{item}});
  }

  function trade(item, buy) {
    const spec = freeItems[item], price = buy ? spec.buy : spec.sell;
    sheet('trade',buy?'Купить ингредиент?':'Продать ингредиент?',product(item)+' × 1',
      stats(row('В сумке',String(read().inventory[item]||0)),row('Монеты',`${read().coins} → ${read().coins+(buy?-price:price)}`))
      +actions(btn(buy?'Купить за '+price:'Продать за '+price,'trade-confirm'),btn('Назад','item-'+item,secondary)),
      {data:{item,buy}});
  }

  function orderStatus(o) {
    const s = read();
    if (o.ready) return o.accepted ? 'Можно отдать' : 'Уже в сумке';
    if (!o.unlocked) return o.reason;
    if (s.brewing?.product === o.product) return 'Котёл · '+timer(s.brewing.readyAt,'забери готовое');
    if (Object.entries(o.needs).every(([k,n])=>(s.inventory[k]||0)>=n)) return 'Всё для варки есть';
    return o.accepted ? 'Собери ингредиенты' : 'Нужны ингредиенты';
  }
  function orderRow(o) {
    return scrollRow(o.id,personPic(o.target),o.title,
      `${o.client} · ${label(o)}`,`+${money(o.pay)} · ${orderStatus(o)}`,
      o.ready ? 'is-ready' : o.accepted ? 'is-active' : '');
  }

  function board() {
    const list = freeBoard(read());
    const section = (title,filter) => {
      const rows = list.filter(filter);
      return rows.length ? sub(title)+stack(...rows.map(orderRow)) : '';
    };
    sheet('village','Доска объявлений','Чистая награда после расходов на тару',
      section('В работе',o=>o.accepted)+section('Новые заказы',o=>!o.accepted&&!o.daily)
      +section('Особое дело дня',o=>!o.accepted&&o.daily)+pendingErrands(read())
      +actions(pathButton('cauldron','К котлу · сварить впрок'),btn('Журнал','book',secondary)));
  }

  // A client sheet only ever displays orders belonging to the resident met.
  // Visiting a different client requires returning to the board or journal.
  function story(id) {
    const record = read().village?.[id];
    if (record?.accepted) return btn('Личное поручение','earlier-errand',secondary);
    if (!record?.count && neighbours.some(v=>v.id===id&&!v.repeat)) return side('История жителя','earlier-errand');
    return '';
  }
  function encounterClient(id) {
    const [title,role,,line] = people[id];
    const jobs = freeBoard(read()).filter(o=>o.target===id);
    const pending=read().village?.[id]?.accepted;
    const first = jobs.find(o=>o.ready&&o.accepted)||jobs.find(o=>o.accepted)||jobs[0];
    if (jobs.length===1&&!pending) { job(first.id,id); return; }
    sheet('client',title,role,
      `<p>«${line}»</p>${stack(...jobs.map(orderRow))}${actions(story(id),btn('До встречи','close',secondary))}`,
      {portrait:personPic(id),data:{target:id}});
  }

  function job(id,target=null) {
    const o = card(id);
    if (!o || (target && o.target!==target)) {
      if (target) { closeSheet(); toast('Просьба уже снята с доски.'); }
      else board();
      return;
    }
    const at = !!target, accepted = o.accepted, r = recipe(o.kind);
    const handoff = o.ready&&accepted;
    const source = o.unlocked && !o.ready && !read().brewing
      ? Object.keys(o.needs).find(k=>read().inventory[k]<o.needs[k]) : null;
    const first = !accepted ? btn('Взять заказ','accept',{disabled:!o.unlocked})
      : handoff && at ? btn('Передать · +'+money(o.proceeds??o.pay),'hand-in')
      : handoff ? btn('Отнести заказ лично','visit-'+o.target)
      : source ? btn('Где взять: '+product(source),'item-'+source)
      : pathButton('cauldron',read().brewing ? 'К котлу' : 'К котлу · '+product(o.product));
    const s = read();
    sheet((at?'client-job-':'job-')+id,o.client,o.title,
      `<p>«${o.text}»</p>${pair(label(o),amount(o.product,o.count))}
      ${reward(coin(o.pay),'+'+o.xp+' опыта')}
      <p class="small">Заказ: ${money(o.gross)}. За тару ${o.proceeds>o.pay?'уже заплатили':'вычтем'} ${o.fee}.</p>
      ${o.ready ? '' : s.brewing?.product===o.product ? '<p class="small">Ингредиенты уже в котле.</p>' : supplies(o.needs)}
      ${note(orderStatus(o))}
      ${actions(first,
        !o.unlocked&&r ? btn('Как открыть рецепт','formula-'+o.kind,secondary) : '',
        !at&&!handoff ? btn('Встретиться с заказчиком','visit-'+o.target,secondary) : '',
        !at&&accepted&&s.free.tracked!==id ? btn('Сделать главной целью','track',secondary) : '',
        at ? story(target) : '',
        !at ? btn('К объявлениям','village',secondary) : btn('До встречи','close',secondary),
        !at&&(!o.daily||accepted) ? side(accepted?'Отказаться от заказа':'Сменить объявление','skip-order') : '')}`,
      {data:{id,target},portrait:personPic(o.target)});
  }

  function receipt(o,before) {
    const s = read();
    const text = {
      P:'«Смотри, как светится на солнце. Вот теперь можно в дорогу!»',
      A:'«Ты вовремя! Чуть не пришлось отправляться с пустыми руками».',
      B:'«Точно такой запах был в бабушкиной мастерской. Кажется, я даже помню, где у неё лежал этот рецепт».',
      S:'«Теперь пусть хоть неделю льёт. Посмотри, как капли скатываются с дерева!»',
      F:o.target==='daughter'?'«Папа ответил с другого берега! Видишь? Два огонька. Значит, всё хорошо».':'«Теперь в лесу не придётся искать дорогу на ощупь».',
      T:'«Держи флакон вот так. Даже сквозь рукавицы греет!»',
    }[o.kind];
    const savings = settings.saving && known(settings.saving);
    const next = savings&&!savings.owned ? savings : freeUpgrades(s).find(u=>!u.owned&&u.available);
    sheet('receipt',o.client,'Заказ выполнен',
      `<p>${text||'«Спасибо. На тебя можно положиться!»'}</p>
      ${reward(coin(s.coins-before.coins),'+'+(s.xp-before.xp)+' опыта',s.sapphires>before.sapphires?gems(s.sapphires-before.sapphires):'')}
      ${freeLevel(s).level>freeLevel(before).level ? note('Новый уровень: '+freeLevel(s).level+'! В гримуаре видны испытания и новые возможности.') : ''}
      ${next ? sub('Твой кошелёк · '+account())+upgradeRow(next) : ''}
      ${actions(btn('До встречи','close'))}`,{portrait:personPic(o.target)});
  }

  function recipes() {
    const s = read(), list = freeRecipes(s), jobs = freeBoard(s).filter(q=>q.accepted&&!q.ready);
    const line = r => scrollRow('formula-'+r.kind,icon(r.product),label(r),
      r.unlocked ? seconds(r.ms)+' · В сумке: '+(s.inventory[r.product]||0) : r.lock,
      (jobs.some(q=>q.kind===r.kind)?'Для заказа · ':'')+(r.available ? 'Можно варить' : r.unlocked ? r.reason : 'Открыть рецепт'),
      r.available ? 'is-ready' : '');
    sheet('formulas','Котёл','Вари впрок или под заказ',
      stack(...list.filter(r=>r.unlocked).sort((a,b)=>Number(jobs.some(j=>j.kind===b.kind))-Number(jobs.some(j=>j.kind===a.kind))).map(line))
      +(list.some(r=>!r.unlocked)?sub('Следующие рецепты')+stack(...list.filter(r=>!r.unlocked).map(line)):'')
      +actions(btn('Улучшить мастерскую','homestead',secondary)));
  }
  function formula(kind,atPot) {
    const s=read(), r=recipe(kind);
    if (!r) return;
    const lockTo={S:'mortar',T:'fire',F:'tk'};
    const ready = r.available ? 'Можно варить прямо сейчас.' : r.reason;
    const result = r.unlocked && atPot ? btn('Сварить · '+seconds(r.ms),'cook-'+kind,{disabled:!r.available})
      : r.unlocked ? pathButton('cauldron','К котлу') : btn('Показать улучшение','grow-'+lockTo[kind]);
    sheet('formula-'+kind,r.title,'В сумке: '+(s.inventory[r.product]||0),
      `${pair('Получится: '+r.count+' шт.',seconds(r.ms))}
      ${supplies(r.needs)}
      ${r.saving ? note('Мерная ложка сэкономила один ингредиент.') : ''}
      ${note(ready)}
      <p class="small">Тара: ${money(r.fee)}. При сдаче заказа вычтем из оплаты. Варить можно и без заказа.</p>
      ${actions(result, atPot ? btn('Все рецепты','open-recipe',secondary) : btn('В сумку','bag',secondary))}`,
      {data:{kind,atPot},portrait:icon(r.product)});
  }
  function upgradeRow(u) {
    const status = u.owned ? 'Уже есть' : money(u.price)+(u.dust?' + 1 пыль':'')+
      (u.available ? ' · Доступно' : read().coins<u.price ? ' · Ещё '+(u.price-read().coins) : ' · Есть условия');
    return scrollRow('grow-'+u.id,upgradeIcon[u.id],u.title,u.text,status,u.owned?'is-owned':u.available?'is-ready':'');
  }
  function home() {
    const s = read(), list = freeUpgrades(s), saved = settings.saving && known(settings.saving);
    const top = list.filter(q=>['bed','hearth','sickle','mortar'].includes(q.id)&&!q.owned);
    const other = list.filter(q=>!top.includes(q)&&!q.owned);
    const owned = list.filter(q=>q.owned);
    const topic = (title,upgrades) => upgrades.length ? sub(title)+stack(...upgrades.map(upgradeRow)) : '';
    sheet('homestead','Хозяйство',account()+' · '+s.sapphires+' сапф.',
      `<div class="folio-actions">${side(s.brewing?'Котёл · '+timer(s.brewing.readyAt):'К котлу','walk-cauldron')}
       ${s.bed ? side(s.crop?'Грядка · '+timer(s.crop.readyAt):'К грядке','walk-bed'):side('Лавка сапфиров','premium')}</div>
       ${saved&&!saved.owned?sub('На что коплю')+upgradeRow(saved):''}
       ${topic('Первые вложения',top.filter(q=>q.id!==saved?.id))}
       ${topic('Магия и мастерская',other.filter(q=>q.id!==saved?.id))}
       ${topic('В усадьбе',owned)}
       ${sub('Дальше')}
       <p>Когда наладишь сбыт, пригодятся прилавок и первые помощники. Им можно будет доверить знакомые рецепты.</p>
       ${actions(btn('Лавка сапфиров','premium',secondary),btn('Гримуар','grimoire',secondary))}`);
  }
  const saveButton = id => side(settings.saving===id?'Убрать цель из журнала':'Копить на это · в журнал','save-goal-'+id);
  function upgrade(id) {
    if (paths[id]) { school(id); return; }
    const s=read(), u=known(id);
    if (!u) return;
    const where = {bed:'bed',growth:'bed',yield:'bed',hearth:'cauldron',pot:'cauldron',dryer:'cauldron',mortar:'cauldron'};
    const after = where[id] ? pathButton(where[id],where[id]==='bed'?'К грядке':'К котлу') : btn('Осмотреть поляну','close');
    const status = u.owned ? 'Улучшение установлено' : account()+' · постоянное улучшение';
    sheet('improve-'+id,u.title,status,
      `<div class="item-showcase">${img(upgradeIcon[id])}</div><p>${u.text}</p>
       ${u.owned ? '' : stats(row('Монеты',`${s.coins} / ${u.price}`,s.coins>=u.price?'ready':'missing'),
         s.coins>=u.price?row('Останется',String(s.coins-u.price)):'')}
       ${!u.owned&&u.reason ? note(u.reason) : ''}
       ${actions(u.owned?after:btn(id==='bed'?'Выбрать место · '+u.price:'Улучшить · '+money(u.price),'buy-'+id,{disabled:!u.available}),
         !u.owned ? saveButton(id) : '',btn('Хозяйство','homestead',secondary))}`,{data:{id}});
  }

  function grimoire() {
    const s = read(), rowSchool = ([id,p]) => {
      const owned=s.magic[p.name]>=2;
      return scrollRow((s.free?'grow-':'first-')+id,upgradeIcon[id],p.title+(owned?' II':' I'),owned?p.second:p.first,
        !s.free ? 'Выбрать дар' : owned ? s[p.unlocked]?'Путь открыт':'Применить дар в мире' : 'II ступень · '+(id==='fire'?'Отогреть родник':'Открыть тропу'),
        owned?'is-ready':'');
    };
    sheet('grimoire','Гримуар','Магия и мастерство',
      progress()+stack(...Object.entries(paths).map(rowSchool))+
      (!s.free?note('Спаси малиновку, чтобы открыть испытания и изучать новые ступени.'):'')+sub('Следующие главы')+
      `<div class="folio-preview">${img(sprite('heart'))}<div><b>Жизнь · ур. 3</b><br>Вернуть сок засохшей яблоне.</div></div>
      <div class="folio-preview">${img(sprite('astral_lens'))}<div><b>Астрал · ур. 4</b><br>Увидеть след, которого прежде не было.</div></div>
      <p class="small">Опыт дают за помощь жителям. Новая ступень требует уровня, испытания и ресурсов. Опыт не тратится.</p>`);
  }
  function school(id) {
    const s=read(), p=paths[id], u=known(id), trial=freeTrial(s,id);
    if (!p || !u) return;
    const open = s[p.unlocked];
    const quest = open ? pathButton(p.item,'Собрать: '+product(p.item)) : pathButton(p.target,p.journey);
    const req = stats(row('Уровень',freeLevel(s).level+' / 2',s.xp>=u.requiredXP?'ready':'missing'),
      row('Испытание',trial.passed?'Пройдено':trial.step+' / '+trial.total,trial.passed?'ready':''),
      row(itemImg('dust')+' Пыль',amount('dust',u.dust),s.inventory.dust>=u.dust?'ready':'missing'),
      row('Монеты',s.coins+' / '+u.price,s.coins>=u.price?'ready':'missing'));
    const next = trial.passed ? btn('Изучить · '+money(u.price)+' и 1 пыль','buy-'+id,{disabled:!u.available})
      : btn((trial.step?'Продолжить':'Пройти')+' испытание','trial-'+id,{disabled:!trial.available});
    sheet('school-'+id,p.title+' II','Гримуар · вторая ступень из пяти',
      `<div class="item-summary">${img(art(open?p.item:p.gate))}<p>${p.second}</p></div>
      ${note('Новый заказ: '+recipe(p.kind).title+' · '+money(recipe(p.kind).pay)+' чистыми.')}
      ${u.owned ? '' : req}
      ${!u.owned&&u.reason?note(u.reason):''}
      ${actions(u.owned ? quest : next, !u.owned&&!s.inventory.dust ? btn('Найти руническую пыль','item-dust',secondary):'',
        !u.owned?saveButton(id):'',btn('К гримуару','grimoire',secondary))}`,{data:{id}});
  }
  function trialSheet(id) {
    const t = freeTrial(read(),id);
    if (t.passed) { school(id); return; }
    const style = `--phase:${t.step}`;
    sheet('trial-'+id,t.title,'Испытание · '+(t.step+1)+' из '+t.total,
      `<div class="magic-lesson ${id}" style="${style}">
        ${img(art(id==='fire'?'ice':'moss-rock'))}${img(sprite(id==='fire'?'frost_herb':'moon_herb'))}
      </div>
      <div class="lesson-progress">${[...Array(t.total)].map((_,i)=>`<i class="${t.step>=i?'done':''}"></i>`).join('')}</div>
      <p>${t.text}</p>${actions(...t.choices.map(c=>btn(c.title,'choice-'+c.id,secondary)))}
      <p class="small">Это тренировка. Монеты и пыль останутся при тебе, пока ты не подтвердишь изучение.</p>`,
      {data:{id}});
  }
  function premium() {
    const s = read();
    sheet('premium','Лавка сапфиров',s.sapphires+' сапф. · постоянные улучшения',
      stack(...freePremium(s).map(u=>scrollRow('offer-'+u.id,upgradeIcon[u.id],u.title,u.text,u.owned?'Уже есть':u.price+' сапф.',u.owned?'is-owned':'')))+
      note('Здесь принимают только игровые сапфиры из наград. Покупок за реальные деньги нет.')+
      actions(btn('Лунный календарь','daily',secondary)));
  }
  function offer(id) {
    const s=read(), u=freePremium(s).find(q=>q.id===id);
    if (!u) return;
    sheet('offer-'+id,u.title,'Лавка · навсегда',
      `<div class="item-showcase">${img(upgradeIcon[id])}</div><p>${u.text}</p>${reward(gems(u.price))}
       ${u.available ? stats(row('Сапфиры',s.sapphires+' → '+(s.sapphires-u.price))) : note(u.reason)}
       ${actions(u.owned?'':btn('Купить за '+u.price+' сапф.','pay-'+id,{disabled:!u.available}),btn('В лавку','premium',secondary))}`,
      {data:{id}});
  }
  function garden() {
    const s = read(), g = growthStatus(s,now());
    const count = g.yield;
    const task = s.crop ? timerMarkup(s.crop,'bed') + actions(btn('Собрать урожай','harvest',{disabled:g.remainingMs>0}))
      : actions(btn('Посадить лунную траву','plant'));
    sheet('bed','Грядка','Лунная трава · '+ count+' шт. за '+seconds(g.growMs),
      task+sub('Улучшения')+stack(...['growth','yield'].map(id=>upgradeRow(known(id))))+
      actions(btn('Выйти в сад','close',secondary)),{portrait:art('bed')});
  }

  function encounter(id) {
    if (!active()) return false;
    if (id==='board') board();
    else if (Object.hasOwn(people,id)) encounterClient(id);
    else if (id==='bed') garden();
    else if (id==='cauldron') recipeSheet();
    else if (id==='hearth') upgrade('hearth');
    else if (id==='bellows') home();
    else if (id==='bird') sheet('robin','Малиновка','На яблоневой ветке',
      `<div class="folio-bird">${img(art('robin'))}<p>На верёвочке под стрехой покачивается клочок красной шерсти. Именно такую Уголёк вчера вычесал из своей подушки.</p></div>${actions(btn('Тихонько отойти','close'))}`);
    else if (id==='lantern') {
      sheet('beacon','У причала','Сигнал с берега',`<div class="hero-art">${img(art(read().lanternLit?'light':'dark'))}
        <p>${read().lanternLit?'С воды дважды мигнул огонёк. На крыльце стало слышно, как смеётся Лада.':'С берега лодки почти не видно. Для сигнального фонаря нужен светящийся гриб за валуном.'}</p></div>`
        +actions(btn('К Грибной тропе','grow-tk'),btn('Вернуться','close',secondary)));
    }
    else if (id==='spring'||id==='trail') {
      const key=id==='spring'?'fire':'tk', p=paths[key], s=read();
      if (s[p.unlocked]) itemSheet(p.item);
      else if (s.magic[p.name]<2) school(key);
      else cast(id,p.name);
    } else {
      const q=freeSource(read(),id,now());
      if (!q) return false;
      if (!q.ready) itemSheet(q.item);
      else if (q.spell) cast(id,q.spell);
      else if (dispatch({type:'GATHER',id})) {
        useSpell(null);
        toast(product(q.item)+' +'+q.amount+' · Снова через '+clock(q.delay));
      }
    }
    return true;
  }
  function action(key,panel,data) {
    if (!active()) return false;
    const s = read();
    const transact = (event,done) => {
      if(dispatch(event,{keep:true,silent:true})) done();
    };
    if(key==='book') journal();
    else if(key==='bag') bag();
    else if(key==='village') board();
    else if(key==='homestead'||key==='open-workshop') home();
    else if(key==='grimoire') grimoire();
    else if(key==='premium') premium();
    else if(key.startsWith('item-')) itemSheet(key.slice(5));
    else if(key.startsWith('walk-')) path(key.slice(5));
    else if(key.startsWith('visit-') && data?.id && !data.target && card(data.id)?.target===key.slice(6)) path(key.slice(6));
    else if(key.startsWith('restock-') || key.startsWith('raw-')) trade(data.item,key.startsWith('restock-'));
    else if(key==='trade-confirm' && panel==='trade') transact({type:data.buy?'FREE_RESTOCK':'FREE_RAW',item:data.item},()=>itemSheet(data.item));
    else if(key==='earlier-errand'&&(panel==='client'||panel?.startsWith('client-job-'))&&data?.target&&story(data.target)) clientErrand(data.target);
    else if(key.startsWith('job-')) job(key,panel==='client'?data.target:null);
    else if(key==='accept' || key==='track') {
      transact({type:key==='accept'?'FREE_ACCEPT':'FREE_TRACK',orderId:data.id},()=>job(data.id,data.target));
    } else if(key==='hand-in' && data?.target && panel==='client-job-'+data.id) {
      const order=card(data.id);
      if (order) transact({type:'FREE_SELL',orderId:data.id,target:data.target},()=>receipt(order,s));
    } else if(key==='skip-order' && data?.id && !data.target) {
      const o=card(data.id);
      if (o) sheet('skip-order',o.accepted?'Отказаться от заказа?':'Сменить объявление?',o.title,
        note(o.daily?'Просьба останется на доске до смены дня. Запасы не пострадают.':'Появится другая просьба. Всё собранное и готовые составы останутся у тебя.')
        +actions(btn('Подтвердить','skip-confirm'),btn('Назад',o.id,secondary)),{data});
    } else if(key==='skip-confirm'&&panel==='skip-order') transact({type:'FREE_SKIP',orderId:data.id},board);
    else if(key.startsWith('formula-')) formula(key.slice(8),panel==='formulas');
    else if(key.startsWith('cook-') && data?.atPot && panel==='formula-'+data.kind) {
      transact({type:'FREE_BREW',kind:data.kind},recipeSheet);
    } else if(key.startsWith('grow-')) upgrade(key.slice(5));
    else if(key.startsWith('save-goal-')) {
      const id=key.slice(10);
      settings.saving=settings.saving===id ? null : id;
      saveSettings(); journal();
    } else if(key==='buy-bed' && panel==='improve-bed') startPlacement();
    else if(key.startsWith('buy-') && data?.id===key.slice(4)) {
      transact({type:'FREE_BUY',id:data.id},()=>{
        if (settings.saving===data.id) { settings.saving=null; saveSettings(); }
        upgrade(data.id);
      });
    } else if(key.startsWith('trial-')) trialSheet(key.slice(6));
    else if(key.startsWith('choice-') && panel==='trial-'+data.id) {
      transact({type:'FREE_TRIAL',spell:data.id,choice:key.slice(7)},()=>trialSheet(data.id));
    } else if(key.startsWith('offer-')) offer(key.slice(6));
    else if(key.startsWith('pay-') && panel==='offer-'+data.id && data.id===key.slice(4)) {
      transact({type:'FREE_PREMIUM',id:data.id},()=>offer(data.id));
    } else return false;
    return true;
  }

  function tick(root) {
    if (!active()) return;
    const update=(el,text)=>{if(el.textContent!==text)el.textContent=text;};
    const s=read();
    for(const node of root.querySelectorAll('[data-remaining]')) {
      const left = Number(node.dataset.remaining)-now();
      update(node,left>0 ? clock(left) : node.dataset.ready);
    }
    for(const node of root.querySelectorAll('[data-source]')) {
      const q = freeSource(s,node.dataset.source,now());
      if (q) {
        node.classList.toggle('ready',q.ready);
        update(node,q.locked?q.reason:q.ready?'Можно собрать':formatSeconds(q.remainingMs));
      }
    }
    for(const node of root.querySelectorAll('[data-count]')) {
      const points=freeItems[node.dataset.count].ids;
      update(node,points.filter(id=>freeSource(s,id,now()).ready).length+' из '+points.length);
    }
  }
  return {welcome,action,encounter,tick,recipes,garden,active,board,home,grimoire};
}
