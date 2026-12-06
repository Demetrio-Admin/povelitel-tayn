/**
 * src/v2/ui/growth/growthUi.js — этап 7 «Рост без сюжета»: Башня снов на 100 этажей (вехи, дневник
 * Ткача, Лавка знаков), глубина сна I–V на карте края, Разломы сна, профиль и рейтинг
 * «Сильнейшие ведьмы края» в Книге.
 */

import balanceConfig from '../../game/config.js';
import { calcTowerTargetPower } from '../../../../engine/combatSim.js';
import { gameState } from '../../game/GameState.js';
import { GROWTH } from '../../game/systems/growth.js';
import { itemIcon, itemName } from '../daily/dailyUi.js';
import { ITEM_NAMES, assetUrl, esc } from '../uiKit.js';

const chips = (reward) => Object.entries(reward || {})
  .map(([k, v]) => `<span class="v2-reward-chip"><img src="${itemIcon(k)}" alt="" />${v}</span>`).join('');

// --- Башня снов ---

export function towerHtml() {
  const s = gameState.data;
  const max = gameState.towerMaxFloor;
  const next = Math.min(max, s.maxTowerFloor + 1);
  const done = s.maxTowerFloor >= max;
  // Окно этажей: 2 пройденных, текущий и 7 впереди
  const from = Math.max(1, next - 2);
  const floors = [];
  for (let f = from; f <= Math.min(max, from + 9); f++) floors.push(f);
  const rows = floors.map((f) => {
    const ms = gameState.towerMilestone(f);
    const boss = f % (balanceConfig.tower.bossEvery || 5) === 0;
    const cleared = f <= s.maxTowerFloor;
    return `
      <div class="v2-floor ${cleared ? 'is-cleared' : ''} ${f === next && !done ? 'is-next' : ''} ${boss ? 'is-boss' : ''}" data-floor-row="${f}">
        <span class="v2-floor-n">${f}</span>
        <div class="v2-floor-info">
          <b>${boss ? 'Босс этажа' : 'Кошмары со свойствами'}</b>
          ${ms ? `<div class="v2-task-reward">${chips(ms.reward)}${ms.special ? `<span class="v2-tag-chip">${esc(ms.special.label)}</span>` : ''}</div>` : ''}
        </div>
        <button class="v2-mini-btn ${f === next && !done ? 'emerald' : cleared ? '' : ''}" data-tower-floor="${f}" ${f <= next ? '' : 'disabled'}>
          ${cleared ? 'Повторить' : f === next ? 'В бой' : `~${calcTowerTargetPower(balanceConfig, f + (balanceConfig.tower.floorLevelBonus || 0))}`}
        </button>
      </div>`;
  }).join('');
  const diary = gameState.weaverDiary;
  const unread = diary.filter((p) => p.open && !p.read).length;
  const shop = gameState.towerShop.map((o) => `
    <div class="v2-frol-item ${o.soldOut || o.locked ? 'is-sold' : ''}">
      <img class="v2-frol-icon" src="${itemIcon(o.itemId)}" alt="" />
      <b>${esc(itemName(o.itemId))} ×${o.qty}</b>
      <span class="v2-muted">${o.locked ? `с ${o.minFloor} этажа` : `${o.bought}/${o.limit} сегодня`}</span>
      <button class="v2-mini-btn" data-tower-shop="${o.id}" ${o.soldOut || o.locked || gameState.itemQty('tower_sign') < o.price ? 'disabled' : ''}>${o.price} <img src="${itemIcon('tower_sign')}" alt="знаков" /></button>
    </div>`).join('');
  return `
    <div class="v2-card">
      <div class="v2-row"><b>Пройдено: ${s.maxTowerFloor} / ${max}</b><span class="v2-tag-chip">Мощь отряда ${gameState.squadPower}</span></div>
      <div class="v2-progress-track"><div class="v2-progress-fill" style="width:${Math.round((s.maxTowerFloor / max) * 100)}%"></div></div>
      <div class="v2-muted">Каждый 5-й этаж — босс и веха. Босс идёт в «Лучшую победу».</div>
    </div>
    <div class="v2-floors">${rows}</div>
    <div class="v2-card" data-weaver-diary>
      <div class="v2-row"><b>Дневник Ткача</b>${unread ? `<span class="v2-tag-chip">новых: ${unread}</span>` : ''}</div>
      <div class="v2-diary-pages">${diary.map((p) => `
        <button class="v2-diary-page ${p.open ? '' : 'is-locked'} ${p.open && !p.read ? 'is-new' : ''}" data-diary="${p.floor}" ${p.open ? '' : 'disabled'} title="${esc(p.open ? p.title : `Этаж ${p.floor}`)}">${p.open ? esc(p.title.split('.')[0].replace('Страница ', '')) : p.floor}</button>`).join('')}</div>
    </div>
    <div class="v2-card">
      <div class="v2-row"><b>Лавка знаков Башни</b><span class="v2-reward-chip"><img src="${itemIcon('tower_sign')}" alt="" />${gameState.itemQty('tower_sign')}</span></div>
      <div class="v2-frol-shelf">${shop}</div>
    </div>`;
}

export function diaryHtml(floor) {
  const p = gameState.weaverDiary.find((x) => x.floor === floor);
  if (!p) return '';
  return `
    <div class="v2-modal-backdrop v2-interactive v2-diary" role="dialog" aria-label="${esc(p.title)}">
      <div class="v2-recipe-page v2-diary-sheet">
        <img src="${assetUrl('ui_weaver_diary_page')}" alt="" class="v2-diary-art" />
        <b>${esc(p.title)}</b>
        <p>${esc(p.text)}</p>
        <span class="v2-muted">Этаж ${p.floor}</span>
        <button class="v2-btn" data-act="close-modal">Закрыть</button>
      </div>
    </div>`;
}

// --- Глубина сна на карте края ---

export function depthRowHtml(gladeId, { leader = true } = {}) {
  if (!gameState.depthOpen(gladeId)) return '';
  const st = gameState.depthState(gladeId);
  const D = GROWTH.depth;
  const btns = D.names.map((n, i) => {
    const d = i + 1;
    return `<button class="v2-depth-btn ${d === st.current ? 'active' : ''}" data-depth="${gladeId}:${d}" ${d <= st.unlocked ? '' : 'disabled'} aria-label="Глубина ${n}">${n}</button>`;
  }).join('');
  const lead = gameState.leaderLevel(gladeId);
  return `
    <div class="v2-depth" data-depth-glade="${gladeId}">
      <span class="v2-muted">Глубина сна</span>${btns}
      ${leader ? `<button class="v2-mini-btn accent" data-leader="${gladeId}">Вожак ур. ${lead}</button>` : ''}
    </div>
    <div class="v2-muted">Кошмары +${gameState.depthLevelBonus(gladeId)} ур., добыча ×${gameState.depthLootMult(gladeId)}${st.unlocked < D.steps ? ' · победа над вожаком открывает следующую' : ''}</div>`;
}

// --- Разломы сна ---

export function riftHtml() {
  const r = gameState.growth.rift;
  const week = gameState.riftWeek;
  const T = balanceConfig.monsters.traits;
  const maxL = r.best + 1;
  const levels = [];
  for (let L = Math.max(1, maxL - 4); L <= maxL; L++) levels.push(L);
  return `
    <div class="v2-card">
      <div class="v2-row"><b>Разломы сна</b><span class="v2-tag-chip">Рекорд: ${r.best} · неделя: ${r.weekBest}</span></div>
      <div class="v2-muted">Уровень выбираешь сам. В конце каждого — босс на ${balanceConfig.rift.bossBonus} уровней сильнее.</div>
      <div class="v2-rift-traits"><span>Свойства недели:</span>${week.traits.map((t) => `<span class="v2-trait-chip" title="${esc(T[t]?.text || '')}"><img src="${assetUrl(T[t]?.icon || 'icon_trait_shielded')}" alt="" />${esc(T[t]?.name || t)}</span>`).join('')}</div>
    </div>
    ${levels.reverse().map((L) => `
      <div class="v2-card v2-rift-level" data-rift-row="${L}">
        <div class="v2-row"><b>Уровень ${L}</b><span class="v2-muted">кошмары ${gameState.riftEnemyLevel(L)} · босс ${gameState.riftBossLevel(L)}</span>
          <button class="v2-mini-btn ${L === maxL ? 'emerald' : 'accent'}" data-rift-level="${L}">${L === maxL ? 'Новый рекорд' : 'В бой'}</button></div>
        <div class="v2-task-reward">${chips(gameState.riftReward(L))}${L === maxL && L % GROWTH.rift.recordShards.every === 0 ? `<span class="v2-tag-chip">+${GROWTH.rift.recordShards.qty} оск. Волка</span>` : ''}</div>
      </div>`).join('')}`;
}

// --- Профиль и рейтинг (Книга → Герой) ---

export function profileHtml() {
  const p = gameState.heroProfile;
  const bv = p.bestVictory;
  return `
    <div class="v2-card v2-profile" data-profile>
      <b>Профиль</b>
      <div class="v2-profile-best">
        ${bv?.enemyId ? `<img src="${assetUrl(`${bv.enemyId}_icon`)}" alt="" />` : ''}
        <div><span class="v2-muted">Лучшая победа</span><b>${bv ? `${bv.level} — ${esc(bv.label)}` : 'ещё нет'}</b></div>
      </div>
      <div class="v2-row"><span>Башня снов</span><b>этаж ${p.towerFloor}</b></div>
      ${p.riftBest ? `<div class="v2-row"><span>Разломы сна</span><b>уровень ${p.riftBest}</b></div>` : ''}
      ${p.titles.length ? `<div class="v2-titles">${p.titles.map((t) => `<span class="v2-tag-chip">${esc(t)}</span>`).join('')}</div>` : ''}
    </div>`;
}

export function ratingHtml() {
  const r = gameState.strongestRating;
  const row = (x) => `<div class="v2-rating-row ${x.me ? 'is-me' : ''}"><span>${x.pos}</span><b>${esc(x.name)}</b><span>${x.best}</span><span class="v2-muted">эт. ${x.tower}</span></div>`;
  return `
    <div class="v2-card v2-rating" data-rating>
      <b>${esc(r.title)}</b>
      <div class="v2-rating-row v2-muted"><span>#</span><span>Ведьма</span><span>Победа</span><span>Башня</span></div>
      ${r.top.map(row).join('')}
      ${r.me.pos > r.top.length ? `<div class="v2-muted">…</div>${row(r.me)}` : ''}
    </div>`;
}

export function bindGrowthUi(ui) {
  const q = (sel) => ui.root.querySelectorAll(sel);
  q('[data-diary]').forEach((el) => el.addEventListener('click', () => {
    const floor = Number(el.dataset.diary);
    gameState.act('read_diary_page', { floor });
    // этап 10: из окна Башни у колодца дневник возвращает туда же
    const back = ui.modal?.name === 'tower' ? () => ui.openModal('tower') : () => ui.openModal('map_tower', { tab: 'tower' });
    ui.openModal('diary', { floor, onClose: back });
  }));
  q('[data-tower-shop]').forEach((el) => el.addEventListener('click', () => {
    const res = gameState.act('tower_shop_buy', { offerId: el.dataset.towerShop });
    if (res.ok) ui.showToast(`${itemName(res.itemId)} ×${res.qty}`);
    ui.render();
  }));
  q('[data-depth]').forEach((el) => el.addEventListener('click', () => {
    const [gladeId, d] = el.dataset.depth.split(':');
    gameState.act('set_depth', { gladeId, depth: Number(d) });
    ui.render();
  }));
  q('[data-leader]').forEach((el) => el.addEventListener('click', () => {
    const meta = gameState.leaderMeta(el.dataset.leader);
    if (!meta) return;
    ui.closeModal();
    ui.worldCtx?.onStartCombat?.(meta);
  }));
  q('[data-rift-level]').forEach((el) => el.addEventListener('click', () => {
    const meta = gameState.riftMeta(Number(el.dataset.riftLevel));
    if (!meta) return;
    ui.closeModal();
    ui.worldCtx?.onStartCombat?.(meta);
  }));
}

export { ITEM_NAMES };
