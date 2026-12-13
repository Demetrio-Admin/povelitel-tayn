/**
 * src/next/game/systems/story.js — сюжет главы 1 «Иней»: пролог и Поляна 1 (этап 8), поляны 2–4 и финал (этап 11).
 *
 * Движок сцен: шаги главы из config/chapter1/story.json, у каждого — условие done, цель для «Что дальше»,
 * место (scene/focus) для кольца обучения и реплики в двух формах героя. Флаги ставятся только действиями
 * игрока (список разрешённых — story.flags). Сюда же — Лунный колодец пролога (выбор из трёх),
 * первая варка по шагам, улики дела пекаря и выбор виновника, ритуал у Сердца поляны.
 * Этап 11: дела 2–4 открывают жители деревни (или первая найденная улика), камень у гриба-великана и плита на опушке
 * поднимаются Телекинезом, у колеса мельницы — письмо Ясны, после дела №4 — свиток Мирры (глава 1 пройдена).
 * Методы подмешиваются в GameStateStore.
 */

import storyConfig from '../../../../config/chapter1/story.json' with { type: 'json' };
import { YASNA_LETTER } from '../../config/chapter1.finale.js';
import { CHAPTER_ROUTE, scrollReady } from '../../config/chapter1.trail.js';
import { xpToNext } from './familiars.js';
import { HUB_REVEALS } from '../../config/hub.js';
import { brewHasHerbs } from '../../config/prologue.js';

export const STORY = storyConfig;

/** Все дела главы с уликами и подозреваемыми: дело пекаря (этап 5) и дела 2–4 (этап 8). */
function chapterCase(c) {
  // У отражения доказана только одна ложь. Две другие реплики не должны противоречить уликам.
  if (c.id !== 'case_lying_miller_hand') return c;
  const testimony = {
    shore: { label: '«Сейчас лодка у берега»', line: 'Так и есть. Узел мокрый, но лодка сейчас у берега.' },
    summer: { label: '«На ветке была мука»', line: 'Ветка и вправду в золотой пыли. А кто гребёт в ночном отражении?' },
  };
  return { ...c, suspects: c.suspects.map(s => ({ ...s, ...testimony[s.id] })) };
}
export const STORY_CASES = [
  { ...storyConfig.case, no: 1, title: 'Погасший очаг пекаря', glade: 'glade_1', ask: 'Кто унёс огонь из пекарни?', verdictFlag: 'verdict_done',
    suspects: storyConfig.case.suspects.map(s => ({ ...s, line: {
      draft: 'Сквозняк не оставляет следов в саже. А кирпичи в печи всё ещё горячие.',
      mitya: 'Пятки и правда детские. Только Митя бежал домой. А кто свернул в чащу?',
      shadow: 'Тень шла за Митей до опушки. А потом унесла огонь в чащу, к Терновнице.',
    }[s.id] || s.line })) },
  ...(storyConfig.moreCases || []).map(chapterCase),
];
export const caseById = (id) => STORY_CASES.find((c) => c.id === id) || null;
export const caseOfClue = (clueId) => STORY_CASES.find((c) => c.clues.includes(clueId)) || null;
export const verdictFlagOf = (c) => c.verdictFlag || `verdict_${c.id}`;
/** Этап 11: дело 2–4 открыто — житель рассказал о беде (или найдена первая улика). */
export const caseOpenFlag = (c) => `case_${c.no}_opened`;

/** Этап 11: камни, которые поднимает Телекинез: камень у Сердца Грибной тропы и плита на опушке (с тайником). */
export const STORY_SLABS = {
  g2c_stone: { flag: 'g2_stone_lifted', after: 'guard_2' },
  g1_slab: { flag: 'slab_glade_1', reward: { rune_dust: 8, sapphires: 15, amber_resin: 2 } },
};

/** Строка реплики для героя: { witch, warlock } или «{ведьма|колдун}» внутри строки. */
export function lineFor(text, gender = 'witch') {
  if (text && typeof text === 'object') return text[gender] || text.witch || '';
  return String(text || '').replace(/\{([^|{}]*)\|([^|{}]*)\}/g, (_, w, m) => (gender === 'warlock' ? m : w));
}

// Только первые находки по делу пекаря. Старые находки уже стоят в журнале,
// поэтому загрузка, повторный осмотр и обратный порядок не дают опыт дважды.
const HEARTH_XP = { clue_frost_in_oven: 10, clue_seal_stone: 20, clue_thorns_soot: 20, rescue: 20 };

export class StorySystem {
  get story() {
    const d = this.data;
    d.story ||= { flags: {}, clues: [], verdict: null, seenLines: {} };
    d.story.flags ||= {};
    d.story.clues ||= [];
    d.story.seenLines ||= {};
    return d.story;
  }

  storyFlag(flag) {
    return !!this.story.flags[flag];
  }

  /** Ставит флаг сюжета. Неизвестные флаги отклоняются (их не может прислать экран). */
  setStoryFlag(flag) {
    if (!storyConfig.flags.includes(flag)) return { ok: false, reason: 'unknown_flag' };
    if (this.story.flags[flag]) return { ok: false, reason: 'already' };
    this.story.flags[flag] = true;
    this._emit('story_flag', { flag });
    return { ok: true };
  }

  _stepDone(step) {
    const c = step.done || {};
    const d = this.data;
    if (c.power) return this.prologueDone || this.powerLevel(c.power) >= c.level;
    if (step.id === 'p8_herbs') return brewHasHerbs(this);
    if (c.onboarding != null) return d.onboardingStep >= c.onboarding;
    if (c.flag) return this.storyFlag(c.flag);
    if (c.clue) return this.story.clues.includes(c.clue);
    if (step.id === 'g1_cocoon') return this.hedgehogRescued;
    if (c.unit) return !!d.units[c.unit]?.unlocked;
    // Как у ZoneEnemy.present: старые сохранения иногда помнят только освоенную поляну.
    if (c.guard === 'guard_1') return !!d.worldState.defeatedGuards?.glade_1?.guard_1 || d.worldState.masteredGlades.includes('glade_1');
    if (c.guard) return Object.values(d.worldState.defeatedGuards || {}).some((g) => g?.[c.guard]);
    if (c.case) return d.casesCompleted.includes(c.case);
    if (c.millChoice) return !!d.worldState.chapterChoice;
    if (c.secret) return !!d.worldState.openedSecrets?.[c.secret];
    return false;
  }

  /** Текущий шаг главы (первый незакрытый) тайники идут отдельной дорожкой журнала. */
  get storyStep() {
    return this.chapterOneDone ? null : CHAPTER_ROUTE.find((st) => !this._stepDone(st)) || null;
  }

  /** Пролог (П1–П9) пройден: Тихон постучал в калитку. */
  get prologueDone() {
    return this.storyFlag('tikhon_knocked');
  }

  /** Строка шага для текущего героя. */
  storyLine(line) {
    const sp = storyConfig.speakers[line.who] || storyConfig.speakers.cat;
    return { speaker: sp.name, portrait: sp.portrait, text: lineFor(line.text, this.data.heroGender) };
  }

  /** Реплика показывается один раз за игру: true, если её ещё не видели (и отмечает как увиденную). */
  takeStoryLine(id) {
    if (this.story.seenLines[id]) return false;
    this.story.seenLines[id] = true;
    this.save?.();
    return true;
  }

  // --- П6: выбор героя ---

  pickHeroStory(gender) {
    this.chooseHero(gender);
    if (this.data.onboardingStep < 4) this.data.onboardingStep = 4;
    this.data.worldState.currentLocation = 'hub';
    this.setStoryFlag('hero_picked');
    return { ok: true };
  }

  /**
   * Новая версия, этап 8: героя выбирают в меню (там же создаётся профиль) — пролог в мире только запоминает форму героя
   * и закрывает шаг «Кем ты будешь?», не трогая шаги крыльца (onboardingStep). Повтор ничего не меняет.
   */
  beginStory(gender) {
    if (gender === 'witch' || gender === 'warlock') this.chooseHero(gender);
    else this.data.heroChosen = true;
    if (this.storyFlag('hero_picked')) return { ok: true, already: true };
    return this.setStoryFlag('hero_picked');
  }

  // --- П7: Лунный колодец, выбор одного из трёх редких ---

  revealWell() {
    if (!this.storyFlag('hero_picked') || !HUB_REVEALS.well.when(this)) return { ok: false, reason: 'order' };
    return this.setStoryFlag('well_revealed');
  }

  chooseWellFamiliar(familiarId) {
    if (!HUB_REVEALS.well.when(this) || !this.storyFlag('well_revealed')) return { ok: false, reason: 'well_hidden' };
    if (this.storyFlag('well_chosen')) return { ok: false, reason: 'already' };
    if (!storyConfig.well.choices.includes(familiarId)) return { ok: false, reason: 'bad_choice' };
    this.unlockFamiliar(familiarId);
    this.data.squadFamiliarCap = Math.max(2, this.data.squadFamiliarCap);
    if (!this.data.squadSlots.includes(familiarId) && this.data.squadSlots.length < this.data.squadFamiliarCap) this.data.squadSlots.push(familiarId);
    this.data.habitChecklist.firstSummon = true;
    // Первый призыв Колодца уже случился (выбор из трёх): дальше обычные шансы
    this.data.altars.lunarPulls = Math.max(1, this.data.altars.lunarPulls || 0);
    this.story.wellPick = familiarId;
    this.setStoryFlag('well_chosen');
    return { ok: true, familiarId };
  }

  // П8. Прежние шаги сохраняются, сбор у забора нужен только при нехватке трав.

  brewStep(step) {
    const order = ['book_opened', 'brew_herb_1', 'brew_herb_2', 'brew_cauldron', 'brew_herbs_in', 'brew_stirred', 'brew_done'];
    const idx = order.indexOf(step);
    if (idx < 0) return { ok: false, reason: 'unknown_step' };
    if (this.data.onboardingStep < 3 && !this.storyFlag('well_chosen') && !this.storyFlag('book_opened')) return { ok: false, reason: 'order' };
    // Если обе травы выбросили или потратили, у забора снова можно собрать ровно недостающее.
    const refill = step === 'brew_herb_2' && this.storyFlag(step) && !brewHasHerbs(this);
    if (this.storyFlag(step) && !refill) return { ok: false, reason: 'already' };
    const previous = step === 'brew_cauldron' ? 'book_opened' : order[idx - 1];
    if (previous && !this.storyFlag(previous)) return { ok: false, reason: 'order' };
    if (step === 'brew_herb_1' || step === 'brew_herb_2') {
      if (brewHasHerbs(this)) return { ok: false, reason: 'enough' };
      this.addItem('lunar_herb', 1);
      if (refill) { this._emit('change'); return { ok: true }; }
    }
    if ((step === 'brew_cauldron' || step === 'brew_herbs_in') && !brewHasHerbs(this)) return { ok: false, reason: 'missing_herbs' };
    if (step === 'brew_herbs_in') this.addItem('lunar_herb', -storyConfig.brew.recipe.lunar_herb);
    if (step === 'brew_done') {
      this.addItem(storyConfig.brew.potion, 1);
      this.data.habitChecklist.firstCauldron = true;
      // Рецепт и награда фиксируются до hero_level: перезагрузка при повышении
      // уровня не выдаст вторую склянку, пыль или опыт.
      this.story.flags.brew_done = true;
      this.finishFirstLesson();
      this._emit('story_flag', { flag: step });
      return { ok: true };
    }
    return this.setStoryFlag(step);
  }

  // Куст: 34 опыта. Печать: 12. Первая варка: ещё 14 и две щепотки пыли.
  // В старом сохранении прямо перед калиткой не было двух последних наград.
  finishFirstLesson() {
    if (!this.storyFlag('brew_done') || this.prologueDone || this.story.firstLesson) return;
    this.story.firstLesson = true;
    this.addItem('rune_dust', 2);
    const missing = this.heroLevel === 1 ? xpToNext(this.cfg, 1) - (this.data.heroXp || 0) : 0;
    this.addHeroXp(Math.max(14, missing));
  }

  // Тайник не является шагом сюжета и не расходует единственный отвар.
  thawYardCache() {
    if (this.story.yardCache) return { ok: false, reason: 'already' };
    if (this.data.onboardingStep < 3 || this.powerLevel('fire') < 2) return { ok: false, reason: 'fire' };
    this.story.yardCache = true;
    const reward = { coins: 25, rune_dust: 1 };
    this.data.coins += reward.coins;
    this.addItem('rune_dust', reward.rune_dust);
    this._emit('world_items', reward);
    return { ok: true, reward };
  }

  /** П9: Тихон стучит в калитку — пролог пройден, открывается деревня. */
  answerGate() {
    if (!this.storyFlag('brew_done')) return { ok: false, reason: 'order' };
    if (this.powerLevel('fire') < 2) return { ok: false, reason: 'fire' };
    const r = this.setStoryFlag('tikhon_knocked');
    if (r.ok) {
      const ws = this.data.worldState;
      if (!ws.gladesUnlocked.includes('glade_1')) ws.gladesUnlocked.push('glade_1');
    }
    return r;
  }

  // --- Дело пекаря: улики и выбор виновника ---

  collectClue(clueId) {
    if (typeof clueId !== 'string' || !Object.hasOwn(storyConfig.clues, clueId)) return { ok: false, reason: 'unknown' };
    if (this.story.clues.includes(clueId)) return { ok: false, reason: 'already' };
    if (!this.prologueDone) return { ok: false, reason: 'order' };
    this.story.clues.push(clueId);
    // этап 11: улика сама открывает своё дело (игрок мог дойти до поляны раньше, чем зашёл к жителю)
    const opener = caseOfClue(clueId);
    if (opener?.no > 1 && !this.storyFlag(caseOpenFlag(opener))) this.setStoryFlag(caseOpenFlag(opener));
    const seal = storyConfig.clues[clueId].seal;
    if (seal && !this.data.worldState.alienSealsFound.includes(seal)) this.data.worldState.alienSealsFound.push(seal);
    const xp = HEARTH_XP[clueId] || 0;
    if (xp) this.addHeroXp(xp);
    this._emit('story_clue', { clueId, xp });
    const c = caseOfClue(clueId);
    const count = c ? c.clues.filter((x) => this.story.clues.includes(x)).length : this.story.clues.length;
    return { ok: true, clueId, xp, count, total: c ? c.clues.length : storyConfig.case.clues.length };
  }

  /** Улики дела (по умолчанию — дело пекаря). */
  caseCluesOf(caseId = storyConfig.case.id) {
    const c = caseById(caseId);
    return (c?.clues || []).map((id) => ({ id, ...storyConfig.clues[id], found: this.story.clues.includes(id) }));
  }

  get caseClues() {
    return this.caseCluesOf(storyConfig.case.id);
  }

  caseVerdict(caseId) {
    const c = caseById(caseId);
    return c ? this.storyFlag(verdictFlagOf(c)) : false;
  }

  /** Выбор виновника: доступен, когда найдены все три улики. Неверный ответ — реплика кота, можно ещё раз. */
  chooseSuspect(suspectId, caseId = storyConfig.case.id) {
    const c = caseById(caseId);
    if (!c) return { ok: false, reason: 'unknown_case' };
    const s = c.suspects.find((x) => x.id === suspectId);
    if (!s) return { ok: false, reason: 'unknown' };
    const flag = verdictFlagOf(c);
    if (this.storyFlag(flag)) return { ok: false, reason: 'already' };
    if (!c.clues.every((x) => this.story.clues.includes(x))) return { ok: false, reason: 'clues' };
    if (!s.correct) return { ok: true, correct: false, line: s.line };
    if (c.id === storyConfig.case.id) this.story.verdict = suspectId;
    else (this.story.verdicts ||= {})[c.id] = suspectId;
    this.setStoryFlag(flag);
    return { ok: true, correct: true, line: s.line };
  }

  /** Дела 2–4 закрываются у жителя в деревне: нужен верный виновник и зелье дела. */
  closeStoryCase(caseId) {
    const c = caseById(caseId);
    if (!c || c.id === storyConfig.case.id) return { ok: false, reason: 'unknown' };
    if (this.data.casesCompleted.includes(c.id)) return { ok: false, reason: 'completed' };
    if (!this.caseVerdict(c.id)) return { ok: false, reason: 'verdict' };
    if (c.potion && this.itemQty(c.potion) < 1) return { ok: false, reason: 'potion', potion: c.potion };
    const r = this.completeCase(c.id);
    if (r.ok) r.line = c.closeLine;
    return r;
  }

  /** И из Книги, и у печи действуют одни проверки. */
  lightBakerOven() {
    return this.completeCase(storyConfig.case.id);
  }

  // --- Этап 11: дела 2–4, Телекинез, письмо Ясны, свиток Мирры ---

  /** Дело открыто (у дела пекаря — всегда, его открывает пролог). */
  caseOpened(caseId) {
    const c = caseById(caseId);
    if (!c) return false;
    return c.no === 1 || this.storyFlag(caseOpenFlag(c)) || this.data.casesCompleted.includes(c.id);
  }

  /** Житель рассказал о беде: дело 2–4 открыто. Дело открывается по порядку — после прошлого. */
  openStoryCase(caseId) {
    const c = caseById(caseId);
    if (!c || c.no < 2) return { ok: false, reason: 'unknown' };
    const prev = STORY_CASES.find((x) => x.no === c.no - 1);
    if (prev && !this.data.casesCompleted.includes(prev.id)) return { ok: false, reason: 'order' };
    const r = this.setStoryFlag(caseOpenFlag(c));
    return r.ok ? { ok: true, caseId: c.id } : r;
  }

  /** Камень поднимается Телекинезом: у Сердца тропы — после Медведя, плита на опушке — с тайником под ней. */
  liftStorySlab(slabId) {
    const sl = STORY_SLABS[slabId];
    if (!sl) return { ok: false, reason: 'unknown' };
    if (this.storyFlag(sl.flag)) return { ok: false, reason: 'already' };
    if (!this.powerLevel?.('telekinesis')) return { ok: false, reason: 'power', power: 'telekinesis' };
    if (sl.after && !Object.values(this.data.worldState.defeatedGuards || {}).some((g) => g?.[sl.after])) return { ok: false, reason: 'guard' };
    const rewards = { ...(sl.reward || {}) };
    for (const [k, v] of Object.entries(rewards)) {
      if (k === 'coins') this.data.coins += v;
      else if (k === 'sapphires') this.data.sapphires += v;
      else this.addItem(k, v);
    }
    this.setStoryFlag(sl.flag);
    return { ok: true, slabId, rewards };
  }

  /** Письмо Ясны у колеса мельницы: лежит там, когда колесо повернули назад (ритуал Поляны 4). */
  readYasnaLetter() {
    if (!this.storyFlag('ritual_glade_4')) return { ok: false, reason: 'order' };
    const r = this.setStoryFlag('yasna_letter');
    return r.ok ? { ok: true, text: YASNA_LETTER.text } : r;
  }

  /** Свиток Мирры: прилетает, когда закрыто последнее дело главы. Глава 1 пройдена. */
  readMirraScroll() {
    if (this.chapterOneDone) return { ok: false, reason: 'already' };
    if (!scrollReady(this)) return { ok: false, reason: 'order' };
    const r = this.setStoryFlag('chapter_done');
    if (r.ok) this._emit('chapter_done', { chapter: 'chapter_1' });
    return r;
  }

  /** Глава 1 «Иней» пройдена (свиток Мирры прочитан). */
  get chapterOneDone() {
    return this.storyFlag('chapter_done');
  }

  // --- Поляны 2–4: фамильяр в янтаре, в отражении, в ледяной клетке (этап 8) ---

  /** Освободить фамильяра сюжетного объекта зоны (story.kind === 'free'). */
  freeZoneFamiliar(zoneId, zoneStory) {
    const st = zoneStory;
    if (!st || st.kind !== 'free') return { ok: false, reason: 'unknown' };
    if (this.data.units[st.familiar]?.unlocked) return { ok: false, reason: 'freed' };
    const req = st.requires || {};
    if (req.spell && !this.data.unlockedSpells.includes(req.spell)) return { ok: false, reason: 'requires', spell: req.spell };
    this.unlockFamiliar(st.familiar);
    if (st.cap) this.data.squadFamiliarCap = Math.max(st.cap, this.data.squadFamiliarCap);
    if (!this.data.squadSlots.includes(st.familiar) && this.data.squadSlots.length < this.data.squadFamiliarCap) {
      this.data.squadSlots.push(st.familiar);
    }
    this._emit('familiar_freed', { zoneId, familiarId: st.familiar });
    return { ok: true, familiarId: st.familiar };
  }

  // --- Поляна 1: кокон, ритуал ---

  // В старых сохранениях спасение и вступление были одним событием.
  get hedgehogRescued() {
    return this.storyFlag('hedgehogRescued') || !!this.data.units.fam_hedgehog?.unlocked;
  }

  /** Второе место — за спасение И победу, в любом порядке. Не снимаем старый отряд. */
  joinRescuedHedgehog() {
    const id = 'fam_hedgehog', d = this.data;
    const won = d.worldState.defeatedGuards?.glade_1?.guard_1 || d.worldState.masteredGlades.includes('glade_1');
    if (!won || d.units[id]?.unlocked || !this.hedgehogRescued || !this.unlockFamiliar(id)) return false;
    d.squadFamiliarCap = Math.max(2, d.squadFamiliarCap);
    if (!d.squadSlots.includes(id) && d.squadSlots.length < d.squadFamiliarCap) d.squadSlots.push(id);
    return true;
  }

  /** Кокон в зоне 1А: Отвар тепла освобождает Спорика, но не снимает чары стража. */
  freeCocoon(zoneId, familiarId) {
    const cocoon = this.zoneDef(zoneId)?.story;
    if (cocoon?.kind !== 'cocoon' || familiarId !== cocoon.familiar) return { ok: false, reason: 'unknown' };
    if (this.hedgehogRescued) return { ok: false, reason: 'freed' };
    const pot = storyConfig.brew.potion;
    if (this.itemQty(pot) < 1) return { ok: false, reason: 'need_potion' };
    this.addItem(pot, -1);
    this.story.flags.hedgehogRescued = true;
    const joined = this.joinRescuedHedgehog();
    const xp = HEARTH_XP.rescue;
    this.addHeroXp(xp);
    this._emit('cocoon', { zoneId, familiarId, joined, xp });
    return { ok: true, familiarId, joined, xp };
  }

  /** Ритуал пробуждения у Сердца поляны: только после победы над стражем. */
  awakenGladeRitual(gladeId) {
    const ws = this.data.worldState;
    if (!ws.masteredGlades.includes(gladeId)) return { ok: false, reason: 'guard' };
    ws.awakenedGlades ||= [];
    if (ws.awakenedGlades.includes(gladeId)) return { ok: false, reason: 'already' };
    // этап 11: к Сердцу Грибной тропы путь открывает камень, поднятый Телекинезом
    if (gladeId === 'glade_2' && !this.storyFlag(STORY_SLABS.g2c_stone.flag)) return { ok: false, reason: 'stone' };
    if (gladeId === 'glade_4' && !ws.chapterChoice) return { ok: false, reason: 'choice' };
    ws.awakenedGlades.push(gladeId);
    if (gladeId === 'glade_1') this.setStoryFlag('ritual_done');
    else this.setStoryFlag(`ritual_${gladeId}`);
    this._emit('glade_awakened', { gladeId });
    return { ok: true };
  }
}
