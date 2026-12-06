/**
 * src/next/dom/dreamHook.js — пересмотр утреннего сна из Книги. Сны приходят на этапе 9 («Каждый день»):
 * тогда сцена мира регистрирует проигрыватель (setDreamPlayer), до этого пересмотр ничего не делает.
 */
let player = null;
export const setDreamPlayer = (fn) => { player = fn; };
export function playDreamInScene(scene, ui, dream, withGift = false) {
  return player ? player(scene, ui, dream, withGift) : false;
}
