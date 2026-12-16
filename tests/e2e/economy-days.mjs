/**
 * All three days through visible controls, and migration from the actual
 * 49f7b19 preview. Run the same trimmed entry as the published test site:
 *
 *   npx vite build --config vite.economy.config.js
 *   node tools/economy/prepare-preview.mjs
 *   node tests/e2e/economy-days.mjs
 *
 * ECONOMY_DIST, ECONOMY_VIEWPORTS, ECONOMY_SCREENSHOTS, CHROMIUM_EXECUTABLE_PATH,
 * and ECONOMY_DAYS_MODE=route|overflow|all are optional. The only attached
 * initial state is a genuine old ledger recorded via normal Playwright play.
 * No reducer injection or teleporting. Fake time advances only idle clocks.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';
import { watchPhysicalWorld, physicalWalk } from './economy-walk.mjs';
import { EXPANSION_PORTALS, SCENE_LAYOUT, SCENE_RESOURCES, HOLD_MS, sceneWithinReach } from '../../src/economy/expansionWorld.js';
import { expansionStatus } from '../../src/economy/expansionProgress.js';
import { storageStatus } from '../../src/economy/expansionInventory.js';

const dist = path.resolve(process.env.ECONOMY_DIST ?? fileURLToPath(new URL('../../dist-economy-preview/', import.meta.url)));
const fixture = JSON.parse(await fs.readFile(new URL('../fixtures/economy-v06-baseline-49f7b19.json', import.meta.url), 'utf8'));
const shots = process.env.ECONOMY_SCREENSHOTS;
const mode = process.env.ECONOMY_DAYS_MODE || 'all';
const sizes = [[360,640,'warlock','fire'],[390,844,'witch','tk'],[1280,800,'warlock','tk']]
  .filter(([w]) => !process.env.ECONOMY_VIEWPORTS || process.env.ECONOMY_VIEWPORTS.split(',').includes(String(w)));
const rootKey = 'koldovstvo.economy.alpha.v1', saveKey = rootKey + '.trial7';
const backup = rootKey + '.pre-expansion-v1.trial7';
const types = { '.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.webp':'image/webp',
  '.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2',
  '.ico':'image/x-icon','.svg':'image/svg+xml','.json':'application/json','.mp3':'audio/mpeg','.ogg':'audio/ogg' };

assert.ok(sizes.length, 'No matching viewports');
assert.ok(['route','overflow','all'].includes(mode));
for (const file of ['index.html','trial7.html']) await fs.access(path.join(dist, file));
if (shots) await fs.mkdir(shots, { recursive:true });
const server = createServer(async (req,res) => {
  try {
    const url = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file = path.resolve(dist,url==='/'?'index.html':'.'+url);
    if (path.relative(dist,file).startsWith('..')) throw Error('Forbidden path');
    const data = await fs.readFile(file);
    res.writeHead(200,{ 'Content-Type':types[path.extname(file)] || 'application/octet-stream',
      'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:" }).end(data);
  } catch { res.writeHead(404).end('Not found'); }
});

// Observe drawing only. Use the actual canvas transformation, including
// backing-store DPR and the interaction-space scaling of each location.
function watchWorld() {
  const view = window.daysProbe = { frame:0, paints:{}, pointers:{}, hero:null, steps:[] };
  const ctx = CanvasRenderingContext2D.prototype, draw = ctx.drawImage;
  ctx.drawImage = function (image, ...args) {
    draw.call(this,image,...args);
    if (this.canvas.parentElement?.id !== 'eco-world') return;
    if (image instanceof HTMLCanvasElement && image.width >= 720 && args.length === 2) {
      const t = this.getTransform();
      const active=document.querySelector('#eco-app').dataset.scene;
      const plate=image.width===720&&image.height===1280&&args[0]===0&&args[1]===0;
      // The swamp paints two small cached layers on top of the plate.
      // They are not new frames and must not overwrite its transform.
      if (active && !plate) return;
      const scene=plate ? active : null;
      Object.assign(view,{ frame:view.frame+1, scene, matrix:[t.a,t.b,t.c,t.d,t.e,t.f] });
    }
    const src = image.src;
    if (src?.includes('/economy/expansion/')) view.paints[src.split('/').pop()] = view.frame;
    if (/\/(hero|warlock)_(side|up|down|walk)/.test(src||'') && args.length>=4 && view.matrix) {
      // paintHero translates to the hero's feet before drawing its sprite.
      // Derive world coordinates from the relative draw transforms even
      // when the facing mirror sign or frame artwork changes.
      const m = this.getTransform(), [a,, ,d,e,f] = view.matrix;
      view.hero = { x:(m.e-e)/a, y:(m.f-f)/d, moving:src.includes('_walk_'), frame:view.frame };
      const {x,y}=view.hero, last=view.steps.at(-1);
      if (!last || last.scene!==view.scene || Math.hypot(last.x-x,last.y-y)>1)
        view.steps.push({scene:view.scene,x,y});
    }
  };
  for (const type of ['pointerdown','pointermove','pointerup','pointercancel']) document.addEventListener(type,e=>{
    if (!e.isTrusted || !e.target.matches('#eco-world canvas')) return;
    const scene=document.querySelector('#eco-app').dataset.scene || 'surface';
    const key=[scene,e.pointerType,type].join(':');
    view.pointers[key]=(view.pointers[key]??0)+1;
  },true);
}

const xp = s => s.xp, adventure = s => s.free.expansion;
const units = o => Object.values(o||{}).reduce((a,b)=>a+b,0);
const amount = (s,item) => (s.inventory[item]||0)+(adventure(s).storage.chest[item]||0)+(adventure(s).storage.overflow[item]||0);
const exactLedger = ['hero','stage','version','xp','coins','sapphires','inventory','orders','bed','crop','brewing','magic',
  'trailOpen','springOpen','daily','nodes','cat','upgrades','hearthLit','potLevel','history'];

async function play(browser, origin, [width,height,hero,school], overflow = false) {
  const mobile = width < 600;
  const seed = overflow ? fixture.overflow : fixture.routes[hero];
  const old = JSON.parse(seed[saveKey]);
  const seeded = { ...fixture.protected, ...seed };
  const original = seeded[saveKey];
  const unchanged = Object.fromEntries(Object.entries(seeded).filter(([id])=>id!==saveKey));
  const context = await browser.newContext({ viewport:{width,height}, hasTouch:mobile, isMobile:mobile, locale:'ru-RU',
    storageState:{cookies:[],origins:[{origin,localStorage:Object.entries(seeded).map(([name,value])=>({name,value}))}]} });
  const errors = [], assets = new Set(), pointers = {}, prefix = width + (overflow?'-overflow':'');
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  let at = 'boot', scene = null, skipped = 0;
  const began = Date.now();
  page.setDefaultTimeout(25000);
  await page.addInitScript(watchWorld);
  await page.addInitScript(watchPhysicalWorld);
  await page.clock.install({ time:new Date(old.now) });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{ if(e.type()==='error') errors.push(e.text()); });
  page.on('request',req=>{ if(new URL(req.url()).origin!==origin) errors.push('External resource: '+req.url()); });
  page.on('response',res=>{
    if(res.status()>=400) errors.push(res.status()+' '+res.url());
    else assets.add(new URL(res.url()).pathname);
  });
  const el = selector => page.locator(selector);
  const control = a => el('[data-action="'+a+'"]:visible').last();
  const canvas = el('#eco-world canvas'), modal=el('#eco-modal');
  const trace = (...msg) => { if (process.env.ECONOMY_TRACE) console.log(prefix,at,...msg); };
  const action = async name => {
    at=name; trace('press');
    const chest=name==='exp-chest-walk'||name==='exp-storage'&&storageStatus(await read()).chestReady;
    if (mobile) await control(name).tap(); else await control(name).click();
    if(name.startsWith('walk-')&&!scene)await walk.interact(name.slice(5));
    else if(chest)await walk.interact('house-chest');
  };
  const read = () => page.evaluate(k=>JSON.parse(localStorage.getItem(k)),saveKey);
  const walk=physicalWalk(page,{read,mobile});
  const idleSheet = () => modal.waitFor({state:'hidden'});
  async function close() {
    if (await modal.isVisible() && await control('close').isVisible()) await action('close');
    await idleSheet();
  }
  const clock = () => page.evaluate(()=>Date.now());
  const until = async deadline => {
    const now=await clock();
    if (deadline>now) {
      await page.clock.setSystemTime(deadline+120);
      skipped += deadline+120-now;
    }
    await page.waitForTimeout(830);
  };
  async function protectedStorage() {
    const actual=await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(unchanged));
    assert.deepEqual(actual,unchanged,'Previous profile/settings/backup changed');
    assert.equal(await page.evaluate(k=>localStorage.getItem(k),backup),original,'Rollback is not the raw previous save');
    assert.equal(await page.evaluate(()=>Object.keys(localStorage).some(k=>k.endsWith('.trial8'))),false);
  }
  async function pending(before,type,target,id) {
    await page.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).history.length>n,[saveKey,before.history.length]);
    const now = await read(), events=now.history.slice(before.history.length);
    assert.deepEqual(events.map(a=>a.type),[type],at);
    const event=events[0];
    if(target!==undefined) assert.equal(event.target,target,at);
    if(id!==undefined) assert.equal(event.id,id,at);
    return now;
  }
  async function transaction(name,type,target,id) {
    const before=await read();
    await action(name);
    return pending(before,type,target,id);
  }
  const durable = s => {
    const {now,gathered,...rest} = s;
    return rest;
  };
  // These are pixels in the PAINTINGS, intentionally not derived from the nav
  // mask. A path going straight through water then stopping on the bank must
  // fail even if the final position and the quest ledger look correct.
  async function checkFootprints() {
    const steps=await page.evaluate(()=>window.daysProbe.steps.splice(0));
    for (const {scene:id,x,y} of steps) {
      const wrong={
        garden:x>330 && x<528 && y>325 && y<446, // raised stone flowerbed
        mill:(x>410 && y<1020) || (x>286 && y<805) || y<375, // river, sluices, wooden wall
        chamber:y<469 || (x>316 && x<405 && y>753 && y<812), // back wall, middle brazier
        forest:x>253 && x<442 && y<425, // trunk of the old oak
        swamp:(x>326 && y>657 && y<940) || (x>243 && x<505 && y>340 && y<450), // lake, not root bridge
      };
      assert.ok(!wrong[id],at+' crossed painted scenery: '+[id,x,y].join(' '));
    }
    return steps;
  }
  async function recordPhysical() {
    await checkFootprints();
    const observed=await page.evaluate(()=>{
      const result=window.daysProbe.pointers;
      window.daysProbe.pointers={};
      return result;
    });
    for (const [k,v] of Object.entries(observed)) pointers[k]=(pointers[k]||0)+v;
  }
  const drawn = () => page.waitForFunction(id=>window.daysProbe.scene===id&&
    window.daysProbe.hero?.frame===window.daysProbe.frame,scene);
  async function reload() {
    const before=await read();
    await recordPhysical();
    await page.reload();
    await canvas.waitFor();
    if (scene) { await el('#eco-app[data-scene="'+scene+'"]').waitFor(); await drawn(); }
    assert.deepEqual(durable(await read()),durable(before),'Reload changed durable progress');
    await protectedStorage();
  }
  async function screenshot(name) {
    await page.waitForTimeout(200);
    const bad=await page.evaluate(()=>{
      const issues=[];
      if (document.querySelector('vite-error-overlay, nextjs-portal')) issues.push('Framework error');
      if (document.documentElement.scrollWidth>innerWidth+1) issues.push('Horizontal overflow');
      if (/\[object Object\]|undefined|NaN/.test(document.body.innerText)) issues.push('Unresolved placeholder');
      const bounds=document.querySelector('#eco-app').getBoundingClientRect();
      for (const b of document.querySelectorAll('.sheet button,#eco-hud button')) {
        const r=b.getBoundingClientRect();
        if (!r.width||!r.height||getComputedStyle(b).visibility==='hidden') continue;
        if (r.left<bounds.left-2||r.right>bounds.right+2||b.id!=='eco-profile'&&b.scrollWidth>b.clientWidth+3)
          issues.push('Clipped: '+(b.innerText||b.id));
      }
      for (const im of document.images) {
        if (im.getBoundingClientRect().width && im.complete && !im.naturalWidth) issues.push('Missing image: '+im.src);
      }
      return issues;
    });
    if(shots) await page.screenshot({path:path.join(shots,prefix+'-'+name+'.png')});
    assert.deepEqual(bad,[],name);
    assert.deepEqual(errors,[],name);
  }
  async function preserveOld() {
    for (const alias of ['/trial7.html','/','/?journey=trial7']) {
      at='migration-'+alias; trace('open');
      await page.goto(origin+alias);
      if(alias==='/trial7.html') await page.waitForURL(origin+'/?journey=trial7');
      await el('#eco-app[data-journey="trial7"]').waitFor();
      await canvas.waitFor();
      assert.match(await page.title(),/Колдовство.*Тестовая игра/);
      assert.equal(await control('start-story').count(),0,'Old save was reset to the hero picker');
      const s=await read();
      assert.equal(s.hero,hero);
      for (const k of exactLedger.filter(k=>k!=='history')) assert.deepEqual(s[k],old[k],'Migration changed '+k);
      const { expansion,...previousFree } = s.free;
      assert.deepEqual(previousFree,old.free);
      assert.ok(expansion?.storage);
      assert.deepEqual(s.history.slice(0,old.history.length),old.history);
      assert.deepEqual(s.history.slice(old.history.length).map(a=>a.type),['EXPANSION_START']);
      assert.deepEqual(adventure(s).lens,{owned:false,equipped:false});
      assert.equal(storageStatus(s).bagLimit,50);
      assert.equal(storageStatus(s).chestLimit,100);
      assert.equal(storageStatus(s).overBy,Math.max(0,units(old.inventory)-50));
      assert.ok(!storageStatus(s).chestReady);
      assert.equal(s.free.adventure.familiar.cache2Claimed,true);
      assert.equal(s.free.adventure.familiar.waterStep,2);
      assert.equal(s.free.adventure.claimed,true);
      await protectedStorage();
    }
    assert.ok(old.crop?.readyAt>old.now && old.brewing?.readyAt>old.now,'Bad fixture: expected two original live timers');
    assert.ok(old.free.accepted.length,'Bad fixture: needs a live order');
    await screenshot('00-migrated');
  }
  const heroPosition=()=>page.evaluate(()=>window.daysProbe.hero);
  const parentOf={ chamber:'mill', swamp:'forest' };
  async function journal() {
    await action('book');
    await el('#eco-modal .sheet[data-kind="book"]').waitFor();
    assert.equal(await el('[data-action="exp-travel"],[data-action^="exp-go-"],[data-action="exp-controls"],[data-action="exp-exit"]').count(),0,
      'Old adventure or remote travel control is still present');
  }
  async function guideOnly(id,door) {
    const before=await read(), start=await heroPosition();
    await journal();
    await action('trail-'+id);
    await idleSheet();
    // The journal only marks the trail. Move to it with game controls.
    assert.ok(Math.hypot(start.x-(await heroPosition()).x,start.y-(await heroPosition()).y)<1,
      'Journal moved the player');
    await walk.approach(door.id);
    assert.deepEqual((await read()).history,before.history,'Journal crossed the threshold');
    const trace=await checkFootprints();
    if(Math.hypot(start.x-door.x,start.y-door.y)>400)
      assert.ok(trace.filter(p=>p.scene===scene).length>5,'Jumped instead of walking');
  }
  async function travel(id) {
    const from=scene||'village', before=await read();
    const returning=id===(parentOf[scene]||'village');
    const door=scene ? worldPoint(returning?'scene-exit':'passage-'+id) : EXPANSION_PORTALS[id];
    at=from+' → '+id; trace('walk');
    if(!scene) {
      await guideOnly(id,door);
      await screenshot('approach-'+id);
      // Tap the visible painted sign, not the invisible point at our feet.
      await pointTap({x:door.x+door.signOffset[0],y:door.y+door.signOffset[1]});
    } else {
      // The passages and exits are objects on the map. No modal, no
      // journal and no synthetic click are needed for this part of the trip.
      await pointTap(door);
    }
    const s=await pending(before,'EXP_WALK',id,from);
    if(id==='forest') assert.equal(adventure(s).forest.route,school==='tk'?'telekinesis':school);
    scene=id==='village'?null:id;
    assert.equal(adventure(s).scene,scene);
    await idleSheet();
    if(scene) {
      await el('#eco-app[data-scene="'+id+'"]').waitFor();
      await drawn();
      assert.ok(assets.has('/assets/economy/expansion/'+id+'.webp'),'No scenery loaded: '+id);
    } else {
      await el('#eco-app[data-scene]').waitFor({state:'detached'});
      await drawn();
    }
    const landing=scene ? SCENE_LAYOUT[scene].controls['passage-'+from]?.landing||SCENE_LAYOUT[scene].spawn
      : EXPANSION_PORTALS[from].landing;
    const actual=await heroPosition();
    assert.ok(Math.hypot(actual.x-landing.x,actual.y-landing.y)<25,
      'Wrong side of the door after '+from+' → '+id+': '+JSON.stringify(actual));
    await checkFootprints();
    await screenshot('walk-'+from+'-'+id);
    return s;
  }
  async function leave() {
    if(parentOf[scene]) await travel(parentOf[scene]);
    await travel('village');
  }
  function worldPoint(id) {
    const c=SCENE_LAYOUT[scene]?.controls[id] ?? SCENE_RESOURCES[scene]?.find(r=>r.id===id);
    assert.ok(c,'Unknown visible interaction '+scene+'/'+id);
    return c;
  }
  async function coords(points) {
    const result=await page.evaluate(points=>{
      const c=document.querySelector('#eco-world canvas'), r=c.getBoundingClientRect(), m=window.daysProbe.matrix;
      return points.map(({x,y})=>{
        const xx=Math.round(r.x+(x*m[0]+y*m[2]+m[4])*r.width/c.width);
        const yy=Math.round(r.y+(x*m[1]+y*m[3]+m[5])*r.height/c.height);
        const top=document.elementFromPoint(xx,yy);
        return {x:xx,y:yy,ok:top===c,blocker:top?.outerHTML.slice(0,90)};
      });
    },points.map(({x,y})=>({x,y})));
    for(const p of result) assert.ok(p.ok,[at,p.x,p.y,'blocked by',p.blocker].join(' '));
    return result.map(({x,y})=>({x,y}));
  }
  async function pointTap(point) {
    const [p]=await coords([point]);
    if(mobile) await page.touchscreen.tap(p.x,p.y); else await page.mouse.click(p.x,p.y);
  }
  async function stopWalking() {
    await page.waitForTimeout(170);
    await page.waitForFunction(()=>window.daysProbe.hero?.moving===false);
  }
  async function testLock() {
    // Act like a curious player: leave home and follow the eastern lane
    // north before the garden, the mill and the lens have been completed.
    const before=await read();
    at='locked-forest'; trace('walking off quest');
    for (const [x,y] of [[900,4820],[1095,4567],[1370,4605],[1570,4300]]) {
      await pointTap({x,y}); await stopWalking();
    }
    const {x,y,h}=EXPANSION_PORTALS.forest;
    await pointTap({x,y:y-h/2});
    await el('#eco-toast:visible').filter({hasText:/линз|мельниц|лесн/i}).waitFor();
    await screenshot('lock-forest');
    assert.equal(adventure(await read()).scene,null);
    assert.ok(Math.hypot((await heroPosition()).x-x,(await heroPosition()).y-y)<125);
    await unchangedEconomy(before,{sameHistory:true});
  }
  async function checkBarriers() {
    if(overflow)return;
    const before=await read();
    const points={garden:[415,401],mill:[560,900],chamber:[360,350],forest:[357,312],swamp:[500,750]};
    const [x,y]=points[scene];
    at=scene+'/off-path'; trace('tap obstacle');
    await pointTap({x,y}); await stopWalking();
    const h=await heroPosition();
    assert.ok(Math.hypot(h.x-x,h.y-y)>45,'Walked into '+scene+' scenery');
    await checkFootprints();
    if(scene==='mill'||scene==='swamp') {
      // This bank was passable from the joystick as well as by an
      // ordinary tap. Press and hold towards the river, not a sluice.
      const bank=scene==='mill'?{x:264,y:1000}:{x:240,y:680};
      await pointTap(bank); await stopWalking();
      const start=await heroPosition();
      assert.ok(Math.hypot(start.x-bank.x,start.y-bank.y)<17,'Failed to walk on the dry bank in '+scene);
      const [a,b]=await coords([{x:117,y:594},{x:280,y:594}]);
      if(mobile) {
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{...a,id:1}]});
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...b,id:1}]});
      } else {
        await page.mouse.move(a.x,a.y); await page.mouse.down(); await page.mouse.move(b.x,b.y,{steps:4});
      }
      await el('#eco-world canvas[data-joystick]').waitFor();
      await page.waitForTimeout(1050);
      const end=await heroPosition();
      assert.ok(end.x>start.x+14 && end.x<(scene==='mill'?395:315),'Joystick did not stop at the river: '+start.x+' → '+end.x);
      if(mobile) await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      else await page.mouse.up();
      await stopWalking();
      await checkFootprints();
    }
    await screenshot('barrier-'+scene);
    await unchangedEconomy(before,{sameHistory:true});
  }
  async function approachPoint(point) {
    await drawn();
    // Taking the first hop to a distant prop is a real tap on that prop.
    // It only walks. A second, nearby gesture is the actual interaction.
    if(!sceneWithinReach(await heroPosition(),point)) {
      await pointTap(point);
      await page.waitForFunction(p=>{
        const h=window.daysProbe.hero;
        return h && !h.moving && Math.hypot(p.x+p.approach[0]-h.x,p.y+p.approach[1]-h.y)<108;
      },point);
      assert.ok(sceneWithinReach(await heroPosition(),point),'Could not reach '+point.id);
    }
  }
  async function sceneTap(id) {
    at=scene+'/'+id; trace('tap');
    const point=worldPoint(id);
    await approachPoint(point);
    await pointTap(point);
  }
  async function gesture(id, {move=[],hold=0}={}) {
    at=scene+'/'+id; trace('gesture',move.length,hold);
    const point=worldPoint(id);
    await approachPoint(point);
    const points=await coords([point,...move]), [a,...tail]=points;
    const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{...p,id:1}]:[]});
    if(mobile) await touch('touchStart',a);
    else { await page.mouse.move(a.x,a.y); await page.mouse.down(); }
    let prev=a;
    for(const to of tail) {
      for(let i=1;i<=7;i++){
        const p={ x:Math.round(prev.x+(to.x-prev.x)*i/7), y:Math.round(prev.y+(to.y-prev.y)*i/7) };
        if(mobile) await touch('touchMove',p); else await page.mouse.move(p.x,p.y);
      }
      prev=to;
    }
    if(hold) await page.waitForTimeout(hold);
    if(mobile) await touch('touchEnd'); else await page.mouse.up();
  }
  async function puzzle(id, kind='tap', options) {
    const before=await read();
    if(kind==='tap') await sceneTap(id); else await gesture(id,options);
    const result=await pending(before,'EXP_PUZZLE',scene,id);
    await page.waitForTimeout(130);
    return { before, result };
  }
  async function unchangedEconomy(before,{sameHistory=false}={}) {
    await page.waitForTimeout(300);
    const after=await read();
    for(const k of ['inventory','coins','sapphires','xp','crop','brewing','orders']) assert.deepEqual(after[k],before[k],at+' changed '+k);
    assert.deepEqual(adventure(after).storage,adventure(before).storage,at+' changed storage');
    if (sameHistory) assert.deepEqual(after.history,before.history,at+' changed confirmed ledger');
    return after;
  }
  function reward(before,s,coins,xpDelta){
    assert.equal(s.coins,before.coins+coins,'Wrong coin reward at '+at);
    assert.equal(s.xp,xp(before)+xpDelta,'Wrong XP reward at '+at);
    assert.equal(s.sapphires,before.sapphires);
  }
  async function garden() {
    const before=await travel('garden');
    await checkBarriers();
    assert.equal(expansionStatus(before).day,1);
    const east=worldPoint('mirror-east'), west=worldPoint('mirror-west');
    // Moving the wrong mirror to its original direction is harmless.
    await gesture('mirror-east',{move:[{x:east.x+92,y:east.y}]});
    await unchangedEconomy(before);
    assert.ok(!adventure(await read()).garden.done);
    const first=await puzzle('mirror-west','gesture',{move:[{x:west.x,y:west.y+88}]});
    assert.equal(adventure(first.result).garden.mirrors.west,1);
    reward(first.before,first.result,0,0);
    await reload();
    const solved=await puzzle('mirror-east','gesture',{move:[{x:east.x,y:east.y-90}]});
    assert.deepEqual(adventure(solved.result).garden.mirrors,{west:1,east:3});
    assert.ok(adventure(solved.result).garden.done);
    reward(solved.before,solved.result,25,10);
    assert.equal(amount(solved.result,'seedLunarflower'),amount(solved.before,'seedLunarflower')+1);
    if(overflow) assert.equal(adventure(solved.result).storage.overflow.seedLunarflower,1);
    await screenshot('01-garden');
    await sceneTap('mirror-west');
    await unchangedEconomy(solved.result,{sameHistory:true});
    await leave();
  }
  async function mill() {
    await travel('mill');
    await checkBarriers();
    const before=await read(), rock=worldPoint('stone-west');
    await gesture('stone-west',{move:[{x:rock.x-23,y:rock.y+103}]});
    await unchangedEconomy(before,{sameHistory:true});
    for(const id of ['stone-west','stone-east']) {
      const moved=await puzzle(id,'gesture',{move:[worldPoint(id).drop]});
      assert.equal(adventure(moved.result).mill.stones[id.slice(6)],'bank');
    }
    await puzzle('gate-west');
    await puzzle('gate-center');
    assert.equal(adventure(await read()).mill.done,false);
    const opened=await puzzle('gate-east');
    assert.ok(adventure(opened.result).mill.done);
    reward(opened.before,opened.result,45,15);
    await reload();
    await screenshot('02-mill');
  }
  const hold = HOLD_MS+140;
  async function chamber() {
    await travel('chamber');
    await checkBarriers();
    await puzzle('mural');
    await puzzle('record');
    let before=await read();
    assert.ok(adventure(before).chamber.mural&&adventure(before).chamber.record);
    await gesture('ember-roots',{hold:90});
    await unchangedEconomy(before,{sameHistory:true});
    await puzzle('ember-roots','gesture',{hold});
    before=await read();
    await gesture('ember-tide',{hold});
    await unchangedEconomy(before);
    assert.deepEqual(adventure(await read()).chamber.braziers,[]);
    await puzzle('ember-roots','gesture',{hold});
    await reload();
    await puzzle('ember-moon','gesture',{hold});
    const found=await puzzle('ember-tide','gesture',{hold});
    assert.ok(adventure(found.result).chamber.done);
    assert.ok(adventure(found.result).lens.owned);
    reward(found.before,found.result,30,20);
    assert.equal(expansionStatus(found.result).day,1,'Day 2 should require a magic-II entrance');
    await screenshot('03-chamber');
    // A shortcut to home can mark the stairs, but not move our hero or
    // use either of the two doors. Leave by touching the actual passages.
    const stood=await heroPosition();
    await journal();
    await action('walk-cauldron');
    await idleSheet();
    assert.equal(await canvas.getAttribute('data-suggestion'),'scene-exit','Remote shortcut did not point to the stairs');
    const still=await heroPosition();
    assert.ok(!still.moving&&Math.hypot(stood.x-still.x,stood.y-still.y)<1,'A home shortcut moved the hero');
    await unchangedEconomy(found.result,{sameHistory:true});
    await leave();
    await journal();
    assert.ok(await control('trail-forest').isDisabled());
    assert.match(await control('trail-forest').innerText(),/Огонь II|Телекинез II/i);
    await close();
  }
  async function skill() {
    const id=school==='tk'?'telekinesis':school;
    const before=await read();
    assert.equal(before.magic[id],1);
    assert.ok(before.inventory.dust>=1);
    await action('grimoire'); await action('grow-'+school);
    await action('trial-'+school);
    for(const choice of school==='tk'?['grip','lift','left']:['ring','dim','stop']) {
      await transaction('choice-'+choice,'FREE_TRIAL');
    }
    const raised=await transaction('buy-'+school,'FREE_BUY');
    assert.equal(raised.magic[id],2);
    assert.equal(raised.magic[school==='tk'?'fire':'telekinesis'],1);
    assert.deepEqual([raised.coins,raised.inventory.dust],[before.coins-60,before.inventory.dust-1]);
    assert.equal(expansionStatus(raised).day,2);
    await close();
  }
  async function familiar(id) {
    const state=await read();
    if (adventure(state).active===id) return;
    await action('exp-familiars');
    const activated=await transaction('exp-familiar-'+id,'EXP_FAMILIAR',undefined,id);
    assert.equal(adventure(activated).active,id);
    reward(state,activated,0,0);
    assert.deepEqual(activated.inventory,state.inventory);
    await close();
  }
  async function getResource(id) {
    const before=await read();
    await sceneTap(id);
    const now=await pending(before,'EXP_GATHER',scene,id);
    assert.ok(now.inventory[id]>(before.inventory[id]||0),id);
    assert.ok(adventure(now).nodes[id]>now.now);
    return {before,result:now};
  }
  async function forest() {
    await travel('forest');
    await checkBarriers();
    const before=await read(), root=worldPoint('root-trace');
    assert.equal(before.magic.life||0,0);
    await gesture('root-trace',{move:[{x:root.x+13,y:root.y+87}]});
    await unchangedEconomy(before,{sameHistory:true});
    const traced=await puzzle('root-trace','gesture',{move:root.trace.slice(1)});
    assert.ok(adventure(traced.result).forest.trace);
    const life=await puzzle('fawn','gesture',{hold});
    assert.equal(life.result.magic.life,1);
    assert.ok(adventure(life.result).forest.veresk);
    reward(life.before,life.result,25,15);
    await getResource('forestroot');
    await puzzle('tree-stones','gesture',{move:[worldPoint('tree-stones').drop]});
    await puzzle('tree-bramble','gesture',{hold});
    const wrong=await read();
    assert.equal(adventure(wrong).active,'kapel');
    await sceneTap('tree-roots');
    await unchangedEconomy(wrong,{sameHistory:true});
    await familiar('veresk');
    await puzzle('tree-roots');
    await reload();
    const restored=await puzzle('tree-heart','gesture',{hold});
    assert.ok(adventure(restored.result).forest.restored);
    reward(restored.before,restored.result,55,25);
    for (const id of ['pollen','treesap']) await getResource(id);
    const unlocked=await puzzle('swamp-trace');
    assert.ok(adventure(unlocked.result).forest.done);
    assert.equal(expansionStatus(unlocked.result).day,3);
    reward(unlocked.before,unlocked.result,20,10);
    await until(adventure(unlocked.result).nodes.forestroot);
    await getResource('forestroot');
    await screenshot('04-forest');
  }
  async function swamp() {
    await travel('swamp');
    await puzzle('herbalist');
    await el('#eco-modal .sheet[data-kind="exp-herbalist"]').waitFor();
    const clue=await modal.innerText();
    assert.match(clue,/в воду[\s\S]*растёт[\s\S]*взгляд[\s\S]*ночь/i,'No water reflection riddle');
    assert.doesNotMatch(clue,/лист\s*[→,›-]\s*глаз\s*[→,›-]\s*лун/i,'Herbalist gave the exact sequence');
    await close();
    let before=await read();
    assert.equal(before.magic.astral||0,0);
    await sceneTap('swamp-water');
    await unchangedEconomy(before,{sameHistory:true});
    await familiar('kapel');
    const water=await puzzle('swamp-water');
    reward(water.before,water.result,20,10);
    assert.ok(adventure(water.result).swamp.water);
    await sceneTap('swamp-roots');
    await unchangedEconomy(water.result,{sameHistory:true});
    await familiar('veresk');
    const roots=await puzzle('swamp-roots');
    reward(roots.before,roots.result,25,15);
    assert.ok(adventure(roots.result).swamp.roots);
    await checkBarriers();
    for (const id of ['marshreed','mistflower']) await getResource(id);
    const crossing=await checkFootprints();
    assert.ok(crossing.some(h=>h.scene==='swamp'&&h.x>334&&h.x<430&&h.y>542&&h.y<640),'Did not use the restored roots to cross');
    await screenshot('bridge-swamp');
    await puzzle('reflect-leaf');
    before=await read();
    await sceneTap('reflect-moon');
    const reset=await unchangedEconomy(before);
    assert.deepEqual(adventure(reset).swamp.reflections,[]);
    for (const id of ['reflect-leaf','reflect-eye','reflect-moon']) await puzzle(id);
    const preOwl=await read();
    assert.ok(adventure(preOwl).swamp.reflected);
    assert.equal(preOwl.magic.astral||0,0,'Astral granted before owl rescue');
    await reload();
    const owl=await puzzle('owl');
    assert.ok(adventure(owl.result).swamp.owl);
    assert.ok(expansionStatus(owl.result).complete);
    assert.equal(owl.result.magic.astral,1);
    reward(owl.before,owl.result,75,30);
    await getResource('astraldust');
    await familiar('owl');
    const echo=await puzzle('astral-echo','gesture',{hold});
    assert.ok(adventure(echo.result).swamp.echo);
    reward(echo.before,echo.result,0,0);
    await screenshot('05-swamp');
    await reload();
    const done=await read();
    assert.equal(done.history.filter(a=>a.type==='EXP_PUZZLE'&&a.id==='owl').length,1);
    await leave();
    await journal();
    const clues=modal.locator('details').filter({hasText:'Улики'});
    await clues.locator('summary').click();
    assert.match(await clues.innerText(),/Гильди|Печат/);
    await close();
  }
  async function stores(tab) {
    if(!await control('exp-storage').isVisible()) await action('bag');
    await action('exp-storage');
    await el('#eco-modal .sheet[data-kind="exp-storage"]').waitFor();
    if(await control('exp-chest-walk').isVisible()) {
      await action('exp-chest-walk');
      await control('exp-chest-walk').waitFor({state:'hidden'});
      await el('#eco-modal .sheet[data-kind="exp-storage"]:has([data-action^="storage-tab-"])').waitFor();
    }
    if(tab) await action('storage-tab-'+tab);
  }
  async function transfer(operation,item,qty) {
    const tab={deposit:'bag',withdraw:'chest',claim:'overflow'}[operation];
    if(!await control('store-'+operation+'-'+item).isVisible()) {
      if(await el('#eco-modal .sheet[data-kind="exp-storage"]').isVisible()) await action('storage-tab-'+tab);
      else await stores(tab);
    }
    const command=(qty==='one'?'store-':'bulk-')+operation+'-'+item;
    const before=await read();
    const s=await transaction(command,'STORE_'+operation.toUpperCase());
    assert.equal(amount(s,item),amount(before,item),'Transfer lost '+item);
    return s;
  }
  async function overflowRoute() {
    assert.ok(units((await read()).inventory)>50);
    const before=await read();
    const src='herb1', atTime=before.nodes[src]?.readyAt;
    if(atTime) await until(atTime);
    await action('bag');
    if(!await control('item-herb').isVisible()) await modal.locator('summary').filter({hasText:'Где найти'}).click();
    await action('item-herb'); await action('walk-'+src);
    await page.waitForFunction(()=>{
      const notice=document.querySelector('#eco-toast');
      return notice&&!notice.hidden&&/не хватит места|сумка полна/i.test(notice.textContent);
    });
    await unchangedEconomy(before,{sameHistory:true});
    await close();
    await garden(); await mill(); await chamber();
    let s=await read();
    assert.ok(units(s.inventory)>50);
    assert.ok(s.free.expansion.storage.overflow.seedLunarflower);
    const start=s.inventory.resin;
    const one=await transfer('deposit','resin','one');
    assert.equal(one.inventory.resin,start-1);
    assert.equal(one.free.expansion.storage.chest.resin,1);
    await action('storage-tab-chest');
    assert.ok(await control('store-withdraw-resin').isDisabled(),'Can withdraw into overfilled bag');
    await unchangedEconomy(one,{sameHistory:true});
    await close();
    const deposited=await transfer('deposit','resin','all');
    assert.equal(deposited.inventory.resin,0);
    assert.equal(deposited.free.expansion.storage.chest.resin,start);
    const withdrawn=await transfer('withdraw','resin','one');
    assert.equal(withdrawn.inventory.resin,1);
    assert.equal(withdrawn.free.expansion.storage.chest.resin,start-1);
    const picked=await transfer('claim','seedLunarflower','one');
    assert.equal(picked.inventory.seedLunarflower,1);
    assert.equal(storageStatus(picked).overflowUsed,0);
    assert.equal(storageStatus(picked).chestLimit,100);
    await screenshot('06-storage');
    await close();
    await reload();
  }
  async function go(to) {
    if(!await control('walk-'+to).isVisible()) {
      await action('homestead');
      await action(to==='bed'?'home-garden':'home-brew');
    }
    await action('walk-'+to);
  }
  async function finishBrew() {
    const before=await read();
    assert.ok(before.brewing);
    await until(before.brewing.readyAt);
    await go('cauldron');
    const s=await transaction('collect','COLLECT');
    assert.equal(s.brewing,null);
    await close();
    return s;
  }
  async function buyUpgrade(id,cost) {
    await action('homestead');
    if(id==='workshop') await action('home-brew');
    const button=control('renovate-'+id);
    assert.match(await button.innerText(),new RegExp(cost+'\\s+монет'));
    const before=await read(), s=await transaction('renovate-'+id,'ECON_BUY',undefined,id);
    reward(before,s,-cost,0);
    assert.ok(adventure(s).economy.upgrades[id]);
    assert.ok(!await button.count()||await button.isDisabled(),'Purchased upgrade still asks for money');
    return s;
  }
  async function prepEconomy() {
    const before=await read();
    // Both old timers and the accepted board order survived the excursions.
    assert.deepEqual(before.brewing,old.brewing);
    assert.deepEqual(before.crop,old.crop);
    assert.deepEqual(before.free.accepted,old.free.accepted);
    await finishBrew();
    await buyUpgrade('floor',30);
    await screenshot('06-floor');
    await close();
    await buyUpgrade('workshop',90);
    await action('exp-process');
    const prior=await read();
    const powder=await transaction('exp-process-do','ECON_PROCESS',undefined,'rootpowder');
    assert.equal(powder.inventory.rootpowder,(prior.inventory.rootpowder||0)+1);
    assert.equal(amount(powder,'forestroot'),amount(prior,'forestroot')-1);
    await close();
    await go('bed');
    const harvested=await transaction('harvest','HARVEST');
    await idleSheet();
    assert.ok(harvested.inventory.herb>=2);
    await transfer('deposit','herb','all');
    await close();

    // Potion preparation at home draws directly from the chest.
    for (const [recipe,result] of [['R','restorative'],['M','marshdraught']]) {
      await go('cauldron');
      await action('formula-'+recipe);
      const start=await read();
      assert.equal(start.inventory.herb,0,'Test must use the chest, not bypass it with bag herbs');
      const made=await transaction('cook-'+recipe,'FREE_BREW');
      assert.equal(made.brewing.product,result);
      assert.equal(adventure(made).storage.chest.herb||0,(adventure(start).storage.chest.herb||0)-1);
      await close();
      const finished=await finishBrew();
      assert.equal(finished.inventory[result],(start.inventory[result]||0)+1);
    }
    await reload();
  }
  async function demoPremium() {
    for(const [id,price] of [['salamander',500],['griffin',1500],['dragon',3000]]) {
      await action('premium');
      await action('shop-familiars');
      await action('exp-offer-'+id);
      const text=(await modal.innerText()).replace(/[\s\u00a0]/g,' ');
      assert.ok(text.includes(String(price)) || text.includes(String(price).replace(/(\d)(?=(\d{3})+$)/g,'$1 ')),text);
      assert.match(text,/платёж не создаётся|настоящих платежей/i);
      assert.match(await control('exp-offer-buy').innerText(),/0 ₽/);
      const before=await read(), licensed=await transaction('exp-offer-buy','PET_DEMO',undefined,id);
      reward(before,licensed,0,0);
      assert.deepEqual(licensed.inventory,before.inventory);
      assert.ok(adventure(licensed).pets.licensed[id]);
      assert.equal(await control('exp-offer-buy').count(),0);
      await close();
    }
    const free=await read();
    assert.equal(adventure(free).active,'owl','Licensing silently replaced the active familiar');
    await familiar('salamander');
    assert.equal(adventure(await read()).active,'salamander');
    await reload();
    await familiar('owl');
  }

  try {
    await preserveOld();
    if(overflow) await overflowRoute();
    else {
      if(width===390) await testLock();
      await garden(); await mill(); await chamber();
      await skill(); await forest(); await swamp();
      const completedFree = await read();
      assert.ok(expansionStatus(completedFree).complete);
      assert.ok(!completedFree.history.some(a=>a.type.startsWith('PET_')||['STORE_EXPAND','ECON_PREMIUM','FREE_PREMIUM'].includes(a.type)),
        'The minimum free route used a premium or paid shortcut');
      await prepEconomy();
      if(width===390) await demoPremium();
    }
    const state=await read();
    assert.equal(state.history.filter(a=>a.type==='EXPANSION_START').length,1);
    for(const [location,id] of (overflow?[]:[['forest','fawn'],['forest','tree-heart'],['forest','swamp-trace'],['swamp','owl']])) {
      assert.equal(state.history.filter(a=>a.type==='EXP_PUZZLE'&&a.target===location&&a.id===id).length,1);
    }
    const pointer = mobile?'touch':'mouse';
    await recordPhysical();
    for (const id of overflow?['garden','mill','chamber']:['garden','mill','chamber','forest','swamp']) {
      assert.ok(pointers[id+':'+pointer+':pointerdown']>0,'No trusted physical pointer in '+id);
    }
    await page.goto(origin+'/trial7.html');
    await page.waitForURL(origin+'/?journey=trial7');
    await canvas.waitFor();
    assert.deepEqual(durable(await read()),durable(state));
    await protectedStorage();
    assert.deepEqual(errors,[]);
    console.log('PASS',prefix,hero,pointer,school,state.history.length+' events,',Date.now()-began+' ms scripted,',skipped+' ms idle skipped');
  } catch(e) {
    if(shots) await page.screenshot({path:path.join(shots,prefix+'-failure.png')}).catch(()=>{});
    if(shots) await fs.writeFile(path.join(shots,prefix+'-save-on-failure.json'),JSON.stringify(await read().catch(()=>null),null,2));
    console.error('FAIL',prefix,scene,at,errors,e.message,await el('body').innerText().catch(()=>''));
    throw e;
  } finally { await context.close(); }
}

await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
  const runs=mode==='overflow'?[]:sizes.map(args=>play(browser,origin,args));
  if(mode!=='route'&&sizes.some(([w])=>w===390)) runs.push(play(browser,origin,[390,844,'witch','tk'],true));
  const results=await Promise.allSettled(runs);
  for(const r of results) if(r.status==='rejected') { console.error(r.reason); process.exitCode=1; }
} finally { await browser?.close(); server.close(); }
