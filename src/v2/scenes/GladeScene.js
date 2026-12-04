/**
 * src/v2/scenes/GladeScene.js — 4-слойная ортографическая сцена Полян 1–4 (Спринты 2 и 5).
 *
 * Реализует все 4 Поляны Главы 1 («Лунный край»):
 *   - Поляна 1 «Светлячковая опушка»: трава/пыль, Куст-воришка, горячий ключ (под Лёд), улика 1.
 *   - Поляна 2 «Грибная тропа»: грибы/смола, Лесной пень-громила, терновник (под Огонь -> Уголёк очага), улика 2.
 *   - Поляна 3 «Зеркальный пруд»: серебряная роса/осколки, Болотный огонёк, спасение Лунной Совы + пробуждение Льда, улика 3.
 *   - Поляна 4 «Старая мельница»: 3 визуальных состояния фона (сумерки / светлая / уговор), Старая мельница,
 *     босс Жадный Мельник (3 волны), моральная развилка (Изгнать / Уговор -> Ночной цвет), улика 4.
 *
 * Раскладка — config/glade-layouts.json (мир 960×1440). Фон — цельная картина поляны из пакета 3
 * (manifest paintedGlade, грузится при входе); пока её нет — запасной тайловый террейн из той же раскладки.
 */

import Phaser from 'phaser';
import balanceConfig from '../../../config/balance.config.json';
import contentConfig from '../../../config/content.config.json';
import { gameState } from '../state/GameState.js';
import { audioAnchors } from '../audio/AudioAnchors.js';
import manifest from '../../../config/assets.manifest.json';
import gladeLayouts from '../../../config/glade-layouts.json';
import { WorldStage } from '../world/WorldRenderer.js';
import { zonesOfGlade } from '../state/systems/zones.js';
import { fallbackTerrain, gladeBgKey, hex, isPaintedGlade, waterBlocks, withHexColors } from '../world/gladeLayout.js';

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

const LAYOUT = gladeLayouts.world;
const GLADE_W = LAYOUT.w;
const GLADE_H = LAYOUT.h;

export class GladeScene extends Phaser.Scene {
  constructor() {
    super('GladeScene');
  }

  init(data = {}) {
    this.gladeId = data.gladeId || 'glade_1';
    this.openMillChoiceOnEnter = !!data.openMillChoice;
  }

  /** Этап 4: поляна из зон (пока Поляна 1) открывается сценой зоны. */
  _redirectToZones() {
    const zones = zonesOfGlade(this.gladeId);
    if (!zones) return false;
    const cur = gameState.data.worldState.currentZone;
    this.scene.start('ZoneScene', { zoneId: zones.includes(cur) ? cur : zones[0] });
    return true;
  }

  /** Картина поляны (около 0,5 МБ) грузится при входе на поляну, а не на старте игры. */
  preload() {
    if (zonesOfGlade(this.gladeId)) return;
    const layout = gladeLayouts.glades[this.gladeId] || gladeLayouts.glades.glade_1;
    const key = gladeBgKey(layout, gameState.data.worldState.chapterChoice);
    if (isPaintedGlade(manifest, key) && !this.textures.exists(key)) {
      this.load.image(key, manifest.assets[key].path);
    }
  }

  create() {
    if (this._redirectToZones()) return;
    const ui = this.registry.get('ui');
    const layout = gladeLayouts.glades[this.gladeId] || gladeLayouts.glades.glade_1;
    const gladeCfg = balanceConfig.worldAndEnergy.glades.find((g) => g.id === this.gladeId)
      || balanceConfig.worldAndEnergy.glades[0];
    const gladeMeta = contentConfig.glades[this.gladeId] || contentConfig.glades.glade_1;

    audioAnchors.setMusicTheme(layout.music || 'forest');

    // Поляна 4 меняет вид после моральной развилки (сумерки / свет / уговор)
    const choice = gameState.data.worldState.chapterChoice;
    const bgKey = gladeBgKey(layout, choice);
    const painted = isPaintedGlade(manifest, bgKey) && this.textures.exists(bgKey);
    this.painted = painted;
    const fireflyColor = hex(layout.fireflyColorByChoice?.[choice] || layout.fireflyColor || '#ffbe55');

    this.stage = new WorldStage(this, {
      bgKey,
      worldW: GLADE_W,
      worldH: GLADE_H,
      terrain: painted ? null : fallbackTerrain(layout, choice),
      ponds: layout.water || [],
      wildlife: true,
      fireflyCount: layout.fireflyCount || 24,
      fireflyColor,
      walkBounds: { ...LAYOUT.walkBounds },
      heroStart: layout.heroStart,
      heroGender: gameState.data.heroGender,
    });

    // Вода непроходима в обоих видах; скалы, стены терновника и колесо нарисованы только на картине
    this.stage.addBlocks(waterBlocks(layout.water));
    if (painted) this.stage.addBlocks(layout.blocks || []);

    // Деревья переднего плана: герой заходит за крону (компактный хитбокс по стволу)
    const trees = painted ? layout.fgTrees : [...layout.fgTrees, ...layout.fallback.trees];
    for (const t of trees) {
      this.stage.addProp({ texture: t.texture, x: t.x, y: t.y, sway: true });
    }

    // Мелкий декор нарисован на картине; в запасном виде — спрайты v1 (фонари, камни, цветы, грибы)
    if (!painted) {
      for (const d of layout.fallback.decor || []) this.stage.addProp(withHexColors(d));
    }

    // Старая мельница на Поляне 4
    const defeatedMap = gameState.data.worldState.defeatedGuards[this.gladeId] || {};
    if (layout.millProp) {
      const bossDefeated = !!defeatedMap[layout.guard?.id];
      const ch = choice;
      this.stage.addProp({
        id: layout.millProp.id,
        texture: layout.millProp.texture,
        x: layout.millProp.x,
        y: layout.millProp.y,
        displayW: layout.millProp.displayW,
        displayH: layout.millProp.displayH,
        hitbox: layout.millProp.hitbox,
        // На живописном фоне мельница нарисована: остаётся касаемая зона с подписью
        baked: painted,
        shadow: !painted,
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
    if (layout.pactNode && choice === 'pact') {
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
    const b = layout.barrier ? { ...layout.barrier, color: hex(layout.barrier.color) } : null;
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

    if (layout.hearth) this._addBakerHearth(ui, layout.hearth);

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
      x: layout.signpost.x,
      y: layout.signpost.y,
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

  _addBakerHearth(ui, { x, y }) {
    const caseId = 'case_hearth_ember';
    const completed = gameState.data.casesCompleted.includes(caseId);
    // Горящий очаг из пакета 3, пока его нет — костёр v1
    const litArt = manifest.assets.prop_baker_hearth_lit?.status === 'ready';
    const addLit = () => this.stage.addProp({
      id: 'baker_hearth_lit', texture: litArt ? 'prop_baker_hearth_lit' : 'decor_campfire', x, y,
      ...(litArt ? {} : { displayW: 76, displayH: 74 }), glowColor: 0xffb05c,
      glowAlpha: 0.29, badgeText: 'Очаг горит', collides: false,
    });
    if (completed) {
      addLit();
      return;
    }
    this.stage.addProp({
      id: 'baker_hearth', texture: 'prop_baker_hearth', x, y,
      ...(litArt ? {} : { displayW: 52, displayH: 84 }), badgeText: 'Погасший очаг',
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
