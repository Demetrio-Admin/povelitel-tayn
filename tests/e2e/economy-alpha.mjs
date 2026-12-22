/**
 * Isolated economic alpha. From repository root:
 *   node node_modules/vite/bin/vite.js build --config vite.economy.config.js
 *   node tests/e2e/economy-alpha.mjs
 *
 * Optional: CHROMIUM_EXECUTABLE_PATH, ECONOMY_DIST, ECONOMY_ENTRY, ECONOMY_SCREENSHOTS,
 * ECONOMY_VIEWPORTS=360,390,1280. All runs start in a clean browser context.
 * 360 and 390 check the two alternate schools, desktop the production route.
 * Set ECONOMY_REAL_TIME=1 ECONOMY_VIEWPORTS=390 for the separate unaccelerated
 * ?journey=trial5 route, including natural resource regrowth and no quest trail.
 * ECONOMY_CLASSIC=1 targets pre-free-mode builds (e.g. ca086625) and runs
 * the historical 11-order story regression instead of the new routes.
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
const classic = process.env.ECONOMY_CLASSIC === '1';
const realTime = process.env.ECONOMY_REAL_TIME === '1';
const trial = realTime && !classic;
const key = 'koldovstvo.economy.alpha.v1'+(trial?'.trial5':'');
const settings = 'koldovstvo.economy.alpha.settings'+(trial?'.trial5':'');
const backup = 'koldovstvo.economy.alpha.v1.pre-free-v1'+(trial?'.trial5':'');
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
const url = origin+'/'+entry+(trial?'?journey=trial5':'');

// The second journal is an exact ca086625 save: an upgraded batch and a crop
// both running, one paid bellows, a lesson, a daily and an accepted side job.
// Migration must not implicitly cash, refund, reset or duplicate any of them.
async function checkUpgradedLegacy(original, instant, both) {
  const history = [...original];
  let now = instant;
  if (both) {
    const append = (action, delay=1000) => {
      now += delay;
      history.push({...(typeof action==='string'?{type:action}:action),now});
    };
    append('COLLECT',61000);
    for (const action of ['SELL','DAILY','BUY_BELLOWS','CAT_TEACH','VEDA',
      {type:'PLACE',valid:true,position:{x:1185,y:4714}},'PLANT',{type:'GARDEN_UPGRADE',step:'1'},'CONTRACT',
      {type:'VILLAGE',step:'accept',id:'gardener',orderId:'v-gardener-1'}]) append(action);
    append('HARVEST',63000);
    for (const action of [{type:'GATHER',id:'mushroom4'},{type:'GATHER',id:'mushroom5'},'BATCH','PLANT']) append(action);
  }
  const legacy = {version:1,now,history};
  const priorTrial = JSON.stringify({...legacy,history:[{...history[0],hero:'warlock'},...history.slice(1)]});
  const priorSettings = JSON.stringify({music:false,questVisible:true,guideVisible:false});
  const saved = [{name:key,value:JSON.stringify(legacy)}];
  if (both) saved.push({name:key+'.trial',value:priorTrial},{name:settings+'.trial',value:priorSettings});
  const context = await browser.newContext({viewport:{width:360,height:640},hasTouch:true,isMobile:true,
    storageState:{cookies:[],origins:[{origin,localStorage:saved}]}});
  const page = await context.newPage(), errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  page.on('response', r=>{if(r.status()>=400) errors.push(r.url());});
  await page.route('**/*',route=>new URL(route.request().url()).origin===origin ? route.continue() : route.abort());
  const read = suffix=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key+(suffix||''));
  const button = name=>page.locator('[data-action="'+name+'"]:visible').last();
  const oldBatch = both ? [now-1000,now+41000] : [now,now+60000];
  const raw = name => page.evaluate(k=>localStorage.getItem(k),name);
  const verify = async (visitedTrial=false) => {
    await page.locator('#eco-guide').waitFor();
    const s = await read();
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),backup),JSON.stringify(legacy),'Migration did not preserve the original save');
    assert.equal(await raw(backup+'.trial5'),null,'New trial touched the wrong backup');
    assert.equal(await raw(backup+'.trial'),visitedTrial?priorTrial:null,'Lost the previous trial backup');
    assert.deepEqual(s.history.slice(0,history.length),history,'Original event records changed');
    assert.deepEqual(s.history.slice(history.length).map(e=>e.type),['FREE_START'],'Migration must run exactly once');
    assert.deepEqual([s.hero,s.stage,s.orders,s.coins,s.sapphires,s.xp,s.inventory.dust],
      ['witch','free',Number(both),20,5,both?40:30,1]);
    assert.deepEqual([s.brewing.startedAt,s.brewing.readyAt,s.brewing.count,s.brewing.product],[...oldBatch,2,'potion']);
    assert.equal(s.bellows,both);
    assert.deepEqual(s.cat,{talked:false,petted:false,heat:both});
    assert.equal(s.gardenLevel,Number(both));
    assert.deepEqual(s.bed,both?{x:1185,y:4714}:null);
    assert.deepEqual(s.crop,both?{plantedAt:now,readyAt:now+60000}:null);
    assert.deepEqual(s.village,both?{gardener:{count:0,accepted:true}}:{});
    assert.equal(s.daily.streak,Number(both));
  };
  try {
    await page.clock.install({time:new Date(now+1000)});
    await page.goto(url);
    await verify();
    if (both) {
      await button('menu').tap();
      await button('trial-profile').tap();
      await button('trial-profile').tap();
      await button('choose-warlock').waitFor();
      assert.equal(new URL(page.url()).searchParams.get('journey'),'trial5');
      await button('choose-warlock').tap(); await button('start-story').tap(); await button('skip-cutscene').tap();
      await page.locator('.sheet[data-kind="knock"]').waitFor(); // Goran knocks with the robin
      await button('close').tap();
      await page.locator('#eco-guide').waitFor();
      await button('hide-quest').tap();
      const trial = await read('.trial5');
      assert.deepEqual([trial.stage,trial.hero,trial.coins,trial.sapphires],['cleanup','warlock',0,0]);
      await button('menu').tap(); await button('trial-profile').tap();
      await page.waitForURL(u=>!u.searchParams.has('journey'));
      await verify();
      assert.equal(await raw(key+'.trial'),priorTrial);
      assert.equal(await raw(settings+'.trial'),priorSettings);
      assert.ok(await page.locator('#eco-quest-banner').isVisible(),'Trial hid the regular profile goal');
      await page.goto(url+'?journey=trial');
      await page.locator('#eco-guide').waitFor();
      const previous = await read('.trial');
      assert.deepEqual([previous.stage,previous.hero,previous.orders,previous.coins],['free','warlock',1,20]);
      assert.deepEqual(previous.history.slice(0,-1),JSON.parse(priorTrial).history);
      assert.equal(previous.history.at(-1).type,'FREE_START');
      assert.ok(await page.locator('#eco-quest-banner').isVisible(),'New trial hid the old trial goal');
      await button('menu').tap(); await button('trial-profile').tap();
      await page.waitForURL(u=>!u.searchParams.has('journey'));
      await verify(true);
      assert.deepEqual((await read('.trial5')).history,trial.history);
      assert.equal(JSON.parse(await raw(settings+'.trial5')).questVisible,false);
      console.log('PASS isolated profiles: regular → trial5 → regular; old trial → regular');
    }
    await page.reload(); await verify(both);
    await button('walk-cauldron').tap();
    const collect = button('collect');
    await collect.waitFor();
    assert.ok(await collect.isDisabled(),'Old batch collected too early');
    await page.clock.setSystemTime(oldBatch[1]+1000);
    await collect.tap();
    let s = await read();
    assert.deepEqual([s.stage,s.inventory.potion,s.coins,s.sapphires,s.history.length,s.brewing],
      ['free',2,20,5,history.length+2,null]);
    await page.reload();
    await page.locator('#eco-guide').waitFor();
    s = await read();
    assert.deepEqual([s.inventory.potion,s.coins,s.sapphires,s.history.length,s.brewing],
      [2,20,5,history.length+2,null]);
    if (both) {
      await page.clock.setSystemTime(now+65000);
      await button('walk-bed').tap(); await button('harvest').tap();
      const harvested = await read();
      assert.deepEqual([harvested.crop,harvested.inventory.herb,harvested.inventory.potion],[null,2,2]);
    }
    assert.deepEqual(errors,[]);
    console.log('PASS v1 migration:',history.length,'events;',both?'two live timers, upgrades, isolated trial and return':'unupgraded old batch');
  } catch (e) {
    console.error('Migration failed',history.length,errors,await page.locator('body').innerText().catch(()=>''),e);
    if (shots) await page.screenshot({path:path.join(shots,'legacy-'+history.length+'-failure.png')}).catch(()=>{});
    throw e;
  } finally { await context.close(); }
}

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
  if (!classic) {
    await checkUpgradedLegacy(history,now,false);
    await checkUpgradedLegacy(history,now,true);
    return;
  }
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
  const camera = window.__qaCamera = {everRouted:false,frames:0, minY:Infinity, maxY:-Infinity, step:0, route:false};
  const timer = window.__qaVisibleTimers = {};
  // Observe actual tutorial drawing separately from the optional dotted trail.
  // Keep the measurements in canvas pixels, then use the real camera for taps.
  const ellipse = CanvasRenderingContext2D.prototype.ellipse;
  const stroke = CanvasRenderingContext2D.prototype.stroke;
  const point = (ctx,x=0,y=0) => {
    const m=ctx.getTransform();
    return {x:m.a*x+m.c*y+m.e,y:m.b*x+m.d*y+m.f};
  };
  let center;
  CanvasRenderingContext2D.prototype.ellipse = function(x,y,...rest) {
    if (this.canvas.parentElement?.id==='eco-world') center=point(this,x,y);
    return ellipse.call(this,x,y,...rest);
  };
  CanvasRenderingContext2D.prototype.stroke = function(...args) {
    if (this.canvas.parentElement?.id==='eco-world') {
      if (this.strokeStyle==='#ffe795') camera.halo=center;
      if (this.strokeStyle==='#fff2ae') camera.arrows.push(point(this));
    }
    return stroke.apply(this,args);
  };
  const fill = CanvasRenderingContext2D.prototype.fillText;
  CanvasRenderingContext2D.prototype.fillText = function(label,x,y,...rest) {
    if (this.canvas.parentElement?.id==='eco-world' && x===14 && y===1)
      camera.edge={...point(this),label};
    if (this.canvas.parentElement?.id==='eco-world' && /^\d+:\d\d$/.test(label)) {
      const m = this.getTransform(), px = m.a*x+m.e, py = m.d*y+m.f;
      if (px>=0 && px<this.canvas.width && py>=0 && py<this.canvas.height)
        timer[x] = {label,time:Date.now()};
    }
    return fill.call(this,label,x,y,...rest);
  };
  const dash = CanvasRenderingContext2D.prototype.setLineDash;
  CanvasRenderingContext2D.prototype.setLineDash = function(segments) {
    if (this.canvas.parentElement?.id==='eco-world' && segments.join(',')==='1,22') camera.everRouted=camera.route=true;
    return dash.call(this,segments);
  };
  CanvasRenderingContext2D.prototype.drawImage = function(image,...args) {
    draw.call(this,image,...args);
    if (this.canvas.parentElement?.id!=='eco-world') return;
    if (image instanceof HTMLCanvasElement && image.width >= 720 && args.length === 2) {
      for (const k in frame) delete frame[k];
      for (const k in timer) delete timer[k];
      const m = this.getTransform(), x = -m.e/m.a, y = -m.f/m.d;
      // The terrain's translation gives the actual camera, independent of DPR.
      // A viewport change intentionally reframes the visible play area.
      if (camera.width===this.canvas.width && camera.height===this.canvas.height)
        camera.step=Math.max(camera.step, Math.hypot(x-camera.x,y-camera.y));
      Object.assign(camera,{x,y,width:this.canvas.width,height:this.canvas.height,route:false,halo:null,arrows:[],edge:null});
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
  // The player's default ignores the system; «Как на устройстве» follows reducedMotion.
  old['koldovstvo.economy.motion'] = 'auto';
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
  page.on('console', e => {
    if (e.type()==='error') errors.push(e.text());
    if (e.type()==='warning') console.warn('Browser warning',width,e.text());
  });
  page.on('response', r => { if (r.status()>=400) errors.push(r.status()+' '+r.url()); });
  const el = selector => page.locator(selector);
  const control = a => el('[data-action="'+a+'"]:visible').last();
  const click = async target => {
    const node = typeof target === 'string' ? el(target) : target;
    if (mobile) await node.tap(); else await node.click();
  };
  const action = async a => {
    if (process.env.ECONOMY_TRACE) console.log(width, at, a);
    await click(control(a));
  };
  const read = () => page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const checkOtherSaves = async () => assert.deepEqual(await page.evaluate(own => Object.fromEntries(
    Object.keys(localStorage).filter(name=>!own.includes(name)).map(name=>[name,localStorage.getItem(name)])),[key,settings]),old);
  const shot = async name => {
    at = name;
    await page.waitForTimeout(160);
    if (shots) await page.screenshot({path:path.join(shots,width+'-'+name+'.png')});
    const issues = await page.evaluate(classic => {
      const bad = [];
      if (document.querySelector('vite-error-overlay, nextjs-portal')) bad.push('framework error overlay');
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
      if (!classic && document.querySelector('#eco-modal').hidden && !document.querySelector('#eco-hud').hidden) {
        const dock = [...document.querySelectorAll('.controls [data-action]')];
        if (dock.map(b=>b.dataset.action).join(',')!=='palette,bag,village,homestead,menu')
          bad.push('Bottom controls missing, duplicated or out of order');
        for (const b of dock) {
          const r = b.getBoundingClientRect();
          if (r.width < 40 || r.height < 40 || r.top < bounds.height*.78 ||
              r.bottom > bounds.bottom + 1 || r.right > bounds.right + 1 || r.left < bounds.left - 1 ||
              b.scrollWidth>b.clientWidth+2 ||
              document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('button')!==b)
            bad.push('Bottom control obstructed: '+b.innerText);
        }
        if (dock[3].innerText.trim()!=='Улучшения') bad.push('Hidden upgrade menu');
        if (!document.querySelector('#eco-gems').disabled) {
          const cam=window.__qaCamera;
          if (cam.route||cam.arrows.length||cam.halo||cam.edge) bad.push('Unexpected route after rescue');
          const banner=document.querySelector('#eco-investment');
          if (!banner.hidden) {
            const r=banner.getBoundingClientRect();
            if (r.top<document.querySelector('#eco-quest-banner').getBoundingClientRect().bottom-1 ||
                r.bottom>bounds.height*.36) bad.push('Investment panel overlaps map or quest');
            for (const b of banner.querySelectorAll('button')) {
              const p=b.getBoundingClientRect();
              if (p.width<30||p.height<30||b.scrollWidth>b.clientWidth+2||
                  document.elementFromPoint(p.x+p.width/2,p.y+p.height/2)?.closest('button')!==b)
                bad.push('Investment control obstructed: '+b.innerText);
            }
          }
        }
      }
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
    },classic);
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
      worldX:window.__qaCamera.x+d.x*720/canvas.width,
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
    // At home the hero now stays at the same screen position while the
    // terrain scrolls. Validate real movement against that terrain instead.
    assert.ok(after && after.worldX > before.worldX+3*720/box.width, 'Movement control did not move the hero');
    if (!classic) assert.ok(Math.abs(after.x-before.x)<1, 'Camera pulled away from the hero indoors');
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
    assert.equal(Number((await el('#eco-xp').innerText()).split('/')[0]),s.xp,at);
    assert.equal((await el('#eco-level').innerText()).trim(),'Ур. '+(classic?1+Math.floor(s.xp/60):s.xp>=40?2:1),at);
    assert.ok((await el('#eco-goal-title').innerText()).trim(),at);
    assert.equal(await el('[data-action^="start-line-"], [data-action="stop-line"]').count(),0);
    console.log(width,stage,coins,'coins',s.sapphires,'sapphires',s.xp,'XP');
    return s;
  };
  let travel = 0, jump = 0;
  const checkCamera = async () => {
    const cam = await page.evaluate(()=>window.__qaCamera);
    if (!cam.frames) return;
    if (realTime && !classic) assert.equal(cam.everRouted,false,'Guide enabled by default');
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
      'potLevel','orders','extra','extraSold','settlement','history','cat','bellows','brewing','gardenLevel','village','free','daily','nodes','trailOpen'])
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
    if (realTime && !classic) {
      await shot('08-journal'); await close();
      assert.equal(await page.evaluate(()=>window.__qaCamera.route),false);
      return;
    }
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
    if (!realTime) await reload();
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
  const chooseSpell = async spell => {
    if (!classic) await action('palette');
    await action('spell-'+spell);
    if (classic) assert.equal(await control('spell-'+spell).getAttribute('aria-pressed'),'true');
    else await page.locator('#eco-spells').waitFor({state:'hidden'});
  };
  // Actual input, projected from the terrain transform recorded above. A tap
  // is never dispatched through another control or to an offscreen point.
  const places = {
    cobweb:[1025,4897],rubbish:[1063,5201.5],broom:[820,5210],
    wood1:[1040,4728],stone1:[1027,4615],stone2:[677,4449],wood2:[588,4778],
    hearth:[765,4906],'light-hearth':[765,4906],cauldron:[1075,5079],collect:[1075,5079],
    Goran:[997,4759],'first payment':[1062,4792.5],log:[746,4730],
    herb1:[580,4656],herb2:[504,4422],herb3:[720,4338],herb4:[1579,4431],herb5:[2488,3955],
    mushroom1:[746,4754],mushroom2:[400,4656],mushroom3:[800,4272],
    // The old (1008, 4402) tap is the healer's wagon. Aim at the actual
    // sprite centre: feet at (1052, 4681), height 65.
    mushroom4:[1052,4648.5],mushroom5:[616,4153],mushroom6:[2329,4570],board:[1397,4409],
    resin1:[238,4661],resin2:[1956,4635],dust1:[242,4347],dust2:[1566,4681],
    frost:[1472,3931],rare:[327,3731],plot2:[1185,4675],bed:[1185,4659],
  };
  const tapWorld = async id => {
    if (!places[id]) return false;
    await page.waitForTimeout(300);
    const [x,y] = places[id];
    const visible = await page.evaluate(({x,y,world})=>{
      const c=document.querySelector(world), box=c.getBoundingClientRect(), cam=window.__qaCamera;
      const px=box.x+(x-cam.x)*box.width/720, py=box.y+(y-cam.y)*box.width/720;
      return document.elementFromPoint(px,py)===c ? {x:px,y:py} : null;
    },{x,y,world});
    if (!visible) return false;
    console.log(width,'world tap:',id);
    await tap(visible);
    return true;
  };
  const tutorialLabels = {
    cobweb:'Паутина',rubbish:'Хлам',broom:'Метла',wood1:'Дрова',wood2:'Дрова',stone1:'Камень',stone2:'Камень',
    hearth:'Печка','light-hearth':'Печка',cauldron:'Котёл',collect:'Котёл',Goran:'Горан','first payment':'Горан',
    herb1:'Лунная трава',log:'Бревно',mushroom1:'Лесной гриб',
  };
  function tutorialMark({world,target,label,diagnostic=false}) {
    const canvas=document.querySelector(world), box=canvas.getBoundingClientRect(), cam=window.__qaCamera;
    const marker=cam.edge||cam.arrows?.[0];
    if (!marker) return null;
    const center=cam.halo&&[cam.x+cam.halo.x*720/canvas.width,cam.y+cam.halo.y*720/canvas.width];
    const matches=cam.edge ? cam.edge.label===label : center&&Math.hypot(center[0]-target[0],center[1]-target[1])<8;
    if (!diagnostic&&!matches) return null;
    const x=box.x+marker.x*box.width/canvas.width, y=box.y+marker.y*box.height/canvas.height;
    return {x,y,count:cam.arrows.length,route:cam.route,edge:cam.edge?.label,visible:document.elementFromPoint(x,y)===canvas,center};
  }
  const tutorial = async id => {
    if (classic) return;
    // The ledger updates before the next canvas paint. After a collect, the
    // old arrow may still exist, so wait for the intended object, not any arrow.
    const expected={world,target:places[id],label:tutorialLabels[id]};
    const rendered=await page.waitForFunction(tutorialMark,expected,{timeout:4000}).catch(async error=>{
      if (error.name!=='TimeoutError') throw error;
      const last=await page.evaluate(tutorialMark,{...expected,diagnostic:true});
      throw new Error('Expected tutorial marker for '+id+'; last paint: '+JSON.stringify(last),{cause:error});
    });
    const mark=await rendered.jsonValue();
    await rendered.dispose();
    const why=id+' '+JSON.stringify(mark);
    assert.equal(mark.count,1,'Expected a single tutorial arrow: '+why);
    assert.equal(mark.route,false,'Tutorial enabled full route: '+why);
    assert.ok(mark.visible,'HUD overlaps tutorial marker: '+why);
    if (mark.edge&&width===360) await shot('edge-'+id);
    return mark;
  };
  const goal = async (name, button, {spell, direct}={}) => {
    at = name;
    await close();
    const before = await read();
    if (spell) {
      await chooseSpell(spell);
    }
    const mark = await tutorial(name);
    if (direct) {
      const obj = await sprite(direct);
      assert.ok(obj,'Missing '+name+' sprite');
      await tap(obj);
    } else if (mark && width===360 && name!=='light-hearth') {
      await tap(mark);
      if (mark.edge) {
        await page.waitForFunction(()=>window.__qaCamera.halo&&!window.__qaCamera.edge &&
          Object.keys(window.__qaFrame).some(k=>/^(hero|warlock)_(side|up|down)\./.test(k)));
        assert.deepEqual((await read()).history,before.history,'Edge hint spent an action');
        await tap(await tutorial(name));
      }
    } else if (realTime && !classic && await tapWorld(name)) { /* direct tap */ }
    else if (!mobile && name==='light-hearth') await page.keyboard.press('KeyE');
    else if (width===360 && name==='light-hearth') await click('#eco-interact');
    else { if (realTime) console.log(width,'objective:',name); await click('#eco-guide'); }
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
    if (button) {
      if (!classic) await highlighted(button);
      await action(button);
    }
    await progress(before);
    if (button==='settle-repair') await shot('18-finish');
    // Keep the live timer visible for manual brewing and the first crop lesson.
    if (!classic && button==='heal') {
      await shot('12-first-payment');
      const panel = el('.sheet[data-kind="handoff"]');
      assert.ok(await panel.isVisible());
      for (const id of ['grow-hearth','grow-bed','grimoire','village'])
        assert.ok(await panel.locator('[data-action="'+id+'"]').isVisible(),'Missing post-rescue option: '+id);
      assert.match(await panel.innerText(),/20\s*монет/);
      assert.match(await panel.innerText(),/5\s*сапфир/);
    }
    if (button!=='batch' && !(name==='plant' && width===360)) await close();
    const after = await read();
    const extra = !classic && button==='heal' && after.history.at(-1)?.type==='FREE_START';
    assert.equal(after.history.length,before.history.length+1+Number(extra),'Duplicate action: '+name);
    return after;
  };
  const highlighted = async actionName => {
    if (classic) return;
    await control(actionName).waitFor();
    assert.deepEqual(await el('.tutorial-action:enabled:visible').evaluateAll(nodes=>nodes.map(b=>b.dataset.action)),
      [actionName],'Wrong next highlighted action: '+actionName);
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
    if (first && !realTime) {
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
  // v0.3. Never seed the free phase here: both gates must be affordable on
  // separate fresh accounts by playing the prologue and fulfilling real jobs.
  const playFree = async () => {
    const elapsed = () => Math.round((Date.now()-began)/1000);
    const report = (...values) => console.log(width,elapsed()+'s',...values);
    const investment = el('#eco-investment');
    const funding = async (id,coins,pinned) => {
      const price=id==='bed'?40:35;
      const actual=await investment.evaluate(b=>{
        const progress=b.querySelector('progress');
        return [!b.hidden,b.dataset.id,b.classList.contains('is-pinned'),b.classList.contains('is-ready'),
          b.querySelector('b').textContent,progress.value,progress.max];
      });
      assert.deepEqual(actual,[true,id,pinned,coins>=price,coins+'/'+price,Math.min(coins,price),price]);
      const text=await investment.innerText();
      if (coins<price) assert.ok(text.includes('Ещё '+(price-coins)),text);
      if (id==='bed') assert.match(text,/2 травы за 90 с/);
      // The first three hook1 brews last 30 s instead of 60 s.
      else if ((await read()).free.brewSeq<3) assert.match(text,mobile?/30 → 23 с/:/26 → 20 с/);
      else assert.match(text,mobile?/60 → 45 с/:/51 → 39 с/);
      assert.equal(await el('.dock.has-upgrade[data-action="homestead"]').count(),Number(coins>=35));
    };
    const inspectSavings = async () => {
      const before=await read();
      await funding('hearth',20,false);
      await action('inspect-goal');
      assert.ok(await control('buy-hearth').isDisabled());
      await shot('12-first-idea'); await close();
      if (width===390&&!realTime) {
        assert.ok(await tapWorld('bed'),'Garden sign not visible from the porch');
        await control('buy-bed').waitFor();
        assert.ok(await control('buy-bed').isDisabled());
        await shot('12-sign-offer');
        await action('save-goal-bed'); await close();
        await funding('bed',20,true);
        await action('hide-investment'); await reload();
        assert.ok(await investment.isHidden());
        assert.ok(await el('#eco-quest-banner').isVisible());
        await action('book');
        assert.ok(await control('grow-bed').isVisible(),'Hiding the goal removed it from the journal');
        assert.equal(await control('toggle-investment').getAttribute('aria-checked'),'false');
        await action('toggle-investment'); await close();
        await funding('bed',20,true);
        await action('inspect-goal'); await action('save-goal-bed'); await close();
        await funding('hearth',20,false);
        assert.ok(await tapWorld('hearth'));
        await control('buy-hearth').waitFor();
        await shot('12-hearth-offer'); await close();
      }
      assert.deepEqual((await read()).history,before.history,'Looking at an upgrade changed progress');
    };
    const improvement = async (id,before,after) => {
      const result=el('[data-improved="'+id+'"]');
      await result.waitFor();
      const text=await result.innerText();
      assert.ok(text.includes('Монеты: '+before.coins+' → '+after.coins),text);
      if (['growth','hearth'].includes(id)) {
        const timer=id==='growth'?'crop':'brewing';
        const saved=Math.ceil((before[timer].readyAt-after[timer].readyAt)/1000);
        assert.ok(saved>0&&text.includes('на '+saved+' с'),text);
      }
      assert.equal(await control('buy-'+id).count(),0,'Repurchase still available: '+id);
      await shot('16-built-'+id);
    };
    const event = async (before,type) => {
      await progress(before);
      const s = await read();
      assert.equal(s.history.length,before.history.length+1,at+': action repeated');
      assert.equal(s.history.at(-1).type,type,at);
      return s;
    };
    const transact = async (button,type) => {
      const before = await read();
      await action(button);
      return event(before,type);
    };
    const go = async id => {
      await close();
      if (!await control('walk-'+id).isVisible()) await action('homestead');
      await action('walk-'+id);
    };
    const pick = async (id,checkTimer=false) => {
      at = 'gather-'+id;
      await close();
      const before = await read();
      const item = id.replace(/\d+$/,'');
      const spell = {resin:'fire',dust:'telekinesis'}[item];
      if (!await tapWorld(id)) {
        await action('bag'); await action('item-'+item);
        await action('walk-'+id);
      }
      if (spell) await action('hint-'+spell);
      const s = await event(before,spell?'CAST':'GATHER');
      const last = s.history.at(-1);
      assert.equal(last.id||last.target,id,at);
      const delay = {herb:180,mushroom:150,resin:150,dust:180,frost:480,rare:480}[item];
      assert.equal(s.nodes[id].readyAt,last.now+delay*1000);
      assert.ok(s.inventory[item]>before.inventory[item]);
      if (before.nodes[id]) {
        assert.ok(last.now>=before.nodes[id].readyAt);
        report(id,'regrew; previous deadline passed by',(last.now-before.nodes[id].readyAt)/1000,'s');
      }
      await close();
      if (checkTimer) {
        const [x] = places[id];
        await page.waitForFunction(x=>window.__qaVisibleTimers[x],x,{timeout:3500});
        const timer = await page.evaluate(x=>window.__qaVisibleTimers[x],x);
        const [min,sec] = timer.label.split(':').map(Number);
        assert.ok(Math.abs((s.nodes[id].readyAt-timer.time)/1000-60*min-sec)<2,timer.label);
        await shot('13-clock-'+id);
        assert.ok(await tapWorld(id));
        const source = el('[data-source="'+id+'"]');
        assert.match(await source.innerText(),/\d+:\d\d/);
        await shot('13-source-'+id); await close();
        await action('bag'); await action('item-'+item);
        assert.match(await source.innerText(),/\d+:\d\d/);
        const value = await source.innerText();
        await page.waitForFunction(([id,text])=>document.querySelector('[data-source="'+id+'"]')?.innerText!==text,[id,value],{timeout:3500});
        assert.deepEqual((await read()).history,s.history,'Early second tap collected a resource');
        report('canvas timer',timer.label,'and live bag',value,'→',await source.innerText());
        await close();
      }
      return s;
    };
    const accept = async id => {
      await close(); await action('village'); await action(id);
      const s = await transact('accept','FREE_ACCEPT');
      assert.ok(s.free.accepted.includes(id));
      await close();
    };
    const sell = async (id,target,net,xp) => {
      at = 'sale-'+id;
      await close();
      let s = await read();
      if (!s.free.accepted.includes(id)) await accept(id);
      await action('book'); await action(id);
      await action('visit-'+target);
      await el('#eco-modal .sheet[data-kind^="client"]').waitFor();
      const noOtherClients = async () => assert.equal(
        await el('#eco-modal [data-action^="visit-"]').count(),0,'Direct NPC hop');
      await noOtherClients();
      if (await control(id).isVisible()) await action(id);
      await control('hand-in').waitFor();
      await noOtherClients();
      await shot('15-client-'+target);
      const before = await read();
      s = await transact('hand-in','FREE_SELL');
      assert.deepEqual([s.coins,s.xp,s.orders],[before.coins+net,before.xp+xp,before.orders+1]);
      assert.equal(s.history.at(-1).target,target);
      await shot('15-receipt-'+id);
      if (id==='job-P-0') {
        assert.ok(await el('.sheet[data-kind="receipt"] [data-action="grow-hearth"]').isVisible());
        assert.match(await el('#eco-modal .reward-line').innerText(),/40 монет/);
      }
      await close();
      await action('village');
      assert.equal(await control(id).count(),0,'Completed card still on board');
      assert.ok(await control(id.replace(/-0$/,'-1')).isVisible(),'Replacement customer missing');
      await close();
      report('sale',id,'net',net,'coins',s.coins,'xp',s.xp);
    };
    const cook = async (kind,stock=false) => {
      at = 'cook-'+kind;
      const before = await read();
      if (stock) assert.equal(before.free.accepted.length,0);
      await go('cauldron');
      if (kind==='P') {
        await control('grow-hearth').waitFor();
        assert.ok(await control('grow-pot').isVisible());
        await shot('14-cauldron-upgrades');
      }
      await action('formula-'+kind);
      await shot('14-formula-'+kind);
      assert.ok(await control('cook-'+kind).isEnabled(),'Unjustified wait: '+kind);
      const s = await transact('cook-'+kind,'FREE_BREW');
      assert.equal(s.coins,before.coins,'Client packaging charged twice');
      assert.equal(s.brewing.recipe.kind,kind);
      assert.equal(s.brewing.readyAt-s.brewing.startedAt,s.brewing.recipe.ms);
      assert.ok(await control('collect').isDisabled());
      if (kind==='P') assert.ok(await control('grow-hearth').isVisible(),'Lost upgrade entry during active brew');
      if (stock && s.crop) {
        assert.deepEqual(s.crop,before.crop);
        assert.ok(s.crop.readyAt>s.brewing.startedAt);
        report('unassigned stock brew started with',Math.ceil((s.crop.readyAt-s.brewing.startedAt)/1000),'seconds remaining on crop');
      }
      await close();
      await shot('14-live-'+kind);
      assert.ok(await control('walk-cauldron').isVisible());
      return s;
    };
    const collect = async () => {
      const s = await read(), b=s.brewing;
      await waitUntil(b.readyAt);
      assert.equal((await read()).coins,s.coins);
      await go('cauldron');
      const after = await transact('collect','COLLECT');
      assert.equal(after.brewing,null);
      assert.equal(after.inventory[b.product],s.inventory[b.product]+b.count);
      assert.equal(after.coins,s.coins,'Automatic sale');
      await close();
      report('collected',b.recipe.kind,Math.round((after.history.at(-1).now-b.startedAt)/1000)+'s after start');
    };
    const buy = async (what,cost) => {
      await close();
      const before = await read();
      await action('homestead'); await action('grow-'+what);
      await shot('16-buy-'+what);
      if (what==='bed') {
        await action('buy-bed');
        await control('cancel-place').waitFor();
        await el('#eco-modal').waitFor({state:'hidden'});
        await page.waitForFunction(()=>Object.keys(window.__qaFrame).some(k=>/^(hero|warlock)_(side|up|down)\./.test(k)));
        await shot('16-choose-plot');
        assert.ok(await tapWorld('plot2'));
        await action('place');
      } else await action('buy-'+what);
      const s = await event(before,what==='bed'?'PLACE':'FREE_BUY');
      assert.ok(s.free.upgrades[what]);
      assert.equal(s.coins,before.coins-cost);
      if (what==='bed') assert.match(await el('#eco-toast').innerText(),/Грядка готова/);
      else await improvement(what,before,s);
      await close();
      report('bought',what,'for',cost,'coins; remaining',s.coins);
      return s;
    };
    const entry = await checkpoint('free',20);
    assert.deepEqual([entry.sapphires,entry.xp,entry.inventory.dust],[5,30,1]);
    assert.deepEqual(entry.free.accepted,[]);
    report('robin saved; no compulsory next order');
    await shot('12-open');
    await inspectSavings();
    await action('village');
    for (const id of ['P','A','B']) assert.ok(await control('job-'+id+'-0').isVisible());
    assert.equal(await el('#eco-modal [data-action^="job-daily-"]').count(),1);
    await shot('12-board');
    await action('job-B-0'); await action('skip-order'); await transact('skip-confirm','FREE_SKIP');
    assert.ok(await control('job-B-1').isVisible());
    assert.ok(await control('job-P-0').isVisible());
    await close();
    await action('premium');
    await shot('12-sapphire-shop');
    await action('offer-knife');
    assert.ok(await control('pay-knife').isDisabled());
    await close();
    await action('homestead');
    assert.ok(await el('#eco-modal [data-action^="grow-"]').count()>=6);
    await shot('12-upgrades');
    await action('grow-hearth'); await action('save-goal-hearth');
    await control('grow-hearth').waitFor();
    await close();
    await funding('hearth',20,true);
    await shot('12-pinned');
    await action('book'); await control('grow-hearth').waitFor(); await close();
    await action('palette'); await action('grimoire'); await shot('12-grimoire');
    await action('grow-tk');
    assert.ok(await control('trial-tk').isDisabled(),'Level 1 may not buy TK II');
    await close();
    await accept('job-P-0');
    await funding('hearth',20,true);
    await pick('herb2',true); await pick('herb3'); await pick('mushroom3'); await pick('mushroom4');
    const order = await cook('P');
    // Gather the next batch during the first one instead of waiting by the pot.
    if (width===390) {
      for (const id of ['herb4','dust2','resin2','herb5']) await pick(id);
      assert.ok((await read()).brewing, 'Brew disappeared during exploration');
    }
    if (!realTime && width===360) {
      await go('cauldron');
      await accelerate(order);
    }
    await collect(); await sell('job-P-0','goran',40,10);
    await funding('hearth',60,true);
    await shot('15-funded');
    assert.equal((await el('#eco-level').innerText()).trim(),'Ур. 2');
    // Accelerated dates only. No injected money, private APIs or mock payment:
    // buy one permanent item with seven genuine, one-per-day reward actions.
    const premiumCycle = async () => {
      const first = await read();
      for (const [i,reward] of [3,4,5,6,8,10,14].entries()) {
        if (i) await waitUntil(await page.evaluate(()=>Date.now())+86400000);
        const before = await read();
        await action('menu'); await action('daily');
        const s = await transact('daily-claim','DAILY');
        assert.equal(s.sapphires,before.sapphires+reward);
        assert.equal(s.daily.streak,i+1);
        assert.ok(await control('daily-claim').isDisabled());
        if (i===6) await shot('18-calendar');
        await close();
      }
      await action('premium'); await action('offer-knife');
      await shot('18-knife');
      assert.equal((await read()).sapphires,first.sapphires+50);
      await close();
      assert.equal((await read()).sapphires,first.sapphires+50,'Charged for preview');
      await action('premium'); await action('offer-knife');
      const paid = await transact('pay-knife','FREE_PREMIUM');
      assert.equal(paid.sapphires,first.sapphires);
      assert.equal(paid.free.premium.knife,true);
      assert.equal(await control('pay-knife').count(),0,'Repurchase available');
      await close(); await reload();
      // No hidden fourth-harvest limit. Verify each increment, not only the
      // receipt count: the permanent knife doubles every second mushroom.
      for (let i=1;i<=5;i++) {
        const before = await read();
        await waitUntil(before.nodes.mushroom3.readyAt);
        const after = await pick('mushroom3');
        assert.equal(after.nodes.mushroom3.uses,i);
        assert.equal(after.inventory.mushroom,before.inventory.mushroom+(i%2===0?2:1));
      }
      report('accelerated 7 daily claims → permanent knife; 5 picks on one day, yield 1/2/1/2/1');
    };
    const unlock = async school => {
      const fire = school==='fire';
      const choices = fire?['ring','dim','stop']:['grip','lift','left'];
      const target = fire?'spring':'trail', spell=fire?'fire':'telekinesis';
      const before = await read();
      await action('palette'); await action('grimoire'); await action('grow-'+school);
      await shot('17-school-'+school);
      await action('trial-'+school);
      await shot('17-trial-'+school);
      await action('choice-miss-'+choices[0]);
      assert.deepEqual((await read()).history,before.history,'Failed training cost resources');
      for (const id of choices) await transact('choice-'+id,'FREE_TRIAL');
      await shot('17-trained-'+school);
      const ready = await read();
      assert.equal(ready.free.trials[school],3);
      assert.deepEqual([ready.coins,ready.inventory.dust],[before.coins,before.inventory.dust]);
      const bought = await transact('buy-'+school,'FREE_BUY');
      await improvement(school,ready,bought);
      assert.deepEqual([bought.magic[spell],bought.coins,bought.inventory.dust,bought.xp],
        [2,ready.coins-60,ready.inventory.dust-1,ready.xp]);
      assert.equal(bought.magic[fire?'telekinesis':'fire'],1,'Both schools required');
      assert.equal(bought.coins,0,'Exercise zero-coin path');
      await action('walk-'+target);
      await control('hint-'+spell).waitFor();
      await shot('17-arrival-'+target);
      const opened = await transact('hint-'+spell,'CAST');
      assert.equal(opened.history.at(-1).target,target);
      assert.equal(opened[target+'Open'],true);
      assert.equal(opened.sapphires,bought.sapphires+2);
      await close(); await page.waitForTimeout(1400);
      await shot('17-open-'+target);
      await pick(fire?'frost':'rare',true);
      report(school,'II opened',target,'at zero coins');
    };
    if (width===390) {
      // The first garden is optional. Its timer must not lock recipes;
      // gather, plant and make unassigned stock for another client.
      const garden = await buy('bed',40);
      assert.deepEqual(garden.bed,{x:1185,y:4714});
      await funding('hearth',20,true);
      assert.ok(await sprite(/^bed\./));
      assert.ok(await tapWorld('bed'));
      await control('grow-growth').waitFor();
      assert.ok(await control('grow-yield').isVisible());
      const planted = await transact('plant','PLANT');
      assert.equal(planted.crop.readyAt-planted.crop.plantedAt,90000);
      assert.ok(await control('harvest').isDisabled());
      await shot('16-planted'); await close();
      const tonic = await cook('A',true);
      assert.ok(tonic.crop.readyAt>tonic.brewing.startedAt);
      assert.ok(await control('walk-bed').isVisible());
      if (realTime) {
        await action('menu'); await action('daily');
        const daily = await transact('daily-claim','DAILY');
        assert.equal(daily.sapphires,tonic.sapphires+3);
        assert.ok(await control('daily-claim').isDisabled());
        await close();
      }
      await action('village'); await shot('16-stock-on-board'); await close();
      await collect();
      await sell('job-A-0','veda',40,10);
      await waitUntil(planted.crop.readyAt);
      await go('bed');
      const harvest = await transact('harvest','HARVEST');
      assert.ok(!harvest.crop && harvest.inventory.herb>=2);
      await close();
      // Revisit a point from the first paid job, not a second point nearby.
      await waitUntil(tonic.nodes.mushroom3.readyAt);
      await pick('mushroom3');
      await unlock('fire');
      await cook('T',true); await collect(); await sell('job-T-0','gardener',90,20);
      await go('bed');
      const next = await transact('plant','PLANT');
      await close();
      const boosted = await buy('growth',40), time = boosted.history.at(-1).now;
      assert.equal(boosted.crop.plantedAt,next.crop.plantedAt);
      assert.equal(boosted.crop.readyAt,time+Math.ceil((next.crop.readyAt-time)*2/3));
      await shot('18-faster-growth');
      report('existing crop shortened by',next.crop.readyAt-boosted.crop.readyAt,'ms');
    } else if (width===360) {
      await unlock('tk');
      await pick('dust1'); await pick('resin1');
      await cook('F',true); await collect(); await sell('job-F-0','daughter',90,20);
      if (!realTime) await premiumCycle();
    } else {
      await buy('mortar',50);
      await pick('resin1');
      await cook('S',true);
      await collect(); await sell('job-S-0','miller',70,15);
      await pick('herb4'); await pick('herb5'); await pick('resin2');
      const base = await cook('A',true);
      const updated = await buy('hearth',35);
      assert.ok(updated.brewing.readyAt<base.brewing.readyAt);
      assert.equal(updated.brewing.startedAt,base.brewing.startedAt);
      assert.equal(updated.brewing.recipe.ms,Math.round(base.brewing.recipe.ms*.75));
      assert.ok(await sprite(/^icon_fire\./),'No permanent hearth badge');
      assert.equal(await page.evaluate(name=>JSON.parse(localStorage.getItem(name)).saving,settings),null,
        'Purchased goal still pinned');
      assert.ok(await investment.isHidden(),'Unpinned suggestion should yield to the active brew');
      await shot('17-hearth-faster');
      await collect();
      await investment.waitFor();
      assert.notEqual(await investment.getAttribute('data-id'),'hearth','Already bought the hearth');
      assert.equal(await el('#eco-investment.is-pinned').count(),0);
      await sell('job-A-0','veda',40,10);
    }
    await checkCamera();
    const done = await read();
    assert.deepEqual(done.free.accepted,[]);
    assert.equal(done.brewing,null);
    assert.deepEqual([done.coins,done.xp],width===360?[90,60]:width===390?[50,70]:[85,65]);
    await shot('18-finished');
    await reload();
    await checkOtherSaves();
    report('completed',done.orders,'orders,',done.coins,'coins,',done.sapphires,'sapphires,',done.xp,'XP;',done.history.length,'events');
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
    if (classic || width!==360) {
      await action('menu'); await action('daily'); await shot('23-daily');
      await action('daily-claim');
      assert.ok(await control('daily-claim').isDisabled());
      assert.equal((await read()).sapphires,before.sapphires+3);
      await close(); await reload();
      await action('menu'); await action('daily');
      assert.ok(await control('daily-claim').isDisabled(),'Repeated daily claim');
      await close();
    }
    await action('menu'); await action('reset'); await close();
    assert.equal((await read()).coins,before.coins,'Cancel reset changed wallet');
    await action('menu'); await action('reset'); await action('reset-confirm');
    await control('choose-witch').waitFor();
    const blank = await read();
    assert.deepEqual([blank.stage,blank.hero,blank.sapphires,blank.coins,blank.history.length],['select',null,0,0,0]);
  };
  try {
    await page.goto(url);
    assert.equal(page.url(),url);
    assert.match(await page.title(),/Колдовство/);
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
    // New opening: Goran knocks with the robin before the first chore.
    await el('.sheet[data-kind="knock"]').waitFor();
    assert.match(await el('#eco-modal').innerText(),/месяц и звезда/);
    await close();
    await checkpoint('cleanup',0);
    assert.equal((await read()).hook,1);
    await shot('02-abandoned');
    if (!classic) {
      await tutorial('rubbish');
      assert.equal(await el('#eco-investment:visible').count(),0,'Premature free phase');
      if (width===360 && !realTime) {
        await action('hide-quest');
        await reload();
        await shot('02-hidden-hints');
        assert.equal(await page.evaluate(()=>window.__qaCamera.arrows.length),0,'Hidden hints still drawn');
        await action('book'); await action('toggle-quest'); await close();
        await tutorial('rubbish');
      }
    }
    assert.ok(await sprite(/^hearth-broken\./),'Missing damaged hearth');
    assert.ok(await sprite(/^pot-old\./),'Missing damaged cauldron');
    await motion();
    if (width!==390 || realTime) await meetCat();
    if (width===390 && !realTime) {
      await page.setViewportSize({width:720,height:1280});
      await shot('02-native-720');
      assert.ok(Math.abs((await sprite(heroFile)).height-120)<5);
      await page.setViewportSize({width,height});
      await page.waitForTimeout(200);
    }
    // Only the copper hoop is required. The cobweb and the broom stay optional
    // and the cat tidies them once the cauldron is repaired.
    for (const [i,id] of ['rubbish'].entries()) {
      const drawn = new RegExp(id);
      assert.ok(await sprite(drawn),'Not drawn: '+id);
      const s = await goal(id,'clean',{direct:width===390 ? drawn : null});
      assert.ok(s.cleaned.includes(id));
      await page.waitForTimeout(700); // end of the actual 630 ms cleaning animation
      await shot('0'+(3+i)+'-'+id);
      assert.equal(await sprite(drawn),null,'Cleaned sprite still present: '+id);
      if (i===0 && width===390 && !realTime) {
        // The replay must restart on the tribunal without reloading the document.
        await action('menu'); await action('replay-intro'); await exile('03-cached-replay');
        await action('skip-cutscene');
        assert.deepEqual((await read()).history,s.history,'Cached replay changed cleanup');
      }
      if (i===0 && !realTime) await reload();
    }
    await checkpoint('repair',0);
    assert.ok((await goal('wood1')).gathered.includes('wood1'));
    assert.ok((await goal('hearth','repair')).hearthRepaired);
    await shot('06-repaired');
    assert.equal(await sprite(/^hearth-broken\./),null);
    assert.ok(await sprite(/^hearth-repaired\./),'Unlit repaired hearth did not appear');
    if (width===390 && !realTime) {
      const before = await read();
      await chooseSpell('telekinesis'); await click('#eco-guide');
      assert.match(await el('#eco-toast').innerText(),/Огонь/);
      assert.deepEqual((await read()).history,before.history,'Wrong spell awarded progress');
    }
    const light=realTime&&!classic?await goal('light-hearth','hint-fire'):await goal('light-hearth',null,{spell:'fire'});
    assert.ok(light.hearthLit);
    await page.waitForTimeout(900);
    await shot('07-lit');
    assert.ok(await sprite(/^hearth-lit\./),'Lit hearth did not appear');
    assert.equal(await sprite(/^hearth-repaired\./),null);
    const pot=await goal('cauldron','repair');
    assert.deepEqual([pot.potLevel,pot.inventory.stone],[1,0]);
    await page.waitForTimeout(900); // the cleaning animation runs for 630 ms
    for (const id of ['cobweb','broom']) assert.equal(await sprite(new RegExp(id)),null,'Cat left '+id);
    await checkpoint('first',0);
    if (!realTime) await reload();
    await shot('08-home');
    await checkJournal();
    assert.ok(await sprite(/^pot-good\./),'Repaired cauldron did not persist');
    assert.equal(await sprite(/^pot-old\./),null);
    if (!mobile) await meetCat(true);
    assert.ok(await sprite(/^npc-goran\./),'New Goran missing');
    assert.ok(await sprite(/^robin-hurt\./),'Injured bird missing');
    await checkpoint('first',0);
    assert.equal((await goal('herb1')).inventory.herb,1);
    const lifted=width===360&&!classic?await goal('log','hint-telekinesis'):await goal('log',null,{spell:'telekinesis'});
    assert.ok(lifted.logMoved);
    await shot('09-log');
    assert.equal((await goal('mushroom1')).inventory.mushroom,1);
    await tutorial('cauldron');
    if (!realTime || classic || !await tapWorld('cauldron')) await click('#eco-guide');
    await control('add-herb').waitFor();
    await shot('10-recipe');
    if (await control('add-mushroom').isVisible() && await control('add-mushroom').isEnabled()) {
      await action('add-mushroom');
      assert.deepEqual((await read()).brew,[],'Wrong recipe accepted');
    }
    await highlighted('add-herb');
    await action('add-herb');
    if (width===390 && !realTime) {
      await close(); await reload();
      assert.deepEqual((await read()).brew,['herb']);
      if (!realTime || classic || !await tapWorld('cauldron')) await click('#eco-guide');
    }
    await highlighted('add-mushroom'); await action('add-mushroom');
    await highlighted('brew'); await action('brew');
    await finishBrew(true);
    await checkpoint('heal',0);
    // The automatic transition copies the exact pre-HEAL ledger into this
    // slot's rollback key. No other key is exempt from the isolation check.
    if (!classic) {
      assert.equal(await page.evaluate(k=>localStorage.getItem(k),backup),null);
      old[backup] = await page.evaluate(k=>localStorage.getItem(k),key);
    }
    await goal('first payment','heal');
    await checkOtherSaves();
    if (!classic) await playFree();
    else {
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
    }
    if (realTime && !classic) assert.equal(skipped,0);
    if (!realTime) await checkMenusAndReset();
    await checkOtherSaves();
    assert.deepEqual(errors,[]);
    assert.deepEqual([...layout],[]);
    console.log('PASS',width,height,hero,Math.round((Date.now()-began)/1000)+'s elapsed,',Math.round(skipped/1000)+'s idle time skipped');
  } catch (e) {
    if (shots) await page.screenshot({path:path.join(shots,width+'-failure.png')}).catch(()=>{});
    console.error(width,'actions on failure',await el('[data-action]:visible').evaluateAll(ns=>ns.map(n=>n.dataset.action)));
    console.error('FAIL',width,at,errors,await read().catch(()=>null),await el('body').innerText().catch(()=>''),e);
    throw e;
  } finally { await context.close(); }
}

let browser;
try {
  browser = await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH || process.env.CHROME_PATH});
  const checks = runs.map(args=>play(...args));
  if (!realTime && runs.some(([width])=>width===360)) checks.push(checkLegacy());
  const results = await Promise.allSettled(checks);
  for (const test of results) if (test.status==='rejected') { console.error(test.reason); process.exitCode = 1; }
} finally {
  await browser?.close();
  server.close();
}
