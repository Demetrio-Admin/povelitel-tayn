// Verified online progress. The browser sends only the new tail of its action
// ledger; the server replays the whole ledger with the game rules and its own
// clock. No balance, inventory or timer is ever taken from the client.
import { crestSummary } from '../economy/dominion.js';
import { LEDGER_VERSION, replayLedger } from '../economy/state.js';

export const PROGRESS_LIMITS = Object.freeze({
  // Requests are small: the client syncs a few seconds after each action.
  maxEvents: 20000,
  maxBatch: 600,
  maxBytes: 1_500_000,
  // A device clock may run slightly ahead of the server.
  futureSkewMs: 5000,
  // Events can be recorded while the previous batch is still in flight.
  inFlightMs: 10 * 60 * 1000,
  // The first uploads may carry guest play from before the account existed.
  // Batches of that import are accepted for a short time after the first one.
  importWindowMs: 30 * 24 * 3600 * 1000,
  importMs: 10 * 60 * 1000,
});

// Sapphires from these playtest events are not money; the record counts them
// separately so they can never be mistaken for a real purchase.
export const TEST_BANK_EVENTS = Object.freeze(['ECON_BANK', 'ECON_RUBLE', 'ECON_TRIAL_GIFT']);

const isRecord = v => v !== null && typeof v === 'object' && !Array.isArray(v);
const reject = (code, at) => ({ ok: false, code, ...(at === undefined ? {} : { at }) });

export function summarize(state, history) {
  return {
    dominion: crestSummary(state),
    coins: state.coins, sapphires: state.sapphires, xp: state.xp, stage: state.stage,
    events: history.length, last_event_at: history.at(-1)?.now ?? null,
    test_bank: history.filter(e => TEST_BANK_EVENTS.includes(e.type)).length,
  };
}

/**
 * stored: null or { history, committedAt, importUntil } from the database.
 * request: { from, events } — `from` is how many events the client knows are verified.
 * Returns { ok, history, state, summary, importUntil } or { ok:false, code, at? }.
 */
export function verifyProgress({ stored, request, serverNow }) {
  const limits = PROGRESS_LIMITS;
  const known = stored?.history ?? [];
  if (!isRecord(request) || !Number.isSafeInteger(request.from) || !Array.isArray(request.events)) return reject('bad_request');
  if (request.from !== known.length) return reject('stale_progress');
  if (!request.events.length) return reject('bad_request');
  if (request.events.length > limits.maxBatch || known.length + request.events.length > limits.maxEvents) return reject('progress_too_large');
  const importing = !known.length || (Number.isSafeInteger(stored.importUntil) && serverNow <= stored.importUntil);
  const first = importing ? serverNow - limits.importWindowMs : Math.max(known.at(-1).now, stored.committedAt - limits.inFlightMs);
  for (const [i, event] of request.events.entries()) {
    if (!isRecord(event) || !Number.isSafeInteger(event.now)) return reject('invalid_progress', known.length + i);
    if (event.now > serverNow + limits.futureSkewMs) return reject('clock_ahead', known.length + i);
    if (event.now < first) return reject('clock_behind', known.length + i);
  }
  const history = [...known, ...request.events];
  const settledAt = Math.max(history.at(-1).now, Math.min(serverNow, history.at(-1).now + limits.futureSkewMs));
  const state = replayLedger({ version: LEDGER_VERSION, now: settledAt, history });
  if (!state) {
    // Locate the first rejected event. A valid prefix stays valid, so the
    // shortest invalid prefix is found by bisection over the new tail.
    const valid = n => !!replayLedger({ version: LEDGER_VERSION, now: history[n - 1].now, history: history.slice(0, n) });
    let lo = known.length, hi = history.length;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (valid(mid)) lo = mid; else hi = mid; }
    return reject('invalid_progress', hi - 1);
  }
  // Store the normalised events, exactly as the rules re-emitted them.
  return { ok: true, history: state.history, state, summary: summarize(state, state.history),
    importUntil: known.length ? stored.importUntil ?? null : serverNow + limits.importMs };
}
