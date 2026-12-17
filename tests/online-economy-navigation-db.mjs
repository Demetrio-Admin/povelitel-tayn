// Isolated PGlite; does not talk to hosted Supabase or validate PostgREST/JWT.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const readMigration = p => read('online/economy/supabase/migrations/' + p + '.sql');
const v4 = readMigration('20261217000400_navigation');
function as(uid, role = 'authenticated') {
  return async (fn, ...args) => db.transaction(async tx => {
    await tx.exec('set local role ' + role);
    await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [uid || '']);
    const { rows } = await tx.query(`select public.economy_${fn}(${args.map((_, i) => '$' + (i + 1)).join(',')}) as result`, args);
    return rows[0].result;
  });
}
async function account(nickname, visible = true) {
  const uid = randomUUID();
  await db.query('insert into auth.users(id,email) values ($1,$2)', [uid, uid + '@private.invalid']);
  const rpc = as(uid);
  const profile = nickname ? await rpc('social_profile_save', nickname, visible, true) : null;
  return { uid, rpc, profile };
}
let alice, bob, zoya, ghost, moon, heather, existingSnapshot;
before(async () => {
  await db.exec(read('tools/sql/auth-stub.sql'));
  await db.exec(`alter default privileges grant execute on functions to anon, authenticated, service_role;
                   alter default privileges grant all on tables to anon, authenticated, service_role;`);
  await db.exec(readMigration('20261217000100_foundation'));
  await db.exec(readMigration('20261217000200_private_story_save'));
  await db.exec(readMigration('20261217000300_social'));
  alice = await account('Алиса');
  bob = await account('Борис');
  zoya = await account('Зоя', false);
  ghost = await account(null);
  existingSnapshot = { xp: 999999, coins: 999999, sapphires: 999999 };
  await zoya.rpc('story_write', 0, existingSnapshot);
  await db.exec(v4);
  const { covens } = await alice.rpc('coven_list');
  moon = covens.find(c => c.emblem === 'moon').id;
  heather = covens.find(c => c.emblem === 'heather').id;
});
after(() => db.close());

test('v4 preserves the existing story; forum remains inaccessible', async () => {
  assert.deepEqual(await zoya.rpc('story_read'), { revision: 1, snapshot: existingSnapshot });
  assert.deepEqual(await alice.rpc('social_features'), { covens: true, forum: false });
  await assert.rejects(as(null, 'anon')('social_features'), { code: '42501' });
  await assert.rejects(as(null)('coven_list'), { code: '42501' });
  const result = await db.query(`select c.relname, c.relrowsecurity,
      has_table_privilege('authenticated', c.oid, 'select,insert,update,delete') as bypass
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'economy_private' and c.relname in ('covens','coven_members','forum_boards','forum_topics','forum_posts')`);
  assert.equal(result.rows.length, 5);
  assert.ok(result.rows.every(t => t.relrowsecurity && !t.bypass));
  const grants = await db.query(`select p.proname, p.prosecdef, 'search_path=""' = any(p.proconfig) as pinned,
      has_function_privilege('authenticated', p.oid,'execute') as member,
      has_function_privilege('anon', p.oid,'execute') as anon,
      has_function_privilege('service_role', p.oid,'execute') as service
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
      and (p.proname like 'economy_coven_%' or p.proname in ('economy_social_features','economy_social_rank_v2','economy_social_mail_v2','economy_social_mail_unread','economy_social_mail_reply'))`);
  assert.equal(grants.rows.length, 9);
  assert.ok(grants.rows.every(p => p.prosecdef && p.pinned && p.member && !p.anon && !p.service));
  const forumApi = await db.query(`select count(*)::int as n from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname like 'economy_forum_%'`);
  assert.equal(forumApi.rows[0].n, 0);
});

test('one coven per account, same-coven join replay, valid leave, private members hidden and capacity enforced', async () => {
  assert.equal((await ghost.rpc('coven_list')).own_id, null);
  await assert.rejects(ghost.rpc('coven_join', moon), { code: 'PT409', message: 'profile_required' });
  await assert.rejects(alice.rpc('coven_join', randomUUID()), { code: 'PT404', message: 'coven_not_found' });
  await db.query('update economy_private.covens set capacity = 2 where id = $1', [moon]);
  const first = await alice.rpc('coven_join', moon);
  assert.equal(first.is_member, true);
  assert.deepEqual(first, await alice.rpc('coven_join', moon));
  assert.equal((await alice.rpc('coven_list')).own_id, moon);
  await assert.rejects(alice.rpc('coven_join', heather), { code: 'PT409', message: 'already_in_coven' });
  await zoya.rpc('coven_join', moon);
  const details = await bob.rpc('coven_detail', moon);
  assert.equal(details.member_count, 2);
  assert.equal(details.joinable, false);
  assert.deepEqual(details.members, [{ nickname: 'Алиса', public_id: alice.profile.public_id }]);
  assert.ok(!JSON.stringify(details).includes(zoya.uid));
  await assert.rejects(bob.rpc('coven_join', moon), { code: 'PT409', message: 'coven_full' });
  assert.equal((await alice.rpc('coven_leave', heather)).is_member, false);
  assert.equal((await alice.rpc('coven_list')).own_id, moon);
  await zoya.rpc('coven_leave', moon);
  await bob.rpc('coven_join', moon);
  await db.query('update economy_private.covens set active = false where id = $1', [moon]);
  await assert.rejects(zoya.rpc('coven_detail', moon), { code: 'PT404' });
  assert.equal((await bob.rpc('coven_leave', moon)).is_member, false);
  assert.equal((await bob.rpc('coven_list')).own_id, null);
  await db.query('update economy_private.covens set active = true where id = $1', [moon]);
  await bob.rpc('coven_join', heather);
  await zoya.rpc('coven_join', heather);
});

test('rank honors opt-in, lists own place outside top 50, includes only verified XP, preserves ties', async () => {
  await db.query('update economy_private.players set xp = 5 where user_id in ($1,$2)', [alice.uid, bob.uid]);
  await db.query('update economy_private.players set xp = 900 where user_id = $1', [zoya.uid]); // hidden
  const draft = await alice.rpc('social_rank_v2');
  assert.equal(draft.me.rank, 1);
  assert.deepEqual(draft.covens.map(({ xp, rank }) => [xp, rank]), [[5, 1], [5, 1]]);
  assert.equal((await zoya.rpc('social_rank_v2')).me, null);
  assert.ok(!JSON.stringify(draft).includes('Зоя'));
  assert.ok(!JSON.stringify(draft).includes('999999'));
  await db.exec(`
    with fixture as (
      insert into auth.users(id,email)
      select gen_random_uuid(), n || '@rank-test.invalid' from generate_series(1,51) n
      returning id, email
    ), players as (
      insert into economy_private.players(user_id,profile_visible,xp)
      select id, true, 10 from fixture returning user_id
    )
    insert into economy_private.social_profiles(user_id,nickname)
    select players.user_id, 'Игрок ' || split_part(fixture.email,'@',1) from players
    join fixture on fixture.id = players.user_id;
  `);
  const later = await alice.rpc('social_rank_v2');
  assert.equal(later.mages.length, 50);
  assert.ok(later.mages.every(row => row.rank === 1 && row.xp === 10));
  assert.equal(later.me.rank, 52);
  assert.equal(later.me.public_id, alice.profile.public_id);
});

test('mail thread keys survive renames but stay owner scoped; counts do not load or leak messages', async () => {
  await zoya.rpc('social_mail_send', 'Алиса', 'Тема', 'Личное письмо');
  assert.equal(await alice.rpc('social_mail_unread'), 1);
  assert.equal(await zoya.rpc('social_mail_unread'), 0);
  assert.deepEqual(await bob.rpc('social_mail_v2'), { unread: 0, letters: [] });
  const inbox = await alice.rpc('social_mail_v2'), outbox = await zoya.rpc('social_mail_v2');
  const letter = inbox.letters[0];
  assert.equal(inbox.unread, 1);
  assert.equal(letter.nickname, 'Зоя');
  assert.notEqual(letter.counterpart_id, zoya.profile.public_id);
  assert.notEqual(letter.counterpart_id, zoya.uid);
  assert.notEqual(letter.counterpart_id, outbox.letters[0].counterpart_id);
  await db.query("update economy_private.social_profiles set mail_next_at = '-infinity' where user_id = $1", [zoya.uid]);
  await zoya.rpc('social_profile_save', 'Зоряна', false, true);
  await zoya.rpc('social_mail_send', 'Алиса', 'Вторая тема', 'Ещё письмо');
  const afterRename = await alice.rpc('social_mail_v2');
  assert.equal(afterRename.unread, 2);
  assert.ok(afterRename.letters.every(m => m.counterpart_id === letter.counterpart_id));
  await alice.rpc('social_mail_read', letter.id);
  assert.equal(await alice.rpc('social_mail_unread'), 1);
  assert.equal((await alice.rpc('social_mail_v2')).unread, 1);
  await assert.rejects(bob.rpc('social_mail_read', letter.id), { code: 'PT404' });
});

test('reply is bound to the historical participant after nickname takeover and shares send rules', async () => {
  const sender = await account('Старая Ива');
  const recipient = await account('Новая Луна');
  const sent = await sender.rpc('social_mail_send', 'Новая Луна', 'Тема', 'Личное письмо');
  await sender.rpc('social_profile_save', 'Большая Ива', true, true);
  const decoy = await account('Старая Ива');
  await assert.rejects(decoy.rpc('social_mail_reply', sent.id, 'Ответ', 'Тайна'), { code: 'PT404', message: 'message_not_found' });
  await assert.rejects(recipient.rpc('social_mail_reply', sent.id, '', 'Тайна'), { code: '22023', message: 'invalid_subject' });
  await sender.rpc('social_profile_save', 'Большая Ива', true, false);
  await assert.rejects(recipient.rpc('social_mail_reply', sent.id, 'Ответ', 'Тайна'), { code: 'PT409', message: 'recipient_unavailable' });
  await sender.rpc('social_profile_save', 'Большая Ива', true, true);
  const reply = await recipient.rpc('social_mail_reply', sent.id, 'Ответ', 'Тайна');
  assert.equal(reply.nickname, 'Большая Ива');
  assert.equal(reply.direction, 'outbox');
  assert.equal((await sender.rpc('social_mail_v2')).letters[0].body, 'Тайна');
  assert.deepEqual(await decoy.rpc('social_mail_v2'), { unread: 0, letters: [] });
  await assert.rejects(recipient.rpc('social_mail_send', 'Старая Ива', 'Тема', 'Не прошло'), { code: 'PT429', message: 'mail_rate_limit' });
  await db.query("update economy_private.social_profiles set mail_next_at = '-infinity' where user_id = $1", [sender.uid]);
  const replyFromOldOutbox = await sender.rpc('social_mail_reply', sent.id, 'Дополнение', 'Вторая часть');
  assert.equal(replyFromOldOutbox.nickname, 'Новая Луна');
});
