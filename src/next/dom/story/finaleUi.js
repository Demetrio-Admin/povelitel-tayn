/**
 * src/next/dom/story/finaleUi.js — окна финала главы 1 (новая версия, этап 11; config/chapter1.finale.js).
 *
 *   yasna_letter  письмо Ясны у колеса мельницы: «Не ищи меня. Ткач идёт за тем, кто не спит. Береги кота.»
 *   mirra_scroll  свиток Мирры из Ведьмина Града: приглашение (принесла бумажная птица)
 *   chapter_end   «Глава I «Иней» пройдена»: что сделано за главу и что дальше
 *
 * Окна только показывают; что меняется в хранилище — решает режиссёр (scenes/glades.js) в onClose.
 */
import { gameState } from '../../game/GameState.js';
import { YASNA_LETTER, MIRRA_SCROLL, CHAPTER_END, millAfterword } from '../../config/chapter1.finale.js';
import { lineOf } from '../../config/prologue.js';
import { assetUrl, esc } from '../uiKit.js';

/** url() в CSS-переменной считается от файла стилей, а не от страницы: путь к картинке — полный. */
const absUrl = (u) => (u ? new URL(u, document.baseURI).href : '');

const g = () => gameState.data;
const L = (t) => esc(lineOf(t, g().heroGender));

/** Письмо Ясны: старый лист с сургучом, почерк — наклонный. */
export function yasnaLetterHtml() {
  const lines = YASNA_LETTER.text.split(/(?=Мотылёк|Береги кота)/);
  return `
    <div class="v2-modal-backdrop v2-interactive nx-finale nx-letter-wrap" role="dialog" aria-label="${esc(YASNA_LETTER.title)}">
      <div class="nx-letter" data-yasna-letter>
        <i class="nx-wax" aria-hidden="true"></i>
        <span class="nx-letter-kicker">${esc(YASNA_LETTER.title)} · у колеса мельницы</span>
        <div class="nx-letter-text">${lines.map((l) => `<p>${esc(l)}</p>`).join('')}</div>
        <span class="nx-letter-sign">${esc(YASNA_LETTER.sign)}</span>
        <button class="v2-btn" data-act="close-modal">Сложить письмо</button>
      </div>
    </div>`;
}

/** Свиток Мирры: печать Ведьмина Града, портрет, приглашение. */
export function mirraScrollHtml() {
  return `
    <div class="v2-modal-backdrop v2-interactive nx-finale nx-scroll-wrap" role="dialog" aria-label="${esc(MIRRA_SCROLL.title)}">
      <div class="nx-scroll" data-mirra-scroll>
        <div class="nx-scroll-head">
          <img src="${assetUrl('portrait_mirra')}" alt="" class="nx-scroll-face" />
          <div><span class="nx-letter-kicker">${esc(MIRRA_SCROLL.title)}</span><b>${esc(MIRRA_SCROLL.from)}</b></div>
        </div>
        <div class="nx-scroll-text">${MIRRA_SCROLL.text.map((t) => `<p>${L(t)}</p>`).join('')}</div>
        <span class="nx-letter-sign">${esc(MIRRA_SCROLL.sign)}</span>
        <button class="v2-btn gold" data-act="close-modal">Прочитано</button>
      </div>
    </div>`;
}

/** Конец главы 1: итоги и что дальше. */
export function chapterEndHtml() {
  const d = g();
  const fams = Object.entries(d.units || {}).filter(([id, u]) => id !== 'hero' && u?.unlocked).length;
  const hearts = (d.worldState?.awakenedGlades || []).filter((x) => /^glade_[1-4]$/.test(x)).length;
  const cases = ['case_hearth_ember', 'case_invisible_thief', 'case_lying_miller_hand', 'case_poisoned_well'].filter((x) => (d.casesCompleted || []).includes(x)).length;
  const best = gameState.bestVictoryLevel || 0;
  const tile = (v, label) => `<div class="nx-end-tile"><b>${esc(v)}</b><span>${esc(label)}</span></div>`;
  return `
    <div class="v2-modal-backdrop v2-interactive nx-finale nx-end-wrap" role="dialog" aria-label="${esc(CHAPTER_END.title)}">
      <div class="nx-end" data-chapter-end style="--end-art:url('${absUrl(assetUrl('bg_hut_yard_day'))}')">
        <span class="nx-letter-kicker">Колдовство</span>
        <h2>${esc(CHAPTER_END.title)}</h2>
        <div class="nx-end-tiles">
          ${tile(`${hearts}/4`, 'Сердец бьётся')}
          ${tile(`${cases}/4`, 'Дел закрыто')}
          ${tile(fams, 'Фамильяров')}
          ${tile(d.heroLevel || 1, 'Уровень')}
          ${best ? tile(best, 'Лучшая победа') : ''}
        </div>
        ${[millAfterword(d.worldState?.chapterChoice), ...CHAPTER_END.lines].filter(Boolean).map((t) => `<p>${L(t)}</p>`).join('')}
        <div class="v2-prep-cat"><img src="${assetUrl('portrait_cat_keeper_proud')}" alt="" /><span>${L(CHAPTER_END.cat)}</span></div>
        <div class="nx-end-acts">
          <button class="v2-btn gold" data-act="close-modal">Остаться в Заречье</button>
          <button class="v2-btn" data-end-journal>Открыть журнал</button>
        </div>
      </div>
    </div>`;
}

export function bindFinaleUi(ui) {
  ui.root.querySelector('[data-end-journal]')?.addEventListener('click', () => {
    ui.closeModal();
    ui.openBook('journal');
  });
}
