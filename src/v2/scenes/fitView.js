/**
 * src/v2/scenes/fitView.js — экран телефона во всю высоту (как в основной ветке).
 *
 * Игра запускается в режиме EXPAND: ширина остаётся 540, а на вытянутых телефонах (9:19.5)
 * высота растёт до ~1170. Мир (карта главы, поляны) просто показывает больше. Сцены с раскладкой
 * 540×960 (бой, крыльцо) ставят эту раскладку по центру, а фон растягивают «под обрез» на весь экран.
 */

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
    cam.setScroll(-(w - BASE_W) / 2, -(h - BASE_H) / 2);
    if (cover) {
      const k = Math.max(w / BASE_W, h / BASE_H);
      cover.setPosition(BASE_W / 2, BASE_H / 2).setDisplaySize(BASE_W * k, BASE_H * k);
    }
  });
}
