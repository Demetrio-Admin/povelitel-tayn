/**
 * A slow trail shows real progress. Serve the preview build over HTTP and
 * trickle one scene plate, then walk to the garden from a genuine 6a6898e save.
 * The overlay must climb towards 99 %, never show 100 % before the map is
 * ready, and the garden must still open. A second visit with a dead plate
 * request must leave the trail instead of waiting forever.
 * Run after prepare-preview.mjs. ECONOMY_DIST and ECONOMY_ENTRY are optional.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';
import {watchPhysicalWorld,physicalWalk} from './economy-walk.mjs';
import {EXPANSION_PORTALS} from '../../src/economy/expansionWorld.js';

const dist=path.resolve(process.env.ECONOMY_DIST||fileURLToPath(new URL('../../dist-economy-preview/',import.meta.url)));
const entry=process.env.ECONOMY_ENTRY||'index.html';
const seed=JSON.parse(await fs.readFile(new URL('../fixtures/economy-estate-6a6898e.json',import.meta.url),'utf8'));
const save='koldovstvo.economy.alpha.v1.trial7';
const plate='/assets/economy/expansion/garden.webp';
const types={'.html':'text/html','.js':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png',
  '.json':'application/json','.mp3':'audio/mpeg','.ogg':'audio/ogg','.woff2':'font/woff2','.svg':'image/svg+xml'};
await fs.access(path.join(dist,entry));

let mode='slow';
const server=http.createServer(async(req,res)=>{
  const url=new URL(req.url,'http://x'), file=path.resolve(dist,url.pathname==='/'?entry:'.'+decodeURIComponent(url.pathname));
  if(path.relative(dist,file).startsWith('..')){res.writeHead(403).end();return;}
  let body;
  try{body=await fs.readFile(file);}catch{res.writeHead(404).end();return;}
  const head={'content-type':types[path.extname(file)]||'application/octet-stream','content-length':body.length,'cache-control':'no-store'};
  if(url.pathname!==plate||mode==='fast'){res.writeHead(200,head).end(body);return;}
  res.writeHead(200,head);
  if(mode==='dead'){res.write(body.subarray(0,4096));return;}  // Then silence: the request never ends.
  for(let i=0;i<body.length;i+=6000){
    if(res.destroyed)return;
    res.write(body.subarray(i,i+6000));
    await new Promise(r=>setTimeout(r,160));
  }
  res.end();
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;

const browser=await chromium.launch();
const issues=[];
try{
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,locale:'ru-RU',reducedMotion:'reduce',
    storageState:{cookies:[],origins:[{origin,localStorage:[{name:save,value:JSON.stringify(seed)},{name:'koldovstvo.economy.motion',value:'auto'},
      {name:'koldovstvo.economy.alpha.settings.trial7',value:JSON.stringify({music:false,questVisible:false})}]}]}});
  page.setDefaultTimeout(30000);
  page.on('pageerror',e=>issues.push(e.message));
  page.on('console',m=>{if(m.type()==='error'&&!/Не удалось открыть карту/.test(m.text()))issues.push(m.text());});
  await page.addInitScript(watchPhysicalWorld);
  await page.addInitScript(()=>{
    // Record every percent the trail overlay drew.
    window.trailSeen=[];
    new MutationObserver(list=>{
      for(const m of list)if(m.attributeName==='data-trail-progress'){
        const v=m.target.dataset.trailProgress;
        if(v!==undefined&&window.trailSeen.at(-1)!==+v)window.trailSeen.push(+v);
      }
    }).observe(document,{subtree:true,attributes:true,attributeFilter:['data-trail-progress']});
  });
  const read=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),save);
  const walk=physicalWalk(page,{read,mobile:true});
  await page.goto(origin+'/?journey=trial7');
  await page.locator('#eco-app[data-journey="trial7"] #eco-world canvas').waitFor();
  await page.waitForFunction(()=>window.economyPhysical?.hero);
  assert.equal((await read()).free.expansion.scene,null);

  const gate=EXPANSION_PORTALS.garden;
  const enter=async()=>{
    await walk.approach(gate.id);
    await walk.tapPoint({x:gate.x+gate.signOffset[0],y:gate.y+gate.signOffset[1]});
  };
  const close=async()=>{
    const c=page.locator('#eco-modal [data-action="close"]:visible').last();
    if(await c.count())await c.tap();
  };

  // 1. A slow plate: the overlay climbs and the garden opens.
  await enter();
  if(process.env.ECONOMY_SCREENSHOTS){
    await page.waitForFunction(()=>+document.querySelector('#eco-world canvas')?.dataset.trailProgress>=40);
    await page.screenshot({path:path.join(process.env.ECONOMY_SCREENSHOTS,'trail-loading-390.png')});
  }
  await page.waitForFunction(()=>window.economyPhysical.hero?.scene==='garden');
  await page.waitForFunction(()=>!document.querySelector('#eco-world canvas')?.hasAttribute('data-trail-progress'));
  const seen=await page.evaluate(()=>window.trailSeen);
  // The tap on the sign already starts the download, so the overlay may
  // open part way. It must still climb in several visible steps.
  assert.ok(seen.length>=4,'Too few progress frames: '+JSON.stringify(seen));
  assert.ok(seen[0]<60,'The plate was not slow enough to test the overlay: '+JSON.stringify(seen));
  assert.ok(seen.every((v,i)=>v>=0&&v<=99&&(!i||v>seen[i-1])),'Progress must rise, within 0..99: '+JSON.stringify(seen));
  assert.ok(seen.at(-1)>=80,'Progress stalled before the map was ready: '+JSON.stringify(seen));
  assert.equal((await read()).free.expansion.scene,'garden');
  await close();
  console.log('PASS slow trail',seen.join(' → '));

  // 2. A request that stops sending leaves the trail with a hint, not a frozen screen.
  mode='fast';
  await page.evaluate(()=>{window.trailSeen=[];});
  const exit=await read();
  await walk.approach('scene-exit');await walk.interact('scene-exit');
  await page.waitForFunction(()=>window.economyPhysical.hero?.scene===null);
  await close();
  assert.notEqual((await read()).history.length,exit.history.length);
  mode='dead';
  const started=Date.now();
  await enter();
  await page.waitForFunction(()=>window.trailSeen.length>0);
  await page.waitForFunction(()=>window.economyPhysical.hero?.scene===null&&!document.querySelector('#eco-world canvas')
    ?.hasAttribute('data-trail-progress'),null,{timeout:40000});
  const waited=Date.now()-started;
  assert.ok(waited<35000,'A dead trail kept the player waiting '+waited+' ms');
  console.log('PASS dead trail released after',waited,'ms');
  assert.deepEqual(issues,[]);
}finally{
  await browser.close();
  server.close();
}
