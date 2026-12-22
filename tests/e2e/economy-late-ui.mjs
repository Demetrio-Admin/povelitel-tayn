/**
 * Narrow-screen regressions for the existing trade sheet. Run after
 * prepare-preview.mjs. No reducer calls or scripted player movement.
 * ECONOMY_DIST and CHROMIUM_EXECUTABLE_PATH may override local defaults.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {chromium} from 'playwright';
import {watchPhysicalWorld,physicalWalk} from './economy-walk.mjs';

const dist=path.resolve(process.env.ECONOMY_DIST||fileURLToPath(new URL('../../dist-economy-preview/',import.meta.url)));
const fixture=JSON.parse(await fs.readFile(new URL('../fixtures/economy-estate-6a6898e.json',import.meta.url),'utf8'));
const origin='https://test.invalid';
const key='koldovstvo.economy.alpha.v1.trial7';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH});
const errors=[];
try {
  const page=await browser.newPage({viewport:{width:320,height:568},hasTouch:true,isMobile:true,
    reducedMotion:'reduce',locale:'ru-RU',storageState:{cookies:[],origins:[{origin,localStorage:[
      {name:'koldovstvo.economy.motion',value:'auto'},
      {name:key,value:JSON.stringify(fixture)},
    ]}]}});
  await page.addInitScript(watchPhysicalWorld);
  await page.clock.install({time:new Date(fixture.now)});
  page.setDefaultTimeout(18000);
  await page.route('**/*',async route=>{
    const url=new URL(route.request().url());
    const file=path.resolve(dist,url.pathname==='/'?'index.html':'.'+url.pathname);
    if(url.origin!==origin||path.relative(dist,file).startsWith('..')){
      errors.push('Unexpected request: '+url.pathname);
      return route.abort();
    }
    try {await route.fulfill({path:file});}
    catch {errors.push('Missing: '+url.pathname);await route.fulfill({status:404});}
  });
  page.on('pageerror',e=>errors.push(e.message));
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const walk=physicalWalk(page,{read,mobile:true});
  const control=id=>page.locator('[data-action="'+id+'"]:visible').last();
  const tap=id=>control(id).tap();
  const sheet=page.locator('#eco-modal .sheet:visible');
  const event=type=>sheet.locator('[data-event="TRADE_'+type+'"]');
  async function check(){
    assert.equal(await sheet.count(),1);
    const issues=await sheet.evaluate(element=>{
      const buttons=[...element.querySelectorAll('button')];
      const b=element.querySelector('.sheet-close').getBoundingClientRect();
      const clipped=buttons.filter(button=>button.scrollWidth>button.clientWidth+3);
      if(!document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.matches('.sheet-close'))clipped.push({innerText:'close'});
      if(/NaN|undefined|\[object Object\]/.test(element.innerText))clipped.push({innerText:'template'});
      return clipped.map(button=>button.innerText);
    });
    assert.deepEqual(issues,[]);
  }
  async function checkCalendar(){
    await tap('menu');await tap('daily');
    assert.equal(await sheet.locator('[data-trade-section="week"]').count(),1);
    assert.deepEqual(await sheet.locator('.day b').allTextContents(),['4','6','8','10','12','15','20']);
    await check();
    const first=(await read()).sapphires, day=86400000;
    for(let i=0;i<7;i++){
      await sheet.locator('.day.next:not(.claimed)').waitFor();
      await tap('daily-claim');
      const s=await read();
      assert.equal(s.daily.streak,i+1);
      await page.clock.setSystemTime(s.now+day);
    }
    await sheet.locator('.day.next:first-child').waitFor();
    assert.equal(await sheet.locator('.day.claimed').count(),0,'The new week cannot start already claimed');
    await tap('daily-claim');
    assert.equal((await read()).sapphires-first,79);
    await tap('close');
  }

  await page.goto(origin+'/');
  await page.waitForFunction(()=>window.economyPhysical?.hero);
  const canvas=page.locator('#eco-world canvas');
  const start=await walk.pos(),save=await read();
  await page.locator('#eco-guide').tap();
  await page.locator('#eco-explore-hint:visible').waitFor();
  assert.equal(await canvas.getAttribute('data-suggestion'),null,'The first hint must not reveal the target');
  await tap('close-goal-hint');await tap('hide-quest');
  await tap('book');await tap('go');
  await page.locator('#eco-journal-hint:visible').waitFor();
  await tap('show-goal-marker');
  assert.equal(await canvas.getAttribute('data-suggestion'),'late-shop');
  await page.clock.fastForward(6700);
  await page.waitForFunction(()=>!document.querySelector('#eco-world canvas').dataset.suggestion);
  const afterHelp=await walk.pos();
  assert.ok(Math.hypot(start.x-afterHelp.x,start.y-afterHelp.y)<.01,'A hint moved the hero');
  assert.deepEqual((await read()).history,save.history,'A hint advanced the story');
  await tap('village');await tap('late-counter');
  assert.equal(await event('OPEN').count(),0,'The board must lead to the physical counter');
  await tap('walk-late-shop');
  assert.equal(await canvas.getAttribute('data-suggestion'),'late-shop');
  assert.equal(await event('OPEN').count(),0,'The shop shortcut must not interact');
  await walk.interact('late-shop');await event('OPEN').waitFor();
  await check();await event('OPEN').tap();
  assert.ok((await read()).free.expansion.trade.opened);
  await check();
  const clock=sheet.locator('[data-late-clock="shiftMs"]');
  const before=await clock.innerText();
  await page.clock.fastForward(2300);
  assert.notEqual(await clock.innerText(),before);
  await tap('late-contracts');await check();
  await tap('late-line');await check();
  await tap('project-seller');await check();
  await tap('bank');await tap('bank-1000');await tap('close');
  await tap('homestead');await tap('home-garden');await tap('project-log');
  const initial=await read();
  const buy=sheet.locator('[data-trade-id="gemlog"] [data-event="TRADE_BUY"]');
  await buy.tap();await check();await tap('cancel-project');
  assert.equal((await read()).sapphires,initial.sapphires);
  await buy.tap();await tap('late-confirm');
  const purchased=await read();
  assert.equal(purchased.sapphires,initial.sapphires-150);
  assert.ok(purchased.free.expansion.trade.owned.gemlog);
  assert.equal(await sheet.locator('.catalog-stock [data-trade-id="gemlog"]').count(),0);
  assert.ok(await sheet.locator('[data-owned-scope="home-garden"] [data-trade-id="gemlog"]').isVisible());
  await tap('walk-trade-log');await walk.interact('trade-log');await event('LOG').tap();
  assert.ok(await event('LOG').isDisabled());
  const planted=await read();
  await page.clock.setSystemTime(planted.free.expansion.trade.logAt+100);
  await sheet.locator('[data-event="TRADE_LOG"][data-choice="harvest"]:enabled').waitFor();
  await check();await event('LOG').tap();
  const harvested=await read();
  assert.equal(harvested.free.expansion.trade.logCount,1);
  await tap('close');
  await tap('homestead');await tap('home-brew');await tap('recipe-book');
  for(const kind of ['LILYTEA','ROOTLACQUER','REEDWAX','MINTOIL','STARCORDIAL'])
    assert.equal(await sheet.locator('[data-action="formula-'+kind+'"]').count(),1);
  await tap('formula-LILYTEA');await tap('item-waterlily');
  assert.match(await sheet.innerText(),/Кувшинка/i);
  await tap('recipe-back');
  assert.equal(await sheet.getAttribute('data-kind'),'formula-LILYTEA');
  assert.equal(await sheet.locator('[data-action="cook-LILYTEA"]').count(),0);
  await tap('recipe-book');
  await tap('formula-STARCORDIAL');await check();
  assert.match(await sheet.locator('[data-recipe-use]').innerText(),/105 монет/);
  assert.equal(await sheet.locator('[data-action="cook-STARCORDIAL"]').count(),0,'The recipe book may not remotely brew');
  await tap('close');await checkCalendar();
  await page.reload();await tap('village');await tap('late-counter');
  await check();
  assert.deepEqual((await read()).free.expansion.trade.owned,harvested.free.expansion.trade.owned);
  assert.deepEqual([...new Set(errors)],[]);
  console.log('320×568 · optional help without movement · one sheet · physical shops · live timers · premium confirmation · calendar · reload');
} finally { await browser.close(); }

