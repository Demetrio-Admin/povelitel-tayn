/**
 * Replay a real f74c7f9 save, then play the western clearing by touch/mouse.
 * Run after prepare-preview.mjs. ECONOMY_VIEWPORTS and ECONOMY_SCREENSHOTS are
 * optional. At 360/1280 the private-water/pollen branch is tested, at 390 the
 * public-water/leave branch. All visits/sales run in real time; only idle
 * weather, respawn, growth and brewing deadlines are advanced.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {watchPhysicalWorld,physicalWalk} from './economy-walk.mjs';
import {EXPANSION_PORTALS,SCENE_LAYOUT,sceneNav} from '../../src/economy/expansionWorld.js';
import {FOREST_MAP,FOREST_WORKS,forestTargets,inForestHouse,inForestClearing} from '../../src/economy/forestWorld.js';

const dist=path.resolve(process.env.ECONOMY_DIST||fileURLToPath(new URL('../../dist-economy-preview/',import.meta.url)));
const entry=process.env.ECONOMY_ENTRY||'index.html';
const fixture=process.env.ECONOMY_FOREST_SAVE||new URL('../fixtures/economy-road-f74c7f9.json',import.meta.url);
const seed=JSON.parse(await fs.readFile(fixture,'utf8'));
const origin='https://economy-forest-preview.invalid', root='koldovstvo.economy.alpha.v1', save=root+'.trial7';
const shotDir=process.env.ECONOMY_SCREENSHOTS;
const trace=!!process.env.ECONOMY_TRACE;
const sizes=[[360,640],[390,844],[1280,800]].filter(([w])=>
  !process.env.ECONOMY_VIEWPORTS||process.env.ECONOMY_VIEWPORTS.split(',').includes(String(w)));
const eOf=s=>s.free.expansion, wood=s=>eOf(s).forestRegion, road=s=>eOf(s).regional, trade=s=>eOf(s).trade;
const n=(s,item)=>s.inventory[item]||0;
const gap=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const point=(x,y)=>({x,y});
assert.ok(sizes.length,'No matching forest viewports');
assert.match(entry,/^[a-zA-Z0-9_-]+\.html$/);
assert.ok(seed.history.some(a=>a.type==='REGION_SERVE'&&!a.target),'Fixture has no real f74c7f9 road sale');
await fs.access(path.join(dist,entry));
if(shotDir)await fs.mkdir(shotDir,{recursive:true});

// Inspect the rendered hero feet, camera scale and artwork, not moved fixtures.
function watchForest(){
  const qa=window.forestQA={points:[],art:{},last:0};
  const ctx=CanvasRenderingContext2D.prototype,{drawImage}=ctx;
  ctx.drawImage=function(image,...rest){
    drawImage.call(this,image,...rest);
    if(this.canvas.parentElement?.id!=='eco-world')return;
    const world=window.economyPhysical;
    const src=image.src?.split('/').pop()||'';
    if(src.startsWith('forest-'))qa.art[src]=(qa.art[src]||0)+1;
    if(!/^(hero|warlock)_(side|up|down|walk)/.test(src)||world.hero?.scene!=='forest'||qa.last===world.frame)return;
    qa.last=world.frame;
    const h=world.hero,c=this.canvas,m=world.transform;
    const z=m.a*c.clientWidth/c.width,last=qa.points.at(-1);
    if(last&&Math.hypot(last.x-h.x,last.y-h.y)<3&&last.z===z)return;
    if(qa.points.length>4000)qa.points.shift();
    qa.points.push({x:h.x,y:h.y,z,sx:h.screenX/c.width,sy:h.screenY/c.height,vw:c.width/m.a,vh:c.height/m.d});
  };
}

async function play(browser,[width,height]){
  const mobile=width<600, branch=width===390?'public':'private', issues=[];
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
  const shot=async label=>{if(shotDir)await page.screenshot({path:path.join(shotDir,'forest-'+width+'-'+label+'.png')});};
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
    assert.deepEqual(road(after),road(before),'Replay changed existing Road progress');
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
  const button=(type,fields={},target='forest')=>modal.locator('button[data-event="REGION_'+type+'"]'+
    (target?'[data-target="'+target+'"]':'')+Object.entries(fields).map(([k,v])=>'[data-'+k+'="'+v+'"]').join('')+':visible');
  const regionAction=async(type,fields={})=>{
    step('REGION_'+type+' '+JSON.stringify(fields));
    const b=button(type,fields);
    assert.equal(await b.count(),1,'Expected one REGION_'+type+' control for '+JSON.stringify(fields));
    assert.ok(await b.isEnabled(),type+' unavailable: '+await b.innerText());
    return event('REGION_'+type,{target:'forest',...fields},()=>click(b));
  };
  async function uncut(){
    const invalid=await modal.locator('.sheet:visible').evaluate(node=>{
      const bounds=document.querySelector('#eco-app').getBoundingClientRect();
      return [...node.querySelectorAll('button')].filter(b=>{
        const box=b.getBoundingClientRect();
        return box.width&&(box.left<bounds.left-2||box.right>bounds.right+2||b.scrollWidth>b.clientWidth+3);
      }).map(b=>b.textContent.trim());
    });
    assert.deepEqual(invalid,[],'Clipped forest controls');
  }
  async function visit(id,{door=false,talk=false}={}){
    step('forest / '+id);
    const before=await read(),e=eOf(before);
    assert.equal(e.scene,'forest');
    const p=forestTargets(e).find(p=>p.id==='forest-'+id);
    assert.ok(p,'No forest-'+id+' in world');
    await walk.approach(p.id);
    const start=await walk.pos();
    await walk.interact(p.id);
    if(door){
      await page.waitForFunction(q=>{
        const h=window.economyPhysical.hero;
        return h.scene==='forest'&&!h.moving&&Math.hypot(h.x-q.x,h.y-q.y)<8;
      },p.door);
      const stop=await walk.pos();
      assert.ok(gap(start,stop)>35,'Did not physically cross '+id);
      assert.equal(inForestHouse(stop,e),id==='house');
      assert.ok(await modal.isHidden(),'Physical door opened a modal');
    }else{
      await modal.locator(talk?'.sheet[aria-label="Лукерья"]':'.sheet:has([data-region-section="'+id+'"])').waitFor();
      await uncut();
    }
    assert.deepEqual((await read()).history,before.history,'Reaching '+id+' committed a transaction');
  }
  async function buy(id,price){
    await visit(id);await shot('before-'+id);
    const {s,before}=await regionAction('BUY',{id});
    assert.equal(before.coins-s.coins,price);
    assert.ok(wood(s).owned[id]);
    await modal.waitFor({state:'hidden'});await page.waitForTimeout(280);
    await shot('built-'+id);
  }
  async function gather(id,item=id){
    const before=await read(),ready=eOf(before).nodes?.[id];
    if(typeof ready==='number')await away(ready);
    await walk.approach(id);
    const {s}=await event('EXP_GATHER',{id},()=>walk.interact(id));
    assert.equal(n(s,item)-n(before,item),1);
    await close();
  }
  async function mainUpgrade(id,tab,cost){
    await press('homestead');await press('home-'+tab);
    const {s,before}=await event('ECON_BUY',{id},()=>press('renovate-'+id));
    assert.equal(before.coins-s.coins,cost);
    assert.ok(eOf(s).economy.upgrades[id]);
    await close();
  }

  try{
    page.setDefaultTimeout(25000);
    await page.addInitScript(watchPhysicalWorld);await page.addInitScript(watchForest);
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
    const old=await read(), oldRoad=road(old), oldTrade=trade(old);
    assert.deepEqual(old.history,seed.history,'Cannot replay the genuine v18 profile');
    assert.ok(eOf(old).forest.restored&&eOf(old).swamp.owl&&oldRoad.owned.house&&oldRoad.sold>0);
    assert.deepEqual(wood(old)?.owned??{},{});
    assert.equal(eOf(old).scene,'road');
    await game({page,branch,read,step,press,close,shot,walk,away,replay,event,travel,regionMark,
      regionAction,button,visit,buy,gather,mainUpgrade,modal,el,ctl,uncut,click,oldRoad,oldTrade});
    assert.deepEqual(await page.evaluate(k=>Object.fromEntries(k.map(name=>[name,window.localStorage[name]])),Object.keys(sentinels)),sentinels);
    assert.deepEqual(issues,[]);
    console.log('PASS forest',width,height,branch,(await read()).history.length,'events');
  }catch(error){
    await shot('failure').catch(()=>{});
    if(shotDir)await fs.writeFile(path.join(shotDir,'forest-'+width+'-save.json'),JSON.stringify(await read().catch(()=>null)));
    console.error('FAIL forest',width,at,issues,await walk.pos().catch(()=>null),
      (await el('body').innerText().catch(()=>'')).slice(-1500));
    throw error;
  }finally{await page.context().close();}
}

async function game(T){
  const {page,branch,read,step,press,close,shot,walk,away,replay,event,travel,regionMark,
    regionAction,button,visit,buy,gather,mainUpgrade,modal,ctl,uncut,click,oldRoad,oldTrade}=T;
  const before=await read(), publications=['house','stall','plot'];
  assert.ok(before.coins>=425,'Not enough legitimately earned coins for the test route');
  await press('menu');await press('atlas');await press('atlas-forest');
  assert.match(await modal.locator('.atlas-info').innerText(),/тракт.*Деревня.*Лес/is);
  assert.equal(await modal.locator('button[data-event^="REGION_"]').count(),0);
  await uncut();await shot('atlas-offsite');
  await regionMark('atlas-mark','scene-exit');
  await travel('village');
  await mainUpgrade('workshop','brew',90);
  // The old road seed spent a second resin preserving its local oil recipe.
  // Collect a replacement with actual Fire before making two new bottles.
  if(branch==='public'&&n(await read(),'resin')<2){
    await walk.approach('resin1');await press('palette');await press('spell-fire');
    const resin=await event('CAST',{target:'resin1',spell:'fire'},()=>walk.interact('resin1'));
    assert.ok(n(resin.s,'resin')>n(resin.before,'resin'));
    await close();
  }
  await travel('forest');

  // The return to the swamp still uses the original arch on the right, and
  // the existing ingredient remains payable only at its source.
  await gather('forestroot');
  await gather('forestroot');
  await gather('treesap');
  await travel('swamp');await shot('original-swamp');
  await travel('forest');await travel('village');
  await mainUpgrade('seeds','garden',60);
  await travel('forest');
  await press('menu');await press('atlas');
  assert.equal(await ctl('atlas-forest').getAttribute('aria-current'),'location');
  assert.equal(await ctl('atlas-mark-forest-house').count(),0,'A distant house was offered as a quick travel target');
  await shot('atlas-west-trail');await regionMark('atlas-mark-forest-clearing','forest-clearing');
  // One continuous map: a fingerpost replaces the old transfer between two
  // stitched plates. Walk beyond it, rather than asking it to move us.
  const approachState=await read(), e=eOf(approachState), start=await walk.pos();
  const post=forestTargets(e).find(p=>p.id==='forest-clearing');
  assert.ok(post&&!inForestClearing(start,e));
  const firstFrame=await page.evaluate(()=>window.forestQA.points.length);
  await walk.approach(post.id);
  await walk.approach('forest-caretaker');
  await shot('arrive-clearing');
  const stop=await walk.pos();
  assert.ok(inForestClearing(stop,e)&&stop.x<post.x,'Did not reach the clearing west of the oak');
  assert.ok(await modal.isHidden());
  assert.deepEqual((await read()).history,approachState.history,'Walking across the meadow changed the ledger');
  const entrance=await page.evaluate(i=>window.forestQA.points.slice(i),firstFrame);
  assert.ok(entrance.length>25&&entrance.some(p=>p.x>post.x+100)&&entrance.some(p=>gap(p,post)<165)&&
    entrance.some(p=>p.x<post.x-170),'Hero did not cross the meadow on foot');
  assert.ok(entrance.every((p,i)=>Math.abs(p.vw-720)<2&&(!i||gap(p,entrance[i-1])<55)),
    'A camera rescale or teleport replaced a real walk');
  const scale=entrance[0].z;
  assert.ok(entrance.every(p=>Math.abs(p.z-scale)<.002),'Opening the left trail zoomed the original forest');

  await visit('caretaker',{talk:true});
  assert.match(await modal.innerText(),/Старый дуб ожил/);
  assert.equal(await modal.locator('button[data-event^="REGION_"]').count(),0);
  await shot('caretaker');await regionMark('walk-forest-contracts','forest-contracts');
  await press('menu');await press('atlas');
  assert.match(await modal.locator('.sheet-head').innerText(),/Поляна травника/);
  assert.equal(await ctl('atlas-mark-forest-house').count(),1);
  await shot('atlas-clearing');await close();

  const order={id:'forest-lacquer'};
  await visit('contracts');
  assert.equal(await modal.locator('button[data-event="REGION_BUY"]').count(),0);
  assert.ok(await button('ACCEPT',order).isEnabled(),'Forest board requires a building');
  assert.deepEqual(wood(await read())?.owned??{},{});
  await close();
  if(branch==='private')await buy('plot',70);

  await visit('irrigation');
  const seen=await regionAction('EVENT',{id:'irrigation',choice:'look'});
  assert.equal(wood(seen.s).irrigation,'seen');
  assert.equal(await button('EVENT',{id:'irrigation',choice:'lever'}).count(),0);
  await close();await visit('roots');
  const freed=await regionAction('EVENT',{id:'irrigation',choice:'life'});
  assert.equal(wood(freed.s).irrigation,'roots');
  await close();await visit('lever');
  const raised=await regionAction('EVENT',{id:'irrigation',choice:'lever'});
  assert.equal(wood(raised.s).irrigation,'lifted');
  await close();await visit('irrigation');await shot('water-choice');
  if(branch==='public')assert.ok(await button('EVENT',{id:'irrigation',choice:'private'}).isDisabled());
  const decision=await regionAction('EVENT',{id:'irrigation',choice:branch});
  assert.deepEqual([wood(decision.s).irrigation,wood(decision.s).bonusWater],[branch,branch==='private']);
  assert.equal(decision.s.coins,decision.before.coins,'Opening the sluice was paid as a delivery');
  await close();

  let accepted=null;
  await visit('contracts');
  if(branch==='public'){
    const sign=await regionAction('ACCEPT',order);
    accepted=trade(sign.s).contracts[order.id];
    assert.deepEqual([accepted.event,accepted.net,accepted.xp,accepted.item],['irrigation',67,14,'rootlacquer']);
    assert.ok(await button('DELIVER',order).isDisabled());
    assert.equal(sign.s.coins,sign.before.coins);
  }else{
    assert.equal(await button('ACCEPT',order).count(),0,'Private watering counted twice');
    assert.match(await modal.innerText(),/место для лесного заказа.*использовано/i);
  }
  await shot('forest-board');await close();

  async function seedEvent(choice){
    await visit('seeds');
    await regionAction('EVENT',{id:'seeds',choice:'look'});await close();
    await visit('seed-fern');
    assert.equal(await button('EVENT',{id:'seeds'}).count(),0,'Wrong plant paid a reward');
    assert.match(await modal.innerText(),/ни одного цветка/);
    await close();await visit('seed-heather');
    assert.equal(await button('EVENT',{id:'seeds'}).count(),0);
    await close();await visit('seed-bell');
    await regionAction('EVENT',{id:'seeds',choice:'bell'});
    await regionAction('EVENT',{id:'seeds',choice:'life'});
    if(choice==='leave')assert.ok(await button('EVENT',{id:'seeds',choice:'take'}).isDisabled());
    await shot('seed-choice');
    const result=await regionAction('EVENT',{id:'seeds',choice});
    assert.equal(n(result.s,'pollen')-n(result.before,'pollen'),choice==='take'?1:0);
    assert.equal(result.s.coins,result.before.coins);
    assert.equal(wood(result.s).seeds,choice);
    await close();
  }
  if(branch==='public')await seedEvent('leave');

  if(branch==='public')await buy('plot',70);
  await buy('house',120);await buy('stall',85);
  for(const id of publications)assert.ok(wood(await read()).owned[id]);
  function offer(id){return modal.locator('[data-region-project="'+id+'"]');}
  await visit('stall');
  assert.match(await offer('seller').innerText(),/лично продай первый флакон/i);
  assert.ok(await button('BUY',{id:'seller'}).isDisabled());
  await close();await visit('plot');
  assert.match(await offer('gardener').innerText(),/сначала собери урожай/i);
  assert.ok(await button('BUY',{id:'gardener'}).isDisabled());
  const plot={id:'plot'}, planted=await regionAction('PLANT',plot), crop=wood(planted.s).crop;
  assert.equal(planted.s.inventory.forestroot,n(planted.before,'forestroot')-1);
  assert.equal(crop.at-planted.s.now,150000);
  assert.ok(await button('HARVEST',plot).isDisabled());
  await close();
  const saved=await replay();
  assert.deepEqual(wood(saved).crop,crop);
  if(accepted)assert.deepEqual(trade(saved).contracts[order.id],accepted);
  await visit('plot');await away(crop.at);
  const ripe=await regionAction('HARVEST',plot), yieldCount=branch==='private'?3:2;
  assert.equal(n(ripe.s,'forestroot')-n(ripe.before,'forestroot'),yieldCount);
  assert.equal(wood(ripe.s).bonusWater,false);
  assert.doesNotMatch(await offer('gardener').innerText(),/сначала собери урожай/i);
  assert.match(await offer('gardener').innerText(),/190/);
  await shot('nursery-harvest');await close();

  await visit('house',{door:true});await shot('inside-forest-home');
  const {x,y}=FOREST_WORKS.house, forest=eOf(await read()), nav=sceneNav('forest',forest);
  const doorX=forestTargets(forest).find(p=>p.id==='forest-house').door.x;
  const pass=(x0,y0)=>!nav.blocked[Math.round((x0-nav.x)/nav.cell)+Math.round((y0-nav.y)/nav.cell)*nav.cols];
  assert.ok(pass(doorX,y-11)&&!pass(x-108,y-11)&&!pass(x+123,y-11),'House wings or doorway do not collide as painted');
  await visit('stock');
  const placed=await regionAction('DEPOSIT',{item:'forestroot',choice:'one'});
  assert.equal(wood(placed.s).stock.forestroot,1);
  assert.equal(n(placed.s,'forestroot'),n(placed.before,'forestroot')-1);
  assert.deepEqual(eOf(placed.s).storage,eOf(placed.before).storage,'Local shelf changed the main chest');
  await press('region-tab-house');
  const vault=modal.locator('.catalog-owned[data-owned-scope="forest-house"]');
  assert.match(await vault.locator('summary').innerText(),/Куплено/);
  if(await vault.getAttribute('open')===null)await click(vault.locator('summary'));
  assert.equal(await vault.locator('[data-region-project="house"]').count(),1);
  assert.equal(await button('BUY',{id:'house'}).count(),0);
  assert.equal(await modal.locator('.catalog-stock .is-sapphire[data-region-project="gemhearth"]').count(),1);
  await shot('purchased-forest-house');await close();

  async function brewFirst(checkTimer){
    await visit('brew');
    const milled=await regionAction('PROCESS',{id:'rootpowder'});
    assert.equal(n(milled.s,'rootpowder')-n(milled.before,'rootpowder'),1);
    if(checkTimer)assert.equal(wood(milled.s).stock.forestroot||0,0,'Mill ignored local roots');
    const brewing=await regionAction('BREW');
    assert.equal(wood(brewing.s).brew.at-brewing.s.now,80000);
    for(const item of ['rootpowder','treesap','resin'])assert.equal(n(brewing.before,item)-n(brewing.s,item),1);
    assert.ok(await button('COLLECT').isDisabled());
    await shot('local-lacquer');await close();
    if(checkTimer){
      await visit('exit',{door:true});
      const resumed=await replay();assert.deepEqual(wood(resumed).brew,wood(brewing.s).brew);
      await visit('house',{door:true});
    }
    await visit('brew');await away(wood(brewing.s).brew.at);
    const result=await regionAction('COLLECT');
    assert.equal(n(result.s,'rootlacquer')-n(result.before,'rootlacquer'),1);
    await close();await visit('exit',{door:true});
  }
  await brewFirst(true);
  if(branch==='public'){
    await visit('contracts');
    const paid=await regionAction('DELIVER',order);
    assert.equal(paid.s.coins-paid.before.coins,67);
    assert.equal(paid.s.xp-paid.before.xp,14);
    assert.equal(wood(paid.s).irrigation,'paid');
    assert.equal(await button('DELIVER',order).count(),0);
    assert.equal(await button('ACCEPT',order).count(),0);
    await close();
    // The second bottle, destined for retail, still needs a second real oak
    // resource. It was never duplicated from the first contract.
    await gather('treesap');
    await visit('house',{door:true});
    await brewFirst(false);
  }

  const ready=await read();
  assert.equal(trade(ready).demand,oldTrade.demand,'Forest construction/contract opened a separate demand pool');
  assert.ok(trade(ready).resetAt-ready.now>60000,'Too close to the next shift to check retail deterministically');
  await visit('stall');
  assert.match(await modal.innerText(),new RegExp('Спрос общий: '+oldTrade.demand+'/24'));
  const listing=await regionAction('STOCK',{item:'rootlacquer',choice:'one'});
  assert.equal(n(listing.s,'rootlacquer'),n(listing.before,'rootlacquer')-1);
  assert.equal(wood(listing.s).shelf.rootlacquer,1);
  assert.equal(listing.s.coins,listing.before.coins);
  assert.equal(wood(listing.s).nextAt-listing.s.now,45000);
  await shot('forest-retail');await close();
  step('wait for an actual customer');
  const sale=await event('REGION_SERVE',{target:'forest'},()=>
    page.waitForFunction(k=>JSON.parse(window.localStorage[k]).free.expansion.forestRegion.sold===1,save,{timeout:85000}));
  assert.equal(sale.s.coins-sale.before.coins,50);
  assert.equal(trade(sale.before).demand-trade(sale.s).demand,8);
  assert.equal(wood(sale.s).shelf.rootlacquer||0,0);
  assert.equal(oldRoad.sold,road(sale.s).sold);
  await visit('stall');
  assert.doesNotMatch(await offer('seller').innerText(),/лично продай первый флакон/i);
  await shot('forest-sale');await close();
  const until=trade(sale.s).resetAt,spent=trade(sale.s).demand;
  const camera=await page.evaluate(()=>window.forestQA.points);
  const near= camera.filter(p=>Math.abs(p.x-x)<90&&Math.abs(p.y-y)<100);
  assert.ok(near.length>=24&&near.some(p=>p.y<y-23)&&near.some(p=>p.y>y+18),'No real cottage crossing measured');
  assert.ok(near.every(p=>Math.abs(p.z-scale)<.002),'The house switched camera scale');
  const cameraDrift=Math.max(...near.map(p=>{
    const ox=Math.max(0,Math.min(FOREST_MAP.width-p.vw,p.x-p.vw/2));
    const oy=Math.max(0,Math.min(FOREST_MAP.height-p.vh,p.y-p.vh*.62));
    return Math.max(Math.abs(p.sx-(p.x-ox)/p.vw),Math.abs(p.sy-(p.y-oy)/p.vh));
  }));
  assert.ok(cameraDrift<.004,'The house pulled the camera off its normal forest clamp: '+cameraDrift);
  if(branch==='private'){
    // Bonus harvest and a pouch of pollen are alternatives in the same shift.
    // On the next shift, accept the other outcome and verify it is one-off.
    await away(until+400);
    await seedEvent('take');
    const oldPollen=n(await read(),'pollen'),stable=await replay();
    assert.equal(n(stable,'pollen'),oldPollen);
    await visit('seeds');
    assert.equal(await button('EVENT',{id:'seeds'}).count(),0);
    await close();await visit('contracts');
    assert.equal(await button('ACCEPT',order).count(),0,'Pollen and a paid forest order shared one shift');
    await close();
    await travel('village');await travel('road');
    assert.equal(trade(await read()).demand,24);
  }else{
    const keep=(await read()).history.length;
    await visit('irrigation');
    assert.equal(await button('EVENT',{id:'irrigation'}).count(),0);
    assert.equal((await read()).history.length,keep);
    await close();
    await travel('village');await travel('road');
    await walk.approach('reg-stall');await walk.interact('reg-stall');
    assert.match(await modal.innerText(),new RegExp('Спрос общий: '+spent+'/24'));
    await shot('one-demand-pool');await close();
  }
  const end=await replay();
  for(const key of ['owned','stock','crop','brew','shelf','sold','net','last','orders'])
    assert.deepEqual(road(end)[key],oldRoad[key],'Lost prior v18 roadside '+key);
  assert.deepEqual(wood(end).owned,{plot:true,house:true,stall:true});
  assert.equal(wood(end).harvests,1);
  assert.equal(wood(end).sold,1);
  console.log('Forest:',branch,'reaped',yieldCount,'roots; lacquer sale +50/−8 demand; coins',before.coins,'→',end.coins,
    '; camera',near.length,'frames, max drift '+(cameraDrift*100).toFixed(3)+'%');
}

const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
try{for(const size of sizes)await play(browser,size);}
finally{await browser.close();}
