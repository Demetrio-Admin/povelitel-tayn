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
import manifest from '../../../config/assets.manifest.json';
import { gameState } from '../state/GameState.js';
import { audioAnchors } from '../audio/AudioAnchors.js';
import { WorldStage, LAYER } from '../world/WorldRenderer.js';

/** Дверь Хижины на фоне крыльца: x, точка подсказки и центр тёплого окна для вступления. */
const PORCH_DOOR_LEGACY = { x: 270, hintY: 425, windowY: 400 };
const PORCH_DOOR_PAINTED = { x: 292, hintY: 330, windowY: 290 };

/**
 * Станции Хижины на фоне пакета 1 (bg_hub_cottage вписан по ширине): x, y — основание нарисованного
 * предмета, displayW/H — касаемая область, approach — точка на полу, куда подходит герой,
 * badgeY — подпись ниже верхней панели для станций у задней стены.
 */
const HUB_PAINTED = {
  tower: { x: 80, y: 300, displayW: 130, displayH: 210, badgeY: 236, approach: { x: 150, y: 345 } },
  wall: { x: 262, y: 290, displayW: 230, displayH: 190, badgeY: 262, approach: { x: 262, y: 340 } },
  arena: { x: 462, y: 312, displayW: 140, displayH: 230, badgeY: 252, approach: { x: 392, y: 352 } },
  cauldron: { x: 74, y: 548, displayW: 150, displayH: 170, approach: { x: 185, y: 505 } },
  altar: { x: 458, y: 556, displayW: 160, displayH: 200, approach: { x: 352, y: 515 } },
  board: { x: 78, y: 712, displayW: 120, displayH: 130, approach: { x: 180, y: 690 } },
  trader: { x: 452, y: 760, displayW: 140, displayH: 130, approach: { x: 360, y: 735 } },
  exit: { x: 270, y: 842, displayW: 130, displayH: 120, approach: { x: 270, y: 790 } },
};

/** Торговец пакета 1 у сундука в Хижине (спрайт поверх картины). */
const HUB_TRADER_PAINTED = { x: 372, y: 646, bob: false, badgeY: 512, approach: { x: 318, y: 668 } };

/** Нарисованная мебель Хижины: прямоугольники, сквозь которые герой не ходит (x — центр, y — низ). */
const HUB_PAINTED_BLOCKS = [
  { x: 72, y: 318, w: 170, h: 110 }, // портал Башни
  { x: 262, y: 300, w: 270, h: 60 }, // стена расследования и шкаф
  { x: 466, y: 330, w: 170, h: 120 }, // ниша Арены
  { x: 70, y: 572, w: 170, h: 210 }, // котёл и очаг
  { x: 462, y: 578, w: 180, h: 230 }, // алтарь
  { x: 70, y: 760, w: 150, h: 160 }, // доска поручений
  { x: 462, y: 790, w: 170, h: 160 }, // сундук торговца
].map((b) => ({ ...b, offsetY: 0 }));

export class HubScene extends Phaser.Scene {
  constructor() {
    super('HubScene');
  }

  create() {
    const ui = this.registry.get('ui');
    const step = gameState.data.onboardingStep;
    this.stage = null;
    this.unsub = null;
    this.stations = null;
    this.tapHint = null;
    this.pendingCelebrate = false;
    this._setupSig = null;

    if (step < 4) {
      this._buildOnboardingPorch(step, ui);
    } else {
      this._buildFullHub(ui);
    }

    this.unsub = gameState.subscribe((state, evt) => {
      if (evt === 'hero_gender' && this.stage) {
        this.stage.setHeroGender(state.heroGender);
      }
      if (this.stations) this._refreshSetupFocus();
    });

    this.events.once('shutdown', () => {
      if (this.unsub) this.unsub();
    });
  }

  _buildOnboardingPorch(step, ui) {
    audioAnchors.setMusicTheme('forest');

    // Фон пакета 1: дом с крыльцом, деревья и забор нарисованы на самой картине
    const painted = !!manifest.assets.bg_porch_twilight?.bakedScene;
    this.porchPainted = painted;
    this.porchDoor = painted ? PORCH_DOOR_PAINTED : PORCH_DOOR_LEGACY;

    this.stage = new WorldStage(this, {
      bgKey: 'bg_porch_twilight',
      wildlife: true,
      fireflyCount: 16,
      walkBounds: painted ? { minX: 40, maxX: 468, minY: 410, maxY: 800 } : { minX: 48, maxX: 492, minY: 460, maxY: 790 },
      heroStart: { x: 223, y: 705 },
      heroGender: gameState.data.heroGender,
    });

    this.cottage = this.stage.addProp({
      id: 'cottage',
      ...(painted
        ? { texture: 'prop_cottage_exterior', baked: true, x: 292, y: 392, displayW: 150, displayH: 150, hitbox: { w: 170, h: 30, offsetY: 0 } }
        : { texture: 'prop_cottage_exterior', x: 270, y: 455, displayW: 332, displayH: 282, hitbox: { w: 255, h: 48, offsetY: 0 } }),
      glowColor: 0xffbe55,
      glowAlpha: painted ? 0.1 : 0.14,
      onInteract: step >= 3 ? () => this._enterCottage() : null,
      badgeText: step >= 3 ? 'Войти в Хижину' : null,
      badgeColor: 0x5ec46a,
    });
    if (painted) {
      // Забор справа: герой не проходит сквозь нарисованные столбы
      this.stage.obstacles.push({ x: 505, y: 690, w: 70, h: 300, offsetY: 0 });
    } else {
      this._addLegacyPorchDecor();
    }

    // Кот-хранитель у крыльца справа
    this.cat = this.stage.addProp({
      id: 'cat',
      texture: 'npc_cat_keeper',
      x: 420,
      y: 565,
      bob: step !== 0,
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

    this._buildPorchStep(step, ui);
  }

  /** Окружение старого фона крыльца (до пакета 1): деревья, кусты, костёр, фонарь. */
  _addLegacyPorchDecor() {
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
  }

  _buildPorchStep(step, ui) {
    if (step === 0) {
      // Барсук барахтается в терновнике прямо у крыльца (точные координаты совместимы с E2E)
      const trappedKey = this.textures.exists('fam_badger_trapped') ? 'fam_badger_trapped' : 'fam_badger_idle';
      this.badger = this.stage.addProp({
        id: 'trapped_badger',
        texture: trappedKey,
        x: 315,
        y: 635,
      });
      // Барсук дёргается в колючках: живое «барахтанье» вместо ровного покачивания
      this.tweens.add({
        targets: this.badger.sprite,
        x: { from: 311, to: 319 },
        duration: 140,
        yoyo: true,
        repeat: -1,
        repeatDelay: 700,
        ease: 'Sine.easeInOut',
      });
      this.bramble = this.stage.addProp({
        id: 'cursed_bramble',
        texture: 'prop_bramble_cursed',
        x: 318,
        // Куст за Барсуком: видно, кого оплело, касание по Барсуку тоже попадает в куст
        y: this.porchPainted ? 624 : 646,
        glowColor: 0xff6b2b,
        badgeText: 'Огонь!',
        badgeIcon: 'icon_gift_fire',
        badgeColor: 0xff6b2b,
        instantInteract: true,
        onInteract: () => this._burnBrambleAndStartTutorial(ui),
      });

      const startPorch = () => {
        ui?.setMode('world', {
          scene: this,
          locationTitle: 'Крыльцо Хижины',
          highlightSight: false,
          onSight: () => this._onSightButton(ui),
          onTravel: (loc) => this._travelTo(loc),
          onStartCombat: (spec) => this.scene.start('CombatScene', spec),
        });
        this._catJumpIn(() => {
          if (!this.bramble || this.bramble.removed) return;
          const line = contentConfig.onboarding60s[1];
          ui?.showDialogue({
            speaker: 'Кот-хранитель',
            portrait: line.portrait,
            text: line.text,
            hint: 'Коснись терновника или кнопки «Огонь».',
            ctaLabel: 'Огонь',
            ctaIcon: 'icon_gift_fire',
            onCta: () => this._burnBrambleAndStartTutorial(ui),
          });
          this._showTapHint(this.bramble.x, this.bramble.y - 42);
        });
      };

      // Холодное открытие 3–4 с только при первом запуске сцены: без видео, из уже загруженного арта
      if (!this.registry.get('coldOpenPlayed')) {
        this._playColdOpen(ui, startPorch);
      } else {
        startPorch();
      }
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
      this._showTapHint(345, 650);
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
      this._showTapHint(this.porchDoor.x, this.porchDoor.hintY);
    }
  }

  /**
   * Холодное открытие (3–4 с): туман расходится, камера отъезжает от тёплого окна Хижины,
   * на земле на миг вспыхивает чужая печать (зацепка любопытства), название игры и строка-интрига.
   * Любой тап пропускает. Ничего не загружает: только уже загруженный фон крыльца и спрайт печати.
   */
  _playColdOpen(ui, done) {
    this.registry.set('coldOpenPlayed', true);
    this.stage.inputLocked = true;
    const cam = this.cameras.main;
    let finished = false;
    const objs = [];

    for (let i = 0; i < 7; i++) {
      const fog = this.add.ellipse(
        Phaser.Math.Between(-40, 580),
        Phaser.Math.Between(360, 900),
        Phaser.Math.Between(260, 420),
        Phaser.Math.Between(90, 150),
        0xcfd8e8,
        0.24,
      ).setDepth(LAYER.ATMOS + 5);
      objs.push(fog);
      this.tweens.add({
        targets: fog,
        x: fog.x + Phaser.Math.Between(-110, 110),
        alpha: 0,
        duration: 3000,
        ease: 'Sine.easeInOut',
      });
    }

    cam.setZoom(1.45);
    cam.centerOn(this.porchDoor.x, this.porchDoor.windowY);
    cam.zoomTo(1, 2600, 'Sine.easeInOut');
    cam.pan(270, 480, 2600, 'Sine.easeInOut');

    this.time.delayedCall(1250, () => {
      if (finished) return;
      const sealMeta = manifest.assets.prop_alien_seal;
      const seal = this.add.image(345, 650, 'prop_alien_seal')
        .setDisplaySize(sealMeta?.displayW ?? 96, sealMeta?.displayH ?? 58)
        .setDepth(LAYER.SHADOW + 4)
        .setAlpha(0);
      objs.push(seal);
      this.tweens.add({ targets: seal, alpha: 0.9, duration: 240, yoyo: true, hold: 260 });
    });

    const finish = () => {
      if (finished) return;
      finished = true;
      for (const o of objs) {
        this.tweens.killTweensOf(o);
        o.destroy();
      }
      cam.zoomEffect.reset();
      cam.panEffect.reset();
      cam.setZoom(1);
      cam.setScroll(0, 0);
      this.stage.inputLocked = false;
      done();
    };

    ui?.setMode('intro', {
      title: 'Колдовство',
      subtitle: 'Кто-то метит твой дом…',
      onSkip: finish,
    });
    this.time.delayedCall(3300, finish);
  }

  /** Кот с забора запрыгивает к крыльцу: движение притягивает взгляд к говорящему персонажу. */
  _catJumpIn(onLanded) {
    const cat = this.cat;
    if (!cat) {
      onLanded();
      return;
    }
    const tx = cat.x;
    const ty = cat.y;
    const fenceKey = this.textures.exists('npc_cat_keeper_fence') ? 'npc_cat_keeper_fence' : null;
    cat.sprite.setPosition(575, ty - 90);
    cat.shadow?.setAlpha(0);
    const arc = { t: 0 };
    this.tweens.add({
      targets: arc,
      t: 1,
      duration: 620,
      ease: 'Sine.easeOut',
      onUpdate: () => {
        cat.sprite.x = 575 + (tx - 575) * arc.t;
        cat.sprite.y = (ty - 90) + 90 * arc.t - Math.sin(arc.t * Math.PI) * 70;
      },
      onComplete: () => {
        cat.sprite.setPosition(tx, ty);
        cat.shadow?.setAlpha(1);
        if (fenceKey) cat.sprite.setTexture(fenceKey);
        const sx = cat.sprite.scaleX;
        const sy = cat.sprite.scaleY;
        this.tweens.add({
          targets: cat.sprite,
          scaleX: { from: sx * 1.12, to: sx },
          scaleY: { from: sy * 0.84, to: sy },
          duration: 220,
          ease: 'Back.easeOut',
        });
        this.stage.spawnBurst(tx, ty - 6, 0xb8a586, 8);
        onLanded();
      },
    });
  }

  /** Расходящиеся кольца над целью: «коснись здесь» без слов и стрелок. */
  _showTapHint(x, y) {
    this._hideTapHint();
    const rings = [];
    for (let i = 0; i < 2; i++) {
      const ring = this.add.circle(x, y, 22)
        .setStrokeStyle(4, 0xffbe55, 1)
        .setFillStyle(0xffbe55, 0.12)
        .setDepth(LAYER.FX + 2);
      this.tweens.add({
        targets: ring,
        scale: { from: 0.6, to: 2.1 },
        alpha: { from: 1, to: 0 },
        duration: 1100,
        delay: i * 550,
        repeat: -1,
        ease: 'Cubic.easeOut',
      });
      rings.push(ring);
    }
    this.tapHint = rings;
  }

  _hideTapHint() {
    for (const r of this.tapHint || []) {
      this.tweens.killTweensOf(r);
      r.destroy();
    }
    this.tapHint = null;
  }

  _burnBrambleAndStartTutorial(ui) {
    if (!this.bramble || this.bramble.removed) return;
    this.stage.inputLocked = true;
    this._hideTapHint();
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
      const b = this.badger;
      this.tweens.killTweensOf(b.sprite);
      if (b.sprite.texture.key !== 'fam_badger_idle') {
        const idle = manifest.assets.fam_badger_idle;
        b.sprite.setTexture('fam_badger_idle').setDisplaySize(idle?.displayW ?? b.dw, idle?.displayH ?? b.dh);
      }
      // Барсук отряхивается (короткая дрожь), подпрыгивает от радости и бежит к герою
      this.tweens.add({
        targets: b.sprite,
        x: { from: b.x - 5, to: b.x + 5 },
        duration: 60,
        yoyo: true,
        repeat: 3,
        onComplete: () => {
          this.tweens.add({
            targets: [b.sprite, b.shadow],
            x: 165,
            y: 695,
            duration: 520,
            ease: 'Back.easeOut',
          });
        },
      });
      this.time.delayedCall(420, () => this.stage.spawnBurst(240, 640, 0x5ec46a, 10));
    }
    ui?.showCompanionCard({
      icon: 'fam_badger_icon',
      name: 'Моховой Барсук',
      role: 'Танк · сбивает врагов с ног',
      line: 'Теперь он с тобой!',
    });

    this.time.delayedCall(1700, () => this._spawnTutorialBriarAndFight(ui));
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
    if (gameState.data.onboardingStep !== 2) return;
    this._hideTapHint();
    audioAnchors.playClueChime();
    this.stage.triggerSightWave(() => {
      if (this.tracks) this.tracks.stayRevealed = true;
    });
    gameState.completeInspectAlienSeal();
    this.stage.spawnFloatingText(345, 595, 'Улика: Чужая печать!', '#9b6bff');
    ui?.setSightHighlight(false);

    this._runSealTrail(345, 650);

    // Дверь Хижины становится целью: незакрытый вопрос остаётся, но игрок идёт домой готовиться.
    if (this.cottage && !this.cottage.onInteract) {
      this.cottage.onInteract = () => this._enterCottage();
      this._setBadge(this.cottage, 'Войти в Хижину', 0x5ec46a);
    }

    this.time.delayedCall(650, () => {
      ui?.showDialogue({
        speaker: 'Кот-хранитель',
        portrait: 'portrait_cat_keeper_alarm',
        text: 'Стоп. Это чужая печать… Кто-то метит твой дом.',
        ctaLabel: 'Войти в Хижину',
        onCta: () => this._enterCottage(),
      });
      this._showTapHint(this.porchDoor.x, this.porchDoor.hintY);
    });
  }

  /** Следы печати: цепочка светящихся точек убегает к краю опушки — «кто-то здесь был и ушёл туда». */
  _runSealTrail(x0, y0) {
    const pts = [[x0, y0], [400, 700], [455, 735], [505, 790], [560, 845]];
    let delay = 250;
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1];
      const [bx, by] = pts[i];
      for (let k = 0; k < 4; k++) {
        const t = k / 4;
        const dot = this.add.circle(ax + (bx - ax) * t, ay + (by - ay) * t, 4, 0xb99bff, 0)
          .setDepth(LAYER.FX + 1);
        this.tweens.add({
          targets: dot,
          alpha: { from: 0, to: 0.95 },
          scale: { from: 0.4, to: 1.25 },
          duration: 260,
          delay,
          yoyo: true,
          hold: 900,
          onComplete: () => dot.destroy(),
        });
        delay += 70;
      }
    }
  }

  /** Подпись над объектом можно заменить на лету: подсказки следуют за текущей целью без перезапуска сцены. */
  _setBadge(prop, text, color) {
    prop.badge?.destroy();
    prop.badge = null;
    if (!text) return;
    const y = prop.badgeY ?? (prop.flatGround ? prop.y - prop.dh * 0.55 - 8 : prop.y - prop.dh - 8);
    prop.badge = this.stage._createBadge(prop.x, y, text, color);
  }

  _enterCottage() {
    const ui = this.registry.get('ui');
    if (gameState.data.onboardingStep !== 3) return;
    this._hideTapHint();
    ui?.hideDialogue();
    this.registry.set('heroChoicePending', !gameState.data.heroChosen);
    gameState.enterHubInterior();
    this.scene.restart();
  }

  _buildFullHub(ui) {
    audioAnchors.setMusicTheme('city');

    // Хижина 540×960. Фон пакета 1: станции нарисованы на картине, в сцене — касаемые зоны над ними.
    const painted = !!manifest.assets.bg_hub_cottage?.bakedScene;
    this.stage = new WorldStage(this, {
      bgKey: 'bg_hub_cottage',
      fireflyCount: 16,
      fireflyColor: 0xffcf6e,
      walkBounds: painted ? { minX: 46, maxX: 494, minY: 330, maxY: 800 } : { minX: 46, maxX: 494, minY: 280, maxY: 815 },
      heroStart: { x: 270, y: 655 },
      heroGender: gameState.data.heroGender,
    });
    if (painted) this.stage.obstacles.push(...HUB_PAINTED_BLOCKS);
    // Станция: на старом фоне — спрайт, на нарисованном — зона над предметом картины
    const at = (key, legacy) => (painted
      ? { ...legacy, ...HUB_PAINTED[key], baked: true, flatGround: false, bob: false, steam: false, hitbox: null, glowAlpha: 0.1 }
      : legacy);

    const hc = gameState.data.habitChecklist;

    const st = {};
    // 1. Котёл Возвышения и зелий (левый центр у камина, с живым паром)
    st.cauldron = this.stage.addProp(at('cauldron', {
      id: 'station_cauldron',
      texture: 'prop_cauldron',
      x: 118,
      y: 486,
      steam: true,
      glowColor: !hc.firstCauldron ? 0x5ec46a : 0xffbe55,
      badgeText: !hc.firstCauldron ? 'Котёл • Сварить!' : 'Котёл',
      badgeColor: !hc.firstCauldron ? 0x5ec46a : 0xd4a44c,
      onInteract: () => ui?.openModal('cauldron'),
    }));

    // 2. Алтарь Призыва (правый центр)
    const trialAvailable = gameState.features.starAltar && hc.firstSummon && !gameState.data.mythicTrialDone;
    st.altar = this.stage.addProp(at('altar', {
      id: 'station_altar',
      texture: 'prop_altar_summon',
      x: 422,
      y: 486,
      glowColor: !hc.firstSummon || trialAvailable ? 0xf59b42 : 0x9b6bff,
      badgeText: !hc.firstSummon ? 'Алтарь • 1-й призыв!' : trialAvailable ? 'Алтарь • Волк!' : 'Алтарь',
      badgeColor: !hc.firstSummon || trialAvailable ? 0xf59b42 : 0x9b6bff,
      onInteract: () => ui?.openModal('altar', {
        tab: 'lunar',
      }),
    }));

    // 3. Книжный шкаф / Гримуар расследования (верх центр)
    st.wall = this.stage.addProp(at('wall', {
      id: 'station_wall',
      texture: 'prop_investigation_wall',
      x: 270,
      y: 356,
      glowColor: 0x9b6bff,
      badgeText: 'Книга Ясны',
      badgeColor: 0x9b6bff,
      onInteract: () => ui?.openBook('story'),
    }));

    // 4. Древние врата в Башню испытаний (верх лево)
    st.tower = this.stage.addProp(at('tower', {
      id: 'station_tower',
      texture: 'prop_tower_portal',
      x: 96,
      y: 360,
      glowColor: 0x9b6bff,
      badgeText: 'Башня',
      badgeColor: 0x9b6bff,
      onInteract: () => ui?.openModal('map_tower', { tab: 'tower' }),
    }));

    // 5. Золотой дуэльный круг Арены на полу (верх право)
    // Круг ведьм (Арена) открывается после главы 1 (этап 1 v2: лишнее на дворе скрыто)
    if (gameState.features.arena) st.arena = this.stage.addProp(at('arena', {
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
    }));

    // 6. Доска поручений (слева внизу) + бумажная птичка при открытых делах
    const openCases = contentConfig.noticeBoardCases.length - gameState.data.casesCompleted.length;
    st.board = this.stage.addProp(at('board', {
      id: 'station_board',
      texture: 'prop_notice_board',
      x: 92,
      y: 650,
      glowColor: openCases > 0 ? 0xffbe55 : null,
      badgeText: openCases > 0 ? `Дела (${openCases})` : 'Дела',
      badgeColor: 0xd4a44c,
      onInteract: () => ui?.openBook('cases'),
    }));
    if (openCases > 0) {
      this.stage.addProp({
        id: 'paper_bird',
        texture: 'prop_paper_bird',
        x: painted ? 128 : 132,
        y: painted ? 596 : 602,
        bob: true,
        collides: false,
      });
    }

    // 7. Заезжий торговец (живописный спрайт из v1 справа внизу)
    // На нарисованном фоне торговец из пакета 1 стоит у своего сундука; без него касается сам сундук
    const traderPainted = painted && manifest.assets.npc_trader?.art;
    const traderSpec = {
      id: 'station_trader',
      texture: 'npc_trader',
      x: 446,
      y: 652,
      bob: true,
      badgeText: 'Торговец',
      badgeColor: 0xc87a42,
      onInteract: () => ui?.openModal('shop', { tab: 'trader' }),
    };
    st.trader = this.stage.addProp(traderPainted
      ? { ...traderSpec, ...HUB_TRADER_PAINTED }
      : at('trader', traderSpec));

    // 8. Кот-хранитель и Моховой Барсук на ковре
    this.stage.addProp({
      id: 'hub_cat',
      texture: 'npc_cat_keeper',
      x: 196,
      y: 576,
      bob: true,
      onInteract: () => {
        const h = gameState.data.habitChecklist;
        ui?.showDialogue({
          speaker: 'Кот-хранитель',
          portrait: 'portrait_cat_keeper',
          text: !h.firstSummon
            ? 'Загляни к Алтарю — там ждёт твой первый спутник!'
            : !h.firstCauldron
              ? 'Свари первый отвар в Котле — и Барсук станет крепче.'
              : !h.firstHeroAtk
                ? 'Теперь усиль свою магию в Котле — и айда по следам печати.'
                : 'Следы печати ведут на Светлячковую опушку. Не забудь собрать 12-часовой урожай!',
        });
      },
    });
    if (gameState.data.units.fam_badger.unlocked) {
      this.stage.addProp({ texture: 'fam_badger_idle', x: painted ? 296 : 344, y: painted ? 452 : 584, bob: true });
    }

    // 9. Выход на Поляны (снизу центр)
    const anyHarvestReady = gameState.data.worldState.masteredGlades.some((gid) => gameState.isGladeHarvestReady(gid));
    st.exit = this.stage.addProp(at('exit', {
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
    }));

    ui?.setMode('world', {
      scene: this,
      locationTitle: 'Хижина чародея',
      highlightSight: false,
      onSight: () => this._onSightButton(ui),
      onTravel: (loc) => this._travelTo(loc),
      onStartCombat: (spec) => this.scene.start('CombatScene', spec),
    });

    // Пошаговое раскрытие: пока Хижина не обустроена, подписан только объект текущей цели.
    this.stations = st;
    this.stationBadges = Object.fromEntries(Object.entries(st).map(([k, p]) => [k, { text: p.badgeText, color: p.badgeColor }]));
    this.setupWasComplete = gameState.hutSetup.complete;
    this._refreshSetupFocus();

    // Первый вход: выбор героя одним касанием (кем ты будешь в этой истории).
    if (this.registry.get('heroChoicePending') && !gameState.data.heroChosen) {
      this.registry.set('heroChoicePending', false);
      ui?.openModal('hero_choice', {
        onPick: (g) => {
          this.stage.spawnBurst(this.stage.hero.x, this.stage.hero.y - 40, 0xffbe55, 18);
          ui?.showDialogue({
            speaker: 'Кот-хранитель',
            portrait: 'portrait_cat_keeper',
            text: g === 'warlock'
              ? 'Колдун, значит. Хижина рада хозяину! Начнём с Алтаря — там ждёт спутник.'
              : 'Ведьма, значит. Хижина рада хозяйке! Начнём с Алтаря — там ждёт спутник.',
          });
        },
      });
    }
  }

  /** Какая станция отвечает за текущий шаг «Обустройства Хижины». */
  _setupFocusKey(stepId) {
    return { first_summon: 'altar', first_cauldron: 'cauldron', first_hero_atk: 'cauldron' }[stepId] || null;
  }

  _refreshSetupFocus() {
    const st = this.stations;
    if (!st || !this.stage) return;
    const setup = gameState.hutSetup;
    const focus = setup.complete ? null : this._setupFocusKey(setup.current?.id);
    const focusText = {
      first_summon: 'Алтарь • 1-й призыв!',
      first_cauldron: 'Котёл • Сварить!',
      first_hero_atk: 'Котёл • Сила магии',
    }[setup.current?.id];

    const sig = `${setup.complete}|${setup.current?.id}`;
    if (sig === this._setupSig) return;
    this._setupSig = sig;

    for (const [key, prop] of Object.entries(st)) {
      const base = this.stationBadges[key];
      if (setup.complete) {
        this._setBadge(prop, key === 'altar' ? (gameState.data.mythicTrialDone || !gameState.features.starAltar ? 'Алтарь' : 'Алтарь • Волк!')
          : key === 'cauldron' ? 'Котёл' : base.text, base.color);
      } else if (key === focus) {
        this._setBadge(prop, focusText, 0xf59b42);
      } else {
        this._setBadge(prop, null);
      }
    }
    // Арена до обустройства — просто узор на полу.
    if (st.arena) st.arena.onInteract = setup.complete ? () => this.registry.get('ui')?.openModal('arena') : null;

    if (focus) {
      const p = st[focus];
      this._showTapHint(p.x, p.y - p.dh * 0.45);
    } else {
      this._hideTapHint();
    }

    if (setup.complete && !this.setupWasComplete) {
      this.setupWasComplete = true;
      this.pendingCelebrate = gameState.markHutSetupCelebrated();
    }
  }

  /** Финал обустройства: Кот подводит итог и указывает дальше по следу (конец на подъёме). */
  _celebrateHutSetup() {
    const ui = this.registry.get('ui');
    const exit = this.stations?.exit;
    if (!exit) return;
    audioAnchors.playVictoryCoins();
    this.stage.spawnBurst(this.stage.hero.x, this.stage.hero.y - 50, 0x5ec46a, 22);
    this._setBadge(exit, 'По следу печати →', 0x5ec46a);
    this._showTapHint(exit.x, exit.y - 40);
    ui?.showDialogue({
      speaker: 'Кот-хранитель',
      portrait: 'portrait_cat_keeper',
      text: contentConfig.hutSetup.doneLine,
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
    if (this.pendingCelebrate && !this.registry.get('ui')?.modal) {
      this.pendingCelebrate = false;
      this._celebrateHutSetup();
    }
  }
}
