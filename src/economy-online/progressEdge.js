// economy-progress Edge function. Built into a single Dashboard file by
// tools/economy/build-progress-edge.mjs; do not edit the generated copy.
// The browser sends the new tail of its action ledger. The function checks the
// session, replays the ledger from its last verified snapshot with the game rules
// and the server clock, and stores the result. Balances are never read from the
// request, and neither are snapshots: only this function makes them.
import { LEDGER_VERSION } from '../economy/state.js';
import { verifyProgress, PROGRESS_LIMITS } from './progressRules.js';

const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const PUBLIC_KEY = /^sb_publishable_[A-Za-z0-9_-]+$/;

async function input(req, limit) {
  const advertised = req.headers.get('content-length');
  if (advertised !== null && Number(advertised) > limit) throw new Error('too_large');
  const stream = req.body?.getReader();
  if (!stream) throw new Error('empty');
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let total = 0, json = '';
  try {
    for (;;) {
      const part = await stream.read();
      if (part.done) break;
      total += part.value.byteLength;
      if (total > limit) { await stream.cancel(); throw new Error('too_large'); }
      json += decoder.decode(part.value, { stream: true });
    }
    return JSON.parse(json + decoder.decode());
  } finally { stream.releaseLock(); }
}

const ORIGIN = /^https:\/\/[a-z0-9.-]+$/;
/** ECONOMY_ACCOUNT_ORIGIN may list several sites of the same game, comma-separated. */
export function siteOrigins(value) {
  return String(value ?? '').split(',').map(o => o.trim()).filter(Boolean);
}

/** The HTTP handler is dependency-injected for isolated integration tests. */
export function createEconomyProgressHandler({ url, serviceKey, publicKey, origin, fetchFn = fetch, now = () => Date.now() } = {}) {
  const base = (url ?? '').replace(/\/$/, '');
  const origins = siteOrigins(origin);
  const ready = /^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(base) &&
    !!serviceKey && PUBLIC_KEY.test(publicKey ?? '') && origins.length > 0 && origins.every(o => ORIGIN.test(o));
  async function upstream(path, { body, token, admin = false, method = 'POST' }) {
    const headers = { 'Content-Type': 'application/json', apikey: admin ? serviceKey : publicKey };
    headers.Authorization = 'Bearer ' + (admin ? serviceKey : token);
    const r = await fetchFn(base + path, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body),
      redirect: 'error', cache: 'no-store', signal: AbortSignal.timeout(8000),
    });
    return { ok: r.ok, status: r.status, data: await r.json().catch(() => null) };
  }
  return async function handle(request) {
    const from = request.headers.get('origin');
    const allowed = !!from && origins.includes(from);
    const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'application/json', Vary: 'Origin' };
    if (allowed) headers['Access-Control-Allow-Origin'] = from;
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers });
    const failure = (status, code, extra = {}) => reply(status, { code, ...extra });
    if (!ready) return failure(503, 'progress_unavailable');
    if (!allowed) return failure(403, 'origin_denied');
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: {
      ...headers, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'apikey, authorization, content-type',
    } });
    if (request.method !== 'POST') return failure(405, 'bad_request');
    if (request.headers.get('apikey') !== publicKey) return failure(403, 'origin_denied');
    if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get('content-type') ?? '')) return failure(400, 'bad_request');
    const token = /^Bearer ([A-Za-z0-9._-]{20,4096})$/.exec(request.headers.get('authorization') ?? '')?.[1];
    if (!token) return failure(401, 'sign_in_required');

    let body;
    try { body = await input(request, PROGRESS_LIMITS.maxBytes); }
    catch (e) { return failure(e?.message === 'too_large' ? 413 : 400, e?.message === 'too_large' ? 'progress_too_large' : 'bad_request'); }
    if (body?.version !== LEDGER_VERSION) return failure(409, 'rules_mismatch');
    if (Object.keys(body).some(k => !['version', 'revision', 'from', 'events'].includes(k)) || !Number.isSafeInteger(body.revision))
      return failure(400, 'bad_request');

    try {
      // The session decides whose ledger this is; the body never names a player.
      const who = await upstream('/auth/v1/user', { token, method: 'GET' });
      const owner = who.data?.id;
      if (!who.ok || !UUID.test(owner ?? '') || who.data?.is_anonymous === true) return failure(401, 'sign_in_required');
      const loaded = await upstream('/rest/v1/rpc/economy_progress_load_v2', { body: { p_owner: owner }, admin: true });
      const record = loaded.data;
      if (!loaded.ok || !Number.isSafeInteger(record?.revision) || !Array.isArray(record.history)) return failure(503, 'progress_unavailable');
      // The snapshot travels as text: jsonb would reorder its keys.
      const base = typeof record.base === 'string' ? { count: record.base_events, state: JSON.parse(record.base) } : null;
      const count = (base?.count ?? 0) + record.history.length;
      if (body.revision !== record.revision) return failure(409, 'stale_progress', { revision: record.revision, count });
      const stored = record.revision ? { history: record.history, base, testBank: record.test_bank,
        committedAt: record.committed_at, importUntil: record.import_until ?? null } : null;
      const serverNow = now();
      const result = verifyProgress({ stored, request: { from: body.from, events: body.events }, serverNow });
      if (!result.ok) {
        const status = result.code === 'stale_progress' ? 409 : result.code === 'progress_too_large' ? 413 : 422;
        return failure(status, result.code, { revision: record.revision, count,
          ...(result.at === undefined ? {} : { at: result.at }), server_now: serverNow });
      }
      const saved = await upstream('/rest/v1/rpc/economy_progress_commit_v2', { admin: true, body: {
        p_owner: owner, p_expected: record.revision, p_version: LEDGER_VERSION, p_added: result.added,
        p_folded: result.folded, p_base: result.folded ? JSON.stringify(result.base.state) : null,
        p_summary: { ...result.summary, import_until: result.importUntil },
      } });
      if (!saved.ok) {
        if (saved.status === 409 || saved.data?.code === 'PT409') return failure(409, 'stale_progress');
        return failure(503, 'progress_unavailable');
      }
      const revision = Number(saved.data);
      if (revision !== record.revision + 1) return failure(503, 'progress_unavailable');
      const { coins, sapphires, xp, stage, events, test_bank } = result.summary;
      return reply(200, { revision, count: events, folded: result.base?.count ?? 0, verified: { coins, sapphires, xp, stage, events, test_bank } });
    } catch {
      // Do not log the ledger, the session or the upstream response.
      return failure(503, 'progress_unavailable');
    }
  };
}
