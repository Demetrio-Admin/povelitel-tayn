/**
 * src/v2/world/WorldRenderer.js — гибридный 4-слойный ортографический 3/4 мир v1 + v2.
 *
 * Поддерживает оба формата мира:
 *   - Компактная Хижина 540×960 (один уютный экран без прокрутки поверх живописного интерьера coven-v1);
 *   - Просторные живые Поляны 960×1520 с плавным следованием камеры за героем, бесшовным тайловым террейном v1
 *     (трава, тропы, мостовая, зеркальный пруд), мягкой виньеткой и живой природой v1 (птицы, зайцы, белки,
 *     осенние листья, рябь на воде, покачивание крон и светлячки).
 */

import manifest from '../../../config/assets.manifest.json';
import { findPath } from './pathfinding.js';

export const WORLD_W = 540;
export const WORLD_H = 960;

export const LAYER = {
  GROUND: 0,
  PATH: 2,
  SHADOW: 10,
  ENTITY_BASE: 100,
  ATMOS: 20000,
  BADGE: 25000,
  FX: 30000,
};

let _terrainTexSeq = 0;

export function assetDisplaySize(key, fallback = [64, 64]) {
  const a = manifest.assets[key];
  return a ? [a.displayW, a.displayH] : fallback;
}

export class WorldStage {
  constructor(scene, {
    bgKey,
    worldW = WORLD_W,
    worldH = WORLD_H,
    terrain = null,
    ponds = null,
    wildlife = false,
    fireflyCount = 14,
    fireflyColor = 0xffbe55,
    walkBounds,
    heroStart,
    heroGender = 'witch',
  }) {
    this.scene = scene;
    this.worldW = worldW;
    this.worldH = worldH;
    this.terrainCfg = terrain;
    // Пруды для живности (круги на воде): из тайлового террейна или из раскладки живописной поляны
    this.ponds = terrain?.ponds?.length ? terrain.ponds : (ponds || []);
    this.wildlifeEnabled = !!wildlife;
    this.walkBounds = walkBounds || { minX: 40, maxX: worldW - 40, minY: 220, maxY: worldH - 135 };
    this.heroGender = heroGender;
    this.props = [];
    this.obstacles = [];
    this.path = [];
    this.pendingAction = null;
    this.heroSpeed = (worldW > WORLD_W || worldH > WORLD_H) ? 235 : 195;
    this.heroFacing = 'down';
    this.heroWalking = false;
    this.fireflies = [];
    this.steamPuffs = [];
    this.hiddenNodes = [];
    this.sightRevealSec = 0;
    this.wildlifeTimers = [];
    this.critters = new Set();
    this.leaves = [];
    this.generatedTexKeys = [];
    this.destroyed = false;

    // Слой 0: живой тайловый террейн (для Полян и Крыльца) или готовый интерьер (для Хижины)
    if (terrain && scene.textures.exists(terrain.groundTile || 'tile_grass')) {
      this._buildTiledTerrain(terrain);
    } else {
      this.bg = scene.add.image(worldW / 2, worldH / 2, bgKey)
        .setDisplaySize(worldW, worldH)
        .setDepth(LAYER.GROUND);
    }

    // Маркер тапа
    this.tapRing = scene.add.ellipse(0, 0, 28, 14)
      .setStrokeStyle(2, 0xffbe55, 0.9)
      .setFillStyle(0xffbe55, 0.15)
      .setDepth(LAYER.SHADOW + 2)
      .setVisible(false);

    // Герой (Слой 1 тень + Слой 2 спрайт)
    const hx = heroStart?.x ?? worldW / 2;
    const hy = heroStart?.y ?? Math.min(worldH - 180, 660);
    this.heroShadow = scene.add.ellipse(hx, hy - 2, 46, 16, 0x120a06, 0.48)
      .setDepth(LAYER.SHADOW + 1);
    const idleKey = this._heroTexture('down');
    const [hw, hh] = assetDisplaySize(idleKey, [83, 120]);
    this.hero = scene.add.sprite(hx, hy, idleKey)
      .setOrigin(0.5, 1)
      .setDisplaySize(hw, hh)
      .setDepth(LAYER.ENTITY_BASE + hy);

    // Гибридная камера: неподвижная в Хижине 540×960, плавное следование на просторных Полянах
    const cam = scene.cameras.main;
    cam.setBounds(0, 0, this.worldW, this.worldH);
    if (this.worldW > WORLD_W || this.worldH > WORLD_H) {
      cam.startFollow(this.hero, true, 0.12, 0.12);
      cam.centerOn(hx, hy);
    } else {
      cam.stopFollow();
      cam.setScroll(0, 0);
    }

    // Слой 3: живые светлячки + дикая природа v1
    this._spawnFireflies(fireflyCount, fireflyColor);
    if (this.wildlifeEnabled) {
      this._startWildlife();
    }

    // Тап-ходьба с учётом прокрутки камеры (screen Y отсекает верхний/нижний HTML HUD)
    scene.input.on('pointerdown', (pointer) => {
      if (this.inputLocked || this.destroyed) return;
      if (pointer.y < 86 || pointer.y > 875) return;
      const wx = pointer.worldX;
      const wy = pointer.worldY;
      const hitProp = this._pickPropAt(wx, wy);
      if (hitProp) {
        this.walkToProp(hitProp);
        return;
      }
      this.walkTo(wx, wy);
    });

    scene.events.once('shutdown', () => this.destroy());
  }

  _buildTiledTerrain(cfg) {
    const s = this.scene;
    const tileKey = cfg.groundTile || 'tile_grass';
    this.bg = s.add.tileSprite(this.worldW / 2, this.worldH / 2, this.worldW, this.worldH, tileKey)
      .setTileScale(0.56)
      .setDepth(LAYER.GROUND);
    if (cfg.groundTint) {
      this.bg.setTint(cfg.groundTint);
    }

    // Органические тропы, поляны и зеркальный пруд в едином Canvas-слое с мягкими краями
    const hasOverlay = (cfg.paths?.length || cfg.clearings?.length || cfg.ponds?.length);
    if (hasOverlay && typeof document !== 'undefined') {
      const texKey = `v2_terrain_${++_terrainTexSeq}`;
      const scale = 0.5; // холст в половину мира (480×720 для поляны 960×1440), растянутый на весь мир
      const cw = Math.round(this.worldW * scale);
      const ch = Math.round(this.worldH * scale);
      const canvasTex = s.textures.createCanvas(texKey, cw, ch);
      if (canvasTex) {
        const ctx = canvasTex.getContext();
        const patternFor = (key, pScale = 0.35) => {
          if (!s.textures.exists(key)) return null;
          const src = s.textures.get(key).getSourceImage();
          if (!src) return null;
          const p = ctx.createPattern(src, 'repeat');
          if (p && p.setTransform && typeof DOMMatrix !== 'undefined') {
            p.setTransform(new DOMMatrix().scale(pScale, pScale));
          }
          return p;
        };

        const paintSoftFeature = (drawPathFn, tileName, edgeColor, pScale = 0.36) => {
          const pat = patternFor(tileName, pScale);
          if (!pat) return;
          // 1) Мягкая тень/кайма краёв
          ctx.save();
          ctx.globalAlpha = 0.28;
          ctx.fillStyle = edgeColor;
          ctx.strokeStyle = edgeColor;
          drawPathFn(ctx, 10 * scale);
          ctx.restore();
          // 2) Полупрозрачное растушёванное основание
          ctx.save();
          ctx.globalAlpha = 0.62;
          ctx.fillStyle = pat;
          ctx.strokeStyle = pat;
          drawPathFn(ctx, 5 * scale);
          ctx.restore();
          // 3) Основной слой текстуры тропы/воды
          ctx.save();
          ctx.globalAlpha = 0.96;
          ctx.fillStyle = pat;
          ctx.strokeStyle = pat;
          drawPathFn(ctx, 0);
          ctx.restore();
        };

        // Объединяем поляны и тропы с одинаковой текстурой в единый проход (без внутренних швов!)
        const grouped = new Map();
        const addShape = (tileName, edgeColor, drawFn) => {
          if (!grouped.has(tileName)) grouped.set(tileName, { edgeColor, shapes: [] });
          grouped.get(tileName).shapes.push(drawFn);
        };

        for (const cl of cfg.clearings || []) {
          addShape(cl.tile || 'tile_dirt', cl.edge || 'rgba(34, 24, 14, 0.62)', (c, pad) => {
            c.beginPath();
            c.ellipse(cl.x * scale, cl.y * scale, cl.rx * scale + pad, cl.ry * scale + pad, 0, 0, Math.PI * 2);
            c.fill();
          });
        }

        for (const path of cfg.paths || []) {
          const pts = path.points || [];
          if (pts.length < 2) continue;
          addShape(path.tile || 'tile_dirt', path.edge || 'rgba(38, 26, 14, 0.64)', (c, pad) => {
            c.lineCap = 'round';
            c.lineJoin = 'round';
            c.lineWidth = (path.width || 88) * scale + pad * 2;
            c.beginPath();
            c.moveTo(pts[0][0] * scale, pts[0][1] * scale);
            for (let i = 1; i < pts.length; i++) {
              c.lineTo(pts[i][0] * scale, pts[i][1] * scale);
            }
            c.stroke();
          });
        }

        for (const [tileName, group] of grouped) {
          paintSoftFeature((c, pad) => {
            for (const fn of group.shapes) fn(c, pad);
          }, tileName, group.edgeColor);
        }

        // Пруды / озёра
        for (const pond of cfg.ponds || []) {
          paintSoftFeature((c, pad) => {
            c.beginPath();
            c.ellipse(pond.x * scale, pond.y * scale, pond.rx * scale + pad, pond.ry * scale + pad, 0, 0, Math.PI * 2);
            c.fill();
          }, pond.tile || 'tile_water', 'rgba(18, 42, 46, 0.85)', 0.42);
          // Лунный блик на воде
          ctx.save();
          const grad = ctx.createRadialGradient(
            (pond.x - pond.rx * 0.2) * scale,
            (pond.y - pond.ry * 0.2) * scale,
            6,
            pond.x * scale,
            pond.y * scale,
            Math.max(pond.rx, pond.ry) * scale,
          );
          grad.addColorStop(0, 'rgba(160, 232, 255, 0.26)');
          grad.addColorStop(1, 'rgba(18, 42, 46, 0.0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.ellipse(pond.x * scale, pond.y * scale, pond.rx * scale, pond.ry * scale, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Лёгкая тёплая/сумеречная атмосферная подкраска
        if (cfg.overlayShade) {
          ctx.fillStyle = cfg.overlayShade;
          ctx.fillRect(0, 0, cw, ch);
        }

        canvasTex.refresh();
        s.add.image(this.worldW / 2, this.worldH / 2, texKey)
          .setDisplaySize(this.worldW, this.worldH)
          .setDepth(LAYER.PATH);
        this.generatedTexKeys.push(texKey);
      }
    }
  }

  _heroTexture(dir) {
    const prefix = this.heroGender === 'warlock' ? 'hero_warlock' : 'hero_witch';
    return `${prefix}_${dir}`;
  }

  /** Позы героя из пакета арта: ходьба — покачиванием одной позы, без покадрового листа. */
  _heroWalksStill() {
    return manifest.assets[this._heroTexture('down')]?.walk === 'still';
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
    if (spec.shadow !== false && !spec.flatGround && !spec.baked) {
      const sw = Math.max(28, (hb?.w || dw * 0.62) * 1.1);
      const sh = Math.max(12, (hb?.h || 20) * 0.75);
      shadow = this.scene.add.ellipse(spec.x, spec.y - 2, sw, sh, 0x120a06, 0.42)
        .setDepth(LAYER.SHADOW);
    }

    // Слой 2: Y-sorted спрайт с pivot (0.5, 1.0)
    const sprite = this.scene.add.image(spec.x, spec.y, spec.texture)
      .setOrigin(0.5, spec.flatGround ? 0.5 : 1)
      .setDisplaySize(dw, dh)
      .setDepth(spec.flatGround ? LAYER.SHADOW + 3 : LAYER.ENTITY_BASE + spec.y);

    if (spec.flipX) sprite.setFlipX(true);
    if (spec.alpha != null) sprite.setAlpha(spec.alpha);
    // Предмет нарисован на самом фоне: остаётся касаемая зона, подпись и свечение
    if (spec.baked) sprite.setVisible(false);
    if (spec.tint != null) sprite.setTint(spec.tint);

    // Подпись / контекстная кнопка над объектом
    let badge = null;
    if (spec.badgeText || spec.badgeIcon) {
      const badgeY = spec.badgeY ?? (spec.flatGround ? spec.y - dh * 0.55 - 8 : spec.y - dh - 8);
      badge = this._createBadge(spec.x, badgeY, spec.badgeText, spec.badgeColor || 0xffbe55, spec.badgeIcon);
    }

    // Мягкое свечение для интерактивных станций / ресурсов / фонарей / костров
    let glow = null;
    if (spec.glowColor) {
      const glowY = spec.flatGround ? spec.y : spec.y - dh * 0.35;
      glow = this.scene.add.ellipse(spec.x, glowY, dw * 0.9, dh * 0.55, spec.glowColor, spec.glowAlpha ?? 0.16)
        .setDepth(LAYER.ATMOS);
      this.scene.tweens.add({
        targets: glow,
        alpha: { from: 0.08, to: (spec.glowAlpha ?? 0.16) + 0.12 },
        scaleX: { from: 0.94, to: 1.08 },
        scaleY: { from: 0.94, to: 1.08 },
        duration: 1500 + Math.random() * 600,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }

    // Мягкое «дыхание ветра» (scaleX/scaleY вместо angle, чтобы избежать WebGL-обрезки в Phaser 4)
    if (spec.sway) {
      const baseSX = sprite.scaleX;
      const baseSY = sprite.scaleY;
      this.scene.tweens.add({
        targets: sprite,
        scaleX: { from: baseSX * 0.982, to: baseSX * 1.018 },
        scaleY: { from: baseSY * 1.014, to: baseSY * 0.988 },
        duration: 2100 + Math.random() * 1100,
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

  /** Непроходимые места, нарисованные на фоне (скалы, вода, стены): прямоугольники {x, y — низ, w, h}. */
  addBlocks(blocks = []) {
    for (const b of blocks) {
      if (b.w > 0 && b.h > 0) this.obstacles.push({ x: b.x, y: b.y, w: b.w, h: b.h, offsetY: b.offsetY || 0 });
    }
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
    const pillW = Math.max(62, (text ? text.length * 8.5 : 0) + (iconKey ? 34 : 20));
    // Подпись станции у стены не уходит за край экрана
    x = Math.max(pillW / 2 + 6, Math.min(this.worldW - pillW / 2 - 6, x));
    const container = this.scene.add.container(x, y).setDepth(LAYER.BADGE);
    container.setSize(pillW, 32);
    const plate = this.scene.add.graphics();
    plate.fillStyle(0x17121c, 0.98).fillRoundedRect(-pillW / 2, -16, pillW, 32, 11);
    plate.lineStyle(2, 0xbc955f, 0.95).strokeRoundedRect(-pillW / 2, -16, pillW, 32, 11);
    plate.lineStyle(1, colorHex, 0.45).strokeRoundedRect(-pillW / 2 + 3, -13, pillW - 6, 26, 8);
    container.add(plate);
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
    const sorted = this.props.filter((p) => !p.removed && p.onInteract).sort((a, b) => b.y - a.y);
    for (const p of sorted) {
      if (p.hiddenUntilSight && this.sightRevealSec <= 0) continue;
      if (p.badge?.alpha > 0.5 &&
          Math.abs(px - p.badge.x) <= Math.max(30, p.badge.width / 2) &&
          Math.abs(py - p.badge.y) <= 23) return p;
      const hitW = Math.max(58, p.dw * 0.95);
      const hitH = Math.max(58, p.dh * 1.05);
      const topY = p.flatGround ? p.y - hitH / 2 - 22 : p.y - hitH - 20;
      const botY = p.flatGround ? p.y + hitH / 2 + 18 : p.y + 18;
      if (px >= p.x - hitW / 2 && px <= p.x + hitW / 2 && py >= topY && py <= botY) {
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
    // approach — точка на полу перед предметом (нарисованные станции у стен подходят сбоку)
    const ax = prop.approach?.x ?? prop.x;
    const ay = prop.approach?.y ?? prop.y;
    const dist = Math.hypot(this.hero.x - ax, this.hero.y - ay);
    const reach = prop.interactRadius || 86;
    if (dist <= reach) {
      this.path = [];
      prop.onInteract(prop);
      return;
    }
    const goalY = prop.approach ? ay : Math.min(this.walkBounds.maxY, prop.y + (prop.hb?.h ? prop.hb.h * 0.6 + 22 : 26));
    this.walkTo(ax, goalY, () => {
      if (!prop.removed) prop.onInteract(prop);
    });
  }

  triggerSightWave(onReveal = null) {
    this.sightRevealSec = 4.0;
    const wave = this.scene.add.image(this.hero.x, this.hero.y - 45, 'vfx_sight_wave')
      .setDisplaySize(60, 60)
      .setAlpha(0.9)
      .setDepth(LAYER.FX);
    this.scene.tweens.add({
      targets: wave,
      displayWidth: 820,
      displayHeight: 820,
      alpha: 0,
      duration: 950,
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

  _spawnFireflies(n, colorHex = 0xffbe55) {
    for (let i = 0; i < n; i++) {
      const x = 40 + Math.random() * (this.worldW - 80);
      const y = 140 + Math.random() * (this.worldH - 260);
      const dot = this.scene.add.circle(x, y, 2 + Math.random() * 2.5, colorHex, 0.65)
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

  // ------------------------------------------------------------------ Живой мир из v1 (птицы, зверьки, листья, рябь)
  _startWildlife() {
    const s = this.scene;

    // 1. Падающие осенние листья (лёгкие экранные спрайты)
    if (s.textures.exists('life_leaf')) {
      for (let i = 0; i < 6; i++) {
        const leaf = s.add.image(0, 0, 'life_leaf')
          .setScrollFactor(0)
          .setDepth(LAYER.ATMOS + 4)
          .setVisible(false)
          .setAlpha(0);
        this.leaves.push(leaf);
        this.wildlifeTimers.push(s.time.delayedCall(i * 1400 + Math.random() * 800, () => this._dropLeaf(leaf)));
      }
    }

    // 2. Птицы, пролетающие над лесом
    if (s.textures.exists('life_bird_1')) {
      const birdLoop = () => {
        if (this.destroyed) return;
        this._flyBird();
        this.wildlifeTimers.push(s.time.delayedCall(10000 + Math.random() * 11000, birdLoop));
      };
      this.wildlifeTimers.push(s.time.delayedCall(2600, birdLoop));
    }

    // 3. Зайцы и белки, пробегающие по поляне в укрытие
    if (s.textures.exists('life_rabbit_1') && s.textures.exists('life_squirrel_1')) {
      let nextKind = Math.random() < 0.5 ? 'life_rabbit_' : 'life_squirrel_';
      const critterLoop = () => {
        if (this.destroyed) return;
        this._runCritter(nextKind);
        nextKind = nextKind === 'life_rabbit_' ? 'life_squirrel_' : 'life_rabbit_';
        this.wildlifeTimers.push(s.time.delayedCall(8500 + Math.random() * 9000, critterLoop));
      };
      this.wildlifeTimers.push(s.time.delayedCall(1400, critterLoop));
    }

    // 4. Рябь на зеркальном пруду (если есть пруды)
    if (this.ponds.length) {
      this.wildlifeTimers.push(s.time.addEvent({
        delay: 1300,
        loop: true,
        callback: () => this._spawnPondRipple(),
      }));
    }
  }

  _dropLeaf(leaf) {
    if (this.destroyed || !leaf.active) return;
    const s = this.scene;
    const x0 = 30 + Math.random() * (WORLD_W - 60);
    const dx = (Math.random() < 0.5 ? -1 : 1) * (34 + Math.random() * 48);
    const dur = 9500 + Math.random() * 3500;
    const k = 0.8 + Math.random() * 0.45;
    leaf.setPosition(x0, -20)
      .setDisplaySize(18 * k, 12 * k)
      .setAngle(Math.random() * 360)
      .setAlpha(0)
      .setVisible(true)
      .setTint([0xd9822b, 0xb85a1e, 0xe0b040, 0x9aa83e][Math.floor(Math.random() * 4)]);
    s.tweens.add({
      targets: leaf,
      y: WORLD_H * (0.58 + Math.random() * 0.34),
      duration: dur,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        if (this.destroyed || !leaf.active) return;
        leaf.setVisible(false);
        this.wildlifeTimers.push(s.time.delayedCall(1500 + Math.random() * 2500, () => this._dropLeaf(leaf)));
      },
    });
    s.tweens.add({ targets: leaf, x: x0 + dx, duration: 2200 + Math.random() * 1200, yoyo: true, repeat: 4, ease: 'Sine.easeInOut' });
    s.tweens.add({ targets: leaf, alpha: 0.88, duration: dur * 0.48, yoyo: true, ease: 'Sine.easeInOut' });
  }

  _flyBird() {
    if (this.destroyed) return;
    const s = this.scene;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const x0 = dir > 0 ? -48 : WORLD_W + 48;
    const x1 = dir > 0 ? WORLD_W + 48 : -48;
    const y = WORLD_H * (0.16 + Math.random() * 0.24);
    const count = Math.random() < 0.45 ? 2 : 1;
    const frames = ['life_bird_1', 'life_bird_2', 'life_bird_3', 'life_bird_2'];

    for (let i = 0; i < count; i++) {
      const img = s.add.image(x0 - dir * i * 44, y + i * 20, 'life_bird_1')
        .setScrollFactor(0)
        .setDisplaySize(44, 32)
        .setFlipX(dir < 0)
        .setDepth(LAYER.ATMOS + 15);
      let step = i;
      const timer = s.time.addEvent({
        delay: 110,
        loop: true,
        callback: () => {
          if (img.active) img.setTexture(frames[++step % 4]).setDisplaySize(44, 32);
        },
      });
      const rec = { img, timer };
      this.critters.add(rec);
      s.tweens.add({
        targets: img,
        x: x1,
        duration: 6200 + Math.random() * 2200 + i * 350,
        ease: 'Linear',
        onComplete: () => {
          timer.remove(false);
          img.destroy();
          this.critters.delete(rec);
        },
      });
      s.tweens.add({
        targets: img,
        y: img.y - 14,
        duration: 850 + Math.random() * 400,
        yoyo: true,
        repeat: 8,
        ease: 'Sine.easeInOut',
      });
    }
  }

  _runCritter(prefix) {
    if (this.destroyed) return;
    const s = this.scene;
    const view = s.cameras.main.worldView;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const startX = Math.max(this.walkBounds.minX + 20, Math.min(this.walkBounds.maxX - 20, view.centerX - dir * (130 + Math.random() * 90)));
    const endX = Math.max(this.walkBounds.minX + 20, Math.min(this.walkBounds.maxX - 20, startX + dir * (200 + Math.random() * 140)));
    const startY = Math.max(this.walkBounds.minY + 40, Math.min(this.walkBounds.maxY - 40, view.centerY + (Math.random() - 0.5) * 280));
    const endY = Math.max(this.walkBounds.minY + 40, Math.min(this.walkBounds.maxY - 40, startY + (Math.random() - 0.5) * 90));
    const size = prefix === 'life_rabbit_' ? [44, 32] : [44, 34];

    const shadow = s.add.ellipse(startX, startY - 2, 26, 8, 0x120a06, 0.32)
      .setDepth(LAYER.SHADOW);
    const img = s.add.image(startX, startY, `${prefix}1`)
      .setOrigin(0.5, 1)
      .setDisplaySize(size[0], size[1])
      .setFlipX(dir < 0)
      .setAlpha(0)
      .setDepth(LAYER.ENTITY_BASE + startY);

    const rec = { img, shadow };
    this.critters.add(rec);
    const dist = Math.hypot(endX - startX, endY - startY);
    const dur = Math.max(900, (dist / 170) * 1000);
    let curFrame = 1;

    s.tweens.add({ targets: img, alpha: 1, duration: 220 });
    s.tweens.addCounter({
      from: 0,
      to: 1,
      duration: dur,
      ease: 'Linear',
      onUpdate: (tw) => {
        if (this.destroyed || !img.active) return;
        const t = tw.getValue();
        const ph = ((t * dur) / 300) % 1;
        const x = startX + (endX - startX) * t;
        const y = startY + (endY - startY) * t;
        const hop = ph < 0.8 ? Math.sin((ph / 0.8) * Math.PI) * 9 : 0;
        img.setPosition(x, y - hop).setDepth(LAYER.ENTITY_BASE + y);
        shadow.setPosition(x, y - 2).setAlpha(Math.max(0.12, 0.32 - hop * 0.014));
        const fr = ph < 0.18 ? 1 : ph < 0.7 ? 2 : 3;
        if (fr !== curFrame) {
          curFrame = fr;
          img.setTexture(`${prefix}${fr}`).setDisplaySize(size[0], size[1]);
        }
      },
      onComplete: () => {
        if (this.destroyed || !img.active) return;
        s.tweens.add({
          targets: [img, shadow],
          alpha: 0,
          duration: 280,
          onComplete: () => {
            img.destroy();
            shadow.destroy();
            this.critters.delete(rec);
          },
        });
      },
    });
  }

  _spawnPondRipple() {
    if (this.destroyed || !this.ponds.length) return;
    const pond = this.ponds[Math.floor(Math.random() * this.ponds.length)];
    const rx = pond.x + (Math.random() - 0.5) * pond.rx * 1.1;
    const ry = pond.y + (Math.random() - 0.5) * pond.ry * 1.1;
    const ring = this.scene.add.ellipse(rx, ry, 18, 8)
      .setStrokeStyle(1.5, 0xbfefff, 0.65)
      .setDepth(LAYER.PATH + 1);
    this.scene.tweens.add({
      targets: ring,
      scaleX: 3.4,
      scaleY: 3.0,
      alpha: 0,
      duration: 1800,
      ease: 'Sine.easeOut',
      onComplete: () => ring.destroy(),
    });
  }

  destroy() {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const t of this.wildlifeTimers) t.remove(false);
    this.wildlifeTimers = [];
    for (const c of this.critters) {
      c.timer?.remove?.(false);
      c.img?.destroy?.();
      c.shadow?.destroy?.();
    }
    this.critters.clear();
    for (const l of this.leaves) l?.destroy?.();
    this.leaves = [];
    for (const key of this.generatedTexKeys) {
      if (this.scene?.textures?.exists(key)) this.scene.textures.remove(key);
    }
    this.generatedTexKeys = [];
  }

  update(dtSec) {
    if (this.destroyed) return;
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
        this._stepStillWalk(dtSec);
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
    if (this._heroWalksStill()) {
      if (!this.heroWalking || this.hero.texture.key !== this._heroTexture(dir)) {
        this.heroWalking = true;
        this.hero.setTexture(this._heroTexture(dir));
        const [hw, hh] = assetDisplaySize(this._heroTexture('down'), [83, 120]);
        this.hero.setDisplaySize(hw, hh);
        this.walkBaseScale = { x: this.hero.scaleX, y: this.hero.scaleY };
      }
      return;
    }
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

  /** Шаг для неподвижной позы: подскок и лёгкое сжатие на каждом шаге (около 2,6 шага в секунду). */
  _stepStillWalk(dtSec) {
    if (!this.heroWalking || !this.walkBaseScale) return;
    this.walkPhase = (this.walkPhase || 0) + dtSec * Math.PI * 2 * 1.3;
    const lift = Math.abs(Math.sin(this.walkPhase)) * 4;
    const squash = 1 - Math.max(0, Math.cos(this.walkPhase * 2)) * 0.025;
    this.hero.setOrigin(0.5, 1 + lift / this.hero.displayHeight);
    this.hero.setScale(this.walkBaseScale.x * (2 - squash), this.walkBaseScale.y * squash);
  }

  _stopWalk() {
    if (!this.heroWalking) return;
    this.heroWalking = false;
    this.walkPhase = 0;
    this.walkBaseScale = null;
    this.hero.setOrigin(0.5, 1);
    this.hero.stop();
    this.hero.setTexture(this._heroTexture(this.heroFacing));
    const [hw, hh] = assetDisplaySize(this._heroTexture('down'), [83, 120]);
    this.hero.setDisplaySize(hw, hh);
  }
}
