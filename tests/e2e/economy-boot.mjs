/**
 * Cold trial7 entry, fast skip, in-place reset, interrupted intro and scene replay.
 * Run after tools/economy/prepare-preview.mjs. Counts browser-requested file
 * bodies (no HTTP compression/headers), not a directory or a server estimate.
 * Chromium 390x844, 8be5e25 -> cropped opening: before the first
 * playable action after fast skip, 9,652,902 -> 3,737,402 B of images.
 * The 4 MB cap applies here; walking loads the hero's directional art.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { loadState, reduce, SAVE_KEY } from '../../src/economy/state.js';
import { physicalWalk, watchPhysicalWorld } from './economy-walk.mjs';

const dist=path.resolve(process.env.ECONOMY_DIST || 'dist-economy-preview');
const origin='https://economy-boot.invalid', key=SAVE_KEY+'.trial7';
const distant = /\/(?:city-final\/(?:lab|cellar)_exterior|economy\/world\/(?:riverside|cottage)|economy\/world\/spring\/sleep)[.]webp$/;
const earlyAtlas = /\/(?:hero|warlock)_walk_/;
const protectedSaves={ [SAVE_KEY]:'legacy', [SAVE_KEY+'.trial6']:'trial6', koldovstvo_next_save_v1:'next' };
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});

async function play(seed, check, {holdOutdoor=false}={}){
  const storage={...protectedSaves,...(seed?{[key]:JSON.stringify(seed)}:{})};
  const localStorage=Object.entries(storage).map(([name,value])=>({name,value}));
  // The player's default ignores the system; «Как на устройстве» follows reducedMotion.
  localStorage.push({name:'koldovstvo.economy.motion',value:'auto'});
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,locale:'ru-RU',reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin,localStorage}]}});
  const requests=[], errors=[];
  let releaseOutdoor;
  const outdoor=new Promise(resolve=>{releaseOutdoor=resolve;});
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
    if(holdOutdoor&&distant.test(url.pathname))await outdoor;
    await r.fulfill({path:file});
  });
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
  const read=()=>page.evaluate(k=>JSON.parse(localStorage[k]),key);
  const tap=id=>page.locator('[data-action="'+id+'"]:visible').last().tap();
  // New games open with Goran's knock (state.hook): close it to reach the hut.
  const knock=async()=>{
    const sheet=page.locator('.sheet[data-kind="knock"]');
    await sheet.waitFor();
    assert.match(await sheet.innerText(),/месяц и звезда/);
    assert.equal((await read()).hook,1);
    await page.locator('#eco-modal [data-action="close"]:visible').last().tap();
    await sheet.waitFor({state:'detached'});
  };
  const ready=async(scene=null)=>{
    await page.locator('#eco-world canvas').waitFor();
    await page.waitForFunction(id=>window.economyPhysical.hero?.scene===id,scene);
    assert.equal(await page.locator('#eco-world canvas').count(),1);
    assert.equal(await page.locator('[data-action="start-story"]').count(),0);
    await page.locator('#eco-hud:visible').waitFor();
  };
  try{
    await page.goto(origin+'/');
    await check({page,tap,read,requests,ready,releaseOutdoor,knock});
    for(const [name,value] of Object.entries(protectedSaves))
      assert.equal(await page.evaluate(k=>localStorage[k],name),value,name);
    assert.deepEqual(errors,[]);
  }finally{releaseOutdoor();await page.close();}
}

function budget(requests,label){
  const size=files=>files.reduce((n,f)=>n+f.bytes,0);
  const images=requests.filter(r=>r.type==='image'), total=size(requests), imageBytes=size(images);
  console.log(label,requests.length,'requests,',total,'bytes;',images.length,'images,',imageBytes,'bytes');
  return {total,imageBytes};
}
async function fresh({page,tap,read,requests,ready,knock}){
  async function cleanWeb(){
    const before=await read();
    assert.deepEqual(before.cleaned,[]);
    await physicalWalk(page,{read}).interact('cobweb');
    await page.waitForFunction(k=>JSON.parse(localStorage[k]).cleaned.includes('cobweb'),key);
    const after=await read();
    assert.equal(after.history.length,before.history.length+1);
    assert.equal(after.history.at(-1).type,'CLEAN');
    assert.deepEqual(after.cleaned,['cobweb']);
    await page.locator('#eco-guide').filter({hasText:'Найди обруч для котла'}).waitFor();
  }
  await page.locator('[data-action="start-story"]').waitFor();
  await page.evaluate(()=>Promise.all([document.fonts.ready,...Array.from(document.querySelectorAll('.hero-choice img'),i=>i.decode())]));
  // Also catch a background preload after a quiet picker frame.
  await page.waitForTimeout(750);
  const {total}=budget(requests,'Picker');
  assert.equal(await page.locator('#eco-world canvas').count(),0);
  // The published boot screen adds its cat art and wordmark (~0.13 MB).
  assert.deepEqual(requests.filter(r=>r.type==='image').map(r=>path.basename(r.name)).sort(),
    ['cat-night-start.webp','guild-entry.webp','hero_down.webp','koldovstvo-wordmark-source.webp','warlock_down.webp']);
  assert.ok(total<=1_650_000,'Cold picker exceeds 1.65 MB');
  await tap('choose-warlock');await tap('choose-witch');
  await page.waitForTimeout(500);
  assert.ok(!requests.some(r=>/\/world[-/]|_walk_|\/audio\/(?!E\/tap\.)/.test(r.name)));
  assert.equal((await read()).history.length,0);
  await tap('start-story');await tap('skip-cutscene');await ready();await knock();
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(500);
  const {imageBytes}=budget(requests,'First actionable hut (direct skip), cumulative');
  // The opening knock (Goran's sheet) is the first panel, so the shared parchment,
  // Goran's portrait and the hurt robin (~0.4 MB) now load here, not at the first chore.
  assert.ok(imageBytes<=4_400_000,'Cold hut exceeds 4.4 MB of images');
  assert.ok(requests.some(r=>r.name.endsWith('/hut-room.webp')));
  assert.ok(!requests.some(r=>distant.test(r.name)||earlyAtlas.test(r.name)||/\/(?:mercy-witch|moonlit-porch)[.]webp$/.test(r.name)));
  await cleanWeb();
  budget(requests,'After removing the cobweb, cumulative');
  assert.ok(requests.some(r=>r.name.includes('/hero_walk_')));
  assert.ok(!requests.some(r=>distant.test(r.name)||r.name.includes('/warlock_walk_')));
  const first=await read();
  assert.equal(first.hero,'witch');
  await page.reload();await ready();
  assert.deepEqual((await read()).history,first.history);
  await tap('menu');await tap('reset');await tap('reset-confirm');
  await page.locator('[data-action="start-story"]').waitFor();
  assert.equal(await page.locator('#eco-world canvas').count(),0);
  assert.equal((await read()).history.length,0);
  await tap('choose-warlock');await tap('start-story');await tap('skip-cutscene');await ready();await knock();
  assert.equal((await read()).hero,'warlock');
  await cleanWeb();
  assert.ok(requests.some(r=>r.name.includes('/warlock_walk_')));
  console.log('PASS new game, fast skip, cleanup, reload, reset and switch hero');
}

async function fullIntroAndCrossing({page,tap,read,ready,requests,releaseOutdoor,knock}){
  await tap('choose-warlock');await tap('start-story');
  const movie=page.locator('#eco-exile-animation');
  for(const [step,art] of ['guild-exile','mercy-warlock','guild-entry','moonlit-porch'].entries()){
    await page.locator('#eco-cutscene-card[data-step="'+step+'"]').waitFor();
    const current=movie.locator('.eco-dream.is-current');
    assert.equal(await current.getAttribute('data-art'),art);
    const [url,width,height]=await current.locator('img').evaluate(async img=>{
      await img.decode();return [img.currentSrc,img.naturalWidth,img.naturalHeight];
    });
    assert.ok(url.endsWith('/'+art+'.webp') && width>=720 && height>=1280);
    await tap('cutscene-next');
  }
  await ready();await knock();
  const walk=physicalWalk(page,{read});
  // The cobweb and the broom are optional now; the hoop in the rubbish ends the hut.
  for(const id of ['cobweb','broom','rubbish']){
    await walk.interact(id);
    await page.waitForFunction(([k,id])=>JSON.parse(localStorage[k]).cleaned.includes(id),[key,id]);
    await page.waitForTimeout(650);
    // Finishing the last task can start the outdoor preload. It must not
    // be a requirement for using the house or any of the three tasks.
    if(id!=='rubbish')assert.ok(!requests.some(r=>distant.test(r.name)));
  }
  const clean=await read();
  assert.deepEqual(clean.cleaned,['cobweb','broom','rubbish']);
  assert.equal(clean.stage,'repair');
  // Keep the large exterior assets unavailable until the movement reaches
  // the edge of the opening crop. The old picture stays drawable and the
  // pending route then continues, without re-tapping or changing the save.
  await walk.walkGround({x:900,y:5090},20);
  const surface=page.locator('#eco-world canvas');
  await page.keyboard.down('ArrowUp');
  try{
    await page.locator('#eco-world canvas[data-awaiting-trail]').waitFor();
    await page.locator('.world-trail-status:visible').waitFor();
    const stopped=await walk.pos(), still=await surface.evaluate(c=>c.toDataURL());
    await page.waitForTimeout(450);
    const current=await walk.pos();
    assert.deepEqual([current.x,current.y],[stopped.x,stopped.y]);
    assert.equal(await surface.evaluate(c=>c.toDataURL()),still,'Waiting drew a different or blank frame');
    assert.ok(requests.some(r=>distant.test(r.name)));
    releaseOutdoor();
    await page.waitForFunction(()=>window.economyPhysical.hero?.y<4740);
    await page.locator('.world-trail-status').waitFor({state:'hidden'});
  }finally{await page.keyboard.up('ArrowUp');}
  assert.ok((await walk.walkGround({x:900,y:5110},35)).y>5075);
  assert.deepEqual((await read()).history,clean.history);
  assert.equal(await surface.count(),1);
  console.log('PASS full intro, slow outdoor load without a blank frame, indoor/outdoor roundtrip');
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
    await play(seed,async({page,tap,read,ready,requests})=>{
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
      else assert.ok(!requests.some(r=>/\/hut-(?:room|boat)[.]webp$/.test(r.name)),'Full resume requested opening-only art');
      console.log('PASS cold resume:',id,after.history.length,'events');
    });
  }
}
try{
  await play(null,fresh);
  await play(null,fullIntroAndCrossing,{holdOutdoor:true});
  await resume();
}finally{await browser.close();}
