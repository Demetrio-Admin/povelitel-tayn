// Run against the generated release or pass --offline after build-yard-preview.mjs --new-game.
import {chromium} from 'playwright';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {SAVE_KEY,replayLedger,TERMS} from '../../src/economy/state.js';
import {verifyProgress} from '../../src/economy-online/progressRules.js';

const offline=process.argv.includes('--offline');
const root=path.resolve(offline?'dist-economy-yard':process.env.ECONOMY_DIST||'online/economy/release');
const origin='https://flight.invalid',key=SAVE_KEY+'.trial7'+(offline?'.offline.first-flight-0':'');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
try{
  const width=offline?320:390, height=offline?568:844;
  const p=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,reducedMotion:offline?'reduce':'no-preference'});
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.url().slice(-135));});
  if(!offline)await p.route('**/*',route=>{
    const url=new URL(route.request().url()),file=path.resolve(root,url.pathname==='/'?'index.html':'.'+url.pathname);
    if(url.origin!==origin||path.relative(root,file).startsWith('..')||!existsSync(file))return route.abort();
    return route.fulfill({path:file});
  });
  const read=async()=>replayLedger(await p.evaluate(k=>JSON.parse(localStorage[k]),key));
  const tap=async sel=>p.locator(sel).tap();
  const swipe=async sel=>{
    const f=await p.locator(sel).boundingBox();
    await p.mouse.move(f.x+f.width*.17,f.y+f.height*.72);
    await p.mouse.down();
    await p.mouse.move(f.x+f.width*.81,f.y+f.height*.33,{steps:10});
    await p.mouse.up();
  };
  p.setDefaultTimeout(28000);
  await p.clock.setFixedTime(new Date());
  await p.goto(offline?pathToFileURL(path.join(root,'index.html')).href:origin+'/?notrack');
  await p.locator('.thaw-ice').waitFor();
  if(offline){for(let i=0;i<3;i++)await tap('.thaw-ice');}
  else await swipe('.thaw-ice');
  await tap(offline?'[data-ember="warlock"]':'[data-ember="witch"]');
  await p.locator('[data-step="lift"]').waitFor();
  const sequence=['lift','wood1','fuel','flame','ring','log','mushroom1','herb1','herb','mushroom','brew','heat','simmer','take','heal','visit','herb4','herb3','mushroom3','mushroom2','batch','heat','simmer','take','deliver'];
  for(const k of sequence){
    console.log(k);
    if(k==='visit')await tap('.wander-story');
    assert.equal(await p.locator('.flight').getAttribute('data-step'),k);
    assert.ok(await p.locator('.flight section').evaluate(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().bottom<=innerHeight+1));
    if(k==='heat'){
      const b=(await read()).brewing;
      await p.clock.setFixedTime(new Date(b.startedAt+(offline?50:TERMS.tendCycleMs/2)));
      await tap('.ff-dial');
    }else if(k==='simmer'){
      const b=(await read()).brewing;
      assert.equal(b.tendHit,!offline);
      if(!offline){
        await tap('[aria-label="Большая искра"]');
        for(const name of ['Малая','Средняя','Большая'])await tap('[aria-label="'+name+' искра"]');
        await p.locator('.ff-solved').waitFor();
      }
      await p.clock.setFixedTime(new Date(b.readyAt+100));
    }else{
      if(k==='visit'){
        assert.equal((await read()).coins,20);
        await p.reload();
        await p.locator('[data-step="visit"]').waitFor();
      }
      if(k==='lift'&&!offline)await swipe('.ff-cast');
      else await tap('.ff-cast');
    }
    await p.waitForFunction(k=>document.querySelector('.flight')?.dataset.step!==k,k);
  }
  assert.equal((await read()).coins,60);
  await tap('.wander-plan');await tap('[data-spend=bed]');await tap('[data-plot="1320"]');
  await tap('.wander-story');
  await p.locator('.in-yard .yard-return:visible, .in-yard .yard-point:visible').waitFor();
  const s=await read();
  assert.ok(!s.crop&&s.bed.x===1320&&s.coins===20&&s.free.chapter.done.includes('agafya'));
  const check=verifyProgress({stored:null,request:{from:0,events:s.history},serverNow:s.now});
  assert.ok(check.ok);assert.deepEqual(check.state.bed,s.bed);
  if(offline){
    await tap('#yard-restart');await tap('#restart-now');await p.locator('.thaw-ice').waitFor();
    for(let i=0;i<3;i++)await tap('.thaw-ice');
    await tap('[data-ember="witch"]');await p.locator('[data-step="lift"]').waitFor();
    await tap('#yard-restart');await tap('#restart-prev');await p.locator('.in-yard .yard-return:visible, .in-yard .yard-point:visible').waitFor();
    assert.deepEqual((await read()).bed,s.bed);
  }
  assert.deepEqual(errors,[]);
  console.log('Passed first flight',width,height,s.history.length,'verified events');
}finally{await browser.close()}
