/**
 * src/v2/world/WorldRenderer.js — мир v2: земля, предметы в едином масштабе, физика и ходьба героя.
 *
 * Два вида мира:
 *   - Карта главы 1 (дизайн v3.4, 9.0): одна связная карта с двором, полянами и деревней. Земля — трава,
 *     тропы и вода, нарисованные кусками 512×512 рядом с камерой (как в основной игре); предметы — отдельные
 *     спрайты, которые появляются у камеры и убираются далеко позади.
 *   - Маленькая сцена 540×960 на картине (крыльцо вступления) или на тайловой земле (старые поляны).
 *
 * Масштаб (9.5): размер любого предмета мира считается из его роста в R (src/v2/world/scale.js),
 * ни сцена, ни карта не задают его вручную. Физика: основания деревьев, камней, домов, заборов, жителей,
 * зверей и кошмаров, вода и закрытые замки непроходимы; касание ведёт героя в обход, а к недостижимой
 * точке — до ближайшего места, откуда можно подойти (src/v2/world/mapNav.js). ?debug показывает основания.
 *
 * Управление — как в основной игре (src/v2/world/controls.js): джойстик под пальцем, короткое касание — идти,
 * круглая кнопка действия рядом с предметом, WASD/стрелки и E/Пробел.
 */

import manifest from '../../../config/assets.manifest.json';
import { worldSize, footprintRect, isSoftBody } from './scale.js';
import { buildMapNav, route } from './mapNav.js';
import { mapStaticSolids } from './mapSolids.js';
import { onViewResize } from '../scenes/fitView.js';
import { CONTROLS, actionFor, clearKeys, installKeys, joyVector, joystickView, keyVector } from './controls.js';
import { paintTerrainChunk, chunkTouches, CHUNK } from '../../world/terrainPaint.js';

export const WORLD_W = 540;
export const WORLD_H = 960;

export const LAYER = {
  GROUND: 0,
  PATH: 2,
  SHADOW: 10,
  ENTITY_BASE: 100,
  ATMOS: 100000,
  BADGE: 110000,
  FX: 120000,
};

let _terrainTexSeq = 0;
const DEBUG = typeof location !== 'undefined' && new URLSearchParams(location.search).has('debug');

export function assetDisplaySize(key, fallback = [64, 64]) {
  const a = manifest.assets[key];
  return a ? [a.displayW, a.displayH] : fallback;
}

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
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
    map = null,
    sleepingAt = null,
  }) {
    this.scene = scene;
    this.map = map;
    this.worldW = map ? map.w : worldW;
    this.worldH = map ? map.h : worldH;
    this.terrainCfg = terrain;
    this.ponds = terrain?.ponds?.length ? terrain.ponds : (ponds || []);
    this.wildlifeEnabled = !!wildlife;
    this.walkBounds = walkBounds || { minX: 40, maxX: this.worldW - 40, minY: 220, maxY: this.worldH - 135 };
    this.sleepingAt = sleepingAt || (() => false);
    this.heroGender = heroGender;
    this.props = [];
    this.staticSolids = [];
    this.path = [];
    this.pendingAction = null;
    this.heroSpeed = (this.worldW > WORLD_W || this.worldH > WORLD_H) ? 235 : 195;
    this.heroFacing = 'down';
    this.heroWalking = false;
    this.fireflies = [];
    this.steamPuffs = [];
    this.hiddenNodes = [];
    this.sightRevealSec = 0;
    this.wildlifeTimers = [];
    this.leaves = [];
    this.generatedTexKeys = [];
    this.chunks = new Map();
    this.fadeables = new Set();
    this.navGrid = null;
    this.navDirty = true;
    this.destroyed = false;
    this.debug = DEBUG;

    if (map) {
      this._initMap(map);
    } else if (terrain && scene.textures.exists(terrain.groundTile || 'tile_grass')) {
      this._buildTiledTerrain(terrain);
    } else {
      this.bg = scene.add.image(this.worldW / 2, this.worldH / 2, bgKey)
        .setDisplaySize(this.worldW, this.worldH)
        .setDepth(LAYER.GROUND);
    }
    const b = this.walkBounds;
    this.areas = map ? map.areas : [{ x: b.minX - 20, y: b.minY - 22, w: b.maxX - b.minX + 40, h: b.maxY - b.minY + 22 }];

    // Маркер тапа
    this.tapRing = scene.add.ellipse(0, 0, 28, 14)
      .setStrokeStyle(2, 0xffbe55, 0.9)
      .setFillStyle(0xffbe55, 0.15)
      .setDepth(LAYER.SHADOW + 2)
      .setVisible(false);

    // Герой: рост 1 R, тень у ног
    const hx = heroStart?.x ?? this.worldW / 2;
    const hy = heroStart?.y ?? Math.min(this.worldH - 180, 660);
    this.heroShadow = scene.add.ellipse(hx, hy - 2, 46, 16, 0x120a06, 0.48)
      .setDepth(LAYER.SHADOW + 1);
    const idleKey = this._heroTexture('down');
    this.hero = scene.add.sprite(hx, hy, idleKey).setDepth(LAYER.ENTITY_BASE + hy);
    this._sizeHero();

    // Камера: неподвижна на маленькой сцене, плавно следует за героем по большому миру
    const cam = scene.cameras.main;
    cam.setBounds(0, 0, this.worldW, this.worldH);
    if (this.worldW > WORLD_W || this.worldH > WORLD_H) {
      cam.startFollow(this.hero, true, 0.12, 0.12);
      cam.centerOn(hx, hy);
    } else {
      cam.stopFollow();
    }
    // Высокий экран: маленькая сцена (крыльцо 540×960) приближается «под обрез», без пустых полос
    onViewResize(scene, () => this.fitCamera());
    if (map) this._streamChunks(true);

    // Светлячки и тихая жизнь мира (листья, рябь на воде). Птиц и зверьков нет: отвлекали (05.12)
    this._spawnFireflies(fireflyCount, fireflyColor);
    if (this.wildlifeEnabled) this._startWildlife();

    // Управление как в основной игре: палец ведёт — джойстик, короткое касание — идти или к предмету
    this.joy = { x: 0, y: 0 };
    this.touch = null;
    this.focus = null;
    this.focusTimer = 0;
    this.ui = scene.registry?.get?.('ui') || null;
    if (this.ui) this.ui.stage = this;
    installKeys();
    scene.input.on('pointerdown', (pointer) => {
      if (this.inputLocked || this.destroyed) return;
      // Верхний HUD и нижний ряд кнопок (в точках экрана 720 в ширину)
      if (pointer.y < 150 || pointer.y > scene.scale.height - 115) return;
      this.touch = { id: pointer.id, x: pointer.x, y: pointer.y, t: scene.time.now, moved: false };
    });
    scene.input.on('pointermove', (pointer) => {
      const t = this.touch;
      if (!t || pointer.id !== t.id || !pointer.isDown) return;
      if (this.inputLocked || this.destroyed) { this._endTouch(); return; }
      const dx = pointer.x - t.x;
      const dy = pointer.y - t.y;
      if (!t.moved && Math.hypot(dx, dy) > CONTROLS.tapMaxMove) {
        t.moved = true;
        this.path = [];
        this.pendingAction = null;
        this.joyView = this.joyView || joystickView();
      }
      if (!t.moved) return;
      const v = joyVector(dx, dy);
      this.joy.x = v.x;
      this.joy.y = v.y;
      const W = scene.scale.width;
      const H = scene.scale.height;
      this.joyView?.show(t.x / W, t.y / H, (t.x + v.kx) / W, (t.y + v.ky) / H);
    });
    const end = (pointer) => {
      const t = this.touch;
      if (!t || pointer.id !== t.id) return;
      const tap = !t.moved && scene.time.now - t.t <= CONTROLS.tapMaxMs;
      this._endTouch();
      if (tap && !this.inputLocked && !this.destroyed) this._onTap(pointer.worldX, pointer.worldY);
    };
    scene.input.on('pointerup', end);
    scene.input.on('pointerupoutside', end);

    scene.events.once('shutdown', () => this.destroy());
  }

  // ------------------------------------------------------------------ Карта главы 1
  _initMap(map) {
    const s = this.scene;
    const stat = mapStaticSolids(map);
    this.terrain = stat.terrain;
    this.staticSolids.push(...stat.solids);
    const src = (k) => (s.textures.exists(k) ? s.textures.get(k).getSourceImage() : null);
    this.terrainImgs = { dirt: src('tile_dirt'), stone: src('tile_stone'), water: src('tile_water') };
    this.decorByChunk = new Map();
    for (const d of map.decor) {
      const key = `${Math.floor(d[1] / CHUNK)}_${Math.floor(d[2] / CHUNK)}`;
      if (!this.decorByChunk.has(key)) this.decorByChunk.set(key, []);
      this.decorByChunk.get(key).push(d);
    }
    this.bridgeImgs = [];
    for (const b of map.bridges) {
      if (!s.textures.exists('decor_bridge')) continue;
      const img = s.add.image(b.x, b.y, 'decor_bridge').setDepth(LAYER.PATH + 1);
      if (b.dir === 'v') img.setAngle(90).setDisplaySize(b.h + 40, b.w);
      else img.setDisplaySize(b.w + 40, b.h);
      this.bridgeImgs.push(img);
    }
    this.lastStream = { x: -1e9, y: -1e9, t: 0 };
  }

  /** Земля и декор у камеры: рисуем куски рядом, убираем далёкие. first — всё сразу, иначе 2 куска за кадр. */
  _streamChunks(first = false) {
    const cam = this.scene.cameras.main;
    // Скролл камеры (а не worldView): после переноса героя worldView обновится только в следующем кадре
    const vw = cam.width / (cam.zoom || 1);
    const vh = cam.height / (cam.zoom || 1);
    const vx = cam.scrollX + (cam.width - vw) / 2;
    const vy = cam.scrollY + (cam.height - vh) / 2;
    const c0 = Math.max(0, Math.floor((vx - 160) / CHUNK));
    const c1 = Math.min(Math.ceil(this.worldW / CHUNK) - 1, Math.floor((vx + vw + 160) / CHUNK));
    const r0 = Math.max(0, Math.floor((vy - 160) / CHUNK));
    const r1 = Math.min(Math.ceil(this.worldH / CHUNK) - 1, Math.floor((vy + vh + 560) / CHUNK));
    let budget = first ? 99 : 2;
    for (let r = r0; r <= r1 && budget > 0; r++) {
      for (let c = c0; c <= c1 && budget > 0; c++) {
        const key = `${c}_${r}`;
        if (this.chunks.has(key)) continue;
        this.chunks.set(key, this._makeChunk(c, r));
        budget -= 1;
      }
    }
    for (const [key, ch] of this.chunks) {
      if (ch.c >= c0 - 1 && ch.c <= c1 + 1 && ch.r >= r0 - 1 && ch.r <= r1 + 1) continue;
      this._dropChunk(ch);
      this.chunks.delete(key);
    }
    return budget === 0;
  }

  _makeChunk(c, r) {
    const s = this.scene;
    const x = c * CHUNK;
    const y = r * CHUNK;
    const w = Math.min(CHUNK, this.worldW - x);
    const h = Math.min(CHUNK, this.worldH - y);
    const ch = { c, r, objs: [], texKey: null, decor: [] };
    const inside = this.areas.some((a) => overlap(a, { x, y, w, h }));
    const sleeping = this.sleepingAt(x + w / 2, y + h / 2);
    const tint = !inside ? 0x55654a : sleeping ? 0xbfd2ea : null;
    const ground = s.add.image(x, y, 'tile_grass').setOrigin(0).setDepth(LAYER.GROUND);
    if (w < CHUNK || h < CHUNK) ground.setCrop(0, 0, w, h);
    if (tint) ground.setTint(tint);
    ch.objs.push(ground);
    const box = { x, y, w, h };
    const shapes = [...this.terrain.roads, ...this.terrain.waters];
    if (typeof document !== 'undefined' && shapes.some((sh) => chunkTouches(sh.bounds, box))) {
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      paintTerrainChunk(cv.getContext('2d'), box, this.terrain, this.terrainImgs, () => document.createElement('canvas'));
      ch.texKey = `v2map_${c}_${r}_${++_terrainTexSeq}`;
      s.textures.addCanvas(ch.texKey, cv);
      const img = s.add.image(x, y, ch.texKey).setOrigin(0).setDepth(LAYER.PATH);
      if (sleeping) img.setTint(0xd2e0f2);
      ch.objs.push(img);
    }
    for (const d of this.decorByChunk.get(`${c}_${r}`) || []) {
      const [key0, dx, dy, flip] = d;
      const frost = this.sleepingAt(dx, dy) && manifest.assets[`${key0}_frost`] ? `${key0}_frost` : key0;
      if (!s.textures.exists(frost)) continue;
      const sz = worldSize(frost);
      if (!sz) continue;
      const solid = !!footprintRect(key0, dx, dy);
      if (solid && sz.visH > 40) {
        ch.objs.push(s.add.ellipse(dx, dy - 2, sz.visW * 0.55, Math.max(8, sz.visW * 0.12), 0x120a06, 0.22).setDepth(LAYER.SHADOW));
      }
      const img = s.add.image(dx, dy, frost).setOrigin(sz.originX, sz.originY).setDisplaySize(sz.w, sz.h)
        .setDepth(solid ? LAYER.ENTITY_BASE + dy : LAYER.SHADOW + 4);
      if (flip) img.setFlipX(true);
      ch.objs.push(img);
      if (sz.visH > 170) {
        const f = { img, x: dx, y: dy, visW: sz.visW, visH: sz.visH };
        ch.decor.push(f);
        this.fadeables.add(f);
      }
    }
    return ch;
  }

  _dropChunk(ch) {
    for (const o of ch.objs) o.destroy();
    for (const f of ch.decor) this.fadeables.delete(f);
    if (ch.texKey && this.scene.textures.exists(ch.texKey)) this.scene.textures.remove(ch.texKey);
  }

  /** Перерисовать землю и декор (сон сменился пробуждением). */
  refreshGround() {
    for (const ch of this.chunks.values()) this._dropChunk(ch);
    this.chunks.clear();
    this._streamChunks(true);
  }

  /** Крона дерева и крыша дома становятся прозрачными, когда герой заходит за них. */
  _fadeBehind() {
    const hx = this.hero.x;
    const hy = this.hero.y;
    for (const f of this.fadeables) {
      const behind = hy < f.y - 8 && hy > f.y - f.visH * 0.92 && Math.abs(hx - f.x) < f.visW * 0.42;
      const target = behind ? 0.42 : 1;
      const img = f.img || f.sprite;
      if (img && Math.abs(img.alpha - target) > 0.01) img.setAlpha(img.alpha + (target - img.alpha) * 0.25);
    }
  }

  // ------------------------------------------------------------------ Тайловая земля старых полян
  _buildTiledTerrain(cfg) {
    const s = this.scene;
    const tileKey = cfg.groundTile || 'tile_grass';
    this.bg = s.add.tileSprite(this.worldW / 2, this.worldH / 2, this.worldW, this.worldH, tileKey)
      .setTileScale(1)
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

  /** Рост героя — 1 R; смена позы не меняет рост. */
  _sizeHero() {
    const sz = worldSize(this._heroTexture('down'));
    if (sz) {
      this.hero.setOrigin(sz.originX, sz.originY).setDisplaySize(sz.w, sz.h);
      this.heroOriginY = sz.originY;
    } else {
      const [hw, hh] = assetDisplaySize(this._heroTexture('down'), [83, 120]);
      this.hero.setOrigin(0.5, 1).setDisplaySize(hw, hh);
      this.heroOriginY = 1;
    }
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
      this._sizeHero();
    }
  }

  /** Поставить героя в точку (быстрый путь у фонаря, возврат из боя). */
  /** Наименьший зум, при котором мир закрывает весь экран (1 — для большой карты). */
  get baseZoom() {
    const cam = this.scene.cameras.main;
    return Math.max(1, cam.width / this.worldW, cam.height / this.worldH);
  }

  /** Ставит зум «под обрез»; маленькую сцену — по центру. */
  fitCamera() {
    const cam = this.scene.cameras.main;
    cam.setZoom(this.baseZoom);
    if (this.worldW <= WORLD_W && this.worldH <= WORLD_H) cam.centerOn(this.worldW / 2, this.worldH / 2);
  }

  placeHero(x, y) {
    this.path = [];
    this.pendingAction = null;
    this.hero.setPosition(x, y);
    this.heroShadow.setPosition(x, y - 2);
    this.hero.setDepth(LAYER.ENTITY_BASE + y);
    this._stopWalk();
    this.scene.cameras.main.centerOn(x, y);
    if (this.map) this._streamChunks(true);
  }

  // ------------------------------------------------------------------ Предметы
  /**
   * Предмет мира. Размер — только из роста в R (манифест: heightR); spec.scale — множитель ступени
   * (матёрый ×1,25). Значок предмета (зелье над котлом) — spec.icon: размер иконки, не предмета мира.
   */
  addProp(spec) {
    const meta = manifest.assets[spec.texture] || {};
    const mul = spec.scale || 1;
    const sz = spec.icon ? null : worldSize(spec.texture, mul);
    let dw;
    let dh;
    let ox = 0.5;
    let oy = spec.flatGround ? 0.5 : 1;
    let visW;
    let visH;
    if (sz) {
      dw = sz.w; dh = sz.h; visW = sz.visW; visH = sz.visH;
      ox = sz.originX;
      if (!spec.flatGround) oy = sz.originY;
    } else {
      const icon = spec.icon || 48;
      dw = spec.icon ? icon : meta.displayW ?? 64;
      dh = spec.icon ? icon : meta.displayH ?? 64;
      visW = dw; visH = dh;
    }
    const soft = isSoftBody(spec.texture);
    const solidRect = spec.flatGround || spec.collides === false ? null : footprintRect(spec.texture, spec.x, spec.y, mul);

    // Слой 1: контактная тень
    let shadow = null;
    if (spec.shadow !== false && !spec.flatGround && !spec.baked && !spec.icon) {
      const sw = Math.max(26, (solidRect?.w || visW * 0.5) * 1.15);
      const sh = Math.max(10, (solidRect?.h || 16) * 0.9);
      shadow = this.scene.add.ellipse(spec.x, spec.y - 2, sw, sh, 0x120a06, 0.4).setDepth(LAYER.SHADOW);
    }

    // Слой 2: Y-сортировка по основанию
    const sprite = this.scene.add.image(spec.x, spec.y, spec.texture)
      .setOrigin(ox, oy)
      .setDisplaySize(dw, dh)
      .setDepth(spec.flatGround ? LAYER.SHADOW + 3 : LAYER.ENTITY_BASE + spec.y);
    if (spec.flipX) sprite.setFlipX(true);
    if (spec.alpha != null) sprite.setAlpha(spec.alpha);
    if (spec.baked) sprite.setVisible(false);
    if (spec.tint != null) sprite.setTint(spec.tint);

    // Подпись над предметом
    let badge = null;
    if (spec.badgeText || spec.badgeIcon) {
      const badgeY = spec.badgeY ?? (spec.flatGround ? spec.y - visH * 0.55 - 8 : spec.y - Math.min(visH, 300) - 12);
      badge = this._createBadge(spec.x, badgeY, spec.badgeText, spec.badgeColor || 0xffbe55, spec.badgeIcon);
    }

    // Мягкое свечение станций, ресурсов, фонарей
    let glow = null;
    if (spec.glowColor) {
      const glowY = spec.flatGround ? spec.y : spec.y - Math.min(visH, 240) * 0.4;
      glow = this.scene.add.ellipse(spec.x, glowY, Math.min(visW, 260) * 0.95, Math.min(visH, 260) * 0.6, spec.glowColor, spec.glowAlpha ?? 0.16)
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
      dw: visW,
      dh: visH,
      sprite,
      shadow,
      badge,
      glow,
      soft,
      removed: false,
      obstacle: solidRect,
    };

    if (spec.hiddenUntilSight) {
      sprite.setAlpha(0.08);
      if (badge) badge.setAlpha(0);
      this.hiddenNodes.push(prop);
    }
    if (visH > 200 && !spec.flatGround) {
      prop.fade = { sprite, x: spec.x, y: spec.y, visW, visH };
      this.fadeables.add(prop.fade);
    }

    this.props.push(prop);
    if (solidRect) this.navDirty = true;
    if (spec.steam) this._attachSteam(spec.x, spec.y - visH * 0.85);
    return prop;
  }

  /** Непроходимые места, нарисованные на картине сцены: {x — центр, y — низ, w, h}. */
  addBlocks(blocks = []) {
    for (const b of blocks) {
      if (b.w > 0 && b.h > 0) this.staticSolids.push({ x: b.x - b.w / 2, y: b.y - b.h + (b.offsetY || 0), w: b.w, h: b.h });
    }
    this.navDirty = true;
  }

  /** Непроходимые прямоугольники {x, y, w, h} (левый верхний угол): закрытые замки и стены инея. */
  addSolids(rects = []) {
    this.staticSolids.push(...rects);
    this.navDirty = true;
    return rects;
  }

  removeSolids(rects = []) {
    this.staticSolids = this.staticSolids.filter((r) => !rects.includes(r));
    this.navDirty = true;
  }

  removeProp(prop) {
    if (!prop || prop.removed) return;
    prop.removed = true;
    this.scene.tweens.killTweensOf(prop.sprite);
    prop.sprite?.destroy();
    prop.shadow?.destroy();
    prop.badge?.destroy();
    prop.glow?.destroy();
    if (prop.fade) this.fadeables.delete(prop.fade);
    if (prop.obstacle) this.navDirty = true;
    const i = this.props.indexOf(prop);
    if (i >= 0) this.props.splice(i, 1);
  }

  _createBadge(x, y, text, colorHex, iconKey = null) {
    // Подпись как метки основной игры: 22 точки на экране 720 (около 12 px на телефоне)
    const pillW = Math.max(80, (text ? text.length * 11.5 : 0) + (iconKey ? 46 : 26));
    // Подпись у края мира не уходит за экран
    x = Math.max(pillW / 2 + 6, Math.min(this.worldW - pillW / 2 - 6, x));
    const container = this.scene.add.container(x, y).setDepth(LAYER.BADGE);
    container.setSize(pillW, 40);
    const plate = this.scene.add.graphics();
    plate.fillStyle(0x17121c, 0.92).fillRoundedRect(-pillW / 2, -20, pillW, 40, 13);
    plate.lineStyle(2, 0xbc955f, 0.95).strokeRoundedRect(-pillW / 2, -20, pillW, 40, 13);
    plate.lineStyle(1, colorHex, 0.45).strokeRoundedRect(-pillW / 2 + 3, -17, pillW - 6, 34, 10);
    container.add(plate);
    let tx = 0;
    if (iconKey && this.scene.textures.exists(iconKey)) {
      const ic = this.scene.add.image(-pillW / 2 + 20, 0, iconKey).setDisplaySize(28, 28);
      container.add(ic);
      tx = 12;
    }
    if (text) {
      const lbl = this.scene.add.text(tx, 0, text, {
        fontFamily: '"PT Sans", sans-serif',
        fontSize: '21px',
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
          Math.abs(py - p.badge.y) <= 28) return p;
      const hitW = Math.max(58, Math.min(p.dw, 300) * 0.95);
      const hitH = Math.max(58, Math.min(p.dh, 320) * 1.05);
      const topY = p.flatGround ? p.y - hitH / 2 - 22 : p.y - hitH - 20;
      const botY = p.flatGround ? p.y + hitH / 2 + 18 : p.y + 18;
      if (px >= p.x - hitW / 2 && px <= p.x + hitW / 2 && py >= topY && py <= botY) {
        return p;
      }
    }
    return null;
  }

  // ------------------------------------------------------------------ Физика и ходьба
  /** Сетка проходимости: основания предметов, вода, замки, области, где можно стоять. */
  nav() {
    if (this.navGrid && !this.navDirty) return this.navGrid;
    const solids = [...this.staticSolids];
    for (const p of this.props) if (!p.removed && p.obstacle && !p.dynamic) solids.push(p.obstacle);
    this.navGrid = buildMapNav({ width: this.worldW, height: this.worldH, solids, areas: this.areas, cell: this.map ? 14 : 10 });
    this.navDirty = false;
    if (this.debug) this._drawDebug(solids);
    return this.navGrid;
  }

  /** ?debug — основания всех предметов (красные), живых тел (оранжевые) и где можно ходить (зелёные). */
  _drawDebug(solids) {
    this.debugGfx?.destroy();
    const g = this.scene.add.graphics().setDepth(LAYER.FX + 20);
    g.lineStyle(2, 0x5ef08a, 0.5);
    for (const a of this.areas) g.strokeRect(a.x, a.y, a.w, a.h);
    for (const r of solids) {
      const soft = this.props.some((p) => p.obstacle === r && p.soft);
      g.lineStyle(2, soft ? 0xffa040 : 0xff3b4e, 0.85).fillStyle(soft ? 0xffa040 : 0xff3b4e, 0.18);
      g.fillRect(r.x, r.y, r.w, r.h).strokeRect(r.x, r.y, r.w, r.h);
    }
    this.debugGfx = g;
  }

  /** Идти к точке в обход препятствий; если туда не дойти — к ближайшему месту, откуда можно подойти. */
  walkTo(x, y, onArrive = null) {
    const res = route(this.nav(), { x: this.hero.x, y: this.hero.y }, { x, y });
    const pts = res.points;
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
      this.pendingAction = null;
      onArrive();
    }
    return res;
  }

  /** Подойти к предмету спереди (у основания) и коснуться его, когда герой рядом. */
  walkToProp(prop) {
    if (!prop || prop.removed) return;
    if (prop.instantInteract) {
      prop.onInteract(prop);
      return;
    }
    const { ax, ay, reach } = this._approachOf(prop);
    if (Math.hypot(this.hero.x - ax, this.hero.y - ay) <= reach) {
      this.path = [];
      prop.onInteract(prop);
      return;
    }
    this.walkTo(ax, ay, () => {
      if (prop.removed) return;
      if (Math.hypot(this.hero.x - ax, this.hero.y - ay) <= reach + 60) prop.onInteract(prop);
      else this.spawnFloatingText(this.hero.x, this.hero.y - 130, 'Отсюда не подойти', '#cfe6ff');
    });
  }

  /** Короткое касание мира: к предмету (подойти и взаимодействовать) или просто идти туда. */
  _onTap(wx, wy) {
    const hitProp = this._pickPropAt(wx, wy);
    if (hitProp) this.walkToProp(hitProp);
    else this.walkTo(wx, wy);
  }

  _endTouch() {
    this.touch = null;
    this.joy.x = 0;
    this.joy.y = 0;
    this.joyView?.hide();
  }

  /** Точка, откуда герой берёт предмет, и досягаемость (как в walkToProp). */
  _approachOf(prop) {
    const ax = prop.approach?.x ?? prop.x;
    const depth = prop.obstacle ? prop.obstacle.h : 0;
    const ay = prop.approach?.y ?? (prop.flatGround ? prop.y + 30 : prop.y + Math.min(60, depth * 0.3 + 26));
    return { ax, ay, reach: prop.interactRadius || 96 };
  }

  /** Ближайший предмет, с которым можно что-то сделать отсюда (для круглой кнопки действия). */
  _nearestInteractable() {
    const hx = this.hero.x;
    const hy = this.hero.y;
    let best = null;
    let bd = Infinity;
    for (const p of this.props) {
      if (p.removed || !p.onInteract) continue;
      if (p.hiddenUntilSight && this.sightRevealSec <= 0 && !p.stayRevealed) continue;
      if (Math.abs(p.x - hx) > 420 || Math.abs(p.y - hy) > 420) continue;
      const { ax, ay, reach } = this._approachOf(p);
      const d = Math.hypot(hx - ax, hy - ay);
      if (d <= reach + CONTROLS.focusSlack && d < bd) { bd = d; best = p; }
    }
    return best;
  }

  _updateFocus() {
    const locked = this.inputLocked || this.path.length > 0;
    const p = locked ? null : this._nearestInteractable();
    this.focus = p;
    if (!this.ui?.setWorldFocus) return;
    this.ui.setWorldFocus(p ? { id: p.id || p.texture, ...actionFor(p) } : null);
  }

  /** Кнопка действия, E или Пробел: взаимодействовать с тем, что рядом. true — было с чем. */
  actOnFocus() {
    if (this.inputLocked || this.destroyed) return false;
    const p = this.focus && !this.focus.removed ? this.focus : this._nearestInteractable();
    if (!p) return false;
    this.walkToProp(p);
    return true;
  }

  /** Свободна ли точка для ног героя (сетка проходимости уже учитывает его размер). */
  _free(x, y) {
    const g = this.nav();
    const i = Math.round(x / g.cell);
    const j = Math.round(y / g.cell);
    if (i < 0 || j < 0 || i >= g.cols || j >= g.rows) return false;
    return !g.blocked[j * g.cols + i];
  }

  /** Шаг джойстиком или клавишами: вдоль препятствия скользит, в препятствие не входит. */
  _stepFree(vx, vy, dtSec) {
    const step = this.heroSpeed * dtSec;
    const dx = vx * step;
    const dy = vy * step;
    const h = this.hero;
    let nx = h.x;
    let ny = h.y;
    const stuck = !this._free(h.x, h.y); // стоит в закрытой клетке (поставлен сценой) — выпускаем
    if (stuck || this._free(h.x + dx, h.y + dy)) { nx += dx; ny += dy; }
    else if (Math.abs(dx) > 0.01 && this._free(h.x + dx, h.y)) nx += dx;
    else if (Math.abs(dy) > 0.01 && this._free(h.x, h.y + dy)) ny += dy;
    if (nx !== h.x || ny !== h.y) {
      h.setPosition(nx, ny);
      this._playWalkAnim(vx, vy);
      this._stepStillWalk(dtSec);
    } else {
      this._playWalkAnim(vx, vy);
      this._stopWalk();
    }
    this.heroShadow.setPosition(h.x, h.y - 2);
    h.setDepth(LAYER.ENTITY_BASE + h.y);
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
      fontSize: '27px',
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

  _spawnFireflies(n, colorHex = 0xffbe55) {
    // На большой карте светлячки висят в кадре (экранные), на маленькой сцене — в мире
    const screen = !!this.map;
    const w = screen ? WORLD_W : this.worldW;
    const h = screen ? WORLD_H : this.worldH;
    for (let i = 0; i < n; i++) {
      const x = 40 + Math.random() * (w - 80);
      const y = 140 + Math.random() * (h - 260);
      const dot = this.scene.add.circle(x, y, 2 + Math.random() * 2.5, colorHex, 0.65)
        .setDepth(LAYER.ATMOS + 10);
      if (screen) dot.setScrollFactor(0);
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

  // ------------------------------------------------------------------ Тихая жизнь: листья и рябь
  _startWildlife() {
    const s = this.scene;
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
    // Птиц и пробегающих зайцев с белками нет — убраны по просьбе владельца (05.12): отвлекали от мира
    if (this.ponds.length) {
      this.wildlifeTimers.push(s.time.addEvent({ delay: 1300, loop: true, callback: () => this._spawnPondRipple() }));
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
    this._endTouch();
    clearKeys();
    if (this.ui?.stage === this) {
      this.ui.stage = null;
      this.ui.setWorldFocus?.(null);
    }
    for (const t of this.wildlifeTimers) t.remove(false);
    this.wildlifeTimers = [];
    for (const l of this.leaves) l?.destroy?.();
    this.leaves = [];
    for (const ch of this.chunks.values()) {
      if (ch.texKey && this.scene?.textures?.exists(ch.texKey)) this.scene.textures.remove(ch.texKey);
    }
    this.chunks.clear();
    this.fadeables.clear();
    for (const key of this.generatedTexKeys) {
      if (this.scene?.textures?.exists(key)) this.scene.textures.remove(key);
    }
    this.generatedTexKeys = [];
  }

  update(dtSec) {
    if (this.destroyed) return;
    // 1. Ходьба: джойстик и клавиши — сразу, без пути; иначе — по пути касания
    const keys = this.inputLocked || this.ui?.modal ? { x: 0, y: 0 } : keyVector();
    const vx = this.joy.x || keys.x;
    const vy = this.joy.y || keys.y;
    if ((vx || vy) && !this.inputLocked) {
      if (this.path.length) { this.path = []; this.pendingAction = null; }
      this._stepFree(vx, vy, dtSec);
      this.freeWalking = true;
    } else if (this.freeWalking) {
      this.freeWalking = false;
      this._stopWalk();
    }
    this.focusTimer -= dtSec;
    if (this.focusTimer <= 0) {
      this.focusTimer = 0.12;
      this._updateFocus();
    }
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

    // 2. Земля и декор у камеры, прозрачные кроны над героем
    if (this.map) {
      const now = this.scene.time.now;
      const cam = this.scene.cameras.main;
      if (now - this.lastStream.t > 60 && (Math.abs(cam.scrollX - this.lastStream.x) > 48 || Math.abs(cam.scrollY - this.lastStream.y) > 48 || this.chunksPending)) {
        this.chunksPending = this._streamChunks(false);
        this.lastStream = { x: cam.scrollX, y: cam.scrollY, t: now };
      }
    }
    this._fadeBehind();

    // 3. Таймер «Взгляда сквозь морок»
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

    // 4. Светлячки и пар над котлом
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
        this._sizeHero();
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
      this._sizeHero();
    }
  }

  /** Шаг для неподвижной позы: подскок и лёгкое сжатие на каждом шаге (около 2,6 шага в секунду). */
  _stepStillWalk(dtSec) {
    if (!this.heroWalking || !this.walkBaseScale) return;
    this.walkPhase = (this.walkPhase || 0) + dtSec * Math.PI * 2 * 1.3;
    const lift = Math.abs(Math.sin(this.walkPhase)) * 4;
    const squash = 1 - Math.max(0, Math.cos(this.walkPhase * 2)) * 0.025;
    this.hero.setOrigin(this.hero.originX, (this.heroOriginY ?? 1) + lift / this.hero.displayHeight);
    this.hero.setScale(this.walkBaseScale.x * (2 - squash), this.walkBaseScale.y * squash);
  }

  _stopWalk() {
    if (!this.heroWalking) return;
    this.heroWalking = false;
    this.walkPhase = 0;
    this.walkBaseScale = null;
    this.hero.stop();
    this.hero.setTexture(this._heroTexture(this.heroFacing));
    this._sizeHero();
  }
}
