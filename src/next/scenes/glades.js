/**
 * src/next/scenes/glades.js — режиссёр полян 2–4 и финала главы 1 в мире (новая версия, этап 11; дизайн, раздел 5).
 *
 * Шаги хранит отряд (движок сцен, game/systems/story.js), предметы мира показывают состояние сами. Режиссёр:
 *   - даёт короткие наблюдения в ключевых местах. Путь и точные инструкции остаются в Книге;
 *   - ведёт разговоры о делах с Агафьей, Саввой и Гордеем: житель рассказывает о беде (дело открыто), принимает зелье
 *     дела (дело закрыто — его строка и награда); дело №4 закрывается у колодца деревни;
 *   - после стражей — строка о новой силе (Вихрь); первый раз на участке — строка (мука на мельнице);
 *   - письмо Ясны у колеса — окно письма; свиток Мирры — окно свитка, событие мира chapter_1_complete и итог главы.
 * Строки ждут свободной минуты (окна закрыты, кот молчит), как у режиссёра каждого дня (scenes/daily.js).
 */
import { COLORS } from '../config/game.config.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';
import { lineOf } from '../config/prologue.js';
import {
  GLADE_STEP_LINES, ZONE_FIRST_LINES, POWER_LINES, CASE_OPENERS, CASE_THANKS, YASNA_LETTER, caseTalk, openerOfCase,
} from '../config/chapter1.finale.js';
import { caseById } from '../game/systems/story.js';
import { rewardLine } from '../objects/DailyObjects.js';
import { itemName } from '../dom/daily/dailyUi.js';
import { coldOpenActive } from '../dom/story/coldOpen.js';
import storyConfig from '../../../config/chapter1/story.json' with { type: 'json' };

/** События хранилища, после которых предметы сюжета пересчитываются. */
const STORY_EVENTS = new Set(['story_flag', 'story_clue', 'case_completed', 'power_unlocked', 'glade_awakened', 'familiar_freed', 'chapter_done', 'mill_choice']);
/** Сколько секунд игрок должен быть свободен, прежде чем режиссёр заговорит. */
const CALM_S = 2.5;
const VILLAGER = 0xe8c56a;

export function createGlades(scene) {
  const g = () => services.game;
  const gender = () => g()?.data?.heroGender || 'witch';
  const L = (t) => lineOf(t, gender());
  const ui = () => scene.scene.get('UIScene');
  const dom = () => scene.registry.get('ui');
  const say = (text, mood = 'proud') => { if (text) services.bus.emit(MSG.CAT_SAY, L(text), mood); };
  const canShow = () => services.mode === 'exploration' && !services.modalOpen && !services.dialogue?.active && !scene.inTransition
    && !coldOpenActive() && !ui()?.goalBanner && !document.querySelector('.v2-story-open');
  let calm = 0;
  const queue = [];   // реплики с привязкой к событию, не последовательность приказов
  let refreshQueued = false;

  const refresh = () => {
    if (refreshQueued) return;
    refreshQueued = true;
    scene.time.delayedCall(0, () => {
      refreshQueued = false;
      if (!scene.sys?.isActive()) return;
      scene.refreshAll();
      services.bus.emit(MSG.QUEST_CHANGED);
      services.bus.emit(MSG.HUD_REFRESH);
    });
  };

  const dir = {
    start() {
      const game = g();
      if (!game || services.edit) return;
      const off = game.subscribe((_, ev, p) => dir.onEvent(ev, p));
      scene.events.once('shutdown', off);
      scene.bus.on(MSG.ZONE_CHANGED, (z) => dir.onZone(z), scene);
    },

    onEvent(ev, p) {
      if (!STORY_EVENTS.has(ev)) return;
      refresh();
      if (ev === 'power_unlocked' && POWER_LINES[p?.power]) queue.push({ ...POWER_LINES[p.power], power: p.power });
    },

    /** Первый раз на участке — строка (Старая мельница: мука падает как снег). */
    onZone(z) {
      const line = ZONE_FIRST_LINES[z?.id];
      if (line?.text && g()?.storyFlag?.('tikhon_knocked')) queue.push({ text: line.text, mood: 'laugh', zone: z.id });
    },

    update(dt) {
      const game = g();
      if (!game || !scene.sys?.isActive()) return;
      if (!canShow()) { calm = 0; return; }
      calm += dt;
      if (calm < CALM_S) return;
      while (queue.length) {
        const next = queue.shift();
        if (next.zone && (scene.zone?.id !== next.zone || !game.takeStoryLine(`zone_${next.zone}`))) continue;
        if (next.power === 'whirlwind' && game.data.worldState.openedSecrets?.glade_2) continue;
        calm = -4;
        say(next.text, next.mood);
        return;
      }
      // Строка шага — один раз за игру. Сначала скажется строка новой ступени лестницы (режиссёр каждого дня), потом — дела
      const st = game.storyStep;
      const line = st && GLADE_STEP_LINES[st.id];
      if (!line?.text) return;
      if (game.ladderFresh) return;
      // Не говорим о том, что «видим» в другом конце карты. Заочно ведёт цель в журнале.
      const place = st.id.endsWith('_open') || st.id === 'ch1_scroll' ? 'village' :
        ({ g2_spores: 'glade_2_b', g2_lift: 'glade_2_c', g3_free: 'glade_3_b', g4_choice: 'glade_4_c', g4_letter: 'glade_4_c' })[st.id];
      if (place && scene.zone?.id !== place) return;
      if (game.data.story?.seenLines?.[`glade_${st.id}`]) return;
      if (!game.takeStoryLine(`glade_${st.id}`)) return;
      calm = -4;
      say(line.text, line.mood);
    },

    // ------------------------------------------------------------------ дела 2–4 у жителей
    /** Касание жителя с делом. true — разговор о деле состоялся (иначе житель говорит свои строки). */
    villagerTalk(v) {
      const game = g();
      const who = v.cfg.who;
      const op = CASE_OPENERS[who];
      const state = caseTalk(game, who);
      if (!op || !state) return false;
      const c = caseById(op.caseId);
      v.sprite.setFlipX(scene.player.x < v.sprite.x);
      services.audio.play('talk_blip');
      if (state === 'open') {
        services.audio.play('talk_open');
        scene.dialog({
          title: v.cfg.name, portrait: 'portrait_' + who, color: VILLAGER,
          text: `${op.lines.map((l) => `«${L(l)}»`).join('\n\n')}\n\nДело №${c.no} «${c.title}»`,
          buttons: [{ label: op.accept, primary: true, onClick: () => dir.openCase(c) }, { label: 'Потом', cancel: true }],
        });
        return true;
      }
      if (state === 'close') { dir.closeAtVillager(c, v); return true; }
      if (state === 'done') { v.say(L(CASE_THANKS[who] || '')); return true; }
      v.say(L(op.wait));
      // дело идёт: виновник найден, а зелья нет — кот подскажет, где его взять
      if (c.closeAt === who && game.caseVerdict(c.id) && game.itemQty(c.potion) < 1) {
        scene.time.delayedCall(1400, () => say(`Нужен ${itemName(c.potion)}. Котёл в Хижине — у печи.`, 'grumpy'));
      }
      return true;
    },

    openCase(c) {
      const r = g().act('open_story_case', { caseId: c.id });
      if (!r?.ok) return;
      services.audio.play('quest_update');
      scene.toast(`Новое дело №${c.no}: ${c.title}`, COLORS.gold);
      refresh();
    },

    closeAtVillager(c, v) {
      const r = g().act('close_story_case', { caseId: c.id });
      if (!r?.ok) return;
      v.react?.(0xffd36e, 1.12);
      scene.sparkleShower?.(v.x, v.y - 80, 0xffd36e);
      dir.onCaseClosed(c.id, r);
    },

    /** Дело закрыто: строка жителя, что он ещё рассказал (Савва — про мельницу), награда. */
    onCaseClosed(caseId, r) {
      const c = caseById(caseId);
      if (!c) return;
      const who = openerOfCase(caseId);
      const speaker = storyConfig.speakers?.[c.closeAt]?.name || storyConfig.speakers?.[who]?.name || 'Светлый Брод';
      const after = CASE_OPENERS[who]?.after;
      const reward = rewardLine(r?.rewards || {});
      services.audio.play('victory');
      refresh();
      scene.time.delayedCall(700, () => scene.dialog({
        title: speaker, portrait: 'portrait_' + who, color: VILLAGER,
        text: `«${L(c.closeLine)}»${after ? `\n\n«${L(after)}»` : ''}\n\nДело №${c.no} «${c.title}» закрыто.${reward ? `\n${reward}` : ''}`,
        buttons: [{ label: 'Дальше', primary: true }],
      }));
    },

    // ------------------------------------------------------------------ письмо Ясны и свиток Мирры
    openLetter(obj) {
      services.audio.play('night');
      scene.cameras.main.flash(400, 120, 80, 200);
      dom()?.openModal('yasna_letter', {
        onClose: () => {
          const r = g().act('read_yasna_letter');
          if (!r?.ok) return;
          obj?.react?.(0xc9a2ff, 1.1);
          scene.sparkleShower?.(obj?.x ?? scene.player.x, (obj?.baseY ?? scene.player.y) - 20, 0xc9a2ff);
          refresh();
          if (YASNA_LETTER.after?.text) queue.unshift({ text: YASNA_LETTER.after.text, mood: 'proud' });
        },
      });
    },

    openScroll() {
      services.audio.play('journal');
      dom()?.openModal('mirra_scroll', { onClose: () => dir.finishChapter() });
    },

    /** Свиток прочитан: глава 1 пройдена — событие мира (профиль, эпилоги жителей), вспышка и итог главы. */
    finishChapter() {
      const r = g().act('read_mirra_scroll');
      if (!r?.ok) return;
      services.quests?.complete('chapter_1_complete', { by: 'mirra_scroll' });
      refresh();
      services.audio.play('level_up');
      scene.cameras.main.flash(700, 255, 236, 200);
      scene.sparkleShower?.(scene.player.x, scene.player.y - 60, 0xffd36e);
      scene.time.delayedCall(800, () => dom()?.openModal('chapter_end', {}));
    },
  };
  return dir;
}
