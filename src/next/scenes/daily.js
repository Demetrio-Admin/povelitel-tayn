/**
 * src/next/scenes/daily.js — режиссёр лестницы открытий и каждого дня в мире (новая версия, этап 9; дизайн, раздел 10.3).
 *
 * Одно новое за раз: когда ступень лестницы открылась (systems/ladder.js), а игрок свободен (окна закрыты, кот молчит),
 * режиссёр отмечает её действием ladder_seen — место появляется во дворе на глазах, — и говорит одну строку: кот, Горан
 * или Фрол (если житель далеко — кот передаёт его слова). Камера показывает место, у него — кольцо. Каждый день:
 * каравай Тихона на крыльце (строка кота в первый раз), после утреннего сна — где сонный тайник дня, после первой
 * охоты — слово Горана про лунную энергию. Прошедшим главу 1 в старом лесу лестница открыта сразу (ladder_legacy).
 * Этап 10: ступени 6–7 (Селена у колодца — Башня снов, кот — глубина сна), после седьмой — строка свободного плавания;
 * открытия роста (Разломы — трещина на карте, Оранжерея — семечко Агафьи); новая «Лучшая победа» — тост и строка кота
 * на рубежах (первая, 15, 30); первая посадка в Оранжерее — строка кота.
 */
import { COLORS } from '../config/game.config.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';
import { lineOf } from '../config/prologue.js';
import { LADDER_SPEAKERS, KARAVAI_LINE, DREAM_CACHE_LINE, HUNT_AFTER_LINE, FREE_ROAM_LINE, BEST_VICTORY_LINES } from '../config/ladder.js';
import { GREENHOUSE_LINES } from '../config/greenhouse.js';
import { gladeTitle } from '../config/chapter1.content.js';
import { coldOpenActive } from '../dom/story/coldOpen.js';

/** События хранилища, после которых места каждого дня пересчитываются. */
const DAILY_EVENTS = new Set(['ladder_seen', 'power_up', 'hunt', 'garden_plant', 'garden_harvest', 'frol_buy', 'request_done', 'karavai',
  'dream_cache', 'dream_watched', 'case_completed', 'daily_task', 'daily_chest',
  // этап 10: рост без сюжета
  'combat_victory', 'best_victory', 'depth_set', 'tower_shop', 'greenhouse_plant', 'greenhouse_upgrade', 'greenhouse_speedup', 'greenhouse_harvest']);
const HOME_ZONES = new Set(['A', 'B']);
/** Сколько секунд игрок должен быть свободен, прежде чем режиссёр заговорит. */
const CALM_S = 2.5;
/** Ближе этого житель говорит сам (камера покажет место), дальше — кот передаёт его слова. */
const NEAR_PX = 1100;

export function createDaily(scene) {
  const g = () => services.game;
  const gender = () => g()?.data?.heroGender || 'witch';
  const ui = () => scene.scene.get('UIScene');
  const say = (text, mood = 'proud') => { if (text) services.bus.emit(MSG.CAT_SAY, lineOf(text, gender()), mood); };
  const canShow = () => services.mode === 'exploration' && !services.modalOpen && !services.dialogue?.active && !scene.inTransition
    && !coldOpenActive() && !ui()?.goalBanner && !document.querySelector('.v2-story-open');
  const obj = (id) => scene.objects?.find((o) => o.id === id && !o.removed) || null;
  let calm = 0;
  let queue = [];   // строки, которые ждут свободной минуты: { text, mood, pulse }
  let refreshQueued = false;

  const dir = {
    start() {
      const game = g();
      if (!game || services.edit) return;
      const w = services.state;
      // прошедшим главу 1 в старом лесу лестница открыта сразу (этап 11: кто прошёл новую главу 1 — шёл по лестнице сам)
      const oldForest = (w?.hasEvent?.('chapter_1_complete') || w?.hasEvent?.('ch2_start')) && !game.storyFlag('chapter_done');
      if (!game.ladder.legacy && oldForest) game.act('ladder_legacy');
      const off = game.subscribe((_, ev, p) => dir.onEvent(ev, p));
      scene.events.once('shutdown', off);
    },

    onEvent(ev, p) {
      if (!DAILY_EVENTS.has(ev)) return;
      if (!refreshQueued) {
        refreshQueued = true;
        scene.time.delayedCall(0, () => { refreshQueued = false; if (scene.sys?.isActive()) { scene.refreshAll(); services.bus.emit(MSG.QUEST_CHANGED); } });
      }
      // Этап 10: новая «Лучшая победа» — тост, когда героиня снова в мире; на рубежах — строка кота
      if (ev === 'best_victory' && p?.level) {
        const game = g();
        const toast = `Лучшая победа: ${p.level} — ${p.label}`;
        const key = !p.prev ? 'first' : [30, 15].find((n) => p.prev < n && p.level >= n);
        const line = key && BEST_VICTORY_LINES[key] && game?.takeStoryLine(`best_victory_${key}`) ? BEST_VICTORY_LINES[key] : null;
        queue.push({ toast, text: line, mood: 'proud' });
      }
      // Первая посадка в Оранжерее — строка кота
      if (ev === 'greenhouse_plant' && g()?.takeStoryLine('greenhouse_planted')) queue.push({ text: GREENHOUSE_LINES.planted, mood: 'laugh' });
      // Утро после сна: где тайник дня (сон его показал)
      if (ev === 'dream_watched' && p?.dreamId) {
        const c = g()?.dreamCache;
        if (c) queue.push({ text: DREAM_CACHE_LINE.text.replace('{glade}', gladeTitle(c.glade)), mood: DREAM_CACHE_LINE.mood });
      }
    },

    update(dt) {
      const game = g();
      if (!game || !scene.sys?.isActive()) return;
      if (!canShow()) { calm = 0; return; }
      calm += dt;
      if (calm < CALM_S) return;
      const fresh = game.ladderFresh;
      if (fresh) { calm = -4; dir.announce(fresh); return; }
      if (game.karavaiReady && HOME_ZONES.has(scene.zone?.id) && !game.data.story?.seenLines?.karavai_first && game.takeStoryLine('karavai_first')) {
        calm = -4;
        say(KARAVAI_LINE.text, KARAVAI_LINE.mood);
        scene.time.delayedCall(900, () => scene.pulseTarget?.('porch_karavai'));
        return;
      }
      const next = queue.shift();
      if (next) {
        calm = next.text ? -4 : -1.5;
        if (next.toast) { scene.toast(next.toast, COLORS.gold); services.audio.play('unlock_magic'); }
        if (next.text) say(next.text, next.mood);   // тост сверху, строка кота — внизу: показываются вместе
        if (next.pulse) scene.time.delayedCall(900, () => scene.pulseTarget?.(next.pulse));
        return;
      }
      // Этап 10: седьмая ступень пройдена — свободное плавание (один раз; прошедшим главу 1 в старом лесу не нужно)
      if (game.ladderComplete && !game.ladder.legacy && game.takeStoryLine('free_roam')) {
        calm = -4;
        say(FREE_ROAM_LINE.text, FREE_ROAM_LINE.mood);
      }
    },

    /** Ступень открылась: место появляется, звучит строка, камера показывает место, у него — кольцо. */
    announce(r) {
      const game = g();
      if (!game.act('ladder_seen', { id: r.id }).ok) return;
      scene.refreshAll();
      services.bus.emit(MSG.QUEST_CHANGED);
      services.audio.play('unlock_magic');
      scene.toast(`Открыто: ${r.title}`, COLORS.gold);
      const o = obj(r.target);
      const p = scene.player;
      const near = !!o && Math.hypot(o.x - p.x, o.y - p.y) < NEAR_PX;
      const show = () => {
        if (!o || o.removed) return;
        if (near && Math.hypot(o.x - p.x, o.y - p.y) > 260) scene.panTo(o.x, o.y - 80);
        scene.time.delayedCall(near ? 700 : 300, () => scene.pulseTarget?.(r.target));
      };
      if (r.who === 'cat') { say(r.line, r.mood); if (r.target) scene.time.delayedCall(1200, show); return; }
      if (!near && r.relay) { say(r.relay, 'proud'); return; }
      const sp = LADDER_SPEAKERS[r.who] || {};
      scene.dialog({ title: sp.name || r.who, color: 0xe8c56a, text: `«${lineOf(r.line, gender())}»`,
        buttons: [{ label: 'Дальше', primary: true, onClick: () => scene.time.delayedCall(250, show) }] });
    },

    /** Бой из окна кончился (Охота): после первой охоты Горан объясняет лунную энергию. */
    onCombatEnd(dc, data) {
      const game = g();
      if (!game || data?.result !== 'victory') return;
      // Этап 10: после боя роста — снова его окно (следующий этаж, глубина, уровень Разлома)
      const back = { tower: ['tower'], leader: ['depth', { gladeId: dc.gladeId }], rift: ['rift'] }[dc.mode];
      if (back) {
        services.bus.emit(MSG.HUD_REFRESH);
        scene.time.delayedCall(650, () => { if (services.mode === 'exploration' && !services.modalOpen) scene.registry.get('ui')?.openModal(...back); });
        return;
      }
      if (dc.mode !== 'hunt') return;
      services.bus.emit(MSG.HUD_REFRESH);
      if (game.takeStoryLine('hunt_after_first')) {
        scene.time.delayedCall(900, () => scene.dialog({ title: LADDER_SPEAKERS.goran.name, color: 0xe8c56a, text: `«${HUNT_AFTER_LINE}»`, buttons: [{ label: 'Понятно', primary: true }] }));
      }
    },
  };
  return dir;
}
