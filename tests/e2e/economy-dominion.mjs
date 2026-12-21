// Build the online release first. Intercept every URL so no test contacts the live project.
import {chromium} from 'playwright';
import path from 'node:path';
import {existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import {reduce,replayLedger,SAVE_KEY} from '../../src/economy/state.js';
import road from '../fixtures/economy-road-f74c7f9.json' with {type:'json'};

const root=path.resolve(process.env.ECONOMY_DIST||'online/economy/release');
const origin='https://dominion.invalid', key=SAVE_KEY+'.trial7';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
async function run(width,chapter=false) {
  const page=await browser.newPage({viewport:{width,height:chapter==='yard'&&width===320?620:844},hasTouch:true,isMobile:true,reducedMotion:'reduce'});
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
  let checkpoint={...road,history:road.history.slice(0,n)};
  if(chapter){
    let s=replayLedger({...road,history:road.history.slice(0,110)});
    for(const action of [{type:'COLLECT',orderId:s.brewing.orderId},{type:'FREE_SELL',target:'veda',orderId:s.free.accepted[0]}]){
      const result=reduce(s,action);
      assert.ok(result.ok,result.message);
      s=result.state;
    }
    checkpoint={version:s.version,now:s.now,history:s.history};
    await page.clock.setFixedTime(new Date(s.now+100000));
  }
  await page.addInitScript(([k,save])=>{
    if(!localStorage.getItem(k))localStorage.setItem(k,JSON.stringify(save));
  },[key,checkpoint]);
  await page.goto(origin+'/?notrack');
  assert.equal(await page.title(),'Колдовство. Печать власти');
  await page.locator('#eco-startup').waitFor({state:'hidden'});
  if(chapter){
    const step=id=>click('pv/chapter/'+id);
    const guide=async()=>{
      if(await page.locator('#eco-hud.in-yard').count())await page.locator('.yard-fold').tap();
      await page.locator('#eco-guide').tap();
    };
    const saved=()=>page.evaluate(k=>JSON.parse(localStorage[k]),key);
    assert.match(await page.locator('#eco-goal-title').innerText(),/звенит/);
    if(chapter==='yard'){
      await page.locator('#eco-hud.in-yard').waitFor();
      assert.equal(await page.locator('.topbar:visible,.controls:visible,#eco-guide:visible').count(),0);
      const touch=await page.context().newCDPSession(page);
      const pos=(x,y)=>width===390?{x,y}:{x:Math.round(x*320/390),y:Math.round((y-523)*320/390+384)};
      const tap=async(x,y)=>{
        const pt=pos(x,y);await page.touchscreen.tap(pt.x,pt.y);await page.waitForTimeout(100);
      };
      const charm=id=>page.locator('[data-charm="'+id+'"]');
      const cast=async(id,x,y)=>{
        const box=await charm(id).boundingBox(),at=pos(x,y);
        const point={x:box.x+box.width/2,y:box.y+21};
        await touch.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]});
        await touch.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[at]});
        await touch.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
        await page.waitForTimeout(160);
      };
      assert.equal(await page.locator('[data-charm]:visible').count(),0);
      if(width===390){
        await page.locator('.yard-point').tap();
        await cast('fire',174,206);
      }
      else {await tap(174,206);await charm('telekinesis').tap();}
      assert.equal((await saved()).seal.bell,width===390?'fire':'telekinesis');
      await page.reload();await page.locator('#eco-startup').waitFor({state:'hidden'});
      await page.locator('.yard-point').tap();await charm('telekinesis').tap();
      assert.equal((await saved()).seal.trial,true);
      await cast('trial',58,279);await tap(126,268);
      await tap(58,279);await page.locator('[data-back]').tap();
      assert.equal((await saved()).coins,152);
      for(const priceStep of [25,40]){
        await tap(58,279);await page.locator('[data-deed="'+priceStep+'"]').tap();
      }
      await page.locator('.yard-point').tap();await cast('fire',282,193);
      assert.equal((await saved()).seal.bonds[0],50);
      await cast('fire',306,196);
      await tap(58,279);assert.equal((await saved()).seal.stock[0],0);
      await page.clock.setFixedTime(new Date(checkpoint.now+175000));
      await page.waitForTimeout(750);await tap(58,279);
      const end=await saved();
      assert.equal(end.seal.bonds[0],65);assert.equal(end.seal.stock[0],1);assert.equal(end.coins,77);
      assert.ok(await page.locator('#eco-modal').isHidden());
      await tap(58,279);assert.match(await page.locator('.pv').innerText(),/Ася/);
      assert.deepEqual(errors,[]);
      console.log('Двор без окон',width,'OK');
      await page.close();
      return;
    }
    await guide();
    await step(width===390?'fire':'lift');
    await step('yard');
    await page.reload();await page.locator('#eco-startup').waitFor({state:'hidden'});
    await guide();await step('pause');await click('book');await click('pv/story');
    await step('stone');
    assert.match(await page.locator('[data-pv-feedback]').innerText(),/флакон/);
    assert.equal((await saved()).seal.trial,true);
    await step('trial');
    for(const id of ['10','25','40','blast'])await step(id);
    assert.equal((await saved()).seal.bonds[0],50);
    await step('ember');
    assert.ok(await page.locator('[data-pv-honey]').isDisabled());
    await page.clock.setFixedTime(new Date(checkpoint.now+175000));
    await step('take');
    const s=await saved();
    assert.equal(s.coins,77);
    assert.equal(s.seal.bonds[0],65);
    assert.equal(s.seal.stock[0],1);
    await page.reload();await page.locator('#eco-startup').waitFor({state:'hidden'});
    assert.match(await page.locator('#eco-goal-title').innerText(),/Ася/);
    await guide();await click('pv/land/0');
    assert.match(await page.locator('.pv').innerText(),/Ася/);
    assert.deepEqual(errors,[]);
    console.log('Мёд для Тихона',width,'OK');
    await page.close();
    return;
  }
  await click('book');await click('pv/home');await click('pv/rain');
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
try{for(const chapter of ['yard',true,false])for(const width of [390,320])await run(width,chapter);}finally{await browser.close();}
