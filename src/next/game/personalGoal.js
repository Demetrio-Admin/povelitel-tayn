/** Закладка в журнале, не квест. Храним только выбор, не копируем цены, опыт или координаты. */
import { POWERS } from '../config/powers.js';
import { chapterFocus } from '../config/chapter1.guide.js';
import { itemInfo } from '../config/items.js';
import { CH1_INTERACTIVES, CH1_ZONES } from '../config/chapter1.content.js';
import { xpToNext } from './systems/familiars.js';

// Место, где ресурс встретится впервые. Путь строится отдельно, только к доступным объектам.
const firstSite = new Map();
for (const node of CH1_INTERACTIVES) {
  if (node.kind !== 'zone_node' || firstSite.has(node.herb)) continue;
  firstSite.set(node.herb, CH1_ZONES.find(z => z.id === node.zoneId)?.name);
}

function missing(item, need, have, purpose) {
  const name = item === 'coins' ? 'Монеты' : item === 'xp' ? 'Опыт' : itemInfo(item).name;
  const title = name + ' · ' + have + '/' + need;
  const where = item === 'xp' ? 'Побеждай кошмары на открытых полянах.'
    : item === 'coins' ? 'Побеждай кошмары или продай добычу Фролу.'
      : 'Где искать: ' + (firstSite.get(item) || 'Травник') + '.';
  return { item, title, where, why: purpose, resource: name };
}

export function personalGoal(game, choice = game.data.personalGoal) {
  if (!choice) return null;
  const { type, id } = choice;
  // Не подменяем первые шаги обучения или обязательного спутника маршрутом за закрытые ворота.
  const base = { personal: true, enabled: !!(game.prologueDone && game.storyFlag('well_chosen')), type, id };
  if (type === 'rescue' && id === 'fam_hedgehog' && base.enabled && !game.data.units[id]?.unlocked) {
    const goal = chapterFocus(game, 'g1_cocoon');
    return { ...base, ...goal, name: 'Согреть ежа у ручья', target: goal.recipe ? goal.target : 'g1a_cocoon' };
  }
  if (type === 'power' && Object.hasOwn(POWERS, id)) {
    const info = game.powerUpgradeInfo(id);
    if (!info.cost || (choice.next && info.next !== choice.next)) return null;
    const name = 'Усилить ' + POWERS[id].name + ' до ' + info.next;
    const common = { ...base, name, next: info.next };
    if (info.ok) return { ...common, title: name, why: 'Всё собрано. Открой «Силы».', tab: 'powers', action: 'Силы' };
    const need = info.reason === 'hero_level'
      ? missing('xp', xpToNext(game.cfg, game.heroLevel), game.data.heroXp || 0, name)
      : missing(info.reason, info.cost[info.reason], info.have[info.reason], name);
    return { ...common, ...need };
  }
  if (type !== 'recipe' || !Object.hasOwn(game.cfg.potions, id)) return null;
  const pot = game.cfg.potions[id];
  if (pot.found) return null;
  const name = 'Сварить «' + pot.name + '»';
  const common = { ...base, name, recipe: id };
  for (const [item, need] of Object.entries({ ...pot.ingredients, coins: pot.coins })) {
    const have = item === 'coins' ? game.data.coins : game.itemQty(item);
    if (have < need) return { ...common, ...missing(item, need, have, name) };
  }
  return { ...common, target: 'house_cauldron', title: name, why: 'Всё собрано. Котёл в Хижине.' };
}

export function savePersonalGoal(game, choice) {
  const goal = personalGoal(game, choice);
  if (goal) {
    game.data.personalGoal = { type: goal.type, id: goal.id };
    if (goal.next) game.data.personalGoal.next = goal.next;
  } else delete game.data.personalGoal;
  game.save();
  return goal;
}

// Снятие только после успешного действия, не после открытия окна, получения предмета или ошибки.
export function finishPersonalGoal(data, event, result) {
  const pin = data.personalGoal;
  if (!pin) return;
  const upgraded = pin.type === 'power' && event === 'power_up' && result?.power === pin.id && result.level >= pin.next;
  const brewed = pin.type === 'recipe' && ['potion_brewed', 'potion_queued'].includes(event) && result?.potionId === pin.id;
  const rescued = pin.type === 'rescue' && event === 'cocoon' && result?.familiarId === pin.id;
  if (upgraded || brewed || rescued) delete data.personalGoal;
}
