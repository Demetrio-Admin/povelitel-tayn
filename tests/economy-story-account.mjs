import {test} from 'node:test';
import assert from 'node:assert/strict';
import {PGlite} from '@electric-sql/pglite';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createStoryAccount,createStorySync} from '../src/economy/storyAccount.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('checkpoint migration leaves the existing economy separate and binds every read/write to its player', async()=>{
  const db=new PGlite();
  try{
    await db.exec(read('tools/sql/auth-stub.sql'));
    await db.exec(read('online/economy/supabase/migrations/20261217000100_foundation.sql'));
    await db.exec(read('online/economy/supabase/migrations/20261217000200_private_story_save.sql'));
    const a=randomUUID(),b=randomUUID();
    await db.query('insert into auth.users(id) values($1),($2)',[a,b]);
    const call=(user,request,args=[],role='authenticated')=>db.transaction(async tx=>{
      await tx.exec('set local role '+role);
      await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[user||'']);
      return (await tx.query(request,args)).rows[0].x;
    });
    const get='select public.economy_story_read() x', put='select public.economy_story_write($1,$2) x';
    const checkpoint={history:[{type:'SELECT'}],sapphires:100000};
    await assert.rejects(call(a,get,[],'anon'),{code:'42501'});
    await assert.rejects(call(null,get),{code:'42501'});
    await assert.rejects(call(a,'select snapshot x from economy_private.story_saves'),{code:'42501'});
    assert.deepEqual(await call(a,get),{revision:0,snapshot:null});
    assert.equal(Number(await call(a,put,[0,checkpoint])),1);
    assert.deepEqual(await call(a,get),{revision:1,snapshot:checkpoint});
    assert.deepEqual(await call(b,get),{revision:0,snapshot:null});
    await assert.rejects(call(a,put,[0,checkpoint]),{code:'PT409'});
    await assert.rejects(call(a,put,[1,['not-a-game']]),{code:'22023'});
    assert.equal(Number(await call(a,put,[1,checkpoint])),2);
    assert.equal((await call(a,'select public.economy_get_state() x')).state.sapphires,0);
  }finally{await db.close();}
});

test('registration is optional; nickname accounts use the Edge function and only keep a session',async()=>{
  const id=randomUUID(), map=new Map(), calls=[];
  const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const env={VITE_ECONOMY_ONLINE_PROJECT_REF:'12345678901234567890',VITE_ECONOMY_ONLINE_PUBLISHABLE_KEY:'sb_publishable_fake'};
  const fetch=async(url,o)=>{
    const body=JSON.parse(o.body);
    calls.push({url,headers:o.headers,body});
    if(url.endsWith('/functions/v1/economy-account'))return body.nickname==='Занято'?
      Response.json({code:'nickname_taken'},{status:409}):Response.json({user:{id},access_token:'access',refresh_token:'refresh'});
    return Response.json(url.includes('grant_type=password')?
        {user:{id},access_token:'access',refresh_token:'refresh'}:{revision:1,snapshot:{history:[]}});
  };
  assert.equal(createStoryAccount({env:{},session:storage,fetch}),null);
  const a=createStoryAccount({env,session:storage,fetch});
  assert.equal(calls.length,0);
  await assert.rejects(a.register('Занято','a-password'),{message:'Этот никнейм уже занят.'});
  assert.equal(a.owner(),null);
  await a.register('Вереск','a-password');
  assert.equal(a.owner(),id);
  assert.deepEqual(calls.at(-1).body,{action:'register',nickname:'Вереск',password:'a-password'});
  a.clear();
  await a.signIn('Вереск','a-password');
  assert.deepEqual(calls.at(-1).body,{action:'login',nickname:'Вереск',password:'a-password'});
  a.clear();
  // Older accounts created by email keep the password grant.
  await a.signInLegacy('test@example.com','a-password');
  assert.ok(calls.at(-1).url.endsWith('/auth/v1/token?grant_type=password'));
  assert.equal(a.owner(),id);
  assert.equal((await a.read()).revision,1);
  assert.ok(calls.every(c=>c.url.startsWith('https://12345678901234567890.supabase.co/')));
  assert.equal(calls.at(-1).headers.Authorization,'Bearer access');
  assert.ok(!JSON.stringify([...map]).includes('a-password'));
  assert.equal(createStoryAccount({env,session:storage,fetch}).owner(),id);
  a.clear();
  assert.equal(map.size,0);
});

test('sync uploads only an extension of the verified ledger and never overwrites another device',async()=>{
  const ev=type=>({type,now:1});
  const cloud={revision:2,snapshot:{version:1,now:1,history:[ev('SELECT'),ev('INTRO')]}};
  const run=async local=>{
    const writes=[];
    const sync=createStorySync({account:{read:async()=>cloud,write:async(revision,snapshot,from)=>{
      writes.push({revision,from,events:snapshot.history.slice(from).map(e=>e.type)});
      return {revision:revision+1,count:snapshot.history.length};
    }},getSnapshot:()=>JSON.stringify({version:1,now:1,history:local.map(ev)}),delay:0});
    const result=await sync.start();
    await sync.flush();
    sync.stop();
    return {result,writes};
  };
  // Ahead: only the new tail goes up, after the two verified events.
  const ahead=await run(['SELECT','INTRO','CLEAN']);
  assert.deepEqual([ahead.result.conflict,ahead.result.behind],[false,false]);
  assert.deepEqual(ahead.writes,[{revision:2,from:2,events:['CLEAN']}]);
  // Behind: another device continued this game; nothing is written.
  const behind=await run(['SELECT']);
  assert.deepEqual([behind.result.conflict,behind.result.behind,behind.writes.length],[false,true,0]);
  // Diverged: keep both copies and let the player choose.
  const split=await run(['SELECT','CLEAN','INTRO']);
  assert.deepEqual([split.result.conflict,split.result.behind,split.writes.length],[true,false,0]);
  // Same ledger: nothing to send.
  assert.equal((await run(['SELECT','INTRO'])).writes.length,0);
});

test('before migration 006 the old checkpoint is readable and nothing is written',async()=>{
  const id=randomUUID(), paths=[];
  const env={VITE_ECONOMY_ONLINE_PROJECT_REF:'12345678901234567890',VITE_ECONOMY_ONLINE_PUBLISHABLE_KEY:'sb_publishable_fake'};
  const fetch=async url=>{
    paths.push(new URL(url).pathname);
    if(url.includes('economy-account'))return Response.json({user:{id},access_token:'access',refresh_token:'refresh'});
    if(url.endsWith('economy_progress_read'))return Response.json({code:'PGRST202'},{status:404});
    return Response.json({revision:3,snapshot:{version:1,now:1,history:[{type:'SELECT',now:1}]}});
  };
  const a=createStoryAccount({env,session:{getItem:()=>null,setItem(){},removeItem(){}},fetch});
  await a.signIn('Вереск','a-password');
  const old=await a.read();
  assert.deepEqual([old.revision,old.legacy,old.unavailable,old.snapshot.history.length],[0,true,true,1]);
  let writes=0;
  const sync=createStorySync({account:{read:()=>a.read(),write:async()=>{writes++;}},
    getSnapshot:()=>JSON.stringify({version:1,now:2,history:[{type:'SELECT',now:1},{type:'INTRO',now:2}]}),delay:0});
  assert.equal((await sync.start()).unavailable,true);
  sync.changed();await sync.flush();sync.stop();
  assert.equal(writes,0);
  assert.ok(!paths.some(p=>p.includes('story_write')||p.includes('economy-progress')));
});

test('long ledgers upload in batches with one revision each',async()=>{
  const id=randomUUID(), bodies=[];
  const storage={getItem:()=>null,setItem(){},removeItem(){}};
  const env={VITE_ECONOMY_ONLINE_PROJECT_REF:'12345678901234567890',VITE_ECONOMY_ONLINE_PUBLISHABLE_KEY:'sb_publishable_fake'};
  const fetch=async(url,o)=>{
    if(url.includes('/functions/v1/economy-account'))return Response.json({user:{id},access_token:'access',refresh_token:'refresh'});
    const body=JSON.parse(o.body);bodies.push(body);
    if(body.from>=1000)return Response.json({code:'clock_ahead',at:1000},{status:422});
    return Response.json({revision:body.revision+1,count:body.from+body.events.length,verified:{xp:1}});
  };
  const a=createStoryAccount({env,session:storage,fetch});
  await a.signIn('Вереск','a-password');
  const history=Array.from({length:1200},(_,i)=>({type:'TICKET',now:i}));
  await assert.rejects(a.write(0,{version:1,now:1200,history},0),{status:422,code:'clock_ahead',at:1000,
    message:'Часы устройства спешат. Проверь время: прогресс сохранён в этом браузере.'});
  assert.deepEqual(bodies.map(b=>[b.revision,b.from,b.events.length]),[[0,0,500],[1,500,500],[2,1000,200]]);
  assert.ok(bodies.every(b=>b.version===1&&!('coins' in b)&&!('snapshot' in b)));
});

test('social requests reuse the account session and never expose the account email in mutation bodies',async()=>{
  const id=randomUUID(), calls=[];
  const storage={getItem:()=>null,setItem(){},removeItem(){}};
  const env={VITE_ECONOMY_ONLINE_PROJECT_REF:'12345678901234567890',VITE_ECONOMY_ONLINE_PUBLISHABLE_KEY:'sb_publishable_fake'};
  const fetch=async(url,o)=>{
    calls.push({url,headers:o.headers,body:JSON.parse(o.body)});
    if(url.includes('grant_type=password'))return Response.json({user:{id},access_token:'access',refresh_token:'refresh'});
    if(url.endsWith('chat_send'))return Response.json({code:'PT429',message:'chat_rate_limit'},{status:429});
    if(url.endsWith('economy_social_rank'))return Response.json({code:'PGRST202',message:'remote internal details'},{status:404});
    return Response.json(null);
  };
  const a=createStoryAccount({env,session:storage,fetch});
  assert.equal(calls.length,0);
  await a.signInLegacy('test@example.com','a-password');
  await a.social.saveProfile({nickname:'Вереск',visible:true,accept_mail:false});
  await a.social.mailSend('Ива','Приглашение','Привет');
  await a.social.mailRead(id);
  await assert.rejects(a.social.chatSend('Привет'),{status:429,reason:'chat_rate_limit'});
  await assert.rejects(a.social.rank(),{status:404,code:'PGRST202',message:'Социальные функции ещё не подключены к базе.'});
  assert.deepEqual(calls[1].body,{nickname:'Вереск',visible:true,accept_mail:false});
  assert.deepEqual(calls[2].body,{recipient:'Ива',subject:'Приглашение',body:'Привет'});
  assert.deepEqual(calls[3].body,{message_id:id});
  assert.ok(calls.slice(1).every(c=>c.headers.Authorization==='Bearer access'));
});

test('a shortened cloud ledger keeps devices in step without guessing',async()=>{
  const ev=n=>({type:'E'+n,now:n}), events=(a,b)=>Array.from({length:b-a},(_,i)=>ev(a+i));
  const save=(start,end)=>({version:1,now:end,history:events(start,end),...(start?{base:{count:start,state:{version:1}}}:{})});
  const run=async(local,cloud,{synced=null,folded=0}={})=>{
    let raw=local&&JSON.stringify(local),mark=synced;const writes=[],folds=[];
    const sync=createStorySync({account:{read:async()=>({revision:7,snapshot:cloud}),write:async(revision,snapshot,from)=>{
      writes.push([from,snapshot.history.at(-1).type]);
      return {revision:revision+1,count:(snapshot.base?.count||0)+snapshot.history.length,folded};
    }},getSnapshot:()=>raw,delay:0,getSynced:()=>mark,setSynced:n=>{mark=n;},
      onFolded:n=>{folds.push(n);const s=JSON.parse(raw);raw=JSON.stringify({...save(n,(s.base?.count||0)+s.history.length)});}});
    const r=await sync.start();await sync.flush();sync.stop();
    return {behind:r.behind,conflict:r.conflict,writes,folds,mark,raw:JSON.parse(raw)};
  };
  // The full local game continues a cloud game that starts later.
  const ahead=await run(save(0,12),save(5,10),{folded:9});
  assert.deepEqual([ahead.behind,ahead.conflict,ahead.writes,ahead.folds,ahead.mark],[false,false,[[10,'E11']],[5,9],12]);
  assert.equal(ahead.raw.base.count,9);
  // Same events: only the shorter form is adopted.
  const equal=await run(save(0,10),save(5,10));
  assert.deepEqual([equal.writes,equal.folds,equal.behind,equal.conflict],[[],[5],false,false]);
  // Slightly behind: the shared events agree.
  assert.deepEqual((({behind,conflict,writes})=>[behind,conflict,writes])(await run(save(0,7),save(5,10))),[true,false,[]]);
  // Far behind: safe only when everything here was already confirmed.
  assert.equal((await run(save(0,4),save(5,10),{synced:4})).behind,true);
  assert.deepEqual((({behind,conflict})=>[behind,conflict])(await run(save(0,4),save(5,10),{synced:3})),[false,true]);
  assert.equal((await run(null,save(5,10)).catch(e=>e)).behind,true);
  // A different game with the same length is never replaced.
  const other={...save(0,10),history:events(100,110)};
  assert.deepEqual((({behind,conflict,writes})=>[behind,conflict,writes])(await run(other,save(5,10))),[false,true,[]]);
});
