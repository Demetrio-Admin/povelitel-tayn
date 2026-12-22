/**
 * Genuine bb89b61 replay and a physical route through the old swamp and new
 * east bank. 390 tests the safe channel and paid wax order; 360/1280 test the
 * niche and prepared basket. Only in-game phase/idle deadlines are advanced.
 * Run against a prepared preview; ECONOMY_VIEWPORTS and ECONOMY_SCREENSHOTS
 * are optional. No in-page state writes, cheats, teleports, or reducer calls.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {regionalTargets} from '../../src/economy/lateWorld.js';
import {watchPhysicalWorld,physicalWalk} from './economy-walk.mjs';
import {EXPANSION_PORTALS,SCENE_LAYOUT,SCENE_RESOURCES,sceneNav,sceneWithinReach} from '../../src/economy/expansionWorld.js';
import {SWAMP_MAP,SWAMP_EXTENSION,SWAMP_WORKS,SWAMP_HIDDEN_PLANKS,SWAMP_HOUSE_DOOR_X,swampTargets,inSwampHouse} from '../../src/economy/swampWorld.js';

const dist=path.resolve(process.env.ECONOMY_DIST||fileURLToPath(new URL('../../dist-economy-preview/',import.meta.url)));
const entry=process.env.ECONOMY_ENTRY||'index.html';
const fixture=process.env.ECONOMY_SWAMP_SAVE||new URL('../fixtures/economy-forest-bb89b61.json',import.meta.url);
const seed=JSON.parse(await fs.readFile(fixture,'utf8'));
const origin='https://economy-swamp-preview.invalid', root='koldovstvo.economy.alpha.v1', save=root+'.trial7';
const shotDir=process.env.ECONOMY_SCREENSHOTS;
const trace=!!process.env.ECONOMY_TRACE;
const sizes=[[360,640],[390,844],[1280,800]].filter(([w])=>
  !process.env.ECONOMY_VIEWPORTS||process.env.ECONOMY_VIEWPORTS.split(',').includes(String(w)));
const eOf=s=>s.free.expansion, marsh=s=>eOf(s).swampRegion, wood=s=>eOf(s).forestRegion, road=s=>eOf(s).regional, trade=s=>eOf(s).trade;
const n=(s,item)=>s.inventory[item]||0;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const point=(x,y)=>({x,y});
assert.ok(sizes.length,'No matching swamp viewports');
assert.match(entry,/^[a-zA-Z0-9_-]+\.html$/);
assert.ok(seed.history.some(a=>a.type==='REGION_BUY'&&a.target==='forest'&&a.id==='plot')&&
  seed.history.some(a=>a.type==='REGION_BUY'&&!a.target&&a.id==='courier'),'Fixture is missing real forest/courier progress');
await fs.access(path.join(dist,entry));
if(shotDir)await fs.mkdir(shotDir,{recursive:true});

// Inspect the rendered hero feet, camera scale and artwork, not moved fixtures.
function watchSwamp(){
  const qa=window.swampQA={points:[],art:{},last:0};
  const ctx=CanvasRenderingContext2D.prototype,{drawImage}=ctx;
  ctx.drawImage=function(image,...rest){
    drawImage.call(this,image,...rest);
    if(this.canvas.parentElement?.id!=='eco-world')return;
    const world=window.economyPhysical;
    const src=image.src?.split('/').pop()||'';
    if(src.startsWith('swamp-'))qa.art[src]=(qa.art[src]||0)+1;
    if(!/^(hero|warlock)_(side|up|down|walk)/.test(src)||world.hero?.scene!=='swamp'||qa.last===world.frame)return;
    qa.last=world.frame;
    const h=world.hero,c=this.canvas,m=world.transform;
    const z=m.a*c.clientWidth/c.width,last=qa.points.at(-1);
    if(last&&Math.hypot(last.x-h.x,last.y-h.y)<3&&last.z===z)return;
    if(qa.points.length>4000)qa.points.shift();
    qa.points.push({x:h.x,y:h.y,z,sx:h.screenX/c.width,sy:h.screenY/c.height,vw:c.width/m.a,vh:c.height/m.d});
  };
}

async function play(browser,[width,height]){
  const mobile=width<600, branch=width===390?'safe':'niche', issues=[];
  const sentinels={'koldovstvo_next_save_v1':'untouched-next',[root]:'untouched-legacy'};
  const localStorage=Object.entries({...sentinels,[save]:JSON.stringify(seed),'koldovstvo.economy.motion':'auto',
    'koldovstvo.economy.alpha.settings.trial7':JSON.stringify({music:false,questVisible:false})})
    .map(([name,value])=>({name,value}));
  const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,
    locale:'ru-RU',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin,localStorage}]}});
  const read=()=>page.evaluate(k=>JSON.parse(window.localStorage.getItem(k)),save);
  const el=q=>page.locator(q), ctl=k=>el('[data-action="'+k+'"]:visible').last(), modal=el('#eco-modal');
  const walk=physicalWalk(page,{read,mobile});
  let at='boot';
  const step=(label)=>{at=label;if(trace)console.log(width,branch,at);};
  const click=async target=>{if(mobile)await target.tap();else await target.click();};
  const press=async id=>{step(id);await click(ctl(id));};
  const close=async()=>{if(await ctl('close').isVisible())await press('close');await modal.waitFor({state:'hidden'});};
  const shot=async label=>{if(shotDir)await page.screenshot({path:path.join(shotDir,'swamp-'+width+'-'+label+'.png')});};
  const stable=async()=>page.waitForFunction(()=>window.economyPhysical?.hero&&!window.economyPhysical.hero.moving);
  const away=async at=>{
    const before=await page.evaluate(()=>Date.now());
    if(at>before)await page.clock.setSystemTime(at+150);
    await page.waitForTimeout(875);
  };
  async function replay(){
    const before=await read();
    await page.reload();await stable();
    const after=await read();
    assert.deepEqual(after.history,before.history,'Replay lost/duplicated a transaction');
    assert.deepEqual(road(after).owned,road(before).owned,'Replay changed existing Road purchases');
    return after;
  }
  async function event(type,fields,act){
    const before=await read();
    await act();
    await page.waitForFunction(([k,start,type,fields])=>JSON.parse(window.localStorage[k]).history.slice(start)
      .some(a=>a.type===type&&Object.entries(fields).every(([f,v])=>a[f]===v)),
      [save,before.history.length,type,fields],{timeout:18000});
    const s=await read(), receipts=s.history.slice(before.history.length)
      .filter(a=>a.type===type&&Object.entries(fields).every(([f,v])=>a[f]===v));
    assert.equal(receipts.length,1);
    return {s,before,receipt:receipts[0]};
  }
  async function travel(to){
    const before=await read(),prev=eOf(before).scene;
    const destination=SCENE_LAYOUT[prev]?.exit.destination,exit=prev&&to===(destination||'village');
    const door=prev?SCENE_LAYOUT[prev].controls[exit?'scene-exit':'passage-'+to]:EXPANSION_PORTALS[to];
    assert.ok(door,'No passage from '+prev+' to '+to);
    step((prev||'village')+' → '+to);
    await walk.approach(door.id);
    const hit=prev?door:point(door.x+door.signOffset[0],door.y+door.signOffset[1]);
    const {s}=await event('EXP_WALK',{id:prev||'village'},()=>walk.tapPoint(hit));
    const next=to==='village'?null:to;
    assert.equal(eOf(s).scene,next);
    await page.waitForFunction(id=>window.economyPhysical.hero?.scene===id,next);
    await close();
  }
  async function regionMark(action,where){
    const before=await read(),p=await walk.pos();
    await press(action);
    await el('#eco-world canvas[data-suggestion="'+where+'"]').waitFor();
    await page.waitForTimeout(650);
    const q=await walk.pos();
    assert.ok(!q.moving&&q.scene===p.scene&&gap(p,q)<1,'A journal mark moved the player');
    assert.deepEqual((await read()).history,before.history);
  }
  const button=(type,fields={},target='swamp')=>modal.locator('button[data-event="REGION_'+type+'"]'+
    (target?'[data-target="'+target+'"]':'')+Object.entries(fields).map(([k,v])=>'[data-'+k+'="'+v+'"]').join('')+':visible');
  const regionAction=async(type,fields={})=>{
    step('REGION_'+type+' '+JSON.stringify(fields));
    const b=button(type,fields);
    assert.equal(await b.count(),1,'Expected one REGION_'+type+' control for '+JSON.stringify(fields));
    assert.ok(await b.isEnabled(),type+' unavailable: '+await b.innerText());
    return event('REGION_'+type,{target:'swamp',...fields},()=>click(b));
  };
  async function uncut(){
    const invalid=await modal.locator('.sheet:visible').evaluate(node=>{
      const bounds=document.querySelector('#eco-app').getBoundingClientRect();
      return [...node.querySelectorAll('button')].filter(b=>{
        const box=b.getBoundingClientRect();
        return box.width&&(box.left<bounds.left-2||box.right>bounds.right+2||b.scrollWidth>b.clientWidth+3);
      }).map(b=>b.textContent.trim());
    });
    assert.deepEqual(invalid,[],'Clipped swamp controls');
  }
  async function visit(id,{door=false}={}){
    step('swamp / '+id);
    const before=await read(),e=eOf(before);
    assert.equal(e.scene,'swamp');
    const p=swampTargets(e).find(p=>p.id==='swamp-'+id);
    assert.ok(p,'No swamp-'+id+' in world');
    await walk.approach(p.id);
    const start=await walk.pos();
    await walk.interact(p.id);
    if(door){
      await page.waitForFunction(q=>{
        const h=window.economyPhysical.hero;
        return h.scene==='swamp'&&!h.moving&&Math.hypot(h.x-q.x,h.y-q.y)<8;
      },p.door);
      const stop=await walk.pos();
      assert.ok(gap(start,stop)>35,'Did not physically cross '+id);
      assert.equal(inSwampHouse(stop,e),id==='house');
      assert.ok(await modal.isHidden(),'Physical door opened a modal');
    }else{
      await modal.locator('.sheet:has([data-region="swamp"][data-region-section="'+id+'"])').waitFor();
      await uncut();
    }
    assert.deepEqual((await read()).history,before.history,'Reaching '+id+' committed a transaction');
  }
  async function buy(id,price){
    await visit(id);await shot('before-'+id);
    const {s,before}=await regionAction('BUY',{id});
    assert.equal(before.coins-s.coins,price);
    assert.ok(marsh(s).owned[id]);
    await modal.waitFor({state:'hidden'});await page.waitForTimeout(280);
    await shot('built-'+id);
  }
  async function gather(id,item=id){
    const before=await read(),ready=eOf(before).nodes?.[id];
    if(typeof ready==='number')await away(ready);
    await walk.approach(id);
    const {s}=await event('EXP_GATHER',{id},()=>walk.interact(id));
    assert.equal(n(s,item)-n(before,item),id==='marshreed'?2:1);
    await close();
  }

  try{
    page.setDefaultTimeout(25000);
    await page.addInitScript(watchPhysicalWorld);await page.addInitScript(watchSwamp);
    await page.clock.install({time:new Date(seed.now)});
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url()), filename=path.resolve(dist,url.pathname==='/'?entry:'.'+url.pathname);
      if(url.origin!==origin||path.relative(dist,filename).startsWith('..')||r.request().method()!=='GET'){
        issues.push('Unexpected request: '+url.pathname);return r.abort();
      }
      try{await r.fulfill({path:filename});}catch{issues.push('Missing: '+url.pathname);await r.fulfill({status:404});}
    });
    page.on('pageerror',error=>issues.push(error.message));
    page.on('console',message=>{if(message.type()==='error')issues.push(message.text());});
    await page.goto(origin+'/');
    await el('#eco-app[data-journey="trial7"]').waitFor();await stable();
    assert.match(await page.title(),/^Колдовство$/);
    assert.equal(await el('vite-error-overlay, nextjs-portal').count(),0);
    const initial=await read(), oldRoad=road(initial), oldForest=wood(initial);
    assert.deepEqual(initial.history,seed.history,'Cannot replay the genuine v19 profile');
    assert.ok(eOf(initial).late.station.done&&eOf(initial).swamp.owl&&oldRoad.owned.courier&&oldRoad.sold>0);
    assert.ok(oldForest.owned.plot&&oldForest.bonusWater);
    assert.deepEqual(marsh(initial)?.owned??{},{});
    assert.equal(eOf(initial).scene,'forest');
    await game({page,branch,read,step,press,close,shot,walk,away,replay,event,travel,regionMark,
      regionAction,button,visit,buy,gather,modal,el,ctl,uncut,click,oldRoad,oldForest});
    assert.deepEqual(await page.evaluate(k=>Object.fromEntries(k.map(name=>[name,window.localStorage[name]])),Object.keys(sentinels)),sentinels);
    assert.deepEqual(issues,[]);
    console.log('PASS swamp',width,height,branch,(await read()).history.length,'events');
  }catch(error){
    await shot('failure').catch(()=>{});
    if(shotDir)await fs.writeFile(path.join(shotDir,'swamp-'+width+'-save.json'),JSON.stringify(await read().catch(()=>null)));
    console.error('FAIL swamp',width,at,issues,await walk.pos().catch(()=>null),
      (await el('body').innerText().catch(()=>'')).slice(-1500));
    throw error;
  }finally{await page.context().close();}
}

async function game(T){
  const {page,branch,read,step,press,close,shot,walk,away,replay,event,travel,regionMark,
    regionAction,button,visit,buy,gather,modal,el,ctl,uncut,click,oldRoad,oldForest}=T;
  const original=await read(), safe=branch==='safe';
  assert.ok(original.coins>=310,'Test fixture did not earn enough to build the swamp');
  const cycle=1440000,epoch=original.history.find(a=>a.type==='EXPANSION_START').now;
  const now=()=>page.evaluate(()=>Date.now());
  async function phase(name){
    const time=await now(),within=(time-epoch)%cycle;
    const [min,max]=name==='evening'?[14,18]:[4,14];
    if(within<min*60000||within>(max*60000-45000)){
      const currentDay=time-within, next=currentDay+(min*60000+16000)+(within>=min*60000?cycle:0);
      await away(next);
    }
    await el('#eco-sky[data-phase="'+name+'"]').waitFor({state:'attached'});
  }
  async function familiar(id){
    if(eOf(await read()).active===id)return;
    await press('exp-familiars');await event('EXP_FAMILIAR',{id},()=>press('exp-familiar-'+id));await close();
  }
  async function spell(site,magic,choice){
    step('world spell '+magic+' at '+site);
    await walk.approach('swamp-'+site);
    await press('palette');await press('spell-'+magic);
    const result=await event('REGION_EVENT',{target:'swamp',id:'lights',choice},()=>walk.interact('swamp-'+site));
    assert.ok(await modal.isHidden(),'Direct spell opened a second menu');
    return result;
  }
  const owned=id=>modal.locator('[data-region-project="'+id+'"]');
  const block=(grid,x,y)=>{
    const i=Math.round((x-grid.x)/grid.cell),j=Math.round((y-grid.y)/grid.cell);
    return i<0||j<0||i>=grid.cols||j>=grid.rows||!!grid.blocked[i+j*grid.cols];
  };

  if(n(original,'resin')<(safe?2:1)){
    await travel('village');
    await walk.approach('resin1');await press('palette');await press('spell-fire');
    const resin=await event('CAST',{target:'resin1',spell:'fire'},()=>walk.interact('resin1'));
    assert.ok(n(resin.s,'resin')>n(resin.before,'resin'));await close();
    await travel('forest');
  }
  await press('menu');await press('atlas');await press('atlas-swamp');
  assert.match(await modal.locator('.atlas-info').innerText(),/лес.*болота/is);
  assert.equal(await modal.locator('button[data-event^="REGION_"]').count(),0);
  await uncut();await shot('atlas-offsite');
  await regionMark('atlas-mark','passage-swamp');
  await travel('swamp');

  // The old resources have moved with their ruins onto the larger bank.
  await walk.approach('astraldust');
  const originalView=await walk.pos();
  const dust=SCENE_RESOURCES.swamp.find(p=>p.id==='astraldust');
  assert.ok(originalView.x>SWAMP_EXTENSION.x&&sceneWithinReach(originalView,dust),'Did not reach the ruins on foot');
  await shot('original-ruins');
  await gather('mistflower');
  if(safe)await gather('mistflower');
  await gather('marshreed');
  await walk.approach('herbalist');await shot('original-herbalist');
  const preGate=await read(), wet=sceneNav('swamp',eOf(preGate));
  assert.ok(block(wet,1018,910)&&block(wet,1018,1400),'Open water beside the bridge is walkable');
  assert.ok(!block(wet,1018,1174),'The deck does not span the channel');
  await press('menu');await press('atlas');
  assert.equal(await ctl('atlas-swamp').getAttribute('aria-current'),'location');
  assert.equal(await ctl('atlas-mark-swamp-house').count(),0);
  await shot('atlas-entrance');await regionMark('atlas-mark-swamp-outpost','swamp-outpost');
  const firstFrame=await page.evaluate(()=>window.swampQA.points.length);
  await visit('outpost',{door:true});
  await shot('arrive-east');
  const joined=await page.evaluate(i=>window.swampQA.points.slice(i),firstFrame);
  assert.ok(joined.some(p=>p.x<650)&&joined.some(p=>Math.abs(p.x-1018)<24&&Math.abs(p.y-1174)<60)&&
    joined.some(p=>p.x>=SWAMP_EXTENSION.x),'No physical footsteps crossed the bridge');
  const scale=joined[0].z;
  assert.ok(joined.every(p=>Math.abs(p.vw-720)<2&&Math.abs(p.z-scale)<.002),'Bridge rescaled the hero');
  const deck=joined.filter(p=>p.x>760&&p.x<1272);
  assert.ok(deck.length>18&&deck.every(p=>Math.abs(p.y-1174)<60),'Footsteps missed the painted bridge');
  const origin=p=>p.x-p.sx*p.vw;
  for(let i=1;i<joined.length;i++){
    const a=joined[i-1],b=joined[i];
    assert.ok(gap(a,b)<55,'Teleport replaced a real bridge crossing');
    assert.ok(Math.abs(origin(a)-origin(b))<=gap(a,b)+1,'Camera jumped across the bridge');
  }
  await press('menu');await press('atlas');
  assert.equal(await ctl('atlas-mark-swamp-house').count(),1);
  await shot('atlas-outpost');await close();

  const order={id:'swamp-wax'};
  await visit('contracts');
  assert.ok(await button('ACCEPT',order).isEnabled(),'Wax order requires constructing a building');
  assert.deepEqual(marsh(await read())?.owned??{},{});
  await close();
  await phase('day');await visit('view-lower');
  assert.ok(!(await button('EVENT',{id:'lights',choice:'look-lower'}).count())||
    await button('EVENT',{id:'lights',choice:'look-lower'}).isDisabled(),'A new apparition started before dusk');
  await close();await phase('evening');await visit('view-lower');
  const first=await regionAction('EVENT',{id:'lights',choice:'look-lower'});
  assert.deepEqual(marsh(first.s).lights.views,['lower']);
  assert.equal(first.s.coins,first.before.coins);
  await close();

  // Started work can be resumed tomorrow. The old owl and Astral remain
  // alternatives; selection/interaction through the palette is tested too.
  await phase('day');await familiar('owl');
  await visit('view-upper');
  const observed=await regionAction('EVENT',{id:'lights',choice:'look-upper'});
  assert.deepEqual(marsh(observed.s).lights.views,['lower','upper']);
  const hidden=swampTargets(eOf(observed.s));
  assert.ok(!hidden.some(p=>p.id.startsWith('swamp-lantern-')));
  const inaccessible=sceneNav('swamp',eOf(observed.s));
  const planks=SWAMP_HIDDEN_PLANKS[0].pts, midst=planks[Math.floor(planks.length/2)];
  assert.ok(block(inaccessible,...midst),'Unrevealed route could be walked through');
  if(safe){await close();await spell('view-upper','astral','astral');}
  else{await regionAction('EVENT',{id:'lights',choice:'owl'});await close();}
  assert.ok(marsh(await read()).lights.revealed);
  await visit('false-light');
  assert.equal(await button('EVENT',{id:'lights'}).count(),0,'The false light was a paid target');
  await shot('false-light');await close();
  await visit('lantern-ring');await shot('ring-anchor');
  const mistaken=await read();
  await click(button('EVENT',{id:'lights',choice:'miss-ring'}));
  await page.waitForTimeout(500);
  assert.deepEqual((await read()).history,mistaken.history,'A wrong reflection changed the ledger');
  const one=await regionAction('EVENT',{id:'lights',choice:'align-ring'});
  assert.deepEqual(marsh(one.s).lights.lanterns,['ring']);
  assert.ok(!swampTargets(eOf(one.s)).some(p=>p.id==='swamp-niche'));
  await close();
  const two=await spell('lantern-notch','telekinesis','align-notch');
  assert.ok(marsh(two.s).boards);
  assert.deepEqual(marsh(two.s).lights.lanterns,['ring','notch']);
  const open=sceneNav('swamp',eOf(two.s));
  assert.ok(!block(open,...midst),'Aligned lamps did not expose actual planks');
  await visit(safe?'channel':'niche');await shot('aligned-route');
  const decided=await regionAction('EVENT',{id:'lights',choice:branch});
  assert.equal(marsh(decided.s).lights.route,branch);
  assert.equal(n(decided.s,'astraldust')-n(decided.before,'astraldust'),safe?0:1);
  assert.equal(decided.s.coins,decided.before.coins);
  await close();
  await visit(safe?'niche':'channel');
  assert.equal(await button('EVENT',{id:'lights',choice:safe?'niche':'safe'}).count(),0,'The second route could still be claimed');
  await close();

  let contract=null;
  await visit('contracts');
  if(safe){
    const signed=await regionAction('ACCEPT',order);
    contract=trade(signed.s).contracts[order.id];
    assert.deepEqual([contract.net,contract.xp,contract.item,contract.n],[68,14,'reedwax',1]);
    assert.ok(await button('DELIVER',order).isDisabled());
  }else{
    assert.equal(await button('ACCEPT',order).count(),0,'The niche did not use the single swamp order slot');
  }
  await shot('swamp-contracts');await close();

  await buy('plot',75);await buy('house',140);await buy('stall',95);
  assert.equal((await read()).coins,original.coins-310);
  await visit('stall');
  assert.ok(await button('BUY',{id:'seller'}).isDisabled());await close();
  await visit('plot');
  assert.ok(await button('BUY',{id:'gardener'}).isDisabled());
  const planted=await regionAction('PLANT'),crop=marsh(planted.s).crop;
  assert.equal(n(planted.before,'marshreed')-n(planted.s,'marshreed'),1);
  assert.equal(crop.at-planted.s.now,180000);
  assert.ok(await button('HARVEST').isDisabled());await close();
  const resumed=await replay();
  assert.deepEqual(marsh(resumed).crop,crop);
  assert.ok(marsh(resumed).boards,'Bridge went away after reloading');
  if(contract)assert.deepEqual(trade(resumed).contracts[order.id],contract);
  await visit('plot');await away(crop.at);
  const reaped=await regionAction('HARVEST');
  assert.equal(n(reaped.s,'marshreed')-n(reaped.before,'marshreed'),3);
  assert.doesNotMatch(await owned('gardener').innerText(),/сначала собери урожай/i);
  await shot('reed-harvest');await close();
  await visit('house',{door:true});await shot('inside-stilt-home');
  const x=SWAMP_HOUSE_DOOR_X, {y}=SWAMP_WORKS.house, roads=sceneNav('swamp',eOf(await read()));
  assert.ok(!block(roads,x,y-10)&&block(roads,x-112,y-10)&&block(roads,x+112,y-10),'Walk through the house walls or a blocked door');
  await visit('stock');
  const localReed={item:'marshreed',choice:'one'};
  const stored=await regionAction('DEPOSIT',localReed);
  assert.equal(marsh(stored.s).stock.marshreed,1);
  assert.deepEqual(eOf(stored.s).storage,eOf(stored.before).storage);
  await press('region-tab-house');
  const vault=modal.locator('.catalog-owned[data-owned-scope="swamp-house"]');
  await vault.locator('summary').waitFor();
  if(await vault.getAttribute('open')===null)await click(vault.locator('summary'));
  assert.equal(await vault.locator('[data-region-project="house"]').count(),1);
  assert.equal(await button('BUY',{id:'house'}).count(),0);
  assert.ok(await modal.locator('.catalog-stock .is-sapphire').count()>0);
  await shot('bought-upgrades');await close();

  async function batch(first){
    await visit('brew');
    const {s,before}=await regionAction('BREW'),brew=marsh(s).brew;
    assert.equal(brew.at-s.now,80000);
    assert.equal(n(before,'marshreed')-n(s,'marshreed'),first?1:2);
    assert.equal(n(before,'mistflower')-n(s,'mistflower'),1);
    assert.equal(n(before,'resin')-n(s,'resin'),1);
    assert.ok(!marsh(s).stock.marshreed&&await button('COLLECT').isDisabled());
    await shot('wax-in-cauldron');await close();
    if(first){
      await visit('exit',{door:true});
      assert.deepEqual(marsh(await replay()).brew,brew);
      await visit('house',{door:true});
    }
    await visit('brew');await away(brew.at);
    const made=await regionAction('COLLECT');
    assert.equal(n(made.s,'reedwax')-n(made.before,'reedwax'),1);
    await close();
  }
  await batch(true);await visit('exit',{door:true});
  if(contract){
    await visit('contracts');
    const paid=await regionAction('DELIVER',order);
    assert.equal(paid.s.coins-paid.before.coins,68);
    assert.equal(paid.s.xp-paid.before.xp,14);
    assert.equal(await button('DELIVER',order).count(),0);
    assert.equal(await button('ACCEPT',order).count(),0);
    await close();
    await visit('house',{door:true});await batch(false);await visit('exit',{door:true});
  }
  const closeups=(await page.evaluate(()=>window.swampQA.points)).filter(p=>Math.abs(p.x-x)<90&&Math.abs(p.y-y)<100);
  assert.ok(closeups.length>=24&&closeups.some(p=>p.y<y-25)&&closeups.some(p=>p.y>y+18),'No real stilt-house crossings');
  assert.ok(closeups.every(p=>Math.abs(p.z-scale)<.002),'House zoomed instead of following the player');
  const cameraDrift=Math.max(...closeups.map(p=>{
    const ox=Math.max(0,Math.min(SWAMP_MAP.width-p.vw,p.x-p.vw/2));
    const oy=Math.max(0,Math.min(SWAMP_MAP.height-p.vh,p.y-p.vh*.62));
    return Math.max(Math.abs(p.sx-(p.x-ox)/p.vw),Math.abs(p.sy-(p.y-oy)/p.vh));
  }));
  assert.ok(cameraDrift<.004,'Stilt home pulled camera off its normal clamp: '+cameraDrift);

  // Personal visitors still need 45 seconds with the game open; time travel
  // is never used while a sale is pending. Skip only a nearly expired shift.
  const quote=await read();
  if(trade(quote).resetAt-quote.now<200000)await away(trade(quote).resetAt+400);
  const available=trade(await read()).demand;
  await visit('stall');assert.match(await modal.innerText(),new RegExp('Спрос общий: '+available+'/24'));
  const stock=await regionAction('STOCK',{item:'reedwax',choice:'one'});
  assert.equal(marsh(stock.s).shelf.reedwax,1);
  assert.equal(stock.s.coins,stock.before.coins);
  assert.equal(marsh(stock.s).nextAt-stock.s.now,45000);
  await shot('wax-on-shelf');await close();
  step('wait for actual swamp customer');
  const sold=await event('REGION_SERVE',{target:'swamp'},()=>
    page.waitForFunction(k=>JSON.parse(window.localStorage[k]).free.expansion.swampRegion.sold===1,save,{timeout:85000}));
  assert.equal(sold.s.coins-sold.before.coins,50);
  assert.equal(trade(sold.before).demand-trade(sold.s).demand,8);
  assert.equal(road(sold.s).sold,oldRoad.sold);
  await visit('stall');
  assert.doesNotMatch(await owned('seller').innerText(),/лично продай первый флакон/i);await close();
  const afterSale=trade(await read()).demand;

  // Dispatch a real swamp item via the already hired Road courier. Physically
  // reach his other pickup before the 120 second trip finishes.
  await visit('house',{door:true});await visit('stock');
  const parcel={item:'marshreed',choice:'one'};
  await regionAction('DEPOSIT',parcel);
  const shipped=await regionAction('SHIP',parcel),cargo=marsh(shipped.s).cargo;
  assert.equal(cargo.item,'marshreed');
  assert.equal(cargo.n,1);
  assert.equal(cargo.at-shipped.s.now,120000);
  const central=eOf(shipped.s).storage.chest.marshreed||0;
  assert.equal(central,eOf(shipped.before).storage.chest.marshreed||0);
  await shot('courier-swamp');await close();
  await visit('exit',{door:true});await visit('trail',{door:true});await travel('forest');
  await travel('village');await travel('road');
  await walk.approach('reg-stall');await walk.interact('reg-stall');
  assert.match(await modal.innerText(),new RegExp('Спрос общий: '+afterSale+'/24'));
  await shot('one-demand-pool');await close();
  await walk.approach('reg-house');await walk.interact('reg-house');
  const roadDoor=regionalTargets(eOf(await read())).find(p=>p.id==='reg-house').door;
  await page.waitForFunction(q=>{const h=window.economyPhysical.hero;return h&&!h.moving&&Math.hypot(h.x-q.x,h.y-q.y)<8;},roadDoor);
  await walk.approach('reg-stock');await walk.interact('reg-stock');
  assert.deepEqual(marsh(await read()).cargo,cargo,'The courier reached Road outside the exclusivity test window');
  const second=button('SHIP',{item:'dust'},null);
  assert.ok(!await second.count()||await second.first().isDisabled(),'Two regions could send parcels simultaneously');
  assert.equal(road(await read()).stock.dust,1);
  await shot('courier-shared-lock');await close();await away(cargo.at);
  const delivered=await replay();
  assert.equal(marsh(delivered).cargo,null);
  assert.equal(marsh(delivered).shipments,1);
  assert.equal(eOf(delivered).storage.chest.marshreed||0,central+1);

  // Repeat visits cannot collect a second reward, and boards stay traversable.
  await travel('village');await travel('forest');await travel('swamp');
  await visit('outpost',{door:true});await phase('day');await familiar('kapel');
  if(!safe){await away(trade(await read()).resetAt+400);await phase('day');}
  await visit('basket-current');
  await regionAction('EVENT',{id:'basket',choice:'trace'});await close();
  await visit('basket-ring');
  await regionAction('EVENT',{id:'basket',choice:'pull'});await close();
  await visit('basket-current');await shot('basket-choice');
  const picked=await regionAction('EVENT',{id:'basket',choice:safe?'return':'sow'});
  assert.equal(picked.s.coins,picked.before.coins);
  assert.equal(marsh(picked.s).basket,safe?'returned':'sown');
  if(!safe)assert.ok(marsh(picked.s).crop);
  await close();
  const end=await replay();
  await visit('basket-current');
  assert.equal(await button('EVENT',{id:'basket',choice:'return'}).count(),0);
  assert.equal(await button('EVENT',{id:'basket',choice:'sow'}).count(),0);
  assert.ok(marsh(end).boards&&!block(sceneNav('swamp',eOf(end)),...midst),'Side trail regressed after a shift');
  assert.equal(eOf(end).storage.chest.marshreed||0,central+1);
  assert.deepEqual(road(end).owned,oldRoad.owned);
  assert.deepEqual(road(end).stock,oldRoad.stock);
  assert.deepEqual(wood(end).owned,oldForest.owned);
  assert.equal(wood(end).bonusWater,oldForest.bonusWater);
  assert.equal(marsh(end).sold,1);
  assert.deepEqual(marsh(end).owned,{plot:true,house:true,stall:true});
  console.log('Swamp',branch,': one parcel, +50 coins/−8 demand; coins',original.coins,'→',end.coins,
    '; camera',closeups.length,'steps and max drift '+(cameraDrift*100).toFixed(3)+'%');
  await close();
}

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
try{for(const size of sizes)await play(browser,size);}
finally{await browser.close();}
