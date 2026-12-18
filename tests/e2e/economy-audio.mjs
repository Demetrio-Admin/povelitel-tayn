/** Sound smoke test through the same trimmed / entry as the private alpha. */
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import { watchPhysicalWorld, physicalWalk } from './economy-walk.mjs';
import { EXPANSION_PORTALS } from '../../src/economy/expansionWorld.js';

const dist = path.resolve(process.env.ECONOMY_DIST || 'dist-economy-preview');
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css','.json':'application/json','.webp':'image/webp','.png':'image/png','.woff':'font/woff','.woff2':'font/woff2','.svg':'image/svg+xml','.ico':'image/x-icon','.ogg':'audio/ogg','.mp3':'audio/mpeg'};
const server=createServer(async(req,res)=>{
 try { const url=decodeURIComponent(new URL(req.url,'http://localhost').pathname); const file=path.resolve(dist,url==='/'?'index.html':'.'+url); if(path.relative(dist,file).startsWith('..'))throw Error('Forbidden'); const data=await fs.readFile(file); res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob:"}).end(data); }
 catch {if(!res.headersSent)res.writeHead(404);res.end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined,args:['--no-sandbox']});
const settings='koldovstvo.economy.alpha.settings.trial7';
try {
 for(const [width,height] of [[390,844],[1280,800]]){
  const errors=[], audioRequests=[];
  const context=await browser.newContext({viewport:{width,height},isMobile:width<600,hasTouch:width<600});
  const page=await context.newPage();
  await page.addInitScript(()=>{
   const starts=[];window.__audioQA={starts};
   const originalStart=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){const result=originalStart.apply(this,args);starts.push({loop:this.loop,duration:this.buffer?.duration||0,time:performance.now()});return result;};
  });
  page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());if(r.url().includes('/economy/audio/'))audioRequests.push(r.url());});
  await page.goto(base+'/');
  const button=n=>page.locator(`[data-action="${n}"]:visible`).last();
  const press=async n=>width<600?button(n).tap():button(n).click();
  await button('start-story').waitFor();
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(()=>window.__audioQA.starts.length),0,'Autoplay before gesture');
  await press('start-story');await button('skip-cutscene').waitFor();await press('skip-cutscene');
  await page.waitForFunction(()=>window.__audioQA.starts.some(x=>x.loop&&x.duration>39),null,{timeout:15000});
  assert.ok(audioRequests.some(url=>/cozy\.(ogg|mp3)/.test(url)),'Home track not loaded');
  await page.locator('.sheet[data-kind="knock"]').waitFor(); await press('close'); // Goran knocks with the robin
  await press('menu');
  // The chosen volume/mute controls are intentionally in the existing menu.
  const menu=page.locator('#eco-modal .sheet:visible');
  assert.match(await menu.innerText(),/Музыка/);assert.match(await menu.innerText(),/Звук|Эффект/);
  await press('music');
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage[k]).music,settings),false);
  await press('music');
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage[k]).music,settings),true);
  await press('effects');
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage[k]).effects,settings),false);
  await press('effects');
  const volume=page.locator('[data-audio-volume=effectsVolume]');
  await volume.fill('70');
  assert.equal(await page.evaluate(k=>JSON.parse(localStorage[k]).effectsVolume,settings),70);
  await page.screenshot({path:'/tmp/economy-audio-menu-'+width+'.png'});
  await page.reload();await button('menu').waitFor();await press('menu');
  assert.equal(await page.locator('[data-audio-volume=effectsVolume]').inputValue(),'70');
  assert.deepEqual(errors,[]);
  console.log('PASS audio smoke',width,height,'requests',audioRequests.length,'actual buffer starts',await page.evaluate(()=>window.__audioQA.starts.length));
  await context.close();
 }
 // A genuine old save has already unlocked the locations. Exercise the
 // actual journal routes + the forest sign, not injected scene state.
 const fixture=JSON.parse(await fs.readFile(new URL('../fixtures/economy-estate-6a6898e.json',import.meta.url),'utf8'));
 const saved='koldovstvo.economy.alpha.v1.trial7';
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,storageState:{cookies:[],origins:[{origin:base,localStorage:[{name:saved,value:JSON.stringify(fixture)}]}]}});
 const page=await context.newPage(), requests=[], errors=[];
 page.setDefaultTimeout(25000);
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());if(r.url().includes('/economy/audio/'))requests.push(r.url());});
 await page.addInitScript(()=>{
   const probe=window.__audioQA={starts:[],matrix:null,hero:null};
   const start=AudioBufferSourceNode.prototype.start;
   AudioBufferSourceNode.prototype.start=function(...args){const result=start.apply(this,args);probe.starts.push({loop:this.loop,duration:this.buffer?.duration||0,time:performance.now()});return result;};
   const ctx=CanvasRenderingContext2D.prototype, draw=ctx.drawImage;
   ctx.drawImage=function(image,...args){
     draw.call(this,image,...args);
     if(this.canvas.parentElement?.id!=='eco-world')return;
     if(image instanceof HTMLCanvasElement&&image.width>=720&&args.length===2){
       const m=this.getTransform();
       if(!document.querySelector('#eco-app').dataset.scene||image.width===720&&image.height===1280&&args[0]===0&&args[1]===0)probe.matrix=[m.a,m.b,m.c,m.d,m.e,m.f];
     }
     if(/\/(hero|warlock)_(side|up|down|walk)/.test(image.src||'')&&args.length>=4&&probe.matrix){
       const m=this.getTransform(),[a,,,d,e,f]=probe.matrix;
       probe.hero={x:(m.e-e)/a,y:(m.f-f)/d,moving:image.src.includes('_walk_')};
     }
   };
 });
 await page.addInitScript(watchPhysicalWorld);
 await page.goto(base+'/');
 const walk=physicalWalk(page,{mobile:true,read:()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)),saved)});
 const press=async n=>page.locator(`[data-action="${n}"]:visible`).last().tap();
 await press('menu');
 await page.waitForFunction(()=>window.__audioQA.starts.some(x=>x.loop&&x.duration>41));
 await press('daily');
 await page.waitForTimeout(500);
 const n=await page.evaluate(()=>window.__audioQA.starts.length);
 await press('daily-claim');
 await page.waitForFunction(n=>window.__audioQA.starts.slice(n).some(x=>!x.loop&&x.duration>.6&&x.duration<.7),n);
 await press('close');
 const guide=async id=>{
   await press('book');await press('trail-'+id);
   const p=EXPANSION_PORTALS[id];
   await walk.approach(p.id);
   await page.waitForFunction(p=>{const h=window.__audioQA.hero;return h&&!h.moving&&Math.hypot(h.x-p.x,h.y-p.y)<125;},{x:p.x,y:p.y});
   return p;
 };
 await guide('mill');
 assert.ok(requests.some(r=>/shop\.(ogg|mp3)/.test(r)),'Village score missing');
 await page.waitForFunction(()=>window.__audioQA.starts.some(x=>x.loop&&x.duration>39&&x.duration<41));
 const p=await guide('forest');
 const sign=await page.evaluate(({x,y})=>{const c=document.querySelector('#eco-world canvas'),r=c.getBoundingClientRect(),m=window.__audioQA.matrix;return {x:r.x+(x*m[0]+y*m[2]+m[4])*r.width/c.width,y:r.y+(x*m[1]+y*m[3]+m[5])*r.height/c.height};},{x:p.x+p.signOffset[0],y:p.y+p.signOffset[1]});
 await page.touchscreen.tap(sign.x,sign.y);
 await page.locator('#eco-app[data-scene=forest]').waitFor();
 await page.waitForFunction(()=>window.__audioQA.starts.filter(x=>x.loop&&x.duration>39&&x.duration<41).length>=2);
 assert.ok(requests.some(r=>/forest\.(ogg|mp3)/.test(r)),'Forest score missing');
 assert.deepEqual(errors,[]);
 console.log('PASS real location walk + actual reward SFX',requests.length,'audio requests');
 await context.close();
} finally {await browser.close();await new Promise(r=>server.close(r));}
