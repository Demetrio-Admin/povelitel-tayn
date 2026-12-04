/**
 * src/v2/scenes/CombatScene.js — визуализатор детерминированного engine/combatSim.js (540×960).
 *
 * Поддерживает:
 *   - режимы tutorial, glade, tower и arena;
 *   - ручное управление только главным героем (2 заклинания + 1–2 боевых зелья + выбор цели тапом);
 *   - честный переключатель «Авто» (скрыт в учебном бою первых 35 с) и «×2»;
 *   - крупные значки «пасов» на врагах, вспышки 6 реакций, красный рунический телеграф босса;
 *   - автоматическую сверку записанного actionsLog через verifyCombatReplay по итогам боя.
 */

import Phaser from 'phaser';
import balanceConfig from '../../../config/balance.config.json';
import manifest from '../../../config/assets.manifest.json';
import { CombatEngine, verifyCombatReplay } from '../../../engine/combatSim.js';
import { gameState } from '../state/GameState.js';
import { audioAnchors } from '../audio/AudioAnchors.js';
import { WORLD_W, WORLD_H } from '../world/WorldRenderer.js';

const TAG_ICONS = {
  frost: 'tag_frost',
  heat: 'tag_heat',
  spores: 'tag_spores',
  lunar_mark: 'tag_lunar_mark',
  knockdown: 'tag_knockdown',
  mirror: 'tag_mirror',
};

const PLAYER_SLOTS = [
  { x: 92, y: 525 },  // Hero (backline conductor)
  { x: 186, y: 560 }, // Familiar 1 (frontline)
  { x: 148, y: 435 }, // Familiar 2
  { x: 152, y: 675 }, // Familiar 3
];

const ENEMY_SLOTS = [
  { x: 365, y: 540 },
  { x: 435, y: 445 },
  { x: 435, y: 650 },
  { x: 350, y: 425 },
];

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
      defender: data.defender || null,
      defenderSquad: data.defenderSquad || data.defender?.defenseSquad || null,
    };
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
    this.prevHpMap = new Map();
    this.handledEnd = false;
    this.hitStopSec = 0;
    // Тренер учебного боя: ждём «пас» Барсука -> замедление и подсказка -> первая реакция -> свободный бой
    this.coachPhase = this.meta.mode === 'tutorial' ? 'wait' : 'free';
    this.coachFlashText = null;

    audioAnchors.setMusicTheme('combat');

    const bgKey = this.meta.mode === 'tower'
      ? 'bg_combat_tower'
      : this.meta.mode === 'arena'
        ? 'bg_combat_arena'
        : this.meta.gladeId === 'glade_4'
          ? 'bg_combat_mill'
          : 'bg_combat_forest';

    this.add.image(WORLD_W / 2, WORLD_H / 2, bgKey)
      .setDisplaySize(WORLD_W, WORLD_H)
      .setDepth(0);
    if (bgKey === 'bg_combat_forest') this._addForestFireflies();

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

    if (isTutorial && !squadSpec.familiars.length) {
      squadSpec.familiars = [{ id: 'fam_badger', rank: 'white', stars: 1 }];
    }
    if (isMythicTrial) {
      // Пробный Мифический бой: выдаём игроку Пепельного Волка 3★ (Синий ранг) на 1 бой!
      const trialWolf = { id: 'fam_ash_wolf', rank: 'blue', stars: 3 };
      const withoutWolf = squadSpec.familiars.filter((f) => f.id !== 'fam_ash_wolf').slice(0, 2);
      squadSpec.familiars = [trialWolf, ...withoutWolf];
      squadSpec.hero.rank = squadSpec.hero.rank === 'white' ? 'green' : squadSpec.hero.rank;
      if (!squadSpec.spells.includes('spell_fire')) squadSpec.spells.unshift('spell_fire');
    }

    this.engineSpec = {
      mode: isTutorial || isMythicTrial ? 'glade' : this.meta.mode,
      gladeId: isMythicTrial ? 'glade_1' : this.meta.gladeId,
      tutorial: isTutorial,
      floor: this.meta.floor,
      seed,
      controlMode: 'interactive',
      playerSquad: squadSpec,
      defenderSquad: this.meta.defenderSquad,
    };

    this.engine = new CombatEngine(balanceConfig, this.engineSpec);

    this.playerViews = [];
    this.enemyViews = [];

    // Кольцо выбранной цели на враге
    this.targetRing = this.add.ellipse(0, 0, 88, 30)
      .setStrokeStyle(3, 0xffbe55, 0.95)
      .setFillStyle(0xffbe55, 0.12)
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
      spells: this.engine.playerSpells,
      potions: isTutorial ? {} : this.engine.playerPotions,
      onCastSpell: (spellId) => this._handlePlayerSpell(spellId),
      onUsePotion: (potionId) => this._handlePlayerPotion(potionId),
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
        this.scene.start(this.meta.returnScene, { gladeId: this.meta.gladeId });
      },
    });
    this._syncCombatHud();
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
    if (u.isHero) return [97, 140]; // Раздел 7.2: H = 140 px в бою
    const idleKey = `${u.id}_idle`;
    const meta = manifest.assets[idleKey];
    if (meta) return [meta.displayW, meta.displayH];
    return [92, 96];
  }

  _renderSide(side) {
    const isPlayer = side === 'player';
    const oldList = isPlayer ? this.playerViews : this.enemyViews;
    for (const v of oldList) v.destroy();

    const units = isPlayer ? this.engine.players : this.engine.enemies;
    const slots = isPlayer ? PLAYER_SLOTS : ENEMY_SLOTS;
    const created = [];

    units.forEach((u, idx) => {
      const pos = slots[idx] || slots[slots.length - 1];
      const tex = this._textureForUnit(u);
      const [dw, dh] = this._displaySizeForUnit(u);

      const shadow = this.add.ellipse(pos.x, pos.y - 2, dw * 0.72, 20, 0x120a06, 0.5)
        .setDepth(10);
      const sprite = this.add.image(pos.x, pos.y, tex)
        .setOrigin(0.5, 1)
        .setDisplaySize(dw, dh)
        .setDepth(100 + pos.y);
      if (!isPlayer && !u.isEnemyTemplate) sprite.setFlipX(true);

      // Телеграф-круг под боссом/элитой
      const telegraphRing = this.add.image(pos.x, pos.y - 6, 'vfx_telegraph_circle')
        .setDisplaySize(dw * 1.15, 58)
        .setDepth(15)
        .setVisible(false);

      // Полоса HP + щита над юнитом
      const barY = pos.y - dh - 12;
      const barW = Math.max(66, Math.min(118, dw * 0.85));
      const barBg = this.add.rectangle(pos.x, barY, barW + 4, 11, 0x1f140e, 0.92)
        .setStrokeStyle(1.5, 0xd4a44c, 0.85)
        .setDepth(500);
      const hpFill = this.add.rectangle(pos.x - barW / 2, barY, barW, 7, isPlayer ? 0x5ec46a : 0xff3b4e)
        .setOrigin(0, 0.5)
        .setDepth(501);
      const shieldFill = this.add.rectangle(pos.x - barW / 2, barY - 3, 0, 3, 0x4fc3f7)
        .setOrigin(0, 0.5)
        .setDepth(502);

      // Крупный значок «паса» над врагом
      const tagBadge = this.add.image(pos.x, barY - 26, 'tag_knockdown')
        .setDisplaySize(38, 38)
        .setDepth(520)
        .setVisible(false);

      // Тап по врагу для выбора цели
      if (!isPlayer) {
        sprite.setInteractive({ useHandCursor: true });
        sprite.on('pointerdown', () => {
          if (u.alive) this.selectedEnemyIdx = idx;
        });
      }

      this.prevHpMap.set(u, u.hp);

      created.push({
        unit: u,
        idx,
        baseX: pos.x,
        baseY: pos.y,
        dw,
        dh,
        barW,
        shadow,
        sprite,
        telegraphRing,
        barBg,
        hpFill,
        shieldFill,
        tagBadge,
        destroy() {
          shadow.destroy();
          sprite.destroy();
          telegraphRing.destroy();
          barBg.destroy();
          hpFill.destroy();
          shieldFill.destroy();
          tagBadge.destroy();
        },
      });
    });

    if (isPlayer) this.playerViews = created;
    else {
      this.enemyViews = created;
      this.selectedEnemyIdx = 0;
    }
  }

  _handlePlayerSpell(spellId) {
    if (this.engine.finished) return;
    if (this.coachPhase === 'wait') return;
    const sp = balanceConfig.spells[spellId];
    if (!sp || this.engine.playerSparks < sp.sparkCost) return;

    const enemies = this.engine.enemies;
    let tgtIdx = this.selectedEnemyIdx;
    if (!enemies[tgtIdx]?.alive) {
      const tagged = enemies.find((e) => e.alive && this.engine._findReaction(spellId, e));
      const firstAlive = enemies.find((e) => e.alive);
      tgtIdx = tagged ? tagged.slotIdx : (firstAlive ? firstAlive.slotIdx : 0);
      this.selectedEnemyIdx = tgtIdx;
    }

    this.engine.queueAction({ type: 'spell', id: spellId, targetIdx: tgtIdx });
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
      this._spawnFloatingText(heroV.baseX + 20, heroV.baseY - 140, balanceConfig.potions[potionId].name, '#4fc3f7');
    }
  }

  _spawnFloatingText(x, y, text, color = '#ffbe55', size = 20) {
    const t = this.add.text(x, y, text, {
      fontFamily: '"Philosopher", serif',
      fontSize: `${size}px`,
      fontStyle: 'bold',
      color,
      stroke: '#1f140e',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(750);
    this.tweens.add({
      targets: t,
      y: y - 46,
      alpha: 0,
      duration: 850,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  _processEngineEvents() {
    while (this.lastEventIdx < this.engine.events.length) {
      const ev = this.engine.events[this.lastEventIdx++];
      if (ev.type === 'reaction') {
        audioAnchors.playReactionHit();
        // Стоп-кадр 0,12 с и короткий наезд камеры: удар ощущается тяжёлым
        this.hitStopSec = 0.12;
        this.cameras.main.shake(160, 0.009);
        this.cameras.main.zoomTo(1.06, 90, 'Quad.easeOut', true, (_cam, progress) => {
          if (progress === 1) this.cameras.main.zoomTo(1, 220, 'Quad.easeOut', true);
        });
        if (this.coachPhase === 'now') {
          this.coachPhase = 'free';
          this.coachFlashText = 'Вот так! Метка спутника + заклинание = реакция';
          this.time.delayedCall(2200, () => { this.coachFlashText = null; });
        }
        const burst = this.add.image(WORLD_W * 0.65, 480, 'vfx_reaction_burst')
          .setDisplaySize(165, 165)
          .setDepth(700);
        this.tweens.add({
          targets: burst,
          scale: 1.35,
          alpha: 0,
          duration: 380,
          onComplete: () => burst.destroy(),
        });
        this._spawnFloatingText(WORLD_W / 2, 340, `${ev.name.toUpperCase()}!`, '#ffbe55', 28);
      } else if (ev.type === 'interrupt') {
        audioAnchors.playClueChime();
        this._spawnFloatingText(WORLD_W * 0.68, 375, 'ПРЕРВАНО!', '#4fc3f7', 24);
      } else if (ev.type === 'telegraph_start') {
        this._spawnFloatingText(WORLD_W * 0.68, 360, 'ОПАСНОСТЬ!', '#ff3b4e', 24);
      } else if (ev.type === 'revive') {
        audioAnchors.playSummonFlash();
        this._spawnFloatingText(WORLD_W * 0.3, 390, 'ВОССТАНИЕ ИЗ ПЕПЛА!', '#ff6b2b', 24);
      }
    }
  }

  _refreshViews() {
    if (this.engine.waveIndex !== this.lastWaveIdx) {
      this.lastWaveIdx = this.engine.waveIndex;
      this._renderSide('enemy');
      this._spawnFloatingText(WORLD_W / 2, 290, `Волна ${this.engine.waveIndex + 1} / ${this.engine.waves.length}`, '#eae2d3', 24);
    }

    const updateList = (list) => {
      for (const v of list) {
        const u = v.unit;
        const prev = this.prevHpMap.get(u) ?? u.hp;
        if (u.hp < prev) {
          const diff = prev - u.hp;
          if (diff >= 10) {
            this._spawnFloatingText(v.baseX + (Math.random() - 0.5) * 28, v.baseY - v.dh * 0.7, `-${diff}`, u.side === 'enemy' ? '#ffbe55' : '#ff6b6b', 17);
          }
          // Краткая вспышка попадания (Phaser 4 API: setTint + TintModes.FILL)
          v.sprite.setTint(0xffffff).setTintMode(Phaser.TintModes.FILL);
          this.time.delayedCall(75, () => {
            if (v.sprite?.active) v.sprite.clearTint().setTintMode(Phaser.TintModes.MULTIPLY);
          });
        }
        this.prevHpMap.set(u, u.hp);

        if (!u.alive) {
          if (!v.deathFx && u.side === 'enemy') {
            v.deathFx = true;
            this._spawnDeathFx(v);
          }
          v.sprite.setAlpha(0.18);
          v.shadow.setAlpha(0.12);
          v.barBg.setVisible(false);
          v.hpFill.setVisible(false);
          v.shieldFill.setVisible(false);
          v.tagBadge.setVisible(false);
          v.telegraphRing.setVisible(false);
          continue;
        }

        const hpRatio = Math.max(0, Math.min(1, u.hp / u.maxHp));
        v.hpFill.width = Math.max(2, v.barW * hpRatio);
        const shRatio = Math.max(0, Math.min(1, u.shield / u.maxHp));
        v.shieldFill.width = v.barW * shRatio;

        // Отображение активного «паса» (метки реакции) на враге
        const activeTags = Object.keys(u.tags);
        if (activeTags.length) {
          const iconKey = TAG_ICONS[activeTags[0]];
          if (iconKey && this.textures.exists(iconKey)) {
            v.tagBadge.setTexture(iconKey).setVisible(true);
            const pulse = 1 + 0.1 * Math.sin(this.time.now / 140);
            v.tagBadge.setScale(pulse * (38 / v.tagBadge.width));
          }
        } else {
          v.tagBadge.setVisible(false);
        }

        // Красный телеграф босса
        if (u.telegraphRemaining > 0) {
          v.telegraphRing.setVisible(true);
          v.telegraphRing.setAlpha(0.6 + 0.35 * Math.sin(this.time.now / 90));
        } else {
          v.telegraphRing.setVisible(false);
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
      this.targetRing.setPosition(focus.baseX, focus.baseY - 4).setVisible(true);
    } else {
      this.targetRing.setVisible(false);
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
    if (this.coachPhase === 'free') return;
    const e = this.engine;
    const target = e.enemies.find((x) => x.alive && x.tags?.knockdown);
    if (this.coachPhase === 'wait' && target && e.playerSparks >= 1) {
      this.coachPhase = 'now';
      this.selectedEnemyIdx = target.slotIdx;
    } else if (this.coachPhase === 'now' && !target) {
      this.coachPhase = 'wait';
    }
  }

  _coachHudState() {
    if (this.coachPhase === 'wait') {
      return { text: 'Барсук готовит удар… жди метку', spell: null, locked: true };
    }
    if (this.coachPhase === 'now') {
      return { text: 'Враг сбит с ног! Жми Огонь!', spell: 'spell_fire', locked: false };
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
      potions: e.playerPotions,
      potionsUsed: e.potionsUsedCount,
      isTutorial: this.meta.mode === 'tutorial',
      coach: this._coachHudState(),
      familiars: e.players.slice(1).map((f) => ({
        id: f.id,
        name: f.name,
        alive: f.alive,
        hpPct: Math.round((f.hp / f.maxHp) * 100),
        passPct: f.passTimer != null
          ? Math.max(0, Math.min(100, Math.round((1 - f.passTimer / f.defConfig.passIntervalSec) * 100)))
          : 0,
      })),
    });
  }

  _finishBattle() {
    this.handledEnd = true;
    const result = this.engine.getResult();
    if (result.victory) audioAnchors.playVictoryCoins();

    // Локальная сверка детерминированного реплея (прототип серверной проверки start_and_verify_combat)
    const verified = verifyCombatReplay(balanceConfig, this.engineSpec, result.actionsLog);
    const replayMatched = verified.digest === result.digest;

    const rewards = gameState.applyCombatOutcome(this.meta, result);
    const shouldOpenMill = this.meta.mode === 'glade'
      && this.meta.gladeId === 'glade_4'
      && result.victory
      && !gameState.data.worldState.chapterChoice;

    this.ui?.showCombatResult({
      meta: this.meta,
      result,
      rewards,
      replayMatched,
      onContinue: () => {
        this.scene.start(this.meta.returnScene, {
          gladeId: this.meta.gladeId,
          openMillChoice: shouldOpenMill,
        });
      },
      onRetry: () => {
        this.scene.restart(this.meta);
      },
    });
  }

  update(_time, delta) {
    if (this.handledEnd) return;
    const realDt = Math.min(0.05, delta / 1000);
    if (this.hitStopSec > 0) {
      this.hitStopSec = Math.max(0, this.hitStopSec - realDt);
      this._refreshViews();
      return;
    }
    this._updateCoach();
    // В момент подсказки время замедляется в 5 раз: у новичка есть спокойные секунды на решение
    const coachSlow = this.coachPhase === 'now' ? 0.2 : 1;
    const dt = realDt * this.speedMult * coachSlow;
    this.simAccum += dt;

    while (this.simAccum >= this.engine.tickSec && !this.engine.finished) {
      this.simAccum -= this.engine.tickSec;
      this.engine.step();
    }

    this._processEngineEvents();
    this._refreshViews();
    this._syncCombatHud();

    if (this.engine.finished) {
      this._finishBattle();
    }
  }
}
