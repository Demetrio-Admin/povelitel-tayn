// node --test tests/online-economy-progress-db.mjs
// Isolated PGlite; does not talk to hosted Supabase or validate PostgREST/JWT.
// Migration 006: verified progress is written only by the service role (the
// economy-progress Edge function), grows append-only and feeds the ranks.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const migration = p => read('online/economy/supabase/migrations/' + p + '.sql');
const v6 = migration('20261219000600_verified_progress');

function call(uid, role, fn, ...args) {
  return db.transaction(async tx => {
    await tx.exec('set local role ' + role);
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid || '']);
    const { rows } = await tx.query(`select public.economy_${fn}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as result`, args);
    return rows[0].result;
  });
}
const player = uid => (fn, ...args) => call(uid, 'authenticated', fn, ...args);
const edge = (fn, ...args) => call(null, 'service_role', fn, ...args);
async function user() {
  const uid = randomUUID();
  await db.query('insert into auth.users(id,email) values ($1,$2)', [uid, uid + '@private.invalid']);
  return uid;
}
const ev = (type, now, extra = {}) => ({ type, now, ...extra });
const summary = (history, xp, extra = {}) => ({ coins: 20, sapphires: 5, xp, stage: 'free', events: history.length, test_bank: 0, ...extra });

let alice, legacy, other;
before(async () => {
  await db.exec(read('tools/sql/auth-stub.sql'));
  await db.exec(`alter default privileges grant execute on functions to anon, authenticated, service_role;
                 alter default privileges grant all on tables to anon, authenticated, service_role;`);
  await db.exec(migration('20261217000100_foundation'));
  await db.exec(migration('20261217000200_private_story_save'));
  await db.exec(migration('20261217000300_social'));
  await db.exec(migration('20261217000400_navigation'));
  alice = await user(); legacy = await user(); other = await user();
  // A pre-006 player with an unverified cloud checkpoint.
  await player(legacy)('story_write', 0, { version: 1, now: 5, history: [ev('SELECT', 5, { hero: 'witch' })], xp: 999999 });
  await db.exec(v6);
});
after(() => db.close());

test('the migration refuses a second installation and keeps older saves', async () => {
  await assert.rejects(db.exec(v6), /already installed/);
  await db.exec('rollback'); // the file's own transaction stays open after the error
  const { rows } = await db.query('select count(*)::int n from economy_private.story_saves');
  assert.equal(rows[0].n, 1);
});

test('browsers read only their own record and cannot write or load it', async () => {
  await assert.rejects(call(alice, 'anon', 'progress_read'), { code: '42501' });
  assert.deepEqual(await player(alice)('progress_read'), { revision: 0, snapshot: null, legacy: false, verified: null });
  const old = await player(legacy)('progress_read');
  assert.equal(old.revision, 0);
  assert.equal(old.legacy, true);
  assert.equal(old.snapshot.history[0].type, 'SELECT');
  await assert.rejects(player(alice)('progress_load', alice), { code: '42501' });
  await assert.rejects(player(alice)('progress_commit', alice, 0, 1, [ev('SELECT', 1)], summary([1], 0)), { code: '42501' });
  await assert.rejects(db.transaction(async tx => {
    await tx.exec('set local role authenticated');
    await tx.query('select * from economy_private.progress');
  }), { code: '42501' });
});

test('the Edge role stores an append-only ledger with one writer per revision', async () => {
  const h1 = [ev('SELECT', 1000, { hero: 'witch' }), ev('INTRO', 2000, { step: 'hook1' })];
  assert.deepEqual(await edge('progress_load', alice), { revision: 0, history: [] });
  assert.equal(Number(await edge('progress_commit', alice, 0, 1, h1, summary(h1, 0, { import_until: 1797000000000 }))), 1);
  const loaded = await edge('progress_load', alice);
  assert.deepEqual([loaded.revision, loaded.history, loaded.import_until], [1, h1, 1797000000000]);
  const h2 = [...h1, ev('CLEAN', 3000, { id: 'rubbish' })];
  assert.equal(Number(await edge('progress_commit', alice, 1, 1, h2, summary(h2, 10))), 2);
  // A lost race, a rewritten past, a shorter ledger and a mismatched count all fail.
  await assert.rejects(edge('progress_commit', alice, 1, 1, [...h2, ev('X', 4000)], summary([...h2, 1], 10)), { code: 'PT409' });
  const rewritten = [h2[0], ev('INTRO', 2500), h2[2], ev('X', 4000)];
  await assert.rejects(edge('progress_commit', alice, 2, 1, rewritten, summary(rewritten, 10)), { code: 'PT409' });
  await assert.rejects(edge('progress_commit', alice, 2, 1, h1, summary(h1, 10)), { code: 'PT409' });
  await assert.rejects(edge('progress_commit', alice, 2, 1, [...h2, ev('X', 4000)], summary(h2, 10)), { code: '22023' });
  await assert.rejects(edge('progress_commit', randomUUID(), 0, 1, h1, summary(h1, 0)), { code: 'PT404' });
  const mine = await player(alice)('progress_read');
  assert.deepEqual([mine.revision, mine.snapshot, mine.verified.xp, mine.verified.events],
    [2, { version: 1, now: 3000, history: h2 }, 10, 3]);
  assert.deepEqual(await player(other)('progress_read'), { revision: 0, snapshot: null, legacy: false, verified: null });
});

test('ranks count verified story XP plus the server contract, never a checkpoint', async () => {
  const xp = async uid => (await db.query('select xp from economy_private.players where user_id=$1', [uid])).rows[0]?.xp;
  assert.equal(await xp(alice), 10);
  assert.equal(await xp(legacy), undefined, 'An unverified checkpoint created rank XP');
  // A first-contract delivery adds its own XP on top of the verified story.
  const request = randomUUID();
  await db.transaction(async tx => {
    await tx.query("insert into economy_private.receipts(user_id,request_id,expected_revision,action) values ($1,$2,0,'deliver_order')", [alice, request]);
    await tx.query("insert into economy_private.deliveries(user_id,order_id,request_id,coins,xp) values ($1,'job-story-agafya',$2,40,10)", [alice, request]);
    await tx.query('update economy_private.players set xp = xp + 10 where user_id = $1', [alice]);
  });
  assert.equal(await xp(alice), 20);
  const h = (await edge('progress_load', alice)).history;
  const h3 = [...h, ev('CLEAN', 5000, { id: 'cobweb' })];
  await edge('progress_commit', alice, 2, 1, h3, summary(h3, 25));
  assert.equal(await xp(alice), 35);
});
