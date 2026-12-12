/**
 * src/v2/ui/book/familiarCard.js — карточка фамильяра в Книге Ясны (этап 2, дизайн v3.3 раздел 12).
 * Стихия и путь, звёзды, уровень и опыт, лакомства, 6 вещей ранга с «Идти», «Обряд», особый приём, связки.
 */

import balanceConfig from '../../game/config.js';
import { getRankDef } from '../../../../engine/combatSim.js';
import { gameState } from '../../game/GameState.js';
import { xpToNext } from '../../game/systems/familiars.js';
import { ITEM_NAMES, assetUrl, esc, isStandIn } from '../uiKit.js';

const FAM = balanceConfig.familiars;

function iconOrGlyph(key, label) {
  return isStandIn(key) || !key
    ? `<span class="v2-glyph" title="${esc(label)}">${esc(label.slice(0, 1))}</span>`
    : `<img src="${assetUrl(key)}" alt="" title="${esc(label)}" />`;
}

export function elementBadge(fid) {
  const m = FAM.units[fid];
  const el = FAM.elements[m.element];
  const path = FAM.paths[m.path];
  return `<span class="v2-fam-meta">${iconOrGlyph(el.icon, el.name)}${iconOrGlyph(path.icon, path.name)}
    <span class="v2-rarity rarity-${m.rarity}">${esc(FAM.rarities[m.rarity].name)}</span></span>`;
}

function xpBar(level, xp) {
  const need = xpToNext(balanceConfig, level);
  const pct = Math.min(100, Math.round((xp / need) * 100));
  return `<div class="v2-xp"><span style="width:${pct}%"></span><i>${xp}/${need}</i></div>`;
}

export function heroLevelHtml() {
  const s = gameState.data;
  return `<div class="v2-card v2-hero-level"><div class="v2-row"><b>Уровень героя ${s.heroLevel || 1}</b>
    <span class="v2-muted">без предела</span></div>${xpBar(s.heroLevel || 1, s.heroXp || 0)}
    <div class="v2-muted">Опыт дают все бои. Кошмары на 10 уровней слабее дают лишь 10%.</div></div>`;
}

function slotHtml(fid, idx) {
  const info = gameState.rankSlotInfo(fid, idx);
  if (!info) return '';
  const name = info.item?.name || info.slot.kind;
  const icon = info.item?.icon;
  const lack = info.missing[0];
  const canBrew = !info.done && !info.missing.length && !info.coinsShort;
  let act = '';
  if (info.done) act = '<span class="v2-tag-chip">✓</span>';
  else if (canBrew) act = `<button class="v2-mini-btn accent" data-fam-brew="${idx}">Сварить</button>`;
  else if (lack && lack.go.kind === 'glade') act = `<button class="v2-mini-btn" data-go-glade="${lack.go.id}" title="${esc(ITEM_NAMES[lack.id] || lack.id)}">Идти</button>`;
  else if (lack) act = `<span class="v2-muted">${lack.go.kind === 'glade_locked' ? 'дальше по сюжету' : 'у Торговца'}</span>`;
  else act = `<span class="v2-muted">нужно ${info.coinsShort} м.</span>`;
  const need = Object.entries(info.slot.items).map(([k, v]) => `${esc((ITEM_NAMES[k] || k).split(' ')[0])} ${gameState.itemQty(k)}/${v}`).join(', ');
  return `<div class="v2-rank-slot ${info.done ? 'done' : ''}">
    ${iconOrGlyph(icon, name)}
    <div><b>${esc(name)}</b><span class="v2-muted">${info.done ? 'впитана' : `${info.slot.coins} м., ${need}`}</span></div>
    ${act}</div>`;
}

export function familiarCardHtml(fid) {
  const s = gameState.data;
  const u = s.units[fid];
  const def = balanceConfig.units[fid];
  const m = FAM.units[fid];
  if (!u || !def || !m) return '';
  const rankDef = getRankDef(balanceConfig, u.rank);
  const st = u.unlocked ? gameState.unitStats(fid) : null;
  const treats = Object.entries(balanceConfig.levels.treats);
  const capped = (u.level || 1) >= gameState.heroLevel;
  const allDone = rankDef.slots.length > 0 && u.cauldronSlots.every(Boolean);
  const bonds = gameState.bondsFor(fid);
  const needShards = gameState.nextStarShardsCost(fid);
  return `
    <div class="v2-fam-detail rank-${u.rank}" data-fam-detail="${fid}">
      <div class="v2-row"><button class="v2-mini-btn" data-fam-back>← Отряд</button>${elementBadge(fid)}</div>
      <div class="v2-fam-detail-head">
        <img src="${assetUrl(`${fid}_idle`)}" alt="" />
        <div>
          <b>${esc(def.name)}</b>
          <span class="v2-fam-stars">${'★'.repeat(u.stars || 1)}<i>${'★'.repeat(6 - (u.stars || 1))}</i></span>
          <span class="v2-rank-chip" style="--rank:${rankDef.color || '#ccc'}">${esc(rankDef.name)}</span>
          ${st ? `<span class="v2-muted">Здоровье ${st.maxHp} • Удар ${st.atk} • Защита ${st.def}</span>` : ''}
        </div>
      </div>
      <details class="v2-card" data-fold="talent"><summary>${esc(m.special.name)}</summary><div>${esc(m.special.text)}</div>
        <div class="v2-muted">${esc(FAM.paths[m.path].name)}: ${esc(FAM.paths[m.path].text)}. Где взять осколки: ${esc(m.shardSources)}</div></details>
      ${u.unlocked ? `
      <div class="v2-card">
        <div class="v2-row"><b>Уровень ${u.level || 1}</b><span class="v2-muted">${capped ? 'выше героя нельзя' : `до ${gameState.heroLevel}`}</span></div>
        ${xpBar(u.level || 1, u.xp || 0)}
        <details data-fold="treats"><summary>Лакомства для опыта</summary><div class="v2-subtabs">${treats.map(([tid, t]) => `<button class="v2-mini-btn" data-feed-treat="${tid}" ${capped || !gameState.itemQty(tid) ? 'disabled' : ''}>${esc(t.name)} ×${gameState.itemQty(tid)}</button>`).join('')}</div></details>
      </div>
      <div class="v2-card">
        <div class="v2-row"><b>Ранг: ${esc(rankDef.name)}</b><span class="v2-muted">${u.cauldronSlots.filter(Boolean).length}/6</span></div>
        ${rankDef.nextRank ? '<div class="v2-muted">Свари шесть вещей и проведи обряд. Новый ранг усилит спутника.</div>' : ''}
        <div class="v2-rank-slots">${rankDef.slots.map((_, i) => slotHtml(fid, i)).join('')}</div>
        <button class="v2-btn gold" data-fam-ascend ${allDone ? '' : 'disabled'}>${rankDef.nextRank ? `Обряд → ${esc(getRankDef(balanceConfig, rankDef.nextRank).name)}` : 'Высший ранг'}</button>
      </div>` : `<div class="v2-card">Осколки ${u.shards}/${needShards ?? '—'}</div>`}
      ${needShards != null && u.unlocked ? `<button class="v2-mini-btn ${u.shards >= needShards ? 'accent' : ''}" data-promote-star="${fid}" ${u.shards >= needShards ? '' : 'disabled'}>Звезда: осколки ${u.shards}/${needShards}</button>` : ''}
      ${bonds.length ? `<div class="v2-card"><b>Связки</b>${bonds.map((b) => `
        <div class="v2-bond ${b.active ? 'is-active' : ''}"><b>${esc(b.name)}</b> <span class="v2-muted">${b.owned}/${b.members.length}</span><div>${esc(b.text)}</div>
        <div class="v2-muted">${b.members.map((id) => esc(balanceConfig.units[id].name.split(' ').pop())).join(' + ')}</div></div>`).join('')}</div>` : ''}
    </div>`;
}

export function bindFamiliarCard(ui) {
  const root = ui.root;
  const fid = ui.famCard;
  root.querySelector('[data-fam-back]')?.addEventListener('click', () => { ui.famCard = null; ui.render(); });
  root.querySelectorAll('[data-feed-treat]').forEach((el) => el.addEventListener('click', () => {
    const r = gameState.act('feed_treat', { unitId: fid, treatId: el.dataset.feedTreat });
    if (r.ok) ui.showToast(`Уровень ${r.level}`);
    ui.render();
  }));
  root.querySelectorAll('[data-fam-brew]').forEach((el) => el.addEventListener('click', () => {
    gameState.act('brew_slot', { unitId: fid, slotIdx: Number(el.dataset.famBrew) });
    ui.render();
  }));
  root.querySelector('[data-fam-ascend]')?.addEventListener('click', () => {
    const r = gameState.act('ascend', { unitId: fid });
    if (r.ok) ui.showToast(`Обряд пройден: ${getRankDef(balanceConfig, r.rank).name}`);
    ui.render();
  });
  root.querySelectorAll('[data-go-glade]').forEach((el) => el.addEventListener('click', () => {
    ui.closeModal?.();
    ui.worldCtx?.onTravel?.(el.dataset.goGlade);
  }));
}
