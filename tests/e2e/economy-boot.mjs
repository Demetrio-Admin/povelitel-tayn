/**
 * Cold trial7 entry, fast skip, in-place reset, interrupted intro and scene replay.
 * Run after tools/economy/prepare-preview.mjs. Counts browser-requested file
 * bodies (no HTTP compression/headers), not a directory or a server estimate.
 * Chromium 390x844, 429c3df -> deferred boot:
 *   picker 11,196,940 -> 1,471,174 B; 126 -> 3 images (9,856,693 -> 277,676 B).
 *   first hut, cumulative 12,512,777 -> 11,604,097 B (9,652,902 B of art).
 * The budget applies only to the picker; the hut loads the starter map.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { loadState, reduce, SAVE_KEY } from '../../src/economy/state.js';
import { physicalWalk, watchPhysicalWorld } from './economy-walk.mjs';

const dist=path.resolve(process.env.ECONOMY_DIST || 'dist-economy-preview');
const origin='https://economy-boot.invalid', key=SAVE_KEY+'.trial7';
const protectedSaves={ [SAVE_KEY]:'legacy', [SAVE_KEY+'.trial6']:'trial6', koldovstvo_next_save_v1:'next' };
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});

async function play(seed, check){
  const storage={...protectedSaves,...(seed?{[key]:JSON.stringify(seed)}:{})};
  const localStorage=Object.entries(storage).map(([name,value])=>({name,value}));
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ru-RU',
    storageState:{cookies:[],origins:[{origin,localStorage}]}});
  const requests=[], errors=[];
  page.setDefaultTimeout(20000);
  await page.addInitScript(watchPhysicalWorld);
  if(seed)await page.clock.setFixedTime(new Date(seed.now));
  await page.route('**/*',async r=>{
    const url=new URL(r.request().url()), file=path.resolve(dist,url.pathname==='/'?'index.html':'.'+url.pathname);
    if(url.origin!==origin||path.relative(dist,file).startsWith('..')){
      errors.push('Unexpected request: '+url.href);return r.abort();
    }
    const stat=await fs.stat(file).catch(()=>null);
    if(!stat?.isFile()){errors.push('Missing: '+url.pathname);return r.fulfill({status:404});}
    requests.push({name:url.pathname,bytes:stat.size,type:r.request().resourceType()});
    await r.fulfill({path:file});
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
  const read=()=>page.evaluate(k=>JSON.parse(localStorage[k]),key);
  const tap=id=>page.locator('[data-action="'+id+'"]:visible').last().tap();
  const ready=async(scene=null)=>{
    await page.locator('#eco-world canvas').waitFor();
    await page.waitForFunction(id=>window.economyPhysical.hero?.scene===id,scene);
    assert.equal(await page.locator('#eco-world canvas').count(),1);
    assert.equal(await page.locator('[data-action="start-story"]').count(),0);
    await page.locator('#eco-hud:visible').waitFor();
  };
  try{
    await page.goto(origin+'/');
    await check({page,tap,read,requests,ready});
    for(const [name,value] of Object.entries(protectedSaves))
      assert.equal(await page.evaluate(k=>localStorage[k],name),value,name);
    assert.deepEqual(errors,[]);
  }finally{await page.close();}
}

function budget(requests,label){
  const size=files=>files.reduce((n,f)=>n+f.bytes,0);
  const images=requests.filter(r=>r.type==='image');
  console.log(label,requests.length,'requests,',size(requests),'bytes;',images.length,'images,',size(images),'bytes');
  return size(requests);
}
async function fresh({page,tap,read,requests,ready}){
  async function cleanWeb(){
    const before=await read();
    assert.deepEqual(before.cleaned,[]);
    await physicalWalk(page,{read}).interact('cobweb');
    await page.waitForFunction(k=>JSON.parse(localStorage[k]).cleaned.includes('cobweb'),key);
    const after=await read();
    assert.equal(after.history.length,before.history.length+1);
    assert.equal(after.history.at(-1).type,'CLEAN');
    assert.deepEqual(after.cleaned,['cobweb']);
    await page.locator('#eco-guide').filter({hasText:'Разбери хлам'}).waitFor();
  }
  await page.locator('[data-action="start-story"]').waitFor();
  await page.evaluate(()=>Promise.all([document.fonts.ready,...Array.from(document.querySelectorAll('.hero-choice img'),i=>i.decode())]));
  // Also catch a background preload after a quiet picker frame.
  await page.waitForTimeout(750);
  const total=budget(requests,'Picker');
  assert.equal(await page.locator('#eco-world canvas').count(),0);
  assert.deepEqual(requests.filter(r=>r.type==='image').map(r=>path.basename(r.name)).sort(),
    ['guild-entry.webp','hero_down.webp','warlock_down.webp']);
  assert.ok(total<=1_500_000,'Cold picker exceeds 1.5 MB');
  await tap('choose-warlock');await tap('choose-witch');
  await page.waitForTimeout(500);
  assert.ok(!requests.some(r=>/\/world[-/]|_walk_|\/audio\/(?!E\/tap\.)/.test(r.name)));
  assert.equal((await read()).history.length,0);
  await tap('start-story');await tap('skip-cutscene');await ready();
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(500);
  budget(requests,'Hut, cumulative');
  assert.ok(requests.some(r=>r.name.includes('hero_walk_down')));
  assert.ok(!requests.some(r=>r.name.includes('warlock_walk_')));
  await cleanWeb();
  const first=await read();
  assert.equal(first.hero,'witch');
  await page.reload();await ready();
  assert.deepEqual((await read()).history,first.history);
  await tap('menu');await tap('reset');await tap('reset-confirm');
  await page.locator('[data-action="start-story"]').waitFor();
  assert.equal(await page.locator('#eco-world canvas').count(),0);
  assert.equal((await read()).history.length,0);
  await tap('choose-warlock');await tap('start-story');await tap('skip-cutscene');await ready();
  assert.equal((await read()).hero,'warlock');
  assert.ok(requests.some(r=>r.name.includes('warlock_walk_down')));
  await cleanWeb();
  console.log('PASS new game, fast skip, cleanup, reload, reset and switch hero');
}

async function resume(){
  const raw=JSON.parse(await fs.readFile(new URL('../fixtures/economy-forest-bb89b61.json',import.meta.url),'utf8'));
  const load=seed=>loadState({getItem:()=>JSON.stringify(seed)},seed.now);
  // Real journal prefixes, not manually edited scene flags. The fixture
  // predates the town visit, so append its three allowed walking events.
  let final=load(raw);
  for(const [id,target] of [['forest','village'],['village','road'],['road','town']]){
    const next=reduce(final,{type:'EXP_WALK',id,target,now:final.now+50});
    assert.ok(next.ok,next.message);final=next.state;
  }
  for(const id of ['intro','village','garden','mill','chamber','forest','swamp','road','station','town']){
    const end=final.history.findLastIndex(e=>id==='intro'?e.type==='SELECT':e.type==='EXP_WALK'&&e.target===id);
    assert.ok(end>=0,'Missing ledger for '+id);
    const seed={version:raw.version,now:final.history[end].now,history:final.history.slice(0,end+1)};
    const before=load(seed);
    assert.equal(before.history.length,seed.history.length);
    await play(seed,async({page,tap,read,ready})=>{
      if(id==='intro'){
        await page.locator('#eco-exile-animation').waitFor();
        assert.equal((await read()).stage,'expulsion');
        await tap('skip-cutscene');
      }
      const scene=['intro','village'].includes(id)?null:id;
      await ready(scene);
      const after=await read();
      assert.equal(after.free?.expansion?.scene??null,scene);
      for(const field of ['hero','coins','sapphires','xp','inventory'])
        assert.deepEqual(after[field],before[field],id+' '+field);
      assert.deepEqual(after.history,id==='intro'?[...before.history,after.history.at(-1)]:before.history);
      if(id==='intro')assert.equal(after.history.at(-1).type,'INTRO');
      console.log('PASS cold resume:',id,after.history.length,'events');
    });
  }
}
try{await play(null,fresh);await resume();}finally{await browser.close();}
