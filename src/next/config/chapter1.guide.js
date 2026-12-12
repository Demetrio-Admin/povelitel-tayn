// Одна цель на экране. Первая строка — действие, вторая — его смысл.
// Только представление: все переходы и расходы по-прежнему проверяет игровой движок.
import story from '../../../config/chapter1/story.json' with { type: 'json' };
import { brewNext, BREW_LABEL } from './prologue.js';
import { xpToNext } from '../game/systems/familiars.js';
import { POWER_RULES } from './powers.js';
import { itemInfo } from './items.js';

const GOALS = {
  p3_badger: ['Спаси Барсука у двери', 'Коснись терновника, чтобы подойти.'],
  p4_fight: ['Прогони Куст-воришку', 'Когда Барсук собьёт Куст, ударь Огнём.'],
  p5_seal: ['Проверь порог Взглядом', 'Здесь исчез мотылёк Ясны.'],
  p7_well: ['Выбери спутника у колодца', 'В лес лучше идти втроём. Колодец у дома.'],
  p8_book: ['Открой Книгу Ясны в доме', 'Нужен рецепт против инея.'],
  p8_herbs: ['Собери лунную траву', 'У забора светятся листья для отвара.'],
  p8_brew: ['Свари Отвар тепла в доме', 'Тепло снимет иней с живых существ.'],
  p8_fire: ['Усиль Огонь до II', 'Засов во льду. Уже хватает опыта и пыли.'],
  p9_tikhon: ['Отогрей калитку Огнём II', 'За ней стучится пекарь из записки Ясны.'],
  v1_village: ['Осмотри печь Тихона', 'На золе отпечаток крыла.'],
  roots: ['Сожги корни за двором', 'След из печи ведёт на опушку.'],
  g1_cocoon: ['Согрей кокон у ручья', 'Кто-то внутри чихнул! Нужен Отвар тепла.'],
  g1_seal: ['Ищи печать на камне', 'Взгляд проявит след мотылька.'],
  g1_tracks: ['Изучи сажу в Терновой чаще', 'Взгляд покажет, кто унёс огонь.'],
  g1_guard: ['Одолей Матушку-Терновницу', 'Её уголёк вернёт тепло пекарне.'],
  g1_ritual: ['Пробуди старый дуб', 'Разорви первую нить Ткача.'],
  g1_verdict: ['Кто украл огонь?', 'Сверь три улики и выбери виновника.'],
  g1_oven: ['Верни уголёк Тихону', 'Зажги печь в Светлом Броде.'],
  g2_open: ['Расспроси Агафью у огорода', 'Из полной корзины исчезли все грибы.'],
  g2_enter: ['Осмотри брошенную корзину', 'На Грибной тропе остались следы.'],
  g2_free: ['Освободи Лису в лощине', 'Огонь расплавит янтарь.'],
  g2_spores: ['Ищи споры в лощине', 'Взгляд выдаст невидимых воров.'],
  g2_seal: ['Осмотри гриб у берлоги', 'На шляпке знакомая печать.'],
  g2_guard: ['Одолей Смоляного Медведя', 'Его Телекинез сдвинет камень.'],
  g2_lift: ['Подними камень у гриба', 'Освободи корни Телекинезом.'],
  g2_ritual: ['Пробуди гриб-великан', 'Разорви вторую нить Ткача.'],
  g2_verdict: ['Кто крадёт грибы?', 'Сверь отпечатки со следом спор.'],
  g2_close: ['Отнеси настой Агафье', 'Теперь она увидит воров.'],
  g3_open: ['Поговори с Саввой у причала', 'Почему он прячет лодку?'],
  g3_enter: ['Осмотри узел у камышей', 'Кто привязал лодку Саввы?'],
  g3_free: ['Спаси Сову из отражения', 'Проверь Взглядом воду у камышей.'],
  g3_boat: ['Ищи лодку в отражении', 'Узнай, куда Савва плыл ночью.'],
  g3_flour: ['Осмотри берег у старой ивы', 'На острове блестит золотая мука.'],
  g3_guard: ['Одолей Хозяйку пруда', 'Её Лёд пригодится у мельницы.'],
  g3_ritual: ['Пробуди иву на острове', 'Разорви третью нить Ткача.'],
  g3_verdict: ['В чём солгал Савва?', 'Сопоставь узел, лодку и муку.'],
  g3_close: ['Отнеси Капли Правды Савве', 'Пора узнать, кого он перевозил.'],
  g4_open: ['Расспроси Гордея у амбара', 'Вода в деревне горчит.'],
  g4_enter: ['Осмотри мешки на тракте', 'Мука укажет дорогу к мельнице.'],
  g4_free: ['Освободи Ворона во дворе', 'Разбей клетку Льдом.'],
  g4_ledger: ['Ищи книгу Мельника', 'Взгляд вернёт стёртые имена.'],
  g4_seal: ['Осмотри колесо у плотины', 'Найди последнюю печать Ткача.'],
  g4_guard: ['Одолей Жадного Мельника', 'Он не подпускает к колесу.'],
  g4_choice: ['Реши судьбу духа у колеса', 'Тень Гордея осталась на мельнице.'],
  g4_ritual: ['Поверни колесо назад', 'Верни жителям украденные сны.'],
  g4_letter: ['Прочти письмо у колеса', 'Это почерк Ясны!'],
  g4_verdict: ['Кто испортил воду?', 'Сопоставь книгу, мешки и печать.'],
  g4_close: ['Вылей отвар в колодец', 'Верни деревне чистую воду.'],
  ch1_scroll: ['Прочти свиток у колодца', 'Бумажная птица принесла весть.'],
  end: ['Ведьмин Град ждёт во II главе', 'Пока можно усилить отряд в Заречье.'],
};

// Когда изменился инвентарь, меняется и маршрут: не посылаем к котлу без трав,
// за травами — с готовым зельем, а к жителю — с одной лишь разгадкой.
export function chapterRecipe(game, stepId) {
  const match = /^g([234])_close$/.exec(stepId);
  const id = match ? story.moreCases.find(c => c.no === Number(match[1]))?.potion :
    stepId === 'g1_cocoon' ? story.brew.potion : null;
  if (!id || !game?.cfg?.potions?.[id] || game.itemQty(id) > 0) return null;
  const pot = game.cfg.potions[id];
  const missing = Object.entries(pot.ingredients).find(([key, qty]) => game.itemQty(key) < qty);
  if (missing) {
    const [item, need] = missing;
    return { recipe: id, item, title: itemInfo(item).name + ' · ' + game.itemQty(item) + '/' + need, why: 'Для зелья «' + pot.name + '»' };
  }
  if (game.data.coins < pot.coins) return { recipe: id, item: 'coins', title: 'Монеты · ' + game.data.coins + '/' + pot.coins, why: 'Победи кошмар, чтобы оплатить варку.' };
  return { recipe: id, target: 'house_cauldron', title: 'Свари: ' + pot.name, why: 'Травы собраны. Котёл в Хижине.' };
}

export const hasChapterFocus = stepId => Object.hasOwn(GOALS, stepId);

export function chapterFocus(game, stepId) {
  const base = GOALS[stepId];
  if (!base) return null;
  const [title, why] = base;
  if (stepId === 'p8_fire') return { stepId, title, why, tab: 'powers', action: 'Силы' };
  if (stepId === 'p8_brew') {
    const next = brewNext(game);
    const task = { brew_cauldron: 'Разожги огонь под котлом', brew_herbs_in: 'Опусти в котёл два пучка', brew_stirred: 'Помешай отвар в котле', brew_done: 'Наполни склянку' };
    return { stepId, title: task[next] || title, why, brewAction: BREW_LABEL[next] };
  }
  if (stepId === 'p8_herbs') return { stepId, title: title + ' · ' + (game.itemQty('lunar_herb') || 0) + '/2', why };
  return { stepId, title, why, ...chapterRecipe(game, stepId) };
}

// Спрашиваем цену и ограничение у самой Силы. У старых сохранений уровень и цена могут быть выше.
export function growthLesson(game) {
  const info = game.powerUpgradeInfo('fire');
  if (!info?.cost) return 'Победы дают опыт. В Книге на вкладке «Отряд» можно усилить спутников.';
  const { cost, have, next, reason } = info;
  const price = cost.rune_dust + ' рунной пыли и ' + cost.coins + ' монет';
  const power = 'Огонь ' + next + ': +' + Math.round(100 * POWER_RULES.spellPerLevelPct) + '% к базовому урону за ' + price + '.';
  if (!reason) return power + ' Хватает и того и другого. В Книге выбери «Силы» → «Огонь».';
  if (reason === 'hero_level') return 'Победы дают опыт. Для Огня ' + next + ' нужен ' + next + '-й уровень мага. Потом открой «Силы» в Книге.';
  const need = reason === 'rune_dust' ? (cost.rune_dust - have.rune_dust) + ' пыли' : (cost.coins - have.coins) + ' монет';
  return power + ' Не хватает ' + need + '. Ищи у кошмаров на опушке.';
}

// Только уже выданная награда: обучение не начисляет опыт повторно.
export function victoryProgress(game, rewards, tutorial = false) {
  if (!rewards?.xp) return 'Отряд полностью восстановил здоровье.';
  const level = game.heroLevel;
  const left = Math.max(0, xpToNext(game.cfg, level) - (game.data.heroXp || 0));
  const progress = 'Маг · ур. ' + level + '. До следующего уровня: ' + left + ' опыта.';
  if (tutorial) return 'За победы ты и спутники получаете опыт. ' + progress;
  const info = game.powerUpgradeInfo('fire');
  if (info.ok && info.level === 1) return progress + ' Можно усилить Огонь: Книга → Силы.';
  return progress;
}
