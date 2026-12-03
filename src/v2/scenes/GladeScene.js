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

const GLADE_W = 960;
const GLADE_H = 1520;

const GLADE_LAYOUTS = {
  glade_1: {
    bgKey: 'bg_glade_1',
    music: 'forest',
    title: 'Поляна 1 — Светлячковая опушка',
    heroStart: { x: 480, y: 1210 },
    fireflyCount: 28,
    fireflyColor: 0xffcf5a,
    terrain: {
      groundTile: 'tile_grass',
      clearings: [
        { tile: 'tile_dirt', x: 485, y: 840, rx: 165, ry: 115 },
        { tile: 'tile_dirt', x: 480, y: 1230, rx: 135, ry: 90 },
        { tile: 'tile_dirt', x: 730, y: 440, rx: 110, ry: 85 },
      ],
      paths: [
        { tile: 'tile_dirt', width: 92, points: [[480, 1410], [470, 1140], [505, 860], [460, 560], [340, 440]] },
        { tile: 'tile_dirt', width: 74, points: [[505, 820], [640, 720], [720, 560], [745, 430]] },
      ],
    },
    trees: [
      { texture: 'prop_tree_dark_1', x: 118, y: 390 },
      { texture: 'prop_tree_autumn_1', x: 848, y: 400 },
      { texture: 'decor_birch', x: 240, y: 520 },
      { texture: 'prop_tree_dark_2', x: 112, y: 780 },
      { texture: 'prop_tree_autumn_2', x: 860, y: 760 },
      { texture: 'decor_birch', x: 785, y: 1090 },
      { texture: 'prop_tree_autumn_1', x: 136, y: 1160 },
      { texture: 'prop_tree_dark_1', x: 842, y: 1320 },
      { texture: 'prop_tree_dark_2', x: 185, y: 1410 },
    ],
    decor: [
      { texture: 'decor_campfire', x: 356, y: 1138, glowColor: 0xff6b2b, glowAlpha: 0.24 },
      { texture: 'decor_lantern_1', x: 416, y: 1315, glowColor: 0xffbe55, glowAlpha: 0.22, collides: false },
      { texture: 'decor_lantern_2', x: 562, y: 920, glowColor: 0xffbe55, glowAlpha: 0.2, collides: false },
      { texture: 'decor_bush_1', x: 235, y: 1045, sway: true, collides: false },
      { texture: 'decor_bush_2', x: 720, y: 960, sway: true, collides: false },
      { texture: 'decor_bush_1', x: 645, y: 520, sway: true, collides: false },
      { texture: 'decor_flower_purple', x: 365, y: 925, sway: true, collides: false },
      { texture: 'decor_flower_white', x: 610, y: 1160, sway: true, collides: false },
      { texture: 'decor_flower_purple', x: 575, y: 650, sway: true, collides: false },
      { texture: 'decor_rock_small', x: 295, y: 710, collides: false },
      { texture: 'decor_rock_medium', x: 690, y: 805 },
    ],
    nodes: [
      { id: 'herb_1', texture: 'node_lunar_herb', x: 335, y: 1015, label: 'Лунная трава', reward: { lunar_herb: 3, coins: 35 } },
      { id: 'herb_2', texture: 'node_lunar_herb', x: 642, y: 985, label: 'Лунная трава', reward: { lunar_herb: 3, coins: 35 } },
      { id: 'dust_1', texture: 'node_rune_dust', x: 345, y: 585, label: 'Руническая пыль', reward: { rune_dust: 4, coins: 50 } },
    ],
    guard: { id: 'guard_1', texture: 'enemy_briar_idle', x: 492, y: 790, label: 'Куст-воришка (Бой)' },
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
      x: 720,
      y: 565,
      chest: { x: 755, y: 428 },
    },
    hiddenSeal: { id: 'seal_glade_1', x: 270, y: 865 },
  },

  glade_2: {
    bgKey: 'bg_glade_2',
    music: 'forest',
    title: 'Поляна 2 — Грибная тропа',
    heroStart: { x: 480, y: 1210 },
    fireflyCount: 24,
    fireflyColor: 0xffb347,
    terrain: {
      groundTile: 'tile_grass',
      groundTint: 0xeedfc4,
      clearings: [
        { tile: 'tile_dirt', x: 485, y: 800, rx: 165, ry: 115 },
        { tile: 'tile_dirt', x: 480, y: 1230, rx: 130, ry: 88 },
      ],
      paths: [
        { tile: 'tile_dirt', width: 88, points: [[480, 1410], [450, 1110], [520, 810], [455, 530], [720, 520]] },
      ],
    },
    trees: [
      { texture: 'prop_tree_autumn_1', x: 122, y: 380 },
      { texture: 'prop_tree_dark_2', x: 846, y: 390 },
      { texture: 'prop_tree_autumn_2', x: 114, y: 785 },
      { texture: 'prop_tree_dark_1', x: 854, y: 790 },
      { texture: 'prop_tree_autumn_1', x: 145, y: 1170 },
      { texture: 'prop_tree_autumn_2', x: 836, y: 1245 },
      { texture: 'decor_birch', x: 315, y: 430 },
    ],
    decor: [
      { texture: 'decor_mush_red', x: 375, y: 1125, sway: true, collides: false },
      { texture: 'decor_mush_brown', x: 590, y: 1090, sway: true, collides: false },
      { texture: 'decor_mush_red', x: 645, y: 745, sway: true, collides: false },
      { texture: 'decor_mush_brown', x: 265, y: 690, sway: true, collides: false },
      { texture: 'decor_lantern_2', x: 412, y: 1300, glowColor: 0xffbe55, glowAlpha: 0.22, collides: false },
      { texture: 'decor_campfire', x: 610, y: 1165, glowColor: 0xff6b2b, glowAlpha: 0.24 },
      { texture: 'decor_bush_2', x: 230, y: 950, sway: true, collides: false },
      { texture: 'decor_bush_1', x: 745, y: 940, sway: true, collides: false },
      { texture: 'decor_rock_medium', x: 315, y: 745 },
      { texture: 'decor_flower_white', x: 550, y: 635, sway: true, collides: false },
    ],
    nodes: [
      { id: 'mush_1', texture: 'node_glow_mushroom', x: 340, y: 1015, label: 'Светящийся гриб', reward: { glow_mushroom: 4, coins: 55 } },
      { id: 'mush_2', texture: 'node_glow_mushroom', x: 650, y: 940, label: 'Светящийся гриб', reward: { glow_mushroom: 4, coins: 55 } },
      { id: 'resin_1', texture: 'node_amber_resin', x: 325, y: 580, label: 'Янтарная смола', reward: { amber_resin: 4, coins: 65 } },
    ],
    guard: { id: 'guard_2', texture: 'enemy_stump_idle', x: 490, y: 755, label: 'Лесной пень (Бой • Лиса)' },
    barrier: {
      id: 'bramble_2',
      texture: 'prop_bramble_cursed',
      solvedTexture: null,
      requiresSpell: 'spell_fire',
      badge: 'Нужен Огонь',
      readyBadge: 'Сжечь Огнём!',
      badgeIcon: 'icon_gift_fire',
      color: 0xff6b2b,
      solvedText: 'Тайник открыт! Амулет «Уголёк очага» + 15 сапф.',
      x: 718,
      y: 560,
      chest: { x: 755, y: 426 },
    },
    hiddenSeal: { id: 'seal_glade_2', x: 275, y: 855 },
  },

  glade_3: {
    bgKey: 'bg_glade_3',
    music: 'grove',
    title: 'Поляна 3 — Зеркальный пруд',
    heroStart: { x: 480, y: 1210 },
    fireflyCount: 30,
    fireflyColor: 0x7fe8ff,
    terrain: {
      groundTile: 'tile_grass',
      groundTint: 0xd4ecea,
      clearings: [
        { tile: 'tile_dirt', x: 480, y: 1230, rx: 135, ry: 85 },
        { tile: 'tile_dirt', x: 495, y: 505, rx: 145, ry: 95 },
      ],
      paths: [
        { tile: 'tile_dirt', width: 84, points: [[480, 1410], [480, 1080], [285, 920], [275, 630], [495, 505]] },
        { tile: 'tile_dirt', width: 78, points: [[480, 1080], [690, 920], [700, 620], [495, 505]] },
      ],
      ponds: [
        { tile: 'tile_water', x: 495, y: 775, rx: 165, ry: 115 },
      ],
    },
    trees: [
      { texture: 'prop_tree_dark_1', x: 118, y: 390 },
      { texture: 'prop_tree_dark_2', x: 845, y: 395 },
      { texture: 'decor_birch', x: 150, y: 790 },
      { texture: 'decor_birch', x: 825, y: 785 },
      { texture: 'prop_tree_autumn_2', x: 142, y: 1185 },
      { texture: 'prop_tree_autumn_1', x: 830, y: 1225 },
    ],
    decor: [
      { texture: 'decor_bridge', x: 495, y: 925, collides: false, flatGround: true },
      { texture: 'decor_reeds', x: 345, y: 785, sway: true, swayAmp: 3, collides: false },
      { texture: 'decor_reeds', x: 640, y: 765, sway: true, swayAmp: 3, collides: false },
      { texture: 'decor_reeds', x: 410, y: 690, sway: true, swayAmp: 3, collides: false },
      { texture: 'decor_lantern_1', x: 412, y: 1300, glowColor: 0x7fe8ff, glowAlpha: 0.24, collides: false },
      { texture: 'decor_lantern_2', x: 605, y: 545, glowColor: 0x7fe8ff, glowAlpha: 0.24, collides: false },
      { texture: 'decor_flower_white', x: 350, y: 1095, sway: true, collides: false },
      { texture: 'decor_flower_purple', x: 615, y: 1070, sway: true, collides: false },
      { texture: 'decor_rock_small', x: 675, y: 845, collides: false },
    ],
    nodes: [
      { id: 'dew_1', texture: 'node_silver_dew', x: 300, y: 995, label: 'Серебряная роса', reward: { silver_dew: 4, coins: 85 } },
      { id: 'dew_2', texture: 'node_silver_dew', x: 682, y: 945, label: 'Серебряная роса', reward: { silver_dew: 4, coins: 85 } },
      { id: 'shard_1', texture: 'node_lunar_shard', x: 678, y: 525, label: 'Лунный осколок', reward: { lunar_shard: 4, coins: 100 } },
    ],
    guard: { id: 'guard_3', texture: 'enemy_wisp_idle', x: 495, y: 515, label: 'Болотный огонёк (Бой • Сова + Лёд)' },
    barrier: null,
    hiddenSeal: { id: 'seal_glade_3', x: 278, y: 575 },
  },

  glade_4: {
    bgKey: 'bg_glade_4_dusk',
    music: 'grove',
    title: 'Поляна 4 — Старая мельница',
    heroStart: { x: 480, y: 1185 },
    fireflyCount: 32,
    fireflyColor: 0xd4a44c,
    terrainByChoice: {
      dusk: {
        groundTile: 'tile_grave',
        clearings: [
          { tile: 'tile_stone', x: 480, y: 675, rx: 220, ry: 165 },
          { tile: 'tile_stone', x: 480, y: 1210, rx: 135, ry: 90 },
        ],
        paths: [
          { tile: 'tile_stone', width: 96, points: [[480, 1400], [480, 1080], [480, 740]] },
        ],
        overlayShade: 'rgba(22, 12, 28, 0.14)',
      },
      exile: {
        groundTile: 'tile_grass',
        groundTint: 0xf7f0d8,
        clearings: [
          { tile: 'tile_stone', x: 480, y: 675, rx: 220, ry: 165 },
          { tile: 'tile_stone', x: 480, y: 1210, rx: 135, ry: 90 },
        ],
        paths: [
          { tile: 'tile_stone', width: 96, points: [[480, 1400], [480, 1080], [480, 740]] },
        ],
      },
      pact: {
        groundTile: 'tile_grass',
        groundTint: 0xbcb0e8,
        clearings: [
          { tile: 'tile_stone', x: 480, y: 675, rx: 220, ry: 165 },
          { tile: 'tile_stone', x: 480, y: 1210, rx: 135, ry: 90 },
        ],
        paths: [
          { tile: 'tile_stone', width: 96, points: [[480, 1400], [480, 1080], [480, 740]] },
        ],
        overlayShade: 'rgba(42, 24, 72, 0.18)',
      },
    },
    trees: [
      { texture: 'prop_tree_dark_2', x: 118, y: 455 },
      { texture: 'prop_tree_autumn_1', x: 842, y: 455 },
      { texture: 'prop_tree_dark_1', x: 120, y: 865 },
      { texture: 'prop_tree_autumn_2', x: 846, y: 860 },
      { texture: 'prop_tree_dark_2', x: 155, y: 1235 },
      { texture: 'prop_tree_autumn_1', x: 825, y: 1245 },
    ],
    decor: [
      { texture: 'decor_lantern_2', x: 325, y: 540, glowColor: 0xffbe55, glowAlpha: 0.25, collides: false },
      { texture: 'decor_lantern_2', x: 635, y: 540, glowColor: 0xffbe55, glowAlpha: 0.25, collides: false },
      { texture: 'decor_lantern_1', x: 412, y: 1290, glowColor: 0xffbe55, glowAlpha: 0.22, collides: false },
      { texture: 'decor_campfire', x: 625, y: 1110, glowColor: 0xff6b2b, glowAlpha: 0.24 },
      { texture: 'decor_bush_1', x: 235, y: 650, sway: true, collides: false },
      { texture: 'decor_bush_2', x: 735, y: 655, sway: true, collides: false },
      { texture: 'decor_flower_purple', x: 350, y: 1090, sway: true, collides: false },
      { texture: 'decor_flower_white', x: 605, y: 845, sway: true, collides: false },
      { texture: 'decor_rock_medium', x: 255, y: 1020 },
    ],
    nodes: [
      { id: 'pollen_1', texture: 'node_mill_pollen', x: 330, y: 945, label: 'Мельничная пыльца', reward: { mill_pollen: 3, coins: 120 } },
      { id: 'pollen_2', texture: 'node_mill_pollen', x: 635, y: 955, label: 'Мельничная пыльца', reward: { mill_pollen: 3, coins: 120 } },
    ],
    pactNode: { id: 'night_bloom_1', texture: 'node_night_bloom', x: 660, y: 665, label: 'Ночной цвет (Уговор)', reward: { night_bloom: 3, coins: 90 } },
    millProp: { id: 'old_mill', texture: 'prop_old_mill', x: 480, y: 520, displayW: 344, displayH: 206 },
    guard: { id: 'guard_4', texture: 'boss_miller_idle', x: 480, y: 745, label: 'Жадный Мельник (БОСС)' },
    barrier: null,
    hiddenSeal: { id: 'seal_glade_4', x: 290, y: 815 },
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

    audioAnchors.setMusicTheme(layout.music || 'forest');

    // 3 визуальных состояния Поляны 4 в зависимости от моральной развилки
    let bgKey = layout.bgKey;
    let terrain = layout.terrain;
    let fireflyColor = layout.fireflyColor || 0xffbe55;
    if (this.gladeId === 'glade_4') {
      const ch = gameState.data.worldState.chapterChoice;
      bgKey = ch === 'exile' ? 'bg_glade_4_bright' : ch === 'pact' ? 'bg_glade_4_pact' : 'bg_glade_4_dusk';
      terrain = layout.terrainByChoice[ch || 'dusk'] || layout.terrainByChoice.dusk;
      fireflyColor = ch === 'exile' ? 0xffe072 : ch === 'pact' ? 0xb58aff : 0xd4a44c;
    }

    this.stage = new WorldStage(this, {
      bgKey,
      worldW: GLADE_W,
      worldH: GLADE_H,
      terrain,
      wildlife: true,
      fireflyCount: layout.fireflyCount || 24,
      fireflyColor,
      walkBounds: { minX: 72, maxX: GLADE_W - 72, minY: 230, maxY: GLADE_H - 120 },
      heroStart: layout.heroStart,
      heroGender: gameState.data.heroGender,
    });

    // Деревья (Слой 2 — крупная крона, компактный хитбокс строго по стволу)
    for (const t of layout.trees) {
      this.stage.addProp({
        texture: t.texture,
        x: t.x,
        y: t.y,
        sway: true,
      });
    }

    // Природный декор v1 (костры, фонари, кусты, цветы, грибы, камни, камыш, мостик)
    for (const d of layout.decor || []) {
      this.stage.addProp(d);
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
        hitbox: { w: 230, h: 52, offsetY: 0 },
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

    // Страж / Босс поляны (живописные монстры из monster-redesign)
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

    if (this.gladeId === 'glade_1') this._addBakerHearth(ui);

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

    // Обратный указатель тропы в Хижину (внизу центр)
    this.stage.addProp({
      id: 'back_to_hub',
      texture: 'decor_signpost',
      x: 480,
      y: 1345,
      displayW: 50,
      displayH: 82,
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

  _addBakerHearth(ui) {
    const caseId = 'case_hearth_ember';
    const completed = gameState.data.casesCompleted.includes(caseId);
    const x = 533;
    const y = 1101;
    const addLit = () => this.stage.addProp({
      id: 'baker_hearth_lit', texture: 'decor_campfire', x, y,
      displayW: 76, displayH: 74, glowColor: 0xffb05c,
      glowAlpha: 0.29, badgeText: 'Очаг горит', collides: false,
    });
    if (completed) {
      addLit();
      return;
    }
    this.stage.addProp({
      id: 'baker_hearth', texture: 'prop_baker_hearth', x, y,
      displayW: 52, displayH: 84, badgeText: 'Погасший очаг',
      badgeIcon: 'icon_gift_fire', badgeColor: 0xe59d66, collides: false,
      onInteract: (prop) => ui?.showDialogue({
        speaker: 'Кот-хранитель',
        portrait: 'portrait_cat_keeper',
        text: 'У пекаря опять погас очаг. Здесь поможет Огонь.',
        ctaLabel: 'Разжечь',
        ctaIcon: 'icon_gift_fire',
        onCta: () => {
          const result = gameState.completeCase(caseId);
          if (!result.ok || prop.removed) return;
          audioAnchors.playSpellCast('spell_fire');
          this.stage.spawnBurst(x, y - 25, 0xffae5c, 21);
          this.stage.removeProp(prop);
          addLit();
          ui?.showToast('Очаг снова горит. Награда за дело получена.');
        },
      }),
    });
  }

  update(_time, delta) {
    this.stage?.update(Math.min(0.05, delta / 1000));
  }
}
