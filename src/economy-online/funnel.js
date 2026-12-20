// Anonymous play funnel (migration 007). The browser keeps a random install id,
// separate from the account and the save. Steps come from the game's own
// ledger, so a reload or a replay never reports a step twice or invents one.
// ?notrack (or the stored flag) turns reporting off on this device.

export const FUNNEL_STEPS = Object.freeze(['open', 'start', 'intro', 'first_task', 'fire', 'robin',
  'order1', 'story4', 'spring', 'expansion', 'purchase', 'account',
  'rain_view','rain_hint','bell_fire','bell_lift','rain_drop','feather_brew','feather_use','feather_again','branch']);
export const FUNNEL_KEY = 'koldovstvo.economy.funnel.v1';
export const NOTRACK_KEY = 'koldovstvo.economy.notrack';
const DAY_MS = 86400000, OFFSET_MS = 5 * 3600000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const funnelDay = now => Math.floor((now + OFFSET_MS) / DAY_MS);

/** First game time at which the ledger reached each opening step. */
export function reachedSteps(history = []) {
  const at = new Map();
  const reach = (step, now) => { if (!at.has(step) && Number.isFinite(now)) at.set(step, now); };
  let story = 0, feather = 0;
  for (const e of history) {
    if (!e || typeof e !== 'object') continue;
    if (e.type === 'SELECT') reach('start', e.now);
    else if (e.type === 'INTRO') reach('intro', e.now);
    else if (['CLEAN', 'GATHER', 'REPAIR'].includes(e.type)) reach('first_task', e.now);
    if (e.type === 'CAST' && e.spell === 'fire') reach('fire', e.now);
    if (e.type === 'HEAL') reach('robin', e.now);
    if (e.type === 'FREE_SELL') {
      reach('order1', e.now);
      if (String(e.orderId ?? '').startsWith('job-story-') && ++story === 4) reach('story4', e.now);
    }
    if (e.type === 'SPRING_AWAKEN') reach('spring', e.now);
    if (e.type === 'EXPANSION_START') reach('expansion', e.now);
    if(e.type==='SEAL'){
      if(e.id==='bell')reach(e.spell==='fire'?'bell_fire':'bell_lift',e.now);
      if(e.choice==='trial')reach('rain_drop',e.now);
      if(e.choice==='elixir')reach('feather_use',e.now);
      if(e.id==='deed'&&e.step==='40')reach('branch',e.now);
    }
    if(e.type==='FREE_BREW'&&e.kind==='FEATHER')reach(++feather===1?'feather_brew':'feather_again',e.now);
    if (e.type === 'FREE_BUY') reach('purchase', e.now);
  }
  return at;
}

function readJSON(storage, key) {
  try { return JSON.parse(storage.getItem(key) ?? 'null'); } catch { return null; }
}

/**
 * @param {{projectRef?:string, publishableKey?:string, storage:Storage, fetchFn?:typeof fetch,
 *   now?:()=>number, random?:()=>string, search?:string, viewport?:string, build?:string}} options
 */
export function createFunnel({ projectRef, publishableKey, storage, fetchFn = globalThis.fetch,
  now = () => Date.now(), random = () => crypto.randomUUID(), search = '', viewport = '', build = '' } = {}) {
  const off = { open() {}, observe() {}, mark() {}, enabled: false };
  if (!projectRef || !publishableKey || !storage || !fetchFn) return off;
  try {
    if (new URLSearchParams(search).has('notrack')) storage.setItem(NOTRACK_KEY, '1');
    if (storage.getItem(NOTRACK_KEY) === '1') return off;
  } catch { return off; }
  const endpoint = 'https://' + projectRef + '.supabase.co/rest/v1/rpc/economy_funnel_mark';
  let data = readJSON(storage, FUNNEL_KEY);
  if (!data || !UUID.test(data.id ?? '') || !Number.isFinite(data.at)) data = { id: random(), at: now(), sent: [], opened: null };
  data.sent = Array.isArray(data.sent) ? data.sent.filter(s => FUNNEL_STEPS.includes(s)) : [];
  const save = () => { try { storage.setItem(FUNNEL_KEY, JSON.stringify(data)); } catch {} };
  save();
  let unavailable = false;
  const pending = new Set();
  const view = /^[0-9]{3,4}x[0-9]{3,4}$/.test(viewport) ? viewport : null;
  const tag = /^[A-Za-z0-9._-]{1,40}$/.test(build) ? build : null;

  async function send(step, at, hero, done) {
    if (unavailable || pending.has(step)) return;
    pending.add(step);
    try {
      const r = await fetchFn(endpoint, {
        method: 'POST', keepalive: true, cache: 'no-store',
        headers: { apikey: publishableKey, Authorization: 'Bearer ' + publishableKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ p_install: data.id, p_step: step, p_since_ms: at >= data.at ? Math.round(at - data.at) : null,
          p_hero: hero === 'witch' || hero === 'warlock' ? hero : null, p_viewport: view, p_build: tag }),
      });
      // 404: migration 007 is not installed yet. Stop for this page, retry next visit.
      if (r.status === 404) unavailable = true;
      // Stored, repeated or refused as invalid: never resend. Server errors retry later.
      else if (r.ok || (r.status >= 400 && r.status < 500)) done();
    } catch { /* offline: the next observe() retries */ }
    finally { pending.delete(step); }
  }
  return {
    enabled: true,
    get install() { return data.id; },
    /** Once per game day: the basis of returning-player counts. */
    open(hero) {
      const day = funnelDay(now());
      if (data.opened === day) return;
      send('open', now(), hero, () => { data.opened = day; save(); });
    },
    /** Report steps the ledger has reached. A save older than the install
     *  (players from before the funnel) reports its steps without a time. */
    observe(state) {
      for (const [step, at] of reachedSteps(state?.history)) {
        if (data.sent.includes(step)) continue;
        send(step, at, state.hero, () => { if (!data.sent.includes(step)) data.sent.push(step); save(); });
      }
    },
    mark(step, hero) {
      if (!FUNNEL_STEPS.includes(step) || step === 'open' || data.sent.includes(step)) return;
      send(step, now(), hero, () => { data.sent.push(step); save(); });
    },
  };
}
