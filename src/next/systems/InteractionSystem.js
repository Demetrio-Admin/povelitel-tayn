import { INTERACTION, DEPTH, CONTROLS } from '../config/game.config.js';
import { ABILITIES } from '../config/balance.abilities.js';
import { MSG } from '../state/EventBus.js';
import { services } from '../services.js';
import { DISPLAY_SIZE } from '../config/assets.manifest.js';

// Вдали достаточно самого рисунка. Квестовые цели и предупреждения это правило не затрагивает.
const SMALL_MARKERS = new Set(['zone_node', 'zone_chest', 'zone_find', 'zone_lock', 'zone_secret_chest']);

// Exported art may be 64px or 2048px. Markers always occupy the same world space.
function sizeMarker(image, key, factor = 1) {
  const [w, h] = DISPLAY_SIZE[key] || [64, 64];
  const scale = 40 * factor / Math.max(w, h);
  image.setDisplaySize(w * scale, h * scale);
}

/**
 * InteractionSystem — выбирает ближайший доступный объект (focus), рисует магические маркеры
 * над интерактивными объектами и передаёт им действия игрока.
 * Не требует точности: фокус выбирается по радиусу, тап считается по большой зоне.
 */
export class InteractionSystem {
  constructor(scene, bus) {
    this.scene = scene;
    this.bus = bus;
    this.objects = [];
    this.markers = new Map();
    this.focus = null;
    this.time = 0;
    this.ring = scene.add.image(0, 0, 'fx_ring').setDepth(DEPTH.path + 2).setVisible(false).setBlendMode('ADD');
  }

  add(obj) {
    this.objects.push(obj);
    const m = this.scene.add.image(obj.x, obj.markerY, obj.markerIcon).setDepth(DEPTH.markers).setVisible(false);
    sizeMarker(m, obj.markerIcon);
    const glow = this.scene.add.image(obj.x, obj.markerY, 'fx_glow').setDepth(DEPTH.markers - 1).setDisplaySize(64, 64).setBlendMode('ADD').setVisible(false);
    this.markers.set(obj, { m, glow });
    return obj;
  }

  update(dt, player) {
    this.time += dt;
    const sight = (this.scene.sightUntil || 0) > this.scene.time?.now && !(this.scene.trailSightUntil > this.scene.time?.now);
    let best = null, bestD = Infinity;
    for (const obj of this.objects) {
      const mk = this.markers.get(obj);
      if (obj.removed) { if (mk) { mk.m.destroy(); mk.glow.destroy(); this.markers.delete(obj); } continue; }
      const avail = obj.isAvailable();
      const d = Math.hypot(obj.x - player.x, obj.y - player.y);
      const reach = obj.cfg?.glade === 'glade_1' && SMALL_MARKERS.has(obj.cfg.kind)
        ? (sight ? 274 : 146)
        : (obj.markerDistance ?? INTERACTION.markerVisibleDistance);
      const nearby = obj.zoneId && !sight && SMALL_MARKERS.has(obj.cfg?.kind);
      const show = avail && d < (nearby ? Math.min(reach, Math.max(obj.radius + 45, 215)) : reach);
      mk.m.setVisible(show); mk.glow.setVisible(show);
      if (show) {
        const bob = Math.sin(this.time * 3 + obj.x) * 5;
        mk.m.setPosition(obj.x, obj.markerY + bob).setTexture(obj.markerIcon);
        sizeMarker(mk.m, obj.markerIcon);
        mk.glow.setPosition(obj.x, obj.markerY + bob).setTint(obj.markerColor);
      }
      if (avail && d <= obj.radius && d < bestD) { best = obj; bestD = d; }
    }
    this.objects = this.objects.filter(o => !o.removed);
    this.setFocus(best);

    if (this.focus) {
      const mk = this.markers.get(this.focus);
      const pulse = 1.2 + Math.sin(this.time * 6) * 0.1;
      if (mk) { sizeMarker(mk.m, this.focus.markerIcon, pulse); mk.glow.setDisplaySize(84, 84); }
      const w = this.focus.cfg?.focusWidth ?? Math.max(90, this.focus.sprite.displayWidth * 1.1);
      this.ring.setVisible(true).setPosition(this.focus.x, this.focus.y - 4).setDisplaySize(w, w * 0.4).setTint(this.focus.markerColor).setAlpha(0.6 + Math.sin(this.time * 6) * 0.2);
    } else this.ring.setVisible(false);
  }

  setFocus(obj) {
    if (obj === this.focus) return;
    if (this.focus) { const mk = this.markers.get(this.focus); if (mk) { sizeMarker(mk.m, this.focus.markerIcon); mk.glow.setDisplaySize(64, 64); } }
    this.focus = obj;
    this.bus.emit(MSG.FOCUS_CHANGED, obj ? this.focusInfo() : null);
    if (obj) { obj.onFocus(); obj.focusPop?.(); }
  }

  focusInfo() {
    const f = this.focus;
    if (!f) return null;
    const cost = f.manaCost?.() || 0;   // v0.9: цена видна до нажатия — «Сдвинуть · 8 маны»
    return { label: cost ? `${f.label} · ${cost} маны` : f.label, icon: f.markerIcon, color: f.markerColor, ability: f.ability, abilityName: f.ability ? ABILITIES[f.ability].name : null, cost };
  }

  /** Действие игрока: abilityId = null — универсальная кнопка / E. */
  act(abilityId = null) {
    const f = this.focus;
    if (!f || !f.isAvailable()) {
      if (abilityId) this.scene.toast(this.scene.powerHint?.(abilityId) || `Рядом нет цели для силы «${ABILITIES[abilityId].name}»`);
      return false;
    }
    f.interact(abilityId);
    this.bus.emit(MSG.FOCUS_CHANGED, f.isAvailable() ? this.focusInfo() : null);
    return true;
  }

  /** Тап по миру: ближайший объект в большом радиусе вокруг точки касания. */
  pick(wx, wy) {
    let best = null, bestD = Infinity;
    for (const obj of this.objects) {
      if (!obj.isAvailable()) continue;
      const cy = obj.sprite.y - obj.sprite.displayHeight / 2;
      // Знак над целью тоже нажимается, но только пока виден. Крона дуба
      // больше не перехватывает нажатия на дорожку и соседнюю калитку.
      const m = obj.cfg?.glade === 'glade_1' && this.markers.get(obj)?.m;
      const mark = m?.visible ? Math.hypot(m.x - wx, m.y - wy) : Infinity;
      const d = Math.min(mark, Math.hypot(obj.x - wx, obj.y - wy), Math.hypot(obj.x - wx, cy - wy));
      const radius = obj.cfg?.pickRadius ?? Math.max(CONTROLS.tapPickRadius, obj.sprite.displayWidth / 2);
      if (d < radius && d < bestD) { best = obj; bestD = d; }
    }
    return best;
  }

  clearFocus() { this.setFocus(null); }

  /** Этап 8: подпись кнопки цели изменилась без касания (шаг варки дошёл сам). */
  refreshFocus() { if (this.focus) this.bus.emit(MSG.FOCUS_CHANGED, this.focus.isAvailable() ? this.focusInfo() : null); }
}
