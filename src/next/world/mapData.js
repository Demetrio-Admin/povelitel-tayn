import { cityMapData, CITY_POSITIONS, legacyCityPoint } from '../config/city.plan.js';
// Данные карты: базовая расстановка + правки из редактора. Без Phaser и DOM.
import { PROPS as RAW_PROPS } from '../config/world.props.js';
import { EDITS } from '../config/world.edits.js';
import { ROADS, WATERS } from '../config/world.terrain.js';
import { COLLIDERS, CLEARINGS, GROUND } from '../config/world.layout.js';
import { PROP_DEFS } from './propDefs.js';
import { WORLD_DECOR } from './decorData.js';
import { graveyardMapData, legacyGraveyardPoint, withoutLegacyGraveyard } from '../config/graveyard.plan.js';
import { frostwoodMapData, legacyFrostwoodPoint, withoutLegacyFrostwood } from '../config/frostwood.plan.js';
import { chapter1MapData, LEGACY_FOREST_COLS, LEGACY_FOREST_TERRAIN, legacyForestProp } from '../config/chapter1.plan.js';
import { CH1_RELOCATED } from '../config/world.layout.js';

/** Этап 7: фигуры и рисунки главы 1 (ch1_…) не трогают фильтры старого города (x 1800–3600) и старого леса. */
const isCh1 = (o) => String(o?.id || '').startsWith('ch1_');
/** Деревья-заполнители старой восточной границы леса, которые теперь стояли бы в калитке двора и на тропе к Поляне 2. */
const oldEastFill = (p) => p.x >= 1720 && p.x < 1800 && p.y >= 4000 && p.y < 4900;
/** Правка редактора старого леса (дорога, вода, стена), которой больше нет. */
const legacyForestPatch = (id) => LEGACY_FOREST_COLS.has(id) || LEGACY_FOREST_TERRAIN.has(id);

/**
 * v0.10.0: базовая расстановка без твёрдых объектов на полянах CLEARINGS (поляна узла за воротами).
 * Цветы и деревья-заполнители остаются; правки редактора (EDITS) накладываются уже на этот список.
 */
const inClearing = (p) => CLEARINGS.some(r => p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h);
const LEGACY_PROPS = [...RAW_PROPS.filter(p => !(inClearing(p) && !p.fill && PROP_DEFS[p.k]?.solid)), ...WORLD_DECOR];
const oldCityRect = r => r.x >= 1800 && r.x < 3600 && r.y + (r.h || 0) >= 1300;
export const PROPS = [
  ...LEGACY_PROPS.filter(p => !legacyCityPoint(p) && !legacyGraveyardPoint(p) && !legacyFrostwoodPoint(p) && !legacyForestProp(p) && !oldEastFill(p)),
  ...cityMapData().props,
  ...chapter1MapData().props,   // этап 7: край главы 1
];

export const DRAFT_KEY = 'koldovstvo_next_map_draft_v1';

const norm = (p) => ({ ...p, f: p.f ? 1 : 0, s: p.s || 1 });
const clean = (p) => {
  const o = { ...p };
  if (!o.f) delete o.f;
  if (!o.s || Math.abs(o.s - 1) < 0.005) delete o.s;
  return o;
};

/** Накладывает правки на базовую расстановку. Возвращает новый массив, исходный не меняется. */
export function applyEdits(base, edits) {
  const e = edits || {};
  const patches = e.props || {};
  const out = [];
  for (const p of base) {
    const patch = patches[p.id];
    if (patch === null) continue;
    out.push(patch ? clean({ ...p, ...patch }) : { ...p });
  }
  for (const a of e.add || []) out.push(clean({ ...a }));
  return out;
}

/** Правки, которые превращают base в current (только отличия). */
export function diffEdits(base, current, pos = {}) {
  const byId = new Map(base.map(p => [p.id, norm(p)]));
  const props = {};
  const add = [];
  const seen = new Set();
  for (const c of current) {
    const b = byId.get(c.id);
    if (!b) { add.push(clean({ ...c })); continue; }
    seen.add(c.id);
    const n = norm(c);
    const patch = {};
    for (const k of ['x', 'y', 'f', 's']) if (Math.abs((n[k] ?? 0) - (b[k] ?? 0)) > (k === 's' ? 0.004 : 0.4)) patch[k] = n[k];
    for (const k of ['k','a','l','solid','light','tint','alpha','w','h','fill']) {
      // For collision, an absent override uses the asset's native footprint;
      // explicit null means walkable and must survive export/reload.
      const value=k==='solid'?n[k]:n[k]??null,original=k==='solid'?b[k]:b[k]??null;
      if (JSON.stringify(value) !== JSON.stringify(original)) patch[k] = k==='solid'&&value===undefined?'auto':value??null;
    }
    if (Object.keys(patch).length) props[c.id] = patch;
  }
  for (const id of byId.keys()) if (!seen.has(id)) props[id] = null;
  return { v: 1, layout: 2, props, add, pos: { ...pos } };
}

/** Сдвигает интерактивные объекты и врагов по pos { id: {x, y} }; связанные точки (target, panOnOpen) едут вместе. */
export function applyPos(list, pos = {}) {
  return list.filter(cfg => pos[cfg.id] !== null).map((cfg) => {
    const m = pos[cfg.id];
    const dx = m?.x != null ? m.x - cfg.x : 0, dy = m?.y != null ? m.y - cfg.y : 0;
    const out = { ...cfg, ...(m || {}) };
    if (!m || (!dx && !dy)) return out; // всегда копия: редактор меняет cfg, а исходные данные трогать нельзя
    out.x = cfg.x + dx; out.y = cfg.y + dy;
    if (cfg.target && cfg.kind !== 'room_door') out.target = { x: cfg.target.x + dx, y: cfg.target.y + dy };
    if (cfg.approach) out.approach = { x: cfg.approach.x + dx, y: cfg.approach.y + dy };
    if (cfg.panOnOpen) out.panOnOpen = { x: cfg.panOnOpen.x + dx, y: cfg.panOnOpen.y + dy };
    return out;
  });
}

/** Только реально изменённые позиции относительно исходной раскладки. */
export function diffPos(list, current) {
  const out = {};
  const base = new Map(list.map(c => [c.id, c]));
  for (const [id, m] of Object.entries(current)) {
    const b = base.get(id);
    if (!b) continue;
    if (m === null) { out[id] = null; continue; }
    const patch = {};
    for (const k of ['x','y','texture','editorStyle']) {
      if(k==='editorStyle' && m[k] && !Object.keys(m[k]).length && !b[k])continue;
      if (m[k] !== undefined && JSON.stringify(m[k]) !== JSON.stringify(b[k])) patch[k] = k === 'x' || k === 'y' ? Math.round(m[k]) : clone(m[k]);
    }
    if (Object.keys(patch).length) out[id] = patch;
  }
  return out;
}

// ---------------------------------------------------------------- дороги, вода и стены
// Базовые фигуры лежат в world.terrain.js и world.layout.js, правки — в EDITS.roads / waters / cols:
//   { id: полное_описание | null } — изменённая или новая фигура целиком, null — удалена.
// Стены (COLLIDERS) не имеют id в исходнике, поэтому базовым достаётся c0, c1… по порядку в списке (порядок не менять!).
// Каждой фигуре кладётся n: у базовых это место в списке, у новых — своё, сохранённое в правках. По n считается
// «дрожание» краёв, так что удаление одной дороги не меняет вид остальных.

const clone = (v) => JSON.parse(JSON.stringify(v));

// Базовые фигуры не меняются, а cityMapData() строит весь город заново (~0,3 с). Раньше это повторялось
// при каждой правке в редакторе (сравнение с базой для черновика) — теперь база считается один раз.
let BASE_TERRAIN = null, BASE_SHARED = null;
const baseTerrainJson = () => (BASE_TERRAIN ||= JSON.stringify(buildBaseTerrain()));
/** Та же база только для чтения (сравнение в diffTerrain): без копирования на каждую правку. */
const baseTerrainShared = () => (BASE_SHARED ||= JSON.parse(baseTerrainJson()));

/** Базовые списки с id и номером шума. Каждый раз новые копии: редактор их меняет. */
export function baseTerrain() { return JSON.parse(baseTerrainJson()); }

function buildBaseTerrain() {
  const city=cityMapData();
  const graveyard=graveyardMapData();
  const frostwood=frostwoodMapData();
  const ch1=chapter1MapData();   // этап 7: край главы 1 на месте старого леса
  return {
    roads: [...ROADS.map((r,i)=>({...clone(r),n:i})).filter(r => !r.pts?.some(p => p[0]>=1800 && p[0]<3600) && !LEGACY_FOREST_TERRAIN.has(r.id)),
      ...city.roads.map((r,i)=>({...clone(r),n:100+i})),...ch1.roads.map((r,i)=>({...clone(r),n:300+i}))],
    waters: [...WATERS.map((w,i)=>({...clone(w),n:i})).filter(w=>!LEGACY_FOREST_TERRAIN.has(w.id)),...(city.waters||[]).map((w,i)=>({...clone(w),n:200+i})),...ch1.waters.map((w,i)=>({...clone(w),n:400+i}))],
    cols: [...COLLIDERS.map((c,i)=>({...clone(c),id:`c${i}`})).filter(c=>!oldCityRect(c) && !LEGACY_FOREST_COLS.has(c.id)).map(withoutLegacyGraveyard).filter(Boolean).map(withoutLegacyFrostwood).filter(Boolean),...city.colliders,...graveyard.colliders,...frostwood.colliders,...clone(ch1.colliders)],
    grounds: [...GROUND.map((g,i)=>({...clone(g),id:`g${i}`})).filter(g=>!oldCityRect(g) && !legacyGraveyardPoint(g) && !legacyFrostwoodPoint(g)),...city.grounds,...graveyard.grounds,...frostwood.grounds,...ch1.grounds],
  };
}

/** base + правки по id. Результат — новые копии. Порядок: базовые как были, новые в конец. */
export function applyListEdits(base, patches = {}) {
  const out = [];
  const seen = new Set();
  for (const b of base) {
    seen.add(b.id);
    const p = patches[b.id];
    if (p === null) continue;
    out.push(clone(p || b));
  }
  for (const [id, p] of Object.entries(patches)) if (p && !seen.has(id)) out.push(clone(p));
  return out;
}

export function applyTerrainEdits(edits) {
  const b = baseTerrain(), e = { ...(edits || {}) };
  if(e.layout!==2)for(const k of ['cols','grounds'])e[k]=Object.fromEntries(Object.entries(e[k]||{}).filter(([,v])=>!v || isCh1(v) || !oldCityRect(v)));
  if(e.layout!==2)for(const k of ['roads','waters'])e[k]=Object.fromEntries(Object.entries(e[k]||{}).filter(([,v])=>!v || isCh1(v) || !v.pts?.some(p=>p[0]>=1800 && p[0]<3600)));
  // этап 7: правки дорог, воды и стен старого леса не возвращают их (иначе applyListEdits добавил бы их как новые)
  for(const k of ['roads','waters','cols'])e[k]=Object.fromEntries(Object.entries(e[k]||{}).filter(([id])=>!legacyForestPatch(id)));
  return {
    roads: applyListEdits(b.roads, e.roads),
    waters: applyListEdits(b.waters, e.waters),
    colliders: applyListEdits(b.cols, e.cols),
    grounds: applyListEdits(b.grounds, e.grounds),
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Отличия current от base: { id: описание | null }. */
export function diffList(base, current) {
  const out = {};
  const byId = new Map(base.map(b => [b.id, b]));
  const seen = new Set();
  for (const c of current) {
    seen.add(c.id);
    const b = byId.get(c.id);
    if (!b || !same(b, c)) out[c.id] = clone(c);
  }
  for (const id of byId.keys()) if (!seen.has(id)) out[id] = null;
  return out;
}

/** Правки дорог, воды и стен для файла; пустые разделы не пишутся, чтобы файл не раздувался. */
export function diffTerrain({ roads, waters, colliders, grounds }) {
  const b = baseTerrainShared();
  const out = {};
  const r = diffList(b.roads, roads), w = diffList(b.waters, waters), c = diffList(b.cols, colliders);
  if (Object.keys(r).length) out.roads = r;
  if (Object.keys(w).length) out.waters = w;
  if (Object.keys(c).length) out.cols = c;
  if (grounds) { const g = diffList(b.grounds, grounds); if (Object.keys(g).length) out.grounds = g; }
  return out;
}

/**
 * Сколько записей отличается между двумя наборами правок (результатами diffEdits + diffTerrain).
 * Редактор так считает правки, которых ещё нет в файле игры world.edits.js.
 */
export function countEditDiff(a = {}, b = {}) {
  let n = 0;
  for (const k of ['props', 'pos', 'roads', 'waters', 'cols', 'grounds']) {
    const x = a[k] || {}, y = b[k] || {};
    for (const id of new Set([...Object.keys(x), ...Object.keys(y)])) if (JSON.stringify(x[id]) !== JSON.stringify(y[id])) n++;
  }
  const ax = new Map((a.add || []).map(p => [p.id, JSON.stringify(p)])), bx = new Map((b.add || []).map(p => [p.id, JSON.stringify(p)]));
  for (const id of new Set([...ax.keys(), ...bx.keys()])) if (ax.get(id) !== bx.get(id)) n++;
  return n;
}

export function loadDraft(storage) {
  try {
    const raw = storage?.getItem(DRAFT_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw);
    return d && d.v === 1 ? d : null;
  } catch (e) { return null; }
}

export function saveDraft(storage, edits) {
  try { storage?.setItem(DRAFT_KEY, JSON.stringify(edits)); return true; } catch (e) { return false; }
}

export function clearDraft(storage) { try { storage?.removeItem(DRAFT_KEY); } catch (e) { /* ignore */ } }

/** Файл world.edits.js для вставки в репозиторий. */
export function exportEditsFile(edits) {
  return `// Правки карты, сделанные в редакторе (?edit → «Скачать»). Заменяйте файл целиком.\n// props: параметры рисунков/размер/слой/коллизия или null (удалён); add — новые рисунки; pos — позиция/рисунок/стиль сюжетных объектов, null (удалён).\n// grounds — участки пола; roads / waters / cols: { id: полное описание | null } — дороги, вода и стены (коллизии), изменённые, новые или удалённые.\nexport const EDITS = ${JSON.stringify(edits)};\n`;
}

/** Import only the JSON assignment emitted by the editor; never execute uploaded JavaScript. */
export function parseEditsFile(text) {
  const source = text.trim();
  const match = source.match(/export\s+const\s+EDITS\s*=\s*([\s\S]+?);?\s*$/);
  const data = JSON.parse(match ? match[1].replace(/;\s*$/, '') : source);
  if (!data || data.v !== 1 || typeof data !== 'object') throw new Error('Нужен файл правок карты версии 1.');
  for (const key of ['props','pos','roads','waters','cols','grounds']) {
    if (data[key] != null && (typeof data[key] !== 'object' || Array.isArray(data[key]))) throw new Error(`Неверный раздел ${key}.`);
  }
  if (data.add != null && !Array.isArray(data.add)) throw new Error('Неверный список добавленных объектов.');
  return data;
}

/**
 * Что показывать в игре: committed (world.edits.js) или черновик редактора.
 * useDraft — режим ?edit или ?draft: берём черновик из localStorage, если он есть.
 */
export function resolveMap({ storage = null, useDraft = false } = {}) {
  const draft = useDraft ? loadDraft(storage) : null;
  const edits = draft || EDITS;
  const pos={...CITY_POSITIONS};
  for(const [id,p] of Object.entries(edits.pos||{})){if(p===null){pos[id]=null;continue;}const patch={...p};if(CITY_POSITIONS[id] && edits.layout!==2){delete patch.x;delete patch.y;}pos[id]={...pos[id],...patch};}
  for(const id of Object.keys(CH1_RELOCATED))if(pos[id]){delete pos[id].x;delete pos[id].y;}   // этап 7: переехавшие из старого леса
  return { base: PROPS, edits, props: applyEdits(PROPS, edits).filter(p=>edits.layout===2 || isCh1(p) || !legacyCityPoint(p)), pos, ...applyTerrainEdits(edits), fromDraft: !!draft };
}
