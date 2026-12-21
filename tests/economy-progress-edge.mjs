// node --test tests/economy-progress-edge.mjs
// The generated economy-progress Edge file, wired to PGlite with migrations
// 001–004 and 006. Auth is a stub: one token per synthetic user. No request
// reaches hosted Supabase; this does not check Deno, PostgREST or real JWTs.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { PGlite } from '@electric-sql/pglite';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const migration = p => read('online/economy/supabase/migrations/' + p + '.sql');
const { createEconomyProgressHandler } = await import('../online/economy/supabase/functions/economy-progress/index.ts');
const road = JSON.parse(read('tests/fixtures/economy-road-f74c7f9.json'));
const end = road.history.at(-1).now;

const url = 'https://abcdefghijklmnopqrst.supabase.co', origin = 'https://game.example';
const publicKey = 'sb_publishable_test', serviceKey = 'service-secret';
const db = new PGlite();
const tokens = new Map();
let clock = end + 1000, commits = 0;

async function rpc(name, args) {
  return db.transaction(async tx => {
    await tx.exec('set local role service_role');
    const keys = Object.keys(args);
    const { rows } = await tx.query(`select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(',')}) as result`,
      keys.map(k => typeof args[k] === 'object' ? JSON.stringify(args[k]) : args[k]));
    return rows[0].result;
  });
}
async function fakeSupabase(target, init) {
  const path = target.slice(url.length);
  const auth = init.headers.Authorization;
  if (path === '/auth/v1/user') {
    const id = tokens.get(auth.slice(7));
    return id ? Response.json({ id }) : Response.json({ code: 'bad_jwt' }, { status: 403 });
  }
  assert.equal(init.headers.apikey, serviceKey, 'Database writes must use the service role');
  assert.equal(auth, 'Bearer ' + serviceKey);
  const name = path.replace('/rest/v1/rpc/', '');
  if (name === 'economy_progress_commit') commits++;
  try { return Response.json(await rpc(name, JSON.parse(init.body))); }
  catch (e) { return Response.json({ code: e.code, message: e.message }, { status: e.code === 'PT409' ? 409 : 400 }); }
}
const handler = createEconomyProgressHandler({ url, serviceKey, publicKey, origin, fetchFn: fakeSupabase, now: () => clock });
function send(token, body, extra = {}) {
  return handler(new Request(url + '/functions/v1/economy-progress', {
    method: 'POST', body: JSON.stringify(body),
    headers: { origin, apikey: publicKey, 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...extra },
  })).then(async r => ({ status: r.status, body: await r.json(), cors: r.headers.get('access-control-allow-origin') }));
}
async function player() {
  const id = randomUUID(), token = 'token-' + id;
  await db.query('insert into auth.users(id) values ($1)', [id]);
  tokens.set(token, id);
  return { id, token };
}

before(async () => {
  await db.exec(read('tools/sql/auth-stub.sql'));
  await db.exec(`alter default privileges grant execute on functions to anon, authenticated, service_role;
                 alter default privileges grant all on tables to anon, authenticated, service_role;`);
  for (const m of ['20261217000100_foundation', '20261217000200_private_story_save', '20261217000300_social',
    '20261217000400_navigation', '20261219000600_verified_progress']) await db.exec(migration(m));
});
after(() => db.close());

test('the committed Edge file is generated from the current rules', () => {
  execFileSync(process.execPath, ['tools/economy/build-progress-edge.mjs', '--check'], { stdio: 'pipe' });
});

test('a guest import and later batches are verified and stored', async () => {
  const p = await player();
  const first = await send(p.token, { version: 1, revision: 0, from: 0, events: road.history.slice(0, 120) });
  assert.deepEqual([first.status, first.body.revision, first.body.count, first.cors], [200, 1, 120, origin]);
  clock += 60_000;
  const rest = await send(p.token, { version: 1, revision: 1, from: 120, events: road.history.slice(120) });
  assert.equal(rest.status, 200, JSON.stringify(rest.body));
  const { rows } = await db.query('select revision, events, coins, xp, stage from economy_private.progress where owner_id=$1', [p.id]);
  assert.deepEqual({ ...rows[0], revision: Number(rows[0].revision) }, { revision: 2, events: road.history.length, coins: rest.body.verified.coins, xp: rest.body.verified.xp, stage: rest.body.verified.stage });
  const rank = await db.query('select xp from economy_private.players where user_id=$1', [p.id]);
  assert.equal(rank.rows[0].xp, rest.body.verified.xp);
});

test('sessions, stale revisions, forged events and future clocks are refused without writing', async () => {
  const p = await player();
  const before = commits;
  assert.equal((await send(null, { version: 1, revision: 0, from: 0, events: road.history.slice(0, 5) })).status, 401);
  assert.equal((await send('token-unknown-user-000000', { version: 1, revision: 0, from: 0, events: road.history.slice(0, 5) })).status, 401);
  assert.deepEqual((await send(p.token, { version: 2, revision: 0, from: 0, events: [] })).body, { code: 'rules_mismatch' });
  assert.equal((await send(p.token, { version: 1, revision: 0, from: 0, events: road.history.slice(0, 5), owner: randomUUID() })).status, 400);
  assert.equal((await send(p.token, { version: 1, revision: 0, from: 0, events: road.history.slice(0, 5) }, { origin: 'https://evil.example' })).status, 403);
  const forged = road.history.slice(0, 30).map((e, i) => i === 12 ? { ...e, type: 'COLLECT' } : e);
  const bad = await send(p.token, { version: 1, revision: 0, from: 0, events: forged });
  assert.deepEqual([bad.status, bad.body.code, bad.body.at], [422, 'invalid_progress', 12]);
  const ahead = road.history.slice(0, 5).map((e, i) => i === 4 ? { ...e, now: clock + 60_000 } : e);
  assert.deepEqual([(await send(p.token, { version: 1, revision: 0, from: 0, events: ahead })).body.code], ['clock_ahead']);
  assert.equal(commits, before, 'A refused request reached the database');
  assert.equal((await send(p.token, { version: 1, revision: 0, from: 0, events: road.history.slice(0, 10) })).status, 200);
  const stale = await send(p.token, { version: 1, revision: 0, from: 0, events: road.history.slice(0, 10) });
  assert.deepEqual([stale.status, stale.body.code, stale.body.revision, stale.body.count], [409, 'stale_progress', 1, 10]);
});

test('several game sites may share the functions; each gets its own CORS answer', async () => {
  const sites = ['https://game.example', 'https://grimuar.example'];
  const multi = createEconomyProgressHandler({ url, serviceKey, publicKey, origin: sites.join(', '), fetchFn: fakeSupabase, now: () => clock });
  const preflight = from => multi(new Request(url + '/functions/v1/economy-progress', { method: 'OPTIONS', headers: { origin: from } }));
  for (const site of sites) {
    const r = await preflight(site);
    assert.deepEqual([r.status, r.headers.get('access-control-allow-origin')], [204, site]);
  }
  const denied = await preflight('https://evil.example');
  assert.deepEqual([denied.status, denied.headers.get('access-control-allow-origin')], [403, null]);
  const broken = createEconomyProgressHandler({ url, serviceKey, publicKey, origin: 'https://game.example, http://plain.example', fetchFn: fakeSupabase });
  assert.equal((await broken(new Request(url, { method: 'OPTIONS', headers: { origin: 'https://game.example' } }))).status, 503, 'Every listed site must be https');
});

test('008 ranks use verified ledgers, a single weekly best and public profiles only',async()=>{
  await db.exec(migration('20261219000700_funnel'));
  await db.exec(migration('20261220000800_dominion'));
  const install=randomUUID();
  const mark=()=>db.query("select public.economy_funnel_mark($1,'rain_view') as sent",[install]);
  assert.equal((await mark()).rows[0].sent,true);
  assert.equal((await mark()).rows[0].sent,false);
  const p=await player();
  const ranking=(visible,category='contest')=>db.transaction(async tx=>{
    await tx.exec('set local role authenticated');
    await tx.query("select set_config('request.jwt.claim.sub',$1,true)",[p.id]);
    await tx.query("select public.economy_social_profile_save('Росинка',$1,true)",[visible]);
    return (await tx.query('select public.economy_dominion_rank($1) as scores',[category])).rows[0].scores;
  });
  clock=Date.now();
  const week=Math.floor((clock+277200000)/604800000);
  const events=road.history.slice(0,road.history.findIndex(a=>a.type==='EXPANSION_START')+1);
  const attempt={type:'SEAL',id:'garden',rules:'walk1',now:clock,choice:'ab'+((week%3+1)%3),step:String(week)};
  const first=await send(p.token,{version:1,revision:0,from:0,events:[...events,attempt]});
  assert.equal(first.status,200,JSON.stringify(first.body));
  assert.deepEqual(await ranking(false),{top:[],me:null});
  const result={top:[{rank:1,nickname:'Росинка',score:997}],me:{rank:1,score:997}};
  assert.deepEqual(await ranking(true),result);
  assert.equal((await ranking(true,'authority')).me.score,10);
  assert.deepEqual(await ranking(true,'union'),{top:[],me:null});
  await db.query("insert into economy_private.coven_members(user_id,coven_id) values($1,'d05128a1-c10a-441f-9f41-d085cbf26401')",[p.id]);
  assert.deepEqual(await ranking(true,'union'),{top:[{rank:1,nickname:'Лунный круг',score:997}],me:{rank:1,score:997}});
  assert.deepEqual(await ranking(false,'union'),{top:[],me:null});
  await assert.rejects(ranking(true,'fake'),/invalid_category/);
  const duplicate=await send(p.token,{version:1,revision:1,from:events.length+1,events:[attempt]});
  assert.notEqual(duplicate.status,200);
  assert.deepEqual(await ranking(true),result);
  assert.deepEqual(await ranking(false),{top:[],me:null});
});
