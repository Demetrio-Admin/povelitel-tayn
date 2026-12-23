// node --test tests/economy-ledger-test.mjs
// Длинный журнал: снимок после любой части журнала даёт ту же игру, что и
// полный журнал с первого дня. Проверяется на настоящих сохранениях.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { replayLedger, foldLedger, packLedger, ledgerCount, saveState, loadState, reduce, LEDGER_VERSION } from '../src/economy/state.js';
import { marketStart, forestSlot, swampSlot, regionalLedger } from '../src/economy/lateEconomy.js';
import { swampEventWindows } from '../src/economy/regionalEconomy.js';
import { sapphireOffer } from '../src/economy/sapphireFamiliars.js';
import { rubleCatalog } from '../src/economy/rubleCatalog.js';

const fixture = name => JSON.parse(readFileSync(new URL('./fixtures/economy-' + name + '.json', import.meta.url), 'utf8'));
const saves = ['estate-6a6898e', 'forest-bb89b61', 'owl-7d7a535', 'road-f74c7f9', 'home-7'].map(n => [n, fixture(n).history]);
const full = (history, now = history.at(-1).now) => replayLedger({ version: LEDGER_VERSION, now, history });
const plain = s => { const { history, base, ...rest } = JSON.parse(JSON.stringify(s)); return rest; };
const freeze = o => { if (o && typeof o === 'object' && !Object.isFrozen(o)) { Object.freeze(o); Object.values(o).forEach(freeze); } return o; };
// Всё, что правила и экран узнают только из прошлого.
const past = s => s.free?.expansion ? JSON.parse(JSON.stringify([['road', 'forest', 'swamp'].map(r => [marketStart(s, r), regionalLedger(s, r)]),
  forestSlot(s), swampSlot(s), s.free.expansion.swampRegion ? swampEventWindows(s) : 0, ['hedgehog', 'moth', 'magpie', 'hare'].map(id => sapphireOffer(s, id)),
  rubleCatalog(s), s.history.some(e => e.type === 'TRADE_OPEN'), s.history.find(e => e.type === 'EXPANSION_START')?.now, s.history[0].now])) : 0;

for (const [name, history] of saves) test('снимок в любом месте журнала не меняет игру: ' + name, () => {
  const end = full(history), n = history.length;
  for (const at of [1, 7, ...Array.from({ length: 9 }, (_, i) => Math.floor(n * (i + 1) / 10)), n - 1, n]) {
    const s = foldLedger(end, at);
    assert.ok(s, name + ' @' + at);
    freeze(s.base);
    assert.equal(ledgerCount(packLedger(s)), n);
    assert.deepEqual(plain(s), plain(end), name + ' @' + at);
    assert.deepEqual(past(s), past(end), name + ' @' + at);
    // То же после дороги через сохранение и через ещё один снимок.
    const saved = { data: null, setItem(_, v) { this.data = v; }, getItem() { return this.data; } };
    assert.ok(saveState(s, saved));
    assert.deepEqual(plain(loadState(saved, 0)), plain(end));
    if (at < n - 1) assert.deepEqual(packLedger(foldLedger(s, n - 1)), packLedger(foldLedger(end, n - 1)), name + ' снимок из снимка @' + at);
  }
});

test('игра продолжается от снимка так же, как от полного журнала', () => {
  for (const [name, history] of saves) for (const part of [.3, .6, .9]) {
    const k = Math.floor(history.length * part);
    let a = full(history.slice(0, k)), b = foldLedger(a, k);
    let done = 0;
    for (const e of history.slice(k)) {
      const x = reduce(a, e), y = reduce(b, e);
      done += x.ok;
      assert.equal(x.ok, y.ok, name + ': ' + e.type); assert.equal(x.message, y.message);
      if (x.ok) { a = x.state; b = y.state; }
    }
    assert.ok(done > (history.length - k) / 3, name + ': сыграно ' + done);
    assert.deepEqual(plain(b), plain(a), name); assert.deepEqual(past(b), past(a), name);
  }
});

test('испорченный снимок не читается, лишнего свернуть нельзя', () => {
  const [, history] = saves[3], end = full(history), s = foldLedger(end, 150), data = JSON.parse(JSON.stringify(packLedger(s)));
  assert.ok(replayLedger(data));
  for (const base of [null, {}, { ...data.base, count: 0 }, { ...data.base, count: 1.5 }, { ...data.base, state: null },
    { ...data.base, state: { ...data.base.state, version: 2 } }, { ...data.base, state: { ...data.base.state, now: data.now + 1 } }])
    assert.equal(replayLedger({ ...data, base }), null, JSON.stringify(base)?.slice(0, 40));
  for (const n of [0, -1, 150, 149, history.length + 1, 160.5, NaN]) assert.equal(foldLedger(s, n), null, String(n));
});

test('сохранение проверяет только новое, но подделку не записывает', () => {
  const [, history] = saves[3], store = { data: null, setItem(_, v) { this.data = v; }, getItem() { return this.data; } };
  let s = full(history.slice(0, 180));
  assert.ok(saveState(s, store));
  for (let i = 181; i <= history.length; i++) { s = { ...full(history.slice(0, i)), history: [...s.history, history[i - 1]] }; assert.ok(saveState(s, store)); }
  assert.deepEqual(plain(loadState(store, 0)), plain(full(history)));
  assert.ok(saveState({ ...s, coins: 999999 }, store));
  assert.equal(JSON.parse(store.data).coins, s.coins, 'Кошелёк взят не из журнала');
  const forged = { ...s, history: [...s.history, { type: 'HEAL', now: s.now }] };
  assert.equal(saveState(forged, store), false);
  assert.ok(saveState(s, store));
});
