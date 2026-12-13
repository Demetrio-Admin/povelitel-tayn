/**
 * src/next/combat/SquadCombatScene.js — бой прототипа в новой версии (этап 1): визуализатор детерминированного
 * engine/combatSim.js (540×960). Сцена из прототипа (src/v2/scenes/CombatScene.js); в новой версии её запускает враг
 * в мире основной игры (ExplorationScene.startCombat → meta из worldCombat.js), а после боя она будит мир.
 *
 * Поддерживает:
 *   - режимы tutorial, glade, tower и arena;
 *   - ручное управление только главным героем (2 заклинания + 1–2 боевых зелья + выбор цели тапом);
 *   - честный переключатель «Авто» (скрыт в учебном бою) и «×2»;
 *   - читаемый бой: намерения врагов с отсчётом, все метки «пасов» с таймерами, кольцо готовой
 *     реакции под врагом, луч паса от спутника к цели, вспышки и числа урона на самой цели;
 *   - автоматическую сверку записанного actionsLog через replayEncounter по итогам боя.
 *
 * Сцена только показывает бой: всё, что она рисует, выводится из состояния движка и его событий
 * и не влияет на расчёт (digest боя не зависит от показа).
 */

import Phaser from 'phaser';
import balanceConfig from '../game/config.js';
import contentConfig from '../../../config/content.config.json';
import manifest from '../config/prototypeArt.js';
import { BUD_FIRE, startEncounter, replayEncounter } from './firstGladeEngine.js';
import { gladeCue, firstGladeDefeat } from './gladeCue.js';
import { BUD_LESSON, isFirstGladeFight } from '../config/chapterCombat.js';
import { gameState } from '../game/GameState.js';
import { audioAnchors } from '../dom/audio/AudioAnchors.js';
const WORLD_W = 540, WORLD_H = 960;   // раскладка поля боя прототипа (540×960), растягивается fitView
import { centerFixedLayout } from './fitView.js';
import { services } from '../services.js';
import { MSG } from '../state/EventBus.js';

const VIEW = contentConfig.combatView;

const TAG_ICONS = {
  frost: 'tag_frost',
  heat: 'tag_heat',
  spores: 'tag_spores',
  lunar_mark: 'tag_lunar_mark',
  knockdown: 'tag_knockdown',
  mirror: 'tag_mirror',
};

/** Какую метку вешает «пас» каждого спутника (по engine/combatSim.js). */
const PASS_TAG = {
  fam_badger: 'knockdown',
  fam_fox: 'heat',
  fam_owl: 'lunar_mark',
  fam_raven: 'frost',
  fam_hedgehog: 'spores',
  fam_ash_wolf: 'heat',
  fam_mirror_lynx: 'mirror',
};

// Строй: ноги юнитов. Передний ряд ближе к центру, задний — к краю. Нижняя граница поля ~690.
// Враги стоят «ёлочкой»: соседи разнесены и по высоте, и по ширине, чтобы метки над головой
// не ложились на соседа.
const ENEMY_FRONT = {
  1: [[372, 620]],
  2: [[350, 655], [452, 505]],
  3: [[342, 675], [458, 560], [350, 430]],
  4: [[338, 690], [458, 600], [342, 480], [458, 380]],
};
// Если есть задний ряд: передний — колонкой слева, задний — колонкой справа, в промежутках по высоте.
const MIXED_FRONT_X = 348;
const MIXED_BACK_X = 458;
const MIXED_FRONT_Y = { 1: [585], 2: [665, 455], 3: [685, 545, 405] };
const MIXED_BACK_Y = {
  1: { 1: [430], 2: [560], 3: [615] },
  2: { 1: [420, 675], 2: [560, 350], 3: [615, 475] },
  3: { 1: [390, 530, 680], 2: [560, 350, 690], 3: [615, 475, 345] },
};
// Безопасный отступ от края: при наезде камеры на реакции (×1,06) края кадра срезаются
const EDGE = 26;
const PLAYER_HERO = [96, 600];
// Этап 2: 4 места в отряде — четвёртый ряд не наезжает на героя
const PLAYER_FRONT = {
  1: [[206, 630]], 2: [[204, 665], [214, 500]], 3: [[196, 680], [206, 560], [216, 440]],
  4: [[192, 705], [204, 595], [214, 485], [222, 378]],
};
const PLAYER_BACK = {
  1: [[138, 440]], 2: [[140, 430], [150, 690]], 3: [[132, 420], [146, 690], [60, 450]],
  4: [[132, 410], [146, 700], [56, 455], [48, 760]],
};

function hexToInt(hex) {
  return parseInt(String(hex || '#ffffff').replace('#', ''), 16);
}

export class CombatScene extends Phaser.Scene {
  constructor() {
    super('CombatScene');
  }

  init(data = {}) {
    this.meta = {
      mode: data.mode || 'glade',
      gladeId: data.gladeId || 'glade_1',
      guardId: data.guardId || null,
      floor: data.floor || 1,
      title: data.title || 'Бой',
      returnScene: data.returnScene || 'HubScene',
      returnData: data.returnData || null,
      zoneId: data.zoneId || null,
      groupId: data.groupId || null,
      enemies: data.enemies || null,
      tier: data.tier || null,
      defender: data.defender || null,
      defenderSquad: data.defenderSquad || data.defender?.defenseSquad || null,
      enemyLevel: data.enemyLevel ?? null,
      guardLevel: data.guardLevel ?? null,
      huntTarget: data.huntTarget || null,
      depth: data.depth || null,
      riftLevel: data.riftLevel || null,
      riftTraits: data.riftTraits || null,
      prepDone: !!data.prepDone,
      // Новая версия: враг мира основной игры (см. worldCombat.js)
      spawnId: data.spawnId || null,
      enemyType: data.enemyType || null,
      boss: !!data.boss,
    };
  }

  /** Арт боя прототипа (герой, фамильяры, кошмары, фоны, метки) грузится при первом бое, а не на старте игры. */
  preload() {
    const need = (key) => {
      const e = manifest.assets[key];
      return e && !e.lazy && e.status !== 'missing' && !this.textures.exists(key);
    };
    const COMBAT_ART = /^(hero_|fam_|enemy_|boss_|guardian_|tag_|vfx_|bg_combat)/;
    for (const key of Object.keys(manifest.assets)) if (COMBAT_ART.test(key) && need(key)) this.load.image(key, manifest.assets[key].path);
  }

  /** Выход из боя: мир основной игры просыпается с итогом (победа — враг побеждён, поражение — ждёт повтора). */
  _leave(result = 'retreat', extra = {}) {
    if (this.meta.returnScene !== 'ExplorationScene') {
      this.scene.start(this.meta.returnScene, { gladeId: this.meta.gladeId, ...(this.meta.returnData || {}), ...extra });
      return;
    }
    this.ui?.setMode('overlay');
    services.mode = 'exploration';
    if (this.scene.isSleeping('UIScene')) this.scene.wake('UIScene');
    this.scene.wake('ExplorationScene', { result, spawnId: this.meta.spawnId, ...extra });
    this.scene.stop();
  }

  create() {
    const ui = this.registry.get('ui');
    this.ui = ui;
    this.speedMult = 1;
    this.autoEnabled = false;
    this.selectedEnemyIdx = 0;
    this.simAccum = 0;
    this.lastWaveIdx = -1;
    this.lastEventIdx = 0;
    this.handledEnd = false;
    this.cardShown = false;
    this.hitStopSec = 0;
    // Тренер учебного боя: ждём «пас» Барсука -> пауза на метке -> первая реакция -> свободный бой
    this.coachPhase = this.meta.mode === 'tutorial' ? 'wait' : 'free';
    this.coachFlashText = null;
    this.telegraphHits = 0;
    this.firstGlade = isFirstGladeFight(this.meta);

    // Музыку ведёт AudioManager основной игры; интерфейс мира спит, пока идёт бой (HUD боя — DOM прототипа)
    services.mode = 'combat';
    services.audio?.setMusic('combat');
    services.audio?.holdCombat(false);
    services.bus?.emit(MSG.UI_MODE, 'combat');
    if (this.scene.isActive('UIScene')) this.scene.sleep('UIScene');
    gameState.data.heroGender = services.state?.data?.heroId === 'warlock' ? 'warlock' : 'witch';
    this._makeGlyphTextures();

    const bgKey = this.meta.mode === 'tower'
      ? (this.meta.floor > 25 ? 'bg_combat_tower_deep' : 'bg_combat_tower')
      : this.meta.mode === 'rift'
        ? 'bg_combat_rift'
      : this.meta.mode === 'arena'
        ? 'bg_combat_circle'
        : ({ glade_2: 'bg_combat_mushroom', glade_3: 'bg_combat_pond', glade_4: 'bg_combat_mill' }[this.meta.gladeId] || 'bg_combat_forest');

    const bg = this.add.image(WORLD_W / 2, WORLD_H / 2, bgKey)
      .setDisplaySize(WORLD_W, WORLD_H)
      .setDepth(0);
    // Высокий экран: поле боя 540×960 по центру, фон закрывает весь экран
    centerFixedLayout(this, { cover: bg });
    if (bgKey === 'bg_combat_forest' || bgKey === 'bg_combat_mushroom' || bgKey === 'bg_combat_pond') this._addForestFireflies();

    // Сборка спецификации боя для CombatEngine
    const seed = (Date.now() & 0x7fffffff) || 1337;
    const isTutorial = this.meta.mode === 'tutorial';
    const isMythicTrial = this.meta.mode === 'mythic_trial';
    const rawSquad = gameState.squadSpec;
    const squadSpec = {
      ...rawSquad,
      hero: { ...rawSquad.hero },
      spells: [...rawSquad.spells],
      familiars: rawSquad.familiars.map((f) => ({ ...f })),
      amulets: rawSquad.amulets.map((a) => ({ ...a })),
      potions: { ...rawSquad.potions },
    };

    if (isTutorial) {
      // Даже после редактирования отряда в Книге на крыльце доступны оба участника связки.
      squadSpec.spells = ['spell_fire'];
      squadSpec.familiars = [squadSpec.familiars.find((f) => f.id === 'fam_badger') || { id: 'fam_badger', rank: 'white', stars: 1 }];
    }
    if (isMythicTrial) {
      // Пробный Мифический бой: выдаём игроку Пепельного Волка 3★ (Синий ранг) на 1 бой!
      const trialWolf = { id: 'fam_ash_wolf', rank: 'blue', stars: 3 };
      const withoutWolf = squadSpec.familiars.filter((f) => f.id !== 'fam_ash_wolf').slice(0, 2);
      squadSpec.familiars = [trialWolf, ...withoutWolf];
      squadSpec.hero.rank = squadSpec.hero.rank === 'white' ? 'green' : squadSpec.hero.rank;
      if (!squadSpec.spells.includes('spell_fire')) squadSpec.spells.unshift('spell_fire');
    }

    // Этап 3: бой с решениями (уровни кошмаров, карты паузы, «Чары», зелье в дорогу)
    this.decisions = !isTutorial && !isMythicTrial && gameState.usesDecisions(this.meta);
    this.engineSpec = this.decisions
      ? gameState.engineSpecFor(this.meta, { seed, controlMode: 'interactive' })
      : {
        mode: isTutorial || isMythicTrial ? 'glade' : this.meta.mode,
        gladeId: isMythicTrial ? 'glade_1' : this.meta.gladeId,
        tutorial: isTutorial,
        floor: this.meta.floor,
        seed,
        controlMode: 'interactive',
        playerSquad: squadSpec,
        defenderSquad: this.meta.defenderSquad,
      };

    // Этап 3: числа боя на этот бой — заклинания открытых сил на их уровнях, с приёмами (gameState.combatCfg)
    this.combatCfg = gameState.combatCfg(this.meta);
    this.engine = startEncounter(this.combatCfg, this.engineSpec);
    this.budLesson = this.engineSpec.firstGlade && this.meta.groupId === BUD_LESSON && !gameState.storyFlag('budLesson');

    this.playerViews = [];
    this.enemyViews = [];

    // Кольцо выбранной цели на враге
    this.targetRing = this.add.ellipse(0, 0, 96, 30)
      .setStrokeStyle(3, 0xffbe55, 0.95)
      .setFillStyle(0xffbe55, 0.1)
      .setDepth(18);
    this.tweens.add({
      targets: this.targetRing,
      scaleX: { from: 0.95, to: 1.08 },
      scaleY: { from: 0.95, to: 1.08 },
      duration: 700,
      yoyo: true,
      repeat: -1,
    });

    this._renderSide('player');
    this._renderSide('enemy');
    this.lastWaveIdx = this.engine.waveIndex;

    // Запускаем HTML/CSS HUD боя
    ui?.setMode('combat', {
      title: this.meta.title,
      isTutorial,
      firstGlade: this.firstGlade,
      spells: this.engine.playerSpells,
      potions: isTutorial ? {} : this.engine.playerPotions,
      onCastSpell: (spellId) => this._handlePlayerSpell(spellId),
      onUsePotion: (potionId) => this._handlePlayerPotion(potionId),
      decisions: this.decisions,
      catDecides: !['glade', 'world'].includes(this.meta.mode),
      onCharms: () => { if (this.engine.charms >= balanceConfig.charms.max) this.engine.interactiveQueue.push({ type: 'charms' }); },
      onToggleAuto: () => {
        if (isTutorial) return false;
        this.autoEnabled = !this.autoEnabled;
        this.engine.controlMode = this.autoEnabled ? 'auto' : 'interactive';
        return this.autoEnabled;
      },
      onToggleSpeed: () => {
        this.speedMult = this.speedMult === 1 ? 2 : 1;
        return this.speedMult;
      },
      onRetreat: () => {
        if (isTutorial) return;
        this._leave('retreat');
      },
    });
    this._syncCombatHud();

    // «Сборы» перед боем: враги, свойства, сила и цвет, совет кота, зелье в дорогу, быстрая победа
    this.paused = false;
    if (this.decisions && !this.meta.prepDone && ui?.openPrep) {
      this.paused = true;
      services.audio?.holdCombat(true);
      ui.openPrep(this.meta, {
        onGo: () => this.scene.restart({ ...this.meta, prepDone: true }),
        onQuickWin: () => this._quickWin(),
        onBack: () => this._leave('retreat'),
      });
    }
    // Этап 8: новая сила сразу в деле — первый бой после стража Пруда и Мельника (дизайн 8.3)
    if (!this.paused) {
      const spells = gameState.data.unlockedSpells;
      const tip = spells.includes('spell_ice') && !gameState.data.combatTips?.power_ice ? ['power_ice', 'Лёд: заморозь огонёк, пока не взорвался. Жар + Лёд = Клубы пара!']
        : spells.includes('spell_whirlwind') && !gameState.data.combatTips?.power_whirlwind ? ['power_whirlwind', 'Вихрь сдувает мучную пыль и сбивает с ног. Попробуй!'] : null;
      if (tip) this.time.delayedCall(1200, () => this._tipOnce(tip[0], tip[1]));
    }
  }

  _quickWin() {
    const r = gameState.act('quick_win', { meta: this.meta });
    if (!r.ok) return;
    this.handledEnd = true;
    services.audio?.holdCombat(true);
    this.ui?.showCombatResult({
      meta: this.meta,
      result: r.result,
      rewards: r.rewards,
      replayMatched: true,
      quick: true,
      onContinue: () => this._leave(r.result.victory ? 'victory' : 'defeat'),
      onRetry: () => this.scene.restart({ ...this.meta, prepDone: false }),
    });
  }

  // -------------------------------------------------------------------------
  // Процедурные значки намерений (без новых файлов: вес бандла не растёт)
  // -------------------------------------------------------------------------

  _makeGlyphTextures() {
    const S = 44;
    const make = (key, draw) => {
      if (this.textures.exists(key)) return;
      const g = this.make.graphics({ x: 0, y: 0 }, false);
      draw(g);
      g.generateTexture(key, S, S);
      g.destroy();
    };
    // Удар: три когтистых росчерка
    make('ix_strike', (g) => {
      g.lineStyle(5, 0xff5a4e, 1);
      for (let i = 0; i < 3; i++) {
        g.beginPath();
        g.moveTo(12 + i * 9, 8);
        g.lineTo(6 + i * 9, 36);
        g.strokePath();
      }
    });
    // Щит
    make('ix_shield', (g) => {
      g.fillStyle(0x4fc3f7, 1);
      g.beginPath();
      g.moveTo(22, 5); g.lineTo(37, 11); g.lineTo(35, 26); g.lineTo(22, 39); g.lineTo(9, 26); g.lineTo(7, 11);
      g.closePath();
      g.fillPath();
      g.lineStyle(3, 0xeaf7ff, 0.9);
      g.strokePath();
    });
    // Опасность: треугольник с восклицательным знаком
    make('ix_telegraph', (g) => {
      g.fillStyle(0xff3b4e, 1);
      g.fillTriangle(22, 4, 41, 39, 3, 39);
      g.fillStyle(0x1f140e, 1);
      g.fillRect(19.5, 14, 5, 14);
      g.fillCircle(22, 33, 3);
    });
    // Оглушение: звёзды
    make('ix_stunned', (g) => {
      g.fillStyle(0xffd36e, 1);
      const star = (cx, cy, r) => {
        const pts = [];
        for (let i = 0; i < 10; i++) {
          const a = -Math.PI / 2 + (i * Math.PI) / 5;
          const rr = i % 2 === 0 ? r : r * 0.45;
          pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr });
        }
        g.fillPoints(pts, true);
      };
      star(14, 18, 11);
      star(31, 27, 9);
    });
    // Заморозка: снежинка
    make('ix_frozen', (g) => {
      g.lineStyle(4, 0x9fe4ff, 1);
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        g.beginPath();
        g.moveTo(22 + Math.cos(a) * 17, 22 + Math.sin(a) * 17);
        g.lineTo(22 - Math.cos(a) * 17, 22 - Math.sin(a) * 17);
        g.strokePath();
      }
    });
    // Промах (ослеплён паром): перечёркнутый глаз
    make('ix_blind', (g) => {
      g.lineStyle(4, 0xd8e6ee, 1);
      g.strokeEllipse(22, 22, 32, 18);
      g.fillStyle(0xd8e6ee, 1);
      g.fillCircle(22, 22, 5);
      g.lineStyle(4, 0xff5a4e, 1);
      g.beginPath(); g.moveTo(8, 36); g.lineTo(36, 8); g.strokePath();
    });
  }

  _addForestFireflies() {
    for (let i = 0; i < 10; i++) {
      const fx = 36 + Math.random() * (WORLD_W - 72);
      const fy = 180 + Math.random() * 540;
      const dot = this.add.circle(fx, fy, 2.2 + Math.random() * 1.8, 0xffd56e, 0.65).setDepth(6);
      this.tweens.add({
        targets: dot,
        x: fx + (Math.random() - 0.5) * 32,
        y: fy + (Math.random() - 0.5) * 26,
        alpha: { from: 0.2, to: 0.8 },
        duration: 1800 + Math.random() * 1400,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  _textureForUnit(u) {
    if (u.isHero) {
      return gameState.data.heroGender === 'warlock' ? 'hero_warlock_side' : 'hero_witch_side';
    }
    const idleKey = `${u.id}_idle`;
    if (this.textures.exists(idleKey)) return idleKey;
    return 'fam_badger_idle';
  }

  _displaySizeForUnit(u) {
    if (u.isHero) return this._heroCombatSize(this._textureForUnit(u));
    const idleKey = `${u.id}_idle`;
    const meta = manifest.assets[idleKey];
    // Ступень кошмара (этап 3): матёрый и вожак крупнее — арт тот же
    const k = balanceConfig.monsters?.tiers?.[u.tier]?.scale || 1;
    if (meta) return [Math.round(meta.displayW * k), Math.round(meta.displayH * k)];
    return [Math.round(92 * k), Math.round(96 * k)];
  }

  /**
   * Раздел 7.2: герой в бою ростом 140 px по позе «вбок». Остальные позы (каст) масштабируются тем же
   * множителем, поэтому смена позы не меняет рост. Старые позы без данных в манифесте — 97×140.
   */
  _heroCombatSize(key) {
    const side = manifest.assets[this._textureForUnit({ isHero: true })];
    const meta = manifest.assets[key];
    if (!side?.displayH || !meta?.displayH) return [97, 140];
    const k = 140 / side.displayH;
    return [Math.round(meta.displayW * k), Math.round(meta.displayH * k)];
  }

  /**
   * Короткая смена позы (заклинание героя, пас спутника, удар врага), если поза есть в пакете арта.
   * Позы одного персонажа импортированы в общем масштабе: размер пересчитывается от позы покоя.
   */
  _swapPose(v, poseKey, ms = 520) {
    if (!v?.sprite?.active || manifest.assets[poseKey]?.status !== 'ready' || !this.textures.exists(poseKey)) return;
    const idleKey = this._textureForUnit(v.unit);
    const idle = manifest.assets[idleKey];
    const pose = manifest.assets[poseKey];
    if (!idle?.displayH) return;
    const [, idleH] = this._displaySizeForUnit(v.unit);
    const k = idleH / idle.displayH;
    v.sprite.setTexture(poseKey).setDisplaySize(Math.round(pose.displayW * k), Math.round(pose.displayH * k));
    this._markRest(v);
    v.poseTimer?.remove(false);
    v.poseTimer = this.time.delayedCall(ms, () => this._restorePose(v));
  }

  _restorePose(v) {
    v.poseTimer?.remove(false);
    if (!v.sprite?.active) return;
    v.sprite.setTexture(this._textureForUnit(v.unit)).setDisplaySize(...this._displaySizeForUnit(v.unit));
    this._markRest(v);
  }

  /** Новый размер позы — новая точка отсчёта для дыхания. */
  _markRest(v) {
    v.restSX = v.sprite.scaleX;
    v.restSY = v.sprite.scaleY;
  }

  /**
   * Живость в покое без покадровой анимации: вдох-выдох (вытягивание по высоте с поджатием по ширине),
   * короткий «выдох» паса и покачивание парящих. Только масштаб и высота: сдвиги по x (вздрагивание,
   * выпад) остаются за твинами.
   */
  _breathe(dtSec) {
    const t = this.time.now / 1000;
    const ia = VIEW.idleMotion || {};
    for (const v of [...this.playerViews, ...this.enemyViews]) {
      if (!v.sprite?.active || !v.restSX) continue;
      if (!v.unit.alive) {
        v.sprite.setScale(v.restSX, v.restSY);
        continue;
      }
      const w = Math.sin(t * (Math.PI * 2) / (ia.breathSec || 2.6) + v.breathPhase);
      const amp = v.unit.side === 'enemy' ? (ia.enemyAmp ?? 0.03) : (ia.allyAmp ?? 0.018);
      v.pulse = 1 + (v.pulse - 1) * Math.max(0, 1 - dtSec * 6);
      v.sprite.setScale(v.restSX * (1 - w * amp * 0.5), v.restSY * (1 + w * amp) * v.pulse);
      if (v.floats) v.sprite.y = v.baseY - (ia.floatLift ?? 10) - Math.sin(t * 2.1 + v.breathPhase) * (ia.floatAmp ?? 6);
    }
  }

  _heroCastPose() {
    const hero = this.playerViews.find((v) => v.unit.isHero);
    if (hero) this._swapPose(hero, gameState.data.heroGender === 'warlock' ? 'hero_warlock_cast' : 'hero_witch_cast');
  }

  /** Позиции ног по строю: передний ряд ближе к центру, задний дальше, без наложений полос. */
  _layout(side, units) {
    const pos = new Array(units.length);
    if (side === 'player') {
      const front = [];
      const back = [];
      units.forEach((u, i) => {
        if (u.isHero) pos[i] = PLAYER_HERO;
        else (u.row === 'front' ? front : back).push(i);
      });
      const place = (list, table) => list.forEach((i, k) => { pos[i] = (table[list.length] || table[4])[k] || table[4][k % 4]; });
      place(front, PLAYER_FRONT);
      place(back, PLAYER_BACK);
      return pos;
    }
    const front = [];
    const back = [];
    units.forEach((u, i) => ((u.row === 'back' ? back : front).push(i)));
    if (!front.length && back.length) front.push(back.shift());
    if (!back.length || front.length > 3 || back.length > 3) {
      const all = [...front, ...back];
      all.forEach((i, k) => { pos[i] = (ENEMY_FRONT[all.length] || ENEMY_FRONT[4])[k] || ENEMY_FRONT[4][k % 4]; });
      return pos;
    }
    front.forEach((i, k) => { pos[i] = [MIXED_FRONT_X, MIXED_FRONT_Y[front.length][k]]; });
    back.forEach((i, k) => { pos[i] = [MIXED_BACK_X, MIXED_BACK_Y[back.length][front.length][k]]; });
    return pos;
  }

  _renderSide(side) {
    const isPlayer = side === 'player';
    const oldList = isPlayer ? this.playerViews : this.enemyViews;
    for (const v of oldList) v.destroy();

    const units = isPlayer ? this.engine.players : this.engine.enemies;
    const layout = this._layout(side, units);
    const created = [];

    units.forEach((u, idx) => {
      const [px, py] = layout[idx];
      const tex = this._textureForUnit(u);
      const [dw, dh] = this._displaySizeForUnit(u);
      const objs = [];
      const keep = (o) => { objs.push(o); return o; };

      const shadow = keep(this.add.ellipse(px, py - 2, dw * 0.72, 20, 0x120a06, 0.5).setDepth(10));

      // Кольцо готовой реакции под врагом (цвет реакции, пульсирует)
      const rxRing = keep(this.add.ellipse(px, py - 2, dw * 1.05, 34)
        .setStrokeStyle(4, 0xffd36e, 1)
        .setFillStyle(0xffd36e, 0.14)
        .setDepth(16)
        .setVisible(false));

      // Телеграф: красный диск растёт до полного круга к моменту удара
      const tgRing = keep(this.add.ellipse(px, py - 2, dw * 1.35, 50).setStrokeStyle(3, 0xff3b4e, 1).setDepth(15).setVisible(false));
      const tgFill = keep(this.add.ellipse(px, py - 2, dw * 1.35, 50, 0xff3b4e, 0.28).setDepth(15).setVisible(false));

      // Подзарядка паса спутника: тёплое свечение у ног
      const charge = keep(this.add.ellipse(px, py - 4, dw * 0.95, 26, 0xffd36e, 0).setDepth(14));

      // Тот же зелёный бутон в уроке, у матёрых и у Терновницы. Область касания
      // чуть шире венчика; при закрытом бутоне она не перехватывает выбор врага.
      let bud = null;
      if (this.engineSpec.firstGlade && !isPlayer && u.traits.includes('healing')) {
        const flower = this.add.graphics();
        flower.fillStyle(0x43dc99, 0.26).fillCircle(0, 0, 41);
        flower.fillStyle(0x103631, 0.94).fillCircle(0, 0, 32);
        flower.lineStyle(2, 0xf3da8c, 1).strokeCircle(0, 0, 31);
        flower.fillStyle(0x389370, 1).fillEllipse(-11, 6, 19, 28).fillEllipse(11, 6, 19, 28);
        flower.fillStyle(0xa6ffb1, 1).fillEllipse(-11, 2, 15, 23).fillEllipse(11, 2, 15, 23);
        flower.fillStyle(0xffed9f, 1).fillEllipse(0, -6, 14, 33);
        flower.fillStyle(0xfffee4, 1).fillEllipse(0, -10, 7, 18);
        bud = keep(this.add.container(px, py - dh * 0.43, [flower]).setDepth(902).setVisible(false));
        bud.setInteractive(new Phaser.Geom.Circle(0, 0, 47), Phaser.Geom.Circle.Contains);
        bud.input.cursor = 'pointer';
        bud.on('pointerdown', () => {
          if (this.engine.openBud === u) this._handlePlayerSpell('spell_fire', true);
        });
      }
      const flame = !isPlayer && this.combatCfg.spells.spell_fire?.burnSec
        ? keep(this.add.image(px - dw * 0.34, py - dh * 0.24, 'tag_heat').setDisplaySize(31, 31).setDepth(506).setVisible(false)) : null;

      const sprite = keep(this.add.image(px, py, tex)
        .setOrigin(0.5, 1)
        .setDisplaySize(dw, dh)
        .setDepth(100 + py));
      // Враги смотрят влево, на отряд. Арт пакетов так и нарисован (faces: left); старый спрайт,
      // нарисованный лицом вправо (faces: right), зеркалим. Герой-соперник (не шаблон врага) — всегда зеркально.
      const facesRight = manifest.assets[tex]?.faces === 'right';
      if (!isPlayer && (!u.isEnemyTemplate || facesRight)) sprite.setFlipX(true);

      // Полоса HP + щита под ногами
      const barW = Math.max(70, Math.min(112, dw * 0.82));
      const barY = py + 12;
      const barBg = keep(this.add.rectangle(px, barY, barW + 4, 10, 0x1f140e, 0.92)
        .setStrokeStyle(1.5, 0xd4a44c, 0.85)
        .setDepth(500));
      const hpFill = keep(this.add.rectangle(px - barW / 2, barY, barW, 6, isPlayer ? 0x5ec46a : 0xff3b4e)
        .setOrigin(0, 0.5)
        .setDepth(501));
      const shieldFill = keep(this.add.rectangle(px - barW / 2, barY - 4, 0, 3, 0x4fc3f7)
        .setOrigin(0, 0.5)
        .setDepth(502));

      // Уровень, ступень и свойства кошмара под полосой (этап 3)
      if (!isPlayer && (u.level != null || u.traits?.length)) {
        const T = balanceConfig.monsters?.traits || {};
        const crown = u.tier === 'leader' ? '♛ ' : u.tier === 'veteran' ? '◆ ' : '';
        const tr = (u.traits || []).map((t) => T[t]?.name).filter(Boolean).join(' · ');
        keep(this.add.text(px, barY + 30, `${crown}${u.level != null ? `ур. ${u.level}` : ''}${tr ? `  ${tr}` : ''}`, {
          fontFamily: '"PT Sans", sans-serif', fontSize: '12px', color: u.tier === 'leader' ? '#bfe6ff' : u.tier === 'veteran' ? '#ffd9a0' : '#f5ebd6', stroke: '#1f140e', strokeThickness: 3,
        }).setOrigin(0.5).setDepth(503));
        if (u.tier && u.tier !== 'common') sprite.setTint(u.tier === 'leader' ? 0xd8f0ff : 0xffe6c0);
      }

      // Над головой: метки (слева) и намерение (справа)
      const headY = py - dh - 8;
      const tagSlots = [];
      for (let k = 0; k < 3; k++) {
        const bg = keep(this.add.circle(0, headY, 17, 0x1f140e, 0.92).setStrokeStyle(2, 0xd4a44c, 0.9).setDepth(520).setVisible(false));
        const arc = keep(this.add.graphics().setDepth(521).setVisible(false));
        const icon = keep(this.add.image(0, headY, 'tag_knockdown').setDisplaySize(26, 26).setDepth(522).setVisible(false));
        tagSlots.push({ bg, arc, icon, tag: null });
      }

      const intentBg = keep(this.add.rectangle(0, headY, 74, 30, 0x1f140e, 0.94)
        .setStrokeStyle(2, 0xff5a4e, 0.95)
        .setDepth(523)
        .setVisible(false));
      const intentIcon = keep(this.add.image(0, headY, 'ix_strike').setDisplaySize(24, 24).setDepth(524).setVisible(false));
      const intentText = keep(this.add.text(0, headY, '', {
        fontFamily: '"PT Sans", sans-serif',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#f5ebd6',
      }).setOrigin(0, 0.5).setDepth(524).setVisible(false));
      const intentName = keep(this.add.text(px, headY - 26, '', {
        fontFamily: '"PT Sans", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffb3aa',
        stroke: '#1f140e',
        strokeThickness: 4,
      }).setOrigin(0.5).setDepth(524).setVisible(false));

      // Подпись готовой реакции под полосой HP («Огонь → Добивание»)
      const rxLabel = keep(this.add.text(px, barY + 16, '', {
        fontFamily: '"PT Sans", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#ffd36e',
        stroke: '#1f140e',
        strokeThickness: 4,
      }).setOrigin(0.5).setDepth(525).setVisible(false));

      // Тап по врагу (крупная зона: весь силуэт и полосы) — выбор цели
      if (!isPlayer) {
        const zone = keep(this.add.zone(px, py - dh / 2 + 10, dw + 28, dh + 56).setInteractive({ useHandCursor: true }));
        zone.on('pointerdown', () => {
          if (u.alive) this.selectedEnemyIdx = idx;
        });
      }

      created.push({
        unit: u,
        idx,
        baseX: px,
        baseY: py,
        // Дыхание в покое: масштаб позы, фаза у каждого своя, парящие враги покачиваются в воздухе
        restSX: sprite.scaleX,
        restSY: sprite.scaleY,
        breathPhase: idx * 1.7 + (isPlayer ? 0 : 0.9),
        floats: (VIEW.idleMotion?.float || []).includes(u.id),
        pulse: 1,
        headY,
        dw,
        dh,
        barW,
        shadow,
        sprite,
        rxRing,
        tgRing,
        tgFill,
        charge,
        bud,
        flame,
        barBg,
        hpFill,
        shieldFill,
        tagSlots,
        tagMax: {},
        intentBg,
        intentIcon,
        intentText,
        intentName,
        rxLabel,
        destroy() {
          for (const o of objs) o.destroy();
        },
      });
    });

    if (isPlayer) this.playerViews = created;
    else {
      this.enemyViews = created;
      this.selectedEnemyIdx = 0;
    }
  }

  _viewFor(side, slot) {
    const list = side === 'player' ? this.playerViews : this.enemyViews;
    return list[slot] || null;
  }

  _handlePlayerSpell(spellId, burnBud = false) {
    if (this.engine.finished || this.paused || this.engine.pendingCard) return;
    if (this.coachPhase === 'bud') {
      if (spellId !== 'spell_fire') return;
      burnBud = true; // Только на первой учебной паузе помогаем прицелиться.
    }
    if (burnBud && !this.engine.openBud) return;
    if (this.coachPhase === 'wait' || this.coachPhase === 'casting') return;
    const sp = balanceConfig.spells[spellId];
    if (!sp || this.engine.playerSparks < sp.sparkCost) return;

    const enemies = this.engine.enemies;
    let tgtIdx = burnBud ? this.engine.openBud.slotIdx : this.selectedEnemyIdx;
    if (!enemies[tgtIdx]?.alive) {
      const tagged = enemies.find((e) => e.alive && this.engine._findReaction(spellId, e));
      const firstAlive = enemies.find((e) => e.alive);
      tgtIdx = tagged ? tagged.slotIdx : (firstAlive ? firstAlive.slotIdx : 0);
      this.selectedEnemyIdx = tgtIdx;
    }

    if (this.coachPhase === 'now') { this.coachPhase = 'casting'; services.audio?.holdCombat(false); }
    if (this.coachPhase === 'bud') { this.coachPhase = 'free'; services.audio?.holdCombat(false); }
    this.engine.queueAction({ type: 'spell', id: burnBud ? BUD_FIRE : spellId, targetIdx: tgtIdx });
    audioAnchors.playSpellCast(spellId);

    const heroV = this.playerViews[0];
    const tgtV = this.enemyViews[tgtIdx];
    if (heroV && tgtV) {
      const boltKey = this.engine.players[0].evo?.vfx || 'vfx_bolt_stage1';
      const bolt = this.add.image(heroV.baseX + 36, heroV.baseY - 72, boltKey)
        .setDisplaySize(54, 42)
        .setDepth(650);
      this.tweens.add({
        targets: bolt,
        x: tgtV.baseX,
        y: tgtV.baseY - tgtV.dh * 0.5,
        duration: 210,
        ease: 'Quad.easeIn',
        onComplete: () => bolt.destroy(),
      });
    }
  }

  _handlePlayerPotion(potionId) {
    if (this.engine.finished) return;
    this.engine.queueAction({ type: 'potion', id: potionId, targetIdx: this.selectedEnemyIdx });
    audioAnchors.playCauldronBubble();
    const heroV = this.playerViews[0];
    if (heroV && balanceConfig.potions[potionId]) {
      this._spawnFloatingText(heroV.baseX + 20, heroV.baseY - 150, balanceConfig.potions[potionId].name, '#4fc3f7');
    }
  }

  _spawnFloatingText(x, y, text, color = '#ffbe55', size = 20, opts = {}) {
    const t = this.add.text(x, y, text, {
      fontFamily: opts.body ? '"PT Sans", sans-serif' : '"Philosopher", serif',
      fontSize: `${size}px`,
      fontStyle: 'bold',
      color,
      stroke: '#1f140e',
      strokeThickness: size >= 24 ? 6 : 4,
    }).setOrigin(0.5).setDepth(opts.depth || 750);
    const half = t.width / 2 + EDGE;
    t.x = Phaser.Math.Clamp(t.x, half, Math.max(half, WORLD_W - half));
    if (opts.pop) {
      t.setScale(0.5);
      this.tweens.add({ targets: t, scale: 1, duration: 140, ease: 'Back.easeOut' });
    }
    this.tweens.add({
      targets: t,
      y: y - (opts.rise ?? 46),
      alpha: 0,
      delay: opts.hold || 0,
      duration: opts.duration || 850,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
    return t;
  }

  /** Короткое вздрагивание при попадании вместо белого силуэта. */
  _flinch(v, strong = false) {
    if (!v?.sprite?.active) return;
    const dir = v.unit.side === 'enemy' ? 1 : -1;
    this.tweens.killTweensOf(v.sprite);
    v.sprite.x = v.baseX;
    this.tweens.add({
      targets: v.sprite,
      x: v.baseX + dir * (strong ? 10 : 5),
      duration: strong ? 70 : 55,
      yoyo: true,
      ease: 'Quad.easeOut',
      onComplete: () => { if (v.sprite?.active) v.sprite.x = v.baseX; },
    });
    if (strong) {
      v.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
      this.time.delayedCall(60, () => {
        if (v.sprite?.active) v.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
      });
    } else {
      v.sprite.setTint(0xffb4a8);
      this.time.delayedCall(90, () => { if (v.sprite?.active) v.sprite.clearTint(); });
    }
  }

  _syncWave() {
    if (this.engine.waveIndex === this.lastWaveIdx) return;
    this.lastWaveIdx = this.engine.waveIndex;
    this._renderSide('enemy');
    this._spawnFloatingText(WORLD_W / 2, 290, `Волна ${this.engine.waveIndex + 1} / ${this.engine.waves.length}`, '#eae2d3', 26, { hold: 400 });
  }

  _processEngineEvents() {
    while (this.lastEventIdx < this.engine.events.length) {
      const ev = this.engine.events[this.lastEventIdx++];
      if (ev.w != null && ev.w > this.lastWaveIdx) this._syncWave();
      const staleEnemy = ev.side === 'enemy' && ev.w != null && ev.w !== this.lastWaveIdx;
      if (staleEnemy && ev.type !== 'pass') continue;

      if (ev.type === 'summon') { this._renderSide('enemy'); continue; }
      if (ev.type === 'bud_healed' || ev.type === 'bud_burned') {
        const v = this._viewFor('enemy', ev.slot);
        if (!v) continue;
        if (ev.type === 'bud_healed') {
          this._spawnFloatingText(v.baseX, v.headY + 28, '+' + ev.amount, '#aaffb0', 24, { rise: 35, duration: 900 });
        } else if (v.bud) {
          const heat = this.add.image(v.bud.x, v.bud.y, 'tag_heat').setDisplaySize(52, 52).setDepth(903);
          this.tweens.add({ targets: heat, y: heat.y - 36, alpha: 0, duration: 620, onComplete: () => heat.destroy() });
        }
        continue;
      }
      if (ev.type === 'dmg') {
        const v = this._viewFor(ev.side, ev.slot);
        if (!v) continue;
        const strong = ev.kind === 'reaction' || ev.kind === 'telegraph';
        this._flinch(v, strong);
        // Поза «ранен» из пакета арта на сильный удар (реакция или удар с замаха)
        if (strong && ev.side === 'enemy') this._swapPose(v, `${v.unit.id}_hit`, 320);
        if (ev.side === 'enemy' && (ev.kind === 'spell' || ev.kind === 'reaction') && !this._castPoseAt?.has(ev.t)) {
          // Одна поза на заклинание, даже если оно задело нескольких врагов
          this._castPoseAt = new Set([ev.t]);
          this._heroCastPose();
        }
        if (ev.kind === 'reaction') continue; // число реакции рисуем вместе с её названием
        const isFoe = ev.side === 'enemy';
        const big = ev.kind === 'spell' || ev.kind === 'special' || ev.kind === 'telegraph';
        const size = (big ? 21 : 16) + (ev.crit ? 4 : 0);
        const color = !isFoe ? '#ff7a6b' : ev.crit ? '#ffd36e' : ev.kind === 'spell' ? '#ffe3a8' : '#f5ebd6';
        this._spawnFloatingText(
          v.baseX + (Math.random() - 0.5) * 30,
          v.headY + 6,
          `${ev.amt}${ev.crit ? '!' : ''}`,
          color,
          size,
          { body: true, rise: 40, duration: 700 },
        );
      } else if (ev.type === 'reaction') {
        const v = this._viewFor('enemy', ev.slot) || this.enemyViews.find((x) => x.unit.id === ev.target);
        const color = VIEW.reactionColors[ev.id] || '#ffbe55';
        audioAnchors.playReactionHit();
        // Стоп-кадр 0,12 с и короткий наезд камеры: удар ощущается тяжёлым
        this.hitStopSec = 0.12;
        this.cameras.main.shake(160, 0.009);
        const z0 = this.baseZoom || 1;
        this.cameras.main.zoomTo(z0 * 1.06, 90, 'Quad.easeOut', true, (_cam, progress) => {
          if (progress === 1) this.cameras.main.zoomTo(z0, 220, 'Quad.easeOut', true);
        });
        if (this.coachPhase === 'casting') {
          this.coachPhase = 'free';
          this.coachFlashText = 'Добивание! Огонь сильнее, пока враг сбит с ног.';
          this.time.delayedCall(2200, () => { this.coachFlashText = null; });
        }
        const bx = v ? v.baseX : WORLD_W * 0.7;
        const by = v ? v.baseY - v.dh * 0.5 : 480;
        const burst = this.add.image(bx, by, 'vfx_reaction_burst')
          .setDisplaySize(170, 170)
          .setTint(hexToInt(color))
          .setDepth(700);
        this.tweens.add({ targets: burst, scale: burst.scale * 1.4, alpha: 0, duration: 420, onComplete: () => burst.destroy() });
        const ring = this.add.circle(bx, by, 30).setStrokeStyle(6, hexToInt(color), 1).setDepth(701);
        this.tweens.add({ targets: ring, scale: 3.2, alpha: 0, duration: 460, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
        const dmgEv = this._findReactionDamage(ev);
        const label = dmgEv ? `${ev.name}  ${dmgEv.amt}` : ev.name;
        this._spawnFloatingText(Phaser.Math.Clamp(bx, 120, WORLD_W - 120), (v ? v.headY : 380) - 30, `${label}!`, color, 30, { pop: true, hold: 350, rise: 34, duration: 700 });
        if (ev.side === 'player' && ev.chain >= 2) {
          const pct = Math.round((ev.chainBonus || 0) * 100);
          const txt = `${VIEW.chain.label.replace('{n}', ev.chain)}${pct ? `  +${pct}%` : ''}`;
          // Цепочка — по центру над полем боя, не поверх названия реакции
          this._spawnFloatingText(WORLD_W / 2, 238, txt, '#ffd36e', 26, { pop: true, hold: 420, rise: 18, duration: 700 });
          this._tipOnce('chain', VIEW.tips.chain.replace('{sec}', balanceConfig.combat.reactionChain?.windowSec ?? 4));
        }
      } else if (ev.type === 'pass') {
        this._showPass(ev);
      } else if (ev.type === 'special') {
        const v = this._viewFor(ev.side, ev.slot);
        if (!v) continue;
        const it = VIEW.intents[ev.unit];
        if (ev.kind === 'strike') {
          this._swapPose(v, `${ev.unit}_attack`, 450);
          this.tweens.add({ targets: v.sprite, x: v.baseX + (ev.side === 'enemy' ? -22 : 22), duration: 110, yoyo: true, ease: 'Quad.easeOut' });
        } else {
          const ring = this.add.circle(v.baseX, v.baseY - v.dh * 0.5, 26).setStrokeStyle(5, 0x4fc3f7, 1).setDepth(700);
          this.tweens.add({ targets: ring, scale: 2.6, alpha: 0, duration: 520, onComplete: () => ring.destroy() });
        }
        if (it) this._spawnFloatingText(v.baseX, v.headY - 34, it.name, ev.kind === 'strike' ? '#ff8a7e' : '#8fd8ff', 18, { body: true, rise: 26 });
      } else if (ev.type === 'avoid') {
        const v = this._viewFor(ev.side, ev.slot);
        if (v) this._spawnFloatingText(v.baseX, v.headY + 4, VIEW.avoid[ev.why] || 'Мимо', '#d8e6ee', 18, { body: true });
      } else if (ev.type === 'interrupt') {
        audioAnchors.playClueChime();
        const v = this._viewFor('enemy', ev.slot);
        this._spawnFloatingText(v ? v.baseX : WORLD_W * 0.68, v ? v.headY - 34 : 375, 'Прервано!', '#8fd8ff', 26, { pop: true, hold: 250 });
      } else if (ev.type === 'cancel') {
        const v = this._viewFor(ev.side, ev.slot);
        if (!v) continue;
        audioAnchors.playClueChime();
        const ring = this.add.circle(v.baseX, v.headY, 18).setStrokeStyle(5, 0x8fd8ff, 1).setDepth(702);
        this.tweens.add({ targets: ring, scale: 2.4, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: () => ring.destroy() });
        // Подпись после всплывающего названия реакции и выше него
        this.time.delayedCall(260, () => {
          this._spawnFloatingText(Phaser.Math.Clamp(v.baseX, 110, WORLD_W - 110), v.headY - 66, VIEW.cancel.label, '#8fd8ff', 24, { pop: true, hold: 300 });
        });
        if (ev.side === 'enemy') this._tipOnce('cancel', VIEW.tips.cancel);
      } else if (ev.type === 'telegraph_start') {
        const v = this._viewFor(ev.side, ev.slot);
        const name = VIEW.intents[ev.unit]?.name || 'Опасность';
        this._spawnFloatingText(v ? v.baseX : WORLD_W * 0.68, v ? v.headY - 40 : 360, `${name}!`, '#ff5a4e', 24, { pop: true, hold: 500 });
      } else if (ev.type === 'telegraph_hit') {
        this.telegraphHits += 1;
        this.cameras.main.shake(260, 0.016);
        this.cameras.main.flash(160, 255, 70, 60, false);
      } else if (ev.type === 'revive') {
        audioAnchors.playSummonFlash();
        this._spawnFloatingText(WORLD_W * 0.3, 390, 'Восстание из пепла!', '#ff6b2b', 24, { pop: true });
      }
    }
  }

  /** Разовая подсказка в полосе тренера (флаг в сохранении): объясняет правило в момент, когда оно сработало. */
  _tipOnce(id, text) {
    if (this.meta.mode === 'tutorial' || !gameState.markCombatTip(id)) return;
    this.coachFlashText = text;
    this.time.delayedCall(3400, () => { if (this.coachFlashText === text) this.coachFlashText = null; });
  }

  /** Урон реакции приходит событием dmg сразу после события реакции. */
  _findReactionDamage(rxEv) {
    for (let i = this.lastEventIdx; i < this.engine.events.length; i++) {
      const e = this.engine.events[i];
      if (e.type === 'dmg' && e.kind === 'reaction' && e.slot === rxEv.slot) return e;
      if (e.t > rxEv.t) break;
    }
    return null;
  }

  /** Луч паса: от спутника к каждой помеченной цели, на цели — название метки. */
  _showPass(ev) {
    const src = this._viewFor(ev.side, ev.slot);
    if (!src) return;
    this._swapPose(src, `${ev.unit}_pass`, 650);
    const foeSide = ev.side === 'player' ? 'enemy' : 'player';
    // Пас пришёлся на прошлую волну — её врагов уже нет на экране
    if (foeSide === 'enemy' && ev.w !== this.lastWaveIdx) return;
    const tag = PASS_TAG[ev.unit];
    const meta = VIEW.tags[tag] || {};
    const color = hexToInt(meta.color || '#ffd36e');
    // Спутник «выдыхает» пас
    src.pulse = 1.1;
    const seen = new Set();
    (ev.marks || []).forEach((m, k) => {
      if (seen.has(m.slot)) return;
      seen.add(m.slot);
      const dst = this._viewFor(foeSide, m.slot);
      if (!dst) return;
      const orb = this.add.circle(src.baseX, src.baseY - src.dh * 0.6, 8, color, 1).setDepth(690);
      const glow = this.add.circle(orb.x, orb.y, 16, color, 0.35).setDepth(689);
      this.tweens.add({
        targets: [orb, glow],
        x: dst.baseX,
        y: dst.baseY - dst.dh * 0.55,
        duration: 260 + k * 40,
        ease: 'Sine.easeIn',
        onComplete: () => {
          orb.destroy();
          glow.destroy();
          const ring = this.add.circle(dst.baseX, dst.baseY - dst.dh * 0.55, 18).setStrokeStyle(4, color, 1).setDepth(700);
          this.tweens.add({ targets: ring, scale: 2.2, alpha: 0, duration: 380, onComplete: () => ring.destroy() });
          if (meta.label) {
            // Два паса по одной цели подряд: подписи встают друг над другом, а не в одну точку
            const now = this.time.now;
            dst.labelStack = (dst.labelUntil || 0) > now ? (dst.labelStack || 0) + 1 : 0;
            dst.labelUntil = now + 700;
            const y = dst.headY - 30 - dst.labelStack * 22;
            this._spawnFloatingText(dst.baseX, y, `${meta.label}!`, meta.color, (ev.marks.length > 1 ? 15 : 19), { body: true, rise: 24, duration: 900 });
          }
        },
      });
    });
  }

  /** Следующий важный ход врага (не обычная атака): что, когда и не сорван ли он. */
  _intentOf(u) {
    if (!u.alive) return null;
    if (u.freezeSec > 0) return { kind: 'frozen', text: VIEW.status.frozen, sec: u.freezeSec };
    if (u.stunSec > 0) return { kind: 'stunned', text: VIEW.status.stunned, sec: u.stunSec };
    const def = u.defConfig || {};
    if (u.telegraphRemaining > 0) {
      return { kind: 'telegraph', active: true, sec: u.telegraphRemaining, total: def.telegraph.durationSec, name: VIEW.intents[u.id]?.name || def.telegraph.name };
    }
    const lead = VIEW.intentLeadSec;
    let best = null;
    if (u.telegraphTimer != null && u.telegraphTimer <= lead) {
      best = { kind: 'telegraph', sec: u.telegraphTimer, total: lead, name: VIEW.intents[u.id]?.name || def.telegraph?.name };
    }
    if (u.specialTimer != null && u.specialTimer <= lead && (!best || u.specialTimer < best.sec)) {
      best = { kind: def.special?.atkMult ? 'strike' : 'shield', sec: u.specialTimer, total: lead, name: VIEW.intents[u.id]?.name };
    }
    // Арена: у защитника тоже есть спутники — их пас виден заранее
    if (!best && u.side === 'enemy' && u.passTimer != null && u.passTimer <= lead && PASS_TAG[u.id]) {
      best = { kind: 'pass', tag: PASS_TAG[u.id], sec: u.passTimer, total: lead, name: VIEW.tags[PASS_TAG[u.id]]?.label };
    }
    if (best && u.blindNextAttack && best.kind !== 'pass') best.blind = true;
    return best;
  }

  _drawTagSlots(v) {
    const u = v.unit;
    const tags = Object.keys(u.tags).filter((t) => u.tags[t].remaining > 0).slice(0, 3);
    for (const t of Object.keys(v.tagMax)) if (!u.tags[t]) delete v.tagMax[t];
    const hasIntent = v.intentBg.visible;
    // Метки слева от центра, намерение справа
    let startX = v.baseX - (hasIntent ? 30 : 0) - (tags.length - 1) * 19;
    const rightmost = startX + (tags.length - 1) * 38 + (hasIntent ? v.intentBg.width + 4 : 0) - (hasIntent ? 8 : 0);
    if (rightmost > WORLD_W - EDGE - 20) startX -= rightmost - (WORLD_W - EDGE - 20);
    v.tagSlots.forEach((slot, k) => {
      const tag = tags[k];
      const on = !!tag;
      slot.bg.setVisible(on);
      slot.arc.setVisible(on);
      slot.icon.setVisible(on);
      if (!on) return;
      const meta = u.tags[tag];
      v.tagMax[tag] = Math.max(v.tagMax[tag] || 0, meta.remaining);
      const x = startX + k * 38 - (hasIntent ? 8 : 0);
      const color = hexToInt(VIEW.tags[tag]?.color);
      slot.bg.setPosition(x, v.headY).setStrokeStyle(2, color, 1);
      const key = TAG_ICONS[tag];
      if (key && this.textures.exists(key) && slot.icon.texture.key !== key) slot.icon.setTexture(key).setDisplaySize(26, 26);
      slot.icon.setPosition(x, v.headY);
      const frac = Math.max(0, Math.min(1, meta.remaining / (v.tagMax[tag] || 1)));
      slot.arc.clear();
      slot.arc.lineStyle(4, color, 1);
      slot.arc.beginPath();
      slot.arc.arc(x, v.headY, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac, false);
      slot.arc.strokePath();
      // Последняя секунда — метка мигает: «успей»
      const blink = meta.remaining < 1 ? 0.45 + 0.55 * Math.abs(Math.sin(this.time.now / 90)) : 1;
      slot.icon.setAlpha(blink);
    });
  }

  _drawIntent(v) {
    const it = v.unit.side === 'enemy' ? this._intentOf(v.unit) : null;
    const on = !!it;
    v.intentBg.setVisible(on);
    v.intentIcon.setVisible(on);
    v.intentText.setVisible(on);
    v.intentName.setVisible(on && !!it?.name && (it.kind === 'telegraph' || it.sec < 1.6));
    if (!on) return it;

    const iconKey = it.kind === 'pass'
      ? TAG_ICONS[it.tag]
      : it.blind ? 'ix_blind' : `ix_${it.kind}`;
    if (this.textures.exists(iconKey) && v.intentIcon.texture.key !== iconKey) v.intentIcon.setTexture(iconKey).setDisplaySize(24, 24);
    const isStatus = it.kind === 'stunned' || it.kind === 'frozen';
    const label = isStatus ? it.text : it.sec < 0.15 ? '!' : `${it.sec.toFixed(1)}`;
    if (v.intentText.text !== label) v.intentText.setText(label);
    const w = 34 + v.intentText.width;
    const x = Math.min(WORLD_W - w / 2 - EDGE, v.baseX + (Object.keys(v.unit.tags).length ? 34 : 0));
    const border = it.kind === 'telegraph' || it.kind === 'strike' ? 0xff5a4e
      : it.kind === 'shield' ? 0x4fc3f7
        : isStatus ? 0xffd36e
          : hexToInt(VIEW.tags[it.tag]?.color);
    // Ход можно сорвать: до него не больше leadSec, а по врагу готова реакция — золотая рамка и «сбей!»
    const lead = balanceConfig.combat.reactionCancelsMove?.leadSec || 0;
    const knock = !isStatus && !it.active && it.kind !== 'pass' && it.sec <= lead && v.rxRing.visible;
    it.knock = knock;
    v.intentBg.setPosition(x, v.headY).setSize(w, 30).setStrokeStyle(knock ? 3 : 2, knock ? 0xffd36e : border, 1);
    v.intentBg.setFillStyle(it.active ? 0x5a1414 : 0x1f140e, 0.94);
    v.intentIcon.setPosition(x - w / 2 + 16, v.headY);
    v.intentText.setPosition(x - w / 2 + 30, v.headY);
    if (v.intentName.visible) {
      const nm = it.blind ? `${it.name}: ${VIEW.status.blind.toLowerCase()}` : it.knock ? `${it.name} — ${VIEW.cancel.knockHint}` : it.name;
      if (v.intentName.text !== nm) v.intentName.setText(nm);
      const half = v.intentName.width / 2 + EDGE;
      v.intentName.setPosition(Phaser.Math.Clamp(x, half, WORLD_W - half), v.headY - 27);
      v.intentName.setColor(it.blind ? '#d8e6ee' : it.knock ? '#ffd36e' : '#ffb3aa');
      v.intentName.setScale(it.knock ? 1.18 + 0.05 * Math.sin(this.time.now / 90) : 1);
    }
    // Срочность: за секунду до удара значок подрагивает
    const urgent = !isStatus && it.sec < 1;
    v.intentBg.setScale(urgent ? 1 + 0.06 * Math.sin(this.time.now / 60) : 1);
    return it;
  }

  _refreshViews() {
    this._syncWave();
    const e = this.engine;
    const castable = e.playerSpells.filter((sid) => e.playerSparks >= balanceConfig.spells[sid].sparkCost);

    const updateList = (list) => {
      for (const v of list) {
        const u = v.unit;
        if (v.flame) v.flame.setVisible(u.alive && u.debuffs.burnSec > 0).setAlpha(0.82 + 0.18 * Math.sin(this.time.now / 115));
        if (v.bud) {
          v.bud.setVisible(e.openBud === u).setAlpha(e.playerSparks ? 1 : 0.52)
            .setScale(1 + Math.sin(this.time.now / 125) * 0.055);
        }
        if (!u.alive) {
          if (!v.deathFx && u.side === 'enemy') {
            v.deathFx = true;
            this._spawnDeathFx(v);
          }
          v.sprite.setAlpha(0.18);
          v.shadow.setAlpha(0.12);
          for (const o of [v.barBg, v.hpFill, v.shieldFill, v.rxRing, v.tgRing, v.tgFill, v.intentBg, v.intentIcon, v.intentText, v.intentName, v.rxLabel]) o.setVisible(false);
          for (const sl of v.tagSlots) { sl.bg.setVisible(false); sl.arc.setVisible(false); sl.icon.setVisible(false); }
          v.charge.setAlpha(0);
          continue;
        }

        const hpRatio = Math.max(0, Math.min(1, u.hp / u.maxHp));
        v.hpFill.width = Math.max(2, v.barW * hpRatio);
        const shRatio = Math.max(0, Math.min(1, u.shield / u.maxHp));
        v.shieldFill.width = v.barW * shRatio;

        const it = this._drawIntent(v);
        this._drawTagSlots(v);

        // Телеграф: диск заполняется к удару
        if (it?.kind === 'telegraph' && it.active) {
          // Поза замаха из пакета арта держится, пока идёт телеграф
          if (!v.windup) {
            v.windup = true;
            this._swapPose(v, `${u.id}_telegraph`, 60000);
          }
          const prog = 1 - it.sec / (it.total || 2);
          v.tgRing.setVisible(true);
          v.tgFill.setVisible(true).setScale(Math.max(0.05, prog));
          v.tgRing.setAlpha(0.6 + 0.4 * Math.abs(Math.sin(this.time.now / 90)));
        } else {
          v.tgRing.setVisible(false);
          v.tgFill.setVisible(false);
          if (v.windup) {
            v.windup = false;
            this._restorePose(v);
          }
        }

        // Спутник готовит пас: свечение у ног нарастает за последнюю секунду
        if (u.side === 'player' && u.passTimer != null) {
          const soon = Math.max(0, 1 - u.passTimer / 1.2);
          v.charge.setAlpha(soon * 0.45);
          if (soon > 0) v.charge.setFillStyle(hexToInt(VIEW.tags[PASS_TAG[u.id]]?.color || '#ffd36e'), soon * 0.45);
        }

        // Готовая реакция: кольцо цвета реакции + подпись «Огонь → Добивание»
        if (u.side === 'enemy') {
          let match = null;
          for (const sid of castable) {
            const m = e._findReaction(sid, u);
            if (m) { match = { sid, rx: m.reaction }; break; }
          }
          const show = !!match && this.coachPhase !== 'wait';
          v.rxRing.setVisible(show);
          // Подпись — только у выбранной цели: остальные помечены кольцом, тап переключает цель
          v.rxLabel.setVisible(show && v.idx === this.selectedEnemyIdx);
          if (show) {
            const col = VIEW.reactionColors[match.rx.id] || '#ffd36e';
            v.rxRing.setStrokeStyle(4, hexToInt(col), 1).setFillStyle(hexToInt(col), 0.16);
            v.rxRing.setScale(1 + 0.07 * Math.sin(this.time.now / 130));
            const txt = `${balanceConfig.spells[match.sid].name} → ${match.rx.name}`;
            if (v.rxLabel.text !== txt) v.rxLabel.setText(txt);
            v.rxLabel.setColor(col);
          }
        }
      }
    };

    updateList(this.playerViews);
    updateList(this.enemyViews);

    // Кольцо фокуса на выбранном живом враге
    let focus = this.enemyViews[this.selectedEnemyIdx];
    if (!focus || !focus.unit.alive) {
      focus = this.enemyViews.find((v) => v.unit.alive);
      if (focus) this.selectedEnemyIdx = focus.idx;
    }
    if (focus && focus.unit.alive) {
      this.targetRing.setPosition(focus.baseX, focus.baseY - 2).setVisible(true);
      if (this.targetRing.width !== Math.round(focus.dw * 1.2)) this.targetRing.setSize(Math.round(focus.dw * 1.2), 30);
    } else {
      this.targetRing.setVisible(false);
    }

    // Разовая подсказка о намерениях — в первом обычном бою, когда враг впервые готовит ход
    if (this.meta.mode !== 'tutorial' && !this.intentTipShown && this.enemyViews.some((v) => v.intentBg.visible)) {
      this.intentTipShown = true;
      if (gameState.markCombatTip('intent')) {
        this.coachFlashText = VIEW.firstFightTip;
        this.time.delayedCall(3600, () => { if (this.coachFlashText === VIEW.firstFightTip) this.coachFlashText = null; });
      }
    }
  }

  /** Враг рассыпается светлячками, монетки летят к счётчику: награда видна сразу. */
  _spawnDeathFx(v) {
    const cx = v.baseX;
    const cy = v.baseY - v.dh * 0.5;
    for (let i = 0; i < 16; i++) {
      const dot = this.add.circle(cx + (Math.random() - 0.5) * v.dw * 0.6, cy + (Math.random() - 0.5) * v.dh * 0.6, 2 + Math.random() * 2.5, 0xffd56e, 0.95)
        .setDepth(720);
      this.tweens.add({
        targets: dot,
        x: dot.x + (Math.random() - 0.5) * 120,
        y: dot.y - 60 - Math.random() * 110,
        alpha: 0,
        duration: 900 + Math.random() * 600,
        ease: 'Sine.easeOut',
        onComplete: () => dot.destroy(),
      });
    }
    for (let i = 0; i < 6; i++) {
      const coin = this.add.circle(cx, cy, 6, 0xf5c04a, 1).setStrokeStyle(2, 0x9a6a1c).setDepth(730);
      this.tweens.add({
        targets: coin,
        x: { from: cx, to: cx + (Math.random() - 0.5) * 90 },
        y: { from: cy, to: cy - 40 - Math.random() * 40 },
        duration: 260,
        ease: 'Quad.easeOut',
        onComplete: () => {
          this.tweens.add({
            targets: coin,
            x: 40,
            y: 40,
            scale: 0.5,
            duration: 520 + i * 60,
            ease: 'Cubic.easeIn',
            onComplete: () => coin.destroy(),
          });
        },
      });
    }
  }

  _updateCoach() {
    const e = this.engine;
    if (this.budLesson && e.openBud && e.playerSparks >= 1 && !e.pendingCard) {
      this.budLesson = false;
      this.coachPhase = 'bud';
      services.audio?.holdCombat(true);
      this.selectedEnemyIdx = e.openBud.slotIdx;
    }
    if (this.coachPhase === 'free') return;
    const target = e.enemies.find((x) => x.alive && x.tags?.knockdown);
    if (this.coachPhase === 'wait' && target && e.playerSparks >= 1) {
      this.coachPhase = 'now';
      services.audio?.holdCombat(true);
      this.selectedEnemyIdx = target.slotIdx;
    }
  }

  _coachHudState() {
    if (this.coachPhase === 'wait') {
      return { text: 'Барсук разбегается…', spell: null, locked: true };
    }
    if (this.coachPhase === 'now') {
      return { text: 'Барсук сбил врага с ног! Жми «Огонь»', spell: 'spell_fire', locked: false };
    }
    if (this.coachPhase === 'bud') {
      return { signal: 'heal', text: 'Бутон лечит куст. Нажми на него, чтобы сжечь!', locked: false };
    }
    if (this.engineSpec.firstGlade) {
      const cue = gladeCue(this.engine, this.selectedEnemyIdx);
      if (cue) return cue;
    }
    if (this.coachFlashText) return { text: this.coachFlashText, spell: null, locked: false };
    return null;
  }

  _syncCombatHud() {
    const e = this.engine;
    const focusEnemy = e.enemies[this.selectedEnemyIdx]?.alive
      ? e.enemies[this.selectedEnemyIdx]
      : e.enemies.find((x) => x.alive);

    const readyReactions = {};
    if (focusEnemy) {
      for (const sid of e.playerSpells) {
        const m = e._findReaction(sid, focusEnemy);
        if (m) readyReactions[sid] = m.reaction.name;
      }
    }

    this.ui?.updateCombatHud({
      wave: e.waveIndex + 1,
      totalWaves: e.waves.length,
      timeSec: e.time,
      maxTimeSec: e.maxTime,
      sparks: e.playerSparks,
      maxSparks: balanceConfig.combat.maxSparks,
      sparkProgress: e.playerSparkAccum / balanceConfig.combat.sparkRegenSec,
      autoEnabled: this.autoEnabled,
      speedMult: this.speedMult,
      spells: e.playerSpells,
      readyReactions,
      chain: (() => {
        const cc = balanceConfig.combat.reactionChain;
        const ch = e.rxChain?.player;
        if (!cc || !ch || ch.n < 1) return null;
        const left = cc.windowSec - (e.time - ch.lastT);
        return left > 0 ? { n: ch.n, next: Math.min(ch.n + 1, cc.bonusPct.length), left, pct: Math.round((left / cc.windowSec) * 100) } : null;
      })(),
      potions: e.playerPotions,
      potionsUsed: e.potionsUsedCount,
      isTutorial: this.meta.mode === 'tutorial',
      coach: this._coachHudState(),
      decisions: this.decisions,
      charms: e.charms,
      maxCharms: balanceConfig.charms.max,
      travelPotion: e.travelPotion,
      familiars: e.players.slice(1).map((f) => ({
        id: f.id,
        name: f.name,
        alive: f.alive,
        hpPct: Math.round((f.hp / f.maxHp) * 100),
        passTag: PASS_TAG[f.id] || null,
        passSec: f.passTimer != null ? Math.max(0, f.passTimer) : null,
        passPct: f.passTimer != null
          ? Math.max(0, Math.min(100, Math.round((1 - f.passTimer / f.defConfig.passIntervalSec) * 100)))
          : 0,
      })),
    });
  }

  /** Подсказка после поражения: по тому, что реально случилось в бою. */
  _pickDefeatHint(result) {
    if (this.engineSpec.firstGlade) return firstGladeDefeat(gameState, result, this.meta);
    if (this.meta.guardId) {
      if (!result.stats.sparksSpent) return 'Коснись цели с меткой, затем нажми подсвеченное заклинание. Когда «Чары» полны, выпусти их по всем врагам.';
      if (!result.stats.charmsUsed && this.engine.charms >= balanceConfig.charms.max) return '«Чары» накопились. Нажми на них, чтобы оглушить всех врагов сразу.';
      return gameState.prepInfo(this.meta).advice;
    }
    const hints = contentConfig.defeatSmartHints;
    const by = (c) => hints.find((h) => h.condition === c);
    if (this.telegraphHits > 0 && !result.stats.telegraphsInterrupted && !result.stats.telegraphsDodged && !result.stats.movesCancelled) {
      return by('telegraph_killed')?.text;
    }
    if (this.engine.enemies.some((x) => x.alive && x.shield > 0)) return by('enemy_shielded')?.text;
    if (result.remainingEnemyHpPct > 0 && result.remainingEnemyHpPct < 0.3) {
      return by('enemy_low_hp')?.text.replace('{hpPct}', Math.round(result.remainingEnemyHpPct * 100));
    }
    return by('default')?.text;
  }

  /** Карта паузы для показа: заголовок по случаю, портреты тех, кто действует. */
  _cardView(card) {
    const titles = contentConfig.pauseCardTitles || {};
    const e = this.engine;
    const unit = card.unitSlot != null ? e.players.find((u) => u.slotIdx === card.unitSlot) : null;
    const enemy = card.enemySlot != null ? e.enemies.find((u) => u.slotIdx === card.enemySlot) : null;
    const short = (n) => String(n || '').split(' ').pop();
    const names = [...new Set(e.enemies.filter((x) => x.alive).map((x) => short(x.name)))].join(', ');
    const title = (titles[card.kind] || '')
      .replace('{enemies}', names)
      .replace('{enemy}', enemy ? short(enemy.name) : 'Враг')
      .replace('{unit}', unit ? short(unit.name) : 'фамильяр');
    const chapter = this.meta.mode === 'glade';
    const options = balanceConfig.pauseCards.options;
    const target = (row) => e.enemies.find((u) => u.alive && u.row === row);
    const rear = target('back'), front = target('front');
    const charge = Math.min(balanceConfig.charms.max, e.charms + options.charge.charms);
    const pct = (n) => Math.round(n * 100) + '%';
    const effects = {
      focus_front: front ? `Отряд атакует: ${front.name}.` : 'Отряд бьёт ближайшего врага.',
      focus_back: rear ? `Отряд атакует: ${rear.name}.` : 'В заднем ряду никого нет.',
      charge: charge === e.charms ? '«Чары» уже готовы.' : `«Чары»: ${e.charms} → ${charge} из ${balanceConfig.charms.max}. Цель не изменится.`,
      interrupt: `Удар не пройдёт. Оглушение на ${options.interrupt.stunSec} с.`,
      shield_all: `Каждому щит на ${pct(options.shield_all.shieldHpPct)} здоровья. Удар не отменится.`,
      slow: `Враг бьёт на ${pct(options.slow.slowPct)} медленнее ${options.slow.sec} с. Замах продолжится.`,
      heal: `Вернёт ${pct(options.heal.healPct)} здоровья.`,
      retreat: this.engineSpec.firstGlade && unit && !unit.isHero
        ? `Отойдёт назад на весь бой. Маг примет удары.`
        : `Отойдёт в задний ряд. Не погибнет ${options.retreat.immortalSec} с.`,
      wake: 'Все спящие сразу вернутся в бой.',
      burn: 'Оставит метку жара для Огня, но союзник продолжит спать.',
    };
    return {
      kind: card.kind,
      chapter,
      title: chapter && card.kind === 'wave' ? 'Вторая волна. Как поступим?' : title,
      options: card.options.map((o) => ({
        id: o.id,
        label: o.actor !== 'hero' ? `${short(balanceConfig.units[o.actor]?.name)}: ${o.label.toLowerCase()}` : o.label,
        risk: o.risk,
        effect: effects[o.id],
        disabled: chapter && ((o.id === 'charge' && charge === e.charms) || (o.id === 'focus_back' && !rear)),
        icon: o.actor !== 'hero' ? `${o.actor}_icon` : (gameState.data.heroGender === 'warlock' ? 'hero_warlock_portrait' : 'hero_witch_portrait'),
      })),
    };
  }

  _finishBattle() {
    this.handledEnd = true;
    const result = this.engine.getResult();
    services.audio?.holdCombat(true);
    services.audio?.play(result.victory ? 'victory' : 'defeat');

    // Локальная сверка детерминированного реплея (прототип серверной проверки start_and_verify_combat)
    const verified = replayEncounter(this.combatCfg, this.engineSpec, result.actionsLog);
    const replayMatched = verified.digest === result.digest;

    const rewards = gameState.applyCombatOutcome(this.meta, result);
    const shouldOpenMill = this.meta.mode === 'glade'
      && this.meta.gladeId === 'glade_4'
      && this.meta.guardId
      && result.victory
      && !gameState.data.worldState.chapterChoice;

    this.ui?.showCombatResult({
      meta: this.meta,
      result,
      rewards,
      replayMatched,
      defeatHint: result.victory ? null : this._pickDefeatHint(result),
      onContinue: () => this._leave(result.victory ? 'victory' : 'defeat', { openMillChoice: shouldOpenMill }),
      onRetry: () => {
        this.scene.restart(this.meta.guardId ? { ...this.meta, prepDone: false } : this.meta);
      },
    });
  }

  update(_time, delta) {
    if (this.handledEnd || this.paused) return;
    if (this.engine.pendingCard && this.engine.controlMode === 'auto') {
      // «Кот решает»: надёжный вариант без паузы
      const card = this.engine.pendingCard;
      this.engine.chooseCard((card.options.find((o) => o.risk === 'safe') || card.options[0]).id);
      if (this.cardShown && this.ui?.modal?.name === 'pause_card') { this.ui.modal = null; this.ui.render(); }
      this.cardShown = false;
      services.audio?.holdCombat(false);
    }
    if (this.engine.pendingCard) {
      if (!this.cardShown) {
        this.cardShown = true;
        services.audio?.holdCombat(true);
        this.ui?.showPauseCard(this._cardView(this.engine.pendingCard), (optionId) => {
          const row = optionId === 'focus_back' ? 'back' : optionId === 'focus_front' ? 'front' : null;
          const target = row && this.engine.enemies.find((u) => u.alive && u.row === row);
          if (this.meta.mode === 'glade' && target) this.selectedEnemyIdx = target.slotIdx;
          this.engine.chooseCard(optionId);
          this.cardShown = false;
          services.audio?.holdCombat(false);
        });
      }
      this._refreshViews();
      return;
    }
    const realDt = Math.min(0.05, delta / 1000);
    if (this.hitStopSec > 0) {
      this.hitStopSec = Math.max(0, this.hitStopSec - realDt);
      this._refreshViews();
      return;
    }
    this._breathe(realDt);
    this._updateCoach();
    // Пауза только в сцене. Время и метка движка не расходуются, повтор боя не меняется.
    const waiting = () => this.coachPhase === 'now' || this.coachPhase === 'bud';
    if (!waiting()) this.simAccum += realDt * this.speedMult;
    while (!waiting() && this.simAccum >= this.engine.tickSec && !this.engine.finished) {
      this.simAccum -= this.engine.tickSec;
      this.engine.step();
      this._updateCoach();
    }

    this._processEngineEvents();
    this._refreshViews();
    this._syncCombatHud();

    if (this.engine.finished) {
      this._finishBattle();
    }
  }
}
