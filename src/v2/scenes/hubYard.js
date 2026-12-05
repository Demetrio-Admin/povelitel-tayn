/**
 * src/v2/scenes/hubYard.js — двор Хижины (этап 5, дизайн v3.3, 8.0 и 14.1).
 *
 * Правило двора: каждый предмет скрыт под инеем, пока не нужен (без света, значков и подписей, на касание
 * не отвечает). Когда приходит его время — иней тает, предмет вспыхивает, кот говорит одну строку.
 * Пролог П7–П9: Лунный колодец (выбор одного из трёх), первая варка в 6 шагов, стук Тихона в калитку.
 * После пролога двор — главное место: Колодец, Книга, Котёл, Карта края, калитка в деревню;
 * после Поляны 1 — Башня снов в отражении Колодца, доска просьб, причал. Ночь — до пробуждения Поляны 1.
 */

import Phaser from 'phaser';
import manifest from '../../../config/assets.manifest.json';
import { gameState } from '../state/GameState.js';
import { STORY } from '../state/systems/story.js';
import { audioAnchors } from '../audio/AudioAnchors.js';
import { WorldStage, LAYER } from '../world/WorldRenderer.js';
import { travelTo } from './travel.js';
import { playDream } from './dreamPlayer.js';
import { gladeTitle } from '../state/systems/dreams.js';
import { ITEM_NAMES } from '../ui/uiKit.js';

const Y = STORY.yard.objects;

function catSay(ui, text, extra = {}) {
  ui?.showDialogue({ speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text, ...extra });
}

function say(ui, line, extra = {}) {
  ui?.showDialogue({ ...gameState.storyLine(line), ...extra });
}

/** Фон двора: ночь до пробуждения Поляны 1, потом день. */
export function yardBgKey() {
  const awake = (gameState.data.worldState.awakenedGlades || []).includes('glade_1');
  const key = awake ? STORY.yard.day : STORY.yard.night;
  return manifest.assets[key] ? key : 'bg_porch_twilight';
}

/** Иней на предмете: бледный и без отклика. */
function frostProp(stage, id, o, frostKey) {
  return stage.addProp({ id, texture: manifest.assets[frostKey] ? frostKey : o.texture, x: o.x, y: o.y, tint: 0xcfe6ff, alpha: 0.85 });
}

/** Иней тает за 1–2 секунды: вспышка, предмет проступает. */
function meltInto(scene, prop, onDone) {
  scene.stage.spawnBurst(prop.x, prop.y - 30, 0xcfe6ff, 18);
  audioAnchors.playSpellCast?.('spell_fire');
  scene.tweens.add({
    targets: prop.sprite, alpha: 0, duration: 900, ease: 'Sine.easeIn',
    onComplete: () => { scene.stage.removeProp(prop); onDone?.(); },
  });
}

export function buildYard(scene, ui) {
  audioAnchors.setMusicTheme(gameState.prologueDone ? 'city' : 'forest');
  const painted = !!manifest.assets[yardBgKey()]?.bakedScene;
  scene.stage = new WorldStage(scene, {
    bgKey: yardBgKey(),
    wildlife: true,
    fireflyCount: 14,
    walkBounds: painted ? { minX: 40, maxX: 468, minY: 410, maxY: 800 } : { minX: 48, maxX: 492, minY: 460, maxY: 790 },
    heroStart: { x: 260, y: 700 },
    heroGender: gameState.data.heroGender,
  });
  if (painted) scene.stage.obstacles.push({ x: 505, y: 690, w: 70, h: 300, offsetY: 0 });
  scene.yard = {};

  ui?.setMode('world', {
    scene,
    locationTitle: 'Двор Хижины',
    highlightSight: false,
    onSight: () => scene._onSightButton(ui),
    onTravel: (loc) => travelTo(scene, loc),
    onStartCombat: (spec) => scene.scene.start('CombatScene', spec),
  });

  // Барсук и выбранный в Колодце спутник греются у крыльца
  if (gameState.data.units.fam_badger.unlocked) scene.stage.addProp({ texture: 'fam_badger_idle', x: 168, y: 690, bob: true, collides: false });
  const pick = gameState.story.wellPick;
  if (pick && gameState.data.units[pick]?.unlocked) scene.stage.addProp({ texture: `${pick}_idle`, x: 350, y: 720, bob: true, collides: false });

  if (!gameState.prologueDone) buildPrologue(scene, ui);
  else buildHome(scene, ui);

  // Сброс тестового прогресса этапа 5: одна строка кота (решение плана 04.12)
  if (gameState.story.resetNotice) {
    gameState.story.resetNotice = false;
    gameState.save();
    catSay(ui, STORY.resetLine);
  }
}

// ---------------------------------------------------------------------------
// Пролог П7–П9
// ---------------------------------------------------------------------------

function buildPrologue(scene, ui) {
  const f = (k) => gameState.storyFlag(k);
  const restart = () => scene.scene.restart();

  // Колодец
  if (!f('well_revealed')) {
    const well = frostProp(scene.stage, 'yard_well', Y.well, Y.well.frost);
    well.onInteract = () => {
      scene._hideTapHint();
      meltInto(scene, well, () => {
        gameState.act('story_reveal_well');
        openWell(scene, ui);
      });
    };
    scene.yard.well = well;
    catSay(ui, 'Глянь: за Хижиной из-под снега что-то светится.');
    scene._showTapHint(Y.well.x, Y.well.y - 60);
  } else {
    scene.yard.well = scene.stage.addProp({
      id: 'yard_well', texture: Y.well.texture, x: Y.well.x, y: Y.well.y, glowColor: 0x9fc8ff,
      badgeText: f('well_chosen') ? null : Y.well.label, badgeColor: 0x9fc8ff,
      onInteract: f('well_chosen') ? null : () => openWell(scene, ui),
    });
    if (!f('well_chosen')) scene._showTapHint(Y.well.x, Y.well.y - 60);
  }
  if (!f('well_chosen')) {
    frostProp(scene.stage, 'yard_book', Y.book, Y.book.frost);
    frostProp(scene.stage, 'yard_cauldron', Y.cauldron, Y.cauldron.frost);
    return;
  }

  // Книга на крыльце (П8, шаг 1)
  if (!f('book_opened')) {
    frostProp(scene.stage, 'yard_cauldron', Y.cauldron, Y.cauldron.frost);
    scene.yard.book = scene.stage.addProp({
      id: 'yard_book', texture: Y.book.texture, x: Y.book.x, y: Y.book.y, glowColor: 0xffcf5a,
      badgeText: Y.book.label, badgeColor: 0xffcf5a,
      onInteract: () => {
        scene._hideTapHint();
        gameState.act('story_brew_step', { step: 'book_opened' });
        ui?.openModal('brew_recipe', { onClose: restart });
      },
    });
    if (gameState.takeStoryLine('p8_book')) say(ui, STORY.steps.find((s) => s.id === 'p8_book').lines[0]);
    scene._showTapHint(Y.book.x, Y.book.y - 60);
    return;
  }
  scene.yard.book = scene.stage.addProp({ id: 'yard_book', texture: Y.book.texture, x: Y.book.x, y: Y.book.y, glowColor: 0xffcf5a });

  // Две лунные травы в инее у забора (шаг 2)
  if (!f('brew_herb_2')) {
    frostProp(scene.stage, 'yard_cauldron', Y.cauldron, Y.cauldron.frost);
    const herbs = ['herb_1', 'herb_2'];
    const left = herbs.filter((h, i) => !f(`brew_herb_${i + 1}`));
    for (const key of left) {
      const o = Y[key];
      const herb = scene.stage.addProp({
        id: `yard_${key}`, texture: manifest.assets.node_lunar_herb_frost ? 'node_lunar_herb_frost' : 'node_lunar_herb', x: o.x, y: o.y,
        glowColor: 0xbfe6ff, collides: false,
        onInteract: (p) => {
          const step = f('brew_herb_1') ? 'brew_herb_2' : 'brew_herb_1';
          const r = gameState.act('story_brew_step', { step });
          if (!r?.ok) return;
          scene.stage.spawnBurst(p.x, p.y - 20, 0xbfe6ff, 12);
          scene.stage.spawnFloatingText(p.x, p.y - 50, step === 'brew_herb_1' ? '1 из 2' : '2 из 2', '#bfe6ff');
          scene.stage.removeProp(p);
          scene._hideTapHint();
          if (step === 'brew_herb_2') scene.time.delayedCall(700, restart);
          else {
            const next = scene.stage.props.find((x) => x.id?.startsWith('yard_herb_') && !x.removed);
            if (next) scene._showTapHint(next.x, next.y - 30);
          }
        },
      });
      herb.sprite.setTint(0xdff0ff);
    }
    const first = Y[left[0]];
    scene._showTapHint(first.x, first.y - 30);
    return;
  }

  // Сугроб тает, под ним котёл и огонь (шаг 3)
  if (!f('brew_cauldron')) {
    const drift = frostProp(scene.stage, 'yard_cauldron', Y.cauldron, Y.cauldron.frost);
    scene.stage.inputLocked = true;
    scene.time.delayedCall(500, () => meltInto(scene, drift, () => {
      gameState.act('story_brew_step', { step: 'brew_cauldron' });
      scene.stage.inputLocked = false;
      restart();
    }));
    return;
  }
  const cauldron = scene.stage.addProp({
    id: 'yard_cauldron', texture: Y.cauldron.texture, x: Y.cauldron.x, y: Y.cauldron.y, steam: f('brew_herbs_in'),
    glowColor: f('brew_stirred') ? 0xffb347 : 0xff8a3d, glowAlpha: 0.26,
  });
  scene.yard.cauldron = cauldron;

  // Травы светятся над котлом — перетащить (шаг 4)
  if (!f('brew_herbs_in')) {
    if (gameState.takeStoryLine('p8_brew')) say(ui, STORY.steps.find((s) => s.id === 'p8_brew').lines[0]);
    dragHerbsIntoCauldron(scene, cauldron, () => {
      gameState.act('story_brew_step', { step: 'brew_herbs_in' });
      restart();
    });
    return;
  }

  // Помешай: круговая стрелка (шаг 5)
  if (!f('brew_stirred')) {
    stirCauldron(scene, cauldron, () => {
      gameState.act('story_brew_step', { step: 'brew_stirred' });
      restart();
    });
    return;
  }

  // Склянка из пара (шаг 6)
  if (!f('brew_done')) {
    const vial = scene.stage.addProp({
      id: 'yard_vial', texture: `icon_${STORY.brew.potion}`, x: cauldron.x + 4, y: cauldron.y - 80, displayW: 54, displayH: 54,
      bob: true, collides: false, glowColor: 0xffcf5a, badgeText: STORY.brew.card, badgeColor: 0xffbe55, instantInteract: true,
      onInteract: (p) => {
        if (!gameState.act('story_brew_step', { step: 'brew_done' })?.ok) return;
        scene._hideTapHint();
        scene.stage.spawnBurst(p.x, p.y - 20, 0xffcf5a, 18);
        scene.stage.removeProp(p);
        ui?.showToast?.('Отвар тепла в сумке');
        scene.time.delayedCall(600, restart);
      },
    });
    scene.tweens.add({ targets: vial.sprite, y: vial.y - 30, duration: 900, ease: 'Sine.easeOut' });
    scene._showTapHint(vial.x, vial.y - 50);
    return;
  }

  // П9: стук в калитку
  const knock = () => {
    scene.cameras.main.shake(160, 0.004);
    scene.stage.spawnFloatingText(Y.gate.x, Y.gate.y - 120, 'Тук-тук!', '#ffbe55');
  };
  knock();
  scene.time.addEvent({ delay: 2600, loop: true, callback: knock });
  const tikhon = scene.stage.addProp({
    id: 'yard_tikhon', texture: 'npc_tikhon', x: Y.gate.x, y: Y.gate.y - 10, glowColor: 0xffbe55, badgeText: 'Пекарь Тихон', badgeColor: 0xffbe55,
    onInteract: () => {
      scene._hideTapHint();
      say(ui, STORY.steps.find((s) => s.id === 'p9_tikhon').lines[0], {
        ctaLabel: 'Помочь',
        onCta: () => {
          gameState.act('story_answer_gate');
          ui?.hideDialogue?.();
          restart();
        },
      });
    },
  });
  scene._showTapHint(tikhon.x, tikhon.y - 80);
}

function openWell(scene, ui) {
  ui?.openModal('well_choice', {
    onClose: () => {
      if (gameState.takeStoryLine('p7_well')) say(ui, STORY.steps.find((s) => s.id === 'p7_well').lines[0]);
      scene.scene.restart();
    },
  });
}

/** Шаг 4: две травы над котлом, перетащить пальцем (касание тоже отправляет траву в котёл). */
function dragHerbsIntoCauldron(scene, cauldron, onDone) {
  scene.stage.inputLocked = true; // шаг варки: тап по двору не уводит героя
  let left = 2;
  const target = { x: cauldron.x, y: cauldron.y - cauldron.dh * 0.6 };
  const drop = (img) => {
    if (img.done) return;
    img.done = true;
    img.disableInteractive();
    scene.tweens.add({
      targets: img, x: target.x, y: target.y, scale: 0.3, alpha: 0, duration: 380, ease: 'Cubic.easeIn',
      onComplete: () => {
        img.destroy();
        scene.stage.spawnBurst(target.x, target.y, 0xc8d8ff, 10);
        left -= 1;
        if (left === 0) onDone();
      },
    });
  };
  [0, 1].forEach((i) => {
    const hx = cauldron.x + 90 + i * 70;
    const hy = cauldron.y - 70 + i * 20;
    const img = scene.add.image(hx, hy, 'node_lunar_herb')
      .setDisplaySize(52, 52).setDepth(LAYER.FX + 1).setInteractive({ draggable: true, useHandCursor: true });
    img.setData('yardHerb', true);
    const bob = scene.tweens.add({ targets: img, y: hy - 6, duration: 800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    let start = null;
    let moved = false;
    img.on('pointerdown', (p) => { start = { x: p.worldX, y: p.worldY }; moved = false; });
    img.on('drag', (p, x, y) => {
      if (!moved && start && Math.hypot(p.worldX - start.x, p.worldY - start.y) > 10) { moved = true; bob.stop(); }
      if (moved) { img.x = x; img.y = y; }
    });
    img.on('dragend', () => {
      if (moved && Math.hypot(img.x - target.x, img.y - target.y) < 90) drop(img);
    });
    // Касание без перетаскивания тоже бросает траву в котёл (доступность)
    img.on('pointerup', () => { if (!moved) drop(img); });
  });
  scene._showTapHint(cauldron.x + 90, cauldron.y - 70);
}

/** Шаг 5: водить пальцем по кругу 2–3 секунды — варево из серебряного становится янтарным. */
function stirCauldron(scene, cauldron, onDone) {
  scene.stage.inputLocked = true;
  const c = { x: cauldron.x, y: cauldron.y - cauldron.dh * 0.55 };
  const arrow = scene.add.circle(c.x, c.y, 46).setStrokeStyle(5, 0xffbe55, 0.9).setDepth(LAYER.FX + 1);
  const head = scene.add.triangle(c.x + 46, c.y, 0, 0, 14, 8, 0, 16, 0xffbe55).setDepth(LAYER.FX + 1);
  scene.tweens.add({ targets: [arrow], angle: 360, duration: 1600, repeat: -1 });
  const brew = scene.add.circle(c.x, c.y + 8, 30, 0xc8d8ff, 0.55).setDepth(LAYER.FX);
  const need = (STORY.brew.stirSeconds || 2.2) * 1000;
  let stirMs = 0;
  let last = null;
  let lastT = 0;
  let done = false;
  const zone = scene.add.zone(c.x, c.y, 220, 220).setInteractive().setDepth(LAYER.FX + 2);
  const move = (p) => {
    if (done || !p.isDown) return;
    const a = Math.atan2(p.worldY - c.y, p.worldX - c.x);
    const now = scene.time.now;
    if (last != null) {
      let d = Math.abs(a - last);
      if (d > Math.PI) d = 2 * Math.PI - d;
      if (d > 0.02) stirMs += Math.min(120, now - lastT);
    }
    last = a;
    lastT = now;
    const t = Math.min(1, stirMs / need);
    const col = Phaser.Display.Color.Interpolate.ColorWithColor(
      Phaser.Display.Color.ValueToColor(0xc8d8ff), Phaser.Display.Color.ValueToColor(0xffb347), 100, Math.round(t * 100));
    brew.setFillStyle(Phaser.Display.Color.GetColor(col.r, col.g, col.b), 0.6);
    if (t >= 1) {
      done = true;
      scene.input.off('pointermove', move);
      arrow.destroy(); head.destroy(); zone.destroy();
      scene.stage.spawnBurst(c.x, c.y, 0xffb347, 20);
      scene.time.delayedCall(500, onDone);
    }
  };
  zone.on('pointerdown', (p) => { last = Math.atan2(p.worldY - c.y, p.worldX - c.x); lastT = scene.time.now; });
  scene.input.on('pointermove', move);
  scene.stage.spawnFloatingText(c.x, c.y - 70, 'Помешай по кругу', '#ffbe55');
}

// ---------------------------------------------------------------------------
// Двор после пролога
// ---------------------------------------------------------------------------

function buildHome(scene, ui) {
  const ws = gameState.data.worldState;
  const g1 = ws.masteredGlades.includes('glade_1');
  const step = gameState.storyStep;
  const st = {};

  st.well = scene.stage.addProp({
    id: 'station_altar', texture: Y.well.texture, x: Y.well.x, y: Y.well.y, glowColor: 0x9fc8ff,
    badgeText: Y.well.label, badgeColor: 0x9fc8ff, onInteract: () => ui?.openModal('altar', { tab: 'lunar' }),
  });
  st.book = scene.stage.addProp({
    id: 'station_wall', texture: Y.book.texture, x: Y.book.x, y: Y.book.y, glowColor: 0xffcf5a,
    badgeText: Y.book.label, badgeColor: 0xffcf5a, onInteract: () => ui?.openBook('story'),
  });
  st.cauldron = scene.stage.addProp({
    id: 'station_cauldron', texture: Y.cauldron.texture, x: Y.cauldron.x, y: Y.cauldron.y, steam: true,
    glowColor: 0xffbe55, badgeText: Y.cauldron.label, badgeColor: 0xd4a44c, onInteract: () => ui?.openModal('cauldron'),
  });
  st.map = scene.stage.addProp({
    id: 'station_map', texture: manifest.assets[Y.map.texture] ? Y.map.texture : 'prop_notice_board', x: Y.map.x, y: Y.map.y,
    collides: false, badgeText: Y.map.label, badgeColor: 0xd4a44c, onInteract: () => ui?.openModal('map_tower', { tab: 'map' }),
  });
  st.gate = scene.stage.addProp({
    id: 'exit_village', texture: 'decor_signpost', x: Y.gate.x, y: Y.gate.y, displayW: 48, displayH: 76, collides: false,
    glowColor: 0x5ec46a, badgeText: 'В деревню ↓', badgeColor: 0x5ec46a, onInteract: () => travelTo(scene, 'village'),
  });
  st.glade = scene.stage.addProp({
    id: 'exit_glade_1', texture: 'decor_signpost', x: 70, y: 790, displayW: 44, displayH: 70, collides: false, flipX: true,
    badgeText: '← Опушка', badgeColor: 0x5ec46a, onInteract: () => travelTo(scene, 'glade_1'),
  });
  if (g1) {
    st.tower = scene.stage.addProp({
      id: 'station_tower', texture: Y.tower.texture, x: Y.tower.x, y: Y.tower.y, displayW: 70, displayH: 90, alpha: 0.75, collides: false,
      glowColor: 0x9b6bff, badgeText: Y.tower.label, badgeColor: 0x9b6bff, onInteract: () => ui?.openModal('map_tower', { tab: 'tower' }),
    });
    st.board = scene.stage.addProp({
      id: 'station_board', texture: Y.board.texture, x: Y.board.x, y: Y.board.y, badgeText: Y.board.label, badgeColor: 0xd4a44c,
      onInteract: () => ui?.openBook(gameState.dailyOpen ? 'tasks' : 'cases'),
    });
    st.pier = scene.stage.addProp({
      id: 'station_trader', texture: Y.pier.texture, x: Y.pier.x, y: Y.pier.y, bob: true, badgeText: Y.pier.label, badgeColor: 0xc87a42,
      onInteract: () => ui?.openModal(gameState.dailyOpen ? 'frol' : 'shop', { tab: 'trader' }),
    });
  }
  // Этап 6 «Каждый день»: огород, тропа Охоты; Доска просьб ведёт в «Задания»
  if (gameState.dailyOpen) {
    const ripe = gameState.gardenBeds().some((b) => b.ripe);
    st.garden = scene.stage.addProp({
      id: 'station_garden', texture: Y.garden.texture, x: Y.garden.x, y: Y.garden.y, displayW: 96, displayH: 60, flatGround: true, collides: false,
      glowColor: ripe ? 0x5ec46a : undefined, badgeText: ripe ? 'Огород: созрело!' : Y.garden.label, badgeColor: 0x5ec46a,
      onInteract: () => ui?.openModal('garden'),
    });
    st.hunt = scene.stage.addProp({
      id: 'station_hunt', texture: Y.hunt.texture, x: Y.hunt.x, y: Y.hunt.y, displayW: 52, displayH: 74, collides: false,
      badgeText: Y.hunt.label, badgeColor: 0xff8a5c, onInteract: () => ui?.openModal('hunt'),
    });
  }
  if (gameState.features.arena) {
    st.coven = scene.stage.addProp({
      id: 'station_arena', texture: Y.coven.texture, x: Y.coven.x, y: Y.coven.y, displayW: 80, displayH: 52, flatGround: true,
      glowColor: 0xd4a44c, badgeText: Y.coven.label, badgeColor: 0xd4a44c, onInteract: () => ui?.openModal('arena'),
    });
  }
  scene.stations = st;

  scene.stage.addProp({
    id: 'hub_cat', texture: 'npc_cat_keeper', x: 196, y: 600, bob: true, collides: false,
    onInteract: () => catSay(ui, step ? `${step.goal}. Я бы на твоём месте поторопился. Но я кот.` : 'Край ждёт. А я жду сметану.'),
  });

  // Кольцо на цели сюжета, если она на дворе (обучение: одно действие за раз)
  if (step?.scene === 'yard') {
    const p = st[step.focus];
    if (p) scene._showTapHint(p.x, p.y - p.dh * 0.5);
  } else if (step?.scene === 'village') {
    scene._showTapHint(st.gate.x, st.gate.y - 60);
  } else if (step?.scene?.startsWith('glade_')) {
    scene._showTapHint(st.glade.x, st.glade.y - 60);
  }

  // Тихий финал первой сессии (17.2): Спорик найден, печать на камне — кот обещает сон
  let talked = false;
  if (gameState.data.units.fam_hedgehog?.unlocked && gameState.story.clues.includes('clue_seal_stone') && !gameState.storyFlag('session_end_line')) {
    gameState.act('story_flag', { flag: 'session_end_line' });
    catSay(ui, STORY.sessionEndLine);
    talked = true;
  }

  // Этап 9: утренний сон — один в МСК-сутки, затем строка кота о подарке и тайнике дня
  const dreamRes = scene.registry.get('dreamResult');
  if (dreamRes) {
    scene.registry.set('dreamResult', null);
    if (dreamRes.ok) catSay(ui, dreamResultLine(dreamRes), {
      ctaLabel: 'К тайнику', ctaIcon: 'prop_dream_cache',
      onCta: () => travelTo(scene, `zone:${dreamRes.cache.zoneId}`),
    });
  } else if (!talked && gameState.dreamDue && !gameState.story.resetNotice) {
    scene.time.delayedCall(450, () => playDreamInScene(scene, ui, gameState.nextDream, true));
  }
}

/** Строка кота после сна: лунная капля (и большой подарок) и где стоит тайник дня. */
export function dreamResultLine(r) {
  const gift = Object.entries(r.gift || {}).map(([k, v]) => `${ITEM_NAMES[k] || (k === 'moonEnergy' ? 'энергия' : k.endsWith('_shards') ? 'осколки' : k)} +${v}`).join(', ');
  const big = r.dream?.big ? 'Большой подарок сна! ' : '';
  return `${big}Лунная капля: ${gift}. Сонный тайник ждёт на поляне «${gladeTitle(r.cache.glade)}» до полуночи.`;
}

/**
 * Сон в сцене мира. fresh — сегодняшний сон (выдаёт подарок и тайник); иначе — пересмотр из Книги.
 * После сна сцена перезапускается, чтобы вернуть мир и HUD.
 */
export function playDreamInScene(scene, ui, dream, fresh = false) {
  if (!dream || !scene?.scene?.isActive()) return;
  playDream(scene, dream, ui, () => {
    if (fresh) scene.registry.set('dreamResult', gameState.act('watch_dream'));
    scene.scene.restart(scene.sys.settings.data);
  });
}

