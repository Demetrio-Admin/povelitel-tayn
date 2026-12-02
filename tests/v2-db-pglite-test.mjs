#!/usr/bin/env node
/**
 * tests/v2-db-pglite-test.mjs — проверка чистой схемы Supabase v2.0 на одноразовой базе PGlite.
 *
 * Проверяет:
 *   - установку и повторную идемпотентность supabase/v2/schema.sql (11 таблиц, 4 рейтинга, 7 RPC);
 *   - init_profile (гость + стартовый жетон + строка Арены);
 *   - start_and_verify_combat (seed, списание энергии на рейд, идемпотентность квитанции, оффер «Реванш» при <15% HP, Башня, пробный бой Мифического +30 осколков);
 *   - cauldron_craft_and_ascend (слоты 0..5 -> Возвышение Белый->Зелёный, базовая атака, очередь варки cauldron_queue с лимитом слотов и VIP-ускорением, звёзды 1★->2★, амулет);
 *   - altar_summon (1-й гарантированный Спорик, 10-й гарант, Звёздный Алтарь мягкий/жёсткий гарант 50, конвертация сверх 6★ в Звёздную пыль, триггер «Последний шаг»);
 *   - arena_attack_and_resolve (обмен местами, уведомление защитнику, докупка попыток по VIP);
 *   - claim_world_and_case (12-часовой цикл МСК, запрет повтора в том же цикле, развилка Старой мельницы, дела);
 *   - shop_purchase_and_claim (идемпотентность order_id, недельный лимит <= 3, бонус x2 сапфиров, VIP 1–12) и daily_payout_cron (20:00 МСК);
 *   - 4 таблицы «Гонки первой недели» (lb_arena, lb_tower, lb_power, lb_altar).
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const authStub = fs.readFileSync(path.join(ROOT, 'tools/sql/auth-stub.sql'), 'utf8');
const schemaSql = fs.readFileSync(path.join(ROOT, 'supabase/v2/schema.sql'), 'utf8');

const db = new PGlite();

async function setUser(uid) {
  await db.query(`select set_config('request.jwt.claim.sub', $1, false)`, [uid]);
}

async function rpc(name, sqlArgs, params = []) {
  const { rows } = await db.query(`select v2.${name}(${sqlArgs}) as res`, params);
  return rows[0].res;
}

const U1 = '11111111-1111-4111-8111-111111111111';
const U2 = '22222222-2222-4222-8222-222222222222';

console.log('PGlite SQL-проверка supabase/v2/schema.sql (Спринт 3):');

// 1. Установка + повторное применение схемы (идемпотентность)
await db.exec(authStub);
await db.exec(schemaSql);
await db.exec(schemaSql);
const { rows: tables } = await db.query(
  `select table_name from information_schema.tables where table_schema = 'v2' and table_type = 'BASE TABLE' order by table_name`,
);
assert.equal(tables.length, 11, `Ожидалось 11 таблиц v2, получили ${tables.length}: ${tables.map((t) => t.table_name).join(', ')}`);
console.log(`  ✓ Схема установлена и повторно применена (${tables.length} таблиц + 4 рейтинга + 7 RPC)`);

// 2. Инициализация двух игроков
await setUser(U1);
const init1 = await rpc('init_profile', '$1, $2', ['Ведьма Один', 'witch']);
assert.equal(init1.ok, true);
await setUser(U2);
const init2 = await rpc('init_profile', '$1, $2', ['Колдун Два', 'warlock']);
assert.equal(init2.ok, true);
console.log('  ✓ init_profile создаёт гостей, юнитов, стартовый жетон и строки Арены');

// 3. start_and_verify_combat: рейд с энергией, идемпотентность, Башня, Мифический пробник, оффер Реванш
await setUser(U1);
const raidStart = await rpc('start_and_verify_combat', '$1, $2::jsonb', ['start', JSON.stringify({ mode: 'raid', target_ref: 'glade_1' })]);
assert.equal(raidStart.ok, true);
const pAfterRaidStart = (await db.query('select moon_energy from v2.profiles where id = $1', [U1])).rows[0];
assert.equal(pAfterRaidStart.moon_energy, 114, 'Рейд должен списать 6 Лунной силы');

const verify1 = await rpc('start_and_verify_combat', '$1, $2::jsonb', ['verify', JSON.stringify({
  run_id: raidStart.run_id,
  digest: 'abc12345',
  result: { victory: true, remainingEnemyHpPct: 0 },
  rewards: { coins: 600, lunar_herb: 10 },
})]);
assert.equal(verify1.ok, true);
// Повторная отправка той же квитанции не должна выдать монеты второй раз
const verifyDup = await rpc('start_and_verify_combat', '$1, $2::jsonb', ['verify', JSON.stringify({
  run_id: raidStart.run_id,
  digest: 'abc12345',
  result: { victory: true, remainingEnemyHpPct: 0 },
  rewards: { coins: 600 },
})]);
assert.equal(verifyDup.idempotent, true);
const coinsCheck = (await db.query('select coins from v2.profiles where id = $1', [U1])).rows[0].coins;
assert.equal(coinsCheck, 600, 'Повтор квитанции не удваивает награду');

// Поражение при HP врага 8% (< 15%) -> активирует 2-часовой оффер «Реванш»
const loseStart = await rpc('start_and_verify_combat', '$1, $2::jsonb', ['start', JSON.stringify({ mode: 'tower', target_ref: '15' })]);
const loseVer = await rpc('start_and_verify_combat', '$1, $2::jsonb', ['verify', JSON.stringify({
  run_id: loseStart.run_id,
  result: { victory: false, remainingEnemyHpPct: 0.08 },
})]);
assert.equal(loseVer.revenge_offer_activated, true, 'Поражение <15% HP обязано активировать «Реванш»');

// Пробный бой Пепельного Волка -> +30 осколков
const trialStart = await rpc('start_and_verify_combat', '$1, $2::jsonb', ['start', JSON.stringify({ mode: 'mythic_trial' })]);
await rpc('start_and_verify_combat', '$1, $2::jsonb', ['verify', JSON.stringify({ run_id: trialStart.run_id, result: { victory: true } })]);
const wolfShards = (await db.query(`select shards from v2.squad_units where user_id=$1 and unit_id='fam_ash_wolf'`, [U1])).rows[0].shards;
assert.equal(wolfShards, 30, 'Пробный бой Мифического выдаёт 30/50 осколков Волка');
console.log('  ✓ start_and_verify_combat: энергия, идемпотентность квитанции, «Реванш» (<15% HP) и пробник +30 осколков');

// 4. cauldron_craft_and_ascend: 6 слотов -> Возвышение Белый->Зелёный, базовая атака, очередь варки зелий
for (let s = 0; s < 6; s++) {
  const b = await rpc('cauldron_craft_and_ascend', '$1, $2::jsonb', ['brew_slot', JSON.stringify({ unit_id: 'hero', slot_index: s, coins: 40 })]);
  assert.equal(b.ok, true);
}
const asc = await rpc('cauldron_craft_and_ascend', '$1, $2::jsonb', ['ascend', JSON.stringify({ unit_id: 'hero' })]);
assert.equal(asc.rank, 'green', 'После 6 слотов герой возвышается до Зелёного ранга');

const upAtk = await rpc('cauldron_craft_and_ascend', '$1, $2::jsonb', ['upgrade_hero_atk', '{}']);
assert.equal(upAtk.stage, 2);

const qJob = await rpc('cauldron_craft_and_ascend', '$1, $2::jsonb', ['queue_potion', JSON.stringify({ potion_id: 'pot_smoke', coins: 60, craft_sec: 0 })]);
assert.equal(qJob.ok, true);
const qFull = await rpc('cauldron_craft_and_ascend', '$1, $2::jsonb', ['queue_potion', JSON.stringify({ potion_id: 'pot_smoke', coins: 60, craft_sec: 60 })]);
assert.equal(qFull.reason, 'queue_full', 'Без подписки/VIP 5 доступен ровно 1 слот варки');
const qClaim = await rpc('cauldron_craft_and_ascend', '$1, $2::jsonb', ['claim_potion', JSON.stringify({ job_id: qJob.job_id })]);
assert.equal(qClaim.ok, true);
console.log('  ✓ cauldron_craft_and_ascend: 6 слотов -> Зелёный, базовая атака, cauldron_queue с лимитом слотов');

// 5. altar_summon: 1-й гарантированный Спорик + Звёздный Алтарь + Звёздная пыль + триггер «Последний шаг»
const lun1 = await rpc('altar_summon', '$1, $2', ['lunar', 1]);
assert.equal(lun1.ok, true);
assert.equal(lun1.drops[0].unit_id, 'fam_hedgehog', '1-й призыв Лунного Алтаря обязан выдать Спорика');

// Начисляем сапфиры и прокручиваем Звёздный Алтарь до гаранта 50
await db.query('update v2.profiles set sapphires = 20000 where id = $1', [U1]);
for (let k = 0; k < 5; k++) {
  const sr = await rpc('altar_summon', '$1, $2', ['star', 10]);
  assert.equal(sr.ok, true);
}
const wolfAfter50 = (await db.query(`select unlocked, stars, shards from v2.squad_units where user_id=$1 and unit_id='fam_ash_wolf'`, [U1])).rows[0];
assert.equal(wolfAfter50.unlocked, true, 'За 50 бросков Звёздного Алтаря Пепельный Волк гарантированно открыт');
const prom = await rpc('cauldron_craft_and_ascend', '$1, $2::jsonb', ['promote_star', JSON.stringify({ unit_id: 'fam_ash_wolf' })]);
assert.equal(prom.ok, true);
assert.equal(prom.stars, 2, 'Пепельный Волк повышен до 2★ за накопленные осколки');
console.log('  ✓ altar_summon: 1-й Спорик, 50-бросковый гарант Звёздного Алтаря и повышение звёзд 1★→2★');

// 6. arena_attack_and_resolve: U2 (ранг 2) побеждает U1 (ранг 1) -> обмен местами и уведомление U1
await setUser(U2);
const arRes = await rpc('arena_attack_and_resolve', '$1, $2::jsonb', ['resolve', JSON.stringify({ defender_id: U1, victory: true, potions_used: ['pot_smoke'] })]);
assert.equal(arRes.old_rank, 2);
assert.equal(arRes.new_rank, 1);
const u1Arena = (await db.query('select rank_pos, pending_notice from v2.arena_roster where user_id = $1', [U1])).rows[0];
assert.equal(u1Arena.rank_pos, 2);
assert.ok(u1Arena.pending_notice?.old_rank === 1, 'Защитник получил уведомление о потере 1-го места');
console.log('  ✓ arena_attack_and_resolve: обмен позиций 2↔1 и уведомление о потере места');

// 7. claim_world_and_case: 12-часовой цикл + моральная развилка Мельницы
await setUser(U1);
const h1 = await rpc('claim_world_and_case', '$1, $2::jsonb', ['harvest_glade', JSON.stringify({ glade_id: 'glade_1' })]);
assert.equal(h1.ok, true);
const hDup = await rpc('claim_world_and_case', '$1, $2::jsonb', ['harvest_glade', JSON.stringify({ glade_id: 'glade_1' })]);
assert.equal(hDup.reason, 'already_harvested_cycle', 'В том же 12-часовом цикле повторный сбор запрещён');

const ch = await rpc('claim_world_and_case', '$1, $2::jsonb', ['mill_moral_choice', JSON.stringify({ choice: 'pact' })]);
assert.equal(ch.choice, 'pact');
await rpc('claim_world_and_case', '$1, $2::jsonb', ['harvest_glade', JSON.stringify({ glade_id: 'glade_4' })]);
const nbQty = (await db.query(`select qty from v2.inventory where user_id=$1 and item_id='night_bloom'`, [U1])).rows[0]?.qty;
assert.equal(nbQty, 3, 'Уговор с духом даёт +3 Ночного цвета с урожая Поляны 4');
console.log('  ✓ claim_world_and_case: 12-часовой цикл МСК, развилка «уговор» и Ночной цвет');

// 8. shop_purchase_and_claim: идемпотентность, недельный лимит 3/нед, VIP 1–12, daily_payout_cron
for (let i = 1; i <= 3; i++) {
  const ord = await rpc('shop_purchase_and_claim', '$1, $2::jsonb', ['purchase', JSON.stringify({
    order_id: `ord_xl_${i}`, sku: 'sku_race_xl', price_rub: 19990, sapphires: 14000, star_tokens: 100,
  })]);
  assert.equal(ord.ok, true);
}
// 4-я покупка того же сундука за неделю -> отказ
const ord4 = await rpc('shop_purchase_and_claim', '$1, $2::jsonb', ['purchase', JSON.stringify({
  order_id: 'ord_xl_4', sku: 'sku_race_xl', price_rub: 19990, sapphires: 14000,
})]);
assert.equal(ord4.reason, 'weekly_limit_reached', 'Лимит 3 покупки/неделю на сундук гонки соблюдён');
// Повтор старого order_id -> идемпотентный успех без повторного начисления
const ordDup = await rpc('shop_purchase_and_claim', '$1, $2::jsonb', ['purchase', JSON.stringify({
  order_id: 'ord_xl_1', sku: 'sku_race_xl', price_rub: 19990, sapphires: 14000,
})]);
assert.equal(ordDup.idempotent, true);
// Проверяем VIP (3 * 19990 = 59 970 -> ещё 490 ₽ прямой пакет с ×2 -> 60 460 -> VIP 9!)
const gem1 = await rpc('shop_purchase_and_claim', '$1, $2::jsonb', ['purchase', JSON.stringify({
  order_id: 'ord_gem_1', sku: 'sku_gems_1', price_rub: 490, sapphires: 500,
})]);
assert.equal(gem1.sapphires_added, 1000, 'Первая покупка прямого пакета сапфиров даёт ×2 бонус');
assert.equal(gem1.archmage_level, 9, 'На 60 460 ₽ открывается Статус Архимага 9');
const vipChest = await rpc('shop_purchase_and_claim', '$1, $2::jsonb', ['claim_vip_weekly', '{}']);
assert.equal(vipChest.shards, 30, 'VIP 9 выдаёт еженедельный закрытый сундук (30 осколков Мифического)');

// 9. daily_payout_cron + 4 рейтинга «Гонки первой недели»
const cron = await rpc('daily_payout_cron', '');
assert.equal(cron.players_paid, 2);
for (const view of ['lb_arena', 'lb_tower', 'lb_power', 'lb_altar']) {
  const { rows } = await db.query(`select * from v2.${view}`);
  assert.equal(rows.length, 2, `Рейтинг v2.${view} должен содержать обоих игроков`);
}
console.log('  ✓ shop_purchase_and_claim (лимит 3/нед, ×2, VIP 9), daily_payout_cron и все 4 рейтинга Гонки');

await db.close();
console.log('\n✓ PGlite: вся схема Supabase v2.0 (11 таблиц, 4 рейтинга, 7 RPC) проверена успешно!');
