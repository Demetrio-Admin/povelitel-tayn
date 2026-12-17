// Disposable PGlite only. No live Supabase project, logs or credentials.
// Each call runs in a fresh authenticated transaction, like a REST request.
// Tests interleave two clients; PGlite does not validate network/JWT or backend concurrency.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { before, after, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const readMigration = name => read('online/economy/supabase/migrations/' + name);
const migration = readMigration('20261217000300_social.sql');
const db = new PGlite();
const rpcArgs = {
  profile: '', profile_save: 'nickname,visible,accept_mail', directory: 'query',
  chat: '', chat_send: 'body', mail: '', mail_send: 'recipient,subject,body', mail_read: 'message_id', rank: '',
};
function session(uid, role = 'authenticated', database = db) {
  function request(sql, args = []) {
    return database.transaction(async tx => {
      await tx.exec('set local role ' + role);
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid || '']);
      const { rows } = await tx.query(sql, args);
      return rows[0]?.result;
    });
  }
  function rpc(name, ...args) {
    const params = rpcArgs[name].split(',').filter(Boolean).map((arg, i) => arg + ' => $' + (i + 1)).join(', ');
    return request('select public.economy_social_' + name + '(' + params + ') as result', args);
  }
  return {
    uid, request, rpc,
    get: () => request('select public.economy_get_state() as result'),
    act: (rev, action) => request('select public.economy_action($1, $2, $3) as result', [randomUUID(), rev, action]),
    load: () => request('select public.economy_story_read() as result'),
    checkpoint: (rev, snapshot) => request('select public.economy_story_write($1, $2) as result', [rev, snapshot]),
  };
}
async function account() {
  const uid = randomUUID();
  await db.query('insert into auth.users(id, email, raw_user_meta_data) values ($1,$2,$3)',
    [uid, uid + '@private.invalid', { name: 'Never use Auth data in game' }]);
  return session(uid);
}
function reject(promise, message, code) {
  return assert.rejects(promise, { message, code });
}
async function clearThrottle(user) {
  await db.query("update economy_private.social_profiles set chat_next_at = '-infinity', mail_next_at = '-infinity' where user_id = $1", [user.uid]);
}
let existing, initial, checkpoint;

before(async () => {
  await db.exec(read('tools/sql/auth-stub.sql'));
  await db.exec(`alter default privileges grant execute on functions to anon, authenticated, service_role;
                 alter default privileges grant all on tables to anon, authenticated, service_role;`);
  await db.exec(readMigration('20261217000100_foundation.sql'));
  await db.exec(readMigration('20261217000200_private_story_save.sql'));
  existing = await account();
  assert.ok((await existing.act(0, 'gather_herb')).ok);
  initial = (await existing.get()).state;
  checkpoint = { story: { q: 'a quest already played' }, coins: 123 };
  await existing.checkpoint(0, checkpoint);
  await db.exec(migration);
});
after(() => db.close());

test('upgrade preserves existing gameplay and exact story data; duplicate migration cannot reset state', async () => {
  assert.deepEqual(await existing.load(), { revision: 1, snapshot: checkpoint });
  const result = (await existing.get()).state;
  assert.deepEqual(result, { ...initial, server_now: result.server_now });
  assert.equal(await existing.rpc('profile'), null);
  const own = await existing.rpc('profile_save', 'Старая Игра', false, false);
  assert.equal(own.public_id, initial.player_id);
  await assert.rejects(db.exec(migration), { code: '42723' });
  await db.exec('rollback');
  assert.deepEqual(await existing.rpc('profile'), own);
  assert.deepEqual(await existing.load(), { revision: 1, snapshot: checkpoint });
});

test('RPC grants are explicit, functions pin search_path, all social tables reject direct access', async () => {
  const { rows: procs } = await db.query(`
    select p.proname, p.prosecdef, 'search_path=""' = any(p.proconfig) as pinned,
      has_function_privilege('authenticated', p.oid,'execute') as member,
      has_function_privilege('anon', p.oid,'execute') as anon,
      has_function_privilege('service_role', p.oid,'execute') as service
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and left(p.proname, 15) = 'economy_social_'`);
  assert.deepEqual(procs.map(p => p.proname).sort(), Object.keys(rpcArgs).map(n => 'economy_social_' + n).sort());
  for (const p of procs) assert.ok(p.prosecdef && p.pinned && p.member && !p.anon && !p.service, JSON.stringify(p));
  const { rows: tables } = await db.query(`
    select c.relname, c.relrowsecurity, has_table_privilege('authenticated', c.oid, 'select,insert,update,delete') as bypass
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'economy_private' and c.relname in ('social_profiles', 'social_chat', 'social_mail')`);
  assert.equal(tables.length, 3);
  assert.ok(tables.every(row => row.relrowsecurity && !row.bypass));
  const args = {
    profile_save: ['Тест', true, true], directory: [''], chat_send: ['hi'],
    mail_send: ['Тест', 'Привет', 'Письмо'], mail_read: [randomUUID()],
  };
  for (const noAuth of [session(null, 'anon'), session(existing.uid, 'anon'), session(null), session(randomUUID())]) {
    for (const rpc of Object.keys(rpcArgs)) {
      await assert.rejects(noAuth.rpc(rpc, ...(args[rpc] || [])), { code: '42501' });
    }
  }
  for (const table of tables) {
    await assert.rejects(existing.request('select * from economy_private.' + table.relname), { code: '42501' });
  }
  await assert.rejects(existing.request('update economy_private.players set xp = 1000000'), { code: '42501' });
  await assert.rejects(existing.request('update economy_private.social_mail set read_at = null'), { code: '42501' });
});

test('nickname validation, locale-independent case collision, server identity and public opt-in', async () => {
  const a = await account();
  const b = await account();
  for (const name of ['', 'a2', 'А'.repeat(25), 'Ёж\nДым', 'a\tbc', 'Ёж\u202eДым', '<Mage>', 'a@b.invalid', null])
    await reject(a.rpc('profile_save', name, true, true), 'invalid_nickname', '22023');
  await reject(a.rpc('profile_save', 'Ёж Дым', null, false), 'invalid_profile_options', '22023');
  await reject(a.rpc('profile_save', 'Ёж Дым', false, null), 'invalid_profile_options', '22023');
  const first = await a.rpc('profile_save', '  Ёж   Дым  ', false, true);
  assert.deepEqual(first, {
    public_id: (await a.get()).state.player_id, nickname: 'Ёж Дым', visible: false, accept_mail: true,
    joined_at: first.joined_at, xp: 0, coins: 0, achievements: [],
  });
  assert.ok(Date.parse(first.joined_at) > 0);
  assert.notEqual(first.public_id, a.uid);
  assert.deepEqual(await session(a.uid).rpc('profile'), first);
  assert.deepEqual(await b.rpc('directory', 'ёж'), []);
  assert.equal(await b.request('select public.economy_profile($1) as result', [first.public_id]), null);
  await reject(b.rpc('profile_save', 'ёЖ дЫМ', true, true), 'nickname_taken', '23505');
  assert.equal(await b.rpc('profile'), null);
  await reject(b.rpc('directory', 'ё%'), 'invalid_query', '22023');
  const visible = await a.rpc('profile_save', 'Ёж Дым', true, true);
  assert.deepEqual(visible, { ...first, visible: true });
  assert.deepEqual(await b.rpc('directory', ' Ёж   д '), [{ public_id: first.public_id, nickname: 'Ёж Дым', xp: 0 }]);
  assert.deepEqual(await b.request('select public.economy_profile($1) as result', [first.public_id]),
    { player_id: first.public_id, achievements: [] });
  assert.equal(await b.request('select public.economy_profile($1) as result', [a.uid]), null);
  assert.equal(await b.rpc('profile'), null);

  const changed = await a.rpc('profile_save', 'Уголёк Синий', false, false);
  assert.deepEqual(changed, { ...first, nickname: 'Уголёк Синий', accept_mail: false });
  assert.deepEqual(await b.rpc('directory', 'УГОЛЁК'), []);
  assert.equal(await b.request('select public.economy_profile($1) as result', [first.public_id]), null);
  const { state } = await a.get();
  assert.equal(state.revision, 0, 'Editing profile did not commit a gameplay revision');
  assert.equal(state.player_id, first.public_id);
});

test('chat is authenticated, uses server nicknames, validates text and retains only latest 50 in API', async () => {
  const a = await account();
  const b = await account();
  await reject(a.rpc('chat_send', 'Привет!'), 'profile_required', 'PT409');
  await a.rpc('profile_save', 'Лесной Гость', false, false);
  for (const body of [null, '', '  ', '\n', 'x\ny', 'x\ty', 'я'.repeat(301)])
    await reject(a.rpc('chat_send', body), 'invalid_body', '22023');
  const sent = await a.rpc('chat_send', '  <Всем привет> 🫖  ');
  assert.deepEqual(sent, { id: sent.id, nickname: 'Лесной Гость', body: '<Всем привет> 🫖', created_at: sent.created_at });
  assert.ok(Date.parse(sent.created_at) > 0);
  assert.deepEqual(await b.rpc('chat'), [sent], 'Any authenticated reader sees the literal plain text and nickname');
  assert.deepEqual(await b.rpc('directory', 'Лесной'), []);
  await reject(session(a.uid).rpc('chat_send', 'Ещё сообщение'), 'chat_rate_limit', 'PT429');
  await a.rpc('profile_save', 'Лесной Гость 2', true, false);
  await reject(session(a.uid).rpc('chat_send', 'Новое имя не сбрасывает лимит'), 'chat_rate_limit', 'PT429');

  await clearThrottle(a);
  const latest = await a.rpc('chat_send', 'я'.repeat(300));
  assert.equal(latest.nickname, 'Лесной Гость 2');
  await db.query(`
    insert into economy_private.social_chat(author_id, author_name, body, created_at)
    select $1, 'Лесной Гость', 'Сообщение ' || n, clock_timestamp() - make_interval(secs => n + 360)
      from generate_series(1, 55) n`, [a.uid]);
  const feed = await b.rpc('chat');
  assert.equal(feed.length, 50);
  assert.equal(feed[0].body, 'Сообщение 48');
  assert.deepEqual(feed.slice(-2), [sent, latest]);
  for (const m of feed) assert.deepEqual(Object.keys(m).sort(), ['body', 'created_at', 'id', 'nickname']);
});

test('mail reaches only a visible receiver accepting letters, with private and idempotent read', async () => {
  const a = await account();
  const b = await account();
  const stranger = await account();
  const s = () => a.rpc('mail_send', 'МАРФА   ёЖ', ' Письмо ', ' Первая\r\nвторая 🪄 ');
  await reject(s(), 'profile_required', 'PT409');
  await a.rpc('profile_save', 'Ведьма Инесса', false, true);
  await b.rpc('profile_save', 'Марфа Ёж', false, true);
  await reject(s(), 'recipient_unavailable', 'PT409');
  await b.rpc('profile_save', 'Марфа Ёж', true, false);
  await reject(s(), 'recipient_unavailable', 'PT409');
  await reject(a.rpc('mail_send', 'Неизвестный', 'Тема', 'Письмо'), 'recipient_unavailable', 'PT409');
  await reject(a.rpc('mail_send', 'Ведьма Инесса', 'Тема', 'Письмо'), 'recipient_unavailable', 'PT409');

  await b.rpc('profile_save', 'Марфа Ёж', true, true);
  for (const subject of [null, ' ', 'тема\n', 'а'.repeat(81)]) {
    await reject(a.rpc('mail_send', 'Марфа Ёж', subject, 'Письмо'), 'invalid_subject', '22023');
  }
  for (const body of [null, ' \n ', '\u0001', 'а'.repeat(801)]) {
    await reject(a.rpc('mail_send', 'Марфа Ёж', 'Тема', body), 'invalid_body', '22023');
  }
  const sent = await s();
  assert.deepEqual(sent, {
    id: sent.id, direction: 'outbox', nickname: 'Марфа Ёж', subject: 'Письмо', body: 'Первая\nвторая 🪄',
    created_at: sent.created_at, read_at: null,
  });
  assert.deepEqual(await a.rpc('mail'), [sent]);
  const received = { ...sent, direction: 'inbox', nickname: 'Ведьма Инесса' };
  const bPhone = session(b.uid);
  assert.deepEqual(await bPhone.rpc('mail'), [received]);
  assert.deepEqual(await stranger.rpc('mail'), []);
  for (const c of [stranger, a]) await reject(c.rpc('mail_read', sent.id), 'message_not_found', 'PT404');
  const read = await bPhone.rpc('mail_read', sent.id);
  assert.ok(Date.parse(read.read_at) >= Date.parse(read.created_at));
  assert.deepEqual(read, { ...received, read_at: read.read_at });
  assert.deepEqual(await b.rpc('mail_read', sent.id), read, 'Second device preserves original read time');
  assert.deepEqual(await b.rpc('mail'), [read]);
  assert.deepEqual(await a.rpc('mail'), [sent], 'The sender never learns when a letter is read');

  await reject(session(a.uid).rpc('mail_send', 'Марфа Ёж', 'Тема', 'Письмо'), 'mail_rate_limit', 'PT429');
  await clearThrottle(a);
  const boundary = await a.rpc('mail_send', 'Марфа Ёж', 'я'.repeat(80), 'я'.repeat(800));
  assert.equal(boundary.body.length, 800);
  await b.rpc('profile_save', 'Марфа Белая', false, false);
  await clearThrottle(a);
  await reject(a.rpc('mail_send', 'Марфа Белая', 'Тема', 'Письмо'), 'recipient_unavailable', 'PT409');
  assert.equal((await b.rpc('mail')).find(m => m.id === sent.id).read_at, read.read_at);
  assert.ok((await a.rpc('mail')).every(m => m.nickname === 'Марфа Ёж'), 'Historical letters show the name on the envelope');

  await db.query('delete from auth.users where id = $1', [b.uid]);
  await assert.rejects(b.rpc('mail'), { code: '42501' });
  assert.deepEqual(await a.rpc('mail'), [], 'Account erasure removes letters addressed to the deleted endpoint');
});

test('rank and public fields use only verified XP, never a private story checkpoint', async () => {
  const a = await account();
  const b = await account();
  const c = await account();
  const hidden = await account();
  const ape = await a.rpc('profile_save', 'Ранг Вереск', true, false);
  const bep = await b.rpc('profile_save', 'Ранг Астрал', true, false);
  const cep = await c.rpc('profile_save', 'Ранг Капель', true, false);
  const hep = await hidden.rpc('profile_save', 'Ранг Скрытый', false, false);
  await b.checkpoint(0, { xp: 100000, coins: 808080, sapphires: 90000, achievements: ['fake_badge'] });
  await db.query('update economy_private.players set xp = 100, coins = 70 where user_id = $1', [hidden.uid]); // fixture
  const actions = ['gather_herb', 'gather_herb', 'gather_mushroom', 'gather_mushroom', 'start_brew', 'collect_brew', 'deliver_order'];
  for (const [i, action] of actions.entries()) {
    // Adjust both trusted clock columns in the throwaway fixture only.
    if (action === 'collect_brew') await db.query(`
      update economy_private.brews set started_at=started_at-interval '61 seconds', ready_at=ready_at-interval '61 seconds'
      where user_id = $1`, [a.uid]);
    assert.ok((await a.act(i, action)).ok);
  }
  const points = { xp: 10, coins: 40, achievements: ['first_brew', 'first_order'] };
  assert.deepEqual(await a.rpc('profile'), { ...ape, ...points });
  assert.deepEqual(await b.rpc('profile'), bep, 'Adding story checkpoint values does not change profile');
  const ranking = await c.rpc('rank');
  assert.deepEqual(ranking[0], { public_id: ape.public_id, nickname: ape.nickname, rank: 1, xp: 10 });
  for (const p of [bep, cep]) assert.deepEqual(ranking.find(r => r.public_id === p.public_id),
    { public_id: p.public_id, nickname: p.nickname, rank: 2, xp: 0 });
  assert.ok(!ranking.some(r => r.public_id === hep.public_id));
  assert.deepEqual(await c.rpc('directory', 'РАНГ'), [bep, ape, cep].map(p => ({
    public_id: p.public_id, nickname: p.nickname, xp: p === ape ? 10 : 0,
  })));
  await a.rpc('profile_save', ape.nickname, false, false);
  assert.ok(!(await c.rpc('rank')).some(r => r.public_id === ape.public_id));
  assert.equal((await a.rpc('profile')).coins, 40);
  assert.deepEqual(await b.load(), {
    revision: 1, snapshot: { xp: 100000, coins: 808080, sapphires: 90000, achievements: ['fake_badge'] },
  });
});
