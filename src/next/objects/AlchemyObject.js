import { COLORS, DEPTH } from '../config/game.config.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';
import { InteractiveObject } from './InteractiveObject.js';
import { chapterGame } from '../game/chapterLink.js';
import { cauldronFrozen, brewNext, PROLOGUE_LINES } from '../config/prologue.js';

const FROST = 0xcfe6ff;

/** Котёл Мирры (v0.8): окно рецептов открывает UIScene (MSG.OPEN_ALCHEMY), а сам котёл булькает и реагирует на варку. */
export class AlchemyObject extends InteractiveObject {
  constructor(scene, cfg) {
    super(scene, cfg);
    const top = cfg.y - this.sprite.displayHeight * 0.72;
    // тёплое свечение очага под котлом (мерцает) и зеленоватое — от варева
    this.fireGlow = scene.addGlow(cfg.x, cfg.y - 14, 0xff9a4a, 0.5, this, 1.5);
    this.brewGlow = scene.addGlow(cfg.x, top, 0x8fe39a, 0.35, this, 0.9);
    this.bubbles = scene.add.particles(cfg.x, top, 'fx_dot', {
      x: { min: -16, max: 16 }, speedY: { min: -38, max: -16 }, speedX: { min: -6, max: 6 },
      scale: { start: 0.5, end: 0 }, alpha: { start: 0.8, end: 0 }, lifespan: 1100, frequency: 320,
      tint: [0x8fe39a, 0xc9ffb0, 0xb6f5ff], blendMode: 'ADD',
    }).setDepth(DEPTH.fx);
    this.steam = scene.add.particles(cfg.x, top - 8, 'fx_dot', {
      x: { min: -10, max: 10 }, speedY: { min: -26, max: -10 }, speedX: { min: -8, max: 8 },
      scale: { start: 0.9, end: 1.8 }, alpha: { start: 0.14, end: 0 }, lifespan: 1800, frequency: 600, tint: 0xe9f3ee,
    }).setDepth(DEPTH.fx);
    this.flick = 0;
    this.lookNow();
  }
  get markerIcon() { return 'icon_alchemy'; }
  get markerColor() { return this.frozen() ? FROST : 0x8fe39a; }
  /** Этап 8: первая варка идёт по шагам — подпись кнопки называет следующий шаг. */
  get label() { return this.frozen() ? 'Осмотреть' : this.scene.prologue?.brewLabel?.() || 'Варить'; }

  /** Этап 8: котёл под инеем, пока Книга не открыла рецепт; до первого огня под ним нет пламени. */
  frozen() { return cauldronFrozen(chapterGame()); }
  cold() { const g = chapterGame(); return !!g?.data?.story && !g.storyFlag('brew_cauldron') && !g.storyFlag('brew_done'); }
  lookNow() {
    const fr = this.frozen();
    this.frostShown = fr;
    const tex = fr && this.scene.textures.exists('prop_cauldron_frost') ? 'prop_cauldron_frost' : this.cfg.texture;
    if (this.sprite.texture.key !== tex) {
      const w = this.sprite.displayWidth, h = this.sprite.displayHeight;
      this.sprite.setTexture(tex).setDisplaySize(w, h);
      this.baseScale = { x: this.sprite.scaleX, y: this.sprite.scaleY };
    }
    const lit = !fr && !this.cold();
    this.fireGlow.setVisible(lit);
    this.brewGlow.setVisible(!fr);
    this.bubbles.emitting = lit;
    this.steam.emitting = !fr;
  }
  refresh() { super.refresh(); if (this.frostShown !== this.frozen() || this.fireGlow.visible !== (!this.frozen() && !this.cold())) this.lookNow(); }
  /** Огонь под котлом разгорелся (первый шаг варки). */
  lightFire() { this.lookNow(); this.scene.tweens.add({ targets: this.fireGlow, scale: 2.2, duration: 260, yoyo: true }); }
  /** Подпись кнопки обновилась (следующий шаг варки). */
  refreshFocus() { this.scene.interaction?.refreshFocus?.(); }

  /** Пламя под котлом мерцает. */
  update(dt) {
    if (this.removed) return;
    if (this.frostShown) {
      this.sparkT = (this.sparkT ?? 1) - dt;
      if (this.sparkT <= 0) { this.sparkT = 1.4 + Math.random(); this.scene.twinkle?.(this.x + (Math.random() - 0.5) * 50, this.baseY - Math.random() * 80, FROST); }
      return;
    }
    this.flick += dt * 9;
    const f = 0.5 + Math.sin(this.flick) * 0.07 + Math.sin(this.flick * 2.7) * 0.05;
    this.fireGlow.setAlpha(f);
  }

  interact() {
    if (this.frozen()) {
      this.react(FROST, 1.03);
      services.audio.play('locked');
      services.bus.emit(MSG.CAT_SAY, PROLOGUE_LINES.cauldronFrozen, 'grumpy');
      return;
    }
    if (brewNext(chapterGame()) && this.scene.prologue?.brewTouch(this)) return;   // этап 8: первая варка по шагам
    this.react(0x8fe39a, 1.06);
    services.audio.play('modal_open');
    // Новая версия (этап 2): котёл прототипа — зелья боя, лакомства фамильяров и вещи ранга (окно DOM)
    const ui = this.scene.registry.get('ui');
    if (ui) ui.openModal('cauldron', { tab: 'potions' });
    else services.bus.emit(MSG.OPEN_ALCHEMY);
  }

  /** Сварили зелье: булькание, вспышка цвета зелья, подпрыгивание котла. */
  celebrate(color = 0x8fe39a) {
    const sc = this.scene;
    this.react(color, 1.16);
    sc.burst(this.x, this.baseY - this.sprite.displayHeight * 0.75, color, 26);
    sc.sparkleShower?.(this.x, this.baseY - this.sprite.displayHeight * 0.8, color);
    sc.addFlash?.(this.x, this.baseY - this.sprite.displayHeight * 0.7, color);
    this.brewGlow.setTint(color);
    sc.tweens.add({ targets: this.brewGlow, alpha: 1, scale: 1.6, duration: 260, yoyo: true });
  }

  relocate(dx, dy) {
    this.bubbles.setPosition(this.bubbles.x + dx, this.bubbles.y + dy);
    this.steam.setPosition(this.steam.x + dx, this.steam.y + dy);
  }

  remove(animate) {
    this.bubbles?.destroy(); this.steam?.destroy();
    super.remove(animate);
  }
}
