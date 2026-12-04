/**
 * src/v2/world/gladeLayout.js — раскладка Полян v2 без зависимостей от Phaser (общая для сцены и Node-тестов).
 *
 * Данные — config/glade-layouts.json (мир 960×1440). Живописная картина поляны из пакета 3 включается
 * флагом manifest.assets[bgKey].paintedGlade; до неё сцена собирает запасной тайловый террейн
 * из тех же тропы, площадок и воды, что и схема для художника (tools/art/glade-schemes.py).
 */

/** '#rrggbb' → 0xrrggbb для Phaser. */
export const hex = (c) => (typeof c === 'string' ? parseInt(c.replace('#', ''), 16) : c);
export const withHexColors = (spec) => ({
  ...spec,
  ...(spec.glowColor ? { glowColor: hex(spec.glowColor) } : {}),
});

/** Ключ фона поляны с учётом моральной развилки Поляны 4. */
export function gladeBgKey(layout, chapterChoice) {
  return layout.bgByChoice?.[chapterChoice] || layout.bgKey;
}

/** Фон поляны — цельная картина из арт-пакета (иначе — запасной тайловый террейн). */
export function isPaintedGlade(manifest, bgKey) {
  return manifest.assets[bgKey]?.paintedGlade === true;
}

/** Пруд — непроходимый: эллипс воды приближаем тремя прямоугольниками. */
export function waterBlocks(water = []) {
  const out = [];
  for (const w of water) {
    const top = w.y - w.ry;
    const band = w.ry * 0.35;
    out.push(
      { x: w.x, y: Math.round(top + band), w: Math.round(w.rx * 1.43), h: Math.round(band) },
      { x: w.x, y: Math.round(w.y + w.ry - band), w: Math.round(w.rx * 1.9), h: Math.round(2 * w.ry - 2 * band) },
      { x: w.x, y: Math.round(w.y + w.ry), w: Math.round(w.rx * 1.43), h: Math.round(band) },
    );
  }
  return out;
}

/** Запасной тайловый террейн, собранный из той же раскладки, что и схема для художника. */
export function fallbackTerrain(layout, chapterChoice) {
  const fb = layout.fallback;
  const look = fb.byChoice ? (fb.byChoice[chapterChoice || 'dusk'] || fb.byChoice.dusk) : fb;
  const pathTile = fb.pathTile || 'tile_dirt';
  return {
    groundTile: look.groundTile || 'tile_grass',
    ...(look.groundTint ? { groundTint: hex(look.groundTint) } : {}),
    ...(look.overlayShade ? { overlayShade: look.overlayShade } : {}),
    clearings: layout.clearings.map((c) => ({ tile: pathTile, x: c.x, y: c.y, rx: c.rx, ry: c.ry })),
    paths: [layout.path, ...(layout.branches || [])].map((p) => ({ tile: pathTile, width: p.width, points: p.points })),
    ponds: (layout.water || []).map((w) => ({ tile: fb.waterTile || 'tile_water', x: w.x, y: w.y, rx: w.rx, ry: w.ry })),
  };
}
