/**
 * Days 4 through 10 in the same private trial7 game. First build and trim with
 * vite.economy.config.js and tools/economy/prepare-preview.mjs. Run with:
 *
 *   ECONOMY_SCREENSHOTS=/tmp/days node tests/e2e/economy-late-days.mjs
 *
 * ECONOMY_DIST, ECONOMY_VIEWPORTS, CHROMIUM_EXECUTABLE_PATH and ECONOMY_TRACE
 * are optional. Both seeds are genuine browser saves: the estate regression
 * (6a6898e) and a witch after prepEconomy() in economy-days.mjs (7d7a535).
 * No game calls in the browser, injected state transitions, teleports or speed hacks.
 * Idle production or closed-tab waits use the Playwright clock.
 */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright';
import { watchPhysicalWorld, physicalWalk } from './economy-walk.mjs';
import { EXPANSION_PORTALS, SCENE_LAYOUT, SCENE_RESOURCES, sceneNav, sceneHit, sceneWithinReach,
  sceneApproach, sceneTargets, HOLD_MS } from '../../src/economy/expansionWorld.js';
import { expansionStatus } from '../../src/economy/expansionProgress.js';
import { walkPath } from '../../src/economy/world.js';
import { bounds } from '../../src/economy/worldData.js';

const dist = path.resolve(process.env.ECONOMY_DIST ?? fileURLToPath(new URL('../../dist-economy-preview/',import.meta.url)));
const readSeed = async id => JSON.parse(await fs.readFile(new URL('../fixtures/economy-'+id+'.json',import.meta.url),'utf8'));
const seeds = { warlock:await readSeed('estate-6a6898e'), witch:await readSeed('owl-7d7a535') };
const shots = process.env.ECONOMY_SCREENSHOTS;
const sizes = [[360,640,'warlock'],[390,844,'witch'],[1280,800,'warlock']]
  .filter(([w]) => !process.env.ECONOMY_VIEWPORTS || process.env.ECONOMY_VIEWPORTS.split(',').includes(String(w)));
const root='koldovstvo.economy.alpha.v1', saveKey=root+'.trial7';
const worlds={road:[3600,4200],station:[3400,4000],town:[3800,4400]};
const mime={'.html':'text/html; charset=utf-8','.webp':'image/webp','.png':'image/png','.ico':'image/x-icon',
  '.jpeg':'image/jpeg','.jpg':'image/jpeg','.js':'text/javascript','.css':'text/css','.json':'application/json',
  '.svg':'image/svg+xml','.woff':'font/woff','.woff2':'font/woff2','.mp3':'audio/mpeg','.ogg':'audio/ogg'};
assert.ok(sizes.length,'No matching viewport');
if(shots) await fs.mkdir(shots,{recursive:true});
for(const f of ['index.html','trial7.html'])await fs.access(path.join(dist,f));
for(const f of ['next.html','admin.html'])assert.ok(!(await fs.readdir(dist)).includes(f),'Use the isolated preview');
const server=createServer(async(req,res)=>{
  try {
    const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname);
    const file=path.resolve(dist,url==='/'?'index.html':'.'+url);
    if(path.relative(dist,file).startsWith('..'))throw Error('Forbidden path');
    const data=await fs.readFile(file);
    res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream',
      'Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:"}).end(data);
  } catch {res.writeHead(404).end('Not found');}
});

// Observe actual drawing transforms, sprites and trusted pointers. The hero
// sprite's local origin is at the feet; scaling and camera are measured on
// the game canvas rather than inferred from the intended coordinates.
function observe(){
  const view=window.lateProbe={steps:[],pointers:{},painted:{},frame:0};
  const ctx=CanvasRenderingContext2D.prototype,{scale,translate,drawImage}=ctx;
  let fresh=false;
  ctx.scale=function(x,y){
    scale.call(this,x,y);
    if(this.canvas.parentElement?.id==='eco-world' && x>0 && x===y) {
      const t=this.getTransform();
      fresh=t.e===0 && t.f===0 && Math.abs(720*t.a-this.canvas.width)<2;
    }
  };
  ctx.translate=function(x,y){
    translate.call(this,x,y);
    if(!fresh||this.canvas.parentElement?.id!=='eco-world')return;
    fresh=false;
    const t=this.getTransform();
    view.transform={a:t.a,d:t.d,e:t.e,f:t.f};
    view.scene=document.querySelector('#eco-app').dataset.scene||'village';
    view.frame++;
  };
  ctx.drawImage=function(image,...args){
    drawImage.call(this,image,...args);
    const src=image.src;
    if(!src||!view.transform||this.canvas.parentElement?.id!=='eco-world')return;
    if(src.includes('/economy/late/'))view.painted[src.split('/').pop()]=true;
    if(!/\/(hero|warlock)_(side|up|down|walk)/.test(src)||args.length<4)return;
    const m=this.getTransform(), t=view.transform;
    const x=(m.e-t.e)/t.a,y=(m.f-t.f)/t.d;
    view.hero={x,y,moving:src.includes('_walk_'),frame:view.frame,scene:view.scene,
      height:args.at(-1)*m.d/this.canvas.width,origin:[-t.e/t.a,-t.f/t.d]};
    const last=view.steps.at(-1);
    if(!last||last.scene!==view.scene||Math.hypot(last.x-x,last.y-y)>1)view.steps.push(view.hero);
  };
  for(const name of ['pointerdown','pointermove','pointerup']) document.addEventListener(name,e=>{
    if(!e.isTrusted||!e.target.matches('#eco-world canvas'))return;
    const id=[view.scene,e.pointerType,name].join(':');
    view.pointers[id]=(view.pointers[id]||0)+1;
  },true);
}
const eOf=s=>s.free.expansion, late=s=>eOf(s).late, trade=s=>eOf(s).trade;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const count=(s,id)=>(s.inventory[id]||0)+(eOf(s).storage.chest[id]||0);
const amount=o=>Object.values(o||{}).reduce((a,b)=>a+b,0);

async function play(browser,origin,[width,height,hero]){
  const original=seeds[hero];
  const mobile=width<600, errors=[], assets=new Set(), pointers={}, drawn={}, steps=[];
  const keep={[root]:'keep-original',[root+'.trial6']:'keep-earlier',[root+'.pre-expansion-v1.trial7']:'keep-backup'};
  const storage={...keep,[saveKey]:JSON.stringify(original)};
  const context=await browser.newContext({viewport:{width,height},hasTouch:mobile,isMobile:mobile,
    locale:'ru-RU',reducedMotion:width===390?'reduce':'no-preference',
    storageState:{cookies:[],origins:[{origin,localStorage:[...Object.entries(storage).map(([name,value])=>({name,value})),
      {name:'koldovstvo.economy.motion',value:'auto'}]}]}});
  const page=await context.newPage(), cdp=await context.newCDPSession(page);
  let at='boot', scene='village', skipped=0, heroHeight;
  const start=Date.now();
  page.setDefaultTimeout(25000);
  await page.addInitScript(observe);
  await page.addInitScript(watchPhysicalWorld);
  await page.clock.install({time:new Date(original.now)});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',e=>{if(e.type()==='error')errors.push(e.text());});
  page.on('request',req=>{if(new URL(req.url()).origin!==origin||req.method()!=='GET')errors.push(req.method()+' '+req.url());});
  page.on('response',res=>{
    if(res.status()>=400)errors.push(res.status()+' '+res.url());
    else assets.add(new URL(res.url()).pathname);
  });
  const el=q=>page.locator(q);
  const control=name=>el('[data-action="'+name+'"]:visible').last(), modal=el('#eco-modal');
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),saveKey);
  const walk=physicalWalk(page,{read,mobile});
  const position=()=>page.evaluate(()=>window.lateProbe.hero);
  const trace=(...msg)=>{if(process.env.ECONOMY_TRACE)console.log(width,Math.round((Date.now()-start)/1000),scene,...msg);};
  const mark=id=>{at=id;trace(id);};
  const press=async b=>{if(mobile)await b.tap();else await b.click();};
  const action=async id=>{
    mark(id);await press(control(id));
    // The shortcut identifies the place; only a world tap now engages it.
    if(id.startsWith('walk-'))await walk.interact(id.slice(5));
  };
  const closed=()=>modal.waitFor({state:'hidden'});
  async function close(){
    if(await control('close').isVisible())await action('close');
    await closed();
  }
  async function inspect(name){
    await page.waitForTimeout(300);
    const issues=await page.evaluate(()=>{
      const bad=[], app=document.querySelector('#eco-app').getBoundingClientRect();
      if(document.documentElement.scrollWidth>innerWidth+1)bad.push('Horizontal overflow');
      if(/\[object Object\]|undefined|NaN/.test(document.body.innerText))bad.push('Template artifact');
      if(document.querySelector('vite-error-overlay, nextjs-portal'))bad.push('Framework error');
      if(document.querySelectorAll('#eco-modal .sheet:not([hidden])').length>1)bad.push('Stacked modals');
      for(const b of document.querySelectorAll('.sheet button,#eco-hud button')){
        const r=b.getBoundingClientRect();
        if(!r.width||!r.height||getComputedStyle(b).visibility==='hidden')continue;
        if(r.left<app.left-2||r.right>app.right+2||b.id!=='eco-profile'&&b.scrollWidth>b.clientWidth+3)
          bad.push('Clipped '+(b.innerText||b.id));
      }
      for(const i of document.images)if(i.getBoundingClientRect().width&&i.complete&&!i.naturalWidth)bad.push('Missing '+i.src);
      return bad;
    });
    if(shots)await page.screenshot({path:path.join(shots,width+'-'+name+'.png')});
    assert.deepEqual(issues,[],name);
    assert.deepEqual(errors,[],name);
  }
  async function boot(){
    await el('#eco-app[data-journey="trial7"]').waitFor();
    await el('#eco-world canvas').waitFor();
    await page.waitForFunction(place=>window.lateProbe.hero?.scene===place,scene);
    const s=await read();
    assert.equal(s.hero,hero);
    assert.deepEqual(s.history.slice(0,original.history.length),original.history,'Existing events changed');
    assert.equal(eOf(s).scene||'village',scene);
    assert.deepEqual(await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(keep)),keep);
    assert.ok(eOf(s).swamp.owl);
    heroHeight??=(await position()).height;
  }
  async function record(){
    const got=await page.evaluate(()=>{
      const v=window.lateProbe;
      return {pointers:v.pointers,painted:v.painted,steps:v.steps.splice(0)};
    });
    Object.assign(drawn,got.painted);
    for(const [k,v] of Object.entries(got.pointers))pointers[k]=(pointers[k]||0)+v;
    for(const p of got.steps) {
      assert.ok(Math.abs(p.height-heroHeight)<.001,'Hero resized on '+p.scene);
      if(worlds[p.scene]){
        const [w,h]=worlds[p.scene];
        assert.ok(p.x>0&&p.x<w&&p.y>0&&p.y<h,'Outside map: '+JSON.stringify(p));
      }
      steps.push(p);
    }
  }
  async function reload(away=0){
    const before=await read();
    await record();
    if(away){
      const now=await page.evaluate(()=>Date.now());
      await page.goto('about:blank');
      await page.clock.setSystemTime(now+away); skipped+=away;
      await page.goto(origin+'/');
    }else await page.reload();
    await boot();
    const s=await read();
    assert.deepEqual(s.history.slice(0,before.history.length),before.history,'Reload changed previous events');
    assert.deepEqual(late(s),late(before),'Story changed on reload');
    assert.equal(eOf(s).active,eOf(before).active);
    assert.equal(s.sapphires,before.sapphires);
    return s;
  }
  async function advance(deadline){
    const now=await page.evaluate(()=>Date.now());
    if(deadline>now){await page.clock.setSystemTime(deadline+50);skipped+=deadline+50-now;}
    await page.waitForTimeout(960);
  }
  async function event(type,id,perform){
    const before=await read();
    await perform();
    await page.waitForFunction(([k,n,t,id])=>JSON.parse(localStorage.getItem(k)).history.slice(n)
      .some(a=>a.type===t&&(!id||a.id===id)),[saveKey,before.history.length,type,id],{timeout:10000});
    const s=await read();
    const events=s.history.slice(before.history.length).filter(a=>a.type===type&&(!id||a.id===id));
    assert.equal(events.length,1,at+' fired twice');
    return {before,s,event:events[0]};
  }
  // Convert *painted* map points to CSS pixels. Reject any tap obscured by
  // a sheet, hint, HUD or button, including the first 360 px mobile layout.
  async function project(points,required=true){
    const hits=await page.evaluate(points=>{
      const c=document.querySelector('#eco-world canvas'), r=c.getBoundingClientRect(), m=window.lateProbe.transform;
      return points.map(({x,y})=>{
        const xx=Math.round(r.x+(x*m.a+m.e)*r.width/c.width);
        const yy=Math.round(r.y+(y*m.d+m.f)*r.height/c.height);
        const top=document.elementFromPoint(xx,yy);
        return {x:xx,y:yy,ok:top===c,blocker:top?.outerHTML.slice(0,100)||'offscreen'};
      });
    },points.map(({x,y})=>({x,y})));
    if(required)for(const p of hits)assert.ok(p.ok,[at,p.x,p.y,'blocked by',p.blocker].join(' '));
    return hits;
  }
  async function touchAt(p){
    const [{x,y}]=await project([p]);
    if(mobile)await page.touchscreen.tap(x,y);else await page.mouse.click(x,y);
  }
  const point=id=>{
    const p=SCENE_LAYOUT[scene]?.controls[id]||SCENE_RESOURCES[scene]?.find(r=>r.id===id);
    assert.ok(p,'No '+scene+'/'+id+' on the map');
    return p;
  };
  async function walkFrom(before,p){
    await page.waitForTimeout(140);
    await page.waitForFunction(([place,frame])=>{
      const h=window.lateProbe.hero;
      return h?.scene===place&&!h.moving&&h.frame>frame;
    },[scene,before.frame],{timeout:55000});
    const h=await position();
    if(p)assert.ok(sceneWithinReach(h,p),at+' out of reach from '+[h.x,h.y].join(','));
    if(distance(h,before)>360){
      const samples=await page.evaluate(prev=>window.lateProbe.steps.filter(q=>q.scene===prev.scene&&q.frame>prev.frame),before);
      assert.ok(samples.length>5,'Jumped instead of walking: '+at);
      if(worlds[scene]){
        const g=sceneNav(scene,eOf(await read()));
        for(const pos of samples) {
          const x=Math.round((pos.x-g.x)/g.cell), y=Math.round((pos.y-g.y)/g.cell);
          assert.equal(+g.blocked[x+y*g.cols],0,at+' crossed a collider '+[pos.x,pos.y].join(','));
        }
      }
    }
  }
  async function travel(to){
    const from=scene, surface=scene==='village', returning=to==='village'||['station','town'].includes(scene);
    const door=surface?EXPANSION_PORTALS[to]:point(returning?'scene-exit':'passage-'+to);
    const before=await read(), prev=await position();
    await action('book');
    assert.equal(await el('[data-action="exp-travel"],[data-action^="exp-go-"],[data-action="exp-exit"]').count(),0);
    await action('trail-'+(returning?'village':to));
    await closed();mark(from+' → '+to);
    const afterHint=await position();
    assert.ok(distance(afterHint,prev)<1&&!afterHint.moving,'Journal moved the player');
    await walk.approach(door.id);
    await walkFrom(prev);
    assert.equal((eOf(await read()).scene||'village'),from,'Journal teleported the player');
    if(surface)assert.ok(distance(await position(),door)<130,'Not at village entrance');
    await inspect('approach-'+from+'-'+to);
    const hit=surface?{x:door.x+door.signOffset[0],y:door.y+door.signOffset[1]}:door;
    const result=await event('EXP_WALK',from,()=>touchAt(hit));
    assert.equal(result.event.target,to);
    assert.equal(eOf(result.s).scene||'village',to);
    assert.equal(result.s.history.slice(before.history.length).filter(q=>q.type==='EXP_WALK').length,1);
    scene=to;
    await page.waitForFunction(id=>window.lateProbe.hero?.scene===id,scene);
    const landing=to==='village'?EXPANSION_PORTALS[from].landing:
      SCENE_LAYOUT[to].controls['passage-'+from]?.landing||SCENE_LAYOUT[to].spawn;
    assert.ok(distance(await position(),landing)<25,'Wrong side of '+from+' → '+to);
    await inspect('enter-'+from+'-'+to);
  }
  // An optional root, herb, or familiar isn't always the current objective.
  // Compute a walk along the visible path, then use real taps to approach it.
  // Never send a click to a screen coordinate hidden under another control.
  async function walkTo(p){
    const state=await read(), view=expansionStatus(state), start=await position();
    if(sceneWithinReach(start,p))return;
    const nav=sceneNav(scene,eOf(state)), targets=sceneTargets(scene,state,view);
    for(let i=0;i<60;i++){
      const before=await position();
      if(sceneWithinReach(before,p))return;
      if((await project([p],false))[0].ok){
        await touchAt(p); await walkFrom(before,p);
        return;
      }
      const path=walkPath(nav,before,sceneApproach(p));
      assert.ok(path?.complete,'No walk to '+at);
      // The grid solver returns long straight segments between corners.
      // Subdivide these until we find a visible safe piece of ground.
      const options=[];
      let a=before;
      for(const b of path.points){
        const n=Math.ceil(distance(a,b)/36);
        for(let j=1;j<=n;j++){
          const hit={x:a.x+(b.x-a.x)*j/n,y:a.y+(b.y-a.y)*j/n};
          if(distance(hit,before)>40&&!sceneHit(targets,hit,.45))options.push(hit);
        }
        a=b;
      }
      const hits=await project(options,false), idx=hits.findLastIndex(q=>q.ok);
      assert.ok(idx>=0,'No visible foothold at '+[scene,at,before.x,before.y].join(' '));
      await touchAt(options[idx]);await walkFrom(before);
      assert.ok(distance(before,await position())>12,'Could not advance towards '+at);
    }
    assert.fail('Out of approaches: '+at);
  }
  async function gesture(p,{short=false}={}){
    const move=p.trace?.slice(1)??(p.drop?[p.drop]:[]);
    if(!move.length&&p.kind!=='hold')return touchAt(p);
    const [a,...rest]=await project([p,...move]);
    const finger=(type,x,y)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:x==null?[]:[{x,y,id:1}]});
    if(mobile)await finger('touchStart',a.x,a.y);
    else {await page.mouse.move(a.x,a.y);await page.mouse.down();}
    let previous=a;
    for(const to of rest){
      for(let j=1;j<=7;j++){
        const x=Math.round(previous.x+(to.x-previous.x)*j/7), y=Math.round(previous.y+(to.y-previous.y)*j/7);
        if(mobile)await finger('touchMove',x,y);else await page.mouse.move(x,y);
      }
      previous=to;
    }
    if(p.kind==='hold')await page.waitForTimeout(short?75:HOLD_MS+180);
    if(mobile)await finger('touchEnd');else await page.mouse.up();
  }
  async function use(id,confirm=false){
    mark(scene+'/'+id);
    const p=point(id);
    await walkTo(p);
    assert.ok(sceneWithinReach(await position(),p));
    const r=await event(p.kind==='resource'?'EXP_GATHER':'EXP_PUZZLE',id,async()=>{
      await gesture(p);
      if(confirm){
        await control('late-sign-kryazh').waitFor();
        await inspect('contract-kryazh');
        await action('late-sign-kryazh');
      }
    });
    assert.equal(r.event.target,scene);
    assert.equal(eOf(r.s).scene,scene,'Unsolicited travel after '+id);
    if(p.kind==='resource'){
      assert.ok(count(r.s,id)>count(r.before,id));
      assert.ok(eOf(r.s).nodes[id]>r.s.now,'Missing respawn');
    }
    await page.waitForTimeout(160);
    await close();
    return r;
  }
  async function companion(id){
    if(eOf(await read()).active===id)return;
    await action('exp-familiars');
    const {before,s}=await event('EXP_FAMILIAR',id,()=>action('exp-familiar-'+id));
    assert.equal(eOf(s).active,id);
    assert.equal(s.coins,before.coins);
    assert.equal(s.sapphires,before.sapphires);
    await close();
  }
  // Story rewards are distinct from the 75/weekly login series, genuine
  // sales and one-time achievements. No seller runs during this chapter.
  function reward(r,coins,gems){
    assert.equal(r.s.coins-r.before.coins,coins,at+' coins');
    assert.equal(r.s.sapphires-r.before.sapphires,gems,at+' sapphires');
  }
  async function road(contract){
    if(contract&&!((await read()).inventory.forestroot)){
      await travel('forest');await use('forestroot');await travel('village');
    }
    await travel('road');
    const before=await read();
    assert.equal(expansionStatus(before).day,4);
    assert.ok(!expansionStatus(before).scenes.station.available);
    await use('innkeeper');
    if(contract)await use('mistmint');
    const roots=point('bridge-roots');
    await walkTo(roots);
    await inspect('04-blocked-bridge');
    const start=await read();
    assert.equal(eOf(start).active,'owl');
    await gesture(roots);
    await page.waitForTimeout(300);
    assert.equal(late(await read()).road.roots,false,'Opened the bridge without Veresk');
    await companion('veresk');
    await gesture(roots,{short:true});
    await page.waitForTimeout(200);
    assert.equal(late(await read()).road.roots,false,'A short tap cast a spell');
    reward(await use('bridge-roots'),50,10);
    await inspect('04-bridge');
    await companion('owl');
    await use('wheel-track');
    await inspect('05-trail');
    for(const [id,n] of [['bridge',1],['pine',3],['inn',2]]){
      for(let j=0;j<n;j++)await use('waystone-'+id);
      assert.equal(late(await read()).road.stones[id],n);
    }
    const lit=await read();
    assert.equal(lit.magic.astral,1,'Awarded Astral II too early');
    assert.ok(late(lit).road.lit);
    await use('driver');
    await inspect('05-reunion');
    const seal=await use('road-seal');
    reward(seal,95,15);
    assert.equal(seal.s.magic.astral,2);
    assert.ok(expansionStatus(seal.s).scenes.station.available);
    assert.ok(!expansionStatus(seal.s).scenes.town.available);
    assert.equal(seal.s.coins-before.coins,145);
  }
  async function station(contract){
    await travel('station');
    await use('keeper');
    for(const side of ['west','center','east'])await use('sample-'+side);
    const tested=await read();
    assert.deepEqual(late(tested).station.samples,{west:'feed',center:'clear',east:'drain'});
    await inspect('06-tested');
    await use('valve-west');
    if(width===360){
      // A mistaken turn is reversible, with neither a reward nor a cost.
      const wrong=await use('valve-west');
      reward(wrong,0,0);
      assert.deepEqual(late(wrong.s).station.valves,late(tested).station.valves);
      await use('valve-west');
    }
    await use('valve-center');
    const stopped=await use('valve-east');
    assert.ok(late(stopped.s).station.stopped);
    reward(stopped,70,10);
    await inspect('06-drain-stopped');
    await use('dispatch');
    const workshop=await use('workshop');
    reward(workshop,115,20);
    assert.ok(expansionStatus(workshop.s).scenes.town.available);
    assert.ok(!expansionStatus(workshop.s).familiar.owned.kryazh);
    if(contract){
      await use('kryazh');
      const lever=await use('kryazh-lock');
      assert.equal(late(lever.s).station.trial,'ready');
      assert.ok(!expansionStatus(lever.s).familiar.owned.kryazh,'Free familiar before payment');
      const signed=await use('kryazh',true);
      reward(signed,-220,0);
      for(const herb of ['mistmint','forestroot'])assert.equal(count(signed.s,herb),count(signed.before,herb)-1);
      assert.ok(expansionStatus(signed.s).familiar.owned.kryazh);
      assert.equal(eOf(signed.s).active,'owl','Unexpectedly replaced equipped companion');
      await companion('kryazh');
      await inspect('07-badger');
      await reload();
    }
    await travel('road');
  }
  async function town(contract){
    await travel('town');
    await use('fair-driver');
    reward(await use('vial'),75,10);
    await inspect('08-memory');
    await use('fair-stall');
    const brake=contract&&width===1280;
    const cart=await use(brake?'balance-lock':'fair-cart');
    assert.ok(late(cart.s).town.cart);
    assert.equal(late(cart.s).town.brake,brake);
    const lantern=await use('fair-lantern');
    reward(lantern,90,15);
    await inspect('09-lantern');
    await use('apothecary');
    reward(await use('council'),135,20);
    await inspect('10-council');
    const jay=await use('trill');
    assert.ok(late(jay.s).town.done&&late(jay.s).town.trill);
    assert.equal(expansionStatus(jay.s).day,10);
    assert.ok(!expansionStatus(jay.s).familiar.owned.trill);
    await inspect('10-jay');
    await travel('road');await travel('village');
    await reload();
  }
  async function route(contract){
    const s=await read();
    await road(contract);await station(contract);await town(contract);
    const finish=await read();
    assert.equal(finish.sapphires-s.sapphires,100,'7 story awards');
    assert.equal(finish.coins-s.coins,630-(contract?220:0));
    const story=finish.history.slice(s.history.length);
    assert.equal(story.filter(a=>a.type==='EXP_WALK').length,s.inventory.forestroot||!contract?6:8);
    assert.ok(!story.some(a=>['EXP_ENTER','EXP_EXIT','PET_DEMO','BANK','ECON_PREMIUM'].includes(a.type)));
    for(const id of ['bridge-roots','road-seal','dispatch','workshop','vial','fair-lantern','council','trill'])
      assert.equal(story.filter(a=>a.type==='EXP_PUZZLE'&&a.id===id).length,1,id+' repeated');
    for(const [id,[w,h]] of Object.entries(worlds)){
      assert.deepEqual([SCENE_LAYOUT[id].width,SCENE_LAYOUT[id].height],[w,h]);
      assert.ok(w>=bounds.w&&h>=bounds.h,id+' smaller than the estate');
      const path=steps.filter(p=>p.scene===id);
      assert.ok(path.filter(p=>p.moving).length>100,'No walking in '+id);
      for(const i of [0,1]){
        const offsets=path.map(p=>p.origin[i]);
        assert.ok(Math.max(...offsets)-Math.min(...offsets)>720,'Camera did not scroll '+id+' axis '+i);
      }
      const input=mobile?'touch':'mouse';
      assert.ok(pointers[id+':'+input+':pointerdown']>5,'No trusted physical interactions in '+id);
    }
    const crossing=steps.filter(p=>p.scene==='road'&&Math.abs(p.y-2180)<45);
    assert.ok(crossing.length&&crossing.every(p=>Math.abs(p.x-695)<=49),'Did not use the river crossing');
    trace('story completed',finish.coins,finish.sapphires);
  }
  const receipt=(type,{id,item,choice}={})=>el('button[data-event="TRADE_'+type+'"]'+
    (id?'[data-id="'+id+'"]':'')+(item?'[data-item="'+item+'"]':'')+
    (choice?'[data-choice="'+choice+'"]':'')+':visible').last();
  async function doTrade(type,fields={}){
    mark(['TRADE',type,fields.id,fields.item,fields.choice].filter(Boolean).join('-'));
    return event('TRADE_'+type,fields.id,()=>press(receipt(type,fields)));
  }
  async function catalogue(tab){
    await action('homestead');
    if(tab!=='house')await action('home-'+tab);
  }
  async function shop(tab='counter'){
    await action('village');await action('late-counter');
    if(tab!=='counter')await action('late-'+tab);
  }
  async function buy(tab,id,price,premium=false){
    await catalogue(tab);
    const row=el('[data-trade-id="'+id+'"]');
    await row.scrollIntoViewIfNeeded();
    assert.match((await row.innerText()).replace(/\s/g,''),new RegExp(price));
    const r=await event('TRADE_BUY',id,async()=>{
      await press(row.locator('button[data-event="TRADE_BUY"]'));
      if(premium)await action('late-confirm');
    });
    reward(r,premium?0:-price,premium?-price:0);
    assert.ok(trade(r.s).owned[id]);
    await inspect('buy-'+id);
    await close();
    return r.s;
  }
  async function brew(){
    await catalogue('brew');await action('walk-cauldron');await action('formula-P');
    const started=await event('FREE_BREW',null,()=>action('cook-P'));
    await close();
    await advance(started.s.brewing.readyAt);
    await catalogue('brew');await action('walk-cauldron');
    const finished=await event('COLLECT',null,()=>action('collect'));
    assert.equal(count(finished.s,'potion'),count(started.before,'potion')+2);
    assert.equal(trade(finished.s).manual,trade(started.before).manual+1);
    await close();
  }
  async function openShop(){
    await shop();
    await action('walk-late-shop');
    await receipt('OPEN').waitFor();
    await inspect('04-counter');
    const shopkeeper=await doTrade('OPEN');
    assert.ok(trade(shopkeeper.s).opened);
    assert.equal(trade(shopkeeper.s).demand,24);
    assert.deepEqual(eOf(shopkeeper.s).economy.upgrades,eOf(shopkeeper.before).economy.upgrades);
    for(const id of ['herb','mushroom'])assert.equal(count(shopkeeper.s,id),count(shopkeeper.before,id)+2);
    await inspect('04-opened');
    await action('late-contracts');
    assert.ok(await receipt('CONTRACT',{id:'small'}).isVisible());
    await inspect('04-contracts');
    await close();
  }
  async function walkToPurchasedLog(){
    await catalogue('garden');
    // Keep checking the real workshop shortcut after the purchase.
    const owned=el('.sheet [data-owned-scope="home-garden"]');
    if(await owned.getAttribute('open')===null)await press(owned.locator('summary'));
    await action('walk-trade-log');
  }
  async function counter(premium){
    await openShop();
    if(premium){
      await catalogue('house');await action('bank');
      assert.match(await modal.innerText(),/тест/iu);
      reward(await event('ECON_BANK','1000',()=>action('bank-1000')),0,1200);
      await close();
    }
    await catalogue('house');
    for(const id of ['seller','clerk','apprentice','alchemist']){
      const row=el('[data-trade-id="'+id+'"]');
      assert.equal(await row.count(),1,id+' not in catalogue');
      assert.equal(await row.locator('button[data-event="TRADE_BUY"]:enabled').count(),0,'Skipped prerequisites '+id);
    }
    await close();
    await buy('garden',premium?'gemlog':'log',premium?150:90,premium);
    await walkToPurchasedLog();
    const planted=await doTrade('LOG',{choice:'plant'});
    assert.equal(count(planted.s,'mushroom'),count(planted.before,'mushroom')-1);
    assert.equal(trade(planted.s).logAt-planted.s.now,90000);
    await close();
    await brew();
    await shop();
    await doTrade('PRICE',{choice:'low'});
    const listed=await doTrade('STOCK',{item:'potion',choice:'one'});
    assert.equal(count(listed.s,'potion'),count(listed.before,'potion')-1);
    const next=trade(listed.s).nextAt;
    for(const choice of ['normal','high']){
      const r=await doTrade('PRICE',{choice});
      assert.equal(trade(r.s).nextAt,next,'Price changed buyer');
      assert.equal(trade(r.s).demand,24,'Price changed demand');
    }
    await inspect('04-price');
    await close();
    const away=await reload(180000);
    assert.equal(trade(away).sold,0,'Offline sale with no seller');
    assert.equal(trade(away).stock.potion,1);
    assert.equal(away.coins,listed.s.coins);
    await walkToPurchasedLog();
    const harvested=await doTrade('LOG',{choice:'harvest'});
    assert.equal(count(harvested.s,'mushroom'),count(harvested.before,'mushroom')+3);
    await close();
    // Complete the visible buyer's wait, not a second offline interval.
    await advance((await page.evaluate(()=>Date.now()))+46000);
    await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).free.expansion.trade.sold===1,saveKey,{timeout:53000});
    const sale=await read(), t=trade(sale);
    assert.deepEqual([t.sold,t.net,t.gross,t.demand,t.commission,t.stock.potion],[1,30,32,18,0,0]);
    assert.equal(sale.coins,away.coins+30);
    await shop();
    const changed=await doTrade('PRICE',{choice:'normal'});
    assert.equal(trade(changed.s).demand,18,'Switch restored demand');
    await close();
    const saved=await reload();
    assert.equal(trade(saved).net,30,'Repeated retail income');
  }
  // A reserved order must survive a restart and pay once, and only when
  // dispatched. Use a day-three remedy on the witch's no-shop story route.
  async function contract(id,item,n,net){
    await shop('contracts');
    const order=await doTrade('CONTRACT',{id});
    const before=trade(order.before);
    assert.deepEqual(trade(order.s).contracts[id],{n,item,net});
    const inStore=s=>count(s,item)+(trade(s).bin[item]||0);
    assert.equal(inStore(order.s),inStore(order.before)-n);
    reward(order,0,0);
    await inspect('reserved-'+id);
    await close();
    const saved=await reload();
    assert.deepEqual(trade(saved).contracts,trade(order.s).contracts);
    await shop('contracts');
    const sent=await doTrade('DELIVER',{id});
    reward(sent,net,0);
    const t=trade(sent.s);
    assert.equal(t.contractsNet,before.contractsNet+net);
    assert.equal(t.contracts[id],undefined);
    assert.equal(t.demand,before.demand);
    assert.equal(inStore(sent.s),inStore(order.s));
    assert.equal(await receipt('DELIVER',{id}).count(),0);
    await close();
    assert.equal((await reload()).coins,sent.s.coins);
  }
  async function artifacts(){
    await buy('magic','waylamp',120);
    const purchased=await buy('magic','sieve',145);
    await catalogue('magic');await action('exp-gear');
    const swap=async(id,choice='equip')=>{
      const r=await doTrade('EQUIP',{id,choice});
      reward(r,0,0);
      return trade(r.s).slots;
    };
    await swap('waylamp');
    assert.deepEqual(await swap('sieve'),{research:'waylamp',craft:'sieve'});
    assert.deepEqual(await swap('waylamp','remove'),{research:null,craft:'sieve'});
    const lens=await event('EXP_EQUIP','lunar-lens',()=>action('exp-equip'));
    reward(lens,0,0);
    assert.deepEqual(trade(lens.s).slots,{research:'lunar-lens',craft:'sieve'});
    assert.deepEqual(await swap('waylamp'),{research:'waylamp',craft:'sieve'});
    assert.doesNotMatch(await modal.innerText(),/\b(ember|dust|artifacts)\b/,'Artifact key shown as description');
    await inspect('10-equipment');
    await close();
    const s=await reload();
    assert.deepEqual(trade(s).slots,{research:'waylamp',craft:'sieve'});
    assert.equal(eOf(s).lens.equipped,false);
    assert.equal(s.coins,purchased.coins);
  }
  async function automation(premium){
    const seller=await buy('house',premium?'clerk':'seller',premium?320:150,premium);
    assert.ok(trade(seller).duty);
    await buy('house','gardener',190);
    await buy('house',premium?'alchemist':'apprentice',premium?420:230,premium);
    if(premium)await buy('brew','gemstill',300,true);
    await shop();
    const listed=await doTrade('STOCK',{item:'potion',choice:'one'});
    await close();
    const sold=await reload(180000), t=trade(sold);
    assert.deepEqual([t.sold,t.net,t.gross,t.demand,t.commission,t.stock.potion],[2,51,58,14,3,0]);
    assert.equal(sold.coins,listed.s.coins+21);
    await shop('line');
    const scheduled=await doTrade('LINE');
    const batches=premium?4:3;
    const line=trade(scheduled.s).line;
    assert.deepEqual([line.remaining,line.growMs,line.brewMs],[batches,90000,premium?45000:60000]);
    for(const k of ['herb','mushroom'])assert.equal(count(scheduled.s,k),count(scheduled.before,k)-1);
    await inspect('10-assignment');
    await close();
    const after=await reload(7200000), u=trade(after);
    assert.equal(u.line,null);
    assert.deepEqual([u.brewCount,u.sold,u.net,u.gross,u.commission],[batches,8,177,214,21]);
    assert.equal(after.coins,scheduled.s.coins+126);
    assert.equal(amount(u.stock),0);
    assert.equal(u.bin.potion,batches*2-6);
    const again=await reload(7200000);
    assert.equal(again.coins,after.coins,'Automation repeated after the shift');
    assert.equal(trade(again).sold,8);
    await shop('line');
    const grow=await doTrade('GROW');
    assert.ok(trade(grow.s).line&&!trade(grow.s).line.brew);
    await close();
    const yieldState=await reload(420000), bin=trade(yieldState).bin;
    assert.deepEqual([bin.herb,bin.mushroom],[batches*2,batches*2]);
    for(let i=0;i<2;i++){
      await shop('line');
      const batch=await doTrade('BATCH');
      await close();
      const done=await reload(90000);
      assert.equal(trade(done).bin.potion,trade(batch.before).bin.potion+2);
      assert.equal(done.coins,again.coins,'Wholesale bottles sold automatically');
    }
    if(premium)await contract('town','potion',6,138);
    else await contract('road','potion',4,88);
    await artifacts();
    await action('menu');await action('daily');
    for(const id of ['sales','orders']){
      reward(await doTrade('MERIT',{id}),0,10);
      assert.equal(await receipt('MERIT',{id}).isEnabled(),false);
    }
    await inspect('10-week');
    await close();
    const final=await reload();
    assert.equal(trade(final).week.claimed.length,2);
    assert.equal(final.history.filter(a=>a.type==='ECON_BANK').length,Number(premium));
  }
  try{
    await page.goto(origin+'/');await boot();
    await inspect('00-migrated');
    const premium=width===1280;
    if(hero==='warlock')await counter(premium);
    await route(hero==='warlock');
    if(hero==='warlock')await automation(premium);
    else {
      assert.ok(!(await read()).history.some(a=>a.type.startsWith('TRADE_')),'The story required a shop purchase');
      await openShop();
      await contract('special','restorative',1,70);
    }
    await inspect('10-home');
    const state=await reload();
    assert.ok(late(state).town.trill);
    assert.deepEqual(errors,[]);
    const illustrations=['inn','npc-innkeeper','npc-daughter','npc-mechanic','npc-apothecary','trel',
      'waystone','fair-stall','root-bridge','council','valve','shop'];
    if(hero==='warlock')illustrations.push('kryazh','mushroom-log');
    for(const id of illustrations)assert.ok(drawn[id+'.webp'],'Sprite not drawn: '+id);
    const t=trade(state);
    console.log(JSON.stringify({width,height,hero,input:mobile?'touch':'mouse',day:expansionStatus(state).day,
      events:state.history.length,coins:state.coins,sapphires:state.sapphires,sold:t.sold,commission:t.commission,
      contractsNet:t.contractsNet,bank:premium,samples:steps.length,files:assets.size,sprites:Object.keys(drawn).length,
      elapsedMs:Date.now()-start,skippedMs:skipped}));
  }catch(err){
    if(shots){
      await page.screenshot({path:path.join(shots,width+'-failure.png')}).catch(()=>{});
      await fs.writeFile(path.join(shots,width+'-failure.json'),JSON.stringify(await read().catch(()=>null)));
    }
    console.error('FAIL',width,scene,at,errors,err.message,await position().catch(()=>null),
      (await el('body').innerText().catch(()=>'')).slice(-1600));
    throw err;
  }finally{await context.close();}
}
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
let browser;
try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||process.env.CHROME_PATH});
  const runs=await Promise.allSettled(sizes.map(route=>play(browser,origin,route)));
  for(const r of runs)if(r.status==='rejected'){console.error(r.reason);process.exitCode=1;}
}finally{await browser?.close();server.close();}

