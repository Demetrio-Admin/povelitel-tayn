import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';


const dist = path.resolve(process.env.ECONOMY_DIST || 'dist-economy-preview');
const shots = process.env.ECONOMY_SCREENSHOTS;
const fixture = file => fs.readFile(new URL('../fixtures/'+file,import.meta.url),'utf8').then(JSON.parse);
const root = 'koldovstvo.economy.alpha.v1', saveKey = root+'.trial7';

const warlock = { [saveKey]:JSON.stringify(await fixture('economy-estate-6a6898e.json')) };
const routes = [[320,568],[390,844],[1280,800]]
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

async function play(browser,origin,[width,height]){
  const old=JSON.parse(warlock[saveKey]), mobile=width<600;
  const context=await browser.newContext({viewport:{width,height},isMobile:mobile,hasTouch:mobile,locale:'ru-RU',
    storageState:{cookies:[],origins:[{origin,localStorage:Object.entries(warlock).map(([name,value])=>({name,value}))}]}});
  const errors=[];
  await context.route('**/*',async r=>{
    if(r.request().method()!=='GET'||new URL(r.request().url()).origin!==origin){
      errors.push('Unexpected request '+r.request().url());return r.abort();
    }
    await r.continue();
  });
  const page=await context.newPage();
  await page.clock.install({time:new Date(old.now)});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  page.on('popup',()=>errors.push('Unexpected popup'));
  const read=()=>page.evaluate(k=>JSON.parse(localStorage[k]),saveKey);
  const control=id=>page.locator('[data-action="'+id+'"]:visible').last();
  const press=async id=>mobile?control(id).tap():control(id).click();
  const sheet=page.locator('#eco-modal .sheet:visible');
  const begin=async()=>{
    await page.goto(origin+'/');
    await page.locator('#eco-app[data-journey="trial7"] #eco-world canvas').waitFor();
    await press('menu');
    await press('shop-store-open');
    assert.equal(await sheet.count(),1);
    assert.equal(await control('shop-rubles').getAttribute('aria-pressed'),'true');
  };
  const bounds=()=>page.evaluate(()=>{
    const app=document.querySelector('#eco-app').getBoundingClientRect();
    return [...document.querySelectorAll('.sheet button')].map(b=>[b,b.getBoundingClientRect()])
      .filter(([b,r])=>r.width&&(r.left<app.left-2||r.right>app.right+2||b.scrollWidth>b.clientWidth+3))
      .map(([b])=>b.dataset.action);
  });
  try {
    await begin();
    const before=await read();
    assert.equal(await sheet.locator('[data-action^="ruble-open-"]').count(),17);
    assert.equal(await sheet.locator('.ruble-card.is-featured').count(),3);
    assert.deepEqual(await bounds(),[]);
    if(shots)await page.screenshot({path:path.join(shots,width+'-ruble-store.png')});
    await press('ruble-open-floor');
    assert.match(await sheet.innerText(),/50 ₽/);
    assert.ok(await control('ruble-buy').isDisabled(),'Floor ignored ordinary repair');
    await press('ruble-back');
    await press('ruble-open-bag');
    assert.match(await sheet.innerText(),/Платёж не создаётся/);
    assert.ok(await control('ruble-buy').isEnabled());
    await press('ruble-buy');
    assert.equal(await control('ruble-buy').count(),0);
    const after=await read();
    assert.deepEqual(after.history.slice(before.history.length).map(x=>[x.type,x.id]),[['ECON_RUBLE','bag']]);
    assert.equal(after.free.expansion.storage.bagLevel,1);
    for(const k of ['sapphires','coins','inventory','xp','hero'])assert.deepEqual(after[k],before[k],k);
    assert.equal(await sheet.count(),1);
    await begin();
    assert.equal((await read()).free.expansion.storage.bagLevel,1);
    const owned=sheet.locator('[data-owned-scope="shop-rubles"]');
    assert.equal(await owned.locator('[data-action="ruble-open-bag"]').count(),1);
    assert.equal(await sheet.locator('.catalog-stock [data-action="ruble-open-bag"]').count(),0);
    await press('shop-familiars');
    for(const id of ['salamander','griffin','dragon','hedgehog','moth','magpie','hare']){
      assert.equal(await sheet.locator('[data-action="exp-offer-'+id+'"]').count(),1,id);
    }
    assert.deepEqual(await bounds(),[]);
    if(shots)await page.screenshot({path:path.join(shots,width+'-familiar-store.png')});
    await press('shop-bank');
    assert.match(await sheet.locator('[data-bank-status]').innerText(),/Списаний нет/);
    await press('bank-250');
    const beforePet=await read();
    await press('shop-familiars');
    await press('exp-shop-jump-sapphires');
    await press('exp-offer-moth');
    assert.match(await sheet.innerText(),/175 сапф/);
    await press('exp-offer-buy');
    assert.equal(await control('exp-offer-buy').count(),0);
    const boughtPet=await read();
    assert.equal(boughtPet.sapphires,beforePet.sapphires-175);
    assert.equal(boughtPet.free.expansion.active,beforePet.free.expansion.active);
    await press('exp-familiars');
    await press('exp-familiar-moth');
    assert.equal((await read()).free.expansion.active,'moth');
    await begin();
    const reloaded=await read();
    assert.equal(reloaded.free.expansion.active,'moth');
    assert.equal(reloaded.free.expansion.pets.licensed.moth,true);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,'simulated ruble purchase, sapphire debit, familiar selection, save reload and no external network');
  } finally {await context.close();}
}

await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
  for(const size of routes)await play(browser,origin,size);
} finally {await browser?.close();await new Promise(r=>server.close(r));}
