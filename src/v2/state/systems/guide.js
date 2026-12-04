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

export class GuideSystem {
  /** Что видно игроку сейчас. */
  get features() {
    const d = this.data;
    const mastered = d.worldState.masteredGlades;
    const prologueDone = d.onboardingStep >= 4;
    return {
      book: prologueDone,
      nextGoal: prologueDone,
      amulets: false,
      starAltar: false,
      starDustShop: false,
      shop: false,
      triggerOffers: false,
      ratings: ['arena'],
      // Круг ведьм — после главы 1 (этап 9 добавит «Лучшую победу» 30)
      arena: mastered.includes('glade_4'),
      tower: prologueDone,
      moonEnergyPill: false,
    };
  }

  /** Закладки Книги, в которых сейчас что-то есть (закладка появляется вместе с содержимым). */
  get bookTabs() {
    const d = this.data;
    const tabs = ['story', 'familiars'];
    if (contentConfig.noticeBoardCases.some((c) => d.worldState.gladesUnlocked.includes(c.glade))) tabs.push('cases');
    tabs.push('herbal');
    if (d.onboardingStep >= 2) tabs.push('bestiary');
    tabs.push('hero', 'settings');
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
    const cost = this.nextHeroAtkCost;
    if (d.heroAtkStage < this.cfg.heroProgression.maxStage && d.coins >= cost.coins && this.itemQty('rune_dust') >= cost.rune_dust) {
      alerts.hero = true;
    }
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
    const setup = this.hutSetup;
    if (!setup.complete && setup.current?.act) {
      const map = {
        'open-altar': { type: 'modal', name: 'altar', tab: 'lunar' },
        'open-cauldron': { type: 'modal', name: 'cauldron', tab: 'ascend' },
        'open-magic-power': { type: 'book', tab: 'hero' },
      };
      return { id: `setup:${setup.current.id}`, text: setup.current.hint || setup.current.label, act: map[setup.current.act], progress: { done: setup.doneCount, total: setup.total } };
    }
    const now = Date.now();
    if (d.cauldronQueue.some((j) => j.completesAt <= now)) {
      return { id: 'claim_brew', text: 'Зелье готово — забери из Котла', act: { type: 'modal', name: 'cauldron', tab: 'potions' } };
    }
    const alerts = this.bookAlerts;
    if (alerts.familiars) return { id: 'star', text: 'Хватает осколков на новую звезду', act: { type: 'book', tab: 'familiars' } };
    const hearth = contentConfig.noticeBoardCases.find((c) => c.id === 'case_hearth_ember');
    if (hearth && !d.casesCompleted.includes(hearth.id)) {
      return { id: 'case_hearth', text: `Дело: ${hearth.title}`, act: { type: 'travel', loc: hearth.glade } };
    }
    const open = GLADE_ORDER.find((g) => ws.gladesUnlocked.includes(g) && !ws.masteredGlades.includes(g));
    if (open) {
      const title = contentConfig.glades?.[open]?.title || this.cfg.worldAndEnergy.glades.find((g) => g.id === open)?.name || open;
      return { id: `glade:${open}`, text: `Разбуди поляну: ${title}`, act: { type: 'travel', loc: open } };
    }
    if (alerts.cases) return { id: 'cases', text: 'Можно закрыть дело', act: { type: 'book', tab: 'cases' } };
    if (alerts.hero) return { id: 'hero_stage', text: 'Хватает монет на новую ступень', act: { type: 'book', tab: 'hero' } };
    const nextFloor = d.maxTowerFloor + 1;
    return { id: 'tower', text: `Башня снов: этаж ${nextFloor}`, act: { type: 'modal', name: 'map_tower', tab: 'tower' } };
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
