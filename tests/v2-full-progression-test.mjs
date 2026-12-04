#!/usr/bin/env node
/**
 * tests/v2-full-progression-test.mjs — полные Node-тесты Спринтов 3, 4 и 5 (GameState + PlatformSDK).
 */

import assert from 'node:assert/strict';
import { GameStateStore } from '../src/v2/state/GameState.js';
import { PlatformSDK } from '../src/v2/platform/PlatformSDK.js';

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

console.log('=== Проверка Спринтов 3–5: GameState & PlatformSDK (Node) ===');

await test('1. Звёзды 1★–6★, автоконвертация лишних осколков в Звёздную пыль и Лавка пыли', () => {
  const gs = new GameStateStore();
  gs.init({ id: 'u1', nickname: 'Тест', isGuest: true }, { reset: true });
  gs.completeRescueBadger();
  // Базовые пороги из config/balance.config.json: 2★=30, 3★=60, 4★=120, 5★=200, 6★=350 (всего 760) + 10 лишних
  gs.addFamiliarShards('fam_badger', 770);
  for (let s = 2; s <= 6; s++) {
    const r = gs.promoteFamiliarStar('fam_badger');
    assert.equal(r.ok, true);
    assert.equal(r.stars, s);
  }
  assert.equal(gs.data.units.fam_badger.stars, 6);
  // 10 лишних осколков базового фамильяра * 5 = 50 Звёздной пыли
  assert.equal(gs.data.starDust, 50);
  // Добавление ещё 40 осколков сразу конвертируется -> +200 пыли = 250 пыли
  const conv = gs.addFamiliarShards('fam_badger', 40);
  assert.equal(conv.dustGained, 200);
  assert.equal(gs.data.starDust, 250);
  // Покупка Эпического амулета за 250 пыли
  const buy = gs.buyStarDustItem('amulet_epic_box');
  assert.equal(buy.ok, true);
  assert.equal(gs.data.starDust, 0);
  assert.equal(gs.data.amulets.length, 1);
  assert.equal(gs.data.amulets[0].rarity, 'epic');
});

await test('2. 6 Амулетов: прокачка 1–20 и сохранение уровня при повышении редкости', () => {
  const gs = new GameStateStore();
  gs.init({ id: 'u2', nickname: 'Тест', isGuest: true }, { reset: true });
  gs.data.coins = 5000;
  gs.addItem('amber_resin', 50);
  gs.addItem('rune_dust', 50);

  gs.grantAmulet('amu_ember', 'common');
  assert.equal(gs.upgradeAmulet('amu_ember').ok, true);
  assert.equal(gs.upgradeAmulet('amu_ember').ok, true);
  assert.equal(gs.data.amulets.find((a) => a.id === 'amu_ember').level, 3);

  // Апгрейд редкости common -> legendary обязан сохранить Ур. 3!
  gs.grantAmulet('amu_ember', 'legendary');
  const a = gs.data.amulets.find((x) => x.id === 'amu_ember');
  assert.equal(a.rarity, 'legendary');
  assert.equal(a.level, 3);
});

await test('3. Очередь варки Котла (1–3 слота), ускорение VIP и мгновенная варка VIP 10', () => {
  const gs = new GameStateStore();
  gs.init({ id: 'u3', nickname: 'Тест', isGuest: true }, { reset: true });
  gs.data.coins = 1000;
  gs.addItem('lunar_herb', 20);
  gs.addItem('glow_mushroom', 20);

  const b1 = gs.brewPotion('pot_smoke');
  assert.equal(b1.ok, true);
  assert.equal(b1.queued, true);
  assert.equal(b1.brewSec, 60);
  // 2-й слот занят без подписки / VIP 5
  const b2 = gs.brewPotion('pot_smoke');
  assert.equal(b2.ok, false);
  assert.equal(b2.reason, 'queue_full');

  // Забираем после завершения таймера
  const claimEarly = gs.claimBrewJob(b1.job.id, b1.job.startedAt + 1000);
  assert.equal(claimEarly.ok, false);
  const claimDone = gs.claimBrewJob(b1.job.id, b1.job.completesAt + 1000);
  assert.equal(claimDone.ok, true);

  // Покупаем подписку -> 2 слота; затем доходим до VIP 10 -> мгновенная варка боевых зелий
  gs.purchaseSku('sku_sub_cottage');
  assert.equal(gs.maxCauldronSlots, 2);
  gs.purchaseSku('sku_race_xl'); // 19990
  gs.purchaseSku('sku_race_xl'); // 39980
  gs.purchaseSku('sku_race_xl'); // 59970 (3/wk cap!)
  assert.equal(gs.purchaseSku('sku_race_xl').reason, 'weekly_limit');
  gs.purchaseSku('sku_gems_5'); // +19990 = 79960
  gs.purchaseSku('sku_gems_3'); // +4990 = 84950
  gs.purchaseSku('sku_starter'); // +299 = 85249 -> VIP 10!
  assert.equal(gs.data.archmageLevel, 10);
  assert.equal(gs.maxCauldronSlots, 3);
  const bInstant = gs.brewPotion('pot_smoke');
  assert.equal(bInstant.ok, true);
  assert.equal(bInstant.instant, true);
});

await test('4. Лунный (1-й Спорик + ×10 гарант) и Звёздный Алтари (гарант 50 + триггер <=5)', () => {
  const gs = new GameStateStore();
  gs.init({ id: 'u4', nickname: 'Тест', isGuest: true }, { reset: true });
  gs.data.sapphires = 50000;

  const first = gs.summonAltar('lunar', 1);
  assert.equal(first.ok, true);
  assert.equal(first.drops[0].unitId, 'fam_hedgehog');
  assert.equal(gs.data.units.fam_hedgehog.unlocked, true);

  const tenLunar = gs.summonAltar('lunar', 10);
  assert.equal(tenLunar.ok, true);
  assert.equal(tenLunar.drops.length, 10);
  assert.ok(tenLunar.drops.some((d) => d.kind === 'familiar'), '10-pull Лунного обязан выдать полного фамильяра');

  // Звёздный Алтарь: 5×10 бросков гарантируют минимум 1 Мифического Пепельного Волка
  let gotMythic = false;
  let pityTriggered = false;
  for (let i = 0; i < 5; i++) {
    const r = gs.summonAltar('star', 10);
    assert.equal(r.ok, true);
    if (r.drops.some((d) => d.kind === 'mythic_full')) gotMythic = true;
    if (gs.data.shop.activeOffers.pity) pityTriggered = true;
  }
  assert.equal(gotMythic, true, 'На 50 бросках Звёздного Алтаря обязан выпасть Мифический');
  assert.equal(gs.data.units.fam_ash_wolf.unlocked, true);
  assert.ok(pityTriggered || gotMythic);
});

await test('5. Арена (обмен рангами, 4 рейтинга Гонки, выплата 20:00 МСК) и Пробник Мифического (30/50)', () => {
  const gs = new GameStateStore();
  gs.init({ id: 'u5', nickname: 'Чемпион', isGuest: false }, { reset: true });
  const opps = gs.getArenaOpponents();
  assert.equal(opps.length, 3);
  const target = opps[0]; // rank 15
  const targetRank = target.rankPos;
  const startRank = gs.data.arena.rankPos;
  assert.equal(startRank, 16);

  const res = gs.resolveArenaBattle(target, { victory: true });
  assert.equal(res.ok, true);
  assert.equal(gs.data.arena.rankPos, targetRank);
  assert.equal(target.rankPos, startRank);
  assert.equal(gs.data.arena.battleLog.length, 1);

  const payout = gs.claimDailyArenaPayout();
  assert.equal(payout.ok, true);
  assert.equal(gs.claimDailyArenaPayout().reason, 'already_claimed');

  for (const kind of ['arena', 'tower', 'power', 'altar']) {
    const lb = gs.getLeaderboard(kind);
    assert.equal(lb.length, 16);
    assert.ok(lb.some((r) => r.isMe));
  }

  const trial = gs.claimMythicTrialReward();
  assert.equal(trial.ok, true);
  assert.equal(trial.shards, 30);
  assert.equal(gs.data.units.fam_ash_wolf.shards, 30);
  assert.equal(gs.claimMythicTrialReward().reason, 'already_claimed');
});

await test('6. Магазин: идемпотентность orderId, ×2 первый пакет сапфиров, VIP 12 и недельный сундук', () => {
  const gs = new GameStateStore();
  gs.init({ id: 'u6', nickname: 'Архимаг', isGuest: false }, { reset: true });
  const p1 = gs.purchaseSku('sku_gems_1', { orderId: 'ord_fixed_1' });
  assert.equal(p1.gems, 1000, 'Первый раз Горсть сапфиров даёт ×2 (1000)');
  const dup = gs.purchaseSku('sku_gems_1', { orderId: 'ord_fixed_1' });
  assert.equal(dup.idempotent, true);
  const p2 = gs.purchaseSku('sku_gems_1', { orderId: 'ord_fixed_2' });
  assert.equal(p2.gems, 500, 'Второй раз Горсть сапфиров даёт базу (500)');

  // Проверяем VIP 12 (150 000 ₽)
  for (let i = 0; i < 8; i++) gs.purchaseSku('sku_gems_5');
  assert.equal(gs.data.archmageLevel, 12);
  const wk = gs.claimVipWeeklyMythicChest();
  assert.equal(wk.ok, true);
  assert.equal(wk.shards, 60);
});

await test('7. Поляны 1–4, 12-ч урожай + VIP 1 Сбор всех, Рейды, Мельница (Уговор), Дела и Торговец', () => {
  const gs = new GameStateStore();
  gs.init({ id: 'u7', nickname: 'Следопыт', isGuest: false }, { reset: true });
  gs.purchaseSku('sku_starter'); // VIP 1 -> collectAllGlades!
  assert.equal(gs.vipInfo.collectAllGlades, true);

  // Проходим Поляны 1 -> 2 -> 3 (открывает Лёд + 3-й слот) -> 4 (открывает Вихрь)
  for (let i = 1; i <= 4; i++) {
    gs.applyCombatOutcome({ mode: 'glade', gladeId: `glade_${i}`, guardId: `guard_${i}` }, { victory: true });
  }
  assert.deepEqual(gs.data.worldState.gladesUnlocked, ['glade_1', 'glade_2', 'glade_3', 'glade_4']);
  assert.equal(gs.data.squadFamiliarCap, 4);
  assert.ok(gs.data.unlockedSpells.includes('spell_ice'));
  assert.ok(gs.data.unlockedSpells.includes('spell_whirlwind'));

  // Тайники Полян 1 и 2
  assert.equal(gs.openGladeSecret('glade_1').ok, true);
  assert.equal(gs.openGladeSecret('glade_2').ok, true);
  // Этап 8: тайник Поляны 2 под облаком спор — за Вихрь, без амулета
  assert.ok(gs.itemQty('amber_resin') >= 6);

  // Моральная развилка Старой мельницы: Уговор -> Ночной цвет ×3 в 12-ч урожае
  assert.equal(gs.chooseMillOutcome('pact').ok, true);
  const all = gs.collectAllMasteredGlades();
  assert.equal(all.ok, true);
  assert.equal(all.collected.length, 4);
  assert.equal(gs.itemQty('night_bloom'), 3);

  // Обычный рейд (6⚡) и Босс-рейд (12⚡)
  const enBefore = gs.data.moonEnergy;
  assert.equal(gs.raidGlade('glade_1').ok, true);
  assert.equal(gs.raidGlade('glade_4', { boss: true }).ok, true);
  assert.equal(gs.data.moonEnergy, enBefore - 18);

  // Дело №1 (Огонь) и Дело №2 (Настой Прозрения)
  assert.equal(gs.completeCase('case_hearth_ember').ok, true);
  assert.equal(gs.brewPotion('det_insight').ok, true);
  assert.equal(gs.completeCase('case_invisible_thief').ok, true);

  // Торговец: покупка + обмен 2->1
  gs.data.coins += 2000;
  assert.equal(gs.buyTraderOffer('tr_dust').ok, true);
  assert.equal(gs.buyTraderOffer('tr_dust').reason, 'bought_today');
  gs.addItem('lunar_herb', 4);
  const beforeGlow = gs.itemQty('glow_mushroom');
  assert.equal(gs.exchangeTraderHerb('lunar_herb', 'glow_mushroom').ok, true);
  assert.equal(gs.itemQty('glow_mushroom'), beforeGlow + 1);
});

await test('8. PlatformSDK: инициализация web-direct, привязка никнейма и тест-чекаут', async () => {
  const sdk = new PlatformSDK();
  const initRes = await sdk.init();
  assert.equal(initRes.adapter, 'web-direct');
  const u = await sdk.authGuestOrPlatform();
  assert.ok(u.id.startsWith('guest_'));
  const linked = await sdk.linkAccount('Маг Элдар');
  assert.equal(linked.ok, true);
  assert.equal(sdk.user.nickname, 'Маг Элдар');
  const pay = await sdk.purchase('sku_starter', 299);
  assert.equal(pay.ok, true);
  assert.ok(pay.orderId.startsWith('ord_'));
});

console.log(`\n✓ Все Node-тесты Спринтов 3–5 пройдены (${passed} групп)!`);
