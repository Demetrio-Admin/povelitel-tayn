// Verified online progress. The browser sends only the new tail of its action
// ledger; the server replays it with the game rules and its own clock. No
// balance, inventory or timer is ever taken from the client.
// A long ledger is folded: the server keeps its own verified state after the
// first `base.count` events and replays only the events after them. A folded
// state is always computed here and is never read from a request.
import { LEDGER_VERSION, replayLedger, foldLedger, packLedger } from '../economy/state.js';

export const PROGRESS_LIMITS = Object.freeze({
  // Requests are small: the client syncs a few seconds after each action.
  maxBatch: 600,
  // Fold a ledger this long and leave the newest events readable, so another
  // device that is a little behind can still be compared event by event.
  foldAt: 1500,
  foldKeep: 400,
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

/** `before`: totals of the events that are no longer listed in `history`. */
export function summarize(state, history, before = { events: 0, testBank: 0 }) {
  return {
    coins: state.coins, sapphires: state.sapphires, xp: state.xp, stage: state.stage,
    events: before.events + history.length, last_event_at: history.at(-1)?.now ?? null,
    test_bank: before.testBank + history.filter(e => TEST_BANK_EVENTS.includes(e.type)).length,
  };
}

/**
 * stored: null or { history, base?, testBank?, committedAt, importUntil } from the
 *   database. With a base, history holds only the events after base.count.
 * request: { from, events } — `from` is how many events the client knows are verified,
 *   counted from the first event of the game.
 * Returns { ok, history, added, base, folded, state, summary, importUntil } or
 *   { ok:false, code, at? }. `added` are the accepted events in normalised form;
 *   when `folded` > 0, that many stored events move into the new `base`.
 */
export function verifyProgress({ stored, request, serverNow }) {
  const limits = PROGRESS_LIMITS;
  const known = stored?.history ?? [], base = stored?.base ?? undefined, before = base?.count ?? 0, count = before + known.length;
  if (!isRecord(request) || !Number.isSafeInteger(request.from) || !Array.isArray(request.events)) return reject('bad_request');
  if (request.from !== count) return reject('stale_progress');
  if (!request.events.length) return reject('bad_request');
  if (request.events.length > limits.maxBatch) return reject('progress_too_large');
  const importing = !count || (Number.isSafeInteger(stored.importUntil) && serverNow <= stored.importUntil);
  const first = importing ? serverNow - limits.importWindowMs
    : Math.max(known.at(-1)?.now ?? base.state.now, stored.committedAt - limits.inFlightMs);
  for (const [i, event] of request.events.entries()) {
    if (!isRecord(event) || !Number.isSafeInteger(event.now)) return reject('invalid_progress', count + i);
    if (event.now > serverNow + limits.futureSkewMs) return reject('clock_ahead', count + i);
    if (event.now < first) return reject('clock_behind', count + i);
  }
  const events = [...known, ...request.events], end = events.at(-1).now;
  const settledAt = Math.max(end, Math.min(serverNow, end + limits.futureSkewMs));
  const replay = (list, now) => replayLedger({ version: LEDGER_VERSION, now, history: list, ...(base ? { base } : {}) });
  let state = replay(events, settledAt);
  if (!state) {
    // Locate the first rejected event. A valid prefix stays valid, so the
    // shortest invalid prefix is found by bisection over the new tail.
    let lo = known.length, hi = events.length;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (replay(events.slice(0, mid), events[mid - 1].now)) lo = mid; else hi = mid; }
    return reject('invalid_progress', before + hi - 1);
  }
  // Store the normalised events, exactly as the rules re-emitted them.
  let { history } = packLedger(state), folded = 0;
  const added = history.slice(known.length);
  const summary = summarize(state, added, { events: count, testBank: stored?.testBank ?? summarize(state, known).test_bank });
  if (history.length >= limits.foldAt) {
    const short = foldLedger(state, before + history.length - limits.foldKeep);
    if (!short) return reject('invalid_progress', count);
    folded = history.length - limits.foldKeep;
    state = short; history = packLedger(short).history;
  }
  return { ok: true, history, added, base: state.base ?? null, folded, state, summary,
    importUntil: count ? stored.importUntil ?? null : serverNow + limits.importMs };
}
