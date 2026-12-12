/**
 * src/next/dom/story/coldOpen.js — ночь пролога и сон Ясны поверх мира (новая версия, этап 8; дизайн, раздел 10.1–10.2).
 *
 * Картина-слой DOM над холстом и HUD: из темноты идёт снег, в тумане летят мотыльки, звучит одна строка — голос Ясны или
 * подпись сна; у ночи пролога — волна инея по экрану и название главы. Касание пропускает (не раньше чем через полсекунды:
 * случайное касание из меню не съедает сцену). Без Phaser: слой сам себя убирает и зовёт onDone({ skipped }).
 */
import { assetUrl, esc } from '../uiKit.js';
import { audioAnchors } from '../audio/AudioAnchors.js';

const rand = (a, b) => a + Math.random() * (b - a);

/** Снег, мотыльки и туман — набор span с разными задержками (анимации — в v2.css, раздел «Этап 8»). */
function particles(fx = []) {
  const set = new Set(fx);
  let html = '';
  if (set.has('snow')) for (let i = 0; i < 36; i++) html += `<span class="v2-so-snow" style="left:${rand(0, 100).toFixed(1)}%;animation-delay:${rand(-9, 0).toFixed(2)}s;animation-duration:${rand(6, 11).toFixed(2)}s;--s:${rand(0.5, 1.3).toFixed(2)}"></span>`;
  if (set.has('moths')) for (let i = 0; i < 8; i++) html += `<span class="v2-so-moth" style="left:${rand(8, 92).toFixed(1)}%;animation-delay:${(i * 0.6).toFixed(2)}s;animation-duration:${rand(6, 9).toFixed(2)}s"></span>`;
  if (set.has('fog')) for (let i = 0; i < 6; i++) html += `<span class="v2-so-fog" style="top:${rand(10, 85).toFixed(1)}%;left:${rand(-20, 60).toFixed(1)}%;animation-delay:${(i * 0.4).toFixed(2)}s"></span>`;
  if (set.has('candle')) html += '<span class="v2-so-candle"></span>';
  if (set.has('moon')) html += '<span class="v2-so-moon"></span>';
  return html;
}

/**
 * Проигрывает сцену. opts:
 *   kind      'night' — ночь пролога (голос Ясны, волна инея, название главы) | 'dream' — сон (картина и подпись)
 *   art       ключ картины (сон); у ночи — тёмный двор
 *   voice     строка голоса (ночь) · title, caption — заголовок и подпись (сон), chapter — подзаголовок ночи
 *   tint      цвет тумана · fx — ['snow','moths','fog','candle','moon'] · durationMs · hint · focus [x, y] (0..1)
 *   onExit() — до затухания или при отмене; onDone({ skipped }) — только после затухания.
 * Возвращает { skip(), cancel(), el }.
 */
export function playColdOpen(opts = {}) {
  const host = document.getElementById('v2-frame') || document.body;
  const night = opts.kind === 'night';
  const dur = opts.durationMs || (night ? 10500 : 10000);
  const tint = typeof opts.tint === 'string' ? `#${opts.tint.replace(/^0x/, '').padStart(6, '0')}` : '#b59cff';
  const art = opts.art ? assetUrl(opts.art) : '';
  const [fx, fy] = opts.focus || [0.5, 0.45];
  const el = document.createElement('div');
  el.className = `v2-story-open ${night ? 'is-night' : 'is-dream'}`;
  el.setAttribute('role', 'button');
  el.setAttribute('aria-label', night ? 'Пропустить вступление' : 'Проснуться');
  el.style.setProperty('--tint', tint);
  el.style.setProperty('--dur', `${dur}ms`);
  el.style.setProperty('--fx', `${Math.round(fx * 100)}%`);
  el.style.setProperty('--fy', `${Math.round(fy * 100)}%`);
  el.innerHTML = `
    ${art ? `<div class="v2-so-art" style="background-image:url('${art}')"></div>` : ''}
    <div class="v2-so-veil"></div>
    <div class="v2-so-fx">${particles(opts.fx || (night ? ['snow', 'fog'] : ['fog', 'moths']))}</div>
    ${night ? '<div class="v2-so-frost"></div>' : ''}
    ${night ? `
      <div class="v2-so-voice"><p>«${esc(opts.voice || '')}»</p><span>голос Ясны</span></div>
      <div class="v2-so-title"><h1>${esc(opts.title || 'Колдовство')}</h1><p>${esc(opts.chapter || '')}</p></div>`
    : `<div class="v2-so-caption"><b>${esc(opts.title || '')}</b><p>${esc(opts.caption || '')}</p></div>`}
    <div class="v2-so-hint">${esc(opts.hint || 'Коснись, чтобы продолжить')}</div>`;
  host.appendChild(el);
  const born = performance.now();
  let finished = false;
  // Если загрузка заняла часть показа строки, дадим Ясне договорить до
  // заголовка главы. После исчезновения строки и при пропуске не начинаем.
  // Без звука и при ошибке загрузки заставка идёт по исходному таймеру.
  const stopVoice = night ? audioAnchors.playLine(opts.voice, 0.72, remaining => {
    const elapsed = performance.now() - born;
    if (finished || !el.isConnected || elapsed >= 5000) return false;
    const extra = Math.ceil(elapsed + remaining + 200 - 5000);
    if (extra <= 0) return;
    el.querySelector('.v2-so-voice').style.animationDuration = (4400 + extra) + 'ms';
    el.querySelector('.v2-so-title').style.animationDelay = (5900 + extra) + 'ms';
    el.style.setProperty('--dur', (dur + extra) + 'ms');
    clearTimeout(timer);
    timer = setTimeout(() => finish(false), dur + extra - elapsed);
  }) : null;
  const finish = (skipped) => {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    stopVoice?.();
    opts.onExit?.();
    el.classList.add('is-out');
    setTimeout(() => { el.remove(); opts.onDone?.({ skipped }); }, 520);
  };
  let timer = setTimeout(() => finish(false), dur);
  el.addEventListener('pointerdown', (e) => {
    e.stopPropagation();
    if (performance.now() - born < 600) return;
    finish(true);
  });
  /** Убрать сцену без продолжения (тесты, «Начать заново»): onDone не зовётся. */
  const cancel = () => { if (finished) return; finished = true; clearTimeout(timer); stopVoice?.(); opts.onExit?.(); el.remove(); };
  return { skip: () => finish(true), cancel, el };
}

/** Идёт ли сейчас такая сцена (проверки и тесты). */
export const coldOpenActive = () => !!document.querySelector('.v2-story-open:not(.is-out)');
