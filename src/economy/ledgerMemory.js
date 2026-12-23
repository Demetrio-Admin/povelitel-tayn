// Память журнала. Когда проверенная часть журнала свёрнута в снимок, правила
// всё ещё спрашивают о прошлом: когда началось расширение, был ли первый настой
// из камыша, что продано за смену. Здесь остаются только эти записи; всё
// остальное уже учтено в самом состоянии. Новое правило, которое читает
// s.history, обязано добавить сюда нужное событие и случай в тест памяти.
import { TRADE_TERMS } from './lateEconomy.js';

const { shift } = TRADE_TERMS;
const MARKERS = new Set(['owl', 'tree-heart', 'road-seal']);
const ONCE = new Set(['FREE_START', 'EXPANSION_START', 'TRADE_OPEN']);
// Лавка при открытии считает ручные варки и урожаи, потом не возвращается к ним.
const BEFORE_SHOP = new Set(['FREE_BREW', 'COLLECT', 'PLANT', 'HARVEST', 'ECON_PLANT', 'ECON_HARVEST']);
const SPECIAL = /^job-(?:ROOTLACQUER|REEDWAX)-\d+$/;

export function rememberLedger(s) {
  const keep = new Set([0]), seen = new Set(), open = !!s.free?.expansion?.trade;
  let brew = -1, wax = false, potted = false, waxed = false;
  const once = (i, key) => { if (!seen.has(key)) { seen.add(key); keep.add(i); } };
  s.history.forEach((e, i) => {
    if (ONCE.has(e.type)) once(i, e.type);
    else if (e.type === 'EXP_PUZZLE' && MARKERS.has(e.id)) once(i, e.id);
    else if (!open && BEFORE_SHOP.has(e.type)) keep.add(i);
    else if (e.type === 'FREE_SELL' && SPECIAL.test(e.orderId) && e.now >= s.now - 2 * shift) keep.add(i);
    if (e.type === 'FREE_BREW') { once(i, e.type); brew = i; wax = e.kind === 'REEDWAX'; }
    if (e.type === 'COLLECT') {
      if (!potted && e.orderId?.startsWith('pot-')) { potted = true; keep.add(i); }
      if (wax && !waxed) { waxed = true; keep.add(brew); keep.add(i); }
    }
  });
  if (brew >= 0) keep.add(brew); // партия может ещё стоять в котле
  return s.history.filter((_, i) => keep.has(i));
}
