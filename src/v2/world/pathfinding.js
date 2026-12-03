/**
 * src/v2/world/pathfinding.js — лёгкий сеточный A* по хитбоксам оснований пропсов (Слой 2, 540×960).
 * Гарантирует физический обход препятствий при тап-ходьбе (Котёл, Алтарь, деревья, камни, преграды).
 */

const CELL = 20;

export function findPath(start, goal, obstacles = [], bounds = { minX: 36, maxX: 504, minY: 210, maxY: 840 }, heroRadius = 15) {
  const gridW = Math.max(540, Math.ceil((bounds.maxX || 540) + 40));
  const gridH = Math.max(960, Math.ceil((bounds.maxY || 960) + 40));
  const cols = Math.ceil(gridW / CELL);
  const rows = Math.ceil(gridH / CELL);
  const clampX = (x) => Math.max(bounds.minX, Math.min(bounds.maxX, x));
  const clampY = (y) => Math.max(bounds.minY, Math.min(bounds.maxY, y));

  const gx = clampX(goal.x);
  const gy = clampY(goal.y);

  const isBlocked = (px, py) => {
    if (px < bounds.minX || px > bounds.maxX || py < bounds.minY || py > bounds.maxY) return true;
    for (const o of obstacles) {
      if (!o || o.w <= 0 || o.h <= 0) continue;
      const halfW = o.w / 2 + heroRadius;
      const topY = o.y - o.h - heroRadius * 0.5 + (o.offsetY || 0);
      const botY = o.y + heroRadius * 0.4 + (o.offsetY || 0);
      if (px >= o.x - halfW && px <= o.x + halfW && py >= topY && py <= botY) return true;
    }
    return false;
  };

  const toCell = (x, y) => [
    Math.max(0, Math.min(cols - 1, Math.floor(x / CELL))),
    Math.max(0, Math.min(rows - 1, Math.floor(y / CELL))),
  ];
  const cellCenter = (c, r) => ({ x: c * CELL + CELL / 2, y: r * CELL + CELL / 2 });

  const [sc, sr] = toCell(clampX(start.x), clampY(start.y));
  let [tc, tr] = toCell(gx, gy);

  // Если тапнули прямо внутрь основания препятствия (например, на Котёл), ищем ближайшую проходимую клетку рядом
  if (isBlocked(gx, gy)) {
    let best = null;
    for (let rad = 1; rad <= 6 && !best; rad++) {
      for (let dc = -rad; dc <= rad; dc++) {
        for (let dr = -rad; dr <= rad; dr++) {
          const nc = tc + dc;
          const nr = tr + dr;
          if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
          const pt = cellCenter(nc, nr);
          if (!isBlocked(pt.x, pt.y)) {
            const d2 = (pt.x - start.x) ** 2 + (pt.y - start.y) ** 2;
            if (!best || d2 < best.d2) best = { c: nc, r: nr, d2 };
          }
        }
      }
    }
    if (!best) return [];
    tc = best.c;
    tr = best.r;
  }

  const key = (c, r) => r * cols + c;
  const startK = key(sc, sr);
  const goalK = key(tc, tr);
  if (startK === goalK) return [{ x: gx, y: gy }];

  const open = new Map([[startK, 0]]);
  const gScore = new Map([[startK, 0]]);
  const cameFrom = new Map();
  const closed = new Set();

  const dirs = [
    [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
    [1, 1, 1.414], [-1, 1, 1.414], [1, -1, 1.414], [-1, -1, 1.414],
  ];

  const maxIter = Math.max(2200, Math.ceil(cols * rows * 1.8));
  let iter = 0;
  let found = false;
  while (open.size && iter++ < maxIter) {
    let curK = -1;
    let curF = Infinity;
    for (const [k, f] of open) {
      if (f < curF) { curF = f; curK = k; }
    }
    if (curK === goalK) { found = true; break; }
    open.delete(curK);
    closed.add(curK);

    const cc = curK % cols;
    const cr = (curK - cc) / cols;
    const curG = gScore.get(curK);

    for (const [dc, dr, stepCost] of dirs) {
      const nc = cc + dc;
      const nr = cr + dr;
      if (nc < 0 || nc >= cols || nr < 0 || nr >= rows) continue;
      const nk = key(nc, nr);
      if (closed.has(nk)) continue;
      const pt = cellCenter(nc, nr);
      if (nk !== goalK && isBlocked(pt.x, pt.y)) continue;

      const tentG = curG + stepCost;
      if (tentG < (gScore.get(nk) ?? Infinity)) {
        cameFrom.set(nk, curK);
        gScore.set(nk, tentG);
        const h = Math.hypot(tc - nc, tr - nr);
        open.set(nk, tentG + h);
      }
    }
  }

  if (!found) return [];

  const raw = [];
  let k = goalK;
  while (k !== startK && k != null) {
    const c = k % cols;
    const r = (k - c) / cols;
    raw.push(cellCenter(c, r));
    k = cameFrom.get(k);
  }
  raw.reverse();
  if (!isBlocked(gx, gy) && raw.length) {
    raw[raw.length - 1] = { x: gx, y: gy };
  }

  // Сглаживание: убираем промежуточные точки, если прямая свободна
  const smooth = [];
  let anchor = { x: start.x, y: start.y };
  let i = 0;
  while (i < raw.length) {
    let farthest = i;
    for (let j = raw.length - 1; j > i; j--) {
      if (lineFree(anchor, raw[j], isBlocked)) {
        farthest = j;
        break;
      }
    }
    smooth.push(raw[farthest]);
    anchor = raw[farthest];
    i = farthest + 1;
  }
  return smooth;
}

function lineFree(a, b, isBlocked) {
  const dist = Math.hypot(b.x - a.x, b.y - a.y);
  const steps = Math.max(2, Math.ceil(dist / 10));
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    if (isBlocked(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t)) return false;
  }
  return true;
}
