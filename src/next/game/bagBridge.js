/**
 * src/next/game/bagBridge.js — одна сумка и один кошелёк на мир и отряд (этап 5 новой версии; дизайн, разделы 12–13).
 *
 * Хозяин сумки, монет и сапфиров — хранилище отряда (game/GameState.js). Мир основной игры (state/GameState.js, его
 * правила — cloud/playerModel.js) по-прежнему читает и меняет свой инвентарь — у него зеркало:
 *   мир → отряд: на каждом сохранении мира (все его операции заканчиваются save()) разница с прошлым зеркалом
 *                ложится в отряд (собрала траву, сдала поручение, получила монеты за находку);
 *   отряд → мир: сумка (без сундука), монеты и сапфиры отряда переписываются в мир; место в сумке мира равно
 *                свободному месту общей сумки — правила мира сами не дают подобрать лишнее.
 * Травы леса первой версии — те же травы прототипа (config/items.js WORLD_TO_SQUAD); мост этапа 2 (forestBridge) ушёл.
 * Валюты отряда, добыча и трофеи, которые мир выдал предметом (песня колодца за поручение Селены), сразу уходят к отряду.
 */
import { WORLD_SHARED, squadIdOf, CURRENCY_ITEMS, LOOT, TROPHIES } from '../config/items.js';
import { BAG, bagUsed } from '../config/bag.js';

/** Травы, которые мост этапа 2 уже клал и в отряд: при первом сведении берём большее, чтобы не задвоить. */
const BRIDGED_BEFORE = new Set(['moon_herb', 'forest_mushroom', 'tree_resin', 'rune_dust', 'frost_herb']);
const SAPPHIRES = '__sapphires';

function readWorld(world) {
  const inv = world.data.inventory || {};
  const out = { coins: Number(inv.coins) || 0, [SAPPHIRES]: Number(world.data.wallet?.sapphires) || 0 };
  for (const id of WORLD_SHARED) out[id] = Number(inv[id]) || 0;
  return out;
}

function applyDelta(game, key, d) {
  if (key === SAPPHIRES) game.data.sapphires = Math.max(0, (game.data.sapphires || 0) + d);
  else if (key === 'coins') game.data.coins = Math.max(0, (game.data.coins || 0) + d);
  else game.addItem(squadIdOf(key), d);
}

/** Мир выдал предметом то, что держит только отряд (валюты, добыча, трофеи): переложить отряду. */
const SQUAD_ONLY = (id) => !!(CURRENCY_ITEMS[id] || LOOT[id] || TROPHIES[id]);
function drainSquadOnly(game, world) {
  const inv = world.data.inventory || {};
  let moved = false;
  for (const [id, q] of Object.entries(inv)) {
    if (!SQUAD_ONLY(id)) continue;
    if (q > 0) { game.addItem(id, q); moved = true; }
    delete inv[id];
  }
  return moved;
}

/**
 * Первое сведение старого сохранения (saveVersion 3, bagUnified: false): то, что лежало у мира, переходит к отряду.
 * Монеты и сапфиры мира — прибавляются; травы, которые уже копировал мост этапа 2, — большее из двух; незабранные
 * награды сумки мира — в сумку. Возвращает true, если что-то перенесено.
 */
export function unifyOnce(game, world) {
  if (game.data.bagUnified) return false;
  const inv = world.data.inventory || {};
  const bag = (game.data.inventory ||= {});
  for (const id of WORLD_SHARED) {
    const q = Number(inv[id]) || 0;
    if (!q) continue;
    const sq = squadIdOf(id);
    bag[sq] = BRIDGED_BEFORE.has(id) ? Math.max(bag[sq] || 0, q) : (bag[sq] || 0) + q;
  }
  for (const [id, q] of Object.entries(world.data.worldObjects?.player_bag?.pending || {})) {
    if (q > 0) bag[squadIdOf(id)] = (bag[squadIdOf(id)] || 0) + q;
  }
  game.data.coins = (game.data.coins || 0) + (Number(inv.coins) || 0);
  game.data.sapphires = (game.data.sapphires || 0) + (Number(world.data.wallet?.sapphires) || 0);
  game.data.bagUnified = true;
  return true;
}

/** Отряд → мир: зеркало сумки (без сундука), монет и сапфиров; свободное место мира — свободное место общей сумки. */
export function mirrorToWorld(game, world) {
  const d = world.data;
  d.inventory ||= {};
  for (const id of WORLD_SHARED) {
    const q = game.data.inventory?.[squadIdOf(id)] || 0;
    if (q > 0 || d.inventory[id]) d.inventory[id] = q;
  }
  d.inventory.coins = game.data.coins || 0;
  d.wallet = { ...(d.wallet || {}), sapphires: game.data.sapphires || 0 };
  d.worldObjects ||= {};
  d.worldObjects.player_bag = { capacity: bagUsed(d.inventory) + game.bagFree(), pending: {}, version: BAG.version };
}

/** Связывает мир и отряд. Возвращает функцию отвязки. */
export function bindBag(game, world) {
  let last = null;
  let syncing = false;
  const sync = () => {
    if (syncing) return;
    syncing = true;
    try {
      let changed = unifyOnce(game, world);
      if (drainSquadOnly(game, world)) changed = true;
      if (last) {
        const now = readWorld(world);
        for (const [k, v] of Object.entries(now)) {
          const d = v - (last[k] || 0);
          if (d) { applyDelta(game, k, d); changed = true; }
        }
      }
      mirrorToWorld(game, world);
      last = readWorld(world);
      if (changed) game._emit('world_items');
    } finally {
      syncing = false;
    }
  };
  const origSave = world.save.bind(world);
  world.save = (...args) => { sync(); return origSave(...args); };
  const off = game.subscribe(() => sync());
  sync();
  return () => { off(); world.save = origSave; };
}
