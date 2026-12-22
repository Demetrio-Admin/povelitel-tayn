/**
 * Build with vite build --config vite.economy.config.js, then:
 *   node tests/e2e/economy-spring.mjs
 *   ECONOMY_VIEWPORTS=390 ECONOMY_REAL_TIME=1 node tests/e2e/economy-spring.mjs
 * ECONOMY_SWAP_HEROES=1 runs the other hero at each size; ECONOMY_REDUCED_MOTION=1 tests reduced motion.
 * Supports ECONOMY_DIST, ECONOMY_ENTRY, ECONOMY_SCREENSHOTS and CHROMIUM_EXECUTABLE_PATH.
 * Trial7 starts with a blank profile. No state imports, teleporting or grant commands.
 * Node imports only the world fixture positions; input goes through mouse/touch on the real canvas.
 * Default runs only skip idle waits. Elapsed time is scripted QA, not player retention.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';
import { watchPhysicalWorld, physicalWalk } from './economy-walk.mjs';
import { shrine, stones, sockets, braziers, foxCache } from '../../src/economy/springWorld.js';

const dist = path.resolve(process.env.ECONOMY_DIST || fileURLToPath(new URL('../../dist-economy/', import.meta.url)));
const entry = process.env.ECONOMY_ENTRY || 'economy.html';
const shots = process.env.ECONOMY_SCREENSHOTS;
const realTime = process.env.ECONOMY_REAL_TIME === '1';
const reducedMotion = process.env.ECONOMY_REDUCED_MOTION === '1' ? 'reduce' : 'no-preference';
const reverse = process.env.ECONOMY_SWAP_HEROES === '1';
const runs = [[360, 640], [390, 844], [1280, 800]]
  .map(([w, h]) => [w, h, (w === 390) !== reverse ? 'witch' : 'warlock'])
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
const key = rootKey + '.trial7', backup = rootKey + '.pre-free-v1.trial7';
const protectedKeys = ['witch_rpg_auth_v2', 'koldovstvo_next_save_v1',
  ...['', '.trial', '.trial5', '.trial6'].flatMap(s => [rootKey + s, rootKey + '.pre-free-v1' + s, settingsKey + s])];
const customers = {
  agafya: ['gardener', 'Агафья', 'Первый покупатель'],
  veda: ['veda', 'Веда', 'Травы, которые приживаются'],
  goran: ['goran', 'Горан', 'Камень под золой'],
  lada: ['daughter', 'Лада', 'Лекарство для двоих'],
};
const card = who => 'job-story-' + who;

// Observe only actual drawing: a single gold tutorial arrow, no forced dotted
// route. The camera transform also lets a real tap select the moving camera’s world targets.
function watchWorld() {
  const view = window.storyProbe = { frame: 0, arrows: 0, routed: false, springArt: {}, pointer: {} };
  for (const event of ['pointerdown', 'pointermove', 'pointerup', 'pointercancel']) {
    document.addEventListener(event, e => {
      if (!e.isTrusted || !e.target.matches('#eco-world canvas')) return;
      const key = e.pointerType + '-' + event;
      view.pointer[key] = (view.pointer[key] ?? 0) + 1;
    }, true);
  }
  const ctx = CanvasRenderingContext2D.prototype;
  const terrain = ctx.drawImage, stroke = ctx.stroke, dash = ctx.setLineDash;
  const world = c => c.canvas.parentElement?.id === 'eco-world';
  ctx.drawImage = function (image, ...args) {
    terrain.call(this, image, ...args);
    if (!world(this)) return;
    if (image.src && /\/(hero|warlock)_(side|up|down)\./.test(image.src)) view.idle = true;
    if (image.src?.includes('/world/spring/')) view.springArt[image.src.split('/').pop()] = view.frame;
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
  const url = origin + '/' + (entry === 'index.html' ? '' : entry) + '?journey=trial7';
  const sentinels = Object.fromEntries(protectedKeys.map(k => [k, 'untouched:' + k]));
  // The player's default ignores the system; «Как на устройстве» follows reducedMotion.
  sentinels['koldovstvo.economy.motion'] = 'auto';
  const storageState = { cookies: [], origins: [{ origin,
    localStorage: Object.entries(sentinels).map(([name, value]) => ({ name, value })) }] };
  const context = await browser.newContext({ viewport: { width, height }, hasTouch: mobile, isMobile: mobile, locale: 'ru-RU', reducedMotion, storageState });
  const errors = [], checkpoints = [];
  const page = await context.newPage();
  const started = Date.now();
  let skipped = 0, at = 'boot';
  page.setDefaultTimeout(25000);
  await page.addInitScript(watchWorld);
  await page.addInitScript(watchPhysicalWorld);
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
  const walk=physicalWalk(page,{read,mobile});
  const isolated = async () => assert.deepEqual(await page.evaluate(own => Object.fromEntries(
    Object.keys(localStorage).filter(k => !own.includes(k)).map(k => [k, localStorage.getItem(k)])),
  [key, settingsKey + '.trial7']), sentinels);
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
    for (const [slot, other] of [['', 'witch'], ['trial', 'warlock'], ['trial5', 'witch'], ['trial6', 'warlock']]) {
      const suffix = slot ? '.' + slot : '';
      const location = new URL(url);
      if (slot) location.searchParams.set('journey', slot);
      else if (entry === 'index.html') location.searchParams.set('journey', 'legacy');
      else location.searchParams.delete('journey');
      await page.goto(location.href);
      if (!slot) {
        const entryPoint = control('trial7-profile');
        await entryPoint.waitFor();
        assert.match(await entryPoint.innerText(), /тестовая игра/i);
        await shot('00-regular-entry');
        sentinels[rootKey] = await page.evaluate(k => localStorage.getItem(k), rootKey);
        await press(entryPoint);
        await page.waitForURL(url);
        await control('choose-' + hero).waitFor();
        assert.deepEqual((await read())?.history || [], [], 'Switching profiles began a game');
        await isolated();
        await page.goto(location.href);
      }
      await action('choose-' + other);
      await action('start-story');
      await el('#eco-exile-animation').waitFor();
      if (slot === 'trial6') {
        await page.keyboard.press('Escape');
        await world.waitFor();
        await close(); // Goran's opening knock
        await action('menu');
        assert.match(await control('trial7-profile').innerText(), /тестовая игра/i);
        await shot('00-older-menu');
      }
      const name = rootKey + suffix;
      sentinels[name] = await page.evaluate(k => localStorage.getItem(k), name);
      assert.equal(JSON.parse(sentinels[name]).hero, other);
      if (slot === 'trial6') {
        // The active old session commits its running clock on pagehide. Check
        // every other field, then freeze that committed save byte-for-byte.
        const old = JSON.parse(sentinels[name]);
        await action('trial7-profile');
        await page.waitForURL(url);
        await control('choose-' + hero).waitFor();
        sentinels[name] = await page.evaluate(k => localStorage.getItem(k), name);
        const saved = JSON.parse(sentinels[name]);
        assert.ok(saved.now >= old.now);
        assert.deepEqual(saved, { ...old, now: saved.now });
      }
      assert.deepEqual((await read())?.history || [], [], 'Prior entry began a trial7 game');
      await isolated();
    }
  }
  async function prologue() {
    await page.goto(url);
    assert.equal(page.url(), url);
    await el('#eco-app[data-journey="trial7"]').waitFor();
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
    // New opening: Goran's knock replaces the cat's first toast.
    const knock = el('.sheet[data-kind="knock"]');
    await knock.waitFor();
    assert.match(await knock.innerText(), /месяц и звезда/);
    await close();
    assert.deepEqual([(await read()).hero, (await read()).hook], [hero, 1]);
    assert.equal(await el('#eco-investment:visible').count(), 0);
    await shot('03-hut');
    for (const id of ['bag','palette','village','homestead']) assert.equal(await control(id).count(),0,'Too early: '+id);
    // Only the copper hoop is required; the cobweb and the broom are optional.
    assert.deepEqual((await goal('CLEAN')).cleaned, ['rubbish']);
    assert.equal(await control('clean').count(),0,'Unnecessary second confirmation for rubbish');
    assert.ok((await goal('GATHER')).gathered.includes('wood1'));
    assert.ok((await goal('REPAIR', 'repair')).hearthRepaired);
    for (const id of ['bag','palette']) assert.ok(await control(id).isVisible(),'Missing after repair: '+id);
    assert.ok((await goal('CAST', 'hint-fire')).hearthLit);
    await page.waitForTimeout(850);
    const pot = await goal('REPAIR', 'repair');
    assert.deepEqual([pot.potLevel, pot.stage], [1, 'first']);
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
    const s = await change(before, 'HEAL', 'FREE_START', 'EXPANSION_START');
    assert.equal(s.history.at(-2).id, 'trial7');
    assert.ok(s.free.expansion?.storage);
    assert.ok(s.free.adventure && !s.free.adventure.started);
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
        await walk.interact(target);
        await el('#eco-modal .sheet[data-kind^="client"]').waitFor();
        if (await control(card(who)).isVisible()) await action(card(who));
      }
    }
    await shot('07-request-' + who);
    const s = await transaction('accept', 'FREE_ACCEPT');
    assert.ok(s.free.accepted.includes(card(who)));
    await close();
    if (who === 'agafya') {
      // The HUD is quiet until the player picks a savings target.
      assert.ok(await el('#eco-investment').isHidden());
      await action('homestead');
      await action('pin-hearth');
      await close();
      assert.deepEqual((await read()).history,s.history,'Pinning bought an upgrade');
    }
    await investment('08-accepted-' + who);
    if (who === 'agafya') {
      await action('hide-investment');
      assert.ok(await el('#eco-investment').isHidden());
      await action('book');
      assert.equal(await modal.locator('[data-action="spring-go"]').count(), 0, 'Early access');
      if (!await control('toggle-investment').isVisible()) await press(modal.locator('summary').filter({hasText:/Подсказки|Экран|Настройки карты/}));
      await action('toggle-investment');
      await close();
      assert.ok(await el('#eco-investment').isVisible());
      assert.deepEqual((await read()).history, s.history);
    }
  }
  async function investment(name) {
    await shot(name);
    const offer = el('#eco-investment');
    assert.ok(await offer.isVisible(), 'Investment suggestion hidden: ' + name);
    assert.match(await offer.innerText(), /\d+\s*\/\s*35/);
    const first = await offer.locator('.investment-main').evaluate(button => {
      const r = button.getBoundingClientRect();
      return button.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
    });
    assert.ok(first, 'Investment goal obscured: ' + name);
  }
  async function gather(item) {
    const max = item === 'herb' ? 5 : 6;
    while ((await read()).inventory[item] < 2) {
      const s = await read();
      const nodes = Array.from({ length: max }, (_, i) => item + (i + 1));
      const next = nodes.sort((a, b) => (s.nodes[a]?.readyAt ?? 0) - (s.nodes[b]?.readyAt ?? 0))[0];
      if (s.nodes[next]) await until(s.nodes[next].readyAt);
      await action('bag');
      if (!await control('item-' + item).isVisible())
        await press(modal.locator('summary').filter({hasText:'Где найти'}));
      await action('item-' + item);
      await action('walk-' + next);
      // The bag marks a location, not a gather command. In particular
      // mushroom5 can be barely outside the camera after mushroom4.
      // Walk all the way into range before tapping the mushroom itself.
      await walk.approach(next);
      await walk.interact(next);
      const after = await change(s, 'GATHER');
      assert.ok(after.inventory[item] > s.inventory[item]);
      assert.equal(after.history.at(-1).id, next);
      await close();
    }
  }
  async function go(dest) {
    if (!await control('walk-' + dest).isVisible()) {
      await action('homestead');
      await action('home-brew');
    }
    await action('walk-' + dest);
    await walk.approach(dest);
    await walk.interact(dest);
  }
  async function prepare(who) {
    await gather('herb'); await gather('mushroom');
    await go('cauldron');
    await action('formula-P');
    const before = await read();
    const s = await transaction('cook-P', 'FREE_BREW');
    assert.equal(s.coins, before.coins);
    assert.equal(s.brewing.count, 2);
    // New-opening games brew the first three ordinary batches in 30 s.
    assert.equal(s.brewing.readyAt - s.brewing.startedAt, s.free.brewSeq <= 3 ? 30000 : 60000);
    assert.ok(await control('collect').isDisabled());
    if (who === 'veda') assert.ok(await modal.locator('[data-action="spring-go"]').isVisible(), 'Missing brewing invitation');
    await close();
    await investment('09-brewing-' + who);
    return s;
  }
  async function collect(s) {
    await until(s.brewing.readyAt);
    await go('cauldron');
    const ready = await transaction('collect', 'COLLECT');
    assert.deepEqual([ready.inventory.potion, ready.brewing, ready.coins], [2, null, s.coins]);
    await close();
  }
  async function handIn(who) {
    const [target] = customers[who];
    await action('book'); await action(card(who)); await action('visit-' + target);
    await walk.approach(target);
    await walk.interact(target);
    await el('#eco-modal .sheet[data-kind^="client"]').waitFor();
    assert.equal(await modal.locator('[data-action^="visit-"]').count(), 0, 'Client switch without a board');
    if (await control(card(who)).isVisible()) await action(card(who));
    await control('hand-in').waitFor();
    await shot('10-delivery-' + who);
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
      assert.ok(await modal.locator('[data-action="spring-go"]').isVisible(), 'Missing first adventure offer');
      assert.match(receipt, /[Рр]одник/);
    }
    await shot('10-receipt-' + who);
    await close();
    await mark(who);
  }
  // Convert the measured camera origin to real CSS pixels. A HUD intercept is a failure:
  // never use force:true, hidden DOM controls, direct reducers, game globals or teleports.
  const point = async obj => {
    assert.ok(obj, 'Unknown spring map point');
    const p = await page.evaluate(({ x, y }) => {
      const canvas = document.querySelector('#eco-world canvas'), box = canvas.getBoundingClientRect();
      const view = window.storyProbe;
      x = Math.round(box.x + (x - view.x) * box.width / 720);
      y = Math.round(box.y + (y - view.y) * box.width / 720);
      const element = document.elementFromPoint(x, y);
      return { x, y, clear: element === canvas, blocker: element?.outerHTML.slice(0, 100) };
    }, { x: obj.x, y: obj.y });
    assert.ok(p.clear, [at, obj.id, p.x, p.y, 'blocked by', p.blocker].join(' '));
    return { x: p.x, y: p.y };
  };
  async function gesture(from, to, hold = 0) {
    const a = await point(from), b = to && await point(to);
    const touch = (type, p) => cdp.send('Input.dispatchTouchEvent', {
      type, touchPoints: p ? [{ ...p, id: 1 }] : [],
    });
    if (mobile) await touch('touchStart', a);
    else { await page.mouse.move(a.x, a.y); await page.mouse.down(); }
    if (b || hold) assert.equal(await world.getAttribute('data-ritual'), b ? 'telekinesis' : 'fire', at);
    if (b) {
      for (let t = 1; t <= 8; t++) {
        const x = Math.round(a.x + (b.x - a.x) * t / 8), y = Math.round(a.y + (b.y - a.y) * t / 8);
        if (mobile) await touch('touchMove', { x, y });
        else await page.mouse.move(x, y);
      }
    }
    if (hold) await page.waitForTimeout(hold);
    if (mobile) await touch('touchEnd');
    else await page.mouse.up();
  }
  async function sample(label) {
    const t0 = Date.now();
    const counts = await page.evaluate(() => window.storyProbe.frame);
    await page.waitForTimeout(2000);
    const frames = await page.evaluate(() => window.storyProbe.frame) - counts;
    const elapsed = Date.now() - t0;
    assert.ok(frames >= (reducedMotion === 'reduce' ? 1 : 2), 'Canvas stopped responding: ' + label);
    const m = { label, elapsed, frames, meanDrawIntervalMs: +(elapsed / frames).toFixed(1), reducedMotion };
    console.log(width, 'headless drawing sample (not device fps)', m);
    checkpoints.push(m);
  }
  async function adventure(hot) {
    await action('book');
    assert.match(await modal.innerText(), /[Рр]одник/);
    await shot('11-journal');
    const beforeSpring=await read();
    await action('spring-go');
    await walk.interact('shrine');
    const arrived=await change(beforeSpring,'SPRING_START');
    assert.ok(arrived.free.adventure.started);
    assert.ok(arrived.now < hot.brewing.readyAt, 'Reached shrine only after brewing ended');
    assert.deepEqual(arrived.brewing, hot.brewing);
    await close();
    await mark('spring-start');
    assert.match(await el('#eco-goal-detail').innerText(), /знак/);
    await press(el('#eco-guide'));
    assert.match(await el('#eco-explore-hint').innerText(), /Уголёк/);
    await action('close-goal-hint');
    await action('palette'); await action('spell-telekinesis');
    await shot('12-asleep');
    await sample('shrine');
    assert.ok(await page.evaluate(() => window.storyProbe.springArt['sleep.webp'] > 0), 'Sleeping art missing');
    const noCharge = async before => {
      // An independently regenerating plant can update the clock and node list.
      const current = await read();
      for (const k of ['history', 'inventory', 'coins', 'sapphires', 'xp', 'free', 'orders', 'brewing']) {
        assert.deepEqual(current[k], before[k], at + ' changed ' + k);
      }
    };
    const drag = async (id, match) => {
      at = 'drag-' + id + '-' + match;
      const before = await read();
      await gesture(stones.find(p => p.id === id), sockets.find(p => p.id === match));
      if (id !== match) {
        await shot('13-wrong-mark');
        assert.match(await el('#eco-toast').innerText(), /[Зз]нак|[Вв]ыемк/);
        await noCharge(before);
      } else {
        const s = await change(before, 'SPRING_MOVE');
        assert.deepEqual(s.free.adventure.stones, [...before.free.adventure.stones, id]);
        assert.equal(s.history.at(-1).choice, match);
        await page.waitForTimeout(180);
      }
    };
    await drag('crescent', 'star');
    for (const id of ['crescent', 'star', 'spiral']) await drag(id, id);
    assert.match(await el('#eco-goal-detail').innerText(), /родник.*спит/i);
    await action('palette'); await action('spell-fire');
    await shot('14-stones');
    await mark('telekinesis');
    const light = async (id, ms, valid) => {
      at = 'heat-' + id + '-' + ms;
      const before = await read();
      await gesture(braziers.find(p => p.id === id), null, ms);
      if (!valid) {
        await shot('15-too-early');
        assert.match(await el('#eco-toast').innerText(), /рано|разгореться/);
        await noCharge(before);
      } else {
        const s = await change(before, 'SPRING_HEAT');
        assert.deepEqual(s.free.adventure.flames, [...before.free.adventure.flames, id]);
        await page.waitForTimeout(180);
      }
    };
    await light('right', 120, false);
    await light('right', 1540, true);
    await light('left', 880, true);
    await light('center', 1210, true);
    await shot('16-flames');
    await mark('fire');
    const probe = await page.evaluate(() => window.storyProbe);
    const input = mobile ? 'touch-' : 'mouse-';
    assert.ok(probe.pointer[input + 'pointerdown'] >= 8 && probe.pointer[input + 'pointerup'] >= 8);
    assert.ok(probe.pointer[input + 'pointermove'] >= 4);
    assert.equal(probe.pointer[input + 'pointercancel'] || 0, 0);
    const before = await read();
    at = 'awaken';
    await gesture({ ...shrine, y: shrine.y - shrine.h / 2 });
    const awake = await change(before, 'SPRING_AWAKEN');
    assert.ok(awake.free.adventure.fox && !awake.free.adventure.sensed);
    assert.deepEqual(awake.inventory, hot.inventory);
    await shot('17-awakening');
    await close();
    await page.waitForFunction(() => window.storyProbe.springArt['awake.webp'] > 0 &&
      Object.keys(window.storyProbe.springArt).some(k => k.startsWith('fox')), null, { timeout: 5000 });
    await shot('18-fox');
    await mark('fox');
    const found = await transaction('fox-sense', 'FOX_SENSE');
    assert.ok(found.free.adventure.sensed && !found.free.adventure.claimed);
    await close();
    await shot('19-sense');
    at = 'fox-cache';
    await walk.interact('fox-cache');
    const done = await change(found, 'FOX_CACHE');
    assert.deepEqual(done.inventory, { ...hot.inventory, rare: hot.inventory.rare + 1 });
    assert.deepEqual([done.coins, done.sapphires, done.xp, done.orders], [60, 5, 45, 1]);
    assert.deepEqual(done.brewing, hot.brewing);
    assert.deepEqual(done.free.accepted, hot.free.accepted);
    assert.ok(done.free.adventure.claimed);
    await shot('20-cache');
    await close();
    await mark('cache');
    await reload();
    await page.waitForFunction(() => Object.keys(window.storyProbe.springArt).some(k => k.startsWith('fox')));
    assert.ok((await read()).free.adventure.claimed, 'Reload reopened the cache');
    await shot('21-with-fox');
    await action('exp-familiars');
    await action('exp-pet-kapel');
    await el('#eco-modal .sheet[data-kind="familiar"]').waitFor();
    await action('fox-sense');
    assert.match(await el('#eco-toast').innerText(), /пыль/);
    await noCharge(done);
  }
  const cdp = await context.newCDPSession(page);
  try {
    if (width === 1280) await protectOldSaves();
    await prologue();
    await accept('agafya');
    const first = await prepare('agafya');
    assert.ok(!first.free.adventure.started);
    await collect(first);
    await handIn('agafya');
    await reload();
    assert.equal((await read()).coins, 60);
    assert.equal((await el('#eco-level').innerText()).trim(), 'Ур. 2');
    await accept('veda');
    const second = await prepare('veda');
    await adventure(second);
    await collect(second);
    await handIn('veda');
    await reload();
    const s = await read();
    assert.deepEqual([s.orders, s.free.sold.P, s.coins, s.sapphires, s.xp, s.inventory.rare], [2, 2, 100, 5, 55, 1]);
    for (const [type, count] of Object.entries({ FREE_BREW: 2, FREE_SELL: 2, SPRING_START: 1, SPRING_MOVE: 3,
      SPRING_HEAT: 3, SPRING_AWAKEN: 1, FOX_SENSE: 1, FOX_CACHE: 1 })) {
      assert.equal(s.history.filter(a => a.type === type).length, count, type);
    }
    if (entry === 'index.html') {
      at = 'trial7-direct-entry';
      await page.goto(origin + '/trial7.html');
      await page.waitForURL(url);
      await el('#eco-app[data-journey="trial7"]').waitFor();
      await world.waitFor();
      assert.deepEqual((await read()).history, s.history, 'Direct link erased progress');
    }
    await action('book');
    assert.match(await control('exp-familiars').getAttribute('aria-label'), /Капель/);
    assert.match(await modal.innerText(), /Сад Веды/);
    await shot('22-journal');
    await close();
    await isolated();
    assert.deepEqual(errors, []);
    await mark('verified');
    if (shots) await fs.writeFile(path.join(shots, width + '-timings.json'),
      JSON.stringify({ width, height, hero, realTime, errors, checkpoints }, null, 2));
    console.log('PASS', width, height, hero, Date.now() - started, 'ms elapsed,', skipped, 'ms idle time skipped');
  } catch (e) {
    if (shots) await page.screenshot({ path: path.join(shots, width + '-failure.png') }).catch(() => {});
    console.error('FAIL', width, at, errors, e.message, await el('body').innerText().catch(() => ''));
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
