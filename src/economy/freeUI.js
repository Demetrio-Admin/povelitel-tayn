import {apiaryStep,apiaryLink} from './apiaryStory.js';
import {dominionLink} from './dominionUI.js';
export {createRoam} from './roam.js';
export {createFlight} from './firstFlight.js';
export {createYard} from './yard.js';
export {createDominionUI} from './dominionUI.js';
import './freeUI.css';
import { bankMarkup, bankReady } from './bank.js';
import { rubleCatalog } from './rubleCatalog.js';
import { mothRecipe } from './sapphireFamiliars.js';
import { rubleShopMarkup, rubleDetailMarkup, displayRublePrice, rublePreviews } from './rubleShopUI.js';
import { plotHost, shelfUsed } from './packEffects.js';
import { art as images, entities } from './worldData.js';
import { neighbours, villageStatus } from './village.js';
import { money } from './villageUI.js';
import { getGoal, growthStatus, TERMS } from './state.js';
import { springGuide } from './springUI.js';
import {purchasedSection,purchasedIsOpen} from './catalogueUI.js';
import { familiarStatus, WATER_ITEM } from './familiarProgress.js';
import { gardenBlessing } from './familiarUI.js';
import { homeInventory } from './expansionInventory.js';
import { expItem, expView, expHouse, expGarden, expStorage, iconFile, petImage, estateCharms, catalogueSapphires } from './expansionUI.js';
import { lifeTrial, estateTrialGrant, expandedGrowMs, expandedHeatWindow } from './expansionEconomy.js';
import { expansionSource } from './expansionProgress.js';
import { EXTRA_ACTOR_ART } from './expansionWorld.js';
import { firstOrders, storyGreeting, sealSpell, sealMemory, sealNote, storyId } from './firstOrders.js';
import {
  freeBoard, freeRecipes, freeUpgrades, freePremium, freeSource, freeTrial, freeLevel, freeItems, freeTradePrice,
} from './freeEconomy.js';

// The ledger owns quantities, payouts, unlocked recipes and trial progress.
// This layer only remembers which sheet is open and what to show on the map.
const sprite = file => './assets/sprites/icon_' + file + '.webp';
const art = key => images[key] ? './' + images[key] : sprite('journal');
const safeText = value => String(value??'').replace(/[<>"'&]/g,c=>({'<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;','&':'&amp;'}[c]));
const seconds = ms => Math.ceil(ms / 1000) + ' с';
const secondary = {secondary: true};
const people = {
  'bog-herbalist': ['Болотная травница','Страж отражений','npc-herbalist','У воды ходи тихо. Там даже голос отражается.'],
  miller: ['Гордей','Мельник','npc-miller','Пока крутится колесо, есть время помолоть корни.'],
  marfa: ['Марфа','Клиентка','npc-marfa','Я привыкла сначала смотреть товар, потом рассчитываться.'],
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
  read, where, now, clock, sheet, closeSheet, btn, actions, dispatch, walk, focus, startPlacement,
  toast, itemImg, name, img, stats, row, coin, gems, reward, note, timerMarkup, optionSwitch,
  settings, saveSettings, storyPaused=()=>false, recipeSheet, cast, useSpell, clientErrand, icon, expansion, worldReady, estatePreview, trial7, onlineNav=false, late, exploring, regional,
}) {
  const account = () => money(read().coins);
  const product = item => freeItems[item]?.title || name(item);
  const known = id => freeUpgrades(read()).find(u => u.id === id);
  const recipe = kind => freeRecipes(read()).find(r => r.kind === kind);
  const card = id => freeBoard(read()).find(o => o.id === id);
  const label = o => `${product(o.product)} × ${o.count}`;
  const recipeUse=r=>r.useNote+(r.expandedChapter&&!r.contract?' Базовая оплата: '+money(r.pay)+' после тары.':'');
  const path = id => { closeSheet(); if (!walk(id)) toast('Сейчас туда не пройти. Проверь путь в журнале.',true); };
  const pathButton = (id, text, opts = {}) => btn(text,'walk-'+id,opts);
  const amount = (item,n) => (read().inventory[item] || 0) + ' / ' + n;
  const active = () => read().stage === 'free';
  const formatSeconds = ms => ms > 0 ? clock(ms) : 'Готово';
  const timer = (ms, ready = 'Готово') => `<span data-remaining="${ms}" data-ready="${ready}">${ms > now() ? clock(ms - now()) : ready}</span>`;
  const personPic = target => ['goran','veda'].includes(target)
    ? './assets/economy/ui/portrait-'+target+'.webp' : EXTRA_ACTOR_ART[people[target]?.[2]] ? './'+EXTRA_ACTOR_ART[people[target][2]] : art(people[target]?.[2] || 'board');

  // Compare the same player with and without a single improvement. Reuse
  // recipe math including the cat's lesson and older saves with bellows.
  const time=(who,kind)=>freeRecipes(who).find(r=>r.kind===kind).ms;
  function lessonPreview(){
    const s=read(),taught={...s,cat:{...s.cat,heat:true}};
    return stats(row('Обычная партия',seconds(time(s,'P'))),row('После урока',seconds(time(taught,'P')),'ready'));
  }
  function benefit(s,id) {
    const withUpgrade=flag=>({...s, dryer:id==='dryer'?flag:s.dryer,
      free:{...s.free,upgrades:{...s.free.upgrades,[id]:flag}}});
    const arrow=(a,b)=>Math.ceil(a/1000)+' → '+seconds(b);
    if(id==='hearth'||id==='dryer'){
      const kind=id==='hearth'?'P':'S';
      return (id==='hearth'?'Обычная варка: ':'Пропитка: ')+arrow(time(withUpgrade(false),kind),time(withUpgrade(true),kind));
    }
    if(id==='pot')return '4 настоя: '+arrow(2*time(s,'P'),time(withUpgrade(true),'PP'));
    if(id==='growth'){
      const ms=level=>growthStatus({...s,gardenLevel:level}).growMs;
      return 'Рост травы: '+arrow(ms(0),ms(s.gardenLevel||1));
    }
    if(id==='yield'){
      const first=growthStatus(withUpgrade(false)).yield;
      return 'Урожай: '+first+' → '+(first+1)+' травы';
    }
    if(id==='bed')return growthStatus(s).yield+' травы за '+seconds(growthStatus(s).growMs);
    if(paths[id])return (id==='fire'?'Морозник':'Светящийся гриб')+' · заказ +'+recipe(paths[id].kind).pay;
    if(id==='sickle')return 'Первый сбор травы: 1 → 2';
    if(id==='mortar')return 'Пропитка · заказ +'+recipe('S').pay;
    return '';
  }
  const savingGoal=list=>list.find(u=>u.id===settings.saving&&!u.owned);
  function suggested(list){
    const choices=['hearth','bed','fire','tk','mortar','sickle','pot','growth','yield','dryer']
      .map(id=>list.find(u=>u.id===id&&!u.owned)).filter(Boolean);
    return savingGoal(list)||choices.find(u=>u.available)||choices[0];
  }
  function screenGoal(g,view=expView(read(),now())){
    // Only the immediate ritual has priority on-site. Jobs, timers and
    // pins keep running and come back into focus when we walk away.
    const a=springGuide(read(),exploring());
    if(a && !a.claimed && (g.target==='shrine'||g.target==='fox-cache'||
      (where()?.atShrine && read().free.adventure.started)))return a;
    // The local objective takes precedence while exploring. Back home,
    // a chosen order wins; in idle time show a story lead, not another timer.
    if(view?.scene)return expansion().displaySceneGoal(view);
    const s=read();
    if(s.free.expansion&&!storyPaused()&&!s.free.accepted.length&&!s.brewing&&(s.orders||s.seal?.bell)){
      const step=apiaryStep(s);
      if(step)return step;
    }
    if(view?.lead&&view.lead.id!=='board'&&!read().free.accepted.length&&
      (!read().brewing||read().brewing.readyAt>now()))return view.lead;
    if(exploring()){
      if(g.target==='seal')return {...g,detail:'Разберись, что связывает метку на пере и старую плиту.'};
      if(g.target==='board'&&!read().free.accepted.length)return {...g,detail:'Обустрой усадьбу, помоги жителям или изучи окрестности.'};
      return g;
    }
    // Accepted jobs and ready batches keep their normal controls. Only
    // the idle board prompt shows an example of what one job would earn.
    if(g.target!=='board'||read().free.accepted.length)return g;
    const o=freeBoard(read()).find(q=>q.kind==='P'&&!q.daily);
    if(!o)return g;
    return {...g,title:'Доска заказов · +'+money(o.pay),detail:o.client+' ждёт: '+label(o).toLowerCase()};
  }
  function drawInvestment(placing) {
    const s=read(), list=freeUpgrades(s);
    const dock=document.querySelector('#eco-quick-economy:not([hidden]) #eco-quick-upgrades')||document.querySelector('.dock[data-action="homestead"]');
    const available=list.some(u=>u.available)||!!expHouse(s)?.offers?.some(u=>u.available)||catalogueSapphires(s).some(u=>u.available)||
      !!s.free?.expansion?.swamp?.owl&&late().offers().some(u=>u.available);
    dock.classList.toggle('has-upgrade',available);
    const aria=available?'Улучшения · можно купить':'Улучшения';
    if(dock.getAttribute('aria-label')!==aria)dock.setAttribute('aria-label',aria);
    const box=document.getElementById('eco-investment');
    const extra=expansion()?.shopPinned(), saved=savingGoal(list)||extra, u=extra||suggested(list);
    // In trial7 the player can compare an investment during a job or
    // brew. Older profiles retain their original unpinned behaviour.
    const busy=!!(s.brewing||s.free?.accepted.length);
    const hidden=!u||placing||(!!s.free?.expansion&&!saved&&!settings.showSuggestion)||!!s.free?.expansion?.scene||!settings.investmentVisible||(!s.free?.adventure&&!saved&&busy);
    if(box.hidden!==hidden)box.hidden=hidden;
    box.classList.toggle('is-compact',!!s.free?.adventure&&busy);
    if(!u){delete box.dataset.id;return;}
    if(box.hidden)return;
    const main=box.querySelector('.investment-main');
    const set=(sel,text)=>{const el=main.querySelector(sel);if(el.textContent!==text)el.textContent=text;};
    const sapphire=u.currency==='sapphire', balance=sapphire?s.sapphires:s.coins;
    const currency=main.querySelector('.investment-funds img'), file=sprite(sapphire?'sapphire':'coin');
    if(currency.getAttribute('src')!==file){currency.src=file;currency.alt=sapphire?'Сапфиры':'Монеты';}
    box.classList.toggle('is-sapphire',sapphire);
    const src=projectIcon(u), image=main.querySelector('img');
    if(image.getAttribute('src')!==src)image.src=src;
    const bar=main.querySelector('progress');
    if(bar.max!==u.price)bar.max=u.price;
    if(bar.value!==Math.min(balance,u.price))bar.value=Math.min(balance,u.price);
    if(box.dataset.id!==u.id)box.dataset.id=u.id;
    box.classList.toggle('is-ready',u.available);
    box.classList.toggle('is-pinned',!!saved);
    const short=balance<u.price;
    const hint=u.available?'':short?'Ещё '+(u.price-balance)+(sapphire?' сапф.':''):extra?extra.reason:needs(u);
    set('strong',(u.available?'Доступно':saved?'Моя цель':short?'Копить':'Открыть')+' · '+u.title);
    set('small',(extra?extra.effect||extra.text||'Улучшение усадьбы':benefit(s,u.id))+(hint?' · '+hint:''));
    set('b',balance+'/'+u.price);
  }
  function choice(id) {
    const u=known(id);
    return `<button type="button" class="first-choice" data-action="grow-${id}">
      ${img(upgradeIcon[id])}<span><b>${u.title}</b><small>${benefit(read(),id)}</small></span>
      <strong>${read().coins}/${u.price}${img(sprite('coin'))}</strong></button>`;
  }
  function magicChoice(){
    return `<button type="button" class="first-choice" data-action="grimoire">
          ${img(sprite('fire'))}<span><b>Магия II</b><small>Редкие заказы · +${recipe('T').pay} монет</small></span>
          <strong>${known('fire').price}${img(sprite('coin'))} + 1${itemImg('dust')}</strong>
        </button>`;
  }
  function storyAside(text){
    return `<div class="item-summary chapter-aside">${img(art('cat'),'Уголёк')}<p>«${text}»</p></div>`;
  }
  function springInvitation(before) {
    const a=springGuide(read(),exploring());
    if(before.orders || a?.stage!=='available')return '';
    return storyAside(a.hint)+btn(exploring()?'Отметить родник':a.link,a.action);
  }
  function springJournal(s) {
    const a=springGuide(s,exploring());
    if(!a)return '';
    const title=sub('Спящий родник');
    if(a.stage==='locked')return title+note(exploring()?'Из-под льда доносится тихий скулёж. Сначала пригодится знакомство с жителями.':'К юго-востоку от доски скулит зверёк. Выполни один заказ с доски, чтобы отправиться на поиски.');
    const picture='./assets/economy/world/spring/'+(a.fox?'fox':'sleep')+'.webp';
    const detail=a.claimed?'В тайнике под гербом Гильдии лежал светящийся гриб. Теперь Капель может искать следы и развивать умения.':exploring()?a.detail:'Уголёк: «'+a.hint+'»';
    if(s.free.expansion&&a.claimed)return '<details class="journal-fold"><summary>Спящий родник · Капель</summary>'+note(detail)+'</details>';
    const progress=a.claimed?'Родник пробуждён':a.spell?a.title:'';
    const label=a.claimed?'Капель · способности':exploring()?'Отметить район':a.stage==='available'?'К Спящему роднику':a.link;
    return title+stack(scrollRow(a.claimed?'familiar':a.action,picture,label,
      detail,progress,a.claimed?'is-ready':'is-active'));
  }
  function welcome() {
    const o=freeBoard(read()).find(q=>q.kind==='P'&&!q.daily);
    if(o.story&&read().free.expansion){
      sheet('handoff','Малиновка взлетела!','Глава I · Из пепла',
        `<div class="folio-bird">${img(art('robin'))}<p>Горан проводил птицу взглядом. «Иди к Агафье. Ей как раз нужен такой же настой».</p></div>
        ${reward(coin(TERMS.help),gems(5),'+'+TERMS.milestoneXP+' опыта')}
        <p>На деньги за первый заказ можно разбить грядку. А когда вернёшься, посмотри, что звенит у крыльца.</p>
        ${actions(btn('Заказ Агафьи · +'+money(o.pay),o.id),btn('Вернуться во двор','close',secondary))}`,{portrait:art('cat')});
      return;
    }
    if (o.story) {
      sheet('handoff','Малиновка взлетела!','Глава I · Из пепла',
        `<div class="folio-bird">${img(art('robin'))}<p>Малиновка вспорхнула на крышу. На ладони Горана осталось перо с золотым месяцем и звездой.</p></div>
        ${reward(coin(TERMS.help),gems(5),'+'+TERMS.milestoneXP+' опыта')}
        <p>Уголёк: «На доске появилась просьба Агафьи. По-моему, у нас первый покупатель!»</p>
        ${read().free.adventure?'<p class="small">'+(exploring()?'Теперь можно исследовать поляну самому. Если потеряешься, Уголёк подскажет в журнале.':'После первой продажи ищи Спящий родник к юго-востоку от доски.')+'</p>':''}
        ${actions(btn('Просьба Агафьи · +'+money(o.pay),o.id),btn('Посмотреть заказы','village',secondary))}
        ${read().free.expansion?btn('Что звенит над крыльцом?','pv/rain',secondary):''}
        ${sub('На что копить?')}
        <div class="folio-list first-choices">${choice('hearth')}${choice('bed')}${magicChoice()}</div>
        ${actions(btn('На поляну','close',secondary))}`,{portrait:art('cat')});
      return;
    }
    sheet('handoff','Малиновка взлетела!','Первый заработок',
      `<div class="folio-bird">${img(art('robin'))}<p>Уголёк замурлыкал: «Гляди, уже на крыше! Вот тут и откроем свою лавку. А птицу на вывеске нарисуем».</p></div>
      ${reward(coin(TERMS.help),gems(5))}
      ${sub('На что копить?')}
      <div class="folio-list first-choices">
        ${choice('hearth')}${choice('bed')}
        ${magicChoice()}
      </div>
      <p class="small">Горан заплатит ещё ${money(o.pay)} за два настоя. Или просто оглядись, теперь решать тебе.</p>
      ${actions(btn('Посмотреть заказы','village'),btn('На поляну','close',secondary))}`,{portrait:art('cat')});
  }

  function progress() {
    const s = read(), level = freeLevel(s);
    return `<div class="folio-progress">${pair('Уровень '+level.level,`${s.xp} / ${level.nextXP} опыта`)}
      <progress value="${s.xp}" max="${level.nextXP}"></progress></div>`;
  }
  function pendingErrands(s) {
    const pending = neighbours.filter(v => s.village?.[v.id]?.accepted);
    return pending.length ? sub('Личные поручения')+stack(...pending.map(v=>
      scrollRow('walk-'+v.id,personPic(v.id),villageStatus(s,v.id)?.title||v.title,v.name,'Встретиться'))) : '';
  }
  function chapterJournal(s) {
    const chapter = s.free.chapter;
    if (!chapter) return '';
    const done = chapter.done.map(key => firstOrders.find(q => q.key === key));
    const trace = chapter.rune === 2 ? sealNote : chapter.rune === 1
      ? 'Под мхом край каменной плиты. Какая руна скрыта на обороте?'
      : 'На пере спасённой малиновки месяц со звездой. Горан видел такой знак у тропы.';
    const caseFile = card(storyId('goran'));
    return sub('Тайна Великой Печати') +
      `<div class="item-summary chapter-aside">${img(art(chapter.rune===2?'rune_sigil_01':'robin'))}<p>${trace}</p></div>` +
      (chapter.rune===2 ? side('Вспомнить находку','seal-memory') :
        caseFile?.accepted ? side('К камню у тропы','walk-seal') : side('Камень под золой · просьба Горана',storyId('goran'))) +
      (done.length ? sub('Истории жителей · '+done.length+' из '+firstOrders.length)+
        stack(...done.map(q => `<div class="item-summary chapter-aside">${img(personPic(q.target))}<p><b>${q.title}</b><br>${q.memory}</p></div>`)) : '') +
      (chapter.done.includes('veda') ? side('Совет Веды · посадка','seed-lesson') : '');
  }
  function journal() {
    const s = read(), goal = screenGoal(getGoal(s)), accepted = freeBoard(s).filter(o => o.accepted);
    const saved = settings.saving && known(settings.saving);
    const help=goal.apiary?btn('Продолжить','pv/story'):exploring()?'<button type="button" class="primary" data-action="go" aria-controls="eco-journal-hint" aria-expanded="false">Подсказка</button>':'';
    const hintBox=exploring()?'<div id="eco-journal-hint" class="explore-hint journal-hint" role="region" aria-label="Подсказка Уголька" hidden></div>':'';
    if(s.free.expansion){
      const onSite=s.free.expansion.scene;
      const clue=expView(s,now())?.lead;
      const route=clue&&clue.title!==goal.title&&!onSite&&clue.id==='north'?
        `<div class="notice"><b>${clue.title}</b><br>${clue.detail}</div>`:'';
      sheet('book','Журнал','Тайна Великой Печати',
        `<div class="journal-focus"><span><strong>${goal.title}</strong><small id="eco-journal-detail">${goal.detail}</small></span>
          ${help||btn(onSite?'Намёк':'К цели','go')}</div>${hintBox}
        ${goal.apiary?'':apiaryLink(s)}
        ${dominionLink(s)}
        ${onlineNav?actions(btn('Заказы','nav-orders',secondary)):''}
        <div class="journal-options">${optionSwitch('Показывать задание','toggle-quest',settings.questVisible)}</div>
        ${goal.apiary?'<details class="journal-fold"><summary>Другие истории и места</summary>':''}
        ${regional.link()}${regional.journalMarkup()}${route}${expansion().journalMarkup(goal.apiary?getGoal(s):goal)}
        ${!onSite?springJournal(s):''}
        ${accepted.length?sub('Мои заказы')+stack(...accepted.map(o=>orderRow(o,true))):''}${pendingErrands(s)}
        <details class="journal-fold"><summary>Истории жителей</summary>${chapterJournal(s)}</details>
        ${goal.apiary?'</details>':''}
        <details class="journal-fold"><summary>Настройки карты</summary>
          ${exploring()?'':optionSwitch('Путь на карте','toggle-route',settings.guideVisible)}
          ${optionSwitch('Цель накопления','toggle-investment',settings.investmentVisible)}
        </details>`);
      return;
    }
    sheet('book','Журнал','Личные цели и поручения',
      `<div class="notice journal-goal"><b>${goal.title}</b><br><span id="eco-journal-detail">${goal.detail}</span></div>
      ${help||btn('Идти к цели','go')}${hintBox}
      ${onlineNav?actions(btn('Заказы','nav-orders',secondary)):''}
      <div class="journal-options">${optionSwitch('Задание на экране','toggle-quest',settings.questVisible)}
      ${optionSwitch('Улучшение на экране','toggle-investment',settings.investmentVisible)}
      ${exploring()?'':optionSwitch('Путь на карте','toggle-route',settings.guideVisible)}</div>
      ${springJournal(s)}
      ${expansion()?.journalMarkup()||''}
      ${saved && !saved.owned ? sub('На что коплю')+upgradeRow(saved) : ''}
      ${accepted.length ? sub('Мои заказы')+stack(...accepted.map(orderRow)) : ''}${pendingErrands(s)}
      ${chapterJournal(s)}
      ${actions(btn('Доска объявлений','village',secondary),btn('Гримуар · развитие сил','grimoire',secondary),btn('Улучшения','homestead',secondary))}`);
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

  function supplies(needs,forBrew=false) {
    const s = read(), stock=forBrew?homeInventory(s):s.inventory;
    return `<div class="ingredients">${Object.entries(needs).map(([id,n])=>
      `<button type="button" class="ingredient ingredient-button ${stock[id]>=n?'ready':'missing'}" data-action="item-${id}">
        ${itemImg(id)}<span>${product(id)}</span><b>${stock[id]||0} / ${n}</b>
        ${stock[id]>=n?'':'<small>Где взять?</small>'}${forBrew&&stock[id]>(s.inventory[id]||0)?'<small>Включая сундук</small>':''}</button>`).join('')}</div>`;
  }
  const showWaterLily=s=>s.free?.adventure?.claimed &&
    (familiarStatus(s,now()).branches.water.level>=2 || !!s.inventory[WATER_ITEM]);
  function bag() {
    const s = read();
    const grid = ids => `<div class="bag-grid">${ids.map(item =>
      `<button type="button" class="bag-item" data-action="item-${item}">
        ${itemImg(item)}<span>${product(item)}</span><b>${s.inventory[item] || 0}</b></button>`).join('')}</div>`;
    const supplies = ['herb','mushroom','resin','dust','rare','frost'];
    if(showWaterLily(s))supplies.push(WATER_ITEM);
    const recipes = [...new Set(freeRecipes(s).map(o=>o.product))];
    if(s.free.expansion) for(const [id,n] of Object.entries(s.inventory))
      if(n>0&&!supplies.includes(id)&&!recipes.includes(id))supplies.push(id);
    if(s.free.expansion){
      const stock=[...supplies,...recipes];
      const items=stock.filter(k=>s.inventory[k]>0), missing=stock.filter(k=>!s.inventory[k]);
      sheet('bag','Сумка','Коснись предмета, чтобы узнать о нём',
        expansion().capacityMarkup()+
        (items.length?sub('С собой')+grid(items):note('В сумке пока пусто.'))+
        (missing.length?`<details class="journal-fold"><summary>Где найти · ${missing.length}</summary>${grid(missing)}</details>`:''));
      return;
    }
    sheet('bag','Сумка','Нажми на предмет, чтобы узнать, где его найти',
      `${expansion()?.capacityMarkup()||''}${sub('Ингредиенты')}${grid(supplies)}${sub('Готовые составы')}${grid(recipes)}
       ${actions(pathButton('cauldron','К котлу'),btn('Доска объявлений','village',secondary))}`);
  }

  function itemSheet(item,fromRecipe=null) {
    if(item==='feather')return sheet('item-feather','Лёгкое перо','Обратный дождь',note('Снимает вес с тяжёлых предметов.')+btn('Применить во дворе','pv/rain'));
    if(item===WATER_ITEM&&!read().free?.adventure)return;
    const s = read(), spec = freeItems[item], stock = s.inventory[item] || 0;
    const back=fromRecipe?btn('К рецепту','recipe-back',secondary):btn('В сумку','bag',secondary);
    const field=s.free?.expansion?expansionSource(s,item,now()):null;
    const grown=s.free?.expansion&&['seedLunarflower','lunarflower','rootpowder'].includes(item);
    const sellPrice=freeTradePrice(s,item,false),buyPrice=freeTradePrice(s,item,true),home=!s.free?.expansion?.scene;
    if(field||grown){
      const inScene=field&&s.free.expansion.scene===field.scene;
      const link=field ? btn(inScene?'К источнику':'К месту сбора',inScene?'exp-hint-source-'+field.id:'trail-'+field.scene,
        {disabled:!inScene&&!expView(s)?.scenes?.[field.scene]?.available}) :
        btn(item==='rootpowder'?'К мастерской':'Проверить грядку',item==='rootpowder'?'exp-process':s.bed?'walk-bed':'grow-bed',secondary);
      sheet('item-'+item,product(item),'В сумке: '+stock+' · '+account(),
        `<div class="item-summary">${itemImg(item)}<p>${field?.ready?'Можно собрать на месте.':field?.reason||spec?.source||expItem(item)?.source||'Запас для хозяйства.'}</p></div>
        ${actions(link,home&&stock&&sellPrice>0?btn('Продать 1 · +'+money(sellPrice),'raw-'+item,secondary):'',
        home&&buyPrice>0?btn('Купить 1 · '+money(buyPrice),'restock-'+item,{secondary:true,disabled:!!field?.locked||s.coins<buyPrice}):'',back)}`,
        {data:{item,fromRecipe}});return;
    }
    if (!spec?.ids?.length) {
      const r = freeRecipes(s).find(r=>r.product===item);
      if (r) formula(r.kind,false);
      else if(s.free.expansion&&['mistmint','dewdrop','reservewine','concentrate'].includes(item)){
        const mint=item==='mistmint';
        sheet('item-'+item,product(item),'В сумке: '+stock+' · '+account(),
          `<div class="item-summary">${itemImg(item)}<p>${spec?.source||expItem(item)?.source||'Для особых заказов твоей лавки.'}</p></div>`+
          actions(btn(mint?'К месту сбора':'Перегонка',mint?'trail-road':'late-still'),btn('Контракты','late-contracts',secondary),back),
          {data:{item,fromRecipe}});
      }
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
      <p class="small">${exploring()?'Выбери место, чтобы ненадолго отметить его.':'Выбери место, чтобы пойти к нему.'} После сбора сырьё появится снова через ${clock(spec.delay)}.</p>
      <div class="source-list">${line}</div>
      ${item==='herb' && s.bed ? side(s.crop ? 'Грядка · '+timer(s.crop.readyAt,'урожай созрел') : 'Грядка · можно сеять','walk-bed') : ''}
      ${home?sub('Торговля поштучно'):note('Продать и купить сырьё можно в деревне.')}
      ${actions(home?btn('Продать 1 · +'+money(sellPrice),'raw-'+item,{secondary:true,disabled:!stock}):'',
        home&&buyPrice?btn('Купить 1 · '+money(buyPrice),'restock-'+item,{secondary:true,disabled:!buyPrice||s.coins<buyPrice||list.every(x=>x.locked)}):'',
        back)}`, {data:{item,fromRecipe}});
  }

  function trade(item, buy) {
    if(item===WATER_ITEM&&!showWaterLily(read()))return;
    const price=freeTradePrice(read(),item,buy);
    if(!price)return;
    sheet('trade',buy?'Купить ингредиент?':'Продать ингредиент?',product(item)+' × 1',
      stats(row('В сумке',String(read().inventory[item]||0)),row('Монеты',`${read().coins} → ${read().coins+(buy?-price:price)}`))
      +actions(btn(buy?'Купить за '+price:'Продать за '+price,'trade-confirm'),btn('Назад','item-'+item,secondary)),
      {data:{item,buy}});
  }

  function orderStatus(o) {
    const s = read();
    if(o.stored)return 'Готовое в сундуке';
    if(o.reserved)return 'Вещи на хранении';
    if (o.runePending) return o.accepted ? (exploring()?'Тайна плиты ещё не раскрыта':s.free.chapter.rune ? 'Переверни камень' : 'Исследуй камень') : 'Тайна Печати';
    if (o.ready) return o.accepted ? 'Можно отдать' : 'Уже в сумке';
    if (!o.unlocked) return o.reason;
    if (o.accepted&&s.brewing?.product === o.product) return 'Котёл · '+timer(s.brewing.readyAt,'забери готовое');
    if (Object.entries(o.needs).every(([k,n])=>(homeInventory(s)[k]||0)>=n)) return 'Всё для варки есть';
    return o.accepted ? 'Собери ингредиенты' : 'Нужны ингредиенты';
  }
  function orderRow(o,brief=false) {
    return scrollRow(o.id,personPic(o.target),o.title,
      `${o.client} · ${label(o)}`,brief===true && !o.ready && !o.stored && !o.reserved ? '+'+money(o.pay) : `+${money(o.pay)} · ${orderStatus(o)}`,
      o.ready ? 'is-ready' : o.accepted ? 'is-active' : '');
  }

  function board() {
    const list = freeBoard(read());
    const section = (title,filter) => {
      const rows = list.filter(filter);
      return rows.length ? sub(title)+stack(...rows.map(orderRow)) : '';
    };
    sheet('village','Доска объявлений','Чистая награда после расходов на тару',
      late().shortcut()+regional.localOrders()+section('В работе',o=>o.accepted)+section('Новое в краю',o=>!o.accepted&&o.recommended)+section('Истории жителей',o=>!o.accepted&&!o.recommended&&o.story)
      +section('Новые заказы',o=>!o.accepted&&!o.recommended&&!o.daily&&!o.story)
      +section('Особое дело дня',o=>!o.accepted&&!o.recommended&&o.daily)+pendingErrands(read())
      +(read().free.expansion?'':actions(pathButton('cauldron','К котлу · сварить впрок'),btn('Журнал','book',secondary))));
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
    const clue = read().free.expansion&&storyGreeting(read(),id);
    const bay=id==='bog-herbalist'?regional.herbalist():null;
    const jobs = freeBoard(read()).filter(o=>o.target===id);
    const pending=read().village?.[id]?.accepted;
    const first = jobs.find(o=>o.ready&&o.accepted)||jobs.find(o=>o.accepted)||jobs[0];
    if (jobs.length===1&&!pending&&!clue&&!bay) { job(first.id,id); return; }
    const greeting = clue || bay?.greeting || jobs.find(o=>o.story)?.text || line;
    sheet('client',title,role,
      `<p>«${greeting}»</p>${stack(...jobs.map(orderRow))}${actions(story(id),bay?.link||'',btn('До встречи','close',secondary))}`,
      {portrait:personPic(id),data:{target:id}});
  }

  function seedLesson(sprouted=false) {
    const s = read(), growth = growthStatus(s);
    sheet('seed-lesson','В огороде Веды','Лунная трава',
      `<div class="item-summary">${img(art(sprouted?'herb':'bed'))}
      <p>${sprouted?'«Уже тянется к свету. У тебя дома тоже взойдёт. А для моих саженцев годится и лесная трава».':
        'Веда проводит пальцем бороздку. «Семена оставь у самой поверхности. Им нужен лунный свет. Вот, попробуй на моей грядке». '}</p></div>
      ${sprouted?note('На твоей грядке: '+growth.yield+' травы за '+seconds(growth.growMs)+'. Семена входят в цену грядки. Ждать урожая для варки не нужно.') : ''}
      ${actions(!sprouted ? btn('Попробовать посеять','seed-preview') :
        s.bed ? pathButton('bed','К своей грядке') : btn('Посмотреть грядку · '+money(known('bed').price),'grow-bed'),
        card(storyId('veda'))?btn('К заказу Веды',storyId('veda'),secondary):'',btn('Вернуться на поляну','close',secondary))}`,
      {portrait:personPic('veda')});
  }
  function sealEntry() {
    const chapter = read().free.chapter;
    if (chapter.rune !== 2) {
      sheet('seal','Камень под золой','У тропы',
        `<div class="item-summary">${img(art(chapter.rune?'rock_medium_01':'moss-rock'))}
        <p>Из-под серой золы выступает край плиты. Неподалёку лежит маленькое рыжее перо.</p></div>`+
        actions(btn('Что знает Горан?',storyId('goran')),btn('Оставить на потом','close',secondary)));
      return;
    }
    sheet('seal-memory','Старая Печать','Запись в журнале',
      `<div class="item-summary">${img(art('rune_sigil_01'))}<p>${sealNote}</p></div>`+
      storyAside(sealMemory)+actions(card(storyId('goran'))?btn('К просьбе Горана',storyId('goran')):'',
        btn('Вернуться на поляну','close',secondary)));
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
    const source = o.unlocked && !o.ready && !o.stored && !o.reserved && !read().brewing
      ? o.missing?.[0]??Object.keys(o.needs).find(k=>(homeInventory(read())[k]||0)<o.needs[k]) : null;
    const first = !accepted ? btn('Взять заказ','accept',{disabled:!o.unlocked})
      : o.runePending ? pathButton('seal',exploring()?'Отметить район плиты':read().free.chapter.rune ? 'К камню · Телекинез I' : 'К камню · Огонь I')
      : o.stored ? pathButton('house-chest','Забрать из сундука')
      : o.reserved ? btn('Получить из хранилища','exp-overflow')
      : handoff && at ? o.haggle?'':btn('Передать · +'+money(o.proceeds??o.pay),'hand-in')
      : handoff ? btn(exploring()?'Отметить заказчика':'Отнести заказ лично','visit-'+o.target)
      : source ? btn('Где взять: '+product(source),'item-'+source)
      : pathButton('cauldron',read().brewing ? 'К котлу' : 'К котлу · '+product(o.product));
    const s = read();
    sheet((at?'client-job-':'job-')+id,o.client,o.title,
      `${o.story&&accepted ? storyAside(o.story==='goran'&&!o.runePending?sealMemory:o.cat) : '<p>«'+o.text+'»</p>'}
      ${o.stored||o.reserved?sub(label(o))+pair('В сумке',s.inventory[o.product]||0)+
        (s.free.expansion.storage.chest[o.product]?pair('В сундуке',s.free.expansion.storage.chest[o.product]):'')+
        (o.reserved?pair('На хранении',s.free.expansion.storage.overflow[o.product]):''):pair(label(o),amount(o.product,o.count))}
      ${reward(coin(o.pay),'+'+o.xp+' опыта')}
      <p class="small">Заказ: ${money(o.gross)}. ${o.vialsUsed?'Свои флаконы: '+o.vialsUsed+' · экономия '+money(o.vialsUsed*2)+'. ':''}За тару ${o.proceeds>o.pay?'уже заплатили':'вычтем'} ${o.fee}.</p>
      ${o.ready || o.stocked || o.stored || o.reserved ? '' : s.brewing?.product===o.product ? '<p class="small">Ингредиенты уже в котле.</p>' : supplies(o.needs,true)}
      ${o.story==='veda'&&!o.ready&&!o.stored&&!o.reserved ? '<p class="small">Подойдёт трава из леса или с грядки. Ждать урожая не нужно.</p>' : ''}
      ${note(orderStatus(o))}
      ${handoff&&at&&o.haggle?note('Марфа просит −10 монет от согласованной оплаты. Ты можешь не соглашаться.')+
        actions(btn('По договору · +'+money(o.proceeds??o.pay),'haggle-insist'),
          btn('Уступить · +'+money(Math.max(0,(o.proceeds??o.pay)-10)),'haggle-discount',secondary),
          btn('Уйти с товаром','haggle-decline',secondary)):''}
      ${actions(first,
        accepted&&o.runePending&&!o.stocked&&!o.stored&&!o.reserved ? pathButton('cauldron','К котлу',secondary) : '',
        o.story==='veda'&&accepted ? btn('Веда показывает посадку','seed-lesson',secondary) : '',
        o.story==='goran'&&!o.runePending ? btn('Запись о Печати','seal-memory',secondary) : '',
        !o.unlocked&&r ? btn('Как открыть рецепт','formula-'+o.kind,secondary) : '',
        !at&&!handoff ? btn(exploring()?'Отметить заказчика':'Встретиться с заказчиком','visit-'+o.target,secondary) : '',
        !at&&accepted&&s.free.tracked!==id ? btn('Сделать главной целью','track',secondary) : '',
        at ? story(target) : '',
        !at ? btn('К объявлениям','village',secondary) : btn('До встречи','close',secondary),
        !at&&(accepted||(!o.daily&&!o.story&&!o.expandedStory)) ? side(accepted?(o.story||o.expandedStory?'Отложить просьбу':'Отказаться от заказа'):'Сменить объявление','skip-order') : '')}`,
      {data:{id,target},portrait:personPic(o.target)});
  }

  function storyReceipt(o,before) {
    const s = read(), chapter = s.free.chapter;
    const first = before.orders === 0;
    const topics = first ? ['bed','hearth'] : o.story === 'veda' ?
      (s.bed?['growth','yield']:['bed']) : ['sickle','pot'];
    const choices = topics.filter(id=>!known(id).owned).map(choice);
    if ((first || o.story !== 'veda') && (!known('fire').owned || !known('tk').owned)) choices.push(magicChoice());
    sheet('receipt',o.client,'Заказ выполнен · '+o.title,
      `<p>«${o.thanks}»</p>
      ${reward(coin(s.coins-before.coins),'+'+(s.xp-before.xp)+' опыта')}
      ${springInvitation(before)}
      ${freeLevel(s).level>freeLevel(before).level ? note('Уровень '+freeLevel(s).level+'! В гримуаре открылись испытания для усиления магии.') : ''}
      ${o.story==='goran' ? side('Тайна Печати · запись в журнале','seal-memory') : ''}
      ${o.story==='veda' ? side('Как посадить лунную траву','seed-lesson') : ''}
      ${choices.length ? sub('На что потратить · '+account())+stack(...choices) : ''}
      ${chapter.done.length===firstOrders.length ? note('Четыре истории завершены. На доске остаются обычные заказы и особое дело дня.') : ''}
      ${actions(btn('К объявлениям','village'),btn('До встречи','close',secondary))}`, {portrait:personPic(o.target)});
  }
  function receipt(o,before) {
    if (o.story) return storyReceipt(o,before);
    const s = read();
    const text = {
      P:'«Смотри, как светится на солнце. Вот теперь можно в дорогу!»',
      A:'«Ты вовремя! Чуть не пришлось отправляться с пустыми руками».',
      B:'«Точно такой запах был в бабушкиной мастерской. Кажется, я даже помню, где у неё лежал этот рецепт».',
      S:'«Теперь пусть хоть неделю льёт. Посмотри, как капли скатываются с дерева!»',
      F:o.target==='daughter'?'«Папа ответил с другого берега! Видишь? Два огонька. Значит, всё хорошо».':'«Теперь в лесу не придётся искать дорогу на ощупь».',
      T:'«Держи флакон вот так. Даже сквозь рукавицы греет!»',
    }[o.kind];
    const house=expHouse(s),idea=house?.offers?.find(u=>u.id===house.suggested&&!u.owned&&!u.building);
    const next=suggested(freeUpgrades(s));
    sheet('receipt',o.client,'Заказ выполнен',
      `<p>${o.thanks?safeText(o.thanks):text||'«Спасибо. На тебя можно положиться!»'}</p>
      ${reward(coin(s.coins-before.coins),'+'+(s.xp-before.xp)+' опыта',s.sapphires>before.sapphires?gems(s.sapphires-before.sapphires):'')}
      ${springInvitation(before)}
      ${freeLevel(s).level>freeLevel(before).level ? note('Новый уровень: '+freeLevel(s).level+'! В гримуаре видны испытания и новые возможности.') : ''}
      ${idea?sub('Следующая цель')+scrollRow('exp-repair-'+idea.id,iconFile(idea.icon),idea.title,idea.effect,money(idea.price)):next ? sub((next.available?'Уже по карману':'Следующая цель')+' · '+account())+upgradeRow(next) : ''}
      ${actions(btn('До встречи','close'))}`,{portrait:personPic(o.target)});
  }

  function potShelf(s) {
    const shelf=s.packFixtures?.shelf;
    if(!shelf)return '';
    const n=shelfUsed(s), free=expStorage(s)?.bagFree;
    const items=[...new Set(freeRecipes(s).map(r=>r.product))];
    const slots=items.filter(k=>shelf[k]||s.inventory[k]>0).map(k=>{
      const take=shelf[k]?btn('В сумку · '+shelf[k]+' на полке','pack-take-'+k,{secondary:true,disabled:!free}):'';
      const put=s.inventory[k]&&n<2?btn('На полку · 1 шт.','pack-shelve-'+k,secondary):'';
      return take||put?'<strong>'+safeText(product(k))+'</strong>'+actions(take,put):'';
    }).join('');
    return '<details class="exp-ritual-control"><summary>Полка у котла · '+n+'/2 · флаконы: '+s.packFixtures.vials+'</summary>'+
      '<small>Отложи зелье, чтобы не продать его случайно. Пустые флаконы экономят по 2 монеты на заказах настоя и тоника.</small>'+
      (slots||'<p class="small">Свари зелье и поставь его сюда.</p>')+
      (!free&&n?'<small>Чтобы забрать зелье, освободи место в сумке.</small>':'')+'</details>';
  }
  function recipes(atPot=true) {
    const s = read(), list = freeRecipes(s), jobs = freeBoard(s).filter(q=>q.accepted&&!q.ready&&!q.stored&&!q.reserved);
    const line = r => {
      const progress=r.unlocked ? seconds(r.ms)+' · В сумке: '+(s.inventory[r.product]||0) : r.kind==='S'?'Нужна каменная ступка.':r.lock;
      const status=(jobs.some(q=>q.kind===r.kind)?'Для заказа · ':'')+(r.available ? 'Можно варить' : r.unlocked ? r.reason : 'Пока закрыт');
      if(!r.expandedChapter)return scrollRow('formula-'+r.kind,icon(r.product),label(r),progress,status,r.available?'is-ready':'');
      const ingredients=Object.entries(r.needs).map(([id,n])=>product(id)+(n>1?' × '+n:'')).join(' · ');
      return scrollRow('formula-'+r.kind,icon(r.product),safeText(label(r)),
        safeText('Котёл, '+seconds(r.ms)+' · '+ingredients)+'<br>'+safeText(recipeUse(r)),
        safeText(r.unlocked?status:progress),r.available?'is-ready':'');
    };
    const workshops=s.free.expansion?.swamp?.owl?sub('Особое ремесло')+stack(
      scrollRow(late().offer('still')?.owned?'late-still':'project-still',icon('dewdrop'),'Перегонка и выдержка',late().workshopPreview(),
        'Куб, погреб и чаша')):'';
    sheet('formulas',atPot?'Котёл':'Книга рецептов',atPot?'Вари впрок или под заказ':'Рецепты, сырьё и кому оно пригодится',
      (atPot?potShelf(s):'')+(!s.free.expansion?potLinks():expHouse(s)?.offers?.some(o=>o.id==='workshop'&&o.owned)?side('Ручной помол','exp-process'):'')+stack(...list.filter(r=>r.unlocked).sort((a,b)=>Number(jobs.some(j=>j.kind===b.kind))-Number(jobs.some(j=>j.kind===a.kind))).map(line))
      +(list.some(r=>!r.unlocked)?sub('Следующие рецепты')+stack(...list.filter(r=>!r.unlocked).map(line)):'')
      +workshops+actions(btn('Улучшить мастерскую','homestead',secondary)),{data:{atPot}});
  }
  function formula(kind,atPot) {
    const s=read(), r=recipe(kind);
    if (!r) return;
    const moth=atPot&&mothRecipe(s,r,homeInventory(s));
    const lockTo={S:'mortar',T:'fire',F:'tk'};
    const ready = r.available ? atPot?'Можно варить прямо сейчас.':'Ингредиенты собраны. Варка у котла.' : r.reason;
    const result = r.unlocked && atPot ? btn('Сварить · '+seconds(r.ms),'cook-'+kind,{disabled:!r.available})
      : r.unlocked ? pathButton('cauldron',exploring()?'Отметить котёл':'К котлу') : lockTo[kind] ? btn('Показать улучшение','grow-'+lockTo[kind])
        : btn('Свериться с журналом','book',secondary);
    sheet('formula-'+kind,r.title,'В сумке: '+(s.inventory[r.product]||0),
      `${pair('Получится: '+r.count+' шт.',seconds(r.ms))}
      ${r.expandedChapter?'<p class="small">Способ приготовления: в котле.</p>':''}
      ${supplies(r.needs,true)}
      ${r.saving ? note('Мерная ложка сэкономила один ингредиент.') : ''}
      ${moth?note('Чернильный мотылёк проявил строку: вместо одной лунной травы возьми морозник. Остальной рецепт не меняется.'):''}
      ${note(!r.unlocked&&kind==='S'?'Открой каменную ступку в «Улучшениях».':ready)}
      ${r.useNote?`<p class="recipe-destination" data-recipe-use><b>Кому пригодится</b>${safeText(recipeUse(r))}</p>`:''}
      ${r.kind==='FEATHER'?btn('Образцы дождя и применение','pv/rain',secondary):r.contract?'<p class="small">Получишь ровно указанную сумму. Варить можно заранее.</p>':
        `<p class="small">Тара: ${money(r.fee)}. При сдаче заказа вычтем из оплаты. Варить можно и без заказа.</p>`}
      ${actions(result,moth?btn('Сварить с морозником','cook-moth',{secondary:true,disabled:!moth.available}):'',r.contract?btn('Контракты лавки','late-contracts',secondary):r.expandedChapter?btn('Доска объявлений','village',secondary):'',
        btn('Все рецепты',atPot?'open-recipe':'recipe-book',secondary),!atPot?btn('В сумку','bag',secondary):'')}`,
      {data:{kind,atPot},portrait:icon(r.product)});
  }
  function potLinks(){
    const s=read(), next=['hearth','pot'].map(known).filter(u=>!u.owned);
    let task = '';
    if (s.free.chapter && s.brewing && s.brewing.readyAt > now()) {
      const current = card(s.free.tracked);
      if (current?.runePending) task = side('Пока варится: осмотреть камень','walk-seal');
      else if (current?.story==='veda') task = s.bed ? side('Пока варится: к грядке','walk-bed') : side('Пока варится: совет Веды','seed-lesson');
      const a=springGuide(s,exploring());
      if(a?.link && !a.claimed) task = side(exploring()?'Пока варится: район родника':'Пока варится: '+a.link,a.action)+task;
      else if(a?.claimed&&!s.free.expansion) task = side('Пока варится: способности Капеля','familiar')+task;
      if(s.free.expansion&&!exploring()) task = !task&&expView(s,now())?.lead?.detail ? note(expView(s,now()).lead.detail) : task;
      else if (!task && (!s.orders || current?.story)) task = side('Пока варится: сравнить улучшения','homestead');
    }
    task+=potShelf(s);
    if(!next.length)return task;
    return task+`<div class="pot-links">${next.map(u=>`<button type="button" data-action="grow-${u.id}">
      ${img(upgradeIcon[u.id])}<span>${u.id==='hearth'?'Улучшить очаг':'Широкий котёл'}
      <small>${benefit(s,u.id).replace('Обычная варка: ','')}</small></span></button>`).join('')}</div>`;
  }
  function needs(u){
    const s=read(), parts=[];
    if(u.owned)return 'Уже есть';
    if(u.available)return 'Доступно';
    if(s.coins<u.price)parts.push('Ещё '+money(u.price-s.coins));
    if(u.dust){
      const t=freeTrial(s,u.id);
      if(s.xp<u.requiredXP)parts.push('ур. 2: '+s.xp+'/'+u.requiredXP+' опыта');
      if(!t.passed)parts.push('испытание '+t.step+'/'+t.total);
      if((homeInventory(s).dust||0)<u.dust)parts.push('нет пыли');
    }else if(u.id==='pot'&&s.free.sold.P<2)parts.push('обычные заказы '+s.free.sold.P+'/2');
    else if(u.id==='growth'&&!s.harvests)parts.push('собери первый урожай');
    else if(u.id==='yield'&&s.harvests<3)parts.push('урожаи '+s.harvests+'/3');
    else if(u.reason&&!u.reason.startsWith('Не хватает монет'))parts.push(u.reason);
    return parts.join(' · ');
  }
  function upgradeRow(u){
    const s=read(), price=money(u.price)+(u.dust?' + 1 пыль':'');
    const status=u.owned?'Уже есть':u.available?'Можно купить · '+price:needs(u);
    return scrollRow('grow-'+u.id,upgradeIcon[u.id],u.title,
      benefit(s,u.id)+(!u.available&&!u.owned?' · '+price:''),status,u.owned?'is-owned':u.available?'is-ready':'');
  }
  // One catalogue, not a series of workshop / renovation menus. Each
  // improvement has exactly one home. Details stay here, except intentional
  // interactions such as placement and spell lessons.
  const groups={
    house:['Дом','floor','gemfloor','window','gemwindow','hearth','enchantedhearth','roof','gemroof','chest','bag','stocktable','facade','showcase',
      'shelf','showcaseplus','portfolio','desk','stall','seller','clerk','gardener','apprentice','alchemist','collector','mechanic','sortingtray'],
    brew:['Варка','pot','spoon','mortar','workshop','dryer','capacity','alchemy','runeburner','still','gemstill','herbarium','cellar','insulatedcellar'],
    garden:['Сад','bed','tray','sickle','knife','growth','yield','bed2','seeds','seedrack','land','greenhouse','gemglass','glassseedbed','irrigation','log','gemlog','pollinators','annex'],
    magic:['Магия','fire','tk','life','lens','artifact','waylamp','moonlamp','sieve','goldsieve','bowl'],
  };
  const views=new Set(['floor','window','roof','hearth','stocktable','facade','showcase','workshop','capacity','alchemy','land','greenhouse']);
  const swatches={floor:'parquet',gemfloor:'gemfloor',gemwindow:'gemwindow',gemroof:'gemroof',greenhouse:'greenhouse',gemglass:'gemglass',
    facade:'house-2',workshop:'society_workbench',stocktable:'coven_table',land:'glassframe'};
  const projectIcon=u=>swatches[u.id]?'./assets/economy/expansion/'+swatches[u.id]+'.webp':
    ['seedrack','glassseedbed','runeburner'].includes(u.id)?'./assets/economy/late/'+u.id+'.webp':
      upgradeIcon[u.id]||(u.icon?iconFile(u.icon):art('cottage'));
  const projectPrice=u=>u.currency==='sapphire'?u.price+' сапфиров':u.currency==='achievement'?'Достижение':money(u.price);
  const categoryFor=id=>Object.keys(groups).find(k=>groups[k].slice(1).includes(id));
  function openProject(id,message='') {
    const category=categoryFor(id);
    if(!read().free?.expansion||!category)return false;
    catalogue(category,{selected:id,message,reveal:true});
    return true;
  }
  // These are the map renderer's own layers, cropped to the same part of
  // the estate. Only the expanded row needs canvases, never every item.
  function compareMarkup(u,before){
    const labels=u.owned?before?['Было','Стало']:['Сейчас']:['Сейчас',u.building?'Когда готово':'После'];
    return `<div class="estate-compare" role="group" aria-label="${u.title}">${labels.map(title=>
      `<figure><canvas width="240" height="136" aria-label="${u.title} · ${title}"></canvas><figcaption>${title}</figcaption></figure>`).join('')}</div>`;
  }
  async function showPreview(root,s,u,before) {
    const canvases=root.querySelectorAll('.estate-compare canvas');
    if(!canvases.length)return;
    const focus=u.baseId||u.id;
    await worldReady();
    if(!canvases[0].isConnected)return;
    await Promise.all([estatePreview(canvases[0],before||s,null,focus),
      canvases[1]&&estatePreview(canvases[1],s,u.owned?null:u.id,focus)]);
  }
  function gardenWalks(s,away){
    const plots=expGarden(s,now()).plots;
    const glass=plots.find(p=>p.id==='greenhouse');
    const names={bed:'Грядка I',bed2:'Грядка II',bed3:'Грядка III',greenhouse:'Теплица'};
    const links=away?'':plots.map(p=>`<button type="button" class="secondary" data-action="walk-${plotHost(p.id)}">
      ${names[p.id]||p.title}<small>${p.crop?timer(p.crop.readyAt,'Созрело'):'Пусто'}</small></button>`).join('');
    return `<div class="estate-garden">${links?`<div class="estate-plots" aria-label="Подойти к посадкам">${links}</div>`:''}
      ${glass?'':`<button class="estate-path" type="button" data-action="project-greenhouse">
        ${img(projectIcon({id:'greenhouse'}))}<span><b>Расширение усадьбы</b><small>Три грядки → теплица</small></span><i aria-hidden="true">›</i></button>`}</div>`;
  }
  // Project only this change over the player's bonuses. When a finish
  // needs a missing base, quote the two stages separately, e.g. 57 → 54 s
  // for parquet, not the combined saving from a floor the player lacks.
  function fittingEffect(s,u) {
    const {id,baseId}=u;
    if(id==='tray') {
      const current=growthStatus(s).yield-Number(u.owned);
      return 'Любая культура: '+current+' → '+(current+1)+' за сбор.';
    }
    const keys=['floor','gemfloor','window','gemwindow','roof','gemroof','greenhouse','gemglass','enchantedhearth'];
    if(!keys.includes(id))return u.effect||u.text;
    const e=s.free.expansion, q=e.economy;
    const projected=on=>{
      const upgrades={...q.upgrades,[id]:on};
      if(baseId&&id!=='enchantedhearth')upgrades[baseId]=true;
      const economy={...q,upgrades};
      if(id==='enchantedhearth')economy.enchantedhearth=on;
      return {...s,free:{...s.free,expansion:{...e,economy}}};
    };
    const left=projected(false),right=projected(true);
    const change=fn=>fn(left)+' → '+fn(right);
    if(id==='window'||id==='gemwindow'){
      return 'Зона точного жара: '+change(w=>Math.round(100*(TERMS.tendZoneEnd-TERMS.tendZoneStart+2*expandedHeatWindow(w))))+'%.';
    }
    if(id==='floor'||id==='gemfloor'||id==='enchantedhearth'){
      const delta=change(w=>Math.ceil(time(w,'P')/1000));
      return (id==='enchantedhearth'?'Новые варки −15% до лимита. Настой: ':'Варка настоя: ')+delta+' с.';
    }
    const glass=id==='greenhouse'||id==='gemglass';
    const base=TERMS.garden[s.gardenLevel-1]?.growMs??TERMS.growMs;
    const delta=change(w=>Math.ceil(expandedGrowMs(w,base,glass?'greenhouse':'bed')/1000));
    const at=id==='greenhouse'?'+1 место под стеклом. ':id==='gemglass'?'В теплице −15%. ':'Все посадки −10%. ';
    return at+'Новая трава: '+delta+' с.';
  }
  // These are shortcuts to real catalogue entries, not a second store.
  // The spotlight links remain useful even before the next chapter opens.
  function milestoneStrip(all,shop) {
    const entries=[
      ['gemfloor','Паркет'],['workshop','Мастерская'],['greenhouse','Теплица'],
    ];
    return `<div class="estate-milestones" aria-label="Цели усадьбы">${entries.map(([id,title])=>{
      const u=all.find(p=>p.id===id);
      if(!u||u.owned||u.building)return '';
      const status=u.owned?'Готово':u.building?'Строится':u.day>shop.day?'Глава '+u.day:'';
      return `<button type="button" class="${u.currency==='sapphire'?'is-sapphire':''}" data-action="project-${id}" aria-label="${u.title} · ${u.owned||u.building?status:projectPrice(u)}">
        ${img(projectIcon(u))}<b>${title}</b><small>${status?status+(u.owned||u.building?'':' · '):''}${u.owned||u.building?'':img(sprite(u.currency==='sapphire'?'sapphire':'coin'))+u.price}</small>
      </button>`;
    }).join('')}</div>`;
  }
  function chapterGuide(s,shop){
    const lens=s.free.expansion.lens?.owned, spell=s.magic.fire>=2||s.magic.telekinesis>=2;
    const tasks=[!lens&&'Лунная линза',!spell&&'Огонь II или Телекинез II'].filter(Boolean).join(' и ');
    return `<details class="estate-roadmap" data-roadmap>
      <summary>${shop.stageName} · Что дальше?</summary>
      ${shop.day===1?`<p><b>Глава 2 · Лес.</b> Понадобятся ${tasks||'Лунная линза и вторая ступень одного дара'}.</p>`:''}
      ${shop.day<3?'<p><b>Глава 3 · Болота.</b> Там у живых и отражённых огней разное прошлое.</p>':''}
      <p><b>4–5 · Своя лавка.</b> Когда на тракт вернётся торговля, появятся оптовые заказы и продавец.</p>
      <p><b>6–7 · Новое ремесло.</b> Научись перегонке и найди мастера для усадьбы.</p>
      <p><b>8–10 · Ярмарка.</b> Заработай доверие городка и постепенно собери команду для лавки.</p>
      <p class="small">Этапы открывают твои поступки, не даты. Договор с сойкой после ярмарки ещё в разработке.</p>
    </details>`;
  }
  function catalogue(category='house',{selected,message,before,confirm=false,choosePlot=false,reveal=false,reset=false}={}){
    const s=read(), shop=expHouse(s);
    if(!shop||!Object.hasOwn(groups,category))return;
    const base=freeUpgrades(s).filter(u=>u.id!=='dryer'), charms=catalogueSapphires(s);
    const storage=expStorage(s),chest=storage.upgrades.find(o=>o.id==='chest');
    const expansion={...chest,icon:'bank',owned:chest.final,title:chest.final?'Домашний сундук':chest.title,
      text:chest.final?'Максимум: '+chest.limit+' предметов.':'Вместимость: '+chest.limit+' → '+(chest.limit+chest.add)+'. За достижение «'+chest.achievement+'».'};
    const all=[...base,...shop.offers,...charms,expansion,...late().offers()], ids=groups[category].slice(1);
    const owned=homeInventory(s), away=!!s.free.expansion.scene;
    const goals=ids.map(id=>all.find(u=>u.id===id)).filter(Boolean);
    const pinned=settings.saving||settings.expSaving;
    const active=goals.find(u=>u.id===selected);
    const bought=u=>u.owned||u.building;
    const past=goals.filter(bought),pending=goals.filter(u=>!bought(u));
    const ownedScope='home-'+category,ownedOpen=!!(active&&bought(active))||!reset&&purchasedIsOpen(ownedScope);
    const tabs=`<nav class="exp-tabs home-tabs" aria-label="Группы улучшений">${Object.entries(groups).map(([k,[label,...list]])=>
      `<button class="secondary" type="button" aria-pressed="${category===k}" data-action="home-${k}">${label}${all.some(o=>o.available&&list.includes(o.id))?'<i aria-label="Можно улучшить"></i>':''}</button>`).join('')}</nav>`;
    const intro=category==='house'?milestoneStrip(all,shop)+chapterGuide(s,shop):'';
    const render=u=>{
      const id=u.id,extra=!base.includes(u),gem=u.currency==='sapphire',pinnedHere=id===pinned;
      const chosen=u===active, viewing=views.has(u.baseId||id), ready=u.owned||u.building;
      const effect=extra?fittingEffect(s,u):benefit(s,id)||u.text;
      const costs=Object.entries(u.materials||{}).map(([k,n])=>name(k)+' '+(owned[k]||0)+'/'+n);
      if(u.dust)costs.push('Пыль '+(owned.dust||0)+'/'+u.dust);
      if(u.buildMs)costs.push('Время '+clock(u.buildMs));
      const school=paths[id]?freeTrial(s,id):id==='life'?lifeTrial(s):null;
      const trial=school?.available&&!away&&!(u.day>shop.day);
      const price=projectPrice(u);
      const buy=paths[id]?'grow-'+id:trial?'exp-life-trial':(gem?'gild-':extra?'renovate-':'install-')+id;
      const label=trial?'Испытание':school?'Изучить':id==='bed'||u.plots?.length?'Место':u.buildMs?'Начать':u.group==='staff'?'Нанять':u.baseId?'Зачаровать':id==='bag'?'Расширить':'Купить';
      if(trial)costs.push('После испытания: '+price);
      const available=!away&&(u.available||trial);
      const gate=({
        workshop:s.free.expansion.mill?.done?'':'оживи мельницу',
        bed2:s.bed?'':'первая грядка',land:s.free.expansion.economy.plots?.bed2?'':'вторая грядка',greenhouse:'новый участок и 180 опыта',
        alchemy:'мастерская помола',capacity:'широкий котёл',irrigation:'грядка',
        artifact:'Астрал I и зачарованная линза',life:'Вереск, древний дуб и 180 опыта',
        seeds:'помощь Вереску',lens:'линза и живой дуб',tray:'грядка',gemglass:'теплица',
        dryer:'первый помол или заказ на пропитку',
      })[id];
      let reason=u.available||trial?'':extra?u.reason:needs(u);
      if(id==='chest'&&reason.startsWith('Достижение:'))reason='';
      if(u.commerce)reason=u.reason||'';
      else if(u.day>shop.day)reason='Глава '+u.day+(gate?' · '+gate:'');
      else if(away&&/Вернись/.test(reason))reason='';
      else if(id==='greenhouse'&&s.xp<180)reason='Новый участок и опыт: '+s.xp+'/180.';
      if(gem&&!u.commerce&&u.baseId&&reason.startsWith('Сначала нужно улучшение'))reason='Сначала «'+all.find(o=>o.id===u.baseId).title+'».';
      const pin=`<button type="button" data-action="pin-${id}" class="home-pin" aria-label="${pinnedHere?'Убрать цель':'Копить на '+u.title}" aria-pressed="${pinnedHere}">${pinnedHere?'★':'☆'}</button>`;
      const status=u.upgradedTo?'Вместо этого: '+u.upgradedTo:u.currency==='achievement'?'✓ Получено':'✓ Куплено';
      const summary=`${img(projectIcon(u))}<span><strong>${u.title}</strong>${u.owned?'<b class="estate-done">'+status+'</b>':''}
        <small>${effect}</small>${!ready&&costs.length?`<small>${costs.join(' · ')}</small>`:''}
        ${!ready&&u.credit?`<small>Вернётся за обычную версию: ${money(u.credit)}.</small>`:''}
        ${!ready&&reason?`<small class="home-reason">${reason}</small>`:''}
        ${u.building?`<b data-exp-build-time="${u.finishAt}">Осталось ${clock(u.finishAt-now())}</b>`:''}
        ${viewing?`<small class="estate-link">${chosen?'Свернуть ▴':u.owned?'Посмотреть ▾':'Сравнить ▾'}</small>`:''}</span>`;
      let control='';
      if(chosen&&confirm&&gem&&available)control=`<div class="estate-check"><b>Сапфиры: ${s.sapphires} → ${s.sapphires-u.price}${u.materials?' · '+Object.entries(u.materials).map(([k,n])=>name(k)+' × '+n).join(' · '):''}</b>
        ${btn('Отмена','cancel-project',secondary)}${btn('Потратить '+u.price+' сапф.',u.commerce?'late-confirm':'confirm-'+id)}</div>`;
      else if(chosen&&choosePlot&&u.plots?.length&&available)control=`<div class="estate-check"><b>Место для грядки · ${price}</b>${u.plots.map(p=>
        btn(({plot1:'Слева от дома',plot2:'Перед домом',plot3:'Справа от дома'})[p.id],'exp-plot-'+p.id)).join('')}${btn('Отмена','cancel-project',secondary)}</div>`;
      else if(id==='chest')control=available?btn('К сундуку за наградой','exp-chest-walk',secondary):'';
      else if(!ready)control=available?btn(trial?label:label+' · '+price,buy,{event:u.commerce?u.action:null}):`<span class="estate-price">${img(sprite(gem?'sapphire':'coin'))}${price}</span>`;
      else if(u.commerce)control=late().afterPurchase(u);
      const focus=u.baseId||id;
      const destination=focus==='greenhouse'?'Подойти к теплице':focus==='land'?'К третьей грядке':
        ['roof','facade','showcase'].includes(focus)?null:'Зайти в дом';
      return `<article class="home-row estate-row${pinnedHere?' is-pinned':''}${u.owned?' is-owned':''}${chosen?' is-selected':''}${gem?' is-sapphire':''}" data-project="${id}"${u.commerce?' data-trade-id="'+id+'"':''}>
        ${viewing?`<button type="button" class="estate-item" data-action="preview-${id}" aria-expanded="${chosen}">${summary}</button>`:`<div class="estate-item">${summary}</div>`}
        ${ready||id==='chest'?'':pin}
        ${chosen&&viewing?compareMarkup(u,before):''}
        ${chosen&&message?`<span class="estate-notice" role="status">${message}</span>`:''}
        ${control}
        ${u.owned&&id==='workshop'&&(!away||s.free.expansion.scene==='mill')?btn('Ручной помол','exp-process',secondary):''}
        ${chosen&&u.owned&&!away&&viewing&&destination?btn(destination,'estate-return',secondary):''}
      </article>`;
    };
    // Keep coin and sapphire counterparts adjacent, including after purchase.
    const link=category==='brew'?`<div class="late-links">${btn('Книга рецептов','recipe-book',secondary)}${!away?pathButton('cauldron','Отметить котёл',secondary):''}</div>`:
      category==='garden'?gardenWalks(s,away):'';
    const wallet=account()+' · '+s.sapphires+' сапф.'+(category==='magic'?' · '+(owned.dust||0)+' пыли':'')+
      (trial7?`<button type="button" data-action="bank" class="estate-bank">${img(sprite('sapphire'))}Банк +</button>`:'');
    const groupsSeen=new Set();
    const sections={shop:'Торговля',staff:'Помощники',estate:category==='brew'?'Перегонка':'Новые участки',artifacts:'Артефакты'};
    const stock=pending.map(u=>{
      const heading=u.commerce&&sections[u.group]&&!groupsSeen.has(u.group)?sub(sections[u.group]):'';
      if(u.commerce)groupsSeen.add(u.group);
      return heading+render(u);
    }).join('');
    // A repeatable expansion keeps its next tier for sale. Show the
    // capacity already earned separately, without duplicating a purchase.
    const invested=category==='house'?storage.upgrades.filter(u=>u.step>1&&!u.final).map(u=>
      `<article class="home-row estate-row is-owned"><div class="estate-item">
        ${img(u.id==='bag'?'./assets/ui/craft-bag.webp':sprite('bank'))}<span><strong>${u.id==='bag'?'Сумка':'Домашний сундук'}</strong>
        <small>Вместимость сейчас: ${u.limit} предметов.</small></span></div></article>`):[];
    sheet('homestead','Улучшения',wallet,
      tabs+intro+late().projectLinks(category)+link+
      (category==='house'?regional.estateLinks():'')+
      purchasedSection(ownedScope,[...past.map(render),...invested],{open:ownedOpen})+
      (away?note('Цены можно посмотреть здесь. Для покупки вернись в деревню.'):'')+
      `<section class="catalog-stock" aria-label="Улучшения в продаже">${stock||note('Все улучшения этой группы уже приобретены.')}</section>`,
      {data:{category,selected:active?.id||selected,confirm,choosePlot,step:active?.step}});
    const root=document.querySelector('#eco-modal .sheet-body');
    if(reset)root.scrollTop=0;
    if(active) {
      showPreview(root,s,active,before).catch(()=>{
        const preview=root.querySelector('.estate-compare');
        if(preview)preview.textContent='Предпросмотр недоступен.';
      });
      const row=root.querySelector('.estate-row.is-selected');
      if(reveal&&row) {
        const top=root.querySelector('.home-tabs').getBoundingClientRect().bottom+4;
        const rect=row.getBoundingClientRect();
        const divider=row.closest('.catalog-owned')?.querySelector('summary')?.getBoundingClientRect();
        const anchor=divider&&rect.top-divider.bottom<=12?divider.top:rect.top;
        if(anchor<top||rect.bottom>root.getBoundingClientRect().bottom)root.scrollTop+=anchor-top;
      }
    }
  }
  function home(){
    if(read().free.expansion){catalogue();return;}
    const s=read(), list=freeUpgrades(s), saved=savingGoal(list);
    const section=(title,rows)=>rows.length?sub(title)+stack(...rows.map(upgradeRow)):'';
    const group=(title,ids)=>section(title,ids.map(id=>list.find(u=>u.id===id)).filter(u=>!u.owned&&u!==saved));
    const first=!list.some(u=>u.owned);
    sheet('homestead','Улучшения',account()+' · '+(s.inventory.dust||0)+' пыли · '+s.sapphires+' сапф.',
      `<div class="folio-actions">${side(s.brewing?'Котёл · '+timer(s.brewing.readyAt):'К котлу','walk-cauldron')}
       ${s.bed?side(s.crop?'Грядка · '+timer(s.crop.readyAt):'К грядке','walk-bed'):side('К заказам','village')}</div>
       ${s.free.adventure?.claimed?side('Капель · умения','familiar'):''}
       ${saved?sub('Моя цель')+upgradeRow(saved):''}
       ${first?group('С чего начать',['hearth','bed']):''}
       ${group('Магия · новые места',['fire','tk'])}
       ${group('Варка',first?['pot','mortar','dryer']:['hearth','pot','mortar','dryer'])}
       ${group('Сад и сбор',first?['sickle','growth','yield']:['bed','sickle','growth','yield'])}
       ${section('Уже в усадьбе',list.filter(u=>u.owned))}
       ${sub('Мечта · своя волшебная лавка')}
       <div class="item-summary">${img(art('cat'))}<p>«Сначала наладим дело дома. А когда-нибудь над дверью будет наша вывеска. Без герба гильдии!»</p></div>
       <p class="small">Лавка пока только в планах.</p>
       ${actions(btn('Лавка сапфиров','premium',secondary),btn('Гримуар','grimoire',secondary))}`);
  }
  const saveButton=id=>btn(settings.saving===id?'Убрать цель':'Выбрать целью','save-goal-'+id,secondary);
  function earningButton(u){
    const s=read();
    if(u.owned||u.available)return '';
    if(['growth','yield'].includes(u.id)&&(!s.bed||s.harvests<(u.id==='growth'?1:3)))
      return s.bed?pathButton('bed','К грядке'):btn('Сначала разбить грядку','grow-bed');
    if(u.id==='dryer'&&!s.mortar)return btn('Открыть рецепт: ступка','grow-mortar');
    if(u.dust&&s.xp<u.requiredXP&&!s.logMoved)return pathButton('log','Поднять бревно · +10 опыта');
    if(s.coins<u.price||s.xp<u.requiredXP||!u.dust){
      const o=freeBoard(s).find(q=>q.kind===(u.id==='dryer'&&!s.free.sold.S?'S':'P')&&!q.daily);
      return btn('К заказам'+(o?' · +'+money(o.pay):''),'village');
    }
    return '';
  }
  const tips={
    hearth:'Очаг ускорит настои, тоники и мази, даже если варка уже идёт.',
    bed:'Выбери участок у дома. После посадки лунная трава вырастет здесь, а не только в лесу.',
    growth:'Компост ускорит и траву, которая уже растёт.',
    yield:'После каждой посадки можно срезать на одну траву больше.',
    pot:'Две партии за одну варку. На четыре настоя нужны четыре травы и четыре гриба.',
    dryer:'Ускоряет варку смоляной пропитки.',
    mortar:'Открывает рецепт смоляной пропитки и новые заказы.',
    sickle:'После каждой закладки в котёл первый сбор в лесу даёт две травы вместо одной.',
  };
  function finishGoal(id) {
    if(settings.saving===id){settings.saving=null;saveSettings();}
  }
  function builtBed(){
    finishGoal('bed');
    toast('Грядка готова! Посади лунную траву: '+benefit(read(),'bed')+'.');
  }
  function improvement(id,before){
    const s=read(),u=known(id);
    const saved=['brewing','crop'].reduce((total,k)=>total+Math.max(0,(before[k]?.readyAt||0)-(s[k]?.readyAt||0)),0);
    return `<div class="upgrade-earned" data-improved="${id}">
      ${img(upgradeIcon[id])}<span><b>${benefit(s,id)}</b>
      <small>${saved?'Оставшееся время сократилось на '+seconds(saved)+' · ':''}Монеты: ${before.coins} → ${s.coins}${u.dust?' · Пыль: '+(homeInventory(before).dust||0)+' → '+(homeInventory(s).dust||0):''}</small></span></div>`;
  }
  function upgrade(id,before=null) {
    if(paths[id]){school(id,before);return;}
    if(!before&&openProject(id))return;
    const s=read(), u=known(id);
    if(!u)return;
    const dest=['bed','growth','yield'].includes(id)?'bed':id==='sickle'?null:'cauldron';
    const after=dest?pathButton(dest,dest==='bed'?'К грядке':'К котлу'):btn('Собрать траву','item-herb');
    const status=before?'Готово!':u.owned?'Улучшение установлено':'Постоянное улучшение';
    const more=suggested(freeUpgrades(s));
    sheet('improve-'+id,u.title,status,
      `${before?improvement(id,before):`<div class="item-summary">${img(upgradeIcon[id])}<p><b>${benefit(s,id)}</b><br>${tips[id]}</p></div>`}
       ${u.owned?'':stats(row('Монеты',s.coins+' / '+u.price,s.coins>=u.price?'ready':'missing'),
         s.coins>=u.price?row('Останется',String(s.coins-u.price)):'')}
       ${!u.owned&&!u.available?note(needs(u)):''}
       ${actions(u.owned?after:btn(id==='bed'?'Выбрать место · '+u.price:'Улучшить · '+money(u.price),'buy-'+id,{disabled:!u.available}),
         earningButton(u),!u.owned?saveButton(id):'',btn('Все улучшения','homestead',secondary))}
       ${before&&more?sub('Следующая идея')+upgradeRow(more):''}`,{data:{id}});
  }

  function grimoire() {
    const s = read(), rowSchool = ([id,p]) => {
      const owned=s.magic[p.name]>=2;
      return scrollRow((s.free?'grow-':'first-')+id,upgradeIcon[id],p.title+(owned?' II':' I'),!s.free?p.first:p.second,
        !s.free ? 'Выбрать дар' : owned ? s[p.unlocked]?'Путь открыт':'Применить дар в мире' : 'II ступень · '+money(known(id).price)+' + 1 пыль · '+needs(known(id)),
        owned?'is-ready':'');
    };
    sheet('grimoire','Гримуар','Магия и мастерство',
      dominionLink(s)+progress()+stack(...Object.entries(paths).map(rowSchool))+
      (!s.free?note('Спаси малиновку, чтобы открыть испытания и изучать новые ступени.'):'')+sub('Следующие главы')+
      `<div class="folio-preview">${img(sprite('heart'))}<div><b>Жизнь ${s.magic.life?(s.magic.life===2?'II':'I'):'· в лесу'}</b><br>Вернуть силу живым корням.</div></div>
      ${s.magic.life?btn('Развить Жизнь','exp-repair-life',secondary):''}
      <div class="folio-preview">${img(sprite('astral_lens'))}<div><b>Астрал ${s.magic.astral>=2?'II':s.magic.astral?'I':'· в болотных руинах'}</b><br>${s.magic.astral>=2?'Проявляет скрытые проходы.':s.magic.astral?'Позволяет увидеть следы исчезнувшей магии.':'Увидеть след, которого прежде не было.'}</div></div>
      ${s.free?.expansion?.lens?.owned?btn('Лунная линза · снаряжение','exp-gear',secondary):''}
      <p class="small">Опыт дают за помощь жителям. Новая ступень требует уровня, испытания и ресурсов. Опыт не тратится.</p>`);
  }
  function school(id,before=null) {
    const s=read(), p=paths[id], u=known(id), trial=freeTrial(s,id);
    if (!p || !u) return;
    const open = s[p.unlocked];
    const quest = open ? pathButton(p.item,'Собрать: '+product(p.item)) : pathButton(p.target,p.journey);
    const req = stats(row('Уровень 2',s.xp+' / '+u.requiredXP+' опыта',s.xp>=u.requiredXP?'ready':'missing'),
      row('Испытание',trial.passed?'Пройдено':trial.step+' / '+trial.total,trial.passed?'ready':''),
      row(itemImg('dust')+' Пыль',(homeInventory(s).dust||0)+' / '+u.dust,homeInventory(s).dust>=u.dust?'ready':'missing'),
      row('Монеты',s.coins+' / '+u.price,s.coins>=u.price?'ready':'missing'));
    const next = trial.passed ? btn('Изучить · '+money(u.price)+' и 1 пыль','buy-'+id,{disabled:!u.available})
      : btn((trial.step?'Продолжить':'Пройти')+' испытание','trial-'+id,{disabled:!trial.available});
    sheet('school-'+id,p.title+' II','Гримуар · вторая ступень из пяти',
      `${before?improvement(id,before):''}<div class="item-summary">${img(art(open?p.item:p.gate))}<p>${p.second}</p></div>
      ${note('Новый заказ: '+recipe(p.kind).title+' · '+money(recipe(p.kind).pay)+' чистыми.')}
      ${u.owned ? '' : req}
      ${actions(u.owned ? quest : next, earningButton(u), !u.owned&&!homeInventory(s).dust ? btn('Найти руническую пыль','item-dust',secondary):'',
        !u.owned?saveButton(id):'',btn('К гримуару','grimoire',secondary),btn('Все улучшения','homestead',secondary))}`,{data:{id}});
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
  function premium(returnData=null,page='bank',reset=false) {
    const s = read(),grant=estateTrialGrant(s);
    const bank=trial7&&s.free?.expansion;
    const trial=grant?`<section class="estate-trial">${sub('Для тестирования')}
      ${grant.claimed?'<small>Получено '+grant.amount+' сапфиров. В кошельке: '+s.sapphires+'.</small>':
        `<small>Один раз, без оплаты. Сапфиры: ${s.sapphires} → ${s.sapphires+grant.amount}. Главы и стройки не пропускаются.</small>
          ${btn('Получить '+grant.amount+' тестовых сапфиров','estate-gift',secondary)}`}
      </section>`:'';
    if(bank){
      // Shop navigation is local to this sheet. Keep the original project
      // intact across tabs, pet details, test credits and returns to the bank.
      const tabs=[['bank',onlineNav?'Сапфиры':'Банк',sprite('sapphire')],['familiars','Фамильяры',petImage('salamander')],['upgrades','За сапфиры',sprite('ember')],['rubles',onlineNav?'Наборы за ₽':'За ₽',sprite('bank')]];
      if(onlineNav)tabs.splice(1,0,tabs.pop());
      const nav=`<nav class="exp-tabs shop-tabs" aria-label="Отделы лавки">${tabs.map(([id,label,art])=>
        `<button type="button" class="secondary" data-action="shop-${id}" aria-pressed="${page===id}">${img(art)}${label}</button>`).join('')}</nav>`;
      const upgrades=()=>{
        const rubleDuplicates=new Set(['knife','gemfloor','clerk']);
        const all=[...catalogueSapphires(s),...late().offers().filter(u=>u.currency==='sapphire'),...regional.premium()]
          .filter(u=>u.owned||!rubleDuplicates.has(u.id)&&!(u.id==='bag'&&u.step===1));
        const owned=all.filter(u=>u.owned);
        const line=u=>u.regional?scrollRow('atlas-'+u.region,u.icon,u.title,
          u.owned?u.effect:u.area+' · '+projectPrice(u),u.owned?'✓ Уже есть':'Показать на карте',u.owned?'is-owned':''):
          scrollRow('project-'+u.id,projectIcon(u),u.title,
          u.owned?u.effect||u.text||'Действует':(groups[categoryFor(u.id)]?.[0]||'Улучшения')+' · '+projectPrice(u),
          u.owned?'✓ Уже есть':u.reason,u.owned?'is-owned':'');
        return purchasedSection('shop-upgrades',owned.map(line),{open:!reset&&purchasedIsOpen('shop-upgrades')})+
          '<section class="catalog-stock" aria-label="Улучшения в продаже">'+stack(...all.filter(u=>!u.owned).map(line))+'</section>'+
          actions(btn('Паки и улучшения за ₽','shop-rubles',secondary));
      };
      const subtitle=page==='familiars'?'Спутники для магии, варки и исследования':
        page==='upgrades'?'За сапфиры · в кошельке '+s.sapphires:page==='rubles'?'Паки и улучшения · в тесте 0 ₽':'Банк сапфиров · тест без оплаты';
      const content=page==='familiars'?expansion().premiumMarkup():page==='upgrades'?upgrades():
        page==='rubles'?rubleShopMarkup(rubleCatalog(s),{ownedOpen:!reset&&purchasedIsOpen('shop-rubles')}):
        bankMarkup(s,returnData)+trial+actions(btn('Лунный календарь','daily',secondary));
      sheet('premium',onlineNav?'Банк':'Ведьмина лавка',subtitle,nav+content,{data:returnData});
      if(reset)document.querySelector('#eco-modal .sheet-body').scrollTop=0;
      return;
    }
    const all=freePremium(s),line=u=>scrollRow('offer-'+u.id,upgradeIcon[u.id],u.title,u.text,u.owned?'✓ Уже есть':u.price+' сапф.',u.owned?'is-owned':'');
    sheet('premium','Лавка сапфиров',s.sapphires+' сапф. · постоянные улучшения',
      purchasedSection('shop-legacy',all.filter(u=>u.owned).map(line),{open:!reset&&purchasedIsOpen('shop-legacy')})+
      '<section class="catalog-stock" aria-label="Улучшения в продаже">'+stack(...all.filter(u=>!u.owned).map(line))+'</section>'+
      note('Здесь принимают только игровые сапфиры. Покупок за реальные деньги нет.')+
      (expansion()?.premiumMarkup()||'')+actions(btn('Лунный календарь','daily',secondary)));
  }
  function rubleOffer(id,shop=null){
    if(!trial7||!bankReady(read()))return;
    const offers=rubleCatalog(read()), item=offers.find(o=>o.id===id);
    if(!item)return;
    sheet('ruble-offer',safeText(item.title),item.owned?'Куплено':displayRublePrice(item)+' · в тесте 0 ₽',
      rubleDetailMarkup(item,offers,{btn,actions}),{data:{offer:id,shop}});
    const previewRoot=document.querySelector('#eco-modal .sheet-body');
    const snapshot=read();
    for(const [after,focus] of rublePreviews(id)){
      const block=previewRoot?.querySelector('[data-ruble-preview="'+focus+'"]');
      if(!block)continue;
      Promise.resolve(worldReady()).then(()=>!block.isConnected?null:Promise.all(
        Array.from(block.querySelectorAll('canvas')).map(canvas=>
          estatePreview(canvas,snapshot,canvas.dataset.rublePhase==='after'?after:null,focus))
      )).catch(()=>{if(block.isConnected)block.hidden=true;});
    }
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
    const plot=expGarden(s,now())?.plots.find(p=>p.id==='bed');
    const exotic=plot?.item && plot.item!=='herb';
    const subtitle=exotic?product(plot.item)+' · урожай '+plot.yield+' шт.':'Лунная трава · '+ count+' шт. за '+seconds(g.growMs);
    const task = s.crop ? timerMarkup(s.crop,'bed') + (!(s.crop.item&&s.crop.item!=='herb')?actions(btn('Собрать урожай','harvest',{disabled:g.remainingMs>0})):'')
      : actions(btn('Посадить лунную траву','plant'));
    sheet('bed','Грядка',subtitle,
      task+(expansion()?.gardenExtra('bed')||'')+gardenBlessing(s,now(),clock,btn)+sub('Улучшения')+stack(...['growth','yield'].map(id=>upgradeRow(known(id))))+
      actions(btn('Выйти в сад','close',secondary)),{portrait:art('bed'),data:{plantedAt:s.crop?.plantedAt??null}});
  }

  function encounter(id) {
    if (!active() || freeSource(read(),id)?.item===WATER_ITEM) return false;
    if (id==='board') board();
    else if (id==='seal'&&read().free.chapter) {
      const need=sealSpell(read());
      if (need) cast(id,need);
      else sealEntry();
    }
    else if (Object.hasOwn(people,id)) encounterClient(id);
    else if (id==='bed') garden();
    else if (id==='bed-site') upgrade('bed');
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
    else if(s.free.expansion&&key==='estate-garden')catalogue('garden',{reset:true});
    else if(s.free.expansion&&key==='estate-gift'&&panel==='premium'){
      const grant=estateTrialGrant(s);
      if(grant?.available)transact({type:'ECON_TRIAL_GIFT',id:grant.id},()=>premium(data));
    }
    else if(s.free.expansion&&key.startsWith('project-'))openProject(key.slice(8));
    else if(panel==='homestead'&&s.free.expansion&&key==='estate-return'){
      const id=estateCharms(s).find(u=>u.id===data.selected)?.baseId||data.selected;
      if(id==='greenhouse'||id==='land')path(id==='land'?'bed3':id);
      else {closeSheet();focus('hearth');}
    }
    else if(panel==='homestead'&&s.free.expansion&&key.startsWith('home-')){
      catalogue(key.slice(5),{reset:true});
    }else if(panel==='homestead'&&s.free.expansion&&key==='cancel-project'){
      catalogue(data.category,{selected:data.selected,reveal:true});
    }else if(panel==='homestead'&&s.free.expansion&&(key==='late-confirm'||/^(install|renovate|pin|preview|gild|confirm|exp-plot)-/.test(key))){
      const {category,selected}=data;
      const placing=key.startsWith('exp-plot-');
      const [method,id]=placing?['place',selected]:key==='late-confirm'?['confirm',selected]:key.split('-');
      if(!groups[category]?.includes(id))return true;
      const extra=expHouse(s).offers.find(o=>o.id===id)||late().offer(id);
      const gem=extra?.currency==='sapphire'?extra:catalogueSapphires(s).find(o=>o.id===id),u=extra||gem||known(id);
      if(!u)return true;
      if(method==='preview'){
        catalogue(category,{selected:selected===id?'none':id,reveal:true});
        return true;
      }
      if(u.owned||u.building)return true;
      if(method==='pin'){
        const name=extra||gem?'expSaving':'saving',other=extra||gem?'saving':'expSaving';
        settings[name]=settings[name]===id?null:id;
        settings[other]=null;
        settings.investmentVisible=!!settings[name];
        const message=settings[name]?'Цель: '+u.title+' · '+projectPrice(u):'Цель снята.';
        saveSettings();catalogue(category,{selected:id,message,reveal:true});
      }else if(u.available&&!s.free.expansion.scene){
        const target=placing?key.slice(9):null;
        if(method==='gild'&&gem){catalogue(category,{selected:id,confirm:true,reveal:true});return true;}
        if(gem&&(method!=='confirm'||!data.confirm||id!==selected||data.step!==u.step))return true;
        if(placing&&(!data.choosePlot||!u.plots?.some(p=>p.id===target)))return true;
        if(id==='bed'){startPlacement();return true;}
        if(u.plots?.length&&!placing){catalogue(category,{selected:id,choosePlot:true,reveal:true});return true;}
        const type=gem?u.receipt:extra?'ECON_BUY':'FREE_BUY';
        transact(u.commerce?u.action:{type,id,...(placing?{target}:{}),...(type==='STORE_EXPAND'?{step:String(u.step)}:{})},()=>{
          finishGoal(id);
          if(settings.expSaving===id||u.commerce&&u.baseId&&settings.expSaving===u.baseId){settings.expSaving=null;saveSettings();}
          const secondsSaved=['brewing','crop'].reduce((t,k)=>t+Math.max(0,(s[k]?.readyAt||0)-(read()[k]?.readyAt||0)),0);
          const effect=secondsSaved?' · −'+seconds(secondsSaved):'';
          const message=(u.buildMs?'В работе: ':'Готово: ')+u.title+effect+' · −'+projectPrice(u)+(u.credit?' · +'+money(u.credit):'');
          catalogue(category,{selected:id,message,before:u.buildMs?null:s,reveal:true});
        });
      }
    }
    else if(key==='seed-lesson'&&s.free.chapter) seedLesson();
    else if(key==='seed-preview'&&panel==='seed-lesson') seedLesson(true);
    else if(key==='seal-memory'&&s.free.chapter?.rune===2) sealEntry();
    else if(key==='inspect-goal'){
      const exp=expansion()?.shopPinned(),u=suggested(freeUpgrades(s));
      if(exp)openProject(exp.id);
      else if(u)upgrade(u.id);
    }
    else if(key==='bag') bag();
    else if(key==='village') board();
    else if(key==='homestead'||key==='open-workshop') home();
    else if(key==='grimoire') grimoire();
    else if(key==='atlas-return-shop'&&panel==='atlas'&&data?.origin==='premium') premium(data.shop,'upgrades',true);
    else if(key==='premium') premium(panel==='exp-offer'?data?.shop:null,
      panel==='exp-offer'||panel==='exp-familiars'?'familiars':'bank',panel!=='exp-offer');
    else if(key==='shop-store-open'&&trial7&&bankReady(s)) premium(null,'rubles',true);
    else if(panel==='premium'&&trial7&&bankReady(s)&&key.startsWith('ruble-open-'))
      rubleOffer(key.slice(11),data);
    else if(panel==='ruble-offer'&&trial7&&bankReady(s)&&key==='ruble-back') premium(data?.shop,'rubles',true);
    else if(panel==='ruble-offer'&&trial7&&bankReady(s)&&(key==='ruble-buy'||key.startsWith('ruble-pair-'))&&data?.offer){
      const choice=key.startsWith('ruble-pair-')?key.slice(11):undefined;
      const offer=rubleCatalog(s).find(o=>o.id===data.offer);
      if(offer?.available&&!offer.owned)
        transact({type:'ECON_RUBLE',id:data.offer,...(choice?{choice}:{})},()=>rubleOffer(data.offer,data.shop));
    }
    else if(panel==='premium'&&trial7&&s.free.expansion&&/^shop-(bank|familiars|upgrades|rubles)$/.test(key))
      premium(data,key.slice(5),true);
    else if(key.startsWith('item-')) itemSheet(key.slice(5),data?.kind&&panel==='formula-'+data.kind?{kind:data.kind,atPot:data.atPot}:null);
    else if(key==='recipe-back'&&data?.fromRecipe) formula(data.fromRecipe.kind,data.fromRecipe.atPot);
    else if(key.startsWith('walk-')) path(key.slice(5));
    else if(key.startsWith('visit-') && data?.id && !data.target && card(data.id)?.target===key.slice(6)) path(key.slice(6));
    else if(key.startsWith('restock-') || key.startsWith('raw-')) trade(data.item,key.startsWith('restock-'));
    else if(key==='trade-confirm' && panel==='trade') transact({type:data.buy?'FREE_RESTOCK':'FREE_RAW',item:data.item},()=>itemSheet(data.item));
    else if(key==='earlier-errand'&&(panel==='client'||panel?.startsWith('client-job-'))&&data?.target&&story(data.target)) clientErrand(data.target);
    else if(key.startsWith('job-')) job(key,panel==='client'?data.target:null);
    else if(key==='accept' || key==='track') {
      transact({type:key==='accept'?'FREE_ACCEPT':'FREE_TRACK',orderId:data.id},()=>job(data.id,data.target));
    } else if((key==='hand-in'||/^haggle-(insist|discount|decline)$/.test(key)) && data?.target && panel==='client-job-'+data.id) {
      const order=card(data.id), choice=key.startsWith('haggle-')?key.slice(7):undefined;
      if(order && (!!order.haggle===!!choice))transact({type:'FREE_SELL',orderId:data.id,target:data.target,choice},
        ()=>choice==='decline'?board():receipt(order,s));
    } else if(key==='skip-order' && data?.id && !data.target) {
      const o=card(data.id);
      if (o) sheet('skip-order',o.story||o.expandedStory?'Отложить просьбу?':o.accepted?'Отказаться от заказа?':'Сменить объявление?',o.title,
        note(o.story||o.expandedStory?'Можно вернуться к этой истории с доски. Находки и всё, что в сумке, останутся у тебя.':o.daily?'Просьба останется на доске до смены дня. Запасы не пострадают.':'Появится другая просьба. Всё собранное и готовые составы останутся у тебя.')
        +actions(btn('Подтвердить','skip-confirm'),btn('Назад',o.id,secondary)),{data});
    } else if(key==='skip-confirm'&&panel==='skip-order') transact({type:'FREE_SKIP',orderId:data.id},board);
    else if(key==='recipe-book') recipes(false);
    else if(/^pack-(take|shelve)-/.test(key) && (panel==='recipe'||(panel==='formulas'&&data?.atPot))) {
      const [,op,item]=key.split('-');
      transact({type:op==='take'?'PACK_TAKE':'PACK_SHELVE',item},recipeSheet);
    }
    else if(key.startsWith('formula-')) formula(key.slice(8),panel==='formulas'&&data?.atPot===true);
    else if(key.startsWith('cook-') && data?.atPot && panel==='formula-'+data.kind) {
      if(key===('cook-'+data.kind)||key==='cook-moth')
        transact({type:'FREE_BREW',kind:data.kind,...(key==='cook-moth'?{choice:'moth'}:{})},recipeSheet);
    } else if(key.startsWith('grow-')) upgrade(key.slice(5));
    else if(key.startsWith('save-goal-')) {
      const id=key.slice(10);
      settings.saving=settings.saving===id ? null : id;
      if(settings.saving){settings.expSaving=null;settings.investmentVisible=true;}
      saveSettings(); journal();
    } else if(key==='buy-bed' && panel==='improve-bed') startPlacement();
    else if(key.startsWith('buy-') && data?.id===key.slice(4)) {
      transact({type:'FREE_BUY',id:data.id},()=>{
        finishGoal(data.id);
        upgrade(data.id,s);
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
  return {bag,welcome,openProject,catalogue,premium,action,encounter,tick,recipes,garden,active,board,home,grimoire,screenGoal,drawInvestment,builtBed,potLinks,lessonPreview,sourceData};
}
