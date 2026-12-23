/**
 * Слова помещаются в окнах. Открывает окна игры по очереди на ширине 320–430 и падает,
 * если текст обрезан, порван посреди слова, налезает на соседний или кнопка шире себя.
 * node tests/e2e/economy-window-fit.mjs [сохранение] [начальные действия через запятую, вложенные через >]
 * Запускать после prepare-preview.mjs. ECONOMY_DIST меняет папку сборки, FIT_SHOTS сохраняет снимки находок.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
const here = f => fileURLToPath(new URL(f, import.meta.url));
const dist = path.resolve(process.env.ECONOMY_DIST || here('../../dist-economy-preview')), shotsDir = process.env.FIT_SHOTS;
const [fixture = here('../fixtures/economy-estate-6a6898e.json'), roots = 'bag,book,menu,homestead,shop,nav-bank,nav-community,late-shop'] = process.argv.slice(2);
const save = JSON.parse(fs.readFileSync(fixture)), SIZES = [[320, 568], [360, 740], [390, 844], [430, 932]], T0 = Date.now(), LIMIT = +(process.env.FIT_SECONDS || 55) * 1000;
const NAV=/^(bag|book|menu|nav-|shop|social-|daily|late-shop|late-counter|trade|region-tab|storage-tab|familiar$|grimoire|familiars|wild:tab|wild$|wilds|atlas$|atlas-|project-|preview-|homestead|village|orders|board|options|settings|story-profile|bank$|ruble-open|recipes|collection|goals?$|contracts|market|weekly|help|spell-|item-|home-|home$|home:room|home:guest|exp-|estate|palette$|profile)/;
const SKIP=/(claim|buy|craft|build|sell|close|walk|go-|accept|deliver|start|use|harvest|set-|pin|new|reset|logout|equip|confirm|choose|plant|invest|upgrade-|mark|visit|speed|accelerate)/;
const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH}),errors=[];
const ctx=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:'reduce',locale:'ru-RU',storageState:{cookies:[],origins:[{origin:'https://test.invalid',localStorage:[{name:'koldovstvo.economy.motion',value:'off'},{name:'koldovstvo.economy.alpha.v1.trial7',value:JSON.stringify(save)}]}]}});
const page=await ctx.newPage(); page.setDefaultTimeout(4000); page.on('pageerror',e=>errors.push(e.message.slice(0,160)));
await page.clock.install({time:new Date(save.now+1000)});
await page.route('**/*',async r=>{const u=new URL(r.request().url());const f=path.join(dist,u.pathname==='/'?'index.html':u.pathname);if(u.origin!=='https://test.invalid'||!fs.existsSync(f))return r.fulfill({status:404,body:''});await r.fulfill({path:f});});
await page.goto('https://test.invalid/',{waitUntil:'load'}); await page.clock.runFor(1500); await page.waitForTimeout(600);
for(const t of ['Продолжить','Играть','Вернуться']){const q=page.locator('button:visible',{hasText:t}).first();if(await q.count()){await q.click().catch(()=>{});await page.clock.runFor(1500);await page.waitForTimeout(500);}}
await page.clock.resume();await page.waitForTimeout(800);
const measure=()=>page.evaluate(()=>{
 document.querySelectorAll('.sheet details').forEach(d=>d.open=true);
 const root=[...document.querySelectorAll('.sheet')].find(e=>e.offsetParent!==null)||document.querySelector('#eco-app'),out=[],R=root.getBoundingClientRect();
 const say=(k,e,t)=>out.push(k+' | '+(e.closest('[class]')?.className||e.tagName).toString().slice(0,40)+' | '+t.trim().replace(/\s+/g,' ').slice(0,60));
 const vis=e=>{if(!e.checkVisibility({checkOpacity:true,checkVisibilityCSS:true,contentVisibilityAuto:true}))return false;const d=e.closest('details:not([open])');if(d&&!e.closest('summary'))return false;for(let p=e;p&&p!==document.body;p=p.parentElement){const c=getComputedStyle(p);if(c.display==='none'||c.visibility==='hidden'||+c.opacity===0)return false;if(p.clientWidth<=2&&c.overflow!=='visible')return false;}return true;};
 const body=root.querySelector('.sheet-body');if(body&&body.scrollWidth>body.clientWidth+2)say('ЕДЕТ ВБОК',body,body.innerText.slice(0,30));
 const w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),boxes=[];
 for(let n;n=w.nextNode();){const t=n.data;if(!t.trim()||n.parentElement.closest('svg,style,script,textarea'))continue;const e=n.parentElement;if(!vis(e))continue;
  const r=document.createRange();r.selectNodeContents(n);const q=r.getBoundingClientRect();if(!q.width)continue;
  const cs=getComputedStyle(e);if(parseFloat(cs.fontSize)<11)say('МЕЛКО '+parseFloat(cs.fontSize).toFixed(1),e,t);
  if(q.right>R.right+1||q.left<R.left-1)if(!e.closest('nav,[style*=overflow]'))say('ЗА КРАЕМ ОКНА',e,t);
  for(let p=e;p&&p!==root;p=p.parentElement){const c=getComputedStyle(p),b=p.getBoundingClientRect();
   if(/hidden|clip/.test(c.overflowX)&&(q.right>b.right+1.5||q.left<b.left-1.5)){say('ОБРЕЗАНО',e,t);break;}
   if(/hidden|clip/.test(c.overflowY)&&(q.bottom>b.bottom+3||q.top<b.top-3)){say('ОБРЕЗАНО СНИЗУ',e,t);break;}
   if(/auto|scroll/.test(c.overflowX+c.overflowY))break;}
  for(const m of t.matchAll(/[\p{L}\d]{4,}/gu)){const g=document.createRange();g.setStart(n,m.index);g.setEnd(n,m.index+m[0].length);const c=[...g.getClientRects()].filter(x=>x.width>7);if(c.length>1&&Math.abs(c[0].top-c.at(-1).top)>4){say('СЛОВО ПОРВАНО',e,m[0]+' ← '+t);break;}}
  let clip={left:-1e9,top:-1e9,right:1e9,bottom:1e9};for(let p=e;p&&p!==document.body;p=p.parentElement){const c=getComputedStyle(p);if(/auto|scroll|hidden|clip/.test(c.overflowX+c.overflowY)){const b=p.getBoundingClientRect();clip={left:Math.max(clip.left,b.left),top:Math.max(clip.top,b.top),right:Math.min(clip.right,b.right),bottom:Math.min(clip.bottom,b.bottom)};}}
  const stuck=(()=>{for(let p=e;p&&p!==root;p=p.parentElement)if(/sticky|fixed/.test(getComputedStyle(p).position))return true;return false;})();
  for(const c of r.getClientRects()){const k={left:Math.max(c.left,clip.left),right:Math.min(c.right,clip.right),top:Math.max(c.top,clip.top),bottom:Math.min(c.bottom,clip.bottom)};k.height=k.bottom-k.top;if(!stuck&&k.right-k.left>2&&k.height>5)boxes.push([k,e,t]);}}
 for(const x of root.querySelectorAll('button')){if(!vis(x))continue;if(x.scrollWidth>x.clientWidth+3)say('ШИРЕ КНОПКИ',x,x.innerText);}
 for(let i=0;i<boxes.length;i++)for(let j=i+1;j<boxes.length&&j<i+60;j++){const[a,e,t]=boxes[i],[c,f,u]=boxes[j];if(e===f||e.contains(f)||f.contains(e))continue;const x=Math.min(a.right,c.right)-Math.max(a.left,c.left),y=Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top);if(x>4&&y>Math.min(a.height,c.height)*.45)say('НАЕЗД',e,t.trim().slice(0,28)+' × '+u.trim().slice(0,28));}
 return [...new Set(out)];});
const isOpen=()=>page.evaluate(()=>{const e=[...document.querySelectorAll('.sheet')].find(e=>e.offsetParent!==null);return e?(e.dataset.kind||'?')+'|'+(e.querySelector('h1,h2')?.innerText||''):'';});
const closeAll=async()=>{for(let i=0;i<6&&await isOpen();i++){await page.evaluate(()=>{const e=[...document.querySelectorAll('.sheet')].find(e=>e.offsetParent!==null);(e.querySelector('.sheet-close,[data-action=close]')||e.querySelector('button')).click();});await page.waitForTimeout(70);}};
const press=a=>page.evaluate(a=>{const e=[...document.querySelectorAll(`[data-action="${CSS.escape?a.replace(/"/g,''):a}"]`)].filter(e=>e.offsetParent!==null&&!e.disabled).at(-1);if(!e)return false;e.click();return true;},a);
const seen=new Set(),done=new Set(),report={},queue=roots.split(',').map(r=>r.split('>'));let shots=0;
while(queue.length&&Date.now()-T0<LIMIT){const p=queue.shift();await closeAll();let ok=true;for(const a of p){if(!await press(a)){ok=false;break;}await page.waitForTimeout(110);}
 if(!ok)continue;const id=await isOpen();const sig=id+'|'+(await page.evaluate(()=>[...document.querySelectorAll('.sheet')].find(e=>e.offsetParent!==null)?.innerText.replace(/\d+/g,'#').slice(0,400)||''));if(!id||seen.has(sig))continue;seen.add(sig);
 const kids=await page.evaluate(()=>[...new Set([...document.querySelectorAll('.sheet')].filter(e=>e.offsetParent!==null).flatMap(s=>[...s.querySelectorAll('[data-action]')].map(e=>e.dataset.action)))]);
 if(p.length<4){const group={};for(const k of kids)if(NAV.test(k)&&!SKIP.test(k)&&!done.has(k)){done.add(k);const g=k.replace(/[-:][^-:]*$/,'');group[g]=(group[g]||0)+1;if(group[g]<=14)queue.push([...p,k]);}}
 const found={};for(const[w,h]of SIZES){await page.setViewportSize({width:w,height:h});await page.waitForTimeout(60);const m=await measure();for(const x of m)(found[x]??=[]).push(w);}
 if(Object.keys(found).length){const w=Object.values(found)[0][0];await page.setViewportSize({width:w,height:SIZES.find(s=>s[0]===w)[1]});await page.waitForTimeout(60);++shots;if(shotsDir)await page.screenshot({path:path.join(shotsDir,`fit-${shots}.png`)});report[p.join(' › ')+'  ['+id+']']={shot:shots,found};}
 await page.setViewportSize({width:390,height:844});}
await b.close();
for(const[k,v]of Object.entries(report)){console.log('✗',k);for(const[x,w]of Object.entries(v.found))console.log('   ',w.join(', '),x);}
console.log(`Окон: ${seen.size}, с замечаниями: ${Object.keys(report).length}, не успели открыть: ${queue.length}, ошибок страницы: ${errors.length}`);
if(errors.length)console.log([...new Set(errors)].slice(0,5).join('\n'));
if(seen.size<15||errors.length||Object.keys(report).length)process.exitCode=1;
