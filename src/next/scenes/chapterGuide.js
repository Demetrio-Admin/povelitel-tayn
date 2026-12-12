import { personalGoal } from '../game/personalGoal.js';
import { chapterFocus } from '../config/chapter1.guide.js';
import { STEP_GUIDE } from '../config/guidance.js';
import { gladeStatus } from '../config/chapter1.content.js';
import { SIGHT } from '../config/powers.js';

// Текст кнопки описывает ровно то, что произойдёт при этом нажатии.
// Никакой автопокупки, автоматического выбора виновника или движения героя.
const TOUCH = {
  p3_badger: 'Огонь', p4_fight: 'В бой', p5_seal: 'Изучить', p7_well: 'Выбрать', p8_book: 'Читать',
  p8_herbs: 'Собрать', p8_brew: 'Сварить', p9_tikhon: 'Огонь', roots: 'Огонь',
  g1_cocoon: 'Согреть', g1_oven: 'Зажечь', g2_free: 'Согреть', g2_lift: 'Поднять',
  g3_free: 'Спасти', g4_free: 'Разбить', g4_choice: 'Решить', g4_letter: 'Читать',
  g2_close: 'Отдать', g3_close: 'Отдать', g4_close: 'Вылить', ch1_scroll: 'Читать',
};
const distance = (scene, o) => Math.hypot(scene.player.x - o.x, scene.player.y - (o.baseY ?? o.y));
const closest = (scene, list) => list.reduce((best, o) => !best || distance(scene, o) < distance(scene, best) ? o : best, null);

function source(scene, services, item) {
  const reachable = o => !o.removed && gladeStatus(services.game, services.state, o.cfg.glade) !== 'locked';
  const nodes = scene.objects.filter(o => o.cfg.kind === 'zone_node' && o.cfg.herb === item && reachable(o) && o.ready());
  if (nodes.length) return closest(scene, nodes);
  if (item === 'coins' || item === 'rune_dust' || item === 'xp') {
    return closest(scene, scene.enemies.filter(e => e.cfg.kind === 'zone_group' && !e.veteran && reachable(e)));
  }
  return null;
}

// Наличие цели не зависит от того, успела ли её картинка загрузиться. Ищем ближайший
// из подходящих пучков; распахнувшиеся ворота инея пропускаем ещё до анимации таяния.
function currentTarget(scene, services, goal) {
  if (goal.item) return source(scene, services, goal.item)?.id;
  if (goal.target) return goal.target;
  const ids = STEP_GUIDE[goal.stepId]?.targets || [];
  if (goal.stepId === 'p8_herbs') {
    const herb = closest(scene, scene.objects.filter(o => ids.includes(o.id) && o.isAvailable()));
    if (herb) return herb.id;
  }
  return ids.find(id => {
    if (scene.targetDone(id)) return false;
    return !id.startsWith('frost_') || !scene.objects.find(o => o.id === id)?.open();
  });
}

function touchLabel(goal, o) {
  if (goal.item) return o.frosty?.() ? 'Оттаять' : 'Собрать';
  if (goal.target === 'house_cauldron') return 'Котёл';
  if (goal.stepId.endsWith('_open')) return 'Спросить';
  if (goal.stepId.endsWith('_ritual')) return 'Ритуал';
  if (goal.brewAction) return goal.brewAction;
  return TOUCH[goal.stepId] || 'Изучить';
}

export function worldObjective(scene, services) {
  if (!scene.player || !scene.objects || !services.game) return null;
  const step = services.quests.currentStep().id;
  const pin = personalGoal(services.game);
  // Нет доступного источника — закладка остаётся в журнале, но не уводит от сюжета.
  const pinnedId = pin?.enabled && !pin.tab && currentTarget(scene, services, pin);
  const goal = (pinnedId || (pin?.enabled && pin.tab)) ? { ...pin, stepId: step } : chapterFocus(services.game, step);
  if (!goal) return null;
  if (goal.tab) return goal;
  if (!goal.personal && step === 'end') return { ...goal, action: 'Отряд', tab: 'familiars' };
  if (!goal.personal && step.endsWith('_verdict')) return { ...goal, action: 'Дела', tab: 'cases' };

  const id = pinnedId || currentTarget(scene, services, goal);
  if (!id) {
    if (goal.item) return { ...goal, why: 'Где искать: Книга → Ещё → Травник.', action: 'Травник', tab: 'herbal' };
    return { ...goal, action: '' };
  }
  const o = scene.objects.find(o => o.id === id) || scene.enemies.find(e => e.id === id);
  const target = { ...goal, id, action: 'Путь' };
  if (!o) return target;
  if (!goal.personal && o.cfg.kind === 'zone_group') target.why = 'Победи кошмар и забери добычу.';
  const d = distance(scene, o);
  if (o.veiled && d <= SIGHT.radius) {
    const wait = Math.ceil(((scene.sightReadyAt || 0) - scene.time.now) / 1000);
    if (wait > 0) return { ...target, action: '', why: 'Взгляд восстановится через ' + wait + ' с.' };
    return { ...target, action: 'Взгляд', why: 'Нажми «Взгляд», чтобы увидеть след.' };
  }
  if (!goal.personal && step === 'p5_seal' && !o.veiled) Object.assign(target, { title: 'Осмотри печать на пороге', why: 'На ней отпечаток крыла.' });
  if (o.cfg.kind === 'zone_clue' && !o.veiled) target.why = 'Теперь подойди и изучи улику.';
  if (d > o.radius || o.veiled) return target;
  if (o.cfg.kind === 'zone_guard' || o.cfg.kind === 'zone_group') {
    if (o.isAvailable()) return { ...target, action: 'В бой' };
    return { ...target, why: 'Подойди ближе, чтобы начать бой.', action: '' };
  }
  if (!goal.personal && step === 'p8_brew' && o.busy) return { ...target, action: '', why: 'Над котлом закружился пар…' };
  if (!o.isAvailable()) return { ...target, action: '' };
  if (!goal.personal && step === 'p3_badger') Object.assign(target, { title: 'Освободи Барсука', why: 'Нажми «Огонь», чтобы сжечь шипы.' });
  return { ...target, action: touchLabel(goal, o) };
}

export function followObjective(scene, services, pressed) {
  if (!scene.canAct()) return { ok: false, text: '' };
  const goal = worldObjective(scene, services);
  if (!goal?.action) return { ok: false, text: goal?.why || '' };
  if (goal.tab) {
    scene.registry.get('ui').openBook(goal.tab);
    return { ok: true };
  }
  const { id, action, stepId } = goal;
  // Если за время нажатия цель/дистанция изменилась, «Путь» остаётся только подсказкой.
  if (pressed === 'Путь' || action === 'Путь') {
    if (action !== 'Путь') {
      scene.pulseTarget(id);
      return { ok: false, text: 'Ты на месте. Нажми «' + action + '».' };
    }
    const result = scene.showPath('main:' + stepId, id);
    if (result.ok && goal.personal) scene.path.pin = services.game.data.personalGoal;
    return result;
  }
  if (pressed && pressed !== action) return { ok: false, text: '' };
  if (action === 'Взгляд') {
    scene.castSight();
    scene.pulseTarget(id);
    return { ok: true };
  }
  const o = scene.objects.find(o => o.id === id) || scene.enemies.find(e => e.id === id);
  if (!o?.isAvailable() || distance(scene, o) > o.radius) return { ok: false, text: 'Нужно подойти ближе.' };
  scene.player.stop();
  scene.interaction.setFocus(o);
  return { ok: scene.interaction.act(action === 'Огонь' ? 'fire' : null) };
}

// Из той же навигационной сетки, по которой герой проходит заборы и мебель.
// Не запускаем поиск пути каждый кадр и не создаём новых спрайтов на каждый шаг.
export function updateFootprints(scene, id, pos) {
  const ink = scene.guideTrail;
  const last = scene.trailMemo;
  if (!pos) {
    if (last) ink.clear();
    scene.trailMemo = null;
    return;
  }
  const p = scene.player;
  if (last?.id === id && scene.time.now < last.until && Math.hypot(p.x - last.x, p.y - last.y) < 80) return;
  scene.trailMemo = { id, x: p.x, y: p.y, until: scene.time.now + 900 };
  ink.clear();
  const goal = scene.objects.find(o => o.id === id)?.cfg.approach || pos;
  const points = scene.planPath(goal.x, goal.y)?.points;
  if (!points?.length) return;
  let from = p, drawn = 0, stride = 48;
  for (const to of points) {
    const x = to.x - from.x, y = to.y - from.y, len = Math.hypot(x, y);
    while (stride < len) {
      const px = from.x + x * stride / len, py = from.y + y * stride / len;
      ink.fillStyle(0x362108, 0.68).fillCircle(px, py + 1, 7);
      ink.fillStyle(0xf7c45e, 0.96).fillCircle(px, py, 5.3);
      ink.fillStyle(0xfff6cf, 1).fillCircle(px, py, 2.8);
      if (++drawn === 26) return;
      stride += 38;
    }
    stride -= len;
    from = to;
  }
}
