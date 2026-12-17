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

test('registration is optional; confirmed sign-in uses separate Supabase project and only keeps a session',async()=>{
  const id=randomUUID(), map=new Map(), calls=[];
  const storage={getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)};
  const env={VITE_ECONOMY_ONLINE_PROJECT_REF:'12345678901234567890',VITE_ECONOMY_ONLINE_PUBLISHABLE_KEY:'sb_publishable_fake'};
  const fetch=async(url,o)=>{
    calls.push({url,headers:o.headers});
    return Response.json(url.includes('/signup')?{user:{id}}:url.includes('grant_type=password')?
        {user:{id},access_token:'access',refresh_token:'refresh'}:{revision:1,snapshot:{history:[]}});
  };
  assert.equal(createStoryAccount({env:{},session:storage,fetch}),null);
  const a=createStoryAccount({env,session:storage,fetch});
  assert.equal(calls.length,0);
  assert.equal(await a.register('test@example.com','a-password','https://game.example/'),false);
  assert.equal(a.owner(),null);
  await a.signIn('test@example.com','a-password');
  assert.equal(a.owner(),id);
  assert.equal((await a.read()).revision,1);
  assert.ok(calls.every(c=>c.url.startsWith('https://12345678901234567890.supabase.co/')));
  assert.equal(calls.at(-1).headers.Authorization,'Bearer access');
  assert.ok(!JSON.stringify([...map]).includes('a-password'));
  assert.equal(createStoryAccount({env,session:storage,fetch}).owner(),id);
  a.clear();
  assert.equal(map.size,0);
});

test('storage detects competing histories and does not replace the remote save',async()=>{
  const snapshot={history:[{type:'SELECT'},{type:'INTRO'}]};
  const changed=JSON.stringify({history:[{type:'SELECT'},{type:'INTRO'},{type:'CLEAN'}]});
  let written=0;
  const sync=createStorySync({account:{read:async()=>({revision:2,snapshot}),write:async()=>{written++;}},getSnapshot:()=>changed});
  assert.equal((await sync.start()).conflict,true);
  await sync.flush();
  assert.equal(written,0);
  sync.stop();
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
  await a.signIn('test@example.com','a-password');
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
