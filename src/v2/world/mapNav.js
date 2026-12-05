/**
 * src/v2/world/mapNav.js — проходимость мира v2 (дизайн v3.4, раздел 9.5 «Физика»).
 *
 * Сетка строится из оснований предметов (деревья, камни, дома, заборы, жители), воды и закрытых замков
 * (main-game world/walk.js + world/nav.js: A* в 8 направлениях без срезания углов, выпрямление пути).
 * Поверх — области, где вообще можно ходить (участки карты), и связные куски сетки: касание по точке,
 * куда не дойти (за водой, за стеной инея, внутри дома), ведёт героя к ближайшей достижимой точке.
 * Модуль без Phaser: его же использует тест достижимости карты.
 */

import { buildWalkGrid } from '../../world/walk.js';
import { findPath as navFindPath } from '../../world/nav.js';
import { HERO_BODY } from './scale.js';

const PAD = 6;

/**
 * width/height — размер мира; solids — [{ x, y, w, h }] (левый верхний угол); areas — [{ x, y, w, h }] —
 * где можно стоять ногами (вне их всё закрыто). cell — шаг сетки.
 */
export function buildMapNav({ width, height, solids, areas = null, cell = 12 }) {
  const hero = { w: HERO_BODY.w + PAD, h: HERO_BODY.h + PAD / 2 };
  const g = buildWalkGrid({ width, height, solids, hero, cell });
  const { cols, rows, blocked } = g;
  if (areas?.length) {
    const hw = hero.w / 2;
    for (let j = 0; j < rows; j++) {
      const py = j * cell;
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        if (blocked[k]) continue;
        const px = i * cell;
        let inside = false;
        for (const a of areas) {
          if (px >= a.x + hw && px <= a.x + a.w - hw && py >= a.y && py <= a.y + a.h) { inside = true; break; }
        }
        if (!inside) blocked[k] = 1;
      }
    }
  }
  const comp = labelComponents(g);
  return { ...g, x: 0, y: 0, comp };
}

/** Связные куски свободных клеток (8 направлений без срезания углов — как ходит A*). */
function labelComponents(g) {
  const { cols, rows, blocked } = g;
  const comp = new Int32Array(cols * rows).fill(-1);
  const stack = new Int32Array(cols * rows);
  let label = 0;
  const free = (i, j) => i >= 0 && j >= 0 && i < cols && j < rows && !blocked[j * cols + i];
  for (let s = 0; s < cols * rows; s++) {
    if (blocked[s] || comp[s] >= 0) continue;
    let top = 0;
    stack[top++] = s;
    comp[s] = label;
    while (top) {
      const k = stack[--top];
      const i = k % cols;
      const j = (k / cols) | 0;
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          if (!di && !dj) continue;
          const ni = i + di;
          const nj = j + dj;
          if (!free(ni, nj)) continue;
          if (di && dj && (!free(i + di, j) || !free(i, j + dj))) continue;
          const nk = nj * cols + ni;
          if (comp[nk] >= 0) continue;
          comp[nk] = label;
          stack[top++] = nk;
        }
      }
    }
    label += 1;
  }
  return comp;
}

function cellOf(g, x, y) {
  return [
    Math.max(0, Math.min(g.cols - 1, Math.round(x / g.cell))),
    Math.max(0, Math.min(g.rows - 1, Math.round(y / g.cell))),
  ];
}

/** Кусок сетки, в котором стоит точка (или ближайшая свободная клетка рядом); -1 — вокруг всё закрыто. */
export function componentAt(g, x, y, ring = 6) {
  const [ci, cj] = cellOf(g, x, y);
  let best = -1;
  let bd = Infinity;
  for (let r = 0; r <= ring; r++) {
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = ci + di;
        const j = cj + dj;
        if (i < 0 || j < 0 || i >= g.cols || j >= g.rows) continue;
        const k = j * g.cols + i;
        if (g.blocked[k]) continue;
        const d = di * di + dj * dj;
        if (d < bd) { bd = d; best = g.comp[k]; }
      }
    }
    if (best >= 0) return best;
  }
  return -1;
}

/** Ближайшая к цели свободная клетка из того же куска, что и старт: { x, y } или null. */
export function nearestReachable(g, comp, x, y, maxRing = 120) {
  const [ci, cj] = cellOf(g, x, y);
  for (let r = 0; r <= maxRing; r++) {
    let best = null;
    let bd = Infinity;
    for (let dj = -r; dj <= r; dj++) {
      for (let di = -r; di <= r; di++) {
        if (Math.max(Math.abs(di), Math.abs(dj)) !== r) continue;
        const i = ci + di;
        const j = cj + dj;
        if (i < 0 || j < 0 || i >= g.cols || j >= g.rows) continue;
        const k = j * g.cols + i;
        if (g.blocked[k] || g.comp[k] !== comp) continue;
        const d = di * di + dj * dj;
        if (d < bd) { bd = d; best = { x: i * g.cell, y: j * g.cell }; }
      }
    }
    if (best) return best;
  }
  return null;
}

/** Достижима ли точка b из точки a (тот же кусок сетки). */
export function reachable(g, a, b) {
  const ca = componentAt(g, a.x, a.y);
  return ca >= 0 && ca === componentAt(g, b.x, b.y, 2);
}

/**
 * Путь героя: { points, complete }. Цель за водой, стеной или внутри дома — путь к ближайшей достижимой
 * точке (complete = false). Пустой points — уже на месте или зажат.
 */
export function route(g, from, to) {
  const comp = componentAt(g, from.x, from.y);
  if (comp < 0) return { points: [], complete: false };
  let target = to;
  let complete = componentAt(g, to.x, to.y, 1) === comp;
  if (!complete) {
    const near = nearestReachable(g, comp, to.x, to.y);
    if (!near) return { points: [], complete: false };
    target = near;
  }
  const res = navFindPath(g, from, target);
  if (!res) return { points: [], complete: false };
  return { points: res.points, complete: complete && res.complete };
}
