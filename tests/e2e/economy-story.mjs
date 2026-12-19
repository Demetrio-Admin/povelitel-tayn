/**
 * Build with vite build --config vite.economy.config.js, then:
 *   node tests/e2e/economy-story.mjs
 *   ECONOMY_VIEWPORTS=390 ECONOMY_REAL_TIME=1 node tests/e2e/economy-story.mjs
 * Supports ECONOMY_DIST, ECONOMY_ENTRY, ECONOMY_SCREENSHOTS and CHROMIUM_EXECUTABLE_PATH.
 * Trial6 starts with a blank profile. No game imports, teleporting or grant commands.
 * Default runs only skip idle waits. Elapsed time is scripted QA, not player retention.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';

const dist = path.resolve(process.env.ECONOMY_DIST || fileURLToPath(new URL('../../dist-economy/', import.meta.url)));
const entry = process.env.ECONOMY_ENTRY || 'economy.html';
const shots = process.env.ECONOMY_SCREENSHOTS;
const realTime = process.env.ECONOMY_REAL_TIME === '1';
const runs = [[360, 640, 'warlock'], [390, 844, 'witch'], [1280, 800, 'warlock']]
  .filter(([w]) => !process.env.ECONOMY_VIEWPORTS || process.env.ECONOMY_VIEWPORTS.split(',').includes(String(w)));
assert.ok(runs.length, 'No matching viewports');
assert.match(entry, /^[a-zA-Z0-9_-]+\.html$/);
await fs.access(path.join(dist, entry));
if (shots) await fs.mkdir(shots, { recursive: true });

const types = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html; charset=utf-8',
  '.woff':'font/woff', '.woff2':'font/woff2', '.webp':'image/webp', '.png':'image/png', '.ico':'image/x-icon',
  '.svg':'image/svg+xml', '.jpg':'image/jpeg', '.json':'application/json', '.mp3':'audio/mpeg', '.ogg':'audio/ogg' };
const server = createServer(async (req, res) => {
  try {
    const requested = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    const file = path.resolve(dist, requested === '/' ? 'index.html' : '.' + requested);
    if (path.relative(dist, file).startsWith('..')) throw Error('Forbidden path');
    const data = await fs.readFile(file);
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)] || 'application/octet-stream',
      'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:",
    }).end(data);
  } catch { res.writeHead(404).end('Not found'); }
});
const rootKey = 'koldovstvo.economy.alpha.v1', settingsKey = 'koldovstvo.economy.alpha.settings';
const key = rootKey + '.trial6', backup = rootKey + '.pre-free-v1.trial6';
const protectedKeys = ['witch_rpg_auth_v2', 'koldovstvo_next_save_v1',
  ...['', '.trial', '.trial5'].flatMap(s => [rootKey + s, rootKey + '.pre-free-v1' + s, settingsKey + s])];
const customers = {
  agafya: ['gardener', 'Агафья', 'Первый покупатель'],
  veda: ['veda', 'Веда', 'Травы, которые приживаются'],
  goran: ['goran', 'Горан', 'Камень под золой'],
  lada: ['daughter', 'Лада', 'Лекарство для двоих'],
};
const card = who => 'job-story-' + who;

// Observe only actual drawing: a single gold tutorial arrow, no forced dotted
// route. The camera transform also lets a real tap select the second plot.
function watchWorld() {
  const view = window.storyProbe = { frame: 0, arrows: 0, routed: false };
  const ctx = CanvasRenderingContext2D.prototype;
  const terrain = ctx.drawImage, stroke = ctx.stroke, dash = ctx.setLineDash;
  const world = c => c.canvas.parentElement?.id === 'eco-world';
  ctx.drawImage = function (image, ...args) {
    terrain.call(this, image, ...args);
    if (!world(this)) return;
    if (image.src && /\/(hero|warlock)_(side|up|down)\./.test(image.src)) view.idle = true;
    if (!(image instanceof HTMLCanvasElement) || image.width < 720 || args.length !== 2) return;
    const m = this.getTransform();
    Object.assign(view, { x: -m.e / m.a, y: -m.f / m.d, frame: view.frame + 1, arrows: 0, idle: false });
  };
  ctx.stroke = function (...args) {
    if (world(this) && this.strokeStyle === '#fff2ae') view.arrows++;
    return stroke.apply(this, args);
  };
  ctx.setLineDash = function (segments) {
    if (world(this) && segments.join(',') === '1,22') view.routed = true;
    return dash.call(this, segments);
  };
}

async function play(browser, origin, width, height, hero) {
  const mobile = width < 600;
  const url = origin + '/' + (entry === 'index.html' ? '' : entry) + '?journey=trial6';
  const sentinels = Object.fromEntries(protectedKeys.map(k => [k, 'untouched:' + k]));
  const storageState = { cookies: [], origins: [{ origin,
    localStorage: Object.entries(sentinels).map(([name, value]) => ({ name, value })) }] };
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile, locale: 'ru-RU', storageState });
  const errors = [], checkpoints = [];
  const page = await context.newPage();
  const started = Date.now();
  let skipped = 0, at = 'boot';
  page.setDefaultTimeout(25000);
  await page.addInitScript(watchWorld);
  if (!realTime) await page.clock.install({ time: new Date('2026-12-15T08:00:00Z') });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type() === 'error') errors.push(e.text()); });
  page.on('request', r => { if (new URL(r.url()).origin !== origin) errors.push('External resource: ' + r.url()); });
  page.on('response', r => { if (r.status() >= 400) errors.push(r.status() + ' ' + r.url()); });
  const el = selector => page.locator(selector);
  const control = a => el('[data-action="' + a + '"]:visible').last();
  const press = async target => mobile ? target.tap() : target.click();
  const action = async name => {
    at = name;
    if (process.env.ECONOMY_TRACE) console.log(width, name);
    await press(control(name));
  };
  const read = () => page.evaluate(k => JSON.parse(localStorage.getItem(k)), key);
  const isolated = async () => assert.deepEqual(await page.evaluate(own => Object.fromEntries(
    Object.keys(localStorage).filter(k => !own.includes(k)).map(k => [k, localStorage.getItem(k)])),
  [key, settingsKey + '.trial6']), sentinels);
  const world = el('#eco-world canvas'), modal = el('#eco-modal');
  const close = async () => {
    if (await control('close').isVisible()) await action('close');
    await modal.waitFor({ state: 'hidden' });
  };
  const shot = async name => {
    at = name;
    await page.waitForTimeout(240);
    const issues = await page.evaluate(() => {
      const bad = [];
      if (document.querySelector('vite-error-overlay, nextjs-portal')) bad.push('framework error');
      if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('horizontal overflow');
      if (/\[object Object\]|undefined|NaN/.test(document.body.innerText)) bad.push('unresolved placeholder');
      const bounds = document.querySelector('#eco-app').getBoundingClientRect();
      for (const b of document.querySelectorAll('.sheet button,.cutscene-card button')) {
        const r = b.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(b).visibility === 'hidden') continue;
        if (r.left < bounds.left - 2 || r.right > bounds.right + 2 || b.scrollWidth > b.clientWidth + 3)
          bad.push('clipped: ' + (b.innerText || b.id));
      }
      return bad;
    });
    if (shots) await page.screenshot({ path: path.join(shots, width + '-' + name + '.png') });
    assert.deepEqual(issues, [], name);
  };
  const mark = async name => {
    const s = await read();
    const milestone = { name, elapsedMs: Date.now() - started, skippedMs: skipped, events: s.history.length,
      coins: s.coins, xp: s.xp, sapphires: s.sapphires };
    checkpoints.push(milestone);
    console.log(width, JSON.stringify(milestone));
  };
  const reload = async () => {
    const before = await read();
    assert.equal(await page.evaluate(() => window.storyProbe.routed), false);
    await page.reload();
    await world.waitFor();
    const after = await read();
    for (const k of ['hero', 'stage', 'history', 'xp', 'coins', 'sapphires', 'inventory', 'orders', 'free', 'crop', 'brewing'])
      assert.deepEqual(after[k], before[k], 'Reload changed ' + k);
    await isolated();
  };
  const until = async deadline => {
    const delay = Math.ceil(deadline - await page.evaluate(() => Date.now()));
    assert.ok(Number.isFinite(delay));
    if (delay <= 0) return;
    if (realTime) await page.waitForTimeout(delay + 100);
    else {
      await page.clock.setSystemTime(deadline + 100);
      skipped += delay + 100;
    }
    await page.waitForTimeout(850);
  };
  const change = async (before, ...types) => {
    const n = before.history.length;
    await page.waitForFunction(([k, n]) => JSON.parse(localStorage.getItem(k)).history.length > n, [key, n]);
    const s = await read();
    assert.deepEqual(s.history.slice(n).map(a => a.type), types, 'Duplicate or missing event: ' + at);
    return s;
  };
  const transaction = async (name, type) => {
    const before = await read();
    await action(name);
    return change(before, type);
  };
  const highlighted = async name => {
    await control(name).waitFor();
    assert.deepEqual(await el('.tutorial-action:enabled:visible').evaluateAll(ns => ns.map(n => n.dataset.action)),
      [name], 'Wrong tutorial action');
    await action(name);
  };
  const guidance = async () => {
    await page.waitForFunction(() => window.storyProbe.arrows === 1, null, { timeout: 5000 });
    assert.equal(await page.evaluate(() => window.storyProbe.routed), false);
    await press(el('#eco-guide'));
  };
  const goal = async (type, name) => {
    const before = await read();
    await guidance();
    if (name) await highlighted(name);
    const s = await change(before, type);
    await close();
    if (type === 'CLEAN') await page.waitForTimeout(670);
    return s;
  };
  async function protectOldSaves() {
    // Desktop also checks valid ledgers from the actual previous entry points.
    for (const [slot, other] of [['', 'witch'], ['trial', 'warlock'], ['trial5', 'witch']]) {
      const suffix = slot ? '.' + slot : '';
      const location = new URL(url);
      if (slot) location.searchParams.set('journey', slot);
      else location.searchParams.delete('journey');
      await page.goto(location.href);
      await action('choose-' + other);
      await action('start-story');
      await el('#eco-exile-animation').waitFor();
      const name = rootKey + suffix;
      sentinels[name] = await page.evaluate(k => localStorage.getItem(k), name);
      assert.equal(JSON.parse(sentinels[name]).hero, other);
      assert.equal(await read(), null, 'Prior entry wrote a trial6 save');
      await isolated();
    }
  }
  async function prologue() {
    await page.goto(url);
    assert.equal(page.url(), url);
    assert.match(await page.title(), /Колдовство/);
    await control('choose-' + hero).waitFor();
    await isolated();
    await action('choose-' + hero);
    await action('start-story');
    const pictures = ['guild-exile', 'mercy-' + hero, 'guild-entry', 'moonlit-porch'];
    const lines = [hero === 'witch' ? /нарушила запрет/ : /нарушил запрет/, /[Мм]альчику у ворот/,
      hero === 'witch' ? /за неё поручится/ : /за него поручится/, /Из пепла/];
    for (const [step, art] of pictures.entries()) {
      await el('#eco-cutscene-card[data-step="' + step + '"]').waitFor();
      assert.equal(await el('.eco-dream.is-current').getAttribute('data-art'), art);
      assert.match(await el('#eco-cutscene-card').innerText(), lines[step]);
      if (step === 1 || step === 2) {
        await page.waitForTimeout(800);
        await shot('0' + step + '-prologue');
      }
      await action('cutscene-next');
    }
    await world.waitFor();
    // New opening: Goran knocks with the robin before any chore.
    const knock = el('.sheet[data-kind="knock"]');
    await knock.waitFor();
    assert.match(await knock.innerText(), /месяц и звезда/);
    await shot('02-knock');
    await close();
    assert.deepEqual([(await read()).hero, (await read()).hook], [hero, 1]);
    assert.equal(await el('#eco-investment:visible').count(), 0);
    await shot('03-hut');
    // Only the copper hoop is required; the cobweb and the broom are optional.
    assert.deepEqual((await goal('CLEAN', 'clean')).cleaned, ['rubbish']);
    assert.ok((await goal('GATHER')).gathered.includes('wood1'));
    assert.ok((await goal('REPAIR', 'repair')).hearthRepaired);
    assert.ok((await goal('CAST', 'hint-fire')).hearthLit);
    await page.waitForTimeout(850);
    const pot = await goal('REPAIR', 'repair');
    assert.deepEqual([pot.potLevel, pot.stage, pot.inventory.stone], [1, 'first', 0]);
    assert.equal((await goal('GATHER')).inventory.herb, 1);
    assert.ok((await goal('CAST', 'hint-telekinesis')).logMoved);
    assert.equal((await goal('GATHER')).inventory.mushroom, 1);
    await guidance();
    for (const name of ['add-herb', 'add-mushroom', 'brew']) await highlighted(name);
    assert.ok(await control('collect').isDisabled());
    await close();
    await until((await read()).brewing.readyAt);
    await goal('COLLECT', 'collect');
    const before = await read();
    assert.equal(before.stage, 'heal');
    sentinels[backup] = await page.evaluate(k => localStorage.getItem(k), key);
    await guidance();
    await highlighted('heal');
    const s = await change(before, 'HEAL', 'FREE_START');
    assert.equal(s.history.at(-1).id, 'trial6');
    assert.deepEqual([s.coins, s.sapphires, s.xp, s.orders, s.free.accepted], [20, 5, 30, 0, []]);
    const panel = el('.sheet[data-kind="handoff"]');
    await panel.waitFor();
    for (const id of ['grow-hearth', 'grow-bed', 'grimoire', 'village'])
      assert.ok(await panel.locator('[data-action="' + id + '"]').isVisible(), 'Missing choice: ' + id);
    assert.ok(await panel.locator('[data-action="job-story-agafya"]').isVisible());
    await shot('04-rescue');
    await close();
    await isolated();
    await shot('05-freedom');
    assert.equal(await page.evaluate(() => window.storyProbe.arrows), 0);
    await mark('robin');
    await action('hide-quest');
    await reload();
    assert.ok(await el('#eco-quest-banner').isHidden());
    await action('book');
    await action('toggle-quest');
    await close();
    assert.ok(await el('#eco-quest-banner').isVisible());
    assert.deepEqual((await read()).history, s.history);
    await action('village');
    for (const id of [card('agafya'), card('goran'), 'job-P-0', 'job-A-0', 'job-B-0'])
      assert.ok(await control(id).isVisible(), 'Missing option: ' + id);
    for (const who of ['veda', 'lada']) assert.equal(await control(card(who)).count(), 0);
    assert.equal(await modal.locator('[data-action^="job-daily-"]').count(), 1);
    await shot('06-board');
    await close();
  }
  async function accept(who) {
    const [target, client, title] = customers[who];
    await action('village');
    await action(card(who));
    const text = await modal.innerText();
    assert.ok(text.includes(client) && text.includes(title), text);
    if (who === 'agafya') {
      assert.match(text, hero === 'witch' ? /вылечила\s/ : /вылечил\s/);
      if (width === 1280) {
        // This player talks to Agafya in person instead of taking the board's offer.
        await action('visit-' + target);
        await el('#eco-modal .sheet[data-kind^="client"]').waitFor();
        if (await control(card(who)).isVisible()) await action(card(who));
      }
    }
    await shot('07-request-' + who);
    const s = await transaction('accept', 'FREE_ACCEPT');
    assert.ok(s.free.accepted.includes(card(who)));
    if (who === 'veda' && width !== 390) {
      await close();
      await action('book'); await action(card(who)); await action('seed-lesson'); await action('seed-preview');
      assert.match(await modal.innerText(), /[Жж]дать урожая для варки не нужно/);
      assert.deepEqual((await read()).history, s.history, 'Veda demonstration changed the inventory');
      await shot('07-garden-lesson');
    }
    await close();
    assert.equal(await page.evaluate(() => window.storyProbe.routed), false);
  }
  async function gather(item) {
    const max = item === 'herb' ? 5 : 6;
    while ((await read()).inventory[item] < 2) {
      const s = await read();
      const nodes = Array.from({ length: max }, (_, i) => item + (i + 1));
      const next = nodes.sort((a, b) => (s.nodes[a]?.readyAt ?? 0) - (s.nodes[b]?.readyAt ?? 0))[0];
      if (s.nodes[next]) await until(s.nodes[next].readyAt);
      await action('bag');
      await action('item-' + item);
      const after = await transaction('walk-' + next, 'GATHER');
      assert.ok(after.inventory[item] > s.inventory[item]);
      assert.equal(after.history.at(-1).id, next);
      await close();
    }
  }
  async function go(dest) {
    if (!await control('walk-' + dest).isVisible()) await action('homestead');
    await action('walk-' + dest);
  }
  async function plant() {
    await action('homestead'); await action('grow-bed'); await action('buy-bed');
    await control('cancel-place').waitFor();
    await modal.waitFor({ state: 'hidden' });
    // Invoking placement from the forest walks back to the plots first.
    await page.waitForFunction(() => window.storyProbe.idle && Math.abs(window.storyProbe.x + 360 - 1185) < 125);
    await shot('08-choose-plot');
    const plot = await page.evaluate(() => {
      const canvas = document.querySelector('#eco-world canvas'), box = canvas.getBoundingClientRect();
      const view = window.storyProbe;
      const x = box.x + (1185 - view.x) * box.width / 720;
      const y = box.y + (4675 - view.y) * box.width / 720;
      return document.elementFromPoint(x, y) === canvas ? { x, y } : null;
    });
    assert.ok(plot, 'Second plot is not accessible');
    await page.touchscreen.tap(plot.x, plot.y);
    const placed = await transaction('place', 'PLACE');
    assert.deepEqual(placed.bed, { x: 1185, y: 4714 });
    assert.equal(placed.coins, 20);
    await close();
    await go('bed');
    const s = await transaction('plant', 'PLANT');
    assert.equal(s.crop.readyAt - s.crop.plantedAt, 90000);
    await close();
  }
  async function upgrade(id) {
    if (id === 'fire') {
      await action('palette'); await action('grimoire'); await action('grow-fire');
      await action('trial-fire');
      for (const choice of ['ring', 'dim', 'stop']) await transaction('choice-' + choice, 'FREE_TRIAL');
    } else {
      await action('homestead'); await action('grow-hearth');
    }
    const s = await transaction('buy-' + id, 'FREE_BUY');
    assert.ok(s.free.upgrades[id]);
    assert.equal(s.coins, id === 'fire' ? 0 : 25);
    await shot('09-upgrade-' + id);
    await close();
  }
  async function investigate() {
    for (const [step, spell] of ['fire', 'telekinesis'].entries()) {
      await action('book'); await action(card('goran')); await action('walk-seal');
      await control('hint-' + spell).waitFor();
      await shot('10-seal-' + spell);
      const before = await read();
      const s = await transaction('hint-' + spell, 'CAST');
      assert.equal(s.history.at(-1).target, 'seal');
      assert.equal(s.free.chapter.rune, step + 1);
      for (const k of ['inventory', 'coins', 'sapphires', 'xp', 'orders']) assert.deepEqual(s[k], before[k]);
      await close();
      await page.waitForTimeout(720);
      await shot('11-stone-' + step);
      if (!step && width === 360) await reload();
    }
    await action('book');
    assert.match(await modal.innerText(), /[Пп]ечат/);
    await shot('12-journal');
    await action('seal-memory');
    assert.match(await modal.innerText(), /[Гг]ильди/);
    await shot('12-seal-memory');
    await close();
  }
  async function prepare(who) {
    await gather('herb'); await gather('mushroom');
    if (who === 'veda' && width === 390) await plant();
    await go('cauldron');
    await action('formula-P');
    const before = await read();
    assert.ok(await control('cook-P').isEnabled(), 'Ingredients ready but brewing blocked: ' + who);
    const s = await transaction('cook-P', 'FREE_BREW');
    assert.equal(s.coins, before.coins);
    assert.equal(s.brewing.count, 2);
    // New-opening games brew the first three ordinary batches in 30 s.
    const base = s.free.brewSeq <= 3 ? 30000 : 60000;
    assert.equal(s.brewing.readyAt - s.brewing.startedAt, s.free.upgrades.hearth ? base * .75 : base);
    assert.ok(await control('collect').isDisabled());
    if (who === 'veda') {
      if (width === 390) {
        assert.deepEqual(s.crop, before.crop);
        assert.ok(s.crop.readyAt > s.brewing.startedAt);
      } else {
        assert.equal(s.bed, null);
        if (width === 360) assert.equal(s.coins, 0);
      }
    }
    await close();
    await shot('13-brew-' + who);
    if (who === 'agafya') {
      await action('homestead');
      for (const item of ['bed', 'hearth', 'sickle']) assert.ok(await control('grow-' + item).isVisible());
      await shot('14-choices');
      await close();
    }
    if (who === 'goran' && width !== 1280) await investigate();
    await until(s.brewing.readyAt);
    await go('cauldron');
    const ready = await transaction('collect', 'COLLECT');
    assert.deepEqual([ready.inventory.potion, ready.brewing, ready.coins], [2, null, before.coins]);
    await close();
    if (who === 'goran' && width === 1280) await investigate();
  }
  async function handIn(who) {
    const [target] = customers[who];
    await action('book'); await action(card(who)); await action('visit-' + target);
    await el('#eco-modal .sheet[data-kind^="client"]').waitFor();
    assert.equal(await modal.locator('[data-action^="visit-"]').count(), 0, 'Client switch without a board');
    if (await control(card(who)).isVisible()) await action(card(who));
    await control('hand-in').waitFor();
    await shot('15-delivery-' + who);
    const before = await read();
    const s = await transaction('hand-in', 'FREE_SELL');
    assert.equal(s.history.at(-1).target, target);
    assert.deepEqual([s.coins, s.xp, s.orders, s.free.sold.P, s.sapphires, s.inventory.potion],
      [before.coins + 40, before.xp + 10, before.orders + 1, before.free.sold.P + 1, before.sapphires, 0]);
    assert.deepEqual(s.free.chapter.done, [...before.free.chapter.done, who]);
    assert.equal(await control('hand-in').count(), 0);
    const receipt = await el('#eco-modal .sheet[data-kind="receipt"]').innerText();
    assert.match(receipt, /40\s*монет/);
    assert.match(receipt, /10\s*опыта/);
    if (who === 'agafya') {
      assert.match(receipt, /Уровень 2/);
      for (const id of ['grow-hearth', 'grow-bed', 'grimoire'])
        assert.ok(await modal.locator('[data-action="' + id + '"]').isVisible());
    }
    await shot('16-receipt-' + who);
    await close();
    await mark(who);
    await action('village');
    assert.equal(await control(card(who)).count(), 0);
    assert.ok(await control('job-P-0').isVisible(), 'A story consumed the rotating slot');
    await close();
  }
  try {
    if (width === 1280) await protectOldSaves();
    await prologue();
    await accept('agafya');
    await prepare('agafya');
    await handIn('agafya');
    await reload();
    assert.equal((await read()).coins, 60);
    assert.equal((await el('#eco-level').innerText()).trim(), 'Ур. 2');
    if (width === 360) await upgrade('fire');
    await accept('veda');
    await prepare('veda');
    await handIn('veda');
    if (width === 390) await upgrade('hearth');
    await accept('goran');
    const finalTwo = width === 1280 ? ['lada', 'goran'] : ['goran', 'lada'];
    for (const who of finalTwo) {
      await prepare(who);
      // Lada takes stock made before her card was accepted, even with Goran pending.
      if (who === 'lada') await accept('lada');
      await handIn(who);
    }
    await reload();
    const s = await read();
    assert.deepEqual([s.orders, s.free.sold.P, s.free.chapter.rune, s.coins, s.sapphires, s.xp],
      [4, 4, 2, width === 390 ? 105 : width === 360 ? 120 : 180, 5, 70]);
    for (const type of ['FREE_SELL', 'FREE_BREW']) assert.equal(s.history.filter(a => a.type === type).length, 4);
    await action('book');
    assert.match(await modal.innerText(), /[Пп]ечат/);
    const journal = await modal.innerText();
    for (const [, , title] of Object.values(customers)) assert.ok(journal.includes(title), journal);
    await shot('17-journal');
    await close();
    await action('village');
    assert.equal(await modal.locator('[data-action^="job-story-"]').count(), 0);
    assert.ok(await control('job-P-0').isVisible());
    await shot('18-board');
    await isolated();
    assert.deepEqual(errors, []);
    await mark('verified');
    if (shots) await fs.writeFile(path.join(shots, width + '-timings.json'),
      JSON.stringify({ width, height, hero, realTime, errors, checkpoints }, null, 2));
    console.log('PASS', width, height, hero, Date.now() - started, 'ms elapsed,', skipped, 'ms idle time skipped');
  } catch (e) {
    if (shots) await page.screenshot({ path: path.join(shots, width + '-failure.png') }).catch(() => {});
    console.error('FAIL', width, at, errors, await el('body').innerText().catch(() => ''));
    throw e;
  } finally { await context.close(); }
}
await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_EXECUTABLE_PATH || process.env.CHROME_PATH });
  const result = await Promise.allSettled(runs.map(args => play(browser, origin, ...args)));
  for (const r of result) if (r.status === 'rejected') { console.error(r.reason); process.exitCode = 1; }
} finally {
  await browser?.close();
  server.close();
}
