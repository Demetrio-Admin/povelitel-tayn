/**
 * src/v2/state/systems/onboarding.js — профиль героя и первые минуты (пролог прототипа).
 * Методы подмешиваются в GameStateStore (см. GameState.js); `this` — хранилище состояния.
 */

import contentConfig from '../../../../config/content.config.json' with { type: 'json' };

export class OnboardingSystem {
  // --- Профиль и первые 60 секунд ---

  setHeroGender(gender) {
    if (gender !== 'witch' && gender !== 'warlock') return;
    this.data.heroGender = gender;
    this._emit('hero_gender', gender);
  }

  setNickname(nick) {
    const clean = String(nick || '').trim().slice(0, 20);
    if (!clean) return false;
    this.data.nickname = clean;
    this.data.isGuest = false;
    this._emit('nickname', clean);
    return true;
  }

  /** Выбор героя одним касанием при первом входе в Хижину (эффект владения). */
  chooseHero(gender) {
    this.data.heroChosen = true;
    this.setHeroGender(gender);
  }

  /**
   * «Обустройство Хижины»: 2 из 5 шагов уже засчитаны за крыльцо (эффект форы),
   * оставшиеся 3 — привычный цикл Алтарь → Котёл → Сила магии.
   */
  get hutSetup() {
    const d = this.data;
    const done = {
      rescue_badger: !!d.units.fam_badger?.unlocked,
      porch_seal: (d.worldState.alienSealsFound || []).includes('seal_porch_01'),
      first_summon: !!d.habitChecklist.firstSummon,
      first_cauldron: !!d.habitChecklist.firstCauldron,
      first_hero_atk: !!d.habitChecklist.firstHeroAtk,
    };
    const steps = contentConfig.hutSetup.steps.map((st) => ({ ...st, done: !!done[st.id] }));
    const doneCount = steps.filter((st) => st.done).length;
    return {
      steps,
      doneCount,
      total: steps.length,
      current: steps.find((st) => !st.done) || null,
      complete: doneCount === steps.length,
    };
  }

  /** Разовые подсказки боя: показываются один раз за всю игру. */
  markCombatTip(id) {
    if (!this.data.combatTips) this.data.combatTips = {};
    if (this.data.combatTips[id]) return false;
    this.data.combatTips[id] = true;
    this.save();
    return true;
  }

  markHutSetupCelebrated() {
    if (this.data.hutSetupCelebrated) return false;
    this.data.hutSetupCelebrated = true;
    this._emit('hut_setup_done');
    return true;
  }

  completeRescueBadger() {
    if (this.data.onboardingStep >= 1) return false;
    this.unlockFamiliar('fam_badger');
    if (!this.data.squadSlots.includes('fam_badger')) {
      this.data.squadSlots.push('fam_badger');
    }
    this.data.onboardingStep = 1;
    this._emit('onboarding', { step: 1 });
    return true;
  }

  completeTutorialCombat() {
    // У Куста только монеты и пыль. Живую траву для первой варки ищем сами.
    const { lunar_herb, ...loot } = this.cfg.worldAndEnergy.tutorialStarterLoot;
    if (this.data.onboardingStep < 2) {
      this.data.coins += loot.coins || 0;
      for (const [k, v] of Object.entries(loot)) {
        if (k !== 'coins') this.addItem(k, v);
      }
      this.data.onboardingStep = 2;
    }
    this._emit('onboarding', { step: 2, loot });
    return loot;
  }

  completeInspectAlienSeal() {
    if (this.data.onboardingStep === 2) {
      this.data.onboardingStep = 3;
      if (!this.data.worldState.alienSealsFound.includes('seal_porch_01')) {
        this.data.worldState.alienSealsFound.push('seal_porch_01');
      }
      this.addHeroXp(12);
      this._emit('onboarding', { step: 3, xp: 12 });
      return true;
    }
    return false;
  }

  enterHubInterior() {
    if (this.data.onboardingStep < 4) this.data.onboardingStep = 4;
    this.data.worldState.currentLocation = 'hub';
    this._emit('location', 'hub');
  }

  setLocation(locId) {
    this.data.worldState.currentLocation = locId;
    this._emit('location', locId);
  }
}
