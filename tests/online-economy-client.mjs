import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createOnlineApi,createOnlinePlayer,readOnlineConfig} from '../src/economy-online/onlineApi.js';

const ref='abcdefghijklmnopqrst';
const key='sb_publishable_spike_TEST';
const config=readOnlineConfig({VITE_ECONOMY_ONLINE_PROJECT_REF:ref,VITE_ECONOMY_ONLINE_PUBLISHABLE_KEY:key});
const player_id='00000000-0000-4000-8000-000000000001';
const reply=(revision=0,extras={})=>({ok:true,code:'ok',replayed:false,
  state:{revision,player_id,server_now:'2026-12-17T07:00:00Z'},...extras});
const res=(data,status=200)=>({status,ok:status<300,json:async()=>data});

test('Configuration accepts only separately named hosted projects and publishable keys',()=>{
  assert.equal(config.url,'https://'+ref+'.supabase.co');
  assert.equal(readOnlineConfig({VITE_SUPABASE_URL:'https://example.supabase.co',VITE_SUPABASE_KEY:key}),null);
  for(const [r,k] of [[ref,'sb_secret_do_not_use'],['https://'+ref+'.supabase.co',key],[ref,'eyJadmin'],[ref,'']])
    assert.throws(()=>readOnlineConfig({VITE_ECONOMY_ONLINE_PROJECT_REF:r,VITE_ECONOMY_ONLINE_PUBLISHABLE_KEY:k}));
});

test('Reads and mutations use the selected origin and the signed-in token, no local game account or fields',async()=>{
  const seen=[];
  const fetch=async (url,opt)=>{
    seen.push({url,opt});
    if(url.includes('grant_type=password'))return res({access_token:'access-a',refresh_token:'refresh-a',expires_in:3600});
    return res(reply(seen.length-2));
  };
  const api=createOnlineApi({config,fetch,now:()=>0});
  await assert.rejects(api.read(),{kind:'authentication'});
  await api.signIn('local@example.invalid','not-a-real-password');
  const player=createOnlinePlayer({api,requestId:()=>player_id});
  await player.read();
  await player.send('gather_herb');
  assert.deepEqual(seen.map(x=>new URL(x.url).pathname),[
    '/auth/v1/token','/rest/v1/rpc/economy_get_state','/rest/v1/rpc/economy_action',
  ]);
  assert.ok(seen.every(x=>new URL(x.url).origin===config.url&&x.opt.credentials==='omit'&&x.opt.redirect==='error'));
  assert.equal(seen[0].opt.headers.Authorization,undefined);
  assert.equal(seen[2].opt.headers.Authorization,'Bearer access-a');
  assert.deepEqual(JSON.parse(seen[2].opt.body),{p_request_id:player_id,p_expected_revision:0,p_action:'gather_herb'});
  api.signOut();
  await assert.rejects(api.read(),{kind:'authentication'});
});

test('An expired session is refreshed once and retries the same action body',async()=>{
  const requests=[];
  const fetch=async (url,opt)=>{
    requests.push({url,opt});
    if(url.includes('grant_type=password'))return res({access_token:'a',refresh_token:'ra',expires_in:3600});
    if(url.includes('grant_type=refresh_token'))return res({access_token:'b',refresh_token:'rb',expires_in:3600});
    if(opt.headers.Authorization==='Bearer a')return res(null,401);
    return res(reply(4));
  };
  const api=createOnlineApi({config,fetch,now:()=>0});
  await api.signIn('local@example.invalid','test');
  const body={p_request_id:player_id,p_expected_revision:3,p_action:'deliver_order'};
  await api.act(body);
  assert.equal(requests.filter(x=>x.url.includes('grant_type=refresh_token')).length,1);
  const attempts=requests.filter(x=>x.url.endsWith('economy_action'));
  assert.equal(attempts.length,2);
  assert.deepEqual(attempts.map(x=>JSON.parse(x.opt.body)),[body,body]);
});

test('A lost acknowledgment keeps the request ID; a conflict updates the read revision without replaying',async()=>{
  const payloads=[];
  const api={read:async()=>reply(8),act:async req=>{
    payloads.push(req);
    if(payloads.length===1)throw Error('response lost');
    if(payloads.length===2)return reply(9,{replayed:true});
    return reply(11,{ok:false,code:'revision_conflict'});
  }};
  let seq=0;
  const p=createOnlinePlayer({api,requestId:()=>String(++seq)});
  await p.read();
  await assert.rejects(p.send('deliver_order'));
  assert.equal(p.pending,'deliver_order');
  await assert.rejects(p.send('gather_herb'),{kind:'pending'});
  const replay=await p.retry();
  assert.equal(replay.replayed,true);
  assert.deepEqual(payloads[0],payloads[1]);
  await p.send('gather_herb');
  assert.equal(payloads[2].p_expected_revision,9);
  assert.equal(p.state.revision,11);
  assert.equal(p.pending,null);
});
