/**
 * src/v2/state/systems/guide.js — что показывать игроку: открытые места и режимы, строка «Что дальше»,
 * красная точка на портрете (в Книге есть что забрать или улучшить) и подсказки кота.
 *
 * Правило дизайна v3.3 (разделы 15, 18, 19.1): место появляется, когда в нём есть нужда.
 * Амулеты, Звёздный алтарь, отдельный Магазин, срочные акции и три лишних рейтинга спрятаны;
 * их данные остаются в сохранении.
 */

import contentConfig from '../../../../config/content.config.json' with { type: 'json' };

const GLADE_ORDER = ['glade_1', 'glade_2', 'glade_3', 'glade_4'];

/** Куда ведёт касание по шагу сюжета (этап 5). */
function storyAct(step) {
  if (step.scene === 'book') return { type: 'book', tab: step.focus || 'cases' };
  if (step.scene === 'village') return { type: 'travel', loc: 'village' };
  if (step.scene?.startsWith('glade_')) return { type: 'travel', loc: `zone:${step.scene}` };
  return { type: 'travel', loc: 'hub' };
}

export class GuideSystem {
  /** Что видно игроку сейчас. */
  get features() {
    const d = this.data;
    const mastered = d.worldState.masteredGlades;
    const inYard = d.onboardingStep >= 4;
    return {
      // Этап 5: Книга проступает на крыльце на шаге П8, Башня — в отражении Колодца после Поляны 1
      book: this.storyFlag('book_opened'),
      nextGoal: inYard,
      amulets: false,
      starAltar: false,
      starDustShop: false,
      shop: false,
      triggerOffers: false,
      ratings: ['arena'],
      // Круг ведьм — после главы 1 или по «Лучшей победе» 30 (этап 9)
      arena: this.circleOpen,
      tower: mastered.includes('glade_1') && this.ladderOpen('tower'),   // этап 10: шестая ступень лестницы
      moonEnergyPill: false,
    };
  }

  /** Закладки Книги, в которых сейчас что-то есть (закладка появляется вместе с содержимым). */
  get bookTabs() {
    const d = this.data;
    const tabs = ['journal', 'story', 'familiars'];   // новая версия (этап 4): журнал целей — первая закладка Книги
    if (this.prologueDone && contentConfig.noticeBoardCases.some((c) => d.worldState.gladesUnlocked.includes(c.glade))) tabs.push('cases');
    if (this.ladderOpen('requests')) tabs.push('tasks');   // этап 9: задания дня и просьбы — пятая ступень лестницы
    if (this.dreams?.seen?.length || this.dreamCache) tabs.push('dreams');
    tabs.push('herbal');
    if (d.onboardingStep >= 2) tabs.push('bestiary');
    tabs.push('powers', 'settings');   // новая версия (этап 3): «Силы» вместо «Ступеней героя»
    return tabs;
  }

  /** Почему на портрете горит красная точка: { tab: true } для каждой закладки, где есть дело. */
  get bookAlerts() {
    const d = this.data;
    const alerts = {};
    for (const [id, u] of Object.entries(d.units)) {
      if (id === 'hero') continue;
      const need = this.nextStarShardsCost(id);
      if (need != null && u.shards >= need) alerts.familiars = true;
    }
    for (const c of contentConfig.noticeBoardCases) {
      if (d.casesCompleted.includes(c.id) || c.id === 'case_hearth_ember') continue;
      const hasSpell = !c.requiresSpell || d.unlockedSpells.includes(c.requiresSpell);
      const hasPot = !c.requiresPotion || this.itemQty(c.requiresPotion) >= 1;
      if (hasSpell && hasPot && d.worldState.gladesUnlocked.includes(c.glade)) alerts.cases = true;
    }
    if (this.canUpgradeAnyPower) alerts.powers = true;   // этап 3: силу можно поднять
    return alerts;
  }

  get hasBookAlert() {
    return Object.keys(this.bookAlerts).length > 0;
  }

  /**
   * Строка «Что дальше»: одна цель и куда ведёт касание.
   * act: { type: 'travel', loc } · { type: 'book', tab } · { type: 'modal', name, tab }
   */
  get nextGoal() {
    const d = this.data;
    const ws = d.worldState;
    if (d.onboardingStep < 4) return null;
    // Этап 5: пока идёт сюжет Поляны 1, «Что дальше» ведёт по шагам движка сцен
    const step = this.storyStep;
    if (step) {
      // Пролог показывает шаг «N из 9» (П1–П9), Поляна 1 — без счётчика
      const m = /^p(\d)/.exec(step.id);
      return { id: `story:${step.id}`, text: step.goal, act: storyAct(step), progress: m ? { done: Number(m[1]) - 1, total: 9 } : null };
    }
    const now = Date.now();
    if (d.cauldronQueue.some((j) => j.completesAt <= now)) {
      return { id: 'claim_brew', text: 'Зелье готово — забери из Котла', act: { type: 'modal', name: 'cauldron', tab: 'potions' } };
    }
    const alerts = this.bookAlerts;
    if (alerts.familiars) return { id: 'star', text: 'Хватает осколков на новую звезду', act: { type: 'book', tab: 'familiars' } };
    const open = GLADE_ORDER.find((g) => ws.gladesUnlocked.includes(g) && !ws.masteredGlades.includes(g));
    if (open) {
      const title = contentConfig.glades?.[open]?.title || this.cfg.worldAndEnergy.glades.find((g) => g.id === open)?.name || open;
      return { id: `glade:${open}`, text: `Разбуди поляну: ${title}`, act: { type: 'travel', loc: open } };
    }
    if (alerts.cases) return { id: 'cases', text: 'Можно закрыть дело', act: { type: 'book', tab: 'cases' } };
    if (alerts.powers) return { id: 'powers', text: 'Можно поднять силу', act: { type: 'book', tab: 'powers' } };
    if (!this.ladderOpen('tower')) return null;   // этап 10: Башня — шестая ступень лестницы
    const nextFloor = d.maxTowerFloor + 1;
    return { id: 'tower', text: `Башня снов: этаж ${nextFloor}`, act: { type: 'modal', name: 'tower' } };
  }

  /** Реплика кота, который выглядывает из угла, когда игрок стоит без дела. Меняется по кругу. */
  catIdleLine(seed = 0) {
    const lines = contentConfig.catLines?.idle || [];
    if (!lines.length) return null;
    const goal = this.nextGoal;
    const hint = goal ? contentConfig.catLines.hints?.[goal.id.split(':')[0]] : null;
    if (hint && seed % 2 === 0) return { text: hint, mood: 'grumpy' };
    return lines[seed % lines.length];
  }
}
