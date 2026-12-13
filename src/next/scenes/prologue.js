/**
 * src/next/scenes/prologue.js — режиссёр пролога и Поляны 1 в мире (новая версия, этап 8; дизайн, разделы 10.1–10.2).
 *
 * Шаги и флаги хранит отряд (движок сцен прототипа, game/systems/story.js): каждый шаг закрывает действие
 * gameState.act. Режиссёр только ставит сцены: ночь и голос Ясны, кот будит героя, засада Куста-воришки и учебный бой,
 * рецепт в Книге, первая варка по шагам, Тихон у калитки, деревня, конец первой сессии,
 * сон Ясны в кровати и утро, уголёк в печи и строка Тени Ткача. На каждый новый шаг — кольцо у нужного предмета и
 * одна строка кота (раздел 10: «обучение — кольцо на нужном предмете и одна строка кота, без окон с текстом»).
 */
import Phaser from 'phaser';
import { afterFrameMs, fadeThen } from './sceneDeadline.js';
import { buildHut, flyMoth, sealPoint } from './yasnaHut.js';
import { COLORS } from '../config/game.config.js';
import { UI } from '../config/ui.config.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';
import { PROLOGUE_LINES, WAKE_POINT, STORY_TARGETS, lineOf, brewNext, BREW_LABEL, sessionEndDue, prologueDone } from '../config/prologue.js';
import { playColdOpen, coldOpenActive } from '../dom/story/coldOpen.js';
import storyConfig from '../../../config/chapter1/story.json' with { type: 'json' };

/** События хранилища, после которых меняется сюжет (шаг, предметы пролога, журнал). */
const STORY_EVENTS = new Set(['story_flag', 'onboarding', 'story_clue', 'cocoon', 'glade_awakened', 'familiar_freed', 'case_completed', 'hero_gender', 'power_up', 'change', 'bag_discard', 'world_items']);
const HOME_ZONES = new Set(['A', 'B', 'village']);
export function createPrologue(scene) {
  const g = () => services.game;
  const gender = () => g()?.data?.heroGender || 'witch';
  const say = (text, mood = 'proud') => { if (text) services.bus.emit(MSG.CAT_SAY, lineOf(text, gender()), mood); };
  const canShow = () => services.mode === 'exploration' && !services.modalOpen && !services.dialogue?.active && !scene.inTransition && !coldOpenActive();
  /** Строка, когда игрок свободен (окно закрыто, бой кончился): ждём до 20 с. */
  const sayWhenFree = (text, mood, delay = 0) => {
    let tries = 0;
    const step = g()?.storyStep?.id;
    const tick = () => { if (!scene.sys?.isActive() || g()?.storyStep?.id !== step) return; if (canShow()) say(text, mood); else if (++tries < 40) scene.time.delayedCall(500, tick); };
    scene.time.delayedCall(delay, tick);
  };
  const obj = (id) => scene.objects?.find((o) => o.id === id && !o.removed) || null;
  const pulse = (id) => scene.pulseTarget?.(id);

  let lastStep = g()?.storyStep?.id || null;
  let pending = false;

  const dir = {
    /** Новая игра: ночь и голос Ясны, затем кот будит героя. Иначе — продолжаем с текущего шага. */
    start() {
      const game = g();
      if (!game || services.edit) return;
      buildHut(scene, game);
      const heroGender = services.state?.data?.heroId === 'warlock' ? 'warlock' : 'witch';
      if (!game.storyFlag('hero_picked')) game.act('story_begin', { gender: heroGender });
      else if (game.data.heroGender !== heroGender) game.setHeroGender(heroGender);
      const off = game.subscribe((_, ev) => { if (STORY_EVENTS.has(ev)) dir.queueSync(); });
      scene.events.once('shutdown', off);
      scene.bus.on(MSG.ZONE_CHANGED, (z) => dir.onZone(z), scene);
      if (!game.data.story.seenLines?.night_intro && (game.data.onboardingStep || 0) === 0) {
        dir.night();   // сразу: мир не мелькает до ночи
        return;
      }
      scene.time.delayedCall(900, () => { dir.stepLine(true); dir.showYasnaNote(); });
    },

    queueSync() {
      if (pending) return;
      pending = true;
      scene.time.delayedCall(0, () => { pending = false; dir.sync(); });
    },

    /** Хранилище изменилось: предметы мира и журнал пересчитываются, новый шаг получает кольцо и строку. */
    sync() {
      if (!scene.sys?.isActive()) return;
      scene.refreshAll();
      services.bus.emit(MSG.QUEST_CHANGED);
      services.bus.emit(MSG.HUD_REFRESH);
      const id = g()?.storyStep?.id || null;
      if (id !== lastStep) { lastStep = id; dir.stepLine(false); }
    },

    /** Один ориентир вместо второго пересказа задачи котом. */
    stepLine(onLoad) {
      const st = g()?.storyStep;
      if (!st || g().prologueDone) return;   // за калиткой стрелки только по просьбе из Книги
      scene.time.delayedCall(onLoad ? 600 : 1050, () => {
        if (g()?.storyStep?.id !== st.id || services.settings?.get('hints') === false) return;
        const id = (STORY_TARGETS[st.id] || []).find(id => !scene.targetDone(id));
        if (id) pulse(id);
      });
    },

    // ------------------------------------------------------------------ ночь пролога
    night() {
      const game = g();
      const p = scene.player;
      p.setPosition(WAKE_POINT.x, WAKE_POINT.y);
      services.state.data.player = { ...WAKE_POINT };
      scene.cameras.main.centerOn(WAKE_POINT.x, WAKE_POINT.y - (scene.followOffsetY || 0));
      services.mode = 'cutscene';
      services.audio.play('night');
      game.takeStoryLine('night_intro');
      // Ночь закрывает весь мир. Не тратим первые кадры на его WebGL-отрисовку,
      // но оставляем обновления и вернём видимость до затухания или при отмене.
      scene.scene.setVisible(false);
      dir.open = playColdOpen({
        onExit: () => scene.scene.setVisible(true),
        kind: 'night', art: 'bg_hut_yard_night', voice: lineOf(PROLOGUE_LINES.yasna, gender()), title: 'Колдовство', chapter: PROLOGUE_LINES.title,
        fx: ['snow', 'fog', 'candle', 'moths'], durationMs: 7600, tint: '0x9fc8ff', focus: [0.5, 0.55],
        onDone: () => {
          if (services.mode === 'cutscene') services.mode = 'exploration';
          dir.wake();
        },
      });
    },

    /** Кот будит героя: дом в инее, у крыльца кто-то скулит. */
    wake() {
      const stove = obj('hub_stove');
      if (stove?.cat?.active) {
        scene.tweens.add({ targets: stove.cat, y: stove.cat.y - 14, duration: 160, yoyo: true, repeat: 1, ease: 'Quad.easeOut' });
        scene.floatText?.(stove.cat.x, stove.cat.y - stove.cat.displayHeight - 8, '!', 0xffe08a, 34, 1200);
      }
      // иней в доме: мерцание по углам Хижины
      for (let i = 0; i < 14; i++) scene.time.delayedCall(i * 90, () => scene.twinkle?.(660 + Math.random() * 480, 4900 + Math.random() * 380, 0xcfe6ff));
      sayWhenFree(PROLOGUE_LINES.wake, 'alarm', 500);
      scene.time.delayedCall(700, () => {
        if (g().storyStep?.id === 'p3_badger' && services.settings?.get('hints') !== false && !scene.path) {
          scene.showPath('main:p3_badger');
        }
      });
    },

    // ------------------------------------------------------------------ крыльцо
    onBadgerFreed() {
      afterFrameMs(scene, 1100, () => {
        if (g()?.data.onboardingStep !== 1) return;
        const briar = obj('porch_briar');
        if (!briar) return;
        briar.refresh();
        briar.ambush();
        afterFrameMs(scene, 1300, () => dir.startPorchFight());
      });
    },

    /**
     * Первый бой — учебный бой отряда прототипа (Барсук сбивает, героиня бьёт Огнём по метке).
     * Начинается, как только мир свободен (окно, разговор или другой переход — ждём до 20 с); бой запускается по концу
     * затемнения, а если затемнение не началось или не закончилось (камера занята) — всё равно через 0,7 с.
     */
    startPorchFight(tries = 0) {
      if ((g().data.onboardingStep || 0) !== 1 || scene.scene.isActive('CombatScene')) return;
      const busy = scene.inTransition || services.mode !== 'exploration' || services.modalOpen || services.dialogue?.active || coldOpenActive();
      if (busy) { if (tries < 40) afterFrameMs(scene, 500, () => dir.startPorchFight(tries + 1)); return; }
      scene.inTransition = true;
      services.mode = 'transition';
      scene.player.stop();
      scene.interaction.clearFocus();
      scene.savePosition();
      const cam = scene.cameras.main;
      services.audio.play('combat_start');
      cam.shake(250, 0.006);
      fadeThen(scene, 450, () => {
        scene.scene.sleep();
        scene.scene.run('CombatScene', { mode: 'tutorial', gladeId: 'glade_1', title: 'Нападение у крыльца', returnScene: 'ExplorationScene', spawnId: 'porch_briar' });
      });
    },

    /** Бой кончился: победа — куст рассыпается, кот ведёт к печати; иначе — ещё раз. */
    onFightEnd(data) {
      const briar = obj('porch_briar');
      if (data.result === 'victory' && (g().data.onboardingStep || 0) >= 2) {
        briar?.vanish();
        if (briar) flyMoth(scene, { x: briar.x, y: briar.baseY - 55 }, sealPoint);
        sayWhenFree(PROLOGUE_LINES.afterFight, 'proud', 1780);   // кнопка Взгляда сама зовёт (UIScene.updateSight)
      } else sayWhenFree(PROLOGUE_LINES.fightAgain, 'grumpy', 700);
    },

    // ------------------------------------------------------------------ Лунный колодец
    /** Позднее знакомство с Селеной: один зверь из трёх, вне главного пути. */
    wellChoicePending: () => g().hubRevealed('well') && !g().storyFlag('well_chosen') && g().storyFlag('hero_picked'),

    openWellChoice() {
      const game = g(), ui = scene.registry.get('ui');
      if (!ui) return false;
      if (!game.storyFlag('well_revealed') && !game.act('story_reveal_well').ok) return false;
      ui.openModal('well_choice', {
        onPick: () => { services.audio.play('unlock_magic'); scene.registry.get('ui') && scene.objects.find((o) => o.role === 'well')?.summonFlash(true); },
        onClose: () => {
          if (!game.storyFlag('well_chosen')) return;
          sayWhenFree(PROLOGUE_LINES.wellPick, 'grumpy', 600);
          if (!services.state.hasEvent('fire_gate_open')) pulse('corrupted_roots');
        },
      });
      return true;
    },

    // ------------------------------------------------------------------ Книга и первая варка
    /** Книга ожила: рецепт картинками (две лунные травы + котёл = склянка). */
    openRecipe(book) {
      const game = g(), ui = scene.registry.get('ui');
      const r = game.act('story_brew_step', { step: 'book_opened' });
      if (!r?.ok && r?.reason !== 'already') return false;
      book?.persist?.({ state: 'read' });
      services.audio.play('journal');
      ui?.openModal('brew_recipe', {
        onClose: () => {
          if (brewNext(game) !== 'need_herbs') pulse('house_cauldron');
        },
      });
      return true;
    },

    /** Игрок разжигает огонь, кладёт травы и сам помешивает отвар. После перезагрузки продолжаем с сохранённого шага. */
    brewLabel: () => {
      const next = brewNext(g());
      if (next === 'need_herbs') return 'Проверить';
      return BREW_LABEL[next] || null;
    },

    brewTouch(cauldron) {
      const game = g();
      const next = brewNext(game);
      if (!next) return false;
      const cx = cauldron.x, cy = cauldron.baseY;
      if (next === 'need_herbs') { say(PROLOGUE_LINES.herbs, 'grumpy'); cauldron.react?.(0x9fe8a0, 1.04); return true; }
      if (cauldron.busy) return true;
      const animate = (ms) => {
        cauldron.busy = true;
        scene.time.delayedCall(ms, () => {
          cauldron.busy = false;
          cauldron.refreshFocus?.();
        });
      };
      if (next === 'brew_stirred') {
        // помешать: ложка ходит по кругу, пар закручивается — 2 секунды, потом шаг
        cauldron.busy = true;
        services.audio.play('brew');
        const ring = scene.add.image(cx, cy - 46, 'fx_ring').setTint(0x9fe8a0).setBlendMode('ADD').setDepth(cauldron.sprite.depth + 1).setDisplaySize(60, 22);
        scene.tweens.add({ targets: ring, angle: 720, displayWidth: 90, duration: (storyConfig.brew.stirSeconds || 2.2) * 1000, ease: 'Sine.easeInOut' });
        const steam = scene.time.addEvent({ delay: 140, repeat: 14, callback: () => scene.twinkle?.(cx + (Math.random() - 0.5) * 40, cy - 60 - Math.random() * 30, 0x9fe8a0) });
        scene.time.delayedCall((storyConfig.brew.stirSeconds || 2.2) * 1000, () => {
          ring.destroy(); steam.remove(false);
          cauldron.busy = false;
          game.act('story_brew_step', { step: 'brew_stirred' });
          // Разливаем готовый отвар без четвёртого холостого нажатия.
          if (!cauldron.removed && brewNext(game) === 'brew_done') dir.brewTouch(cauldron);
          cauldron.refreshFocus?.();
        });
        return true;
      }
      const r = game.act('story_brew_step', { step: next });
      if (!r?.ok) return true;
      if (next === 'brew_cauldron') {
        services.audio.play('fire_cast');
        scene.burst(cx, cy - 8, COLORS.fire, 18);
        cauldron.lightFire?.();
        animate(590);
      } else if (next === 'brew_herbs_in') {
        services.audio.play('gather');
        const p = scene.player;
        for (let i = 0; i < 2; i++) {
          const leaf = scene.add.image(p.x, p.y - 60, scene.textures.exists('icon_res_lunar_herb') ? 'icon_res_lunar_herb' : 'fx_dot').setDisplaySize(34, 34).setDepth(cauldron.sprite.depth + 2);
          scene.tweens.add({ targets: leaf, x: cx, y: cy - 60, duration: 520, delay: i * 180, ease: 'Sine.easeIn', onComplete: () => { leaf.destroy(); scene.burst(cx, cy - 50, 0x9fe8a0, 10); } });
        }
        scene.floatText(cx, cy - 110, 'Лунная трава −2', 0x9fe8a0, UI.type.small, 1200);
        animate(750);
      } else if (next === 'brew_done') {
        services.audio.play('potion');
        const icon = scene.textures.exists('icon_det_warmth') ? 'icon_det_warmth' : 'fx_dot';
        scene.floatIcon?.(cx, cy - 80, icon, '+1 Отвар тепла', 0xffd38a);
        scene.addFlash?.(cx, cy - 50, 0xffd38a);
        scene.burst(cx, cy - 50, 0xffd38a, 24);
        scene.time.delayedCall(850, () => dir.showYasnaNote());
      }
      cauldron.react?.(0x9fe8a0, 1.06);
      cauldron.refreshFocus?.();
      return true;
    },

    // На стекле при нагревании проступает короткая записка. Не заменяет
    // письмо у мельницы и ни на одном из шагов не расходует Отвар тепла.
    showYasnaNote() {
      const game = g();
      if (!game.storyFlag('brew_done') || game.prologueDone || game.story.seenLines.yasna_glass) return;
      if (!canShow()) { scene.time.delayedCall(400, () => dir.showYasnaNote()); return; }
      game.takeStoryLine('yasna_glass');
      const needsFire = game.powerLevel('fire') < 2;
      services.audio.play('knock');
      scene.dialog({
        title: 'Почерк Ясны на стекле', color: 0xffd38a,
        text: '«' + PROLOGUE_LINES.yasnaNote + '»\n\nЗа калиткой стучит пекарь. Засов сковало льдом.'
          + (needsFire ? ' Огонь II растопит его.' : ''),
        buttons: needsFire ? [
          { label: 'К Силам', primary: true, onClick: () => scene.registry.get('ui')?.openBook('powers') },
          { label: 'Позже', cancel: true },
        ] : [{ label: 'К калитке', primary: true, onClick: () => pulse('yard_tikhon') }],
      });
    },

    // ------------------------------------------------------------------ калитка и деревня
    onGateAnswered() {
      scene.toast('Открыто: деревня Светлый Брод и карта края', COLORS.gold);
      sayWhenFree(PROLOGUE_LINES.gateAnswered, 'proud', 1700);
      scene.time.delayedCall(2600, () => pulse('village_oven'));
    },

    onOvenClue() {
      if (services.settings?.get('hints') !== false && !services.state.hasEvent('fire_gate_open')) {
        scene.showPath('main:roots', 'corrupted_roots');
      }
    },

    /** Уголёк вернулся в печь: Тихон счастлив, дело закрыто; Тень Ткача говорит одну строку. */
    onOvenLit() {
      const tikhon = storyConfig.speakers.tikhon?.name || 'Пекарь Тихон';
      const share = g().data.squadSlots.includes('fam_hedgehog')
        ? 'Тихон отламывает две горячие горбушки. Спорик уносит свою на иголках, а Барсук уже просит добавки.'
        : 'Тихон протягивает тебе первую горбушку. Барсук встаёт на задние лапы. Кажется, придётся делиться.';
      scene.time.delayedCall(900, () => scene.dialog({ title: tikhon, portrait: 'portrait_tikhon', color: 0xe8c56a, text: `«${PROLOGUE_LINES.ovenLit}»\n\n${share}\n\nДело №1 закрыто. Огонь вернулся в пекарню.`,
        buttons: [{ label: 'Дальше', primary: true, onClick: () => scene.time.delayedCall(500, () => dir.weaverLine()) }] }));
    },

    weaverLine() {
      services.audio.play('night');
      // Силы уже открывались в прологе. На выходе из дела ведём за мотыльком,
      // не перекрываем развязку новой инструкцией о ценах улучшений.
      if (g().ladderFresh?.id === 'powers') g().act('ladder_seen', { id: 'powers' });
      scene.cameras.main.flash(500, 120, 80, 200);
      scene.dialog({ title: storyConfig.speakers.weaver?.name || 'Тень Ткача', color: 0xc9a2ff,
        text: `«${PROLOGUE_LINES.weaver}»\n\nИз печной трубы вылетел белый мотылёк с пятнышком сажи на крыле. Он сел на край пустой корзины Агафьи.`,
        buttons: [{ label: 'Дальше', primary: true, cancel: true }, { label: 'К Силам', onClick: () => scene.registry.get('ui')?.openBook('powers') }] });
    },

    // ------------------------------------------------------------------ зоны
    onZone(z) {
      const game = g();
      if (!game || !z) return;
      if (z.id === 'village' && prologueDone(game) && !game.storyFlag('village_visited')) {
        game.act('story_flag', { flag: 'village_visited' });
      }
      if (z.id === 'glade_1_a' && !game.storyFlag('glade_entered')) game.act('story_flag', { flag: 'glade_entered' });
      if (z.id === 'glade_1_b' && !game.data.story.seenLines?.g1b_visit) game.takeStoryLine('g1b_visit');
    },

    /** Конец первой сессии: опушка исследована — кот зовёт спать (кровать оттаивает, ночью придёт сон Ясны). */
    update() {
      const game = g();
      if (!game || game.storyFlag('session_end_line')) return;
      // Предложение переночевать — только если игрок сам вернулся домой.
      if (!HOME_ZONES.has(scene.zone?.id)) return;
      if (scene.zone.id === 'village' && game.data.casesCompleted.includes('case_hearth_ember')) return;
      const visitedB = !!game.data.story.seenLines?.g1b_visit;
      if (!sessionEndDue(game, visitedB) || !canShow()) return;
      game.act('story_flag', { flag: 'session_end_line' });
      say(PROLOGUE_LINES.sessionEnd, 'sleepy');
    },

    // ------------------------------------------------------------------ сон
    /** Кровать: сон Ясны (лента снов), утром — подарок колодца сна и строка кота. */
    sleep(bed) {
      const game = g();
      if (!game.dreamDue || coldOpenActive()) return false;
      const dream = game.nextDream;
      const cam = scene.cameras.main;
      services.mode = 'cutscene';
      scene.player.stop();
      say(PROLOGUE_LINES.bed, 'sleepy');
      cam.fadeOut(700, 5, 3, 10);
      cam.once(Phaser.Cameras.Scene2D.Events.FADE_OUT_COMPLETE, () => {
        dir.open = playColdOpen({
          kind: 'dream', art: dream.art, title: dream.title, caption: dream.caption, fx: dream.fx, tint: dream.tint, focus: dream.focus,
          hint: 'Коснись, чтобы проснуться',
          onDone: () => {
            const r = game.act('watch_dream');
            if (services.mode === 'cutscene') services.mode = 'exploration';
            cam.fadeIn(900, 255, 236, 200);
            services.audio.play('morning');
            scene.burst(bed.x, bed.baseY - 40, 0xffe6a8, 20);
            if (r?.ok) {
              const parts = Object.entries(r.gift || {}).map(([k, v]) => `+${v} ${k === 'sapphires' ? 'сапфиров' : k === 'moonEnergy' ? 'лунной силы' : k}`);
              if (parts.length) scene.toast(`Лунная капля сна: ${parts.join(' · ')}`, 0xb59cff);
            }
            services.bus.emit(MSG.HUD_REFRESH);
            const first = game.takeStoryLine('first_morning');
            sayWhenFree(first ? PROLOGUE_LINES.morning : 'Доброе утро. Сон досмотрен — день ждёт.', 'laugh', 1100);
          },
        });
      });
      return true;
    },

    /** Тесты и «Начать заново»: пролог без ночи и крыльца (Барсук уже в отряде). */
    skipPorch() {
      const game = g();
      game.takeStoryLine('night_intro');
      if (!game.storyFlag('hero_picked')) game.act('story_begin', { gender: gender() });
      game.act('rescue_badger');
      game.completeTutorialCombat();
      game.act('inspect_seal');
      dir.open?.cancel();
      dir.open = null;
      if (services.mode === 'cutscene') services.mode = 'exploration';
      lastStep = game.storyStep?.id || null;   // без строки кота о пропущенном шаге
      dir.sync();
      dir.settle();
    },

    /** Пропуск: Книга и котёл сразу в нужном виде, без таяния. */
    settle() {
      for (const o of scene.objects || []) if (o.thawPending) { o.thawPending = false; o.thawWait = null; o.lookNow?.(); }
    },

    /** Тесты: весь пролог до калитки. У героя только Барсук, Отвар тепла и Огонь II. */
    skipToVillage() {
      const game = g();
      dir.skipPorch();
      for (const step of ['book_opened', 'brew_herb_1', 'brew_herb_2', 'brew_cauldron', 'brew_herbs_in', 'brew_stirred', 'brew_done']) {
        if (!game.storyFlag(step)) game.act('story_brew_step', { step });
      }
      if (!game.prologueDone && game.powerLevel('fire') < 2) game.act('power_upgrade', { power: 'fire' });
      if (!game.prologueDone) game.act('story_answer_gate');
      lastStep = game.storyStep?.id || null;
      dir.sync();
      dir.settle();
    },
  };
  return dir;
}
