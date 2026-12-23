// node --test tests/economy-wilds-test.mjs
// Дальняя чаща живёт в общем журнале: старые сохранения не меняются, сервер
// повторяет вылазку по тем же правилам, а придуманные находки отклоняет.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync, readdirSync } from 'node:fs';
import { initialState, reduce, replayLedger, loadState, OPENING, LEDGER_VERSION } from '../src/economy/state.js';
import { verifyProgress, PROGRESS_LIMITS } from '../src/economy-online/progressRules.js';
import { freeBoard, freeRecipes } from '../src/economy/freeEconomy.js';
import * as W from '../src/economy/wilds.js';

const epoch = Date.UTC(2026, 11, 18, 8), DAY = 86400000;
const gather = id => ({ type: 'GATHER', id }), cast = (spell, target) => ({ type: 'CAST', spell, target });
function run(s, ...events) {
  for (const a of events) {
    const r = reduce(s, typeof a === 'string' ? { type: a } : a);
    assert.ok(r.ok, JSON.stringify(a) + ' @' + s.stage + ': ' + r.message);
    s = r.state;
  }
  return s;
}
const refuse = (s, ...events) => events.forEach(a => assert.equal(reduce(s, a).ok, false, 'Прошло лишнее: ' + JSON.stringify(a)));
function rescued(at = epoch) {
  let s = run(initialState(at), { type: 'SELECT', hero: 'witch' }, { type: 'INTRO', step: OPENING }, { type: 'CLEAN', id: 'rubbish' }, gather('wood1'),
    { type: 'REPAIR', target: 'hearth' }, cast('fire', 'hearth'), { type: 'REPAIR', target: 'cauldron' }, gather('herb1'), cast('telekinesis', 'log'),
    gather('mushroom1'), { type: 'ADD', item: 'herb' }, { type: 'ADD', item: 'mushroom' }, 'BREW');
  s = run(s, { type: 'COLLECT', now: s.brewing.readyAt }, 'HEAL', { type: 'FREE_START', id: 'trial7' }, 'EXPANSION_START');
  return s;
}
// Первый заказ с доски: настой уже сварен и продан.
function neighbour(at = epoch) {
  let s = rescued(at);
  for (let i = 0; i < 400 && !s.orders; i++) {
    const go = a => { const r = reduce(s, a); if (r.ok) s = r.state; return r.ok; };
    for (const id of ['herb1', 'herb2', 'herb3', 'mushroom1', 'mushroom2', 'mushroom3']) go(gather(id));
    if (s.brewing && s.brewing.readyAt <= s.now) go({ type: 'COLLECT', orderId: s.brewing.orderId });
    if (!s.brewing) go({ type: 'FREE_BREW', kind: 'P' });
    const j = freeBoard(s).find(q => q.kind === 'P');
    if (j && !j.accepted) go({ type: 'FREE_ACCEPT', orderId: j.id });
    if (j) go({ type: 'FREE_SELL', orderId: j.id, target: j.target });
    s = run(s, { type: 'TICK', now: s.now + 15000 });
  }
  assert.ok(s.orders, 'заказ сдан');
  return s;
}
const start = neighbour();
const enter = (s, extra = {}) => run(s, { type: 'WILD_START', id: 'robin', step: '0', ...extra });
/** Собирает всё и идёт по самой лёгкой посильной дороге. */
function walk(s, until = 60) {
  while (s.wilds.run && s.wilds.run.n < until) {
    const r = s.wilds.run, glade = W.wildGlade(s);
    let acts = '', v = W.playGlade(s, '', glade);
    const add = x => { const next = W.playGlade(s, acts + x, glade); if (next) { acts += x; v = next; } return !!next; };
    for (const t of glade.things) if (['bush', 'reward'].includes(t.type)) assert.ok(add(t.id.toString(36)));
    const gate = glade.camp ? glade.exits[0] : glade.exits.map(e => ({ e, o: W.wildOdds(s, v, e) })).filter(q => q.o.can).sort((a, b) => a.o.cost - b.o.cost)[0]?.e;
    if (!gate) break;
    if (gate.kind) assert.ok(add(gate.slot));
    s = run(s, { type: 'WILD_GLADE', id: acts, step: String(r.n), choice: gate.slot, now: s.now + 20000 });
  }
  return s;
}
const home = (s, acts = '') => run(s, { type: 'WILD_HOME', id: acts, step: String(s.wilds.run.n) });

test('сохранения до чащи повторяются без изменений и не получают нового поля', () => {
  for (const file of readdirSync(new URL('./fixtures/', import.meta.url)).filter(f => /^economy-(estate|forest|owl|road)/.test(f))) {
    const save = JSON.parse(readFileSync(new URL('./fixtures/' + file, import.meta.url), 'utf8'));
    const s = replayLedger(save);
    assert.ok(s, file);
    assert.equal('wilds' in s, false, file);
    assert.ok(W.heroPower(s) > 100, file);
  }
  assert.equal(LEDGER_VERSION, 1);
});

test('вход открывается первым сданным заказом', () => {
  const s = rescued();
  assert.ok(W.wildsLock(s));
  refuse(s, { type: 'WILD_START', id: 'robin', step: '0' });
  assert.equal(W.wildsLock(start), '');
});

test('сервер повторяет вылазку и получает то же самое', () => {
  let s = walk(enter(start), 9);
  const mid = s;
  s = home(s);
  assert.equal(s.wilds.run, null);
  assert.ok(s.wilds.best >= 5);
  for (const state of [mid, s]) {
    const end = state.history.at(-1).now, half = Math.floor(state.history.length / 2);
    const first = verifyProgress({ stored: null, request: { from: 0, events: state.history.slice(0, half) }, serverNow: end });
    assert.ok(first.ok, first.code);
    const stored = { history: first.history, committedAt: end, importUntil: end + PROGRESS_LIMITS.importMs };
    const result = verifyProgress({ stored, request: { from: half, events: state.history.slice(half) }, serverNow: end });
    assert.ok(result.ok, result.code + ' @' + result.at);
    assert.deepEqual(result.state.wilds, state.wilds);
    assert.deepEqual([result.state.coins, result.state.xp, result.state.sapphires, result.state.inventory], [state.coins, state.xp, state.sapphires, state.inventory]);
  }
  const values = new Map([['x', JSON.stringify({ version: s.version, now: s.now, history: s.history })]]);
  assert.deepEqual(loadState({ getItem: () => values.get('x') }, s.now).wilds, s.wilds);
});

test('придуманные находки, чужие тропы и повторы отклоняются', () => {
  const s = enter(start), n = '1', glade = W.wildGlade(s), bush = glade.things.find(t => t.type === 'bush').id.toString(36), gate = glade.exits[0].slot;
  const go = (id, choice = gate, step = n) => ({ type: 'WILD_GLADE', id, choice, step });
  refuse(s, go(''), go(bush + bush + gate), go('z' + gate), go(gate, 'E'), go(gate, gate, '2'), go(gate + gate), go('+' + gate), go(gate, 'W'), go(gate + ' '),
    { type: 'WILD_START', id: 'robin', step: '0' }, { type: 'WILD_GEAR', id: 'hat' }, { type: 'WILD_LOOT', id: 'robin' }, { type: 'WILD_HOME', id: bush + bush, step: n }, { type: 'WILD_HOME', id: '', step: '4' });
  refuse(start, go(gate), { type: 'WILD_HOME', id: '', step: n }, { type: 'WILD_START', id: 'owl', step: '0' }, { type: 'WILD_START', id: 'robin,robin', step: '0' },
    { type: 'WILD_START', id: '', step: '0' }, { type: 'WILD_START', id: 'robin', step: '5' }, { type: 'WILD_START', id: 'robin', step: '-5' },
    { type: 'WILD_START', id: 'robin', step: '0', choice: 'sapphire' }, { type: 'WILD_GEAR', id: 'constructor' }, { type: 'WILD_STAR', id: 'robin' },
    { type: 'WILD_CHARM', id: 'robin', choice: '9' }, { type: 'WILD_CHARM', id: 'dragon', choice: '0' });
  const forged = [...s.history, { type: 'WILD_GLADE', id: bush + bush + gate, choice: gate, step: n, now: s.now, rules: 'walk1' }];
  assert.equal(verifyProgress({ stored: null, request: { from: 0, events: forged }, serverNow: s.now }).code, 'invalid_progress');
  const free = run(s, go(bush + gate));
  assert.equal(free.wilds.run.n, 2);
  refuse(free, go(bush + gate));
});

test('привал сохраняет находки, ранний поворот оставляет половину', () => {
  const atCamp = walk(enter(start), 5);
  assert.equal(atCamp.wilds.run.n, 5);
  assert.ok(W.lootEmpty(atCamp.wilds.run.loot));
  const { safe } = atCamp.wilds.run, bank = home(atCamp);
  for (const [id, n] of Object.entries(safe.items)) assert.equal((bank.inventory[id] || 0) + (bank.free.expansion.storage?.overflow?.[id] || 0) - (atCamp.inventory[id] || 0), n, id);
  assert.equal(bank.coins - atCamp.coins, safe.coins);
  const early = walk(enter(start), 3), { loot } = early.wilds.run, back = home(early);
  for (const [id, n] of Object.entries(loot.items)) assert.equal((back.inventory[id] || 0) - (early.inventory[id] || 0), Math.ceil(n / 2), id);
  assert.deepEqual(run(bank, { type: 'WILD_START', id: 'robin', step: '5' }).wilds.run.n, 6);
});

test('на каждой поляне есть дорога для знакомой магии, а незнакомая ведёт к лучшему', () => {
  const base = enter(start);
  let teased = 0;
  for (let seed = 1; seed < 400; seed++) for (const n of [1, 3, 6, 9, 12, 17, 23]) {
    const s = { ...base, wilds: { ...base.wilds, runs: 3, run: { ...base.wilds.run, seed: seed * 7919, n } } }, g = W.wildGlade(s);
    const known = g.exits.filter(e => s.magic[W.KINDS[e.kind].school]);
    assert.ok(known.length, seed + '/' + n);
    teased += g.exits.length - known.length;
    assert.equal(new Set(g.exits.map(e => e.slot)).size, g.exits.length);
    assert.ok(g.things.length < 36);
    assert.deepEqual(W.wildGlade(s), g);
  }
  assert.ok(teased > 100);
});

test('осколки и сундуки дают три вылазки в сутки, лишние стоят сапфиров', () => {
  let s = start;
  for (let i = 0; i < 3; i++) s = home(enter(s));
  assert.equal(W.richLeft(s).left, 0);
  assert.equal(enter(s).wilds.run.rich, false);
  refuse({ ...s, sapphires: 3 }, { type: 'WILD_START', id: 'robin', step: '0', choice: 'sapphire' });
  let paid = { ...s, sapphires: 500 };
  for (let i = 0; i < W.EXTRA_RUNS; i++) paid = home(enter(paid, { choice: 'sapphire' }));
  assert.equal(500 - paid.sapphires, 15 + 25 + 35);
  refuse(paid, { type: 'WILD_START', id: 'robin', step: '0', choice: 'sapphire' });
  const next = run(s, { type: 'TICK', now: s.now + DAY });
  assert.equal(W.richLeft(next).left, 3);
  for (let i = 0; i < 40; i++) {
    const poor = enter({ ...s, wilds: { ...s.wilds, runs: 10 + i } }), g = W.wildGlade(poor);
    for (const gift of [...g.exits.map(e => e.reward), ...g.things.map(t => t.gift)].filter(Boolean)) assert.ok(['items', 'mana', 'treats', 'errand'].includes(gift.type), gift.type);
  }
});

test('светящийся гриб из чащи открывает рецепт и заказы на него', () => {
  const lantern = s => freeRecipes(s).find(r => r.kind === 'F');
  assert.ok(!lantern(start).unlocked && lantern(start).reason);
  const s = enter(start), r = s.wilds.run;
  const found = home({ ...s, wilds: { ...s.wilds, run: { ...r, n: 5, safe: { coins: 0, items: { rare: 2, resin: 3, dust: 2 }, shards: {} } } } });
  assert.equal(found.wilds.known.rare, true);
  assert.equal(found.trailOpen, start.trailOpen, 'валун на тропе остаётся на месте');
  assert.ok(run(found, { type: 'FREE_BREW', kind: 'F' }).brewing);
});

test('дома Сила растёт за монеты и находки, но не выше дома', () => {
  const rich = { ...start, coins: 1000, treats: 50, inventory: { ...start.inventory, resin: 20, herb: 20, mushroom: 20, dust: 20 } };
  const s = run(rich, { type: 'WILD_GEAR', id: 'staff' });
  assert.equal(W.heroPower(s) - W.heroPower(rich), W.gearPower('staff', 2));
  assert.equal(rich.coins - s.coins, W.gearCost('staff', 1).coins);
  refuse(s, { type: 'WILD_GEAR', id: 'staff' });
  const star = run({ ...s, wilds: { ...s.wilds, fams: { robin: { ...W.wildFam(s, 'robin'), shards: 11 } } } }, { type: 'WILD_STAR', id: 'robin' });
  assert.deepEqual([star.wilds.fams.robin.stars, star.wilds.fams.robin.shards], [2, 1]);
  const feed = step => ({ type: 'WILD_FEED', id: 'robin', step: String(step) });
  refuse(s, feed(1), feed(3), { ...feed(2), id: 'owl' });
  const fed = run(s, feed(2), feed(3));
  assert.equal(fed.treats, 50 - W.feedCost(1) - W.feedCost(2));
  assert.equal(W.famCap(fed), 3);
  refuse(fed, feed(4));
  assert.ok(W.famPower(fed, 'robin') > W.famPower(s, 'robin'));
});

test('находки, что не поместились в сумку, тоже идут в дело', () => {
  const e = start.free.expansion, box = { ...e.storage, overflow: { resin: 9 } };
  const s = { ...start, coins: 100, inventory: { ...start.inventory, resin: 1 }, free: { ...start.free, expansion: { ...e, storage: box } } };
  const done = run(s, { type: 'WILD_GEAR', id: 'staff' }), need = W.gearCost('staff', 1).qty;
  assert.equal(done.inventory.resin, 0);
  assert.equal(done.free.expansion.storage.overflow.resin, 10 - need);
  refuse({ ...s, free: start.free }, { type: 'WILD_GEAR', id: 'staff' });
});

test('новый ранг ждёт своей глубины', () => {
  const herbs = Object.fromEntries(['mushroom', 'resin', 'herb', 'dust', 'rare', 'frost'].map(id => [id, 60]));
  let s = { ...start, inventory: { ...start.inventory, ...herbs } };
  for (let i = 0; i < 6; i++) s = run(s, { type: 'WILD_CHARM', id: 'robin', choice: String(i) });
  assert.deepEqual([s.wilds.fams.robin.rank, s.wilds.fams.robin.charms], [1, [0, 0, 0, 0, 0, 0]]);
  refuse(s, { type: 'WILD_CHARM', id: 'robin', choice: '0' });
  run({ ...s, wilds: { ...s.wilds, best: 8 } }, { type: 'WILD_CHARM', id: 'robin', choice: '0' });
});

const at = (n, patch = {}, team = ['robin']) => { const s = enter(start); return { ...s, wilds: { ...s.wilds, runs: 9, run: { ...s.wilds.run, n, team, mana: 12, ...patch } } }; };
test('у каждого пояса своё правило, после 25-й поляны их два', () => {
  assert.deepEqual([1, 6, 11, 16, 21].map(W.rulesAt), [['double'], ['veil'], ['tide'], ['cold'], ['mirror']]);
  for (let n = 26; n < 400; n++) assert.equal(new Set(W.rulesAt(n)).size, 2, n);
  let seen = 0, mirrors = 0;
  for (let seed = 1; seed < 80; seed++) {
    // Опушка: первый куст вдвое.
    let s = at(2, { seed: seed * 7919 }), g = W.wildGlade(s);
    const [a, b] = g.things.filter(t => t.type === 'bush'), id = t => t.id.toString(36);
    assert.equal(W.playGlade(s, id(a), g).last.gift.qty, a.qty * 2);
    assert.equal(W.playGlade(s, id(a) + id(b), g).last.gift.qty, b.qty);
    // Лунная чаща: спрятанную дорогу видит только сова.
    s = at(7, { seed: seed * 7919 }); g = W.wildGlade(s);
    const owl = W.wildGlade(at(7, { seed: seed * 7919 }, ['robin', 'owl']));
    if (g.veiled) { seen++; assert.ok(owl.exits.some(e => e.veil)); assert.equal(new Set(owl.exits.map(e => e.slot)).size, owl.exits.length); }
    // Затонувший бор: четыре дела и не больше.
    s = at(12, { seed: seed * 7919 }); g = W.wildGlade(s);
    const deeds = g.things.filter(t => t.type === 'bush' || t.type === 'wisp').map(id);
    if (deeds.length > W.TIDE) { assert.ok(W.playGlade(s, deeds.slice(0, W.TIDE).join(''), g)); assert.equal(W.playGlade(s, deeds.join(''), g), null); }
    // Стеклянная роща: за отражением пусто.
    s = at(22, { seed: seed * 7919 }); g = W.wildGlade(s);
    const fake = g.exits.find(e => e.fake);
    if (fake) { mirrors++; assert.equal(g.exits.filter(e => e.mirror).length, 2); assert.ok(g.exits.some(e => e.mirror && !e.fake && JSON.stringify(e.reward) === JSON.stringify(fake.reward))); }
  }
  assert.ok(seen > 10 && mirrors > 10, seen + ' ' + mirrors);
});

test('мороз забирает чару, огонь и тоник согревают', () => {
  let cold = 0, warm = 0;
  for (let seed = 1; seed < 200 && (!cold || !warm); seed++) {
    const s = { ...at(17, { seed: seed * 7919, mana: 30 }), coins: 99, xp: 90000 }, g = W.wildGlade(s);
    for (const e of g.exits) {
      const v = W.playGlade(s, e.slot, g);
      if (!v) continue;
      const next = run(s, { type: 'WILD_GLADE', id: e.slot, choice: e.slot, step: '17' });
      const fire = W.KINDS[e.kind].school === 'fire';
      assert.equal(next.wilds.run.mana, v.mana - Number(!fire));
      if (fire) warm++; else cold++;
    }
  }
  assert.ok(cold && warm);
});
