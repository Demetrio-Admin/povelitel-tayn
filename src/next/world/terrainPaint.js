// Рисование дорог и воды на Canvas 2D. Без Phaser и DOM: ctx и картинки текстур передаются снаружи.
// Мир режется на квадратные куски (chunk); каждый кусок рисуется независимо, но результат совпадает
// на границах — шум и «травинки» привязаны к мировым координатам, а не к куску.
import { mulberry32 } from './geometry.js';

export const CHUNK = 512;
const MARGIN = 70; // тень и бахрома выступают за контур

function pathPoly(ctx, poly) {
  ctx.beginPath();
  for (let i = 0; i < poly.length; i++) { if (i) ctx.lineTo(poly[i][0], poly[i][1]); else ctx.moveTo(poly[i][0], poly[i][1]); }
  ctx.closePath();
}

const touches = (b, c) => b.x1 + MARGIN >= c.x && b.x - MARGIN <= c.x + c.w && b.y1 + MARGIN >= c.y && b.y - MARGIN <= c.y + c.h;

function signedArea(poly) {
  let a = 0;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) a += (poly[j][0] * poly[i][1]) - (poly[i][0] * poly[j][1]);
  return a / 2;
}

function pattern(ctx, img, fallback, scale=1) {
  try { if (img) { const p = ctx.createPattern(img, 'repeat'); if (p) {
    if(scale!==1)p.setTransform({a:scale,b:0,c:0,d:scale,e:0,f:0});
    return p;
  } } } catch (e) { /* нет картинки — зальём цветом */ }
  return fallback;
}

/** Мелкие травинки и камешки вдоль края — прячут «ровную» границу. */
function fringe(ctx, poly, seed, kind) {
  const outward = signedArea(poly) > 0 ? -1 : 1;
  const rnd = mulberry32(seed);
  const n = poly.length;
  for (let i = 0; i < n; i += 2) {
    const a = poly[(i + n - 1) % n], b = poly[(i + 1) % n], p = poly[i];
    let tx = b[0] - a[0], ty = b[1] - a[1];
    const m = Math.hypot(tx, ty) || 1;
    tx /= m; ty /= m;
    const nx = ty * outward, ny = -tx * outward;
    const r1 = rnd(), r2 = rnd(), r3 = rnd();
    if (r1 > 0.62) continue;
    const off = 1 + r2 * 7;
    const x = p[0] + nx * off, y = p[1] + ny * off;
    if (kind === 'water' ? r3 < 0.5 : r3 < 0.7) {
      // пучок травы
      ctx.strokeStyle = r3 < 0.25 ? 'rgba(78,98,52,0.85)' : 'rgba(36,56,32,0.9)';
      ctx.lineWidth = 1.6;
      for (let k = 0; k < 3; k++) {
        const ang = -Math.PI / 2 + (k - 1) * 0.5 + (r2 - 0.5) * 0.5;
        const len = 6 + r1 * 9;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len); ctx.stroke();
      }
    } else {
      ctx.fillStyle = kind === 'stone' ? 'rgba(96,98,96,0.8)' : 'rgba(112,96,76,0.85)';
      ctx.beginPath(); ctx.ellipse(x, y, 2 + r1 * 3, 1.6 + r2 * 2, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

/** v0.37.0: town canal — calm blue-green water between dressed stone banks (no mud, no reeds). */
function paintCanal(ctx, w, c, img, index) {
  const poly = w.poly;
  ctx.save();
  ctx.lineJoin = 'round';
  pathPoly(ctx, poly);
  ctx.fillStyle = '#3f6b70'; ctx.fill();
  ctx.save();
  ctx.clip();
  ctx.globalAlpha = 0.35; ctx.fillStyle = pattern(ctx, img, '#3f6b70'); ctx.fill(); ctx.globalAlpha = 1;
  const b = w.bounds, mid = (b.y + b.y1) / 2;
  const g = ctx.createLinearGradient(0, b.y, 0, b.y1);
  g.addColorStop(0, 'rgba(14,34,38,0.55)'); g.addColorStop(0.35, 'rgba(70,120,124,0)'); g.addColorStop(1, 'rgba(120,170,166,0.25)');
  ctx.fillStyle = g; ctx.fillRect(c.x, b.y, c.w, b.y1 - b.y);
  const cell = 64;
  for (let gx = Math.floor(c.x / cell); gx <= Math.floor((c.x + c.w) / cell); gx++) {
    for (let k = 0; k < 2; k++) {
      const r = mulberry32((gx * 73856093) ^ (k * 19349663) ^ (index * 83492791));
      const x = gx * cell + r() * cell, y = mid + (r() - 0.5) * (b.y1 - b.y) * 0.6, len = 12 + r() * 20;
      ctx.strokeStyle = `rgba(214,236,230,${0.12 + r() * 0.14})`; ctx.lineWidth = 1.6; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x - len / 2, y); ctx.quadraticCurveTo(x, y - 2, x + len / 2, y); ctx.stroke();
    }
  }
  ctx.restore();
  // dressed stone kerb with a dark joint and a sunlit top edge
  pathPoly(ctx, poly);
  ctx.strokeStyle = '#4f4537'; ctx.lineWidth = 20; ctx.stroke();
  ctx.strokeStyle = '#c3b694'; ctx.lineWidth = 14; ctx.stroke();
  ctx.strokeStyle = 'rgba(242,228,196,0.6)'; ctx.lineWidth = 3; ctx.stroke();
  ctx.setLineDash([2, 38]); ctx.strokeStyle = 'rgba(96,84,66,0.7)'; ctx.lineWidth = 14; ctx.stroke(); ctx.setLineDash([]);
  ctx.restore();
}

function paintWater(ctx, w, c, img, index) {
  if (w.urban) return paintCanal(ctx, w, c, img, index);
  const poly = w.poly;
  ctx.save();
  ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  // вязкий берег: тёмный ил, потом светлее
  pathPoly(ctx, poly);
  ctx.shadowColor = 'rgba(14,12,6,0.6)'; ctx.shadowBlur = 26;
  ctx.fillStyle = 'rgba(40,34,20,0.9)'; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(52,44,26,0.75)'; ctx.lineWidth = 30; ctx.stroke();
  ctx.strokeStyle = 'rgba(82,72,44,0.55)'; ctx.lineWidth = 18; ctx.stroke();
  // вода
  pathPoly(ctx, poly);
  ctx.fillStyle = pattern(ctx, img, '#1f4a4c'); ctx.fill();
  ctx.save();
  ctx.clip();
  // мелководье у берега светлее, глубина — темнее
  ctx.strokeStyle = 'rgba(120,150,104,0.22)'; ctx.lineWidth = 46; ctx.stroke();
  ctx.strokeStyle = 'rgba(150,172,116,0.22)'; ctx.lineWidth = 22; ctx.stroke();
  ctx.strokeStyle = 'rgba(8,24,28,0.5)'; ctx.lineWidth = 6; ctx.stroke();
  // блики: детерминированные штрихи по сетке мира
  const cell = 70;
  const b = w.bounds;
  const gx0 = Math.max(Math.floor(c.x / cell), Math.floor(b.x / cell)), gx1 = Math.min(Math.floor((c.x + c.w) / cell), Math.floor(b.x1 / cell));
  const gy0 = Math.max(Math.floor(c.y / cell), Math.floor(b.y / cell)), gy1 = Math.min(Math.floor((c.y + c.h) / cell), Math.floor(b.y1 / cell));
  ctx.lineWidth = 1.8; ctx.lineCap = 'round';
  for (let gy = gy0; gy <= gy1; gy++) {
    for (let gx = gx0; gx <= gx1; gx++) {
      const r = mulberry32((gx * 73856093) ^ (gy * 19349663) ^ (index * 83492791));
      if (r() > 0.45) continue;
      const x = gx * cell + r() * cell, y = gy * cell + r() * cell, len = 14 + r() * 22;
      ctx.strokeStyle = `rgba(190,224,214,${0.1 + r() * 0.12})`;
      ctx.beginPath(); ctx.moveTo(x - len / 2, y); ctx.quadraticCurveTo(x, y - 2.5, x + len / 2, y); ctx.stroke();
    }
  }
  ctx.restore();
  pathPoly(ctx, poly);
  ctx.strokeStyle = 'rgba(16,30,28,0.55)'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.restore();
  fringe(ctx, poly, 7000 + index, 'water');
}

function paintRoadBase(ctx, r) {
  if (r.borderless) return;
  ctx.save();
  ctx.lineJoin = 'round';
  pathPoly(ctx, r.poly);
  ctx.shadowColor = r.kind === 'stone' ? 'rgba(10,14,8,0.65)' : 'rgba(28,18,8,0.6)';
  ctx.shadowBlur = 24;
  ctx.fillStyle = 'rgba(40,28,14,0.8)'; ctx.fill();
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
  if (r.verge) { ctx.restore(); return; }
  if(r.urban){
    ctx.strokeStyle='rgba(62,53,40,0.8)';ctx.lineWidth=14;ctx.stroke();
    ctx.restore();return;
  }
  // утоптанный край — землистая кайма, переходящая в траву
  ctx.strokeStyle = r.kind === 'stone' ? 'rgba(48,56,38,0.55)' : 'rgba(78,58,32,0.5)';
  ctx.lineWidth = 16; ctx.stroke();
  ctx.restore();
}

function paintRoadFill(ctx, r, img) {
  ctx.save();
  ctx.lineJoin = 'round';
  pathPoly(ctx, r.poly);
  ctx.fillStyle = pattern(ctx, img, r.kind === 'stone' ? '#5d6068' : '#7b5a3a',r.tileScale||1); ctx.fill();
  if (r.verge) {
    // Общая тёплая охра для всей площади, но не столь светлая, как городская плитка.
    ctx.fillStyle = 'rgba(57,42,37,.28)';
    ctx.fill();
  }
  // Urban paving has its own restrained palette; no muddy green veil over the painted limestone.
  ctx.restore();
}

const joinsRoad = (a, b) => a !== b && (a.seamless || b.seamless) &&
  (a.kind === b.kind || (a.seamless && b.seamless));
const overlapsRoad = (a, b) => a.bounds.x <= b.bounds.x1 + MARGIN && a.bounds.x1 >= b.bounds.x - MARGIN &&
  a.bounds.y <= b.bounds.y1 + MARGIN && a.bounds.y1 >= b.bounds.y - MARGIN;

/** Clip away adjoining roads, including the stone-to-dirt junction outside the city.
 * Separate even-odd clips also work for three-way overlaps, unlike a single even-odd union.
 * Fills share world-space texture coordinates, including across chunk boundaries.
 */
function paintRoadEdge(ctx, r, roads, chunk, index) {
  if (r.borderless) return;
  ctx.save();
  for (const other of roads) {
    if (!joinsRoad(r, other) || !overlapsRoad(r, other)) continue;
    pathPoly(ctx, other.poly);
    ctx.rect(chunk.x - MARGIN, chunk.y - MARGIN, chunk.w + MARGIN * 2, chunk.h + MARGIN * 2);
    ctx.clip('evenodd');
  }
  ctx.save();
  pathPoly(ctx, r.poly);
  ctx.clip();
  ctx.lineJoin = 'round';
  const stone = r.kind === 'stone';
  if (r.verge) {
    // Полупрозрачный мох на краях вместо жёсткой чёрной обводки.
    for (const [width, alpha] of [[32, .14], [20, .21], [10, .33], [5, .42]]) {
      ctx.strokeStyle = `rgba(46,57,33,${alpha})`;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    ctx.restore();
    fringe(ctx, r.poly, 3000 + index * 31, 'dirt');
    ctx.restore();
    return;
  }
  if(r.urban){
    ctx.strokeStyle='#6e6250';ctx.lineWidth=19;ctx.stroke();
    ctx.strokeStyle='#c4b391';ctx.lineWidth=13;ctx.stroke();
    ctx.strokeStyle='rgba(240,220,176,0.55)';ctx.lineWidth=3;ctx.stroke();
    ctx.restore();ctx.restore();return;
  }
  ctx.strokeStyle = stone ? 'rgba(24,38,20,0.5)' : 'rgba(44,28,12,0.42)'; ctx.lineWidth = 22; ctx.stroke();
  ctx.strokeStyle = stone ? 'rgba(14,22,12,0.5)' : 'rgba(30,18,8,0.4)'; ctx.lineWidth = 8; ctx.stroke();
  ctx.restore();
  fringe(ctx, r.poly, 3000 + index * 31, stone ? 'stone' : 'dirt');
  ctx.restore();
}

/**
 * Рисует на ctx кусок мира chunk {x,y,w,h}. ctx уже имеет размер chunk.w × chunk.h.
 * imgs: { dirt, stone, water } — картинки текстур (или null: тогда однотонная заливка).
 */
export function paintTerrainChunk(ctx, chunk, terrain, imgs = {}, createCanvas = null) {
  ctx.save();
  ctx.clearRect(0, 0, chunk.w, chunk.h);
  ctx.translate(-chunk.x, -chunk.y);
  terrain.waters.forEach((w, i) => { if (touches(w.bounds, chunk)) paintWater(ctx, w, chunk, imgs.water, w.n ?? i); });
  const roads = terrain.roads.map((r, i) => [r, r.n ?? i]).filter(([r]) => touches(r.bounds, chunk));
  roads.forEach(([r]) => paintRoadBase(ctx, r));
  const joined = roads.map(([r]) => r);
  let blendCanvas;
  roads.forEach(([r, i]) => {
    const img = imgs[r.texture] || (r.kind === 'stone' ? imgs.stone : imgs.dirt);
    const dirt = r.kind === 'stone' ? joined.filter(other => other.kind === 'dirt' && joinsRoad(r, other) && overlapsRoad(r, other)) : [];
    // Cut the rounded stone end back to the dirt lane, with a short feathered transition.
    // A separate chunk-sized layer keeps destination-out from erasing the underlying lane.
    if (dirt.length && createCanvas) {
      blendCanvas ||= createCanvas(chunk.w, chunk.h);
      blendCanvas.width = chunk.w; blendCanvas.height = chunk.h;
      const layer = blendCanvas.getContext('2d');
      layer.save(); layer.translate(-chunk.x, -chunk.y);
      paintRoadFill(layer, r, img);
      layer.restore(); layer.save();
      layer.globalCompositeOperation = 'destination-out';
      layer.fillStyle = '#000'; layer.shadowColor = '#000'; layer.shadowBlur = 14;
      for (const other of dirt) {
        pathPoly(layer, other.poly.map(([x, y]) => [x - chunk.x, y - chunk.y])); layer.fill();
      }
      layer.restore();
      ctx.drawImage(blendCanvas, chunk.x, chunk.y);
    } else paintRoadFill(ctx, r, img);
    if (!r.seamless) paintRoadEdge(ctx, r, joined, chunk, i);
  });
  roads.forEach(([r, i]) => { if (r.seamless) paintRoadEdge(ctx, r, joined, chunk, i); });
  ctx.restore();
}

/** Задевает ли прямоугольник линии (с тенью и бахромой) кусок мира. */
export const chunkTouches = (bounds, chunk) => touches(bounds, chunk);

/**
 * Прямоугольники линий, которые изменились между двумя построениями (было и стало).
 * Кусок рисуется только из линий, которые его задевают, поэтому после правки в редакторе
 * достаточно перерисовать куски под старым и новым положением изменённых линий.
 */
export function changedTerrainBounds(before, after) {
  const sig = s => JSON.stringify([s.kind, s.type, s.seamless, s.borderless, s.urban, s.texture, s.tileScale, s.n, s.poly]);
  const out = [];
  for (const list of ['roads', 'waters']) {
    const a = new Map(before[list].map(s => [s.id, s])), b = new Map(after[list].map(s => [s.id, s]));
    for (const id of new Set([...a.keys(), ...b.keys()])) {
      const x = a.get(id), y = b.get(id);
      if (x && y && sig(x) === sig(y)) continue;
      if (x) out.push(x.bounds);
      if (y) out.push(y.bounds);
    }
  }
  return out;
}

/** Список кусков, в которые что-то попадает: [{ cx, cy, x, y, w, h }]. */
export function terrainChunks(terrain, worldW, worldH, size = CHUNK) {
  const shapes = [...terrain.roads, ...terrain.waters];
  const out = [];
  for (let cy = 0; cy * size < worldH; cy++) {
    for (let cx = 0; cx * size < worldW; cx++) {
      const c = { cx, cy, x: cx * size, y: cy * size, w: Math.min(size, worldW - cx * size), h: Math.min(size, worldH - cy * size) };
      if (shapes.some(s => touches(s.bounds, c))) out.push(c);
    }
  }
  return out;
}
