// node --test tests/economy-funnel.mjs
// The anonymous opening funnel in the browser: steps come from the ledger,
// each is sent once, ?notrack and a missing migration send nothing more.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createFunnel, reachedSteps, FUNNEL_KEY, NOTRACK_KEY, FUNNEL_STEPS } from '../src/economy-online/funnel.js';

const road = JSON.parse(readFileSync(new URL('./fixtures/economy-road-f74c7f9.json', import.meta.url), 'utf8'));
const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), map: m }; };
const settle = () => new Promise(r => setTimeout(r, 0));
function server(status = 200) {
  const calls = [];
  const fetchFn = async (url, init) => { calls.push({ url, init, body: JSON.parse(init.body) }); return { ok: status < 300, status }; };
  return { calls, fetchFn, steps: () => calls.map(c => c.body.p_step) };
}
const base = { projectRef: 'abcdefghijklmnopqrst', publishableKey: 'sb_publishable_test', viewport: '390x844', build: 'economy-v10' };

test('steps follow the ledger in game order, once each', () => {
  const at = reachedSteps(road.history);
  assert.deepEqual([...at.keys()], ['start', 'intro', 'first_task', 'fire', 'robin', 'order1', 'spring', 'expansion', 'purchase']);
  assert.equal(at.get('robin'), road.history.find(e => e.type === 'HEAL').now);
  const story = ['agafya', 'veda', 'goran', 'lada'].map((k, i) => ({ type: 'FREE_SELL', now: 10 + i, orderId: 'job-story-' + k }));
  assert.equal(reachedSteps([...story, { type: 'FREE_SELL', now: 20, orderId: 'job-P-0' }]).get('story4'), 13);
  assert.equal(reachedSteps(story.slice(0, 3)).has('story4'), false);
  for (const step of at.keys()) assert.ok(FUNNEL_STEPS.includes(step));
});

test('a new install reports the open and each reached step once, with no account data', async () => {
  const storage = memory(), api = server();
  let clock = road.history[0].now - 1000;
  const f = createFunnel({ ...base, storage, fetchFn: api.fetchFn, now: () => clock });
  f.open(null); f.open(null);
  await settle();
  f.observe({ hero: 'warlock', history: road.history.slice(0, 25) });
  f.observe({ hero: 'warlock', history: road.history.slice(0, 25) });
  await settle();
  f.observe({ hero: 'warlock', history: road.history });
  f.mark('account', 'warlock'); f.mark('account', 'warlock');
  await settle();
  assert.deepEqual(api.steps(), ['open', 'start', 'intro', 'first_task', 'fire', 'robin', 'order1', 'spring', 'expansion', 'purchase', 'account']);
  const first = api.calls[1];
  assert.equal(first.url, 'https://abcdefghijklmnopqrst.supabase.co/rest/v1/rpc/economy_funnel_mark');
  assert.equal(first.init.headers.Authorization, 'Bearer sb_publishable_test');
  assert.deepEqual(Object.keys(first.body).sort(), ['p_build', 'p_hero', 'p_install', 'p_since_ms', 'p_step', 'p_viewport']);
  assert.equal(first.body.p_since_ms, 1000);
  assert.equal(first.body.p_hero, 'warlock');
  assert.ok(api.calls.every(c => c.body.p_install === f.install));
  // Next day: one more open. Same day after a reload: nothing.
  const again = createFunnel({ ...base, storage, fetchFn: api.fetchFn, now: () => clock });
  again.open('warlock'); again.observe({ hero: 'warlock', history: road.history });
  await settle();
  assert.equal(api.calls.length, 11);
  assert.equal(again.install, f.install);
  clock += 86400000;
  again.open('warlock');
  await settle();
  assert.deepEqual(api.steps().slice(11), ['open']);
});

test('an older save reports its steps without a time', async () => {
  const api = server();
  const f = createFunnel({ ...base, storage: memory(), fetchFn: api.fetchFn, now: () => road.history.at(-1).now + 5000 });
  f.observe({ hero: 'warlock', history: road.history.slice(0, 22) });
  await settle();
  assert.ok(api.calls.length > 0 && api.calls.every(c => c.body.p_since_ms === null));
});

test('?notrack, a missing build config or migration 007 stop reporting', async () => {
  const storage = memory(), api = server();
  createFunnel({ ...base, storage, fetchFn: api.fetchFn, search: '?notrack' }).open();
  createFunnel({ ...base, storage, fetchFn: api.fetchFn }).open();
  assert.equal(storage.getItem(NOTRACK_KEY), '1');
  assert.equal(createFunnel({ ...base, projectRef: '', storage: memory(), fetchFn: api.fetchFn }).enabled, false);
  await settle();
  assert.equal(api.calls.length, 0);

  const missing = server(404), kept = memory();
  const f = createFunnel({ ...base, storage: kept, fetchFn: missing.fetchFn });
  f.open(); await settle();
  f.observe({ hero: 'witch', history: road.history }); await settle();
  assert.equal(missing.calls.length, 1, 'Kept calling a missing function');
  assert.deepEqual(JSON.parse(kept.getItem(FUNNEL_KEY)).sent, [], 'Marked as sent without a server');

  const down = server(503), retry = memory();
  const g = createFunnel({ ...base, storage: retry, fetchFn: down.fetchFn });
  g.observe({ hero: 'witch', history: road.history.slice(0, 3) }); await settle();
  g.observe({ hero: 'witch', history: road.history.slice(0, 3) }); await settle();
  assert.equal(down.calls.length, 6, 'Server errors are retried: 3 steps, twice');
});

test('optional rain steps record one route and a second brew only once',()=>{
  const steps=reachedSteps([
    {type:'SEAL',id:'bell',spell:'telekinesis',now:1},
    {type:'SEAL',id:'barrel',choice:'trial',now:2},
    {type:'FREE_BREW',kind:'FEATHER',now:3},
    {type:'SEAL',id:'crate',choice:'elixir',now:4},
    {type:'FREE_BREW',kind:'FEATHER',now:5},
    {type:'FREE_BREW',kind:'FEATHER',now:6},
    {type:'SEAL',id:'deed',step:'40',now:7}
  ]);
  assert.deepEqual([...steps.keys()],['bell_lift','rain_drop','feather_brew','feather_use','feather_again','branch']);
  assert.equal(steps.get('feather_again'),5);
});
