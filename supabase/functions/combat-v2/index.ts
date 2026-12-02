/**
 * supabase/functions/combat-v2/index.ts — Edge Function серверной верификации боёв «Колдовство v2.0».
 *
 * Повторяет actions_log клиента через единый детерминированный движок engine/combatSim.js
 * и сверяет digest перед фиксацией наград в v2.start_and_verify_combat / v2.arena_attack_and_resolve.
 */

import balanceConfig from '../../../config/balance.config.json' with { type: 'json' };
import { verifyCombatReplay } from '../../../engine/combatSim.js';

export function verifyCombatPayload(body: {
  spec: Record<string, unknown>;
  actionsLog: Array<Record<string, unknown>>;
  clientDigest?: string;
}) {
  if (!body?.spec || !Array.isArray(body.actionsLog)) {
    return { ok: false, status: 400, reason: 'invalid_payload' };
  }
  const result = verifyCombatReplay(balanceConfig, body.spec, body.actionsLog);
  const digestMatches = !body.clientDigest || body.clientDigest === result.digest;
  return {
    ok: digestMatches,
    status: digestMatches ? 200 : 409,
    reason: digestMatches ? null : 'digest_mismatch',
    result,
  };
}

// Deno / Supabase Edge runtime entrypoint
if (typeof (globalThis as { Deno?: { serve?: unknown } }).Deno?.serve === 'function') {
  const denoServe = (globalThis as unknown as { Deno: { serve: (h: (req: Request) => Promise<Response>) => void } }).Deno.serve;
  denoServe(async (req: Request) => {
    if (req.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'authorization, content-type',
        },
      });
    }
    try {
      const body = await req.json();
      const out = verifyCombatPayload(body);
      return new Response(JSON.stringify(out), {
        status: out.status,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    } catch (err) {
      return new Response(JSON.stringify({ ok: false, reason: String(err) }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' },
      });
    }
  });
}
