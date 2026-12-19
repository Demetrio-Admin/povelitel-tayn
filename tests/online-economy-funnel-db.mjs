// node --test tests/online-economy-funnel-db.mjs
// Isolated PGlite; does not talk to hosted Supabase or validate PostgREST.
// Migration 007: guests add anonymous funnel marks; only the owner reads them.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { PGlite } from '@electric-sql/pglite';

const db = new PGlite();
const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const migration = p => read('online/economy/supabase/migrations/' + p + '.sql');
const v7 = migration('20261219000700_funnel');

async function as(role, sql, args = []) {
  return db.transaction(async tx => {
    await tx.exec('set local role ' + role);
    return (await tx.query(sql, args)).rows;
  });
}
const mark = (install, step, since = null, role = 'anon', extra = {}) =>
  as(role, 'select public.economy_funnel_mark($1,$2,$3,$4,$5,$6) as stored',
    [install, step, since, extra.hero ?? 'witch', extra.viewport ?? '390x844', extra.build ?? 'economy-v10']).then(r => r[0].stored);
// Shift stored days to model players who came back later.
const backdate = (install, step, days) => db.query(
  "update economy_private.funnel_marks set day = day - $3::int where install_id = $1 and step = $2", [install, step, days]);

before(async () => {
  await db.exec(read('tools/sql/auth-stub.sql'));
  await db.exec(`alter default privileges grant execute on functions to anon, authenticated, service_role;
                 alter default privileges grant all on tables to anon, authenticated, service_role;`);
  await db.exec(migration('20261217000100_foundation'));
  await db.exec(v7);
});
after(() => db.close());

test('the migration refuses a second installation', async () => {
  await assert.rejects(db.exec(v7), /already installed/);
  await db.exec('rollback');
  assert.equal((await db.query('select count(*)::int n from economy_private.funnel_steps')).rows[0].n, 12);
});

test('guests add marks once; invalid input is refused; nobody but the owner reads', async () => {
  const id = randomUUID();
  assert.equal(await mark(id, 'open'), true);
  assert.equal(await mark(id, 'open'), false, 'One open per day');
  assert.equal(await mark(id, 'start', 2000), true);
  assert.equal(await mark(id, 'start', 9000), false, 'Steps are stored once');
  assert.equal(await mark(id, 'robin', 61000, 'authenticated'), true);
  for (const [step, since, extra] of [['hack', 1, {}], ['start', -1, {}], ['fire', 1, { hero: 'dragon' }],
    ['fire', 1, { viewport: '390x844; drop' }], ['fire', 1, { build: 'x'.repeat(41) }]])
    await assert.rejects(mark(id, step, since, 'anon', extra), { code: '22023' }, step);
  await assert.rejects(mark(null, 'open'), { code: '22023' });
  for (const role of ['anon', 'authenticated']) {
    await assert.rejects(as(role, 'select * from economy_private.funnel_marks'), { code: '42501' });
    await assert.rejects(as(role, 'select * from public.economy_funnel_report(30)'), { code: '42501' });
    await assert.rejects(as(role, 'select * from public.economy_funnel_retention(30)'), { code: '42501' });
    await assert.rejects(as(role, "insert into economy_private.funnel_marks(install_id,step,day) values (gen_random_uuid(),'open',current_date)"), { code: '42501' });
  }
  const { rows } = await db.query('select step, since_install_ms::int as since, hero, viewport from economy_private.funnel_marks where install_id=$1 order by marked_at', [id]);
  assert.deepEqual(rows, [
    { step: 'open', since: null, hero: 'witch', viewport: '390x844' },
    { step: 'start', since: 2000, hero: 'witch', viewport: '390x844' },
    { step: 'robin', since: 61000, hero: 'witch', viewport: '390x844' },
  ]);
});

test('an install over its budget is ignored, not an error', async () => {
  const id = randomUUID();
  await db.query(`insert into economy_private.funnel_marks(install_id, step, day)
    select $1, 'open', current_date - g from generate_series(1, 400) g`, [id]);
  assert.equal(await mark(id, 'start', 1), false);
});

test('the owner sees the step-by-step funnel and returning players', async () => {
  await db.exec('delete from economy_private.funnel_marks');
  const ids = Array.from({ length: 4 }, () => randomUUID());
  const paths = [['open', 'start', 'intro', 'robin'], ['open', 'start', 'intro'], ['open', 'start'], ['open']];
  for (const [i, steps] of paths.entries())
    for (const [k, step] of steps.entries()) await mark(ids[i], step, step === 'open' ? null : (i + 1) * k * 60000);
  // Two players opened the game one day earlier, one of them came back a day later (today).
  for (const id of ids.slice(0, 2)) await backdate(id, 'open', 1);
  await mark(ids[0], 'open');
  const report = await as('service_role', 'select step, installs::int, of_opened::float, of_previous::float, median_minutes::float from public.economy_funnel_report(30)');
  assert.deepEqual(report.slice(0, 4), [
    { step: 'open', installs: 4, of_opened: 100, of_previous: null, median_minutes: null },
    { step: 'start', installs: 3, of_opened: 75, of_previous: 75, median_minutes: 2 },
    { step: 'intro', installs: 2, of_opened: 50, of_previous: 66.7, median_minutes: 3 },
    { step: 'first_task', installs: 0, of_opened: 0, of_previous: 0, median_minutes: null },
  ]);
  assert.equal(report.find(r => r.step === 'robin').installs, 1);
  assert.equal(report.length, 12);
  const retention = await as('service_role', 'select first_day::text, installs::int, day1::int, within7::int from public.economy_funnel_retention(30)');
  assert.equal(retention.length, 2);
  assert.deepEqual(retention.map(r => [r.installs, r.day1, r.within7]), [[2, 1, 1], [2, 0, 0]]);
  // Cohorts older than the window are left out.
  assert.equal((await as('service_role', 'select * from public.economy_funnel_retention(1)')).length, 1);
});
