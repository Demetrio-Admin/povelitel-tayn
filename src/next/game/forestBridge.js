/**
 * src/next/game/forestBridge.js — лес первой версии в новой версии до этапа 7 («Карта главы 1»).
 *
 * Пока мир — прежний лес, его травы и грибы идут и в запас отряда: из них варятся вещи рангов и лакомства фамильяров.
 * С картой главы 1 травы собираются на полянах прототипа, и этот мост уходит.
 */
import { MSG } from '../state/EventBus.js';

/** Ресурс леса первой версии → трава прототипа. */
export const FOREST_HERBS = {
  moon_herb: 'lunar_herb',
  forest_mushroom: 'glow_mushroom',
  tree_resin: 'amber_resin',
  rune_dust: 'rune_dust',
  frost_herb: 'silver_dew',
};

/** Собранное в лесу ложится и в запас отряда. Возвращает функцию отписки. */
export function bindForestHerbs(bus, game) {
  const onGather = ({ item, amount } = {}) => {
    const herb = FOREST_HERBS[item];
    if (!herb || !(amount > 0)) return;
    game.addItem(herb, amount);
    game._emit('forest_gather', { itemId: herb, qty: amount });
  };
  bus.on(MSG.GATHERED, onGather);
  return () => bus.off(MSG.GATHERED, onGather);
}
