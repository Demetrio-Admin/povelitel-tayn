/**
 * src/next/dom/frame.js — слой DOM прототипа (#v2-frame > #v2-ui) точно поверх холста Phaser.
 * Стили прототипа считают размеры в долях ширины кадра (--u = 100cqw / 720), поэтому кадр повторяет
 * видимый прямоугольник холста при любом размере окна и повороте телефона.
 */
export function bindDomFrame(game, frame) {
  if (!frame) return () => {};
  const sync = () => {
    const c = game.canvas;
    if (!c) return;
    const r = c.getBoundingClientRect();
    Object.assign(frame.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  };
  sync();
  game.scale.on('resize', sync);
  window.addEventListener('resize', sync);
  window.visualViewport?.addEventListener('resize', sync);
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(sync) : null;
  ro?.observe(game.canvas);
  const timer = setInterval(sync, 1000);   // страховка: перестройка раскладки без событий (клавиатура, панель браузера)
  return () => { clearInterval(timer); ro?.disconnect(); window.removeEventListener('resize', sync); game.scale.off('resize', sync); };
}
