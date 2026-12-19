// node --test tests/economy-account-rules.mjs
// The browser checks nickname and password before calling the economy-account
// Edge function; the function repeats the check. Both copies must agree.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as client from '../src/economy-online/accountRules.js';

// The Dashboard build starts its server on import; give it an inert Deno.
globalThis.Deno ??= { serve() {}, env: { get: () => undefined } };
const edge = await import('../online/economy/supabase/functions/economy-account/index.ts');

const nicknames = ['ab', 'abc', 'Агата', 'Agata_7', 'Agata Witch', 'Аgata', '___', '12345', 'Лиса_2', 'a'.repeat(20), 'a'.repeat(21), '  Мира  ', null, 7];
const passwords = ['1234567', '12345678', 'пароль12', 'я'.repeat(36), 'я'.repeat(37), '', undefined];

test('client and Edge agree on nicknames', () => {
  for (const value of nicknames) assert.equal(client.accountNickname(value), edge.economyNickname(value), String(value));
  assert.equal(client.accountNickname('  Мира  '), 'Мира');
  assert.equal(client.accountNickname('Аgata'), null, 'mixed alphabets');
  assert.equal(client.accountNickname('12345'), null, 'needs a letter');
});

test('client and Edge agree on passwords and limits', () => {
  for (const value of passwords) assert.equal(client.accountPassword(value), edge.economyPassword(value), String(value));
  assert.deepEqual([client.NICK_MIN, client.NICK_MAX, client.PASSWORD_MIN, client.PASSWORD_MAX_BYTES],
    [edge.NICK_MIN, edge.NICK_MAX, edge.PASSWORD_MIN, edge.PASSWORD_MAX_BYTES]);
});

test('the account function accepts every listed game site and no other', async () => {
  const sites = ['https://game.example', 'https://grimuar.example'];
  const handle = edge.createEconomyAccountHandler({
    url: 'https://abcdefghijklmnopqrst.supabase.co', serviceKey: 'service', publicKey: 'sb_publishable_test',
    origin: sites.join(','), fetchFn: () => { throw Error('no upstream in a preflight'); },
  });
  const preflight = from => handle(new Request('https://abcdefghijklmnopqrst.supabase.co/functions/v1/economy-account', { method: 'OPTIONS', headers: { origin: from } }));
  for (const site of sites) {
    const r = await preflight(site);
    assert.deepEqual([r.status, r.headers.get('access-control-allow-origin')], [204, site]);
  }
  assert.equal((await preflight('https://evil.example')).status, 403);
  assert.deepEqual(edge.siteOrigins(' https://a.example ,, https://b.example '), ['https://a.example', 'https://b.example']);
});
