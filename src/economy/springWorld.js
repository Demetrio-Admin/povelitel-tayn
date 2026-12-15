// Fixed world coordinates, not screen pixels. The magic props use their
// centres both for painting and for hits. The landmarks, like the rest
// of the world, are anchored by their feet.
import { RUNES, BRAZIERS } from './springAdventure.js';
import { CACHE2_TARGET, WATER_TARGET } from './familiarProgress.js';

export const shrine = { id: 'shrine', x: 2432, y: 5072, w: 376, h: 282,
  name: 'Спящий родник', approach: [0, 116] };
export const foxCache = { id: 'fox-cache', x: 2160, y: 5160, w: 108, h: 100,
  name: 'Тайник Капель', approach: [79, 58] };
export const foxCache2 = { id: CACHE2_TARGET, x: 2498, y: 4710, w: 106, h: 93,
  name: 'Тайник у старой ели', approach: [-78, 21] };
export const waterPool = { id: WATER_TARGET, x: 2920, y: 4540, w: 238, h: 174,
  name: 'Тихий омут', approach: [-112, 26] };
const place = (id, x, y) => ({ id, x: shrine.x + x, y: shrine.y + y });
export const sockets = RUNES.map((id, i) => place(id, (i - 1) * 107, i === 1 ? -43 : -55));
// Don't align the matching pairs into identical columns. Read the marks,
// or ask Уголёк to show the next pair, in any order.
export const stones = [RUNES[1], RUNES[2], RUNES[0]]
  .map((id, i) => place(id, (i - 1) * 151, i === 1 ? 197 : 110));
export const braziers = BRAZIERS.map((b, i) => ({ ...b, ...place(b.id, (i - 1) * 222, i === 1 ? -276 : -133) }));
export const springArt = Object.fromEntries([
  ...['sleep', 'awake', 'moon', 'star', 'spiral', 'socket', 'cold', 'lit', 'fox', 'fox-walk', 'fox-step', 'fox-sit']
    .map(k => ['water-' + (k === 'moon' ? 'crescent' : k), 'assets/economy/world/spring/' + k + '.webp']),
  ['cache-closed', 'assets/v2/props/prop_chest_closed.webp'], ['cache-open', 'assets/v2/props/prop_chest_open.webp'],
  ['waterlily', 'assets/v2/icons/icon_res_night_bloom.webp'],
]);

const d = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// A full sweep takes 2.2 s, so each green window lasts 660 ms even if
// rendering is skipped. Hold time is measured only on the active pointer.
export const fireHeat = elapsed => Math.max(0, Math.min(100, Math.round(elapsed / 22)));
export const springSpell = stage => stage === 'stones' ? 'telekinesis' : stage === 'heat' ? 'fire' : null;
export function springHit(status, at, zoom) {
  const { stage, stones: placed, flames } = status;
  const items = stage === 'stones' ? stones : stage === 'heat' ? braziers : [];
  const radius = Math.max(58, 24 / zoom);
  return items.find(p => !(stage === 'stones' ? placed : flames).includes(p.id)
    && Math.abs(p.x - at.x) <= radius && Math.abs(p.y - at.y) <= radius);
}
export function socketAt(at) {
  // A generous vertical tolerance lets the thumb sit a little below a mark.
  return sockets.find(p => Math.abs(at.x - p.x) <= 53 && Math.abs(at.y - p.y) <= 62);
}
export function springGesture(hand, at, elapsed) {
  const { id, spell } = hand;
  return spell === 'telekinesis'
    ? { type: 'SPRING_MOVE', spell, id, choice: socketAt(at)?.id || '' }
    : { type: 'SPRING_HEAT', spell, id, choice: String(fireHeat(elapsed)) };
}

// The hero and all companions use the same feet mask, even on a narrow
// bridge. Checking a short segment costs much less than solving a new path.
export function clearSegment(from, to, free) {
  const dx = to.x - from.x, dy = to.y - from.y;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 2));
  for (let i = 1; i <= n; i++) if (!free(from.x + dx*i/n, from.y + dy*i/n)) return false;
  return true;
}

const shoulders = [[92, 18], [76, -34], [67, 45], [-82, -26], [-90, 20], [0, -89], [0, 94]];
function shoulder(hero, side, free, from) {
  for (const [dx, dy] of shoulders) {
    const p = { x: hero.x + dx * side, y: hero.y + dy };
    if (free(p.x, p.y) && clearSegment(hero, p, free) && (!from || clearSegment(from, p, free))) return p;
  }
}

// Only place instantly on first appearance, a scene change or a new solid
// under the pet's feet. The old spawn at x=810 landed inside the bed mask.
export function resetAlly(ally, hero, free) {
  const p = shoulder(hero, -1, free) || hero;
  return Object.assign(ally, { x: p.x, y: p.y, side: p.x > hero.x ? 1 : -1,
    left: p.x > hero.x, moving: false, idle: 0, walked: 0, pace: 0, turn: 0 });
}

// Капель only guides when asked. No cache or conversation opens on arrival.
function cluePosition(hero, cache, waypoint) {
  let to;
  if (cache) {
    const dx = waypoint.x - hero.x, dy = waypoint.y - hero.y;
    const radius = Math.max(1, Math.hypot(dx, dy));
    const final = cache === waypoint;
    const offset = Math.min(170, Math.max(0, radius - (final ? 85 : 12)));
    if (final && radius < 173) {
      to = cache === foxCache ? { x: cache.x + 167, y: cache.y + 24 } : { x: cache.x - 39, y: cache.y + 38 };
    } else to = { x: hero.x + dx / radius * offset, y: hero.y + dy / radius * offset };
  }
  return to;
}

// Follow the nearest safe bend in the actual travelled path. In particular,
// don't jump to a previous footprint when a shoulder hits a wall. None of
// this steers the hero, advances a quest or writes frames to the ledger.
export function followFox(fox, hero, cache, dt, noMotion, free, waypoint = cache, trail = []) {
  if (!free(fox.x, fox.y)) resetAlly(fox, hero, free);
  const gap = d(fox, hero);
  if (hero.moving && hero.facing === 'side' && Math.abs(fox.x - hero.x) < 44)
    fox.side = hero.flip ? 1 : -1;
  let to;
  if (cache) {
    const lead = cluePosition(hero, cache, waypoint || cache);
    if (free(lead.x, lead.y) && clearSegment(fox, lead, free)) to = lead;
  }
  // Keep the side on which the companion came to rest. Avoid running across
  // the player when they just stop or adjust their facing at a corner.
  if (!to && !hero.moving && gap >= 73 && gap <= 107 &&
      (Math.abs(fox.x - hero.x) >= 61 || Math.abs(fox.y - hero.y) >= 85)) to = fox;
  if (!to) to = shoulder(hero, fox.side || -1, free, fox);
  if (!to) {
    // At a bend only advance along a known safe line, never snap to a
    // different bank. Newest samples come first.
    for (const q of trail) {
      if (d(hero, q) < 72 || !free(q.x, q.y)) continue;
      if (clearSegment(fox, q, free)) { to = q; break; }
    }
    if (!to) to = gap > 94 && clearSegment(fox, hero, free) ? hero : fox;
  }
  const dx = to.x - fox.x, dy = to.y - fox.y, remaining = Math.hypot(dx, dy);
  const step = Math.min(dt * 352, remaining < .25 ? remaining : remaining * (1 - Math.exp(-12 * dt)));
  const f = remaining ? step / remaining : 0;
  const next = { x: fox.x + dx * f, y: fox.y + dy * f };
  // The shortened step can land on the rounded corner between two samples
  // of the longer sightline. Slide on a safe axis instead of respawning.
  if (step && !clearSegment(fox, next, free)) {
    if (clearSegment(fox, { x: next.x, y: fox.y }, free)) next.y = fox.y;
    else if (clearSegment(fox, { x: fox.x, y: next.y }, free)) next.x = fox.x;
    else { next.x = fox.x; next.y = fox.y; }
  }
  const deltaX = next.x - fox.x, travelled = Math.hypot(deltaX, next.y - fox.y);
  fox.x = next.x; fox.y = next.y;
  fox.walked = (fox.walked || 0) + travelled;
  const velocity = dt > 0 ? Math.min(1, travelled / dt / 200) : 0;
  fox.pace = noMotion ? 0 : (fox.pace || 0) + (velocity - (fox.pace || 0)) * (1 - Math.exp(-15 * dt));
  fox.moving = !noMotion && fox.pace > (fox.moving ? .13 : .26);
  fox.idle = fox.moving ? 0 : (fox.idle || 0) + dt;

  // A one-frame micro-correction must not mirror the whole sprite.
  if (fox.moving) {
    const opposite = fox.left ? deltaX > 0 : deltaX < 0;
    fox.turn = opposite ? (fox.turn || 0) + Math.abs(deltaX) : 0;
    if (fox.turn > 10) { fox.left = !fox.left; fox.turn = 0; }
  } else if (fox.idle > .25 || noMotion) {
    const look = waypoint || hero;
    if (Math.abs(look.x - fox.x) > 14) fox.left = look.x < fox.x;
    fox.turn = 0;
  }
}
