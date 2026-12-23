/**
 * Дом живой: настоящие касания в сборке предпросмотра.
 * 1. Старое сохранение без дома: кнопка в шапке зовёт заглянуть, дом открывается,
 *    четыре гостя получают огонь, телекинез, жизнь и астрал жестами, плата приходит за каждого.
 * 2. Дом 7 после четырёх часов отсутствия: приветствие открывается само, смена забирается,
 *    комната растёт, после перезагрузки всё на месте.
 * Журнал браузера проигрывается теми же правилами в Node: экран не может обещать больше, чем есть.
 * Нужна сборка с онлайн-меню (dist-economy-navigation-preview, как у economy-online-navigation).
 * ECONOMY_DIST меняет папку сборки.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { replayLedger } from '../../src/economy/state.js';
import { homeGuest, homeLevel, homeShift } from '../../src/economy/home.js';

const here = f => fileURLToPath(new URL(f, import.meta.url)), KEY = 'koldovstvo.economy.alpha.v1.trial7', H = 3600000;
const dist = path.resolve(process.env.ECONOMY_DIST || here('../../dist-economy-navigation-preview'));
const read = f => JSON.parse(fs.readFileSync(here('../fixtures/' + f), 'utf8'));
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH });

async function open(save, later) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ru-RU' });
  const page = await context.newPage(), errors = [];
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  await page.clock.install({ time: new Date(save.now + later) });
  await page.route('**/*', async r => {
    const u = new URL(r.request().url()), f = path.join(dist, u.pathname === '/' ? 'index.html' : u.pathname);
    return u.origin === 'https://test.invalid' && fs.existsSync(f) ? r.fulfill({ path: f }) : r.fulfill({ status: 404, body: '' });
  });
  await page.addInitScript(([k, v]) => { if (!sessionStorage.seeded) { localStorage.setItem(k, v); sessionStorage.seeded = 1; } }, [KEY, JSON.stringify(save)]);
  const start = async () => {
    await page.goto('https://test.invalid/?journey=trial7');
    await page.waitForSelector('#eco-hud:not([hidden])', { timeout: 25000 });
    await page.waitForFunction(() => document.querySelector('#eco-quick-upgrades')?.dataset.action === 'home');
  };
  await start();
  const state = async () => { const s = replayLedger(JSON.parse(await page.evaluate(k => localStorage.getItem(k), KEY))); assert.ok(s, 'журнал браузера проигрывается правилами'); return s; };
  return { page, errors, state, start, tap: a => page.locator(`#eco-modal [data-action="${a}"]:not([disabled])`).first().click() };
}

// Один жест на школу, настоящей мышью по координатам.
async function cast(page, school) {
  const scene = await page.locator('.home-scene').boundingBox(), tool = await page.locator('.home-scene button').boundingBox();
  const x = tool.x + tool.width / 2, y = tool.y + tool.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  if (school === 'fire') await page.waitForTimeout(1300);
  else if (school === 'telekinesis') await page.mouse.move(x - scene.width * .3, y, { steps: 8 });
  else if (school === 'life') { const f = await page.locator('.home-flower').boundingBox(); await page.mouse.move(f.x + f.width / 2, f.y + f.height / 2, { steps: 10 }); }
  else for (let i = 0; i < 14; i++) await page.mouse.move(x + (i % 2 ? 60 : -60), y + i * 3, { steps: 4 });
  await page.mouse.up();
}

try {
  {
    const { page, errors, state, tap } = await open(read('economy-owl-7d7a535.json'), 60000);
    const button = page.locator('#eco-quick-upgrades');
    assert.match(await button.innerText(), /Дом[\s\S]*Загляни!/);
    await button.click();
    await page.waitForSelector('.sheet[data-kind=home]');
    let s = await state();
    assert.equal(await page.locator('.sheet h2').innerText(), 'Дом ' + homeLevel(s), 'дом открылся на своём уровне');
    const schools = new Set();
    for (let i = 0; i < 26 && schools.size < 4; i++) {
      if (await page.locator('.sheet[data-kind=home]').count()) {
        if (!await page.locator('[data-action="home:guest"]').count()) { await page.clock.fastForward(10 * 60000); await page.waitForSelector('[data-action="home:guest"]'); }
        await tap('home:guest'); await page.waitForSelector('.sheet[data-kind=home-guest]');
      }
      s = await state();
      const g = homeGuest(s, s.now), before = s.coins;
      if (g.kind === 'potion') { await tap('home:skip'); await page.waitForTimeout(250); continue; }
      assert.equal(await page.locator('.home-scene').getAttribute('data-school'), g.school);
      await page.waitForTimeout(250);
      await cast(page, g.school);
      await page.waitForFunction(() => document.querySelector('.home-scene.is-done, .sheet[data-kind=home]'), null, { timeout: 4000 });
      s = await state();
      assert.equal(s.coins, before + g.coins, `гость (${g.school}) заплатил ровно обещанное`);
      schools.add(g.school);
      await page.waitForTimeout(900);
    }
    assert.deepEqual([...schools].sort(), ['astral', 'fire', 'life', 'telekinesis'], 'все четыре жеста сработали');
    assert.deepEqual(errors, []);
    await page.context().close();
  }
  {
    const { page, errors, state, start, tap } = await open(read('economy-home-7.json'), 4 * H);
    await page.waitForSelector('.sheet[data-kind=home]');
    assert.equal(await page.locator('.sheet h2').innerText(), 'Дом ждал тебя', 'после перерыва дом встречает сам');
    let s = await state();
    const shift = homeShift(s, s.now + 4 * H), coins = s.coins;
    await tap('home:take');
    s = await state();
    assert.equal(s.coins, coins + shift.coins, 'смена забрана целиком');
    assert.equal(await page.locator('.home-tile').count(), 4);
    const pot = s.home.rooms.pot;
    await tap('home:room:pot'); await page.waitForSelector('.sheet[data-kind=home-room]');
    await tap(`home:up:pot:${pot + 1}`);
    await page.waitForFunction(n => document.querySelector('.sheet h2')?.textContent === 'Зельеварня · ' + n, pot + 1);
    await start();
    s = await state();
    assert.equal(s.home.rooms.pot, pot + 1, 'после перезагрузки комната осталась выше');
    await page.waitForTimeout(700);
    assert.equal(await page.locator('.sheet[data-kind=home]').count(), 0, 'без нового перерыва дом не навязывается');
    assert.match(await page.locator('#eco-quick-upgrades').innerText(), /^Дом 7/);
    assert.deepEqual(errors, []);
    await page.context().close();
  }
  console.log('Дом: четыре жеста, плата гостей, смена, комната и перезагрузка в порядке');
} finally { await browser.close(); }
