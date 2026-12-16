// Days 4–10 are story landmarks, not calendar locks. Construct the extra
// branch lazily: old EXPANSION_START receipts must still replay byte for byte.
export const LATE_SCENES = Object.freeze({
  road: 'Тракт, который забыл дорогу',
  station: 'Станция под сухим оврагом',
  town: 'Торговый городок',
});
export const isLateScene = id => Object.hasOwn(LATE_SCENES, id);
export function lateState(s) {
  return s.free?.expansion?.late ?? {
    road: { entered: false, inn: false, roots: false, track: false,
      stones: { bridge: 0, pine: 0, inn: 0 }, lit: false, driver: false, done: false },
    station: { entered: false, keeper: false, samples: { west: false, center: false, east: false },
      valves: { west: 'closed', center: 'open', east: 'open' }, stopped: false, dispatch: false,
      done: false, trial: 'none', kryazh: false },
    town: { entered: false, driver: false, vial: false, stall: false, cart: false, brake: false,
      lantern: false, apothecary: false, done: false, trill: false },
    niche: false,
  };
}

export function lateDay(s, earlyDay) {
  const e = s.free?.expansion;
  if (!e?.swamp.owl) return earlyDay;
  const { road, station, town } = lateState(s);
  if (!road.entered && !e.trade?.opened) return earlyDay;
  // Match the unlock tier shown on the shop, not the next unearned award.
  return town.done ? 10 : town.lantern ? 9 : town.vial ? 8 : station.done ? 7
    : station.stopped ? 6 : road.done ? 5 : 4;
}

export function lateAccess(s, target) {
  if (!s.free?.expansion?.swamp.owl || !(s.magic.astral > 0)) return 'Освободи лунную сову на болотах и освой Астрал I.';
  if (target === 'road') return '';
  const { road, station } = lateState(s);
  if (!road.done || s.magic.astral < 2) return 'Верни возницу и открой Астралом II проход на тракте.';
  if (target === 'station') return '';
  return station.done ? '' : 'Узнай у механика станции, куда уходит груз.';
}

export function lateLead(s) {
  const e = s.free.expansion;
  const { road, station, town } = lateState(s);
  // Keep the journal's old "Эхо Печати" reference while in the swamp.
  // Visiting the echo is optional; the route itself never requires it.
  if (!road.entered && e.scene === 'swamp')
    return e.swamp.echo
      ? { id: 'north', title: 'След на север', detail: 'За мельницей начинается торговый тракт.', target: 'trade-road' }
      : { id: 'swamp', title: 'Эхо Печати', detail: 'Можно изучить эхо или идти на тракт.', target: 'trade-road' };
  if (!e.trade?.opened && !road.entered) return { id: 'shop', title: 'Собственная лавка',
    detail: 'Савва ждёт у прилавка. Или иди на тракт.', target: 'late-shop' };
  if (!road.done) return { id: 'road', title: 'Исчезнувшая колея',
    detail: road.inn ? 'Вернись на тракт за мельницей.' : 'Поговори с хозяйкой двора на тракте у мельницы.', target: 'trade-road' };
  if (!station.done) return { id: 'station', title: 'По ту сторону Печати',
    detail: 'Иди через тракт на тайную станцию.', target: 'trade-road' };
  if (!town.done) return { id: 'town', title: 'Чудесный отвар',
    detail: 'Пройди по тракту в торговый городок.', target: 'trade-road' };
  return { id: 'fair', title: 'Место на ярмарке', detail: e.trade?.opened
    ? 'У лавки появились городские заказы.' : 'Открой лавку у Саввы для городских заказов.', target: 'late-shop' };
}

const waystones = [
  ['bridge', 'Камень у моста', 1], ['pine', 'Камень у сосны', 3], ['inn', 'Камень у двора', 2],
];
const directions = ['север', 'восток', 'юг', 'запад'];
const tubes = [
  ['west', 'Левая', 'feed', 'open', 'Вырос новый листок. Этот поток питает растения.'],
  ['center', 'Средняя', 'clear', 'closed', 'Лист не изменился. Чистая вода разбавляет подпитку.'],
  ['east', 'Правая', 'drain', 'closed', 'Ветка побелела. Магия уходит из неё в трубу!'],
];
const locals = {
  coachman: ['Караванщик', 'Три камня ставили по ветру. У моста встречали восход, у сосны провожали закат. А двор глядит на юг.'],
  archivist: ['Архивариус', 'Печати на приказах свежие. А тот, кто ими подписывал, по нашим спискам пропал триста лет назад.'],
  baker: ['Пекарь', 'Ульяна всегда подавала знак фонарём под окном. Я тогда доставал из печи хлеб для её матери.'],
  artisan: ['Ремесленник', 'Тележку отправляли к пекарне. Тормоз можно придержать у рычага или просто сдвинуть телегу Телекинезом.'],
  neighbor: ['Соседка', 'Раньше прилавок стоял боком. Окно пекаря с него было видно, как на ладони.'],
};
const driver = 'Ульяна: «До сих пор руки трясутся. Дорога петляла, а свет из фонарей стекал под грузовую площадку».';
const root = 'Настасья: «Корни держат! Я думала, от вашей магии один вред. Найди мою дочь, прошу».';
const badge = 'Уголёк: «Эта печать тянула свет со всего тракта. Я научу тебя видеть, что за ней».';
const order = 'На свежем приказе отпечаток лапы. Уголёк: «Моя. Только я ей запирал, а не открывал».';
const lab = 'Прохор: «Нам твердили, что станция спасает рощу. А мы откачивали из неё жизнь… Вот чертёж куба. Груз шёл в городскую аптеку».';
const vial = 'В стекле проступает клеймо. Слышен голос Прохора: «Узнаю наш осадок! От него пропадает дрожь. И память».';
const lantern = 'Ульяна: «Мам, я же тебе хлеба везла… Ты чего плачешь?» Настасья молча прижимает её к себе.';
const collusion = 'Лавр: «Конечно, я знал. Куда удобнее свидетель, который к утру ничего не вспомнит».';
const verdict = 'Совет запретил отвар. Лавр скрылся. В его книгах нет получателя, только рисунок раскрытого глаза.';
const niche = 'За старой фреской открылась ниша. «Хранитель закрыл ход изнутри». На засове отпечаток кошачьей лапы.';
const jay = 'Трель повторяет звон аптечной двери: два коротких, один долгий. Где-то за рекой отвечает такой же колокольчик.';
const rewards = {
  // Coins, sapphires and XP are awarded only by the corresponding state edge.
  roots: [50, 10, 20], seal: [95, 15, 25], stop: [70, 10, 20], workshop: [115, 20, 30],
  vial: [75, 10, 20], lantern: [90, 15, 25], council: [135, 20, 35],
};
const viewed = bool => bool ? 'on' : 'off';
const tested = q => tubes.every(([key]) => q.samples[key]);
const fixed = q => tubes.every(([key,,,value]) => q.valves[key] === value);
const aligned = q => waystones.every(([key,, position]) => q.stones[key] === position);
function button(id, label, choice, kind, solved, reason = '', value = viewed(solved), speaker = '') {
  return { id, label, title: label, kind, value, solved, speaker, choices: [{ id: choice, title: label }],
    available: !reason, reason };
}
const once = (id, label, choice, kind, solved, reason, speaker) =>
  button(id, label, choice, kind, solved, solved ? 'Этот шаг уже выполнен.' : reason, viewed(solved), speaker);
// A return visit can still give a line or a clue. Don't append a second
// receipt for the same conversation or reactivate any of its rewards.
const talk = (id, label, speaker, solved, reason, again) => button(id, label, 'talk', 'inspect', solved,
  solved ? speaker + ': «' + again + '»' : reason, viewed(solved), speaker);
const local = (id, q) => talk(id, locals[id][0], locals[id][0], !!q[id], '', locals[id][1]);
const noTK = s => s.magic.telekinesis >= 1 ? '' : 'Нужен Телекинез I.';
const noLife = s => s.magic.life >= 1 ? '' : 'Нужна Жизнь I.';
const noAstral = s => s.magic.astral >= 1 ? '' : 'Нужен Астрал I.';
const price = 'Договор · 220 монет, 1 туманная мята и 1 живой корень';
function costReason(s) {
  if (s.coins < 220) return price + '. Не хватает ' + (220 - s.coins) + ' монет.';
  if (!s.inventory.mistmint) return 'Нужна туманная мята в сумке. Ищи её на тракте.';
  if (!s.inventory.forestroot) return 'Нужен живой корень в сумке. Он растёт у древнего дуба в лесу.';
  return '';
}

export function lateControls(s, scene, familiar) {
  const late = lateState(s), q = late[scene];
  if (scene === 'road') {
    const roots = !q.inn ? 'Узнай у хозяйки, что случилось у моста.'
      : familiar.active !== 'veresk' ? 'Выбери Вереска спутником.' : noLife(s);
    const trace = !q.roots ? 'Восстанови корневой мост.' : familiar.active !== 'owl'
      ? 'Выбери лунную сову спутником.' : noAstral(s);
    const seal = !q.driver ? 'Сначала разыщи Ульяну.' : s.xp < 180
      ? 'Нужен 3-й уровень мага · ' + s.xp + '/180 опыта. Помоги жителям с заказами.' : noAstral(s);
    const road = [
      talk('innkeeper', 'Хозяйка двора', 'Настасья', q.inn, '', q.lit
        ? 'Слышишь, колесо поскрипывает? Я и за версту узнаю нашу телегу.'
        : q.roots ? 'Проверь след за рекой. Покажи его своей сове.' : 'Хоть бы корни у моста уцелели…'),
      once('bridge-roots', 'Корни у моста', 'life', 'cast', q.roots, roots),
      once('wheel-track', 'Исчезнувшая колея', 'astral', 'cast', q.track, trace),
      ...waystones.map(([key, name, goal]) => button('waystone-' + key, name, 'turn', 'rotate', q.stones[key] === goal,
        q.lit ? 'Луч уже закреплён.' : !q.track ? 'Найди колею с лунной совой.' : noTK(s), String(q.stones[key]))),
      talk('driver', 'Возница', 'Ульяна', q.driver, q.lit ? '' : 'Соедини свет трёх путевых камней.',
        q.done ? 'До ярмарки я доеду. Вот только руки до сих пор дрожат.' : 'Площадка слева, у оврага. Свет исчезал под настилом.'),
      once('road-seal', 'Печать на площадке', 'astral', 'cast', q.done, seal),
      local('coachman', q),
    ];
    return late.station.done ? road.filter(c => !['driver','innkeeper'].includes(c.id)) : road;
  }
  if (scene === 'station') {
    const lock = !q.keeper ? 'Сначала расспроси дежурного Гильдии.' : noLife(s);
    const valveLock = q.stopped ? 'Откачка остановлена.' : !tested(q) ? 'Проверь с помощью Жизни все три пробы.' : '';
    const trial = !q.done ? 'Сначала узнай у механика о поставках.' : q.trial === 'lured'
      ? 'Удерживая решётку вместе с Кряжем, поверни рычаг рядом.' : q.trial === 'ready' ? costReason(s) : '';
    return [
      talk('keeper', 'Дежурный Гильдии', 'Прохор', q.keeper, '',
        tested(q) ? 'И правда, правая ветка белая… Давай оставим только питающий поток.' : 'Дай каждой веточке по капле Жизни.'),
      ...tubes.map(([key, side]) => button('sample-' + key, side + ' проба', 'life', 'cast', !!q.samples[key],
        q.samples[key] ? 'Эта проба уже проверена.' : lock, q.samples[key] || 'untested')),
      ...tubes.map(([key,,, goal], i) => button('valve-' + key, ['Левый', 'Средний', 'Правый'][i] + ' вентиль',
        'turn', 'switch', q.valves[key] === goal, valveLock, q.valves[key])),
      once('dispatch', 'Пневмопочта', 'inspect', 'inspect', q.dispatch, q.stopped ? '' : 'Останови откачку в машинном зале.'),
      talk('workshop', 'Механик', 'Прохор', q.done, q.dispatch ? '' : 'Достань свежий приказ из пневмопочты.',
        'В клейме на стекле слышен мой голос. Откликнись Астралом, и я услышу тебя из мастерской.'),
      once('kryazh', q.trial === 'ready' ? price : 'Каменный барсучок', 'ritual', 'cast', q.kryazh, trial),
      once('kryazh-lock', 'Рычаг решётки', 'turn', 'switch', ['ready', 'signed'].includes(q.trial),
        q.trial === 'lured' ? '' : 'Покажи барсучку, как поднять решётку.'),
      local('archivist', q),
    ];
  }
  const brake = !q.stall ? 'Разверни прилавок.' : q.cart ? 'Тележка уже на месте.'
    : familiar.active !== 'kryazh' ? 'Сюда можно позвать Кряжа. Или передвинь тележку Телекинезом.' : '';
  return [
    talk('fair-driver', 'Возница на ярмарке', 'Ульяна', q.driver, '', q.lantern
      ? 'Мама опять отрезала мне горбушку. Вечно спорим, кому она достанется.' : 'Флакон я оставила у лавки. Зачем он тебе?'),
    once('vial', 'Флакон отвара', 'astral', 'cast', q.vial, q.driver ? noAstral(s) : 'Расспроси Ульяну на ярмарке.'),
    once('fair-stall', 'Прилавок', 'place', 'drag', q.stall, q.vial ? noTK(s) : 'Прочитай память пустого флакона.'),
    once('fair-cart', 'Хлебная тележка', 'place', 'drag', q.cart, q.stall ? noTK(s) : 'Сначала разверни прилавок.'),
    once('balance-lock', 'Тормоз тележки', 'turn', 'familiar', q.brake, brake),
    once('fair-lantern', 'Домашний фонарь', 'place', 'drag', q.lantern, q.cart ? noTK(s) : 'Подведи тележку к пекарне.'),
    talk('apothecary', 'Аптекарь', 'Лавр', q.apothecary, q.lantern ? '' : 'Помоги Ульяне вспомнить, как всё было.',
      'Да кто в совете поверит изгнанникам?'),
    once('council', 'Торговый совет', 'inspect', 'inspect', q.done, q.apothecary ? '' : 'Расспроси аптекаря об отваре.'),
    once('trill', 'Ярмарочная сойка', 'inspect', 'inspect', q.trill, q.done ? '' : 'Сначала отнеси улики в совет.'),
    local('baker', q), local('artisan', q), local('neighbor', q),
  ];
}


// The same reachable step feeds the task, journal, focus marker and cat.
// First hint tells what to look for; the second supplies an exact gesture.
function step(focus, detail, hint, clue = hint) { return { focus, detail, hint, clue }; }
function guide(s, scene, familiar) {
  const { road: r, station: m, town: t } = lateState(s);
  if (scene === 'road') {
    if (!r.inn) return step('innkeeper', 'Поговори с хозяйкой двора.', 'У переправы спорят о пропавшей повозке.', 'Коснись хозяйки у стоянки.');
    if (!r.roots) return step('bridge-roots', familiar.active !== 'veresk' ? 'Позови Вереска к мосту.' : 'Подними корни у моста Жизнью.',
      'Под опорами есть живые корни. Нужен Вереск.', 'Выбери Вереска спутником, затем удерживай корни у моста.');
    if (!r.track) return step('wheel-track', familiar.active !== 'owl' ? 'Возьми лунную сову в спутники.' : 'Прояви колею Астралом.',
      'Там, где обрывается дорога, сова заметила след колеса.', 'Выбери сову и проведи пальцем по всей светящейся колее.');
    if (!r.lit) {
      const [key, name, goal] = waystones.find(([k,, v]) => r.stones[k] !== v);
      const count = waystones.filter(([k,, v]) => r.stones[k] === v).length;
      return step('waystone-' + key, name + ' · свет ' + count + '/3',
        'Караванщик помнит: у моста встречали восход, у сосны закат, двор глядит на юг.',
        'Касаниями поверни ' + name.toLowerCase() + ' на ' + directions[goal] + '. Сейчас он смотрит на ' + directions[r.stones[key]] + '.');
    }
    if (!r.driver) return step('driver', 'Найди возницу у двора.', 'На дороге снова слышен стук колёс.', 'Коснись Ульяны у постоялого двора.');
    if (!r.done) {
      if (s.xp < 180) return step('scene-exit', 'Набери 180 опыта у жителей.', 'Для Астрала II нужен 3-й уровень мага.');
      return step('road-seal', 'Сними Печать у площадки.',
        'Три осколка света можно сложить в ключ.', 'Удерживай Печать Астралом. Три осколка уже при тебе.');
    }
    if (!m.done) return step('passage-station', 'Спустись на тайную станцию.',
      'Астрал II проявил лестницу под грузовой площадкой.', 'Коснись прохода «Станция» на тракте.');
    if (!t.done) return step('passage-town', 'Пройди в торговый городок.',
      'Последняя поставка со станции шла в аптеку. На ярмарку как раз уехала Ульяна.', 'Коснись указателя в город.');
    return step('scene-exit', 'Вернись в деревню к лавке.', 'Двор снова принимает оптовые партии. Городским купцам нужно шесть флаконов.');
  }
  if (scene === 'station') {
    if (!m.keeper) return step('keeper', 'Поговори с дежурным.', 'Почему у работающей машины белеют листья?');
    if (!tested(m)) {
      const [key, side] = tubes.find(([key]) => !m.samples[key]);
      return step('sample-' + key, 'Жизнь: пробы · ' + Object.values(m.samples).filter(Boolean).length + '/3',
        'Помести по веточке в каждую пробу. Одна зацветёт, другая побелеет.', side + ' проба ещё не проверена. Удерживай её до вспышки Жизни.');
    }
    if (!m.stopped) {
      const [key] = tubes.find(([k,, ,goal]) => m.valves[k] !== goal);
      return step('valve-' + key, 'Оставь только питающий поток.',
        'Лист ожил в левой пробе, посередине не изменился, справа побелел. Вентили можно крутить обратно.',
        'Открой левый вентиль, закрой средний и правый.');
    }
    if (!m.dispatch) return step('dispatch', 'Проверь пневмопочту.', 'После остановки машины пришла свежая капсула.', 'Дотронься до пневмопочты у архива.');
    if (!m.done) return step('workshop', 'Покажи приказ механику.', 'Прохор видел, как ожили растения. Теперь он выслушает нас.');
    if (m.trial === 'lured') return step('kryazh-lock', 'Помоги Кряжу: поверни затвор.',
      'Барсучок держит решётку. Без спешки дойди до затвора рядом.', 'Коснись рычага слева от Кряжа. Договор заключать не обязательно.');
    if (m.trial === 'ready' && !costReason(s)) return step('kryazh', 'Кряж: договор или путь в город.',
      'Договор необязателен: 220 монет, 1 туманная мята и 1 живой корень.', 'Удерживай знак Кряжа или иди к выходу на тракт.');
    return step('scene-exit', 'Через тракт в городок.', 'Чертёж куба у нас. По пути можно освободить барсучка. Договор с ним не обязателен.');
  }
  if (!t.driver) return step('fair-driver', 'Найди Ульяну на ярмарке.', 'Ульяна больше не дрожит. Почему же она не откликается на голос матери?');
  if (!t.vial) return step('vial', 'Прояви память флакона.',
    'Внутри осталась крупинка. Астрал покажет, откуда она.', 'Удерживай пустой флакон, пока не проступит клеймо.');
  if (!t.stall) return step('fair-stall', 'Разверни прилавок.',
    'В отражении виднеется окно, которого отсюда не видно.', 'Зажми прилавок и тащи к светлой метке.');
  if (!t.cart) return step('fair-cart', 'Отведи тележку к пекарне.',
    'На брусчатке сохранились следы колёс. Если Кряж рядом, можно доверить ему рычаг.',
    'Перетащи тележку вдоль переулка к светлой метке.');
  if (!t.lantern) return step('fair-lantern', 'Верни фонарь на крюк.',
    'Ульяна узнаёт запах хлеба. Над окном остался пустой крюк.', 'Зажми фонарь и перетащи на метку у окна.');
  if (!t.apothecary) return step('apothecary', 'Спроси аптекаря про отвар.', 'Теперь есть кому опознать Лавра.');
  if (!t.done) return step('council', 'Отнеси улики в торговый совет.',
    'Приказ, флакон и свидетельство Ульяны связаны одним клеймом.', 'Коснись двери совета. Все улики уже при тебе.');
  if (!t.trill) return step('trill', 'Прислушайся к сойке.',
    'Аптека закрыта, а колокольчик всё звенит. Необязательная встреча.', 'Коснись сойки на ярмарке.');
  return step('scene-exit', 'Через тракт к своей лавке.', 'У Совета можно получить место на ярмарке. Сойка пока не готова к договору.');
}

function intro(scene, late) {
  const q = late[scene];
  if (scene === 'road') return q.done ? 'Караваны снова идут к постоялому двору. Под площадкой виден спуск.'
    : q.lit ? 'В свете фонарей проступила пропавшая повозка.' : 'Колея вдруг обрывается. Даже тени от колёс не осталось.';
  if (scene === 'station') return q.stopped ? 'Стрелка на нуле. Листья в оранжерее зеленеют.'
    : 'В ритме колеса гудят трубы. С каждым толчком белеет ещё один лист.';
  return q.done ? 'На дверях аптеки красный воск. Никто не видел, как Лавр покинул ярмарку.'
    : q.lantern ? 'У пекарни обнялись мать и дочь.' : 'В очереди за «Чудесным отваром» знакомое лицо. Это же Ульяна!';
}

// Extra points are visual aids, never extra actions or automatic solutions.
function lightTargets(s, layer, focus, controls) {
  const trade = s.free.expansion.trade;
  const lamp = trade?.slots?.research;
  const bonus = (lamp === 'moonlamp' ? 2 : lamp === 'waylamp' ? 1 : 0);
  if (!bonus || layer !== s.free.expansion.scene) return [];
  const count = bonus + ((trade.tiers?.[lamp] || 1) - 1);
  const ahead = controls.filter(c => !c.solved && c.available && c.id !== focus);
  const others = controls.filter(c => !c.solved && !c.available && c.id !== focus && !c.speaker
    && !['balance-lock', 'kryazh-lock'].includes(c.id));
  const options = [...ahead.filter(c => !Object.hasOwn(locals, c.id)), ...others, ...ahead.filter(c => Object.hasOwn(locals, c.id))];
  return options.slice(0, count).map(c => c.id);
}

export function lateScene(s, id, familiar, reason) {
  if (reason) return { id, title: LATE_SCENES[id], reason, available: false, done: false, entered: false,
    intro: reason, ...step(null, reason, reason), controls: [], lights: [] };
  const late = lateState(s), q = late[id], current = guide(s, id, familiar);
  const controls = lateControls(s, id, familiar);
  return {
    id, title: LATE_SCENES[id], reason, available: true, done: q.done, entered: q.entered,
    intro: intro(id, late), ...current, controls, lights: lightTargets(s, id, current.focus, controls),
  };
}

export function lateMemories(s) {
  const { road: r, station: m, town: t, niche: found } = lateState(s);
  return [
    [r.roots, 'road', 'bridge-roots', root],
    [r.track, 'road', 'wheel-track', 'Колея уходит под землю. Камни у моста, сосны и двора направляют свет на восток, запад и юг.'],
    [r.driver, 'road', 'driver', driver],
    [r.done, 'road', 'road-seal', badge + ' Астрал II проявил лестницу на станцию и нишу в комнате мельника.'],
    [found, 'chamber', 'astral-niche', niche],
    ...tubes.map(([key, side,,, text]) => [m.samples[key], 'station', 'sample-' + key, side + ' проба. ' + text]),
    [m.dispatch, 'station', 'dispatch', order],
    [m.done, 'station', 'workshop', lab],
    [t.vial, 'town', 'vial', vial],
    [t.lantern, 'town', 'fair-lantern', lantern],
    [t.apothecary, 'town', 'apothecary', collusion],
    [t.done, 'town', 'council', verdict],
    [t.trill, 'town', 'trill', jay],
  ].filter(([known]) => known).map(([, scene, id, text]) => ({ scene, id, text }));
}


// Called only after validating map, source, control, gates and exact choice.
// All costs and rewards are reconstructed from the story, never from input.
export function applyLate(s, a, update, fail) {
  const { target, id } = a, late = lateState(s), q = late[target];
  function commit(patch, message, reward, changes = {}) {
    const [coins, sapphires, xp] = rewards[reward] || [];
    const amounts = coins ? { coins, sapphires, xp } : {};
    const label = coins ? ' · +' + coins + ' монет · +' + sapphires + ' сапф. · +' + xp + ' опыта.' : '';
    return update({ late: { ...late, [target]: { ...q, ...patch } } }, message + label, { ...amounts, ...changes });
  }
  if (id === 'astral-niche') return update({ late: { ...late, niche: true } }, niche + ' В нише 1 астральная пыль.',
    { item: 'astraldust' });
  if (Object.hasOwn(locals, id)) {
    const [speaker, text] = locals[id];
    return commit({ [id]: true }, speaker + ': «' + text + '»');
  }
  if (target === 'road') {
    if (id === 'innkeeper') return commit({ inn: true },
      'Настасья: «Опять маги! После ваших чар мост рухнул. Дочь возит здесь хлеб. Второй день её нет».');
    if (id === 'bridge-roots') return commit({ roots: true }, root, 'roots');
    if (id === 'wheel-track') return commit({ track: true },
      'Колея сворачивает под землю. На ободе три знака: мост на восход, сосна на закат, двор на юг.');
    if (id.startsWith('waystone-')) {
      const [key, name, goal] = waystones.find(([k]) => id === 'waystone-' + k);
      const stones = { ...q.stones, [key]: (q.stones[key] + 1) % 4 };
      const lit = aligned({ stones });
      return commit({ stones, lit }, lit
        ? 'Свет трёх фонарей разомкнул петлю. У двора появилась повозка! В руках остались три осколка света.'
        : name + ' · ' + directions[stones[key]] + '. ' + (goal === stones[key] ? 'Фонарь загорелся.' : 'Луч прошёл мимо фонаря.'));
    }
    if (id === 'driver') return commit({ driver: true }, driver);
    if (id === 'road-seal') return commit({ done: true }, 'Уголёк: «Эта печать пила свет фонарей!» Три осколка стали ключом. Астрал II открыл лестницу на станцию.',
      'seal', { magic: { astral: Math.max(s.magic.astral, 2) } });
    return fail('На тракте такого действия нет.');
  }
  if (target === 'station') {
    if (id === 'keeper') return commit({ keeper: true },
      'Прохор: «Станция питает рощу. Сам её собирал! Не веришь? Вот веточки. Проверь воду в трёх пробах».');
    if (id.startsWith('sample-')) {
      const [key, side, result,, text] = tubes.find(([key]) => id === 'sample-' + key);
      const samples = { ...q.samples, [key]: result };
      return commit({ samples }, side + ' проба. ' + text + (tested({ samples }) ? ' Оставь только питающий поток.' : ''));
    }
    if (id.startsWith('valve-')) {
      const key = id.slice('valve-'.length), open = q.valves[key] !== 'open';
      const valves = { ...q.valves, [key]: open ? 'open' : 'closed' };
      const stopped = fixed({ valves });
      if (stopped) return commit({ valves, stopped },
        'Листья вновь зеленеют. Прохор: «Выходит, мы их обескровливали? Слышишь? В почте что-то есть».', 'stop');
      const effect = valves.east === 'open' ? 'Листья всё ещё белеют.' : valves.west === 'closed'
        ? 'Нет подпитки. Проверь левый вентиль.' : 'Обычная вода разбавляет подпитку.';
      return commit({ valves }, (open ? 'Вентиль открыт. ' : 'Вентиль закрыт. ') + effect);
    }
    if (id === 'dispatch') return commit({ dispatch: true }, order);
    if (id === 'workshop') return commit({ done: true }, lab + ' Теперь Прохора можно нанять.', 'workshop');
    if (id === 'kryazh-lock') return commit({ trial: 'ready' },
      'Барсучок удержал решётку до щелчка. Хочет стать спутником. ' + price + '. Удерживай его знак для договора.');
    if (id === 'kryazh' && q.trial === 'none') return commit({ trial: 'lured' },
      'Кряж подпер головой решётку! Поверни рычаг рядом, пока он держит. Спешить не нужно.');
    if (id !== 'kryazh' || q.trial !== 'ready') return fail('Договор пока недоступен.');
    return commit({ kryazh: true, trial: 'signed' }, 'Кряж оставил след лапы на договоре. Спутник доступен · −220 монет · −1 мята · −1 корень.',
      null, { coins: -220, inventory: { ...s.inventory, mistmint: s.inventory.mistmint - 1, forestroot: s.inventory.forestroot - 1 } });
  }
  if (id === 'fair-driver') return commit({ driver: true },
    'Ульяна: «Выпила чудесный отвар, руки не дрожат. А та женщина всё плачет, говорит, что я её дочь. Я её не знаю».');
  if (id === 'vial') return commit({ vial: true }, vial, 'vial');
  if (id === 'fair-stall') return commit({ stall: true }, 'Ульяна: «Вот так и было! За прилавком стояла тележка. Пахло тёплым хлебом».');
  if (id === 'balance-lock' || id === 'fair-cart') return commit({ cart: true, brake: id === 'balance-lock' },
    (id === 'balance-lock' ? 'Кряж придержал тормоз. Тележка подкатилась к окну. ' : '') +
    'Ульяна: «Мы сюда вешали фонарь. Чтобы пекарь знал, что мы приехали».');
  if (id === 'fair-lantern') return commit({ lantern: true }, lantern, 'lantern');
  if (id === 'apothecary') return commit({ apothecary: true }, collusion);
  if (id === 'council') return commit({ done: true }, verdict + ' Открыты городские заказы.', 'council');
  if (id === 'trill') return commit({ trill: true }, jay + ' Договор с сойкой будет доступен позже.');
  return fail('В городе такого действия нет.');
}

