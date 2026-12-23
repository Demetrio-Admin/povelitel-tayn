// Экраны дальней чащи: сборы, поляна, преграды, привал, возвращение.
// Все правила живут в wilds.js. Здесь только показываем их и собираем строку
// действий поляны, которая одним событием уходит в общий журнал игры.
import './wilds.css';
import { CAMP, KINDS, SCHOOLS, WILD_FAMS, GEAR, RANKS, STAR_COST, RICH_RUNS, potionGain, NPC_DEALS, biomeAt, isCamp, strengthAt, errandNow, wildsOf, wildsLock,
  wildFam, ownedWildFams, powerParts, heroPower, schoolBonus, famBonus, manaMax, wildTheme, wildGlade, wildOdds, schoolHelper, playGlade, dealState,
  exitReward, lootEmpty, lootCount, half, gearCost, gearCap, gearPower, charmCost, rankLock, feedCost, famCap, famPower, castsOf, mastery, nextMastery, richLeft, rulesAt, RULES, TIDE } from './wilds.js';
import { pantry } from './expansionInventory.js';
import { homeLevel } from './home.js';

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
const TREAT = './assets/economy/home/treat.webp';
const plural = (n, a, b, c) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 > 1 && n % 10 < 5 && (n % 100 < 10 || n % 100 > 20) ? b : c;
const mana = n => n + ' ' + plural(n, 'чара', 'чары', 'чар');
const coins = n => n + ' ' + plural(n, 'монета', 'монеты', 'монет');
const gems = n => n + ' ' + plural(n, 'сапфир', 'сапфира', 'сапфиров');
const POT = { tonic: '+', essence: '*' };
const CAST = { fire: 'Поджечь', telekinesis: 'Сдвинуть', life: 'Вырастить мост', astral: 'Развеять' };
const GESTURE = { fire: 'Прижми палец и держи, пока огонь не разгорится', telekinesis: 'Возьми валун и оттащи в сторону',
  life: 'Проведи корень с берега на берег', astral: 'Сотри морок пальцем' };
const MANY = { fire: 'терновника, льда', telekinesis: 'завалов', life: 'ручьёв', astral: 'морока' };
const CHARM_ART = ['icon_amulet_forest', 'icon_amulet_lunar', 'icon_amulet_frost', 'icon_amulet_focus', 'icon_amulet_forest', 'icon_amulet_lunar'];
const SCHOOL_ART = { fire: 'icon_fire', telekinesis: 'icon_telekinesis', life: 'icon_heart', astral: 'icon_astral_lens' };
const FINDS = {
  wilt: ['Увядший куст', 'Он почти засох. Если оживить, даст много.'],
  lamp: ['Погасший фонарь', 'У подножия что-то поблёскивает, но без света не разглядеть.'],
  high: ['Придавленный сундук', 'Сверху лежит валун. Руками не сдвинуть.'],
  hidden: ['Клубок морока', 'Внутри будто что-то спрятано.'],
};
const FOLK = {
  boot: ['n_boy', 'Рыжий парень', 'Корень схватил меня за сапог и держит! Я ему и пел, и угрожал.', '«Держи, нашёл в сапоге!»'],
  hungry: ['n_miron', 'Мирон', 'Третий час хожу кругами. Поделись грибами? Тоник отдам, мне он только руки греет.', 'Мирон отдал тоник'],
  glasses: ['n_man', 'Дед Савелий', 'Очки потерял. Они где-то здесь, но чтобы их найти, мне нужны очки.', 'Очки были у него на лбу'],
  trader: ['n_merchant', 'Бродячий торговец', 'Смолу беру дорого! Не спрашивай зачем, я и сам не знаю.', 'Торговец доволен'],
  iva: ['n_iva', 'Травница Ива', 'Вижу, путь далёкий. Возьми одно: силу земли или дар для своего спутника.', 'Ива улыбнулась'],
};
const SPRITE = './assets/sprites/', WILD_ART = './assets/economy/wilds/';
const face = n => WILD_ART + n + '.webp';

export function createWildsUI({ app, read, dispatch, sheet, close, btn, actions, img, note, itemIcon, name, toast, play, petImage, person, draftKey, changed }) {
  const layer = document.createElement('section');
  layer.id = 'eco-wilds';
  layer.hidden = true;
  layer.setAttribute('aria-label', 'Дальняя чаща');
  layer.innerHTML = `<canvas aria-label="Поляна: коснись места, чтобы идти"></canvas>
    <header class="wild-hud"><div><b data-where></b><span class="wild-mana" data-mana></span></div>
      <div class="wild-tools"><button type="button" data-action="wild:bag" aria-label="Находки"><img src="./assets/ui/craft-bag.webp" alt="" loading="lazy"><i data-count>0</i></button>
      <button type="button" data-action="wild:turn">Домой</button></div></header>
    <p class="wild-hint" role="status" hidden></p>
    <div class="wild-load"><b>Дальняя чаща</b><span data-load>Открываем тропу…</span><i><i data-bar></i></i></div>`;
  app.insertBefore(layer, document.getElementById('eco-toast'));
  const part = key => layer.querySelector('[data-' + key + ']');
  const hintBox = layer.querySelector('.wild-hint'), hud = layer.querySelector('.wild-hud'), loading = layer.querySelector('.wild-load');

  let world = null, opening = null, open = false, glade = null, acts = '', v = null, busy = false, potion = null, subject = null;
  let team = null, from = 0, tab = 'prep', hintTimer = 0;
  const s = read;
  const run = () => wildsOf(s()).run;
  const famArt = id => id === 'robin' ? './assets/economy/world/robin.webp' : petImage(id);
  const chip = (src, text, cls = '') => `<span class="${cls}">${img(src)}${text}</span>`;
  const chips = (...list) => `<div class="wild-items">${list.flat().filter(Boolean).join('')}</div>`;
  const bar = (part, cls = '') => `<div class="wild-bar ${cls}"><i style="width:${Math.round(Math.max(0, Math.min(1, part)) * 100)}%"></i></div>`;
  const lootChips = l => [l.coins ? chip(SPRITE + 'icon_coin.webp', l.coins) : '', l.treats ? chip(TREAT, 'лакомства ×' + l.treats) : '', ...Object.entries(l.shards).map(([id, n]) => chip(famArt(id), 'осколки ×' + n)),
    ...Object.entries(l.items).map(([id, n]) => chip(itemIcon(id), name(id) + ' ×' + n))];
  // Дома в дело идёт всё: сумка, сундук и вещи на хранении.
  const have = item => pantry(s())[item] || 0;
  const priceChip = (item, qty) => chip(itemIcon(item), have(item) + ' из ' + qty, have(item) < qty ? 'low' : '');

  // ---- Черновик поляны: перезагрузка не должна отнимать найденное ----
  const saveDraft = () => { try { localStorage.setItem(draftKey, JSON.stringify({ run: wildsOf(s()).runs, n: run().n, pick: run().pick, acts })); } catch { /* без хранилища играем дальше */ } };
  function loadDraft() {
    try {
      const d = JSON.parse(localStorage.getItem(draftKey));
      if (d?.run === wildsOf(s()).runs && d.n === run().n && d.pick === run().pick && playGlade(s(), d.acts, glade)) return d.acts;
    } catch { /* повреждённый черновик: поляна начнётся заново */ }
    return '';
  }
  function act(text) {
    const next = playGlade(s(), acts + text, glade);
    if (!next) return false;
    const before = v.casts;
    acts += text; v = next; saveDraft(); drawHud();
    for (const id of Object.keys(SCHOOLS)) if (mastery(castsOf(s(), id, v.casts[id])) > mastery(castsOf(s(), id, before[id]))) {
      play('upgrade');
      setTimeout(() => toast(`${SCHOOLS[id].title}: мастерство ${ROMAN[mastery(castsOf(s(), id, v.casts[id]))]}. Такие преграды теперь легче`), 500);
    }
    return true;
  }

  // ================= Сборы =================
  const canGear = () => Object.keys(GEAR).some(id => { const l = wildsOf(s()).gear[id], c = gearCost(id, l); return l < gearCap(s()) && s().coins >= c.coins && have(c.item) >= c.qty; });
  const canStar = id => { const f = wildFam(s(), id), c = STAR_COST[f.stars]; return !!c && f.shards >= c; };
  const canFeed = id => { const { level } = wildFam(s(), id); return level < famCap(s()) && (s().treats || 0) >= feedCost(level); };
  const canCharm = id => { const f = wildFam(s(), id); return f.rank < RANKS.length - 1 && !rankLock(s(), f.rank) && f.charms.some((x, i) => { const c = charmCost(f.rank, i); return !x && have(c.item) >= c.qty; }); };
  const canFam = () => ownedWildFams(s()).some(id => canStar(id) || canFeed(id) || canCharm(id));
  const tabs = () => `<nav class="wild-tabs" aria-label="Дальняя чаща">${[['prep', 'Сборы'], ['power', 'Сила', canGear()], ['fams', 'Фамильяры', canFam()]]
    .map(([id, title, dot]) => `<button type="button" data-action="wild:tab:${id}" class="${dot ? 'dot' : ''}" ${tab === id ? 'aria-current="page"' : ''}>${title}</button>`).join('')}</nav>`;
  function show(id = tab) {
    const lock = wildsLock(s());
    if (lock) { toast(lock); return; }
    if (run()) { enter(); return; }
    tab = id;
    const own = ownedWildFams(s());
    team = (team || own).filter(x => own.includes(x)).slice(0, 3);
    if (!team.length) team = own.slice(0, 3);
    if (from > wildsOf(s()).camp) from = 0;
    const best = wildsOf(s()).best;
    sheet('wilds', 'Дальняя чаща', `Сила ${heroPower(s())}${best ? ' · рекорд: поляна ' + best : ''}`, tabs() + { prep: prepTab, power: powerTab, fams: famTab }[tab]());
  }
  function errandCard() {
    const e = errandNow(s());
    if (!e) return note('Дела соседей закончены, а чаща нет. Побей свой рекорд: каждая новая поляна даёт опыт.');
    return `<article class="wild-errand">${img(person(e.target))}<div><h3>${e.client}, ${e.role}</h3><p>«${e.ask}»</p>
      <b>${e.item}: дальше поляны ${e.at - 1}</b>${chips(chip(SPRITE + 'icon_coin.webp', e.coins), chip(SPRITE + 'icon_sapphire.webp', e.sapphires))}</div></article>`;
  }
  function prepTab() {
    const w = wildsOf(s()), own = ownedWildFams(s()), theme = wildTheme(s()), rich = richLeft(s(), Date.now()), max = manaMax(s(), team);
    const pots = Object.keys(POT).filter(id => s().inventory[id]).map(id => chip(itemIcon(id), `${name(id)}: ${s().inventory[id]}`));
    const paid = !rich.left && rich.price !== null;
    return `${errandCard()}
      <h3>Кто пойдёт с тобой</h3><p>Сегодня в чаще больше всего <b>${theme.map(id => MANY[id]).join(', ').replace(/, ([^,]+)$/, ' и $1')}</b>.</p>
      <div class="wild-pick" data-n="${own.length}">${own.map(id => `<button type="button" data-action="wild:pick:${id}" aria-pressed="${team.includes(id)}">${img(famArt(id))}<b>${WILD_FAMS[id].title}</b>
        <em>${wildFam(s(), id).stars}★ ур.&nbsp;${wildFam(s(), id).level}</em><span>${famLine(id)}</span></button>`).join('')}
        ${own.length < 3 ? `<div class="wild-free">${own.length === 1 ? 'Ещё двое могут пойти с тобой: Капель живёт у Спящего родника, Вереск в Старом лесу.' : 'Есть место ещё для одного фамильяра.'}</div>` : ''}</div>
      ${w.camp ? `<h3>Откуда начать</h3><div class="wild-from">${[0, ...Array.from({ length: w.camp / CAMP }, (_, i) => (i + 1) * CAMP).slice(-3)].map(n =>
        `<button type="button" data-action="wild:from:${n}" aria-pressed="${from === n}">${n ? 'Привал ' + n : 'Сначала'}<small>${biomeAt(n + 1).title}</small></button>`).join('')}</div>` : ''}
      <p><b>${biomeAt(from + 1).title}.</b> ${rulesAt(from + 1).map(id => RULES[id]).join(' ')}</p>
      <p>Чар в запасе: <b>${max}</b>.${pots.length ? ' С собой из дома:' : ' Тоник, сваренный дома, добавит Силы у преграды.'}</p>${pots.length ? chips(pots) : ''}
      <p class="small">${rich.left ? `Осколки и сундуки сегодня: ещё ${rich.left} ${plural(rich.left, 'вылазка', 'вылазки', 'вылазок')} из ${RICH_RUNS}. Потом в чаще остаются травы и лакомства.`
        : 'Осколки и сундуки на сегодня собраны, завтра появятся новые. Травы, лакомства и рекорд доступны всегда.'}</p>
      ${actions(btn(rich.left ? 'В путь' : 'В путь за травами', 'wild:go'), paid ? btn(`Ещё одна богатая вылазка · ${gems(rich.price)}`, 'wild:paid', { secondary: true, disabled: s().sapphires < rich.price }) : '')}`;
  }
  const famLine = id => { const n = famBonus(s(), id); return WILD_FAMS[id].trait + (n ? ` (+${n})` : ''); };
  function powerTab() {
    const w = wildsOf(s()), cap = gearCap(s());
    return `<p>Сила помогает с любой преградой. Чем её больше, тем меньше чар уходит на каждую.</p>
      <div class="stat-list">${powerParts(s()).filter(p => p.n).map(p => `<div class="stat-row"><span>${p.title}</span><b>+${p.n}</b></div>`).join('')}
        <div class="stat-row"><span><b>Сила</b></span><b>${heroPower(s())}</b></div></div>
      <h3>Вещи</h3><div class="wild-rows">${Object.entries(GEAR).map(([id, g]) => { const l = w.gear[id], c = gearCost(id, l), full = l >= cap;
        return `<article><div><b>${g.title} · ${l}</b><small>Сила +${gearPower(id, l)}</small></div>${full ? '<em>Предел</em>'
          : chips(chip(SPRITE + 'icon_coin.webp', c.coins, s().coins < c.coins ? 'low' : ''), priceChip(c.item, c.qty)) + btn('+' + (gearPower(id, l + 1) - gearPower(id, l)), 'wild:gear:' + id, { disabled: s().coins < c.coins || have(c.item) < c.qty })}</article>`; }).join('')}</div>
      ${Object.values(w.gear).some(l => l >= cap) ? `<div class="wild-cap"><p>${homeLevel(s()) >= 4 ? `Вещи выше ${cap} откроет Мастерская ${cap}.` : `Вещи выше ${cap} откроет Дом ${cap}.`}</p>${btn('К дому', 'home', { secondary: true })}</div>` : ''}
      <h3>Магия растёт, когда колдуешь</h3><div class="wild-two">${Object.entries(SCHOOLS).map(([id, m]) => { const n = castsOf(s(), id), l = mastery(n), next = nextMastery(n), bonus = schoolBonus(s(), id);
        return `<article>${img(SPRITE + SCHOOL_ART[id] + '.webp')}<h3>${m.title} ${s().magic[id] ? ROMAN[s().magic[id]] : ''}</h3>${!s().magic[id] ? `<p>${m.teacher}</p>`
          : `<p>${bonus ? `+${bonus} к таким преградам` : 'Пока без прибавки'}</p>${next ? bar(n / next) + `<small>Мастерство ${ROMAN[l]}, до ${ROMAN[l + 1]} ещё ${next - n}</small>` : `<small>Мастерство ${ROMAN[l]}, выше не бывает</small>`}
            ${s().magic[id] < 2 && id !== 'astral' ? '<small>Ступень II даст ещё +12</small>' : ''}`}</article>`; }).join('')}</div>
      <p class="small">Чары на крыльце у дома считаются так же, как в чаще.</p>`;
  }
  const grow = (title, action, art, now, need, can) => `<button type="button" class="${can ? 'can' : ''}" data-action="${action}" ${can ? '' : 'disabled'}><b>${title}</b><span>${img(art)}${Math.min(now, need)} из ${need}</span>${bar(now / need)}</button>`;
  function famTab() {
    const cap = famCap(s()), treats = s().treats || 0;
    return `<p>Лакомства даёт дом, осколки и травы для оберегов приносит чаща. В Силу идут трое сильнейших.</p>${ownedWildFams(s()).map(id => {
      const m = WILD_FAMS[id], f = wildFam(s(), id), c = STAR_COST[f.stars], top = f.level >= cap, food = feedCost(f.level), lock = rankLock(s(), f.rank), high = f.rank >= RANKS.length - 1;
      return `<article class="wild-fam">${img(famArt(id))}<div><h3>${m.title} · ${f.level}</h3><p>Сила ${famPower(s(), id)} <em>· ${f.stars}★</em></p><small>${famLine(id)}</small><small>${f.stars > 1 ? '★★ ' : 'Две звезды: '}${m.solo}</small></div>
        <div class="wild-grow">${top ? `<p>Выше ${f.level} откроет Дом ${homeLevel(s()) + 1}</p>` : grow('Накормить', 'wild:feed:' + id, TREAT, treats, food, canFeed(id))}${c ? grow('Звезда', 'wild:star:' + id, './assets/economy/wilds/shard.webp', f.shards, c, f.shards >= c) : '<p>Все звёзды собраны</p>'}</div>
        <small>${high ? 'Высший ранг' : lock ? `Ранг «${RANKS[f.rank + 1]}» откроется на поляне ${lock}` : `Шесть оберегов дадут ранг «${RANKS[f.rank + 1]}»`}</small>${high || lock ? '' : `<div class="wild-charms">${f.charms.map((on, i) => { const q = charmCost(f.rank, i), n = have(q.item);
          return on ? `<button type="button" class="on" disabled aria-label="Оберег вложен">${img(SPRITE + CHARM_ART[i] + '.webp')}</button>`
            : `<button type="button" class="${n >= q.qty ? 'can' : ''}" data-action="wild:charm:${id}:${i}" ${n >= q.qty ? '' : 'disabled'} aria-label="${name(q.item)}: ${n} из ${q.qty}">${img(itemIcon(q.item))}${Math.min(n, 99)}/${q.qty}</button>`; }).join('')}</div>`}</article>`; }).join('')}`;
  }

  // ================= Поляна =================
  async function prepare() {
    loading.hidden = false;
    const hero = s().hero === 'warlock' ? 'warlock' : 'hero', art = { i_coin: SPRITE + 'icon_coin.webp', i_mana: SPRITE + 'icon_seal.webp', i_errand: SPRITE + 'icon_moon_herb.webp', i_treat: TREAT };
    for (const side of ['down', 'up', 'side']) art['walk_' + side] = `./assets/heroes/lunar-v1/${hero}_walk_${side}.png`;
    for (const id of ownedWildFams(s())) art['f_' + id] = famArt(id);
    if (art.f_kapel) art.f_foxrun = './assets/economy/world/spring/fox-walk.webp';
    for (const id of ['herb', 'mushroom', 'resin', 'dust', 'rare', 'frost', 'marshreed', 'astraldust', 'tonic', 'essence']) art['item_' + id] = itemIcon(id);
    if (!world) { const { createWildWorld } = await import('./wildsWorld.js'); world ||= createWildWorld(layer.querySelector('canvas')); }
    await world.load(art, p => { part('load').textContent = `Открываем тропу… ${Math.floor(p * 100)}%`; part('bar').style.width = p * 100 + '%'; });
  }
  async function enter() {
    if (open && world && !opening) { place(); return; }
    open = true; layer.hidden = false; changed();
    if (opening) return;
    opening = prepare();
    try { await opening; loading.hidden = true; place(); }
    catch (error) {
      console.error('Не удалось открыть чащу', error);
      open = false; layer.hidden = true; changed();
      toast('Чаща не загрузилась. Проверь связь и попробуй ещё раз: вылазка сохранена.', true);
    }
    opening = null;
  }
  function place() {
    if (!run()) { leave(); return; }
    glade = wildGlade(s()); acts = loadDraft(); v = playGlade(s(), acts, glade); busy = false;
    world.enter(glade, v, run().team, { reach, collect, exit, view, sound: play, tap: () => { if (wildsOf(s()).runs || run().n > 1) hint(''); },
      again: () => hint('Ручей широкий: проведи ещё один корень', 'cancel') });
    drawHud();
    const n = run().n, first = !wildsOf(s()).runs && !run().from;
    if (glade.camp) setTimeout(() => { if (open && run()?.n === n) camp(); }, 1300);
    else if (!(first && n === 1) && (n === run().from + 1 || (n - 1) % CAMP === 0)) toast(`${glade.biome.title}. ${glade.rules.map(id => RULES[id]).join(' ')}`);
    hint(first ? { 1: 'Коснись поляны, чтобы идти. Травы собираются сами.', 2: 'На табличках видно, что мешает и что ждёт дальше.', 3: 'Знак «?» это тайник. Открой его магией или с помощью фамильяра.' }[n] || '' : '');
    stuck();
  }
  function leave() { open = false; layer.hidden = true; world?.pause(true); glade = null; hint(''); try { localStorage.removeItem(draftKey); } catch { /* нечего убирать */ } changed(); }
  function hint(text, action) {
    clearTimeout(hintTimer);
    hintBox.hidden = !text;
    hintBox.innerHTML = text ? `<span>${text}</span>${action ? `<button type="button" data-action="wild:${action}">${action === 'cancel' ? 'Отмена' : 'Домой'}</button>` : ''}` : '';
  }
  function drawHud() {
    const max = Math.max(manaMax(s(), run().team), v.mana);
    part('where').textContent = 'Поляна ' + run().n + (tide() ? ' · дел: ' + (TIDE - deeds()) : '');
    part('mana').innerHTML = `<i></i><b>${v.mana}</b><u><s style="width:${Math.round(v.mana / max * 100)}%"></s></u>`;
    part('mana').setAttribute('aria-label', 'Чары: ' + v.mana + ' из ' + max);
    part('count').textContent = lootCount(v.loot) + lootCount(v.safe);
    if (world) world.top = hud.offsetHeight - 12;
  }
  // Что нарисовать и написать про находку: [картинка холста, картинка сумки, текст].
  const giftOf = g => ({ shards: () => ['shard', famArt(g.fam), `${WILD_FAMS[g.fam].title} ×${g.qty}`], coins: () => ['i_coin', SPRITE + 'icon_coin.webp', 'Сундук'], treats: () => ['i_treat', TREAT, 'Лакомства'],
    items: () => ['item_' + g.item, itemIcon(g.item), `${name(g.item)} ×${g.qty}`], mana: () => ['i_mana', SPRITE + 'icon_seal.webp', 'Родник чар'],
    errand: () => ['i_errand', SPRITE + 'icon_moon_herb.webp', errandNow(s())?.item || 'Находка'] })[g.type]();
  function view(e) {
    const camp = isCamp(run().n + 1), gift = giftOf(exitReward(run(), v, e)), icon = camp ? 'fire' : gift[0];
    if (e.open) return { icon, gift: 'Дальше' };
    const o = wildOdds(s(), v, e), more = camp ? 'Привал' : gift[2];
    const twin = e.fake && v.team.includes('owl');
    if (twin) return { top: `${KINDS[e.kind].title} · отражение`, tone: 'hard', icon: 'item_' + glade.biome.items[2], gift: 'Пара трав' };
    if (!o.known) return { top: `${KINDS[e.kind].title} · нужен дар`, tone: 'no', icon, gift: more };
    return { top: `${KINDS[e.kind].title} · ${e.power}`, tone: o.can ? o.strain ? 'hard' : 'easy' : 'no', icon, gift: more };
  }
  function take(x, y) {
    const g = v.last.gift;
    if (g.type === 'coins') { play('coins'); world.float(x, y, '+' + g.qty, 'i_coin'); }
    else if (g.type === 'shards') { play('upgrade'); world.float(x, y, `${WILD_FAMS[g.fam].title} +${g.qty}`, 'shard'); }
    else if (g.type === 'treats') { play('coins'); world.float(x, y, '+' + g.qty, 'i_treat'); }
    else if (g.type === 'mana') { play('water'); world.float(x, y, 'Чары +' + g.qty, 'i_mana'); }
    else if (g.type === 'errand') { play('upgrade'); toast(`${errandNow(s()).item}: нашлось! Теперь не потеряется. Можно домой или глубже.`); }
    else { play({ mushroom: 'mushroom', rare: 'mushroom', resin: 'resin', tonic: 'potion' }[g.item] || 'herb'); world.float(x, y, '+' + g.qty, 'item_' + g.item); }
    const bag = layer.querySelector('.wild-tools button'); bag.classList.remove('bump'); void bag.offsetWidth; bag.classList.add('bump');
  }
  function collect(t) {
    if (t.done || !act(t.id.toString(36))) { if (!t.done) flooded(); return; }
    t.done = true;
    if (t.type === 'bush') world.spark(t.x, t.y - 20, '#ffe9a8', 7); else world.burst(t.x, t.y - 30, '#ffe08a', 24);
    take(t.x, t.y - 40); stuck();
  }
  // Затонувший бор: дел на поляне четыре, дальше вода закрывает кусты.
  const deeds = () => v.taken.filter(id => glade.things[id].type !== 'reward').length;
  const tide = () => !!glade && !glade.camp && glade.rules.includes('tide');
  let floodAt = 0;
  function flooded() { if (tide() && deeds() >= TIDE && Date.now() - floodAt > 6000) { floodAt = Date.now(); toast('Вода поднялась: на этой поляне больше ничего не успеть.'); } }
  const pop = (kind, title, sub, content, options) => { world.pause(true); sheet(kind, title, sub, content, options); };
  function reach(t) {
    if (busy) return;
    if (t.slot) { subject = t; potion = null; obstacle(); return; }
    if (t.type === 'bush' || t.type === 'reward') { collect(t); return; }
    if (t.type === 'fire') { camp(); return; }
    subject = t;
    if (tide() && deeds() >= TIDE) { flooded(); return; }
    if (t.type === 'npc') { meet(t); return; }
    if (t.type === 'wisp') {
      pop('wild-find', 'Болотный огонёк', 'Дальняя чаща', '<p>Кружит, манит за собой и хихикает. Знает короткую дорогу, но не говорит, что там.</p>' + actions(btn('Пойти за ним', 'wild:wisp'), btn('Не поддаваться', 'close', { secondary: true })));
      return;
    }
    const [title, text] = FINDS[t.type], helper = schoolHelper(v.team, t.school), learned = !!s().magic[t.school], can = !!helper || learned && v.mana > 0;
    pop('wild-find', title, 'Дальняя чаща', `<p>${text}</p>${can ? '' : `<p class="small">${learned ? 'Чар не осталось.' : `Нужна школа «${SCHOOLS[t.school].title}». ${SCHOOLS[t.school].teacher}`}</p>`}` +
      actions(btn(helper ? `${WILD_FAMS[helper].title} поможет даром` : `${SCHOOLS[t.school].title} · 1 чара`, 'wild:find', { disabled: !can }), btn('Оставить', 'close', { secondary: true })));
  }
  const stock = id => (s().inventory[id] || 0) - (v.used[id] || 0) + (v.loot.items[id] || 0) + (v.safe.items[id] || 0);
  function obstacle() {
    const e = subject, k = KINDS[e.kind], o = wildOdds(s(), v, e, potion), m = SCHOOLS[o.school], gift = giftOf(exitReward(run(), v, e));
    const line = (title, n) => n ? `<div class="stat-row"><span>${title}</span><b>+${n}</b></div>` : '';
    const verdict = !o.known ? `<p class="wild-warn">Эту преграду убирает школа «${m.title}». ${m.teacher} Пока выбери другую тропу.</p>`
      : o.strain ? `<p class="wild-warn">Не хватает ${o.lack}. Можно через силу, но это ${mana(o.cost)}.</p>`
      : !o.cost ? `<p class="wild-warn">Не хватает ${o.lack}. Поищи другую тропу${stock('tonic') + stock('essence') ? ', выпей тоник' : ''} или вернись, когда станешь сильнее.</p>`
      : o.cost > v.mana ? `<p class="wild-warn">Нужно ${mana(o.cost)}, осталось ${v.mana}.</p>` : `<p>${['', 'Легко', 'По силам', 'Впритык'][o.cost] || ''}. ${GESTURE[o.school]}.</p>`;
    const drinks = Object.keys(POT).filter(id => stock(id) > 0 && (potion === id || o.known && o.cost !== 1 && !potion));
    pop('wild-gate', `${k.title} · сила ${e.power}`, isCamp(run().n + 1) ? 'За ней привал' : 'За ней: ' + gift[2],
      `<div class="stat-list">${`<div class="stat-row"><span>Твоя Сила</span><b>${o.base}</b></div>`}${line(`${m.title}: ступень и мастерство`, o.learned)}${line(o.famId && WILD_FAMS[o.famId].title, o.fam)}${line('Помощь спутников', o.all)}${line(potion && name(potion), o.drink)}
        <div class="stat-row wild-all"><span>Вместе</span><b>${o.total} из ${e.power}</b></div></div>${bar(o.total / e.power, o.total >= e.power ? 'ok' : 'low')}${verdict}
        ${drinks.map(id => `<button type="button" class="wild-drink" data-action="wild:drink:${id}" aria-pressed="${potion === id}">${img(itemIcon(id))}<span>${potion === id ? `${name(id)} выпит: +${potionGain(s(), id)}` : `${name(id)}: +${potionGain(s(), id)} (есть ${stock(id)})`}</span></button>`).join('')}
        ${actions(btn(`${e.kind === 'ice' ? 'Растопить' : CAST[o.school]}${o.cost ? ' · ' + mana(o.cost) : ''}`, 'wild:cast', { disabled: !o.can }), btn('Не сейчас', 'close', { secondary: true }))}`);
  }
  function cast() {
    const e = subject, o = wildOdds(s(), v, e, potion), text = (potion ? POT[potion] : '') + e.slot;
    if (!o.can) return;
    close(); hud.classList.add('casting'); play('cast'); hint(GESTURE[o.school], 'cancel');
    world.startCast(e, o.cost, () => {
      hud.classList.remove('casting'); hint('');
      if (!act(text)) return;
      play({ fire: 'cast', telekinesis: 'resin', life: 'water', astral: 'potion' }[o.school]);
      world.float(e.ox, e.oy - 60, 'Путь открыт', giftOf(exitReward(run(), v, e))[0]);
    });
  }
  function exit(e) { pass(e.slot); }
  function pass(slot) {
    if (busy) return;
    busy = true;
    const was = v, n = run().n, record = wildsOf(s()).best;
    world.dark(() => {
      if (!dispatch({ type: 'WILD_GLADE', id: acts, step: String(n), choice: slot }, { silent: true, keep: true })) { place(); return; }
      place();
      if (glade.camp) { play('coins'); const add = run().mana - was.mana; toast(add > 0 ? `Привал. Находки сохранены, чары +${add}` : 'Привал. Находки сохранены'); }
      else if (slot === 'W') toast('Огонёк вывел к роднику');
      else if (n + 1 > record && record > 4 && n === record && n % CAMP) toast('Так далеко ты ещё не заходил' + (s().hero === 'warlock' ? '' : 'а') + '!');
    });
  }
  function meet(t) {
    const [art, title, text] = FOLK[t.who], list = NPC_DEALS[t.who].map((d, i) => dealState(s(), v, t, i));
    const label = (q, i) => q.deal.school ? (q.helper ? `${WILD_FAMS[q.helper].title} поможет даром` : s().magic[q.deal.school] ? `Помочь · ${SCHOOLS[q.deal.school].title}, 1 чара` : `Нужна школа «${SCHOOLS[q.deal.school].title}»`)
      : t.who === 'hungry' ? `Дать 2 гриба (в сумке чащи ${q.have})` : t.who === 'trader' ? i ? 'Купить тоник за 20 монет' : `Продать 3 смолы за ${q.deal.gift(run().n).qty} (есть ${q.have})`
      : i ? `Осколки: ${WILD_FAMS[v.team[0]].title} ×2` : 'Чары +3';
    pop('wild-folk', title, 'Дальняя чаща', `<div class="wild-who">${img(face(art))}<p>«${text}»</p></div>` + actions(...list.map((q, i) => btn(label(q, i), 'wild:deal:' + i, { disabled: !q.can })), btn('Идти дальше', 'close', { secondary: true })));
  }
  function forecast() {
    const n = run().n, best = Math.max(0, ...run().team.map(id => WILD_FAMS[id].kinds ? famBonus(s(), id) : 0));
    return `До следующего привала преграды примерно от ${Math.round(strengthAt(n + 1) * .85)} до ${Math.round(strengthAt(n + 4) * 1.15)}. Твоя Сила ${heroPower(s())}${best ? `, с фамильяром до ${heroPower(s()) + best}` : ''}, плюс магия и тоники.`;
  }
  function camp() {
    if (!open || !run() || layer.inert || world.casting) return;
    const e = errandNow(s());
    pop('wild-camp', `Привал · поляна ${run().n}`, 'Всё найденное уже твоё', `${lootEmpty(v.safe) ? '' : chips(lootChips(v.safe))}
      ${v.found ? `<p><b>${e.item}: в сумке.</b> ${e.client} ждёт.</p>` : e && run().n < e.at + 4 ? `<p><b>${e.item} ещё впереди.</b></p>` : ''}
      <p><b>Дальше: ${biomeAt(run().n + 1).title}.</b> ${rulesAt(run().n + 1).map(id => RULES[id]).join(' ')}</p>
      <p>Следующую вылазку можно начать отсюда. ${forecast()} Осталось: ${mana(v.mana)}.</p>${note('Если повернёшь раньше следующего привала, донесёшь половину новых находок.')}
      ${actions(btn('Рискнуть', 'wild:on'), btn('Домой', 'wild:home', { secondary: true }))}`);
  }
  function askHome() {
    if (busy || !v || world.casting) return;
    if (glade.camp) { camp(); return; }
    const l = v.loot;
    pop('wild-turn', 'Повернуть домой?', `Поляна ${run().n}`, `${lootEmpty(l) ? '<p>Новых находок пока нет, терять нечего.</p>' : '<p>До привала ещё далеко, поэтому из новых находок донесёшь половину:</p>' + chips(lootChips(half(l)))}
      ${lootEmpty(v.safe) ? '' : '<p>Сохранено на привале, дойдёт всё:</p>' + chips(lootChips(v.safe))}${v.found ? `<p><b>${errandNow(s()).item} не потеряется.</b></p>` : ''}
      ${actions(btn('Остаться', 'close'), btn('Домой', 'wild:home', { secondary: true }))}`);
  }
  function bag() {
    if (!v || world.casting) return;
    pop('wild-bag', 'Находки', `Поляна ${run().n}`, `${lootEmpty(v.safe) ? '' : '<h3>Сохранено на привале</h3>' + chips(lootChips(v.safe))}<h3>Новое</h3>${lootEmpty(v.loot) ? '<p>Пока пусто.</p>' : chips(lootChips(v.loot))}
      ${v.found ? `<p><b>${errandNow(s()).item} с тобой.</b></p>` : ''}${actions(btn('Дальше', 'close'))}`);
  }
  function stuck() {
    if (glade.camp || v.open.length || v.wisp) return;
    const can = e => [null, 'tonic', 'essence'].some(id => (!id || stock(id) > 0) && wildOdds(s(), v, e, id).can);
    if (!glade.exits.some(can)) hint('Дальше не пройти: не хватает сил или чар.', 'turn');
  }
  function home() {
    if (busy) return;
    const was = wildsOf(s()), errand = v.found ? errandNow(s()) : null, record = run().n > 1 && run().n >= was.best && was.runs > 0, first = !was.runs, store = s().free.expansion.storage?.overflow;
    if (!dispatch({ type: 'WILD_HOME', id: acts, step: String(run().n) }, { silent: true })) return;
    leave();
    const l = wildsOf(s()).last, over = Object.values(s().free.expansion.storage?.overflow || {}).reduce((a, b) => a + b, 0) > Object.values(store || {}).reduce((a, b) => a + b, 0);
    const fresh = ['rare', 'frost'].filter(id => l.all.items[id] && !was.known[id]);
    sheet('wild-home', errand ? `${errand.client} благодарит` : 'Дом, милый дом', `Дошли до поляны ${l.n}${record ? '. Это рекорд!' : ''}`,
      `${errand ? `<div class="wild-who">${img(person(errand.target))}<p>«${errand.thanks}»</p></div>${chips(chip(SPRITE + 'icon_coin.webp', '+' + errand.coins), chip(SPRITE + 'icon_sapphire.webp', '+' + errand.sapphires), chip(SPRITE + 'icon_seal.webp', errand.xp + ' опыта'))}` : ''}
      ${lootEmpty(l.all) ? '<p>Сумка пуста, зато дорога теперь знакома.</p>' : '<h3>Принесли домой</h3>' + chips(lootChips(l.all))}
      ${l.lost ? '<p class="small">Половина новых находок рассыпалась по дороге: до привала было далеко.</p>' : ''}${over ? note('Сумка полна. Остальное ждёт на хранении.') : ''}
      ${fresh.length ? note(`${fresh.map(name).join(' и ')}: такого в деревне ещё не видели. На доске появятся новые заказы.`) : ''}
      ${first ? '<p><b>Теперь можно стать сильнее.</b> Сделай вещи и обереги, накорми фамильяра, подними дом: Сила растёт от всего.</p>' : ''}
      ${actions(btn('К дому', 'home'), btn('Стать сильнее', 'wild:tab:' + (canFam() && !canGear() ? 'fams' : 'power'), { secondary: true }))}`);
    play(errand ? 'upgrade' : 'coins');
  }

  function action(key) {
    if (key === 'wilds') { play('tap'); show('prep'); return true; }
    if (!key.startsWith('wild:')) return false;
    const [, verb, a, b] = key.split(':');
    const upgrade = (event, cue) => { if (dispatch(event, { keep: true })) { play(cue); show(); } };
    const out = { rich: () => ({ type: 'WILD_START', id: team.join(','), step: String(from) }) };
    const list = {
      tab: () => { play('tap'); show(a); }, from: () => { from = +a; show(); },
      pick: () => { play('tap'); if (team.includes(a)) { if (team.length > 1) team = team.filter(x => x !== a); } else { if (team.length === 3) team.shift(); team.push(a); } show(); },
      go: () => { if (dispatch(out.rich(), { silent: true })) enter(); }, paid: () => { if (dispatch({ ...out.rich(), choice: 'sapphire' }, { silent: true })) enter(); },
      gear: () => upgrade({ type: 'WILD_GEAR', id: a }, 'upgrade'), star: () => upgrade({ type: 'WILD_STAR', id: a }, 'upgrade'), charm: () => upgrade({ type: 'WILD_CHARM', id: a, choice: b }, 'potion'), feed: () => upgrade({ type: 'WILD_FEED', id: a, step: String(wildFam(s(), a).level + 1) }, 'upgrade'),
      bag, turn: askHome, home, cast, drink: () => { potion = potion === a ? null : a; obstacle(); },
      cancel: () => { world.stopCast(); hud.classList.remove('casting'); hint(''); },
      on: () => { close(); hint('Тропа дальше открыта: иди вверх.'); hintTimer = setTimeout(() => hint(''), 3500); world.walkTo(world.scene.exits[0]); },
      wisp: () => { const t = subject; close(); if (act(t.id.toString(36))) { t.done = true; pass('W'); } },
      find: () => { const t = subject; close(); if (!act(t.id.toString(36))) return; t.done = true; play('cast'); world.burst(t.x, t.y - 30, '#ffe08a', 26); take(t.x, t.y - 50); stuck(); },
      deal: () => { const t = subject; if (!act(t.id.toString(36) + '!?'[a])) return; t.done = true; close(); toast(FOLK[t.who][3]); take(t.x, t.y - 130); stuck(); },
    };
    list[verb]?.();
    return true;
  }

  return { show, enter, action, active: () => open, resume: () => { if (run()) enter(); }, closed: () => { if (open && world && !opening) world.pause(false); },
    // Кнопка в мире: есть ли смысл заглянуть в чащу прямо сейчас.
    badge: () => { const lock = wildsLock(s()); return lock ? null : { rich: richLeft(s(), Date.now()).left, grow: canGear() || canFam(), fresh: !wildsOf(s()).runs, best: wildsOf(s()).best }; },
    row: scrollRow => {
      if (wildsLock(s())) return '';
      const e = errandNow(s()), left = richLeft(s(), Date.now()).left;
      return e ? scrollRow('wilds', person(e.target), e.item, `${e.client} · Дальняя чаща, дальше поляны ${e.at - 1}`, `+${coins(e.coins)} · ${gems(e.sapphires)}`, 'is-active')
        : scrollRow('wilds', face('shard'), 'Дальняя чаща', `Рекорд: поляна ${wildsOf(s()).best}`, left ? `Богатых вылазок сегодня: ${left}` : 'Травы, лакомства и рекорд');
    },
    errandFor: id => !wildsLock(s()) && errandNow(s())?.target === id ? errandNow(s()) : null, debug: () => ({ world, glade, v, acts, biome: glade && biomeAt(glade.n) }) };
}
