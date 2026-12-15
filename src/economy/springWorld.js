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

// Капель only guides when asked. Never auto-open the cache or commandeer
// the player's path. Beyond this clearing she stays close and points back.
export function followFox(fox, hero, cache, dt, noMotion, walkable, waypoint = cache) {
  let to;
  if (cache) {
    const dx = waypoint.x - hero.x, dy = waypoint.y - hero.y;
    const radius = Math.max(1, Math.hypot(dx, dy));
    const final = cache === waypoint;
    const offset = Math.min(170, Math.max(0, radius - (final ? 85 : 12)));
    if (final && radius < 173) {
      to = cache === foxCache ? { x: cache.x + 167, y: cache.y + 24 } : { x: cache.x - 39, y: cache.y + 38 };
    } else to = { x: hero.x + dx / radius * offset, y: hero.y + dy / radius * offset };
  } else {
    // When walking, trail behind rather than switching sides with every turn.
    if (hero.moving && hero.facing === 'side') fox.side = hero.flip ? 1 : -1;
    to = { x: hero.x + (fox.side || -1) * 90, y: hero.y + 23 };
  }
  // Use the existing collision grid (constant time) rather than pathfinding
  // for an escort every frame. Try the other shoulder before tucking in.
  if (!walkable(to.x, to.y)) {
    const opposite = hero.x - (to.x - hero.x);
    if (!cache && walkable(opposite, to.y)) to.x = opposite;
    else if (walkable(hero.x, hero.y + 49)) to = { x: hero.x, y: hero.y + 49 };
    else to = { x: hero.x, y: hero.y - 36 };
  }
  const gap = d(to, fox);
  const fraction = noMotion || gap > 420 ? 1 : Math.min(1, dt * 338 / Math.max(gap, 18));
  fox.moving = gap > 6 && !noMotion;
  const look = fox.moving ? to : waypoint || hero;
  if (Math.abs(look.x - fox.x) > 3) fox.left = look.x < fox.x;
  fox.x += (to.x - fox.x) * fraction;
  fox.y += (to.y - fox.y) * fraction;
  fox.idle = fox.moving ? 0 : fox.idle + dt;
}
