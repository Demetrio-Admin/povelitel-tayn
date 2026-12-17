// node --test tests/online-economy-db.mjs
// Disposable, in-memory PostgreSQL only. No URLs, API credentials or existing DBs.
// PGlite has one backend: we interleave independent mobile/desktop requests with
// stale revisions. Genuine concurrent connections still require a staging test.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import { freeBoard } from '../src/economy/freeEconomy.js';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const migration = read('online/economy/supabase/migrations/20261217000100_foundation.sql');
const auth = read('tools/sql/auth-stub.sql');
const tables = ['players', 'inventory', 'brews', 'receipts', 'deliveries'];
const db = new PGlite();
const alice = randomUUID(), bob = randomUUID();
const empty = { herb: 0, mushroom: 0, potion: 0 };

before(async () => {
  await db.exec(auth);
  // Supabase grants some roles explicitly in addition to the implicit PUBLIC.
  await db.exec(`alter default privileges grant execute on functions to anon, authenticated, service_role;
                 alter default privileges grant all on tables to anon, authenticated, service_role;`);
  await db.exec(migration);
  await db.query('insert into auth.users(id) values ($1), ($2)', [alice, bob]);
});
after(() => db.close());

// A new transaction and JWT context per request; no owner privileges in the RPC.
function session(uid, role = 'authenticated', database = db) {
  function request(sql, params = []) {
    return database.transaction(async tx => {
      await tx.exec('set local role ' + role);
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid || '']);
      const { rows } = await tx.query(sql, params);
      return rows[0]?.result;
    });
  }
  return {
    request,
    get: () => request('select public.economy_get_state() as result'),
    act: (rev, action, id = randomUUID()) =>
      request('select public.economy_action($1, $2, $3) as result', [id, rev, action]),
    profile: id => request('select public.economy_profile($1) as result', [id]),
  };
}

function check(response, code = 'ok', replayed = false) {
  const { state, ...status } = response;
  assert.deepEqual(status, { ok: code === 'ok', code, replayed });
  assert.ok(Number.isFinite(Date.parse(state.server_now)));
  const { server_now, ...snapshot } = state;
  return snapshot;
}

test('migration refuses a nonempty public schema without modifying existing data', async () => {
  const other = new PGlite();
  try {
    await other.exec(auth);
    await other.exec('create table public.player_wallet as select 81 as coins');
    await assert.rejects(other.exec(migration), /Expected an empty public schema/);
    await other.exec('rollback');
    const { rows } = await other.query(`
      select coins, to_regnamespace('economy_private') as installed from public.player_wallet`);
    assert.deepEqual(rows, [{ coins: 81, installed: null }]);
  } finally { await other.close(); }
});

test('RPC grants, RLS, stale identities and prohibited direct writes', async () => {
  const { rows } = await db.query(`
    select c.relname, c.relrowsecurity, has_table_privilege('authenticated', c.oid, 'select,insert,update,delete') as bypass
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
     where n.nspname = 'economy_private' and c.relkind = 'r'`);
  assert.deepEqual(rows.map(row => row.relname).sort(), [...tables].sort());
  for (const row of rows) assert.ok(row.relrowsecurity && !row.bypass, row.relname);
  for (const client of [session(null, 'anon'), session(alice, 'anon'), session(null), session(randomUUID())]) {
    await assert.rejects(client.get(), { code: '42501' });
    await assert.rejects(client.act(0, 'gather_herb'), { code: '42501' });
    await assert.rejects(client.profile(randomUUID()), { code: '42501' });
  }
  const client = session(alice);
  for (const target of [...tables, 'profile_cards', 'stock', 'order_rule']) {
    await assert.rejects(client.request('select * from economy_private.' + target), { code: '42501' });
  }
  for (const sql of [
    'update economy_private.players set sapphires = 999, coins = 999, profile_visible = true',
    'update economy_private.brews set ready_at = clock_timestamp()',
    'delete from economy_private.receipts',
    'select economy_private.response($1, \'ok\')',
  ]) await assert.rejects(client.request(sql, sql.includes('$1') ? [bob] : []), { code: '42501' });
  // Cannot submit a forged timestamp, amount, owner id or bulk save via the exposed API.
  await assert.rejects(client.request(
    "select public.economy_action(gen_random_uuid(), 0, 'collect_brew', now(), 500, $1)", [bob]
  ), { code: '42883' });
});

test('stable public ID, current P balance, no import, no mock currency or malformed commands', async () => {
  const uid = randomUUID();
  await db.query('insert into auth.users(id) values ($1)', [uid]);
  const phone = session(uid), desktop = session(uid);
  const state = check(await phone.get());
  assert.deepEqual(check(await desktop.get()), state);
  assert.notEqual(state.player_id, uid);
  assert.ok(!JSON.stringify(state).includes(uid));
  const order = freeBoard({
    now: 0, inventory: {}, cat: {}, free: {
      chapter: { done: [] }, accepted: [], premium: {}, upgrades: {}, turns: {},
    },
  }).find(job => job.id === 'job-story-agafya');
  assert.equal(order.kind, 'P');
  assert.deepEqual(state, {
    player_id: state.player_id, revision: 0, xp: 0, coins: 0, sapphires: 0,
    inventory: empty, brew: null, order_delivered: false, achievements: [],
    recipe: { ...order.needs, potion: order.count, seconds: order.ms / 1000 },
    order_potions: order.count, reward: { coins: order.proceeds, xp: order.xp },
  });
  for (const params of [[0, 'gather_herb', null], [null, 'start_brew'], [-1, 'gather_herb']])
    assert.deepEqual(check(await phone.act(...params), 'invalid_request'), state);
  for (const action of [null, '', 'test_bank', 'import_save', 'grant_sapphires', 'set_xp', 'buy_pack'])
    assert.deepEqual(check(await phone.act(0, action), 'invalid_action'), state);
  for (const [action, reason] of [
    ['start_brew', 'missing_ingredients'], ['collect_brew', 'no_brew'], ['deliver_order', 'missing_potion'],
  ]) assert.deepEqual(check(await phone.act(0, action), reason), state);
  assert.deepEqual(check(await desktop.get()), state);
});

test('two devices, independent owners, timer, rollback, reward exactly once and profile privacy', async () => {
  const phone = session(alice), desktop = session(alice), other = session(bob);
  const start = check(await phone.get());
  const peer = check(await desktop.get());
  const b = check(await other.get());
  assert.deepEqual(start, peer);
  assert.notEqual(start.player_id, b.player_id);
  const gatherId = randomUUID();
  const first = check(await phone.act(start.revision, 'gather_herb', gatherId));
  assert.deepEqual(first, { ...start, inventory: { ...empty, herb: 1 }, revision: 1 });
  assert.deepEqual(check(await desktop.act(peer.revision, 'gather_mushroom'), 'revision_conflict'), first);
  assert.deepEqual(check(await phone.act(0, 'gather_herb', gatherId), 'ok', true), first);
  assert.deepEqual(check(await phone.act(1, 'gather_herb', gatherId), 'request_id_reused'), first);
  assert.deepEqual(check(await phone.act(0, 'gather_mushroom', gatherId), 'request_id_reused'), first);
  const unrelated = check(await other.act(0, 'gather_mushroom', gatherId));
  assert.deepEqual(unrelated, { ...b, inventory: { ...empty, mushroom: 1 }, revision: 1 });

  const two = check(await desktop.act(1, 'gather_herb'));
  assert.deepEqual(check(await phone.act(2, 'gather_herb'), 'ingredient_complete'), two);
  const three = check(await desktop.act(2, 'gather_mushroom'));
  assert.deepEqual(check(await phone.act(3, 'start_brew'), 'missing_ingredients'), three);
  const four = check(await desktop.act(3, 'gather_mushroom'));
  assert.deepEqual(four.inventory, { herb: 2, mushroom: 2, potion: 0 });
  assert.deepEqual(check(await desktop.act(4, 'gather_mushroom'), 'ingredient_complete'), four);
  const brewId = randomUUID(), collectId = randomUUID();
  const cooking = check(await phone.act(4, 'start_brew', brewId));
  const { started_at, ready_at } = cooking.brew;
  assert.equal(Date.parse(ready_at) - Date.parse(started_at), start.recipe.seconds * 1000);
  assert.deepEqual(cooking, { ...start, revision: 5, brew: cooking.brew });
  assert.deepEqual(check(await desktop.get()), cooking);
  assert.deepEqual(check(await desktop.act(4, 'start_brew', brewId), 'ok', true), cooking);
  assert.deepEqual(check(await phone.act(5, 'start_brew'), 'brew_busy'), cooking);
  assert.deepEqual(check(await phone.act(5, 'collect_brew', collectId), 'not_ready'), cooking);
  assert.deepEqual(check(await other.act(1, 'collect_brew'), 'no_brew'), unrelated);

  // Only the owner of the ephemeral fixture can advance the two timestamps.
  // No skip or clock override is present in any RPC.
  await db.query(`update economy_private.brews
      set started_at = started_at - interval '61 seconds', ready_at = ready_at - interval '61 seconds'
      where user_id = $1`, [alice]);
  const ready = check(await desktop.act(5, 'collect_brew', collectId));
  assert.deepEqual(ready, {
    ...start, revision: 6, inventory: { ...empty, potion: 2 }, achievements: ['first_brew'],
  });
  assert.deepEqual(check(await phone.act(5, 'collect_brew'), 'revision_conflict'), ready);
  assert.deepEqual(check(await phone.act(5, 'collect_brew', collectId), 'ok', true), ready);
  assert.deepEqual(check(await phone.act(6, 'collect_brew'), 'no_brew'), ready);
  assert.deepEqual(check(await phone.act(6, 'start_brew'), 'batch_complete'), ready);

  // Fault after inventory debit and wallet credit must roll back both and the ledger.
  const deliveryId = randomUUID();
  await db.exec(`alter table economy_private.receipts add constraint simulated_failure
                 check (action <> 'deliver_order')`);
  await assert.rejects(phone.act(6, 'deliver_order', deliveryId), { code: '23514' });
  assert.deepEqual(check(await desktop.get()), ready);
  await db.exec('alter table economy_private.receipts drop constraint simulated_failure');
  const done = check(await desktop.act(6, 'deliver_order', deliveryId));
  assert.deepEqual(done, {
    ...start, ...start.reward, revision: 7, order_delivered: true, achievements: ['first_brew', 'first_order'],
  });
  assert.deepEqual(check(await phone.act(6, 'deliver_order'), 'revision_conflict'), done);
  assert.deepEqual(check(await phone.act(7, 'deliver_order'), 'already_delivered'), done);
  assert.deepEqual(check(await phone.act(6, 'deliver_order', deliveryId), 'ok', true), done);
  assert.deepEqual(check(await phone.act(0, 'gather_herb', gatherId), 'ok', true), done);
  assert.deepEqual(check(await other.get()), unrelated);
  const { rows } = await db.query(`
    select d.order_id, d.coins, d.xp, d.request_id,
      (select count(*)::int from economy_private.receipts r where r.user_id = d.user_id) as commands
    from economy_private.deliveries d where d.user_id = $1`, [alice]);
  assert.deepEqual(rows, [{ order_id: 'job-story-agafya', coins: 40, xp: 10, request_id: deliveryId, commands: 7 }]);

  const card = { player_id: done.player_id, achievements: done.achievements };
  assert.deepEqual(await desktop.profile(done.player_id), card);
  assert.equal(await other.profile(done.player_id), null);
  await db.query('update economy_private.players set profile_visible = true where user_id = $1', [alice]);
  assert.deepEqual(await other.profile(done.player_id), card);
  assert.equal(await other.profile(alice), null);

  // Exercise an actual dump/restore, not just another in-memory JS object.
  const restored = new PGlite({ loadDataDir: await db.dumpDataDir('none') });
  try {
    const recovered = session(alice, 'authenticated', restored);
    assert.deepEqual(check(await recovered.get()), done);
    await assert.rejects(restored.exec(migration), { code: '42P06' });
    await restored.exec('rollback');
    assert.deepEqual(check(await recovered.act(6, 'deliver_order', deliveryId), 'ok', true), done);
    await restored.query('delete from auth.users where id = $1', [alice]);
    await assert.rejects(recovered.get(), { code: '42501' });
    for (const table of tables) {
      const result = await restored.query('select 1 from economy_private.' + table + ' where user_id = $1', [alice]);
      assert.equal(result.rows.length, 0, table);
    }
    assert.deepEqual(check(await session(bob, 'authenticated', restored).get()), unrelated);
  } finally { await restored.close(); }
});
