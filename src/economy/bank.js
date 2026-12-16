// Local playtest only. The ledger contains a pack ID, never a trusted amount.
// Keep historical IDs immutable: if a bundle changes, issue a new ID.
export const TEST_PACKS = Object.freeze([
  [50, 0], [100, 0], [250, 25], [500, 75], [1000, 200],
].map(([nominal, bonus]) => Object.freeze({
  id: String(nominal), nominal, bonus, amount: nominal + bonus,
})));

const maxTestBalance = 999999;
export function bankReady(s) {
  return s.stage === 'free' && !!s.free?.adventure && !!s.free.expansion?.economy;
}
const fits = (s, pack) => Number.isSafeInteger(s.sapphires) && s.sapphires >= 0
  && s.sapphires <= maxTestBalance - pack.amount;

export function creditTestPack(s, id, ok, fail) {
  if (!bankReady(s)) return fail('Банк откроется после спасения малиновки.');
  const pack = TEST_PACKS.find(p => p.id === id);
  if (!pack) return fail('Нет такого тестового набора.');
  if (!fits(s, pack)) return fail('Лимит пополнения: 999 999 сапфиров на балансе.');
  return ok('free', '+' + pack.amount + ' сапфиров. Без оплаты.', { sapphires: s.sapphires + pack.amount });
}

const gem = '<img src="./assets/sprites/icon_sapphire.webp" alt="">';

export function bankMarkup(s, returnData) {
  if (!bankReady(s)) return '';
  const row = pack => {
    const { id, nominal, bonus, amount } = pack;
    const label = 'Получить ' + amount + ' сапфиров' + (bonus ? ', включая бонус ' + bonus : '')
      + '. Номинал ' + nominal + ' ₽. В тесте 0 ₽.';
    return `<button type="button" class="bank-pack" data-action="bank-${id}" aria-label="${label}" ${fits(s, pack) ? '' : 'disabled'}>
      <span class="bank-stone">${gem}</span>
      <span class="bank-offer"><strong>+${amount} сапфиров</strong>
        <span>Номинал ${nominal} ₽${bonus ? ` · <b>бонус +${bonus}</b>` : ''}</span></span>
      <span class="bank-take">Получить<span>0 ₽</span></span>
    </button>`;
  };
  return `<section class="test-bank" aria-label="Тестовое пополнение">
    <div class="bank-top">
      <span>Баланс ${gem} <b data-bank-balance>${s.sapphires}</b></span>
      <button type="button" data-action="${returnData?.category ? 'bank-back' : 'homestead'}">К улучшениям ›</button>
    </div>
    <div class="bank-status" data-bank-status role="status" aria-live="polite">Цены условные. Списаний нет.</div>
    <div class="bank-list">${TEST_PACKS.map(row).join('')}</div>
    ${!fits(s, TEST_PACKS.at(-1)) ? '<small>Набор доступен, если на счету будет не больше 999 999 сапфиров.</small>' : ''}
  </section>`;
}
