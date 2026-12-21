import {chromium} from 'playwright';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {firstBed} from '../../tools/economy/first-bed.mjs';
import {SAVE_KEY,replayLedger} from '../../src/economy/state.js';
import {verifyProgress} from '../../src/economy-online/progressRules.js';

const paths=process.argv.includes('--paths');
const offline=process.argv.includes('--offline'),width=offline?320:390;
const root=path.resolve(offline?'dist-economy-yard':process.env.ECONOMY_DIST||'online/economy/release');
const origin='https://wax.invalid',key=SAVE_KEY+'.trial7'+(offline?'.offline.wax-letter-0':'');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
try{
  const p=await browser.newPage({viewport:{width,height:offline?568:844},isMobile:true,hasTouch:true,reducedMotion:offline?'reduce':'no-preference'});
  const errors=[];
  p.setDefaultTimeout(11000);
  p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  p.on('requestfailed',r=>{if(r.failure()?.errorText!=='net::ERR_ABORTED')errors.push(r.url().slice(-110));});
  if(!offline){
    await p.route('**/*',route=>{
      const url=new URL(route.request().url()),file=path.resolve(root,url.pathname==='/'?'index.html':'.'+url.pathname);
      if(url.origin!==origin||path.relative(root,file).startsWith('..')||!existsSync(file))return route.abort();
      return route.fulfill({path:file});
    });
    const {version,now,history}=firstBed();
    if(paths)history[0]={...history[0],id:'paths1'};
    await p.addInitScript(([k,save])=>{if(!localStorage[k])localStorage[k]=JSON.stringify(save);},[key,{version,now,history}]);
  }
  await p.clock.setFixedTime(new Date());
  const read=async()=>replayLedger(await p.evaluate(k=>JSON.parse(localStorage[k]),key));
  const tap=async(sel)=>{await p.locator(sel).tap();await p.waitForTimeout(140);};
  const snap=async label=>{if(process.env.WAX_SHOTS)await p.screenshot({path:path.join(process.env.WAX_SHOTS,width+'-'+label+'.png')});};
  async function stage(id){
    console.log(id);
    await p.locator('.in-yard .yard[data-stage="'+id+'"]').waitFor();
    await p.waitForTimeout(230);
    if(await p.locator('.yard-return').isVisible()){await tap('.yard-return');await p.locator('.yard-return').waitFor({state:'hidden'});}
    await snap(id);
    assert.ok(await p.locator('.yard-bottom').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    assert.ok(await p.locator('#eco-modal').isHidden());
  }
  const point=async id=>{await stage(id);await tap('.yard-point');};
  const spell=id=>tap('[data-charm="'+id+'"]');
  const choice=id=>tap('[data-wax="'+id+'"]');
  async function lead(id){
    await stage(id);
    const flowers=p.locator('.nectar-next');
    await flowers.waitFor();
    await p.locator('.nectar button:not(.nectar-next)').first().tap();
    for(let i=0;i<(id==='honey'?3:4);i++)await tap('.nectar-next');
    assert.ok(await p.locator('.nectar').isHidden());
    await tap('.yard-point');
  }
  async function work(){
    await p.locator('.wandering').waitFor();
    if(await p.locator('.wander-home').isVisible())await tap('.wander-home');
    await tap('[data-site=spark]');await tap('[data-site=lamp]');
    const r=await p.locator('[data-site=bloom]').boundingBox();
    await p.mouse.move(r.x+6,r.y+30);await p.mouse.down();
    for(let i=0;i<4;i++)await p.mouse.move(r.x+(i%2?6:56),r.y+30,{steps:5});
    await p.mouse.up();
    await tap('.wander-story');
  }
  try{
    await p.goto(offline?pathToFileURL(path.join(root,'index.html')).href:origin+'/?notrack');
    if(paths)await tap('.wander-story');
    await point('rain');await spell(offline?'fire':'telekinesis');
    await point('barrel');await spell('trial');await point('baker');
    await point('swarm');await spell('telekinesis');
    assert.equal((await read()).coins,20);
    await tap('.yard-point');await spell('fire');
    await stage('lid');await p.reload();await point('lid');await spell('telekinesis');
    if(paths)await tap('.wander-story');
    await point('land');assert.equal((await read()).coins,paths?40:95);await tap('[data-deed="25"]');
    if(paths){
      await tap('.wander-story');
      assert.match(await p.locator('.wander-speech').innerText(),/10 из 45/);
      await work();
    }
    await point('hive');await tap('[data-deed="40"]');
    await point('ice');await spell('fire');await lead('honey');
    await point('apprentice');
    if(paths){
      assert.equal((await read()).coins,33);
      await p.clock.setFixedTime(new Date((await read()).seal.errands.spark+1));
      await work();
    }
    await stage('mentor');
    assert.equal((await read()).coins,paths?69:80);
    await p.reload();await point('mentor');await choice('hire');
    await lead('lesson');await point('ward');await choice('grain');
    assert.equal((await read()).seal.stock[0],2);await choice('clay');
    await point('letter');await p.waitForTimeout(520);await snap('open');await choice('spring');
    await p.locator('.in-yard').waitFor({state:'detached'});
    await p.waitForFunction(k=>JSON.parse(localStorage[k]).history.some(a=>a.type==='SPRING_START'),key,{timeout:35000});
    await p.locator('[data-step="stones"]').waitFor();
    await p.waitForTimeout(500);await snap('spring');
    const canvas=await p.locator('#eco-world canvas').boundingBox();
    const z=canvas.width/720;
    const pos=(x,y)=>[canvas.x+canvas.width/2+x*z,canvas.y+canvas.height*.62+(y-116)*z];
    for(const [x,y,tx,ty] of [[-151,110,0,-43],[0,197,107,-55],[151,110,-107,-55]]){
      await p.mouse.move(...pos(x,y));await p.mouse.down();
      await p.mouse.move(...pos(tx,ty),{steps:6});await p.mouse.up();
    }
    await p.locator('[data-step="flamepots"]').waitFor();await snap('heat');
    for(const [x,y,ms] of [[-222,-133,880],[0,-276,1210],[222,-133,1540]]){
      await p.mouse.move(...pos(x,y));await p.mouse.down();
      await p.waitForTimeout(ms);await p.mouse.up();
    }
    for(const k of ['wake','fox','cache']){
      await p.locator('[data-step="'+k+'"]').waitFor();
      await p.waitForTimeout(500);await snap(k);await tap('.ff-cast');
    }
    await p.waitForFunction(k=>JSON.parse(localStorage[k]).history.at(-1)?.type==='FOX_CACHE',key);
    const s=await read();assert.equal(s.coins,paths?9:20);
    assert.ok(s.seal.waxRead&&s.seal.bonds[0]===100&&s.seal.stock[0]===0);
    const check=verifyProgress({stored:null,request:{from:0,events:s.history},serverNow:s.now});
    assert.ok(check.ok);assert.deepEqual(check.state.seal,s.seal);
    if(offline){
      await tap('#yard-restart');await tap('#restart-bird');await p.locator('.thaw-ice').waitFor();
      for(let i=0;i<3;i++)await tap('.thaw-ice');
      await tap('[data-ember="warlock"]');await p.locator('[data-step="lift"]').waitFor();
      await tap('#yard-restart');await tap('#restart-prev');await p.locator('#eco-hud:visible').waitFor();
      assert.equal((await read()).seal.bonds[0],100);
    }
    assert.deepEqual(errors,[]);
    console.log('Passed wax letter',width,s.history.length,'verified events');
  }catch(e){await snap('error');console.error((await p.locator('body').innerText()).slice(-400),errors);throw e;}
}finally{await browser.close()}
