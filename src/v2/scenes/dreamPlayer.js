/**
 * src/v2/scenes/dreamPlayer.js — утренний сон-мультфильм на движке (этап 9, дизайн v3.3: 7.2).
 *
 * По образцу заставки HubScene._playColdOpen: из темноты проступает картина-воспоминание, камера
 * медленно плывёт к главному, слоями расходится сиреневый туман, летят мотыльки и снежинки, мерцает
 * свеча или луна; проявляется одна строка подписи и тает; картина сворачивается в лунную каплю,
 * капля падает в руку героя. Касание пропускает сон. Нужна одна картина: движение собрано из приёмов.
 * Ничего не рисует в мире: все объекты прикреплены к экрану (scrollFactor 0) и уничтожаются в конце.
 */

import Phaser from 'phaser';
import manifest from '../../../config/assets.manifest.json';
import { LAYER } from '../world/WorldRenderer.js';

// Размер экрана: берётся из сцены при запуске сна (высокий телефон — выше 960)
let W = 540;
let H = 960;
const DEPTH = LAYER.FX + 2000;

/** Картина сна: ленивый ключ догружаем, при ошибке берём ночной двор. */
function withTexture(scene, key, cb) {
  if (scene.textures.exists(key)) return cb(key);
  const a = manifest.assets[key];
  const fallback = scene.textures.exists('bg_hut_yard_night') ? 'bg_hut_yard_night' : '__WHITE';
  if (!a?.path) return cb(fallback);
  let done = false;
  const go = (k) => { if (!done) { done = true; cb(k); } };
  scene.load.image(key, a.path);
  scene.load.once('complete', () => go(scene.textures.exists(key) ? key : fallback));
  scene.load.once('loaderror', () => go(fallback));
  scene.load.start();
  return null;
}

/**
 * Проигрывает сон в сцене мира. dream — запись из config/dreams.json или вещий сон (nextDream).
 * done({ skipped }) вызывается один раз: по концу сна или по касанию.
 */
export function playDream(scene, dream, ui, done) {
  const stage = scene.stage;
  W = scene.scale.width;
  H = scene.scale.height;
  if (stage) stage.inputLocked = true;
  const objs = [];
  const add = (o) => { o.setScrollFactor?.(0); o.setDepth?.(DEPTH + objs.length * 0.01); objs.push(o); return o; };
  const tint = Number(dream.tint) || 0xb59cff;
  const dur = dream.durationMs || 11000;
  let finished = false;

  const black = add(scene.add.rectangle(W / 2, H / 2, W, H, 0x05030a, 1));

  const finish = (skipped) => {
    if (finished) return;
    finished = true;
    for (const o of objs) {
      scene.tweens.killTweensOf(o);
      o.destroy();
    }
    if (stage) stage.inputLocked = false;
    done?.({ skipped });
  };

  ui?.setMode('intro', {
    title: dream.title,
    subtitle: dream.caption,
    variant: 'dream',
    hint: 'Коснись, чтобы проснуться',
    onSkip: () => finish(true),
  });

  withTexture(scene, dream.art, (key) => {
    if (finished) return;
    // 1. Из темноты проступает картина (cover на весь экран)
    const img = add(scene.add.image(W / 2, H / 2, key));
    const base = Math.max(W / img.width, H / img.height) * 1.04;
    img.setScale(base).setAlpha(0);
    scene.tweens.add({ targets: img, alpha: 1, duration: 1400, ease: 'Sine.easeOut' });
    scene.tweens.add({ targets: black, alpha: 0, duration: 1400, ease: 'Sine.easeOut' });

    // 2. Камера плывёт к главному: картина приближается так, что точка фокуса идёт к центру
    const [fx, fy] = dream.focus || [0.5, 0.5];
    const zoom = base * 1.32;
    const tx = W / 2 - (fx - 0.5) * img.width * zoom;
    const ty = H / 2 - (fy - 0.5) * img.height * zoom;
    scene.tweens.add({ targets: img, scale: zoom, x: tx, y: ty, duration: dur * 0.72, ease: 'Sine.easeInOut' });

    const fx3 = new Set(dream.fx || ['fog']);
    // 3. Сиреневый туман слоями
    if (fx3.has('fog')) {
      for (let i = 0; i < 8; i++) {
        const fog = add(scene.add.ellipse(
          Phaser.Math.Between(-60, W + 60), Phaser.Math.Between(120, H - 60),
          Phaser.Math.Between(260, 440), Phaser.Math.Between(90, 160), tint, 0.18,
        ));
        scene.tweens.add({
          targets: fog, x: fog.x + Phaser.Math.Between(-140, 140), alpha: { from: 0.26, to: 0 },
          duration: Phaser.Math.Between(4200, 7600), delay: i * 220, ease: 'Sine.easeInOut',
        });
      }
    }
    // Мотыльки летят вверх, покачиваясь
    if (fx3.has('moths')) {
      for (let i = 0; i < 9; i++) {
        const m = add(scene.add.ellipse(Phaser.Math.Between(40, W - 40), H + 20, 9, 6, 0xf3e6ff, 0.9));
        scene.tweens.add({ targets: m, y: Phaser.Math.Between(80, 520), duration: Phaser.Math.Between(5000, 8200), delay: i * 420, ease: 'Sine.easeOut' });
        scene.tweens.add({ targets: m, x: m.x + Phaser.Math.Between(-60, 60), scaleY: 0.3, duration: 360, yoyo: true, repeat: -1 });
      }
    }
    // Снежинки падают
    if (fx3.has('snow')) {
      for (let i = 0; i < 26; i++) {
        const s = add(scene.add.circle(Phaser.Math.Between(0, W), -10, Phaser.Math.Between(2, 4), 0xffffff, 0.85));
        scene.tweens.add({
          targets: s, y: H + 10, x: s.x + Phaser.Math.Between(-50, 50),
          duration: Phaser.Math.Between(5200, 9000), delay: Phaser.Math.Between(0, 4200), repeat: -1,
        });
      }
    }
    // Мерцает свеча у точки фокуса или луна в углу
    if (fx3.has('candle')) {
      const c = add(scene.add.circle(W / 2 + 40, H / 2 + 60, 26, 0xffcf6e, 0.35));
      scene.tweens.add({ targets: c, alpha: 0.12, scale: 1.25, duration: 520, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }
    if (fx3.has('moon')) {
      const mo = add(scene.add.circle(W - 90, 150, 38, 0xf6eccf, 0.0));
      scene.tweens.add({ targets: mo, alpha: 0.75, duration: 1800, delay: 600 });
      scene.tweens.add({ targets: mo, scale: 1.08, duration: 1600, yoyo: true, repeat: -1, delay: 2400, ease: 'Sine.easeInOut' });
    }

    // 5. Картина сворачивается в лунную каплю, капля падает в руку героя
    scene.time.delayedCall(dur * 0.74, () => {
      if (finished) return;
      const cam = scene.cameras.main;
      const hero = stage?.hero;
      const hx = hero ? Phaser.Math.Clamp(hero.x - cam.scrollX, 40, W - 40) : W / 2;
      const hy = hero ? Phaser.Math.Clamp(hero.y - cam.scrollY - 60, 120, H - 80) : H * 0.72;
      scene.tweens.add({ targets: img, scale: 0.02, x: W / 2, y: H * 0.38, alpha: 0.2, duration: 900, ease: 'Cubic.easeIn' });
      const drop = add(scene.add.circle(W / 2, H * 0.38, 4, 0xcfe6ff, 1));
      const glow = add(scene.add.circle(W / 2, H * 0.38, 18, tint, 0.45));
      scene.tweens.add({ targets: [drop, glow], scale: 2.2, duration: 700, delay: 700, ease: 'Back.easeOut' });
      scene.tweens.add({ targets: black, alpha: 0.35, duration: 900 });
      scene.time.delayedCall(1500, () => {
        if (finished) return;
        scene.tweens.add({ targets: [drop, glow], x: hx, y: hy, duration: 900, ease: 'Quad.easeIn' });
        scene.tweens.add({ targets: glow, alpha: 0, scale: 4, duration: 500, delay: 900 });
      });
    });
    scene.time.delayedCall(dur, () => finish(false));
  });
}
