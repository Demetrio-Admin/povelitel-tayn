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
  if (!road.done || s.magic.astral < 2) return 'Под трактом есть след Гильдии, но пока не видно входа.';
  if (target === 'station') return '';
  return station.done ? '' : 'Адрес получателя груза ещё неизвестен.';
}

export function lateLead(s) {
  const e = s.free.expansion;
  const { road, station, town } = lateState(s);
  const lead = (id, title, detail, target, hint, clue = hint) => ({ id, title, detail, target, hint, clue });
  // Keep the journal's old "Эхо Печати" reference while in the swamp.
  // Visiting the echo is optional; the route itself never requires it.
  if (!road.entered && e.scene === 'swamp')
    return e.swamp.echo
      ? lead('north', 'След на север', 'Груз со светом увезли на север.', 'trade-road', 'За мельницей начинается торговый тракт.')
      : lead('swamp', 'Эхо Печати', 'Отражение что-то шепчет. Астрал позволяет узнать больше.', 'trade-road',
        'Эхо можно оставить на потом. На торговом тракте тоже исчезают силы.');
  if (!e.trade?.opened && !road.entered) return lead('shop', 'Собственная лавка',
    'Савва приготовил доски для первого прилавка.', 'late-shop', 'Ставня у дома теперь может стать лавкой.');
  if (!road.done) return lead('road', 'Исчезнувшая колея',
    road.inn ? 'Настасья ждёт вестей о дочери.' : 'У переправы пропала повозка.', 'trade-road',
    'Караванщики расспрашивают людей у переправы.', 'На тракт можно выйти у мельницы.');
  if (!station.done) return lead('station', 'По ту сторону Печати',
    'Что отводило свет с тракта?', 'trade-road', 'Астрал II проявил затаившуюся под трактом лестницу.',
    'Спуск находится у грузовой площадки.');
  if (!town.done) return lead('town', 'Чудесный отвар',
    'Груз со станции отправляли на ярмарку. Туда же уехала Ульяна.', 'trade-road',
    'С тракта в городок ведёт дорога караванов.');
  return lead('fair', 'Место на ярмарке', e.trade?.opened
    ? 'Городские купцы предлагают новые контракты.' : 'Савва ждёт у ставни. Городским купцам нужны настои.', 'late-shop',
    'Городские контракты лежат у прилавка, а не на деревенской доске.');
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
  coachman: ['Караванщик', 'Старые фонари ловили солнечный свет. У моста ждали самую первую полоску над горизонтом, у сосны ловили последнюю, а у двора смотрели на солнце, когда тень была короче всего.'],
  archivist: ['Архивариус', 'Печати на приказах свежие. А тот, кто ими подписывал, по нашим спискам пропал триста лет назад.'],
  baker: ['Пекарь', 'Когда у окна загорался рыжий свет, я знал: приехала Ульяна. Для неё держал горячую горбушку. Посмотри, крюк от её фонаря так и висит.'],
  artisan: ['Ремесленник', 'Эту тележку не спутаешь: из колеса всегда сыпалась мука. Тормоз тяжёлый, одному держать не слишком удобно.'],
  neighbor: ['Соседка', 'Старый прилавок стоял не так. У передних ножек мостовая потёрлась, и раньше отсюда было видно прямо в окно пекаря.'],
};
const driver = 'Ульяна: «До сих пор руки трясутся. Дорога петляла, а свет из фонарей стекал под грузовую площадку».';
const root = 'Настасья: «Корни держат! Я думала, от вашей магии один вред. Найди мою дочь, прошу».';
const badge = 'Уголёк: «Эта печать тянула свет со всего тракта. Я научу тебя видеть, что за ней».';
const order = 'На свежем приказе отпечаток лапы. Уголёк: «Моя. Только я ей запирал, а не открывал».';
const lab = 'Прохор: «Нам твердили, что станция спасает рощу. А мы откачивали из неё жизнь… Вот чертёж куба. Груз шёл в городскую аптеку».';
const vial = 'В стекле мелькнули расписная боковина, след колеса в муке и рыжий свет у окна. На клеймо отозвался голос Прохора: «Осадок со станции. От него пропадает дрожь. И память».';
const roadMarks = 'На ободе колеса остались три выжженных рисунка: силуэт моста на светлеющем небе, сосна на румяном закате и двор с солнцем высоко над крышей.';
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
    const roots = !q.inn ? 'У старых корней видна знакомая упряжь. На стоянке, кажется, кто-то её ищет.'
      : familiar.active !== 'veresk' ? 'Выбери Вереска спутником.' : noLife(s);
    const trace = !q.roots ? 'Восстанови корневой мост.' : familiar.active !== 'owl'
      ? 'Выбери лунную сову спутником.' : noAstral(s);
    const seal = !q.driver ? 'Сначала разыщи Ульяну.' : s.xp < 180
      ? 'Нужен 3-й уровень мага · ' + s.xp + '/180 опыта. Помоги жителям с заказами.' : noAstral(s);
    const road = [
      talk('innkeeper', 'Хозяйка двора', 'Настасья', q.inn, '', q.lit
        ? 'Слышишь, колесо поскрипывает? Я и за версту узнаю нашу телегу.'
        : q.roots ? 'За рекой колея обрывается прямо посреди дороги. Что-то там не так.' : 'Хоть бы корни у моста уцелели…'),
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
    const valveLock = q.stopped ? 'Откачка остановлена.' : !tested(q) ? 'Прохор не даёт трогать вентили, пока не ясно, что течёт по трубам.' : '';
    const trial = !q.done ? 'Кряж не выходит, пока на станции чужие.' : q.trial === 'lured'
      ? 'Кряж держит решётку. Сам он до затвора не достаёт.' : q.trial === 'ready' ? costReason(s) : '';
    return [
      talk('keeper', 'Дежурный Гильдии', 'Прохор', q.keeper, '',
        tested(q) ? 'Я во всех трёх оставил одинаковые веточки. Значит, дело всё-таки в трубах…' : 'Я оставил веточки у проб. На живом листе видно то, что не видно в воде.'),
      ...tubes.map(([key, side,,, text]) => button('sample-' + key, side + ' проба', 'life', 'cast', !!q.samples[key],
        q.samples[key] ? side + ' проба. ' + text : lock, q.samples[key] || 'untested')),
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
  const brake = !q.vial ? 'Ульяна не помнит, зачем здесь оставили тележку.' : q.cart ? 'Тележка уже на месте.'
    : familiar.active !== 'kryazh' ? 'Тяжёлый тормоз. Кряж мог бы его придержать.' : '';
  return [
    talk('fair-driver', 'Возница на ярмарке', 'Ульяна', q.driver, '', q.lantern
      ? 'Мама опять отрезала мне горбушку. Вечно спорим, кому она достанется.' : 'Флакон я оставила у лавки. Зачем он тебе?'),
    once('vial', 'Флакон отвара', 'astral', 'cast', q.vial, q.driver ? noAstral(s) : 'Расспроси Ульяну на ярмарке.'),
    once('fair-stall', 'Прилавок', 'place', 'drag', q.stall, q.vial ? noTK(s) : 'Прочитай память пустого флакона.'),
    once('fair-cart', 'Хлебная тележка', 'place', 'drag', q.cart, q.vial ? noTK(s) : 'Ульяна не помнит, зачем здесь оставили тележку.'),
    once('balance-lock', 'Тормоз тележки', 'turn', 'familiar', q.brake, brake),
    once('fair-lantern', 'Домашний фонарь', 'place', 'drag', q.lantern,
      q.cart && q.stall ? noTK(s) : 'Ульяна ещё не узнаёт этот уголок ярмарки.'),
    talk('apothecary', 'Аптекарь', 'Лавр', q.apothecary, q.lantern ? '' : 'Помоги Ульяне вспомнить, как всё было.',
      'Да кто в совете поверит изгнанникам?'),
    once('council', 'Торговый совет', 'inspect', 'inspect', q.done, q.apothecary ? '' : 'Расспроси аптекаря об отваре.'),
    once('trill', 'Ярмарочная сойка', 'inspect', 'inspect', q.trill, q.done ? '' : 'Сначала отнеси улики в совет.'),
    local('baker', q), local('artisan', q), local('neighbor', q),
  ];
}


// The task states what is wrong; the cat offers context if asked. For a
// riddle, a requested marker points to evidence, not the correct control.
function step(focus, detail, hint, clue = hint) { return { focus, detail, hint, clue }; }
function guide(s, scene) {
  const { road: r, station: m, town: t } = lateState(s);
  if (scene === 'road') {
    if (!r.inn) return step('innkeeper', 'У переправы пропала повозка.', 'Люди на стоянке кого-то ждут.',
      'Хозяйка постоялого двора сама вышла к мосту узнать, кто вернулся.');
    if (!r.roots) return step('bridge-roots', 'Мост рухнул. Ульяна не вернулась домой.',
      'Под опорами есть живые корни. Вереск чувствует их даже из-под земли.',
      'Возле старых свай ещё держатся молодые корни.');
    if (!r.track) return step('wheel-track', 'За рекой пропал даже след колёс.',
      'Сова видит то, что исчезло из обычного мира.',
      'Последний отпечаток колеса остался там, где обрывается колея.');
    if (!r.lit) return step('coachman', 'Пропавшая повозка не может найти дорогу назад.',
      'На колесе были рисунки не только мест, но и неба. Они связаны с путевыми камнями.',
      'Караванщик помнит, по каким приметам здесь ориентировались до появления указателей.');
    if (!r.driver) return step('driver', 'Повозка вернулась. Где её возница?',
      'На дороге снова слышен стук колёс.', 'Настасья узнала голоса у постоялого двора.');
    if (!r.done) {
      if (s.xp < 180) return step('scene-exit', 'Для Печати нужен 3-й уровень · ' + s.xp + '/180 опыта.',
        'Уже найденные улики не пропадут. Набрать опыт можно на заказах жителей.');
      return step('road-seal', 'Ульяна видела, как свет уходит под землю.',
        'Три осколка света звенят тише, когда мы отходим от старой метки.',
        'Возница упоминала грузовую площадку.');
    }
    if (!m.done) return step('passage-station', 'Под трактом работает сооружение Гильдии.',
      'Астрал II проявил лестницу под грузовой площадкой.', 'На следе Печати теперь виден вход.');
    if (!t.done) return step('passage-town', 'Груз со станции отправляли в городок.',
      'Прохор выдал адрес аптеки. На ярмарку как раз уехала Ульяна.', 'К городку ведёт дорога караванов.');
    return step('scene-exit', 'Тракт открыт для караванов.',
      'Двор снова принимает оптовые партии. Городским купцам нужно шесть флаконов.');
  }
  if (scene === 'station') {
    if (!m.keeper) return step('keeper', 'В оранжерее белеют листья.',
      'Дежурный работал с насосом раньше.', 'Прохор стоит в погрузочном дворе.');
    if (!tested(m)) {
      const [key] = tubes.find(([key]) => !m.samples[key]);
      return step('sample-' + key, 'Откуда насос забирает силу растений?',
        'Прохор оставил одинаковые веточки у разных труб. Жизнь проявит разницу.',
        'Возле каждого вентиля есть проба. Осматривать их можно в любом порядке.');
    }
    if (!m.stopped) return step('sample-center', 'Станция глушит живые растения.',
      'Даже вода, которая не вредит ветке, способна разбавить другой поток.',
      'Можно сравнить состояние листьев у проб и в журнале. Переключение вентилей обратимо.');
    if (!m.dispatch) return step('dispatch', 'Откачка остановлена. Слышен короткий звон.',
      'Похоже на сигнал о новой капсуле.', 'Пневмопочта приходит в архивное крыло.');
    if (!m.done) return step('workshop', 'На свежем приказе отпечаток лапы Уголька.',
      'Прохор видел, как ожили растения; он может знать, куда отправляли груз.',
      'После остановки насоса Прохор ушёл в мастерскую.');
    if (m.trial === 'lured') return step('kryazh-lock', 'Кряж удерживает решётку.',
      'Сам он не может дотянуться до механизма, пока держит вес.',
      'Решётка связана с рычагом возле её основания. Спешить не нужно.');
    if (m.trial === 'ready' && !costReason(s)) return step('kryazh', 'Кряж готов к договору. Это необязательно.',
      'Кряжу нужны 220 монет, туманная мята и живой корень. Можно вернуться позже.');
    return step('scene-exit', 'Груз ушёл к аптекарю. Чертёж куба у тебя.',
      'В город ведёт дорога с тракта. Кряж останется на станции, пока не заключите договор.');
  }
  if (!t.driver) return step('fair-driver', 'Ярмарка торгует чудесным отваром.',
    'В толпе знакомое лицо. Почему Ульяна не отзывается на голос матери?');
  if (!t.vial) return step('vial', 'Ульяна перестала узнавать Настасью.',
    'После отвара осталась тара. Возможно, память исчезла не бесследно.',
    'Ульяна оставила флакон у лавки; на его донышке ещё что-то блестит.');
  if (!t.stall || !t.cart) return step(t.stall ? 'artisan' : 'neighbor',
    'Что поможет Ульяне узнать знакомый уголок ярмарки?',
    'Во флаконе мелькнули обрывки воспоминаний. Местные помнят, как здесь всё стояло.',
    t.stall ? 'Ремесленник замечает на мостовой то, мимо чего проходят покупатели.'
      : 'Соседка помнит ярмарку до перестройки. Ищи также следы на мостовой.');
  if (!t.lantern) return step('baker', 'Ульяна почти вспомнила дорогу домой.',
    'Вспомни, что ещё блеснуло во флаконе, кроме тележки и прилавка.',
    'Пекарь каждый день ждал одного знака от Ульяны.');
  if (!t.apothecary) return step('apothecary', 'Ульяна узнала мать. Кто знал о действии отвара?',
    'Груз со станции принимали в аптеке.');
  if (!t.done) return step('council', 'Можно остановить продажу отвара.',
    'Приказ, флакон и свидетельство Ульяны связаны одним клеймом.',
    'Дела торговцев разбирают в здании городского совета.');
  if (!t.trill) return step('trill', 'Отвар запрещён, аптекарь исчез.',
    'Аптека закрыта, а колокольчик всё звенит. Это отдельная тайна.',
    'Кто-то на ярмарке умеет повторять чужие звуки.');
  return step('scene-exit', 'В городе доступны новые контракты.',
    'У Совета можно получить место на ярмарке. Сойка пока не готова к договору.');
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

// Research lamps reveal world detail, not the next correct move. Keep the
// objects stable even while the player changes the puzzle configuration.
const lampClues = {
  road: ['coachman', 'waystone-bridge', 'waystone-pine', 'waystone-inn'],
  station: ['sample-center', 'sample-west', 'sample-east', 'archivist'],
  town: ['neighbor', 'artisan', 'baker', 'vial'],
};
function lightTargets(s, layer, focus, controls) {
  const trade = s.free.expansion.trade;
  const lamp = trade?.slots?.research;
  const bonus = (lamp === 'moonlamp' ? 2 : lamp === 'waylamp' ? 1 : 0);
  if (!bonus || layer !== s.free.expansion.scene) return [];
  const count = bonus + ((trade.tiers?.[lamp] || 1) - 1);
  return lampClues[layer].filter(id => id !== focus && controls.some(c => c.id === id)).slice(0, count);
}

export function lateScene(s, id, familiar, reason) {
  if (reason) return { id, title: LATE_SCENES[id], reason, available: false, done: false, entered: false,
    intro: reason, ...step(null, reason, reason), controls: [], lights: [] };
  const late = lateState(s), q = late[id], current = guide(s, id);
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
    [r.track, 'road', 'wheel-track', roadMarks],
    [r.coachman, 'road', 'coachman', locals.coachman[1]],
    [r.driver, 'road', 'driver', driver],
    [r.done, 'road', 'road-seal', badge + ' Астрал II проявил лестницу на станцию и нишу в комнате мельника.'],
    [found, 'chamber', 'astral-niche', niche],
    ...tubes.map(([key, side,,, text]) => [m.samples[key], 'station', 'sample-' + key, side + ' проба. ' + text]),
    [m.dispatch, 'station', 'dispatch', order],
    [m.done, 'station', 'workshop', lab],
    [t.vial, 'town', 'vial', vial],
    ...['neighbor', 'artisan', 'baker'].map(id => [t[id], 'town', id, locals[id][1]]),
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
    if (id === 'wheel-track') return commit({ track: true }, 'Колея сворачивает под землю. ' + roadMarks);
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
      return commit({ samples }, side + ' проба. ' + text);
    }
    if (id.startsWith('valve-')) {
      const key = id.slice('valve-'.length), open = q.valves[key] !== 'open';
      const valves = { ...q.valves, [key]: open ? 'open' : 'closed' };
      const stopped = fixed({ valves });
      if (stopped) return commit({ valves, stopped },
        'Листья вновь зеленеют. Прохор: «Выходит, мы их обескровливали? Слышишь? В почте что-то есть».', 'stop');
      const effect = valves.east === 'open' ? 'Листья всё ещё белеют.' : valves.west === 'closed'
        ? 'Станция больше не отбирает силу, но растению нечем питаться.' : 'Обычная вода разбавляет подпитку.';
      return commit({ valves }, (open ? 'Вентиль открыт. ' : 'Вентиль закрыт. ') + effect);
    }
    if (id === 'dispatch') return commit({ dispatch: true }, order);
    if (id === 'workshop') return commit({ done: true }, lab + ' Теперь Прохора можно нанять.', 'workshop');
    if (id === 'kryazh-lock') return commit({ trial: 'ready' },
      'Барсучок удержал решётку до щелчка. Хочет стать спутником. ' + price + '.');
    if (id === 'kryazh' && q.trial === 'none') return commit({ trial: 'lured' },
      'Кряж подпер решётку головой. Держит спокойно, только до рычага не дотягивается.');
    if (id !== 'kryazh' || q.trial !== 'ready') return fail('Договор пока недоступен.');
    return commit({ kryazh: true, trial: 'signed' }, 'Кряж оставил след лапы на договоре. Спутник доступен · −220 монет · −1 мята · −1 корень.',
      null, { coins: -220, inventory: { ...s.inventory, mistmint: s.inventory.mistmint - 1, forestroot: s.inventory.forestroot - 1 } });
  }
  if (id === 'fair-driver') return commit({ driver: true },
    'Ульяна: «Выпила чудесный отвар, руки не дрожат. А та женщина всё плачет, говорит, что я её дочь. Я её не знаю».');
  if (id === 'vial') return commit({ vial: true }, vial, 'vial');
  if (id === 'fair-stall') return commit({ stall: true }, q.cart
    ? 'Ульяна: «Теперь вижу всё окно. Здесь мы ждали, когда загорится рыжий огонёк».'
    : 'Ульяна: «С этого угла было видно окно. Кажется, здесь ещё пахло тёплым хлебом».');
  if (id === 'balance-lock' || id === 'fair-cart') return commit({ cart: true, brake: id === 'balance-lock' },
    (id === 'balance-lock' ? 'Кряж придержал тормоз. Тележка подкатилась к окну. ' : '') +
    (q.stall ? 'Ульяна: «Я отсюда подавала пекарю знак. Какой же это был знак?..»'
      : 'Ульяна: «Вот этот звук колеса помню. А что было дальше, не помню».'));
  if (id === 'fair-lantern') return commit({ lantern: true }, lantern, 'lantern');
  if (id === 'apothecary') return commit({ apothecary: true }, collusion);
  if (id === 'council') return commit({ done: true }, verdict + ' Открыты городские заказы.', 'council');
  if (id === 'trill') return commit({ trill: true }, jay + ' Договор с сойкой будет доступен позже.');
  return fail('В городе такого действия нет.');
}

