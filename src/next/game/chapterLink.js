/**
 * src/next/game/chapterLink.js — ссылка на хранилище отряда для чистых модулей настроек (этап 7 новой версии).
 *
 * Шаги сюжета (config/events.js QUEST_STEPS) — чистые функции от состояния мира, а главу 1 (стражи и Сердца полян)
 * хранит отряд (game/GameState.js). Чтобы настройки не тянули за собой хранилище и не ловили круговой импорт,
 * services.js один раз кладёт сюда ссылку на хранилище; в Node-тестах ссылку ставит сам тест.
 */
let GAME = null;

export const linkChapterGame = (game) => { GAME = game || null; };
export const chapterGame = () => GAME;

/** Состояние главы 1 у отряда: стражи, пробуждённые поляны (пустое, пока ссылки нет). */
export const chapterWorld = () => GAME?.data?.worldState || {};
