/**
 * src/v2/scenes/MapScene.js — одна связная карта главы 1 (дизайн v3.4, раздел 9.0).
 *
 * Двор Хижины, поляны 1–4 (по три участка А, Б, В) и деревня Светлый Брод — одна карта, по которой герой
 * идёт пешком (config/chapter1/map.json, генератор tools/v2/build-chapter-map.mjs). Стык полян — ручей
 * с мостом и стена инея: она спадает, когда проснулась предыдущая поляна. У Сердца проснувшейся поляны
 * горит фонарь-переход: из Хижины и с карты края можно сразу попасть к любому зажжённому фонарю.
 * Участки полян строятся, когда герой подходит ближе чем на экран, и убираются далеко позади (не больше
 * трёх сразу). Позиция героя сохраняется как точка на карте. Постоянные ID зон остаются именами участков.
 */

import Phaser from 'phaser';
import MAP from '../../../config/chapter1/map.json';
import { gameState } from '../state/GameState.js';
import { audioAnchors } from '../audio/AudioAnchors.js';
import { WorldStage, LAYER } from '../world/WorldRenderer.js';
import { gateRect } from '../world/mapSolids.js';
import { ZONES } from '../state/systems/zones.js';
import { buildYard } from './hubYard.js';
import { ZoneRegion } from './regions/zoneRegion.js';
import { VillageRegion } from './regions/villageRegion.js';

export { MAP };

/** Участок карты под точкой (или null — лес за краем). */
export function regionAt(x, y) {
  return MAP.regions.find((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h) || null;
}

const MAX_ZONES = 3;
const NEAR = 700;

export class MapScene extends Phaser.Scene {
  constructor() {
    super('MapScene');
  }

  init(data = {}) {
    this.startData = data || {};
  }

  create() {
    const ui = this.registry.get('ui');
    this.ui = ui;
    this.tapHint = null;
    this.zoneRegions = new Map();
    this.region = null;
    this.regionCheckAt = 0;
    const start = this._startPoint(this.startData);

    this.stage = new WorldStage(this, {
      map: MAP,
      heroStart: start,
      heroGender: gameState.data.heroGender,
      wildlife: true,
      fireflyCount: 16,
      sleepingAt: (x, y) => this._sleepingAt(x, y),
    });

    this._buildGates();
    this._buildLanterns();
    buildYard(this, ui);
    this.village = new VillageRegion(this);
    this.village.build();
    if (!gameState.prologueDone) {
      // Пролог во дворе: тропа на опушку и калитка в деревню закрыты, пока не сварен первый отвар
      const y0 = MAP.regions.find((r) => r.id === 'yard').y;
      this.stage.addSolids([{ x: 0, y: y0 - 30, w: MAP.zone.w, h: 70 }, { x: MAP.zone.w - 200, y: MAP.anchors.yard.gate.y - 150, w: 60, h: 300 }]);
    }

    this._updateZones(true);
    this._checkRegion(true);
    if (this.startData.at && this.startData.walk) this._autoWalk(this.startData.at);

    this.unsub = gameState.subscribe((state, evt) => {
      if (evt === 'hero_gender') this.stage.setHeroGender(state.heroGender);
      if (evt === 'mill_choice') this.time.delayedCall(200, () => this.restartStay());
    });
    this.events.once('shutdown', () => {
      this._savePos();
      this.unsub?.();
      this._hideTapHint();
    });
  }

  // ------------------------------------------------------------------ Старт, сохранение, переходы
  _spawnFor(loc) {
    if (!loc) return null;
    if (loc === 'hub' || loc === 'yard') return MAP.spawns.yard;
    if (loc === 'village') return MAP.spawns.village;
    if (MAP.spawns[loc]) return MAP.spawns[loc];
    if (/^glade_\d+$/.test(loc)) {
      const lantern = MAP.lanterns.find((l) => l.glade === loc);
      if (lantern && gameState.data.worldState.awakenedGlades?.includes(loc)) return MAP.spawns[lantern.id];
      return MAP.spawns[ZONES.glades[loc]?.[0]];
    }
    return null;
  }

  _startPoint(data) {
    if (data.at && !data.walk) {
      const p = this._spawnFor(data.at);
      if (p) return p;
    }
    const pos = gameState.data.worldState.mapPos;
    if (pos && pos.x > 0 && pos.y > 0 && pos.y < MAP.h) return pos;
    return MAP.spawns.yard;
  }

  _savePos() {
    if (!this.stage?.hero) return;
    gameState.data.worldState.mapPos = { x: Math.round(this.stage.hero.x), y: Math.round(this.stage.hero.y) };
  }

  /** Перезапуск карты на том же месте (после загадки, ритуала, раскрытого дела). */
  restartStay() {
    this._savePos();
    this.scene.restart({});
  }

  /**
   * Переход по миру: Хижина и деревня — сразу; поляна рядом — пешком по тропе, далёкая открытая поляна —
   * к её входу или к зажжённому фонарю. Закрытая стеной инея поляна — строка кота.
   */
  travel(loc) {
    if (!loc) return;
    const zoneId = loc.startsWith('zone:') ? loc.slice(5) : null;
    const glade = zoneId ? ZONES.zones[zoneId]?.glade : (/^glade_\d+$/.test(loc) ? loc : null);
    if (glade && !gameState.data.worldState.gladesUnlocked.includes(glade)) {
      this.ui?.showDialogue({ speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text: 'Туда пока не пройти: тропу держит стена инея. Сначала разбуди поляну пониже.' });
      return;
    }
    const target = zoneId || loc;
    const p = this._spawnFor(target);
    // Рядом — пешком по тропе (камера следует); далеко — сразу к входу поляны или к её фонарю
    if (p && glade && Math.hypot(p.x - this.stage.hero.x, p.y - this.stage.hero.y) < 3000) {
      this._autoWalk(target);
      return;
    }
    this._savePos();
    this.scene.restart({ at: target });
  }

  /** Пешком к участку: герой идёт по тропе сам, камера следует. */
  _autoWalk(target) {
    const p = this._spawnFor(target);
    if (!p) return;
    const res = this.stage.walkTo(p.x, p.y);
    if (res?.points?.length) this.ui?.showToast?.('Идём по тропе…');
  }

  /** Участок, где сейчас герой (для проверок и подписей): glade_1_b … или null. */
  get zoneId() {
    return this.region?.kind === 'zone' ? this.region.id : null;
  }

  /**
   * Для ссылок проверки и тестов: перенести героя к предмету участка по его постоянному ID и построить
   * участок, если он далеко (nodes, сундуки, загадки, находки, сюжет, Сердце, улики).
   */
  revealProp(id) {
    if (this.stage.props.some((p) => p.id === id && !p.removed)) return true;
    for (const r of MAP.regions.filter((rr) => rr.kind === 'zone')) {
      const z = ZONES.zones[r.id];
      const all = [...z.nodes, ...z.hidden, ...z.groups, ...z.chests, ...z.puzzles, ...z.finds, ...(z.clues || []), z.story, z.veteran, z.heart, z.seal, z.barrier];
      const o = all.find((it) => it && it.id === id) || (id === 'dream_cache' && gameState.dreamCache?.zoneId === r.id ? gameState.dreamCache : null);
      if (!o) continue;
      this.stage.placeHero(r.x + o.x, r.y + o.y + 140);
      this._updateZones(true);
      this._checkRegion();
      return true;
    }
    return false;
  }

  // ------------------------------------------------------------------ Стены инея и фонари
  _sleepingAt(x, y) {
    const r = regionAt(x, y);
    if (!r || r.kind !== 'zone') return false;
    return !gameState.zoneAwake(r.id);
  }

  _buildGates() {
    const ws = gameState.data.worldState;
    for (const g of MAP.gates) {
      const open = g.kind === 'frost' && ws.gladesUnlocked.includes(g.glade);
      if (open) continue;
      const rect = gateRect(g);
      this.stage.addSolids([rect]);
      const n = Math.max(2, Math.round(g.w / 110));
      for (let i = 0; i < n; i++) {
        const x = g.x - g.w / 2 + (g.w / n) * (i + 0.5);
        const wall = this.stage.addProp({
          id: i === 0 ? g.id : `${g.id}_${i}`, texture: 'world_ice_wall', x, y: g.y, collides: false,
          tint: g.kind === 'fog' ? 0xd8d0ff : undefined, alpha: g.kind === 'fog' ? 0.85 : 1,
          badgeText: i === Math.floor(n / 2) ? g.label : null, badgeColor: 0x9fc8ff,
          onInteract: () => this.ui?.showDialogue({ speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper', text: g.hint }),
        });
        wall.approach = { x: g.x, y: g.y + 70 };
      }
    }
  }

  _buildLanterns() {
    const ws = gameState.data.worldState;
    for (const l of MAP.lanterns) {
      const lit = ws.awakenedGlades?.includes(l.glade);
      this.stage.addProp({
        id: l.id, texture: 'world_lantern_post', x: l.x, y: l.y,
        tint: lit ? undefined : 0x6a7088, glowColor: lit ? 0xffcf5a : null, glowAlpha: 0.22,
        badgeText: lit ? 'Фонарь-переход' : null, badgeColor: 0xffcf5a,
        onInteract: () => this.ui?.showDialogue({
          speaker: 'Кот-хранитель', portrait: 'portrait_cat_keeper',
          text: lit ? 'Фонарь горит: отсюда и из Хижины можно сразу попасть к любому зажжённому фонарю.' : 'Фонарь погас. Зажжётся, когда проснётся Сердце поляны.',
          ...(lit ? { ctaLabel: 'В Хижину', onCta: () => { this.ui?.hideDialogue?.(); this.travel('hub'); } } : {}),
        }),
      });
    }
  }

  // ------------------------------------------------------------------ Участки
  /** Участки у камеры строятся, далёкие убираются (не больше трёх сразу). */
  _updateZones(first = false) {
    const cam = this.cameras.main;
    const v = cam.worldView.width ? cam.worldView : { x: this.stage.hero.x - 270, y: this.stage.hero.y - 480, width: 540, height: 960 };
    const cx = v.x + v.width / 2;
    const cy = v.y + v.height / 2;
    const dist = (r) => {
      const dx = Math.max(r.x - (v.x + v.width), 0, v.x - (r.x + r.w));
      const dy = Math.max(r.y - (v.y + v.height), 0, v.y - (r.y + r.h));
      return Math.hypot(dx, dy);
    };
    const near = MAP.regions.filter((r) => r.kind === 'zone' && dist(r) < NEAR)
      .sort((a, b) => Math.hypot(a.x + a.w / 2 - cx, a.y + a.h / 2 - cy) - Math.hypot(b.x + b.w / 2 - cx, b.y + b.h / 2 - cy))
      .slice(0, MAX_ZONES);
    const keep = new Set(near.map((r) => r.id));
    for (const [id, reg] of this.zoneRegions) {
      if (keep.has(id)) continue;
      if (dist(reg.region) < NEAR * 1.6 && !first) continue;
      reg.destroy();
      this.zoneRegions.delete(id);
    }
    for (const r of near) {
      if (this.zoneRegions.has(r.id)) continue;
      const reg = new ZoneRegion(this, r);
      reg.build();
      this.zoneRegions.set(r.id, reg);
    }
  }

  /** Герой перешёл на другой участок: подпись, Взгляд и сюжет — этого участка. */
  _checkRegion(force = false) {
    const h = this.stage.hero;
    const r = regionAt(h.x, h.y);
    if (!r || (!force && this.region?.id === r.id)) return;
    this.region = r;
    let ctx;
    if (!force) this._hideTapHint();
    if (r.kind === 'zone') {
      const reg = this.zoneRegions.get(r.id) || (() => { const z = new ZoneRegion(this, r); z.build(); this.zoneRegions.set(r.id, z); return z; })();
      audioAnchors.setMusicTheme('forest');
      reg.enter();
      ctx = { title: reg.title, onSight: () => reg.onSight(), highlightSight: false };
    } else if (r.kind === 'village') {
      audioAnchors.setMusicTheme('city');
      this.village.enter();
      ctx = { title: this.village.title, onSight: () => this.village.onSight(), highlightSight: this.village.highlightSight };
    } else {
      audioAnchors.setMusicTheme(gameState.prologueDone ? 'city' : 'forest');
      gameState.setLocation('hub');
      ctx = { title: 'Двор Хижины', onSight: () => this._onSightButton(), highlightSight: false };
      if (!this.tapHint) this._yardHint();
    }
    this._savePos();
    gameState.save?.();
    this.ui?.setMode('world', {
      scene: this,
      locationTitle: ctx.title,
      highlightSight: ctx.highlightSight,
      onSight: ctx.onSight,
      onTravel: (loc) => this.travel(loc),
      onStartCombat: (spec) => this.scene.start('CombatScene', spec),
    });
  }

  /** Кольцо обучения во дворе: на станции сюжета или на выходе к цели. */
  _yardHint() {
    const step = gameState.storyStep;
    const st = this.stations;
    if (!st || !gameState.prologueDone) return;
    if (step?.scene === 'yard' && st[step.focus]) this._showTapHint(st[step.focus].x, st[step.focus].y - Math.min(160, st[step.focus].dh * 0.5));
    else if (step?.scene === 'village' && st.gate) this._showTapHint(st.gate.x, st.gate.y - 60);
    else if (step?.scene?.startsWith('glade_') && st.glade) this._showTapHint(st.glade.x, st.glade.y - 60);
  }

  _onSightButton() {
    audioAnchors.playSpellCast('spell_astral');
    this.stage.triggerSightWave();
    this.stage.spawnFloatingText(this.stage.hero.x, this.stage.hero.y - 125, 'Взгляд сквозь морок', '#4fc3f7');
  }

  _showTapHint(x, y) {
    this._hideTapHint();
    const rings = [];
    for (let i = 0; i < 2; i++) {
      const ring = this.add.circle(x, y, 22).setStrokeStyle(4, 0xffbe55, 1).setFillStyle(0xffbe55, 0.12).setDepth(LAYER.FX + 2);
      this.tweens.add({ targets: ring, scale: { from: 0.6, to: 2.1 }, alpha: { from: 1, to: 0 }, duration: 1100, delay: i * 550, repeat: -1, ease: 'Cubic.easeOut' });
      rings.push(ring);
    }
    this.tapHint = rings;
  }

  _hideTapHint() {
    for (const r of this.tapHint || []) { this.tweens.killTweensOf(r); r.destroy(); }
    this.tapHint = null;
  }

  update(time, delta) {
    const dt = Math.min(0.05, delta / 1000);
    this.stage?.update(dt);
    this.village?.update(dt);
    if (time - this.regionCheckAt > 250) {
      this.regionCheckAt = time;
      this._updateZones();
      this._checkRegion();
    }
  }
}
