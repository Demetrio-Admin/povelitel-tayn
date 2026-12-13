/**
 * src/next/game/journal.js — журнал новой версии (этап 4; дизайн объединённой игры, раздел 11).
 *
 * Цель на экране не висит: при смене цели — короткое уведомление, а всё остальное — в Книге → «Журнал».
 * У каждой цели одна строка «что делаем и зачем», под «Подробнее» — полный текст (что нужно, где взять, советы),
 * кнопка «Показать путь» включает в мире стрелку к цели. Если игрок стоит без дела, игра его не подталкивает:
 * прежние подсказки «если застряли» теперь живут здесь, под «Подробнее».
 *
 * Без Phaser и DOM: читает сюжет мира (QuestFlags, GuidanceSystem) и поручения жителей (QuestLog) и отдаёт карточки.
 * До пролога и Поляны 1 из прототипа (этап 8) цели — прежнего леса основной игры.
 */
import { SIDE_QUESTS } from '../config/quests.js';
import { NPCS } from '../config/npcs.js';
import { STEP_WHY } from '../config/story.js';
import { STEP_GUIDE, RESOURCE_WHERE } from '../config/guidance.js';
import { RECIPES } from '../config/recipes.js';
import { STORY_ITEMS } from '../config/storyItems.js';
import { availableDetours } from '../config/chapter1.trail.js';
import { YASNA_LETTER, MIRRA_SCROLL, millAfterword } from '../config/chapter1.finale.js';
import { PROLOGUE_LINES } from '../config/prologue.js';
import { HEARTS } from '../config/chapter1.magic.js';
import { STORY_CASES, lineFor } from './systems/story.js';
import { chapterFocus, growthLesson } from '../config/chapter1.guide.js';
import { itemInfo } from '../config/items.js';
import { ITEMS } from '../config/balance.progression.js';

/** «2/3» → { have, need } или null. */
export function parseProgress(p) {
  const m = /^(\d+)\s*\/\s*(\d+)$/.exec(String(p ?? '').trim());
  return m ? { have: Number(m[1]), need: Number(m[2]) } : null;
}

/** Что нужно для шага сюжета: состав рецепта или предмет, который надо применить. [{ item, name, icon, have, need, where }] */
export function stepNeeds(step, state) {
  if (step?.craft && RECIPES[step.craft]) {
    const r = RECIPES[step.craft];
    return Object.entries(r.needs).map(([item, need]) => ({
      item, name: ITEMS[item]?.name || item, icon: ITEMS[item]?.icon || 'icon_shard',
      have: state.item(item), need, where: RESOURCE_WHERE[item] || 'в лесу',
    }));
  }
  if (step?.use) {
    return [{ item: step.use, name: STORY_ITEMS[step.use]?.name || step.use, icon: STORY_ITEMS[step.use]?.icon || 'icon_shard',
      have: state.item(step.use) > 0 ? 1 : 0, need: 1, where: 'сварите в котле', story: true }];
  }
  return [];
}

/** Главная цель (сюжет мира). */
export function mainGoal({ quests, guidance, state }) {
  const o = guidance.objective();
  const step = quests.currentStep();
  const progress = parseProgress(o.progress);
  const needs = stepNeeds(step, state);
  const recipe = step?.craft ? RECIPES[step.craft] : null;
  // Советы шага — прежние подсказки «если застряли»; нехватка ресурсов показана строками «что нужно»
  const tips = (STEP_GUIDE[o.stepId]?.hints || []).filter(Boolean);
  return {
    id: `main:${o.stepId}`, kind: 'main', stepId: o.stepId,
    title: o.text, progress, progressText: progress ? `${progress.have}/${progress.need}` : (o.progress || ''),
    line: STEP_WHY[o.stepId] || '',
    needs, craftedIn: recipe ? (recipe.where || 'котёл') : '', craftResult: recipe ? (STORY_ITEMS[recipe.result]?.name || recipe.result) : '',
    tips, path: (STEP_GUIDE[o.stepId]?.targets || []).length > 0,
  };
}

/** Поручение жителя в работе. */
function sideGoal(log, id) {
  const q = SIDE_QUESTS[id];
  const ready = log.status(id) === 'ready';
  const npc = NPCS[q.giver];
  const who = npc?.name || '';
  return {
    id: `side:${id}`, kind: 'side', quest: id, title: q.title, giver: q.giver, giverName: who, place: q.place || '',
    ready,
    line: ready ? `Готово — вернись к заказчику: ${who}${q.place ? ` (${q.place})` : ''}.` : firstSentence(q.summary),
    summary: q.summary || '',
    objectives: log.objectives(id),
    reward: log.rewardLines(id),
    path: true,
  };
}

const firstSentence = (s) => {
  const m = /^(.+?[.!?…])(\s|$)/.exec(String(s || '').trim());
  return m ? m[1] : String(s || '');
};

// Улики, найденные в обход маршрута, не пропадают. Отдельная кнопка ведёт к делу
// прямо из журнала. Поход за запасами может предшествовать варке или следовать за ней.
export function chapterGoal(goal, game) {
  if (!game?.prologueDone) return goal;
  const no = ['p7_well', 'roots'].includes(goal.stepId) ? '1' : /^g([1-4])_/.exec(goal.stepId)?.[1];
  const c = STORY_CASES.find(c => c.no === Number(no));
  if (!c) return goal;
  const found = game.caseCluesOf(c.id).filter(x => x.found).length;
  const result = { ...goal, caseId: c.id, caseLabel: game.caseOpened(c.id) ? `Улики · ${found}/${c.clues.length}` : '' };
  if (!c.potion || goal.stepId !== `g${no}_close`) return result;
  const pot = game.cfg.potions[c.potion];
  if (!pot) return result;
  if (game.itemQty(c.potion) > 0) {
    return { ...result, line: `«${pot.name}» уже в сумке.`, tips: [] };
  }
  const needs = Object.entries(pot.ingredients).map(([item, need]) => {
    const info = itemInfo(item);
    return { item, need, name: info.name, icon: info.icon, have: game.itemQty(item), where: info.hint };
  });
  return { ...result, title: `Для дела: ${pot.name}`, line: goal.title,
    needs, craftedIn: `котёл Хижины · ${pot.coins} монет`, craftResult: pot.name,
    path: true, pathId: 'grow:house_cauldron', pathLabel: 'К котлу' };
}

/** Сохранившийся след, а не новая валюта или независимая цепочка флагов. */
export function chapterNotes(game) {
  const glass = game?.data?.story?.seenLines?.yasna_glass
    ? [{ title: 'Почерк Ясны на стекле', lines: [PROLOGUE_LINES.yasnaNote] }] : [];
  if (!game?.prologueDone) return glass;
  const ws = game.data.worldState;
  const notes = [];
  if (game.chapterOneDone) notes.push({ title: MIRRA_SCROLL.title, lines: [...MIRRA_SCROLL.text.map(t => lineFor(t, game.data.heroGender)), MIRRA_SCROLL.sign] });
  if (game.storyFlag('yasna_letter')) notes.push({ title: YASNA_LETTER.title, lines: [YASNA_LETTER.text, YASNA_LETTER.sign] });
  notes.push(...glass);
  const echoes = (ws.awakenedGlades || []).map(id => HEARTS[id]?.echo).filter(Boolean);
  if (ws.chapterChoice && ws.awakenedGlades?.includes('glade_4')) echoes.push(millAfterword(ws.chapterChoice));
  if (echoes.length) notes.push({ title: 'По следу мотылька', lines: echoes });
  return notes;
}

/** Весь журнал: главная цель, поручения в работе, что можно взять, сколько сделано. */
export function journalView({ quests, guidance, log, state, game }) {
  const main = chapterGoal(mainGoal({ quests, guidance, state }), game);
  const goal = game && chapterFocus(game, main.stepId);
  if (goal) {
    main.title = goal.title;
    if (goal.stepId === 'p8_herbs') main.progressText = ''; // счёт уже в названии, полоска остаётся
    main.line = goal.why;
    if (goal.item) main.pathLabel = 'Найти';
    if (main.stepId.endsWith('_guard')) main.tips = [growthLesson(game), ...main.tips];
  }
  return {
    main,
    detours: availableDetours(game).filter(d => d.id !== 'g1_cocoon' || state.hasEvent('fire_gate_open')),
    notes: chapterNotes(game),
    side: log.active().map((id) => sideGoal(log, id)),
    available: (game && !game.prologueDone && !state.hasEvent('chapter_1_complete') ? [] : log.available()).map((id) => ({ id, title: SIDE_QUESTS[id].title, giverName: NPCS[SIDE_QUESTS[id].giver]?.name || '', place: SIDE_QUESTS[id].place || '' })),
    done: log.done().map((id) => SIDE_QUESTS[id].title),
  };
}

/**
 * Куда вести «Показать путь» для поручения: готово — к заказчику; иначе к первой невыполненной цели
 * (враг — к нему, предмет — к ближайшему месту, где он растёт или лежит). objects — id объектов мира, которые есть рядом.
 * Возвращает список id по порядку предпочтения (сцена берёт первый, который видит).
 */
export function sideTargets(log, questId, { npcObjects = [], itemSources = () => [] } = {}) {
  const q = SIDE_QUESTS[questId];
  if (!q) return [];
  const giverIds = npcObjects.filter((o) => o.npc === q.giver).map((o) => o.id);
  if (log.status(questId) === 'ready') return giverIds;
  const left = q.objectives.find((o) => !log.objectiveDone(o));
  if (!left) return giverIds;
  if (left.type === 'enemy') return [left.id, ...giverIds];
  if (left.type === 'item') return [...itemSources(left.item), ...giverIds];
  return giverIds;
}

/**
 * Голос журнала — кот Варфоломей: одна строка сверху страницы, по состоянию журнала. mood — портрет portrait_cat_keeper_<mood>.
 * seed меняет строку, чтобы кот не повторялся каждый раз.
 */
export const CAT_JOURNAL = {
  ready: [
    { text: 'Кто-то ждёт награду. Не меня, к сожалению. Сходи, отдай.', mood: 'proud' },
    { text: 'Поручение выполнено. Заказчик ещё не знает. Исправь это.', mood: 'laugh' },
  ],
  needs: [
    { text: 'Котёл не варит из воздуха. Я проверял.', mood: 'grumpy' },
    { text: 'Сначала собери, потом вари. Так делала Ясна. И я — мысленно.', mood: 'proud' },
  ],
  plain: [
    { text: 'Цель одна, дорог много. Нажми «Показать путь», если заблудишься.', mood: 'proud' },
    { text: 'Я записал всё, что важно. Остальное — твои заботы.', mood: 'grumpy' },
    { text: 'Ясна вела журнал аккуратнее. Но и ты ничего.', mood: 'laugh' },
  ],
};

export function catJournalLine(view, seed = 0) {
  const pool = view.side.some((g) => g.ready) ? CAT_JOURNAL.ready
    : view.main.needs.some((n) => n.have < n.need) ? CAT_JOURNAL.needs : CAT_JOURNAL.plain;
  return pool[Math.abs(seed) % pool.length];
}

/** Реплики кота к уведомлению «Новая цель» — коротко и по очереди. */
export const CAT_NEW_GOAL = [
  'Новая цель. Я бы сделал сам, но лапки.',
  'Новая цель. В журнале всё записано.',
  'Новая цель. Не благодари.',
];
