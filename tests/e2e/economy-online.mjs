/**
 * Isolated browser smoke: synthetic Auth identities, real migration + RPC in
 * PGlite. Route only the test hostname; no request reaches hosted Supabase.
 */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve, extname, relative } from 'node:path';
import { createServer } from 'node:http';
import { chromium } from 'playwright';
import { PGlite } from '@electric-sql/pglite';

const build=resolve('dist-economy-online');
const ref='abcdefghijklmnopqrst';
const site='https://'+ref+'.supabase.co';
const stage={mime:{'.html':'text/html; charset=utf-8','.js':'text/javascript','.css':'text/css'}};
const accounts={
  'player-a@example.invalid':{uuid:'10000000-0000-4000-8000-000000000001',token:'local-player-a'},
  'player-b@example.invalid':{uuid:'10000000-0000-4000-8000-000000000002',token:'local-player-b'},
};
const db=new PGlite();
const sql=path=>readFile(new URL('../../'+path,import.meta.url),'utf8');
await db.exec(await sql('tools/sql/auth-stub.sql'));
await db.exec(await sql('online/economy/supabase/migrations/20261217000100_foundation.sql'));
for(const [email,a] of Object.entries(accounts))await db.query('insert into auth.users (id,email) values ($1,$2)',[a.uuid,email]);
const server=createServer(async(req,res)=>{
  const path=resolve(build,'.'+new URL(req.url,'http://127.0.0.1').pathname);
  if(relative(build,path).startsWith('..'))return res.writeHead(404).end();
  try{const b=await readFile(path);res.writeHead(200,{'Content-Type':stage.mime[extname(path)]||'application/octet-stream'}).end(b);}
  catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const faults=[];
let lostAcknowledgment=false;
let browser;

async function session(email,width){
  const c=await browser.newContext({viewport:{width,height:844},isMobile:width<600,hasTouch:width<600});
  await c.route('**/*',async route=>{
    const req=route.request(), url=new URL(req.url());
    if(url.origin===origin)return route.continue();
    if(url.origin!==site){
      faults.push('Unexpected request outside the test project');return route.abort();
    }
    const send=(status,json)=>route.fulfill({status,json,headers:{'Access-Control-Allow-Origin':origin}});
    if(req.method()!=='POST')return send(405,{});
    const body=req.postDataJSON();
    if(url.pathname==='/auth/v1/token'){
      const player=accounts[body.email];
      return player?send(200,{access_token:player.token,refresh_token:player.token,expires_in:3600}):send(401,{});
    }
    const user=Object.values(accounts).find(x=>'Bearer '+x.token===req.headers().authorization);
    if(!user)return send(401,{});
    try{
      const data=await db.transaction(async tx=>{
        // Test harness only: supabase Auth JWT claims are supplied by GoTrue in deployment.
        await tx.exec('set local role authenticated');
        await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[user.uuid]);
        if(url.pathname==='/rest/v1/rpc/economy_get_state')
          return (await tx.query('select public.economy_get_state() as data')).rows[0].data;
        if(url.pathname==='/rest/v1/rpc/economy_action')
          return (await tx.query('select public.economy_action($1::uuid,$2::integer,$3::text) as data',
            [body.p_request_id,body.p_expected_revision,body.p_action])).rows[0].data;
        throw Error('Unexpected RPC route');
      });
      if(body.p_action==='deliver_order'&&data.ok&&!lostAcknowledgment){
        lostAcknowledgment=true;
        return route.abort('failed');
      }
      return send(200,data);
    }catch(error){faults.push(error.message);return send(500,{});}
  });
  const page=await c.newPage();
  page.on('pageerror',error=>faults.push(error.message));
  page.setDefaultTimeout(12000);
  await page.goto(origin+'/economy-online.html');
  await page.getByLabel('Почта').fill(email);
  await page.getByLabel('Пароль').fill('browser-test-stub');
  await page.getByRole('button',{name:'Войти',exact:true}).click();
  await page.getByRole('heading',{name:'Ведьмина мастерская'}).waitFor();
  assert.ok(await page.locator('#online-status').isVisible());
  return page;
}
const command=(page,id)=>page.locator('[data-command="'+id+'"]').click();
const click=(page,text)=>page.getByRole('button',{name:text,exact:true}).click();
const value=(page,id)=>page.locator('#'+id).innerText();
async function awaitMessage(page,text,timeout=12000){
  await page.waitForFunction(([selector,want])=>document.querySelector(selector)?.textContent.includes(want),['#online-status',text],{timeout});
}
try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE_PATH||undefined});
  const mobile=await session('player-a@example.invalid',390);
  const desktop=await session('player-a@example.invalid',1280);
  const stranger=await session('player-b@example.invalid',360);
  assert.equal(await value(stranger,'coins'),'0');
  for(const [id,message] of [['gather_herb','Трава в сумке.'],['gather_mushroom','Гриб в сумке.']]){
    await command(mobile,id);await awaitMessage(mobile,message);
    await command(mobile,id);await mobile.locator('[data-command="'+id+'"]').waitFor();
    await mobile.waitForFunction(id=>document.querySelector('[data-command="'+id+'"]').disabled,id);
  }
  await command(mobile,'start_brew');await awaitMessage(mobile,'Варка началась.');
  await click(desktop,'Обновить состояние');await awaitMessage(desktop,'Состояние получено с сервера.');
  assert.match(await value(desktop,'brew'),/Варится:/);
  assert.ok(await desktop.getByRole('button',{name:'Забрать зелье'}).isDisabled());
  await click(stranger,'Обновить состояние');await awaitMessage(stranger,'Состояние получено с сервера.');
  assert.equal(await value(stranger,'brew'),'Котёл свободен.');
  assert.equal(await value(stranger,'coins'),'0');
  // Advance only this isolated DB fixture; client wall time cannot change the bowl.
  await db.query("update economy_private.brews set started_at=started_at-interval '61 seconds', ready_at=ready_at-interval '61 seconds' where user_id=$1",[accounts['player-a@example.invalid'].uuid]);
  await click(desktop,'Обновить состояние');await awaitMessage(desktop,'Состояние получено с сервера.');
  await command(desktop,'collect_brew');await awaitMessage(desktop,'Зелье в сумке.');
  await command(desktop,'deliver_order');await awaitMessage(desktop,'Ответ сервера не получен.');
  await click(desktop,'Повторить запрос');await awaitMessage(desktop,'Повторного начисления нет.');
  assert.equal(lostAcknowledgment,true);
  await click(mobile,'Обновить состояние');await awaitMessage(mobile,'Состояние получено с сервера.');
  assert.equal(await value(desktop,'coins'),'40');
  assert.equal(await value(mobile,'coins'),'40');
  assert.equal(await value(mobile,'xp'),'10');
  assert.equal(await value(mobile,'potion'),'0');
  assert.match(await value(mobile,'achievements'),/Первый настой.*Первый покупатель/);
  assert.ok(await mobile.getByRole('button',{name:'Сдать заказ'}).isDisabled());
  assert.deepEqual(faults,[]);
  console.log('PASS: two devices read one batch and one 40-coin payout; a second player stays isolated');
}finally{
  await browser?.close();
  await new Promise(r=>server.close(r));
  await db.close();
}
