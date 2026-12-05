#!/usr/bin/env node
/**
 * tests/e2e/v2-ui-fit.mjs — дизайн v3.4, этап 2: всё видно на телефоне.
 *
 * На двух экранах — 390×844 (обычный телефон) и 360×640 (маленький) — открывает каждое окно и каждую
 * вкладку v2 и проверяет:
 *   - игра во всю высоту телефона (без полос сверху и снизу), окно целиком внутри экрана;
 *   - ничего не вылезает вбок и не обрезано, прокрутки вбок нет;
 *   - прокручивается только тело окна (шапка, вкладки и «Закрыть» на месте), и только у длинных списков;
 *   - окна с вкладками одной высоты на всех вкладках;
 *   - кнопки не меньше 40 px;
 *   - HUD как в основной игре (портрет, уровень, валюты, «Журнал», «Меню», «Взгляд», «Что дальше», кнопка действия)
 *     целиком на экране и не наезжает сам на себя; окно «Меню» целиком видно.
 */

import assert from 'node:assert/strict';
import { withV2Browser } from './v2-harness.mjs';

const WINDOWS = [
  ['cauldron', ['ascend', 'power', 'potions', 'treats']],
  ['altar', ['lunar', 'star', 'dust']],
  ['squad', ['squad', 'amulets']],
  ['map_tower', ['map', 'tower', 'rift']],
  ['grimoire', ['seals', 'cases', 'collection']],
  ['arena', [null]],
  ['shop', ['shop', 'vip', 'trader']],
  ['mill_choice', [null]],
  ['trigger_offers', [null]],
  ['frol', [null]], ['hunt', [null]], ['garden', [null]],
  ['diary', [null], { floor: 5 }],
  ['circle_letter', [null], { letterId: 'letter_1' }],
  ['well_choice', [null]], ['brew_recipe', [null]],
  ['hero_choice', [null]],
  ['summon_reveal', [null], { unitId: 'fam_hedgehog' }],
];

/** Длинные списки: им можно прокручиваться и на большом телефоне. */
const LONG_LISTS = new Set([
  'cauldron_potions', 'squad_squad', 'map_tower_map', 'map_tower_tower', 'grimoire_cases', 'arena', 'hunt',
  'book_familiars', 'book_cases', 'book_tasks', 'book_herbal', 'book_bestiary', 'book_hero', 'book_famcard',
]);
/** Где прокрутка разрешена: тело окна и страница Книги. */
const SCROLLERS = /^\.(v2-modal-body|v2-book-page)\b/;

function measure() {
  const frame = document.querySelector('#v2-frame').getBoundingClientRect();
  const bds = [...document.querySelectorAll('#v2-ui .v2-modal-backdrop')];
  const bd = bds[bds.length - 1];
  if (!bd) return null;
  const box = bd.querySelector(':scope > :not([aria-hidden])') || bd;
  const br = box.getBoundingClientRect();
  const desc = (el) => (typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).join('.')}` : el.tagName.toLowerCase());
  const issues = [];
  if (br.top < frame.top - 1 || br.bottom > frame.bottom + 1 || br.left < frame.left - 1 || br.right > frame.right + 1) {
    issues.push(`окно за краем экрана: ${Math.round(br.top)}..${Math.round(br.bottom)} при экране ${Math.round(frame.top)}..${Math.round(frame.bottom)}`);
  }
  const scrolls = [];
  for (const el of [box, ...box.querySelectorAll('*')]) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    if (el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 2) {
      if (cs.overflowY === 'auto' || cs.overflowY === 'scroll') scrolls.push({ el: desc(el), extra: el.scrollHeight - el.clientHeight });
      else if (cs.overflowY === 'hidden' || cs.overflowY === 'clip') issues.push(`обрезано по высоте: ${desc(el)}`);
    }
    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2) {
      if (cs.overflowX === 'auto' || cs.overflowX === 'scroll') issues.push(`прокрутка вбок: ${desc(el)}`);
      else if ((cs.overflowX === 'hidden' || cs.overflowX === 'clip') && !/ellipsis/.test(cs.textOverflow)) issues.push(`обрезано вбок: ${desc(el)}`);
    }
    const r = el.getBoundingClientRect();
    if (r.width > 0 && cs.position !== 'absolute' && cs.position !== 'fixed' && (r.right > br.right + 1 || r.left < br.left - 1)) {
      issues.push(`вылезает за край окна: ${desc(el)}`);
    }
  }
  for (const b of box.querySelectorAll('button')) {
    const r = b.getBoundingClientRect();
    if (r.width && (r.width < 39.5 || r.height < 39.5)) issues.push(`кнопка меньше 40 px: ${desc(b)} «${b.textContent.trim().slice(0, 16)}» ${Math.round(r.width)}×${Math.round(r.height)}`);
  }
  const close = box.querySelector('[data-act="close-modal"]');
  if (close) {
    const r = close.getBoundingClientRect();
    if (r.top < frame.top || r.bottom > frame.bottom) issues.push('«Закрыть» за краем экрана');
  }
  return { h: Math.round(br.height), tabs: box.querySelectorAll('[data-tab]').length, issues: [...new Set(issues)], scrolls };
}

async function checkSize(width, height) {
  const small = height < 700;
  await withV2Browser(async ({ page, open }) => {
    await open('?preset=rich&go=hub', 'MapScene');
    await page.waitForTimeout(800);
    const fb = await page.locator('#v2-frame').boundingBox();
    assert.ok(Math.abs(fb.height - height) < 2 && Math.abs(fb.width - width) < 2, `${width}×${height}: игра во весь экран, без полос (${fb.width}×${fb.height})`);

    const problems = [];
    const check = async (label) => {
      await page.waitForTimeout(150);
      // Окно меряем после появления (анимации «выскакивания» уменьшают кнопки на первые полсекунды)
      await page.evaluate(() => Promise.all(document.getAnimations()
        .filter((a) => a.effect?.getTiming?.().iterations !== Infinity)
        .map((a) => a.finished.catch(() => {}))));
      const m = await page.evaluate(measure);
      assert.ok(m, `${label}: окно открылось`);
      for (const i of m.issues) problems.push(`${label}: ${i}`);
      for (const s of m.scrolls) {
        if (!SCROLLERS.test(s.el)) problems.push(`${label}: прокручивается не тело окна, а ${s.el}`);
        else if (!LONG_LISTS.has(label) && s.extra > (small ? 12 : 2)) problems.push(`${label}: короткое окно прокручивается на ${s.extra} px`);
      }
      return m;
    };

    for (const [name, tabs, opts] of WINDOWS) {
      const heights = new Set();
      for (const tab of tabs) {
        await page.evaluate(([n, t, o]) => {
          const ui = window.__koldovstvoV2.ui;
          ui.closeModal();
          ui.openModal(n, { ...(o || {}), ...(t ? { tab: t } : {}) });
        }, [name, tab, opts]);
        const m = await check(`${name}${tab ? `_${tab}` : ''}`);
        // Вкладки, которых у игрока ещё нет, окно не показывает: сравниваем высоту только при полосе вкладок
        if (m.tabs > 1) heights.add(m.h);
      }
      if (heights.size) assert.equal(heights.size, 1, `${width}×${height} ${name}: окно с вкладками одной высоты (${[...heights].join(', ')})`);
    }
    // Окна Книги: профиль героя и Журнал (с закладками) — одной высоты на всех закладках; разделы меню — по содержимому
    const bookTabs = await page.evaluate(() => window.__koldovstvoV2.state.bookTabs);
    const bookHeights = {};
    const bookCheck = async (label) => {
      const m = await check(label);
      const g = await page.evaluate(() => (document.querySelectorAll('[data-book-tab]').length > 1 ? window.__koldovstvoV2.ui.bookGroup : null));
      if (g) (bookHeights[g] ||= new Set()).add(m.h);
    };
    for (const t of bookTabs) {
      await page.evaluate((tab) => { const ui = window.__koldovstvoV2.ui; ui.closeModal(); ui.openBook(tab); }, t);
      await bookCheck(`book_${t}`);
    }
    for (const g of ['familiars', 'herbal', 'bestiary', 'settings']) {
      await page.evaluate((grp) => { const ui = window.__koldovstvoV2.ui; ui.closeModal(); ui.openBook(null, grp); }, g);
      await bookCheck(`book_${g}`);
    }
    await page.evaluate(() => { const ui = window.__koldovstvoV2.ui; ui.closeModal(); ui.openBook('familiars'); ui.famCard = 'fam_badger'; ui.render(); });
    await bookCheck('book_famcard');
    for (const [g, hs] of Object.entries(bookHeights)) {
      assert.equal(hs.size, 1, `${width}×${height}: окно Книги «${g}» одной высоты на всех закладках (${[...hs].join(', ')})`);
    }
    await page.evaluate(() => { const ui = window.__koldovstvoV2.ui; ui.famCard = null; ui.closeModal(); });

    // HUD как в основной игре: всё на экране, ничего не наезжает друг на друга, кнопки не меньше 40 px; меню целиком видно
    await page.evaluate(() => {
      const ui = window.__koldovstvoV2.ui;
      const st = ui.stage;
      st._updateFocus = () => {};
      ui.setWorldFocus({ id: 'test', label: 'Поговорить', icon: 'ui_act_talk' });
    });
    const hud = await page.evaluate(() => {
      const frame = document.querySelector('#v2-frame').getBoundingClientRect();
      const q = (sel) => document.querySelector(sel)?.getBoundingClientRect();
      const parts = {
        portrait: '.v2-hud-portrait', level: '.v2-hud-level', caption: '.v2-hud-caption', res: '.v2-hud-res', loc: '.v2-hud .v2-loc-pill',
        journal: '[data-act="open-book"]', menu: '[data-act="open-menu"]', sight: '.v2-sight-btn', goal: '.v2-next-goal', action: '.v2-ctx-btn',
      };
      const issues = [];
      const boxes = {};
      for (const [k, sel] of Object.entries(parts)) {
        const r = q(sel);
        if (!r) { issues.push(`нет ${k}`); continue; }
        boxes[k] = r;
        if (r.left < frame.left - 1 || r.right > frame.right + 1 || r.top < frame.top - 1 || r.bottom > frame.bottom + 1) issues.push(`${k} за краем экрана`);
      }
      const hit = (a, b) => a && b && a.left < b.right - 1 && a.right > b.left + 1 && a.top < b.bottom - 1 && a.bottom > b.top + 1;
      for (const [a, b] of [['caption', 'res'], ['level', 'res'], ['res', 'journal'], ['res', 'menu'], ['loc', 'menu'], ['loc', 'journal'],
        ['portrait', 'level'], ['sight', 'goal'], ['action', 'goal'], ['action', 'menu']]) {
        if (hit(boxes[a], boxes[b])) issues.push(`${a} наезжает на ${b}`);
      }
      for (const k of ['portrait', 'journal', 'menu', 'sight', 'goal', 'action']) {
        const r = boxes[k];
        if (r && (r.width < 39.5 || r.height < 39.5)) issues.push(`${k} меньше 40 px: ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
      return issues;
    });
    for (const i of hud) problems.push(`hud: ${i}`);
    await page.click('[data-act="open-menu"]');
    const menu = await page.evaluate(() => {
      const frame = document.querySelector('#v2-frame').getBoundingClientRect();
      const p = document.querySelector('.v2-menu-panel').getBoundingClientRect();
      const issues = [];
      if (p.left < frame.left || p.right > frame.right || p.top < frame.top || p.bottom > frame.bottom) issues.push('меню за краем экрана');
      for (const b of document.querySelectorAll('.v2-menu-panel button')) {
        const r = b.getBoundingClientRect();
        if (r.width < 39.5 || r.height < 39.5) issues.push(`кнопка меню меньше 40 px: «${b.textContent.trim()}»`);
        if (r.bottom > p.bottom + 1 || r.right > p.right + 1) issues.push(`кнопка за краем меню: «${b.textContent.trim()}»`);
      }
      return issues;
    });
    for (const i of menu) problems.push(`menu: ${i}`);
    await page.click('[data-act="open-menu"]');

    // Бой: «Сборы», карта паузы и итог
    await open('?preset=after_glade_3&go=combat:glade_4:guard_4', 'CombatScene');
    await page.waitForSelector('.v2-prep');
    await check('prep');
    await page.click('[data-act="prep-go"]');
    await page.evaluate(() => { window.__koldovstvoV2.game.scene.getScene('CombatScene').speedMult = 2; });
    await page.waitForSelector('.v2-pause-card', { timeout: 60000 });
    await check('pause_card');
    await page.locator('[data-card-opt]').first().click();
    await page.evaluate(() => {
      const sc = window.__koldovstvoV2.game.scene.getScene('CombatScene');
      sc.autoEnabled = true; sc.engine.controlMode = 'auto'; sc.speedMult = 3;
    });
    await page.waitForSelector('[data-act="combat-continue"]', { timeout: 120000 });
    await check('combat_result');

    assert.deepEqual(problems, [], `${width}×${height}: окна должны помещаться в экран`);
    console.log(`  ✓ ${width}×${height}: ${WINDOWS.reduce((n, w) => n + w[1].length, 0) + bookTabs.length + 8} окон и вкладок, HUD и меню помещаются, без лишней прокрутки`);
  }, { viewport: { width, height } });
}

await checkSize(390, 844);
await checkSize(360, 640);
