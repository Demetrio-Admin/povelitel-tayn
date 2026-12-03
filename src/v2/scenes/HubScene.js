/**
 * src/v2/scenes/HubScene.js — Хижина (Крыльцо первых 60 секунд + Домашний хаб 4 слоёв).
 *
 * Реализует сценарий Раздела 3.1:
 *   step 0 (0–15 с):  Крыльцо Хижины, Моховой Барсук в терновнике, Кот бросает «Жги! Опять Барсука оплело!».
 *                     Одно касание по пульсирующему знаку Огня -> вспышка, тряска экрана, Барсук спасён!
 *   step 1 (15–35 с): Выскакивает Колючий куст-воришка -> мгновенный переход в учебный бой (CombatScene).
 *   step 2 (35–60 с): Светится «Чужая печать», пульсирует «Взгляд сквозь морок» -> волна проявляет следы,
 *                     Кот: «Стоп. Это чужая печать… Кто-то метит твой дом.» -> открывается дверь в Хижину.
 *   step 3–4 (1:00+): Полноценный 4-слойный хаб Хижины: Котёл, Алтарь Призыва, Портал в Башню, Арена,
 *                     Стена расследования, Доска поручений, Кот, Заезжий торговец и тропа на Поляну 1.
 */

import Phaser from 'phaser';
import contentConfig from '../../../config/content.config.json';
import { gameState } from '../state/GameState.js';
import { audioAnchors } from '../audio/AudioAnchors.js';
import { WorldStage, LAYER } from '../world/WorldRenderer.js';

export class HubScene extends Phaser.Scene {
  constructor() {
    super('HubScene');
  }

  create() {
    const ui = this.registry.get('ui');
    const step = gameState.data.onboardingStep;
    this.stage = null;
    this.unsub = null;

    if (step < 4) {
      this._buildOnboardingPorch(step, ui);
    } else {
      this._buildFullHub(ui);
    }

    this.unsub = gameState.subscribe((state, evt) => {
      if (evt === 'hero_gender' && this.stage) {
        this.stage.setHeroGender(state.heroGender);
      }
    });

    this.events.once('shutdown', () => {
      if (this.unsub) this.unsub();
    });
  }

  _buildOnboardingPorch(step, ui) {
    audioAnchors.setMusicTheme('forest');

    this.stage = new WorldStage(this, {
      bgKey: 'bg_porch_twilight',
      wildlife: true,
      fireflyCount: 16,
      walkBounds: { minX: 48, maxX: 492, minY: 460, maxY: 790 },
      heroStart: { x: 223, y: 705 },
      heroGender: gameState.data.heroGender,
    });

    // Крыльцо и фасад Хижины сверху (живописный фасад из v1 coven_exterior-v1.webp)
    this.cottage = this.stage.addProp({
      id: 'cottage',
      texture: 'prop_cottage_exterior',
      x: 270,
      y: 455,
      displayW: 332,
      displayH: 282,
      hitbox: { w: 255, h: 48, offsetY: 0 },
      glowColor: 0xffbe55,
      glowAlpha: 0.14,
      onInteract: step >= 3 ? () => this._enterCottage() : null,
      badgeText: step >= 3 ? 'Войти в Хижину' : null,
      badgeColor: 0x5ec46a,
    });

    // Живое окружение крыльца: деревья, кусты, цветы, костёр, фонарь
    this.stage.addProp({ texture: 'prop_tree_dark_2', x: 28, y: 267, sway: true, collides: false });
    this.stage.addProp({ texture: 'prop_tree_autumn_2', x: 517, y: 276, sway: true, collides: false });
    this.stage.addProp({ texture: 'prop_tree_dark_1', x: 52, y: 475, sway: true });
    this.stage.addProp({ texture: 'prop_tree_autumn_1', x: 490, y: 495, sway: true });
    this.stage.addProp({ texture: 'decor_birch', x: 486, y: 780, sway: true, collides: false });
    this.stage.addProp({ texture: 'decor_bush_1', x: 82, y: 556, sway: true, collides: false });
    this.stage.addProp({ texture: 'decor_bush_2', x: 468, y: 618, sway: true, collides: false });
    this.stage.addProp({ texture: 'decor_flower_purple', x: 130, y: 582, sway: true, collides: false });
    this.stage.addProp({ texture: 'decor_flower_white', x: 174, y: 510, sway: true, collides: false });
    this.stage.addProp({ texture: 'decor_campfire', x: 112, y: 682, glowColor: 0xff6b2b, glowAlpha: 0.24 });
    this.stage.addProp({ texture: 'decor_lantern_1', x: 404, y: 500, glowColor: 0xffbe55, glowAlpha: 0.22, collides: false });
    this.stage.addProp({ texture: 'decor_signpost', x: 94, y: 775, collides: false });
    this.stage.addProp({ texture: 'decor_flower_purple', x: 455, y: 747, collides: false });
    this.stage.addProp({ texture: 'decor_bush_1', x: 40, y: 808, collides: false });

    // Кот-хранитель у крыльца справа
    this.cat = this.stage.addProp({
      id: 'cat',
      texture: 'npc_cat_keeper',
      x: 420,
      y: 565,
      bob: true,
      glowColor: 0xffbe55,
      onInteract: () => {
        ui?.showDialogue({
          speaker: 'Кот-хранитель',
          portrait: 'portrait_cat_keeper',
          text: step === 0
            ? 'Жги! Опять Барсука оплело!'
            : 'Стоп. Это чужая печать… Кто-то метит твой дом.',
        });
      },
    });

    if (step === 0) {
      // Барсук барахтается в терновнике прямо у крыльца (точные координаты совместимы с E2E)
      this.badger = this.stage.addProp({
        id: 'trapped_badger',
        texture: 'fam_badger_idle',
        x: 315,
        y: 635,
        bob: true,
      });
      this.bramble = this.stage.addProp({
        id: 'cursed_bramble',
        texture: 'prop_bramble_cursed',
        x: 315,
        y: 646,
        displayW: 112,
        displayH: 88,
        glowColor: 0xff6b2b,
        badgeText: 'Огонь!',
        badgeIcon: 'icon_gift_fire',
        badgeColor: 0xff6b2b,
        instantInteract: true,
        onInteract: () => this._burnBrambleAndStartTutorial(ui),
      });

      this.time.delayedCall(450, () => {
        const line = contentConfig.onboarding60s[1];
        ui?.showDialogue({
          speaker: 'Кот-хранитель',
          portrait: line.portrait,
          text: line.text,
          hint: 'Освободи Барсука: примени Огонь к терновнику.',
          ctaLabel: 'Огонь',
          ctaIcon: 'icon_gift_fire',
          onCta: () => this._burnBrambleAndStartTutorial(ui),
        });
      });

      ui?.setMode('world', {
        scene: this,
        locationTitle: 'Крыльцо Хижины',
        highlightSight: false,
        onSight: () => this._onSightButton(ui),
        onTravel: (loc) => this._travelTo(loc),
        onStartCombat: (spec) => this.scene.start('CombatScene', spec),
      });
    } else if (step === 1) {
      this._spawnTutorialBriarAndFight(ui);
    } else if (step === 2) {
      this.stage.addProp({ texture: 'fam_badger_idle', x: 168, y: 690, bob: true });
      this.alienSeal = this.stage.addProp({
        id: 'seal_porch',
        texture: 'prop_alien_seal',
        x: 345,
        y: 650,
        flatGround: true,
        glowColor: 0x9b6bff,
        badgeText: 'Чужая печать',
        badgeColor: 0x9b6bff,
        onInteract: () => this._triggerPorchSight(ui),
      });
      this.tracks = this.stage.addProp({
        id: 'spirit_tracks',
        texture: 'prop_spirit_tracks',
        x: 395,
        y: 745,
        flatGround: true,
        hiddenUntilSight: true,
      });

      ui?.setMode('world', {
        scene: this,
        locationTitle: 'Крыльцо Хижины',
        highlightSight: true,
        onSight: () => this._triggerPorchSight(ui),
        onTravel: (loc) => this._travelTo(loc),
        onStartCombat: (spec) => this.scene.start('CombatScene', spec),
      });
      ui?.showDialogue({
        speaker: 'Кот-хранитель',
        portrait: 'portrait_cat_keeper',
        text: 'На земле чужой знак! Нажми «Взгляд сквозь морок» справа.',
      });
    } else if (step === 3) {
      this.stage.addProp({ texture: 'fam_badger_idle', x: 168, y: 690, bob: true });
      this.stage.addProp({ texture: 'prop_alien_seal', x: 345, y: 650, flatGround: true });
      this.stage.addProp({ texture: 'prop_spirit_tracks', x: 395, y: 745, flatGround: true });
      ui?.setMode('world', {
        scene: this,
        locationTitle: 'Крыльцо Хижины',
        highlightSight: false,
        onSight: () => this.stage.triggerSightWave(),
        onTravel: (loc) => this._travelTo(loc),
        onStartCombat: (spec) => this.scene.start('CombatScene', spec),
      });
      ui?.showDialogue({
        speaker: 'Кот-хранитель',
        portrait: 'portrait_cat_keeper',
        text: 'Стоп. Это чужая печать… Кто-то метит твой дом.',
        ctaLabel: 'Войти в Хижину',
        onCta: () => this._enterCottage(),
      });
    }
  }

  _burnBrambleAndStartTutorial(ui) {
    if (!this.bramble || this.bramble.removed) return;
    this.stage.inputLocked = true;
    ui?.hideDialogue();
    audioAnchors.playSpellCast('spell_fire');

    const bx = this.bramble.x;
    const by = this.bramble.y - 36;
    const flash = this.add.image(bx, by, 'vfx_reaction_burst')
      .setDisplaySize(160, 160)
      .setDepth(LAYER.FX + 8);
    this.cameras.main.shake(200, 0.009);
    this.stage.spawnBurst(bx, by, 0xff6b2b, 20);
    this.stage.spawnFloatingText(bx, by - 30, 'ОГОНЬ!', '#ff6b2b');
    this.tweens.add({
      targets: flash,
      scale: 1.4,
      alpha: 0,
      duration: 420,
      onComplete: () => flash.destroy(),
    });

    this.stage.removeProp(this.bramble);
    gameState.completeRescueBadger();

    if (this.badger) {
      this.tweens.add({
        targets: [this.badger.sprite, this.badger.shadow],
        x: 165,
        y: 695,
        duration: 550,
        ease: 'Back.easeOut',
      });
      this.stage.spawnFloatingText(175, 625, '+ Моховой Барсук!', '#5ec46a');
    }

    this.time.delayedCall(950, () => this._spawnTutorialBriarAndFight(ui));
  }

  _spawnTutorialBriarAndFight(ui) {
    const briar = this.stage.addProp({
      id: 'ambush_briar',
      texture: 'enemy_briar_idle',
      x: 380,
      y: 645,
      glowColor: 0xff3b4e,
    });
    briar.sprite.setScale(0.2);
    this.tweens.add({
      targets: briar.sprite,
      displayWidth: briar.dw,
      displayHeight: briar.dh,
      duration: 320,
      ease: 'Back.easeOut',
    });
    this.stage.spawnFloatingText(380, 560, 'Засада!', '#ff3b4e');
    ui?.showDialogue({
      speaker: 'Кот-хранитель',
      portrait: 'portrait_cat_keeper',
      text: 'Куст-воришка! Барсук собьёт его — бей Огнём по метке!',
    });

    this.time.delayedCall(900, () => {
      ui?.hideDialogue();
      this.scene.start('CombatScene', {
        mode: 'tutorial',
        gladeId: 'glade_1',
        title: 'Нападение у крыльца',
        returnScene: 'HubScene',
      });
    });
  }

  _triggerPorchSight(ui) {
    audioAnchors.playClueChime();
    this.stage.triggerSightWave(() => {
      if (this.tracks) this.tracks.stayRevealed = true;
    });
    gameState.completeInspectAlienSeal();
    this.stage.spawnFloatingText(345, 595, 'Улика: Чужая печать!', '#9b6bff');
    ui?.setSightHighlight(false);

    this.time.delayedCall(650, () => {
      ui?.showDialogue({
        speaker: 'Кот-хранитель',
        portrait: 'portrait_cat_keeper',
        text: 'Стоп. Это чужая печать… Кто-то метит твой дом.',
        ctaLabel: 'Войти в Хижину',
        onCta: () => this._enterCottage(),
      });
    });
  }

  _enterCottage() {
    const ui = this.registry.get('ui');
    ui?.hideDialogue();
    gameState.enterHubInterior();
    this.scene.restart();
  }

  _buildFullHub(ui) {
    audioAnchors.setMusicTheme('city');

    // Компактная уютная 1-экранная Хижина 540×960 поверх живописного интерьера coven-v1.webp
    this.stage = new WorldStage(this, {
      bgKey: 'bg_hub_cottage',
      fireflyCount: 16,
      fireflyColor: 0xffcf6e,
      walkBounds: { minX: 46, maxX: 494, minY: 280, maxY: 815 },
      heroStart: { x: 270, y: 655 },
      heroGender: gameState.data.heroGender,
    });

    const hc = gameState.data.habitChecklist;

    // 1. Котёл Возвышения и зелий (левый центр у камина, с живым паром)
    this.stage.addProp({
      id: 'station_cauldron',
      texture: 'prop_cauldron',
      x: 118,
      y: 486,
      steam: true,
      glowColor: !hc.firstCauldron ? 0x5ec46a : 0xffbe55,
      badgeText: !hc.firstCauldron ? 'Котёл • Сварить!' : 'Котёл',
      badgeColor: !hc.firstCauldron ? 0x5ec46a : 0xd4a44c,
      onInteract: () => ui?.openModal('cauldron'),
    });

    // 2. Алтарь Призыва (правый центр)
    const trialAvailable = hc.firstSummon && !gameState.data.mythicTrialDone;
    this.stage.addProp({
      id: 'station_altar',
      texture: 'prop_altar_summon',
      x: 422,
      y: 486,
      glowColor: !hc.firstSummon || trialAvailable ? 0xf59b42 : 0x9b6bff,
      badgeText: !hc.firstSummon ? 'Алтарь • 1-й призыв!' : trialAvailable ? 'Алтарь • Волк!' : 'Алтарь',
      badgeColor: !hc.firstSummon || trialAvailable ? 0xf59b42 : 0x9b6bff,
      onInteract: () => ui?.openModal('altar', { tab: trialAvailable ? 'star' : 'lunar' }),
    });

    // 3. Книжный шкаф / Гримуар расследования (верх центр)
    this.stage.addProp({
      id: 'station_wall',
      texture: 'prop_investigation_wall',
      x: 270,
      y: 356,
      glowColor: 0x9b6bff,
      badgeText: 'Гримуар',
      badgeColor: 0x9b6bff,
      onInteract: () => ui?.openModal('grimoire'),
    });

    // 4. Древние врата в Башню испытаний (верх лево)
    this.stage.addProp({
      id: 'station_tower',
      texture: 'prop_tower_portal',
      x: 96,
      y: 360,
      glowColor: 0x9b6bff,
      badgeText: 'Башня',
      badgeColor: 0x9b6bff,
      onInteract: () => ui?.openModal('map_tower', { tab: 'tower' }),
    });

    // 5. Золотой дуэльный круг Арены на полу (верх право)
    this.stage.addProp({
      id: 'station_arena',
      texture: 'prop_arena_gate',
      x: 436,
      y: 374,
      displayW: 94,
      displayH: 60,
      flatGround: true,
      glowColor: 0xd4a44c,
      badgeText: `Арена #${gameState.data.arena.rankPos}`,
      badgeColor: 0xd4a44c,
      onInteract: () => ui?.openModal('arena'),
    });

    // 6. Доска поручений (слева внизу) + бумажная птичка при открытых делах
    const openCases = contentConfig.noticeBoardCases.length - gameState.data.casesCompleted.length;
    this.stage.addProp({
      id: 'station_board',
      texture: 'prop_notice_board',
      x: 92,
      y: 650,
      glowColor: openCases > 0 ? 0xffbe55 : null,
      badgeText: openCases > 0 ? `Дела (${openCases})` : 'Дела',
      badgeColor: 0xd4a44c,
      onInteract: () => ui?.openModal('grimoire', { tab: 'cases' }),
    });
    if (openCases > 0) {
      this.stage.addProp({
        id: 'paper_bird',
        texture: 'prop_paper_bird',
        x: 132,
        y: 602,
        bob: true,
        collides: false,
      });
    }

    // 7. Заезжий торговец (живописный спрайт из v1 справа внизу)
    this.stage.addProp({
      id: 'station_trader',
      texture: 'npc_trader',
      x: 446,
      y: 652,
      bob: true,
      badgeText: 'Торговец',
      badgeColor: 0xc87a42,
      onInteract: () => ui?.openModal('shop', { tab: 'trader' }),
    });

    // 8. Кот-хранитель и Моховой Барсук на ковре
    this.stage.addProp({
      id: 'hub_cat',
      texture: 'npc_cat_keeper',
      x: 196,
      y: 576,
      bob: true,
      onInteract: () => {
        ui?.showDialogue({
          speaker: 'Кот-хранитель',
          portrait: 'portrait_cat_keeper',
          text: !hc.firstSummon
            ? 'Загляни к Алтарю — там ждёт твой первый бесплатный спутник!'
            : !hc.firstCauldron
              ? 'Свари первый отвар в Котле и усиль атаку — потом айда на Поляну 1.'
              : 'Тропы Лунного края открываются по мере побед. Не забудь собрать 12-часовой урожай!',
        });
      },
    });
    if (gameState.data.units.fam_badger.unlocked) {
      this.stage.addProp({ texture: 'fam_badger_idle', x: 344, y: 584, bob: true });
    }

    // 9. Выход на Поляны (снизу центр)
    const anyHarvestReady = gameState.data.worldState.masteredGlades.some((gid) => gameState.isGladeHarvestReady(gid));
    this.stage.addProp({
      id: 'exit_glade_1',
      texture: 'decor_signpost',
      x: 270,
      y: 798,
      displayW: 48,
      displayH: 76,
      glowColor: anyHarvestReady ? 0xffbe55 : 0x5ec46a,
      badgeText: anyHarvestReady ? 'Поляны • Урожай!' : 'На Поляну 1 →',
      badgeColor: anyHarvestReady ? 0xffbe55 : 0x5ec46a,
      onInteract: () => this._travelTo('glade_1'),
    });

    ui?.setMode('world', {
      scene: this,
      locationTitle: 'Хижина чародея',
      highlightSight: false,
      onSight: () => this._onSightButton(ui),
      onTravel: (loc) => this._travelTo(loc),
      onStartCombat: (spec) => this.scene.start('CombatScene', spec),
    });
  }

  _onSightButton(ui) {
    audioAnchors.playSpellCast('spell_astral');
    this.stage.triggerSightWave();
    this.stage.spawnFloatingText(this.stage.hero.x, this.stage.hero.y - 125, 'Взгляд сквозь морок', '#4fc3f7');
    if (gameState.data.onboardingStep === 2) {
      this._triggerPorchSight(ui);
    }
  }

  _travelTo(locId) {
    gameState.setLocation(locId);
    if (locId === 'hub') {
      this.scene.start('HubScene');
    } else {
      this.scene.start('GladeScene', { gladeId: locId });
    }
  }

  update(_time, delta) {
    this.stage?.update(Math.min(0.05, delta / 1000));
  }
}
