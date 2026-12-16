/**
 * Regression for the live / entry, on the same Trial 7 profile. The fixture
 * was recorded in Chromium against 6a6898e after the third chapter and
 * regional sales, before any home repairs. No game hooks or fixture edits.
 * Only calendar days, brewing, building and crop waits use an advanced clock.
 *
 * Build and trim as for economy-days.mjs, then:
 *   ECONOMY_SCREENSHOTS=/tmp/estate node tests/e2e/economy-estate.mjs
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';
import { watchPhysicalWorld, physicalWalk } from './economy-walk.mjs';

const dist = path.resolve(process.env.ECONOMY_DIST ?? fileURLToPath(new URL('../../dist-economy-preview/', import.meta.url)));
const shots = process.env.ECONOMY_SCREENSHOTS;
const sizes = [[360,640],[390,844],[1280,800]]
  .filter(([w]) => !process.env.ECONOMY_VIEWPORTS || process.env.ECONOMY_VIEWPORTS.split(',').includes(String(w)));
const previous = JSON.parse(await fs.readFile(new URL('../fixtures/economy-estate-6a6898e.json', import.meta.url), 'utf8'));
const root = 'koldovstvo.economy.alpha.v1', saveKey = root+'.trial7';
const types = { '.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.webp':'image/webp',
  '.png':'image/png','.jpeg':'image/jpeg','.jpg':'image/jpeg','.woff':'font/woff','.woff2':'font/woff2',
  '.ico':'image/x-icon','.svg':'image/svg+xml','.json':'application/json','.mp3':'audio/mpeg','.ogg':'audio/ogg' };
assert.ok(sizes.length, 'No matching viewports');
if (shots) await fs.mkdir(shots,{recursive:true});
const server = createServer(async (req,res)=>{
  try {
    const url = decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file = path.resolve(dist,url==='/'?'index.html':'.'+url);
    if (path.relative(dist,file).startsWith('..')) throw Error('Forbidden path');
    const data = await fs.readFile(file);
    res.writeHead(200,{ 'Content-Type':types[path.extname(file)] || 'application/octet-stream',
      'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:" }).end(data);
  } catch { res.writeHead(404).end('Not found'); }
});

// Observe the composited map rather than checking UI text alone. The room
// camera remains still; collect samples in world space, not CSS coordinates.
function watchMap() {
  const view = window.estateProbe = { points:[], samples:{} };
  const ctx=CanvasRenderingContext2D.prototype, draw=ctx.drawImage;
  ctx.drawImage=function(image,...args){
    draw.call(this,image,...args);
    if (this.canvas.parentElement?.id!=='eco-world') return;
    if (image instanceof HTMLCanvasElement && image.width>=720) view.matrix=this.getTransform();
    const src=image.src||'';
    const m=view.matrix;
    if(!m) return;
    if (/\/(hero|warlock)_(side|up|down|walk)/.test(src) && args.length>=4) {
      const t=this.getTransform(), x=(t.e-m.e)/m.a, y=(t.f-m.f)/m.d;
      const last=view.points.at(-1);
      if(!last||Math.hypot(last.x-x,last.y-y)>1) view.points.push({x,y});
    }
  };
  view.diff=(key,regions)=>{
    const c=document.querySelector('#eco-world canvas'), m=view.matrix;
    return regions.map(([x,y,w,h],i)=>{
      const pixels=c.getContext('2d').getImageData(Math.round(x*m.a+m.e),Math.round(y*m.d+m.f),
        Math.round(w*m.a),Math.round(h*m.d)).data;
      const saved=view.samples[key+i];
      view.samples[key+i]=pixels;
      if(!saved) return 0;
      let changed=0;
      for(let j=0;j<pixels.length;j+=4) {
        if(Math.max(...[0,1,2].map(k=>Math.abs(pixels[j+k]-saved[j+k])))>=15) changed++;
      }
      return Math.round(1000*changed*4/pixels.length)/10;
    });
  };
}

const economy=s=>s.free.expansion.economy;
const plot=s=>economy(s).plots.greenhouse;
const durable=({now,gathered,...s})=>s;
async function play(browser,origin,[width,height]){
  const mobile=width<600, errors=[];
  const storage={[saveKey]:JSON.stringify(previous),[root]:'untouched',[root+'.trial6']:'untouched'};
  const context=await browser.newContext({viewport:{width,height},hasTouch:mobile,isMobile:mobile,locale:'ru-RU',
    storageState:{cookies:[],origins:[{origin,localStorage:Object.entries(storage).map(([name,value])=>({name,value}))}]}});
  const page=await context.newPage();
  let at='boot';
  page.setDefaultTimeout(25000);
  await page.addInitScript(watchMap);
  await page.addInitScript(watchPhysicalWorld);
  await page.clock.install({ time:new Date(previous.now) });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{ if(e.type()==='error')errors.push(e.text()); });
  page.on('request',req=>{ if(new URL(req.url()).origin!==origin||req.method()!=='GET')errors.push(req.method()+' '+req.url()); });
  page.on('response',res=>{if(res.status()>=400)errors.push(res.status()+' '+res.url());});
  const el=selector=>page.locator(selector);
  const control=name=>el('[data-action="'+name+'"]:visible').last();
  const modal=el('#eco-modal'), panel=el('#eco-modal .sheet:visible');
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),saveKey);
  const walk=physicalWalk(page,{read,mobile});
  const action=async name=>{
    at=name;
    if(process.env.ECONOMY_TRACE)console.log(width,name);
    if(mobile)await control(name).tap();else await control(name).click();
    if(name.startsWith('walk-'))await walk.interact(name.slice(5));
  };
  const close=async()=>{
    if(await control('close').isVisible())await action('close');
    await modal.waitFor({state:'hidden'});
  };
  const advance=async deadline=>{
    if(await page.evaluate(()=>Date.now())<deadline)await page.clock.setSystemTime(deadline+200);
    await page.waitForTimeout(750);
  };
  const shot=async(name,kind=null)=>{
    await page.waitForTimeout(240);
    if(shots)await page.screenshot({path:path.join(shots,width+'-'+name+'.png')});
    assert.equal(await panel.count(),kind?1:0,name+' stacked panels');
    if(kind)assert.equal(await panel.getAttribute('data-kind'),kind);
    const issues=await page.evaluate(()=>{
      const bad=[], app=document.querySelector('#eco-app').getBoundingClientRect();
      if(document.querySelector('vite-error-overlay, nextjs-portal'))bad.push('Framework error');
      if(document.documentElement.scrollWidth>innerWidth+1)bad.push('Overflow');
      if(/\[object Object\]|undefined|NaN/.test(document.body.innerText))bad.push('Unresolved placeholder');
      for(const b of document.querySelectorAll('.sheet button,#eco-hud button')){
        const r=b.getBoundingClientRect();
        if(!r.width||!r.height||getComputedStyle(b).visibility==='hidden')continue;
        if(r.left<app.left-2||r.right>app.right+2||b.id!=='eco-profile'&&b.scrollWidth>b.clientWidth+3)
          bad.push('Clipped: '+(b.innerText||b.id));
      }
      for(const im of document.images)if(im.getBoundingClientRect().width&&im.complete&&!im.naturalWidth)bad.push('Missing: '+im.src);
      return bad;
    });
    assert.deepEqual(issues,[],name);
    assert.deepEqual(errors,[],name);
  };
  const transaction=async(name,type,id,target)=>{
    const before=await read();
    await action(name);
    await page.waitForFunction(([k,n])=>JSON.parse(localStorage.getItem(k)).history.length>n,[saveKey,before.history.length]);
    const now=await read(), additions=now.history.slice(before.history.length);
    assert.deepEqual(additions.map(a=>a.type),[type],name);
    if(id)assert.equal(additions[0].id,id,name);
    if(target)assert.equal(additions[0].target,target,name);
    return now;
  };
  const open=async(url='/')=>{
    at=url;
    const before=page.url()==='about:blank'?previous:await read();
    await page.goto(origin+url);
    await el('#eco-app[data-journey="trial7"] #eco-world canvas').waitFor();
    await page.waitForFunction(()=>window.estateProbe.points.length>0);
    assert.match(await page.title(),/Колдовство.*Тестовая игра/);
    assert.deepEqual(durable(await read()),durable(before),'Save replay changed state');
    assert.deepEqual(await page.evaluate(k=>[localStorage[k],localStorage[k+'.trial6'],
      Object.keys(localStorage).some(id=>/\.trial(8|9|1\d)$/.test(id))],root),['untouched','untouched',false]);
  };
  const catalogue=async(category='house')=>{
    await action('homestead');
    if(category!=='house')await action('home-'+category);
  };
  const preview=async id=>{
    const row=el('[data-project="'+id+'"]');
    if(await row.locator('.estate-compare').count()===0)await action('preview-'+id);
    await page.waitForFunction(id=>{
      const comparison=document.querySelector('[data-project="'+id+'"] .estate-compare');
      if(comparison?.textContent.includes('недоступен'))throw Error('Missing estate preview: '+id);
      const canvases=comparison?.querySelectorAll('canvas')||[];
      if(canvases.length!==2)return false;
      const [a,b]=[...canvases].map(c=>c.getContext('2d').getImageData(0,0,c.width,c.height).data);
      let changed=0;
      for(let i=0;i<a.length;i+=4)if(a[i+3]&&b[i+3]&&Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>10)changed++;
      return changed>100;
    },id);
  };
  const buy=async(id,cost,location)=>{
    const before=await read();
    if(location){
      await action('renovate-'+id);
      assert.equal(await panel.getAttribute('data-kind'),'homestead');
      assert.deepEqual((await read()).history,before.history);
    }
    const s=await transaction(location?'exp-plot-'+location:'renovate-'+id,'ECON_BUY',id,location);
    assert.equal(s.coins,before.coins-cost);
    assert.equal(s.sapphires,before.sapphires);
    assert.ok(economy(s).upgrades[id]);
    assert.equal(await control('renovate-'+id).count(),0);
    return s;
  };
  const charm=async(id,cost)=>{
    const before=await read();
    await action('gild-'+id);
    await preview(id);
    assert.equal(await panel.getAttribute('data-kind'),'homestead');
    assert.equal((await read()).sapphires,before.sapphires);
    await shot('confirm-'+id,'homestead');
    const s=await transaction('confirm-'+id,'ECON_PREMIUM',id);
    assert.equal(s.sapphires,before.sapphires-cost);
    assert.equal(s.coins,before.coins);
    assert.equal(economy(s).upgrades[id],true);
    assert.equal(await control('confirm-'+id).count(),0);
    return s;
  };
  async function gift(){
    const before=await read();
    await action('premium');
    assert.match(await control('estate-gift').innerText(),/550/);
    await control('estate-gift').scrollIntoViewIfNeeded();
    await shot('trial-credit','premium');
    const s=await transaction('estate-gift','ECON_TRIAL_GIFT','estate');
    assert.equal(s.sapphires,before.sapphires+550);
    assert.equal(s.coins,before.coins);
    assert.equal(await control('estate-gift').count(),0);
    await close();
    await open('/?journey=trial7');
    await action('premium');
    assert.equal(await control('estate-gift').count(),0,'Claim can be repeated after reload');
    await close();
  }
  async function earn(){
    const days=[4,6,8,10,12,15,20];
    for(const [i,n] of days.entries()){
      if(i)await page.clock.setSystemTime(previous.now+i*86400000);
      const before=await read();
      await action('menu');await action('daily');
      const s=await transaction('daily-claim','DAILY');
      assert.equal(s.sapphires,before.sapphires+n);
      assert.ok(await control('daily-claim').isDisabled());
      await close();
    }
    assert.equal((await read()).sapphires,previous.sapphires+75);
  }
  async function brew(kind,time){
    await catalogue('brew');await action('walk-cauldron');
    await action('formula-'+kind);
    const s=await transaction('cook-'+kind,'FREE_BREW');
    assert.equal(s.brewing.readyAt-s.brewing.startedAt,time);
    await close();
    await advance(s.brewing.readyAt);
    await action('walk-cauldron'); await transaction('collect','COLLECT'); await close();
  }
  const diff=(name,boxes)=>page.evaluate(([k,regions])=>window.estateProbe.diff(k,regions),[name,boxes]);
  // The left and lower strips lie entirely OUTSIDE the old translucent patch.
  // Don't sample the cat, flame, moving hero, or speech bubble for coverage.
  const room=()=>diff('room',[[665,5008,135,80],[745,5270,292,21],[828,5012,156,62],[955,5108,28,84],[1033,4888,82,72]]);
  const roomCheck=(d,label)=>{
    // The sapphire tier keeps the wood but adds a blue edge and a central medallion.
    const areas=label==='Floor'?d.slice(0,3):d.slice(1,4);
    assert.ok(areas.every(n=>n>20),label+' not visible in targeted areas: '+d);
    assert.ok(d[4]<5,label+' changed untouched window: '+d);
  };
  async function house(){
    await open();
    await shot('01-old-save');
    await room();
    await catalogue();
    assert.equal(await control('gild-gemfloor').count(),0);
    await preview('floor');
    await shot('02-floor-preview','homestead');
    const s=await buy('floor',30);
    assert.deepEqual(economy(s).upgrades,{floor:true});
    await preview('floor');await shot('03-floor-purchase','homestead');
    await close();
    await shot('04-repaired');
    const boards=await room();
    roomCheck(boards,'Floor');
    await brew('P',57000);
    await open();
    if(width===390)await earn();else await gift();
    await room(); // the cauldron route moved the familiar; refresh at spawn
    await catalogue();
    await action('project-gemfloor');
    await preview('gemfloor');
    const balanceBeforeCancel=(await read()).sapphires;
    await action('gild-gemfloor');await action('cancel-project');
    assert.equal((await read()).sapphires,balanceBeforeCancel);
    await charm('gemfloor',50);
    await close();
    await shot('05-inlaid');
    const inlaid=await room();
    roomCheck(inlaid,'Lunar parquet');
    await brew('A',54000);
    await open();
    await shot('06-after-reload');
    if(width===390)await gift();
    else {
      const pane=()=>diff('pane',[[1037,4885,57,68],[780,5270,230,18]]);
      const paneCheck=async label=>{
        const [window,floor]=await pane();
        console.log(width,label,'changed pixels % in pane, floor',window,floor);
        assert.ok(window>20&&floor<5,label+' should change the window only');
      };
      await pane();
      await catalogue();await buy('window',45);
      await close();await shot('07-window');await paneCheck('Window');
      await catalogue();await charm('gemwindow',100);
      await close();await shot('07-stained-glass');await paneCheck('Stained glass');
      await catalogue();
      const roof=await buy('roof',75);
      assert.equal(economy(roof).upgrades.roof,roof.now+30000);
      assert.equal(await control('gild-gemroof').count(),0);
      await advance(economy(roof).upgrades.roof);
      await charm('gemroof',150);
      await close();
    }
    console.log(width,'Changed pixels % in floor strips, window (last)',boards,inlaid);
  }
  async function tapGlass(){
    const p=await page.evaluate(()=>{
      const view=window.estateProbe, c=document.querySelector('#eco-world canvas'), r=c.getBoundingClientRect(), m=view.matrix;
      const x=Math.round(r.x+(1768*m.a+m.e)*r.width/c.width);
      const y=Math.round(r.y+(4688*m.d+m.f)*r.height/c.height);
      return {x,y,visible:document.elementFromPoint(x,y)===c};
    });
    assert.ok(p.visible,'A HUD control obscured the greenhouse');
    if(mobile)await page.touchscreen.tap(p.x,p.y);else await page.mouse.click(p.x,p.y);
    await el('#eco-modal .sheet[data-kind="exp-bed"]').waitFor();
    assert.match(await panel.innerText(),/Теплица/);
  }
  async function garden(){
    await catalogue('garden');
    await shot('08-garden','homestead');
    assert.equal(await control('renovate-greenhouse').count(),0);
    await buy('bed2',70,'plot1');
    assert.equal(await control('renovate-greenhouse').count(),0);
    const land=await buy('land',100,'plot3');
    assert.deepEqual([land.bed.x,economy(land).plots.bed2.x,economy(land).plots.bed3.x],[1185,1050,1320]);
    if(width===390)await buy('irrigation',120);
    await action('project-greenhouse');await preview('greenhouse');
    await shot('09-project','homestead');
    const build=await buy('greenhouse',160);
    assert.equal(build.coins,12);
    const deadline=economy(build).upgrades.greenhouse;
    assert.equal(deadline,build.now+60000);
    assert.equal(await control('gild-gemglass').count(),0);
    assert.equal(await control('exp-plant-greenhouse-herb').count(),0);
    await shot('10-building','homestead');
    await close();
    await open(); // unfinished greenhouse survives a replay, no second charge
    await catalogue('garden');
    await advance(deadline);
    await el('.estate-plots [data-action="walk-greenhouse"]').waitFor();
    assert.equal(await el('.estate-plots button').count(),4,'The greenhouse replaced an outdoor bed');
    await shot('11-completed','homestead');
    await action('walk-greenhouse');
    await control('exp-plant-greenhouse-herb').waitFor();
    const points=await page.evaluate(()=>window.estateProbe.points);
    assert.ok(points.length>10&&points.some(p=>p.x>1300&&p.x<1600),'Skipped the physical walk');
    const arrival=points.at(-1);
    assert.ok(Math.hypot(arrival.x-1768,arrival.y-4848)<110,JSON.stringify(arrival));
    assert.ok(!points.some(p=>p.x>1680&&p.x<1850&&p.y>4660&&p.y<4765),'Walked through the greenhouse');
    const duration=width===390?72000:58320;
    await close();await shot('12-glass-world');
    const glass=()=>diff('glass',[[1690,4615,156,136]]);
    await glass();
    await tapGlass();
    await shot('13-planting','exp-bed');
    const seed=await transaction('exp-plant-greenhouse-herb','ECON_PLANT',null,'greenhouse');
    const first=plot(seed).crop;
    assert.equal(first.readyAt-first.plantedAt,duration);
    assert.equal(seed.crop,null);
    assert.ok(await control('exp-harvest-greenhouse').isDisabled());
    await close();
    await catalogue('garden');
    const upgrade=await charm('gemglass',250);
    assert.deepEqual(plot(upgrade).crop,first,'Gem fitting rerolled the pending crop');
    await close();
    await shot('14-moon-glass');
    const [changed]=await glass();
    assert.ok(changed>12,'Greenhouse art did not change: '+changed);
    await tapGlass();
    let ready=first.readyAt;
    if(width===390){
      const watered=await transaction('exp-water-greenhouse','ECON_WATER',null,'greenhouse');
      assert.ok(plot(watered).crop.watered);
      ready=plot(watered).crop.readyAt;
      assert.equal(ready,first.readyAt-Math.floor((first.readyAt-watered.now)*.25));
      assert.equal(await control('exp-water-greenhouse').count(),0);
    }
    await advance(ready);
    assert.equal((await read()).inventory.herb,seed.inventory.herb,'Harvest was automatic');
    const done=await transaction('exp-harvest-greenhouse','ECON_HARVEST',null,'greenhouse');
    assert.equal(done.inventory.herb,seed.inventory.herb+2);
    assert.equal(plot(done).crop,null);
    assert.equal(await control('exp-harvest-greenhouse').count(),0);
    const again=await transaction('exp-plant-greenhouse-herb','ECON_PLANT',null,'greenhouse');
    const second=plot(again).crop;
    assert.equal(second.readyAt-second.plantedAt,Math.round(duration*.85));
    await close();
    await open('/?journey=trial7');
    await advance(second.readyAt);
    await action('walk-greenhouse');
    await control('exp-harvest-greenhouse').waitFor();
    const end=await transaction('exp-harvest-greenhouse','ECON_HARVEST',null,'greenhouse');
    assert.equal(end.inventory.herb,seed.inventory.herb+4);
    assert.equal(end.harvests,seed.harvests+2);
    assert.equal(end.history.filter(a=>a.type==='ECON_TRIAL_GIFT').length,1);
    assert.equal(end.history.filter(a=>a.type==='ECON_BUY'&&a.id==='greenhouse').length,1);
    assert.equal(end.history.filter(a=>a.type==='ECON_HARVEST'&&a.target==='greenhouse').length,2);
    await close();await open();
    await shot('15-final');
    console.log('PASS',width,'greenhouse visual %',changed,'harvest durations',duration,second.readyAt-second.plantedAt,
      'receipts',end.history.length,'coins',end.coins,'sapphires',end.sapphires);
  }
  try {
    await house();
    await garden();
  } catch(e) {
    if(shots)await page.screenshot({path:path.join(shots,width+'-failure.png')}).catch(()=>{});
    console.error('FAIL',width,at,errors,e.message,await el('body').innerText().catch(()=>''));
    throw e;
  } finally {await context.close();}
}

await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
  for(const size of sizes)await play(browser,origin,size);
} finally {await browser?.close();server.close();}
