/**
 * src/next/dom/hub/wellWindow.js — окно Лунного колодца новой версии (этап 6; дизайн объединённой игры, разделы 3, 6, 13).
 *
 * Колодец стоит во дворе Хижины. Окно — лунная шторка снизу: сверху остаётся мир — колодец и дух Селена рядом с ним
 * (камеру поднимает HubObject). Селена говорит одну строку. Платят песнями колодца, раз в день — даром,
 * без песен — сапфирами (второе касание подтверждает трату). Каждый десятый отклик верный — целый зверь.
 * Призыв — действием хранилища gameState.act('summon'); новый друг получает свой показ и возвращает к колодцу.
 */
import balanceConfig from '../../game/config.js';
import { gameState } from '../../game/GameState.js';
import { SELENA_LINES } from '../../config/hub.js';
import { audioAnchors } from '../audio/AudioAnchors.js';
import { itemIcon, itemName } from '../daily/dailyUi.js';
import { assetUrl, esc, fmtDur } from '../uiKit.js';

const fmt = (n) => Number(n || 0).toLocaleString('ru-RU');
const songWord = (n) => {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return 'песен';
  if (b === 1) return 'песня';
  if (b >= 2 && b <= 4) return 'песни';
  return 'песен';
};
const ODDS_LABEL = {
  base_familiar_full: 'Фамильяр целиком',
  base_familiar_shards: 'Осколки фамильяра',
  treat: 'Лакомство',
  resource_bundle: 'Рунная пыль ×5',
  combat_potion: 'Боевое зелье',
};

/** Чем платить за ×1 и ×10 — тот же порядок, что в summonAltar: даром раз в день, песни, сапфиры. */
export function wellPrice(count) {
  const d = gameState.data;
  const cfg = balanceConfig.altars.lunar;
  const pulls = d.altars?.lunarPulls || 0;
  const freeIn = Math.max(0, (d.altars?.lastFreeLunarAt || 0) + cfg.freeCooldownHours * 3600_000 - Date.now());
  if (count === 1 && pulls > 0 && freeIn === 0) return { pay: 'free', label: 'Даром · раз в день', ok: true };
  const songs = d.wellSongs || 0;
  if (songs >= count) return { pay: 'songs', label: `${count} ${songWord(count)}`, ok: true };
  const gems = count === 10 ? cfg.tenSapphires : cfg.singleSapphires;
  if ((d.sapphires || 0) >= gems) return { pay: 'sapphires', gems, label: `${fmt(gems)} сапфиров`, ok: true };
  return { pay: 'none', label: count === 1 ? 'Нужна песня' : `Нужно ${count} песен`, ok: false, freeIn: count === 1 && pulls > 0 ? freeIn : 0 };
}

const unitName = (id) => balanceConfig.units[id]?.name || id;

function dropCard(d) {
  if (d.kind === 'familiar') {
    return `<div class="nx-well-drop ${d.isNew ? 'is-new' : 'is-full'}">
      <img src="${assetUrl(`${d.unitId}_icon`)}" alt="" /><b>${esc(unitName(d.unitId))}</b><span>${d.isNew ? 'Новый друг!' : `целиком · +${d.shards} осколков`}</span></div>`;
  }
  if (d.kind === 'shards') {
    return `<div class="nx-well-drop"><img src="${assetUrl(`${d.unitId}_icon`)}" alt="" /><b>${esc(unitName(d.unitId))}</b><span>+${d.shards} осколков</span></div>`;
  }
  if (d.itemId === 'signs') return `<div class="nx-well-drop"><img src="${assetUrl('icon_path_enchanter')}" alt="" /><b>Знаки</b><span>×${d.qty}</span></div>`;
  return `<div class="nx-well-drop"><img src="${itemIcon(d.itemId)}" alt="" /><b>${esc(itemName(d.itemId))}</b><span>×${d.qty}</span></div>`;
}

function selenaLine(ui) {
  if (ui.wellLine) return ui.wellLine;
  const pulls = gameState.data.altars?.lunarPulls || 0;
  if (!pulls) return SELENA_LINES.first;
  if (!wellPrice(1).ok) return SELENA_LINES.empty;
  return SELENA_LINES.idle[(ui.wellSeed || 0) % SELENA_LINES.idle.length];
}

function summonBtn(ui, count) {
  const p = wellPrice(count);
  const confirm = ui.wellConfirm === count && p.pay === 'sapphires';
  const sub = confirm ? `Точно? ${p.label}` : p.label;
  const cls = count === 1 ? 'gold' : 'emerald';
  return `<button class="v2-btn ${cls} nx-well-sing ${confirm ? 'is-confirm' : ''} ${p.pay === 'free' ? 'is-free' : ''}" data-well-summon="${count}" ${p.ok ? '' : 'disabled'}>
    <b>Спеть ×${count}</b><small>${p.pay === 'sapphires' && !confirm ? `<img src="${assetUrl('icon_cur_sapphires')}" alt="" />` : ''}${esc(sub)}</small></button>`;
}

export function wellWindowHtml(ui) {
  const d = gameState.data;
  const cfg = balanceConfig.altars.lunar;
  const pity = d.altars?.lunarPity || 0;
  const left = Math.max(1, gameState.wellPityLeft);
  const pct = Math.round((Math.min(pity, cfg.pityInterval) / cfg.pityInterval) * 100);
  const free = wellPrice(1);
  const pulls = d.altars?.lunarPulls || 0;
  const freeLeft = pulls > 0 ? Math.max(0, (d.altars?.lastFreeLunarAt || 0) + cfg.freeCooldownHours * 3600_000 - Date.now()) : 0;
  const drops = ui.wellDrops || [];
  return `
    <div class="v2-interactive nx-well-backdrop" role="dialog" aria-label="Лунный колодец" data-well>
      <button class="nx-well-sky" data-well-close aria-label="Отойти от колодца"></button>
      <div class="nx-well">
        <div class="nx-well-head">
          <img class="nx-well-portrait" src="${assetUrl('portrait_selena')}" alt="" />
          <div class="nx-well-title"><b>Лунный колодец</b><span>Селена, дух колодца</span></div>
          <button class="v2-close-btn" data-act="close-modal" aria-label="Закрыть">✕</button>
        </div>
        <p class="nx-well-line" data-well-line>«${esc(selenaLine(ui))}»</p>
        <div class="nx-well-purse">
          <span class="nx-well-coin" title="Песни колодца"><img src="${assetUrl('icon_moon_drop')}" alt="" /><b data-well-songs>${fmt(d.wellSongs)}</b><i>${songWord(d.wellSongs || 0)}</i></span>
          <span class="nx-well-coin" title="Сапфиры"><img src="${assetUrl('icon_cur_sapphires')}" alt="" /><b>${fmt(d.sapphires)}</b><i>сапфиры</i></span>
          <span class="nx-well-pity" aria-label="До верного отклика: ${left}"><i style="width:${pct}%"></i><em>${pulls ? `До верного отклика: ${left}` : 'Первый отклик — новый друг'}</em></span>
        </div>
        ${drops.length ? `<div class="nx-well-drops" data-well-drops aria-label="Кто откликнулся">${drops.map(dropCard).join('')}</div>` : ''}
        <div class="nx-well-acts">${summonBtn(ui, 1)}${summonBtn(ui, 10)}</div>
        <div class="nx-well-foot">${free.pay === 'free' ? 'Сегодня колодец откликнется даром.'
          : freeLeft > 0 ? `Даром — через ${esc(fmtDur(freeLeft / 1000))}. Песни приносят задания дня, сны и Башня.`
            : 'Песни приносят задания дня, сны и Башня.'}</div>
        <details class="nx-well-odds" ${ui.wellOddsOpen ? 'open' : ''}>
          <summary>Кто откликается</summary>
          ${gameState.wellOdds.map((o) => `<div class="v2-row"><span>${esc(ODDS_LABEL[o.kind] || o.kind)}</span><b>${o.pct}%</b></div>`).join('')}
          <div class="nx-well-odds-note">Каждый ${cfg.pityInterval}-й отклик верный: придёт целый зверь — по возможности тот, кого у тебя ещё нет.</div>
        </details>
      </div>
    </div>`;
}

/** Колодец спел: новые друзья — по очереди своим показом, потом снова колодец. */
function showFresh(ui, queue) {
  const [id, ...rest] = queue;
  ui.modal = { name: 'summon_reveal', opts: { unitId: id, back: 'well', queue: rest } };
  ui.render();
}

export function bindWellWindow(ui) {
  const root = ui.root;
  root.querySelector('[data-well-close]')?.addEventListener('click', () => ui.closeModal());   // касание мира над шторкой — отойти
  const odds = root.querySelector('.nx-well-odds');
  odds?.addEventListener('toggle', () => { ui.wellOddsOpen = odds.open; });
  root.querySelectorAll('[data-well-summon]').forEach((el) => el.addEventListener('click', () => {
    const count = Number(el.dataset.wellSummon);
    const price = wellPrice(count);
    if (!price.ok) return;
    if (price.pay === 'sapphires' && ui.wellConfirm !== count) {   // сапфиры — только со второго касания
      ui.wellConfirm = count;
      ui.playClick?.();
      ui.render();
      return;
    }
    ui.wellConfirm = null;
    const r = gameState.act('summon', { altar: 'lunar', count });
    if (!r?.ok) {
      ui.wellLine = SELENA_LINES.empty;
      ui.render();
      return;
    }
    audioAnchors.playSummonFlash?.();
    const fresh = r.drops.filter((x) => x.kind === 'familiar' && x.isNew).map((x) => x.unitId);
    ui.wellDrops = r.drops;
    ui.wellLine = fresh.length ? SELENA_LINES.newFriend : r.drops.some((x) => x.kind === 'familiar') ? SELENA_LINES.whole : SELENA_LINES.shards;
    ui.wellSeed = (ui.wellSeed || 0) + 1;
    ui.worldCtx?.wellFlash?.(fresh.length > 0);
    if (fresh.length) showFresh(ui, fresh);
    else ui.render();
  }));
}

/** «Забрать» на показе нового друга: следующий новый — или назад к колодцу. true — показ был из колодца. */
export function wellRevealTake(ui) {
  const o = ui.modal?.opts;
  if (o?.back !== 'well') return false;
  if (o.queue?.length) showFresh(ui, o.queue);
  else { ui.modal = { name: 'well', opts: {} }; ui.render(); }
  return true;
}
