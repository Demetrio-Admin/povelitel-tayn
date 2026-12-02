/**
 * src/v2/world/WorldRenderer.js — 4-слойный ортографический 3/4 мир (540×960) для HubScene и GladeScene.
 *
 * Слои (Раздел 7.2 ТЗ v2.0):
 *   Слой 0 (depth 0):       база земли/пола 1080×1920 -> 540×960 от края до края.
 *   Слой 1 (depth 10):      эллиптические контактные тени под героем и основаниями пропсов.
 *   Слой 2 (depth 100 + y): Y-sorted спрайты с pivot (0.5, 1.0) и компактным хитбоксом основания.
 *   Слой 3 (depth 20000+):  живая атмосфера (светлячки, ореолы, пар котла, волна «Взгляда сквозь морок»).
 */

import manifest from '../../../config/assets.manifest.json';
import { findPath } from './pathfinding.js';

export const WORLD_W = 540;
export const WORLD_H = 960;

export const LAYER = {
  GROUND: 0,
  SHADOW: 10,
  ENTITY_BASE: 100,
  ATMOS: 20000,
  BADGE: 25000,
  FX: 30000,
};

export function assetDisplaySize(key, fallback = [64, 64]) {
  const a = manifest.assets[key];
  return a ? [a.displayW, a.displayH] : fallback;
}

export class WorldStage {
  constructor(scene, { bgKey, walkBounds, heroStart, heroGender = 'witch' }) {
    this.scene = scene;
    this.walkBounds = walkBounds || { minX: 40, maxX: 500, minY: 220, maxY: 825 };
    this.heroGender = heroGender;
    this.props = [];
    this.obstacles = [];
    this.path = [];
    this.pendingAction = null;
    this.heroSpeed = 195;
    this.heroFacing = 'down';
    this.heroWalking = false;
    this.fireflies = [];
    this.steamPuffs = [];
    this.hiddenNodes = [];
    this.sightRevealSec = 0;

    // Слой 0: чистая база 540×960 от края до края
    this.bg = scene.add.image(WORLD_W / 2, WORLD_H / 2, bgKey)
      .setDisplaySize(WORLD_W, WORLD_H)
      .setDepth(LAYER.GROUND);

    // Маркер тапа
    this.tapRing = scene.add.ellipse(0, 0, 28, 14)
      .setStrokeStyle(2, 0xffbe55, 0.9)
      .setFillStyle(0xffbe55, 0.15)
      .setDepth(LAYER.SHADOW + 2)
      .setVisible(false);

    // Герой (Слой 1 тень + Слой 2 спрайт)
    const hx = heroStart?.x ?? 270;
    const hy = heroStart?.y ?? 660;
    this.heroShadow = scene.add.ellipse(hx, hy - 2, 46, 16, 0x120a06, 0.48)
      .setDepth(LAYER.SHADOW + 1);
    const idleKey = this._heroTexture('down');
    const [hw, hh] = assetDisplaySize(idleKey, [83, 120]);
    this.hero = scene.add.sprite(hx, hy, idleKey)
      .setOrigin(0.5, 1)
      .setDisplaySize(hw, hh)
      .setDepth(LAYER.ENTITY_BASE + hy);

    // Слой 3: живые светлячки
    this._spawnFireflies(14);

    // Тап-ходьба по свободному полу
    scene.input.on('pointerdown', (pointer) => {
      if (this.inputLocked) return;
      if (pointer.y < 86 || pointer.y > 875) return; // верх/низ под HTML HUD
      const hitProp = this._pickPropAt(pointer.x, pointer.y);
      if (hitProp) {
        this.walkToProp(hitProp);
        return;
      }
      this.walkTo(pointer.x, pointer.y);
    });
  }

  _heroTexture(dir) {
    const prefix = this.heroGender === 'warlock' ? 'hero_warlock' : 'hero_witch';
    return `${prefix}_${dir}`;
  }

  _heroWalkAnim(dir) {
    const prefix = this.heroGender === 'warlock' ? 'warlock' : 'witch';
    return `${prefix}_walk_${dir}`;
  }

  setHeroGender(gender) {
    this.heroGender = gender;
    if (!this.heroWalking) {
      this.hero.setTexture(this._heroTexture(this.heroFacing));
      const [hw, hh] = assetDisplaySize(this._heroTexture('down'), [83, 120]);
      this.hero.setDisplaySize(hw, hh);
    }
  }

  addProp(spec) {
    const meta = manifest.assets[spec.texture] || {};
    const dw = spec.displayW ?? meta.displayW ?? 64;
    const dh = spec.displayH ?? meta.displayH ?? 64;
    const hb = spec.hitbox !== undefined ? spec.hitbox : (meta.hitbox || null);

    // Слой 1: контактная тень
    let shadow = null;
    if (spec.shadow !== false) {
      const sw = Math.max(28, (hb?.w || dw * 0.62) * 1.1);
      const sh = Math.max(12, (hb?.h || 20) * 0.75);
      shadow = this.scene.add.ellipse(spec.x, spec.y - 2, sw, sh, 0x120a06, 0.42)
        .setDepth(LAYER.SHADOW);
    }

    // Слой 2: Y-sorted спрайт с pivot (0.5, 1.0)
    const sprite = this.scene.add.image(spec.x, spec.y, spec.texture)
      .setOrigin(0.5, 1)
      .setDisplaySize(dw, dh)
      .setDepth(spec.flatGround ? LAYER.SHADOW + 3 : LAYER.ENTITY_BASE + spec.y);

    if (spec.flipX) sprite.setFlipX(true);

    // Подпись / контекстная кнопка над объектом
    let badge = null;
    if (spec.badgeText || spec.badgeIcon) {
      badge = this._createBadge(spec.x, spec.y - dh - 8, spec.badgeText, spec.badgeColor || 0xffbe55, spec.badgeIcon);
    }

    // Мягкое свечение для интерактивных станций / ресурсов
    let glow = null;
    if (spec.glowColor) {
      glow = this.scene.add.ellipse(spec.x, spec.y - dh * 0.35, dw * 0.9, dh * 0.55, spec.glowColor, 0.16)
        .setDepth(LAYER.ATMOS);
      this.scene.tweens.add({
        targets: glow,
        alpha: { from: 0.08, to: 0.28 },
        scaleX: { from: 0.94, to: 1.08 },
        scaleY: { from: 0.94, to: 1.08 },
        duration: 1500 + Math.random() * 600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Лёгкое покачивание трав / деревьев / существ (картинка никогда не «умирает»)
    if (spec.sway) {
      this.scene.tweens.add({
        targets: sprite,
        angle: { from: -2.2, to: 2.2 },
        duration: 2100 + Math.random() * 900,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    } else if (spec.bob) {
      this.scene.tweens.add({
        targets: sprite,
        y: { from: spec.y, to: spec.y - 4 },
        duration: 950 + Math.random() * 350,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    const prop = {
      ...spec,
      dw,
      dh,
      hb,
      sprite,
      shadow,
      badge,
      glow,
      removed: false,
      obstacle: hb && hb.w > 0 && hb.h > 0 ? { x: spec.x, y: spec.y, w: hb.w, h: hb.h, offsetY: hb.offsetY || 0 } : null,
    };

    if (spec.hiddenUntilSight) {
      sprite.setAlpha(0.08);
      if (badge) badge.setAlpha(0);
      this.hiddenNodes.push(prop);
    }

    this.props.push(prop);
    if (prop.obstacle && spec.collides !== false) {
      this.obstacles.push(prop.obstacle);
    }

    if (spec.steam) {
      this._attachSteam(spec.x, spec.y - dh * 0.85);
    }

    return prop;
  }

  removeProp(prop) {
    if (!prop || prop.removed) return;
    prop.removed = true;
    prop.sprite?.destroy();
    prop.shadow?.destroy();
    prop.badge?.destroy();
    prop.glow?.destroy();
    if (prop.obstacle) {
      const idx = this.obstacles.indexOf(prop.obstacle);
      if (idx >= 0) this.obstacles.splice(idx, 1);
    }
  }

  _createBadge(x, y, text, colorHex, iconKey = null) {
    const container = this.scene.add.container(x, y).setDepth(LAYER.BADGE);
    const pillW = Math.max(58, (text ? text.length * 8.5 : 0) + (iconKey ? 34 : 20));
    const pill = this.scene.add.rectangle(0, 0, pillW, 28, 0x26160e, 0.92)
      .setStrokeStyle(2, colorHex, 0.95);
    container.add(pill);
    let tx = 0;
    if (iconKey && this.scene.textures.exists(iconKey)) {
      const ic = this.scene.add.image(-pillW / 2 + 16, 0, iconKey).setDisplaySize(22, 22);
      container.add(ic);
      tx = 10;
    }
    if (text) {
      const lbl = this.scene.add.text(tx, 0, text, {
        fontFamily: '"PT Sans", sans-serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#f5ebd6',
      }).setOrigin(0.5);
      container.add(lbl);
    }
    this.scene.tweens.add({
      targets: container,
      y: y - 5,
      duration: 950,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    return container;
  }

  _pickPropAt(px, py) {
    // Проверяем от переднего плана (больший Y) к заднему
    const sorted = this.props.filter((p) => !p.removed && p.onInteract).sort((a, b) => b.y - a.y);
    for (const p of sorted) {
      if (p.hiddenUntilSight && this.sightRevealSec <= 0) continue;
      const hitW = Math.max(54, p.dw * 0.95);
      const hitH = Math.max(58, p.dh * 1.05);
      if (px >= p.x - hitW / 2 && px <= p.x + hitW / 2 && py >= p.y - hitH - 18 && py <= p.y + 18) {
        return p;
      }
    }
    return null;
  }

  walkTo(x, y, onArrive = null) {
    const start = { x: this.hero.x, y: this.hero.y };
    const pts = findPath(start, { x, y }, this.obstacles, this.walkBounds, 14);
    this.path = pts;
    this.pendingAction = onArrive;
    if (pts.length) {
      const end = pts[pts.length - 1];
      this.tapRing.setPosition(end.x, end.y).setVisible(true).setScale(0.6).setAlpha(0.95);
      this.scene.tweens.killTweensOf(this.tapRing);
      this.scene.tweens.add({
        targets: this.tapRing,
        scaleX: 1.35,
        scaleY: 1.35,
        alpha: 0,
        duration: 420,
        onComplete: () => this.tapRing.setVisible(false),
      });
    } else if (onArrive) {
      onArrive();
    }
  }

  walkToProp(prop) {
    if (!prop || prop.removed) return;
    if (prop.instantInteract) {
      prop.onInteract(prop);
      return;
    }
    const dist = Math.hypot(this.hero.x - prop.x, this.hero.y - prop.y);
    const reach = prop.interactRadius || 82;
    if (dist <= reach) {
      this.path = [];
      prop.onInteract(prop);
      return;
    }
    // Подходим к ближней точке чуть ниже основания (или рядом)
    const goalY = Math.min(this.walkBounds.maxY, prop.y + (prop.hb?.h ? prop.hb.h * 0.6 + 22 : 26));
    this.walkTo(prop.x, goalY, () => {
      if (!prop.removed) prop.onInteract(prop);
    });
  }

  triggerSightWave(onReveal = null) {
    this.sightRevealSec = 3.5;
    const wave = this.scene.add.image(this.hero.x, this.hero.y - 45, 'vfx_sight_wave')
      .setDisplaySize(60, 60)
      .setAlpha(0.9)
      .setDepth(LAYER.FX);
    this.scene.tweens.add({
      targets: wave,
      displayWidth: 720,
      displayHeight: 720,
      alpha: 0,
      duration: 900,
      ease: 'Cubic.easeOut',
      onComplete: () => wave.destroy(),
    });

    for (const p of this.hiddenNodes) {
      if (p.removed) continue;
      this.scene.tweens.killTweensOf(p.sprite);
      this.scene.tweens.add({ targets: p.sprite, alpha: 1, duration: 300 });
      if (p.badge) this.scene.tweens.add({ targets: p.badge, alpha: 1, duration: 300 });
    }
    if (onReveal) onReveal(this.hiddenNodes.filter((p) => !p.removed));
  }

  spawnBurst(x, y, colorHex = 0xff6b2b, count = 14) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.3;
      const dist = 26 + Math.random() * 48;
      const dot = this.scene.add.circle(x, y, 3 + Math.random() * 4, colorHex, 0.95)
        .setDepth(LAYER.FX + 5);
      this.scene.tweens.add({
        targets: dot,
        x: x + Math.cos(ang) * dist,
        y: y + Math.sin(ang) * dist - 14,
        alpha: 0,
        scale: 0.2,
        duration: 420 + Math.random() * 240,
        ease: 'Cubic.easeOut',
        onComplete: () => dot.destroy(),
      });
    }
  }

  spawnFloatingText(x, y, text, color = '#ffbe55') {
    const t = this.scene.add.text(x, y, text, {
      fontFamily: '"Philosopher", serif',
      fontSize: '18px',
      fontStyle: 'bold',
      color,
      stroke: '#1f140e',
      strokeThickness: 4,
    }).setOrigin(0.5).setDepth(LAYER.FX + 10);
    this.scene.tweens.add({
      targets: t,
      y: y - 48,
      alpha: 0,
      duration: 1100,
      ease: 'Cubic.easeOut',
      onComplete: () => t.destroy(),
    });
  }

  _spawnFireflies(n) {
    for (let i = 0; i < n; i++) {
      const x = 30 + Math.random() * (WORLD_W - 60);
      const y = 140 + Math.random() * (WORLD_H - 260);
      const dot = this.scene.add.circle(x, y, 2 + Math.random() * 2.5, 0xffbe55, 0.65)
        .setDepth(LAYER.ATMOS + 10);
      this.fireflies.push({
        dot,
        baseX: x,
        baseY: y,
        phase: Math.random() * Math.PI * 2,
        speed: 0.7 + Math.random() * 0.9,
        ampX: 10 + Math.random() * 18,
        ampY: 8 + Math.random() * 14,
      });
    }
  }

  _attachSteam(x, y) {
    for (let i = 0; i < 4; i++) {
      const puff = this.scene.add.circle(x + (Math.random() - 0.5) * 18, y, 6 + Math.random() * 5, 0xdff5e6, 0.25)
        .setDepth(LAYER.ATMOS + 5);
      this.steamPuffs.push({ puff, x, y, phase: i * 0.25 });
    }
  }

  update(dtSec) {
    // 1. Обновление движения героя по A* пути
    if (this.path.length) {
      const next = this.path[0];
      const dx = next.x - this.hero.x;
      const dy = next.y - this.hero.y;
      const dist = Math.hypot(dx, dy);
      const step = this.heroSpeed * dtSec;

      if (dist <= step) {
        this.hero.setPosition(next.x, next.y);
        this.path.shift();
        if (!this.path.length) {
          this._stopWalk();
          const cb = this.pendingAction;
          this.pendingAction = null;
          if (cb) cb();
        }
      } else {
        this.hero.x += (dx / dist) * step;
        this.hero.y += (dy / dist) * step;
        this._playWalkAnim(dx, dy);
      }
      this.heroShadow.setPosition(this.hero.x, this.hero.y - 2);
      this.hero.setDepth(LAYER.ENTITY_BASE + this.hero.y);
    }

    // 2. Таймер «Взгляда сквозь морок»
    if (this.sightRevealSec > 0) {
      this.sightRevealSec = Math.max(0, this.sightRevealSec - dtSec);
      if (this.sightRevealSec === 0) {
        for (const p of this.hiddenNodes) {
          if (p.removed || p.stayRevealed) continue;
          this.scene.tweens.add({ targets: p.sprite, alpha: 0.08, duration: 500 });
          if (p.badge) this.scene.tweens.add({ targets: p.badge, alpha: 0, duration: 500 });
        }
      }
    }

    // 3. Слой 3: светлячки и пар над котлом
    const now = this.scene.time.now / 1000;
    for (const f of this.fireflies) {
      f.dot.x = f.baseX + Math.sin(now * f.speed + f.phase) * f.ampX;
      f.dot.y = f.baseY + Math.cos(now * f.speed * 0.8 + f.phase) * f.ampY;
      f.dot.alpha = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(now * 2.4 + f.phase));
    }
    for (const s of this.steamPuffs) {
      const p = ((now * 0.45 + s.phase) % 1);
      s.puff.x = s.x + Math.sin(p * Math.PI * 2) * 10;
      s.puff.y = s.y - p * 44;
      s.puff.alpha = (1 - p) * 0.3;
      s.puff.setScale(0.7 + p * 1.1);
    }
  }

  _playWalkAnim(dx, dy) {
    let dir = 'down';
    let flipX = false;
    if (Math.abs(dx) > Math.abs(dy) * 1.1) {
      dir = 'side';
      flipX = dx < 0;
    } else {
      dir = dy < 0 ? 'up' : 'down';
    }
    this.heroFacing = dir;
    this.hero.setFlipX(flipX);
    const animKey = this._heroWalkAnim(dir);
    if (!this.heroWalking || this.hero.anims.currentAnim?.key !== animKey) {
      this.heroWalking = true;
      if (this.scene.anims.exists(animKey)) {
        this.hero.play(animKey, true);
      } else {
        this.hero.setTexture(this._heroTexture(dir));
      }
      const [hw, hh] = assetDisplaySize(this._heroTexture('down'), [83, 120]);
      this.hero.setDisplaySize(hw, hh);
    }
  }

  _stopWalk() {
    if (!this.heroWalking) return;
    this.heroWalking = false;
    this.hero.stop();
    this.hero.setTexture(this._heroTexture(this.heroFacing));
    const [hw, hh] = assetDisplaySize(this._heroTexture('down'), [83, 120]);
    this.hero.setDisplaySize(hw, hh);
  }
}
