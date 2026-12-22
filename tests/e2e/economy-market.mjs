/**
 * Isolated / entry, actual Trial 7 saves from before the catalogue update.
 * No game hooks: use the same rendered UI, ledger and map as the player.
 * After building and trimming as in economy-days.mjs, run:
 *   ECONOMY_SCREENSHOTS=/tmp/market node tests/e2e/economy-market.mjs
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { watchPhysicalWorld, physicalWalk } from './economy-walk.mjs';

const dist = path.resolve(process.env.ECONOMY_DIST || 'dist-economy-preview');
const shots = process.env.ECONOMY_SCREENSHOTS;
const fixture = file => fs.readFile(new URL('../fixtures/'+file,import.meta.url),'utf8').then(JSON.parse);
const root = 'koldovstvo.economy.alpha.v1', saveKey = root+'.trial7';
const witch = (await fixture('economy-v06-baseline-49f7b19.json')).routes.witch;
const warlock = { [saveKey]:JSON.stringify(await fixture('economy-estate-6a6898e.json')) };
const routes = [[320,568,witch],[320,568,warlock],[360,640,warlock],[390,844,witch],[390,844,warlock],
  [1280,800,witch],[1280,800,warlock]]
  .filter(([w]) => !process.env.ECONOMY_VIEWPORTS || process.env.ECONOMY_VIEWPORTS.split(',').includes(String(w)));
assert.ok(routes.length);
if (shots) await fs.mkdir(shots,{recursive:true});
const types = { '.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.webp':'image/webp',
  '.png':'image/png','.jpg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2','.ico':'image/x-icon',
  '.svg':'image/svg+xml','.json':'application/json','.mp3':'audio/mpeg','.ogg':'audio/ogg' };
const server = createServer(async(req,res)=>{
  try {
    const url = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file = path.resolve(dist,url==='/'?'index.html':'.'+url);
    if(path.relative(dist,file).startsWith('..'))throw Error('Forbidden path');
    const data = await fs.readFile(file);
    res.writeHead(200,{ 'Content-Type':types[path.extname(file)] || 'application/octet-stream',
      'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:" }).end(data);
  } catch { res.writeHead(404).end('Not found'); }
});

// Observe only actual drawing on the map. A bird should be above its own
// shadow, flap its wings independently of the hero, and move with the mage.
function watchFlight() {
  const view = window.flightProbe = { samples:[] };
  const ctx=CanvasRenderingContext2D.prototype, draw=ctx.drawImage, ellipse=ctx.ellipse;
  let shadows=[], wings=[], matrix;
  ctx.ellipse=function(x,y,rx,ry,...args){
    if(this.canvas.parentElement?.id==='eco-world' && ry<=12 && rx>ry*1.6){
      const t=this.getTransform();
      shadows.push({x:t.a*x+t.c*y+t.e,y:t.b*x+t.d*y+t.f});
    }
    return ellipse.call(this,x,y,rx,ry,...args);
  };
  ctx.drawImage=function(image,...args){
    draw.call(this,image,...args);
    if(this.canvas.parentElement?.id!=='eco-world')return;
    if(image instanceof HTMLCanvasElement && image.width>=720 && args.length===2){
      matrix=this.getTransform(); shadows=[]; wings=[]; return;
    }
    if(!matrix || !image.src?.endsWith('/owl-flight.webp'))return;
    const t=this.getTransform(), m=matrix;
    if(args[0]===128){wings.push(t.b/m.d);return;}
    if(args[0]!==0)return;
    const shadow=shadows.findLast(p=>Math.abs(p.x-t.e)<30*m.a&&p.y>t.f);
    const rect=this.canvas.getBoundingClientRect();
    view.samples.push({x:(t.e-m.e)/m.a,y:(t.f-m.f)/m.d,lift:shadow?(shadow.y-t.f)/m.d:null,
      screenX:rect.left+t.e*rect.width/this.canvas.width,screenY:rect.top+t.f*rect.height/this.canvas.height,wings});
    if(view.samples.length>600)view.samples.shift();
  };
}

async function play(browser,origin,[width,height,seed]) {
  const early=seed===witch, mobile=width<600, reduced=width===390;
  const old=JSON.parse(seed[saveKey]), prefix=width+'-'+old.hero;
  const guards={[root]:'legacy-untouched',[root+'.trial6']:'trial6-untouched'};
  const storage=Object.entries({...seed,...guards}).map(([name,value])=>({name,value}));
  // The player's default ignores the system; «Как на устройстве» follows reducedMotion.
  storage.push({name:'koldovstvo.economy.motion',value:'auto'});
  const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'ru-RU',
    reducedMotion:reduced?'reduce':'no-preference',storageState:{cookies:[],origins:[{origin,localStorage:storage}]}});
  const errors=[];
  // No billing endpoint, real checkout, external origin or POST is permitted.
  await context.route('**/*',async route=>{
    const req=route.request();
    if(new URL(req.url()).origin!==origin||req.method()!=='GET'){
      errors.push(req.method()+' '+req.url());return route.abort();
    }
    await route.continue();
  });
  const page=await context.newPage();
  page.setDefaultTimeout(15000);
  await page.clock.install({time:new Date(old.now)});
  if(!early)await page.addInitScript(watchFlight);
  await page.addInitScript(watchPhysicalWorld);
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  page.on('popup',()=>errors.push('Unexpected popup'));
  const el=sel=>page.locator(sel), sheet=el('#eco-modal .sheet:visible');
  const control=name=>el('[data-action="'+name+'"]:visible').last();
  const project=id=>sheet.locator('[data-project="'+id+'"]');
  const read=()=>page.evaluate(k=>JSON.parse(localStorage[k]),saveKey);
  const walk=physicalWalk(page,{read,mobile});
  let at='/';
  const press=async name=>{
    at=name;
    if(process.env.ECONOMY_TRACE)console.log(prefix,'press',name);
    if(mobile)await control(name).tap();else await control(name).click();
  };
  const tap=async(x,y)=>mobile?page.touchscreen.tap(x,y):page.mouse.click(x,y);
  const close=async()=>{await press('close');await el('#eco-modal').waitFor({state:'hidden'});};
  const snap=async(name,kind)=>{
    await page.waitForTimeout(240);
    if(shots)await page.screenshot({path:path.join(shots,prefix+'-'+name+'.png')});
    assert.equal(await sheet.count(),kind?1:0,name+' stacked panels');
    if(kind)assert.equal(await sheet.getAttribute('data-kind'),kind);
    const issues=await page.evaluate(()=>{
      const bad=[], app=document.querySelector('#eco-app').getBoundingClientRect();
      if(document.querySelector('vite-error-overlay, nextjs-portal'))bad.push('Framework error');
      if(document.documentElement.scrollWidth>innerWidth+1)bad.push('Viewport overflow');
      if(/\[object Object\]|undefined|NaN/.test(document.body.innerText))bad.push('Unresolved placeholder');
      for(const b of document.querySelectorAll('.sheet button,.sheet [data-project],#eco-hud button')){
        const r=b.getBoundingClientRect();
        if(!r.width||!r.height||getComputedStyle(b).visibility==='hidden')continue;
        if(r.left<app.left-2||r.right>app.right+2||b.id!=='eco-profile'&&b.scrollWidth>b.clientWidth+3)
          bad.push('Clipped '+(b.dataset.action||b.dataset.project||b.id)+' '+b.scrollWidth+'/'+b.clientWidth);
      }
      for(const im of document.images)if(im.getBoundingClientRect().width&&im.complete&&!im.naturalWidth)bad.push('Missing: '+im.src);
      return bad;
    });
    assert.deepEqual(issues,[],name);
    assert.deepEqual(errors,[],name);
  };
  const open=async()=>{
    at='load root';
    await page.goto(origin+'/');
    await el('#eco-app[data-journey="trial7"] #eco-world canvas').waitFor();
    assert.equal(page.url(),origin+'/');
    assert.match(await page.title(),/^Колдовство$/);
    assert.equal(await control('start-story').count(),0);
    const save=await read();
    for(const k of ['hero','orders','xp','inventory','magic','brewing','crop'])assert.deepEqual(save[k],old[k],k);
    assert.deepEqual(save.free.accepted,old.free.accepted);
    assert.deepEqual(save.history.slice(0,old.history.length),old.history);
    const other=await page.evaluate(key=>Object.fromEntries(Object.entries(localStorage).filter(([id])=>
      id===key||id.startsWith(key+'.trial')&&id!==key+'.trial7')),root);
    assert.deepEqual(other,guards,'Wrote to a different profile');
    return save;
  };
  const buy=async(id,gain,doubleTap=false)=>{
    const before=await read(), button=control('bank-'+id);
    await button.scrollIntoViewIfNeeded();
    await press('bank-'+id);
    if(doubleTap){
      const r=await button.boundingBox();
      await tap(r.x+r.width/2,r.y+r.height/2);
    }
    const after=await read();
    assert.deepEqual(after.history.slice(before.history.length).map(e=>[e.type,e.id]),[['ECON_BANK',id]]);
    assert.equal(after.sapphires,before.sapphires+gain);
    assert.equal(after.coins,before.coins);
    assert.deepEqual(after.free,before.free,'Bank affected progress');
    const balance=String(after.sapphires);
    for(const sel of ['[data-bank-balance]','#eco-gems']){
      assert.ok((await el(sel).innerText()).replace(/\s/g,'').includes(balance),'Stale balance: '+sel);
    }
    assert.ok((await el('[data-bank-status]').innerText()).replace(/\s/g,'').includes(String(gain)));
    return after;
  };
  const familiarShop=async()=>{
    const before=await read();
    const tab=control('shop-familiars'), box=await tab.boundingBox();
    assert.ok(box.y>=0&&box.y+box.height<height&&box.height>=44,'Shop entry below the fold');
    await press('shop-familiars');
    await snap('familiars','premium');
    const offers=[['salamander',500,2,'15%'],['griffin',1500,3,'четвёртый'],['dragon',3000,3,'20%']];
    for(const [id,price,chapter,benefit] of offers){
      assert.equal(await tab.getAttribute('aria-pressed'),'true');
      const card=control('exp-offer-'+id);
      assert.ok(await card.locator('img').evaluate(i=>i.complete&&i.naturalWidth>0));
      const text=(await card.innerText()).replace(/\s/g,'');
      assert.ok(text.includes(price+'₽')&&text.includes('втесте0₽')&&text.includes(benefit),text);
      if(early)assert.ok(text.includes('Откроетсявглаве'+chapter),text);
      await press('exp-offer-'+id);
      assert.equal(await sheet.getAttribute('data-kind'),'exp-offer');
      assert.equal(await control('exp-offer-buy').isDisabled(),early);
      assert.match(await control('exp-offer-buy').innerText(),/0 ₽/);
      if(!early){
        await press('exp-offer-buy');
        assert.equal(await control('exp-offer-buy').count(),0);
      }
      await press('premium');
      assert.equal(await tab.getAttribute('aria-pressed'),'true','Offer return lost shop section');
      if(!early){
        const catalog=sheet.locator('.catalog-stock [data-action="exp-offer-'+id+'"]');
        const acquired=sheet.locator('.catalog-owned [data-action="exp-offer-'+id+'"]');
        assert.equal(await catalog.count(),0,'Purchased familiar still for sale');
        assert.match(await acquired.textContent(),/В коллекции/);
      }
    }
    const after=await read();
    assert.deepEqual(after.history.slice(before.history.length).map(e=>[e.type,e.id]),
      early?[]:offers.map(([id])=>['PET_DEMO',id]));
    for(const k of ['coins','sapphires','xp','inventory'])assert.deepEqual(after[k],before[k],k);
    assert.equal(after.free.expansion.active,before.free.expansion.active);
    await press('shop-bank');
  };
  const catalogue=async()=>{
    await press('homestead');
    await snap('house','homestead');
    for(const id of ['floor','gemfloor','window','gemwindow','roof','gemroof','bag','enchantedhearth'])
      assert.equal(await project(id).count(),1,id);
    const order=await sheet.locator('[data-project]').evaluateAll(rows=>rows.map(r=>r.dataset.project));
    assert.equal(order.indexOf('floor')+1,order.indexOf('gemfloor'),'Sapphire finish separated from its ordinary floor');
    assert.match(await project('gemfloor').innerText(),/50/);
    assert.match(await project('gemfloor').innerText(),/пол/iu);
    assert.equal(await control('gild-gemfloor').count(),0,'Base repair can be bypassed');
    const roadmap=sheet.locator('[data-roadmap]').first();
    const reveal=roadmap.locator('summary');
    if(mobile)await reveal.tap();else await reveal.click();
    assert.match(await roadmap.innerText(),/разработк/i);
    await snap('future','homestead');
    await press('home-brew');
    assert.match(await project('spoon').innerText(),/100/);
    await snap('brew','homestead');
    await press('home-garden');
    for(const id of ['knife','tray','greenhouse','gemglass'])assert.equal(await project(id).count(),1,id);
    if(early){
      assert.match(await project('greenhouse').innerText(),/глав|день/iu);
      assert.equal(await control('renovate-greenhouse').count(),0);
      assert.equal(await control('gild-tray').count(),0);
    }
    await project('greenhouse').scrollIntoViewIfNeeded();
    await snap('garden','homestead');
    await press('home-magic'); await snap('magic','homestead');
    await press('home-house');
  };
  const flight=async()=>{
    await page.waitForFunction(()=>window.flightProbe.samples.length>0);
    await snap('owl');
    const bird=await page.evaluate(()=>window.flightProbe.samples.at(-1));
    await tap(bird.screenX,bird.screenY);
    await el('.sheet[data-kind="exp-familiars"]').waitFor();
    assert.match(await sheet.innerText(),/Лунная сова/);
    await close();
    await press('book');await press('trail-mill');
    await walk.approach('mill');
    await page.waitForFunction(y=>window.flightProbe.samples.some(p=>Math.abs(p.y-y)>300),bird.y);
    const samples=await page.evaluate(()=>window.flightProbe.samples);
    const valid=samples.filter(p=>p.lift!==null && p.wings.length===2);
    assert.ok(valid.length>3,'No shadow and paired wings');
    const minLift=Math.min(...valid.map(p=>p.lift));
    assert.ok(minLift>55,'Owl close to ground: '+minLift);
    const wing=valid.map(p=>p.wings[0]);
    const change=Math.max(...wing)-Math.min(...wing);
    if(!reduced)assert.ok(change>.01,'No wing motion: '+change);
    console.log(prefix,'flight frames',valid.length,'min lift',Math.round(minLift),'wing range',change.toFixed(3));
  };
  try {
    const initial=await open();
    assert.equal(initial.sapphires,old.sapphires);
    assert.equal(initial.coins,old.coins);
    await catalogue();
    await press('bank');
    await snap('bank','premium');
    assert.match(await sheet.innerText(),/тест/iu);
    for(const id of ['50','100','250','500','1000'])assert.ok(await control('bank-'+id).isVisible());
    await familiarShop();
    await buy('50',50,true);
    await snap('credited','premium');
    // Wait for accidental double-tap suppression to expire, then repeat deliberately.
    await page.waitForTimeout(750);
    const second=await buy('50',50);
    await press('bank-back');
    await snap('return','homestead');
    assert.equal(await control('gild-gemfloor').count(),0,'Credits bypassed base floor');
    if(early){
      await press('home-garden');
      assert.equal(await control('gild-tray').count(),0,'Credits bypassed chapter condition');
      await press('gild-knife');await press('cancel-project');
      assert.equal((await read()).sapphires,second.sapphires);
      await press('gild-knife');await press('confirm-knife');
      assert.ok((await read()).free.premium.knife);
    }else{
      await press('renovate-floor');
      assert.ok((await read()).free.expansion.economy.upgrades.floor);
      await press('gild-gemfloor');await snap('finish','homestead');
      await press('confirm-gemfloor');
      assert.ok((await read()).free.expansion.economy.upgrades.gemfloor);
    }
    await close();
    const spent=await open();
    assert.equal(spent.sapphires,old.sapphires+50);
    assert.equal(spent.coins,old.coins-(early?0:30));
    assert.equal(spent.history.filter(e=>e.type==='ECON_BANK').length,2);
    await press('premium');await buy('250',275);
    await close();
    const end=await open();
    assert.equal(end.sapphires,old.sapphires+325);
    assert.deepEqual(end.history.filter(e=>e.type==='ECON_BANK').map(e=>e.id),['50','50','250']);
    await press('exp-familiars');await press('premium');
    assert.equal(await control('shop-familiars').getAttribute('aria-pressed'),'true');
    if(!early){
      const summary=sheet.locator('[data-owned-scope="shop-pets"] summary');
      if(mobile)await summary.tap();else await summary.click();
    }
    for(const id of ['salamander','griffin','dragon']){
      const card=control('exp-offer-'+id);
      assert.match(await card.innerText(),early?/Откроется в главе/:/В коллекции/);
    }
    await press('shop-upgrades');
    if(await sheet.locator('.catalog-owned [data-action="project-gemfloor"]').count()){
      const summary=sheet.locator('[data-owned-scope="shop-upgrades"] summary');
      if(mobile)await summary.tap();else await summary.click();
    }
    if(early){
      assert.equal(await control('project-gemfloor').count(),0,'An unowned ruble alternative was duplicated in the sapphire shop');
      await press('shop-rubles');
      assert.ok(await control('ruble-open-floor').isVisible());
      await press('ruble-open-floor');
      assert.ok(await control('ruble-buy').isDisabled(),'The premium floor bypassed ordinary repair');
    }else{
      await press('project-gemfloor');
      assert.equal(await project('gemfloor').evaluate(b=>b.classList.contains('is-selected')),true);
    }
    await close();
    if(!early)await flight();
    assert.deepEqual(errors,[]);
    console.log('PASS',prefix,old.history.length,'→',end.history.length,'sapphires',old.sapphires,'→',end.sapphires);
  } catch(e) {
    if(shots)await page.screenshot({path:path.join(shots,prefix+'-failure.png')}).catch(()=>{});
    console.error('FAIL',prefix,at,errors,e.message,await el('body').innerText().catch(()=>''));
    throw e;
  } finally {await context.close();}
}

await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
  for(const size of routes)await play(browser,origin,size);
} finally {await browser?.close();await new Promise(r=>server.close(r));}
