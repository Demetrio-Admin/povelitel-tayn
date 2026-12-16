/**
 * The breadcrumb tutorial still teaches the first task. After rescue, only
 * deliberate physical input can advance the hero or puzzle. Test with actual
 * save journals, a clean copy of each story stage, and real touch on 360px.
 * Run against the same trimmed preview as economy-late-days.mjs.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';
import { watchPhysicalWorld, physicalWalk } from './economy-walk.mjs';

const dist=path.resolve(process.env.ECONOMY_DIST||fileURLToPath(new URL('../../dist-economy-preview/',import.meta.url)));
const original=JSON.parse(await fs.readFile(new URL('../fixtures/economy-owl-7d7a535.json',import.meta.url),'utf8'));
const rescue=original.history.findIndex(e=>e.type==='HEAL');
assert.ok(rescue>10,'No authentic pre-rescue prefix');
const history=original.history.slice(0,rescue);
const pre={version:original.version,now:history.at(-1).now,history};
const origin='https://exploration-preview.invalid';
const key='koldovstvo.economy.alpha.v1.trial7', settings='koldovstvo.economy.alpha.settings.trial7';
const oldSettings={questVisible:true,guideVisible:true,music:false};
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
const screenshots=process.env.ECONOMY_SCREENSHOTS;
if(screenshots)await fs.mkdir(screenshots,{recursive:true});

async function play(seed,name,run){
  const page=await browser.newPage({viewport:{width:360,height:640},hasTouch:true,isMobile:true,locale:'ru-RU',
    storageState:{cookies:[],origins:[{origin,localStorage:[
      {name:key,value:JSON.stringify(seed)},{name:settings,value:JSON.stringify(oldSettings)},
    ]}]}});
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const el=q=>page.locator(q);
  const ctl=id=>el('[data-action="'+id+'"]:visible').last(), guide=el('#eco-guide'), canvas=el('#eco-world canvas');
  const press=id=>ctl(id).tap();
  const close=async()=>{if(await ctl('close').isVisible())await press('close');await el('#eco-modal').waitFor({state:'hidden'});};
  const walk=physicalWalk(page,{read,mobile:true});
  const errors=[];
  page.setDefaultTimeout(18000);
  await page.addInitScript(watchPhysicalWorld);
  await page.clock.install({time:new Date(seed.now)});
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url()), filename=path.resolve(dist,url.pathname==='/'?'index.html':'.'+url.pathname);
    if(url.origin!==origin||path.relative(dist,filename).startsWith('..')){
      errors.push('Unexpected request: '+url.href);return r.abort();
    }
    try{await r.fulfill({path:filename});}catch{errors.push('Missing: '+url.pathname);await r.fulfill({status:404});}
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
  const shot=async label=>{if(screenshots)await page.screenshot({path:path.join(screenshots,name+'-'+label+'.png')});};
  async function noAct(action,reason,{ms=450}={}){
    const from=await walk.pos(), old=await read();
    await action();await page.waitForTimeout(ms);
    const to=await walk.pos(), update=await read();
    assert.ok(!to.moving&&Math.hypot(from.x-to.x,from.y-to.y)<1,reason+' moved the hero: '+JSON.stringify({from,to}));
    assert.equal(to.scene,from.scene,reason+' changed scene');
    assert.deepEqual(update.history,old.history,reason+' wrote a ledger event');
    assert.deepEqual(update.magic,old.magic,reason+' cast a spell');
    for(const k of ['inventory','coins','sapphires','xp'])assert.deepEqual(update[k],old[k],reason+' changed '+k);
  }
  async function optional(target){
    await guide.waitFor();
    assert.equal(await canvas.getAttribute('data-suggestion'),null,'Marker appeared unasked');
    const before=await read();
    await noAct(()=>guide.tap(),'Opening a hint');
    const hint=el('#eco-explore-hint:visible');
    assert.match(await hint.innerText(),/Уголёк/);
    const clipped=await hint.evaluate(e=>{
      const r=e.getBoundingClientRect();
      return r.left<0||r.right>innerWidth||e.scrollWidth>e.clientWidth+1;
    });
    assert.equal(clipped,false,'Hint clipped on a 360px viewport');
    assert.equal(await canvas.getAttribute('data-suggestion'),null,'Text hint also showed a marker');
    await shot('text-hint');
    await noAct(()=>press('close-goal-hint'),'Closing a hint');
    await hint.waitFor({state:'hidden'});
    await noAct(()=>guide.tap(),'Reopening a hint');
    await noAct(()=>press('show-goal-marker'),'Marking a landmark');
    const mark=await canvas.getAttribute('data-suggestion');
    assert.ok(mark,'Explicit map mark missing: '+(await el('body').innerText()).slice(-800));
    if(target)assert.equal(mark,target);
    await shot('optional-marker');
    await page.waitForFunction(()=>!document.querySelector('#eco-world canvas')?.hasAttribute('data-suggestion'),{},{timeout:8650});
    assert.deepEqual((await read()).history,before.history);
  }

  try{
    await page.goto(origin+'/');
    await el('#eco-app[data-journey="trial7"]').waitFor();
    await page.waitForFunction(()=>window.economyPhysical.hero);
    await run({page,read,el,ctl,press,guide,canvas,close,walk,noAct,optional,shot});
    assert.deepEqual(errors,[]);
    console.log('PASS',name,(await read()).history.length,'events');
  }catch(e){await shot('failed');throw e;}
  finally{await page.context().close();}
}
try{
  await play(pre,'rescue',async({read,el,ctl,press,guide,canvas,walk,optional,shot,page,close})=>{
    const before=await read();
    assert.equal(before.bird,'injured');
    await el('#eco-quest-banner.tutorial').waitFor();
    assert.equal(await canvas.getAttribute('data-suggestion'),null);
    const spawn=await walk.pos();
    await guide.tap();
    await ctl('heal').waitFor();
    const arrival=await walk.pos();
    assert.ok(Math.hypot(spawn.x-arrival.x,spawn.y-arrival.y)>180,'The tutorial did not guide the first quest');
    assert.deepEqual((await read()).history,before.history,'Tutorial used the cure before consent');
    await shot('tutorial-led-to-robin');
    await press('heal');
    await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).bird!=='injured',key);
    await el('#eco-quest-banner.tutorial').waitFor({state:'detached'});
    await close();
    const healed=await read();
    assert.deepEqual(healed.history.slice(before.history.length).map(e=>e.type),['HEAL','FREE_START','EXPANSION_START']);
    assert.equal(await guide.getAttribute('aria-label'),'Подсказка Уголька');
    await optional();
    await page.reload();
    await page.waitForFunction(()=>window.economyPhysical.hero);
    assert.deepEqual((await read()).history,healed.history);
    assert.equal(await canvas.getAttribute('data-suggestion'),null,'Marker persisted after reload');
  });
  await play(original,'road',async({page,el,read,press,guide,canvas,walk,noAct,optional,shot})=>{
    // A previous save even opted into the old breadcrumb setting. It must
    // not opt this player into post-rescue auto-navigation.
    await press('book');
    assert.equal(await el('[data-action="toggle-route"]').count(),0,'Old permanent path switch leaked');
    await noAct(()=>press('trail-road'),'Journal signpost');
    assert.equal(await canvas.getAttribute('data-suggestion'),'trade-road');
    assert.equal((await read()).free.expansion.scene,null);
    await walk.approach('trade-road');await walk.interact('trade-road');
    await el('#eco-app[data-scene="road"]').waitFor();
    await page.waitForFunction(()=>window.economyPhysical.hero?.scene==='road');
    assert.equal(await canvas.getAttribute('data-suggestion'),null);
    const start=await read();
    assert.deepEqual(start.history.slice(original.history.length).map(e=>e.type),['EXP_WALK']);
    await walk.approach('innkeeper');await walk.interact('innkeeper');
    await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).free.expansion.late.road.inn,key);
    await guide.waitFor({state:'visible'});
    await optional('bridge-roots');
    const late=(await read()).free.expansion.late.road;
    assert.equal(late.roots,false,'The hint restored the bridge automatically');
    assert.equal(late.track,false,'The hint solved the following puzzle');
    assert.ok(await page.evaluate(()=>window.economyPhysical.types['road:touch']>1),'No trusted touch gameplay found at the road');
    await shot('road-finish');
  });
}finally{await browser.close();}

