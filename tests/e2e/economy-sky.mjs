/**
 * Isolated Site entry, replayed with authentic pre-market ledgers.
 * Run after tools/economy/prepare-preview.mjs. Only the browser clock
 * changes; neither the reducer nor any positions use test-only hooks.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';

const dist = path.resolve(process.env.ECONOMY_DIST || 'dist-economy-preview');
const shots = process.env.ECONOMY_SCREENSHOTS;
const fixture = file => fs.readFile(new URL('../fixtures/'+file,import.meta.url),'utf8').then(JSON.parse);
const root = 'koldovstvo.economy.alpha.v1', saveKey = root+'.trial7';
const witch = (await fixture('economy-v06-baseline-49f7b19.json')).routes.witch;
const warlock = { [saveKey]:JSON.stringify(await fixture('economy-estate-6a6898e.json')) };
const routes = [[320,568,witch],[390,844,warlock],[1280,800,warlock]]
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

async function play(browser,origin,[width,height,seed]){
  const mobile = width<600, reduced = width===390, old = JSON.parse(seed[saveKey]);
  const guard = {[root]:'legacy-untouched',[root+'.trial6']:'trial6-untouched'};
  const localStorage = Object.entries({...guard,...seed}).map(([name,value])=>({name,value}));
  // The player's default ignores the system; «Как на устройстве» follows reducedMotion.
  localStorage.push({name:'koldovstvo.economy.motion',value:'auto'});
  const context = await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'ru-RU',
    reducedMotion:reduced?'reduce':'no-preference',storageState:{cookies:[],origins:[{origin,localStorage}]}});
  const page = await context.newPage(), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
  page.setDefaultTimeout(10_000);
  await page.clock.install({time:new Date(old.now)});
  const el=sel=>page.locator(sel);
  const read=()=>page.evaluate(k=>JSON.parse(localStorage[k]),saveKey);
  const snap=async label=>{ if(shots)await page.screenshot({path:path.join(shots,width+'-'+label+'.png')}); };
  const press=async name=>{
    const button=el('[data-action="'+name+'"]:visible').last();
    if(mobile)await button.tap();else await button.click();
  };
  try {
    await page.goto(origin+'/');
    await el('#eco-app[data-journey="trial7"] #eco-world canvas').waitFor();
    await el('#eco-sky').waitFor();
    const before=await read();
    assert.deepEqual(before.history.slice(0,old.history.length),old.history);
    const epoch=before.history.find(e=>e.type==='EXPANSION_START').now;
    const start=epoch+24*60_000;
    const phase=async (minute,key,label)=>{
      await page.clock.setSystemTime(new Date(start+minute*60_000));
      await el('#eco-sky[data-phase="'+key+'"]').waitFor();
      await page.waitForTimeout(reduced?450:950);
      await snap(key+'-'+minute);
      assert.equal(await el('#eco-phase').innerText(),label);
      const data=await page.evaluate(()=>{
        const $=sel=>document.querySelector(sel);
        const box=sel=>$(sel).getBoundingClientRect();
        const sky=box('#eco-sky'), orbit=box('.sky-course'), bar=box('.topbar');
        const moon=$('#eco-sky').dataset.phase==='night';
        const orb=box(moon?'.sky-moon svg':'.sky-sun svg');
        const center=orb.left+orb.width/2, mid=orb.top+orb.height/2;
        return {
          x:(center-orbit.left)/orbit.width, y:(mid-orbit.top)/orbit.height,
          sun:Number(getComputedStyle($('.sky-sun')).opacity),moon:Number(getComputedStyle($('.sky-moon')).opacity),
          clear:sky.bottom<=bar.top && sky.top>=0 && sky.width===box('#eco-app').width
            && center>=sky.left+9 && center<=sky.right-9 && mid>=sky.top+9 && mid<=sky.bottom-9,
          through:document.elementFromPoint(center,mid)?.matches('#eco-world canvas'),
          labelFits:$('#eco-phase').scrollWidth<=$('#eco-phase').clientWidth+1,
          animations:$('#eco-sky').getAnimations({subtree:true}).length,
        };
      });
      const night=key==='night', expect=night?(minute-18)/6:minute/18;
      assert.ok(Math.abs(data.x-expect)<.025,key+' position '+JSON.stringify(data));
      assert.ok(Math.abs(data.y-(.59-.68*expect*(1-expect)))<.025,key+' arc');
      assert.ok(data.clear&&data.through&&data.labelFits,key+' overlaps or clips '+JSON.stringify(data));
      assert.equal(data.sun,night?0:1);
      assert.equal(data.moon,night?1:0);
      if(reduced)assert.equal(data.animations,0);
      return data.x;
    };
    const morning=await phase(0,'morning','Утро');
    const noon=await phase(9,'day','День');
    const evening=await phase(17.8,'evening','Вечер');
    assert.ok(morning<noon && noon<evening);
    const rise=await phase(18,'night','Ночь');
    const midnight=await phase(21,'night','Ночь');
    await press('premium');await el('#eco-modal .sheet').waitFor();
    assert.ok(!await el('#eco-sky').isVisible());
    await press('close');await el('#eco-modal').waitFor({state:'hidden'});
    await page.reload();
    await el('#eco-app[data-journey="trial7"] #eco-world canvas').waitFor();
    await el('#eco-sky[data-phase=night]').waitFor();
    const end=await phase(23.8,'night','Ночь');
    assert.ok(rise<midnight && midnight<end);
    await page.clock.setSystemTime(new Date(start+24*60_000));
    await el('#eco-sky[data-phase=morning]').waitFor();
    assert.equal(await el('#eco-phase').innerText(),'Утро');
    await press('book');await el('#eco-modal .sheet').waitFor();
    await press('close');await el('#eco-modal').waitFor({state:'hidden'});
    const after=await read();
    for(const k of ['history','hero','inventory','xp','coins','sapphires','orders','magic','crop','brewing'])
      assert.deepEqual(after[k],before[k],k);
    for(const [k,v] of Object.entries(guard))assert.equal(await page.evaluate(k=>localStorage[k],k),v);
    assert.deepEqual(errors,[]);
    console.log('PASS',width+'x'+height,old.hero,reduced?'reduced motion':'animated',before.history.length,'events unchanged');
  } catch(e) {
    await snap('failure').catch(()=>{});
    console.log('FAIL',width,old.hero,e.message,errors);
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
