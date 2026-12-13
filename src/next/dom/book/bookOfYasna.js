/**
 * src/next/dom/book/bookOfYasna.js — Книга Ясны новой версии: одно окно с закладками (этап 4; порядок — book/tabs.js).
 * Из прототипа (src/v2) — история, фамильяры, дела, задания, сны, травник, бестиарий; новые — «Силы» (этап 3) и «Журнал» (этап 4).
 *
 * Закладка появляется, когда в ней что-то есть (gameState.bookTabs). Содержимое старых окон переезжает
 * в закладки по одному: Отряд → «Фамильяры», Гримуар → «История» и «Дела», «Сила магии» Котла →
 * «Ступени героя». Кнопки внутри закладок используют те же data-атрибуты, что и прежние окна,
 * поэтому обработчики UIController работают без изменений.
 */

import balanceConfig from '../../game/config.js';
import contentConfig from '../../../../config/content.config.json';
import { getRankDef } from '../../../../engine/combatSim.js';
import { gameState } from '../../game/GameState.js';
import { ITEM_NAMES, assetUrl, esc, isStandIn } from '../uiKit.js';
import { bindFamiliarCard, elementBadge, familiarCardHtml } from './familiarCard.js';
import { groupTabs } from '../hud.js';
import { BOOK_TITLE } from './tabs.js';
import { followObjective } from '../objective.js';
import { pinControl } from './personalGoalUi.js';
import { levelProgress } from './progress.js';
import { bindJournal, journalAlert, journalHtml } from './journalPage.js';
import { audioAnchors } from '../audio/AudioAnchors.js';
import { POWERS, POWER_ORDER, POWER_RULES, SIGHT, techniquesAt } from '../../config/powers.js';

const BOOK = contentConfig.bookOfYasna;
/** Закладки новой версии: «Силы» (этап 3) вместо «Ступеней героя», «Журнал» целей (этап 4). */
const TABS = { ...BOOK.tabs, powers: { label: 'Силы', icon: 'ui_tab_hero' }, journal: { label: 'Журнал', icon: 'ui_icon_grimoire' } };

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
  if (itemId === 'rune_dust') uses.push('уровни сил');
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
  const ids = FAMILIAR_ORDER.filter(fid => s.units[fid]);
  const cards = ids.filter(fid => s.units[fid].unlocked || s.units[fid].shards > 0).map((fid) => {
    const u = s.units[fid];
    const def = balanceConfig.units[fid];
    const inSquad = s.squadSlots.includes(fid);
    const needShards = gameState.nextStarShardsCost(fid);
    const canPromote = needShards != null && u.shards >= needShards;
    return `
      <div class="v2-fam-card ${inSquad ? 'in-squad' : ''} rank-${u.rank}">
        <button class="v2-fam-open" data-fam-card="${fid}" aria-label="Карточка: ${esc(def.name)}"><img src="${assetUrl(`${fid}_icon`)}" alt="" /></button>
        <div class="v2-fam-card-body">
          <b>${esc(def.name)}</b>${elementBadge(fid)}
          ${u.unlocked ? `<span class="v2-muted">Ур. ${u.level || 1}</span>` : ''}
          ${u.unlocked
            ? `<span class="v2-fam-stars">${'★'.repeat(u.stars)}<i>${'★'.repeat(6 - u.stars)}</i></span><span class="v2-muted">${esc(getRankDef(balanceConfig, u.rank).name)} ранг</span>`
            : `<span class="v2-muted">Осколки ${u.shards}/${needShards ?? '—'}</span>`}
        </div>
        <div class="v2-fam-card-acts">
          ${u.unlocked ? `<button class="v2-mini-btn ${inSquad ? 'emerald' : ''}" data-toggle-fam="${fid}">${inSquad ? 'В отряде' : 'Взять'}</button>` : ''}
          ${needShards != null
            ? `<button class="v2-mini-btn ${canPromote ? 'accent' : ''}" data-promote-star="${fid}" ${canPromote ? '' : 'disabled'}>${u.unlocked ? `★ ${u.shards}/${needShards}` : 'Собрать'}</button>`
            : u.unlocked ? '<span class="v2-tag-chip">6★</span>' : '<span class="v2-muted">По сюжету</span>'}
        </div>
      </div>`;
  }).join('');
  return `
    <div class="v2-card">
      <div class="v2-row"><b>Отряд ${s.squadSlots.length}/${s.squadFamiliarCap}</b><span class="v2-tag-chip">Сила ${gameState.squadPower}</span></div>
      ${gameState.activeBondsList.length ? `<div class="v2-bonds-line">Связки: ${gameState.activeBondsList.map((b) => `<span class="v2-tag-chip emerald">${esc(b.name)}</span>`).join(' ')}</div>` : ''}
      <div class="v2-muted">Нажми на портрет, чтобы увидеть приёмы и повысить ранг. Опыт спутники получают в бою.</div>
      <details data-fold="belt"><summary>Зелья в дорогу · ${s.combatPotions.length}/2</summary>
      <div class="v2-subtabs">
        ${combatPotIds.filter((pid) => gameState.itemQty(pid) > 0 || s.combatPotions.includes(pid)).map((pid) => {
          const p = balanceConfig.potions[pid];
          const active = s.combatPotions.includes(pid);
          return `<button class="v2-mini-btn ${active ? 'accent' : ''}" data-toggle-belt="${pid}">${active ? '✓ ' : ''}${esc(p.name)} ×${gameState.itemQty(pid)}</button>`;
        }).join('') || '<span class="v2-muted">Пока нет — сварите в Котле.</span>'}
      </div></details>
    </div>
    <div class="v2-fam-grid">${cards || '<p>Освободи первого спутника у крыльца.</p>'}</div>
    ${ids.some(fid => !s.units[fid].unlocked && !s.units[fid].shards) ? '<p class="v2-muted nx-powers-foot">Другие фамильяры ждут на полянах и у Лунного колодца.</p>' : ''}`;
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

/** Вехи приёмов на дорожке силы. */
const MILESTONES = [1, 5, 10, 15, 20];

const WHY_NOT = {
  hero_level: (info) => `Доступно с уровня ${info.next}.`,
  rune_dust: (info) => `Нужно ещё ${info.cost.rune_dust - info.have.rune_dust} рунной пыли.`,
  coins: (info) => `Нужно ещё ${info.cost.coins - info.have.coins} монет.`,
};

function techLine(t, cls = '') {
  return `<li class="${cls}"><b>${cls === 'is-next' ? `Ур. ${t.level} · ` : ''}${esc(t.name)}</b>
    <span>Бой: ${esc(t.combat)}</span>${t.world ? `<span>Мир: ${esc(t.world)}</span>` : ''}</li>`;
}

const fireLesson = () => gameState.storyFlag('brew_done') && !gameState.prologueDone;
const fireBonus = Math.round(100 * POWER_RULES.spellPerLevelPct);

function powerCard(ui, id) {
  const p = POWERS[id];
  const lvl = gameState.powerLevel(id);
  if (!lvl) {
    return `<div class="v2-card nx-power is-locked" data-power="${id}" style="--pc:${p.css}">
      <div class="nx-power-head">
        <div class="nx-power-icon"><img src="${assetUrl(p.icon)}" alt="" /></div>
        <div class="nx-power-name"><b>${esc(p.name)}</b><span>Откроется: ${esc(p.source)}</span></div>
        <img class="nx-power-lock" src="${assetUrl('icon_lock')}" alt="закрыта" />
      </div>
      <div class="v2-muted">Первый приём — «${esc(p.techniques[0].name)}»: ${esc(p.techniques[0].combat.toLowerCase())}</div>
    </div>`;
  }
  const info = gameState.powerUpgradeInfo(id);
  const next = info.technique;
  const open = techniquesAt(id, lvl, gameState.hasIgnition);
  const fromGuard = next?.gift === 'ignition';
  const track = MILESTONES.map((m) => `<span class="${lvl >= m ? 'on' : ''}${next?.level === m ? ' next' : ''}">${m}</span>`).join('<i></i>');
  const cost = info.cost;
  const have = info.have || { rune_dust: 0, coins: 0 };
  const why = info.ok ? '' : WHY_NOT[info.reason]?.(info) || '';
  const just = ui.justUpPower === id ? ' just-up' : '';
  const learned = id === 'fire' && lvl === 2 && fireLesson();
  const gate = learned ? `<div class="nx-gate-lesson" role="status">
    <strong>Огонь II · +${fireBonus}% к урону</strong>
    <p>Теперь ты можешь растопить лёд на засове и впустить пекаря.</p>
    <button class="v2-btn emerald" data-to-gate>К калитке</button>
  </div>` : '';
  return `<div class="v2-card nx-power${just}" data-power="${id}" style="--pc:${p.css}">
    <div class="nx-power-head">
      <div class="nx-power-icon"><img src="${assetUrl(p.icon)}" alt="" /></div>
      <div class="nx-power-name"><b>${esc(p.name)}</b><span>${esc(open.at(-1)?.name || '')}</span></div>
      <div class="nx-power-lvl" aria-label="Уровень ${lvl}">${lvl}</div>
    </div>
    ${gate || `<div class="nx-power-up">
      <div class="nx-cost">
        <span class="${have.rune_dust >= cost.rune_dust ? '' : 'short'}" title="Рунная пыль: есть ${have.rune_dust}"><img src="${assetUrl('icon_res_rune_dust')}" alt="Рунная пыль" />${have.rune_dust}/${cost.rune_dust}</span>
        <span class="${have.coins >= cost.coins ? '' : 'short'}" title="Монеты: есть ${have.coins}"><img src="${assetUrl('icon_cur_coins')}" alt="Монеты" />${have.coins}/${cost.coins}</span>
      </div>
      <button class="v2-btn ${info.ok ? 'emerald' : ''}" data-power-up="${id}" ${info.ok ? '' : 'disabled'}>Усилить до ${info.next}</button>
    </div>
    ${why ? `<div class="nx-power-why">${esc(why)}</div>` : ''}
    ${!info.ok ? pinControl('power', id) : ''}`}
    <details data-fold="power-${id}"><summary>${next ? `${fromGuard ? 'За Терновницу или на' : 'На'} ур. ${next.level} · ${esc(next.name)}` : 'Все приёмы открыты'}</summary>
      <div class="nx-power-track" aria-hidden="true">${track}</div>
      <ul class="nx-techs">${open.slice().reverse().map((t) => techLine(t)).join('')}
      ${next ? techLine(next, 'is-next') : ''}</ul>
    </details>
  </div>`;
}

/** Страница «Силы» (этап 3): мана, Взгляд и пять сил с уровнями и приёмами; прокачка за рунную пыль и монеты. */
function powersHtml(ui) {
  const m = ui.worldCtx?.manaView?.();
  const mana = m ? `
    <div class="v2-card nx-mana">
      <div class="nx-mana-head"><img src="${assetUrl('icon_drop')}" alt="" /><b>Мана</b><span>${m.mana} / ${m.maxMana}</span></div>
      <div class="nx-mana-bar"><i style="width:${Math.round((m.mana / Math.max(1, m.maxMana)) * 100)}%"></i></div>
      <div class="v2-muted">Тратится только на магию в мире. Сюжетные преграды и сбор руками — бесплатно.
        Возвращается сама: ${m.perMin} в минуту, дома — ${m.homePerMin}. Новый уровень героини наполняет её сразу и даёт +5 к запасу.</div>
    </div>` : '';
  const open = gameState.openPowers;
  const locked = POWER_ORDER.filter(id => !open.includes(id));
  return `
    <div class="nx-powers">
      ${levelProgress()}
      ${fireLesson() ? '' : `<p class="nx-powers-help">Каждый уровень силы даёт +${fireBonus}% к базовой мощи заклинания. Сила растёт до уровня героя. Пыль и монеты: есть / нужно.</p>`}
      ${open.map(id => powerCard(ui, id)).join('')}
      ${locked.length ? `<details class="v2-card" data-fold="coming"><summary>Как открыть другие силы · ${locked.length}</summary>
        ${locked.map(id => powerCard(ui, id)).join('')}</details>` : ''}
      <details class="v2-card" data-fold="mana"><summary>Мана и Взгляд</summary>
        ${mana}
        <div class="v2-card nx-sight">
          <img src="${assetUrl(SIGHT.icon)}" alt="" />
          <div><b>${esc(SIGHT.name)}</b><div class="v2-muted">${esc(SIGHT.text)} Кнопка слева над силами.</div></div>
        </div>
      </details>
    </div>`;
}

/** Настройки новой версии (этап 4): окна мира — звук и подсказки, профиль героини, начать заново. */
function settingsHtml() {
  return `
    <div class="v2-card nx-settings">
      <button class="v2-btn" data-world-open="openSettings">Музыка, голос и подсказки</button>
      <button class="v2-btn" data-world-open="openProfile">Мой профиль</button>
      <button class="v2-btn nx-danger" data-world-open="confirmReset">Начать игру заново</button>
    </div>
    <details class="v2-card" data-fold="keys"><summary>Управление с клавиатуры</summary>J — Книга, M — карта, B — сумка, 1–5 — силы, V — Взгляд, Esc — закрыть.</details>`;
}

const RENDER = {
  journal: journalHtml,
  story: storyHtml,
  familiars: familiarsHtml,
  cases: (ui) => ui._grimoireBodyHtmlFor('cases'),
  herbal: herbalHtml,
  bestiary: bestiaryHtml,
  powers: powersHtml,
  settings: settingsHtml,
  tasks: (ui) => ui.tasksBodyHtml?.() || '',
  dreams: (ui) => ui.dreamsBodyHtml?.() || '',
};

/**
 * Окно Книги Ясны (этап 4): одно окно со всеми открытыми закладками — журнал, история, силы, фамильяры, дела, задания,
 * сны, травник, бестиарий, настройки (порядок — book/tabs.js). В меню только Книга и Карта.
 */
export function bookHtml(ui) {
  ui.bookGroup = 'book';
  const tabs = groupTabs();
  if (!tabs.includes(ui.bookTab)) ui.bookTab = tabs[0];
  const alerts = { ...gameState.bookAlerts, journal: journalAlert(ui) };
  const s = gameState.data;
  const direct = ['journal', 'powers', 'familiars'].filter(t => tabs.includes(t));
  const other = tabs.filter(t => t !== 'settings' && !direct.includes(t));
  const active = ui.bookTab;
  const tab = (id, icon = false) => {
    const title = TABS[id].label;
    const label = id === 'familiars' ? 'Отряд' : title;
    return `<button type="button" class="v2-book-tab ${active === id ? 'active' : ''}" data-book-tab="${id}"
      aria-current="${active === id ? 'page' : 'false'}" aria-label="${esc(title)}" title="${esc(title)}">
      ${id === 'settings' ? `<img src="${assetUrl('icon_settings')}" alt="">` : icon ? tabIcon(TABS[id].icon, title) : ''}${id === 'settings' ? '' : esc(label)}
      ${alerts[id] ? '<span class="v2-dot"></span>' : ''}</button>`;
  };
  return `
    <div class="v2-modal-backdrop v2-interactive v2-book-backdrop" role="dialog" aria-modal="true" aria-label="${esc(BOOK_TITLE)}">
      <div class="v2-book" data-book-group="book">
        <div class="v2-book-head">
          <img class="v2-book-portrait" src="${assetUrl(s.heroGender === 'warlock' ? 'hero_warlock_portrait' : 'hero_witch_portrait')}" alt="" />
          <div class="v2-book-title"><b>${esc(BOOK_TITLE)}</b><span>${esc(TABS[active]?.label || '')}</span></div>
          <button class="v2-close-btn" data-act="close-modal" aria-label="Закрыть">✕</button>
        </div>
        <nav class="v2-book-tabs" aria-label="Закладки">
          ${direct.map(t => tab(t)).join('')}
          ${other.length ? `<button class="v2-book-tab nx-more ${other.includes(active) || ui.morePages ? 'active' : ''}" data-more-pages
            aria-expanded="${!!ui.morePages}">Ещё
            ${other.some(id => alerts[id]) ? '<span class="v2-dot"></span>' : ''}</button>` : ''}
          ${tabs.includes('settings') ? tab('settings', true) : ''}
        </nav>
        ${ui.morePages ? `<nav class="nx-more-pages" aria-label="Другие страницы">${other.map(t => tab(t, true)).join('')}</nav>` : ''}
        <div class="v2-book-page" data-book-page="${ui.bookTab}">${(RENDER[ui.bookTab] || (() => ''))(ui)}</div>
      </div>
    </div>`;
}

export function bindBook(ui) {
  bindJournal(ui);   // этап 4: «Подробнее» и «Показать путь»
  // этап 4: настройки — окна мира (сначала закрываем Книгу)
  ui.root.querySelectorAll('[data-world-open]').forEach((el) => {
    el.addEventListener('click', () => {
      const fn = ui.worldCtx?.[el.dataset.worldOpen];
      ui.playClick();
      ui.closeModal();
      fn?.();   // сразу, в том же касании: иначе в паузу между окнами успевает вклиниться сюжетный разговор
    });
  });
  ui.root.querySelector('[data-to-gate]')?.addEventListener('click', () => {
    const goal = ui.worldCtx?.objective?.();
    if (goal?.stepId === 'p9_tikhon' && goal.action === 'Путь') followObjective(ui);
    else ui.closeModal();
  });
  // этап 3: подъём силы
  ui.root.querySelectorAll('[data-power-up]').forEach((el) => {
    el.addEventListener('click', () => {
      const id = el.dataset.powerUp;
      const r = gameState.act('power_upgrade', { power: id });
      if (r.ok) {
        const firstFire = id === 'fire' && r.level === 2 && fireLesson();
        if (firstFire) audioAnchors.playFireLesson();
        else audioAnchors.playSummonFlash();
        ui.justUpPower = id;
        if (!firstFire) ui.showToast(r.technique ? `${POWERS[id].name} ${r.level}: новый приём «${r.technique.name}»!` : `${POWERS[id].name} — уровень ${r.level}`);
        setTimeout(() => { if (ui.justUpPower === id) ui.justUpPower = null; }, 1200);
      }
      ui.render();
    });
  });
  ui.root.querySelectorAll('[data-fam-card]').forEach((el) => {
    el.addEventListener('click', () => { ui.famCard = el.dataset.famCard; ui.playClick(); ui.render(); });
  });
  if (ui.famCard) bindFamiliarCard(ui);
  ui.root.querySelector('[data-more-pages]')?.addEventListener('click', () => {
    ui.morePages = !ui.morePages;
    ui.playClick();
    ui.render();
    ui.root.querySelector('[data-more-pages]')?.focus({ preventScroll: true });
  });
  ui.root.querySelectorAll('[data-book-tab]').forEach((el) => {
    el.addEventListener('click', () => {
      ui.bookTab = el.dataset.bookTab;
      ui.morePages = false;
      ui.famCard = null;
      ui.playClick();
      ui.render();
    });
  });
}
