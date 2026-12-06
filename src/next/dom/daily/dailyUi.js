/**
 * src/v2/ui/daily/dailyUi.js — этап 6 «Каждый день»: Лавка Фрола (полка дня), Охота за энергию,
 * огород, закладка «Задания» в Книге (задания дня, сундук, просьбы жителей), шансы Колодца.
 */

import balanceConfig from '../../game/config.js';
import manifest from '../../../../config/assets.manifest.json';
import { gameState } from '../../game/GameState.js';
import { DAILY } from '../../game/systems/daily.js';
import { ITEM_NAMES, assetUrl, esc, fmtDur } from '../uiKit.js';
import { PLANTS, plantOfSeed } from '../../config/greenhouse.js';

/** Иконка предмета или осколков. */
export function itemIcon(id) {
  if (id.endsWith('_shards')) return assetUrl(`${id.slice(0, -7)}_icon`);
  const plant = plantOfSeed(id);   // этап 10: семя Оранжереи — значок его растения
  if (plant) return assetUrl(PLANTS[plant].icon);
  for (const k of [`icon_res_${id}`, `icon_${id}`, `icon_item_${id}`, id === 'lunar_token' ? 'icon_token_lunar' : '', id === 'coins' ? 'icon_cur_coins' : '',
    id === 'sapphires' ? 'icon_cur_sapphires' : '', id === 'moonEnergy' ? 'icon_cur_moon_energy' : '']) {
    if (k && manifest.assets[k]) return assetUrl(k);
  }
  return assetUrl('icon_res_rune_dust');
}

export function itemName(id) {
  if (id.endsWith('_shards')) return `Осколки: ${balanceConfig.units[id.slice(0, -7)]?.name || id}`;
  if (id === 'moonEnergy') return 'Лунная энергия';
  const plant = plantOfSeed(id);
  if (plant) return `Семя: ${PLANTS[plant].name}`;
  return ITEM_NAMES[id] || id;
}

function rewardChips(reward) {
  return Object.entries(reward || {}).map(([k, v]) => `<span class="v2-reward-chip"><img src="${itemIcon(k)}" alt="" />${v}</span>`).join('');
}

export function modal(title, body, extraClass = '') {
  return `
    <div class="v2-modal-backdrop v2-interactive" role="dialog" aria-label="${esc(title)}">
      <div class="v2-modal ${extraClass}">
        <div class="v2-modal-header"><span class="v2-modal-title">${esc(title)}</span>
          <button class="v2-close-btn" data-act="close-modal" aria-label="Закрыть">✕</button></div>
        <div class="v2-modal-body">${body}</div>
      </div>
    </div>`;
}

// --- Лавка Фрола ---

export function frolHtml() {
  const s = gameState.data;
  const shelf = gameState.frolShelf;
  const refreshPrice = DAILY.frol.refreshSapphires[Math.min(DAILY.frol.refreshSapphires.length - 1, gameState.daily.frolRefresh)];
  const free = gameState.ladderFree('frol');   // этап 9: первая покупка — даром, за знакомство
  const cards = shelf.map((o) => {
    const price = free ? 'Даром' : o.price.coins ? `${o.price.coins} <img src="${assetUrl('icon_cur_coins')}" alt="монет" />` : `${o.price.sapphires} <img src="${assetUrl('icon_cur_sapphires')}" alt="сапфиров" />`;
    const afford = free || ((o.price.coins || 0) <= s.coins && (o.price.sapphires || 0) <= s.sapphires);
    return `
      <div class="v2-frol-item ${o.soldOut ? 'is-sold' : ''}" data-frol-item="${o.id}">
        <img class="v2-frol-icon" src="${itemIcon(o.itemId)}" alt="" />
        <b>${esc(itemName(o.itemId))} ×${o.qty}</b>
        <span class="v2-muted">${o.bought}/${o.limit} сегодня</span>
        <button class="v2-mini-btn ${afford && !o.soldOut ? 'emerald' : ''}" data-frol-buy="${o.id}" ${o.soldOut || !afford ? 'disabled' : ''}>${o.soldOut ? 'Раскуплено' : price}</button>
      </div>`;
  }).join('');
  return modal(DAILY.frol.title, `
    <div class="v2-prep-cat"><img src="${assetUrl('portrait_frol')}" alt="" /><span>${free
      ? 'Фрол: «Первое — даром, за знакомство. Выбирай что душе угодно!»'
      : 'Фрол: «Лодка пришла! Что на полке — то и бери. Завтра будет другое».'}</span></div>
    <div class="v2-frol-shelf">${cards}</div>
    <button class="v2-mini-btn" data-act="frol-refresh" ${s.sapphires >= refreshPrice ? '' : 'disabled'}>Новая полка — ${refreshPrice} сапфиров</button>
    <div class="v2-muted">Лесных фамильяров дают Охота и просьбы бесплатно; лавочных и мифических — только Лавка и Колодец.</div>`, 'v2-frol');
}

// --- Охота ---

export function huntHtml() {
  const s = gameState.data;
  gameState.tickClock();
  const glades = Object.keys(DAILY.hunt.glades).filter((g) => s.worldState.masteredGlades.includes(g));
  const free = gameState.ladderFree('hunt');   // этап 9: первая охота — за счёт Горана
  const rows = glades.map((gid) => {
    const info = gameState.huntInfo(gid);
    const can = free || s.moonEnergy >= info.cost;
    const name = balanceConfig.worldAndEnergy.glades.find((x) => x.id === gid)?.name || gid;
    const targets = Object.entries(DAILY.hunt.targets).map(([t, d]) => `
      <div class="v2-hunt-target">
        <img src="${assetUrl(d.icon)}" alt="" /><span>${esc(d.label)}</span>
        <button class="v2-mini-btn accent" data-hunt="${gid}:${t}" ${can ? '' : 'disabled'}>${free ? 'Бой даром' : 'Бой'}</button>
        ${info.quick ? `<button class="v2-mini-btn emerald" data-hunt-quick="${gid}:${t}" ${can ? '' : 'disabled'}>Быстро</button>` : ''}
      </div>`).join('');
    return `
      <div class="v2-card" data-hunt-glade="${gid}">
        <div class="v2-row"><b>${esc(name)}</b><span class="v2-tag-chip">ур. ${info.level} · нужно ~${info.recommended}</span></div>
        ${targets}
      </div>`;
  }).join('');
  const goran = free ? 'Первая охота — за мой счёт. Выбирай, за чем идём: травы, друзья или пыль для рангов.'
    : s.moonEnergy >= DAILY.hunt.energyCost ? 'Кошмары снова на опушке. За чем пойдём сегодня?'
      : 'Энергии маловато. Поспи — сон подольёт, и задания дня тоже.';
  return modal('Охота', `
    <div class="v2-prep-cat" data-hunt-goran><img src="${assetUrl('portrait_goran')}" alt="" /><span>Горан: «${esc(goran)}»</span></div>
    <div class="v2-row"><span>Лунная энергия: <b>${s.moonEnergy}</b> / ${gameState.maxMoonEnergy}</span><span class="v2-muted">${free ? 'первая — даром' : `бой — ${DAILY.hunt.energyCost} ⚡`}</span></div>
    ${rows || '<div class="v2-muted">Охота открывается на пробуждённых полянах.</div>'}
    <div class="v2-muted">Энергия тратится только на Охоту. Сюжет, обход полян и Башня — без энергии.</div>`, 'v2-hunt');
}

// --- Огород ---

export function gardenHtml(ui) {
  const now = Date.now();
  const beds = gameState.gardenBeds(now);
  const seeds = gameState.garden.seeds;
  const cards = beds.map((b) => {
    if (b.empty) {
      const opts = seeds.length
        ? seeds.map((h) => `<button class="v2-seed" data-plant="${b.idx}:${h}" aria-label="Посадить ${esc(itemName(h))}"><img src="${itemIcon(h)}" alt="" /></button>`).join('')
        : '<span class="v2-muted">Семена — с первой собранной травы</span>';
      return `<div class="v2-bed is-empty" data-bed="${b.idx}"><b>Грядка ${b.idx + 1}</b><div class="v2-seeds">${opts}</div></div>`;
    }
    return `
      <div class="v2-bed ${b.ripe ? 'is-ripe' : 'is-growing'}" data-bed="${b.idx}">
        <img src="${itemIcon(b.herb)}" alt="" />
        <b>${esc(itemName(b.herb))}</b>
        ${b.ripe ? `<button class="v2-mini-btn emerald" data-harvest-bed="${b.idx}">Собрать ×${b.yield}</button>` : `<span class="v2-muted">${fmtDur((b.readyAt - now) / 1000)}</span>`}
      </div>`;
  }).join('');
  return modal('Огород', `<div class="v2-beds">${cards}</div><div class="v2-muted">Грядок: ${beds.length}. Новая — за каждую пробуждённую поляну.</div>`, 'v2-garden');
}

// --- Закладка «Задания» в Книге ---

export function tasksHtml() {
  const tasks = gameState.dailyTasks;
  const dd = gameState.daily;
  const allClaimed = tasks.every((t) => t.claimed);
  const rows = tasks.map((t) => `
    <div class="v2-task ${t.claimed ? 'is-claimed' : t.done ? 'is-done' : ''}" data-task="${t.id}">
      <div><b>${esc(t.label)}</b> <span class="v2-muted">${t.have}/${t.need}</span>
        <div class="v2-progress-track"><div class="v2-progress-fill" style="width:${Math.round((t.have / t.need) * 100)}%"></div></div></div>
      <div class="v2-task-reward">${rewardChips(t.reward)}</div>
      ${t.claimed ? '<span class="v2-muted">✓</span>' : `<button class="v2-mini-btn ${t.done ? 'emerald' : ''}" data-claim-task="${t.id}" ${t.done ? '' : 'disabled'}>Забрать</button>`}
    </div>`).join('');
  const reqs = gameState.dailyRequests.map((r) => `
    <div class="v2-request ${r.done ? 'is-done' : ''}" data-request="${r.id}">
      <img src="${assetUrl(r.portrait)}" alt="" />
      <div><b>${esc(r.who)}</b><div class="v2-muted">${esc(r.text)}</div>
        <div class="v2-task-reward">${Object.entries(r.need).map(([k, q]) => `<span class="v2-reward-chip ${gameState.itemQty(k) >= q ? '' : 'is-short'}"><img src="${itemIcon(k)}" alt="" />${gameState.itemQty(k)}/${q}</span>`).join('')} → ${rewardChips(r.reward)}</div></div>
      ${r.done ? '<span class="v2-muted">✓</span>' : `<button class="v2-mini-btn ${r.can ? 'emerald' : ''}" data-fulfill="${r.id}" ${r.can ? '' : 'disabled'}>Отдать</button>`}
    </div>`).join('');
  // этап 9: доска во дворе — это доска просьб: просьбы жителей сверху, задания дня под ними
  return `
    <div class="v2-card"><b>Просьбы жителей</b>${reqs}</div>
    <div class="v2-card"><b>Задания дня</b>${rows}
      <div class="v2-row"><span>Сундук за все задания: ${rewardChips(DAILY.tasks.chest)}</span>
        <button class="v2-mini-btn ${allClaimed && !dd.chestClaimed ? 'accent' : ''}" data-act="claim-daily-chest" ${allClaimed && !dd.chestClaimed ? '' : 'disabled'}>${dd.chestClaimed ? 'Открыт' : 'Открыть'}</button></div>
    </div>`;
}

// --- Шансы Колодца на экране призыва (16.9) ---

const ODDS_LABEL = {
  base_familiar_full: 'Фамильяр целиком (20 осколков)',
  base_familiar_shards: '5 осколков фамильяра',
  treat: 'Лакомство',
  resource_bundle: 'Рунная пыль ×5',
  combat_potion: 'Боевое зелье',
};

export function wellOddsHtml() {
  const odds = gameState.wellOdds;
  return `
    <div class="v2-card v2-well-odds" data-well-odds>
      <b>Шансы Колодца</b>
      ${odds.map((o) => `<div class="v2-row"><span>${esc(ODDS_LABEL[o.kind] || o.kind)}</span><b>${o.pct}%</b></div>`).join('')}
      <div class="v2-muted">Гарантия: каждые ${balanceConfig.altars.lunar.pityInterval} призывов — фамильяр целиком. До гарантии: <b>${gameState.wellPityLeft}</b>.</div>
    </div>`;
}

export function bindDailyUi(ui) {
  const r = (fn) => (el) => el.addEventListener('click', () => { fn(el); ui.playClick?.(); ui.render(); });
  ui.root.querySelectorAll('[data-frol-buy]').forEach(r((el) => {
    const res = gameState.act('frol_buy', { offerId: el.dataset.frolBuy });
    if (res.ok) ui.showToast(`${res.free ? 'Подарок Фрола: ' : ''}${itemName(res.itemId)} ×${res.qty}`);
  }));
  ui.root.querySelector('[data-act="frol-refresh"]') && r(() => gameState.act('frol_refresh'))(ui.root.querySelector('[data-act="frol-refresh"]'));
  ui.root.querySelectorAll('[data-hunt]').forEach((el) => el.addEventListener('click', () => {
    const [gladeId, target] = el.dataset.hunt.split(':');
    if (!gameState.canHunt(gladeId, target).ok) return;
    ui.closeModal();
    ui.worldCtx?.onStartCombat?.(gameState.huntMeta(gladeId, target));
  }));
  ui.root.querySelectorAll('[data-hunt-quick]').forEach(r((el) => {
    const [gladeId, target] = el.dataset.huntQuick.split(':');
    const res = gameState.act('quick_hunt', { gladeId, target });
    if (res.ok) ui.showToast(`Быстрая охота: ${Object.entries(res.rewards).map(([k, v]) => `${itemName(k)} ×${v}`).join(', ')}`);
  }));
  ui.root.querySelectorAll('[data-plant]').forEach(r((el) => {
    const [bed, herb] = el.dataset.plant.split(':');
    gameState.act('garden_plant', { bed: Number(bed), herb });
  }));
  ui.root.querySelectorAll('[data-harvest-bed]').forEach(r((el) => gameState.act('garden_harvest', { bed: Number(el.dataset.harvestBed) })));
  ui.root.querySelectorAll('[data-claim-task]').forEach(r((el) => gameState.act('claim_daily_task', { taskId: el.dataset.claimTask })));
  ui.root.querySelector('[data-act="claim-daily-chest"]') && r(() => gameState.act('claim_daily_chest'))(ui.root.querySelector('[data-act="claim-daily-chest"]'));
  ui.root.querySelectorAll('[data-fulfill]').forEach(r((el) => gameState.act('fulfill_request', { requestId: el.dataset.fulfill })));
}
