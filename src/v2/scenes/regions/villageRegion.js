/**
 * src/v2/scenes/regions/villageRegion.js — деревня Светлый Брод на карте главы 1 (дизайн v3.4, 14.2).
 *
 * Дома — отдельные спрайты в масштабе героя (3–4 R до конька). Дом жителя спит под инеем, пока его дело
 * не раскрыто; раскрыл — иней сходит, окна тёплые. Печь пекаря Тихона (улика 1 и финал дела 1), жители
 * дел 2–4 у своих домов, Митя бегает по площади, Фрол торгует на причале у брода, после главы — ярмарка.
 * Жители — мягкие тела: герой их обходит, а гуляющие жители сами уступают дорогу.
 */

import manifest from '../../../../config/assets.manifest.json';
import MAP from '../../../../config/chapter1/map.json';
import { gameState } from '../../state/GameState.js';
import { STORY, STORY_CASES, caseById } from '../../state/systems/story.js';
import { ITEM_NAMES } from '../../ui/uiKit.js';
import { audioAnchors } from '../../audio/AudioAnchors.js';

const V = MAP.anchors.village;

export class VillageRegion {
  constructor(host) {
    this.host = host;
    this.stage = host.stage;
    this.ui = host.ui;
    this.title = 'Деревня Светлый Брод';
    this.walkers = [];
    this.props = {};
  }

  _say(who, text, extra = {}) {
    this.ui?.showDialogue({ ...gameState.storyLine({ who, text }), ...extra });
  }

  build() {
    const s = gameState.data;
    const stage = this.stage;
    const caseDone = s.casesCompleted.includes(STORY.case.id);
    const hasClue1 = gameState.story.clues.includes('clue_frost_in_oven');

    // Дома: спят под инеем, пока дело хозяина не раскрыто
    for (const h of MAP.houses) {
      const solved = !h.case || s.casesCompleted.includes(h.case);
      const key = !solved && manifest.assets[`${h.key}_frost`] ? `${h.key}_frost` : h.key;
      this.props[h.id] = stage.addProp({ id: h.id, texture: key, x: h.x, y: h.y, shadow: false });
    }

    // Печь пекаря
    const oven = stage.addProp({
      id: 'baker_oven', texture: caseDone ? 'prop_baker_hearth_lit' : 'prop_baker_hearth', x: V.oven.x, y: V.oven.y,
      glowColor: caseDone ? 0xffb05c : 0x9fc8ff, glowAlpha: caseDone ? 0.3 : 0.18,
      badgeText: caseDone ? 'Печь горит' : 'Печь Тихона', badgeColor: caseDone ? 0xffb05c : 0x9fc8ff,
      onInteract: caseDone ? () => this._say('tikhon', STORY.glade1Lines.ovenLit) : (prop) => this._onOven(prop),
    });
    if (!hasClue1 && !caseDone) oven.sprite.setTint(0xcfe6ff);
    this.oven = oven;

    stage.addProp({
      id: 'npc_tikhon', texture: 'npc_tikhon', x: V.tikhon.x, y: V.tikhon.y,
      onInteract: () => this._say('tikhon', caseDone ? STORY.glade1Lines.ovenLit
        : hasClue1 ? 'Иней! В горячей печи! Это не сквозняк, ведунья.' : 'Третью ночь гаснет печь. Глянь сама — внутри холод.'),
    });
    const mitya = stage.addProp({
      id: 'npc_mitya', texture: 'npc_mitya', x: V.mitya.x, y: V.mitya.y,
      onInteract: () => this.ui?.showDialogue({ speaker: 'Митя', portrait: 'portrait_mitya', text: 'Не я! Я только сажей рисовал. На заборе. Немножко.' }),
    });
    // Митя гуляет по площади: от колодца к печи и обратно
    this._walk(mitya, [[V.mitya.x, V.mitya.y], [V.village_well.x + 120, V.village_well.y + 120], [V.oven.x + 120, V.oven.y + 140], [V.mitya.x - 60, V.mitya.y + 90]]);

    // Каравай от Тихона — раз в день после раскрытого дела
    if (gameState.karavaiReady) {
      stage.addProp({
        id: 'village_karavai', texture: 'prop_karavai', x: V.karavai.x, y: V.karavai.y, collides: false, bob: true,
        glowColor: 0xffb05c, badgeText: 'Каравай', badgeColor: 0xffb05c,
        onInteract: (prop) => {
          const res = gameState.act('claim_karavai');
          if (!res.ok) return;
          stage.spawnBurst(prop.x, prop.y, 0xffb05c, 14);
          stage.removeProp(prop);
          this._say('tikhon', 'С пылу с жару! Каждое утро — тебе первый каравай.');
        },
      });
    }

    // Колодец на площади и жители дел 2–4 у своих домов
    const wellCase = STORY_CASES.find((c) => c.closeAt === 'village_well');
    const wellOpen = wellCase && s.worldState.gladesUnlocked.includes(wellCase.glade);
    this.caseProps = {};
    this.caseProps.village_well = stage.addProp({
      id: 'village_well', texture: 'prop_moon_well', x: V.village_well.x, y: V.village_well.y,
      glowColor: wellOpen && !s.casesCompleted.includes(wellCase.id) ? 0xffbe55 : null,
      badgeText: wellOpen && !s.casesCompleted.includes(wellCase.id) ? 'Колодец' : null, badgeColor: 0xffbe55,
      onInteract: wellOpen ? () => this._onCaseNpc(wellCase.id) : () => this._say('cat', 'Колодец как колодец. Вода студёная.'),
    });
    for (const c of STORY_CASES.slice(1)) {
      if (c.closeAt === 'village_well' || !s.worldState.gladesUnlocked.includes(c.glade)) continue;
      const pos = V[c.closeAt];
      if (!pos) continue;
      const tex = `npc_${c.closeAt}`;
      this.caseProps[c.closeAt] = stage.addProp({
        id: c.closeAt, texture: manifest.assets[tex] ? tex : 'npc_tikhon', x: pos.x, y: pos.y,
        glowColor: s.casesCompleted.includes(c.id) ? null : 0xffbe55,
        badgeText: s.casesCompleted.includes(c.id) ? null : STORY.speakers[c.closeAt]?.name, badgeColor: 0xffbe55,
        onInteract: () => this._onCaseNpc(c.id),
      });
    }
    if (s.casesCompleted.includes('case_poisoned_well') && V.gordey) {
      const gordey = stage.addProp({
        id: 'npc_gordey', texture: manifest.assets.npc_gordey ? 'npc_gordey' : 'npc_tikhon', x: V.gordey.x, y: V.gordey.y,
        onInteract: () => this._say('gordey', 'Я молол сны людей… Простите. Теперь мелю только муку. Честно.'),
      });
      this._walk(gordey, [[V.gordey.x, V.gordey.y], [V.gordey.x - 160, V.gordey.y + 260], [V.gordey.x + 40, V.gordey.y + 420]]);
    }

    // Ярмарка на площади, когда закрыты все дела главы
    if (STORY_CASES.every((c) => s.casesCompleted.includes(c.id))) {
      for (const [key, x, y] of MAP.fair) stage.addProp({ texture: key, x, y });
      if (gameState.takeStoryLine('chapter_fair')) this._say('matryona', STORY.chapterEnd.line.text);
    }

    this.exitYard = stage.addProp({
      id: 'exit_yard', texture: 'decor_signpost', x: V.exitYard.x, y: V.exitYard.y, collides: false, flipX: true,
      badgeText: '← Хижина и опушка', badgeColor: 0x5ec46a, onInteract: () => this.host.travel('hub'),
    });
  }

  /** Подсказка сюжета: кольцо на печи или на жителе, к которому идти. */
  hint() {
    const step = gameState.storyStep;
    if (step?.scene !== 'village') return false;
    const focus = step.focus !== 'oven' ? this.caseProps?.[step.focus] : null;
    const p = focus || this.oven;
    this.host._showTapHint(p.x, p.y - 70);
    return true;
  }

  enter() {
    gameState.setLocation('village');
    if (!gameState.storyFlag('village_visited') && gameState.prologueDone) gameState.act('story_flag', { flag: 'village_visited' });
    const step = gameState.storyStep;
    if (step?.id === 'v1_village' && gameState.takeStoryLine('village_enter')) {
      this._say('tikhon', 'Вот она, печь. Дрова горят, а тепла нет. Глянь Взглядом!');
    }
    this.hint();
  }

  get highlightSight() {
    return gameState.storyStep?.id === 'v1_village';
  }

  /** Гуляющий житель: идёт по точкам, у героя останавливается и уступает дорогу. */
  _walk(prop, points) {
    if (!prop) return;
    const w = { prop, points, i: 1, wait: 1.5 + Math.random() * 2, speed: 46 };
    prop.walker = w;
    prop.dynamic = true; // гуляющий житель не в сетке: он сам уступает дорогу
    this.stage.navDirty = true;
    this.walkers.push(w);
  }

  update(dt) {
    const hero = this.stage.hero;
    for (const w of this.walkers) {
      const p = w.prop;
      if (p.removed) continue;
      if (w.wait > 0) { w.wait -= dt; continue; }
      const [tx, ty] = w.points[w.i];
      const dx = tx - p.x;
      const dy = ty - p.y;
      const d = Math.hypot(dx, dy);
      // Уступить дорогу: герой рядом — житель останавливается и делает шаг в сторону
      if (Math.hypot(hero.x - p.x, hero.y - p.y) < 70) {
        if (!w.yielded) {
          w.yielded = true;
          this._move(p, p.x + (hero.x < p.x ? 26 : -26), p.y + 10);
        }
        w.wait = 0.8;
        continue;
      }
      w.yielded = false;
      if (d < 4) {
        w.i = (w.i + 1) % w.points.length;
        w.wait = 2 + Math.random() * 3;
        continue;
      }
      const step = Math.min(d, w.speed * dt);
      this._move(p, p.x + (dx / d) * step, p.y + (dy / d) * step);
      p.sprite.setFlipX(dx < 0);
    }
  }

  _move(p, x, y) {
    const dx = x - p.x;
    const dy = y - p.y;
    for (const o of [p.sprite, p.shadow, p.badge, p.glow]) if (o) { o.x += dx; o.y += dy; }
    p.x = x;
    p.y = y;
    p.sprite.setDepth(100 + y);
    if (p.obstacle) { p.obstacle.x += dx; p.obstacle.y += dy; }
  }

  /** Житель дела 2–4: улики → виновник в Книге → зелье дела закрывает дело здесь. */
  _onCaseNpc(caseId) {
    const c = caseById(caseId);
    const who = c.closeAt === 'village_well' ? 'cat' : c.closeAt;
    if (gameState.data.casesCompleted.includes(c.id)) return this._say(who, c.closeLine);
    if (!gameState.caseVerdict(c.id)) {
      const enter = STORY.gladeLines?.[c.glade]?.enter;
      return this._say(who, enter && who !== 'cat' ? enter.text : `${c.ask} Найди улики на поляне и реши в Книге.`);
    }
    const pot = ITEM_NAMES[c.potion] || c.potion;
    if (gameState.itemQty(c.potion) < 1) return this._say('cat', `Виновник ясен. Теперь нужен ${pot}: свари в Котле.`);
    this._say('cat', `${pot} готов. Отдай — и дело закрыто.`, {
      ctaLabel: pot, ctaIcon: `icon_${c.potion}`,
      onCta: () => {
        const r = gameState.act('close_story_case', { caseId: c.id });
        if (!r?.ok) return;
        audioAnchors.playVictoryCoins?.();
        this._say(who, c.closeLine);
        this.host.time.delayedCall(1600, () => this.host.restartStay());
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
      this.host.time.delayedCall(700, () => this.host.restartStay());
    } else {
      const why = r?.reason === 'verdict' ? 'Сначала разберись в Книге, кто украл огонь.'
        : r?.reason === 'ember' ? 'Огонь у Терновницы в чаще. Без уголька печь не разжечь.' : 'Печь холодная.';
      ui?.showDialogue({ speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text: why });
    }
  }

  onSight() {
    const oven = this.oven;
    audioAnchors.playSpellCast('spell_astral');
    this.stage.triggerSightWave();
    this.ui?.setSightHighlight?.(false);
    if (Math.hypot(this.stage.hero.x - oven.x, this.stage.hero.y - oven.y) > 300) {
      this.stage.spawnFloatingText(this.stage.hero.x, this.stage.hero.y - 125, 'Подойди к печи', '#4fc3f7');
      return;
    }
    const r = gameState.act('collect_clue', { clueId: 'clue_frost_in_oven' });
    if (r?.ok) {
      audioAnchors.playClueChime();
      this.stage.spawnFloatingText(oven.x, oven.y - 120, `Улика ${r.count} из ${r.total}: иней в горячей печи!`, '#9b6bff');
      this.host._hideTapHint();
      this.host.time.delayedCall(900, () => this.host.restartStay());
    } else {
      this.stage.spawnFloatingText(this.stage.hero.x, this.stage.hero.y - 125, 'Взгляд сквозь морок', '#4fc3f7');
    }
  }
}
