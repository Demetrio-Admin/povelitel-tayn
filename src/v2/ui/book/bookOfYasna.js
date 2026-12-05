/**
 * src/v2/ui/book/bookOfYasna.js — Книга Ясны: страницы профиля героя, Журнала и разделов меню (дизайн v3.3, раздел 18;
 * окна — как меню основной игры, см. ui/hud.js BOOK_GROUPS).
 *
 * Закладка появляется, когда в ней что-то есть (gameState.bookTabs). Содержимое старых окон переезжает
 * в закладки по одному: Отряд → «Фамильяры», Гримуар → «История» и «Дела», «Сила магии» Котла →
 * «Ступени героя». Кнопки внутри закладок используют те же data-атрибуты, что и прежние окна,
 * поэтому обработчики UIController работают без изменений.
 */

import balanceConfig from '../../../../config/balance.config.json';
import contentConfig from '../../../../config/content.config.json';
import { getRankDef } from '../../../../engine/combatSim.js';
import { gameState } from '../../state/GameState.js';
import { ITEM_NAMES, SPELL_ICONS, assetUrl, esc, isStandIn } from '../uiKit.js';
import { bindFamiliarCard, elementBadge, familiarCardHtml, heroLevelHtml } from './familiarCard.js';
import { BOOK_GROUPS, groupOfTab, groupTabs } from '../hud.js';

const BOOK = contentConfig.bookOfYasna;

/** Где откроется сила (страница «Силы»). */
const POWER_LOCKS = {
  spell_fire: null,
  spell_ice: 'Откроется: страж Зеркального пруда',
  spell_whirlwind: 'Откроется: Жадный Мельник',
  spell_astral: 'Откроется: Башня снов, этаж 15',
};

const FAMILIAR_ORDER = balanceConfig.familiars.order;

function tabIcon(key, label) {
  return isStandIn(key)
    ? `<span class="v2-book-tab-glyph" aria-hidden="true">${esc(label.slice(0, 1))}</span>`
    : `<img src="${assetUrl(key)}" alt="" />`;
}

/** Где нужна трава: рецепты зелий и ячейки текущих рангов открытых фамильяров. */
export function herbUses(itemId) {
  const uses = [];
  for (const [pid, p] of Object.entries(balanceConfig.potions)) {
    if (p.ingredients?.[itemId] || p.altIngredients?.[itemId]) uses.push(p.name);
  }
  const s = gameState.data;
  for (const [uid, u] of Object.entries(s.units)) {
    if (!u.unlocked) continue;
    const rank = getRankDef(balanceConfig, u.rank);
    if (rank.slots.some((sl, i) => !u.cauldronSlots[i] && sl.items?.[itemId])) {
      uses.push(`ранг: ${uid === 'hero' ? 'герой' : balanceConfig.units[uid].name.split(' ').pop()}`);
    }
  }
  if (itemId === 'rune_dust') uses.push('ступени героя');
  return [...new Set(uses)];
}

function storyHtml(ui) {
  const s = gameState.data;
  const pages = contentConfig.bookPages || [];
  const opened = new Set(s.bookPages || []);
  return `
    ${pages.length ? `
      <div class="v2-card v2-book-pages">
        <b>Страницы Ясны</b>
        ${pages.map((p, i) => `<div class="v2-book-page-line ${opened.has(p.id) ? 'is-open' : ''}">
          <span>${i + 1}</span>${opened.has(p.id) ? `«${esc(p.text)}»` : '<i>страница ещё не найдена</i>'}</div>`).join('')}
      </div>` : ''}
    ${ui._grimoireBodyHtmlFor('seals')}
  `;
}

function familiarsHtml(ui) {
  const s = gameState.data;
  if (ui?.famCard && s.units[ui.famCard]) return familiarCardHtml(ui.famCard);
  const combatPotIds = Object.keys(balanceConfig.potions).filter((pid) => balanceConfig.potions[pid].type === 'combat');
  const cards = FAMILIAR_ORDER.filter((fid) => s.units[fid]).map((fid) => {
    const u = s.units[fid];
    const def = balanceConfig.units[fid];
    const inSquad = s.squadSlots.includes(fid);
    const needShards = gameState.nextStarShardsCost(fid);
    const canPromote = needShards != null && u.shards >= needShards;
    const known = u.unlocked || u.shards > 0;
    if (!known) {
      return `<div class="v2-fam-card is-silhouette" aria-label="Неизвестный фамильяр"><img src="${assetUrl(`${fid}_icon`)}" alt="" /><b>?</b></div>`;
    }
    return `
      <div class="v2-fam-card ${inSquad ? 'in-squad' : ''} rank-${u.rank}">
        <button class="v2-fam-open" data-fam-card="${fid}" aria-label="Карточка: ${esc(def.name)}"><img src="${assetUrl(`${fid}_icon`)}" alt="" /></button>
        <div class="v2-fam-card-body">
          <b>${esc(def.name)}</b>${elementBadge(fid)}
          ${u.unlocked ? `<span class="v2-muted">Ур. ${u.level || 1}</span>` : ''}
          ${u.unlocked
            ? `<span class="v2-fam-stars">${'★'.repeat(u.stars)}<i>${'★'.repeat(6 - u.stars)}</i></span><span class="v2-muted">${esc(getRankDef(balanceConfig, u.rank).name)} ранг</span>`
            : `<span class="v2-muted">Осколки ${u.shards}/${needShards}</span>`}
        </div>
        <div class="v2-fam-card-acts">
          ${u.unlocked ? `<button class="v2-mini-btn ${inSquad ? 'emerald' : ''}" data-toggle-fam="${fid}">${inSquad ? 'В отряде' : 'Взять'}</button>` : ''}
          ${needShards != null
            ? `<button class="v2-mini-btn ${canPromote ? 'accent' : ''}" data-promote-star="${fid}" ${canPromote ? '' : 'disabled'}>${u.unlocked ? `★ ${u.shards}/${needShards}` : 'Собрать'}</button>`
            : '<span class="v2-tag-chip">6★</span>'}
        </div>
      </div>`;
  }).join('');
  return `
    <div class="v2-card">
      <div class="v2-row"><b>Отряд ${s.squadSlots.length}/${s.squadFamiliarCap}</b><span class="v2-tag-chip">Сила ${gameState.squadPower}</span></div>
      ${gameState.activeBondsList.length ? `<div class="v2-bonds-line">Связки: ${gameState.activeBondsList.map((b) => `<span class="v2-tag-chip emerald">${esc(b.name)}</span>`).join(' ')}</div>` : ''}
      <div class="v2-muted">Заклинания в бой (до 2):</div>
      <div class="v2-subtabs">
        ${Object.entries(balanceConfig.spells).filter(([sid]) => s.unlockedSpells.includes(sid)).map(([sid, sp]) => {
          const active = s.activeSpells.includes(sid);
          return `<button class="v2-mini-btn ${active ? 'emerald' : ''}" data-toggle-spell="${sid}">${active ? '✓ ' : ''}${esc(sp.name)}</button>`;
        }).join('')}
      </div>
      <div class="v2-muted">Зелья в дорогу (до 2):</div>
      <div class="v2-subtabs">
        ${combatPotIds.filter((pid) => gameState.itemQty(pid) > 0 || s.combatPotions.includes(pid)).map((pid) => {
          const p = balanceConfig.potions[pid];
          const active = s.combatPotions.includes(pid);
          return `<button class="v2-mini-btn ${active ? 'accent' : ''}" data-toggle-belt="${pid}">${active ? '✓ ' : ''}${esc(p.name)} ×${gameState.itemQty(pid)}</button>`;
        }).join('') || '<span class="v2-muted">Пока нет — сварите в Котле.</span>'}
      </div>
    </div>
    <div class="v2-fam-grid">${cards}</div>`;
}

function herbalHtml() {
  const s = gameState.data;
  const ids = Object.keys(s.inventory).filter((id) => !id.startsWith('pot_') && !id.startsWith('det_') && !id.endsWith('_token'));
  return `
    <div class="v2-card"><b>Травник</b><div class="v2-muted">Что собрано и куда пойдёт.</div></div>
    ${ids.map((id) => {
      const qty = gameState.itemQty(id);
      const uses = herbUses(id);
      return `
        <div class="v2-card v2-herb-row ${qty ? '' : 'is-empty'}">
          <img src="${assetUrl(`icon_res_${id}`)}" alt="" />
          <div><b>${esc(ITEM_NAMES[id] || id)}</b> <span class="v2-tag-chip">×${qty}</span>
            <div class="v2-muted">${uses.length ? `Нужна для: ${esc(uses.slice(0, 3).join(' · '))}` : 'Пока ни для чего'}</div>
          </div>
        </div>`;
    }).join('')}`;
}

function bestiaryHtml() {
  const s = gameState.data;
  const seen = new Set(['enemy_briar']);
  const byGlade = { glade_1: ['enemy_briar'], glade_2: ['enemy_stump'], glade_3: ['enemy_wisp'], glade_4: ['enemy_golem', 'boss_miller'] };
  for (const g of s.worldState.gladesUnlocked) for (const e of byGlade[g] || []) seen.add(e);
  const kills = s.bestiary || {};
  return `
    <div class="v2-card"><b>Бестиарий</b><div class="v2-muted">Кошмары, которых ты встречал. Значок над врагом в бою — его правило.</div></div>
    ${Object.entries(balanceConfig.enemies).map(([id, e]) => (seen.has(id) ? `
      <div class="v2-card v2-herb-row">
        <img src="${assetUrl(`${id}_icon`)}" alt="" />
        <div><b>${esc(e.name)}</b>${e.isBoss ? ' <span class="v2-tag-chip">страж</span>' : ''}
          <div class="v2-muted">${esc(contentConfig.combatView?.enemyRules?.[id] || '')}${kills[id] ? ` · побед: ${kills[id]}` : ''}</div>
        </div>
      </div>` : `
      <div class="v2-card v2-herb-row is-empty"><img src="${assetUrl(`${id}_icon`)}" class="is-silhouette" alt="" /><div><b>???</b></div></div>`)).join('')}
    <div class="v2-card"><b>Приёмы-пары</b>
      ${balanceConfig.reactions.map((r) => `<div class="v2-muted"><b>${esc(r.name)}</b>: метка ${esc(r.tag.map((t) => contentConfig.combatView?.tags?.[t]?.label || t).join('/'))} + ${esc(r.spell.map((sp) => balanceConfig.spells[sp].name).join(' или '))}</div>`).join('')}
    </div>`;
}

function heroHtml(ui) {
  const s = gameState.data;
  const powers = Object.entries(balanceConfig.spells).map(([sid, sp]) => {
    const open = s.unlockedSpells.includes(sid);
    return `<div class="v2-power ${open ? 'is-open' : 'is-locked'}">
      <img src="${assetUrl(SPELL_ICONS[sid])}" alt="" />
      <b>${esc(sp.name)}</b>
      <span>${open ? 'открыта' : esc(POWER_LOCKS[sid] || 'за сюжетом')}</span>
    </div>`;
  }).join('');
  return `
    ${heroLevelHtml()}
    ${ui.profileBodyHtml?.() || ''}
    <div class="v2-card"><b>Силы</b>
      <div class="v2-powers">
        <div class="v2-power is-open"><img src="${assetUrl('icon_sight_sense')}" alt="" /><b>Взгляд</b><span>открыт</span></div>
        ${powers}
      </div>
      <div class="v2-muted">Новые силы дают стражи сюжета.</div>
    </div>
    ${ui._cauldronBodyHtmlFor('power')}`;
}

function settingsHtml(ui) {
  const s = gameState.data;
  return `
    <div class="v2-card">
      <b>Герой</b>
      <div class="v2-row">
        <button class="v2-mini-btn ${s.heroGender === 'witch' ? 'accent' : ''}" data-gender="witch">Ведьма</button>
        <button class="v2-mini-btn ${s.heroGender === 'warlock' ? 'accent' : ''}" data-gender="warlock">Колдун</button>
      </div>
      <div class="v2-row">
        <input class="v2-input" style="flex:1" id="v2-nick-input" value="${esc(s.nickname)}" maxlength="20" placeholder="Имя" />
        <button class="v2-mini-btn emerald" data-act="link-account">${s.isGuest ? 'Сохранить' : 'Имя ✓'}</button>
      </div>
    </div>
    <div class="v2-card">
      <div class="v2-row"><b>Звук</b><button class="v2-mini-btn" data-act="toggle-mute">${ui.isMuted() ? 'Включить' : 'Выключить'}</button></div>
    </div>`;
}

const RENDER = {
  story: storyHtml,
  familiars: familiarsHtml,
  cases: (ui) => ui._grimoireBodyHtmlFor('cases'),
  herbal: herbalHtml,
  bestiary: bestiaryHtml,
  hero: heroHtml,
  settings: settingsHtml,
  tasks: (ui) => ui.tasksBodyHtml?.() || '',
  dreams: (ui) => ui.dreamsBodyHtml?.() || '',
};

/**
 * Окно Книги: портрет, закладки окна и текущая страница. Книга делится на окна, как меню основной игры:
 * портрет открывает «Профиль героя» (ступени героя и фамильяры), «Журнал» — сюжет, дела, задания и сны,
 * пункты «Меню» — Фамильяров, Травник, Бестиарий и Настройки. Закладки видны, только если в окне их несколько.
 */
export function bookHtml(ui) {
  if (!BOOK_GROUPS[ui.bookGroup]) ui.bookGroup = groupOfTab(ui.bookTab);
  let tabs = groupTabs(ui.bookGroup);
  if (!tabs.length) { ui.bookGroup = 'journal'; tabs = groupTabs('journal'); }
  if (!tabs.includes(ui.bookTab)) ui.bookTab = tabs[0];
  const group = BOOK_GROUPS[ui.bookGroup];
  const alerts = gameState.bookAlerts;
  const s = gameState.data;
  const pageBg = isStandIn('ui_book_page') ? '' : `style="background-image:url(${assetUrl('ui_book_page')})"`;
  const many = tabs.length > 1;
  return `
    <div class="v2-modal-backdrop v2-interactive v2-book-backdrop" role="dialog" aria-label="${esc(group.title)}">
      <div class="v2-book${many ? '' : ' is-single'}" data-book-group="${ui.bookGroup}" ${pageBg}>
        <div class="v2-book-head">
          <img class="v2-book-portrait" src="${assetUrl(s.heroGender === 'warlock' ? 'hero_warlock_portrait' : 'hero_witch_portrait')}" alt="" />
          <div class="v2-book-title"><b>${esc(group.title)}</b>${many ? `<span>${esc(BOOK.tabs[ui.bookTab]?.label || '')}</span>` : ''}</div>
          <button class="v2-close-btn" data-act="close-modal" aria-label="Закрыть">✕</button>
        </div>
        ${many ? `<nav class="v2-book-tabs" aria-label="Закладки">
          ${tabs.map((t) => `
            <button class="v2-book-tab ${t === ui.bookTab ? 'active' : ''}" data-book-tab="${t}" aria-label="${esc(BOOK.tabs[t].label)}" title="${esc(BOOK.tabs[t].label)}">
              ${tabIcon(BOOK.tabs[t].icon, BOOK.tabs[t].label)}
              ${alerts[t] ? '<span class="v2-dot"></span>' : ''}
            </button>`).join('')}
        </nav>` : ''}
        <div class="v2-book-page" data-book-page="${ui.bookTab}">${(RENDER[ui.bookTab] || (() => ''))(ui)}</div>
      </div>
    </div>`;
}

export function bindBook(ui) {
  ui.root.querySelectorAll('[data-fam-card]').forEach((el) => {
    el.addEventListener('click', () => { ui.famCard = el.dataset.famCard; ui.playClick(); ui.render(); });
  });
  if (ui.famCard) bindFamiliarCard(ui);
  ui.root.querySelectorAll('[data-book-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      ui.bookTab = el.dataset.bookTab;
      ui.famCard = null;
      ui.playClick();
      ui.render();
    });
  });
}
