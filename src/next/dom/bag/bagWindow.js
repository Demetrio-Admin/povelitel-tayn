/**
 * src/next/dom/bag/bagWindow.js — окно «Сумка» новой версии (этап 5; дизайн объединённой игры, разделы 12 и 13).
 *
 * Закладки: «Сумка» (место, кошелёк из шести валют, вещи по группам), «Сундук» (только дома), «Трофеи».
 * Вещь — касанием: что это, сколько, где пригодится; «Выпить» (зелья маны мира), «В сундук» (дома), «Выбросить».
 * Все изменения — действиями хранилища (gameState.act), выпить зелье — действием мира (worldCtx.drink).
 */
import { gameState } from '../../game/GameState.js';
import { BAG_GROUPS, CHEST_RULES, TROPHIES, itemInfo } from '../../config/items.js';
import { POTIONS } from '../../config/resources.js';
import { TROPHY_TIERS, trophyTier } from '../../config/hub.js';
import { assetUrl, esc } from '../uiKit.js';

const TABS = [['bag', 'Сумка'], ['chest', 'Сундук'], ['trophies', 'Трофеи']];
const fmt = (n) => Number(n || 0).toLocaleString('ru-RU');
const icon = (key, cls = '') => `<img class="${cls}" src="${assetUrl(key) || assetUrl('icon_shard')}" alt="" />`;
const canDrink = (id) => POTIONS[id]?.outside && POTIONS[id]?.effect?.type === 'mana';
const atHome = (ui) => !!ui.worldCtx?.atHome?.();

const FAIL = {
  sapphires: (r) => `Не хватает сапфиров: нужно ${r.need}, у тебя ${r.have}.`,
  max: () => 'Сумка уже самая большая.',
  missing: () => 'Столько уже нет.',
  chest_full: (r) => (r.room ? `В сундуке осталось ${r.room} мест.` : 'Сундук полон. Его расширяют трофеи стражей.'),
  bag_full: (r) => (r.room ? `В сумке осталось ${r.room} мест.` : 'Сумка полна.'),
  empty: () => 'Раскладывать нечего: зелья в дорогу остаются в сумке.',
};
const failText = (r) => (FAIL[r?.reason] ? FAIL[r.reason](r) : 'Не получилось. Попробуй ещё раз.');

function walletHtml(ui) {
  const w = gameState.wallet();
  const sel = w.find((c) => c.id === ui.bagWallet);
  return `
    <div class="nx-wallet" role="list" aria-label="Кошелёк">
      ${w.map((c) => `
        <button class="nx-coin ${c.id === ui.bagWallet ? 'active' : ''}" data-bag-wallet="${c.id}" role="listitem" aria-label="${esc(c.name)}: ${c.value}">
          ${icon(c.icon)}<b>${fmt(c.value)}</b><span>${esc(c.short || c.name)}</span>
        </button>`).join('')}
    </div>
    ${sel ? `<div class="v2-card nx-coin-card"><b>${esc(sel.name)}${sel.bag ? ' · лежит в сумке' : ' · места не занимает'}</b>
      <div><i>Откуда:</i> ${esc(sel.from)}.</div><div><i>На что:</i> ${esc(sel.for)}.</div></div>` : ''}`;
}

function capacityHtml() {
  const b = gameState.bagView();
  const pct = Math.min(100, Math.round((b.used / Math.max(1, b.capacity)) * 100));
  return `
    <div class="v2-card nx-cap ${b.full ? 'is-full' : ''}">
      <div class="v2-row"><b>Место: ${fmt(b.used)} / ${fmt(b.capacity)}</b>${b.full ? '<span class="nx-cap-full">Сумка полна</span>' : `<span class="v2-muted">свободно ${fmt(b.free)}</span>`}</div>
      <div class="nx-cap-bar"><i style="width:${pct}%"></i></div>
      <div class="v2-muted">${b.full
        ? 'Подобрать ничего нельзя, а награды за бои сверх места пропадут. Разложи вещи в сундук дома или выброси лишнее.'
        : `Ещё +${b.nextLevelGain} мест на уровне ${b.nextLevel}. Валюта, сюжетные вещи и трофеи места не занимают.`}</div>
      ${b.canBuy ? `<button class="v2-btn nx-cap-buy" data-bag-expand>+${b.buyStep} мест — ${b.buyPrice} ${icon('icon_cur_sapphires', 'nx-inline')}</button>` : ''}

    </div>`;
}

function tile(it, where, ui) {
  const sel = ui.bagSel?.id === it.id && ui.bagSel?.where === where;
  return `<button class="nx-tile ${sel ? 'active' : ''}" data-bag-item="${esc(it.id)}" data-bag-where="${where}" aria-label="${esc(it.name)}: ${it.qty}">
    ${icon(it.icon)}<b>${fmt(it.qty)}</b><span>${esc(it.name)}</span></button>`;
}

function itemPanel(ui) {
  const sel = ui.bagSel;
  if (!sel) return '';
  const it = itemInfo(sel.id);
  const have = sel.where === 'chest' ? (gameState.data.chest?.[sel.id] || 0) : gameState.bagQty(sel.id);
  if (!have) { ui.bagSel = null; return ''; }
  const qty = Math.max(1, Math.min(ui.bagQty || 1, have));
  ui.bagQty = qty;
  const home = atHome(ui);
  const acts = sel.where === 'chest'
    ? [`<button class="v2-btn emerald" data-bag-do="take">В сумку ×${qty}</button>`]
    : [
      canDrink(sel.id) ? '<button class="v2-btn emerald" data-bag-do="drink">Выпить</button>' : '',
      home ? `<button class="v2-btn" data-bag-do="put">В сундук ×${qty}</button>` : '',
      `<button class="v2-btn nx-danger" data-bag-do="discard">Выбросить ×${qty}</button>`,
    ];
  return `
    <div class="v2-card nx-item" data-bag-panel>
      <div class="nx-item-head">${icon(it.icon)}<div><b>${esc(it.name)}</b><span>${sel.where === 'chest' ? 'в сундуке' : 'в сумке'}: ${fmt(have)}</span></div>
        <button class="v2-close-btn nx-item-close" data-bag-unselect aria-label="Закрыть">✕</button></div>
      ${it.hint ? `<div class="nx-item-hint">${esc(it.hint)}</div>` : ''}
      ${have > 1 ? `<div class="nx-qty"><button class="v2-mini-btn" data-bag-qty="-1" aria-label="Меньше">−</button><b>${qty}</b>
        <button class="v2-mini-btn" data-bag-qty="1" aria-label="Больше">+</button><button class="v2-mini-btn" data-bag-qty="all">Все (${have})</button></div>` : ''}
      <div class="nx-item-acts">${acts.join('')}</div>
    </div>`;
}

function bagPage(ui) {
  const items = gameState.bagItems();
  const story = gameState.storyItems();
  const home = atHome(ui);
  const groups = BAG_GROUPS.map((g) => ({ ...g, items: items.filter((it) => it.kind === g.kind).sort((a, b) => b.qty - a.qty) })).filter((g) => g.items.length);
  return `
    ${gameState.bagView().full ? capacityHtml() : ''}
    ${walletHtml(ui)}
    ${home ? '<button class="v2-btn gold nx-put-all" data-bag-put-all>Разложить всё в сундук</button>' : ''}
    ${itemPanel(ui)}
    ${groups.length ? groups.map((g) => `
      <section class="nx-group"><h3>${esc(g.title)}</h3><div class="nx-grid">${g.items.map((it) => tile(it, 'bag', ui)).join('')}</div></section>`).join('')
    : '<div class="v2-card nx-empty">Сумка пуста. Травы растут у тропы, а кошмары роняют добычу.</div>'}
    ${story.length ? `<section class="nx-group"><h3>Сюжетные вещи · места не занимают</h3><div class="nx-grid">${story.map((it) => `
      <div class="nx-tile is-story">${icon(it.icon)}<b>${fmt(it.qty)}</b><span>${esc(it.name)}</span></div>`).join('')}</div></section>` : ''}
    ${gameState.bagView().full ? '' : capacityHtml()}`;
}

function chestPage(ui) {
  if (!atHome(ui)) {
    return `<div class="v2-card nx-empty">${icon('icon_bag', 'nx-empty-ico')}<b>Сундук стоит дома.</b>
      <span>Вернись в Хижину (Карта → «Домой») — там можно разложить вещи и забрать нужное. Котёл берёт из сумки и сундука сразу.</span></div>`;
  }
  const cap = gameState.chestCapacity(), used = gameState.chestUsed();
  const items = gameState.chestItems().sort((a, b) => b.qty - a.qty);
  return `
    <div class="v2-card nx-cap">
      <div class="v2-row"><b>Сундук: ${fmt(used)} / ${fmt(cap)}</b><span class="v2-muted">свободно ${fmt(Math.max(0, cap - used))}</span></div>
      <div class="nx-cap-bar is-chest"><i style="width:${Math.min(100, Math.round((used / Math.max(1, cap)) * 100))}%"></i></div>
      <div class="v2-muted">${CHEST_RULES.base} мест с начала; растёт только от трофеев — за каждого стража +20. Котёл берёт и отсюда.</div>
    </div>
    <button class="v2-btn gold nx-put-all" data-bag-put-all>Разложить всё в сундук</button>
    ${itemPanel(ui)}
    ${items.length ? `<div class="nx-grid">${items.map((it) => tile(it, 'chest', ui)).join('')}</div>`
    : '<div class="v2-card nx-empty">В сундуке пусто. «Разложить всё в сундук» освободит сумку — зелья в дорогу останутся с тобой.</div>'}`;
}

function trophiesPage() {
  const list = gameState.trophyList();
  const bonus = list.reduce((n, t) => n + (TROPHIES[t.id]?.chest || 0), 0);
  // этап 6: трофеи стоят на полке в Хижине — полочка над печью, потом стеллаж, потом стена трофеев
  const tier = trophyTier(list.length);
  const next = TROPHY_TIERS.find((t) => t.min > list.length);
  return `
    <div class="v2-card nx-cat-line">${icon(list.length ? 'portrait_cat_keeper_proud' : 'portrait_cat_keeper')}<p><b>Варфоломей:</b> ${list.length
      ? `Полка растёт, мур. И сундук с ней: уже +${bonus} мест.`
      : 'Полка пустая. Победи стража — его трофей встанет сюда, а сундук станет больше.'}</p></div>
    ${list.length ? `<div class="v2-muted nx-shelf-line">Дома: <span class="nx-shelf-tier">${esc(tier.name)}</span>${next ? ` · с ${next.min}-м трофеем — ${esc(next.name.toLowerCase())}` : ''}</div>` : ''}
    ${list.map((t) => `
      <div class="v2-card nx-trophy">${icon(t.icon)}<div><b>${esc(t.name)}</b><span>${esc(t.from)}</span></div><em>+${t.chest} мест</em></div>`).join('')}`;
}

const PAGES = { bag: bagPage, chest: chestPage, trophies: trophiesPage };

export function bagWindowHtml(ui) {
  if (!PAGES[ui.bagTab]) ui.bagTab = 'bag';
  const b = gameState.bagView();
  return `
    <div class="v2-modal-backdrop v2-interactive v2-book-backdrop" role="dialog" aria-modal="true" aria-label="Сумка">
      <div class="v2-book nx-bag" data-bag-tab="${ui.bagTab}">
        <div class="v2-book-head">
          ${icon('icon_bag', 'v2-book-portrait nx-bag-ico')}
          <div class="v2-book-title"><b>Сумка</b><span>${fmt(b.used)} / ${fmt(b.capacity)} мест · ${fmt(gameState.data.coins)} монет</span></div>
          <button class="v2-close-btn" data-act="close-modal" aria-label="Закрыть">✕</button>
        </div>
        <nav class="nx-bag-tabs" aria-label="Разделы">
          ${TABS.map(([id, label]) => `<button class="nx-bag-tab ${id === ui.bagTab ? 'active' : ''}" data-bag-page="${id}">${label}${id === 'trophies' && gameState.data.trophies?.length ? ` · ${gameState.data.trophies.length}` : ''}</button>`).join('')}
        </nav>
        <div class="v2-book-page nx-bag-page">${PAGES[ui.bagTab](ui)}</div>
      </div>
    </div>`;
}

export function bindBagWindow(ui) {
  const root = ui.root;
  const rerender = () => ui.render();
  const done = (r, okText) => {
    if (r?.ok) { ui.playClick?.(); if (okText) ui.showToast(okText); }
    else ui.showToast(failText(r));
    rerender();
  };
  root.querySelectorAll('[data-bag-page]').forEach((el) => el.addEventListener('click', () => {
    ui.bagTab = el.dataset.bagPage; ui.bagSel = null; ui.bagWallet = null; ui.playClick?.(); rerender();
  }));
  root.querySelectorAll('[data-bag-wallet]').forEach((el) => el.addEventListener('click', () => {
    ui.bagWallet = ui.bagWallet === el.dataset.bagWallet ? null : el.dataset.bagWallet; ui.playClick?.(); rerender();
  }));
  root.querySelectorAll('[data-bag-item]').forEach((el) => el.addEventListener('click', () => {
    const same = ui.bagSel?.id === el.dataset.bagItem && ui.bagSel?.where === el.dataset.bagWhere;
    ui.bagSel = same ? null : { id: el.dataset.bagItem, where: el.dataset.bagWhere };
    ui.bagQty = 1; ui.playClick?.(); rerender();
    if (!same) root.querySelector('[data-bag-panel]')?.scrollIntoView?.({ block: 'nearest' });
  }));
  root.querySelector('[data-bag-unselect]')?.addEventListener('click', () => { ui.bagSel = null; rerender(); });
  root.querySelectorAll('[data-bag-qty]').forEach((el) => el.addEventListener('click', () => {
    const sel = ui.bagSel;
    const have = sel?.where === 'chest' ? (gameState.data.chest?.[sel.id] || 0) : gameState.bagQty(sel?.id);
    const v = el.dataset.bagQty;
    ui.bagQty = v === 'all' ? have : Math.max(1, Math.min(have, (ui.bagQty || 1) + Number(v)));
    rerender();
  }));
  root.querySelectorAll('[data-bag-do]').forEach((el) => el.addEventListener('click', async () => {
    const sel = ui.bagSel;
    if (!sel) return;
    const qty = ui.bagQty || 1;
    const name = itemInfo(sel.id).name;
    const what = el.dataset.bagDo;
    if (what === 'discard') {
      if (!ui.bagConfirm || ui.bagConfirm !== `${sel.id}:${qty}`) {   // второе касание подтверждает
        ui.bagConfirm = `${sel.id}:${qty}`;
        el.textContent = `Точно выбросить ×${qty}?`;
        el.classList.add('is-confirm');
        return;
      }
      ui.bagConfirm = null;
      done(gameState.act('bag_discard', { itemId: sel.id, qty }), `Выброшено: ${name} ×${qty}`);
    } else if (what === 'put') done(gameState.act('chest_put', { itemId: sel.id, qty }), `В сундуке: ${name} ×${qty}`);
    else if (what === 'take') done(gameState.act('chest_take', { itemId: sel.id, qty }), `В сумке: ${name} ×${qty}`);
    else if (what === 'drink') {
      const r = await ui.worldCtx?.drink?.(sel.id);
      if (r?.text) ui.showToast(r.text);
      rerender();
    }
  }));
  root.querySelector('[data-bag-expand]')?.addEventListener('click', () => {
    const b = gameState.bagView();
    done(gameState.act('bag_expand'), `Сумка выросла: ${b.capacity + b.buyStep} мест`);
  });
  root.querySelectorAll('[data-bag-put-all]').forEach((el) => el.addEventListener('click', () => {
    const r = gameState.act('chest_put_all');
    done(r, r?.ok ? `В сундук: ${r.moved} шт.${r.left ? ` Не влезло: ${r.left}.` : ''}` : null);
  }));
}
