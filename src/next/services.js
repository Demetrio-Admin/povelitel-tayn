// Общие сервисы игры (создаются один раз в BootScene).
import { GameState } from './state/GameState.js';
import { QuestFlags } from './state/QuestFlags.js';
import { bus, MSG } from './state/EventBus.js';
import { AbilitySystem } from './systems/AbilitySystem.js';
import { Settings } from './state/Settings.js';
import { AudioManager } from './systems/AudioManager.js';
import { audioAnchors } from './dom/audio/AudioAnchors.js';
import { TutorialSystem } from './systems/TutorialSystem.js';
import { QuestLog } from './state/QuestLog.js';
import { Alchemy } from './systems/Alchemy.js';
import { DialogueSystem } from './systems/DialogueSystem.js';
import { hasChapterFocus } from './config/chapter1.guide.js';
import { GuidanceSystem } from './systems/GuidanceSystem.js';
import { PlayerActions } from './systems/PlayerActions.js';
import { setHeroSource, T, currentHero } from './state/hero.js';
import { resolveMap } from './world/mapData.js';
import { PlayerSession } from './cloud/PlayerSession.js';
import { HeroProfileService } from './cloud/HeroProfileService.js';
import { ChatService } from './cloud/ChatService.js';
import { Presence } from './cloud/Presence.js';
import { SupabaseApi } from './cloud/api.js';
import { CLOUD } from './config/cloud.config.js';
import { ITEMS } from './config/balance.progression.js';
import { ABILITIES } from './config/balance.abilities.js';
import { showLoading, showOffline, showNotice } from './ui/accountUI.js';
import { createTelemetry } from './telemetry/hooks.js';
import { gameState } from './game/GameState.js';
import { linkChapterGame } from './game/chapterLink.js';   // этап 7: шаги главы 1 читают стражей и Сердца полян отряда
import { bindBag, mirrorToWorld } from './game/bagBridge.js';
import { bindPowers } from './game/powersBridge.js';

export const services = {
  bus,
  // Новая версия (этап 1): хранилище прототипа — отряд, фамильяры, бой и рост (src/next/game). Оно же хранит сохранение
  // целиком; данные мира основной игры лежат в нём полем world (см. worldStorage).
  game: gameState,
  state: null,
  quests: null,
  abilities: null,
  settings: null,
  audio: null,
  tutorial: null,
  // v0.8: побочные задания, алхимия, диалоги, мягкое наведение
  log: null,
  alchemy: null,
  dialogue: null,
  guidance: null,
  actions: null,   // v0.9: лечение за монеты и стартовый набор — атомарно на сервере
  // Онлайн-режим: игрок и его прогресс живут на сервере (cloud/PlayerSession.js). null — режим разработки без сервера
  // (не задан VITE_SUPABASE_URL): прогресс в localStorage этого браузера; так же работает автотест и редактор карты.
  session: null,
  chat: null,
  telemetry: null, // v0.10.2: события живого теста (только онлайн); services.telemetry?.track(имя, данные)
  offline: false,  // нет связи с сервером: игра стоит, пока висит окно «Нет соединения»
  savePosition: null, // ExplorationScene: записать позицию героя в состояние (перед отправкой на сервер)
  hadSave: false,
  skipMenu: false,
  debug: false,
  edit: false,     // ?edit — редактор карты
  map: null,       // { base, edits, props, pos, fromDraft } — расстановка мира
  // 'exploration' | 'combat' | 'transition' | 'cutscene'
  mode: 'exploration',
  modalOpen: false,
  // общий ввод: клавиатура + джойстик (заполняют InputController и UIScene)
  input: { joy: { x: 0, y: 0 }, kb: { x: 0, y: 0 }, move: { x: 0, y: 0 } },
};

// v0.9.2: внешность и обращения — по герою профиля (онлайн) или сохранения (без сервера); источник один для всех сцен
setHeroSource(() => heroIdNow());

export function initServices({ storage = window.localStorage, localOnly = false } = {}) {
  const params = new URLSearchParams(window.location.search);
  services.debug = params.has('debug');
  services.edit = !localOnly && params.has('edit');
  // ?edit — редактор: прогресс игрока не читаем и не пишем (хранилище не подключено);
  // ?draft — играть с черновиком правок карты из этого браузера
  services.map = resolveMap({ storage, useDraft: (services.edit && !params.has('nodraft')) || params.has('draft') });
  const api = new SupabaseApi({ url: CLOUD.url, anonKey: CLOUD.anonKey, loginDomain: CLOUD.loginDomain, timeoutMs: CLOUD.timeoutMs });
  const online = !localOnly && api.enabled && !services.edit;
  // Онлайн-прогресс приходит с сервера. В локальном режиме он хранится в браузере.
  // Новая версия: одно сохранение (koldovstvo_next_save_v1) у хранилища отряда; мир основной игры — его поле world.
  if (!services.edit) gameState.init(null, { reset: params.has('reset') && !services.edit });
  linkChapterGame(gameState);
  services.state = new GameState(online || services.edit ? null : worldStorage(gameState));
  if (online) {
    services.session = new PlayerSession({ api, state: services.state, storage, saveDelayMs: CLOUD.saveDelayMs, minorDelayMs: CLOUD.minorDelayMs });
    services.chat = new ChatService(services.session);
    services.profiles = new HeroProfileService(services.session);
    services.presence = new Presence(services.session);   // v0.29.0: знак «в игре» для списка онлайн
    installSessionUI(services.session);
  } else {
    // ?reset — новая игра; ?reset&hero=warlock — новая игра колдуном (автотесты)
    if (params.has('reset') && !services.edit) { const h = params.get('hero'); services.state.reset(h || undefined); if (h) services.state.save(); }
    services.hadSave = services.edit ? false : services.state.load();
  }
  services.skipMenu = params.has('skipmenu') || services.edit;
  services.settings = new Settings(storage);
  services.audio = new AudioManager(services.settings);
  services.audio.installUnlock();
  audioAnchors.bind(services.audio);
  bus.on(MSG.ZONE_CHANGED, (zone) => services.audio.setArea(zone));
  services.tutorial = new TutorialSystem(services.state, services.settings, bus);
  services.settings.onChange(() => services.tutorial.onSettingsChanged());
  services.quests = new QuestFlags(services.state, bus);
  services.abilities = new AbilitySystem(services.state, services.quests, bus);
  services.log = new QuestLog(services.state, bus);
  // Пока есть пошаговая цель, не заслоняем её обучением старой версии.
  services.tutorial.guided = () => hasChapterFocus(services.quests.currentStep().id);
  services.alchemy = new Alchemy(services.state, bus);
  services.dialogue = new DialogueSystem({ state: services.state, log: services.log, bus, goalText: () => services.quests.objectiveText() });
  services.guidance = new GuidanceSystem({ state: services.state, quests: services.quests, log: services.log, bus });
  services.actions = new PlayerActions({ state: services.state, getSession: () => services.session, bus });
  // v0.15.0: опыт, события, квесты и изучение закрыты для sync_player — всё, что игра показала локально, подтверждает сервер
  const mirror = (a) => services.actions.mirror(a);
  services.quests.mirror = mirror; services.log.mirror = mirror; services.dialogue.mirror = mirror; services.abilities.mirror = mirror;
  if (services.session) services.telemetry = createTelemetry({ session: services.session, bus, state: services.state, heroId: heroIdNow, storage });
  services.presence?.start();
  // этап 3: один уровень героини и одни силы на мир и бой (уровень и силы — у отряда, мана — у мира)
  if (!services.edit) bindPowers(gameState, services.state, { onChange: () => bus.emit(MSG.HUD_REFRESH) });
  // этап 5: одна сумка и один кошелёк на мир и отряд (травы леса — те же травы Котла)
  if (!services.edit) bindBag(gameState, services.state);
  // отправляем прогресс, когда игрок сворачивает вкладку или закрывает игру
  const flushNow = () => { if (!services.session) return; services.savePosition?.(); services.session.flush({ keepalive: true }).catch(() => {}); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushNow(); });
  window.addEventListener('pagehide', flushNow);
  // для отладки из консоли браузера
  window.__witch = services;
  window.__witchHero = { T, currentHero, heroIdNow };   // v0.9.2: проверка обращений в автотестах
  return services;
}

/**
 * Хранилище мира основной игры внутри сохранения новой версии: GameState мира читает и пишет «ключ» как раньше,
 * а данные ложатся в gameState.data.world и сохраняются одним блоком вместе с отрядом.
 */
export function worldStorage(store) {
  return {
    getItem: () => (store.data.world ? JSON.stringify(store.data.world) : null),
    setItem: (_key, json) => { store.data.world = JSON.parse(json); store.save(); },
    removeItem: () => { delete store.data.world; store.save(); },
  };
}

/** Окно «Нет соединения» и потеря входа — общие для всех сцен. */
export function installSessionUI(session) {
  let offlineWin = null;
  session.onChange((reason, _, data) => {
    if (reason === 'status') {
      const off = session.status === 'offline';
      services.offline = off;
      if (off && !offlineWin) offlineWin = showOffline({ onRetry: () => session.retryNow() });
      if (!off && offlineWin) { offlineWin.close(); offlineWin = null; }
    }
    if (reason === 'session-lost') {
      showNotice({ title: 'Сессия завершилась', text: 'Войдите снова, чтобы продолжить игру.', button: 'На стартовый экран', onClose: () => reloadToMenu() });
    }
    if (reason === 'game-banned') {
      services.offline = true;
      if (window.__game?.scene.isActive('ExplorationScene') || window.__game?.scene.isActive('CombatScene')) reloadToMenu();
    }
    if (reason === 'ban-lifted') reloadToMenu();
    if (reason === 'combat-recovered') {
      const { id, userId, action } = data;
      const { outcome, reward, coinsLost, potions, duel, levelTo, spawn } = action.verdict;
      const title = { victory: 'Победа', defeat: 'Поражение', retreat: 'Отступление' }[outcome];
      const items = Object.entries(reward?.items || {}).map(([item, qty]) => `${ITEMS[item]?.name || item} ×${qty}`);
      const schools = Object.entries(reward?.schoolXP || {}).map(([school, xp]) => `${ABILITIES[school]?.name || school} +${xp} опыта`);
      const used = Object.entries(potions || {}).map(([item, qty]) => `${ITEMS[item]?.name || item} ×${qty}`);
      const details = [
        reward?.heroXP > 0 && `+${reward.heroXP} опыта героя`, levelTo != null && `Новый уровень: ${levelTo}`, ...schools, ...items,
        (reward?.sapphires || action.promoSapphires) > 0 && `+${(reward?.sapphires || 0) + (action.promoSapphires || 0)} сапфиров`,
        coinsLost > 0 && `Потеряно монет: ${coinsLost}`,
        used.length > 0 && `Израсходовано: ${used.join(', ')}`,
        duel?.rating != null && `Рейтинг: ${duel.rating} (${duel.delta > 0 ? '+' : ''}${duel.delta})`,
      ].filter(Boolean);
      showNotice({ title: `Итог ${spawn === 'duel' ? 'дуэли' : 'боя'} восстановлен`, text: [title, ...details].join(' · '),
        onClose: () => session.acknowledgeCombat(id, userId) });
    }
    if (reason === 'staff-update') {
      services.offline = true;
      showNotice({ title: 'Помощь команды', text: 'Состояние персонажа обновлено. Продолжите игру с новым сохранением.', button: 'Продолжить', onClose: () => reloadToMenu() });
    }
  });
}

/** Перезапуск: загруженный персонаж сразу в мир, после выхода/потери сессии — выбор героя и вход. */
export function reloadToMenu() {
  const url = new URL(window.location.href);
  for (const k of ['reset', 'skipmenu', 'hero']) url.searchParams.delete(k);
  window.location.href = url.toString();
}

/**
 * Запуск: если на устройстве есть вход, загружаем персонажа с сервера и продолжаем игру без меню.
 * Нет связи — окно «Нет соединения» (сессия сама повторяет попытки), игра ждёт.
 */
export async function bootSession() {
  const session = services.session;
  if (!session) return;
  const loading = showLoading('Загрузка персонажа…');
  try {
    const status = await session.restore();
    loading.close();
    if (status === 'offline') {
      await new Promise((resolve) => {
        const off = session.onChange((reason) => {
          if (reason === 'status' && ['ready', 'signed_out', 'banned'].includes(session.status)) {
            off();
            resolve();
          }
        });
      });
    }
  } finally { loading.close(); }
}

/**
 * «Новая игра» / «Сбросить прогресс». Онлайн: прогресс на сервере с нуля, аккаунт и ник те же (герой — hero или прежний).
 * Без сервера: новое сохранение с выбранным героем (v0.9.2: раньше аргумент терялся); без hero — прежний герой.
 */
export async function resetProgress(hero) {
  const { state, session } = services;
  if (session?.ready) await session.resetProgress(hero || session.hero);
  else {
    const h = hero || state.data.heroId;
    services.game.reset(null);
    state.reset(h);
    // Сброс мира не является тратой стартовых сапфиров. Сохраняем новое зеркало целиком.
    mirrorToWorld(services.game, state);
    state.save();
  }
  services.game.data.heroGender = (hero || state.data.heroId) === 'warlock' ? 'warlock' : 'witch';
  services.game.save();
  services.hadSave = false;
}

/** id текущего героя: онлайн — из профиля сессии, без сервера — из сохранения (state/hero.js). */
export function heroIdNow() {
  const { session, state } = services;
  if (session) return session.signedIn ? session.hero : state?.data?.heroId;
  return state?.data?.heroId;
}
