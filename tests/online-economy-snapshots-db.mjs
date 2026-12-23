// node --test tests/online-economy-snapshots-db.mjs
// Migration 008 in an isolated PGlite: long ledgers move to the archive, nothing
// is lost, and the previous Edge build cannot misread a shortened row.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const migration = p => read('online/economy/supabase/migrations/' + p + '.sql');
const v8 = migration('20261223000800_progress_snapshots');
function call(uid, role, fn, ...args) {
  return db.transaction(async tx => {
    await tx.exec('set local role ' + role);
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid || '']);
    const { rows } = await tx.query(`select public.economy_${fn}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as result`, args);
    return rows[0].result;
  });
}
const edge = (fn, ...args) => call(null, 'service_role', fn, ...args);
const mine = uid => call(uid, 'authenticated', 'progress_read');
async function user() { const uid = randomUUID(); await db.query('insert into auth.users(id) values ($1)', [uid]); return uid; }
const events = (a, b) => Array.from({ length: b - a }, (_, i) => ({ type: 'E' + (a + i), now: 1000 + a + i }));
const sum = (n, xp = 10) => ({ coins: 20, sapphires: 5, xp, stage: 'free', events: n, test_bank: 0 });
const base = '{"version":1,"stage":"free","z":1,"a":{"b":2}}';
let old;

before(async () => {
  await db.exec(read('tools/sql/auth-stub.sql'));
  await db.exec(`alter default privileges grant execute on functions to anon, authenticated, service_role;
                 alter default privileges grant all on tables to anon, authenticated, service_role;`);
  for (const m of ['20261217000100_foundation', '20261217000200_private_story_save', '20261217000300_social', '20261217000400_navigation',
    '20261219000600_verified_progress']) await db.exec(migration(m));
  old = await user();
  await edge('progress_commit', old, 0, 1, events(0, 6), sum(6));
  await db.exec(v8);
});
after(() => db.close());

test('installs once and keeps rows written before it', async () => {
  await assert.rejects(db.exec(v8), /already installed/);
  await db.exec('rollback');
  assert.deepEqual((await mine(old)).snapshot.history, events(0, 6));
  assert.equal((await edge('progress_load', old)).history.length, 6, 'the previous Edge build still reads whole ledgers');
  // Both Edge builds may write a whole ledger while the release is rolling out.
  assert.equal(Number(await edge('progress_commit', old, 1, 1, events(0, 7), sum(7))), 2);
  assert.equal(Number(await edge('progress_commit_v2', old, 2, 1, events(7, 9), 0, null, sum(9))), 3);
  assert.deepEqual((await edge('progress_load_v2', old)).history, events(0, 9));
});

test('folding moves the oldest events to the archive and keeps the snapshot text', async () => {
  const p = await user();
  await edge('progress_commit_v2', p, 0, 1, events(0, 10), 0, null, { ...sum(10), import_until: 1797000000000 });
  await edge('progress_commit_v2', p, 1, 1, events(10, 20), 15, base, sum(20));
  let row = await edge('progress_load_v2', p);
  assert.deepEqual([row.revision, row.base, row.base_events, row.history, row.import_until], [2, base, 15, events(15, 20), 1797000000000]);
  await edge('progress_commit_v2', p, 2, 1, events(20, 30), 12, base, sum(30, 40));
  row = await mine(p);
  assert.deepEqual([row.base_events, row.base, row.snapshot.history, row.snapshot.now, row.verified.events], [27, base, events(27, 30), 1029, 30]);
  const { rows } = await db.query('select from_event, history from economy_private.progress_archive where owner_id=$1 order by from_event', [p]);
  assert.deepEqual(rows.map(r => r.from_event), [0, 15]);
  assert.deepEqual([...rows.flatMap(r => r.history), ...row.snapshot.history], events(0, 30), 'the whole game is still there');
  assert.equal((await db.query('select xp from economy_private.players where user_id=$1', [p])).rows[0].xp, 40);
  // The previous Edge build must stop, not treat the tail as the whole game.
  await assert.rejects(edge('progress_load', p), { code: 'PT409' });
  await assert.rejects(edge('progress_commit', p, 3, 1, [...events(27, 30), ...events(30, 31)], sum(4)));
  assert.equal((await mine(p)).revision, 3);
});

test('a wrong count, a lost race and a half-made snapshot are refused', async () => {
  const p = await user(), put = (...a) => edge('progress_commit_v2', p, ...a);
  await put(0, 1, events(0, 10), 0, null, sum(10));
  await assert.rejects(put(0, 1, events(10, 11), 0, null, sum(11)), { code: 'PT409' });
  for (const [args, code] of [[[1, 1, events(10, 11), 0, null, sum(12)], '22023'], [[1, 1, [], 0, null, sum(10)], '22023'],
    [[1, 1, events(10, 11), 11, base, sum(11)], '22023'], [[1, 1, events(10, 11), 5, null, sum(11)], '22023'],
    [[1, 1, events(10, 11), 0, base, sum(11)], '22023'], [[1, 1, events(10, 11), -1, null, sum(11)], '22023'],
    [[1, 1, events(10, 11), 5, '{}', sum(11)], '22023'], [[1, 1, events(10, 11), 5, 'x', sum(11)], '22P02']])
    await assert.rejects(put(...args), { code }, JSON.stringify(args).slice(0, 60));
  assert.equal((await mine(p)).verified.events, 10);
  await assert.rejects(edge('progress_commit_v2', randomUUID(), 0, 1, events(0, 1), 0, null, sum(1)), { code: 'PT404' });
});

test('browsers cannot load, write or see the archive', async () => {
  for (const role of ['anon', 'authenticated']) {
    await assert.rejects(call(old, role, 'progress_load_v2', old), { code: '42501' });
    await assert.rejects(call(old, role, 'progress_commit_v2', old, 3, 1, events(9, 10), 0, null, sum(10)), { code: '42501' });
    await assert.rejects(db.transaction(async tx => { await tx.exec('set local role ' + role); await tx.query('select * from economy_private.progress_archive'); }), { code: '42501' });
  }
});
