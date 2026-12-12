#!/usr/bin/env node
/**
 * tests/e2e/next-powers.mjs — новая версия, этап 3: пять сил, Взгляд и мана в настоящем браузере.
 * Док мира показывает открытые силы с уровнем (1–5 на клавиатуре), «Взгляд» подсвечивает находки, HUD — только мана,
 * Книга → «Силы» поднимает уровень (мир видит его сразу), в бою — все силы в один ряд с уровнем на кнопке.
 * Проверяется на 390×844 и 360×640.
 *   npm run build && node tests/e2e/next-powers.mjs
 */
import assert from 'node:assert/strict';
import { withNextBrowser, skipPrologue, openCombatPrep } from './next-harness.mjs';

/** Все пять сил, героиня 12-го уровня и запас на прокачку. */
const giveAllPowers = () => {
  const g = window.__witch.game;
  for (const id of ['telekinesis', 'ice', 'whirlwind', 'astral']) g.unlockPower(id);
  g.data.heroLevel = 12;
  g.data.coins = 5000;
  g.addItem('rune_dust', 200);
  g._emit();
};

async function run(viewport, tag) {
  await withNextBrowser(async ({ page, open, shot }) => {
    const W = viewport.width;
    await open('?reset&skipmenu');
    await skipPrologue(page);   // этап 8: пролог проверяет next-prologue.mjs
    // вступление Мирры не открывается посреди проверки (его проверяют свои тесты)
    await page.evaluate(() => { window.__witch.state.markEvent('prologue_seen'); const u = window.__game.scene.getScene('UIScene'); if (u.dlg) u.closeDialogue(true); });
    await page.waitForFunction(() => {
      const s = window.__game.scene.getScene('ExplorationScene');
      const u = window.__game.scene.getScene('UIScene');
      return s.canAct() && u.dockIds().includes('fire') && u.buttons.fire?.badge?.levelText?.text === '2';
    }, null, { timeout: 15000 });

    // После калитки: только Огонь 2-го уровня, HUD без полосы здоровья
    const start = await page.evaluate(() => {
      const u = window.__game.scene.getScene('UIScene');
      return { dock: u.dockIds(), badge: u.buttons.fire?.badge?.levelText?.text, hp: !!u.hpBar, mana: !!u.manaBar, sight: !!u.sightBtn };
    });
    assert.deepEqual(start.dock, ['fire']);
    assert.equal(start.badge, '2');
    assert.equal(start.hp, false, 'полосы здоровья в мире нет');
    assert.ok(start.mana && start.sight, 'мана и «Взгляд» на месте');
    console.log(`  ✓ [${tag}] после урока: Огонь II в доке, мана, «Взгляд», без здоровья`);

    // «Взгляд» с клавиши V: волна, подсветка и строка героини
    // Снимок после обработчика мира в том же событии. Реплика живёт 3,6 с,
    // подсветка — 6 с: между двумя запросами Playwright на медленном GPU она уже исчезала.
    await page.evaluate(() => {
      const s = window.__game.scene.getScene('ExplorationScene');
      const off = window.__witch.bus.on('world:sight', () => {
        off();
        window.__sightCast = { active: s.sightUntil > s.time.now, said: s.speech?.c?.list?.[2]?.text || '' };
      });
    });
    await page.keyboard.press('v');
    await page.waitForFunction(() => !!window.__sightCast, null, { timeout: 15000 });
    const { active, said } = await page.evaluate(() => window.__sightCast);
    assert.ok(active, 'клавиша V включила Взгляд');
    assert.match(said, /^Взгляд:/, `строка героини: ${said}`);
    console.log(`  ✓ [${tag}] «Взгляд»: ${said}`);
    await shot(`next-powers-sight-${tag}`);

    // Все пять сил: док плотнее, у каждой — уровень
    await page.evaluate(giveAllPowers);
    await page.waitForFunction(() => window.__game.scene.getScene('UIScene').dockIds().length === 5, null, { timeout: 15000 });
    const dock = await page.evaluate(() => {
      const u = window.__game.scene.getScene('UIScene');
      return u.dock.filter((s) => s.id).map((s) => ({ id: s.id, x: s.btn.x, r: s.btn.r, lvl: s.btn.badge.levelText.text }));
    });
    assert.deepEqual(dock.map((d) => d.id), ['fire', 'telekinesis', 'ice', 'whirlwind', 'seal']);
    for (let i = 1; i < dock.length; i++) assert.ok(dock[i].x - dock[i - 1].x >= dock[i].r + dock[i - 1].r - 2, 'кнопки сил не налезают друг на друга');
    console.log(`  ✓ [${tag}] пять сил в доке по порядку, кнопки не налезают`);
    await shot(`next-powers-dock-${tag}`);

    // Клавиша 3 — третья сила дока (Лёд)
    await page.evaluate(() => { window.__abilityUsed = null; window.__witch.bus.on('ability:use', (id) => { window.__abilityUsed = id; }); });
    await page.keyboard.press('3');
    await page.waitForFunction(() => window.__abilityUsed, null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => window.__abilityUsed), 'ice');
    console.log(`  ✓ [${tag}] клавиша 3 — Лёд (третья сила дока)`);

    // Книга → «Силы»: пять карточек, прокачка Огня, мир видит уровень
    await page.evaluate(() => window.__game.scene.getScene('UIScene').openPowers());
    await page.locator('.nx-power[data-power="fire"]').waitFor({ timeout: 5000 });
    assert.equal(await page.locator('.nx-power').count(), 5);
    assert.equal(await page.locator('.nx-power.is-locked').count(), 0);
    await shot(`next-powers-book-${tag}`);
    await page.locator('[data-power-up="fire"]').click();
    await page.waitForFunction(() => window.__witch.game.powerLevel('fire') === 3, null, { timeout: 15000 });
    assert.equal(await page.locator('.nx-power[data-power="fire"] .nx-power-lvl').innerText(), '3');
    assert.equal(await page.evaluate(() => window.__witch.state.abilityLevel('fire')), 3, 'мир видит новый уровень');
    console.log(`  ✓ [${tag}] Книга «Силы»: Огонь поднят до 3, мир видит уровень`);
    // карточки не шире страницы
    const overflow = await page.evaluate(() => {
      const page = document.querySelector('.v2-book-page');
      return [...document.querySelectorAll('.nx-power')].some((c) => c.getBoundingClientRect().right > page.getBoundingClientRect().right + 1);
    });
    assert.equal(overflow, false, 'карточки сил помещаются в страницу');
    await page.locator('.v2-book .v2-close-btn').click();   // крестик Книги (Esc проверяет next-growth)
    await page.waitForFunction(() => !window.__nextUi.modal && !window.__witch.modalOpen, null, { timeout: 5000 });

    // Бой: все пять сил и «Чары» в одном ряду, уровень на кнопке
    const go = await openCombatPrep(page, 'g1a_group_1');
    await go.click();
    await page.waitForFunction(() => { const cs = window.__game.scene.getScene('CombatScene'); return cs?.engine && !cs.paused; }, null, { timeout: 15000 });
    await page.locator('.v2-cast-btn[data-spell]').first().waitFor({ timeout: 5000 });
    const deck = await page.evaluate(() => [...document.querySelectorAll('.v2-action-deck > .v2-cast-btn')].map((b) => {
      const r = b.getBoundingClientRect();
      return { spell: b.dataset.spell || b.dataset.act, lvl: b.querySelector('.v2-cast-lvl')?.textContent || '', left: r.left, right: r.right, w: r.width, h: r.height };
    }));
    assert.deepEqual(deck.filter((d) => d.spell?.startsWith('spell_')).map((d) => d.spell), ['spell_fire', 'spell_telekinesis', 'spell_ice', 'spell_whirlwind', 'spell_astral']);
    assert.equal(deck.find((d) => d.spell === 'spell_fire').lvl, '3');
    assert.ok(deck.some((d) => d.spell === 'charms'), '«Чары» в том же ряду');
    for (const d of deck) {
      assert.ok(d.left >= 0 && d.right <= W + 0.5, `${d.spell} в пределах экрана (${d.left}…${d.right})`);
      assert.ok(d.w >= 44 && d.h >= 44, `${d.spell}: кнопка не меньше 44 px (${Math.round(d.w)}×${Math.round(d.h)})`);
    }
    const engineSpells = await page.evaluate(() => window.__game.scene.getScene('CombatScene').engine.playerSpells);
    assert.equal(engineSpells.length, 5, 'движок боя получил все пять сил');
    console.log(`  ✓ [${tag}] бой: пять сил и «Чары» в одном ряду, уровень на кнопке`);
    await shot(`next-powers-combat-${tag}`);
  }, { viewport });
}

await run({ width: 390, height: 844 }, '390');
await run({ width: 360, height: 640 }, '360');
console.log('\n✓ Этап 3: силы, Взгляд и мана в браузере');
