import assert from 'node:assert/strict';
import path from 'node:path';
import {build} from 'vite';
import {chromium} from 'playwright';

const built = await build({configFile:false,logLevel:'silent',build:{write:false,lib:{
  entry:path.resolve('src/economy/communityFeatures.js'),formats:['es'],fileName:'coven'
}}});
const files = new Map((Array.isArray(built)?built[0]:built).output.map(f=>['/'+f.fileName,f]));
const script = [...files.keys()].find(f=>f.endsWith('.js'));
const css = [...files.keys()].find(f=>f.endsWith('.css'));
const origin = 'https://kol-coven.invalid';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined});
try {
  for (const [width,height] of [[320,568],[390,844],[1280,800]]) {
    const page=await browser.newPage({viewport:{width,height},isMobile:width<500,hasTouch:width<500});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/*',async r=>{
      const url=new URL(r.request().url()),file=files.get(url.pathname);
      if(url.origin!==origin) return r.abort();
      if(url.pathname==='/') return r.fulfill({contentType:'text/html',body:
        '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="'+css+'"><style>body{margin:0;padding:16px;background:wheat;font:16px system-ui}*{box-sizing:border-box}</style><main></main>'});
      if(file) return r.fulfill({contentType:file.type==='chunk'?'text/javascript':'text/css',body:file.type==='chunk'?file.code:file.source});
      return r.fulfill({status:404});
    });
    try {
      await page.goto(origin+'/');
      await page.evaluate(async script=>{
        const {mountCovenView}=await import(script);
        const pane=document.querySelector('main');
        const base={id:'a',name:'Лунный круг',description:'<img> не разметка',emblem:'moon',member_count:2,capacity:20,joinable:true,is_member:false};
        const second={...base,id:'b',name:'Вересковый союз',emblem:'heather'};
        window.events=[];window.member=false;window.fail=false;
        window.mount=()=>mountCovenView(pane,{rpc:async(name,params)=>{
          events.push([name,params]);
          if(fail) throw Object.assign(new Error('unavailable'),{code:'PGRST202'});
          const row=(params.coven_id==='b'?second:base);
          if(name==='economy_coven_list')return {available:true,own_id:member?'a':null,covens:[{...base,member_count:member?3:2,is_member:member},second]};
          if(name==='economy_coven_join')member=true;
          if(name==='economy_coven_leave')member=false;
          return {...row,member_count:member&&row.id==='a'?3:2,is_member:member&&row.id==='a',members:[{nickname:'Клевер'}]};
        }});
        window.remove=mount();
      },script);
      await page.getByRole('button',{name:'Подробнее о ковене «Лунный круг»'}).click();
      await page.getByText('<img> не разметка',{exact:true}).waitFor();
      assert.equal(await page.locator('.coven-detail img').count(),0);
      await page.getByRole('button',{name:'Вступить',exact:true}).click();
      await page.getByText('Твой ковен · 3/20',{exact:true}).waitFor();
      await page.getByRole('button',{name:'Подробнее о ковене «Вересковый союз»'}).click();
      await page.getByText(/сначала выйди/).waitFor();
      await page.getByRole('button',{name:'← Все ковены'}).click();
      await page.getByRole('button',{name:'Подробнее о ковене «Лунный круг»'}).click();
      await page.getByRole('button',{name:'Выйти из ковена',exact:true}).click();
      await page.getByRole('button',{name:'Остаться'}).click();
      assert.equal(await page.evaluate(()=>events.filter(e=>e[0].includes('_leave')).length),0);
      await page.getByRole('button',{name:'Выйти из ковена',exact:true}).click();
      await page.getByRole('button',{name:'Да, выйти'}).click();
      await page.getByText('Ты вышел из ковена.',{exact:true}).waitFor();
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      assert.ok(await page.locator('.coven-view button').first().evaluate(x=>x.offsetHeight>=44));
      assert.deepEqual(await page.evaluate(()=>events.filter(e=>/_(join|leave)$/.test(e[0]))),[
        ['economy_coven_join',{coven_id:'a'}],['economy_coven_leave',{coven_id:'a'}],
      ]);
      await page.evaluate(()=>{remove();window.fail=true;window.remove=mount();});
      await page.getByText('Ковены пока не подключены к базе этого теста.').waitFor();
      await page.evaluate(()=>{window.fail=false;});
      await page.getByRole('button',{name:'Обновить'}).click();
      await page.getByRole('heading',{name:'Лунный круг'}).waitFor();
      assert.deepEqual(errors,[]);
      console.log('Coven view: '+width+'×'+height+' passed');
    } finally {await page.close();}
  }
} finally {await browser.close();}
