/**
 * src/v2/scenes/fitView.js — экран как в основной игре: 720 логических точек в ширину (9:16 → 720×1280).
 *
 * Игра запускается в режиме EXPAND: ширина 720, на вытянутых телефонах (9:19.5) высота растёт до ~1560.
 * Герой ростом 122 точки — как в основной игре (120), на телефоне шириной 390 px это около 65 px.
 * Мир (карта главы) просто показывает больше. Сцены с раскладкой 540×960 (бой, крыльцо) приближаются
 * по ширине экрана и стоят по центру, фон растягивается «под обрез» на весь экран.
 */

export const VIEW_W = 720;
export const VIEW_H = 1280;
export const BASE_W = 540;
export const BASE_H = 960;

/** Подписка на смену размера экрана, снимается при выключении сцены. */
export function onViewResize(scene, fn) {
  const handler = () => fn(scene.scale.width, scene.scale.height);
  scene.scale.on('resize', handler);
  scene.events.once('shutdown', () => scene.scale.off('resize', handler));
  handler();
}

/**
 * Раскладка 540×960 по центру экрана. cover — картинка фона, растягивается так, чтобы закрыть
 * весь экран без полос (лишнее обрезается по краям).
 */
export function centerFixedLayout(scene, { cover = null } = {}) {
  const cam = scene.cameras.main;
  onViewResize(scene, (w, h) => {
    const z = w / BASE_W; // раскладка 540 во всю ширину экрана
    scene.baseZoom = z;
    cam.setZoom(z);
    cam.centerOn(BASE_W / 2, BASE_H / 2);
    if (cover) {
      const k = Math.max(w / z / BASE_W, h / z / BASE_H);
      cover.setPosition(BASE_W / 2, BASE_H / 2).setDisplaySize(BASE_W * k, BASE_H * k);
    }
  });
}
