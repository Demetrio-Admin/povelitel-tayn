// Build the online release first. Intercept every URL so no test contacts the live project.
import {chromium} from 'playwright';
import path from 'node:path';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {SAVE_KEY} from '../../src/economy/state.js';
import road from '../fixtures/economy-road-f74c7f9.json' with {type:'json'};

const root=path.resolve(process.env.ECONOMY_DIST||'online/economy/release');
const origin='https://dominion.invalid', key=SAVE_KEY+'.trial7';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
async function run(width) {
  const page=await browser.newPage({viewport:{width,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(7500);
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    const file=path.resolve(root,url.pathname==='/'?'index.html':'.'+url.pathname);
    if(url.origin!==origin||path.relative(root,file).startsWith('..')||!existsSync(file)){
      errors.push(url.pathname);return route.abort();
    }
    return route.fulfill({path:file});
  });
  const click=async name=>{
    const btn=page.locator('[data-action="'+name+'"]:visible').first();
    await btn.tap();
    await page.waitForTimeout(100);
    assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.pv,.pv-actions,.pv-link')].every(p=>p.scrollWidth<=p.clientWidth+2)),name+' overflows');
  };
  const n=road.history.findIndex(a=>a.type==='EXPANSION_START')+1;
  await page.addInitScript(([k,save])=>{
    if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(save));
  },[key,{...road,history:road.history.slice(0,n)}]);
  await page.goto(origin+'/?notrack');
  assert.equal(await page.title(),'Колдовство. Печать власти');
  await page.locator('#eco-startup').waitFor({state:'hidden'});
  if(width===390)await page.touchscreen.tap(178,199);
  else {await click('book');await click('pv/home');await click('pv/rain');}
  await click('pv/bell/'+(width===390?'fire':'telekinesis'));
  await click('pv/barrel');await click('pv/use/barrel/trial');
  await click('pv/rain');await click('recipe-book');await click('formula-FEATHER');
  await click('pv/rain');await click('pv/home');
  await click('pv/atlas');await click('pv/land/0');await click('pv/deed/0/10/ok');
  await click('pv/home');await click('pv/school');await click('pv/home');
  await click('pv/garden');await click('pv/turn/a');await click('pv/turn/b');
  await page.getByText('У очага',{exact:true}).tap();await click('pv/record');
  await page.reload();await click('book');await click('pv/home');
  assert.match(await page.locator('.pv').innerText(),/Рекорд недели · 997/);
  const state=await page.evaluate(k=>JSON.parse(localStorage[k]),key);
  assert.equal(state.seal.bonds[0],25);
  assert.equal(state.seal.trial,false);
  assert.deepEqual(errors,[]);
  console.log('Печать власти',width,'OK');
  await page.close();
}
try{for(const width of [390,320])await run(width);}finally{await browser.close();}
