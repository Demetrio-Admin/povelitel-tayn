// Build with node tools/economy/build-yard-preview.mjs --paths first.
import {chromium} from 'playwright';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {SAVE_KEY,replayLedger} from '../../src/economy/state.js';

const key=SAVE_KEY+'.trial7.offline.free-village-0';
const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
try{
  for(const width of [320,390]){
    const garden=width===320;
    const p=await b.newPage({viewport:{width,height:garden?568:844},isMobile:true,hasTouch:true,reducedMotion:garden?'reduce':'no-preference'});
    p.setDefaultTimeout(18000);
    const errors=[];
    p.on('pageerror',e=>errors.push(e.message));
    p.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.url().slice(-110));});
    const tap=async sel=>{await p.locator(sel).tap();await p.waitForTimeout(100);};
    const row=async id=>{const r=await p.locator('[data-site="'+id+'"]').boundingBox();return [r.x+r.width/2,r.y+r.height/2];};
    const read=async()=>replayLedger(await p.evaluate(k=>JSON.parse(localStorage[k]),key));
    const visible=async()=>p.locator('.wandering .wander-plan').waitFor();
    await p.clock.setFixedTime(new Date());
    await p.goto(pathToFileURL(resolve('dist-economy-yard/index.html')).href);
    try{
      await visible();
      assert.equal((await read()).coins,20);
      await tap('.wander-plan');
      if(!garden)await tap('.wander-options button:last-child');
      const goal=garden?'bed':'hearth';
      await tap('[data-plan="'+goal+'"]');
      await p.reload();await visible();
      assert.match(await p.locator('.wander-plan').innerText(),garden?/20\/40/:/20\/35/);
      if(garden){
        await p.mouse.move(...await row('spark'));await p.mouse.down();
        await p.mouse.move(...await row('bloom'),{steps:6});await p.mouse.up();
      }else{
        await tap('[data-site=spark]');await tap('[data-site=lamp]');
      }
      assert.equal((await read()).coins,garden?29:42);
      assert.equal((await read()).inventory.resin,garden?1:0);
      await p.locator('[data-site=spark]').waitFor({state:'hidden'});
      const [x,y]=await row('bloom');await p.mouse.move(x-24,y);await p.mouse.down();
      for(let i=0;i<4;i++)await p.mouse.move(x+(i%2?-24:24),y,{steps:5});
      await p.mouse.up();
      assert.equal((await read()).coins,garden?43:56);
      await tap('.wander-plan');await tap('[data-spend="'+goal+'"]');
      if(garden)await tap('[data-plot="1185"]');
      assert.equal((await read()).coins,garden?3:21);
      assert.ok(garden?(await read()).bed:(await read()).free.upgrades.hearth);
      await tap('.wander-story');await p.locator('[data-step="visit"]').waitFor();await tap('.ff-cast');
      await p.locator('[data-step="herb4"]').waitFor();
      await tap('.ff-exit');await visible();await p.reload();await visible();
      assert.ok((await read()).free.accepted.includes('job-story-agafya'));
      await tap('.wander-story');await p.locator('[data-step="herb4"]').waitFor();
      await tap('.ff-exit');
      await tap('.wander-all');await tap('.wander-back');await visible();
      await tap('.wander-board');await p.locator('#eco-modal:visible').waitFor();
      await p.reload();await visible();
      await tap('#yard-restart');await tap('#restart-now');await p.waitForFunction(()=>document.documentElement.dataset.slot==='free-village-1');
      await visible();assert.match(await p.locator('.wander-bar b').innerText(),/20/);
      await tap('#yard-restart');await tap('#restart-prev');await p.waitForFunction(()=>document.documentElement.dataset.slot==='free-village-0');
      await visible();assert.equal((await read()).coins,garden?3:21);
      assert.deepEqual(errors,[]);
      console.log('Passed free village',width,goal);
    }catch(error){console.error(errors,(await p.locator('body').innerText()).slice(-400));throw error;}
    finally{await p.close();}
  }
}finally{await b.close();}
