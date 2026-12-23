// Local replayed storage. Items are units, not stacks. No reward or pre-v0.6
// inventory is silently rewritten when the test checkpoint is appended.
const BAG_COSTS = [50, 100, 150, 250, 500, 1000];
const BAG_BASE = 50;
const CHEST_BASE = 100;
export const newExpansionStorage = () => ({ bagLevel: 0, chestLevel: 0, chest: {}, overflow: {} });

const own = (o,k) => Object.hasOwn(o,k) ? (o[k] || 0) : 0;
const cap = (n,max) => Math.min(max, Math.max(0, n || 0));
const unitSum = o => Object.values(o || {}).reduce((total, n) => total + n, 0);
const storage = s => s.free?.expansion?.storage;
const chestUnlocked = e => !!(e?.chamber?.done || e?.lens?.owned);
const inSurface = e => !e?.scene; // Scene = null on the main homestead/village map.
const chestMilestones = [
  ['Лунная линза', (s,e) => chestUnlocked(e)],
  ['Восстановлен древний дуб', (s,e) => !!e?.forest?.restored],
  ['Лунная сова на свободе', (s,e) => !!e?.swamp?.done],
];

export function storageStatus(s) {
  const e = s.free?.expansion, st = storage(s);
  const bagUsed = unitSum(s.inventory);
  if (!st) return { enabled: false, bagUsed, bagLimit: null, bagFree: null, chestReady: false,
    chestUsed: 0, chestLimit: null, chest: {}, overflow: {}, overflowUsed: 0, available: false, upgrades: [] };
  const bagLevel = cap(st.bagLevel, BAG_COSTS.length), bagLimit = BAG_BASE + 10 * bagLevel;
  const chestLevel = cap(st.chestLevel, chestMilestones.length), chestLimit = CHEST_BASE + 25 * chestLevel;
  const chestReady = chestUnlocked(e), available = chestReady && inSurface(e);
  const bagPrice = BAG_COSTS[bagLevel], chestNext = chestMilestones[chestLevel];
  const bagLock = bagPrice === undefined ? 'Достигнута максимальная вместимость.'
    : s.sapphires < bagPrice ? 'Не хватает сапфиров: ' + (bagPrice-s.sapphires) + '.' : '';
  const chestLock = !chestReady ? 'Найди Лунную линзу. Сундук стоит дома, его покажут перед лесом.'
    : !inSurface(e) ? 'Вернись к сундуку в усадьбу.'
    : !chestNext ? 'Все доступные улучшения получены.'
    : !chestNext[1](s,e) ? 'Достижение: «' + chestNext[0] + '».' : '';
  return { enabled: true, bagUsed, bagLimit, bagFree: Math.max(0, bagLimit-bagUsed), bagLevel, chestLevel,
    chestUsed: unitSum(st.chest), chestLimit, chestReady, available, chest: { ...st.chest },
    overflow: { ...st.overflow }, overflowUsed: unitSum(st.overflow), overBy: Math.max(0, bagUsed-bagLimit),
    upgrades: [
      { id: 'bag', title: 'Сумка +10', price: bagPrice ?? 0, step: bagLevel+1,
        currency: 'sapphire', add: 10, limit: bagLimit, available: !bagLock, reason: bagLock, final: bagPrice === undefined },
      { id: 'chest', title: 'Сундук +25', price: 0, step: chestLevel+1, currency: 'achievement', add: 25,
        limit: chestLimit, achievement: chestNext?.[0] || null, available: !chestLock, reason: chestLock, final: !chestNext },
    ] };
}

export function homeInventory(s) {
  const e = s.free?.expansion;
  if (!chestUnlocked(e) || !inSurface(e) || !e.storage) return { ...s.inventory };
  const all = { ...s.inventory };
  for (const [k,v] of Object.entries(e.storage.chest)) all[k] = own(all,k) + v;
  return all;
}

// Для дома и чащи хозяйка берёт отовсюду: из сумки, сундука и с хранения.
// Лесные находки часто не помещаются в сумку и сразу ложатся на хранение.
export function pantry(s) {
  const all = { ...s.inventory }, st = s.free?.expansion?.storage;
  for (const box of [st?.chest, st?.overflow]) for (const [k,v] of Object.entries(box || {})) all[k] = own(all,k) + v;
  return all;
}
export function fromPantry(s, item, qty) {
  if (!safeItem(item) || !safeCount(qty) || own(pantry(s),item) < qty) return null;
  const bag = { ...s.inventory }, e = s.free?.expansion, storage = { ...e?.storage };
  let left = qty - Math.min(own(bag,item),qty);
  bag[item] = own(bag,item) - (qty-left);
  if (!left) return { inventory: bag };
  for (const name of ['chest','overflow']) {
    const box = { ...storage[name] }, n = Math.min(own(box,item),left);
    if (!n) continue;
    box[item] -= n; left -= n;
    if (!box[item]) delete box[item];
    storage[name] = box;
  }
  return { inventory: bag, free: { ...s.free, expansion: { ...e, storage } } };
}

const safeItem = key => typeof key === 'string' && /^[a-z][A-Za-z0-9]{0,31}$/.test(key) &&
  !Object.hasOwn(Object.prototype,key);
const safeCount = n => Number.isSafeInteger(n) && n >= 1;

// Use the combined inventory only for home production. Handing off a
// customer's order, gathering, and spending while away read the bag only.
export function consumeHome(s, needs) {
  const inv = homeInventory(s);
  if (Object.entries(needs).some(([k,n])=>!safeItem(k)||!safeCount(n)||own(inv,k)<n)) return null;
  let free = s.free;
  const bag = { ...s.inventory }, chest = { ...storage(s)?.chest };
  let usedChest = false;
  for (const [k,n] of Object.entries(needs)) {
    const fromBag = Math.min(own(bag,k),n);
    if (fromBag) bag[k] -= fromBag;
    if (fromBag < n) {
      usedChest = true;
      chest[k] -= n-fromBag;
      if (chest[k] === 0) delete chest[k];
    }
  }
  if (usedChest) {
    const exp = s.free.expansion;
    free = { ...s.free, expansion: { ...exp, storage: { ...exp.storage, chest } } };
  }
  return { inventory: bag, free };
}

export function applyExpansionStorage(s,a,ok,fail) {
  const e = s.free?.expansion, st = storage(s);
  if (!e || !st) return fail('Хранилище недоступно.');
  const q = storageStatus(s), { type, id, item, choice, target } = a;
  const advance = (storage, message, patch = {}) => ok('free',message,{
    free: { ...s.free, expansion: { ...e, storage } }, ...patch,
  });
  if (type === 'STORE_EXPAND') {
    const row = q.upgrades.find(u=>u.id===id);
    if (!row?.available) return fail(row?.reason || 'Такого улучшения нет.');
    if (a.step !== undefined && String(row.step)!==a.step) return fail('Вместимость уже изменилась. Проверь цену.');
    return advance({ ...st, [id==='bag'?'bagLevel':'chestLevel']:row.step },
      'Теперь помещается ' + (row.limit+row.add)+' предметов.',
      id==='bag'?{ sapphires: s.sapphires-row.price }: {});
  }
  if (!safeItem(item) || ![undefined,'one','all'].includes(choice)) return fail('Выбери предмет и количество.');
  const claim = type==='STORE_CLAIM', deposit = type==='STORE_DEPOSIT';
  if (!(claim || deposit || type==='STORE_WITHDRAW')) return fail('Действие недоступно.');
  if (!claim && (!q.available || (target!==undefined && target!=='chest')))
    return fail(q.chestReady?'Вернись к сундуку в усадьбу.':'Сундук откроется перед лесом.');
  const chest = { ...st.chest }, overflow = { ...st.overflow }, bag = { ...s.inventory };
  const from = deposit ? bag : claim ? overflow : chest;
  const to = deposit ? chest : bag;
  const have = own(from,item);
  const spare = deposit ? q.chestLimit-q.chestUsed : q.bagFree;
  if (!have) return fail('Этого предмета здесь нет.');
  if (spare < 1) return fail(deposit?'Сундук полон.':'Сумка полна. Оставь часть запасов дома.');
  const n = Math.min(spare,choice==='all'?have:1);
  from[item] = have-n;
  to[item] = own(to,item)+n;
  // Retain zero values in the bag for older systems that use numeric keys.
  if (!from[item] && from !== bag) delete from[item];
  const message = (deposit?'В сундук':'В сумку') + ': ' + n + ' ед.' +
    (n < have && choice==='all'?' Осталось: '+(have-n)+' ед.':'');
  return advance({ ...st, chest, overflow }, message, { inventory: bag });
}

function renewable(a,result) {
  // A first use of Telekinesis on the log has a one-off story reward, not
  // a resource cooldown. Keep that puzzle reachable with a full bag.
  return ['GATHER','EXP_GATHER','FREE_RESTOCK','FOX_WATER_HARVEST'].includes(a.type) ||
    (a.type==='CAST' && /^(?:resin|dust)\d+$/.test(a.target||''));
}

// Wrap both live transactions and deterministic replay. Liquid rewards in a
// full bag are held at home/reserve; a renewable resource never disappears
// or starts a cooldown if the whole pickup did not fit. Unique loot, outputs
// and storage transfers stay explicit, reload-safe and visible.
export function settleExpansionInventory(before,result,a) {
  if (!result?.ok || !before.free?.expansion?.storage || a.type.startsWith('STORE_')) return result;
  const next = result.state, e = next.free?.expansion;
  if (!e?.storage) return result;
  const limit = storageStatus(next).bagLimit;
  const deltas = Object.entries(next.inventory).map(([k,n])=>[k,n-own(before.inventory,k)]).filter(([,n])=>n>0);
  if (!deltas.length || unitSum(next.inventory) <= limit) return result;
  if (renewable(a,result)) return { ok:false, state:before, message:chestUnlocked(e)
    ? 'В сумке не хватит места. Оставь часть запасов в сундуке.'
    : 'В сумке не хватит места. Используй или продай часть запасов.' };
  const inv = { ...next.inventory };
  const chest = { ...e.storage.chest }, overflow = { ...e.storage.overflow };
  let excess = unitSum(inv)-limit, inChest = 0, inReserve = 0;
  let chestFree = chestUnlocked(e) && inSurface(e)
    ? Math.max(0, CHEST_BASE+25*e.storage.chestLevel-unitSum(chest)) : 0;
  for (const [key,added] of deltas) {
    const move = Math.min(excess,added);
    if (!move) continue;
    const c = Math.min(chestFree,move);
    const r = move-c;
    inv[key] -= move;
    if (c) chest[key] = own(chest,key)+c;
    if (r) overflow[key] = own(overflow,key)+r;
    inChest += c; inReserve += r; chestFree -= c; excess -= move;
  }
  return { ...result, message:result.message + (inChest?' · В сундук: '+inChest+' ед.':'') +
    (inReserve?' · Оставлено на хранении: '+inReserve+' ед. Забрать можно из сумки.':''),
    state:{ ...next, inventory:inv, free:{ ...next.free, expansion:{ ...e, storage:{ ...e.storage,chest,overflow } } } } };
}
