/**
 * src/v2/scenes/VillageScene.js — деревня Светлый Брод (этап 5, дизайн v3.3, 8.1 и 14.2).
 *
 * Отдельная маленькая сцена: печь пекаря Тихона (улика 1 — иней в горячей печи, финал дела — вернуть
 * уголёк Терновницы), Тихон и мальчишка Митя. С каждым раскрытым делом в домах загораются окна.
 * Пока картины деревни нет, фон — заглушка из ТЗ (bg_village), подкрашенная тёплым светом.
 */

import Phaser from 'phaser';
import manifest from '../../../config/assets.manifest.json';
import { gameState } from '../state/GameState.js';
import { STORY, STORY_CASES, caseById } from '../state/systems/story.js';
import { ITEM_NAMES } from '../ui/uiKit.js';
import { audioAnchors } from '../audio/AudioAnchors.js';
import { WorldStage, LAYER } from '../world/WorldRenderer.js';
import { travelTo } from './travel.js';

const V = STORY.village;

export class VillageScene extends Phaser.Scene {
  constructor() {
    super('VillageScene');
  }

  create() {
    const ui = this.registry.get('ui');
    this.ui = ui;
    gameState.setLocation('village');
    if (!gameState.storyFlag('village_visited') && gameState.prologueDone) gameState.act('story_flag', { flag: 'village_visited' });
    audioAnchors.setMusicTheme('city');
    const bgKey = manifest.assets[V.bg] ? V.bg : 'bg_porch_twilight';
    const painted = !!manifest.assets[bgKey]?.bakedScene;
    this.stage = new WorldStage(this, {
      bgKey,
      fireflyCount: 10,
      fireflyColor: 0xffcf6e,
      walkBounds: painted ? { minX: 40, maxX: 468, minY: 430, maxY: 800 } : { minX: 48, maxX: 492, minY: 460, maxY: 790 },
      heroStart: { x: 270, y: 760 },
      heroGender: gameState.data.heroGender,
    });
    // Заглушка: деревня пока на картине крыльца — тёплый вечерний свет отличает её от двора
    if (manifest.assets[V.bg]?.status !== 'ready') {
      this.add.rectangle(270, 480, 540, 960, 0xffa040, 0.12).setDepth(LAYER.ATMOS - 1);
    }
    this.tapHint = null;
    this._build(ui);
    this.events.once('shutdown', () => this._hideTapHint());
  }

  _build(ui) {
    const s = gameState.data;
    const caseDone = s.casesCompleted.includes(STORY.case.id);
    const hasClue1 = gameState.story.clues.includes('clue_frost_in_oven');
    const step = gameState.storyStep;
    const say = (who, text, extra = {}) => ui?.showDialogue({ ...gameState.storyLine({ who, text }), ...extra });

    // Печь пекаря
    const oven = this.stage.addProp({
      id: 'baker_oven', texture: caseDone ? 'prop_baker_hearth_lit' : 'prop_baker_hearth', x: V.oven.x, y: V.oven.y,
      glowColor: caseDone ? 0xffb05c : 0x9fc8ff, glowAlpha: caseDone ? 0.3 : 0.18,
      badgeText: caseDone ? 'Печь горит' : 'Печь Тихона', badgeColor: caseDone ? 0xffb05c : 0x9fc8ff,
      onInteract: caseDone ? () => say('tikhon', STORY.glade1Lines.ovenLit) : (prop) => this._onOven(prop),
    });
    if (!hasClue1 && !caseDone) oven.sprite.setTint(0xcfe6ff);

    this.stage.addProp({
      id: 'npc_tikhon', texture: 'npc_tikhon', x: V.tikhon.x, y: V.tikhon.y, bob: true,
      onInteract: () => say('tikhon', caseDone ? STORY.glade1Lines.ovenLit
        : hasClue1 ? 'Иней! В горячей печи! Это не сквозняк, ведунья.' : 'Третью ночь гаснет печь. Глянь сама — внутри холод.'),
    });
    this.stage.addProp({
      id: 'npc_mitya', texture: 'npc_mitya', x: V.mitya.x, y: V.mitya.y, bob: true,
      onInteract: () => ui?.showDialogue({ speaker: 'Митя', portrait: 'portrait_mitya', text: 'Не я! Я только сажей рисовал. На заборе. Немножко.' }),
    });

    // Этап 6: тёплый каравай от Тихона — раз в день после раскрытого дела
    if (gameState.karavaiReady) {
      this.stage.addProp({
        id: 'village_karavai', texture: 'prop_karavai', x: V.tikhon.x + 70, y: V.tikhon.y + 40, displayW: 64, displayH: 46, collides: false, bob: true,
        glowColor: 0xffb05c, badgeText: 'Каравай', badgeColor: 0xffb05c,
        onInteract: (prop) => {
          const res = gameState.act('claim_karavai');
          if (!res.ok) return;
          this.stage.spawnBurst(prop.x, prop.y, 0xffb05c, 14);
          this.stage.removeProp(prop);
          say('tikhon', 'С пылу с жару! Каждое утро — тебе первый каравай.');
        },
      });
    }

    // Этап 8: жители дел 2–4 (Агафья, Савва, колодец) и Гордей после главы
    for (const c of STORY_CASES.slice(1)) {
      if (!s.worldState.gladesUnlocked.includes(c.glade)) continue;
      const pos = V[c.closeAt];
      if (!pos) continue;
      const isWell = c.closeAt === 'village_well';
      const tex = isWell ? 'prop_village_well' : `npc_${c.closeAt}`;
      const prop = this.stage.addProp({
        id: c.closeAt, texture: manifest.assets[tex] ? tex : 'npc_tikhon', x: pos.x, y: pos.y, bob: !isWell,
        glowColor: s.casesCompleted.includes(c.id) ? null : 0xffbe55,
        badgeText: s.casesCompleted.includes(c.id) ? null : isWell ? 'Колодец' : STORY.speakers[c.closeAt]?.name, badgeColor: 0xffbe55,
        onInteract: () => this._onCaseNpc(c.id),
      });
      this.caseProps ||= {};
      this.caseProps[c.closeAt] = prop;
    }
    if (s.casesCompleted.includes('case_poisoned_well') && V.gordey) {
      this.stage.addProp({
        id: 'npc_gordey', texture: manifest.assets.npc_gordey ? 'npc_gordey' : 'npc_tikhon', x: V.gordey.x, y: V.gordey.y, bob: true,
        onInteract: () => say('gordey', 'Я молол сны людей… Простите. Теперь мелю только муку. Честно.'),
      });
    }
    // Ярмарка на площади, когда закрыты все дела главы (14.2)
    if (STORY_CASES.every((c) => s.casesCompleted.includes(c.id))) {
      for (let i = 0; i < 6; i++) {
        this.add.circle(60 + i * 84, 420 + (i % 2) * 16, 9, [0xff6b6b, 0xffcf5a, 0x8ff0a4, 0x9fc8ff][i % 4], 0.85).setDepth(LAYER.ATMOS);
      }
      if (gameState.takeStoryLine('chapter_fair')) say('matryona', STORY.chapterEnd.line.text);
    }

    // Окна загораются с каждым раскрытым делом (14.2)
    const lit = s.casesCompleted.length;
    for (let i = 0; i < Math.min(4, lit); i++) {
      this.add.circle(110 + i * 105, 470 - (i % 2) * 20, 14, 0xffcf6e, 0.55).setDepth(LAYER.ATMOS);
    }

    this.stage.addProp({
      id: 'exit_yard', texture: 'decor_signpost', x: V.exitYard.x, y: V.exitYard.y, displayW: 44, displayH: 70, collides: false, flipX: true,
      badgeText: V.exitYard.label, badgeColor: 0x5ec46a, onInteract: () => travelTo(this, 'hub'),
    });
    const exitGlade = this.stage.addProp({
      id: 'exit_glade_1', texture: 'decor_signpost', x: V.exitGlade.x, y: V.exitGlade.y, displayW: 44, displayH: 70, collides: false,
      glowColor: 0x5ec46a, badgeText: V.exitGlade.label, badgeColor: 0x5ec46a, onInteract: () => travelTo(this, 'glade_1'),
    });

    ui?.setMode('world', {
      scene: this,
      locationTitle: 'Деревня Светлый Брод',
      highlightSight: step?.id === 'v1_village',
      onSight: () => this._onSight(oven),
      onTravel: (loc) => travelTo(this, loc),
      onStartCombat: (spec) => this.scene.start('CombatScene', spec),
    });

    const focusProp = step?.scene === 'village' && step.focus !== 'oven' ? this.caseProps?.[step.focus] : null;
    if (focusProp) this._showTapHint(focusProp.x, focusProp.y - 70);
    else if (step?.scene === 'village') this._showTapHint(oven.x, oven.y - 70);
    else if (step?.scene?.startsWith('glade_')) this._showTapHint(exitGlade.x, exitGlade.y - 60);
    if (step?.id === 'v1_village' && gameState.takeStoryLine('village_enter')) {
      say('tikhon', 'Вот она, печь. Дрова горят, а тепла нет. Глянь Взглядом!');
    }
  }

  /** Житель дела 2–4: улики → виновник в Книге → зелье дела закрывает дело здесь. */
  _onCaseNpc(caseId) {
    const ui = this.ui;
    const c = caseById(caseId);
    const who = c.closeAt === 'village_well' ? 'cat' : c.closeAt;
    const say = (w, text, extra = {}) => ui?.showDialogue({ ...gameState.storyLine({ who: w, text }), ...extra });
    if (gameState.data.casesCompleted.includes(c.id)) return say(who, c.closeLine);
    if (!gameState.caseVerdict(c.id)) {
      const enter = STORY.gladeLines?.[c.glade]?.enter;
      return say(who, enter && who !== 'cat' ? enter.text : `${c.ask} Найди улики на поляне и реши в Книге.`);
    }
    const pot = ITEM_NAMES[c.potion] || c.potion;
    if (gameState.itemQty(c.potion) < 1) return say('cat', `Виновник ясен. Теперь нужен ${pot}: свари в Котле.`);
    say('cat', `${pot} готов. Отдай — и дело закрыто.`, {
      ctaLabel: pot, ctaIcon: `icon_${c.potion}`,
      onCta: () => {
        const r = gameState.act('close_story_case', { caseId: c.id });
        if (!r?.ok) return;
        audioAnchors.playVictoryCoins?.();
        say(who, c.closeLine);
        this.time.delayedCall(1600, () => this.scene.restart());
      },
    });
  }

  _onOven(prop) {
    const ui = this.ui;
    if (!gameState.story.clues.includes('clue_frost_in_oven')) {
      ui?.showDialogue({ speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text: 'Дрова горят, а тепла нет. Глянь Взглядом — кнопка справа.' });
      ui?.setSightHighlight?.(true);
      return;
    }
    const r = gameState.act('light_baker_oven');
    if (r?.ok) {
      audioAnchors.playSpellCast('spell_fire');
      this.stage.spawnBurst(prop.x, prop.y - 30, 0xffb05c, 24);
      ui?.showToast?.('Печь снова горит. Дело закрыто!');
      this.time.delayedCall(700, () => this.scene.restart());
    } else {
      const why = r?.reason === 'verdict' ? 'Сначала разберись в Книге, кто украл огонь.'
        : r?.reason === 'ember' ? 'Огонь у Терновницы в чаще. Без уголька печь не разжечь.' : 'Печь холодная.';
      ui?.showDialogue({ speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text: why });
    }
  }

  _onSight(oven) {
    audioAnchors.playSpellCast('spell_astral');
    this.stage.triggerSightWave();
    this.ui?.setSightHighlight?.(false);
    if (Math.hypot(this.stage.hero.x - oven.x, this.stage.hero.y - oven.y) > 260) {
      this.stage.spawnFloatingText(this.stage.hero.x, this.stage.hero.y - 125, 'Подойди к печи', '#4fc3f7');
      return;
    }
    const r = gameState.act('collect_clue', { clueId: 'clue_frost_in_oven' });
    if (r?.ok) {
      audioAnchors.playClueChime();
      this.stage.spawnFloatingText(oven.x, oven.y - 90, `Улика ${r.count} из ${r.total}: иней в горячей печи!`, '#9b6bff');
      this._hideTapHint();
      this.time.delayedCall(900, () => this.scene.restart());
    } else {
      this.stage.spawnFloatingText(this.stage.hero.x, this.stage.hero.y - 125, 'Взгляд сквозь морок', '#4fc3f7');
    }
  }

  _showTapHint(x, y) {
    this._hideTapHint();
    const rings = [];
    for (let i = 0; i < 2; i++) {
      const ring = this.add.circle(x, y, 22).setStrokeStyle(4, 0xffbe55, 1).setFillStyle(0xffbe55, 0.12).setDepth(LAYER.FX + 2);
      this.tweens.add({ targets: ring, scale: { from: 0.6, to: 2.1 }, alpha: { from: 1, to: 0 }, duration: 1100, delay: i * 550, repeat: -1, ease: 'Cubic.easeOut' });
      rings.push(ring);
    }
    this.tapHint = rings;
  }

  _hideTapHint() {
    for (const r of this.tapHint || []) { this.tweens.killTweensOf(r); r.destroy(); }
    this.tapHint = null;
  }

  update(_t, delta) {
    this.stage?.update(Math.min(0.05, delta / 1000));
  }
}
