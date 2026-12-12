import { COLORS } from '../config/game.config.js';

/** Выбор на месте, без таймера и автоподстановки. Только подтверждённое решение меняет мир. */
export function tryMagic(obj, trial, color, resolve) {
  if (!trial) return resolve();
  const sc = obj.scene;
  sc.dialog({
    title: obj.cfg.label || obj.title, text: trial.text, color, vertical: true,
    buttons: [
      ...trial.choices.map(({ label, fx, miss }) => ({
        label,
        onClick: () => {
          if (obj.removed || !obj.sprite.active || obj.busy || obj.isDone()) return;
          if (fx) sc.castFx?.(obj.x, obj.baseY - 38, COLORS[fx] || color);
          if (!miss) return resolve();
          obj.react(COLORS.neutral, 1.04);
          sc.toast(miss, color);
        },
      })),
      { label: 'Отойти', cancel: true },
    ],
  });
}
