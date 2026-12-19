// node --test tests/economy-progress-rules.mjs
// Verified online progress: the server replays the ledger with the game rules
// and its own clock. Uses real ledgers from earlier economy builds.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { verifyProgress, PROGRESS_LIMITS, summarize } from '../src/economy-online/progressRules.js';
import { replayLedger, LEDGER_VERSION, loadState } from '../src/economy/state.js';

const fixture = name => JSON.parse(readFileSync(new URL('./fixtures/' + name, import.meta.url), 'utf8'));
const road = fixture('economy-road-f74c7f9.json');
const end = road.history.at(-1).now;

function sync(stored, events, serverNow) {
  return verifyProgress({ stored, request: { from: stored?.history.length ?? 0, events }, serverNow });
}

test('a real ledger imports in batches and matches local loading', () => {
  let stored = null, result;
  for (let i = 0; i < road.history.length; i += 50) {
    result = sync(stored, road.history.slice(i, i + 50), end + 1000 + i);
    assert.ok(result.ok, result.code + ' @' + result.at);
    stored = { history: result.history, committedAt: end + 1000 + i, importUntil: result.importUntil };
  }
  assert.equal(result.importUntil, end + 1000 + PROGRESS_LIMITS.importMs);
  const local = loadState({ getItem: () => JSON.stringify(road) }, end);
  assert.deepEqual(result.history, local.history);
  assert.deepEqual([result.state.coins, result.state.sapphires, result.state.xp, result.state.stage],
    [local.coins, local.sapphires, local.xp, local.stage]);
  assert.deepEqual(result.summary, summarize(local, local.history));
  assert.equal(result.summary.events, road.history.length);
});

test('the server clock bounds every new event', () => {
  const head = { history: road.history.slice(0, 100), committedAt: road.history[99].now };
  const next = road.history[100];
  assert.equal(sync(head, [next], next.now - PROGRESS_LIMITS.futureSkewMs - 1).code, 'clock_ahead');
  assert.ok(sync(head, [next], next.now - PROGRESS_LIMITS.futureSkewMs).ok);
  // An event cannot be dated long before the previous upload was accepted.
  const late = { ...head, committedAt: next.now + PROGRESS_LIMITS.inFlightMs + 1 };
  assert.deepEqual(sync(late, [next], late.committedAt), { ok: false, code: 'clock_behind', at: 100 });
  // The import window closes; later batches follow the normal clock rule.
  const imported = { history: road.history.slice(0, 50), committedAt: end, importUntil: end + PROGRESS_LIMITS.importMs };
  assert.ok(sync(imported, road.history.slice(50, 60), imported.importUntil).ok);
  assert.equal(sync(imported, road.history.slice(50, 60), imported.importUntil + 1).code, 'clock_behind');
  // A first upload may carry guest play, but not from before the import window.
  assert.equal(sync(null, road.history.slice(0, 5), road.history[0].now + PROGRESS_LIMITS.importWindowMs + 1).code, 'clock_behind');
});

test('forged or reordered events are refused at their position', () => {
  const head = { history: road.history.slice(0, 120), committedAt: road.history[119].now };
  const tail = road.history.slice(120, 140);
  const rich = tail.map((e, i) => i === 5 ? { ...e, type: 'HEAL' } : e);
  assert.deepEqual(sync(head, rich, end), { ok: false, code: 'invalid_progress', at: 125 });
  const swapped = [tail[1], tail[0], ...tail.slice(2)];
  assert.equal(sync(head, swapped, end).ok, tail[0].now === tail[1].now);
  // The client cannot rewrite or skip verified history.
  assert.equal(verifyProgress({ stored: head, request: { from: 119, events: tail }, serverNow: end }).code, 'stale_progress');
  assert.equal(verifyProgress({ stored: head, request: { from: 121, events: tail }, serverNow: end }).code, 'stale_progress');
  assert.equal(sync(head, [], end).code, 'bad_request');
  assert.equal(sync(head, new Array(PROGRESS_LIMITS.maxBatch + 1).fill(tail[0]), end).code, 'progress_too_large');
});

test('balances never come from the request', () => {
  const head = { history: road.history.slice(0, 150), committedAt: road.history[149].now };
  const tail = road.history.slice(150).map(e => ({ ...e, coins: 999999, sapphires: 999999, xp: 999999 }));
  const result = sync(head, tail, end);
  assert.ok(result.ok);
  const local = replayLedger({ version: LEDGER_VERSION, now: end, history: road.history });
  assert.equal(result.state.coins, local.coins);
  assert.ok(result.history.every(e => !('coins' in e) && !('xp' in e)));
});
