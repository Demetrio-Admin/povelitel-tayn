/**
 * Isolated economic alpha. From repository root:
 *   node node_modules/vite/bin/vite.js build --config vite.economy.config.js
 *   node tests/e2e/economy-alpha.mjs
 *
 * Optional: CHROMIUM_EXECUTABLE_PATH, ECONOMY_DIST, ECONOMY_ENTRY, ECONOMY_SCREENSHOTS,
 * ECONOMY_VIEWPORTS=360,390,1280. 390 plays through the final complaint and an
 * optional post-story order (upgraded cauldron, no automatic sale);
 * 360 and desktop both complete the first harvest and two paid contracts.
 * Set ECONOMY_REAL_TIME=1 to wait out all timers.
 * The default is NOT a playtime measurement. We skip idle time only; all gameplay
 * goes through the actual controls. No teleportation, imported game code or save edits.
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
const key = 'koldovstvo.economy.alpha.v1';
const runs = [[360,640,'warlock'], [390,844,'witch'], [1280,800,'warlock']]
  .filter(([w]) => !process.env.ECONOMY_VIEWPORTS || process.env.ECONOMY_VIEWPORTS.split(',').includes(String(w)));
assert.ok(runs.length, 'No matching viewports');
assert.match(entry, /^[a-zA-Z0-9_-]+\.html$/);
await fs.access(path.join(dist,entry));
if (shots) await fs.mkdir(shots,{recursive:true});
const mime = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html; charset=utf-8',
  '.woff':'font/woff', '.woff2':'font/woff2', '.webp':'image/webp', '.png':'image/png', '.ico':'image/x-icon',
  '.svg':'image/svg+xml', '.jpg':'image/jpeg', '.json':'application/json', '.mp3':'audio/mpeg', '.ogg':'audio/ogg' };
const server = createServer(async (req,res) => {
  try {
    const file = path.resolve(dist,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    if (path.relative(dist,file).startsWith('..')) throw Error('Forbidden path');
    const data = await fs.readFile(file);
    res.writeHead(200, {'Content-Type':mime[path.extname(file)] || 'application/octet-stream'}).end(data);
  } catch { res.writeHead(404).end('Not found'); }
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const origin = 'http://127.0.0.1:'+server.address().port;
const url = origin+'/'+entry;

// Read-only rendering probe. Record the sprites actually painted on the visible
// canvas after the terrain pass, not just filenames preloaded by the page.
function observeCanvas() {
  const draw = CanvasRenderingContext2D.prototype.drawImage;
  const frame = window.__qaFrame = {};
  CanvasRenderingContext2D.prototype.drawImage = function(image,...args) {
    draw.call(this,image,...args);
    if (!this.canvas.isConnected) return;
    if (image instanceof HTMLCanvasElement && args.length === 2) {
      for (const k in frame) delete frame[k];
    }
    if (!image.src || args.length < 4 || image.src.startsWith('data:')) return;
    const name = image.src.split('/').pop().split('?')[0];
    const [x,y,w,h] = args.slice(-4);
    const m = this.getTransform();
    const center = {x:m.a*(x+w/2)+m.e,y:m.d*(y+h/2)+m.f,h:Math.abs(m.d*h)};
    if (center.x>=0 && center.x<this.canvas.width && center.y>=0 && center.y<this.canvas.height)
      frame[name] = center;
  };
}

async function play(width,height,hero) {
  const mobile = width < 600;
  // Desktop also checks isolation from prior versions; alpha always starts empty.
  const old = mobile ? {} : Object.fromEntries([
    'witch_rpg_auth_v2','koldovstvo_next_save_v1',...['v1','v2','v3'].map(v=>'koldovstvo.economy.prologue.'+v)
  ].map(name => [name,'untouched-'+name]));
  const storageState = {cookies:[],origins:[{origin, localStorage:Object.entries(old).map(([name,value])=>({name,value}))}]};
  const context = await browser.newContext({viewport:{width,height}, hasTouch:mobile, isMobile:mobile, locale:'ru-RU', storageState});
  const errors = [];
  const layout = new Set();
  const page = await context.newPage();
  const began = Date.now();
  let skipped = 0, at = 'boot';
  page.setDefaultTimeout(25000);
  await page.addInitScript(observeCanvas);
  // Keep the accelerated run away from the UTC+05 daily reset boundary.
  if (!realTime) await page.clock.install({time:new Date('2026-12-14T07:00:00Z')});
  await page.route('**/*', route => {
    const resource = new URL(route.request().url());
    if (resource.origin !== origin || /\/(?:ref(?:erence)?s?|screenshots?|mockups?)\//i.test(resource.pathname)) {
      errors.push('Unexpected request: '+resource.href);
      return route.abort();
    }
    return route.continue();
  });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', e => { if (e.type()==='error') errors.push(e.text()); });
  page.on('response', r => { if (r.status()>=400) errors.push(r.status()+' '+r.url()); });
  const el = selector => page.locator(selector);
  const control = a => el('[data-action="'+a+'"]:visible').last();
  const click = async target => {
    const node = typeof target === 'string' ? el(target) : target;
    if (mobile) await node.tap(); else await node.click();
  };
  const action = a => click(control(a));
  const read = () => page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const checkOtherSaves = async () => assert.deepEqual(await page.evaluate(k => Object.fromEntries(
    Object.keys(localStorage).filter(name=>name!==k).map(name=>[name,localStorage.getItem(name)])),key), old);
  const shot = async name => {
    at = name;
    await page.waitForTimeout(160);
    if (shots) await page.screenshot({path:path.join(shots,width+'-'+name+'.png')});
    const issues = await page.evaluate(() => {
      const bad = [];
      if (document.documentElement.scrollWidth>innerWidth+1) bad.push('page wider than viewport');
      if (/\[object Object\]|undefined|NaN/.test(document.body.innerText)) bad.push('broken label');
      const bounds = document.querySelector('#eco-app').getBoundingClientRect();
      for (const button of document.querySelectorAll('button')) {
        const r = button.getBoundingClientRect();
        if (!r.width || !r.height || getComputedStyle(button).visibility==='hidden') continue;
        if (r.left < bounds.left-2 || r.right > bounds.right+2 ||
            (button.matches('.sheet button,.cutscene-card button') && button.scrollWidth>button.clientWidth+3))
          bad.push('clipped: '+(button.innerText || button.id));
      }
      const detail = document.querySelector('#eco-goal-detail');
      if (detail.scrollHeight>detail.clientHeight+1) bad.push('quest line clamped: '+detail.innerText);
      if (document.querySelector('#eco-modal').hidden) {
        for (const label of document.querySelectorAll('.medal span')) {
          const text = document.createRange();
          text.selectNodeContents(label);
          for (const r of text.getClientRects()) {
            if (!r.width || !r.height) continue;
            if (r.left<bounds.left-1 || r.right>bounds.right+1 || r.bottom>bounds.bottom+1)
              bad.push('HUD text clipped: '+label.innerText);
            const hit = document.elementFromPoint(r.x+r.width/2,r.bottom-2)?.closest('button');
            if (hit && !hit.contains(label)) bad.push(label.innerText+' overlaps '+hit.innerText);
          }
        }
      }
      return bad;
    });
    for (const issue of issues) if (!layout.has(issue)) {
      console.warn('Layout',width,name,issue);
      layout.add(issue);
    }
    assert.deepEqual(errors,[],name);
  };
  const world = '#eco-world canvas';
  const sprite = regex => page.evaluate(({source,world}) => {
    const canvas = document.querySelector(world), rect = canvas.getBoundingClientRect();
    const [file,d] = Object.entries(window.__qaFrame).find(([file])=>new RegExp(source,'i').test(file)) || [];
    if (!d) return null;
    return {file,x:rect.left+d.x*rect.width/canvas.width,y:rect.top+d.y*rect.height/canvas.height,
      height:d.h*rect.height/canvas.height,logical:d.h*rect.height/canvas.height*720/rect.width};
  }, {source:regex.source,world});
  const heroFile = hero==='witch' ? /^hero_(?:down|side|up)\./ : /^warlock_(?:down|side|up)\./;
  const tap = async ({x,y}) => mobile ? page.touchscreen.tap(x,y) : page.mouse.click(x,y);
  const motion = async () => {
    const before = await sprite(heroFile);
    assert.ok(before, 'Wrong hero sprite');
    const box = await el(world).boundingBox();
    assert.ok(Math.abs(box.width-Math.min(width,height*720/1280))<=1 && Math.abs(box.height-height)<=1);
    assert.ok(Math.abs(before.logical-120)<5, JSON.stringify(before));
    console.log(width,hero,'height',before.height.toFixed(1)+' CSS px,',before.logical.toFixed(1)+' logical px');
    if (mobile) {
      const stick = await el('#eco-joystick').boundingBox();
      assert.ok(stick,'Joystick not visible');
      const cdp = await context.newCDPSession(page);
      const touch = (type,d=0) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:
        [{x:stick.x+stick.width/2+d,y:stick.y+stick.height/2,id:1}]});
      await touch('touchStart');
      await touch('touchMove',stick.width*.4);
      await page.waitForTimeout(260);
      await touch('touchEnd');
      await cdp.detach();
    } else {
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(260);
      await page.keyboard.up('ArrowRight');
    }
    await page.waitForTimeout(180);
    const after = await sprite(heroFile);
    assert.ok(after && after.x > before.x+3, 'Movement control did not move the hero');
  };
  const checkpoint = async (stage, coins) => {
    const s = await read();
    assert.equal(s.stage,stage,at);
    assert.equal(s.hero,hero,at);
    assert.equal(s.coins,coins,at);
    assert.equal(Number(await el('#eco-coins').innerText()),coins,at);
    assert.equal(Number(await el('#eco-sapphires').innerText()),s.sapphires,at);
    assert.equal(Number(await el('#eco-xp').innerText()),s.xp,at);
    assert.equal((await el('#eco-level').innerText()).trim(),'Ур. '+(1+Math.floor(s.xp/60)),at);
    assert.ok((await el('#eco-goal-title').innerText()).trim(),at);
    assert.equal(await el('[data-action^="start-line-"], [data-action="stop-line"]').count(),0);
    console.log(width,stage,coins,'coins',s.sapphires,'sapphires',s.xp,'XP');
    return s;
  };
  const reload = async () => {
    const was = await read();
    await page.reload();
    await el(world).waitFor();
    const now = await read();
    for (const prop of ['stage','hero','coins','sapphires','xp','inventory','cleaned','bed','crop','magic',
      'potLevel','orders','extra','extraSold','settlement','history'])
      assert.deepEqual(now[prop],was[prop],'Reload changed '+prop);
    await checkOtherSaves();
  };
  // Only game actions append to the ledger. Waiting for it to change avoids
  // treating a passive timer tick (or a label animation) as an interaction.
  const progress = s => page.waitForFunction(([k,n]) =>
    JSON.parse(localStorage.getItem(k)).history.length > n,[key,s.history.length]);
  const close = async () => {
    if (await control('close').isVisible()) await action('close');
  };
  // "К цели" is the same walk-and-interact button available to the player.
  const goal = async (name, button, {spell, direct}={}) => {
    at = name;
    await close();
    const before = await read();
    if (spell) {
      await action('spell-'+spell);
      assert.equal(await control('spell-'+spell).getAttribute('aria-pressed'),'true');
    }
    if (direct) {
      const obj = await sprite(direct);
      assert.ok(obj,'Missing '+name+' sprite');
      await tap(obj);
    } else if (!mobile && name==='light-hearth') await page.keyboard.press('KeyE');
    else if (width===360 && name==='light-hearth') await click('#eco-interact');
    else await click('#eco-guide');
    if (shots && button && ['cobweb','hearth','cauldron','Goran','first payment','Telekinesis II','glare complaint'].includes(name)) {
      await control(button).waitFor();
      await shot('panel-'+name.replaceAll(' ','-'));
    }
    if (button) await action(button);
    await progress(before);
    if (button==='settle-repair') await shot('18-finish');
    if (button!=='batch') await close(); // the brew timer sheet must stay open for finishBrew
    const after = await read();
    assert.equal(after.history.length,before.history.length+1,'Duplicate action: '+name);
    return after;
  };
  const waitUntil = async (deadline, natural=false) => {
    const delay = Math.ceil(deadline - await page.evaluate(()=>Date.now()));
    assert.ok(Number.isFinite(delay),'Missing timer');
    if (delay<=0) return;
    if (realTime || natural) await page.waitForTimeout(delay+150);
    else {
      await page.clock.setSystemTime(deadline+100);
      skipped += delay+100;
    }
    await page.waitForTimeout(850);
  };
  const finishBrew = async first => {
    assert.ok(await control('collect').isDisabled(),'Recipe can be collected before the timer');
    if (first) await shot('11-brew-running');
    await close();
    const s = await read();
    assert.ok(s.brewing?.readyAt, 'Expected a timed brew');
    const duration = first ? 18000 : s.potLevel===2 ? {coating:52000,potion:45000,lantern:70000}[s.brewing.product] :
      s.brewing.product==='potion' ? 60000 :
      s.brewing.product==='coating' && s.dryer ? 65000 : 90000;
    assert.equal(s.brewing.readyAt-s.brewing.startedAt,duration);
    if (first) {
      await reload();
      assert.equal((await read()).brewing.readyAt,s.brewing.readyAt,'Brew restarted');
    }
    // One mobile run always waits out the entire initial brew in real time.
    await waitUntil(s.brewing.readyAt, first && width===360);
    assert.equal((await read()).coins,s.coins,'Auto-sale before collection');
    const collected = await goal('collect','collect');
    assert.ok(!collected.brewing);
    assert.equal(collected.inventory[s.brewing.product],s.brewing.count);
  };
  // Follow the *visible* objective when resources respawn or the second crop
  // becomes ready. Full runs and accelerated runs may take different routes.
  const contract = async (id, next, balance) => {
    const extra = id==='s-extra';
    const request = extra ? await read() : await goal(id+' accept','contract');
    assert.equal(request.stage,'order');
    const needs = id.startsWith('p') ? {herb:2,mushroom:2} :
      id.startsWith('s') ? {resin:2,dust:1} : {rare:1,resin:1,dust:1};
    for (let attempts=0; ; attempts++) {
      const {inventory} = await read();
      if (Object.entries(needs).every(([i,n]) => inventory[i]>=n)) break;
      const hint = await el('#eco-goal-detail').innerText();
      assert.ok(attempts<12, 'Cannot gather materials for '+id+': '+hint);
      const countdown = hint.match(/(\d+):(\d+)/);
      if (countdown) {
        const delay = 60*Number(countdown[1])+Number(countdown[2]);
        assert.ok(delay>0 && delay<=180, hint);
        await waitUntil(await page.evaluate(()=>Date.now())+1000*delay);
      } else if (/Посади/i.test(hint)) await goal(id+' plant','plant');
      else if (/урожай/i.test(hint)) await goal(id+' harvest','harvest');
      else if (/смол/i.test(hint)) {
        await goal(id+' warm resin',null,{spell:'fire'});
        if (extra) await upgradePot();
      }
      else await goal(id+' gather '+hint);
    }
    const recipe = {s1:['dust','resin'],f:['rare','dust','resin']}[id];
    if (recipe) {
      await click('#eco-guide');
      await control('add-'+recipe[0]).waitFor();
      await shot(id+'-recipe');
      for (const item of recipe) await action('add-'+item);
      await action(id==='f'?'craft':'batch');
    } else await goal(id+' brew','batch');
    const paid = request.coins-(id==='f'?10:extra?80:0);
    assert.equal((await read()).coins,paid,id+' ingredients cost');
    await finishBrew(false);
    await checkpoint(id==='f'?'deliver':'sell',paid);
    if (id==='f') await goal('light lantern',null,{spell:'fire'});
    else await goal(id+' manual sale','sell');
    const after = await checkpoint(next,balance);
    assert.equal(after.orders,request.orders+(extra?0:1));
    if (extra) assert.deepEqual([after.extraSold,after.extra,after.potLevel],[1,null,2]);
    await shot(id+'-delivered');
  };
  // The spare resin for the upgrade must be gathered manually. Neither
  // the guide nor the upgrade screen is allowed to spend the order's stock.
  const upgradePot = async () => {
    const s = await read();
    assert.equal(s.inventory.resin,2);
    const open = async () => { await action('menu'); await action('homestead'); await action('open-pot-upgrade'); };
    await open();
    assert.ok(await control('pot-upgrade').isDisabled(),'Order stock is not reserved');
    await close();
    const ready = Math.min(...Object.entries(s.nodes)
      .filter(([id,n])=>id.startsWith('resin') && n.uses<4).map(([,n])=>n.readyAt));
    await waitUntil(ready);
    await page.waitForTimeout(1000); // let the fire effect finish before tapping the next stump
    await shot('18-spare-resin');
    const gathered = await goal('spare resin',null,{spell:'fire',direct:/^node_amber_resin\./});
    assert.equal(gathered.inventory.resin,4);
    await open();
    await shot('18-upgrade');
    await action('pot-upgrade'); await close();
    const upgraded = await checkpoint('order',400);
    assert.deepEqual([upgraded.inventory.resin,upgraded.potLevel],[3,2]);
    await reload();
    await shot('18-upgraded');
    assert.ok(await sprite(/^pot-upgrade\./),'Improved cauldron did not persist');
  };
  const restOfChapter = async () => {
    await goal('robin','bird');
    await contract('p3','upgrade',100);
    const upgrade = await goal('Telekinesis II','upgrade');
    assert.deepEqual([upgrade.xp,upgrade.inventory.dust,upgrade.magic.telekinesis],[50,0,2]);
    await checkpoint('trail',40);
    await reload();
    await goal('boulder',null,{spell:'telekinesis'});
    assert.equal((await checkpoint('lantern',40)).sapphires,7);
    assert.equal((await goal('rare mushroom')).inventory.rare,1);
    await goal('girl at the river','lantern');
    await contract('p4','mortar',80);
    await goal('buy mortar','buy-mortar');
    assert.ok((await checkpoint('contract',30)).mortar);
    await contract('s1','dryer',100);
    await goal('buy dryer','buy-dryer');
    assert.ok((await checkpoint('contract',0)).dryer);
    await reload();
    await shot('workshop');
    assert.ok(await sprite(/^mortar\./),'Purchased mortar did not appear');
    assert.ok(await sprite(/^dryer\./),'Purchased dryer did not appear');
    await contract('s2','contract',70);
    await contract('p5','contract',110);
    await contract('s3','contract',180);
    await contract('s4','contract',250);
    await contract('s5','contract',320);
    await contract('f','complaint',410);
    await goal('glare complaint','settle-repair');
    const done = await checkpoint('done',480);
    assert.deepEqual([done.orders,done.sapphires,done.settlement,done.lanternLit,done.xp],[11,12,'repair',true,117]);
    console.log(width,'story:',done.history.length,'recorded actions,',
      Math.round((Date.now()-began)/1000)+'s scripted play,',Math.round(skipped/1000)+'s timers skipped');
    await reload();
    await shot('18-done');
    await action('menu'); await action('homestead'); await action('extra');
    await shot('18-extra');
    await action('extra-S');
    await contract('s-extra','done',470);
    await reload();
    assert.equal((await read()).xp,119);
    await action('menu'); await action('homestead'); await action('extra');
    assert.ok(await control('extra-S').isDisabled(),'Repeat customer paid twice');
    assert.ok(await control('extra-P').isEnabled(),'Unrelated order unavailable');
    await close();
  };
  const checkMenusAndReset = async () => {
    const before = await read();
    await action('book'); await shot('19-grimoire'); await close();
    await action('bag'); await shot('20-bag'); await close();
    await action('menu'); await shot('21-menu');
    await action('homestead'); await shot('22-homestead');
    assert.equal(await el('[data-action^="start-line-"]').count(),0);
    await close();
    assert.equal((await read()).history.length,before.history.length);
    await action('menu'); await action('daily'); await shot('23-daily');
    await action('daily-claim');
    assert.ok(await control('daily-claim').isDisabled());
    assert.equal((await read()).sapphires,before.sapphires+3);
    await close(); await reload();
    await action('menu'); await action('daily');
    assert.ok(await control('daily-claim').isDisabled(),'Repeated daily claim');
    await close();
    await action('menu'); await action('reset'); await close();
    assert.equal((await read()).coins,before.coins,'Cancel reset changed wallet');
    await action('menu'); await action('reset'); await action('reset-confirm');
    await control('choose-witch').waitFor();
    const blank = await read();
    assert.deepEqual([blank.stage,blank.hero,blank.sapphires,blank.coins,blank.history.length],['select',null,0,0,0]);
  };
  try {
    await page.goto(url);
    await control('choose-'+hero).waitFor();
    await shot('00-choose');
    await action('choose-'+hero);
    await action('start-story');
    await control('cutscene-next').waitFor();
    if (width===360) {
      await reload();
      assert.equal((await read()).stage,'expulsion');
      await control('cutscene-next').waitFor();
    }
    await shot('01-expulsion');
    if (!mobile) await action('skip-cutscene');
    else for (let i=0;i<3;i++) await action('cutscene-next');
    await el(world).waitFor();
    await close();
    await checkpoint('cleanup',0);
    await shot('02-abandoned');
    assert.ok(await sprite(/^hearth-broken\./),'Missing damaged hearth');
    assert.ok(await sprite(/^pot-old\./),'Missing damaged cauldron');
    await motion();
    if (width===390) {
      await page.setViewportSize({width:720,height:1280});
      await shot('02-native-720');
      assert.ok(Math.abs((await sprite(heroFile)).height-120)<5);
      await page.setViewportSize({width,height});
      await page.waitForTimeout(200);
    }
    for (const [i,id] of ['cobweb','rubbish','broom'].entries()) {
      const drawn = new RegExp(id);
      assert.ok(await sprite(drawn),'Not drawn: '+id);
      const s = await goal(id,'clean',{direct:width===390 ? drawn : null});
      assert.ok(s.cleaned.includes(id));
      await page.waitForTimeout(700); // end of the actual 630 ms cleaning animation
      await shot('0'+(3+i)+'-'+id);
      assert.equal(await sprite(drawn),null,'Cleaned sprite still present: '+id);
      if (i===0) await reload();
    }
    await checkpoint('repair',0);
    for (const id of ['wood1','stone1','stone2']) assert.ok((await goal(id)).gathered.includes(id),id);
    assert.ok((await goal('hearth','repair')).hearthRepaired);
    await shot('06-repaired');
    assert.equal(await sprite(/^hearth-broken\./),null);
    assert.ok(await sprite(/^hearth-repaired\./),'Unlit repaired hearth did not appear');
    if (width===390) {
      const before = await read();
      await action('spell-telekinesis'); await click('#eco-guide');
      assert.match(await el('#eco-toast').innerText(),/Огонь/);
      assert.deepEqual((await read()).history,before.history,'Wrong spell awarded progress');
    }
    assert.ok((await goal('light-hearth',null,{spell:'fire'})).hearthLit);
    await page.waitForTimeout(900);
    await shot('07-lit');
    assert.ok(await sprite(/^hearth-lit\./),'Lit hearth did not appear');
    assert.equal(await sprite(/^hearth-repaired\./),null);
    assert.ok((await goal('wood2')).gathered.includes('wood2'));
    assert.equal((await goal('cauldron','repair')).potLevel,1);
    await checkpoint('goran',0);
    await reload();
    await shot('08-home');
    assert.ok(await sprite(/^pot-good\./),'Repaired cauldron did not persist');
    assert.equal(await sprite(/^pot-old\./),null);
    await goal('Goran','goran');
    await checkpoint('first',0);
    assert.equal((await goal('herb1')).inventory.herb,1);
    assert.ok((await goal('log',null,{spell:'telekinesis'})).logMoved);
    await shot('09-log');
    assert.equal((await goal('mushroom1')).inventory.mushroom,1);
    await click('#eco-guide');
    await control('add-herb').waitFor();
    await shot('10-recipe');
    if (await control('add-mushroom').isVisible() && await control('add-mushroom').isEnabled()) {
      await action('add-mushroom');
      assert.deepEqual((await read()).brew,[],'Wrong recipe accepted');
    }
    await action('add-herb');
    if (width===390) {
      await close(); await reload();
      assert.deepEqual((await read()).brew,['herb']);
      await click('#eco-guide');
    }
    await action('add-mushroom'); await action('brew');
    await finishBrew(true);
    await checkpoint('heal',0);
    await goal('first payment','heal');
    assert.equal((await checkpoint('contract',20)).sapphires,5);
    await reload();
    await shot('12-first-payment');
    await goal('first contract','contract');
    await checkpoint('order',20);
    for (let i=0;i<4;i++) await goal('first batch ingredient '+i);
    await goal('first batch','batch');
    await finishBrew(false);
    await checkpoint('sell',20);
    await goal('manual sale','sell');
    await checkpoint('veda',60);
    assert.ok(await sprite(/^stall\./),'The travelling shop is missing');
    await reload();
    await shot('13-sale');
    await goal('Veda','veda');
    await checkpoint('place',60);
    await click('#eco-guide');
    await page.waitForFunction(()=>Object.keys(window.__qaFrame).some(k=>/^(hero|warlock)_walk_/.test(k)));
    await page.waitForFunction(()=>Object.keys(window.__qaFrame).some(k=>/^(hero|warlock)_(side|up|down)\./.test(k)));
    // The guide stops 100 units south of the middle plot. Tap a real plus,
    // using the 720-unit camera width and 62% vertical anchor, not a save.
    const box = await el(world).boundingBox();
    const offset = width===360 ? -135 : mobile ? 0 : 135;
    await shot('14-choose-plot');
    await tap({x:box.x+box.width*(.5+offset/720),y:box.y+.62*box.height-139.5*box.width/720});
    await control('place').waitFor();
    await shot('14-plot');
    await action('place');
    await close();
    assert.deepEqual((await checkpoint('plant',20)).bed,{x:1185+offset,y:4714});
    await goal('plant','plant');
    const planted = await checkpoint('contract',20);
    assert.ok(planted.crop?.readyAt);
    await reload();
    await shot('15-planted');
    await goal('Veda contract','contract');
    await goal('mushroom for Veda 1');
    await goal('mushroom for Veda 2');
    await waitUntil(planted.crop.readyAt);
    await goal('harvest','harvest');
    await shot('16-harvest');
    assert.ok(await sprite(/^bed\./),'Placed herb bed is missing');
    await goal('batch for Veda','batch');
    await finishBrew(false);
    await goal('manual sale to Veda','sell');
    await checkpoint('bird',60);
    await shot('17-second-order');
    if (width===390) await restOfChapter();
    await checkMenusAndReset();
    await checkOtherSaves();
    assert.deepEqual(errors,[]);
    assert.deepEqual([...layout],[]);
    console.log('PASS',width,height,hero,Math.round((Date.now()-began)/1000)+'s elapsed,',Math.round(skipped/1000)+'s idle time skipped');
  } catch (e) {
    if (shots) await page.screenshot({path:path.join(shots,width+'-failure.png')}).catch(()=>{});
    console.error('FAIL',width,at,errors,await read().catch(()=>null),await el('body').innerText().catch(()=>''),e);
    throw e;
  } finally { await context.close(); }
}

let browser;
try {
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || process.env.CHROME_PATH});
  const results = await Promise.allSettled(runs.map(args=>play(...args)));
  if (results.some(r=>r.status==='rejected')) process.exitCode = 1;
} finally {
  await browser?.close();
  server.close();
}
