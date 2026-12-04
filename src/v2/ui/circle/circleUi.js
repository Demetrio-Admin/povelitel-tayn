/**
 * src/v2/ui/circle/circleUi.js — этап 9: окно «Круг ведьм» (бывшая Арена, один рейтинг), письма
 * Матрёны о Ясне, страница «Сны» в Книге (пересмотр снов, тайник дня).
 */

import { gameState } from '../../state/GameState.js';
import { CIRCLE } from '../../state/systems/circle.js';
import { gladeTitle } from '../../state/systems/dreams.js';
import { itemIcon } from '../daily/dailyUi.js';
import { assetUrl, esc, fmtDur } from '../uiKit.js';
import { playDreamInScene } from '../../scenes/hubYard.js';

const chips = (reward) => Object.entries(reward || {})
  .filter(([k]) => k !== 'maxRank')
  .map(([k, v]) => `<span class="v2-reward-chip"><img src="${itemIcon(k)}" alt="" />${v}</span>`).join('');

export function circleHtml() {
  const s = gameState.data;
  const msk = gameState.mskInfo;
  const c = gameState.circle;
  const title = gameState.circleTitle;
  const attempts = gameState.arenaAttacksRemaining;
  const canPayout = s.arena.lastPayoutDate !== msk.dateStr;
  const tier = gameState.circlePayoutTier();
  const opponents = gameState.getArenaOpponents();
  const board = gameState.getLeaderboard('arena').slice(0, 8);
  const letters = gameState.circleLetters;
  return `
    <div class="v2-circle-head" style="background-image:linear-gradient(rgba(20, 12, 30, 0.55), rgba(20, 12, 30, 0.85)), url(${assetUrl('bg_circle')})" data-circle>
      <img class="v2-circle-frame" src="${assetUrl(title.frame)}" alt="" />
      <div>
        <b>Место в Круге: #${s.arena.rankPos}</b>
        <span>${esc(title.name)} · побед ${c.wins}</span>
      </div>
    </div>
    <div class="v2-card">
      <div class="v2-row">
        <span class="v2-muted">Выплата в 20:00 МСК (через ${fmtDur(msk.secToPayout)})</span>
        <button class="v2-mini-btn ${canPayout ? 'emerald' : ''}" data-act="claim-arena-payout" ${canPayout ? '' : 'disabled'}>${canPayout ? 'Забрать' : 'Получено'}</button>
      </div>
      <div class="v2-task-reward">${chips(tier)}</div>
      <div class="v2-muted">Поединков сегодня: <b>${attempts}</b> · за победу ${CIRCLE.winSigns} знака Круга</div>
    </div>
    ${opponents.map((opp) => `
      <div class="v2-card">
        <div class="v2-row">
          <div><b>#${opp.rankPos} ${esc(opp.nickname)}</b><div class="v2-muted">Сила отряда ${opp.power}</div></div>
          <button class="v2-mini-btn ${attempts > 0 ? 'accent' : ''}" data-arena-fight="${opp.id}" ${attempts > 0 ? '' : 'disabled'}>Вызвать</button>
        </div>
      </div>`).join('')}
    <div class="v2-card" data-circle-shop>
      <div class="v2-row"><b>Лавка знаков Круга</b><span class="v2-reward-chip"><img src="${itemIcon('circle_sign')}" alt="" />${gameState.itemQty('circle_sign')}</span></div>
      ${gameState.circleShop.map((o) => `
        <div class="v2-row">
          <span>${esc(o.label)} <span class="v2-muted">(${o.left} на неделе)</span></span>
          <button class="v2-mini-btn" data-circle-shop-buy="${o.id}" ${o.left > 0 && gameState.itemQty('circle_sign') >= o.price ? '' : 'disabled'}>${o.price} знаков</button>
        </div>`).join('')}
    </div>
    <div class="v2-card" data-circle-letters>
      <b>Письма Матрёны</b>
      ${letters.map((l) => l.open
        ? `<button class="v2-mini-btn ${l.read ? '' : 'accent'}" data-circle-letter="${l.id}">${esc(l.title)}${l.read ? '' : ' •'}</button>`
        : `<div class="v2-muted">${esc(l.title)} — после ${l.wins} побед</div>`).join('')}
    </div>
    <div class="v2-card v2-rating">
      <b>Рейтинг Круга</b>
      ${board.map((r) => `<div class="v2-rating-row ${r.isMe ? 'is-me' : ''}"><span>${r.rankPos}</span><b>${esc(r.nickname)}</b><span>${r.power}</span></div>`).join('')}
    </div>`;
}

export function circleLetterHtml(letterId) {
  const l = gameState.circleLetters.find((x) => x.id === letterId);
  if (!l) return '';
  return `
    <div class="v2-modal-backdrop v2-interactive v2-diary" role="dialog" aria-label="${esc(l.title)}">
      <div class="v2-recipe-page v2-diary-sheet" data-letter-sheet>
        <img src="${assetUrl('ui_matryona_letter')}" alt="" class="v2-diary-art" />
        <b>${esc(l.title)}</b>
        <p>${esc(l.text)}</p>
        <button class="v2-btn" data-act="close-modal">Закрыть</button>
      </div>
    </div>`;
}

/** Страница «Сны» в Книге: просмотренные сны (пересмотр), сегодняшний тайник. */
export function dreamsBookHtml() {
  const cache = gameState.dreamCache;
  const list = gameState.dreamArchive;
  return `
    ${cache ? `
      <div class="v2-card v2-dream-cache" data-dream-cache-card>
        <b>${cache.big ? '★ ' : ''}Сонный тайник дня</b>
        <div class="v2-muted">Поляна «${esc(gladeTitle(cache.glade))}», до полуночи МСК</div>
        <div class="v2-task-reward">${chips(cache.reward)}</div>
        <button class="v2-mini-btn accent" data-dream-cache-go="${cache.zoneId}">Идти к тайнику</button>
      </div>` : ''}
    <div class="v2-card">
      <b>Сны Ясны</b>
      <div class="v2-muted">Один сон каждое утро. Сны главы: ${list.filter((d) => d.seen).length} из ${list.length}.</div>
    </div>
    <div class="v2-dream-list">
      ${list.map((d) => d.seen ? `
        <button class="v2-dream-tile" data-dream-replay="${d.id}">
          <img src="${assetUrl(d.art)}" alt="" />
          <span>${d.no}. ${esc(d.title)}</span>
        </button>` : `
        <div class="v2-dream-tile is-locked"><span>${d.no}. Ещё не снился</span></div>`).join('')}
    </div>`;
}

export function bindCircleUi(ui) {
  const q = (sel) => ui.root.querySelectorAll(sel);
  q('[data-circle-shop-buy]').forEach((el) => el.addEventListener('click', () => {
    const r = gameState.act('circle_shop_buy', { offerId: el.dataset.circleShopBuy });
    if (r.ok) ui.showToast('Куплено в лавке Круга');
    ui.render();
  }));
  q('[data-circle-letter]').forEach((el) => el.addEventListener('click', () => {
    const letterId = el.dataset.circleLetter;
    gameState.act('read_circle_letter', { letterId });
    ui.openModal('circle_letter', { letterId, onClose: () => ui.openModal('arena') });
  }));
  q('[data-dream-replay]').forEach((el) => el.addEventListener('click', () => {
    const dream = gameState.dreamById(el.dataset.dreamReplay);
    const scene = ui.worldCtx?.scene;
    if (!dream || !scene) return;
    ui.closeModal();
    playDreamInScene(scene, ui, dream, false);
  }));
  q('[data-dream-cache-go]').forEach((el) => el.addEventListener('click', () => {
    const go = ui.worldCtx?.onTravel;
    ui.closeModal();
    go?.(`zone:${el.dataset.dreamCacheGo}`);
  }));
}
