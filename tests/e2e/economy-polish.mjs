/**
 * Targeted replay of the house, portraits, stalls, Astral chest and artisan
 * recipes. Run after prepare-preview.mjs against the isolated / entry.
 * Only local browser contexts receive genuine old saves; all progress below
 * uses real UI actions and trusted touch / mouse input on the rendered world.
 * ECONOMY_POLISH_MODE=visual|recipes|camera|regions and ECONOMY_DIST are optional.
 * camera and regions support ECONOMY_VIEWPORTS=360,390,1280.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {chromium} from 'playwright';
import {watchPhysicalWorld,physicalWalk} from './economy-walk.mjs';
import {SCENE_LAYOUT, SCENE_RESOURCES, EXPANSION_PORTALS, CHAMBER_CACHE, HOLD_MS, sceneWithinReach, sceneNav} from '../../src/economy/expansionWorld.js';
import {entities,floor,homeEntry,salesCart,tradeSites} from '../../src/economy/worldData.js';
import {expandedGardenStatus} from '../../src/economy/expansionEconomy.js';
import {artisanFormula} from '../../src/economy/recipeGrowth.js';
import {waterPool} from '../../src/economy/springWorld.js';

const dist=path.resolve(process.env.ECONOMY_DIST||fileURLToPath(new URL('../../dist-economy-preview/',import.meta.url)));
const readSeed=async id=>JSON.parse(await fs.readFile(new URL('../fixtures/economy-'+id+'.json',import.meta.url),'utf8'));
const visualSeed=await readSeed('estate-6a6898e'), recipeSeed=await readSeed('owl-7d7a535');
const origin='https://economy-polish-preview.invalid';
const key='koldovstvo.economy.alpha.v1.trial7', settings='koldovstvo.economy.alpha.settings.trial7';
const shots=process.env.ECONOMY_SCREENSHOTS, mode=process.env.ECONOMY_POLISH_MODE||'both';
assert.ok(['visual','recipes','both','camera','regions'].includes(mode));
if(shots)await fs.mkdir(shots,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
const eOf=s=>s.free.expansion, stand=s=>eOf(s).trade, ix=s=>eOf(s).economy.upgrades;
const count=(s,id)=>(s.inventory[id]||0)+(eOf(s).storage?.chest?.[id]||0);

// A canvas plate's world-to-screen matrix and the actual actor/chest sprites
// are stronger evidence than the offsets used to build the intended layout.
function watchDressing(){
  const view=window.polishArt={items:{},steps:[],littleMats:0};
  const ctx=CanvasRenderingContext2D.prototype,{drawImage,strokeRect}=ctx;
  ctx.strokeRect=function(...args){
    if(['#c2a579','#c1996d'].includes(String(this.strokeStyle))&&args[1]<10)view.littleMats++;
    return strokeRect.apply(this,args);
  };
  ctx.drawImage=function(image,...args){
    drawImage.call(this,image,...args);
    const probe=window.economyPhysical, tr=probe?.transform;
    if(!tr||this.canvas.parentElement?.id!=='eco-world')return;
    const url=image.src?.split('/').pop();
    const cottage=!url&&image instanceof HTMLCanvasElement&&image.width===480&&image.height===560;
    const porch=!url&&image instanceof HTMLCanvasElement&&image.width>=130&&image.width<=180&&image.height>=115&&image.height<=175&&args.length===2&&args[1]>4700;
    const actor=url&&/^(hero|warlock)_(side|up|down|walk)/.test(url);
    if(!cottage&&!porch&&!actor&&!/^(stall|npc-seller|npc-clerk|prop_chest_open|seedrack)\.webp$/.test(url||''))return;
    const k=this.getTransform();
    if(actor){
      const p={x:(k.e-tr.e)/tr.a,y:(k.f-tr.f)/tr.d,scene:probe.scene,
        sx:k.e/this.canvas.width,sy:k.f/this.canvas.height};
      const last=view.steps.at(-1);
      if(!last||last.scene!==p.scene||Math.hypot(last.x-p.x,last.y-p.y)>7)view.steps.push(p);
      return;
    }
    const rect=this.canvas.getBoundingClientRect();
    const [x,y,w,h]=args.length===2?[...args,image.width,image.height]:args.slice(-4);
    const screen=(x,y)=>[(k.a*x+k.c*y+k.e)*rect.width/this.canvas.width+rect.left,
      (k.b*x+k.d*y+k.f)*rect.height/this.canvas.height+rect.top];
    const point=(x,y)=>[(k.a*x+k.c*y+k.e-tr.e)/tr.a,(k.b*x+k.d*y+k.f-tr.f)/tr.d];
    const corners=[screen(x,y),screen(x+w,y),screen(x,y+h),screen(x+w,y+h)];
    const spot={l:Math.min(...corners.map(p=>p[0])),r:Math.max(...corners.map(p=>p[0])),
      t:Math.min(...corners.map(p=>p[1])),b:Math.max(...corners.map(p=>p[1])),
      foot:point(x+w/2,y+h),scene:probe.scene,frame:probe.frame,alpha:this.globalAlpha};
    view.items[cottage?'estate-exterior':porch?'estate-porch':url]=spot;
  };
}

async function play(which,[width,height],seed,test){
  const mobile=width<600, errors=[];
  const oldSettings={questVisible:true,music:false};
  const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,
    locale:'ru-RU',reducedMotion:'reduce',storageState:{cookies:[],origins:[{origin,localStorage:[
      {name:'koldovstvo.economy.motion',value:'auto'},
      {name:key,value:JSON.stringify(seed)},{name:settings,value:JSON.stringify(oldSettings)},
      {name:'koldovstvo.economy.alpha.v1',value:'untouched-legacy'},
    ]}]}});
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
  const el=q=>page.locator(q), ctl=id=>el('[data-action="'+id+'"]:visible').last(), modal=el('#eco-modal');
  const walk=physicalWalk(page,{read,mobile});
  const cdp=mobile?await page.context().newCDPSession(page):null;
  let at='boot';
  const step=id=>{at=id;if(process.env.ECONOMY_TRACE)console.log(which,width,id);};
  const click=async target=>{if(mobile)await target.tap();else await target.click();};
  const press=async id=>{step(id);await click(ctl(id));};
  const close=async()=>{if(await ctl('close').isVisible())await press('close');await modal.waitFor({state:'hidden'});};
  const shot=async label=>{
    if(shots)await page.screenshot({path:path.join(shots,which+'-'+width+'-'+label+'.png')});
  };
  const away=async at=>{
    const time=await page.evaluate(()=>Date.now());
    if(at>time)await page.clock.setSystemTime(at+150);
    await page.waitForTimeout(875);
  };
  async function replay(){
    const prior=await read();await page.reload();
    await page.waitForFunction(()=>window.economyPhysical?.hero);
    const after=await read();
    assert.deepEqual(after.history,prior.history,'Replacement build did not replay the same live events');
    return after;
  }
  async function event(type,id,action){
    const before=await read();await action();
    await page.waitForFunction(([k,n,t,id])=>JSON.parse(localStorage.getItem(k)).history.slice(n)
      .some(e=>e.type===t&&(!id||e.id===id)),[key,before.history.length,type,id],{timeout:14000});
    const s=await read();
    assert.equal(s.history.slice(before.history.length).filter(e=>e.type===type&&(!id||e.id===id)).length,1);
    return {s,before};
  }
  async function trade(type,id){
    const target=el('button[data-event="TRADE_'+type+'"]'+(id?'[data-id="'+id+'"]':'')+':visible').last();
    return event('TRADE_'+type,id,async()=>{step('TRADE '+type+(id?' '+id:''));await click(target);});
  }
  async function catalogue(tab='house'){
    await press('homestead');await press('home-'+tab);
  }
  async function travel(to){
    const before=await read(), prev=eOf(before).scene;
    const parent=SCENE_LAYOUT[prev]?.exit.destination, returning=prev&&to===(parent||'village');
    const door=prev?SCENE_LAYOUT[prev].controls[returning?'scene-exit':'passage-'+to]:EXPANSION_PORTALS[to];
    assert.ok(door,'No door from '+prev+' to '+to);
    step((prev||'village')+' → '+to);
    if(prev==='mill'&&to==='chamber')await walk.walkGround({x:118,y:510},35);
    else await walk.approach(door.id);
    const hit=prev?door:{x:door.x+door.signOffset[0],y:door.y+door.signOffset[1]};
    const result=await event('EXP_WALK',prev||'village',()=>walk.tapPoint(hit));
    const expected=to==='village'?null:to;
    assert.equal(eOf(result.s).scene,expected);
    await page.waitForFunction(id=>window.economyPhysical.hero?.scene===id,expected);
    await close();
  }
  async function use(id){
    const s=await read(),scene=eOf(s).scene;
    const p=SCENE_LAYOUT[scene]?.controls[id]||SCENE_RESOURCES[scene]?.find(p=>p.id===id);
    assert.ok(p,'No '+id+' in '+scene);
    step(scene+' / '+id);
    await walk.approach(id);
    assert.ok(sceneWithinReach(await walk.pos(),p),'Out of reach '+id);
    const result=await event(p.kind==='resource'?'EXP_GATHER':'EXP_PUZZLE',id,async()=>{
      if(!['hold','trace','drag'].includes(p.kind)){await walk.tapPoint(p);return;}
      const points=await walk.rects([p,...(p.trace?.slice(1)??(p.drop?[p.drop]:[]))]);
      for(const q of points)assert.ok(q.visible,'Gesture blocked: '+id+' '+JSON.stringify(q));
      const [a,...rest]=points;
      const touch=(type,p)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:p?[{x:p.x,y:p.y,id:1}]:[]});
      if(mobile)await touch('touchStart',a);
      else{await page.mouse.move(a.x,a.y);await page.mouse.down();}
      let from=a;
      for(const q of rest){
        for(let i=1;i<=8;i++){
          const to={x:from.x+(q.x-from.x)*i/8,y:from.y+(q.y-from.y)*i/8};
          if(mobile)await touch('touchMove',to);else await page.mouse.move(to.x,to.y);
        }
        from=q;
      }
      if(p.kind==='hold')await page.waitForTimeout(HOLD_MS+180);
      if(mobile)await touch('touchEnd');else await page.mouse.up();
    });
    await close();
    return result;
  }
  async function comp(id){
    if(eOf(await read()).active===id)return;
    await press('exp-familiars');await event('EXP_FAMILIAR',id,()=>press('exp-familiar-'+id));await close();
  }
  async function shopOpen(){
    await walk.interact('late-shop');
    await el('button[data-event="TRADE_OPEN"]:visible').waitFor();
    await trade('OPEN');
    assert.ok(stand(await read()).opened);
    await shot('shop-open');
    await close();
  }
  try{
    page.setDefaultTimeout(25000);
    await page.addInitScript(watchPhysicalWorld);await page.addInitScript(watchDressing);
    await page.clock.install({time:new Date(seed.now)});
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url()), p=path.resolve(dist,url.pathname==='/'?'index.html':'.'+url.pathname);
      if(url.origin!==origin||path.relative(dist,p).startsWith('..')||r.request().method()!=='GET'){
        errors.push('Unexpected request: '+url.pathname);return r.abort();
      }
      try{await r.fulfill({path:p});}catch{errors.push('Missing: '+url.pathname);await r.fulfill({status:404});}
    });
    page.on('pageerror',e=>errors.push(e.message));
    page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
    await page.goto(origin+'/');
    await el('#eco-app[data-journey="trial7"]').waitFor();await page.waitForFunction(()=>window.economyPhysical.hero);
    assert.deepEqual((await read()).history,seed.history);
    await test({page,el,ctl,read,step,press,click,close,replay,event,trade,catalogue,travel,use,comp,shopOpen,walk,shot,away});
    assert.equal(await page.evaluate(()=>localStorage['koldovstvo.economy.alpha.v1']),'untouched-legacy');
    assert.deepEqual(errors,[]);
    console.log('PASS',which,width,height,(await read()).history.length,'events');
  }catch(e){
    await shot('failure');
    if(shots)await fs.writeFile(path.join(shots,which+'-'+width+'-save.json'),JSON.stringify(await read().catch(()=>null)));
    console.error('FAIL',which,width,at,errors,await walk.pos().catch(()=>null),(await el('body').innerText().catch(()=>'')).slice(-1500));throw e;
  }finally{await page.context().close();}
}

const look=page=>page.evaluate(()=>({mats:window.polishArt.littleMats,items:window.polishArt.items,
    hud:document.querySelector('.controls').getBoundingClientRect().top,
    top:document.querySelector('#eco-app').getBoundingClientRect().top,width:innerWidth,height:innerHeight}));

async function camera({page,read,step,walk,shot}){
  step('north doorway interior');
  await walk.walkGround({x:homeEntry.x,y:homeEntry.sill+275},38);
  const before=await read();
  const getZoom=()=>page.evaluate(()=>window.economyPhysical.transform.a);
  const z=await getZoom(), s0=await walk.pos();
  // A decorative painted rug is allowed. The two independent rectangular
  // floor patches (old gold stroke) must not be drawn in the playable room.
  assert.equal((await look(page)).mats,0,'Detached procedural mats are still painted');
  await shot('house-inside');
  for(const delta of [87,132]){
    step('cross doorstep '+delta);
    const outside=await walk.walkGround({x:homeEntry.x,y:homeEntry.sill-delta},20);
    assert.ok(outside.y<=homeEntry.sill-67,'Did not exit through the threshold');
    await page.waitForFunction(()=>window.polishArt.items['estate-exterior']?.alpha>.95);
    const {items,hud,width,top}=await look(page), cottage=items['estate-exterior'], porch=items['estate-porch'];
    assert.equal(await getZoom(),z,'Reframing the threshold changed world scale');
    assert.ok(cottage.l>=-1&&cottage.r<=width+1&&cottage.t>=top-1&&cottage.t<hud,'Roof outside the view '+JSON.stringify({cottage,hud,width}));
    assert.ok(porch&&porch.b<hud,'The north entrance is missing or hidden under the controls');
    assert.ok(porch.l>=cottage.l&&porch.r<=cottage.r&&porch.t<cottage.t&&porch.b>cottage.t&&porch.b<cottage.b,
      'Porch is not aligned with the painted house '+JSON.stringify({porch,cottage}));
    await shot('house-outside-'+delta);
  }
  await walk.walkGround({x:homeEntry.x+220,y:homeEntry.apron},30);
  await walk.walkGround({x:homeEntry.x,y:homeEntry.apron},25);
  step('return through the same porch');
  const back=await walk.walkGround({x:homeEntry.x,y:homeEntry.sill+273},38);
  assert.ok(Math.hypot(back.x-s0.x,back.y-s0.y)<85&&back.y>floor.y+190,'Cannot re-enter by the same porch');
  const footprints=await page.evaluate(()=>window.polishArt.steps);
  // Check real screen anchors throughout both axes, not just endpoint zoom.
  // This porch is well inside the unclamped area of the map on every viewport.
  const path=footprints.filter(p=>!p.scene&&Math.abs(p.x-homeEntry.x)<260&&Math.abs(p.y-homeEntry.sill)<400);
  assert.ok(path.some(p=>p.x>homeEntry.x+180),'No lateral approach to the doorway');
  const drift=Math.max(...path.map(p=>Math.max(Math.abs(p.sx-.5),Math.abs(p.sy-.62))));
  assert.ok(drift<.003,'Camera pulled the hero off-centre near home: '+drift);
  console.log('Camera: '+path.length+' doorway samples, max anchor drift '+(drift*100).toFixed(3)+'%');
  assert.ok(footprints.filter(p=>Math.abs(p.x-homeEntry.x)<45&&p.y>homeEntry.sill-119&&p.y<homeEntry.sill+50).length>=8,
    'No real footsteps across the doorstep');
  assert.deepEqual((await read()).history,before.history,'Door exploration changed game state');
}

async function visual(T){
  const {page,el,ctl,read,step,press,click,close,replay,event,catalogue,travel,use,comp,shopOpen,walk,shot,away}=T;
  const {before:bank,s:demo}=await (async()=>{
    await catalogue();await press('bank');
    return event('ECON_BANK','1000',()=>press('bank-1000'));
  })();
  assert.equal(demo.sapphires-bank.sapphires,1200);
  assert.match(await el('#eco-modal [data-bank-status]').innerText(),/Списано 0 ₽/);
  await close();
  const ordinary=[['floor',30],['window',45],['roof',75],['facade',150]], premium=[['gemfloor',50],['gemwindow',100],['gemroof',150]];
  for(const [id,price] of ordinary){
    await catalogue();
    const {s,before}=await event('ECON_BUY',id,()=>press('renovate-'+id));
    assert.equal(before.coins-s.coins,price,'Wrong price '+id);
    assert.ok(ix(s)[id],id+' not saved');
    if(typeof ix(s)[id]==='number')await away(ix(s)[id]);
    await close();
  }
  for(const [id,price] of premium){
    await catalogue();
    const old=await read();await press('gild-'+id);
    assert.equal((await read()).sapphires,old.sapphires,'Unconfirmed premium purchase spent money');
    const {s,before}=await event('ECON_PREMIUM',id,()=>press('confirm-'+id));
    assert.equal(before.sapphires-s.sapphires,price,'Wrong premium price '+id);
    assert.ok(ix(s)[id],id+' not saved');await close();
  }
  async function owned(ids){
    const group=el('#eco-modal .catalog-owned');
    assert.match(await group.locator('summary').innerText(),/Куплено/);
    const old=await read();if(await group.getAttribute('open')===null)await click(group.locator('summary'));
    assert.equal(await group.getAttribute('open'),'');
    for(const id of ids){
      const inGroup=group.locator('[data-project="'+id+'"],[data-trade-id="'+id+'"]');
      assert.equal(await inGroup.count(),1,id+' missing or duplicated in purchased');
      assert.equal(await el('#eco-modal .catalog-stock [data-project="'+id+'"],#eco-modal .catalog-stock [data-trade-id="'+id+'"]').count(),0,id+' still in stock');
      assert.equal(await inGroup.locator('[data-action^="gild-"],[data-action^="renovate-"],button[data-event="TRADE_BUY"]').count(),0,id+' can be bought again');
    }
    assert.ok(await el('#eco-modal .catalog-stock [data-project]').count()>0,'Unbought items disappeared');
    assert.deepEqual((await read()).history,old.history,'Reading purchases changed the save');
  }
  await catalogue();await owned([...ordinary,...premium].map(x=>x[0]));await shot('purchased-rooms');await close();

  await camera(T);

  const sellerSite=()=>tradeSitesSafe(T);
  async function portrait(id,heading,source,frame,display=source){
    step('physical actor '+id);
    await walk.approach(id);await walk.interact(id);
    const sheet=el('#eco-modal .sheet:visible');
    await sheet.waitFor();
    assert.match(await sheet.innerText(),heading,'Different actor at '+id);
    const image=sheet.locator('.portrait-frame.portrait[data-portrait="'+source+'"][data-frame="'+frame+'"] > img');
    await image.waitFor();
    await page.waitForFunction(src=>[...document.querySelectorAll('#eco-modal .portrait img')].some(i=>i.complete&&i.naturalWidth>0&&i.src.endsWith(src)),display);
    const pic=await image.evaluate(i=>{
      const css=getComputedStyle(i),parent=i.parentElement.getBoundingClientRect(),r=i.getBoundingClientRect();
      return {show:i.naturalWidth>0,top:r.y-parent.y,fit:css.objectFit,position:css.position,frameHeight:parent.height};
    });
    assert.ok(pic.show&&pic.top>=-1,'Portrait cut at the top: '+JSON.stringify({id,pic}));
    if(frame==='face')assert.ok(pic.position==='absolute'&&pic.top>=0&&pic.top<pic.frameHeight*.09,'Full-figure art lost top/head alignment');
    if(frame==='item')assert.equal(pic.fit,'contain');
    await shot('face-'+id);await close();
  }
  await portrait('cart',/Лекарь/,'stall.webp','item');
  await portrait('scribe',/Ровена/,'rowena.webp','portrait','portrait_rowena.webp');
  await portrait('marfa',/Марфа/,'resident_woman.webp','face');
  await shopOpen();
  let clearing=await sellerSite();
  // These are independent active painted objects, not a menu alias to the same stall.
  assert.ok(Math.hypot(clearing.x-salesCart.x,clearing.y-salesCart.y)>210,'Commercial stall replaced the Healer again');
  const view=await look(page);
  assert.ok(Math.abs((view.items['stall.webp']?.foot[0]??0)-salesCart.x)<12,'Public healer stall is not painted at its old plot');
  await portrait('cart',/Лекарь/,'stall.webp','item');
  step('real road route');
  await travel('road');
  await use('innkeeper');await comp('veresk');await use('bridge-roots');
  await comp('owl');await use('wheel-track');
  for(const [sig,n] of [['bridge',1],['pine',3],['inn',2]])for(let turn=0;turn<n;turn++)await use('waystone-'+sig);
  await use('driver');await use('road-seal');
  assert.equal((await read()).magic.astral,2);
  await travel('village');
  await catalogue();
  const hire=kind=>el('#eco-modal [data-trade-id="'+kind+'"] button[data-event=TRADE_BUY]:visible');
  const pavel=await event('TRADE_BUY','seller',()=>click(hire('seller')));
  assert.equal(pavel.before.coins-pavel.s.coins,150);
  await close();
  await walk.approach('late-shop');
  await page.waitForFunction(()=>Object.keys(window.polishArt.items).some(p=>/^npc-seller\.webp$/.test(p)),null,{timeout:15000});
  await shot('pavel-in-world');
  await catalogue();
  const clerk=await event('TRADE_BUY','clerk',async()=>{
    await click(hire('clerk'));
    assert.ok(!stand(await read()).owned.clerk,'Unconfirmed premium hire already owns Inessa');
    await press('late-confirm');
  });
  assert.equal(clerk.before.sapphires-clerk.s.sapphires,320);assert.equal(clerk.s.coins-clerk.before.coins,150);
  await close();
  await page.waitForFunction(()=>Object.keys(window.polishArt.items).some(p=>/^npc-clerk\.webp$/.test(p)),null,{timeout:15000});
  const hired=(await look(page)).items['npc-clerk.webp'];
  clearing=await sellerSite();
  assert.ok(Math.hypot(hired.foot[0]-clearing.x,hired.foot[1]-clearing.y)<115,'Inessa not behind her own counter');
  await shot('inessa-in-world');
  await catalogue();await owned(['clerk']);await shot('purchased-supplier');await close();

  step('separate wall seal and floor chest');
  await travel('mill');await travel('chamber');
  await use('astral-niche');
  assert.equal(eOf(await read()).late.niche,true);
  await page.waitForFunction(()=>window.polishArt.items['prop_chest_open.webp']?.scene==='chamber');
  const cache=(await look(page)).items['prop_chest_open.webp'];
  assert.ok(Math.hypot(cache.foot[0]-CHAMBER_CACHE.x,cache.foot[1]-CHAMBER_CACHE.y)<2,'Chest canvas feet differ from its floor footprint');
  assert.ok(cache.foot[1]>=575&&cache.foot[0]>420,'The chest is still in the ancient door');
  assert.ok((await walk.pos()).y>=495,'Wall magic puts the mage in the painted wall');
  const grid=sceneNav('chamber',eOf(await read()));
  const passable=(x,y)=>!grid.blocked[Math.round(x/grid.cell)+Math.round(y/grid.cell)*grid.cols];
  assert.ok(!passable(CHAMBER_CACHE.x,CHAMBER_CACHE.y-16),'A mage could walk through the chest');
  const left=await walk.walkGround({x:CHAMBER_CACHE.x-73,y:CHAMBER_CACHE.y+40},28);
  assert.ok(passable(left.x,left.y),'Cannot actually walk by the floor chest');
  await shot('astral-floor-chest');
  const after=await replay();
  assert.ok(eOf(after).late.niche&&stand(after).owned.clerk&&ix(after).gemroof,'Mid-story purchases or chest lost on load');
}
async function tradeSitesSafe({read}){
  const p=tradeSites(await read()).find(p=>p.id==='late-shop');
  assert.ok(p&&p.built,'Own shop not present on map after opening');return p;
}

async function recipes(T){
  const {page,el,ctl,read,step,press,click,close,replay,event,catalogue,travel,use,comp,walk,shot,away}=T;
  const keys=['LILYTEA','ROOTLACQUER','REEDWAX','MINTOIL','STARCORDIAL'];
  await catalogue('brew');
  const owned=el('#eco-modal .catalog-owned');
  assert.match(await owned.locator('summary').innerText(),/Куплено/);
  await click(owned.locator('summary'));
  assert.equal(await owned.locator('[data-project="workshop"]').count(),1,'Legacy workshop missing');
  assert.equal(await el('#eco-modal .catalog-stock [data-project="workshop"]').count(),0);
  assert.equal(await el('#eco-modal .catalog-stock [data-project="runeburner"]').count(),1,'Missing progression preview');
  const before=await read();
  await press('recipe-book');
  for(const kind of keys)assert.equal(await ctl('formula-'+kind).count(),1,'Catalogue omitted '+kind);
  const icons=new Set();
  for(const kind of keys){
    await press('formula-'+kind);
    const card=el('#eco-modal [data-kind="formula-'+kind+'"]');
    const picture=await card.locator('.portrait-frame.portrait > img').getAttribute('src');
    assert.ok(picture&&!icons.has(picture),'Duplicate recipe picture: '+picture);icons.add(picture);
    assert.match(await card.locator('[data-recipe-use]').innerText(),kind==='MINTOIL'||kind==='STARCORDIAL'?/Контракт/i:/доска/i);
    assert.equal(await ctl('cook-'+kind).count(),0,'Witches cooked remotely from their estate menu');
    if(kind==='MINTOIL')assert.match(await card.innerText(),/Верни торговую дорогу/);
    if(kind==='STARCORDIAL')assert.match(await card.innerText(),/Ульян/);
    await shot('recipe-book-'+kind);
    await press('recipe-book');
  }
  assert.deepEqual((await read()).history,before.history,'Reading the recipe book changed the save');
  await close();

  async function cook(kind){
    const formula=artisanFormula(kind);
    step('physically cook '+kind);
    await walk.approach('cauldron');await walk.interact('cauldron');
    await press('formula-'+kind);
    const {s,before}=await event('FREE_BREW',null,()=>press('cook-'+kind));
    assert.deepEqual(s.brewing.recipe.needs,formula.needs);
    assert.equal(s.brewing.recipe.kind,kind); assert.equal(s.brewing.product,formula.product);
    assert.equal(s.brewing.readyAt-s.brewing.startedAt,formula.seconds*1000);
    for(const [item,n] of Object.entries(formula.needs))assert.equal(count(before,item)-count(s,item),n,'Ingredients '+kind+'/'+item);
    assert.equal(count(before,formula.product),count(s,formula.product),'Product appeared before brewing');
    assert.equal(await ctl('collect').isDisabled(),true);
    await away(s.brewing.readyAt);
    const batch=await event('COLLECT',null,()=>press('collect'));
    assert.equal(count(batch.s,formula.product)-count(batch.before,formula.product),1);
    assert.equal(batch.s.brewing,null);
    await shot('cooked-'+kind);await close();
  }
  await cook('ROOTLACQUER');
  await travel('forest');
  const roots0=await read(),rootAvailability=eOf(roots0).nodes?.forestroot;
  if(typeof rootAvailability==='number')await away(rootAvailability);
  const gathered=await use('forestroot');
  assert.equal(count(gathered.s,'forestroot')-count(roots0,'forestroot'),1);
  await travel('village');
  await catalogue('brew');await click(el('#eco-modal .catalog-owned summary'));await press('exp-process');
  const milled=await event('ECON_PROCESS','rootpowder',()=>press('exp-process-do'));
  assert.equal(count(milled.s,'rootpowder')-count(milled.before,'rootpowder'),1);
  assert.equal(count(milled.before,'forestroot')-count(milled.s,'forestroot'),1);
  await close();
  const grow=s=>expandedGardenStatus(s).plots.find(o=>o.id==='bed').plants.find(p=>p.id==='lunarflower').ms;
  await catalogue('garden');
  const shelf=await event('ECON_BUY','seedrack',()=>press('renovate-seedrack'));
  assert.equal(shelf.before.coins-shelf.s.coins,85);
  assert.equal(count(shelf.before,'rootpowder')-count(shelf.s,'rootpowder'),1);
  assert.equal(grow(shelf.s),grow(shelf.before)*.75);
  if(await el('#eco-modal .catalog-owned[open]').count()===0)await click(el('#eco-modal .catalog-owned summary'));
  assert.equal(await el('#eco-modal .catalog-owned[open] [data-project="seedrack"]').count(),1);
  assert.equal(await el('#eco-modal .catalog-stock [data-project="seedrack"]').count(),0);
  await shot('bought-seed-rack');await close();

  await walk.approach('bed');
  await page.waitForFunction(()=>window.polishArt.items['seedrack.webp']?.scene===null,null,{timeout:15000});
  await shot('seed-rack-in-world');
  await walk.interact('bed');
  const crop=await event('ECON_PLANT',null,()=>press('exp-plant-bed-lunarflower'));
  assert.equal(crop.s.crop.item,'lunarflower');
  assert.equal(crop.s.crop.readyAt-crop.s.crop.plantedAt,grow(shelf.s));
  assert.equal(count(crop.before,'seedLunarflower')-count(crop.s,'seedLunarflower'),1);
  await close();
  await comp('kapel');
  await walk.approach(waterPool.id);await walk.interact(waterPool.id);
  const picked=await event('FOX_WATER_HARVEST',null,()=>press('fox-water-harvest'));
  assert.equal(count(picked.s,'waterlily')-count(picked.before,'waterlily'),1);
  await close();
  await away(crop.s.crop.readyAt);
  await walk.approach('bed');await walk.interact('bed');
  const harvest=await event('ECON_HARVEST',null,()=>press('exp-harvest-bed'));
  assert.ok(count(harvest.s,'lunarflower')-count(harvest.before,'lunarflower')>=2);
  assert.equal(harvest.s.crop,null);
  await close();
  await cook('LILYTEA');


  const after=await replay();
  assert.ok(count(after,'rootlacquer')>0&&count(after,'lilytea')>0&&ix(after).seedrack,
    'Products or the upgrade disappeared after reloading the same test game');

  await press('village');
  const offerId='job-ROOTLACQUER-0';
  await press(offerId);
  assert.match(await el('#eco-modal .sheet:visible').innerText(),/Старые зарубки/);
  const taken=await event('FREE_ACCEPT',null,()=>press('accept'));
  assert.ok(taken.s.free.accepted.includes(offerId));
  assert.equal(taken.s.coins,taken.before.coins,'Coins appeared without a client handover');
  await close();
  await walk.approach('miller');await walk.interact('miller');
  if(await ctl(offerId).count())await press(offerId);
  const sale=await event('FREE_SELL',null,()=>press('hand-in'));
  assert.equal(sale.s.coins-sale.before.coins,67);
  assert.equal(sale.s.xp-sale.before.xp,14);
  assert.equal(count(sale.before,'rootlacquer')-count(sale.s,'rootlacquer'),1);
  assert.ok(!sale.s.free.accepted.includes(offerId)); await shot('woodlacquer-real-order');
  await close();

}

try {
  if(mode==='visual'||mode==='both')await play('visual',[1280,800],visualSeed,visual);
  if(mode==='recipes'||mode==='both')await play('recipes',[390,844],recipeSeed,recipes);
  if(mode==='camera'||mode==='regions'){
    const sizes=[[360,640],[390,844],[1280,800]].filter(([w])=>
      !process.env.ECONOMY_VIEWPORTS||process.env.ECONOMY_VIEWPORTS.split(',').includes(String(w)));
    assert.ok(sizes.length,'No matching viewports');
    const run=mode==='camera'?camera:(await import('./economy-regions.mjs')).regions;
    for(const size of sizes)await play(mode,size,visualSeed,run);
  }
} finally { await browser.close(); }
