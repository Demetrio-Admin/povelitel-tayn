// На слабом GPU Phaser сглаживает, например, кадр в 450 мс до 17 мс.
// Для физики это правильно. Короткий сюжетный переход при этом не должен
// растягиваться на минуту. Берём метку реального кадра, а не сумму delta.
// В фоне и у спящей сцены нет update, а при перезапуске снимаем подписку.
export function afterFrameMs(scene, delay, run) {
  const end = scene.time.now + delay;
  const cancel = () => {
    scene.events.off('update', tick);
    scene.events.off('shutdown', cancel);
  };
  function tick(now) {
    if (now < end) return;
    cancel();
    run();
  }
  scene.events.on('update', tick);
  scene.events.once('shutdown', cancel);
  return cancel;
}

// Обычно переход заканчивает сама камера. Если она занята или сильно
// отстаёт, продолжаем на первом активном кадре после оговорённого запаса.
export function fadeThen(scene, duration, run) {
  const camera = scene.cameras.main;
  const finish = () => {
    cancel();
    run();
  };
  const cancelTimer = afterFrameMs(scene, duration + 250, finish);
  const cancel = () => {
    cancelTimer();
    camera.off('camerafadeoutcomplete', finish);
    scene.events.off('shutdown', cancel);
  };
  scene.events.once('shutdown', cancel);
  camera.once('camerafadeoutcomplete', finish);
  camera.fadeOut(duration, 0, 0, 0);
}
