/**
 * src/v2/scenes/GladeScene.js — 4-слойная ортографическая сцена Полян 1–4 (Спринты 2 и 5).
 *
 * Реализует все 4 Поляны Главы 1 («Лунный край»):
 *   - Поляна 1 «Светлячковая опушка»: трава/пыль, Куст-воришка, горячий ключ (под Лёд), улика 1.
 *   - Поляна 2 «Грибная тропа»: грибы/смола, Лесной пень-громила, терновник (под Огонь -> Уголёк очага), улика 2.
 *   - Поляна 3 «Зеркальный пруд»: серебряная роса/осколки, Болотный огонёк, спасение Лунной Совы + пробуждение Льда, улика 3.
 *   - Поляна 4 «Старая мельница»: 3 визуальных состояния фона (сумерки / светлая / уговор), Старая мельница,
 *     босс Жадный Мельник (3 волны), моральная развилка (Изгнать / Уговор -> Ночной цвет), улика 4.
 */

import Phaser from 'phaser';
import balanceConfig from '../../../config/balance.config.json';
import contentConfig from '../../../config/content.config.json';
import { gameState } from '../state/GameState.js';
import { audioAnchors } from '../audio/AudioAnchors.js';
import { WorldStage } from '../world/WorldRenderer.js';

const ITEM_SHORT_NAMES = {
  coins: 'монет',
  sapphires: 'сапф.',
  lunar_herb: 'травы',
  rune_dust: 'пыли',
  glow_mushroom: 'грибов',
  amber_resin: 'смолы',
  silver_dew: 'росы',
  lunar_shard: 'осколков',
  mill_pollen: 'пыльцы',
  night_bloom: 'Ночного цвета',
};

const GLADE_LAYOUTS = {
  glade_1: {
    bgKey: 'bg_glade_1',
    title: 'Поляна 1 — Светлячковая опушка',
    heroStart: { x: 270, y: 760 },
    trees: [
      { texture: 'prop_tree_dark_1', x: 74, y: 390 },
      { texture: 'prop_tree_autumn_1', x: 462, y: 410 },
      { texture: 'prop_tree_dark_2', x: 92, y: 690 },
      { texture: 'prop_tree_autumn_2', x: 454, y: 675 },
    ],
    nodes: [
      { id: 'herb_1', texture: 'node_lunar_herb', x: 145, y: 545, label: 'Лунная трава', reward: { lunar_herb: 3, coins: 35 } },
      { id: 'herb_2', texture: 'node_lunar_herb', x: 395, y: 560, label: 'Лунная трава', reward: { lunar_herb: 3, coins: 35 } },
      { id: 'dust_1', texture: 'node_rune_dust', x: 190, y: 395, label: 'Руническая пыль', reward: { rune_dust: 4, coins: 50 } },
    ],
    guard: { id: 'guard_1', texture: 'enemy_briar_idle', x: 278, y: 495, label: 'Куст-воришка (Бой)' },
    barrier: {
      id: 'hot_spring_1',
      texture: 'prop_hot_spring',
      solvedTexture: 'prop_frozen_spring',
      requiresSpell: 'spell_ice',
      badge: 'Нужен Лёд',
      readyBadge: 'Заморозить Льдом!',
      badgeIcon: 'icon_gift_ice',
      color: 0x4fc3f7,
      solvedText: 'Ручей скован Льдом! +15 сапф.',
      x: 382,
      y: 355,
      chest: { x: 412, y: 285 },
    },
    hiddenSeal: { id: 'seal_glade_1', x: 155, y: 640 },
  },

  glade_2: {
    bgKey: 'bg_glade_2',
    title: 'Поляна 2 — Грибная тропа',
    heroStart: { x: 270, y: 760 },
    trees: [
      { texture: 'prop_tree_autumn_1', x: 76, y: 375 },
      { texture: 'prop_tree_dark_2', x: 468, y: 395 },
      { texture: 'prop_tree_autumn_2', x: 86, y: 685 },
      { texture: 'prop_tree_dark_1', x: 458, y: 670 },
    ],
    nodes: [
      { id: 'mush_1', texture: 'node_glow_mushroom', x: 148, y: 550, label: 'Светящийся гриб', reward: { glow_mushroom: 4, coins: 55 } },
      { id: 'mush_2', texture: 'node_glow_mushroom', x: 392, y: 585, label: 'Светящийся гриб', reward: { glow_mushroom: 4, coins: 55 } },
      { id: 'resin_1', texture: 'node_amber_resin', x: 175, y: 390, label: 'Янтарная смола', reward: { amber_resin: 4, coins: 65 } },
    ],
    guard: { id: 'guard_2', texture: 'enemy_stump_idle', x: 275, y: 485, label: 'Лесной пень (Бой • Лиса)' },
    barrier: {
      id: 'bramble_2',
      texture: 'prop_bramble_cursed',
      solvedTexture: null, // сгорает полностью
      requiresSpell: 'spell_fire',
      badge: 'Нужен Огонь',
      readyBadge: 'Сжечь Огнём!',
      badgeIcon: 'icon_gift_fire',
      color: 0xff6b2b,
      solvedText: 'Тайник открыт! Амулет «Уголёк очага» + 15 сапф.',
      x: 388,
      y: 365,
      chest: { x: 416, y: 295 },
    },
    hiddenSeal: { id: 'seal_glade_2', x: 158, y: 642 },
  },

  glade_3: {
    bgKey: 'bg_glade_3',
    title: 'Поляна 3 — Зеркальный пруд',
    heroStart: { x: 270, y: 760 },
    trees: [
      { texture: 'prop_tree_dark_1', x: 70, y: 385 },
      { texture: 'prop_tree_dark_2', x: 468, y: 385 },
      { texture: 'prop_tree_autumn_2', x: 84, y: 685 },
      { texture: 'prop_tree_autumn_1', x: 462, y: 685 },
    ],
    nodes: [
      { id: 'dew_1', texture: 'node_silver_dew', x: 145, y: 530, label: 'Серебряная роса', reward: { silver_dew: 4, coins: 85 } },
      { id: 'dew_2', texture: 'node_silver_dew', x: 398, y: 545, label: 'Серебряная роса', reward: { silver_dew: 4, coins: 85 } },
      { id: 'shard_1', texture: 'node_lunar_shard', x: 365, y: 375, label: 'Лунный осколок', reward: { lunar_shard: 4, coins: 100 } },
    ],
    guard: { id: 'guard_3', texture: 'enemy_wisp_idle', x: 270, y: 475, label: 'Болотный огонёк (Бой • Сова + Лёд)' },
    barrier: null,
    hiddenSeal: { id: 'seal_glade_3', x: 165, y: 395 },
  },

  glade_4: {
    bgKey: 'bg_glade_4_dusk',
    title: 'Поляна 4 — Старая мельница',
    heroStart: { x: 270, y: 705 },
    trees: [
      { texture: 'prop_tree_dark_2', x: 64, y: 425 },
      { texture: 'prop_tree_autumn_1', x: 476, y: 425 },
      { texture: 'prop_tree_dark_1', x: 70, y: 700 },
      { texture: 'prop_tree_autumn_2', x: 472, y: 695 },
    ],
    nodes: [
      { id: 'pollen_1', texture: 'node_mill_pollen', x: 178, y: 560, label: 'Мельничная пыльца', reward: { mill_pollen: 3, coins: 120 } },
      { id: 'pollen_2', texture: 'node_mill_pollen', x: 356, y: 575, label: 'Мельничная пыльца', reward: { mill_pollen: 3, coins: 120 } },
    ],
    pactNode: { id: 'night_bloom_1', texture: 'node_night_bloom', x: 368, y: 462, label: 'Ночной цвет (Уговор)', reward: { night_bloom: 3, coins: 90 } },
    millProp: { id: 'old_mill', texture: 'prop_old_mill', x: 265, y: 428, displayW: 185, displayH: 170 },
    guard: { id: 'guard_4', texture: 'boss_miller_idle', x: 270, y: 545, label: 'Жадный Мельник (БОСС)' },
    barrier: null,
    hiddenSeal: { id: 'seal_glade_4', x: 168, y: 650 },
  },
};

export class GladeScene extends Phaser.Scene {
  constructor() {
    super('GladeScene');
  }

  init(data = {}) {
    this.gladeId = data.gladeId || 'glade_1';
    this.openMillChoiceOnEnter = !!data.openMillChoice;
  }

  create() {
    const ui = this.registry.get('ui');
    const layout = GLADE_LAYOUTS[this.gladeId] || GLADE_LAYOUTS.glade_1;
    const gladeCfg = balanceConfig.worldAndEnergy.glades.find((g) => g.id === this.gladeId)
      || balanceConfig.worldAndEnergy.glades[0];
    const gladeMeta = contentConfig.glades[this.gladeId] || contentConfig.glades.glade_1;

    // 3 визуальных состояния Поляны 4 в зависимости от моральной развилки
    let bgKey = layout.bgKey;
    if (this.gladeId === 'glade_4') {
      const ch = gameState.data.worldState.chapterChoice;
      bgKey = ch === 'exile' ? 'bg_glade_4_bright' : ch === 'pact' ? 'bg_glade_4_pact' : 'bg_glade_4_dusk';
    }

    this.stage = new WorldStage(this, {
      bgKey,
      walkBounds: { minX: 44, maxX: 496, minY: 255, maxY: 815 },
      heroStart: layout.heroStart,
      heroGender: gameState.data.heroGender,
    });

    // Деревья (Слой 2 — крупная крона 220–240% H, компактный хитбокс строго по стволу)
    for (const t of layout.trees) {
      this.stage.addProp({
        texture: t.texture,
        x: t.x,
        y: t.y,
        sway: true,
      });
    }

    // Старая мельница на Поляне 4
    const defeatedMap = gameState.data.worldState.defeatedGuards[this.gladeId] || {};
    if (layout.millProp) {
      const bossDefeated = !!defeatedMap[layout.guard?.id];
      const ch = gameState.data.worldState.chapterChoice;
      this.stage.addProp({
        id: layout.millProp.id,
        texture: layout.millProp.texture,
        x: layout.millProp.x,
        y: layout.millProp.y,
        displayW: layout.millProp.displayW,
        displayH: layout.millProp.displayH,
        hitbox: { w: 155, h: 42, offsetY: 0 },
        glowColor: bossDefeated && !ch ? 0xffbe55 : ch === 'pact' ? 0x9b6bff : ch === 'exile' ? 0x5ec46a : null,
        badgeText: bossDefeated && !ch
          ? 'Решить судьбу Мельницы!'
          : ch === 'exile'
            ? 'Мельница (Свет)'
            : ch === 'pact'
              ? 'Мельница (Уговор)'
              : 'Старая мельница',
        badgeColor: bossDefeated && !ch ? 0xffbe55 : 0xd4a44c,
        onInteract: () => {
          if (bossDefeated && !ch) {
            ui?.openModal('mill_choice');
          } else if (!bossDefeated) {
            ui?.showDialogue({
              speaker: 'Кот-хранитель',
              portrait: 'portrait_cat_keeper',
              text: gladeMeta.hint,
            });
          } else {
            ui?.showDialogue({
              speaker: 'Кот-хранитель',
              portrait: 'portrait_cat_keeper',
              text: ch === 'pact'
                ? 'Дух Мельницы держит слово — Ночной цвет расцветает каждые 12 часов.'
                : 'Мельница очищена. В деревне спокойно, а тропа ведёт дальше в Ведьмин городок.',
            });
          }
        },
      });
    }

    // Узлы ресурсов (сбор в 1 касание со вспышкой палочки)
    const harvestedMap = gameState.data.worldState.harvestedNodes[this.gladeId] || {};
    const nodes = [...layout.nodes];
    if (layout.pactNode && gameState.data.worldState.chapterChoice === 'pact') {
      nodes.push(layout.pactNode);
    }

    for (const n of nodes) {
      if (harvestedMap[n.id]) continue;
      this.stage.addProp({
        id: n.id,
        texture: n.texture,
        x: n.x,
        y: n.y,
        sway: true,
        glowColor: n.id === 'night_bloom_1' ? 0x9b6bff : 0x5ec46a,
        badgeText: n.label,
        badgeColor: n.id === 'night_bloom_1' ? 0x9b6bff : 0x5ec46a,
        onInteract: (prop) => {
          const ok = gameState.harvestWorldNode(this.gladeId, n.id, n.reward);
          if (!ok) return;
          audioAnchors.playClueChime();
          this.stage.spawnBurst(prop.x, prop.y - 24, 0xffbe55, 12);
          const parts = Object.entries(n.reward).map(([k, v]) => `+${v} ${ITEM_SHORT_NAMES[k] || k}`);
          this.stage.spawnFloatingText(prop.x, prop.y - 46, parts.join(' '), '#5ec46a');
          this.stage.removeProp(prop);
        },
      });
    }

    // Преграда (ручей под Лёд на Поляне 1 или сухой терновник под Огонь на Поляне 2) + тайник
    const b = layout.barrier;
    if (b) {
      const hasSpell = gameState.data.unlockedSpells.includes(b.requiresSpell);
      const opened = !!gameState.data.worldState.openedSecrets[this.gladeId];
      if (!opened || b.solvedTexture) {
        this.stage.addProp({
          id: b.id,
          texture: opened ? b.solvedTexture : b.texture,
          x: b.x,
          y: b.y,
          flatGround: opened,
          collides: !opened,
          glowColor: opened ? null : b.color,
          badgeText: opened ? null : (hasSpell ? b.readyBadge : b.badge),
          badgeIcon: opened ? null : b.badgeIcon,
          badgeColor: b.color,
          onInteract: opened
            ? null
            : () => {
                if (!hasSpell) {
                  ui?.showDialogue({
                    speaker: 'Кот-хранитель',
                    portrait: 'portrait_cat_keeper',
                    text: gladeMeta.hint,
                  });
                } else {
                  const res = gameState.openGladeSecret(this.gladeId);
                  if (!res.ok) return;
                  audioAnchors.playSpellCast(b.requiresSpell);
                  this.stage.spawnBurst(b.x, b.y - 16, b.color, 18);
                  this.stage.spawnFloatingText(b.x, b.y - 42, b.solvedText, '#ffbe55');
                  this.time.delayedCall(450, () => this.scene.restart({ gladeId: this.gladeId }));
                }
              },
        });
      }
      this.stage.addProp({
        id: 'secret_chest',
        texture: opened ? 'prop_chest_open' : 'prop_chest_closed',
        x: b.chest.x,
        y: b.chest.y,
        glowColor: opened ? null : 0xffbe55,
      });
    }

    // Страж / Босс поляны
    const g = layout.guard;
    if (g && !defeatedMap[g.id]) {
      this.stage.addProp({
        id: g.id,
        texture: g.texture,
        x: g.x,
        y: g.y,
        bob: true,
        glowColor: 0xff3b4e,
        badgeText: g.label,
        badgeColor: 0xff3b4e,
        onInteract: () => {
          ui?.openPreBattle({
            title: gladeCfg.name,
            enemyTip: gladeMeta.enemyTip,
            rewards: gladeCfg.bossRaid || gladeCfg.raid,
            onFight: () => {
              this.scene.start('CombatScene', {
                mode: 'glade',
                gladeId: this.gladeId,
                guardId: g.id,
                title: gladeCfg.name,
                returnScene: 'GladeScene',
              });
            },
          });
        },
      });
    }

    // Скрытая улика «Чужая печать» — проявляется по «Взгляду сквозь морок»
    if (layout.hiddenSeal && !gameState.data.worldState.alienSealsFound.includes(layout.hiddenSeal.id)) {
      this.stage.addProp({
        id: layout.hiddenSeal.id,
        texture: 'prop_alien_seal',
        x: layout.hiddenSeal.x,
        y: layout.hiddenSeal.y,
        flatGround: true,
        hiddenUntilSight: true,
        glowColor: 0x9b6bff,
        badgeText: 'Чужая печать',
        badgeColor: 0x9b6bff,
        onInteract: (prop) => {
          if (gameState.recordAlienSeal(layout.hiddenSeal.id)) {
            audioAnchors.playClueChime();
            this.stage.spawnBurst(prop.x, prop.y - 16, 0x9b6bff, 16);
            this.stage.spawnFloatingText(prop.x, prop.y - 42, 'Улика найдена! +15 сапфиров', '#9b6bff');
            ui?.showDialogue({
              speaker: 'Гримуар расследования',
              portrait: 'portrait_cat_keeper',
              text: gladeMeta.sealClue,
            });
            this.stage.removeProp(prop);
          }
        },
      });
    }

    // Обратный выход в Хижину (внизу центр)
    this.stage.addProp({
      id: 'back_to_hub',
      texture: 'prop_spirit_tracks',
      x: 270,
      y: 795,
      flatGround: true,
      glowColor: 0xd4a44c,
      badgeText: '← В Хижину',
      badgeColor: 0xd4a44c,
      onInteract: () => {
        gameState.setLocation('hub');
        this.scene.start('HubScene');
      },
    });

    ui?.setMode('world', {
      scene: this,
      locationTitle: layout.title,
      highlightSight: !!layout.hiddenSeal && !gameState.data.worldState.alienSealsFound.includes(layout.hiddenSeal.id),
      onSight: () => {
        audioAnchors.playSpellCast('spell_astral');
        this.stage.triggerSightWave((revealed) => {
          if (revealed.length) {
            audioAnchors.playClueChime();
            this.stage.spawnFloatingText(this.stage.hero.x, this.stage.hero.y - 125, 'Скрытая улика проявлена!', '#9b6bff');
          } else {
            this.stage.spawnFloatingText(this.stage.hero.x, this.stage.hero.y - 125, 'Вокруг чисто', '#4fc3f7');
          }
        });
      },
      onTravel: (loc) => {
        gameState.setLocation(loc);
        if (loc === 'hub') this.scene.start('HubScene');
        else this.scene.start('GladeScene', { gladeId: loc });
      },
      onStartCombat: (spec) => this.scene.start('CombatScene', spec),
    });

    // Автооткрытие моральной развилки после победы над Жадным Мельником
    if (
      this.gladeId === 'glade_4'
      && (this.openMillChoiceOnEnter || defeatedMap.guard_4)
      && !gameState.data.worldState.chapterChoice
    ) {
      this.time.delayedCall(250, () => ui?.openModal('mill_choice'));
    }

    this.unsub = gameState.subscribe((state, evt) => {
      if (evt === 'hero_gender' && this.stage) this.stage.setHeroGender(state.heroGender);
      if (evt === 'mill_choice' && this.gladeId === 'glade_4') {
        this.scene.restart({ gladeId: 'glade_4' });
      }
    });
    this.events.once('shutdown', () => {
      if (this.unsub) this.unsub();
    });
  }

  update(_time, delta) {
    this.stage?.update(Math.min(0.05, delta / 1000));
  }
}
