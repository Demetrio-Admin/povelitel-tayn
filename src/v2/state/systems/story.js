/**
 * src/v2/state/systems/story.js — этап 5 «Пролог и Поляна 1 по сюжету» (дизайн v3.3, 8.0–8.1, 14.1, 18.1).
 *
 * Движок сцен: шаги главы из config/chapter1/story.json, у каждого — условие done, цель для «Что дальше»,
 * место (scene/focus) для кольца обучения и реплики в двух формах героя. Флаги ставятся только действиями
 * игрока (список разрешённых — story.flags). Сюда же — Лунный колодец пролога (выбор из трёх),
 * первая варка по шагам, улики дела пекаря и выбор виновника, ритуал у Сердца поляны.
 * Методы подмешиваются в GameStateStore.
 */

import storyConfig from '../../../../config/chapter1/story.json' with { type: 'json' };

export const STORY = storyConfig;

/** Строка реплики для героя: { witch, warlock } или «{ведьма|колдун}» внутри строки. */
export function lineFor(text, gender = 'witch') {
  if (text && typeof text === 'object') return text[gender] || text.witch || '';
  return String(text || '').replace(/\{([^|{}]*)\|([^|{}]*)\}/g, (_, w, m) => (gender === 'warlock' ? m : w));
}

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
    if (c.onboarding != null) return d.onboardingStep >= c.onboarding;
    if (c.flag) return this.storyFlag(c.flag);
    if (c.clue) return this.story.clues.includes(c.clue);
    if (c.unit) return !!d.units[c.unit]?.unlocked;
    if (c.guard) return Object.values(d.worldState.defeatedGuards || {}).some((g) => g?.[c.guard]);
    if (c.case) return d.casesCompleted.includes(c.case);
    return false;
  }

  /** Текущий шаг главы (первый незакрытый) или null, когда сюжет Поляны 1 пройден. */
  get storyStep() {
    return storyConfig.steps.find((st) => !this._stepDone(st)) || null;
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

  // --- П7: Лунный колодец, выбор одного из трёх редких ---

  revealWell() {
    if (!this.storyFlag('hero_picked')) return { ok: false, reason: 'order' };
    return this.setStoryFlag('well_revealed');
  }

  chooseWellFamiliar(familiarId) {
    if (!this.storyFlag('well_revealed')) return { ok: false, reason: 'well_hidden' };
    if (this.storyFlag('well_chosen')) return { ok: false, reason: 'already' };
    if (!storyConfig.well.choices.includes(familiarId)) return { ok: false, reason: 'bad_choice' };
    this.unlockFamiliar(familiarId);
    this.data.squadFamiliarCap = Math.max(2, this.data.squadFamiliarCap);
    if (!this.data.squadSlots.includes(familiarId)) this.data.squadSlots.push(familiarId);
    this.data.habitChecklist.firstSummon = true;
    // Первый призыв Колодца уже случился (выбор из трёх): дальше обычные шансы
    this.data.altars.lunarPulls = Math.max(1, this.data.altars.lunarPulls || 0);
    this.story.wellPick = familiarId;
    this.setStoryFlag('well_chosen');
    return { ok: true, familiarId };
  }

  // --- П8: первая варка в 6 шагов ---

  /** Шаг варки: book → herb_1 → herb_2 → cauldron → herbs_in → stirred → done (порядок строгий). */
  brewStep(step) {
    const order = ['book_opened', 'brew_herb_1', 'brew_herb_2', 'brew_cauldron', 'brew_herbs_in', 'brew_stirred', 'brew_done'];
    const idx = order.indexOf(step);
    if (idx < 0) return { ok: false, reason: 'unknown_step' };
    if (!this.storyFlag('well_chosen')) return { ok: false, reason: 'order' };
    if (idx > 0 && !this.storyFlag(order[idx - 1])) return { ok: false, reason: 'order' };
    if (this.storyFlag(step)) return { ok: false, reason: 'already' };
    if (step === 'brew_herb_1' || step === 'brew_herb_2') this.addItem('lunar_herb', 1);
    if (step === 'brew_herbs_in') this.addItem('lunar_herb', -2);
    if (step === 'brew_done') {
      this.addItem(storyConfig.brew.potion, 1);
      this.data.habitChecklist.firstCauldron = true;
    }
    return this.setStoryFlag(step);
  }

  /** П9: Тихон стучит в калитку — пролог пройден, открывается деревня. */
  answerGate() {
    if (!this.storyFlag('brew_done')) return { ok: false, reason: 'order' };
    const r = this.setStoryFlag('tikhon_knocked');
    if (r.ok) {
      const ws = this.data.worldState;
      if (!ws.gladesUnlocked.includes('glade_1')) ws.gladesUnlocked.push('glade_1');
    }
    return r;
  }

  // --- Дело пекаря: улики и выбор виновника ---

  collectClue(clueId) {
    if (!storyConfig.clues[clueId]) return { ok: false, reason: 'unknown' };
    if (this.story.clues.includes(clueId)) return { ok: false, reason: 'already' };
    if (!this.prologueDone) return { ok: false, reason: 'order' };
    this.story.clues.push(clueId);
    const seal = storyConfig.clues[clueId].seal;
    if (seal && !this.data.worldState.alienSealsFound.includes(seal)) this.data.worldState.alienSealsFound.push(seal);
    this._emit('story_clue', { clueId });
    return { ok: true, clueId, count: this.story.clues.length, total: storyConfig.case.clues.length };
  }

  get caseClues() {
    return storyConfig.case.clues.map((id) => ({ id, ...storyConfig.clues[id], found: this.story.clues.includes(id) }));
  }

  /** Выбор виновника: доступен, когда найдены все три улики. Неверный ответ — реплика кота, можно ещё раз. */
  chooseSuspect(suspectId) {
    const s = storyConfig.case.suspects.find((x) => x.id === suspectId);
    if (!s) return { ok: false, reason: 'unknown' };
    if (this.storyFlag('verdict_done')) return { ok: false, reason: 'already' };
    if (!storyConfig.case.clues.every((c) => this.story.clues.includes(c))) return { ok: false, reason: 'clues' };
    if (!s.correct) return { ok: true, correct: false, line: s.line };
    this.story.verdict = suspectId;
    this.setStoryFlag('verdict_done');
    return { ok: true, correct: true, line: s.line };
  }

  /** Печь Тихона: уголёк Терновницы и верный виновник закрывают дело. */
  lightBakerOven() {
    const caseId = storyConfig.case.id;
    if (this.data.casesCompleted.includes(caseId)) return { ok: false, reason: 'completed' };
    if (!this.storyFlag('verdict_done')) return { ok: false, reason: 'verdict' };
    if (this.itemQty(storyConfig.case.ember) < 1) return { ok: false, reason: 'ember' };
    const r = this.completeCase(caseId);
    if (r.ok) this.addItem(storyConfig.case.ember, -1);
    return r;
  }

  // --- Поляна 1: кокон, ритуал ---

  /** Кокон в зоне 1А: Отвар тепла освобождает Спорика. */
  freeCocoon(zoneId, familiarId) {
    if (this.data.units[familiarId]?.unlocked) return { ok: false, reason: 'freed' };
    const pot = storyConfig.brew.potion;
    if (this.itemQty(pot) < 1) return { ok: false, reason: 'need_potion' };
    this.addItem(pot, -1);
    this.unlockFamiliar(familiarId);
    this.data.squadFamiliarCap = Math.max(3, this.data.squadFamiliarCap);
    if (!this.data.squadSlots.includes(familiarId) && this.data.squadSlots.length < this.data.squadFamiliarCap) {
      this.data.squadSlots.push(familiarId);
    }
    this._emit('cocoon', { zoneId, familiarId });
    return { ok: true, familiarId };
  }

  /** Ритуал пробуждения у Сердца поляны: только после победы над стражем. */
  awakenGladeRitual(gladeId) {
    const ws = this.data.worldState;
    if (!ws.masteredGlades.includes(gladeId)) return { ok: false, reason: 'guard' };
    ws.awakenedGlades ||= [];
    if (ws.awakenedGlades.includes(gladeId)) return { ok: false, reason: 'already' };
    ws.awakenedGlades.push(gladeId);
    if (gladeId === 'glade_1') this.setStoryFlag('ritual_done');
    this._emit('glade_awakened', { gladeId });
    return { ok: true };
  }
}
