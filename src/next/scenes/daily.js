/**
 * src/next/scenes/daily.js — режиссёр лестницы открытий и каждого дня в мире (новая версия, этап 9; дизайн, раздел 10.3).
 *
 * Одно новое за раз: когда ступень лестницы открылась (systems/ladder.js), а игрок свободен (окна закрыты, кот молчит),
 * режиссёр отмечает её действием ladder_seen — место появляется во дворе на глазах, — и говорит одну строку: кот, Горан
 * или Фрол (если житель далеко — кот передаёт его слова). Камера показывает место, у него — кольцо. Каждый день:
 * каравай Тихона на крыльце (строка кота в первый раз), после утреннего сна — где сонный тайник дня, после первой
 * охоты — слово Горана про лунную энергию. Прошедшим главу 1 в старом лесу лестница открыта сразу (ladder_legacy).
 */
import { COLORS } from '../config/game.config.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';
import { lineOf } from '../config/prologue.js';
import { LADDER_SPEAKERS, KARAVAI_LINE, DREAM_CACHE_LINE, HUNT_AFTER_LINE } from '../config/ladder.js';
import { gladeTitle } from '../config/chapter1.content.js';
import { coldOpenActive } from '../dom/story/coldOpen.js';

/** События хранилища, после которых места каждого дня пересчитываются. */
const DAILY_EVENTS = new Set(['ladder_seen', 'power_up', 'hunt', 'garden_plant', 'garden_harvest', 'frol_buy', 'request_done', 'karavai',
  'dream_cache', 'dream_watched', 'case_completed', 'daily_task', 'daily_chest']);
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
      if (!game.ladder.legacy && (w?.hasEvent?.('chapter_1_complete') || w?.hasEvent?.('ch2_start'))) game.act('ladder_legacy');
      const off = game.subscribe((_, ev, p) => dir.onEvent(ev, p));
      scene.events.once('shutdown', off);
    },

    onEvent(ev, p) {
      if (!DAILY_EVENTS.has(ev)) return;
      if (!refreshQueued) {
        refreshQueued = true;
        scene.time.delayedCall(0, () => { refreshQueued = false; if (scene.sys?.isActive()) { scene.refreshAll(); services.bus.emit(MSG.QUEST_CHANGED); } });
      }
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
      if (next) { calm = -4; say(next.text, next.mood); if (next.pulse) scene.time.delayedCall(900, () => scene.pulseTarget?.(next.pulse)); }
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
      if (r.who === 'cat') { say(r.line, r.mood); scene.time.delayedCall(1200, show); return; }
      if (!near && r.relay) { say(r.relay, 'proud'); return; }
      const sp = LADDER_SPEAKERS[r.who] || {};
      scene.dialog({ title: sp.name || r.who, color: 0xe8c56a, text: `«${lineOf(r.line, gender())}»`,
        buttons: [{ label: 'Дальше', primary: true, onClick: () => scene.time.delayedCall(250, show) }] });
    },

    /** Бой из окна кончился (Охота): после первой охоты Горан объясняет лунную энергию. */
    onCombatEnd(dc, data) {
      const game = g();
      if (dc.mode !== 'hunt' || data?.result !== 'victory' || !game) return;
      services.bus.emit(MSG.HUD_REFRESH);
      if (game.takeStoryLine('hunt_after_first')) {
        scene.time.delayedCall(900, () => scene.dialog({ title: LADDER_SPEAKERS.goran.name, color: 0xe8c56a, text: `«${HUNT_AFTER_LINE}»`, buttons: [{ label: 'Понятно', primary: true }] }));
      }
    },
  };
  return dir;
}
