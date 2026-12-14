/**
 * Isolated economic alpha. From repository root:
 *   node node_modules/vite/bin/vite.js build --config vite.economy.config.js
 *   node tests/e2e/economy-alpha.mjs
 *
 * Optional: CHROMIUM_EXECUTABLE_PATH, ECONOMY_DIST, ECONOMY_ENTRY, ECONOMY_SCREENSHOTS,
 * ECONOMY_VIEWPORTS=360,390,1280. Each viewport plays through all 11 orders.
 * 360 tests boosts with earned sapphires and an active garden upgrade. Desktop
 * tests the free early lesson. 390 checks the unboosted story and an optional
 * post-story order (upgraded cauldron, no automatic sale).
 * Set ECONOMY_REAL_TIME=1 to wait out all timers.
 * The default is NOT a playtime measurement. We skip idle time only; all gameplay
 * goes through the actual controls. No teleportation, imported game code or save edits.
 * A separate context checks migration with the previous build's v1 save journal.
 * The intro uses four full-screen living illustrations. Check the actual art,
 * atmospheric motion, hero-specific memory, skip, reduced motion and replay.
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
const settings = 'koldovstvo.economy.alpha.settings';
const runs = [[360,640,'warlock'], [390,844,'witch'], [1280,800,'warlock']]
  .filter(([w]) => !process.env.ECONOMY_VIEWPORTS || process.env.ECONOMY_VIEWPORTS.split(',').includes(String(w)));
assert.ok(runs.length, 'No matching viewports');
assert.match(entry, /^[a-zA-Z0-9_-]+\.html$/);
await fs.access(path.join(dist,entry));
if (shots) await fs.mkdir(shots,{recursive:true});
const mime = { '.js':'text/javascript', '.css':'text/css', '.html':'text/html; charset=utf-8',
  '.woff':'font/woff', '.woff2':'font/woff2', '.webp':'image/webp', '.png':'image/png', '.gif':'image/gif', '.ico':'image/x-icon',
  '.svg':'image/svg+xml', '.jpg':'image/jpeg', '.json':'application/json', '.mp3':'audio/mpeg', '.ogg':'audio/ogg' };
const exilePictures = hero => ['guild-exile','mercy-'+hero,'guild-entry','moonlit-porch'];
for (const hero of ['witch','warlock']) {
  for (const picture of exilePictures(hero)) await fs.access(path.join(dist,'assets/economy/ui',picture+'.webp'));
}
const server = createServer(async (req,res) => {
  try {
    const file = path.resolve(dist,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
    if (path.relative(dist,file).startsWith('..')) throw Error('Forbidden path');
    const data = await fs.readFile(file);
    // Leave the browser cache enabled so replay also exercises cached illustrations.
    res.writeHead(200, {'Content-Type':mime[path.extname(file)] || 'application/octet-stream',
      'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:"}).end(data);
  } catch { res.writeHead(404).end('Not found'); }
});
await new Promise(resolve => server.listen(0,'127.0.0.1',resolve));
const origin = 'http://127.0.0.1:'+server.address().port;
const url = origin+'/'+entry;

// Exact event journal and time from the previous alpha (7f815e98), at the start
// of the first batch. All other fields are caches; loading must replay these
// records even though they have no cat, heat, bellows or accelerator fields.
async function checkLegacy() {
  const now = 1797231600000;
  const gather = id => ({type:'GATHER',id});
  const history = [
    {type:'SELECT',hero:'witch'}, 'INTRO', ...['cobweb','rubbish','broom'].map(id=>({type:'CLEAN',id})),
    gather('wood1'), gather('stone1'), gather('stone2'), {type:'REPAIR',target:'hearth'},
    {type:'CAST',spell:'fire',target:'hearth'}, gather('wood2'), {type:'REPAIR',target:'cauldron'}, 'GORAN',
    gather('herb1'), {type:'CAST',spell:'telekinesis',target:'log'}, gather('mushroom1'),
    {type:'ADD',item:'herb'}, {type:'ADD',item:'mushroom'}, 'BREW', 'COLLECT', 'HEAL', 'CONTRACT',
    gather('herb2'), gather('herb3'), gather('mushroom2'), gather('mushroom3'), 'BATCH'
  ].map((event,i,list)=>({...(typeof event==='string'?{type:event}:event),now:now+(i-list.length+1)*20000}));
  const legacy = {version:1, now, history};
  const context = await browser.newContext({viewport:{width:360,height:640},hasTouch:true,isMobile:true,
    storageState:{cookies:[],origins:[{origin,localStorage:[{name:key,value:JSON.stringify(legacy)}]}]}});
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', e=>errors.push(e.message));
    await page.route('**/*',route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
    await page.clock.install({time:new Date(now+15000)});
    await page.goto(url);
    for (let i=0;i<2;i++) {
      if (i) await page.reload();
      await page.locator('#eco-guide').waitFor();
      const s = await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
      assert.deepEqual(s.history,history,'v1 journal mutated');
      assert.deepEqual([s.hero,s.stage,s.orders,s.coins,s.sapphires,s.xp,s.inventory.dust],['witch','order',0,20,5,30,1]);
      assert.deepEqual([s.brewing.startedAt,s.brewing.readyAt,s.brewing.count],[now,now+60000,2]);
      assert.deepEqual(s.cat,{talked:false,petted:false,heat:false});
      assert.equal(s.bellows,false);
      assert.equal(s.gardenLevel,0);
      assert.deepEqual(s.village,{});
    }
    await page.locator('#eco-guide').tap();
    const collect = page.locator('[data-action="collect"]');
    await collect.waitFor();
    assert.ok(await collect.isDisabled(),'Old batch collected too early');
    await page.clock.setSystemTime(now+61000);
    await collect.tap();
    const s = await page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
    assert.deepEqual([s.stage,s.inventory.potion,s.coins,s.sapphires,s.history.length],['sell',2,20,5,history.length+1]);
    assert.deepEqual(errors,[]);
    console.log('PASS v1 migration: 27-event old batch retained, manually collected after deadline');
  } finally { await context.close(); }
}

// Read-only rendering probe. Record the sprites actually painted on the visible
// canvas after the terrain pass, not just filenames preloaded by the page.
function observeCanvas() {
  const draw = CanvasRenderingContext2D.prototype.drawImage;
  const frame = window.__qaFrame = {};
  const camera = window.__qaCamera = {frames:0, minY:Infinity, maxY:-Infinity, step:0, route:false};
  const dash = CanvasRenderingContext2D.prototype.setLineDash;
  CanvasRenderingContext2D.prototype.setLineDash = function(segments) {
    if (this.canvas.parentElement?.id==='eco-world' && segments.join(',')==='1,22') camera.route=true;
    return dash.call(this,segments);
  };
  CanvasRenderingContext2D.prototype.drawImage = function(image,...args) {
    draw.call(this,image,...args);
    if (this.canvas.parentElement?.id!=='eco-world') return;
    if (image instanceof HTMLCanvasElement && args.length === 2) {
      for (const k in frame) delete frame[k];
      const m = this.getTransform(), x = -m.e/m.a, y = -m.f/m.d;
      // The terrain's translation gives the actual camera, independent of DPR.
      // A viewport change intentionally reframes the visible play area.
      if (camera.width===this.canvas.width && camera.height===this.canvas.height)
        camera.step=Math.max(camera.step, Math.hypot(x-camera.x,y-camera.y));
      Object.assign(camera,{x,y,width:this.canvas.width,height:this.canvas.height,route:false});
      camera.minY=Math.min(camera.minY,y); camera.maxY=Math.max(camera.maxY,y); camera.frames++;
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
  page.on('request', request => {
    const resource = new URL(request.url());
    if (resource.origin !== origin || /\/(?:ref(?:erence)?s?|screenshots?|mockups?)\//i.test(resource.pathname)) {
      errors.push('Unexpected request: '+resource.href);
    }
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
  const checkOtherSaves = async () => assert.deepEqual(await page.evaluate(own => Object.fromEntries(
    Object.keys(localStorage).filter(name=>!own.includes(name)).map(name=>[name,localStorage.getItem(name)])),[key,settings]),old);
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
      if (document.querySelector('#eco-modal').hidden && !document.querySelector('#eco-hud').hidden) {
        const bag = document.querySelector('.bag-button').getBoundingClientRect();
        const guide = document.querySelector('#eco-guide').getBoundingClientRect();
        if (bag.width<40 || bag.width>bounds.width*.26 || bag.top<bounds.height*.7 ||
            (guide.width && (guide.width<bounds.width*.5 || guide.bottom>bounds.height*.3)))
          bad.push('Controls outside the compact HUD');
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
  const exile = async (label='01-expulsion', still=false) => {
    const film = el('#eco-exile-animation');
    await film.waitFor();
    assert.equal(await film.getAttribute('data-hero'),hero);
    assert.equal(await el('#eco-cutscene-card').getAttribute('data-step'),'0','Intro must restart at the first line');
    const pictures = await film.locator('img').evaluateAll(imgs=>Promise.all(imgs.map(async img=>{
      await img.decode();
      return {path:new URL(img.currentSrc).pathname, width:img.naturalWidth, height:img.naturalHeight};
    })));
    assert.deepEqual(pictures.map(p=>path.basename(p.path,'.webp')),exilePictures(hero));
    assert.ok(pictures.every(p=>p.width>=720 && p.height>=1280),'Missing full-size intro art');
    assert.equal(await page.evaluate(()=>performance.getEntriesByType('resource').some(r=>/expulsion-.*[.]gif/.test(r.name))),false);
    assert.ok(await film.locator('.is-current .eco-mote').count()>0 && await film.locator('.is-current .eco-fog').count()>0);
    const rect = await film.boundingBox();
    const box = await el('#eco-app').boundingBox();
    assert.ok(Math.abs(rect.width-box.width)<1 && Math.abs(rect.height-box.height)<1,'Intro does not fill the game');
    if (still) {
      assert.equal(await film.evaluate(f=>f.getAnimations({subtree:true}).length),0);
      return;
    }
    await page.waitForTimeout(1050);
    await shot(label);
    const clip = {x:box.x+.14*box.width,y:box.y+.22*box.height,width:.72*box.width,height:.25*box.height};
    const opening = await page.screenshot({clip});
    await page.waitForTimeout(550);
    assert.ok(!opening.equals(await page.screenshot({clip})),'The full-screen illustration is frozen');
    await shot(label+'-action');
  };
  const motion = async () => {
    const before = await sprite(heroFile);
    assert.ok(before, 'Wrong hero sprite');
    const box = await el(world).boundingBox();
    assert.ok(Math.abs(box.width-Math.min(width,height*720/1280))<=1 && Math.abs(box.height-height)<=1);
    assert.ok(Math.abs(before.logical-120)<5, JSON.stringify(before));
    console.log(width,hero,'height',before.height.toFixed(1)+' CSS px,',before.logical.toFixed(1)+' logical px');
    const active = el(world+'[data-joystick="active"]');
    assert.equal(await el('#eco-joystick:visible').count(),0,'Fixed corner joystick');
    assert.equal(await active.count(),0,'Stick visible before touching world');
    const saved = await read();
    if (mobile) {
      const cdp = await context.newCDPSession(page);
      const x = box.x+box.width*(width===360 ? .29 : .61), y = box.y+box.height*.52;
      const touch = (type,d=0) => cdp.send('Input.dispatchTouchEvent',{type,touchPoints:/End|Cancel/.test(type)?[]:
        [{x:x+d,y,id:1}]});
      await touch('touchStart');
      await touch('touchMove',box.width*.12);
      await active.waitFor();
      await shot('02-floating-stick');
      await touch('touchEnd');
      await active.waitFor({state:'detached'});
      await touch('touchStart'); await touch('touchMove',-box.width*.1);
      await active.waitFor();
      await touch('touchCancel');
      await active.waitFor({state:'detached'});
      await cdp.detach();
    } else {
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(260);
      await page.keyboard.up('ArrowRight');
    }
    await page.waitForTimeout(180);
    const after = await sprite(heroFile);
    assert.ok(after && after.x > before.x+3, 'Movement control did not move the hero');
    assert.deepEqual((await read()).history,saved.history,'Drag triggered interaction');
    assert.ok(await el('#eco-modal').isHidden(),'Drag opened an interaction');
    assert.equal(await active.count(),0,'Stick still visible after release');
  };
  const checkpoint = async (stage, coins) => {
    const s = await read();
    assert.equal(s.stage,stage,at);
    assert.equal(s.hero,hero,at);
    // Crafting, walking, extra gathering, the garden and the cat never grant XP.
    const expectedXP = 10*(Number(s.hearthLit)+Number(s.logMoved)+Number(s.bird!=='injured'))+
      [10,5,5,5,8,8,5,8,8,8,12].slice(0,s.orders).reduce((a,b)=>a+b,0)+5*Number(!!s.settlement)+2*s.extraSold;
    assert.equal(s.xp,expectedXP,'Unexpected XP at '+stage);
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
  let travel = 0, jump = 0;
  const checkCamera = async () => {
    const cam = await page.evaluate(()=>window.__qaCamera);
    if (!cam.frames) return;
    travel=Math.max(travel,cam.maxY-cam.minY);
    jump=Math.max(jump,cam.step);
    assert.ok(cam.step<75,'Camera jumped: '+JSON.stringify(cam));
  };
  const reload = async () => {
    await checkCamera();
    const was = await read();
    await page.reload();
    await el(world).waitFor();
    const now = await read();
    for (const prop of ['stage','hero','coins','sapphires','xp','inventory','cleaned','bed','crop','magic',
      'potLevel','orders','extra','extraSold','settlement','history','cat','bellows','brewing','gardenLevel','village'])
      assert.deepEqual(now[prop],was[prop],'Reload changed '+prop);
    await checkOtherSaves();
  };
  // Only game actions append to the ledger. Waiting for it to change avoids
  // treating a passive timer tick (or a label animation) as an interaction.
  const progress = s => page.waitForFunction(([k,n]) =>
    JSON.parse(localStorage.getItem(k)).history.length > n,[key,s.history.length]);
  const close = async () => {
    if (await control('close').isVisible()) await action('close');
    await el('#eco-modal').waitFor({state:'hidden'});
  };
  // There is a long walk to Goran from home. Observe the actual path, not just
  // storage or switch labels, and make sure hiding it never cancels the quest.
  const checkJournal = async () => {
    const before = await read();
    const banner = el('#eco-quest-banner');
    const boxes = () => page.evaluate(()=>['#eco-world canvas','.topbar','.controls','.menu-button'].map(id=>{
      const r=document.querySelector(id).getBoundingClientRect();
      return [r.x,r.y,r.width,r.height];
    }));
    const fixed = await boxes();
    const switches = async (tracked,route) => {
      for (const [name,val] of [['toggle-quest',tracked],['toggle-route',route]]) {
        assert.equal(await control(name).getAttribute('role'),'switch');
        assert.equal(await control(name).getAttribute('aria-checked'),String(val));
      }
      assert.equal(await el('#eco-journal-detail').innerText(),await el('#eco-goal-detail').textContent());
    };
    assert.ok(await banner.isVisible());
    assert.equal(await page.evaluate(()=>window.__qaCamera.route),false,'Path not opt-in');
    await action('book'); await switches(true,false);
    await action('toggle-route'); await switches(true,true); await close();
    await page.waitForFunction(()=>window.__qaCamera.route);
    await shot('08-route-on');
    await action('hide-quest'); await banner.waitFor({state:'hidden'});
    await reload();
    assert.ok(await banner.isHidden(),'Hidden quest reappeared after reload');
    await page.waitForFunction(()=>window.__qaCamera.route);
    await shot('08-quest-hidden');
    await action('book'); await switches(false,true);
    await action('toggle-quest'); await action('toggle-route'); await switches(true,false);
    await shot('08-journal'); await close(); await reload();
    await banner.waitFor();
    assert.equal(await page.evaluate(()=>window.__qaCamera.route),false);
    assert.deepEqual(await boxes(),fixed,'HUD or world moved after closing the journal');
    assert.deepEqual((await read()).history,before.history,'Quest tracking changed progress');
    console.log(width,'journal: opt-in path and dismissed quest persist independently');
  };
  const checkGarden = async () => {
    const before = await read(), old = before.crop;
    assert.equal(old.readyAt-old.plantedAt,90000);
    assert.equal(before.gardenLevel,0);
    await shot('15-garden-before');
    await action('garden-upgrade-1'); await progress(before);
    const s = await read(), event = s.history.at(-1);
    assert.equal(event.type,'GARDEN_UPGRADE');
    assert.equal(s.gardenLevel,1);
    assert.deepEqual([s.coins,s.sapphires,s.xp,s.inventory,s.crop.plantedAt],
      [before.coins,before.sapphires,before.xp,before.inventory,old.plantedAt]);
    assert.ok(event.now<old.readyAt);
    assert.equal(s.crop.readyAt,event.now+Math.ceil((old.readyAt-event.now)*60000/90000));
    assert.ok(await control('harvest').isDisabled());
    await shot('15-garden-after');
    console.log(width,'garden: first lesson saved',old.readyAt-s.crop.readyAt,'ms; manual harvest still required');
  };
  const meetCat = async (lesson=false) => {
    const before = await read();
    const cat = await sprite(/^cat(?:-play)?\./);
    assert.ok(cat && cat.logical>53,'Cat not enlarged or missing: '+JSON.stringify(cat));
    await tap(cat);
    await control(lesson?'cat-teach':'cat-talk').waitFor();
    await shot(lesson?'cat-lesson':'cat-talk');
    assert.match(await el('#eco-modal').innerText(),/Угол[её]к/);
    if (lesson) {
      await action('cat-teach');
      await shot('cat-learn');
      assert.match(await el('#eco-modal').innerText(),/51\s*с/);
      await action('teach-confirm');
      await progress(before);
      assert.equal((await read()).cat.heat,true);
      assert.match(await el('[data-speed-percent="15"]').innerText(),/15%/);
    } else {
      const line = el('.cat-dialogue p');
      const old = await line.innerText();
      await action('cat-talk');
      await progress(before);
      const reply = await line.innerText();
      assert.notEqual(reply,old,'Cat did not reply');
      await shot('cat-reply');
      await action('cat-talk');
      assert.notEqual(await line.innerText(),reply,'Repeated same dialogue');
      await action('cat-pet');
      await shot('cat-pet');
      assert.deepEqual((await read()).cat,{talked:true,petted:true,heat:false});
      assert.equal((await read()).history.length,before.history.length+2,'Repeated talk added an event');
    }
    await close();
    const s = await read();
    assert.deepEqual([s.coins,s.sapphires,s.stage,s.orders],[before.coins,before.sapphires,before.stage,before.orders]);
    await reload();
    console.log(width,'cat:',JSON.stringify(s.cat),cat.logical.toFixed(1)+' logical px');
  };
  const buyBellows = async () => {
    const before = await read();
    assert.ok(before.sapphires>=3);
    await action('menu'); await action('homestead'); await action('open-workshop');
    await shot('13-workshop'); await action('open-bellows');
    await shot('13-bellows-price');
    assert.match(await el('#eco-modal').innerText(),/3\s*сапфир/);
    assert.match(await el('#eco-modal').innerText(),/51\s*с\s*→\s*42\s*с/);
    assert.equal((await read()).sapphires,before.sapphires,'Preview charged player');
    await action('buy-bellows'); await progress(before); await close();
    await reload(); await shot('13-bellows-built');
    const after = await read();
    assert.deepEqual([after.bellows,after.sapphires,after.coins,after.history.length],
      [true,before.sapphires-3,before.coins,before.history.length+1]);
    assert.ok(await sprite(/^bellows\./),'Bellows not drawn at hearth');
    console.log(width,'bellows:',before.sapphires,'→',after.sapphires);
  };
  const tend = async (s,recipeMs) => {
    await control('brew-tend').scrollIntoViewIfNeeded();
    await shot('11-heat-meter');
    // Use real time and the visible indicator. Start the tap early in green
    // to leave room for the browser to dispatch it before the band ends.
    await page.waitForFunction(started=>{
      const phase=(Date.now()-started)%4000;
      return phase>=1450 && phase<=2070 && document.querySelector('[data-heat-meter]')?.dataset.inZone==='true';
    },s.brewing.startedAt);
    await action('brew-tend'); await progress(s);
    const hit = await read();
    const ms = Math.round(recipeMs*.4);
    assert.deepEqual([hit.brewing.tendHit,hit.brewing.savedMs,hit.brewing.readyAt,hit.sapphires,hit.history.length],
      [true,ms,s.brewing.readyAt-ms,s.sapphires,s.history.length+1]);
    assert.equal(await el('[data-action="brew-tend"]:enabled:visible').count(),0,'Second heat attempt available');
    await shot('11-heat-caught');
    console.log(width,'caught heat: saved',ms+'ms, no charge');
    return hit;
  };
  const accelerate = async s => {
    const show = async () => {
      await action('brew-accelerate');
      await control('brew-accelerate-confirm').waitFor();
      assert.equal((await read()).sapphires,s.sapphires,'Preview charged player');
    };
    await show();
    await shot('11-accelerate-price');
    await action('open-recipe');
    assert.deepEqual((await read()).history,s.history,'Cancel charged player');
    await show();
    const quote = Number(await el('[data-brew-price]').innerText());
    assert.match(await control('brew-accelerate-confirm').innerText(),new RegExp(quote+'\\s*сапф'));
    await action('brew-accelerate-confirm'); await progress(s);
    const done = await read(), event = done.history.at(-1);
    const price = Math.ceil((s.brewing.readyAt-event.now)/25000);
    assert.equal(event.type,'BREW_ACCELERATE');
    assert.ok(price>0 && price<=event.price && event.price<=quote);
    assert.deepEqual([done.stage,done.sapphires,done.coins,done.brewing.readyAt,done.inventory,done.history.length],
      [s.stage,s.sapphires-price,s.coins,event.now,s.inventory,s.history.length+1]);
    assert.equal(await el('[data-action^="brew-accelerate"]:enabled:visible').count(),0,'Double charge possible');
    await shot('11-accelerated');
    await close(); await reload();
    assert.equal((await read()).history.filter(a=>a.type==='BREW_ACCELERATE').length,1);
    console.log(width,'accelerated:',s.sapphires,'→',done.sapphires,'manual collection still required');
    return done;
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
    const art = {goran:['portrait-goran','robin-hurt'],veda:['portrait-veda'],bird:['robin']}[button];
    if (art) for (const asset of art) {
      const image = el('#eco-modal img[src$="/'+asset+'.webp"]').first();
      await image.waitFor();
      await image.evaluate(img=>img.decode());
    }
    if (shots && button && ['cobweb','hearth','cauldron','Goran','Veda','robin','first payment','Telekinesis II','glare complaint'].includes(name)) {
      await control(button).waitFor();
      await shot('panel-'+name.replaceAll(' ','-'));
    }
    if (button) await action(button);
    await progress(before);
    if (button==='settle-repair') await shot('18-finish');
    // Keep the live timer visible for manual brewing and the first crop lesson.
    if (button!=='batch' && !(name==='plant' && width===360)) await close();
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
    let s = await read();
    assert.ok(s.brewing?.readyAt, 'Expected a timed brew');
    const base = first ? 18000 : s.potLevel===2 ? {coating:52000,potion:45000,lantern:70000}[s.brewing.product] :
      s.brewing.product==='potion' ? 60000 :
      s.brewing.product==='coating' && s.dryer ? 65000 : 90000;
    const percent = 15*Number(s.cat.heat)+15*Number(s.bellows);
    const duration = base*(100-percent)/100;
    assert.equal(s.brewing.readyAt-s.brewing.startedAt,duration);
    if (percent) {
      assert.match(await el('[data-speed-percent="'+percent+'"]').innerText(),new RegExp(percent+'%'));
      console.log(width,'brew reduction:',base,'→',duration+'ms');
    }
    if (first && !mobile) s = await tend(s,duration);
    if (!first && s.orders===0 && width===360) {
      // Take the lesson with a running batch. It should reduce only what is
      // left, not reset the recipe, charge the player or consume materials.
      const old = s.brewing;
      await close(); await meetCat(true);
      s = await read();
      const lesson = s.history.at(-1);
      assert.equal(lesson.type,'CAT_TEACH');
      assert.equal(s.brewing.startedAt,old.startedAt);
      assert.equal(s.brewing.readyAt,lesson.now+Math.ceil((old.readyAt-lesson.now)*85/100));
      console.log(width,'cat reduced active batch by',old.readyAt-s.brewing.readyAt,'ms');
      await click('#eco-guide');
      s = await tend(s,51000);
      s = await accelerate(s);
    }
    await close();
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
  const checkDock = async (lit,label) => {
    const people = [await sprite(/^ilaria\./),await sprite(/^npc_savva\./)];
    const lamp = await sprite(lit ? /^world_lantern_lit\./ : /^world_lantern_dark\./);
    assert.ok(lamp && people.every(Boolean),'Lamp, daughter and ferryman must be present together at '+label);
    for (const p of people) assert.ok(Math.hypot(p.x-lamp.x,p.y-lamp.y)>25,'Resident drawn over lamp');
    await shot('18-dock-'+label);
  };
  const restOfChapter = async (balanceAtBird) => {
    await goal('robin','bird');
    assert.ok(await sprite(/^robin\./),'Returned bird missing');
    await contract('p3','upgrade',100);
    const upgrade = await goal('Telekinesis II','upgrade');
    assert.deepEqual([upgrade.xp,upgrade.inventory.dust,upgrade.magic.telekinesis],[50,0,2]);
    await checkpoint('trail',40);
    await reload();
    await goal('boulder',null,{spell:'telekinesis'});
    assert.equal((await checkpoint('lantern',40)).sapphires,balanceAtBird+2);
    assert.equal((await goal('rare mushroom')).inventory.rare,1);
    await goal('girl at the river','lantern');
    await checkDock(false,'meeting');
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
    await checkDock(true,'lit');
    await goal('glare complaint','settle-repair');
    const done = await checkpoint('done',480);
    assert.deepEqual([done.orders,done.sapphires,done.settlement,done.lanternLit,done.xp],
      [11,balanceAtBird+7,'repair',true,117]);
    assert.equal(done.history.filter(a=>a.type==='CONTRACT').length,11);
    assert.equal(done.history.filter(a=>a.type==='COLLECT').length,12);
    assert.equal(done.history.filter(a=>a.type==='SELL').length,10);
    assert.deepEqual(done.village,{},'Story required a side job');
    await checkCamera();
    assert.ok(travel>850,'Did not travel to distant ingredients');
    console.log(width,'camera:',Math.round(travel),'px north-south, largest frame step',jump.toFixed(1));
    console.log(width,'story:',done.history.length,'recorded actions,',
      Math.round((Date.now()-began)/1000)+'s scripted play,',Math.round(skipped/1000)+'s timers skipped');
    await reload();
    await shot('18-done');
    await click('#eco-guide');
    await el('#eco-modal .sheet').waitFor();
    await close();
    await checkDock(true,'reloaded');
    // A mobile tap used to open Lada on pointerup and immediately click the
    // newly appeared "visit ferryman" button under the same finger.
    for (const [asset,title] of [[/^ilaria\./,'Лада'],[/^npc_savva\./,'Савва']]) {
      await tap(await sprite(asset));
      await el('#eco-modal .sheet[data-kind="river"]').waitFor();
      await shot('18-talk-'+title);
      assert.equal(await el('#eco-modal h2').innerText(),title,'Touch activated two targets');
      await close();
    }
    assert.deepEqual((await read()).history,done.history,'Revisiting the lamp paid again');
    if (width!==390) return;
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
    if (width===360) await page.emulateMedia({reducedMotion:'reduce'});
    await action('menu'); await action('replay-intro');
    await exile('19-replay',width===360);
    if (width===360) {
      for (let step=0;step<4;step++) {
        assert.equal(await el('#eco-cutscene-card').getAttribute('data-step'),String(step));
        await action('cutscene-next');
      }
      await page.emulateMedia({reducedMotion:'no-preference'});
    } else await action('skip-cutscene');
    await el('#eco-intro').waitFor({state:'hidden'});
    const resumed = await read();
    for (const prop of ['stage','hero','inventory','history','sapphires','xp','coins','cat','bellows','orders'])
      assert.deepEqual(resumed[prop],before[prop],'Replay changed '+prop);
    console.log(width,'replay returned to',resumed.stage,'without modifying progress');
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
    await el('#eco-exile-animation').waitFor();
    if (width===360) {
      await reload();
      assert.equal((await read()).stage,'expulsion');
      await el('#eco-exile-animation').waitFor();
    }
    const movie = await el('#eco-exile-animation').elementHandle();
    await exile();
    if (!mobile) await action('skip-cutscene');
    else {
      for (const step of [1,2,3]) {
        await el('#eco-cutscene-card[data-step="'+step+'"]').waitFor({timeout:10000});
        assert.ok(await movie.evaluate(f=>f.isConnected),'Advancing dialogue restarted the scene');
        assert.equal(await el('.eco-dream.is-current').getAttribute('data-art'),exilePictures(hero)[step]);
        await page.waitForTimeout(1100);
        await shot('01-exile-panel-'+step);
      }
      await action('cutscene-next');
    }
    await el(world).waitFor();
    await close();
    await checkpoint('cleanup',0);
    await shot('02-abandoned');
    assert.ok(await sprite(/^hearth-broken\./),'Missing damaged hearth');
    assert.ok(await sprite(/^pot-old\./),'Missing damaged cauldron');
    await motion();
    if (width!==390) await meetCat();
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
      if (i===0 && width===390) {
        // The replay must restart on the tribunal without reloading the document.
        await action('menu'); await action('replay-intro'); await exile('03-cached-replay');
        await action('skip-cutscene');
        assert.deepEqual((await read()).history,s.history,'Cached replay changed cleanup');
      }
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
    await checkJournal();
    assert.ok(await sprite(/^pot-good\./),'Repaired cauldron did not persist');
    assert.equal(await sprite(/^pot-old\./),null);
    if (!mobile) await meetCat(true);
    await goal('Goran','goran');
    assert.ok(await sprite(/^npc-goran\./),'New Goran missing');
    assert.ok(await sprite(/^robin-hurt\./),'Injured bird missing');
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
    const beforeBoard = await read();
    const board = await sprite(/^prop_notice_board\./);
    assert.ok(board,'Noticeboard missing next to the cart');
    await tap(board);
    await control('visit-gardener').waitFor();
    await shot('13-noticeboard');
    for (const id of ['gardener','baker','miller','scribe','well','daughter'])
      assert.ok(await control('visit-'+id).isVisible(),'Missing village destination: '+id);
    await close();
    assert.deepEqual((await read()).history,beforeBoard.history,'Noticeboard changed the story');
    await reload();
    await shot('13-sale');
    if (width===360) await buyBellows();
    await goal('Veda','veda');
    assert.ok(await sprite(/^npc-veda\./),'New Veda missing');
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
    if (width===360) { await checkGarden(); await close(); }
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
    const bird = await checkpoint('bird',60);
    await shot('17-second-order');
    await restOfChapter(bird.sapphires);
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
  const checks = runs.map(args=>play(...args));
  if (runs.some(([width])=>width===360)) checks.push(checkLegacy());
  const results = await Promise.allSettled(checks);
  for (const test of results) if (test.status==='rejected') { console.error(test.reason); process.exitCode = 1; }
} finally {
  await browser?.close();
  server.close();
}
