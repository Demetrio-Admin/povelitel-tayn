// Экран дома: разрез с комнатами, смена, гости на крыльце и стройка.
// Правила и числа живут в home.js, здесь только показ и жесты.
import './home.css';
import { HOME_ROOMS, HOME_MAX, GUEST_TIERS, RARE_ITEMS, SHIFT, homeLock, homeOpen, homeLevel, homeRooms, homeHour, homeShift, homeNext, homeTier, homeHelpers,
  homeGuest, guestsWaiting, bottlePrice, roomCost, roomWorks, slowRoom } from './home.js';
import { expansionFamiliars } from './expansionProgress.js';
import { hasExpansionUpgrade } from './expansionEconomy.js';
import { pantry } from './expansionInventory.js';
import { gearCap, manaMax } from './wilds.js';

const ART = './assets/economy/home/', WILD = './assets/economy/wilds/', SPRITE = './assets/sprites/';
const pic = n => ART + n + '.webp';
const num = n => Math.floor(n).toLocaleString('ru-RU').replace(/\s/g, '\u00a0');
const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c;
const dec = n => String(Math.round(n * 10) / 10).replace('.', ',');
const span = ms => { const m = Math.max(1, Math.ceil(ms / 60000)), h = Math.floor(m / 60); return (h ? h + '\u00a0ч' + (m % 60 ? ' ' : '') : '') + (m % 60 || !h ? m % 60 + '\u00a0мин' : ''); };

// Вещь: картинка, слева %, снизу %, ширина %, с какого уровня комнаты или при ком.
const own = id => ({ s, fam }) => fam[id], hired = id => ({ s }) => hasExpansionUpgrade(s, id) || !!s.free?.expansion?.trade?.owned?.[id];
const ROOM_ART = {
  pot: ['room3', [['hearth', 4, 20, 27, 1], ['cauldron', 36, 8, 26, 1], ['still', 64, 32, 25, 6], ['runeburner', 23, 1, 17, 9], ['salamander', 62, 6, 26, own('salamander')], ['worker-apprentice', 82, 6, 16, hired('apprentice')]]],
  garden: ['room1', [['seedrack', 4, 8, 38, 1], ['glassseedbed', 56, 30, 38, 3], ['log', 64, 4, 32, 5], ['hive', 34, 38, 16, 8], ['hedgehog', 43, 6, 20, own('hedgehog')], ['worker-gardener', 2, 40, 17, hired('gardener')]]],
  shop: ['room2', [['shelfshop', 4, 18, 32, 1], ['stall', 40, 8, 36, 2], ['sortingtray', 26, 2, 20, 6], ['magpie', 62, 52, 22, own('magpie')], ['npc-clerk', 80, 7, 13, hired('clerk')], ['worker-seller', 79, 6, 17, x => hired('seller')(x) && !hired('clerk')(x)]]],
  craft: ['room2', [['mortar', 5, 8, 28, 1], ['society_workbench', 36, 12, 44, 2], ['amulet', 13, 50, 12, 6], ['moth', 50, 50, 20, own('moth')], ['npc-mechanic', 82, 7, 14, hired('mechanic')]]],
};
const ROWS = [['garden', 'craft'], ['shop', 'pot']];
const WORK_NAMES = { hearth: 'очаг', pot: 'широкий котёл', capacity: 'вместительный котёл', alchemy: 'алхимический стол', runeburner: 'рунная жаровня', window: 'тёплое окно', enchantedhearth: 'зачарованный очаг', gemwindow: 'витраж', still: 'перегонный куб', gemstill: 'серебряный куб', apprentice: 'ученик Матвей', alchemist: 'алхимик Тихон',
  bed: 'грядка', bed2: 'вторая грядка', growth: 'компост', yield: 'плодородная почва', roof: 'крыша с водостоком', seeds: 'семена', land: 'новый участок', greenhouse: 'теплица', irrigation: 'полив', seedrack: 'кассета для рассады', gemroof: 'звёздная крыша', gemglass: 'лунное стекло', glassseedbed: 'стеклянная гряда', log: 'грибное бревно', gemlog: 'зачарованное бревно', pollinators: 'улей', gardener: 'садовница Фрося',
  showcase: 'витрина', facade: 'фасад', stocktable: 'хозяйственный стол', shelf: 'вторая полка', showcaseplus: 'зачарованная витрина', portfolio: 'купеческий портфель', desk: 'стол контрактов', seller: 'продавец Павел', clerk: 'приказчица Инесса', stall: 'место на ярмарке',
  mortar: 'ступка', dryer: 'сушильный стол', workshop: 'мастерская помола', lens: 'линза', artifact: 'усиленная линза', sieve: 'серебряное сито', goldsieve: 'золотое сито', bowl: 'чаша концентрации', mechanic: 'мастер Прохор' };
const ROOM_SHELF = { pot: 'brew', garden: 'garden', shop: 'house', craft: 'magic' };

// ---- Кто стучится ----
const FOLK = {
  veda: ['Веда', 'травница', './assets/economy/world/npc-veda.webp'], goran: ['Горан', 'лесничий', './assets/economy/world/npc-goran.webp'], baker: ['Тихон', 'пекарь'], gardener: ['Агафья', 'садовница'],
  ferryman: ['Савва', 'паромщик'], miller: ['Гордей', 'мельник'], daughter: ['Лада', 'дочь паромщика'], scribe: ['Ровена', 'переписчица'],
  prokhor: ['Прохор', 'мастер', pic('npc-mechanic')], miron: ['Мирон', 'плотник', WILD + 'n_miron.webp'], yashka: ['Яшка', 'подмастерье', WILD + 'n_boy.webp'],
  frol: ['Фрол', 'купец', WILD + 'n_merchant.webp'], inn: ['Настасья', 'трактирщица', './assets/economy/late/npc-innkeeper.webp'],
};
const ASK = [{
  fire: [['baker', 'Печь за ночь замёрзла, а хлеб к вечеру обещан!'], ['gardener', 'Колодец прихватило льдом. Лейка внизу, а я наверху.'], ['ferryman', 'Лодка вмёрзла в причал. Гуси уже смеются.']],
  telekinesis: [['miller', 'Камень лёг прямо под колесо. Мука сама себя не смелет.'], ['goran', 'Валун поперёк тропы. Олени смотрят на меня с укором.'], ['daughter', 'Мячик закатился под камень. Камень большой, а я нет.']],
  life: [['veda', 'Лунный цветок поник до рассвета. Напомни ему, где солнце.'], ['gardener', 'Три дня не поливала, и он обиделся. Помиришь нас?'], ['daughter', 'Подарила маме цветок, а он уснул. Разбудишь?']],
  astral: [['scribe', 'Над письмом висит морок. Разбираю только запятые.'], ['goran', 'Туман пришёл за мной из леса. Кажется, хочет остаться.'], ['baker', 'Тесто шепчет. Я на такое не подписывался.']],
  potion: [['veda', 'Ученики опять бегали по шиповнику. Выручишь?'], ['goran', 'В дозор без твоих склянок не хожу.'], ['ferryman', 'Перевозил козу. Коза цела, я не очень.'], ['baker', 'Ночная смена длинная. Помоги дожить до булок.']],
}, {
  fire: [['miron', 'Инструмент примёрз к верстаку. Вместе с рукавицей.'], ['prokhor', 'Пружина застыла, часы на площади стоят. Весь городок опаздывает.']],
  telekinesis: [['yashka', 'Мастер велел подвинуть камень. Он меня вообще видел?'], ['prokhor', 'Жёрнов сел криво. Приподними, я подложу клин.']],
  life: [['miron', 'Вырезал цветок из дерева, а он завял. Выходит, хорошо вырезал.'], ['scribe', 'Закладка из цветка осыпается на самом важном месте.']],
  astral: [['yashka', 'В мастерской кто-то стучит по ночам. Мастер спит, я проверял.'], ['prokhor', 'Чертёж плывёт перед глазами. Сдуй с него этот туман.']],
  potion: [['miron', 'Заноза, ещё заноза и одна балка.'], ['prokhor', 'Мастерская чихает на три голоса.'], ['yashka', 'Это для мастера. Ну и мне глоточек.']],
}, {
  fire: [['frol', 'Товар в повозке смёрзся в один кусок. Не глыбой же продавать!'], ['inn', 'Топим третий день, а стены в инее. Постояльцы спят в шубах.']],
  telekinesis: [['frol', 'Дорогу завалило, караван стоит. Лошади довольны, я нет.'], ['inn', 'Погреб придавило камнем. А там ужин на сорок человек.']],
  life: [['frol', 'Вёз редкий цветок невесте. Невеста ждёт, цветок не дождался.'], ['inn', 'На окне всё вянет. Говорят, от моих песен.']],
  astral: [['frol', 'Считаю выручку, а монеты двоятся. Приятно, но не верю.'], ['inn', 'В седьмой комнате гудит морок. А комнат у меня шесть.']],
  potion: [['frol', 'Караван уходит на рассвете, а аптечка пуста.'], ['inn', 'Постояльцы простыли. Лечу всех разом.']],
}];
const CAST = {
  fire: ['Огонь', 'Прижми лёд и держи, пока не растает', 'icon_fire'], telekinesis: ['Телекинез', 'Возьми камень и сдвинь в сторону', 'icon_telekinesis'],
  life: ['Жизнь', 'Поднеси солнечный огонёк к цветку', 'icon_heart'], astral: ['Астрал', 'Сотри морок пальцем', 'icon_astral_lens'],
};

export function createHomeUI({ read, now, dispatch, sheet, close, btn, actions, img, note, itemIcon, name, toast, play, person, panel, openWilds }) {
  const s = read, ask = g => { const list = (ASK[g.tier] || ASK.at(-1))[g.kind === 'potion' ? 'potion' : g.school], [who, text] = list[g.look % list.length]; return { who, text, face: FOLK[who][2] || person(who) }; };
  const coin = SPRITE + 'icon_coin.webp', treat = pic('treat');
  const chip = (src, text, cls = '') => `<span class="${cls}">${img(src)}${text}</span>`;
  const bar = part => `<div class="home-bar"><i style="width:${Math.round(100 * Math.max(0, Math.min(1, part)))}%"></i></div>`;
  const famOwned = () => expansionFamiliars(s()).owned;
  let shown = null, done = false;

  // ---- Разрез ----
  function furniture(id, level) {
    const ctx = { s: s(), fam: famOwned() };
    return ROOM_ART[id][1].filter(x => typeof x[4] === 'function' ? x[4](ctx) : x[4] <= level).map(([n, l, b, w]) => `<img src="${n === 'amulet' ? SPRITE + 'icon_amulet_lunar.webp' : pic(n)}" alt="" style="left:${l}%;bottom:${b}%;width:${w}%">`).join('');
  }
  // Комната держит весь доход, только если она ниже двух других.
  const lags = (id, rooms) => ['pot', 'garden', 'shop'].includes(id) && ['pot', 'garden', 'shop'].some(x => rooms[x] > rooms[id]) && slowRoom(s(), now()) === id;
  const affordable = (id, level, H) => level < H && s().coins >= roomCost(level);
  function tile(id, rooms, H) {
    const { title, opens } = HOME_ROOMS[id], level = rooms[id];
    if (!level) return `<div class="home-tile is-shut"><b>${img(pic('lock'))}${title}<small>Дом ${opens}</small></b></div>`;
    const up = affordable(id, level, H);
    return `<button type="button" class="home-tile" data-action="home:room:${id}" style="background-image:url(${pic(ROOM_ART[id][0])})" aria-label="${title}, уровень ${level}${up ? ', можно улучшить' : ''}">
      ${furniture(id, level)}<b>${title} · ${level}</b>${up ? '<i class="home-up" aria-hidden="true"></i>' : ''}${lags(id, rooms) ? '<em>Отстаёт</em>' : ''}</button>`;
  }
  function house(H, rooms) {
    const floors = H >= 2 ? ROWS : ROWS.slice(1);
    return `<div class="home-yard"><div class="home-house"><img class="home-roof" src="${pic(H >= 11 ? 'roof' : 'roof0')}" alt="">${floors.map(row => `<div class="home-floor">${row.map(id => tile(id, rooms, H)).join('')}</div>`).join('')}</div><div class="home-earth"></div></div>`;
  }

  // ---- Главный экран ----
  const shiftText = t => t.full ? 'Смена окончена' : `Дом работает ещё ${span(t.endsAt - now())}`;
  function shiftCard() {
    const t = homeShift(s(), now());
    return `<section class="home-card home-shift"><div><div class="home-loot">${chip(coin, `<b data-home-coins>${num(t.coins)}</b>`)}${chip(treat, `<b data-home-treats>${t.treats}</b>`)}</div>
      ${bar((SHIFT - Math.max(0, t.endsAt - now())) / SHIFT)}<small data-home-shift>${shiftText(t)}</small></div>${btn('Забрать', 'home:take', { disabled: t.coins < 5 })}</section>`;
  }
  function guestCard(H) {
    const w = guestsWaiting(s(), now()), g = homeGuest(s(), now()), who = ask(g);
    if (!w.n) return `<section class="home-card home-line is-quiet">${img(who.face)}<div><h3>На крыльце тихо</h3><small data-home-next>Следующий гость через ${span(w.nextAt - now())}</small></div></section>`;
    return `<section class="home-card home-line">${img(who.face)}<div><h3>${w.n === 1 ? 'Гость у двери' : `${w.n} ${plural(w.n, 'гость', 'гостя', 'гостей')}`}</h3><small>${GUEST_TIERS[homeTier(H)]}, по ${num(g.coins)}</small></div>${btn('Принять', 'home:guest')}</section>`;
  }
  const needText = n => n.id === 'room' ? `${HOME_ROOMS[n.room].title} ${n.level}` : n.id === 'glade' ? `Поляна ${n.glade} в чаще` : `${num(n.coins)} ${plural(n.coins, 'монета', 'монеты', 'монет')}`;
  function nextCard(H) {
    const n = homeNext(s(), now());
    if (n.max) return `<section class="home-card"><h3>Дом ${H}</h3><p>Выше дом пока не растёт. Комнаты, вещи и фамильяры ещё можно подтянуть.</p></section>`;
    if (n.building) return `<section class="home-card"><h3>Дом ${H} → ${n.to}</h3><p data-home-build>Стройка закончится через ${span(n.readyAt - now())}. Дом работает как обычно.</p></section>`;
    const glade = n.needs.find(x => x.id === 'glade' && !x.done);
    const gain = [n.opens && `Новая комната: ${HOME_ROOMS[n.opens].title}`, homeTier(n.to) > homeTier(H) && `Придут ${GUEST_TIERS[homeTier(n.to)].toLowerCase()}, флакон по ${bottlePrice(n.to)}`, n.to % 3 === 0 && 'Ещё одна чара в запас'].filter(Boolean);
    const low = n.needs.filter(x => x.id === 'room'), rest = n.needs.filter(x => x.id !== 'room');
    const rooms = low.length > 1 ? [{ text: `Ещё ${low.length} ${plural(low.length, 'комната', 'комнаты', 'комнат')} до ${H}` }] : low.length ? low : [{ done: true, text: 'Все комнаты ' + H }];
    return `<section class="home-card"><h3>Дом ${H} → ${n.to}</h3><div class="home-needs">${[...rooms, ...rest].map(x => `<span class="${x.done ? 'ok' : ''}">${x.text || needText(x)}</span>`).join('')}</div>
      <p>${gain.length ? gain.join('. ') : 'Комнаты и вещи можно будет растить дальше'}.${n.ms ? ` Стройка ${span(n.ms)}.` : ''}</p>${actions(glade ? btn('В чащу', 'home:wilds') : '', btn('Строить', 'home:build', { disabled: !n.can, secondary: !!glade }))}</section>`;
  }
  function show(fresh = '') {
    const lock = homeLock(s());
    if (lock) { toast(lock); return; }
    if (!homeOpen(s())) { if (!dispatch({ type: 'HOME_OPEN' }, { silent: true, keep: true })) return; fresh = 'open'; play('upgrade'); }
    const t = now(), H = homeLevel(s(), t), rooms = homeRooms(s(), t), hour = homeHour(s(), t);
    shown = { H, guests: guestsWaiting(s(), t).n, full: homeShift(s(), t).full, building: !!homeNext(s(), t).building };
    const credited = fresh === 'open' && H > 1, away = fresh === 'away' ? homeShift(s(), t).worked : 0;
    sheet('home', away ? 'Дом ждал тебя' : `Дом ${H}`, `${away ? `Дом ${H} · ` : ''}${num(hour)} ${plural(hour, 'монета', 'монеты', 'монет')} в час`, `${house(H, rooms)}
      ${fresh === 'open' ? note(credited ? 'Дом ожил! Всё, что ты купил' + (s().hero === 'warlock' ? '' : 'а') + ' раньше, уже стоит в комнатах.' : 'Дом ожил! Теперь он варит и продаёт зелья, даже когда игра закрыта.') : ''}
      ${shiftCard()}${guestCard(H)}${nextCard(H)}
      ${actions(btn('Усадьба', 'homestead', { secondary: true }), btn('Сила', 'wild:tab:power', { secondary: true }))}`);
  }

  // ---- Комната ----
  function room(id) {
    const t = now(), H = homeLevel(s(), t), rooms = homeRooms(s(), t), level = rooms[id];
    if (!level) return;
    const { title } = HOME_ROOMS[id], rate = n => 3 + .6 * (n - 1), max = level >= H, cost = roomCost(level), poor = s().coins < cost;
    const pair = (a, b) => max || a === b ? `${a}` : `${a} → ${b}`, line = (text, value) => `<div class="stat-row"><span>${text}</span><b>${value}</b></div>`;
    const next = { ...s(), home: { ...s().home, rooms: { ...rooms, [id]: level + 1 } } };
    const rows = id === 'craft' ? line('Вещи можно растить до', pair(gearCap(s()), gearCap(next)))
      : line({ pot: 'Сварит флаконов в час', garden: 'Трав хватит на', shop: 'Купят флаконов в час' }[id], pair(dec(rate(level)), dec(rate(level + 1)))) + line('Дом зарабатывает в час', pair(num(homeHour(s(), t)), num(homeHour(next, t))));
    const works = roomWorks(s(), id).map(x => WORK_NAMES[x]).filter(Boolean), herbs = id === 'pot' ? RARE_ITEMS.filter(x => pantry(s())[x]) : [];
    const others = ['pot', 'garden', 'shop'].filter(x => x !== id && rooms[x] && rooms[x] <= level).map(x => HOME_ROOMS[x].title);
    const why = id === 'craft' ? 'Здесь растут посох, шляпа, плащ, амулет и обереги.' : lags(id, rooms) ? 'Весь дом ждёт эту комнату: остальные успевают больше.'
      : !max && others.length ? `Доход вырастет, когда ${others.length > 1 ? 'подтянутся' : 'подтянется'} и ${others.join(' и ')}.` : { pot: 'Котёл варит сам, пока тебя нет.', garden: 'Без трав котёл простаивает.', shop: 'Лавка продаёт всё, что сварил котёл.' }[id];
    sheet('home-room', `${title} · ${level}`, max && H < HOME_MAX ? `Выше дома не растёт: сначала Дом ${H + 1}` : max ? 'Высший уровень' : `Дом ${H}`,
      `<div class="home-view" style="background-image:url(${pic(ROOM_ART[id][0])})">${furniture(id, level)}</div><p>${why}</p>
      <div class="stat-list">${rows}${line('Сила', pair('+' + 3 * level, '+' + 3 * (level + 1)))}</div>
      ${id === 'pot' ? s().home.rare ? note('Варится дорогое зелье: эта смена принесёт на 30% больше.') : herbs.length ? `<h3>Редкая трава в котёл: +30% к смене</h3><div class="home-herbs">${herbs.map(x => `<button type="button" data-action="home:rare:${x}">${img(itemIcon(x))}<span>${name(x)}<small>Есть ${pantry(s())[x]}</small></span></button>`).join('')}</div>` : '<p class="small">Редкая трава из чащи сделает смену на 30% дороже.</p>' : ''}
      ${works.length ? `<p class="small">Уже стоит: ${works.join(', ')}.</p>` : ''}
      ${actions(max ? '' : btn(poor ? `Нужно ещё ${num(cost - s().coins)} ${plural(cost - s().coins, 'монета', 'монеты', 'монет')}` : `Улучшить · ${num(cost)}`, `home:up:${id}:${level + 1}`, { disabled: poor }), id === 'craft' ? btn('Вещи и обереги', 'wild:tab:power', { secondary: !max }) : btn('Вещи для этой комнаты', 'home:shelf:' + ROOM_SHELF[id], { secondary: true }), btn('К дому', 'home', { secondary: true }))}`, { data: { id } });
  }

  // ---- Гость ----
  function guest() {
    const w = guestsWaiting(s(), now());
    if (!w.n) { show(); return; }
    const g = homeGuest(s(), now()), q = ask(g), [who, role] = FOLK[q.who], pay = `<div class="home-loot">${chip(coin, '<b>+' + num(g.coins) + '</b>')}${chip(SPRITE + 'icon_seal.webp', '<b>+' + g.xp + '</b> опыта')}</div>`;
    done = false;
    const potion = g.kind === 'potion', have = potion ? pantry(s())[g.item] || 0 : 0;
    const thing = { fire: `<button type="button" class="home-ice" aria-label="Растопить лёд">${img(WILD + 'o_ice.webp')}</button>`, telekinesis: `<button type="button" class="home-rock" aria-label="Сдвинуть камень">${img(WILD + 'o_rock.webp')}</button>`,
      life: `<span class="home-flower">${img('./assets/economy/expansion/moonflower-wilt.webp')}${img('./assets/economy/expansion/moonflower-bloom.webp')}</span><button type="button" class="home-sun" aria-label="Поднести огонёк к цветку"></button>`,
      astral: `<span class="home-hidden">${img(WILD + 'crystal.webp')}</span><button type="button" class="home-fog" aria-label="Развеять морок"></button>` }[g.school];
    sheet('home-guest', `${who}, ${role}`, w.n > 1 ? `На крыльце ещё ${w.n - 1}` : 'На крыльце',
      `<div class="home-scene" data-school="${g.school || ''}" style="background-image:url(${pic('porch')})">${img(q.face)}${potion ? `<span class="home-want">${img(itemIcon(g.item))}<b>×${g.qty}</b></span>` : thing}<i class="home-spark" hidden></i></div>
      <p class="home-says">«${q.text}»</p>
      ${potion ? `<p>${name(g.item)} × ${g.qty}. ${have >= g.qty ? `Есть ${have}.` : `Есть ${have}, не хватает ${g.qty - have}.`}</p>` : `<p class="home-do">${img(SPRITE + CAST[g.school][2] + '.webp')}<span>${CAST[g.school][1]}</span></p>`}${pay}
      ${actions(potion ? btn('Отдать', 'home:give', { disabled: have < g.qty }) : '', btn(potion ? 'Пусть зайдёт позже' : 'Не сейчас', potion ? 'home:skip' : 'home', { secondary: true }))}`);
    if (!potion) gesture(document.querySelector('#eco-modal .home-scene'), g.school, () => finish(g));
  }
  function finish(g) {
    if (done) return;
    done = true;
    if (!dispatch({ type: 'HOME_GUEST', step: String(g.n), choice: g.kind === 'potion' ? 'give' : 'cast' }, { silent: true, keep: true })) { show(); return; }
    play('coins');
    const scene = document.querySelector('#eco-modal .home-scene');
    if (scene) { scene.classList.add('is-done'); scene.querySelector('.home-sun')?.remove(); const f = document.createElement('b'); f.className = 'home-gain'; f.textContent = '+' + num(g.coins); scene.append(f); }
    setTimeout(() => { if (panel() === 'home-guest') guest(); }, 850);
  }
  /** Один короткий жест на школу. С клавиатуры то же делает Enter. */
  function gesture(scene, school, win) {
    const tool = scene?.querySelector('button');
    if (!tool) return;
    let on = false, x0 = 0, y0 = 0, p = 0, frame = 0, last = 0, over = false;
    const set = v => { p = Math.min(1, v); scene.style.setProperty('--p', p); if (p >= 1 && !over) { over = true; cancelAnimationFrame(frame); play(school === 'life' ? 'water' : 'cast'); setTimeout(win, 260); } };
    const burn = t => { if (!on || over) return; set(p + (last ? Math.min(60, t - last) : 0) / 900); last = t; frame = requestAnimationFrame(burn); };
    const area = school === 'astral' ? scene : tool;
    area.addEventListener('pointerdown', e => {
      if (over) return;
      on = true; x0 = e.clientX; y0 = e.clientY; area.setPointerCapture?.(e.pointerId); scene.classList.add('is-casting'); e.preventDefault();
      if (school === 'fire') { last = 0; frame = requestAnimationFrame(burn); }
    });
    area.addEventListener('pointermove', e => {
      if (!on || over) return;
      const dx = e.clientX - x0, dy = e.clientY - y0, w = scene.clientWidth;
      if (school === 'telekinesis') { tool.style.transform = `translate(${dx}px,${Math.min(0, dy)}px)`; set(Math.abs(dx) / (w * .24)); }
      else if (school === 'life') { tool.style.transform = `translate(${dx}px,${dy}px)`; const a = tool.getBoundingClientRect(), b = scene.querySelector('.home-flower').getBoundingClientRect(), far = Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2); set(far < b.width * .55 ? 1 : 0); }
      else if (school === 'astral') { set(p + Math.hypot(dx, dy) / (w * 1.5)); x0 = e.clientX; y0 = e.clientY; }
    });
    const stop = () => { if (!on) return; on = false; scene.classList.remove('is-casting'); if (over) return; if (school === 'fire') { cancelAnimationFrame(frame); set(p * .6); } else if (school !== 'astral') { tool.style.transform = ''; set(0); } };
    area.addEventListener('pointerup', stop); area.addEventListener('pointercancel', stop);
    tool.addEventListener('click', e => { if (!e.detail) set(1); });
  }

  // ---- Кнопки и часы ----
  function action(key) {
    if (key === 'home') { play('tap'); show(); return true; }
    if (!key.startsWith('home:')) return false;
    const [, verb, a, b] = key.split(':');
    const run = (event, cue, then) => { if (dispatch(event, { keep: true })) { play(cue); then(); } };
    ({
      room: () => { play('tap'); room(a); }, up: () => run({ type: 'HOME_ROOM', id: a, step: b }, 'upgrade', () => room(a)), rare: () => run({ type: 'HOME_RARE', item: a }, 'potion', () => room('pot')),
      take: () => run({ type: 'HOME_TAKE' }, 'coins', show), build: () => run({ type: 'HOME_BUILD', step: String(homeNext(s(), now()).to) }, 'upgrade', show),
      guest: () => { play('tap'); guest(); }, give: () => finish(homeGuest(s(), now())), skip: () => run({ type: 'HOME_GUEST', step: String(s().home.guests), choice: 'skip' }, 'tap', guest),
      wilds: () => { play('tap'); openWilds(); }, shelf: () => { play('tap'); shelf(a); },
    })[verb]?.();
    return true;
  }
  let shelf = () => {};
  function tick(root) {
    if (panel() !== 'home' || !homeOpen(s())) return;
    const t = now(), shift = homeShift(s(), t), w = guestsWaiting(s(), t), next = homeNext(s(), t), set = (key, text) => { const el = root.querySelector('[data-home-' + key + ']'); if (el && el.textContent !== text) el.textContent = text; };
    if (shown && (shown.H !== homeLevel(s(), t) || shown.guests !== w.n || shown.full !== shift.full || shown.building !== !!next.building)) { show(); return; }
    set('coins', num(shift.coins)); set('treats', String(shift.treats)); set('shift', shiftText(shift));
    if (w.nextAt) set('next', `Следующий гость через ${span(w.nextAt - t)}`);
    if (next.building) set('build', `Стройка закончится через ${span(next.readyAt - t)}. Дом работает как обычно.`);
  }
  return { show, action, tick, onShelf: f => { shelf = f; },
    // Кнопка в мире: сколько накопилось и есть ли что улучшить.
    badge: () => {
      if (homeLock(s())) return null;
      if (!homeOpen(s())) return { title: 'Дом', sub: 'Загляни!', dot: true };
      const t = now(), H = homeLevel(s(), t), shift = homeShift(s(), t), next = homeNext(s(), t), rooms = homeRooms(s(), t);
      return { title: 'Дом ' + H, sub: shift.coins >= 5 ? '+' + num(shift.coins) : '', dot: shift.full || next.can || Object.entries(rooms).some(([id, n]) => affordable(id, n, H)) };
    },
    // Вернулся после перерыва: дом сразу показывает, что заработал.
    greet: () => { if (homeOpen(s()) && homeShift(s(), now()).worked >= 60 * 60000 && !s().wilds?.run && !s().free.expansion.scene) show('away'); } };
}
