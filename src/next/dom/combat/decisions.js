/**
 * src/v2/ui/combat/decisions.js — этап 3 «Бой с решениями»: окно «Сборы», карта паузы, «Что сработало».
 * Дизайн v3.3, разделы 10.4 и 11.2–11.5.
 */

import './chapterCombat.css';
import balanceConfig from '../../game/config.js';
import contentConfig from '../../../../config/content.config.json';
import { gameState } from '../../game/GameState.js';
import { xpToNext } from '../../game/systems/familiars.js';
import { isFirstGladeFight } from '../../config/chapterCombat.js';
import { assetUrl, esc } from '../uiKit.js';

const COLOR_LABEL = { green: 'легко', yellow: 'на равных', red: 'рано' };

// У стража две волны. Не заставляем листать четыре почти одинаковые карточки.
function guardPreview(info) {
  const scouts = info.enemies.filter((e) => e.wave === 1);
  const firstWave = scouts.length === 2 && scouts[0].id === scouts[1].id
    ? esc(scouts[0].name) + ' ×2'
    : scouts.map((e) => esc(e.name)).join(' и ');
  const [guard, helper] = info.enemies.filter((e) => e.wave === 2);
  return `
    <div class="nx-guard-scouts"><b>Первая волна:</b> ${firstWave}</div>
    <div class="nx-guard">
      <img src="${assetUrl(guard.id + '_idle')}" alt="" />
      <div>
        <b>${esc(guard.name)} · ур. ${guard.level}</b>
        <span>${esc(guard.rule)}</span>
        <span>Рядом: ${esc(helper.name)}</span>
        <span class="v2-muted">${guard.id === 'guardian_thornmother' ? 'Ниже половины здоровья бьёт сильнее.' : guard.traits.map((t) => esc(t.name)).join(' · ')}</span>
      </div>
    </div>
    <div class="nx-guard-prize">За победу: ${esc(info.prize)}</div>`;
}

// Для рядового боя показываем, что именно он даёт. Никаких прогнозов «ещё N боёв»:
// состав групп, опыт за слабых врагов и место в сумке меняются независимо.
function lootPreview(loot) {
  if (!loot) return '';
  const extra = loot.sapphires ? `<span>Лунная трава +${loot.lunar_herb} · Сапфиры +${loot.sapphires}</span>` : '';
  const space = gameState.bagFree() < loot.rune_dust + (loot.lunar_herb || 0);
  return `<div class="nx-fight-loot">
    <strong>Опыт +${loot.xp} · Рунная пыль +${loot.rune_dust} · Монеты +${loot.coins}</strong>
    ${extra}
    <span>${space ? 'Мало места в сумке. Часть добычи может пропасть.' : 'Опыт повышает уровень мага. Пыль и монеты нужны для усиления Огня.'}</span>
  </div>`;
}

/** Прогресс берём из сохранения уже после опыта, потерь при переполнении и повышения уровня. */
export function fireProgressHtml() {
  const g = gameState;
  const info = g.powerUpgradeInfo('fire');
  if (!info.next) return '';
  if (info.ok) return `<div class="nx-fire-progress ready">Можно усилить Огонь до ур. ${info.next} · Книга → Силы</div>`;
  const resources = [
    ...(g.heroLevel < info.next ? [['Опыт', g.data.heroXp || 0, xpToNext(g.cfg, g.heroLevel)]] : []),
    ['Пыль', info.have.rune_dust, info.cost.rune_dust],
    ['Монеты', info.have.coins, info.cost.coins],
  ];
  return `<div class="nx-fire-progress">
    <b>До Огня ур. ${info.next}</b><span>Маг · ур. ${g.heroLevel}</span>
    <div>${resources.map(([label, have, need]) => `<span class="${have >= need ? 'ready' : ''}">${label} ${Math.min(have, need)}/${need}<i style="--pct:${100 * Math.min(have / need, 1)}%"></i></span>`).join('')}</div>
  </div>`;
}

/** «Сборы»: враги со значками правил, сила и цвет, совет кота, отряд и одно зелье в дорогу. */
export function prepHtml(ui) {
  const meta = ui.modal.opts.meta;
  const info = gameState.prepInfo(meta);
  const s = gameState.data;
  const first = isFirstGladeFight(meta);
  const owned = balanceConfig.familiars.order.filter((id) => s.units[id]?.unlocked);
  const solo = first && s.squadFamiliarCap === 1 && owned.length === 1 && s.squadSlots[0] === 'fam_badger';
  // в бой — только то, что в сумке (сундук остаётся дома)
  const pots = Object.keys(balanceConfig.potions).filter((pid) => balanceConfig.potions[pid].type === 'combat' && gameState.bagQty(pid) > 0);
  const enemies = info.prize ? guardPreview(info) : info.enemies.map((e) => `
    <div class="v2-prep-enemy tier-${e.tier}">
      <img src="${assetUrl(`${e.id}_idle`)}" alt="" />
      <div>
        <b>${e.tier === 'leader' ? '♛ ' : e.tier === 'veteran' ? '◆ ' : ''}${esc(e.name)}${e.count > 1 ? ' ×' + e.count : ''}</b>
        <span class="v2-muted">${e.level != null ? `ур. ${e.level}` : ''}${e.tier !== 'common' ? `, ${esc(e.tierName)}` : ''}</span>
        ${e.rule ? `<span class="v2-prep-rule">${esc(e.rule)}</span>` : ''}
        ${e.traits.map((t) => `<span class="v2-tag-chip" title="${esc(t.text)}. ${esc(t.counter)}">${esc(t.name)}</span>`).join(' ')}
      </div>
    </div>`).join('');
  return `
    <div class="v2-modal-backdrop v2-interactive v2-prep-backdrop" role="dialog" aria-label="Сборы">
      <div class="v2-modal v2-prep">
        <div class="v2-modal-header"><span class="v2-modal-title">Сборы: ${esc((meta.title || 'Бой').replace(/^Страж: /, ''))}</span>
          <button class="v2-close-btn" data-act="prep-back" aria-label="Назад">✕</button></div>
        <div class="v2-modal-body">
          <div class="v2-prep-power color-${info.color}" data-prep-color="${info.color}">
            <span>Сила отряда <b>${info.power}</b></span><span>${first ? 'ориентир' : 'нужно ~'} ${info.recommended}</span><b>${first && info.color === 'red' ? 'трудно' : COLOR_LABEL[info.color]}</b>
          </div>
          ${lootPreview(info.loot)}
          <div class="v2-prep-enemies">${enemies}</div>
          <div class="v2-prep-cat"><img src="${assetUrl('portrait_cat_keeper')}" alt="" /><span>${esc(info.advice)}</span></div>
          <div class="v2-muted">Отряд (${s.squadSlots.length}/${s.squadFamiliarCap})${solo ? ' · Барсук прикрывает мага' : ':'}</div>
          ${solo ? '' : `<div class="v2-prep-fams">${owned.map((id) => `
            <button class="v2-prep-fam ${s.squadSlots.includes(id) ? 'on' : ''}" data-prep-fam="${id}" aria-pressed="${s.squadSlots.includes(id)}" aria-label="${esc(balanceConfig.units[id].name)}" title="${esc(balanceConfig.units[id].name)}">
              <img src="${assetUrl(`${id}_icon`)}" alt="" /></button>`).join('')}</div>`}
          ${first && !pots.length ? '' : `<div class="v2-muted">Зелье в дорогу (сработает само):</div>
          <div class="v2-subtabs">
            <button class="v2-mini-btn ${!info.travelPotion ? 'accent' : ''}" data-prep-potion="">Без зелья</button>
            ${pots.map((pid) => `<button class="v2-mini-btn ${info.travelPotion === pid ? 'accent' : ''}" data-prep-potion="${pid}">${esc(balanceConfig.potions[pid].name)} ×${gameState.bagQty(pid)}</button>`).join('')}
          </div>`}
        </div>
        <div class="v2-modal-foot v2-row">
          ${info.quickWin ? '<button class="v2-btn" style="flex:1" data-act="prep-quick">Быстрая победа</button>' : ''}
          <button class="v2-btn emerald" style="flex:1" data-act="prep-go">В бой!</button>
        </div>
      </div>
    </div>`;
}

export function bindPrep(ui) {
  const h = ui.modal.opts.handlers;
  const root = ui.root;
  root.querySelectorAll('[data-prep-fam]').forEach((el) => el.addEventListener('click', () => {
    gameState.toggleSquadFamiliar(el.dataset.prepFam);
    ui.render();
  }));
  root.querySelectorAll('[data-prep-potion]').forEach((el) => el.addEventListener('click', () => {
    gameState.act('set_travel_potion', { potionId: el.dataset.prepPotion || null });
    ui.render();
  }));
  root.querySelector('[data-act="prep-go"]')?.addEventListener('click', () => { ui.playClick(); ui.modal = null; ui.render(); h.onGo(); });
  root.querySelector('[data-act="prep-quick"]')?.addEventListener('click', () => { ui.modal = null; h.onQuickWin(); });
  root.querySelector('[data-act="prep-back"]')?.addEventListener('click', () => { ui.modal = null; ui.render(); h.onBack(); });
}

/** Карта паузы: портрет того, кто действует, одна строка и «надёжно»/«рискованно». Чисел нет. */
export function pauseCardHtml(ui) {
  const card = ui.modal.opts.card;
  // Обучение (18.1): первая карта паузы — кольцо на надёжном варианте и одна строка кота
  if (ui.modal.opts.coach == null) ui.modal.opts.coach = gameState.markCombatTip('first_pause_card');
  const coach = ui.modal.opts.coach;
  const safeId = card.options.find((o) => o.risk === 'safe')?.id;
  return `
    <div class="v2-modal-backdrop v2-interactive v2-card-backdrop" role="dialog" aria-label="Карта паузы">
      <div class="v2-pause-card${card.chapter ? ' nx-tactics' : ''}" data-card-kind="${esc(card.kind)}">
        <div class="v2-pause-title">${esc(card.title)}</div>
        ${coach ? `<div class="v2-prep-cat v2-pause-coach"><img src="${assetUrl('portrait_cat_keeper')}" alt="" /><span>${card.chapter ? 'Время остановилось. Выбери ход для отряда.' : 'Бой встал. Выбери и продолжай. Надёжное отмечено зелёным.'}</span></div>` : ''}
        <div class="v2-pause-options">
          ${card.options.map((o) => `
            <button class="v2-pause-opt risk-${o.risk}${coach && o.id === safeId ? ' coach' : ''}" data-card-opt="${esc(o.id)}" ${o.disabled ? 'disabled' : ''}>
              <img src="${assetUrl(o.icon)}" alt="" />
              ${card.chapter
                ? `<span><b>${esc(o.label)}</b><small>${esc(o.effect)}</small></span>`
                : `<span>${esc(o.label)}</span><i>${o.risk === 'safe' ? 'надёжно' : 'рискованно'}</i>`}
            </button>`).join('')}
        </div>
      </div>
    </div>`;
}

export function bindPauseCard(ui) {
  ui.root.querySelectorAll('[data-card-opt]').forEach((el) => el.addEventListener('click', () => {
    const fn = ui.modal?.opts?.onChoose;
    ui.modal = null;
    ui.render();
    fn?.(el.dataset.cardOpt);
  }));
}

/** «Что сработало» в итоге боя. */
export function whatWorkedHtml(result) {
  const w = result?.whatWorked;
  if (!w) return '';
  const W = contentConfig.whatWorked;
  const lines = [];
  if (result.stats?.budsBurned) lines.push('Огонь сорвал лечение ×' + result.stats.budsBurned);
  if (w.bestReaction?.[1] > 0) {
    const rx = balanceConfig.reactions.find((r) => r.id === w.bestReaction[0]);
    lines.push(W.best.replace('{name}', rx?.name || w.bestReaction[0]).replace('{n}', w.bestReaction[1]));
  }
  for (const c of w.cards || []) lines.push(W.card.replace('{label}', balanceConfig.pauseCards.options[c.option]?.label || c.option));
  if (w.charmsUsed) lines.push(W.charms.replace('{n}', w.charmsUsed));
  for (const pid of Object.keys(w.autoPotions || {})) lines.push(W.potion.replace('{name}', balanceConfig.potions[pid]?.name || pid));
  if (!lines.length) return '';
  return `<div class="v2-what-worked"><b>${esc(W.title)}</b>${lines.map((l) => `<div>${esc(l)}</div>`).join('')}</div>`;
}
